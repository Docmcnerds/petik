import { clamp, ease, lerp, rnd } from './time.js';
import { CAPS, EMOJI, fontCss } from './presets.js';

export const bare = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const show = (w, cap) => {
  let t = w.w;
  if (cap.clean !== false) t = t.replace(/^[“"'(]+|[.,;:“”"')]+$/g, '') || t;
  if (w.bleep) t = t[0] + '*'.repeat(Math.max(2, Math.min(5, t.length - 1)));
  return cap.upper ? t.toUpperCase() : t;
};
export function capStyle(cap, presets = []) {
  const base = CAPS[cap.preset] || presets.find(p => p.id === cap.preset) || CAPS.petik, o = {};
  for (const k of ['font', 'color', 'hl', 'box', 'bg', 'stroke', 'sw', 'anim', 'max', 'upper', 'reveal', 'emoji', 'clean', 'autoEm']) if (cap[k] !== undefined && cap[k] !== null && cap[k] !== '') o[k] = cap[k];
  return { ...base, ...o };
}
const IMPORTANT = /\d|^(gratis|rahasia|jangan|penting|gila|salah|uang|juta|miliar|triliun|never|free|secret|money|stop)$/i;
const cache = new WeakMap();
// Kelompokkan kata menjadi halaman caption. Hasilnya disimpan sampai kata, potongan, atau gaya berubah.
export function pages(clip, st) {
  const key = `${st.max}|${st.emoji}`;
  let c = cache.get(clip.words);
  if (c && c.key === key && c.segs === clip.segs) return c.v;
  const ws = clip.words.filter(w => !w.hide && !w.cut && clip.segs.some(s => (w.s + w.e) / 2 >= s.s && (w.s + w.e) / 2 < s.e)).sort((a, b) => a.s - b.s);
  const out = []; let cur = [];
  const flush = () => { if (cur.length) out.push({ words: cur, s: cur[0].s, e: cur[cur.length - 1].e }); cur = []; };
  ws.forEach((w, i) => {
    cur.push(w);
    const n = ws[i + 1];
    if (!n || cur.length >= st.max || n.s - w.e > .7 || /[.!?…]$/.test(w.w) || (cur.length >= 2 && /,$/.test(w.w)) || w.brk) flush();
  });
  out.forEach((p, i) => { p.i = i; p.until = Math.min(out[i + 1]?.s ?? 1e9, p.e + .45); p.emoji = st.emoji ? p.words.map(w => EMOJI[bare(w.w)]).find(Boolean) : null; });
  cache.set(clip.words, { key, segs: clip.segs, v: out });
  return out;
}
export function pageAt(pg, t) {
  let lo = 0, hi = pg.length - 1;
  while (lo <= hi) { const m = lo + hi >> 1; if (t < pg[m].s) hi = m - 1; else if (t >= pg[m].until) lo = m + 1; else return pg[m]; }
  return null;
}
export function motion(kind, p, t, i, size) {
  const m = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, a: 1 }, q = clamp(p);
  switch (kind) {
    case 'pop': m.s = lerp(.72, 1, ease.back(q)); m.a = clamp(q * 3); break;
    case 'up': m.y = (1 - ease.out(q)) * size * .6; m.a = q; break;
    case 'drop': m.y = -(1 - ease.bounce(q)) * size * 1.6; m.a = clamp(q * 4); break;
    case 'left': m.x = (1 - ease.out(q)) * size * 1.1; m.a = q; break;
    case 'zoom': m.s = lerp(1.7, 1, ease.out(q)); m.a = q; break;
    case 'bounce': m.s = q >= 1 ? 1 : .55 + .45 * ease.spring(q); m.a = clamp(q * 4); break;
    case 'spin': m.r = (1 - ease.back(q)) * -.35; m.s = lerp(.5, 1, ease.back(q)); m.a = clamp(q * 3); break;
    case 'flip': m.sx = Math.max(.02, ease.back(q)); m.a = clamp(q * 4); break;
    case 'stretch': m.sy = Math.max(.02, ease.back(q)); m.a = clamp(q * 4); break;
    case 'swing': m.r = Math.sin(q * 9) * (1 - q) * .22; m.a = clamp(q * 4); break;
    case 'fade': m.a = ease.out(q); break;
    case 'wave': m.y = Math.sin(t * 5 + i * .9) * size * .07; m.a = clamp(q * 3); break;
    case 'shake': { const n = Math.floor(t * 18) + i * 7, k = q < 1 ? 1.6 : .35; m.x = (rnd(n) - .5) * size * .06 * k; m.y = (rnd(n + 99) - .5) * size * .06 * k; m.a = clamp(q * 4); break; }
  }
  return m;
}
export function rr(x, a, b, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
}
function greedy(x, text, max) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let l = '';
    for (const w of para.split(/\s+/).filter(Boolean)) { const n = l ? l + ' ' + w : w; if (l && x.measureText(n).width > max) { out.push(l); l = w; } else l = n; }
    out.push(l);
  }
  return out;
}
// Baris dibuat seimbang: cari lebar tersempit yang jumlah barisnya masih sama.
export function wrap(x, text, max) {
  const base = greedy(x, text, max); if (base.length < 2) return base;
  let lo = max * .4, hi = max, best = base;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, r = greedy(x, text, m); if (r.length <= base.length && r.every(l => x.measureText(l).width <= max)) { best = r; hi = m; } else lo = m; }
  return best;
}

export function drawCaption(x, W, H, clip, t, presets) {
  const cap = clip.cap;
  if (!cap.on || !clip.words.length) return null;
  const st = capStyle(cap, presets), pg = pageAt(pages(clip, st), t);
  if (!pg) return null;
  const u = Math.min(W, H) / 1080 * (cap.scale || 1), max = W * .87;
  let k = 1, lines, size;
  const toks = pg.words.map((w, i) => {
    const s = w.st || {}, em = s.em || (st.autoEm && IMPORTANT.test(bare(w.w)));
    return { w, i, s, em, t: show(w, { ...st, upper: s.upper ?? st.upper }), font: s.font || (em && st.fontB) || st.font, k: (s.scale || 1) * (em ? st.scaleB || 1.12 : 1) };
  });
  // Campur huruf: kata terpanjang otomatis memakai huruf kedua bila belum ada kata yang ditandai
  if (st.fontB && !toks.some(a => a.em)) { const l = toks.reduce((a, b) => b.t.length > a.t.length ? b : a); if (l.t.length > 4 && !l.s.font) { l.font = st.fontB; l.k *= st.scaleB || 1; } }
  for (let pass = 0; pass < 3; pass++) {
    size = st.size * u * k;
    const sp = size * (st.box || st.wordBg ? .34 : .27);
    lines = [[]]; let lw = 0, widest = 0;
    for (const a of toks) {
      x.font = fontCss(a.font, size * a.k); a.width = x.measureText(a.t).width; widest = Math.max(widest, a.width);
      const L = lines[lines.length - 1];
      if (L.length && lw + sp + a.width > max) { lines.push([a]); lw = a.width; } else { lw += (L.length ? sp : 0) + a.width; L.push(a); }
    }
    lines.forEach(L => { L.w = L.reduce((s, a) => s + a.width, 0) + sp * (L.length - 1); });
    if (widest > max || lines.length > 3) k *= Math.min(.86, max / widest); else { lines.sp = sp; break; }
    lines.sp = sp;
  }
  const lh = size * st.lh * Math.max(1, ...toks.map(a => a.k > 1.2 ? 1.12 : 1)), th = lh * lines.length;
  const cy = clamp(H * (cap.y ?? .74), th / 2 + H * .03, H - th / 2 - H * .03), pageP = (t - pg.s) / .22;
  x.save(); x.textBaseline = 'middle'; x.textAlign = 'center'; x.lineJoin = 'round';
  const pm = st.reveal === 'page' && st.max > 1 ? motion(st.anim === 'type' ? 'fade' : st.anim, pageP, t, 0, size) : null;
  if (pm) { x.globalAlpha = pm.a; x.translate(W / 2 + pm.x, cy + pm.y); x.rotate(pm.r); x.scale(pm.s * pm.sx, pm.s * pm.sy); x.translate(-W / 2, -cy); }
  const hits = []; let y = cy - th / 2 + lh / 2;
  if (st.bg) {
    let yy = y; x.fillStyle = st.bg;
    for (const L of lines) { const vis = st.reveal === 'word' ? L.filter(a => t >= a.w.s) : L; if (vis.length) { const w = L.w + size * .6; rr(x, W / 2 - w / 2, yy - lh * .52, w, lh * 1.04, size * .2); x.fill(); } yy += lh; }
  }
  for (const L of lines) {
    let px = W / 2 - L.w / 2;
    for (const a of L) {
      const cx = px + a.width / 2; px += a.width + lines.sp;
      hits.push({ id: a.w.id, x: cx - a.width / 2, y: y - lh / 2, w: a.width, h: lh });
      const on = t >= a.w.s && (t < a.w.e || pg.words[a.i + 1] ? t < (pg.words[a.i + 1]?.s ?? pg.until) : true), p = (t - a.w.s) / .2;
      if (st.reveal === 'word' && p < 0) continue;
      const fs = size * a.k, an = a.s.anim || (st.reveal === 'word' || st.max === 1 ? st.anim : null);
      const m = an ? motion(an, p < 0 ? 1 : p, t, a.i, fs) : { x: 0, y: 0, s: on && st.anim === 'pop' && !st.box ? 1 + .07 * Math.sin(clamp(p) * Math.PI) : 1, sx: 1, sy: 1, r: 0, a: 1 };
      if (!an && (st.anim === 'wave' || st.anim === 'shake')) Object.assign(m, motion(st.anim, 1, t, a.i, fs));
      let txt = a.t;
      if (an === 'type') { const n = Math.ceil(clamp((t - a.w.s) / Math.max(.08, Math.min(.35, a.w.e - a.w.s))) * txt.length); txt = txt.slice(0, Math.max(1, n)); }
      x.save(); x.translate(cx + m.x, y + m.y); if (m.r) x.rotate(m.r); x.scale(m.s * m.sx, m.s * m.sy); x.globalAlpha *= m.a;
      x.font = fontCss(a.font, fs);
      let col = a.s.color || (st.cycle ? st.cycle[(pg.i + a.i) % st.cycle.length] : on || a.em ? st.hl : st.color), boxed = false;
      if ((st.box && on) || st.wordBg) { const w = a.width + fs * .34, h = fs * 1.12; x.fillStyle = st.wordBg || st.box; rr(x, -w / 2, -h / 2, w, h, fs * .18); x.fill(); if (!a.s.color && !st.wordBg) col = st.boxText || '#fff'; boxed = true; }
      if (st.under && on) { x.fillStyle = st.under; const w = a.width * ease.out(clamp(p * 1.4)); rr(x, -a.width / 2, fs * .46, w, fs * .11, fs * .06); x.fill(); }
      glyphs(x, txt, fs, { ...st, color: col, sw: boxed ? 0 : st.sw * u * k * a.k, shadow: boxed || st.bg ? 0 : st.shadow, glow: st.glow && (on || st.cat !== 'cahaya' || st.color === '#FFFFFF') ? st.glow : null });
      x.restore();
    }
    y += lh;
  }
  if (pg.emoji) { const p = clamp((t - pg.s) / .3); x.font = `${size * 1.5}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`; x.translate(W / 2, cy - th / 2 - size * 1.05); x.rotate(Math.sin(t * 4) * .08); x.scale(ease.back(p), ease.back(p)); x.fillStyle = '#000'; x.fillText(pg.emoji, 0, 0); }
  x.restore();
  return { hits, box: { x: W / 2 - Math.max(...lines.map(L => L.w)) / 2, y: cy - th / 2, w: Math.max(...lines.map(L => L.w)), h: th } };
}
export function glyphs(x, txt, fs, o) {
  const y = fs * .03;
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = fs * .5; x.fillStyle = o.glow; x.fillText(txt, 0, y); x.fillText(txt, 0, y); x.shadowBlur = fs * .18; }
  else if (o.shadow) { x.shadowColor = `rgba(0,0,0,${o.shadow})`; x.shadowBlur = fs * .16; x.shadowOffsetY = fs * .05; }
  if (o.ghost) { const g = fs * .05; x.fillStyle = o.ghost[0]; x.fillText(txt, -g, y); x.fillStyle = o.ghost[1]; x.fillText(txt, g, y + g * .4); }
  if (o.sw > 0) { x.lineWidth = o.sw * (o.outline ? 1 : 2) * .72; x.strokeStyle = o.stroke || '#000'; x.strokeText(txt, 0, y); x.shadowColor = 'transparent'; }
  if (!o.outline) { if (o.grad) { const g = x.createLinearGradient(0, -fs * .45, 0, fs * .45); g.addColorStop(0, o.grad[0]); g.addColorStop(1, o.grad[1]); x.fillStyle = g; } else x.fillStyle = o.color; x.fillText(txt, 0, y); }
  x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
}

// Judul, teks bebas, dan label. Mengembalikan kotak pembatas untuk dipilih di pratinjau.
export function drawTitle(x, W, H, text, ps, { cx = .5, cy, scale = 1, pin = 1, pout = 1, anim = 'pop', t = 0, color, bg, font, maxw = .84 }) {
  if (!text?.trim()) return null;
  const u = Math.min(W, H) / 1080 * scale; let fs = ps.size * u, lines;
  const s = ps.upper ? text.toUpperCase() : text, f = font || ps.font, pad = ps.shape === 'none' ? 0 : fs * .42;
  for (let i = 0; i < 6; i++) { x.font = fontCss(f, fs); lines = wrap(x, s, W * maxw - pad * 2); if (lines.length <= 4 && lines.every(l => x.measureText(l).width <= W * maxw)) break; fs *= .88; }
  const lh = fs * 1.16, ws = lines.map(l => x.measureText(l).width), bw = Math.max(...ws) + pad * 2, bh = lh * lines.length + pad * 1.2;
  const X = clamp(W * cx, Math.min(W / 2, bw / 2 + W * .02), Math.max(W / 2, W - bw / 2 - W * .02)), Y = clamp(H * cy, Math.min(H / 2, bh / 2 + H * .02), Math.max(H / 2, H - bh / 2 - H * .02)), m = motion(anim, pin, t, 0, fs), acc = ps.accent || '#F0567A', B = bg || ps.bg, C = color || ps.color;
  x.save(); x.translate(X + m.x, Y + m.y); x.rotate(m.r); x.scale(m.s * m.sx, m.s * m.sy); x.globalAlpha *= m.a * clamp(pout); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const soft = () => { x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = fs * .3; x.shadowOffsetY = fs * .1; }, flat = () => { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0; };
  x.fillStyle = B || '#fff';
  switch (ps.shape) {
    case 'block': soft(); lines.forEach((l, i) => { const w = ws[i] + pad * 1.5; rr(x, -w / 2, -bh / 2 + pad * .6 + i * lh - lh * .02, w, lh * 1.06, fs * .16); x.fill(); }); flat(); lines.forEach((l, i) => { const w = ws[i] + pad * 1.5; rr(x, -w / 2, -bh / 2 + pad * .6 + i * lh - lh * .02, w, lh * 1.06, fs * .16); x.fill(); }); break;
    case 'pill': soft(); rr(x, -bw / 2 - fs * .15, -bh / 2, bw + fs * .3, bh, lines.length > 1 ? fs * .7 : bh / 2); x.fill(); flat(); break;
    case 'tape': x.rotate(-.025); x.beginPath(); for (let i = 0; i <= 10; i++) x.lineTo(-bw / 2 - (i % 2 ? fs * .12 : 0), -bh / 2 + bh * i / 10); for (let i = 10; i >= 0; i--) x.lineTo(bw / 2 + (i % 2 ? fs * .12 : 0), -bh / 2 + bh * i / 10); soft(); x.fill(); flat(); break;
    case 'news': rr(x, -bw / 2, -bh / 2, bw, bh, 6 * u); x.fill(); x.fillStyle = acc; x.fillRect(-bw / 2, -bh / 2 - fs * .16, bw, fs * .16); x.fillRect(-bw / 2, -bh / 2, fs * .14, bh); break;
    case 'bubble': soft(); rr(x, -bw / 2, -bh / 2, bw, bh, fs * .5); x.fill(); flat(); x.beginPath(); x.moveTo(-bw * .22, bh / 2 - 2); x.lineTo(-bw * .28, bh / 2 + fs * .5); x.lineTo(-bw * .08, bh / 2 - 2); x.fill(); break;
    case 'ticket': { soft(); rr(x, -bw / 2, -bh / 2, bw, bh, fs * .2); x.fill(); flat(); x.save(); x.globalCompositeOperation = 'source-atop'; x.restore(); x.strokeStyle = C + '66'; x.setLineDash([fs * .14, fs * .12]); x.lineWidth = fs * .05; x.strokeRect(-bw / 2 + fs * .14, -bh / 2 + fs * .14, bw - fs * .28, bh - fs * .28); x.setLineDash([]); break; }
    case 'frame': x.shadowColor = ps.glow; x.shadowBlur = fs * .5; x.strokeStyle = acc; x.lineWidth = fs * .09; rr(x, -bw / 2, -bh / 2, bw, bh, fs * .3); x.stroke(); x.stroke(); flat(); break;
    case 'quote': soft(); rr(x, -bw / 2, -bh / 2, bw, bh, fs * .22); x.fill(); flat(); quoteMark(x, -bw / 2 + fs * .5, -bh / 2, fs * .85, acc); break;
    case 'geser': x.fillStyle = acc; rr(x, -bw / 2 + fs * .16, -bh / 2 + fs * .16, bw, bh, fs * .1); x.fill(); x.fillStyle = B; rr(x, -bw / 2, -bh / 2, bw, bh, fs * .1); x.fill(); x.strokeStyle = acc; x.lineWidth = fs * .05; x.stroke(); break;
    case 'kuas': lines.forEach((l, i) => { const w = ws[i] + pad * 1.7, y = -bh / 2 + pad * .6 + i * lh, h = lh * .98; x.beginPath(); x.moveTo(-w / 2 + fs * .1, y + h * .06); x.lineTo(w / 2, y - h * .02); x.lineTo(w / 2 - fs * .14, y + h * .94); x.lineTo(-w / 2 - fs * .04, y + h * 1.02); x.closePath(); x.fill(); }); break;
    case 'jendela': { const bar = fs * .62; soft(); rr(x, -bw / 2, -bh / 2 - bar, bw, bh + bar, fs * .22); x.fill(); flat(); x.save(); rr(x, -bw / 2, -bh / 2 - bar, bw, bh + bar, fs * .22); x.clip(); x.fillStyle = acc; x.fillRect(-bw / 2, -bh / 2 - bar, bw, bar); x.restore(); ['#F0567A', '#F2B84B', '#5BE3A5'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(-bw / 2 + fs * (.38 + i * .34), -bh / 2 - bar / 2, fs * .11, 0, 7); x.fill(); }); break; }
    case 'garis': { const w = ws[ws.length - 1]; x.fillStyle = acc; rr(x, -w / 2, bh / 2 - pad * .45, w * ease.out(clamp(pin)), fs * .14, fs * .07); x.fill(); break; }
    case 'miring': soft(); x.beginPath(); { const k = bh * .16, w = bw / 2 + fs * .2; x.moveTo(-w + k, -bh / 2); x.lineTo(w + k, -bh / 2); x.lineTo(w - k, bh / 2); x.lineTo(-w - k, bh / 2); } x.closePath(); x.fill(); flat(); break;
    case 'catatan': x.rotate(-.03); soft(); x.fillRect(-bw / 2, -bh / 2 - fs * .15, bw, bh + fs * .3); flat(); x.fillStyle = 'rgba(255,255,255,.55)'; x.save(); x.translate(0, -bh / 2 - fs * .15); x.rotate(.05); x.fillRect(-fs * .8, -fs * .2, fs * 1.6, fs * .42); x.restore(); break;
    case 'burst': { x.rotate(-.05); x.beginPath(); const n = 26; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = i % 2 ? 1.12 : 1.34; x.lineTo(Math.cos(a) * bw * .56 * k, Math.sin(a) * bh * .62 * k); } x.closePath(); soft(); x.fill(); flat(); x.strokeStyle = C; x.lineWidth = fs * .06; x.stroke(); break; }
  }
  x.font = fontCss(f, fs);
  lines.forEach((l, i) => { x.save(); x.translate(0, -bh / 2 + pad * .6 + lh * (i + .5)); let txt = l; if (anim === 'type') { const all = lines.join('').length, before = lines.slice(0, i).join('').length; txt = l.slice(0, Math.max(0, Math.ceil(clamp(pin) * all) - before)); } glyphs(x, txt, fs, { color: !color && ps.color2 && i % 2 ? ps.color2 : C, grad: color ? null : ps.grad, stroke: ps.stroke, sw: (ps.sw || 0) * u, shadow: ps.shadow || 0, glow: ps.glow }); x.restore(); });
  x.restore();
  return { x: X - bw / 2, y: Y - bh / 2, w: bw, h: bh };
}
export function quoteMark(x, a, b, s, color) { // tanda petik khas Petik: dua tetes daun
  x.save(); x.translate(a, b); x.fillStyle = color;
  for (const o of [-.27, .27]) { x.beginPath(); x.moveTo(o * s + s * .2, -s * .3); x.bezierCurveTo(o * s - s * .28, -s * .22, o * s - s * .3, s * .28, o * s, s * .3); x.bezierCurveTo(o * s + s * .28, s * .26, o * s + s * .2, -s * .02, o * s + s * .04, -s * .04); x.quadraticCurveTo(o * s + s * .06, -s * .18, o * s + s * .2, -s * .3); x.fill(); }
  x.restore();
}
