// Transkrip per kata. Suara dipotong di sela ucapan, jadi video berjam-jam pun hemat memori.
import { list as isi, nap, phone, round, UserError } from './gudang.js';
import { istilah as betulkan } from './koreksi.js';
import { otak } from './otak.js';
import { Sound } from './media.js';
export const SIZES = { auto: 'Otomatis (disarankan)', besar: 'Paling teliti (570 MB)', small: 'Sedang (410 MB)', base: 'Cepat, sering salah (165 MB)', tiny: 'Paling ringan, paling sering salah (100 MB)' };
// Model paling teliti hanya wajar dijalankan kartu grafis PC. Ponsel memakai yang sedang. Kalau halamannya pernah mati di tengah transkrip
// (kehabisan memori tidak sempat memberi kabar, jadi tandanya tertinggal), ponsel itu seterusnya memakai yang ringan.
const tanda = (k, v) => { try { if (v === undefined) return localStorage[k]; if (v) localStorage[k] = v; else delete localStorage[k]; } catch { } };
if (tanda('petik-berat')) { tanda('petik-berat', ''); tanda('petik-ringan', '1'); }
addEventListener('pagehide', () => tanda('petik-berat', ''));
export async function ukuran(v) { if (v !== 'auto' && SIZES[v]) return v; let gpu = false; try { const a = await navigator.gpu?.requestAdapter(); gpu = !!a && !a.info?.isFallbackAdapter; } catch { } return phone ? gpu && !tanda('petik-ringan') ? 'small' : 'base' : gpu ? 'besar' : 'small'; }
// Selama berjalan di ponsel, tandanya dipasang
export async function transcribe(...a) { const berat = phone && a[4].telinga === 'auto' && await ukuran('auto') === 'small'; if (berat) tanda('petik-berat', '1'); try { return await dengarkan(...a); } finally { if (berat) tanda('petik-berat', ''); } }
export function pieces(pk, dur, max = 28) { // potong di titik paling senyap, lewati bagian tanpa suara
  const out = [], lv = (a, b) => { let m = 0; for (let i = Math.floor(a * 40); i < b * 40 && i < pk.length; i++) m = Math.max(m, pk[i]); return m; }; let s = 0;
  while (s < dur - .2) {
    while (s < dur && lv(s, s + .25) < 5) s += .25; if (s >= dur - .2) break; s = Math.max(0, s - .2); let e = Math.min(dur, s + max);
    if (e < dur) { let best = Infinity; for (let t = s + 14; t < s + max - .3; t += .1) { const v = lv(t, t + .3) - (t - s) * .15; if (v <= best) { best = v; e = t + .15; } } }
    out.push([s, e]); s = e;
  } return out;
}
async function dengarkan(file, dur, pk, lang, set, job, tick) { // set: pengaturan pengguna, dipakai untuk ukuran model dan daftar istilah
  if (!pk.length) return { words: [], lang: lang === 'auto' ? 'id' : lang }; const size = await ukuran(set.telinga), daftar = set.istilah || [], bantu = daftar.length ? `Nama dan istilah: ${daftar.join(', ')}.` : '';
  const nama = { besar: 'large-v3-turbo', small: 'small', base: 'base', tiny: 'tiny' }[size], ada = (await isi('model')).some(n => n.includes(`whisper-${nama}_`) && n.includes('decoder_model'));
  const load = cpu => otak('asrLoad', { size, cpu }, { job, say: p => { if (p.size > 1e6) tick(.02, p.load < p.size ? ada ? 'Membuka model transkrip' : `Mengunduh model transkrip ${Math.round(p.load / 1e6)} dari ${Math.round(p.size / 1e6)} MB (cukup sekali)` : 'Menyiapkan model transkrip'); } });
  tick(.01, 'Menyiapkan model transkrip'); let dev = await load(false); job.step(); const snd = await Sound.open(file), list = pieces(pk, dur), words = []; if (!snd) return { words, lang: 'id' };
  const clip = async ([s, e]) => (await snd.block(s, Math.round((e - s) * 16000), 16000, 1))[0];
  const safe = async (cmd, a) => { try { return await otak(cmd, a, { job }); } catch (e) { job.step(); if (dev.device !== 'gpu') throw e; tick(null, 'Pindah ke mode CPU'); dev = await load(true); return otak(cmd, a, { job }); } }; // kartu grafis tertentu gagal di tengah jalan
  if (!lang || lang === 'auto') { const v = {}; for (const p of [...new Set([0, .4, .75].map(k => list[Math.floor(list.length * k)]))]) { const l = await safe('asrLang', { audio: await clip(p) }); v[l] = (v[l] || 0) + 1; } lang = Object.entries(v).sort((a, b) => b[1] - a[1])[0]?.[0] || 'id'; }
  for (const [i, p] of list.entries()) {
    tick(.05 + .95 * i / list.length, `Transkrip ${clock(p[0])} dari ${clock(dur)}`); const r = await safe('asr', { audio: await clip(p), lang, istilah: bantu }); let run = 0, before = '';
    for (const x of r) {
      const t = x.w.trim(); if (!t || /^[\[(♪].*[\])♪]?$/.test(t)) continue; const s = p[0] + (x.s ?? 0), e = Math.min(p[1] + .1, p[0] + (x.e ?? x.s + .3)), last = words[words.length - 1];
      if (last && !x.w.startsWith(' ') && !['ja', 'zh', 'th'].includes(lang) && /^[-'’.,!?%]/.test(t)) { last.w += t; last.e = round(Math.max(last.e, e)); if (/[\p{L}\p{N}]/u.test(t) && x.p < (last.p ?? 1)) last.p = x.p; continue; }
      const low = t.toLowerCase(); run = low === before ? run + 1 : 0; before = low; if (run > 3) continue; // buang pengulangan macet
      words.push({ w: t, s: round(s), e: round(Math.max(e, s + .04)), ...(x.p < .9 ? { p: x.p } : {}) });
    } await nap();
  }
  await otak('asrFree').catch(() => { }); words.sort((a, b) => a.s - b.s); words.forEach((w, i) => { const n = words[i + 1]; if (n && w.e > n.s) w.e = Math.max(w.s + .02, n.s); if (w.e - w.s > 1.6) w.e = round(w.s + 1.6); w.id = 'w' + i; }); return { words: betulkan(words, daftar), lang, device: dev };
}
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// Ubah tempo tanpa mengubah nada (WSOLA)
export function tempo(x, rate, sr) {
  if (Math.abs(rate - 1) < .02) return x; const W = Math.round(sr * .03) * 2, H = W / 2, S = Math.round(sr * .008), out = new Float32Array(Math.ceil(x.length / rate) + W * 2), win = Float32Array.from({ length: W }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / W)); let prev = 0, o = 0;
  for (let k = 0; ; k++) { const want = Math.round(k * H * rate); if (want + W + S >= x.length) break; let at = want; if (k) { const r = prev + H; let best = -Infinity; for (let d = -S; d <= S; d += 2) { const p = want + d; if (p < 0) continue; let c = 0; for (let i = 0; i < H; i += 4) c += x[p + i] * x[r + i]; if (c > best) { best = c; at = p; } } } for (let i = 0; i < W; i++) out[o + i] += x[at + i] * win[i]; prev = at; o += H; }
  return out.slice(0, Math.min(out.length, Math.ceil(x.length / rate)));
}
export async function speak(text, { lang = 'id', voice, speed = 1 } = {}, job, tick) {
  const r = await otak('speak', { text, lang, voice: voice || undefined, speed: lang === 'en' ? speed : 1 }, { job, say: p => p.size && tick?.(p.load < p.size ? `Memuat suara ${Math.round(p.load / 1e6)} dari ${Math.round(p.size / 1e6)} MB (cukup diunduh sekali)` : 'Menyiapkan suara') }); if (!r.pcm.length) throw new UserError('Suara untuk adegan ini kosong. Periksa tulisannya.');
  return lang === 'en' ? r : { ...r, pcm: tempo(r.pcm, speed, r.sr) };
}
