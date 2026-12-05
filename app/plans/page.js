import PlansPageClient from './PlansPageClient'
import { serviceClient } from '../../lib/apiAuth'

export const dynamic = 'force-dynamic'

export default async function PlansPage() {
  const { data } = await serviceClient().from('plans').select('perks').eq('key', 'circle').maybeSingle()
  return <PlansPageClient perks={data?.perks} />
}
