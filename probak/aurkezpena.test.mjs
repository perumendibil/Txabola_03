// docs/aurkezpena.mjs-ren probak. Proiektuaren karpetatik:  node --test probak/aurkezpena.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  erregelaZatiak, leihoZatiak, tenporizadoreTartea, egunakTestua, tenporizadoreTestua, ordutegiLaburpena, zirriborroaErakusteko, zirriborroaAldatuta,
  gaurkoLeihoak, ordutegiakAldatuBehar, astekoEguna, txabolakoOrdua, TXABOLA_ORDUA, iraupenaTestua, duelaTestua, zenbakiaTestua, gertaeraTestua, ABIARAZTE_MOTIBOAK,
  egoeraEstimatua, estimazioTestua, egoeraXehetasuna,
} from "../docs/aurkezpena.mjs";
import { egoeraIrakurri, erregistroaIrakurri } from "../docs/logika.mjs";

// Laburpenak «–»-ren ondoren U+2060 darama (lerro-jauzirik ez tartearen erdian)
const loturik = (s) => s.replaceAll("–", "–\u2060");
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

test("gaurko leihoak egunekin: gaur hasten direnak eta atzotik datozen buztanak (firmwareko gaurko_leihoak bezala)", () => {
  // asteartea = 1 (astelehena 0). «Al,Ar 22:00-02:00» + «Ar 07:00-08:00» + «Az 09:00-10:00»
  const tarteak = [
    { piztu: "22:00", itzali: "02:00", egunak: "1100000" },
    { piztu: "07:00", itzali: "08:00", egunak: "0100000" },
    { piztu: "09:00", itzali: "10:00", egunak: "0010000" },
  ];
  assert.deepEqual(gaurkoLeihoak(tarteak, 1), [
    { piztu: "00:00", itzali: "02:00" },   // astelehenekoaren buztana
    { piztu: "22:00", itzali: "02:00" },   // gaurkoa, gauerdia zeharkatzen du
    { piztu: "07:00", itzali: "08:00" },
  ]);
  assert.deepEqual(gaurkoLeihoak(tarteak, 3), []);   // osteguna: ezer ez
  // egunak gabe = egunero
  assert.deepEqual(gaurkoLeihoak([{ piztu: "07:00", itzali: "09:00" }], 6), [{ piztu: "07:00", itzali: "09:00" }]);
  // igandeko gauerdikoa astelehenean buztana da (astea biribila)
  assert.deepEqual(gaurkoLeihoak([{ piztu: "23:00", itzali: "01:00", egunak: "0000001" }], 0), [{ piztu: "00:00", itzali: "01:00" }]);
});

test("gaurko leihoen zatiak: gaur hasi eta gauerdia zeharkatzen duena 24:00-an mozten da (biharko zatia ez da gaurkoa)", () => {
  const z = leihoZatiak([{ piztu: "00:00", itzali: "02:00" }, { piztu: "22:00", itzali: "02:00" }]);
  assert.equal(z.length, 2);
  hurbil(z[0].ezkerra, 0); hurbil(z[0].zabalera, (120 / 1440) * 100);
  hurbil(z[1].ezkerra, (1320 / 1440) * 100); hurbil(z[1].zabalera, (120 / 1440) * 100);
  assert.deepEqual(leihoZatiak([]), []);
});

test("tenporizadorea erregelan: amaiera ordu lokaletik (ordu-aldaketa), biharko amaiera 24:00-an, amaituta null", () => {
  // 2026-03-29 01:55 CET; amaiera 03:10 CEST (benetan 15 min). Minutuak gehituta 02:10 aterako litzateke (Codex)
  assert.deepEqual(tenporizadoreTartea({ amaiera_s: 1774746600, piztuta: false }, 1774745700000), { hasi: 115, amaitu: 190, piztuta: false });
  // Urriko 2026-10-25 02:55 CEST (00:55 UTC); amaiera 02:10 CET (01:10 UTC), benetan 15 min geroago
  assert.deepEqual(tenporizadoreTartea({ amaiera_s: 1792890600, piztuta: true }, 1792889700000), { hasi: 175, amaitu: 130, piztuta: true });
  // Egun arrunta: 2026-12-19 23:00 CET, amaiera bihar 01:00 → 24:00 arte
  assert.deepEqual(tenporizadoreTartea({ amaiera_s: 1797724800, piztuta: true }, 1797717600000), { hasi: 1380, amaitu: 1440, piztuta: true });
  assert.equal(tenporizadoreTartea({ amaiera_s: 1797710400, piztuta: true }, 1797710400000), null);
  assert.equal(tenporizadoreTartea(null, 1797710400000), null);
});

test("erregela + tenporizadorea: benetan gertatuko dena", () => {
  const pc = (min) => (min / 1440) * 100;
  // Zatiak minututan, irakurtzeko errazago: [hasi, amaitu, mota]
  const min = (z) => z.map((x) => [Math.round((x.ezkerra / 100) * 1440), Math.round(((x.ezkerra + x.zabalera) / 100) * 1440), x.mota]);
  const franja = [{ piztu: "13:45", itzali: "14:30" }];
  // Itzaltzeko tenporizadorea franjaren erdian: 13:44-13:53 → 13:45-13:53 marratua, gero berdea
  assert.deepEqual(min(leihoZatiak(franja, { tenp: { hasi: 824, amaitu: 833, piztuta: false } })),
    [[825, 833, "itzalita"], [833, 870, "ordutegia"]]);
  // Franja osoa estaltzen du → dena marratua
  assert.deepEqual(min(leihoZatiak(franja, { tenp: { hasi: 800, amaitu: 900, piztuta: false } })), [[825, 870, "itzalita"]]);
  // Franjatik kanpo (itzalita zegoen) → ez da ezer marrazten tenporizadorearentzat
  assert.deepEqual(min(leihoZatiak(franja, { tenp: { hasi: 600, amaitu: 700, piztuta: false } })), [[825, 870, "ordutegia"]]);
  // Pizteko tenporizadorea franjatik kanpo → berdea; franjaren zati bat estaltzen badu, bat egiten dute (bikoiztu gabe)
  assert.deepEqual(min(leihoZatiak(franja, { tenp: { hasi: 600, amaitu: 700, piztuta: true } })),
    [[825, 870, "ordutegia"], [600, 700, "piztuta"]]);
  assert.deepEqual(min(leihoZatiak(franja, { tenp: { hasi: 860, amaitu: 900, piztuta: true } })),
    [[825, 860, "ordutegia"], [860, 900, "piztuta"]]);
  // Ordutegia desgaituta: itzaltzeko tenporizadoreak ez du aldatzen (grisa); pizteko tenporizadoreak bai (berdea)
  assert.deepEqual(min(leihoZatiak(franja, { gaituta: false, tenp: { hasi: 824, amaitu: 833, piztuta: false } })),
    [[825, 870, "ordutegia"]]);
  assert.deepEqual(min(leihoZatiak(franja, { gaituta: false, tenp: { hasi: 824, amaitu: 833, piztuta: true } })),
    [[833, 870, "ordutegia"], [824, 833, "piztuta"]]);
  // Bi franja eta tenporizadore bat biak ukitzen: bakoitza bere aldetik mozten da
  assert.deepEqual(min(leihoZatiak([{ piztu: "07:00", itzali: "09:00" }, { piztu: "10:00", itzali: "12:00" }],
    { tenp: { hasi: 480, amaitu: 660, piztuta: false } })),
    [[420, 480, "ordutegia"], [480, 540, "itzalita"], [600, 660, "itzalita"], [660, 720, "ordutegia"]]);
  // Tenporizadorerik gabe: lehengo zatiak, «ordutegia» motarekin
  const z = leihoZatiak(franja);
  hurbil(z[0].ezkerra, pc(825)); hurbil(z[0].zabalera, pc(45)); assert.equal(z[0].mota, "ordutegia");
});

test("egunen testua: egunero, tarte jarraituak eta bakanak", () => {
  assert.equal(egunakTestua("1111111"), "egunero");
  assert.equal(egunakTestua(undefined), "egunero");
  assert.equal(egunakTestua("1111100"), "Al–Ol");
  assert.equal(egunakTestua("0000011"), "Lr–Ig");
  assert.equal(egunakTestua("1010100"), "Al, Az, Ol");
  assert.equal(egunakTestua("0000001"), "Ig");
  // bigarren argumentua: arau bera beste hizkuntza batean (JARVIS, gaztelania)
  const es = { laburdurak: ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"], guztiak: "todos los días" };
  assert.equal(egunakTestua("1111111", es), "todos los días");
  assert.equal(egunakTestua("1111100", es), "lun–vie");
  assert.equal(egunakTestua("1010100", es), "lun, mié, vie");
  assert.equal(egunakTestua("0000001", es), "dom");
});

test("laburpena v2: egunekin, argi orduekin eta gaurko leihoarekin", () => {
  assert.equal(ordutegiLaburpena({ gaituta: true, mota: "franjak", tarteak: [{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }, { piztu: "09:00", itzali: "11:00", egunak: "0000011" }] }),
    loturik("Pizteko orduak: 07:00–09:00 (Al–Ol), 09:00–11:00 (Lr–Ig)."));
  assert.equal(ordutegiLaburpena({ gaituta: true, mota: "argia", tarteak: [], argi_orduak: "15:00" }, [{ piztu: "02:45", itzali: "08:27" }]),
    "Argi orduak: 15:00 egunean. Gaur 02:45–08:27.");
  assert.equal(ordutegiLaburpena({ gaituta: true, mota: "argia", tarteak: [], argi_orduak: "15:00" }, []),
    "Argi orduak: 15:00 egunean. Gaur ez da piztuko: eguna nahikoa luzea da.");
  assert.equal(ordutegiLaburpena({ gaituta: false, mota: "argia", tarteak: [], argi_orduak: "15:00" }, []),
    "Ordutegia desgaituta: argi orduak (15:00) ez dira betetzen.");
});

test("tenporizadorearen testua: noiz arte eta gero zer", () => {
  const amaiera_s = Date.UTC(2026, 11, 18, 17, 30) / 1000;   // 18:30 Madrilen (CET)
  const ordua = (s) => new Intl.DateTimeFormat("eu", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" }).format(s * 1000);
  assert.equal(ordua(amaiera_s), "18:30");
  assert.equal(tenporizadoreTestua({ amaiera_s, piztuta: false, ondoren: true }),
    `Itzalita ${ordua(amaiera_s)} arte; gero piztuko da.`);
  assert.equal(tenporizadoreTestua({ amaiera_s, piztuta: true, ondoren: false }),
    `Piztuta ${ordua(amaiera_s)} arte; gero itzaliko da.`);
  assert.equal(tenporizadoreTestua({ amaiera_s, piztuta: true, ondoren: true }),
    `Piztuta ${ordua(amaiera_s)} arte; gero piztuta jarraituko du.`);
  assert.equal(tenporizadoreTestua(null), "");
});

test("txabolako ordua: Europe/Madrid, mugikorraren ordu-zona edozein dela (Codex, 4. fasea)", () => {
  // 2026-12-20 23:30 UTC = astelehena 00:30 Madrilen (CET): Peruko mugikor batean igandea litzateke
  assert.deepEqual(txabolakoOrdua(Date.UTC(2026, 11, 20, 23, 30)), { eguna: 0, minutuak: 30 });
  // 2026-07-01 10:15 UTC = asteazkena 12:15 Madrilen (CEST)
  assert.deepEqual(txabolakoOrdua(Date.UTC(2026, 6, 1, 10, 15)), { eguna: 2, minutuak: 735 });
  assert.equal(TXABOLA_ORDUA.format(Date.UTC(2026, 11, 20, 23, 30)), "00:30");
});

test("argi orduen laburpena gorde gabe: gaurko leihoa gailuak kalkulatuko du", () => {
  assert.equal(ordutegiLaburpena({ gaituta: true, mota: "argia", tarteak: [], argi_orduak: "16:00" }, null),
    "Argi orduak: 16:00 egunean. Gaurko leihoa gailuak kalkulatuko du gordetzean.");
});

test("asteko eguna: astelehena 0 … igandea 6", () => {
  assert.equal(astekoEguna(new Date(2026, 11, 18)), 4);   // 2026-12-18 ostirala
  assert.equal(astekoEguna(new Date(2026, 11, 20)), 6);   // igandea
  assert.equal(astekoEguna(new Date(2026, 11, 21)), 0);   // astelehena
});

test("zirriborroa erregelan: bete gabeko eta okerreko tarteak kanpoan; aldaketak antzematen dira", () => {
  const z = { gaituta: false, tarteak: [{ piztu: "07:00", itzali: "09:00" }, { piztu: "", itzali: "" }, { piztu: "10:00", itzali: "10:00" }, { piztu: "7:00", itzali: "08:00" }] };
  assert.deepEqual(zirriborroaErakusteko(z),
    { gaituta: false, mota: "franjak", argi_orduak: undefined, tarteak: [{ piztu: "07:00", itzali: "09:00" }] });
  assert.deepEqual(zirriborroaErakusteko({ gaituta: true, mota: "argia", tarteak: [{ piztu: "07:00", itzali: "09:00" }], argi_orduak: "15:00" }),
    { gaituta: true, mota: "argia", argi_orduak: "15:00", tarteak: [] });
  const gordea = { gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }] };
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }] }, gordea), false);
  assert.equal(zirriborroaAldatuta({ gaituta: false, tarteak: [{ piztu: "07:00", itzali: "09:00" }] }, gordea), true);
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:30" }] }, gordea), true);
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [] }, { gaituta: false, tarteak: [] }), false); // Codex 4
  // v2: egunak, mota eta argi orduak ere aldaketak dira
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00", egunak: "1111100" }] }, gordea), true);
  assert.equal(zirriborroaAldatuta({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00", egunak: "1111111" }] }, gordea), false);
  assert.equal(zirriborroaAldatuta({ gaituta: true, mota: "argia", tarteak: [], argi_orduak: "15:00" },
    { gaituta: true, mota: "argia", tarteak: [], argi_orduak: "14:00" }), true);
});

test("ordutegiaren laburpena", () => {
  assert.equal(ordutegiLaburpena({ gaituta: true, tarteak: [] }), "Ordutegirik ez.");
  assert.equal(ordutegiLaburpena({ gaituta: true, tarteak: [{ piztu: "07:00", itzali: "09:00" }, { piztu: "18:00", itzali: "21:30" }] }),
    loturik("Pizteko orduak: 07:00–09:00 (egunero), 18:00–21:30 (egunero)."));
  assert.equal(ordutegiLaburpena({ gaituta: false, tarteak: [{ piztu: "22:00", itzali: "06:00" }] }),
    loturik("Ordutegia desgaituta: 22:00–06:00 (egunero) ez da betetzen."));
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
  assert.equal(gertaeraTestua({ mota: "tenporizadorea_hasi", xehetasuna: 0 }, releak), "Pastorea: tenporizadorea hasi da");
  assert.equal(gertaeraTestua({ mota: "tenporizadorea_amaitu", xehetasuna: 1 }, releak), "Oilo argia: tenporizadorea amaitu da");
  assert.equal(gertaeraTestua({ mota: "eskuz_itzali", xehetasuna: 0 }, releak), "Pastorea eskuz itzali da");
  assert.equal(gertaeraTestua({ mota: "ordutegiak_piztu", xehetasuna: 1 }, releak), "Oilo argia ordutegiak piztu du");
  assert.equal(gertaeraTestua({ mota: "mqtt_etena", kopurua: 7 }), "Zerbitzariarekiko konexioa 7 aldiz eten da");
  assert.equal(gertaeraTestua({ mota: "wifi_etena", kopurua: 1 }), "Wifia eten da");
  assert.equal(ABIARAZTE_MOTIBOAK.length, 7); // PLAN.md: 0 ezezaguna … 6 konexiorik_ez
});

// Erabilera-errepasoa (2026-12-22): 22:00–06:00 gordeta 23:00etan, errelea itzalita → biharko 22:00ak arte ez zen pizten, abisurik gabe
test("ordutegi berria eta errelea bat ez datozenean: nola egon beharko lukeen orain (edo null)", () => {
  const gauean = Date.UTC(2026, 11, 21, 22, 0);   // 23:00 Madrilen, astelehena
  const goizean = Date.UTC(2026, 11, 21, 4, 0);   // 05:00
  const egunez = Date.UTC(2026, 11, 21, 11, 0);   // 12:00
  const tarteak = [{ piztu: "22:00", itzali: "06:00", egunak: "1111111" }];
  const gaur = [{ piztu: "00:00", itzali: "06:00" }, { piztu: "22:00", itzali: "06:00" }];
  const rele = (piztuta, gehiago = {}) => ({ piztuta, tenporizadorea: null, gaur, ordutegia: { gaituta: true, mota: "franjak", tarteak }, ...gehiago });
  assert.equal(ordutegiakAldatuBehar(rele(false), gauean), true);
  assert.equal(ordutegiakAldatuBehar(rele(false), goizean), true, "atzotik datorren buztana");
  assert.equal(ordutegiakAldatuBehar(rele(true), egunez), false);
  // Bat datoz: ez dago ezer galdetzeko
  assert.equal(ordutegiakAldatuBehar(rele(true), gauean), null);
  assert.equal(ordutegiakAldatuBehar(rele(false), egunez), null);
  // Mugak: 06:00etan itzalita, 22:00etan piztuta (firmwarean bezala)
  assert.equal(ordutegiakAldatuBehar(rele(true), Date.UTC(2026, 11, 21, 5, 0)), false);
  assert.equal(ordutegiakAldatuBehar(rele(false), Date.UTC(2026, 11, 21, 21, 0)), true);
  assert.equal(ordutegiakAldatuBehar(rele(false), Date.UTC(2026, 11, 21, 20, 59)), null);
  // Ordutegiak ez du ezer agintzen: desgaituta, tarterik gabe, edo tenporizadore bat martxan (hark agintzen du)
  assert.equal(ordutegiakAldatuBehar(rele(false, { ordutegia: { gaituta: false, mota: "franjak", tarteak } }), gauean), null);
  assert.equal(ordutegiakAldatuBehar(rele(true, { gaur: [], ordutegia: { gaituta: true, mota: "franjak", tarteak: [] } }), egunez), null);
  assert.equal(ordutegiakAldatuBehar(rele(false, { tenporizadorea: { amaiera_s: 1, piztuta: false, ondoren: false } }), gauean), null);
  // Gaur ez den eguna (tarterik ez gaur) → itzalita; argi orduak → gailuaren leihoa
  assert.equal(ordutegiakAldatuBehar(rele(true, { gaur: [] }), egunez), false);
  const argia = { gaur: [{ piztu: "02:45", itzali: "08:27" }], ordutegia: { gaituta: true, mota: "argia", tarteak: [], argi_orduak: "15:00" } };
  assert.equal(ordutegiakAldatuBehar(rele(false, argia), goizean), true);
  assert.equal(ordutegiakAldatuBehar(rele(true, argia), egunez), false);
});

// Segurtasun-berrikuspena (2026-12-22): 20:00–00:00 ordutegiarekin firmwareak {00:00, 00:00} buztan hutsa ere bidaltzen du
// (ordutegia.cpp, gaurko_leihoak); «egun osoa piztuta» irakurtzen zen, eta app-ak hesia piztea eskaintzen zuen
test("ordutegi berria: gauerdian amaitzen den tarteak ez du egun osoa pizten", () => {
  const e = JSON.parse(readFileSync(new URL("./datuak/egoera.json", import.meta.url), "utf8"));
  const r = e.releak[0];
  Object.assign(r, { piztuta: false, tenporizadorea: null, gaur: [{ piztu: "00:00", itzali: "00:00" }, { piztu: "20:00", itzali: "00:00" }],
    ordutegia: { gaituta: true, mota: "franjak", tarteak: [{ piztu: "20:00", itzali: "00:00", egunak: "1111111" }] } });
  const irakurria = (piztuta) => { r.piztuta = piztuta; const x = egoeraIrakurri(JSON.stringify(e)); assert.ok(x.ok, x.errorea); return x.datuak.releak[0]; };
  assert.deepEqual(irakurria(false).gaur, [{ piztu: "20:00", itzali: "00:00" }]);
  const eguerdia = Date.UTC(2026, 11, 21, 11, 0), gaua = Date.UTC(2026, 11, 21, 20, 0);
  assert.equal(ordutegiakAldatuBehar(irakurria(false), eguerdia), null, "itzalita egon behar du, eta hala dago: ez galdetu");
  assert.equal(ordutegiakAldatuBehar(irakurria(true), eguerdia), false);
  assert.equal(ordutegiakAldatuBehar(irakurria(false), gaua), true);
});

// ---------------------------------------------------------------------------
// Estimazioa (gailuaren berririk gabe). 2026-12-23 asteazkena da; neguan txabola = UTC+1
// ---------------------------------------------------------------------------
const lok = (eguna, ordua) => Date.parse(`2026-12-${eguna}T${ordua}:00+01:00`);
const seg = (eguna, ordua) => lok(eguna, ordua) / 1000;
const errelea = (aldaketak = {}) => ({
  id: "pastor", izena: "Pastorea", piztuta: true, abisatu_berriz_piztean: true, gaur: [], tenporizadorea: null,
  ordutegia: { gaituta: false, mota: "franjak", tarteak: [] }, ...aldaketak,
});
const franjak = (...tarteak) => ({ gaituta: true, mota: "franjak", tarteak: tarteak.map(([piztu, itzali, egunak = "1111111"]) => ({ piztu, itzali, egunak })) });

test("estimazioa: ordutegirik gabe, azken egoera; desgaitutakoak ez du agintzen; ordurik gabe, null", () => {
  assert.equal(egoeraEstimatua(errelea(), seg(20, "10:00"), lok(23, "10:00")), true);
  assert.equal(egoeraEstimatua(errelea({ piztuta: false }), seg(20, "10:00"), lok(23, "10:00")), false);
  const desgaituta = { ...franjak(["07:00", "09:00"]), gaituta: false };
  assert.equal(egoeraEstimatua(errelea({ ordutegia: desgaituta }), seg(23, "06:00"), lok(23, "10:00")), true);
  assert.equal(egoeraEstimatua(errelea(), null, lok(23, "10:00")), null);
});

test("estimazioa: ordutegiaren mugak zehatz; eskuzko aldaketak hurrengo mugara arte irauten du", () => {
  const r = errelea({ piztuta: false, ordutegia: franjak(["07:00", "09:00"]) });
  assert.equal(egoeraEstimatua(r, seg(23, "06:00"), lok(23, "06:59")), false);
  assert.equal(egoeraEstimatua(r, seg(23, "06:00"), lok(23, "07:00")), true);
  assert.equal(egoeraEstimatua(r, seg(23, "06:00"), lok(23, "08:59")), true);
  assert.equal(egoeraEstimatua(r, seg(23, "06:00"), lok(23, "09:00")), false);
  assert.equal(egoeraEstimatua(r, seg(23, "07:30"), lok(23, "08:30")), false, "07:30ean eskuz itzalita: 09:00ak arte horrela");
  assert.equal(egoeraEstimatua(r, seg(23, "07:30"), lok(24, "07:30")), true);
});

test("estimazioa: gauerdia, asteko egunak eta aste luzea", () => {
  const gauez = errelea({ piztuta: false, ordutegia: franjak(["22:00", "06:00", "0010000"]) }); // asteazkenetan
  assert.equal(egoeraEstimatua(gauez, seg(23, "20:00"), lok(23, "23:00")), true);
  assert.equal(egoeraEstimatua(gauez, seg(23, "20:00"), lok(24, "05:59")), true);
  assert.equal(egoeraEstimatua(gauez, seg(23, "20:00"), lok(24, "06:00")), false);
  assert.equal(egoeraEstimatua(gauez, seg(24, "20:00"), lok(25, "02:00")), false, "ostegunean ez");
  assert.equal(egoeraEstimatua(gauez, seg("01", "10:00"), lok(30, "21:59")), false);
  assert.equal(egoeraEstimatua(gauez, seg("01", "10:00"), lok(30, "22:00")), true);
});

test("estimazioa: tenporizadoreak agintzen du amaitu arte; gero «ondoren», eta gero ordutegia", () => {
  const tenporizadorea = { amaiera_s: seg(23, "12:00"), piztuta: false, ondoren: true };
  const r = errelea({ piztuta: false, tenporizadorea, ordutegia: franjak(["11:00", "13:00"]) });
  assert.equal(egoeraEstimatua(r, seg(23, "10:00"), lok(23, "11:59")), false, "11:00etako muga ez da betetzen");
  assert.equal(egoeraEstimatua(r, seg(23, "10:00"), lok(23, "12:00")), true);
  assert.equal(egoeraEstimatua(r, seg(23, "10:00"), lok(23, "13:00")), false);
});

test("estimazioa: argi orduak, gailuaren azken leihoarekin; leihorik gabe ez da asmatzen", () => {
  const ordutegia = { gaituta: true, mota: "argia", argi_orduak: "15:00" };
  const r = errelea({ piztuta: false, ordutegia, gaur: [{ piztu: "02:45", itzali: "08:27" }] });
  assert.equal(egoeraEstimatua(r, seg(22, "22:00"), lok(23, "03:00")), true);
  assert.equal(egoeraEstimatua(r, seg(22, "22:00"), lok(23, "08:27")), false);
  assert.equal(egoeraEstimatua(errelea({ ordutegia }), seg(22, "22:00"), lok(23, "03:00")), null);
  assert.equal(egoeraEstimatua(errelea({ ordutegia, piztuta: false }), seg(22, "22:00"), lok(23, "03:00")), false);
});

test("estimazioaren testua: zertan oinarritzen den, noizkoa den eta argindarraren oharra", () => {
  assert.equal(estimazioTestua(errelea({ ordutegia: franjak(["07:00", "21:00"]) }), seg(23, "10:00"), lok(23, "12:00"), false),
    "Ezin da ziurtatu, baina ordutegia eta azken egoera kontuan hartuta PIZTUTA egon beharko litzateke. Azken aldiz piztuta ikusi da (10:00).");
  assert.match(estimazioTestua(errelea(), seg(22, "10:00"), lok(23, "12:00"), true), /baina azken egoera kontuan.*\(.*22.*10:00\)\. Txabolan argindarrik ez badago, itzalita egongo da\.$/);
  const itzalita = estimazioTestua(errelea({ piztuta: false }), seg(23, "10:00"), lok(23, "12:00"), true);
  assert.match(itzalita, /ITZALITA egon beharko/);
  assert.doesNotMatch(itzalita, /argindarrik/);
  assert.equal(estimazioTestua(errelea(), null, lok(23, "12:00"), true), "");
});

test("egoeraren xehetasuna: noiztik, azken gertaera bat datorrenean bakarrik", () => {
  const r = errelea({ piztuta: false });
  const g = (mota, ordua_s, xehetasuna = 0) => ({ mota, ordua_s, xehetasuna });
  const x = (gertaerak, rele = r) => egoeraXehetasuna(rele, [rele], gertaerak, lok(23, "12:00"));
  assert.equal(x([g("eskuz_itzali", seg(23, "00:01")), g("eskuz_piztu", seg(23, "01:00"), 1)]), "00:01 ordutik itzalita. Ez da berez piztuko.");
  assert.equal(x([g("eskuz_itzali", seg(23, "00:01")), g("tenporizadorea_amaitu", seg(23, "02:00"))]), "Ez da berez piztuko.");
  assert.equal(x([g("eskuz_piztu", seg(23, "00:01"))]), "Ez da berez piztuko.", "erregistroa ez dator egoerarekin bat");
  assert.equal(x([g("eskuz_itzali", null)]), "Ez da berez piztuko.");
  assert.equal(x([], errelea()), "Ez da berez itzaliko.");
  assert.equal(x([], errelea({ ordutegia: franjak(["07:00", "09:00"]) })), "");
  assert.equal(x([], errelea({ tenporizadorea: { amaiera_s: 1, piztuta: true, ondoren: false } })), "");
});
