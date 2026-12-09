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

    const agent = await this.initAgent();
    const modelId = this.registry.getCurrentId();
    this.postEvent({ type: "message_start", messageId, modelId });

    let fullText = "";
    try {
      for await (const event of agent.run(data.content, {
        signal: controller.signal,
      })) {
        if (this.activeRequest?.messageId !== messageId) {
          break;
        }

        if (event.type === "delta") {
          fullText += event.text;
        }
        if (event.type === "error") {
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
          continue;
        }
        this.postEvent({ ...event, messageId } as ChatEvent);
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
