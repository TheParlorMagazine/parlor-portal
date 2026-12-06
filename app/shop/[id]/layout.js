import { publicShopProductQuery, queryShopProductSlug, resolveShopItem, shopProductPath } from '../../../lib/shopProductPaths'
import {queryShopSale} from '../../../lib/shopSale'
import { headers } from 'next/headers'
import { serviceClient } from '../../../lib/apiAuth'
import { countryFromRequest, currencyForRequest } from '../../../lib/geo'
import { SHOPPING_PRODUCT_FIELDS, SHOP_PRODUCT_ID, productStructuredData } from '../../../lib/googleShopping'

export const dynamic = 'force-dynamic'

// Declare the same clean product URL regardless of tracking/query parameters.
export async function generateMetadata({ params }) {
  const { id } = await params
  let data
  try { data = await resolveShopItem(serviceClient(), id) } catch { /* Use the existing UUID canonical on lookup failure. */ }
  if (!data && !SHOP_PRODUCT_ID.test(id)) return {}
  return { alternates: { canonical: 'https://theparlormagazine.com' + shopProductPath(data || { id }) } }
}

export default async function ProductLayout({ children, params }) {
  const { id } = await params
  let schema = null
  try {
    const request = { headers: await headers() }
    const { data, error } = await queryShopProductSlug(SHOPPING_PRODUCT_FIELDS, columns => queryShopSale(columns, fields => publicShopProductQuery(serviceClient(), id, fields)))
    if (!error) schema = productStructuredData(data, {
      currency: currencyForRequest(request).toUpperCase(), country: countryFromRequest(request) || 'US',
    })
  } catch { /* Keep the existing storefront usable if structured data is unavailable. */ }
  return <>
    {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />}
    {children}
  </>
}
