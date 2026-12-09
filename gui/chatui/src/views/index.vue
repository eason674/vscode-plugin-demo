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
import type { ChatEvent, ConfigPayload, ResponseCommandKey } from './types'

const chatStore = useChatStore()
const configStore = useConfigStore()

const handleMessage = (event: MessageEvent) => {
  const { command, data } = event.data ?? {}
  switch (command as ResponseCommandKey) {
    case ideResCommand.CONFIG_RESPONSE:
      configStore.setConfig(data as ConfigPayload)
      break
    case ideResCommand.CHAT_EVENT:
      chatStore.applyChatEvent(data as ChatEvent)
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
}
</style>
