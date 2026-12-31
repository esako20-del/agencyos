'use client'

import { useCallback, useEffect, useState } from 'react'
import { todayET } from '@/lib/dates'
import { getFlag, Flag } from '@/lib/recruitingFlags'

interface Candidate {
  id: string; first_name: string; last_name: string | null; email: string | null; phone: string | null; state: string | null
  source: string; source_name: string | null; owner: string | null; hire_date: string
  stage: string; stage_entered_at: string; dropped_reason: string | null
  next_action: string | null; notes: string | null; vendor_note: string | null; billing_status: string; replacement_requested: boolean
  licensing_status: string | null; exam_attempts: number; exam_result: string | null
  next_action_due: string | null; exam_date: string | null; vendor_notified_at: string | null; left_agency: boolean; updated_at: string
  vendor_batch_date: string | null
  agent_id: string | null
  first_attempt_at: string | null; responded_at: string | null; welcome_call_at: string | null; registered_at: string | null; course_completed_at: string | null
  exam_scheduled_at: string | null; exam_result_at: string | null; licensed_at: string | null; expectations_meeting_at: string | null; training_started_at: string | null
}

const LEVEL_COLOR: { [k: string]: string } = { red: '#EF4444', yellow: '#F59E0B', green: '#00E5A0', none: '#2A3A4C' }
const Dot = ({ f }: { f: Flag }) => <span title={f.reason || 'No flag'} style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: LEVEL_COLOR[f.level], flexShrink: 0 }} />

const STAGES: { key: string; label: string; color: string }[] = [
  { key: 'new_hire', label: 'New hire', color: '#7A90A8' },
  { key: 'welcome_call', label: 'Welcome call done', color: '#7A90A8' },
  { key: 'registered', label: 'Registered', color: '#3B82F6' },
  { key: 'course', label: 'Course in progress', color: '#3B82F6' },
  { key: 'course_complete', label: 'Course complete', color: '#3B82F6' },
  { key: 'exam_scheduled', label: 'Exam stage', color: '#F59E0B' },
  { key: 'licensed', label: 'Licensed', color: '#00E5A0' },
  { key: 'onboarding', label: 'Onboarding', color: '#00E5A0' },
  { key: 'expectations', label: 'Expectations meeting', color: '#00E5A0' },
  { key: 'training', label: 'In training', color: '#00E5A0' },
  { key: 'release_passed', label: 'Release passed', color: '#00E5A0' },
  { key: 'presenting', label: 'Presenting', color: '#00E5A0' },
  { key: 'first_sale', label: 'First sale', color: '#F5B301' },
  { key: 'needs_review', label: 'Needs review', color: '#F59E0B' },
  { key: 'dropped', label: 'Dropped', color: '#EF4444' },
]
const STAGE: { [k: string]: { label: string; color: string } } = {}
STAGES.forEach(s => { STAGE[s.key] = { label: s.label, color: s.color } })

const OWNERS = ['Enri', 'Bruno', 'Luis']
const SOURCES = ['Vendor', 'Personal recruit', 'Other']

const fmtPhone = (p: string | null) => {
  if (!p) return ''
  const d = p.replace(/\D/g, '')
  const t = d.length === 11 && d[0] === '1' ? d.slice(1) : d
  return t.length === 10 ? '(' + t.slice(0, 3) + ') ' + t.slice(3, 6) + '-' + t.slice(6) : p
}
const fmtDate = (ymd: string) => {
  if (!ymd) return ''
  const [y, m, d] = ymd.split('-')
  return m + '/' + d + '/' + y.slice(2)
}
const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000))

const inputStyle: React.CSSProperties = { width: '100%', background: '#080B10', border: '1px solid #1C2A3A', color: '#E2EAF4', borderRadius: '8px', padding: '9px 11px', fontSize: '13px', outline: 'none', boxSizing: 'border-box', colorScheme: 'dark' }
const labelStyle: React.CSSProperties = { display: 'block', fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', fontWeight: 600, marginBottom: '5px' }
const th: React.CSSProperties = { padding: '10px 12px', fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', fontWeight: 600, textAlign: 'left', whiteSpace: 'nowrap' }

const emptyForm = () => ({ first_name: '', last_name: '', email: '', phone: '', state: '', source: 'Vendor', source_name: 'HMG Careers', owner: '', hire_date: todayET(), notes: '' })

export default function RecruitingPage() {
  const [list, setList] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('active')
  const [ownerFilter, setOwnerFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [view, setView] = useState<'board' | 'list' | 'scorecard'>('board')
  const [picked, setPicked] = useState<string | null>(null)
  const [showAllAttn, setShowAllAttn] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/candidates', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error || 'Could not load')
      setList(json.data)
    } catch (e: any) { setError(e.message || 'Could not load') }
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  const submit = async () => {
    setSaving(true); setFormError('')
    try {
      const res = await fetch('/api/candidates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error || 'Could not save')
      setShowAdd(false); setForm(emptyForm()); await load()
    } catch (e: any) { setFormError(e.message || 'Could not save') }
    setSaving(false)
  }

  const q = search.trim().toLowerCase()
  const base = list.filter(c => {
    if (ownerFilter && (c.owner || '') !== ownerFilter) return false
    if (sourceFilter && c.source !== sourceFilter) return false
    if (q) {
      const hay = ((c.first_name || '') + ' ' + (c.last_name || '') + ' ' + (c.email || '') + ' ' + (c.phone || '').replace(/\D/g, '') + ' ' + (c.state || '')).toLowerCase()
      if (hay.indexOf(q) < 0 && hay.indexOf(q.replace(/\D/g, '')) < 0) return false
    }
    return true
  })
  const shown = base.filter(c => (stageFilter === 'active' ? c.stage !== 'dropped' : stageFilter === 'all' ? true : c.stage === stageFilter))
  const today = todayET()
  const nowMs = Date.now()
  const flagOf = (c: Candidate): Flag => getFlag(c, today, nowMs)
  const attention = base
    .map(c => ({ c, f: flagOf(c) }))
    .filter(x => x.f.level === 'red' || x.f.level === 'yellow')
    .sort((a, b) => (a.f.level === b.f.level ? 0 : a.f.level === 'red' ? -1 : 1))
  const redCount = attention.filter(x => x.f.level === 'red').length
  const selected = picked ? list.find(c => c.id === picked) || null : null

  const count = (fn: (c: Candidate) => boolean) => list.filter(fn).length
  const tiles = [
    { label: 'In the pipeline', value: count(c => c.stage !== 'dropped' && c.stage !== 'needs_review' && c.stage !== 'first_sale'), color: '#00E5A0' },
    { label: 'Red flags', value: redCount, color: '#EF4444' },
    { label: 'Yellow flags', value: attention.length - redCount, color: '#F59E0B' },
    { label: 'Needs review', value: count(c => c.stage === 'needs_review'), color: '#F59E0B' },
    { label: 'Dropped', value: count(c => c.stage === 'dropped'), color: '#EF4444' },
    { label: 'Every prospect on record', value: list.length, color: '#E2EAF4' },
  ]

  const field = (label: string, node: React.ReactNode) => <div><label style={labelStyle}>{label}</label>{node}</div>
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [k]: e.target.value }))
  const sel = (style?: React.CSSProperties): React.CSSProperties => ({ ...inputStyle, padding: '8px 10px', cursor: 'pointer', ...style })

  return (
    <div style={{ padding: '32px 36px', maxWidth: '1500px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#fff', margin: 0 }}>Recruiting</h1>
          <p style={{ fontSize: '12px', color: '#4A6070', margin: '6px 0 18px' }}>Every prospect from the vendor and your own recruits, including the ones who dropped off.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        <div style={{ display: 'flex', border: '1px solid #1C2A3A', borderRadius: '8px', overflow: 'hidden' }}>
          {(['board', 'list', 'scorecard'] as const).map(v => (
            <button key={v} onClick={() => setView(v)} style={{ background: view === v ? '#1C2A3A' : 'transparent', color: view === v ? '#fff' : '#7A90A8', border: 'none', padding: '9px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize' }}>{v}</button>
          ))}
        </div>
        <button onClick={() => { setShowAdd(s => !s); setFormError('') }} style={{ background: '#00E5A0', color: '#000', fontWeight: 800, fontSize: '12px', border: 'none', borderRadius: '8px', padding: '10px 16px', cursor: 'pointer' }}>{showAdd ? 'Close' : '+ Add candidate'}</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
        {tiles.map(t => (
          <div key={t.label} style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', fontWeight: 600 }}>{t.label}</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: t.color, marginTop: '4px' }}>{t.value}</div>
          </div>
        ))}
      </div>

      {view !== 'scorecard' && attention.length > 0 && (
        <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', padding: '14px 16px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff' }}>Needs attention <span style={{ color: '#4A6070', fontWeight: 600 }}>({attention.length})</span></div>
            {attention.length > 8 && <button onClick={() => setShowAllAttn(v => !v)} style={{ background: 'transparent', border: 'none', color: '#00E5A0', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>{showAllAttn ? 'Show fewer' : 'Show all ' + attention.length}</button>}
          </div>
          {(showAllAttn ? attention : attention.slice(0, 8)).map(x => (
            <div key={x.c.id} onClick={() => setPicked(x.c.id)} style={{ display: 'flex', gap: '12px', alignItems: 'center', padding: '8px 0', borderTop: '1px solid #111C28', cursor: 'pointer', fontSize: '12px' }}>
              <Dot f={x.f} />
              <span style={{ width: '170px', fontWeight: 700, color: '#E2EAF4', flexShrink: 0 }}>{x.c.first_name} {x.c.last_name || ''}</span>
              <span style={{ width: '60px', color: x.c.owner ? '#B7C4D4' : '#4A6070', flexShrink: 0 }}>{x.c.owner || 'No owner'}</span>
              <span style={{ width: '130px', color: (STAGE[x.c.stage] || { color: '#7A90A8' }).color, flexShrink: 0 }}>{(STAGE[x.c.stage] || { label: x.c.stage }).label}</span>
              <span style={{ color: LEVEL_COLOR[x.f.level] }}>{x.f.reason}</span>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', padding: '18px', marginBottom: '18px' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#fff', marginBottom: '14px' }}>Add a candidate</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            {field('First name *', <input style={inputStyle} value={form.first_name} onChange={set('first_name')} />)}
            {field('Last name', <input style={inputStyle} value={form.last_name} onChange={set('last_name')} />)}
            {field('Email', <input style={inputStyle} value={form.email} onChange={set('email')} />)}
            {field('Phone', <input style={inputStyle} value={form.phone} onChange={set('phone')} placeholder="(555) 555-5555" />)}
            {field('State', <input style={inputStyle} value={form.state} onChange={set('state')} maxLength={2} placeholder="OH" />)}
            {field('Hire date', <input type="date" style={inputStyle} value={form.hire_date} onChange={set('hire_date')} />)}
            {field('Source', <select style={sel()} value={form.source} onChange={e => setForm(f => ({ ...f, source: e.target.value, source_name: e.target.value === 'Vendor' ? 'HMG Careers' : '' }))}>{SOURCES.map(s => <option key={s} value={s}>{s}</option>)}</select>)}
            {field(form.source === 'Vendor' ? 'Which vendor' : 'Who referred them', <input style={inputStyle} value={form.source_name} onChange={set('source_name')} />)}
            {field('Owner (manager)', <select style={sel()} value={form.owner} onChange={set('owner')}><option value="">Not assigned</option>{OWNERS.map(o => <option key={o} value={o}>{o}</option>)}</select>)}
          </div>
          <div style={{ marginTop: '12px' }}>{field('Notes', <textarea style={{ ...inputStyle, minHeight: '64px', resize: 'vertical', fontFamily: 'inherit' }} value={form.notes} onChange={set('notes')} />)}</div>
          {formError && <div style={{ background: '#1a0c0c', border: '1px solid #EF4444', color: '#FCA5A5', borderRadius: '8px', padding: '9px 12px', marginTop: '12px', fontSize: '13px' }}>{formError}</div>}
          <div style={{ marginTop: '14px', display: 'flex', gap: '10px' }}>
            <button onClick={submit} disabled={saving || !form.first_name.trim()} style={{ background: '#00E5A0', color: '#000', fontWeight: 800, fontSize: '12px', border: 'none', borderRadius: '8px', padding: '10px 18px', cursor: saving || !form.first_name.trim() ? 'not-allowed' : 'pointer', opacity: saving || !form.first_name.trim() ? 0.5 : 1 }}>{saving ? 'Saving…' : 'Save candidate'}</button>
            <button onClick={() => { setShowAdd(false); setForm(emptyForm()); setFormError('') }} style={{ background: 'transparent', color: '#7A90A8', border: '1px solid #1C2A3A', borderRadius: '8px', padding: '10px 16px', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {view !== 'scorecard' && <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <input style={{ ...inputStyle, width: '260px' }} placeholder="Search name, email, phone, state" value={search} onChange={e => setSearch(e.target.value)} />
        {view === 'list' && <select style={sel({ width: 'auto' })} value={stageFilter} onChange={e => setStageFilter(e.target.value)}>
          <option value="active">Everyone except dropped</option>
          <option value="all">Everyone, including dropped</option>
          {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>}
        <select style={sel({ width: 'auto' })} value={ownerFilter} onChange={e => setOwnerFilter(e.target.value)}>
          <option value="">All owners</option>
          {OWNERS.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
        <select style={sel({ width: 'auto' })} value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
          <option value="">All sources</option>
          {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <div style={{ alignSelf: 'center', fontSize: '12px', color: '#4A6070' }}>{view === 'board' ? base.length : shown.length} shown</div>
      </div>}

      {error && <div style={{ background: '#1a0c0c', border: '1px solid #EF4444', color: '#FCA5A5', borderRadius: '8px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px' }}>{error}</div>}

      {loading ? <div style={{ color: '#4A6070', fontSize: '13px' }}>Loading…</div> : view === 'scorecard' ? <Scorecard list={list} /> : view === 'list' ? (
        <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr>
              <th style={th}></th><th style={th}>Name</th><th style={th}>Stage</th><th style={th}>Days in stage</th><th style={th}>Owner</th><th style={th}>Source</th>
              <th style={th}>Hired</th><th style={th}>State</th><th style={th}>Phone</th><th style={th}>Email</th>
            </tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={10} style={{ padding: '22px', textAlign: 'center', color: '#4A6070', fontSize: '13px' }}>No one matches.</td></tr>}
              {shown.map(c => {
                const st = STAGE[c.stage] || { label: c.stage, color: '#7A90A8' }
                const fl = flagOf(c)
                return (
                  <tr key={c.id} onClick={() => setPicked(c.id)} style={{ borderTop: '1px solid #111C28', cursor: 'pointer' }}>
                    <td style={{ padding: '10px 0 10px 12px' }}><Dot f={fl} /></td>
                    <td style={{ padding: '10px 12px', fontSize: '13px', fontWeight: 600, color: '#E2EAF4', whiteSpace: 'nowrap' }}>{c.first_name} {c.last_name || ''}{c.left_agency ? <span style={{ color: '#EF4444', fontSize: '10px', marginLeft: '6px' }}>LEFT</span> : null}</td>
                    <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}><span style={{ fontSize: '11px', fontWeight: 700, color: st.color, border: '1px solid ' + st.color + '55', background: st.color + '14', borderRadius: '999px', padding: '3px 10px' }}>{st.label}</span></td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8' }}>{c.stage === 'dropped' || c.stage === 'needs_review' ? '—' : daysSince(c.stage_entered_at) + 'd'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: c.owner ? '#E2EAF4' : '#4A6070' }}>{c.owner || '—'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8', whiteSpace: 'nowrap' }}>{c.source}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8', whiteSpace: 'nowrap' }}>{fmtDate(c.hire_date)}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8' }}>{c.state || '—'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8', whiteSpace: 'nowrap' }}>{fmtPhone(c.phone) || '—'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8' }}>{c.email || '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '14px', alignItems: 'flex-start' }}>
          {STAGES.map(s => {
            const col = base.filter(c => c.stage === s.key)
            return (
              <div key={s.key} style={{ minWidth: '230px', width: '230px', background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', flexShrink: 0 }}>
                <div style={{ padding: '10px 12px', borderBottom: '1px solid #111C28', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: s.color, letterSpacing: '0.04em' }}>{s.label}</span>
                  <span style={{ fontSize: '11px', color: '#4A6070', fontWeight: 700 }}>{col.length}</span>
                </div>
                <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '68vh', overflowY: 'auto', minHeight: '40px' }}>
                  {col.map(c => (
                    <div key={c.id} onClick={() => setPicked(c.id)} style={{ background: '#080B10', border: '1px solid #1C2A3A', borderRadius: '8px', padding: '9px 10px', cursor: 'pointer' }}>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#E2EAF4', display: 'flex', alignItems: 'center', gap: '7px' }}><Dot f={flagOf(c)} />{c.first_name} {c.last_name || ''}</div>
                      <div style={{ fontSize: '11px', color: '#7A90A8', marginTop: '3px' }}>
                        {c.owner || 'No owner'}{c.state ? ' · ' + c.state : ''}{c.stage !== 'dropped' && c.stage !== 'needs_review' ? ' · ' + daysSince(c.stage_entered_at) + 'd' : ''}
                      </div>
                      {c.left_agency && <div style={{ fontSize: '10px', color: '#EF4444', fontWeight: 700, marginTop: '3px' }}>LEFT THE AGENCY</div>}
                      {(flagOf(c).level === 'red' || flagOf(c).level === 'yellow') && <div style={{ fontSize: '10px', color: LEVEL_COLOR[flagOf(c).level], marginTop: '4px', lineHeight: 1.4 }}>{flagOf(c).reason}</div>}
                      {c.next_action && <div style={{ fontSize: '11px', color: '#F59E0B', marginTop: '4px' }}>{c.next_action}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {selected && <Panel key={selected.id + selected.updated_at} c={selected} flag={flagOf(selected)} onClose={() => setPicked(null)} onSaved={load} />}
    </div>
  )
}

const ROSTER_STAGES = ['training', 'release_passed', 'presenting', 'first_sale']
interface AgentRow { id: string; full_name: string; is_active: boolean }

const PIPELINE = STAGES.filter(s => s.key !== 'needs_review' && s.key !== 'dropped')

function Panel({ c, flag, onClose, onSaved }: { c: Candidate; flag: Flag; onClose: () => void; onSaved: () => Promise<void> }) {
  const [f, setF] = useState({
    first_name: c.first_name || '', last_name: c.last_name || '', email: c.email || '', phone: fmtPhone(c.phone), state: c.state || '',
    hire_date: c.hire_date || '', source: c.source || 'Vendor', source_name: c.source_name || '', owner: c.owner || '',
    billing_status: c.billing_status || 'billable', replacement_requested: !!c.replacement_requested,
    vendor_notified_at: c.vendor_notified_at ? c.vendor_notified_at.slice(0, 10) : '',
    exam_date: c.exam_date || '', exam_attempts: String(c.exam_attempts || 0), exam_result: c.exam_result || '',
    first_attempt_at: c.first_attempt_at ? c.first_attempt_at.slice(0, 10) : '', responded_at: c.responded_at ? c.responded_at.slice(0, 10) : '',
    next_action: c.next_action || '', next_action_due: c.next_action_due || '', notes: c.notes || '', left_agency: !!c.left_agency,
  })
  const [stage, setStage] = useState(c.stage)
  const [stageDate, setStageDate] = useState(todayET())
  const [reason, setReason] = useState(c.dropped_reason || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [agents, setAgents] = useState<AgentRow[]>([])
  const [pickAgent, setPickAgent] = useState('')
  const [needsForce, setNeedsForce] = useState(false)
  const onRoster = ROSTER_STAGES.indexOf(c.stage) >= 0

  useEffect(() => {
    if (!onRoster) return
    let alive = true
    fetch('/api/agents?all=true', { cache: 'no-store' }).then(r => r.json()).then(j => {
      if (!alive || !j.data) return
      const list: AgentRow[] = j.data
      setAgents(list)
      // suggest a match by first name (or nickname in parentheses) and last initial
      const fn = (c.first_name || '').toLowerCase()
      const nick = (fn.match(/\(([^)]+)\)/) || [])[1]
      const ci = (c.last_name || '').charAt(0).toLowerCase()
      const hits = list.filter(a => {
        const parts = a.full_name.trim().split(/\s+/)
        const af = parts[0].toLowerCase()
        const al = parts.length > 1 ? parts[parts.length - 1].replace('.', '').charAt(0).toLowerCase() : ''
        const firstOk = fn.indexOf(af) === 0 || (!!nick && nick.toLowerCase() === af)
        return firstOk && (!al || !ci || al === ci)
      })
      if (hits.length === 1) setPickAgent(hits[0].id)
    }).catch(() => {})
    return () => { alive = false }
  }, [c.id, c.first_name, c.last_name, onRoster])

  const handoff = async (payload: any) => {
    setBusy(true); setErr(''); setNeedsForce(false)
    try {
      const res = await fetch('/api/candidates/handoff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, ...payload }) })
      const json = await res.json()
      if (!res.ok || json.error) { if (json.needsForce) setNeedsForce(true); throw new Error(json.error || 'Could not save') }
      await onSaved(); onClose()
    } catch (e: any) { setErr(e.message || 'Could not save') }
    setBusy(false)
  }

  const call = async (payload: any) => {
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/candidates', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, ...payload }) })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error || 'Could not save')
      await onSaved(); onClose()
    } catch (e: any) { setErr(e.message || 'Could not save') }
    setBusy(false)
  }

  const idx = PIPELINE.findIndex(s => s.key === c.stage)
  const next = idx >= 0 && idx < PIPELINE.length - 1 ? PIPELINE[idx + 1] : null
  const st = STAGE[c.stage] || { label: c.stage, color: '#7A90A8' }
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF(x => ({ ...x, [k]: e.target.value }))
  const fld = (label: string, node: React.ReactNode) => <div><label style={labelStyle}>{label}</label>{node}</div>
  const selS: React.CSSProperties = { ...inputStyle, padding: '8px 10px', cursor: 'pointer' }
  const btn = (bg: string, color: string, disabled: boolean): React.CSSProperties => ({ background: bg, color, fontWeight: 800, fontSize: '12px', border: bg === 'transparent' ? '1px solid #1C2A3A' : 'none', borderRadius: '8px', padding: '10px 16px', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1 })

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', justifyContent: 'flex-end', background: 'rgba(0,0,0,0.55)' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ width: '460px', maxWidth: '100%', height: '100%', overflowY: 'auto', background: '#0C1018', borderLeft: '1px solid #1C2A3A', padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#fff' }}>{c.first_name} {c.last_name || ''}</div>
            <span style={{ display: 'inline-block', marginTop: '6px', fontSize: '11px', fontWeight: 700, color: st.color, border: '1px solid ' + st.color + '55', background: st.color + '14', borderRadius: '999px', padding: '3px 10px' }}>{st.label}</span>
            {c.stage !== 'dropped' && c.stage !== 'needs_review' && <span style={{ marginLeft: '8px', fontSize: '12px', color: '#7A90A8' }}>{daysSince(c.stage_entered_at)} days in this stage</span>}
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#7A90A8', fontSize: '22px', cursor: 'pointer' }}>×</button>
        </div>

        {flag.level !== 'none' && flag.reason && (
          <div style={{ marginTop: '12px', display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', color: LEVEL_COLOR[flag.level], fontWeight: 600 }}><Dot f={flag} />{flag.reason}</div>
        )}
        {c.stage === 'new_hire' && (
          <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button style={btn('transparent', '#B7C4D4', busy)} disabled={busy} onClick={() => call({ first_attempt_at: todayET() })}>Attempted contact today</button>
            <button style={btn('transparent', '#B7C4D4', busy)} disabled={busy} onClick={() => call({ responded_at: todayET() })}>They responded today</button>
            <button style={btn('transparent', '#B7C4D4', busy)} disabled={busy} onClick={() => call({ vendor_notified_at: todayET() })}>Vendor notified today</button>
          </div>
        )}
        {onRoster && (
          <div style={{ marginTop: '14px', padding: '14px', border: '1px solid #1C2A3A', borderRadius: '10px', background: '#080B10' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>Agent roster</div>
            {c.agent_id ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#B7C4D4' }}>
                <span>Linked to <b style={{ color: '#00E5A0' }}>{(agents.filter(a => a.id === c.agent_id)[0] || { full_name: 'an agent on the roster' }).full_name}</b></span>
                <button disabled={busy} onClick={() => handoff({ unlink: true })} style={{ background: 'transparent', border: 'none', color: '#7A90A8', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline' }}>Unlink</button>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: '12px', color: '#B7C4D4', marginBottom: '10px', lineHeight: 1.5 }}>Not on the roster yet. Link them to their agent record so their daily reports and sales count.</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select style={{ ...selS, flex: 1 }} value={pickAgent} onChange={e => setPickAgent(e.target.value)}>
                    <option value="">Pick an existing agent…</option>
                    {agents.map(a => <option key={a.id} value={a.id}>{a.full_name}{a.is_active ? '' : ' (inactive)'}</option>)}
                  </select>
                  <button style={btn('#00E5A0', '#000', busy || !pickAgent)} disabled={busy || !pickAgent} onClick={() => handoff({ agent_id: pickAgent })}>Link</button>
                </div>
                <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button style={btn('transparent', '#B7C4D4', busy)} disabled={busy} onClick={() => handoff({ create: true })}>Add to roster as a new agent</button>
                  {needsForce && <button style={btn('transparent', '#F59E0B', busy)} disabled={busy} onClick={() => handoff({ create: true, force: true })}>Add anyway</button>}
                </div>
              </div>
            )}
          </div>
        )}
        {(c.dropped_reason || c.vendor_note) && (
          <div style={{ marginTop: '14px', fontSize: '12px', color: '#B7C4D4', lineHeight: 1.6 }}>
            {c.dropped_reason && <div><b style={{ color: '#EF4444' }}>Dropped:</b> {c.dropped_reason}</div>}
            {c.vendor_note && <div><b style={{ color: '#7A90A8' }}>Vendor note:</b> {c.vendor_note}</div>}
          </div>
        )}

        <div style={{ marginTop: '18px', padding: '14px', border: '1px solid #1C2A3A', borderRadius: '10px', background: '#080B10' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#fff', marginBottom: '10px' }}>Move to a stage</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {fld('Stage', <select style={selS} value={stage} onChange={e => setStage(e.target.value)}>{STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>)}
            {fld('Date it happened', <input type="date" style={inputStyle} value={stageDate} onChange={e => setStageDate(e.target.value)} />)}
          </div>
          {stage === 'dropped' && <div style={{ marginTop: '10px' }}>{fld('Reason (required)', <input style={inputStyle} value={reason} onChange={e => setReason(e.target.value)} placeholder="No response, failed exam, quit…" />)}</div>}
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
            {next && stage === c.stage && <button style={btn('transparent', '#00E5A0', busy)} disabled={busy} onClick={() => setStage(next.key)}>Next: {next.label} →</button>}
            <button style={btn('#00E5A0', '#000', busy || stage === c.stage || (stage === 'dropped' && !reason.trim()))} disabled={busy || stage === c.stage || (stage === 'dropped' && !reason.trim())} onClick={() => call({ stage, stage_date: stageDate, dropped_reason: reason })}>{busy ? 'Saving…' : 'Move'}</button>
          </div>
        </div>

        <div style={{ marginTop: '18px', fontSize: '12px', fontWeight: 800, color: '#fff' }}>Details</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
          {fld('First name', <input style={inputStyle} value={f.first_name} onChange={set('first_name')} />)}
          {fld('Last name', <input style={inputStyle} value={f.last_name} onChange={set('last_name')} />)}
          {fld('Email', <input style={inputStyle} value={f.email} onChange={set('email')} />)}
          {fld('Phone', <input style={inputStyle} value={f.phone} onChange={set('phone')} />)}
          {fld('State', <input style={inputStyle} value={f.state} onChange={set('state')} maxLength={2} />)}
          {fld('Hire date', <input type="date" style={inputStyle} value={f.hire_date} onChange={set('hire_date')} />)}
          {fld('Owner (manager)', <select style={selS} value={f.owner} onChange={set('owner')}><option value="">Not assigned</option>{OWNERS.map(o => <option key={o} value={o}>{o}</option>)}</select>)}
          {fld('Source', <select style={selS} value={f.source} onChange={set('source')}>{SOURCES.map(s => <option key={s} value={s}>{s}</option>)}</select>)}
          {fld('Vendor / referrer', <input style={inputStyle} value={f.source_name} onChange={set('source_name')} />)}
          {fld('Billing', <select style={selS} value={f.billing_status} onChange={set('billing_status')}><option value="billable">Billable</option><option value="not_billable">Not billed</option><option value="credit">Credit</option><option value="refund">Refund</option></select>)}
          {fld('First contact attempt', <input type="date" style={inputStyle} value={f.first_attempt_at} onChange={set('first_attempt_at')} />)}
          {fld('They responded on', <input type="date" style={inputStyle} value={f.responded_at} onChange={set('responded_at')} />)}
          {fld('Vendor notified on', <input type="date" style={inputStyle} value={f.vendor_notified_at} onChange={set('vendor_notified_at')} />)}
          {fld('Exam date', <input type="date" style={inputStyle} value={f.exam_date} onChange={set('exam_date')} />)}
          {fld('Exam attempts', <input type="number" min={0} style={inputStyle} value={f.exam_attempts} onChange={set('exam_attempts')} />)}
          {fld('Exam result', <select style={selS} value={f.exam_result} onChange={set('exam_result')}><option value="">—</option><option value="passed">Passed</option><option value="failed">Failed</option></select>)}
          {fld('Next step', <input style={inputStyle} value={f.next_action} onChange={set('next_action')} />)}
          {fld('Next step due', <input type="date" style={inputStyle} value={f.next_action_due} onChange={set('next_action_due')} />)}
        </div>
        <div style={{ marginTop: '10px' }}>{fld('Notes', <textarea style={{ ...inputStyle, minHeight: '90px', resize: 'vertical', fontFamily: 'inherit' }} value={f.notes} onChange={set('notes')} />)}</div>
        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', fontSize: '12px', color: '#B7C4D4', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.replacement_requested} onChange={e => setF(x => ({ ...x, replacement_requested: e.target.checked }))} /> Replacement requested from vendor
        </label>
        {(c.stage === 'first_sale' || c.left_agency) && (
          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', fontSize: '12px', color: '#B7C4D4', cursor: 'pointer' }}>
            <input type="checkbox" checked={f.left_agency} onChange={e => setF(x => ({ ...x, left_agency: e.target.checked }))} /> No longer with the agency
          </label>
        )}

        {err && <div style={{ background: '#1a0c0c', border: '1px solid #EF4444', color: '#FCA5A5', borderRadius: '8px', padding: '9px 12px', marginTop: '14px', fontSize: '13px' }}>{err}</div>}
        <div style={{ display: 'flex', gap: '10px', marginTop: '16px', paddingBottom: '20px' }}>
          <button style={btn('#00E5A0', '#000', busy || !f.first_name.trim())} disabled={busy || !f.first_name.trim()} onClick={() => call({ ...f, exam_attempts: Number(f.exam_attempts) || 0 })}>{busy ? 'Saving…' : 'Save details'}</button>
          <button style={btn('transparent', '#7A90A8', false)} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

const RATE = 165 // dollars per vendor hire
const money = (n: number) => '$' + n.toLocaleString('en-US')
const pct = (a: number, b: number) => (b > 0 ? Math.round((a * 100) / b) + '%' : '—')
const RANK: { [k: string]: number } = {}
PIPELINE.forEach((s, i) => { RANK[s.key] = i })
const reached = (c: Candidate, stageKey: string, col: string) => {
  const r = RANK[c.stage]
  return (r !== undefined && r >= RANK[stageKey]) || !!(c as any)[col]
}
const FUNNEL: { label: string; key: string; col: string }[] = [
  { label: 'Welcome call done', key: 'welcome_call', col: 'welcome_call_at' },
  { label: 'Registered', key: 'registered', col: 'registered_at' },
  { label: 'Course complete', key: 'course_complete', col: 'course_completed_at' },
  { label: 'Exam stage', key: 'exam_scheduled', col: 'exam_scheduled_at' },
  { label: 'Licensed', key: 'licensed', col: 'licensed_at' },
  { label: 'First sale', key: 'first_sale', col: 'first_sale_at' },
]

function Scorecard({ list }: { list: Candidate[] }) {
  const vendorRows = list.filter(c => c.source === 'Vendor')
  const names: string[] = []
  vendorRows.forEach(c => { const n = c.source_name || 'Vendor'; if (names.indexOf(n) < 0) names.push(n) })
  if (names.length === 0) return <div style={{ color: '#4A6070', fontSize: '13px' }}>No vendor hires yet.</div>

  const card: React.CSSProperties = { background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', padding: '16px', marginBottom: '18px' }
  const cell: React.CSSProperties = { padding: '9px 12px', fontSize: '12px', color: '#B7C4D4', whiteSpace: 'nowrap' }

  return (
    <div>
      {names.map(name => {
        const rows = vendorRows.filter(c => (c.source_name || 'Vendor') === name)
        const billable = rows.filter(c => c.billing_status === 'billable')
        const owed = billable.length * RATE
        const licensed = rows.filter(c => reached(c, 'licensed', 'licensed_at')).length
        const sold = rows.filter(c => reached(c, 'first_sale', 'first_sale_at')).length
        const stillActive = rows.filter(c => reached(c, 'first_sale', 'first_sale_at') && !c.left_agency).length
        const review = rows.filter(c => c.stage === 'needs_review').length
        const decided = rows.length - review
        const dropped = rows.filter(c => c.stage === 'dropped').length
        const notBilled = rows.length - billable.length

        const tiles = [
          { label: 'Hires sent', value: String(rows.length), sub: review + ' still need review' },
          { label: 'Licensed', value: String(licensed), sub: pct(licensed, decided) + ' of the ' + decided + ' sorted hires' },
          { label: 'Made a sale', value: String(sold), sub: stillActive + ' still with the agency' },
          { label: 'Total billed', value: money(owed), sub: billable.length + ' billable at ' + money(RATE) },
          { label: 'Cost per licensed agent', value: licensed ? money(Math.round(owed / licensed)) : '—', sub: 'billed total ÷ licensed' },
          { label: 'Cost per agent who sold', value: sold ? money(Math.round(owed / sold)) : '—', sub: 'billed total ÷ made a sale' },
        ]

        const batchMap: { [k: string]: Candidate[] } = {}
        rows.forEach(c => { const k = c.vendor_batch_date || 'open'; if (!batchMap[k]) batchMap[k] = []; batchMap[k].push(c) })
        const keys = Object.keys(batchMap).sort((a, b) => (a === 'open' ? -1 : b === 'open' ? 1 : a < b ? 1 : -1))

        return (
          <div key={name}>
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff', marginBottom: '12px' }}>{name}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
              {tiles.map(t => (
                <div key={t.label} style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', fontWeight: 600 }}>{t.label}</div>
                  <div style={{ fontSize: '26px', fontWeight: 800, color: '#00E5A0', marginTop: '4px' }}>{t.value}</div>
                  <div style={{ fontSize: '11px', color: '#7A90A8', marginTop: '2px' }}>{t.sub}</div>
                </div>
              ))}
            </div>

            <div style={card}>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff', marginBottom: '4px' }}>Where the hires end up</div>
              <div style={{ fontSize: '11px', color: '#4A6070', marginBottom: '12px' }}>Counts people who reached each step, including ones who later dropped. Older hires only show steps that were recorded.</div>
              {[{ label: 'Hired', n: rows.length }].concat(FUNNEL.map(f => ({ label: f.label, n: rows.filter(c => reached(c, f.key, f.col)).length }))).map(r => (
                <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '7px' }}>
                  <div style={{ width: '150px', fontSize: '12px', color: '#B7C4D4' }}>{r.label}</div>
                  <div style={{ flex: 1, background: '#080B10', borderRadius: '4px', height: '14px', overflow: 'hidden' }}>
                    <div style={{ width: (rows.length ? Math.max(2, (r.n * 100) / rows.length) : 0) + '%', height: '100%', background: '#00E5A0', opacity: 0.85 }} />
                  </div>
                  <div style={{ width: '90px', fontSize: '12px', color: '#E2EAF4', fontWeight: 700, textAlign: 'right' }}>{r.n} <span style={{ color: '#4A6070', fontWeight: 600 }}>({pct(r.n, rows.length)})</span></div>
                </div>
              ))}
              <div style={{ fontSize: '12px', color: '#7A90A8', marginTop: '10px' }}>Dropped: {dropped} · Not billed, credit or refund: {notBilled}</div>
            </div>

            <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff', padding: '14px 16px 8px' }}>Bills by batch</div>
              <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                <thead><tr><th style={th}>Batch date</th><th style={th}>Hires</th><th style={th}>Billable</th><th style={th}>Amount owed</th><th style={th}>Not billed / credit</th><th style={th}>Replacement requested</th><th style={th}>Licensed</th></tr></thead>
                <tbody>
                  {keys.map(k => {
                    const g = batchMap[k]
                    const b = g.filter(c => c.billing_status === 'billable').length
                    return (
                      <tr key={k} style={{ borderTop: '1px solid #111C28' }}>
                        <td style={{ ...cell, fontWeight: 700, color: k === 'open' ? '#F59E0B' : '#E2EAF4' }}>{k === 'open' ? 'Not yet batched (next bill)' : fmtDate(k)}</td>
                        <td style={cell}>{g.length}</td>
                        <td style={cell}>{b}</td>
                        <td style={{ ...cell, color: '#00E5A0', fontWeight: 700 }}>{money(b * RATE)}</td>
                        <td style={cell}>{g.length - b}</td>
                        <td style={cell}>{g.filter(c => c.replacement_requested).length}</td>
                        <td style={cell}>{g.filter(c => reached(c, 'licensed', 'licensed_at')).length}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </div>
  )
}
