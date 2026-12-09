import type { ideResCommand } from '@/common/commandname'
import type { ConfigPayload } from '@/stores/types/config'

export type { ConfigPayload }

/** 与扩展侧 src/common/idecommand.ts 保持一致的对话事件协议 */
export type ChatEvent =
  | { type: 'message_start'; messageId: string; modelId: string }
  | { type: 'delta'; messageId: string; text: string }
  | { type: 'tool_start'; messageId: string; toolName: string; toolInput?: unknown }
  | { type: 'tool_end'; messageId: string; toolName: string; toolResult?: unknown }
  | { type: 'message_done'; messageId: string; text: string; modelId: string; cancelled?: boolean }
  | { type: 'message_error'; messageId: string; message: string }

export type ResponseCommandKey = typeof ideResCommand[keyof typeof ideResCommand]
