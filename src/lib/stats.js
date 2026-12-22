// Per-employee attendance statistics: totals + per-day late/OT/attendance.
import { timeToMins } from './time.js'

export function calcStats(employee, s) {
  const graceIn     = parseInt(s.graceMinutes    || 0)
  const graceOut    = parseInt(s.graceOutMinutes || 0)
  const schedStart  = timeToMins(s.scheduleStart)
  const lateThreshold = schedStart !== null ? schedStart + graceIn : null
  const schedEnd   = timeToMins(s.scheduleEnd)
  const otThreshold  = schedEnd !== null ? schedEnd + graceOut : null
  const shiftStart  = timeToMins(s.shiftStartTime || '06:00')
  const halfDayMins = parseFloat(s.halfDayThresholdHours || 5) * 60

  let totalPresent = 0, totalAbsent = 0, totalLate = 0, totalOT = 0

  // Build a working copy of days with shift-start carryover applied:
  // Any punch before shiftStart belongs to the previous day's pulang (overnight OT)
  const adjustedDays = employee.days.map((day) => {
    const masukMins = timeToMins(day.masuk || '')
    if (masukMins !== null && shiftStart !== null && masukMins < shiftStart) {
      const allPunches = [day.masuk, ...(day.middlePunches || []), day.pulang]
        .filter(t => t && /^\d{2}:\d{2}/.test(t))
        .filter(t => (timeToMins(t) || 0) >= shiftStart)
        .sort()
      // No punches after shift start: a lone early punch is still evidence
      // the employee showed up — keep it on this day as a clock-in (0.5)
      // instead of wiping the day to "absent".
      if (allPunches.length === 0) return day
      return {
        ...day,
        masuk:         allPunches[0] || '',
        pulang:        allPunches.length > 1 ? allPunches[allPunches.length - 1] : (day.pulang || ''),
        middlePunches: allPunches.slice(1, -1),
        _carryoverPulang: day.masuk,
      }
    }
    return day
  })

  // Apply carryover: push early punch to previous day as its pulang
  adjustedDays.forEach((day, i) => {
    if (day._carryoverPulang && i > 0) {
      const prev = adjustedDays[i - 1]
      if (!prev.pulang) {
        adjustedDays[i - 1] = { ...prev, pulang: day._carryoverPulang }
      }
    }
  })

  const dailyData = adjustedDays.map(day => {
    if (day.isAbsent) {
      totalAbsent++
      return { ...day, lateMinutes: 0, otMinutes: 0, firstIn: null, lastOut: null, attendance: 0 }
    }

    const firstIn = day.masuk  || null
    const lastOut = day.pulang || null

    if (!firstIn && !lastOut) {
      totalAbsent++
      return { ...day, lateMinutes: 0, otMinutes: 0, firstIn: null, lastOut: null, attendance: 0 }
    }

    const inMins = timeToMins(firstIn)
    let outMins  = timeToMins(lastOut)

    // Midnight clock-out (pulang after midnight but before shiftStart) → add 1440
    if (outMins !== null && shiftStart !== null && outMins < shiftStart) {
      outMins += 1440
    }

    const workedMins = (inMins !== null && outMins !== null) ? outMins - inMins : 0

    // Half-day rule: clocked in but never clocked out → 0.5 day.
    // Most employees on half days don't clock out; a lone clock-in is
    // enough evidence they showed up.
    let attendance
    if (inMins !== null && outMins === null) {
      attendance = 0.5
    } else if (workedMins > 0 && workedMins < halfDayMins) {
      attendance = 0.5
    } else if (workedMins > 0) {
      attendance = 1
    } else {
      attendance = 0
    }
    totalPresent += attendance

    const late = (inMins !== null && lateThreshold !== null && inMins > lateThreshold)
      ? inMins - lateThreshold
      : 0

    const ot = (outMins !== null && otThreshold !== null && outMins > otThreshold)
      ? outMins - otThreshold
      : 0

    totalLate += late
    totalOT   += ot

    return { ...day, lateMinutes: late, otMinutes: ot, firstIn, lastOut, attendance }
  })

  return { dailyData, totalPresent, totalAbsent, totalLate, totalOT }
}
