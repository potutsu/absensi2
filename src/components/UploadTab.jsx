import { useCallback, useEffect, useState } from 'react'
import * as XLSX from 'xlsx'
import { parseWorkbook, parsePaste, detectFormat, tsvTo2D } from '../lib/parse.js'
import { runOCR, cleanOcrText } from '../lib/ocr.js'
import { saveJSON } from '../lib/storage.js'
import Toast from './Toast.jsx'

const FMT_LABELS = { block: '📊 Format blok karyawan', raw: '📋 Format raw punch' }

/* ── Upload Tab: file / paste / photo-OCR ── */
export default function UploadTab({ settings, onParsed, fileInfo, setFileInfo }) {
  const [mode, setMode]           = useState('paste')
  const [drag, setDrag]           = useState(false)
  const [error, setError]         = useState('')
  const [loading, setLoading]     = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [detectedFmt, setDetectedFmt] = useState(null)
  // OCR state
  const [ocrImage, setOcrImage]   = useState(null)   // { url, file }
  const [ocrText, setOcrText]     = useState('')    // editable OCR result
  const [ocrProgress, setOcrProgress] = useState(0)
  const [ocrDone, setOcrDone]     = useState(false)

  // Revoke the object URL when it is replaced or the component unmounts —
  // otherwise every photo taken leaked a blob URL for the whole session.
  useEffect(() => () => { if (ocrImage) URL.revokeObjectURL(ocrImage.url) }, [ocrImage])

  /* ── File mode ── */
  const processFile = useCallback((file) => {
    if (!file) return
    setError('')
    setLoading(true)
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' })
        const employees = parseWorkbook(wb, settings)
        const fi = { name: file.name, sheets: wb.SheetNames, count: employees.length, source: 'file' }
        setFileInfo(fi)
        saveJSON('fileinfo', fi)
        onParsed(employees)
      } catch (err) {
        setError(err.message)
      } finally { setLoading(false) }
    }
    reader.readAsArrayBuffer(file)
  }, [settings, onParsed, setFileInfo])

  /* ── Paste mode ── */
  const processPaste = useCallback((textOverride) => {
    const txt = textOverride ?? pasteText
    if (!txt.trim()) return
    setError('')
    setLoading(true)
    try {
      const { employees, format } = parsePaste(txt, settings)
      setDetectedFmt(format)
      const fi = { name: textOverride ? 'Data OCR' : 'Data tempel', sheets: [], count: employees.length, source: 'paste', format }
      setFileInfo(fi)
      saveJSON('fileinfo', fi)
      onParsed(employees)
    } catch (err) {
      setError(err.message)
    } finally { setLoading(false) }
  }, [pasteText, settings, onParsed, setFileInfo])

  const handlePasteChange = (e) => {
    const val = e.target.value
    setPasteText(val)
    if (val.trim().split('\n').length >= 5) {
      try { setDetectedFmt(detectFormat(tsvTo2D(val.trim()))) }
      catch { setDetectedFmt(null) }
    } else { setDetectedFmt(null) }
  }

  /* Load a .txt export file into the paste area (machine exports are plain
     text; this feeds them through the SAME tempel pipeline, unchanged). */
  const loadTxtFile = (file) => {
    if (!file) return
    setError('')
    const reader = new FileReader()
    reader.onload = (e) => {
      const txt = String(e.target.result || '')
      if (!txt.trim()) { setError('File kosong atau tidak terbaca.'); return }
      setPasteText(txt)
      try { setDetectedFmt(detectFormat(tsvTo2D(txt.trim()))) }
      catch { setDetectedFmt(null) }
    }
    reader.onerror = () => setError('Gagal membaca file.')
    reader.readAsText(file, 'utf-8')
  }

  /* ── OCR mode ── */
  const handleImageSelect = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      setError('Pilih file gambar (JPG, PNG, dll).')
      return
    }
    setError('')
    setOcrText('')
    setOcrDone(false)
    setOcrProgress(0)
    setOcrImage({ url: URL.createObjectURL(file), file })
  }

  const runOcrOnImage = async () => {
    if (!ocrImage) return
    setError('')
    setLoading(true)
    setOcrProgress(0)
    try {
      const raw     = await runOCR(ocrImage.file, setOcrProgress)
      const cleaned = cleanOcrText(raw)
      setOcrText(cleaned)
      setOcrDone(true)
      try { setDetectedFmt(detectFormat(tsvTo2D(cleaned))) }
      catch { setDetectedFmt(null) }
    } catch (err) {
      setError(err.message)
    } finally { setLoading(false) }
  }

  const onDrop  = (e) => { e.preventDefault(); setDrag(false); processFile(e.dataTransfer.files[0]) }
  const onFile  = (e) => processFile(e.target.files[0])
  const onImage = (e) => handleImageSelect(e.target.files[0])
  const onImageDrop = (e) => { e.preventDefault(); setDrag(false); handleImageSelect(e.dataTransfer.files[0]) }

  return (
    <div>
      {/* ── 3-way mode toggle ── */}
      <div className="mode-toggle">
        <button className={`mode-btn ${mode === 'file'  ? 'active' : ''}`} onClick={() => setMode('file')}>📂 File</button>
        <button className={`mode-btn ${mode === 'paste' ? 'active' : ''}`} onClick={() => setMode('paste')}>📋 Tempel</button>
        <button className={`mode-btn ${mode === 'ocr'   ? 'active' : ''}`} onClick={() => setMode('ocr')}>📷 Foto</button>
      </div>

      {error && <Toast type="error" msg={error} />}

      {/* ════ FILE MODE ════ */}
      {mode === 'file' && (
        <>
          <Toast type="info" msg="Ekspor .xls / .xlsx dari mesin absensi, lalu unggah di sini." />
          {fileInfo?.source === 'file' && (
            <div className="file-pill">
              <span>📄</span>
              <div style={{ flex: 1 }}>
                <div className="name">{fileInfo.name}</div>
                <div className="meta">{fileInfo.count} karyawan · {fileInfo.sheets.length} sheet</div>
              </div>
              <span style={{ color: 'var(--teal)', fontWeight: 700 }}>✓</span>
            </div>
          )}
          <label
            className={`upload-zone ${drag ? 'drag' : ''}`}
            onDragOver={e => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop} style={{ display: 'block' }}
          >
            <input type="file" accept=".xls,.xlsx,.csv" onChange={onFile} />
            <div className="icon">{loading ? '⏳' : '📂'}</div>
            <h3>{loading ? 'Membaca file...' : 'Unggah File Absensi'}</h3>
            <p>{loading ? 'Harap tunggu' : 'Klik atau seret file .xls / .xlsx ke sini'}</p>
          </label>
          {fileInfo?.source === 'file' && fileInfo.sheets.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="card" style={{ marginBottom: 0 }}>
                <div className="card-title">Sheet ditemukan</div>
                {fileInfo.sheets.map((name, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: i < fileInfo.sheets.length - 1 ? '1px solid var(--border)' : 'none', fontSize: 13 }}>
                    <span style={{ fontFamily: 'var(--mono)' }}>{name}</span>
                    {i === parseInt(settings.sheetIndex) && <span className="badge badge-teal">aktif</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ════ PASTE MODE ════ */}
      {mode === 'paste' && (
        <>
          <Toast type="info" msg="Di Excel: pilih tabel → Ctrl+C → tempel di sini." />
          {fileInfo?.source === 'paste' && (
            <div className="file-pill">
              <span>📋</span>
              <div style={{ flex: 1 }}>
                <div className="name">Data tempel</div>
                <div className="meta">{fileInfo.count} karyawan · {FMT_LABELS[fileInfo.format]}</div>
              </div>
              <span style={{ color: 'var(--teal)', fontWeight: 700 }}>✓</span>
            </div>
          )}
          {detectedFmt && (
            <div className={`format-badge ${detectedFmt === 'block' ? 'badge-teal' : 'badge-amber'}`} style={{ marginBottom: 8 }}>
              {FMT_LABELS[detectedFmt]} terdeteksi
            </div>
          )}
          <textarea
            className="paste-area"
            placeholder={'Tempel data dari Excel di sini...\n\nKolom yang didukung:\n• Format blok (Sheet 5): tabel lebar per tanggal\n• Format raw: No | DevId | UserId | UName | Verify | DateTime\n\nAtau buka file .txt hasil ekspor mesin absensi dengan tombol di bawah.'}
            value={pasteText}
            onChange={handlePasteChange}
            spellCheck={false}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => processPaste()} disabled={!pasteText.trim() || loading}>
              {loading ? '⏳ Memproses...' : '▶ Proses Data'}
            </button>
            {pasteText && (
              <button className="btn btn-secondary btn-sm" onClick={() => { setPasteText(''); setDetectedFmt(null) }}>🗑️</button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }} title="Buka file .txt ekspor mesin ke area tempel">
              📄 Buka file .txt
              <input type="file" accept=".txt,text/plain" style={{ display: 'none' }} onChange={e => { loadTxtFile(e.target.files[0]); e.target.value = '' }} />
            </label>
            {pasteText && (
              <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
                {pasteText.trim().split(/\n/).length.toLocaleString('id-ID')} baris di area tempel
              </span>
            )}
          </div>
          <div style={{ marginTop: 10, fontSize: 11, color: 'var(--muted)', lineHeight: 1.6 }}>
            💡 Di Excel: klik sel pertama → Ctrl+Shift+End → Ctrl+C → tempel di sini.
          </div>
        </>
      )}

      {/* ════ OCR / FOTO MODE ════ */}
      {mode === 'ocr' && (
        <>
          <Toast type="info" msg="Unggah foto/screenshot tabel absensi. Teks akan diekstrak otomatis — bisa diedit sebelum diproses." />
          <Toast type="info" msg="💡 Format raw punch (daftar baris) lebih akurat dari format blok (tabel lebar) saat di-OCR." />

          {!ocrImage ? (
            <label
              className={`upload-zone ${drag ? 'drag' : ''}`}
              onDragOver={e => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={onImageDrop} style={{ display: 'block' }}
            >
              <input type="file" accept="image/*" onChange={onImage} />
              <div className="icon">📷</div>
              <h3>Unggah Foto / Screenshot</h3>
              <p>JPG, PNG, atau gambar lainnya</p>
            </label>
          ) : (
            <>
              {/* Image preview */}
              <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)', marginBottom: 10 }}>
                <img src={ocrImage.url} alt="preview" style={{ width: '100%', display: 'block', maxHeight: 220, objectFit: 'contain', background: '#111' }} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                {!ocrDone && (
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={runOcrOnImage} disabled={loading}>
                    {loading
                      ? <span>🔍 Membaca teks... {ocrProgress > 0 ? `${ocrProgress}%` : ''}</span>
                      : '🔍 Baca Teks (OCR)'}
                  </button>
                )}
                <button className="btn btn-secondary btn-sm" onClick={() => { setOcrImage(null); setOcrText(''); setOcrDone(false); setOcrProgress(0); setDetectedFmt(null) }}>
                  🗑️ Ganti foto
                </button>
              </div>

              {/* OCR progress bar */}
              {loading && ocrProgress > 0 && (
                <div style={{ background: 'var(--border)', borderRadius: 4, height: 6, marginBottom: 10, overflow: 'hidden' }}>
                  <div style={{ background: 'var(--teal)', height: '100%', width: `${ocrProgress}%`, transition: 'width .3s' }} />
                </div>
              )}

              {/* Editable OCR result */}
              {ocrText && (
                <>
                  {detectedFmt && (
                    <div className={`format-badge ${detectedFmt === 'block' ? 'badge-teal' : 'badge-amber'}`} style={{ marginBottom: 8 }}>
                      {FMT_LABELS[detectedFmt]} terdeteksi
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>
                    ✏️ Periksa dan perbaiki hasil OCR sebelum diproses:
                  </div>
                  <textarea
                    className="paste-area"
                    value={ocrText}
                    onChange={e => {
                      setOcrText(e.target.value)
                      try { setDetectedFmt(detectFormat(tsvTo2D(e.target.value.trim()))) }
                      catch { setDetectedFmt(null) }
                    }}
                    spellCheck={false}
                    style={{ minHeight: 140 }}
                  />
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => processPaste(ocrText)} disabled={!ocrText.trim() || loading}>
                      {loading ? '⏳ Memproses...' : '▶ Proses Data OCR'}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
