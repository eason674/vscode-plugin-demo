import assert from "node:assert/strict";
import type { ChatEvent } from "../common/idecommand";
import type { AgentEvent } from "../modules/types";
import { ChatUiProvider } from "../pluginscore/chatui/chatuiprovider";

const store = new Map<string, unknown>();
const stateStore = {
  get<T>(key: string, defaultValue: T): T {
    return store.has(key) ? (store.get(key) as T) : defaultValue;
  },
  update(key: string, value: unknown) {
    store.set(key, value);
    return Promise.resolve();
  },
};

const createProvider = () => {
  const provider = new ChatUiProvider({
    globalState: stateStore,
  } as never);
  const events: ChatEvent[] = [];
  (provider as unknown as { postEvent: (event: ChatEvent) => void }).postEvent = (
    event,
  ) => events.push(event);
  return { provider, events };
};

const assertSingleMessageId = (events: ChatEvent[]) => {
  const messageIds = new Set(events.map((event) => event.messageId));
  assert.equal(messageIds.size, 1, "同一条回答的所有事件必须共享 messageId");
  return [...messageIds][0] as string;
};

async function verifyDeltaForwarding() {
  const { provider, events } = createProvider();
  const agentEvents: AgentEvent[] = [
    { type: "delta", text: "你" },
    { type: "delta", text: "好" },
    {
      type: "tool_start",
      toolName: "search",
      toolInput: { query: "test" },
    },
    {
      type: "tool_end",
      toolName: "search",
      toolResult: "ok",
    },
    { type: "done", text: "你好", modelId: "deepseek-v3" },
  ];

  (
    provider as unknown as {
      initAgent: () => Promise<{
        run: () => AsyncGenerator<AgentEvent>;
      }>;
    }
  ).initAgent = async () => ({
    async *run() {
      yield* agentEvents;
    },
  });

  await provider.handleRequest({ content: "测试流式转发" });

  assert.deepEqual(
    events.map((event) => event.type),
    [
      "message_start",
      "delta",
      "delta",
      "tool_start",
      "tool_end",
      "message_done",
    ],
  );
  assertSingleMessageId(events);

  const streamedText = events
    .filter((event) => event.type === "delta")
    .map((event) => event.text)
    .join("");
  assert.equal(streamedText, "你好", "Provider 必须逐段转发 delta，而不是只累计全文");

  const doneEvent = events.at(-1);
  assert.equal(doneEvent?.type, "message_done");
  if (doneEvent?.type === "message_done") {
    assert.equal(doneEvent.text, "你好");
    assert.equal(doneEvent.cancelled, false);
  }
}

async function verifyInitErrorForwarding() {
  const { provider, events } = createProvider();
  (
    provider as unknown as {
      initAgent: () => Promise<never>;
    }
  ).initAgent = async () => {
    throw new Error("Agent 初始化失败");
  };

  await provider.handleRequest({ content: "测试初始化失败" });

  assert.deepEqual(
    events.map((event) => event.type),
    ["message_start", "message_error"],
  );
  assertSingleMessageId(events);
  const errorEvent = events.at(-1);
  if (errorEvent?.type === "message_error") {
    assert.equal(errorEvent.message, "Agent 初始化失败");
  }
}

async function main() {
  await verifyDeltaForwarding();
  console.log("PASS Provider 逐段转发 delta");

  await verifyInitErrorForwarding();
  console.log("PASS Provider 初始化失败发送可见终态");

  console.log("PROVIDER STREAM TESTS ALL PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
