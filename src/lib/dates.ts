// Date helpers. All "today" logic uses US Eastern time (EST in winter, EDT in summer, automatic).
// Dates are plain 'YYYY-MM-DD' strings; arithmetic is done in UTC so the server's own timezone never matters.

export const TZ = 'America/New_York'

export function todayET(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const get = (t: string) => parts.find(p => p.type === t)!.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function isValidYMD(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = parseYMD(s)
  return fmtYMD(d) === s
}

export function parseYMD(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function fmtYMD(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

export function addDays(s: string, n: number): string {
  const d = parseYMD(s)
  d.setUTCDate(d.getUTCDate() + n)
  return fmtYMD(d)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseYMD(b).getTime() - parseYMD(a).getTime()) / 86400000)
}

// Weeks run Monday through Sunday
export function weekStart(s: string): string {
  const dow = parseYMD(s).getUTCDay() // 0 = Sunday
  return addDays(s, dow === 0 ? -6 : 1 - dow)
}

export function monthStart(s: string): string {
  return `${s.slice(0, 7)}-01`
}

export function monthEnd(s: string): string {
  const [y, m] = s.split('-').map(Number)
  return fmtYMD(new Date(Date.UTC(y, m, 0)))
}
