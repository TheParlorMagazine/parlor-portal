import { READERS_CIRCLE_ID } from '../../../lib/plans'
import { checkoutOrigin } from '../../../lib/checkoutOrigin'
import Stripe from 'stripe'
import { requireUser, serviceClient } from '../../../lib/apiAuth'
import { ensureStripeCustomer } from '../../../lib/stripeCustomer'
import { currencyForRequest } from '../../../lib/geo'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

const membershipPriceIds = [
  process.env.STRIPE_READERS_CIRCLE_PRICE_ID,
  process.env.STRIPE_PRINTING_PRESS_PRICE_ID,
].filter(Boolean)

export async function POST(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in or create an account before subscribing.' }, { status: 401 })
  try {
    const { planId, successUrl, cancelUrl, coupon } = await request.json()
    const priceId = planId === READERS_CIRCLE_ID && process.env.STRIPE_READERS_CIRCLE_PRICE_ID
    if (!priceId) return Response.json({ error: 'Unknown subscription plan.' }, { status: 400 })
    const origin = checkoutOrigin(request)
    const success = new URL(successUrl || '/portal/subscriptions', origin)
    const cancel = new URL(cancelUrl || '/plans', origin)
    if (success.origin !== origin || cancel.origin !== origin) return Response.json({ error: 'Checkout must return to this site.' }, { status: 400 })
    success.searchParams.set('checkout_session_id', '{CHECKOUT_SESSION_ID}')
    const db = serviceClient()
    const { data: member, error: memberError } = await db.from('members').select('id').eq('id', user.id).single()
    if (memberError || !member) return Response.json({ error: 'Your account is not ready for checkout. Please sign in again or contact us.' }, { status: 409 })
    // Never accept an account id from the browser or silently create guest checkout.
    const customerId = await ensureStripeCustomer(db, stripe, user.id)
    if (!customerId) throw new Error('Could not link a billing account')
    const existing = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 })
    if (existing.data.some(sub => ['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete'].includes(sub.status) && sub.items.data.some(item => membershipPriceIds.includes(item.price.id)))) {
      return Response.json({ url: `${origin}/portal/subscriptions`, alreadySubscribed: true })
    }
    const params = {
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: success.toString().replace('%7BCHECKOUT_SESSION_ID%7D','{CHECKOUT_SESSION_ID}'),
      cancel_url: cancel.toString(),
      client_reference_id: user.id,
      customer: customerId,
      metadata: { userId: user.id, planId },
      subscription_data: { metadata: { userId: user.id, planId } },
    }
    // Apply coupon programmatically (mutually exclusive with allow_promotion_codes).
    if (coupon) {
      params.discounts = [{ coupon }]
    }
    // Same-numeral geo pricing: charge €7/£7 (not FX-converted) via the price's
    // currency_options. A returning customer whose Stripe currency is already
    // locked can't switch — fall back to their existing currency in that case.
    const currency = currencyForRequest(request)
    let session
    try {
      session = await stripe.checkout.sessions.create({ ...params, currency })
    } catch (e) {
      if (/currency/i.test(e?.message || '')) {
        session = await stripe.checkout.sessions.create(params)
      } else { throw e }
    }

    return Response.json({ url: session.url })
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 })
  }
}
