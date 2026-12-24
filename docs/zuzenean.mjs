// docs/zuzenean.mjs: la conversación de voz en directo con Gemini Live (WebRTC). Solo la conexión: qué se dice, qué se
// enseña y qué se puede ordenar lo decide jarvis-pantaila.js. No manda nada a la placa ni toca la página.
// Por qué WebRTC y no WebSocket: el navegador ya pone la cancelación de eco (JARVIS no se oye a sí mismo por el altavoz),
// el sonido y la recuperación de cortes breves; con WebSocket habría que escribir todo eso.
import { GEMINI_ERROREAK } from "./jarvis.mjs";

const LIVE_EREDUA = "gemini-live-1";
const LIVE_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
// Castellano de España, hombre mayor, «resonante e ingenioso». Las demás: GET /v1beta/voices?type=prebuilt (es-es-…)
const LIVE_AHOTSA = "es-es-assistant-3";
const KONEXIO_MUGA_MS = 15000;
// Un micrófono olvidado sigue mandando audio a Google. shortcut: Google puede cortar antes; entonces hay que volver a empezar
const SAIO_MUGA_MS = 30 * 60 * 1000;
// Nivel gratuito, dicho por el propio Google en su error 429 (2026-12-24)
const KUPOA = "La clave gratis da para 20 conversaciones de voz al día y 5 por minuto. Espera un minuto; si sigue igual, vuelve a partir de las 9:00. Mientras, puedes usar «Hablar» o escribirme.";

async function deitu(bidea, gorputza, gakoa) {
  let erantzuna;
  try {
    erantzuna = await fetch(LIVE_URL + bidea, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": gakoa }, // en la cabecera, no en la dirección
      body: JSON.stringify(gorputza),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(KONEXIO_MUGA_MS),
    });
  } catch (e) {
    throw new Error(e.name === "TimeoutError" ? GEMINI_ERROREAK.denbora : GEMINI_ERROREAK.sarea);
  }
  if (erantzuna.ok) return erantzuna.json();
  const kodea = erantzuna.status;
  if (kodea === 401 || kodea === 403) throw new Error(GEMINI_ERROREAK.gako_okerra);
  if (kodea === 404) throw new Error("Google no encuentra el modelo de voz; puede que lo haya retirado. Cambia LIVE_EREDUA en docs/zuzenean.mjs.");
  if (kodea === 429) throw new Error(KUPOA);
  if (kodea >= 500) throw new Error(GEMINI_ERROREAK.zerbitzaria);
  // El motivo de Google ayuda a arreglarlo; nunca lleva la clave, pero se quita por si acaso
  const xehetasuna = (await erantzuna.text()).split(gakoa).join("…").slice(0, 300);
  throw new Error(/api.key/i.test(xehetasuna) ? GEMINI_ERROREAK.gako_okerra : `Google ha rechazado la conexión (${kodea}): ${xehetasuna}`);
}

/**
 * Hay que llamarla desde un toque: el iPhone solo deja abrir el micrófono y sonar así.
 * audioa: elemento <audio> por donde habla. tresnak: funciones que la IA puede pedir (formato de Interactions).
 * Avisos: egoera("konektatzen" | "entzuten" | "hizketan"); testua(id, "user" | "jarvis", trozo); testuaAmaitu(id);
 *   tresna(izena, datuak) → objeto que se le devuelve a la IA; itxita(motivo), una sola vez, con "" si se ha cerrado a propósito.
 * → { esan(texto, isilik), amaitu(motivo) }. isilik: que lo sepa sin contestar.
 */
export function zuzeneanIreki({ gakoa, jarraibideak, tresnak, audioa, egoera, testua, testuaAmaitu, tresna, itxita }) {
  const pc = new RTCPeerConnection();
  const kanalak = [];
  const nork = new Map(); // transcript_id → quién habla
  let mikro = null, amaituta = false, irekita = false;
  const tenporizadoreak = [setTimeout(() => amaitu("He cerrado el micrófono: han pasado 30 minutos."), SAIO_MUGA_MS)];

  const bidali = (gertaera) => {
    const k = kanalak.find((x) => x.readyState === "open");
    k?.send(JSON.stringify(gertaera));
    return Boolean(k);
  };
  function mikroaItxi() { mikro?.getTracks().forEach((p) => p.stop()); }
  function amaitu(motiboa = "") {
    if (amaituta) return;
    amaituta = true;
    tenporizadoreak.forEach(clearTimeout);
    mikroaItxi();
    audioa.srcObject = null;
    // Cerrar solo aquí deja la conversación abierta en Google hasta una hora (y solo caben 5 a la vez): se le avisa
    // y se le da un momento para que el mensaje salga antes de cortar la conexión.
    bidali({ event_type: "interaction.cancel" });
    setTimeout(() => pc.close(), 300);
    itxita(motiboa);
  }

  async function jaso(g) {
    switch (g.event_type) {
      case "output.transcript.start": nork.set(g.transcript_id, g.source === "user" ? "user" : "jarvis"); return;
      case "output.transcript.delta":
        if (nork.has(g.transcript_id) && g.text && g.transcription_type !== "interim") testua(g.transcript_id, nork.get(g.transcript_id), g.text);
        return;
      case "output.transcript.stop": testuaAmaitu(g.transcript_id); return;
      case "output.audio.start": egoera("hizketan"); return;
      case "output.audio.stop":
      case "output.interrupted": egoera("entzuten"); return;
      case "function_call": {
        const emaitza = await tresna(g.name, g.arguments);
        bidali({ event_type: "function_result", call_id: g.call_id, name: g.name, is_error: false, result: emaitza });
        return;
      }
      // Sin cupo, Google acepta la llamada y lo dice después por aquí
      case "error": amaitu(/quota|rate_limit/.test(g.error?.code) ? KUPOA : `Gemini ha cortado la conversación: ${g.error?.message ?? "sin motivo"}`); return;
      default: // consumo, estado…: no hacen falta
    }
  }
  function kanalaEntzun(k) {
    kanalak.push(k);
    k.binaryType = "arraybuffer";
    k.onopen = () => { if (!amaituta && !irekita) { irekita = true; egoera("entzuten"); } };
    k.onmessage = (m) => {
      if (amaituta) return;
      jaso(JSON.parse(typeof m.data === "string" ? m.data : new TextDecoder().decode(m.data)))
        .catch((e) => { console.error("JARVIS zuzenean:", e); amaitu(`Ha pasado algo inesperado (${e.message}). Vuelve a empezar.`); });
    };
    k.onclose = () => amaitu("Google ha cerrado la conversación. Vuelve a empezar.");
  }

  async function konektatu() {
    egoera("konektatzen");
    mikro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (amaituta) return mikroaItxi(); // «Terminar» mientras el móvil preguntaba por el micrófono
    for (const pista of mikro.getTracks()) pc.addTrack(pista, mikro);
    pc.ontrack = (e) => { audioa.srcObject = e.streams[0] ?? new MediaStream([e.track]); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") amaitu("Se ha cortado la conexión. Mira la cobertura y vuelve a empezar."); };
    // El servidor abre su propio canal «events» y manda por él; el nuestro hace falta en la oferta. Se escuchan los dos.
    pc.ondatachannel = (e) => kanalaEntzun(e.channel);
    kanalaEntzun(pc.createDataChannel("events"));
    await pc.setLocalDescription();
    const { id } = await deitu("", {
      model: LIVE_EREDUA,
      store: false,
      system_instruction: jarraibideak,
      tools: tresnak,
      generation_config: { speech_config: [{ voice: LIVE_AHOTSA, language: "es-ES" }] },
    }, gakoa);
    if (amaituta) return;
    const { answer_sdp } = await deitu(`/${encodeURIComponent(id)}:webrtc`, { offer_sdp: pc.localDescription.sdp }, gakoa);
    if (amaituta) return;
    await pc.setRemoteDescription({ type: "answer", sdp: answer_sdp });
    tenporizadoreak.push(setTimeout(() => { if (!irekita) amaitu(GEMINI_ERROREAK.denbora); }, KONEXIO_MUGA_MS));
  }
  konektatu().catch((e) => amaitu(
    e.name === "NotAllowedError" ? "No tengo permiso para usar el micrófono: mira los permisos de la app."
      : e.name === "NotFoundError" ? "No encuentro ningún micrófono." : e.message));

  return {
    amaitu,
    esan: (t, isilik = false) => bidali({ event_type: "input", content: [{ type: "text", text: t }], input_mode: isilik ? "silent" : "immediate" }),
  };
}
