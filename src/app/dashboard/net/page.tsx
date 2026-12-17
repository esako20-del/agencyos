'use client'

import { useCallback, useEffect, useState } from 'react'
import { todayET } from '@/lib/dates'

interface AgentLite { id: string; full_name: string; is_active: boolean }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US')

export default function NetPage() {
  const [year, setYear] = useState(+todayET().slice(0, 4))
  const [agents, setAgents] = useState<AgentLite[]>([])
  // saved values keyed "agentId|month"; draft = what is typed in the box right now
  const [saved, setSaved] = useState<{ [k: string]: number }>({})
  const [draft, setDraft] = useState<{ [k: string]: string }>({})
  const [status, setStatus] = useState<{ [k: string]: 'saving' | 'saved' | 'error' }>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (y: number) => {
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/monthlynet?year=' + y, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error || 'Could not load')
      const s: { [k: string]: number } = {}
      json.data.net.forEach((n: any) => { if (Number(n.net_alp) > 0) s[n.agent_id + '|' + n.month] = Number(n.net_alp) })
      setAgents(json.data.agents); setSaved(s); setDraft({}); setStatus({})
    } catch (e: any) { setError(e.message || 'Could not load') }
    setLoading(false)
  }, [])
  useEffect(() => { load(year) }, [year, load])

  const valueOf = (key: string) => (key in draft ? draft[key] : saved[key] ? String(saved[key]) : '')

  const commit = async (agentId: string, month: number) => {
    const key = agentId + '|' + month
    if (!(key in draft)) return
    const text = draft[key].replace(/[$,\s]/g, '')
    const before = saved[key] || 0
    const num = text === '' ? 0 : Number(text)
    if (text !== '' && (!isFinite(num) || num < 0)) { setStatus(s => ({ ...s, [key]: 'error' })); return }
    if (num === before) { setDraft(d => { const c = { ...d }; delete c[key]; return c }); return }
    setStatus(s => ({ ...s, [key]: 'saving' }))
    try {
      const res = await fetch('/api/monthlynet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent_id: agentId, year, month, net_alp: num }) })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error)
      setSaved(s => { const c = { ...s }; if (json.data.net_alp) c[key] = json.data.net_alp; else delete c[key]; return c })
      setDraft(d => { const c = { ...d }; delete c[key]; return c })
      setStatus(s => ({ ...s, [key]: 'saved' }))
      setTimeout(() => setStatus(s => { const c = { ...s }; if (c[key] === 'saved') delete c[key]; return c }), 1800)
    } catch { setStatus(s => ({ ...s, [key]: 'error' })) }
  }

  const rowTotal = (id: string) => { let t = 0; for (let m = 1; m <= 12; m++) t += saved[id + '|' + m] || 0; return t }
  const colTotal = (m: number) => agents.reduce((t, a) => t + (saved[a.id + '|' + m] || 0), 0)
  const grand = agents.reduce((t, a) => t + rowTotal(a.id), 0)
  const active = agents.filter(a => a.is_active)
  const former = agents.filter(a => !a.is_active)

  const th: React.CSSProperties = { padding: '9px 6px', fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }
  const cellBorder = '1px solid #111C28'

  const row = (a: AgentLite) => (
    <tr key={a.id} style={{ borderTop: cellBorder }}>
      <td style={{ padding: '6px 12px', fontSize: '13px', fontWeight: 600, color: a.is_active ? '#E2EAF4' : '#7A90A8', whiteSpace: 'nowrap', position: 'sticky', left: 0, background: '#0C1018' }}>{a.full_name}</td>
      {MONTHS.map((_, i) => {
        const m = i + 1, key = a.id + '|' + m, st = status[key]
        return (
          <td key={m} style={{ padding: '4px 3px' }}>
            <input
              inputMode="decimal"
              value={valueOf(key)}
              placeholder="—"
              onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))}
              onBlur={() => commit(a.id, m)}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
              style={{ width: '78px', background: '#080B10', color: '#F59E0B', fontWeight: 700, fontSize: '12px', textAlign: 'right', padding: '6px 7px', borderRadius: '6px', outline: 'none',
                border: '1px solid ' + (st === 'error' ? '#EF4444' : st === 'saved' ? '#00E5A0' : st === 'saving' ? '#7A90A8' : '#1C2A3A') }}
            />
          </td>
        )
      })}
      <td style={{ padding: '6px 12px', textAlign: 'right', fontSize: '13px', fontWeight: 700, color: rowTotal(a.id) ? '#F59E0B' : '#4A6070', whiteSpace: 'nowrap' }}>{rowTotal(a.id) ? money(rowTotal(a.id)) : '—'}</td>
    </tr>
  )

  return (
    <div style={{ padding: '32px 36px', maxWidth: '1500px' }}>
      <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#fff', margin: 0 }}>Net</h1>
      <p style={{ fontSize: '12px', color: '#4A6070', margin: '6px 0 18px' }}>Actual NET sales entered by management, one total per agent per month. Saves when you click out of a box or press Enter. Leave blank for "not entered".</p>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
        <button onClick={() => setYear(y => y - 1)} style={{ background: '#0C1018', border: '1px solid #1C2A3A', color: '#E2EAF4', borderRadius: '8px', padding: '7px 13px', cursor: 'pointer' }}>←</button>
        <div style={{ fontSize: '20px', fontWeight: 800, color: '#fff', minWidth: '70px', textAlign: 'center' }}>{year}</div>
        <button onClick={() => setYear(y => y + 1)} style={{ background: '#0C1018', border: '1px solid #1C2A3A', color: '#E2EAF4', borderRadius: '8px', padding: '7px 13px', cursor: 'pointer' }}>→</button>
        {year !== +todayET().slice(0, 4) && <button onClick={() => setYear(+todayET().slice(0, 4))} style={{ background: 'transparent', border: 'none', color: '#00E5A0', cursor: 'pointer', fontSize: '12px' }}>Back to current year</button>}
      </div>

      {error && <div style={{ background: '#1a0c0c', border: '1px solid #EF4444', color: '#FCA5A5', borderRadius: '8px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px' }}>{error}</div>}
      {Object.keys(status).some(k => status[k] === 'error') && <div style={{ background: '#1a0c0c', border: '1px solid #EF4444', color: '#FCA5A5', borderRadius: '8px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px' }}>A box with a red outline did not save. Check the number and click out of it again.</div>}

      {loading ? <div style={{ color: '#4A6070', fontSize: '13px' }}>Loading…</div> : (
        <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr>
              <th style={{ ...th, textAlign: 'left', padding: '9px 12px', position: 'sticky', left: 0, background: '#0C1018' }}>Agent</th>
              {MONTHS.map(m => <th key={m} style={th}>{m}</th>)}
              <th style={{ ...th, padding: '9px 12px' }}>{year} Total</th>
            </tr></thead>
            <tbody>
              {active.map(row)}
              {former.length > 0 && <tr><td colSpan={14} style={{ padding: '10px 12px 4px', fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', borderTop: cellBorder }}>Former agents (still counted in team totals)</td></tr>}
              {former.map(row)}
              <tr style={{ borderTop: '1px solid #1C2A3A' }}>
                <td style={{ padding: '9px 12px', fontSize: '13px', fontWeight: 800, color: '#fff', position: 'sticky', left: 0, background: '#0C1018' }}>Team</td>
                {MONTHS.map((_, i) => <td key={i} style={{ padding: '9px 10px', textAlign: 'right', fontSize: '12px', fontWeight: 700, color: colTotal(i + 1) ? '#F59E0B' : '#4A6070', whiteSpace: 'nowrap' }}>{colTotal(i + 1) ? money(colTotal(i + 1)) : '—'}</td>)}
                <td style={{ padding: '9px 12px', textAlign: 'right', fontSize: '13px', fontWeight: 800, color: '#F59E0B', whiteSpace: 'nowrap' }}>{money(grand)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
