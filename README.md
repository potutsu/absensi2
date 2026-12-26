# Absensi Printer

Cetak rekap absensi karyawan ke printer thermal Bluetooth 58mm langsung dari browser (Android + Chrome, WebBluetooth). Tidak ada server — semua data diproses dan disimpan di perangkat.

## Fitur

- **3 cara input data absensi:**
  - 📂 **File** — ekspor `.xls` / `.xlsx` dari mesin absensi (format blok per karyawan, default Sheet ke-5)
  - 📋 **Tempel** — copy-paste dari Excel, atau **buka file `.txt` ekspor mesin langsung** (tombol "Buka file .txt"); format blok maupun raw punch (No | DevId | UserId | UName | Verify | DateTime) dideteksi otomatis
  - 📷 **Foto** — OCR screenshot/foto tabel (Tesseract.js), hasil bisa diedit sebelum diproses
- **Rekap per karyawan:** hadir (½ hari), absen, total terlambat, total lembur (OT), dengan toleransi masuk/keluar dan batas shift yang bisa diatur
- **½ hari otomatis:** clock-in tanpa clock-out tetap dihitung 0,5 hari — karyawan setengah hari yang tidak clock-out tidak hilang dari rekap
- **½ hari berbasis jam pulang:** pulang sebelum "Batas Pulang ½ Hari" (default 13:00) → hari itu ½, dan OT diukur terhadap "Jam Selesai ½ Hari" (default 12:00)
- **Minus OT & kompensasi:** pulang lebih awal → OT negatif (mis. 11:54 → −6m); terlambat memotong OT hari itu, net & signed (telat 15m + OT 40m → 25m) — keduanya bisa dimatikan di pengaturan
- **Cetak semua sekaligus:** satu koneksi Bluetooth, satu struk penuh per karyawan (tombol **Cetak Semua**)
- **Preview semua karyawan:** struk penuh setiap karyawan dalam satu halaman yang bisa digulir (tombol **Preview Semua**) — tanpa klik satu per satu; rekap ringkasan tetap bisa dicetak sebagai satu struk
- **Cetak Bluetooth** ke printer ESC/POS 58mm (preset Generic BLE, PT-210/EC204, Rongta/Xprinter, atau UUID manual)
- **Cetak Slip ke printer biasa (desktop):** lewat dialog print bawaan browser — inkjet/laser/PDF apa pun, tanpa Bluetooth. Slip ringkas per karyawan: header perusahaan opsional (satu baris, kosong = tanpa header), tabel hari (kolom Hadir: `1`/`½`/`A`), baris total; **tanpa judul & tanpa kolom tanda tangan** (murni informasional). Ukuran kertas **A5 (default) / A4 / B5 / Letter**, orientasi portrait/landscape, dan **2 slip per halaman** dengan garis potong — font menyesuaikan jumlah hari (mingguan besar, sebulan penuh tetap muat). Tombol **📄 Cetak Slip** di toolbar (semua karyawan terlihat, ikut filter/cari) dan di halaman detail (satu karyawan)
- **Edit manual** jam masuk/pulang per hari; koreksi tersimpan per karyawan+periode dan dipakai di daftar, detail, dan cetakan
- **Tema gelap** — nyaman di mata, cocok untuk pemakaian lama di ponsel
- Semua data & pengaturan tersimpan di `localStorage` — aman di-refresh

## Menjalankan

```bash
npm install
npm run dev      # development
npm run build    # production build → dist/
```

Tes logika parser/statistik/ESC-POS:

```bash
npm test                # 125 assertions
node scripts/make-test-xlsx.cjs   # buat file xlsx uji sintetik
```

## Struktur

```
src/
├── App.jsx                  # shell aplikasi + tab navigation
├── main.jsx                 # entry, import styles.css
├── styles.css               # seluruh styling
├── lib/
│   ├── time.js              # util waktu/tanggal (parsing lokal, bukan UTC)
│   ├── settings.js           # default pengaturan + preset printer BLE
│   ├── parse.js              # parser file/tempel: blok, raw punch, deteksi format
│   ├── stats.js              # perhitungan hadir/absen/terlambat/lembur + carryover shift malam
│   ├── escpos.js             # builder bytes ESC/POS + preview teks + rekap
│   ├── bluetooth.js          # WebBluetooth: satu struk atau batch (satu koneksi)
│   ├── ocr.js                # OCR + pembersihan teks
│   ├── edits.js               # cache edit manual per karyawan+periode
│   └── storage.js            # localStorage + revive Date saat load ulang
└── components/
    ├── UploadTab.jsx         # mode File / Tempel / Foto
    ├── EmployeesTab.jsx      # daftar + pencarian
    ├── EmployeeDetail.jsx    # statistik, tabel harian, cetak, edit
    ├── EditModal.jsx         # edit jam per hari
    ├── SettingsTab.jsx       # jadwal, cetak, mapping kolom
    └── Toast.jsx
```

## Pemakaian

1. Export data absensi dari mesin → unggah file (atau copy-paste tabelnya).
2. Buka tab **Karyawan** → pilih karyawan → cek rekap.
3. Klik **🖨️ Cetak ke Printer** → pilih printer Bluetooth → selesai.
4. Untuk semua karyawan sekaligus: **Cetak Semua** (satu struk per karyawan, satu koneksi) atau **Rekap** (satu struk ringkasan semua karyawan).

## Catatan platform

- WebBluetooth hanya tersedia di **Chrome/Edge di Android** (dan desktop dengan flag). Safari iOS tidak didukung.
- OCR memuat Tesseract.js dari CDN (`index.html`) — butuh koneksi internet saat pertama kali memakai mode Foto.
- Data tersimpan di `localStorage` browser; ganti periode data otomatis mengosongkan cache edit lama (cache dikunci per nama+periode).

## Perbaikan v1.1 → v1.7

Rincian lengkap di [FIXES.md](FIXES.md). v1.1: crash saat reload halaman, tanggal bergeser 1 hari, edit bocor antar periode, batas 100 karyawan, print kolom tidak lurus, refactor dari satu file 2051-baris. v1.2: clock-in tanpa clock-out = ½ hari, tombol Cetak Semua (batch, satu koneksi), rekap semua karyawan. v1.3: bug tema gelap (komentar `//` membunuh seluruh stylesheet → UI tampak putih), tombol buka file `.txt` di mode Tempel, Preview Semua (struk penuh semua karyawan dalam satu halaman). v1.4: logika ½ hari berbasis jam PULANG (pulang sebelum 13:00 = ½), minus OT (pulang 11:54 → −6m), toggle kompensasi terlambat↔OT (kini default NYALA, net & signed), ½ hari diukur terhadap jam selesai ½ hari. v1.5: kompensasi default nyala, net & signed (telat 15m + OT 40m → 25m). v1.6: cetak A4 ke printer biasa via dialog print browser, satu karyawan per halaman, slip resmi dengan header perusahaan + tanda tangan. v1.7: slip ringkas — A5 default (pilih kertas & orientasi), tanpa judul/tanda tangan, kolom Hadir 1/½/A, 2 slip per halaman dengan garis potong, font menyesuaikan jumlah hari.
