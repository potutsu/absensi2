// Per-employee manual edits, cached in localStorage and applied wherever the
// data is consumed (detail view, list stats, batch print). The cache key is
// name + period + day-count so edits can never leak across periods.
import { loadJSON, saveJSON, removeKey } from './storage.js'

export const editsKey = (employee) =>
  `edits_${employee.name}_${employee.period}_${employee.days.length}`

/** Employee with saved edits applied (or a copy of the original if none). */
export function withEdits(employee) {
  const saved = loadJSON(editsKey(employee), null)
  if (!saved || saved.length !== employee.days.length) {
    return employee.days.map(d => ({ ...d }))
  }
  return saved.map((d, i) => ({
    ...employee.days[i],   // base from fresh data
    masuk:         d.masuk         ?? '',
    pulang:        d.pulang        ?? '',
    middlePunches: Array.isArray(d.middlePunches) ? d.middlePunches : (employee.days[i].middlePunches || []),
    isAbsent:      d.isAbsent      ?? employee.days[i].isAbsent,
  }))
}

export function saveEdits(employee, days) {
  saveJSON(editsKey(employee), days)
}

export function clearEdits(employee) {
  removeKey(editsKey(employee))
}

export function hasEdits(employee) {
  const saved = loadJSON(editsKey(employee), null)
  if (!saved || saved.length !== employee.days.length) return false
  return saved.some((d, i) =>
    ['masuk', 'pulang'].some(k => (d[k] || '') !== (employee.days[i]?.[k] || ''))
  )
}
