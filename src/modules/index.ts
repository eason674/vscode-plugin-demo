import { ChatOpenAI } from "@langchain/openai";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import type { ModelDescriptor, StateStore } from "./types";

const envPath = path.resolve(__dirname, "../.env");
dotenv.config({
  path: fs.existsSync(envPath) ? envPath : path.resolve(process.cwd(), ".env"),
});

export const DEFAULT_MODEL_ID = "deepseek-v3";
/** 摘要使用独立模型，切换对话模型不会隐式改变摘要行为 */
export const SUMMARY_MODEL_ID = "deepseek-v3";

/** 模型描述只描述配置，不持有运行时实例 */
export const modelDescriptors: ModelDescriptor[] = [
  {
    id: "deepseek-v3",
    label: "DeepSeek V3",
    modelName: "deepseek-chat",
    apiKey: process.env.DEEPSEEK_API_KEY as string,
    baseURL: process.env.DEEPSEEK_BASE_URL as string,
  },
  {
    id: "deepseek-r1",
    label: "DeepSeek R1",
    modelName: "deepseek-reasoner",
    apiKey: process.env.DEEPSEEK_API_KEY as string,
    baseURL: process.env.DEEPSEEK_BASE_URL as string,
  },
  {
    // 当前账号未开通方舟模型（接口返回 ModelNotOpen），开通后把 enabled 改为 true
    id: "glm-4.5-air",
    label: "GLM 4.5 Air",
    modelName: "glm-4-5-air-20250728",
    apiKey: process.env.GLM_API_KEY as string,
    baseURL: process.env.GLM_BASE_URL as string,
    enabled: false,
  },
];

/** 兼容把 /chat/completions 写进 baseURL 的历史配置 */
function normalizeBaseURL(baseURL: string): string {
  return baseURL.replace(/\/chat\/completions\/?$/, "").replace(/\/$/, "");
}

/**
 * 模型管理的唯一入口：配置、当前选择、实例缓存都在这里。
 * 实例统一开启 streaming，因为事件流是唯一的调用通道。
 */
export class ModelRegistry {
  private readonly instances = new Map<string, ChatOpenAI>();
  private readonly availableDescriptors: ModelDescriptor[];
  private currentId: string;

  constructor(
    descriptors: ModelDescriptor[],
    private readonly store: StateStore,
  ) {
    this.availableDescriptors = descriptors.filter((item) => item.enabled !== false);
    const saved = store.get<string>("model.currentId", DEFAULT_MODEL_ID);
    this.currentId = this.availableDescriptors.some((item) => item.id === saved)
      ? saved
      : this.availableDescriptors[0]?.id ?? DEFAULT_MODEL_ID;
  }

  list(): Pick<ModelDescriptor, "id" | "label">[] {
    return this.availableDescriptors.map(({ id, label }) => ({ id, label }));
  }

  getCurrentId(): string {
    return this.currentId;
  }

  getDescriptor(id: string): ModelDescriptor {
    const descriptor = this.availableDescriptors.find((item) => item.id === id);
    if (!descriptor) {
      throw new Error(
        `模型 ${id} 不存在，可用模型: ${this.availableDescriptors.map((item) => item.id).join(", ")}`,
      );
    }
    return descriptor;
  }

  async setCurrent(id: string): Promise<string> {
    this.getDescriptor(id);
    await this.store.update("model.currentId", id);
    this.currentId = id;
    return id;
  }

  resolve(id: string = this.currentId): ChatOpenAI {
    const descriptor = this.getDescriptor(id);
    const cached = this.instances.get(id);
    if (cached) {
      return cached;
    }

    const model = new ChatOpenAI({
      apiKey: descriptor.apiKey,
      model: descriptor.modelName,
      configuration: { baseURL: normalizeBaseURL(descriptor.baseURL) },
      streaming: true,
    });
    this.instances.set(id, model);
    return model;
  }
}

export const systemPrompt = `你是一个乐于助人的助手。
`;
