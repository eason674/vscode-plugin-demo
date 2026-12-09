import { ChatOpenAI } from "@langchain/openai";

export interface IModels {
  name: string;
  modelName: string;
  apiKey: string;
  configuration: { baseURL: string };
}


/** 由 vscode.Memento 或内存实现提供的最小存储接口 */
export interface ModelDescriptor {
  /** UI 与持久化使用的稳定标识 */
  id: string;
  /** 下拉框显示名称 */
  label: string;
  /** 传给 ChatOpenAI 的模型名 */
  modelName: string;
  apiKey: string;
  baseURL: string;
  /** 未开通/不可用的模型不出现在列表里，避免 UI 中出现必然失败的选择 */
  enabled?: boolean;
}

/** 可由 vscode.Memento 或内存实现提供的最小存储接口 */
export interface StateStore {
  get<T>(key: string, defaultValue: T): T;
  update(key: string, value: unknown): PromiseLike<void>;
}

/** Agent 对外唯一输出：一条可辨识的事件流 */
export type AgentEvent =
  | { type: "delta"; text: string }
  | { type: "tool_start"; toolName: string; toolInput?: unknown }
  | { type: "tool_end"; toolName: string; toolResult?: unknown }
  | {
      type: "done";
      text: string;
      modelId: string;
    }
  | { type: "error"; message: string; code?: "aborted" };
