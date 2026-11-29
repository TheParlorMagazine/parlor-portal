'use client'

import { useEffect, useId, useState } from 'react'
import styles from './ResendConfirmation.module.css'

export default function ResendConfirmation({ email = '', returnTo = '/' }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const [address, setAddress] = useState(email)
  const [busy, setBusy] = useState(false)
  const [remaining, setRemaining] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { setAddress(email) }, [email])
  useEffect(() => {
    if (!remaining) return
    const timer = setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000)
    return () => clearTimeout(timer)
  }, [remaining])

  async function resend() {
    if (busy || remaining) return
    setBusy(true); setError(''); setMessage('')
    try {
      const response = await fetch('/api/auth/resend-confirmation', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, returnTo }),
      })
      const data = await response.json()
      if (!response.ok) {
        if (response.status === 429) setRemaining(Math.min(900, Math.max(60, Number(response.headers.get('Retry-After')) || 60)))
        throw new Error(data.error || 'Please try again shortly.')
      }
      setRemaining(60)
      setMessage('If this address has an account awaiting confirmation, a new confirmation email has been requested. Check your inbox and spam folder.')
    } catch (error) { setError(error.message || 'Please check your connection and try again.') }
    finally { setBusy(false) }
  }

  return <div className={styles.resend}>
    <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      Didn’t get the confirmation email? <span>{open ? 'Close' : 'Resend'}</span>
    </button>
    {open && <div id={panelId} className={styles.panel}>
      <label className={styles.label} htmlFor={`${panelId}-email`}>Email address</label>
      <input id={`${panelId}-email`} className={styles.input} type="email" autoComplete="email" value={address} onChange={event => setAddress(event.target.value)} />
      <button type="button" className={styles.submit} onClick={resend} disabled={busy || remaining > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim())}>
        {busy ? 'Sending…' : remaining ? `Try again in ${remaining}s` : 'Resend confirmation email'}
      </button>
      {message && <p className={styles.message} role="status">{message}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>}
  </div>
}
