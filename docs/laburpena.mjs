// Gailuaren erregistroaren laburpena, arauekin (IArik gabe): zerk eskatzen duen adi egotea eta zer den informazioa soilik.
// Sarerik eta DOMik gabe: Node-n eta nabigatzailean berdin dabil (logika.mjs bezala). Probak: probak/laburpena.test.mjs
import { TXABOLA_ORDUA, ABIARAZTE_MOTIBOAK } from "./aurkezpena.mjs";

export const LABURPEN_LEIHOA_S = 86400; // azken 24 ordu (erabiltzaileak erabakita)
export const ERREGISTRO_LUZERA = 30; // src/konfigurazioa.h-ko ERREGISTRO_LUZERA: eraztuna beteta badago, gertaera zaharrak galdu dira
export const WIFI_ETEN_ADI_KOPURUA = 3; // wifi (edo MQTT) eten hauek edo gehiago leihoan = adi; gutxiago = informazioa
export const ADI_ITZALITA_RELEAK = ["pastor"]; // beti piztuta egon behar dutenak: tenporizadorerik gabe itzalita = adi
// «abiaraztea» gertaeraren motiboak (xehetasuna) adi eskatzen dutenak: 1 korrontea itzuli da, 3 akats larria, 4 watchdog, 5 tentsio baxua.
// 2 (softwarea) eta 6 (konexiorik gabe) informazioa dira.
const ADI_ABIARAZTE_MOTIBOAK = [1, 3, 4, 5];

const ETEN_MOTAK = ["wifi_etena", "mqtt_etena"];
const ADI_BEREAN_MOTAK = ["lehenetsia", "biltegi_errorea"]; // beti adi, zenbat aldiz gertatu den axola gabe
export const RELE_MOTAK = ["lehenetsia", "tenporizadorea_hasi", "tenporizadorea_amaitu",
  "eskuz_piztu", "eskuz_itzali", "ordutegiak_piztu", "ordutegiak_itzali"]; // xehetasuna = erreleen indizea

// Data-tartetik kanpoko zenbakia (NVS hondatua, adib.) ez da formatatzen: Intl-ek RangeError jaurtiko luke (Codex-en berrikuspena)
const ordua = (s) => { const d = new Date(s * 1000); return Number.isNaN(d.getTime()) ? "??:??" : TXABOLA_ORDUA.format(d); };
const zenbakia = (x) => typeof x === "number" && Number.isFinite(x);

function izenaEtaId(egoera, indizea) {
  const r = Array.isArray(egoera?.releak) ? egoera.releak[indizea] : undefined;
  return { id: r?.id ?? `errelea${indizea}`, izena: r?.izena ?? `${indizea + 1}. errelea` };
}

// «Wifia eten da (02:00)» edo «Wifia 14 aldiz eten da (02:00 – 04:00)». aurrea eta ondoren: esaldiaren zatiak aldiz-hitzaren bi aldeetan.
function esaldia(aurrea, ondoren, p) {
  let t = p.kopurua === 1 ? `${aurrea} ${ondoren}` : `${aurrea} ${p.kopurua} aldiz ${ondoren}`;
  if (p.lehena_s !== null) {
    t += ordua(p.lehena_s) === ordua(p.azkena_s) ? ` (${ordua(p.lehena_s)})` : ` (${ordua(p.lehena_s)} – ${ordua(p.azkena_s)})`;
  }
  return t.trim();
}

function puntuarenTestua(p, izena) {
  switch (p.mota) {
    case "wifi_etena": return esaldia("Wifia", "eten da", p);
    case "mqtt_etena": return esaldia("Zerbitzariarekiko konexioa", "eten da", p);
    case "abiaraztea": return esaldia("Gailua", `abiarazi da: ${ABIARAZTE_MOTIBOAK[p.xehetasuna] ?? `${p.xehetasuna}. arrazoia`}`, p);
    case "ordua_lortua": return esaldia("Gailuak ordua", "lortu du", p);
    case "biltegi_errorea": return esaldia("Memoria errorea", "gertatu da", p);
    case "lehenetsia": return esaldia(izena, "egoera lehenetsian jarri da", p);
    case "tenporizadorea_hasi": return esaldia(`${izena}: tenporizadorea`, "hasi da", p);
    case "tenporizadorea_amaitu": return esaldia(`${izena}: tenporizadorea`, "amaitu da", p);
    case "eskuz_piztu": return esaldia(`${izena} eskuz`, "piztu da", p);
    case "eskuz_itzali": return esaldia(`${izena} eskuz`, "itzali da", p);
    case "ordutegiak_piztu": return esaldia(`${izena} ordutegiak`, "piztu du", p);
    case "ordutegiak_itzali": return esaldia(`${izena} ordutegiak`, "itzali du", p);
    default: return esaldia(`«${p.mota}» gertaera`, "gertatu da", p); // firmware berriago baten mota: bere izenarekin, informazio gisa
  }
}

/** Leihoan sartzen diren gertaerak (ordena berean) eta eraztunaren «osoa» ikurra. */
export function leihokoGertaerak(gertaerak, orain_ms) {
  const ebaki_s = zenbakia(orain_ms) ? orain_ms / 1000 - LABURPEN_LEIHOA_S : -Infinity;
  const guztiak = gertaerak.filter((g) => g && typeof g === "object");
  const ordua_s = (g) => (zenbakia(g.ordua_s) ? g.ordua_s : null);
  // Berrabiarazi ondoren ordurik gabeko gertaerak daude: ordudun azken gertaera zaharraren ondoren badaude, leihoan sartzen dira.
  const azkenZaharra = guztiak.reduce((ind, g, i) => (ordua_s(g) !== null && ordua_s(g) < ebaki_s ? i : ind), -1);
  const barruan = guztiak.filter((g, i) => (ordua_s(g) !== null ? ordua_s(g) >= ebaki_s : i > azkenZaharra));
  // Eraztuna beteta eta zaharrenak ordurik ez badu, ordudun lehenengoa hartzen da (ordurik gabekoak lehenagokoak dira);
  // bat ere ez badago, ezin da jakin 24 h osorik dauden: «osoa» ez (Codex)
  const lehenOrduduna = guztiak.find((g) => ordua_s(g) !== null);
  const hasiera_s = lehenOrduduna ? ordua_s(lehenOrduduna) : null;
  const osoa = !(guztiak.length >= ERREGISTRO_LUZERA && (hasiera_s === null || hasiera_s > ebaki_s));
  return { barruan, osoa, noiztik_s: osoa ? (zenbakia(orain_ms) ? ebaki_s : null) : hasiera_s };
}

/**
 * Gertaerak taldekatzen ditu (mota eta, errele-gertaeretan, errelea) eta zerk eskatzen duen adi erabakitzen du.
 * ikuspegia = { egoera | null, freskoa, linean, ... } (aplikazioak kalkulatzen duena). Ez du inoiz salbuespenik jaurtitzen.
 * -> { maila: 'ondo' | 'adi' | 'ezezaguna', puntuak, noiztik_s, osoa, testua }
 */
export function gertaerakLaburtu(gertaerak, ikuspegia, orain_ms) {
  if (!Array.isArray(gertaerak)) {
    return { maila: "ezezaguna", puntuak: [], noiztik_s: null, osoa: false, testua: "Gailuaren erregistroaren zain." };
  }
  const egoera = ikuspegia?.egoera ?? null;
  const { barruan, osoa, noiztik_s } = leihokoGertaerak(gertaerak, orain_ms);

  const taldeak = new Map(); // gakoa -> puntua (lehen agertzeko ordenan)
  const izenak = new Map();
  for (const g of barruan) {
    const rele = RELE_MOTAK.includes(g.mota) && zenbakia(g.xehetasuna) ? izenaEtaId(egoera, g.xehetasuna) : null;
    const abiaraztea = g.mota === "abiaraztea" ? g.xehetasuna : undefined;
    const gakoa = `${g.mota}|${rele?.id ?? ""}|${abiaraztea ?? ""}`;
    let p = taldeak.get(gakoa);
    if (!p) {
      p = { mota: String(g.mota), kopurua: 0, lehena_s: null, azkena_s: null, adi: false, testua: "" };
      if (rele) p.releId = rele.id;
      if (abiaraztea !== undefined) p.xehetasuna = abiaraztea; // gehigarria: abiaraztea motibo bakoitzeko talde bat
      taldeak.set(gakoa, p);
      izenak.set(gakoa, rele?.izena);
    }
    p.kopurua += zenbakia(g.kopurua) ? g.kopurua : 1; // firmwareak etenak biltzen ditu; firmware zaharrak ez du eremu hau bidaltzen
    if (zenbakia(g.ordua_s)) {
      p.lehena_s = p.lehena_s === null ? g.ordua_s : Math.min(p.lehena_s, g.ordua_s);
      p.azkena_s = p.azkena_s === null ? g.ordua_s : Math.max(p.azkena_s, g.ordua_s);
    }
  }
  const puntuak = [];
  for (const [gakoa, p] of taldeak) {
    p.adi = ETEN_MOTAK.includes(p.mota) ? p.kopurua >= WIFI_ETEN_ADI_KOPURUA
      : ADI_BEREAN_MOTAK.includes(p.mota) ? true
      : p.mota === "abiaraztea" ? ADI_ABIARAZTE_MOTIBOAK.includes(p.xehetasuna)
      : false;
    p.testua = puntuarenTestua(p, izenak.get(gakoa));
    puntuak.push(p);
  }

  // Egoeratik datozen puntuak (erregistroaren ordenaren aurretik): gailua ez dago sarean, ordurik ez, memoria, beti-piztuta erreleak.
  const egoeraPuntuak = [];
  const adiPuntua = (mota, testua, releId) => egoeraPuntuak.push({ mota, ...(releId ? { releId } : {}), kopurua: 1, lehena_s: null, azkena_s: null, adi: true, testua });
  // Ziur ez badakigu (true ez bada), adi: ikuspegi txarrak ez du «Dena ondo» eman behar
  if (ikuspegia && ikuspegia.linean !== true) adiPuntua("linean_ez", "Gailua ez dago linean");
  else if (ikuspegia && ikuspegia.freskoa !== true) adiPuntua("datu_zaharrak", "Gailuaren datuak zaharrak dira");
  if (egoera && egoera.ordua_s === null) adiPuntua("ordurik_ez", "Gailuak ez du ordurik");
  if (egoera && egoera.biltegi_errorea === true) adiPuntua("egoera_biltegi_errorea", "Gailuaren memoriak errorea du");
  // Itzalita dagoen ala ez, egoera fidagarria denean bakarrik begiratzen da (gailua linean eta datu freskoekin).
  if (egoera && Array.isArray(egoera.releak) && ikuspegia.linean === true && ikuspegia.freskoa === true) {
    for (const r of egoera.releak) {
      if (r && ADI_ITZALITA_RELEAK.includes(r.id) && r.piztuta === false && !r.tenporizadorea) {
        adiPuntua("rele_itzalita", `${r.izena ?? r.id} itzalita dago, tenporizadorerik gabe`, r.id);
      }
    }
  }
  puntuak.unshift(...egoeraPuntuak);

  const adiak = puntuak.filter((p) => p.adi);
  const infoak = puntuak.filter((p) => !p.adi);
  const zerrenda = (l) => l.map((p) => p.testua).join(". ");
  const orduak = LABURPEN_LEIHOA_S / 3600;
  // Egoerarik gabe ezin da jakin pastorea piztuta dagoen: inoiz ez «Dena ondo» (Codex-en berrikuspena)
  const egoeraEzezaguna = !egoera;
  let testua = adiak.length
    ? `Adi: ${zerrenda(adiak)}.${infoak.length ? ` Gainera: ${zerrenda(infoak)}.` : ""}`
    : egoeraEzezaguna
      ? `Gailuaren egoeraren zain.${infoak.length ? ` ${zerrenda(infoak)}.` : ""}`
      : `Dena ondo.${infoak.length ? ` ${zerrenda(infoak)}.` : ` Azken ${orduak} orduetan ez da gertaera nabarmenik izan.`}`;
  if (!osoa) {
    testua += noiztik_s === null
      ? " Erregistroaren hasierak ez du ordurik." // ordurik gabe ez da «??:??» edo 1970eko ordu bat asmatzen
      : ` Erregistroak ${ordua(noiztik_s)} ordutik aurrerako datuak bakarrik ditu.`;
  }

  return { maila: adiak.length ? "adi" : egoeraEzezaguna ? "ezezaguna" : "ondo", puntuak, noiztik_s, osoa, testua };
}
