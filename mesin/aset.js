// Pustaka berkas milik pengguna dan alamat berkas untuk ditampilkan.
import { UserError, checkId, copyIn, list, loadProject, lock, newId, read, readJson, remove, room, safeName, urlOf, write, writeJson } from './gudang.js';
import { builtin, isBuiltin } from './bunyi.js';
import { convert, mk, normalize, probe, saveThumb, thumb, toBlob } from './media.js';
export const KINDS = { mp4: 'video', mov: 'video', webm: 'video', mkv: 'video', m4v: 'video', avi: 'video', ts: 'video', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', heic: 'image', svg: 'image', mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio', flac: 'audio', cube: 'lut', ttf: 'font', otf: 'font', woff: 'font', woff2: 'font' };
export const ext = n => (String(n).match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();
export const kindOf = f => KINDS[ext(f.name)] || (/^(video|image|audio)\//.test(f.type) ? f.type.split('/')[0] : '');
export const index = () => readJson('aset/daftar.json', []);
export async function assetFile(id) { if (!id) return null; if (isBuiltin(id)) return builtin(id); const a = (await index()).find(x => x.id === id); return a ? read('aset/' + a.file) : null; }
export async function need(bytes) { const f = await room(); if (f != null && f < bytes / 1e9 + .2) throw new UserError(`Ruang simpan browser tinggal ${f.toFixed(1)} GB, tidak cukup untuk berkas ini. Hapus proyek lama, atau pilih folder di drive lain lewat Pengaturan.`); }
export async function loadImage(file) { const im = new Image(), u = URL.createObjectURL(file); im.src = u; try { await im.decode(); } catch { throw new UserError('Gambar ini tidak bisa dibaca. Coba simpan ulang sebagai JPG atau PNG.'); } finally { setTimeout(() => URL.revokeObjectURL(u), 3000); } return im; }
export async function addAsset(file, name = file.name, as, job, tick) {
  const kind = as || kindOf({ name, type: file.type }), id = newId(), base = 'aset/' + id; let f, info = {}; if (!kind) throw new UserError(`Jenis berkas ${ext(name) ? '.' + ext(name) : 'ini'} belum didukung.`); await need(file.size);
  try {
    if (kind === 'video') { info = await normalize(file, base, job, tick); f = info.file; delete info.file; await saveThumb(await read('aset/' + f), Math.min(.5, info.dur / 2), base + '.jpg', 240); }
    else if (kind === 'image') {
      const im = await loadImage(file), W = im.naturalWidth || 800, H = im.naturalHeight || 800, k = Math.min(1, 2160 / Math.max(W, H)), c = mk(W * k, H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const t = mk(48, 48), x = t.getContext('2d'); x.drawImage(c, 0, 0, 48, 48); const d = x.getImageData(0, 0, 48, 48).data; let clear = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { clear = true; break; }
      const b = await toBlob(c, clear ? 'image/png' : 'image/jpeg', .92); f = id + (clear ? '.png' : '.jpg'); await write('aset/' + f, b); info = { w: c.width, h: c.height };
    } else if (kind === 'audio') {
      const p = await probe(file); if (!p.hasAudio) throw new UserError('Berkas ini tidak punya suara.'); if (!p.decodeA) throw new UserError('Format suara ini belum bisa dibaca di browser. Simpan ulang sebagai MP3 atau M4A.');
      if (p.hasVideo || !['mp3', 'm4a', 'wav', 'aac'].includes(ext(name))) { f = id + '.m4a'; await convert(p, 'aset/' + f, job, tick, { discard: true }, { codec: 'aac', bitrate: 192000 }); } else { f = `${id}.${ext(name)}`; await copyIn('aset/' + f, file); } info = { dur: p.dur };
    } else { if (kind === 'lut' && !/LUT_3D_SIZE\s+\d+/.test((await file.slice(0, 8000).text()))) throw new UserError('Hanya LUT 3D berformat .cube yang didukung.'); f = `${id}.${ext(name)}`; await copyIn('aset/' + f, file); }
  } catch (e) { for (const n of await list('aset')) if (n.startsWith(id + '.')) await remove('aset/' + n).catch(() => { }); throw e; }
  const a = { id, kind, name: safeName(name.replace(/\.[^.]+$/, ''), 'aset'), file: f, ...info }; await lock('aset', async () => writeJson('aset/daftar.json', [a, ...await index()])); return a;
}
export async function delAsset(id) { checkId(id); await lock('aset', async () => writeJson('aset/daftar.json', (await index()).filter(a => a.id !== id))); for (const n of await list('aset')) if (n.startsWith(id + '.')) await remove('aset/' + n); }

// Alamat berkas: asset/ID, thumb/ID, video/PID, cover/PID, frame/PID/DETIK, output/NAMA
const src = {};
export async function sourcePath(pid) { return src[pid] ||= `proyek/${checkId(pid)}/${(await loadProject(pid)).source.file}`; }
export async function fileUrl(ref) {
  const i = ref.indexOf('/'), k = ref.slice(0, i), v = ref.slice(i + 1);
  if (k === 'asset' || k === 'thumb') { if (isBuiltin(v)) { await builtin(v); return urlOf(`bunyi/${v}.wav`); } const a = (await index()).find(x => x.id === v); return a ? urlOf('aset/' + (k === 'thumb' && a.kind === 'video' ? v + '.jpg' : a.file)) : ''; }
  if (k === 'video') return urlOf(await sourcePath(v)); if (k === 'cover') return urlOf(`proyek/${checkId(v)}/sampul.jpg`); if (k === 'output') return urlOf('hasil/' + v);
  if (k === 'frame') { const [pid, t] = v.split('/'), path = `proyek/${checkId(pid)}/bingkai/${Math.floor(Math.max(0, +t) * 10)}.jpg`; return await urlOf(path) || lock('bingkai', async () => { const u = await urlOf(path); if (u) return u; const b = await thumb(await read(await sourcePath(pid)), Math.max(0, +t), 960); if (!b) return ''; await write(path, b); return urlOf(path); }); }
  return '';
}
