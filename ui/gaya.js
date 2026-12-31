// Contoh gaya caption yang digambar oleh mesin yang sama dengan hasil akhirnya
import { cx, html, useEffect, useRef } from './lib.js';
import { kursor, tenang } from './gerak.js';
import { drawCaption } from '../engine/text.js';
const DEMO = { words: [{ id: 'a', w: 'Coba', s: 0, e: .5 }, { id: 'b', w: 'gaya', s: .5, e: 2 }, { id: 'c', w: 'ini', s: 2, e: 3 }], segs: [{ s: 0, e: 3 }] };
// Contohnya diam. Saat ditunjuk kursor atau baru dipilih, gayanya bergerak seperti di video.
export function Thumb({ on, name, draw, onClick, ready, gerak }) {
  const r = useRef(), stop = useRef(0), seni = t => { const c = r.current; if (!c) return; if (c.width !== 340) { c.width = 340; c.height = 136; } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 340, 136); try { draw(x, 340, 136, t); } catch { } };
  const main = lama => { if (!gerak || tenang()) return; cancelAnimationFrame(stop.current); const t0 = performance.now(), f = n => { const t = (n - t0) / 1000; if (!r.current || t > lama) return seni(); seni(t % 3); stop.current = requestAnimationFrame(f); }; stop.current = requestAnimationFrame(f); };
  useEffect(() => { seni(); return () => cancelAnimationFrame(stop.current); }, [ready]);
  return html`<button type="button" class=${cx('sty', on && 'on')} aria-pressed=${on} onClick=${e => { onClick(e); main(3); }} onPointerEnter=${() => kursor() && main(60)} onPointerLeave=${() => { cancelAnimationFrame(stop.current); seni(); }}><canvas ref=${r} /><span>${name}</span></button>`;
}
export const CapThumb = ({ s, mine = [], ...p }) => html`<${Thumb} name=${s.name} gerak ...${p} draw=${(x, W, H, t) => drawCaption(x, W, H, { ...DEMO, words: s.max === 1 ? [{ id: 'a', w: 'Gaya', s: 0, e: 3 }] : DEMO.words.map(w => ({ ...w })), cap: { on: true, preset: s.id, y: .5, scale: s.max === 1 ? 3.6 : 3 } }, t ?? (s.reveal === 'word' ? 2.8 : .9), mine)} />`;
