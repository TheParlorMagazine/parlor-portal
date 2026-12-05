export const READERS_CIRCLE_ID = 'fccb348a-7433-4080-8699-9ef8c0e7a519'

// Whether a member's plan grants paid access (Reader's Circle / Printing Press,
// in any stored spelling). Free / null plans are not paid.
export function isPaidPlan(plan) {
  if (!plan) return false
  if (/^free$/i.test(plan.trim())) return false
  return /reader|printing|circle|press|print/i.test(plan)
}

// Billing state is independent of newsletter consent. Keep the former plan
// name for reporting while ending paid access.
export function hasEndedPaidMembership(member) {
  return ['churned','cancelled','canceled','expired','unpaid','incomplete_expired'].includes(String(member?.subscription_status||member?.status||'').toLowerCase())
}

// Admin/team members get full access to paid features regardless of plan.
const TEAM_ROLES = ['admin', 'editor', 'writer', 'finance_admin', 'social_admin']

// Whether a member (row with { plan, role }) has paid access — either a paid
// plan, or an admin/team role. Use this for all paid-content gates.
export function hasPaidAccess(member) {
  if (!member) return false
  if (TEAM_ROLES.includes(member.role)) return true
  return !hasEndedPaidMembership(member) && isPaidPlan(member.plan)
}
