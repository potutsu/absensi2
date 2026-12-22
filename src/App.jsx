import { useState } from 'react'
import { DEFAULT_SETTINGS } from './lib/settings.js'
import { reviveEmployees, loadJSON, saveJSON, removeKey } from './lib/storage.js'
import UploadTab from './components/UploadTab.jsx'
import EmployeesTab from './components/EmployeesTab.jsx'
import SettingsTab from './components/SettingsTab.jsx'

const DATA_VERSION = '3'

/* ═══════════════════════════════════════════════════
   MAIN APP
═══════════════════════════════════════════════════ */
export default function App() {
  const [tab, setTab] = useState('upload')
  const [employees, setEmployees] = useState(() => {
    // Old/incompatible payloads are dropped once; fresh ones get their
    // Date objects revived after the JSON round-trip (see reviveEmployees).
    if (loadJSON('ver', null) !== DATA_VERSION) {
      removeKey('employees')
      removeKey('fileinfo')
      saveJSON('ver', DATA_VERSION)
      return []
    }
    return reviveEmployees(loadJSON('employees', []))
  })
  const [fileInfo, setFileInfo] = useState(() => loadJSON('fileinfo', null))
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...loadJSON('settings', {}) }))

  const saveSettings = (s) => {
    setSettings(s)
    saveJSON('settings', s)
  }

  const handleParsed = (emps) => {
    setEmployees(emps)
    saveJSON('employees', emps)
    setTab('employees')
  }

  const handleClearData = () => {
    setEmployees([])
    setFileInfo(null)
    removeKey('employees')
    removeKey('fileinfo')
    setTab('upload')
  }

  const TABS = [
    { id: 'upload',    label: 'Upload',    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
    )},
    { id: 'employees', label: 'Karyawan',  icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
    )},
    { id: 'settings',  label: 'Pengaturan', icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
    )},
  ]

  return (
    <div id="app-root">
      <div className="app-header">
        <div className="logo">🕐</div>
        <div>
          <h1>Absensi Printer</h1>
          <p>v1.2 · WebBluetooth · 58mm</p>
        </div>
        {employees.length > 0 && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--teal)' }}>
              {employees.length} karyawan
            </span>
            <button
              className="btn btn-danger btn-sm"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={handleClearData}
              title="Hapus semua data"
            >
              🗑️ Hapus
            </button>
          </div>
        )}
      </div>

      <div className="app-body">
        {tab === 'upload'    && <UploadTab    settings={settings} onParsed={handleParsed} fileInfo={fileInfo} setFileInfo={setFileInfo} />}
        {tab === 'employees' && <EmployeesTab employees={employees} settings={settings} />}
        {tab === 'settings'  && <SettingsTab  settings={settings} onSave={saveSettings} />}
      </div>

      <nav className="bottom-nav">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`nav-btn ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
