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

const ORDUA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Editatzen ari den ordutegia erregelan aurreikusteko: bete gabeko edo okerreko tarteak kanpoan uzten dira
 * (erabiltzailea idazten ari da; balidazio osoa gordetzean egiten da).
 */
export function zirriborroaErakusteko(zirriborroa) {
  return {
    gaituta: zirriborroa.gaituta,
    tarteak: zirriborroa.tarteak.filter((t) => ORDUA.test(t.piztu) && ORDUA.test(t.itzali) && t.piztu !== t.itzali),
  };
}

/** Zirriborroa gailuan gordetakoaren desberdina den («Gorde gabe» erakusteko). */
export function zirriborroaAldatuta(zirriborroa, gordea) {
  // Tarterik gabe «gaituta» ez da ezer: editoreak hutsik dagoena gaituta irekitzen du, eta hori ez da aldaketa
  if (zirriborroa.tarteak.length === 0 && gordea.tarteak.length === 0) return false;
  const laburra = (o) => JSON.stringify([o.gaituta, o.tarteak.map((t) => [t.piztu, t.itzali])]);
  return laburra(zirriborroa) !== laburra(gordea);
}

/** Erreleko txartelaren azpiko esaldia. */
export function ordutegiLaburpena(ordutegia) {
  if (ordutegia.tarteak.length === 0) return "Ordutegirik ez.";
  const zerrenda = ordutegia.tarteak.map(tarteTestua).join(", ");
  // Erregelako zati berdeak pizteko orduak dira; marratuak, desgaitutako ordutegi batenak (ez dira betetzen)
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
  switch (g.mota) {
    case "abiaraztea":
      return `Abiarazi da: ${ABIARAZTE_MOTIBOAK[g.xehetasuna] ?? `${g.xehetasuna}. arrazoia`}`;
    case "wifi_etena":
      return "Wifia eten da";
    case "mqtt_etena":
      return "Zerbitzariarekiko konexioa eten da";
    case "ordua_lortua":
      return "Gailuak ordua lortu du";
    case "lehenetsia":
      return `${releak[g.xehetasuna]?.izena ?? `${g.xehetasuna + 1}. errelea`} egoera lehenetsian jarri da`;
    case "biltegi_errorea":
      return "Memoria errorea";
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
