import { cleanNewsletterIntro } from '../../../../../lib/newsletterHeader'
import { requireUser, serviceClient, memberOf } from '../../../../../lib/apiAuth'

const ROLES = ['admin', 'editor', 'social_admin']

export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  const db = serviceClient()
  const me = await memberOf(db, user.id)
  if (!ROLES.includes(me.role)) return Response.json({ error: 'Forbidden' }, { status: 403 })

  const { data } = await db.from('newsletter_settings').select('sections, support_title, support_btn1, support_btn2').eq('id', 1).maybeSingle()
  const { data: header } = await db.from('newsletter_settings').select('email_header').eq('id', 1).maybeSingle()
  return Response.json({
    emailHeader: header?.email_header || {},
    sections: data?.sections || {},
    supportTitle: data?.support_title || '',
    supportBtn1:  data?.support_btn1  || '',
    supportBtn2:  data?.support_btn2  || '',
  })
}

export async function PATCH(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  const db = serviceClient()
  const me = await memberOf(db, user.id)
  if (!ROLES.includes(me.role)) return Response.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json().catch(() => ({}))
  if (Object.hasOwn(body || {}, 'emailHeader')) {
    const { subject, preheader, intro, background } = body.emailHeader || {}
    if (typeof subject !== 'string' || subject.length > 200 ||
        typeof preheader !== 'string' || preheader.length > 250 ||
        typeof intro !== 'string' || intro.length > 50000 ||
        typeof background !== 'string' || (background && !/^#[0-9a-f]{6}$/i.test(background))) {
      return Response.json({ error: 'Check the subject, preheader, and intro length.' }, { status: 400 })
    }
    const email_header = {
      subject: subject.replace(/[\r\n]+/g, ' ').trim(),
      preheader: preheader.trim(),
      intro: cleanNewsletterIntro(intro),
      background,
    }
    const { error } = await db.from('newsletter_settings').upsert({ id: 1, email_header })
    if (error) {
      const missingColumn = ['42703', 'PGRST204'].includes(error.code) && error.message?.includes('email_header')
      return Response.json({
        error: missingColumn
          ? 'The newsletter header migration (20261206130000_newsletter_header.sql) must be applied before saving.'
          : 'Could not save the newsletter header.',
      }, { status: 500 })
    }
    return Response.json({ emailHeader: email_header })
  }

  if (Object.hasOwn(body || {}, 'upcomingEvents')) {
    const events = body.upcomingEvents
    if (!Array.isArray(events) || events.length > 100) {
      return Response.json({ error: 'Choose up to 100 upcoming events.' }, { status: 400 })
    }
    const ids = new Set()
    const selection = []
    for (const event of events) {
      const { id, thumbnail = '' } = event || {}
      if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || ids.has(id)) {
        return Response.json({ error: 'Choose each event only once.' }, { status: 400 })
      }
      if (typeof thumbnail !== 'string' || thumbnail.length > 2048) {
        return Response.json({ error: 'Enter a valid thumbnail URL.' }, { status: 400 })
      }
      const url = URL.canParse(thumbnail) ? new URL(thumbnail) : null
      if (thumbnail && (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password)) {
        return Response.json({ error: 'Use an HTTP or HTTPS thumbnail URL.' }, { status: 400 })
      }
      ids.add(id)
      selection.push({ id, thumbnail: url?.href || '' })
    }
    const { error } = await db.from('newsletter_settings').upsert({ id: 1, upcoming_events: selection })
    if (error) return Response.json({ error: 'Could not save upcoming events.' }, { status: 500 })
    return Response.json({ ok: true })
  }

  const { sections, supportTitle, supportBtn1, supportBtn2 } = body
  if (!sections) return Response.json({ error: 'sections required' }, { status: 400 })
  // Save sections first — this always works (column is in the base migration)
  const { error } = await db.from('newsletter_settings').upsert({ id: 1, sections })
  if (error) return Response.json({ error: error.message }, { status: 500 })

  // Save support fields separately — silently skip if columns not yet migrated
  if (supportTitle !== undefined || supportBtn1 !== undefined || supportBtn2 !== undefined) {
    await db.from('newsletter_settings').update({
      support_title: supportTitle || null,
      support_btn1:  supportBtn1  || null,
      support_btn2:  supportBtn2  || null,
    }).eq('id', 1).then(() => {}).catch(() => {})
  }

  return Response.json({ ok: true })
}
