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

export const JSON_BERTSIOA = 2; // firmwareko JSON_BERTSIOA; beste zenbaki bat badator, ez da irakurtzen
export const AGINDU_MUGA_MS = 10000; // agindu bat baieztatzeko denbora; gero «baieztapenik ez»
export const FRESKO_MAX_S = 150; // egoera 60 s-ro bidaltzen da: bi bidalketa galdu arte ez da zaharra
export const AGINDU_TARTE_MAX = 4; // firmwareko ORDUTEGI_TARTE_MAX: agindu batean 4 tarte gehienez
export const AGINDU_MAX_BYTE = 128; // firmwareko AGINDU_MAX_BYTE: luzeagoa bada, firmwareak baztertzen du
export const TENPORIZADORE_MIN_S = 60; // firmwareko TENPORIZADORE_MIN_S / _MAX_S (1 min .. 24 h)
export const TENPORIZADORE_MAX_S = 86400;
export const ERLOJU_ZUZENKETA_S = 125; // firmwareak ±120 s onartzen du (mugikorraren eta ESP32-ren erlojuak); +5 s tartea

const EGUN_MINUTUAK = 24 * 60;
const ASTE_MINUTUAK = 7 * EGUN_MINUTUAK; // asteko zirkuluaren luzera: 10 080 min
const EGUNAK_FORMATUA = /^[01]{7}$/; // astelehena lehenengo; «1111100» = astelehena-ostirala
const EGUN_GUZTIAK = "1111111";
const ARGI_MIN_MIN = 60; // firmwareko ARGI_MIN_MIN / ARGI_MAX_MIN: 01:00 .. 20:00
const ARGI_MAX_MIN = 1200;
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
    eskatu(typeof r.abisatu_berriz_piztean === "boolean", `rele ${r.id}: abisatu_berriz_piztean egia/gezurra izan behar da`);
    const o = r.ordutegia;
    eskatu(o !== null && typeof o === "object", `rele ${r.id}: ordutegia falta da`);
    eskatu(typeof o.gaituta === "boolean", `rele ${r.id}: gaituta egia/gezurra izan behar da`);
    if (o.mota === "argia") {
      // Firmwareak ez du «tarteak» idazten argian; hutsik badator ere onartzen da.
      eskatu(typeof o.argi_orduak === "string" && ORDU_FORMATUA.test(o.argi_orduak), `rele ${r.id}: argi_orduak ez da HH:MM`);
      eskatu(o.tarteak === undefined || (Array.isArray(o.tarteak) && o.tarteak.length === 0),
        `rele ${r.id}: argia denean ez da tarterik egon behar`);
    } else {
      eskatu(o.mota === "franjak", `rele ${r.id}: ordutegiaren mota ezezaguna: ${JSON.stringify(o.mota)}`);
      eskatu(Array.isArray(o.tarteak), `rele ${r.id}: tarteak zerrenda izan behar da`);
      for (const t of o.tarteak) {
        eskatu(t !== null && typeof t === "object" && ORDU_FORMATUA.test(t.piztu) && ORDU_FORMATUA.test(t.itzali),
          `rele ${r.id}: tarte baten ordua ez da HH:MM`);
        eskatu(typeof t.egunak === "string" && EGUNAK_FORMATUA.test(t.egunak), `rele ${r.id}: tarte baten egunak ez dira 7 zifra 0/1`);
      }
    }
    eskatu(Array.isArray(r.gaur), `rele ${r.id}: gaur zerrenda izan behar da`);
    for (const g of r.gaur) {
      eskatu(g !== null && typeof g === "object" && ORDU_FORMATUA.test(g.piztu) && ORDU_FORMATUA.test(g.itzali),
        `rele ${r.id}: gaur-eko tarte baten ordua ez da HH:MM`);
    }
    // Gauerdian amaitzen den tarte batekin (20:00–00:00), firmwareak atzoko buztan hutsa ere bidaltzen du: {00:00, 00:00}.
    // Ez da tarte bat; utziz gero, «egun osoa piztuta» dirudi eta app-ak hesia piztea eskaintzen zuen (segurtasun-berrikuspena).
    r.gaur = r.gaur.filter((g) => g.piztu !== g.itzali);
    const tenp = r.tenporizadorea;
    eskatu(tenp !== undefined, `rele ${r.id}: tenporizadorea falta da`);
    if (tenp !== null) {
      eskatu(typeof tenp === "object" && osoa(tenp.amaiera_s) && typeof tenp.piztuta === "boolean" && typeof tenp.ondoren === "boolean",
        `rele ${r.id}: tenporizadorea gaizki dago (amaiera_s osoa; piztuta eta ondoren egia/gezurra)`);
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
    // Bildutako etenak (firmware berria); ez badago, 1
    eskatu(g.kopurua === undefined || (osoa(g.kopurua) && g.kopurua >= 1), "gertaera: kopurua 1 edo gehiago izan behar da");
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
 * ordutegia: { gaituta, mota?: 'franjak' | 'argia', tarteak, argi_orduak? }; mota gabe = franjak.
 * Tarte bakoitzak 'egunak' izan dezake («1111100», astelehena lehenengo); gabe = egun guztiak.
 * tartea = tarte txarraren indizea (-1 = zerrenda osoa).
 * eremua: 'gaituta' | 'tarteak' | 'piztu' | 'itzali' | 'egunak' | 'argi_orduak'.
 */
export function ordutegiaBalidatu(ordutegia, tarteMax) {
  const gaizki = (tartea, eremua, errorea) => ({ ok: false, tartea, eremua, errorea });
  if (ordutegia === null || typeof ordutegia !== "object") return gaizki(-1, "tarteak", "Ordutegia falta da");
  if (typeof ordutegia.gaituta !== "boolean") return gaizki(-1, "gaituta", "Aukeratu gaituta edo ez");
  const mota = ordutegia.mota ?? "franjak";

  if (mota === "argia") {
    const min = minutuetara(ordutegia.argi_orduak);
    if (min === null || min < ARGI_MIN_MIN || min > ARGI_MAX_MIN) {
      return gaizki(-1, "argi_orduak", "Argi orduak HH:MM izan behar du, 01:00 eta 20:00 artean");
    }
    if (ordutegia.tarteak !== undefined && (!Array.isArray(ordutegia.tarteak) || ordutegia.tarteak.length > 0)) {
      return gaizki(-1, "tarteak", "Argi moduak ez du tarterik onartzen");
    }
    return { ok: true };
  }
  if (mota !== "franjak") return gaizki(-1, "tarteak", "Ordutegiaren mota ezezaguna");
  if (!Array.isArray(ordutegia.tarteak)) return gaizki(-1, "tarteak", "Tarteen zerrenda falta da");
  if (ordutegia.tarteak.length > tarteMax) return gaizki(-1, "tarteak", `Gehienez ${tarteMax} tarte`);

  const astekoak = []; // tarte bakoitza: asteko tarte itxien zerrenda [{ hasiera, amaiera }]
  for (const [i, t] of ordutegia.tarteak.entries()) {
    const piztu = minutuetara(t?.piztu);
    const itzali = minutuetara(t?.itzali);
    if (piztu === null) return gaizki(i, "piztu", "Ordua HH:MM izan behar da (adib. 07:00)");
    if (itzali === null) return gaizki(i, "itzali", "Ordua HH:MM izan behar da (adib. 21:30)");
    if (piztu === itzali) return gaizki(i, "itzali", "Pizteko eta itzaltzeko orduak ezin dira berdinak izan");
    const egunak = t.egunak ?? EGUN_GUZTIAK;
    if (typeof egunak !== "string" || !EGUNAK_FORMATUA.test(egunak)) {
      return gaizki(i, "egunak", "Egunak 7 zifra izan behar dira, 0/1 (astelehena lehenengo)");
    }
    if (egunak === "0000000") return gaizki(i, "egunak", "Aukeratu egun bat gutxienez");
    // Gauerdia gurutzatzen duen tartean (22:00-06:00) itzali < piztu; moduluarekin luzera zuzena ateratzen da.
    const luzera = (itzali - piztu + EGUN_MINUTUAK) % EGUN_MINUTUAK;
    astekoak.push([...egunak].flatMap((c, eguna) =>
      c === "1" ? [{ hasiera: eguna * EGUN_MINUTUAK + piztu, amaiera: eguna * EGUN_MINUTUAK + piztu + luzera }] : []));
  }

  // Asteko zirkuluan (10 080 min) tarteak itxiak dira: elkar ukitzea ere gaizki dago (firmwarearen berdina).
  // Amaiera astea pasa dezake: zirkuluaren buelta bat gora/behera mugituta ere begiratzen da.
  const gainjarri = (x, y) => [-1, 0, 1].some((buelta) =>
    x.hasiera <= y.amaiera + buelta * ASTE_MINUTUAK && y.hasiera + buelta * ASTE_MINUTUAK <= x.amaiera);
  for (let j = 1; j < astekoak.length; j++) {
    for (let i = 0; i < j; i++) {
      if (astekoak[i].some((x) => astekoak[j].some((y) => gainjarri(x, y)))) {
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

/** → { gaia, edukia: "<0|1> <segundoak>[ <iraupena_s>]", atxikia: false }. iraupena_s > 0: tenporizadorea (60..86400 s). */
export function releAgindua(releId, piztu, orain_ms, iraupena_s = 0) {
  releIdEgiaztatu(releId);
  orainEgiaztatu(orain_ms);
  if (iraupena_s !== 0 && !(Number.isInteger(iraupena_s) && iraupena_s >= TENPORIZADORE_MIN_S && iraupena_s <= TENPORIZADORE_MAX_S)) {
    throw new RangeError(`iraupena_s ${TENPORIZADORE_MIN_S} eta ${TENPORIZADORE_MAX_S} artean egon behar da`);
  }
  return {
    gaia: AGINDU_AURREKARIA + releId + AGINDU_EGOERA_ATZIZKIA,
    edukia: `${piztu ? 1 : 0} ${segundoak(orain_ms)}${iraupena_s > 0 ? ` ${iraupena_s}` : ""}`,
    atxikia: false,
  };
}

/**
 * → { gaia, edukia, atxikia: false } | { ok: false, tartea, eremua, errorea }
 * edukia: franjak "<0|1> <s> HH:MM-HH:MM[/ddddddd] ..." («/» egun guztiak ez badira bakarrik); argia "<0|1> <s> AHH:MM".
 */
export function ordutegiAgindua(releId, ordutegia, orain_ms) {
  releIdEgiaztatu(releId);
  orainEgiaztatu(orain_ms);
  const balidazioa = ordutegiaBalidatu(ordutegia, AGINDU_TARTE_MAX);
  if (!balidazioa.ok) return balidazioa;
  const zatiak = [ordutegia.gaituta ? "1" : "0", String(segundoak(orain_ms))];
  if (ordutegia.mota === "argia") zatiak.push(`A${ordutegia.argi_orduak}`);
  else {
    for (const t of ordutegia.tarteak) {
      const egunak = t.egunak ?? EGUN_GUZTIAK;
      zatiak.push(`${t.piztu}-${t.itzali}${egunak === EGUN_GUZTIAK ? "" : `/${egunak}`}`);
    }
  }
  const edukia = zatiak.join(" ");
  if (edukia.length > AGINDU_MAX_BYTE) { // 4 tarterekin 92 byte baino ez; babes bat da
    return { ok: false, tartea: -1, eremua: "tarteak", errorea: `Agindua luzeegia (${AGINDU_MAX_BYTE} byte gehienez)` };
  }
  return { gaia: AGINDU_AURREKARIA + releId + AGINDU_ORDUTEGIA_ATZIZKIA, edukia, atxikia: false };
}

// ---------------------------------------------------------------------------
// Zain dauden aginduak
// ---------------------------------------------------------------------------

const tarteakBerdinak = (a, b) => a.length === b.length && a.every((t, i) =>
  t.piztu === b[i].piztu && t.itzali === b[i].itzali && (t.egunak ?? EGUN_GUZTIAK) === (b[i].egunak ?? EGUN_GUZTIAK));

// Ordutegi bera? mota, gaituta eta (franjak: tarteak egunekin | argia: argi_orduak)
export function ordutegiBera(egoerakoa, eskatua) {
  const mota = eskatua.mota ?? "franjak";
  if (egoerakoa.mota !== mota || egoerakoa.gaituta !== eskatua.gaituta) return false;
  return mota === "argia"
    ? egoerakoa.argi_orduak === eskatua.argi_orduak
    : tarteakBerdinak(egoerakoa.tarteak, eskatua.tarteak);
}

// Tenporizadorea bera? piztuta bera eta amaiera = bidalita + iraupena, erlojuen aldea barne. Eta bidaltzean zegoena
// (z.aurreko_amaiera_s) EZ: bestela, amaiera antzeko tenporizadore zahar batek agindu galdu bat baieztatuko luke (Codex).
function tenporizadoreaBera(rele, z) {
  const t = rele.tenporizadorea;
  return t !== null && t !== undefined && t.piztuta === z.piztu
    && t.amaiera_s !== z.aurreko_amaiera_s
    && Math.abs(t.amaiera_s - (z.bidalita_ms / 1000 + z.iraupena_s)) <= ERLOJU_ZUZENKETA_S;
}

/**
 * zainak: [{ releId, bidalita_ms, piztu }]  (egoera-agindua)
 *      edo [{ releId, bidalita_ms, piztu, iraupena_s }]  (tenporizadore-agindua)
 *      edo [{ releId, bidalita_ms, ordutegia: { gaituta, mota?, tarteak | argi_orduak } }]  (ordutegi-agindua).
 * Baieztatua: egoera berriak rele hori eskatutako egoeran (edo ordutegian, edo tenporizadorearekin) erakusten du.
 * Agortua: ≥ AGINDU_MUGA_MS pasa dira baieztatu gabe (9 999 ms-tan oraindik zain; 10 000-n agortua).
 * Muga: egoera zaharrak ere baieztatzen du, baina eskatutakoa lehendik ere hala bazegoan ez dago ezer aldatzeko.
 */
export function zainDaudenakEguneratu(zainak, egoera, orain_ms) {
  const emaitza = { zainak: [], baieztatuak: [], agortuak: [] };
  for (const z of zainak) {
    const rele = egoera.releak.find((r) => r.id === z.releId);
    let baieztatua = false;
    if (rele !== undefined) {
      if (z.ordutegia) baieztatua = ordutegiBera(rele.ordutegia, z.ordutegia);
      else if (z.iraupena_s !== undefined) baieztatua = tenporizadoreaBera(rele, z);
      else baieztatua = rele.piztuta === z.piztu;
    }
    if (baieztatua) emaitza.baieztatuak.push(z);
    // Adin negatiboa (erlojua atzera): agortutzat, bestela «zain» geratuko litzateke betiko.
    else if (orain_ms - z.bidalita_ms >= AGINDU_MUGA_MS || orain_ms < z.bidalita_ms) emaitza.agortuak.push(z);
    else emaitza.zainak.push(z);
  }
  return emaitza;
}

// ---------------------------------------------------------------------------
// Aginduen baimena: interruptoreak, ordutegi-editoreak eta JARVIS-ek funtzio hauek berak erabiltzen dituzte;
// beraz, JARVIS-ek ezin du aplikazioak ezin duena egin. Ez dute ezer bidaltzen: ez dago DOMrik ez sarerik.
// ---------------------------------------------------------------------------

// ikuspegia = { egoera | null, freskoa, linean, zainak }. Hiru lehen egiaztapenak berdinak dira bi aginduentzat.
// ordutegiaDa: zain dagoen agindua ordutegi-agindua den (bi motak ez dira elkar blokeatzen).
// Itxura txarreko ikuspegia edo id-a (adib. JARVIS-etik): itxita huts egiten du, salbuespenik gabe (Codex-en berrikuspena).
function oinarrizkoBaimena(ikuspegia, releId, ordutegiaDa) {
  const { egoera, freskoa, linean, zainak } = ikuspegia ?? {};
  if (!egoera || !Array.isArray(egoera.releak) || !freskoa || !linean || !Array.isArray(zainak)) return "ezezaguna";
  // id-aren formatua ere bai: ordutegiAgindua-k salbuespena jaurtiko luke, eta ordutegiaBidali-k ez du harrapatzen
  if (typeof releId !== "string" || !RELE_ID_FORMATUA.test(releId) || !egoera.releak.some((r) => r.id === releId)) {
    return "rele_ezezaguna";
  }
  if (zainak.some((z) => z.releId === releId && Boolean(z.ordutegia) === ordutegiaDa)) return "zain";
  return null;
}

// ordua_s osoa ez bada (null, edo undefined itxura txarreko ikuspegian), gailuak ez du ordurik
const ordurikGabe = (egoera) => !Number.isInteger(egoera.ordua_s);

/** → { ok: true } | { ok: false, arrazoia: 'ezezaguna' | 'rele_ezezaguna' | 'zain' | 'piztu' | 'iraupena' | 'ordurik_ez' } */
export function releAldaketaBaimenduta(ikuspegia, releId, piztu, iraupena_s) {
  const arrazoia = oinarrizkoBaimena(ikuspegia, releId, false);
  if (arrazoia) return { ok: false, arrazoia };
  // releAgindua-k «piztu ? 1 : 0» idazten du: "false" testuak PIZTU bidaliko luke
  if (typeof piztu !== "boolean") return { ok: false, arrazoia: "piztu" };
  if (iraupena_s !== 0 && !(Number.isInteger(iraupena_s) && iraupena_s >= TENPORIZADORE_MIN_S && iraupena_s <= TENPORIZADORE_MAX_S)) {
    return { ok: false, arrazoia: "iraupena" };
  }
  // H1 (firmwarea, mezuak.cpp): ordurik gabe «piztu» bakarrik onartzen da, tenporizadorerik gabe
  if (ordurikGabe(ikuspegia.egoera) && !(piztu === true && iraupena_s === 0)) return { ok: false, arrazoia: "ordurik_ez" };
  return { ok: true };
}

/** → { ok: true } | { ok: false, arrazoia: 'ezezaguna' | 'rele_ezezaguna' | 'zain' | 'ordurik_ez' } */
export function ordutegiAldaketaBaimenduta(ikuspegia, releId) {
  const arrazoia = oinarrizkoBaimena(ikuspegia, releId, true);
  if (arrazoia) return { ok: false, arrazoia };
  // Firmwareak ordutegi guztiak baztertzen ditu ordurik gabe, «gaituta» ere (mezuak.cpp)
  if (ordurikGabe(ikuspegia.egoera)) return { ok: false, arrazoia: "ordurik_ez" };
  return { ok: true };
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
