# Perbaikan v1.1 → v1.2 → v1.3

Diuji dengan `node scripts/test.mjs` (v1.3: 71 assertion lulus), `npm run build`, dan uji browser end-to-end (upload file, tempel + buka .txt, reload, edit, preview cetak, preview semua, cetak semua).

## Perubahan v1.3

### 1. Tema gelap "hilang" — seluruh UI tampak putih menyilaukan
- **Lokasi:** `src/styles.css` baris pertama.
- **Penyebab:** komentar pembuka memakai `//` (sintaks JavaScript, **bukan** CSS). Parser CSS menganggapnya invalid dan menelan blok `:root { --bg, --text, ... }` sesudahnya saat error-recovery. Akibatnya semua `var(--…)` tidak berisi: background transparan, teks hitam → halaman putih.
- **Perbaikan:** komentar diganti `/* … */` CSS yang benar. Tema gelap (navy `#0b1120`) yang memang sudah tertulis kini benar-benar termuat.

### 2. Buka file .txt di mode Tempel
- Tombol **"📄 Buka file .txt"** di bawah area tempel: memuat isi file teks ekspor mesin ke area tempel (UTF-8), lengkap dengan deteksi format — pipeline persis sama seperti tempel manual, hanya sumbernya file. Ada penghitung baris untuk konfirmasi.
- Berguna saat ekspor mesin berupa `.txt` yang tidak enak dibuka/di-copy satu per satu di ponsel.

### 3. Preview Semua (ganti rekap ringkasan di layar)
- **Masalah:** rekap sebelumnya hanya tabel ringkasan (nama/hadir/absen) tanpa detail per hari — tidak cukup untuk mengecek.
- **Perbaikan:** tombol **"👁️ Preview Semua"** menampilkan **struk penuh setiap karyawan** (tabel per hari, masuk/keluar/terlambat/OT, total) dalam satu halaman yang bisa digulir — persis seperti membuka satu per satu, tanpa harus klik-klik. Tombol **Detail →** di tiap struk tetap membuka layar edit karyawan itu.
- Cetak rekap ringkasan tetap tersedia lewat tombol 🖨️ (kolom 32 karakter, nama panjang di-`…`).

## Perubahan v1.2

### 1. Setengah hari tanpa clock-out kini dihitung 0,5 hari (logika baru)
- **Masalah:** Karyawan yang pulang setengah hari biasanya tidak clock-out. Aturan lama menghitung jam kerja dari selisih masuk−pulang, sehingga hari dengan clock-in saja = 0 jam = **tidak hadir sama sekali**, padahal orangnya datang.
- **Aturan baru (lib/stats.js):** clock-in tanpa clock-out → **0,5 hari**. Hari dengan masuk+pulang tetap dihitung dari selisihnya (kurang dari ambang ½ hari → 0,5; sisanya 1).
- Terkait: punch dini yang **sendirian** (mis. 05:50 tanpa punch lain ≥ shift start) tidak lagi dihapus carryover — dipertahankan sebagai clock-in hari itu (0,5) alih-alih "absen". Carryover ke hari sebelumnya tetap hanya berlaku bila hari sebelumnya belum punya pulang (perilaku v1.1, tidak diubah).

### 2. Cetak Semua (batch print)
- Tombol **"🖨️ Cetak Semua (N)"** di daftar karyawan: koneksi Bluetooth **satu kali**, lalu setiap karyawan dicetak satu struk penuh + separator feed/cut antar struk. Koneksi diputus baik saat sukses maupun gagal (`lib/bluetooth.js` — `printBluetoothBatch`). Progres "Mencetak X dari N karyawan..." tampil selama proses.

### 3. Rekap semua karyawan (lihat semua sekaligus + cetak)
- Tombol **"📊 Rekap"**: tabel ringkasan semua karyawan (Nama · Hadir · Absen · TLB · OT + total keseluruhan) sebagai preview di layar — tidak perlu buka satu per satu.
- Tombol **"🖨️"** di sebelahnya mencetak rekap tersebut sebagai satu struk.
- Baris rekap selalu 32 karakter; nama panjang dipotong dengan `…`, durasi dipadatkan (`3j 56m` → `3j56m`) tanpa memotong angka di tengah.
- Statistik di daftar karyawan kini memakai data yang sudah diedit (manual edit ikut terhitung), dengan badge "Diedit" per karyawan (`lib/edits.js` dipakai bersama oleh daftar, detail, dan batch print).

## Bug berat (v1.1)

### 1. Crash saat halaman di-refresh (aplikasi jadi kosong / error merah)
- **Lokasi lama:** `src/App.jsx` — state `employees` dimuat dari `localStorage` lewat `JSON.parse` saja.
- **Penyebab:** `JSON.stringify(Date)` menghasilkan string ISO `"2026-03-09T00:00:00.000Z"`. Setelah reload, `day.date` adalah *string*, bukan `Date`. `formatDate(day.date)` memanggil `date.getDate()` → `TypeError: date.getDate is not a function` → seluruh tab Karyawan blank.
- **Perbaikan:** `lib/storage.js` — `reviveEmployees()` mengubah string ISO kembali menjadi `Date` lokal saat memuat data. `formatDate()` juga dikeraskan (cek `instanceof Date` + valid).

### 2. Tanggal bergeser satu hari (parsing UTC)
- **Lokasi lama:** `parseRaw`/`findPeriod` — `new Date(dateKey)` untuk `"2026-03-09"`.
- **Penyebab:** `new Date("YYYY-MM-DD")` diparse sebagai **UTC tengah malam**; di zona waktu UTC+ (WIB), tanggal berubah jadi satu hari sebelumnya (`08/03` alih-alih `09/03`) — semua tanggal dan hari (Sen/Sel/...) salah.
- **Perbaikan:** `parseLocalDate()` di `lib/time.js` membangun `Date(y, m-1, d)` lokal secara eksplisit; semua parser memakainya.

### 3. Cache edit bocor antar periode & antar karyawan
- **Lokasi lama:** `EmployeeDetail` — key cache `att_edits_${employee.name}`.
- **Penyebab:** Key hanya memakai nama. Upload data periode baru (atau karyawan lain bernama sama) dengan jumlah hari kebetulan sama → edit lama diterapkan diam-diam ke data baru.
- **Perbaikan:** Key sekarang `att_edits_${name}_${period}_${days.length}`.

### 4. Data terpotong di 100 karyawan (tanpa peringatan)
- **Lokasi lama:** `parseFile`/`parseBlockData` — `if (employees.length >= 100) break`.
- **Penyebab:** Sheet dengan >100 karyawan kehilangan sisanya; tidak ada pesan apa pun.
- **Perbaikan:** Loop dibatasi hanya oleh lebar sheet (penjaga anti-infinite-loop 2000 iterasi), jumlah karyawan tidak dibatasi. Dites dengan 130 blok → 130 karyawan terbaca.

## Bug sedang

### 5. Deteksi format salah karena baris header periode
- **Penyebab:** `detectFormat` menghitung baris berpola `YYYY/MM/DD ... HH:MM` sebagai bukti format raw. Baris `Period: 2026/03/09 ~ 2026/03/15` berisi dua tanggal berpasangan → terdeteksi sebagai "raw" walau datanya format blok → parse gagal.
- **Perbaikan:** `isDatetimeCell` kini mensyaratkan **tanggal + jam dalam satu cell**; tanggal tanpa jam (header periode) tidak dihitung.

### 6. Print kolom tidak lurus untuk baris ABSEN
- **Lokasi lama:** `buildEscPos` — `line(\`${d}${pad}ABSEN\`)` dengan `pad` hardcoded.
- **Penyebab:** Baris absen tidak memakai lebar kolom yang sama dengan baris normal (`TGL IN(6) OUT(6) LATE(6) OT`) → kolom LATE/OT tidak sejajar di kertas.
- **Perbaikan:** Baris absen memakai lebar kolom yang sama: `09/03 -     -     0     0`. Garis pemisah juga `'-'.repeat(32)` mengikuti lebar kertas.

### 7. Nama panjang / berdiakritik ditolak parser raw
- **Penyebab:** `nameRE` hanya `[A-Za-z\s'\-\.]{1,30}` — nama Indonesia panjang, mengandung diakritik (é, ñ), atau koma tertolak → karyawan hilang dari hasil.
- **Perbaikan:** Regex menerima huruf Latin+diakritik (`\u00C0-\u024F`) dan nama sampai 40 karakter.

### 8. `XLSX` tanpa import di modul parser file
- **Penyebab:** `parseWorkbook` memakai `XLSX.utils` sebagai global; setelah pemecahan modul, global itu tidak ada → upload file selalu error "XLSX is not defined". (Bug hasil refactor; ketemu lewat tes browser.)
- **Perbaikan:** `import * as XLSX from 'xlsx'` di `lib/parse.js`.

## Bug kecil / kebersihan

### 9. Kebocoran blob URL pada mode Foto
- Setiap foto yang dipilih membuat `URL.createObjectURL` dan tidak pernah di-revoke. Sekarang di-revoke saat ganti foto / saat komponen unmount.

### 10. Pesan error Bluetooth saat user membatalkan pemilihan printer
- `requestDevice` yang dibatalkan user menampilkan "User cancelled" mentah; kini diterjemahkan: "Pemilihan printer dibatalkan."

### 11. Sisa template Vite yang mati
- `src/index.css`, `src/App.css`, `src/assets/*` (hero.png, react.svg, vite.svg), `public/favicon.svg`, `public/icons.svg` tidak pernah dipakai (styling disuntik sebagai string JS di dalam komponen) — dihapus. CSS kini file sungguhan `src/styles.css` yang diimpor `main.jsx`, bukan lagi string JS diinject runtime.

### 12. Error dialog "NotAllowedError" saat abort
- Bagian ini tidak diubah perilakunya (belum terpicu di tes), hanya dicatat.

## Refactor (agar mudah dirawat)

Satu file `App.jsx` 2051 baris dipecah berdasarkan tanggung jawab:

| Modul | Isi |
|---|---|
| `lib/time.js` | util waktu/tanggal |
| `lib/settings.js` | default pengaturan + preset BT |
| `lib/parse.js` | parser file/tempel + deteksi format |
| `lib/stats.js` | statistik + carryover shift malam |
| `lib/escpos.js` | builder ESC/POS + preview |
| `lib/bluetooth.js` | WebBluetooth |
| `lib/ocr.js` | OCR + pembersihan teks |
| `lib/storage.js` | localStorage + revive Date |
| `components/*` | UploadTab, EmployeesTab, EmployeeDetail, EditModal, SettingsTab, Toast |

Perilaku yang dipertahankan dari v1.0 (dites ulang, bukan diubah): carryover hanya menempel punch dini ke hari sebelumnya bila hari sebelumnya belum punya pulang; hari setengah yang masuk siang tetap dihitung terlambat sesuai selisihnya; statistik di daftar karyawan memakai data asli (edit hanya terlihat di detail).
