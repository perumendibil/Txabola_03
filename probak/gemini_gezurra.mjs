// Gemini-ren fetch faltsua, eszenatoki bakoitzeko. gemini.test.mjs-k eta 6. moduluaren probak erabiltzen dute.
// Azken eskaera gordetzen du: fetchFn.azkena = { url, goiburuak (letra xehez), gorputza (testua), aukerak }.
// Ez du Google-ra inoiz deitzen.

const json = (egoera, gorputza) => new Response(JSON.stringify(gorputza), { status: egoera, headers: { "content-type": "application/json" } });

export const ESZENATOKIAK = {
  ok: () => json(200, { candidates: [{ content: { parts: [{ text: "Dena ondo" }] } }] }),
  "400_gakoa": () => json(400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.",
    status: "INVALID_ARGUMENT", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }] } }),
  "400_gakoa_mezua": () => json(400, { error: { code: 400, message: "API key expired. Please renew the API key." } }),
  "400_beste": () => json(400, { error: { code: 400, message: "Invalid JSON payload received.", status: "INVALID_ARGUMENT" } }),
  403: () => json(403, { error: { code: 403, message: "Permission denied.", status: "PERMISSION_DENIED" } }),
  404: () => json(404, { error: { code: 404, message: "models/xxx is not found.", status: "NOT_FOUND" } }),
  429: () => json(429, { error: { code: 429, message: "Quota exceeded.", status: "RESOURCE_EXHAUSTED" } }),
  500: () => json(500, { error: { code: 500, message: "Internal error.", status: "INTERNAL" } }),
  503: () => json(503, { error: { code: 503, message: "This model is currently experiencing high demand.", status: "UNAVAILABLE" } }),
  json_txarra: () => new Response("<html>ez da JSON</html>", { status: 200 }),
  "302": () => new Response("", { status: 302 }),
};

/** eszenatokia: ESZENATOKIAK-en izen bat, «sarea» (fetch-ek huts egiten du) edo «isilik» (ez du inoiz erantzuten). */
export function gezurraSortu(eszenatokia) {
  const fetchFn = (url, aukerak = {}) => {
    fetchFn.azkena = { url: String(url), goiburuak: Object.fromEntries(Object.entries(aukerak.headers ?? {}).map(([k, b]) => [k.toLowerCase(), b])),
      gorputza: aukerak.body, aukerak };
    if (eszenatokia === "sarea") return Promise.reject(new TypeError("Failed to fetch"));
    if (eszenatokia === "isilik") {
      return new Promise((_, huts) => {
        aukerak.signal?.addEventListener("abort", () => huts(new DOMException("The operation was aborted.", "AbortError")));
      });
    }
    if (!(eszenatokia in ESZENATOKIAK)) throw new Error(`eszenatoki ezezaguna: ${eszenatokia}`);
    return Promise.resolve(ESZENATOKIAK[eszenatokia]());
  };
  fetchFn.azkena = null;
  return fetchFn;
}
