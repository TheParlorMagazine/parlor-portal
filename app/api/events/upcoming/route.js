import { serviceClient } from '../../../../lib/apiAuth'
import { homeFeaturedEvents, hasMoreUpcomingEvents } from '../../../../lib/homeFeaturedEvents'

// Only explicitly promoted, public, published upcoming events appear here.
export async function GET() {
  const db = serviceClient()
  const [events, hasMoreEvents] = await Promise.all([homeFeaturedEvents(db), hasMoreUpcomingEvents(db)])
  return Response.json({ events, hasMoreEvents })
}
