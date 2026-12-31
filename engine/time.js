// Semua overlay memakai waktu sumber, jadi tetap menempel pada ucapan walau video dipotong.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const total = segs => segs.reduce((a, s) => a + s.e - s.s, 0);
// Kartu penutup menambah waktu di belakang potongan terakhir
export const outroLen = c => c.outro?.on ? c.outro.dur || 2 : 0;
export const lenOf = c => total(c.segs) + outroLen(c);
// Kata yang benar-benar terucap. Saat caption memakai terjemahan, ucapan aslinya tersimpan di jalur "asli".
export const voiceWords = c => c.subs?.asli?.words || c.words;
export function toSrc(segs, t) {
  let at = 0;
  for (let i = 0; i < segs.length; i++) {
    const d = segs[i].e - segs[i].s;
    if (t < at + d - 1e-6 || i === segs.length - 1) return { src: Math.min(segs[i].e - 1e-3, segs[i].s + Math.max(0, t - at)), i, local: clamp(t - at, 0, d), start: at, dur: d };
    at += d;
  }
  return { src: 0, i: 0, local: 0, start: 0, dur: 0 };
}
export function toOut(segs, src) {
  let at = 0;
  for (const s of segs) { if (src >= s.s - 1e-6 && src < s.e) return at + src - s.s; at += s.e - s.s; }
  return null;
}
// Rentang waktu keluaran untuk satu item bersumber [a,b]
export function spans(segs, a, b) {
  const out = []; let at = 0;
  for (const s of segs) {
    const x = Math.max(a, s.s), y = Math.min(b, s.e);
    if (y > x) { const n = { a: at + x - s.s, b: at + y - s.s }, l = out[out.length - 1]; if (l && Math.abs(l.b - n.a) < .02) l.b = n.b; else out.push(n); }
    at += s.e - s.s;
  }
  return out;
}
export const ease = {
  out: t => 1 - (1 - t) ** 3, in: t => t ** 3, io: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  bounce: t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; },
  spring: t => t >= 1 ? 1 : 1 - Math.cos(t * 9) * Math.exp(-5.5 * t),
};
export const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Letak judul: di mode split, judul duduk tepat di bawah kamera supaya wajah tidak tertutup
export const hookSpot = L => L?.mode === 'gaming' && !L.flip ? Math.min(.66, (L.ratioG ?? .36) + .075) : .17;
export const keepHook = (h, was, now) => Math.abs(h.y - hookSpot(was)) < .002 ? { ...h, y: hookSpot(now) } : h;
