// Armadura "Centella": diseno original en ceramica blanca, grafito y energia turquesa.
const WHITE = ['#f7fbff', '#a9bccb'], DARK = ['#33404f', '#10161f'], COPPER = ['#f0a468', '#8a4a22'], GLOW = '#3ff5e0', VIOLET = '#9b7bff';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => 1 - (1 - v) ** 3, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const PALM = [0, 5, 9, 13, 17], FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
export const palm = p => { const c = { x: 0, y: 0 }; for (const i of PALM) { c.x += p[i].x / 5; c.y += p[i].y / 5; } return c; };
const palmSize = p => Math.max(dist(p[0], p[9]), dist(p[5], p[17]) * 1.3, 12);
// 1 = dedo recto, cerca de .5 = dedo doblado
const straight = (p, a, b, c, d) => dist(p[0], p[d]) / Math.max(1, dist(p[0], p[a]) + dist(p[a], p[b]) + dist(p[b], p[c]) + dist(p[c], p[d]));
export function openness(p) { return FINGERS.slice(1).map(f => straight(p, ...f)); }

export class Armor {
  constructor() { this.on = false; this.p = 0; this.mask = 0; this.maskTo = 0; this.body = null; this.seen = -1e9; this.shots = []; this.sparks = []; this.chestT = -1e9; }
  get active() { return this.on || this.p > 0; }
  wear(on) { this.on = on; if (on) { this.mask = this.maskTo = 1; this.closeAt = 1; } }
  feed(pts, t) { if (!pts) return; this.goal = pts; if (!this.body || t - this.seen > 900) this.body = pts.map(p => ({ ...p })); this.seen = t; }
  step(dt, t) {
    this.p = clamp(this.p + (this.on ? dt / 2600 : -dt / 1300));
    if (this.on && this.closeAt && this.p === 1) { this.closeAt = 0; this.maskTo = 0; this.onclose?.(); }
    this.mask += (this.maskTo - this.mask) * (1 - Math.exp(-dt / 110));
    if (this.goal && this.body) { const k = 1 - Math.exp(-dt / 55); this.body.forEach((b, i) => { const g = this.goal[i]; b.x += (g.x - b.x) * k; b.y += (g.y - b.y) * k; b.v = g.v; }); }
    this.shots = this.shots.filter(s => t - s.t < s.life); this.sparks = this.sparks.filter(s => (s.a += dt) < s.life);
    for (const s of this.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; }
  }
  // abrir la mano despues de tenerla cerrada = un disparo
  gesture(h, t) {
    const f = openness(h.pts), folded = f.slice(1).filter(v => v < .78).length, open = f.filter(v => v > .88).length;
    if (folded >= 3) { h.fold = (h.fold || 0) + 1; h.wide = 0; if (h.fold >= 2) h.armed = t; }
    else { h.fold = 0; if (open >= 3) h.wide = (h.wide || 0) + 1; else h.wide = 0; }
    if (h.armed && t - h.armed > 1500) h.armed = 0;
    if (h.armed && h.wide >= 2) { h.armed = 0; return true; }
    return false;
  }
  fire(h, t) { this.shots.push({ h, t, life: 850, kind: 'palm' }); }
  chest(t) { this.shots.push({ t, life: 1900, kind: 'chest' }); }
  part(a, b) { return ease(clamp((this.p - a) / (b - a))); }
  // ---- dibujo ----
  plate(x, pts, col = WHITE, line = 2) {
    let lo = 1e9, hi = -1e9; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    const g = x.createLinearGradient(0, lo, 0, hi); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
    x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.fillStyle = g; x.fill();
    x.lineJoin = 'round'; x.lineWidth = line; x.strokeStyle = '#0b1119'; x.stroke();
  }
  both(x, pts, col, line) { this.plate(x, pts, col, line); this.plate(x, pts.map(([a, b]) => [-a, b]), col, line); }
  glow(x, fn, w, col = GLOW) { x.strokeStyle = col; x.globalAlpha *= .3; x.lineWidth = w * 3; x.beginPath(); fn(); x.stroke(); x.globalAlpha /= .3; x.lineWidth = w; x.stroke(); }
  // cada pieza llega desde afuera, con borde de energia mientras encaja
  piece(x, k, from, draw) { if (k <= 0) return; x.save(); x.translate(from[0] * (1 - k), from[1] * (1 - k)); x.globalAlpha = Math.min(1, k * 1.6); draw(); x.restore(); }
  limb(x, a, b, wa, wb, k, col = WHITE) {
    const L = dist(a, b); if (L < 4) return; x.save(); x.translate(a.x, a.y); x.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    this.piece(x, k, [0, -wa * 3], () => {
      this.plate(x, [[0, -wa * .8], [L, -wb * .8], [L, wb * .8], [0, wa * .8]], DARK, 1.5);
      this.plate(x, [[L * .1, -wa], [L * .55, -wa * 1.06], [L * .9, -wb], [L * .84, wb], [L * .5, wa * 1.06], [L * .1, wa]], col, 2);
      this.plate(x, [[L * .2, -wa * .28], [L * .74, -wb * .24], [L * .8, 0], [L * .74, wb * .24], [L * .2, wa * .28]], DARK, 1.5);
      this.glow(x, () => { x.moveTo(L * .28, 0); x.lineTo(L * .68, 0); }, Math.max(1.5, wa * .09));
    }); x.restore();
  }
  hand(x, pts, k) {
    if (k <= 0) return; const s = palmSize(pts), c = palm(pts); x.save(); x.globalAlpha = Math.min(1, k * 1.5); x.lineCap = x.lineJoin = 'round';
    const w = s * .25 * (2 - k);
    for (const f of FINGERS) { x.strokeStyle = '#0f151d'; x.lineWidth = w; x.beginPath(); x.moveTo(pts[f[0]].x, pts[f[0]].y); for (const i of f.slice(1)) x.lineTo(pts[i].x, pts[i].y); x.stroke(); }
    x.fillStyle = '#1b2430'; x.strokeStyle = '#0f151d'; x.lineWidth = w; x.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, n) => x[n ? 'lineTo' : 'moveTo'](pts[i].x, pts[i].y)); x.closePath(); x.fill(); x.stroke();
    for (const f of FINGERS) for (let i = 0; i < 3; i++) { const a = pts[f[i]], b = pts[f[i + 1]], m = q => ({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q }), p = m(.26), q = m(.8); x.strokeStyle = i === 2 ? '#c3d2de' : '#eaf2f8'; x.lineWidth = w * .72; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(q.x, q.y); x.stroke(); }
    x.fillStyle = '#dbe6ee'; x.strokeStyle = '#0b1119'; x.lineWidth = 2; x.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, n) => x[n ? 'lineTo' : 'moveTo'](c.x + (pts[i].x - c.x) * .86, c.y + (pts[i].y - c.y) * .86)); x.closePath(); x.fill(); x.stroke();
    this.core(x, c.x, c.y, s * .24, 1); x.restore();
  }
  core(x, cx, cy, r, power) { // rombo de energia
    const d = (q, fill) => { x.beginPath(); x.moveTo(cx, cy - q); x.lineTo(cx + q * .86, cy); x.lineTo(cx, cy + q); x.lineTo(cx - q * .86, cy); x.closePath(); x.fillStyle = fill; x.fill(); };
    d(r * 1.35, '#10161f'); d(r * 1.1, COPPER[0]); d(r * .92, '#10161f'); const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, '#fff'); g.addColorStop(.45, GLOW); g.addColorStop(1, '#0a7f86'); d(r * .78 * power, g);
  }
  torso(x, a, b, hips) {
    const u = dist(a, b) / 2, c = mid(a, b), k = this.part(.3, .62), s = this.part(.45, .7); if (u < 8) return;
    x.save(); x.translate(c.x, c.y); x.rotate(Math.atan2(b.y - a.y, b.x - a.x)); x.scale(u, u); const w = 2 / u, H = hips ? clamp(hips / u, 1.9, 3.6) : 2.7;
    this.piece(x, k, [0, 1.4], () => {
      this.plate(x, [[-.98, -.12], [-.4, -.3], [.4, -.3], [.98, -.12], [.9, .9], [.72, H], [-.72, H], [-.9, .9]], DARK, w);
      for (let i = 0; i < 3; i++) { const y = 1.12 + i * (H - 1.15) / 3, h = (H - 1.15) / 3 - .07; this.both(x, [[.05, y + .06], [.62 - i * .03, y - .04], [.58 - i * .03, y + h - .06], [.05, y + h]], WHITE, w); }
      this.both(x, [[.66, 1.02], [.88, .92], [.76, H - .1], [.62, H - .1]], COPPER, w);
      this.both(x, [[.06, -.06], [.42, -.24], [.94, -.06], [.92, .62], [.6, .98], [.3, .86], [.06, .62]], WHITE, w);
      this.both(x, [[.44, -.12], [.82, .02], [.8, .22], [.5, .1]], COPPER, w * .7);
      x.lineCap = 'round'; for (const m of [-1, 1]) this.glow(x, () => { x.moveTo(m * .34, .72); x.lineTo(m * .6, .82); x.lineTo(m * .82, .54); }, .022);
      this.core(x, 0, .34, .25, .9 + .1 * Math.sin(performance.now() / 400));
    });
    this.pads = () => { x.save(); x.translate(c.x, c.y); x.rotate(Math.atan2(b.y - a.y, b.x - a.x)); x.scale(u, u); for (const m of [-1, 1]) this.piece(x, s, [m * 1.5, -.6], () => {
      const q = pts => pts.map(([X, Y]) => [m * X, Y]);
      this.plate(x, q([[.72, -.3], [1.12, -.42], [1.44, -.16], [1.46, .3], [1.16, .5], [.86, .3]]), WHITE, w); this.plate(x, q([[.98, -.4], [1.5, -.62], [1.4, -.14], [1.1, -.1]]), COPPER, w);
      this.glow(x, () => { x.moveTo(m * .98, .24); x.lineTo(m * 1.18, .34); x.lineTo(m * 1.36, .2); }, .022);
    }); x.restore(); };
    x.restore();
  }
  head(x, P) {
    const k = this.part(.66, .9), l = P[7], r = P[8], eye = mid(P[2], P[5]), mouth = mid(P[9], P[10]); if (k <= 0) return;
    let ex = P[2].x - P[5].x, ey = P[2].y - P[5].y; if (ex < 0) { ex = -ex; ey = -ey; } const rot = Math.atan2(ey, ex), u = Math.max(dist(l, r), dist(eye, mouth) * 2) * .56; if (u < 6) return;
    const ear = mid(l, r), yaw = clamp(((P[0].x - ear.x) * Math.cos(rot) + (P[0].y - ear.y) * Math.sin(rot)) / u, -1, 1), sh = yaw * .42;
    x.save(); x.translate((eye.x + ear.x) / 2, (eye.y + ear.y) / 2); x.rotate(rot); x.scale(u, u); const w = 2 / u, near = pts => pts.map(([a, b]) => [a + sh * (1 - Math.abs(a) * .55), b]);
    this.piece(x, k, [0, -1.6], () => {
      // aletas hacia atras
      this.both(x, [[1.0, -.5], [1.32, -1.02], [1.24, -.1], [1.06, .34]], COPPER, w);
      // casco con hueco para la cara
      const out = [[0, -1.52], [.5, -1.42], [.92, -1.02], [1.1, -.35], [1.06, .4], [.82, 1.02], [.42, 1.5], [-.42, 1.5], [-.82, 1.02], [-1.06, .4], [-1.1, -.35], [-.92, -1.02], [-.5, -1.42]], hole = near([[0, -.62], [.62, -.56], [.8, -.05], [.7, .72], [.34, 1.22], [-.34, 1.22], [-.7, .72], [-.8, -.05], [-.62, -.56]]);
      const g = x.createLinearGradient(0, -1.5, 0, 1.5); g.addColorStop(0, '#f7fbff'); g.addColorStop(.6, '#b9c9d6'); g.addColorStop(1, '#6d7f90');
      x.beginPath(); for (const L of [out, hole]) { L.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); } x.fillStyle = g; x.fill('evenodd'); x.lineWidth = w; x.lineJoin = 'round'; x.strokeStyle = '#0b1119'; x.stroke();
      this.both(x, [[.88, -.3], [1.06, -.2], [1.02, .42], [.86, .62]], DARK, w);
      // la mascara sube y se recoge sobre la frente
      const o = this.mask; x.save(); x.translate(0, -1.12 * o); x.scale(1 - .06 * o, 1 - .62 * o);
      this.plate(x, near([[0, -.72], [.66, -.64], [.86, -.05], [.74, .76], [.38, 1.3], [-.38, 1.3], [-.74, .76], [-.86, -.05], [-.66, -.64]]), WHITE, w);
      this.plate(x, near([[0, -1.0], [.17, -.68], [.1, -.3], [0, -.16], [-.1, -.3], [-.17, -.68]]), COPPER, w);
      this.plate(x, near([[-.24, .5], [.24, .5], [.36, 1.02], [.2, 1.22], [-.2, 1.22], [-.36, 1.02]]), DARK, w); // respirador
      x.lineCap = 'round'; for (const y of [.68, .84, 1]) this.glow(x, () => { const q = near([[-.13, y], [.13, y]]); x.moveTo(...q[0]); x.lineTo(...q[1]); }, .018, VIOLET);
      for (const m of [-1, 1]) { x.beginPath(); near([[m * .46, .3], [m * .7, .14], [m * .62, .66], [m * .42, .9]]).forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.strokeStyle = 'rgba(11,17,25,.55)'; x.lineWidth = w; x.stroke(); }
      // visor de una sola banda
      const lit = k > .95 ? 1 - o * .75 : .15, vis = near([[-.78, -.2], [-.3, .02], [0, .1], [.3, .02], [.78, -.2], [.7, .14], [.26, .3], [0, .34], [-.26, .3], [-.7, .14]]);
      this.plate(x, vis, ['#0d1a24', '#0d1a24'], w * 1.6); x.save(); x.globalAlpha *= lit; this.plate(x, vis.map(([a, b]) => [a * .95, b * .8 + .02]), ['#e9fffb', GLOW], w * .5); x.restore();
      x.restore();
    }); x.restore();
  }
  draw(x, W, H, t, hands) {
    x.clearRect(0, 0, W, H); if (!this.active) return; const P = this.body, fresh = P && t - this.seen < 900, ok = i => P[i].v > .45; this.pads = null; this.center = null;
    if (fresh) {
      const flip = P[11].x > P[12].x, L = flip ? 12 : 11, R = flip ? 11 : 12, out = (p, q) => ({ x: p.x + (p.x - q.x) * .06, y: p.y + (p.y - q.y) * .06 }), a = out(P[L], P[R]), b = out(P[R], P[L]), u = dist(a, b) / 2;
      if (ok(11) && ok(12)) {
        const c = mid(a, b), A = Math.atan2(b.y - a.y, b.x - a.x), hips = ok(23) && ok(24) ? dist(c, mid(P[23], P[24])) : 0; this.torso(x, a, b, hips);
        this.center = { x: c.x - Math.sin(A) * u * .34, y: c.y + Math.cos(A) * u * .34, r: u * .25 };
        const lip = mid(P[9], P[10]), brow = mid(P[2], P[5]), neck = { x: lip.x + (lip.x - brow.x) * .75, y: Math.min(c.y - u * .12, lip.y + (lip.y - brow.y) * .75) }, k = this.part(.55, .75); if (k > 0) { x.save(); x.globalAlpha = k; this.plate(x, [[neck.x - u * .34, neck.y], [neck.x + u * .34, neck.y], [c.x + u * .46, c.y - u * .08], [c.x - u * .46, c.y - u * .08]], DARK, 2); x.restore(); }
      }
      if (P[0].v > .5) this.head(x, P);
      for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) { if (!ok(s) || !ok(e)) continue; this.limb(x, P[s], P[e], u * .29, u * .25, this.part(.2, .45));
        if (ok(w)) { let q = P[w], near = hands.map(h => h.pts[0]).sort((m, n) => dist(m, q) - dist(n, q))[0]; if (near && dist(near, q) < u * .9) q = near; this.limb(x, P[e], q, u * .27, u * .2, this.part(.1, .35)); } }
      this.pads?.();
    }
    for (const h of hands) this.hand(x, h.pts, this.part(0, .2));
  }
  beams(x, W, H, t, lite) {
    if (!this.shots.length && !this.sparks.length) return; x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    for (const s of this.shots) {
      const chest = s.kind === 'chest', src = chest ? this.center : s.h?.pts && palm(s.h.pts); if (src) { s.x = src.x; s.y = src.y; s.r = chest ? src.r : palmSize(s.h.pts) * .26; } if (s.x === undefined) continue;
      const age = t - s.t, charge = chest ? 600 : 170, end = s.life, on = clamp((age - charge) / 90), fade = clamp((end - age) / 260), f = on * fade;
      if (age < charge) { const q = age / charge; x.globalAlpha = q; this.flare(x, s.x, s.y, s.r * (1 + 3 * q)); x.strokeStyle = GLOW; x.lineWidth = 2; x.beginPath(); x.arc(s.x, s.y, s.r * (5 - 4 * q), 0, 7); x.stroke(); continue; }
      if (!s.aim) { // sale hacia la camara y un poco hacia donde apunta la palma
        let dx = 0, dy = 0; if (!chest && this.center) { dx = s.x - this.center.x; dy = s.y - this.center.y; } else if (!chest) { dx = s.x - W / 2; dy = s.y - H / 2; } const n = Math.hypot(dx, dy) || 1; s.aim = chest ? { x: 0, y: H * .5 } : { x: dx / n * W * .5, y: dy / n * W * .5 };
        for (let i = 0; i < (lite ? 14 : 30); i++) { const a = Math.random() * 6.3, v = .15 + Math.random() * .6; this.sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * v + s.aim.x / W * .5, vy: Math.sin(a) * v + s.aim.y / W * .5, a: 0, life: 250 + Math.random() * 450 }); }
      }
      const ex = s.x + s.aim.x * on, ey = s.y + s.aim.y * on, A = Math.atan2(s.aim.y, s.aim.x) + Math.PI / 2, wob = 1 + .07 * Math.sin(t / 17), cone = (r0, r1, col, al) => { x.globalAlpha = al * f; x.fillStyle = col; const c = Math.cos(A), n = Math.sin(A); r1 *= wob; x.beginPath(); x.moveTo(s.x - c * r0, s.y - n * r0); x.arc(ex, ey, r1, A + Math.PI, A + 2 * Math.PI); x.lineTo(s.x + c * r0, s.y + n * r0); x.closePath(); x.fill(); };
      const R = s.r; cone(R * 1.6, R * 5.2, VIOLET, .16); cone(R * 1.1, R * 3.8, GLOW, .3); cone(R * .6, R * 2.3, '#eafffc', .8);
      for (let i = 0; i < 2; i++) { const q = clamp((age - charge - i * 110) / 420); if (q <= 0 || q >= 1) continue; x.globalAlpha = (1 - q) * .8; x.strokeStyle = GLOW; x.lineWidth = 5 * (1 - q) + 1; x.beginPath(); x.arc(s.x, s.y, R * (1.5 + 8 * q), 0, 7); x.stroke(); }
      x.globalAlpha = f; this.flare(x, s.x, s.y, R * 4.5 * wob);
    }
    x.strokeStyle = '#bffff6'; x.lineWidth = 2; for (const s of this.sparks) { x.globalAlpha = 1 - s.a / s.life; x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - s.vx * 28, s.y - s.vy * 28); x.stroke(); }
    x.restore();
  }
  flare(x, cx, cy, r) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(63,245,224,.9)'); g.addColorStop(1, 'rgba(63,245,224,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
}
