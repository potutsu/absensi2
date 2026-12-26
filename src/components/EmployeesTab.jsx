import { useState } from 'react'
import { formatAttendance, minsToDisplay } from '../lib/time.js'
import { calcStats } from '../lib/stats.js'
import { withEdits, hasEdits } from '../lib/edits.js'
import { buildEscPos, buildPreviewText, buildSeparator, buildRekapEscPos } from '../lib/escpos.js'
import { printBluetooth, printBluetoothBatch } from '../lib/bluetooth.js'
import { printSlips } from '../lib/a4print.js'
import EmployeeDetail from './EmployeeDetail.jsx'
import Toast from './Toast.jsx'

/* ── Employees Tab: list, preview semua (all receipts on one page), batch print ── */
export default function EmployeesTab({ employees, settings }) {
  const [selected, setSelected] = useState(null)
  const [search, setSearch]     = useState('')
  const [showAll, setShowAll]   = useState(false)
  const [printMsg, setPrintMsg] = useState('')
  const [printStatus, setPrintStatus] = useState('idle') // idle | working | success | error

  if (selected) return (
    <EmployeeDetail
      key={`${selected.name}_${selected.period}`}
      employee={selected}
      settings={settings}
      onBack={() => setSelected(null)}
    />
  )

  if (!employees.length) return (
    <div className="empty">
      <div className="icon">👥</div>
      <h3>Belum ada data</h3>
      <p>Unggah file absensi di tab Upload terlebih dahulu.</p>
    </div>
  )

  // Edit-aware working copy of every employee (manual edits applied)
  const working = employees.map(emp => {
    const days = withEdits(emp)
    return { ...emp, days, _edited: hasEdits(emp) }
  })

  const q = search.toLowerCase()
  const filtered = working.filter(e =>
    e.name.toLowerCase().includes(q) || String(e.id).includes(q)
  )

  const flash = (status, msg, ms = 4000) => {
    setPrintStatus(status)
    setPrintMsg(msg)
    if (status !== 'working') setTimeout(() => { setPrintStatus('idle'); setPrintMsg('') }, ms)
  }

  /* ── Batch print: one full receipt per employee, one connection ── */
  const handlePrintAll = async () => {
    flash('working', 'Menghubungkan ke printer...')
    try {
      const jobs = []
      filtered.forEach(emp => {
        const stats = calcStats(emp, settings)
        jobs.push(buildEscPos(emp, stats, settings))
        jobs.push(buildSeparator())
      })
      await printBluetoothBatch(jobs, settings, (i, total) => {
        const done = Math.floor(i / 2) + 1
        setPrintMsg(`Mencetak ${done} dari ${filtered.length} karyawan...`)
      })
      flash('success', `Selesai! ${filtered.length} struk dicetak.`)
    } catch (err) {
      flash('error', err.message)
    }
  }

  /* ── Rekap (summary receipt) print ── */
  const handlePrintRekap = async () => {
    flash('working', 'Menghubungkan ke printer...')
    try {
      const data = buildRekapEscPos(filtered, settings)
      await printBluetooth(data, settings)
      flash('success', 'Rekap berhasil dicetak!')
    } catch (err) {
      flash('error', err.message)
    }
  }

  /* ── Slip print: desktop printer via native browser dialog ── */
  const handlePrintSlip = () => printSlips(filtered, settings)

  return (
    <div>
      <div className="search-wrap">
        <svg className="search-icon" viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
          <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
        </svg>
        <input
          className="search-input"
          placeholder="Cari nama atau ID..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* ── Global actions ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          onClick={handlePrintAll}
          disabled={printStatus === 'working'}
        >
          {printStatus === 'working' ? '⏳ Mencetak...' : `🖨️ Cetak Semua (${filtered.length})`}
        </button>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setShowAll(!showAll)}
          title="Tampilkan struk penuh semua karyawan dalam satu halaman"
        >
          {showAll ? '🙈 Sembunyikan' : '👁️ Preview Semua'}
        </button>
        <button
          className="btn btn-secondary btn-sm"
          onClick={handlePrintSlip}
          title="Cetak slip ke printer biasa — lewat dialog print browser (ukuran kertas atur di Pengaturan)"
        >
          📄 Cetak Slip
        </button>
        <button
          className="btn btn-secondary btn-sm"
          onClick={handlePrintRekap}
          disabled={printStatus === 'working'}
          title="Cetak rekap (ringkasan semua karyawan)"
        >
          🖨️
        </button>
      </div>

      {printMsg && (
        <Toast type={printStatus === 'error' ? 'error' : printStatus === 'success' ? 'success' : 'info'} msg={printMsg} />
      )}

      {/* ── Preview semua: every employee's full receipt, one scrollable page ── */}
      {showAll && (
        <>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>
            Preview struk penuh {filtered.length} karyawan — sama seperti buka satu per satu, cukup gulir:
          </div>
          {filtered.map((emp, i) => {
            const stats = calcStats(emp, settings)
            return (
              <div key={i} style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--teal)', fontFamily: 'var(--sans)' }}>
                    #{i + 1} · {emp.name}
                  </span>
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => setSelected(emp)}
                    title="Buka detail & edit karyawan ini"
                  >
                    Detail →
                  </button>
                </div>
                <div className="print-preview" style={{ margin: 0 }}>{buildPreviewText(emp, stats)}</div>
              </div>
            )
          })}
        </>
      )}

      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 10, fontFamily: 'var(--mono)' }}>
        {filtered.length} dari {employees.length} karyawan
      </div>

      {filtered.map((emp, i) => {
        const stats = calcStats(emp, settings)
        return (
          <div key={i} className="emp-item" onClick={() => setSelected(emp)}>
            <div className="emp-avatar">{emp.name[0]?.toUpperCase()}</div>
            <div className="emp-info">
              <div className="emp-name">
                {emp.name}
                {emp._edited && <span className="badge badge-amber" style={{ marginLeft: 6, fontSize: 9 }}>Diedit</span>}
              </div>
              <div className="emp-meta">
                Hadir {formatAttendance(stats.totalPresent)} · Absen {formatAttendance(stats.totalAbsent)} ·
                Tlb {minsToDisplay(stats.totalLate)} · OT {minsToDisplay(stats.totalOT)}
              </div>
            </div>
            <svg className="emp-arrow" viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
              <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
            </svg>
          </div>
        )
      })}
    </div>
  )
}
