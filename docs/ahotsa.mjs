// Ahotsa: mikrofonoa (esaldi bat entzun) eta bozgorailua (erantzuna ozenki irakurri). Gaztelaniaz.
// Ez du aginduik bidaltzen: ezagututako testua txatean idatzia balitz bezala sartzen da.

const HIZKUNTZA = "es-ES";
// iOS-eko app instalatuan ezagutza gertaerarik gabe geldi daiteke (Codex; ez egiaztatua): muga honetan, «no-speech»
export const ENTZUN_MUGA_MS = 15000;

const ezagutzaKlasea = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

export const ahotsaBadago = () => Boolean(ezagutzaKlasea());

export function entzun({ testua, errorea, muga_ms = ENTZUN_MUGA_MS }) {
  const Klasea = ezagutzaKlasea();
  if (!Klasea) {
    errorea("ez_dago");
    return { gelditu() {} };
  }
  const ezagutza = new Klasea();
  ezagutza.lang = HIZKUNTZA;
  ezagutza.continuous = false;
  ezagutza.interimResults = false;
  ezagutza.maxAlternatives = 1;

  let amaituta = false; // gelditu() deitu da edo emaitza/errorea jada eman da: ez deitu berriro
  let zaindaria = null;
  const amaitu = () => { clearTimeout(zaindaria); const lehen = !amaituta; amaituta = true; return lehen; };

  ezagutza.onresult = (gertaera) => {
    const t = (gertaera.results?.[0]?.[0]?.transcript ?? "").trim();
    if (t && amaitu()) testua(t);
  };
  ezagutza.onerror = (gertaera) => { if (amaitu()) errorea(gertaera.error); };
  // Safari-n entzuketa emaitzarik eta errorerik gabe amaitu daiteke; pantaila ez dadin itxaroten gelditu.
  ezagutza.onend = () => { if (amaitu()) errorea("no-speech"); };

  ezagutza.start();
  zaindaria = setTimeout(() => { if (amaitu()) { ezagutza.abort(); errorea("no-speech"); } }, muga_ms);
  return {
    gelditu() {
      if (amaitu()) ezagutza.abort();
    },
  };
}

export function esan(testua) {
  const sintesia = globalThis.speechSynthesis;
  if (!sintesia || !testua) return;
  const ahotsak = sintesia.getVoices();
  const espainola = ahotsak.find((a) => a.lang?.toLowerCase().startsWith("es"));
  // Chrome-n eta iOS-n ahots-zerrenda hutsik egon daiteke oraindik kargatu ez delako: orduan
  // lang bidez hitz egiten da. Zerrenda kargatuta badago eta espainolik ez, ez da ezer esaten
  // (testua pantailan dago eta ahots okerrak ez luke ulertzerik).
  if (ahotsak.length > 0 && !espainola) return;
  const esaldia = new globalThis.SpeechSynthesisUtterance(testua);
  esaldia.lang = HIZKUNTZA;
  if (espainola) esaldia.voice = espainola;
  sintesia.cancel();
  sintesia.speak(esaldia);
}
