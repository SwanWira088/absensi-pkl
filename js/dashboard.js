
import { jagaHalaman, keluar } from "./auth.js";
import { db } from "./firebase-config.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Mengambil elemen HTML berdasarkan ID
function ambil(id) {
  return document.getElementById(id);
}

// Mendapatkan tanggal hari ini
function tanggalHariIni() {
  const sekarang = new Date();

  const tahun = sekarang.getFullYear();
  const bulan = String(sekarang.getMonth() + 1).padStart(2, "0");
  const tanggal = String(sekarang.getDate()).padStart(2, "0");

  return `${tahun}-${bulan}-${tanggal}`;
}

// Menampilkan angka ke dashboard
function tampilkanAngka(id, angka) {
  const elemen = ambil(id);

  if (elemen) {
    elemen.textContent = angka;
  }
}

// Mengambil data dashboard
async function muatDashboard(profil) {
  const pesan = ambil("pesan-dashboard");

  try {
    pesan.textContent = "Sedang mengambil data Firebase...";

    const siswa = profil.role === "siswa";
    const hariIni = tanggalHariIni();

    let dataAbsensi;
    let dataJurnal;
    let totalSiswa;

  if (siswa) {
  const [absensi, jurnal, siswaTerdaftar] = await Promise.all([
    getDocs(query(collection(db, "attendance"),
      where("uid", "==", profil.uid),
      where("tanggal", "==", hariIni)
    )),
    getDocs(query(collection(db, "journals"),
      where("uid", "==", profil.uid),
      where("statusPersetujuan", "==", "menunggu")
    )),
    getDocs(query(collection(db, "users"),
      where("role", "==", "siswa")
    ))
  ]);

  dataAbsensi = absensi.docs.map(d => d.data());
  dataJurnal = jurnal.docs.map(d => d.data());
  totalSiswa = siswaTerdaftar.size;
}

    else {
      // Admin dan pembimbing mengambil ringkasan seluruh siswa.
      const [absensi, jurnal, siswaAktif] = await Promise.all([
        getDocs(query(
          collection(db, "attendance"),
          where("tanggal", "==", hariIni)
        )),

        getDocs(query(
          collection(db, "journals"),
          where("statusPersetujuan", "==", "menunggu")
        )),

        getDocs(query(
          collection(db, "users"),
          where("role", "==", "siswa"),
          where("aktif", "==", true)
        ))
      ]);

      dataAbsensi = absensi.docs.map(d => d.data());
      dataJurnal = jurnal.docs.map(d => d.data());
      totalSiswa = siswaAktif.size;
    }

    // Menghitung jumlah siswa yang hadir hari ini.
    const jumlahHadir = dataAbsensi.filter(data =>
      data.status === "hadir"
    ).length;

    // Menghitung jumlah jurnal yang menunggu.
    const jumlahJurnal = dataJurnal.length;

    // Menampilkan hasil perhitungan.
    tampilkanAngka("jumlah-hadir", jumlahHadir);
    tampilkanAngka("jurnal-menunggu", jumlahJurnal);
    tampilkanAngka("total-siswa", totalSiswa);

    pesan.textContent = "Data dashboard berhasil dimuat.";

  } catch (error) {
    console.error("Kesalahan dashboard:", error);

    pesan.textContent =
      "Gagal mengambil data: " + error.message;
  }
}

// Memeriksa akses pengguna.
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

// Tombol keluar.
const tombolKeluar = ambil("tombol-keluar");

if (tombolKeluar) {
  tombolKeluar.addEventListener("click", keluar);
}
