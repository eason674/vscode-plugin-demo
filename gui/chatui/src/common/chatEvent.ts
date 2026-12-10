import type { ChatEvent } from '@/views/types'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isMessageId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0

/**
 * Webview 消息没有编译期类型保证，IPC 丢字段或旧版本扩展都可能送入无效数据。
 * 在进入 Store 前完成校验，避免一条异常消息中断后续整个事件流。
 */
export const isChatEvent = (value: unknown): value is ChatEvent => {
  if (!isRecord(value) || !isMessageId(value.messageId)) {
    return false
  }

  switch (value.type) {
    case 'message_start':
      return typeof value.modelId === 'string'
    case 'delta':
      return typeof value.text === 'string'
    case 'tool_start':
      return typeof value.toolName === 'string'
    case 'tool_end':
      return typeof value.toolName === 'string'
    case 'message_done':
      return (
        typeof value.text === 'string' &&
        typeof value.modelId === 'string' &&
        (value.cancelled === undefined || typeof value.cancelled === 'boolean')
      )
    case 'message_error':
      return typeof value.message === 'string'
    default:
      return false
  }
}
