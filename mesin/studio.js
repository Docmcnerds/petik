// Alur kerja: impor, pembuatan klip, iklan, ide, B-roll, dan subtitle.
import { API, ask, cleanMoments, find, http, isFiller, lines, norm, parse, parts, promptFor, sentences, sscore, STOP, tagList, tags, textOf, tidy } from './momen.js';
import { addAsset, assetFile, index, loadImage, need, sourcePath } from './aset.js';
import { AudioBufferSource, CanvasSource, SR, Sound, audioBuffer, mk, mp4Out, normalize, peaks, probe, resample, saveThumb, toBlob } from './media.js';
import { UserError, editProject, getClip, loadProject, newId, nap, putProject, read, readJson, round, safeName, settings, write, writeJson } from './gudang.js';
import { speak, transcribe } from './ucap.js';
import { analyze } from './wajah.js';
import { hookSpot, toOut, total, voiceWords } from '../engine/time.js';
import { CAPS } from '../engine/presets.js';
import { BISA, NAMA, tambah, terjemahkan } from './bahasa.js';

export function wmOf(b) { return { on: !!(b.wmOn && (b.wmText || b.wmAsset)), text: b.wmText, asset: b.wmAsset, x: b.wmX, y: b.wmY, scale: b.wmScale, op: b.wmOp }; }
export function newClip(p, st, s, e, k = {}) {
  s = round(Math.max(0, s)); e = round(Math.min(p.source.dur, e)); const S = p.source, b = st.brand, L = p.split;
  return {
    id: newId(), title: k.title || 'Klip baru', caption: k.caption || '', hashtags: k.hashtags || [], score: k.score ?? null, why: k.why || '', keywords: k.keywords || [], range: { s, e }, segs: [{ s, e }], words: (p.words || []).filter(w => w.e > s && w.s < e).map(w => ({ ...w })),
    aspect: '9:16', layout: { mode: S.w === S.h ? 'fit' : 'fill', keys: [], ratio: .5, radius: 28, bg: '#12312B', a: { x: .5, y: .5, z: 1.6 }, b: { x: .5, y: .5, z: 1 }, frame: 'post', ...(L || {}) },
    cap: { on: true, preset: 'petik', y: .74, scale: 1 }, hook: { on: false, text: k.hook || '', preset: 'kertas', dur: 3.5, y: hookSpot(L), scale: 1 }, behind: { on: false, preset: 'raksasa', text: '', y: .3, scale: 1 }, texts: [], cards: [], broll: [], sfx: [],
    music: { asset: '', vol: .16, duck: true, offset: 0 }, audio: { voice: 1, enhance: false }, trans: { type: 'none', dur: .3 }, cam: { style: 'none', amount: .12, keys: [] }, color: { filter: 'asli', mix: 1, bright: 0, contrast: 0, sat: 0, temp: 0, vignette: 0, grain: 0, fx: 'none', lut: '' },
    mask: 'none', bar: { on: false, color: b.color, pos: 'bottom' }, part: { on: false, n: 1, total: 1 }, wm: wmOf(b), lang: p.lang, sub: 'asli', subs: {}, post: { status: 'draft', date: '' },
  };
}
// Kotak kamera untuk mode split: wajah kecil yang menetap, paling dekat ke tepi layar.
export function facecam(people) { const f = people.filter(p => p.h < .5).sort((a, b) => (Math.max(Math.abs(b.x - .5), Math.abs(b.y - .5)) + b.share * .3) - (Math.max(Math.abs(a.x - .5), Math.abs(a.y - .5)) + a.share * .3))[0] || people[0]; return f ? { x: f.x, y: round(Math.min(.97, f.y + f.h * .12), 4), z: round(Math.max(1, Math.min(8, .40 / Math.max(.04, f.h))), 2) } : null; }
export async function frameClip(p, c, job, tick) {
  const s = Math.min(...c.segs.map(x => x.s)), e = Math.max(...c.segs.map(x => x.e)), r = await analyze(await read(`proyek/${p.id}/${p.source.file}`), s, e, job, tick), L = c.layout, ppl = r.people; L.keys = r.keys; c.people = ppl; c.cuts = r.cuts; if (p.split) return;
  if (ppl.length >= 2) { const [a, b] = ppl.slice(0, 2).sort((a, b) => a.x - b.x); for (const [k, f] of [['a', a], ['b', b]]) L[k] = { x: f.x, y: Math.min(.95, f.y + f.h * .25), z: round(Math.max(1, Math.min(4, .30 / Math.max(.05, f.h))), 2) }; }
  else if (ppl.length && ppl[0].w < .16 && (ppl[0].x < .3 || ppl[0].x > .7)) { L.a = facecam(ppl); L.b = { x: .5, y: .5, z: 1 }; }
}
export async function ready(pid) { const p = await loadProject(pid); if (p.status !== 'ready') throw new UserError('Video masih disiapkan. Tunggu sampai selesai dulu.'); return p; }
export const setStatus = (pid, k) => editProject(pid, p => { Object.assign(p, k); });
const fail = (e, m) => e instanceof UserError ? e.message : m;

export async function ingest(job, pid, o, file) {
  const d = `proyek/${pid}/`;
  try {
    job.step(.01, 'Memeriksa video'); await need(file.size); navigator.storage.persist?.().catch(() => { });
    const info = await normalize(file, d + 'sumber', job, (x, n) => job.step(.01 + .19 * x, n)), f = await read(d + info.file); job.step(.2, 'Menyiapkan sampul'); await saveThumb(f, info.dur * .2, d + 'sampul.jpg', 480);
    const pk = info.hasAudio ? await peaks(f, info.dur, job, x => job.step(.21 + .06 * x, 'Membaca gelombang suara')) : []; await writeJson(d + 'gelombang.json', pk);
    const st = await settings(), t = await transcribe(f, info.dur, pk, o.lang, st, job, (x, n) => job.step(x == null ? null : .27 + .55 * x, n));
    const p = await editProject(pid, p => { p.source = { url: '', ...info }; p.words = t.words; p.lang = t.lang; });
    if (o.look === 'split' && info.w > info.h) { job.step(.82, 'Mencari kamera di layar'); p.split = await autoSplit(p, job); await editProject(pid, q => { q.split = p.split; }); }
    await makeClips(job, p, o); return { pid };
  } catch (e) { await setStatus(pid, { status: 'error', error: job.cancelled ? 'Impor dibatalkan.' : fail(e, 'Impor gagal di tengah jalan. Coba lagi.') }).catch(() => { }); throw e; }
}
// Dengarkan ulang video yang sudah ada. Potongan dan gaya klip dipertahankan, hanya kata-katanya yang diganti.
export async function dengarUlang(job, pid, lang) {
  const p = await ready(pid), st = await settings(), f = await read(`proyek/${pid}/${p.source.file}`), pk = await readJson(`proyek/${pid}/gelombang.json`, []); if (!f) throw new UserError('Video sumbernya sudah tidak ada.'); if (!pk.length) throw new UserError('Video ini tidak punya suara.');
  const t = await transcribe(f, p.source.dur, pk, lang || p.lang, st, job, (x, n) => job.step(x == null ? null : .98 * x, n)); if (!t.words.length) throw new UserError('Tidak ada ucapan yang terdengar. Transkrip lamanya dibiarkan.');
  await editProject(pid, q => { q.words = t.words; q.lang = t.lang; for (const c of q.clips) { const a = c.subs?.asli; if (a) Object.assign(c, { title: a.title || c.title, caption: a.caption ?? c.caption, hook: { ...c.hook, text: a.hook ?? c.hook.text } }); c.subs = {}; c.sub = 'asli'; c.lang = t.lang; c.words = t.words.filter(w => w.e > c.range.s && w.s < c.range.e).map(w => ({ ...w })); c.crev = (c.crev || 0) + 1; } }); return { count: t.words.length };
}
// Ambil contoh bingkai di sepanjang video, lalu tebak letak kameranya.
export async function autoSplit(p, job) { const f = await read(`proyek/${p.id}/${p.source.file}`), D = p.source.dur, all = []; for (const k of [.12, .35, .6, .85]) all.push(...(await analyze(f, D * k, Math.min(D, D * k + 1.2), job)).people); const a = facecam(all); return { mode: 'gaming', ratioG: .36, gap: 0, a: a || { x: .12, y: .2, z: 3.5 }, b: { x: .5, y: .5, z: 1 }, found: !!a }; }
async function makeClips(job, p, o) {
  const dur = p.source.dur, W = p.words, st = await settings(), txt = l => l.map(w => w.w).join(' '); let found, notice = '';
  if (o.mode === 'whole') found = [{ start: 0, end: dur, title: p.name, hashtags: tags(txt(W)) }];
  else if (o.mode === 'series') { const cut = parts(W, dur, o.part); found = cut.map(([s, e], i) => { const l = W.filter(w => w.s >= s && w.e <= e), best = sentences(l).reduce((a, b) => !a || sscore(b.t)[0] > sscore(a.t)[0] ? b : a, null)?.t || p.name; return { start: s, end: e, title: `${tidy(p.name, 50)} PART ${i + 1}`, hook: tidy(best, 48), hashtags: tags(txt(l)), part: [i + 1, cut.length] }; }); }
  else {
    job.step(.84, 'Memilih momen terbaik');
    if (API[st.provider] && st.key && st.model && W.length) try { found = cleanMoments(parse(await ask(promptFor('moments', o, p))), W, dur); } catch (e) { job.step(); notice = `AI tidak menjawab, jadi momen dipilih dengan analisis lokal. ${e.message}`; }
    if (!found) found = dur > o.lo ? find(W, dur, o.want, o.lo, Math.min(o.hi, dur)) : []; if (!found.length) found = [{ start: 0, end: Math.min(dur, 600), title: p.name, score: 60, hashtags: tags(txt(W)) }];
  }
  let clips = []; for (const f of found) clips.push(await build(p, st, f, o)); await frameAll(job, p, clips, .85, o.sub ? .94 : .99);
  if (o.sub && o.sub !== p.lang && W.length) {
    if (!BISA[p.lang]?.includes(o.sub)) notice = [notice, `Caption tetap memakai bahasa aslinya, karena terjemahan otomatis ke ${NAMA[o.sub]} belum tersedia untuk bahasa video ini.`].filter(Boolean).join(' ');
    else try { const done = []; for (const [i, c] of clips.entries()) done.push(tambah(c, o.sub, await terjemahkan(job, c, p.lang, o.sub, (x, n) => job.step(.94 + .05 * (i + x) / clips.length, n)))); clips = done; } catch (e) { job.step(); console.warn('terjemah', e); notice = [notice, 'Captionnya belum diterjemahkan. Buka tab Kata di editor untuk mencoba lagi.'].filter(Boolean).join(' '); }
  }
  await editProject(p.id, x => { x.clips = [...(x.clips || []), ...clips]; x.status = 'ready'; x.error = ''; x.notice = notice; });
}
export async function build(p, st, f, o) {
  const c = newClip(p, st, f.start - .08, f.end + .15, f);
  if (f.part) { const [n, t] = f.part; c.part = { on: true, n, total: t }; }
  if (CAPS[o?.cap]) c.cap.preset = o.cap;
  if (o?.tidy) c.segs = await tight(p, c, .6, true); return c;
}
export async function frameAll(job, p, clips, lo, hi) {
  if (p.kind === 'ad' || p.kind === 'idea') return;
  for (const [i, c] of clips.entries()) { const a = lo + (hi - lo) * i / clips.length; job.step(a, `Mengatur bingkai klip ${i + 1} dari ${clips.length}`); if (c.range.e - c.range.s <= 900) await frameClip(p, c, job, x => job.step(a + (hi - lo) * x / clips.length)); }
}
// Potong jeda dan kata pengisi. Jeda yang berisi suara keras (tawa, musik) dibiarkan.
export async function tight(p, c, gap, fillers, pad = .09) {
  const pk = await readJson(`proyek/${p.id}/gelombang.json`, []), { s: s0, e: e0 } = c.range, drop = w => w.cut || (fillers && isFiller(w.w)), ws = voiceWords(c).filter(w => w.e > s0 && w.s < e0 && !drop(w)); if (!ws.length) return [{ s: s0, e: e0 }];
  const lv = (a, b) => { const i = Math.trunc(a * 40), j = Math.max(i + 1, Math.trunc(b * 40)); if (!pk.length || i >= pk.length) return 0; let t = 0, n = 0; for (let k = i; k < j && k < pk.length; k++) { t += pk[k]; n++; } return t / n; }, voice = ws.reduce((a, w) => a + lv(w.s, w.e), 0) / ws.length || 1, gone = voiceWords(c).filter(drop), out = [[Math.max(s0, ws[0].s - pad), ws[0].e]];
  for (let i = 1; i < ws.length; i++) { const a = ws[i - 1], b = ws[i], g = b.s - a.e, x = gone.some(w => w.s >= a.e - .02 && w.e <= b.s + .02); if (x || (g > gap && lv(a.e + .05, b.s - .05) < voice * .55)) { const q = Math.min(pad, x ? .03 : g / 2); out[out.length - 1][1] = a.e + q; out.push([b.s - q, b.e]); } else out[out.length - 1][1] = b.e; }
  out[out.length - 1][1] = Math.min(e0, out[out.length - 1][1] + .18); return out.filter(([a, b]) => b - a > .08).map(([a, b]) => ({ s: round(a), e: round(b) }));
}

// ---------- Iklan produk dan ide jadi video ----------
const cap1 = s => s[0].toUpperCase() + s.slice(1);
export function draft(kind, a) {
  const pts = String(a.info || '').split(/[\n;]+|\.(?=\s|$)/).map(x => x.replace(/^[ \-•\t]+|[ \-•\t]+$/g, '')).filter(x => x.length > 3).slice(0, 4), sc = l => l.map(text => ({ text, visual: '', keyword: '' })), dot = x => cap1(x) + (/[.!?]$/.test(x) ? '' : '.');
  if (kind === 'ad') { const n = a.name || 'produk ini'; return { title: n, hook: `Lagi cari ${n}?`.slice(0, 60), caption: `${n}. ${a.info || ''}`.slice(0, 300), hashtags: tags(n + ' ' + (a.info || '')), scenes: sc([`Lagi cari ${n}? Lihat ini dulu.`, ...pts.map(dot), ...(a.price ? [`Harganya cuma ${a.price}.`] : []), 'Cek tautannya sekarang, ya.']) }; }
  if (!pts.length) throw new UserError('Tulis idenya dulu, minimal satu kalimat.'); return { title: tidy(pts[0], 60), hook: tidy(pts[0], 48), caption: tidy(a.info, 200), hashtags: tags(a.info), scenes: sc(pts.map(dot)) };
}
const ONES = 'nol satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas'.split(' ');
function num(n) {
  if (n < 12) return ONES[n]; if (n < 20) return ONES[n - 10] + ' belas'; if (n < 100) return ONES[Math.floor(n / 10)] + ' puluh' + (n % 10 ? ' ' + ONES[n % 10] : '');
  for (const [b, one, name] of [[100, 'seratus', 'ratus'], [1000, 'seribu', 'ribu'], [1e6, '', 'juta'], [1e9, '', 'miliar'], [1e12, '', 'triliun']]) if (n < b * (b === 100 ? 10 : 1000)) { const q = Math.floor(n / b), r = n % b; return (q === 1 && one ? one : num(q) + ' ' + name) + (r ? ' ' + num(r) : ''); } return String(n);
}
const SAY = { AI: 'e ai', COD: 'se o de', HP: 'ha pe', WA: 'we a', CS: 'se es', DP: 'de pe', PC: 'pe se', TV: 'ti vi', USB: 'u es be', LED: 'led', GB: 'giga bait', MB: 'mega bait', KG: 'kilo', CM: 'senti', ML: 'mili', WIB: 'waktu Indonesia barat', WITA: 'waktu Indonesia tengah', WIT: 'waktu Indonesia timur' };
export const spoken = s => String(s).replace(/rp\.?\s*(\d[\d.]*)/gi, (_, d) => num(+d.replace(/\./g, '') || 0) + ' rupiah').replace(/\b(\d{1,2})[.:](\d{2})(?=\s*(WIB|WITA|WIT)\b)/g, (_, h, m) => num(+h) + (+m ? ' lewat ' + num(+m) : '')).replace(/(\d)\s*%/g, '$1 persen').replace(/(\d)\s*(kg|cm|ml|gb|mb)\b/gi, (_, d, u) => d + ' ' + u.toUpperCase()).replace(/(\d)\s*[-–]\s*(?=\d)/g, '$1 sampai ').replace(/\d{1,3}(?:\.\d{3})+/g, m => num(+m.replace(/\./g, ''))).replace(/(\d+),(\d+)/g, (_, a, b) => num(+a) + ' koma ' + [...b].map(x => num(+x)).join(' ')).replace(/\d+/g, m => m.length < 13 ? num(+m) : m).replace(/\b[A-Z]{2,4}\b/g, m => SAY[m] || m).replace(/[*_#"“”]/g, '');
function backdrop(hex) { // latar polos bertekstur dari warna pilihan
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), s = mk(108, 192), x = s.getContext('2d'); let q = c[0] * 7 + c[1] * 3 + c[2] + 1; const r = (a, b) => { q = (q * 16807) % 2147483647; return a + q / 2147483647 * (b - a); }; x.fillStyle = hex; x.fillRect(0, 0, 108, 192);
  for (let i = 0; i < 7; i++) { const k = i % 2 ? 1.2 : .78, X = r(-20, 128), Y = r(-20, 210), R = r(30, 80), g = x.createRadialGradient(X, Y, 0, X, Y, R), col = c.map(v => Math.min(255, v * k + (i % 2 ? 10 : 0)) | 0).join(','); g.addColorStop(0, `rgba(${col},.9)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, 108, 192); }
  const o = mk(1080, 1920), y = o.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(s, 0, 0, 1080, 1920); return o;
}
const loudPart = (x, lim = .01) => { let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lim) a++; while (b > a && Math.abs(x[b]) < lim) b--; return x.slice(Math.max(0, a - 900), Math.min(x.length, b + 3000)); };
export async function generate(job, pid, a) {
  const d = `proyek/${pid}/`;
  try {
    const st = await settings(), sc = a.script, scenes = (sc.scenes || []).filter(x => String(x.text || '').trim()); if (!scenes.length) throw new UserError('Naskahnya masih kosong.');
    const words = [], spans = [], chunks = [], en = a.vlang === 'en', say = en ? String : spoken; let n = 0; const push = x => { chunks.push(x); n += x.length; }, hush = s => push(new Float32Array(Math.round(s * SR)));
    if (a.voice) { // rekaman suara sendiri: waktu katanya dibaca dari rekaman itu
      const f = await assetFile(a.voice), s = f && await Sound.open(f); if (!s) throw new UserError('Rekaman suaranya tidak bisa dibaca.'); const D = Math.min(600, s.dur), pk = await peaks(f, D, job), t = await transcribe(f, D, pk, 'auto', st, job, (x, m) => job.step(x == null ? null : .03 + .5 * x, m)); if (!t.words.length) throw new UserError('Tidak ada ucapan yang terdengar di rekaman itu.');
      for (let i = 0; i < D; i += 20) push((await s.block(i, Math.round(Math.min(20, D - i) * SR), SR, 1))[0]); hush(.3); words.push(...t.words); const len = scenes.map(x => x.text.split(/\s+/).length), tot = len.reduce((x, y) => x + y, 0); let at = 0, from = 0;
      len.forEach((l, i) => { at += l; const k = Math.min(words.length - 1, Math.round(words.length * at / tot)), e = i === len.length - 1 ? n / SR : words[k].s; spans.push([from, Math.max(from + .3, e)]); from = Math.max(from + .3, e); });
    } else {
      hush(.15); for (const [i, s] of scenes.entries()) {
        const note = `Mengisi suara adegan ${i + 1} dari ${scenes.length}`; job.step(.05 + .5 * i / scenes.length, note); const text = s.text.trim(), r = await speak(say(text), { lang: en ? 'en' : 'id', voice: a.speaker, speed: +a.speed || 1 }, job, m => job.step(null, m)), x = loudPart(resample(r.pcm, r.sr, SR)), t0 = n / SR, dur = x.length / SR, toks = text.split(/\s+/), w = toks.map(k => say(k).length + (/[.,!?;:]$/.test(k) ? 3 : 1.2)), tot = w.reduce((p, q) => p + q, 0); let at = t0 + .02;
        toks.forEach((k, j) => { const L = (dur - .06) * w[j] / tot; words.push({ id: 'w' + words.length, w: k, s: round(at), e: round(at + L * .96) }); at += L; }); push(x); hush(.22); spans.push([t0, n / SR]);
      } hush(.5);
    }
    const voice = new Float32Array(n); let o = 0; for (const c of chunks) { voice.set(c, o); o += c.length; } const dur = n / SR; job.step(.6, 'Menyusun visual');
    const cv = backdrop(/^#[0-9a-f]{6}$/i.test(a.color || '') ? a.color : '#12312B'), m = await mp4Out(d + 'sumber.mp4', dur), V = new CanvasSource(cv, { codec: 'avc', bitrate: 1.5e6, keyFrameInterval: 2 }), A = new AudioBufferSource({ codec: 'aac', bitrate: 192000 });
    try { m.out.addVideoTrack(V, { frameRate: 10 }); m.out.addAudioTrack(A); await m.out.start(); for (let t = 0, i = 0; t < dur; t++) { const y = voice.subarray(t * SR, Math.min(n, (t + 1) * SR)); await A.add(audioBuffer([y, y])); for (; i / 10 < Math.min(dur, t + 1); i++) await V.add(i / 10, .1); job.step(.6 + .25 * t / dur); } await m.done(); } catch (e) { await m.stop(); throw e; }
    const f = await read(d + 'sumber.mp4'), info = await probe(f), p = await loadProject(pid); await writeJson(d + 'gelombang.json', await peaks(f, info.dur, job)); Object.assign(p, { source: { file: 'sumber.mp4', url: '', w: info.w, h: info.h, dur: info.dur, fps: 30, hasAudio: true }, words, lang: en ? 'en' : 'id' });
    const c = newClip(p, st, 0, info.dur, { title: textOf(sc.title, 90), hook: textOf(sc.hook, 80), caption: textOf(sc.caption, 600), hashtags: tagList(sc.hashtags) }); let idx = await index(); const has = id => idx.some(x => x.id === id), pics = (a.assets || []).filter(has);
    for (const [i, [s, e]] of spans.entries()) {
      const aid = has(scenes[i].asset) ? scenes[i].asset : pics.length ? pics[i % pics.length] : await stockPick(scenes[i].keyword, job); if (aid) { if (!has(aid)) idx = await index(); c.broll.push({ id: newId(4), asset: aid, kind: idx.find(x => x.id === aid)?.kind || 'image', s: round(i ? s : 0), e: round(i < spans.length - 1 ? e : info.dur), mode: p.kind === 'ad' && i % 3 !== 1 ? 'card' : 'full', anim: ['zoom', 'slideUp', 'pop', 'slideLeft'][i % 4], ken: true, chroma: { on: false, color: '#00ff00', tol: .35 } }); }
      if (i) c.sfx.push({ id: newId(4), asset: 'sfx-wus-cepat', t: round(s), vol: .28 });
    }
    if (p.kind === 'ad' && a.price) c.cards.push({ id: newId(4), type: 'price', text: textOf(a.price, 24), sub: textOf(a.priceNote, 30), s: round((spans[spans.length - 2] || spans[0])[0]), e: round(info.dur), x: .5, y: c.broll.length ? .6 : .7, scale: 1 });
    c.music = { asset: a.music || '', vol: .14, duck: true, offset: 0 }; c.cap.preset = p.kind === 'ad' ? 'stiker' : 'petik'; if (!c.broll.length) { c.cap.y = .5; c.cap.scale = 1.55; c.hook.y = .24; }
    const pic = c.broll.find(x => x.kind === 'image'), im = pic ? await loadImage(await assetFile(pic.asset)) : cv, k = 480 / (im.naturalWidth || im.width), co = mk(480, (im.naturalHeight || im.height) * k), cx = co.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, co.width, co.height); cx.drawImage(im, 0, 0, co.width, co.height); await write(d + 'sampul.jpg', await toBlob(co, 'image/jpeg', .85));
    Object.assign(p, { clips: [c], status: 'ready', error: '', script: sc }); await editProject(pid, q => { Object.assign(q, p, { rev: q.rev }); }); return { pid, cid: c.id };
  } catch (e) { await setStatus(pid, { status: 'error', error: job.cancelled ? 'Dibatalkan.' : fail(e, 'Pembuatan video gagal. Coba lagi.') }).catch(() => { }); throw e; }
}

// ---------- Video stok ----------
export async function stock(q, kind = 'video', page = 1) {
  const { pexels } = await settings(); if (!pexels) throw new UserError('Isi kunci Pexels di Pengaturan untuk mencari video stok. Kuncinya gratis di pexels.com/api.');
  const d = await http(`https://api.pexels.com/${kind === 'video' ? 'videos' : 'v1'}/search?query=${encodeURIComponent(q)}&per_page=15&orientation=portrait&page=${page | 0 || 1}`, { Authorization: pexels }, null, 25, 'Pexels');
  if (kind !== 'video') return (d.photos || []).map(v => ({ thumb: v.src.medium, url: v.src.portrait, by: v.photographer, kind: 'image' }));
  return (d.videos || []).flatMap(v => { const f = v.video_files.filter(f => f.file_type === 'video/mp4' && f.width >= 540).sort((a, b) => Math.abs(a.width - 1080) - Math.abs(b.width - 1080))[0]; return f ? [{ thumb: v.image, url: f.link, by: v.user.name, kind: 'video', dur: v.duration }] : []; });
}
export async function stockAdd(url, name, job) {
  let h = ''; try { h = new URL(url).hostname; } catch { } if (!/^https:/.test(url) || !/(^|\.)pexels\.com$/.test(h)) throw new UserError('Alamat stok tidak dikenal.'); let b; try { const r = await fetch(url, { referrerPolicy: 'no-referrer' }); if (!r.ok) throw 0; b = await r.blob(); } catch { throw new UserError('Video stok ini tidak bisa diambil. Coba pilih yang lain.'); }
  return addAsset(b, safeName(name, 'stok') + (b.type.startsWith('image') ? '.jpg' : '.mp4'), null, job);
}
async function stockPick(q, job) { if (!q || !(await settings()).pexels) return null; try { const r = await stock(q); return r[0] ? (await stockAdd(r[0].url, q, job)).id : null; } catch { job?.step(); return null; } }
export async function autoBroll(job, pid, cid) {
  const p = await ready(pid), c = getClip(p, cid), lib = (await index()).filter(a => a.kind === 'video' || a.kind === 'image'), items = [], ok = s => items.every(([u]) => Math.abs(s - u) > 5);
  for (const w of c.words) { const n = norm(w.w); if (n.length < 4 || STOP.has(n)) continue; const a = lib.find(a => (a.name.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).includes(n)); if (a && ok(w.s)) items.push([w.s, a]); }
  if ((await settings()).pexels) { const ss = sentences(c.words).filter(s => s.e - s.s > 1.5).slice(1), kw = c.keywords || []; for (const [i, s] of ss.entries()) { const q = kw[i] || (tags(s.t, 1)[0] || '').slice(1); if (q && ok(s.s) && items.length < 5) { job.step((i + 1) / (ss.length + 1), `Mencari B-roll: ${q}`); const id = await stockPick(q, job); if (id) items.push([s.s, (await index()).find(a => a.id === id)]); } } }
  if (!items.length) throw new UserError('Belum ada B-roll yang cocok. Tambahkan gambar atau video dengan nama sesuai topik (misalnya kopi.jpg), atau isi kunci Pexels di Pengaturan.');
  const broll = items.sort((a, b) => a[0] - b[0]).map(([s, a]) => ({ id: newId(4), asset: a.id, kind: a.kind, s: round(s), e: round(Math.min(c.range.e, s + 2.8)), mode: 'full', anim: 'fade', ken: true, chroma: { on: false, color: '#00ff00', tol: .35 } }));
  await editProject(pid, q => { const x = getClip(q, cid); x.broll = broll; x.crev = (x.crev || 0) + 1; }); return { count: broll.length };
}

// ---------- Subtitle ----------
const p2 = (n, k = 2) => String(n).padStart(k, '0'), tc = t => { const m = Math.round(t * 1000); return `${p2(Math.floor(m / 3600000))}:${p2(Math.floor(m / 60000) % 60)}:${p2(Math.floor(m / 1000) % 60)},${p2(m % 1000, 3)}`; };
export function outLines(c) { // lompatan jauh berarti kalimat lain, jangan digabung satu baris
  const jump = [0], ws = []; c.segs.slice(1).forEach((b, i) => jump.push(jump[i] + (Math.abs(b.s - c.segs[i].e) > 1.5 ? 1 : 0)));
  for (const w of c.words) { if (w.hide || w.cut) continue; const m = (w.s + w.e) / 2, a = toOut(c.segs, m), h = (w.e - w.s) / 2; if (a != null) ws.push({ ...w, s: Math.max(0, a - h), e: a + h, seg: jump[c.segs.findIndex(s => s.s - 1e-6 <= m && m < s.e)] }); } return lines(ws.sort((a, b) => a.s - b.s), 6);
}
export const srt = c => '\ufeff' + outLines(c).map((l, i) => `${i + 1}\n${tc(l.s)} --> ${tc(l.e)}\n${l.t}\n`).join('\n');
export { index, nap, putProject, sourcePath, total };
