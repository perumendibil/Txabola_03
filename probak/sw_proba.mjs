// Prueba MANUAL del service worker (docs/sw.js): instala sin la caché HTTP, el pie enseña la versión y, al publicar
// una versión nueva, la página abierta se recarga sola. Uso: node probak/sw_proba.mjs (necesita Chrome o Edge y Playwright)
// y, al publicar una versión nueva, la página abierta se recarga sola con ella.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ERROA = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
let swAldaketa = null; // sw.js-ren edukia ordezkatzeko (bertsio berria simulatzeko)
let eskaerak = [];
const z = http.createServer((q, s) => {
  let bidea = path.join(ERROA, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (fs.existsSync(bidea) && fs.statSync(bidea).isDirectory()) bidea = path.join(bidea, "index.html");
  if (!fs.existsSync(bidea)) return s.writeHead(404).end();
  eskaerak.push(`${q.url} [${q.headers["cache-control"] ?? "-"}]`);
  s.writeHead(200, { "content-type": MIME[path.extname(bidea)] ?? "application/octet-stream", "cache-control": "max-age=600" });
  if (bidea.endsWith("sw.js") && swAldaketa) return s.end(swAldaketa(fs.readFileSync(bidea, "utf8")));
  fs.createReadStream(bidea).pipe(s);
});
await new Promise((ok) => z.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${z.address().port}/docs/index.html?sw=1`;

const eskatu = createRequire(import.meta.url);
const oinarria = path.join(os.homedir(), "AppData", "Local", "npm-cache", "_npx");
let pw;
for (const k of fs.readdirSync(oinarria)) for (const iz of ["playwright", "playwright-core"]) {
  const b = path.join(oinarria, k, "node_modules", iz);
  if (!pw && fs.existsSync(b)) pw = eskatu(b);
}
let nab;
for (const channel of ["chrome", "msedge"]) { try { nab = await pw.chromium.launch({ channel, headless: true }); break; } catch {} }
const orria = await (await nab.newContext()).newPage();
const akatsak = [];
orria.on("pageerror", (e) => akatsak.push(e.message));
orria.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") akatsak.push(`console: ${m.text()}`); });

await orria.goto(url);
await orria.evaluate(() => navigator.serviceWorker.ready);
await orria.reload(); // orain kontrolatuta
await orria.waitForFunction(() => /Bertsioa: txabola-\d+/.test(document.getElementById("bertsioa")?.textContent ?? ""), null, { timeout: 8000 });
console.log("1) Pie:", await orria.locator("#bertsioa").textContent());
const gordeak = await orria.evaluate(async () => (await (await caches.open((await caches.keys()).find((k) => k.startsWith("txabola-")))).keys()).length);
console.log("   Archivos en la caché:", gordeak);
console.log("   Instalación pidió los archivos sin caché HTTP:", eskaerak.filter((e) => e.includes("no-cache")).length > 10 ? "sí" : "NO", `(${eskaerak.filter((e) => e.includes("no-cache")).length} peticiones con no-cache)`);

// 2) Bertsio berria argitaratu (sw.js aldatuta) eta orria «atzealdetik itzuli»: berak kargatu behar du bertsio berriarekin
swAldaketa = (testua) => testua.replace(/const BERTSIOA = "txabola-\d+"/, 'const BERTSIOA = "txabola-99"');
const kargak = [];
orria.on("load", () => kargak.push(Date.now()));
await orria.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
await orria.waitForFunction(() => /txabola-99/.test(document.getElementById("bertsioa")?.textContent ?? ""), null, { timeout: 15000 })
  .then(() => console.log("2) Tras «volver» a la app, se ha recargado sola con la versión nueva:", "sí"), () => console.log("2) NO se ha actualizado"));
console.log("   Recargas automáticas:", kargak.length);
console.log("Errores:", akatsak.length ? akatsak : "ninguno");
await nab.close(); z.close();
