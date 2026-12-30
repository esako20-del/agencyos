'use client'
import { useState, useEffect } from 'react'

const TIER_COLORS: Record<string, string> = {
  s_tier: '#F59E0B', a_tier: '#00E5A0', b_tier: '#3B82F6', c_tier: '#A78BFA', t_tier: '#F97316', i_tier: '#EF4444',
}
const TIER_LABELS: Record<string, string> = { s_tier: 'S', a_tier: 'A', b_tier: 'B', c_tier: 'C', t_tier: 'T', i_tier: 'I', new: 'N' }
const RANK_COLORS = ['#F59E0B', '#94A3B8', '#B45309']

type Period = 'day' | 'week' | 'month' | 'ytd' | 'custom'
const TABS: { key: Period; label: string }[] = [
  { key: 'day', label: 'Yesterday' }, { key: 'week', label: 'Weekly' }, { key: 'month', label: 'Monthly' }, { key: 'ytd', label: 'YTD' }, { key: 'custom', label: 'Custom' },
]

interface Row {
  rank: number | null; id: string; full_name: string; tier: string | null
  submitted: number; net: number | null; sales: number; sits: number; appointments: number
  showRatio: number; closeRatio: number; refAlp: number; reports: number
}
interface Former { agents: number; alp: number; net: number | null; sales: number; sits: number; appointments: number; showRatio: number; closeRatio: number; refAlp: number }
interface LB {
  period: Period; anchor: string; range: { from: string; to: string }; today: string
  rank: 'submitted' | 'net'; showNet: boolean; prev: string; next: string | null; dataNote: string | null
  team: { submitted: number; net: number | null; sales: number; sits: number; appointments: number; showRatio: number; closeRatio: number; refAlp: number; reports: number; pendingNetMonths: number }
  former: Former | null
  rows: Row[]
}

const money = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? '—' : `$${Math.round(v).toLocaleString('en-US')}`)
const pctFmt = (v: number, any: boolean) => (any ? `${v}%` : '—')
const d = (ymd: string) => new Date(`${ymd}T12:00:00`)

function periodLabel(lb: LB): string {
  if (lb.period === 'custom') {
    const a = d(lb.range.from).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    const b = d(lb.range.to).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    return lb.range.from === lb.range.to ? a : `${a} – ${b}`
  }
  if (lb.period === 'day') return d(lb.range.from).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  if (lb.period === 'week') {
    const a = d(lb.range.from).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const b = d(lb.range.to).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    return `${a} – ${b}`
  }
  if (lb.period === 'month') return d(lb.range.from).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const y = lb.range.from.slice(0, 4)
  return y === lb.today.slice(0, 4) ? `${y} Year to Date` : `Full Year ${y}`
}

export default function LeaderboardView() {
  const [period, setPeriod] = useState<Period>('day')
  const [anchor, setAnchor] = useState<string | null>(null) // null = current period
  const [cFrom, setCFrom] = useState('')
  const [cTo, setCTo] = useState('')
  const [cApplied, setCApplied] = useState<{ from: string; to: string } | null>(null)
  const [rank, setRank] = useState<'submitted' | 'net'>('submitted')
  const [lb, setLb] = useState<LB | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [grown, setGrown] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (period === 'custom' && !cApplied) { setLb(null); setError(''); setLoading(false); return }
      setLoading(true); setError(''); setGrown(false)
      try {
        const qs = period === 'custom' && cApplied ? `period=custom&from=${cApplied.from}&to=${cApplied.to}` : `period=${period}&rank=${rank}${anchor ? `&date=${anchor}` : ''}`
        const res = await fetch(`/api/leaderboard?${qs}`, { cache: 'no-store' })
        const json = await res.json()
        if (cancelled) return
        if (!res.ok) { setError(json.error || 'Could not load leaderboard'); setLb(null) }
        else { setLb(json.data); setTimeout(() => { if (!cancelled) setGrown(true) }, 60) }
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Could not load leaderboard')
      }
      if (!cancelled) setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [period, anchor, rank, cApplied])

  const switchPeriod = (p: Period) => { setPeriod(p); setAnchor(null) }

  const showNet = !!lb && lb.showNet
  const cols = showNet ? '44px 1.5fr 150px 130px 70px 70px 80px 80px 100px' : '44px 1.5fr 160px 70px 70px 80px 80px 100px'
  const heads = showNet
    ? ['#', 'Agent', 'Submitted (JotForm)', 'Net (Manual)', 'Sales', 'Sits', 'Show %', 'Close %', 'Referral']
    : ['#', 'Agent', 'ALP Submitted', 'Sales', 'Sits', 'Show %', 'Close %', 'Referral']
  const useNetRank = !!lb && lb.showNet && lb.rank === 'net'
  const maxVal = lb ? Math.max(1, ...lb.rows.map(r => (useNetRank ? r.net || 0 : r.submitted))) : 1

  const card = (label: string, value: string, color = '#ECF0F5') => (
    <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '10px', padding: '12px 14px', flex: 1, minWidth: '120px' }}>
      <div style={{ fontSize: '9px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: '20px', fontWeight: 800, color, marginTop: '4px' }}>{value}</div>
    </div>
  )

  return (
    <div style={{ padding: '24px', color: '#ECF0F5', maxWidth: '1200px' }}>
      <style>{`@keyframes lbfade { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }`}</style>

      <div style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Leaderboard</div>
        <div style={{ fontSize: '11px', color: '#7A90A8', marginTop: '3px' }}>Weeks run Monday – Sunday · Eastern time</div>
      </div>

      {/* Period tabs */}
      <div style={{ display: 'flex', gap: '2px', background: '#111820', border: '1px solid #1C2A3A', padding: '3px', borderRadius: '8px', width: 'fit-content', marginBottom: '14px' }}>
        {TABS.map(t => (
          <button key={t.key} onClick={() => switchPeriod(t.key)} style={{
            padding: '7px 18px', borderRadius: '5px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: 'none',
            background: period === t.key ? '#0C1018' : 'transparent', color: period === t.key ? '#00E5A0' : '#7A90A8',
          }}>{t.label}</button>
        ))}
      </div>

      {/* Custom date range */}
      {period === 'custom' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <span style={{ fontSize: '10px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px' }}>From</span>
          <input type="date" value={cFrom} onChange={e => setCFrom(e.target.value)} style={dateInput} />
          <span style={{ fontSize: '10px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px' }}>To</span>
          <input type="date" value={cTo} onChange={e => setCTo(e.target.value)} style={dateInput} />
          <button
            disabled={!cFrom || !cTo || cFrom > cTo}
            onClick={() => setCApplied({ from: cFrom, to: cTo })}
            style={{ background: !cFrom || !cTo || cFrom > cTo ? '#111820' : '#00E5A0', color: !cFrom || !cTo || cFrom > cTo ? '#3D5068' : '#000', border: 'none', borderRadius: '8px', padding: '8px 16px', fontSize: '12px', fontWeight: 700, cursor: !cFrom || !cTo || cFrom > cTo ? 'default' : 'pointer' }}>
            Show leaderboard
          </button>
          {cFrom && cTo && cFrom > cTo && <span style={{ fontSize: '11px', color: '#FCA5A5' }}>Start date must be before the end date</span>}
        </div>
      )}
      {period === 'custom' && !cApplied && <div style={{ color: '#7A90A8', fontSize: '12px', padding: '10px 0 30px' }}>Pick a start and end date, then press Show leaderboard.</div>}

      {/* Navigator + rank toggle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
        {period !== 'custom' && <button disabled={!lb} onClick={() => lb && setAnchor(lb.prev)} style={navBtn(!!lb)}>←</button>}
        <div style={{ fontSize: '15px', fontWeight: 700, minWidth: '200px', textAlign: 'center' }}>{lb ? periodLabel(lb) : period === 'custom' ? '' : '…'}</div>
        {period !== 'custom' && <button disabled={!lb || !lb.next} onClick={() => lb && lb.next && setAnchor(lb.next)} style={navBtn(!!lb && !!lb.next)}>→</button>}
        {period !== 'custom' && anchor && <button onClick={() => setAnchor(null)} style={{ ...navBtn(true), fontSize: '11px', padding: '6px 12px' }}>Back to current</button>}

        {showNet && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '10px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px' }}>Rank by</span>
            <div style={{ display: 'flex', gap: '2px', background: '#111820', border: '1px solid #1C2A3A', padding: '3px', borderRadius: '8px' }}>
              {([{ k: 'submitted', l: 'Submitted' }, { k: 'net', l: 'Net' }] as { k: 'submitted' | 'net'; l: string }[]).map(o => (
                <button key={o.k} onClick={() => setRank(o.k)} style={{
                  padding: '5px 14px', borderRadius: '5px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', border: 'none',
                  background: rank === o.k ? '#0C1018' : 'transparent', color: rank === o.k ? '#00E5A0' : '#7A90A8',
                }}>{o.l}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && <div style={{ background: '#2A1015', border: '1px solid #EF4444', color: '#FCA5A5', padding: '12px 14px', borderRadius: '8px', fontSize: '12px', marginBottom: '14px' }}>{error}</div>}
      {loading && !lb && <div style={{ color: '#7A90A8', fontSize: '12px', padding: '30px 0' }}>Loading leaderboard…</div>}

      {lb && (
        <div style={{ opacity: loading ? 0.5 : 1, transition: 'opacity 0.2s' }}>
          {/* Team summary */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
            {card(showNet ? 'Team Submitted' : 'Team ALP', money(lb.team.submitted), '#00E5A0')}
            {showNet && card('Team Net', money(lb.team.net), '#F59E0B')}
            {card('Sales', String(lb.team.sales))}
            {card('Show %', pctFmt(lb.team.showRatio, lb.team.appointments > 0))}
            {card('Close %', pctFmt(lb.team.closeRatio, lb.team.sits > 0))}
            {card('Reports In', String(lb.team.reports))}
          </div>

          {lb.dataNote && <div style={{ fontSize: '11px', color: '#F59E0B', background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px' }}>{lb.dataNote}</div>}
          {showNet && lb.team.pendingNetMonths > 0 && <div style={{ fontSize: '11px', color: '#7A90A8', background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px' }}>Net has not been entered yet for {lb.team.pendingNetMonths} month{lb.team.pendingNetMonths > 1 ? 's' : ''} in this period. Agents without Net show “—”.</div>}

          {/* Podium */}
          {(() => {
            const top = lb.rows.filter(r => r.rank && r.rank <= 3).sort((a, b) => (a.rank as number) - (b.rank as number))
            if (top.length === 0) return null
            const order = [top.find(r => r.rank === 2), top.find(r => r.rank === 1), top.find(r => r.rank === 3)].filter(Boolean) as Row[]
            const heights: Record<number, number> = { 1: 170, 2: 140, 3: 120 }
            const medals: Record<number, { c: string; label: string }> = { 1: { c: '#F5B301', label: '1st' }, 2: { c: '#C0CAD6', label: '2nd' }, 3: { c: '#CD7F32', label: '3rd' } }
            return (
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', justifyContent: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
                {order.map(r => {
                  const m = medals[r.rank as number]
                  const val = useNetRank ? r.net : r.submitted
                  return (
                    <div key={r.id} onClick={() => { window.location.href = `/dashboard/team/${r.id}` }}
                      style={{ flex: '1 1 200px', maxWidth: '280px', minHeight: `${heights[r.rank as number]}px`, cursor: 'pointer', textAlign: 'center', padding: '16px 14px', borderRadius: '14px',
                        background: `linear-gradient(180deg, ${m.c}26 0%, #0C1018 100%)`, border: `1px solid ${m.c}88`, boxShadow: `0 0 24px ${m.c}22`,
                        display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '6px', animation: `lbfade 0.5s ease ${r.rank === 1 ? 0.25 : r.rank === 2 ? 0.1 : 0.4}s both` }}>
                      <div style={{ fontSize: r.rank === 1 ? '34px' : '28px', fontWeight: 900, color: m.c, lineHeight: 1 }}>#{r.rank}</div>
                      <div style={{ fontSize: '10px', letterSpacing: '2px', textTransform: 'uppercase', color: m.c, fontWeight: 700 }}>{m.label} place</div>
                      <div style={{ fontSize: '16px', fontWeight: 800, color: '#ECF0F5' }}>{r.full_name}</div>
                      <div style={{ fontSize: r.rank === 1 ? '24px' : '20px', fontWeight: 800, color: m.c }}>{money(val)}</div>
                      <div style={{ fontSize: '11px', color: '#7A90A8' }}>{r.sales || 0} sales · {r.sits || 0} sits</div>
                    </div>
                  )
                })}
              </div>
            )
          })()}

          {/* Table */}
          <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: cols, padding: '10px 16px', background: '#111820', borderBottom: '1px solid #1C2A3A' }}>
              {heads.map(h => <div key={h} style={{ fontSize: '9px', color: '#3D5068', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600 }}>{h}</div>)}
            </div>

            {lb.rows.filter(r => !(r.rank && r.rank <= 3)).map((r, i) => {
              const tierColor = TIER_COLORS[r.tier || ''] || '#7A90A8'
              const rankColor = r.rank && r.rank <= 3 ? RANK_COLORS[r.rank - 1] : '#3D5068'
              const barVal = useNetRank ? r.net || 0 : r.submitted
              const dim = r.rank === null
              return (
                <div key={r.id} onClick={() => { window.location.href = `/dashboard/team/${r.id}` }}
                  style={{ display: 'grid', gridTemplateColumns: cols, padding: '11px 16px', borderBottom: '1px solid #111820', alignItems: 'center', cursor: 'pointer', opacity: dim ? 0.55 : 1, animation: `lbfade 0.35s ease ${Math.min(i, 14) * 0.03}s both` }}>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: rankColor }}>{r.rank ?? '—'}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                    <div style={{ width: '22px', height: '22px', borderRadius: '5px', background: `${tierColor}22`, border: `1px solid ${tierColor}66`, color: tierColor, fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{TIER_LABELS[r.tier || ''] || '?'}</div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{r.full_name}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: !useNetRank ? '#00E5A0' : '#ECF0F5' }}>{money(r.submitted)}</div>
                    {!useNetRank && <div style={{ height: '3px', background: '#111820', borderRadius: '2px', marginTop: '5px', width: '90%' }}>
                      <div style={{ height: '3px', borderRadius: '2px', background: '#00E5A0', width: grown ? `${Math.round((barVal / maxVal) * 100)}%` : '0%', transition: 'width 0.7s ease' }} />
                    </div>}
                  </div>
                  {showNet && (
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: useNetRank ? '#F59E0B' : '#ECF0F5' }}>{money(r.net)}</div>
                      {useNetRank && <div style={{ height: '3px', background: '#111820', borderRadius: '2px', marginTop: '5px', width: '90%' }}>
                        <div style={{ height: '3px', borderRadius: '2px', background: '#F59E0B', width: grown ? `${Math.round((barVal / maxVal) * 100)}%` : '0%', transition: 'width 0.7s ease' }} />
                      </div>}
                    </div>
                  )}
                  <div style={cell}>{r.sales || '—'}</div>
                  <div style={cell}>{r.sits || '—'}</div>
                  <div style={cell}>{pctFmt(r.showRatio, r.appointments > 0)}</div>
                  <div style={cell}>{pctFmt(r.closeRatio, r.sits > 0)}</div>
                  <div style={cell}>{money(r.refAlp)}</div>
                </div>
              )
            })}

            {lb.rows.length === 0 && <div style={{ padding: '24px', fontSize: '12px', color: '#7A90A8' }}>No active agents to show.</div>}

            {lb.former && (
              <div style={{ display: 'grid', gridTemplateColumns: cols, padding: '11px 16px', borderTop: '1px solid #1C2A3A', background: '#0A0E14', alignItems: 'center' }}>
                <div />
                <div style={{ fontSize: '12px', color: '#7A90A8' }}>Former agents ({lb.former.agents}) <span style={{ color: '#3D5068' }}>· counted in team totals</span></div>
                <div style={{ fontSize: '12px', color: '#7A90A8' }}>{money(lb.former.alp)}</div>
                {showNet && <div style={{ fontSize: '12px', color: '#7A90A8' }}>{money(lb.former.net)}</div>}
                <div style={{ ...cell, color: '#7A90A8' }}>{lb.former.sales || '—'}</div>
                <div style={{ ...cell, color: '#7A90A8' }}>{lb.former.sits || '—'}</div>
                <div /><div />
                <div style={{ ...cell, color: '#7A90A8' }}>{money(lb.former.refAlp)}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const dateInput: React.CSSProperties = { background: '#111820', border: '1px solid #1C2A3A', borderRadius: '8px', padding: '7px 12px', color: '#ECF0F5', fontSize: '12px', outline: 'none', cursor: 'pointer', colorScheme: 'dark' }
const cell: React.CSSProperties = { fontSize: '12px', color: '#B8C4D2' }
function navBtn(enabled: boolean): React.CSSProperties {
  return { background: '#111820', border: '1px solid #1C2A3A', color: enabled ? '#ECF0F5' : '#3D5068', borderRadius: '8px', padding: '6px 14px', fontSize: '14px', fontWeight: 700, cursor: enabled ? 'pointer' : 'default' }
}
