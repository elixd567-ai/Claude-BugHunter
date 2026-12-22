// Sigue cabeza, hombros y brazos para la armadura, en su propio hilo.
let lm, ts = 0;
onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const { PoseLandmarker } = await import(m.base + 'vision_bundle.mjs');
      lm = await PoseLandmarker.createFromOptions({ wasmLoaderPath: m.base + 'vision_wasm_internal.js', wasmBinaryPath: m.base + 'vision_wasm_internal.wasm' },
        { baseOptions: { modelAssetPath: m.base + 'pose_landmarker_lite.task', delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
      postMessage({ type: 'ready' });
    } else {
      ts = Math.max(ts + 1, performance.now()); const r = lm.detectForVideo(m.img, ts); m.img.close();
      postMessage({ type: 'body', pts: r.landmarks[0] || null, t: m.t });
    }
  } catch (e) { m.img?.close?.(); postMessage({ type: 'error', message: String(e?.message || e) }); }
};
