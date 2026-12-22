import { formatDate } from '../lib/time.js'

const DOW_ID = { Mo:'Sen', Tu:'Sel', We:'Rab', Th:'Kam', Fr:'Jum', Sa:'Sab', Su:'Min' }
const FIELDS = [
  { key: 'masuk',  label: 'Masuk'  },
  { key: 'pulang', label: 'Pulang' },
]

/* ── Edit Modal ── */
export default function EditModal({ days, originalDays, onChange, onClose }) {
  const isEdited = (day, i) => {
    const orig = originalDays[i]
    if (!orig) return true
    return ['masuk','pulang'].some(k => (day[k] || '') !== (orig[k] || ''))
  }

  const setField = (dayIdx, field, value) => {
    const next = days.map((d, i) => i === dayIdx ? { ...d, [field]: value } : d)
    // Auto-recalc isAbsent: if both masuk and pulang empty → absent
    const d = next[dayIdx]
    next[dayIdx] = { ...d, isAbsent: !d.masuk && !d.pulang }
    onChange(next)
  }

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal-sheet">
        <div className="modal-header">
          <h2>✏️ Edit Data Absen</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.6 }}>
            Edit jam langsung di kolom. Kosongkan untuk hapus. Titik kuning = sudah diubah.
          </div>
          {days.map((day, i) => {
            const edited = isEdited(day, i)
            const label  = formatDate(day.date) || String(day.dayNum).padStart(2,'0')
            const dow    = DOW_ID[day.dayOfWeek] || day.dayOfWeek
            return (
              <div key={i} className="edit-day-card">
                <div className="edit-day-header">
                  <span>
                    {label}
                    <span className="dow">{dow}</span>
                    {edited && <span className="edited-dot" title="Diubah" />}
                  </span>
                  {day.isAbsent && <span className="badge badge-muted" style={{ fontSize: 9 }}>ABSEN</span>}
                </div>
                <div className="edit-day-body">
                  {FIELDS.map(({ key, label: lbl }) => (
                    <div key={key} className="edit-field">
                      <label>{lbl}</label>
                      <input
                        type="time"
                        value={day[key] || ''}
                        onChange={e => setField(i, key, e.target.value)}
                      />
                    </div>
                  ))}
                  {day.middlePunches && day.middlePunches.length > 0 && (
                    <div className="edit-field" style={{ gridColumn: '1 / -1' }}>
                      <label>Scan Tengah (hanya tampil)</label>
                      <div style={{ padding: '7px 8px', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>
                        {(day.middlePunches || []).join('  ·  ')}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>
            ✓ Selesai
          </button>
        </div>
      </div>
    </div>
  )
}
