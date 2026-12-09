<template>
  <a-select
    :style="{ width: '120px' }"
    placeholder="请选择模型"
    v-model="selected"
    @change="handleChangeModel"
  >
    <a-option v-for="model in configStore.modelList" :key="model.id" :value="model.id">
      {{ model.label }}
    </a-option>
  </a-select>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { sendMessage } from '@/common/vscode'
import { webviewReqCommand } from '@/common/commandname'
import { useConfigStore } from '@/stores/config'

const configStore = useConfigStore()

const selected = computed({
  get: () => configStore.currentModelId,
  set: (id: string) => configStore.setCurrentModel(id),
})

const handleChangeModel = (model: string) => {
  sendMessage({
    command: webviewReqCommand.CHANGE_MODEL_REQUEST,
    data: { model },
  })
}
</script>

<style lang="scss">
.chat-input-container {
  .arco-select-view-single,
  .arco-select,
  .arco-select-view-size-medium {
    background: none;
  }
  .arco-select-view-single,
  .arco-select-view-single .arco-select-view-suffix {
    color: var(--vscode-editor-foreground);
  }
  .arco-select-dropdown {
    background: var(--vscode-editorWidget-background);
  }
}
</style>
