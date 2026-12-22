// Detecta manos fuera del hilo que dibuja, para que la pantalla nunca se trabe.
let HL, base, model, lm, ts = 0;
const make = (delegate, numHands) => HL.createFromOptions(
  { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' },
  { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numHands, minHandDetectionConfidence: .5, minHandPresenceConfidence: .45, minTrackingConfidence: .45 });
const run = img => { ts = Math.max(ts + 1, performance.now()); return lm.detectForVideo(img, ts); };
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
      m.img.close(); const n = m.hands || (times[engine] < 22 ? 2 : 1);
      if (n > 1) await lm.setOptions({ numHands: n });
      postMessage({ type: 'ready', engine, times, hands: n });
    } else if (m.type === 'hands') { await lm.setOptions({ numHands: m.n }); }
    else if (m.type === 'frame') { const t = performance.now(), r = run(m.img); m.img.close(); postMessage({ type: 'result', landmarks: r.landmarks, ms: performance.now() - t }); }
  } catch (e) { m.img?.close?.(); postMessage({ type: 'error', message: String(e?.message || e) }); }
};
