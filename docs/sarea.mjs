// docs/sarea.mjs: aplikazioaren MQTT bezeroa (WebSocket seguruz) eta saioaren gordetzea.
// Ez du ezer marrazten: egoera aldaketak eta mezuak itzulketen bidez ematen ditu. Probak: probak/sarea.test.mjs
// Kontratua: PLAN.md, «Interfaces · 8». MQTT.js 5.x docs/vendor/-en dago (CDNrik ez).
import mqtt from "./vendor/mqtt.esm.js";
import {
  GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA, AGINDU_MUGA_MS, saioaBalidatu, egoeraIrakurri,
} from "./logika.mjs";

// EMQX Serverless-en kontua oraindik ez dago sortuta. Sortzean, kontsolan «Connection address» eta WSS portua
// begiratu (normalean 8084 eta bidea /mqtt) eta hemen jarri. URLa ez da sekretua (erabiltzailea eta pasahitza bai).
export const BROKER_URL = "wss://g061f623.aka.eu-central-1.emqxsl.com:8084/mqtt";

const BIRKONEXIO_TARTEA_MS = 5000; // sarea bueltatzean 5 s-ko barruan saiatzen da berriro
const KONEXIO_MUGA_MS = 10000; // CONNACK ez bada iristen 10 s-tan, saiakera hori bertan behera
const KEEPALIVE_S = 30; // mugikorrean lotura hilda dagoela hurbilago antzemateko (MQTT.js: 60 lehenetsia)
const SAIO_GAKOA = "txabola.saioa";
const EGOERA_GAKOA = "txabola.azken_egoera";

// Brokerrak onartzen ez duen sarbidea (MQTT 5 CONNACK): ez da berriro saiatzen, bestela mugikorrak
// pasahitz txarrarekin brokerra jotzen egongo litzateke.
const BAIMEN_KODEAK = new Set([
  0x86, // erabiltzaile edo pasahitz okerra
  0x87, // baimenik ez
  0x8a, // debekatuta
  0x8c, // autentifikazio-metodo okerra
]);
const PUBACK_BAIMENIK_EZ = 0x87;

const HARPIDETZAK = [GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA]; // ez «#»: gutxien behar dena

function bezeroIdAusazkoa() {
  // Mugikor bakoitzak berea: erabiltzaile eta id berarekin brokerrak lehenengoa kanporatuko luke (PLAN.md)
  const byteak = crypto.getRandomValues(new Uint8Array(8));
  return "txabola-web-" + Array.from(byteak, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Brokerrera konektatzen da. Itzultzen duen objektua `argitaratu` eta `deskonektatu`-ri pasatzeko da.
 * itzulketak: { mezua(gaia, testua, atxikia), konexioa(egoera, xehetasuna) }
 * egoera: 'konektatzen' | 'konektatuta' | 'deskonektatuta' | 'baimenik_ez' | 'errorea'
 * 'konektatuta' harpidetzak martxan daudenean bakarrik ematen da.
 */
export function konektatu(url, erabiltzailea, pasahitza, { mezua, konexioa }) {
  const bezeroa = { mqtt: null, egoera: null, itxita: false, zainak: new Set() }; // zainak: argitaratu() erantzun zain
  const ezarri = (egoera, xehetasuna = "") => {
    if (bezeroa.itxita || bezeroa.egoera === egoera) return;
    bezeroa.egoera = egoera;
    konexioa(egoera, xehetasuna);
  };

  if (url.includes("BETETZEKO")) {
    // Itzulketa geroago: deitzaileak `bezeroa` jaso ondoren
    queueMicrotask(() => ezarri("errorea",
      "Brokerraren helbidea ez dago jarrita: docs/sarea.mjs-n BROKER_URL aldatu EMQX kontsolako helbidearekin."));
    return bezeroa;
  }

  const c = mqtt.connect(url, {
    protocolVersion: 5,
    clientId: bezeroIdAusazkoa(),
    clean: true,
    username: erabiltzailea,
    password: pasahitza,
    keepalive: KEEPALIVE_S,
    reconnectPeriod: BIRKONEXIO_TARTEA_MS,
    connectTimeout: KONEXIO_MUGA_MS,
    // CONNACK-eko errore iragankorrak (0x88 zerbitzaria ez dago eskuragarri...) berriro saiatzen dira;
    // baimen-erroreak ez: hori `error` kudeatzailean geldiarazten da.
    reconnectOnConnackError: true,
    resubscribe: false, // harpidetzak guk egiten ditugu `connect` bakoitzean: clean:true-rekin brokerrak ez du ezer gogoratzen
  });
  bezeroa.mqtt = c;
  ezarri("konektatzen");

  let azkenErrorea = "";

  c.on("connect", () => {
    c.subscribe(HARPIDETZAK, { qos: 1 }, (err, emaitza) => {
      if (err) return ezarri("errorea", `Harpidetzak huts egin du: ${err.message}`);
      const gaizki = (emaitza ?? []).find((h) => h.qos >= 0x80);
      if (gaizki) return ezarri("errorea", `Brokerrak ukatu du harpidetza: ${gaizki.topic}`);
      ezarri("konektatuta");
    });
  });

  c.on("message", (gaia, kargaBytetan, paketea) => {
    mezua(gaia, new TextDecoder().decode(kargaBytetan), paketea.retain === true);
  });

  c.on("error", (err) => {
    if (BAIMEN_KODEAK.has(err.code)) {
      c.end(true); // berriro saiatzeari utzi
      ezarri("baimenik_ez", "Erabiltzaile edo pasahitz okerra, edo baimenik gabe.");
      bezeroa.itxita = true;
      zainDaudenakBaztertu(bezeroa);
    } else if (err.code !== undefined) {
      ezarri("errorea", err.message); // CONNACK arrunt baten errorea: MQTT.js-ek berriro saiatuko da
    } else {
      azkenErrorea = err.message; // sare-errorea: `close` etorriko da eta hor ematen da
    }
  });

  c.on("close", () => {
    // Egoera aldaketa eta zain dauden argitalpenen bertan behera uztea: bestela MQTT.js-ek
    // konexioa itzultzean bidaliko lituzke, eta agindu zahar bat exekutatuko litzateke.
    zainDaudenakBaztertu(bezeroa);
    ezarri("deskonektatuta", azkenErrorea);
  });

  return bezeroa;
}

// Zain dauden argitalpen guztiak 'konexiorik ez' erroreaz baztertzen ditu eta MQTT.js-en biltegitik kentzen ditu.
function zainDaudenakBaztertu(bezeroa) {
  if (!bezeroa.mqtt) return;
  for (const baztertu of bezeroa.zainak) baztertu(new Error("konexiorik ez"));
  bezeroa.zainak.clear();
  const c = bezeroa.mqtt;
  for (const id of Object.keys(c.outgoing)) c.removeOutgoingMessage(Number(id));
}

/**
 * { gaia, edukia, atxikia } argitaratzen du QoS 1ekin eta PUBACK-a itxaroten du.
 * Baztertzen du: Error('konexiorik ez') konexiorik gabe (berehala, ezer ilaran utzi gabe) edo
 * AGINDU_MUGA_MS-tan erantzunik gabe; Error('baimenik ez') brokerrak ukatzen badu.
 */
export function argitaratu(bezeroa, { gaia, edukia, atxikia = false }) {
  return new Promise((onartu, baztertu) => {
    const c = bezeroa.mqtt;
    if (!c || !c.connected || bezeroa.itxita) return baztertu(new Error("konexiorik ez"));

    let amaituta = false;
    const bukatu = (egin) => (balioa) => {
      if (amaituta) return;
      amaituta = true;
      clearTimeout(denbora);
      bezeroa.zainak.delete(huts);
      egin(balioa);
    };
    const ondo = bukatu(onartu);
    const huts = bukatu(baztertu);
    const denbora = setTimeout(() => {
      huts(new Error("konexiorik ez")); // brokerrak ez du erantzun
      zainDaudenakBaztertu(bezeroa); // ezabatu biltegitik, gero ez dadin bidali
    }, AGINDU_MUGA_MS);
    bezeroa.zainak.add(huts);

    c.publish(gaia, edukia, { qos: 1, retain: atxikia }, (err) => {
      if (!err) return ondo();
      huts(err.code === PUBACK_BAIMENIK_EZ ? new Error("baimenik ez") : err);
    });
  });
}

/** Konexioa ixten du eta berriro saiatzeari uzten dio. */
export function deskonektatu(bezeroa) {
  if (bezeroa.mqtt) bezeroa.mqtt.end(true);
  zainDaudenakBaztertu(bezeroa);
  bezeroa.egoera = "deskonektatuta";
  bezeroa.itxita = true;
}

// ---------------------------------------------------------------------------
// Saioa (erabiltzailea eta pasahitza mugikorrean). Ez da sekretua mugikorra desblokeatuta duenarentzat:
// PLAN.md, «La sesión se guarda en localStorage». «globalThis.localStorage» deitzean irakurtzen da, probetan ordezkatzeko.
// ---------------------------------------------------------------------------

export function saioaGorde(saioa) {
  const balidazioa = saioaBalidatu(saioa);
  if (!balidazioa.ok) throw new RangeError(`saioa ez da gordetzen: ${balidazioa.errorea}`);
  globalThis.localStorage.setItem(SAIO_GAKOA,
    JSON.stringify({ erabiltzailea: saioa.erabiltzailea, pasahitza: saioa.pasahitza }));
}

/** → { erabiltzailea, pasahitza } | null (ezer gordeta ez badago edo datuak hautsita badaude) */
export function saioaKargatu() {
  let testua;
  try {
    testua = globalThis.localStorage.getItem(SAIO_GAKOA);
  } catch (e) {
    console.warn("localStorage ezin da irakurri:", e.message); // adib. nabigatzailearen modu pribatua
    return null;
  }
  if (testua === null) return null;
  try {
    const saioa = JSON.parse(testua);
    return saioaBalidatu(saioa).ok ? { erabiltzailea: saioa.erabiltzailea, pasahitza: saioa.pasahitza } : null;
  } catch (e) {
    if (e instanceof SyntaxError) return null; // hautsita: saioa hasteko pantaila erakutsiko da
    throw e;
  }
}

export function saioaAhaztu() {
  globalThis.localStorage.removeItem(SAIO_GAKOA);
  globalThis.localStorage.removeItem(EGOERA_GAKOA);
}

// Gailuaren azken egoera (mezua bere horretan), internetik gabe irekitzean ere azkena zein zen esateko.
export function azkenEgoeraGorde(testua) {
  try {
    globalThis.localStorage.setItem(EGOERA_GAKOA, testua);
  } catch (e) {
    console.warn("azken egoera ez da gorde:", e.message); // modu pribatua: estimazioa app-a irekita dagoen bitartean bakarrik
  }
}

/** → egoera (logika.mjs: egoeraIrakurri-ren datuak) | null (ezer ez, edo hautsita / beste bertsio batekoa) */
export function azkenEgoeraKargatu() {
  try {
    const e = egoeraIrakurri(globalThis.localStorage.getItem(EGOERA_GAKOA) ?? "");
    return e.ok ? e.datuak : null;
  } catch (e) {
    console.warn("azken egoera ezin da irakurri:", e.message);
    return null;
  }
}
