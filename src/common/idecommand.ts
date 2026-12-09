// IDE 接收到来自 webview 的请求
export const IDEFROMWEBVIEWREQ = {
  WEBVIEW_READY: "webview-ready",
  CHAT_REQUEST: "chat-request",
  CHANGE_MODEL_REQUEST: "change-model-request",
  CANCEL_AGENT_REQUEST: "cancel-agent-request",
} as const;

// IDE 发送给 webview 的响应：只有配置下发和对话事件两种
export const IDETOWEBVIEWREP = {
  CONFIG_RESPONSE: "config-response",
  CHAT_EVENT: "chat-event",
} as const;

/** webview 与扩展之间唯一的对话事件协议 */
export type ChatEvent =
  | { type: "message_start"; messageId: string; modelId: string }
  | { type: "delta"; messageId: string; text: string }
  | {
      type: "tool_start";
      messageId: string;
      toolName: string;
      toolInput?: unknown;
    }
  | {
      type: "tool_end";
      messageId: string;
      toolName: string;
      toolResult?: unknown;
    }
  | {
      type: "message_done";
      messageId: string;
      text: string;
      modelId: string;
      cancelled?: boolean;
    }
  | { type: "message_error"; messageId: string; message: string };

export interface ConfigPayload {
  currentModelId: string;
  modelList: { id: string; label: string }[];
}
