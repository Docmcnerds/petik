// Mengambil video dari tautan. Berkas langsung diunduh browser; situs seperti YouTube lewat Petik Tautan di PC ini.
import { UserError, writer, remove, read } from './gudang.js';
export const LAYANAN = 'http://127.0.0.1:17893/', EKOR = /\.(mp4|mov|m4v|webm|mkv)$/i;
const VIDEO = /^(video\/|application\/octet-stream|binary\/)/i, SITUS = [[/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)tiktok\.com$/, 'TikTok'], [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(facebook\.com|fb\.watch)$/, 'Facebook'], [/(^|\.)twitch\.tv$/, 'Twitch'], [/(^|\.)(x|twitter)\.com$/, 'X'], [/(^|\.)drive\.google\.com$/, 'Google Drive'], [/(^|\.)dropbox\.com$/, 'Dropbox']];
export function baca(s) { // satu tautan yang sudah dirapikan, atau null
  s = String(s || '').trim(); if (!s || /\s/.test(s) || s.length > 3000) return null; let u; try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : 'https://' + s); } catch { return null; }
  const h = u.hostname; if (!/^https?:$/.test(u.protocol) || !/\.[a-z][a-z\d-]+$/i.test(h) || u.username || /\.(local|internal|localhost)$/.test(h)) return null;
  let langsung = EKOR.test(u.pathname) ? u.href : ''; if (/(^|\.)dropbox\.com$/.test(h) && !/^\/(scl\/fo|sh)\//.test(u.pathname)) { const d = new URL(u); d.hostname = 'dl.dropboxusercontent.com'; d.searchParams.delete('dl'); d.searchParams.set('raw', '1'); langsung = d.href; }
  return { url: u.href, situs: SITUS.find(([r]) => r.test(h))?.[1] || h.replace(/^www\./, ''), langsung };
}
// Browser baru meminta izin sebelum website boleh menghubungi aplikasi di perangkat ini
async function izin() { for (const name of ['loopback-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch { } return ''; }
export async function hidup() {
  const i = await izin();
  try { const r = await fetch(LAYANAN + 'halo', { cache: 'no-store', signal: i === 'prompt' ? undefined : AbortSignal.timeout(5000) }); return r.ok && (await r.json()).petik ? 'ya' : 'tidak'; } catch { return await izin() === 'denied' ? 'ditolak' : 'tidak'; }
}
async function tanya(cara, jalan, isi, signal) {
  let r; try { r = await fetch(LAYANAN + jalan, { method: cara, cache: 'no-store', signal, ...(isi ? { body: JSON.stringify(isi) } : {}) }); } catch (e) { if (signal?.aborted) throw e; throw new UserError('Petik Tautan berhenti menjawab. Nyalakan lagi, lalu ulangi tautannya.'); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new UserError(r.status === 404 ? 'Petik Tautan baru saja dinyalakan ulang. Ulangi tautannya.' : d.galat || 'Petik Tautan menolak permintaan ini.'); return d;
}
export const perbarui = () => tanya('POST', 'perbarui');
const mb = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.round(n / 1e6) + ' MB';
async function simpan(r, path, job, tick) {
  const tot = +r.headers.get('content-length') || 0, w = await writer(path); let n = 0;
  try { for (const b = r.body.getReader(); ;) { const { done, value } = await b.read(); if (done) break; job.step(); await w.write(value); n += value.length; tick(tot ? Math.min(1, n / tot) : 0, n, tot); } if (tot && !r.headers.get('content-encoding') && n < tot) throw new UserError('Unduhannya terputus di tengah jalan. Coba lagi.'); await w.close(); } catch (e) { await w.abort().catch(() => { }); throw e; }
}
const nama = s => { try { s = decodeURIComponent(s); } catch { } return s.split('/').pop().replace(/\.[^.]+$/, ''); };
// Hasilnya berkas di ruang simpan Petik, siap diimpor
export async function ambil(job, url, o, dir) {
  const t = baca(url), stop = new AbortController(), lepas = job.onStop(() => stop.abort()), signal = stop.signal; let id = '';
  try {
    if (t.langsung && !o.dari && !o.sampai) {
      job.step(.01, 'Membuka tautan'); let r = null; try { r = await fetch(t.langsung, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch (e) { if (signal.aborted) throw e; }
      if (r?.ok && VIDEO.test(r.headers.get('content-type') || '')) { const p = dir + 'unduhan' + (new URL(t.url).pathname.match(EKOR)?.[0].toLowerCase() || '.mp4'); await simpan(r, p, job, (x, n, tot) => job.step(x, `Mengunduh ${mb(n)}${tot ? ' dari ' + mb(tot) : ''}`)); return { file: await read(p), path: p, title: nama(new URL(t.url).pathname) }; }
      r?.body?.cancel().catch(() => { }); if (await hidup() !== 'ya') throw new UserError(r && !r.ok ? `Tautannya tidak bisa dibuka (${r.status}). Pastikan videonya boleh dilihat siapa saja yang punya tautan.` : 'Situs itu tidak mengizinkan browser mengambil videonya. Nyalakan Petik Tautan di PC, lalu ulangi.');
    }
    job.step(.01, `Menghubungi ${t.situs}`); id = (await tanya('POST', 'ambil', { url: t.url, dari: o.dari || 0, sampai: o.sampai || 0 }, signal)).id; let s;
    for (; ;) { s = await tanya('GET', 'tugas/' + id, null, signal); if (s.keadaan === 'gagal') throw new UserError(s.galat); if (s.keadaan === 'siap') break; job.step(.9 * s.maju, s.maju >= .97 ? 'Menyatukan gambar dan suara' : s.dariMb ? `Mengambil dari ${t.situs}, ${s.mb} dari ${s.dariMb} MB` : s.mb ? `Mengambil dari ${t.situs}, ${s.mb} MB` : `Menghubungi ${t.situs}`); await new Promise(r => setTimeout(r, 700)); }
    const p = dir + 'unduhan' + (EKOR.test(s.akhiran) ? s.akhiran : '.mp4'), r = await fetch(LAYANAN + 'berkas/' + id, { signal, cache: 'no-store' }); if (!r.ok) throw new UserError('Berkasnya tidak bisa diambil dari Petik Tautan. Coba lagi.');
    await simpan(r, p, job, x => job.step(.9 + .1 * x, 'Menyimpan video')); return { file: await read(p), path: p, title: s.judul };
  } catch (e) { job.step(); if (e instanceof TypeError) throw new UserError('Sambungannya terputus. Periksa internet, lalu coba lagi.'); throw e; }
  finally { lepas(); if (id) fetch(LAYANAN + 'tugas/' + id, { method: 'DELETE' }).catch(() => { }); }
}
