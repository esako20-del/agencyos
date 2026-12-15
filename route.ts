import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { daysBetween, isValidYMD, todayET } from '@/lib/dates'
import { buildReport, Group, ReportRow, NetRow, AgentRow } from '@/lib/reporting'

export const dynamic = 'force-dynamic'
const NO_CACHE = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
const GROUPS: Group[] = ['day', 'week', 'month', 'year', 'none']
const PAGE = 1000

// GET /api/reportsummary?scope=team|agent&agent_id=<uuid>&from=YYYY-MM-DD&to=YYYY-MM-DD&group=day|week|month|year|none&include_inactive=true
export async function GET(req: NextRequest) {
  const q = new URL(req.url).searchParams
  const scope = (q.get('scope') || 'team') as 'team' | 'agent'
  const agentId = q.get('agent_id')
  const today = todayET()
  const from = q.get('from') || `${today.slice(0, 4)}-01-01`
  const to = q.get('to') || today
  const group = (q.get('group') || 'month') as Group
  const includeInactive = q.get('include_inactive') === 'true'

  if (scope !== 'team' && scope !== 'agent') return NextResponse.json({ error: 'scope must be team or agent' }, { status: 400 })
  if (scope === 'agent' && !agentId) return NextResponse.json({ error: 'agent_id is required when scope=agent' }, { status: 400 })
  if (!isValidYMD(from) || !isValidYMD(to)) return NextResponse.json({ error: 'from and to must be YYYY-MM-DD' }, { status: 400 })
  if (from > to) return NextResponse.json({ error: 'from must be on or before to' }, { status: 400 })
  if (!GROUPS.includes(group)) return NextResponse.json({ error: `group must be one of ${GROUPS.join(', ')}` }, { status: 400 })
  if (daysBetween(from, to) > 3660) return NextResponse.json({ error: 'Range too large (max 10 years)' }, { status: 400 })
  if (group === 'day' && daysBetween(from, to) > 366) return NextResponse.json({ error: 'Daily grouping supports up to 366 days' }, { status: 400 })

  // Agents
  let agentQuery = supabaseAdmin.from('agents').select('id, full_name, tier, is_active')
  if (scope === 'agent') agentQuery = agentQuery.eq('id', agentId as string)
  const { data: agents, error: agentsError } = await agentQuery
  if (agentsError) return NextResponse.json({ error: agentsError.message }, { status: 400 })

  // Daily reports, paged so large ranges are never silently cut off at 1000 rows
  const reports: ReportRow[] = []
  for (let offset = 0; ; offset += PAGE) {
    let rq = supabaseAdmin
      .from('daily_reports')
      .select('agent_id, report_date, appointments_set, sits, sales, alp_written, referral_appointments, referral_sits, referral_sales, referral_alp, win_of_day, struggles')
      .gte('report_date', from)
      .lte('report_date', to)
      .order('report_date', { ascending: true })
      .order('agent_id', { ascending: true })
      .range(offset, offset + PAGE - 1)
    if (scope === 'agent') rq = rq.eq('agent_id', agentId as string)
    const { data, error } = await rq
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    reports.push(...((data || []) as ReportRow[]))
    if (!data || data.length < PAGE) break
  }

  // Net (manual) by month
  const netRows: NetRow[] = []
  for (let offset = 0; ; offset += PAGE) {
    let nq = supabaseAdmin
      .from('monthly_net')
      .select('agent_id, year, month, net_alp')
      .gte('year', +from.slice(0, 4))
      .lte('year', +to.slice(0, 4))
      .range(offset, offset + PAGE - 1)
    if (scope === 'agent') nq = nq.eq('agent_id', agentId as string)
    const { data, error } = await nq
    if (error) return NextResponse.json({ error: `monthly_net: ${error.message}` }, { status: 400 })
    netRows.push(...((data || []) as NetRow[]))
    if (!data || data.length < PAGE) break
  }

  const result = buildReport({
    scope, from, to, group, today, includeInactive,
    agents: (agents || []) as AgentRow[],
    reports, netRows,
  })
  return NextResponse.json({ data: result }, { headers: NO_CACHE })
}
