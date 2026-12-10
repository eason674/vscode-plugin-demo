<template>
  <article class="model-message-container" :class="`status-${item.status ?? 'done'}`">
    <div class="title">
      <span>模型：{{ item.model || '未知模型' }}</span>
      <span class="status-label" :class="{ active: isStreaming }" aria-live="polite">
        {{ statusText }}
      </span>
    </div>

    <ToolExecution
      v-if="item.toolExecutions && item.toolExecutions.length > 0"
      :toolExecutions="item.toolExecutions"
    />

    <div
      v-if="item.content || isStreaming"
      class="_text"
      :class="{ 'is-streaming': isStreaming }"
    >
      <div v-if="isStreaming" class="streaming-text">{{ item.content }}</div>
      <div v-else class="markdown-body" v-html="responseHtml"></div>
    </div>
    <div v-if="item.error" class="error-message" role="alert">
      <strong>请求失败</strong>
      <span>{{ item.error }}</span>
    </div>
    <div v-if="item.cancelled" class="cancelled">已停止生成</div>
    <Toolbar v-if="item.status === 'done'" @copy="handleCopy" />
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Toolbar from './Toolbar.vue'
import ToolExecution from './ToolExecution.vue'
import { markdownHtml } from '../common/marked'
import { Message } from '@arco-design/web-vue'
import type { IChatMessage } from '@/stores/types/chat'

const props = defineProps({
  item: {
    type: Object as () => IChatMessage,
    required: true,
  },
})

const isStreaming = computed(() => props.item.status === 'streaming')

const statusText = computed(() => {
  if (props.item.cancelRequested) return '正在停止'
  if (isStreaming.value) return '生成中'
  if (props.item.status === 'error') return '失败'
  if (props.item.cancelled) return '已停止'
  return '已完成'
})

// 流式途中保留原始换行；结束后统一渲染安全 Markdown，避免半截语法反复跳动。
const responseHtml = computed(() =>
  props.item.status === 'done' || props.item.status === 'error'
    ? markdownHtml(props.item.content)
    : '',
)

const handleCopy = async () => {
  try {
    await navigator.clipboard.writeText(props.item.content)
    Message.info('已复制')
  } catch {
    Message.error('复制失败')
  }
}
</script>

<style scoped lang="scss">
.model-message-container {
  margin: 12px 0 0;
  width: 100%;

  .title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-weight: 600;
    padding: 4px 2px 8px;
  }

  .status-label {
    flex: none;
    font-size: 11px;
    font-weight: 400;
    color: var(--vscode-descriptionForeground);

    &.active {
      color: var(--vscode-textLink-foreground, #76ed96);
    }
  }

  ._text {
    padding: 10px 12px;
    background: var(--vscode-editorWidget-background, var(--vscode-activityBar-background));
    border: 1px solid var(--vscode-editorWidget-border, transparent);
    border-left: 3px solid var(--vscode-textLink-foreground, #76ed96);
    border-radius: 6px;
    min-height: 22px;
    line-height: 1.65;
  }

  .streaming-text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  ._text.is-streaming .streaming-text::after {
    content: '';
    display: inline-block;
    width: 2px;
    height: 1.1em;
    margin-left: 2px;
    vertical-align: -0.15em;
    background: currentColor;
    animation: cursor-blink 0.9s steps(2, jump-none) infinite;
  }

  .markdown-body {
    overflow-wrap: anywhere;

    :deep(> :first-child) {
      margin-top: 0;
    }

    :deep(> :last-child) {
      margin-bottom: 0;
    }

    :deep(p) {
      margin: 0 0 0.75em;
    }

    :deep(ul),
    :deep(ol) {
      padding-left: 1.5em;
      margin: 0.5em 0 0.75em;
    }

    :deep(a) {
      color: var(--vscode-textLink-foreground);
    }

    :deep(blockquote) {
      margin: 0.75em 0;
      padding-left: 10px;
      border-left: 3px solid var(--vscode-editorWidget-border);
      color: var(--vscode-descriptionForeground);
    }
  }

  .cancelled {
    margin: 4px 2px 0;
    font-size: 12px;
    color: var(--vscode-descriptionForeground);
  }

  .error-message {
    display: flex;
    gap: 8px;
    margin-top: 6px;
    padding: 8px 10px;
    font-size: 12px;
    color: var(--vscode-errorForeground);
    background: var(--vscode-inputValidation-errorBackground, rgba(255, 0, 0, 0.08));
    border: 1px solid var(--vscode-inputValidation-errorBorder, currentColor);
    border-radius: 5px;
    overflow-wrap: anywhere;
  }
}

@keyframes cursor-blink {
  0%,
  45% {
    opacity: 1;
  }

  55%,
  100% {
    opacity: 0.1;
  }
}
</style>
