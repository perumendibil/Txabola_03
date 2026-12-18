// docs/logika.mjs: aplikazioaren logika, ezer bisualik gabe (DOM, localStorage eta sarerik ez).
// Nabigatzailean eta Node-n berdin dabil. Probak: probak/logika.test.mjs
// Kontratua (gaiak, formatuak): PLAN.md, «El contrato MQTT». Gaiak src/konfigurazioa.h-ren berdinak dira.

// ---------------------------------------------------------------------------
// Konstanteak
// ---------------------------------------------------------------------------
export const GAI_AURREKARIA = "txabola/";
export const GAIA_EGOERA = "txabola/egoera";
export const GAIA_KONEKTATUTA = "txabola/konektatuta";
export const GAIA_ERREGISTROA = "txabola/erregistroa";
export const GAIA_ERANTZUNA = "txabola/erantzuna";
export const AGINDU_AURREKARIA = "txabola/agindua/"; // + <rele_id> + atzizkia
export const AGINDU_EGOERA_ATZIZKIA = "/egoera";
export const AGINDU_ORDUTEGIA_ATZIZKIA = "/ordutegia";

export const JSON_BERTSIOA = 1; // firmwareko JSON_BERTSIOA; beste zenbaki bat badator, ez da irakurtzen
export const AGINDU_MUGA_MS = 10000; // agindu bat baieztatzeko denbora; gero «baieztapenik ez»
export const FRESKO_MAX_S = 150; // egoera 60 s-ro bidaltzen da: bi bidalketa galdu arte ez da zaharra
export const AGINDU_TARTE_MAX = 4; // firmwareko ORDUTEGI_TARTE_MAX: agindu batean 4 tarte gehienez (60 byte)

const EGUN_MINUTUAK = 24 * 60;
// «HH:MM» zorrotza: bi digitu, 00-23 eta 00-59 (firmwareko sscanf-ek ez du «7:00» onartzen)
const ORDU_FORMATUA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const RELE_ID_FORMATUA = /^[a-z0-9_]{1,12}$/; // konfigurazioa.h-ko static_assert-en berdina

// ---------------------------------------------------------------------------
// Mezuak irakurtzen: zorrotz. Barruan EdukiOkerra jaurtitzen da; kanpoan {ok, datuak|errorea}.
// ---------------------------------------------------------------------------
class EdukiOkerra extends Error {}

function eskatu(baldintza, mezua) {
  if (!baldintza) throw new EdukiOkerra(mezua);
}
const osoa = (x) => Number.isInteger(x);
const osoaEdoNull = (x) => x === null || Number.isInteger(x);
const testua = (x) => typeof x === "string";

// Hasierako bilbea: JSON, objektua eta bertsioa. Gero `egiaztatu(datuak)` eremuak begiratzen ditu.
function irakurri(edukia, egiaztatu) {
  try {
    const datuak = JSON.parse(edukia);
    eskatu(datuak !== null && typeof datuak === "object" && !Array.isArray(datuak), "JSON ez da objektu bat");
    eskatu(datuak.bertsioa === JSON_BERTSIOA, `bertsio ezezaguna: ${JSON.stringify(datuak.bertsioa)}`);
    egiaztatu(datuak);
    return { ok: true, datuak };
  } catch (e) {
    if (e instanceof EdukiOkerra) return { ok: false, errorea: e.message };
    if (e instanceof SyntaxError) return { ok: false, errorea: "JSON hautsia" };
    throw e; // gure akatsa da, ez mezuarena: ez dugu ezkutatu nahi
  }
}

function egoeraEgiaztatu(d) {
  eskatu(osoaEdoNull(d.ordua_s), "ordua_s: zenbakia edo null izan behar da");
  eskatu(osoaEdoNull(d.ntp_s), "ntp_s: zenbakia edo null izan behar da");
  eskatu(osoa(d.piztuta_s), "piztuta_s: osoa izan behar da");
  eskatu(osoa(d.eten_laburrak), "eten_laburrak: osoa izan behar da");
  eskatu(typeof d.biltegi_errorea === "boolean", "biltegi_errorea: egia/gezurra izan behar da");
  eskatu(osoa(d.tarte_max), "tarte_max: osoa izan behar da");
  eskatu(Array.isArray(d.releak), "releak: zerrenda izan behar da");
  for (const r of d.releak) {
    eskatu(r !== null && typeof r === "object", "rele bat ez da objektu bat");
    eskatu(testua(r.id) && testua(r.izena), "rele bat: id edo izena falta da");
    eskatu(typeof r.piztuta === "boolean", `rele ${r.id}: piztuta egia/gezurra izan behar da`);
    const o = r.ordutegia;
    eskatu(o !== null && typeof o === "object", `rele ${r.id}: ordutegia falta da`);
    eskatu(typeof o.gaituta === "boolean", `rele ${r.id}: gaituta egia/gezurra izan behar da`);
    eskatu(Array.isArray(o.tarteak), `rele ${r.id}: tarteak zerrenda izan behar da`);
    for (const t of o.tarteak) {
      eskatu(t !== null && typeof t === "object" && ORDU_FORMATUA.test(t.piztu) && ORDU_FORMATUA.test(t.itzali),
        `rele ${r.id}: tarte baten ordua ez da HH:MM`);
    }
  }
  eskatu(Array.isArray(d.sentsoreak), "sentsoreak: zerrenda izan behar da");
  for (const s of d.sentsoreak) {
    eskatu(s !== null && typeof s === "object", "sentsore bat ez da objektu bat");
    eskatu(testua(s.id) && testua(s.izena) && testua(s.unitatea), "sentsore bat: id, izena edo unitatea falta da");
    eskatu(s.balioa === null || (typeof s.balioa === "number" && Number.isFinite(s.balioa)),
      `sentsore ${s.id}: balioa zenbakia edo null izan behar da`);
  }
}

function erregistroaEgiaztatu(d) {
  eskatu(Array.isArray(d.gertaerak), "gertaerak: zerrenda izan behar da");
  for (const g of d.gertaerak) {
    eskatu(g !== null && typeof g === "object", "gertaera bat ez da objektu bat");
    eskatu(osoaEdoNull(g.ordua_s), "gertaera: ordua_s zenbakia edo null izan behar da");
    eskatu(osoa(g.abiaraztea) && osoa(g.piztuta_s) && osoa(g.xehetasuna) && osoa(g.iraupena_s),
      "gertaera: abiaraztea, piztuta_s, xehetasuna edo iraupena_s ez da osoa");
    // mota ezezaguna onartzen da: firmwareak mota berriak gehitu ditzake
    eskatu(testua(g.mota), "gertaera: mota testua izan behar da");
  }
}

function erantzunaEgiaztatu(d) {
  eskatu(d.gaia === null || testua(d.gaia), "gaia: testua edo null izan behar da");
  eskatu(testua(d.errorea), "errorea: testua izan behar da");
}

/** testua → { ok: true, datuak } | { ok: false, errorea } */
export const egoeraIrakurri = (t) => irakurri(t, egoeraEgiaztatu);
export const erregistroaIrakurri = (t) => irakurri(t, erregistroaEgiaztatu);
export const erantzunaIrakurri = (t) => irakurri(t, erantzunaEgiaztatu);

// ---------------------------------------------------------------------------
// Egoeraren freskotasuna eta releen erakusketa
// ---------------------------------------------------------------------------

/** Freskoa: ESP32-ren orduak ≤ FRESKO_MAX_S, edo zuzenean (ez atxikia) iritsi da duela ≤ FRESKO_MAX_S. */
export function egoeraFreskoa(egoera, atxikia, jasoa_ms, orain_ms) {
  // Ordua bi norabidetan neurtzen da (Math.abs): mugikorraren erlojua apur bat aurreratuta egon daiteke.
  if (egoera.ordua_s !== null && Math.abs(orain_ms / 1000 - egoera.ordua_s) <= FRESKO_MAX_S) return true;
  // Adin negatiboa = mugikorraren erlojua atzera joan da: ezin da jakin, beraz ez da freskoa.
  const adina_ms = orain_ms - jasoa_ms;
  return !atxikia && adina_ms >= 0 && adina_ms <= FRESKO_MAX_S * 1000;
}

/** 'piztuta' | 'itzalita' | 'ezezaguna'. Piztuta bakarrik ESP32-k baieztatzen duenean. */
export function releErakusteko(egoera, freskoa, gailuaKonektatuta, releId) {
  if (!freskoa || !gailuaKonektatuta) return "ezezaguna";
  const rele = egoera.releak.find((r) => r.id === releId);
  if (!rele) return "ezezaguna";
  return rele.piztuta ? "piztuta" : "itzalita";
}

// ---------------------------------------------------------------------------
// Ordutegiaren balidazioa (firmwareko ordutegia_baliozkoa-ren berdina)
// ---------------------------------------------------------------------------

function minutuetara(testuOrdua) {
  const m = ORDU_FORMATUA.exec(testuOrdua);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * { ok: true } | { ok: false, tartea, eremua, errorea }
 * tartea = tarte txarraren indizea (-1 = zerrenda osoa). eremua: 'gaituta' | 'tarteak' | 'piztu' | 'itzali'.
 */
export function ordutegiaBalidatu(ordutegia, tarteMax) {
  const gaizki = (tartea, eremua, errorea) => ({ ok: false, tartea, eremua, errorea });
  if (ordutegia === null || typeof ordutegia !== "object") return gaizki(-1, "tarteak", "Ordutegia falta da");
  if (typeof ordutegia.gaituta !== "boolean") return gaizki(-1, "gaituta", "Aukeratu gaituta edo ez");
  if (!Array.isArray(ordutegia.tarteak)) return gaizki(-1, "tarteak", "Tarteen zerrenda falta da");
  if (ordutegia.tarteak.length > tarteMax) return gaizki(-1, "tarteak", `Gehienez ${tarteMax} tarte`);

  const tarteak = []; // { hasiera_min, luzera_min }
  for (const [i, t] of ordutegia.tarteak.entries()) {
    const piztu = minutuetara(t?.piztu);
    const itzali = minutuetara(t?.itzali);
    if (piztu === null) return gaizki(i, "piztu", "Ordua HH:MM izan behar da (adib. 07:00)");
    if (itzali === null) return gaizki(i, "itzali", "Ordua HH:MM izan behar da (adib. 21:30)");
    if (piztu === itzali) return gaizki(i, "itzali", "Pizteko eta itzaltzeko orduak ezin dira berdinak izan");
    // Gauerdia gurutzatzen duen tartean (22:00-06:00) itzali < piztu; moduluarekin luzera zuzena ateratzen da.
    tarteak.push({ hasiera_min: piztu, luzera_min: (itzali - piztu + EGUN_MINUTUAK) % EGUN_MINUTUAK });
  }

  // Egunaren zirkuluan, tarte bakoitza [hasiera, hasiera+luzera] da, itxia: elkar ukitzea ere gaizki dago.
  const barruan = (a, b) => (b.hasiera_min - a.hasiera_min + EGUN_MINUTUAK) % EGUN_MINUTUAK <= a.luzera_min;
  for (let j = 1; j < tarteak.length; j++) {
    for (let i = 0; i < j; i++) {
      if (barruan(tarteak[i], tarteak[j]) || barruan(tarteak[j], tarteak[i])) {
        return gaizki(j, "piztu", `Tarte hau ${i + 1}. tartearekin gainjartzen edo ukitzen da`);
      }
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Aginduak (testua firmwareak irakurtzen duenaren berdina; ez dira inoiz atxikiak)
// ---------------------------------------------------------------------------

const segundoak = (orain_ms) => Math.floor(orain_ms / 1000);

function releIdEgiaztatu(releId) {
  if (typeof releId !== "string" || !RELE_ID_FORMATUA.test(releId)) throw new RangeError("rele id okerra");
}
function orainEgiaztatu(orain_ms) {
  if (!Number.isFinite(orain_ms)) throw new RangeError("orain_ms ez da zenbakia");
}

/** → { gaia, edukia: "<0|1> <segundoak>", atxikia: false } */
export function releAgindua(releId, piztu, orain_ms) {
  releIdEgiaztatu(releId);
  orainEgiaztatu(orain_ms);
  return {
    gaia: AGINDU_AURREKARIA + releId + AGINDU_EGOERA_ATZIZKIA,
    edukia: `${piztu ? 1 : 0} ${segundoak(orain_ms)}`,
    atxikia: false,
  };
}

/** → { gaia, edukia: "<0|1> <segundoak> HH:MM-HH:MM ...", atxikia: false } | { ok: false, tartea, eremua, errorea } */
export function ordutegiAgindua(releId, ordutegia, orain_ms) {
  releIdEgiaztatu(releId);
  orainEgiaztatu(orain_ms);
  const balidazioa = ordutegiaBalidatu(ordutegia, AGINDU_TARTE_MAX);
  if (!balidazioa.ok) return balidazioa;
  const zatiak = [ordutegia.gaituta ? "1" : "0", String(segundoak(orain_ms))];
  for (const t of ordutegia.tarteak) zatiak.push(`${t.piztu}-${t.itzali}`);
  return {
    gaia: AGINDU_AURREKARIA + releId + AGINDU_ORDUTEGIA_ATZIZKIA,
    edukia: zatiak.join(" "),
    atxikia: false,
  };
}

// ---------------------------------------------------------------------------
// Zain dauden aginduak
// ---------------------------------------------------------------------------

const tarteakBerdinak = (a, b) =>
  a.length === b.length && a.every((t, i) => t.piztu === b[i].piztu && t.itzali === b[i].itzali);

/**
 * zainak: [{ releId, bidalita_ms, piztu }]  (egoera-agindua)
 *      edo [{ releId, bidalita_ms, ordutegia: { gaituta, tarteak } }]  (ordutegi-agindua).
 * Baieztatua: egoera berriak rele hori eskatutako egoeran (edo ordutegian) erakusten du.
 * Agortua: ≥ AGINDU_MUGA_MS pasa dira baieztatu gabe (9 999 ms-tan oraindik zain; 10 000-n agortua).
 * Muga: egoera zaharrak ere baieztatzen du, baina eskatutakoa lehendik ere hala bazegoan ez dago ezer aldatzeko.
 */
export function zainDaudenakEguneratu(zainak, egoera, orain_ms) {
  const emaitza = { zainak: [], baieztatuak: [], agortuak: [] };
  for (const z of zainak) {
    const rele = egoera.releak.find((r) => r.id === z.releId);
    const baieztatua = rele !== undefined && (z.ordutegia
      ? rele.ordutegia.gaituta === z.ordutegia.gaituta && tarteakBerdinak(rele.ordutegia.tarteak, z.ordutegia.tarteak)
      : rele.piztuta === z.piztu);
    if (baieztatua) emaitza.baieztatuak.push(z);
    // Adin negatiboa (erlojua atzera): agortutzat, bestela «zain» geratuko litzateke betiko.
    else if (orain_ms - z.bidalita_ms >= AGINDU_MUGA_MS || orain_ms < z.bidalita_ms) emaitza.agortuak.push(z);
    else emaitza.zainak.push(z);
  }
  return emaitza;
}

// ---------------------------------------------------------------------------
// Saioa (formularioko eremuak; gordetzea docs/sarea.mjs-ena da)
// ---------------------------------------------------------------------------

/** { ok: true } | { ok: false, eremua, errorea } */
export function saioaBalidatu(saioa) {
  if (typeof saioa?.erabiltzailea !== "string" || saioa.erabiltzailea.trim() === "") {
    return { ok: false, eremua: "erabiltzailea", errorea: "Idatzi erabiltzailea" };
  }
  // Pasahitza ez da «trim» egiten: zuriuneak pasahitzaren parte izan daitezke.
  if (typeof saioa.pasahitza !== "string" || saioa.pasahitza === "") {
    return { ok: false, eremua: "pasahitza", errorea: "Idatzi pasahitza" };
  }
  return { ok: true };
}
