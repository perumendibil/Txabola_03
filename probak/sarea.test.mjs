// docs/sarea.mjs eta probak/esp32_simulatua.mjs-ren probak, broker lokalaren aurka (probak/broker_lokala.mjs).
// Aurretik, behin: cd probak && npm install      Gero proiektuaren karpetatik:
//   node --test probak/sarea.test.mjs
// EZ da probatzen: EMQX erreala, WSS (TLS) eta EMQX-k baimenik ezean itzultzen dituen kodeak. Hori EMQX sortzean begiratu behar da.
import "./nabigatzaile_itxura.mjs"; // LEHENENGOA: mqtt.esm.js kargatu aurretik
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import mqtt from "../docs/vendor/mqtt.esm.js";
import { konektatu, argitaratu, deskonektatu, saioaGorde, saioaKargatu, saioaAhaztu, BROKER_URL } from "../docs/sarea.mjs";
import {
  egoeraIrakurri, erantzunaIrakurri, releAgindua, ordutegiAgindua, zainDaudenakEguneratu, GAIA_EGOERA, GAIA_KONEKTATUTA,
} from "../docs/logika.mjs";
import {
  abiarazi, FAMILIA_ERABILTZAILEA, FAMILIA_PASAHITZA, ESP32_ERABILTZAILEA, ESP32_PASAHITZA,
} from "./broker_lokala.mjs";
import { sortu, aginduaIrakurri, egoeraTestua, erantzunaTestua } from "./esp32_simulatua.mjs";

const datua = (izena) => readFileSync(new URL(`./datuak/${izena}`, import.meta.url), "utf8");
const lo = (ms) => new Promise((ondo) => setTimeout(ondo, ms));

async function itxaron(baldintza, mugaMs, mezua) {
  const hasiera = Date.now();
  while (!baldintza()) {
    if (Date.now() - hasiera > mugaMs) assert.fail(`denbora agortu (${mugaMs} ms): ${mezua}`);
    await lo(25);
  }
}

// Bezero bat sortzen du eta jasotakoa gordetzen du, probetan begiratzeko.
function bezeroaSortu(url, erabiltzailea = FAMILIA_ERABILTZAILEA, pasahitza = FAMILIA_PASAHITZA) {
  const emaitza = { egoerak: [], xehetasunak: [], mezuak: [], bezeroa: null };
  emaitza.bezeroa = konektatu(url, erabiltzailea, pasahitza, {
    mezua: (gaia, testua, atxikia) => emaitza.mezuak.push({ gaia, testua, atxikia }),
    konexioa: (egoera, xehetasuna) => { emaitza.egoerak.push(egoera); emaitza.xehetasunak.push(xehetasuna); },
  });
  emaitza.azkena = () => emaitza.egoerak.at(-1);
  return emaitza;
}

// «ESP32» gordina (MQTT.js zuzenean), simulagailua erabili gabe: gai bat argitaratzeko.
async function esp32Gordina(url) {
  const c = mqtt.connect(url, { username: ESP32_ERABILTZAILEA, password: ESP32_PASAHITZA, protocolVersion: 4, clean: true });
  await new Promise((ondo, gaizki) => { c.once("connect", ondo); c.once("error", gaizki); });
  return c;
}

// ---------------------------------------------------------------------------
test("konektatu: 'konektatzen' eta gero 'konektatuta'; saioa onartzen da", async () => {
  const b = await abiarazi(0);
  const k = bezeroaSortu(b.url);
  try {
    await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
    assert.equal(k.egoerak[0], "konektatzen");
  } finally { deskonektatu(k.bezeroa); await b.itxi(); }
});

test("pasahitz okerra: 'baimenik_ez' eta ez du berriro saiatzen", { timeout: 30000 }, async () => {
  const b = await abiarazi(0);
  const k = bezeroaSortu(b.url, FAMILIA_ERABILTZAILEA, "pasahitz-okerra");
  try {
    await itxaron(() => k.azkena() === "baimenik_ez", 5000, "ez da 'baimenik_ez' iritsi");
    assert.equal(b.autentifikazioak, 1);
    // Berrikonexio-tartea 5 s da: 7 s itxaron eta saiakera bat gehiago ez dagoela egiaztatu
    await lo(7000);
    assert.equal(b.autentifikazioak, 1, "pasahitz okerrarekin berriro saiatu da");
    assert.equal(k.azkena(), "baimenik_ez");
  } finally { deskonektatu(k.bezeroa); await b.itxi(); }
});

test("erabiltzaile ezezaguna ere 'baimenik_ez'", async () => {
  const b = await abiarazi(0);
  const k = bezeroaSortu(b.url, "ezezaguna", "x");
  try {
    await itxaron(() => k.azkena() === "baimenik_ez", 5000, "ez da 'baimenik_ez' iritsi");
  } finally { deskonektatu(k.bezeroa); await b.itxi(); }
});

test("BROKER_URL oraindik BETETZEKO bada: 'errorea' testu argiarekin, konexiorik gabe", async () => {
  assert.match(BROKER_URL, /BETETZEKO/);
  const k = bezeroaSortu(BROKER_URL);
  await itxaron(() => k.azkena() === "errorea", 1000, "ez da 'errorea' iritsi");
  assert.match(k.xehetasunak.at(-1), /BROKER_URL/);
  await assert.rejects(argitaratu(k.bezeroa, { gaia: "txabola/agindua/pastor/egoera", edukia: "1 1" }), { message: "konexiorik ez" });
});

test("erabiltzaile bereko bi bezero: biak konektatuta jarraitzen dute eta biek jasotzen dute", async () => {
  const b = await abiarazi(0);
  const k1 = bezeroaSortu(b.url);
  const k2 = bezeroaSortu(b.url);
  const esp = await esp32Gordina(b.url);
  try {
    await itxaron(() => k1.azkena() === "konektatuta" && k2.azkena() === "konektatuta", 5000, "ez dira biak konektatu");
    await lo(1000); // bezero-id berdinarekin brokerrak lehenengoa kanporatuko luke
    assert.equal(k1.azkena(), "konektatuta");
    assert.equal(k2.azkena(), "konektatuta");
    esp.publish(GAIA_KONEKTATUTA, "1", { qos: 1 });
    await itxaron(() => k1.mezuak.length === 1 && k2.mezuak.length === 1, 3000, "mezua ez da bietara iritsi");
  } finally { deskonektatu(k1.bezeroa); deskonektatu(k2.bezeroa); esp.end(true); await b.itxi(); }
});

test("brokerra eroriz eta berriz altxatuz: 'deskonektatuta', bakarrik bueltatzen da, harpidetzak bizi eta ilarara ez da ezer geratzen",
  { timeout: 30000 }, async () => {
    const b1 = await abiarazi(0);
    const portua = b1.portua;
    const k = bezeroaSortu(b1.url);
    let b2 = null;
    try {
      await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
      await b1.itxi();
      await itxaron(() => k.azkena() === "deskonektatuta", 5000, "ez da 'deskonektatuta' iritsi");

      // Konexiorik gabe: berehala baztertzen da eta ez da ezer ilaran geratzen
      const hasiera = Date.now();
      await assert.rejects(argitaratu(k.bezeroa, releAgindua("pastor", false, Date.now())), { message: "konexiorik ez" });
      assert.ok(Date.now() - hasiera < 200, "ez da berehala baztertu");

      b2 = await abiarazi(portua);
      await itxaron(() => k.azkena() === "konektatuta", 15000, "ez da bakarrik berriz konektatu");
      await lo(1000);
      assert.deepEqual(b2.argitaratuak, [], "berriz konektatzean, bidali gabeko agindu zaharra iritsi da brokerrera");

      // Harpidetzak bizirik: ESP32 batek argitaratutakoa iristen da
      const esp = await esp32Gordina(b2.url);
      esp.publish(GAIA_KONEKTATUTA, "1", { qos: 1 });
      await itxaron(() => k.mezuak.some((m) => m.gaia === GAIA_KONEKTATUTA), 3000, "berrikonektatu ondoren ez da mezurik iristen (harpidetza galduta?)");
      esp.end(true);
    } finally { deskonektatu(k.bezeroa); if (b2) await b2.itxi(); }
  });

test("argitaratu: baimenduta ondo; txabola/agindua/#-tik kanpo 'baimenik ez' eta brokerrak ez du jasotzen", async () => {
  const b = await abiarazi(0);
  const k = bezeroaSortu(b.url);
  try {
    await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
    const agindua = releAgindua("pastor", false, Date.now());
    await argitaratu(k.bezeroa, agindua); // ez da errorerik jaurtitzen
    await assert.rejects(argitaratu(k.bezeroa, { gaia: GAIA_EGOERA, edukia: "{}", atxikia: true }), { message: "baimenik ez" });
    assert.deepEqual(b.argitaratuak, [agindua.gaia]);
  } finally { deskonektatu(k.bezeroa); await b.itxi(); }
});

// ---------------------------------------------------------------------------
test("puntutik punturako: agindua → simulagailuaren egoera berria → zainDaudenakEguneratu baieztatzen du", async () => {
  const b = await abiarazi(0);
  const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms: 150 });
  let k = { bezeroa: null };
  try {
    await sim.prest; // sim-ak dena argitaratu du: appak sartzean, lehen mezuak atxikiak dira
    k = bezeroaSortu(b.url);
    await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
    // Atxikia: appa sim-a baino beranduago sartu da → lehen egoera atxikia da
    await itxaron(() => k.mezuak.some((m) => m.gaia === GAIA_EGOERA), 3000, "ez da egoera atxikirik iritsi");
    const lehena = k.mezuak.find((m) => m.gaia === GAIA_EGOERA);
    assert.equal(lehena.atxikia, true, "atxikitako egoerak atxikia=true izan behar du");
    assert.equal(egoeraIrakurri(lehena.testua).datuak.releak[0].piztuta, true); // pastorea lehenespenez piztuta

    const bidalita_ms = Date.now();
    const agindua = releAgindua("pastor", false, bidalita_ms);
    await argitaratu(k.bezeroa, agindua);
    let zainak = [{ releId: "pastor", bidalita_ms, piztu: false }];
    const kopurua = k.mezuak.length;
    await itxaron(() => k.mezuak.length > kopurua, 3000, "ez da egoera berririk iritsi");
    const berria = k.mezuak.at(-1);
    assert.equal(berria.gaia, GAIA_EGOERA);
    assert.equal(berria.atxikia, false, "zuzeneko mezuak atxikia=false izan behar du");
    const e = egoeraIrakurri(berria.testua);
    assert.equal(e.ok, true, e.errorea);
    const emaitza = zainDaudenakEguneratu(zainak, e.datuak, Date.now());
    assert.equal(emaitza.baieztatuak.length, 1);
    assert.equal(emaitza.agortuak.length, 0);

    // Ordutegi-agindua ere baieztatzen da
    const ordutegia = { gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }, { piztu: "18:00", itzali: "21:30" }] };
    const oAgindua = ordutegiAgindua("oiloargi", ordutegia, Date.now());
    await argitaratu(k.bezeroa, oAgindua);
    await itxaron(() => sim.egoera.releak[1].ordutegia.gaituta === true, 3000, "simulagailuak ez du ordutegia aplikatu");
    await itxaron(() => zainDaudenakEguneratu([{ releId: "oiloargi", bidalita_ms, ordutegia }],
      egoeraIrakurri(k.mezuak.at(-1).testua).datuak ?? sim.egoera, Date.now()).baieztatuak.length === 1, 3000, "ordutegia ez da baieztatu");
  } finally { if (k.bezeroa) deskonektatu(k.bezeroa); await sim.itxi(); await b.itxi(); }
});

test("puntutik punturako: duela 5 minutuko agindua → erantzuna 'zaharregia'; egoera ez da aldatzen", async () => {
  const b = await abiarazi(0);
  const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms: 50 });
  let k = { bezeroa: null };
  try {
    await sim.prest; // sim-ak dena argitaratu du: appak sartzean, lehen mezuak atxikiak dira
    k = bezeroaSortu(b.url);
    await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
    await argitaratu(k.bezeroa, releAgindua("pastor", false, Date.now() - 5 * 60 * 1000));
    await itxaron(() => k.mezuak.some((m) => m.gaia === "txabola/erantzuna"), 3000, "ez da erantzunik iritsi");
    const erantzuna = erantzunaIrakurri(k.mezuak.find((m) => m.gaia === "txabola/erantzuna").testua);
    assert.equal(erantzuna.ok, true, erantzuna.errorea);
    assert.equal(erantzuna.datuak.errorea, "zaharregia");
    assert.equal(erantzuna.datuak.gaia, "txabola/agindua/pastor/egoera");
    await lo(300);
    assert.equal(sim.egoera.releak[0].piztuta, true, "agindu zaharra aplikatu da");
  } finally { if (k.bezeroa) deskonektatu(k.bezeroa); await sim.itxi(); await b.itxi(); }
});

test("simulagailua: 'ordurik gabe' → ordua_s eta ntp_s null; RSSI aldatzen da; deskonexio zakarrak LWT ('0') eragiten du",
  async () => {
    const b = await abiarazi(0);
    const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA });
    let k = { bezeroa: null };
    try {
      await sim.prest; // sim-ak dena argitaratu du: appak sartzean, lehen mezuak atxikiak dira
      k = bezeroaSortu(b.url);
      await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
      const konektatutaLehena = () => k.mezuak.find((m) => m.gaia === GAIA_KONEKTATUTA);
      await itxaron(() => konektatutaLehena() !== undefined, 3000, "ez da konektatuta iritsi");
      assert.deepEqual([konektatutaLehena().testua, konektatutaLehena().atxikia], ["1", true]);

      await sim.ordurikGabe(true);
      await sim.rssiEzarri(-91);
      await itxaron(() => {
        const azkena = k.mezuak.filter((m) => m.gaia === GAIA_EGOERA).at(-1);
        return azkena !== undefined && JSON.parse(azkena.testua).ordua_s === null &&
          JSON.parse(azkena.testua).sentsoreak[0].balioa === -91;
      }, 3000, "ez da 'ordurik gabe' + RSSI -91 iritsi");
      const sinHora = egoeraIrakurri(k.mezuak.filter((m) => m.gaia === GAIA_EGOERA).at(-1).testua);
      assert.equal(sinHora.ok, true, sinHora.errorea);
      assert.equal(sinHora.datuak.ntp_s, null);

      const lehendik = k.mezuak.filter((m) => m.gaia === GAIA_KONEKTATUTA).length;
      sim.deskonektatuZakar();
      await itxaron(() => k.mezuak.filter((m) => m.gaia === GAIA_KONEKTATUTA).length > lehendik, 3000, "LWT ez da iritsi");
      assert.equal(k.mezuak.filter((m) => m.gaia === GAIA_KONEKTATUTA).at(-1).testua, "0");
    } finally { if (k.bezeroa) deskonektatu(k.bezeroa); await sim.itxi(); await b.itxi(); }
  });

test("simulagailua: pasahitz okerrarekin 'prest' baztertzen da", async () => {
  const b = await abiarazi(0);
  const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: "okerra" });
  try {
    await assert.rejects(sim.prest);
  } finally { sim.deskonektatuZakar(); await b.itxi(); }
});

// ---------------------------------------------------------------------------
// Simulagailuaren agindu-irakurlea: firmwareko probak/mezuak_proba.cpp-ren kasu berberak
// ---------------------------------------------------------------------------
const ORAIN_S = 1797500000;
const PASTOR_E = "txabola/agindua/pastor/egoera";
const PASTOR_O = "txabola/agindua/pastor/ordutegia";
const irakurri = (gaia, edukia, orain = ORAIN_S) => aginduaIrakurri(gaia, edukia, orain);
const errorea = (gaia, edukia, orain = ORAIN_S) => { const e = irakurri(gaia, edukia, orain); return e.ok ? "ONDO" : e.errorea; };

test("irakurlea: egoera-agindua", () => {
  const a = irakurri(PASTOR_E, "1 1797500000");
  assert.equal(a.ok, true);
  assert.deepEqual([a.agindua.releIndizea, a.agindua.mota, a.agindua.piztu, a.agindua.mugikorOrdua_s], [0, "egoera", true, 1797500000]);
  const b = irakurri("txabola/agindua/oiloargi/egoera", "0 1797500000");
  assert.deepEqual([b.agindua.releIndizea, b.agindua.piztu], [1, false]);
});

test("irakurlea: probak/datuak/agindua_ordutegia.txt (4 tarte, 60 byte)", () => {
  const testua = datua("agindua_ordutegia.txt");
  assert.equal(testua.length, 60);
  const a = irakurri(PASTOR_O, testua);
  assert.equal(a.ok, true);
  assert.equal(a.agindua.ordutegia.tarteak.length, 4);
  assert.deepEqual(a.agindua.ordutegia.tarteak[3], { piztu: "22:00", itzali: "06:00" });
  // logika.mjs-ek sortzen duena (ordutegiAgindua) eta hemen irakurtzen dena bat datoz
  const sortua = ordutegiAgindua("pastor", { gaituta: true, tarteak: a.agindua.ordutegia.tarteak }, ORAIN_S * 1000);
  assert.equal(sortua.edukia, testua);
});

test("irakurlea: 0 tarte, 00:00 eta 23:59", () => {
  const a = irakurri(PASTOR_O, "0 1797500000");
  assert.equal(a.ok, true);
  assert.deepEqual([a.agindua.ordutegia.gaituta, a.agindua.ordutegia.tarteak.length], [false, 0]);
  assert.equal(errorea(PASTOR_O, "1 1797500000 00:00-23:59"), "ONDO");
});

test("irakurlea: gai eta errele ezezagunak", () => {
  for (const gaia of ["txabola/agindua/pastor/besterik", "besteak/agindua/pastor/egoera", "txabola/agindua/pastor/egoera/",
    "txabola/agindua/", null]) {
    assert.equal(errorea(gaia, "1 1797500000"), "gai_ezezaguna", String(gaia));
  }
  for (const gaia of ["txabola/agindua/ezezaguna/egoera", "txabola/agindua/pasto/egoera", "txabola/agindua//egoera"]) {
    assert.equal(errorea(gaia, "1 1797500000"), "rele_ezezaguna", gaia);
  }
});

test("irakurlea: 64 byte irakurtzen dira, 65 ez; hutsa ez", () => {
  const sei = "1 12345678901234 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00";
  assert.equal(sei.length, 64);
  assert.equal(errorea(PASTOR_O, sei, 12345678901234), "ONDO");
  const sei5 = "1 123456789012345 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00";
  assert.equal(sei5.length, 65);
  assert.equal(errorea(PASTOR_O, sei5, null), "eduki_okerra");
  assert.equal(errorea(PASTOR_E, "", null), "eduki_okerra");
});

test("irakurlea: formatu okerrak → eduki_okerra", () => {
  const egoeraOkerrak = ["", "1", "1 ", "2 1797500000", "+1 1797500000", " 1 1797500000", "1  1797500000", "1 1797500000 ",
    "1 -5", "1 +5", "1 17975a0000", "1 99999999999999999999", "11 1797500000", "1\t1797500000", "1 1797500000 07:00-09:00"];
  for (const e of egoeraOkerrak) assert.equal(errorea(PASTOR_E, e, null), "eduki_okerra", JSON.stringify(e));
  const ordutegiOkerrak = ["1 1797500000 07:00-09:00 ", "1 1797500000  07:00-09:00", "1 1797500000 07:00-09:00  18:00-19:00",
    "1 1797500000 07:00-9:00", "1 1797500000 7:00-09:00", "1 1797500000 07:00-09:0", "1 1797500000 07:00_09:00",
    "1 1797500000 07:0009:00", "1 1797500000 0700-0900", "1 1797500000 07:00-09:00x", "1 1797500000 +7:00-09:00",
    "1 1797500000 07:00-09:00,18:00-19:00", "1 1797500000 07:00-09:00 18:00"];
  for (const e of ordutegiOkerrak) assert.equal(errorea(PASTOR_O, e, null), "eduki_okerra", JSON.stringify(e));
  // int64-ren muga: 19 digituko maximoa sartzen da, hurrengoa ez
  assert.equal(errorea(PASTOR_E, "1 9223372036854775807", null), "ordurik_ez"); // formatua ondo; ordurik gabe baztertua
  assert.equal(errorea(PASTOR_E, "1 9223372036854775808", null), "eduki_okerra");
});

test("irakurlea: ordutegi okerrak → ordutegi_okerra", () => {
  for (const e of ["1 1797500000 25:00-09:00", "1 1797500000 24:00-09:00", "1 1797500000 07:60-09:00", "1 1797500000 07:00-07:00",
    "1 1797500000 07:00-10:00 09:00-12:00", "1 1797500000 07:00-12:00 12:00-14:00", "1 1797500000 22:00-06:00 05:00-07:00"]) {
    assert.equal(errorea(PASTOR_O, e), "ordutegi_okerra", e);
  }
  assert.equal(errorea(PASTOR_O, "1 5 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00 09:00-10:00", 5), "ordutegi_okerra"); // 5 tarte
});

test("irakurlea: agindu zaharra ±120 s onartzen da, ±121 s ez; ordurik gabe baztertzen da", () => {
  assert.equal(errorea(PASTOR_E, "1 1797499879"), "zaharregia"); // -121
  assert.equal(errorea(PASTOR_E, "1 1797499880"), "ONDO"); // -120
  assert.equal(errorea(PASTOR_E, "1 1797500120"), "ONDO"); // +120
  assert.equal(errorea(PASTOR_E, "1 1797500121"), "zaharregia"); // +121
  assert.equal(errorea(PASTOR_E, "1 5", null), "ordurik_ez");
  assert.equal(errorea(PASTOR_E, "1 1797500000", null), "ordurik_ez");
  assert.equal(errorea(PASTOR_O, "1 1797500000 07:00-09:00", null), "ordurik_ez");
});

test("mezuen idazleak: egoera eta erantzuna probak/datuak/ adibideen berdinak dira", () => {
  assert.equal(egoeraTestua(JSON.parse(datua("egoera.json"))), datua("egoera.json"));
  const e = JSON.parse(datua("erantzuna.json"));
  assert.equal(erantzunaTestua(e.gaia, e.errorea), datua("erantzuna.json"));
  assert.equal(JSON.parse(erantzunaTestua("a\"b", "eduki_okerra")).gaia, null); // gai arriskutsua → null, firmwareak bezala
});

// ---------------------------------------------------------------------------
// Saioa: Node-k ez du localStorage erabilgarririk fitxategirik gabe; ordezko sinple bat jartzen da
// ---------------------------------------------------------------------------
function localStorageFalsua() {
  const datuak = new Map();
  return {
    getItem: (g) => (datuak.has(g) ? datuak.get(g) : null),
    setItem: (g, b) => datuak.set(g, String(b)),
    removeItem: (g) => datuak.delete(g),
    datuak,
  };
}

test("saioa: gorde, kargatu eta ahaztu", () => {
  Object.defineProperty(globalThis, "localStorage", { value: localStorageFalsua(), configurable: true, writable: true });
  assert.equal(saioaKargatu(), null);
  saioaGorde({ erabiltzailea: "txabola-familia", pasahitza: "sekretua" });
  assert.deepEqual(saioaKargatu(), { erabiltzailea: "txabola-familia", pasahitza: "sekretua" });
  saioaAhaztu();
  assert.equal(saioaKargatu(), null);
  assert.throws(() => saioaGorde({ erabiltzailea: "", pasahitza: "x" }), RangeError);
});

test("saioa: localStorage-n zaborra badago → null, ez salbuespena", () => {
  const ls = localStorageFalsua();
  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
  for (const zaborra of ["{hautsita", "", "null", "[]", "42", "{\"erabiltzailea\":1,\"pasahitza\":2}", "{\"erabiltzailea\":\"a\"}"]) {
    ls.setItem("txabola.saioa", zaborra);
    assert.equal(saioaKargatu(), null, JSON.stringify(zaborra));
  }
});
