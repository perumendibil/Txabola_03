// sw.js: aplikazioa internetik gabe ere irekitzeko (txabolan eta mendian estaldura txarra dago).
// Fitxategi guztiak bertsio bakoitzeko cache batean gordetzen dira, denak batera: horrela ez da inoiz bertsio
// zaharreko modulu bat berriarekin nahasten. KONTUZ: docs/-n zerbait aldatu eta argitaratzen den bakoitzean,
// BERTSIOA igo; bestela mugikorrek bertsio zaharra erabiltzen jarraituko dute (README).
const BERTSIOA = "txabola-5";   // JARVIS: laburpen-txartela, txata eta galdera-elkarrizketa

const FITXATEGIAK = [
  "./",
  "index.html",
  "itxura.css",
  "interfazea.js",
  "aurkezpena.mjs",
  "logika.mjs",
  "sarea.mjs",
  "jarvis.mjs",
  "laburpena.mjs",
  "gemini.mjs",
  "ahotsa.mjs",
  "jarvis-pantaila.js",
  "vendor/mqtt.esm.js",
  "manifest.webmanifest",
  "letrak/literata.woff2",
  "letrak/literata-etzana.woff2",
  "letrak/plexmono-400.woff2",
  "letrak/plexmono-500.woff2",
  "ikonoak/ikonoa.svg",
  "ikonoak/ikonoa-180.png",
  "ikonoak/ikonoa-192.png",
  "ikonoak/ikonoa-512.png",
];

self.addEventListener("install", (gertaera) => {
  gertaera.waitUntil(
    caches.open(BERTSIOA).then((cachea) => cachea.addAll(FITXATEGIAK)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (gertaera) => {
  gertaera.waitUntil(
    caches.keys()
      // Gure bertsio zaharrak bakarrik: GitHub Pages-en jatorri bera beste aplikazio batzuekin parteka daiteke
      .then((gakoak) => Promise.all(gakoak.filter((g) => g.startsWith("txabola-") && g !== BERTSIOA).map((g) => caches.delete(g))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (gertaera) => {
  const eskaera = gertaera.request;
  // MQTT (wss://) ez da hemendik pasatzen; beste jatorri batekoak ere ez.
  if (eskaera.method !== "GET" || new URL(eskaera.url).origin !== self.location.origin) return;
  // ignoreSearch: «./?broker=…» (proba lokala) ere «./»-ren bertsio gordea da.
  gertaera.respondWith(
    caches.match(eskaera, { ignoreSearch: true }).then((gordea) => gordea ?? fetch(eskaera)),
  );
});
