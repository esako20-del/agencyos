'use client'
import { useState, useEffect } from 'react'
import { addDays, daysBetween, monthEnd, monthStart, todayET, weekStart } from '@/lib/dates'

type Group = 'day' | 'week' | 'month' | 'year' | 'none'
type PresetKey = 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_year' | 'last_year' | 'custom'

const PRESETS: { key: PresetKey; label: string }[] = [
  { key: 'today', label: 'Today' }, { key: 'yesterday', label: 'Yesterday' },
  { key: 'this_week', label: 'This Week' }, { key: 'last_week', label: 'Last Week' },
  { key: 'this_month', label: 'This Month' }, { key: 'last_month', label: 'Last Month' },
  { key: 'this_year', label: 'This Year' }, { key: 'last_year', label: 'Last Year' },
  { key: 'custom', label: 'Custom' },
]
const GROUPS: { key: Group; label: string }[] = [
  { key: 'day', label: 'Day' }, { key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }, { key: 'year', label: 'Year' },
]

function presetRange(key: PresetKey, today: string): { from: string; to: string } {
  const ws = weekStart(today)
  const lastMonthEnd = addDays(monthStart(today), -1)
  const y = +today.slice(0, 4)
  switch (key) {
    case 'today': return { from: today, to: today }
    case 'yesterday': return { from: addDays(today, -1), to: addDays(today, -1) }
    case 'this_week': return { from: ws, to: today }
    case 'last_week': return { from: addDays(ws, -7), to: addDays(ws, -1) }
    case 'this_month': return { from: monthStart(today), to: today }
    case 'last_month': return { from: monthStart(lastMonthEnd), to: lastMonthEnd }
    case 'this_year': return { from: `${y}-01-01`, to: today }
    case 'last_year': return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
    default: return { from: monthStart(today), to: today }
  }
}

function autoGroup(from: string, to: string): Group {
  const days = daysBetween(from, to) + 1
  if (days <= 31) return 'day'
  if (days <= 120) return 'week'
  if (days <= 800) return 'month'
  return 'year'
}

interface Metrics {
  reports: number; appointments: number; sits: number; sales: number; alp: number
  refAppointments: number; refSits: number; refSales: number; refAlp: number
  showRatio: number; closeRatio: number; refShowRatio: number; refCloseRatio: number; avgAlpPerSale: number
}
interface PeriodRow extends Metrics { key: string; start: string; end: string; net: number | null; win_of_day?: string[]; struggles?: string[] }
interface AgentRow extends Metrics { id: string; full_name: string; tier: string | null; net: number | null }
interface Former extends Metrics { agents: number; net: number | null }
interface Report {
  range: { from: string; to: string; days: number }
  scope: string; group: Group; totals: Metrics
  net: { total: number | null; months: { year: number; month: number; net: number | null }[]; pendingMonths: number; note?: string }
  periods: PeriodRow[]; agents?: AgentRow[]; former?: Former | null
}

const money = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? '—' : `$${Math.round(v).toLocaleString('en-US')}`)
const num = (v: number) => (v ? v.toLocaleString('en-US') : '—')
const pct = (v: number, any: number) => (any > 0 ? `${v}%` : '—')
const dt = (ymd: string) => new Date(`${ymd}T12:00:00`)
const short = (ymd: string) => dt(ymd).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const full = (ymd: string) => dt(ymd).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function periodLabel(group: Group, p: PeriodRow): { main: string; sub: string } {
  if (group === 'day') return { main: dt(p.start).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), sub: '' }
  if (group === 'week') return { main: `${short(p.start)} – ${short(p.end)}`, sub: 'Mon–Sun' }
  if (group === 'month') {
    const partial = p.start !== monthStart(p.start) || p.end !== monthEnd(p.start)
    return { main: dt(p.start).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), sub: partial ? `${short(p.start)} – ${short(p.end)}` : '' }
  }
  if (group === 'year') return { main: p.start.slice(0, 4), sub: `${short(p.start)} – ${short(p.end)}` }
  return { main: `${full(p.start)} – ${full(p.end)}`, sub: '' }
}

export default function ReportsPage() {
  const today = todayET()
  const [agents, setAgents] = useState<{ id: string; full_name: string }[]>([])
  const [scope, setScope] = useState('team')
  const [preset, setPreset] = useState<PresetKey>('this_week')
  const [custom, setCustom] = useState({ from: addDays(today, -6), to: today })
  const [groupSel, setGroupSel] = useState<Group | 'auto'>('auto')
  const [data, setData] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const range = preset === 'custom' ? custom : presetRange(preset, today)
  const group: Group = groupSel === 'auto' ? autoGroup(range.from, range.to) : groupSel
  const rangeDays = daysBetween(range.from, range.to) + 1
  const rangeValid = range.from <= range.to && rangeDays <= 3660
  const dayOk = rangeDays <= 366

  useEffect(() => {
    fetch('/api/agents', { cache: 'no-store' }).then(r => r.json()).then(j => {
      const list = ((j && j.data) || []).map((a: any) => ({ id: a.id, full_name: a.full_name }))
      setAgents(list.sort((a: any, b: any) => a.full_name.localeCompare(b.full_name)))
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!rangeValid) { setError(range.from > range.to ? 'The start date must be on or before the end date.' : 'That range is too large (max 10 years).'); return }
    let cancelled = false
    const g: Group = group === 'day' && !dayOk ? 'week' : group
    async function load() {
      setLoading(true); setError('')
      try {
        const qs = `scope=${scope === 'team' ? 'team' : 'agent'}${scope === 'team' ? '' : `&agent_id=${scope}`}&from=${range.from}&to=${range.to}&group=${g}`
        const res = await fetch(`/api/reportsummary?${qs}`, { cache: 'no-store' })
        const json = await res.json()
        if (cancelled) return
        if (!res.ok) { setError(json.error || 'Could not load report'); setData(null) } else setData(json.data)
      } catch (e: any) { if (!cancelled) setError(e.message || 'Could not load report') }
      if (!cancelled) setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [scope, range.from, range.to, group, rangeValid, dayOk])

  const shownGroup: Group = data ? data.group : group
  const hasNet = !!data && data.net.months.length > 0
  const agentName = scope === 'team' ? 'Team' : (agents.filter(a => a.id === scope)[0] || { full_name: 'Agent' }).full_name

  const card = (label: string, value: string, color = '#ECF0F5', sub = '') => (
    <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '10px', padding: '12px 14px' }}>
      <div style={{ fontSize: '9px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: '19px', fontWeight: 800, color, marginTop: '4px' }}>{value}</div>
      {sub && <div style={{ fontSize: '10px', color: '#7A90A8', marginTop: '2px' }}>{sub}</div>}
    </div>
  )

  const metricCells = (m: Metrics, net: number | null, withNet: boolean, dim = false) => {
    const c = dim ? '#7A90A8' : '#B8C4D2'
    return (
      <>
        <td style={{ ...td, color: c }}>{num(m.reports)}</td>
        <td style={{ ...td, color: c }}>{num(m.appointments)}</td>
        <td style={{ ...td, color: c }}>{num(m.sits)}</td>
        <td style={{ ...td, color: c }}>{num(m.sales)}</td>
        <td style={{ ...td, color: dim ? '#7A90A8' : '#00E5A0', fontWeight: 700 }}>{money(m.alp)}</td>
        {withNet && <td style={{ ...td, color: dim ? '#7A90A8' : '#F59E0B', fontWeight: 700 }}>{money(net)}</td>}
        <td style={{ ...td, color: c }}>{pct(m.showRatio, m.appointments)}</td>
        <td style={{ ...td, color: c }}>{pct(m.closeRatio, m.sits)}</td>
        <td style={{ ...td, color: c }}>{money(m.avgAlpPerSale)}</td>
        <td style={{ ...td, color: c }}>{num(m.refAppointments)}</td>
        <td style={{ ...td, color: c }}>{num(m.refSits)}</td>
        <td style={{ ...td, color: c }}>{num(m.refSales)}</td>
        <td style={{ ...td, color: c }}>{money(m.refAlp)}</td>
      </>
    )
  }
  // Net is entered monthly, so a per-day or per-week Net column would only be dashes
  const periodNet = hasNet && (shownGroup === 'month' || shownGroup === 'year' || shownGroup === 'none')
  const headsFor = (withNet: boolean) => ['Reports', 'Appts', 'Sits', 'Sales', 'ALP Submitted'].concat(withNet ? ['Net'] : []).concat(['Show %', 'Close %', 'Avg / Sale', 'Ref Appts', 'Ref Sits', 'Ref Sales', 'Ref ALP'])

  const notes = data ? data.periods.filter(p => (p.win_of_day && p.win_of_day.length) || (p.struggles && p.struggles.length)) : []

  return (
    <div style={{ padding: '24px', color: '#ECF0F5', maxWidth: '1280px' }}>
      <style>{`@keyframes rpfade { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }`}</style>
      <div style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Reports</div>
        <div style={{ fontSize: '11px', color: '#7A90A8', marginTop: '3px' }}>Built from JotForm submissions · weeks run Monday – Sunday · Eastern time</div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '12px' }}>
        <div>
          <div style={label}>Report for</div>
          <select value={scope} onChange={e => setScope(e.target.value)} style={{ ...input, minWidth: '170px' }}>
            <option value="team">Whole team</option>
            {agents.map(a => <option key={a.id} value={a.id}>{a.full_name}</option>)}
          </select>
        </div>
        <div>
          <div style={label}>Group by</div>
          <div style={seg}>
            {[{ key: 'auto', label: 'Auto' } as { key: Group | 'auto'; label: string }].concat(GROUPS).map(g => {
              const disabled = g.key === 'day' && !dayOk
              return (
                <button key={g.key} disabled={disabled} onClick={() => setGroupSel(g.key)} style={{
                  ...segBtn, background: groupSel === g.key ? '#0C1018' : 'transparent', color: disabled ? '#2A3A4C' : groupSel === g.key ? '#00E5A0' : '#7A90A8', cursor: disabled ? 'default' : 'pointer',
                }}>{g.label}</button>
              )
            })}
          </div>
        </div>
      </div>

      <div style={{ ...seg, flexWrap: 'wrap', marginBottom: '12px' }}>
        {PRESETS.map(p => (
          <button key={p.key} onClick={() => setPreset(p.key)} style={{ ...segBtn, background: preset === p.key ? '#0C1018' : 'transparent', color: preset === p.key ? '#00E5A0' : '#7A90A8' }}>{p.label}</button>
        ))}
      </div>

      {preset === 'custom' && (
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', marginBottom: '12px' }}>
          <div><div style={label}>From</div><input type="date" value={custom.from} max={custom.to} onChange={e => e.target.value && setCustom({ ...custom, from: e.target.value })} style={input} /></div>
          <div><div style={label}>To</div><input type="date" value={custom.to} min={custom.from} onChange={e => e.target.value && setCustom({ ...custom, to: e.target.value })} style={input} /></div>
        </div>
      )}

      <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '14px' }}>
        {agentName} · {range.from === range.to ? full(range.from) : `${full(range.from)} – ${full(range.to)}`}
        <span style={{ fontWeight: 400, color: '#7A90A8' }}> · {rangeDays} day{rangeDays === 1 ? '' : 's'}{group === 'day' && !dayOk ? ' · grouped by week (daily view is limited to a year)' : ''}</span>
      </div>

      {error && <div style={{ background: '#2A1015', border: '1px solid #EF4444', color: '#FCA5A5', padding: '12px 14px', borderRadius: '8px', fontSize: '12px', marginBottom: '14px' }}>{error}</div>}
      {loading && !data && !error && <div style={{ color: '#7A90A8', fontSize: '12px', padding: '30px 0' }}>Loading report…</div>}

      {data && !error && (
        <div style={{ opacity: loading ? 0.5 : 1, transition: 'opacity 0.2s', animation: 'rpfade 0.35s ease both' }}>
          {/* Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px', marginBottom: '14px' }}>
            {card('ALP Submitted', money(data.totals.alp), '#00E5A0', 'from JotForm')}
            {hasNet && card('Net', money(data.net.total), '#F59E0B', data.net.pendingMonths > 0 ? `not entered for ${data.net.pendingMonths} month${data.net.pendingMonths > 1 ? 's' : ''}` : 'entered by management')}
            {card('Sales', num(data.totals.sales) === '—' ? '0' : num(data.totals.sales))}
            {card('Appointments', num(data.totals.appointments) === '—' ? '0' : num(data.totals.appointments))}
            {card('Sits', num(data.totals.sits) === '—' ? '0' : num(data.totals.sits))}
            {card('Show %', pct(data.totals.showRatio, data.totals.appointments))}
            {card('Close %', pct(data.totals.closeRatio, data.totals.sits))}
            {card('Avg / Sale', money(data.totals.avgAlpPerSale))}
            {card('Referral ALP', money(data.totals.refAlp), '#A78BFA')}
            {card('Ref Appts', num(data.totals.refAppointments) === '—' ? '0' : num(data.totals.refAppointments))}
            {card('Ref Sits', num(data.totals.refSits) === '—' ? '0' : num(data.totals.refSits))}
            {card('Ref Sales', num(data.totals.refSales) === '—' ? '0' : num(data.totals.refSales))}
            {card('Ref Show %', pct(data.totals.refShowRatio, data.totals.refAppointments))}
            {card('Ref Close %', pct(data.totals.refCloseRatio, data.totals.refSits))}
            {card('Reports In', String(data.totals.reports))}
          </div>

          {data.net.note && <div style={note}>{data.net.note}</div>}
          {hasNet && data.net.pendingMonths > 0 && <div style={note}>Net is entered monthly by management. Months with no Net entered show “—”.</div>}

          {/* Period table */}
          <div style={{ fontSize: '10px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: 700, margin: '14px 0 8px' }}>
            By {shownGroup === 'none' ? 'range' : shownGroup}
          </div>
          <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '980px' }}>
              <thead><tr style={{ background: '#111820' }}>
                <th style={{ ...th, textAlign: 'left' }}>Period</th>
                {headsFor(periodNet).map(h => <th key={h} style={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {data.periods.map(p => {
                  const l = periodLabel(shownGroup, p)
                  return (
                    <tr key={p.key} style={{ borderTop: '1px solid #111820', opacity: p.reports === 0 ? 0.5 : 1 }}>
                      <td style={{ ...td, textAlign: 'left', color: '#ECF0F5', fontWeight: 600 }}>{l.main}{l.sub && <span style={{ color: '#3D5068', fontWeight: 400, marginLeft: '8px', fontSize: '10px' }}>{l.sub}</span>}</td>
                      {metricCells(p, p.net, periodNet)}
                    </tr>
                  )
                })}
                <tr style={{ borderTop: '1px solid #1C2A3A', background: '#0A0E14' }}>
                  <td style={{ ...td, textAlign: 'left', color: '#ECF0F5', fontWeight: 800 }}>Total</td>
                  {metricCells(data.totals, data.net.total, periodNet)}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Agent breakdown (team) */}
          {data.scope === 'team' && data.agents && (
            <>
              <div style={{ fontSize: '10px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: 700, margin: '20px 0 8px' }}>By agent <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>· click an agent to open their report</span></div>
              <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '980px' }}>
                  <thead><tr style={{ background: '#111820' }}>
                    <th style={{ ...th, textAlign: 'left' }}>Agent</th>
                    {headsFor(hasNet).map(h => <th key={h} style={th}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {data.agents.map(a => (
                      <tr key={a.id} onClick={() => setScope(a.id)} style={{ borderTop: '1px solid #111820', cursor: 'pointer', opacity: a.reports === 0 ? 0.5 : 1 }}>
                        <td style={{ ...td, textAlign: 'left', color: '#ECF0F5', fontWeight: 600 }}>{a.full_name}</td>
                        {metricCells(a, a.net, hasNet)}
                      </tr>
                    ))}
                    {data.former && (
                      <tr style={{ borderTop: '1px solid #1C2A3A', background: '#0A0E14' }}>
                        <td style={{ ...td, textAlign: 'left', color: '#7A90A8' }}>Former agents ({data.former.agents}) <span style={{ color: '#3D5068', fontSize: '10px' }}>· counted in team totals</span></td>
                        {metricCells(data.former, data.former.net, hasNet, true)}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Daily notes (individual, by day) */}
          {data.scope === 'agent' && notes.length > 0 && (
            <>
              <div style={{ fontSize: '10px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: 700, margin: '20px 0 8px' }}>Daily notes</div>
              <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', padding: '4px 16px' }}>
                {notes.map(p => (
                  <div key={p.key} style={{ padding: '10px 0', borderBottom: '1px solid #111820' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#ECF0F5', marginBottom: '4px' }}>{periodLabel('day', p).main}</div>
                    {(p.win_of_day || []).map((w, i) => <div key={`w${i}`} style={{ fontSize: '12px', color: '#00E5A0', marginBottom: '2px' }}>Win: <span style={{ color: '#B8C4D2' }}>{w}</span></div>)}
                    {(p.struggles || []).map((s, i) => <div key={`s${i}`} style={{ fontSize: '12px', color: '#F59E0B', marginBottom: '2px' }}>Struggle: <span style={{ color: '#B8C4D2' }}>{s}</span></div>)}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

const th: React.CSSProperties = { padding: '10px 12px', fontSize: '9px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '10px 12px', fontSize: '12px', textAlign: 'right', whiteSpace: 'nowrap' }
const label: React.CSSProperties = { fontSize: '9px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px', fontWeight: 600 }
const input: React.CSSProperties = { background: '#111820', border: '1px solid #1C2A3A', color: '#ECF0F5', borderRadius: '8px', padding: '8px 10px', fontSize: '12px', colorScheme: 'dark' }
const seg: React.CSSProperties = { display: 'flex', gap: '2px', background: '#111820', border: '1px solid #1C2A3A', padding: '3px', borderRadius: '8px', width: 'fit-content' }
const segBtn: React.CSSProperties = { padding: '6px 14px', borderRadius: '5px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', border: 'none' }
const note: React.CSSProperties = { fontSize: '11px', color: '#7A90A8', background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '8px', padding: '8px 12px', marginBottom: '8px' }
