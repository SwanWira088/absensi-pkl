// Wira - menghubungkan UID dari Authentication dengan profil Firestore.
import { db } from "./firebase-config.js";
import { jagaHalaman, keluar } from "./auth.js";
import { collection, doc, getDocsFromServer, runTransaction, updateDoc }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

function ambil(id) {
  return document.getElementById(id);
}
function pesan(teks) {
  ambil("pesanAdmin").textContent = teks;
}

// Hanya jalankan kode kelola akun jika penjaga halaman mengizinkan admin.
jagaHalaman(["admin"], function (profil) {
  ambil("memuat").hidden = true;
  ambil("isiAdmin").hidden = false;
  ambil("sapaan").textContent = "Halo, " + profil.nama;
  ambil("formAkun").addEventListener("submit", daftarAkun);
  ambil("btnMuat").addEventListener("click", muatDaftar);
  ambil("btnKeluar").addEventListener("click", keluar);
  muatDaftar();
});

async function daftarAkun(event) {
  event.preventDefault();
  const tombol = ambil("btnDaftar");
  if (tombol.disabled) return;
  const uid = ambil("uid").value.trim();
  const data = {
    nama: ambil("nama").value.trim(),
    email: ambil("emailAkun").value.trim().toLowerCase(),
    role: ambil("role").value,
    kelas: ambil("kelas").value.trim(),
    tempatPKL: ambil("tempatPKL").value.trim(),
    angkatan: ambil("angkatan").value.trim(),
    aktif: true
  };
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    pesan("UID tidak valid. Salin UID dari Authentication.");
    return;
  }
  if (!data.nama || !data.email) {
    pesan("UID, nama, dan email wajib diisi.");
    return;
  }
  if (data.role === "siswa" && (!data.kelas || !data.tempatPKL || !data.angkatan)) {
    pesan("Untuk siswa, kelas, tempat PKL, dan angkatan wajib diisi.");
    return;
  }
  if (!window.confirm("Pastikan UID dan email berasal dari akun Authentication yang sama. Lanjutkan?")) return;
  tombol.disabled = true;
  pesan("Menyimpan profil...");
  try {
    const alamat = doc(db, "users", uid);
    // Transaksi mencegah dua admin mendaftarkan UID yang sama sekaligus.
    await runTransaction(db, async function (transaksi) {
      const lama = await transaksi.get(alamat);
      if (lama.exists()) throw new Error("UID sudah terdaftar. Profil lama tidak ditimpa.");
      transaksi.set(alamat, data);
    });
    pesan("Profil berhasil dibuat. Coba login dengan akun tersebut untuk memastikan UID dan email benar.");
    ambil("formAkun").reset();
    await muatDaftar();
  } catch (error) {
    pesan("Gagal mendaftarkan: " + error.message);
  } finally {
    tombol.disabled = false;
  }
}

async function muatDaftar() {
  const wadah = ambil("daftarAkun");
  const tombol = ambil("btnMuat");
  if (tombol.disabled) return;
  tombol.disabled = true;
  wadah.textContent = "Memuat data...";
  try {
    const hasil = await getDocsFromServer(collection(db, "users"));
    wadah.textContent = "";
    if (hasil.empty) wadah.textContent = "Belum ada profil.";
    hasil.forEach(function (dokumen) {
      const data = dokumen.data();
      const baris = document.createElement("article");
      baris.className = "baris-akun";
      const nama = document.createElement("strong");
      nama.textContent = data.nama || "Tanpa nama";
      const detail = document.createElement("p");
      detail.textContent = data.email + " | " + data.role + " | " + (data.aktif === true ? "Aktif" : "Nonaktif");
      const uid = document.createElement("p");
      uid.textContent = "UID: " + dokumen.id;
      baris.append(nama, detail, uid);
      // Admin pertama tidak bisa dinonaktifkan lewat halaman ini.
      if (data.role === "siswa" || data.role === "pembimbing") {
        const ubah = document.createElement("button");
        ubah.type = "button";
        ubah.className = "tombol garis";
        ubah.textContent = data.aktif === true ? "Nonaktifkan" : "Aktifkan kembali";
        ubah.addEventListener("click", async function () {
          if (!window.confirm(ubah.textContent + " profil " + data.nama + "?")) return;
          ubah.disabled = true;
          try {
            await updateDoc(doc(db, "users", dokumen.id), { aktif: data.aktif !== true });
            pesan("Status profil berhasil diubah.");
            await muatDaftar();
          } catch (error) {
            pesan("Gagal mengubah status: " + error.message);
          } finally {
            ubah.disabled = false;
          }
        });
        baris.appendChild(ubah);
      }
      wadah.appendChild(baris);
    });
  } catch (error) {
    wadah.textContent = "Daftar gagal dimuat: " + error.message;
  } finally {
    tombol.disabled = false;
  }
}
