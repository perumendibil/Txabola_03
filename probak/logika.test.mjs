// docs/logika.mjs-ren probak. Exekutatu proiektuaren karpetatik:
//   node --test probak/logika.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  egoeraIrakurri, erregistroaIrakurri, erantzunaIrakurri, egoeraFreskoa, releErakusteko,
  ordutegiaBalidatu, releAgindua, ordutegiAgindua, zainDaudenakEguneratu, saioaBalidatu,
  releAldaketaBaimenduta, ordutegiAldaketaBaimenduta, ordutegiBera,
  AGINDU_MUGA_MS, FRESKO_MAX_S, JSON_BERTSIOA, GAI_AURREKARIA,
} from "../docs/logika.mjs";

const datua = (izena) => readFileSync(new URL(`./datuak/${izena}`, import.meta.url), "utf8");
const egoeraTestua = datua("egoera.json");
const egoeraObj = () => JSON.parse(egoeraTestua);
const t = (piztu, itzali) => ({ piztu, itzali });
const ord = (...tarteak) => ({ gaituta: true, tarteak });

test("konstanteak", () => {
  assert.equal(JSON_BERTSIOA, 2);
  assert.equal(AGINDU_MUGA_MS, 10000);
  assert.equal(FRESKO_MAX_S, 150);
  assert.equal(GAI_AURREKARIA, "txabola/");
});

// ---- Irakurketa ----
test("egoera: ereduko fitxategia irakurtzen da", () => {
  const e = egoeraIrakurri(egoeraTestua);
  assert.equal(e.ok, true);
  assert.equal(e.datuak.releak.length, 2);
  assert.equal(e.datuak.sentsoreak[0].balioa, -78);
});
test("egoera: ordua_s eta ntp_s null onartzen dira", () => {
  const d = egoeraObj(); d.ordua_s = null; d.ntp_s = null;
  const e = egoeraIrakurri(JSON.stringify(d));
  assert.equal(e.ok, true);
  assert.equal(e.datuak.ordua_s, null);
});
test("egoera: ordua_s testua bada, errorea", () => {
  const d = egoeraObj(); d.ordua_s = "x";
  const e = egoeraIrakurri(JSON.stringify(d));
  assert.equal(e.ok, false);
  assert.match(e.errorea, /ordua_s/);
});
test("egoera: sentsorearen balioa null onartzen da, testua ez", () => {
  const d = egoeraObj(); d.sentsoreak[0].balioa = null;
  assert.equal(egoeraIrakurri(JSON.stringify(d)).ok, true);
  d.sentsoreak[0].balioa = "-78";
  assert.equal(egoeraIrakurri(JSON.stringify(d)).ok, false);
});
test("egoera: eremu bat falta bada, errorea", () => {
  const d = egoeraObj(); delete d.tarte_max;
  assert.equal(egoeraIrakurri(JSON.stringify(d)).ok, false);
  const d2 = egoeraObj(); d2.releak[0].piztuta = 1;
  assert.equal(egoeraIrakurri(JSON.stringify(d2)).ok, false);
});
test("JSON hautsia eta bertsioa: 1 → errorea", () => {
  for (const irakurle of [egoeraIrakurri, erregistroaIrakurri, erantzunaIrakurri]) {
    assert.deepEqual(irakurle("{\"bertsioa\":2,"), { ok: false, errorea: "JSON hautsia" });
    assert.equal(irakurle("[]").ok, false);
    assert.equal(irakurle("null").ok, false);
    const e = irakurle("{\"bertsioa\":1}");
    assert.equal(e.ok, false);
    assert.match(e.errorea, /bertsio/);
  }
});
test("erregistroa: ereduko fitxategia, ordua_s null eta mota ezezaguna", () => {
  const e = erregistroaIrakurri(datua("erregistroa.json"));
  assert.equal(e.ok, true);
  assert.equal(e.datuak.gertaerak.length, 14);
  assert.equal(e.datuak.gertaerak[4].kopurua, 2);
  assert.equal(e.datuak.gertaerak[6].ordua_s, null);
  const d = JSON.parse(datua("erregistroa.json"));
  d.gertaerak[0].mota = "mota_berria";
  assert.equal(erregistroaIrakurri(JSON.stringify(d)).ok, true);
  delete d.gertaerak[0].kopurua; // firmware zaharrak ez du bidaltzen (eta atxikitako mezu zahar bat gera daiteke)
  assert.equal(erregistroaIrakurri(JSON.stringify(d)).ok, true);
  for (const k of [0, -1, 1.5, "2", null]) {
    d.gertaerak[0].kopurua = k;
    assert.equal(erregistroaIrakurri(JSON.stringify(d)).ok, false, `kopurua ${k}`);
  }
  d.gertaerak[0].kopurua = 1;
  d.gertaerak[0].xehetasuna = 1.5;
  assert.equal(erregistroaIrakurri(JSON.stringify(d)).ok, false);
});
test("erantzuna: ereduko fitxategia, gaia null eta errorea falta", () => {
  const e = erantzunaIrakurri(datua("erantzuna.json"));
  assert.equal(e.ok, true);
  assert.equal(e.datuak.errorea, "zaharregia");
  assert.equal(erantzunaIrakurri("{\"bertsioa\":2,\"gaia\":null,\"errorea\":\"x\"}").ok, true);
  assert.equal(erantzunaIrakurri("{\"bertsioa\":2,\"gaia\":\"a\"}").ok, false);
});

// ---- Freskotasuna eta erakusketa ----
test("freskoa: 150 s-tan bai, 151 s-tan ez (ordua_s-rekin)", () => {
  const egoera = { ordua_s: 1000000 };
  assert.equal(egoeraFreskoa(egoera, true, 0, (1000000 + 150) * 1000), true);
  assert.equal(egoeraFreskoa(egoera, true, 0, (1000000 + 151) * 1000), false);
});
test("freskoa: zuzenean iritsia 150 s-tan bai, 151 s-tan ez; ordurik gabe ere", () => {
  const egoera = { ordua_s: null };
  assert.equal(egoeraFreskoa(egoera, false, 5000, 5000 + 150000), true);
  assert.equal(egoeraFreskoa(egoera, false, 5000, 5000 + 151000), false);
});
test("atxikia eta zaharra → 'ezezaguna'", () => {
  const egoera = egoeraObj();
  const freskoa = egoeraFreskoa(egoera, true, 0, (egoera.ordua_s + 1000) * 1000);
  assert.equal(freskoa, false);
  assert.equal(releErakusteko(egoera, freskoa, true, "pastor"), "ezezaguna");
});
test("releErakusteko: piztuta, itzalita, gailua deskonektatuta, rele ezezaguna", () => {
  const egoera = egoeraObj();
  assert.equal(releErakusteko(egoera, true, true, "pastor"), "itzalita");
  egoera.releak[0].piztuta = true;
  assert.equal(releErakusteko(egoera, true, true, "pastor"), "piztuta");
  assert.equal(releErakusteko(egoera, true, true, "oiloargi"), "itzalita");
  assert.equal(releErakusteko(egoera, true, false, "pastor"), "ezezaguna");
  assert.equal(releErakusteko(egoera, true, true, "ez_dago"), "ezezaguna");
});

// ---- Ordutegiaren balidazioa ----
test("balidazioa: 4 tarte gainjarri gabe → ondo; 5.a → baztertua", () => {
  const lau = [t("07:00", "09:00"), t("12:00", "13:00"), t("18:00", "21:30"), t("22:00", "06:00")];
  assert.deepEqual(ordutegiaBalidatu(ord(...lau), 4), { ok: true });
  const bost = ordutegiaBalidatu(ord(...lau, t("10:00", "11:00")), 4);
  assert.equal(bost.ok, false);
  assert.equal(bost.tartea, -1);
});
test("balidazioa: 0 tarte eta gauerdia (00:00) onargarriak", () => {
  assert.deepEqual(ordutegiaBalidatu(ord(), 4), { ok: true });
  assert.deepEqual(ordutegiaBalidatu(ord(t("18:00", "00:00")), 4), { ok: true });
});
test("balidazioa: 22:00-06:00 bakarrik ondo; 05:00-07:00-rekin ez", () => {
  assert.deepEqual(ordutegiaBalidatu(ord(t("22:00", "06:00")), 4), { ok: true });
  const e = ordutegiaBalidatu(ord(t("22:00", "06:00"), t("05:00", "07:00")), 4);
  assert.equal(e.ok, false);
  assert.equal(e.tartea, 1);
});
test("balidazioa: gainjarriak, ukitzen direnak eta gauerdia gurutzatzen duten bik → ez", () => {
  assert.equal(ordutegiaBalidatu(ord(t("07:00", "10:00"), t("09:00", "12:00")), 4).ok, false);
  assert.equal(ordutegiaBalidatu(ord(t("07:00", "12:00"), t("12:00", "14:00")), 4).ok, false);
  assert.equal(ordutegiaBalidatu(ord(t("22:00", "06:00"), t("23:00", "05:00")), 4).ok, false);
  assert.equal(ordutegiaBalidatu(ord(t("22:00", "06:00"), t("21:00", "03:00")), 4).ok, false);
  // gauerdian ukitzen dira: 18:00-00:00 eta 00:00-02:00
  assert.equal(ordutegiaBalidatu(ord(t("18:00", "00:00"), t("00:00", "02:00")), 4).ok, false);
  // tarte batek besteen artean kabitzen da, ez da ukitzen → ondo
  assert.equal(ordutegiaBalidatu(ord(t("22:00", "06:00"), t("07:00", "21:59")), 4).ok, true);
});
test("balidazioa: piztu == itzali → itzali eremuan errorea", () => {
  const e = ordutegiaBalidatu(ord(t("07:00", "09:00"), t("12:00", "12:00")), 4);
  assert.equal(e.ok, false);
  assert.equal(e.tartea, 1);
  assert.equal(e.eremua, "itzali");
});
test("balidazioa: «7:00» eta «24:00» → errorea tartearekin eta eremuarekin", () => {
  const a = ordutegiaBalidatu(ord(t("07:00", "09:00"), t("7:00", "10:00")), 4);
  assert.deepEqual([a.ok, a.tartea, a.eremua], [false, 1, "piztu"]);
  assert.ok(a.errorea.length > 0);
  const b = ordutegiaBalidatu(ord(t("07:00", "24:00")), 4);
  assert.deepEqual([b.ok, b.tartea, b.eremua], [false, 0, "itzali"]);
  assert.equal(ordutegiaBalidatu(ord(t("07:60", "09:00")), 4).ok, false);
  assert.equal(ordutegiaBalidatu(ord(t(undefined, "09:00")), 4).ok, false);
});
test("balidazioa: ordutegi osoa gaizki osatua", () => {
  assert.equal(ordutegiaBalidatu(null, 4).ok, false);
  assert.equal(ordutegiaBalidatu({ gaituta: "bai", tarteak: [] }, 4).eremua, "gaituta");
  assert.equal(ordutegiaBalidatu({ gaituta: true }, 4).ok, false);
});
test("balidazioa: tarteMax egoeratik dator (2 → 3. tartea gehiegi)", () => {
  const hiru = [t("01:00", "02:00"), t("03:00", "04:00"), t("05:00", "06:00")];
  assert.equal(ordutegiaBalidatu(ord(...hiru), 2).ok, false);
  assert.equal(ordutegiaBalidatu(ord(...hiru), 3).ok, true);
});

test("balidazioa egunekin: L-V eta S-D ordu berean → ondo; astelehen bi gainjarrita → ez", () => {
  const e = (piztu, itzali, egunak) => ({ piztu, itzali, egunak });
  assert.deepEqual(ordutegiaBalidatu(ord(e("07:00", "09:00", "1111100"), e("07:00", "09:00", "0000011")), 4), { ok: true });
  const g = ordutegiaBalidatu(ord(e("07:00", "09:00", "1000000"), e("08:00", "10:00", "1000000")), 4);
  assert.deepEqual([g.ok, g.tartea, g.eremua], [false, 1, "piztu"]);
  // asteko zirkulua: igandea 22:00-06:00 astelehena 05:00-07:00-rekin gainjartzen da
  const z = ordutegiaBalidatu(ord(e("22:00", "06:00", "0000001"), e("05:00", "07:00", "1000000")), 4);
  assert.equal(z.ok, false);
  assert.equal(z.tartea, 1);
  // egunak aldatuta (asteartea) ez da gainjartzen
  assert.equal(ordutegiaBalidatu(ord(e("22:00", "06:00", "0000001"), e("05:00", "07:00", "0100000")), 4).ok, true);
  // egun hurrenkideetan ukitzen dira: L 22:00-00:00 eta M 00:00-02:00
  assert.equal(ordutegiaBalidatu(ord(e("22:00", "00:00", "1000000"), e("00:00", "02:00", "0100000")), 4).ok, false);
});
test("balidazioa egunekin: «0000000» eta formatu okerra → egunak eremuan errorea", () => {
  for (const egunak of ["0000000", "111111", "1111112", "abc", 5]) {
    const e = ordutegiaBalidatu(ord(t("06:00", "07:00"), { ...t("08:00", "09:00"), egunak }), 4);
    assert.deepEqual([e.ok, e.tartea, e.eremua], [false, 1, "egunak"], String(egunak));
  }
});
test("balidazioa argia: 01:00 eta 20:00 ondo; 00:30 eta 20:01 ez; tarterik ez", () => {
  const argia = (argi_orduak, gehiago = {}) => ordutegiaBalidatu({ gaituta: true, mota: "argia", argi_orduak, ...gehiago }, 4);
  assert.deepEqual(argia("15:00"), { ok: true });
  assert.deepEqual(argia("01:00"), { ok: true });
  assert.deepEqual(argia("20:00"), { ok: true });
  assert.equal(argia("00:30").eremua, "argi_orduak");
  assert.equal(argia("20:01").eremua, "argi_orduak");
  assert.equal(argia("5:00").ok, false);
  assert.equal(argia(undefined).ok, false);
  assert.equal(argia("15:00", { tarteak: [] }).ok, true); // zerrenda hutsa onartzen da
  assert.equal(argia("15:00", { tarteak: [t("07:00", "09:00")] }).ok, false);
  assert.equal(ordutegiaBalidatu({ gaituta: true, mota: "beste", tarteak: [] }, 4).ok, false);
});
test("egoera v2: eremu berriak balidatzen dira", () => {
  const gaizki = (aldatu) => { const d = egoeraObj(); aldatu(d); return egoeraIrakurri(JSON.stringify(d)); };
  assert.equal(gaizki((d) => { d.releak[0].abisatu_berriz_piztean = "bai"; }).ok, false);
  assert.equal(gaizki((d) => { d.releak[0].ordutegia.mota = "beste"; }).ok, false);
  assert.equal(gaizki((d) => { d.releak[0].ordutegia.tarteak[0].egunak = "11"; }).ok, false);
  assert.equal(gaizki((d) => { delete d.releak[0].ordutegia.tarteak[0].egunak; }).ok, false);
  assert.equal(gaizki((d) => { delete d.releak[1].ordutegia.argi_orduak; }).ok, false);
  assert.equal(gaizki((d) => { d.releak[1].ordutegia.tarteak = [{ piztu: "07:00", itzali: "08:00", egunak: "1111111" }]; }).ok, false);
  assert.equal(gaizki((d) => { d.releak[0].gaur = [{ piztu: "7:00", itzali: "08:00" }]; }).ok, false);
  assert.equal(gaizki((d) => { delete d.releak[0].gaur; }).ok, false);
  assert.equal(gaizki((d) => { d.releak[0].tenporizadorea.ondoren = 1; }).ok, false);
  assert.equal(gaizki((d) => { d.releak[0].tenporizadorea.amaiera_s = 1.5; }).ok, false);
  assert.equal(gaizki((d) => { delete d.releak[0].tenporizadorea; }).ok, false);
});

// ---- Aginduak ----
test("releAgindua: gaia eta testua", () => {
  assert.deepEqual(releAgindua("pastor", true, 1797500000999), {
    gaia: "txabola/agindua/pastor/egoera", edukia: "1 1797500000", atxikia: false,
  });
  assert.equal(releAgindua("oiloargi", false, 1797500000000).edukia, "0 1797500000");
});
test("releAgindua: iraupenarekin → «0 s 3600»; 59 edo 86401 → RangeError", () => {
  assert.equal(releAgindua("pastor", false, 1797500000000, 3600).edukia, "0 1797500000 3600");
  assert.equal(releAgindua("pastor", true, 1797500000000, 60).edukia, "1 1797500000 60");
  assert.equal(releAgindua("pastor", true, 1797500000000, 86400).edukia, "1 1797500000 86400");
  assert.equal(releAgindua("pastor", true, 1797500000000).edukia, "1 1797500000");
  for (const gaizki of [59, 86401, 1.5, NaN]) assert.throws(() => releAgindua("pastor", true, 1, gaizki), RangeError);
});
test("ordutegiAgindua: 4 tarte egunekin → agindua_ordutegia_v2.txt; egun guztiak → v1 (zeharkarik gabe)", () => {
  const egunekin = ordutegiAgindua("pastor", ord(
    { ...t("07:00", "09:00"), egunak: "1111100" }, { ...t("09:00", "11:00"), egunak: "0000011" },
    { ...t("18:00", "21:30"), egunak: "1111100" }, { ...t("22:00", "06:00"), egunak: "0000001" }), 1797500000000);
  // Firmwareak eta app-ak testu bera: probak/datuak/agindua_ordutegia_v2.txt (egun guztiak = «/» gabe, beheko kasua)
  assert.equal(egunekin.edukia, datua("agindua_ordutegia_v2.txt"));
  assert.ok(egunekin.edukia.length <= 128);
  const guztiak = ordutegiAgindua("pastor", ord(
    { ...t("07:00", "09:00"), egunak: "1111111" }, t("12:00", "13:00"), t("18:00", "21:30"), t("22:00", "06:00")), 1797500000000);
  assert.equal(guztiak.edukia, datua("agindua_ordutegia.txt"));
});
test("ordutegiAgindua: argia → «1 s A15:00»; 00:30 → errorea", () => {
  const a = ordutegiAgindua("oiloargi", { gaituta: true, mota: "argia", argi_orduak: "15:00" }, 1797500000000);
  assert.equal(a.edukia, "1 1797500000 A15:00");
  assert.equal(a.gaia, "txabola/agindua/oiloargi/ordutegia");
  const b = ordutegiAgindua("oiloargi", { gaituta: false, mota: "argia", argi_orduak: "15:00" }, 1797500000000);
  assert.equal(b.edukia, "0 1797500000 A15:00");
  assert.equal(ordutegiAgindua("oiloargi", { gaituta: true, mota: "argia", argi_orduak: "00:30" }, 1).ok, false);
});
test("ordutegiAgindua: 4 tarte → agindua_ordutegia.txt-ren testu bera", () => {
  const a = ordutegiAgindua("pastor", ord(
    t("07:00", "09:00"), t("12:00", "13:00"), t("18:00", "21:30"), t("22:00", "06:00")), 1797500000000);
  assert.equal(a.gaia, "txabola/agindua/pastor/ordutegia");
  assert.equal(a.edukia, datua("agindua_ordutegia.txt"));
  assert.equal(a.atxikia, false);
  assert.equal(a.edukia.length, 60);
});
test("ordutegiAgindua: 0 tarte, desgaituta → «0 segundoak», azken zuriunerik gabe", () => {
  const a = ordutegiAgindua("pastor", { gaituta: false, tarteak: [] }, 1797500000000);
  assert.equal(a.edukia, "0 1797500000");
});
test("ordutegiAgindua: ordutegi okerra → { ok: false, tartea, eremua, errorea }", () => {
  const a = ordutegiAgindua("pastor", ord(t("7:00", "09:00")), 1797500000000);
  assert.deepEqual([a.ok, a.tartea, a.eremua], [false, 0, "piztu"]);
  assert.equal(a.gaia, undefined);
});
test("aginduak: rele id okerra edo ordu okerra → salbuespena", () => {
  assert.throws(() => releAgindua("Pastor/x", true, 1), /rele id/);
  assert.throws(() => releAgindua("pastor", true, NaN), /orain_ms/);
  assert.throws(() => ordutegiAgindua("", ord(), 1), /rele id/);
});

// ---- Zain dauden aginduak ----
const zainEgoera = (piztuta) => {
  const e = egoeraObj();
  e.releak[0].piztuta = piztuta;
  return e;
};
test("zainak: 9 s-tan baieztatua, 10 s-tan agortua, 9 999 ms-tan oraindik zain", () => {
  const zain = { releId: "pastor", piztu: false, bidalita_ms: 100000 };
  // egoerak oraindik «piztuta» dio → ez dago baieztatuta
  let e = zainDaudenakEguneratu([zain], zainEgoera(true), 100000 + 9999);
  assert.deepEqual([e.zainak.length, e.baieztatuak.length, e.agortuak.length], [1, 0, 0]);
  e = zainDaudenakEguneratu([zain], zainEgoera(true), 100000 + 10000);
  assert.deepEqual([e.zainak.length, e.baieztatuak.length, e.agortuak.length], [0, 0, 1]);
  e = zainDaudenakEguneratu([zain], zainEgoera(false), 100000 + 9000);
  assert.deepEqual([e.zainak.length, e.baieztatuak.length, e.agortuak.length], [0, 1, 0]);
  assert.equal(e.baieztatuak[0], zain);
});
test("zainak: ordutegi-agindua baieztatzen da ordutegi bera iristen denean", () => {
  const eskatua = { gaituta: true, mota: "franjak", tarteak: [
    { piztu: "07:00", itzali: "09:00", egunak: "1111100" }, { piztu: "09:00", itzali: "11:00", egunak: "0000011" },
    { piztu: "18:00", itzali: "21:30", egunak: "1111111" }] };
  const zain = { releId: "pastor", ordutegia: eskatua, bidalita_ms: 0 };
  // ereduko egoeran pastor-ek ordutegi hori du
  assert.equal(zainDaudenakEguneratu([zain], egoeraObj(), 1000).baieztatuak.length, 1);
  const bestelakoa = { releId: "pastor", ordutegia: { gaituta: true, tarteak: [t("07:00", "09:30")] }, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([bestelakoa], egoeraObj(), 1000).zainak.length, 1);
  const egunGabe = { releId: "pastor", ordutegia: { gaituta: true, tarteak: eskatua.tarteak.map((x) => t(x.piztu, x.itzali)) }, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([egunGabe], egoeraObj(), 1000).zainak.length, 1); // egunak desberdinak
  const gaitugabea = { releId: "pastor", ordutegia: { gaituta: false, tarteak: eskatua.tarteak }, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([gaitugabea], egoeraObj(), 1000).zainak.length, 1);
});
test("zainak: argia baieztatzen da argi_orduak berdina bada", () => {
  const zain = (argi_orduak) => ({ releId: "oiloargi", ordutegia: { gaituta: true, mota: "argia", argi_orduak }, bidalita_ms: 0 });
  assert.equal(zainDaudenakEguneratu([zain("15:00")], egoeraObj(), 1000).baieztatuak.length, 1);
  assert.equal(zainDaudenakEguneratu([zain("14:00")], egoeraObj(), 1000).zainak.length, 1);
  // mota desberdina (franjak) ez da argiarekin nahasten
  const franjak = { releId: "oiloargi", ordutegia: { gaituta: true, tarteak: [] }, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([franjak], egoeraObj(), 1000).zainak.length, 1);
});
test("zainak: tenporizadorea ±120 s erlojuarekin baieztatzen da; piztuta desberdina ez", () => {
  // ereduko egoera: pastor amaiera_s 1797503600, piztuta false
  const zain = (bidalita_s, piztu = false) => ({ releId: "pastor", bidalita_ms: bidalita_s * 1000, piztu, iraupena_s: 3600 });
  const baieztatuak = (z) => zainDaudenakEguneratu([z], egoeraObj(), z.bidalita_ms + 1000).baieztatuak.length;
  assert.equal(baieztatuak(zain(1797500000)), 1);
  assert.equal(baieztatuak(zain(1797500000 - 120)), 1);
  assert.equal(baieztatuak(zain(1797500000 + 120)), 1);
  assert.equal(baieztatuak(zain(1797500000 + 130)), 0);
  assert.equal(baieztatuak(zain(1797500000, true)), 0);
  // tenporizadorerik gabeko releak (oiloargi) ez du baieztatzen
  const gabe = { releId: "oiloargi", bidalita_ms: 1797500000000, piztu: false, iraupena_s: 3600 };
  assert.equal(baieztatuak(gabe), 0);
});
test("zainak: rele ezezaguna ez da baieztatzen; zerrenda hutsa ondo", () => {
  const zain = { releId: "ez_dago", piztu: true, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([zain], egoeraObj(), 20000).agortuak.length, 1);
  assert.deepEqual(zainDaudenakEguneratu([], egoeraObj(), 0), { zainak: [], baieztatuak: [], agortuak: [] });
});

// ---- Saioa ----
test("saioaBalidatu", () => {
  assert.deepEqual(saioaBalidatu({ erabiltzailea: "familia", pasahitza: "x" }), { ok: true });
  assert.equal(saioaBalidatu({ erabiltzailea: "  ", pasahitza: "x" }).eremua, "erabiltzailea");
  assert.equal(saioaBalidatu({ erabiltzailea: "familia", pasahitza: "" }).eremua, "pasahitza");
  assert.equal(saioaBalidatu({ pasahitza: "x" }).ok, false);
  assert.equal(saioaBalidatu(undefined).ok, false);
});

// Codex-ek proposatua (2026-12-17): mugikorraren erlojua atzera joaten bada, adina negatiboa da.
test("erlojua atzera: egoera ez da freskoa eta agindua agortzen da", () => {
  assert.equal(egoeraFreskoa({ ordua_s: null }, false, 200000, 100000), false);
  const z = { releId: "pastor", bidalita_ms: 200000, piztu: true };
  const egoera = { releak: [{ id: "pastor", piztuta: false, ordutegia: { gaituta: false, tarteak: [] } }] };
  assert.deepEqual(zainDaudenakEguneratu([z], egoera, 100000).agortuak, [z]);
});

test("zainak: tenporizadore zahar batek ez du berria baieztatzen (Codex, 4. fasea)", () => {
  // 12:00-etan «itzali 30 min» bidali da; lehendik «itzali» bat zegoen, 12:31:30-ean amaitzen dena (125 s barruan)
  const bidalita_ms = Date.UTC(2026, 11, 18, 11, 0, 0);
  const zaharra = { amaiera_s: bidalita_ms / 1000 + 1890, piztuta: false, ondoren: true };
  const zaina = { releId: "pastor", bidalita_ms, piztu: false, iraupena_s: 1800, aurreko_amaiera_s: zaharra.amaiera_s };
  const egoera = { releak: [{ id: "pastor", piztuta: false, tenporizadorea: zaharra }] };
  const e = zainDaudenakEguneratu([zaina], egoera, bidalita_ms + 1000);
  assert.equal(e.baieztatuak.length, 0);
  assert.equal(e.zainak.length, 1);
  // Gailuaren tenporizadore berria (beste amaiera bat) → baieztatua
  const berria = { amaiera_s: bidalita_ms / 1000 + 1800 + 60, piztuta: false, ondoren: true };
  const e2 = zainDaudenakEguneratu([zaina], { releak: [{ id: "pastor", piztuta: false, tenporizadorea: berria }] }, bidalita_ms + 2000);
  assert.equal(e2.baieztatuak.length, 1);
});

// ---- Aginduen baimena (interruptorea, editorea eta JARVIS) ----
// ikuspegia normala: egoera freskoa, ordua duena, gailua linean, zain ezer ez
const ikus = (aldaketak = {}) => ({ egoera: egoeraObj(), freskoa: true, linean: true, zainak: [], ...aldaketak });
const ordurikGabe = () => { const e = egoeraObj(); e.ordua_s = null; return ikus({ egoera: e }); };
const arrazoia = (e) => (e.ok ? null : e.arrazoia);

test("releAldaketaBaimenduta: normala → ok; iraupena 60 eta 86400 → ok", () => {
  assert.deepEqual(releAldaketaBaimenduta(ikus(), "pastor", true, 0), { ok: true });
  assert.equal(releAldaketaBaimenduta(ikus(), "pastor", false, 60).ok, true);
  assert.equal(releAldaketaBaimenduta(ikus(), "pastor", false, 86400).ok, true);
});
test("releAldaketaBaimenduta: iraupena 59, 86401, 90.5 eta «600» → 'iraupena'", () => {
  for (const i of [59, 86401, 90.5, "600", -60, NaN]) {
    assert.equal(arrazoia(releAldaketaBaimenduta(ikus(), "pastor", true, i)), "iraupena", String(i));
  }
});
test("releAldaketaBaimenduta: ordurik gabe piztu bakarrik, tenporizadorerik gabe", () => {
  assert.equal(releAldaketaBaimenduta(ordurikGabe(), "pastor", true, 0).ok, true);
  assert.equal(arrazoia(releAldaketaBaimenduta(ordurikGabe(), "pastor", false, 0)), "ordurik_ez");
  assert.equal(arrazoia(releAldaketaBaimenduta(ordurikGabe(), "pastor", true, 600)), "ordurik_ez");
  assert.equal(arrazoia(releAldaketaBaimenduta(ordurikGabe(), "pastor", false, 600)), "ordurik_ez");
});
test("releAldaketaBaimenduta: egoerarik ez → 'ezezaguna', salbuespenik gabe (lehen petatzen zen)", () => {
  assert.equal(arrazoia(releAldaketaBaimenduta(ikus({ egoera: null }), "pastor", true, 0)), "ezezaguna");
});
test("baimenak: egoera zaharra edo gailua lineaz kanpo → 'ezezaguna' (bi aginduetan)", () => {
  for (const aldaketa of [{ freskoa: false }, { linean: false }]) {
    assert.equal(arrazoia(releAldaketaBaimenduta(ikus(aldaketa), "pastor", true, 0)), "ezezaguna");
    assert.equal(arrazoia(ordutegiAldaketaBaimenduta(ikus(aldaketa), "pastor")), "ezezaguna");
  }
});
test("baimenak: rele ezezaguna → 'rele_ezezaguna' (bi aginduetan)", () => {
  assert.equal(arrazoia(releAldaketaBaimenduta(ikus(), "valla", true, 0)), "rele_ezezaguna");
  assert.equal(arrazoia(ordutegiAldaketaBaimenduta(ikus(), "valla")), "rele_ezezaguna");
});
test("baimenak: zain dagoen agindua → 'zain', baina bakoitza bere motakoa bakarrik blokeatzen du", () => {
  const egoeraZaina = ikus({ zainak: [{ releId: "pastor", bidalita_ms: 1, piztu: true }] });
  const ordutegiZaina = ikus({ zainak: [{ releId: "pastor", bidalita_ms: 1, ordutegia: { gaituta: true, tarteak: [] } }] });
  assert.equal(arrazoia(releAldaketaBaimenduta(egoeraZaina, "pastor", false, 0)), "zain");
  assert.equal(ordutegiAldaketaBaimenduta(egoeraZaina, "pastor").ok, true);
  assert.equal(arrazoia(ordutegiAldaketaBaimenduta(ordutegiZaina, "pastor")), "zain");
  assert.equal(releAldaketaBaimenduta(ordutegiZaina, "pastor", false, 0).ok, true);
  assert.equal(releAldaketaBaimenduta(egoeraZaina, "oiloargi", true, 0).ok, true); // beste rele bat
});
test("ordutegiAldaketaBaimenduta: normala → ok; ordurik gabe → 'ordurik_ez' beti", () => {
  assert.deepEqual(ordutegiAldaketaBaimenduta(ikus(), "oiloargi"), { ok: true });
  assert.equal(arrazoia(ordutegiAldaketaBaimenduta(ordurikGabe(), "oiloargi")), "ordurik_ez");
});
// Codex-en berrikuspeneko kasuak (2026-12-21): lehen 3., 4., 5. eta 6.a huts egiten zuten
test("baimenak (Codex): piztu boolearra ez bada → 'piztu' («\"false\"» testuak PIZTU bidaliko luke)", () => {
  for (const okerra of ["false", "true", 0, 1, null, undefined]) {
    assert.equal(arrazoia(releAldaketaBaimenduta(ikus(), "pastor", okerra, 0)), "piztu");
  }
});
test("baimenak (Codex): ordua_s undefined → ordurik gabe bezala (ordutegia eta itzali baztertuta)", () => {
  const ikuspegia = ikus();
  ikuspegia.egoera = { ...ikuspegia.egoera, ordua_s: undefined };
  assert.equal(arrazoia(ordutegiAldaketaBaimenduta(ikuspegia, "pastor")), "ordurik_ez");
  assert.equal(arrazoia(releAldaketaBaimenduta(ikuspegia, "pastor", false, 0)), "ordurik_ez");
});
test("baimenak (Codex): itxura txarreko ikuspegia → 'ezezaguna', salbuespenik gabe", () => {
  for (const okerra of [undefined, null, {}, { ...ikus(), zainak: undefined }, { ...ikus(), zainak: null },
    { ...ikus(), egoera: { ordua_s: 1, releak: null } }]) {
    assert.equal(arrazoia(releAldaketaBaimenduta(okerra, "pastor", true, 0)), "ezezaguna");
    assert.equal(arrazoia(ordutegiAldaketaBaimenduta(okerra, "pastor")), "ezezaguna");
  }
});
test("baimenak (Codex): formatu txarreko id-a egoeran badago ere → 'rele_ezezaguna'", () => {
  const ikuspegia = ikus();
  ikuspegia.egoera = { ...ikuspegia.egoera, releak: [...ikuspegia.egoera.releak, { id: "bad id" }] };
  for (const id of ["bad id", "", 5, null]) {
    assert.equal(arrazoia(ordutegiAldaketaBaimenduta(ikuspegia, id)), "rele_ezezaguna");
    assert.equal(arrazoia(releAldaketaBaimenduta(ikuspegia, id, true, 0)), "rele_ezezaguna");
  }
});
test("baimenak (Codex): beste rele baten zaina aurretik egonda ere blokeatzen du; iraupen erraldoia → 'iraupena'", () => {
  const ikuspegia = { ...ikus(), zainak: [{ releId: "oiloargi", ordutegia: {} }, { releId: "pastor", piztu: false }] };
  assert.equal(arrazoia(releAldaketaBaimenduta(ikuspegia, "pastor", true, 0)), "zain");
  assert.equal(arrazoia(releAldaketaBaimenduta(ikus(), "pastor", true, Number.MAX_SAFE_INTEGER)), "iraupena");
});

test("ordutegiBera esportatuta dago", () => {
  assert.equal(ordutegiBera({ mota: "argia", gaituta: true, argi_orduak: "15:00" }, { gaituta: true, mota: "argia", argi_orduak: "15:00" }), true);
  assert.equal(ordutegiBera({ mota: "argia", gaituta: true, argi_orduak: "15:00" }, { gaituta: true, mota: "argia", argi_orduak: "16:00" }), false);
});
