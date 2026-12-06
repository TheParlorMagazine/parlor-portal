import { SHOP_PRODUCT_ID } from './shopProductImages'

export function shopProductPath(product) {
  return `/shop/${encodeURIComponent(product.slug || product.id)}`
}

export async function queryShopProductSlug(fields, query) {
  const result = await query(`${fields}, slug`)
  return ['42703', 'PGRST204'].includes(result.error?.code) && /\bslug\b/.test(result.error?.message || '') ? query(fields) : result
}

export function publicShopProductQuery(db, key, fields) {
  return db.from('shop_products').select(fields)
    .eq(SHOP_PRODUCT_ID.test(key) ? 'id' : 'slug', key)
    .eq('active', true).eq('public_listing', true).maybeSingle()
}

export async function resolveShopItem(db, key) {
  const product = await queryShopProductSlug('id', fields => publicShopProductQuery(db, key, fields))
  if (product.data) return product.data
  const bundle = await queryShopProductSlug('id', fields => db.from('shop_bundles').select(fields)
    .eq(SHOP_PRODUCT_ID.test(key) ? 'id' : 'slug', key).eq('active', true).maybeSingle())
  return bundle.data
}
