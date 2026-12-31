// Mencari momen terbaik. Tanpa AI luar pun jalan, dengan AI hasilnya lebih peka konteks.
import { settings, UserError } from './gudang.js';
import { voiceWords } from '../engine/time.js';
const S = s => new Set(s.split(' '));
const HOOK = S('ternyata rahasia jangan stop salah kenapa mengapa bagaimana gimana bayangin bayangkan coba masalahnya faktanya sebenarnya jujur percaya nggak gak tidak bukan never why how secret mistake truth actually imagine nobody wrong');
const FEEL = S('gila parah takut sedih marah kaget nangis ketawa lucu bangga malu benci cinta sayang gagal sukses kaya miskin mati hidup hancur bahagia capek stres love hate afraid crazy amazing worst best fail success die money duit uang juta miliar triliun utang gaji bisnis');
const CLOSE = S('jadi makanya intinya kesimpulannya akhirnya so finally therefore pokoknya artinya'), DANGLE = S('dan tapi terus lalu karena yang itu nah and but because then or atau sehingga');
const FILL = S('e ee eee eeee em emm emmm hm hmm hmmm mmm uh uhh um umm eh ehm anu aa aaa ah er erm');
export const STOP = S('yang dan di ke dari untuk pada adalah itu ini dengan tidak ada aku saya kamu dia kita mereka the a an of to in is and you i it that for on are was be have with this ya kan sih deh nih gitu kayak jadi juga lagi udah sudah bisa akan atau tapi karena kalau banget apa orang');
export const norm = w => w.toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '');
export const isFiller = w => FILL.has(norm(w));
const END = /[.!?…]$/;
export function sentences(words) {
  const out = []; let cur = []; const push = () => { out.push({ s: cur[0].s, e: cur[cur.length - 1].e, t: cur.map(x => x.w).join(' '), n: cur.length, ws: cur }); cur = []; };
  words.forEach((w, i) => { cur.push(w); const n = words[i + 1], gap = n && n.seg === w.seg ? n.s - w.e : 9; if (END.test(w.w) || gap > .75 || (gap > .3 && cur.length > 22) || cur.length > 40) push(); });
  if (cur.length) push(); return out;
}
export function sscore(t) {
  const ws = t.split(/\s+/).map(norm), n = Math.max(1, ws.length), why = []; let v = 0;
  if (t.includes('?')) { v += 2; why.push('ada pertanyaan'); }
  const h = ws.filter(w => HOOK.has(w)).length; if (h) { v += Math.min(3, 1.2 * h); why.push('kata pemancing rasa penasaran'); }
  const f = ws.filter(w => FEEL.has(w)).length; if (f) { v += Math.min(3, 1.1 * f); why.push('muatan emosi atau uang'); }
  if (/\d/.test(t)) { v += 1.3; why.push('menyebut angka'); } if (t.includes('!')) v += .7; if (n >= 4 && n <= 16) v += .8; return [v, why];
}
export function tidy(t, limit = 64) { t = String(t || '').replace(/\s+/g, ' ').replace(/^[ ,.\-…]+|[ ,.\-…]+$/g, ''); if (t.length > limit) t = t.slice(0, limit).replace(/\s+\S*$/, '').replace(/[ ,.\-]+$/, '') + '…'; return t.slice(0, 1).toUpperCase() + t.slice(1); }
const DULL = S('bukan hamper persen kenapa mengapa bagaimana gimana banyak masalah masalahnya bayangkan setiap langsung jangan tunggu akhir awal sejak hampir pernah selalu sering kadang mungkin memang benar betul sangat sekali cuma hanya semua beberapa sebuah seperti sampai sudah belum masih harus boleh tetap terus kemudian lalu setelah sebelum ketika waktu sekarang nanti tadi besok kemarin tahun bulan tanggal minggu menit detik intinya artinya misalnya contohnya ternyata sebenarnya pokoknya makanya soalnya namanya punya mempunyai membuat membuatnya bikin dibuat menjadi berarti melakukan dilakukan diberi memberi masuk keluar datang pergi lihat melihat bilang bicara ngomong tahu paham mengerti mulai selesai sama sendiri orang teman kalian mereka dirimu dirinya kecil besar bagus bahwa sebagai tentang antara dalam depan belakang sebelah begitu begini where there their about would could should really because think going people thing things something actually');
// Topik dikenali dari kata di dalam klip, lalu tagarnya mengikuti topik itu
const TOPIC = [['uang duit gaji menabung nabung tabungan investasi saham dana darurat utang cicilan keuangan', 'keuangan tipskeuangan'], ['game gaming main ranked musuh push rank level boss hero skin server lawan streamer stream', 'gaming gamingindonesia'], ['bisnis jualan usaha penjualan customer pelanggan omzet modal produk brand marketing', 'bisnis tipsbisnis'], ['masak resep makan makanan enak pedas nasi ayam kopi minum bumbu sambal', 'kuliner makananenak'], ['sehat olahraga diet dokter tidur kalori gym latihan otot penyakit', 'kesehatan hidupsehat'], ['belajar sekolah kuliah kampus guru dosen ujian siswa mahasiswa materi', 'edukasi belajar'], ['cinta pacar nikah menikah suami istri pasangan mantan jomblo', 'hubungan relationship'], ['kerja kantor karier interview bos karyawan lamaran', 'karier duniakerja'], ['aplikasi teknologi komputer laptop internet coding program website robot kecerdasan', 'teknologi tipsteknologi'], ['allah islam doa sholat salat ibadah quran nabi puasa sedekah', 'islam kajian'], ['jalan-jalan wisata liburan pantai gunung hotel travel pesawat', 'traveling wisataindonesia'], ['baju fashion outfit skincare wajah kulit makeup kecantikan', 'kecantikan fashion'], ['lucu ngakak ketawa kocak komedi lawak', 'lucu komedi'], ['motor mobil mesin ban oli bengkel', 'otomotif bengkel'], ['bola gol pemain pertandingan liga pelatih timnas', 'sepakbola bola']].map(([a, b]) => [S(a), b.split(' ')]);
const topic = l => TOPIC.map(([w, t]) => [l.filter(x => w.has(x)).length, t]).filter(x => x[0] > 1 || (x[0] && l.length < 40)).sort((a, b) => b[0] - a[0])[0]?.[1];
export function tags(text, n = 5, whole = '') { // whole: seluruh ucapan video, dipakai bila klipnya sendiri tidak menyebut topik
  const all = String(text).toLowerCase().match(/[\p{L}-]{3,}/gu) || [], c = new Map();
  for (const w of all) if (w.length > 4 && !w.includes('-') && !STOP.has(w) && !FILL.has(w) && !DULL.has(w)) c.set(w, (c.get(w) || 0) + 1 + (TOPIC.some(t => t[0].has(w)) ? 1 : 0));
  const top = topic(all) || (whole && topic(String(whole).toLowerCase().match(/[\p{L}-]{3,}/gu) || [])) || [], own = [...c].sort((a, b) => b[1] - a[1]).map(x => x[0]); return [...new Set([...top, ...own])].slice(0, n).map(x => '#' + x);
}
export function find(words, dur, want = 10, lo = 20, hi = 60) {
  const ss = sentences(words);
  if (!ss.length) { const n = Math.max(1, Math.min(want, Math.floor(dur / hi) || 1)), L = Math.min(hi, dur / n); return Array.from({ length: n }, (_, i) => ({ start: i * dur / n, end: i * dur / n + L, title: `Bagian ${i + 1}`, hook: '', caption: '', hashtags: [], score: 50, why: 'Tidak ada ucapan yang terdeteksi, jadi video dibagi rata.' })); }
  const sc = ss.map(s => sscore(s.t)), cand = [];
  ss.forEach((a, i) => {
    let sum = 0, talk = 0; const first = norm(a.t.split(/\s+/)[0] || '');
    for (let j = i; j < ss.length; j++) {
      const d = ss[j].e - a.s; if (d > hi) break; sum += sc[j][0]; talk += ss[j].e - ss[j].s; if (d < lo && !(j === ss.length - 1 && i === 0)) continue;
      const end = (END.test(ss[j].t) ? 1.5 : 0) + (ss[j].t.split(/\s+/).some(x => CLOSE.has(norm(x))) ? 1.2 : 0);
      cand.push([sc[i][0] * 2.4 + (i < j ? sc[i + 1][0] : 0) + sum / (j - i + 1) * 2.2 + talk / d * 4 + end - (DANGLE.has(first) ? 2.5 : 0), i, j]);
    }
  });
  cand.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]); const picked = [];
  for (const [v, i, j] of cand) { const s = ss[i].s, e = ss[j].e; if (picked.every(p => Math.min(e, p.e) - Math.max(s, p.s) < .2 * Math.min(e - s, p.e - p.s))) picked.push({ s, e, v, i, j }); if (picked.length >= want) break; }
  if (!picked.length) return []; const top = picked[0].v, low = cand[cand.length - 1][0];
  const full = ss.map(x => x.t).join(' '); return picked.map(({ s, e, v, i, j }) => {
    let best = i; for (let k = i; k <= j; k++) if (sc[k][0] > sc[best][0]) best = k; const why = [...new Set([...sc[i][1], ...sc[best][1]])];
    return { start: s, end: e, title: tidy(ss[best].t), hook: tidy(ss[best].t, 48), caption: tidy(ss[i].t, 120), hashtags: tags(ss.slice(i, j + 1).map(x => x.t).join(' '), 5, full), score: Math.round(58 + 36 * (v - low) / ((top - low) || 1)), why: 'Terdeteksi ' + (why.length ? why : ['pembicaraan padat dan utuh']).join(', ') + '.' };
  });
}
export function parts(words, dur, length = 60) {
  const ss = sentences(words), out = []; let s = ss.length ? ss[0].s : 0;
  while (dur - s > 3) {
    let e = dur; if (dur - s > length * 1.3) { const o = ss.filter(x => x.e >= s + length * .65 && x.e <= s + length * 1.25), v = x => sscore(x.t)[0] - Math.abs(x.e - s - length) / length * 3; e = o.length ? o.reduce((a, b) => v(b) > v(a) ? b : a).e : s + length; }
    out.push([Math.max(0, s), Math.min(dur, e + .05)]); s = e;
  }
  return out.length ? out : [[0, dur]];
}

// ---------- Tugas AI ----------
const JSON_ONLY = 'Balas HANYA dengan JSON valid tanpa penjelasan dan tanpa pagar kode.';
const transcript = (words, limit = 90000) => { const o = sentences(words).map(s => `[${s.s.toFixed(1)}-${s.e.toFixed(1)}] ${s.t}`).join('\n'); return o.length <= limit ? o : o.slice(0, limit) + '\n[transkrip dipotong karena terlalu panjang]'; };
export function promptFor(task, a, project, clip) {
  if (task === 'moments') return `Kamu editor video pendek berpengalaman. Dari transkrip di bawah, pilih maksimal ${a.want} momen terbaik untuk TikTok, Reels, dan Shorts.
Aturan: setiap momen berdiri sendiri tanpa konteks tambahan, durasi ${a.lo} sampai ${a.hi} detik, dibuka kalimat yang bikin berhenti scroll, dan ditutup kalimat yang tuntas. Momen tidak boleh saling tumpang tindih. Waktu dalam detik sesuai transkrip. Jangan mengarang isi yang tidak ada.
${a.focus ? 'Fokus khusus: ' + a.focus : ''}
Tulis judul, hook, dan caption dalam bahasa yang sama dengan transkrip. Hook maksimal 8 kata. Hashtag harus sesuai topik klipnya, bukan yang generik. Skor 0 sampai 100.
${JSON_ONLY} Bentuknya:
{"clips":[{"start":12.3,"end":45.6,"title":"","hook":"","caption":"","hashtags":["#a"],"score":90,"why":"alasan singkat","broll":["kata kunci gambar dalam bahasa Inggris"]}]}

Transkrip:
${transcript(project.words)}`;
  const text = clip ? clip.words.map(w => w.w).join(' ') : '';
  if (task === 'hooks') return `Buat 6 variasi hook (maksimal 8 kata) untuk video pendek ini. Setiap variasi memakai sudut berbeda: pertanyaan, kontradiksi, angka, cerita, peringatan, manfaat. Setia pada isi, jangan menipu penonton. Pakai bahasa yang sama dengan transkrip. Buat juga satu judul, satu caption, dan 5 hashtag sesuai topik.
${JSON_ONLY} Bentuknya: {"hooks":["",""],"title":"","caption":"","hashtags":["#a"]}

Transkrip klip: ${text}`;
  if (task === 'sebar') return `Tulis teks postingan untuk video pendek ini, disesuaikan dengan kebiasaan tiap platform. Setia pada isi video, jangan mengarang fakta. Pakai bahasa yang sama dengan transkrip.
YouTube Shorts: judul maksimal 70 karakter yang memuat kata kunci pencarian, deskripsi 1 sampai 2 kalimat, ditutup 3 hashtag.
TikTok: satu sampai dua kalimat santai yang memancing komentar, ditutup 3 sampai 5 hashtag.
Facebook: 2 sampai 3 kalimat yang bercerita, ditutup satu pertanyaan, maksimal 2 hashtag.
${JSON_ONLY} Bentuknya: {"youtube":{"title":"","text":""},"tiktok":{"text":""},"facebook":{"title":"","text":""},"hashtags":["#a"]}

Judul klip: ${clip.title}
Transkrip klip: ${text}`;
  if (task === 'translate') return `Terjemahkan setiap baris subtitle ke bahasa ${a.lang}. Pakai bahasa lisan yang alami dan singkat. Jumlah dan urutan baris harus sama persis.
${JSON_ONLY} Bentuknya: {"lines":["",""]}

` + lines(voiceWords(clip)).map((x, i) => `${i + 1}. ${x.t}`).join('\n');
  if (task === 'ad' || task === 'idea') { const what = task === 'ad' ? `iklan produk afiliasi.\nProduk: ${a.name}\nHarga: ${a.price || '-'}\nInfo: ${a.info || '-'}\nJangan membuat klaim yang tidak ada di info produk.` : `video edukasi singkat dari ide ini: ${a.info}\nPastikan faktanya benar. Kalau ada hal yang belum pasti, katakan belum pasti.`; return `Tulis naskah ${what}
Gaya: ${a.tone || 'santai dan akrab'}. Panjang total sekitar ${a.dur || 30} detik (kira-kira ${Math.floor((a.dur || 30) * 2.4)} kata). Bagi menjadi ${a.scenes || 5} adegan. Adegan pertama harus memancing perhatian. Tulis angka dan singkatan dengan ejaan lisan.
${JSON_ONLY} Bentuknya:
{"title":"","hook":"maksimal 8 kata","caption":"","hashtags":["#a"],"scenes":[{"text":"kalimat yang diucapkan","visual":"gambaran visual untuk pembuat gambar","keyword":"kata kunci stok dalam bahasa Inggris"}]}`; }
  throw new UserError('Tugas AI tidak dikenal.');
}
export function lines(words, n = 7) {
  const out = []; let cur = []; words.forEach((w, i) => { cur.push(w); const x = words[i + 1], gap = x && x.seg === w.seg ? x.s - w.e : 9; if (cur.length >= n || gap > .6 || END.test(w.w)) { out.push({ s: cur[0].s, e: cur[cur.length - 1].e, t: cur.map(y => y.w).join(' ') }); cur = []; } }); return out;
}
// Terima JSON dari AI apa pun, termasuk yang dibungkus kalimat pembuka atau pagar kode.
export function parse(text) {
  text = String(text || ''); if (!text.includes('"')) text = text.replace(/[“”]/g, '"');
  for (let i = 0; i < text.length; i++) { if (text[i] !== '{' && text[i] !== '[') continue; const e = close(text, i); if (e < 0) continue; let v; try { v = JSON.parse(text.slice(i, e)); } catch { continue; } if (Array.isArray(v)) { if (v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])) return { clips: v }; } else if (Object.keys(v).length) return v; }
  throw new UserError('Jawaban AI belum berupa JSON lengkap. Salin seluruh jawabannya, dari tanda { pertama sampai } terakhir.');
}
function close(t, i) { let d = 0, q = false; for (let k = i; k < t.length; k++) { const c = t[k]; if (q) { if (c === '\\') k++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === '{' || c === '[') d++; else if (c === '}' || c === ']') { if (!--d) return k + 1; } } return -1; }
const secs = v => typeof v === 'number' ? v : (String(v ?? '').match(/\d+(?:\.\d+)?/g) || []).slice(0, 3).reduce((r, x) => r * 60 + +x, 0);
export const textOf = (v, n) => String(v || '').trim().slice(0, n);
export const tagList = v => (typeof v === 'string' ? v.split(/\s+/) : Array.isArray(v) ? v : []).map(x => String(x).replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean).map(x => '#' + x).slice(0, 10);
export function cleanMoments(d, words, dur) {
  const out = [], ss = sentences(words), near = (k, t) => ss.reduce((a, b) => Math.abs(b[k] - t) < Math.abs(a[k] - t) ? b : a)[k];
  for (const c of Array.isArray(d.clips) ? d.clips : []) {
    if (!c || typeof c !== 'object') continue; let s = Math.max(0, secs(c.start)), e = Math.min(dur, secs(c.end)); if (!(e - s >= 3)) continue;
    if (ss.length) { const a = near('s', s), b = near('e', e); if (Math.abs(a - s) < 2.5) s = a; if (Math.abs(b - e) < 2.5) e = b; } if (e - s < 3) continue; const sc = parseFloat(c.score);
    out.push({ start: s, end: e, title: textOf(c.title, 90) || 'Tanpa judul', hook: textOf(c.hook, 80), caption: textOf(c.caption, 600), hashtags: tagList(c.hashtags), score: Number.isFinite(sc) ? Math.max(0, Math.min(100, Math.trunc(sc))) : 70, why: textOf(c.why, 240), keywords: (Array.isArray(c.broll) ? c.broll : []).filter(Boolean).slice(0, 5).map(x => textOf(x, 40)) });
  }
  if (!out.length) throw new UserError('Jawaban AI tidak berisi momen yang bisa dipakai. Pastikan transkripnya dari video ini, lalu coba lagi.');
  return out.sort((a, b) => b.score - a.score);
}

// ---------- Penyedia AI dengan kunci sendiri. Browser menghubunginya langsung, tanpa server perantara ----------
export const API = { openai: 'https://api.openai.com/v1', openrouter: 'https://openrouter.ai/api/v1', anthropic: 'https://api.anthropic.com/v1', gemini: 'https://generativelanguage.googleapis.com/v1beta' };
export async function http(url, headers, body, timeout = 240, who = 'Layanan AI') {
  let r, t; try { r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout * 1000), referrerPolicy: 'no-referrer' }); t = await r.text(); } catch { throw new UserError(`${who} tidak bisa dihubungi. Periksa koneksi internet.`); }
  let j = null; try { j = JSON.parse(t); } catch { }
  if (r.ok && j) return j; const x = Array.isArray(j) ? j[0] : j, er = x?.error ?? x, m = er && typeof er === 'object' ? er.message || '' : String(er || '');
  throw new UserError(`${{ 401: 'Kunci API ditolak.', 403: 'Kunci API tidak punya izin.', 404: 'Model tidak ditemukan.', 429: 'Kuota atau saldo API habis.' }[r.status] || `${who} menolak (${r.status}).`} ${m.slice(0, 240)}`.trim());
}
async function creds() { const s = await settings(); if (!API[s.provider] || !s.key) throw new UserError('Belum ada kunci API. Pakai cara salin-tempel ChatGPT, atau isi kunci di Pengaturan.'); return [s.provider, s.key, s.model]; }
const heads = (p, key) => p === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } : p === 'gemini' ? { 'x-goog-api-key': key } : { authorization: 'Bearer ' + key };
export async function listModels() { const [p, key] = await creds(), d = await http(API[p] + '/models', heads(p, key), null, 30); return p === 'gemini' ? (d.models || []).filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.split('/').pop()) : (d.data || []).map(m => m.id).sort(); }
export async function ask(prompt) {
  const [p, key, model] = await creds(); if (!model) throw new UserError('Pilih model AI dulu di Pengaturan.'); const h = heads(p, key);
  if (p === 'anthropic') return ((await http(API[p] + '/messages', h, { model, max_tokens: 8000, messages: [{ role: 'user', content: prompt }] })).content || []).map(b => b.text || '').join('');
  if (p === 'gemini') return ((await http(`${API[p]}/models/${encodeURIComponent(model)}:generateContent`, h, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } })).candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('');
  return (await http(API[p] + '/chat/completions', h, { model, messages: [{ role: 'user', content: prompt }] })).choices?.[0]?.message?.content || '';
}
