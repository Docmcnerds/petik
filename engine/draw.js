import { clamp, ease, lerp, outroLen, rnd, toSrc, total } from './time.js';
import { HOOKS, BEHIND, CAPS, fontCss } from './presets.js';
import { capStyle, drawCaption, drawTitle, glyphs, pageAt, pages, quoteMark, rr } from './text.js';
import { Grade, luts } from './grade.js';
import { cutout, loadPerson, personFailed, personReady } from './person.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// Potong gambar agar menutup kotak tujuan, berpusat di (cx, cy) dengan zoom z
export function cover(x, im, iw, ih, cx, cy, z, dx, dy, dw, dh) {
  const k = Math.max(dw / iw, dh / ih) * Math.max(1, z), sw = dw / k, sh = dh / k;
  const sx = clamp(cx * iw - sw / 2, 0, Math.max(0, iw - sw)), sy = clamp(cy * ih - sh / 2, 0, Math.max(0, ih - sh));
  x.drawImage(im, sx, sy, Math.min(sw, iw), Math.min(sh, ih), dx, dy, dw, dh);
}
export function contain(iw, ih, W, H, z = 1) { const k = Math.min(W / iw, H / ih) * z; return { w: iw * k, h: ih * k, x: (W - iw * k) / 2, y: (H - ih * k) / 2 }; }
export function camAt(keys, t) {
  if (!keys?.length) return { x: .5, y: .45, z: 1 };
  let i = keys.length - 1; while (i > 0 && keys[i].t > t) i--;
  const a = keys[i], b = keys[i + 1], v = k => ({ x: k.x, y: k.y, z: k.z || 1 });
  if (!b || b.cut || t <= a.t) return v(a);
  const q = ease.io(clamp((t - a.t) / Math.max(.01, b.t - a.t)));
  return { x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q), z: lerp(a.z || 1, b.z || 1, q) };
}
const sentCache = new WeakMap();
function sentences(clip) {
  let v = sentCache.get(clip.words);
  if (!v) { v = []; let s = null; clip.words.forEach((w, i) => { s ??= w.s; const n = clip.words[i + 1]; if (!n || /[.!?…]$/.test(w.w) || n.s - w.e > .5 || w.e - s > 5) { v.push(s); s = null; } }); sentCache.set(clip.words, v); }
  return v;
}
function camera(clip, src, seg, presets) {
  const c = clip.cam || {}, a = c.amount ?? .12; let z = 1, x = 0, y = 0;
  const idx = () => { const s = sentences(clip); let i = 0; while (i < s.length && s[i] <= src + .02) i++; return { i, at: s[i - 1] ?? clip.segs[seg.i].s, next: s[i] ?? clip.segs[seg.i].e }; };
  if (c.style === 'punch') { const { i, at } = idx(); z = i % 2 ? 1 : 1 + a; if (src - at < .12) z = lerp(i % 2 ? 1 + a : 1, z, ease.out((src - at) / .12)); }
  if (c.style === 'slow') { const { at, next } = idx(); z = 1 + a * ease.io(clamp((src - at) / Math.max(1.5, next - at))); }
  if (c.style === 'pulse') for (const w of clip.words) if (src >= w.s && src < w.s + .7 && (w.st?.em || /\d/.test(w.w) || w.w.length > 8)) z = 1 + a * ease.out(clamp((src - w.s) / .12)) * (1 - ease.io(clamp((src - w.s - .3) / .4)));
  if (c.style === 'sway') { z = 1 + a * .5; x = Math.sin(src * .7) * a * .12; y = Math.cos(src * .53) * a * .08; }
  if (c.style === 'hand') { z = 1 + a * .6; x = (Math.sin(src * 1.9) + Math.sin(src * 3.1) * .5) * a * .05; y = (Math.cos(src * 2.3) + Math.sin(src * 4.1) * .4) * a * .05; }
  if (c.style === 'follow') { const st = capStyle(clip.cap, presets), p = pageAt(pages(clip, st), src); z = 1 + a * (p ? .6 + .4 * ease.out(clamp((src - p.s) / .3)) : .6); if (p) { let i = 0; while (i < p.words.length - 1 && p.words[i + 1].s <= src) i++; x = (i / Math.max(1, p.words.length - 1) - .5) * a * .25; } }
  for (const k of c.keys || []) if (src >= k.s && src < k.e) { const p = Math.min(ease.io(clamp((src - k.s) / .35)), ease.io(clamp((k.e - src) / .35))); z *= lerp(1, k.z || 1.4, p); x += ((k.x ?? .5) - .5) * p; y += ((k.y ?? .5) - .5) * p; }
  return { z, x, y };
}

export class Renderer {
  constructor(W, H) { this.grade = new Grade(); this.key = new Grade(); this.resize(W, H); }
  // Latar kabur: diperkecil dengan perataan, lalu diperbesar bertahap supaya halus tanpa kotak-kotak
  soft(im) { const step = (c, a, n) => { const t = c.getContext('2d'); t.imageSmoothingEnabled = true; t.imageSmoothingQuality = 'high'; t.drawImage(a, 0, 0, n, n); return c; }; let p = this.tiny; step(p, im, 48); for (const c of this.softs) p = step(c, p, c.width); return p; }
  resize(W, H) { if (this.W === W && this.H === H) return; this.cut2 = mk(W, H); this.W = W; this.H = H; this.base = mk(W, H); this.prev = mk(W, H); this.cut = mk(W, H); this.tiny = mk(48, 48); this.softs = [mk(96, 96), mk(192, 192), mk(384, 384)]; this.lay = mk(W, H); this.key2 = mk(2, 2); this.seg = null; this.hasPrev = false; }
  reset() { this.seg = null; this.hasPrev = false; }

  layout(x, W, H, clip, im, iw, ih, src, cam) {
    const L = clip.layout, k = camAt(L.keys, src), z = cam.z * k.z, cx = k.x + cam.x, cy = k.y + cam.y, bg = L.bg || '#12312B';
    const blurBg = (dim = .35) => { const sf = this.soft(im); x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; const kk = Math.max(W / iw, H / ih) * 1.15, w = iw * kk, h = ih * kk; x.drawImage(sf, (W - w) / 2, (H - h) / 2, w, h); x.fillStyle = `rgba(0,0,0,${dim})`; x.fillRect(0, 0, W, H); x.restore(); };
    switch (L.mode) {
      case 'blur': { blurBg(); const b = contain(iw, ih, W, H, L.zoom || 1); x.save(); x.beginPath(); x.rect(Math.max(0, b.x), Math.max(0, b.y), Math.min(W, b.w), Math.min(H, b.h)); x.clip(); cover(x, im, iw, ih, .5 + cam.x, .5 + cam.y, cam.z, b.x, b.y, b.w, b.h); x.restore(); break; }
      case 'fit': { x.fillStyle = bg; x.fillRect(0, 0, W, H); const b = contain(iw, ih, W, H, L.zoom || 1); cover(x, im, iw, ih, .5 + cam.x, .5 + cam.y, cam.z, b.x, b.y, b.w, b.h); break; }
      case 'box': { if (L.bgBlur) blurBg(.45); else { x.fillStyle = bg; x.fillRect(0, 0, W, H); } const s = Math.min(W, H) * .88, h = Math.min(s, H * .8); x.save(); rr(x, (W - s) / 2, (H - h) / 2 - H * .02, s, h, (L.radius ?? 28) * W / 1080); x.clip(); cover(x, im, iw, ih, cx, cy, z, (W - s) / 2, (H - h) / 2 - H * .02, s, h); x.restore(); break; }
      case 'split': case 'gaming': {
        const a = L.a, b = L.b, wide = W > H, g = (L.gap ?? 0) * W / 1080, r = L.mode === 'gaming' ? L.ratioG ?? .36 : L.ratio ?? .5; x.fillStyle = L.bg || '#000'; x.fillRect(0, 0, W, H);
        const fl = L.mode === 'gaming' && L.flip, S = wide ? W : H, sa = S * r - g / 2, sb = S * (1 - r) - g / 2, pa = fl ? S * (1 - r) + g / 2 : 0, pb = fl ? 0 : S * r + g / 2;
        for (const [q, at, d] of [[a, pa, sa], [b, pb, sb]]) wide ? cover(x, im, iw, ih, q.x + cam.x, q.y, q.z * cam.z, at, 0, d, H) : cover(x, im, iw, ih, q.x + cam.x, q.y, q.z * cam.z, 0, at, W, d);
        break;
      }
      case 'frame': this.frameUi(x, W, H, clip, (a, b, w, h, r) => { x.save(); rr(x, a, b, w, h, r); x.clip(); cover(x, im, iw, ih, cx, cy, z, a, b, w, h); x.restore(); }, blurBg, src); break;
      default: cover(x, im, iw, ih, cx, cy, z, 0, 0, W, H);
    }
  }
  frameUi(x, W, H, clip, put, blurBg, t) {
    const L = clip.layout, u = Math.min(W, H) / 1080, w = 940 * u, a = (W - w) / 2, b = this.brand || {}, name = b.name || 'Namamu', handle = (b.handle || 'akunmu').replace(/^@?/, '@');
    x.save(); x.textBaseline = 'middle'; const txt = (s, X, Y, z, c, f = 'Figtree') => { x.font = fontCss(f, z * u); x.fillStyle = c; x.fillText(s, X, Y); };
    if (L.frame === 'rec') {
      put(0, 0, W, H, 0); x.strokeStyle = '#fff'; x.lineWidth = 5 * u; const m = 54 * u, l = 90 * u;
      for (const [X, Y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) { x.beginPath(); x.moveTo(X + l * sx, Y); x.lineTo(X, Y); x.lineTo(X, Y + l * sy); x.stroke(); }
      if (t % 1 < .6) { x.fillStyle = '#FF3B30'; x.beginPath(); x.arc(m + 50 * u, m + 56 * u, 14 * u, 0, 7); x.fill(); } txt('REC', m + 78 * u, m + 58 * u, 36, '#fff', 'Space Grotesk'); const s = Math.floor(t), p = n => String(n).padStart(2, '0'); x.textAlign = 'right'; txt(`${p(s / 60 | 0)}:${p(s % 60)}`, W - m - 30 * u, m + 58 * u, 36, '#fff', 'Space Grotesk');
    } else if (L.frame === 'browser') {
      blurBg(.5); const h = Math.min(H * .62, w * .95), y = (H - h) / 2 - H * .03; x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 50 * u; x.fillStyle = '#F2F5F3'; rr(x, a, y, w, h, 26 * u); x.fill(); x.shadowColor = 'transparent';
      ['#F0567A', '#F2B84B', '#2F8F6B'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(a + (40 + i * 34) * u, y + 40 * u, 11 * u, 0, 7); x.fill(); }); x.fillStyle = '#DFE7E2'; rr(x, a + 160 * u, y + 16 * u, w - 200 * u, 48 * u, 24 * u); x.fill(); txt(handle.slice(1) + '.id', a + 186 * u, y + 41 * u, 26, '#51635B'); put(a + 12 * u, y + 80 * u, w - 24 * u, h - 92 * u, 16 * u);
    } else if (L.frame === 'phone') {
      blurBg(.45); const h = H * .8, pw = Math.min(W * .8, h * .5), y = (H - h) / 2, X = (W - pw) / 2; x.fillStyle = '#0D1512'; rr(x, X - 16 * u, y - 16 * u, pw + 32 * u, h + 32 * u, 84 * u); x.fill(); put(X, y, pw, h, 68 * u); x.fillStyle = '#0D1512'; rr(x, W / 2 - 70 * u, y + 18 * u, 140 * u, 34 * u, 17 * u); x.fill();
    } else if (L.frame === 'chat') {
      blurBg(.5); const h = w * .86, y = (H - h) / 2; x.fillStyle = '#FFFFFF'; rr(x, a, y - 100 * u, w, h + 120 * u, 44 * u); x.fill(); x.beginPath(); x.moveTo(a + 60 * u, y + h + 16 * u); x.lineTo(a + 20 * u, y + h + 80 * u); x.lineTo(a + 150 * u, y + h + 16 * u); x.fill(); txt(name, a + 36 * u, y - 48 * u, 40, '#E5396B'); put(a + 20 * u, y, w - 40 * u, h, 30 * u);
    } else {
      x.fillStyle = L.bg || '#12312B'; x.fillRect(0, 0, W, H); const h = Math.min(H * .54, w), y = (H - h) / 2 - H * .02; x.fillStyle = '#FFFFFF'; rr(x, a, y - 130 * u, w, h + 250 * u, 40 * u); x.fill(); x.fillStyle = b.color || '#F0567A'; x.beginPath(); x.arc(a + 76 * u, y - 64 * u, 40 * u, 0, 7); x.fill(); quoteMark(x, a + 76 * u, y - 64 * u, 44 * u, '#fff');
      txt(name, a + 136 * u, y - 82 * u, 36, '#15211D'); txt(handle, a + 136 * u, y - 42 * u, 28, '#6B7C74'); put(a + 24 * u, y, w - 48 * u, h, 24 * u);
      x.strokeStyle = '#15211D'; x.lineWidth = 5 * u; x.lineJoin = 'round'; const Y = y + h + 62 * u; x.beginPath(); x.moveTo(a + 70 * u, Y + 22 * u); x.bezierCurveTo(a + 10 * u, Y - 14 * u, a + 48 * u, Y - 46 * u, a + 70 * u, Y - 14 * u); x.bezierCurveTo(a + 92 * u, Y - 46 * u, a + 130 * u, Y - 14 * u, a + 70 * u, Y + 22 * u); x.stroke(); rr(x, a + 150 * u, Y - 28 * u, 54 * u, 42 * u, 14 * u); x.stroke(); x.beginPath(); x.moveTo(a + 236 * u, Y - 26 * u); x.lineTo(a + 288 * u, Y - 6 * u); x.lineTo(a + 236 * u, Y + 18 * u); x.closePath(); x.stroke();
    }
    x.restore();
  }

  transition(x, W, H, type, q) {
    const A = this.prev, e = ease.io(q), o = ease.out(q); x.save();
    const im = (c, X = 0, Y = 0) => x.drawImage(c, X, Y); const B = this.lay, bx = B.getContext('2d'); bx.globalCompositeOperation = 'copy'; bx.drawImage(this.base, 0, 0); bx.globalCompositeOperation = 'source-over';
    const zoom = (c, s, a = 1, r = 0) => { x.save(); x.globalAlpha = a; x.translate(W / 2, H / 2); x.rotate(r); x.scale(s, s); x.drawImage(c, -W / 2, -H / 2); x.restore(); };
    const reveal = f => { im(A); x.beginPath(); f(); x.clip(); im(B); };
    switch (type) {
      case 'fade': im(A); x.globalAlpha = e; im(B); break;
      case 'black': case 'flash': im(q < .5 ? A : B); x.globalAlpha = 1 - Math.abs(q - .5) * 2; x.fillStyle = type === 'black' ? '#000' : '#fff'; x.fillRect(0, 0, W, H); break;
      case 'left': im(A, -W * e); im(B, W * (1 - e)); break; case 'right': im(A, W * e); im(B, -W * (1 - e)); break;
      case 'up': im(A, 0, -H * e); im(B, 0, H * (1 - e)); break; case 'down': im(A, 0, H * e); im(B, 0, -H * (1 - e)); break;
      case 'whip': { const n = 6; for (let i = 0; i < n; i++) { x.globalAlpha = 1 / (i + 1); const d = Math.sin(q * Math.PI) * W * .05 * i; im(A, -W * 1.05 * o - d); im(B, W * 1.05 * (1 - o) - d); } break; }
      case 'zoomIn': zoom(B, 1); zoom(A, 1 + 1.6 * e, 1 - clamp(q * 1.6)); break;
      case 'zoomOut': zoom(B, 1.7 - .7 * o); zoom(A, 1 - .3 * e, 1 - clamp(q * 1.8)); break;
      case 'spin': if (q < .5) zoom(A, 1 + 2 * e, 1, e * 1.6); else zoom(B, 1 + 2 * (1 - e), 1, -(1 - e) * 1.6); break;
      case 'wipe': reveal(() => x.rect(0, 0, W * e, H)); break; case 'wipeUp': reveal(() => x.rect(0, H * (1 - e), W, H * e)); break;
      case 'diag': reveal(() => { const d = (W + H) * e; x.moveTo(0, 0); x.lineTo(d, 0); x.lineTo(d - H, H); x.lineTo(-H, H); x.closePath(); }); break;
      case 'circle': reveal(() => x.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * e + .1, 0, 7)); break;
      case 'blinds': reveal(() => { const n = 9; for (let i = 0; i < n; i++) x.rect(0, H / n * i, W, H / n * e); }); break;
      case 'door': im(B); x.drawImage(A, 0, 0, W / 2, H, -W / 2 * e, 0, W / 2, H); x.drawImage(A, W / 2, 0, W / 2, H, W / 2 + W / 2 * e, 0, W / 2, H); break;
      case 'split': im(B); x.drawImage(A, 0, 0, W, H / 2, W * e, 0, W, H / 2); x.drawImage(A, 0, H / 2, W, H / 2, -W * e, H / 2, W, H / 2); break;
      case 'glitch': { const n = 14, f = Math.floor(q * 9); for (let i = 0; i < n; i++) { const c = rnd(i + f * 31) < q ? B : A, d = (rnd(i * 7 + f) - .5) * W * .22 * Math.sin(q * Math.PI); x.drawImage(c, 0, H / n * i, W, H / n + 1, d, H / n * i, W, H / n + 1); } break; }
      case 'shake': { const k = 1 - o, f = Math.floor(q * 12); zoom(B, 1 + .14 * k); im(B, (rnd(f) - .5) * W * .07 * k, (rnd(f + 50) - .5) * H * .04 * k); break; }
      case 'pixel': { const s = Math.max(4, Math.round(W / (4 + 90 * Math.sin(q * Math.PI)))), h = Math.round(s * H / W), t = this.key2; t.width = s; t.height = h; t.getContext('2d').drawImage(q < .5 ? A : B, 0, 0, s, h); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, W, H); break; }
      case 'stretch': im(B); if (q < .7) { const k = ease.in(q / .7); x.drawImage(A, 0, -H * k * .2, W, H * (1 + k * 3)); x.globalAlpha = k; im(B); } break;
      case 'card': im(A); x.fillStyle = `rgba(0,0,0,${.5 * e})`; x.fillRect(0, 0, W, H); x.translate(W / 2, H * (1.55 - .55 * o) - 0); x.rotate((1 - o) * .16); x.drawImage(B, -W / 2, -H / 2); break;
      case 'burn': { im(q < .5 ? A : B); const k = Math.sin(q * Math.PI), g = x.createRadialGradient(W * (.2 + q * .7), H * .3, 0, W * (.2 + q * .7), H * .3, H * .9); g.addColorStop(0, `rgba(255,244,200,${k})`); g.addColorStop(.35, `rgba(255,140,40,${k * .85})`); g.addColorStop(1, 'rgba(180,20,0,0)'); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(0, 0, W, H); break; }
      default: im(B);
    }
    x.restore();
  }

  broll(x, W, H, clip, src, env, back = false) {
    let full = false;
    for (const b of clip.broll) {
      if (src < b.s || src >= b.e || (b.mode === 'behind') !== back) continue;
      const a = env.asset(b.asset, src - b.s + (b.offset || 0), b); if (!a?.im) continue;
      let im = a.im, iw = a.w, ih = a.h;
      if (b.chroma?.on) { const k = Math.min(1, 1080 / Math.max(iw, ih)); const w = Math.round(iw * k), h = Math.round(ih * k); if (this.key2.width !== w || this.key2.height !== h) { this.key2.width = w; this.key2.height = h; } this.key2.getContext('2d').clearRect(0, 0, w, h); this.key2.getContext('2d').drawImage(im, 0, 0, w, h); const o = this.key.chroma(this.key2, w, h, b.chroma.color, b.chroma.tol); if (o) { im = o; iw = w; ih = h; } }
      const d = b.e - b.s, p = src - b.s, q = clamp(p / .35), z = clamp((b.e - src) / .25), u = Math.min(W, H) / 1080; let R;
      if (b.mode === 'top') R = [0, 0, W, H / 2, 0]; else if (b.mode === 'bottom') R = [0, H / 2, W, H / 2, 0];
      else if (b.mode === 'card') { const w = W * .82, h = Math.min(H * .5, w / (iw / ih)); R = [(W - w) / 2, H * (b.y ?? .4) - h / 2, w, h, 36 * u]; }
      else if (b.mode === 'pip') { const w = Math.min(W, H) * .42, h = w * clamp(ih / iw, .56, 1.5); R = [W - w - 48 * u, H * .12, w, h, 28 * u]; }
      else { R = [0, 0, W, H, 0]; if (!b.chroma?.on && b.anim !== 'none' ? q >= 1 && z >= 1 : !b.chroma?.on) full = true; }
      const [X, Y, w, h, r] = R; x.save(); let al = 1, tx = 0, ty = 0, s = 1, sx = 1, rot = 0; const e = ease.out(q);
      switch (b.anim) {
        case 'fade': al = q * z; break; case 'slideUp': ty = (1 - e) * H * .9; al = z; break; case 'slideLeft': tx = (1 - e) * W; al = z; break; case 'zoom': s = 1.35 - .35 * e; al = q * z; break;
        case 'pop': s = Math.max(.01, ease.back(q)); al = clamp(q * 3) * z; break; case 'flip': sx = Math.max(.01, e); al = z; break; case 'drop': ty = -(1 - ease.bounce(q)) * H * .6; al = z; break;
        case 'wipe': x.beginPath(); x.rect(X, Y, w * e, h); x.clip(); al = z; break; case 'circle': x.beginPath(); x.arc(X + w / 2, Y + h / 2, Math.hypot(w, h) / 2 * e + .1, 0, 7); x.clip(); al = z; break;
      }
      x.globalAlpha = al; x.translate(X + w / 2 + tx, Y + h / 2 + ty); x.rotate(rot); x.scale(s * sx, s); x.translate(-X - w / 2, -Y - h / 2);
      if (r) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 40 * u; x.fillStyle = '#fff'; rr(x, X, Y, w, h, r); if (!b.chroma?.on) x.fill(); x.shadowColor = 'transparent'; rr(x, X, Y, w, h, r); x.clip(); }
      const kb = b.ken ? 1.02 + .1 * clamp(p / d) : 1;
      if (b.chroma?.on) { const c = contain(iw, ih, w, h, b.scale || 1); x.drawImage(im, X + c.x, Y + h - c.h, c.w, c.h); } else cover(x, im, iw, ih, .5, .5, kb, X, Y, w, h);
      x.restore();
    }
    return full;
  }

  behind(x, W, H, clip, src, presets) {
    const B = clip.behind, ps = BEHIND[B.preset] || BEHIND.raksasa, u = Math.min(W, H) / 1080 * (B.scale || 1); let text = B.text, pin = 1, i = 0;
    if (!text) { const st = capStyle({ ...clip.cap, max: 2, emoji: false }), pg = pageAt(this.bp?.w === clip.words && this.bp.g === clip.segs ? this.bp.v : (this.bp = { w: clip.words, g: clip.segs, v: pages({ words: clip.words.map(w => ({ ...w })), segs: clip.segs }, st) }).v, src); if (!pg) return; text = pg.words.map(w => w.w.replace(/[.,!?;:"]+$/g, '')).join(' '); pin = clamp((src - pg.s) / .28); i = pg.i; }
    if (ps.upper) text = text.toUpperCase();
    x.save(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; let fs = ps.size * u; const words = text.split(/\s+/).filter(Boolean).slice(0, 5);
    const o = { color: B.color || ps.color, stroke: B.color || ps.color, sw: ps.outline ? ps.outline * u : 0, outline: !!ps.outline, glow: ps.glow, shadow: 0 };
    if (ps.marquee) { x.font = fontCss(ps.font, fs); const s = words.join(' ') + '   ', w = Math.max(1, x.measureText(s).width); x.textAlign = 'left'; for (let r = 0; r < 3; r++) { const off = (src * 260 * u * (r % 2 ? -1 : 1) % w + w) % w; x.globalAlpha = r === 1 ? 1 : .45; for (let X = -off; X < W; X += w) { x.save(); x.translate(X, H * B.y + (r - 1) * fs * 1.05); glyphs(x, s, fs, o); x.restore(); } } x.restore(); return; }
    const lines = words.length > 1 && words.join(' ').length > 9 ? words.reduce((a, w) => { const l = a[a.length - 1]; if (l && (l + ' ' + w).length <= 9) a[a.length - 1] = l + ' ' + w; else a.push(w); return a; }, []) : [words.join(' ')];
    const e = ease.out(pin); let y = H * B.y;
    x.globalAlpha = clamp(pin * 2.5); x.translate(W / 2, y); if (ps.anim === 'up') x.translate(0, (1 - e) * 160 * u); if (ps.anim === 'left') x.translate((1 - e) * W * .4, 0); if (ps.anim === 'zoom') x.scale(1.4 - .4 * e, 1.4 - .4 * e); if (ps.anim === 'bounce') { const k = .5 + .5 * ease.spring(pin); x.scale(k, k); }
    const sizes = lines.map(l => { x.font = fontCss(ps.font, fs); return Math.min(fs * 1.25, fs * W * .94 / x.measureText(l).width); }); let at = -sizes.reduce((a, b) => a + b, 0) / 2 * .98;
    lines.forEach((l, k) => { const z = sizes[k]; at += z / 2 * .98; for (let r = (ps.repeat || 1) - 1; r >= 0; r--) { x.save(); x.translate(0, at + r * z * .3); x.globalAlpha *= r ? .28 : 1; x.font = fontCss(ps.font, z); glyphs(x, l, z, o); x.restore(); } at += z / 2 * .98; });
    x.restore();
  }

  card(x, W, H, c, src, brand) {
    const u = Math.min(W, H) / 1080 * (c.scale || 1), pin = clamp((src - c.s) / .4), out = clamp((c.e - src) / .25), e = ease.back(pin), acc = c.color || brand?.color || '#F0567A';
    x.save(); x.translate(W * c.x, H * c.y); x.scale(Math.max(.01, e), Math.max(.01, e)); x.globalAlpha = clamp(pin * 3) * out; x.textAlign = 'center'; x.textBaseline = 'middle'; let box;
    const f = (s, y, z, col, font = 'Bricolage Grotesque', max = 860) => { x.font = fontCss(font, z * u); const w = x.measureText(s).width, k = Math.min(1, max * u / w); x.font = fontCss(font, z * u * k); x.fillStyle = col; x.fillText(s, 0, y * u); return w * k; };
    const sh = () => { x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 40 * u; x.shadowOffsetY = 12 * u; }, fl = () => { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0; };
    if (c.type === 'number') { // angka menghitung naik
      const m = String(c.text).match(/^(.*?)(\d[\d.,]*)(.*)$/); let s = c.text;
      if (m) { const dot = /\.\d{3}/.test(m[2]), dec = !dot && /[.,]\d{1,2}$/.test(m[2]) ? m[2].split(/[.,]/)[1].length : 0, n = parseFloat(dot ? m[2].replace(/\./g, '') : m[2].replace(',', '.')), v = n * ease.out(clamp((src - c.s) / .9)); s = m[1] + (dec ? v.toFixed(dec).replace('.', ',') : dot ? Math.round(v).toLocaleString('id-ID') : String(Math.round(v))) + m[3]; }
      x.font = fontCss('Anton', 260 * u); const w = Math.max(360 * u, Math.min(900 * u, x.measureText(c.text).width + 120 * u)); box = [w, (c.sub ? 400 : 330) * u]; sh(); x.fillStyle = '#fff'; rr(x, -w / 2, -box[1] / 2, w, box[1], 44 * u); x.fill(); fl(); f(s, c.sub ? -40 : 6, 230, acc, 'Anton', w / u - 80); if (c.sub) f(c.sub, 132, 52, '#15211D', 'Figtree', w / u - 60);
    } else if (c.type === 'price') { x.rotate(-.05); x.font = fontCss('Anton', 130 * u); const w = Math.min(900 * u, Math.max(420 * u, x.measureText(c.text).width + 190 * u)); box = [w, (c.sub ? 270 : 210) * u]; sh(); x.fillStyle = acc; x.beginPath(); const h = box[1] / 2; x.moveTo(-w / 2, 0); x.lineTo(-w / 2 + 70 * u, -h); x.lineTo(w / 2, -h); x.lineTo(w / 2, h); x.lineTo(-w / 2 + 70 * u, h); x.closePath(); x.fill(); fl(); x.fillStyle = '#fff'; x.beginPath(); x.arc(-w / 2 + 62 * u, 0, 15 * u, 0, 7); x.fill(); x.translate(26 * u, 0); if (c.sub) f(c.sub, -78, 40, '#ffffffE0', 'Figtree', w / u - 190); f(c.text, c.sub ? 26 : 4, 124, '#fff', 'Anton', w / u - 170);
    } else if (c.type === 'cta') { const p = 1 + .035 * Math.sin(src * 6); x.scale(p, p); x.font = fontCss('Poppins', 58 * u); const w = Math.min(920 * u, x.measureText(c.text).width + 130 * u); box = [w, 130 * u]; sh(); x.fillStyle = acc; rr(x, -w / 2, -65 * u, w, 130 * u, 65 * u); x.fill(); fl(); f(c.text, 3, 56, '#fff', 'Poppins', w / u - 90);
    } else { x.font = fontCss('Instrument Serif', 84 * u); const words = c.text.split(' '), ls = []; let l = ''; for (const w of words) { if (l && x.measureText(l + ' ' + w).width > 740 * u) { ls.push(l); l = w; } else l = l ? l + ' ' + w : w; } ls.push(l); const h = (ls.length * 92 + (c.sub ? 210 : 140)) * u; box = [900 * u, h]; sh(); x.fillStyle = '#12312B'; rr(x, -450 * u, -h / 2, 900 * u, h, 40 * u); x.fill(); fl(); quoteMark(x, -350 * u, -h / 2, 100 * u, acc); ls.forEach((s, i) => { x.font = fontCss('Instrument Serif', 84 * u); x.fillStyle = '#fff'; x.fillText(s, 0, -h / 2 + (110 + i * 92) * u); }); if (c.sub) f(c.sub, h / 2 / u - 58, 42, '#B9D3C7', 'Figtree', 760); }
    x.restore(); return { x: W * c.x - box[0] / 2, y: H * c.y - box[1] / 2, w: box[0], h: box[1] };
  }

  // env: {main:{im,w,h}, asset(id,t,item), presets, brand, wait:boolean}
  frame(x, clip, t, env) {
    const { W, H } = this, dur = total(clip.segs), S = toSrc(clip.segs, clamp(t, 0, Math.max(0, dur - .001))), src = S.src, b = this.base.getContext('2d'), boxes = []; this.brand = env.brand;
    const key = clip.id + ':' + S.i;
    if (this.seg !== key) { if (this.seg === clip.id + ':' + (S.i - 1) && this.drawn) { const p = this.prev.getContext('2d'); p.globalCompositeOperation = 'copy'; p.drawImage(this.base, 0, 0); p.globalCompositeOperation = 'source-over'; this.hasPrev = true; } else this.hasPrev = false; this.seg = key; }
    b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; b.fillStyle = '#000';
    const m = env.main;
    if (m?.im) { b.fillRect(0, 0, W, H); const cam = camera(clip, src, S, env.presets); this.layout(b, W, H, clip, m.im, m.w, m.h, src, cam); if (!Grade.neutral(clip.color)) { const g = this.grade.color(this.base, W, H, clip.color, src); if (g) b.drawImage(g, 0, 0); } this.drawn = true; }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(this.base, 0, 0);
    if (outroLen(clip) && t >= dur - 1e-4) { this.hits = []; this.boxes = [this.outro(x, W, H, clip, t - dur, env)]; return S; }
    const seg = clip.segs[S.i], pv = clip.segs[S.i - 1], tr = seg.tr || (pv && (Math.abs(seg.s - pv.e) > 1.5 || clip.trans.all) ? clip.trans.type : 'none'), td = Math.min(clip.trans.dur || .3, S.dur * .8);
    if (S.i && this.hasPrev && tr !== 'none' && S.local < td) this.transition(x, W, H, tr, clamp(S.local / td));
    const back = clip.broll.some(b => b.mode === 'behind' && src >= b.s && src < b.e), ok = personReady(), cv = x.canvas;
    if ((back || clip.behind.on) && !ok && !personFailed()) loadPerson().then(() => env.redraw?.()).catch(() => { });
    if (back && ok) { // ganti latar: aset, lalu teks belakang, lalu orangnya
      const L = this.lay.getContext('2d'); L.globalCompositeOperation = 'copy'; L.drawImage(cv, 0, 0); L.globalCompositeOperation = 'source-over';
      if (cutout(this.lay, W, H, this.cut2)) { this.broll(x, W, H, clip, src, env, true); if (clip.behind.on) this.behind(x, W, H, clip, src, env.presets); x.drawImage(this.cut2, 0, 0); }
    }
    const full = clip.broll.length ? this.broll(x, W, H, clip, src, env) : false;
    if (clip.behind.on && !full && !(back && ok)) {
      const L = this.lay.getContext('2d'); L.globalCompositeOperation = 'copy'; L.drawImage(cv, 0, 0); L.globalCompositeOperation = 'source-over';
      this.behind(x, W, H, clip, src, env.presets); if (ok && cutout(this.lay, W, H, this.cut)) x.drawImage(this.cut, 0, 0);
    }
    this.mask(x, W, H, clip.mask);
    if (!(clip.behind.on && !clip.behind.text && clip.behind.solo)) { const r = drawCaption(x, W, H, clip, src, env.presets); if (r) { boxes.push({ kind: 'cap', ...r.box }); this.hits = r.hits; } else this.hits = []; }
    for (const c of clip.cards) if (src >= c.s && src < c.e) boxes.push({ kind: 'cards', id: c.id, ...this.card(x, W, H, c, src, env.brand) });
    for (const c of clip.texts) if (src >= c.s && src < c.e) { const ps = HOOKS[c.preset] || (CAPS[c.preset] ? { ...CAPS[c.preset], shape: 'none' } : HOOKS.kertas), r = drawTitle(x, W, H, c.text, ps, { cx: c.x, cy: c.y, scale: c.scale, pin: (src - c.s) / .35, pout: (c.e - src) / .2, anim: c.anim || 'pop', t: src, color: c.color, bg: c.bg, font: c.font }); if (r) boxes.push({ kind: 'texts', id: c.id, ...r }); }
    const h = clip.hook; if (h.on && h.text && (t < h.dur || h.dur >= 60)) { const r = drawTitle(x, W, H, h.text, HOOKS[h.preset] || HOOKS.kertas, { cy: h.y, scale: h.scale, pin: env.still ? 1 : t / .35 + .35, pout: h.dur >= 60 ? 1 : (h.dur - t) / .25, anim: h.anim || 'pop', t, color: h.color, bg: h.bg, font: h.font }); if (r) boxes.push({ kind: 'hook', ...r }); }
    const p = clip.part, u = Math.min(W, H) / 1080;
    if (p.on) { drawTitle(x, W, H, `PART ${p.n}`, { font: 'Bricolage Grotesque', size: 50, shape: 'pill', bg: env.brand?.color || '#F0567A', color: '#fff' }, { cx: .5, cy: p.y ?? .075 }); if (p.cta && dur - t < 2.6) drawTitle(x, W, H, p.cta, HOOKS.jambu, { cy: .61, scale: .85, pin: (t - dur + 2.6) / .35, anim: 'bounce' }); }
    const w = clip.wm;
    if (w.on) { x.save(); x.globalAlpha = w.op ?? .7; const a = w.asset && env.asset(w.asset, 0, { id: 'wm', kind: 'image' }); let ww = 0, hh = 0; if (a?.im) { ww = 190 * u * w.scale; hh = ww * a.h / a.w; } const fs = 38 * u * w.scale; let tw = 0; if (w.text) { x.font = fontCss('Figtree', fs); tw = x.measureText(w.text).width; } const bw = Math.max(ww, tw), bh = hh + (tw ? fs * 1.3 : 0), X = clamp(W * w.x, bw / 2 + 44 * u, W - bw / 2 - 44 * u), Y = clamp(H * w.y, bh / 2 + 44 * u, H - bh / 2 - 44 * u); if (a?.im) x.drawImage(a.im, X - ww / 2, Y - bh / 2, ww, hh); if (tw) { x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 8 * u; x.fillStyle = w.color || '#fff'; x.font = fontCss('Figtree', fs); x.fillText(w.text, X, Y + bh / 2 - fs * .6); } x.restore(); boxes.push({ kind: 'wm', x: X - bw / 2, y: Y - bh / 2, w: bw, h: bh }); }
    if (clip.bar.on) { const hh = 12 * u, y = clip.bar.pos === 'top' ? 0 : H - hh; x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(0, y, W, hh); x.fillStyle = clip.bar.color || '#F0567A'; x.fillRect(0, y, W * clamp(t / Math.max(.01, dur)), hh); }
    this.boxes = boxes; return S;
  }
  // Kartu penutup: ajakan mengikuti akun, tombolnya tertekan di tengah
  outro(x, W, H, clip, t, env) {
    const o = clip.outro, u = Math.min(W, H) / 1080, en = (clip.sub && clip.sub !== 'asli' ? clip.sub : clip.lang) === 'en', acc = o.color || env.brand?.color || '#F0567A', q = env.still && t < .05 ? 1 : ease.out(clamp(t / .45)), name = (o.text || env.brand?.handle || env.brand?.name || '@akunmu').trim(), press = clamp((t - .85) / .16), done = t > 1.02, cx = W / 2, cy = H * .47;
    x.save(); x.globalAlpha = clamp(t / .18 + (env.still ? 1 : 0));
    if (o.style === 'kabur') { x.imageSmoothingEnabled = true; x.drawImage(this.soft(this.base), -W * .06, -H * .06, W * 1.12, H * 1.12); x.fillStyle = 'rgba(8,20,17,.5)'; x.fillRect(0, 0, W, H); }
    else { x.fillStyle = o.style === 'gelap' ? '#0E1C18' : acc; x.fillRect(0, 0, W, H); x.globalAlpha *= .09; x.fillStyle = '#fff'; for (const r of [300, 520, 780]) { x.beginPath(); x.arc(cx, cy - 300 * u, r * u * (.8 + .2 * q), 0, 7); x.fill(); } x.globalAlpha = clamp(t / .18 + (env.still ? 1 : 0)); }
    x.translate(cx, cy + (1 - q) * 90 * u); x.textAlign = 'center'; x.textBaseline = 'middle'; const btn = o.style === 'warna' || !o.style ? '#fff' : acc, ink = o.style === 'warna' || !o.style ? '#15241E' : '#fff', R = 150 * u, a = o.asset && env.asset(o.asset, 0, { id: 'outro', kind: 'image' });
    if (a?.im) { const k = Math.min(420 * u / a.w, 300 * u / a.h); x.drawImage(a.im, -a.w * k / 2, -300 * u - a.h * k / 2, a.w * k, a.h * k); } else { x.fillStyle = btn; x.beginPath(); x.arc(0, -300 * u, R, 0, 7); x.fill(); x.fillStyle = ink; x.font = fontCss('Bricolage Grotesque', 170 * u); x.fillText((name.replace(/^@/, '')[0] || 'P').toUpperCase(), 0, -290 * u); }
    const fit = (s, y, z, font, col, max = 940) => { x.font = fontCss(font, z * u); const k = Math.min(1, max * u / x.measureText(s).width); x.font = fontCss(font, z * u * k); x.fillStyle = col; x.fillText(s, 0, y * u); };
    fit(name, -50, 104, 'Bricolage Grotesque', '#fff'); if (o.sub) fit(o.sub, 58, 46, 'Figtree', '#FFFFFFE0');
    const s = 1 - .08 * Math.sin(press * Math.PI), label = done ? (en ? 'Following' : 'Mengikuti') : o.cta || (en ? 'Follow' : 'Ikuti'); x.translate(0, 200 * u); x.scale(s, s); x.font = fontCss('Poppins', 60 * u); const w = Math.max(360 * u, x.measureText(label).width + (done ? 210 : 140) * u), h = 136 * u;
    if (done) { x.strokeStyle = btn; x.lineWidth = 6 * u; rr(x, -w / 2, -h / 2, w, h, h / 2); x.stroke(); } else { x.fillStyle = btn; rr(x, -w / 2, -h / 2, w, h, h / 2); x.fill(); } x.fillStyle = done ? btn : ink; x.fillText(label, done ? 34 * u : 0, 4 * u);
    if (done) { const k = ease.back(clamp((t - 1.02) / .25)), X = -w / 2 + 74 * u; x.strokeStyle = btn; x.lineWidth = 11 * u; x.lineCap = x.lineJoin = 'round'; x.save(); x.translate(X, 0); x.scale(k, k); x.beginPath(); x.moveTo(-20 * u, 2 * u); x.lineTo(-5 * u, 18 * u); x.lineTo(24 * u, -18 * u); x.stroke(); x.restore(); }
    x.restore(); return { kind: 'outro', x: cx - 480 * u, y: cy - 480 * u, w: 960 * u, h: 780 * u };
  }
  mask(x, W, H, m) {
    if (!m || m === 'none') return; x.save(); x.fillStyle = '#000'; const u = Math.min(W, H) / 1080;
    if (m === 'bars') { const h = H * .085; x.fillRect(0, 0, W, h); x.fillRect(0, H - h, W, h); }
    else if (m === 'torn') { x.fillStyle = '#F4F1E8'; for (const top of [1, 0]) { x.beginPath(); x.moveTo(0, top ? 0 : H); for (let i = 0; i <= 36; i++) { const d = H * .05 + (rnd(i + top * 50) - .5) * 44 * u; x.lineTo(W * i / 36, top ? d : H - d); } x.lineTo(W, top ? 0 : H); x.fill(); } }
    else { x.beginPath(); x.rect(0, 0, W, H); const p = new Path2D(); p.rect(0, 0, W, H); if (m === 'circle') p.arc(W / 2, H / 2, Math.min(W, H) * .48, 0, 7); else if (m === 'arch') { const r = W * .46, a = W / 2 - r, b = H * .06; p.moveTo(a, H * .95); p.lineTo(a, b + r); p.arc(W / 2, b + r, r, Math.PI, 0); p.lineTo(W / 2 + r, H * .95); p.closePath(); } else { const r = 90 * u, i = 30 * u; p.moveTo(i + r, i); p.arcTo(W - i, i, W - i, H - i, r); p.arcTo(W - i, H - i, i, H - i, r); p.arcTo(i, H - i, i, i, r); p.arcTo(i, i, W - i, i, r); p.closePath(); } x.fill(p, 'evenodd'); }
    x.restore();
  }
}
export { luts };
