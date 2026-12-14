// Penjaga target deploy. Tidak menghubungi Firebase.
const fs = require("node:fs");
const path = require("node:path");
const config = fs.readFileSync(path.join(__dirname, "js/firebase-config.js"), "utf8");
const project = "absensi-pkl-absensiyadika";
const cocok = config.match(/projectId\s*:\s*["']([^"']+)["']/);
if (!cocok || cocok[1] !== project || process.env.GCLOUD_PROJECT !== project) {
  throw new Error("Rilis ditolak: target bukan Firebase kelompok " + project);
}
console.log("Target kelompok benar: " + project);
