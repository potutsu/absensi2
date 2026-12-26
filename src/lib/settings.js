// Default settings + Bluetooth printer presets.

export const DEFAULT_SETTINGS = {
  scheduleStart: '07:00',
  scheduleEnd: '17:00',
  graceMinutes: '15',
  graceOutMinutes: '15',
  shiftStartTime: '06:00',
  halfDayThresholdHours: '1',
  // Half-day rules (out-time based) — see stats.js
  halfDayEndTime: '12:00',     // ½-day entitlement: OT target when leaving on a half day
  halfDayLeaveLimit: '15:00', // leave before this time → the day is a ½ day
  otMinus: true,               // leaving early produces negative OT (minus OT)
  otLateCompensation: true,    // late minutes subtract from OT, net & signed: OT 40 − late 15 = 25
  includeSaturday: true,
  printFontSize: 'normal',
  companyName: '',              // header on the A4 desktop-printer slip
  // Sheet column mapping
  sheetIndex: '4',
  blockWidth: '15',
  nameRow: '2',
  nameOffset: '9',
  idRow: '3',
  idOffset: '9',
  dataStartRow: '11',
  amInOffset: '1',
  amOutOffset: '3',
  pmInOffset: '6',
  pmOutOffset: '8',
  otInOffset: '10',
  otOutOffset: '12',
  // Bluetooth
  btPreset: 'pt210',
  btServiceUUID: '0000ff00-0000-1000-8000-00805f9b34fb',
  btCharUUID: '0000ff02-0000-1000-8000-00805f9b34fb',
}

export const BT_PRESETS = {
  generic:  { label: 'Generic BLE Printer',  svc: '0000ff00-0000-1000-8000-00805f9b34fb', chr: '0000ff02-0000-1000-8000-00805f9b34fb' },
  pt210:    { label: 'PT-210 / EC204',        svc: '000018f0-0000-1000-8000-00805f9b34fb', chr: '00002af1-0000-1000-8000-00805f9b34fb' },
  rongta:   { label: 'Rongta / Xprinter BLE', svc: '49535343-fe7d-4ae5-8fa9-9fafd205e455', chr: '49535343-8841-43f4-a8d4-ecbe34729bb3' },
  custom:   { label: 'Custom (manual)',        svc: '',                                     chr: '' },
}
