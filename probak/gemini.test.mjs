// docs/gemini.mjs-ren probak, fetch faltsuarekin (gemini_gezurra.mjs). Google-ra ez da inoiz deitzen.
//   node --test probak/gemini.test.mjs
// EZ da probatzen: Google erreala (C1-n eskuz egiaztatu da, 2026-12-21).
import test from "node:test";
import assert from "node:assert/strict";
import {
  geminiDeitu, gakoaGorde, gakoaKargatu, gakoaAhaztu, laburpenaGorde, laburpenaKargatu, GEMINI_URL, GEMINI_MUGA_MS,
} from "../docs/gemini.mjs";
import { gezurraSortu } from "./gemini_gezurra.mjs";
import { GEMINI_ERROREAK } from "../docs/jarvis.mjs";

const GAKOA = "ABCD.efghijklmnopqrstuvwxyz0123456789-_ABCDEFGHIJKLMN"; // formatu berria (puntuarekin), asmatua
const GORPUTZA = { contents: [{ parts: [{ text: "kaixo" }] }] };

test("200 → ok eta json-a", async () => {
  const f = gezurraSortu("ok");
  const e = await geminiDeitu(GAKOA, GORPUTZA, { fetchFn: f });
  assert.equal(e.ok, true);
  assert.equal(e.json.candidates[0].content.parts[0].text, "Dena ondo");
  assert.equal(GEMINI_MUGA_MS, 10000);
});

const KASUAK = [
  ["400_gakoa", "gako_okerra"], ["400_gakoa_mezua", "gako_okerra"], ["403", "gako_okerra"], ["404", "eredua"],
  ["429", "kupoa"], ["500", "zerbitzaria"], ["503", "zerbitzaria"], ["sarea", "sarea"],
  ["400_beste", "erantzun_okerra"], ["json_txarra", "erantzun_okerra"], ["302", "erantzun_okerra"],
];
for (const [eszenatokia, espero] of KASUAK) {
  test(`${eszenatokia} → ${espero}`, async () => {
    const e = await geminiDeitu(GAKOA, GORPUTZA, { fetchFn: gezurraSortu(eszenatokia) });
    assert.deepEqual(e, { ok: false, errorea: espero });
    assert.ok(espero in GEMINI_ERROREAK, "jarvis.mjs-k ez du kode hau ezagutzen");
  });
}

test("isilik: muga_ms pasata → 'denbora'", async () => {
  const hasiera = Date.now();
  const e = await geminiDeitu(GAKOA, GORPUTZA, { fetchFn: gezurraSortu("isilik"), muga_ms: 50 });
  assert.deepEqual(e, { ok: false, errorea: "denbora" });
  assert.ok(Date.now() - hasiera < 1000);
});

test("gakorik ez: 'gakorik_ez' eta fetch-i ez zaio deitzen", async () => {
  for (const gakoa of ["", "   ", null, undefined]) {
    const f = gezurraSortu("ok");
    assert.deepEqual(await geminiDeitu(gakoa, GORPUTZA, { fetchFn: f }), { ok: false, errorea: "gakorik_ez" });
    assert.equal(f.azkena, null);
  }
});

test("gakoa goiburuan dago eta ez URLan; cookie-rik eta referrer-rik ez", async () => {
  const f = gezurraSortu("ok");
  await geminiDeitu(GAKOA, GORPUTZA, { fetchFn: f });
  const a = f.azkena;
  assert.equal(a.url, GEMINI_URL);
  assert.ok(!a.url.includes(GAKOA) && !a.url.includes("key="));
  assert.equal(a.goiburuak["x-goog-api-key"], GAKOA);
  assert.equal(a.goiburuak["content-type"], "application/json");
  assert.equal(a.aukerak.method, "POST");
  assert.equal(a.aukerak.credentials, "omit");
  assert.equal(a.aukerak.referrerPolicy, "no-referrer");
  assert.deepEqual(JSON.parse(a.gorputza), GORPUTZA);
  assert.ok(!a.gorputza.includes(GAKOA));
});

test("kontsola isilik: gakoa ez da inoiz agertzen, ezta akatsetan ere", async (t) => {
  const idatzia = [];
  for (const m of ["log", "warn", "error", "info", "debug"]) t.mock.method(console, m, (...a) => idatzia.push(a.join(" ")));
  const guztia = [];
  for (const [eszenatokia] of [["ok"], ...KASUAK, ["isilik"]]) {
    guztia.push(JSON.stringify(await geminiDeitu(GAKOA, GORPUTZA, { fetchFn: gezurraSortu(eszenatokia), muga_ms: 30 })));
  }
  // fetch-ak berak gakoa duen akatsa botatzen badu ere, ez da ihes egiten
  const hutsa = () => Promise.reject(new Error(`huts egin du ${GAKOA}`));
  guztia.push(JSON.stringify(await geminiDeitu(GAKOA, GORPUTZA, { fetchFn: hutsa })));
  assert.ok(!idatzia.join("\n").includes(GAKOA));
  assert.ok(!guztia.join("\n").includes(GAKOA));
});

// Node-k ez du localStorage erabilgarririk: ordezko sinple bat (sarea.test.mjs-ren eredua)
function jarriLocalStorage() {
  const datuak = new Map();
  const ls = {
    getItem: (g) => (datuak.has(g) ? datuak.get(g) : null),
    setItem: (g, b) => datuak.set(g, String(b)),
    removeItem: (g) => datuak.delete(g),
  };
  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
  return ls;
}

test("gakoa: gorde, kargatu (puntuarekin) eta ahaztu", () => {
  jarriLocalStorage();
  assert.equal(gakoaKargatu(), null);
  gakoaGorde(GAKOA);
  assert.equal(gakoaKargatu(), GAKOA);
  gakoaAhaztu();
  assert.equal(gakoaKargatu(), null);
});

test("gakoa: hutsik, zuriuneekin edo luzeegia → RangeError", () => {
  const ls = jarriLocalStorage();
  for (const txarra of ["", "  ", "a b", " abc", "abc\n", "x".repeat(201), null, 42]) {
    assert.throws(() => gakoaGorde(txarra), RangeError, JSON.stringify(txarra));
  }
  assert.equal(ls.getItem("txabola.gemini"), null);
});

test("gakoa: localStorage-n zaborra → null, salbuespenik gabe", () => {
  const ls = jarriLocalStorage();
  for (const zaborra of ["", "  ", "a b", "x".repeat(300)]) {
    ls.setItem("txabola.gemini", zaborra);
    assert.equal(gakoaKargatu(), null, JSON.stringify(zaborra));
  }
});

test("laburpena: gorde eta kargatu", () => {
  jarriLocalStorage();
  assert.equal(laburpenaKargatu(), null);
  const l = { laburpenGakoa: "12|345", testua: "Dena ondo", sortua_ms: 1700000000000 };
  laburpenaGorde(l);
  assert.deepEqual(laburpenaKargatu(), l);
  assert.throws(() => laburpenaGorde({ laburpenGakoa: 1, testua: "x", sortua_ms: 1 }), RangeError);
});

test("laburpena: forma okerra edo zaborra → null", () => {
  const ls = jarriLocalStorage();
  for (const zaborra of ["{hautsita", "", "null", "[]", "42", '"testua"', '{"testua":"x"}',
    '{"laburpenGakoa":"a","testua":"x","sortua_ms":"gaur"}', '{"laburpenGakoa":1,"testua":"x","sortua_ms":1}']) {
    ls.setItem("txabola.jarvis.laburpena", zaborra);
    assert.equal(laburpenaKargatu(), null, zaborra);
  }
});

test("localStorage ezin da irakurri (modu pribatua) → null", (t) => {
  t.mock.method(console, "warn", () => {});
  Object.defineProperty(globalThis, "localStorage", { value: { getItem() { throw new Error("blokeatuta"); } }, configurable: true, writable: true });
  assert.equal(gakoaKargatu(), null);
  assert.equal(laburpenaKargatu(), null);
});

// Codex: 400aren gorputza irakurtzean moztuz gero → 'denbora', ez 'erantzun_okerra'
test("400 baten gorputza irakurtzean muga_ms pasata → 'denbora'", async () => {
  const f = (_, { signal }) => Promise.resolve({
    ok: false, status: 400,
    json: () => new Promise((_ebatzi, ukatu) =>
      signal.addEventListener("abort", () => ukatu(new DOMException("aborted", "AbortError")), { once: true })),
  });
  assert.deepEqual(await geminiDeitu("proba-gakoa", {}, { fetchFn: f, muga_ms: 10 }), { ok: false, errorea: "denbora" });
});
