// Uji tambahan divisi jurnal: hanya memakai emulator, tidak menyentuh Firebase asli.
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, deleteDoc, getDocs, collection, where, query } from "firebase/firestore";
import { tanggalWIB, batasBulan } from "../js/jurnal-data.js";

let env, siswa, pembimbing, teman;
const tanggal = tanggalWIB();
const jurnal = {uid:"j-siswa",tanggal,judul:"Kegiatan",uraian:"Mempelajari HTML",statusPersetujuan:"menunggu",catatanPembimbing:""};
before(async () => {
  env = await initializeTestEnvironment({projectId:"demo-absensi-pkl",firestore:{rules:readFileSync("firestore.rules","utf8")}});
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const [uid,role] of [["j-siswa","siswa"],["j-teman","siswa"],["j-guru","pembimbing"]]) {
      await setDoc(doc(db,"users",uid),{nama:uid,email:uid+"@example.test",role,aktif:true,kelas:"XII",tempatPKL:"Contoh",angkatan:"2026"});
    }
    await setDoc(doc(db,"attendance","j-siswa_"+tanggal),{uid:"j-siswa",tanggal,status:"izin",keterangan:"Izin",checkIn:null,checkOut:null});
  });
  const akun = uid => env.authenticatedContext(uid,{email:uid+"@example.test"}).firestore();
  siswa = akun("j-siswa"); pembimbing = akun("j-guru"); teman = akun("j-teman");
});
after(async () => { if (env) await env.cleanup(); });

test("jurnal dapat dikembalikan, diperbarui siswa, lalu disetujui dan dikunci", async () => {
  const s = doc(siswa,"journals","kegiatan"), p = doc(pembimbing,"journals","kegiatan");
  await assertSucceeds(setDoc(s,jurnal));
  await assertFails(updateDoc(p,{statusPersetujuan:"perlu perbaikan",catatanPembimbing:" "}));
  await assertSucceeds(updateDoc(p,{statusPersetujuan:"perlu perbaikan",catatanPembimbing:"Tambah hasil pekerjaan"}));
  await assertFails(updateDoc(s,{catatanPembimbing:"Catatan palsu"}));
  await assertSucceeds(updateDoc(s,{uraian:"Mempelajari HTML dan membuat halaman",statusPersetujuan:"menunggu"}));
  await assertFails(updateDoc(p,{judul:"Diubah guru",statusPersetujuan:"disetujui"}));
  await assertSucceeds(updateDoc(p,{statusPersetujuan:"disetujui",catatanPembimbing:"Baik"}));
  await assertFails(updateDoc(s,{uraian:"Ubah setelah disetujui"}));
  await assertFails(deleteDoc(s));
});

test("query jurnal dan attendance bulanan dibatasi pada pemilik atau staf", async () => {
  const [awal,akhir] = batasBulan(tanggal.slice(0,7));
  const q = (db,nama) => query(collection(db,nama),where("uid","==","j-siswa"),where("tanggal",">=",awal),where("tanggal","<",akhir));
  for (const nama of ["attendance","journals"]) {
    await assertSucceeds(getDocs(q(siswa,nama)));
    await assertSucceeds(getDocs(q(pembimbing,nama)));
    await assertFails(getDocs(q(teman,nama)));
  }
  await assertFails(setDoc(doc(teman,"journals","palsu"),jurnal));
});
