import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { todayET } from '@/lib/dates'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }
const bad = (msg: string, status = 400, extra: any = {}) => NextResponse.json({ error: msg, ...extra }, { status, headers: NO_STORE })

// POST /api/candidates/handoff
//   { id, agent_id }            link this candidate to an agent already on the roster
//   { id, unlink: true }        remove the link
//   { id, create: true, force? } add them to the roster as a new agent, then link
export async function POST(req: NextRequest) {
  let b: any
  try { b = await req.json() } catch { return bad('Invalid JSON') }
  const str = (v: any) => (typeof v === 'string' ? v.trim() : '')
  const id = str(b.id)
  if (!id) return bad('Missing id')

  const { data: c } = await supabaseAdmin.from('candidates').select('*').eq('id', id).single()
  if (!c) return bad('Candidate not found', 404)
  const nowIso = new Date().toISOString()

  if (b.unlink) {
    const { error } = await supabaseAdmin.from('candidates').update({ agent_id: null, updated_at: nowIso }).eq('id', id)
    if (error) return bad(error.message, 500)
    return NextResponse.json({ data: { agent_id: null } }, { headers: NO_STORE })
  }

  if (b.agent_id) {
    const aid = str(b.agent_id)
    const { data: a } = await supabaseAdmin.from('agents').select('id, full_name').eq('id', aid).single()
    if (!a) return bad('That agent was not found', 404)
    const { error } = await supabaseAdmin.from('candidates').update({ agent_id: aid, updated_at: nowIso }).eq('id', id)
    if (error) return bad(error.message, 500)
    return NextResponse.json({ data: { agent_id: aid, full_name: a.full_name } }, { headers: NO_STORE })
  }

  if (b.create) {
    if (c.agent_id) return bad('Already linked to the roster', 409)

    // Roster names look like "Jona B." (JotForm reports are matched on the first name)
    const fn = str(c.first_name)
    const nick = (fn.match(/\(([^)]+)\)/) || [])[1]
    const first = str(nick || fn.replace(/\(.*?\)/g, '')).split(/\s+/)[0]
    const initial = str(c.last_name).charAt(0).toUpperCase()
    const full_name = first + (initial ? ' ' + initial + '.' : '')
    if (!first) return bad('First name is missing')

    const { data: existing } = await supabaseAdmin.from('agents').select('id, full_name, email')
    const list = existing || []
    const email = str(c.email).toLowerCase()
    const sameEmail = email ? list.filter((a: any) => str(a.email).toLowerCase() === email)[0] : undefined
    if (sameEmail) return bad('Already on the roster as ' + sameEmail.full_name + ' (same email). Link them instead.', 409)
    const sameFirst = list.filter((a: any) => str(a.full_name).split(/\s+/)[0].toLowerCase() === first.toLowerCase())
    if (sameFirst.length && !b.force) {
      return bad('Another agent already has the first name ' + first + ' (' + sameFirst.map((a: any) => a.full_name).join(', ') + '). JotForm reports match on first name, so this could mix up their numbers. Link to that agent if it is the same person.', 409, { needsForce: true })
    }

    const start = c.training_started_at ? new Date(c.training_started_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : todayET()
    const row: any = {
      full_name, email: c.email || null, phone: c.phone || null, start_date: start,
      license_status: c.licensed_at ? 'active' : 'pending', license_state: c.state || null,
      is_active: true, notes: 'Added from the Recruiting pipeline' + (c.source_name ? ' (' + c.source_name + ')' : ''),
    }
    const { data: agent, error: e1 } = await supabaseAdmin.from('agents').insert(row).select().single()
    if (e1 || !agent) return bad((e1 && e1.message) || 'Could not add to the roster', 500)
    const { error: e2 } = await supabaseAdmin.from('candidates').update({ agent_id: agent.id, updated_at: nowIso }).eq('id', id)
    if (e2) return bad(e2.message, 500)
    return NextResponse.json({ data: { agent_id: agent.id, full_name } }, { headers: NO_STORE })
  }

  return bad('Nothing to do')
}
