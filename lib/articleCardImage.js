// Card-only crop metadata; never used by article covers or heroes.
export function cardImagePosition(value) {
  const match = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(value || '')
  return match ? `${Math.min(100, Number(match[1]))}% ${Math.min(100, Number(match[2]))}%` : '50% 50%'
}

export async function withCardImagePositions(db, articles) {
  if (!articles?.length) return articles || []
  try {
    const slugs = [...new Set(articles.map(a => a.slug).filter(Boolean))]
    if (!slugs.length) return articles
    const { data, error } = await db.from('articles').select('slug, card_image_position').eq('published', true).in('slug', slugs)
    if (error) return articles // Keep cards available before the migration is installed.
    const positions = new Map((data || []).map(a => [a.slug, a.card_image_position]))
    return articles.map(a => ({ ...a, card_image_position: positions.get(a.slug) ?? a.card_image_position }))
  } catch { return articles }
}
