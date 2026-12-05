'use client'

import { useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { postLink } from '../../../lib/postFormatting'
import styles from './postFormatting.module.css'

export default function PostEditor({ onChange }) {
  const [linkError, setLinkError] = useState('')
  const editor = useEditor({
    immediatelyRender: false,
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
      Placeholder.configure({ placeholder: 'What are you thinking? Share with The Parlor…' }),
    ],
    editorProps: { attributes: { role: 'textbox', 'aria-label': 'Post body', 'aria-multiline': 'true' } },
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
        <button type="button" aria-pressed={active.link} onClick={editLink}>Link</button>
        {[1, 2, 3].map(level => (
          <button key={level} type="button" aria-label={`Heading ${level}`} aria-pressed={active.heading === level} onClick={() => editor.chain().focus().setHeading({ level }).run()}>H{level}</button>
        ))}
        <button type="button" aria-label="Paragraph" aria-pressed={active.paragraph} onClick={() => editor.chain().focus().setParagraph().run()}>P</button>
      </div>
      {linkError && <p role="alert">{linkError}</p>}
      <EditorContent editor={editor} className={styles.formatted} />
    </div>
  )
}
