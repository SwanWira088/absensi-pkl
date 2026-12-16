
// ==========================================
// DASHBOARD ABSENSI PKL
// Ringkasan kehadiran, jurnal, dan grafik 7 hari
// ==========================================

import { jagaHalaman, keluar } from "./auth.js";
import { db } from "./firebase-config.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// ==========================================
// 1. MENGAMBIL ELEMEN HTML
// ==========================================

function ambil(id) {
  return document.getElementById(id);
}


// ==========================================
// 2. MENDAPATKAN TANGGAL HARI INI
// Format: YYYY-MM-DD
// ==========================================

function tanggalHariIni() {
  const sekarang = new Date();

  const tahun = sekarang.getFullYear();
  const bulan = String(sekarang.getMonth() + 1).padStart(2, "0");
  const tanggal = String(sekarang.getDate()).padStart(2, "0");

  return `${tahun}-${bulan}-${tanggal}`;
}


// ==========================================
// 3. MENGUBAH ANGKA PADA KARTU DASHBOARD
// ==========================================

function tampilkanAngka(id, angka) {
  const elemen = ambil(id);

  if (elemen) {
    elemen.textContent = angka;
  }
}


// ==========================================
// 4. MENAMPILKAN GRAFIK 7 HARI TERAKHIR
// ==========================================

function tampilkanGrafik(dataAbsensi) {
  const wadah = ambil("grafik-kehadiran");

  if (!wadah) return;

  wadah.innerHTML = "";

  const daftarHari = [];

  // Membuat daftar tanggal selama 7 hari
  for (let i = 6; i >= 0; i--) {
    const tanggal = new Date();
    tanggal.setDate(tanggal.getDate() - i);

    const tahun = tanggal.getFullYear();
    const bulan = String(tanggal.getMonth() + 1).padStart(2, "0");
    const hari = String(tanggal.getDate()).padStart(2, "0");

    daftarHari.push({
      tanggal: `${tahun}-${bulan}-${hari}`,
      label: tanggal.toLocaleDateString("id-ID", {
        weekday: "short"
      })
    });
  }

  // Menghitung jumlah kehadiran setiap hari
  const jumlahPerHari = daftarHari.map(hari => {
    return dataAbsensi.filter(data =>
      data.tanggal === hari.tanggal &&
      ["hadir", "terlambat"].includes(data.status)
    ).length;
  });

  const nilaiMaksimal = Math.max(...jumlahPerHari, 1);

  // Membuat batang grafik
  daftarHari.forEach((hari, index) => {
    const jumlah = jumlahPerHari[index];

    const kolom = document.createElement("div");
    kolom.className = "kolom-grafik";

    const angka = document.createElement("strong");
    angka.textContent = jumlah;

    const batang = document.createElement("div");
    batang.className = "batang-grafik";

    batang.style.height =
      `${Math.max((jumlah / nilaiMaksimal) * 150, 4)}px`;

    const label = document.createElement("span");
    label.textContent = hari.label;

    kolom.append(angka, batang, label);
    wadah.appendChild(kolom);
  });
}


// ==========================================
// 5. MENGAMBIL DATA DASHBOARD DARI FIREBASE
// ==========================================

async function muatDashboard(profil) {
  const pesan = ambil("pesan-dashboard");

  try {
    if (pesan) {
      pesan.textContent = "Sedang mengambil data Firebase...";
    }

    const hariIni = tanggalHariIni();

    // Menghitung tanggal 6 hari sebelum hari ini
    const tanggalAwal = new Date();
    tanggalAwal.setDate(tanggalAwal.getDate() - 6);

    const tahun = tanggalAwal.getFullYear();
    const bulan = String(tanggalAwal.getMonth() + 1).padStart(2, "0");
    const hari = String(tanggalAwal.getDate()).padStart(2, "0");

    const awalTujuhHari = `${tahun}-${bulan}-${hari}`;

    let dataAbsensi = [];
    let dataJurnal = [];
    let totalSiswa = 0;


    // ======================================
    // JIKA PENGGUNA LOGIN SEBAGAI SISWA
    // ======================================

    if (profil.role === "siswa") {

      const [absensi, jurnal] = await Promise.all([
        getDocs(
          query(
            collection(db, "attendance"),
            where("uid", "==", profil.uid)
          )
        ),

        getDocs(
          query(
            collection(db, "journals"),
            where("uid", "==", profil.uid),
            where("statusPersetujuan", "==", "menunggu")
          )
        )
      ]);

      // Mengambil absensi milik siswa dalam 7 hari terakhir
      dataAbsensi = absensi.docs
        .map(dokumen => dokumen.data())
        .filter(data =>
          data.tanggal >= awalTujuhHari &&
          data.tanggal <= hariIni
        );

      dataJurnal = jurnal.docs.map(dokumen => dokumen.data());

      // Siswa hanya melihat akun miliknya sendiri
      totalSiswa = 1;


    // ======================================
    // JIKA PENGGUNA LOGIN SEBAGAI ADMIN
    // ATAU PEMBIMBING
    // ======================================

    } else {

      const [absensi, jurnal, siswaAktif] = await Promise.all([
        getDocs(
          query(
            collection(db, "attendance"),
            where("tanggal", ">=", awalTujuhHari),
            where("tanggal", "<=", hariIni)
          )
        ),

        getDocs(
          query(
            collection(db, "journals"),
            where("statusPersetujuan", "==", "menunggu")
          )
        ),

        getDocs(
          query(
            collection(db, "users"),
            where("role", "==", "siswa"),
            where("aktif", "==", true)
          )
        )
      ]);

      dataAbsensi = absensi.docs.map(dokumen => dokumen.data());

      dataJurnal = jurnal.docs.map(dokumen => dokumen.data());

      totalSiswa = siswaAktif.size;
    }


    // ======================================
    // 6. MENGHITUNG KEHADIRAN HARI INI
    // ======================================

    const jumlahHadir = dataAbsensi.filter(data =>
      data.tanggal === hariIni &&
      ["hadir", "terlambat"].includes(data.status)
    ).length;


    // ======================================
    // 7. MENGHITUNG JURNAL MENUNGGU
    // ======================================

    const jumlahJurnal = dataJurnal.length;


    // ======================================
    // 8. MENAMPILKAN HASIL KE KARTU
    // ======================================

    tampilkanAngka("jumlah-hadir", jumlahHadir);

    tampilkanAngka("jurnal-menunggu", jumlahJurnal);

    tampilkanAngka("total-siswa", totalSiswa);


    // ======================================
    // 9. MENAMPILKAN GRAFIK 7 HARI
    // ======================================

    tampilkanGrafik(dataAbsensi);


    // Pesan jika semua data berhasil dimuat
    if (pesan) {
      pesan.textContent = "Data dashboard berhasil dimuat.";
    }

  } catch (error) {

    console.error("Kesalahan dashboard:", error);

    if (pesan) {
      pesan.textContent =
        "Gagal mengambil data: " + error.message;
    }
  }
}


// ==========================================
// 10. MENJAGA HALAMAN SESUAI PERAN PENGGUNA
// ==========================================

jagaHalaman(
  ["siswa", "pembimbing", "admin"],
  function (profil) {

    const sapaan = ambil("sapa");

    if (sapaan) {
      sapaan.textContent =
        "Halo, " + (profil.nama || "Pengguna");
    }

    muatDashboard(profil);
  }
);


// ==========================================
// 11. TOMBOL KELUAR
// ==========================================

const tombolKeluar = ambil("tombol-keluar");

if (tombolKeluar) {
  tombolKeluar.addEventListener("click", keluar);
}
