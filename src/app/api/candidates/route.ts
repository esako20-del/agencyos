import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isValidYMD, todayET } from '@/lib/dates'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

const SOURCES = ['Vendor', 'Personal recruit', 'Other']
const OWNERS = ['Enri', 'Bruno', 'Luis']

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
