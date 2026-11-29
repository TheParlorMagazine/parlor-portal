import { serviceClient } from '../../../../lib/apiAuth'
import { homeFeaturedEvents } from '../../../../lib/homeFeaturedEvents'

// Only explicitly promoted, public, published upcoming events appear here.
export async function GET() {
  return Response.json({ events: await homeFeaturedEvents(serviceClient()) })
}
