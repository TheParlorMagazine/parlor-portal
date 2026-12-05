import { SIDEBAR_PLACEMENT } from '../../../../lib/articleSidebars'
import { saveArticleSidebar } from '../../../../lib/saveArticleSidebar'
import { SHOP_POPUP_PLACEMENT,validateShopPopup } from '../../../../lib/shopPopup'
import { requireUser, serviceClient, memberOf } from '../../../../lib/apiAuth'

const ROLES = ['admin', 'editor', 'social_admin']

async function gate(request) {
  const user = await requireUser(request)
  if (!user) return { error: Response.json({ error: 'Sign in' }, { status: 401 }) }
  const db = serviceClient()
  const me = await memberOf(db, user.id)
  if (!me || !ROLES.includes(me.role)) return { error: Response.json({ error: 'Forbidden' }, { status: 403 }) }
  return { db, user }
}

const FIELDS = ['kicker', 'headline', 'message', 'cta_label', 'cta_href', 'type', 'active', 'sort', 'starts_at', 'ends_at', 'image_url', 'placement']
// Columns from a later migration; drop them and retry if the DB doesn't have them yet.
const NEWER = ['image_url', 'placement']
async function saveResilient(query, patch, buildRetry) {
  let { data, error } = await query(patch)
  if (error && !patch.use_hero_layout && patch.placement !== SHOP_POPUP_PLACEMENT && patch.placement !== SIDEBAR_PLACEMENT && NEWER.some(c => new RegExp(c).test(error.message || ''))) {
    const rest = { ...patch }; NEWER.forEach(c => delete rest[c])
    const r = await buildRetry(rest); data = r.data; error = r.error
  }
  return { data, error }
}
function pick(b) {
  const out = {}
  for (const f of FIELDS) if (f in b) out[f] = b[f] === '' ? null : b[f]
  if ('sort' in out) out.sort = Number(out.sort) || 0
  if ('active' in out) out.active = !!out.active
  return out
}

// GET → all announcements (admin view).
export async function GET(request) {
  const g = await gate(request); if (g.error) return g.error
  const { data, error } = await g.db.from('announcements').select('*').order('sort', { ascending: true }).order('created_at', { ascending: false })
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ announcements: data || [] })
}

// POST { ...fields } → create
export async function POST(request) {
  const g = await gate(request); if (g.error) return g.error
  let b = {}; try { b = await request.json() } catch {}
  if(b.placement===SIDEBAR_PLACEMENT){const result=await saveArticleSidebar(g.db,b);return Response.json(result.error?{error:result.error}:{announcement:result.announcement},{status:result.status})}
  const patch = { ...pick(b), type: b.type || 'general' }
  if (patch.placement === 'competition' && b.use_hero_layout === true) patch.use_hero_layout = true
  try{validateShopPopup(patch)}catch(error){return Response.json({error:error.message},{status:400})}
  if(patch.placement===SHOP_POPUP_PLACEMENT){
    const existing=await g.db.from('announcements').select('id').eq('placement',SHOP_POPUP_PLACEMENT).order('sort',{ascending:true}).order('created_at',{ascending:false}).limit(1)
    if(existing.error)return Response.json({error:'Shop popup could not be checked.'},{status:503})
    if(existing.data?.[0]){const result=await g.db.from('announcements').update(patch).eq('id',existing.data[0].id).select().single();return Response.json(result.error?{error:'Shop popup could not be saved.'}:{announcement:result.data},{status:result.error?503:200})}
  }
  const { data, error } = await saveResilient(
    p => g.db.from('announcements').insert(p).select().single(),
    patch,
    rest => g.db.from('announcements').insert(rest).select().single()
  )
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ announcement: data })
}

// PATCH { id, ...fields } → update
export async function PATCH(request) {
  const g = await gate(request); if (g.error) return g.error
  let b = {}; try { b = await request.json() } catch {}
  if (!b.id) return Response.json({ error: 'id required' }, { status: 400 })
  const patch = pick(b)
  // Validate persisted placement too, including partial updates from the toggle.
  const existing=await g.db.from('announcements').select('*').eq('id',b.id).single()
  if(existing.error)return Response.json({error:'Announcement could not be checked.'},{status:503})
  if(existing.data?.placement===SIDEBAR_PLACEMENT||b.placement===SIDEBAR_PLACEMENT){const result=await saveArticleSidebar(g.db,{...b,placement:SIDEBAR_PLACEMENT});return Response.json(result.error?{error:result.error}:{announcement:result.announcement},{status:result.status})}
  if(existing.data?.placement===SHOP_POPUP_PLACEMENT)patch.placement=SHOP_POPUP_PLACEMENT
  try{validateShopPopup({...patch,placement:patch.placement||existing.data?.placement})}catch(error){return Response.json({error:error.message},{status:400})}
  if (!Object.keys(patch).length) return Response.json({ ok: true })
  const { data, error } = await saveResilient(
    p => g.db.from('announcements').update(p).eq('id', b.id).select().single(),
    patch,
    rest => Object.keys(rest).length
      ? g.db.from('announcements').update(rest).eq('id', b.id).select().single()
      : g.db.from('announcements').select('*').eq('id', b.id).single()
  )
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ announcement: data })
}

// DELETE { id }
export async function DELETE(request) {
  const g = await gate(request); if (g.error) return g.error
  let b = {}; try { b = await request.json() } catch {}
  if (!b.id) return Response.json({ error: 'id required' }, { status: 400 })
  const row=await g.db.from('announcements').select('*').eq('id',b.id).single()
  if(row.error)return Response.json({error:'Announcement could not be checked.'},{status:503})
  if(row.data?.placement===SIDEBAR_PLACEMENT){const result=await saveArticleSidebar(g.db,{id:b.id,placement:SIDEBAR_PLACEMENT,active:false});return Response.json(result.error?{error:result.error}:{ok:true},{status:result.status})}
  const { error } = await g.db.from('announcements').delete().eq('id', b.id)
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
