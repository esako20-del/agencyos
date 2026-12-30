import { NextRequest, NextResponse } from 'next/server'
import { addDays, fmtYMD, isValidYMD, monthEnd, monthStart, parseYMD, todayET, weekStart } from '@/lib/dates'
import { buildReport } from '@/lib/reporting'
import { loadTeamData } from '@/lib/reportdata'

export const dynamic = 'force-dynamic'
const NO_CACHE = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

// JotForm reporting began in May 2026. Earlier months only have Net (manual) numbers.
const JOTFORM_START = '2026-05-01'

type Period = 'day' | 'week' | 'month' | 'ytd' | 'custom'
const PERIODS: Period[] = ['day', 'week', 'month', 'ytd', 'custom']

function shiftMonth(ymd: string, delta: number): string {
  const d = parseYMD(monthStart(ymd))
  d.setUTCMonth(d.getUTCMonth() + delta)
  return fmtYMD(d)
}

// GET /api/leaderboard?period=day|week|month|ytd&date=YYYY-MM-DD&rank=submitted|net
export async function GET(req: NextRequest) {
  const q = new URL(req.url).searchParams
  const today = todayET()
  const period = (q.get('period') || 'day') as Period
  const anchorIn = q.get('date') || (period === 'day' ? addDays(today, -1) : today)
  const rank = q.get('rank') === 'net' ? 'net' : 'submitted'

  if (PERIODS.indexOf(period) < 0) return NextResponse.json({ error: 'period must be day, week, month or ytd' }, { status: 400 })
  if (!isValidYMD(anchorIn)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 })

  // Work out the range, plus the previous / next anchor dates for the arrows
  let from: string, to: string, prev: string, next: string | null
  if (period === 'custom') {
    const f = q.get('from') || ''
    const t = q.get('to') || ''
    if (!isValidYMD(f) || !isValidYMD(t)) return NextResponse.json({ error: 'Pick a start and end date' }, { status: 400 })
    if (f > t) return NextResponse.json({ error: 'Start date must be on or before the end date' }, { status: 400 })
    if (f > today) return NextResponse.json({ error: 'Start date is in the future' }, { status: 400 })
    from = f
    to = t > today ? today : t
    prev = f
    next = null
  } else if (period === 'day') {
    from = to = anchorIn
    prev = addDays(anchorIn, -1)
    next = anchorIn < today ? addDays(anchorIn, 1) : null
  } else if (period === 'week') {
    from = weekStart(anchorIn)
    to = addDays(from, 6)
    prev = addDays(from, -7)
    next = addDays(from, 7) <= today ? addDays(from, 7) : null
  } else if (period === 'month') {
    from = monthStart(anchorIn)
    to = monthEnd(anchorIn)
    prev = shiftMonth(from, -1)
    next = shiftMonth(from, 1) <= today ? shiftMonth(from, 1) : null
  } else {
    const year = anchorIn.slice(0, 4)
    from = `${year}-01-01`
    to = year === today.slice(0, 4) ? today : `${year}-12-31`
    prev = `${+year - 1}-01-01`
    next = +year + 1 <= +today.slice(0, 4) ? `${+year + 1}-01-01` : null
  }

  const data = await loadTeamData(from, to)
  if (data.error) return NextResponse.json({ error: data.error }, { status: 400 })

  const r = buildReport({
    scope: 'team', from, to, group: 'none', today, includeInactive: false,
    agents: data.agents, reports: data.reports, netRows: data.netRows,
  })

  const showNet = period === 'month' || period === 'ytd'
  const metric = (a: { alp: number; net: number | null }) => (showNet && rank === 'net' ? (a.net === null ? -1 : a.net) : a.alp)

  const sorted = (r.agents || []).slice().sort((a, b) => {
    const d = metric(b) - metric(a)
    if (d !== 0) return d
    if (b.alp !== a.alp) return b.alp - a.alp
    return a.full_name.localeCompare(b.full_name)
  })
  let place = 0
  const rows = sorted.map(a => {
    const ranked = metric(a) > 0
    if (ranked) place += 1
    return {
      rank: ranked ? place : null,
      id: a.id, full_name: a.full_name, tier: a.tier,
      submitted: a.alp,
      net: showNet ? a.net : null,
      sales: a.sales, sits: a.sits, appointments: a.appointments,
      showRatio: a.showRatio, closeRatio: a.closeRatio,
      refAlp: a.refAlp, reports: a.reports,
    }
  })

  const dataNote = showNet && from < JOTFORM_START
    ? 'JotForm reporting started in May 2026. Earlier months have Net numbers only, so Submitted looks low for them.'
    : null

  return NextResponse.json({
    data: {
      period, anchor: from, range: { from, to }, today,
      rank: showNet ? rank : 'submitted',
      showNet, prev, next, dataNote,
      team: {
        submitted: r.totals.alp, net: showNet ? r.net.total : null,
        sales: r.totals.sales, sits: r.totals.sits, appointments: r.totals.appointments,
        showRatio: r.totals.showRatio, closeRatio: r.totals.closeRatio,
        refAlp: r.totals.refAlp, reports: r.totals.reports,
        pendingNetMonths: showNet ? r.net.pendingMonths : 0,
      },
      former: r.former,
      rows,
    },
  }, { headers: NO_CACHE })
}
