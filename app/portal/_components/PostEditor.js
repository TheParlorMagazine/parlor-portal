'use client'

import { useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import Image from '@tiptap/extension-image'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { postLink, sanitizePostHtml } from '../../../lib/postFormatting'
import styles from './postFormatting.module.css'

export default function PostEditor({ onChange, onImages, initialPost }) {
  const [linkError, setLinkError] = useState('')
  const editor = useEditor({
    immediatelyRender: false,
    content: initialPost?.body_html ? sanitizePostHtml(initialPost.body_html) : {
      type: 'doc',
      content: (initialPost?.body || '').split('\n').map(line => ({
        type: 'paragraph',
        content: line ? [{ type: 'text', text: line }] : [],
      })),
    },
    autofocus: true,
    extensions: [
      StarterKit.configure({
        blockquote: false,
        bulletList: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        orderedList: false,
        strike: false,
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, isAllowedUri: url => Boolean(postLink(url)) },
      }),
      Image,
      Placeholder.configure({ placeholder: 'What are you thinking? Share with The Parlor…' }),
    ],
    editorProps: {
      attributes: { role: 'textbox', 'aria-label': 'Post body', 'aria-multiline': 'true' },
      handleDrop(view, event) {
        const files = Array.from(event.dataTransfer?.files || []).filter(file => file.type.startsWith('image/'))
        if (!files.length) return false
        event.preventDefault()
        const point = view.posAtCoords({ left: event.clientX, top: event.clientY })
        onImages(files, urls => {
          if (!editor.isDestroyed && urls.length) {
            const position = Math.min(point?.pos ?? editor.state.selection.to, editor.state.doc.content.size)
            editor.chain().focus().insertContentAt(position, urls.map(src => ({ type: 'image', attrs: { src } }))).run()
          }
        })
        return true
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getText(), editor.isEmpty ? '' : editor.getHTML()),
  })
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold'),
      italic: editor?.isActive('italic'),
      underline: editor?.isActive('underline'),
      link: editor?.isActive('link'),
      paragraph: editor?.isActive('paragraph'),
      heading: [1, 2, 3].find(level => editor?.isActive('heading', { level })),
    }),
  })

  function editLink() {
    const url = window.prompt('Enter a link URL, or clear it to remove the link.', editor.getAttributes('link').href || '')
    if (url === null) return
    const href = postLink(url.trim())
    if (url.trim() && !href) {
      setLinkError('Enter a full URL starting with https:// or http://.')
      return
    }
    setLinkError('')
    const chain = editor.chain().focus().extendMarkRange('link')
    if (!href) chain.unsetLink().run()
    else if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run()
    } else chain.setLink({ href }).run()
  }

  if (!editor || !active) return null
  return (
    <div className={styles.editor}>
      <div className={styles.toolbar} role="group" aria-label="Post formatting">
        <button type="button" aria-label="Bold" aria-pressed={active.bold} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></button>
        <button type="button" aria-label="Italic" aria-pressed={active.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></button>
        <button type="button" aria-label="Underline" aria-pressed={active.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></button>
        <button type="button" aria-label="Hyperlink" title="Hyperlink" aria-pressed={active.link} onClick={editLink}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7 .5l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.5l-4 4a5 5 0 0 0 7 7l2-2" />
          </svg>
        </button>
        <div className={styles.textStyle}>
          <select aria-label="Text style" value={active.heading || ''} onChange={event => {
            const level = Number(event.target.value)
            const chain = editor.chain().focus()
            if (level) chain.setHeading({ level }).run()
            else chain.setParagraph().run()
          }}>
            <option value="">P</option>
            <option value="1">H1</option>
            <option value="2">H2</option>
            <option value="3">H3</option>
          </select>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="m3 4.5 3 3 3-3" />
          </svg>
        </div>
      </div>
      {linkError && <p role="alert">{linkError}</p>}
      <EditorContent editor={editor} className={styles.formatted} />
    </div>
  )
}
