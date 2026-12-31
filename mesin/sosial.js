// Sambungan ke YouTube, Facebook, dan TikTok. Browser berbicara langsung ke platformnya.
// Tanda masuk disimpan hanya di perangkat ini dan tidak pernah dikirim ke tempat lain.
import { UserError, kvGet, kvSet, lock, newId } from './gudang.js';
export const FB = 'v27.0', NAMA = { youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok' };
export const SCOPE = {
  youtube: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'].join(' '),
  facebook: 'pages_show_list,pages_read_engagement,pages_manage_posts,read_insights', tiktok: 'user.info.basic,user.info.stats,video.upload,video.publish,video.list',
};
const YT = 'https://www.googleapis.com/', GR = `https://graph.facebook.com/${FB}/`, GV = `https://graph-video.facebook.com/${FB}/`, TT = 'https://open.tiktokapis.com/v2/', wait = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now() / 1000;
export const alamatMasuk = () => new URL('../masuk.html', import.meta.url).href;

// ---------- Catatan sambungan ----------
let bawaan = null; const awal = () => bawaan ||= fetch(new URL('../sosial.json', import.meta.url)).then(r => r.json()).catch(() => ({})); // ID aplikasi milik pemilik situs, boleh kosong
async function semua() { const a = await awal(), s = await kvGet('sosial').catch(() => null) || {}; return Object.fromEntries(Object.keys(NAMA).map(k => [k, { client: a[k] || '', relay: k === 'tiktok' ? a.perantara || '' : '', ...s[k] }])); }
const ubah = (p, f) => lock('sosial', async () => { const s = await kvGet('sosial').catch(() => null) || {}; s[p] = f({ ...s[p] }); await kvSet('sosial', s); return s[p]; });
export async function daftar() {
  const s = await semua(); return Object.entries(s).map(([id, a]) => ({ id, name: NAMA[id], client: a.client || '', relay: a.relay || '', on: !!a.token, stale: !!a.token && !segar(a) && !(id === 'tiktok' && a.refresh && a.rexp > now()), who: (id === 'facebook' && a.pages?.find(x => x.id === a.page)?.name) || a.who || '', pic: a.pic || '', pages: (a.pages || []).map(({ id, name }) => ({ id, name })), page: a.page || '' }));
}
const segar = a => a.exp === 0 || a.exp > now() + 60;
export async function atur(p, b) {
  if (!NAMA[p]) throw new UserError('Platform tidak dikenal.'); const o = {}; if (typeof b.client === 'string') { const v = b.client.trim(); if (v && !/^[\w.-]{6,200}$/.test(v)) throw new UserError('ID aplikasinya tidak wajar. Salin ulang dari halaman pengembangnya.'); if (p === 'youtube' && v && !v.endsWith('.apps.googleusercontent.com')) throw new UserError('Client ID Google berakhir dengan .apps.googleusercontent.com. Yang diawali GOCSPX itu rahasia, jangan ditempel di sini.'); o.client = v; }
  if (typeof b.relay === 'string') { const v = b.relay.trim().replace(/\/+$/, ''); if (v && !/^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(v) && !/^http:\/\/localhost(:\d+)?/.test(v)) throw new UserError('Alamat perantara harus diawali https://'); o.relay = v; }
  if (typeof b.page === 'string') o.page = b.page; await ubah(p, a => ({ ...a, ...o, ...(o.client != null && o.client !== a.client ? { token: '', refresh: '', pages: [], who: '', pic: '' } : {}) })); return daftar();
}
export const putus = async p => { await ubah(p, ({ client = '', relay = '' }) => ({ client, ...(relay ? { relay } : {}) })); return daftar(); };

// ---------- Masuk ----------
export async function mulai(p) {
  const a = (await semua())[p]; if (!a) throw new UserError('Platform tidak dikenal.'); if (!a.client) throw new UserError(`Isi ID aplikasi ${NAMA[p]} dulu.`); if (p === 'tiktok' && !a.relay) throw new UserError('Isi alamat perantara TikTok dulu.');
  const state = `${p}.${newId(12)}`, r = alamatMasuk(); await kvSet('sosial-masuk', { state, at: now() }); const q = o => new URLSearchParams(o).toString();
  if (p === 'youtube') return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q({ client_id: a.client, redirect_uri: r, response_type: 'token', scope: SCOPE.youtube, state, include_granted_scopes: 'true', ...(a.who ? {} : { prompt: 'select_account' }) }) };
  if (p === 'facebook') return { url: `https://www.facebook.com/${FB}/dialog/oauth?` + q({ client_id: a.client, redirect_uri: r, response_type: 'token', scope: SCOPE.facebook, state, auth_type: 'rerequest' }) };
  return { url: 'https://www.tiktok.com/v2/auth/authorize/?' + q({ client_key: a.client, redirect_uri: r, response_type: 'code', scope: SCOPE.tiktok, state }) };
}
export async function selesai(jawab) { // jawab: isi alamat setelah kembali dari platform
  const q = Object.fromEntries([...new URLSearchParams(String(jawab.search || '').replace(/^\?/, '')), ...new URLSearchParams(String(jawab.hash || '').replace(/^#/, ''))]), m = await kvGet('sosial-masuk').catch(() => null); await kvSet('sosial-masuk', null);
  if (!m || !q.state || q.state !== m.state || now() - m.at > 1800) throw new UserError('Proses masuk ini sudah kedaluwarsa. Tekan Sambungkan lagi.'); const p = q.state.split('.')[0];
  if (q.error) throw new UserError(q.error === 'access_denied' ? `Izin ${NAMA[p]} dibatalkan.` : `${NAMA[p]} menolak: ${(q.error_description || q.error).slice(0, 200)}`);
  const exp = q.expires_in ? now() + +q.expires_in : q.access_token ? now() + 3500 : 0; let o;
  if (p === 'youtube') { if (!q.access_token) throw new UserError('Google tidak memberi tanda masuk. Coba lagi.'); const c = (await minta(p, `${YT}youtube/v3/channels?part=snippet&mine=true`, { token: q.access_token })).items?.[0]; if (!c) throw new UserError('Akun Google ini belum punya channel YouTube. Buat channelnya dulu, lalu sambungkan lagi.'); o = { token: q.access_token, exp, id: c.id, who: c.snippet.title, pic: c.snippet.thumbnails?.default?.url || '' }; }
  else if (p === 'facebook') { if (!q.access_token) throw new UserError('Facebook tidak memberi tanda masuk. Coba lagi.'); const l = (await minta(p, `${GR}me/accounts?fields=id,name,access_token,picture{url}&limit=100`, { token: q.access_token })).data || []; if (!l.length) throw new UserError('Tidak ada Halaman Facebook yang diizinkan. Facebook hanya menerima unggahan aplikasi ke Halaman, bukan ke profil pribadi. Buat Halaman dulu, lalu sambungkan lagi dan centang Halamannya.'); o = { token: q.access_token, exp: +q.expires_in === 0 ? 0 : exp, pages: l.map(x => ({ id: x.id, name: x.name, token: x.access_token })), page: l[0].id, who: l[0].name, pic: l[0].picture?.data?.url || '' }; }
  else { if (!q.code) throw new UserError('TikTok tidak memberi kode masuk. Coba lagi.'); const t = await tukar((await semua()).tiktok, { grant_type: 'authorization_code', code: q.code, redirect_uri: alamatMasuk() }), u = (await minta(p, `${TT}user/info/?fields=open_id,display_name,avatar_url`, { token: t.token })).data?.user || {}; o = { ...t, id: u.open_id, who: u.display_name || 'TikTok', pic: u.avatar_url || '' }; }
  await ubah(p, a => ({ ...a, ...o })); return { platform: p, name: NAMA[p], who: o.who };
}
async function tukar(a, body) { // penukaran kode butuh rahasia aplikasi, jadi dikerjakan perantara milik pengguna
  let r, d; try { r = await fetch(a.relay + '/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); d = await r.json(); } catch { throw new UserError('Perantara TikTok tidak menjawab. Periksa alamatnya di halaman Akun.'); }
  if (!d.access_token) throw new UserError(`TikTok menolak: ${String(d.error_description || d.error || r.status).slice(0, 200)}`); return { token: d.access_token, exp: now() + (d.expires_in || 86400), refresh: d.refresh_token, rexp: now() + (d.refresh_expires_in || 0) };
}
const habis = p => new UserError(`Sambungan ${NAMA[p]} sudah habis masa berlakunya. Tekan Masuk lagi di halaman Akun.`, 440, { platform: p });
export async function kartu(p) { // tanda masuk yang masih berlaku
  const a = (await semua())[p]; if (!a?.token) throw new UserError(`${NAMA[p]} belum tersambung. Buka halaman Akun.`, 440, { platform: p }); if (p === 'facebook') { const h = a.pages.find(x => x.id === a.page) || a.pages[0]; if (!segar(a)) throw habis(p); return { ...a, token: h.token, page: h }; }
  if (segar(a)) return a; if (p !== 'tiktok' || !a.refresh || a.rexp < now()) throw habis(p);
  return lock('tiktok-segar', async () => { const b = (await semua()).tiktok; if (segar(b)) return b; const t = await tukar(b, { grant_type: 'refresh_token', refresh_token: b.refresh }); return ubah('tiktok', x => ({ ...x, ...t })).then(x => ({ ...b, ...x })); });
}

// ---------- Permintaan ----------
const PESAN = { quotaExceeded: 'Kuota API YouTube hari ini habis. Coba lagi besok.', uploadLimitExceeded: 'Batas unggahan harian channel ini sudah tercapai.', youtubeSignupRequired: 'Akun Google ini belum punya channel YouTube.', insufficientPermissions: 'Izin YouTube belum lengkap. Masuk lagi dan centang semua izinnya.', accessNotConfigured: 'API-nya belum diaktifkan di proyek Google-mu. Aktifkan YouTube Data API v3 dan YouTube Analytics API.', invalidTitle: 'Judulnya ditolak YouTube.', invalidDescription: 'Deskripsinya ditolak YouTube.', spam_risk_too_many_posts: 'TikTok membatasi jumlah unggahan akun ini hari ini. Coba lagi besok.', spam_risk_too_many_pending_share: 'Sudah ada 5 video yang menunggu di kotak masuk TikTok. Selesaikan dulu di aplikasi TikTok.', unaudited_client_can_only_post_to_private_accounts: 'Aplikasi TikTok-mu belum diaudit, jadi posting langsung hanya bisa saat akunmu disetel privat. Pakai cara “Kirim ke kotak masuk TikTok”.', reached_active_user_cap: 'Kuota harian aplikasi TikTok-mu sudah habis. Coba lagi besok.', scope_not_authorized: 'Izin TikTok belum lengkap. Masuk lagi dan izinkan semuanya.' };
export function galat(p, status, d) {
  const e = d?.error && typeof d.error === 'object' ? d.error : d || {}, why = e.errors?.[0]?.reason || e.code || '', msg = e.message || e.error_user_msg || d?.error_description || ''; if (status === 401 || +why === 190 || why === 'access_token_invalid' || why === 'authError') return habis(p);
  if (p === 'facebook' && [10, 200, 283].includes(+why)) return new UserError('Facebook menolak karena izinnya kurang. Masuk lagi dan centang semua izin serta Halamannya.'); return new UserError(PESAN[why] || `${NAMA[p]} menolak (${status}). ${String(e.error_user_msg || msg).slice(0, 220)}`.trim());
}
export async function minta(p, url, { token, method = 'GET', body, form, job } = {}) {
  const ac = new AbortController(), off = job?.onStop(() => ac.abort()), h = {}; let r, d = null; if (token) h.authorization = 'Bearer ' + token; if (body) h['content-type'] = 'application/json; charset=UTF-8';
  try { r = await fetch(url, { method, headers: h, body: form || (body ? JSON.stringify(body) : undefined), signal: ac.signal, referrerPolicy: 'no-referrer' }); d = await r.json().catch(() => null); } catch { job?.step(); throw new UserError(`${NAMA[p]} tidak bisa dihubungi. Periksa koneksi internet.`); } finally { off?.(); }
  if (!r.ok || (p === 'tiktok' && d?.error?.code && d.error.code !== 'ok') || (p === 'facebook' && d?.error)) throw galat(p, r.status, d); return d || {};
}
function kirim(method, url, { headers = {}, body, job, tick }) { // XHR, karena fetch tidak melaporkan kemajuan unggahan
  return new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open(method, url); for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v); x.upload.onprogress = e => tick?.(e.loaded); const off = job?.onStop(() => x.abort()), end = f => () => { off?.(); f(); }; x.onload = end(() => ok({ status: x.status, text: x.responseText, head: n => { try { return x.getResponseHeader(n); } catch { return null; } } })); x.onerror = end(() => no(Object.assign(new Error('jaringan'), { net: true }))); x.onabort = end(() => no(new UserError('Dibatalkan.'))); x.send(body); });
}
const json = t => { try { return JSON.parse(t); } catch { return null; } }, bersih = s => String(s || '').replace(/[<>]/g, '');

// ---------- Teks per platform ----------
const potong = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
export function teks(p, c) {
  const tag = [...new Set((c.hashtags || []).map(x => '#' + String(x).replace(/^#+/, '')))].join(' '), cap = (c.caption || '').trim(), isi = [cap || c.title, tag].filter(Boolean).join('\n\n');
  if (p === 'youtube') return { title: potong(bersih(c.title).trim() || 'Klip baru', 100), text: potong(bersih(isi), 5000) }; if (p === 'tiktok') return { title: '', text: potong(isi, 2200) }; return { title: potong(c.title || '', 255), text: isi };
}
const tagYt = l => { const out = []; let n = 0; for (const t of l) { const k = t.length + (t.includes(' ') ? 3 : 1); if (t.length < 2 || t.length > 100 || n + k > 480) continue; n += k; out.push(t); } return out; };

// ---------- Unggah ----------
export async function unggah(job, p, f, o, tick) { if (p === 'youtube') return keYoutube(job, f, o, tick); if (p === 'facebook') return keFacebook(job, f, o, tick); if (p === 'tiktok') return keTiktok(job, f, o, tick); throw new UserError('Platform tidak dikenal.'); }
async function keYoutube(job, f, o, tick) {
  const a = await kartu('youtube'), later = o.at && o.at * 1000 > Date.now() + 60000, meta = { snippet: { title: potong(bersih(o.title).trim() || 'Klip baru', 100), description: potong(bersih(o.text), 5000), tags: tagYt((o.tags || []).map(t => t.replace(/^#+/, ''))), categoryId: String(o.category || '22') }, status: { privacyStatus: later ? 'private' : o.privacy || 'public', selfDeclaredMadeForKids: !!o.kids, ...(later ? { publishAt: new Date(o.at * 1000).toISOString() } : {}), ...(o.ai ? { containsSyntheticMedia: true } : {}) } };
  const H = { authorization: 'Bearer ' + a.token }, base = YT + 'upload/youtube/v3/videos?part=snippet,status&uploadType=', type = f.type || 'video/mp4'; let r;
  try { r = await kirim('POST', base + 'resumable', { headers: { ...H, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': f.size, 'x-upload-content-type': type }, body: JSON.stringify(meta), job }); } catch (e) { if (e.net) throw new UserError('YouTube tidak bisa dihubungi. Periksa koneksi internet.'); throw e; }
  if (r.status >= 400) throw galat('youtube', r.status, json(r.text)); const to = r.head('location'); let done = null;
  if (!to) { const b = 'petik' + newId(8); r = await kirim('POST', base + 'multipart', { headers: { ...H, 'content-type': `multipart/related; boundary=${b}` }, body: new Blob([`--${b}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\ncontent-type: ${type}\r\n\r\n`, f, `\r\n--${b}--`]), job, tick: n => tick(Math.min(1, n / f.size)) }); if (r.status >= 400) throw galat('youtube', r.status, json(r.text)); done = json(r.text); }
  let at = 0, bad = 0; const STEP = 16 << 20, resume = x => { const m = /(\d+)-(\d+)/.exec(x.head('range') || ''); return m ? +m[2] + 1 : 0; };
  while (!done) {
    job.step(); const end = Math.min(f.size, at + STEP); let x; try { x = await kirim('PUT', to, { headers: { 'content-type': type, 'content-range': `bytes ${at}-${end - 1}/${f.size}` }, body: f.slice(at, end), job, tick: n => tick((at + n) / f.size) }); } catch (e) { if (!e.net) throw e; x = { status: 503 }; }
    if (x.status === 200 || x.status === 201) { done = json(x.text); break; } if (x.status === 308) { at = x.head('range') ? resume(x) : end; bad = 0; continue; } if (x.status < 500) throw galat('youtube', x.status, json(x.text)); if (++bad > 5) throw new UserError('Unggahan ke YouTube terputus terus. Periksa internet, lalu coba lagi.');
    await wait(1000 * 2 ** bad); try { const q = await kirim('PUT', to, { headers: { 'content-range': `bytes */${f.size}` }, job }); if (q.status === 308) at = resume(q); else if (q.status < 300) done = json(q.text); } catch (e) { if (!e.net) throw e; }
  }
  if (!done?.id) throw new UserError('YouTube menerima videonya, tapi tidak mengembalikan ID. Periksa di YouTube Studio.'); const st = done.status || {}; return { id: done.id, url: `https://www.youtube.com/shorts/${done.id}`, state: later ? 'jadwal' : (st.privacyStatus || meta.status.privacyStatus) === 'public' ? 'tayang' : 'privat', at: later ? o.at : now() };
}
async function keFacebook(job, f, o, tick) {
  const a = await kartu('facebook'), url = `${GV}${a.page.id}/videos`, form = x => { const d = new FormData(); d.append('access_token', a.token); for (const [k, v] of Object.entries(x)) v instanceof Blob ? d.append(k, v, 'klip.mp4') : d.append(k, String(v)); return d; }; let later = !!o.at && o.at > now() + 60; if (later && o.at < now() + 660) throw new UserError('Jadwal Facebook minimal 10 menit dari sekarang.'); if (later && o.at > now() + 180 * 86400) throw new UserError('Jadwal Facebook paling jauh 6 bulan.');
  const s = await minta('facebook', url, { method: 'POST', form: form({ upload_phase: 'start', file_size: f.size }), job }); let a0 = +s.start_offset, a1 = +s.end_offset, bad = 0;
  while (a0 < a1) { job.step(); let x; try { x = await kirim('POST', url, { body: form({ upload_phase: 'transfer', upload_session_id: s.upload_session_id, start_offset: a0, video_file_chunk: f.slice(a0, a1) }), job, tick: n => tick(Math.min(1, (a0 + n) / f.size)) }); } catch (e) { if (!e.net) throw e; x = { status: 503, text: '' }; } const d = json(x.text); if (x.status < 300 && d && !d.error) { a0 = +d.start_offset; a1 = +d.end_offset; bad = 0; continue; } if (x.status < 500 && !d?.error?.is_transient) throw galat('facebook', x.status, d); if (++bad > 5) throw new UserError('Unggahan ke Facebook terputus terus. Periksa internet, lalu coba lagi.'); await wait(1000 * 2 ** bad); }
  await minta('facebook', url, { method: 'POST', form: form({ upload_phase: 'finish', upload_session_id: s.upload_session_id, title: o.title || '', description: o.text || '', ...(later ? { published: false, scheduled_publish_time: Math.round(o.at), unpublished_content_type: 'SCHEDULED' } : { published: true }) }), job });
  return { id: String(s.video_id), url: `https://www.facebook.com/${s.video_id}`, state: later ? 'jadwal' : 'tayang', at: later ? o.at : now() };
}
export async function infoTiktok() { const a = await kartu('tiktok'); return (await minta('tiktok', TT + 'post/publish/creator_info/query/', { method: 'POST', token: a.token, body: {} })).data || {}; }
export function bagian(size) { const C = 10e6, one = size < 2 * C, n = one ? 1 : Math.floor(size / C); return { chunk: one ? size : C, count: n }; } // aturan TikTok: 5–64 MB per potong, sisanya ikut potongan terakhir
async function keTiktok(job, f, o, tick) {
  const a = await kartu('tiktok'), { chunk, count } = bagian(f.size), src = { source: 'FILE_UPLOAD', video_size: f.size, chunk_size: chunk, total_chunk_count: count }, direct = o.how === 'langsung'; if (direct && !o.privacy) throw new UserError('Pilih siapa yang boleh melihat video TikTok ini.');
  const d = (await minta('tiktok', TT + (direct ? 'post/publish/video/init/' : 'post/publish/inbox/video/init/'), { method: 'POST', token: a.token, job, body: direct ? { post_info: { title: potong(o.text || '', 2200), privacy_level: o.privacy, disable_comment: !o.comment, disable_duet: !o.duet, disable_stitch: !o.stitch, brand_content_toggle: !!o.branded, brand_organic_toggle: !!o.own, is_aigc: !!o.ai }, source_info: src } : { source_info: src } })).data;
  for (let i = 0; i < count; i++) { const s = i * chunk, e = i === count - 1 ? f.size : s + chunk; let bad = 0; for (; ;) { job.step(); let x; try { x = await kirim('PUT', a.relay + '/unggah', { headers: { 'content-type': f.type || 'video/mp4', 'x-tujuan': d.upload_url, 'x-rentang': `bytes ${s}-${e - 1}/${f.size}` }, body: f.slice(s, e), job, tick: n => tick((s + n) / f.size) }); } catch (y) { if (!y.net) throw y; x = { status: 503, text: '' }; } if (x.status < 300) break; if (x.status < 500 || ++bad > 4) throw new UserError(`Unggahan ke TikTok gagal (${x.status}). ${String(x.text).slice(0, 160)}`.trim()); await wait(1000 * 2 ** bad); } }
  let st = {}; for (let i = 0; i < 40; i++) { job.step(.97, 'TikTok sedang memproses'); st = (await minta('tiktok', TT + 'post/publish/status/fetch/', { method: 'POST', token: a.token, body: { publish_id: d.publish_id }, job })).data || {}; if (st.status === 'FAILED') throw new UserError(PESAN[st.fail_reason] || `TikTok menolak videonya: ${st.fail_reason || 'tanpa alasan'}.`); if (st.status === 'SEND_TO_USER_INBOX' || st.status === 'PUBLISH_COMPLETE') break; await wait(3000); }
  const id = String(st.publicaly_available_post_id?.[0] || ''); return { id: id || d.publish_id, url: id ? `https://www.tiktok.com/video/${id}` : '', state: !direct ? 'kotak' : o.privacy === 'SELF_ONLY' ? 'privat' : 'tayang', at: now() };
}

// ---------- Angka ----------
const hari = t => new Date(t).toISOString().slice(0, 10), detik = s => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec(s || '') || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }, rows = d => (d.rows || []).map(r => Object.fromEntries((d.columnHeaders || []).map((c, i) => [c.name, r[i]])));
export async function angka(p, days) {
  const a = await kartu(p);
  if (p === 'youtube') {
    const g = (u, q) => minta(p, `${u}?${new URLSearchParams(q)}`, { token: a.token }), rep = q => g('https://youtubeanalytics.googleapis.com/v2/reports', { ids: 'channel==MINE', startDate: hari(Date.now() - days * 864e5), endDate: hari(Date.now()), ...q }), c = (await g(YT + 'youtube/v3/channels', { part: 'snippet,statistics,contentDetails', mine: 'true' })).items?.[0]; if (!c) throw new UserError('Channel YouTube tidak ditemukan.');
    const ids = ((await g(YT + 'youtube/v3/playlistItems', { part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: '50' }).catch(e => { if (e.status === 440) throw e; return {}; })).items || []).map(x => x.contentDetails.videoId), vs = ids.length ? (await g(YT + 'youtube/v3/videos', { part: 'snippet,statistics,contentDetails,status', id: ids.join(','), maxResults: '50' })).items || [] : []; let note = '', daily = [], top = {};
    try { const [d, t] = await Promise.all([rep({ dimensions: 'day', metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost', sort: 'day' }), rep({ dimensions: 'video', metrics: 'views,averageViewDuration,averageViewPercentage,shares', sort: '-views', maxResults: '200' })]); daily = rows(d).map(r => ({ day: r.day, views: r.views, minutes: r.estimatedMinutesWatched, subs: r.subscribersGained - r.subscribersLost })); top = Object.fromEntries(rows(t).map(r => [r.video, r])); } catch (e) { note = e.message; }
    return { id: p, name: NAMA[p], who: c.snippet.title, followers: c.statistics.hiddenSubscriberCount ? null : +c.statistics.subscriberCount, total: +c.statistics.viewCount, daily, note, posts: vs.map(v => ({ platform: p, id: v.id, url: `https://www.youtube.com/${detik(v.contentDetails.duration) <= 180 ? 'shorts/' : 'watch?v='}${v.id}`, title: v.snippet.title, at: Date.parse(v.status?.publishAt && v.status.privacyStatus === 'private' ? v.status.publishAt : v.snippet.publishedAt) / 1000, open: v.status?.privacyStatus === 'public', dur: detik(v.contentDetails.duration), views: +v.statistics.viewCount || 0, likes: +v.statistics.likeCount || 0, comments: +v.statistics.commentCount || 0, shares: top[v.id]?.shares ?? null, hold: top[v.id]?.averageViewPercentage ?? null })) };
  }
  if (p === 'facebook') {
    const g = (path, q) => minta(p, `${GR}${path}?${new URLSearchParams(q)}`, { token: a.token }), c = await g(a.page.id, { fields: 'name,followers_count' }), basic = 'id,title,description,created_time,permalink_url,length,likes.limit(0).summary(true),comments.limit(0).summary(true)'; let l, note = '';
    for (const x of [',views,video_insights.metric(blue_reels_play_count,post_video_avg_time_watched)', ',views', '']) try { l = (await g(a.page.id + '/videos', { fields: basic + x, limit: '50' })).data || []; if (!x) note = 'Facebook tidak memberi angka tayangan untuk aplikasi ini.'; break; } catch (e) { if (e.status === 440 || !x) throw e; }
    const m = (v, n) => v.video_insights?.data?.find(d => d.name === n)?.values?.[0]?.value; return { id: p, name: NAMA[p], who: c.name, followers: c.followers_count ?? null, total: null, daily: [], note, posts: l.map(v => { const w = m(v, 'post_video_avg_time_watched'); return { platform: p, id: v.id, url: v.permalink_url ? new URL(v.permalink_url, 'https://www.facebook.com').href : `https://www.facebook.com/${v.id}`, title: v.title || (v.description || '').split('\n')[0].slice(0, 100) || 'Tanpa judul', at: Date.parse(v.created_time.replace(/\+0000$/, 'Z')) / 1000, open: true, dur: v.length || 0, views: m(v, 'blue_reels_play_count') ?? v.views ?? 0, likes: v.likes?.summary?.total_count || 0, comments: v.comments?.summary?.total_count || 0, shares: null, hold: w && v.length ? Math.min(100, w / 10 / v.length) : null }; }) };
  }
  const u = (await minta(p, TT + 'user/info/?fields=display_name,follower_count,likes_count,video_count', { token: a.token })).data?.user || {}, out = []; let cursor; for (let i = 0; i < 3; i++) { const d = (await minta(p, TT + 'video/list/?fields=id,title,video_description,create_time,duration,share_url,view_count,like_count,comment_count,share_count', { method: 'POST', token: a.token, body: { max_count: 20, ...(cursor ? { cursor } : {}) } })).data || {}; out.push(...d.videos || []); if (!d.has_more) break; cursor = d.cursor; }
  return { id: p, name: NAMA[p], who: u.display_name || a.who, followers: u.follower_count ?? null, total: null, daily: [], note: '', posts: out.map(v => ({ platform: p, id: String(v.id), url: (v.share_url || '').split('?')[0], title: v.title || v.video_description || 'Tanpa judul', at: v.create_time, open: true, dur: v.duration || 0, views: v.view_count || 0, likes: v.like_count || 0, comments: v.comment_count || 0, shares: v.share_count ?? null, hold: null })) };
}
// ID postingan dari tautan yang ditempel pengguna
export function kenali(url) {
  let u; try { u = new URL(/^https?:/i.test(url) ? url : 'https://' + url); } catch { return null; } if (!/^[a-z\d-]+(\.[a-z\d-]+)+$/i.test(u.hostname)) return null; const h = u.hostname.replace(/^(www|m|vm|vt|web)\./, ''), s = u.pathname, m = r => r.exec(s)?.[1] || '';
  if (h === 'youtu.be') return { platform: 'youtube', id: m(/^\/([\w-]{6,})/) }; if (h === 'youtube.com') return { platform: 'youtube', id: u.searchParams.get('v') || m(/^\/(?:shorts|live|embed)\/([\w-]{6,})/) }; if (h === 'tiktok.com') return { platform: 'tiktok', id: m(/\/video\/(\d+)/) }; if (h === 'facebook.com' || h === 'fb.watch') return { platform: 'facebook', id: m(/\/(?:reel|videos)\/(?:[^/]+\/)?(\d+)/) || u.searchParams.get('v') || '' }; if (h === 'instagram.com') return { platform: 'instagram', id: m(/\/(?:reel|p)\/([\w-]+)/) }; return { platform: 'lain', id: '' };
}
