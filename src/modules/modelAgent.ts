import {
  createAgent,
  createMiddleware,
  summarizationMiddleware,
  tool,
} from "langchain";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { MemorySaver } from "@langchain/langgraph";
import * as z from "zod";
import { ModelRegistry, SUMMARY_MODEL_ID, systemPrompt } from ".";
import type { AgentEvent } from "./types";

/** 让流迭代可被 AbortSignal 抢占，不必等底层 HTTP 流自然结束 */
async function* iterateWithAbort<T>(
  source: AsyncIterable<T>,
  signal?: AbortSignal,
): AsyncGenerator<T> {
  if (!signal) {
    yield* source;
    return;
  }
  const iterator = source[Symbol.asyncIterator]();
  let rejectOnAbort!: (reason: unknown) => void;
  const aborted = new Promise<never>((_, reject) => {
    rejectOnAbort = reject;
  });
  const onAbort = () => rejectOnAbort({ aborted: true });
  if (signal.aborted) {
    onAbort();
  } else {
    signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    while (true) {
      const step = await Promise.race([iterator.next(), aborted]);
      if (step.done) {
        return;
      }
      yield step.value;
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
    void Promise.resolve(iterator.return?.()).catch(() => {});
  }
}

function extractText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part: any) =>
        part?.type === "text" && typeof part.text === "string" ? part.text : "",
      )
      .join("");
  }
  return "";
}

export class ModelAgent {
  private readonly _agent: any;
  private readonly middleWareList: any[] = [];

  constructor(
    private readonly registry: ModelRegistry,
    tools: StructuredToolInterface[] = [],
  ) {
    // 每次调用现场从 registry 解析当前模型，不再缓存“当前实例”
    const switchModelMiddleware = createMiddleware({
      name: "ModelSwitchMiddleware",
      wrapModelCall: async (request, next) => {
        const model = this.registry.resolve();
        return next({ ...request, model });
      },
    });

    const summaryMiddleware = summarizationMiddleware({
      model: this.registry.resolve(SUMMARY_MODEL_ID),
      trigger: { tokens: 2000, messages: 3 },
      keep: { messages: 20 },
    });
    this.middleWareList.push(summaryMiddleware, switchModelMiddleware);

    const getWeather = tool((input) => `It's rain in ${input.location}.`, {
      name: "get_weather",
      description: "Get the weather at a location.",
      schema: z.object({
        location: z.string().describe("The location to get the weather for"),
      }),
    });

    this._agent = createAgent({
      model: this.registry.resolve(),
      tools: [...tools, getWeather] as any[],
      systemPrompt,
      middleware: this.middleWareList,
      checkpointer: new MemorySaver(),
      responseFormat: undefined as any,
    });
  }

  /**
   * 唯一的调用入口：返回统一的事件流。
   * 流式展示和一次性拿全量答案都消费这里，不存在第二套 Agent 调用链。
   */
  public async *run(
    content: string,
    options: { signal?: AbortSignal } = {},
  ): AsyncGenerator<AgentEvent> {
    const { signal } = options;
    if (signal?.aborted) {
      yield { type: "error", message: "已取消", code: "aborted" };
      return;
    }

    let fullText = "";
    try {
      const stream = await this._agent.streamEvents(
        { messages: [{ role: "user", content }] },
        {
          configurable: { thread_id: "vscode_plugins_demo_999" },
          ...(signal ? { signal } : {}),
        },
      );

      for await (const event of iterateWithAbort<any>(stream, signal)) {
        switch (event.event) {
          case "on_chat_model_stream": {
            const text = extractText(event.data?.chunk?.content);
            if (text) {
              fullText += text;
              yield { type: "delta", text };
            }
            break;
          }
          case "on_tool_start":
            yield {
              type: "tool_start",
              toolName: event.name || "unknown",
              toolInput: event.data?.input,
            };
            break;
          case "on_tool_end":
            yield {
              type: "tool_end",
              toolName: event.name || "unknown",
              toolResult: event.data?.output,
            };
            break;
          default:
            break;
        }
      }

      yield { type: "done", text: fullText, modelId: this.registry.getCurrentId() };
    } catch (error) {
      yield {
        type: "error",
        message: signal?.aborted
          ? "已取消"
          : error instanceof Error
            ? error.message
            : String(error),
        ...(signal?.aborted ? { code: "aborted" as const } : {}),
      };
    }
  }

  /** 非流式只是事件流的一个消费者，供程序化调用使用 */
  public async invoke(content: string): Promise<string> {
    let fullText = "";
    for await (const event of this.run(content)) {
      if (event.type === "delta") {
        fullText += event.text;
      }
      if (event.type === "error") {
        throw new Error(event.message);
      }
    }
    return fullText;
  }

  public async switchModel(modelId: string): Promise<string> {
    return this.registry.setCurrent(modelId);
  }

  public getCurrentModelInfo(): {
    currentModel: string;
    availableModels: string[];
  } {
    return {
      currentModel: this.registry.getCurrentId(),
      availableModels: this.registry.list().map((item) => item.id),
    };
  }
}
