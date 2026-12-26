// Attendance slip for DESKTOP printers (non-thermal): rendered as clean HTML
// in a hidden iframe and sent to the browser's native print dialog, so it
// works with any printer installed on the device (no Bluetooth).
// Paper size (default A5), orientation and 2-slips-per-page are settings.
// Compact layout: no title/no signature block — informational only.
import { formatDate, minsToDisplay, formatAttendance } from './time.js'
import { calcStats } from './stats.js'

/** HTML-escape user data (names, IDs, company) before injecting into the doc. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]))

const DAY_ID = { Mo: 'Senin', Tu: 'Selasa', We: 'Rabu', Th: 'Kamis', Fr: 'Jumat', Sa: 'Sabtu', Su: 'Minggu' }

const PAPERS = ['A5', 'A4', 'B5', 'letter']

/**
 * Day-table font tier by row count: a short period prints BIG, a full month
 * (26–31 rows) still fits one page. `half` = 2-per-page mode (half height).
 */
function dayFont(n, half) {
  if (half) return n <= 6 ? '11pt' : n <= 10 ? '10pt' : '9pt'
  return n <= 12 ? '12.5pt' : n <= 18 ? '11pt' : n <= 24 ? '10pt' : '9.5pt'
}

function buildCSS(s) {
  const paper = PAPERS.includes(s.slipPaper) ? s.slipPaper : 'A5'
  const orient = s.slipOrientation === 'landscape' ? 'landscape' : 'portrait'
  const two = !!s.slipTwoPerPage
  const big = paper === 'A4' || paper === 'letter' || paper === 'B5'
  return `
  @page { size: ${paper} ${orient}; margin: ${big ? '11mm 13mm' : '9mm 10mm'}; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif; color: #000; background: #fff; margin: 0; font-size: 11pt; line-height: 1.35; }
  ${two ? `
  .page { page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .slip { break-inside: avoid; page-break-inside: avoid; }
  .cutline { border: 0; border-top: 1.5px dashed #888; margin: 3.5mm 0 2mm; text-align: center; font-size: 8pt; color: #666; }
  ` : `
  .slip { page-break-after: always; break-after: page; }
  .slip:last-child { page-break-after: auto; break-after: auto; }
  `}
  .company { text-align: center; font-weight: bold; font-size: 13pt; text-transform: uppercase; letter-spacing: .5px; margin-bottom: 2.5mm; }
  .head { display: flex; justify-content: space-between; align-items: baseline; }
  .head .name { font-weight: bold; font-size: 15pt; }
  .head .id { font-size: 10.5pt; color: #222; }
  .period { font-size: 9.5pt; margin: 1mm 0 2.5mm; }
  table.days { width: 100%; border-collapse: collapse; margin-top: 1mm; }
  table.days th { background: #e9e9e9; border: 1px solid #444; padding: 1.3mm 1.6mm; text-align: center; }
  table.days td { border: 1px solid #444; padding: 1.1mm 1.6mm; }
  table.days td.c { text-align: center; }
  table.days td.time { font-family: 'Courier New', Courier, monospace; text-align: center; }
  table.days td.num { text-align: right; font-family: 'Courier New', Courier, monospace; }
  table.days tr.absent td { color: #555; }
  table.totals { width: 100%; border-collapse: collapse; margin-top: 3mm; }
  table.totals td { border: 1px solid #444; text-align: center; padding: 1.6mm 1mm; width: 25%; }
  table.totals .lbl { font-size: 9pt; color: #333; }
  table.totals .val { font-weight: bold; font-size: 12.5pt; margin-top: .5mm; }
`
}

/** One employee's attendance slip, as an HTML string. Pure function (node-safe). */
export function buildSlipHtml(employee, stats, settings) {
  const s = settings || {}
  const name = esc(employee.name || '-')
  const id = esc(employee.id || '-')
  const period = esc(employee.period || '-')
  const company = esc(s.companyName || '')
  const n = stats.dailyData.length
  const two = !!s.slipTwoPerPage

  const rows = stats.dailyData.map((day) => {
    const dateLbl = formatDate(day.date) || String(day.dayNum).padStart(2, '0')
    const hari = DAY_ID[day.dayOfWeek] || day.dayOfWeek || ''
    const absent = !day.firstIn && !day.lastOut
    const inT = day.firstIn || '—'
    const outT = day.lastOut || '—'
    const late = day.lateMinutes > 0 ? minsToDisplay(day.lateMinutes) : '—'
    const ot = day.otMinutes !== 0 ? minsToDisplay(day.otMinutes) : '—'
    const hadir = absent ? 'A' : (day.attendance === 0.5 ? '½' : '1')
    return `<tr${absent ? ' class="absent"' : ''}>` +
      `<td class="c">${dateLbl}</td><td class="c">${hari}</td>` +
      `<td class="time">${inT}</td><td class="time">${outT}</td>` +
      `<td class="num">${late}</td><td class="num">${ot}</td>` +
      `<td class="c">${hadir}</td></tr>`
  }).join('')

  return `
<div class="slip">
  ${company ? `<div class="company">${company}</div>` : ''}
  <div class="head">
    <span class="name">${name}</span>
    <span class="id">ID ${id}</span>
  </div>
  <div class="period">Periode: ${period}</div>
  <table class="days" style="font-size:${dayFont(n, two)}">
    <thead>
      <tr><th>Tgl</th><th>Hari</th><th>Masuk</th><th>Keluar</th><th>Tlb</th><th>Lembur</th><th>Hadir</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <table class="totals">
    <tr>
      <td><div class="lbl">Hadir</div><div class="val">${formatAttendance(stats.totalPresent)} hari</div></td>
      <td><div class="lbl">Absen</div><div class="val">${formatAttendance(stats.totalAbsent)} hari</div></td>
      <td><div class="lbl">Terlambat</div><div class="val">${minsToDisplay(stats.totalLate)}</div></td>
      <td><div class="lbl">Lembur</div><div class="val">${minsToDisplay(stats.totalOT)}</div></td>
    </tr>
  </table>
</div>`
}

/** Full document: one slip per page (or 2 per page with a cut line). Pure, node-safe. */
export function buildDocHtml(employees, settings) {
  const s = settings || {}
  const slips = employees.map((emp) => buildSlipHtml(emp, calcStats(emp, s), s))
  let body
  if (s.slipTwoPerPage) {
    body = ''
    for (let i = 0; i < slips.length; i += 2) {
      const pair = slips.slice(i, i + 2)
      body += `<div class="page">${pair.join('<div class="cutline">✂ potong di sini</div>')}</div>`
    }
  } else {
    body = slips.join('')
  }
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Slip Absensi</title><style>${buildCSS(s)}</style></head><body>${body}</body></html>`
}

/**
 * Print the given employees on a desktop printer: hidden iframe →
 * native browser print dialog. No Bluetooth involved.
 */
export function printSlips(employees, settings) {
  if (typeof document === 'undefined' || !employees.length) return
  const html = buildDocHtml(employees, settings)
  const iframe = document.createElement('iframe')
  // Fully off the layout but still renderable/printable
  Object.assign(iframe.style, {
    position: 'fixed', right: '0', bottom: '0',
    width: '0', height: '0', border: '0', visibility: 'hidden',
  })
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument || iframe.contentWindow.document
  doc.open(); doc.write(html); doc.close()
  const win = iframe.contentWindow
  const cleanup = () => setTimeout(() => iframe.remove(), 500)
  win.onafterprint = cleanup
  // Give the browser a beat to lay out tables before the dialog opens
  setTimeout(() => {
    try { win.focus(); win.print() } catch { /* user agent blocked print */ }
    setTimeout(cleanup, 60000) // fallback removal (onafterprint may not fire)
  }, 150)
}
