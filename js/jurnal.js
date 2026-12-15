// Divisi jurnal: kegiatan siswa, pemeriksaan, dan rekap kehadiran.
// Modul ini hanya MEMBACA attendance. Seluruh penulisan terjadi di journals.
import { db } from "./firebase-config.js";
import { jagaHalaman, keluar } from "./auth.js";
import {
  collection, addDoc, doc, getDocFromServer, getDocsFromServer, query, where,
  onSnapshot, runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  STATUS_HADIR, STATUS_JURNAL, tanggalWIB, formatTanggal, jamWIB, batasBulan,
  statusKehadiran, filterJurnal, rekapHarian, jurnalSama
} from "./jurnal-data.js";

const ambil = id => document.getElementById(id);
const halaman = document.body.dataset.halaman;
const koleksiJurnal = collection(db, "journals");
const langganan = [];
let profilSaya;
const kapital = s => s.charAt(0).toUpperCase() + s.slice(1);

function pesan(teks, jenis = "") {
  ambil("pesan").textContent = teks;
  ambil("pesan").className = "pesan " + jenis;
}
function gagal(error) {
  console.error(error);
  const teks = error.code === "permission-denied" ? "Akses ditolak. Periksa hak akses akun." :
    error.code === "unavailable" ? "Koneksi ke server gagal. Coba lagi." :
    (error.message || String(error));
  pesan(teks, "gagal");
}
function dataSnapshot(s) { return s.docs.map(d => ({...d.data(), id:d.id})); }
function elemen(tag, teks = "", kelas = "") {
  const e = document.createElement(tag);
  e.textContent = teks;
  e.className = kelas;
  return e;
}
function tombol(teks, kelas, aksi) {
  const b = elemen("button", teks, kelas);
  b.type = "button";
  b.addEventListener("click", aksi);
  return b;
}
function badge(status) {
  return elemen("span", kapital(status), "badge " + status.replaceAll(" ", "-"));
}
function teksPresensi(absen, terkonfirmasi = true) {
  if (!terkonfirmasi) return "Data presensi belum terkonfirmasi.";
  if (!absen) return "Presensi: belum tercatat (bukan otomatis alfa).";
  return "Presensi: " + kapital(statusKehadiran(absen)) + " · Masuk " +
    jamWIB(absen.checkIn) + " · Pulang " + jamWIB(absen.checkOut) + " WIB";
}
// textContent untuk seluruh data dari pengguna; tidak menyisipkan HTML.
function kartuJurnal(j, nama = "") {
  const kartu = elemen("article", "", "item-jurnal");
  kartu.append(elemen("p", (nama ? nama + " · " : "") + formatTanggal(j.tanggal), "sub"));
  kartu.append(badge(STATUS_JURNAL.includes(j.statusPersetujuan) ? j.statusPersetujuan : "tidak diketahui"));
  kartu.append(elemen("h3", j.judul), elemen("p", j.uraian));
  if (j.catatanPembimbing) kartu.append(elemen("p", "Catatan pembimbing: " + j.catatanPembimbing, "catatan-jurnal"));
  return kartu;
}
function ringkasan(wadah, daftarStatus, total) {
  wadah.replaceChildren(...daftarStatus.map(s => {
    const k = elemen("div");
    k.append(elemen("span", kapital(s)), elemen("strong", String(total[s] || 0)));
    return k;
  }));
}
function ringkasanJurnal(daftar) {
  const jumlah = Object.fromEntries(STATUS_JURNAL.map(s => [s,0]));
  daftar.forEach(j => { if (Object.hasOwn(jumlah, j.statusPersetujuan)) jumlah[j.statusPersetujuan]++; });
  ringkasan(ambil("statJurnal"), STATUS_JURNAL, jumlah);
}
function tampilkanKosong(teks) {
  ambil("daftarJurnal").replaceChildren(elemen("p", teks, "jurnal-kosong"));
}
function pilihJurnal(daftar) {
  const bulan = ambil("filterBulan").value;
  ringkasanJurnal(filterJurnal(daftar, bulan));
  const hasil = filterJurnal(daftar, bulan, ambil("filterStatus").value, ambil("cariJurnal").value);
  ambil("jumlahHasil").textContent = hasil.length + " jurnal ditampilkan";
  return hasil;
}
function pasangFilter(tampilkan) {
  ["filterBulan","filterStatus"].forEach(id => ambil(id).addEventListener("change", tampilkan));
  ambil("cariJurnal").addEventListener("input", tampilkan);
}
function pantau(q, tampilkan, saatGagal) {
  langganan.push(onSnapshot(q, {includeMetadataChanges:true}, s => {
    tampilkan(dataSnapshot(s), !s.metadata.fromCache);
  }, e => { console.error(e); saatGagal(e); }));
}
function tutupLangganan() { langganan.splice(0).forEach(berhenti => berhenti()); }
window.addEventListener("pagehide", e => { if (!e.persisted) tutupLangganan(); });

// 1. SISWA: jurnal dan data presensi sendiri, tanpa mengubah presensi.
function mulaiJurnal() {
  let edit = null;
  let sibuk = false;
  let daftar = null;
  let jurnalTerhubung = false;
  let presensi = new Map();
  let presensiTerhubung = false;
  const form = ambil("formJurnal");
  const tanggal = ambil("tanggal"), judul = ambil("judul"), uraian = ambil("uraian");
  const hitung = () => { ambil("karakter").textContent = uraian.value.length + " / 5000"; };
  function lihatPresensi() {
    const t = tanggal.value;
    ambil("statusTanggal").textContent = t ? teksPresensi(presensi.get(t), presensiTerhubung) : "Pilih tanggal kegiatan.";
  }
  function resetForm() {
    edit = null;
    form.reset();
    tanggal.max = tanggalWIB();
    tanggal.value = tanggal.max;
    ambil("judulForm").textContent = "Tulis jurnal";
    ambil("btnSimpan").textContent = "Simpan jurnal";
    ambil("btnBatal").hidden = true;
    hitung(); lihatPresensi();
  }
  resetForm();
  tanggal.addEventListener("change", lihatPresensi);
  uraian.addEventListener("input", hitung);
  ambil("btnBatal").addEventListener("click", () => { if (!sibuk) { resetForm(); pesan(""); } });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (sibuk) return;
    const data = {tanggal:tanggal.value, judul:judul.value.trim(), uraian:uraian.value.trim()};
    if (!data.tanggal || !data.judul || !data.uraian) return pesan("Isi tanggal, judul, dan uraian.", "gagal");
    if (data.tanggal > tanggalWIB()) return pesan("Tanggal tidak boleh melewati hari ini (WIB).", "gagal");
    if (data.judul.length > 150 || data.uraian.length > 5000) return pesan("Teks melebihi batas karakter.", "gagal");
    sibuk = true;
    [tanggal,judul,uraian,ambil("btnSimpan"),ambil("btnBatal")].forEach(e => e.disabled = true);
    pesan("Menyimpan jurnal...");
    try {
      if (!edit) {
        await addDoc(koleksiJurnal, {...data, uid:profilSaya.uid, statusPersetujuan:"menunggu", catatanPembimbing:""});
        pesan("Jurnal tersimpan. Menunggu pemeriksaan.", "berhasil");
      } else {
        await runTransaction(db, async tx => {
          const ref = doc(db, "journals", edit.id), s = await tx.get(ref);
          if (!s.exists() || !jurnalSama(s.data(), edit) || s.data().uid !== profilSaya.uid ||
              !["menunggu","perlu perbaikan"].includes(s.data().statusPersetujuan)) {
            throw new Error("Jurnal telah berubah. Batal mengubah lalu buka kembali jurnal terbaru.");
          }
          tx.update(ref, {...data, statusPersetujuan:"menunggu"});
        });
        pesan("Perubahan tersimpan. Menunggu pemeriksaan ulang.", "berhasil");
      }
      resetForm();
    } catch(e) { gagal(e); }
    finally {
      sibuk = false;
      [tanggal,judul,uraian,ambil("btnSimpan"),ambil("btnBatal")].forEach(e => e.disabled = false);
    }
  });

  function tampilkan() {
    if (!daftar) return;
    const hasil = pilihJurnal(daftar);
    if (!jurnalTerhubung) ambil("jumlahHasil").textContent += " · Data belum terkonfirmasi server";
    const wadah = ambil("daftarJurnal");
    wadah.replaceChildren();
    if (!hasil.length) return tampilkanKosong(jurnalTerhubung ? "Tidak ada jurnal yang sesuai." : "Menunggu data jurnal dari server...");
    hasil.forEach(j => {
      const kartu = kartuJurnal(j);
      kartu.append(elemen("p", teksPresensi(presensi.get(j.tanggal), presensiTerhubung), "jurnal-presensi"));
      if (["menunggu","perlu perbaikan"].includes(j.statusPersetujuan)) {
        const ubah = tombol("Ubah jurnal", "tombol garis", () => {
          if (sibuk) return;
          edit = j;
          tanggal.value = j.tanggal;
          judul.value = j.judul;
          uraian.value = j.uraian;
          ambil("judulForm").textContent = "Ubah jurnal";
          ambil("btnSimpan").textContent = "Kirim perubahan";
          ambil("btnBatal").hidden = false;
          hitung(); lihatPresensi(); pesan("Sedang mengubah jurnal.");
          form.scrollIntoView({behavior:"smooth", block:"center"});
          judul.focus();
        });
        ubah.disabled = !jurnalTerhubung;
        kartu.append(ubah);
      } else if (j.statusPersetujuan === "disetujui") {
        kartu.append(elemen("p", "Jurnal disetujui dan terkunci.", "kecil"));
      }
      wadah.append(kartu);
    });
  }
  pasangFilter(tampilkan);
  pantau(query(koleksiJurnal, where("uid","==",profilSaya.uid)), (data, server) => {
    daftar = data; jurnalTerhubung = server; tampilkan();
  }, e => { daftar = null; tampilkanKosong("Jurnal gagal dimuat."); gagal(e); });
  pantau(query(collection(db,"attendance"), where("uid","==",profilSaya.uid)), (data, server) => {
    presensi = new Map(data.map(a => [a.tanggal, a])); presensiTerhubung = server;
    lihatPresensi(); tampilkan();
  }, () => {
    presensiTerhubung = false; lihatPresensi(); tampilkan();
  });
}

// 2. PEMBIMBING / ADMIN: riwayat pemeriksaan dan keputusan jurnal.
async function mulaiPersetujuan() {
  let daftar = null, terhubung = false;
  const namaSiswa = new Map();
  const draf = new Map(), proses = new Set();
  let cachePresensi = new Map();
  function presensiUntuk(j) {
    const id = j.uid + "_" + j.tanggal;
    if (!cachePresensi.has(id)) {
      cachePresensi.set(id, getDocFromServer(doc(db,"attendance",id))
        .then(s => teksPresensi(s.exists() ? s.data() : null))
        .catch(() => "Data presensi gagal dimuat."));
    }
    return cachePresensi.get(id);
  }
  function tampilkan() {
    if (!daftar) return;
    const hasil = pilihJurnal(daftar);
    if (!terhubung) ambil("jumlahHasil").textContent += " · Data belum terkonfirmasi server";
    const wadah = ambil("daftarJurnal");
    wadah.replaceChildren();
    if (!hasil.length) return tampilkanKosong(terhubung ? "Tidak ada jurnal yang sesuai." : "Menunggu data jurnal dari server...");
    hasil.forEach(j => {
      const kartu = kartuJurnal(j, j.namaSiswa);
      const presensi = elemen("p", "Memuat data presensi...", "jurnal-presensi");
      kartu.append(presensi);
      presensiUntuk(j).then(teks => { presensi.textContent = teks; });
      if (j.statusPersetujuan !== "menunggu") { wadah.append(kartu); return; }
      const catatan = document.createElement("textarea");
      catatan.id = "catatan-" + j.id;
      catatan.rows = 3; catatan.maxLength = 2000;
      const lama = draf.get(j.id);
      if (lama && jurnalSama(lama.jurnal, j)) catatan.value = lama.teks;
      else draf.delete(j.id);
      catatan.addEventListener("input", () => draf.set(j.id,{jurnal:j, teks:catatan.value}));
      const label = elemen("label", "Catatan pembimbing (wajib untuk perbaikan)");
      label.htmlFor = catatan.id;
      kartu.append(label, catatan);
      async function putuskan(status) {
        if (proses.has(j.id) || !terhubung) return;
        const isi = catatan.value.trim();
        if (status === "perlu perbaikan" && !isi) {
          pesan("Isi catatan sebelum meminta perbaikan.", "gagal"); catatan.focus(); return;
        }
        proses.add(j.id); setuju.disabled = revisi.disabled = catatan.disabled = true;
        try {
          await runTransaction(db, async tx => {
            const ref = doc(db,"journals",j.id), s = await tx.get(ref);
            if (!s.exists() || !jurnalSama(s.data(),j) || s.data().statusPersetujuan !== "menunggu") {
              throw new Error("Jurnal berubah saat diperiksa. Periksa kembali versi terbaru.");
            }
            tx.update(ref,{statusPersetujuan:status,catatanPembimbing:isi});
          });
          draf.delete(j.id);
          pesan("Jurnal berhasil ditandai " + status + ".", "berhasil");
        } catch(e) { gagal(e); }
        finally { proses.delete(j.id); tampilkan(); }
      }
      const aksi = elemen("div","","jurnal-aksi");
      const setuju = tombol("Setujui", "tombol utama", () => putuskan("disetujui"));
      const revisi = tombol("Perlu perbaikan", "tombol garis", () => putuskan("perlu perbaikan"));
      setuju.disabled = revisi.disabled = catatan.disabled = !terhubung || proses.has(j.id);
      aksi.append(setuju,revisi); kartu.append(aksi); wadah.append(kartu);
    });
  }
  pasangFilter(tampilkan);
  try {
    const pengguna = await getDocsFromServer(query(collection(db,"users"), where("role","==","siswa")));
    pengguna.forEach(d => namaSiswa.set(d.id,d.data().nama || d.id));
  } catch(e) { console.error(e); pesan("Nama siswa gagal dimuat; UID ditampilkan sebagai pengganti.", "gagal"); }
  pantau(koleksiJurnal, (data, server) => {
    daftar = data.map(j => ({...j,namaSiswa:namaSiswa.get(j.uid) || j.uid}));
    terhubung = server;
    cachePresensi = new Map();
    tampilkan();
  }, e => { daftar = null; tampilkanKosong("Jurnal gagal dimuat."); gagal(e); });
}

// 3. REKAP: hanya membaca data attendance dan journals sesuai UID & bulan.
function queryBulanan(nama, uid, bulan) {
  const [awal, akhir] = batasBulan(bulan);
  return query(collection(db,nama),where("uid","==",uid),where("tanggal",">=",awal),where("tanggal","<",akhir));
}
function labelJurnal(h) {
  if (h.jurnal.length) {
    const hitung = STATUS_JURNAL.map(s => {
      const n = h.jurnal.filter(j => j.statusPersetujuan === s).length;
      return n ? n + " " + s : "";
    }).filter(Boolean).join(", ");
    return h.jurnal.length + " jurnal" + (hitung ? " (" + hitung + ")" : "");
  }
  return ["hadir","terlambat"].includes(h.absen?.status) ? "Belum ada jurnal" : "—";
}
async function mulaiRekap() {
  let hasilPDF = null, urutan = 0;
  const staf = profilSaya.role !== "siswa";
  ambil("bulan").value = ambil("bulan").max = tanggalWIB().slice(0,7);
  ambil("linkKembali").href = staf ? "dashboard.html" : "absen.html";
  ambil("linkJurnal").href = staf ? "persetujuan-jurnal.html" : "jurnal.html";
  if (staf) ambil("pilihSiswa").hidden = false;
  function kosongkan() {
    urutan++; hasilPDF = null;
    ambil("btnPDF").disabled = true;
    ambil("hasilRekap").hidden = true;
  }
  async function muat() {
    kosongkan();
    const nomor = urutan;
    const bulan = ambil("bulan").value;
    const uid = staf ? ambil("siswa").value : profilSaya.uid;
    const nama = staf ? ambil("siswa").selectedOptions[0]?.textContent : profilSaya.nama;
    if (!uid || !bulan) return pesan("Pilih siswa dan bulan yang valid.");
    pesan("Memuat rekap...");
    try {
      const [a,j] = await Promise.all([
        getDocsFromServer(queryBulanan("attendance",uid,bulan)),
        getDocsFromServer(queryBulanan("journals",uid,bulan))
      ]);
      if (nomor !== urutan) return;
      const daftar = filterJurnal(dataSnapshot(j));
      const rekap = rekapHarian(dataSnapshot(a),daftar);
      ringkasan(ambil("angkaRekap"), STATUS_HADIR, rekap.hadir);
      ringkasan(ambil("statJurnal"), STATUS_JURNAL, rekap.statusJurnal);
      ambil("tanpaJurnal").textContent = rekap.tanpaJurnal + " hari hadir/terlambat belum memiliki jurnal.";
      const tbody = ambil("rincianHarian");
      tbody.replaceChildren();
      if (!rekap.daftar.length) {
        const td = elemen("td","Belum ada data untuk periode ini."); td.colSpan = 5;
        const tr = elemen("tr"); tr.append(td); tbody.append(tr);
      }
      rekap.daftar.forEach(h => {
        const tr = elemen("tr");
        tr.append(elemen("td",formatTanggal(h.tanggal)),elemen("td",kapital(statusKehadiran(h.absen))),
          elemen("td",jamWIB(h.absen?.checkIn)),elemen("td",jamWIB(h.absen?.checkOut)),
          elemen("td",labelJurnal(h),labelJurnal(h) === "Belum ada jurnal" ? "peringatan" : ""));
        tbody.append(tr);
      });
      const wadah = ambil("daftarJurnal");
      wadah.replaceChildren();
      if (!daftar.length) tampilkanKosong("Belum ada jurnal pada bulan ini.");
      daftar.forEach(j => {
        const kartu = kartuJurnal(j);
        const h = rekap.daftar.find(h => h.tanggal === j.tanggal);
        kartu.append(elemen("p",teksPresensi(h?.absen),"jurnal-presensi"));
        wadah.append(kartu);
      });
      hasilPDF = {nama:nama || uid, bulan, rekap, daftar};
      ambil("hasilRekap").hidden = false;
      ambil("btnPDF").disabled = false;
      pesan("Rekap berhasil dimuat.", "berhasil");
    } catch(e) { if (nomor === urutan) gagal(e); }
  }
  [ambil("bulan"),ambil("siswa")].forEach(e => e.addEventListener("change", () => {
    kosongkan(); pesan("Tekan Tampilkan rekap untuk memuat pilihan baru.");
  }));
  ambil("formRekap").addEventListener("submit", e => { e.preventDefault(); muat(); });
  ambil("btnPDF").addEventListener("click", () => { if (hasilPDF) { try { buatPDF(hasilPDF); } catch(e) { gagal(e); } } });
  if (staf) {
    try {
      const s = await getDocsFromServer(query(collection(db,"users"),where("role","==","siswa")));
      dataSnapshot(s).sort((a,b) => String(a.nama || "").localeCompare(String(b.nama || ""))).forEach(p => {
        const o = elemen("option",p.nama || p.id); o.value = p.id; ambil("siswa").append(o);
      });
      pesan(s.empty ? "Belum ada siswa terdaftar." : "Pilih siswa untuk menampilkan rekap.");
    } catch(e) { gagal(e); }
  } else await muat();
}

// PDF dibuat di perangkat pengguna, dari rekap yang sedang ditampilkan.
function buatPDF({nama,bulan,rekap,daftar}) {
  if (!window.jspdf?.jsPDF) throw new Error("Library PDF belum dimuat. Muat ulang halaman.");
  const pdf = new window.jspdf.jsPDF({unit:"mm",format:"a4"});
  let y = 18;
  const kiri = 16;
  function teks(isi, ukuran = 11, tebal = false) {
    pdf.setFont("helvetica",tebal ? "bold":"normal"); pdf.setFontSize(ukuran);
    const baris = pdf.splitTextToSize(String(isi).replaceAll("—","-"),178);
    for (const b of baris) {
      if (y > 275) { pdf.addPage(); y = 18; }
      pdf.text(b,kiri,y); y += ukuran * .46 + 1;
    }
  }
  teks("REKAP JURNAL KEHADIRAN PKL",15,true);
  teks("Nama siswa: " + nama); teks("Periode: " + bulan + " | Zona waktu: WIB"); y += 3;
  teks("A. Ringkasan kehadiran",13,true);
  STATUS_HADIR.forEach(s => teks(kapital(s)+": "+rekap.hadir[s]+" hari"));
  teks("Hari hadir/terlambat tanpa jurnal: " + rekap.tanpaJurnal);
  teks("Tanpa catatan presensi bukan berarti alfa.");
  y += 4; teks("B. Ringkasan jurnal",13,true);
  STATUS_JURNAL.forEach(s => teks(kapital(s)+": "+rekap.statusJurnal[s]+" jurnal"));
  y += 4; teks("C. Rincian per tanggal",13,true);
  if (!rekap.daftar.length) teks("Belum ada data periode ini.");
  rekap.daftar.forEach(h => {
    if (y > 250) { pdf.addPage(); y = 18; }
    teks(formatTanggal(h.tanggal),11,true); teks(teksPresensi(h.absen)); teks("Jurnal: " + labelJurnal(h));
    y += 3;
  });
  y += 4; teks("D. Isi jurnal kegiatan",13,true);
  if (!daftar.length) teks("Tidak ada jurnal pada periode ini.");
  daftar.forEach((j,i) => {
    if (y > 250) { pdf.addPage(); y = 18; }
    teks((i+1)+". "+j.tanggal+" - "+j.judul,11,true);
    teks(j.uraian); teks("Status: "+j.statusPersetujuan);
    if (j.catatanPembimbing) teks("Catatan: "+j.catatanPembimbing);
    y += 4;
  });
  const total = pdf.getNumberOfPages();
  for (let i=1;i<=total;i++) {
    pdf.setPage(i); pdf.setFontSize(9); pdf.setFont("helvetica","normal");
    pdf.text("Presence Yadika | Halaman "+i+"/"+total,kiri,287);
  }
  pdf.save("rekap-jurnal-"+bulan+".pdf");
}

const peran = {jurnal:["siswa"],persetujuan:["pembimbing","admin"],rekap:["siswa","pembimbing","admin"]};
ambil("btnKeluar").addEventListener("click", () => keluar().catch(gagal));
jagaHalaman(peran[halaman], async profil => {
  tutupLangganan();
  profilSaya = profil;
  ambil("memuat").hidden = true;
  ambil("isiHalaman").hidden = false;
  ambil("sapaan").textContent = "Halo, " + (profil.nama || profil.role);
  try {
    if (halaman === "jurnal") mulaiJurnal();
    if (halaman === "persetujuan") await mulaiPersetujuan();
    if (halaman === "rekap") await mulaiRekap();
  } catch(e) { gagal(e); }
});
