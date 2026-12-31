'use client'

import { useCallback, useEffect, useState } from 'react'
import { todayET } from '@/lib/dates'

interface Candidate {
  id: string; first_name: string; last_name: string | null; email: string | null; phone: string | null; state: string | null
  source: string; source_name: string | null; owner: string | null; hire_date: string
  stage: string; stage_entered_at: string; dropped_reason: string | null
  next_action: string | null; notes: string | null; vendor_note: string | null; billing_status: string; replacement_requested: boolean
  licensing_status: string | null; exam_attempts: number; exam_result: string | null
}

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
  const [open, setOpen] = useState<string | null>(null)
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
  const shown = list.filter(c => {
    if (stageFilter === 'active' ? (c.stage === 'dropped') : stageFilter !== 'all' && c.stage !== stageFilter) return false
    if (ownerFilter && (c.owner || '') !== ownerFilter) return false
    if (sourceFilter && c.source !== sourceFilter) return false
    if (q) {
      const hay = ((c.first_name || '') + ' ' + (c.last_name || '') + ' ' + (c.email || '') + ' ' + (c.phone || '').replace(/\D/g, '') + ' ' + (c.state || '')).toLowerCase()
      if (hay.indexOf(q) < 0 && hay.indexOf(q.replace(/\D/g, '')) < 0) return false
    }
    return true
  })

  const count = (fn: (c: Candidate) => boolean) => list.filter(fn).length
  const tiles = [
    { label: 'In the pipeline', value: count(c => c.stage !== 'dropped' && c.stage !== 'needs_review' && c.stage !== 'first_sale'), color: '#00E5A0' },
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
        <button onClick={() => { setShowAdd(s => !s); setFormError('') }} style={{ background: '#00E5A0', color: '#000', fontWeight: 800, fontSize: '12px', border: 'none', borderRadius: '8px', padding: '10px 16px', cursor: 'pointer' }}>{showAdd ? 'Close' : '+ Add candidate'}</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
        {tiles.map(t => (
          <div key={t.label} style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '10px', letterSpacing: '0.08em', color: '#4A6070', textTransform: 'uppercase', fontWeight: 600 }}>{t.label}</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: t.color, marginTop: '4px' }}>{t.value}</div>
          </div>
        ))}
      </div>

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

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <input style={{ ...inputStyle, width: '260px' }} placeholder="Search name, email, phone, state" value={search} onChange={e => setSearch(e.target.value)} />
        <select style={sel({ width: 'auto' })} value={stageFilter} onChange={e => setStageFilter(e.target.value)}>
          <option value="active">Everyone except dropped</option>
          <option value="all">Everyone, including dropped</option>
          {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <select style={sel({ width: 'auto' })} value={ownerFilter} onChange={e => setOwnerFilter(e.target.value)}>
          <option value="">All owners</option>
          {OWNERS.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
        <select style={sel({ width: 'auto' })} value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
          <option value="">All sources</option>
          {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <div style={{ alignSelf: 'center', fontSize: '12px', color: '#4A6070' }}>{shown.length} shown</div>
      </div>

      {error && <div style={{ background: '#1a0c0c', border: '1px solid #EF4444', color: '#FCA5A5', borderRadius: '8px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px' }}>{error}</div>}

      {loading ? <div style={{ color: '#4A6070', fontSize: '13px' }}>Loading…</div> : (
        <div style={{ background: '#0C1018', border: '1px solid #1C2A3A', borderRadius: '12px', overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr>
              <th style={th}>Name</th><th style={th}>Stage</th><th style={th}>Days in stage</th><th style={th}>Owner</th><th style={th}>Source</th>
              <th style={th}>Hired</th><th style={th}>State</th><th style={th}>Phone</th><th style={th}>Email</th>
            </tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={9} style={{ padding: '22px', textAlign: 'center', color: '#4A6070', fontSize: '13px' }}>No one matches.</td></tr>}
              {shown.map(c => {
                const st = STAGE[c.stage] || { label: c.stage, color: '#7A90A8' }
                const isOpen = open === c.id
                return [
                  <tr key={c.id} onClick={() => setOpen(isOpen ? null : c.id)} style={{ borderTop: '1px solid #111C28', cursor: 'pointer', background: isOpen ? 'rgba(0,229,160,0.04)' : 'transparent' }}>
                    <td style={{ padding: '10px 12px', fontSize: '13px', fontWeight: 600, color: '#E2EAF4', whiteSpace: 'nowrap' }}>{c.first_name} {c.last_name || ''}</td>
                    <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}><span style={{ fontSize: '11px', fontWeight: 700, color: st.color, border: '1px solid ' + st.color + '55', background: st.color + '14', borderRadius: '999px', padding: '3px 10px' }}>{st.label}</span></td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8' }}>{c.stage === 'dropped' || c.stage === 'needs_review' ? '—' : daysSince(c.stage_entered_at) + 'd'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: c.owner ? '#E2EAF4' : '#4A6070' }}>{c.owner || '—'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8', whiteSpace: 'nowrap' }}>{c.source}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8', whiteSpace: 'nowrap' }}>{fmtDate(c.hire_date)}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8' }}>{c.state || '—'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8', whiteSpace: 'nowrap' }}>{fmtPhone(c.phone) || '—'}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#7A90A8' }}>{c.email || '—'}</td>
                  </tr>,
                  isOpen ? (
                    <tr key={c.id + '-d'} style={{ background: 'rgba(0,229,160,0.04)' }}>
                      <td colSpan={9} style={{ padding: '4px 12px 16px 12px', fontSize: '12px', color: '#B7C4D4', lineHeight: 1.6 }}>
                        {c.dropped_reason && <div><b style={{ color: '#EF4444' }}>Dropped:</b> {c.dropped_reason}</div>}
                        {c.next_action && <div><b style={{ color: '#F59E0B' }}>To do:</b> {c.next_action}</div>}
                        {c.notes && <div><b style={{ color: '#7A90A8' }}>Notes:</b> {c.notes}</div>}
                        {c.vendor_note && <div><b style={{ color: '#7A90A8' }}>Vendor note:</b> {c.vendor_note}</div>}
                        <div style={{ color: '#7A90A8' }}>
                          Billing: {c.billing_status.replace('_', ' ')}{c.replacement_requested ? ' · replacement requested' : ''}
                          {c.source_name ? ' · ' + c.source_name : ''}
                          {c.licensing_status ? ' · ' + c.licensing_status : ''}
                          {c.exam_attempts ? ' · exam attempts: ' + c.exam_attempts + (c.exam_result ? ' (' + c.exam_result + ')' : '') : ''}
                        </div>
                      </td>
                    </tr>
                  ) : null,
                ]
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
