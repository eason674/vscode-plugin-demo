import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { isChatEvent } from '@/common/chatEvent'
import { markdownHtml } from '@/common/marked'
import { useChatStore } from '@/stores/chat'

const waitForFrame = () => new Promise((resolve) => setTimeout(resolve, 30))

const createStore = () => {
  setActivePinia(createPinia())
  return useChatStore()
}

const test = async (name: string, run: () => Promise<void> | void) => {
  await run()
  console.log(`PASS ${name}`)
}

const main = async () => {
  await test('拒绝字段缺失或未知类型的 IPC 事件', () => {
    assert.equal(isChatEvent(null), false)
    assert.equal(isChatEvent({ type: 'delta', messageId: 'm1' }), false)
    assert.equal(isChatEvent({ type: 'unknown', messageId: 'm1' }), false)
    assert.equal(
      isChatEvent({ type: 'delta', messageId: 'm1', text: 'OK' }),
      true,
    )
  })

  await test('高频 delta 按帧合并且保留换行', async () => {
    const store = createStore()
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })

    for (const chunk of ['第一行\n', '第二', '行\n\n', '结束']) {
      store.applyChatEvent({ type: 'delta', messageId: 'm1', text: chunk })
    }

    assert.equal(store.messagesList[0]?.content, '')
    await waitForFrame()
    assert.equal(store.messagesList[0]?.content, '第一行\n第二行\n\n结束')
    assert.equal(store.waiting.status, true)
  })

  await test('重复 start 不生成重复消息，done 以完整文本收敛', async () => {
    const store = createStore()
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })
    store.applyChatEvent({ type: 'delta', messageId: 'm1', text: '旧内容' })
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })
    store.applyChatEvent({
      type: 'message_done',
      messageId: 'm1',
      modelId: 'model-a',
      text: '最终完整内容',
    })

    assert.equal(store.messagesList.length, 1)
    assert.equal(store.messagesList[0]?.content, '最终完整内容')
    assert.equal(store.messagesList[0]?.status, 'done')
    assert.equal(store.waiting.status, false)
  })

  await test('delta 先于 start 到达时仍能恢复并合并', async () => {
    const store = createStore()
    store.applyChatEvent({ type: 'delta', messageId: 'm1', text: '先到的内容' })
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })

    assert.equal(store.messagesList.length, 1)
    assert.equal(store.messagesList[0]?.content, '先到的内容')
    assert.equal(store.messagesList[0]?.model, 'model-a')
  })

  await test('工具结束事件能补齐并关联执行记录', () => {
    const store = createStore()
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })
    store.applyChatEvent({
      type: 'tool_start',
      messageId: 'm1',
      toolName: 'search',
      toolInput: { query: 'stream' },
    })
    store.applyChatEvent({
      type: 'tool_end',
      messageId: 'm1',
      toolName: 'search',
      toolResult: ['result'],
    })

    assert.deepEqual(store.messagesList[0]?.toolExecutions, [
      {
        toolName: 'search',
        toolInput: { query: 'stream' },
        toolResult: ['result'],
        status: 'completed',
        timestamp: store.messagesList[0]?.toolExecutions?.[0]?.timestamp,
      },
    ])
  })

  await test('错误作为独立状态展示，不污染模型正文', async () => {
    const store = createStore()
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })
    store.applyChatEvent({ type: 'delta', messageId: 'm1', text: '部分回答' })
    store.applyChatEvent({
      type: 'message_error',
      messageId: 'm1',
      message: '网络中断',
    })

    assert.equal(store.messagesList[0]?.content, '部分回答')
    assert.equal(store.messagesList[0]?.error, '网络中断')
    assert.equal(store.messagesList[0]?.status, 'error')
    assert.equal(store.waiting.status, false)
  })

  await test('取消请求等待后端终态，取消结果保留增量内容', async () => {
    const store = createStore()
    store.applyChatEvent({ type: 'message_start', messageId: 'm1', modelId: 'model-a' })
    store.applyChatEvent({ type: 'delta', messageId: 'm1', text: '已生成的部分' })
    store.requestCancel()

    assert.equal(store.waiting.status, true)
    assert.equal(store.waiting.text, '正在停止生成...')
    assert.equal(store.messagesList[0]?.cancelRequested, true)

    store.applyChatEvent({
      type: 'message_done',
      messageId: 'm1',
      modelId: 'model-a',
      text: '已生成的部分',
      cancelled: true,
    })

    assert.equal(store.waiting.status, false)
    assert.equal(store.messagesList[0]?.cancelled, true)
    assert.equal(store.messagesList[0]?.content, '已生成的部分')
  })

  await test('旧消息终态不会提前关闭新请求的等待状态', () => {
    const store = createStore()
    store.applyChatEvent({ type: 'message_start', messageId: 'old', modelId: 'model-a' })
    store.applyChatEvent({
      type: 'message_done',
      messageId: 'old',
      modelId: 'model-a',
      text: '旧回答',
    })
    store.applyChatEvent({ type: 'message_start', messageId: 'new', modelId: 'model-a' })
    store.applyChatEvent({
      type: 'message_done',
      messageId: 'old',
      modelId: 'model-a',
      text: '旧回答',
    })

    assert.equal(store.waiting.status, true)
    assert.equal(store.messagesList.find((item) => item.id === 'new')?.status, 'streaming')
  })

  await test('Markdown 渲染保留格式并拦截脚本与可执行 URL', () => {
    const html = markdownHtml(
      '# 标题\n\n[安全链接](https://example.com)\n\n[危险链接](javascript:alert(1))\n\n<script>alert(1)</script>',
    )

    assert.match(html, /<h1>标题<\/h1>/)
    assert.match(html, /href="https:\/\/example\.com"/)
    assert.doesNotMatch(html, /href="javascript:/i)
    assert.doesNotMatch(html, /<script>/i)
  })

  console.log('WEBVIEW CHAT TESTS ALL PASSED')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
