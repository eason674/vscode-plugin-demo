import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { ChatEvent } from '@/views/types'
import type { IChatMessage, IToolExecution } from './types/chat'

const createId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export const useChatStore = defineStore('chat', () => {
  const messagesList = ref<IChatMessage[]>([])
  const waiting = ref({ status: false, text: '正在生成中...' })

  const addMessages = (message: Omit<IChatMessage, 'id'> & { id?: string }) => {
    messagesList.value.push({ ...message, id: message.id ?? createId() })
  }

  const updateWaiting = (status: boolean, text = '正在生成中...') => {
    waiting.value.status = status
    waiting.value.text = text
  }

  const updateMessage = (id: string, updater: (message: IChatMessage) => void) => {
    const message = messagesList.value.find((item) => item.id === id)
    if (message) updater(message)
  }

  /** 所有对话更新都经过这里，流式与非流式不再有两条 UI 分支 */
  const applyChatEvent = (event: ChatEvent) => {
    switch (event.type) {
      case 'message_start':
        addMessages({
          id: event.messageId,
          role: 'ai',
          content: '',
          model: event.modelId,
          status: 'streaming',
          toolExecutions: [],
        })
        updateWaiting(true)
        break

      case 'delta':
        updateMessage(event.messageId, (message) => {
          message.content += event.text
        })
        break

      case 'tool_start':
        updateMessage(event.messageId, (message) => {
          message.toolExecutions ??= []
          const execution: IToolExecution = {
            toolName: event.toolName,
            toolInput: event.toolInput,
            status: 'running',
            timestamp: Date.now(),
          }
          message.toolExecutions.push(execution)
        })
        break

      case 'tool_end':
        updateMessage(event.messageId, (message) => {
          const execution = message.toolExecutions?.find(
            (item) => item.toolName === event.toolName && item.status === 'running',
          )
          if (execution) {
            execution.status = 'completed'
            execution.toolResult = event.toolResult
            execution.timestamp = Date.now()
          }
        })
        break

      case 'message_done':
        updateMessage(event.messageId, (message) => {
          // 以完整文本为准，避免缓冲丢尾或重复拼接
          message.content = event.text
          message.model = event.modelId
          message.status = 'done'
          message.cancelled = event.cancelled ?? false
        })
        updateWaiting(false)
        break

      case 'message_error':
        updateMessage(event.messageId, (message) => {
          message.status = 'error'
          message.content += `${message.content ? '\n\n' : ''}请求失败：${event.message}`
        })
        updateWaiting(false)
        break
    }
  }

  return {
    messagesList,
    waiting,
    addMessages,
    updateWaiting,
    applyChatEvent,
  }
})
