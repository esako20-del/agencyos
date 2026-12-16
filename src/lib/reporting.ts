import { addDays, daysBetween, monthEnd, monthStart, weekStart } from './dates'

export type Group = 'day' | 'week' | 'month' | 'year' | 'none'

export interface AgentRow { id: string; full_name: string; tier?: string | null; is_active: boolean }
export interface ReportRow {
  agent_id: string
  report_date: string
  appointments_set: number | null
  sits: number | null
  sales: number | null
  alp_written: number | string | null
  referral_appointments: number | null
  referral_sits: number | null
  referral_sales: number | null
  referral_alp: number | string | null
  win_of_day?: string | null
  struggles?: string | null
}
export interface NetRow { agent_id: string; year: number; month: number; net_alp: number | string | null }

export interface Metrics {
  reports: number
  appointments: number
  sits: number
  sales: number
  alp: number            // Submitted (from JotForm)
  refAppointments: number
  refSits: number
  refSales: number
  refAlp: number
  showRatio: number      // percent, 1 decimal
  closeRatio: number
  refShowRatio: number
  refCloseRatio: number
  avgAlpPerSale: number
}

const n = (v: unknown) => Number(v) || 0
const r2 = (v: number) => Math.round(v * 100) / 100
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0)

function emptyAcc() {
  return { reports: 0, appointments: 0, sits: 0, sales: 0, alp: 0, refAppointments: 0, refSits: 0, refSales: 0, refAlp: 0 }
}
type Acc = ReturnType<typeof emptyAcc>

function addRow(a: Acc, r: ReportRow) {
  a.reports += 1
  a.appointments += n(r.appointments_set)
  a.sits += n(r.sits)
  a.sales += n(r.sales)
  a.alp += n(r.alp_written)
  a.refAppointments += n(r.referral_appointments)
  a.refSits += n(r.referral_sits)
  a.refSales += n(r.referral_sales)
  a.refAlp += n(r.referral_alp)
}

function finish(a: Acc): Metrics {
  return {
    ...a,
    alp: r2(a.alp),
    refAlp: r2(a.refAlp),
    showRatio: pct(a.sits, a.appointments),
    closeRatio: pct(a.sales, a.sits),
    refShowRatio: pct(a.refSits, a.refAppointments),
    refCloseRatio: pct(a.refSales, a.refSits),
    avgAlpPerSale: a.sales > 0 ? Math.round(a.alp / a.sales) : 0,
  }
}

interface Period { key: string; start: string; end: string }

function periodFor(group: Group, date: string, from: string, to: string): Period {
  let start: string, end: string, key: string
  switch (group) {
    case 'day':   start = end = date; key = date; break
    case 'week':  start = weekStart(date); end = addDays(start, 6); key = start; break
    case 'month': start = monthStart(date); end = monthEnd(date); key = date.slice(0, 7); break
    case 'year':  start = `${date.slice(0, 4)}-01-01`; end = `${date.slice(0, 4)}-12-31`; key = date.slice(0, 4); break
    default:      start = from; end = to; key = 'range'
  }
  return { key, start: start < from ? from : start, end: end > to ? to : end }
}

export interface BuildInput {
  scope: 'team' | 'agent'
  from: string
  to: string
  group: Group
  today: string
  includeInactive: boolean
  agents: AgentRow[]
  reports: ReportRow[]
  netRows: NetRow[]
}

export function buildReport(input: BuildInput) {
  const { scope, from, to, group, today, includeInactive } = input

  // Everyone's production counts toward totals (inactive agents included, so team month/YTD numbers stay whole).
  // Only the agent LIST hides inactive agents, unless include_inactive is on.
  const agents = input.agents
  const visibleAgents = agents.filter(a => scope === 'agent' || includeInactive || a.is_active)
  const ids = new Set(agents.map(a => a.id))
  const reports = input.reports.filter(r => ids.has(r.agent_id) && r.report_date >= from && r.report_date <= to)

  // Net lookup: agent|year|month -> value (0 or missing means "not entered")
  const netMap = new Map<string, number>()
  for (const row of input.netRows) {
    const v = n(row.net_alp)
    if (v > 0) netMap.set(`${row.agent_id}|${row.year}|${row.month}`, v)
  }
  const netFor = (agentIds: string[], y: number, m: number): number | null => {
    let total = 0, found = false
    for (const id of agentIds) {
      const v = netMap.get(`${id}|${y}|${m}`)
      if (v !== undefined) { total += v; found = true }
    }
    return found ? r2(total) : null
  }

  // Net only counts for months the range fully covers (or the current month, from the 1st through today)
  const includedMonths: { year: number; month: number; start: string }[] = []
  let cursor = monthStart(from)
  while (cursor <= to) {
    const mEnd = monthEnd(cursor)
    const covered = from <= cursor && (to >= mEnd || (today >= cursor && today <= mEnd && to >= today))
    if (covered) includedMonths.push({ year: +cursor.slice(0, 4), month: +cursor.slice(5, 7), start: cursor })
    cursor = addDays(mEnd, 1)
  }
  const agentIds = agents.map(a => a.id)
  const monthsDetail = includedMonths.map(m => ({ year: m.year, month: m.month, start: m.start, net: netFor(agentIds, m.year, m.month) }))
  const netTotalFor = (start: string, end: string): number | null => {
    const vals = monthsDetail.filter(m => m.start >= start && m.start <= end && m.net !== null).map(m => m.net as number)
    return vals.length ? r2(vals.reduce((s, v) => s + v, 0)) : null
  }

  // Build the empty periods first so days/weeks with no reports still show up as zero rows
  const periods: Period[] = []
  let c = from
  while (c <= to) {
    const p = periodFor(group, c, from, to)
    periods.push(p)
    c = addDays(p.end, 1)
  }
  const accs = new Map<string, Acc>(periods.map(p => [p.key, emptyAcc()]))
  const notes = new Map<string, { win_of_day: string[]; struggles: string[] }>()
  for (const r of reports) {
    const p = periodFor(group, r.report_date, from, to)
    addRow(accs.get(p.key)!, r)
    if (scope === 'agent' && group === 'day') {
      const e = notes.get(p.key) || { win_of_day: [], struggles: [] }
      if (r.win_of_day) e.win_of_day.push(r.win_of_day)
      if (r.struggles) e.struggles.push(r.struggles)
      notes.set(p.key, e)
    }
  }

  const periodRows = periods.map(p => ({
    key: p.key,
    start: p.start,
    end: p.end,
    ...finish(accs.get(p.key)!),
    net: group === 'day' || group === 'week' ? null : netTotalFor(p.start, p.end),
    ...(notes.has(p.key) ? notes.get(p.key) : {}),
  }))

  const totalAcc = emptyAcc()
  for (const r of reports) addRow(totalAcc, r)

  const agentRows = scope === 'team'
    ? visibleAgents.map(a => {
        const acc = emptyAcc()
        for (const r of reports) if (r.agent_id === a.id) addRow(acc, r)
        const nets = includedMonths.map(m => netFor([a.id], m.year, m.month)).filter((v): v is number => v !== null)
        return {
          id: a.id, full_name: a.full_name, tier: a.tier ?? null, is_active: a.is_active,
          ...finish(acc),
          net: nets.length ? r2(nets.reduce((s, v) => s + v, 0)) : null,
        }
      }).sort((x, y) => y.alp - x.alp)
    : undefined

  // Production from inactive agents that is inside the totals but not in the agent list
  let former: (Metrics & { agents: number; net: number | null }) | null = null
  if (scope === 'team' && !includeInactive) {
    const inactiveIds = new Set(agents.filter(a => !a.is_active).map(a => a.id))
    const acc = emptyAcc()
    for (const r of reports) if (inactiveIds.has(r.agent_id)) addRow(acc, r)
    const nets = includedMonths.map(m => netFor(Array.from(inactiveIds), m.year, m.month)).filter((v): v is number => v !== null)
    if (acc.reports > 0 || nets.length > 0) {
      former = { agents: inactiveIds.size, ...finish(acc), net: nets.length ? r2(nets.reduce((s, v) => s + v, 0)) : null }
    }
  }

  return {
    range: { from, to, days: daysBetween(from, to) + 1 },
    scope,
    group,
    totals: finish(totalAcc),
    net: {
      total: netTotalFor(from, to),
      months: monthsDetail.map(({ year, month, net }) => ({ year, month, net })),
      pendingMonths: monthsDetail.filter(m => m.net === null).length,
      note: includedMonths.length === 0
        ? 'Net is entered monthly. This range does not fully cover a month, so Net is not shown.'
        : undefined,
    },
    periods: periodRows,
    agents: agentRows,
    former,
  }
}
