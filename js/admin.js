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

// Efek UI saja: tidak membaca atau menulis Firestore.
const pengaturanOS = matchMedia("(prefers-reduced-motion: reduce)");
let modeRingan = false;
let halamanAktif = "ringkasan";
let animasiHalaman = null;
let sedangKonfirmasi = false;
function gerakAktif() { return !modeRingan && !pengaturanOS.matches; }
function aturGerak(ringan) {
  modeRingan = ringan;
  document.documentElement.dataset.gerak = ringan ? "ringan" : "penuh";
  if (ringan) document.querySelector(".navigasi").dataset.compact="false";
  ambil("btnMotion").textContent = ringan ? "Gerak: ringan" : "Gerak: penuh";
  ambil("btnMotion").setAttribute("aria-pressed", String(ringan));
  if (!gerakAktif() && animasiHalaman) animasiHalaman.cancel();
  try { localStorage.setItem("presence-admin-gerak", ringan ? "ringan" : "penuh"); } catch (error) { /* opsional */ }
}
function posisiLensa(tombol, x = null, y = null) {
  const nav = document.querySelector(".navigasi");
  if (!tombol || !nav.clientWidth) return;
  nav.style.setProperty("--nx", (x === null ? tombol.offsetLeft : x) + "px");
  nav.style.setProperty("--ny", (y === null ? tombol.offsetTop : y) + "px");
  nav.style.setProperty("--nw", tombol.offsetWidth + "px");
  nav.style.setProperty("--nh", tombol.offsetHeight + "px");
}
function lensaAktif() { posisiLensa(document.querySelector(".navigasi [aria-current='page']")); }
function siapkanNavigasi() {
  const nav = document.querySelector(".navigasi");
  const tombol = Array.from(nav.querySelectorAll("button[data-halaman]"));
  let drag = null;
  let cegahKlik = false;
  const mobile = () => matchMedia("(max-width:760px)").matches;
  function terdekat(e) {
    let terbaik = tombol[0], jarak = Infinity;
    for (const b of tombol) {
      const r = b.getBoundingClientRect();
      const d = mobile() ? Math.abs(e.clientX - r.left - r.width/2) : Math.abs(e.clientY - r.top - r.height/2);
      if (d < jarak) { jarak = d; terbaik = b; }
    }
    return terbaik;
  }
  nav.addEventListener("pointerdown", function (e) {
    if (!e.isPrimary || e.button !== 0 || !e.target.closest("button[data-halaman]")) return;
    cegahKlik = false;
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, awal:e.target.closest("button[data-halaman]"), bergerak:false };
  });
  nav.addEventListener("pointermove", function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = mobile() ? e.clientX-drag.x : e.clientY-drag.y;
    if (!drag.bergerak && Math.abs(d) < 7) return;
    if (!drag.bergerak) { drag.bergerak = true; nav.setPointerCapture(e.pointerId); nav.dataset.drag = "true"; }
    const b = terdekat(e), r = nav.getBoundingClientRect();
    const awal = tombol[0], akhir = tombol[tombol.length-1];
    if (mobile()) posisiLensa(b, Math.max(awal.offsetLeft, Math.min(akhir.offsetLeft,e.clientX-r.left-b.offsetWidth/2)), b.offsetTop);
    else posisiLensa(b,b.offsetLeft,Math.max(awal.offsetTop,Math.min(akhir.offsetTop,e.clientY-r.top-b.offsetHeight/2)));
  });
  function akhir(e, batal) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    const geser = d.bergerak;
    drag = null;
    nav.dataset.drag = "false";
    if (geser) {
      cegahKlik = true;
      if (!batal) bukaHalaman(terdekat(e).dataset.halaman);
      else lensaAktif();
      if (nav.hasPointerCapture(e.pointerId)) nav.releasePointerCapture(e.pointerId);
    } else if (!batal && e.pointerType !== "mouse" && Math.hypot(e.clientX-d.x,e.clientY-d.y)<12) {
      cegahKlik = true;
      bukaHalaman(d.awal.dataset.halaman);
    }
  }
  nav.addEventListener("pointerup", e => akhir(e,false));
  nav.addEventListener("pointercancel", e => akhir(e,true));
  nav.addEventListener("lostpointercapture", e => { if (e.target === nav) akhir(e,true); });
  nav.addEventListener("click", function (e) {
    if (cegahKlik && e.detail !== 0) { e.preventDefault(); e.stopImmediatePropagation(); cegahKlik = false; }
  }, true);
  nav.addEventListener("keydown", function (e) {
    let i = tombol.indexOf(document.activeElement);
    if (i < 0) return;
    if (["ArrowRight","ArrowDown"].includes(e.key)) i = (i+1)%tombol.length;
    else if (["ArrowLeft","ArrowUp"].includes(e.key)) i = (i+tombol.length-1)%tombol.length;
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = tombol.length-1;
    else return;
    e.preventDefault(); tombol[i].focus(); bukaHalaman(tombol[i].dataset.halaman);
  });
  if (window.ResizeObserver) new ResizeObserver(lensaAktif).observe(nav);
  else window.addEventListener("resize", lensaAktif);
  // Menu akun terlipat di HP, tetap terbuka di desktop.
  const rincian = document.querySelector(".sidebar-menu");
  const ukuran = matchMedia("(max-width:760px)");
  function aturUkuran() { rincian.open = !ukuran.matches; nav.dataset.compact = "false"; lensaAktif(); }
  aturUkuran(); ukuran.addEventListener("change", aturUkuran);
  let scrollLama = window.scrollY;
  window.addEventListener("scroll",function(){
    const y=window.scrollY;
    if (ukuran.matches && !drag && gerakAktif()) {
      if (y < 35 || y < scrollLama-5) nav.dataset.compact="false";
      else if (y > 100 && y > scrollLama+5) nav.dataset.compact="true";
    }
    scrollLama=y;
  },{passive:true});
  lensaAktif();
}
// Carousel memakai gulir native pada HP (momentum OS). Drag mouse mendapat inersia sendiri.
function siapkanCarousel() {
  const rail = ambil("statRail"), prev = ambil("statPrev"), next = ambil("statNext");
  const kartu = Array.from(rail.querySelectorAll(".stat"));
  let drag = null, raf = 0;
  function jarak() { return kartu[1].offsetLeft - kartu[0].offsetLeft; }
  function status() {
    const maks = Math.max(0,rail.scrollWidth-rail.clientWidth);
    prev.disabled = rail.scrollLeft <= 2; next.disabled = rail.scrollLeft >= maks-2;
    const titik = Array.from(ambil("statDots").children);
    const posisi = maks > 2 ? Math.round(rail.scrollLeft/maks*(titik.length-1)) : 0;
    titik.forEach((t,i) => t.classList.toggle("terpilih",i === posisi));
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; rail.dataset.drag="false"; }
  function geser(arah) { stop(); rail.scrollBy({left:arah*jarak(),behavior:gerakAktif()?"smooth":"instant"}); }
  prev.addEventListener("click",()=>geser(-1)); next.addEventListener("click",()=>geser(1));
  rail.addEventListener("scroll",status,{passive:true});
  rail.addEventListener("keydown",e=>{ if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); geser(e.key === "ArrowRight"?1:-1); } });
  rail.addEventListener("pointerdown",function(e){
    stop(); if(e.pointerType !== "mouse" || e.button !== 0 || !e.isPrimary) return;
    drag={id:e.pointerId,x:e.clientX,awal:rail.scrollLeft,t:performance.now(),last:rail.scrollLeft,v:0,bergerak:false};
  });
  rail.addEventListener("pointermove",function(e){
    if(!drag || drag.id!==e.pointerId)return;
    if(!drag.bergerak && Math.abs(e.clientX-drag.x)<5)return;
    if(!drag.bergerak){drag.bergerak=true;rail.dataset.drag="true";rail.setPointerCapture(e.pointerId);}
    rail.scrollLeft=drag.awal+drag.x-e.clientX;
    const t=performance.now(),dt=t-drag.t;
    if(dt>0)drag.v=.35*drag.v+.65*(rail.scrollLeft-drag.last)/dt;
    drag.t=t;drag.last=rail.scrollLeft;
  });
  function finish(e,batal){
    if(!drag || drag.id!==e.pointerId)return;
    const d=drag;drag=null;
    if(!d.bergerak)return;
    if(rail.hasPointerCapture(e.pointerId))rail.releasePointerCapture(e.pointerId);
    let v=!batal&&gerakAktif()&&performance.now()-d.t<120?Math.max(-2.6,Math.min(2.6,d.v)):0;
    let x=rail.scrollLeft,last=performance.now();
    function akhir(){rail.dataset.drag="false";status();}
    if(Math.abs(v)<.04){akhir();return;}
    function frame(t){
      if(!gerakAktif()){akhir();return;}
      const dt=Math.min(32,t-last);last=t;const k=Math.exp(-dt/230);x+=v*230*(1-k);v*=k;
      const maks=rail.scrollWidth-rail.clientWidth; x=Math.max(0,Math.min(maks,x));rail.scrollLeft=x;
      if(Math.abs(v)<.035||x===0||x===maks){akhir();return;}
      raf=requestAnimationFrame(frame);
    }
    raf=requestAnimationFrame(frame);
  }
  rail.addEventListener("pointerup",e=>finish(e,false));rail.addEventListener("pointercancel",e=>finish(e,true));rail.addEventListener("lostpointercapture",e=>finish(e,true));
  rail.addEventListener("pointerleave",()=>{if(drag&&!drag.bergerak)drag=null;});
  rail.addEventListener("pointerdown",()=>{if(!drag||!drag.bergerak)rail.dataset.drag="false";});
  if(window.ResizeObserver)new ResizeObserver(status).observe(rail);
  status();
}
// Cahaya specular mengikuti lokasi jari/mouse, tanpa mengubah ukuran kartu.
function siapkanCahaya() {
  let terakhir = null, raf = 0, data = null;
  function reset() { if (terakhir) terakhir.style.removeProperty("--glow"); terakhir=null; data=null; }
  function cahaya(e) {
    if(!gerakAktif())return;
    const kaca=e.target.closest(".navigasi, .kaca, .glass-dialog");
    if(!kaca){reset();return;}
    data={kaca,x:e.clientX,y:e.clientY};
    if(raf)return;
    raf=requestAnimationFrame(function(){
      raf=0;if(!data||!gerakAktif())return;
      const {kaca,x,y}=data;
      if(terakhir!==kaca)reset();
      terakhir=kaca; const r=kaca.getBoundingClientRect();
      const lx=(x-r.left)/r.width*100,ly=(y-r.top)/r.height*100;
      kaca.style.setProperty("--lx",lx+"%"); kaca.style.setProperty("--ly",ly+"%");
      kaca.style.setProperty("--sudut",Math.atan2(ly-50,lx-50)*180/Math.PI+90+"deg"); kaca.style.setProperty("--glow","1");
    });
  }
  document.addEventListener("pointermove",cahaya,{passive:true});document.addEventListener("pointerdown",cahaya,{passive:true});
  document.addEventListener("pointerup",e=>{if(e.pointerType!=="mouse")reset();});document.addEventListener("pointercancel",reset);
}
function siapkanOptik(){
  // WebKit/Firefox: gunakan blur native. URL SVG backdrop belum interoperabel.
  const ua=navigator.userAgent;
  const chromium=/Chrome\//.test(ua)&&!/CriOS|FxiOS|iPhone|iPad|iPod/.test(ua)&&!(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  document.documentElement.dataset.optik=chromium&&CSS.supports("backdrop-filter","url(#prism-lens)")?"refraksi":"kaca";
  let ringan=false;try{ringan=localStorage.getItem("presence-admin-gerak")==="ringan";}catch(error){}
  aturGerak(ringan);ambil("btnMotion").addEventListener("click",()=>aturGerak(!modeRingan));
  pengaturanOS.addEventListener("change",()=>{if (!gerakAktif()) {document.querySelector(".navigasi").dataset.compact="false";if(animasiHalaman)animasiHalaman.cancel();}});
  // Tombol: posisi refleksi lokal, umpan balik tekan tanpa menghalangi klik asli.
  document.addEventListener("pointerdown",function(e){
    const b=e.target.closest(".tombol"); if(!b||b.disabled||!gerakAktif())return;
    const r=b.getBoundingClientRect();b.style.setProperty("--bx",(e.clientX-r.left)/r.width*100+"%");b.style.setProperty("--by",(e.clientY-r.top)/r.height*100+"%");
  },{passive:true});
  const modal=ambil("konfirmasi");let menutup=false;
  function tutup(nilai){
    if(menutup||!modal.open)return;menutup=true;
    if(!gerakAktif()){modal.close(nilai);menutup=false;return;}
    const anim=modal.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(18px) scale(.96)"}],{duration:180,easing:"ease-in"});
    anim.finished.catch(()=>{}).then(()=>{modal.close(nilai);menutup=false;});
  }
  modal.addEventListener("submit",e=>{e.preventDefault();tutup(e.submitter?.value||"batal");});
  modal.addEventListener("cancel",e=>{e.preventDefault();tutup("batal");});
  siapkanNavigasi();siapkanCarousel();siapkanCahaya();
}
// Dialog native HTML memberikan fokus modal dan tombol Escape. Data baru ditulis setelah konfirmasi.
function konfirmasi(teks){
  const dialog=ambil("konfirmasi");
  if(!dialog.showModal)return Promise.resolve(window.confirm(teks));
  if(sedangKonfirmasi)return Promise.resolve(false);
  sedangKonfirmasi=true;
  ambil("isiKonfirmasi").textContent=teks;
  dialog.returnValue="batal";
  return new Promise(function(resolve){
    dialog.addEventListener("close",function(){sedangKonfirmasi=false;resolve(dialog.returnValue==="lanjut");},{once:true});
    dialog.showModal();
  });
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
  lensaAktif();
  if (nama !== halamanAktif) {
    const arah = Object.keys(judul).indexOf(nama) > Object.keys(judul).indexOf(halamanAktif) ? 1 : -1;
    halamanAktif = nama;
    window.scrollTo(0, 0);
    if (animasiHalaman) animasiHalaman.cancel();
    if (gerakAktif()) animasiHalaman = ambil("halaman-"+nama).animate([{opacity:0.15,transform:`translateX(${arah*18}px) scale(.988)`},{opacity:1,transform:"none"}],{duration:340,easing:"cubic-bezier(.2,.8,.2,1)"});
  }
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
  siapkanOptik();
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
  if (tombol.disabled || sedangMengubah || sedangKonfirmasi || ambil("btnMuat").disabled) return;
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
  if (!await konfirmasi("Pastikan UID dan email berasal dari akun Authentication yang sama. Lanjutkan?")) return;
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
  if (sedangMengubah || sedangKonfirmasi || ambil("btnMuat").disabled) return;
  if (!await konfirmasi(tombol.textContent + " profil " + akun.data.nama + "?")) return;
  sedangMengubah = true;
  tampilDaftar();
  try {
    await updateDoc(doc(db, "users", akun.id), { aktif: akun.data.aktif !== true });
    pesan("Status profil berhasil diubah.", "ok");
    await muatDaftar();
  } catch (error) { pesan("Gagal mengubah status: " + error.message, "gagal"); }
  finally { sedangMengubah = false; tampilDaftar(); }
}
