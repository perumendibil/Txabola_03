// docs/jarvis.mjs-ren probak. Exekutatu proiektuaren karpetatik:  node --test probak/jarvis.test.mjs
// Gemini-ren erantzunak eskuz idatzitako objektuak dira: ez dago sarerik, ez gakorik, ez kuporik.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  testuinguruaSortu, laburpenEskaera, txatEskaera, erantzunaIrakurri, ekintzaProposatu, ordutegiTestua, laburpenGakoa,
  GEMINI_ERROREAK, LABURPEN_ERROREAK, HISTORIA_MAX_TXANDA, GALDERA_MAX_KARAKTERE, galderaBakarrikDa,
  HESI_ABISUA, hesiAbisuarekin, iraupenaGaldetuBeharDa, ordutegiJarraipena, datuAsmatuak,
} from "../docs/jarvis.mjs";
import {
  oroimenaKargatu, hasierakoMezua, norNaiz, energizadoreaEntzun, oroimenZerrenda, oharraEgiaztatu, oharErantzuna, txataGorde, txataKargatu, noizEs,
} from "../docs/nortasuna.mjs";
import { gertaerakLaburtu } from "../docs/laburpena.mjs";
import { egoeraIrakurri, erregistroaIrakurri } from "../docs/logika.mjs";

// 2026-12-21 12:00 UTC = 13:00 Madrilen (astelehena)
const ORAIN_MS = Date.UTC(2026, 11, 21, 12, 0, 0);
const ORAIN_S = ORAIN_MS / 1000;

const ordutegiaFranjak = (tarteak, gaituta = true) => ({ gaituta, mota: "franjak", tarteak });
const eraikiRele = (id, izena, piztuta, ordutegia, gehiago = {}) =>
  ({ id, izena, piztuta, abisatu_berriz_piztean: id === "pastor", ordutegia, gaur: [], tenporizadorea: null, ...gehiago });
const egoeraBasea = (aldaketak = {}) => ({
  bertsioa: 2, ordua_s: ORAIN_S, ntp_s: ORAIN_S, piztuta_s: 1000, eten_laburrak: 0, biltegi_errorea: false, tarte_max: 4,
  releak: [
    eraikiRele("pastor", "Pastorea", true, ordutegiaFranjak([], false)),
    eraikiRele("oiloargi", "Oilo argia", false, ordutegiaFranjak([{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }])),
  ],
  sentsoreak: [], ...aldaketak,
});
const ikuspegia = (egoeraAldaketak = {}, gehiago = {}) =>
  ({ egoera: egoeraBasea(egoeraAldaketak), freskoa: true, linean: true, zainak: [], ...gehiago });
const piztuta = (iku, id, balioa, gehiago = {}) => {
  const r = iku.egoera.releak.find((x) => x.id === id);
  Object.assign(r, { piztuta: balioa }, gehiago);
  return iku;
};

const ekintza = (a, iku = ikuspegia()) => ekintzaProposatu([a], iku);
const ezinDa = (emaitza, patroia) => {
  assert.equal(emaitza.mota, "ezin", JSON.stringify(emaitza));
  assert.equal(typeof emaitza.testua, "string");
  if (patroia) assert.match(emaitza.testua, patroia);
};
const ordutegia = (tarteak, gaituta = true) => ({ gaituta, mota: "franjak", tarteak });

// ---------------------------------------------------------------------------
// Erreleak
// ---------------------------------------------------------------------------

test("relé: encender -> pregunta con el nombre del relé que da egoera", () => {
  const iku = piztuta(ikuspegia(), "pastor", false);
  const e = ekintza({ rele_id: "pastor", piztu: true }, iku);
  assert.equal(e.mota, "galdera");
  assert.equal(e.galdera, "Voy a encender la valla, que está apagada. Tendrá corriente: que no haya nadie en el hilo. ¿Lo hago?");
  assert.deepEqual(e.ekintza, { releId: "pastor", piztu: true, iraupena_s: 0 });
});

test("relé: apagar la luz sin temporizador", () => {
  const iku = piztuta(ikuspegia(), "oiloargi", true);
  assert.equal(ekintza({ rele_id: "oiloargi", piztu: false }, iku).galdera, "Voy a apagar la luz de las gallinas, que está encendida, salvo que su horario mande otra cosa. ¿Lo hago?");
});

test("temporizador: 600 s -> «10 min», cómo está ahora y cómo quedará, con el aviso de la valla", () => {
  const e = ekintza({ rele_id: "pastor", piztu: false, iraupena_s: 600 });
  assert.equal(e.mota, "galdera");
  assert.deepEqual(e.ekintza, { releId: "pastor", piztu: false, iraupena_s: 600 });
  assert.match(e.galdera, /apagar la valla 10 min\. Ahora está encendida y después volverá a estarlo\./);
  assert.match(e.galdera, /Puede volver a tener corriente: no toques el hilo sin desenchufar antes el energizador, a mano\./);
});

// Codex: el Pastorea apagado y con un horario que lo enciende durante el temporizador → también avisa
test("temporizador: apagar el Pastorea ya apagado, con horario activado -> «salvo que el horario…» y el aviso de la valla", () => {
  const iku = piztuta(ikuspegia(), "pastor", false, { ordutegia: ordutegiaFranjak([{ piztu: "13:10", itzali: "13:20", egunak: "1000000" }]) });
  const e = ekintza({ rele_id: "pastor", piztu: false, iraupena_s: 900 }, iku);
  assert.equal(e.mota, "galdera");
  assert.match(e.galdera, /salvo que su horario mande otra cosa/);
  assert.match(e.galdera, /Puede volver a tener corriente/);
});

// Codex: egoera rota (egoeraIrakurri no la deja pasar, pero) → 'ezin', nunca una excepción
test("egoera rota: relé null o tarteak null -> 'ezin', sin excepción", () => {
  const conNull = ikuspegia();
  conNull.egoera.releak.unshift(null);
  ezinDa(ekintza({ rele_id: "pastor", piztu: false }, conNull));
  const sinTarteak = ikuspegia();
  sinTarteak.egoera.releak[1].ordutegia.tarteak = null;
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([{ piztu: "18:00", itzali: "20:00" }]) }, sinTarteak));
});

test("temporizador: la luz apagada, encendida 90 min -> «1 h 30 min», después apagada, sin aviso de valla", () => {
  const e = ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 5400 });
  assert.match(e.galdera, /encender la luz de las gallinas 1 h 30 min\. Ahora está apagada y después volverá a estarlo/);
  assert.doesNotMatch(e.galdera, /valla/);
});

test("temporizador: duraciones no redondas y los extremos del rango", () => {
  assert.match(ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 90 }).galdera, /gallinas 1 min 30 s\./);
  assert.match(ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 60 }).galdera, /gallinas 1 min\./);
  assert.match(ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 86400 }).galdera, /gallinas 24 h\./);
});

test("temporizador con un temporizador ya en marcha: «después» sale de ondoren y avisa de que lo sustituye", () => {
  const iku = piztuta(ikuspegia(), "pastor", false, { tenporizadorea: { amaiera_s: ORAIN_S + 300, piztuta: false, ondoren: true } });
  const e = ekintza({ rele_id: "pastor", piztu: false, iraupena_s: 600 }, iku);
  assert.match(e.galdera, /Ahora está apagada y después quedará encendida/);
  assert.match(e.galdera, /Sustituye al temporizador/);
});

test("temporizador con horario activado: avisa de que el horario puede decidir", () => {
  const e = ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 600 });
  assert.match(e.galdera, /salvo que su horario mande otra cosa/);
});

test("orden sin temporizador con un temporizador en marcha del mismo estado: no es «ya está», cancela el temporizador", () => {
  const iku = piztuta(ikuspegia(), "pastor", false, { tenporizadorea: { amaiera_s: ORAIN_S + 300, piztuta: false, ondoren: true } });
  const e = ekintza({ rele_id: "pastor", piztu: false }, iku);
  assert.equal(e.mota, "galdera");
  assert.match(e.galdera, /cancela el temporizador/);
});

test("relé: el estado que ya tiene, sin temporizador -> ezin", () => {
  ezinDa(ekintza({ rele_id: "pastor", piztu: true }), /^La valla ya está encendida\.$/);
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: false }), /^La luz de las gallinas ya está apagada\.$/);
});

test("[] -> ezer", () => {
  assert.deepEqual(ekintzaProposatu([], ikuspegia()), { mota: "ezer" });
});

test("relé: errores, todos «ezin» con motivo", () => {
  const iku = piztuta(ikuspegia(), "pastor", false);
  ezinDa(ekintza({ rele_id: "valla", piztu: true }, iku), /No conozco ese relé/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: true, iraupena_s: 30 }, iku), /entre 1 min y 24 h/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: true, iraupena_s: 100000 }, iku), /entre 1 min y 24 h/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: true, iraupena_s: 90.5 }, iku), /entre 1 min y 24 h/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: true, iraupena_s: "600" }, iku), /entre 1 min y 24 h/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: true, iraupena_s: null }, iku), /entre 1 min y 24 h/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: "true" }, iku), /encender o apagar/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: "false" }, iku), /encender o apagar/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: 1 }, iku), /encender o apagar/);
  ezinDa(ekintza({ rele_id: "pastor", piztu: null }, iku), /encender o apagar/);
  ezinDa(ekintza({ rele_id: 7, piztu: true }, iku), /No conozco ese relé/);
  ezinDa(ekintza({ piztu: true }, iku), /No conozco ese relé/);
});

test("relé: 2 acciones -> «Pídemelo de una en una»", () => {
  const iku = piztuta(ikuspegia(), "pastor", false);
  ezinDa(ekintzaProposatu([{ rele_id: "pastor", piztu: true }, { rele_id: "oiloargi", piztu: true }], iku), /de una en una/);
});

test("relé: gailua fuera de línea, datos viejos, sin estado -> ezin", () => {
  const iku = piztuta(ikuspegia(), "pastor", false);
  const a = { rele_id: "pastor", piztu: true };
  ezinDa(ekintzaProposatu([a], { ...iku, linean: false }), /no está en línea o sus datos son viejos/);
  ezinDa(ekintzaProposatu([a], { ...iku, freskoa: false }), /no está en línea o sus datos son viejos/);
  ezinDa(ekintzaProposatu([a], { ...iku, egoera: null }), /no está en línea o sus datos son viejos/);
});

test("relé: sin hora solo vale encender sin temporizador; orden pendiente -> ezin", () => {
  const ordurikGabe = piztuta(ikuspegia({ ordua_s: null }), "pastor", false);
  assert.equal(ekintza({ rele_id: "pastor", piztu: true }, ordurikGabe).mota, "galdera");
  ezinDa(ekintza({ rele_id: "pastor", piztu: true, iraupena_s: 600 }, ordurikGabe), /todavía no tiene hora/);
  const apagar = piztuta(ikuspegia({ ordua_s: null }), "oiloargi", true);
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: false }, apagar), /todavía no tiene hora/);
  const zain = piztuta(ikuspegia(), "pastor", false, {});
  zain.zainak = [{ releId: "pastor", bidalita_ms: ORAIN_MS, piztu: true }];
  ezinDa(ekintza({ rele_id: "pastor", piztu: true }, zain), /esperando confirmación/);
});

test("acción con piztu y ordutegia, o con ninguno, o con campos de más -> ezin", () => {
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: true, ordutegia: ordutegia([]) }), /no las dos cosas ni ninguna/);
  ezinDa(ekintza({ rele_id: "oiloargi" }), /no las dos cosas ni ninguna/);
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: true, brillo: 5 }), /No he entendido/);
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([]), iraupena_s: 600 }), /no lleva temporizador/);
});

// C1: el esquema exige iraupena_s, así que Gemini manda 0 también con un horario
test("horario con iraupena_s: 0 (como lo manda Gemini) -> galdera", () => {
  const e = ekintza({ rele_id: "oiloargi", iraupena_s: 0, ordutegia: ordutegia([{ piztu: "18:00", itzali: "20:00" }]) });
  assert.equal(e.mota, "galdera");
  assert.deepEqual(Object.keys(e.ekintza).sort(), ["ordutegia", "releId"]);
});
test("entradas raras: nunca una excepción, siempre «ezin» (o «ezer»)", () => {
  const iku = ikuspegia();
  for (const x of [null, undefined, 5, "pastor", {}, { 0: 1 }]) ezinDa(ekintzaProposatu(x, iku));
  for (const a of [null, undefined, 5, "x", [], [[]], true]) ezinDa(ekintzaProposatu([a], iku));
  ezinDa(ekintzaProposatu(JSON.parse('[{"rele_id":"oiloargi","piztu":true,"__proto__":{"x":1}}]'), iku));
  ezinDa(ekintzaProposatu(Array.from({ length: 100000 }, () => ({ rele_id: "pastor", piztu: true })), iku), /de una en una/);
  for (const i of [null, undefined, 5, {}, { egoera: 5 }, { egoera: { releak: 5 } }, { egoera: { releak: [] }, freskoa: true, linean: true, zainak: null }]) {
    ezinDa(ekintzaProposatu([{ rele_id: "pastor", piztu: true }], i));
    ezinDa(ekintzaProposatu([{ rele_id: "pastor", ordutegia: ordutegia([]) }], i));
  }
});

// ---------------------------------------------------------------------------
// Ordutegiak
// ---------------------------------------------------------------------------

test("horario: oiloargi 07:00-09:00 lun-vie -> pregunta con «Ahora:» y «Nuevo:» completos", () => {
  const e = ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }, { piztu: "18:00", itzali: "21:30" }]) });
  assert.equal(e.mota, "galdera");
  assert.equal(e.galdera, [
    "Cambio el horario de la luz de las gallinas.",
    "Ahora: 07:00–09:00 (lun–vie).",
    "Nuevo: 07:00–09:00 (lun–vie), 18:00–21:30 (todos los días).",
    "¿Lo hago?",
  ].join("\n"));
  // lo que se propone es lo que se enviará: franjas con egunak completos
  assert.deepEqual(e.ekintza, {
    releId: "oiloargi",
    ordutegia: ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }, { piztu: "18:00", itzali: "21:30", egunak: "1111111" }]),
  });
});

test("horario: las franjas se ordenan por la hora de encendido (después de validarlas)", () => {
  const e = ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([{ piztu: "18:00", itzali: "21:30" }, { piztu: "06:00", itzali: "08:00" }]) });
  assert.deepEqual(e.ekintza.ordutegia.tarteak.map((t) => t.piztu), ["06:00", "18:00"]);
});

test("horario: el Pastorea con un horario activado lleva el «Ojo»; desactivado no", () => {
  const e = ekintza({ rele_id: "pastor", ordutegia: ordutegia([{ piztu: "07:00", itzali: "09:00" }]) });
  assert.equal(e.mota, "galdera");
  assert.match(e.galdera, /Ojo: con este horario Pastorea se apagará fuera de esas horas\./);
  assert.match(e.galdera, /Ahora: desactivado \(sin franjas\)\./);
  const d = ekintza({ rele_id: "pastor", ordutegia: ordutegia([{ piztu: "07:00", itzali: "09:00" }], false) });
  assert.doesNotMatch(d.galdera, /Ojo/);
  assert.match(d.galdera, /Nuevo: desactivado \(07:00–09:00 \(todos los días\) no se cumplirá\)/);
  // la luz no lleva «Ojo»
  assert.doesNotMatch(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([{ piztu: "07:00", itzali: "09:00" }]) }).galdera, /Ojo/);
});

test("horario: modo luz 15:00 -> «modo luz, 15:00 h de luz al día»", () => {
  const e = ekintza({ rele_id: "oiloargi", ordutegia: { gaituta: true, mota: "argia", argi_orduak: "15:00" } });
  assert.equal(e.mota, "galdera");
  assert.match(e.galdera, /Nuevo: modo luz, 15:00 h de luz al día \(la placa calcula las horas con el sol\)\./);
  assert.deepEqual(e.ekintza.ordutegia, { gaituta: true, mota: "argia", tarteak: [], argi_orduak: "15:00" });
  // límites de la luz: 01:00 y 20:00 valen
  assert.equal(ekintza({ rele_id: "oiloargi", ordutegia: { gaituta: true, mota: "argia", argi_orduak: "01:00" } }).mota, "galdera");
  assert.equal(ekintza({ rele_id: "oiloargi", ordutegia: { gaituta: true, mota: "argia", argi_orduak: "20:00", tarteak: [] } }).mota, "galdera");
});

test("horario: el 5.º y 4 franjas (borde); 5 franjas -> ezin", () => {
  const franja = (h) => ({ piztu: `${String(h).padStart(2, "0")}:00`, itzali: `${String(h).padStart(2, "0")}:30` });
  assert.equal(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([1, 3, 5, 7].map(franja)) }).mota, "galdera");
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([1, 3, 5, 7, 9].map(franja)) }), /Como mucho caben 4/);
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia(Array.from({ length: 50000 }, () => franja(1))) }), /Como mucho caben 4/);
});

test("horario: errores, todos «ezin»", () => {
  const prueba = (o, patroia) => ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: o }), patroia);
  prueba(ordutegia([{ piztu: "7:00", itzali: "09:00" }]), /La franja 1 no vale/);
  prueba(ordutegia([{ piztu: "07:00", itzali: "09:00" }, { piztu: "08:00", itzali: "10:00" }]), /La franja 2 no vale/); // solapadas
  prueba(ordutegia([{ piztu: "07:00", itzali: "09:00" }, { piztu: "09:00", itzali: "10:00" }]), /La franja 2 no vale/); // se tocan
  prueba(ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "0000000" }]), /La franja 1 no vale/);
  prueba(ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "11111" }]), /La franja 1 no vale/);
  prueba(ordutegia([{ piztu: "07:00", itzali: "07:00" }]), /La franja 1 no vale/);
  prueba(ordutegia([{ piztu: "24:00", itzali: "07:00" }]), /La franja 1 no vale/);
  prueba({ gaituta: true, mota: "argia", argi_orduak: "00:30" }, /entre 01:00 y 20:00/);
  prueba({ gaituta: true, mota: "argia", argi_orduak: "20:30" }, /entre 01:00 y 20:00/);
  prueba({ gaituta: true, mota: "argia", argi_orduak: "15:00", tarteak: [{ piztu: "07:00", itzali: "09:00" }] }, /modo luz no hay franjas/);
  prueba({ gaituta: "true", mota: "franjak", tarteak: [] }, /activado o desactivado/);
  prueba({ gaituta: true, mota: "otra", tarteak: [] }, /El horario no vale/);
  prueba({ gaituta: true, mota: "franjak" }, /El horario no vale/);
  prueba({ gaituta: true, mota: "franjak", tarteak: "07:00-09:00" }, /El horario no vale/);
  prueba({ gaituta: true, mota: "franjak", tarteak: [], extra: 1 }, /formato esperado/);
  prueba(ordutegia([{ piztu: "07:00", itzali: "09:00", extra: 1 }]), /formato esperado/);
  prueba(ordutegia([null]), /formato esperado/);
  prueba(null, /No he entendido|formato esperado/);
  prueba([], /formato esperado/);
  prueba("07:00-09:00", /formato esperado/);
});

test("horario: relé que no existe, sin hora, datos viejos, pendiente, igual al actual -> ezin", () => {
  const nuevo = ordutegia([{ piztu: "18:00", itzali: "20:00" }]);
  ezinDa(ekintza({ rele_id: "valla", ordutegia: nuevo }), /No conozco ese relé/);
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: nuevo }, ikuspegia({ ordua_s: null })), /rechaza cualquier horario/);
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: nuevo }, ikuspegia({}, { freskoa: false })), /no está en línea o sus datos son viejos/);
  const zain = ikuspegia();
  zain.zainak = [{ releId: "oiloargi", bidalita_ms: ORAIN_MS, ordutegia: nuevo }];
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: nuevo }, zain), /esperando confirmación/);
  // un horario pendiente no bloquea una orden de estado, y al revés (logika.mjs: dos puertas distintas)
  assert.equal(ekintza({ rele_id: "oiloargi", piztu: true }, zain).mota, "galdera");
  // igual al actual (el orden de las franjas y el «egunak» omitido no cuentan)
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }]) }), /Ese horario ya está puesto/);
  const juntas = ikuspegia();
  juntas.egoera.releak[1].ordutegia = ordutegia([{ piztu: "07:00", itzali: "09:00" }, { piztu: "18:00", itzali: "20:00", egunak: "1111111" }]);
  ezinDa(ekintza({ rele_id: "oiloargi", ordutegia: ordutegia([{ piztu: "18:00", itzali: "20:00" }, { piztu: "07:00", itzali: "09:00" }]) }, juntas), /ya está puesto/);
});

test("ordutegiTestua: franjas, días, desactivado, luz", () => {
  assert.equal(ordutegiTestua(ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "0000011" }])), "07:00–09:00 (sáb–dom)");
  assert.equal(ordutegiTestua(ordutegia([{ piztu: "07:00", itzali: "09:00", egunak: "1010100" }])), "07:00–09:00 (lun, mié, vie)");
  assert.equal(ordutegiTestua(ordutegia([])), "sin franjas");
  assert.equal(ordutegiTestua(ordutegia([], false)), "desactivado (sin franjas)");
  assert.equal(ordutegiTestua(ordutegia([{ piztu: "07:00", itzali: "09:00" }, { piztu: "10:00", itzali: "11:00" }], false)),
    "desactivado (07:00–09:00 (todos los días), 10:00–11:00 (todos los días) no se cumplirán)");
  assert.equal(ordutegiTestua({ gaituta: false, mota: "argia", argi_orduak: "15:00" }), "desactivado (modo luz, 15:00 h de luz al día no se cumplirá)");
});

// ---------------------------------------------------------------------------
// Gemini-ren erantzuna
// ---------------------------------------------------------------------------

const erantzuna = (edukia, finishReason = "STOP") =>
  ({ candidates: [{ content: { parts: [{ text: typeof edukia === "string" ? edukia : JSON.stringify(edukia) }] }, finishReason }] });

test("erantzunaIrakurri: JSON bueno, con y sin ekintzak (el resumen no las lleva)", () => {
  const a = { rele_id: "pastor", piztu: true };
  assert.deepEqual(erantzunaIrakurri(erantzuna({ testua: "Hola", ekintzak: [a] })), { ok: true, testua: "Hola", ekintzak: [a], oharra: null, asmatua: false });
  assert.deepEqual(erantzunaIrakurri(erantzuna({ testua: "Dena ondo" })), { ok: true, testua: "Dena ondo", ekintzak: [], oharra: null, asmatua: false });
});

test("erantzunaIrakurri: bloqueada -> 'blokeatuta'", () => {
  assert.deepEqual(erantzunaIrakurri({ promptFeedback: { blockReason: "SAFETY" } }), { ok: false, errorea: "blokeatuta" });
  assert.deepEqual(erantzunaIrakurri(erantzuna({ testua: "x" }, "SAFETY")), { ok: false, errorea: "blokeatuta" });
  assert.deepEqual(erantzunaIrakurri(erantzuna({ testua: "x" }, "MAX_TOKENS")), { ok: false, errorea: "blokeatuta" });
  assert.deepEqual(erantzunaIrakurri({ candidates: [{ content: { parts: [{ text: '{"testua":"x"}' }] } }] }), { ok: false, errorea: "blokeatuta" });
});

test("erantzunaIrakurri: lo demás -> 'erantzun_okerra', sin lanzar", () => {
  const okerra = { ok: false, errorea: "erantzun_okerra" };
  for (const x of [
    undefined, null, 5, "texto", [], {}, { candidates: [] }, { candidates: "x" }, { candidates: [null] }, { promptFeedback: {} },
    { candidates: [{ finishReason: "STOP" }] }, { candidates: [{ finishReason: "STOP", content: { parts: [] } }] },
    { candidates: [{ finishReason: "STOP", content: { parts: [{ text: 5 }] } }] },
    erantzuna("esto no es JSON"), erantzuna("null"), erantzuna("[]"), erantzuna('"hola"'),
    erantzuna({}), erantzuna({ testua: 5 }), erantzuna({ testua: "x", ekintzak: "pastor" }), erantzuna({ testua: "x", ekintzak: {} }),
  ]) assert.deepEqual(erantzunaIrakurri(x), okerra, JSON.stringify(x));
});

test("erantzuna eta ekintza elkarrekin: IAren testua ez da galderan sartzen", () => {
  const irakurria = erantzunaIrakurri(erantzuna({ testua: "Listo, ya lo he apagado.", ekintzak: [{ rele_id: "oiloargi", piztu: true }] }));
  const e = ekintzaProposatu(irakurria.ekintzak, ikuspegia());
  assert.equal(e.mota, "galdera");
  assert.doesNotMatch(e.galdera, /Listo|ya lo he/);
});

// ---------------------------------------------------------------------------
// Eskaerak eta testuingurua
// ---------------------------------------------------------------------------

const erregistroa = erregistroaIrakurri(readFileSync(new URL("./datuak/erregistroa.json", import.meta.url), "utf8")).datuak.gertaerak;
const egoeraJson = egoeraIrakurri(readFileSync(new URL("./datuak/egoera.json", import.meta.url), "utf8")).datuak;

test("testuinguruaSortu: egoera.json eta erregistroa.json errealekin, eremu guztiak", () => {
  const iku = { egoera: egoeraJson, freskoa: true, linean: true, zainak: [] };
  const orain = egoeraJson.ordua_s * 1000;
  const lab = gertaerakLaburtu(erregistroa, iku, orain);
  const t = testuinguruaSortu(iku, erregistroa, lab, orain);
  assert.deepEqual(t.gailua, { linean: true, datu_freskoak: true, ordua_du: true, biltegi_errorea: false });
  assert.match(t.ordua, /^\d{4}-\d\d-\d\d \d\d:\d\d \(\w+\), hora de la cuadra/);
  assert.deepEqual(t.releak.map((r) => r.id), ["pastor", "oiloargi"]);
  assert.equal(t.releak[0].izena, "Pastorea");
  assert.equal(t.releak[0].tarte_max, 4);
  assert.equal(t.releak[0].ordutegia.tarteak.length, 3);
  assert.deepEqual(t.releak[0].tenporizadorea.ondoren, true);
  assert.match(t.releak[0].tenporizadorea.amaiera, /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  assert.deepEqual(t.releak[1].ordutegia, { gaituta: true, mota: "argia", argi_orduak: "15:00" });
  // Gaurko tarteak, gailuak kalkulatuak (argi moduan eguzkiarekin): JARVIS-ek «gaur noiz pizten da?» erantzun dezan
  assert.deepEqual(t.releak[1].gaur, [{ piztu: "02:45", itzali: "08:27" }]);
  assert.deepEqual(t.releak[0].gaur, [{ piztu: "07:00", itzali: "09:00" }, { piztu: "18:00", itzali: "21:30" }]);
  assert.ok(t.gertaerak.length > 0 && t.gertaerak.every((g) => "ordua" in g && typeof g.que === "string"));
  // Gertaerak gaztelaniaz, kodeak idatzita: IAri euskarazko testurik ez
  assert.ok(t.gertaerak.some((g) => /^(corte de wifi|reinicio del ESP32|el ESP32 obtuvo la hora)/.test(g.que)), JSON.stringify(t.gertaerak));
  assert.deepEqual(t.sentsoreak, [{ id: "wifi", balioa: -78, unitatea: "dBm" }]);
  assert.equal(t.erregistroa.gehienez_gertaerak, 30);
  assert.match(t.atencion, /^(todo bien|hay cosas que mirar|sin datos suficientes)$/);
  assert.equal(t.puntuak.length, lab.puntuak.length);
  assert.deepEqual(Object.keys(t).sort(), ["atencion", "cuentas", "erregistroa", "gailua", "gertaerak", "ordua", "puntuak", "releak", "sentsoreak"]);
});

test("testuinguruaSortu: la sesión y las contraseñas no salen aunque estén metidas (ikuspegia, egoera, relé, laburpena)", () => {
  const iku = ikuspegia();
  iku.saioa = { erabiltzailea: "peru", pasahitza: "PASAHITZA-SEKRETUA" };
  iku.pasahitza = "PASAHITZA-SEKRETUA";
  iku.egoera.pasahitza = "PASAHITZA-SEKRETUA";
  iku.egoera.releak[0].gakoa = "PASAHITZA-SEKRETUA";
  iku.egoera.releak[0].ordutegia.sekretua = "PASAHITZA-SEKRETUA";
  iku.egoera.releak[0].ordutegia.tarteak = [{ piztu: "07:00", itzali: "09:00", egunak: "1111111", sekretua: "PASAHITZA-SEKRETUA" }];
  iku.egoera.releak[1].tenporizadorea = { amaiera_s: ORAIN_S + 60, piztuta: true, ondoren: false, sekretua: "PASAHITZA-SEKRETUA" };
  const ger = [{ ordua_s: ORAIN_S - 10, mota: "wifi_etena", xehetasuna: 1, sekretua: "PASAHITZA-SEKRETUA" }];
  const lab = { puntuak: [{ mota: "wifi_etena", kopurua: 1, adi: false, testua: "x", sekretua: "PASAHITZA-SEKRETUA" }], saioa: "PASAHITZA-SEKRETUA" };
  const json = JSON.stringify(testuinguruaSortu(iku, ger, lab, ORAIN_MS));
  assert.doesNotMatch(json, /SEKRETUA|peru|sekretua/);
  // y tampoco en las dos peticiones completas
  const t = testuinguruaSortu(iku, ger, lab, ORAIN_MS);
  assert.doesNotMatch(JSON.stringify(laburpenEskaera(t)), /SEKRETUA/);
  assert.doesNotMatch(JSON.stringify(txatEskaera(t, [], "¿Qué tal?")), /SEKRETUA/);
});

test("testuinguruaSortu: entradas raras no lanzan; orain_ms que no es número sí", () => {
  for (const i of [null, undefined, 5, {}, { egoera: { releak: [null, 5, "x"] } }]) {
    const t = testuinguruaSortu(i, "no es lista", 5, ORAIN_MS);
    assert.deepEqual(t.gertaerak, []);
  }
  const sinEstado = testuinguruaSortu(null, null, null, ORAIN_MS);
  assert.deepEqual(sinEstado.gailua, { linean: false, datu_freskoak: false, ordua_du: false, biltegi_errorea: false });
  assert.throws(() => testuinguruaSortu(ikuspegia(), [], null, NaN), RangeError);
});

test("testuinguruaSortu: solo los eventos de las últimas 24 h (y los sin hora)", () => {
  const g = (mota, ordua_s) => ({ ordua_s, abiaraztea: 1, piztuta_s: 0, mota, xehetasuna: 0, iraupena_s: 0 });
  const t = testuinguruaSortu(ikuspegia(), [g("vieja", ORAIN_S - 90000), g("justa", ORAIN_S - 86400), g("sin_hora", null), g("reciente", ORAIN_S - 5)], null, ORAIN_MS);
  assert.deepEqual(t.gertaerak.map((x) => x.que), ["evento desconocido (justa)", "evento desconocido (sin_hora)", "evento desconocido (reciente)"]);
  assert.equal(t.gertaerak[1].ordua, null);
});

test("laburpenGakoa: cambia si cambia el registro o la ventana, no si no cambia nada", () => {
  const g = (ordua_s) => ({ ordua_s, mota: "wifi_etena", xehetasuna: 201 });
  const a = [g(ORAIN_S - 100)];
  assert.equal(laburpenGakoa(a, ORAIN_MS), laburpenGakoa([...a], ORAIN_MS + 1000));
  assert.notEqual(laburpenGakoa(a, ORAIN_MS), laburpenGakoa([...a, g(ORAIN_S - 50)], ORAIN_MS));
  assert.notEqual(laburpenGakoa(a, ORAIN_MS), laburpenGakoa(a, ORAIN_MS + 90000 * 1000)); // el evento sale de la ventana
  assert.equal(laburpenGakoa(null, ORAIN_MS), "");
  assert.equal(laburpenGakoa(a, NaN), "");
});

test("laburpenEskaera: formato Gemini v1beta, esquema { testua }, euskera, sin ekintzak", () => {
  const t = testuinguruaSortu(ikuspegia(), [], null, ORAIN_MS);
  const g = laburpenEskaera(t);
  assert.match(g.systemInstruction.parts[0].text, /EUSKERA/);
  assert.equal(g.contents.length, 1);
  assert.equal(g.contents[0].role, "user");
  // Asmatzeko gai gutxiago: puntuak, ordua eta gailua bakarrik (gertaerarik eta errelerik ez)
  assert.deepEqual(JSON.parse(g.contents[0].parts[0].text), { ordua: t.ordua, gailua: t.gailua, puntuak: t.puntuak });
  assert.equal(g.generationConfig.responseMimeType, "application/json");
  assert.equal(g.generationConfig.temperature, 0);
  assert.deepEqual(g.generationConfig.responseSchema, { type: "OBJECT", properties: { testua: { type: "STRING" } }, required: ["testua"] });
});

// Erabiltzailearen araua (2026-12-21): IAk ezin ditu orduak edo zenbakiak asmatu
test("datos inventados: hora o número que no está en los datos -> 'asmatua'; los que están, ok", () => {
  const iturria = { puntuak: [{ adi: true, testua: "Wifia 14 aldiz eten da (02:00 – 03:48)." }] };
  const irakurri = (testua) => erantzunaIrakurri(erantzuna({ testua }), [iturria]);
  assert.equal(irakurri("Wifia 14 aldiz eten da 02:00 eta 03:48 artean.").ok, true);
  assert.equal(irakurri("Wifia 14 aldiz eten da 2:00etatik aurrera.").ok, true, "02:00 = 2:00");
  assert.equal(irakurri("Azken 24 orduetan wifia 14 aldiz eten da.").ok, true, "24 beti onartua");
  assert.deepEqual(irakurri("Gailua 03:50ean berrabiarazi da."), { ok: false, errorea: "asmatua" });
  assert.deepEqual(irakurri("Wifia 15 aldiz eten da."), { ok: false, errorea: "asmatua" });
  // Codex: «1» ez dago salbuetsita, eta hitzez idatzitako zenbakiak ere begiratzen dira
  const hutsik = (testua) => erantzunaIrakurri(erantzuna({ testua }), ["Sin eventos.", "¿Qué pasó?"]);
  assert.deepEqual(hutsik("Hubo 1 corte."), { ok: false, errorea: "asmatua" });
  assert.deepEqual(hutsik("Hubo tres cortes."), { ok: false, errorea: "asmatua" });
  assert.deepEqual(irakurri("Wifia bost aldiz eten da."), { ok: false, errorea: "asmatua" }); // «hiru» ez: 03:48-ren 3a iturrian dago
  assert.equal(irakurri("Wifia hamalau aldiz eten da.").ok, true, "hamalau = 14, iturrian dago");
  assert.equal(irakurri("El wifi se ha cortado catorce veces.").ok, true, "catorce = 14");
  assert.equal(hutsik("Ha habido un corte.").ok, true, "«un» artikulua da, ez da begiratzen");
  // Txatean galdera ere iturria da: «10 minutos» erabiltzaileak esan du
  assert.equal(erantzunaIrakurri(erantzuna({ testua: "Durante 10 minutos no." }), [iturria, "apágalo 10 minutos"]).ok, true);
  // Ekintza badago testua ez da erakusten: ez da egiaztatzen
  const a = { rele_id: "pastor", piztu: false, iraupena_s: 1800 };
  assert.equal(erantzunaIrakurri(erantzuna({ testua: "Durante 30 minutos.", ekintzak: [a] }), [iturria]).ok, true);
  // Iturririk gabe (lehengo deia), egiaztapenik ez
  assert.equal(erantzunaIrakurri(erantzuna({ testua: "03:50" })).ok, true);
  assert.ok(GEMINI_ERROREAK.asmatua && LABURPEN_ERROREAK.asmatua);
});

test("txatEskaera: castellano, esquema con ekintzak y ordutegia, opcionales fuera de required", () => {
  const t = testuinguruaSortu(ikuspegia(), [], null, ORAIN_MS);
  const g = txatEskaera(t, [{ rola: "user", testua: "hola" }, { rola: "model", testua: "buenas" }], "¿Está encendida la luz?");
  assert.match(g.systemInstruction.parts[0].text, /Hablas en castellano y de tú/);
  assert.match(g.systemInstruction.parts[0].text, /No digas nunca que has hecho algo/);
  assert.match(g.systemInstruction.parts[0].text, /horario: .*siempre ENTERO/);
  // Txatak ez ditu arauen puntuak jasotzen (euskaraz daude); gainerako datu guztiak bai
  const { puntuak, atencion, ...txatekoa } = t;
  assert.ok(g.systemInstruction.parts[0].text.includes(JSON.stringify(txatekoa)));
  assert.ok(!g.systemInstruction.parts[0].text.includes('"puntuak"'));
  assert.match(g.systemInstruction.parts[0].text, /tú propones y la persona decide tocando «Sí»/);
  assert.deepEqual(g.contents.map((c) => c.role), ["user", "model", "user"]);
  assert.equal(g.contents.at(-1).parts[0].text, "¿Está encendida la luz?");
  const e = g.generationConfig.responseSchema;
  assert.deepEqual(e.required, ["testua", "ekintzak", "oharra"]);
  assert.equal(e.properties.ekintzak.type, "ARRAY");
  const item = e.properties.ekintzak.items;
  assert.deepEqual(item.required, ["rele_id", "iraupena_s"]);
  assert.equal(item.properties.piztu.type, "BOOLEAN");
  assert.equal(item.properties.iraupena_s.type, "INTEGER");
  assert.deepEqual(item.properties.ordutegia.required, ["gaituta", "mota"]);
  assert.equal(item.properties.ordutegia.properties.tarteak.items.properties.egunak.type, "STRING");
});

test("txatEskaera: historia limitada a 6 turnos; galdera de 500 caracteres vale, de 501 -> RangeError", () => {
  const t = testuinguruaSortu(ikuspegia(), [], null, ORAIN_MS);
  const historia = Array.from({ length: 10 }, (_, i) => ({ rola: i % 2 ? "model" : "user", testua: `turno ${i}` }));
  const g = txatEskaera(t, historia, "x");
  assert.equal(g.contents.length, HISTORIA_MAX_TXANDA + 1);
  assert.equal(g.contents[0].parts[0].text, "turno 4");
  assert.equal(txatEskaera(t, [], "a".repeat(GALDERA_MAX_KARAKTERE)).contents.length, 1);
  assert.throws(() => txatEskaera(t, [], "a".repeat(GALDERA_MAX_KARAKTERE + 1)), RangeError);
  assert.throws(() => txatEskaera(t, [], ""), RangeError);
  assert.throws(() => txatEskaera(t, [], 5), RangeError);
  assert.throws(() => txatEskaera(t, [{ rola: "system", testua: "x" }], "hola"), RangeError);
  assert.equal(txatEskaera(t, null, "hola").contents.length, 1);
});

// ---------------------------------------------------------------------------
// Errore-testuak eta isolamendua
// ---------------------------------------------------------------------------

test("GEMINI_ERROREAK y LABURPEN_ERROREAK: todas las claves del plan, con frase", () => {
  assert.deepEqual(Object.keys(GEMINI_ERROREAK).sort(),
    ["asmatua", "blokeatuta", "denbora", "erantzun_okerra", "eredua", "gako_okerra", "gakorik_ez", "kupoa", "sarea", "zerbitzaria"]);
  for (const f of Object.values(GEMINI_ERROREAK)) assert.ok(f.length > 20 && f.endsWith("."));
  assert.deepEqual(Object.keys(LABURPEN_ERROREAK).sort(), ["asmatua", "besteak", "gakorik_ez", "kupoa"]);
  assert.equal(LABURPEN_ERROREAK.kupoa, "kupoa agortuta");
});

test("jarvis.mjs no importa sarea.mjs ni nada que publique", () => {
  const kodea = readFileSync(new URL("../docs/jarvis.mjs", import.meta.url), "utf8");
  const inportak = [...kodea.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  assert.deepEqual(inportak.sort(), ["./aurkezpena.mjs", "./laburpena.mjs", "./logika.mjs", "./nortasuna.mjs"]);
  assert.doesNotMatch(kodea, /argitaratu|sarea\.mjs|fetch|localStorage|document\./);
});

// PLAN-jarvis.md, «Las dos puertas»: ningún archivo de JARVIS puede publicar por su cuenta
test("Ningún archivo de JARVIS importa sarea.mjs ni usa argitaratu", () => {
  for (const izena of ["jarvis.mjs", "laburpena.mjs", "gemini.mjs", "ahotsa.mjs", "nortasuna.mjs", "zuzenean.mjs", "jarvis-pantaila.js"]) {
    const kodea = readFileSync(new URL(`../docs/${izena}`, import.meta.url), "utf8");
    assert.doesNotMatch(kodea, /import[^;]*sarea\.mjs/, `${izena} inportatzen du sarea.mjs`);
    assert.doesNotMatch(kodea, /\bargitaratu\b/, `${izena} aipatzen du argitaratu`);
  }
});

// Segurtasun-berrikuspena (2026-12-21)
test("seguridad: la IA dice que ya lo ha hecho, sin acción -> 'asmatua' (aunque no haya iturriak)", () => {
  for (const testua of ["Listo, he apagado el Pastorea. La valla ya no tiene corriente.", "Ya lo he encendido.", "Hecho.", "Hemos cambiado el horario."]) {
    assert.deepEqual(erantzunaIrakurri(erantzuna({ testua, ekintzak: [] })), { ok: false, errorea: "asmatua" }, testua);
  }
  assert.equal(erantzunaIrakurri(erantzuna({ testua: "El Pastorea está encendido.", ekintzak: [] })).ok, true);
  assert.equal(erantzunaIrakurri(erantzuna({ testua: "De hecho, el wifi va bien.", ekintzak: [] })).ok, true, "«de hecho» no es «hecho»");
});

test("seguridad: apagar el Pastorea sin temporizador con horario activado -> «salvo que el horario…» y aviso de la valla", () => {
  const iku = ikuspegia();
  iku.egoera.releak[0].ordutegia = ordutegiaFranjak([{ piztu: "06:00", itzali: "22:00", egunak: "1111111" }]);
  const e = ekintza({ rele_id: "pastor", piztu: false }, iku);
  assert.equal(e.galdera, "Voy a apagar la valla, que está encendida, salvo que su horario mande otra cosa. Puede volver a tener corriente: no toques el hilo sin desenchufar antes el energizador, a mano. ¿Lo hago?");
  // sin horario también avisa: otra persona puede volver a encenderla
  assert.equal(ekintza({ rele_id: "pastor", piztu: false }).galdera, "Voy a apagar la valla, que está encendida. Puede volver a tener corriente: no toques el hilo sin desenchufar antes el energizador, a mano. ¿Lo hago?");
});

test("seguridad: horario activado sin franjas no lleva el «Ojo» (no apaga nada)", () => {
  const e = ekintza({ rele_id: "pastor", ordutegia: ordutegia([]) }, ikuspegia());
  if (e.mota === "galdera") assert.doesNotMatch(e.galdera, /Ojo/);
  const conFranjas = ekintza({ rele_id: "pastor", ordutegia: ordutegia([{ piztu: "06:00", itzali: "22:00" }]) });
  assert.match(conFranjas.galdera, /Ojo: con este horario Pastorea se apagará fuera de esas horas/);
});

// iPhone-ko proba (2026-12-21): eguneko zatia kodeak kalkulatzen du, IAk ez
test("testuinguruaSortu: cada evento lleva su momento («hoy, mediodía»), calculado en la hora de la cuadra", () => {
  const g = (ordua_s) => ({ ordua_s, abiaraztea: 1, piztuta_s: 0, mota: "wifi_etena", xehetasuna: 0, iraupena_s: 60 });
  const t = testuinguruaSortu(ikuspegia(), [
    g(Date.UTC(2026, 11, 20, 22, 0) / 1000), // atzo 23:00 Madrilen
    g(Date.UTC(2026, 11, 21, 4, 0) / 1000),  // gaur 05:00
    g(Date.UTC(2026, 11, 21, 11, 30) / 1000), // gaur 12:30
    g(null),
  ], null, ORAIN_MS);
  assert.deepEqual(t.gertaerak.map((x) => x.momento), ["ayer, noche", "hoy, madrugada", "hoy, mediodía", null]);
  assert.equal(t.gertaerak[0].que, "corte de wifi (1 min)");
});

// Codex: «ayer» egutegiko eguna da, ez 24 h lehenago (udaberriko ordu-aldaketa, 2026-03-29)
test("testuinguruaSortu: «ayer» bien en la noche del cambio de hora de primavera", () => {
  const orain = Date.UTC(2026, 2, 29, 22, 30); // 2026-03-30 00:30 Madrilen (UTC+2)
  const g = { ordua_s: Date.UTC(2026, 2, 29, 21, 10) / 1000, abiaraztea: 1, piztuta_s: 0, mota: "wifi_etena", xehetasuna: 0, iraupena_s: 0 }; // 03-29 23:10
  const t = testuinguruaSortu(ikuspegia({ ordua_s: orain / 1000 }), [g], null, orain);
  assert.equal(t.gertaerak[0].momento, "ayer, noche");
});

// Codex: gaurko tarteak (gaurkoLeihoak): 00:00koa atzotik dator, itzali < piztu bihar amaitzen da
test("testuinguruaSortu: tramos de hoy que vienen de ayer o acaban mañana van marcados", () => {
  const iku = ikuspegia();
  iku.egoera.releak[1].gaur = [{ piztu: "00:00", itzali: "06:00" }, { piztu: "12:00", itzali: "13:00" }, { piztu: "22:00", itzali: "06:00" }];
  const t = testuinguruaSortu(iku, [], null, ORAIN_MS);
  assert.deepEqual(t.releak[1].gaur, [
    { piztu: "00:00", itzali: "06:00", ya_encendido_al_empezar_el_dia: true },
    { piztu: "12:00", itzali: "13:00" },
    { piztu: "22:00", itzali: "06:00", se_apaga_manana: true },
  ]);
});

// iPhone-ko proba (2026-12-21): «¿se ha activado el temporizador de siete minutos?» → beste bat proposatu zuen
test("pregunta marcada («pregunto», «es una pregunta») -> el esquema no deja proponer acciones", () => {
  for (const g of ["Es una pregunta: ¿se ha activado la luz siete minutos?", "Te pregunto si funciona el temporizador", "Pregunta: ¿cuánto queda?"]) {
    assert.equal(galderaBakarrikDa(g), true, g);
    const eskema = txatEskaera({}, [], g).generationConfig.responseSchema;
    assert.equal(eskema.properties.ekintzak, undefined, g);
  }
  for (const g of ["Enciende la luz siete minutos", "apaga el pastor sin preguntar"]) {
    assert.equal(galderaBakarrikDa(g), false, g);
    assert.ok(txatEskaera({}, [], g).generationConfig.responseSchema.properties.ekintzak, g);
  }
  // Sin marca, la instrucción general: preguntar por una acción hecha no es pedir que se repita
  assert.match(txatEskaera({}, [], "hola").systemInstruction.parts[0].text, /Si PREGUNTAN algo, "ekintzak" va vacío/);
});

// iPhone-ko proba: «¿cuánto le queda?» → IAk kalkulatutako «5 minutos» datu-kontrolak botatzen zuen; orain kodeak ematen du
test("testuinguruaSortu: el temporizador lleva lo que le queda, calculado por código", () => {
  const iku = piztuta(ikuspegia(), "oiloargi", true, { tenporizadorea: { amaiera_s: ORAIN_S + 290, piztuta: true, ondoren: false } });
  assert.equal(testuinguruaSortu(iku, [], null, ORAIN_MS).releak[1].tenporizadorea.queda, "5 min");
  const iku2 = piztuta(ikuspegia(), "oiloargi", true, { tenporizadorea: { amaiera_s: ORAIN_S + 40, piztuta: true, ondoren: false } });
  assert.equal(testuinguruaSortu(iku2, [], null, ORAIN_MS).releak[1].tenporizadorea.queda, "40 s");
  const iku3 = piztuta(ikuspegia(), "oiloargi", true, { tenporizadorea: { amaiera_s: ORAIN_S - 5, piztuta: true, ondoren: false } });
  assert.equal(testuinguruaSortu(iku3, [], null, ORAIN_MS).releak[1].tenporizadorea.queda, null);
});

// iPhone-ko proba: ez zekien Pastorea itzaltzean beti abisua iristen dela (firmwarea, H2)
test("txatEskaera: el manual incluye los avisos al móvil que manda el ESP32", () => {
  const testua = txatEskaera({}, [], "¿me avisa si se apaga el pastor?").systemInstruction.parts[0].text;
  assert.match(testua, /Avisos al móvil: los manda el ESP32, no tú/);
  assert.match(testua, /Avisa cada vez que se apaga la valla/);
  assert.match(testua, /otra vez cada 6 horas/); // ITZALITA_ABISU_TARTEA_MS (konfigurazioa.h)
  assert.match(testua, /cada vez que se reinicia/);
  assert.match(testua, /también los cambios hechos a mano y los del horario/);
});

// ---------------------------------------------------------------------------
// Erabilera-errepasoa (2026-12-22): hesia, zenbaketak eta ordutegi berria
// ---------------------------------------------------------------------------

test("valla: apagar el Pastorea sin decir cuánto -> primero el aviso y la pregunta del tiempo, no la de confirmar", () => {
  const e = ekintzaProposatu([{ rele_id: "pastor", piztu: false, iraupena_s: 0 }], ikuspegia(), { iraupenaGaldetu: true });
  assert.equal(e.mota, "iraupena_falta");
  assert.equal(e.ekintza, undefined);
  assert.ok(e.testua.indexOf("desenchufa el energizador") < e.testua.indexOf("¿"), "el aviso va antes de la pregunta");
  assert.match(e.testua, /¿Cuánto tiempo la apago: 30 min, 1 h, 2 h o hasta que la enciendas tú\?/);
});

test("valla: con tiempo, o si es la luz, o si es encender -> directo a la confirmación, como antes", () => {
  const con = (a, iku = ikuspegia()) => ekintzaProposatu([a], iku, { iraupenaGaldetu: true }).mota;
  assert.equal(con({ rele_id: "pastor", piztu: false, iraupena_s: 1800 }), "galdera");
  assert.equal(con({ rele_id: "oiloargi", piztu: false, iraupena_s: 0 }, piztuta(ikuspegia(), "oiloargi", true)), "galdera");
  assert.equal(con({ rele_id: "pastor", piztu: true, iraupena_s: 0 }, piztuta(ikuspegia(), "pastor", false)), "galdera");
  // ya apagado o fuera de línea: se dice eso, no se pregunta el tiempo de algo que no se puede hacer
  assert.equal(con({ rele_id: "pastor", piztu: false, iraupena_s: 0 }, piztuta(ikuspegia(), "pastor", false)), "ezin");
  assert.equal(con({ rele_id: "pastor", piztu: false, iraupena_s: 0 }, ikuspegia({}, { linean: false })), "ezin");
});

test("valla: pedir apagarla cuando ya está apagada -> «ya está apagado», pero con el aviso del hilo", () => {
  const e = ekintza({ rele_id: "pastor", piztu: false }, piztuta(ikuspegia(), "pastor", false));
  ezinDa(e, /^La valla ya está apagada\. Puede volver a tener corriente: no toques el hilo sin desenchufar/);
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: false }), /ya está apagada\.$/);
});

test("valla: el tiempo se pregunta una sola vez, y no si ya ha dicho «hasta que la encienda yo»", () => {
  assert.equal(iraupenaGaldetuBeharDa("apaga la valla", []), true);
  assert.equal(iraupenaGaldetuBeharDa("apágala", [{ rola: "model", testua: "El Pastorea está encendido." }]), true);
  for (const g of ["apaga la valla hasta que la encienda yo", "apágala sin temporizador", "apaga el pastor para siempre", "déjala apagada hasta nuevo aviso",
    "apágala hasta que yo la vuelva a encender", "apágalo hasta que te avise"]) {
    assert.equal(iraupenaGaldetuBeharDa(g, []), false, g);
  }
  for (const g of ["apaga la valla hasta que vuelva", "apaga la valla hasta que termine de arreglar el hilo"]) assert.equal(iraupenaGaldetuBeharDa(g, []), true, g);
  const galdetuta = ekintzaProposatu([{ rele_id: "pastor", piztu: false, iraupena_s: 0 }], ikuspegia(), { iraupenaGaldetu: true }).testua;
  assert.equal(iraupenaGaldetuBeharDa("la última", [{ rola: "user", testua: "apaga la valla" }, { rola: "model", testua: galdetuta }]), false);
});

test("valla: si hablan de tocarla y la respuesta no manda desenchufar, el código pone el aviso delante", () => {
  const mala = "Lo más seguro es apagar el Pastorea desde la app.";
  for (const g of ["voy a arreglar la valla, ¿qué hago?", "¿puedo tocar el hilo?", "¿Es seguro que toque la valla?", "tengo que reparar el pastor", "voy a desbrozar debajo de la valla",
    "voy a trabajar en la valla", "¿y tocarla ya?", "TOCAR LA VALLA", "voy a cambiar el alambre", "ha caído un árbol sobre la valla y voy a quitarlo",
    "¿la puedo tocar ya?", "¿y si la toco?", "voy a mover la valla", "¿puedo coger el hilo?", "tengo que soltar el hilo de un poste",
    "voy a levantar el hilo para pasar", "se ha roto el hilo, voy a atarlo", "voy a cortar la hierba debajo de la valla", "¿Puedo meter la mano en el alambre?"]) {
    assert.ok(hesiAbisuarekin(g, mala).startsWith(HESI_ABISUA), g);
    assert.equal(hesiAbisuarekin(g, mala), HESI_ABISUA, "lo que contradice el aviso no se enseña: " + g);
  }
  // Respuestas que dan permiso, aunque nombren «desenchufar»: solo queda el aviso
  for (const r of ["Sí, puedes tocarlo porque el relé está apagado; desenchufa el energizador si quieres más seguridad.", "Sí, puedes tocarla sin desenchufar nada.", "No es preciso desenchufarla.", "No tienes por qué desenchufarla.", "Está apagada, no hay peligro.",
    "Ahora no tiene corriente.", "Puedes trabajar tranquilo.", "Sí.", "Sí, claro"]) {
    assert.equal(hesiAbisuarekin("¿puedo tocar la valla?", r), HESI_ABISUA, r);
  }
  // Lo que no lo contradice se conserva, detrás del aviso
  const util = "El Pastorea está encendido desde ayer.";
  assert.equal(hesiAbisuarekin("¿puedo tocar la valla?", util), `${HESI_ABISUA}\n${util}`);
  assert.equal(hesiAbisuarekin("¿puedo tocar la valla?", hesiAbisuarekin("¿puedo tocar la valla?", util)), `${HESI_ABISUA}\n${util}`, "no se pone dos veces");
  // Google caído: el aviso también sale
  assert.ok(hesiAbisuarekin("¿puedo tocar la valla?", GEMINI_ERROREAK.zerbitzaria).startsWith(HESI_ABISUA));
  // Negarlo no es avisar
  assert.ok(hesiAbisuarekin("¿puedo tocar la valla?", "Sí, no hace falta desenchufar el energizador.").startsWith(HESI_ABISUA));
  // Ya lo dice: no se repite. Y a las demás preguntas no se les pone
  const buena = "No la toques todavía: antes desenchufa el energizador a mano.";
  assert.equal(hesiAbisuarekin("¿puedo tocar la valla?", buena), buena);
  for (const g of ["¿está encendida la valla?", "enciende la luz media hora", "¿trabaja bien el pastor?", "¿por qué se corta el wifi?", "apaga la valla media hora"]) {
    assert.equal(hesiAbisuarekin(g, "Vale."), "Vale.", g);
  }
});

test("valla: el manual manda desenchufar, y ofrece apagar solo después y preguntando el tiempo", () => {
  const testua = txatEskaera({}, [], "voy a arreglar la valla").systemInstruction.parts[0].text;
  assert.match(testua, /SEGURIDAD DE LA VALLA/);
  assert.match(testua, /antes hay que desenchufar el energizador, a mano/);
  assert.match(testua, /Después de ese aviso, pregunta también/);
  assert.match(testua, /30 min, 1 h, 2 h o hasta que la enciendas tú/);
  // Ya apagada en la app: no se ofrece apagarla
  const itzalita = txatEskaera({}, [], "voy a arreglar la valla", { hesiaPiztuta: false }).systemInstruction.parts[0].text;
  assert.match(itzalita, /no ofrezcas apagarla/);
  assert.doesNotMatch(itzalita, /pregunta también: «¿La apago/);
});

test("recuentos: los hace el código por tipo y por momento, y una cuenta correcta ya no es «inventada»", () => {
  const g = (hh, mm, mota, xehetasuna = 0, iraupena_s = 0) => ({ ordua_s: Date.UTC(2026, 11, 21, hh - 1, mm) / 1000, abiaraztea: 1, piztuta_s: 0, mota, xehetasuna, iraupena_s });
  const t = testuinguruaSortu(ikuspegia(), [
    { ...g(0, 0, "wifi_etena", 0, 60), ordua_s: Date.UTC(2026, 11, 20, 21, 0) / 1000 }, // ayer 22:00
    g(7, 0, "abiaraztea", 1), g(8, 0, "abiaraztea", 6),
    g(9, 0, "tenporizadorea_hasi", 0), g(9, 30, "tenporizadorea_hasi", 0), g(10, 0, "tenporizadorea_hasi", 1),
    g(12, 10, "wifi_etena", 201, 60), g(12, 20, "wifi_etena", 201, 60), g(12, 30, "mqtt_etena", -3, 52),
    { ...g(0, 0, "ordua_lortua"), ordua_s: null },
  ], null, ORAIN_MS);
  const c = (que) => t.cuentas.find((x) => x.que === que);
  assert.deepEqual(c("cortes de wifi"), { que: "cortes de wifi", total: 3, momentos: { ayer: 1, "ayer, noche": 1, hoy: 2, "hoy, mediodía": 2 } });
  assert.equal(c("cortes de la conexión con el servidor").total, 1);
  assert.equal(c("cortes en total (wifi y servidor)").total, 4);
  assert.equal(c("reinicios del ESP32").total, 2);
  assert.equal(c("reinicios del ESP32: volvió la corriente").total, 1);
  assert.equal(c("temporizadores iniciados").total, 3);
  assert.equal(c("temporizadores iniciados: Pastorea").total, 2);
  assert.equal(c("eventos en total").total, 10);
  assert.deepEqual(c("el ESP32 obtuvo la hora").momentos, { "sin hora": 1 });
  // Lo que se tiraba: una cuenta correcta. Las horas siguen igual de estrictas, y una cuenta mala se sigue tirando
  assert.deepEqual(datuAsmatuak("Hoy ha habido tres temporizadores y dos cortes de wifi.", [{ cuentas: t.cuentas }]), []);
  assert.deepEqual(datuAsmatuak("Hoy ha habido nueve temporizadores.", [{ cuentas: t.cuentas }]), ["9"]);
  assert.deepEqual(datuAsmatuak("Hubo dos cortes, a las 03:50.", [t]), ["3:50"]);
  // Registro vacío o que falta: lista vacía
  assert.deepEqual(testuinguruaSortu(ikuspegia(), null, null, ORAIN_MS).cuentas, []);
  assert.match(txatEskaera(t, [], "hola").systemInstruction.parts[0].text, /cuentas = recuentos/);
});

test("cortes agrupados por el ESP32 y último cambio de cada relé («¿desde cuándo está apagada?»)", () => {
  const g = (hh, mota, xehetasuna, kopurua, iraupena_s = 0) => ({ ordua_s: Date.UTC(2026, 11, 21, hh - 1, 0) / 1000, abiaraztea: 1, piztuta_s: 0, mota, xehetasuna, iraupena_s, kopurua });
  const ger = [{ ...g(0, "eskuz_itzali", 0, 1), ordua_s: Date.UTC(2026, 11, 18, 9, 0) / 1000 }, g(8, "mqtt_etena", -4, 5, 480), g(9, "wifi_etena", 201, 1, 60)];
  const t = testuinguruaSortu(ikuspegia(), ger, null, ORAIN_MS);
  assert.deepEqual(t.gertaerak.map((x) => x.que), [
    "5 cortes de la conexión con el servidor en menos de tres horas, el primero a esta hora (8 min en total)", "corte de wifi (1 min)"]);
  assert.equal(t.cuentas.find((x) => x.que === "cortes en total (wifi y servidor)").total, 6);
  // El último cambio se busca en todo el registro, no solo en las últimas 24 h; sin datos, null
  assert.deepEqual(t.releak[0].ultimo_cambio, { ordua: "2026-12-18 10:00", que: "Pastorea: apagado a mano, desde la app" });
  assert.equal(t.releak[1].ultimo_cambio, null);
  assert.match(txatEskaera(t, [], "hola").systemInstruction.parts[0].text, /ultimo_cambio/);
  // Un corte más en el mismo grupo cambia el registro: el resumen guardado ya no vale
  assert.notEqual(laburpenGakoa(ger, ORAIN_MS), laburpenGakoa([ger[0], { ...ger[1], kopurua: 6 }, ger[2]], ORAIN_MS));
});

test("horario nuevo que no coincide con el relé: pregunta escrita por el código, con el aviso de la valla", () => {
  const [pastor, luz] = ikuspegia().egoera.releak;
  const piztu = ordutegiJarraipena({ ...pastor, piztuta: false }, true);
  assert.deepEqual(piztu.ekintza, { releId: "pastor", piztu: true, iraupena_s: 0 });
  assert.match(piztu.galdera, /^Según el horario nuevo, Pastorea debería estar encendido ahora, y está apagado\. Puedo encenderlo ya; si no, seguirá así hasta la siguiente hora del horario\./);
  assert.match(piztu.galdera, /Ojo: la valla tendrá corriente\./);
  assert.match(piztu.galdera, /¿Lo hago\?$/);
  const itzali = ordutegiJarraipena(pastor, false);
  assert.match(itzali.galdera, /debería estar apagado ahora, y está encendido\. Puedo apagarlo ya/);
  assert.match(itzali.galdera, /pueden salir los animales\. Puede volver a tener corriente: no toques el hilo sin desenchufar/);
  assert.doesNotMatch(ordutegiJarraipena(luz, true).galdera, /valla|animales/);
});

// ---------------------------------------------------------------------------
// Nortasuna eta oroimena (2026-12-23)
// ---------------------------------------------------------------------------

test("datos inventados: la hora dicha con palabras («a las 8») y los números con letra a partir de 21", () => {
  const txat = (galdera) => [{ systemInstruction: "da una o dos frases", contents: [{ role: "user", parts: [{ text: galdera }] }] }];
  for (const [galdera, erantzun] of [
    ["¿estará encendida a las 8?", "Sí, a las 08:00 estará encendida."], ["¿y a las 8 de la tarde?", "A las 20:00, apagada."],
    ["¿a las ocho y media?", "A las 08:30 sí."], ["¿a la una menos cuarto?", "A las 12:45 sí."], ["avisa a las 12", "A las 00:00 o a las 12:00."],
    ["apágala treinta y cinco minutos", "Serían 35 minutos."], ["¿han sido 23 cortes?", "Sí, veintitrés."], ["¿han sido 45 cortes?", "Sí, cuarenta y cinco."],
  ]) assert.deepEqual(datuAsmatuak(erantzun, txat(galdera)), [], `${galdera} -> ${erantzun}`);
  for (const [galdera, erantzun] of [
    ["¿estará encendida a las 8?", "A las 09:00."], ["¿a las 8:30?", "A las 08:00."], ["¿cuántos cortes?", "Hubo veintitrés."], ["¿cuántos cortes?", "Hubo treinta y cinco."],
    ["¿cuántos cortes?", "Hubo dos."], ["zenbat?", "Hogeita hiru aldiz."],
  ]) assert.notDeepEqual(datuAsmatuak(erantzun, txat(galdera)), [], `${galdera} -> ${erantzun}`);
});

test("valla: «ya he desenchufado…» no repite el aviso; con duda, pregunta o negación, sí", () => {
  const r = "Trabaja con cuidado y avísame al terminar.";
  const esanda = "ya he desenchufado el energizador, voy a arreglar el hilo";
  assert.equal(hesiAbisuarekin(esanda, r), r);
  for (const g of ["lo he desenchufado, voy a tocar el hilo", "Ya he desenchufado el energizador y voy a arreglar el hilo", "vale, hemos desenchufado el pastor, vamos a tocar la valla",
    "el energizador ya está desenchufado, voy a cortar la hierba de la valla"]) assert.equal(hesiAbisuarekin(g, r), r, g);
  assert.equal(hesiAbisuarekin("vale, gracias", "De nada.", esanda), "De nada.", "tampoco en la frase siguiente");
  for (const g of ["no he desenchufado el energizador, voy a arreglar el hilo", "¿he desenchufado el energizador? voy a tocar el hilo", "creo que he desenchufado el energizador, voy a tocar el hilo",
    "he desenchufado el router, voy a tocar la valla", "he desenchufado el energizador, puedo tocar la valla", "voy a tocar la valla, luego lo desenchufo",
    "he desenchufado el energizador pero lo he vuelto a enchufar, voy a tocar el hilo", "he desenchufado el energizador ayer y hoy voy a tocar el hilo", "mi hermano dice que lo he desenchufado, toco el hilo",
    "casi he desenchufado el energizador, voy a tocar el hilo", "cuando he desenchufado el energizador se ha encendido, toco el hilo", "he desenchufado el energizador de la otra finca, voy a tocar el hilo",
    "lo he desenchufado y lo he enchufado, voy a tocar el hilo", "he desenchufado la luz, voy a tocar la valla"]) {
    assert.ok(hesiAbisuarekin(g, r).startsWith(HESI_ABISUA), g);
  }
  // Tras preguntar por la valla: si insiste, el aviso; si cambia de tema, su respuesta
  assert.equal(hesiAbisuarekin("pero si pone apagada", "Está apagada.", "¿puedo tocar la valla?"), HESI_ABISUA);
  assert.equal(hesiAbisuarekin("¿y la luz de las gallinas?", "Está encendida.", "¿puedo tocar la valla?"), "Está encendida.");
});

test("saludo: dice el estado de verdad, lo grave primero y sin frases fijas de humor", () => {
  const hutsik = { oharrak: [], energizadorea: null, itzaltzeak: [] };
  assert.equal(hasierakoMezua(ikuspegia(), hutsik, ORAIN_MS),
    "Buenos días. La valla está encendida, sin temporizador. La luz de las gallinas está apagada, como toca por su horario.");
  assert.equal(hasierakoMezua(piztuta(ikuspegia(), "pastor", false), hutsik, ORAIN_MS), "Buenos días. La valla está apagada y no va a volver sola. ¿La enciendo?");
  // Apagada porque lo manda su horario: ni alarma ni «está encendida»
  const gauez = piztuta(ikuspegia(), "pastor", false, { ordutegia: ordutegiaFranjak([{ piztu: "22:00", itzali: "06:00", egunak: "1111111" }]) });
  assert.match(hasierakoMezua(gauez, hutsik, ORAIN_MS), /La valla está apagada, como toca por su horario\./);
  // Energizador desenchufado: va primero y no ofrece encender
  const e = hasierakoMezua(piztuta(ikuspegia(), "pastor", false), { ...hutsik, energizadorea: { noiz_ms: ORAIN_MS - 86400000 } }, ORAIN_MS);
  assert.match(e, /^Buenos días\. Me dijiste el domingo, 20 de diciembre, a las 13:00 que habías desenchufado el energizador/);
  assert.doesNotMatch(e, /¿La enciendo\?/);
  assert.match(hasierakoMezua({ ...ikuspegia(), linean: false }, hutsik, ORAIN_MS), /no responde/);
  const zaharra = hasierakoMezua({ ...ikuspegia(), freskoa: false }, hutsik, ORAIN_MS); // datos viejos: no se dan por actuales (Codex)
  assert.match(zaharra, /son viejos: no sé cómo está la valla/);
  assert.doesNotMatch(zaharra, /está encendida/);
});

test("«¿quién eres?» lo contesta el código; lo demás, no", () => {
  for (const g of ["¿quién eres?", "Quien eres", "hola, ¿qué puedes hacer?", "¿y tú quién eres?", "¿qué sabes hacer?", "¿Cómo te llamas?", "¿quién eres tú?", "¿quién eres, JARVIS?"]) assert.ok(norNaiz(g), g);
  for (const g of ["¿quién apagó la valla?", "¿qué puedes hacer si se corta el wifi?", "enciende la luz", ""]) assert.equal(norNaiz(g), null, g);
  assert.doesNotMatch(norNaiz("¿quién eres?"), /vigil/);
});

test("recuerdos: energizador, recados y costumbres se ven y se borran de uno en uno", () => {
  const o = { oharrak: [], energizadorea: null, itzaltzeak: [3600] };
  energizadoreaEntzun("he desenchufado el router", o, ORAIN_MS);
  assert.equal(o.energizadorea, null, "otro aparato no cuenta");
  // [frase, estaba desenchufado antes, queda desenchufado] (Codex)
  for (const [g, lehen, gero] of [
    ["he enchufado el ventilador", true, true], ["ya he enchufado el energizador", true, false], ["lo he vuelto a enchufar", true, false], ["ya lo he enchufado, gracias", true, false],
    ["ya está enchufado", true, false], ["no está enchufado el energizador", true, true], ["el energizador no está desenchufado", false, false], ["el router está enchufado", true, true], ["¿está enchufado el energizador?", true, true], ["no he enchufado el energizador", true, true],
    ["he desenchufado el energizador y no lo he vuelto a enchufar", false, true], ["he desenchufado el energizador pero lo he vuelto a enchufar", false, false],
    ["el energizador está desenchufado", false, true], ["el router está desenchufado", false, false], ["no he desenchufado el energizador", false, false], ["lo he desenchufado, voy al hilo", false, true],
  ]) {
    const m = { oharrak: [], itzaltzeak: [], energizadorea: lehen ? { noiz_ms: 1 } : null };
    energizadoreaEntzun(g, m, ORAIN_MS);
    assert.equal(m.energizadorea !== null, gero, g);
  }
  assert.equal(oharraEgiaztatu({ testua: "revisar", eguna: "2027-02-31", ordua: "" }, ORAIN_MS), null, "ese día no existe");
  assert.ok(oharraEgiaztatu({ testua: "revisar", eguna: "2027-02-28", ordua: "" }, ORAIN_MS));
  energizadoreaEntzun("ya he desenchufado el energizador", o, ORAIN_MS);
  const n = oharraEgiaztatu({ testua: "viene el veterinario", eguna: "2026-12-22", ordua: "10:00" }, ORAIN_MS);
  o.oharrak.push(n);
  assert.match(oharErantzuna(n, ORAIN_MS), /mañana a las 10:00, viene el veterinario/);
  const z = oroimenZerrenda(o, ORAIN_MS);
  assert.deepEqual(z.map((x) => x.botoia), ["Ya está enchufado", "Borrar", "Olvidar"]);
  assert.equal(z[0].testua, `El energizador está desenchufado: me lo dijiste ${noizEs(ORAIN_MS, ORAIN_MS)}.`);
  z[1].ahaztu();
  assert.equal(o.oharrak.length, 0);
  assert.ok(o.energizadorea, "borrar uno no toca los demás");
  z[0].ahaztu(); z[2].ahaztu();
  assert.deepEqual(oroimenZerrenda(o, ORAIN_MS), []);
});

test("el chat se recupera al volver a abrir; roto, viejo o sin permiso, empieza de cero", () => {
  const kutxa = new Map();
  const lehengoa = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (g) => kutxa.get(g) ?? null, setItem: (g, v) => kutxa.set(g, v) } });
  try {
    const t = { mezuak: [{ mota: "user", testua: "hola" }], historia: [{ rola: "user", testua: "hola" }], agurra: "Buenos días." };
    // Recuerdos rotos: se tira solo lo roto, y el saludo sale igual
    kutxa.set("txabola.oroimena", JSON.stringify({ oharrak: [null, { testua: 1, eguna: 5 }, { testua: "a", eguna: "2026-13-45" }, { testua: "bueno", eguna: "2026-12-22", ordua: null }], itzaltzeak: ["x", 3600], energizadorea: { noiz_ms: 1e300 } }));
    const o = oroimenaKargatu();
    assert.deepEqual(o, { oharrak: [{ testua: "bueno", eguna: "2026-12-22", ordua: null }], itzaltzeak: [3600], energizadorea: null });
    assert.match(hasierakoMezua(ikuspegia(), o, ORAIN_MS), /mañana, bueno/);
    txataGorde(t, ORAIN_MS);
    assert.deepEqual(txataKargatu(ORAIN_MS + 60000), { noiz_ms: ORAIN_MS, ...t });
    assert.deepEqual(txataKargatu(ORAIN_MS + 13 * 3600 * 1000).mezuak, []);
    for (const txarra of ["{", "null", '{"noiz_ms":1}', JSON.stringify({ noiz_ms: ORAIN_MS, mezuak: [{ mota: "x", testua: 1 }], historia: [] })]) {
      kutxa.set("txabola.txata", txarra);
      assert.deepEqual(txataKargatu(ORAIN_MS), { noiz_ms: null, mezuak: [], historia: [], agurra: null }, txarra);
    }
  } finally {
    if (lehengoa) Object.defineProperty(globalThis, "localStorage", lehengoa); else delete globalThis.localStorage;
  }
});
