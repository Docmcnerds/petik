// Memperbaiki kata yang salah dengar, di transkrip proyek dan di semua klip yang memuatnya.
import { round } from './gudang.js';
import { norm, sentences } from './momen.js';

export const RAGU = .7; // di bawah nilai ini, Whisper sendiri tidak yakin dengan kata itu
export const ragu = w => w.p != null && w.p < RAGU;
const tepi = w => [w.match(/^[^\p{L}\p{N}]*/u)[0], w.match(/[^\p{L}\p{N}%]*$/u)[0]];

// Ganti satu rangkaian kata. Jumlah kata boleh berubah, waktunya tetap menempel pada ucapan.
export function ganti(words, ids, teks) {
  const i = words.findIndex(w => w.id === ids[0]); if (i < 0 || ids.some((id, k) => words[i + k]?.id !== id)) return words;
  const old = words.slice(i, i + ids.length), tok = String(teks).trim().split(/\s+/).filter(Boolean), bersih = ({ p, ...w }) => w; let baru;
  if (tok.length === old.length) baru = tok.map((t, k) => ({ ...bersih(old[k]), w: t }));
  else { const s = old[0].s, e = old[old.length - 1].e, n = tok.map(t => t.length + 1), sum = n.reduce((a, b) => a + b, 0); let at = 0; baru = tok.map((t, k) => { const a = s + (e - s) * at / sum; at += n[k]; return { ...bersih(old[Math.min(k, old.length - 1)]), id: k ? `${old[0].id}.${k}` : old[0].id, w: t, s: round(a), e: round(Math.max(a + .02, s + (e - s) * at / sum)) }; }); }
  return [...words.slice(0, i), ...baru, ...words.slice(i + ids.length)];
}
const kata = l => l.map(w => w.w).join(' ');
// Judul, caption, dan hook dibuat dari transkrip, jadi ikut dibetulkan kalau memuat kata yang sama
function teks(t, dari, ke) { if (!t || !dari) return t; const k = dari.toLowerCase(); let o = '', i = 0; const low = t.toLowerCase(), huruf = c => c && /[\p{L}\p{N}]/u.test(c); for (; ;) { const j = low.indexOf(k, i); if (j < 0) return o + t.slice(i); const utuh = !huruf(t[j - 1]) && !huruf(t[j + k.length]); o += t.slice(i, j) + (utuh ? (/^\p{Lu}/u.test(t[j]) ? ke.slice(0, 1).toUpperCase() + ke.slice(1) : ke) : t.slice(j, j + k.length)); i = j + k.length; } }
export function terapkan(p, list) { // list: [{ ids, ke }]; mengembalikan jumlah kata yang berubah dan klip yang ikut berubah
  let n = 0; const klip = new Set();
  for (const { ids, ke } of list) {
    const old = p.words.filter(w => ids.includes(w.id)); if (!old.length || old.length !== ids.length) continue; const was = kata(old); p.words = ganti(p.words, ids, ke); n++;
    const polos = s => { const [a, b] = tepi(s); return s.slice(a.length, s.length - b.length || undefined); }, a = polos(was), b = polos(String(ke).trim());
    for (const c of p.clips) {
      const asli = c.subs?.asli || c, sama = asli.words.filter(w => ids.includes(w.id)); if (sama.length !== ids.length) continue; asli.words = ganti(asli.words, ids, ke); klip.add(c);
      if (a && b && a !== b) { asli.title = teks(asli.title, a, b); asli.caption = teks(asli.caption, a, b); if (c.subs?.asli) c.subs.asli.hook = teks(c.subs.asli.hook, a, b); else c.hook.text = teks(c.hook.text, a, b); }
    }
  }
  return { n, klip: [...klip] };
}
function jarak(a, b) { let r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(r[j] + 1, q[j - 1] + 1, r[j - 1] + (a[i - 1] !== b[j - 1])); r = q; } return r[b.length]; }
// Nama dan istilah milik pengguna: ejaan yang mirip dibetulkan, tapi hanya di kata yang memang diragukan
export function istilah(words, daftar) {
  const T = (daftar || []).map(t => t.trim()).filter(t => norm(t).length > 2).map(t => ({ t, k: norm(t), n: t.split(/\s+/).length })).sort((a, b) => b.k.length - a.k.length); if (!T.length) return words; let out = words;
  for (const { t, k, n } of T) for (const m of [...new Set([n, n + 1, Math.max(1, n - 1)])]) for (let i = 0; i + m <= out.length; i++) {
    const l = out.slice(i, i + m), x = norm(kata(l).replace(/\s/g, '')), d = jarak(x, k), yakin = Math.min(...l.map(w => w.p ?? 1)); if (kata(l) === t || l.some(w => w.tetap)) continue;
    if (d === 0 || (yakin < .75 && x[0] === k[0] && d / Math.max(x.length, k.length) <= .3) || (yakin < .45 && d / Math.max(x.length, k.length) <= .4)) { const [a] = tepi(l[0].w), [, b] = tepi(l[m - 1].w); out = ganti(out, l.map(w => w.id), a + t + b); for (let q = i; q < i + n; q++) out[q] = { ...out[q], tetap: 1 }; }
  }
  return out.map(({ tetap, ...w }) => w);
}

// ---------- Koreksi dengan AI ----------
const baris = words => sentences(words);
export function perintah(words, daftar, limit = 90000) {
  const S = baris(words); let t = ''; for (const [i, s] of S.entries()) { const l = `${i + 1}. ${s.ws.map(w => ragu(w) ? `{${w.w}}` : w.w).join(' ')}\n`; if (t.length + l.length > limit) break; t += l; }
  return `Kamu korektor transkrip. Transkrip di bawah dibuat mesin pengenal suara, jadi ada kata yang salah dengar. Kata di dalam kurung kurawal diragukan mesinnya.
Cari kata yang salah dengar, lalu betulkan sesuai konteks kalimat dan topiknya. Aturan:
- Hanya betulkan salah dengar dan salah eja. Jangan memperhalus, meringkas, atau mengubah gaya bicara. Kata gaul seperti "gue", "nggak", "banget" dibiarkan.
- "dari" harus sama persis dengan tulisan di baris itu, tanpa kurung kurawal, paling banyak 5 kata.
- Kalau tidak yakin, jangan diubah.${daftar?.length ? `\n- Nama dan istilah yang benar: ${daftar.join(', ')}.` : ''}
Balas HANYA dengan JSON valid tanpa penjelasan dan tanpa pagar kode. Bentuknya:
{"koreksi":[{"baris":3,"dari":"kata salah","ke":"kata benar"}]}

Transkrip:
${t}`;
}
export function saran(words, d) { // cocokkan jawaban AI dengan kata yang sebenarnya ada di baris itu
  const S = baris(words), out = [], pakai = new Set(); for (const x of (Array.isArray(d?.koreksi) ? d.koreksi : []).slice(0, 2000)) {
    const l = S[(x.baris | 0) - 1]?.ws, a = String(x.dari || '').replace(/[{}]/g, '').trim(), b = String(x.ke || '').replace(/[{}]/g, '').trim(); if (!l || !a || !b || a === b || b.length > 200) continue; const k = a.split(/\s+/).map(norm);
    for (let i = 0; i + k.length <= l.length; i++) { const g = l.slice(i, i + k.length); if (!g.every((w, j) => norm(w.w) === k[j]) || g.some(w => pakai.has(w.id))) continue; g.forEach(w => pakai.add(w.id)); const [m] = tepi(g[0].w), [, z] = tepi(g[g.length - 1].w), [c] = tepi(b), [, e] = tepi(b); out.push({ ids: g.map(w => w.id), dari: kata(g), ke: (c ? '' : m) + b + (e ? '' : z), s: g[0].s, e: g[g.length - 1].e, k: kata(l) }); break; }
  } return out.filter(x => x.dari !== x.ke);
}
