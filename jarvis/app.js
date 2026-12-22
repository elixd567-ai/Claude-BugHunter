// Jarvis holo mesa: camara + manos (MediaPipe) + voz + paneles.
import * as CO from './colombia.js';
import { Armor } from './armor.js';
const $ = s => document.querySelector(s);
const stage = $('#stage'), cam = $('#cam'), ink = $('#ink').getContext('2d');
const back = $('#back').getContext('2d'), front = $('#front').getContext('2d');
const C = { blue: '#35b6ff', green: '#2dff9a', amber: '#ffb02e', red: '#ff4559' };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = {
  get(k, d) { try { return localStorage.getItem('jarvis.' + k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('jarvis.' + k, v); } catch { /* sin almacenamiento */ } }
};
const S = { awake: false, holo: false, draw: false, camera: false, voice: false, speaking: false, thinking: false, fps: 0, t0: Date.now() };
const ANDROID = /Android/i.test(navigator.userAgent);
let W = 0, H = 0, lite = ANDROID, slow = 0;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const who = () => store.get('who', 'señor');

/* ---------- iconos ---------- */
const ICON = {
  forma: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  reloj: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3 3',
  tiempo: 'M6 3h12M6 21h12M7 3c0 5 10 13 10 18M17 3c0 5-10 13-10 18',
  notas: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
  foto: 'M3 7h4l2-3h6l2 3h4v13H3zM12 9a4 4 0 100 8 4 4 0 000-8',
  sistema: 'M4 19V9M9 19V5M14 19v-7M19 19V8',
  dibujar: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
  ver: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 100 6 3 3 0 000-6',
  colombia: 'M12 22s7-7 7-12a7 7 0 10-14 0c0 5 7 12 7 12M12 7a3 3 0 100 6 3 3 0 000-6',
  traje: 'M12 2l7 4v7c0 4-3 7-7 9-4-2-7-5-7-9V6zM7 10l5 2 5-2M10 17h4',
  limpiar: 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14',
  modo: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 8a4 4 0 100 8 4 4 0 000-8',
  x: 'M6 6l12 12M18 6L6 18'
};
const icon = n => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); p.setAttribute('d', ICON[n]); s.append(p); return s;
};
const TOOLS = [['forma', 'Figura'], ['reloj', 'Reloj'], ['tiempo', 'Timer'], ['notas', 'Notas'], ['foto', 'Foto'], ['sistema', 'Sistema'], ['dibujar', 'Dibujar'], ['ver', '¿Qué ves?'], ['colombia', 'Colombia'], ['traje', 'Traje'], ['limpiar', 'Limpiar'], ['modo', 'Núcleo']];
const RADIAL = TOOLS.filter(([id]) => !['sistema', 'traje', 'limpiar', 'modo'].includes(id));

/* ---------- sonido ---------- */
let ac;
function beep(f = 660, f2 = f, d = .09, v = .05, type = 'sine') {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(); o.stop(t + d);
}

/* ---------- capacidades de claude.ai (null fuera de ahi) ---------- */
const cap = {};
for (const n of ['permissions', 'dictation', 'tts', 'sample', 'downloads']) window.claude?.use?.(n).then(v => { cap[n] = v; }, () => {});
async function save(filename, blob) {
  if (window.claude?.use) {
    if (!cap.downloads) return say('Aquí no puedo guardar archivos.');
    try { await cap.downloads.save({ filename, data: blob }); say('Archivo listo.'); } catch { say('No se guardó el archivo.'); }
    return;
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: filename }); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- accesos ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
const ACCESS = [
  ['camera', 'Cámara', 'Ver tus manos y tomar fotos'], ['speech', 'Micrófono', 'Escuchar tus órdenes'],
  ['sample', 'Claude', 'Responder preguntas y decir qué ve'], ['tts', 'Voz de Jarvis', 'Hablarte en voz alta'], ['downloads', 'Archivos', 'Guardar fotos y figuras STL']
];
async function access(n) { // ok | ask | denied | none | wait
  if (n === 'camera' && S.camera || n === 'speech' && S.voice) return 'ok';
  if (n === 'speech' && cap.dictation) { let d; try { d = await cap.permissions?.state('dictation'); } catch { /* sin dato */ } if (d !== 'unavailable') return d === 'granted' ? 'ok' : d === 'denied' ? 'denied' : 'ask'; }
  if (n === 'speech' && !SR) return 'none';
  if (n === 'camera' && !navigator.mediaDevices?.getUserMedia) return 'none';
  let st; try { st = await cap.permissions?.state(n); } catch { /* sin dato */ }
  if (st === 'unavailable') return n === 'tts' && window.speechSynthesis ? 'ok' : 'none';
  if (st === 'denied') return 'denied';
  if (n === 'camera' || n === 'speech') {
    if (cap.permissions && st !== 'granted') return 'ask';
    let q; try { q = (await navigator.permissions.query({ name: n === 'speech' ? 'microphone' : n })).state; } catch { /* navegador sin esta consulta */ }
    return q === 'denied' ? 'denied' : q === 'granted' ? 'ok' : 'ask';
  }
  if (n === 'tts' && window.speechSynthesis) return 'ok';
  if (!window.claude?.use) return n === 'downloads' ? 'ok' : 'none';
  if (cap[n] === undefined) return 'wait';
  if (!cap[n]) return 'none';
  return st === 'granted' || n === 'downloads' ? 'ok' : 'ask';
}
async function request(names) { // un solo aviso para todo lo que falte
  for (let i = 0; i < 15 && window.claude?.use && cap.permissions === undefined; i++) await wait(100);
  if (!cap.permissions) return;
  const need = []; // si claude.ai ya lo dio, falta solo el navegador
  for (const n of names) { try { if (!['granted', 'denied', 'unavailable', undefined].includes(await cap.permissions.state(n))) need.push(n); } catch { /* no existe aqui */ } }
  if (!need.length) return;
  try { sessionStorage.setItem('jarvis.back', '1'); } catch { /* solo es un aviso */ }
  try { await cap.permissions.request(need); } catch (e) { console.warn('permiso', e); }
}
const wanted = () => ['camera', 'sample', ...(cap.dictation ? [] : ['speech', 'microphone'])];
async function allow(n) {
  if (n === 'speech') return await listen() ? '' : micWhy; // el dictado debe arrancar directo del toque
  await request([n]);
  if (n === 'camera') { try { await openCamera(); if (S.awake) await loadHands(); } catch (e) { return cameraWhy(e); } }
  if (n === 'sample' && cap.sample && await access(n) === 'ask') { try { await cap.sample('Responde solo: listo', { modelTier: 'quick' }); okSample = true; } catch { return 'Claude no quedó permitido.'; } }
  return '';
}
let okSample = false;
const LABEL = { ok: 'Permitido', ask: 'Permitir', denied: 'Bloqueado', none: 'No disponible', wait: 'Revisando' };
function accessList() {
  const ul = el('ul', { className: 'access' }), note = el('p', { className: 'note' }), bs = {};
  for (const [n, name, why] of ACCESS) {
    bs[n] = el('button', { type: 'button', textContent: 'Revisando', onclick: async () => { note.textContent = 'Acepta el aviso del navegador.'; const m = await allow(n); await draw(); if (m) note.textContent = m; } });
    ul.append(el('li', {}, el('span', {}, el('strong', { textContent: name }), why), bs[n]));
  }
  async function draw() {
    const st = {}; for (const [n] of ACCESS) { let v = await access(n); if (n === 'sample' && okSample && v === 'ask') v = 'ok'; st[n] = v; bs[n].textContent = LABEL[v]; bs[n].className = v; bs[n].disabled = v !== 'ask' && v !== 'denied'; }
    note.textContent = st.camera === 'none' || st.speech === 'none' && window.claude?.use ? 'Aquí no se puede usar la cámara o el micrófono (pasa en la app de Claude y en Firefox). Abre este enlace en Chrome.'
      : Object.values(st).includes('denied') ? 'Para desbloquear: toca el icono junto a la dirección de la página, permite Cámara y Micrófono, y recarga. Revisa también el menú de permisos de este artifact.' : '';
  }
  draw(); return { node: el('div', {}, ul, note), draw };
}
const cameraWhy = e => e.name === 'NotFoundError' ? 'No encuentro una cámara. Usa el ratón o el dedo.' : e.name === 'NotReadableError' ? 'Otra app está usando la cámara. Ciérrala y vuelve a entrar.' : 'Sin permiso de cámara. Abre Accesos para ver cómo activarla.';

/* ---------- voz de salida ---------- */
let sayId = 0, muteUntil = 0;
function caption(text, heard, sources) {
  const box = $('#say'); box.replaceChildren();
  if (heard) box.append(el('small', { textContent: heard }));
  box.append(text);
  if (sources?.length) {
    const d = el('div');
    for (const s of sources.slice(0, 3)) if (/^https?:\/\//.test(s.url)) d.append(el('a', { href: s.url, target: '_blank', rel: 'noopener', textContent: (s.title || s.url).slice(0, 40) }));
    box.append(d);
  }
}
function localVoice(text) {
  return new Promise(done => {
    if (!window.speechSynthesis) return done();
    const u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices().filter(v => v.lang.startsWith('es'));
    u.voice = vs.find(v => /jorge|diego|pablo|raul|juan|alvaro|male/i.test(v.name)) || vs[0] || null;
    u.lang = u.voice?.lang || 'es-MX'; u.pitch = .8; u.rate = 1.08; u.onend = u.onerror = done;
    speechSynthesis.speak(u); setTimeout(done, 2500 + text.length * 95);
  });
}
// Frases grabadas con la voz de Jarvis; lo demas lo dice la voz elegida.
const CLIPS = { 'bienvenido a casa senor todos los sistemas en linea': 'v01',
  'la holo mesa esta abierta senor': 'v02',
  'de vuelta al nucleo': 'v03',
  'mesa limpia': 'v04',
  'aqui tienes tu figura': 'v05',
  'abierto': 'v06',
  'cerrado': 'v07',
  'anotado': 'v08',
  'temporizador en marcha': 'v09',
  'empiezo la simulacion de impresion': 'v10',
  'simulacion completa senor': 'v11',
  'se acabo el tiempo senor': 'v12',
  'sonrie': 'v13',
  'pellizca y dibuja en el aire': 'v14',
  'dime senor': 'v15',
  'dibujo borrado': 'v16',
  'descansando hasta luego senor': 'v17',
  'un momento senor': 'v18',
  'consultando los datos de barranquilla': 'v19',
  'no pude responder intentalo otra vez': 'v20',
  'se apago la camara la vuelvo a encender': 'v21',
  'camara en linea': 'v22',
  'archivo listo': 'v23',
  'bienvenido a casa senor': 'v24',
  'armando el traje senor': 'v25', 'mascara abierta': 'v26', 'mascara cerrada': 'v27', 'traje guardado': 'v28', 'propulsores listos': 'v29', 'rayo del pecho a toda potencia': 'v30' };
const clips = new Map(); let clipNow;
function loadClips() { for (const f of Object.values(CLIPS)) if (!clips.has(f)) { clips.set(f, null); fetch(new URL('voz/' + f + '.mp3', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => ac.decodeAudioData(b)).then(a => clips.set(f, a)).catch(e => console.warn('voz', f, e)); } }
function playClip(text) {
  const a = clips.get(CLIPS[plain(text)]); if (!a || !ac) return null;
  return new Promise(done => { clipNow = ac.createBufferSource(); clipNow.buffer = a; clipNow.connect(ac.destination); clipNow.onended = done; clipNow.start(); setTimeout(done, a.duration * 1000 + 600); });
}
const VOICES = ['rounded', 'buttery', 'glassy', 'airy', 'equipo'], voice = () => store.get('voz', 'rounded');
function nextVoice() { store.set('voz', VOICES[(VOICES.indexOf(voice()) + 1) % VOICES.length]); say('Así sueno ahora, ' + who() + '. ¿Te gusta esta voz?'); return 'Voz cambiada'; }
async function say(text, { heard, sources } = {}) {
  const id = ++sayId;
  caption(text, heard, sources); hush(false); S.speaking = true;
  try {
    const clip = playClip(text);
    if (clip) await clip;
    else if (cap.tts && voice() !== 'equipo') await cap.tts.speak(text.slice(0, 1900), { voice: voice() }).catch(e => { if (id === sayId && e?.code !== 'viewer_stopped') return localVoice(text); });
    else await localVoice(text);
  } catch { /* el texto queda en pantalla */ }
  if (id === sayId) { S.speaking = false; muteUntil = performance.now() + (cap.dictation ? 1100 : 500); }
}
function hush(end = true) { if (end) { sayId++; S.speaking = false; } try { clipNow?.stop(); clipNow = null; } catch { /* ya termino */ } try { cap.tts?.stop()?.catch?.(() => {}); window.speechSynthesis?.cancel(); } catch { /* nada que callar */ } }

/* ---------- voz de entrada ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec, wantMic = false, micWhy = '', wired = false, phrase = '', phraseT = 0;
function micUI(on = S.voice) { S.voice = on; $('#mic').setAttribute('aria-pressed', on); $('#mic').textContent = on ? 'Te escucho' : 'Micrófono'; }
const MIC = {
  site: 'Chrome tiene bloqueado el micrófono para claude.ai. Toca el icono a la izquierda de la dirección, Permisos, Micrófono, Permitir. Luego recarga.',
  android: 'El micrófono está bloqueado. Ajustes de la tablet, Aplicaciones, Chrome, Permisos, Micrófono, Permitir. Si ya está permitido: icono junto a la dirección, Restablecer permisos, y recarga.',
  system: 'Android no le da el micrófono a Chrome. Ve a Ajustes, Aplicaciones, Chrome, Permisos, Micrófono, Permitir. Luego recarga.',
  page: 'Esta página tiene el micrófono apagado en claude.ai. Toca los tres puntos junto a "Jarvis holo mesa", busca los permisos y actívalo. Luego recarga.',
  missing: 'No encuentro un micrófono.', inuse: 'Otra app está usando el micrófono. Ciérrala e intenta otra vez.',
  gesture: 'Toca el botón Micrófono con el dedo o el ratón para encenderlo.', closed: 'Cerraste el aviso. Toca Micrófono y elige permitir.',
  busy: 'El servicio de voz está ocupado. Espera un momento y toca Micrófono.', none: 'Este navegador no ofrece reconocimiento de voz. Puedes escribirme.'
};
function heardText(text, final) { // comun a los dos motores
  text = text.trim(); if (!text) return;
  if (S.speaking || performance.now() < muteUntil) { phrase = ''; if (/callate|silencio|para ya/.test(plain(text))) { hush(); caption('En silencio.'); } return; }
  if (!final) { if (!S.thinking) caption('', text); return; }
  command(text, false);
}
function flush() { const t = phrase; phrase = ''; heardText(t, true); }
function wireDictation(d) {
  if (wired) return; wired = true;
  // Una orden puede llegar en varios trozos: se junta hasta que hay silencio.
  d.onPartial(({ text }) => { if (!text) return; clearTimeout(phraseT); heardText(phrase + ' ' + text, false); phraseT = setTimeout(flush, 2500); });
  d.onFinal(({ text }) => { clearTimeout(phraseT); if (S.speaking || performance.now() < muteUntil) return heardText(text, true); phrase += text; phraseT = setTimeout(flush, 700); });
  d.onState(({ state, reason }) => {
    micUI(state === 'listening');
    if (state === 'idle' && S.awake && ['hidden', 'time_limit', 'upstream_error'].includes(reason)) caption('Dejé de escuchar. Toca Micrófono para seguir.');
  });
}
const micSite = async () => { try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return 'sin dato'; } };
async function micCause(e) { // junta el mensaje de Chrome con el permiso del sitio
  if (e.name === 'NotFoundError') return MIC.missing; if (e.name === 'NotReadableError') return MIC.inuse;
  if (/system/i.test(e.message)) return MIC.system; if (/dismiss/i.test(e.message)) return MIC.closed;
  const fp = document.featurePolicy || document.permissionsPolicy;
  if (fp?.allowsFeature && !fp.allowsFeature('microphone')) return MIC.page;
  if (ANDROID) return MIC.android;
  return await micSite() === 'denied' ? MIC.site : MIC.system; // el sitio no lo niega: lo niega Android
}
function listen() { // llamar directo desde un toque, sin await antes
  const d = cap.dictation;
  if (S.voice) return Promise.resolve(true);
  if (!d) return listenBrowser();
  wireDictation(d);
  return d.start({ language: 'es' }).then(() => { micUI(true); return true; }, e => {
    console.warn('dictado', e?.code, e?.message);
    if (e?.code === 'unavailable') { cap.dictation = null; return listenBrowser(); }
    if (['upstream_error', 'not_granted'].includes(e?.code)) return listenBrowser(); // segundo camino, y de paso el motivo exacto
    micWhy = { no_gesture: MIC.gesture, dismissed: MIC.closed, stopped: MIC.closed }[e?.code] || MIC.busy;
    return false;
  });
}
async function listenBrowser() {
  await request(['speech', 'microphone']);
  try { // abre el aviso de Chrome y da un motivo claro si falla
    const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop());
  } catch (e) { console.warn('microfono', e.name, e.message); micWhy = await micCause(e); return false; }
  if (!SR) { micWhy = MIC.none; return false; }
  return new Promise(done => {
    let fails = 0, last = '', lastT = 0; wantMic = true; micWhy = MIC.busy;
    const fail = why => { wantMic = false; micWhy = why; micUI(false); done(false); };
    rec = new SR(); rec.lang = 'es-MX'; rec.continuous = !ANDROID; rec.interimResults = true;
    const timer = setTimeout(() => { if (!S.voice) { fail(MIC.busy); rec.abort(); } }, 7000);
    rec.onstart = () => { clearTimeout(timer); micUI(true); done(true); };
    rec.onerror = e => {
      if (e.error === 'not-allowed') fail(MIC.site); else if (e.error === 'audio-capture') fail(MIC.missing);
      else if (e.error !== 'no-speech' && e.error !== 'aborted' && ++fails > 3) fail('El reconocimiento de voz falló (' + e.error + '). Puedes escribirme.');
    };
    rec.onend = () => { if (wantMic) setTimeout(() => { try { if (wantMic) rec.start(); } catch { /* ya activo */ } }, 250); else { clearTimeout(timer); micUI(false); done(false); } };
    rec.onresult = e => {
      const q = e.results[e.results.length - 1], text = q[0].transcript.trim(); fails = 0;
      if (q.isFinal) { if (text === last && performance.now() - lastT < 1500) return; last = text; lastT = performance.now(); } // Android repite resultados
      heardText(text, q.isFinal);
    };
    try { rec.start(); } catch { fail(MIC.busy); }
  });
}
async function micTest(out) { // para leer o mandar en captura
  const fp = document.featurePolicy || document.permissionsPolicy, ask = async n => { try { return await cap.permissions?.state(n) ?? 'sin dato'; } catch { return 'sin dato'; } };
  const es = v => ({ granted: 'permitido', denied: 'BLOQUEADO', prompt: 'falta preguntar', unavailable: 'no disponible' })[v] || v;
  const lines = [`Página: ${fp?.allowsFeature ? fp.allowsFeature('microphone') ? 'permitido' : 'BLOQUEADO' : 'sin dato'} (dictado ${es(await ask('dictation'))}, micrófono ${es(await ask('microphone'))}, voz ${es(await ask('speech'))})`, 'Chrome para claude.ai: ' + es(await micSite())];
  out.textContent = lines.join('\n') + '\nHabla ahora…';
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true }), x = new AudioContext(), an = x.createAnalyser(), d = new Float32Array(an.fftSize); let top = 0;
    x.createMediaStreamSource(st).connect(an);
    for (let i = 0; i < 30; i++) { await wait(100); an.getFloatTimeDomainData(d); for (const v of d) top = Math.max(top, Math.abs(v)); }
    st.getTracks().forEach(t => t.stop()); x.close();
    lines.push('Micrófono: abre', top > .01 ? 'Sonido: te oigo. Toca Micrófono arriba.' : 'Sonido: silencio total. Revisa "Acceso al micrófono" en los ajustes rápidos de la tablet.');
    if (top > .01) micBlocked = false;
  } catch (e) { lines.push('Micrófono: no abre (' + e.name + ': ' + e.message + ')', await micCause(e)); }
  out.textContent = lines.join('\n');
}
function deaf() { wantMic = false; cap.dictation?.stop().catch(() => {}); rec?.abort(); micUI(false); }

/* ---------- acciones (las usan voz, menu y el cerebro) ---------- */
const NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30, media: 30 };
const SHAPES = { cubo: 'cubo', caja: 'cubo', piramide: 'piramide', esfera: 'esfera', bola: 'esfera', planeta: 'esfera', dona: 'dona', anillo: 'dona', engrane: 'engrane', engranaje: 'engrane', diamante: 'diamante', gema: 'diamante' };
const act = {
  abrir(id) { if (id === 'dibujar') return act.dibujar(true); if (id === 'ver') return look(); if (!BUILD[id]) return 'Ese panel no existe'; openPanel(id); return 'Abierto'; },
  cerrar(id) { if (id === 'dibujar') return act.dibujar(false); panels.get(id)?.close(); return 'Cerrado'; },
  limpiar() { for (const p of [...panels.values()]) p.close(); ink.clearRect(0, 0, W, H); act.dibujar(false); return 'Mesa limpia'; },
  modo(holo) {
    S.holo = holo; stage.classList.toggle('holo', holo);
    $('#mode').textContent = holo ? 'Núcleo' : 'Holo mesa';
    const b = $('#dock [data-id=modo]'); if (b) b.lastChild.textContent = holo ? 'Núcleo' : 'Holo mesa';
    beep(300, 900, .3); return 'Listo';
  },
  dibujar(on = !S.draw) { S.draw = on; $('#dock [data-id=dibujar]').setAttribute('aria-pressed', on); return on ? 'Dibujo activado' : 'Dibujo apagado'; },
  figura(n) { const p = openPanel('forma'); p.api.set(SHAPES[plain(n || '')] || 'cubo'); return 'Figura lista'; },
  imprimir() { openPanel('forma').api.print(); return 'Simulación de impresión en marcha'; },
  timer(sec) { openPanel('tiempo').api.go(Math.max(1, Math.min(86400, Math.round(+sec) || 60))); return 'Timer en marcha'; },
  nota(t) { openPanel('notas').api.add(t); return 'Anotado'; },
  traje(v) { suitUp(!/^(no|quitar|off|guardar)/.test(plain(String(v ?? '')))); return 'Listo'; },
  mascara(v) { suit.closeAt = 0; suit.maskTo = v ? 1 : 0; servo(v); return 'Listo'; },
  dormir() { suitUp(false); S.awake = false; deaf(); act.limpiar(); act.modo(false); $('#intro').hidden = false; $('#intro').style.display = 'grid'; $('#checks').hidden = true; $('#boot').classList.remove('gone'); return 'Dormido'; }
};
const longDay = d => new Date(d + 'T12:00Z').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const PANEL_WORDS = [['accesos', /accesos?\b|permisos?\b/], ['forma', /figura|forma|3d|holograma|modelo/], ['colombia', /colombia|barranquilla/], ['reloj', /reloj/], ['tiempo', /timer|temporizador|cronometro/], ['notas', /notas?\b|bloc/], ['foto', /foto|selfie/], ['sistema', /sistema|diagnostico/], ['dibujar', /dibuj|pizarra/]];

function command(raw, typed) {
  const t = plain(raw); if (!t) return;
  const named = /\b(jarvis|yarvis|harvis|jarbis|yarbis)\b/.test(t);
  const c = t.replace(/\b(jarvis|yarvis|harvis|jarbis|yarbis)\b/g, '').trim();
  const ok = (fn, text) => { fn(); beep(700, 1100); say(text, { heard: raw }); return true; };
  if (!S.awake) { if (/despierta|despertar|wake up/.test(c)) wake(); return; }
  if (/^(duermete|descansa|a dormir|apagate)/.test(c)) { say('Descansando. Hasta luego, ' + who() + '.'); return act.dormir(); }
  if (/callate|silencio/.test(c)) { hush(); return caption('En silencio.', raw); }
  if (/que ves|que estoy (mostrando|sosteniendo|agarrando)|mira esto|que tengo en la mano/.test(c)) return look(raw);
  let m;
  const words = c.split(' ').length;
  // Las ordenes locales son frases cortas; lo largo va al cerebro.
  if (words <= 9) {
    const mine = store.get('frase', '');
    if ((m = c.match(/^(?:cambia )?(?:mi|la) frase(?: del traje)? (?:es|sera|a|por) (.{4,60})$/))) { store.set('frase', m[1]); return ok(() => {}, 'Listo. Di "' + m[1] + '" y te pongo el traje.'); }
    if (/\b(quita|quitame|quitar|guarda|guardar|apaga|desactiva|saca|sacame)\b.*\b(traje|armadura)\b|\bsuit off\b/.test(c)) return ok(() => suitUp(false), 'Traje guardado.');
    if (mine && c.includes(mine) || /\b(ponme|poner|pon|activa|arma|armame|quiero|dame|trae)\b.*\b(traje|armadura)\b|^(el |mi )?(traje|armadura)$|\bsuit up\b/.test(c)) { if (!S.camera) return say('Para ponerte el traje necesito la cámara.', { heard: raw }); return ok(() => suitUp(true), 'Armando el traje, ' + who() + '.'); }
    // el dictado en espanol escucha "open the mask" de varias formas
    const opens = /\b(open|oppen|opened|oupen|hopen)\b.*\bma\w*/.test(c) || /\b(abre|abrir|abreme|sube|levanta|quita)\b.*\b(mascara|casco|mask)\b/.test(c), shuts = /\b(close|clos|clous|cloud|clothes|klaus)\b.*\bma\w*/.test(c) || /\b(cierra|cerrar|cierrame|baja|pon|ponme)\b.*\b(mascara|casco|mask)\b/.test(c), pew = /\b(dispara|disparar|fuego|fire|shoot|rayos?|unibeam)\b/.test(c);
    if (opens || shuts || pew) {
      if (!suit.on) return say('Primero di: ponme el traje.', { heard: raw });
      if (!pew) return ok(() => act.mascara(opens), opens ? 'Máscara abierta.' : 'Máscara cerrada.');
      if (/pecho|chest|unibeam/.test(c)) return ok(() => { suit.chest(performance.now()); zap(true); }, 'Rayo del pecho a toda potencia.');
      if (!hands.length) return say('Muéstrame una mano para disparar.', { heard: raw });
      for (const h of hands) suit.fire(h, performance.now()); zap(); return caption('', raw);
    }
    if (/holo ?(mesa|desk|des)|modo holo/.test(c)) return ok(() => act.modo(true), 'La holo mesa está abierta, ' + who() + '.');
    if (/\bnucleo\b|pantalla principal|modo normal/.test(c)) return ok(() => act.modo(false), 'De vuelta al núcleo.');
    if (/(cierra|quita|borra|limpia)\w* ?(todo|la mesa|los paneles)|^limpia$/.test(c)) return ok(act.limpiar, 'Mesa limpia.');
    if (/(borra|limpia|quita).*dibujo/.test(c)) return ok(() => { ink.clearRect(0, 0, W, H); act.dibujar(false); }, 'Dibujo borrado.');
    if (/^(cancela|deten|para)\b.*(impresion|imprimir)/.test(c)) return ok(() => panels.get('forma')?.api.stop(), 'Impresión cancelada.');
    if (/imprim/.test(c)) return ok(act.imprimir, 'Empiezo la simulación de impresión.');
    if ((m = c.match(/(\d+|un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|media) ?(segundo|minuto|hora)s?/)) && /timer|temporizador|avisa|cuenta|alarma|pon/.test(c)) {
      const n = +m[1] || NUM[m[1]];
      const sec = m[1] === 'media' ? 1800 : n * { segundo: 1, minuto: 60, hora: 3600 }[m[2]];
      return ok(() => act.timer(sec), 'Temporizador en marcha.');
    }
    if (/^(usa |con |modo )?(una|1) mano$/.test(c)) return ok(() => setHands(1), 'Una mano, más rápido.');
    if (/^(usa |con |modo )?(las )?(dos|2) manos$/.test(c)) return ok(() => setHands(2), 'Dos manos.');
    if (/(cambia|otra|prueba).*\bvoz\b/.test(c)) return nextVoice();
    if (/festivo|puente/.test(c) && /proximo|cuando|siguiente|hoy/.test(c)) { const h = CO.nextHoliday(); return ok(() => {}, h.days ? `El próximo festivo es ${h.name}, el ${longDay(h.date)}. ${h.days === 1 ? 'Falta 1 día' : 'Faltan ' + h.days + ' días'}.` : `Hoy es festivo: ${h.name}.`); }
    if (/carnaval/.test(c) && /cuando|falta/.test(c)) { const k = CO.carnival(); return ok(() => {}, `El Carnaval de Barranquilla va del ${longDay(k.from)} al ${longDay(k.to)}.`); }
    if (/sol/.test(c) && /sale|pone|amanece|atardece|oculta/.test(c)) { const q = CO.sun(); return ok(() => {}, `En Barranquilla el sol sale a las ${q.rise} y se pone a las ${q.set}.`); }
    if (/^(actualiza|dame|dime)?.*(datos|resumen) de (barranquilla|colombia)/.test(c)) return ok(() => openPanel('colombia').api.update(), 'Consultando los datos de Barranquilla.');
    if (/que hora es|dime la hora/.test(c)) return ok(() => {}, 'Son las ' + new Date().toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' }) + '.');
    if (/toma.*foto|sacame.*foto|^foto$|selfie/.test(c)) return ok(() => openPanel('foto').api.shoot(), 'Sonríe.');
    const close = /^(cierra|quita|deja de)/.test(c), open = /^(abre|abreme|muestra|muestrame|pon|ponme|activa|quiero|saca|vamos a|haz|hazme|crea|dibuja|dibujar)\b/.test(c);
    const shape = Object.keys(SHAPES).find(s => new RegExp('\\b' + s + '\\b').test(c));
    if (shape && (open || words <= 2)) return ok(() => act.figura(shape), 'Aquí tienes tu figura.');
    const p = PANEL_WORDS.find(([, r]) => r.test(c));
    if (p && (open || close || words <= 2)) return ok(() => act[close ? 'cerrar' : 'abrir'](p[0]), close ? 'Cerrado.' : p[0] === 'dibujar' ? 'Pellizca y dibuja en el aire.' : 'Abierto.');
  }
  if (/^(anota|apunta|toma nota)\b/.test(c)) {
    const n = raw.replace(/^\W*(jarvis\W+)?(anota|apunta|toma nota)( de)?( que)?\W*/i, '');
    return ok(() => n && act.nota(n), n ? 'Anotado.' : 'Dime qué anoto.');
  }
  if (typed || named) { if (!c) return say('Dime, ' + who() + '.', { heard: raw }); ask(raw); }
  else caption('Di "Jarvis" antes de una pregunta.', raw);
}

/* ---------- cerebro ---------- */
const chat = [];
const persona = () => `Eres Jarvis, un asistente con humor seco y elegante. Hablas español. Llamas a la persona "${who()}". Tu respuesta se lee en voz alta: una o dos frases, sin markdown ni emojis. La persona está en Barranquilla, Colombia: usa hora de Colombia, pesos colombianos y grados Celsius, y si pregunta por clima, noticias, tránsito o deportes sin decir lugar, es de ahí. Hora local: ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}. Próximo festivo: ${CO.nextHoliday().name}, ${CO.nextHoliday().date}. No controlas aparatos reales ni impresoras: solo esta pantalla. Si no sabes algo, dilo.`;
const uiTool = {
  name: 'pantalla', description: 'Cambia la holo mesa. Úsala solo si piden algo de la pantalla.',
  inputSchema: { type: 'object', properties: { accion: { type: 'string', enum: ['abrir', 'cerrar', 'limpiar', 'holo', 'nucleo', 'figura', 'imprimir', 'timer', 'nota', 'traje', 'mascara'] }, valor: { type: 'string', description: 'abrir/cerrar: forma, reloj, tiempo, notas, foto, sistema, colombia o dibujar. figura: cubo, piramide, esfera, dona, engrane o diamante. timer: segundos. nota: el texto. traje: poner o quitar. mascara: abrir o cerrar.' } }, required: ['accion'] },
  execute({ accion, valor }) { if (accion === 'holo' || accion === 'nucleo') return act.modo(accion === 'holo'); if (accion === 'mascara') return act.mascara(plain(valor || '') === 'abrir'); if (accion === 'traje' && !S.camera) return 'Falta la cámara'; return Object.hasOwn(act, accion) ? act[accion](valor) : 'Acción desconocida'; }
};
function brainError(e, heard) {
  say(e?.code === 'rate_limited' ? 'Voy muy rápido. Dame un minuto.' : e?.code === 'not_granted' ? 'No tengo permiso para pensar. Las órdenes de pantalla siguen funcionando.' : 'No pude responder. Inténtalo otra vez.', { heard });
}
async function ask(raw) {
  if (!cap.sample) return say('Mi cerebro solo funciona dentro de claude.ai. Las órdenes de pantalla sí sirven.', { heard: raw });
  if (S.thinking) return;
  S.thinking = true; caption('Pensando…', raw); beep(500, 700);
  try {
    const live = /clima|lluvia|llueve|llover|temperatura|tiempo hace|noticia|precio|cuesta|dolar|trm|tasa|resultado|marcador|partido|junior|seleccion|quien gano|hoy|manana|ahora|actual|ultim|busca|pico y placa|trafico|transmetro|gasolina|alcald|gobern|president|evento|colombia|barranquilla|atlantico/.test(plain(raw)) && (await cap.sample.limits().catch(() => ({}))).webSearch;
    const msgs = [...chat.slice(-8), { role: 'user', content: raw }];
    msgs[0] = { role: 'user', content: persona() + '\n\n' + msgs[0].content };
    const r = await cap.sample(msgs, { cache: false, ...(live ? { webSearch: true } : { tools: [uiTool] }) });
    const text = r.text.trim() || 'Hecho.';
    chat.push({ role: 'user', content: raw }, { role: 'assistant', content: text });
    say(text, { heard: raw, sources: r.sources });
  } catch (e) { brainError(e, raw); } finally { S.thinking = false; }
}
function frame(w = 768) {
  const c = el('canvas'); c.width = w; c.height = Math.round(w * cam.videoHeight / cam.videoWidth);
  const x = c.getContext('2d'); x.translate(w, 0); x.scale(-1, 1); x.drawImage(view(), 0, 0, w, c.height); return c;
}
const toBlob = (c, type = 'image/jpeg') => new Promise(r => c.toBlob(r, type, .9));
async function look(raw = '¿Qué ves?') {
  if (!S.camera) return say('No tengo cámara ahora mismo.', { heard: raw });
  if (!cap.sample) return say('Para entender lo que veo tengo que estar dentro de claude.ai.', { heard: raw });
  if (S.thinking) return;
  S.thinking = true; caption('Mirando…', raw); beep(400, 1200, .25);
  try {
    if (!(await cap.sample.limits()).images) return say('Aquí no puedo analizar imágenes.', { heard: raw });
    const r = await cap.sample([{ role: 'user', content: persona() + '\n\nEsta es una captura de la cámara, en espejo. Responde: ' + raw }], { images: [await toBlob(frame())], cache: false });
    say(r.text.trim(), { heard: raw });
  } catch (e) { brainError(e, raw); } finally { S.thinking = false; }
}

/* ---------- paneles ---------- */
const panels = new Map(); let z = 10;
const NAMES = Object.fromEntries(TOOLS); NAMES.forma = 'Figura 3D'; NAMES.tiempo = 'Temporizador'; NAMES.accesos = 'Accesos'; NAMES.colombia = 'Colombia y Barranquilla';
const SLOT = { accesos: [.5, .4], forma: [.78, .4], reloj: [.18, .24], tiempo: [.18, .55], notas: [.46, .55], foto: [.46, .36], sistema: [.46, .2], colombia: [.5, .4] };
const btn = (text, on, cls = '') => el('button', { textContent: text, onclick: on, className: cls });
const row = (...b) => el('div', { className: 'row' }, ...b);

function openPanel(id) {
  let p = panels.get(id); if (p) { focus(p); return p; }
  const narrow = W < 640, [sx, sy] = SLOT[id], body = el('div', { className: 'body' });
  p = { id, holds: new Map(), s: narrow ? .92 : 1, x: narrow ? W / 2 : W * sx, y: H * (narrow ? .36 : sy) };
  const inner = el('div', {}, el('header', {}, NAMES[id], el('button', { ariaLabel: 'Cerrar ' + NAMES[id], onclick: () => p.close() }, icon('x'))), body);
  p.el = el('div', { className: 'panel' + (id === 'forma' || id === 'foto' || id === 'accesos' || id === 'colombia' ? ' big' : '') }, inner);
  p.el._panel = p;
  p.close = () => { p.api.end?.(); p.el.remove(); panels.delete(id); beep(500, 200); };
  $('#panels').append(p.el); panels.set(id, p);
  p.api = BUILD[id](body, p) || {};
  p.api.tick?.(0);
  const roof = 64, floor = H - $('#bottom').offsetHeight + $('#say').offsetHeight, h = p.el.offsetHeight; // cabe entre cabecera y dock
  p.s = Math.max(.6, Math.min(p.s, (floor - roof) / h));
  p.y = Math.max(roof + h * p.s / 2, Math.min(floor - h * p.s / 2, p.y));
  focus(p); place(p); beep(400, 1000, .14); return p;
}
function focus(p) { for (const q of panels.values()) q.el.classList.toggle('top', q === p); p.el.style.zIndex = ++z % 1000 + 1; if (z > 900) z = 10; }
function place(p) {
  const w = p.el.offsetWidth, h = p.el.offsetHeight, ry = calm ? 0 : (p.x / W - .5) * -22, rx = calm ? 0 : (p.y / H - .5) * 8;
  p.el.style.transform = `translate(${p.x - w / 2}px,${p.y - h / 2}px) perspective(900px) rotateY(${ry}deg) rotateX(${rx}deg) scale(${p.s})`;
}
function rebase(p) { p.base = { x: p.x, y: p.y, s: p.s, ...grip(p) }; p.el.classList.toggle('held', p.holds.size > 0); }
function grip(p) {
  const h = [...p.holds.values()]; if (!h.length) return {};
  const mx = h.reduce((a, b) => a + b.x, 0) / h.length, my = h.reduce((a, b) => a + b.y, 0) / h.length;
  return { mx, my, d: h.length > 1 ? Math.hypot(h[0].x - h[1].x, h[0].y - h[1].y) : 0 };
}
function movePanel(p) {
  const g = grip(p), b = p.base;
  p.x = b.x + g.mx - b.mx; p.y = b.y + g.my - b.my;
  if (b.d && g.d) p.s = Math.min(2.4, Math.max(.45, b.s * g.d / b.d));
  place(p);
}
function keep(p) { // que no tape la cabecera ni el dock
  const roof = 64, floor = H - $('#bottom').offsetHeight + $('#say').offsetHeight, h = p.el.offsetHeight * p.s;
  if (h < floor - roof + 1) p.y = Math.max(roof + h / 2, Math.min(floor - h / 2, p.y));
  place(p);
}
function dropPanel(p) {
  if (p.holds.size) return;
  if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) return p.close(); // lanzado fuera
  keep(p);
  beep(520, 380);
}

/* ---------- figuras 3D ---------- */
function mesh(kind) {
  const v = [], f = [], { sin, cos, PI } = Math;
  const grid = (n, m, fn) => { // superficie cerrada en u
    for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) v.push(fn(i / n * 2 * PI, j / m));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; f.push([a, b, b + n, a + n]); }
  };
  if (kind === 'cubo') { for (const y of [-1, 1]) for (const [x, zz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push([x * .8, y * .8, zz * .8]); f.push([0, 1, 2, 3], [7, 6, 5, 4]); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; f.push([i, i + 4, k + 4, k]); } }
  if (kind === 'piramide') { v.push([-1, -.8, -1], [1, -.8, -1], [1, -.8, 1], [-1, -.8, 1], [0, 1, 0]); f.push([0, 1, 2, 3], [1, 0, 4], [2, 1, 4], [3, 2, 4], [0, 3, 4]); }
  if (kind === 'esfera') grid(20, 12, (u, t) => [cos(u) * sin(t * PI) * 1.05, -cos(t * PI) * 1.05, sin(u) * sin(t * PI) * 1.05]);
  if (kind === 'dona') grid(26, 12, (u, t) => { const r = .8 + .36 * cos(t * 2 * PI); return [r * cos(u), .36 * sin(t * 2 * PI), r * sin(u)]; });
  if (kind === 'diamante') { const n = 8; v.push([0, -1.15, 0]); for (let i = 0; i < n; i++) v.push([cos(i / n * 2 * PI) * 1.05, .3, sin(i / n * 2 * PI) * 1.05]); for (let i = 0; i < n; i++) v.push([cos((i + .5) / n * 2 * PI) * .6, .75, sin((i + .5) / n * 2 * PI) * .6]); f.push([...Array(n).keys()].map(i => 9 + n - 1 - i)); for (let i = 0; i < n; i++) { const k = (i + 1) % n; f.push([0, 1 + i, 1 + k], [1 + i, 9 + i, 1 + k], [9 + i, 9 + k, 1 + k]); } }
  if (kind === 'engrane') { const n = 40; for (const y of [-.28, .28]) for (const inn of [0, 1]) for (let i = 0; i < n; i++) { const r = inn ? .42 : i % 4 < 2 ? 1.15 : .88, a = i / n * 2 * PI; v.push([r * cos(a), y, r * sin(a)]); } for (let i = 0; i < n; i++) { const k = (i + 1) % n; f.push([i, k, n + k, n + i], [2 * n + i, 3 * n + i, 3 * n + k, 2 * n + k], [i, 2 * n + i, 2 * n + k, k], [n + i, n + k, 3 * n + k, 3 * n + i]); } }
  return { v: v.map(p => p.map(n => Math.round(n * 1e6) / 1e6)), f };
}
const cross = (a, b, c) => { const u = a.map((_, i) => b[i] - a[i]), w = a.map((_, i) => c[i] - a[i]); const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map(q => q / l); };
function normal(pts) { const n = cross(pts[0], pts[1], pts[2]); return n.some(Boolean) || pts.length < 4 ? n : cross(pts[0], pts[2], pts[3]); }
function stl({ v, f }) { // binario, en mm, Z arriba, apoyado en la base
  const low = Math.min(...v.map(p => p[1])), P = v.map(([x, y, q]) => [x * 20, -q * 20, (y - low) * 20]), tris = [];
  for (const q of f) for (let i = 1; i < q.length - 1; i++) { const t = [P[q[0]], P[q[i]], P[q[i + 1]]]; if (cross(...t).some(Boolean)) tris.push(t); }
  let vol = 0; for (const [a, b, c] of tris) vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  if (vol < 0) for (const t of tris) t.reverse();
  const d = new DataView(new ArrayBuffer(84 + tris.length * 50)); d.setUint32(80, tris.length, true); let o = 84;
  for (const t of tris) { for (const q of [cross(...t), ...t]) for (const n of q) { d.setFloat32(o, n, true); o += 4; } o += 2; }
  return new Blob([d], { type: 'model/stl' });
}

const local = (c, p) => { const r = c.getBoundingClientRect(); return [(p.x - r.left) / r.width * c.width, (p.y - r.top) / r.height * c.height]; };
const BUILD = {
  forma(b) {
    const c = el('canvas', { width: 720, height: 500 }), x = c.getContext('2d'), st = { kind: 'cubo', m: mesh('cubo'), rx: .5, ry: .6, vy: calm ? 0 : .008, vx: 0, zoom: 1, print: -1, held: 0 };
    const picks = ['cubo', 'esfera', 'piramide', 'dona', 'engrane', 'diamante'].map(k => { const q = btn(k === 'piramide' ? 'pirámide' : k, () => api.set(k)); q.dataset.k = k; return q; });
    const status = el('div', { className: 'g' }, el('span', { textContent: 'Pellizca la figura para girarla' }));
    const go = btn('Imprimir', () => st.print >= 0 && st.print < 1 ? api.stop() : api.print(), 'go'), dl = btn('Bajar STL', () => save('jarvis-' + st.kind + '.stl', stl(st.m)));
    const hs = new Map();
    c._grab = {
      down(p) { hs.set(p.id, [p.x, p.y]); st.gap = 0; }, up(p) { hs.delete(p.id); st.gap = 0; },
      move(p) {
        const o = hs.get(p.id); if (!o) return;
        if (hs.size === 1) { st.vy = (p.x - o[0]) * .011; st.vx = (p.y - o[1]) * .011; st.ry += st.vy; st.rx += st.vx; }
        hs.set(p.id, [p.x, p.y]);
        if (hs.size > 1) { const [a, q] = [...hs.values()], d = Math.hypot(a[0] - q[0], a[1] - q[1]); if (st.gap) st.zoom = Math.min(2, Math.max(.4, st.zoom * d / st.gap)); st.gap = d; }
      }
    };
    const grid = row(...picks); grid.id = 'picks'; b.append(c, status, grid, row(go, dl));
    const api = {
      set(k) { st.kind = k; st.m = mesh(k); api.stop(); for (const q of picks) q.setAttribute('aria-pressed', q.dataset.k === k); },
      print() { st.print = 0; go.textContent = 'Cancelar'; go.className = 'no'; beep(200, 800, .4); },
      stop() { st.print = -1; go.textContent = 'Imprimir'; go.className = 'go'; status.firstChild.textContent = 'Pellizca la figura para girarla'; },
      tick(dt) {
        if (!hs.size) { st.ry += st.vy; st.rx += st.vx; st.vx *= .94; st.vy += ((calm ? 0 : .008) - st.vy) * .04; }
        if (st.print >= 0 && st.print < 1) {
          st.print = Math.min(1, st.print + dt / 9000); status.firstChild.textContent = 'Simulación de impresión: ' + Math.round(st.print * 100) + ' %';
          if (st.print === 1) { go.textContent = 'Imprimir'; go.className = 'go'; status.firstChild.textContent = 'Simulación completa. Baja el STL para tu impresora.'; say('Simulación completa, ' + who() + '.'); }
        }
        const col = hs.size ? [45, 255, 154] : [53, 182, 255], sy = Math.sin(st.ry), cy = Math.cos(st.ry), sx = Math.sin(st.rx), cx = Math.cos(st.rx);
        const P = st.m.v.map(([a, q, d]) => { const X = a * cy + d * sy, Z = d * cy - a * sy; return [X, q * cx - Z * sx, q * sx + Z * cx]; });
        const px = p => { const k = 150 * st.zoom * 4 / (4 - p[2]); return [360 + p[0] * k, 235 - p[1] * k]; };
        const fs = st.m.f.map(q => { const pts = q.map(i => P[i]); return { q, pts, d: pts.reduce((s, p) => s + p[2], 0) / pts.length, y: q.reduce((s, i) => s + st.m.v[i][1], 0) / q.length }; }).sort((a, q) => a.d - q.d);
        x.clearRect(0, 0, 720, 500); x.lineWidth = 2; x.lineJoin = 'round';
        x.strokeStyle = 'rgba(53,182,255,.35)'; for (let i = 1; i < 4; i++) { x.beginPath(); x.ellipse(360, 435, i * 95, i * 18, 0, 0, 7); x.stroke(); }
        for (const { q, pts, y } of fs) {
          const n = normal(pts), lit = .35 + .65 * Math.abs(n[0] * .3 + n[1] * .6 + n[2] * .74), solid = st.print < 0 || (y + 1.15) / 2.3 <= st.print;
          x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...px(p))); x.closePath();
          if (solid) { x.fillStyle = `rgba(${col.map(k => k * lit | 0)},.82)`; x.fill(); }
          x.strokeStyle = `rgba(${solid ? '190,235,255,.6' : col + ',.3'})`; x.stroke();
        }
        if (st.print >= 0 && st.print < 1) { x.strokeStyle = C.amber; x.lineWidth = 4; const y = 410 - st.print * 350; x.beginPath(); x.moveTo(140, y); x.lineTo(580, y); x.stroke(); }
      }
    };
    api.set('cubo'); return api;
  },
  reloj(b) {
    const h = el('div', { className: 'huge' }), d = el('div', { className: 'sub' }); b.append(h, d);
    return { tick() { const n = new Date(), s = n.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); if (h.textContent !== s) { h.textContent = s; d.textContent = n.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }); } } };
  },
  tiempo(b) {
    let end = 0, left = 0, total = 0; const h = el('div', { className: 'huge', textContent: '00:00' }), bar = el('span'), pause = btn('Pausa', () => { if (end) { left = end - Date.now(); end = 0; pause.textContent = 'Seguir'; } else if (left > 0) { end = Date.now() + left; left = 0; pause.textContent = 'Pausa'; } });
    b.append(h, el('div', { className: 'bar' }, bar), row(btn('1 min', () => api.go(60)), btn('5 min', () => api.go(300)), btn('10 min', () => api.go(600))), row(pause, btn('Parar', () => { end = left = 0; h.textContent = '00:00'; bar.style.width = 0; }, 'no')));
    const api = {
      go(s) { total = s * 1000; end = Date.now() + total; left = 0; pause.textContent = 'Pausa'; },
      tick() {
        if (!end) return; const ms = Math.max(0, end - Date.now()), s = Math.ceil(ms / 1000), two = n => String(n).padStart(2, '0');
        h.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); bar.style.width = ms / total * 100 + '%';
        if (!ms) { end = 0; for (let i = 0; i < 4; i++) setTimeout(() => beep(880, 1320, .25, .12), i * 350); say('Se acabó el tiempo, ' + who() + '.'); }
      }
    };
    return api;
  },
  notas(b) {
    const t = el('textarea', { value: store.get('notas', ''), placeholder: 'Di: "anota comprar pan"', ariaLabel: 'Notas' }); t.oninput = () => store.set('notas', t.value);
    b.append(t, row(btn('Borrar notas', () => { t.value = ''; t.oninput(); }, 'no')));
    return { add(s) { t.value = (t.value ? t.value.trimEnd() + '\n' : '') + '• ' + s; t.oninput(); t.scrollTop = 1e6; } };
  },
  foto(b) {
    const c = el('canvas', { width: 640, height: 480 }), x = c.getContext('2d'); let shot = null, at = 0;
    const take = btn('Tomar foto', () => shot ? (shot = null, ui()) : api.shoot(), 'go'), keep = btn('Guardar', async () => shot && save('jarvis-foto.jpg', await toBlob(shot)));
    const ui = () => { take.textContent = shot ? 'Otra' : 'Tomar foto'; keep.hidden = !shot; };
    b.append(c, row(take, keep)); ui();
    const api = {
      shoot() { if (!S.camera) return say('No tengo cámara ahora mismo.'); shot = null; ui(); at = performance.now() + 3000; },
      tick() {
        const src = shot || (S.camera && cam.videoWidth ? view() : null);
        x.fillStyle = '#04101f'; x.fillRect(0, 0, 640, 480);
        if (!src) { x.fillStyle = '#86b4cf'; x.font = '500 30px "Chakra Petch",sans-serif'; x.textAlign = 'center'; x.fillText('Sin cámara', 320, 250); return; }
        const w = shot ? shot.width : cam.videoWidth, h = shot ? shot.height : cam.videoHeight, k = Math.max(640 / w, 480 / h);
        x.save(); if (!shot) { x.translate(640, 0); x.scale(-1, 1); } x.drawImage(src, 320 - w * k / 2, 240 - h * k / 2, w * k, h * k); x.restore();
        if (!shot && suit.active) { const q = k / Math.max(W / w, H / h); x.drawImage(skin.canvas, 320 - W * q / 2, 240 - H * q / 2, W * q, H * q); }
        if (at) { const l = at - performance.now(); if (l <= 0) { shot = frame(cam.videoWidth); if (suit.active) { const q = 1 / Math.max(W / shot.width, H / shot.height); shot.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); for (const c of [skin.canvas, front.canvas]) shot.getContext('2d').drawImage(c, (shot.width - W * q) / 2, (shot.height - H * q) / 2, W * q, H * q); } at = 0; ui(); beep(1500, 1200, .12, .1); } else { x.fillStyle = '#fff'; x.font = '600 160px "Chakra Petch",sans-serif'; x.textAlign = 'center'; x.fillText(Math.ceil(l / 1000), 320, 295); } }
      }
    };
    return api;
  },
  accesos(b, p) {
    const a = accessList(); b.append(a.node, row(btn('Permitir todo', async () => { const bad = await listen() ? '' : micWhy; await request(wanted()); const c = S.camera ? '' : await allow('camera'); await a.draw(); if (bad || c) say(bad || c); }, 'go')));
    const out = el('p', { className: 'test' }); b.append(row(btn('Probar micrófono', () => { if (S.voice) deaf(); micTest(out).then(() => { p.y = Math.min(p.y, H / 2); place(p); }); })), out);
    const iv = setInterval(a.draw, 3000); return { end() { clearInterval(iv); } };
  },
  colombia(b) {
    const line = n => { const v = el('span', { textContent: '…' }); b.append(el('div', { className: 'g' }, el('span', { textContent: n }), v)); return v; };
    const hour = line('Hora de Colombia'), fest = line('Próximo festivo'), sol = line('Sol en Barranquilla'), carn = line('Carnaval');
    const clima = line('Clima'), trm = line('Dólar (TRM)'), pico = line('Pico y placa'), news = el('div', { className: 'news' }), when = el('p', { className: 'note' });
    const short = d => new Date(d + 'T12:00Z').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const link = q => /^https?:\/\//.test(q?.url) ? el('a', { href: q.url, target: '_blank', rel: 'noopener', textContent: String(q.titulo || q.url).slice(0, 110) }) : null;
    const show = d => {
      const t = v => typeof v === 'string' && v.trim() ? v.trim().slice(0, 90) : 'sin dato';
      clima.textContent = t(d.clima); trm.textContent = t(d.trm); pico.textContent = t(d.pico_placa);
      news.replaceChildren(...[...(d.noticias || []).slice(0, 3)].map(link).filter(Boolean));
      const src = (d.fuentes || []).slice(0, 3).map((u, i) => link({ url: u, titulo: 'Fuente ' + (i + 1) })).filter(Boolean); if (src.length) news.append(el('div', { className: 'src' }, ...src));
      when.textContent = 'Actualizado: ' + new Date(d.at).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
    };
    let old; try { old = JSON.parse(store.get('colombia', 'null')); } catch { /* dato viejo ilegible */ }
    if (old) show(old); else { for (const v of [clima, trm, pico]) v.textContent = 'sin consultar'; when.textContent = 'Toca Actualizar para buscar en internet. Usa un poco de tu cuenta de Claude.'; }
    const go = btn('Actualizar', () => api.update(), 'go'); b.append(news, when, row(go));
    let last = '', working = false;
    const api = {
      async update() {
        if (working) return;
        if (!cap.sample) { when.textContent = 'La búsqueda solo funciona dentro de claude.ai.'; return; }
        working = true; go.textContent = 'Buscando…'; when.textContent = 'Buscando en internet. Puede tardar hasta un minuto.';
        try {
          if (!(await cap.sample.limits()).webSearch) { when.textContent = 'Tu cuenta no permite buscar en internet desde esta página.'; return; }
          const day = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
          const d = await cap.sample.json(`Hoy es ${day} en Barranquilla, Colombia. Busca en internet datos actuales y responde solo con un objeto JSON: {"clima":"temperatura en °C y estado, máx 8 palabras","trm":"TRM oficial vigente en pesos con su fecha","pico_placa":"pico y placa de hoy en Barranquilla para particulares o taxis, máx 10 palabras","noticias":[{"titulo":"...","url":"https://..."}],"fuentes":["https://..."]}. Tres noticias recientes de Barranquilla o el Atlántico. Pon null en lo que no encuentres con una fuente; no inventes ni uses datos viejos como si fueran de hoy.`, { webSearch: true, cache: false });
          if (!d || typeof d !== 'object') throw Error('vacio');
          d.at = Date.now(); store.set('colombia', JSON.stringify(d)); show(d); beep(700, 1100);
        } catch (e) { when.textContent = e?.code === 'rate_limited' ? 'Llegaste al límite por ahora. Intenta más tarde.' : e?.code === 'not_granted' ? 'Falta permitir Claude en Accesos.' : 'No pude traer los datos. Toca Actualizar otra vez.'; }
        finally { working = false; go.textContent = 'Actualizar'; }
      },
      tick() {
        const n = new Date(), s = n.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' }); if (s === last) return; last = s;
        const h = CO.nextHoliday(n), q = CO.sun(n), k = CO.carnival(n);
        hour.textContent = s; fest.textContent = h.days ? `${h.name}, ${short(h.date)} (${h.days} d)` : 'Hoy: ' + h.name; sol.textContent = `${q.rise} a ${q.set}`; carn.textContent = `${short(k.from)} al ${short(k.to)}`;
      }
    };
    return api;
  },
  sistema(b) {
    const rows = {}; for (const n of ['Batería', 'Seguimiento por segundo', 'Manos detectadas']) { const v = el('span'), s = el('span'); rows[n] = [v, s]; b.append(el('div', { className: 'g' }, el('span', { textContent: n }), v), el('div', { className: 'bar' }, s)); }
    const set = (n, t, p) => { rows[n][0].textContent = t; rows[n][1].style.width = p + '%'; };
    const one = btn('', () => { setHands(maxHands > 1 ? 1 : 2); lbl(); }), lbl = () => { one.textContent = maxHands > 1 ? 'Usar 1 mano (más rápido)' : 'Usar 2 manos'; }; lbl();
    b.append(row(btn('Cambiar voz', nextVoice), one, btn('Buscar el motor más rápido', () => { store.set('engine', ''); store.set('manos', 2); location.reload(); })));
    return { tick() { lbl(); set('Batería', batt ? Math.round(batt.level * 100) + ' %' : 'sin dato', batt ? batt.level * 100 : 0); set('Seguimiento por segundo', S.camera ? S.fps : '0', S.fps / 30 * 100); set('Manos detectadas', hands.length + ' de ' + maxHands, hands.length / maxHands * 100); } };
  }
};
let batt; navigator.getBattery?.().then(b => { batt = b; }, () => {});

/* ---------- punteros: mano, raton y dedo usan lo mismo ---------- */
const live = new Map(); // id -> accion en curso
function hit(p) {
  let e = document.elementFromPoint(p.x, p.y), q = e?.closest('button,a');
  if (q || !p.hand) return q || e;
  let best = e?.closest('.panel') ? 14 : 34; // iman hacia botones cercanos para la mano
  for (const b of stage.querySelectorAll('.panel button,#dock button,#top button')) {
    const r = b.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom));
    if (d < best && !(e?.closest('.panel') && !e.closest('.panel').contains(b)) && !e?.closest('canvas')?._grab) { best = d; q = b; }
  }
  return q || e;
}
function down(p) {
  const e = hit(p), a = { x: p.x, y: p.y, lx: p.x, ly: p.y }; live.set(p.id, a);
  const b = e?.closest('button,a'); if (b) { a.btn = b; return; }
  const cv = e?.closest('canvas'), pn = e?.closest('.panel')?._panel;
  if (pn) focus(pn);
  if (cv?._grab) { a.grab = cv._grab; a.grab.down(p); beep(700, 900); return; }
  if (pn) { a.panel = pn; pn.holds.set(p.id, { x: p.x, y: p.y }); rebase(pn); beep(700, 900); return; }
  if (e?.closest('form')) return;
  if (S.draw) { a.ink = true; return; }
  a.timer = setTimeout(() => { if (Math.hypot(a.lx - a.x, a.ly - a.y) < 45) radial(a); }, 380);
}
function move(p) {
  const a = live.get(p.id); if (!a) return;
  if (a.grab) a.grab.move(p);
  if (a.panel) { a.panel.holds.set(p.id, { x: p.x, y: p.y }); movePanel(a.panel); }
  if (a.ink) { ink.strokeStyle = C.green; ink.shadowColor = C.green; ink.shadowBlur = lite ? 0 : 14; ink.lineWidth = 5; ink.lineCap = 'round'; ink.beginPath(); ink.moveTo(a.lx, a.ly); ink.lineTo(p.x, p.y); ink.stroke(); }
  a.lx = p.x; a.ly = p.y; if (a.menu) aim(a);
}
function up(p, cancel) {
  const a = live.get(p.id); if (!a) return; live.delete(p.id); clearTimeout(a.timer);
  if (a.btn && p.hand && !cancel && a.btn.isConnected && (hit(p)?.closest?.('button,a') === a.btn || Math.hypot(p.x - a.x, p.y - a.y) < 40)) { beep(900, 1300); a.btn.click(); }
  a.grab?.up(p);
  if (a.panel) { a.panel.holds.delete(p.id); rebase(a.panel); if (panels.get(a.panel.id) === a.panel) dropPanel(a.panel); }
  if (a.menu) { a.menu.remove(); if (a.sel >= 0 && !cancel) run(RADIAL[a.sel][0], a); }
}
function radial(a) {
  a.x = Math.min(W - 140, Math.max(140, a.lx)); a.y = Math.min(H - 140, Math.max(140, a.ly));
  a.menu = el('div', { className: 'radial' }); a.sel = -1; a.menu.style.left = a.x + 'px'; a.menu.style.top = a.y + 'px';
  RADIAL.forEach(([id, n], i) => { const t = i / RADIAL.length * 2 * Math.PI - Math.PI / 2, d = el('div', {}, icon(id), n); d.style.left = Math.cos(t) * 94 + 'px'; d.style.top = Math.sin(t) * 94 + 'px'; a.menu.append(d); });
  stage.append(a.menu); beep(300, 1000, .16); aim(a);
}
function aim(a) {
  const dx = a.lx - a.x, dy = a.ly - a.y, n = RADIAL.length;
  const sel = Math.hypot(dx, dy) < 42 ? -1 : (Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI) * n) + n) % n;
  if (sel !== a.sel) { a.sel = sel; [...a.menu.children].forEach((d, i) => d.classList.toggle('sel', i === sel)); beep(1200, 1200, .03, .03); }
}
function run(id, at) {
  if (id === 'traje') return suit.on ? command('quita el traje', true) : command('ponme el traje', true);
  if (id === 'limpiar') return act.limpiar(); if (id === 'modo') return act.modo(!S.holo); if (id === 'ver') return look();
  if (id === 'dibujar') return caption(act.dibujar() + (S.draw ? '. Pellizca en el aire para pintar.' : '.'));
  const fresh = !panels.has(id), p = openPanel(id);
  if (at && fresh) { p.x = at.x; p.y = at.y; keep(p); }
}
stage.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,a,input,textarea,#boot')) return; down({ id: 'm' + e.pointerId, x: e.clientX, y: e.clientY }); });
addEventListener('pointermove', e => move({ id: 'm' + e.pointerId, x: e.clientX, y: e.clientY }));
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => up({ id: 'm' + e.pointerId, x: e.clientX, y: e.clientY }, n === 'pointercancel'));
stage.addEventListener('wheel', e => { const p = e.target.closest('.panel')?._panel; if (p) { p.s = Math.min(2.4, Math.max(.45, p.s * Math.exp(-e.deltaY / 700))); place(p); } }, { passive: true });

/* ---------- manos ---------- */
let lm, lastTime = -1, hands = [], hid = 0, fpsN = 0, fpsT = 0, pool = [], lastShot = 0, busy = false, maxHands = 2, hotT = 0, engine = '', camN = 0;
class Smooth { // filtro One Euro: firme en quieto, rapido en movimiento
  go(v, t) {
    if (this.v === undefined) { this.v = v; this.d = 0; this.t = t; return v; }
    const dt = Math.max(.001, (t - this.t) / 1000), al = f => 1 / (1 + 1 / (2 * Math.PI * f * dt)); this.t = t;
    this.d += al(1) * ((v - this.v) / dt - this.d); this.v += al(1.6 + .012 * Math.abs(this.d)) * (v - this.v); return this.v;
  }
}
function track(res, t) {
  const vw = cam.videoWidth, vh = cam.videoHeight, k = Math.max(W / vw, H / vh);
  const found = res.landmarks.map(l => l.map(q => ({ x: W / 2 + (.5 - q.x) * vw * k, y: H / 2 + (q.y - .5) * vh * k })));
  // El modelo a veces ve la misma mano dos veces: se queda una.
  const mid = l => [(l[4].x + l[8].x) / 2, (l[4].y + l[8].y) / 2];
  if (found.length === 2) { const [a, b] = found; if (a.reduce((q, p, i) => q + Math.hypot(p.x - b[i].x, p.y - b[i].y), 0) / 21 < Math.hypot(a[0].x - a[9].x, a[0].y - a[9].y) * .35) found.pop(); }
  // Empareja por cercania global, para que las manos no se cambien entre si.
  const free = new Set(hands), pair = new Map(), opts = [];
  found.forEach(l => { const [x, y] = mid(l); for (const q of hands) opts.push([Math.hypot(q.tx - x, q.ty - y), l, q]); });
  for (const [g, l, q] of opts.sort((a, b) => a[0] - b[0])) if (g < Math.max(W, H) * .3 && !pair.has(l) && free.has(q)) { pair.set(l, q); free.delete(q); }
  for (const pts of found) {
    const d = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y), rx = (pts[4].x + pts[8].x) / 2, ry = (pts[4].y + pts[8].y) / 2;
    let h = pair.get(pts), fresh = false;
    if (!h) { h = { id: 'h' + ++hid, hand: true, fx: new Smooth(), fy: new Smooth(), x: rx, y: ry, tx: rx, ty: ry, vx: 0, vy: 0, seen: t }; fresh = true; hands.push(h); }
    const gap = Math.max(16, t - h.seen), nx = h.fx.go(rx, t), ny = h.fy.go(ry, t);
    if (!fresh) { h.vx = h.vx * .4 + (nx - h.tx) / gap * .6; h.vy = h.vy * .4 + (ny - h.ty) / gap * .6; }
    h.pts = pts; (h.log ??= []).push({ t, pts }); if (h.log.length > 10) h.log.shift(); h.rx = rx; h.ry = ry; h.tx = nx; h.ty = ny; h.gap = gap; h.seen = t;
    h.ratio = d(4, 8) / Math.max(d(0, 9), d(5, 17) * 1.4, 1);
    const shoot = suit.on && suit.p > .2 && suit.gesture(h, t); if (shoot && !h.pinch) { suit.fire(h, t); zap(); }
    if (!h.pinch && h.ratio < .27 && !(suit.on && h.fold)) { // con el traje, el puno carga el rayo y no agarra
      h.pinch = true; down(h); } else if (h.pinch && h.ratio > .4) { h.pinch = false; up(h); }
  }
  for (const h of free) if (t - h.seen > 300) { if (h.pinch) up(h, true); h.hot?.classList.remove('hot'); hands.splice(hands.indexOf(h), 1); }
  if (t - hotT > 90) hotT = t; else return;
  for (const h of hands) { const b = hit(h)?.closest?.('button') || null; if (b !== h.hot) { h.hot?.classList.remove('hot'); b?.classList.add('hot'); h.hot = b; } }
}
function glide(dt, t) { // entre detecciones el cursor sigue avanzando, a los fps de la pantalla
  for (const h of hands) {
    const age = Math.min(t - h.seen, h.gap || 33, 90), px = h.tx + h.vx * age * .7, py = h.ty + h.vy * age * .7, k = 1 - Math.exp(-dt / 28);
    h.x += (px - h.x) * k; h.y += (py - h.y) * k; if (h.pinch) move(h);
  }
}
const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17, 0], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
function drawHands(t) {
  front.clearRect(0, 0, W, H); suit.beams(front, W, H, t, lite);
  for (const h of hands) {
    const seen = suit.active && h.glove, cx = seen ? (h.glove[4].x + h.glove[8].x) / 2 : h.x, cy = seen ? (h.glove[4].y + h.glove[8].y) / 2 : h.y;
    const col = h.pinch ? C.green : C.blue; front.strokeStyle = col; front.shadowColor = col; front.shadowBlur = lite ? 0 : 12; const ox = h.x - h.rx, oy = h.y - h.ry; // el esqueleto se mueve con el cursor
    if (S.holo && !suit.active) { front.globalAlpha = .4; front.lineWidth = 1.5; for (const b of BONES) { front.beginPath(); b.forEach((i, n) => front[n ? 'lineTo' : 'moveTo'](h.pts[i].x + ox, h.pts[i].y + oy)); front.stroke(); } }
    front.globalAlpha = 1; front.lineWidth = 3; const r = h.pinch ? 11 : 13 + Math.min(1, h.ratio) * 12; front.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + (calm ? 0 : t / 900); front[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    front.closePath(); front.stroke(); front.fillStyle = col; front.beginPath(); front.arc(cx, cy, 4, 0, 7); front.fill();
  }
  front.shadowBlur = 0;
}

/* ---------- traje ---------- */
const suit = new Armor(), skin = $('#suit').getContext('2d'); let poser, poseBusy = false, poseT = 0, poseLoad, bodyN = 0, drawN = 0, handT = 0, backT = 0, heavy = 0, thin = 1;
suit.onclose = () => { servo(false); if (!S.speaking) say('Propulsores listos.'); beep(200, 900, .35, .07, 'triangle'); };
const servo = up => { beep(up ? 160 : 420, up ? 420 : 160, .28, .05, 'sawtooth'); setTimeout(() => beep(90, 60, .12, .12, 'square'), 260); };
function zap(big) { // carga y descarga del rayo
  if (!ac) return; const d = big ? .6 : .17, T = ac.currentTime + d, L = big ? 1.2 : .55; beep(220, big ? 2400 : 1800, d, .07, 'sawtooth');
  const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * L, ac.sampleRate), v = b.getChannelData(0); for (let i = 0; i < v.length; i++) v[i] = (Math.random() * 2 - 1) * (1 - i / v.length) ** 2;
  const f = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), h = ac.createGain(); f.type = 'bandpass'; f.Q.value = .7; f.frequency.setValueAtTime(2600, T); f.frequency.exponentialRampToValueAtTime(240, T + L); g.gain.value = big ? .4 : .28; n.buffer = b; n.connect(f).connect(g).connect(ac.destination); n.start(T);
  o.type = 'triangle'; o.frequency.setValueAtTime(big ? 200 : 340, T); o.frequency.exponentialRampToValueAtTime(45, T + L); h.gain.setValueAtTime(.22, T); h.gain.exponentialRampToValueAtTime(.0001, T + L); o.connect(h).connect(ac.destination); o.start(T); o.stop(T + L);
}
function loadPose() {
  return poseLoad ??= new Promise((ok, no) => {
    const w = new Worker(new URL('pose-worker.js', import.meta.url)); let ready = false;
    const bad = m => { console.warn('cuerpo', m); poseBusy = false; if (!ready) { w.terminate(); poseLoad = null; no(Error(m)); } };
    w.onerror = e => bad(e.message || 'worker');
    w.onmessage = ({ data: m }) => { if (m.type === 'ready') { ready = true; poser = w; ok(); } else if (m.type === 'error') bad(m.message); else { poseBusy = false; bodyN++; const now = performance.now(); bodyLag += (Math.min(400, now - m.t) - bodyLag) * .15; if (lastBody && m.t - lastBody < 600) bodyGap += (m.t - lastBody - bodyGap) * .15; lastBody = m.t; suit.feed(m.pts && toScreen(m.pts), m.t); } };
    w.postMessage({ type: 'init', base: new URL('lib/', import.meta.url).href });
  });
}
function toScreen(pts) { const vw = cam.videoWidth, vh = cam.videoHeight, k = Math.max(W / vw, H / vh); return pts.map(q => ({ x: W / 2 + (.5 - q.x) * vw * k, y: H / 2 + (q.y - .5) * vh * k, v: q.visibility ?? 1 })); }
let want = false;
async function suitUp(on) {
  want = on; $('#dock [data-id=traje]')?.setAttribute('aria-pressed', on);
  if (!on) { if (suit.on) { suit.wear(false); beep(900, 120, .7, .06, 'triangle'); } return; }
  if (suit.on) return; act.modo(true);
  try { await loadPose(); } catch { caption('No pude cargar el seguimiento del cuerpo. Solo tendrás los guantes.'); }
  if (!want) return; suit.wear(true); [0, 420, 800, 1250, 1700, 2100].forEach((d, i) => setTimeout(() => { if (suit.on) { beep(130 + i * 35, 70, .1, .12, 'square'); beep(500 + i * 130, 900 + i * 160, .16, .03, 'sawtooth'); } }, d));
}
// Mientras tienes el traje se muestra la imagen de hace un instante, con el cuerpo de esa misma imagen.
const film = $('#film').getContext('2d'), reel = []; let camT = 0, filmTime = -1, shown = null, delay = 140, bodyLag = 80, bodyGap = 60, lastBody = 0;
function record(t) { // una copia por imagen nueva de la camara
  if (cam.readyState < 2 || cam.currentTime === filmTime) return; filmTime = cam.currentTime; camT = t; if (!suit.active) { reel.length = 0; shown = null; return; }
  const f = reel.length < 12 ? { c: document.createElement('canvas') } : reel.shift(), w = cam.videoWidth, h = cam.videoHeight; if (f.c.width !== w || f.c.height !== h) { f.c.width = w; f.c.height = h; f.x = f.c.getContext('2d', { alpha: false }); }
  f.x.drawImage(cam, 0, 0); f.t = t; reel.push(f);
}
function project(t) { // devuelve true si cambio la imagen
  const goal = Math.min(260, Math.max(70, bodyLag + bodyGap * .7)); delay += (goal - delay) * .03;
  let f = reel[0]; for (const q of reel) if (q.t <= t - delay) f = q; if (!f || f === shown && f.t === shownT) return false; shown = f; shownT = f.t;
  const w = f.c.width, h = f.c.height, k = Math.max(W / w, H / h); film.save(); film.translate(W, 0); film.scale(-1, 1); film.drawImage(f.c, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); film.restore(); return true;
}
let shownT = 0;
const view = () => suit.active && shown ? shown.c : cam;
async function sendPose(t) { poseBusy = true; poseT = t; try { const at = camT, img = await shot(320); poser.postMessage({ type: 'frame', img, t: at }, [img]); } catch { poseBusy = false; } }

/* ---------- nucleo ---------- */
function reactor(x, cx, cy, R, t, col, f = 1) {
  if (calm) t = 0; x.save(); x.translate(cx, cy); x.lineCap = 'butt';
  const arc = (r, w, c, a, n, fill, sp) => { x.lineWidth = w * R / 200; x.strokeStyle = c; x.globalAlpha = a; for (let i = 0; i < n; i++) { const s = t * sp + i / n * 2 * Math.PI; x.beginPath(); x.arc(0, 0, r * R, s, s + 2 * Math.PI / n * fill * f); x.stroke(); } };
  arc(1, 3, C.blue, .8, 3, .82, .00012); arc(.94, 12, C.blue, .85, 5, .3, -.0002); arc(.86, 2, C.blue, .5, 60, .4, .00005); arc(.77, 5, C.blue, .9, 4, .6, .0004); arc(.68, 2, C.amber, .9, 2, .7, -.0005); arc(.58, 14, col, .3, 12, .75, .0002); arc(.46, 4, col, 1, 3, .75, -.0009);
  const beat = 1 + (S.speaking ? .16 * Math.sin(t / 70) * Math.sin(t / 190) : S.thinking ? .1 * Math.sin(t / 110) : .03 * Math.sin(t / 700)), r = .3 * R * beat, g = x.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, '#fff'); g.addColorStop(.25, col); g.addColorStop(1, 'transparent'); x.globalAlpha = f; x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.restore();
}
function drawBack(t) {
  back.clearRect(0, 0, W, H); const col = S.thinking ? C.amber : S.speaking ? C.blue : C.green;
  if (S.holo) return reactor(back, W < 640 ? 44 : 60, W < 640 ? 102 : 110, 34, t, col);
  back.strokeStyle = 'rgba(53,182,255,.09)'; back.lineWidth = 1; back.beginPath(); for (let i = W / 2 % 56; i < W; i += 56) { back.moveTo(i, 0); back.lineTo(i, H); } for (let j = 0; j < H; j += 56) { back.moveTo(0, j); back.lineTo(W, j); } back.stroke();
  reactor(back, W / 2, H * .42, Math.min(W * .36, H * .27), t, col);
}

/* ---------- bucle ---------- */
let prev = 0, statT = 0;
function stats() {
  const up = Math.floor((Date.now() - S.t0) / 1000), v = { Hora: new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false }), Batería: batt ? Math.round(batt.level * 100) + ' %' : 'sin dato', Red: navigator.onLine ? 'conectada' : 'sin red', Procesador: (navigator.hardwareConcurrency || '?') + ' núcleos', Cámara: S.camera ? (S.cam || 0) + ' fps' : 'apagada', 'Seguir manos': S.camera ? S.fps + ' por s' : 'apagado', Manos: hands.length + ' de ' + maxHands, ...(suit.active ? { Traje: (S.body || 0) + ' por s', Pantalla: (S.draw60 || 0) + ' fps' } : {}), Voz: S.voice ? 'escuchando' : 'apagada', Sesión: Math.floor(up / 60) + ':' + String(up % 60).padStart(2, '0') };
  $('#stats').replaceChildren(...Object.entries(v).flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]));
  const s = $('#state'); s.textContent = !S.camera ? 'Ratón o dedo' : hands.length ? hands.length === 1 ? '1 mano' : '2 manos' : 'Muéstrame las manos'; if (suit.active) s.textContent = `Traje ${S.body || 0}/s, pantalla ${S.draw60 || 0} fps`; s.classList.toggle('on', hands.length > 0);
}
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(100, t - prev); prev = t;
  if (!S.awake) return bootDraw(t);
  if (S.camera) record(t);
  if (S.camera && cam.readyState > 1 && cam.currentTime !== lastTime) {
    // con el traje, un solo detector de manos y con pausas: el cuerpo va primero
    const free = !suit.active ? pool.find(q => !q.busy) : t - handT > (hands.length ? 45 : 160) && !pool[0]?.busy ? pool[0] : null;
    if (free) { handT = t; lastTime = cam.currentTime; send(free); }
    else if (lm && !pool.length && !busy) { lastTime = cam.currentTime; detectHere(); }
  }
  if (t - fpsT > 1000) { const d = t - fpsT; S.fps = Math.round(fpsN * 1000 / d); S.cam = Math.round(camN * 1000 / d); S.body = Math.round(bodyN * 1000 / d); S.draw60 = Math.round(drawN * 1000 / d); fpsN = camN = bodyN = drawN = 0; fpsT = t;
    if (suit.active && !document.hidden) { heavy = S.draw60 < 28 ? heavy + 1 : 0; if (heavy >= 3 && thin > .7) { heavy = 0; thin -= .15; goLite(); } } if (!lite && S.camera && (slow = S.fps < 12 ? slow + 1 : 0) > 3) goLite(); }
  glide(dt, t);
  stage.classList.toggle('suited', suit.active && !!shown);
  if (suit.active) {
    if (poser && !poseBusy && S.camera && camT !== poseT) sendPose(camT);
    const moving = suit.p < 1 || Math.abs(suit.mask - suit.maskTo) > .004; suit.step(dt, t); if (project(t) || moving || !shown) suit.draw(skin, W, H, shown ? shown.t : t, hands);
  }
  for (const p of panels.values()) p.api.tick?.(dt);
  drawN++; if (!suit.active || t - backT > 90) { backT = t; drawBack(t); } drawHands(t); if (t - statT > 500) { statT = t; stats(); }
}
async function shot(w = 384) { // imagen chica: el modelo solo usa 192 a 224 px
  const h = Math.round(w * cam.videoHeight / cam.videoWidth);
  return createImageBitmap(cam, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' });
}
async function send(q) {
  q.busy = true;
  try { const t = camT || performance.now(), img = await shot(); q.w.postMessage({ type: 'frame', img, t }, [img]); } catch { q.busy = false; }
}
async function detectHere() { // respaldo sin hilo aparte
  busy = true;
  try { const img = await shot(), t = performance.now(), r = lm.detectForVideo(img, t); img.close(); fpsN++; track(r, t); }
  catch (e) { console.error(e); lm = null; say('Perdí el seguimiento de manos. Recarga la página.'); } finally { busy = false; }
}
function setHands(n) { maxHands = n; store.set('manos', n); for (const q of pool) q.w.postMessage({ type: 'hands', n }); if (!pool.length) lm?.setOptions({ numHands: n }); return n > 1 ? 'Dos manos' : 'Una mano, más rápido'; }
function goLite() { // equipo lento: menos pixeles para camara y dibujo
  lite = true; stage.classList.add('lite'); size(); cam.srcObject?.getVideoTracks()[0]?.applyConstraints({ width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } }).catch(() => {});
}
function size() { shownT = 0;
  W = stage.clientWidth; H = stage.clientHeight; const full = lite ? 1 : Math.min(1.5, devicePixelRatio || 1);
  for (const x of [back, front, ink, skin, film]) { const r = x === skin || x === front || x === film ? full * thin : full; x.canvas.width = W * r; x.canvas.height = H * r; x.setTransform(r, 0, 0, r, 0, 0); }
  for (const p of panels.values()) { p.x = Math.min(W - 40, p.x); p.y = Math.min(H - 60, p.y); place(p); }
}
addEventListener('resize', size);

/* ---------- arranque ---------- */
const ring = $('#ring').getContext('2d'); ring.canvas.width = ring.canvas.height = 420; let bootF = 0, booting = false;
function bootDraw(t) { bootF += ((booting ? 1 : .3) - bootF) * .03; ring.clearRect(0, 0, 420, 420); reactor(ring, 210, 210, 195, t, C.blue, bootF); }
function check(name) {
  const bar = el('span'), em = el('em', { textContent: 'espera' }), li = el('li', {}, name, el('div', { className: 'bar' }, bar), em); $('#checks').append(li);
  return { p(f) { bar.style.width = f * 100 + '%'; em.textContent = Math.round(f * 100) + ' %'; }, end(ok, text) { bar.style.width = '100%'; li.className = ok ? 'ok' : 'bad'; em.textContent = text; } };
}
async function grab(url, size, tick) { // descarga con avance real
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status);
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; tick(Math.min(1, n / size)); }
  return new Blob(parts);
}
let hadCam = false, reviving = false;
async function revive() { // Android corta la camara al salir de Chrome o si otra app la pide
  if (reviving || S.camera || !hadCam || document.hidden) return; reviving = true;
  if (S.awake) say('Se apagó la cámara, la vuelvo a encender.');
  let err; for (let i = 0; i < 6 && !S.camera && !document.hidden; i++) { await wait(i ? 2500 : 700); try { await openCamera(); } catch (e) { err = e; if (e.name === 'NotAllowedError') break; } }
  reviving = false; if (S.camera) say('Cámara en línea.'); else if (!document.hidden) caption(err ? cameraWhy(err) : 'No pude encender la cámara. Recarga la página.');
}
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (S.camera) cam.play().catch(() => {}); revive(); });
async function openCamera() {
  if (S.camera) return;
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error('sin API'), { name: 'NotAllowedError' });
  const st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: lite ? 640 : 1280 }, height: { ideal: lite ? 360 : 720 }, frameRate: { ideal: 30 }, facingMode: 'user' } });
  cam.srcObject = st; await cam.play(); S.camera = true;
  if (cam.requestVideoFrameCallback) { const c = () => { camN++; if (S.camera) cam.requestVideoFrameCallback(c); }; cam.requestVideoFrameCallback(c); }
  st.getVideoTracks()[0].onended = () => { S.camera = false; hadCam = true; for (const h of hands) if (h.pinch) up(h, true); hands = []; revive(); };
}
const quiet = { p() {}, end() {} };
function startWorker(base, buf, use) {
  return new Promise(async (ok, no) => {
    let tm, trying = false, ready = false, errs = 0;
    const q = { busy: false, w: new Worker(new URL('hands-worker.js', import.meta.url)) };
    const fail = why => { clearTimeout(tm); q.w.terminate(); no(Error(why)); };
    // si el motor grafico se cuelga, se empieza de nuevo con el procesador
    const arm = ms => { clearTimeout(tm); tm = setTimeout(() => { if (trying) { q.w.terminate(); startWorker(base, buf, 'CPU').then(ok, no); } else fail('tarda demasiado'); }, ms); };
    arm(40000);
    q.w.onerror = e => fail(e.message || 'worker');
    q.w.onmessage = ({ data: m }) => {
      if (m.type === 'trying') { trying = true; arm(12000); }
      if (m.type === 'ready') { ready = true; clearTimeout(tm); engine = m.engine; if (!pool.length) maxHands = m.hands; else q.w.postMessage({ type: 'hands', n: maxHands }); pool.push(q); store.set('engine', engine); console.info('manos', JSON.stringify(m)); ok(); }
      if (m.type === 'result') { q.busy = false; errs = 0; if (m.t > lastShot) { lastShot = m.t; fpsN++; track(m, m.t); } } // descarta lo que llegue atrasado
      if (m.type === 'error') {
        console.warn(m.message); q.busy = false; if (!ready) return fail(m.message);
        if (++errs === 20) { q.w.terminate(); pool.splice(pool.indexOf(q), 1); if (!pool.length) { store.set('engine', ''); say('Perdí el seguimiento de manos. Recarga la página.'); } }
      }
    };
    try { const img = await shot(); q.w.postMessage({ type: 'init', base, model: buf, img, engine: use, hands: +store.get('manos', 2) }, [img]); } catch (e) { fail(String(e)); }
  });
}
async function loadHands(ck = quiet, cm = quiet) {
  if (lm || pool.length) { ck.end(true, 'listo'); cm.end(true, 'listo'); return; }
  const base = new URL('lib/', import.meta.url).href;
  const [, model] = await Promise.all([grab(base + 'vision_wasm_internal.wasm', 9574032, f => ck.p(f)), grab(base + 'hand_landmarker.task', 7819105, f => cm.p(f))]);
  const buf = new Uint8Array(await model.arrayBuffer());
  ck.p(.9);
  try { await startWorker(base, buf, store.get('engine', '')); ck.end(true, engine === 'GPU' ? 'gráfico' : 'procesador'); cm.end(true, maxHands > 1 ? '2 manos' : '1 mano');
    if ((navigator.hardwareConcurrency || 2) >= 4 && engine === 'CPU') startWorker(base, buf, engine).catch(e => console.warn('sin segundo detector', e)); // se turnan los cuadros
    return; }
  catch (e) { console.warn('sin hilo aparte', e); pool = []; store.set('engine', ''); }
  const { HandLandmarker } = await import(base + 'vision_bundle.mjs');
  const make = async delegate => HandLandmarker.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' }, { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .45, minTrackingConfidence: .45 });
  const [first, second] = lite ? ['CPU', 'GPU'] : ['GPU', 'CPU'];
  try { lm = await make(first); } catch (e) { console.warn(first + ' no disponible', e); lm = await make(second); }
  setHands(+store.get('manos', 2));
  ck.end(true, 'listo'); cm.end(true, 'listo');
}
async function wake() {
  if (booting) return; booting = true;
  ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); loadClips(); beep(80, 640, 1.2, .08, 'triangle');
  store.set('who', $('#who').value.trim() || 'señor');
  $('#intro').hidden = true; $('#intro').style.display = 'none'; $('#checks').replaceChildren(); $('#checks').hidden = false;
  const ear = S.voice || cap.dictation ? listen() : null; // antes de cualquier await: exige el toque
  if (ear) await ear;
  await request(wanted());
  const [k1, k2, k3, k4] = ['Cámara', 'Motor de visión', 'Modelo de manos', 'Voz'].map(check); let why = '';
  try { await openCamera(); k1.end(true, 'en línea'); }
  catch (e) { why = cameraWhy(e); k1.end(false, 'sin acceso'); }
  if (S.camera) await loadHands(k2, k3).catch(e => { console.error(e); k2.end(false, 'falló'); k3.end(false, 'falló'); why = 'No pude cargar el seguimiento de manos. Usa el ratón o el dedo.'; });
  else { k2.end(false, 'sin uso'); k3.end(false, 'sin uso'); }
  const heard = S.voice || (ear ? await ear : await listen());
  k4.end(heard, heard ? 'en línea' : 'sin acceso');
  await new Promise(r => setTimeout(r, 900));
  S.awake = true; booting = false; $('#boot').classList.add('gone'); stats();
  say(why || `Bienvenido a casa, ${who()}. ${heard ? 'Todos los sistemas en línea.' : ''}`.trim());
  if (!heard) micBlocked = true;
  if (!why && !heard) caption(micWhy + '\nMientras, toca Micrófono para hablar con el del teclado.');
}

/* ---------- inicio ---------- */
$('#who').value = who();
$('#dock').append(...TOOLS.map(([id, n]) => { const b = el('button', { onclick: () => run(id) }, el('i', {}, icon(id)), el('span', { textContent: id === 'modo' ? 'Holo mesa' : n })); b.dataset.id = id; return b; }));
$('#right').append(...['Holo mesa', 'Ponme el traje', 'Open the mask', 'Rayo del pecho', 'Hazme un engrane', 'Pon un timer de 5 minutos', 'Toma una foto', 'Jarvis, ¿qué ves?'].map(s => btn(s, () => command(s, true))));
const gate = accessList(); $('#gate').append(gate.node);
const gateT = setInterval(() => S.awake ? clearInterval(gateT) : booting || gate.draw(), 1500);
try { if (sessionStorage.getItem('jarvis.back')) { sessionStorage.removeItem('jarvis.back'); $('#hint').textContent = 'Permiso guardado. Toca Despertar para seguir.'; } } catch { /* sin aviso */ }
$('#perm').onclick = () => openPanel('accesos');
$('#start').onclick = wake; $('#who').onkeydown = e => { if (e.key === 'Enter') wake(); };
$('#mode').onclick = () => act.modo(!S.holo);
// Si Chrome niega el microfono, el del teclado si sirve: se enfoca el cuadro y se envia solo al terminar de hablar.
let micBlocked = false, viaKeys = false, keysT = 0;
$('#mic').onclick = async () => {
  if (S.voice || wantMic) return deaf();
  if (micBlocked) { viaKeys = true; $('#q').placeholder = 'Toca el micrófono del teclado y habla'; $('#q').focus(); return caption('Toca el micrófono de tu teclado y habla. Se envía solo.'); }
  if (await listen()) caption('Te escucho.'); else { micBlocked = true; caption(micWhy + '\nMientras, toca Micrófono otra vez para hablar con el del teclado. En Accesos puedes probarlo.'); }
};
$('#ask').onsubmit = e => { e.preventDefault(); clearTimeout(keysT); const v = $('#q').value.trim(); $('#q').value = ''; if (v) command(v, true); };
$('#q').oninput = () => { clearTimeout(keysT); if (viaKeys && $('#q').value.trim()) keysT = setTimeout(() => $('#ask').requestSubmit(), 1800); };
if (lite) stage.classList.add('lite');
size(); requestAnimationFrame(loop);
