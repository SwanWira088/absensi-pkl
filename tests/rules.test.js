// Jalankan hanya di emulator: tidak menggunakan database Firebase asli.
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, collection, query, where, getDocs } from "firebase/firestore";
let env, admin, siswa, teman, pembimbing, nonaktif, tanpaProfil, salahEmail;
const tanggal = new Date(Date.now() + 7 * 3600000).toISOString().slice(0,10);
function profil(nama, role, aktif = true) {
  return {nama, email: nama + "@example.test", role, kelas:"XII RPL", tempatPKL:"PT Contoh", angkatan:"2026", aktif};
}
function db(uid, email = uid + "@example.test") {
  return env.authenticatedContext(uid, {email}).firestore();
}
function absen(uid) {
  return {uid, tanggal, checkIn: serverTimestamp(), checkOut:null, status:"hadir", keterangan:""};
}
function jurnal(uid) {
  return {uid, tanggal, judul:"Belajar HTML", uraian:"Membuat halaman\nMenguji hasil", statusPersetujuan:"menunggu", catatanPembimbing:""};
}
before(async function () {
  env = await initializeTestEnvironment({projectId:"demo-absensi-pkl", firestore:{rules:readFileSync("firestore.rules","utf8")}});
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async function (context) {
    const database = context.firestore();
    for (const [uid, role] of [["admin","admin"],["siswa","siswa"],["teman","siswa"],["guru","pembimbing"],["nonaktif","siswa"]]) {
      await setDoc(doc(database,"users",uid), profil(uid,role,uid !== "nonaktif"));
    }
    await setDoc(doc(database,"settings","config"), {batasTerlambat:"23:59", jamMasuk:"07:00", jamPulang:"15:00"});
    await setDoc(doc(database,"journals","jTeman"), jurnal("teman"));
  });
  admin=db("admin"); siswa=db("siswa"); teman=db("teman"); pembimbing=db("guru"); nonaktif=db("nonaktif"); tanpaProfil=db("baru"); salahEmail=db("siswa","palsu@example.test");
});
after(async function () { if (env) await env.cleanup(); });
test("1. Admin membuat profil UID dan pengguna membaca profil sendiri", async function () {
  await assertSucceeds(setDoc(doc(admin,"users","baru"),profil("baru","siswa")));
  await assertSucceeds(getDoc(doc(tanpaProfil,"users","baru")));
  await assertSucceeds(getDoc(doc(tanpaProfil,"settings","config")));
});
test("2. UID ganda, password, dan admin baru dari web ditolak", async function () {
  await assertFails(setDoc(doc(admin,"users","baru"),profil("baru","siswa")));
  await assertFails(setDoc(doc(admin,"users","password"),{...profil("password","siswa"),password:"rahasia"}));
  await assertFails(setDoc(doc(admin,"users","admin2"),profil("admin2","admin")));
});
test("3. Siswa dan pembimbing tidak bisa membuat profil atau mengubah role", async function () {
  await assertFails(setDoc(doc(siswa,"users","jahat"),profil("jahat","siswa")));
  await assertFails(setDoc(doc(pembimbing,"users","guru2"),profil("guru2","pembimbing")));
  await assertFails(updateDoc(doc(siswa,"users","siswa"),{role:"admin"}));
  await assertFails(updateDoc(doc(admin,"users","siswa"),{role:"admin"}));
});
test("4. Siswa tidak bisa membaca profil atau jurnal siswa lain", async function () {
  await assertFails(getDoc(doc(siswa,"users","teman")));
  await assertFails(getDoc(doc(siswa,"journals","jTeman")));
  await assertSucceeds(getDoc(doc(pembimbing,"journals","jTeman")));
});
test("5. Akun nonaktif, tanpa profil, email salah dan tanpa login tidak punya akses data", async function () {
  for (const d of [nonaktif,db("belum"),salahEmail,env.unauthenticatedContext().firestore()]) {
    await assertFails(getDoc(doc(d,"settings","config")));
  }
});
test("6. Admin bisa menonaktifkan dan mengaktifkan kembali profil; tidak bisa hapus", async function () {
  await assertSucceeds(updateDoc(doc(admin,"users","baru"),{aktif:false}));
  await assertFails(getDoc(doc(tanpaProfil,"settings","config")));
  await assertSucceeds(updateDoc(doc(admin,"users","baru"),{aktif:true}));
  await assertSucceeds(getDoc(doc(tanpaProfil,"settings","config")));
  await assertFails(deleteDoc(doc(admin,"users","baru")));
  await assertFails(updateDoc(doc(admin,"users","admin"),{aktif:false}));
});
test("7. Check-in server valid, ID palsu, jam palsu, status palsu dan absen ganda ditolak", async function () {
  const ref = doc(siswa,"attendance","siswa_"+tanggal);
  await assertFails(setDoc(doc(siswa,"attendance","acak"),absen("siswa")));
  await assertFails(setDoc(ref,{...absen("siswa"),checkIn:Timestamp.fromMillis(1)}));
  await assertFails(setDoc(ref,{...absen("siswa"),status:"terlambat"}));
  await assertSucceeds(setDoc(ref,absen("siswa")));
  await assertFails(setDoc(ref,absen("siswa")));
  await assertFails(getDoc(doc(teman,"attendance","siswa_"+tanggal)));
});
test("8. Check-out hanya waktu server, tidak bisa dua kali", async function () {
  const ref = doc(siswa,"attendance","siswa_"+tanggal);
  await assertFails(updateDoc(ref,{checkOut:Timestamp.fromMillis(1)}));
  await assertSucceeds(updateDoc(ref,{checkOut:serverTimestamp()}));
  await assertFails(updateDoc(ref,{checkOut:serverTimestamp()}));
});
test("9. Izin/sakit tanpa jam masuk diperbolehkan bila ada keterangan", async function () {
  const ref = doc(teman,"attendance","teman_"+tanggal);
  const data = {...absen("teman"),checkIn:null,status:"izin",keterangan:""};
  await assertFails(setDoc(ref,data));
  await assertSucceeds(setDoc(ref,{...data,keterangan:"Keperluan keluarga"}));
  await assertFails(updateDoc(ref,{checkOut:serverTimestamp()}));
});
test("10. Siswa tidak dapat menyetujui jurnal; pembimbing dapat; jurnal disetujui terkunci", async function () {
  const ref = doc(siswa,"journals","jSiswa");
  await assertFails(setDoc(ref,{...jurnal("siswa"),statusPersetujuan:"disetujui"}));
  await assertSucceeds(setDoc(ref,jurnal("siswa")));
  await assertFails(updateDoc(ref,{statusPersetujuan:"disetujui"}));
  await assertSucceeds(updateDoc(doc(pembimbing,"journals","jSiswa"),{statusPersetujuan:"disetujui",catatanPembimbing:"Baik"}));
  await assertFails(updateDoc(ref,{judul:"Diubah"}));
});
test("11. Settings hanya admin; koleksi lain tertutup", async function () {
  await assertFails(updateDoc(doc(siswa,"settings","config"),{batasTerlambat:"00:00"}));
  await assertFails(updateDoc(doc(admin,"settings","config"),{batasTerlambat:"99:99"}));
  await assertSucceeds(updateDoc(doc(admin,"settings","config"),{batasTerlambat:"07:15"}));
  await assertFails(setDoc(doc(admin,"rahasia","x"),{nilai:"x"}));
});

test("12. Query modul anggota: siswa hanya data sendiri, staf dapat membaca sesuai kebijakan saat ini", async function () {
  await assertSucceeds(getDocs(query(collection(siswa,"attendance"), where("uid","==","siswa"))));
  await assertSucceeds(getDocs(query(collection(siswa,"journals"), where("uid","==","siswa"))));
  await assertFails(getDocs(collection(siswa,"attendance")));
  await assertFails(getDocs(query(collection(siswa,"journals"), where("uid","==","teman"))));
  await assertSucceeds(getDocs(query(collection(pembimbing,"users"), where("role","==","siswa"))));
  await assertSucceeds(getDocs(query(collection(pembimbing,"journals"), where("statusPersetujuan","==","menunggu"))));
});
