// webview 向 IDE 发送请求
export const webviewReqCommand = {
  WEBVIEW_READY: 'webview-ready',
  CHAT_REQUEST: 'chat-request',
  CHANGE_MODEL_REQUEST: 'change-model-request',
  CANCEL_AGENT_REQUEST: 'cancel-agent-request',
} as const

// IDE 向 webview 响应
export const ideResCommand = {
  CONFIG_RESPONSE: 'config-response',
  CHAT_EVENT: 'chat-event',
} as const
