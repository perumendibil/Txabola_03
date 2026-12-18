// probak/nabigatzaile_itxura.mjs: Node-n docs/vendor/mqtt.esm.js (nabigatzailerako paketea) erabili ahal izateko.
// Paketeak modulua kargatzean begiratzen du «nabigatzailean gaude?» eta, ez badago, Node-ko `ws` liburutegia
// eskatzen du, paketean ez dagoena. «Web Worker» itxura egiten da (self.constructor.name = "WorkerGlobalScope"):
// horrela WebSocket natiboa erabiltzen du (Node-k badu) eta denboragailu arruntak, Worker bat sortu gabe.
// Proba guztietan LEHENENGO inportatu behar da. Nabigatzailean ez da erabiltzen.
globalThis.self ??= new (class WorkerGlobalScope {})();
