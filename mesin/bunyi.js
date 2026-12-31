// Efek suara dan musik latar buatan sendiri (disintesis), jadi bebas hak cipta pihak lain.
import { read, write } from './gudang.js';
import { SR, wav } from './media.js';
let seed = 7; const R = (a = 0, b = 1) => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return a + ((t ^ t >>> 14) >>> 0) / 4294967296 * (b - a); };
const gen = (d, f) => { const n = Math.round(d * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = f(i / SR, i); return o; }, TAU = 2 * Math.PI, { sin, exp, sign, tanh, min, max, abs } = Math;
const noise = d => gen(d, () => R(-1, 1)), mul = (x, f) => x.map((v, i) => v * f(i / SR)), add = (...l) => { const o = new Float32Array(max(...l.map(x => x[0].length))); for (const [x, g] of l) for (let i = 0; i < x.length; i++) o[i] += x[i] * g; return o; };
const norm = (x, p = .85) => { let m = 0; for (const v of x) m = max(m, abs(v)); return x.map(v => v / (m || 1) * p); };
const sweep = (a, b, d, c = 1) => { let ph = 0; return gen(d, t => { ph += TAU * a * (b / a) ** ((t / d) ** c) / SR; return sin(ph); }); };
function pass(x, f, high) { const w = TAU * f / SR, al = sin(w) / 1.414, c = Math.cos(w), a0 = 1 + al, b1 = high ? -(1 + c) : 1 - c, b0 = high ? (1 + c) / 2 : b1 / 2, o = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; o[i] = y; } return o; }
const band = (x, lo, hi) => pass(pass(pass(x, lo, 1), min(hi, 20000)), min(hi, 20000));
const whoosh = (d = .45, lo = 300, hi = 5000, up = true) => { const n = noise(d), a = band(n, lo, lo * 4), b = band(n, hi / 3, hi); return norm(gen(d, (t, i) => { const k = up ? t / d : 1 - t / d; return (a[i] * (1 - k) + b[i] * k) * sin(Math.PI * t / d) ** 2; })); };
const bell = (f, d = 1) => norm(gen(d, t => [[1, 1], [2.01, .5], [3.02, .25], [4.5, .12]].reduce((s, [m, a]) => s + a * sin(TAU * f * m * t) * exp(-t * (3 + 2 * m)), 0)));
const boom = (d = 1.1, f = 95) => { const b = band(noise(d), 40, 400), s = sweep(f, 32, d, .5); return norm(gen(d, (t, i) => s[i] * exp(-t * 3.5) + .3 * b[i] * exp(-t * 18))); };
const click = (f = 2200, d = .05) => norm(gen(d, t => sin(TAU * f * t) * exp(-t * 120) + .4 * R(-1, 1) * exp(-t * 300)), .6);
const seq = (parts, d) => { const o = new Float32Array(Math.round(d * SR)); for (const [at, x] of parts) { const i = Math.round(at * SR); for (let j = 0; j < x.length && i + j < o.length; j++) o[i + j] += x[j]; } return norm(o); };
const riser = (d = 1.4) => { const b = band(noise(d), 800, 7000), s = sweep(180, 1500, d); return norm(gen(d, (t, i) => (s[i] * .5 + b[i] * .7) * (t / d) ** 2)); };
const blip = (a, b, d) => mul(sweep(a, b, d), t => exp(-t * 30)), buzz = d => gen(d, t => sign(sin(TAU * 155 * t)) * .4);
const SFX = {
  wus: ['Wus', () => whoosh()], 'wus-cepat': ['Wus cepat', () => whoosh(.22, 600, 8000)], 'wus-turun': ['Wus turun', () => whoosh(.5, 250, 4200, false)], pop: ['Pop', () => norm(blip(320, 900, .09), .7)], 'pop-ganda': ['Pop ganda', () => seq([[0, blip(320, 900, .08)], [.11, blip(420, 1200, .08)]], .22)],
  gelembung: ['Gelembung', () => norm(mul(sweep(240, 1500, .16, 2), t => sin(Math.PI * t / .16)), .6)], klik: ['Klik', () => click()], ketik: ['Ketikan', () => seq(Array.from({ length: 6 }, (_, i) => [i * .085 + R(0, .02), click(R(1500, 2600)).map(v => v * .8)]), .6)], ding: ['Ding', () => bell(1320)], 'ding-ganda': ['Ding ganda', () => seq([[0, bell(1047)], [.13, bell(1568)]], 1.2)],
  benar: ['Jawaban benar', () => seq([784, 988, 1175, 1568].map((f, i) => [i * .08, bell(f, .8)]), 1.2)], salah: ['Jawaban salah', () => norm(gen(.45, t => tanh(3 * sin(TAU * 150 * t)) * (1 - t / .45)), .45)], dentum: ['Dentum', () => boom()], 'dentum-pendek': ['Dentum pendek', () => boom(.4, 130)], naik: ['Naik tegang', () => riser()], kejut: ['Naik lalu dentum', () => seq([[0, riser(.9)], [.9, boom(1)]], 1.9)],
  koin: ['Koin', () => seq([[0, bell(1976, .15)], [.07, bell(2637, .7)]], .8)], kamera: ['Jepret', () => seq([[0, band(noise(.03), 900, 9000)], [.07, band(noise(.05), 500, 6000)]], .14)], gangguan: ['Gangguan', () => { let f = 0, g = 1, k = -1; return norm(gen(.35, t => { const j = Math.floor(t / .039); if (j !== k) { k = j; f = R(120, 2600); g = [0, .5, 1][Math.floor(R(0, 3))]; } return sign(sin(TAU * f * t)) * g; }), .5); }],
  detak: ['Detak jam', () => seq([0, 1, 2, 3].map(i => [i * .5, click(i % 2 ? 1800 : 2400)]), 2)], gesek: ['Gesek kertas', () => whoosh(.3, 1500, 9000)], getar: ['Getar ponsel', () => seq([[0, buzz(.25)], [.35, buzz(.25)]], .65)],
};
const pluck = (f, d = .6, b = 7) => gen(d, t => (sin(TAU * f * t) + .4 * sin(2 * TAU * f * t)) * exp(-t * b));
function track(bpm, chords, drums, lead, bright = .2, bars = 8, pv = .3) {
  const beat = 60 / bpm, N = Math.round(bars * 4 * beat * SR), out = new Float32Array(N), hz = m => 440 * 2 ** ((m - 69) / 12), put = (at, x, v) => { const i = Math.round(at * SR); for (let j = 0; j < x.length; j++) out[(i + j) % N] += x[j] * v; };
  const kick = mul(sweep(140, 42, .28, .4), t => exp(-t * 11)), sn = band(noise(.18), 900, 7000), snare = gen(.18, (t, i) => (sn[i] + .5 * sin(TAU * 190 * t)) * exp(-t * 20)), hat = mul(band(noise(.05), 7000, 15000), t => exp(-t * 70)), kit = [['k', kick, .8], ['s', snare, .3], ['h', hat, .16]];
  for (let b = 0; b < bars; b++) {
    const ch = chords[b % chords.length], t0 = b * 4 * beat, d = 4 * beat; put(t0, gen(d, t => { let s = 0; for (const m of ch) for (const q of [-.0025, 0, .003]) { const p = TAU * hz(m) * (1 + q) * t; s += sin(p) + bright * sin(2 * p) + bright * .4 * sin(3 * p); } return s / ch.length * min(1, t / .3, (d - t) / .3); }), pv);
    put(t0, pluck(hz(ch[0] - 12), 1.2, 3), .5); put(t0 + 2.5 * beat, pluck(hz(ch[0] - 12), .8, 4), .35);
    for (let s = 0; s < 16; s++) { const at = t0 + s * beat / 4, l = lead[s % lead.length]; for (const [k, x, v] of kit) if (drums[k]?.[s] === 'x') put(at, x, v); if (l !== '.') put(at, pluck(hz(ch[l % ch.length] + 12), .7, 6), .22); }
  } return norm(out, .8);
}
const MUSIC = {
  santai: ['Santai sore', () => track(78, [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, '0..2..1...3..2..')], semangat: ['Semangat', () => track(122, [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' }, '0.1.2.1.0.2.1.2.')],
  tegang: ['Tegang', () => track(92, [[50, 53, 57], [50, 53, 58], [48, 53, 57], [49, 52, 57]], { k: 'x.......x.......', h: 'x..x..x.x..x..x.' }, '0.0.0.1.0.0.0.2.', .35)], haru: ['Haru', () => track(66, [[57, 60, 64], [53, 57, 60, 64], [60, 64, 67], [55, 59, 62]], {}, '0...1...2...1...', .1, 8, .4)],
  fokus: ['Fokus', () => track(100, [[62, 65, 69], [58, 62, 65], [60, 65, 69], [57, 60, 64]], { k: 'x.....x...x.....', h: '..x...x...x...x.' }, '0..1..2..1..0.2.')], ceria: ['Ceria', () => track(112, [[60, 64, 67], [65, 69, 72], [55, 59, 62], [60, 64, 67]], { k: 'x...x...x...x...', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' }, '0.2.1.2.0.2.1.1.', .3)],
};
const cat = (p, o) => Object.entries(o).map(([k, [name]]) => ({ id: p + '-' + k, name }));
export const catalog = { sfx: cat('sfx', SFX), music: cat('musik', MUSIC) };
export const isBuiltin = id => /^(sfx|musik)-/.test(id || '') && !!(id.startsWith('sfx-') ? SFX[id.slice(4)] : MUSIC[id.slice(6)]);
const making = {};
export async function builtin(id) { // dibuat saat pertama dipakai, lalu disimpan
  const path = `bunyi/${id}.wav`, f = await read(path); if (f?.size > 44) return f;
  return making[id] ||= (async () => { const m = id.startsWith('musik-'); let x = (m ? MUSIC[id.slice(6)] : SFX[id.slice(4)])[1](), chs = [x]; if (m) { const d = Math.round(.012 * SR), n = x.length; chs = [x, x.map((v, i) => x[(i - d + n) % n] * .9 + v * .1)]; } await write(path, wav(chs)); delete making[id]; return read(path); })();
}
