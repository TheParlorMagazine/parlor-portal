import { permanentRedirect } from 'next/navigation'
import { serviceClient } from '../../../lib/apiAuth'
import { resolveShopItem, shopProductPath } from '../../../lib/shopProductPaths'
import ProductPage from './ProductPage'

export default async function ShopItemPage({ params, searchParams }) {
  const { id } = await params
  const product = await resolveShopItem(serviceClient(), id)
  if (product?.slug && product.slug !== id) {
    const query = new URLSearchParams()
    for (const [key, values] of Object.entries(await searchParams || {})) {
      for (const value of [values].flat()) query.append(key, value)
    }
    const suffix = query.toString()
    permanentRedirect(shopProductPath(product) + (suffix ? `?${suffix}` : ''))
  }
  return <ProductPage key={product?.id || id} id={product?.id || id} />
}
