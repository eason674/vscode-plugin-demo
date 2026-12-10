import { ref } from 'vue'
import { useChatStore } from '@/stores/chat'
import { sendMessage } from '@/common/vscode'
import { webviewReqCommand } from '@/common/commandname'

// 输入框绑定值
export const inputValue = ref('')
export const inputPlaceholder = '请输入你的问题，按enter发送'

let chatStore: ReturnType<typeof useChatStore> | null = null

export const handleEnter = () => {
  const content = inputValue.value.trim()
  if (!content) return

  chatStore ??= useChatStore()
  if (chatStore.waiting.status) return

  chatStore.addMessages({ role: 'user', content })
  chatStore.updateWaiting(true)

  sendMessage({
    command: webviewReqCommand.CHAT_REQUEST,
    data: { content },
  })

  inputValue.value = ''
}
