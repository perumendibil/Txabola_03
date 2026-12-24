// docs/laburpena.mjs-ren probak. Proiektuaren karpetatik:  node --test probak/laburpena.test.mjs
// Orduak UTC-n finkatuta daude eta txabolako ordua (Europe/Madrid) egiaztatzen da: probek ez dute PCren ordu-zonaren mendekotasunik.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gertaerakLaburtu, ERREGISTRO_LUZERA, LABURPEN_LEIHOA_S } from "../docs/laburpena.mjs";
import { erregistroaIrakurri, egoeraIrakurri } from "../docs/logika.mjs";

// 2026-12-21 12:00 UTC = 13:00 Madrilen (neguko ordua, UTC+1)
const ORAIN_MS = Date.UTC(2026, 11, 21, 12, 0, 0);
const s = (h, m = 0, egun = 21) => Date.UTC(2026, 11, egun, h, m) / 1000; // UTC orduak; Madrilen +1 h

const FRESKOA = { egoera: null, freskoa: true, linean: true };
const rele = (id, piztuta, tenporizadorea = null) => ({ id, izena: id === "pastor" ? "Pastorea" : "Oilo argia", piztuta, tenporizadorea });
const ikuspegia = (releak = [rele("pastor", true), rele("oiloargi", false)], aldaketak = {}) =>
  ({ egoera: { ordua_s: ORAIN_MS / 1000, biltegi_errorea: false, releak }, freskoa: true, linean: true, ...aldaketak });
const g = (mota, ordua_s, xehetasuna = 0) => ({ ordua_s, abiaraztea: 1, piztuta_s: 0, mota, xehetasuna, iraupena_s: 0 });
const laburtu = (gertaerak, iku = ikuspegia()) => gertaerakLaburtu(gertaerak, iku, ORAIN_MS);

test("14 wifi_etena 02:00etatik 04:00etara (Madrilen) -> puntu bakarra, adi", () => {
  // 01:00-03:00 UTC = 02:00-04:00 Madrilen
  const ger = Array.from({ length: 14 }, (_, i) => g("wifi_etena", s(1) + (i * 7200) / 13, 201));
  const l = laburtu(ger);
  assert.equal(l.maila, "adi");
  const wifi = l.puntuak.filter((p) => p.mota === "wifi_etena");
  assert.equal(wifi.length, 1);
  assert.equal(wifi[0].kopurua, 14);
  assert.equal(wifi[0].adi, true);
  assert.equal(wifi[0].lehena_s, s(1));
  assert.equal(wifi[0].azkena_s, s(3));
  assert.match(wifi[0].testua, /Wifia 14 aldiz eten da \(02:00 – 04:00\)/);
  assert.match(l.testua, /^Adi: /);
});

test("firmwareak bildutako etenak: kopurua batzen da (3 = adi), eta errele-aldaketak informazioa dira", () => {
  const l = laburtu([{ ...g("mqtt_etena", s(1), -4), kopurua: 2 }]);
  assert.equal(l.maila, "ondo");
  assert.match(l.testua, /Zerbitzariarekiko konexioa 2 aldiz eten da/);
  const adi = laburtu([{ ...g("mqtt_etena", s(1), -4), kopurua: 2 }, g("mqtt_etena", s(2), -3)]);
  assert.equal(adi.puntuak[0].kopurua, 3);
  assert.equal(adi.maila, "adi");
  const e = laburtu([g("eskuz_itzali", s(3), 0), g("ordutegiak_piztu", s(4), 1)]);
  assert.equal(e.maila, "ondo");
  assert.match(e.testua, /Pastorea eskuz itzali da \(04:00\)\. Oilo argia ordutegiak piztu du/);
});

test("erregistro hutsa -> «Dena ondo»", () => {
  const l = laburtu([]);
  assert.equal(l.maila, "ondo");
  assert.deepEqual(l.puntuak, []);
  assert.equal(l.osoa, true);
  assert.match(l.testua, /^Dena ondo/);
});

test("eraztuna beteta eta zaharrena leihoaren barruan -> osoa false eta ordua euskaraz", () => {
  // 02:12 UTC = 03:12 Madrilen; 30 gertaera, denak azken 24 orduan
  const ger = Array.from({ length: ERREGISTRO_LUZERA }, (_, i) => g("ordua_lortua", s(2, 12) + i * 60));
  const l = laburtu(ger);
  assert.equal(l.osoa, false);
  assert.equal(l.noiztik_s, s(2, 12));
  assert.match(l.testua, /03:12 ordutik aurrerako datuak bakarrik ditu/);
});

test("eraztuna beteta baina zaharrena leihotik kanpo -> osoa true; 29 gertaera -> osoa true", () => {
  const zaharra = Array.from({ length: ERREGISTRO_LUZERA }, (_, i) => g("ordua_lortua", s(2, 12, 19) + i * 60));
  assert.equal(laburtu(zaharra).osoa, true);
  const erdia = Array.from({ length: ERREGISTRO_LUZERA - 1 }, (_, i) => g("ordua_lortua", s(2, 12) + i * 60));
  assert.equal(laburtu(erdia).osoa, true);
});

test("berrabiarazi ondoren ordurik gabeko gertaerak: zaharraren atzean ez, leihoaren atzean bai", () => {
  const zaharra = g("wifi_etena", s(10, 0, 18), 1); // 3 egun lehenago
  // Zaharraren atzeko ordurik gabeko gertaera: ordurik ez dakigunez, leihoan sartzen da (planaren araua)
  let l = laburtu([zaharra, g("biltegi_errorea", null)]);
  assert.equal(l.puntuak.filter((p) => p.mota === "biltegi_errorea").length, 1);
  assert.equal(l.puntuak.find((p) => p.mota === "biltegi_errorea").lehena_s, null);
  assert.equal(l.maila, "adi");
  // Ordurik gabekoa zaharraren aurrean badago, kanpo geratzen da
  l = laburtu([g("biltegi_errorea", null), zaharra, g("ordua_lortua", s(5))]);
  assert.equal(l.puntuak.some((p) => p.mota === "biltegi_errorea"), false);
  assert.equal(l.maila, "ondo");
});

test("atalasea: 2 eten -> informazioa, 3 -> adi; wifi eta mqtt bananduta zenbatzen dira", () => {
  const bi = laburtu([g("wifi_etena", s(1)), g("wifi_etena", s(2))]);
  assert.equal(bi.maila, "ondo");
  assert.equal(bi.puntuak[0].adi, false);
  assert.match(bi.testua, /^Dena ondo\. Wifia 2 aldiz eten da/);
  const hiru = laburtu([g("mqtt_etena", s(1)), g("mqtt_etena", s(2)), g("mqtt_etena", s(3))]);
  assert.equal(hiru.maila, "adi");
  const nahasia = laburtu([g("wifi_etena", s(1)), g("wifi_etena", s(2)), g("mqtt_etena", s(3)), g("mqtt_etena", s(4))]);
  assert.equal(nahasia.maila, "ondo");
});

test("ezezaguna den gertaera mota -> informazioa, bere izenarekin", () => {
  const l = laburtu([g("mota_berria", s(5))]);
  assert.equal(l.maila, "ondo");
  assert.equal(l.puntuak[0].mota, "mota_berria");
  assert.equal(l.puntuak[0].adi, false);
  assert.match(l.puntuak[0].testua, /mota_berria/);
});

test("gertaerak null (edo ez-zerrenda) -> ezezaguna, errorerik gabe", () => {
  for (const x of [null, undefined, "kaixo", {}, 5]) {
    const l = laburtu(x);
    assert.equal(l.maila, "ezezaguna");
    assert.deepEqual(l.puntuak, []);
    assert.equal(l.noiztik_s, null);
    assert.equal(l.testua, "Gailuaren erregistroaren zain.");
  }
});

test("datu arraroak ez dute salbuespenik jaurtitzen", () => {
  const arraroak = [null, 3, "x", { mota: undefined }, { mota: "wifi_etena", ordua_s: "bihar" }, { mota: "lehenetsia", xehetasuna: "a" }, g("lehenetsia", s(5), 99)];
  assert.doesNotThrow(() => gertaerakLaburtu(arraroak, null, ORAIN_MS));
  assert.doesNotThrow(() => gertaerakLaburtu(arraroak, {}, NaN));
  assert.doesNotThrow(() => gertaerakLaburtu([g("lehenetsia", s(5), 0)], { egoera: { releak: "ez" } }, ORAIN_MS));
});

test("abiaraztea: motiboaren arabera adi edo informazioa", () => {
  const adi = [1, 3, 4, 5].map((m) => laburtu([g("abiaraztea", s(5), m)]));
  for (const l of adi) assert.equal(l.maila, "adi");
  const info = [2, 6].map((m) => laburtu([g("abiaraztea", s(5), m)]));
  for (const l of info) assert.equal(l.maila, "ondo");
  // Motibo desberdinak ez dira nahasten
  assert.equal(laburtu([g("abiaraztea", s(5), 2), g("abiaraztea", s(6), 3)]).puntuak.length, 2);
});

test("lehenetsia errele bakoitzeko bere puntua du eta adi da; tenporizadorea informazioa", () => {
  const l = laburtu([g("lehenetsia", s(5), 0), g("lehenetsia", s(5), 1), g("tenporizadorea_hasi", s(6), 0), g("tenporizadorea_amaitu", s(7), 0)]);
  assert.deepEqual(l.puntuak.filter((p) => p.mota === "lehenetsia").map((p) => p.releId), ["pastor", "oiloargi"]);
  assert.equal(l.maila, "adi");
  assert.equal(l.puntuak.find((p) => p.mota === "tenporizadorea_hasi").adi, false);
  assert.match(l.testua, /Pastorea: tenporizadorea hasi da/);
});

test("egoeratik: linean ez, datu zaharrak, ordurik ez, memoria errorea", () => {
  assert.match(laburtu([], ikuspegia(undefined, { linean: false })).testua, /Gailua ez dago linean/);
  const zaharra = laburtu([], ikuspegia(undefined, { freskoa: false }));
  assert.equal(zaharra.maila, "adi");
  assert.match(zaharra.testua, /datuak zaharrak/);
  const iku = ikuspegia();
  iku.egoera.ordua_s = null;
  assert.match(laburtu([], iku).testua, /ez du ordurik/);
  const mem = ikuspegia();
  mem.egoera.biltegi_errorea = true;
  assert.equal(laburtu([], mem).maila, "adi");
});

test("Pastorea itzalita tenporizadorerik gabe -> adi; tenporizadorearekin edo piztuta -> ondo", () => {
  const gabe = laburtu([], ikuspegia([rele("pastor", false)]));
  assert.equal(gabe.maila, "adi");
  assert.match(gabe.testua, /Pastorea itzalita dago, tenporizadorerik gabe/);
  assert.equal(gabe.puntuak[0].releId, "pastor");
  assert.equal(laburtu([], ikuspegia([rele("pastor", false, { amaiera_s: 1, piztuta: false, ondoren: true })])).maila, "ondo");
  assert.equal(laburtu([], ikuspegia([rele("pastor", true)])).maila, "ondo");
  // Beste errele bat itzalita egotea normala da
  assert.equal(laburtu([], ikuspegia([rele("pastor", true), rele("oiloargi", false)])).maila, "ondo");
  // Datuak zaharrak badira, itzalita ala ez ezin da jakin: ez da errele-puntua sortzen, baina bai «datu zaharrak»
  const zaharra = laburtu([], ikuspegia([rele("pastor", false)], { freskoa: false }));
  assert.equal(zaharra.puntuak.some((p) => p.mota === "rele_itzalita"), false);
  assert.equal(zaharra.maila, "adi");
});

test("probak/datuak/erregistroa.json eta egoera.json: kontratuko adibidea", () => {
  const erreg = erregistroaIrakurri(readFileSync(new URL("./datuak/erregistroa.json", import.meta.url), "utf8"));
  const egoera = egoeraIrakurri(readFileSync(new URL("./datuak/egoera.json", import.meta.url), "utf8"));
  assert.ok(erreg.ok && egoera.ok);
  const orain_ms = egoera.datuak.ordua_s * 1000;
  const l = gertaerakLaburtu(erreg.datuak.gertaerak, { egoera: egoera.datuak, freskoa: true, linean: true }, orain_ms);
  assert.equal(l.osoa, true); // 14 gertaera bakarrik
  assert.equal(l.maila, "adi");
  const motak = l.puntuak.map((p) => p.mota).sort();
  // Leihoan (azken 24 h): ordurik gabeko 2 gertaerak (berrabiaraztea 1. motiboarekin eta memoria errorea) eta azken berrabiaraztea,
  // ordua lortu da, tenporizadorea hasi/amaitu eta bi errele-aldaketa. Wifi eta MQTT eten zaharrak kanpo daude.
  assert.deepEqual(motak, ["abiaraztea", "abiaraztea", "biltegi_errorea", "eskuz_itzali", "ordua_lortua", "ordutegiak_piztu", "tenporizadorea_amaitu", "tenporizadorea_hasi"]);
  assert.equal(l.puntuak.find((p) => p.mota === "tenporizadorea_hasi").releId, "pastor");
  assert.ok(l.testua.startsWith("Adi: "));
});

test("leihoa 24 ordukoa da eta mugan sartzen da", () => {
  assert.equal(LABURPEN_LEIHOA_S, 86400);
  const mugan = ORAIN_MS / 1000 - LABURPEN_LEIHOA_S;
  assert.equal(laburtu([g("ordua_lortua", mugan)]).puntuak.length, 1);
  assert.equal(laburtu([g("ordua_lortua", mugan - 1)]).puntuak.length, 0);
});

// Codex-en berrikuspeneko kasuak (2026-12-21): lehen «Dena ondo» edo salbuespena ematen zuten
test("egoerarik ez edo ikuspegirik ez -> 'ezezaguna', inoiz ez «Dena ondo»", () => {
  for (const iku of [{ egoera: null, freskoa: true, linean: true }, undefined, null]) {
    const l = gertaerakLaburtu([], iku, ORAIN_MS);
    assert.equal(l.maila, "ezezaguna");
    assert.doesNotMatch(l.testua, /Dena ondo/);
  }
});
test("freskoa edo linean ez badira «true» -> adi, eta pastorearen egoera ez da begiratzen", () => {
  const l = laburtu([], ikuspegia([rele("pastor", false)], { freskoa: undefined }));
  assert.equal(l.maila, "adi");
  assert.ok(l.puntuak.some((p) => p.mota === "datu_zaharrak"));
  assert.ok(!l.puntuak.some((p) => p.mota === "rele_itzalita"));
  assert.ok(laburtu([], ikuspegia(undefined, { linean: undefined })).puntuak.some((p) => p.mota === "linean_ez"));
});
test("data-tartetik kanpoko ordua_s -> salbuespenik ez, «??:??»", () => {
  const l = laburtu([g("ordua_lortua", 9_000_000_000_000)]);
  assert.match(l.puntuak[0].testua, /\?\?:\?\?/);
});

// Codex: eraztuna beteta eta zaharrenak ordurik ez → ezin da esan 24 h osorik daudenik
test("registro lleno con el evento más antiguo sin hora -> no completo; desde el primero con hora", () => {
  const ger = [g("abiaraztea", null, 1), ...Array.from({ length: ERREGISTRO_LUZERA - 1 }, (_, i) => g("wifi_etena", s(8) + i * 60, 201))];
  const l = laburtu(ger);
  assert.equal(l.osoa, false);
  assert.equal(l.noiztik_s, s(8));
  // Bat ere ez ordudun: ez da 1970eko ordurik edo «??:??» asmatzen
  const ordurikGabe = laburtu(Array.from({ length: ERREGISTRO_LUZERA }, () => g("wifi_etena", null, 201)));
  assert.equal(ordurikGabe.osoa, false);
  assert.equal(ordurikGabe.noiztik_s, null);
  assert.match(ordurikGabe.testua, /Erregistroaren hasierak ez du ordurik\./);
  assert.doesNotMatch(ordurikGabe.testua, /01:00|\?\?:\?\?/);
});
