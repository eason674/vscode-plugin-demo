<template>
  <div class="model-message-container">
    <div class="title">模型：{{ item.model }}</div>

    <ToolExecution
      v-if="item.toolExecutions && item.toolExecutions.length > 0"
      :toolExecutions="item.toolExecutions"
    />

    <div class="_text" v-html="responseHtml"></div>
    <div v-if="item.cancelled" class="cancelled">已停止生成</div>
    <Toolbar @copy="handleCopy" v-show="item.status === 'done'" />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import Toolbar from './Toolbar.vue'
import ToolExecution from './ToolExecution.vue'
import { markdownHtml } from '../common/marked'
import { Message } from '@arco-design/web-vue'

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
})

// 流式途中直接显示纯文本；结束后（含非流式一次性返回）统一渲染 markdown
const responseHtml = computed(() =>
  props.item.status === 'done' || props.item.status === 'error'
    ? markdownHtml(props.item.content)
    : props.item.content,
)

const handleCopy = () => {
  navigator.clipboard.writeText(props.item.content).then(() => {
    Message.info('已复制')
  })
}
</script>

<style>
.model-message-container {
  margin: 10px 0 0 0;

  .title {
    font-weight: 600;
    padding: 8px 0;
  }

  ._text {
    padding: 5px 10px;
    background: var(--vscode-activityBar-background);
    border-radius: 5px;
  }

  .cancelled {
    margin-top: 4px;
    font-size: 12px;
    opacity: 0.7;
  }
}
</style>
