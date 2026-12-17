import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

// GET /api/monthlynet?year=2026
// Returns active agents, plus inactive agents that have Net saved for that year, and all saved Net values.
export async function GET(req: NextRequest) {
  const year = Number(new URL(req.url).searchParams.get('year'))
  if (!Number.isInteger(year) || year < 2020 || year > 2100) {
    return NextResponse.json({ error: 'year must be between 2020 and 2100' }, { status: 400, headers: NO_STORE })
  }
  const { data: agents, error: aErr } = await supabaseAdmin.from('agents').select('id, full_name, is_active').order('full_name', { ascending: true })
  if (aErr) return NextResponse.json({ error: aErr.message }, { status: 500, headers: NO_STORE })
  const { data: net, error: nErr } = await supabaseAdmin.from('monthly_net').select('agent_id, month, net_alp').eq('year', year)
  if (nErr) return NextResponse.json({ error: nErr.message }, { status: 500, headers: NO_STORE })

  const withNet: { [id: string]: boolean } = {}
  ;(net || []).forEach(n => { if (Number(n.net_alp) > 0) withNet[n.agent_id] = true })
  const rows = (agents || []).filter(a => a.is_active || withNet[a.id])
  return NextResponse.json({ data: { year, agents: rows, net: net || [] } }, { headers: NO_STORE })
}

// POST /api/monthlynet  { agent_id, year, month, net_alp }
// A blank or 0 amount clears the entry (shows as "—" everywhere).
export async function POST(req: NextRequest) {
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers: NO_STORE }) }
  const { agent_id, year, month } = body
  const raw = body.net_alp
  if (typeof agent_id !== 'string' || !agent_id) return NextResponse.json({ error: 'agent_id required' }, { status: 400, headers: NO_STORE })
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return NextResponse.json({ error: 'bad year' }, { status: 400, headers: NO_STORE })
  if (!Number.isInteger(month) || month < 1 || month > 12) return NextResponse.json({ error: 'bad month' }, { status: 400, headers: NO_STORE })

  const blank = raw === null || raw === undefined || raw === ''
  const amount = blank ? 0 : Number(raw)
  if (!blank && (!isFinite(amount) || amount < 0 || amount > 100000000)) {
    return NextResponse.json({ error: 'net_alp must be a number of 0 or more' }, { status: 400, headers: NO_STORE })
  }

  if (amount === 0) {
    const { error } = await supabaseAdmin.from('monthly_net').delete().eq('agent_id', agent_id).eq('year', year).eq('month', month)
    if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
    return NextResponse.json({ data: { agent_id, year, month, net_alp: null } }, { headers: NO_STORE })
  }
  const rounded = Math.round(amount * 100) / 100
  const { error } = await supabaseAdmin.from('monthly_net').upsert(
    { agent_id, year, month, net_alp: rounded, updated_at: new Date().toISOString() },
    { onConflict: 'agent_id,year,month' }
  )
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  return NextResponse.json({ data: { agent_id, year, month, net_alp: rounded } }, { headers: NO_STORE })
}
