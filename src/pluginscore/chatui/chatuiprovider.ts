import vscode from "vscode";
import { ModelAgent } from "../../modules/modelAgent";
import { mcpClient } from "../../modules/modelMcp";
import { ModelRegistry, modelDescriptors } from "../../modules";
import {
  IDETOWEBVIEWREP,
  IDEFROMWEBVIEWREQ,
  type ChatEvent,
  type ConfigPayload,
} from "../../common/idecommand";

export class ChatUiProvider implements vscode.WebviewViewProvider {
  private _view?: vscode.WebviewView;
  private _agent?: ModelAgent;
  private readonly registry: ModelRegistry;
  private activeRequest?: { messageId: string; controller: AbortController };

  constructor(private readonly context: vscode.ExtensionContext) {
    this.registry = new ModelRegistry(modelDescriptors, context.globalState);
  }

  private async initAgent(): Promise<ModelAgent> {
    if (!this._agent) {
      const tools = await mcpClient.getAllTools();
      this._agent = new ModelAgent(this.registry, tools);
    }
    return this._agent;
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri],
    };
    webviewView.webview.html = this.dev();
    webviewView.webview.onDidReceiveMessage((message) => {
      const { command, data } = message;
      const handlers: Record<string, (data?: any) => Promise<void> | void> = {
        [IDEFROMWEBVIEWREQ.WEBVIEW_READY]: () => this.handleInit(),
        [IDEFROMWEBVIEWREQ.CHAT_REQUEST]: (payload) => this.handleRequest(payload),
        [IDEFROMWEBVIEWREQ.CHANGE_MODEL_REQUEST]: (payload) =>
          this.handleChangeModel(payload),
        [IDEFROMWEBVIEWREQ.CANCEL_AGENT_REQUEST]: () => this.handleCancelRequest(),
      };
      Promise.resolve(handlers[command]?.(data)).catch((error) =>
        console.error(`处理消息 ${command} 失败:`, error),
      );
    });
  }

  private sendConfig(): void {
    const payload: ConfigPayload = {
      currentModelId: this.registry.getCurrentId(),
      modelList: this.registry.list(),
    };
    this.sendMessageToWebView({
      command: IDETOWEBVIEWREP.CONFIG_RESPONSE,
      data: payload,
    });
  }

  public async handleInit(): Promise<void> {
    this.sendConfig();
  }

  private postEvent(event: ChatEvent): void {
    this.sendMessageToWebView({ command: IDETOWEBVIEWREP.CHAT_EVENT, data: event });
  }

  /** 一次请求 = 一条事件流；Provider 只做转发和收尾，不判断流式模式 */
  public async handleRequest(data: { content: string }): Promise<void> {
    // UI 同一时刻只允许一轮对话；若上一轮仍在跑，先取消它
    this.activeRequest?.controller.abort();

    const messageId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const controller = new AbortController();
    this.activeRequest = { messageId, controller };
    const isCurrentRequest = () =>
      this.activeRequest?.messageId === messageId;

    let agent: ModelAgent;
    try {
      agent = await this.initAgent();
    } catch (error) {
      if (this.activeRequest?.messageId === messageId) {
        const modelId = this.registry.getCurrentId();
        this.postEvent({ type: "message_start", messageId, modelId });
        this.postEvent({
          type: "message_error",
          messageId,
          message: error instanceof Error ? error.message : String(error),
        });
      }
      if (this.activeRequest?.messageId === messageId) {
        this.activeRequest = undefined;
      }
      return;
    }

    // Agent 初始化期间可能已切换请求或点击取消，不能给旧请求补发 start。
    if (this.activeRequest?.messageId !== messageId) {
      return;
    }

    const modelId = this.registry.getCurrentId();
    this.postEvent({ type: "message_start", messageId, modelId });

    if (controller.signal.aborted) {
      this.postEvent({
        type: "message_done",
        messageId,
        text: "",
        modelId,
        cancelled: true,
      });
      this.activeRequest = undefined;
      return;
    }

    let fullText = "";
    let terminalEventSent = false;
    try {
      for await (const event of agent.run(data.content, {
        signal: controller.signal,
      })) {
        if (!isCurrentRequest()) {
          break;
        }

        switch (event.type) {
          case "delta":
            fullText += event.text;
            this.postEvent({
              type: "delta",
              messageId,
              text: event.text,
            });
            break;
          case "tool_start":
            this.postEvent({
              type: "tool_start",
              messageId,
              toolName: event.toolName,
              toolInput: event.toolInput,
            });
            break;
          case "tool_end":
            this.postEvent({
              type: "tool_end",
              messageId,
              toolName: event.toolName,
              toolResult: event.toolResult,
            });
            break;
          case "done":
            terminalEventSent = true;
            this.postEvent({
              type: "message_done",
              messageId,
              text: event.text,
              modelId: event.modelId,
              cancelled: false,
            });
            break;
          case "error":
            terminalEventSent = true;
            if (event.code === "aborted") {
              this.postEvent({
                type: "message_done",
                messageId,
                text: fullText,
                modelId,
                cancelled: true,
              });
            } else {
              this.postEvent({
                type: "message_error",
                messageId,
                message: event.message,
              });
            }
            break;
        }

        if (terminalEventSent) {
          break;
        }
      }

      // Agent 正常结束却没有 done，也必须补一个终态，避免前端永久 waiting。
      if (isCurrentRequest() && !terminalEventSent) {
        this.postEvent({
          type: "message_done",
          messageId,
          text: fullText,
          modelId,
          cancelled: controller.signal.aborted,
        });
      }
    } catch (error) {
      if (isCurrentRequest()) {
        if (controller.signal.aborted) {
          this.postEvent({
            type: "message_done",
            messageId,
            text: fullText,
            modelId,
            cancelled: true,
          });
        } else {
          this.postEvent({
            type: "message_error",
            messageId,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
    } finally {
      if (this.activeRequest?.messageId === messageId) {
        this.activeRequest = undefined;
      }
    }
  }

  /** 取消只负责发出信号，消息收尾统一由事件流完成 */
  public async handleCancelRequest(): Promise<void> {
    this.activeRequest?.controller.abort();
  }

  /** 切换成功后回推配置，前端下拉框以扩展侧状态为准 */
  public async handleChangeModel(data: { model: string }): Promise<void> {
    await this.registry.setCurrent(data.model);
    this.sendConfig();
  }

  public sendMessageToWebView(message: { command: string; data?: unknown }): void {
    this._view?.webview.postMessage(message);
  }

  // 开发环境自动热更新
  public dev(): string {
    const devUrl = "http://localhost:5180";
    const wsurl = "//localhost:5180";
    return `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <meta http-equiv="Content-Security-Policy" content="
            default-src 'none';
            style-src ${devUrl} 'unsafe-inline' 'unsafe-eval';
            script-src ${devUrl} 'unsafe-eval' 'unsafe-inline';
            connect-src ws:${wsurl} ${devUrl} vscode-webview:;
            font-src ${devUrl};
          " />
          <title>vscode plugin demo</title>
        </head>
        <body>
          <div id="app"></div>
          <script type="module" src="${devUrl}/src/main.ts"></script>
        </body>
      </html>
    `;
  }
}
