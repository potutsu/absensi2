// Build a synthetic machine-export style .xlsx to test the file upload path.
// Layout matches DEFAULT_SETTINGS: sheet index 4 (5th sheet), nameRow=2,
// nameOffset=9, idRow=3, dataStartRow=11, blockWidth=15, slots 1/3/6/8/10/12.
const XLSX = require('xlsx')

const wb = XLSX.utils.book_new()

// Sheets 1-4: filler (machine exports have report sheets first)
for (let i = 0; i < 4; i++) {
  const ws = XLSX.utils.aoa_to_sheet([[`Sheet ${i + 1}`]])
  XLSX.utils.book_append_sheet(wb, ws, `Rep${i + 1}`)
}

// Sheet 5: the daily-attendance block grid
const rows = []
for (let r = 0; r < 16; r++) rows.push(Array(200).fill(''))
rows[0][0] = 'Period: 2026/03/09 ~ 2026/03/15'
rows[2][0] = 'Dept.'
rows[3][0] = 'ID'

const employees = [
  { name: 'Budi Santoso',   id: '123', punches: { 9: ['07:42', '17:15'], 10: ['08:06', '17:00'] } },
  { name: 'Siti Nurhaliza', id: '456', punches: { 9: ['08:06', '17:00'], 10: ['07:55', '17:30'] } },
]
employees.forEach((emp, e) => {
  const base = e * 15
  rows[2][base + 9] = emp.name
  rows[3][base + 9] = emp.id
  // day 1 = 2026/03/09 (Monday): row 11, day 2: row 12
  for (const [dayNum, times] of Object.entries(emp.punches)) {
    const r = 11 + (parseInt(dayNum) - 9)
    rows[r][base] = `${String(dayNum).padStart(2, '0')} ${['Su','Mo','Tu','We','Th','Fr','Sa'][new Date(2026, 2, parseInt(dayNum)).getDay()]}`
    rows[r][base + 1] = times[0]   // amInOffset
    rows[r][base + 8] = times[1]    // pmOutOffset
  }
  // An absence day: 03 We (row 13)
  rows[13][base] = '03 We'
  rows[13][base + 1] = 'Absence'
})

const ws = XLSX.utils.aoa_to_sheet(rows)
XLSX.utils.book_append_sheet(wb, ws, 'Sheet5')
XLSX.writeFile(wb, '/tmp/test-attendance.xlsx')
console.log('written /tmp/test-attendance.xlsx, sheets:', wb.SheetNames.join(','))
