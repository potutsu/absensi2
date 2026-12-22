// Shared date/time utilities for the whole app.

/** "07:42" | "07:42:15" → 462 minutes; "" or garbage → null */
export const timeToMins = (t) => {
  if (!t || typeof t !== 'string') return null
  const parts = t.trim().split(':')
  if (parts.length < 2) return null
  const h = parseInt(parts[0]), m = parseInt(parts[1])
  if (isNaN(h) || isNaN(m)) return null
  return h * 60 + m
}

/** 462 → "7j 42m"; 0 → "0" */
export const minsToDisplay = (mins) => {
  if (!mins || mins <= 0) return '0'
  const h = Math.floor(mins / 60), m = mins % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}j`
  return `${h}j ${m}m`
}

/** 3 → "3"; 2.5 → "2.5" (attendance half-days) */
export const formatAttendance = (val) => {
  if (val === undefined || val === null) return '0'
  return Number.isInteger(val) ? String(val) : val.toFixed(1)
}

/** Date → "09/03" display label */
export const formatDate = (date) => {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return ''
  return `${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')}`
}

/**
 * Parse "2026/03/09" into a LOCAL Date.
 * new Date("2026-03-09") is parsed as UTC midnight and, in UTC+ timezones,
 * renders as the *previous* day — that shifted every date in the app.
 */
export const parseLocalDate = (str) => {
  const m = String(str || '').match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})/)
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  return isNaN(d.getTime()) ? null : d
}
