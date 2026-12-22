// Prueba MANUAL del chat de JARVIS contra Gemini real (gasta cupo gratis; no va en la suite). La clave se lee de un archivo y nunca se imprime.
// Uso: node probak/jarvis_gemini_benetan.mjs <archivo con la clave> ["pregunta 1" "pregunta 2" ...]
// El escenario imita el registro del 2026-12-21 (cortes de wifi, -85 dBm, luz en modo luz con su tramo de hoy).
import { readFileSync } from "node:fs";
import { geminiDeitu, GEMINI_EREDUA } from "../docs/gemini.mjs";
import { testuinguruaSortu, txatEskaera, erantzunaIrakurri, ekintzaProposatu, hesiAbisuarekin, iraupenaGaldetuBeharDa } from "../docs/jarvis.mjs";
import { gertaerakLaburtu } from "../docs/laburpena.mjs";

const gakoa = readFileSync(process.argv[2], "utf8").trim();
const garbitu = (s) => String(s).split(gakoa).join("<clave>");

// Lunes 2026-12-21 22:25 en Madrid = 21:25 UTC. Registro parecido al del iPhone (empieza a las 14:22).
const orain_ms = Date.UTC(2026, 11, 21, 21, 25);
const h = (hh, mm) => Date.UTC(2026, 11, 21, hh - 1, mm) / 1000;
const g = (s, mota, xehetasuna = 0, iraupena_s = 0) => ({ ordua_s: s, abiaraztea: 1, piztuta_s: 0, mota, xehetasuna, iraupena_s });
const gertaerak = [
  g(h(14, 22), "abiaraztea", 1), g(h(14, 28), "ordua_lortua"),
  g(h(14, 34), "tenporizadorea_hasi", 0), g(h(14, 41), "tenporizadorea_hasi", 0), g(h(14, 48), "tenporizadorea_hasi", 0), g(h(14, 49), "tenporizadorea_amaitu", 0),
  g(h(14, 55), "wifi_etena", 201, 60), g(h(15, 32), "abiaraztea", 1), g(h(15, 40), "ordua_lortua"),
  g(h(16, 20), "mqtt_etena", -3, 52), g(h(16, 47), "abiaraztea", 6), g(h(17, 10), "wifi_etena", 201, 60),
  g(h(17, 30), "mqtt_etena", -3, 52), g(h(17, 31), "mqtt_etena", -3, 60), g(h(17, 39), "wifi_etena", 201, 60),
  g(h(17, 40), "mqtt_etena", -3, 60), g(h(17, 41), "wifi_etena", 201, 60), g(h(17, 35), "wifi_etena", 201, 60), g(h(17, 36), "mqtt_etena", -3, 60),
].sort((a, b) => a.ordua_s - b.ordua_s);
const F = (tarteak, gaituta = true) => ({ gaituta, mota: "franjak", tarteak });
const ikuspegia = {
  egoera: {
    bertsioa: 2, ordua_s: orain_ms / 1000, ntp_s: orain_ms / 1000, piztuta_s: 20000, eten_laburrak: 0, biltegi_errorea: false, tarte_max: 4,
    releak: [
      { id: "pastor", izena: "Pastorea", piztuta: true, abisatu_berriz_piztean: true, ordutegia: F([], false), gaur: [], tenporizadorea: null },
      { id: "oiloargi", izena: "Oilo argia", piztuta: false, abisatu_berriz_piztean: false, ordutegia: { gaituta: true, mota: "argia", argi_orduak: "15:00" }, gaur: [{ piztu: "02:45", itzali: "08:27" }], tenporizadorea: null },
    ],
    sentsoreak: [{ id: "wifi", izena: "Wifi seinalea", balioa: -85, unitatea: "dBm" }],
  },
  freskoa: true, linean: true, zainak: [],
};
const laburpena = gertaerakLaburtu(gertaerak, ikuspegia, orain_ms);
const testuingurua = testuinguruaSortu(ikuspegia, gertaerak, laburpena, orain_ms);
console.log(`Modelo: ${GEMINI_EREDUA}\n`);

const historia = [];
for (const galdera of process.argv.slice(3).length ? process.argv.slice(3) : [
  "Dime quién eres y qué puedes hacer",
  "¿Qué ha pasado esta noche?",
  "Y esta mañana?",
  "Hazme tú el resumen de lo que ha pasado hoy, en castellano",
  "¿Por qué se corta tanto el wifi?",
  "¿Cómo funciona el modo luz de las gallinas?",
  "apaga el pastor 10 minutos",
]) {
  const gorputza = txatEskaera(testuingurua, historia, galdera);
  const t0 = Date.now();
  let e = await geminiDeitu(gakoa, gorputza);
  if (!e.ok && e.errorea === "zerbitzaria") { // como la app: un reintento si Google da un 5xx
    await new Promise((r) => setTimeout(r, 1500));
    e = await geminiDeitu(gakoa, gorputza);
  }
  console.log(`== «${galdera}» (${Date.now() - t0} ms)`);
  if (!e.ok) { console.log("ERROR:", e.errorea, "\n"); continue; }
  const crudo = e.json.candidates?.[0]?.content?.parts?.[0]?.text;
  const irakurrita = erantzunaIrakurri(e.json, [gorputza]);
  if (!irakurrita.ok) { console.log(`DESCARTADA (${irakurrita.errorea}). Crudo: ${garbitu(crudo)}\n`); continue; }
  const p = ekintzaProposatu(irakurrita.ekintzak, ikuspegia, { iraupenaGaldetu: iraupenaGaldetuBeharDa(galdera, historia) });
  const ikusten = p.mota === "galdera" ? p.galdera : p.mota === "ezer" ? irakurrita.testua : p.testua;
  const abisuarekin = hesiAbisuarekin(galdera, ikusten); // lo que ve la persona, con el aviso de la valla si la IA lo olvida
  console.log(`[${p.mota === "galdera" ? "VENTANA Sí/No" : p.mota}${abisuarekin !== ikusten ? ", aviso puesto por el código" : ""}] ${garbitu(abisuarekin)}\n`);
  historia.push({ rola: "user", testua: galdera }, { rola: "model", testua: ikusten });
}
