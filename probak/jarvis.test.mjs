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
  assert.equal(e.galdera, "Ahora: apagado.\nMe has pedido encender Pastorea. Ojo: la valla tendrá corriente. ¿Lo hago?");
  assert.deepEqual(e.ekintza, { releId: "pastor", piztu: true, iraupena_s: 0 });
});

test("relé: apagar la luz sin temporizador", () => {
  const iku = piztuta(ikuspegia(), "oiloargi", true);
  assert.equal(ekintza({ rele_id: "oiloargi", piztu: false }, iku).galdera, "Ahora: encendido.\nMe has pedido apagar Oilo argia (salvo que el horario decida otra cosa). ¿Lo hago?");
});

test("temporizador: 600 s -> «durante 10 min; después volverá a estar encendido», con el aviso de la valla", () => {
  const e = ekintza({ rele_id: "pastor", piztu: false, iraupena_s: 600 });
  assert.equal(e.mota, "galdera");
  assert.deepEqual(e.ekintza, { releId: "pastor", piztu: false, iraupena_s: 600 });
  assert.match(e.galdera, /apagar Pastorea durante 10 min; después volverá a estar encendido\./);
  assert.match(e.galdera, /Ojo: la valla puede volver a tener corriente\. No toques el hilo sin desenchufar antes el energizador a mano\./);
});

// Codex: el Pastorea apagado y con un horario que lo enciende durante el temporizador → también avisa
test("temporizador: apagar el Pastorea ya apagado, con horario activado -> «salvo que el horario…» y el aviso de la valla", () => {
  const iku = piztuta(ikuspegia(), "pastor", false, { ordutegia: ordutegiaFranjak([{ piztu: "13:10", itzali: "13:20", egunak: "1000000" }]) });
  const e = ekintza({ rele_id: "pastor", piztu: false, iraupena_s: 900 }, iku);
  assert.equal(e.mota, "galdera");
  assert.match(e.galdera, /salvo que el horario decida otra cosa/);
  assert.match(e.galdera, /la valla puede volver a tener corriente/);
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

test("temporizador: la luz apagada, encendida 90 min -> «1 h 30 min; después volverá a estar apagado», sin aviso de valla", () => {
  const e = ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 5400 });
  assert.match(e.galdera, /encender Oilo argia durante 1 h 30 min; después volverá a estar apagado/);
  assert.doesNotMatch(e.galdera, /valla/);
});

test("temporizador: duraciones no redondas y los extremos del rango", () => {
  assert.match(ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 90 }).galdera, /durante 1 min 30 s;/);
  assert.match(ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 60 }).galdera, /durante 1 min;/);
  assert.match(ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 86400 }).galdera, /durante 24 h;/);
});

test("temporizador con un temporizador ya en marcha: «después» sale de ondoren y avisa de que lo sustituye", () => {
  const iku = piztuta(ikuspegia(), "pastor", false, { tenporizadorea: { amaiera_s: ORAIN_S + 300, piztuta: false, ondoren: true } });
  const e = ekintza({ rele_id: "pastor", piztu: false, iraupena_s: 600 }, iku);
  assert.match(e.galdera, /después volverá a estar encendido/);
  assert.match(e.galdera, /sustituye al temporizador/);
});

test("temporizador con horario activado: avisa de que el horario puede decidir", () => {
  const e = ekintza({ rele_id: "oiloargi", piztu: true, iraupena_s: 600 });
  assert.match(e.galdera, /\(salvo que el horario decida otra cosa\)/);
});

test("orden sin temporizador con un temporizador en marcha del mismo estado: no es «ya está», cancela el temporizador", () => {
  const iku = piztuta(ikuspegia(), "pastor", false, { tenporizadorea: { amaiera_s: ORAIN_S + 300, piztuta: false, ondoren: true } });
  const e = ekintza({ rele_id: "pastor", piztu: false }, iku);
  assert.equal(e.mota, "galdera");
  assert.match(e.galdera, /cancela el temporizador/);
});

test("relé: el estado que ya tiene, sin temporizador -> ezin", () => {
  ezinDa(ekintza({ rele_id: "pastor", piztu: true }), /Pastorea ya está encendido/);
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: false }), /Oilo argia ya está apagado/);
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
    "Me has pedido cambiar el horario de Oilo argia.",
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
  assert.match(e.galdera, /Nuevo: modo luz, 15:00 h de luz al día \(el gailua calcula las horas con el sol\)\./);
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
  assert.deepEqual(erantzunaIrakurri(erantzuna({ testua: "Hola", ekintzak: [a] })), { ok: true, testua: "Hola", ekintzak: [a] });
  assert.deepEqual(erantzunaIrakurri(erantzuna({ testua: "Dena ondo" })), { ok: true, testua: "Dena ondo", ekintzak: [] });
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
  assert.match(g.systemInstruction.parts[0].text, /CASTELLANO/);
  assert.match(g.systemInstruction.parts[0].text, /No digas nunca que has hecho algo/);
  assert.match(g.systemInstruction.parts[0].text, /horario ENTERO/);
  // Txatak ez ditu arauen puntuak jasotzen (euskaraz daude); gainerako datu guztiak bai
  const { puntuak, ...txatekoa } = t;
  assert.ok(g.systemInstruction.parts[0].text.includes(JSON.stringify(txatekoa)));
  assert.ok(!g.systemInstruction.parts[0].text.includes('"puntuak"'));
  assert.match(g.systemInstruction.parts[0].text, /QUIÉN ERES Y QUÉ PUEDES HACER/);
  assert.deepEqual(g.contents.map((c) => c.role), ["user", "model", "user"]);
  assert.equal(g.contents.at(-1).parts[0].text, "¿Está encendida la luz?");
  const e = g.generationConfig.responseSchema;
  assert.deepEqual(e.required, ["testua", "ekintzak"]);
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
  assert.deepEqual(inportak.sort(), ["./aurkezpena.mjs", "./laburpena.mjs", "./logika.mjs"]);
  assert.doesNotMatch(kodea, /argitaratu|sarea\.mjs|fetch|localStorage|document\./);
});

// PLAN-jarvis.md, «Las dos puertas»: ningún archivo de JARVIS puede publicar por su cuenta
test("Ningún archivo de JARVIS importa sarea.mjs ni usa argitaratu", () => {
  for (const izena of ["jarvis.mjs", "laburpena.mjs", "gemini.mjs", "ahotsa.mjs", "jarvis-pantaila.js"]) {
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
  assert.equal(e.galdera, "Ahora: encendido.\nMe has pedido apagar Pastorea (salvo que el horario decida otra cosa). Ojo: la valla puede volver a tener corriente. No toques el hilo sin desenchufar antes el energizador a mano. ¿Lo hago?");
  // sin horario también avisa: otra persona puede volver a encenderla
  assert.equal(ekintza({ rele_id: "pastor", piztu: false }).galdera, "Ahora: encendido.\nMe has pedido apagar Pastorea. Ojo: la valla puede volver a tener corriente. No toques el hilo sin desenchufar antes el energizador a mano. ¿Lo hago?");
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
  assert.match(txatEskaera({}, [], "hola").systemInstruction.parts[0].text, /preguntar por una acción ya hecha no es pedir que se repita/);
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
  assert.match(testua, /AVISOS AL MÓVIL/);
  assert.match(testua, /Pastorea: un aviso CADA VEZ que se apaga/);
  assert.match(testua, /La luz de las gallinas no manda avisos/);
});

// ---------------------------------------------------------------------------
// Erabilera-errepasoa (2026-12-22): hesia, zenbaketak eta ordutegi berria
// ---------------------------------------------------------------------------

test("valla: apagar el Pastorea sin decir cuánto -> primero el aviso y la pregunta del tiempo, no la de confirmar", () => {
  const e = ekintzaProposatu([{ rele_id: "pastor", piztu: false, iraupena_s: 0 }], ikuspegia(), { iraupenaGaldetu: true });
  assert.equal(e.mota, "iraupena_falta");
  assert.equal(e.ekintza, undefined);
  assert.ok(e.testua.indexOf("desenchufa el energizador") < e.testua.indexOf("¿"), "el aviso va antes de la pregunta");
  assert.match(e.testua, /¿Cuánto tiempo apago Pastorea: 30 min, 1 h, 2 h o hasta que lo enciendas tú\?/);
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
  ezinDa(e, /^Pastorea ya está apagado\. Ojo: la valla puede volver a tener corriente\. No toques el hilo sin desenchufar/);
  ezinDa(ekintza({ rele_id: "oiloargi", piztu: false }), /ya está apagado\.$/);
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
  assert.match(testua, /desenchufar el energizador de la corriente, a mano/);
  assert.match(testua, /DESPUÉS del aviso/);
  assert.match(testua, /30 min, 1 h, 2 h o hasta que lo enciendas tú/);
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

test("horario nuevo que no coincide con el relé: pregunta escrita por el código, con el aviso de la valla", () => {
  const [pastor, luz] = ikuspegia().egoera.releak;
  const piztu = ordutegiJarraipena({ ...pastor, piztuta: false }, true);
  assert.deepEqual(piztu.ekintza, { releId: "pastor", piztu: true, iraupena_s: 0 });
  assert.match(piztu.galdera, /^Según el horario nuevo, Pastorea debería estar encendido ahora, y está apagado\. Puedo encenderlo ya; si no, seguirá así hasta la siguiente hora del horario\./);
  assert.match(piztu.galdera, /Ojo: la valla tendrá corriente\./);
  assert.match(piztu.galdera, /¿Lo hago\?$/);
  const itzali = ordutegiJarraipena(pastor, false);
  assert.match(itzali.galdera, /debería estar apagado ahora, y está encendido\. Puedo apagarlo ya/);
  assert.match(itzali.galdera, /pueden salir los animales\. Ojo: la valla puede volver a tener corriente\. No toques el hilo sin desenchufar/);
  assert.doesNotMatch(ordutegiJarraipena(luz, true).galdera, /valla|animales/);
});
