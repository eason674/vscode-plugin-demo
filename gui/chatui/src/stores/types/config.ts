export interface ModelOption {
  id: string
  label: string
}

export interface ConfigPayload {
  currentModelId: string
  modelList: ModelOption[]
}
