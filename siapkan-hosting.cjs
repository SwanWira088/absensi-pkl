// Hanya file website yang disalin. File tes, dokumentasi, dan Rules tidak dipublikasikan.
const fs = require("node:fs");
const path = require("node:path");
const root = __dirname;
const tujuan = path.join(root, "hosting-pkl");
const marker = path.join(tujuan, ".hasil-build-absensi-pkl");
const file = [
  "css/identitas.css", "assets/presence-mark.svg", "assets/presence-icon.svg", "assets/presence-wordmark.svg", "assets/presence-mark.png", "assets/presence-icon.png", "assets/presence-wordmark.png",
  "index.html", "absen.html", "riwayat.html", "dashboard.html", "jurnal.html",
  "persetujuan-jurnal.html", "rekap.html", "admin.html", "css/style.css", "css/jurnal.css", "css/admin.css",
  "js/auth.js", "js/firebase-config.js", "js/admin.js", "js/dashboard.js", "js/jurnal.js", "js/jurnal-data.js",
  "js/presensi.js", "js/riwayat.js", "js/tampilan.js"];
const config = fs.readFileSync(path.join(root, "js/firebase-config.js"), "utf8");
const cocok = config.match(/projectId\s*:\s*["']([^"']+)["']/);
const project = process.argv[2] || process.env.GCLOUD_PROJECT;
if (!project || !cocok || cocok[1] !== project || project !== "absensi-pkl-absensiyadika") {
  throw new Error("Project salah. Jalankan npm run siapkan-hosting -- ID_FIREBASE_KELOMPOK (harus cocok dengan firebase-config.js, bukan proyek pribadi).");
}
// style.css milik Rere sekarang mengimpor beberapa CSS terpisah.
// Ikuti semua @import lokal sebelum menghapus folder hasil build lama.
const sudahDiperiksa = new Set();
function tambahCSS(nama) {
  if (sudahDiperiksa.has(nama)) return;
  sudahDiperiksa.add(nama);
  const sumber = path.join(root, nama);
  if (!fs.existsSync(sumber) || !fs.statSync(sumber).isFile()) throw new Error("CSS belum lengkap: " + nama);
  if (!fs.realpathSync(sumber).startsWith(fs.realpathSync(path.join(root, "css")) + path.sep)) {
    throw new Error("CSS di luar folder css: " + nama);
  }
  const isi = fs.readFileSync(sumber, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  // Mendukung @import url("nama.css") maupun @import "nama.css".
  const pola = /@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s);]+))/gi;
  for (const cocok of isi.matchAll(pola)) {
    const link = cocok[1] || cocok[2] || cocok[3];
    if (/^(https?:|data:|\/\/)/i.test(link)) continue;
    const relatif = path.posix.normalize(path.posix.join(path.posix.dirname(nama), link.split(/[?#]/)[0]));
    if (!relatif.startsWith("css/") || !relatif.endsWith(".css")) throw new Error("Import CSS tidak didukung: " + link);
    if (!file.includes(relatif)) file.push(relatif);
    tambahCSS(relatif);
  }
}
for (const nama of file.slice()) if (nama.endsWith(".css")) tambahCSS(nama);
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
console.log("CSS dipublikasikan: " + file.filter(nama => nama.endsWith(".css")).join(", "));
