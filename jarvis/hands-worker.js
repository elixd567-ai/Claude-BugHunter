// Detecta manos fuera del hilo que dibuja, para que la pantalla nunca se trabe.
// "lm" sigue 1 mano (rapido) y "duo" sigue 2. Con una sola mano a la vista, duo solo se asoma
// de vez en cuando a buscar la segunda: buscarla en cada cuadro es lo que hacia lento el sistema.
let HL, base, model, lm, duo, ts = 0, both = true, seen = 0, skip = 0, miss = 0;
const make = (delegate, numHands) => HL.createFromOptions(
  { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' },
  { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numHands, minHandDetectionConfidence: .5, minHandPresenceConfidence: .45, minTrackingConfidence: .45 });
const run = (img, who = lm) => { ts = Math.max(ts + 1, performance.now()); return who.detectForVideo(img, ts); };
function follow(img) {
  if (!both) return run(img);
  if (seen === 1 && ++skip < 5) { const r = run(img); if (!r.landmarks.length) seen = 0; return r; }
  skip = 0; const r = run(img, duo), n = r.landmarks.length;
  if (n === 2) { seen = 2; miss = 0; } else if (seen !== 2 || ++miss > 6) { seen = n; miss = 0; } // aguanta parpadeos de la segunda
  return r;
}
function speed(img) { // mediana en ms tras calentar
  for (let i = 0; i < 3; i++) run(img);
  const r = []; for (let i = 0; i < 5; i++) { const t = performance.now(); run(img); r.push(performance.now() - t); }
  return r.sort((a, b) => a - b)[2];
}
onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      base = m.base; model = new Uint8Array(m.model); HL = (await import(base + 'vision_bundle.mjs')).HandLandmarker;
      const times = {}; let engine = m.engine;
      if (engine) { lm = await make(engine, 1); times[engine] = speed(m.img); }
      else {
        lm = await make('CPU', 1); times.CPU = speed(m.img); const cpu = lm; engine = 'CPU';
        try { postMessage({ type: 'trying' }); lm = await make('GPU', 1); times.GPU = speed(m.img); if (times.GPU < times.CPU * .9) { engine = 'GPU'; cpu.close(); } else { lm.close(); lm = cpu; } }
        catch { lm = cpu; }
      }
      duo = await make(engine, 2); run(m.img, duo); m.img.close(); both = m.hands !== 1;
      postMessage({ type: 'ready', engine, times, hands: both ? 2 : 1 });
    } else if (m.type === 'hands') { both = m.n > 1; seen = 0; }
    else if (m.type === 'frame') { const r = follow(m.img); m.img.close(); postMessage({ type: 'result', landmarks: r.landmarks, t: m.t }); }
  } catch (e) { m.img?.close?.(); postMessage({ type: 'error', message: String(e?.message || e) }); }
};
