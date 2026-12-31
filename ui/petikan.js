// Kartu klip: bingkai, caption, dan potongan geraknya digambar oleh mesin yang sama dengan hasil render.
import { cx, fileUrl, go, html, store, useEffect, useMemo, useRef, useState } from './lib.js';
import { kursor, tenang } from './gerak.js';
import { pane } from './split.js';
import { camAt, cover } from '../engine/draw.js';
import { drawCaption } from '../engine/text.js';
import { loadFonts } from '../engine/presets.js';
import { toSrc, total } from '../engine/time.js';

const gambar = new Map(); // bingkai diam yang sudah dibaca, dipakai ulang antar halaman
const bingkai = (pid, t) => { const k = pid + '/' + t; if (!gambar.has(k)) gambar.set(k, (async () => { const im = new Image(); im.src = await fileUrl(`frame/${k}`); await im.decode(); return im; })().catch(e => { gambar.delete(k); throw e; })); if (gambar.size > 160) gambar.delete(gambar.keys().next().value); return gambar.get(k); };
function lukis(x, c, im, w, h, src) {
  const L = c.layout, two = L.mode === 'gaming' || L.mode === 'split', k = L.keys?.length ? camAt(L.keys, src) : null; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  if (two) { const M = L.mode === 'split' ? { ...L, ratioG: L.ratio ?? .5, flip: false } : L; for (const q of ['a', 'b']) { const p = pane(M, q); cover(x, im, w, h, L[q].x, L[q].y, L[q].z, p.x / 3, p.y / 3, p.w / 3, p.h / 3); } } else cover(x, im, w, h, k?.x ?? .5, k?.y ?? .5, k?.z ?? 1, 0, 0, 360, 640);
  if (c.cap?.on && c.words?.length) try { drawCaption(x, 360, 640, c, src, store.state?.settings.presets || []); } catch { }
}
export const saatIni = c => { const len = total(c.segs); return +(c.segs[0].s + Math.min(1.5, len / 3)).toFixed(1); };

// Satu pemutar untuk semua kartu: berpindah ke kartu yang ditunjuk kursor
let vid = null, giliran = 0;
export async function putar(cv, c, pid, akhir) {
  const id = ++giliran, src = await fileUrl('video/' + pid); if (id !== giliran) return () => { }; vid ||= Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }); if (vid.dataset.pid !== pid) { vid.src = src; vid.dataset.pid = pid; } let i = 0, mulai = c.segs[0].s, raf = 0, on = true; const x = cv.getContext('2d'), v = vid;
  v.currentTime = mulai; await v.play().catch(() => { }); const f = () => { if (!on || id !== giliran) return; const s = c.segs[i], t = v.currentTime; if (t >= s.e - .03 || t > mulai + 14) { i = t > mulai + 14 ? 0 : (i + 1) % c.segs.length; v.currentTime = c.segs[i].s; if (!i) mulai = c.segs[0].s; } else if (!v.seeking && v.readyState > 1) lukis(x, c, v, v.videoWidth, v.videoHeight, t); raf = requestAnimationFrame(f); }; f();
  return () => { on = false; cancelAnimationFrame(raf); if (id === giliran) v.pause(); akhir?.(); };
}
export function ClipPic({ pid, c, hidup }) {
  const r = useRef(), t = saatIni(c), [siap, setS] = useState(false), key = JSON.stringify([c.layout, c.cap, c.sub, c.words?.length]);
  const diam = async () => { const im = await bingkai(pid, t); if (r.current) { lukis(r.current.getContext('2d'), c, im, im.width, im.height, t); setS(true); } };
  useEffect(() => { let on = true; const see = new IntersectionObserver(async e => { if (!e.some(x => x.isIntersecting)) return; see.disconnect(); try { await loadFonts(store.state?.assets || []); if (on) await diam(); } catch { } }, { rootMargin: '300px' }); see.observe(r.current); return () => { on = false; see.disconnect(); }; }, [pid, t, key]);
  // Kursor yang berhenti sebentar di kartu memutar klipnya tanpa suara
  useEffect(() => { if (!hidup || !kursor()) return; const el = r.current.closest('.shot'); let w, stop = null, dalam = false; const masuk = () => { dalam = true; w = setTimeout(async () => { const s = await putar(r.current, c, pid, () => diam().catch(() => { })); if (dalam) { stop = s; el.classList.add('main'); } else s(); }, 160); }, keluar = () => { dalam = false; clearTimeout(w); el.classList.remove('main'); stop?.(); stop = null; }; el.addEventListener('pointerenter', masuk); el.addEventListener('pointerleave', keluar); return () => { keluar(); el.removeEventListener('pointerenter', masuk); el.removeEventListener('pointerleave', keluar); }; }, [pid, key, hidup]);
  return html`<canvas ref=${r} width="360" height="640" class=${siap && 'siap'} />`;
}

// ---------- Momen utama di Beranda ----------
// Gelombang suara terbentang, lalu bagian terbaiknya dipetik jadi klip. Isinya klip terakhirmu sendiri, atau contoh kalau belum ada.
const N = 64, tinggi = Array.from({ length: N }, (_, i) => { const a = Math.sin(i * 1.7) * Math.sin(i * .37 + 1) * .5 + .5, b = Math.exp(-(((i - 13) / 6) ** 2)) + Math.exp(-(((i - 33) / 6) ** 2)) + Math.exp(-(((i - 53) / 6) ** 2)); return .16 + .34 * a + .5 * b * (.55 + .45 * Math.abs(Math.sin(i * 2.3))); });
const CONTOH = [['Ternyata', 'selama', 'ini', 'salah'], ['Dengar', 'baik', 'baik', 'ya'], ['Ini', 'yang', 'bikin', 'viral']].map((k, n) => ({ id: 'contoh' + n, contoh: n, segs: [{ s: 0, e: 2.4 }], words: k.map((w, i) => ({ id: 'c' + i, w, s: i * .55, e: i * .55 + .55 })), cap: { on: true, preset: ['petik', 'baliho', 'stabilo'][n], y: .62, scale: 1.5 } }));
const LATAR = [['#1F7355', '#0F3A2E'], ['#D9315B', '#6E1732'], ['#2F6DB5', '#173A63']];
function Kartu({ c, n }) {
  const r = useRef(); useEffect(() => {
    let on = true, raf = 0; (async () => {
      await loadFonts(store.state?.assets || []); if (!on) return; const cv = r.current, x = cv.getContext('2d'), nyata = c.contoh == null, im = nyata ? await bingkai(c.pid, saatIni(c)).catch(() => null) : null; if (!on) return; const mulai = nyata ? c.segs[0].s : 0, lama = nyata ? Math.min(6, c.segs[0].e - c.segs[0].s) : 2.4;
      const f = t => { if (nyata && im) lukis(x, c, im, im.width, im.height, t); else { const g = x.createLinearGradient(0, 0, 200, 640), k = LATAR[n]; g.addColorStop(0, k[0]); g.addColorStop(1, k[1]); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = g; x.fillRect(0, 0, 360, 640); x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.arc(180, 236, 74, 0, 7); x.fill(); x.beginPath(); x.ellipse(180, 460, 150, 130, 0, 0, 7); x.fill(); if (!nyata) try { drawCaption(x, 360, 640, c, t, []); } catch { } } };
      f(mulai + .6); if (tenang()) return; let at = 0, last = 0, lihat = true; const o = new IntersectionObserver(e => { lihat = e[0].isIntersecting; }); o.observe(cv); const jalan = now => { if (!on) return o.disconnect(); if (lihat && now - last > 40) { at += Math.min(.1, (now - last) / 1000); last = now; f(mulai + at % lama); } raf = requestAnimationFrame(jalan); }; raf = requestAnimationFrame(jalan);
    })(); return () => { on = false; cancelAnimationFrame(raf); };
  }, [c.id]);
  const isi = html`<canvas ref=${r} width="360" height="640" />`; return c.contoh == null ? html`<a class=${'petikan p' + n} href=${`#/p/${c.pid}/${c.id}`} aria-label=${'Lanjut edit ' + c.title}><span class="mk">${isi}</span></a>` : html`<span class=${'petikan p' + n} aria-hidden="true"><span class="mk">${isi}</span></span>`;
}
export function Gelombang({ puncak, aktif }) {
  const l = useMemo(() => [0, 1, 2].map(i => puncak?.[i] || CONTOH[i]), [puncak?.map(c => c.id).join()]); if (!puncak) return html`<div class="petikan0" />`;
  return html`<div class=${cx('petikan0', aktif && 'aktif')}><div class="gel" aria-hidden="true">${tinggi.map((h, i) => html`<i class=${[13, 33, 53].some(m => Math.abs(i - m) < 6) && 'pt'} style=${`--h:${h.toFixed(3)};--d:${Math.round(i * 11)}ms`} />`)}<b /></div>${l.map((c, n) => html`<${Kartu} key=${c.id} c=${c} n=${n} />`)}</div>`;
}
// Proyek yang sedang disiapkan: gelombangnya terisi seiring kemajuan
export function Siap({ j }) { const v = j?.progress || 0; return html`<div class="siapp"><div class="gel" aria-hidden="true">${tinggi.slice(4, 36).map((h, i) => html`<i class=${i / 32 < v ? 'pt' : ''} style=${`--h:${h.toFixed(3)};--d:${i * 60 % 900}ms`} />`)}</div><b key=${(j?.note || '').replace(/[\d:.]+/g, '')}>${j?.note || 'Menunggu giliran'}</b><span>${Math.round(v * 100)}%</span></div>`; }
