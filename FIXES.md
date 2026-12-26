# Perbaikan v1.1 → v1.2 → v1.3 → v1.4 → v1.5 → v1.6 → v1.7

Diuji dengan `node scripts/test.mjs` (v1.7: 125 assertion lulus), `npm run build`, dan uji browser end-to-end termasuk kasus nyata: LINA 14–18/12 (½ hari keluar 12:33, minus OT −6m, Hadir 3.5), kompensasi (masuk 07:45 telat 15m, OT kotor 40m → bersih 25m), dan slip A5 2-per-halaman (2 slip + garis potong dalam 1 halaman, kolom Hadir 1/½/A).

## Perubahan v1.7 — slip ringkas: A5 default, tanpa judul/tanda tangan, 2 slip per halaman

Masukan pemakai: header dobel (perusahaan + "SLIP ABSENSI KARYAWAN" — tidak perlu), kolom tanda tangan tidak perlu (informasional), kolom Keterangan ganti penanda sederhana, cetak di A5 hanya terisi 50–60% dan angka kecil.

- **Ukuran kertas jadi pengaturan**: A5 (default), A4, B5, Letter + orientasi portrait/landscape — `@page` mengikuti, jadi slip tidak lagi "dipaksa kecil" oleh penskalaan A4→A5; angka tercetak ukuran penuh.
- **Header tunggal opsional**: hanya baris perusahaan bila diisi (kosong = tanpa header sama sekali); judul "SLIP ABSENSI KARYAWAN" dihapus.
- **Blok tanda tangan & tanggal dihapus** (Karyawan/HRD) — murni informasional.
- **Kolom Keterangan → kolom Hadir** dengan penanda sederhana: `1` (hadir penuh), `½` (setengah hari), `A` (absen).
- **2 slip per halaman** (toggle): hemat kertas — 2 karyawan per lembar dengan garis putus-putus "✂ potong di sini", slip ganjil tetap dapat halaman sendiri; otomatis aktif tiap 2 karyawan.
- **Ukuran font tabel menyesuaikan jumlah hari**: mingguan besar (12.5pt), sebulan penuh mengecil bertahap (≥25 hari → 9.5pt) supaya tetap muat satu halaman; 2-per-halaman memakai tingkat lebih kecil.
- Tombol berganti nama: "Cetak Slip" (toolbar: semua karyawan terlihat; detail: satu karyawan).

## Perubahan v1.6 — cetak ke printer biasa (A4, non-thermal)

Permintaan: cetak ke printer desktop biasa, bukan thermal Bluetooth, satu karyawan per halaman.

- **Cetak A4** membuka dialog print bawaan browser (bisa pilih printer apa pun yang terpasang di komputer/HP — inkjet, laser, PDF). Tidak lewat Bluetooth sama sekali.
- **Satu karyawan per halaman**: tiap slip karyawan punya `page-break-after`, slip terakhir tanpa break (tidak ada halaman kosong di belakang).
- **Format slip A4**: header nama perusahaan (pengaturan baru "Nama Perusahaan (slip A4)", fallback "Slip Absensi Karyawan"), judul SLIP ABSENSI KARYAWAN, tabel hari (Tgl/Hari/Masuk/Keluar/Tlb/Lembur/Keterangan dengan baris ABSEN dan ½ hari), 4 kotak total (Hadir/Absen/Terlambat/Lembur), blok tanda tangan Karyawan & HRD dengan tanggal Indonesia.
- **Dua tombol baru**: "📄 A4" di toolbar Karyawan (mencetak semua karyawan yang terlihat setelah filter/cari) dan "📄 Cetak A4" di halaman detail per karyawan (satu slip saja).
- Teknis: dokumen dirender dalam `iframe` tersembunyi lalu `window.print()` di iframe — data (nama, ID, perusahaan) di-escape HTML sebelum disuntikkan.

## Perubahan v1.5 — kompensasi terlambat↔OT (net & signed)

Kasus pembanding: masuk 07:45 (telat 15m dari batas 07:30), pulang dengan OT 40m → OT seharusnya **25m** (40 − 15).

- **Kompensasi kini default NYALA** (toggle "Kompensasi (terlambat mengurangi OT)" di Pengaturan → Jadwal Kerja). Terlambat mengurangi OT hari yang sama, net.
- **Signed, tidak di-clip 0:** bila terlambat > OT, hari itu OT-nya negatif (contoh: telat 60m, OT 10m → −50m) — konsisten dengan minus OT v1.4.
- Matikan toggle → OT murni tanpa potongan terlambat (perilaku v1.4).
- Terlambat tetap dilaporkan apa adanya di kolom LATE / Tot.Terlambat — kompensasi hanya memotong OT.

Struk verifikasi (nyata di browser): `14/12 07:45 17:40 15m 25m` · Tot.Terlambat 15m · Tot.Lembur 25m.

## Perubahan v1.4 — logika ½ hari berbasis jam PULANG + minus OT

Kasus pembanding (minggu LINA, masuk 07:0x, keluar 12:33): pulang 12:33 dengan 5j21m kerja dihitung hari penuh oleh aturan lama (ambang ½ hari = jam kerja), dan tidak ada OT negatif.

### 1. ½ hari kini ditentukan jam PULANG (out-time based)
- **Pulang sebelum "Batas Pulang ½ Hari" (default 13:00) → hari itu ½**, berapa pun jam kerjanya — keluar 12:33 = ½ hari.
- Aturan lama tetap sebagai fallback: jam kerja < ambang (default 5j) → ½; clock-in tanpa clock-out → ½.
- Kasus "masuk siang, kerja pendek, pulang sore" (mis. 12:00–15:00, 3j kerja): ½ hari via fallback, dan karena mereka hanya berutang setengah hari, OT diukur terhadap jam selesai ½ hari (12:00) → OT +3j, bukan utang palsu −2j.

### 2. Minus OT (OT negatif saat pulang cepat) — toggle `otMinus`
- Hari ½: OT diukur terhadap **"Jam Selesai ½ Hari" (default 12:00)** — pulang 11:54 → **−6m**.
- Hari penuh: OT dihitung dari jam kerja berakhir; pulang tepat 17:00 → 0 (grace keluar tidak menciptakan "utang" palsu −5m), pulang 17:30 → +25m (grace +5 tetap untuk OT positif, konsisten v1.2).
- Toggle mati → perilaku lama (OT tidak pernah negatif, di-clip ke 0).

### 3. Kompensasi terlambat↔OT — toggle `otLateCompensation` (default mati)
- Menyalanya: menit keterlambatan mengurangi OT hari yang sama (net), minimal 0.

### 4. Pengaturan baru (Pengaturan → Jadwal Kerja)
- Jam Selesai ½ Hari (default 12:00) · Batas Pulang ½ Hari (default 13:00) · toggle Minus OT (default nyala) · toggle Kompensasi (default mati).

### 5. Tampilan angka negatif
- `minsToDisplay` kini signed: −6m, −1j 30m — tampil di struk, preview, dan rekap.

Hasil minggu LINA dengan aturan baru: 14/12 penuh OT 1j40m · 15/12 ½ OT −6m · 16/12 penuh OT 1j18m · 17/12 ½ OT 33m · 18/12 ½ (tanpa pulang) — **Hadir 3,5 · Tot.Lembur 3j25m**.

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
