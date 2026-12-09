import { ModelRegistry, modelDescriptors } from "../modules";
import { ModelAgent } from "../modules/modelAgent";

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

const checks: string[] = [];
const startedAt = Date.now();
function assert(condition: boolean, label: string) {
  if (!condition) {
    throw new Error(`ASSERT FAILED: ${label}`);
  }
  checks.push(`PASS ${label} (+${((Date.now() - startedAt) / 1000).toFixed(1)}s)`);
}

async function main() {
  const registry = new ModelRegistry(modelDescriptors, stateStore);
  assert(registry.getCurrentId() === "deepseek-v3", "默认模型为 deepseek-v3");
  assert(registry.list().length === 2, "模型列表包含两个可用模型");

  const agent = new ModelAgent(registry, []);

  // 1. 非流式便利方法：消费同一条事件流
  const answer = await agent.invoke("请只回复 OK 两个字母");
  assert(answer.trim().length > 0, `invoke 返回非空答案（长度 ${answer.trim().length}）`);

  // 2. 流式事件流：delta 可拼接且与 done 的完整文本一致
  let deltaText = "";
  let deltaCount = 0;
  let doneText: string | undefined;
  for await (const event of agent.run("请依次输出：1、2、3")) {
    if (event.type === "delta") {
      deltaText += event.text;
      deltaCount++;
    }
    if (event.type === "done") {
      doneText = event.text;
    }
    if (event.type === "error") {
      throw new Error(`stream error: ${event.message}`);
    }
  }
  assert(deltaCount > 0, `流式收到 ${deltaCount} 个 delta`);
  assert(doneText === deltaText, "done 事件与 delta 拼接结果一致");

  // 3. 切换模型并验证持久化
  await agent.switchModel("deepseek-r1");
  const reloaded = new ModelRegistry(modelDescriptors, stateStore);
  assert(reloaded.getCurrentId() === "deepseek-r1", "切换后的模型已持久化");
  const switchedAnswer = await agent.invoke("请只回复 OK 两个字母");
  assert(
    switchedAnswer.trim().length > 0,
    `切换后仍可提问回答（长度 ${switchedAnswer.trim().length}）`,
  );

  // 4. 取消：第一个 delta 后中止，必须收到 aborted 收尾事件
  const controller = new AbortController();
  let aborted = false;
  let sawDelta = false;
  for await (const event of agent.run("请详细讲一个至少五百字的故事", {
    signal: controller.signal,
  })) {
    if (event.type === "delta" && !sawDelta) {
      sawDelta = true;
      controller.abort();
    }
    if (event.type === "error" && event.code === "aborted") {
      aborted = true;
      break;
    }
  }
  assert(sawDelta && aborted, "取消请求收到 aborted 收尾事件");

  console.log(checks.join("\n"));
  console.log(`E2E ALL PASSED (${checks.length} checks)`);
}

Promise.race([
  main().then(() => process.exit(0)),
  new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("E2E TIMEOUT after 180s")), 180000),
  ),
]).catch((error) => {
  console.error(checks.join("\n"));
  console.error(error);
  process.exit(1);
});
