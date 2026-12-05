'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '../../../../lib/supabase'
import styles from '../../../_components/publicEvents.module.css'

export default function EventRegistration({ id, eventPath, confirmation, googleUrl }) {
  const router = useRouter()
  const returnTo = `${eventPath}/register`
  const destination = `${returnTo}?confirmed=1`
  const [result, setResult] = useState({ status: 'loading' })
  const pending = useRef(null)

  useEffect(() => {
    let active = true
    if (!pending.current) {
      pending.current = (async () => {
        const { data, error } = await createClient().auth.getSession()
        if (error) throw error
        if (!data.session) return { status: 'guest' }
        const response = await fetch(`/api/portal/events/${id}${confirmation ? '' : '/rsvp'}`, {
          method: confirmation ? 'GET' : 'POST',
          headers: { Authorization: `Bearer ${data.session.access_token}` },
          cache: 'no-store',
        })
        if (response.status === 401) return { status: 'guest' }
        if (response.status === 409) return { status: 'screening' }
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Could not complete registration.')
        return { status: (confirmation ? body.my_status : body.status) || 'unregistered' }
      })()
    }
    pending.current.then(value => {
      if (!active) return
      if (!confirmation && ['going', 'waitlist', 'host'].includes(value.status)) {
        router.replace(destination)
        return
      }
      setResult(value)
    }).catch(error => {
      if (active) setResult({ status: 'error', message: error.message })
    })
    return () => { active = false }
  }, [confirmation, destination, id, router])

  if (result.status === 'loading') return <p role="status">{confirmation ? 'Checking your registration…' : 'Preparing your registration…'}</p>
  if (result.status === 'guest') {
    const next = encodeURIComponent(confirmation ? destination : returnTo)
    return (
      <section>
        <h2>{confirmation ? 'Sign in to see your registration' : 'Register for this event'}</h2>
        <p>Already a member? Sign in to continue.{!confirmation && ' New to The Parlor? Create a free account and confirm your email to complete registration.'}</p>
        <div className={styles.registrationActions}>
          <a className={styles.action} href={`/login?returnTo=${next}`}>Sign in</a>
          {!confirmation && <a className={styles.action} href={`/signup?returnTo=${next}`}>Create a free account</a>}
        </div>
      </section>
    )
  }
  if (result.status === 'waitlist') {
    return <section><h2>You’re on the waitlist</h2><p>We’ll email you if a spot opens and your attendance is confirmed.</p></section>
  }
  if (result.status === 'going' || result.status === 'host') {
    return (
      <section>
        <h2>{result.status === 'going' ? 'You’re registered to attend' : 'You have host access'}</h2>
        {result.status === 'going' && <p>You’ll receive the event details by email shortly.</p>}
        {googleUrl && (
          <div className={styles.registrationActions}>
            <a className={styles.action} href={googleUrl} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
            <a className={styles.action} href={`/api/portal/events/${id}/ics`}>Add to Apple Calendar (.ics)</a>
          </div>
        )}
      </section>
    )
  }
  if (result.status === 'screening') {
    return <p><a href={`/portal/events/${id}`}>View screening registration and tickets →</a></p>
  }
  if (result.status === 'error') {
    return <p role="alert">{result.message} <a href={returnTo + (confirmation ? '?confirmed=1' : '')}>Try again</a></p>
  }
  return <p>You don’t have a confirmed RSVP. <a href={returnTo}>Register for this event</a></p>
}
