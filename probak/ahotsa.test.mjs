// docs/ahotsa.mjs-ren probak. Exekutatu proiektuaren karpetatik:  node --test probak/ahotsa.test.mjs
// Nabigatzailearen APIak ordezko objektuak dira: iPhone-ko portaera errealea (C3) ezin da hemen probatu.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { ahotsaBadago, entzun, esan } from "../docs/ahotsa.mjs";

let azkena; // sortu den azken ezagutza
class EzagutzaFalta {
  constructor() { azkena = this; this.abortDeiak = 0; }
  start() { this.hasita = true; }
  abort() { this.abortDeiak++; }
}
const emaitza = (t) => ({ results: [[{ transcript: t }]] });

const ahotsakJarri = (ahotsak) => {
  const deiak = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  globalThis.speechSynthesis = {
    getVoices: () => ahotsak,
    cancel: () => deiak.push("cancel"),
    speak: (e) => deiak.push(e),
  };
  return deiak;
};

afterEach(() => {
  delete globalThis.webkitSpeechRecognition;
  delete globalThis.SpeechRecognition;
  delete globalThis.speechSynthesis;
  delete globalThis.SpeechSynthesisUtterance;
});

const entzunProba = () => {
  globalThis.webkitSpeechRecognition = EzagutzaFalta;
  const jaso = { testuak: [], erroreak: [] };
  const kudeatzailea = entzun({ testua: (t) => jaso.testuak.push(t), errorea: (k) => jaso.erroreak.push(k) });
  return { jaso, kudeatzailea };
};

test("APIrik gabe: ahotsaBadago false eta errorea ez_dago", () => {
  assert.equal(ahotsaBadago(), false);
  const erroreak = [];
  const k = entzun({ testua() {}, errorea: (c) => erroreak.push(c) });
  assert.deepEqual(erroreak, ["ez_dago"]);
  k.gelditu();
});

test("«enciende la luz»: testua behin eta es-ES, esaldi bat, bitarteko emaitzarik gabe", () => {
  const { jaso } = entzunProba();
  assert.equal(ahotsaBadago(), true);
  assert.equal(azkena.lang, "es-ES");
  assert.equal(azkena.continuous, false);
  assert.equal(azkena.interimResults, false);
  assert.equal(azkena.maxAlternatives, 1);
  assert.equal(azkena.hasita, true);
  azkena.onresult(emaitza("  enciende la luz "));
  azkena.onend();
  assert.deepEqual(jaso.testuak, ["enciende la luz"]);
  assert.deepEqual(jaso.erroreak, []);
});

test("not-allowed errorea aldatu gabe pasatzen da", () => {
  const { jaso } = entzunProba();
  azkena.onerror({ error: "not-allowed" });
  azkena.onend();
  assert.deepEqual(jaso.erroreak, ["not-allowed"]);
});

test("emaitzarik eta errorerik gabe amaitzen bada: no-speech behin", () => {
  const { jaso } = entzunProba();
  azkena.onend();
  azkena.onend();
  assert.deepEqual(jaso.erroreak, ["no-speech"]);
  assert.deepEqual(jaso.testuak, []);
});

test("gelditu() bi aldiz ez du hausten, eta gero iristen den emaitza ez da pasatzen", () => {
  const { jaso, kudeatzailea } = entzunProba();
  kudeatzailea.gelditu();
  kudeatzailea.gelditu();
  azkena.onresult(emaitza("enciende la luz"));
  azkena.onerror({ error: "aborted" });
  azkena.onend();
  assert.deepEqual(jaso.testuak, []);
  assert.deepEqual(jaso.erroreak, []);
  assert.equal(azkena.abortDeiak, 1);
});

test("esan: ahots espainola badago, erabili eta lehen ezer ari bada, ezeztatu", () => {
  const es = { lang: "es-MX", name: "Paulina" };
  const deiak = ahotsakJarri([{ lang: "en-US" }, es]);
  esan("Hola");
  assert.equal(deiak[0], "cancel");
  assert.equal(deiak[1].voice, es);
  assert.equal(deiak[1].lang, "es-ES");
  assert.equal(deiak[1].text, "Hola");
});

test("esan: ahotsak kargatuta baina espainolik gabe: ez du hitz egiten", () => {
  const deiak = ahotsakJarri([{ lang: "en-US" }]);
  esan("Hola");
  assert.deepEqual(deiak, []);
});

test("esan: zerrenda hutsik (kargatu gabe): es-ES-rekin hitz egiten du", () => {
  const deiak = ahotsakJarri([]);
  esan("Hola");
  assert.equal(deiak[1].lang, "es-ES");
  assert.equal(deiak[1].voice, undefined);
});

test("esan: speechSynthesis gabe edo testu hutsarekin ez da ezer gertatzen", () => {
  assert.doesNotThrow(() => esan("Hola"));
  const deiak = ahotsakJarri([]);
  esan("");
  assert.deepEqual(deiak, []);
});

// Codex: iOS-en ezagutza gertaerarik gabe geldi daiteke → mugan «no-speech» behin, eta abort
test("ezagutza isilik: muga_ms pasata → errorea('no-speech') behin eta abort", async () => {
  globalThis.webkitSpeechRecognition = EzagutzaFalta;
  const erroreak = [];
  entzun({ testua: () => assert.fail("ez zen testurik espero"), errorea: (k) => erroreak.push(k), muga_ms: 20 });
  await new Promise((ebatzi) => setTimeout(ebatzi, 60));
  assert.deepEqual(erroreak, ["no-speech"]);
  assert.equal(azkena.abortDeiak, 1);
  azkena.onend?.(); // abort-aren ondoren iristen den onend-ak ez du bigarren errorerik ematen
  assert.deepEqual(erroreak, ["no-speech"]);
});
