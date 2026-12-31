// Pekerja AI di latar: transkrip (Whisper), wajah (YuNet), dan suara (Akal, Kokoro). Semuanya berjalan di perangkat ini.
import * as ort from '../vendor/ort/ort.mjs';
import { env, LogitsProcessor, LogitsProcessorList, pipeline, Tensor } from '../vendor/transformers.mjs';
const V = new URL('../vendor/', import.meta.url).href, iso = self.crossOriginIsolated, cores = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) >> 1));
ort.env.wasm.wasmPaths = V + 'ort/'; ort.env.wasm.numThreads = iso ? cores : 1; ort.env.logLevel = 'error';
if (env.backends?.onnx?.wasm) { env.backends.onnx.wasm.wasmPaths = V + 'ort/'; env.backends.onnx.wasm.numThreads = iso ? cores : 1; }
env.allowLocalModels = false; env.useWasmCache = false;

// Model disimpan di folder kerja Petik, jadi ikut di drive pilihan dan cukup diunduh sekali.
let root = null; const slot = u => decodeURIComponent(String(u?.url || u)).replace(/^https?:\/\/[^/]+\//, '').replace(/[^\w.-]+/g, '_').slice(-150);
const box = async c => (await root.getDirectoryHandle('model', { create: c }));
async function cached(u) { if (!root) return; try { const f = await (await (await box(false)).getFileHandle(slot(u))).getFile(); if (f.size) return f; } catch { } }
async function keep(u, body) { if (!root) return; const d = await box(true), n = slot(u), w = await (await d.getFileHandle(n, { create: true })).createWritable(); try { await body.pipeTo(w); } catch (e) { await d.removeEntry(n).catch(() => { }); throw e; } }
env.useBrowserCache = false; env.useCustomCache = true;
env.customCache = { async match(u) { const f = await cached(u); return f && new Response(f, { headers: { 'content-length': f.size } }); }, async put(u, r) { if (r.ok && r.body) await keep(u, r.body).catch(e => console.warn('Model tidak tersimpan', e.message)); } };
async function grab(u, note) {
  const f = await cached(u); if (f) return new Uint8Array(await f.arrayBuffer());
  const r = await fetch(u); if (!r.ok) throw Error('Model belum bisa diunduh. Periksa internet, lalu coba lagi.'); const tot = +r.headers.get('content-length') || 0, parts = []; let n = 0; const rd = r.body.getReader();
  for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; note?.(n, tot); } const b = new Blob(parts); await keep(u, b.stream()).catch(() => { }); return new Uint8Array(await b.arrayBuffer());
}

// ---------- Transkrip ----------
const SIZES = { tiny: 'onnx-community/whisper-tiny_timestamped', base: 'onnx-community/whisper-base_timestamped', small: 'onnx-community/whisper-small_timestamped', besar: 'onnx-community/whisper-large-v3-turbo_timestamped' };
let asr = null, asrKey = '';
async function loadAsr(size, say, force) {
  if (asr && asrKey === size && !force) return asr; await dropAsr(); const seen = {}; let gpu = false, f16 = false;
  if (!force) try { const a = await navigator.gpu?.requestAdapter(); gpu = !!a && !a.info?.isFallbackAdapter; f16 = !!a?.features.has('shader-f16'); } catch { }
  const opt = d => ({ device: d, dtype: size === 'besar' && d === 'webgpu' ? (f16 ? 'q4f16' : 'q4') : d === 'webgpu' ? { encoder_model: f16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' } : 'q8', progress_callback: p => { if (p.status === 'progress' && p.total > 1e6) { seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen); say({ load: v.reduce((a, x) => a + x[0], 0), size: v.reduce((a, x) => a + x[1], 0) }); } } });
  try { asr = await pipeline('automatic-speech-recognition', SIZES[size] || SIZES.small, opt(gpu ? 'webgpu' : 'wasm')); } catch (e) { if (!gpu) throw e; console.warn('WebGPU gagal, pindah ke CPU:', e.message); gpu = false; asr = await pipeline('automatic-speech-recognition', SIZES[size] || SIZES.small, opt('wasm')); }
  asrKey = size; asr.petik = gpu ? 'gpu' : 'cpu'; return asr;
}
async function dropAsr() { if (asr) { await asr.dispose?.().catch?.(() => { }); asr = null; asrKey = ''; } }
async function detect(audio) { // bahasa apa yang diucapkan, dibaca dari token pertama Whisper
  const { input_features } = await asr.processor(audio), sot = asr.model.generation_config.decoder_start_token_id ?? 50258, map = asr.model.generation_config.lang_to_id;
  const out = await asr.model({ input_features, decoder_input_ids: new Tensor('int64', [BigInt(sot)], [1, 1]) }), L = out.logits.data, off = L.length - out.logits.dims.at(-1); let best = 'id', top = -Infinity;
  for (const [k, id] of Object.entries(map)) if (L[off + id] > top) { top = L[off + id]; best = k.replace(/[<|>]/g, ''); } return best;
}
// Mencatat seberapa yakin Whisper pada tiap potongan kata, tanpa menjalankan modelnya dua kali.
class Yakin extends LogitsProcessor {
  constructor(eot) { super(); this.eot = eot; this.log = []; }
  _call(ids, logits) { const d = logits.data; let top = -Infinity, at = 0, sum = 0; for (let i = 0; i < this.eot; i++) if (d[i] > top) { top = d[i]; at = i; } for (let i = 0; i < this.eot; i++) { const v = d[i] - top; if (v > -14) sum += Math.exp(v); } this.log.push([at, 1 / sum]); return logits; }
}
async function dengar({ audio, lang, istilah }) {
  const g = asr.model.generation_config, tk = asr.tokenizer, eot = [g.eos_token_id].flat()[0], see = new Yakin(eot), list = new LogitsProcessorList(), o = { language: lang, task: 'transcribe', return_timestamps: 'word', no_repeat_ngram_size: 6, logits_processor: list }; list.push(see);
  // Nama dan istilah diselipkan sebagai konteks, jadi Whisper lebih mungkin menulisnya dengan benar
  if (istilah) o.decoder_input_ids = [...tk.encode('<|startofprev|>', { add_special_tokens: false }), ...tk.encode(' ' + istilah, { add_special_tokens: false }).slice(0, 160), g.decoder_start_token_id, g.lang_to_id[`<|${lang}|>`], g.task_to_id.transcribe];
  let got = null; const asli = tk._decode_asr; tk._decode_asr = function (x, y) { got = x[0].tokens.map(Number); return asli.call(this, x, y); }; let r; try { r = await asr(audio, o); } finally { delete tk._decode_asr; if (tk._decode_asr !== asli) tk._decode_asr = asli; }
  const out = r.chunks.map(c => ({ w: c.text, s: c.timestamp[0], e: c.timestamp[1] })), T = (got || []).filter(t => t < eot); let k = 0, at = 0, i = 0;
  const p = T.map(t => { let j = k; while (j < see.log.length && see.log[j][0] !== t) j++; if (j < see.log.length) { k = j + 1; return see.log[j][1]; } return .3; }), end = T.map((_, n) => tk.decode(T.slice(0, n + 1)).length);
  for (const w of out) { const z = at + w.w.length; let q = 1; for (; i < T.length && end[i] <= z; i++) if (/[\p{L}\p{N}]/u.test(tk.decode([T[i]]))) q = Math.min(q, p[i]); w.p = Math.round(q * 100) / 100; at = z; } return out;
}
const CMD = {
  init({ handle }) { root = handle; },
  async asrLoad({ size, cpu }, say) { const a = await loadAsr(size, say, cpu); return { device: a.petik, threads: ort.env.wasm.numThreads }; },
  async asrLang({ audio }) { return detect(audio); },
  asr: dengar,
  async asrFree() { await dropAsr(); },
  terjemah, faces, facesReset() { prev = hist = null; }, speak,
};

// ---------- Terjemahan ----------
const MT = { 'id-en': 'Xenova/opus-mt-id-en', 'en-id': 'Xenova/opus-mt-en-id' }; let mt = null, mtKey = '';
async function terjemah({ texts, from, to }, say) {
  const k = `${from}-${to}`; if (!MT[k]) throw Error('Pasangan bahasa ini belum tersedia.');
  if (mtKey !== k) { await mt?.dispose?.(); mt = null; const seen = {}; mt = await pipeline('translation', MT[k], { dtype: 'q8', device: 'wasm', progress_callback: p => { if (p.status === 'progress' && p.total > 1e6) { seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen); say({ load: v.reduce((a, x) => a + x[0], 0), size: v.reduce((a, x) => a + x[1], 0) }); } } }); mtKey = k; }
  const out = []; for (const t of texts) { if (!/\p{L}/u.test(t)) { out.push(t); continue; } const dot = /[.!?…]$/.test(t), [r] = await mt(dot ? t : t + '.', { max_new_tokens: Math.min(400, 24 + t.split(/\s+/).length * 4), no_repeat_ngram_size: 4 }); let s = r.translation_text.trim(); if (!dot) s = s.replace(/\.$/, ''); out.push(s); } return out;
}

// ---------- Wajah ----------
let yu = null, prev = null, hist = null; const N = 640;
async function faces({ rgba, w, h }) { // rgba: bingkai w×h (sisi terpanjang 640), diletakkan di kiri atas kotak 640×640
  yu ||= await ort.InferenceSession.create(V + 'yunet.onnx', { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const x = new Float32Array(3 * N * N), g = new Float32Array(w * h), hh = new Float32Array(512), p = N * N;
  for (let y = 0, i = 0; y < h; y++) for (let c = 0; c < w; c++, i++) { const r = rgba[i * 4], gr = rgba[i * 4 + 1], b = rgba[i * 4 + 2], o = y * N + c; x[o] = b; x[p + o] = gr; x[2 * p + o] = r; g[i] = .299 * r + .587 * gr + .114 * b; hh[(b >> 5) * 64 + (gr >> 5) * 8 + (r >> 5)]++; }
  let cut = false; if (hist) { const n = 512, a = hist.reduce((s, v) => s + v, 0) / n, b = hh.reduce((s, v) => s + v, 0) / n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { const u = hist[i] - a, v = hh[i] - b; ab += u * v; aa += u * u; bb += v * v; } cut = ab / (Math.sqrt(aa * bb) || 1) < .55; } hist = hh; if (cut) prev = null;
  const out = await yu.run({ [yu.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, N, N]) }), box = [];
  for (const s of [8, 16, 32]) { const C = N / s, cls = out['cls_' + s].data, obj = out['obj_' + s].data, bb = out['bbox_' + s].data, kp = out['kps_' + s].data; for (let i = 0; i < C * C; i++) { const v = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i]))); if (v < .7) continue; const c = i % C, r = i / C | 0, bw = Math.exp(bb[i * 4 + 2]) * s, bh = Math.exp(bb[i * 4 + 3]) * s, X = (c + bb[i * 4]) * s - bw / 2, Y = (r + bb[i * 4 + 1]) * s - bh / 2; box.push({ v, x: X, y: Y, w: bw, h: bh, mx: ((kp[i * 10 + 6] + kp[i * 10 + 8]) / 2 + c) * s, my: ((kp[i * 10 + 7] + kp[i * 10 + 9]) / 2 + r) * s }); } }
  box.sort((a, b) => b.v - a.v); const keepB = []; for (const b of box) if (keepB.every(k => { const iw = Math.min(b.x + b.w, k.x + k.w) - Math.max(b.x, k.x), ih = Math.min(b.y + b.h, k.y + k.h) - Math.max(b.y, k.y), I = Math.max(0, iw) * Math.max(0, ih); return I / (b.w * b.h + k.w * k.h - I) < .3; })) keepB.push(b);
  const diff = (cx, cy, bw, bh) => { const x0 = Math.max(0, cx - bw) | 0, x1 = Math.min(w, cx + bw) | 0, y0 = Math.max(0, cy - bh) | 0, y1 = Math.min(h, cy + bh) | 0; let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let c = x0; c < x1; c++) { s += Math.abs(g[y * w + c] - prev[y * w + c]); n++; } return n ? s / n : 0; };
  const list = keepB.filter(f => f.w >= w * .025).map(f => ({ x: (f.x + f.w / 2) / w, y: (f.y + f.h / 2) / h, w: f.w / w, h: f.h / h, m: prev ? Math.max(0, diff(f.mx, f.my, f.w * .22, f.h * .14) - .8 * diff(f.x + f.w / 2, f.y + f.h * .18, f.w * .25, f.h * .1)) : 0 }));
  prev = g; return { faces: list, cut };
}

// ---------- Suara ----------
// Indonesia: Akal-Voice-ID di atas mesin Pokka (WASM). Inggris: Kokoro. Keduanya berlisensi Apache-2.0.
const TAIL = 9, AKAL = 'https://huggingface.co/akal-lm/Akal-Voice-ID/resolve/main/', KOKORO = 'onnx-community/Kokoro-82M-v1.0-ONNX'; let akal = null, pokka = null, koko = null; const has = new Set();
// Contoh suara utuh membuat Akal mengulang ucapan di dalam contoh itu. Bingkai terakhirnya saja sudah cukup untuk warna suaranya.
function tail(b, keep) { const v = new DataView(b.buffer, b.byteOffset), L = Number(v.getBigUint64(0, true)), h = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + L))), k = Object.keys(h).find(x => x !== '__metadata__'), [n, w] = h[k].shape, row = (h[k].data_offsets[1] - h[k].data_offsets[0]) / n, m = Math.min(n, keep), body = b.subarray(8 + L + h[k].data_offsets[0] + (n - m) * row, 8 + L + h[k].data_offsets[1]); let j = JSON.stringify({ [k]: { dtype: h[k].dtype, shape: [m, w], data_offsets: [0, body.length] } }); j += ' '.repeat((8 - j.length % 8) % 8); const o = new Uint8Array(8 + j.length + body.length); new DataView(o.buffer).setBigUint64(0, BigInt(j.length), true); o.set(new TextEncoder().encode(j), 8); o.set(body, 8 + j.length); return o; }
async function speakId({ text, voice = 'en-intl-f' }, say) {
  if (!akal) { pokka = await import('../vendor/pokka/pokka_wasm.js'); await pokka.default(); const T = async f => new TextDecoder().decode(await grab(AKAL + f)), [cfg, tok] = await Promise.all([T('config.json'), T('tokenizer-v5.json')]); akal = new pokka.PokkaWasm(cfg, await grab(AKAL + 'model.safetensors', (n, t) => say({ load: n, size: t || 151e6 })), tok); }
  if (!has.has(voice)) { akal.add_voice(voice, tail(await grab(`${AKAL}voices/presets/${voice}.safetensors`), TAIL)); has.add(voice); }
  const words = text.split(/\s+/).length, rms = x => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / Math.max(1, x.length)); let best = null;
  for (const [temp, seed] of [[.3, 470], [.45, 7], [.6, 1337]]) { // ulangi bila hasilnya senyap atau melantur
    const { pcm: q, words_json } = akal.synthesize_text_cpu_with_timestamps(text, 'id', voice, undefined, temp, 4, seed), pcm = new Float32Array(q); const r = rms(pcm), d = pcm.length / 24000, ok = r > .03 && d < Math.max(5, words * 1.1 + 3) && d > words * .12; if (!best || ok || r > best.r) best = { pcm, r, mark: words_json }; if (ok) break;
  }
  return { pcm: best.pcm, sr: 24000, mark: best.mark };
}
async function speakEn({ text, voice = 'af_heart', speed = 1 }, say) {
  if (!koko) { const { KokoroTTS } = await import('../vendor/kokoro/kokoro.mjs'), seen = {}, cb = p => { if (p.status === 'progress' && p.total > 1e6) { seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen); say({ load: v.reduce((a, x) => a + x[0], 0), size: v.reduce((a, x) => a + x[1], 0) }); } }; koko = await KokoroTTS.from_pretrained(KOKORO, { dtype: 'q8', device: 'wasm', progress_callback: cb }); }
  const parts = [], bits = text.match(/[^.!?]+[.!?]*["')\]]*\s*/g) || [text]; let n = 0; for (const b of bits) if (b.trim()) { const { audio } = await koko.generate(b.trim(), { voice, speed }); parts.push(audio); n += audio.length; } const pcm = new Float32Array(n); let o = 0; for (const p of parts) { pcm.set(p, o); o += p.length; } return { pcm, sr: 24000 };
}
async function speak(a, say) { const r = await (a.lang === 'en' ? speakEn : speakId)(a, say); let top = 0; for (const v of r.pcm) top = Math.max(top, Math.abs(v)); if (top > .01) for (let i = 0; i < r.pcm.length; i++) r.pcm[i] *= .85 / top; return r; }

let last = Promise.resolve();
onmessage = ({ data: { id, cmd, arg } }) => { last = last.then(async () => { try { postMessage({ id, ok: await CMD[cmd](arg || {}, p => postMessage({ id, say: p })) }); } catch (e) { console.error(e); postMessage({ id, err: String(e?.message || e) }); } }); };
