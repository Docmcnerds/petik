// Penyimpanan, kunci, dan antrean kerja. Semuanya di perangkat pengguna: folder pilihan (Edge/Chrome di PC) atau ruang simpan browser.
export class UserError extends Error { constructor(m, status = 400, data) { super(m); this.status = status; this.data = data; } }
export const newId = (n = 5) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
export const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;
export const clone = o => JSON.parse(JSON.stringify(o));
export const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820;
export function safeName(s, fallback = 'klip', limit = 60) {
  s = String(s || '').replace(/[<>:"/\\|?*\x00-\x1f%#…]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, ''); if (s.length > limit) { const k = s.lastIndexOf(' ', limit); s = s.slice(0, k > limit * .6 ? k : limit); }
  s = s.replace(/^[ .]+|[ .,;]+$/g, '');
  return !s || /^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)/i.test(s) ? fallback : s;
}
export function checkId(i) { if (typeof i !== 'string' || !/^[a-f0-9]{6,32}$/.test(i)) throw new UserError('ID tidak valid.'); return i; }
// Memberi giliran ke antarmuka. MessageChannel tidak diperlambat saat tab di belakang, tidak seperti setTimeout.
const napCh = new MessageChannel(), napQ = []; napCh.port1.onmessage = () => napQ.shift()?.();
export const nap = () => new Promise(r => { napQ.push(r); napCh.port2.postMessage(0); });

// ---------- Catatan kecil (IndexedDB): pengaturan dan izin folder ----------
const db = new Promise((ok, no) => { const r = indexedDB.open('petik', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
db.catch(() => { });
const kv = async (mode, f) => { const t = (await db).transaction('kv', mode), q = f(t.objectStore('kv')); return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
export const kvGet = k => kv('readonly', s => s.get(k)), kvSet = (k, v) => kv('readwrite', s => s.put(v, k)), kvDel = k => kv('readwrite', s => s.delete(k));

// ---------- Ruang kerja ----------
let root = null; export const place = { kind: 'browser', name: '', pending: null, can: 'showDirectoryPicker' in window };
export const rootHandle = () => root;
const opfs = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('petik', { create: true });
export async function openStore() {
  if (!isSecureContext || !navigator.storage?.getDirectory || !('createWritable' in (window.FileSystemFileHandle?.prototype || {}))) throw new UserError('Browser ini belum bisa menjalankan Petik. Pakai Edge atau Chrome terbaru di PC, atau Safari di iPhone dengan iOS 26 ke atas.');
  const h = place.can ? await kvGet('folder').catch(() => null) : null;
  if (h) { if (await h.queryPermission({ mode: 'readwrite' }) === 'granted') try { await useFolder(h); return true; } catch { } place.pending = h; place.name = h.name; return false; }
  root = await opfs(); place.kind = 'browser'; place.name = ''; return true;
}
async function useFolder(h) { try { for await (const _ of h.keys()) break; } catch { throw new UserError(`Folder “${h.name}” tidak ditemukan. Mungkin sudah dipindah atau drive-nya dilepas.`); } root = h; Object.assign(place, { kind: 'folder', name: h.name, pending: null }); }
export async function reopenFolder() { const h = place.pending; if (await h.requestPermission({ mode: 'readwrite' }) !== 'granted') return false; await useFolder(h); return true; }
export async function useBrowser() { await kvDel('folder'); place.pending = null; place.kind = 'browser'; place.name = ''; root = await opfs(); }
export async function pickFolder(note, agree) { // agree: ditanya dulu bila folder itu sudah berisi proyek Petik
  let h; try { h = await window.showDirectoryPicker({ id: 'petik', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') return false; throw new UserError('Folder itu tidak bisa dipakai. Pilih folder biasa, misalnya E:\\Petik Web.'); }
  if (await h.queryPermission({ mode: 'readwrite' }) !== 'granted' && await h.requestPermission({ mode: 'readwrite' }) !== 'granted') return false;
  if (root && await root.isSameEntry(h)) return true;
  if (await h.getFileHandle('pengaturan.json').then(() => true, () => false)) throw new UserError('Folder itu milik Petik versi PC. Buat atau pilih folder lain supaya isinya tidak tercampur.');
  const mine = root && await exists(root, ['proyek']) && (await list('proyek')).length, theirs = await exists(h, ['proyek']);
  if (mine && theirs) { if (!await agree?.(h.name)) return false; } else await moveTo(h, note); await kvSet('folder', h); await useFolder(h); urls.forEach(u => u.then(x => x && URL.revokeObjectURL(x))); urls.clear(); return true;
}
// Pindahkan isi ruang simpan lama ke folder baru, lalu kosongkan yang lama. Berkas lama baru dihapus setelah semua tersalin.
export async function moveTo(dst, note) {
  const src = root; if (!src) return; const files = [];
  const walk = async (d, path) => { for await (const [n, h] of d.entries()) h.kind === 'directory' ? await walk(h, [...path, n]) : files.push([path, n, h]); }; await walk(src, []);
  let i = 0; for (const [path, n, h] of files) { note?.(i++ / files.length); let d = dst; for (const p of path) d = await d.getDirectoryHandle(p, { create: true }); const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await (await h.getFile()).stream().pipeTo(w); }
  for (const k of ['proyek', 'aset', 'hasil', 'bunyi', 'model', 'tayang.json', 'kampanye.json']) await src.removeEntry(k, { recursive: true }).catch(() => { }); urls.forEach(u => u.then(x => x && URL.revokeObjectURL(x))); urls.clear();
}
const exists = async (d, parts) => { try { for (const p of parts) d = await d.getDirectoryHandle(p); return true; } catch { return false; } };
const split = p => { const a = p.split('/'); return [a.slice(0, -1), a[a.length - 1]]; };
const missing = e => ['NotFoundError', 'TypeMismatchError'].includes(e.name);
async function dir(parts, create = false) { if (!root) throw new UserError('Folder Petik belum tersambung.'); let d = root; for (const p of parts) d = await d.getDirectoryHandle(p, { create }); return d; }
function full(e) { if (e.name === 'QuotaExceededError') return new UserError('Ruang simpan penuh. Hapus proyek atau hasil lama, atau pilih folder di drive lain lewat Pengaturan.'); if (e.name === 'NotAllowedError') return new UserError('Izin folder sudah dicabut. Muat ulang halaman ini, lalu sambungkan lagi foldernya.'); return e; }
export async function read(path) { const [d, n] = split(path); try { return await (await (await dir(d)).getFileHandle(n)).getFile(); } catch (e) { if (missing(e)) return null; throw full(e); } }
export async function writer(path) { const [d, n] = split(path); drop(path); try { return await (await (await dir(d, true)).getFileHandle(n, { create: true })).createWritable(); } catch (e) { throw full(e); } }
export async function write(path, data) { const w = await writer(path); try { await w.write(data); await w.close(); } catch (e) { await w.abort().catch(() => { }); throw full(e); } }
export async function copyIn(path, file, tick) {
  const w = await writer(path); let n = 0; try { for (let p = 0; p < file.size; p += 8 << 20) { const b = file.slice(p, p + (8 << 20)); await w.write(b); n += b.size; tick?.(n / file.size); } await w.close(); } catch (e) { await w.abort().catch(() => { }); throw full(e); }
}
export async function remove(path) { const [d, n] = split(path); for (const k of [...urls.keys()]) if (k === path || k.startsWith(path + '/')) drop(k); try { await (await dir(d)).removeEntry(n, { recursive: true }); } catch (e) { if (!missing(e)) throw full(e); } }
export async function list(path) { const out = []; try { for await (const n of (await dir(path.split('/'))).keys()) out.push(n); } catch (e) { if (!missing(e)) throw full(e); } return out; }
export async function readJson(path, d = null) { for (let i = 0; ; i++) { const f = await read(path); if (!f) return d; try { return JSON.parse(await f.text()); } catch (e) { if (i > 4) return d; await new Promise(r => setTimeout(r, 25 << i)); } } } // berkas bisa sedang ditulis ulang
export const writeJson = (path, o) => write(path, JSON.stringify(o));
export async function room() { const e = await navigator.storage.estimate().catch(() => ({})); return place.kind === 'folder' ? null : Math.max(0, (e.quota || 0) - (e.usage || 0)) / 1e9; }
// Alamat sementara untuk menampilkan berkas di <img> dan <video>
const urls = new Map();
export function urlOf(path) { if (!urls.has(path)) { const p = read(path).then(f => { if (!f) urls.delete(path); return f ? URL.createObjectURL(f) : ''; }); p.catch(() => urls.delete(path)); urls.set(path, p); } return urls.get(path); }
export function drop(path) { const u = urls.get(path); if (u) { urls.delete(path); u.then(x => x && setTimeout(() => URL.revokeObjectURL(x), 4000)).catch(() => { }); } }

// ---------- Kunci: aman walau Petik dibuka di dua tab ----------
const chain = {};
export function lock(name, f) { if (navigator.locks) return navigator.locks.request('petik-' + name, f); const p = (chain[name] || Promise.resolve()).then(f, f); chain[name] = p.catch(() => { }); return p; }

// ---------- Pengaturan ----------
export const DEFAULTS = { provider: 'manual', key: '', model: '', pexels: '', whisper: phone ? 'base' : 'small', presets: [], censor: [], brand: { name: '', handle: '', color: '#F0567A', wmText: '', wmAsset: '', wmOn: false, wmX: .9, wmY: .07, wmScale: 1, wmOp: .7, thumb: true, outOn: false, outText: '', outSub: '', outStyle: 'warna' } };
export async function settings() { const s = await kvGet('pengaturan').catch(() => null) || {}; return { ...DEFAULTS, ...s, brand: { ...DEFAULTS.brand, ...s.brand } }; }
export const saveSettings = p => lock('pengaturan', async () => { const s = { ...await settings(), ...p }; await kvSet('pengaturan', s); return s; });

// ---------- Proyek ----------
const pj = id => `proyek/${checkId(id)}/proyek.json`;
export async function loadProject(id) { const p = await readJson(pj(id)); if (!p) throw new UserError('Proyek tidak ditemukan. Mungkin sudah dihapus.', 404); return p; }
export async function putProject(p) { p.rev = (p.rev || 0) + 1; p.updated = Date.now() / 1000; await writeJson(pj(p.id), p); return p; }
export const editProject = (id, f) => lock(id, async () => { const p = await loadProject(id), r = await f(p); if (r === false) return p; return putProject(p); });
export function getClip(p, cid) { const c = (p.clips || []).find(c => c.id === cid); if (!c) throw new UserError('Klip tidak ditemukan. Mungkin sudah dihapus.', 404); return c; }
export async function allProjects() { return (await Promise.all((await list('proyek')).map(id => readJson(`proyek/${id}/proyek.json`)))).filter(p => p?.id); }

// ---------- Antrean ----------
export class Job {
  constructor(kind, label, pid = null, cid = null) { Object.assign(this, { id: newId(), kind, label, pid, cid, state: 'queued', progress: 0, note: 'Menunggu giliran', error: '', result: null, created: Date.now() / 1000, finished: null, cancelled: false, stops: new Set() }); }
  step(p, note) { if (this.cancelled) throw new UserError('Dibatalkan.'); if (p != null) this.progress = Math.max(0, Math.min(1, p)); if (note) this.note = note; }
  onStop(f) { this.stops.add(f); return () => this.stops.delete(f); }
  view() { const { id, kind, label, pid, cid, state, progress, note, error, result, created, finished } = this; return { id, kind, label, pid, cid, state, progress, note, error, result, created, finished }; }
}
export const jobs = new Map(); const lane = []; let running = false, wake = null;
export function addJob(job, fn) { jobs.set(job.id, job); const old = [...jobs.values()].filter(j => j.finished); for (const j of old.slice(0, Math.max(0, old.length - 60))) jobs.delete(j.id); lane.push([job, fn]); pump(); return job; }
async function pump() {
  if (running) return; running = true; try { wake = await navigator.wakeLock?.request('screen'); } catch { }
  while (lane.length) {
    const [job, fn] = lane.shift(); if (job.cancelled) continue; job.state = 'running'; job.note = 'Mulai';
    try { job.result = await fn(job); job.state = 'done'; job.progress = 1; job.note = 'Selesai'; }
    catch (e) { if (job.cancelled) { job.state = 'cancelled'; job.note = 'Dibatalkan'; } else { job.state = 'error'; job.error = e instanceof UserError ? e.message : `Terjadi kesalahan: ${e?.message || e}`.slice(0, 400); if (!(e instanceof UserError)) console.error(e); } }
    job.finished = Date.now() / 1000; job.stops.clear();
  }
  running = false; wake?.release?.().catch(() => { }); wake = null;
}
document.addEventListener('visibilitychange', async () => { if (!document.hidden && running) try { wake = await navigator.wakeLock?.request('screen'); } catch { } });
export function cancelJob(id) { const j = jobs.get(id); if (!j) throw new UserError('Pekerjaan tidak ditemukan.'); if (j.finished) return j; j.cancelled = true; for (const f of j.stops) try { f(); } catch { } if (j.state === 'queued') Object.assign(j, { state: 'cancelled', note: 'Dibatalkan', finished: Date.now() / 1000 }); return j; }
export const busy = pid => [...jobs.values()].some(j => j.pid === pid && !j.finished);
export const anyBusy = () => [...jobs.values()].some(j => !j.finished);
