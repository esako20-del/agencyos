import { supabaseAdmin } from '@/lib/supabase'
import { AgentRow, NetRow, ReportRow } from '@/lib/reporting'

const PAGE = 1000

// Loads everything buildReport needs for a team (all agents, active and inactive) over a date range.
// Pages through results so large ranges are never cut off at 1000 rows.
export async function loadTeamData(from: string, to: string): Promise<{ agents: AgentRow[]; reports: ReportRow[]; netRows: NetRow[]; error?: string }> {
  const { data: agents, error: agentsError } = await supabaseAdmin.from('agents').select('id, full_name, tier, is_active')
  if (agentsError) return { agents: [], reports: [], netRows: [], error: agentsError.message }

  const reports: ReportRow[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabaseAdmin
      .from('daily_reports')
      .select('agent_id, report_date, appointments_set, sits, sales, alp_written, referral_appointments, referral_sits, referral_sales, referral_alp, win_of_day, struggles')
      .gte('report_date', from)
      .lte('report_date', to)
      .order('report_date', { ascending: true })
      .order('agent_id', { ascending: true })
      .range(offset, offset + PAGE - 1)
    if (error) return { agents: [], reports: [], netRows: [], error: error.message }
    reports.push(...((data || []) as ReportRow[]))
    if (!data || data.length < PAGE) break
  }

  const netRows: NetRow[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabaseAdmin
      .from('monthly_net')
      .select('agent_id, year, month, net_alp')
      .gte('year', +from.slice(0, 4))
      .lte('year', +to.slice(0, 4))
      .range(offset, offset + PAGE - 1)
    if (error) return { agents: [], reports: [], netRows: [], error: `monthly_net: ${error.message}` }
    netRows.push(...((data || []) as NetRow[]))
    if (!data || data.length < PAGE) break
  }

  return { agents: (agents || []) as AgentRow[], reports, netRows }
}
