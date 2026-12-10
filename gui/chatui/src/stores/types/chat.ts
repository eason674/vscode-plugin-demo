// 工具执行信息
export interface IToolExecution {
  toolName: string
  toolInput?: unknown
  toolResult?: unknown
  status: 'running' | 'completed' | 'error'
  timestamp: number
}

// 聊天消息：流式与非流式共用同一结构，靠 status 区分生命周期
export interface IChatMessage {
  id: string
  role: 'user' | 'ai'
  content: string
  model?: string
  status?: 'streaming' | 'done' | 'error'
  cancelled?: boolean
  cancelRequested?: boolean
  error?: string
  toolExecutions?: IToolExecution[]
}

// 对话所有状态
export interface IChat {
  messagesList: IChatMessage[]
  waiting: {
    status: boolean
    text: string
  }
}
