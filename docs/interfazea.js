// docs/interfazea.js: aplikazioaren bi pantailak (saioa hasi eta panela) eta DOMa.
// Arauak docs/logika.mjs-n, sarea docs/sarea.mjs-n eta testuak docs/aurkezpena.mjs-n daude; hemen ez dago araurik.
// Brokerretik datorren guztia (izenak, gaiak, testuak) textContent-ekin sartzen da, inoiz ez HTML gisa:
// pasahitza mugikorrean dago eta HTML txertatu bat irakurtzeko gai litzateke.
import {
  GAIA_EGOERA, GAIA_KONEKTATUTA, GAIA_ERREGISTROA, GAIA_ERANTZUNA, AGINDU_AURREKARIA, AGINDU_TARTE_MAX,
  egoeraIrakurri, erregistroaIrakurri, erantzunaIrakurri, egoeraFreskoa, releErakusteko,
  ordutegiaBalidatu, releAgindua, ordutegiAgindua, zainDaudenakEguneratu, saioaBalidatu,
  TENPORIZADORE_MIN_S, TENPORIZADORE_MAX_S, releAldaketaBaimenduta, ordutegiAldaketaBaimenduta,
} from "./logika.mjs";
import { BROKER_URL, konektatu, argitaratu, deskonektatu, saioaGorde, saioaKargatu, saioaAhaztu, azkenEgoeraGorde, azkenEgoeraKargatu } from "./sarea.mjs";
import {
  EGUN_MINUTUAK, ordutegiLaburpena, zirriborroaErakusteko, zirriborroaAldatuta, ordutegiakAldatuBehar,
  leihoZatiak, tenporizadoreTartea, gaurkoLeihoak, txabolakoOrdua, TXABOLA_ZONA, tenporizadoreTestua, EGUN_LABURDURAK, EGUN_IZENAK,
  iraupenaTestua, duelaTestua, zenbakiaTestua,
  gertaeraTestua, ERANTZUN_TESTUAK, estimazioTestua, egoeraXehetasuna,
} from "./aurkezpena.mjs";
import { jarvisHasi } from "./jarvis-pantaila.js";

const ARRAKASTA_MEZUA_MS = 5000; // «Ordutegia gordeta» bezalako mezuak zenbat irauten duten
const UKITZE_BIKOITZA_MS = 600;    // agertu berri den «Orain piztu/itzali» botoiak ez du lehenago jaramonik egiten

const BEGIRATZEN_MS = 4000;        // irekitzean edo eten labur batean, «ez dakigu» eta alertak erakutsi aurretik

const $ = (id) => document.getElementById(id);

// Aplikazioaren egoera osoa. marraztu()-k hemendik bakarrik irakurtzen du.
const app = {
  belaunaldia: 0,            // konexio bakoitzak berea: konexio zaharraren deiak ez nahasteko
  bezeroa: null,
  saioa: null,
  saioaGordeta: false,
  konexioa: "deskonektatuta",
  konexioXehetasuna: "",
  gailua: null,              // "1" linean | "0" lineaz kanpo | null ez dakigu (txabola/konektatuta)
  egoera: null,
  egoeraAtxikia: true,
  egoeraJasoa_ms: 0,
  egoeraErrorea: "",
  azkenEgoera: azkenEgoeraKargatu(), // aurreko saiokoa: gailuaren berririk iritsi arte marrazteko bakarrik, inoiz ez aginduetarako
  ezDakigunetik_ms: null,    // noiztik ez dakigun erreleen egoera; null: badakigu
  erlojuAldea_ms: null,      // gailuaren erlojua − mugikorrarena; zuzenean (ez atxikia) jasotako egoeretatik bakarrik
  erregistroa: null,
  zainak: [],                // bidalitako aginduak, baieztapenaren zain (logika.mjs: zainDaudenakEguneratu)
  baztertua: null,           // gailuak baztertutako azken agindua: { releId, ordutegia, errorea, noiz_ms }
  mezuak: new Map(),         // releId → { mota: "errorea" | "isila", testua, iraungi_ms? }
  editoreMezuak: new Map(),  // releId → { mota, testua }
  ordutegiGalderak: new Set(), // releId: hemendik gordetako ordutegi berria; errelea orain aldatu ala ez galdetzeko
  txartelak: new Map(),      // releId → txartelaren elementuak eta zirriborroa
  txartelenGakoa: "",
};

// ---------------------------------------------------------------------------
// Brokerra eta saioa
// ---------------------------------------------------------------------------

function brokerUrla() {
  // Proba lokalean bakarrik (probak/broker_lokala.mjs): GitHub Pages-en «?broker=» esteka batek
  // gordetako pasahitza beste broker batera bidaliko luke.
  // Eta orduan ere broker lokal bat bakarrik (ws://localhost edo 127.0.0.1): beste edozein helbide arrotza izan daiteke.
  const lokala = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const parametroa = new URLSearchParams(location.search).get("broker");
  if (lokala && parametroa && /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?$/.test(parametroa)) return parametroa;
  return BROKER_URL;
}

function konexioaHasi(saioa) {
  if (app.bezeroa) deskonektatu(app.bezeroa);
  const belaunaldia = ++app.belaunaldia;
  Object.assign(app, {
    saioa, saioaGordeta: false, gailua: null, egoera: null, egoeraErrorea: "", erregistroa: null, zainak: [],
  });
  app.mezuak.clear();
  app.editoreMezuak.clear();
  app.bezeroa = konektatu(brokerUrla(), saioa.erabiltzailea, saioa.pasahitza, {
    mezua: (gaia, testua, atxikia) => { if (belaunaldia === app.belaunaldia) mezuaJaso(gaia, testua, atxikia); },
    konexioa: (egoera, xehetasuna) => { if (belaunaldia === app.belaunaldia) konexioaAldatu(egoera, xehetasuna); },
  });
}

function konexioaAldatu(egoera, xehetasuna) {
  app.konexioa = egoera;
  app.konexioXehetasuna = xehetasuna;
  // Konexioa galtzean gailuaren presentzia ez dakigu: berriz konektatzean, atxikitako «konektatuta» iritsi arte
  // etengailuak itxita (bestela, une batez, egoera zaharrarekin agindu bat bidal liteke).
  if (egoera !== "konektatuta") app.gailua = null;
  if (egoera === "konektatuta" && !app.saioaGordeta) {
    // Brokerrak onartu ondoren bakarrik gordetzen da: pasahitz txar bat ez da mugikorrean geratzen.
    app.saioaGordeta = true;
    try {
      saioaGorde(app.saioa);
    } catch (e) {
      console.warn("saioa ez da gorde:", e.message); // nabigatzailearen modu pribatua: hurrengoan berriz sartu beharko da
    }
    panelaErakutsi();
  } else if (egoera === "baimenik_ez") {
    const erabiltzailea = app.saioa?.erabiltzailea ?? "";
    saioaAhaztu();
    irten();
    sarreraErakutsi({ erabiltzailea, pasahitza: "Erabiltzailea edo pasahitza ez da zuzena." });
    return;
  } else if (!$("sarrera").hidden) {
    // Oraindik sartu gabe: zer gertatzen den formularioaren azpian
    $("sarrera-botoia").disabled = egoera === "konektatzen";
    sarreraEgoera(egoera === "konektatzen" ? "Konektatzen…"
      : egoera === "errorea" ? xehetasuna
        : "Ezin da zerbitzarira konektatu. Berriz saiatzen…", egoera === "errorea");
  }
  marraztu();
}

function irten() {
  app.belaunaldia++;
  if (app.bezeroa) deskonektatu(app.bezeroa);
  app.bezeroa = null;
  app.konexioa = "deskonektatuta";
  app.azkenEgoera = null;
  $("itzali-galdera").close();
}

// ---------------------------------------------------------------------------
// Mezuak (brokerretik)
// ---------------------------------------------------------------------------

function mezuaJaso(gaia, testua, atxikia) {
  if (gaia === GAIA_EGOERA) {
    const e = egoeraIrakurri(testua);
    if (e.ok) {
      app.egoera = e.datuak;
      app.egoeraAtxikia = atxikia;
      app.egoeraJasoa_ms = Date.now();
      app.egoeraErrorea = "";
      azkenEgoeraGorde(testua);
      // Atxikia ez denean bakarrik: atxikiak minutu bat izan dezake eta erlojuen aldea faltsutuko luke
      if (!atxikia && e.datuak.ordua_s !== null) app.erlojuAldea_ms = e.datuak.ordua_s * 1000 - app.egoeraJasoa_ms;
      // Egoera berriak agintzen du: «ez du baieztatu» mezuak ez dira gehiago egiazkoak (agindua beranduago bete bada ere)
      for (const [id, m] of app.mezuak) if (m.agortua) app.mezuak.delete(id);
      zainakEguneratu();
    } else {
      app.egoeraErrorea = e.errorea;
      console.warn("egoera ezin da irakurri:", e.errorea);
    }
  } else if (gaia === GAIA_KONEKTATUTA) {
    app.gailua = testua === "1" || testua === "0" ? testua : null;
  } else if (gaia === GAIA_ERREGISTROA) {
    const e = erregistroaIrakurri(testua);
    if (e.ok) app.erregistroa = e.datuak;
    else console.warn("erregistroa ezin da irakurri:", e.errorea);
  } else if (gaia === GAIA_ERANTZUNA) {
    const e = erantzunaIrakurri(testua);
    if (e.ok) erantzunaKudeatu(e.datuak);
    else console.warn("erantzuna ezin da irakurri:", e.errorea);
  }
  marraztu();
}

// Gailuak agindu bat baztertu du. Erantzuna familiako mugikor guztiei iristen zaie: gurea ez bada, ez ikusi.
function erantzunaKudeatu({ gaia, errorea }) {
  if (typeof gaia !== "string" || !gaia.startsWith(AGINDU_AURREKARIA)) return;
  const [releId, mota] = gaia.slice(AGINDU_AURREKARIA.length).split("/");
  const ordutegia = mota === "ordutegia";
  const zaina = app.zainak.find((z) => z.releId === releId && Boolean(z.ordutegia) === ordutegia);
  if (!zaina) return;
  app.zainak = app.zainak.filter((z) => z !== zaina);
  app.baztertua = { releId, ordutegia, errorea, noiz_ms: Date.now() }; // JARVIS-ek arrazoia esan dezan
  const testua = ERANTZUN_TESTUAK[errorea] ?? `Gailuak agindua baztertu du (${errorea}).`;
  if (ordutegia) app.editoreMezuak.set(releId, { mota: "errorea", testua });
  else app.mezuak.set(releId, { mota: "errorea", testua });
}

function zainakEguneratu() {
  const orain = Date.now();
  // Agindua bidali ONDOREN jasotako egoerak bakarrik baieztatzen du; aurrekoarekin, agortu bakarrik egin daiteke.
  // Bestela, lehendik zegoen ordutegi bera gordetzean «gordeta» agertuko litzateke gailuak ezer jaso gabe.
  const egoera = app.egoera ?? { releak: [] };
  const berriarekin = app.zainak.filter((z) => app.egoera && app.egoeraJasoa_ms >= z.bidalita_ms);
  const a = zainDaudenakEguneratu(berriarekin, egoera, orain);
  const b = zainDaudenakEguneratu(app.zainak.filter((z) => !berriarekin.includes(z)), { releak: [] }, orain);
  const zainak = [...a.zainak, ...b.zainak];
  const baieztatuak = [...a.baieztatuak, ...b.baieztatuak];
  const agortuak = [...a.agortuak, ...b.agortuak];
  app.zainak = zainak;
  for (const z of baieztatuak) {
    if (z.ordutegia) {
      app.editoreMezuak.delete(z.releId);
      const t = app.txartelak.get(z.releId);
      if (t) { t.editorea.open = false; t.zirriborroa = null; }
      if (z.orainGaldetu) app.ordutegiGalderak.add(z.releId);
      app.mezuak.set(z.releId, { mota: "isila", testua: "Ordutegia gordeta.", iraungi_ms: orain + ARRAKASTA_MEZUA_MS });
    } else if (z.iraupena_s) {
      const t = app.txartelak.get(z.releId);
      if (t) t.tenpPanela.open = false;
      app.mezuak.set(z.releId, { mota: "isila", testua: "Tenporizadorea martxan.", iraungi_ms: orain + ARRAKASTA_MEZUA_MS });
    } else {
      app.mezuak.delete(z.releId);
    }
  }
  for (const z of agortuak) {
    const testua = "Gailuak ez du baieztatu. Begiratu linean dagoen eta saiatu berriro.";
    if (z.ordutegia) app.editoreMezuak.set(z.releId, { mota: "errorea", testua });
    else app.mezuak.set(z.releId, { mota: "errorea", testua, agortua: true });
  }
  for (const [id, m] of app.mezuak) if (m.iraungi_ms && m.iraungi_ms <= orain) app.mezuak.delete(id);
}

// ---------------------------------------------------------------------------
// Aginduak (gailura)
// ---------------------------------------------------------------------------

const gailuaLinean = () => app.konexioa === "konektatuta" && app.gailua === "1";

function bidalketaErrorea(err) {
  return err?.message === "baimenik ez"
    ? "Erabiltzaile honek ezin du agindurik bidali."
    : "Ezin izan da bidali: konexiorik ez. Saiatu berriro.";
}

// Aginduak bidaltzen dituzten bi funtzioak (releAldatu eta ordutegiaBidali) baimen-funtzioetatik pasatzen dira:
// interruptoreak, editoreak eta JARVIS-ek berdin.
// Baimenak behar duena (logika.mjs: ikuspegia). Marrazketak segundoro eguneratzen du «freskoa»: hemen berriz kalkulatzen da.
function ikuspegia() {
  const freskoa = app.egoera ? egoeraFreskoa(app.egoera, app.egoeraAtxikia, app.egoeraJasoa_ms, Date.now()) : false;
  return { egoera: app.egoera, erregistroa: app.erregistroa, freskoa, linean: gailuaLinean(), zainak: app.zainak, baztertua: app.baztertua };
}

// iraupena_s > 0: tenporizadorea (egoera hori denbora horretan, gero aurrekora). 0: agindu arrunta (tenporizadorea bertan behera).
// → true brokerrak agindua onartu badu; false bestela (arrazoia txartelean).
async function releAldatu(releId, piztu, iraupena_s = 0) {
  if (!releAldaketaBaimenduta(ikuspegia(), releId, piztu, iraupena_s).ok) { marraztu(); return false; }
  const lehengoa = app.egoera.releak.find((r) => r.id === releId)?.tenporizadorea?.amaiera_s ?? null;
  const zaina = { releId, bidalita_ms: Date.now(), piztu, ...(iraupena_s > 0 ? { iraupena_s, aurreko_amaiera_s: lehengoa } : {}) };
  let agindua;
  try {
    agindua = releAgindua(releId, piztu, zaina.bidalita_ms, iraupena_s);
  } catch (e) {
    app.mezuak.set(releId, { mota: "errorea", testua: `Errele honen izena ez da zuzena (${e.message}).` });
    marraztu();
    return false;
  }
  app.zainak.push(zaina);
  app.mezuak.delete(releId);
  marraztu();
  try {
    await argitaratu(app.bezeroa, agindua);
    return true;
  } catch (err) {
    if (!app.zainak.includes(zaina)) return false; // bitartean baieztatu edo agortu da
    app.zainak = app.zainak.filter((z) => z !== zaina);
    app.mezuak.set(releId, { mota: "errorea", testua: bidalketaErrorea(err) });
    marraztu();
    return false;
  }
}

// Editoreak ordutegi-agindua bidaltzeko ezin duenean, editoreko mezua
const ORDUTEGI_ARRAZOIAK = {
  ezezaguna: "Gailua ez dago linean edo datuak zaharrak dira: ordutegia ez litzaioke iritsiko.",
  rele_ezezaguna: "Gailuak ez du errele hori.",
  zain: "Ordutegi bat gordetzen ari da oraindik: itxaron baieztapenera.",
  ordurik_ez: ERANTZUN_TESTUAK.ordurik_ez,
};

// Editorearen DOMik gabeko zatia: ordutegia normalizatu, balidatu, baimena eskatu eta bidali.
// → true brokerrak agindua onartu badu; false bestela (arrazoia app.editoreMezuak-en).
// orainGaldetu: baieztatu ondoren, errelea orain ordutegiarekin bat ez badator, txartelak galdetu dezan (editorea). JARVIS-ek berak galdetzen du.
async function ordutegiaBidali(releId, ordutegia, { orainGaldetu = false } = {}) {
  const tarteMax = Math.min(app.egoera?.tarte_max ?? AGINDU_TARTE_MAX, AGINDU_TARTE_MAX);
  const akatsa = (testua) => { app.editoreMezuak.set(releId, { mota: "errorea", testua }); marraztu(); return false; };
  // Pizteko orduaren arabera ordenatuta bidaltzen da: gailuak ordena berean itzultzen du eta baieztapenak hala konparatzen du.
  const normalizatua = ordutegia?.mota === "argia"
    ? { gaituta: ordutegia.gaituta, mota: "argia", tarteak: [], argi_orduak: ordutegia.argi_orduak }
    : {
      gaituta: ordutegia?.gaituta, mota: "franjak",
      tarteak: Array.isArray(ordutegia?.tarteak)
        ? [...ordutegia.tarteak].map((x) => ({ ...x })).sort((a, b) => String(a.piztu).localeCompare(String(b.piztu)))
        : ordutegia?.tarteak,
    };
  const balidazioa = ordutegiaBalidatu(normalizatua, tarteMax);
  if (!balidazioa.ok) return akatsa(balidazioa.errorea);
  const baimena = ordutegiAldaketaBaimenduta(ikuspegia(), releId);
  if (!baimena.ok) return akatsa(ORDUTEGI_ARRAZOIAK[baimena.arrazoia]);
  const zaina = { releId, bidalita_ms: Date.now(), ordutegia: normalizatua, orainGaldetu };
  const agindua = ordutegiAgindua(releId, normalizatua, zaina.bidalita_ms);
  if (agindua.ok === false) return akatsa(agindua.errorea);
  app.zainak.push(zaina);
  app.editoreMezuak.delete(releId);
  marraztu();
  try {
    await argitaratu(app.bezeroa, agindua);
    return true;
  } catch (err) {
    if (!app.zainak.includes(zaina)) return false;
    app.zainak = app.zainak.filter((z) => z !== zaina);
    return akatsa(bidalketaErrorea(err));
  }
}

// Editorea: zirriborroa ordutegi bihurtu, akatsak tartearen ondoan erakutsi eta ordutegiaBidali-ri eman.
async function ordutegiaGorde(t) {
  const tarteMax = Math.min(app.egoera?.tarte_max ?? AGINDU_TARTE_MAX, AGINDU_TARTE_MAX);
  editoreErroreakGarbitu(t);
  const zirriborroa = t.zirriborroa;
  const ordutegia = zirriborroa.mota === "argia"
    ? { gaituta: zirriborroa.gaituta, mota: "argia", tarteak: [], argi_orduak: zirriborroa.argi_orduak }
    : { gaituta: zirriborroa.gaituta, mota: "franjak", tarteak: zirriborroa.tarteak.map((x) => ({ ...x })) };
  // Franjetan zirriborroa bera, ordenatu gabe: errorearen indizea editoreko lerroarena da (zirriborroak
  // argian franjak gordetzen ditu Franjak-era itzultzeko, baina ez dira bidaltzen).
  const balidazioa = ordutegiaBalidatu(ordutegia, tarteMax);
  if (!balidazioa.ok) { editoreErroreaErakutsi(t, balidazioa); return; }
  await ordutegiaBidali(t.id, ordutegia, { orainGaldetu: true });
}

// ---------------------------------------------------------------------------
// Pantailak
// ---------------------------------------------------------------------------

function sarreraErakutsi({ erabiltzailea = "", pasahitza = "" } = {}) {
  $("aplikazioa").hidden = true;
  $("sarrera").hidden = false;
  const erab = $("erabiltzailea");
  if (erabiltzailea) erab.value = erabiltzailea;
  $("pasahitza").value = "";
  eremuErrorea("erabiltzailea", "");
  eremuErrorea("pasahitza", pasahitza);
  sarreraEgoera("");
  $("sarrera-botoia").disabled = false;
  (erab.value ? $("pasahitza") : erab).focus();
}

function panelaErakutsi() {
  $("sarrera").hidden = true;
  $("aplikazioa").hidden = false;
  marraztu();
}

function eremuErrorea(eremua, testua) {
  const input = $(eremua);
  $(`${eremua}-errorea`).textContent = testua;
  if (testua) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function sarreraEgoera(testua, errorea = false) {
  const p = $("sarrera-egoera");
  p.textContent = testua;
  p.classList.toggle("errorea", errorea);
}

$("sarrera-formularioa").addEventListener("submit", (gertaera) => {
  gertaera.preventDefault();
  const saioa = { erabiltzailea: $("erabiltzailea").value.trim(), pasahitza: $("pasahitza").value };
  eremuErrorea("erabiltzailea", "");
  eremuErrorea("pasahitza", "");
  const balidazioa = saioaBalidatu(saioa);
  if (!balidazioa.ok) {
    eremuErrorea(balidazioa.eremua, balidazioa.errorea);
    $(balidazioa.eremua).focus();
    return;
  }
  $("sarrera-botoia").disabled = true;
  sarreraEgoera("Konektatzen…");
  konexioaHasi(saioa);
});

$("irten").addEventListener("click", () => {
  saioaAhaztu();
  irten();
  sarreraErakutsi();
});

// ---------------------------------------------------------------------------
// Marrazketa. Aldatu dena bakarrik ukitzen da: fokua, irekitako editorea eta idazten ari dena ez dira galtzen.
// ---------------------------------------------------------------------------

function testua(el, t) {
  if (el.textContent !== t) el.textContent = t;
}

function atributua(el, izena, balioa) {
  if (balioa === null || balioa === false) { if (el.hasAttribute(izena)) el.removeAttribute(izena); }
  else if (el.getAttribute(izena) !== String(balioa)) el.setAttribute(izena, balioa === true ? "" : balioa);
}

// Ordu guztiak txabolako ordu-zonan (Europe/Madrid): mugikorra beste nonbait egon daiteke
const ORDU_FORMATUA = new Intl.DateTimeFormat("eu", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TXABOLA_ZONA });
const EGUN_FORMATUA = new Intl.DateTimeFormat("eu", { month: "short", day: "numeric", timeZone: TXABOLA_ZONA });

const KONEXIO_TESTUAK = {
  konektatzen: "Konektatzen…",
  konektatuta: "Konektatuta",
  deskonektatuta: "Konexiorik ez. Berriz saiatzen…",
  baimenik_ez: "Baimenik ez",
};

function marraztu() {
  if ($("aplikazioa").hidden) return;
  const orain = Date.now();
  const egoera = app.egoera;
  const freskoa = egoera ? egoeraFreskoa(egoera, app.egoeraAtxikia, app.egoeraJasoa_ms, orain) : false;
  const linean = gailuaLinean();

  // Goiburua: gailua nola dagoen (aplikazioa konektatuta egotea ez da nahikoa: gailua erorita egon daiteke)
  const [goiMaila, goiTestua] = app.konexioa === "errorea" ? ["txar", `Errorea: ${app.konexioXehetasuna}`]
    : app.konexioa !== "konektatuta" ? [app.konexioa === "konektatzen" ? "zain" : "txar", KONEXIO_TESTUAK[app.konexioa] ?? app.konexioa]
      : app.gailua === "0" ? ["txar", "Gailuak ez du erantzuten"]
        : app.gailua === null || !egoera ? ["zain", "Gailuaren zain…"]
          : freskoa ? ["ondo", "Gailua linean"] : ["txar", "Datu zaharrak"];
  atributua($("konexioa"), "data-egoera", goiMaila);
  testua($("konexioa-testua"), goiTestua);

  // Zergatik ez dakigun erreleen egoera (lehen arrazoia bakarrik): luzea gailuaren atalean, laburra errele bakoitzean
  const adina = egoerarenAdina_s(orain);
  const duela = adina === null ? "noizkoak diren jakin gabe" : duelaTestua(adina);
  const [ezDakigu, ezDakiguLaburra] = app.konexioa !== "konektatuta" ? ["Aplikazioa ez dago konektatuta: begiratu mugikorraren interneta. Aginduak ez lirateke iritsiko.", "Aplikazioa konektatu gabe."]
    : app.gailua === "0" ? ["Gailua lineaz kanpo dago: aginduak ez lirateke iritsiko.", "Gailua lineaz kanpo."]
      : app.gailua === null || !egoera ? ["Gailuaren berririk ez oraindik.", "Gailuaren berririk ez."]
        : !freskoa ? [`Gailuaren azken datuak ${duela} jaso dira.`, `Datu zaharrak (${duela}).`]
          : ["", ""];

  if (!ezDakigu) app.ezDakigunetik_ms = null;
  else app.ezDakigunetik_ms ??= orain;
  const begiratzen = ezDakigu !== "" && app.gailua !== "0" && orain - app.ezDakigunetik_ms < BEGIRATZEN_MS;
  const goikoa = $("goiko-oharra");
  goikoa.hidden = ezDakigu === "" || begiratzen;
  testua(goikoa, ezDakigu + (app.gailua === "0" && adina !== null ? ` Azken datuak: ${duela}.` : ""));

  gailuaMarraztu(egoera, freskoa, adina, orain);
  // Egoerarik gabe (internetik gabe ireki da), aurreko saiokoarekin marrazten dira txartelak: ezezagun, baina estimazioarekin
  releakMarraztu(egoera ?? app.azkenEgoera, freskoa, linean, ezDakiguLaburra, orain, begiratzen);
  itzaliGalderaMarraztu(orain);
  sentsoreakMarraztu(egoera, freskoa);
  gertaerakMarraztu(egoera);
  jarvis.eguneratu();
}

// Egoeraren adina segundotan: zuzenean iritsi bada, jaso zenetik; atxikia bada (konektatzean brokerrak gordeta
// zuena), ESP32-ren ordutik; ordurik ere ez badu, null (ez dakigu). Atxikiak minutu bat izan dezake.
function egoerarenAdina_s(orain) {
  if (!app.egoera) return null;
  if (!app.egoeraAtxikia) return Math.max(0, Math.round((orain - app.egoeraJasoa_ms) / 1000));
  if (app.egoera.ordua_s !== null) return Math.max(0, Math.round(orain / 1000 - app.egoera.ordua_s));
  return null;
}

function gailuaMarraztu(egoera, freskoa, adina, orain) {
  const konektatuta = app.konexioa === "konektatuta";
  testua($("gailua-egoera"), !konektatuta || app.gailua === null ? "Ez dakigu" : app.gailua === "1" ? "Linean" : "Lineaz kanpo");
  atributua($("gailua-egoera"), "data-ohartu", konektatuta && app.gailua === "0");

  // Gailuaren ordua segundoro aurrera: azken balioa + jaso zenetik igarotakoa (gailuaren desfasea mantentzen du,
  // P2 proban mugikorrarekin alderatzeko). Datuak zaharrak badira, ez da aurreratzen: azken balioa bere horretan.
  const ordua = egoera?.ordua_s;
  const gailuOrdua_ms = ordua == null ? null
    : !freskoa ? ordua * 1000
      : app.erlojuAldea_ms !== null ? gailuarenOrain(orain)
        : ordua * 1000 + Math.max(0, orain - app.egoeraJasoa_ms);
  testua($("gailua-ordua"), !egoera ? "—" : gailuOrdua_ms === null ? "Ordurik ez" : ORDU_FORMATUA.format(gailuOrdua_ms));
  atributua($("gailua-ordua"), "data-ohartu", Boolean(egoera) && ordua === null);

  const ntp = egoera?.ntp_s;
  testua($("gailua-ntp"), !egoera ? "—" : ntp === null ? "Ez oraindik"
    : duelaTestua(Math.max(0, Math.round(Date.now() / 1000 - ntp))));
  testua($("gailua-piztuta"), egoera ? iraupenaTestua(egoera.piztuta_s) : "—");
  testua($("gailua-azkena"), !egoera ? ""
    : adina === null ? "Azken datuak: noizkoak diren ez dakigu."
      : `Azken datuak: ${adina < 60 ? `duela ${adina} s` : duelaTestua(adina)}.`);

  const oharrak = [];
  if (app.egoeraErrorea) oharrak.push("Gailuaren mezua ezin da irakurri: agian aplikazioa eguneratu behar da.");
  if (egoera && ordua === null) {
    oharrak.push("Gailuak ez du ordurik: ordua lortu arte ez ditu ordutegiak betetzen, eta piztea bakarrik onartzen du.");
  }
  const oharra = $("gailua-oharra");
  testua(oharra, oharrak.join(" "));
  oharra.hidden = oharrak.length === 0;
  $("biltegi-oharra").hidden = !(egoera?.biltegi_errorea && freskoa);
}

function releakMarraztu(egoera, freskoa, linean, ezDakigu, orain, begiratzen) {
  const edukiontzia = $("releak");
  if (!egoera) {
    if (app.txartelenGakoa !== "hutsik") {
      app.txartelak.clear();
      app.txartelenGakoa = "hutsik";
      const p = document.createElement("p");
      p.className = "oharra oharra--isila";
      p.textContent = "Gailuaren datuen zain. Gailua linean badago, segundo gutxitan agertuko dira erreleak.";
      edukiontzia.replaceChildren(p);
    }
    return;
  }
  const gakoa = egoera.releak.map((r) => r.id).join("\n");
  if (gakoa !== app.txartelenGakoa) {
    app.txartelak.clear();
    edukiontzia.replaceChildren(...egoera.releak.map((r) => {
      const t = txartelaSortu(r.id);
      app.txartelak.set(r.id, t);
      return t.erroa;
    }));
    app.txartelenGakoa = gakoa;
  }
  const tarteMax = Math.min(egoera.tarte_max, AGINDU_TARTE_MAX);
  for (const rele of egoera.releak) {
    txartelaMarraztu(app.txartelak.get(rele.id), rele, releErakusteko(egoera, freskoa, linean, rele.id),
      linean && egoera.ordua_s !== null, ezDakigu || (egoera.ordua_s === null ? "Gailuak ez du ordurik: piztu bakarrik daiteke." : ""),
      tarteMax, orain, linean && egoera.ordua_s === null, begiratzen, egoera);
  }
}

// piztuBakarrik: gailua linean baina ordurik gabe; etengailua itzalita dagoenean bakarrik ireki daiteke (pizteko)
function txartelaMarraztu(t, rele, erakutsi, linean, ezDakigu, tarteMax, orain, piztuBakarrik, begiratzen, egoera) {
  const zaina = app.zainak.find((z) => z.releId === rele.id && !z.ordutegia);
  const mezua = app.mezuak.get(rele.id);

  testua(t.izena, rele.izena);
  atributua(t.erroa, "data-erakutsi", zaina ? "zain" : erakutsi);
  testua(t.egoera, zaina ? (zaina.piztu ? "Pizten…" : "Itzaltzen…")
    : erakutsi === "piztuta" ? "Piztuta" : erakutsi === "itzalita" ? "Itzalita" : begiratzen ? "Begiratzen…" : "Ez dakigu");
  // Berririk gabe: azken egoera, tenporizadorea eta ordutegia kontuan hartuta nola egon beharko litzatekeen (alerta, ez egoera)
  const estimazioa = !zaina && erakutsi === "ezezaguna" && !begiratzen
    ? estimazioTestua(rele, egoera.ordua_s, gailuarenOrain(orain), app.konexioa === "konektatuta" && app.gailua === "0") : "";
  if (t.estimazioa.textContent !== estimazioa) {
    // Esaldiko hitz nagusia (PIZTUTA / ITZALITA) handiago, begi-kolpe batean irakurtzeko
    t.estimazioa.replaceChildren(...estimazioa.split(/(PIZTUTA|ITZALITA)/).map((zatia, i) => {
      if (i !== 1) return zatia;
      const hitza = document.createElement("strong");
      hitza.textContent = zatia;
      return hitza;
    }));
  }
  t.estimazioa.hidden = estimazioa === "";
  // Hesia nola dagoen ez badakigu, estimazioak ez du inor harira hurbildu behar
  t.kontuz.hidden = !(rele.abisatu_berriz_piztean && !zaina && erakutsi === "ezezaguna" && !begiratzen);
  // «Tenporizadorea martxan» bezalako berri onak ez dira «Ez dakigu»-ren ondoan geratzen; erroreak bai
  const mezuTestua = zaina ? "Gailuaren baieztapenaren zain."
    : mezua && (mezua.mota === "errorea" || erakutsi !== "ezezaguna") ? mezua.testua
      : erakutsi === "ezezaguna" || !linean ? (begiratzen || estimazioa ? "" : ezDakigu)
      : egoeraXehetasuna(rele, egoera.releak, app.erregistroa?.gertaerak ?? [], orain);
  testua(t.mezua, mezuTestua);
  atributua(t.mezua, "data-mota", !zaina && mezua?.mota === "errorea" ? "errorea" : null);

  ordutegiGalderaMarraztu(t, rele, !zaina && linean && erakutsi !== "ezezaguna", orain);

  const sakatuta = zaina ? zaina.piztu : erakutsi === "piztuta";
  if (t.etengailua.checked !== sakatuta) t.etengailua.checked = sakatuta;
  t.etengailua.disabled = Boolean(zaina) || erakutsi === "ezezaguna" || !(linean || (piztuBakarrik && erakutsi === "itzalita"));
  atributua(t.etengailuaLabel, "data-zain", Boolean(zaina));

  // Erregela: gailuak baieztatutako ordutegia; editorea irekita badago, zirriborroa (aurrebista, «Gorde gabe»):
  // aktibatu/desaktibatu edo ordu bat aldatzean berehala ikusten da berdea (beteko da) edo marratua (ez da beteko).
  if (t.editorea.open && !t.zirriborroa) zirriborroaHasi(t, rele, tarteMax);
  const zirriborroan = Boolean(t.editorea.open && t.zirriborroa);
  const ordutegia = zirriborroan ? zirriborroaErakusteko(t.zirriborroa) : rele.ordutegia;
  const gordeGabe = zirriborroan && zirriborroaAldatuta(t.zirriborroa, rele.ordutegia);
  // Gaurko leihoak: franjetan app-ak kalkulatzen ditu (firmwareko arau bera; desgaituta ere marraztu ahal izateko);
  // argi orduetan gailuarenak (eguzkiaren orduak berak bakarrik daki).
  const argiaGordeGabe = ordutegia.mota === "argia" && gordeGabe;
  const leihoak = ordutegia.mota === "argia" ? (argiaGordeGabe ? [] : (rele.gaur ?? []))
    : gaurkoLeihoak(ordutegia.tarteak, txabolakoOrdua(orain).eguna);
  // Tenporizadorea gaurko minututan (oraintik amaierara): erregelak ordutegiaren gainean erakusten du
  const tenp = rele.tenporizadorea ?? null;
  const tenpTartea = tenporizadoreTartea(tenp, orain);
  const gakoa = JSON.stringify([ordutegia, gordeGabe, leihoak, rele.gaur, tenpTartea]);
  if (gakoa !== t.ordutegiGakoa) {
    t.ordutegiGakoa = gakoa;
    t.tarteak.replaceChildren(...leihoZatiak(leihoak, { tenp: tenpTartea, gaituta: ordutegia.gaituta }).map(({ ezkerra, zabalera, mota }) => {
      const zatia = document.createElement("div");
      zatia.className = "erregela__tartea";
      zatia.dataset.mota = mota;
      zatia.style.left = `${ezkerra}%`;
      zatia.style.width = `${zabalera}%`;
      return zatia;
    }));
    atributua(t.erregela, "data-itzalita", !ordutegia.gaituta);
    atributua(t.erregela, "data-hutsik", ordutegia.mota !== "argia" && ordutegia.tarteak.length === 0);
    atributua(t.erregela, "data-zirriborroa", gordeGabe);
    testua(t.laburpena, (gordeGabe ? "Gorde gabe. " : "") + ordutegiLaburpena(ordutegia, argiaGordeGabe ? null : (rele.gaur ?? [])));
  }
  // Tenporizadorea: esaldia eta erregelaren behealdeko marra (oraintik amaierara, gaur barruan).
  // Berririk gabe esaldirik ez: «Itzalita 18:30 arte» baieztatutako egoera balitz bezala irakurriko litzateke
  testua(t.tenporizadorea, erakutsi === "ezezaguna" ? "" : tenporizadoreTestua(tenp));
  atributua(t.erregela, "data-tenporizadorea", Boolean(tenp));
  if (tenp) {
    const { hasi, amaitu } = tenpTartea ?? { hasi: 0, amaitu: 0 };   // null: amaiera iritsi da, gailua oraindik ez
    t.tenpZatia.hidden = amaitu <= hasi;
    // Legenda: tarte estua izan daiteke (30 min = erregelaren % 2): zer den eta noiz arte, hitzez
    testua(t.tenpLegenda, `Tenporizadorea: ${ORDU_FORMATUA.format(orain)}–${ORDU_FORMATUA.format(tenp.amaiera_s * 1000)}`);
    t.tenpLegenda.hidden = false;
    atributua(t.tenpLegenda, "data-piztuta", tenp.piztuta);
    t.tenpZatia.style.left = `${(hasi / EGUN_MINUTUAK) * 100}%`;
    t.tenpZatia.style.width = `${(Math.max(0, amaitu - hasi) / EGUN_MINUTUAK) * 100}%`;
    atributua(t.tenpZatia, "data-piztuta", tenp.piztuta);
  } else {
    t.tenpZatia.hidden = true;
    t.tenpLegenda.hidden = true;
  }
  tenporizadorePanelaMarraztu(t, rele, linean && erakutsi !== "ezezaguna" && !zaina, orain);
  if (t.zirriborroa) {
    testua(t.gaitutaTestua, t.zirriborroa.gaituta ? "Ordutegia gaituta" : "Ordutegia desgaituta: ez da beteko");
    atributua(t.formularioa, "data-itzalita", !t.zirriborroa.gaituta);
    const argia = t.zirriborroa.mota === "argia";
    t.franjakAtala.hidden = argia;
    t.argiaAtala.hidden = !argia;
  }
  const gaur = new Date(orain);
  const oraingoa = (txabolakoOrdua(orain).minutuak / EGUN_MINUTUAK) * 100;
  t.orain.style.left = `${oraingoa}%`;
  atributua(t.orain, "data-ertza", oraingoa < 7 ? "ezkerra" : oraingoa > 93 ? "eskuina" : null);
  testua(t.orainOrdua, ORDU_FORMATUA.format(gaur));

  // Editorea
  const ordutegiZaina = app.zainak.find((z) => z.releId === rele.id && z.ordutegia);
  const editoreMezua = app.editoreMezuak.get(rele.id);
  t.eremuak.disabled = Boolean(ordutegiZaina); // gordetzen ari den bitartean ezin da editatu (baieztapenak editorea ixten du)
  testua(t.gorde, ordutegiZaina ? "Gordetzen…" : "Gorde ordutegia");
  // Beste mugikor batek ordutegia aldatu du editorea irekita zegoela. Zirriborroa ukitu gabe badago, berriarekin
  // eguneratzen da; ukituta badago, abisatu (azken gordetzeak agintzen du, PLAN.md).
  if (t.zirriborroa && !ordutegiZaina && JSON.stringify(rele.ordutegia) !== t.oinarria &&
      !zirriborroaAldatuta(t.zirriborroa, JSON.parse(t.oinarria))) {
    zirriborroaHasi(t, rele, tarteMax);
  }
  const besteakAldatua = t.zirriborroa && !ordutegiZaina && JSON.stringify(rele.ordutegia) !== t.oinarria;
  const editoreTestua = ordutegiZaina ? "Gailuaren baieztapenaren zain."
    : editoreMezua?.testua
      ?? (besteakAldatua ? "Ordutegia beste mugikor batetik aldatu da bitartean. «Utzi» berria ikusteko; «Gorde» zurea jartzeko." : "");
  testua(t.editoreEgoera, editoreTestua);
  atributua(t.editoreEgoera, "data-mota",
    !ordutegiZaina && (editoreMezua?.mota === "errorea" || (!editoreMezua && besteakAldatua)) ? "errorea" : null);
  t.tarteMax = tarteMax;
}

// Ordutegi berria gorde da, baina hurrengo mugan hasten da betetzen: errelea orain bestela badago, esan eta aldatzea eskaini.
// Marrazketa bakoitzean berriz kalkulatzen da: errelea aldatzen bada (hemendik edo beste mugikor batetik), galdera desagertzen da.
function ordutegiGalderaMarraztu(t, rele, erakutsiDaiteke, orain) {
  const piztu = erakutsiDaiteke && app.ordutegiGalderak.has(rele.id) ? ordutegiakAldatuBehar(rele, gailuarenOrain(orain)) : null;
  if (erakutsiDaiteke && piztu === null) app.ordutegiGalderak.delete(rele.id);
  if (t.ordGaldera.hidden && piztu !== null) t.ordAgertu_ms = performance.now();
  t.ordGaldera.hidden = piztu === null;
  if (piztu === null) return;
  const hesia = !rele.abisatu_berriz_piztean ? "" : piztu ? " Kontuz: piztean, hesiak korrontea izango du." : " Kontuz: hesia itzalita, abereak atera daitezke. Ez ukitu haria energizadorea eskuz entxufetik kendu gabe.";
  testua(t.ordTestua, `Ordutegi berriaren arabera, orain ${piztu ? "piztuta" : "itzalita"} egon beharko litzateke, baina ${piztu ? "itzalita" : "piztuta"} dago. Aldatzen ez baduzu, horrela jarraituko du ordutegiaren hurrengo ordura arte.${hesia}`);
  testua(t.ordBai, piztu ? "Orain piztu" : "Orain itzali");
  t.ordBai.value = piztu ? "1" : "0"; // botoiak dioena bidaltzen da, ez une horretan berriz kalkulatutakoa
}

// ---------------------------------------------------------------------------
// Hesia itzaltzeko galdera: ukitu bakar batek ez du hesia itzaltzen (abisatu_berriz_piztean duten erreleak)
// ---------------------------------------------------------------------------

let itzalGaldera = null; // irekita dagoenean: { releId, ireki_ms }
const itzaliIraupena = () => Number(document.querySelector("[name=itzali-iraupena]:checked").value); // 0: denborarik gabe

function itzaliGalderaIreki(releId) {
  itzalGaldera = { releId, ireki_ms: performance.now() };
  document.querySelector('[name=itzali-iraupena][value="3600"]').checked = true;
  $("itzali-galdera").showModal();
  $("itzali-utzi").focus();
  marraztu();
}

function itzaliGalderaMarraztu(orain) {
  if (!$("itzali-galdera").open) return;
  const rele = app.egoera?.releak.find((r) => r.id === itzalGaldera.releId);
  // Bitartean beste norbaitek itzali badu edo gailua galdu bada, galderak ez du zentzurik: arrazoia txartelean eta goian dago
  if (!rele?.piztuta || !releAldaketaBaimenduta(ikuspegia(), rele.id, false, 0).ok) { $("itzali-galdera").close(); return; }
  const iraupena_s = itzaliIraupena();
  const noiz = ORDU_FORMATUA.format(gailuarenOrain(orain) + iraupena_s * 1000);
  const ordutegiz = rele.ordutegia.gaituta && (rele.ordutegia.mota === "argia" || rele.ordutegia.tarteak.length > 0);
  testua($("itzali-izenburua"), `Zenbat denboraz itzali ${rele.izena}?`);
  testua($("itzali-mugagabe"), ordutegiz ? "Ordutegiak agindu arte" : "Nik piztu arte");
  testua($("itzali-abisua"), iraupena_s ? berrizPiztukoAbisua(noiz, rele.izena)
    : ordutegiz ? "Kontuz: ordutegiak berriz piztu dezake, eta hesiak korrontea izango du."
      : "Kontuz: ez da berez piztuko, eta abereak atera daitezke.");
  testua($("itzali-bai"), iraupena_s ? `Itzali ${noiz} arte` : "Itzali");
}

for (const r of document.querySelectorAll("[name=itzali-iraupena]")) r.addEventListener("change", marraztu);
$("itzali-utzi").addEventListener("click", () => $("itzali-galdera").close());
$("itzali-bai").addEventListener("click", () => {
  if (performance.now() - itzalGaldera.ireki_ms < UKITZE_BIKOITZA_MS) return;
  $("itzali-galdera").close();
  releAldatu(itzalGaldera.releId, false, itzaliIraupena());
});

// ---------------------------------------------------------------------------
// Erreleko txartela eta ordutegiaren editorea
// ---------------------------------------------------------------------------

function txartelaSortu(id) {
  const erroa = $("rele-txantiloia").content.firstElementChild.cloneNode(true);
  const bilatu = (klasea) => erroa.querySelector(klasea);
  const t = {
    id, erroa,
    izena: bilatu(".rele__izena"),
    egoera: bilatu(".rele__egoera"),
    mezua: bilatu(".rele__mezua"),
    estimazioa: bilatu(".rele__estimazioa"),
    kontuz: bilatu(".rele__kontuz"),
    etengailuaLabel: bilatu(".rele__goia .etengailua"),
    ordGaldera: bilatu(".rele__ordutegi-galdera"),
    ordTestua: bilatu(".rele__ordutegi-testua"),
    ordBai: bilatu(".rele__ordutegi-bai"),
    ordEz: bilatu(".rele__ordutegi-ez"),
    ordAgertu_ms: 0,
    etengailua: bilatu(".rele__etengailua"),
    erregela: bilatu(".erregela"),
    tarteak: bilatu(".erregela__tarteak"),
    orain: bilatu(".erregela__orain"),
    orainOrdua: bilatu(".erregela__orain-ordua"),
    laburpena: bilatu(".erregela__laburpena"),
    editorea: bilatu(".editorea"),
    formularioa: bilatu(".editorea form"),
    eremuak: bilatu(".editorea__eremuak"),
    gaituta: bilatu(".editorea__gaituta"),
    gaitutaTestua: bilatu(".aukera__testua"),
    zerrenda: bilatu(".tarteak"),
    gehitu: bilatu(".editorea__gehitu"),
    errorea: bilatu(".editorea__errorea"),
    gorde: bilatu(".editorea__gorde"),
    utzi: bilatu(".editorea__utzi"),
    editoreEgoera: bilatu(".editorea__egoera"),
    tenporizadorea: bilatu(".rele__tenporizadorea"),
    tenpZatia: bilatu(".erregela__tenporizadorea"),
    tenpLegenda: bilatu(".erregela__tenp-legenda"),
    tenpPanela: bilatu(".tenporizadorea"),
    tenpEkintzak: [...erroa.querySelectorAll(".tenp__ekintza")],
    tenpIraupenak: [...erroa.querySelectorAll(".tenp__iraupena")],
    tenpBesteEremua: bilatu(".tenp__beste-eremua"),
    tenpBeste: bilatu(".tenp__beste"),
    tenpAbisua: bilatu(".tenp__abisua"),
    tenpErrorea: bilatu(".tenp__errorea"),
    tenpHasi: bilatu(".tenp__hasi"),
    moduak: [...erroa.querySelectorAll(".modua")],
    franjakAtala: bilatu(".franjak"),
    argiaAtala: bilatu(".argia"),
    argiOrduak: bilatu(".argia__orduak"),
    ordutegiGakoa: null,
    zirriborroa: null,
    tarteMax: AGINDU_TARTE_MAX,
  };
  // id-ak gailutik datoz (a-z, 0-9, _); atributuetan bakarrik erabiltzen dira, inoiz ez HTML gisa
  t.izena.id = `rele-${id}-izena`;
  t.egoera.id = `rele-${id}-egoera`;
  t.mezua.id = `rele-${id}-mezua`;
  t.etengailua.setAttribute("aria-labelledby", t.izena.id);
  t.etengailua.setAttribute("aria-describedby", `${t.egoera.id} ${t.mezua.id}`);
  t.gaituta.setAttribute("aria-label", "Ordutegia gaituta");
  t.errorea.id = `rele-${id}-editore-errorea`;

  t.etengailua.addEventListener("change", () => {
    const hesia = app.egoera?.releak.find((r) => r.id === id)?.abisatu_berriz_piztean;
    if (t.etengailua.checked || !hesia) return releAldatu(id, t.etengailua.checked);
    t.etengailua.checked = true; // oraindik piztuta dago: galderari erantzun arte ez da ezer bidaltzen
    itzaliGalderaIreki(id);
  });
  // «Gorde» bi aldiz ukitzeak ez dezala agertu berri den botoia sakatu (JARVIS-en BAI_ITXARON_MS bezala)
  t.ordBai.addEventListener("click", () => {
    if (performance.now() - t.ordAgertu_ms >= UKITZE_BIKOITZA_MS) releAldatu(id, t.ordBai.value === "1");
  });
  t.ordEz.addEventListener("click", () => { app.ordutegiGalderak.delete(id); marraztu(); });

  // Tenporizadorea: irrati-taldeek izen bakarra behar dute txartel bakoitzean
  for (const r of t.tenpEkintzak) r.name = `tenp-ekintza-${id}`;
  for (const r of t.tenpIraupenak) r.name = `tenp-iraupena-${id}`;
  const tenpAldatu = () => { testua(t.tenpErrorea, ""); marraztu(); };
  for (const r of [...t.tenpEkintzak, ...t.tenpIraupenak]) r.addEventListener("change", tenpAldatu);
  t.tenpBeste.addEventListener("input", tenpAldatu);
  t.tenpHasi.addEventListener("click", () => {
    const iraupena_s = tenporizadoreIraupena(t);
    if (iraupena_s === null) {
      testua(t.tenpErrorea, "Idatzi minutu kopurua, 1etik 1440ra.");
      t.tenpBeste.focus();
      return;
    }
    releAldatu(id, tenporizadoreEkintza(t), iraupena_s);
  });

  // Ordutegi mota (franjak / argi orduak)
  for (const r of t.moduak) {
    r.name = `modua-${id}`;
    r.addEventListener("change", () => {
      if (!t.zirriborroa || !r.checked) return;
      t.zirriborroa.mota = r.value;
      editoreErroreakGarbitu(t);
      marraztu();
    });
  }
  t.argiOrduak.addEventListener("input", () => {
    if (t.zirriborroa) t.zirriborroa.argi_orduak = t.argiOrduak.value;
    marraztu();
  });

  t.editorea.addEventListener("toggle", () => {
    if (t.editorea.open) {
      const rele = app.egoera?.releak.find((r) => r.id === id);
      if (rele) zirriborroaHasi(t, rele, t.tarteMax);
    } else {
      t.zirriborroa = null;
      app.editoreMezuak.delete(id);
    }
    marraztu();
  });
  t.gaituta.addEventListener("change", () => {
    if (t.zirriborroa) t.zirriborroa.gaituta = t.gaituta.checked;
    marraztu(); // erregela berehala: berdea ↔ marratua
  });
  t.gehitu.addEventListener("click", () => {
    if (!t.zirriborroa || t.zirriborroa.tarteak.length >= t.tarteMax) return;
    t.zirriborroa.tarteak.push({ piztu: "", itzali: "", egunak: "1111111" });
    editoreErroreakGarbitu(t);
    tarteakMarraztu(t);
    marraztu();
    t.zerrenda.lastElementChild?.querySelector(".tartea__piztu")?.focus();
  });
  t.utzi.addEventListener("click", () => {
    t.editorea.open = false; // toggle gertaerak zirriborroa ezabatzen du
  });
  t.formularioa.addEventListener("submit", (gertaera) => {
    gertaera.preventDefault();
    if (t.zirriborroa) ordutegiaGorde(t);
  });
  return t;
}

// Tenporizadore-panela: aukeratutako ekintza eta iraupena (segundotan; null = «beste bat» okerra).
const tenporizadoreEkintza = (t) => t.tenpEkintzak.find((r) => r.checked)?.value === "1";
function tenporizadoreIraupena(t) {
  const aukera = t.tenpIraupenak.find((r) => r.checked)?.value ?? "1800";
  if (aukera !== "beste") return Number(aukera);
  const minutuak = Number(t.tenpBeste.value);
  if (!Number.isInteger(minutuak) || minutuak < 1 || minutuak > 1440) return null;
  return Math.min(TENPORIZADORE_MAX_S, Math.max(TENPORIZADORE_MIN_S, minutuak * 60));
}

// Gailuaren «orain» (ms): mugikorraren erlojua + zuzeneko egoeretatik neurtutako aldea. Oraindik zuzeneko egoerarik
// ez bada, mugikorrarena (biak NTP-z zuzenduta daude): atxikiaren ordua minutu bat atzeratuta egon daiteke.
function gailuarenOrain(orain) {
  return orain + (app.erlojuAldea_ms ?? 0);
}

function tenporizadorePanelaMarraztu(t, rele, bidaliDaiteke, orain) {
  const piztu = tenporizadoreEkintza(t);
  const beste = t.tenpIraupenak.find((r) => r.checked)?.value === "beste";
  t.tenpBesteEremua.hidden = !beste;
  const iraupena_s = tenporizadoreIraupena(t);
  // Amaiera gailuaren erlojuz kalkulatzen da (firmwareak bere orduz jartzen du); mugikorrarena, gailuarena ez badakigu
  const noiz = iraupena_s === null ? "" : ORDU_FORMATUA.format(gailuarenOrain(orain) + iraupena_s * 1000);
  testua(t.tenpHasi, iraupena_s === null ? "Hasi" : `${piztu ? "Piztu" : "Itzali"} ${noiz} arte`);
  t.tenpHasi.disabled = !bidaliDaiteke;
  // Pastorea (abisatu_berriz_piztean) denbora batez itzaltzean: berriz piztu daitekeela, bidali AURRETIK
  const kontuz = rele.abisatu_berriz_piztean && !piztu && iraupena_s !== null;
  t.tenpAbisua.hidden = !kontuz;
  testua(t.tenpAbisua, kontuz ? berrizPiztukoAbisua(noiz, rele.izena) : "");
}

const berrizPiztukoAbisua = (noiz, izena) =>
  `Kontuz: ${noiz}-etan ${izena} berriz piztu daiteke, eta hesiak korrontea izango du. Ez ukitu haria energizadorea eskuz entxufetik kendu gabe.`;

function zirriborroaHasi(t, rele, tarteMax) {
  t.tarteMax = tarteMax;
  t.oinarria = JSON.stringify(rele.ordutegia); // zirriborroa zertatik abiatu zen: beste baten aldaketa antzemateko
  const o = rele.ordutegia;
  t.zirriborroa = {
    gaituta: o.gaituta,
    mota: o.mota ?? "franjak",
    tarteak: (o.tarteak ?? []).map((x) => ({ ...x, egunak: x.egunak ?? "1111111" })),
    argi_orduak: o.argi_orduak ?? "15:00",   // modua aldatzean proposamena: oiloentzat ohikoa 14–16 h
  };
  // hutsik: tarte bat gehitzean gaituta egotea espero da
  if (t.zirriborroa.mota === "franjak" && t.zirriborroa.tarteak.length === 0) t.zirriborroa.gaituta = true;
  t.gaituta.checked = t.zirriborroa.gaituta;
  for (const r of t.moduak) r.checked = r.value === t.zirriborroa.mota;
  t.argiOrduak.value = t.zirriborroa.argi_orduak;
  editoreErroreakGarbitu(t);
  tarteakMarraztu(t);
}

function tarteakMarraztu(t) {
  const zirriborroa = t.zirriborroa;
  const errenkadak = zirriborroa.tarteak.map((tartea, i) => {
    const li = $("tarte-txantiloia").content.firstElementChild.cloneNode(true);
    const piztu = li.querySelector(".tartea__piztu");
    const itzali = li.querySelector(".tartea__itzali");
    const errorea = li.querySelector(".tartea__errorea");
    const kendu = li.querySelector(".tartea__kendu");
    errorea.id = `rele-${t.id}-tartea-${i}-errorea`;
    piztu.value = tartea.piztu;
    itzali.value = tartea.itzali;
    piztu.setAttribute("aria-label", `${i + 1}. tartea: pizteko ordua`);
    itzali.setAttribute("aria-label", `${i + 1}. tartea: itzaltzeko ordua`);
    piztu.setAttribute("aria-describedby", errorea.id);
    itzali.setAttribute("aria-describedby", errorea.id);
    kendu.setAttribute("aria-label", `Kendu ${i + 1}. tartea`);
    const egunak = li.querySelector(".egunak");
    egunak.setAttribute("aria-label", `${i + 1}. tartearen egunak`);
    egunak.replaceChildren(...EGUN_LABURDURAK.map((laburdura, eguna) => {
      const botoia = document.createElement("button");
      botoia.type = "button";
      botoia.className = "eguna";
      botoia.textContent = laburdura;
      botoia.title = EGUN_IZENAK[eguna];            // «Ar» eta «Az» antzekoak dira: izen osoa
      botoia.setAttribute("aria-label", EGUN_IZENAK[eguna]);
      botoia.setAttribute("aria-pressed", String((tartea.egunak ?? "1111111")[eguna] === "1"));
      botoia.addEventListener("click", () => {
        const zaharra = tartea.egunak ?? "1111111";
        tartea.egunak = zaharra.slice(0, eguna) + (zaharra[eguna] === "1" ? "0" : "1") + zaharra.slice(eguna + 1);
        botoia.setAttribute("aria-pressed", String(tartea.egunak[eguna] === "1"));
        marraztu();
      });
      return botoia;
    }));
    piztu.addEventListener("input", () => { tartea.piztu = piztu.value; marraztu(); });
    itzali.addEventListener("input", () => { tartea.itzali = itzali.value; marraztu(); });
    kendu.addEventListener("click", () => {
      zirriborroa.tarteak.splice(i, 1);
      editoreErroreakGarbitu(t);
      tarteakMarraztu(t);
      marraztu();
      const hurrengoa = t.zerrenda.children[Math.min(i, zirriborroa.tarteak.length - 1)];
      (hurrengoa?.querySelector(".tartea__kendu") ?? t.gehitu).focus();
    });
    return li;
  });
  if (errenkadak.length === 0) {
    const li = document.createElement("li");
    li.className = "tarteak__hutsik";
    li.textContent = "Tarterik ez. Gehitu bat ordutegia erabiltzeko.";
    errenkadak.push(li);
  }
  t.zerrenda.replaceChildren(...errenkadak);
  const beteta = zirriborroa.tarteak.length >= t.tarteMax;
  t.gehitu.disabled = beteta;
  testua(t.gehitu, beteta ? `Gehienez ${t.tarteMax} tarte` : "Gehitu tartea");
}

function editoreErroreakGarbitu(t) {
  testua(t.errorea, "");
  for (const input of t.zerrenda.querySelectorAll("input")) input.removeAttribute("aria-invalid");
  for (const p of t.zerrenda.querySelectorAll(".tartea__errorea")) testua(p, "");
}

function editoreErroreaErakutsi(t, balidazioa) {
  const li = balidazioa.tartea >= 0 ? t.zerrenda.children[balidazioa.tartea] : null;
  if (!li) {
    testua(t.errorea, balidazioa.errorea);
    t.gehitu.focus();
    return;
  }
  const input = li.querySelector(balidazioa.eremua === "itzali" ? ".tartea__itzali" : ".tartea__piztu");
  input.setAttribute("aria-invalid", "true");
  testua(li.querySelector(".tartea__errorea"), balidazioa.errorea);
  input.focus();
}

// ---------------------------------------------------------------------------
// Sentsoreak eta gertaerak
// ---------------------------------------------------------------------------

let sentsoreGakoa = "";
function sentsoreakMarraztu(egoera, freskoa) {
  const errenkadak = (egoera?.sentsoreak ?? []).map((s) => [
    s.izena,
    !freskoa ? "—" : s.balioa === null ? "Daturik ez" : `${zenbakiaTestua(s.balioa)} ${s.unitatea}`,
  ]);
  const gakoa = JSON.stringify(errenkadak);
  if (gakoa === sentsoreGakoa) return;
  sentsoreGakoa = gakoa;
  $("sentsoreak").replaceChildren(...errenkadak.map(([izena, balioa]) => {
    const li = document.createElement("li");
    const i = document.createElement("span");
    const b = document.createElement("span");
    i.textContent = izena;
    b.className = "balioa";
    b.textContent = balioa;
    li.append(i, b);
    return li;
  }));
  if (errenkadak.length === 0) {
    const li = document.createElement("li");
    li.textContent = egoera ? "Sentsorerik ez." : "—";
    $("sentsoreak").replaceChildren(li);
  }
}

let gertaeraGakoa = "";
function gertaerakMarraztu(egoera) {
  const gertaerak = app.erregistroa?.gertaerak ?? [];
  const gaurko = EGUN_FORMATUA.format(Date.now());
  const gakoa = JSON.stringify([gertaerak, egoera?.releak.map((r) => r.izena), gaurko]);
  if (gakoa === gertaeraGakoa) return;
  gertaeraGakoa = gakoa;

  const ol = $("gertaerak");
  if (gertaerak.length === 0) {
    const li = document.createElement("li");
    li.className = "gertaerak__hutsik";
    li.textContent = app.erregistroa ? "Gertaerarik ez." : "Gailuaren erregistroaren zain.";
    ol.replaceChildren(li);
    return;
  }
  // Berriena goian
  ol.replaceChildren(...[...gertaerak].reverse().map((g) => {
    const li = document.createElement("li");
    li.className = "gertaera";
    const noiz = document.createElement("span");
    noiz.className = "gertaera__ordua";
    if (g.ordua_s === null) {
      // Ordua lortu aurreko gertaera: abiarazte-zenbakia eta abiaraztetik igarotakoa (PLAN.md)
      noiz.append("Ordurik ez", document.createElement("br"), `#${g.abiaraztea} + ${iraupenaTestua(g.piztuta_s)}`);
    } else {
      const data = new Date(g.ordua_s * 1000);
      const time = document.createElement("time");
      time.dateTime = data.toISOString();
      time.textContent = ORDU_FORMATUA.format(data);
      noiz.append(time);
      const eguna = EGUN_FORMATUA.format(data);
      // Beste urte batekoa (eraztunak hilabeteak iraun ditzake): urtea ere bai
      if (data.getFullYear() !== new Date().getFullYear()) noiz.append(document.createElement("br"), `${eguna}, ${data.getFullYear()}`);
      else if (eguna !== gaurko) noiz.append(document.createElement("br"), eguna);
    }
    const zer = document.createElement("span");
    zer.textContent = gertaeraTestua(g, egoera?.releak ?? []);
    if (g.iraupena_s > 0) {
      const iraupena = document.createElement("span");
      iraupena.className = "gertaera__iraupena";
      iraupena.textContent = ` (${iraupenaTestua(g.iraupena_s)})`;
      zer.append(iraupena);
    }
    li.append(noiz, zer);
    return li;
  }));
}

// ---------------------------------------------------------------------------
// Abiaraztea
// ---------------------------------------------------------------------------

// JARVIS-ek ikuspegia irakurtzen du eta aginduak goiko bi funtzioetatik bakarrik bidaltzen ditu (baimenak barne).
const jarvis = jarvisHasi({ ikuspegia, releAldatu, ordutegiaBidali });

// Segundoro: zain dauden aginduak agortu, «duela X» eguneratu eta «orain» marra mugitu.
setInterval(() => {
  zainakEguneratu();
  marraztu();
}, 1000);

if ("serviceWorker" in navigator &&
    (location.protocol === "https:" || new URLSearchParams(location.search).has("sw"))) {
  // Bertsio berri batek kontrola hartzen duenean, behin berriro kargatu: bestela irekita dagoen orriak bertsio zaharra
  // erabiltzen jarraitzen du. Lehen aldiz instalatzean ez (ez zegoen kontrolatzailerik).
  // Agindu bat baieztapenaren zain edo elkarrizketa bat irekita badago, ez da berehala kargatzen (Codex): app-etik
  // irtetean bai, iritzirik galdu gabe.
  const kontrolatuta = Boolean(navigator.serviceWorker.controller);
  let bertsioBerria = false;
  let birkargatzen = false;
  const lanpetuta = () => app.zainak.length > 0 || Boolean(document.querySelector("dialog[open]"));
  const birkargatu = () => { if (!birkargatzen) { birkargatzen = true; location.reload(); } };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!kontrolatuta) return;
    bertsioBerria = true;
    if (!lanpetuta()) birkargatu();
  });
  document.addEventListener("visibilitychange", () => {
    if (bertsioBerria && document.visibilityState === "hidden") birkargatu();
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((erregistroa) => {
      // iOS-eko app instalatua atzealdetik itzultzean ez da nabigatzen, eta ez du eguneraketarik begiratzen: eskuz
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") erregistroa.update().catch(() => {});
      });
    })
    .catch((e) => console.warn("service worker:", e.message));
  // Zein bertsio dagoen ikusgai (oinean): eguneratu den ala ez jakiteko
  caches.keys()
    .then((gakoak) => { $("bertsioa").textContent = `Bertsioa: ${gakoak.filter((g) => g.startsWith("txabola-")).sort((a, b) => parseInt(a.slice(8), 10) - parseInt(b.slice(8), 10)).pop() ?? "—"}`; })
    .catch(() => {});
}

const gordetakoSaioa = saioaKargatu();
if (gordetakoSaioa) {
  panelaErakutsi();
  konexioaHasi(gordetakoSaioa);
  app.saioaGordeta = true;
} else {
  sarreraErakutsi();
}
