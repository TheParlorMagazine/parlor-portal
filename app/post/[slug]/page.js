import { cardImagePosition, withCardImagePositions } from '../../../lib/articleCardImage'
import { confirmItemCheckout } from '../../../lib/confirmItemCheckout'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { notFound } from 'next/navigation'
import { checkItemAccess } from '../../../lib/checkAccess'
import { hasPaidAccess } from '../../../lib/plans'
import { withRepublicationCardCredits } from '../../../lib/articleCardCredits'
import RepublishedCardCredit from '../../_components/RepublishedCardCredit'
import RepublishedAuthorBios from '../../_components/RepublishedAuthorBios'
import RepublishedByline from '../../_components/RepublishedByline'
import { articleAuthorName } from '../../../lib/articleRepublication'
import ArticleBody from './_components/ArticleBody'
import ParallaxHero from './_components/ParallaxHero'
import { createClient } from '../../../lib/supabase'
import { existsSync } from 'fs'
import path from 'path'
import SiteHeader from '../../_components/SiteHeader'
import SiteFooter from '../../_components/SiteFooter'
import ScrollToTop from '../../_components/ScrollToTop'
import SubscribeWall from './_components/SubscribeWall'
import ArticlePaywallPopup from './_components/ArticlePaywallPopup'
import CommentsSection from './_components/CommentsSection'
import ArticlePromotions from '../../_components/ArticlePromotions'

const db = createClient()

function parseHtmlAttrs(str) {
  const attrs = {}
  const re = /([\w-]+)="([^"]*)"/g
  let m
  while ((m = re.exec(str)) !== null) {
    attrs[m[1]] = m[2]
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'")
  }
  return attrs
}

function parseBodySegments(html) {
  if (!html) return []
  const segments = []
  const pat = /<div\s+data-type="(audio-block|video-block|embed-block|album-block|disclaimer-block)"([^>]*)>\s*<\/div>/gi
  let last = 0
  let m
  while ((m = pat.exec(html)) !== null) {
    if (m.index > last) {
      const chunk = html.slice(last, m.index).trim()
      if (chunk) segments.push({ kind: 'html', content: chunk })
    }
    segments.push({ kind: m[1], attrs: parseHtmlAttrs(m[2]) })
    last = pat.lastIndex
  }
  if (last < html.length) {
    const chunk = html.slice(last).trim()
    if (chunk) segments.push({ kind: 'html', content: chunk })
  }
  return segments
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const { data: article } = await db
    .from('articles')
    .select('title, subtitle, cover_image_url, date_published, author_name')
    .eq('slug', slug)
    .eq('published', true)
    .single()

  if (!article) return { title: 'Not Found — The Parlor' }

  const title = `${article.title} — The Parlor`
  const description = article.subtitle || 'An article from The Parlor Magazine.'
  const articleUrl = `https://theparlormagazine.com/post/${encodeURIComponent(slug)}`
  const shareImage = article.cover_image_url || `${articleUrl}/share-image`

  return {
    title,
    description,
    alternates: { canonical: articleUrl },
    openGraph: {
      title: article.title,
      description,
      type: 'article',
      url: articleUrl,
      siteName: 'The Parlor Magazine',
      publishedTime: article.date_published || undefined,
      authors: article.author_name ? [article.author_name] : [],
      images: [{ url: shareImage, alt: article.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description,
      images: [shareImage],
    },
  }
}

export default async function ArticlePage({ params, searchParams }) {
  const { slug } = await params
  const query = await searchParams
  const checkoutSessionId = query?.checkout_session_id
  const justUnlocked = !checkoutSessionId && query?.unlocked === '1' && query?.retried !== '1'

  const { data: article } = await db
    .from('articles')
    .select('*, writers(name, bio, photo_url, profile_url)')
    .eq('slug', slug)
    .eq('published', true)
    .single()

  if (!article) notFound()

  // Always use live writer profile data when available, fall back to article snapshot
  if (!article.is_republished && article.writers) {
    article.author_name     = article.writers.name        || article.author_name
    article.author_bio      = article.writers.bio         || article.author_bio
    article.author_photo_url   = article.writers.photo_url    || article.author_photo_url
    article.author_profile_url = article.writers.profile_url  || article.author_profile_url
  }

  const bylineName = articleAuthorName(article)

  // All issue articles get the parallax hero template.
  // isVol2 kept for drop-cap styling (Vol 2 only).
  const hasIssueHero = !!(article.issue_id && article.cover_image_url)
  let isVol2 = false
  if (article.issue_id) {
    const { data: issue } = await db
      .from('issues').select('title, number').eq('id', article.issue_id).single()
    if (issue) isVol2 = /world\s*we.?re\s*building/i.test(issue.title || '') || issue.number === 2
  }

  // Authenticated user
  const cookieStore = await cookies()
  const authClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        get: (name) => cookieStore.get(name)?.value,
      },
    }
  )
  const { data: { user } } = await authClient.auth.getUser()
  const userId = user?.email_confirmed_at ? user.id : null

  // Check if the user has a paid subscription (for the subscribe banner)
  let isPaidSubscriber = false
  if (userId) {
    const supabaseAdmin = createClient()
    const { data: memberRow } = await supabaseAdmin.from('members').select('plan, role, subscription_status').eq('id', userId).single()
    isPaidSubscriber = hasPaidAccess(memberRow)
  }

  // Independently verify Stripe's paid session before reading entitlements.
  // This closes the race between Checkout's redirect and webhook delivery.
  const purchaseConfirmation = checkoutSessionId
    ? await confirmItemCheckout(checkoutSessionId, user, article.id)
    : null

  // Article-level access check
  let articleHasAccess = true
  if (article.paywall_type === 'paywall' || article.paywall_type === 'members') {
    const result = await checkItemAccess(userId, article.id, 'article')
    articleHasAccess = result.hasAccess
  }

  // Parse body and resolve per-block access
  const rawSegments = parseBodySegments(article.body || '')
  const segments = await Promise.all(
    rawSegments.map(async (seg) => {
      if (seg.kind === 'audio-block' && seg.attrs?.paywalled === 'true') {
        const { hasAccess } = await checkItemAccess(userId, article.id, 'audio')
        return { ...seg, hasAccess }
      }
      if (seg.kind === 'video-block' && seg.attrs?.paywalled === 'true') {
        const { hasAccess } = await checkItemAccess(userId, article.id, 'video')
        return { ...seg, hasAccess }
      }
      return seg
    })
  )

  // Related articles — same category first, fallback to recents
  let related = []
  if (isVol2 && article.issue_id) {
    const { data } = await db
      .from('articles')
      .select('id, slug, title, cover_image_url, category, date_published, author_name')
      .eq('published', true)
      .eq('issue_id', article.issue_id)
      .neq('id', article.id)
      .order('date_published', { ascending: false })
      .limit(3)
    related = data || []
  }
  if (related.length === 0 && article.category) {
    const { data } = await db
      .from('articles')
      .select('id, slug, title, cover_image_url, category, date_published, author_name')
      .eq('published', true)
      .eq('category', article.category)
      .neq('id', article.id)
      .order('date_published', { ascending: false })
      .limit(3)
    related = data || []
  }
  if (related.length === 0) {
    const { data } = await db
      .from('articles')
      .select('id, slug, title, cover_image_url, category, date_published, author_name')
      .eq('published', true)
      .neq('id', article.id)
      .order('date_published', { ascending: false })
      .limit(3)
    related = data || []
  }

  related = await withRepublicationCardCredits(db, await withCardImagePositions(db, related))

  // Custom template
  if (article.template === 'custom') {
    const customPath = path.join(process.cwd(), 'app', 'post', '_custom', `${slug}.jsx`)
    if (existsSync(customPath)) {
      try {
        const mod = await import(/* webpackIgnore: true */ `../../_custom/${slug}.jsx`)
        const CustomComponent = mod.default
        if (CustomComponent) {
          return <CustomComponent article={article} userId={userId} segments={segments} articleHasAccess={articleHasAccess} />
        }
      } catch {
        // fall through to standard template
      }
    }
  }

  const publishedDate = article.date_published
    ? new Date(article.date_published).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric',
      })
    : null

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.subtitle || '',
    image: article.cover_image_url || undefined,
    datePublished: article.date_published || undefined,
    author: article.author_name
      ? { '@type': 'Person', name: article.author_name }
      : undefined,
    publisher: {
      '@type': 'Organization',
      name: 'The Parlor Magazine',
    },
  }

  return (
    <>
      <ScrollToTop />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <SiteHeader hideOnScroll activeCategory={article.category} />

      <main style={{ background: '#fff', minHeight: '100vh' }}>
        {purchaseConfirmation && <div role="status" style={{ padding: '20px 24px', background: '#fff1f5', color: '#171717', fontFamily: "'Source Serif 4', Georgia, serif", textAlign: 'center' }}>
          {purchaseConfirmation.status === 'confirmed' ? <>Thank you—your one-time {purchaseConfirmation.itemType} purchase is confirmed. Your access is saved to your account.</>
            : purchaseConfirmation.status === 'sign_in' ? <>Sign in to confirm your purchase and restore access. <a href={`/login?returnTo=${encodeURIComponent(`/post/${article.slug}?checkout_session_id=${encodeURIComponent(checkoutSessionId)}`)}`}>Sign in</a></>
            : <>We couldn’t confirm your purchase yet. Please don’t pay again. <a href={`/post/${article.slug}?checkout_session_id=${encodeURIComponent(checkoutSessionId)}`}>Check purchase again</a> or <a href="mailto:hello@theparlormagazine.com">contact us</a>.</>}
        </div>}


        {/* Issue article parallax hero — title + deck + byline overlaid on the cover image */}
        {hasIssueHero && (
          <ParallaxHero
            src={article.cover_image_url}
            alt={article.cover_image_alt || article.title}
            title={article.title}
            subtitle={article.subtitle}
            authorName={bylineName}
            authorPhotoUrl={article.author_photo_url}
            authorProfileUrl={article.author_profile_url}
            publishedDate={publishedDate}
            republishedArticle={article.is_republished ? article : null}
            objectPosition={article.slug === 'against-the-cloud' ? 'left 65%' : (article.cover_image_position || 'center center')}
          />
        )}

        {/* Article header */}
        <div style={{ maxWidth: '720px', margin: '0 auto', padding: hasIssueHero ? '8px 24px 0' : '56px 24px 0' }}>
          {(article.is_community || article.media_type === 'member_post') && (
            <div style={{
              display: 'inline-block', fontFamily: "'Source Serif 4', Georgia, serif",
              fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 600,
              color: '#c4364a', background: '#fbeaee', borderRadius: '20px', padding: '4px 12px', marginBottom: '16px',
            }}>
              {article.media_type === 'member_post' ? 'Member post' : 'From the community'}
            </div>
          )}
          {!hasIssueHero && (
            <h1 style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: 'clamp(30px, 5vw, 52px)', lineHeight: '1.15',
              fontWeight: '700', color: '#0a0a0a',
              margin: '0 0 18px', letterSpacing: '-0.02em',
            }}>
              {article.title}
            </h1>
          )}

          {/* Subtitle + byline are in the hero for issue articles; show here for standalone only */}
          {!hasIssueHero && article.subtitle && (
            <p style={{
              fontFamily: "'Source Serif 4', Georgia, serif",
              fontSize: '20px', lineHeight: '1.5', color: '#555',
              margin: '0 0 28px', fontWeight: '300',
            }}>
              {article.subtitle}
            </p>
          )}

          {/* Byline */}
          {!hasIssueHero && article.is_republished && <RepublishedByline article={article} publishedDate={publishedDate} />}
          {!hasIssueHero && !article.is_republished && <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '40px' }}>
            {article.author_photo_url ? (
              <img
                src={article.author_photo_url}
                alt={bylineName || ''}
                style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
              />
            ) : bylineName ? (
              <div style={{
                width: '36px', height: '36px', borderRadius: '50%',
                background: '#f2b8c6', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: "'Playfair Display', serif", fontSize: '14px',
                fontWeight: '600', color: '#c4364a',
              }}>
                {bylineName[0]}
              </div>
            ) : null}

            <div>
              {bylineName && (
                <div style={{
                  fontFamily: "'Source Serif 4', Georgia, serif",
                  fontSize: '14px', color: '#0a0a0a',
                }}>
                  {article.author_profile_url ? (
                    <a href={article.author_profile_url} style={{ color: '#0a0a0a', textDecoration: 'none' }}>
                      {bylineName}
                    </a>
                  ) : bylineName}
                  {article.media_type === 'member_post' && <span style={{ color: '#8a6b72' }}> · Parlor member</span>}
                </div>
              )}
              {publishedDate && (
                <div style={{
                  fontFamily: "'Source Serif 4', Georgia, serif",
                  fontSize: '12px', color: '#999',
                  marginTop: bylineName ? '2px' : 0,
                }}>
                  {publishedDate}
                </div>
              )}
            </div>
          </div>}
        </div>

        {/* Cover image (standalone articles only — issue articles show it in the hero) */}
        {!hasIssueHero && article.cover_image_url && (
          <div style={{ maxWidth: '900px', margin: '0 auto 48px', padding: '0 24px' }}>
            <img
              src={article.cover_image_url}
              alt={article.cover_image_alt || article.title}
              style={{
                width: '100%', aspectRatio: '16/9', objectFit: 'cover',
                borderRadius: '4px', display: 'block',
              }}
            />
            {article.cover_image_caption && (
              <p style={{
                margin: '10px 0 0', fontSize: '13px', lineHeight: '1.5',
                color: '#888', fontStyle: 'italic',
                fontFamily: "'Source Serif 4', Georgia, serif",
              }}>
                {article.cover_image_caption}
              </p>
            )}
          </div>
        )}

        {/* Gated articles (paywall/members) show the membership paywall pop-up to
            anyone without access — guests AND logged-in non-members. Free articles
            show the newsletter capture to guests only. */}
        {(article.paywall_type === 'paywall' || article.paywall_type === 'members')
          ? (!articleHasAccess && (
              <ArticlePaywallPopup
                purchasePending={!!purchaseConfirmation}
                recoveryPath={checkoutSessionId ? `/post/${article.slug}?checkout_session_id=${encodeURIComponent(checkoutSessionId)}` : undefined}
                paywallType={article.paywall_type}
                price={article.paywall_price}
                stripePriceId={article.stripe_price_id}
                articleId={article.id}
                userId={userId}
                pagePath={`/post/${article.slug}`}
              />
            ))
          : (!userId && <SubscribeWall />)}

        {/* Article body */}
        <div style={{ maxWidth: '720px', margin: '0 auto', padding: '0 24px 80px' }}>
          <ArticleBody
            segments={segments}
            articleId={article.id}
            paywallType={article.paywall_type || 'free'}
            paywallPrice={article.paywall_price}
            stripePriceId={article.stripe_price_id}
            articleHasAccess={articleHasAccess}
            userId={userId}
            pagePath={`/post/${article.slug}`}
            justUnlocked={justUnlocked}
            dropCap={isVol2}
            showSubscribeBanner={!article.issue_id && !isPaidSubscriber}
          />
        </div>

        {/* Author box */}
        <RepublishedAuthorBios article={article} />
        {!article.is_republished && article.author_name && (
          <div style={{ borderTop: '1px solid #f0e8e0', borderBottom: '1px solid #f0e8e0', padding: '40px 24px', marginBottom: '64px' }}>
            <div style={{ maxWidth: '720px', margin: '0 auto', display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
              {article.author_photo_url ? (
                <img
                  src={article.author_photo_url}
                  alt={article.author_name}
                  style={{ width: '72px', height: '72px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
              ) : (
                <div style={{
                  width: '72px', height: '72px', borderRadius: '50%', flexShrink: 0,
                  background: '#f2b8c6', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: "'Playfair Display', serif", fontSize: '26px', fontWeight: '700', color: '#c4364a',
                }}>
                  {article.author_name[0]}
                </div>
              )}
              <div>
                <div style={{
                  fontFamily: "'Source Serif 4', Georgia, serif",
                  fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em',
                  color: '#999', marginBottom: '6px',
                }}>
                  About the author
                </div>
                {article.author_profile_url ? (
                  <a
                    href={article.author_profile_url}
                    style={{
                      fontFamily: "'Playfair Display', Georgia, serif",
                      fontSize: '18px', fontWeight: '700', color: '#0a0a0a',
                      textDecoration: 'none', display: 'block', marginBottom: '8px',
                    }}
                  >
                    {article.author_name}
                  </a>
                ) : (
                  <div style={{
                    fontFamily: "'Playfair Display', Georgia, serif",
                    fontSize: '18px', fontWeight: '700', color: '#0a0a0a', marginBottom: '8px',
                  }}>
                    {article.author_name}
                  </div>
                )}
                {article.author_bio && (
                  <div
                    style={{ fontFamily: "'Source Serif 4', Georgia, serif", fontSize: '15px', lineHeight: '1.65', color: '#555', margin: 0 }}
                    dangerouslySetInnerHTML={{ __html: article.author_bio }}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Comments — public to read, subscriber-only to post. Sits directly below
            the author bio, above "More from The Parlor". */}
        <div style={{ borderBottom: '1px solid #f0e8e0', marginBottom: '64px', paddingBottom: '8px' }}>
          <CommentsSection articleId={article.id} articleSlug={article.slug} userId={userId} />
        </div>

        {/* Related articles */}
        {related.length > 0 && (
          <div style={{ maxWidth: '900px', margin: '0 auto', padding: '0 24px 80px' }}>
            <h2 style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: '22px', fontWeight: '700', color: '#0a0a0a',
              marginBottom: '28px', letterSpacing: '-0.01em',
            }}>
              {isVol2 ? 'More from The World We\'re Building' : 'More from The Parlor'}
            </h2>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '28px',
            }}>
              {related.map(r => (
                <a
                  key={r.id}
                  href={`/post/${r.slug}`}
                  style={{ textDecoration: 'none', display: 'block' }}
                >
                  {r.cover_image_url && (
                    <img
                      src={r.cover_image_url}
                      alt={r.title}
                      style={{
                        width: '100%', aspectRatio: '3/2', objectFit: 'cover', objectPosition: cardImagePosition(r.card_image_position),
                        borderRadius: '4px', display: 'block', marginBottom: '12px',
                      }}
                    />
                  )}
                  {r.category && (
                    <div style={{
                      fontFamily: "'Source Serif 4', Georgia, serif",
                      fontSize: '11px', textTransform: 'uppercase',
                      letterSpacing: '0.1em', color: '#c4364a', marginBottom: '6px',
                    }}>
                      {r.category}
                    </div>
                  )}
                  <div style={{
                    fontFamily: "'Playfair Display', Georgia, serif",
                    fontSize: '17px', fontWeight: '700', color: '#0a0a0a', lineHeight: '1.3',
                  }}>
                    {r.title}
                  </div>
                  {r.is_republished && r.original_publication_name ? <RepublishedCardCredit article={r} /> : r.author_name && (
                    <div style={{
                      fontFamily: "'Source Serif 4', Georgia, serif",
                      fontSize: '13px', color: '#999', marginTop: '6px',
                    }}>
                      {r.author_name}
                    </div>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}

      </main>

      {/* Trick or treat sidebar strip — non-issue articles only, wide screens */}
      {!article.issue_id && <ArticlePromotions />}

      <SiteFooter />
    </>
  )
}
