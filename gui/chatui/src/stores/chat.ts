import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { ChatEvent } from '@/views/types'
import type { IChatMessage, IToolExecution } from './types/chat'

const createId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const STREAM_UPDATE_INTERVAL = 16

type ScheduledUpdate = ReturnType<typeof setTimeout> | number

const scheduleNextFrame = (callback: () => void): ScheduledUpdate => {
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(callback)
  }
  return setTimeout(callback, STREAM_UPDATE_INTERVAL)
}

const cancelScheduledFrame = (handle: ScheduledUpdate) => {
  if (typeof requestAnimationFrame === 'function') {
    cancelAnimationFrame(handle as number)
  } else {
    clearTimeout(handle as ReturnType<typeof setTimeout>)
  }
}

export const useChatStore = defineStore('chat', () => {
  const messagesList = ref<IChatMessage[]>([])
  const waiting = ref({ status: false, text: '正在生成中...' })
  const pendingDeltas = new Map<string, string>()
  let scheduledUpdate: ScheduledUpdate | undefined
  let activeMessageId: string | undefined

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

  const findMessage = (id: string) =>
    messagesList.value.find((item) => item.id === id)

  /** 没有 start 时也能恢复内容，避免 postMessage 丢首包后整段回答消失 */
  const ensureMessage = (messageId: string, model = '') => {
    let message = findMessage(messageId)
    if (!message) {
      message = {
        id: messageId,
        role: 'ai',
        content: '',
        model,
        status: 'streaming',
        toolExecutions: [],
      }
      messagesList.value.push(message)
    }
    return message
  }

  const flushPendingDeltas = () => {
    if (scheduledUpdate !== undefined) {
      cancelScheduledFrame(scheduledUpdate)
      scheduledUpdate = undefined
    }
    if (pendingDeltas.size === 0) return

    for (const [messageId, text] of pendingDeltas) {
      const message = findMessage(messageId)
      if (message?.status === 'streaming') {
        message.content += text
      }
    }
    pendingDeltas.clear()
  }

  const scheduleDeltaFlush = () => {
    if (scheduledUpdate !== undefined) return
    scheduledUpdate = scheduleNextFrame(() => {
      scheduledUpdate = undefined
      flushPendingDeltas()
    })
  }

  const finishMessage = (messageId: string) => {
    if (activeMessageId !== messageId) return
    activeMessageId = undefined
    updateWaiting(false)
  }

  /** 所有对话更新都经过这里，流式与非流式不再有两条 UI 分支 */
  const applyChatEvent = (event: ChatEvent) => {
    switch (event.type) {
      case 'message_start': {
        flushPendingDeltas()
        if (activeMessageId && activeMessageId !== event.messageId) {
          updateMessage(activeMessageId, (message) => {
            if (message.status === 'streaming') {
              message.status = 'done'
              message.cancelled = true
            }
          })
        }

        const existingMessage = findMessage(event.messageId)
        if (existingMessage) {
          existingMessage.model = event.modelId
          if (existingMessage.status !== 'done' && existingMessage.status !== 'error') {
            existingMessage.status = 'streaming'
          }
        } else {
          addMessages({
            id: event.messageId,
            role: 'ai',
            content: '',
            model: event.modelId,
            status: 'streaming',
            toolExecutions: [],
          })
        }
        activeMessageId = event.messageId
        updateWaiting(true)
        break
      }

      case 'delta': {
        if (!event.text) break
        const message = ensureMessage(event.messageId)
        if (message.status !== 'streaming') break
        pendingDeltas.set(
          event.messageId,
          (pendingDeltas.get(event.messageId) ?? '') + event.text,
        )
        scheduleDeltaFlush()
        break
      }

      case 'tool_start':
        updateMessage(event.messageId, (message) => {
          if (message.status !== 'streaming') return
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
          } else if (message.status === 'streaming') {
            message.toolExecutions ??= []
            message.toolExecutions.push({
              toolName: event.toolName,
              toolResult: event.toolResult,
              status: 'completed',
              timestamp: Date.now(),
            })
          }
        })
        break

      case 'message_done': {
        flushPendingDeltas()
        const message = ensureMessage(event.messageId, event.modelId)
        // 以完整文本为准，避免缓冲丢尾或重复拼接
        message.content = event.text
        message.model = event.modelId
        message.status = 'done'
        message.cancelled = event.cancelled ?? false
        message.cancelRequested = false
        message.error = undefined
        finishMessage(event.messageId)
        break
      }

      case 'message_error': {
        flushPendingDeltas()
        const message = ensureMessage(event.messageId)
        message.status = 'error'
        message.error = event.message
        message.cancelRequested = false
        finishMessage(event.messageId)
        break
      }
    }
  }

  /** 取消后保留 waiting，直到后端明确返回 done(cancelled) 或 error */
  const requestCancel = () => {
    if (!waiting.value.status) return
    updateWaiting(true, '正在停止生成...')
    updateMessage(activeMessageId ?? '', (message) => {
      message.cancelRequested = true
    })
  }

  return {
    messagesList,
    waiting,
    addMessages,
    updateWaiting,
    applyChatEvent,
    requestCancel,
  }
})
