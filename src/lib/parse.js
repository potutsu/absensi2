// Attendance file / clipboard / OCR-text parsers.
// Three input layouts are supported:
//   1. "block"  — machine-exported sheet: one column-block per employee, ~15 cols wide
//   2. "raw"    — one row per punch event: No | DevId | UserId | UName | Verify | DateTime
//   3. OCR text — same as (2)/(1) after cleanup, handled through the paste path
import * as XLSX from 'xlsx'
import { parseLocalDate } from './time.js'

const PUNCH_RE = /^\d{2}:\d{2}/

/* ── helpers ────────────────────────────────────────── */

/** First/last of a day's raw punch slots → masuk / pulang / middlePunches. */
const splitPunches = (slots) => {
  const hasAbsence = slots.some(t => t.toLowerCase().includes('absence'))
  const valid = slots.filter(t => t && PUNCH_RE.test(t)).sort()
  return {
    masuk:         valid[0] || '',
    pulang:        valid.length > 1 ? valid[valid.length - 1] : '',
    middlePunches: valid.slice(1, -1),
    isAbsent:      hasAbsence || valid.length === 0,
  }
}

/** "01 Mo" day cell → { dayNum, dayOfWeek } */
const matchDayCell = (cell) => {
  const m = String(cell || '').trim().match(/^(\d{1,2})\s+(Su|Mo|Tu|We|Th|Fr|Sa)\b/)
  return m ? { dayNum: parseInt(m[1]), dayOfWeek: m[2] } : null
}

/** Scan header rows for a period string like "2026/03/09 ~ 2026/03/15". */
const findPeriod = (data, scanRows) => {
  let period = '', startDate = null
  for (const row of data.slice(0, scanRows)) {
    for (const cell of row) {
      if (typeof cell === 'string' && cell.includes('~')) {
        period = cell.trim()
        const m = period.match(/(\d{4})[\/\-](\d{2})[\/\-](\d{2})/)
        if (m) startDate = parseLocalDate(`${m[1]}-${m[2]}-${m[3]}`)
        break
      }
    }
    if (period) break
  }
  return { period, startDate }
}

/** True for cells like "2026/03/09 07:42" (raw punch evidence). */
const isDatetimeCell = (cell) => /\d{4}[\/\-]\d{2}[\/\-]\d{2}[\s T]+\d{2}:\d{2}/.test(String(cell))

/** True for a standalone date cell like "2026/03/09" (no time). */
const isDateOnlyCell = (cell) => /^\d{4}[\/\-]\d{2}[\/\-]\d{2}$/.test(String(cell).trim())

/** Build a Date for a day-of-month row given the period's start date. */
const dayDate = (startDate, dayNum) => {
  if (!startDate) return null
  const d = new Date(startDate)
  d.setDate(startDate.getDate() + dayNum - 1)
  return d
}

/** Collect the 6 configured punch slots of one employee block on one row. */
const collectSlots = (row, blockCol, s) => {
  const get = (off) => String(row[blockCol + parseInt(off)] || '').trim()
  return [get(s.amInOffset), get(s.amOutOffset), get(s.pmInOffset), get(s.pmOutOffset), get(s.otInOffset), get(s.otOutOffset)]
}

/** Extract employee blocks (shared by sheet parsing and pasted block text). */
export function parseBlocks(data, s) {
  const { period, startDate } = findPeriod(data, 8)

  const bw     = parseInt(s.blockWidth)
  const nRow   = parseInt(s.nameRow)
  const nOff   = parseInt(s.nameOffset)
  const idRow  = parseInt(s.idRow)
  const idOff  = parseInt(s.idOffset)
  const dStart = parseInt(s.dataStartRow)

  const employees = []
  let blockCol = 0, attempts = 0
  const rowLen = () => Math.max(...data.map(r => r.length))

  // Loop guard only: a sheet is ~1600 columns wide at most (Excel max is
  // 16384), so cap attempts well above any real sheet while keeping the
  // loop finite. Blocks are counted, not capped — a 130-employee export
  // must yield all 130 employees.
  const MAX_ATTEMPTS = 2000

  while (attempts < MAX_ATTEMPTS && blockCol <= rowLen() + bw) {
    attempts++
    const nameVal = String(data[nRow]?.[blockCol + nOff] || '').trim()
    if (!nameVal || nameVal === 'Name' || nameVal === 'Dept.') {
      blockCol += bw
      continue
    }

    const idVal = String(data[idRow]?.[blockCol + idOff] || '').trim()
    const days  = []

    for (let r = dStart; r < data.length; r++) {
      const day = matchDayCell(data[r][blockCol])
      if (!day) continue
      if (day.dayOfWeek === 'Su') continue
      if (day.dayOfWeek === 'Sa' && !s.includeSaturday) continue

      const { masuk, pulang, middlePunches, isAbsent } = splitPunches(collectSlots(data[r], blockCol, s))
      days.push({
        dayNum: day.dayNum, dayOfWeek: day.dayOfWeek,
        date: dayDate(startDate, day.dayNum),
        masuk, pulang, middlePunches, isAbsent,
      })
    }

    employees.push({ name: nameVal, id: idVal, period, startDate, days })
    blockCol += bw
  }

  if (employees.length === 0) {
    throw new Error('Format blok tidak terdeteksi. Coba format raw punch atau sesuaikan pengaturan kolom.')
  }
  return employees
}

/** Parse the raw-punch layout (each row = one punch event). */
export function parseRaw(data) {
  let headerIdx = 0
  const headerHints = /^(no\.?|id|name|uname|datetime|date|time|verify|devid|userid)/i
  for (let r = 0; r < Math.min(8, data.length); r++) {
    const hits = data[r].filter(c => headerHints.test(String(c).trim())).length
    if (hits >= 2) { headerIdx = r; break }
  }

  // Detect column positions from DATA rows (immune to header padding tabs)
  const dtScanRE = /^(\d{4}[\/\-]\d{2}[\/\-]\d{2})\s+(\d{2}:\d{2})/
  // Names may contain diacritics, "Bpk.", "Siti Aminah binti Ali" — accept
  // any letters (incl. accents) plus spaces/'/-/., minimum 2 chars.
  const nameRE = /^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F\s'\-\.]{1,40}$/
  let cols = {}

  for (let r = headerIdx + 1; r < Math.min(headerIdx + 15, data.length); r++) {
    const row = data[r]
    const dtCol = row.findIndex(c => dtScanRE.test(String(c).trim()))
    if (dtCol < 0) continue
    let nameCol = -1
    for (let c = dtCol - 1; c >= 0; c--) {
      const val = String(row[c]).trim()
      if (val && nameRE.test(val) && !/^\d+$/.test(val)) { nameCol = c; break }
    }
    if (nameCol >= 0) {
      cols = { name: nameCol, datetime: dtCol }
      break
    }
  }

  // Fallback: header-based detection
  if (!cols.datetime) {
    const heuristics = {
      name:     /^(name|uname|u\.?name|nama)$/i,
      datetime: /^(date\s*[-\/]?\s*time|datetime|tanggal\s*jam)$/i,
      date:     /^(date|tanggal)$/i,
      time:     /^(time|jam)$/i,
    }
    const hRow = data[headerIdx].map(c => String(c).toLowerCase().trim())
    hRow.forEach((cell, i) => {
      if (heuristics.name.test(cell))     cols.name     = i
      if (heuristics.datetime.test(cell)) cols.datetime = i
      if (heuristics.date.test(cell))     cols.date     = i
      if (heuristics.time.test(cell))     cols.time     = i
    })
  }

  // Last resort defaults
  if (cols.name === undefined) cols = { id: 0, name: 1, date: 2, time: 3 }

  const timeRE   = /(\d{2}:\d{2})/
  const dtFullRE = /(\d{4}[\/\-]\d{2}[\/\-]\d{2})\s+(\d{2}:\d{2})/

  const punchMap = {}
  let minDate = null, maxDate = null

  for (let r = headerIdx + 1; r < data.length; r++) {
    const row  = data[r]
    const name = String(row[cols.name] || '').trim().replace(/\s+/g, ' ')
    if (!name || /^\d+$/.test(name) || name.toLowerCase() === 'name' || name.toLowerCase() === 'uname') continue

    let dateStr = '', timeStr = ''
    if (cols.datetime !== undefined) {
      const dt = String(row[cols.datetime] || '')
      const fullMatch = dt.match(dtFullRE)
      if (fullMatch) {
        dateStr = fullMatch[1]
        timeStr = fullMatch[2]
      } else {
        const tm = dt.match(timeRE)
        timeStr = tm ? tm[1] : ''
        dateStr = dt.split(/\s+/)[0] || ''
      }
    } else {
      dateStr = String(row[cols.date] || '').trim()
      const tm = String(row[cols.time] || '').match(timeRE)
      timeStr = tm ? tm[1] : ''
    }

    if (!timeStr || !dateStr) continue

    const dateObj = parseLocalDate(dateStr)
    if (!dateObj) continue
    if (!minDate || dateObj < minDate) minDate = dateObj
    if (!maxDate || dateObj > maxDate) maxDate = dateObj

    const dateKey = dateStr.replace(/\//g, '-')
    if (!punchMap[name]) punchMap[name] = {}
    if (!punchMap[name][dateKey]) punchMap[name][dateKey] = []
    punchMap[name][dateKey].push(timeStr)
  }

  if (Object.keys(punchMap).length === 0) {
    const diagRow = data[headerIdx + 1] || []
    const diagInfo = `cols=${JSON.stringify(cols)} | row1=[${diagRow.slice(0,8).map(c=>String(c).trim().slice(0,15)).join(' | ')}]`
    throw new Error(`Tidak ada data absen ditemukan. Pastikan kolom Name dan Time tersedia.\nDiagnostik: ${diagInfo}`)
  }

  const periodStr = minDate && maxDate
    ? `${minDate.toLocaleDateString('id-ID')} ~ ${maxDate.toLocaleDateString('id-ID')}`
    : ''

  return Object.entries(punchMap).map(([name, dateMap]) => {
    const days = Object.entries(dateMap).map(([dateStr, punches]) => {
      const sorted = [...punches].sort()
      const date   = parseLocalDate(dateStr)
      const dow    = ['Su','Mo','Tu','We','Th','Fr','Sa'][date.getDay()]
      return {
        dayNum:       date.getDate(),
        dayOfWeek:    dow,
        date,
        masuk:        sorted[0] || '',
        pulang:       sorted.length > 1 ? sorted[sorted.length - 1] : '',
        middlePunches: sorted.slice(1, -1),
        isAbsent:     false,
      }
    }).sort((a, b) => a.date - b.date)

    return { name, id: '', period: periodStr, startDate: minDate, days }
  })
}

/** Excel workbook (from XLSX.read) → employees, using sheet N from settings. */
export function parseWorkbook(wb, s) {
  const idx = parseInt(s.sheetIndex)
  const sheetName = wb.SheetNames[idx]
  if (!sheetName) {
    throw new Error(`Sheet ke-${idx+1} tidak ditemukan. File ini hanya punya ${wb.SheetNames.length} sheet.`)
  }
  const sheet = wb.Sheets[sheetName]
  const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
  const employees = parseBlocks(data, s)
  return employees
}

/** Detect layout: 'block' (per-employee columns) or 'raw' (punch rows). */
export function detectFormat(data) {
  // A row whose cells include a date+time combo (e.g. "2026/03/09 07:42")
  // is a raw punch row. A date WITHOUT a time (e.g. the period header
  // "2026/03/09 ~ 2026/03/15") is block-sheet furniture, not a punch.
  let dtMatches = 0
  for (const row of data.slice(0, 20)) {
    if (row.some(isDatetimeCell)) { dtMatches++; continue }
  }
  if (dtMatches >= 2) return 'raw'

  const dayPattern = /^(\d{1,2})\s+(Su|Mo|Tu|We|Th|Fr|Sa)$/
  let dayMatches = 0, maxCols = 0
  for (const row of data) {
    if (row.length > maxCols) maxCols = row.length
    if (dayPattern.test(String(row[0] || ''))) dayMatches++
  }
  if (dayMatches >= 3 && maxCols >= 10) return 'block'

  const timePattern = /^\d{2}:\d{2}(:\d{2})?$/
  let timeMatches = 0
  for (const row of data.slice(1, 20)) {
    if (row.some(c => timePattern.test(String(c)))) { timeMatches++; continue }
  }
  if (timeMatches >= 2) return 'raw'

  return 'block'
}

/** TSV/clipboard text → 2D array. Handles tab-separated OR multi-space (tabs lost by txt viewers). */
export function tsvTo2D(text) {
  const lines = text.split('\n').map(l => l.replace(/\r/g, ''))
  if (lines.some(l => l.includes('\t'))) {
    return lines.map(row => row.split('\t').map(c => c.trim()))
  }
  // No tabs: split on 2+ consecutive spaces
  return lines.map(row => {
    if (!row.trim()) return ['']
    const cols = row.split(/  +/).map(c => c.trim()).filter(c => c.length > 0)
    // Rejoin date + time that got split: "2026/03/09" + "08:42:00"
    const rejoined = []
    for (let i = 0; i < cols.length; i++) {
      if (
        /^\d{4}[\/\-]\d{2}[\/\-]\d{2}$/.test(cols[i]) &&
        i + 1 < cols.length &&
        /^\d{2}:\d{2}/.test(cols[i + 1])
      ) {
        rejoined.push(cols[i] + ' ' + cols[i + 1])
        i++
      } else {
        rejoined.push(cols[i])
      }
    }
    return rejoined
  })
}

/** Main paste entry point — auto-detects format. */
export function parsePaste(text, settings) {
  const data = tsvTo2D(text.trim())
  if (data.length < 3) throw new Error('Data terlalu sedikit. Pastikan sudah menyalin seluruh tabel.')
  const format = detectFormat(data)
  if (format === 'block') return { employees: parseBlocks(data, settings), format: 'block' }
  return { employees: parseRaw(data), format: 'raw' }
}
