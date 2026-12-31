// Render di browser: mesin gambar yang sama persis dengan pratinjau, lalu dikemas jadi MP4.
import { Renderer } from '../engine/draw.js';
import { ASPECTS, loadFonts } from '../engine/presets.js';
import { loadLut } from '../engine/grade.js';
import { loadPerson } from '../engine/person.js';
import { lenOf, toOut, toSrc, total } from '../engine/time.js';
import { UserError, clone, editProject, getClip, list, nap, phone, read, round, safeName, settings, write } from './gudang.js';
import { assetFile, index, loadImage } from './aset.js';
import { AudioBufferSource, CanvasSource, Reader, audioBuffer, mk, mp4Out, probe, toBlob, wholeSound } from './media.js';
import { makeMix } from './campur.js';
import { outLines, ready, srt } from './studio.js';
import { zip } from './zip.js';

async function freeName(title, end) { const have = new Set((await list('hasil')).map(n => n.toLowerCase())), b = safeName(title); for (let i = 1; ; i++) { const n = b + (i > 1 ? ` ${i}` : ''); if (!have.has((n + end).toLowerCase())) return n; } }
export function check(c) { const t = total(c.segs); if (t < .3) throw new UserError('Klip ini kosong. Kembalikan minimal satu potongan di timeline.'); if (t > 1800) throw new UserError('Satu klip maksimal 30 menit. Bagi videonya dengan mode Serial PART, atau pendekkan klipnya.'); }
async function scene(p, c, cap) { // semua gambar yang dibutuhkan satu klip
  const meta = Object.fromEntries((await index()).map(a => [a.id, a])), st = await settings(), imgs = {}, vids = {}; await loadFonts(Object.values(meta)); if (c.color.lut) await loadLut(c.color.lut); if (c.behind.on || c.broll.some(b => b.mode === 'behind')) await loadPerson().catch(() => { });
  for (const id of new Set([...c.broll.map(b => b.asset), c.wm.on && c.wm.asset, c.outro?.on && c.outro.asset].filter(Boolean))) if (meta[id]?.kind === 'image') { const f = await assetFile(id); if (f) { const im = await loadImage(f); imgs[id] = { im, w: im.naturalWidth, h: im.naturalHeight }; } }
  const f = await read(`proyek/${p.id}/${p.source.file}`); if (!f) throw new UserError('Video sumbernya sudah tidak ada.'); const main = await new Reader(f, cap).open();
  return { env: async (src) => { const rd = {}; for (const b of c.broll) if (meta[b.asset]?.kind === 'video' && src >= b.s && src < b.e) { vids[b.id] ||= await new Reader(await assetFile(b.asset), 1080).open(); rd[b.id] = await vids[b.id].at((src - b.s + (b.offset || 0)) % (meta[b.asset].dur || 1)); } return { main: await main.at(src), asset: (id, _, it) => imgs[id] || rd[it?.id] || null, presets: st.presets, brand: st.brand }; }, file: f, close: async () => { await main.close(); for (const v of Object.values(vids)) await v.close(); } };
}
const tenth = document.createElement('canvas');
function sharp(cv) { const w = tenth.width = 90, h = tenth.height = Math.round(90 * cv.height / cv.width), x = tenth.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = i => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; let m = 0, e = 0, n = 0; for (let y = 1; y < h; y++) for (let c = 1; c < w; c++) { const i = (y * w + c) * 4, v = g(i); m += v; e += Math.min(60, Math.abs(v - g(i - 4)) + Math.abs(v - g(i - w * 4))); n++; } m /= n; return e / n * (m < 30 || m > 230 ? .3 : 1); }
// Sampul: pilih bingkai paling tajam, lalu tulis hook atau judulnya.
export async function makeCover(p, c, S) {
  const [W, H] = ASPECTS[c.aspect], own = S || await scene(p, c, 1440), cv = mk(W, H), x = cv.getContext('2d', { alpha: false }), D = total(c.segs), plain = { ...c, hook: { ...c.hook, on: false }, cap: { ...c.cap, on: false }, cards: [], texts: [], part: { ...c.part, on: false }, bar: { ...c.bar, on: false }, wm: { ...c.wm, on: false } }; let best = [-1, 0];
  try {
    for (const k of [.03, .14, .3, .5, .72]) { const t = Math.min(D - .05, Math.max(.05, D * k)), R = new Renderer(W, H); R.frame(x, plain, t, { ...await own.env(toSrc(c.segs, t).src), still: true }); const v = sharp(cv); if (v > best[0] * 1.08) best = [v, t]; }
    const text = c.hook.text || c.title, full = { ...c, cap: { ...c.cap, on: false }, cards: [], texts: [], bar: { ...c.bar, on: false }, hook: { ...c.hook, on: true, text, dur: 999, scale: Math.max(1.15, c.hook.scale || 1), y: c.hook.y } }; new Renderer(W, H).frame(x, full, best[1], { ...await own.env(toSrc(c.segs, best[1]).src), still: true }); return await toBlob(cv, 'image/jpeg', .9);
  } finally { if (!S) await own.close(); }
}
export async function render(job, pid, cid, { res, fps }) {
  let err; for (const hw of phone ? ['no-preference', 'prefer-software'] : ['prefer-hardware', 'prefer-software']) try { return await attempt(job, pid, cid, res, fps, hw); } catch (e) { job.step(0, 'Mencoba lagi dengan mode aman'); if (e instanceof UserError) throw e; console.warn(hw, e); err = e; } throw new UserError('Render berhenti: ' + String(err?.message || err).slice(0, 240));
}
async function attempt(job, pid, cid, res, fps, hw) {
  const p = await ready(pid), c = clone(getClip(p, cid)); check(c); const k = (res === 720 ? 720 : 1080) / 1080, [aw, ah] = ASPECTS[c.aspect] || ASPECTS['9:16'], w = Math.floor(aw * k / 2) * 2, h = Math.floor(ah * k / 2) * 2, dur = lenOf(c); fps = fps === 60 ? 60 : 30; job.step(.01, 'Menyiapkan klip');
  const S = await scene(p, c, res === 720 ? 1080 : 1440), name = await freeName(c.title, '.mp4'), path = `hasil/${name}.mp4`, m = await mp4Out(path, dur);
  try {
    const mix = await makeMix(S.file, c, p.source.hasAudio, assetFile), au = mix.final(job, x => job.step(.02 + .08 * x, 'Mencampur suara'));
    const cv = mk(w, h), x = cv.getContext('2d', { alpha: false }), R = new Renderer(w, h), V = new CanvasSource(cv, { codec: 'avc', bitrate: Math.round(w * h * fps / (1080 * 1920 * 30) * 9e6), hardwareAcceleration: hw, keyFrameInterval: 2 }), A = new AudioBufferSource({ codec: 'aac', bitrate: 192000 });
    m.out.addVideoTrack(V, { frameRate: fps }); m.out.addAudioTrack(A); await m.out.start(); const n = Math.max(1, Math.round(dur * fps)); let sent = 0, more = true, last = performance.now();
    for (let i = 0; i < n; i++) {
      const t = i / fps; while (more && sent < t + .5) { const q = await au.next(); if (q.done) more = false; else { await A.add(audioBuffer(q.value)); sent += q.value[0].length / 48000; } }
      R.frame(x, c, t, await S.env(toSrc(c.segs, t).src)); await V.add(t, 1 / fps); if (performance.now() - last > 40) { await nap(); last = performance.now(); job.step(.1 + .86 * i / n, 'Merender gambar'); }
    }
    while (more) { const q = await au.next(); if (q.done) break; await A.add(audioBuffer(q.value)); } await m.done();
    job.step(.97, 'Membuat sampul'); const f = await read(path), q = await probe(f); if (Math.abs(q.dur - dur) > .6 || !q.hasAudio || !q.hasVideo) throw Error('hasilnya tidak utuh'); const cover = `${name} sampul.jpg`; try { await write('hasil/' + cover, await makeCover(p, c, S)); } catch (e) { console.warn('sampul', e); }
    const item = { id: job.id, file: `${name}.mp4`, cover, at: Date.now() / 1000, dur: round(dur, 2), w: q.w, h: q.h, size: f.size }; await editProject(pid, y => { const z = getClip(y, cid); z.exports = [item, ...(z.exports || []).slice(0, 9)]; if (z.post.status === 'draft') z.post.status = 'ready'; }); return item;
  } catch (e) { await m.stop(); throw e; } finally { await S.close(); }
}

// ---------- Paket untuk Premiere, DaVinci, After Effects, CapCut ----------
export async function exportKit(job, pid, cid) {
  const p = await ready(pid), c = clone(getClip(p, cid)), S = p.source; check(c); const fps = S.fps > 45 ? 60 : Math.abs(S.fps - 25) < .2 ? 25 : Math.abs(S.fps - 24) < .1 ? 24 : 30, dur = total(c.segs), F = t => Math.round(t * fps), dir = await freeName(c.title + ' paket editor', '.zip'), tmp = `proyek/${pid}/paket.mp4`, idx = await index(), out = [], files = {}, vids = [], auds = [];
  const src = await read(`proyek/${pid}/${S.file}`), rd = await new Reader(src, 1440).open(), w = Math.floor(rd.w / 2) * 2, h = Math.floor(rd.h / 2) * 2, cv = mk(w, h), x = cv.getContext('2d', { alpha: false }), m = await mp4Out(tmp, 999), au = (await makeMix(src, { ...c, music: {}, sfx: [], outro: null }, S.hasAudio, assetFile)).final(job);
  try {
    const V = new CanvasSource(cv, { codec: 'avc', bitrate: Math.round(w * h * fps / (1920 * 1080 * 30) * 12e6), keyFrameInterval: 1 }), A = new AudioBufferSource({ codec: 'aac', bitrate: 192000 }); m.out.addVideoTrack(V, { frameRate: fps }); m.out.addAudioTrack(A); await m.out.start(); const n = Math.max(1, F(dur)); let sent = 0, more = true;
    for (let i = 0; i < n; i++) { const t = i / fps; while (more && sent < t + .5) { const q = await au.next(); if (q.done) more = false; else { await A.add(audioBuffer(q.value)); sent += q.value[0].length / 48000; } } const f = await rd.at(toSrc(c.segs, t).src); if (f) x.drawImage(f.im, 0, 0, w, h); await V.add(t, 1 / fps); if (i % 12 === 0) { await nap(); job.step(.02 + .85 * i / n, 'Memotong video'); } }
    while (more) { const q = await au.next(); if (q.done) break; await A.add(audioBuffer(q.value)); } await m.done();
  } catch (e) { await m.stop(); throw e; } finally { await rd.close(); }
  out.push(['potongan.mp4', await read(tmp)], ['subtitle.srt', srt(c)]);
  const put = async (id, label) => { if (files[id]) return files[id]; const f = await assetFile(id); if (!f) return null; const n = `${label}-${id.slice(0, 4)}-${safeName(idx.find(a => a.id === id)?.name || id)}.${f.name.split('.').pop()}`; out.push([n, f]); return files[id] = n; };
  for (const b of c.broll) { const a = toOut(c.segs, b.s), z = toOut(c.segs, Math.max(b.s, b.e - .05)), f = await put(b.asset, 'broll'); if (f && a != null && z > a) vids.push([f, F(a), F(z), b.kind === 'image']); }
  const len = {}; for (const s of c.sfx) { const a = toOut(c.segs, s.t), f = await put(s.asset, 'sfx'); if (a != null && f) { len[s.asset] ??= (await wholeSound(await assetFile(s.asset), 20))[0].length / 48000; auds.push([f, F(a), F(Math.min(dur, a + Math.max(.1, len[s.asset])))]); } }
  if (c.music.asset) { const f = await put(c.music.asset, 'musik'); if (f) auds.push([f, 0, F(Math.min(dur, (await probe(await assetFile(c.music.asset))).dur))]); }
  const marks = [0]; let t = 0; for (const s of c.segs) marks.push(F(t += s.e - s.s)); out.push(['premiere-davinci.xml', xmeml(c, F(dur), fps, w, h, marks, vids, auds)], ['after-effects.jsx', '\ufeff' + jsx(c, dur, fps, marks.slice(1, -1).map(v => v / fps), vids, auds)], ['BACA DULU.txt', '\ufeff' + README]);
  job.step(.92, 'Mengemas'); await write(`hasil/${dir}.zip`, await zip(out.map(([n, b]) => [`${dir}/${n}`, b]))); const { remove } = await import('./gudang.js'); await remove(tmp); return { zip: dir + '.zip' };
}
const README = `Paket proyek dari Petik\r\n\r\nEkstrak dulu ZIP ini ke satu folder.\r\n\r\nAdobe Premiere Pro  : File > Import > premiere-davinci.xml\r\nDaVinci Resolve     : File > Import > Timeline > premiere-davinci.xml\r\nAfter Effects       : File > Scripts > Run Script File > after-effects.jsx\r\nCapCut (PC)         : buat proyek baru, seret potongan.mp4 ke timeline, lalu impor subtitle.srt lewat menu Teks\r\n\r\nBiarkan semua berkas di folder yang sama. Kalau aplikasi menanyakan lokasi berkas, arahkan ke folder ini.\r\nAnimasi teks khas Petik tidak ikut terbawa. Yang terbawa: potongan video, subtitle, B-roll, SFX, dan musik.\r\n`;
function xmeml(c, tot, fps, w, h, marks, vids, auds) {
  const x = s => String(s).replace(/[&<>"]/g, q => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[q]), rate = `<rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`, seen = {}, cut = 'potongan.mp4';
  const file = (f, n, v, a) => { if (seen[f]) return `<file id="${seen[f]}"/>`; const i = seen[f] = `file-${Object.keys(seen).length + 1}`; return `<file id="${i}"><name>${x(f)}</name><pathurl>${x(encodeURIComponent(f))}</pathurl>${rate}<duration>${n}</duration><media>${v ? `<video><samplecharacteristics>${rate}<width>${w}</width><height>${h}</height></samplecharacteristics></video>` : ''}${a ? '<audio><channelcount>2</channelcount></audio>' : ''}</media></file>`; };
  const item = (i, f, a, b, s, n, v, u) => `<clipitem id="${i}"><name>${x(f)}</name><enabled>TRUE</enabled><duration>${n}</duration>${rate}<start>${a}</start><end>${b}</end><in>${s}</in><out>${s + b - a}</out>${file(f, n, v, u)}${v ? '' : '<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>'}</clipitem>`, pairs = marks.slice(1).map((b, i) => [marks[i], b]).filter(([a, b]) => b > a);
  const v1 = pairs.map(([a, b], i) => item('v' + i, cut, a, b, a, tot, true, true)).join(''), v2 = vids.map(([f, a, b, im], i) => item('b' + i, f, a, b, 0, im ? b - a : 1e5, true, false)).join(''), a1 = pairs.map(([a, b], i) => item('a' + i, cut, a, b, a, tot, false, true)).join(''), tr = auds.filter(([, a, b]) => b > a).map(([f, a, b], i) => `<track>${item('s' + i, f, a, b, 0, b - a, false, true)}</track>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence id="petik"><name>${x(c.title)}</name><duration>${tot}</duration>${rate}<media><video><format><samplecharacteristics>${rate}<width>1080</width><height>1920</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format><track>${v1}</track>${v2 && `<track>${v2}</track>`}</video><audio><track>${a1}</track>${tr}</audio></media></sequence></xmeml>`;
}
function jsx(c, dur, fps, cuts, vids, auds) {
  const d = { name: c.title, video: 'potongan.mp4', dur: round(dur), fps, cuts: cuts.map(v => round(v)), subs: outLines(c).map(l => [round(l.s), round(l.e), l.t]), broll: vids.map(([f, a, b]) => [f, a / fps, b / fps]), audio: auds.map(([f, a]) => [f, a / fps]) };
  return 'var D = ' + JSON.stringify(d).replace(/[\u007f-\uffff]/g, q => '\\u' + q.charCodeAt(0).toString(16).padStart(4, '0')) + `;
(function () {
  var dir = File($.fileName).parent;
  app.beginUndoGroup("Petik");
  function imp(n) { return app.project.importFile(new ImportOptions(File(dir.fsName + "/" + n))); }
  var comp = app.project.items.addComp(D.name.substr(0, 60), 1080, 1920, 1, D.dur, D.fps), base = imp(D.video), pts = [0].concat(D.cuts).concat([D.dur]), i, l;
  for (i = 0; i < pts.length - 1; i++) { l = comp.layers.add(base); l.inPoint = pts[i]; l.outPoint = pts[i + 1]; fit(l); }
  function fit(l) { var s = Math.max(1080 / l.source.width, 1920 / l.source.height) * 100; l.property("Scale").setValue([s, s]); }
  for (i = 0; i < D.broll.length; i++) { l = comp.layers.add(imp(D.broll[i][0])); l.startTime = D.broll[i][1]; l.outPoint = D.broll[i][2]; fit(l); }
  for (i = 0; i < D.audio.length; i++) { l = comp.layers.add(imp(D.audio[i][0])); l.startTime = D.audio[i][1]; }
  for (i = 0; i < D.subs.length; i++) {
    l = comp.layers.addText(D.subs[i][2]); l.inPoint = D.subs[i][0]; l.outPoint = D.subs[i][1];
    var p = l.property("Source Text"), t = p.value; t.fontSize = 72; t.fillColor = [1, 1, 1]; t.applyStroke = true; t.strokeColor = [0, 0, 0]; t.strokeWidth = 8; t.strokeOverFill = false; t.justification = ParagraphJustification.CENTER_JUSTIFY; p.setValue(t);
    l.property("Position").setValue([540, 1420]);
  }
  comp.openInViewer(); app.endUndoGroup();
})();
`;
}
