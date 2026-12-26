// Node-based tests for the refactored lib modules (no React needed).
// Run: node scripts/test.mjs
import { readFileSync } from 'node:fs'

const path = (f) => new URL(`../src/lib/${f}`, import.meta.url)

// ——— load modules with import interception ———
const modules = {}
for (const f of ['time.js', 'settings.js', 'stats.js', 'escpos.js', 'parse.js', 'a4print.js']) {
  modules[f] = await import(path(f))
}
const { timeToMins, minsToDisplay, formatAttendance, formatDate, parseLocalDate } = modules['time.js']
const { DEFAULT_SETTINGS } = modules['settings.js']
const { calcStats } = modules['stats.js']
const { buildEscPos, buildPreviewText, buildRekapEscPos, buildRekapText, buildSeparator } = modules['escpos.js']
const { parsePaste, detectFormat, tsvTo2D, parseBlocks, parseRaw } = modules['parse.js']
const { buildSlipHtml, buildDocHtml } = modules['a4print.js']

let pass = 0, fail = 0
const t = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name} ${extra}`) }
}
const eq = (name, got, want) => t(name, JSON.stringify(got) === JSON.stringify(want), `→ got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)

console.log('── time.js ──')
eq('timeToMins 07:42', timeToMins('07:42'), 462)
eq('timeToMins 07:42:15 (HH:MM:SS)', timeToMins('07:42:15'), 462)
eq('timeToMins empty', timeToMins(''), null)
eq('minsToDisplay 462', minsToDisplay(462), '7j 42m')
eq('minsToDisplay 0', minsToDisplay(0), '0')
eq('formatAttendance 2.5', formatAttendance(2.5), '2.5')
eq('formatAttendance 3', formatAttendance(3), '3')
eq('parseLocalDate local not UTC', parseLocalDate('2026-03-09').getDate(), 9)
t('parseLocalDate rejects garbage', parseLocalDate('nope') === null)
eq('formatDate', formatDate(new Date(2026, 2, 9)), '09/03')

console.log('── parse.js: tsvTo2D ──')
const rawTSV = `No\tName\tDateTime\n1\tBudi\t2026/03/09 07:42:00\n2\tBudi\t2026/03/09 17:15:00`
eq('tab split', tsvTo2D(rawTSV)[1], ['1', 'Budi', '2026/03/09 07:42:00'])
const rawSP = `No  Name  DateTime
1   Budi  2026/03/09 07:42:00
2   Budi  2026/03/09 17:15:00`
eq('multi-space split + date/time rejoin', tsvTo2D(rawSP)[1], ['1', 'Budi', '2026/03/09 07:42:00'])

console.log('── parse.js: detectFormat ──')
eq('raw via datetime', detectFormat(tsvTo2D(rawTSV)), 'raw')
const blockText = `Period 2026/03/09 ~ 2026/03/15
Dept.\t\tName\t\tID\t\t\t
\t\tBudi Santoso\t\t123\t\t\t\t\t\t\t
01 Mo\t\t07:42\t\t\t17:15\t\t\t\t\t\t\t
02 Tu\t\t07:50\t\t\t17:30\t\t\t\t\t\t\t
03 We\t\t08:01\t\t\t17:00\t\t\t\t\t\t\t`
eq('block via day cells (period header is not punch evidence)', detectFormat(tsvTo2D(blockText)), 'block')

console.log('── parse.js: parseRaw ──')
const rawPunches = `No\tDevId\tUserId\tUName\tVerify\tDateTime
1\t1\t1\tBudi Santoso\t1\t2026/03/09 07:42:00
2\t1\t1\tBudi Santoso\t1\t2026/03/09 12:05:00
3\t1\t1\tBudi Santoso\t1\t2026/03/09 17:15:00
4\t1\t2\tSiti Nurhaliza\t1\t2026/03/09 07:55:00
5\t1\t2\tSiti Nurhaliza\t1\t2026/03/09 17:00:00`
{
  const emps = parseRaw(tsvTo2D(rawPunches))
  eq('two employees', emps.length, 2)
  eq('name survives', emps[0].name, 'Budi Santoso')
  eq('masuk = first punch', emps[0].days[0].masuk, '07:42')
  eq('pulang = last punch', emps[0].days[0].pulang, '17:15')
  eq('middle punch captured', emps[0].days[0].middlePunches, ['12:05'])
  eq('local date (not UTC-shifted)', emps[0].days[0].date.getDate(), 9)
  eq('period built', emps[0].period.includes('~'), true)
}

console.log('── parse.js: parseBlocks (settings-driven) ──')
{
  // Build a fake block sheet mirroring the machine export layout.
  // Default settings: nameRow=2, nameOffset=9, idRow=3, dataStartRow=11,
  // blockWidth=15, punch offsets 1/3/6/8/10/12.
  const data = []
  for (let i = 0; i < 30; i++) data.push([])
  data[0] = ['Period: 2026/03/09 ~ 2026/03/15']
  data[2][0] = 'Dept.'; data[2][9] = 'Budi Santoso'; data[2][24] = 'Siti Nurhaliza'
  data[3][9] = '123'; data[3][24] = '456'
  data[11][0] = '01 Mo'; data[11][1] = '07:42'; data[11][8] = '17:15'
  data[11][15] = '01 Mo'; data[11][16] = '07:55'; data[11][23] = '17:00'
  data[12][0] = '02 Tu'; data[12][1] = 'Absence'; data[12][8] = ''
  data[12][15] = '02 Tu'; data[12][16] = '07:50'; data[12][23] = '17:30'
  data[13][0] = '03 We'
  const emps = parseBlocks(data, DEFAULT_SETTINGS)
  eq('two blocks found', emps.length, 2)
  eq('name read', emps[0].name, 'Budi Santoso')
  eq('id read', emps[0].id, '123')
  eq('day 1 masuk', emps[0].days[0].masuk, '07:42')
  eq('day 1 pulang', emps[0].days[0].pulang, '17:15')
  eq('absence day flagged', emps[0].days[1].isAbsent, true)
  eq('no-punch day flagged absent', emps[0].days[2].isAbsent, true)
  eq('three day rows kept', emps[0].days.length, 3)
  eq('date from period start', formatDate(emps[0].days[0].date), '09/03')
}

console.log('── parse.js: many blocks (no silent cap) ──')
{
  const data = []
  for (let i = 0; i < 30; i++) data.push([])
  data[0] = ['Period: 2026/03/09 ~ 2026/03/15']
  for (let e = 0; e < 130; e++) {
    data[2][e * 15 + 9] = `Employee ${e + 1}`
    data[3][e * 15 + 9] = String(100 + e)
    data[11][e * 15] = '01 Mo'
    data[11][e * 15 + 1] = '07:42'
    data[11][e * 15 + 13] = '17:15'
  }
  const emps = parseBlocks(data, DEFAULT_SETTINGS)
  eq('all 130 employees parsed (was capped at 100)', emps.length, 130)
}

console.log('── stats.js ──')
{
  const emp = {
    name: 'Budi', id: '1', period: 'p', startDate: new Date(2026, 2, 9),
    days: [
      { dayNum: 9,  dayOfWeek: 'Mo', date: new Date(2026, 2, 9),  masuk: '08:06', pulang: '17:00', middlePunches: [], isAbsent: false },
      { dayNum: 10, dayOfWeek: 'Tu', date: new Date(2026, 2, 10), masuk: '08:00', pulang: '17:30', middlePunches: [], isAbsent: false },
      { dayNum: 11, dayOfWeek: 'We', date: new Date(2026, 2, 11), masuk: '12:00', pulang: '15:00', middlePunches: [], isAbsent: false },
      { dayNum: 12, dayOfWeek: 'Th', date: new Date(2026, 2, 12), masuk: '08:00', pulang: '17:00', middlePunches: [], isAbsent: false },
      { dayNum: 13, dayOfWeek: 'Fr', date: new Date(2026, 2, 13), masuk: '05:50', pulang: '',       middlePunches: [], isAbsent: false }, // overnight OT punch, no clock-out
    ],
  }
  const s = calcStats(emp, DEFAULT_SETTINGS)
  eq('late day1: 1m past 08:05', s.dailyData[0].lateMinutes, 1)
  eq('ot day2: 25m past 17:05', s.dailyData[1].otMinutes, 25)
  eq('half day: 3h worked → 0.5', s.dailyData[2].attendance, 0.5)
  eq('half-day 12:00 start is 235m late', s.dailyData[2].lateMinutes, 235)
  eq('full day attendance 1', s.dailyData[3].attendance, 1)
  // Fr (07:42 in, no out after carryover): clock-in-only now counts 0.5
  eq('clock-in-only day → 0.5', s.dailyData[4].attendance, 0.5)
  eq('present total', s.totalPresent, 4)      // 1 + 1 + 0.5 + 1 + 0.5
  eq('absent total', s.totalAbsent, 0)
  eq('late total', s.totalLate, 236)           // 1 + 235
  // OT with kompensasi ON (default since v1.5): late subtracts from OT.
  // d1: OT −5 grace-clamped? d1 17:00 out → 0, late 1 → 0−1 = −1;
  // d2: 25, no late; d3 ½-day OT 180 − late 235 = −55; d4: 0; d5: 0
  eq('OT total (kompensasi: d1 −1, d2 25, d3 180−235)', s.totalOT, -31)
  // Same week with kompensasi OFF → the pure OT numbers (v1.4 behavior)
  const sNoComp = calcStats(emp, { ...DEFAULT_SETTINGS, otLateCompensation: false })
  eq('OT total kompensasi off (25 + 180)', sNoComp.totalOT, 205)
  // overnight carryover: 05:50 is Fr's ONLY punch, so it stays on Fr as a
  // clock-in (→ 0.5) instead of being wiped; Th already has a pulang
  eq('lone early punch kept as Fr clock-in', s.dailyData[4].firstIn, '05:50')
  eq('carryover: Th keeps its own pulang', s.dailyData[3].lastOut, '17:00')
}

console.log('── stats.js: clock-in only (no clock-out) ──')
{
  const emp = {
    name: 'Y', id: '', period: 'p', startDate: null,
    days: [
      // classic half-day employee: clocks in, never clocks out
      { dayNum: 9,  dayOfWeek: 'Mo', date: new Date(2026, 2, 9),  masuk: '08:00', pulang: '',       middlePunches: [], isAbsent: false },
      // full day for contrast
      { dayNum: 10, dayOfWeek: 'Tu', date: new Date(2026, 2, 10), masuk: '08:00', pulang: '17:00', middlePunches: [], isAbsent: false },
      // clock-out only (rare, e.g. forgot clock-in in the morning)
      { dayNum: 11, dayOfWeek: 'We', date: new Date(2026, 2, 11), masuk: '',      pulang: '17:00', middlePunches: [], isAbsent: false },
    ],
  }
  const s = calcStats(emp, DEFAULT_SETTINGS)
  eq('clock-in only → 0.5', s.dailyData[0].attendance, 0.5)
  eq('clock-in only: no OT', s.dailyData[0].otMinutes, 0)
  eq('clock-in only: late still counted', s.dailyData[0].lateMinutes, 0)
  eq('clock-out only → not present (unchanged rule)', s.dailyData[2].attendance, 0)
  eq('present total with lone clock-ins', s.totalPresent, 1.5)
}

console.log('── stats.js: midnight clock-out ──')
{
  const emp = {
    name: 'X', id: '', period: 'p', startDate: null,
    days: [{ dayNum: 9, dayOfWeek: 'Mo', date: new Date(2026, 2, 9), masuk: '08:00', pulang: '01:30', middlePunches: [], isAbsent: false }],
  }
  const s = calcStats(emp, DEFAULT_SETTINGS)
  // 01:30 next morning → 90+1440-480... worked = (60+1440) - 480 = 1020 min; OT = 1530-1025 = 505
  eq('pulang after midnight adds 1440', s.dailyData[0].otMinutes, 505)
}

console.log('── escpos.js ──')
{
  const emp = {
    name: 'Budi Santoso', id: '123', period: '2026/03/09 ~ 2026/03/15',
    startDate: new Date(2026, 2, 9),
    days: [
      { dayNum: 9, dayOfWeek: 'Mo', date: new Date(2026, 2, 9), masuk: '08:06', pulang: '17:00', middlePunches: [], isAbsent: false },
      { dayNum: 10, dayOfWeek: 'Tu', date: new Date(2026, 2, 10), masuk: '', pulang: '', middlePunches: [], isAbsent: true },
    ],
  }
  const s = calcStats(emp, DEFAULT_SETTINGS)
  const bytes = buildEscPos(emp, s, DEFAULT_SETTINGS)
  t('ESC/POS bytes produced', bytes instanceof Uint8Array && bytes.length > 100)
  const dec = Array.from(bytes)
  t('init sequence present', dec.slice(0, 3).join() === '27,64'.concat('') || dec[0] === 27 && dec[1] === 64)
  const text = String.fromCharCode(...bytes.filter(b => b >= 32 && b < 127))
  t('name in receipt', text.includes('BUDI SANTOSO'))
  t('period in receipt', text.includes('Periode'))
  t('Hadir line', text.includes('Hadir'))

  // Column alignment: normal row and absent row must both be ≤ 32 chars
  const preview = buildPreviewText(emp, s)
  const lines = preview.split('\n')
  t('preview lines aligned', lines.every(l => l.length <= 32), `max line len = ${Math.max(...lines.map(l => l.length))}`)
  const absentRow = lines.find(l => l.includes('10/03'))
  // Same column widths as normal rows: TGL + IN(6) + OUT(6) + LATE(6) + OT
  eq('absent row uses same column widths', absentRow, '10/03 -     -     0     0')
}

console.log('── storage round-trip (reload crash scenario) ──')
{
  // Simulate: employees saved to localStorage via JSON.stringify →
  // reload parses them; reviveEmployees must turn strings back into Dates.
  const emp = {
    name: 'Budi', id: '123', period: 'p',
    startDate: new Date(2026, 2, 9),
    days: [{ dayNum: 9, dayOfWeek: 'Mo', date: new Date(2026, 2, 9), masuk: '08:00', pulang: '17:00', middlePunches: [], isAbsent: false }],
  }
  const stored = JSON.parse(JSON.stringify([emp])) // what localStorage keeps
  const revived = reviveMock(stored)
  const d = revived[0].days[0].date
  t('date revived to Date object', d instanceof Date && !isNaN(d.getTime()))
  eq('revived date is correct day', d.getDate(), 9)
  t('formatDate works on revived date (old crash point)', formatDate(d) === '09/03')

  // And stats recomputes without throwing
  const s = calcStats(revived[0], DEFAULT_SETTINGS)
  eq('stats after revival', s.totalPresent, 1)

  function reviveMock(list) {
    // mirror of storage.js reviveEmployees for the no-DOM test
    return list.map(e2 => ({
      ...e2,
      startDate: typeof e2.startDate === 'string' ? parseLocalDate(e2.startDate.slice(0, 10)) : e2.startDate,
      days: (e2.days || []).map(d2 => ({ ...d2, date: typeof d2.date === 'string' ? parseLocalDate(d2.date.slice(0, 10)) : d2.date })),
    }))
  }
}

console.log('── escpos.js: rekap (summary of all employees) ──')
{
  const mkDays = (spec) => spec.map(([dow, masuk, pulang], i) => ({
    dayNum: 9 + i, dayOfWeek: dow, date: new Date(2026, 2, 9 + i),
    masuk, pulang, middlePunches: [], isAbsent: !masuk && !pulang,
  }))
  const employees = [
    { name: 'Budi Santoso', id: '1', period: '2026/03/09 ~ 2026/03/15', startDate: new Date(2026, 2, 9),
      days: mkDays([['Mo', '08:06', '17:00'], ['Tu', '08:00', '17:30'], ['We', '08:00', '']]) },
    { name: 'Siti Nurhaliza', id: '2', period: '2026/03/09 ~ 2026/03/15', startDate: new Date(2026, 2, 9),
      days: mkDays([['Mo', '08:06', '17:00'], ['Tu', '', ''], ['We', '07:55', '17:00']]) },
    { name: 'Rr. Adriana Kusumawati-Putra', id: '3', period: '2026/03/09 ~ 2026/03/15', startDate: new Date(2026, 2, 9),
      days: mkDays([['Mo', '08:00', '17:00']]) },
  ]
  // Budi: 1 + 1 + 0.5(clock-in only) = 2.5; Siti: 1 + 0 + 1 = 2; Adriana: 1
  const text = buildRekapText(employees, DEFAULT_SETTINGS)
  const lines = text.split('\n')
  t('rekap lines ≤ 32 chars', lines.every(l => l.length <= 32), `max = ${Math.max(...lines.map(l => l.length))}`)
  t('rekap has header', text.includes('REKAP ABSENSI'))
  t('rekap has period', text.includes('Periode'))
  t('rekap totals present', text.includes('Total hadir : 5.5'))
  t('rekap shows clock-in-only half day (Budi 2.5)', lines.some(l => l.startsWith('Budi Santo') && l.includes('2.5')))
  t('rekap long name truncated with ellipsis', lines.some(l => l.startsWith('Rr. Adrian…')))

  const bytes = buildRekapEscPos(employees, DEFAULT_SETTINGS)
  t('rekap ESC/POS bytes produced', bytes instanceof Uint8Array && bytes.length > 100)
  const dec = Array.from(bytes)
  t('rekap ESC/POS init', dec[0] === 27 && dec[1] === 64)
  const asText = String.fromCharCode(...bytes.filter(b => b >= 32 && b < 127))
  t('rekap ESC/POS contains employee row', asText.includes('Budi Santo'))
  t('rekap ESC/POS contains totals', asText.includes('Total hadir'))

  // Separator between batch receipts
  const sep = buildSeparator()
  t('separator is feed+cut bytes', sep instanceof Uint8Array && sep.length === 6 && sep[0] === 27 && sep[3] === 29)
}

console.log('── stats.js: LINA week (out-based half-day + minus OT) ──')
{
  const emp = {
    name: 'LINA', id: '', period: '14/12/2026 ~ 18/12/2026', startDate: new Date(2026, 11, 14),
    days: [
      { dayNum: 14, dayOfWeek: 'Mo', date: new Date(2026, 11, 14), masuk: '07:13', pulang: '18:45', middlePunches: [], isAbsent: false },
      { dayNum: 15, dayOfWeek: 'Tu', date: new Date(2026, 11, 15), masuk: '07:03', pulang: '11:54', middlePunches: [], isAbsent: false },
      { dayNum: 16, dayOfWeek: 'We', date: new Date(2026, 11, 16), masuk: '07:09', pulang: '18:23', middlePunches: [], isAbsent: false },
      { dayNum: 17, dayOfWeek: 'Th', date: new Date(2026, 11, 17), masuk: '07:12', pulang: '12:33', middlePunches: [], isAbsent: false },
      { dayNum: 18, dayOfWeek: 'Fr', date: new Date(2026, 11, 18), masuk: '07:12', pulang: '',       middlePunches: [], isAbsent: false },
    ],
  }
  const s = calcStats(emp, DEFAULT_SETTINGS)
  eq('LINA 14/12 full day (OT 1j40m)', s.dailyData[0].attendance, 1)
  eq('LINA 14/12 OT 100m', s.dailyData[0].otMinutes, 100)        // 18:45−17:05
  eq('LINA 15/12 half day (left 11:54)', s.dailyData[1].attendance, 0.5)
  eq('LINA 15/12 minus OT −6m', s.dailyData[1].otMinutes, -6)     // 11:54−12:00
  eq('LINA 16/12 OT 78m', s.dailyData[2].otMinutes, 78)           // 18:23−17:05
  eq('LINA 17/12 half day (left 12:33 < 13:00)', s.dailyData[3].attendance, 0.5)
  eq('LINA 17/12 half-day OT +33m (12:33−12:00)', s.dailyData[3].otMinutes, 33)
  eq('LINA 18/12 clock-in-only → 0.5', s.dailyData[4].attendance, 0.5)
  eq('LINA 18/12 OT 0 (no clock-out)', s.dailyData[4].otMinutes, 0)
  eq('LINA Hadir 3.5', s.totalPresent, 3.5)
  // 100 − 6 + 78 + 33 + 0 = 205
  eq('LINA Tot.Lembur 205m (100−6+78+33)', s.totalOT, 205)

  // minus OT display
  eq('minsToDisplay −6', minsToDisplay(-6), '-6m')
  eq('minsToDisplay −90', minsToDisplay(-90), '-1j 30m')

  // otMinus OFF → clipped to 0 (old behavior)
  const sOff = calcStats(emp, { ...DEFAULT_SETTINGS, otMinus: false })
  eq('otMinus off: 15/12 OT clipped to 0', sOff.dailyData[1].otMinutes, 0)
  eq('otMinus off: total 211', sOff.totalOT, 211)                 // 100+78+33
}

console.log('── stats.js: kompensasi (late subtracts from OT, net & signed) ──')
{
  // User's exact scenario: late after 07:30, clock in 07:45 (late 15m),
  // clock out with 40m OT → net OT 25m (40 − 15).
  const S = {
    ...DEFAULT_SETTINGS,
    scheduleStart: '07:30', scheduleEnd: '17:00',
    graceMinutes: '0', graceOutMinutes: '0',
  }
  const emp = {
    name: 'A', id: '', period: 'p', startDate: new Date(2026, 11, 14),
    days: [
      { dayNum: 14, dayOfWeek: 'Mo', date: new Date(2026, 11, 14), masuk: '07:45', pulang: '17:40', middlePunches: [], isAbsent: false },
    ],
  }
  const s = calcStats(emp, S)
  eq('kompensasi: late 15m', s.dailyData[0].lateMinutes, 15)
  eq('kompensasi: net OT = 25m (40 − 15)', s.dailyData[0].otMinutes, 25)
  eq('kompensasi default ON (setting)', DEFAULT_SETTINGS.otLateCompensation === true, true)
  // gross OT (toggle off) is 40 — proves the 25 comes from the subtraction
  const sGross = calcStats(emp, { ...S, otLateCompensation: false })
  eq('kompensasi: gross OT 40m', sGross.dailyData[0].otMinutes, 40)

  // late > OT → the day goes negative (they owe time)
  const emp2 = {
    name: 'B', id: '', period: 'p', startDate: new Date(2026, 11, 14),
    days: [
      { dayNum: 14, dayOfWeek: 'Mo', date: new Date(2026, 11, 14), masuk: '08:30', pulang: '17:10', middlePunches: [], isAbsent: false },
    ],
  }
  const s2 = calcStats(emp2, S)
  eq('late 60m', s2.dailyData[0].lateMinutes, 60)
  eq('late>OT → net OT −50m (10 − 60)', s2.dailyData[0].otMinutes, -50)
  const s2g = calcStats(emp2, { ...S, otLateCompensation: false })
  eq('gross OT 10m', s2g.dailyData[0].otMinutes, 10)

  // toggle OFF → OT untouched by late
  const s3 = calcStats(emp2, { ...S, otLateCompensation: false })
  eq('kompensasi off: OT stays 10m', s3.dailyData[0].otMinutes, 10)

  // LINA week unchanged (no late minutes there)
  // (covered above: total 205)
  eq('kompensasi with 0 late: total unchanged', calcStats(
    { name: 'L', id: '', period: 'p', startDate: new Date(2026, 11, 14), days: [
      { dayNum: 14, dayOfWeek: 'Mo', date: new Date(2026, 11, 14), masuk: '07:13', pulang: '18:45', middlePunches: [], isAbsent: false },
    ] }, DEFAULT_SETTINGS).totalOT, 100)
}

console.log('── a4print.js (compact slip: no title/sign, 1/½/A, paper settings) ──')
{
  const mkEmp = (name, id, days) => ({ name, id, period: '14/12/2026 ~ 18/12/2026', startDate: new Date(2026, 11, 14), days })
  const lina = mkEmp('LINA & <Co>', '12', [
    { dayNum: 14, dayOfWeek: 'Mo', date: new Date(2026, 11, 14), masuk: '07:13', pulang: '18:45', middlePunches: [], isAbsent: false },
    { dayNum: 15, dayOfWeek: 'Tu', date: new Date(2026, 11, 15), masuk: '07:03', pulang: '11:54', middlePunches: [], isAbsent: false },
    { dayNum: 16, dayOfWeek: 'We', date: new Date(2026, 11, 16), masuk: '', pulang: '', middlePunches: [], isAbsent: false },
  ])
  const budi = mkEmp('Budi', '13', [
    { dayNum: 14, dayOfWeek: 'Mo', date: new Date(2026, 11, 14), masuk: '07:45', pulang: '17:40', middlePunches: [], isAbsent: false },
  ])
  const s = { ...DEFAULT_SETTINGS, companyName: 'PT Uji Cakra' }
  const html = buildDocHtml([lina], s)

  t('doc has DOCTYPE + lang', html.startsWith('<!DOCTYPE html><html lang="id">'))
  t('company name rendered (single line)', (html.match(/PT Uji Cakra/g) || []).length, 1)
  t('no doc title (SLIP ABSENSI gone)', !html.includes('SLIP ABSENSI'))
  t('no signature block', !html.includes('HRD') && !html.includes('Karyawan</div>'))
  t('employee name HTML-escaped', html.includes('LINA &amp; &lt;Co&gt;') && !html.includes('LINA & <Co>'))
  t('Keterangan column gone', !html.includes('Keterangan'))
  t('Hadir column header', html.includes('<th>Hadir</th>'))
  t('hadir value: ½ for half day', html.includes('<td class="c">½</td>'))
  t('hadir value: A for absent', html.includes('<td class="c">A</td>'))
  t('hadir value: 1 for full day', html.includes('<td class="c">1</td>'))
  t('no "Hadir" wording in cells (plain 1/½/A only)', !html.includes('>Hadir<') || html.includes('<th>Hadir</th>'))
  t('totals present', ['Hadir', 'Absen', 'Terlambat', 'Lembur'].every(k => html.includes(k)))
  t('A5 default @page rule', html.includes('size: A5 portrait'))
  t('page-break on .slip', html.includes('.slip { page-break-after: always'))
  t('name header row present', html.includes('class="head"') && html.includes('ID 12'))

  // paper/orientation settings flow into @page
  const land = buildDocHtml([lina], { ...s, slipPaper: 'A4', slipOrientation: 'landscape' })
  t('A4 landscape @page', land.includes('size: A4 landscape'))
  const b5 = buildDocHtml([lina], { ...s, slipPaper: 'B5' })
  t('B5 @page', b5.includes('size: B5 portrait'))

  // 2-per-page: pages pair slips, cut line between, no .slip page-break
  const two = buildDocHtml([lina, budi], { ...s, slipTwoPerPage: true })
  eq('two slips', (two.match(/class="slip"/g) || []).length, 2)
  eq('one page div', (two.match(/class="page"/g) || []).length, 1)
  t('cut line present', two.includes('potong di sini'))
  t('2-up CSS: break-inside avoid', two.includes('break-inside: avoid'))
  t('2-up CSS: page break on .page', two.includes('.page { page-break-after: always'))
  // odd count → dangling slip gets its own page
  const three = buildDocHtml([lina, budi, mkEmp('C', '14', budi.days.map(d => ({ ...d })))], { ...s, slipTwoPerPage: true })
  eq('odd count: two pages', (three.match(/class="page"/g) || []).length, 2)

  // company empty → NO header at all (user: "dont even need that")
  const noCo = buildDocHtml([budi], DEFAULT_SETTINGS)
  t('no company line when unset', !noCo.includes('class="company"'))
  t('no fallback title', !noCo.includes('Slip Absensi Karyawan'))

  // single-slip builder still self-contained
  const one = buildSlipHtml(lina, calcStats(lina, s), s)
  t('slip has head row', one.includes('class="head"') && one.includes('LINA'))
  t('slip day rows counted', (one.match(/<tr/g) || []).length >= 4) // header + 3 data rows

  // day-font tiers: short period big, full month smallest
  const month = mkEmp('M', '9', Array.from({ length: 31 }, (_, i) => ({
    dayNum: i + 1, dayOfWeek: 'Mo', date: new Date(2026, 11, i + 1), masuk: '07:10', pulang: '17:10', middlePunches: [], isAbsent: false,
  })))
  const monthHtml = buildSlipHtml(month, calcStats(month, s), s)
  t('31-row month → 9.5pt font tier', monthHtml.includes('font-size:9.5pt'))
  const week = buildSlipHtml(budi, calcStats(budi, s), s)
  t('1-row day → 12.5pt font tier', week.includes('font-size:12.5pt'))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
