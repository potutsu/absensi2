// A4 attendance slip for DESKTOP printers (non-thermal): rendered as clean
// HTML in a hidden iframe and sent to the browser's native print dialog,
// so it works with any printer installed on the device (no Bluetooth).
// One employee per page via CSS page-break.
import { formatDate, minsToDisplay, formatAttendance } from './time.js'
import { calcStats } from './stats.js'

/** HTML-escape user data (names, IDs, company) before injecting into the doc. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]))

const DAY_ID = { Mo: 'Senin', Tu: 'Selasa', We: 'Rabu', Th: 'Kamis', Fr: 'Jumat', Sa: 'Sabtu', Su: 'Minggu' }

const CSS = `
  @page { size: A4 portrait; margin: 14mm 15mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif; color: #000; background: #fff; margin: 0; font-size: 11pt; line-height: 1.4; }
  .slip { page-break-after: always; break-after: page; }
  .slip:last-child { page-break-after: auto; break-after: auto; }
  .company { text-align: center; font-weight: bold; font-size: 14pt; text-transform: uppercase; letter-spacing: 1px; }
  .doc-title { text-align: center; font-size: 11.5pt; margin-top: 1mm; letter-spacing: 2px; }
  .rule { border: 0; border-top: 2.5px solid #000; margin: 3mm 0 2.5mm; }
  .rule-thin { border: 0; border-top: 1px solid #000; margin: 0 0 3mm; }
  table.meta { border-collapse: collapse; width: 100%; margin-bottom: 1mm; }
  table.meta td { padding: 0.6mm 0; vertical-align: top; }
  table.meta td.k { width: 22mm; font-weight: bold; }
  table.meta td.s { width: 5mm; }
  table.days { width: 100%; border-collapse: collapse; margin-top: 2mm; font-size: 10pt; }
  table.days th { background: #e9e9e9; border: 1px solid #444; padding: 1.4mm 2mm; text-align: center; }
  table.days td { border: 1px solid #444; padding: 1.1mm 2mm; }
  table.days td.c { text-align: center; }
  table.days td.time { font-family: 'Courier New', Courier, monospace; text-align: center; }
  table.days td.num { text-align: right; font-family: 'Courier New', Courier, monospace; }
  table.days tr.absent td { color: #555; }
  .totals { display: flex; gap: 6mm; margin-top: 4mm; }
  .totals .box { flex: 1; border: 1px solid #444; padding: 2mm 3mm; text-align: center; }
  .totals .box .lbl { font-size: 9.5pt; color: #333; }
  .totals .box .val { font-weight: bold; font-size: 12pt; margin-top: 1mm; }
  .sign-date { text-align: right; margin-top: 12mm; }
  .sign-row { display: flex; margin-top: 2mm; }
  .sign-col { flex: 1; text-align: center; }
  .sign-col .role { font-size: 10pt; }
  .sign-col .space { height: 18mm; }
  .sign-col .line { border-top: 1px solid #000; width: 70%; margin: 0 auto; padding-top: 1mm; font-size: 10pt; }
`

/** One employee's attendance slip, as an HTML string. Pure function (node-safe). */
export function buildA4SlipHtml(employee, stats, settings) {
  const company = esc((settings && settings.companyName) || 'Slip Absensi Karyawan')
  const name = esc(employee.name || '-')
  const id = esc(employee.id || '-')
  const period = esc(employee.period || '-')

  const rows = stats.dailyData.map((day) => {
    const dateLbl = formatDate(day.date) || String(day.dayNum).padStart(2, '0')
    const hari = DAY_ID[day.dayOfWeek] || day.dayOfWeek || ''
    const absent = !day.firstIn && !day.lastOut
    const inT = day.firstIn || '—'
    const outT = day.lastOut || '—'
    const late = day.lateMinutes > 0 ? minsToDisplay(day.lateMinutes) : '—'
    const ot = day.otMinutes !== 0 ? minsToDisplay(day.otMinutes) : '—'
    const ket = absent ? 'ABSEN' : (day.attendance === 0.5 ? '½ hari' : 'Hadir')
    return `<tr${absent ? ' class="absent"' : ''}>` +
      `<td class="c">${dateLbl}</td><td class="c">${hari}</td>` +
      `<td class="time">${inT}</td><td class="time">${outT}</td>` +
      `<td class="num">${late}</td><td class="num">${ot}</td>` +
      `<td class="c">${ket}</td></tr>`
  }).join('')

  const today = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

  return `
<div class="slip">
  <div class="company">${company}</div>
  <div class="doc-title">SLIP ABSENSI KARYAWAN</div>
  <hr class="rule"><hr class="rule-thin">
  <table class="meta">
    <tr><td class="k">Nama</td><td class="s">:</td><td><b>${name}</b></td></tr>
    <tr><td class="k">No. ID</td><td class="s">:</td><td>${id}</td></tr>
    <tr><td class="k">Periode</td><td class="s">:</td><td>${period}</td></tr>
  </table>
  <table class="days">
    <thead>
      <tr><th>Tgl</th><th>Hari</th><th>Masuk</th><th>Keluar</th><th>Tlb</th><th>Lembur</th><th>Keterangan</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div class="box"><div class="lbl">Hadir</div><div class="val">${formatAttendance(stats.totalPresent)} hari</div></div>
    <div class="box"><div class="lbl">Absen</div><div class="val">${formatAttendance(stats.totalAbsent)} hari</div></div>
    <div class="box"><div class="lbl">Tot. Terlambat</div><div class="val">${minsToDisplay(stats.totalLate)}</div></div>
    <div class="box"><div class="lbl">Tot. Lembur</div><div class="val">${minsToDisplay(stats.totalOT)}</div></div>
  </div>
  <div class="sign-date">…………………, ${today}</div>
  <div class="sign-row">
    <div class="sign-col">
      <div class="role">Karyawan</div>
      <div class="space"></div>
      <div class="line">( ${name} )</div>
    </div>
    <div class="sign-col">
      <div class="role">HRD</div>
      <div class="space"></div>
      <div class="line">( ……………… )</div>
    </div>
  </div>
</div>`
}

/** Full document: one slip per employee, one page each (pure, node-safe). */
export function buildA4DocHtml(employees, settings) {
  const slips = employees.map((emp) => buildA4SlipHtml(emp, calcStats(emp, settings), settings)).join('')
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Slip Absensi</title><style>${CSS}</style></head><body>${slips}</body></html>`
}

/**
 * Print the given employees on a desktop printer: hidden iframe →
 * native browser print dialog. No Bluetooth involved.
 */
export function printA4Doc(employees, settings) {
  if (typeof document === 'undefined' || !employees.length) return
  const html = buildA4DocHtml(employees, settings)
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
