// probak/esp32_simulatua.mjs: ESP32-ren simulagailua (MQTT bezero bat), plakarik gabe app-a probatzeko.
// Nabigatzailean (probak/esp32_simulatua.html) eta Node-n (probak/sarea.test.mjs) berdin dabil.
// Firmwareak egiten duena egiten du, eta aginduak src/logika/mezuak.cpp-ko agindua_irakurri-k bezala irakurtzen ditu.
// Ez da firmwarea: erreleen 2 s-ko gutxieneko tartea, NVS eta erregistroaren gertaera berriak ez daude simulatuta.
import mqtt from "../docs/vendor/mqtt.esm.js";
import {
  GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA, AGINDU_AURREKARIA,
  AGINDU_EGOERA_ATZIZKIA, AGINDU_ORDUTEGIA_ATZIZKIA, JSON_BERTSIOA, AGINDU_TARTE_MAX, ordutegiaBalidatu,
} from "../docs/logika.mjs";

// ---------------------------------------------------------------------------
// Konstanteak (src/konfigurazioa.h-ren kopia; hura aldatzen bada, hemen ere)
// ---------------------------------------------------------------------------
export const GAIA_AGINDUAK = "txabola/agindua/#";
export const AGINDU_MAX_BYTE = 64; // firmwareko AGINDU_MAX_BYTE
export const AGINDU_ZAHARTZE_MAX_S = 120; // firmwareko AGINDU_ZAHARTZE_MAX_S
export const GAI_MAX_BYTE = 48; // firmwareko GAI_MAX_BYTE: erantzunean gai luzeagoa null idazten da
export const EGOERA_TARTEA_MS = 60000; // egoera 60 s-ro bidaltzen da (PLAN.md)
export const ATZERAPENA_LEHENETSIA_MS = 500; // aginduaren eta egoera berriaren artean: appak «baieztapen zain» erakus dezan
export const BIRKONEXIO_TARTEA_MS = 5000;
export const RSSI_LEHENETSIA_dBm = -70;
export const RELEAK = [
  { id: "pastor", izena: "Pastorea", lehenetsia_piztuta: true },
  { id: "oiloargi", izena: "Oilo argia", lehenetsia_piztuta: false },
];
const INT64_MAX = 9223372036854775807n;

// ---------------------------------------------------------------------------
// Aginduak irakurtzen: agindua_irakurri-ren berdina (hurrenkera ere bai: gaia, errelea, luzera, formatua, zaharregia, ordutegia)
// ---------------------------------------------------------------------------

/**
 * gaia: testua. edukia: testua non karaktere bakoitza byte bat den (TextDecoder("latin1") edo Buffer.toString("latin1")),
 * firmwareak byteak zenbatzen dituelako. orain_s: simulagailuaren ordua segundotan, edo null (ordurik ez: ez da adina begiratzen).
 * → { ok: true, agindua: { releIndizea, mota: "egoera"|"ordutegia", piztu, ordutegia: {gaituta, tarteak}, mugikorOrdua_s } }
 *   | { ok: false, errorea: "gai_ezezaguna"|"rele_ezezaguna"|"eduki_okerra"|"ordutegi_okerra"|"zaharregia" }
 */
export function aginduaIrakurri(gaia, edukia, orain_s, releak = RELEAK) {
  const gaizki = (errorea) => ({ ok: false, errorea });

  // 1. Gaia
  if (typeof gaia !== "string" || !gaia.startsWith(AGINDU_AURREKARIA)) return gaizki("gai_ezezaguna");
  const hondarra = gaia.slice(AGINDU_AURREKARIA.length);
  let mota;
  let atzizkia;
  if (hondarra.endsWith(AGINDU_EGOERA_ATZIZKIA)) { mota = "egoera"; atzizkia = AGINDU_EGOERA_ATZIZKIA; }
  else if (hondarra.endsWith(AGINDU_ORDUTEGIA_ATZIZKIA)) { mota = "ordutegia"; atzizkia = AGINDU_ORDUTEGIA_ATZIZKIA; }
  else return gaizki("gai_ezezaguna");

  // 2. Errelea
  const releId = hondarra.slice(0, hondarra.length - atzizkia.length);
  const releIndizea = releak.findIndex((r) => r.id === releId);
  if (releIndizea < 0) return gaizki("rele_ezezaguna");

  // 3. Luzera: handiegiak ez dira irakurtzen
  if (typeof edukia !== "string" || edukia.length === 0 || edukia.length > AGINDU_MAX_BYTE) return gaizki("eduki_okerra");

  // 4. Formatua: «<0|1> <segundoak>» (+ « HH:MM-HH:MM» tarte bakoitzeko). Espazio gehigarririk ez, ez amaieran ere.
  const zatiak = /^([01]) ([0-9]+)(.*)$/s.exec(edukia);
  if (zatiak === null) return gaizki("eduki_okerra");
  const [, gaituta, digituak, hondarEdukia] = zatiak;
  const mugikorOrdua = BigInt(digituak);
  if (mugikorOrdua > INT64_MAX) return gaizki("eduki_okerra"); // firmwarearen int64-ra ez da sartzen
  const tarteTestuak = hondarEdukia === "" ? [] : hondarEdukia.slice(1).split(" ");
  if (mota === "egoera" && hondarEdukia !== "") return gaizki("eduki_okerra");
  if (!/^( [0-9]{2}:[0-9]{2}-[0-9]{2}:[0-9]{2})*$/.test(hondarEdukia)) return gaizki("eduki_okerra");

  // 5. Agindu zaharra. Ordurik gabe ezin da jakin: baztertu (firmwareak bezala, 2026-12-18)
  if (orain_s === null) return gaizki("ordurik_ez");
  const aldea_s = mugikorOrdua - BigInt(orain_s);
  if (aldea_s > BigInt(AGINDU_ZAHARTZE_MAX_S) || aldea_s < -BigInt(AGINDU_ZAHARTZE_MAX_S)) return gaizki("zaharregia");

  // 6. Ordutegia (25:00, 07:00-07:00, solapatuak, 5 tarte...: ordutegiaBalidatu-k firmwareko arau berberak)
  const ordutegia = {
    gaituta: gaituta === "1",
    tarteak: tarteTestuak.map((t) => ({ piztu: t.slice(0, 5), itzali: t.slice(6) })),
  };
  if (mota === "ordutegia" && !ordutegiaBalidatu(ordutegia, AGINDU_TARTE_MAX).ok) return gaizki("ordutegi_okerra");

  return {
    ok: true,
    agindua: { releIndizea, mota, piztu: ordutegia.gaituta, ordutegia, mugikorOrdua_s: Number(mugikorOrdua) },
  };
}

// ---------------------------------------------------------------------------
// Mezuak idazten (firmwareko formatu berdinak; probak/datuak/ adibideekin alderatzen dira)
// ---------------------------------------------------------------------------

/** Egoera objektua → JSON lerro bakarra, gakoen hurrenkera firmwareak idazten duenarekin. */
export function egoeraTestua(d) {
  return JSON.stringify({
    bertsioa: JSON_BERTSIOA,
    ordua_s: d.ordua_s,
    ntp_s: d.ntp_s,
    piztuta_s: d.piztuta_s,
    eten_laburrak: d.eten_laburrak,
    biltegi_errorea: d.biltegi_errorea,
    tarte_max: d.tarte_max,
    releak: d.releak.map((r) => ({
      id: r.id, izena: r.izena, piztuta: r.piztuta,
      ordutegia: { gaituta: r.ordutegia.gaituta, tarteak: r.ordutegia.tarteak.map((t) => ({ piztu: t.piztu, itzali: t.itzali })) },
    })),
    sentsoreak: d.sentsoreak.map((s) => ({ id: s.id, izena: s.izena, balioa: s.balioa, unitatea: s.unitatea })),
  });
}

// Gaia kanpotik dator: firmwareak bezala, ASCII inprimagarria eta ≤ GAI_MAX_BYTE ez bada, null idazten da.
function gaiaSegurua(gaia) {
  return typeof gaia === "string" && gaia.length <= GAI_MAX_BYTE && /^[\x20-\x7e]*$/.test(gaia) && !/["\\]/.test(gaia);
}

export function erantzunaTestua(gaia, errorea) {
  return JSON.stringify({ bertsioa: JSON_BERTSIOA, gaia: gaiaSegurua(gaia) ? gaia : null, errorea });
}

// ---------------------------------------------------------------------------
// Simulagailua
// ---------------------------------------------------------------------------

/**
 * Sortzen du eta konektatzen da. itzulketak (guztiak aukerakoak): log(testua), aldatu() (egoera aldatu denean).
 * orain_ms: erlojua (probetan ordezkatzeko). Itzultzen du simulagailua; haren .prest promesa betetzen da brokerrak onartu duenean
 * eta hasierako mezuak (konektatuta, erregistroa, egoera) argitaratu direnean; baztertzen da CONNACK-ek ukatzen badu (pasahitz okerra...).
 */
export function sortu({ url, erabiltzailea, pasahitza, atzerapena_ms = ATZERAPENA_LEHENETSIA_MS,
  orain_ms = () => Date.now(), log = () => {}, aldatu = () => {} }) {
  const hasiera_ms = orain_ms();
  const s = {
    ordurikBadago: true, // false = «ordurik gabe»: ordua_s eta ntp_s null
    ntp_s: Math.floor(hasiera_ms / 1000),
    rssi_dBm: RSSI_LEHENETSIA_dBm,
    atzerapena_ms,
    releak: RELEAK.map((r) => ({
      id: r.id, izena: r.izena, piztuta: r.lehenetsia_piztuta, ordutegia: { gaituta: false, tarteak: [] },
    })),
  };
  const zainak = new Set(); // atzeratutako aginduen denboragailuak
  let egoeraDenboragailua = null;

  const c = mqtt.connect(url, {
    protocolVersion: 4, // MQTT 3.1.1: PubSubClient-ek (ESP32) hori hitz egiten du
    clientId: "txabola-esp32-simulatua",
    clean: true,
    username: erabiltzailea,
    password: pasahitza,
    keepalive: 30,
    reconnectPeriod: BIRKONEXIO_TARTEA_MS,
    will: { topic: GAIA_KONEKTATUTA, payload: "0", qos: 1, retain: true }, // LWT: brokerrak argitaratzen du lotura hautsiz gero
  });

  function argitaratu(gaia, testua, atxikia) {
    return new Promise((ondo, gaizki) => {
      if (!c.connected) return gaizki(new Error("simulagailua ez dago konektatuta"));
      c.publish(gaia, testua, { qos: 1, retain: atxikia }, (err) => (err ? gaizki(err) : ondo()));
    });
  }

  function egoeraDatuak() {
    const orain_s = Math.floor(orain_ms() / 1000);
    return {
      ordua_s: s.ordurikBadago ? orain_s : null,
      ntp_s: s.ordurikBadago ? s.ntp_s : null,
      piztuta_s: Math.floor((orain_ms() - hasiera_ms) / 1000),
      eten_laburrak: 0,
      biltegi_errorea: false,
      tarte_max: AGINDU_TARTE_MAX,
      releak: s.releak,
      sentsoreak: [{ id: "wifi", izena: "Wifi seinalea", balioa: s.rssi_dBm, unitatea: "dBm" }],
    };
  }

  async function egoeraBidali() {
    aldatu();
    try {
      await argitaratu(GAIA_EGOERA, egoeraTestua(egoeraDatuak()), true);
    } catch (e) {
      log(`egoera ez da bidali: ${e.message}`); // adib. lotura hautsita: hurrengo konexioan berriro bidaltzen da
    }
  }

  async function erantzunaBidali(gaia, errorea) {
    log(`agindua ukatuta (${errorea}): ${gaia}`);
    try {
      await argitaratu(GAIA_ERANTZUNA, erantzunaTestua(gaia, errorea), false);
    } catch (e) {
      log(`erantzuna ez da bidali: ${e.message}`);
    }
  }

  function aginduaAplikatu(agindua) {
    const rele = s.releak[agindua.releIndizea];
    if (agindua.mota === "egoera") rele.piztuta = agindua.piztu;
    else rele.ordutegia = { gaituta: agindua.ordutegia.gaituta, tarteak: agindua.ordutegia.tarteak };
    log(`agindua aplikatuta: ${rele.id} ${agindua.mota}`);
    return egoeraBidali();
  }

  c.on("message", (gaia, karga) => {
    const edukia = new TextDecoder("latin1").decode(karga); // karaktere bat = byte bat
    const orain_s = s.ordurikBadago ? Math.floor(orain_ms() / 1000) : null;
    const emaitza = aginduaIrakurri(gaia, edukia, orain_s);
    log(`jasota ${gaia}: ${edukia}`);
    if (!emaitza.ok) return void erantzunaBidali(gaia, emaitza.errorea);
    const denboragailua = setTimeout(() => {
      zainak.delete(denboragailua);
      aginduaAplikatu(emaitza.agindua);
    }, s.atzerapena_ms);
    zainak.add(denboragailua);
  });

  c.on("error", (err) => log(`errorea: ${err.message}`));
  c.on("close", () => log("konexioa itxita"));
  let prestOndo;
  let prestGaizki;
  const prest = new Promise((ondo, gaizki) => { prestOndo = ondo; prestGaizki = gaizki; });
  c.once("error", (err) => prestGaizki(err)); // CONNACK ukatuta (pasahitz okerra...): MQTT.js-ek ez du berriro saiatzen

  c.on("connect", async () => {
    log("konektatuta");
    try {
      await new Promise((ondo, gaizki) => c.subscribe(GAIA_AGINDUAK, { qos: 1 }, (err) => (err ? gaizki(err) : ondo())));
      await argitaratu(GAIA_KONEKTATUTA, "1", true);
      await argitaratu(GAIA_ERREGISTROA, erregistroaTestua(), true);
      await egoeraBidali();
      prestOndo(simulagailua);
    } catch (e) {
      prestGaizki(e);
      log(`hasierako argitalpenak huts egin dute: ${e.message}`);
    }
  });

  // Abiarazteko gertaera bakarra («argia»: korrontea itzuli da). Gertaera berririk ez da sortzen.
  function erregistroaTestua() {
    const orain_s = Math.floor(hasiera_ms / 1000);
    return JSON.stringify({
      bertsioa: JSON_BERTSIOA,
      gertaerak: [{ ordua_s: orain_s, abiaraztea: 1, piztuta_s: 0, mota: "abiaraztea", xehetasuna: 1, iraupena_s: 0 }],
    });
  }

  egoeraDenboragailua = setInterval(egoeraBidali, EGOERA_TARTEA_MS);

  prest.catch(() => {}); // errorea `log`-ean ere agertzen da; hau «kudeatu gabeko errorea» ez izateko da, ez ezkutatzeko

  const simulagailua = {
    prest,
    get egoera() { return egoeraDatuak(); },
    get konektatuta() { return c.connected; },
    ordurikGabe(gabe) {
      s.ordurikBadago = !gabe;
      if (!gabe) s.ntp_s = Math.floor(orain_ms() / 1000);
      return egoeraBidali();
    },
    rssiEzarri(dBm) {
      if (!Number.isFinite(dBm)) throw new RangeError("RSSI zenbaki bat izan behar da");
      s.rssi_dBm = Math.round(dBm);
      return egoeraBidali();
    },
    atzerapenaEzarri(ms) {
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError("atzerapena ≥ 0 ms izan behar da");
      s.atzerapena_ms = ms;
    },
    /** Lotura zakar hausten du (DISCONNECT gabe): brokerrak LWT argitaratuko du (konektatuta = "0"). Ez du berriro saiatzen. */
    deskonektatuZakar() { clearInterval(egoeraDenboragailua); c.end(true); },
    /** Itxi duintasunez (DISCONNECT bidalita: LWT ez da argitaratzen) eta denboragailuak garbitu. */
    async itxi() {
      clearInterval(egoeraDenboragailua);
      for (const z of zainak) clearTimeout(z);
      zainak.clear();
      await new Promise((ondo) => c.end(false, {}, ondo));
    },
  };
  return simulagailua;
}
