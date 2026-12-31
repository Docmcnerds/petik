// Contoh gaya caption yang digambar oleh mesin yang sama dengan hasil akhirnya
import { cx, html, useEffect, useRef } from './lib.js';
import { drawCaption } from '../engine/text.js';
const DEMO = { words: [{ id: 'a', w: 'Coba', s: 0, e: .5 }, { id: 'b', w: 'gaya', s: .5, e: 2 }, { id: 'c', w: 'ini', s: 2, e: 3 }], segs: [{ s: 0, e: 3 }] };
export function Thumb({ on, name, draw, onClick, ready }) { const r = useRef(); useEffect(() => { const c = r.current; c.width = 340; c.height = 136; const x = c.getContext('2d'); try { draw(x, 340, 136); } catch { } }, [ready]); return html`<button type="button" class=${cx('sty', on && 'on')} aria-pressed=${on} onClick=${onClick}><canvas ref=${r} /><span>${name}</span></button>`; }
export const CapThumb = ({ s, mine = [], ...p }) => html`<${Thumb} name=${s.name} ...${p} draw=${(x, W, H) => drawCaption(x, W, H, { ...DEMO, words: s.max === 1 ? [{ id: 'a', w: 'Gaya', s: 0, e: 3 }] : DEMO.words.map(w => ({ ...w })), cap: { on: true, preset: s.id, y: .5, scale: s.max === 1 ? 3.6 : 3 } }, s.reveal === 'word' ? 2.8 : .9, mine)} />`;
