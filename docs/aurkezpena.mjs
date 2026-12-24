// docs/aurkezpena.mjs: pantailarako testuak eta kalkuluak, DOMik gabe (Node-n probatzeko: probak/aurkezpena.test.mjs).
// Kontratuko kodeak (mota, xehetasuna) PLAN.md-ko «Códigos del contrato» taulatik datoz.

export const EGUN_MINUTUAK = 24 * 60;

/** «HH:MM» → eguneko minutua. Logika.mjs-k aurretik balidatu du. */
export function minutuak(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Ordutegiaren tarteak → eguneko erregelako zatiak, ehunekotan: [{ ezkerra, zabalera }].
 * Gauerdia gurutzatzen duen tartea (22:00-06:00) bi zatitan: 22:00-24:00 eta 00:00-06:00.
 */
export function erregelaZatiak(tarteak) {
  const zatiak = [];
  for (const t of tarteak) {
    const piztu = minutuak(t.piztu);
    const itzali = minutuak(t.itzali);
    if (piztu < itzali) {
      zatiak.push([piztu, itzali]);
    } else {
      zatiak.push([piztu, EGUN_MINUTUAK]);
      if (itzali > 0) zatiak.push([0, itzali]); // 18:00-00:00: gauerdian itzaltzen da, bigarren zatirik ez
    }
  }
  return zatiak.map(([a, b]) => ({ ezkerra: (a / EGUN_MINUTUAK) * 100, zabalera: ((b - a) / EGUN_MINUTUAK) * 100 }));
}

export const tarteTestua = (t) => `${t.piztu}–${t.itzali}`;

/**
 * Gaurko leihoak (firmwareko `gaur` edo `gaurkoLeihoak`) erregelako zatietara. Gaur hasi eta gauerdia zeharkatzen
 * duena 24:00-an mozten da: biharko zatia ez da gaurkoa (atzokoaren buztana bere leiho propioa da, {00:00, itzali}).
 * Erregelak benetan gertatuko dena erakusten du, tenporizadorea ordutegiaren gainetik:
 *   tenp: { hasi, amaitu } gaurko minututan eta piztuta, edo null; gaituta: ordutegia gaituta dagoen.
 * → [{ ezkerra, zabalera, mota }], mota: 'ordutegia' (gaituta: berdea; desgaituta: grisa),
 *   'itzalita' (tenporizadoreak itzaltzen duen leiho zatia: marratua), 'piztuta' (tenporizadoreak pizten du: berdea).
 */
export function leihoZatiak(leihoak, { tenp = null, gaituta = true } = {}) {
  const zatiak = [];
  const gehitu = (a, b, mota) => {
    if (b > a) zatiak.push({ ezkerra: (a / EGUN_MINUTUAK) * 100, zabalera: ((b - a) / EGUN_MINUTUAK) * 100, mota });
  };
  // Desgaitutako leihoa ez da piztuko: itzaltzeko tenporizadoreak ez du ezer aldatzen, grisean geratzen da
  const moztu = tenp && (tenp.piztuta || gaituta);
  for (const l of leihoak) {
    const a = minutuak(l.piztu);
    const b = minutuak(l.itzali) > a ? minutuak(l.itzali) : EGUN_MINUTUAK;
    if (!moztu) { gehitu(a, b, "ordutegia"); continue; }
    gehitu(a, Math.min(b, tenp.hasi), "ordutegia");
    if (!tenp.piztuta) gehitu(Math.max(a, tenp.hasi), Math.min(b, tenp.amaitu), "itzalita");
    gehitu(Math.max(a, tenp.amaitu), b, "ordutegia");
  }
  if (tenp?.piztuta) gehitu(tenp.hasi, tenp.amaitu, "piztuta");
  return zatiak;
}

// Asteko egunen laburdurak euskaraz, astelehenetik igandera (firmwareko bitak bezala), eta izen osoak (aria-label, title)
export const EGUN_LABURDURAK = ["Al", "Ar", "Az", "Og", "Ol", "Lr", "Ig"];
export const EGUN_IZENAK = ["Astelehena", "Asteartea", "Asteazkena", "Osteguna", "Ostirala", "Larunbata", "Igandea"];

/**
 * «1111100» → «Al–Ol»; «1010100» → «Al, Az, Ol»; denak edo gabe → «egunero».
 * testuak (aukerakoa): beste hizkuntza baterako { laburdurak: [astelehena … igandea], guztiak } (JARVIS-en elkarrizketa, gaztelaniaz);
 * arau bera, kopiatu gabe. Gabe, euskaraz, lehen bezala.
 */
export function egunakTestua(egunak, { laburdurak = EGUN_LABURDURAK, guztiak = "egunero" } = {}) {
  if (!egunak || egunak === "1111111") return guztiak;
  const aktiboak = [...egunak].map((c, i) => (c === "1" ? i : -1)).filter((i) => i >= 0);
  const jarraituak = aktiboak.length > 1 && aktiboak.every((e, i) => i === 0 || e === aktiboak[i - 1] + 1);
  if (jarraituak && aktiboak.length > 2) return `${laburdurak[aktiboak[0]]}–${laburdurak[aktiboak.at(-1)]}`;
  if (jarraituak) return `${laburdurak[aktiboak[0]]}–${laburdurak[aktiboak[1]]}`;
  return aktiboak.map((i) => laburdurak[i]).join(", ");
}

// Txabolaren ordua (Europe/Madrid): ordutegiak hor betetzen dira. Mugikorrak beste ordu-zona bat izan dezake (bidaian).
export const TXABOLA_ZONA = "Europe/Madrid";
export const TXABOLA_ORDUA = new Intl.DateTimeFormat("eu", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TXABOLA_ZONA });
const ORDU_LABURRA = TXABOLA_ORDUA;
const ZATIAK = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TXABOLA_ZONA,
});
const EGUN_INGELESEZ = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Instante bat txabolako ordu lokalean: { eguna: 0 = astelehena … 6, minutuak: 0..1439 }. */
export function txabolakoOrdua(ms) {
  const z = Object.fromEntries(ZATIAK.formatToParts(ms).map((p) => [p.type, p.value]));
  return { eguna: EGUN_INGELESEZ.indexOf(z.weekday), minutuak: Number(z.hour) * 60 + Number(z.minute) };
}

/**
 * Tenporizadorea gaurko erregelan, minututan: { hasi (orain), amaitu, piztuta }, edo null (ez dago edo amaiera iritsi da).
 * Amaiera bere ordu lokaletik, ez minutuak gehituz: ordu-aldaketako egunean ordu bat okertuko litzateke (Codex).
 * Gaur amaitzen ez bada, 24:00 arte.
 */
export function tenporizadoreTartea(tenp, orain_ms) {
  if (!tenp || tenp.amaiera_s * 1000 <= orain_ms) return null;
  const orain = txabolakoOrdua(orain_ms);
  const amaiera = txabolakoOrdua(tenp.amaiera_s * 1000);
  const gaur = amaiera.eguna === orain.eguna && tenp.amaiera_s * 1000 - orain_ms < 24 * 3600 * 1000;
  return { hasi: orain.minutuak, amaitu: gaur ? amaiera.minutuak : EGUN_MINUTUAK, piztuta: tenp.piztuta };
}

/** Tenporizadore aktiboaren esaldia txartelerako: «Itzalita 18:30 arte; gero piztuko da.» */
export function tenporizadoreTestua(tenp) {
  if (!tenp) return "";
  const noiz = ORDU_LABURRA.format(tenp.amaiera_s * 1000);
  const orain = tenp.piztuta ? "Piztuta" : "Itzalita";
  const gero = tenp.ondoren === tenp.piztuta
    ? (tenp.piztuta ? "piztuta jarraituko du" : "itzalita jarraituko du")
    : (tenp.ondoren ? "piztuko da" : "itzaliko da");
  return `${orain} ${noiz} arte; gero ${gero}.`;
}

const ORDUA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Editatzen ari den ordutegia erregelan aurreikusteko: bete gabeko edo okerreko tarteak kanpoan uzten dira
 * (erabiltzailea idazten ari da; balidazio osoa gordetzean egiten da).
 */
export function zirriborroaErakusteko(zirriborroa) {
  return {
    gaituta: zirriborroa.gaituta,
    mota: zirriborroa.mota ?? "franjak",
    argi_orduak: zirriborroa.argi_orduak,
    tarteak: zirriborroa.mota === "argia" ? []
      : zirriborroa.tarteak.filter((t) => ORDUA.test(t.piztu) && ORDUA.test(t.itzali) && t.piztu !== t.itzali),
  };
}

/** Asteko eguna, astelehena 0 … igandea 6 (firmwarearen `egunak` bitak bezala). Data mugikorraren ordu lokalean. */
export const astekoEguna = (data) => (data.getDay() + 6) % 7;

const egunHorretan = (egunak, eguna) => (egunak ?? "1111111")[eguna] === "1";

/**
 * Franja moduko ordutegi baten gaurko leihoak (firmwareko `gaurko_leihoak` bezala, editoreko aurrebistarako):
 * atzo hasi eta gauerdia zeharkatzen dutenen buztana {00:00, itzali}, eta gaur hasten direnak bere horretan.
 */
export function gaurkoLeihoak(tarteak, gaurkoEguna) {
  const atzokoa = (gaurkoEguna + 6) % 7;
  const buztanak = tarteak
    .filter((t) => minutuak(t.piztu) > minutuak(t.itzali) && minutuak(t.itzali) > 0 && egunHorretan(t.egunak, atzokoa))
    .map((t) => ({ piztu: "00:00", itzali: t.itzali }));
  const gaurkoak = tarteak
    .filter((t) => egunHorretan(t.egunak, gaurkoEguna))
    .map((t) => ({ piztu: t.piztu, itzali: t.itzali }));
  return [...buztanak, ...gaurkoak];
}

/**
 * Ordutegi berri bat gorde ondoren, errelea nola jarri beharko litzatekeen ORAIN: true (piztu), false (itzali), edo null
 * (bat datoz, edo ordutegiak ez du ezer agintzen). Firmwareak ordutegia HURRENGO mugan hasten da betetzen, nahita
 * (Txabola_03.ino, aginduak_kudeatu): 22:00–06:00 gordeta 23:00etan, biharko 22:00ak arte ez luke ezer egingo.
 * rele.gaur: gailuak kalkulatutako gaurko leihoak (argi orduetan ere bai). Tenporizadorea martxan: hark agintzen du.
 */
export function ordutegiakAldatuBehar(rele, orain_ms) {
  const o = rele.ordutegia;
  if (rele.tenporizadorea || !o.gaituta || (o.mota !== "argia" && o.tarteak.length === 0)) return null;
  const orain = txabolakoOrdua(orain_ms).minutuak;
  const nahi = (rele.gaur ?? []).some((l) => {
    const a = minutuak(l.piztu), b = minutuak(l.itzali);
    return orain >= a && (orain < b || b <= a); // b <= a: bihar itzaltzen da
  });
  return nahi === rele.piztuta ? null : nahi;
}

// ---------------------------------------------------------------------------
// Gailuaren berririk gabe: azken egoera ezagunetik abiatuta, orain nola egon beharko litzatekeen
// ---------------------------------------------------------------------------

const HORMA_ZATIAK = new Intl.DateTimeFormat("en-GB", {
  year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone: TXABOLA_ZONA,
});
// Txabolako hormako erlojua, minutu jarraituetan (gauerdia = 1440ren multiploa).
// shortcut: urriko ordu errepikatuan (urtean behin) ordubete okertu daiteke; firmwareak UTC-n konparatzen du.
function hormaMinutua(ms) {
  const z = Object.fromEntries(HORMA_ZATIAK.formatToParts(ms).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute) / 60000;
}

const ordutegiaAgintzen = (o) => o.gaituta && (o.mota === "argia" || o.tarteak.length > 0);

/**
 * Gailuak azken egoera (ordua_s-n bidalia) eman zuenetik bere kabuz egin behar zuena: tenporizadorea amaitu eta ordutegiaren
 * mugak bete, firmwareak bezala («azken aldaketak agintzen du»). → true (piztuta) | false (itzalita) | null (ezin da kalkulatu).
 * Ez daki argindarra joan den edo beste mugikor batek agindurik bidali duen: ESTIMAZIO bat da, ez du inoiz etengailurik irekitzen.
 */
export function egoeraEstimatua(rele, ordua_s, orain_ms) {
  if (ordua_s === null) return null;
  const tenp = rele.tenporizadorea;
  if (tenp && orain_ms < tenp.amaiera_s * 1000) return tenp.piztuta;
  const hasierakoa = tenp ? tenp.ondoren : rele.piztuta;
  const o = rele.ordutegia;
  if (!ordutegiaAgintzen(o)) return hasierakoa;
  // Argi orduetan eguzkiaren orduak gailuak bakarrik daki: haren azken leihoa erabiltzen da egunero.
  // shortcut: egunean 1-2 minutu aldatzen da; aste batzuk lineaz kanpo egonda, mugetatik hurbil okertu daiteke.
  if (o.mota === "argia" && rele.gaur.length === 0) return hasierakoa ? null : false; // leihorik ez: noiz itzaltzen den ez dakigu
  const tarteak = o.mota === "argia" ? rele.gaur : o.tarteak;

  const noiztik = hormaMinutua((tenp ? tenp.amaiera_s : ordua_s) * 1000);
  const orain = hormaMinutua(orain_ms);
  let azkena = { minutua: noiztik, piztuta: hasierakoa };
  const kontuanHartu = (minutua, piztuta) => {
    if (minutua > azkena.minutua && minutua <= orain) azkena = { minutua, piztuta };
  };
  const gaur = Math.floor(orain / EGUN_MINUTUAK);
  for (let eguna = gaur - 8; eguna <= gaur; eguna++) { // astean behingo tarte baten itzaltzea barne
    for (const t of tarteak) {
      if (!egunHorretan(t.egunak, (eguna + 3) % 7)) continue; // 1970-01-01 osteguna zen (3)
      const piztu = minutuak(t.piztu), itzali = minutuak(t.itzali);
      kontuanHartu(eguna * EGUN_MINUTUAK + piztu, true);
      kontuanHartu((itzali > piztu ? eguna : eguna + 1) * EGUN_MINUTUAK + itzali, false);
    }
  }
  return azkena.piztuta;
}

const EGUN_LABURRA = new Intl.DateTimeFormat("eu", { month: "short", day: "numeric", timeZone: TXABOLA_ZONA });
const noizTestua = (ms, orain_ms) =>
  (EGUN_LABURRA.format(ms) === EGUN_LABURRA.format(orain_ms) ? "" : `${EGUN_LABURRA.format(ms)}, `) + ORDU_LABURRA.format(ms);

/** Txartelerako alerta, edo "" kalkulatu ezin bada. gailuaKanpo: brokerrak dio gailua erori dela (argindarra izan daiteke). */
export function estimazioTestua(rele, ordua_s, orain_ms, gailuaKanpo) {
  const piztuta = egoeraEstimatua(rele, ordua_s, orain_ms);
  if (piztuta === null) return "";
  const oinarriak = [ordutegiaAgintzen(rele.ordutegia) && "ordutegia", rele.tenporizadorea && "tenporizadorea"].filter(Boolean).join(", ");
  const zatiak = [
    `Ezin da ziurtatu, baina ${oinarriak ? `${oinarriak} eta ` : ""}azken egoera kontuan hartuta ${piztuta ? "PIZTUTA" : "ITZALITA"} egon beharko litzateke.`,
    `Azken aldiz ${rele.piztuta ? "piztuta" : "itzalita"} ikusi da (${noizTestua(ordua_s * 1000, orain_ms)}).`,
  ];
  // Erreleek argindarrik gabe zirkuitua irekitzen dute: orduan itzalita daude, ordutegiak edozer esanda ere
  if (piztuta && gailuaKanpo) zatiak.push("Txabolan argindarrik ez badago, itzalita egongo da.");
  return zatiak.join(" ");
}

const ALDAKETA_MOTAK = { eskuz_piztu: true, ordutegiak_piztu: true, eskuz_itzali: false, ordutegiak_itzali: false };

/**
 * Egoera handiaren azpiko esaldia, tenporizadorerik gabe: noiztik dagoen horrela eta bere kabuz aldatuko den.
 * Noiztik: errele horren AZKEN gertaera aldaketa bat bada eta egoerarekin bat badator bakarrik; bestela ez da ordurik asmatzen.
 */
export function egoeraXehetasuna(rele, releak, gertaerak, orain_ms) {
  if (rele.tenporizadorea) return "";
  const azkena = gertaerak.findLast((g) => releak[g.xehetasuna] === rele && (g.mota in ALDAKETA_MOTAK || /^(tenporizadorea_|lehenetsia)/.test(g.mota)));
  const zatiak = [];
  if (azkena && azkena.ordua_s !== null && ALDAKETA_MOTAK[azkena.mota] === rele.piztuta) {
    zatiak.push(`${noizTestua(azkena.ordua_s * 1000, orain_ms)} ordutik ${rele.piztuta ? "piztuta" : "itzalita"}.`);
  }
  if (!ordutegiaAgintzen(rele.ordutegia)) zatiak.push(rele.piztuta ? "Ez da berez itzaliko." : "Ez da berez piztuko.");
  return zatiak.join(" ");
}

/** Zirriborroa gailuan gordetakoaren desberdina den («Gorde gabe» erakusteko). */
export function zirriborroaAldatuta(zirriborroa, gordea) {
  // Tarterik gabe «gaituta» ez da ezer: editoreak hutsik dagoena gaituta irekitzen du, eta hori ez da aldaketa
  const mota = (o) => o.mota ?? "franjak";
  if (mota(zirriborroa) === "argia" || mota(gordea) === "argia") {
    return mota(zirriborroa) !== mota(gordea) || zirriborroa.gaituta !== gordea.gaituta ||
      zirriborroa.argi_orduak !== gordea.argi_orduak;
  }
  if (zirriborroa.tarteak.length === 0 && gordea.tarteak.length === 0) return false;
  const laburra = (o) => JSON.stringify([o.gaituta, o.tarteak.map((t) => [t.piztu, t.itzali, t.egunak ?? "1111111"])]);
  return laburra(zirriborroa) !== laburra(gordea);
}

/**
 * Erreleko txartelaren azpiko esaldia (erregelaren legenda ere bada). gaur: gailuaren gaurko leihoak (argia moduan).
 * Erregelako zati berdeak pizteko orduak dira; marratuak, desgaitutako ordutegi batenak (ez dira betetzen).
 */
export function ordutegiLaburpena(ordutegia, gaur = []) {
  if (ordutegia.mota === "argia") {
    if (!ordutegia.gaituta) return `Ordutegia desgaituta: argi orduak (${ordutegia.argi_orduak}) ez dira betetzen.`;
    // gaur === null: zirriborroa, gorde gabe; eguzkiaren orduak gailuak bakarrik daki
    if (gaur === null) return `Argi orduak: ${ordutegia.argi_orduak} egunean. Gaurko leihoa gailuak kalkulatuko du gordetzean.`;
    const leihoa = gaur.length > 0 ? `Gaur ${gaur.map(tarteTestua).join(", ")}.` : "Gaur ez da piztuko: eguna nahikoa luzea da.";
    return `Argi orduak: ${ordutegia.argi_orduak} egunean. ${leihoa}`;
  }
  if (ordutegia.tarteak.length === 0) return "Ordutegirik ez.";
  // «–»-ren ondoren hitz-lotzailea (U+2060): «07:00–09:00» eta «(Al–Ol)» ez dira lerro-jauziz zatitzen
  const loturik = (s) => s.replaceAll("–", "–\u2060");
  const zerrenda = ordutegia.tarteak.map((t) => loturik(`${tarteTestua(t)} (${egunakTestua(t.egunak)})`)).join(", ");
  return ordutegia.gaituta ? `Pizteko orduak: ${zerrenda}.` : `Ordutegia desgaituta: ${zerrenda} ez da betetzen.`;
}

/** Segundoak → «45 s», «12 min», «3 h 5 min», «2 egun 4 h». */
export function iraupenaTestua(s) {
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 === 0 ? `${h} h` : `${h} h ${min % 60} min`;
  const egunak = Math.floor(h / 24);
  return h % 24 === 0 ? `${egunak} egun` : `${egunak} egun ${h % 24} h`;
}

/** Igarotako segundoak → «orain», «duela 5 min», «duela 3 h», «duela 2 egun». */
export function duelaTestua(s) {
  if (s < 60) return "orain";
  if (s < 3600) return `duela ${Math.floor(s / 60)} min`;
  if (s < 86400) return `duela ${Math.floor(s / 3600)} h`;
  return `duela ${Math.floor(s / 86400)} egun`;
}

/** Zenbaki osoa, benetako minus ikurrarekin (−78), letra-tipo monoan marratxoa baino irakurgarriagoa. */
export function zenbakiaTestua(n) {
  return (n < 0 ? "\u2212" : "") + Math.abs(n).toString();
}

// «abiaraztea» gertaeraren xehetasuna (0..6), firmwareko AbiarazteMotiboa bezala.
export const ABIARAZTE_MOTIBOAK = [
  "arrazoi ezezaguna",
  "korrontea itzuli da", // «argia» oilategiko argiarekin nahas daiteke
  "softwarea",
  "akats larria",
  "zaintzaileak berrabiarazi du",
  "tentsio baxua",
  "konexiorik gabe denbora luzez",
];

/** Gertaera bat (erregistroa) → esaldia. releak: egoerako erreleak, «lehenetsia»-ren izena ateratzeko. */
export function gertaeraTestua(g, releak = []) {
  const aldiz = g.kopurua > 1 ? `${g.kopurua} aldiz ` : ""; // firmwareak etenak biltzen ditu: ordua lehenengoarena da
  const izena = () => releak[g.xehetasuna]?.izena ?? `${g.xehetasuna + 1}. errelea`;
  switch (g.mota) {
    case "abiaraztea":
      return `Abiarazi da: ${ABIARAZTE_MOTIBOAK[g.xehetasuna] ?? `${g.xehetasuna}. arrazoia`}`;
    case "wifi_etena":
      return `Wifia ${aldiz}eten da`;
    case "mqtt_etena":
      return `Zerbitzariarekiko konexioa ${aldiz}eten da`;
    case "ordua_lortua":
      return "Gailuak ordua lortu du";
    case "lehenetsia":
      return `${izena()} egoera lehenetsian jarri da`;
    case "biltegi_errorea":
      return "Memoria errorea";
    case "tenporizadorea_hasi":
      return `${izena()}: tenporizadorea hasi da`;
    case "tenporizadorea_amaitu":
      return `${izena()}: tenporizadorea amaitu da`;
    case "eskuz_piztu":
      return `${izena()} eskuz piztu da`;
    case "eskuz_itzali":
      return `${izena()} eskuz itzali da`;
    case "ordutegiak_piztu":
      return `${izena()} ordutegiak piztu du`;
    case "ordutegiak_itzali":
      return `${izena()} ordutegiak itzali du`;
    default:
      return g.mota; // firmware berriago baten mota: bere izenarekin
  }
}

// Gailuak agindu bat baztertzean (txabola/erantzuna) erakusten dena.
export const ERANTZUN_TESTUAK = {
  zaharregia: "Gailuak agindua baztertu du: mugikorraren ordua eta gailuarena ez datoz bat. Begiratu mugikorraren ordua.",
  ordurik_ez: "Gailuak ez du ordurik oraindik, eta ordurik gabe ez du agindurik onartzen. Itxaron minutu bat.",
  ordutegi_okerra: "Gailuak ordutegia baztertu du: tarteak ez dira zuzenak.",
  eduki_okerra: "Gailuak ez du agindua ulertu. Eguneratu aplikazioa.",
  rele_ezezaguna: "Gailuak ez du errele hori ezagutzen.",
  gai_ezezaguna: "Gailuak ez du agindu hori ezagutzen.",
};
