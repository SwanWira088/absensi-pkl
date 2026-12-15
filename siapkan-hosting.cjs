// Hanya file website yang disalin. File tes, dokumentasi, dan Rules tidak dipublikasikan.
const fs = require("node:fs");
const path = require("node:path");
const root = __dirname;
const tujuan = path.join(root, "hosting-pkl");
const marker = path.join(tujuan, ".hasil-build-absensi-pkl");
const file = ["index.html", "absen.html", "riwayat.html", "dashboard.html", "jurnal.html",
  "persetujuan-jurnal.html", "rekap.html", "admin.html", "css/style.css", "css/jurnal.css",
  "js/auth.js", "js/firebase-config.js", "js/admin.js", "js/dashboard.js", "js/jurnal.js", "js/jurnal-data.js",
  "js/presensi.js", "js/riwayat.js", "js/tampilan.js"];
const config = fs.readFileSync(path.join(root, "js/firebase-config.js"), "utf8");
const cocok = config.match(/projectId\s*:\s*["']([^"']+)["']/);
const project = process.argv[2] || process.env.GCLOUD_PROJECT;
if (!project || !cocok || cocok[1] !== project || project !== "absensi-pkl-absensiyadika") {
  throw new Error("Project salah. Jalankan npm run siapkan-hosting -- ID_FIREBASE_KELOMPOK (harus cocok dengan firebase-config.js, bukan proyek pribadi).");
}
for (const nama of file) {
  if (!fs.existsSync(path.join(root, nama))) throw new Error("File belum lengkap: " + nama);
}
if (fs.existsSync(tujuan)) {
  if (fs.lstatSync(tujuan).isSymbolicLink() || !fs.existsSync(marker)) {
    throw new Error("Folder hosting-pkl sudah ada dan bukan hasil build ini. Periksa dahulu.");
  }
  fs.rmSync(tujuan, {recursive:true}); // hanya folder hasil build sendiri
}
fs.mkdirSync(tujuan);
fs.writeFileSync(marker, "Folder hasil build. Jangan menyimpan file pribadi di sini.");
for (const nama of file) {
  const hasil = path.join(tujuan, nama);
  fs.mkdirSync(path.dirname(hasil), {recursive:true});
  fs.copyFileSync(path.join(root, nama), hasil);
}
console.log("Siap hosting untuk project: " + project);
