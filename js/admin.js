// Wira — halaman admin. Semua akses data tetap melalui Firebase dan Rules.
import { db } from "./firebase-config.js";
import { jagaHalaman, keluar } from "./auth.js";
import { collection, doc, getDocsFromServer, runTransaction, updateDoc }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

let daftar = []; // data hasil pembacaan server, hanya disimpan di memori
let dataSiap = false;
let sedangMengubah = false;
let halamanSiap = false;

function ambil(id) { return document.getElementById(id); }
function pesan(teks, jenis = "info") {
  ambil("pesanAdmin").textContent = teks;
  ambil("pesanAdmin").dataset.jenis = jenis;
}

// 1. Navigasi dan tema, tidak mengubah data pengguna.
function bukaHalaman(nama) {
  const judul = { ringkasan: "Ringkasan", pengguna: "Pengguna", daftar: "Daftar akun" };
  if (!judul[nama]) return;
  for (const kunci of Object.keys(judul)) {
    ambil("halaman-" + kunci).hidden = kunci !== nama;
  }
  for (const tombol of document.querySelectorAll("[data-halaman]")) {
    if (tombol.dataset.halaman === nama) tombol.setAttribute("aria-current", "page");
    else tombol.removeAttribute("aria-current");
  }
  ambil("judulHalaman").textContent = judul[nama];
  window.scrollTo(0, 0);
}
function aturTema(tema) {
  if (!["aurora", "frost", "dusk"].includes(tema)) tema = "aurora";
  document.documentElement.dataset.tema = tema;
  ambil("tema").value = tema;
  try { localStorage.setItem("presence-admin-tema", tema); } catch (error) { /* penyimpanan opsional */ }
}
function jamWib() {
  const sekarang = new Date();
  ambil("jamWib").textContent = sekarang.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  ambil("tanggalWib").textContent = sekarang.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
function aturForm() {
  const siswa = ambil("role").value === "siswa";
  for (const id of ["kelas", "tempatPKL", "angkatan"]) ambil(id).required = siswa;
  ambil("petunjukRole").textContent = siswa ? "Kelas, tempat PKL, dan angkatan wajib untuk siswa." : "Kelas, tempat PKL, dan angkatan opsional untuk pembimbing.";
}

// 2. Penjaga halaman asli. Tidak mengubah autentikasi atau Security Rules.
jagaHalaman(["admin"], function (profil) {
  if (halamanSiap) return;
  halamanSiap = true;
  ambil("memuat").hidden = true;
  ambil("isiAdmin").hidden = false;
  ambil("sapaan").textContent = "Halo, " + (profil.nama || "Administrator") + ".";
  ambil("namaAdmin").textContent = profil.nama || "Administrator";
  ambil("inisialAdmin").textContent = (profil.nama || "A").charAt(0).toUpperCase();
  for (const tombol of document.querySelectorAll("[data-halaman], [data-buka]")) {
    tombol.addEventListener("click", function () { bukaHalaman(tombol.dataset.halaman || tombol.dataset.buka); });
  }
  let tema = "aurora";
  try { tema = localStorage.getItem("presence-admin-tema") || tema; } catch (error) { /* tema default */ }
  aturTema(tema);
  ambil("tema").addEventListener("change", function () { aturTema(ambil("tema").value); });
  jamWib();
  setInterval(jamWib, 1000);
  ambil("role").addEventListener("change", aturForm);
  aturForm();
  ambil("formAkun").addEventListener("submit", daftarAkun);
  ambil("btnMuat").addEventListener("click", muatDaftar);
  ambil("btnKeluar").addEventListener("click", async function () {
    ambil("btnKeluar").disabled = true;
    try { await keluar(); } catch (error) { pesan("Gagal keluar: " + error.message, "gagal"); ambil("btnKeluar").disabled = false; }
  });
  ambil("cariAkun").addEventListener("input", tampilDaftar);
  ambil("filterRole").addEventListener("change", tampilDaftar);
  ambil("filterStatus").addEventListener("change", tampilDaftar);
  muatDaftar();
});

// 3. Pendaftaran profil. Skema, transaksi dan validasi lama dipertahankan.
async function daftarAkun(event) {
  event.preventDefault();
  const tombol = ambil("btnDaftar");
  if (tombol.disabled || sedangMengubah || ambil("btnMuat").disabled) return;
  const uid = ambil("uid").value.trim();
  const data = {
    nama: ambil("nama").value.trim(), email: ambil("emailAkun").value.trim().toLowerCase(),
    role: ambil("role").value, kelas: ambil("kelas").value.trim(),
    tempatPKL: ambil("tempatPKL").value.trim(), angkatan: ambil("angkatan").value.trim(), aktif: true
  };
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) { pesan("UID tidak valid. Salin UID dari Authentication.", "gagal"); return; }
  if (!data.nama || !data.email) { pesan("UID, nama, dan email wajib diisi.", "gagal"); return; }
  if (!["siswa", "pembimbing"].includes(data.role)) { pesan("Peran tidak valid.", "gagal"); return; }
  if (data.role === "siswa" && (!data.kelas || !data.tempatPKL || !data.angkatan)) {
    pesan("Untuk siswa, kelas, tempat PKL, dan angkatan wajib diisi.", "gagal"); return;
  }
  if (!window.confirm("Pastikan UID dan email berasal dari akun Authentication yang sama. Lanjutkan?")) return;
  sedangMengubah = true;
  tombol.disabled = true;
  pesan("Menyimpan profil...");
  try {
    const alamat = doc(db, "users", uid);
    await runTransaction(db, async function (transaksi) {
      const lama = await transaksi.get(alamat);
      if (lama.exists()) throw new Error("UID sudah terdaftar. Profil lama tidak ditimpa.");
      transaksi.set(alamat, data);
    });
    pesan("Profil berhasil dibuat. Coba login dengan akun tersebut untuk memastikan UID dan email benar.", "ok");
    ambil("formAkun").reset();
    aturForm();
    await muatDaftar();
    bukaHalaman("pengguna");
  } catch (error) { pesan("Gagal mendaftarkan: " + error.message, "gagal"); }
  finally { tombol.disabled = false; sedangMengubah = false; tampilDaftar(); }
}

// 4. Baca ulang data asli dari server. Angka kosong jika permintaan gagal.
function statusData(teks, status) {
  ambil("statusData").textContent = teks;
  ambil("statusData").dataset.status = status;
}
async function muatDaftar() {
  const tombol = ambil("btnMuat");
  if (tombol.disabled) return;
  tombol.disabled = true;
  ambil("daftarAkun").setAttribute("aria-busy", "true");
  statusData("Memuat dari server…", "loading");
  dataSiap = false;
  tampilRingkasan();
  ambil("daftarAkun").textContent = "Memuat data...";
  ambil("hasilCari").textContent = "";
  try {
    const hasil = await getDocsFromServer(collection(db, "users"));
    daftar = [];
    hasil.forEach(function (dokumen) { daftar.push({ id: dokumen.id, data: dokumen.data() }); });
    daftar.sort(function (a, b) { return String(a.data.nama || "").localeCompare(String(b.data.nama || ""), "id"); });
    dataSiap = true;
    statusData("Data berhasil dimuat", "ok");
    ambil("waktuMuat").textContent = "Terakhir dimuat: " + new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB";
  } catch (error) {
    daftar = [];
    statusData("Gagal memuat data", "error");
    ambil("waktuMuat").textContent = "Muat ulang dari menu Pengguna.";
    pesan("Daftar gagal dimuat: " + error.message, "gagal");
  } finally {
    tombol.disabled = false;
    ambil("daftarAkun").setAttribute("aria-busy", "false");
    tampilRingkasan();
    tampilDaftar();
  }
}
function tampilRingkasan() {
  const aktif = daftar.filter(function (a) { return a.data.aktif === true; }).length;
  const persen = daftar.length ? Math.round(aktif / daftar.length * 100) : 0;
  ambil("totalAkun").textContent = dataSiap ? daftar.length : "—";
  ambil("totalSiswa").textContent = dataSiap ? daftar.filter(function (a) { return a.data.role === "siswa"; }).length : "—";
  ambil("totalPembimbing").textContent = dataSiap ? daftar.filter(function (a) { return a.data.role === "pembimbing"; }).length : "—";
  ambil("totalAktif").textContent = dataSiap ? aktif : "—";
  ambil("jumlahAktif").textContent = dataSiap ? aktif : "—";
  ambil("jumlahNonaktif").textContent = dataSiap ? daftar.length - aktif : "—";
  ambil("barAktif").style.width = (dataSiap ? persen : 0) + "%";
  if (dataSiap) ambil("progressAktif").setAttribute("aria-valuenow", persen);
  else ambil("progressAktif").removeAttribute("aria-valuenow");
  ambil("keteranganAktif").textContent = dataSiap ? persen + "% dari profil yang terdaftar aktif. Ini bukan jumlah pengguna online." : "Data belum tersedia.";
}

// 5. Filter lokal tanpa menambah pembacaan Firebase. textContent mencegah injeksi HTML.
function elemen(tag, teks, kelas) {
  const el = document.createElement(tag);
  el.textContent = teks;
  if (kelas) el.className = kelas;
  return el;
}
function tampilDaftar() {
  const wadah = ambil("daftarAkun");
  if (!dataSiap) {
    wadah.textContent = ambil("btnMuat").disabled ? "Memuat data..." : "Data belum tersedia. Tekan Muat ulang.";
    return;
  }
  const cari = ambil("cariAkun").value.trim().toLowerCase();
  const role = ambil("filterRole").value;
  const status = ambil("filterStatus").value;
  const hasil = daftar.filter(function (akun) {
    const d = akun.data;
    const teks = [akun.id, d.nama, d.email, d.kelas, d.tempatPKL, d.angkatan].join(" ").toLowerCase();
    return teks.includes(cari) && (role === "semua" || d.role === role) && (status === "semua" || (status === "aktif") === (d.aktif === true));
  });
  wadah.textContent = "";
  ambil("hasilCari").textContent = hasil.length + " dari " + daftar.length + " profil";
  if (!hasil.length) wadah.textContent = "Tidak ada profil yang cocok.";
  for (const akun of hasil) {
    const d = akun.data;
    const baris = elemen("article", "", "baris-akun");
    const avatar = elemen("span", String(d.nama || "?").charAt(0).toUpperCase(), "avatar");
    avatar.setAttribute("aria-hidden", "true");
    const detail = elemen("div", "", "detail");
    detail.append(elemen("strong", d.nama || "Tanpa nama"), elemen("p", (d.email || "—") + " · " + (d.role || "—")), elemen("small", [d.kelas, d.tempatPKL, d.angkatan].filter(Boolean).join(" · ")), elemen("small", "UID: " + akun.id));
    const aksi = elemen("div", "", "aksi");
    aksi.appendChild(elemen("span", d.aktif === true ? "Aktif" : "Nonaktif", "status-pill " + (d.aktif === true ? "aktif" : "nonaktif")));
    if (d.role === "siswa" || d.role === "pembimbing") {
      const tombol = elemen("button", d.aktif === true ? "Nonaktifkan" : "Aktifkan kembali", "tombol garis");
      tombol.type = "button";
      tombol.disabled = sedangMengubah;
      tombol.addEventListener("click", function () { ubahStatus(akun, tombol); });
      aksi.appendChild(tombol);
    }
    baris.append(avatar, detail, aksi);
    wadah.appendChild(baris);
  }
}
async function ubahStatus(akun, tombol) {
  if (sedangMengubah || ambil("btnMuat").disabled) return;
  if (!window.confirm(tombol.textContent + " profil " + akun.data.nama + "?")) return;
  sedangMengubah = true;
  tampilDaftar();
  try {
    await updateDoc(doc(db, "users", akun.id), { aktif: akun.data.aktif !== true });
    pesan("Status profil berhasil diubah.", "ok");
    await muatDaftar();
  } catch (error) { pesan("Gagal mengubah status: " + error.message, "gagal"); }
  finally { sedangMengubah = false; tampilDaftar(); }
}
