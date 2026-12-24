// docs/jarvis-pantaila.js: JARVIS-en pantaila (laburpen-txartela, txata, ahotsa, gakoa eta «¿Lo hago?» elkarrizketa).
// Hemen ez dago araurik: laburpena laburpena.mjs-k, galderak jarvis.mjs-k eta baimenak logika.mjs-k erabakitzen dituzte.
// Ez du ezer argitaratzen (ez du sarerik inportatzen): agindu bat «Sí» ukitzen denean bakarrik irteten da, interfazeak
// emandako releAldatu/ordutegiaBidali funtzioetatik, interruptoreak eta editoreak erabiltzen dituzten berberak.
// Txateko eta elkarrizketako testu guztiak textContent-ekin sartzen dira: Gemini-ren testua ez da HTML gisa tratatzen.
import { gertaerakLaburtu } from "./laburpena.mjs";
import {
  testuinguruaSortu, laburpenEskaera, laburpenIturria, txatEskaera, erantzunaIrakurri, ekintzaProposatu, laburpenGakoa,
  hesiAbisuarekin, HESI_ABISUA, ZUZENEKO_TRESNAK, iraupenaGaldetuBeharDa, ordutegiJarraipena, iraupenaTestua, datuAsmatuak,
  GEMINI_ERROREAK, LABURPEN_ERROREAK, GALDERA_MAX_KARAKTERE, HISTORIA_MAX_TXANDA,
} from "./jarvis.mjs";
import { geminiDeitu, gakoaGorde, gakoaKargatu, gakoaAhaztu, laburpenaGorde, laburpenaKargatu } from "./gemini.mjs";
import {
  oraingoEgoera, hasierakoMezua, oroimenaKargatu, oroimenaGorde, oharBiziak, oharTestua, oharraEgiaztatu, oharraGehitu, oharErantzuna,
  energizadoreaEntzun, ohikoIraupena, itzaltzeaGogoratu, izenaEs, egoeraEs, handiz, orduaEs, noizEs, norNaiz, oroimenZerrenda,
  txataGorde, txataKargatu, zuzenekoJarraibideak,
} from "./nortasuna.mjs";
import { zuzeneanIreki } from "./zuzenean.mjs";
import { ahotsaBadago, entzun, esan } from "./ahotsa.mjs";
import { releAldaketaBaimenduta, ordutegiAldaketaBaimenduta, ordutegiBera, ERLOJU_ZUZENKETA_S } from "./logika.mjs";
import { TXABOLA_ZONA, ordutegiakAldatuBehar } from "./aurkezpena.mjs";

// PLAN-jarvis.md: laburpena IAri gutxienez 10 minutuko tartearekin eskatzen zaio (kupo librea aurrezteko).
export const LABURPEN_TARTE_MIN_S = 600;
// Galdera ireki eta minutu bat pasa ondoren, «Sí» ukitzeak ez du ezer bidaltzen: egoera zaharra izan daiteke.
export const BAIEZTAPEN_MUGA_MS = 60000;
// Galdera bera agertzen da (Gemini-ren edo ordutegiaren baieztapenaren ondoren): une horretan beste zerbait ukitzen ari zen
// atzamarrak, edo aurreko «Sí»-ren ukitze bikoitzak, ez dezala hesia piztu.
const BAI_ITXARON_MS = 600;
const MEZU_MAX = 60;              // DOMak ez dezan etengabe hazi (txata memorian bakarrik dago)
const JARRAIPEN_MUGA_MS = 15000;  // interfazearen AGINDU_MUGA_MS (10 s) baino gehiago: hark erabaki dezan lehenik
const LABURPEN_ANIMAZIO_MS = 1200; // IAren laburpena iristean, testuak duen sarrera-animazioaren iraupena

const ORDU_FORMATUA = new Intl.DateTimeFormat("eu", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TXABOLA_ZONA });

// Google-k «high demand» (503) maiz ematen du eta segundo batzuetan pasatzen da (iPhone-ko proba): behin bakarrik berriro
const BERRIRO_ITXARON_MS = 1500;
async function geminiBirritan(gakoa, gorputza) {
  const lehena = await geminiDeitu(gakoa, gorputza);
  if (lehena.ok || lehena.errorea !== "zerbitzaria") return lehena;
  await new Promise((ebatzi) => setTimeout(ebatzi, BERRIRO_ITXARON_MS));
  return geminiDeitu(gakoa, gorputza);
}

// logika.mjs-ren baimen-arrazoiak → gaztelaniaz («No se ha enviado: …»)
const BAIMEN_MOTIBOAK = {
  ezezaguna: "el gailua no está en línea o sus datos son viejos",
  rele_ezezaguna: "el gailua ya no tiene ese relé",
  zain: "ya hay una orden de ese relé esperando confirmación",
  ordurik_ez: "el gailua todavía no tiene hora",
  iraupena: "la duración no es válida",
  piztu: "no está claro si hay que encender o apagar",
};

// Gailuak agindua zergatik baztertu duen → gaztelaniaz (aurkezpena.mjs-ren ERANTZUN_TESTUAK-en esanahi bera)
const BAZTERTZE_MOTIBOAK = {
  zaharregia: "la hora de este móvil y la suya no coinciden. Mira que el móvil tenga la hora automática",
  ordurik_ez: "todavía no tiene hora. Espera un minuto y vuelve a pedírmelo",
  ordutegi_okerra: "las franjas del horario no son válidas",
  eduki_okerra: "no ha entendido la orden. Puede que la app o la placa necesiten actualizarse",
  rele_ezezaguna: "no conoce ese aparato",
  gai_ezezaguna: "no conoce esa orden",
};
const AGURRA_ISILIK_MS = 30 * 60 * 1000; // app-a berehala berriz irekitzean, agur bera ez errepikatzeko

const AHOTS_LAGUNTZA = "Puedes usar el micrófono del teclado del iPhone en el campo de texto.";
const AHOTS_ERROREAK = {
  "not-allowed": "No tengo permiso para usar el micrófono: mira los permisos de la app.",
  "service-not-allowed": "No tengo permiso para usar el micrófono: mira los permisos de la app.",
  "no-speech": "No he oído nada.",
  network: "El reconocimiento de voz necesita internet y no lo ha conseguido.",
};

const objektua = (x) => x !== null && typeof x === "object";

/**
 * ikuspegia: () => { egoera, erregistroa, freskoa, linean, zainak } (interfazea.js; JARVIS-ek irakurtzen du, ez du aldatzen).
 * releAldatu / ordutegiaBidali: aginduak bidaltzen dituzten bi funtzioak (itzultzen dute brokerrak onartu duen ala ez).
 * → { eguneratu() }: interfazeak marraztu() bakoitzean deitzen du.
 */
export function jarvisHasi({ ikuspegia, releAldatu, ordutegiaBidali }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    laburpena: $("jarvis-laburpena"), laburpenTestua: $("jarvis-laburpen-testua"), iturria: $("jarvis-iturria"),
    mezuak: $("jarvis-mezuak"), formularioa: $("jarvis-formularioa"), galdera: $("jarvis-galdera"),
    mikrofonoa: $("jarvis-mikrofonoa"), bidali: $("jarvis-bidali"),
    zuzenean: $("jarvis-zuzenean"), zuzeneanEgoera: $("jarvis-zuzenean-egoera"), ahotsa: $("jarvis-ahotsa"),
    txata: $("jarvis-txata"), txataItxi: $("jarvis-txata-itxi"), hitzEgin: $("hitz-egin"), barra: $("mikrofono-barra"),
    gakoa: $("jarvis-gakoa"), gakoFormularioa: $("jarvis-gako-formularioa"), gakoEremua: $("jarvis-gako-eremua"),
    gakoAhaztu: $("jarvis-gako-ahaztu"), gakoEgoera: $("jarvis-gako-egoera"),
    oroimena: $("jarvis-oroimen-zerrenda"), elkarrizketa: $("jarvis-elkarrizketa"), elkTestua: $("jarvis-elkarrizketa-testua"), ez: $("jarvis-ez"), bai: $("jarvis-bai"),
  };

  const oroimena = oroimenaKargatu();
  const hasi_ms = Date.now();
  const gordetakoa = txataKargatu(hasi_ms);
  let agurra = null;            // lo último que ha dicho al abrir el chat (null: todavía nada)
  let agurraZain = false;       // chat recién abierto: falta saludar (espera a tener datos de la placa)
  let aurrekoTenp = new Map();  // releId → temporizador de la valla en marcha, para contar cuándo acaba
  const mezuak = [];            // pantailako txata: { mota, testua }; historiarekin batera gordetzen da (txataGorde)
  const historia = gordetakoa.historia; // [{ rola: "user" | "model", testua }]: IAri bidaltzen zaiona
  let gemGakoa = gakoaKargatu(); // string | null
  let ia = laburpenaKargatu();   // azken IAren laburpena { laburpenGakoa, testua, sortua_ms } | null
  let laburpenDeia = { zain: false, azkena_ms: 0, errorea: null }; // errorea: { gakoa, kodea } azken hutsegitekoa
  let txatZain = false;          // galdera bat Gemini-ren zain
  let entzuten = null;           // ahotsa.entzun-en kudeatzailea | null
  let zuzenean = null;           // conversación en directo: { saioa, burbuilak, galdera, aztarna } | null
  let proposamena = null;        // irekita dagoen galdera: { ekintza, galdera, ireki_ms, oinarria }
  const jarraipenak = [];        // bidalitako aginduak, gailuaren baieztapenaren zain: { ...ekintza, izena, bidalita_ms, sarrera }

  // -------------------------------------------------------------------------
  // Txata
  // -------------------------------------------------------------------------

  // mota: "user" | "jarvis" | "sistema" | "zain"
  // li: ya en pantalla, si el mensaje ha ido llegando a trozos (conversación en directo)
  function mezuaGehitu(mota, testua, li = document.createElement("li")) {
    li.className = `jarvis__mezua jarvis__mezua--${mota}`;
    li.textContent = testua;
    if (!li.isConnected) el.mezuak.append(li);
    while (el.mezuak.children.length > MEZU_MAX) el.mezuak.firstElementChild.remove();
    el.mezuak.scrollTop = el.mezuak.scrollHeight;
    if (mota !== "zain") {
      mezuak.push({ mota, testua });
      mezuak.splice(0, Math.max(0, mezuak.length - MEZU_MAX));
      txataGorde({ mezuak, historia, agurra: agurra ?? gordetakoa.agurra }, Date.now());
    }
    return li;
  }

  function historiaGehitu(galdera, erantzuna) {
    historia.push({ rola: "user", testua: galdera }, { rola: "model", testua: erantzuna });
    historia.splice(0, Math.max(0, historia.length - HISTORIA_MAX_TXANDA));
  }

  // IAren erantzun batek esan dezakeena: lineako egoera eta erreleen egoera, tenporizadorea eta ordutegia
  const egoeraAztarna = (iku) => JSON.stringify([iku.linean,
    (iku.egoera?.releak ?? []).map((r) => [r.id, r.piztuta, r.tenporizadorea ?? null, r.ordutegia ?? null])]);

  /** Lo que sabe la IA de la cuadra en este momento, y cómo tiene que ser la parte de la valla de sus instrucciones. */
  function testuinguruaPrestatu(iku, orain) {
    const gertaerak = iku.erregistroa?.gertaerak ?? null;
    const testuingurua = testuinguruaSortu(iku, gertaerak, gertaerakLaburtu(gertaerak, iku, orain), orain);
    const hesia = iku.egoera?.releak?.find((r) => r.abisatu_berriz_piztean === true);
    const ohiko_s = ohikoIraupena(oroimena), ohikoa = ohiko_s ? iraupenaTestua(ohiko_s) : null;
    testuingurua.ahora = oraingoEgoera(iku, orain).map((x) => x.testua);
    if (agurra) testuingurua.ya_dicho = agurra;
    testuingurua.recados = oharBiziak(oroimena, orain).map((n) => oharTestua(n, orain));
    if (oroimena.energizadorea) testuingurua.ahora.push(`La persona dijo ${noizEs(oroimena.energizadorea.noiz_ms, orain)} que desenchufó el energizador, y todavía no ha dicho que lo haya vuelto a enchufar.`);
    return { testuingurua, nortasuna: { hesiaPiztuta: hesia?.piztuta === true, ohikoa } };
  }

  // ahotsez: galdera ahotsez egin bada, erantzuna ozenki irakurtzen da
  async function galdetu(galdera, ahotsez) {
    galdera = galdera.trim();
    if (galdera === "" || txatZain || proposamena) return;
    mezuaGehitu("user", galdera);
    energizadoreaEntzun(galdera, oroimena, Date.now());
    const aurrekoa = historia.at(-2)?.testua ?? "";
    oroimenaMarraztu();
    // Hesiaren abisua erantzun GUZTIETAN begiratzen da, erroreetan ere (Google erorita badago, galdera arriskutsua da berdin)
    const erantzun = (gordina) => {
      let testua = hesiAbisuarekin(galdera, gordina, aurrekoa);
      // JARVIS no vigila: si la IA lo dice, el código lo aclara
      if (/\bvigil(o|a|aré|ando)\b|estoy pendiente|estaré pendiente/i.test(testua) && !/no vigilo/i.test(testua)) testua += " Eso sí, solo con la app abierta: cerrada, quien avisa es la placa.";
      mezuaGehitu("jarvis", testua);
      if (ahotsez) esan(testua);
    };
    if (galdera.length > GALDERA_MAX_KARAKTERE) return erantzun(`La pregunta es demasiado larga: ${GALDERA_MAX_KARAKTERE} caracteres como máximo.`);
    const nor = norNaiz(galdera);
    if (nor) { historiaGehitu(galdera, nor); return erantzun(nor); }
    if (!gemGakoa) return erantzun(GEMINI_ERROREAK.gakorik_ez);

    txatZain = true;
    el.bidali.disabled = true;
    const pentsatzen = mezuaGehitu("zain", "JARVIS está pensando…");
    try {
      const iku = ikuspegia();
      const orain = Date.now();
      const { testuingurua, nortasuna } = testuinguruaPrestatu(iku, orain);
      const aztarnaLehen = egoeraAztarna(iku);
      const gorputza = txatEskaera(testuingurua, historia, galdera, nortasuna);
      const emaitza = await geminiBirritan(gemGakoa, gorputza);
      pentsatzen.remove();
      if (!emaitza.ok) return erantzun(GEMINI_ERROREAK[emaitza.errorea] ?? GEMINI_ERROREAK.erantzun_okerra);
      const irakurrita = erantzunaIrakurri(emaitza.json, [gorputza]); // iturriak: IAri bidalitako guztia (eskuliburua, datuak, historia, galdera)
      if (!irakurrita.ok) return erantzun(GEMINI_ERROREAK[irakurrita.errorea]);
      // Egoera ORAINGOA (Gemini-ren zain egon den bitartean aldatu daiteke), ez deia egitean zegoena
      const p = ekintzaProposatu(irakurrita.ekintzak, ikuspegia(), { iraupenaGaldetu: iraupenaGaldetuBeharDa(galdera, historia), ohikoa: nortasuna.ohikoa });
      const oharra = irakurrita.ekintzak.length === 0 && irakurrita.oharra?.testua ? oharraEgiaztatu(irakurrita.oharra, orain) : null;
      if (p.mota === "galdera") {
        // Galdera kodeak idazten du; IAren testua ez da erakusten, «ya lo he apagado» esan ez dezan
        // Elkarrizketa LEHENIK: huts egiten badu, txatean ez da «¿Lo hago?» elkarrizketarik gabe geratzen (segurtasun-berrikuspena)
        elkarrizketaIreki(p);
        historiaGehitu(galdera, p.galdera);
        erantzun(p.galdera);
      } else if (p.mota === "ezin" || p.mota === "iraupena_falta") {
        historiaGehitu(galdera, p.testua);
        erantzun(p.testua);
      } else if (oharra && datuAsmatuak(oharra.testua, [galdera, ...historia.map((h) => h.testua)]).length === 0) {
        const t = oharraGehitu(oroimena, oharra) ? oharErantzuna(oharra, orain) : "No he podido guardarlo en este móvil: apúntalo tú, por si acaso.";
        oroimenaMarraztu();
        historiaGehitu(galdera, t);
        erantzun(t);
      } else if (irakurrita.ekintzak.length === 0 && irakurrita.oharra) {
        // IAk «apuntado» esan dezake, baina ez da ezer gorde
        const t = "No lo he apuntado: no me cuadra la fecha o el recado. Dímelo otra vez con el día, por ejemplo «recuérdame el 5 de enero que…».";
        historiaGehitu(galdera, t);
        erantzun(t);
      } else if (irakurrita.asmatua) {
        erantzun(GEMINI_ERROREAK.asmatua);
      } else if (egoeraAztarna(ikuspegia()) !== aztarnaLehen) {
        // IAren testua deia egitean zegoen egoerari buruzkoa da: bitartean aldatu bada, ez da erakusten (Codex)
        erantzun("El estado de la cuadra ha cambiado mientras pensaba. Vuelve a preguntármelo.");
      } else {
        historiaGehitu(galdera, irakurrita.testua);
        erantzun(irakurrita.testua);
      }
    } catch (e) {
      pentsatzen.remove();
      console.error("JARVIS:", e);
      erantzun(`Ha pasado algo inesperado (${e.message}). Vuelve a probar.`);
    } finally {
      txatZain = false;
      el.bidali.disabled = false;
    }
  }

  el.galdera.maxLength = GALDERA_MAX_KARAKTERE;
  el.formularioa.addEventListener("submit", (g) => {
    g.preventDefault();
    const testua = el.galdera.value;
    el.galdera.value = "";
    galdetu(testua, false);
  });

  // -------------------------------------------------------------------------
  // Ahotsa
  // -------------------------------------------------------------------------

  function mikrofonoaMarkatu(entzutenAri) {
    el.mikrofonoa.setAttribute("aria-pressed", String(entzutenAri));
    el.mikrofonoa.lastElementChild.textContent = entzutenAri ? "Escuchando… Toca para parar" : "Hablar";
  }

  function entzuteaGelditu() {
    entzuten?.gelditu();
    entzuten = null;
    mikrofonoaMarkatu(false);
  }

  function ahotsErrorea(kodea) {
    return `${AHOTS_ERROREAK[kodea] ?? `El reconocimiento de voz ha fallado (${kodea}).`} ${AHOTS_LAGUNTZA}`;
  }

  function mikrofonoaAldatu() {
    if (entzuten) return entzuteaGelditu();
    let amaituta = false; // entzun-ek errorea berehala eman dezake, kudeatzailea itzuli aurretik
    const amaitu = () => { amaituta = true; entzuten = null; mikrofonoaMarkatu(false); };
    try {
      const kudeatzailea = entzun({
        testua: (t) => { amaitu(); galdetu(t, true); },
        errorea: (kodea) => { amaitu(); mezuaGehitu("sistema", ahotsErrorea(kodea)); },
      });
      if (!amaituta) { entzuten = kudeatzailea; mikrofonoaMarkatu(true); }
    } catch (e) {
      // start() jaurti dezake (adib. mikrofonoa beste zerbaitek erabiltzen du)
      amaitu();
      mezuaGehitu("sistema", ahotsErrorea(e.name || "start"));
    }
  }

  el.mikrofonoa.hidden = !ahotsaBadago();
  el.mikrofonoa.addEventListener("click", mikrofonoaAldatu);
  el.galdera.addEventListener("focus", entzuteaGelditu); // idaztera doa

  // Beheko botoia: txata ireki eta zuzenean entzuten hasi. Ukitze berean: iOS-ek mikrofonoa horrela bakarrik uzten du
  el.hitzEgin.addEventListener("click", () => {
    el.txata.show();
    el.barra.hidden = true;
    agurraZain = true;
    eguneratu();
    el.mezuak.scrollTop = el.mezuak.scrollHeight; // itxita zegoela iritsitakoek ezin zuten korritu
    if (!ahotsaBadago()) return el.galdera.focus();
    el.mikrofonoa.focus();
    mikrofonoaAldatu();
  });
  function txataItxi() {
    entzuteaGelditu();
    zuzenean?.saioa.amaitu();
    globalThis.speechSynthesis?.cancel();
    el.txata.close();
    el.barra.hidden = false;
    el.hitzEgin.focus();
  }
  el.txataItxi.addEventListener("click", txataItxi);
  el.txata.addEventListener("keydown", (g) => { if (g.key === "Escape") txataItxi(); }); // show()-k ez du Esc berez kudeatzen

  // -------------------------------------------------------------------------
  // Conversación en directo. Las órdenes pasan por el mismo sitio que las del chat: ekintzaProposatu y el toque en «Sí».
  // -------------------------------------------------------------------------

  const ZUZENEKO_EGOERAK = { konektatzen: "Conectando…", entzuten: "Te escucho: habla", hizketan: "JARVIS habla: puedes interrumpirle" };

  // freskoa ere bai: sin noticias de la placa, «está encendida» deja de ser algo que se sepa (Codex)
  const zuzenekoAztarna = (iku) => egoeraAztarna(iku) + iku.freskoa;

  function zuzenekoaMarraztu(egoera) { // null: cerrada
    el.zuzenean.textContent = egoera ? "Terminar la conversación" : "Conversación en directo";
    el.formularioa.hidden = egoera !== null; // una sola forma de hablar cada vez
    el.zuzeneanEgoera.hidden = egoera === null;
    el.zuzeneanEgoera.lastElementChild.textContent = ZUZENEKO_EGOERAK[egoera] ?? "";
    el.zuzeneanEgoera.dataset.egoera = egoera === "konektatzen" ? "" : "ondo";
  }

  // «[App]»: así sabe la IA que no lo dice la persona (zuzenekoJarraibideak)
  const zuzeneanJakinarazi = (testua, isilik) => zuzenean?.saioa.esan(`[App] ${testua}`, isilik);

  function zuzenekoTestua(z, id, nork, zatia) {
    let b = z.burbuilak.get(id);
    if (!b) {
      b = { nork, testua: "", li: document.createElement("li") };
      b.li.className = `jarvis__mezua jarvis__mezua--${nork}`;
      el.mezuak.append(b.li);
      z.burbuilak.set(id, b);
    }
    b.testua += zatia;
    b.li.textContent = b.testua;
    el.mezuak.scrollTop = el.mezuak.scrollHeight;
  }

  function zuzenekoTestuaAmaitu(z, id) {
    const b = z.burbuilak.get(id);
    z.burbuilak.delete(id);
    const testua = b?.testua.trim();
    if (!testua) return void b?.li.remove();
    if (b.nork === "user") {
      z.galdera = `${z.galdera} ${testua}`.trim();
      energizadoreaEntzun(testua, oroimena, Date.now());
      oroimenaMarraztu();
      return void mezuaGehitu("user", testua, b.li);
    }
    const { galdera } = z, aurrekoa = historia.at(-2)?.testua ?? "";
    z.galdera = "";
    if (galdera) historiaGehitu(galdera, testua);
    else if (historia.at(-1)?.rola === "model") historia.at(-1).testua += `\n${testua}`; // sigue hablando de lo mismo, o cuenta un resultado
    mezuaGehitu("jarvis", testua, b.li);
    // La voz ya ha sonado y no se puede corregir, pero si faltaba el aviso de la valla, el código lo escribe y se lo hace decir
    if (galdera && hesiAbisuarekin(galdera, testua, aurrekoa) !== testua) {
      mezuaGehitu("jarvis", HESI_ABISUA);
      zuzeneanJakinarazi(`Te has saltado el aviso de seguridad. Di ahora mismo, tal cual: «${HESI_ABISUA}»`);
    }
  }

  // Lo último que ha dicho la persona. La transcripción puede no haberse cerrado todavía
  const zuzenekoGaldera = (z) => [z.galdera, ...[...z.burbuilak.values()].filter((b) => b.nork === "user").map((b) => b.testua)].join(" ").trim();

  // Los mismos límites que en el chat; la IA solo se entera de si se ha guardado
  function zuzenekoOharra(z, datuak) {
    const orain = Date.now(), galdera = zuzenekoGaldera(z), oharra = oharraEgiaztatu(datuak, orain);
    const ona = oharra && datuAsmatuak(oharra.testua, [galdera, ...historia.map((h) => h.testua)]).length === 0;
    const gordeta = ona && oharraGehitu(oroimena, oharra);
    const testua = gordeta ? oharErantzuna(oharra, orain)
      : ona ? "No he podido guardarlo en este móvil: apúntalo tú, por si acaso."
        : "No lo he apuntado: no me cuadra la fecha o el recado. Dímelo otra vez con el día.";
    oroimenaMarraztu();
    historiaGehitu(galdera || "(recado de voz)", testua);
    z.galdera = "";
    mezuaGehitu("jarvis", testua); // escrito por el código: es lo que de verdad ha pasado
    return { resultado: gordeta ? "apuntado" : "no_apuntado", di: testua };
  }

  // Lo que pide la IA → lo que se le contesta. Aquí no sale ninguna orden: como mucho, se abre «¿Lo hago?»
  function zuzenekoTresna(z, izena, datuak) {
    if (izena === "apuntar_recado") return zuzenekoOharra(z, datuak);
    if (izena !== "proponer_accion") return { resultado: "no_enviado", di: "No sé hacer eso." };
    if (proposamena) return { resultado: "pendiente", di: "Ya hay una pregunta en la pantalla: tiene que tocar «Sí» o «No»." };
    const galdera = zuzenekoGaldera(z);
    const ohiko_s = ohikoIraupena(oroimena);
    const p = ekintzaProposatu([datuak], ikuspegia(), { iraupenaGaldetu: iraupenaGaldetuBeharDa(galdera, historia), ohikoa: ohiko_s ? iraupenaTestua(ohiko_s) : null });
    if (p.mota === "galdera") elkarrizketaIreki(p); // lehenik: huts egiten badu, ez da ezer idazten
    historiaGehitu(galdera || "(orden de voz)", p.galdera ?? p.testua);
    z.galdera = "";
    if (p.mota !== "galdera") return { resultado: "no_enviado", di: p.testua };
    mezuaGehitu("jarvis", p.galdera);
    return { resultado: "pregunta_en_pantalla", pregunta: p.galdera, di: "Resume la pregunta en una frase corta y pide que toque «Sí». Todavía NO está hecho." };
  }

  function zuzeneanHasi() {
    if (txatZain) return;
    if (!gemGakoa) return void mezuaGehitu("sistema", GEMINI_ERROREAK.gakorik_ez);
    entzuteaGelditu();
    globalThis.speechSynthesis?.cancel();
    const iku = ikuspegia();
    const { testuingurua, nortasuna } = testuinguruaPrestatu(iku, Date.now());
    const { puntuak: _p, atencion: _a, ...datuak } = testuingurua; // puntuak: en euskera, como en el chat
    const z = { saioa: null, burbuilak: new Map(), galdera: "", aztarna: zuzenekoAztarna(iku) };
    zuzenekoaMarraztu("konektatzen");
    z.saioa = zuzeneanIreki({
      gakoa: gemGakoa,
      jarraibideak: zuzenekoJarraibideak(nortasuna) + JSON.stringify(datuak),
      tresnak: ZUZENEKO_TRESNAK,
      audioa: el.ahotsa,
      egoera: zuzenekoaMarraztu,
      testua: (id, nork, zatia) => zuzenekoTestua(z, id, nork, zatia),
      testuaAmaitu: (id) => zuzenekoTestuaAmaitu(z, id),
      tresna: (izena, d) => zuzenekoTresna(z, izena, d),
      itxita: (motiboa) => {
        zuzenean = null;
        for (const id of [...z.burbuilak.keys()]) zuzenekoTestuaAmaitu(z, id); // lo que se estaba diciendo no se pierde
        zuzenekoaMarraztu(null);
        if (motiboa) mezuaGehitu("sistema", motiboa);
      },
    });
    zuzenean = z;
  }

  // El estado cambia mientras se habla (otra persona, el horario, un temporizador): la IA solo tenía el del principio
  function zuzenekoaEguneratu(iku) {
    if (!zuzenean) return;
    const aztarna = zuzenekoAztarna(iku);
    if (aztarna === zuzenean.aztarna) return;
    if (zuzeneanJakinarazi(`El estado ha cambiado. Ahora: ${oraingoEgoera(iku, Date.now()).map((x) => x.testua).join(" ")}`, true)) zuzenean.aztarna = aztarna;
  }

  el.zuzenean.addEventListener("click", () => (zuzenean ? zuzenean.saioa.amaitu() : zuzeneanHasi()));
  // Con la app en segundo plano o el móvil bloqueado, el micrófono no se queda abierto sin que se vea
  document.addEventListener("visibilitychange", () => { if (document.hidden) zuzenean?.saioa.amaitu("He cerrado el micrófono al salir de la app."); });

  // -------------------------------------------------------------------------
  // Elkarrizketa: «¿Lo hago?». Agindu bakarra irteten da hemendik, eta «Sí» ukitu ondoren bakarrik.
  // -------------------------------------------------------------------------

  const releIzena = (releId) => ikuspegia().egoera?.releak?.find((r) => r.id === releId)?.izena ?? releId;

  // Galdera irekitzean errelearen egoera, tenporizadorea eta ordutegia, ekintza edozein dela (Codex): edozein aldatzen bada,
  // galderak ez du gehiago egia esaten (adib. «después volverá…» ordutegiaren araberakoa da)
  function oinarriaHartu(ekintza) {
    const rele = ikuspegia().egoera.releak.find((r) => r.id === ekintza.releId);
    return { piztuta: rele.piztuta, tenporizadorea: JSON.stringify(rele.tenporizadorea ?? null), ordutegia: structuredClone(rele.ordutegia) };
  }

  function elkarrizketaIreki(p) {
    entzuteaGelditu(); // mikrofonoak ezin du «sí» entzun: ukitzea bakarrik balio du
    // performance.now(): erloju monotonoa; mugikorraren ordua atzeratuta ere 60 s-ak benetakoak dira (Codex)
    proposamena = { ekintza: p.ekintza, galdera: p.galdera, ireki_ms: performance.now(), oinarria: oinarriaHartu(p.ekintza) };
    el.elkTestua.textContent = p.galdera.replace(/\s*¿Lo hago\?$/, ""); // izenburuak galdetzen du: «¿Lo hago?» behin
    try {
      el.elkarrizketa.showModal();
    } catch (e) {
      proposamena = null; // bestela JARVIS blokeatuta geratuko litzateke, elkarrizketa ikusgai egon gabe
      throw e;
    }
    el.ez.focus(); // fokua «No»-n: Enter bat berandu ez dadin agindu bat bidali
  }

  // mezua: txatean azaltzeko (hutsik: ezer ez). proposamena lehenik garbitzen da: «close» gertaerak ez du bigarren mezurik jartzen.
  function elkarrizketaItxi(mezua) {
    proposamena = null;
    if (el.elkarrizketa.open) el.elkarrizketa.close();
    if (mezua) emaitzaJakinarazi(mezua);
  }

  // Elkarrizketaren emaitza txatean eta historian: IAk jakin dezan «Sí» ukitu den eta bidali den
  // (bestela, «¿se ha activado?» galdetzean ekintza berriro proposatzen zuen; iPhone-ko proba, 2026-12-21)
  // sarrera: zein historia-txandari dagokion (aginduarena); bitartean beste galdera bat egin bada, ez azkenari (Codex)
  function emaitzaJakinarazi(testua, historian = testua, sarrera = historia.at(-1)) {
    if (sarrera?.rola === "model") sarrera.testua += `\n[Resultado: ${historian}]`;
    mezuaGehitu("sistema", testua); // azkena: historia ere gordetzen du
    zuzeneanJakinarazi(`Resultado: ${historian}`, /^(Enviado|Vale)/.test(testua)); // esos dos no hace falta decirlos: ya se ven
  }

  function proposamenaUtzi() {
    if (proposamena) { proposamena = null; emaitzaJakinarazi("Vale, no envío nada.", "la persona tocó «No»; no se envió nada."); }
  }
  // Esc edo beste edozein ixtea (gure kodeak ez duena). «close» geroago iristen da: bitartean beste galdera bat ireki bada, hura ez ukitu
  el.elkarrizketa.addEventListener("close", () => { if (!el.elkarrizketa.open) proposamenaUtzi(); });
  // «No»: berehala, «close»-ren zain egon gabe; bestela, une horretan egindako galdera abisurik gabe galtzen zen (180 saiakeratik 80 inguru)
  el.ez.addEventListener("click", () => { proposamenaUtzi(); el.elkarrizketa.close(); });

  el.bai.addEventListener("click", async (gertaera) => {
    if (!gertaera.isTrusted || !proposamena) return; // script batek sortutako klik bat ez da ukitzea
    if (performance.now() - proposamena.ireki_ms < BAI_ITXARON_MS) return;
    const p = proposamena;
    const sarrera = historia.at(-1); // aginduaren txanda: emaitzak hor idazten dira, bitartean beste galdera bat egin arren
    if (performance.now() - p.ireki_ms > BAIEZTAPEN_MUGA_MS) {
      return elkarrizketaItxi("La pregunta ha caducado (más de 60 s). No se ha enviado nada; vuelve a pedírmelo.");
    }
    const { releId, ordutegia, piztu, iraupena_s } = p.ekintza;
    const iku = ikuspegia(); // egoera ORAINGOA: galdera irekitzean zegoena ez da fidagarria
    const baimena = ordutegia ? ordutegiAldaketaBaimenduta(iku, releId) : releAldaketaBaimenduta(iku, releId, piztu, iraupena_s);
    if (!baimena.ok) {
      return elkarrizketaItxi(`No se ha enviado: ${BAIMEN_MOTIBOAK[baimena.arrazoia] ?? "ahora mismo no se puede mandar esa orden"}.`);
    }
    // Itxi AWAIT aurretik: bigarren ukitze batek ez du ezer baieztatzeko aurkitzen (agindu bakarra)
    elkarrizketaItxi();
    const izena = releIzena(releId);
    let bidalita = false;
    try {
      bidalita = ordutegia ? await ordutegiaBidali(releId, ordutegia) : await releAldatu(releId, piztu, iraupena_s);
    } catch (e) {
      console.error("JARVIS: bidalketak huts egin du:", e);
    }
    if (bidalita) jarraipenak.push({ ...p.ekintza, izena, bidalita_ms: Date.now(), sarrera });
    emaitzaJakinarazi(bidalita
      ? "Enviado. Espero a que la placa lo confirme."
      : `No se ha enviado: el servidor no ha aceptado la orden o ya no se podía mandar. Mira la tarjeta de ${izena}.`, undefined, sarrera);
    if (bidalita && !ordutegia && !piztu && releId === "pastor") { itzaltzeaGogoratu(oroimena, iraupena_s); oroimenaMarraztu(); }
  });

  // Galdera irekita dagoen bitartean egoera aldatzen bada, ixten da (eguneratu()-k deitzen du, segundoro eta mezu bakoitzean)
  function elkarrizketaZaindu(iku) {
    if (!proposamena) return;
    const { releId } = proposamena.ekintza;
    const rele = iku.egoera?.releak?.find((r) => r.id === releId);
    let arrazoia = null;
    if (!iku.linean) arrazoia = "El gailua se ha quedado fuera de línea.";
    else if (!rele) arrazoia = "El gailua ya no tiene ese relé.";
    else if (!objektua(rele.ordutegia) || !ordutegiBera(rele.ordutegia, proposamena.oinarria.ordutegia)) {
      arrazoia = `El horario de ${rele.izena} ha cambiado mientras tanto.`;
    } else if (rele.piztuta !== proposamena.oinarria.piztuta
      || JSON.stringify(rele.tenporizadorea ?? null) !== proposamena.oinarria.tenporizadorea) {
      arrazoia = `El estado de ${rele.izena} ha cambiado mientras tanto.`;
    }
    if (arrazoia) elkarrizketaItxi(`${arrazoia} Pregunta cerrada: no se ha enviado nada.`);
  }

  // -------------------------------------------------------------------------
  // Oroimena: gogoratzen duena ikusi eta ezabatu
  // -------------------------------------------------------------------------

  function oroimenaMarraztu() {
    const zerrenda = oroimenZerrenda(oroimena, Date.now());
    el.oroimena.replaceChildren(...zerrenda.map((x) => {
      const li = document.createElement("li"), p = document.createElement("p"), b = document.createElement("button");
      p.textContent = x.testua;
      b.type = "button";
      b.className = "botoia botoia--isila";
      b.textContent = x.botoia;
      b.setAttribute("aria-label", `${x.botoia}: ${x.testua}`);
      b.addEventListener("click", () => {
        x.ahaztu();
        if (!oroimenaGorde(oroimena)) mezuaGehitu("sistema", "No he podido guardar el cambio en este móvil: al volver a abrir la app lo recordaré otra vez.");
        oroimenaMarraztu();
      });
      li.append(p, b);
      return li;
    }));
    if (!zerrenda.length) {
      const li = document.createElement("li");
      li.textContent = "Nada por ahora. Dime «recuérdame que…» y lo apunto aquí.";
      el.oroimena.append(li);
    }
  }

  // Aurreko txata berreskuratu. Erdian geratutako galdera edo agindu bat ez da «egina» bezala utzi behar.
  for (const m of gordetakoa.mezuak) mezuaGehitu(m.mota, m.testua);
  const azkena = gordetakoa.mezuak.at(-1)?.testua ?? "";
  if (/¿Lo hago\?$/.test(azkena)) emaitzaJakinarazi("La app se cerró antes de que contestaras: no se ha enviado nada.");
  else if (/Espero a que la placa lo confirme\.$/.test(azkena)) emaitzaJakinarazi("La app se cerró antes de ver la confirmación: mira cómo está en su tarjeta.");
  oroimenaMarraztu();

  // -------------------------------------------------------------------------
  // Gakoa
  // -------------------------------------------------------------------------

  function gakoEgoeraJarri(testua, errorea = false) {
    el.gakoEgoera.textContent = testua;
    if (errorea) el.gakoEgoera.setAttribute("data-mota", "errorea");
    else el.gakoEgoera.removeAttribute("data-mota");
  }
  const gakoEgoeraNormala = () => gakoEgoeraJarri(gemGakoa ? "Hay una clave guardada en este móvil." : "No hay clave guardada.");

  el.gakoFormularioa.addEventListener("submit", (g) => {
    g.preventDefault();
    try {
      gakoaGorde(el.gakoEremua.value.trim());
    } catch (e) {
      // Gakoa ez da inoiz mezuan jartzen
      gakoEgoeraJarri(e instanceof RangeError
        ? "La clave no vale: está vacía, tiene espacios o es demasiado larga. Cópiala otra vez entera."
        : "No se ha podido guardar la clave en este navegador (¿modo privado?).", true);
      return;
    }
    el.gakoEremua.value = ""; // gakoa ez da berriro erakusten
    gemGakoa = gakoaKargatu();
    gakoEgoeraNormala();
    eguneratu();
  });
  el.gakoAhaztu.addEventListener("click", () => {
    try {
      gakoaAhaztu();
    } catch (e) {
      gakoEgoeraJarri("No se ha podido borrar la clave de este navegador.", true);
      return;
    }
    el.gakoEremua.value = "";
    gemGakoa = gakoaKargatu();
    gakoEgoeraNormala();
    eguneratu();
  });
  gakoEgoeraNormala();
  el.gakoa.open = !gemGakoa; // gakorik gabe, ireki: hortik hasi behar da

  // -------------------------------------------------------------------------
  // Laburpen-txartela (euskaraz)
  // -------------------------------------------------------------------------

  const testua = (e, t) => { if (e.textContent !== t) e.textContent = t; };

  async function laburpenaEskatu({ gakoa, gem, iku, lab, gertaerak, orain }) {
    laburpenDeia.zain = true;
    laburpenDeia.azkena_ms = orain;
    try {
      const testuingurua = testuinguruaSortu(iku, gertaerak, lab, orain);
      const emaitza = await geminiBirritan(gem, laburpenEskaera(testuingurua));
      const irakurrita = emaitza.ok ? erantzunaIrakurri(emaitza.json, [laburpenIturria(testuingurua)]) : emaitza;
      if (irakurrita.ok && irakurrita.testua.trim() !== "") {
        // gakoa ESKAERA egitean zegoena: erregistroa bitartean aldatu bada, txartelak arauen testua erakutsiko du
        ia = { laburpenGakoa: gakoa, testua: irakurrita.testua.trim(), sortua_ms: Date.now() };
        laburpenDeia.errorea = null;
        try {
          laburpenaGorde(ia);
        } catch (e) {
          console.warn("laburpena ez da gorde:", e.message); // memorian geratzen da; hurrengo irekieran berriz eskatuko da
        }
        el.laburpena.setAttribute("data-berria", "");
        setTimeout(() => el.laburpena.removeAttribute("data-berria"), LABURPEN_ANIMAZIO_MS);
      } else {
        laburpenDeia.errorea = { gakoa, kodea: irakurrita.ok ? "erantzun_okerra" : irakurrita.errorea };
      }
    } catch (e) {
      console.error("JARVIS laburpena:", e);
      laburpenDeia.errorea = { gakoa, kodea: "erantzun_okerra" };
    } finally {
      laburpenDeia.zain = false;
      eguneratu();
    }
  }

  function laburpenaMarraztu(iku, orain) {
    const gertaerak = iku.erregistroa?.gertaerak ?? null;
    const lab = gertaerakLaburtu(gertaerak, iku, orain);
    // Gakoa: erregistroa + adi dauden puntuak. Gailua lineaz kanpo geratzen bada, IAren testu zaharrak «dena ondo» ez dezan esan
    const gakoa = `${laburpenGakoa(gertaerak, orain)}#${lab.puntuak.filter((p) => p.adi).map((p) => p.mota + (p.releId ?? "")).join(",")}`;
    const iaTestua = ia && ia.laburpenGakoa === gakoa ? ia.testua : null;

    testua(el.laburpenTestua, iaTestua ?? lab.testua);
    atributuaJarri(el.laburpena, "data-maila", lab.maila); // kolorea beti arauena, inoiz ez IAren erabakia
    let iturria;
    if (iaTestua) iturria = `IAren laburpena · ${ORDU_FORMATUA.format(ia.sortua_ms)}`;
    else if (!gemGakoa) iturria = `Arauen laburpena (${LABURPEN_ERROREAK.gakorik_ez})`;
    else if (laburpenDeia.zain) iturria = "Arauen laburpena · IA idazten ari da…";
    else if (laburpenDeia.errorea?.gakoa === gakoa) {
      iturria = `Arauen laburpena (${LABURPEN_ERROREAK[laburpenDeia.errorea.kodea] ?? LABURPEN_ERROREAK.besteak})`;
    } else iturria = "Arauen laburpena";
    testua(el.iturria, iturria);

    const noizArte_ms = Math.max(laburpenDeia.azkena_ms, ia?.sortua_ms ?? 0) + LABURPEN_TARTE_MIN_S * 1000;
    if (gemGakoa && gertaerak && iku.egoera && !iaTestua && !laburpenDeia.zain && orain >= noizArte_ms) {
      laburpenaEskatu({ gakoa, gem: gemGakoa, iku, lab, gertaerak, orain });
    }
  }

  function atributuaJarri(e, izena, balioa) {
    if (e.getAttribute(izena) !== balioa) e.setAttribute(izena, balioa);
  }

  // Bidalitako aginduaren jarraipena: gailuak baieztatu arte (interfazearen «zain» desagertu arte) itxaron eta gero
  // egoeran begiratu benetan geratu den (adib. tenporizadorea, noiz arte). Erabiltzaileak eskatua, 2026-12-21.
  function jarraipenaBegiratu(iku) {
    for (const j of [...jarraipenak]) jarraipenBatBegiratu(iku, j);
  }

  function jarraipenBatBegiratu(iku, j) {
    const { releId, ordutegia, piztu, iraupena_s, izena, bidalita_ms, sarrera } = j;
    const zain = (iku.zainak ?? []).some((z) => z.releId === releId && Boolean(z.ordutegia) === Boolean(ordutegia));
    if (zain && Date.now() - bidalita_ms < JARRAIPEN_MUGA_MS) return;
    jarraipenak.splice(jarraipenak.indexOf(j), 1);
    const rele = iku.egoera?.releak?.find((r) => r.id === releId);
    let testua = `El ESP32 todavía no lo ha confirmado. Mira la tarjeta de ${izena}.`;
    const b = iku.baztertua;
    if (b && b.releId === releId && b.ordutegia === Boolean(ordutegia) && b.noiz_ms >= bidalita_ms) {
      testua = `La placa no ha aceptado la orden: ${BAZTERTZE_MOTIBOAK[b.errorea] ?? `motivo «${b.errorea}»`}. No ha cambiado nada.`;
    } else if (rele && ordutegia) {
      if (objektua(rele.ordutegia) && ordutegiBera(rele.ordutegia, ordutegia)) {
        testua = `Hecho. La placa ya tiene el horario nuevo de ${izenaEs(rele)}.${ordutegiaOrainBete(rele, iku.egoera.ordua_s)}`;
      }
    } else if (rele && rele.piztuta === piztu) {
      const t = rele.tenporizadorea;
      // Amaiera bidalitako aginduarena izan behar da (bidalita + iraupena, erlojuen aldea barne): bestela lehendik zegoen
      // tenporizadore bat «baieztatutzat» hartuko litzateke, gailuak agindua baztertuta ere (Codex)
      const guria = Number.isFinite(t?.amaiera_s) && Math.abs(t.amaiera_s - (bidalita_ms / 1000 + iraupena_s)) <= ERLOJU_ZUZENKETA_S;
      if (iraupena_s > 0 && t?.piztuta === piztu && guria) {
        testua = `Hecho. ${handiz(izenaEs(rele))}, ${egoeraEs(rele, piztu)} hasta las ${ORDU_FORMATUA.format(t.amaiera_s * 1000)}; después, ${egoeraEs(rele, t.ondoren)}.`;
      } else if (iraupena_s === 0 && !t) {
        testua = `Hecho. ${handiz(izenaEs(rele))} está ${egoeraEs(rele, piztu)}, confirmado por la placa.`;
      }
    }
    emaitzaJakinarazi(testua, testua, sarrera);
  }

  // Ordutegi berria hurrengo mugan hasten da betetzen: errelea orain ez badago hark nahi bezala, aldatzeko galdera irekitzen da.
  // → txateko mezuari gehitzeko testua (hutsik: bat datoz)
  // ordua_s: gailuaren ordua (hark betetzen du ordutegia), ez mugikorrarena: ordutegia baieztatu badu, badu ordua (Codex)
  function ordutegiaOrainBete(rele, ordua_s) {
    const piztu = ordutegiakAldatuBehar(rele, ordua_s * 1000);
    if (piztu === null) return "";
    const p = ordutegiJarraipena(rele, piztu);
    if (!proposamena && !txatZain) {
      try {
        elkarrizketaIreki(p);
        return ` ${p.galdera}`;
      } catch (e) {
        console.error("JARVIS: ezin da galdera ireki:", e); // behean: txartelera bidali, galdera galdu gabe
      }
    }
    return ` Ahora está ${rele.piztuta ? "encendido" : "apagado"} y, según ese horario, debería estar ${piztu ? "encendido" : "apagado"}: puedes cambiarlo en su tarjeta.`;
  }

  // Lo que JARVIS dice sin que le pregunten: al abrir el chat; y cuando un temporizador de la valla acaba con la app abierta
  function bereKabuz(iku) {
    const orain = Date.now();
    // Saluda al abrir el chat, no al abrir la app: si no, «la valla está encendida» podría leerse cuando ya está apagada.
    // Al reabrirlo, solo si ha cambiado algo.
    if (agurraZain && ((iku.linean && iku.egoera && iku.freskoa) || orain - hasi_ms > 6000)) {
      agurraZain = false;
      const edukia = (t) => t?.replace(/^Buen[^.]*\. /, ""); // «Buenos días» / «Buenas tardes» gabe
      const oraintxe = gordetakoa.noiz_ms !== null && orain - gordetakoa.noiz_ms < AGURRA_ISILIK_MS;
      const lehena = agurra === null, aurrekoa = agurra ?? (oraintxe ? gordetakoa.agurra : null);
      agurra = hasierakoMezua(iku, oroimena, orain);
      if (edukia(agurra) !== edukia(aurrekoa)) mezuaGehitu("jarvis", lehena ? agurra : edukia(agurra));
    }
    if (!iku.linean) return;
    for (const r of iku.egoera?.releak ?? []) {
      if (r.abisatu_berriz_piztean !== true) continue;
      const lehen = aurrekoTenp.get(r.id);
      if (lehen && !r.tenporizadorea && r.piztuta && orain >= lehen.amaiera_s * 1000 - 5000) {
        emaitzaJakinarazi(`La valla ha vuelto a encenderse a las ${orduaEs(lehen.amaiera_s * 1000)}. Cuenta con que tiene corriente.`);
      }
      aurrekoTenp.set(r.id, r.tenporizadorea && !r.piztuta ? r.tenporizadorea : null);
    }
  }

  function eguneratu() {
    const iku = ikuspegia();
    bereKabuz(iku);
    laburpenaMarraztu(iku, Date.now());
    elkarrizketaZaindu(iku);
    zuzenekoaEguneratu(iku); // antes del resultado: cuando la IA lo cuente, ya sabe cómo está todo
    jarraipenaBegiratu(iku);
  }

  eguneratu();
  return { eguneratu };
}
