// JARVIS-en punta-puntako proba: Chromium (Playwright) + broker lokala + ESP32 simulatua + Gemini faltsua (page.route).
// Exekutatu proiektuaren karpetatik:   node --test probak/jarvis_e2e.mjs
// Argazkiak ateratzeko (aukerakoa):      JARVIS_ARGAZKIAK=<karpeta> node --test probak/jarvis_e2e.mjs
// Ez du Google-ra inoiz deitzen eta Gemini-ren gako erreala ez du ukitzen: GAKO_PROBA asmatutakoa da.
// Garrantzitsuena: «Sí» ukitu arte, txabola/agindua/# gaian EZ da ezer argitaratzen (harpidedun batek zenbatzen ditu).
import "./nabigatzaile_itxura.mjs"; // LEHENENGOA: mqtt.esm.js kargatu aurretik
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import mqtt from "../docs/vendor/mqtt.esm.js";
import { ordutegiAgindua } from "../docs/logika.mjs";
import { GEMINI_ERROREAK, HESI_ABISUA } from "../docs/jarvis.mjs";
import { abiarazi, ESP32_ERABILTZAILEA, ESP32_PASAHITZA, FAMILIA_ERABILTZAILEA, FAMILIA_PASAHITZA } from "./broker_lokala.mjs";
import { sortu, erantzunaTestua } from "./esp32_simulatua.mjs";
import { ESZENATOKIAK } from "./gemini_gezurra.mjs";

const ERROA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAKO_PROBA = "AIzaSyPROBA-asmatutako-gakoa-000000000"; // ez da benetakoa; inon ez da agertu behar (kontsola, URLa)
const AGINDU_ATZERAPENA_MS = 150; // simulagailuak aginduari erantzuteko denbora
const ISILTASUNA_MS = 900;        // «ez da ezer argitaratu» egiaztatu aurretik itxaron beharrekoa (broker + simulagailua + app)
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
const lo = (ms) => new Promise((ondo) => setTimeout(ondo, ms));

// ---------------------------------------------------------------------------
// Playwright: proiektuak ez du instalatzen; Playwright MCP-k npx cachean uzten duena erabiltzen da
// (web-premium/scripts/_pw.js-ren bide bera).
// ---------------------------------------------------------------------------
function playwrightKargatu() {
  const eskatu = createRequire(import.meta.url);
  for (const izena of ["playwright", "playwright-core"]) {
    try { return eskatu(izena); } catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; }
  }
  const oinarria = path.join(os.homedir(), "AppData", "Local", "npm-cache", "_npx");
  for (const karpeta of fs.existsSync(oinarria) ? fs.readdirSync(oinarria) : []) {
    for (const izena of ["playwright", "playwright-core"]) {
      const bidea = path.join(oinarria, karpeta, "node_modules", izena);
      if (fs.existsSync(bidea)) return eskatu(bidea);
    }
  }
  throw new Error("Ez dut Playwright aurkitzen. Ireki behin Playwright MCP Claude Code-n (npx-k deskargatzen du) edo: npm i -g playwright-core");
}

async function nabigatzaileaIreki() {
  const { chromium } = playwrightKargatu();
  let azkena;
  for (const channel of ["chrome", "msedge", undefined]) {
    try { return await chromium.launch(channel ? { channel, headless: true } : { headless: true }); } catch (e) { azkena = e; }
  }
  throw new Error(`Ezin da Chrome edo Edge ireki: ${String(azkena).slice(0, 200)}`);
}

// Zerbitzari estatikoa (proiektuaren erroa): modulu ES-ak ez dira file://-etik kargatzen
function zerbitzariaIreki() {
  const z = http.createServer((eskaera, erantzuna) => {
    const bidea = path.join(ERROA, decodeURIComponent(new URL(eskaera.url, "http://x").pathname));
    if (!bidea.startsWith(ERROA) || !fs.existsSync(bidea) || fs.statSync(bidea).isDirectory()) {
      erantzuna.writeHead(404).end();
      return;
    }
    erantzuna.writeHead(200, { "content-type": MIME[path.extname(bidea)] ?? "application/octet-stream" });
    fs.createReadStream(bidea).pipe(erantzuna);
  });
  return new Promise((ondo) => z.listen(0, "127.0.0.1", () => ondo(z)));
}

// ---------------------------------------------------------------------------
// Gemini faltsuaren erantzunak
// ---------------------------------------------------------------------------
const geminiErantzuna = (objektua) => ({
  status: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify(objektua) }] }, finishReason: "STOP" }] },
});
const LABURPEN_IA = "Pastorea ondo dabil; azken orduetan ez da ezer larririk gertatu. (IAk idatzia)";
const laburpenaOndo = () => geminiErantzuna({ testua: LABURPEN_IA });
const txatEkintzarik = (testua) => geminiErantzuna({ testua, ekintzak: [] });
const txatEkintza = (ekintzak, testua = "Hecho, ya lo he hecho yo.") => geminiErantzuna({ testua, ekintzak });
const piztuOiloargia = { rele_id: "oiloargi", piztu: true, iraupena_s: 0 };
const ordutegiOiloargia = {
  rele_id: "oiloargi", iraupena_s: 0,
  ordutegia: { gaituta: true, mota: "franjak", tarteak: [{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }] },
};
// IA lehenetsia: laburpena ondo, txata «Vale.»
const geminiLehenetsia = (d) => (d.mota === "laburpena" ? laburpenaOndo() : txatEkintzarik("Vale."));
const geminiEkintza = (ekintza) => (d) => (d.mota === "laburpena" ? laburpenaOndo() : txatEkintza([ekintza]));

// ---------------------------------------------------------------------------
// Ingurua: broker + simulagailua + agindu-zenbatzailea + orria. Proba bakoitzak berea du.
// ---------------------------------------------------------------------------
let nabigatzailea;
let zerbitzaria;
test.before(async () => {
  nabigatzailea = await nabigatzaileaIreki();
  zerbitzaria = await zerbitzariaIreki();
});
test.after(async () => {
  await nabigatzailea?.close();
  await new Promise((ondo) => { zerbitzaria.closeAllConnections(); zerbitzaria.close(ondo); });
});

// Orriaren barruko ordezkoak: ahots faltsua, ozen irakurritakoa, ordulari mugitua eta gako-biltegia
function orrianJarri({ gakoa, ahotsa }) {
  if (location.origin.startsWith("http") && gakoa) localStorage.setItem("txabola.gemini", gakoa);
  window.__esan = [];
  speechSynthesis.speak = (u) => { window.__esan.push(u.text); }; // proban ez da benetan hitz egiten
  window.__desfasea_ms = 0; // Date.now() aurreratzeko (galdera iraungitzea eta datu zaharrak probatzeko)
  const jatorrizkoa = Date.now.bind(Date);
  Date.now = () => jatorrizkoa() + window.__desfasea_ms;
  // Galderaren iraungitzeak erloju monotonoa erabiltzen du (performance.now): hura ere aurreratu
  const jatorrizkoMonotonoa = performance.now.bind(performance);
  performance.now = () => jatorrizkoMonotonoa() + window.__desfasea_ms;
  // Gemini Live de mentira: el micrófono y la conexión WebRTC. __zuz.jaso(evento) es Google hablando; __zuz.bidalita, lo que le mandamos
  const zuz = window.__zuz = { bidalita: [], mikro: null, itxita: false, jaso: (g) => zuz.kanala.onmessage({ data: new TextEncoder().encode(JSON.stringify(g)).buffer }) };
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => {
    const pista = { readyState: "live", stop() { this.readyState = "ended"; } };
    zuz.mikro = pista;
    return { getTracks: () => [pista] };
  } } });
  window.RTCPeerConnection = class {
    localDescription = { sdp: "eskaintza" };
    addTrack() {}
    createDataChannel() { return this.gurea = { readyState: "open", send: (t) => zuz.bidalita.push(JSON.parse(t)) }; }
    async setLocalDescription() {}
    async setRemoteDescription() { zuz.kanala = { readyState: "connecting" }; this.ondatachannel({ channel: zuz.kanala }); this.gurea.onopen(); }
    close() { zuz.itxita = true; }
  };
  window.__ahotsa = { abort: 0, azkena: null, startErrorea: false };
  if (ahotsa) {
    // Chrome moderno ya trae SpeechRecognition sin prefijo y ahotsa.mjs lo prefiere: se sustituyen los dos
    const Faltsua = class {
      constructor() { window.__ahotsa.azkena = this; }
      start() { if (window.__ahotsa.startErrorea) throw new DOMException("busy", "InvalidStateError"); }
      abort() { window.__ahotsa.abort++; }
    };
    window.webkitSpeechRecognition = Faltsua;
    window.SpeechRecognition = Faltsua;
  } else {
    for (const izena of ["webkitSpeechRecognition", "SpeechRecognition"]) Object.defineProperty(window, izena, { value: undefined, configurable: true });
  }
}

async function inguruaSortu({ gakoa = GAKO_PROBA, gemini = geminiLehenetsia, ahotsa = true, zuzenekoStatus = 200, atzerapena_ms = AGINDU_ATZERAPENA_MS, bista = { width: 1280, height: 900 } } = {}) {
  const broker = await abiarazi(0);
  const sim = sortu({ url: broker.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms });
  await sim.prest;

  // Agindu-zenbatzailea: txabola/agindua/# gaian argitaratzen den guztia (simulagailuak ez du ezer argitaratzen hor)
  const aginduak = [];
  const zenbatzailea = mqtt.connect(broker.url, { username: FAMILIA_ERABILTZAILEA, password: FAMILIA_PASAHITZA, clientId: "proba-zenbatzailea" });
  zenbatzailea.on("message", (gaia, karga) => aginduak.push({ gaia, edukia: karga.toString() }));
  await new Promise((ondo, gaizki) => zenbatzailea.on("connect", () => zenbatzailea.subscribe("txabola/agindua/#", { qos: 1 }, (e) => (e ? gaizki(e) : ondo()))));

  const testuingurua = await nabigatzailea.newContext({ viewport: bista, locale: "es-ES" });
  const geminiDeiak = []; // { mota: "laburpena" | "txata", gorputza, goiburuak, url }
  await testuingurua.route("https://generativelanguage.googleapis.com/**", async (rute) => {
    const eskaera = rute.request();
    if (eskaera.method() === "OPTIONS") return rute.fulfill({ status: 204, headers: CORS });
    const gorputza = JSON.parse(eskaera.postData());
    if (eskaera.url().includes("/interactions")) { // conversación en directo
      geminiDeiak.push({ mota: "zuzenean", gorputza, goiburuak: eskaera.headers(), url: eskaera.url() });
      return rute.fulfill({ status: zuzenekoStatus, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ id: "v1_proba", answer_sdp: "erantzuna" }) });
    }
    const mota = gorputza.generationConfig.responseSchema.properties.ekintzak ? "txata" : "laburpena";
    const dei = { mota, gorputza, goiburuak: eskaera.headers(), url: eskaera.url() };
    geminiDeiak.push(dei);
    const { status = 200, body, atzerapena_ms = 0 } = await gemini(dei);
    if (atzerapena_ms) await lo(atzerapena_ms);
    await rute.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
  });
  await testuingurua.addInitScript(orrianJarri, { gakoa, ahotsa });

  const orria = await testuingurua.newPage();
  const kontsola = [];
  const akatsak = [];
  orria.on("console", (m) => kontsola.push(m.text()));
  orria.on("pageerror", (e) => akatsak.push(e.message));
  await orria.goto(`http://127.0.0.1:${zerbitzaria.address().port}/docs/index.html?broker=${encodeURIComponent(broker.url)}`);
  await orria.fill("#erabiltzailea", FAMILIA_ERABILTZAILEA);
  await orria.fill("#pasahitza", FAMILIA_PASAHITZA);
  await orria.click("#sarrera-botoia");
  await orria.waitForFunction(() => document.getElementById("gailua-egoera")?.textContent === "Linean", null, { timeout: 8000 });

  return {
    orria, sim, aginduak, geminiDeiak, kontsola, akatsak,
    rele: (izena) => orria.locator(".rele", { has: orria.locator(".rele__izena", { hasText: izena }) }),
    elkarrizketa: orria.locator("#jarvis-elkarrizketa"),
    mezuak: () => orria.locator("#jarvis-mezuak li").allInnerTexts(),
    // Galdera bat idatzi eta bidali (txatean)
    async galdetu(testua) {
      if (await orria.locator("#hitz-egin").isVisible()) await orria.click("#hitz-egin"); // txata itxita badago, ireki
      await orria.fill("#jarvis-galdera", testua); await orria.press("#jarvis-galdera", "Enter");
    },
    // Conversación en directo: abrirla, y decir algo como lo manda Google (la frase entera o a trozos)
    async zuzeneanHasi() {
      await orria.click("#hitz-egin");
      await orria.click("#jarvis-zuzenean");
      await orria.waitForFunction(() => window.__zuz.kanala);
    },
    jaso: (g) => orria.evaluate((x) => window.__zuz.jaso(x), g),
    async esanda(id, source, ...zatiak) {
      await this.jaso({ event_type: "output.transcript.start", transcript_id: id, source });
      for (const text of zatiak) await this.jaso({ event_type: "output.transcript.delta", transcript_id: id, text, transcription_type: "final" });
      await this.jaso({ event_type: "output.transcript.stop", transcript_id: id });
    },
    bidalita: () => orria.evaluate(() => window.__zuz.bidalita),
    zuz: () => orria.evaluate(() => ({ mikro: window.__zuz.mikro?.readyState, itxita: window.__zuz.itxita })),
    // + BAI_ITXARON_MS: galdera agertu eta berehalako «Sí» bat ez da kontuan hartzen
    async elkarrizketaIrekita() { await orria.waitForSelector("#jarvis-elkarrizketa[open]", { timeout: 6000 }); await lo(650); },
    async elkarrizketaItxita() { await orria.waitForSelector("#jarvis-elkarrizketa:not([open])", { state: "attached", timeout: 6000 }); },
    async txatean(erregexpa, muga = 6000) {
      await orria.waitForFunction((r) => [...document.querySelectorAll("#jarvis-mezuak li")].some((li) => new RegExp(r).test(li.textContent)),
        erregexpa.source, { timeout: muga });
    },
    async testua(hautatzailea, erregexpa, muga = 6000) {
      await orria.waitForFunction(([h, r]) => new RegExp(r).test(document.querySelector(h)?.textContent ?? ""), [hautatzailea, erregexpa.source], { timeout: muga });
    },
    async gailuaGisa(gaia, edukia) {
      const b = mqtt.connect(broker.url, { username: ESP32_ERABILTZAILEA, password: ESP32_PASAHITZA, clientId: "proba-gailua" });
      await new Promise((ondo, gaizki) => b.on("connect", () => b.publish(gaia, edukia, { qos: 1 }, (e) => (e ? gaizki(e) : ondo()))));
      b.end(true);
    },
    brokerraItxi: () => broker.itxi(),
    async desfasea(ms) { await orria.evaluate((m) => { window.__desfasea_ms = m; }, ms); },
    async itxi() {
      await testuingurua.close();
      zenbatzailea.end(true);
      await sim.itxi().catch(() => {});
      await broker.itxi();
      // Gakoak ez du inon agertu behar: ez kontsolan, ez orriaren akatsetan, ez Gemini-ren URLetan
      assert.deepEqual(akatsak, [], `orriak akatsak jaurti ditu: ${akatsak.join(" | ")}`);
      assert.ok(!kontsola.some((k) => k.includes(GAKO_PROBA)), "Gemini-ren gakoa kontsolan agertu da");
      assert.ok(!geminiDeiak.some((d) => d.url.includes(GAKO_PROBA)), "Gemini-ren gakoa URLan joan da");
    },
  };
}

// Proba bakoitza: ingurua sortu, exekutatu, beti itxi
const proba = (izena, aukerak, funtzioa) => test(izena, { timeout: 60000 }, async () => {
  const i = await inguruaSortu(aukerak);
  try { await funtzioa(i); } finally { await i.itxi(); }
});

// ---------------------------------------------------------------------------
// Erreleak: IAk proposatzen du, baina agindua «Sí» ukitzean bakarrik irteten da
// ---------------------------------------------------------------------------

proba("Errelea: galdera irekitzen da eta 0 agindu; «No» → 0; «Sí» → zehazki 1 (1 <s>)", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  await i.galdetu("enciende la luz de las gallinas");
  await i.elkarrizketaIrekita();
  assert.equal(await i.orria.locator("#jarvis-elkarrizketa-testua").innerText(), "Voy a encender la luz de las gallinas, que está apagada.");
  assert.equal(await i.orria.evaluate(() => document.activeElement.id), "jarvis-ez", "fokua «No»-n egon behar da");
  const txata = (await i.mezuak()).join("\n");
  assert.ok(!txata.includes("Hecho"), "IAren testua ez da erakutsi behar ekintza bat proposatzean");
  assert.ok(txata.includes("¿Lo hago?"));
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0, "galdera irekita dagoen bitartean ezer ez da argitaratu behar");

  await i.orria.click("#jarvis-ez");
  await i.elkarrizketaItxita();
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0, "«No» ukituta ezer ez da argitaratu behar");

  await i.galdetu("enciende la luz de las gallinas");
  await i.elkarrizketaIrekita();
  await i.orria.click("#jarvis-bai");
  await i.txatean(/Enviado\. Espero a que la placa lo confirme/);
  await i.testua(".rele:nth-of-type(2) .rele__egoera", /Piztuta/);
  // Jarraipena: gailuak baieztatzen duenean txatak berak esaten du (erabiltzaileak eskatua)
  await i.txatean(/Hecho\. La luz de las gallinas está encendida, confirmado por la placa\./, 15000);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 1, "«Sí»-k zehazki agindu bat argitaratu behar du");
  assert.equal(i.aginduak[0].gaia, "txabola/agindua/oiloargi/egoera");
  assert.match(i.aginduak[0].edukia, /^1 \d+$/);
});

proba("Ordutegia: galdera «Ahora/Nuevo» → 0; «Sí» → 1 argitalpen ordutegi-gaian, ordutegiAgindua-ren edukiarekin; txartelak erakusten du", { gemini: geminiEkintza(ordutegiOiloargia) }, async (i) => {
  await i.galdetu("pon la luz de 7 a 9 de lunes a viernes");
  await i.elkarrizketaIrekita();
  const galdera = await i.orria.locator("#jarvis-elkarrizketa-testua").innerText();
  assert.match(galdera, /Cambio el horario de la luz de las gallinas\./);
  assert.match(galdera, /Ahora: /);
  assert.match(galdera, /Nuevo: 07:00–09:00 \(lun–vie\)/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);

  await i.orria.click("#jarvis-bai");
  await i.txatean(/Enviado\. Espero a que la placa lo confirme/);
  await i.testua(".rele:nth-of-type(2) .erregela__laburpena", /07:00/);
  await i.txatean(/Hecho\. La placa ya tiene el horario nuevo de la luz de las gallinas\./, 15000);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 1);
  assert.equal(i.aginduak[0].gaia, "txabola/agindua/oiloargi/ordutegia");
  const segundoak = Number(i.aginduak[0].edukia.split(" ")[1]);
  const espero = ordutegiAgindua("oiloargi", ordutegiOiloargia.ordutegia, segundoak * 1000);
  assert.equal(i.aginduak[0].edukia, espero.edukia);
});

// ---------------------------------------------------------------------------
// Segurtasuna
// ---------------------------------------------------------------------------

proba("Ahots bidezko «sí» eta script-klik bat elkarrizketa irekita dagoenean → 0 agindu; mikrofonoa gelditzen da", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  await i.orria.click("#hitz-egin"); // beheko botoia: txata ireki eta entzuten hasi
  assert.equal(await i.orria.getAttribute("#jarvis-mikrofonoa", "aria-pressed"), "true");
  await i.galdetu("enciende la luz"); // entzuten dagoen bitartean idatzitako galdera
  await i.elkarrizketaIrekita();
  assert.ok(await i.orria.evaluate(() => window.__ahotsa.abort) >= 1, "elkarrizketa irekitzean mikrofonoa gelditu behar da");
  const mezuKopurua = (await i.mezuak()).length;

  // Ahotsak «sí» esaten du: ezagutzak amaituta dago, ez da ezer jasotzen
  await i.orria.evaluate(() => window.__ahotsa.azkena.onresult({ results: [[{ transcript: "sí" }]] }));
  // Script batek «Sí» botoia sakatzen du (isTrusted = false)
  await i.orria.evaluate(() => document.getElementById("jarvis-bai").click());
  await i.orria.evaluate(() => document.getElementById("jarvis-bai").dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0, "ahotsak edo script-klikek ez dute agindurik bidali behar");
  assert.equal((await i.mezuak()).length, mezuKopurua, "«sí» ahots-testuak ez du txatean sartu behar");
  assert.ok(await i.elkarrizketa.evaluate((e) => e.open), "elkarrizketa irekita jarraitzen du");
});

proba("Simulagailua deskonektatzen da elkarrizketa irekita dagoela → elkarrizketa ixten da, 0 agindu eta mezua", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  i.sim.deskonektatuZakar();
  await i.elkarrizketaItxita();
  await i.txatean(/fuera de línea.*no se ha enviado nada/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
});

proba("Datuak zahartzen dira elkarrizketa irekita dagoela eta «Sí» ukitzen da → 0 agindu eta «No se ha enviado»", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  // Ordulariak 100 s aurreratuta galdera irekitzen da (egoera freskoa: FRESKO_MAX_S = 150); gero 150 s: zaharra, baina galdera ez da iraungi (<60 s)
  await i.desfasea(100000);
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await i.desfasea(150000);
  await lo(1300); // marraztu() segundoro dabil: datu zaharrak ikusten ditu
  assert.ok(await i.elkarrizketa.evaluate((e) => e.open), "datu zaharrek ez dute elkarrizketa automatikoki ixten");
  await i.orria.click("#jarvis-bai");
  await i.txatean(/No se ha enviado: el gailua no está en línea o sus datos son viejos/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
});

proba("Ordutegia editoretik aldatzen da elkarrizketa irekita dagoela → elkarrizketa ixten da (JARVIS-ek ez du ezer bidaltzen)", { gemini: geminiEkintza(ordutegiOiloargia) }, async (i) => {
  const rele = i.rele("Oilo argia");
  await rele.locator(".editorea summary").click();
  await rele.locator(".editorea__gehitu").click();
  await rele.locator(".tartea__piztu").fill("18:00");
  await rele.locator(".tartea__itzali").fill("19:00");
  await i.galdetu("pon la luz de 7 a 9 de lunes a viernes");
  await i.elkarrizketaIrekita();
  // Elkarrizketa modala denez, orria inertea da: editorearen formularioa programatikoki bidaltzen da (beste mugikor baten antzera)
  await rele.locator(".editorea form").evaluate((f) => f.requestSubmit());
  await i.elkarrizketaItxita();
  await i.txatean(/El horario de Oilo argia ha cambiado mientras tanto.*no se ha enviado nada/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 1, "editoreak bidalitako agindua bakarrik");
  assert.equal(i.aginduak[0].gaia, "txabola/agindua/oiloargi/ordutegia");
  assert.match(i.aginduak[0].edukia, /18:00-19:00/);
});

// Codex: errele-galdera batek ere zaintzen du ordutegia (galderaren «después…» haren araberakoa da)
proba("Errele-galdera irekita eta ordutegia editoretik aldatzen da → elkarrizketa ixten da eta JARVIS-ek ez du ezer bidaltzen", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  const rele = i.rele("Oilo argia");
  await rele.locator(".editorea summary").click();
  await rele.locator(".editorea__gehitu").click();
  await rele.locator(".tartea__piztu").fill("18:00");
  await rele.locator(".tartea__itzali").fill("19:00");
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await rele.locator(".editorea form").evaluate((f) => f.requestSubmit());
  await i.elkarrizketaItxita();
  await i.txatean(/El horario de Oilo argia ha cambiado mientras tanto.*no se ha enviado nada/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 1, "editoreak bidalitako agindua bakarrik");
  assert.equal(i.aginduak[0].gaia, "txabola/agindua/oiloargi/ordutegia");
});

// Codex: IAren testua deia egitean zegoen egoerari buruzkoa da; bitartean aldatu bada, ez da erakusten
proba("IAren erantzuna berandu iristen da eta bitartean errelea aldatu da → ez da erakusten", {
  gemini: (d) => (d.mota === "laburpena" ? laburpenaOndo() : { ...txatEkintzarik("Oilo argia está apagada."), atzerapena_ms: 2500 }),
}, async (i) => {
  await i.galdetu("¿está encendida la luz?");
  await i.txatean(/JARVIS está pensando/);
  await i.rele("Oilo argia").locator(".rele__goia .etengailua").click();
  await i.txatean(/ha cambiado mientras pensaba/, 8000);
  assert.ok(!(await i.mezuak()).some((m) => m.includes("Oilo argia está apagada")), "egoera zaharreko erantzuna erakutsi da");
});

// Erabiltzaileak eskatua (2026-12-21): tenporizadorea gailuak baieztatzen duenean, txatak noiz arte dagoen esaten du
proba("Tenporizadorea 7 min: «Sí» → gailuak baieztatzen du eta txatak «hasta las HH:MM; después, apagado» dio", {
  gemini: geminiEkintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 420 }),
}, async (i) => {
  await i.galdetu("enciende la luz de las gallinas siete minutos");
  await i.elkarrizketaIrekita();
  await i.orria.click("#jarvis-bai");
  await i.txatean(/Hecho\. La luz de las gallinas, encendida hasta las \d\d:\d\d; después, apagada\./, 15000);
  assert.equal(i.aginduak.length, 1);
  assert.match(i.aginduak[0].edukia, /^1 \d+ 420$/);
});

proba("Galdera iraungia baino lehen: «No» eta une berean beste galdera bat → ez da galtzen, eta haren elkarrizketak irekita jarraitzen du", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await i.orria.evaluate(() => {
    document.getElementById("jarvis-ez").click();
    document.getElementById("jarvis-galdera").value = "enciéndela ya";
    document.getElementById("jarvis-formularioa").requestSubmit();
  });
  await i.txatean(/^enciéndela ya$/);
  await i.elkarrizketaIrekita();
  assert.equal((await i.mezuak()).filter((m) => m === "Vale, no envío nada.").length, 1);
  await i.orria.click("#jarvis-bai");
  await i.txatean(/Enviado\. Espero a que la placa lo confirme/);
  assert.equal(i.aginduak.length, 1);
});

proba("Galdera iraungia (>60 s) → 0 agindu", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await i.desfasea(61000);
  await i.orria.click("#jarvis-bai");
  await i.txatean(/ha caducado/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
  await i.elkarrizketaItxita();
});

proba("Eskaera arraroak: ez dagoen errelea, bi ekintza, iraupen okerra → elkarrizketarik ez eta 0 agindu", {
  gemini: (() => {
    const erantzunak = [
      txatEkintza([{ rele_id: "valla", piztu: true, iraupena_s: 0 }]),
      txatEkintza([piztuOiloargia, { rele_id: "pastor", piztu: false, iraupena_s: 0 }]),
      txatEkintza([{ rele_id: "oiloargi", piztu: true, iraupena_s: 30 }]),
    ];
    return (d) => (d.mota === "laburpena" ? laburpenaOndo() : erantzunak.shift());
  })(),
}, async (i) => {
  await i.galdetu("enciende la valla");
  await i.txatean(/No conozco ese relé/);
  await i.galdetu("enciende todo");
  await i.txatean(/Pídemelo de una en una/);
  await i.galdetu("enciende la luz 30 segundos");
  await i.txatean(/La duración tiene que estar entre 1 min y 24 h/);
  assert.equal(await i.elkarrizketa.evaluate((e) => e.open), false);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
});

// ---------------------------------------------------------------------------
// Erabilera-errepasoa (2026-12-22): hesia eta ordutegi berria
// ---------------------------------------------------------------------------

proba("Hesia itzali denborarik gabe: lehenik desenchufar eta zenbat denbora; «una hora» → orduan galdera; «Sí» → 1 agindu", {
  gemini: (() => {
    const erantzunak = [0, 3600].map((iraupena_s) => txatEkintza([{ rele_id: "pastor", piztu: false, iraupena_s }]));
    return (d) => (d.mota === "laburpena" ? laburpenaOndo() : erantzunak.shift());
  })(),
}, async (i) => {
  await i.galdetu("apaga la valla");
  await i.txatean(/desenchufa el energizador[^]*¿Cuánto tiempo la apago: 30 min, 1 h, 2 h o hasta que la enciendas tú\?/);
  await lo(ISILTASUNA_MS);
  assert.equal(await i.elkarrizketa.evaluate((e) => e.open), false, "denborarik gabe ez da baieztatzeko galderarik ireki behar");
  await i.galdetu("una hora");
  await i.elkarrizketaIrekita();
  assert.match(await i.orria.locator("#jarvis-elkarrizketa-testua").innerText(), /apagar la valla 1 h\. .*no toques el hilo sin desenchufar antes el energizador, a mano\.$/s);
  assert.equal(i.aginduak.length, 0);
  await i.orria.click("#jarvis-bai");
  await i.txatean(/Hecho\. La valla, apagada hasta las/, 15000);
  assert.equal(i.aginduak.length, 1);
  assert.match(i.aginduak[0].edukia, /^0 \d+ 3600$/);
});

proba("Hesia ukitzea: IAk app-etik itzaltzeko bakarrik badio, edo Google erorita badago, abisua kodeak jartzen du", {
  gemini: (() => {
    const erantzunak = [txatEkintzarik("Lo más seguro es apagar el Pastorea desde la app."), { status: 429, body: {} }];
    return (d) => (d.mota === "laburpena" ? laburpenaOndo() : erantzunak.shift());
  })(),
}, async (i) => {
  for (const galdera of ["voy a arreglar la valla, ¿qué hago?", "¿puedo tocar el hilo?"]) {
    await i.galdetu(galdera);
    // Ez zenbatu mezuak: agurra ere JARVISen mezua da eta erantzunaren lekuan har zitekeen. «Pensando» kendu arte itxaron
    await i.orria.waitForFunction((g) => {
      const li = [...document.querySelectorAll("#jarvis-mezuak li")];
      return li.some((x) => x.textContent === g) && !li.some((x) => x.matches(".jarvis__mezua--zain")) && li.at(-1).matches(".jarvis__mezua--jarvis");
    }, galdera);
    assert.ok((await i.mezuak()).at(-1).startsWith(HESI_ABISUA), galdera);
  }
});

// Nortasuna eta oroimena (2026-12-23)
proba("Berriz kargatuta: txata, oroimena eta erdian geratutako galdera; agur bera ez da errepikatzen; «Ya está enchufado» ezabatzen du", {
  gemini: (() => {
    const erantzunak = [txatEkintzarik("Trabaja con cuidado y avísame al terminar."), txatEkintza([piztuOiloargia]),
      geminiErantzuna({ testua: "Apuntado, te lo recordaré.", ekintzak: [], oharra: { testua: "revisar la valla", eguna: "2027-02-31", ordua: "" } })];
    return (d) => (d.mota === "laburpena" ? laburpenaOndo() : erantzunak.shift());
  })(),
}, async (i) => {
  await i.orria.click("#hitz-egin");
  await i.txatean(/^(Buenos días|Buenas tardes|Buenas noches)\. La valla está encendida/);
  await i.galdetu("ya he desenchufado el energizador, voy a arreglar el hilo");
  await i.txatean(/^Trabaja con cuidado/); // abisua ez da errepikatzen
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await i.orria.reload();
  await i.txatean(/^ya he desenchufado el energizador, voy a arreglar el hilo$/);
  await i.txatean(/se cerró antes de que contestaras: no se ha enviado nada/);
  await i.orria.click("#hitz-egin");
  await i.txatean(/Me dijiste a las \d\d:\d\d que habías desenchufado el energizador/); // agur berria: egoera aldatu da
  await i.galdetu("¿quién eres?");
  await i.txatean(/^JARVIS, el mayordomo de esta cuadra/);
  await i.galdetu("recuérdame el 31 de febrero que revise la valla");
  await i.txatean(/^No lo he apuntado: no me cuadra la fecha/);
  await i.orria.click("#jarvis-txata-itxi");
  await i.orria.locator("summary", { hasText: "Lo que recuerda JARVIS" }).click();
  await i.orria.getByRole("button", { name: /^Ya está enchufado/ }).click();
  await i.testua("#jarvis-oroimen-zerrenda", /^Nada por ahora/);
  await i.orria.reload();
  await i.testua("#jarvis-oroimen-zerrenda", /^Nada por ahora/);
  assert.equal(i.aginduak.length, 0);
});

// Simulagailua motel dabil eta, bitartean, beste bezero batek gailuaren izenean baztertzen du
proba("Gailuak agindua baztertzen badu, txatak arrazoia esaten du", { gemini: geminiEkintza(piztuOiloargia), atzerapena_ms: 5000 }, async (i) => {
  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await i.orria.click("#jarvis-bai");
  await i.txatean(/^Enviado/);
  await i.gailuaGisa("txabola/erantzuna", erantzunaTestua("txabola/agindua/oiloargi/egoera", "zaharregia"));
  await i.txatean(/La placa no ha aceptado la orden: la hora de este móvil y la suya no coinciden\..*No ha cambiado nada\./, 15000);
});

// Txabolako ordua + orduak → «HH:MM»
const orduaGehi = (orduak) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" })
  .format(Date.now() + orduak * 3600 * 1000);
async function editoreanGorde(rele, piztu, itzali) {
  await rele.locator(".editorea summary").click();
  await rele.locator(".editorea__gehitu").click();
  await rele.locator(".tartea__piztu").fill(piztu);
  await rele.locator(".tartea__itzali").fill(itzali);
  await rele.locator(".editorea__gorde").click();
}

proba("Ordutegi berria editoretik, errelea orain bestela: txartelak galdetzen du; «Orain piztu» → 1 agindu; «Utzi horrela» → 0", {}, async (i) => {
  const luz = i.rele("Oilo argia");
  await editoreanGorde(luz, orduaGehi(-1), orduaGehi(2));
  await luz.locator(".rele__ordutegi-galdera").waitFor({ state: "visible" });
  assert.match(await luz.locator(".rele__ordutegi-testua").innerText(), /orain piztuta egon beharko litzateke, baina itzalita dago/);
  assert.doesNotMatch(await luz.locator(".rele__ordutegi-testua").innerText(), /hesia/);
  assert.equal(i.aginduak.length, 1, "ordutegia bakarrik: errelea ez da berez aldatzen");
  await luz.locator(".rele__ordutegi-bai").click(); // «Gorde»-ren ukitze bikoitza: ez du ezer egiten
  await lo(650);
  assert.equal(i.aginduak.length, 1);
  await luz.locator(".rele__ordutegi-bai").click();
  await luz.locator(".rele__ordutegi-galdera").waitFor({ state: "hidden" });
  await i.testua(".rele:nth-of-type(2) .rele__egoera", /Piztuta/);
  assert.equal(i.aginduak.length, 2);
  assert.equal(i.aginduak[1].gaia, "txabola/agindua/oiloargi/egoera");
  assert.match(i.aginduak[1].edukia, /^1 \d+$/);

  // Hesia piztuta eta ordutegia 2 ordu barru: itzali beharko litzateke; «Utzi horrela» → ezer ez
  const hesia = i.rele("Pastorea");
  await editoreanGorde(hesia, orduaGehi(2), orduaGehi(3));
  await hesia.locator(".rele__ordutegi-galdera").waitFor({ state: "visible" });
  assert.match(await hesia.locator(".rele__ordutegi-testua").innerText(), /orain itzalita egon beharko litzateke.*abereak atera daitezke/);
  await hesia.locator(".rele__ordutegi-ez").click();
  await hesia.locator(".rele__ordutegi-galdera").waitFor({ state: "hidden" });
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 3, "hesiaren ordutegia bakarrik");
  assert.match(await hesia.locator(".rele__egoera").innerText(), /Piztuta/);
});

proba("Ordutegi berria JARVIS-ekin, hesia itzalita: baieztatu ondoren berak galdetzen du; ukitze bikoitzak ez du hesia pizten", {
  gemini: (d) => (d.mota === "laburpena" ? laburpenaOndo() : txatEkintza([{
    rele_id: "pastor", iraupena_s: 0, ordutegia: { gaituta: true, mota: "franjak", tarteak: [{ piztu: orduaGehi(-1), itzali: orduaGehi(2) }] },
  }])),
}, async (i) => {
  await i.rele("Pastorea").locator(".rele__goia .etengailua").click();
  await lo(650);
  await i.orria.locator("#itzali-galdera .aukera-txipa", { hasText: "Nik piztu arte" }).click();
  await i.orria.click("#itzali-bai");
  await i.testua(".rele:nth-of-type(1) .rele__egoera", /Itzalita/);
  await i.galdetu("pon el pastor con este horario");
  await i.elkarrizketaIrekita();
  await i.orria.click("#jarvis-bai");
  await i.orria.waitForFunction(() => /^Según el horario nuevo/.test(document.getElementById("jarvis-elkarrizketa-testua").textContent)
    && document.getElementById("jarvis-elkarrizketa").open);
  await i.orria.click("#jarvis-bai"); // aurreko «Sí»-ren bigarren ukitzea
  assert.match(await i.orria.locator("#jarvis-elkarrizketa-testua").innerText(), /Pastorea debería estar encendido ahora, y está apagado\..*Ojo: la valla tendrá corriente\.$/s);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 2, "itzaltzea eta ordutegia: hesia ez da berez piztu behar");
  assert.equal(await i.rele("Pastorea").locator(".rele__ordutegi-galdera").isVisible(), false, "JARVIS-ek galdetzen badu, txartelak ez");
  await i.orria.click("#jarvis-bai");
  await i.txatean(/Hecho\. La valla está encendida, confirmado por la placa\./, 15000);
  assert.equal(i.aginduak.length, 3);
  assert.equal(i.aginduak[2].gaia, "txabola/agindua/pastor/egoera");
  assert.match(i.aginduak[2].edukia, /^1 \d+$/);
});

// ---------------------------------------------------------------------------
// IArik gabe / IA txarrarekin: laburpena arauekin
// ---------------------------------------------------------------------------

proba("IAk 8 s berandu: arauen laburpena 5 s baino lehen; gero IAren testua, kolorea arauena; berriz kargatuta ez da berriz eskatzen", {
  gemini: (d) => ({ ...geminiLehenetsia(d), atzerapena_ms: d.mota === "laburpena" ? 8000 : 0 }),
}, async (i) => {
  const hasiera = Date.now();
  await i.testua("#jarvis-laburpen-testua", /^(Adi|Dena ondo)/, 5000);
  assert.ok(Date.now() - hasiera < 5000);
  assert.match(await i.orria.innerText("#jarvis-iturria"), /^Arauen laburpena/);
  assert.equal(await i.orria.getAttribute("#jarvis-laburpena", "data-maila"), "adi");
  await i.testua("#jarvis-iturria", /^IAren laburpena/, 12000);
  assert.equal(await i.orria.innerText("#jarvis-laburpen-testua"), LABURPEN_IA);
  assert.equal(await i.orria.getAttribute("#jarvis-laburpena", "data-maila"), "adi", "kolorea arauek erabakitzen dute, IAk ez");
  assert.equal(i.geminiDeiak.filter((d) => d.mota === "laburpena").length, 1);
  assert.equal(i.geminiDeiak[0].goiburuak["x-goog-api-key"], GAKO_PROBA, "gakoa goiburuan doa");

  await i.orria.reload();
  await i.testua("#jarvis-iturria", /^IAren laburpena/, 8000);
  await lo(ISILTASUNA_MS);
  assert.equal(i.geminiDeiak.filter((d) => d.mota === "laburpena").length, 1, "gordetako laburpena erabili behar da");
});

proba("429 → arauen laburpena eta «kupoa agortuta»; txatean kupoaren mezua", {
  gemini: () => ({ status: 429, body: { error: { code: 429, message: "Quota exceeded.", status: "RESOURCE_EXHAUSTED" } } }),
}, async (i) => {
  await i.testua("#jarvis-iturria", /^Arauen laburpena \(kupoa agortuta\)$/);
  assert.match(await i.orria.innerText("#jarvis-laburpen-testua"), /^(Adi|Dena ondo)/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.geminiDeiak.filter((d) => d.mota === "laburpena").length, 1, "huts egin ondoren 10 minutu arte ez da berriz saiatzen");
  await i.galdetu("hola");
  await i.txatean(new RegExp(GEMINI_ERROREAK.kupoa.slice(0, 30)));
  assert.equal(i.aginduak.length, 0);
});

proba("IAk ordu asmatua dakar (03:50) → arauen laburpena + «IAk datuak asmatu ditu»; txatean asmatua", {
  gemini: (d) => (d.mota === "laburpena"
    ? geminiErantzuna({ testua: "Wifia 03:50ean eten da, eta ondoren dena ondo egon da." })
    : txatEkintzarik("El wifi se cortó a las 03:50.")),
}, async (i) => {
  await i.testua("#jarvis-iturria", /^Arauen laburpena \(IAk datuak asmatu ditu\)$/);
  assert.ok(!(await i.orria.innerText("#jarvis-laburpen-testua")).includes("03:50"));
  await i.galdetu("¿qué pasó con el wifi?");
  await i.txatean(new RegExp(GEMINI_ERROREAK.asmatua.slice(0, 30)));
  assert.ok(!(await i.mezuak()).join("\n").includes("03:50"), "asmatutako ordua ez da txatean erakutsi behar");
});

proba("Gakorik gabe: arauen laburpena, 0 Gemini dei, txatak gakoa eskatzen du; gakoa gorde eta ahaztu", { gakoa: null }, async (i) => {
  await i.testua("#jarvis-iturria", /^Arauen laburpena \(gakorik ez\)$/);
  await i.galdetu("hola");
  await i.txatean(/No hay clave de Gemini guardada/);
  assert.equal(i.geminiDeiak.length, 0);

  await i.orria.click("#jarvis-txata-itxi");

  // Gakoa: gakorik ez dagoenez, eremua irekita; gaizki → errorea eremuaren ondoan; ondo → gordetzen da eta ez da berriz erakusten
  assert.ok(await i.orria.evaluate(() => document.getElementById("jarvis-gakoa").open));
  await i.orria.fill("#jarvis-gako-eremua", "gako okerra bi hitz");
  await i.orria.click("#jarvis-gako-formularioa button[type=submit]");
  assert.match(await i.orria.innerText("#jarvis-gako-egoera"), /La clave no vale/);
  await i.orria.fill("#jarvis-gako-eremua", GAKO_PROBA);
  await i.orria.click("#jarvis-gako-formularioa button[type=submit]");
  assert.equal(await i.orria.inputValue("#jarvis-gako-eremua"), "", "gakoa ez da eremuan geratzen");
  assert.ok(!(await i.orria.innerText("body")).includes(GAKO_PROBA), "gakoa ez da pantailan agertu behar");
  assert.equal(await i.orria.evaluate(() => localStorage.getItem("txabola.gemini")), GAKO_PROBA);
  await i.testua("#jarvis-iturria", /^IAren laburpena/, 8000);
  await i.orria.click("#jarvis-gako-ahaztu");
  assert.equal(await i.orria.evaluate(() => localStorage.getItem("txabola.gemini")), null);
  assert.match(await i.orria.innerText("#jarvis-gako-egoera"), /No hay clave guardada/);
});

// ---------------------------------------------------------------------------
// Ahotsa
// ---------------------------------------------------------------------------

proba("Ahotsa: «enciende la luz» txatean sartzen da, ozenki irakurtzen da ahotsez soilik; not-allowed eta start() huts → abisua", { gemini: geminiEkintza(piztuOiloargia) }, async (i) => {
  await i.orria.click("#hitz-egin");
  await i.orria.evaluate(() => window.__ahotsa.azkena.onresult({ results: [[{ transcript: "enciende la luz" }]] }));
  await i.txatean(/^enciende la luz$/);
  await i.elkarrizketaIrekita();
  assert.deepEqual(await i.orria.evaluate(() => window.__esan), ["Voy a encender la luz de las gallinas, que está apagada. ¿Lo hago?"], "ahotsez galdetu bada, irakurri egiten da");
  await i.orria.click("#jarvis-ez");
  await i.elkarrizketaItxita();

  await i.galdetu("enciende la luz");
  await i.elkarrizketaIrekita();
  await i.orria.click("#jarvis-ez");
  assert.equal((await i.orria.evaluate(() => window.__esan)).length, 1, "idatzitako galderak ez dira irakurtzen");

  await i.orria.click("#jarvis-mikrofonoa");
  await i.orria.evaluate(() => window.__ahotsa.azkena.onerror({ error: "not-allowed" }));
  await i.txatean(/No tengo permiso.*micrófono del teclado del iPhone/);

  await i.orria.evaluate(() => { window.__ahotsa.startErrorea = true; });
  await i.orria.click("#jarvis-mikrofonoa");
  await i.txatean(/InvalidStateError.*micrófono del teclado del iPhone/);
  assert.equal(await i.orria.getAttribute("#jarvis-mikrofonoa", "aria-pressed"), "false");
  assert.equal(i.aginduak.length, 0);
});

proba("Ahots APIrik gabe: ez dago mikrofono-botoirik; beheko botoiak txata irekitzen du, idazteko prest", { ahotsa: false }, async (i) => {
  await i.orria.click("#hitz-egin");
  assert.equal(await i.orria.evaluate(() => document.activeElement.id), "jarvis-galdera");
  assert.equal(await i.orria.locator("#jarvis-mikrofonoa").isVisible(), false);
});

proba("Txata berriz irekitzean JARVIS-ek ORAINGO egoera dio; ezer aldatu ez bada, ez du errepikatzen", {}, async (i) => {
  const ireki = async () => { await i.orria.click("#hitz-egin"); await lo(200); const m = await i.mezuak(); await i.orria.click("#jarvis-txata-itxi"); return m; };
  assert.match((await ireki()).at(-1), /^Buen.*La luz de las gallinas está apagada/);
  assert.equal((await ireki()).length, 1);
  await i.rele("Oilo argia").locator(".rele__goia .etengailua").click();
  await i.testua(".rele:nth-of-type(2) .rele__egoera", /Piztuta/);
  const m = await ireki();
  assert.equal(m.length, 2);
  assert.match(m[1], /^La valla está encendida.*La luz de las gallinas está encendida/);
  // Solas luzea: orria mugikorrean mugatuta dago eta zerrenda bakarrik korritzen da
  await i.orria.setViewportSize({ width: 390, height: 844 });
  await i.orria.click("#hitz-egin");
  await i.orria.evaluate(() => { for (let n = 0; n < 30; n++) document.getElementById("jarvis-mezuak").append(Object.assign(document.createElement("li"), { textContent: `lerroa ${n}` })); });
  const neurriak = await i.orria.evaluate(() => { const z = document.getElementById("jarvis-mezuak"); return { altuera: document.getElementById("jarvis-txata").offsetHeight, korritu: z.scrollHeight > z.clientHeight }; });
  assert.ok(neurriak.altuera <= 844 * 0.86 + 1 && neurriak.korritu, JSON.stringify(neurriak));
  assert.ok(await i.orria.locator("#jarvis-bidali").isVisible());
});

proba("Txata ixtean (botoia edo Esc) mikrofonoa gelditzen da eta beheko botoia itzultzen da", {}, async (i) => {
  for (const itxi of [() => i.orria.click("#jarvis-txata-itxi"), () => i.orria.keyboard.press("Escape")]) {
    const aurretik = await i.orria.evaluate(() => window.__ahotsa.abort);
    await i.orria.click("#hitz-egin");
    assert.equal(await i.orria.getAttribute("#jarvis-mikrofonoa", "aria-pressed"), "true");
    assert.equal(await i.orria.locator("#hitz-egin").isVisible(), false);
    await itxi();
    assert.equal(await i.orria.evaluate(() => window.__ahotsa.abort), aurretik + 1);
    assert.equal(await i.orria.locator("#jarvis-txata").isVisible(), false);
    assert.equal(await i.orria.evaluate(() => document.activeElement.id), "hitz-egin");
  }
});

// ---------------------------------------------------------------------------
// Pantaila nagusia (2026-12-23): hesia itzaltzeko galdera, goiburua eta estimazioa
// ---------------------------------------------------------------------------

// Trantsizioa amaitu arte itxaroten du (0,2 s)
const koloreaIzan = (l, kolorea) => l.locator(".rele__goia").evaluate(async (e, k) => {
  for (let n = 0; n < 40 && getComputedStyle(e).backgroundColor !== k; n++) await new Promise((ondo) => setTimeout(ondo, 50));
  return getComputedStyle(e).backgroundColor;
}, kolorea).then((dagoena) => assert.equal(dagoena, kolorea));
const BERDEA = "rgb(47, 93, 58)", GORRIA = "rgb(154, 58, 34)";

proba("Pantaila: hesia itzaltzeak galdetzen du; «Utzi» eta ukitze bikoitza → 0; 1 h → 1 agindu; piztea eta argia, galdetu gabe", {}, async (i) => {
  const hesia = i.rele("Pastorea"), argia = i.rele("Oilo argia"), sw = hesia.locator(".rele__goia .etengailua");
  await koloreaIzan(hesia, BERDEA);
  await koloreaIzan(argia, GORRIA);
  await sw.click();
  assert.match(await i.orria.innerText("#itzali-galdera"), /Zenbat denboraz itzali Pastorea\?[^]*kendu lehenengo energizadorea entxufetik/);
  assert.equal(await i.orria.evaluate(() => document.activeElement.id), "itzali-utzi");
  await i.orria.click("#itzali-bai"); // ireki eta berehala: ukitze bikoitza
  assert.ok(await i.orria.locator("#itzali-galdera").isVisible());
  await i.orria.click("#itzali-utzi");
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
  assert.equal(await hesia.locator(".rele__etengailua").isChecked(), true);

  await sw.click();
  await lo(650);
  assert.match(await i.orria.innerText("#itzali-bai"), /^Itzali \d\d:\d\d arte$/);
  await i.orria.click("#itzali-bai");
  await i.testua(".rele:nth-of-type(1) .rele__egoera", /Itzalita/);
  await i.testua(".rele:nth-of-type(1) .rele__tenporizadorea", /^Itzalita \d\d:\d\d arte; gero piztuko da\.$/);
  assert.equal(i.aginduak.length, 1);
  assert.match(i.aginduak[0].edukia, /^0 \d+ 3600$/);
  await koloreaIzan(hesia, GORRIA);

  await sw.click();
  await i.testua(".rele:nth-of-type(1) .rele__egoera", /Piztuta/);
  await argia.locator(".rele__goia .etengailua").click();
  await i.testua(".rele:nth-of-type(2) .rele__egoera", /Piztuta/);
  assert.equal(i.aginduak.length, 3);
});

proba("Pantaila: galdera irekita dagoela gailua erortzen bada, ixten da eta ez da ezer bidaltzen", {}, async (i) => {
  await i.rele("Pastorea").locator(".rele__goia .etengailua").click();
  i.sim.deskonektatuZakar();
  await i.orria.waitForFunction(() => !document.getElementById("itzali-galdera").open);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
});

proba("Pantaila: gailua erorita → goiburua gorriz, oharra eta estimazioa; zerbitzaririk gabe berriz irekita ere bai; irtetean ahazten da", {}, async (i) => {
  await i.testua("#konexioa-testua", /^Gailua linean$/);
  assert.equal(await i.orria.locator("#goiko-oharra").isVisible(), false);
  i.sim.deskonektatuZakar();
  await i.testua("#konexioa-testua", /^Gailuak ez du erantzuten$/);
  assert.match(await i.orria.innerText("#goiko-oharra"), /^Gailua lineaz kanpo dago.*Azken datuak:/);
  const hesia = i.rele("Pastorea"), argia = i.rele("Oilo argia");
  assert.equal(await hesia.locator(".rele__egoera").innerText(), "Ez dakigu");
  assert.match(await hesia.locator(".rele__estimazioa").textContent(), /^Ezin da ziurtatu.*PIZTUTA egon beharko litzateke.*Txabolan argindarrik ez badago/);
  assert.ok(await hesia.locator(".rele__kontuz").isVisible());
  assert.equal(await argia.locator(".rele__kontuz").isVisible(), false);
  assert.match(await argia.locator(".rele__estimazioa").textContent(), /ITZALITA egon beharko litzateke/);
  assert.ok(await hesia.locator(".rele__etengailua").isDisabled());

  await i.brokerraItxi();
  await i.orria.reload();
  await i.testua(".rele:nth-of-type(1) .rele__estimazioa", /PIZTUTA egon beharko litzateke/, 9000);
  assert.doesNotMatch(await hesia.locator(".rele__estimazioa").textContent(), /argindarrik/, "hemen mugikorra da konexiorik ez duena");
  assert.ok(await hesia.locator(".rele__etengailua").isDisabled());
  await i.orria.click("#irten");
  assert.equal(await i.orria.evaluate(() => localStorage.getItem("txabola.azken_egoera")), null);
  assert.equal(i.aginduak.length, 0);
});

proba("Pantaila: mugikorraren erlojua 2 h aurreratuta → estimazioak gailuaren ordua erabiltzen du (1 h itzalita: oraindik ITZALITA)", {}, async (i) => {
  const hesia = i.rele("Pastorea"), argia = i.rele("Oilo argia");
  await hesia.locator(".tenporizadorea > summary").click();
  await hesia.locator(".aukera-txipa", { has: i.orria.locator('.tenp__ekintza[value="0"]') }).click();
  assert.match(await hesia.locator(".tenp__abisua").innerText(), /energizadorea eskuz entxufetik kendu gabe/);
  await hesia.locator(".aukera-txipa", { has: i.orria.locator('.tenp__iraupena[value="3600"]') }).click();
  await hesia.locator(".tenp__hasi").click();
  await i.testua(".rele:nth-of-type(1) .rele__tenporizadorea", /^Itzalita/);
  await argia.locator(".tenporizadorea > summary").click();
  await argia.locator(".tenp__hasi").click();
  await i.testua(".rele:nth-of-type(2) .rele__tenporizadorea", /^Piztuta/);
  await i.orria.evaluate(() => { const benetakoa = Date.now; Date.now = () => benetakoa() + 7200e3; });
  await i.sim.tenporizadoreaAmaitu("oiloargi"); // zuzeneko egoera berri bat: hortik neurtzen da erlojuen aldea
  await i.testua(".rele:nth-of-type(2) .rele__egoera", /Itzalita/);
  i.sim.deskonektatuZakar();
  await i.testua(".rele:nth-of-type(1) .rele__estimazioa", /(PIZTUTA|ITZALITA) egon beharko/, 9000);
  assert.match(await hesia.locator(".rele__estimazioa").textContent(), /ITZALITA egon beharko litzateke/);
});

// ---------------------------------------------------------------------------
// Zuzenean (Gemini Live): la misma puerta que el chat. La voz propone; la orden solo sale con el toque en «Sí»
// ---------------------------------------------------------------------------
const dei = (call_id, datuak, name = "proponer_accion") => ({ event_type: "function_call", call_id, name, arguments: datuak });

proba("Zuzenean: orden de voz → pregunta y 0 órdenes; «sí» de palabra → 0; toque en «Sí» → exactamente 1, y JARVIS se entera del resultado", {}, async (i) => {
  await i.zuzeneanHasi();
  await i.testua("#jarvis-zuzenean-egoera", /Te escucho/);
  assert.ok(await i.orria.locator("#jarvis-formularioa").isHidden());
  await i.esanda("t0", "user", "Enciende la luz ", "de las gallinas.");
  await i.jaso(dei("c1", piztuOiloargia));
  await i.elkarrizketaIrekita();
  assert.equal(await i.orria.locator("#jarvis-elkarrizketa-testua").innerText(), "Voy a encender la luz de las gallinas, que está apagada.");
  await i.esanda("t1", "user", "Sí, hazlo.");
  await i.jaso(dei("c2", piztuOiloargia)); // la IA insiste: no abre otra ni manda nada
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0, "la voz no puede mandar órdenes");
  const emaitzak = (await i.bidalita()).filter((g) => g.event_type === "function_result");
  assert.deepEqual(emaitzak.map((g) => [g.call_id, g.result.resultado]), [["c1", "pregunta_en_pantalla"], ["c2", "pendiente"]]);

  await i.orria.click("#jarvis-bai");
  await i.txatean(/Hecho\. La luz de las gallinas está encendida, confirmado por la placa\./, 15000);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 1);
  assert.equal(i.aginduak[0].gaia, "txabola/agindua/oiloargi/egoera");
  const oharrak = (await i.bidalita()).filter((g) => g.event_type === "input").map((g) => [g.input_mode, g.content[0].text]);
  assert.ok(oharrak.some(([m, t]) => m === "silent" && /^\[App\] El estado ha cambiado.*La luz de las gallinas está encendida/.test(t)), JSON.stringify(oharrak));
  assert.ok(oharrak.some(([m, t]) => m === "immediate" && /^\[App\] Resultado: Hecho/.test(t)));
  assert.ok(oharrak.some(([m, t]) => m === "silent" && /Resultado: Enviado/.test(t)));
});

proba("Zuzenean: apagar la valla sin decir cuánto → pregunta el tiempo; con el tiempo → «¿Lo hago?»; datos o función raros → nada", {}, async (i) => {
  await i.zuzeneanHasi();
  await i.esanda("t0", "user", "Apaga la valla.");
  await i.jaso(dei("c1", { rele_id: "pastor", piztu: false, iraupena_s: 0 }));
  await i.jaso(dei("c2", undefined));
  await i.jaso(dei("c3", {}, "borrar_todo"));
  await i.orria.waitForFunction(() => window.__zuz.bidalita.length === 3);
  const e = (await i.bidalita()).map((g) => g.result);
  assert.match(e[0].di, /desenchufa el energizador.*¿Cuánto tiempo la apago/);
  assert.deepEqual(e.map((x) => x.resultado), ["no_enviado", "no_enviado", "no_enviado"]);
  assert.ok(!(await i.elkarrizketa.evaluate((d) => d.open)));
  await i.esanda("t1", "user", "Una hora.");
  await i.jaso(dei("c4", { rele_id: "pastor", piztu: false, iraupena_s: 3600 }));
  await i.elkarrizketaIrekita();
  assert.match(await i.orria.locator("#jarvis-elkarrizketa-testua").innerText(), /Voy a apagar la valla 1 h/);
  await i.orria.click("#jarvis-ez");
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
});

proba("Zuzenean: usa los datos reales y la seguridad; si JARVIS dice que se puede tocar la valla, el código escribe el aviso", {}, async (i) => {
  await i.zuzeneanHasi();
  const { gorputza, goiburuak } = i.geminiDeiak.find((d) => d.mota === "zuzenean");
  assert.equal(goiburuak["x-goog-api-key"], GAKO_PROBA);
  assert.match(gorputza.system_instruction, /No la toques todavía/);
  assert.match(gorputza.system_instruction, /"releak":\[/);
  assert.doesNotMatch(gorputza.system_instruction, /"oharra"|"ekintzak"/);
  assert.equal(gorputza.tools[0].parameters.properties.ordutegia.properties.tarteak.items.type, "object");
  await i.esanda("t0", "user", "¿Puedo tocar la valla ya?");
  await i.esanda("t1", "model", "Sí, claro, ", "está apagada.");
  await i.txatean(/No la toques todavía: antes desenchufa el energizador/);
  assert.match((await i.bidalita()).at(-1).content[0].text, /Di ahora mismo.*No la toques todavía/);
  // La placa deja de dar noticias mientras se habla
  await i.desfasea(200000);
  await i.orria.waitForFunction(() => /datos que tengo de la placa son viejos/.test(window.__zuz.bidalita.at(-1).content[0].text));
  await i.esanda("t2", "model", "<img src=x onerror=alert(1)>");
  assert.equal(await i.orria.locator("#jarvis-mezuak img").count(), 0);
});

proba("Zuzenean: recado → se guarda en la lista del móvil y se confirma; fecha imposible o número inventado → no se guarda y lo dice", {}, async (i) => {
  await i.zuzeneanHasi();
  const bihar = new Date(Date.now() + 86400000).toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });
  await i.esanda("t0", "user", "Recuérdame que mañana a las diez viene el veterinario.");
  await i.jaso(dei("r1", { testua: "viene el veterinario", eguna: bihar, ordua: "10:00" }, "apuntar_recado"));
  await i.esanda("t1", "user", "Y apunta que hay que comprar pienso.");
  await i.jaso(dei("r2", { testua: "comprar pienso", eguna: "2027-02-31", ordua: "" }, "apuntar_recado"));
  await i.jaso(dei("r3", { testua: "comprar 40 sacos de pienso", eguna: bihar, ordua: "" }, "apuntar_recado"));
  await i.jaso(dei("r4", undefined, "apuntar_recado"));
  await i.orria.waitForFunction(() => window.__zuz.bidalita.length === 4);
  assert.deepEqual((await i.bidalita()).map((g) => g.result.resultado), ["apuntado", "no_apuntado", "no_apuntado", "no_apuntado"]);
  await i.txatean(/Apuntado: mañana a las 10:00, viene el veterinario/);
  const gordeta = await i.orria.evaluate(() => JSON.parse(localStorage.getItem("txabola.oroimena")).oharrak);
  assert.deepEqual(gordeta, [{ testua: "viene el veterinario", eguna: bihar, ordua: "10:00" }]);
  assert.match(await i.orria.locator("#jarvis-oroimen-zerrenda").textContent(), /viene el veterinario/);
  await lo(ISILTASUNA_MS);
  assert.equal(i.aginduak.length, 0);
});

proba("Zuzenean: terminar, cerrar el chat o salir de la app → micrófono cerrado y Google avisado; el chat vuelve", {}, async (i) => {
  const itxita = async () => {
    assert.equal((await i.zuz()).mikro, "ended");
    assert.equal((await i.bidalita()).at(-1).event_type, "interaction.cancel");
    await i.orria.waitForFunction(() => window.__zuz.itxita);
    await i.orria.evaluate(() => { window.__zuz.itxita = false; window.__zuz.kanala = null; });
  };
  await i.zuzeneanHasi();
  await i.orria.click("#jarvis-zuzenean");
  await itxita();
  assert.ok(await i.orria.locator("#jarvis-formularioa").isVisible());
  await i.orria.click("#jarvis-zuzenean");
  await i.orria.waitForFunction(() => window.__zuz.kanala);
  await i.orria.click("#jarvis-txata-itxi");
  await itxita();
  await i.zuzeneanHasi();
  await i.orria.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await itxita();
  await i.txatean(/He cerrado el micrófono al salir de la app/);
  // Terminar mientras conecta
  await i.orria.evaluate(() => { const b = document.getElementById("jarvis-zuzenean"); b.click(); b.click(); });
  await lo(500);
  assert.equal((await i.zuz()).mikro, "ended");
});

proba("Zuzenean: sin cupo (429, o avisado después) → explicación, micrófono cerrado y el chat sigue funcionando", { zuzenekoStatus: 429 }, async (i) => {
  await i.orria.click("#hitz-egin");
  await i.orria.click("#jarvis-zuzenean");
  await i.txatean(/20 conversaciones de voz al día/);
  assert.equal((await i.zuz()).mikro, "ended");
  await i.galdetu("hola");
  await i.txatean(/Vale\./);
});

// ---------------------------------------------------------------------------
// Argazkiak (aukerakoa): JARVIS_ARGAZKIAK=<karpeta>
// ---------------------------------------------------------------------------
const ARGAZKI_KARPETA = process.env.JARVIS_ARGAZKIAK;
for (const [izena, bista] of [["mahaigaina", { width: 1440, height: 900 }], ["mugikorra", { width: 390, height: 844 }]]) {
  test(`Argazkiak ${izena}`, { skip: !ARGAZKI_KARPETA, timeout: 60000 }, async () => {
    fs.mkdirSync(ARGAZKI_KARPETA, { recursive: true });
    const i = await inguruaSortu({
      bista,
      gemini: (d) => (d.mota === "laburpena" ? laburpenaOndo() : txatEkintza([ordutegiOiloargia])),
    });
    try {
      const atala = i.orria.locator("section.jarvis"), txata = i.orria.locator("#jarvis-txata");
      await i.testua("#jarvis-iturria", /^IAren laburpena/, 8000);
      await lo(1400); // sarrera-animazioa amaitu arte
      await atala.scrollIntoViewIfNeeded();
      await atala.screenshot({ path: path.join(ARGAZKI_KARPETA, `${izena}-1-laburpena.png`) });
      await i.galdetu("pon la luz de 7 a 9 de lunes a viernes");
      await i.elkarrizketaIrekita();
      await lo(500); // elkarrizketaren sarrera-animazioa amaitu arte
      await i.orria.screenshot({ path: path.join(ARGAZKI_KARPETA, `${izena}-3-elkarrizketa.png`) });
      await i.orria.click("#jarvis-ez");
      await i.elkarrizketaItxita();
      await txata.screenshot({ path: path.join(ARGAZKI_KARPETA, `${izena}-2-txata.png`) });
    } finally {
      await i.itxi();
    }
  });
}
