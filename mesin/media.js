// Baca, periksa, dan ubah berkas media memakai WebCodecs.
import { ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSource, Conversion, Input, Mp4OutputFormat, Output, StreamTarget, VideoSampleSink, canEncodeAudio } from '../vendor/mediabunny.mjs';
import { copyIn, nap, read, remove, round, UserError, write, writer } from './gudang.js';
export const SR = 48000;
export const openInput = f => new Input({ source: new BlobSource(f), formats: ALL_FORMATS });
export const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
export const toBlob = (c, t = 'image/jpeg', q = .88) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new UserError('Gambar tidak bisa disimpan.')), t, q));
const vw = async t => await t.getDisplayWidth?.() ?? t.displayWidth, vh = async t => await t.getDisplayHeight?.() ?? t.displayHeight;
let aac = null; // Edge, Chrome, Safari punya encoder AAC sendiri. Sisanya memakai versi WASM.
export const readyAac = () => aac ||= (async () => { if (!await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SR, bitrate: 192000 }).catch(() => false)) (await import('../vendor/aac-encoder.mjs')).registerAacEncoder(); })();

export async function probe(file) {
  const input = openInput(file); let v, a, dur;
  try { v = await input.getPrimaryVideoTrack(); a = await input.getPrimaryAudioTrack(); dur = await input.computeDuration(); } catch { throw new UserError(/\.avi$/i.test(file.name) ? 'Format AVI belum bisa dibaca di browser. Ubah dulu jadi MP4.' : 'Berkas ini tidak bisa dibaca sebagai video atau audio.'); }
  const o = { input, v, a, dur: round(dur), hasAudio: !!a, hasVideo: !!v }; if (v) { o.w = await vw(v); o.h = await vh(v); const st = await v.computePacketStats(120).catch(() => null); o.fps = round(st?.averagePacketRate || 30); o.decode = await v.canDecode().catch(() => false); } if (a) o.decodeA = await a.canDecode().catch(() => false); return o;
}
// Bisa diputar elemen <video>? Pratinjau memakainya, jadi harus dipastikan.
const plays = f => new Promise(ok => { const v = document.createElement('video'), u = URL.createObjectURL(f), end = r => { clearTimeout(t); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); ok(r); }, t = setTimeout(() => end(false), 9000); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.onloadeddata = () => end(v.videoWidth > 0 && Number.isFinite(v.duration)); v.onerror = () => end(false); v.src = u; });
async function convert(p, path, job, tick, video, audio = {}) {
  await readyAac(); const w = await writer(path), out = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(w, { chunked: true, chunkSize: 4 << 20 }) });
  const c = await Conversion.init({ input: p.input, output: out, video, audio, showWarnings: false }); const off = job?.onStop(() => c.cancel());
  if (!c.isValid) { await w.abort().catch(() => { }); throw new UserError('Format berkas ini tidak bisa diubah di browser ini. Simpan ulang sebagai MP4 (H.264), lalu coba lagi.'); }
  c.onProgress = x => tick?.(x); try { await c.execute(); } catch (e) { await w.abort().catch(() => { }); await remove(path); job?.step(); throw e; } finally { off?.(); }
}
export async function normalize(file, base, job, tick) { // base tanpa akhiran
  let path;
  const p = await probe(file); if (!p.hasVideo) throw new UserError('Berkas ini tidak punya gambar video.'); if (p.dur < 1) throw new UserError('Video terlalu pendek. Minimal 1 detik.');
  if (!p.decode) throw new UserError('Browser ini belum bisa membaca format video itu (biasanya HEVC atau ProRes). Coba di Edge/Chrome terbaru, atau ekspor dulu sebagai MP4 H.264.');
  const ok = await plays(file), big = Math.min(p.w, p.h) > 1100 && phone4k(p);
  const x = (file.name || '').match(/\.(mp4|mov|m4v|webm|mkv)$/i)?.[1].toLowerCase(); path = `${base}.${ok && !big && x || 'mp4'}`; if (ok && !big) await copyIn(path, file, x => tick?.(x, 'Menyalin video')); else { const k = big ? 1080 / Math.min(p.w, p.h) : 1; await convert(p, path, job, x => tick?.(x, 'Mengubah format video'), k < 1 ? { width: Math.round(p.w * k / 2) * 2, height: Math.round(p.h * k / 2) * 2, fit: 'fill', codec: 'avc' } : { codec: 'avc' }, { codec: 'aac' }); }
  const f = await read(path), q = await probe(f); return { file: path.split('/').pop(), w: q.w, h: q.h, dur: q.dur, fps: q.fps, hasAudio: q.hasAudio && q.decodeA };
}
const phone4k = p => matchMedia('(pointer:coarse)').matches || p.w * p.h > 3840 * 2160; // 4K tetap asli di PC, diperkecil di ponsel

// Ubah laju sampel dengan sinc berjendela, supaya suara tetap jernih
const kern = {};
export function resample(x, from, to, t0 = 0, n = Math.floor(x.length * to / from)) {
  if (from === to && Number.isInteger(t0)) { const o = new Float32Array(n); o.set(x.subarray(Math.max(0, t0), Math.max(0, Math.min(x.length, t0 + n))), Math.max(0, -t0)); return o; }
  const fc = Math.min(1, to / from) * .94, L = Math.ceil(10 / fc), P = 128, key = from + ':' + to, T = kern[key] ||= (() => { const t = new Float32Array((P + 1) * 2 * L); for (let p = 0; p <= P; p++) { let s = 0; for (let i = 0; i < 2 * L; i++) { const d = i - L + 1 - p / P, a = Math.PI * d * fc, w = Math.abs(d) >= L ? 0 : .5 + .5 * Math.cos(Math.PI * d / L); s += t[p * 2 * L + i] = (Math.abs(a) < 1e-6 ? 1 : Math.sin(a) / a) * fc * w; } for (let i = 0; i < 2 * L; i++) t[p * 2 * L + i] /= s; } return t; })();
  const o = new Float32Array(n), k = from / to; for (let i = 0; i < n; i++) { const c = t0 + i * k, b = Math.floor(c), q = Math.round((c - b) * P) * 2 * L; let s = 0; for (let j = 0, m = b - L + 1; j < 2 * L; j++, m++) if (m >= 0 && m < x.length) s += x[m] * T[q + j]; o[i] = s; } return o;
}
export class Sound { // baca potongan suara mana pun, selaras waktu
  static async open(file) { const s = new Sound(); s.input = openInput(file); s.track = await s.input.getPrimaryAudioTrack().catch(() => null); if (!s.track || !await s.track.canDecode().catch(() => false)) return null; s.sink = new AudioBufferSink(s.track); s.dur = await s.track.computeDuration(); return s; }
  async block(t, n, sr = SR, ch = 2) {
    const len = n / sr, a = Math.max(0, t - .15), b = t + len + .05; let L = null, R = null, rate = 0;
    for await (const { buffer: q, timestamp } of this.sink.buffers(a, b)) {
      if (!L) { rate = q.sampleRate; L = new Float32Array(Math.ceil((b - a) * rate) + 64); R = ch > 1 ? new Float32Array(L.length) : null; }
      const at = Math.round((timestamp - a) * rate), c = q.numberOfChannels, A = q.getChannelData(0), B = c > 1 ? q.getChannelData(1) : A, C = c > 2 ? q.getChannelData(2) : null;
      for (let i = Math.max(0, -at), j = at + i; i < q.length && j < L.length; i++, j++) { const m = C ? C[i] * .7 : 0; if (R) { L[j] = A[i] + m; R[j] = B[i] + m; } else L[j] = (A[i] + B[i]) / 2 + m; }
    }
    if (!L) return Array.from({ length: ch }, () => new Float32Array(n)); const t0 = rate === sr ? Math.round((t - a) * rate) : (t - a) * rate; return (R ? [L, R] : [L]).map(x => resample(x, rate, sr, t0, n));
  }
}
export async function wholeSound(file, max = 1200) { const s = await Sound.open(file); if (!s) return null; const n = Math.round(Math.min(max, s.dur) * SR), o = [new Float32Array(n), new Float32Array(n)], B = SR * 10; for (let i = 0; i < n; i += B) { const m = Math.min(B, n - i), [a, b] = await s.block(i / SR, m); o[0].set(a, i); o[1].set(b, i); } return o; }
// Puncak gelombang 0..100, 40 nilai per detik
export async function peaks(file, dur, job, tick) {
  const s = await Sound.open(file), n = Math.ceil(dur * 40) + 1, out = new Float32Array(n); if (!s) return []; const B = 20;
  for (let t = 0; t < dur; t += B) { const [x] = await s.block(t, B * 8000, 8000, 1); for (let i = 0, k = Math.round(t * 40); i < x.length && k < n; i += 200, k++) { let m = 0; for (let j = i; j < i + 200; j++) m = Math.max(m, Math.abs(x[j])); out[k] = m; } job?.step(); tick?.(Math.min(1, (t + B) / dur)); await nap(); }
  const top = [...out].sort((a, b) => a - b)[Math.floor(n * .995)] || 0; return top < 1e-3 ? [] : Array.from(out, v => Math.round(Math.min(1, v / top) * 100));
}
export function wav(chs, sr = SR) {
  const n = chs[0].length, c = chs.length, b = new ArrayBuffer(44 + n * c * 2), d = new DataView(b), s = (o, t) => [...t].forEach((x, i) => d.setUint8(o + i, x.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + n * c * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, c, true); d.setUint32(24, sr, true); d.setUint32(28, sr * c * 2, true); d.setUint16(32, c * 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * c * 2, true);
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2) d.setInt16(o, Math.max(-1, Math.min(1, chs[k][i])) * 32767, true); return new Blob([b], { type: 'audio/wav' });
}
export function audioBuffer(chs, sr = SR) { const b = new AudioBuffer({ length: chs[0].length, numberOfChannels: chs.length, sampleRate: sr }); chs.forEach((x, i) => b.copyToChannel(x, i)); return b; }

// Pembaca bingkai berurutan: maju mengikuti waktu, membuka ulang aliran bila meloncat.
export class Reader {
  constructor(file, cap = 1440) { this.input = openInput(file); this.cap = cap; this.cur = this.nxt = this.it = null; }
  async open() { const t = this.track = await this.input.getPrimaryVideoTrack(); if (!t) throw new UserError('Video tidak punya gambar.'); this.sink = new VideoSampleSink(t); const w = await vw(t), h = await vh(t), k = Math.min(1, this.cap / Math.min(w, h)); this.w = Math.round(w * k); this.h = Math.round(h * k); this.first = await t.getFirstTimestamp(); return this; }
  async pull() { const r = await this.it.next(); return r.done ? null : r.value; }
  async at(t) {
    t = Math.max(t, this.first);
    if (!this.it || (this.cur && t < this.cur.timestamp - 1e-3) || (this.nxt && t > this.nxt.timestamp + 3)) { await this.it?.return?.(); this.cur?.close(); this.nxt?.close(); this.it = this.sink.samples(t); this.cur = await this.pull(); this.nxt = this.cur ? await this.pull() : null; this.dirty = true; }
    while (this.nxt && this.nxt.timestamp <= t + 1e-3) { this.cur?.close(); this.cur = this.nxt; this.nxt = await this.pull(); this.dirty = true; }
    if (this.cur && (this.dirty || !this.canvas)) { this.canvas ||= mk(this.w, this.h); this.cur.draw(this.canvas.getContext('2d', { alpha: false }), 0, 0, this.w, this.h); this.dirty = false; }
    return this.canvas ? { im: this.canvas, w: this.w, h: this.h } : null;
  }
  async close() { await this.it?.return?.(); this.cur?.close(); this.nxt?.close(); this.cur = this.nxt = this.it = null; this.input.dispose?.(); }
}
export async function thumb(file, t, width = 480) { const r = await new Reader(file, 720).open(); try { const f = await r.at(t); if (!f) return null; const c = mk(width, width * f.h / f.w); c.getContext('2d').drawImage(f.im, 0, 0, c.width, c.height); return await toBlob(c, 'image/jpeg', .82); } finally { await r.close(); } }
export async function saveThumb(file, t, path, width) { const b = await thumb(file, t, width).catch(() => null); if (b) await write(path, b); }

// Keluaran MP4 bertahap: langsung ke disk untuk video panjang, lewat memori untuk yang pendek (lebih rapi untuk ponsel).
export async function mp4Out(path, seconds) {
  await readyAac(); if (seconds <= 100) { const target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }); return { out, async done() { await out.finalize(); await write(path, target.buffer); }, async stop() { await out.cancel().catch(() => { }); } }; }
  const w = await writer(path), out = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(w, { chunked: true, chunkSize: 4 << 20 }) }); return { out, async done() { await out.finalize(); }, async stop() { await out.cancel().catch(() => { }); await w.abort().catch(() => { }); await remove(path); } };
}
export { AudioBufferSource, CanvasSource, VideoSampleSink, convert };
