// Flag rules for the recruiting pipeline. Pure functions, no imports, so the page and the morning email can share them.
// All "days" are calendar days in Eastern Time.

export type FlagLevel = 'red' | 'yellow' | 'green' | 'none'
export interface Flag { level: FlagLevel; reason: string }
export interface FlagInput {
  stage: string
  hire_date: string
  stage_entered_at: string
  first_attempt_at?: string | null
  responded_at?: string | null
  vendor_notified_at?: string | null
  welcome_call_at?: string | null
  registered_at?: string | null
  course_completed_at?: string | null
  exam_scheduled_at?: string | null
  exam_date?: string | null
  exam_result?: string | null
  exam_result_at?: string | null
  licensed_at?: string | null
  expectations_meeting_at?: string | null
  training_started_at?: string | null
  agent_id?: string | null
  left_agency?: boolean | null
}

const RANK: { [k: string]: number } = { none: 0, green: 1, yellow: 2, red: 3 }
const pick = (a: Flag, b: Flag): Flag => (RANK[b.level] > RANK[a.level] ? b : a)
const F = (level: FlagLevel, reason: string): Flag => ({ level, reason })

export function ymdET(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso))
  const get = (t: string) => { const p = parts.filter(x => x.type === t)[0]; return p ? p.value : '' }
  return get('year') + '-' + get('month') + '-' + get('day')
}
const ms = (ymd: string) => { const p = ymd.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]) }
const dayDiff = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 86400000)
const firstMondayAfter = (ymd: string) => {
  const dow = new Date(ms(ymd)).getUTCDay()
  const add = (8 - dow) % 7 || 7
  return new Date(ms(ymd) + add * 86400000).toISOString().slice(0, 10)
}
const short = (ymd: string) => ymd.slice(5, 7) + '/' + ymd.slice(8, 10)
const plural = (n: number) => (n === 1 ? 'day' : 'days')

export function getFlag(c: FlagInput, today: string, nowMs: number): Flag {
  const s = c.stage
  if (s === 'dropped' || s === 'needs_review') return F('none', '')
  // once in training they must exist on the agent roster so their daily numbers count
  if (['training', 'release_passed', 'presenting', 'first_sale'].indexOf(s) >= 0) {
    return !c.agent_id && !c.left_agency ? F('yellow', 'Not linked to an agent on the roster yet') : F('none', '')
  }

  if (s === 'new_hire') {
    const sinceHire = dayDiff(c.hire_date, today)
    if (c.first_attempt_at && !c.responded_at) {
      if (c.vendor_notified_at) {
        const vd = dayDiff(ymdET(c.vendor_notified_at), today)
        return vd >= 3 ? F('red', 'Vendor notified ' + vd + ' days ago and still no contact. Ask them for a credit or replacement.') : F('yellow', 'Vendor notified, waiting on them to reach this person')
      }
      const hrs = (nowMs - new Date(c.first_attempt_at).getTime()) / 3600000
      return hrs >= 24 ? F('red', 'No response in 24 hours. Notify the vendor.') : F('green', 'Attempted contact. Give them 24 hours.')
    }
    if (c.responded_at) return sinceHire >= 2 ? F('yellow', 'Responded. Do the welcome call and introduce Genevieve.') : F('green', 'Responded. Do the welcome call and introduce Genevieve.')
    if (sinceHire >= 2) return F('red', 'No contact attempt yet, ' + sinceHire + ' days since hire')
    if (sinceHire === 1) return F('yellow', 'Reach out today. Welcome call is due within 2 days of hire.')
    return F('green', 'New. Welcome call due within 2 days of hire.')
  }

  if (s === 'welcome_call') {
    const hrs = (nowMs - new Date(c.welcome_call_at || c.stage_entered_at).getTime()) / 3600000
    const d = Math.floor(hrs / 24)
    return hrs >= 24 ? F('red', 'Not registered on teambane.com ' + d + ' ' + plural(d) + ' after the welcome call. Text Genevieve.') : F('green', 'Waiting on teambane.com registration (24 hours)')
  }

  // 14-day total clock from registration, used from the course through the exam
  const regYmd = c.registered_at ? ymdET(c.registered_at) : (s === 'registered' || s === 'course') ? ymdET(c.stage_entered_at) : ''
  const regDay = regYmd ? dayDiff(regYmd, today) + 1 : 0
  const deadline: Flag = regDay >= 14 ? F('red', 'Day ' + regDay + ' since registration. 14-day exam deadline reached.') : F('none', '')

  if (s === 'registered' || s === 'course') {
    if (regDay <= 10) return F('green', 'Course day ' + regDay + ' of 10')
    if (regDay <= 12) return F('yellow', 'Course day ' + regDay + ', not finished. Manager and Genevieve assist.')
    return F('red', 'Course day ' + regDay + ', not finished. Exam deadline is day 14.')
  }

  if (s === 'course_complete') {
    const n = dayDiff(ymdET(c.course_completed_at || c.stage_entered_at), today)
    let f = n >= 3 ? F('red', 'Course done ' + n + ' days ago and exam not scheduled') : n === 2 ? F('yellow', 'Schedule the exam today') : F('green', 'Course done. Book the earliest testing-center slot.')
    return pick(f, deadline)
  }

  if (s === 'exam_scheduled') {
    let f: Flag
    if (c.exam_result === 'passed') f = F('yellow', 'Passed. Move to Licensed.')
    else if (c.exam_date && c.exam_date >= today) f = F('green', 'Exam on ' + short(c.exam_date) + (c.exam_result === 'failed' ? ' (retake)' : ''))
    else if (c.exam_result === 'failed') {
      const n = dayDiff(ymdET(c.exam_result_at || c.stage_entered_at), today)
      f = n >= 3 ? F('red', 'Failed the exam ' + n + ' days ago and no retake booked') : F('yellow', 'Failed the exam. Book the retake and practice.')
    } else if (c.exam_date) f = F('yellow', 'Exam date passed. Record the result.')
    else f = F('yellow', 'Add the exam date')
    return c.exam_result === 'passed' ? f : pick(f, deadline)
  }

  if (s === 'licensed' || s === 'onboarding' || s === 'expectations') {
    const lic = ymdET(c.licensed_at || c.stage_entered_at)
    const n = dayDiff(lic, today)
    let f = F('green', 'Licensed. Expectations meeting within 3 days. Training starts the first Monday after.')
    if (s !== 'expectations' && !c.expectations_meeting_at) {
      if (n >= 4) f = F('red', 'Licensed ' + n + ' days ago and no expectations meeting')
      else if (n === 3) f = F('yellow', 'Expectations meeting is due now')
    }
    const mon = firstMondayAfter(lic)
    if (!c.training_started_at && today >= mon) f = pick(f, F('red', 'Training should have started Monday ' + short(mon)))
    return f
  }

  return F('none', '')
}
