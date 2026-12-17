
import { jagaHalaman, keluar } from "./auth.js";
import { db } from "./firebase-config.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Mengambil elemen HTML
function ambil(id) {
  return document.getElementById(id);
}

// Membuat format tanggal YYYY-MM-DD
function formatTanggal(tanggal) {
  const tahun = tanggal.getFullYear();
  const bulan = String(tanggal.getMonth() + 1).padStart(2, "0");
  const hari = String(tanggal.getDate()).padStart(2, "0");

  return `${tahun}-${bulan}-${hari}`;
}

// Menampilkan angka pada dashboard
function tampilkanAngka(id, angka) {
  const elemen = ambil(id);

  if (elemen) {
    elemen.textContent = angka;
  }
}

// Membuat grafik kehadiran 7 hari
function tampilkanGrafik(dataAbsensi) {
  const wadah = ambil("grafik-kehadiran");

  if (!wadah) return;

  wadah.innerHTML = "";

  const daftarHari = [];

  for (let i = 6; i >= 0; i--) {
    const tanggal = new Date();
    tanggal.setDate(tanggal.getDate() - i);

    daftarHari.push({
      tanggal: formatTanggal(tanggal),
      label: tanggal.toLocaleDateString("id-ID", {
        weekday: "short"
      })
    });
  }

  const jumlahPerHari = daftarHari.map(hari => {
    return dataAbsensi.filter(data =>
      data.tanggal === hari.tanggal &&
      ["hadir", "terlambat"].includes(
        String(data.status || "").toLowerCase()
      )
    ).length;
  });

  const nilaiMaksimal = Math.max(...jumlahPerHari, 1);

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

// Mengambil dan menampilkan data dashboard
async function muatDashboard(profil) {
  const pesan = ambil("pesan-dashboard");

  try {
    if (pesan) {
      pesan.textContent = "Sedang mengambil data Firebase...";
    }

    // Membaca role dengan aman
    const role = String(profil.role || "")
      .trim()
      .toLowerCase();

    const siswa = role === "siswa";

    // Mengubah label berdasarkan role
    const labelTotal = ambil("label-total-siswa");

    if (labelTotal) {
      labelTotal.textContent = siswa
        ? "Akun saya"
        : "Total siswa";
    }

    const hariIni = formatTanggal(new Date());

    const awalTujuhHari = new Date();
    awalTujuhHari.setDate(awalTujuhHari.getDate() - 6);

    const tanggalAwal = formatTanggal(awalTujuhHari);

    let dataAbsensi = [];
    let dataJurnal = [];
    let totalSiswa = 0;

    if (siswa) {
      // Siswa hanya mengambil data miliknya sendiri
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

      dataAbsensi = absensi.docs
        .map(d => d.data())
        .filter(data =>
          data.tanggal >= tanggalAwal &&
          data.tanggal <= hariIni
        );

      dataJurnal = jurnal.docs.map(d => d.data());

      totalSiswa = 1;

    } else {
      // Admin dan pembimbing mengambil data keseluruhan
      const [absensi, jurnal, siswaAktif] = await Promise.all([
        getDocs(
          query(
            collection(db, "attendance"),
            where("tanggal", ">=", tanggalAwal),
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

      dataAbsensi = absensi.docs.map(d => d.data());
      dataJurnal = jurnal.docs.map(d => d.data());

      totalSiswa = siswaAktif.size;
    }

    // Menghitung kehadiran hari ini
    const jumlahHadir = dataAbsensi.filter(data =>
      data.tanggal === hariIni &&
      ["hadir", "terlambat"].includes(
        String(data.status || "").toLowerCase()
      )
    ).length;

    // Menghitung jurnal menunggu
    const jumlahJurnal = dataJurnal.length;

    // Menampilkan angka
    tampilkanAngka("jumlah-hadir", jumlahHadir);
    tampilkanAngka("jurnal-menunggu", jumlahJurnal);
    tampilkanAngka("total-siswa", totalSiswa);

    // Menampilkan grafik
    tampilkanGrafik(dataAbsensi);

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

// Menjaga akses dashboard berdasarkan role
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

// Tombol keluar
const tombolKeluar = ambil("tombol-keluar");

if (tombolKeluar) {
  tombolKeluar.addEventListener("click", keluar);
}
