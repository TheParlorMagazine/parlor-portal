'use client'

import { useCallback, useState } from 'react'
import styles from './publicEvents.module.css'

export default function PublicEventHero({ image, children }) {
  const [portrait, setPortrait] = useState(false)
  const measure = useCallback(node => {
    if (node?.naturalWidth) setPortrait(node.naturalHeight > node.naturalWidth)
  }, [])

  return (
    <header className={portrait ? styles.portraitHero : undefined}>
      {image && (
        <img
          ref={measure}
          className={styles.detailCover}
          src={image}
          alt=""
          onLoad={event => measure(event.currentTarget)}
          onError={() => setPortrait(false)}
        />
      )}
      <div className={styles.detailHeading}>{children}</div>
    </header>
  )
}
