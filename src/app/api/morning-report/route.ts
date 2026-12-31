import { NextRequest, NextResponse } from 'next/server'
import nodemailer from 'nodemailer'
import { addDays, monthStart, parseYMD, todayET } from '@/lib/dates'
import { buildReport } from '@/lib/reporting'
import { loadTeamData } from '@/lib/reportdata'
import { supabaseAdmin } from '@/lib/supabase'
import { getFlag } from '@/lib/recruitingFlags'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const DEFAULT_RECIPIENTS = ['esako20@gmail.com', 'nurob20@gmail.com', 'lkasneci04@gmail.com']
const money = (v: number) => (v ? `$${Math.round(v).toLocaleString('en-US')}` : '$0')
const pct = (v: number, any: boolean) => (any ? `${v}%` : '—')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function etHour(): number {
  return Number(new Date().toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).replace(/\D/g, '')) % 24
}

function prettyDay(ymd: string): string {
  return parseYMD(ymd).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

// GET /api/morning-report            (called by the Vercel cron, sends only at 8am ET)
// GET /api/morning-report?force=1    (send right now, for testing)
// Both require:  Authorization: Bearer <CRON_SECRET>   or   ?key=<CRON_SECRET>
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const url = new URL(req.url)
  const authed = !!secret && (req.headers.get('authorization') === `Bearer ${secret}` || url.searchParams.get('key') === secret)
  if (!authed) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const force = url.searchParams.get('force') === '1'
  if (!force && etHour() !== 8) return NextResponse.json({ skipped: 'Not 8am Eastern yet', hourET: etHour() })

  const user = process.env.GMAIL_USER
  const pass = process.env.GMAIL_APP_PASSWORD
  if (!user || !pass) return NextResponse.json({ error: 'GMAIL_USER and GMAIL_APP_PASSWORD are not set' }, { status: 500 })
  const recipients = (process.env.REPORT_RECIPIENTS || '').split(',').map(s => s.trim()).filter(Boolean)
  const to = recipients.length ? recipients : DEFAULT_RECIPIENTS

  const today = todayET()
  const day = addDays(today, -1)
  const mStart = monthStart(day)

  const dayData = await loadTeamData(day, day)
  if (dayData.error) return NextResponse.json({ error: dayData.error }, { status: 500 })
  const monthData = await loadTeamData(mStart, day)
  if (monthData.error) return NextResponse.json({ error: monthData.error }, { status: 500 })

  const dayRep = buildReport({ scope: 'team', from: day, to: day, group: 'none', today, includeInactive: false, agents: dayData.agents, reports: dayData.reports, netRows: dayData.netRows })
  const monRep = buildReport({ scope: 'team', from: mStart, to: day, group: 'none', today, includeInactive: false, agents: monthData.agents, reports: monthData.reports, netRows: monthData.netRows })

  const agents = (dayRep.agents || []).slice().sort((a, b) => (b.alp - a.alp) || a.full_name.localeCompare(b.full_name))
  const ranked = agents.filter(a => a.alp > 0)
  const top3 = ranked.slice(0, 3)
  const sellers = agents.filter(a => a.sales > 0)
  const missing = agents.filter(a => a.reports === 0).map(a => a.full_name)
  const t = dayRep.totals
  const mt = monRep.totals
  const medals = ['🥇', '🥈', '🥉']

  // Recruiting: top 10 red flags (longest stuck first). If this fails the email still goes out.
  let recruitHtml = ''
  let recruitText = ''
  let redTotal = 0
  try {
    const { data: cands, error: cErr } = await supabaseAdmin.from('candidates').select('*').not('stage', 'in', '(dropped,needs_review)')
    if (!cErr && cands) {
      const nowMs = Date.now()
      const flagged = cands.map((c: any) => ({ c, f: getFlag(c, today, nowMs) })).filter((x: any) => x.f.level === 'red' || x.f.level === 'yellow')
      const reds = flagged.filter((x: any) => x.f.level === 'red').sort((a: any, b: any) => String(a.c.stage_entered_at).localeCompare(String(b.c.stage_entered_at)))
      const yellows = flagged.length - reds.length
      redTotal = reds.length
      const top = reds.slice(0, 10)
      const more = reds.length - top.length
      const rtd = 'padding:7px 10px;font-size:12px;color:#ECF0F5;border-bottom:1px solid #111820;'
      const recRows = top.map((x: any) => `<tr><td style="${rtd}font-weight:600;white-space:nowrap;">${esc(String(x.c.first_name) + ' ' + String(x.c.last_name || ''))}</td><td style="${rtd}color:#7A90A8;">${esc(x.c.owner || 'No owner')}</td><td style="${rtd}color:#EF4444;">${esc(x.f.reason)}</td></tr>`).join('')
      recruitHtml = reds.length
        ? `<div style="margin-top:18px;padding:12px 14px;border:1px solid #EF444455;background:#EF444414;border-radius:8px;"><div style="font-size:12px;font-weight:700;color:#EF4444;margin-bottom:8px;">Recruiting needs attention: ${reds.length} red${yellows ? ', ' + yellows + ' yellow' : ''}</div><table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">${recRows}</table><div style="font-size:11px;color:#7A90A8;margin-top:8px;">${more > 0 ? '+' + more + ' more red. ' : ''}<a href="https://agencyos-silk-pi.vercel.app/dashboard/recruiting" style="color:#00E5A0;">Open Recruiting</a></div></div>`
        : `<div style="margin-top:18px;padding:12px 14px;border:1px solid #00E5A055;background:#00E5A014;border-radius:8px;font-size:12px;font-weight:700;color:#00E5A0;">Recruiting: no red flags${yellows ? ' (' + yellows + ' yellow)' : ''}.</div>`
      recruitText = reds.length
        ? `\n\nRecruiting needs attention (${reds.length} red):\n` + top.map((x: any) => `- ${x.c.first_name} ${x.c.last_name || ''} (${x.c.owner || 'no owner'}): ${x.f.reason}`).join('\n') + (more > 0 ? `\n+${more} more red` : '')
        : '\n\nRecruiting: no red flags.'
    }
  } catch { /* recruiting section is optional */ }

  const th = 'padding:8px 10px;text-align:left;font-size:11px;color:#7A90A8;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #1C2A3A;'
  const td = 'padding:9px 10px;font-size:13px;color:#ECF0F5;border-bottom:1px solid #111820;'
  const card = (label: string, value: string) =>
    `<td style="background:#111820;border:1px solid #1C2A3A;border-radius:8px;padding:10px 12px;text-align:center;"><div style="font-size:10px;color:#7A90A8;text-transform:uppercase;letter-spacing:1px;">${label}</div><div style="font-size:20px;font-weight:800;color:#00E5A0;margin-top:3px;">${value}</div></td>`

  const rows = sellers.map((a, i) =>
    `<tr><td style="${td}font-weight:800;">${i + 1}</td><td style="${td}font-weight:600;">${esc(a.full_name)}</td><td style="${td}color:#00E5A0;font-weight:700;">${money(a.alp)}</td><td style="${td}">${a.sales || '—'}</td><td style="${td}">${a.sits || '—'}</td><td style="${td}">${pct(a.showRatio, a.appointments > 0)}</td><td style="${td}">${pct(a.closeRatio, a.sits > 0)}</td></tr>`).join('')

  const podium = top3.map((a, i) =>
    `<tr><td style="${td}font-size:20px;width:34px;">${medals[i]}</td><td style="${td}font-weight:700;font-size:14px;">${esc(a.full_name)}</td><td style="${td}color:#00E5A0;font-weight:800;font-size:15px;text-align:right;">${money(a.alp)}</td><td style="${td}color:#7A90A8;text-align:right;">${a.sales} sale${a.sales === 1 ? '' : 's'}</td></tr>`).join('')

  const missingHtml = missing.length
    ? `<div style="margin-top:18px;padding:12px 14px;border:1px solid #F59E0B55;background:#F59E0B14;border-radius:8px;"><div style="font-size:12px;font-weight:700;color:#F59E0B;margin-bottom:6px;">Did not submit numbers for ${esc(prettyDay(day).split(',')[0])} (${missing.length})</div><div style="font-size:13px;color:#ECF0F5;">${missing.map(esc).join(' · ')}</div></div>`
    : `<div style="margin-top:18px;padding:12px 14px;border:1px solid #00E5A055;background:#00E5A014;border-radius:8px;font-size:12px;font-weight:700;color:#00E5A0;">All active agents submitted numbers.</div>`

  const html = `<div style="background:#080B10;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;">
  <div style="max-width:640px;margin:0 auto;background:#0C1018;border:1px solid #1C2A3A;border-radius:12px;padding:22px;">
    <div style="font-size:11px;color:#00E5A0;letter-spacing:2px;text-transform:uppercase;font-weight:700;">Nuro Agency · Morning report</div>
    <div style="font-size:20px;font-weight:800;color:#ECF0F5;margin:4px 0 14px;">${esc(prettyDay(day))}</div>
    <table role="presentation" width="100%" cellspacing="6" cellpadding="0" style="margin:0 -6px 8px;"><tr>
      ${card('Team ALP', money(t.alp))}${card('Sales', String(t.sales))}${card('Show %', pct(t.showRatio, t.appointments > 0))}${card('Close %', pct(t.closeRatio, t.sits > 0))}${card('Reports in', String(t.reports))}
    </tr></table>
    <table role="presentation" width="100%" cellspacing="6" cellpadding="0" style="margin:0 -6px 8px;"><tr>
      ${card('Appointments', String(t.appointments))}${card('Sits', String(t.sits))}${card('Referral ALP', money(t.refAlp))}
    </tr></table>
    <div style="font-size:12px;color:#7A90A8;margin-bottom:14px;">Month to date: <b style="color:#ECF0F5;">${money(mt.alp)}</b> submitted · ${mt.sales} sales · ${mt.sits} sits</div>
    <div style="font-size:12px;font-weight:700;color:#ECF0F5;margin:6px 0;">Top 3 yesterday</div>
    ${top3.length ? `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">${podium}</table>` : `<div style="font-size:13px;color:#7A90A8;padding:6px 0 16px;">No production reported for this day.</div>`}
    <div style="font-size:12px;font-weight:700;color:#ECF0F5;margin:6px 0;">Everyone who made a sale (${sellers.length})</div>
    ${sellers.length ? `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;"><tr><th style="${th}">#</th><th style="${th}">Agent</th><th style="${th}">ALP</th><th style="${th}">Sales</th><th style="${th}">Sits</th><th style="${th}">Show</th><th style="${th}">Close</th></tr>${rows}</table>` : `<div style="font-size:13px;color:#7A90A8;padding:10px 0;">No sales reported for this day.</div>`}
    ${missingHtml}
    ${recruitHtml}
    <div style="margin-top:18px;font-size:11px;color:#3D5068;">Submitted numbers come from the daily JotForm. <a href="https://agencyos-silk-pi.vercel.app/dashboard/team" style="color:#00E5A0;">Open the full leaderboard</a></div>
  </div></div>`

  const text = `Nuro Agency morning report - ${prettyDay(day)}\nTeam ALP: ${money(t.alp)} | Sales: ${t.sales} | Appointments: ${t.appointments} | Sits: ${t.sits} | Referral ALP: ${money(t.refAlp)} | Reports in: ${t.reports}\nMonth to date: ${money(mt.alp)}\n\nEveryone who made a sale:\n` +
    sellers.map((a, i) => `${i + 1}. ${a.full_name} - ${money(a.alp)} (${a.sales} sales, ${a.sits} sits)`).join('\n') +
    `\n\nDid not submit: ${missing.length ? missing.join(', ') : 'nobody, all active agents submitted'}` + recruitText

  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
  try {
    await transporter.sendMail({
      from: `Nuro Agency <${user}>`,
      to: to.join(','),
      subject: `Nuro Agency numbers: ${prettyDay(day).split(',').slice(0, 2).join(',')} · ${money(t.alp)}`,
      text, html,
    })
  } catch (e: any) {
    return NextResponse.json({ error: 'Email failed: ' + (e?.message || 'unknown') }, { status: 500 })
  }
  return NextResponse.json({ sent: true, to, day, missing, recruitingRed: redTotal })
}
