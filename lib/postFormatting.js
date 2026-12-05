import { parseDocument } from 'htmlparser2'

const allowed = new Set(['p', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u'])
const blocked = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math', 'template'])
const escape = text => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]))

export function postLink(value) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

export function sanitizePostHtml(html) {
  function render(node) {
    if (node.type === 'text') return escape(node.data)
    const tag = node.name
    if (blocked.has(tag)) return ''
    const content = (node.children || []).map(render).join('')
    if (tag === 'a') {
      const href = postLink(node.attribs?.href)
      return href ? `<a href="${escape(href)}" rel="noopener noreferrer" target="_blank">${content}</a>` : content
    }
    if (tag === 'img') {
      const src = postLink(node.attribs?.src)
      return src ? `<img src="${escape(src)}" alt="${escape(node.attribs?.alt || '')}" loading="lazy">` : ''
    }
    if (tag === 'br') return '<br>'
    return allowed.has(tag) ? `<${tag}>${content}</${tag}>` : content
  }
  return parseDocument(html).children.map(render).join('')
}

export function formattedPostText(html) {
  function read(node) {
    if (node.type === 'text') return node.data
    const content = (node.children || []).map(read).join('')
    return ['p', 'br', 'h1', 'h2', 'h3'].includes(node.name) ? content + '\n' : content
  }
  return read(parseDocument(html)).trim()
}

export function firstPostLink(html) {
  function find(node) {
    if (node.name === 'a') return postLink(node.attribs?.href)
    for (const child of node.children || []) {
      const url = find(child)
      if (url) return url
    }
    return ''
  }
  return find(parseDocument(html))
}
