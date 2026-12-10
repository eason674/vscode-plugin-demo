import { marked, Renderer } from 'marked'

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const isSafeUrl = (url: string) => {
  const normalized = url.trim().replace(/[\u0000-\u0020]+/g, '').toLowerCase()
  return !/^(?:javascript|vbscript|data):/.test(normalized)
}

const renderer = new Renderer()

// 模型输出属于不可信内容。转义原始 HTML，并拦截可执行 URL，防止 v-html 注入。
renderer.html = ({ text }) => escapeHtml(text)
renderer.link = function ({ href, title, tokens }) {
  const label = this.parser.parseInline(tokens)
  if (!isSafeUrl(href)) return label
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
  return `<a href="${escapeHtml(href)}"${titleAttr} rel="noreferrer noopener">${label}</a>`
}
renderer.image = ({ href, title, text }) => {
  if (!isSafeUrl(href)) return escapeHtml(text)
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
  return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${titleAttr}>`
}

marked.use({
  gfm: true, // 启用 GitHub 风格的 Markdown (默认开启)
  breaks: true, // 允许回车换行 (默认换行需要两个空格)
  pedantic: false, // 尽可能遵循 Markdown.pl 规范（通常关掉）
  renderer,
})

export const markdownHtml = (text: string) => {
  const newtext = preprocessMarkdown(text)
  return marked.parse(newtext)
}

export const preprocessMarkdown = (content: string) => {
  return content
    .replace(/\r\n/g, '\n') // 统一换行符
    .replace(/\n{3,}/g, '\n\n') // 将多个空行减少为两个
}
