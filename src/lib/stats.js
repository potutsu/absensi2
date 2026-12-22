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
  // Half-day rules based on WHEN the employee leaves (out time):
  // leave before halfDayLeaveLimit → the day counts as ½;
  // on a ½ day, OT is measured against halfDayEndTime (minus OT if leaving earlier).
  const halfDayEnd   = timeToMins(s.halfDayEndTime   || '12:00')
  const halfDayLeave = timeToMins(s.halfDayLeaveLimit || '13:00')
  const otMinusOn    = s.otMinus !== false && s.otMinus !== 'false' ? true : false
  const compOn       = s.otLateCompensation === true || s.otLateCompensation === 'true'
  // With minus OT the grace period would create phantom debt: clocking out
  // exactly at 17:00 is "on time", not −5m. So the signed-OT baseline is the
  // bare scheduleEnd; +graceOut only pads positive OT (old behavior).
  const otBaseline = (schedEnd !== null && otMinusOn) ? schedEnd : otThreshold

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

    // ── Half-day classification (out-time based) ──
    // 1. Clocked in, never clocked out → 0.5 (they showed up; most half-day
    //    employees don't bother clocking out).
    // 2. Clocked out BEFORE halfDayLeaveLimit (e.g. 13:00) → 0.5 regardless of
    //    worked minutes — leaving at 12:33 with 5h21m worked is still a half day.
    // 3. Fallback (kept from v1.2): worked < halfDayMins → 0.5.
    // Rule 3 fires when someone LEFT LATE but worked little (e.g. in 12:00,
    // out 15:00); that is not "went home at noon", so its OT is measured
    // against the normal full-day threshold, not the ½-day end time.
    let attendance
    if (inMins !== null && outMins === null) {
      attendance = 0.5
    } else if (outMins !== null && halfDayLeave !== null && outMins < halfDayLeave) {
      attendance = 0.5
    } else if (workedMins > 0 && workedMins < halfDayMins) {
      attendance = 0.5
    } else if (workedMins > 0) {
      attendance = 1
    } else {
      attendance = 0
    }
    // ½-day OT target only for days that count ½; rule-3 days left late
    // but still owe just half a day.
    const isHalfDay = attendance === 0.5
    const leftEarly = outMins !== null && halfDayLeave !== null && outMins < halfDayLeave
    totalPresent += attendance

    // ── Late: after scheduleStart + grace ──
    const late = (inMins !== null && lateThreshold !== null && inMins > lateThreshold)
      ? inMins - lateThreshold
      : 0

    // ── OT: signed (minus OT when leaving early) ──
    // Left-early ½ day: entitlement ends at halfDayEndTime (e.g. 12:00):
    //   out 11:54 → OT = 11:54 − 12:00 = −6m (minus OT).
    // Full day: OT measured against bare scheduleEnd, with graceOut padding
    // applied to POSITIVE OT only — so out 17:30 = +25 (17:30−17:05) like
    // v1.2, while out 17:00 exactly = 0 instead of a phantom −5 debt.
    // otMinus off → OT stays clipped at 0 (old behavior).
    // ½-day OT target applies whenever the day counts as ½ (they only owe
    // half a day); full days use the full-day baseline.
    const otTarget = isHalfDay
      ? (halfDayEnd !== null ? halfDayEnd : otBaseline)
      : otBaseline
    let ot = (outMins !== null && otTarget !== null)
      ? outMins - otTarget
      : 0
    // Exit grace only applies where the target is the BARE scheduleEnd
    // (i.e. otMinus on, full days). otThreshold already includes +graceOut;
    // subtracting again there would double-count (17:30 → 25 → 20).
    if (ot > 0 && otMinusOn && !isHalfDay && otTarget === schedEnd && graceOut > 0) {
      ot = Math.max(0, ot - graceOut)
    }
    if (!otMinusOn && ot < 0) ot = 0
    // Kompensasi: late minutes offset OT NET & SIGNED — OT 40 − late 15 = 25;
    // late > OT → the day goes negative (they owe time), same as minus OT.
    if (compOn && late > 0) ot -= late

    totalLate += late
    totalOT   += ot

    return { ...day, lateMinutes: late, otMinutes: ot, firstIn, lastOut, attendance }
  })

  return { dailyData, totalPresent, totalAbsent, totalLate, totalOT }
}
