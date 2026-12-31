// Lapisan gerak Petik. Aturannya satu: gerak menjelaskan apa yang baru terjadi, lalu cepat selesai.
import { useEffect, useLayoutEffect, useRef } from '../vendor/preact-htm.mjs';
export const OUT = 'cubic-bezier(.23,1,.32,1)', GESER = 'cubic-bezier(.77,0,.175,1)', LACI = 'cubic-bezier(.32,.72,0,1)';
const mq = matchMedia('(prefers-reduced-motion:reduce)'), halus = matchMedia('(hover:hover) and (pointer:fine)');
export const tenang = () => mq.matches, kursor = () => halus.matches;
const jeda = ms => new Promise(r => setTimeout(r, ms));

// ---------- Keluar ----------
// Preact langsung melepas elemen, jadi salinannya yang memainkan animasi keluar dan tidak menghalangi klik.
export function pamit(el, to, ms = 150) {
  if (!el?.isConnected || document.hidden) return; const b = el.getBoundingClientRect(); if (!b.width || b.bottom < 0 || b.top > innerHeight) return;
  const g = el.cloneNode(true), src = [...el.querySelectorAll('canvas')], isi = el.querySelector('.dbody'); g.removeAttribute('data-k'); g.querySelectorAll('video,audio').forEach(v => v.removeAttribute('src')); g.inert = true; g.setAttribute('aria-hidden', 'true'); if (g.tagName === 'DIALOG') g.setAttribute('open', '');
  Object.assign(g.style, { position: 'fixed', inset: 'auto', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', margin: 0, zIndex: 95, pointerEvents: 'none', animation: 'none', transition: 'none', viewTransitionName: 'none' });
  document.body.append(g); if (isi) g.querySelector('.dbody').scrollTop = isi.scrollTop; g.querySelectorAll('canvas').forEach((c, i) => { try { c.getContext('2d').drawImage(src[i], 0, 0); } catch { } });
  const a = g.animate(tenang() ? { opacity: [1, 0] } : to, { duration: ms, easing: OUT, fill: 'forwards' }), z = () => g.remove(); a.finished.then(z, z); setTimeout(z, ms + 400);
}
export function tirai() { if (document.hidden) return; const t = document.createElement('div'); t.className = 'tirai'; document.body.append(t); const z = () => t.remove(); t.animate({ opacity: [1, 0] }, { duration: 180, easing: OUT, fill: 'forwards' }).finished.then(z, z); setTimeout(z, 600); }

// ---------- Penanda pilihan yang bergeser ----------
export function useTinta(dep) {
  const r = useRef(); useLayoutEffect(() => {
    const c = r.current; if (!c) return; const f = () => { const o = c.querySelector(':scope > .on'); c.style.setProperty('--ada', o ? 1 : 0); if (o) c.style.setProperty('--kotak', `inset(${o.offsetTop}px ${c.scrollWidth - o.offsetLeft - o.offsetWidth}px ${c.scrollHeight - o.offsetTop - o.offsetHeight}px ${o.offsetLeft}px round var(--bulat,9px))`); };
    f(); const t = setTimeout(() => c.dataset.tinta = '', 60), o = new ResizeObserver(f); o.observe(c); return () => { clearTimeout(t); o.disconnect(); };
  }, [dep]); return r;
}

// ---------- Daftar yang berpindah susunan ----------
export function useSusun(dep) {
  const r = useRef(), old = useRef(null); const ukur = () => { const m = new Map(); for (const e of r.current?.children || []) if (e.dataset.k) m.set(e.dataset.k, [e.offsetLeft, e.offsetTop]); return m; };
  useLayoutEffect(() => {
    if (!r.current) { old.current = null; return; } const now = ukur(), was = old.current; old.current = now; if (!was?.size || tenang() || document.hidden) return;
    for (const e of r.current.children) { const k = e.dataset.k, b = now.get(k), a = was.get(k); if (!b) continue; if (!a) e.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: OUT }); else if (a[0] !== b[0] || a[1] !== b[1]) { const q = e.getBoundingClientRect(); if (q.top < innerHeight + 400 && q.bottom > -400) e.animate([{ transform: `translate(${a[0] - b[0]}px,${a[1] - b[1]}px)` }, { transform: 'none' }], { duration: 340, easing: GESER }); } }
  }, [dep]);
  useEffect(() => { const f = () => { if (r.current) old.current = ukur(); }; addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return r;
}

// ---------- Pindah halaman ----------
const tinggi = r => r[0] === 'p' ? (r[2] ? 2 : 1) : r[0] === 'buat' ? 1 : 0, gulir = new Map(); let ke = 0;
export const poster = { url: '' }; // gambar kartu yang diklik, dipakai editor sampai videonya siap
const terlihat = e => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width && b.bottom > 0 && b.top < innerHeight ? e : null; };
const cari = (r, lain) => terlihat(r[2] ? document.querySelector('.stage>canvas') : r[0] === 'p' ? (lain[2] ? document.querySelector(`[data-k="${CSS.escape(lain[2])}"] .shot`) : document.querySelector('.sampul')) : lain[0] === 'p' && !lain[2] ? document.querySelector(`[data-k="${CSS.escape(lain[1])}"] .cover`) : null);
export async function pindah(dari, tuju, render) {
  const a = tinggi(dari), b = tinggi(tuju), id = ++ke, D = document.documentElement; gulir.set(dari.join('/'), scrollY);
  const siap = async () => { render(); await jeda(0); for (let i = 0; i < 20 && document.querySelector('.memuat'); i++) await jeda(20); scrollTo(0, b < a ? gulir.get(tuju.join('/')) || 0 : 0); };
  if (!document.startViewTransition || document.hidden || tenang()) return siap();
  const lama = cari(dari, tuju); poster.url = ''; if (lama && tuju[2]) try { poster.url = lama.querySelector('canvas').toDataURL('image/jpeg', .8); } catch { }
  D.dataset.arah = b > a ? 'maju' : b < a ? 'mundur' : 'samping'; if (lama) lama.style.viewTransitionName = 'petikan'; let baru = null;
  try { const t = document.startViewTransition(async () => { if (lama) lama.style.viewTransitionName = ''; await siap(); baru = lama && cari(tuju, dari); if (baru) baru.style.viewTransitionName = 'petikan'; }); t.ready.catch(() => { }); await t.finished; } catch { }
  if (baru) baru.style.viewTransitionName = ''; if (lama) lama.style.viewTransitionName = ''; if (id === ke) delete D.dataset.arah;
}

// ---------- Angka yang menghitung naik ----------
export function useHitung(el, v, on = true, ms = 700) {
  useLayoutEffect(() => { const e = el.current; if (!e || !on || tenang() || document.hidden || !(v > 0)) return; let id; const t0 = performance.now(), f = t => { const k = Math.min(1, (t - t0) / ms); e.textContent = Math.round(v * (1 - (1 - k) ** 3)); if (k < 1) id = requestAnimationFrame(f); }; f(t0); const z = setTimeout(() => { e.textContent = v; }, ms + 200); return () => { cancelAnimationFrame(id); clearTimeout(z); e.textContent = v; }; }, []);
}

// ---------- Lembar bawah di ponsel: ikut jari, lalu diteruskan sesuai kecepatannya ----------
export function tarik(d, tutup) {
  const kecil = () => matchMedia('(max-width:640px)').matches; let s = null;
  const down = e => { if (!kecil() || e.target.closest('button,input,a')) return; const y = new DOMMatrix(getComputedStyle(d).transform).f; s = { id: e.pointerId, y0: e.clientY - y, y, v: 0, t: performance.now(), at: e.clientY, h: d.offsetHeight }; d.getAnimations().forEach(a => a.cancel()); d.style.transition = 'none'; d.style.transform = `translateY(${y}px)`; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = e => { if (!s || e.pointerId !== s.id) return; const n = performance.now(), dy = e.clientY - s.at; if (dy) { s.v = dy / Math.max(8, n - s.t); s.t = n; s.at = e.clientY; } const y = e.clientY - s.y0; s.y = y < 0 ? y * s.h * .3 / (s.h - .3 * y) : y; d.style.transform = `translateY(${s.y}px)`; };
  const up = e => { if (!s || e.pointerId !== s.id) return; const { y, v, h, t } = s, laju = performance.now() - t > 50 ? 0 : v; s = null; if (e.type !== 'pointercancel' && laju > -.2 && (y > h * .4 || laju > .5)) { d.dataset.lepas = Math.round(y); tutup(); return; } d.style.transition = `transform .32s ${LACI}`; d.style.transform = ''; setTimeout(() => { d.style.transition = ''; }, 340); };
  const h = d.querySelector('header'); h.addEventListener('pointerdown', down); h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
}
export function keluarDialog(d) { // lembar bawah turun, dialog biasa mengecil sedikit
  tirai(); const y = +d.dataset.lepas || 0; if (matchMedia('(max-width:640px)').matches) { d.style.transition = 'none'; d.style.transform = ''; pamit(d, { transform: [`translateY(${y}px)`, 'translateY(100%)'] }, y ? 200 : 260); } else pamit(d, { opacity: [1, 0], transform: ['none', 'scale(.97)'] }, 150);
}
