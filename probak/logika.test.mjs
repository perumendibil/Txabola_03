// docs/logika.mjs-ren probak. Exekutatu proiektuaren karpetatik:
//   node --test probak/logika.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  egoeraIrakurri, erregistroaIrakurri, erantzunaIrakurri, egoeraFreskoa, releErakusteko,
  ordutegiaBalidatu, releAgindua, ordutegiAgindua, zainDaudenakEguneratu, saioaBalidatu,
  AGINDU_MUGA_MS, FRESKO_MAX_S, JSON_BERTSIOA, GAI_AURREKARIA,
} from "../docs/logika.mjs";

const datua = (izena) => readFileSync(new URL(`./datuak/${izena}`, import.meta.url), "utf8");
const egoeraTestua = datua("egoera.json");
const egoeraObj = () => JSON.parse(egoeraTestua);
const t = (piztu, itzali) => ({ piztu, itzali });
const ord = (...tarteak) => ({ gaituta: true, tarteak });

test("konstanteak", () => {
  assert.equal(JSON_BERTSIOA, 1);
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
test("JSON hautsia eta bertsioa: 2 → errorea", () => {
  for (const irakurle of [egoeraIrakurri, erregistroaIrakurri, erantzunaIrakurri]) {
    assert.deepEqual(irakurle("{\"bertsioa\":1,"), { ok: false, errorea: "JSON hautsia" });
    assert.equal(irakurle("[]").ok, false);
    assert.equal(irakurle("null").ok, false);
    const e = irakurle("{\"bertsioa\":2}");
    assert.equal(e.ok, false);
    assert.match(e.errorea, /bertsio/);
  }
});
test("erregistroa: ereduko fitxategia, ordua_s null eta mota ezezaguna", () => {
  const e = erregistroaIrakurri(datua("erregistroa.json"));
  assert.equal(e.ok, true);
  assert.equal(e.datuak.gertaerak.length, 10);
  assert.equal(e.datuak.gertaerak[6].ordua_s, null);
  const d = JSON.parse(datua("erregistroa.json"));
  d.gertaerak[0].mota = "mota_berria";
  assert.equal(erregistroaIrakurri(JSON.stringify(d)).ok, true);
  d.gertaerak[0].xehetasuna = 1.5;
  assert.equal(erregistroaIrakurri(JSON.stringify(d)).ok, false);
});
test("erantzuna: ereduko fitxategia, gaia null eta errorea falta", () => {
  const e = erantzunaIrakurri(datua("erantzuna.json"));
  assert.equal(e.ok, true);
  assert.equal(e.datuak.errorea, "zaharregia");
  assert.equal(erantzunaIrakurri("{\"bertsioa\":1,\"gaia\":null,\"errorea\":\"x\"}").ok, true);
  assert.equal(erantzunaIrakurri("{\"bertsioa\":1,\"gaia\":\"a\"}").ok, false);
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

// ---- Aginduak ----
test("releAgindua: gaia eta testua", () => {
  assert.deepEqual(releAgindua("pastor", true, 1797500000999), {
    gaia: "txabola/agindua/pastor/egoera", edukia: "1 1797500000", atxikia: false,
  });
  assert.equal(releAgindua("oiloargi", false, 1797500000000).edukia, "0 1797500000");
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
  const eskatua = { gaituta: true, tarteak: [t("07:00", "09:00"), t("18:00", "21:30")] };
  const zain = { releId: "pastor", ordutegia: eskatua, bidalita_ms: 0 };
  // ereduko egoeran pastor-ek ordutegi hori du
  assert.equal(zainDaudenakEguneratu([zain], egoeraObj(), 1000).baieztatuak.length, 1);
  const bestelakoa = { releId: "pastor", ordutegia: { gaituta: true, tarteak: [t("07:00", "09:30")] }, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([bestelakoa], egoeraObj(), 1000).zainak.length, 1);
  const gaitugabea = { releId: "pastor", ordutegia: { gaituta: false, tarteak: eskatua.tarteak }, bidalita_ms: 0 };
  assert.equal(zainDaudenakEguneratu([gaitugabea], egoeraObj(), 1000).zainak.length, 1);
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
