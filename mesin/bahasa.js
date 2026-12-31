// Caption dua bahasa. Setiap klip bisa menyimpan beberapa jalur caption, lalu berganti dengan satu klik.
// Terjemahan Indonesia dan Inggris dikerjakan di perangkat ini, tanpa kunci API dan tanpa kuota.
import { UserError, clone, round } from './gudang.js';
import { otak } from './otak.js';
import { sentences } from './momen.js';
import { voiceWords } from '../engine/time.js';
export const NAMA = { asli: 'Asli', id: 'Indonesia', en: 'Inggris' };
export const BISA = { id: ['en'], ms: ['en'], en: ['id'] }; // bahasa ucapan → terjemahan yang tersedia tanpa AI luar
export const kunci = nama => ({ Indonesia: 'id', Inggris: 'en' })[nama] || nama;

const simpan = c => ({ words: c.words, hook: c.hook.text, title: c.title, caption: c.caption });
// Jalur yang sedang tampil selalu ada di klip itu sendiri, jalur lainnya menunggu di c.subs
export function pakai(c, key) {
  const now = c.sub || 'asli', T = c.subs?.[key]; if (key === now || !T) return c; const { [key]: _, ...rest } = c.subs;
  return { ...c, sub: key, subs: { ...rest, [now]: simpan(c) }, words: T.words, hook: { ...c.hook, text: T.hook ?? c.hook.text }, title: T.title || c.title, caption: T.caption ?? c.caption };
}
export function tambah(c, key, T) { return (c.sub || 'asli') === key ? { ...c, words: T.words, hook: { ...c.hook, text: T.hook ?? c.hook.text }, title: T.title || c.title, caption: T.caption ?? c.caption } : pakai({ ...c, subs: { ...c.subs, [key]: T } }, key); }
export function buang(c, key) { if (key === 'asli') return c; const a = (c.sub || 'asli') === key ? pakai(c, 'asli') : c, { [key]: _, ...rest } = a.subs || {}; return { ...a, subs: rest }; }
export const asliTeks = c => c.subs?.asli ? c.subs.asli : simpan(c);

// Terjemahan dibagi rata sepanjang waktu orangnya benar-benar bicara, jadi jeda tetap tanpa teks
export function sebarkan(text, src, tag) {
  const tok = String(text).trim().split(/\s+/).filter(Boolean); if (!tok.length) return []; const slot = [], all = src.reduce((a, w) => a + w.e - w.s, 0) || .1, len = tok.map(t => t.length + 1.5), sum = len.reduce((a, b) => a + b, 0); let acc = 0; for (const w of src) { slot.push([acc, w.s, w.e]); acc += w.e - w.s; }
  const at = v => { let i = slot.length - 1; while (i > 0 && slot[i][0] > v + 1e-6) i--; return Math.min(slot[i][2], slot[i][1] + v - slot[i][0]); }; let p = 0;
  return tok.map((w, i) => { const s = at(all * p / sum); p += len[i]; const e = at(all * p / sum - 1e-4); return { id: `${tag}${i}`, w, s: round(s), e: round(Math.max(e, s + .05)) }; });
}
export async function terjemahkan(job, c, lang, to, tick) {
  const from = lang === 'ms' ? 'id' : lang; if (from === to) throw new UserError(`Ucapannya sudah berbahasa ${NAMA[to]}.`); if (!BISA[lang]?.includes(to)) throw new UserError('Terjemahan otomatis baru tersedia untuk Indonesia dan Inggris. Untuk bahasa lain, pakai “Bahasa lain dengan AI” di tab Kata.');
  const A = asliTeks(c), ws = voiceWords(c).filter(w => !w.cut && !w.hide), ss = sentences(ws), extra = [A.hook, A.title, A.caption], list = [...ss.map(s => s.t), ...extra].map(t => (t || '').trim()), out = [];
  for (let i = 0; i < list.length; i += 6) { job?.step(); const part = list.slice(i, i + 6); out.push(...await otak('terjemah', { texts: part, from, to }, { job, say: p => p.size && tick?.(0, p.load < p.size ? `Memuat penerjemah ${Math.round(p.load / 1e6)} dari ${Math.round(p.size / 1e6)} MB (cukup diunduh sekali)` : 'Menyiapkan penerjemah') })); tick?.(Math.min(1, (i + 6) / list.length), 'Menerjemahkan caption'); }
  const words = ss.flatMap((s, i) => sebarkan(out[i], s.ws, `${to}${i}-`)), [hook, title, caption] = out.slice(ss.length), cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  return { words, hook: cap(hook || A.hook), title: cap(title || A.title), caption: cap(caption || A.caption) };
}
export const salin = c => clone(c);
