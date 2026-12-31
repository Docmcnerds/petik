// Operasi murni pada klip. Semuanya mengembalikan objek baru, jadi urungkan selalu aman.
import { uid } from './lib.js';
import { clamp, toOut, toSrc } from '../engine/time.js';
import { bare } from '../engine/text.js';
const r3 = v => Math.round(v * 1000) / 1000;
export const FILLER = new Set('e ee eee eeee em emm emmm hm hmm hmmm mmm uh uhh um umm eh ehm anu aa aaa ah er erm'.split(' '));
export const isFiller = w => FILLER.has(bare(w.w));
export function withWords(c, p) { // tambah kata bila potongan dipanjangkan melewati rentang awal
  if (c.subs?.asli) { const a = withWords({ ...c, subs: null, words: c.subs.asli.words }, p); return a.range === c.range && a.words === c.subs.asli.words ? c : { ...c, range: a.range, subs: { ...c.subs, asli: { ...c.subs.asli, words: a.words } } }; }
  const have = c.words, add = p.words.filter(w => c.segs.some(s => w.e > s.s && w.s < s.e) && !have.some(h => h.s < w.e - .01 && h.e > w.s + .01));
  const range = { s: Math.min(c.range.s, ...c.segs.map(s => s.s)), e: Math.max(c.range.e, ...c.segs.map(s => s.e)) };
  return add.length || range.s !== c.range.s || range.e !== c.range.e ? { ...c, range, words: add.length ? [...have, ...add.map(w => ({ ...w }))].sort((a, b) => a.s - b.s) : have } : c;
}
export function subtract(segs, a, b) {
  const out = []; for (const s of segs) { if (b <= s.s || a >= s.e) { out.push(s); continue; } if (a - s.s > .06) out.push({ ...s, e: r3(a) }); if (s.e - b > .06) out.push({ s: r3(b), e: s.e }); } return out;
}
export function include(segs, a, b) {
  if (segs.some(s => a >= s.s - .001 && b <= s.e + .001)) return segs; const out = []; let n = { s: r3(a), e: r3(b) }, put = false;
  for (const s of segs) { if (!put && s.e >= n.s - .06 && s.s <= n.e + .06) { n = { ...s, s: Math.min(s.s, n.s), e: Math.max(s.e, n.e) }; continue; } if (!put && s.s > n.e) { out.push(n); put = true; } out.push(s); } if (!put) out.push(n); return out;
}
export function split(c, t) { const S = toSrc(c.segs, t), s = c.segs[S.i]; if (S.src - s.s < .1 || s.e - S.src < .1) return c; const segs = [...c.segs]; segs.splice(S.i, 1, { ...s, e: r3(S.src) }, { s: r3(S.src), e: s.e }); return { ...c, segs }; }
export function trim(c, p, i, side, d) {
  const segs = c.segs.map(s => ({ ...s })), s = segs[i], a = segs[i - 1], b = segs[i + 1];
  if (side === 'l') s.s = r3(clamp(s.s + d, a && a.e <= s.s + .001 ? a.e : 0, s.e - .1)); else s.e = r3(clamp(s.e + d, s.s + .1, b && b.s >= s.e - .001 ? b.s : p.source.dur)); return { ...c, segs };
}
export const itemAt = (c, t, len = 3) => { const s = Math.max(c.range.s, Math.min(toSrc(c.segs, t).src, c.range.e - 1)); return { id: uid(), s: r3(s), e: r3(Math.min(c.range.e, s + len)) }; };
export function autoSfx(c) {
  const out = [], put = (asset, t, vol) => { if (toOut(c.segs, t) != null && !out.some(x => Math.abs(x.t - t) < .6)) out.push({ id: uid(), asset, t: r3(t), vol }); };
  if (c.hook.on && c.hook.text) put('sfx-pop', c.segs[0].s + .05, .5);
  c.segs.forEach((s, i) => { if (i && Math.abs(s.s - c.segs[i - 1].e) > 1.5) put('sfx-wus', s.s, .4); });
  c.broll.forEach(b => put('sfx-wus-cepat', b.s, .35)); c.cards.forEach(b => put(b.type === 'price' ? 'sfx-koin' : 'sfx-ding', b.s, .4)); c.texts.forEach(b => put('sfx-gelembung', b.s, .4)); (c.cam.keys || []).forEach(k => put('sfx-dentum-pendek', k.s, .4));
  let last = -9; for (const w of c.words) if ((w.st?.em || /\d/.test(w.w)) && w.s - last > 4) { put(/\d/.test(w.w) ? 'sfx-ding' : 'sfx-pop', w.s, .32); last = w.s; }
  for (const w of c.words) if (/\?$/.test(w.w) && w.e - last > 5) { put('sfx-gelembung', w.e, .3); last = w.e; }
  return out.sort((a, b) => a.t - b.t);
}
const UNIT = { persen: '%', percent: '%', ribu: ' ribu', juta: ' juta', miliar: ' miliar', triliun: ' triliun', million: ' million', billion: ' billion', x: 'x', kali: 'x' };
export function autoCards(c) {
  const out = []; c.words.forEach((w, i) => { const m = w.w.match(/^[^\d]{0,3}\d[\d.,]*%?/); if (!m || (out.length && w.s - out[out.length - 1].s < 4) || toOut(c.segs, w.s) == null) return; const n = c.words[i + 1], u = n && UNIT[bare(n.w)], k = c.words[i + (u ? 2 : 1)], sub = k && k.s - w.s < 1.5 && !/\d/.test(k.w) ? k.w.replace(/[.,!?]/g, '') : ''; out.push({ id: uid(), type: 'number', text: w.w.replace(/[.,!?]+$/, '') + (u || ''), sub, s: w.s, e: r3(Math.min(c.range.e, w.s + 2.2)), x: .5, y: .34, scale: .8 }); }); return out;
}
export function censor(c, list) { const S = new Set(list.map(bare).filter(Boolean)); let n = 0; const words = c.words.map(w => S.has(bare(w.w)) && !w.bleep ? (n++, { ...w, bleep: true }) : w); return { n, clip: n ? { ...c, words } : c }; }
export function replaceAll(c, a, b) { const x = a.trim().toLowerCase(); let n = 0; if (!x) return { n, clip: c }; const words = c.words.map(w => { const t = w.w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''); if (t.toLowerCase() !== x) return w; n++; return { ...w, w: w.w.replace(t, () => b.trim()) }; }).filter(w => w.w.trim()); return { n, clip: n ? { ...c, words } : c }; }
