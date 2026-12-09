import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { ConfigPayload, ModelOption } from './types/config'

export const useConfigStore = defineStore('config', () => {
  // 当前模型以扩展侧配置为准，前端只做展示和乐观更新
  const currentModelId = ref('')
  const modelList = ref<ModelOption[]>([])

  const setConfig = (config: ConfigPayload) => {
    currentModelId.value = config.currentModelId
    modelList.value = config.modelList
  }

  const setCurrentModel = (id: string) => {
    currentModelId.value = id
  }

  return { currentModelId, modelList, setConfig, setCurrentModel }
})
