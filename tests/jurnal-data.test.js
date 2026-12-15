import { test } from "node:test";
import assert from "node:assert/strict";
import { tanggalWIB, batasBulan, jamWIB, formatTanggal, filterJurnal, rekapHarian, jurnalSama, statusKehadiran } from "../js/jurnal-data.js";

const contoh = (id, tanggal, status = "menunggu", judul = "Belajar HTML") =>
  ({id, uid:"siswa", tanggal, judul, uraian:"Membuat web", statusPersetujuan:status, catatanPembimbing:""});

test("batas tanggal dan jam mengikuti Asia/Jakarta", () => {
  assert.equal(tanggalWIB(new Date("2026-12-31T17:01:00Z")),"2027-01-01");
  assert.equal(jamWIB({toDate:() => new Date("2026-12-15T00:05:00Z")}),"07:05");
  assert.equal(jamWIB(null),"—");
  assert.equal(formatTanggal("2026-12-15"),"15 Desember 2026");
});

test("rentang bulan valid, termasuk pergantian tahun", () => {
  assert.deepEqual(batasBulan("2026-12"),["2026-12-01","2027-01-01"]);
  assert.deepEqual(batasBulan("2026-02"),["2026-02-01","2026-03-01"]);
  assert.throws(() => batasBulan("2026-13"));
});

test("filter bulan, status dan pencarian tidak mengubah data sumber", () => {
  const j = [contoh("a","2026-12-01"),contoh("b","2026-11-01"),contoh("c","2026-12-03","disetujui","Spreadsheet")];
  j[0].namaSiswa = "Dewi";
  assert.deepEqual(filterJurnal(j,"2026-12","menunggu","DEWI").map(d=>d.id),["a"]);
  assert.deepEqual(filterJurnal(j,"2026-12").map(d=>d.id),["c","a"]);
  assert.deepEqual(j.map(d=>d.id),["a","b","c"]);
});

test("presensi dan jurnal digabung per tanggal; dua jurnal tidak menggandakan hari hadir", () => {
  const a = [{tanggal:"2026-12-01",status:"hadir"},{tanggal:"2026-12-02",status:"terlambat"},{tanggal:"2026-12-03",status:"izin"}];
  const j = [contoh("a","2026-12-01"),contoh("b","2026-12-01","disetujui"),contoh("c","2026-12-04","perlu perbaikan")];
  const r = rekapHarian(a,j);
  assert.equal(r.daftar.length,4);
  assert.equal(r.hadir.hadir,1);
  assert.equal(r.hadir.terlambat,1);
  assert.equal(r.hadir.alfa,0);
  assert.equal(r.tanpaJurnal,1);
  assert.equal(r.statusJurnal.disetujui,1);
  assert.equal(r.statusJurnal["perlu perbaikan"],1);
  assert.equal(r.daftar[0].absen,null);
  assert.equal(statusKehadiran(r.daftar[0].absen),"belum tercatat");
  assert.equal(r.daftar[3].jurnal.length,2);
});

test("rekap kosong tidak menciptakan status atau hari alfa", () => {
  const r = rekapHarian([],[]);
  assert.equal(r.daftar.length,0);
  assert.equal(r.tanpaJurnal,0);
  assert.deepEqual(Object.values(r.hadir),[0,0,0,0,0]);
});

test("versi lama tidak dianggap sama jika isi atau status jurnal telah berubah", () => {
  const a = contoh("a","2026-12-01");
  assert.equal(jurnalSama(a,{...a,namaSiswa:"Dewi"}),true);
  assert.equal(jurnalSama(a,{...a,uraian:"Isi baru"}),false);
  assert.equal(jurnalSama(a,{...a,statusPersetujuan:"disetujui"}),false);
});
