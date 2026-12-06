import { parseDocument } from 'htmlparser2'
import { campaignLinkUrl, styleCampaignContent } from './campaignEmailStyles'
import { esc, processIntroForEmail } from './campaignRenderer'

const tags = new Set(['p', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr'])
const blocked = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math', 'template'])
const alignments = new Set(['left', 'center', 'right', 'justify'])

export function cleanNewsletterIntro(html) {
  function render(node) {
    if (node.type === 'text') return esc(node.data)
    const tag = node.name
    if (blocked.has(tag)) return ''
    const attrs = node.attribs || {}
    const content = (node.children || []).map(render).join('')
    if (tag === 'br' || tag === 'hr') return `<${tag}>`
    if (tag === 'img') {
      const src = campaignLinkUrl(attrs.src)
      if (!/^https?:\/\//i.test(src)) return ''
      const align = ['left', 'right', 'center', 'full'].includes(attrs['data-align']) ? attrs['data-align'] : 'full'
      const width = Number(attrs['data-width'])
      return `<img src="${esc(src)}" alt="${esc(attrs.alt)}" data-align="${align}"${Number.isInteger(width) && width >= 10 && width <= 100 ? ` data-width="${width}"` : ''}>`
    }
    if (tag === 'a') {
      const href = campaignLinkUrl(attrs.href)
      if (!href) return content
      const button = attrs['data-campaign-button'] === 'true'
        ? ' data-campaign-button="true" style="display:inline-block;padding:11px 24px;background:#0a0a0a;color:#ffffff;text-decoration:none;font-weight:600;"'
        : ''
      return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer"${button}>${content}</a>`
    }
    if (!tags.has(tag)) return content
    const alignment = attrs.style?.match(/(?:^|;)\s*text-align:\s*([a-z]+)\s*(?:;|$)/i)?.[1]?.toLowerCase()
    return `<${tag}${alignments.has(alignment) ? ` style="text-align:${alignment};"` : ''}>${content}</${tag}>`
  }

  return parseDocument(html).children.map(render).join('')
}

export function newsletterIntroHtml({ intro = '', background = '' }) {
  const clean = cleanNewsletterIntro(intro)
  if (!/<(?:img|hr)\b/i.test(clean) && !clean.replace(/<[^>]*>|&nbsp;|\s/g, '')) return ''
  const bg = /^#[0-9a-f]{6}$/i.test(background) && background.toLowerCase() !== '#ffffff'
    ? `background:${background};padding:16px;`
    : ''
  return `<div style="font-size:15px;line-height:1.7;color:#444;margin:0 0 24px;display:flow-root;${bg}">${styleCampaignContent(processIntroForEmail(clean))}<div style="clear:both;"></div></div>`
}
