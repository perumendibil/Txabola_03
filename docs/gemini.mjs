// docs/gemini.mjs: Gemini-ra deitzen duen modulu bakarra eta Gemini-ren gakoa gordetzen duena (localStorage).
// Ez du DOM-ik erabiltzen. PLAN-jarvis.md, «4 · gemini.mjs».

// Eredu finkoa, ez «-latest» aliasa: aliasak ez du esaten zein eredu den, eta kupoa ereduaren araberakoa da
// (C2, 2026-12-21, maila librea: 3.5 eta 3.1 Flash Lite 500 eskaera egunean; 2.5 Flash Lite 20 bakarrik).
// C1-en aliasaren kalitate bera eman du. Google-k kentzen badu (404), hemen aldatu.
export const GEMINI_EREDUA = "gemini-3.5-flash-lite";
export const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EREDUA}:generateContent`;
export const GEMINI_MUGA_MS = 10000; // mugikorrean 10 s baino gehiago itxarotea ez da erabilgarria
const GAKO_LUZERA_MAX = 200; // Googlek gakoaren formatua aldatu du (53 karaktere, puntuarekin): luzera soilik mugatzen da

const GAKO_GAKOA = "txabola.gemini";
const LABURPEN_GAKOA = "txabola.jarvis.laburpena";

// ---------------------------------------------------------------------------
// Deia
// ---------------------------------------------------------------------------

// Google-k 400 bat itzultzen du gako txarrarentzat; eskaera txarretik bereizteko gorputza begiratu behar da.
function gakoOkerraDa(gorputza) {
  const errorea = gorputza?.error;
  if (!errorea) return false;
  if (Array.isArray(errorea.details) && errorea.details.some((x) => x?.reason === "API_KEY_INVALID")) return true;
  return /api key/i.test(String(errorea.message ?? ""));
}

async function errorKodea(erantzuna) {
  const egoera = erantzuna.status;
  if (egoera === 400) {
    let gorputza = null;
    try { gorputza = await erantzuna.json(); } catch { /* gorputza ez da JSON: ez da gako-akatsa */ }
    // Beste 400 bat gure eskaera txarra da; ez dago kode zehatzagorik, «erantzun_okerra» da zintzoena.
    return gakoOkerraDa(gorputza) ? "gako_okerra" : "erantzun_okerra";
  }
  if (egoera === 401 || egoera === 403) return "gako_okerra";
  if (egoera === 404) return "eredua";
  if (egoera === 429) return "kupoa";
  if (egoera >= 500) return "zerbitzaria";
  return "erantzun_okerra"; // beste edozein egoera (3xx, 4xx arraroak)
}

/** → { ok: true, json } | { ok: false, errorea }. Sarearen akatsengatik ez du inoiz salbuespenik botatzen. */
export async function geminiDeitu(gakoa, gorputza, { fetchFn = fetch, muga_ms = GEMINI_MUGA_MS } = {}) {
  if (typeof gakoa !== "string" || gakoa.trim() === "") return { ok: false, errorea: "gakorik_ez" };

  const kontrola = new AbortController();
  let denboraAgortuta = false;
  const tenporizadorea = setTimeout(() => { denboraAgortuta = true; kontrola.abort(); }, muga_ms);
  try {
    const erantzuna = await fetchFn(GEMINI_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": gakoa.trim() }, // gakoa goiburuan soilik, ez URLan
      body: JSON.stringify(gorputza),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: kontrola.signal,
    });
    if (!erantzuna.ok) {
      const kodea = await errorKodea(erantzuna);
      // 400aren gorputza irakurtzean moztu bada, errorKodea-k ez daki: denbora da benetako arrazoia (Codex)
      return { ok: false, errorea: denboraAgortuta ? "denbora" : kodea };
    }
    try {
      return { ok: true, json: await erantzuna.json() };
    } catch (e) {
      if (denboraAgortuta) throw e; // gorputza irakurtzen ari zela moztu da: behean 'denbora' bihurtzen da
      return { ok: false, errorea: "erantzun_okerra" }; // 200 baina ez da JSON
    }
  } catch {
    // Mezua ez da inprimatzen eta ez da itzultzen: gakoa ez da inon agertu behar.
    return { ok: false, errorea: denboraAgortuta ? "denbora" : "sarea" };
  } finally {
    clearTimeout(tenporizadorea);
  }
}

// ---------------------------------------------------------------------------
// Gakoa eta laburpena localStorage-n (sarea.mjs-ren saioaren eredu bera; ez da inportatzen)
// ---------------------------------------------------------------------------

function gakoaBalidatu(gakoa) {
  if (typeof gakoa !== "string") return false;
  const garbia = gakoa.trim();
  return garbia !== "" && garbia === gakoa && !/\s/.test(garbia) && garbia.length <= GAKO_LUZERA_MAX;
}

function irakurri(izena) {
  try {
    return globalThis.localStorage.getItem(izena);
  } catch (e) {
    console.warn("localStorage ezin da irakurri:", e.message); // adib. nabigatzailearen modu pribatua
    return null;
  }
}

export function gakoaGorde(gakoa) {
  if (!gakoaBalidatu(gakoa)) throw new RangeError("Gemini-ren gakoa ez da gordetzen: hutsik dago, zuriuneak ditu edo luzeegia da.");
  globalThis.localStorage.setItem(GAKO_GAKOA, gakoa);
}

/** → string | null (ezer gordeta ez badago edo balioa baliogabea bada) */
export function gakoaKargatu() {
  const gakoa = irakurri(GAKO_GAKOA);
  return gakoaBalidatu(gakoa) ? gakoa : null;
}

export function gakoaAhaztu() {
  globalThis.localStorage.removeItem(GAKO_GAKOA);
}

// «laburpenGakoa» erregistroaren gako-katea da (jarvis.mjs-ren laburpenGakoa()), EZ Gemini-ren gakoa.
export function laburpenaGorde({ laburpenGakoa, testua, sortua_ms }) {
  if (typeof laburpenGakoa !== "string" || typeof testua !== "string" || !Number.isFinite(sortua_ms)) {
    throw new RangeError("laburpena ez da gordetzen: laburpenGakoa eta testua testuak izan behar dira, sortua_ms zenbaki bat.");
  }
  globalThis.localStorage.setItem(LABURPEN_GAKOA, JSON.stringify({ laburpenGakoa, testua, sortua_ms }));
}

/** → { laburpenGakoa, testua, sortua_ms } | null */
export function laburpenaKargatu() {
  const jatorrizkoa = irakurri(LABURPEN_GAKOA);
  if (jatorrizkoa === null) return null;
  try {
    const o = JSON.parse(jatorrizkoa);
    const ondo = o !== null && typeof o === "object" && typeof o.laburpenGakoa === "string"
      && typeof o.testua === "string" && Number.isFinite(o.sortua_ms);
    return ondo ? { laburpenGakoa: o.laburpenGakoa, testua: o.testua, sortua_ms: o.sortua_ms } : null;
  } catch (e) {
    if (e instanceof SyntaxError) return null; // hautsita: laburpen berri bat eskatuko da
    throw e;
  }
}
