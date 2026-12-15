// Fungsi murni untuk modul jurnal; tidak mengubah data presensi maupun akun.
export const STATUS_HADIR = ["hadir", "terlambat", "izin", "sakit", "alfa"];
export const STATUS_JURNAL = ["menunggu", "disetujui", "perlu perbaikan"];

export function tanggalWIB(waktu = new Date()) {
  const bagian = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(waktu);
  const ambil = tipe => bagian.find(p => p.type === tipe).value;
  return `${ambil("year")}-${ambil("month")}-${ambil("day")}`;
}

export function batasBulan(bulan) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) throw new Error("Bulan tidak valid.");
  const [tahun, m] = bulan.split("-").map(Number);
  if (tahun < 1 || tahun >= 9999) throw new Error("Tahun tidak valid.");
  const berikut = m === 12 ? `${String(tahun + 1).padStart(4, "0")}-01` : `${bulan.slice(0,4)}-${String(m + 1).padStart(2,"0")}`;
  return [bulan + "-01", berikut + "-01"];
}

export function formatTanggal(tanggal) {
  const d = new Date(tanggal + "T00:00:00+07:00");
  return Number.isNaN(d.getTime()) ? tanggal : new Intl.DateTimeFormat("id-ID", {
    timeZone:"Asia/Jakarta", day:"numeric", month:"long", year:"numeric"
  }).format(d);
}

export function jamWIB(waktu) {
  if (!waktu) return "—";
  const d = typeof waktu.toDate === "function" ? waktu.toDate() : waktu;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone:"Asia/Jakarta", hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  }).format(d).replace(".", ":");
}

export function filterJurnal(daftar, bulan = "", status = "", cari = "") {
  const kata = cari.trim().toLocaleLowerCase("id");
  return daftar.filter(j => (!bulan || j.tanggal.startsWith(bulan + "-")) &&
    (!status || j.statusPersetujuan === status) &&
    (!kata || [j.judul, j.uraian, j.namaSiswa, j.tanggal].some(v =>
      String(v || "").toLocaleLowerCase("id").includes(kata))))
    .sort((a,b) => b.tanggal.localeCompare(a.tanggal) || a.id.localeCompare(b.id));
}

// Satu baris per tanggal dari gabungan presensi dan jurnal.
// Tidak menganggap tanggal tanpa record sebagai alfa, dan tidak menggandakan
// jumlah hari jika jurnal kegiatan di tanggal yang sama lebih dari satu.
export function rekapHarian(presensi, jurnal) {
  const hari = new Map();
  function baris(tanggal) {
    if (!hari.has(tanggal)) hari.set(tanggal, {tanggal, absen:null, jurnal:[]});
    return hari.get(tanggal);
  }
  presensi.forEach(a => { baris(a.tanggal).absen = a; });
  jurnal.forEach(j => { baris(j.tanggal).jurnal.push(j); });
  const daftar = [...hari.values()].sort((a,b) => b.tanggal.localeCompare(a.tanggal));
  const hadir = Object.fromEntries(STATUS_HADIR.map(s => [s,0]));
  const statusJurnal = Object.fromEntries(STATUS_JURNAL.map(s => [s,0]));
  let tanpaJurnal = 0;
  daftar.forEach(h => {
    if (h.absen && Object.hasOwn(hadir, h.absen.status)) hadir[h.absen.status]++;
    if (["hadir","terlambat"].includes(h.absen?.status) && !h.jurnal.length) tanpaJurnal++;
    h.jurnal.forEach(j => {
      if (Object.hasOwn(statusJurnal, j.statusPersetujuan)) statusJurnal[j.statusPersetujuan]++;
    });
  });
  return {daftar, hadir, statusJurnal, tanpaJurnal};
}

// Mencegah dialog edit atau pemeriksaan lama menimpa versi jurnal terbaru.
export function jurnalSama(a,b) {
  return ["uid","tanggal","judul","uraian","statusPersetujuan","catatanPembimbing"]
    .every(k => a[k] === b[k]);
}

export function statusKehadiran(absen) {
  return STATUS_HADIR.includes(absen?.status) ? absen.status : "belum tercatat";
}
