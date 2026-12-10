<template>
  <div class="chat-messages-wrapper">
    <div
      class="chat-messages-container"
      ref="messageContainerRef"
      @scroll.passive="handleScroll"
    >
      <template v-if="chatStore.messagesList.length">
        <template v-for="item in messagesList" :key="item.id">
          <UserMessage v-if="item.role === 'user'" :item="item" />
          <ModelMessage v-else-if="item.role === 'ai'" :item="item" />
        </template>
      </template>
      <IndexChangeLog v-else />
    </div>
    <button
      v-if="showScrollButton"
      class="scroll-bottom-button"
      type="button"
      title="回到底部"
      aria-label="回到底部"
      @click="returnToBottom"
    >
      ↓
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, watch, nextTick, ref, onMounted } from 'vue'
import { useChatStore } from '@/stores/chat'
import UserMessage from '@/components/UserMessage.vue'
import ModelMessage from '@/components/ModelMessage.vue'
import IndexChangeLog from './IndexChangeLog.vue'

const chatStore = useChatStore()
const messagesList = computed(() => chatStore.messagesList)
const messageContainerRef = ref<HTMLElement | null>(null)
const autoScroll = ref(true)
const showScrollButton = computed(() => !autoScroll.value)
let previousMessageCount = 0

const BOTTOM_THRESHOLD = 48

/**
 * 只监听影响布局的字段。内容按帧批量追加，因此每次 watch 对应一次可见更新。
 */
const messageSignature = computed(() =>
  messagesList.value
    .map((message) => `${message.id}:${message.status}:${message.content.length}`)
    .join('|'),
)

const isNearBottom = () => {
  const container = messageContainerRef.value
  if (!container) return true
  return (
    container.scrollHeight - container.scrollTop - container.clientHeight <= BOTTOM_THRESHOLD
  )
}

const scrollToBottom = () => {
  const container = messageContainerRef.value
  if (container) {
    container.scrollTop = container.scrollHeight
  }
}

const handleScroll = () => {
  autoScroll.value = isNearBottom()
}

const returnToBottom = () => {
  autoScroll.value = true
  scrollToBottom()
}

watch(
  messageSignature,
  async () => {
    const messageCount = messagesList.value.length
    const hasNewMessage = messageCount > previousMessageCount
    previousMessageCount = messageCount
    if (hasNewMessage) autoScroll.value = true

    await nextTick()
    if (autoScroll.value) scrollToBottom()
  },
  { immediate: true },
)

onMounted(async () => {
  await nextTick()
  scrollToBottom()
})
</script>

<style scoped>
.chat-messages-wrapper {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  width: 100%;
}

.chat-messages-container {
  padding: 0 10px;
  width: 100%;
  overflow: auto;
  scroll-behavior: auto;
}

.scroll-bottom-button {
  position: absolute;
  right: 18px;
  bottom: 14px;
  width: 30px;
  height: 30px;
  padding: 0;
  color: var(--vscode-button-foreground);
  background: var(--vscode-button-background);
  border: 1px solid var(--vscode-button-border, transparent);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
  line-height: 1;
}

.scroll-bottom-button:hover {
  background: var(--vscode-button-hoverBackground);
}
</style>
