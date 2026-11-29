// Screening participation is scoped to one room. Joining never grants a ticket
// or access to another screening's discussion.
export async function enrollScreeningRoom(db, eventId, memberId) {
  const { data: screening, error } = await db.from('film_club_screenings').select('forum_id').eq('event_id', eventId).maybeSingle()
  if (error) throw error
  if (!screening?.forum_id) return
  await joinScreeningRoom(db, screening.forum_id, memberId)
}

export async function joinScreeningRoom(db, forumId, memberId) {
  const { error } = await db.from('forum_members').upsert({ forum_id: forumId, member_id: memberId, role: 'member' }, { onConflict: 'forum_id,member_id', ignoreDuplicates: true })
  if (error) throw error
}

// Reconcile earlier purchases/mail-list entries too, using server-verified
// identity rather than an address supplied by the browser.
export async function syncScreeningRooms(db, memberId, rooms) {
  if (!rooms.length) return
  const eventIds = rooms.map(r => r.event_id)
  const [{ data: tickets, error: ticketError }, { data: member, error: memberError }] = await Promise.all([
    db.from('film_club_tickets').select('event_id').eq('member_id', memberId).in('event_id', eventIds).in('payment_status', ['paid', 'partially_refunded']),
    db.from('members').select('email').eq('id', memberId).maybeSingle(),
  ])
  if (ticketError || memberError) throw ticketError || memberError
  let mailing = []
  if (member?.email) {
    const email = member.email.trim().toLowerCase().replaceAll('_', '\\_').replaceAll('%', '\\%')
    const { data, error } = await db.from('film_club_ticket_buyers').select('event_id').in('event_id', eventIds).ilike('email', email)
    if (error) throw error
    mailing = data || []
  }
  const enrolledEvents = new Set([...(tickets || []), ...mailing].map(r => r.event_id))
  for (const room of rooms) if (room.forum_id && enrolledEvents.has(room.event_id)) await joinScreeningRoom(db, room.forum_id, memberId)
}

export async function enrollScreeningMailingList(db, eventId, emails) {
  const normalized = [...new Set(emails.map(email => email.trim().toLowerCase()))]
  if (!normalized.length) return
  const { data: screening, error: screeningError } = await db.from('film_club_screenings').select('forum_id').eq('event_id', eventId).maybeSingle()
  if (screeningError) throw screeningError
  if (!screening?.forum_id) return
  // Existing account addresses are normalized by the account provisioning flow.
  // Contacts without an account are reconciled on their first signed-in visit.
  const { data: members, error } = await db.from('members').select('id').in('email', normalized)
  if (error) throw error
  if (!members?.length) return
  const { error: joinError } = await db.from('forum_members').upsert(members.map(member => ({forum_id: screening.forum_id, member_id: member.id, role: 'member'})), { onConflict: 'forum_id,member_id', ignoreDuplicates: true })
  if (joinError) throw joinError
}
