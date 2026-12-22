// localStorage persistence with safe reviving of Date objects.
// JSON.parse turns stored dates into ISO strings; using them as Dates
// crashed formatDate() after a page reload (the "app goes blank" bug).
import { parseLocalDate } from './time.js'

const PREFIX = 'att'

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(`${PREFIX}_${key}`)
    if (raw === null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(`${PREFIX}_${key}`, JSON.stringify(value))
  } catch {
    // Quota exceeded (private mode / huge datasets): keep running in-memory
  }
}

export function removeKey(key) {
  try { localStorage.removeItem(`${PREFIX}_${key}`) } catch {}
}

/** Employees payload: revive `date`/`startDate` strings back into Dates. */
export function reviveEmployees(employees) {
  if (!Array.isArray(employees)) return []
  return employees.map(emp => {
    const startDate = typeof emp.startDate === 'string' ? parseLocalDate(emp.startDate.slice(0, 10)) : emp.startDate
    const days = Array.isArray(emp.days) ? emp.days.map(d => ({
      ...d,
      date: typeof d.date === 'string' ? parseLocalDate(d.date.slice(0, 10)) : d.date,
    })) : []
    return { ...emp, startDate, days }
  })
}
