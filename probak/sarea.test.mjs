// docs/sarea.mjs eta probak/esp32_simulatua.mjs-ren probak, broker lokalaren aurka (probak/broker_lokala.mjs).
// Aurretik, behin: cd probak && npm install      Gero proiektuaren karpetatik:
//   node --test probak/sarea.test.mjs
// EZ da probatzen: EMQX erreala, WSS (TLS) eta EMQX-k baimenik ezean itzultzen dituen kodeak. Hori EMQX sortzean begiratu behar da.
import "./nabigatzaile_itxura.mjs"; // LEHENENGOA: mqtt.esm.js kargatu aurretik
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import mqtt from "../docs/vendor/mqtt.esm.js";
import { konektatu, argitaratu, deskonektatu, saioaGorde, saioaKargatu, saioaAhaztu, azkenEgoeraGorde, azkenEgoeraKargatu, BROKER_URL } from "../docs/sarea.mjs";
import {
  egoeraIrakurri, erantzunaIrakurri, erregistroaIrakurri, releAgindua, ordutegiAgindua, zainDaudenakEguneratu, GAIA_EGOERA,
  GAIA_KONEKTATUTA, GAIA_ERREGISTROA,
} from "../docs/logika.mjs";
import {
  abiarazi, FAMILIA_ERABILTZAILEA, FAMILIA_PASAHITZA, ESP32_ERABILTZAILEA, ESP32_PASAHITZA,
} from "./broker_lokala.mjs";
import { sortu, aginduaIrakurri, egoeraTestua, erantzunaTestua, erregistroaTestua, gaurkoLeihoak } from "./esp32_simulatua.mjs";

const datua = (izena) => readFileSync(new URL(`./datuak/${izena}`, import.meta.url), "utf8");
const lo = (ms) => new Promise((ondo) => setTimeout(ondo, ms));

async function itxaron(baldintza, mugaMs, mezua) {
  const hasiera = Date.now();
  while (!baldintza()) {
    if (Date.now() - hasiera > mugaMs) assert.fail(`denbora agortu (${mugaMs} ms): ${mezua}`);
    await lo(25);
  }
}

// Jasotako azken egoera mezua, irakurrita (erregistroa eta erantzuna ez dira kontuan hartzen).
function azkenEgoera(k) {
  const m = k.mezuak.filter((x) => x.gaia === GAIA_EGOERA).at(-1);
  return m === undefined ? null : egoeraIrakurri(m.testua).datuak;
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
  // BROKER_URL benetakoa da 2026-12-18tik; adibide-helbidearekin probatzen da (ez du sarera irteten)
  assert.doesNotMatch(BROKER_URL, /BETETZEKO/);
  const k = bezeroaSortu("wss://BETETZEKO.emqxsl.com:8084/mqtt");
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
    await itxaron(() => k.mezuak.length > kopurua && k.mezuak.at(-1).gaia === GAIA_EGOERA, 3000, "ez da egoera berririk iritsi");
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
      azkenEgoera(k), Date.now()).baieztatuak.length === 1, 3000, "ordutegia ez da baieztatu");
  } finally { if (k.bezeroa) deskonektatu(k.bezeroa); await sim.itxi(); await b.itxi(); }
});

test("puntutik punturako: tenporizadorea (releAgindua 600 s) → egoerak 'tenporizadorea' dauka eta baieztatzen da; amaitzean aurrekora itzultzen da",
  async () => {
    const b = await abiarazi(0);
    let ordu_ms = Date.now(); // erlojua eskuz mugitzen da: 600 s itxaron gabe
    const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms: 50, orain_ms: () => ordu_ms });
    let k = { bezeroa: null };
    try {
      await sim.prest;
      k = bezeroaSortu(b.url);
      await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
      const bidalita_ms = ordu_ms;
      await argitaratu(k.bezeroa, releAgindua("pastor", false, bidalita_ms, 600));
      const zainak = [{ releId: "pastor", bidalita_ms, piztu: false, iraupena_s: 600 }];
      await itxaron(() => { const e = azkenEgoera(k); return e !== null && e.releak[0].tenporizadorea !== null; }, 3000, "egoerak ez du tenporizadorerik");
      const e = azkenEgoera(k);
      assert.equal(zainDaudenakEguneratu(zainak, e, ordu_ms).baieztatuak.length, 1);
      assert.deepEqual(e.releak[0].tenporizadorea, { amaiera_s: Math.floor(bidalita_ms / 1000) + 600, piztuta: false, ondoren: true });
      assert.equal(e.releak[0].piztuta, false);
      // Erregistroan gertaera berria: hasi, 600 s
      await itxaron(() => k.mezuak.some((m) => m.gaia === GAIA_ERREGISTROA && m.testua.includes("tenporizadorea_hasi")), 3000, "ez da 'hasi' gertaerarik iritsi");
      const g = erregistroaIrakurri(k.mezuak.filter((m) => m.gaia === GAIA_ERREGISTROA).at(-1).testua).datuak.gertaerak.at(-1);
      assert.deepEqual([g.mota, g.xehetasuna, g.iraupena_s], ["tenporizadorea_hasi", 0, 600]);

      // Ordua 601 s aurrera: amaitzen da (1 s-ro begiratzen du), pastorea piztuta (lehengoa) eta tenporizadorerik gabe
      ordu_ms += 601 * 1000;
      await itxaron(() => { const e2 = azkenEgoera(k); return e2 !== null && e2.releak[0].tenporizadorea === null; }, 4000, "tenporizadorea ez da amaitu");
      assert.equal(azkenEgoera(k).releak[0].piztuta, true, "amaitzean ez da aurreko egoerara itzuli");
      const amaiera = erregistroaIrakurri(k.mezuak.filter((m) => m.gaia === GAIA_ERREGISTROA).at(-1).testua).datuak.gertaerak.at(-1);
      assert.deepEqual([amaiera.mota, amaiera.xehetasuna], ["tenporizadorea_amaitu", 0]);
    } finally { if (k.bezeroa) deskonektatu(k.bezeroa); await sim.itxi(); await b.itxi(); }
  });

test("simulagailua: tenporizadorea sustitutzen da → aurreko egoera lehenengoarena; eskuzko agindu batek bertan behera uzten du; tenporizadoreaAmaitu", async () => {
  const b = await abiarazi(0);
  const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms: 0 });
  let k = { bezeroa: null };
  const bidali = async (agindua) => { await argitaratu(k.bezeroa, agindua); await lo(150); };
  try {
    await sim.prest;
    k = bezeroaSortu(b.url);
    await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");
    await bidali(releAgindua("pastor", false, Date.now(), 600)); // piztuta zegoen
    await bidali(releAgindua("pastor", true, Date.now(), 120)); // sustitutzen du
    assert.equal(sim.egoera.releak[0].tenporizadorea.ondoren, true, "aurreko egoera lehenengoarena izan behar du");
    await sim.tenporizadoreaAmaitu("pastor");
    assert.equal(sim.egoera.releak[0].tenporizadorea, null);
    assert.equal(sim.egoera.releak[0].piztuta, true);
    assert.throws(() => sim.tenporizadoreaAmaitu("pastor"), RangeError);

    await bidali(releAgindua("pastor", false, Date.now(), 600));
    await bidali(releAgindua("pastor", false, Date.now())); // eskuzkoa: tenporizadorea kentzen du eta egoera horretan geratzen da
    assert.equal(sim.egoera.releak[0].tenporizadorea, null);
    assert.equal(sim.egoera.releak[0].piztuta, false);
    await bidali(releAgindua("pastor", false, Date.now())); // errepikatua: ez da berriz apuntatzen
    const motak = erregistroaIrakurri(k.mezuak.filter((m) => m.gaia === GAIA_ERREGISTROA).at(-1).testua).datuak.gertaerak.map((g) => g.mota);
    assert.deepEqual(motak.slice(-2), ["tenporizadorea_hasi", "eskuz_itzali"]);
  } finally { if (k.bezeroa) deskonektatu(k.bezeroa); await sim.itxi(); await b.itxi(); }
});

test("puntutik punturako: ordutegia egunekin eta argi moduan baieztatzen dira; 'gaur' simulagailuak kalkulatzen du", async () => {
  const b = await abiarazi(0);
  const sim = sortu({ url: b.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms: 50 });
  let k = { bezeroa: null };
  try {
    await sim.prest;
    k = bezeroaSortu(b.url);
    await itxaron(() => k.azkena() === "konektatuta", 5000, "ez da konektatu");

    const egunekin = { gaituta: true, mota: "franjak", tarteak: [{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }, { piztu: "09:00", itzali: "11:00", egunak: "0000011" }] };
    let bidalita_ms = Date.now();
    await argitaratu(k.bezeroa, ordutegiAgindua("pastor", egunekin, bidalita_ms));
    await itxaron(() => { const e = azkenEgoera(k); return e !== null && zainDaudenakEguneratu([{ releId: "pastor", bidalita_ms, ordutegia: egunekin }], e, Date.now()).baieztatuak.length === 1; },
      3000, "egunekin ordutegia ez da baieztatu");

    const argia = { gaituta: true, mota: "argia", argi_orduak: "15:00" };
    bidalita_ms = Date.now();
    await argitaratu(k.bezeroa, ordutegiAgindua("oiloargi", argia, bidalita_ms));
    await itxaron(() => { const e = azkenEgoera(k); return e !== null && zainDaudenakEguneratu([{ releId: "oiloargi", bidalita_ms, ordutegia: argia }], e, Date.now()).baieztatuak.length === 1; },
      3000, "argi ordutegia ez da baieztatu");
    // 19:00 - 15:00 = 04:00 → [04:00, 07:00]
    assert.deepEqual(azkenEgoera(k).releak[1].gaur, [{ piztu: "04:00", itzali: "07:00" }]);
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

test("irakurlea: probak/datuak/agindua_ordutegia.txt (lehen faseko agindua: 4 tarte, 60 byte, egunik gabe = egun guztiak)", () => {
  const testua = datua("agindua_ordutegia.txt");
  assert.equal(testua.length, 60);
  const a = irakurri(PASTOR_O, testua);
  assert.equal(a.ok, true);
  assert.equal(a.agindua.ordutegia.tarteak.length, 4);
  assert.deepEqual(a.agindua.ordutegia.tarteak[3], { piztu: "22:00", itzali: "06:00", egunak: "1111111" });
  // logika.mjs-ek sortzen duena (ordutegiAgindua) eta hemen irakurtzen dena bat datoz
  const sortua = ordutegiAgindua("pastor", a.agindua.ordutegia, ORAIN_S * 1000);
  assert.equal(sortua.edukia, testua);
});

test("irakurlea: probak/datuak/agindua_ordutegia_v2.txt (4 tarte egunekin, 92 byte)", () => {
  const testua = datua("agindua_ordutegia_v2.txt");
  assert.equal(testua.length, 92);
  const a = irakurri(PASTOR_O, testua);
  assert.equal(a.ok, true);
  assert.deepEqual(a.agindua.ordutegia.tarteak.map((x) => x.egunak), ["1111100", "0000011", "1111100", "0000001"]);
  assert.equal(a.agindua.ordutegia.mota, "franjak");
  assert.equal(ordutegiAgindua("pastor", a.agindua.ordutegia, ORAIN_S * 1000).edukia, testua);
});

test("irakurlea: egunak (/ddddddd): 6 eta 8 zifra, 0/1 ez dena → eduki_okerra; /0000000 → ordutegi_okerra", () => {
  const o = (zatia) => errorea(PASTOR_O, `1 1797500000 ${zatia}`);
  assert.equal(o("07:00-09:00/1111100"), "ONDO");
  assert.equal(o("07:00-09:00"), "ONDO"); // «/» gabe = egun guztiak
  assert.equal(irakurri(PASTOR_O, "1 1797500000 07:00-09:00").agindua.ordutegia.tarteak[0].egunak, "1111111");
  assert.equal(o("07:00-09:00/1111102"), "eduki_okerra");
  assert.equal(o("07:00-09:00/111110"), "eduki_okerra");
  assert.equal(o("07:00-09:00/11111000"), "eduki_okerra");
  assert.equal(o("07:00-09:00/"), "eduki_okerra");
  assert.equal(o("07:00-09:00/0000000"), "ordutegi_okerra");
  // L-I 07-09 eta I 08-10 ez dira gainjartzen? Bai (igandea): ordutegi_okerra; L-V eta I-ren artean ez
  assert.equal(o("07:00-09:00/1111100 08:00-10:00/0000011"), "ONDO");
  assert.equal(o("07:00-09:00/1111111 08:00-10:00/0000001"), "ordutegi_okerra");
});

test("irakurlea: argi orduak (AHH:MM): 15:00 ondo; 00:30 eta 21:00 ordutegi_okerra; tarteekin nahastuta eduki_okerra", () => {
  const o = (zatia) => errorea(PASTOR_O, `1 1797500000 ${zatia}`);
  assert.equal(o("A15:00"), "ONDO");
  assert.deepEqual(irakurri(PASTOR_O, "1 1797500000 A15:00").agindua.ordutegia, { gaituta: true, mota: "argia", tarteak: [], argi_orduak: "15:00" });
  assert.equal(o("A01:00"), "ONDO");
  assert.equal(o("A20:00"), "ONDO");
  assert.equal(o("A00:30"), "ordutegi_okerra");
  assert.equal(o("A21:00"), "ordutegi_okerra");
  assert.equal(o("A24:00"), "ordutegi_okerra");
  assert.equal(o("A"), "eduki_okerra");
  assert.equal(o("A7:00"), "eduki_okerra");
  assert.equal(o("07:00-09:00 A15:00"), "eduki_okerra");
  assert.equal(o("A15:00 07:00-09:00"), "eduki_okerra");
  assert.equal(o("A15:00 A16:00"), "eduki_okerra");
  assert.equal(o("A15:00 "), "eduki_okerra");
  // argia egoera-gaian ez da ordutegia
  assert.equal(errorea(PASTOR_E, "1 1797500000 A15:00"), "eduki_okerra");
});

test("irakurlea: tenporizadorea («<0|1> <s> <iraupena>»): 3600 ondo; 59 eta 86401 eduki_okerra; 60 eta 86400 ondo", () => {
  const e = (iraupena) => errorea(PASTOR_E, `0 1797500000 ${iraupena}`);
  assert.equal(e("3600"), "ONDO");
  const a = irakurri(PASTOR_E, "0 1797500000 3600");
  assert.deepEqual([a.agindua.piztu, a.agindua.iraupena_s], [false, 3600]);
  assert.equal(irakurri(PASTOR_E, "1 1797500000").agindua.iraupena_s, 0);
  assert.equal(e("60"), "ONDO");
  assert.equal(e("86400"), "ONDO");
  assert.equal(e("0000060"), "ONDO"); // 7 digitu arte zeroekin
  for (const txarra of ["59", "86401", "0", "", "-60", "+60", "36 00", "3600 ", "3600x", "00000060", "99999999999"]) {
    assert.equal(e(txarra), "eduki_okerra", JSON.stringify(txarra));
  }
  assert.equal(errorea(PASTOR_E, "0 1797500000  3600"), "eduki_okerra"); // bi espazio
  // ordutegi-gaian ez da tenporizadorerik: «3600» ez da tarte bat
  assert.equal(errorea(PASTOR_O, "0 1797500000 3600"), "eduki_okerra");
  // tenporizadorea ere zaharra bada, zaharregia
  assert.equal(errorea(PASTOR_E, "0 1797499000 3600"), "zaharregia");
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

test("irakurlea: 128 byte irakurtzen dira, 129 ez; hutsa ez; 4 tarte egunekin 92 byte dira", () => {
  // Zeroak ezkerrean: zenbakia bera da (1797500000), baina edukia 128 byte da
  const ehun28 = `1 ${"0".repeat(116)}1797500000`;
  assert.equal(ehun28.length, 128);
  assert.equal(errorea(PASTOR_E, ehun28), "ONDO");
  assert.equal(errorea(PASTOR_E, `${ehun28}0`, null), "eduki_okerra"); // 129: luzera formatua baino lehen begiratzen da
  assert.equal(errorea(PASTOR_O, `${ehun28}0`), "eduki_okerra");
  assert.equal(errorea(PASTOR_E, "", null), "eduki_okerra");
  assert.equal(datua("agindua_ordutegia_v2.txt").length, 92);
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
  assert.equal(errorea(PASTOR_E, "0 9223372036854775807", null), "ordurik_ez"); // formatua ondo; ordurik gabe baztertua
  assert.equal(errorea(PASTOR_E, "1 9223372036854775808", null), "eduki_okerra");
});

test("irakurlea: ordutegi okerrak → ordutegi_okerra", () => {
  for (const e of ["1 1797500000 25:00-09:00", "1 1797500000 24:00-09:00", "1 1797500000 07:60-09:00", "1 1797500000 07:00-07:00",
    "1 1797500000 07:00-10:00 09:00-12:00", "1 1797500000 07:00-12:00 12:00-14:00", "1 1797500000 22:00-06:00 05:00-07:00"]) {
    assert.equal(errorea(PASTOR_O, e), "ordutegi_okerra", e);
  }
  assert.equal(errorea(PASTOR_O, "1 5 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00 09:00-10:00", 5), "ordutegi_okerra"); // 5 tarte
});

test("irakurlea: agindu zaharra ±120 s onartzen da, ±121 s ez; ordurik gabe baztertzen da, iraupenik gabeko «piztu» izan ezik", () => {
  assert.equal(errorea(PASTOR_E, "1 1797499879"), "zaharregia"); // -121
  assert.equal(errorea(PASTOR_E, "1 1797499880"), "ONDO"); // -120
  assert.equal(errorea(PASTOR_E, "1 1797500120"), "ONDO"); // +120
  assert.equal(errorea(PASTOR_E, "1 1797500121"), "zaharregia"); // +121
  assert.equal(errorea(PASTOR_E, "0 5", null), "ordurik_ez");
  assert.equal(errorea(PASTOR_E, "0 1797500000", null), "ordurik_ez");
  assert.equal(errorea(PASTOR_E, "1 5", null), "ONDO"); // H1: piztu beti
  assert.equal(errorea(PASTOR_E, "1 1797500000", null), "ONDO");
  assert.equal(errorea(PASTOR_E, "1 1797500000 600", null), "ordurik_ez"); // tenporizadoreak ordua behar du
  assert.equal(errorea(PASTOR_O, "1 1797500000 07:00-09:00", null), "ordurik_ez");
});

test("mezuen idazleak: egoera, erantzuna eta erregistroa probak/datuak/ adibideen berdinak dira (byte bakoitza)", () => {
  assert.equal(egoeraTestua(JSON.parse(datua("egoera.json"))), datua("egoera.json"));
  const e = JSON.parse(datua("erantzuna.json"));
  assert.equal(erantzunaTestua(e.gaia, e.errorea), datua("erantzuna.json"));
  assert.equal(erregistroaTestua(JSON.parse(datua("erregistroa.json")).gertaerak), datua("erregistroa.json"));
  assert.equal(JSON.parse(erantzunaTestua("a\"b", "eduki_okerra")).gaia, null); // gai arriskutsua → null, firmwareak bezala
});

test("gaur: franjak (egunak, gauerdia zeharkatzen duen buztana) eta argia (07:00 eta 19:00 finkoak)", () => {
  const ORAIN_OSTEGUNA = 1797500000; // 2026-12-17 (osteguna), 10:33 lokala
  const franjak = (tarteak, gaituta = true) => ({ gaituta, mota: "franjak", tarteak });
  const eguna = (piztu, itzali, egunak) => ({ piztu, itzali, egunak });
  // egoera.json-eko pastorea: osteguna → 07-09 (L-V) eta 18:00-21:30; 09-11 (S-I) ez
  assert.deepEqual(gaurkoLeihoak(JSON.parse(datua("egoera.json")).releak[0].ordutegia, ORAIN_OSTEGUNA),
    JSON.parse(datua("egoera.json")).releak[0].gaur);
  // Asteazkeneko 22:00-06:00 → osteguneko 00:00-06:00 buztana, tarteen aurretik
  assert.deepEqual(gaurkoLeihoak(franjak([eguna("07:00", "09:00", "0001000"), eguna("22:00", "06:00", "0010000")]), ORAIN_OSTEGUNA),
    [{ piztu: "00:00", itzali: "06:00" }, { piztu: "07:00", itzali: "09:00" }]);
  // Osteguneko 22:00-06:00: bere osoan gaur (hasierak gaur bat egiten du)
  assert.deepEqual(gaurkoLeihoak(franjak([eguna("22:00", "06:00", "0001000")]), ORAIN_OSTEGUNA), [{ piztu: "22:00", itzali: "06:00" }]);
  assert.deepEqual(gaurkoLeihoak(franjak([eguna("07:00", "09:00", "1110111")]), ORAIN_OSTEGUNA), []);
  assert.deepEqual(gaurkoLeihoak(franjak([eguna("07:00", "09:00", "1111111")], false), ORAIN_OSTEGUNA), []); // desgaituta
  assert.deepEqual(gaurkoLeihoak(franjak([eguna("07:00", "09:00", "1111111")]), null), []); // ordurik gabe
  const argia = (orduak) => ({ gaituta: true, mota: "argia", argi_orduak: orduak });
  assert.deepEqual(gaurkoLeihoak(argia("15:00"), ORAIN_OSTEGUNA), [{ piztu: "04:00", itzali: "07:00" }]);
  assert.deepEqual(gaurkoLeihoak(argia("20:00"), ORAIN_OSTEGUNA), [{ piztu: "00:00", itzali: "07:00" }]); // 19:00 - 20:00 < 00:00 → 00:00
  assert.deepEqual(gaurkoLeihoak(argia("12:00"), ORAIN_OSTEGUNA), []); // 07:00 ez da 07:00 baino lehenago
  assert.deepEqual(gaurkoLeihoak(argia("01:00"), ORAIN_OSTEGUNA), []);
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

test("azken egoera: gorde, kargatu; zaborra → null; saioa ahaztean hura ere bai", () => {
  const ls = localStorageFalsua();
  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
  assert.equal(azkenEgoeraKargatu(), null);
  const testua = readFileSync(new URL("./datuak/egoera.json", import.meta.url), "utf8");
  azkenEgoeraGorde(testua);
  assert.equal(azkenEgoeraKargatu().releak[0].id, "pastor");
  saioaAhaztu();
  assert.equal(ls.datuak.size, 0);
  for (const zaborra of ["{hautsita", "", "null", "{\"bertsioa\":1}"]) {
    azkenEgoeraGorde(zaborra);
    assert.equal(azkenEgoeraKargatu(), null, zaborra);
  }
});

test("saioa: localStorage-n zaborra badago → null, ez salbuespena", () => {
  const ls = localStorageFalsua();
  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
  for (const zaborra of ["{hautsita", "", "null", "[]", "42", "{\"erabiltzailea\":1,\"pasahitza\":2}", "{\"erabiltzailea\":\"a\"}"]) {
    ls.setItem("txabola.saioa", zaborra);
    assert.equal(saioaKargatu(), null, JSON.stringify(zaborra));
  }
});
