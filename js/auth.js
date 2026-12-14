// Wira - autentikasi, logout, dan penjaga halaman.
// Authentication memeriksa email/password. Firestore menyimpan profil.
import { auth, db } from "./firebase-config.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDocFromServer }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Baca profil terbaru dari server, bukan hanya cache.
async function ambilProfil(user) {
  const hasil = await getDocFromServer(doc(db, "users", user.uid));
  if (!hasil.exists()) throw new Error("Profil belum dibuat oleh admin.");
  const profil = hasil.data();
  if (profil.aktif !== true) throw new Error("Akun tidak aktif. Hubungi admin.");
  if (typeof profil.email !== "string" || !user.email ||
      profil.email.toLowerCase() !== user.email.toLowerCase()) {
    throw new Error("Email profil dan Authentication tidak cocok. Hubungi admin.");
  }
  if (!halamanPeran(profil.role)) throw new Error("Peran akun tidak dikenal.");
  profil.uid = user.uid;
  return profil;
}

function halamanPeran(role) {
  if (role === "siswa") return "absen.html";
  if (role === "admin") return "admin.html";
  if (role === "pembimbing") return "dashboard.html";
  return "";
}

function pesanError(error) {
  if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password" || error.code === "auth/user-not-found") return "Email atau password salah.";
  if (error.code === "auth/invalid-email") return "Format email tidak benar.";
  if (error.code === "auth/user-disabled") return "Akun Authentication dinonaktifkan.";
  if (error.code === "auth/too-many-requests") return "Terlalu banyak percobaan. Coba lagi nanti.";
  if (error.code === "auth/network-request-failed" || error.code === "unavailable") return "Periksa koneksi internet.";
  if (error.code === "permission-denied") return "Akses profil ditolak. Periksa Rules dan data pengguna.";
  return error.message || "Gagal masuk.";
}

const form = document.getElementById("form-login");
if (form) {
  const pesan = document.getElementById("pesan");
  const tombol = document.getElementById("tombol-masuk");
  let sibuk = false;

  async function masukHalaman(user) {
    const profil = await ambilProfil(user);
    window.location.replace(halamanPeran(profil.role));
  }

  function gagal(error) {
    pesan.textContent = pesanError(error);
    pesan.className = "pesan error";
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (sibuk) return;
    if (!form.reportValidity()) return;
    sibuk = true;
    tombol.disabled = true;
    tombol.textContent = "Memeriksa akun...";
    pesan.textContent = "";
    try {
      const hasil = await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
      await masukHalaman(hasil.user);
    } catch (error) {
      gagal(error);
      if (auth.currentUser) await signOut(auth).catch(console.error);
    } finally {
      form.password.value = "";
      sibuk = false;
      tombol.disabled = false;
      tombol.textContent = "Masuk";
    }
  });

  // Sesi lama tetap diperiksa agar akun nonaktif tidak bisa masuk kembali.
  onAuthStateChanged(auth, async function (user) {
    if (!user || sibuk) return;
    sibuk = true;
    tombol.disabled = true;
    try {
      await masukHalaman(user);
    } catch (error) {
      gagal(error);
      await signOut(auth).catch(console.error);
    } finally {
      sibuk = false;
      tombol.disabled = false;
    }
  });
}

// Dipanggil oleh modul Midza, Ibra, Awa dan halaman admin.
export function jagaHalaman(peranBoleh, saatSiap) {
  onAuthStateChanged(auth, async function (user) {
    if (!user) {
      window.location.replace("index.html");
      return;
    }
    let profil;
    try {
      profil = await ambilProfil(user);
    } catch (error) {
      window.alert(pesanError(error));
      await keluar();
      return;
    }
    if (!peranBoleh.includes(profil.role)) {
      window.alert("Halaman ini bukan hak akses akunmu.");
      window.location.replace(halamanPeran(profil.role));
      return;
    }
    if (saatSiap) saatSiap(profil);
  });
}

export async function keluar() {
  await signOut(auth);
  window.location.replace("index.html");
}
