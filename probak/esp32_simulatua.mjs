// probak/esp32_simulatua.mjs: ESP32-ren simulagailua (MQTT bezero bat), plakarik gabe app-a probatzeko.
// Nabigatzailean (probak/esp32_simulatua.html) eta Node-n (probak/sarea.test.mjs) berdin dabil.
// Firmwareak egiten duena egiten du (kontratua v2), eta aginduak src/logika/mezuak.cpp-ko agindua_irakurri-k bezala irakurtzen ditu.
// Ez da firmwarea: erreleen 2 s-ko gutxieneko tartea eta NVS ez daude simulatuta, eta ordutegiak ez ditu erreleak pizten/itzaltzen
// (tenporizadorea amaitzean «aurrekora» itzultzen da; firmwareak gero ordutegia ebaluatzen du, hemen ez).
import mqtt from "../docs/vendor/mqtt.esm.js";
import {
  GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA, AGINDU_AURREKARIA,
  AGINDU_EGOERA_ATZIZKIA, AGINDU_ORDUTEGIA_ATZIZKIA, JSON_BERTSIOA, AGINDU_TARTE_MAX, AGINDU_MAX_BYTE,
  TENPORIZADORE_MIN_S, TENPORIZADORE_MAX_S, ordutegiaBalidatu,
} from "../docs/logika.mjs";

// ---------------------------------------------------------------------------
// Konstanteak (src/konfigurazioa.h-ren kopia; hura aldatzen bada, hemen ere)
// ---------------------------------------------------------------------------
export const GAIA_AGINDUAK = "txabola/agindua/#";
export const AGINDU_ZAHARTZE_MAX_S = 120; // firmwareko AGINDU_ZAHARTZE_MAX_S
export const GAI_MAX_BYTE = 48; // firmwareko GAI_MAX_BYTE: erantzunean gai luzeagoa null idazten da
export const EGOERA_TARTEA_MS = 60000; // egoera 60 s-ro bidaltzen da (PLAN.md)
export const ATZERAPENA_LEHENETSIA_MS = 500; // aginduaren eta egoera berriaren artean: appak «baieztapen zain» erakus dezan
export const BIRKONEXIO_TARTEA_MS = 5000;
export const RSSI_LEHENETSIA_dBm = -70;
export const RELEAK = [
  { id: "pastor", izena: "Pastorea", lehenetsia_piztuta: true, abisatu_berriz_piztean: true },
  { id: "oiloargi", izena: "Oilo argia", lehenetsia_piztuta: false, abisatu_berriz_piztean: false },
];
export const ERREGISTRO_LUZERA = 30; // firmwareko ERREGISTRO_LUZERA: eraztuneko gertaera kopurua
export const TENPORIZADORE_TARTEA_MS = 1000; // tenporizadoreen amaiera zenbatero begiratzen den
// Eguzkiaren ordu finkoak (PROBETARAKO; firmwareak benetakoak kalkulatzen ditu): irteera 07:00 eta sarrera 19:00, ordu lokalean.
export const EGUZKI_IRTEERA_MIN = 7 * 60;
export const EGUZKI_SARRERA_MIN = 19 * 60;
const ORDU_ZONA = "Europe/Madrid"; // firmwarearen ordu lokala (ordutegia.h: Europa erdialdekoa)
const INT64_MAX = 9223372036854775807n;
const IRAUPENA_MAX_DIGITUAK = 7; // firmwareko IRAUPENA_MAX_DIGITUAK: 86400 5 digitu dira; 7 arte zeroak onartzen dira
const EGUN_GUZTIAK = "1111111";

// ---------------------------------------------------------------------------
// Aginduak irakurtzen: agindua_irakurri-ren berdina (hurrenkera ere bai: gaia, errelea, luzera, formatua, zaharregia, ordutegia)
// ---------------------------------------------------------------------------

/**
 * gaia: testua. edukia: testua non karaktere bakoitza byte bat den (TextDecoder("latin1") edo Buffer.toString("latin1")),
 * firmwareak byteak zenbatzen dituelako. orain_s: simulagailuaren ordua segundotan, edo null (ordurik ez).
 * → { ok: true, agindua: { releIndizea, mota: "egoera"|"ordutegia", piztu, iraupena_s, mugikorOrdua_s,
 *                          ordutegia: { gaituta, mota: "franjak"|"argia", tarteak: [{piztu, itzali, egunak}], argi_orduak? } } }
 *   | { ok: false, errorea: "gai_ezezaguna"|"rele_ezezaguna"|"eduki_okerra"|"ordutegi_okerra"|"zaharregia"|"ordurik_ez" }
 * C++-eko agindua_irakurri-ren ordena berean, karakterez karaktere (hala emaitza berdinak dira).
 */
export function aginduaIrakurri(gaia, edukia, orain_s, releak = RELEAK) {
  const gaizki = (errorea) => ({ ok: false, errorea });
  const digitua = (c) => c >= "0" && c <= "9";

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

  // 4. Formatua: «<0|1> <segundoak>» + (egoera: « <iraupena_s>» | ordutegia: tarteak edo « AHH:MM»). Espazio gehigarririk ez, ez amaieran ere.
  if (edukia.length < 2 || (edukia[0] !== "0" && edukia[0] !== "1") || edukia[1] !== " ") return gaizki("eduki_okerra");
  let pos = 2;
  const digituakHasiera = pos;
  while (pos < edukia.length && digitua(edukia[pos])) pos++;
  if (pos === digituakHasiera) return gaizki("eduki_okerra");
  const mugikorOrdua = BigInt(edukia.slice(digituakHasiera, pos));
  if (mugikorOrdua > INT64_MAX) return gaizki("eduki_okerra"); // firmwarearen int64-ra ez da sartzen

  let iraupena_s = 0;
  if (mota === "egoera" && pos < edukia.length) {
    if (edukia[pos] !== " ") return gaizki("eduki_okerra");
    pos++;
    const hasiera = pos;
    while (pos < edukia.length && digitua(edukia[pos])) pos++;
    const digituak = pos - hasiera;
    iraupena_s = Number(edukia.slice(hasiera, pos));
    if (digituak === 0 || digituak > IRAUPENA_MAX_DIGITUAK || pos !== edukia.length
      || iraupena_s < TENPORIZADORE_MIN_S || iraupena_s > TENPORIZADORE_MAX_S) return gaizki("eduki_okerra");
  }

  const ordutegia = { gaituta: edukia[0] === "1", mota: "franjak", tarteak: [] };
  while (mota === "ordutegia" && pos < edukia.length) {
    // Elementu bakoitza: espazio bat + «HH:MM-HH:MM[/ddddddd]» edo «AHH:MM». Argiaren ondoren ezin da ezer etorri.
    if (edukia[pos] !== " " || ordutegia.mota === "argia") return gaizki("eduki_okerra");
    const p = edukia.slice(pos + 1);
    if (p.startsWith("A")) {
      if (ordutegia.tarteak.length > 0 || !/^A[0-9]{2}:[0-9]{2}/.test(p)) return gaizki("eduki_okerra");
      ordutegia.mota = "argia";
      ordutegia.argi_orduak = p.slice(1, 6);
      pos += 1 + 6;
      continue;
    }
    if (!/^[0-9]{2}:[0-9]{2}-[0-9]{2}:[0-9]{2}/.test(p)) return gaizki("eduki_okerra");
    const tartea = { piztu: p.slice(0, 5), itzali: p.slice(6, 11), egunak: EGUN_GUZTIAK };
    pos += 1 + 11;
    if (edukia[pos] === "/") {
      const egunak = edukia.slice(pos + 1, pos + 8);
      if (!/^[01]{7}$/.test(egunak)) return gaizki("eduki_okerra"); // 7 baino gutxiago edo 0/1 ez dena
      tartea.egunak = egunak;
      pos += 8; // zifra gehiago badaude, begiztaren hasierako «espazioa» egiaztapenak baztertzen ditu
    }
    ordutegia.tarteak.push(tartea);
  }

  // 5. Agindu zaharra. Ordurik gabe ezin da jakin: baztertu (firmwareak bezala, 2026-12-18), iraupenik gabeko «piztu» izan
  //    ezik (H1, 2026-12-19: korronte gabeko hesia ez da inoiz seguruagoa)
  const piztuHutsa = mota === "egoera" && ordutegia.gaituta && iraupena_s === 0;
  if (orain_s === null) {
    if (!piztuHutsa) return gaizki("ordurik_ez");
  } else {
    const aldea_s = mugikorOrdua - BigInt(orain_s);
    if (aldea_s > BigInt(AGINDU_ZAHARTZE_MAX_S) || aldea_s < -BigInt(AGINDU_ZAHARTZE_MAX_S)) return gaizki("zaharregia");
  }

  // 6. Ordutegia (25:00, 07:00-07:00, solapatuak, 5 tarte, /0000000, argi orduak barrutitik kanpo...: ordutegiaBalidatu-k firmwareko arau berberak)
  if (mota === "ordutegia" && !ordutegiaBalidatu(ordutegia, AGINDU_TARTE_MAX).ok) return gaizki("ordutegi_okerra");

  return {
    ok: true,
    agindua: { releIndizea, mota, piztu: ordutegia.gaituta, ordutegia, mugikorOrdua_s: Number(mugikorOrdua), iraupena_s },
  };
}

// ---------------------------------------------------------------------------
// Mezuak idazten (firmwareko formatu berdinak; probak/datuak/ adibideekin alderatzen dira)
// ---------------------------------------------------------------------------

// gehitu_ordutegia-ren berdina: franjak → tarteak (egunekin), argia → argi_orduak (tarterik gabe).
function ordutegiaIdatzi(o) {
  if (o.mota === "argia") return { gaituta: o.gaituta, mota: "argia", argi_orduak: o.argi_orduak };
  return { gaituta: o.gaituta, mota: "franjak", tarteak: o.tarteak.map((t) => ({ piztu: t.piztu, itzali: t.itzali, egunak: t.egunak })) };
}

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
      id: r.id, izena: r.izena, piztuta: r.piztuta, abisatu_berriz_piztean: r.abisatu_berriz_piztean,
      ordutegia: ordutegiaIdatzi(r.ordutegia),
      gaur: r.gaur.map((g) => ({ piztu: g.piztu, itzali: g.itzali })),
      tenporizadorea: r.tenporizadorea === null ? null
        : { amaiera_s: r.tenporizadorea.amaiera_s, piztuta: r.tenporizadorea.piztuta, ondoren: r.tenporizadorea.ondoren },
    })),
    sentsoreak: d.sentsoreak.map((s) => ({ id: s.id, izena: s.izena, balioa: s.balioa, unitatea: s.unitatea })),
  });
}

// Gaia kanpotik dator: firmwareak bezala, ASCII inprimagarria eta ≤ GAI_MAX_BYTE ez bada, null idazten da.
function gaiaSegurua(gaia) {
  return typeof gaia === "string" && gaia.length <= GAI_MAX_BYTE && /^[\x20-\x7e]*$/.test(gaia) && !/["\\]/.test(gaia);
}

/** gertaerak: [{ordua_s, abiaraztea, piztuta_s, mota, xehetasuna, iraupena_s}] zaharrenetik berrienera → JSON lerro bakarra. */
export function erregistroaTestua(gertaerak) {
  return JSON.stringify({
    bertsioa: JSON_BERTSIOA,
    gertaerak: gertaerak.map((g) => ({
      ordua_s: g.ordua_s, abiaraztea: g.abiaraztea, piztuta_s: g.piztuta_s, mota: g.mota, xehetasuna: g.xehetasuna, iraupena_s: g.iraupena_s,
      kopurua: g.kopurua ?? 1, // firmwareak etenak biltzen ditu; simulagailuak ez du etenik sortzen
    })),
  });
}

export function erantzunaTestua(gaia, errorea) {
  return JSON.stringify({ bertsioa: JSON_BERTSIOA, gaia: gaiaSegurua(gaia) ? gaia : null, errorea });
}

// ---------------------------------------------------------------------------
// «gaur»: gaurko leihoak (gaurko_leihoak-en berdina, eguzkiaren ordu finkoekin)
// ---------------------------------------------------------------------------
const dataFormatua = new Intl.DateTimeFormat("en-GB", { timeZone: ORDU_ZONA, year: "numeric", month: "numeric", day: "numeric" });
const minutuetara = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const hhmmra = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// Asteko eguna ordu lokalean: 0 = astelehena ... 6 = igandea (egunak-ren 0. posizioa)
function astekoEguna(orain_s) {
  const p = Object.fromEntries(dataFormatua.formatToParts(new Date(orain_s * 1000)).map((x) => [x.type, Number(x.value)]));
  return (new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() + 6) % 7;
}

/** → [{piztu: "HH:MM", itzali: "HH:MM"}]. Ordurik gabe (orain_s null) edo desgaituta → []. */
export function gaurkoLeihoak(ordutegia, orain_s) {
  if (orain_s === null || !ordutegia.gaituta) return [];
  if (ordutegia.mota === "argia") {
    // [max(00:00, sarrera - argi orduak), irteera], irteera baino lehenago hasten bada bakarrik
    const piztu = Math.max(0, EGUZKI_SARRERA_MIN - minutuetara(ordutegia.argi_orduak));
    return piztu < EGUZKI_IRTEERA_MIN ? [{ piztu: hhmmra(piztu), itzali: hhmmra(EGUZKI_IRTEERA_MIN) }] : [];
  }
  const gaur = astekoEguna(orain_s);
  const atzo = (gaur + 6) % 7;
  // Atzo hasi eta gauerdia zeharkatzen dutenen buztana, eta gero gaur hasten direnak (firmwareko ordena)
  const buztanak = ordutegia.tarteak.filter((t) => t.egunak[atzo] === "1" && t.itzali < t.piztu)
    .map((t) => ({ piztu: "00:00", itzali: t.itzali }));
  const gaurkoak = ordutegia.tarteak.filter((t) => t.egunak[gaur] === "1").map((t) => ({ piztu: t.piztu, itzali: t.itzali }));
  return [...buztanak, ...gaurkoak];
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
    // tenp: null | { amaiera_s, piztuta (tenporizadoreak ezarritakoa), aurreko_piztuta (amaitzean itzuliko dena) }
    releak: RELEAK.map((r) => ({
      id: r.id, izena: r.izena, piztuta: r.lehenetsia_piztuta, abisatu_berriz_piztean: r.abisatu_berriz_piztean,
      ordutegia: { gaituta: false, mota: "franjak", tarteak: [] }, tenp: null,
    })),
    gertaerak: [{ ordua_s: Math.floor(hasiera_ms / 1000), abiaraztea: 1, piztuta_s: 0, mota: "abiaraztea", xehetasuna: 1, iraupena_s: 0 }],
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
    const gaurOrdua_s = s.ordurikBadago ? orain_s : null;
    return {
      ordua_s: s.ordurikBadago ? orain_s : null,
      ntp_s: s.ordurikBadago ? s.ntp_s : null,
      piztuta_s: Math.floor((orain_ms() - hasiera_ms) / 1000),
      eten_laburrak: 0,
      biltegi_errorea: false,
      tarte_max: AGINDU_TARTE_MAX,
      releak: s.releak.map((r) => ({
        id: r.id, izena: r.izena, piztuta: r.piztuta, abisatu_berriz_piztean: r.abisatu_berriz_piztean,
        ordutegia: r.ordutegia,
        gaur: gaurkoLeihoak(r.ordutegia, gaurOrdua_s),
        // ondoren: ordutegia ez da simulatzen, beraz amaitzean «aurreko» egoerara itzuliko da
        tenporizadorea: r.tenp === null ? null : { amaiera_s: r.tenp.amaiera_s, piztuta: r.tenp.piztuta, ondoren: r.tenp.aurreko_piztuta },
      })),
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

  async function erregistroaBidali() {
    try {
      await argitaratu(GAIA_ERREGISTROA, erregistroaTestua(s.gertaerak), true);
    } catch (e) {
      log(`erregistroa ez da bidali: ${e.message}`);
    }
  }

  function gertaeraGehitu(mota, xehetasuna, iraupena_s) {
    s.gertaerak.push({
      ordua_s: s.ordurikBadago ? Math.floor(orain_ms() / 1000) : null, abiaraztea: 1,
      piztuta_s: Math.floor((orain_ms() - hasiera_ms) / 1000), mota, xehetasuna, iraupena_s,
    });
    if (s.gertaerak.length > ERREGISTRO_LUZERA) s.gertaerak.shift();
  }

  // Firmwareko tenporizadorea_ebaluatu-ren AMAITU: aurreko egoerara itzultzen da eta tenporizadorea desagertzen da.
  function tenporizadoreaAmaitu(rele) {
    rele.piztuta = rele.tenp.aurreko_piztuta;
    rele.tenp = null;
    gertaeraGehitu("tenporizadorea_amaitu", s.releak.indexOf(rele), 0);
    log(`tenporizadorea amaitu da: ${rele.id}`);
  }

  async function aginduaAplikatu(agindua, orain_s) {
    const rele = s.releak[agindua.releIndizea];
    if (agindua.mota === "ordutegia") {
      rele.ordutegia = agindua.ordutegia; // tenporizadorea martxan badago ere: ordutegia gordetzen da, baina ez du eragiten amaitu arte
    } else if (agindua.iraupena_s > 0) {
      // tenporizadorea_hasi: jada aktibo bazegoan, lehenengoaren «aurreko» egoera mantentzen da
      const aurreko_piztuta = rele.tenp === null ? rele.piztuta : rele.tenp.aurreko_piztuta;
      rele.tenp = { amaiera_s: orain_s + agindua.iraupena_s, piztuta: agindua.piztu, aurreko_piztuta };
      rele.piztuta = agindua.piztu;
      gertaeraGehitu("tenporizadorea_hasi", agindua.releIndizea, agindua.iraupena_s);
    } else {
      // Firmwarean bezala: benetako aldaketak bakarrik apuntatzen dira (tenporizadorea kentzea ere bada)
      if (rele.tenp !== null || rele.piztuta !== agindua.piztu) {
        gertaeraGehitu(agindua.piztu ? "eskuz_piztu" : "eskuz_itzali", agindua.releIndizea, 0);
      }
      rele.tenp = null; // eskuzko agindu batek tenporizadorea bertan behera uzten du
      rele.piztuta = agindua.piztu;
    }
    log(`agindua aplikatuta: ${rele.id} ${agindua.mota}${agindua.iraupena_s > 0 ? ` ${agindua.iraupena_s} s` : ""}`);
    await erregistroaBidali();
    await egoeraBidali(); // egoera azkena: erregistroak eragin duen aldaketa egoerak baieztatzen du
  }

  c.on("message", (gaia, karga) => {
    const edukia = new TextDecoder("latin1").decode(karga); // karaktere bat = byte bat
    const orain_s = s.ordurikBadago ? Math.floor(orain_ms() / 1000) : null;
    const emaitza = aginduaIrakurri(gaia, edukia, orain_s);
    log(`jasota ${gaia}: ${edukia}`);
    if (!emaitza.ok) return void erantzunaBidali(gaia, emaitza.errorea);
    const denboragailua = setTimeout(() => {
      zainak.delete(denboragailua);
      aginduaAplikatu(emaitza.agindua, orain_s);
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
      await argitaratu(GAIA_ERREGISTROA, erregistroaTestua(s.gertaerak), true);
      await egoeraBidali();
      prestOndo(simulagailua);
    } catch (e) {
      prestGaizki(e);
      log(`hasierako argitalpenak huts egin dute: ${e.message}`);
    }
  });

  egoeraDenboragailua = setInterval(egoeraBidali, EGOERA_TARTEA_MS);
  // Tenporizadoreen amaiera: ordua badago eta amaiera_s pasa bada (firmwarean bezala, ordurik gabe ez da ezer egiten)
  const amaieraDenboragailua = setInterval(async () => {
    if (!s.ordurikBadago) return;
    const orain_s = Math.floor(orain_ms() / 1000);
    const amaitzekoak = s.releak.filter((r) => r.tenp !== null && orain_s >= r.tenp.amaiera_s);
    if (amaitzekoak.length === 0) return;
    amaitzekoak.forEach(tenporizadoreaAmaitu);
    await erregistroaBidali();
    await egoeraBidali(); // egoera azkena: erregistroak eragin duen aldaketa egoerak baieztatzen du
  }, TENPORIZADORE_TARTEA_MS);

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
    deskonektatuZakar() { clearInterval(egoeraDenboragailua); clearInterval(amaieraDenboragailua); c.end(true); },
    /** Probetarako: tenporizadorea orain amaitzen du (60 s baino gutxiago itxaron gabe). Ez badago, RangeError. */
    tenporizadoreaAmaitu(releId) {
      const rele = s.releak.find((r) => r.id === releId);
      if (rele === undefined || rele.tenp === null) throw new RangeError(`${releId}: ez dago tenporizadorerik martxan`);
      tenporizadoreaAmaitu(rele);
      return erregistroaBidali().then(egoeraBidali);
    },
    /** Itxi duintasunez (DISCONNECT bidalita: LWT ez da argitaratzen) eta denboragailuak garbitu. */
    async itxi() {
      clearInterval(egoeraDenboragailua);
      clearInterval(amaieraDenboragailua);
      for (const z of zainak) clearTimeout(z);
      zainak.clear();
      await new Promise((ondo) => c.end(false, {}, ondo));
    },
  };
  return simulagailua;
}
