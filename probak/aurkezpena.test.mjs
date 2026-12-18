// docs/aurkezpena.mjs-ren probak. Proiektuaren karpetatik:  node --test probak/aurkezpena.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  erregelaZatiak, ordutegiLaburpena, zirriborroaErakusteko, zirriborroaAldatuta, iraupenaTestua, duelaTestua, zenbakiaTestua, gertaeraTestua, ABIARAZTE_MOTIBOAK,
} from "../docs/aurkezpena.mjs";
import { erregistroaIrakurri } from "../docs/logika.mjs";

const hurbil = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test("erregela: tarte arrunta eta gauerdia gurutzatzen duena", () => {
  const z = erregelaZatiak([{ piztu: "06:00", itzali: "12:00" }, { piztu: "22:00", itzali: "06:00" }]);
  assert.equal(z.length, 3);
  hurbil(z[0].ezkerra, 25); hurbil(z[0].zabalera, 25);
  hurbil(z[1].ezkerra, 91.666666666666671); hurbil(z[1].zabalera, 8.333333333333329);
  hurbil(z[2].ezkerra, 0); hurbil(z[2].zabalera, 25);
});

test("erregela: gauerdian itzaltzen dena (18:00-00:00) zati bakarra da; 00:00 eta 23:59 ertzak", () => {
  const z = erregelaZatiak([{ piztu: "18:00", itzali: "00:00" }]);
  assert.equal(z.length, 1);
  hurbil(z[0].ezkerra, 75); hurbil(z[0].zabalera, 25);
  const ertzak = erregelaZatiak([{ piztu: "00:00", itzali: "23:59" }]);
  hurbil(ertzak[0].ezkerra, 0); hurbil(ertzak[0].zabalera, (1439 / 1440) * 100);
  assert.deepEqual(erregelaZatiak([]), []);
});

test("zirriborroa erregelan: bete gabeko eta okerreko tarteak kanpoan; aldaketak antzematen dira", () => {
  const z = { gaituta: false, tarteak: [{ piztu: "07:00", itzali: "09:00" }, { piztu: "", itzali: "" }, { piztu: "10:00", itzali: "10:00" }, { piztu: "7:00", itzali: "08:00" }] };
  assert.deepEqual(zirriborroaErakusteko(z), { gaituta: false, tarteak: [{ piztu: "07:00", itzali: "09:00" }] });
  const gordea = { gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }] };
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }] }, gordea), false);
  assert.equal(zirriborroaAldatuta({ gaituta: false, tarteak: [{ piztu: "07:00", itzali: "09:00" }] }, gordea), true);
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:30" }] }, gordea), true);
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [] }, { gaituta: false, tarteak: [] }), false); // Codex 4
});

test("ordutegiaren laburpena", () => {
  assert.equal(ordutegiLaburpena({ gaituta: true, tarteak: [] }), "Ordutegirik ez.");
  assert.equal(ordutegiLaburpena({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }, { piztu: "18:00", itzali: "21:30" }] }),
    "Pizteko orduak: 07:00–09:00, 18:00–21:30.");
  assert.equal(ordutegiLaburpena({ gaituta: false, tarteak: [{ piztu: "22:00", itzali: "06:00" }] }),
    "Ordutegia desgaituta: 22:00–06:00 ez da betetzen.");
});

test("iraupenak eta «duela»: mugak", () => {
  assert.equal(iraupenaTestua(0), "0 s");
  assert.equal(iraupenaTestua(59), "59 s");
  assert.equal(iraupenaTestua(60), "1 min");
  assert.equal(iraupenaTestua(3599), "59 min");
  assert.equal(iraupenaTestua(3600), "1 h");
  assert.equal(iraupenaTestua(3900), "1 h 5 min");
  assert.equal(iraupenaTestua(86400), "1 egun");
  assert.equal(iraupenaTestua(86400 + 4 * 3600 + 59), "1 egun 4 h");
  assert.equal(duelaTestua(59), "orain");
  assert.equal(duelaTestua(60), "duela 1 min");
  assert.equal(duelaTestua(3600), "duela 1 h");
  assert.equal(duelaTestua(2 * 86400), "duela 2 egun");
});

test("zenbakiak minus ikurrarekin", () => {
  assert.equal(zenbakiaTestua(-78), "\u221278");
  assert.equal(zenbakiaTestua(0), "0");
  assert.equal(zenbakiaTestua(21.5), "21.5");
});

test("gertaerak: probak/datuak/erregistroa.json-eko mota guztiak esaldi bihurtzen dira", () => {
  const e = erregistroaIrakurri(readFileSync(new URL("./datuak/erregistroa.json", import.meta.url), "utf8"));
  assert.ok(e.ok);
  const releak = [{ id: "pastor", izena: "Pastorea" }, { id: "oiloargi", izena: "Oilo argia" }];
  for (const g of e.datuak.gertaerak) {
    const t = gertaeraTestua(g, releak);
    assert.ok(t.length > 0 && t !== g.mota, `${g.mota} → ${t}`);
  }
  assert.equal(gertaeraTestua({ mota: "lehenetsia", xehetasuna: 0 }, releak), "Pastorea egoera lehenetsian jarri da");
  assert.equal(gertaeraTestua({ mota: "lehenetsia", xehetasuna: 5 }, releak), "6. errelea egoera lehenetsian jarri da");
  assert.equal(gertaeraTestua({ mota: "abiaraztea", xehetasuna: 1 }), "Abiarazi da: korrontea itzuli da");
  assert.equal(gertaeraTestua({ mota: "abiaraztea", xehetasuna: 9 }), "Abiarazi da: 9. arrazoia");
  assert.equal(gertaeraTestua({ mota: "berria", xehetasuna: 0 }), "berria");
  assert.equal(ABIARAZTE_MOTIBOAK.length, 7); // PLAN.md: 0 ezezaguna … 6 konexiorik_ez
});
