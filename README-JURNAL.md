# Divisi jurnal kehadiran — Absensi PKL

Modul ini melanjutkan fitur jurnal di repository tim. Perubahan dibuat dari
`main` (commit `25ccbad`) dan tetap kompatibel dengan skema Firestore yang ada.

## Alur fitur

1. **Siswa:** buka menu Jurnal dari halaman Absen. Pilih tanggal kegiatan;
   status presensi, jam masuk, dan jam pulang pada tanggal itu tampil dari
   koleksi `attendance`. Isi judul dan uraian, lalu simpan. Jurnal berstatus
   `menunggu`. Riwayat dapat difilter berdasarkan bulan, status, dan kata kunci.
2. **Pembimbing/admin:** buka menu Jurnal pada Dashboard atau Kelola Akun.
   Lihat nama, kegiatan, presensi, dan status jurnal. Setujui atau minta
   perbaikan dengan catatan yang wajib diisi.
3. **Revisi:** siswa dapat memperbarui jurnal yang menunggu atau perlu
   perbaikan. Jurnal yang diedit kembali berstatus menunggu; catatan sebelumnya
   tetap terlihat. Jurnal disetujui terkunci. Transaksi memeriksa versi data
   agar perubahan yang sudah dibuat orang lain tidak tertimpa.
4. **Rekap:** pilih bulan (dan siswa bagi staf). Ringkasan presensi dihitung per
   tanggal, bukan per jumlah jurnal. Tabel menunjukkan hari, presensi, jam,
   jumlah jurnal dan status pemeriksaan. Hari hadir/terlambat tanpa jurnal
   ditandai; tanpa catatan presensi tidak dianggap alfa. Unduh PDF membawa
   ringkasan, rincian harian, dan isi jurnal.

## Batas tanggung jawab

- Koleksi `journals` tetap memakai field
  `uid`, `tanggal`, `judul`, `uraian`, `statusPersetujuan`, dan
  `catatanPembimbing`. Tidak perlu migrasi data.
- Koleksi `attendance` hanya **dibaca**, dengan pasangan UID + tanggal.
  Modul jurnal tidak menjalankan check-in, check-out, pengajuan izin, atau
  koreksi absensi. Jika belum ada presensi, jurnal masih bisa dicatat.
  Lebih dari satu jurnal per hari tetap diperbolehkan seperti implementasi lama.
- Menggunakan `auth.js` dan konfigurasi Firebase tim tanpa perubahan.
  Aturan Firestore dan indeks tim dipertahankan. Sesuai aturan yang sudah ada,
  siswa melihat data sendiri dan pembimbing/admin memiliki akses staf.
- `css/style.css`, JavaScript autentikasi, presensi, riwayat, dashboard, dan admin
  tidak diubah. Halaman Absen, Dashboard dan Kelola Akun hanya mendapat tautan
  navigasi Jurnal. Manifest hosting hanya ditambah satu helper jurnal.
- Waktu dan tanggal jurnal serta rekap ditampilkan dalam WIB. PDF memakai
  jsPDF yang sudah digunakan repository.

## File divisi jurnal

| File | Fungsi |
| --- | --- |
| `jurnal.html` | Form siswa dan riwayat jurnal |
| `persetujuan-jurnal.html` | Pemeriksaan dan filter status jurnal |
| `rekap.html` | Rekap periode dan ekspor PDF |
| `css/jurnal.css` | Tampilan responsif khusus modul |
| `js/jurnal.js` | Integrasi Firebase, transaksi, UI dan PDF |
| `js/jurnal-data.js` | Logika filter, kalender WIB, penggabungan dan rekap |
| `tests/jurnal-data.test.js` | Pengujian logika jurnal |
| `tests/jurnal-rules.test.js` | Pengujian keamanan dan alur revisi Firestore |

## Menjalankan dan pengujian

Di folder repo, gunakan server statis (misalnya Live Server VS Code atau
`python3 -m http.server 5500`). Jangan buka HTML melalui `file://`, karena
aplikasi menggunakan ES module. Untuk verifikasi manual, login dengan akun
siswa atau pembimbing/admin yang sudah dibuat di Firebase tim. Mulai dari
`index.html`.

Pengujian lokal (rules dipakai hanya pada emulator, bukan database asli):

```sh
npm ci
node --test tests/jurnal-data.test.js
npm run test:rules
npx firebase emulators:exec --only firestore --project demo-absensi-pkl "node --test tests/jurnal-rules.test.js"
npm run siapkan-hosting -- absensi-pkl-absensiyadika
```

Sebelum deployment Firebase, koordinasikan dengan tim. Tidak ada deployment,
perubahan data produksi, atau perubahan konfigurasi Firebase di pekerjaan ini.
