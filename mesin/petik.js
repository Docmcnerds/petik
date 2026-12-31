// Pengganti server: setiap perintah antarmuka dijawab langsung di halaman ini.
import * as G from './gudang.js';
import * as K from './koreksi.js';
import * as M from './momen.js';
import { keepHook } from '../engine/time.js';
import { addAsset, delAsset, index, kindOf } from './aset.js';
import { catalog } from './bunyi.js';
import { SIZES } from './ucap.js';
import * as S from './studio.js';
import * as B from './bahasa.js';
import * as SO from './sosial.js';
import * as T from './tayang.js';
import { zip } from './zip.js';
import { CAPS } from '../engine/presets.js';
import * as L from './tautan.js';
import { check, exportKit, makeCover, render } from './render.js';
export { fileUrl } from './aset.js';
export const VERSION = '2.3.1';
const { UserError, Job, addJob, editProject, getClip, loadProject, newId, clone } = G;
const bump = c => { c.crev = (c.crev || 0) + 1; }, open = s => ({ provider: s.provider, model: s.model, telinga: s.telinga, brand: s.brand, presets: s.presets, censor: s.censor, istilah: s.istilah, hasKey: !!s.key, hasPexels: !!s.pexels });
function opts(q) { const n = (k, d, a, b) => { const v = parseFloat(q[k]); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }, o = { lang: String(q.lang || 'auto').slice(0, 40), mode: ['auto', 'whole', 'series'].includes(q.mode) ? q.mode : 'auto', want: Math.round(n('want', 10, 1, 40)), lo: n('lo', 20, 5, 300), hi: n('hi', 60, 8, 600), part: n('part', 60, 15, 600), focus: String(q.focus || '').slice(0, 300), tidy: ['1', 'true', true].includes(q.tidy), look: q.look === 'split' ? 'split' : 'auto', cap: CAPS[q.cap] ? q.cap : '', sub: ['id', 'en'].includes(q.sub) ? q.sub : '' }; if (o.hi < o.lo + 3) o.hi = o.lo + 3; return o; }
async function blank(name, kind) { const t = Date.now() / 1000; return G.putProject({ id: newId(), name: G.safeName(name, 'Proyek baru', 90), kind, created: t, status: 'importing', error: '', source: null, words: [], clips: [], lang: 'id', rev: 0 }); }
// Selama kunci ini dipegang, tab lain tahu bahwa impornya masih berjalan.
const long = (pid, f) => job => G.lock('kerja-' + pid, () => f(job));
const R = {
  'GET state': async () => ({ version: VERSION, settings: open(await G.settings()), assets: await index(), builtin: catalog, whisperSizes: SIZES, free: await G.room(), place: { kind: G.place.kind, name: G.place.name, can: G.place.can } }),
  async 'POST settings'({ b }) {
    const cur = await G.settings(), o = {}; if (b.provider === 'manual' || M.API[b.provider]) { o.provider = b.provider; if (b.provider !== cur.provider) o.key = o.model = ''; }
    for (const k of ['key', 'pexels']) if (typeof b[k] === 'string') { const v = b[k].trim(); if (/[^\x21-\x7e]/.test(v)) throw new UserError('Kunci API berisi karakter yang tidak wajar. Salin ulang kuncinya.'); o[k] = v; }
    if (typeof b.model === 'string') o.model = b.model.trim().slice(0, 120); if (SIZES[b.telinga]) o.telinga = b.telinga; if (Array.isArray(b.istilah)) o.istilah = [...new Set(b.istilah.map(x => M.textOf(x, 60).trim()).filter(Boolean))].slice(0, 60); if (b.brand) o.brand = { ...cur.brand, ...Object.fromEntries(Object.entries(b.brand).filter(([k]) => k in G.DEFAULTS.brand)) }; for (const k of ['presets', 'censor']) if (Array.isArray(b[k])) o[k] = b[k].slice(0, 200); return open(await G.saveSettings(o));
  },
  'GET models': async () => ({ models: await M.listModels() }),
  async 'GET projects'() { const l = await G.allProjects(); const puncak = l.filter(p => p.status === 'ready' && p.clips?.length && p.source?.w).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 3).flatMap(p => [...p.clips].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 3).map(({ exports: _, ...c }) => ({ ...clone(c), pid: p.id }))).slice(0, 3); return { puncak, projects: l.map(({ id, name, created, updated, kind, status, error, source, clips, asal }) => ({ id, name, created, updated, kind, status, error, source, asal, clipCount: (clips || []).length })).sort((a, b) => (b.updated || 0) - (a.updated || 0)) }; },
  async 'PUT projects/upload'({ q, file }) { if (kindOf(file) !== 'video') throw new UserError('Pilih berkas video (MP4, MOV, MKV, atau WEBM).'); const o = opts(q), p = await blank(file.name.replace(/\.[^.]+$/, ''), o.mode === 'series' ? 'series' : 'clip'); addJob(new Job('import', `Impor ${p.name}`, p.id), long(p.id, j => S.ingest(j, p.id, o, file))); return { id: p.id }; },
  'GET tautan': async () => ({ siap: await L.hidup() }), 'POST tautan/perbarui': () => L.perbarui(),
  // Video dari tautan: diunduh dulu ke folder proyek, lalu masuk alur impor yang sama
  async 'POST projects/link'({ b }) {
    const t = L.baca(b.url); if (!t) throw new UserError('Tautannya tidak valid. Tempel alamat lengkap, misalnya https://youtu.be/…'); const w = k => Math.max(0, Math.min(36e4, Math.round(+b[k]) || 0)), dari = w('dari'), sampai = w('sampai'); if (sampai && sampai <= dari) throw new UserError('Menit selesai harus sesudah menit mulai.');
    if (!t.langsung || dari || sampai) { const s = await L.hidup(); if (s !== 'ya') throw new UserError(s === 'ditolak' ? 'Browser memblokir sambungan ke Petik Tautan.' : 'Petik Tautan belum menyala.', 409, { pembantu: s }); }
    const o = opts(b), p = await blank('Video dari ' + t.situs, o.mode === 'series' ? 'series' : 'clip');
    addJob(new Job('import', `Ambil dari ${t.situs}`, p.id), long(p.id, async j => {
      let v; try { v = await L.ambil(j, t.url, { dari, sampai }, `proyek/${p.id}/`); if (!v.file?.size) throw new UserError('Tautan itu tidak berisi video.'); } catch (e) { await editProject(p.id, q => { q.status = 'error'; q.error = j.cancelled ? 'Dibatalkan.' : e instanceof UserError ? e.message : 'Video dari tautan ini gagal diambil. Coba lagi.'; q.asal = t.url; }).catch(() => { }); throw e; }
      await editProject(p.id, q => { if (v.title) q.name = G.safeName(v.title, q.name, 90); q.asal = t.url; }); try { return await S.ingest(j, p.id, o, v.file); } finally { await G.remove(v.path).catch(() => { }); }
    })); return { id: p.id };
  },
  async 'POST script'({ b }) {
    const kind = b.kind === 'ad' ? 'ad' : 'idea'; if (kind === 'idea' && !String(b.info || '').trim()) throw new UserError('Tulis idenya dulu, minimal satu kalimat.'); if (kind === 'ad' && !String(b.name || '').trim()) throw new UserError('Isi nama produknya dulu.'); if (b.how === 'prompt') return { prompt: M.promptFor(kind, b) };
    const d = b.how === 'paste' ? M.parse(b.answer) : b.how === 'ai' ? M.parse(await M.ask(M.promptFor(kind, b))) : S.draft(kind, b), sc = (Array.isArray(d.scenes) ? d.scenes : []).filter(s => s?.text).slice(0, 20).map(s => ({ text: M.textOf(s.text, 600), visual: M.textOf(s.visual, 500), keyword: M.textOf(s.keyword, 60) })); if (!sc.length) throw new UserError('Naskah dari AI tidak berisi adegan. Coba minta ulang.');
    return { title: M.textOf(d.title, 90), hook: M.textOf(d.hook, 80), caption: M.textOf(d.caption, 600), hashtags: M.tagList(d.hashtags), scenes: sc };
  },
  async 'POST generate'({ b }) { if (!b.script) throw new UserError('Buat naskahnya dulu.'); const p = await blank(b.script.title || 'Video baru', b.kind === 'ad' ? 'ad' : 'idea'); addJob(new Job('generate', `Membuat ${p.name}`, p.id), long(p.id, j => S.generate(j, p.id, b))); return { id: p.id }; },
  'GET projects/:pid': ({ pid }) => loadProject(pid),
  'GET projects/:pid/peaks': async ({ pid }) => await G.readJson(`proyek/${G.checkId(pid)}/gelombang.json`, []),
  async 'PATCH projects/:pid'({ pid, b }) { const p = await editProject(pid, p => { if (b.name) p.name = G.safeName(b.name, p.name, 90); if (b.notice === '') p.notice = ''; }); return { rev: p.rev, name: p.name }; },
  async 'DELETE projects/:pid'({ pid }) { await loadProject(pid); if (G.busy(pid)) throw new UserError('Proyek ini masih diproses. Batalkan prosesnya dulu.'); await G.lock(pid, () => G.remove('proyek/' + pid)); return { ok: true }; },
  async 'PUT projects/:pid/clips/:cid'({ pid, cid, b }) {
    const c = clone(b.clip); if (c?.id !== cid) throw new UserError('Data klip tidak valid.');
    await editProject(pid, p => { const old = getClip(p, cid); if (b.crev != null && b.crev !== (old.crev || 0)) throw new UserError('Klip ini diubah dari tab lain.', 409, { clip: old }); const D = p.source.dur, segs = c.segs.filter(s => s.e - s.s > .04).map(s => ({ ...s, s: Math.max(0, s.s), e: Math.min(D, s.e) })); if (!segs.length) throw new UserError('Klip harus punya minimal satu potongan.'); c.segs = segs; for (const k of ['exports', 'people', 'cuts', 'post']) if (k in old) c[k] = old[k]; c.crev = (old.crev || 0) + 1; p.clips = p.clips.map(x => x.id === cid ? c : x); }); return { crev: c.crev };
  },
  async 'POST projects/:pid/clips'({ pid, b }) {
    await S.ready(pid); const st = await G.settings(), ids = new Set(b.ids || []); let c = null;
    await editProject(pid, async p => {
      const mine = p.clips.filter(x => ids.has(x.id));
      if (b.op === 'new') { if (b.e - b.s < 1) throw new UserError('Klip minimal 1 detik.'); c = await S.build(p, st, { start: b.s, end: b.e, title: M.textOf(b.title, 90) || 'Klip baru', hashtags: M.tags(p.words.filter(w => w.s >= b.s && w.e <= b.e).map(w => w.w).join(' ')) }); p.clips.unshift(c); }
      else if (b.op === 'copy') { const i = p.clips.findIndex(x => x.id === b.cid); if (i < 0) getClip(p, b.cid); c = { ...clone(p.clips[i]), id: newId(), title: p.clips[i].title + ' (salinan)', crev: 0, exports: [], post: { status: 'draft', date: '' } }; p.clips.splice(i + 1, 0, c); }
      else if (b.op === 'delete') { if ([...G.jobs.values()].some(j => ids.has(j.cid) && !j.finished)) throw new UserError('Klip ini masih diproses. Batalkan prosesnya dulu.'); p.clips = p.clips.filter(x => !ids.has(x.id)); }
      else if (b.op === 'restore') { G.checkId(b.clip?.id); if (p.clips.every(x => x.id !== b.clip.id)) p.clips.splice(Math.min(b.at | 0, p.clips.length), 0, clone(b.clip)); }
      else if (b.op === 'style') for (const x of mine) { for (const k of ['cap', 'hook', 'color', 'trans', 'cam', 'music', 'bar', 'wm', 'aspect', 'mask', 'audio']) if (k in b.style) x[k] = b.style[k] && typeof b.style[k] === 'object' ? { ...x[k], ...b.style[k] } : b.style[k]; if (b.style.mode) { const was = { ...x.layout }; x.layout.mode = b.style.mode; x.hook = keepHook(x.hook, was, x.layout); } bump(x); }
      else if (b.op === 'split') { const L = clone(b.layout); for (const x of mine) { const was = { ...x.layout }; Object.assign(x.layout, L); x.hook = keepHook(x.hook, was, x.layout); bump(x); } if (b.keep) p.split = L; }
      else if (b.op === 'series') { const l = [...mine].sort((x, y) => x.range.s - y.range.s); l.forEach((x, i) => { x.part = { on: true, n: i + 1, total: l.length }; bump(x); }); }
      else if (b.op === 'polos') for (const x of mine) { if (x.hook.on) { x.hook.on = false; bump(x); } }
      else if (b.op === 'post') { c = getClip(p, b.cid); c.post = { ...c.post, status: ['draft', 'ready', 'posted'].includes(b.status) ? b.status : c.post.status, date: String(b.date ?? c.post.date ?? '').slice(0, 16) }; if (b.texts) c.post.texts = Object.fromEntries(Object.keys(SO.NAMA).filter(k => b.texts[k]).map(k => [k, { title: M.textOf(b.texts[k].title, 255), text: M.textOf(b.texts[k].text, 5000) }])); bump(c); }
      else throw new UserError('Perintah tidak dikenal.');
    }); return { clip: c && clone(c) };
  },
  async 'POST projects/:pid/clips/:cid/tidy'({ pid, cid, b }) { const p = await S.ready(pid); return { segs: await S.tight(p, b.clip || getClip(p, cid), Math.max(.15, Math.min(3, +b.gap || .5)), b.fillers !== false) }; },
  async 'POST projects/:pid/clips/:cid/frame'({ pid, cid }) { const p = await S.ready(pid); return addJob(new Job('frame', 'Melacak wajah', pid, cid), async j => { const c = clone(getClip(p, cid)); j.step(.01, 'Melacak wajah'); await S.frameClip({ ...p, split: null }, c, j, x => j.step(x)); await editProject(pid, q => { const x = getClip(q, cid); x.people = c.people; x.cuts = c.cuts; x.layout.keys = c.layout.keys; if (!p.split) { x.layout.a = c.layout.a; x.layout.b = c.layout.b; } bump(x); }); return { keys: c.layout.keys.length, people: c.people.length }; }).view(); },
  async 'POST projects/:pid/clips/:cid/broll'({ pid, cid }) { await S.ready(pid); return addJob(new Job('broll', 'Mencari B-roll', pid, cid), j => S.autoBroll(j, pid, cid)).view(); },
  async 'POST projects/:pid/clips/:cid/export'({ pid, cid }) { const p = await S.ready(pid); return addJob(new Job('project', `Paket editor: ${getClip(p, cid).title}`, pid, cid), j => exportKit(j, pid, cid)).view(); },
  async 'GET projects/:pid/clips/:cid/srt'({ pid, cid }) { const c = getClip(await loadProject(pid), cid); return { name: G.safeName(c.title) + '.srt', text: S.srt(c) }; },
  async 'POST projects/:pid/transkrip'({ pid, b }) { const p = await S.ready(pid); if (G.busy(pid)) throw new UserError('Tunggu pekerjaan lain di proyek ini selesai dulu.'); return addJob(new Job('transkrip', `Transkrip ulang ${p.name}`, pid), j => S.dengarUlang(j, pid, b.lang)).view(); },
  async 'POST projects/:pid/kata'({ pid, b }) { let r; await S.ready(pid); await editProject(pid, p => { r = K.terapkan(p, (b.ganti || []).slice(0, 2000).map(x => ({ ids: (x.ids || []).map(String), ke: M.textOf(x.ke, 200) }))); r.klip.forEach(bump); }); return { count: r.n, clips: r.klip.length }; },
  async 'POST projects/:pid/split'({ pid }) { const p = await S.ready(pid); return addJob(new Job('split', 'Mencari kamera', pid), j => S.autoSplit(p, j)).view(); },
  async 'POST projects/:pid/ai'({ pid, b }) {
    const p = await S.ready(pid), c = b.cid ? getClip(p, b.cid) : null, q = { ...opts(b), lang: M.textOf(b.lang, 40) }; if (!p.words.length) throw new UserError('Video ini tidak punya ucapan yang terdeteksi, jadi AI tidak punya bahan.'); const tanya = async () => b.task === 'koreksi' ? K.perintah(p.words, (await G.settings()).istilah) : M.promptFor(b.task, q, p, c); if (b.how === 'prompt') return { prompt: await tanya() };
    const d = M.parse(b.how === 'paste' ? b.answer : await M.ask(await tanya())); if (b.task === 'koreksi') return { saran: K.saran(p.words, d) };
    if (b.task === 'moments') { const found = M.cleanMoments(d, p.words, p.source.dur); return { job: addJob(new Job('moments', `Menyiapkan ${found.length} klip`, pid), async j => { const st = await G.settings(), clips = []; for (const f of found) clips.push(await S.build(p, st, f, q)); await S.frameAll(j, p, clips, .02, .98); await editProject(pid, x => { x.clips = [...clips, ...x.clips]; }); return { count: clips.length }; }).view() }; }
    if (b.task === 'hooks') { const h = (Array.isArray(d.hooks) ? d.hooks : []).filter(Boolean).map(x => M.textOf(x, 80)); if (!h.length) throw new UserError('Jawaban AI tidak berisi hook. Coba minta ulang.'); return { hooks: h.slice(0, 8), title: M.textOf(d.title, 90), caption: M.textOf(d.caption, 600), hashtags: M.tagList(d.hashtags) }; }
    if (b.task === 'sebar') { const o = {}, tag = M.tagList(d.hashtags); for (const k of Object.keys(SO.NAMA)) { const v = typeof d[k] === 'string' ? { text: d[k] } : d[k]; if (v?.text) o[k] = { title: M.textOf(v.title, k === 'youtube' ? 100 : 255) || SO.teks(k, c).title, text: M.textOf(v.text, k === 'tiktok' ? 2200 : 5000) }; } if (!Object.keys(o).length) throw new UserError('Jawaban AI tidak berisi teks postingan. Coba minta ulang.'); return { texts: o, hashtags: tag }; }
    const from = B.asliTeks(c).words, L = d.lines || [], src = M.lines(from); if (L.length !== src.length) throw new UserError(`Jumlah baris terjemahan (${L.length}) tidak sama dengan aslinya (${src.length}). Minta AI mengulang dengan jumlah baris yang sama.`); const out = [];
    src.forEach((l, i) => { const tok = String(L[i]).split(/\s+/).filter(Boolean); if (!tok.length) tok.push('…'); const st = (l.e - l.s) / tok.length; tok.forEach((k, n) => out.push({ id: 't' + out.length, w: k, s: G.round(l.s + n * st), e: G.round(l.s + (n + 1) * st) })); }); return { words: out };
  },
  // Terjemahan caption di perangkat ini. salinan: bahasa keduanya jadi klip tersendiri.
  async 'POST projects/:pid/translate'({ pid, b, q }) {
    const p = await S.ready(pid), to = b.to || q.to, ids = b.ids || [q.cid]; if (!B.BISA[p.lang]?.includes(to)) throw new UserError(p.lang === to ? `Ucapannya sudah berbahasa ${B.NAMA[to]}.` : 'Terjemahan otomatis baru tersedia untuk Indonesia dan Inggris.'); const list = ids.map(i => getClip(p, i)).filter(c => B.asliTeks(c).words.length); if (!list.length) throw new UserError('Klip ini tidak punya ucapan yang bisa diterjemahkan.');
    return addJob(new Job('translate', `Terjemahan ${B.NAMA[to]}`, pid, list.length === 1 ? list[0].id : null), async j => {
      for (const [i, c] of list.entries()) { const punya = (c.sub || 'asli') === to || c.subs?.[to]; if (punya && !b.copy) { await editProject(pid, y => { const k = y.clips.findIndex(z => z.id === c.id), n = k < 0 ? null : B.pakai(y.clips[k], to); if (!n || n === y.clips[k]) return false; y.clips[k] = n; bump(n); }); continue; } const T = await B.terjemahkan(j, c, p.lang, to, (x, n) => j.step((i + x) / list.length, n)); await editProject(pid, y => { const k = y.clips.findIndex(z => z.id === c.id); if (k < 0) return false; const old = y.clips[k]; if (b.copy) y.clips.splice(k + 1, 0, { ...B.tambah({ ...clone(old), id: newId(), exports: [], post: { status: 'draft', date: '' } }, to, T), crev: 0 }); else { y.clips[k] = B.tambah(old, to, T); bump(y.clips[k]); } }); } return { count: list.length };
    }).view();
  },
  'POST projects/:pid/clips/:cid/translate': ({ pid, cid, q }) => R['POST projects/:pid/translate']({ pid, b: { ids: [cid], to: q.to }, q }),
  // Semua hasil dalam satu ZIP: video, sampul, dan teks siap tempel
  async 'POST unduh'({ b }) {
    const files = [], names = new Set(); let size = 0; for (const { pid, cid } of b.items || []) { const c = getClip(await loadProject(pid), cid), e = c.exports?.[0], f = e && await G.read('hasil/' + e.file); if (!f) continue; const base = e.file.replace(/\.mp4$/, ''); if (names.has(base)) continue; names.add(base); files.push([`${base}.mp4`, f]); size += f.size; const s = e.cover && await G.read('hasil/' + e.cover); if (s) files.push([`${base}.jpg`, s]); files.push([`${base}.txt`, `\ufeffJudul\r\n${c.title}\r\n\r\nCaption\r\n${c.caption || ''}\r\n\r\nHashtag\r\n${c.hashtags.join(' ')}\r\n`]); }
    if (!files.length) throw new UserError('Belum ada klip yang sudah dirender.'); if (size > 3.9e9) throw new UserError('Totalnya lebih dari 4 GB. Pilih sebagian klip dulu, atau salin langsung dari folder hasil.'); return { name: `Petik ${names.size} klip.zip`, count: names.size, blob: await zip(files) };
  },
  async 'POST render'({ b }) { const p = await S.ready(b.pid), out = [], todo = []; for (const id of b.ids || []) { const c = getClip(p, id); if ([...G.jobs.values()].some(j => j.kind === 'render' && j.cid === id && !j.finished)) { if (b.ids.length === 1) throw new UserError('Klip ini sudah ada di antrean render.'); continue; } check(c); todo.push(c); } for (const c of todo) out.push(addJob(new Job('render', c.title, p.id, c.id), async j => { const r = await render(j, p.id, c.id, b); if (b.kirim) await T.kirim({ items: [{ pid: p.id, cid: c.id, eid: r.id }], to: b.kirim }); return r; }).view()); return { jobs: out }; },
  async 'GET projects/:pid/clips/:cid/cover'({ pid, cid }) { const p = await S.ready(pid), c = getClip(p, cid); return { name: G.safeName(c.title) + ' sampul.jpg', blob: await makeCover(p, c) }; },
  'GET jobs': () => ({ jobs: [...G.jobs.values()].map(j => j.view()) }),
  async 'POST jobs/:id/cancel'({ id }) { const queued = G.jobs.get(id)?.state === 'queued', j = G.cancelJob(id); if (queued && ['import', 'generate'].includes(j.kind)) await S.setStatus(j.pid, { status: 'error', error: 'Dibatalkan sebelum mulai.' }).catch(() => { }); return j.view(); },
  'PUT assets': ({ q, file }) => addAsset(file, file.name, q.as),
  async 'DELETE assets/:id'({ id }) { await delAsset(id); return { ok: true }; },
  'GET stock': async ({ q }) => { if (!q.q?.trim()) throw new UserError('Tulis kata kunci dulu.'); return { items: await S.stock(q.q.trim().slice(0, 80), q.kind, q.page) }; },
  'POST stock': ({ b }) => S.stockAdd(String(b.url), b.name),
  async 'GET gallery'() { const sent = (await T.riwayat()).filter(x => x.state !== 'gagal'), have = new Set(await G.list('hasil')), out = []; for (const p of await G.allProjects()) for (const c of p.clips || []) { const exports = (c.exports || []).filter(e => have.has(e.file)); if (exports.length || c.post.date || c.post.status === 'posted') out.push({ pid: p.id, project: p.name, cid: c.id, title: c.title, caption: c.caption, hashtags: c.hashtags, score: c.score, post: c.post, exports, sent: sent.filter(x => x.cid === c.id).map(({ platform, state, url, at }) => ({ platform, state, url, at })) }); } return { items: out.sort((a, b) => (b.exports[0]?.at || 0) - (a.exports[0]?.at || 0)), kits: [...have].filter(n => n.endsWith('.zip')) }; },
  async 'DELETE gallery/:pid/:cid/:id'({ pid, cid, id }) { await editProject(pid, async p => { const c = getClip(p, cid); for (const e of c.exports || []) if (e.id === id) { await G.remove('hasil/' + e.file); if (e.cover) await G.remove('hasil/' + e.cover); } c.exports = c.exports.filter(e => e.id !== id); }); return { ok: true }; },
  async 'DELETE kits/:name'({ name }) { if (!/^[^\/\\]+\.zip$/.test(name)) throw new UserError('Berkas tidak dikenal.'); await G.remove('hasil/' + name); return { ok: true }; },
  // Akun, unggahan, analisis, dan kampanye
  'GET akun': async () => ({ list: await SO.daftar(), back: SO.alamatMasuk(), origin: location.origin }),
  'POST akun/selesai': ({ b }) => SO.selesai(b),
  'GET akun/tiktok/info': () => SO.infoTiktok(),
  'POST akun/:id': async ({ id, b }) => ({ list: await SO.atur(id, b) }),
  'POST akun/:id/masuk': ({ id }) => SO.mulai(id),
  'DELETE akun/:id': async ({ id }) => ({ list: await SO.putus(id) }),
  'GET tayang': async () => ({ items: await T.riwayat() }),
  'POST tayang': ({ b }) => T.kirim(b),
  'POST tayang/:id/ulang': ({ id }) => T.ulang(id),
  'DELETE tayang/:id': async ({ id }) => { await T.lupakan(id); return { ok: true }; },
  'POST teks': async ({ b }) => { const c = getClip(await loadProject(b.pid), b.cid); return { texts: Object.fromEntries(Object.keys(SO.NAMA).map(k => [k, T.teksKlip(k, c)])), title: c.title, hashtags: c.hashtags }; },
  'GET analisis': async ({ q }) => q.last ? await T.terakhir() : T.analisis(q.days),
  async 'POST analisis/ai'({ b }) { const d = await T.terakhir(); if (!d) throw new UserError('Muat angkanya dulu.'); if (b.how === 'prompt') return { prompt: T.promptAnalisis(d) }; return T.bacaSaran(b.how === 'paste' ? b.answer : await M.ask(T.promptAnalisis(d))); },
  'GET kampanye': async () => ({ items: await T.kampanye() }),
  'POST kampanye': async ({ b }) => ({ items: await T.simpanKampanye(b) }),
  'DELETE kampanye/:id': async ({ id }) => ({ items: await T.hapusKampanye(id) }),
  'POST kampanye/:id/tautan': async ({ id, b }) => ({ items: await T.tautan(id, b) }),
  // Watermark dari Pengaturan dipasang ke semua klip yang sudah ada
  async 'POST watermark'() { const wm = S.wmOf((await G.settings()).brand); if (!wm.on) throw new UserError('Isi teks atau logo watermark dan nyalakan dulu.'); let n = 0; for (const p of await G.allProjects()) if (p.status === 'ready' && p.clips?.length) await editProject(p.id, q => { for (const c of q.clips) { c.wm = { ...wm }; bump(c); n++; } }); return { count: n }; },
};
const routes = Object.entries(R).map(([k, f]) => { const [m, p] = k.split(' '), keys = []; return { m, f, keys, fixed: !p.includes(':'), re: new RegExp('^' + p.replace(/:(\w+)/g, (_, n) => { keys.push(n); return '([^/]+)'; }) + '$') }; }).sort((a, b) => b.fixed - a.fixed);
export async function call(method, url, b, file) {
  const [path, qs = ''] = url.split('?'), q = Object.fromEntries(new URLSearchParams(qs));
  for (const r of routes) { if (r.m !== method) continue; const m = path.match(r.re); if (m) return r.f({ b: b || {}, q, file, ...Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }); } throw new UserError('Perintah tidak dikenal: ' + path, 404);
}
// Proyek yang terputus karena tab ditutup ditandai jelas, bukan menggantung selamanya.
export async function recover() {
  const held = new Set(((await navigator.locks?.query?.())?.held || []).map(l => l.name)); for (const p of await G.allProjects()) if (p.status === 'importing' && !held.has('petik-kerja-' + p.id) && !G.busy(p.id)) await S.setStatus(p.id, { status: 'error', error: 'Halaman tertutup sebelum selesai. Hapus proyek ini, lalu impor ulang.' });
}
addEventListener('beforeunload', e => { if (G.anyBusy()) { e.preventDefault(); e.returnValue = ''; } });
export { G as gudang };
