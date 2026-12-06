import { requireUser, serviceClient, memberOf } from '../../../../../lib/apiAuth'
import { gatherNewsletter } from '../../../../../lib/composeNewsletter'
import { countSubscribers, emailWithFooter } from '../../../../../lib/sendCampaign'

const ROLES = ['admin', 'editor', 'social_admin']

// GET → the CURRENT newsletter as it would send right now (live template).
async function preview(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  const db = serviceClient()
  const me = await memberOf(db, user.id)
  if (!ROLES.includes(me.role)) return Response.json({ error: 'Forbidden' }, { status: 403 })

  let emailHeaderOverride = null
  if (request.method === 'POST') {
    const body = await request.json().catch(() => null)
    const { subject, preheader, intro, background } = body?.emailHeader || {}
    if (typeof subject !== 'string' || subject.length > 200 ||
        typeof preheader !== 'string' || preheader.length > 250 ||
        typeof intro !== 'string' || intro.length > 50000 ||
        typeof background !== 'string' || (background && !/^#[0-9a-f]{6}$/i.test(background))) {
      return Response.json({ error: 'Check the subject, preheader, and intro length.' }, { status: 400 })
    }
    emailHeaderOverride = { subject: subject.trim(), preheader: preheader.trim(), intro, background }
  }

  const baseUrl = 'https://theparlormagazine.com'
  const sp = new URL(request.url).searchParams
  const sections = {}
  for (const key of ['announcement', 'issuPromo', 'issueArticles', 'articles', 'upcomingEvents', 'featuredEvent', 'otherEvents', 'shopAd', 'support']) {
    if (sp.has(key)) sections[key] = sp.get(key) !== 'false'
  }
  const supportCopy  = sp.get('supportCopy')  || ''
  const supportTitle = sp.get('supportTitle') || ''
  const supportBtn1  = sp.get('supportBtn1')  || ''
  const supportBtn2  = sp.get('supportBtn2')  || ''
  const announcementOverride = {
    title: sp.get('annTitle') ?? null,
    text:  sp.get('annText')  ?? null,
    url:   sp.get('annUrl')   ?? null,
    img:   sp.get('annImg')   ?? null,
    btn:   sp.get('annBtn')   ?? null,
  }
  const hasAnnOverride = Object.values(announcementOverride).some(v => v !== null)
  const nl = await gatherNewsletter(db, { baseUrl, sections, supportCopy, supportTitle, supportBtn1, supportBtn2, emailHeaderOverride, announcementOverride: hasAnnOverride ? announcementOverride : null })
  const recipientCount = await countSubscribers(db)
  return Response.json({
  ...nl,
  html: emailWithFooter(nl.html, null, baseUrl),
  recipientCount
})
}

export const GET = preview
export const POST = preview
