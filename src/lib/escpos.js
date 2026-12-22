// ESC/POS receipt builder for 58mm thermal printers (~32 chars/line).
import { formatDate, minsToDisplay, formatAttendance } from './time.js'
import { calcStats } from './stats.js'

export function buildEscPos(employee, stats, settings) {
  const bytes = []
  const push  = (...b) => bytes.push(...b)
  const text  = (str) => {
    for (const ch of String(str)) {
      const c = ch.charCodeAt(0)
      bytes.push(c < 128 ? c : 0x3F)
    }
  }
  const line    = (str = '') => { text(str); push(0x0A) }
  const center  = ()         => push(0x1B, 0x61, 0x01)
  const left    = ()         => push(0x1B, 0x61, 0x00)
  const bold    = (on)       => push(0x1B, 0x45, on ? 1 : 0)
  const bigFont = (on)       => push(0x1D, 0x21, on ? 0x01 : 0x00) // double height only

  push(0x1B, 0x40) // init

  const large = settings.printFontSize === 'large'
  // 58mm paper ≈ 32 half-width chars per line
  const W = 32

  bigFont(large)
  center(); bold(true)
  line('='.repeat(W))
  line(employee.name.toUpperCase())
  bold(false)
  line(`Periode: ${employee.period}`)
  line('-'.repeat(W))

  left()
  if (!large) {
    text('TGL   '); text('IN    '); text('OUT   '); text('LATE  '); line('OT')
    line('-'.repeat(W))
  }

  stats.dailyData.forEach(day => {
    const d = formatDate(day.date) || `${String(day.dayNum).padStart(2,'0')}/${day.dayOfWeek}`
    if (!day.firstIn && !day.lastOut) {
      // Absent row: same column widths as normal rows, not hardcoded spaces
      line(`${d} ${'-'.padEnd(6)}${'-'.padEnd(6)}${'0'.padEnd(6)}0`)
    } else {
      const inT  = (day.firstIn  || '-').padEnd(6)
      const outT  = (day.lastOut  || '-').padEnd(6)
      const late = (day.lateMinutes > 0 ? `${minsToDisplay(day.lateMinutes)}` : '0').padEnd(6)
      const ot   = minsToDisplay(day.otMinutes)
      if (large) {
        line(`${d} ${inT}${outT}`)
        line(`     L:${(day.lateMinutes > 0 ? minsToDisplay(day.lateMinutes) : '0').padEnd(5)} OT:${ot}`)
      } else {
        line(`${d} ${inT}${outT}${late}${ot}`)
      }
    }
  })

  line('-'.repeat(W))
  line(`Hadir        : ${formatAttendance(stats.totalPresent)} hari`)
  line(`Absen        : ${formatAttendance(stats.totalAbsent)} hari`)
  line(`Tot.Terlambat: ${minsToDisplay(stats.totalLate)}`)
  line(`Tot.Lembur   : ${minsToDisplay(stats.totalOT)}`)
  center()
  line('='.repeat(W))
  line(new Date().toLocaleDateString('id-ID', { day:'2-digit', month:'2-digit', year:'numeric' }))

  push(0x1B, 0x64, 0x05) // feed 5 lines
  push(0x1D, 0x56, 0x00) // partial cut (supported by most 58mm printers)
  return new Uint8Array(bytes)
}

/** Separator job between receipts in a batch print: feed + cut. */
export function buildSeparator() {
  return new Uint8Array([0x1B, 0x64, 0x03, 0x1D, 0x56, 0x00])
}

/** Human-readable preview mirroring the ESC/POS output (normal font only). */
export function buildPreviewText(employee, stats) {
  const line = (s = '') => s + '\n'
  const W = 32
  let out = ''
  out += line('='.repeat(W))
  out += line(employee.name.toUpperCase())
  out += line(`Periode: ${employee.period}`)
  out += line('-'.repeat(W))
  out += line('TGL   IN    OUT   LATE  OT')
  out += line('-'.repeat(W))
  stats.dailyData.forEach(day => {
    const d = formatDate(day.date) || `${String(day.dayNum).padStart(2,'0')}/${day.dayOfWeek}`
    if (!day.firstIn && !day.lastOut) {
      out += line(`${d} ${'-'.padEnd(6)}${'-'.padEnd(6)}${'0'.padEnd(6)}0`)
    } else {
      const inT  = (day.firstIn  || '-').padEnd(6)
      const outT  = (day.lastOut  || '-').padEnd(6)
      const late = (day.lateMinutes > 0 ? `${minsToDisplay(day.lateMinutes)}` : '0').padEnd(6)
      const ot   = minsToDisplay(day.otMinutes)
      out += line(`${d} ${inT}${outT}${late}${ot}`)
    }
  })
  out += line('-'.repeat(W))
  out += line(`Hadir        : ${formatAttendance(stats.totalPresent)} hari`)
  out += line(`Absen        : ${formatAttendance(stats.totalAbsent)} hari`)
  out += line(`Tot.Terlambat: ${minsToDisplay(stats.totalLate)}`)
  out += line(`Tot.Lembur   : ${minsToDisplay(stats.totalOT)}`)
  out += line('='.repeat(W))
  return out
}

/* ── Rekap (summary of ALL employees) ─────────────────── */

const fitName = (name, max) => {
  const n = String(name)
  if (n.length <= max) return n.padEnd(max)
  return n.slice(0, max - 1) + '…'
}

const fitVal = (v, max) => String(v).slice(0, max).padEnd(max)

/** Compact a duration display string for a fixed-width column:
 *  "3j 56m" → "3j56", "25m" stays "25m", "12j 30m" → "12j30".
 *  Only the trailing unit letter is dropped when it does not fit. */
const fitMins = (display, max) => {
  let s = String(display)
  if (s === '0') return '0'.padEnd(max)
  s = s.replace('j ', 'j')              // "3j 56m" → "3j56m"
  if (s.length > max) s = s.replace(/m$/, '') // "3j56m" → "3j56"
  return s.slice(0, max).padEnd(max)
}

/** One rekap row. Column plan: NAME(11) HADIR(5) ABSN(4) TLB(6) OT(6) = 32. */
const rekapRow = (name, present, absent, late, ot) =>
  fitName(name, 11) +
  fitVal(present, 5) +
  fitVal(absent, 4) +
  fitMins(late, 6) +
  fitMins(ot, 6)

// Header: values shortened so adjacent headers don't merge ("HADIRABSN")
const REKAP_HEADER =
  'NAMA'.padEnd(11) + 'HDR'.padEnd(5) + 'ABS'.padEnd(4) + 'TLB'.padEnd(6) + 'OT'

/** ESC/POS receipt: one row per employee, totals at the bottom. */
export function buildRekapEscPos(employees, settings) {
  const W = 32
  const bytes = []
  const push  = (...b) => bytes.push(...b)
  const text  = (str) => {
    for (const ch of String(str)) {
      const c = ch.charCodeAt(0)
      bytes.push(c < 128 ? c : 0x3F)
    }
  }
  const line = (str = '') => { text(str); push(0x0A) }

  push(0x1B, 0x40)
  push(0x1B, 0x61, 0x01)   // center
  push(0x1B, 0x45, 0x01)   // bold
  line('REKAP ABSENSI')
  push(0x1B, 0x45, 0x00)
  const period = employees[0]?.period || ''
  if (period) line(`Periode: ${period}`)
  push(0x1B, 0x61, 0x00)   // left
  line('='.repeat(W))
  line(REKAP_HEADER)
  line('-'.repeat(W))

  let tP = 0, tA = 0, tL = 0, tO = 0
  employees.forEach(emp => {
    const s = calcStats(emp, settings)
    tP += s.totalPresent; tA += s.totalAbsent; tL += s.totalLate; tO += s.totalOT
    line(rekapRow(emp.name, formatAttendance(s.totalPresent), formatAttendance(s.totalAbsent), minsToDisplay(s.totalLate), minsToDisplay(s.totalOT)))
  })

  line('-'.repeat(W))
  line(`Total hadir : ${formatAttendance(tP)}`)
  line(`Total absen : ${formatAttendance(tA)}`)
  line(`Total tlb   : ${minsToDisplay(tL)}`)
  line(`Total OT    : ${minsToDisplay(tO)}`)
  push(0x1B, 0x61, 0x01)
  line('='.repeat(W))
  push(0x1B, 0x64, 0x05)
  push(0x1D, 0x56, 0x00)
  return new Uint8Array(bytes)
}

/** Human-readable rekap preview. */
export function buildRekapText(employees, settings) {
  const W = 32
  const line = (s = '') => s + '\n'
  let out = ''
  out += line('REKAP ABSENSI'.padStart(Math.floor((W + 13) / 2)))
  const period = employees[0]?.period || ''
  if (period) out += line(`Periode: ${period}`.padStart(Math.floor((W + period.length + 10) / 2)))
  out += line('='.repeat(W))
  out += line(REKAP_HEADER)
  out += line('-'.repeat(W))
  let tP = 0, tA = 0, tL = 0, tO = 0
  employees.forEach(emp => {
    const s = calcStats(emp, settings)
    tP += s.totalPresent; tA += s.totalAbsent; tL += s.totalLate; tO += s.totalOT
    out += line(rekapRow(emp.name, formatAttendance(s.totalPresent), formatAttendance(s.totalAbsent), minsToDisplay(s.totalLate), minsToDisplay(s.totalOT)))
  })
  out += line('-'.repeat(W))
  out += line(`Total hadir : ${formatAttendance(tP)}`)
  out += line(`Total absen : ${formatAttendance(tA)}`)
  out += line(`Total tlb   : ${minsToDisplay(tL)}`)
  out += line(`Total OT    : ${minsToDisplay(tO)}`)
  out += line('='.repeat(W))
  return out
}
