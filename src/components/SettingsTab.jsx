import { useState } from 'react'
import { DEFAULT_SETTINGS, BT_PRESETS } from '../lib/settings.js'
import Toast from './Toast.jsx'

/* ── Settings Tab ── */
export default function SettingsTab({ settings, onSave }) {
  const [s, setS] = useState(settings)
  const [advanced, setAdvanced] = useState(false)
  const [saved, setSaved] = useState(false)

  const set = (k, v) => setS(p => ({ ...p, [k]: v }))

  const handlePreset = (preset) => {
    if (preset !== 'custom') {
      set('btServiceUUID', BT_PRESETS[preset].svc)
      set('btCharUUID',    BT_PRESETS[preset].chr)
    }
    set('btPreset', preset)
  }

  const save = () => {
    onSave(s)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div>
      {saved && <Toast type="success" msg="Pengaturan disimpan!" />}

      <div className="card">
        <div className="section-divider">⏰ Jadwal Kerja</div>
        <div className="field-row">
          <div className="field">
            <label>Jam Masuk</label>
            <input type="time" value={s.scheduleStart} onChange={e => set('scheduleStart', e.target.value)} />
          </div>
          <div className="field">
            <label>Jam Keluar</label>
            <input type="time" value={s.scheduleEnd} onChange={e => set('scheduleEnd', e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Toleransi Masuk (menit)</label>
            <input type="number" min="0" max="60" value={s.graceMinutes} onChange={e => set('graceMinutes', e.target.value)} />
          </div>
          <div className="field">
            <label>Toleransi Keluar (menit)</label>
            <input type="number" min="0" max="60" value={s.graceOutMinutes} onChange={e => set('graceOutMinutes', e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Batas Mulai Shift</label>
            <input type="time" value={s.shiftStartTime} onChange={e => set('shiftStartTime', e.target.value)} />
          </div>
          <div className="field">
            <label>Ambang ½ Hari (jam)</label>
            <input type="number" min="1" max="12" step="0.5" value={s.halfDayThresholdHours} onChange={e => set('halfDayThresholdHours', e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Jam Selesai ½ Hari</label>
            <input type="time" value={s.halfDayEndTime} onChange={e => set('halfDayEndTime', e.target.value)} />
          </div>
          <div className="field">
            <label>Batas Pulang ½ Hari</label>
            <input type="time" value={s.halfDayLeaveLimit} onChange={e => set('halfDayLeaveLimit', e.target.value)} />
          </div>
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 14, lineHeight: 1.6 }}>
          💡 Pulang <strong>sebelum Batas Pulang ½ Hari</strong> (mis. 13:00) → hari itu dihitung ½ hari, dan OT diukur terhadap <strong>Jam Selesai ½ Hari</strong> (mis. 12:00) — pulang lebih awal dari jam itu menghasilkan <strong>minus OT</strong>.
        </div>
        <div className="toggle-row">
          <span>Minus OT (pulang cepat = OT negatif)</span>
          <button className={`toggle ${s.otMinus ? 'on' : ''}`} onClick={() => set('otMinus', !s.otMinus)} />
        </div>
        <div className="toggle-row">
          <span>Kompensasi (terlambat mengurangi OT)</span>
          <button className={`toggle ${s.otLateCompensation ? 'on' : ''}`} onClick={() => set('otLateCompensation', !s.otLateCompensation)} />
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 14, lineHeight: 1.6 }}>
          💡 Scan sebelum <strong>Batas Mulai Shift</strong> dihitung sebagai lembur hari sebelumnya, bukan jam masuk hari ini.
        </div>
        <div className="toggle-row">
          <span>Masuk Sabtu</span>
          <button className={`toggle ${s.includeSaturday ? 'on' : ''}`} onClick={() => set('includeSaturday', !s.includeSaturday)} />
        </div>
      </div>

      <div className="card">
        <div className="section-divider">🖨️ Cetak</div>
        <div className="field">
          <label>Nama Perusahaan (opsional, header slip)</label>
          <input type="text" value={s.companyName || ''} onChange={e => set('companyName', e.target.value)} placeholder="Kosongkan jika tidak perlu" />
        </div>
        <div className="field-row">
          <div className="field">
            <label>Ukuran Kertas Slip</label>
            <select value={s.slipPaper || 'A5'} onChange={e => set('slipPaper', e.target.value)}>
              <option value="A5">A5 (148×210mm)</option>
              <option value="A4">A4 (210×297mm)</option>
              <option value="B5">B5 (176×250mm)</option>
              <option value="letter">Letter (216×279mm)</option>
            </select>
          </div>
          <div className="field">
            <label>Orientasi</label>
            <select value={s.slipOrientation || 'portrait'} onChange={e => set('slipOrientation', e.target.value)}>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
        </div>
        <div className="toggle-row">
          <span>2 slip per halaman (hemat kertas, ada garis potong)</span>
          <button className={`toggle ${s.slipTwoPerPage ? 'on' : ''}`} onClick={() => set('slipTwoPerPage', !s.slipTwoPerPage)} />
        </div>
        <div className="field">
          <label>Ukuran Font</label>
          <select value={s.printFontSize} onChange={e => set('printFontSize', e.target.value)}>
            <option value="normal">Normal (32 karakter/baris)</option>
            <option value="large">Besar (tinggi ganda)</option>
          </select>
        </div>
        <div className="field">
          <label>Model Printer Bluetooth</label>
          <select value={s.btPreset} onChange={e => handlePreset(e.target.value)}>
            {Object.entries(BT_PRESETS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        {s.btPreset === 'custom' && (
          <>
            <div className="field">
              <label>Service UUID</label>
              <input value={s.btServiceUUID} onChange={e => set('btServiceUUID', e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
            </div>
            <div className="field">
              <label>Characteristic UUID</label>
              <input value={s.btCharUUID} onChange={e => set('btCharUUID', e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
            </div>
          </>
        )}
        {s.btPreset !== 'custom' && (
          <div className="toast toast-info" style={{ marginBottom: 0 }}>
            <span>ℹ️</span>
            <div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 10, marginBottom: 2 }}>SVC: {s.btServiceUUID}</div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 10 }}>CHR: {s.btCharUUID}</div>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="section-divider">🗂️ Mapping Kolom File</div>
        <button className="advanced-toggle" onClick={() => setAdvanced(!advanced)}>
          {advanced ? '▲ Sembunyikan' : '▼ Tampilkan'} pengaturan lanjutan (untuk mesin baru)
        </button>
        {advanced && (
          <>
            <Toast type="info" msg="Ubah ini jika format file dari mesin baru berbeda. Default sudah sesuai untuk mesin saat ini." />
            <div className="field-row">
              <div className="field">
                <label>Nomor Sheet (0=pertama)</label>
                <input type="number" min="0" value={s.sheetIndex} onChange={e => set('sheetIndex', e.target.value)} />
              </div>
              <div className="field">
                <label>Lebar Blok Karyawan</label>
                <input type="number" min="1" value={s.blockWidth} onChange={e => set('blockWidth', e.target.value)} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Baris Nama (0=pertama)</label>
                <input type="number" min="0" value={s.nameRow} onChange={e => set('nameRow', e.target.value)} />
              </div>
              <div className="field">
                <label>Offset Kolom Nama</label>
                <input type="number" min="0" value={s.nameOffset} onChange={e => set('nameOffset', e.target.value)} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Baris ID</label>
                <input type="number" min="0" value={s.idRow} onChange={e => set('idRow', e.target.value)} />
              </div>
              <div className="field">
                <label>Offset Kolom ID</label>
                <input type="number" min="0" value={s.idOffset} onChange={e => set('idOffset', e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label>Baris Mulai Data Harian</label>
              <input type="number" min="0" value={s.dataStartRow} onChange={e => set('dataStartRow', e.target.value)} />
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 10, fontFamily: 'var(--mono)' }}>
              Offset kolom dalam tiap blok karyawan:
            </div>
            <div className="field-row">
              <div className="field"><label>Masuk 1</label>  <input type="number" min="0" value={s.amInOffset}  onChange={e => set('amInOffset',  e.target.value)} /></div>
              <div className="field"><label>Keluar 1</label> <input type="number" min="0" value={s.amOutOffset} onChange={e => set('amOutOffset', e.target.value)} /></div>
            </div>
            <div className="field-row">
              <div className="field"><label>Masuk 2</label>  <input type="number" min="0" value={s.pmInOffset}  onChange={e => set('pmInOffset',  e.target.value)} /></div>
              <div className="field"><label>Keluar 2</label> <input type="number" min="0" value={s.pmOutOffset} onChange={e => set('pmOutOffset', e.target.value)} /></div>
            </div>
            <div className="field-row">
              <div className="field"><label>OT Masuk</label>  <input type="number" min="0" value={s.otInOffset}  onChange={e => set('otInOffset',  e.target.value)} /></div>
              <div className="field"><label>OT Keluar</label> <input type="number" min="0" value={s.otOutOffset} onChange={e => set('otOutOffset', e.target.value)} /></div>
            </div>
          </>
        )}
      </div>

      <button className="btn btn-primary btn-full" onClick={save}>
        💾 Simpan Pengaturan
      </button>
    </div>
  )
}
