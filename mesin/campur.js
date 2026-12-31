// Pencampur suara: potongan ucapan, sensor, musik yang mengecil saat bicara, efek suara, lalu disamakan ke -14 LUFS.
import { SR, Sound, wholeSound } from './media.js';
import { nap } from './gudang.js';
import { lenOf, toOut, voiceWords } from '../engine/time.js';
const TAU = 2 * Math.PI;
function biquad(b, a) { const z = [0, 0, 0, 0]; return x => { for (let i = 0; i < x.length; i++) { const v = x[i], y = b[0] * v + b[1] * z[0] + b[2] * z[1] - a[0] * z[2] - a[1] * z[3]; z[1] = z[0]; z[0] = v; z[3] = z[2]; z[2] = y; x[i] = y; } }; }
const hp = f => { const w = TAU * f / SR, al = Math.sin(w) / 1.414, c = Math.cos(w), n = 1 + al; return biquad([(1 + c) / 2 / n, -(1 + c) / n, (1 + c) / 2 / n], [-2 * c / n, (1 - al) / n]); };
const peak = (f, q, db) => { const A = 10 ** (db / 40), w = TAU * f / SR, al = Math.sin(w) / 2 / q, c = Math.cos(w), n = 1 + al / A; return biquad([(1 + al * A) / n, -2 * c / n, (1 - al * A) / n], [-2 * c / n, (1 - al / A) / n]); };
class Clear { // jernihkan: buang dengung rendah, redam desis di sela ucapan, ratakan volume
  constructor() { this.f = [0, 1].map(() => [hp(80), peak(3200, 1, 2)]); this.env = 0; this.fl = .004; this.g = 1; this.c = 1; }
  run(ch) {
    ch.forEach((x, k) => this.f[k].forEach(f => f(x))); const [L, R] = ch, S = 240;
    for (let i = 0; i < L.length; i += S) { let m = 0; const e = Math.min(L.length, i + S); for (let j = i; j < e; j++) m = Math.max(m, Math.abs(L[j]), Math.abs(R[j])); this.env = Math.max(m, this.env * .93); this.fl = m > 1e-5 ? m < this.fl ? this.fl + (m - this.fl) * .2 : Math.min(.03, this.fl * 1.0015) : this.fl; const gate = this.env < this.fl * 2.6 ? .28 : 1, db = 20 * Math.log10(Math.max(1e-6, this.env)), cmp = 10 ** ((db > -20 ? -(db + 20) * 2 / 3 : 0) / 20) * 1.35, g0 = this.g * this.c; this.g += (gate - this.g) * (gate > this.g ? .7 : .12); this.c += (cmp - this.c) * (cmp < this.c ? .5 : .04); const g1 = this.g * this.c; for (let j = i; j < e; j++) { const g = g0 + (g1 - g0) * (j - i) / S; L[j] *= g; R[j] *= g; } }
  }
}
class Loud { // pengukur ITU-R BS.1770
  constructor() { this.f = [0, 1].map(() => [biquad([1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, .73248077421585]), biquad([1, -2, 1], [-1.99004745483398, .99007225036621])]); this.p = []; this.a = 0; this.n = 0; this.top = 0; }
  add(ch) { const c = ch.map((x, k) => { for (const v of x) this.top = Math.max(this.top, Math.abs(v)); const y = x.slice(); this.f[k].forEach(f => f(y)); return y; }); for (let i = 0; i < c[0].length; i++) { this.a += c[0][i] ** 2 + c[1][i] ** 2; if (++this.n === 4800) { this.p.push(this.a / 4800); this.a = this.n = 0; } } }
  get lufs() { const b = []; for (let i = 0; i + 4 <= this.p.length; i++) b.push((this.p[i] + this.p[i + 1] + this.p[i + 2] + this.p[i + 3]) / 4); if (!b.length && this.p.length) b.push(this.p.reduce((a, x) => a + x, 0) / this.p.length); const L = v => -.691 + 10 * Math.log10(v), avg = l => l.reduce((a, x) => a + x, 0) / l.length; let g = b.filter(v => v > 0 && L(v) > -70); if (!g.length) return -99; const t = L(avg(g)) - 10; g = g.filter(v => L(v) > t); return L(avg(g)); }
}
export async function makeMix(file, clip, hasAudio, resolve) {
  const segs = clip.segs, dur = lenOf(clip), N = Math.max(1, Math.round(dur * SR)), a = clip.audio || {}, m = clip.music || {}, snd = hasAudio && file ? await Sound.open(file) : null; let at = 0;
  const S = segs.map((s, i) => { const n = Math.round((at + s.e - s.s) * SR) - Math.round(at * SR), o = { ...s, at: Math.round(at * SR), n, in: !(i && Math.abs(segs[i - 1].e - s.s) < .002), out: !(segs[i + 1] && Math.abs(segs[i + 1].s - s.e) < .002) }; at += s.e - s.s; return o; }), bleeps = (voiceWords(clip) || []).filter(w => w.bleep);
  const get = async (id, max) => { const f = id && await resolve(id); return f ? wholeSound(f, max) : null; }, music = m.asset ? await get(m.asset, 1200) : null, fx = [], seen = {};
  for (const f of clip.sfx || []) { const t = toOut(segs, f.t); if (t == null) continue; const x = seen[f.asset] ||= await get(f.asset, 20); if (x) fx.push({ i: Math.round(t * SR), x, v: +(f.vol ?? .5) }); }
  async function* raw() {
    const clear = a.enhance ? new Clear() : null, B = SR * 4, F = 288; let duck = 1; const off = music ? Math.round((m.offset || 0) * SR) : 0, vol = +(m.vol ?? .18);
    for (let p = 0; p < N; p += B) {
      const n = Math.min(B, N - p), L = new Float32Array(n), R = new Float32Array(n);
      if (snd) for (const s of S) {
        const x0 = Math.max(p, s.at), x1 = Math.min(p + n, s.at + s.n); if (x1 <= x0) continue; const c = await snd.block(s.s + (x0 - s.at) / SR, x1 - x0);
        for (const w of bleeps) { const i0 = Math.max(x0, s.at + Math.round((w.s - s.s) * SR)), i1 = Math.min(x1, s.at + Math.round((w.e - s.s) * SR)); for (let i = i0; i < i1; i++) c[0][i - x0] = c[1][i - x0] = .12 * Math.sin(TAU * 1000 * i / SR); }
        for (let i = x0; i < x1; i++) { const q = i - s.at, r = s.n - q, g = (s.in && q < F ? q / F : 1) * (s.out && r < F ? r / F : 1); L[i - p] += c[0][i - x0] * g; R[i - p] += c[1][i - x0] * g; }
      }
      clear?.run([L, R]); const v = +(a.voice ?? 1); if (v !== 1) for (let i = 0; i < n; i++) { L[i] *= v; R[i] *= v; }
      if (music) { const M = music[0].length, K = 960; for (let i = 0; i < n; i += K) { const e = Math.min(n, i + K); let mx = 0; for (let j = i; j < e; j++) mx = Math.max(mx, Math.abs(L[j]), Math.abs(R[j])); const goal = m.duck !== false && mx > .035 ? .42 : 1, d0 = duck; duck += (goal - duck) * (goal < duck ? .35 : .05); for (let j = i; j < e; j++) { const o = p + j, tail = Math.min(1, (N - o) / SR), g = vol * (d0 + (duck - d0) * (j - i) / K) * tail, k = (off + o) % M; L[j] += music[0][k] * g; R[j] += music[1][k] * g; } } }
      for (const f of fx) { const i0 = Math.max(p, f.i), i1 = Math.min(p + n, f.i + f.x[0].length); for (let i = i0; i < i1; i++) { L[i - p] += f.x[0][i - f.i] * f.v; R[i - p] += f.x[1][i - f.i] * f.v; } }
      yield [L, R];
    }
  }
  return { dur, raw, async *final(job, tick) { // dua putaran: ukur dulu, baru samakan
    const M = new Loud(), keep = dur < 240 ? [] : null; let i = 0; for await (const c of raw()) { M.add(c); keep?.push(c); job?.step(); tick?.(Math.min(1, ++i * 4 / dur)); await nap(); }
    const L = M.lufs, g = L < -60 ? 1 : 10 ** (Math.max(-20, Math.min(20, -14 - L)) / 20), k = v => { const a = Math.abs(v); return a < .75 ? v : Math.sign(v) * (.75 + .14 * Math.tanh((a - .75) / .14)); };
    for await (const c of keep || raw()) { for (const x of c) for (let j = 0; j < x.length; j++) x[j] = k(x[j] * g); yield c; }
  } };
}
export { Loud };
