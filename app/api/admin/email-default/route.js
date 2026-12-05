import { requireUser, serviceClient, memberOf } from '../../../../lib/apiAuth'
import { renderDefaultEmail } from '../../../../lib/emails'

const ROLES = ['admin', 'editor', 'social_admin']
const SITE = 'https://theparlormagazine.com'

// Sample data so the built-in design renders realistically in the editor preview.
const SAMPLE = {
  ...Object.fromEntries(['purchase','access','reminder','refund'].map(purpose=>[`film_ticket_${purpose}`,{filmTitle:'The Land We Keep',amount:'$7.99',when:'January 20, 2027',viewingUrl:'https://example.com/viewing',instructions:'Use the access link during the viewing window.',expires:'January 22, 2027',qa:'Filmmaker Q&A after the screening',forumUrl:`${SITE}/portal/film-club`}])) ,
  welcome: { name: 'Maya' },
  weekly_digest: { name: 'Maya', notifications: [{ type: 'reply', message: 'Someone replied to your thread in The Reading Room.' }, { type: 'event', message: 'New event: Democracy Salon with DemCon.' }], unread: { count: 2, threads: [{ subject: 'Editorial feedback' }] } },
  password_reset: { name: 'Maya', resetUrl: `${SITE}/auth/reset-password?token=sample` },
  payment_confirmed: { name: 'Maya', planName: "Reader's Circle", amount: 10 },
  item_purchase: { name: 'Maya', title: 'Songs for a Society Falling Apart', slug: 'songs-for-a-society-falling-apart', itemType: 'article', amount: 250, currency: 'usd' },
  payment_failed: { name: 'Maya', planName: "Reader's Circle" },
  plan_upgraded: { name: 'Maya', oldPlan: "Reader's Circle", newPlan: 'Printing Press' },
  cancellation: { name: 'Maya', planName: 'Printing Press' },
  film_club_rsvp: { eventTitle: 'The Land We Keep', eventUrl: `${SITE}/portal/events/sample` },
  film_club_reminder: { eventTitle: 'The Land We Keep', eventWhen: 'Saturday, December 12, 2026 · 7:00 PM EST', kinemaUrl: 'https://kinema.com' },
  film_club_discussion: { eventTitle: 'The Land We Keep', forumUrl: `${SITE}/portal/forums/sample` },
  event_registration: {
    kind: 'waitlist',
    eventTitle: 'Democracy Salon with DemCon',
    message: 'You’re on the waitlist for “Democracy Salon with DemCon”, position 2. Your attendance is not confirmed.',
    eventUrl: `${SITE}/portal/events/sample`,
  },
  event_rsvp: { name: 'Maya', title: 'Democracy Salon with DemCon', when: 'Friday, October 10, 2026 · 6:00 PM', where: 'Online', eventUrl: `${SITE}/portal/events/sample`, forumUrl: `${SITE}/portal/forums/sample`, joinUrl: 'https://example.com/meeting' },
  event_reminder: { name: 'Maya', title: 'Democracy Salon with DemCon', when: 'Friday, October 10, 2026 · 6:00 PM', eventUrl: `${SITE}/portal/events/sample` },
  forum_invite: { forumName: 'The Reading Room', inviterName: 'Lindsey', joinUrl: `${SITE}/portal/join/sample` },
  order_confirmation: { name: 'Maya', order: { order_number: 'PARLOR-1042', subtotal_cents: 2500, shipping_cents: 500, total_cents: 3000, currency: 'usd' }, items: [{ product_name: 'The Parlor Tote', quantity: 1, unit_price_cents: 2500 }] },
  order_shipped: { name: 'Maya', order: { order_number: 'PARLOR-1042', carrier: 'USPS', tracking_number: '9400 1000 0000 0000', tracking_url: 'https://tools.usps.com' } },
  print_shipped: { name: 'Maya', issueTitle: 'Vol. 2 — Winter 2026', carrier: 'USPS', trackingNumber: '9400 1000 0000 0000', estimatedArrival: '2026-10-15', trackingUrl: 'https://tools.usps.com' },
}

// GET ?type= → the built-in design HTML for that email, with sample data.
export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  const me = await memberOf(serviceClient(), user.id)
  if (!ROLES.includes(me.role)) return Response.json({ error: 'Forbidden' }, { status: 403 })

  const type = new URL(request.url).searchParams.get('type')
  if (!type) return Response.json({ error: 'type required' }, { status: 400 })
  const html = renderDefaultEmail(type, SAMPLE[type] || {})
  return Response.json({ html })
}
