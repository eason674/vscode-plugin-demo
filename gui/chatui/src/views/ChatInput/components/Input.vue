<template>
  <a-textarea
    allow-clear
    v-model="inputValue"
    :placeholder="inputPlaceholder"
    @keydown="handleKeyDown"
  />
</template>

<script setup lang="ts">
import { inputPlaceholder, inputValue } from '@/views/ChatInput/service/input'
import { handleEnter } from '@/views/ChatInput/service/input'

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return
  event.preventDefault()
  handleEnter()
}
</script>

<style lang="scss">
.chat-input-container {
  .arco-textarea-wrapper {
    background: none;
    color: var(--vscode-editor-foreground);
    height: 50px;
  }
  .arco-textarea-wrapper:focus-within,
  .arco-textarea-wrapper.arco-textarea-focus {
    border-color: transparent;
  }
  .arco-textarea {
    resize: none;
  }
}
</style>
