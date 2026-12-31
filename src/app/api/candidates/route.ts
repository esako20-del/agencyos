import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isValidYMD, todayET } from '@/lib/dates'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

const SOURCES = ['Vendor', 'Personal recruit', 'Other']
const OWNERS = ['Enri', 'Bruno', 'Luis']
const STAGE_KEYS = ['new_hire', 'welcome_call', 'registered', 'course', 'course_complete', 'exam_scheduled', 'licensed', 'onboarding', 'expectations', 'training', 'release_passed', 'presenting', 'first_sale', 'needs_review', 'dropped']
const BILLING = ['billable', 'credit', 'refund', 'not_billable']
// the first time someone reaches a stage, stamp its milestone date
const STAGE_DATE_COL: { [k: string]: string } = {
  welcome_call: 'welcome_call_at', registered: 'registered_at', course: 'registered_at', course_complete: 'course_completed_at',
  exam_scheduled: 'exam_scheduled_at', licensed: 'licensed_at', expectations: 'expectations_meeting_at', training: 'training_started_at',
  release_passed: 'release_passed_at', presenting: 'first_presentation_at', first_sale: 'first_sale_at',
}

function cleanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return '+1' + digits
  if (digits.length === 11 && digits[0] === '1') return '+' + digits
  return raw.trim()
}

// GET /api/candidates  -> every candidate (active, dropped and needs-review), newest hire first
export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('candidates')
    .select('*')
    .order('hire_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  return NextResponse.json({ data: data || [] }, { headers: NO_STORE })
}

// POST /api/candidates  { first_name, last_name?, email?, phone?, state?, source?, source_name?, owner?, hire_date?, notes? }
export async function POST(req: NextRequest) {
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers: NO_STORE }) }
  const str = (v: any) => (typeof v === 'string' ? v.trim() : '')

  const first_name = str(b.first_name)
  if (!first_name) return NextResponse.json({ error: 'First name is required' }, { status: 400, headers: NO_STORE })
  const last_name = str(b.last_name)
  const email = str(b.email).toLowerCase()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'That email does not look right' }, { status: 400, headers: NO_STORE })
  const phoneRaw = str(b.phone)
  const phone = phoneRaw ? cleanPhone(phoneRaw) : ''
  const state = str(b.state).toUpperCase()
  if (state && !/^[A-Z]{2}$/.test(state)) return NextResponse.json({ error: 'State should be a 2-letter code, like OH' }, { status: 400, headers: NO_STORE })
  const source = str(b.source) || 'Vendor'
  if (SOURCES.indexOf(source) < 0) return NextResponse.json({ error: 'Pick a source' }, { status: 400, headers: NO_STORE })
  const owner = str(b.owner)
  if (owner && OWNERS.indexOf(owner) < 0) return NextResponse.json({ error: 'Pick an owner from the list' }, { status: 400, headers: NO_STORE })
  const hire_date = str(b.hire_date) || todayET()
  if (!isValidYMD(hire_date)) return NextResponse.json({ error: 'Hire date is not a valid date' }, { status: 400, headers: NO_STORE })

  // Do not add the same person twice
  if (email) {
    const { data: dup } = await supabaseAdmin.from('candidates').select('first_name, last_name').eq('email', email).limit(1)
    if (dup && dup.length) return NextResponse.json({ error: 'Already in the list: ' + dup[0].first_name + ' ' + (dup[0].last_name || '') + ' (same email)' }, { status: 409, headers: NO_STORE })
  }
  if (phone) {
    const { data: dup } = await supabaseAdmin.from('candidates').select('first_name, last_name').eq('phone', phone).limit(1)
    if (dup && dup.length) return NextResponse.json({ error: 'Already in the list: ' + dup[0].first_name + ' ' + (dup[0].last_name || '') + ' (same phone)' }, { status: 409, headers: NO_STORE })
  }

  const row = {
    first_name, last_name: last_name || null, email: email || null, phone: phone || null, state: state || null,
    source, source_name: str(b.source_name) || null, owner: owner || null, hire_date,
    stage: 'new_hire', stage_entered_at: new Date().toISOString(), notes: str(b.notes) || null,
  }
  const { data, error } = await supabaseAdmin.from('candidates').insert(row).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  await supabaseAdmin.from('candidate_stage_history').insert({ candidate_id: data.id, from_stage: null, to_stage: 'new_hire', changed_by: 'manual' })
  return NextResponse.json({ data }, { headers: NO_STORE })
}

const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status, headers: NO_STORE })

// PATCH /api/candidates  { id, ...fields to change, stage?, stage_date?, dropped_reason? }
export async function PATCH(req: NextRequest) {
  let b: any
  try { b = await req.json() } catch { return bad('Invalid JSON') }
  const str = (v: any) => (typeof v === 'string' ? v.trim() : '')
  const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k)
  const id = str(b.id)
  if (!id) return bad('Missing id')

  const { data: cur, error: e0 } = await supabaseAdmin.from('candidates').select('*').eq('id', id).single()
  if (e0 || !cur) return bad('Candidate not found', 404)

  const upd: any = {}
  const nowIso = new Date().toISOString()

  if (has('first_name')) { const v = str(b.first_name); if (!v) return bad('First name is required'); upd.first_name = v }
  if (has('last_name')) upd.last_name = str(b.last_name) || null
  if (has('email')) {
    const v = str(b.email).toLowerCase()
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return bad('That email does not look right')
    upd.email = v || null
  }
  if (has('phone')) { const v = str(b.phone); upd.phone = v ? cleanPhone(v) : null }
  if (has('state')) {
    const v = str(b.state).toUpperCase()
    if (v && !/^[A-Z]{2}$/.test(v)) return bad('State should be a 2-letter code, like OH')
    upd.state = v || null
  }
  if (has('source')) { const v = str(b.source); if (SOURCES.indexOf(v) < 0) return bad('Pick a source'); upd.source = v }
  if (has('source_name')) upd.source_name = str(b.source_name) || null
  if (has('owner')) {
    const v = str(b.owner)
    if (v && OWNERS.indexOf(v) < 0) return bad('Pick an owner from the list')
    upd.owner = v || null
  }
  if (has('hire_date')) { const v = str(b.hire_date); if (!isValidYMD(v)) return bad('Hire date is not a valid date'); upd.hire_date = v }
  if (has('notes')) upd.notes = str(b.notes) || null
  if (has('next_action')) upd.next_action = str(b.next_action) || null
  if (has('next_action_due')) {
    const v = str(b.next_action_due)
    if (v && !isValidYMD(v)) return bad('To-do date is not valid')
    upd.next_action_due = v || null
  }
  if (has('exam_date')) {
    const v = str(b.exam_date)
    if (v && !isValidYMD(v)) return bad('Exam date is not valid')
    upd.exam_date = v || null
  }
  if (has('vendor_notified_at')) {
    const v = str(b.vendor_notified_at)
    if (v && !isValidYMD(v)) return bad('Vendor notified date is not valid')
    upd.vendor_notified_at = v ? v + 'T12:00:00-05:00' : null
  }
  ;['first_attempt_at', 'responded_at'].forEach(k => {
    if (!has(k)) return
    const v = str(b[k])
    if (v && !isValidYMD(v)) { upd.__bad = k; return }
    upd[k] = v ? v + 'T12:00:00-05:00' : null
  })
  if (upd.__bad) return bad('That date is not valid')
  if (has('billing_status')) { const v = str(b.billing_status); if (BILLING.indexOf(v) < 0) return bad('Pick a billing status'); upd.billing_status = v }
  if (has('replacement_requested')) upd.replacement_requested = !!b.replacement_requested
  if (has('exam_attempts')) {
    const n = Number(b.exam_attempts)
    if (!isFinite(n) || n < 0 || n > 20) return bad('Exam attempts should be a small number')
    upd.exam_attempts = Math.floor(n)
  }
  if (has('exam_result')) {
    const v = str(b.exam_result)
    if (v && v !== 'passed' && v !== 'failed') return bad('Exam result should be passed or failed')
    upd.exam_result = v || null
    upd.exam_result_at = v ? nowIso : null
  }
  if (has('left_agency')) {
    const v = !!b.left_agency
    upd.left_agency = v
    if (v !== !!cur.left_agency) upd.left_agency_at = v ? nowIso : null
  }

  // Duplicate check if email or phone changed
  if (upd.email && upd.email !== cur.email) {
    const { data: dup } = await supabaseAdmin.from('candidates').select('id, first_name, last_name').eq('email', upd.email).neq('id', id).limit(1)
    if (dup && dup.length) return bad('Already in the list: ' + dup[0].first_name + ' ' + (dup[0].last_name || '') + ' (same email)', 409)
  }
  if (upd.phone && upd.phone !== cur.phone) {
    const { data: dup } = await supabaseAdmin.from('candidates').select('id, first_name, last_name').eq('phone', upd.phone).neq('id', id).limit(1)
    if (dup && dup.length) return bad('Already in the list: ' + dup[0].first_name + ' ' + (dup[0].last_name || '') + ' (same phone)', 409)
  }

  // Stage move
  let moved = false
  if (has('stage') && str(b.stage) && str(b.stage) !== cur.stage) {
    const to = str(b.stage)
    if (STAGE_KEYS.indexOf(to) < 0) return bad('Unknown stage')
    const reason = str(b.dropped_reason)
    if (to === 'dropped' && !reason) return bad('Add a reason before dropping someone')
    const sd = str(b.stage_date)
    if (sd && !isValidYMD(sd)) return bad('Stage date is not valid')
    const when = sd ? sd + 'T12:00:00-05:00' : nowIso
    upd.stage = to
    upd.stage_entered_at = when
    upd.dropped_reason = to === 'dropped' ? reason : null
    const col = STAGE_DATE_COL[to]
    if (col && !cur[col]) upd[col] = when
    // a completed welcome call means they were reached and introduced to Genevieve
    if (to === 'welcome_call') ['first_attempt_at', 'responded_at', 'gen_intro_at'].forEach(k => { if (!cur[k] && upd[k] === undefined) upd[k] = when })
    moved = true
  } else if (has('dropped_reason') && cur.stage === 'dropped') {
    upd.dropped_reason = str(b.dropped_reason) || null
  }

  if (Object.keys(upd).length === 0) return NextResponse.json({ data: cur }, { headers: NO_STORE })
  upd.updated_at = nowIso

  const { data, error } = await supabaseAdmin.from('candidates').update(upd).eq('id', id).select().single()
  if (error) return bad(error.code === '23505' ? 'Already in the list (same email)' : error.message, error.code === '23505' ? 409 : 500)
  if (moved) {
    await supabaseAdmin.from('candidate_stage_history').insert({ candidate_id: id, from_stage: cur.stage, to_stage: upd.stage, changed_by: 'manual' })
  }
  return NextResponse.json({ data }, { headers: NO_STORE })
}
