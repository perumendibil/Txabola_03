// probak/broker_lokala.mjs: MQTT broker lokala probetarako (aedes + ws). EZ da produkziorako: EMQX-en ordez
// proban bakarrik, EMQX Serverless-ek egingo lukeena imitatuz (bi erabiltzaile, baimen mugatuak).
// Abiarazteko (probak/ karpetan «npm install» egin ondoren):  node probak/broker_lokala.mjs [portua]
// Gero: ws://localhost:<portua>   (portua lehenetsia: 8083)
import http from "node:http";
import { pathToFileURL } from "node:url";
import { Aedes } from "aedes";
import { WebSocketServer, createWebSocketStream } from "ws";
import {
  GAI_AURREKARIA, GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA, AGINDU_AURREKARIA,
} from "../docs/logika.mjs";

const PORTU_LEHENETSIA = 8083;

// PROBETAKO pasahitzak: ez dira benetakoak. Benetako brokerra EMQX da eta pasahitzak ez daude kodean.
export const ESP32_ERABILTZAILEA = "txabola-esp32";
export const ESP32_PASAHITZA = "proba-esp32";
export const FAMILIA_ERABILTZAILEA = "txabola-familia";
export const FAMILIA_PASAHITZA = "proba-familia";
const PASAHITZAK = {
  [ESP32_ERABILTZAILEA]: ESP32_PASAHITZA,
  [FAMILIA_ERABILTZAILEA]: FAMILIA_PASAHITZA,
};

// PLAN.md, «Usuarios del broker»: esp32 argitaratzen du egoera, konektatuta, erregistroa eta erantzuna;
// familiak txabola/# irakurtzen du eta txabola/agindua/# bakarrik argitaratzen du.
const ESP32_ARGITARATZEKO = new Set([GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA]);
const ESP32_HARPIDETZEKO = AGINDU_AURREKARIA + "#";
const FAMILIA_HARPIDETZEKO_AURREKARIA = GAI_AURREKARIA; // txabola/# edo txabola/egoera...

function argitaratzeaOnartu(erabiltzailea, gaia) {
  if (erabiltzailea === ESP32_ERABILTZAILEA) return ESP32_ARGITARATZEKO.has(gaia);
  if (erabiltzailea === FAMILIA_ERABILTZAILEA) return gaia.startsWith(AGINDU_AURREKARIA);
  return false;
}

function harpidetzaOnartu(erabiltzailea, iragazkia) {
  if (erabiltzailea === ESP32_ERABILTZAILEA) return iragazkia === ESP32_HARPIDETZEKO;
  // Familia: txabola/-n barruko edozer. «#» bakarrik ez da onartzen (startsWith).
  if (erabiltzailea === FAMILIA_ERABILTZAILEA) return iragazkia.startsWith(FAMILIA_HARPIDETZEKO_AURREKARIA);
  return false;
}

/**
 * Brokerra abiarazten du. portua = 0 → sistemak aukeratzen du.
 * Itzultzen du { portua, url, autentifikazioak, argitaratuak, itxi() }:
 *   autentifikazioak = zenbat konexio-saiakera iritsi diren (pasahitz txarrak ere kontatzen dira);
 *   argitaratuak = bezeroek argitaratu dituzten gaien zerrenda (baimenik gabekoak ez dira sartzen).
 */
export async function abiarazi(portua = PORTU_LEHENETSIA) {
  const broker = await Aedes.createBroker();
  const egoera = { autentifikazioak: 0, argitaratuak: [] };

  broker.authenticate = (bezeroa, erabiltzailea, pasahitza, itzuli) => {
    egoera.autentifikazioak++;
    const zuzena = erabiltzailea !== undefined && Object.hasOwn(PASAHITZAK, erabiltzailea) &&
      pasahitza !== undefined && pasahitza.toString() === PASAHITZAK[erabiltzailea];
    if (!zuzena) {
      // returnCode 4 = «erabiltzaile edo pasahitz okerra»: MQTT 5-en CONNACK 0x86
      const errorea = new Error("erabiltzaile edo pasahitz okerra");
      errorea.returnCode = 4;
      return itzuli(errorea, false);
    }
    bezeroa.erabiltzailea = erabiltzailea;
    itzuli(null, true);
  };
  broker.authorizePublish = (bezeroa, paketea, itzuli) => {
    if (bezeroa === null) return itzuli(null); // brokerrak berak (adib. LWT) argitaratzen duena
    if (!argitaratzeaOnartu(bezeroa.erabiltzailea, paketea.topic)) {
      // MQTT 5-en, QoS 1ekin, aedes-ek PUBACK 0x87 (baimenik ez) erantzuten du
      return itzuli(new Error(`ez dago baimenik: ${paketea.topic}`));
    }
    egoera.argitaratuak.push(paketea.topic);
    itzuli(null);
  };
  broker.authorizeSubscribe = (bezeroa, harpidetza, itzuli) => {
    if (!harpidetzaOnartu(bezeroa.erabiltzailea, harpidetza.topic)) return itzuli(null, null);
    itzuli(null, harpidetza);
  };

  const zerbitzaria = http.createServer();
  const wss = new WebSocketServer({
    server: zerbitzaria,
    handleProtocols: (protokoloak) => (protokoloak.has("mqtt") ? "mqtt" : false),
  });
  wss.on("connection", (socket, eskaera) => broker.handle(createWebSocketStream(socket), eskaera));
  await new Promise((ondo, gaizki) => {
    zerbitzaria.once("error", gaizki);
    zerbitzaria.listen(portua, "127.0.0.1", ondo);
  });
  const portuReala = zerbitzaria.address().port;

  return {
    portua: portuReala,
    url: `ws://127.0.0.1:${portuReala}`,
    get autentifikazioak() { return egoera.autentifikazioak; },
    argitaratuak: egoera.argitaratuak,
    async itxi() {
      for (const socket of wss.clients) socket.terminate(); // «deskonexio zakarra», sareko hutsegite bat bezala
      await new Promise((ondo) => wss.close(ondo));
      zerbitzaria.closeAllConnections();
      await new Promise((ondo) => zerbitzaria.close(ondo));
      await new Promise((ondo) => broker.close(ondo));
    },
  };
}

// «node probak/broker_lokala.mjs» bezala exekutatzen bada (ez inportatuta)
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const portua = Number(process.argv[2] ?? PORTU_LEHENETSIA);
  const b = await abiarazi(portua);
  console.log(`Broker lokala: ${b.url}  (erabiltzaileak: ${ESP32_ERABILTZAILEA}, ${FAMILIA_ERABILTZAILEA}; proba-pasahitzak fitxategi honetan)`);
}
