'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import SiteHeader from '../_components/SiteHeader'
import SiteFooter from '../_components/SiteFooter'
import { READERS_CIRCLE_ID } from '../../lib/plans'
import { useCurrency } from '../../lib/useCurrency'

const ff = "'Source Serif 4', Georgia, serif"
const ffH = "'Playfair Display', Georgia, serif"

// Same-numeral geo pricing: same number across currencies ($7/€7/£7), symbol by region.
const plan = {
  id: READERS_CIRCLE_ID,
  label: "Reader's Circle",
  // Engraving of a woman reading in a chair — file lives in public/plans/
  image: '/plans/readers-circle.png',
  amount: 7, period: '/ month',
  color: '#7a2531',
  desc: 'Full digital access — all articles, audio, and exclusive member content.',
  perks: ['Unlimited article access', 'Audio & video content', 'Member exclusive book club – coming soon', '20% off on all screenings through our Film Club'],
}

const PLAN_IMG_BG = '#f2b8c6'

function PlansPageInner({ perks }) {
  const searchParams = useSearchParams()
  const returnTo = searchParams.get('returnTo')
  const { symbol } = useCurrency()

  return (
    <div style={{ background: '#fff', minHeight: '100vh' }}>
      <SiteHeader />

      <div style={{ maxWidth: '840px', margin: '0 auto', padding: '80px 24px 100px' }}>
        <div style={{ textAlign: 'center', marginBottom: '56px' }}>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.14em', color: '#7a2531', marginBottom: '14px', fontFamily: ff }}>
            Become a member
          </div>
          <h1 style={{ fontFamily: ffH, fontSize: '40px', color: '#0a0a0a', marginBottom: '14px' }}>
            Support the work you read
          </h1>
          <p style={{ fontFamily: ff, fontSize: '16px', color: '#555', maxWidth: '520px', margin: '0 auto', lineHeight: '1.6' }}>
            Sustain independent writing and get full access to everything The Parlor publishes.
          </p>
        </div>

        <div style={{
          maxWidth: '480px', margin: '0 auto',
          border: '1px solid #e8e8e8', borderRadius: '14px', overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }}>
          <div style={{
            background: PLAN_IMG_BG, height: '210px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
          }}>
            {plan.image && (
              <img
                src={plan.image}
                alt={plan.label}
                style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center', display: 'block' }}
              />
            )}
          </div>
          <div style={{ padding: '32px', display: 'flex', flexDirection: 'column', flex: 1 }}>
            <h2 style={{ fontFamily: ffH, fontSize: '22px', color: '#0a0a0a', margin: '0 0 6px' }}>
              {plan.label}
            </h2>
            <div style={{ fontFamily: ff, fontSize: '20px', fontWeight: '600', color: plan.color, marginBottom: '16px' }}>
              {symbol}{plan.amount} {plan.period}
            </div>
            <p style={{ fontFamily: ff, fontSize: '14px', color: '#555', lineHeight: '1.6', marginBottom: '20px' }}>
              {plan.desc}
            </p>
            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 28px', flex: 1 }}>
              {(perks ?? plan.perks).map(perk => (
                <li key={perk} style={{ fontFamily: ff, fontSize: '13.5px', color: '#333', marginBottom: '10px', display: 'flex', gap: '8px', alignItems: 'baseline' }}>
                  <span style={{ color: plan.color }}>—</span>
                  {perk}
                </li>
              ))}
            </ul>
            <a
              href={`/checkout-relay?planId=${plan.id}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`}
              style={{
                display: 'block', textAlign: 'center', padding: '13px', borderRadius: '8px',
                background: '#0a0a0a', color: '#fff', textDecoration: 'none',
                fontFamily: ff, fontSize: '14px', fontWeight: '600', letterSpacing: '0.02em',
              }}
            >
              Subscribe to {plan.label}
            </a>
          </div>
        </div>
      </div>

      <SiteFooter />
    </div>
  )
}

export default function PlansPageClient({ perks }) {
  return (
    <Suspense fallback={null}>
      <PlansPageInner perks={perks} />
    </Suspense>
  )
}
