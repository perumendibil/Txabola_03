// Repaso de uso: hace en un navegador, a tamaño de iPhone, lo que haría la familia un día normal, y apunta lo que SE VE en cada paso.
// No aprueba ni suspende: hay que leer uso.txt y mirar las capturas. Broker, placa y Gemini son simulados.
// Uso:  ERABILERA_KARPETA=<carpeta de salida> node --test probak/erabilera.mjs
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
import { GEMINI_ERROREAK } from "../docs/jarvis.mjs";
import { abiarazi, ESP32_ERABILTZAILEA, ESP32_PASAHITZA, FAMILIA_ERABILTZAILEA, FAMILIA_PASAHITZA } from "./broker_lokala.mjs";
import { sortu } from "./esp32_simulatua.mjs";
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

async function inguruaSortu({ gakoa = GAKO_PROBA, gemini = geminiLehenetsia, ahotsa = true, bista = { width: 1280, height: 900 } } = {}) {
  const broker = await abiarazi(0);
  const sim = sortu({ url: broker.url, erabiltzailea: ESP32_ERABILTZAILEA, pasahitza: ESP32_PASAHITZA, atzerapena_ms: AGINDU_ATZERAPENA_MS });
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

  return { testuingurua, broker,
    orria, sim, aginduak, geminiDeiak, kontsola, akatsak,
    rele: (izena) => orria.locator(".rele", { has: orria.locator(".rele__izena", { hasText: izena }) }),
    elkarrizketa: orria.locator("#jarvis-elkarrizketa"),
    mezuak: () => orria.locator("#jarvis-mezuak li").allInnerTexts(),
    // Galdera bat idatzi eta bidali (txatean)
    async galdetu(testua) {
      if (await orria.locator("#hitz-egin").isVisible()) await orria.click("#hitz-egin"); // txata itxita badago, ireki
      await orria.fill("#jarvis-galdera", testua); await orria.press("#jarvis-galdera", "Enter");
    },
    async elkarrizketaIrekita() { await orria.waitForSelector("#jarvis-elkarrizketa[open]", { timeout: 6000 }); await lo(650); },
    async elkarrizketaItxita() { await orria.waitForSelector("#jarvis-elkarrizketa:not([open])", { state: "attached", timeout: 6000 }); },
    async txatean(erregexpa, muga = 6000) {
      await orria.waitForFunction((r) => [...document.querySelectorAll("#jarvis-mezuak li")].some((li) => new RegExp(r).test(li.textContent)),
        erregexpa.source, { timeout: muga });
    },
    async testua(hautatzailea, erregexpa, muga = 6000) {
      await orria.waitForFunction(([h, r]) => new RegExp(r).test(document.querySelector(h)?.textContent ?? ""), [hautatzailea, erregexpa.source], { timeout: muga });
    },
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

// ===== Repaso de uso: cada escenario cuenta lo que VE la persona =====
const IPHONE = { width: 390, height: 844 };
const AR = process.env.ERABILERA_KARPETA ?? path.join(os.tmpdir(), "txabola-erabilera");
fs.mkdirSync(AR, { recursive: true });
const E = [];
const esc = (izena, f, auk = {}) => E.push([izena, f, auk]);
const T = (i, n) => { const r = i.rele(n); return {
  r, sw: r.locator(".rele__goia .etengailua"), inp: r.locator(".rele__etengailua"),
  // Interruptorea ukitu; hesia itzaltzeko galdera agertzen bada, «Nik piztu arte»
  async ukitu() { await r.locator(".rele__goia .etengailua").click(); if (await i.orria.locator("#itzali-galdera").isVisible()) { await lo(650); await i.orria.locator("#itzali-galdera .aukera-txipa").last().click(); await i.orria.click("#itzali-bai"); } },
  async ikusi() { const g = async (k) => (await r.locator(k).innerText()).trim(); return `[${n}] ${await g(".rele__egoera")} | ${await g(".rele__mezua")} | ${await g(".rele__tenporizadorea")} | ${await g(".erregela__laburpena")} | ${await r.locator(".rele__estimazioa").isVisible() ? "ESTIMACIÓN: " + await g(".rele__estimazioa") : ""}`; },
  async ed() { const g = async (k) => (await r.locator(k).allInnerTexts()).map((x) => x.trim()).filter(Boolean).join(" / "); return `editor=${await r.locator(".editorea").evaluate((d) => d.open)} errores: ${await g(".editorea__errorea")} ${await g(".tartea__errorea")} · estado: ${await g(".editorea__egoera")} · foco: ${await i.orria.evaluate(() => document.activeElement?.className || document.activeElement?.tagName)}`; },
  modua: (v) => r.locator(".aukera-txipa", { has: i.orria.locator(`.modua[value=${v}]`) }).click(),
  zabaldu: (k) => r.locator(`${k} > summary`).click(),
}; };
const itx = 700;

esc("1 entrar", async (i, l) => {
  const p = i.orria; l("tras entrar: " + (await p.locator("#konexioa").innerText()) + " | " + await T(i, "Pastorea").ikusi());
  await p.screenshot({ path: path.join(AR, "1-panel.png"), fullPage: true });
  await p.reload(); await p.waitForFunction(() => document.getElementById("gailua-egoera")?.textContent === "Linean"); l("al volver a abrir: entra solo");
  await p.click("#irten"); l("salir: pantalla de entrada=" + await p.locator("#sarrera").isVisible());
  await p.click("#sarrera-botoia"); l("vacío: " + (await p.locator("#sarrera .errorea").allInnerTexts()).join(" / "));
  await p.fill("#erabiltzailea", FAMILIA_ERABILTZAILEA); await p.fill("#pasahitza", "mala"); await p.click("#sarrera-botoia"); await lo(1500);
  l("contraseña mala: " + (await p.locator("#sarrera").innerText()).replace(/\n+/g, " / "));
  await p.fill("#pasahitza", FAMILIA_PASAHITZA); await p.click("#sarrera-botoia"); await lo(1500); l("buena: panel=" + await p.locator("#aplikazioa").isVisible());
});
esc("2 interruptores", async (i, l) => {
  for (const n of ["Oilo argia", "Pastorea"]) { const t = T(i, n); l("inicio " + await t.ikusi());
    await t.ukitu(); await lo(50); l("justo al tocar " + await t.ikusi()); await lo(itx); l("después " + await t.ikusi());
    await t.ukitu(); await lo(itx); l("otra vez " + await t.ikusi()); }
  l("órdenes enviadas: " + i.aginduak.length); l("registro: " + (await i.orria.locator("#gertaerak").innerText()).replace(/\n+/g, " / ").slice(0, 300));
});
esc("3 temporizador luz", async (i, l) => {
  const t = T(i, "Oilo argia"); const b = t.r.locator(".tenp__hasi"); const ir = (v) => t.r.locator(".aukera-txipa", { has: i.orria.locator(`.tenp__iraupena[value="${v}"]`) }).click();
  await t.zabaldu(".tenporizadorea"); l("botón: " + await b.innerText()); await b.click(); await lo(itx); l("30 min " + await t.ikusi());
  await t.zabaldu(".tenporizadorea"); await ir("3600"); await b.click(); await lo(itx); l("cambio a 1 h " + await t.ikusi());
  await t.zabaldu(".tenporizadorea"); await ir("beste"); await b.click(); l("otro, vacío: " + await t.r.locator(".tenp__errorea").innerText());
  await t.r.locator(".tenp__beste").fill("45"); l("45: " + await b.innerText()); await ir("1800"); await ir("beste"); l("ida y vuelta: " + await b.innerText()); await b.click(); await lo(itx); l("45 min " + await t.ikusi());
  await i.orria.screenshot({ path: path.join(AR, "3-temporizador.png"), fullPage: true });
  await i.sim.tenporizadoreaAmaitu("oiloargi"); await lo(itx); l("al acabar " + await t.ikusi());
  await t.zabaldu(".tenporizadorea"); await b.click(); await lo(itx); await t.sw.click(); await lo(itx); l("cancelar con el interruptor " + await t.ikusi());
});
esc("4 temporizador valla", async (i, l) => {
  const t = T(i, "Pastorea"); l("inicio " + await t.ikusi()); await t.zabaldu(".tenporizadorea"); await t.r.locator(".aukera-txipa", { has: i.orria.locator('.tenp__ekintza[value="0"]') }).click();
  l("aviso: " + await t.r.locator(".tenp__abisua").innerText() + " · botón: " + await t.r.locator(".tenp__hasi").innerText());
  await i.orria.screenshot({ path: path.join(AR, "4-valla.png"), fullPage: true });
  await t.r.locator(".tenp__hasi").click(); await lo(itx); l("en marcha " + await t.ikusi()); await i.sim.tenporizadoreaAmaitu("pastor"); await lo(itx); l("al acabar " + await t.ikusi());
});
esc("5 horario: cambiar de tipo a medias", async (i, l) => {
  const t = T(i, "Oilo argia"); const gorde = async () => { await t.r.locator(".editorea__gorde").click(); await lo(itx + 200); };
  const ireki = async () => { if (!await t.r.locator(".editorea").evaluate((d) => d.open)) await t.zabaldu(".editorea"); await lo(80); };
  l("inicio " + await t.ikusi()); await ireki(); await t.modua("franjak"); await t.r.locator(".editorea__gehitu").click(); l("tramo vacío añadido, paso a horas de luz"); await t.modua("argia");
  await i.orria.screenshot({ path: path.join(AR, "5-horas-luz.png"), fullPage: true });
  l("horas propuestas: " + await t.r.locator(".argia__orduak").inputValue()); await gorde(); l("guardar → " + await t.ed() + " " + await t.ikusi());
  await ireki(); await t.r.locator(".argia__orduak").fill(""); await gorde(); l("horas vacías, guardar → " + await t.ed());
  await t.modua("franjak"); l("con horas vacías, paso a franjas: " + await t.ed()); await t.r.locator(".editorea__gehitu").click(); const li = t.r.locator(".tartea").last(); await li.locator(".tartea__piztu").fill("07:00"); await gorde(); l("tramo a medias → " + await t.ed());
  await li.locator(".tartea__itzali").fill("09:00"); await gorde(); l("tramo completo → " + await t.ed() + " " + await t.ikusi());
  await ireki(); await t.modua("argia"); l("de franjas a horas: valor propuesto=" + await t.r.locator(".argia__orduak").inputValue()); await t.modua("franjak"); l("vuelta: " + await t.r.locator(".tartea__piztu").first().inputValue()); await t.r.locator(".editorea__utzi").click(); await lo(100); l("dejarlo → " + await t.ikusi());
});
esc("6 horario: franjas", async (i, l) => {
  const t = T(i, "Oilo argia"); const gorde = async () => { await t.r.locator(".editorea__gorde").click(); await lo(itx + 200); };
  const ireki = async () => { if (!await t.r.locator(".editorea").evaluate((d) => d.open)) await t.zabaldu(".editorea"); await lo(80); };
  const jarri = async (n, a, b) => { const li = t.r.locator(".tartea").nth(n); await li.locator(".tartea__piztu").fill(a); await li.locator(".tartea__itzali").fill(b); };
  await ireki(); await t.modua("franjak"); while (await t.r.locator(".tartea").count()) await t.r.locator(".tartea__kendu").first().click();
  await t.r.locator(".editorea__gehitu").click(); await jarri(0, "22:00", "06:00"); await gorde(); l("noche 22–06 → " + await t.ed() + " " + await t.ikusi());
  await ireki(); await t.r.locator(".editorea__gehitu").click(); await jarri(1, "05:00", "08:00"); await gorde(); l("se pisan → " + await t.ed());
  await jarri(1, "12:00", "12:00"); await gorde(); l("misma hora → " + await t.ed());
  await jarri(1, "12:00", "13:00"); for (let e = 0; e < 7; e++) await t.r.locator(".tartea").nth(1).locator(".eguna").nth(e).click(); await gorde(); l("sin ningún día → " + await t.ed());
  await t.r.locator(".tartea").nth(1).locator(".eguna").nth(5).click(); await gorde(); l("solo sábado → " + await t.ed() + " " + await t.ikusi());
  await ireki(); await t.r.locator(".editorea .aukera .etengailua").click(); l("desactivo: " + await t.r.locator(".aukera__testua").innerText()); await gorde(); l("guardado → " + await t.ikusi());
  await ireki(); while (await t.r.locator(".tartea").count()) await t.r.locator(".tartea__kendu").first().click(); await gorde(); l("quito todos → " + await t.ed() + " " + await t.ikusi());
});
esc("7 sin placa y sin red", async (i, l) => {
  const t = T(i, "Oilo argia"); await t.zabaldu(".editorea"); i.sim.deskonektatuZakar(); await lo(1200);
  l("placa caída: " + await i.orria.locator("#gailua-egoera").innerText() + " · " + await i.orria.locator("#goiko-oharra").innerText() + " · " + await t.ikusi() + " · interruptor bloqueado=" + await t.inp.isDisabled());
  await t.r.locator(".editorea__gorde").click(); await lo(300); l("guardar horario sin placa → " + await t.ed()); await i.orria.screenshot({ path: path.join(AR, "7-sin-placa.png"), fullPage: true });
  await i.broker.itxi(); await lo(1500); l("sin servidor: " + await i.orria.locator("#konexioa").innerText() + " · " + await t.ikusi());
});
esc("7b temporizador en marcha y placa caída; pregunta de la valla", async (i, l) => {
  const t = T(i, "Pastorea"); await t.sw.click(); await lo(700); l("pregunta: " + (await i.orria.innerText("#itzali-galdera")).replace(/\n+/g, " / "));
  await i.orria.screenshot({ path: path.join(AR, "7b-pregunta.png") }); await i.orria.click("#itzali-bai"); await lo(itx); l("apagada 1 h " + await t.ikusi());
  await i.orria.screenshot({ path: path.join(AR, "7b-apagada.png") }); i.sim.deskonektatuZakar(); await lo(1200); l("placa caída " + await t.ikusi());
  await i.orria.screenshot({ path: path.join(AR, "7b-caida.png") }); await i.desfasea(3700e3); await lo(1500); l("una hora después " + await t.ikusi());
  await i.orria.click("#hitz-egin"); await lo(500); await i.orria.screenshot({ path: path.join(AR, "7b-chat.png") });
});
esc("8 la placa no contesta", async (i, l) => {
  const t = T(i, "Oilo argia"); i.sim.atzerapenaEzarri(60000); await t.sw.click(); await lo(2000); l("a los 2 s " + await t.ikusi()); let s = 2; while ((await t.ikusi()).includes("zain") && s < 40) { await lo(1000); s++; } l(`a los ${s} s ` + await t.ikusi());
});
esc("9 JARVIS sin clave", async (i, l) => {
  l("resumen: " + await i.orria.locator("#jarvis-laburpen-testua").innerText() + " · " + await i.orria.locator("#jarvis-iturria").innerText()); await i.galdetu("hola, ¿quién eres?"); await lo(600); l("chat: " + (await i.mezuak()).join(" / "));
}, { gakoa: null });
esc("10 JARVIS: propone y se confirma", async (i, l) => {
  await i.galdetu("enciende la luz una hora"); await i.elkarrizketaIrekita(); l("pregunta: " + await i.orria.locator("#jarvis-elkarrizketa").innerText()); await i.orria.screenshot({ path: path.join(AR, "10-jarvis.png") });
  await i.orria.click("#jarvis-bai"); await lo(1500); l("después: " + (await i.mezuak()).join(" / ")); l(await T(i, "Oilo argia").ikusi());
}, { gemini: geminiEkintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 3600 }) });

const orduaGehi = (orduak) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" }).format(Date.now() + orduak * 3600 * 1000);
esc("11 horario nuevo que no coincide con el relé", async (i, l) => {
  for (const [n, a, b] of [["Oilo argia", -1, 2], ["Pastorea", 2, 3]]) {
    const t = T(i, n); const g = t.r.locator(".rele__ordutegi-galdera");
    await t.zabaldu(".editorea"); await t.r.locator(".editorea__gehitu").click();
    await t.r.locator(".tartea__piztu").fill(orduaGehi(a)); await t.r.locator(".tartea__itzali").fill(orduaGehi(b));
    await t.r.locator(".editorea__gorde").click(); await lo(itx + 200);
    l(await t.ikusi()); l("pregunta: " + (await g.innerText()).replace(/\n+/g, " / "));
    await t.r.screenshot({ path: path.join(AR, `11-${n === "Pastorea" ? "valla" : "luz"}.png`) });
  }
  const p = T(i, "Pastorea"); await p.r.locator(".rele__ordutegi-bai").click(); await lo(itx); l("tras tocar el botón de la valla: " + await p.ikusi() + " · pregunta visible=" + await p.r.locator(".rele__ordutegi-galdera").isVisible());
  // Otra persona cambia el relé mientras la pregunta está puesta: desaparece sola
  const o = T(i, "Oilo argia"); await o.sw.click(); await lo(itx); l("la luz, cambiada con su interruptor: pregunta visible=" + await o.r.locator(".rele__ordutegi-galdera").isVisible());
});
esc("12 JARVIS y la valla", async (i, l) => {
  for (const g of ["apaga la valla", "media hora"]) { await i.galdetu(g); await lo(900); }
  l("chat: " + (await i.mezuak()).join(" / ")); l("ventana: " + (await i.orria.locator("#jarvis-elkarrizketa").innerText()).replace(/\n+/g, " / "));
  await i.orria.screenshot({ path: path.join(AR, "12-ventana.png") }); await i.orria.click("#jarvis-ez"); await lo(300);
  await i.orria.locator("#jarvis-txata").screenshot({ path: path.join(AR, "12-chat.png") }); l("órdenes enviadas: " + i.aginduak.length);
}, { gemini: (() => { const e = [0, 1800].map((iraupena_s) => txatEkintza([{ rele_id: "pastor", piztu: false, iraupena_s }])); return (d) => (d.mota === "laburpena" ? laburpenaOndo() : e.shift()); })() });

test("uso", { concurrency: true, timeout: 58000 }, async (t) => {
  const irteera = await Promise.all(E.map(async ([izena, f, auk]) => {
    const ll = [`\n### ${izena}`]; let i;
    try { i = await inguruaSortu({ bista: IPHONE, ...auk }); await f(i, (s) => ll.push("- " + s)); } catch (e) { ll.push("!! " + String(e.message).slice(0, 400)); }
    try { await i?.itxi(); } catch (e) { ll.push("(al cerrar) " + String(e.message).slice(0, 200)); }
    return ll.join("\n");
  }));
  fs.writeFileSync(path.join(AR, "uso.txt"), irteera.join("\n"));
});
