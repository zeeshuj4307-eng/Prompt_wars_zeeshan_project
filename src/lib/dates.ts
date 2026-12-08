const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (value: number) => String(value).padStart(2, '0')

export function toISODate(value: string, today = new Date()): string | null {
  const text = (value ?? '').trim()
  if (!text) return null
  if (/^today$/i.test(text)) {
    return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  }
  if (/^tomorrow$/i.test(text)) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }
  if (/^next week$/i.test(text)) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7)
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (iso) {
    const year = Number(iso[1])
    const month = Number(iso[2]) - 1
    const day = Number(iso[3])
    const probe = new Date(year, month, day)
    if (probe.getMonth() !== month || probe.getDate() !== day) return null
    return `${year}-${pad(month + 1)}-${pad(day)}`
  }
  const match = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/.exec(text)
  if (!match) return null
  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase())
  if (month < 0) return null
  const day = Number(match[2])
  if (day < 1 || day > 31) return null
  let year = match[3] ? Number(match[3]) : today.getFullYear()
  if (!match[3]) {
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    const candidate = new Date(year, month, day).getTime()
    if (candidate < startOfToday - 45 * 86_400_000) year += 1
  }
  const probe = new Date(year, month, day)
  if (probe.getMonth() !== month || probe.getDate() !== day) return null
  return `${year}-${pad(month + 1)}-${pad(day)}`
}

export function isoToShort(iso: string): string {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso)
  if (!match) return iso
  return `${MONTH_NAMES[Number(match[2]) - 1]} ${Number(match[3])}`
}

export function isoToLong(iso: string): string {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso)
  if (!match) return iso
  return `${MONTH_NAMES[Number(match[2]) - 1]} ${Number(match[3])}, ${match[1]}`
}

export function formatDateLong(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatRelative(value: string | null): string {
  if (!value) return ''
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return ''
  const diff = Date.now() - then
  if (diff < 0) return formatDateLong(new Date(then))
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`
  return formatDateLong(new Date(then))
}

export function daysUntil(value: string | null): number | null {
  if (!value) return null
  const iso = toISODate(value)
  if (!iso) return null
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - start) / 86_400_000)
}

export function daysSince(value: string | null): number | null {
  if (!value) return null
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return null
  return (Date.now() - then) / 86_400_000
}

export function isToday(value: string): boolean {
  const date = new Date(value)
  const now = new Date()
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}
