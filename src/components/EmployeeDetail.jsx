import { useState } from 'react'
import { formatDate, minsToDisplay, formatAttendance } from '../lib/time.js'
import { calcStats } from '../lib/stats.js'
import { buildEscPos, buildPreviewText } from '../lib/escpos.js'
import { printBluetooth } from '../lib/bluetooth.js'
import { printSlips } from '../lib/a4print.js'
import { withEdits, saveEdits as persistEdits, clearEdits, hasEdits as checkEdits } from '../lib/edits.js'
import Toast from './Toast.jsx'
import EditModal from './EditModal.jsx'

/* ── Employee Detail ── */
export default function EmployeeDetail({ employee, settings, onBack }) {
  const [printMsg, setPrintMsg]       = useState('')
  const [printStatus, setPrintStatus] = useState('idle')
  const [showPreview, setShowPreview] = useState(false)
  const [showEdit, setShowEdit]       = useState(false)

  // Editable copy of days — cache keyed by name AND period AND day count
  // (see lib/edits.js), so edits can't leak across payroll periods.
  const [editedDays, setEditedDays] = useState(() => withEdits(employee))

  const applyEdits = (days) => {
    setEditedDays(days)
    persistEdits(employee, days)
  }
  const hasEdits = checkEdits(employee)

  // Use editedDays for stats + print
  const workingEmployee = { ...employee, days: editedDays }
  const stats = calcStats(workingEmployee, settings)

  const handlePrint = async () => {
    setPrintStatus('printing')
    setPrintMsg('Menghubungkan ke printer...')
    try {
      const data = buildEscPos(workingEmployee, stats, settings)
      await printBluetooth(data, settings)
      setPrintStatus('success')
      setPrintMsg('Berhasil dicetak!')
    } catch (err) {
      setPrintStatus('error')
      setPrintMsg(err.message)
    }
    setTimeout(() => { setPrintStatus('idle'); setPrintMsg('') }, 4000)
  }

  return (
    <div>
      {showEdit && (
        <EditModal
          days={editedDays}
          originalDays={employee.days}
          onChange={applyEdits}
          onClose={() => setShowEdit(false)}
        />
      )}

      <button className="back-btn" onClick={onBack}>
        ← Kembali ke daftar
      </button>

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="emp-avatar" style={{ width: 48, height: 48, fontSize: 20 }}>
            {employee.name[0]?.toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>
              {employee.name}
              {hasEdits && <span className="badge badge-amber" style={{ marginLeft: 8, fontSize: 10 }}>Diedit</span>}
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)', marginTop: 2 }}>
              ID: {employee.id || '-'} · {employee.period}
            </div>
          </div>
        </div>
      </div>

      <div className="stats-row four">
        <div className="stat-chip">
          <div className="val">{formatAttendance(stats.totalPresent)}</div>
          <div className="lbl">Hadir</div>
        </div>
        <div className="stat-chip red">
          <div className="val">{formatAttendance(stats.totalAbsent)}</div>
          <div className="lbl">Absen</div>
        </div>
        <div className="stat-chip amber">
          <div className="val">{minsToDisplay(stats.totalLate)}</div>
          <div className="lbl">Terlambat</div>
        </div>
        <div className="stat-chip">
          <div className="val">{minsToDisplay(stats.totalOT)}</div>
          <div className="lbl">Lembur</div>
        </div>
      </div>

      {printMsg && (
        <Toast type={printStatus === 'error' ? 'error' : printStatus === 'success' ? 'success' : 'info'} msg={printMsg} />
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={handlePrint} disabled={printStatus === 'printing'}>
          {printStatus === 'printing' ? '⏳ Mencetak...' : '🖨️ Cetak ke Printer'}
        </button>
        <button
          className="btn btn-secondary"
          style={{ flex: 1 }}
          onClick={() => printSlips([workingEmployee], settings)}
          title="Cetak slip ke printer biasa — lewat dialog print browser (ukuran kertas atur di Pengaturan)"
        >
          📄 Cetak Slip
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => setShowEdit(true)} title="Edit data">
          ✏️
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => setShowPreview(!showPreview)} title="Preview cetak">
          {showPreview ? '🙈' : '👁️'}
        </button>
        {hasEdits && (
          <button className="btn btn-danger btn-sm" onClick={() => { applyEdits(employee.days.map(d => ({ ...d }))); clearEdits(employee) }} title="Reset ke data asli">
            ↩️
          </button>
        )}
      </div>

      {showPreview && (
        <div className="print-preview">{buildPreviewText(workingEmployee, stats)}</div>
      )}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="day-table">
            <thead>
              <tr>
                <th>Tgl</th>
                <th>Masuk</th>
                <th>Keluar</th>
                <th>Tlb</th>
                <th>OT</th>
              </tr>
            </thead>
            <tbody>
              {stats.dailyData.map((day, i) => {
                const wasEdited = ['masuk','pulang'].some(k =>
                  (editedDays[i]?.[k]||'') !== (employee.days[i]?.[k]||'')
                )
                return (
                  <tr key={i} className={!day.firstIn && !day.lastOut ? 'absent' : ''}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {formatDate(day.date) || String(day.dayNum).padStart(2,'0')}
                        {wasEdited && <span className="edited-dot" style={{ marginLeft: 4 }} />}
                      </div>
                      <div style={{ fontSize: 9, color: 'var(--muted)' }}>{day.dayOfWeek}</div>
                    </td>
                    <td>
                      {day.firstIn || <span style={{ color: 'var(--muted)' }}>—</span>}
                      {day.attendance === 0.5 && <span className="badge badge-amber" style={{ marginLeft: 4, fontSize: 9 }}>½</span>}
                    </td>
                    <td>{day.lastOut || <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                    <td>
                      {!day.firstIn && !day.lastOut
                        ? <span className="badge badge-muted">ABSEN</span>
                        : day.lateMinutes > 0
                          ? <span className="badge badge-red">{minsToDisplay(day.lateMinutes)}</span>
                          : <span style={{ color: 'var(--muted)' }}>0</span>
                      }
                    </td>
                    <td>
                      {day.otMinutes > 0
                        ? <span className="badge badge-amber">{minsToDisplay(day.otMinutes)}</span>
                        : <span style={{ color: 'var(--muted)' }}>—</span>
                      }
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editedDays.some(d => d.middlePunches && d.middlePunches.length > 0) && (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="card-title">Scan Tengah (Istirahat)</div>
          <table className="day-table">
            <thead>
              <tr><th>Tgl</th><th>Waktu Scan</th></tr>
            </thead>
            <tbody>
              {editedDays
                .filter(d => d.middlePunches && d.middlePunches.length > 0)
                .map((day, i) => (
                  <tr key={i}>
                    <td>{formatDate(day.date) || String(day.dayNum).padStart(2,'0')}</td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>{(day.middlePunches || []).join('  ·  ')}</td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
