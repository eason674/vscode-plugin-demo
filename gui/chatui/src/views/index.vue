<template>
  <div class="chat-container">
    <ChatMessages></ChatMessages>
    <ChatInput></ChatInput>
  </div>
</template>

<script setup lang="ts">
import ChatInput from './ChatInput/index.vue'
import ChatMessages from './ChatMessages.vue'
import { onMounted, onUnmounted } from 'vue'
import { useChatStore } from '@/stores/chat'
import { useConfigStore } from '@/stores/config'
import { ideResCommand } from '@/common/commandname'
import { isChatEvent } from '@/common/chatEvent'
import type { ChatEvent, ConfigPayload, ResponseCommandKey } from './types'

const chatStore = useChatStore()
const configStore = useConfigStore()

const handleMessage = (event: MessageEvent) => {
  const payload = event.data
  if (!payload || typeof payload !== 'object') return

  const { command, data } = payload
  switch (command as ResponseCommandKey) {
    case ideResCommand.CONFIG_RESPONSE:
      if (data && typeof data === 'object') {
        configStore.setConfig(data as ConfigPayload)
      }
      break
    case ideResCommand.CHAT_EVENT:
      if (isChatEvent(data)) {
        chatStore.applyChatEvent(data as ChatEvent)
      }
      break
  }
}

onMounted(() => {
  window.addEventListener('message', handleMessage)
})
onUnmounted(() => {
  window.removeEventListener('message', handleMessage)
})
</script>

<style>
.chat-container {
  height: 100vh;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 0;
}
</style>
