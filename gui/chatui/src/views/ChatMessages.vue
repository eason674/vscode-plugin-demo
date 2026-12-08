<template>
  <div class="chat-messages-contaier"  ref="messageContainerRef">
    <template v-if="chatStore.messagesList.length">
      <template v-for="(item,idx) in messagesList" :key="item.id || idx">
        <UserMessage :item="item" v-if="item.role == 'user'" ></UserMessage>
        <ModelMessage v-if="item.role == 'ai'" :item="item"></ModelMessage>
      </template>
    </template>
    <!-- index changelog -->
    <template v-else>
      <IndexChangeLog></IndexChangeLog>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, watch, nextTick, ref } from 'vue'
import { useChatStore } from '@/stores/chat'
import UserMessage from '@/components/UserMessage.vue'
import ModelMessage from '@/components/ModelMessage.vue'
import IndexChangeLog from './IndexChangeLog.vue'

const chatStore = useChatStore()
const messagesList = computed(() => chatStore.messagesList)
const messageContainerRef = ref<HTMLElement>()

/**
 * 监听消息列表变化，自动滚动到底部
 * - deep: 深度监听数组内部元素的变化，流式追加/更新消息内容时也能触发滚动
 * - immediate: 组件初始化后立即执行一次，首次加载历史消息时定位到底部
 * - nextTick: 等 Vue 完成 DOM 更新后再滚动，避免取到旧的 scrollHeight
 */
watch(messagesList, async () => {
  // 等待DOM更新完成
  await nextTick() 
  scrollToBottom()
}, { deep: true, immediate: true })

// 滚动到底部函数
const scrollToBottom = () => {
  if (messageContainerRef.value) {
    messageContainerRef.value.scrollTop = messageContainerRef.value.scrollHeight
  }
}
</script>

<style>
.chat-messages-contaier {
  padding: 0 10px;
  flex: 1;
  width: 100%;
  height: calc(100vh - 130px);
  overflow: auto;
  margin: 0 0 10px 0;
}
</style>