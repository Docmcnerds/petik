import { html, useEffect, useLayoutEffect, useRef, useState } from '../vendor/preact-htm.mjs';
import { call, fileUrl, gudang } from '../mesin/petik.js';
import { keluarDialog, pamit, tarik, useHitung, useTinta } from './gerak.js';
export { useSusun } from './gerak.js';
export { html, fileUrl, gudang };
export * from '../vendor/preact-htm.mjs';

// ---------- Mesin di halaman ini ----------
export class ApiError extends Error { constructor(m, status, data) { super(m); this.status = status; this.data = data; } }
async function run(m, path, body, file) { try { return await call(m, path, body, file); } catch (e) { if (!(e instanceof gudang.UserError)) console.error(e); throw new ApiError(e instanceof gudang.UserError ? e.message : `Terjadi kesalahan: ${e?.message || e}`.slice(0, 300), e.status || 500, e.data); } }
export const api = (path, { method, body } = {}) => run(method || (body ? 'POST' : 'GET'), path, body);
export const upload = (path, file) => run('PUT', path, null, file);
// Berkas di ruang simpan ditampilkan lewat alamat sementara
export function useFile(ref) { const [u, s] = useState(''); useEffect(() => { let on = true; s(''); ref && fileUrl(ref).then(x => on && s(x)).catch(() => { }); return () => { on = false; }; }, [ref]); return u; }
export function Img({ file, ...p }) { // gambar baru dibuat saat hampir terlihat
  const r = useRef(), [see, setSee] = useState(false); useEffect(() => { const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setSee(true); o.disconnect(); } }, { rootMargin: '300px' }); o.observe(r.current); return () => o.disconnect(); }, []);
  const u = useFile(see ? file : ''); return html`<img ref=${r} src=${u || 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA='} ...${p} />`;
}
export const saveBlob = (b, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
const touch = matchMedia('(pointer:coarse)').matches;
// iPhone: buka lembar Bagikan supaya videonya bisa masuk ke Foto. PC: unduh biasa.
export async function saveFile(path, name) {
  const f = await gudang.read(path); if (!f) throw new ApiError('Berkasnya sudah tidak ada.', 404); const file = new File([f], name, { type: f.type || (name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.jpg') ? 'image/jpeg' : '') });
  if (touch && navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } saveBlob(file, name);
}
// ---------- Kejadian global ----------
const subs = {};
export const on = (n, f) => { (subs[n] ||= new Set()).add(f); return () => subs[n].delete(f); };
export const emit = (n, v) => subs[n]?.forEach(f => f(v));
export const store = { state: null, jobs: [] };
export async function refreshState() { store.state = await api('state'); emit('state'); return store.state; }
export function useStore(...names) { const [, s] = useState(0); useEffect(() => { const u = names.map(n => on(n, () => s(x => x + 1))); return () => u.forEach(f => f()); }, []); return store; }
let timer, known = {};
export async function pollJobs() {
  clearTimeout(timer); let wait = 4000;
  try {
    const { jobs } = await api('jobs'), first = !Object.keys(known).length && !store.polled; store.polled = true; store.jobs = jobs;
    for (const j of jobs) { const old = known[j.id]; known[j.id] = j.state; if (!first && j.finished && old !== j.state) { emit('jobdone', j); if (j.state === 'error') toast(j.error, 'bad'); } }
    if (jobs.some(j => !j.finished)) wait = 500; emit('jobs');
  } catch { wait = 5000; }
  timer = setTimeout(pollJobs, document.hidden ? 8000 : wait);
}
export const nudge = () => setTimeout(pollJobs, 60);
// ---------- Bantuan ----------
export const go = h => { location.hash = h; };
export const cx = (...a) => a.filter(Boolean).join(' ');
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => b.toString(16).padStart(2, '0')).join('');
export const mmss = (t, d) => { t = Math.max(0, t || 0); const s = d ? (t % 60).toFixed(1).padStart(4, '0') : String(Math.floor(t % 60)).padStart(2, '0'); const m = Math.floor(t / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${s}` : `${m}:${s}`; };
export const ago = t => { const s = Date.now() / 1000 - t; return s < 90 ? 'baru saja' : s < 5400 ? `${Math.round(s / 60)} menit lalu` : s < 129600 ? `${Math.round(s / 3600)} jam lalu` : `${Math.round(s / 86400)} hari lalu`; };
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { }
  const host = document.querySelector('dialog[open]') || document.body, a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; host.append(a); a.focus(); a.setSelectionRange(0, text.length); let ok = false; try { ok = document.execCommand('copy'); } catch { } a.remove(); return ok;
}
export async function copyToast(text, what) { (await copy(text)) ? toast(`${what} disalin`) : toast('Tidak bisa menyalin otomatis. Blok teksnya, lalu salin manual.', 'bad'); }
// ---------- Pesan ----------
export const toast = (msg, kind = '', action) => emit('toast', { id: uid(), msg, kind, action });
export function Toasts() {
  const [l, set] = useState([]), pergi = id => { set(x => x.map(y => y.id === id ? { ...y, pergi: 1 } : y)); setTimeout(() => set(x => x.filter(y => y.id !== id)), 220); };
  useEffect(() => on('toast', t => { set(x => [...x.slice(-2), t]); setTimeout(() => pergi(t.id), t.action ? 8000 : t.kind === 'bad' ? 9000 : 3200); }), []);
  return html`<div class="toasts" role="status" aria-live="polite">${l.map(t => html`<div class=${cx('toast', t.kind, t.pergi && 'pergi')} key=${t.id}>${t.kind !== 'bad' && !t.action && html`<${I} n="check" s=${18} />`}<span>${t.msg}</span>${t.action && html`<button onClick=${() => { t.action.run(); pergi(t.id); }}>${t.action.label}</button>`}<button class="x" aria-label="Tutup pesan" onClick=${() => pergi(t.id)}><${I} n="x" /></button></div>`)}</div>`;
}
export const guard = f => async (...a) => { try { return await f(...a); } catch (e) { if (e.status !== 401) toast(e.message, 'bad'); } };
export function useBusy() { const [b, s] = useState(false); return [b, async f => { s(true); try { return await f(); } catch (e) { if (e.status !== 401) toast(e.message, 'bad'); } finally { s(false); } }]; }
// ---------- Ikon ----------
const P = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7',
  play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', undo: 'M9 7L5 11l4 4M5 11h9a5 5 0 010 10h-3', redo: 'M15 7l4 4-4 4M19 11h-9a5 5 0 000 10h3', cut: 'M8 8l12 9M8 16L20 7M6 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM6 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  text: 'M5 6V4h14v2M12 4v16M9 20h6', words: 'M4 7h9M4 12h16M4 17h11M17 7h3', hook: 'M4 5h16v10h-9l-4 4v-4H4z', frame: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z', move: 'M3 12h11M10 7l5 5-5 5M19 5v14', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 10h4M4 14h4M16 10h4M16 14h4', sound: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11', color: 'M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z', add: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z', trim: 'M7 4v16M17 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3',
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14', check: 'M5 12l5 5 9-11', more: 'M5 12h.01M12 12h.01M19 12h.01', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1', file: 'M6 3h8l4 4v14H6zM14 3v4h4', bag: 'M5 8h14l-1 12H6zM9 8a3 3 0 016 0', bulb: 'M9 18h6M10 21h4M8 14a6 6 0 118 0c-1 .8-1 2-1 2H9s0-1.200-1-2z', stack: 'M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4', phone: 'M8 3h8v18H8zM11 18h2', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', search: 'M11 5a6 6 0 100 12 6 6 0 000-12zM16 16l4 4', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', face: 'M12 4a8 8 0 100 16 8 8 0 000-16zM9 10h.01M15 10h.01M9 14.500c1.800 1.600 4.200 1.600 6 0', key: 'M12 6l6 6-6 6-6-6z', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M19 5l-1.400 1.400M6.400 17.600L5 19', folder: 'M3 6h6l2 2h10v11H3z', edit: 'M4 20l1-5L16 4l4 4L9 19z', send: 'M4 12l16-8-6 16-3-7z', retry: 'M20 5v5h-5M4 19v-5h5M19 10a7.500 7.500 0 00-13-3M5 14a7.500 7.500 0 0013 3',
};
export const I = ({ n, s = 20 }) => html`<svg class="i" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${P[n]} stroke-width=${n === 'more' ? 3 : 1.8} /></svg>`;
export const Mark = ({ s = 26 }) => html`<svg width=${s} height=${s} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--guava)" /><g fill="#fff"><path d="M14 9C9 10 7 14 7 18c0 3 1.700 5 4 5s3.800-1.600 3.800-3.800S13.200 15.600 11.200 15.600c.2-2 1.200-3.400 2.800-4.200z" /><path d="M24.500 9c-5 1-7 5-7 9 0 3 1.700 5 4 5s3.800-1.600 3.800-3.800-1.600-3.600-3.600-3.600c.2-2 1.200-3.400 2.800-4.200z" /></g></svg>`;
// ---------- Kontrol ----------
export const Btn = ({ kind = '', icon, children, busy, class: c, ...p }) => html`<button type="button" class=${cx('btn', kind, c, !children && 'only')} disabled=${busy || p.disabled} aria-busy=${busy || undefined} ...${{ ...p, disabled: busy || p.disabled }}>${busy ? html`<span class="spin" />` : icon && html`<${I} n=${icon} />`}${children && html`<span>${children}</span>`}</button>`;
export const Field = ({ label, hint, children, row }) => html`<label class=${cx('field', row && 'row')}><span class="lab">${label}</span>${children}${hint && html`<small>${hint}</small>`}</label>`;
export const Toggle = ({ label, value, onChange, hint }) => html`<label class="toggle"><span>${label}${hint && html`<small>${hint}</small>`}</span><input type="checkbox" role="switch" checked=${!!value} onChange=${e => onChange(e.target.checked)} /></label>`;
export function Slider({ label, value, min = 0, max = 1, step = .01, onChange, fmt = v => Math.round(v * 100) + '%', def }) {
  return html`<label class="slider"><span>${label}<output>${fmt(value)}</output></span><input type="range" min=${min} max=${max} step=${step} value=${value} style=${`--p:${(value - min) / (max - min) * 100}%`} onInput=${e => onChange(+e.target.value)} onDblClick=${() => def !== undefined && onChange(def)} title=${def !== undefined ? 'Klik dua kali untuk mengembalikan' : undefined} /></label>`;
}
export const Seg = ({ label, value, options, onChange }) => html`<div class="segc tinta" ref=${useTinta(value)} role="radiogroup" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" role="radio" aria-checked=${v === value} class=${v === value && 'on'} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
export const Select = ({ value, onChange, options, ...p }) => html`<select value=${value} onChange=${e => onChange(e.target.value)} ...${p}>${Object.entries(options).map(([k, v]) => html`<option value=${k} selected=${k === value}>${v}</option>`)}</select>`;
export const Color = ({ label, value, onChange, onClear }) => html`<span class="color"><label><input type="color" value=${(value || '#ffffff').slice(0, 7)} onInput=${e => onChange(e.target.value)} /><span>${label}</span></label>${onClear && value && html`<button type="button" aria-label=${'Kembalikan ' + label} onClick=${onClear}><${I} n="x" s=${14} /></button>`}</span>`;
export function Dialog({ title, onClose, children, wide, foot }) {
  const r = useRef();
  useEffect(() => { const d = r.current; d.showModal(); tarik(d, () => tutup.current()); return () => { keluarDialog(d); d.close(); }; }, []); const tutup = useRef(); tutup.current = onClose;
  return html`<dialog ref=${r} class=${wide && 'wide'} onCancel=${e => { e.preventDefault(); onClose(); }} onMouseDown=${e => { if (e.target === r.current) onClose(); }}><div class="dlg"><header><h2>${title}</h2><${Btn} kind="ghost" icon="x" aria-label="Tutup" onClick=${onClose} /></header><div class="dbody">${children}</div>${foot && html`<footer>${foot}</footer>`}</div></dialog>`;
}
// Pengganti prompt() bawaan, yang tidak didukung semua browser.
export const ask = (title, value = '', ok = 'Simpan') => new Promise(done => emit('ask', { title, value, ok, done }));
export function Ask() {
  const [q, s] = useState(null), [v, sv] = useState(''); useEffect(() => on('ask', x => { sv(x.value); s(x); }), []); if (!q) return null;
  const end = r => { q.done(r); s(null); };
  return html`<${Dialog} title=${q.title} onClose=${() => end(null)}><form class="stackv" onSubmit=${e => { e.preventDefault(); if (v.trim()) end(v.trim()); }}><input aria-label=${q.title} value=${v} maxlength="90" onInput=${e => sv(e.target.value)} /><${Btn} kind="main" type="submit" disabled=${!v.trim()}>${q.ok}<//></form><//>`;
}
function Pop({ children }) { const r = useRef(), [atas, setA] = useState(false); useLayoutEffect(() => { const e = r.current, b = e.parentElement.getBoundingClientRect(), h = e.offsetHeight + 12; if (b.bottom + h > innerHeight && b.top > h) setA(true); }, []); useEffect(() => { const e = r.current; return () => pamit(e, { opacity: [1, 0], transform: ['none', 'scale(.97)'] }, 110); }, []); return html`<div class=${cx('pop', atas && 'atasnya')} ref=${r}>${children}</div>`; }
export function Menu({ label = 'Lainnya', items, icon = 'more' }) {
  const [o, s] = useState(false), r = useRef();
  useEffect(() => { if (!o) return; const f = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !r.current?.contains(e.target)) s(false); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, [o]);
  return html`<div class="menu" ref=${r}><${Btn} kind="ghost" icon=${icon} aria-label=${label} aria-expanded=${o} onClick=${e => { e.stopPropagation(); s(!o); }} />${o && html`<${Pop}>${items.filter(Boolean).map(i => html`<button type="button" class=${i.bad && 'bad'} onClick=${e => { e.stopPropagation(); s(false); i.run(); }}><${I} n=${i.icon} s=${18} />${i.label}</button>`)}<//>`}</div>`;
}
// Gelombang kecil yang berdenyut selama ada pekerjaan
export const Denyut = () => html`<span class="denyut" aria-hidden="true"><i /><i /><i /><i /></span>`;
export const Bar = ({ v }) => html`<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(v * 100)}><i style=${`transform:scaleX(${Math.max(.02, v)})`} /></div>`;
export const FilePick = ({ accept, onFiles, multiple, children, kind = '', icon = 'plus', busy }) => { const r = useRef(); return html`<${Btn} kind=${kind} icon=${icon} busy=${busy} onClick=${() => r.current.click()}>${children}<//><input ref=${r} type="file" hidden accept=${accept} multiple=${multiple} onChange=${e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onFiles(f); }} />`; };
function Cap({ v, baru }) { const r = useRef(); useHitung(r, v, baru); return html`<span class=${cx('sticker', v >= 85 ? 'top' : v >= 70 ? 'mid' : 'low')} aria-label=${`Skor ${v} dari 100`}><b ref=${r}>${v}</b></span>`; }
export const Sticker = ({ v, baru }) => v == null ? null : html`<${Cap} v=${v} baru=${baru} />`;

export const LANGS = { auto: 'Deteksi otomatis', id: 'Indonesia', en: 'Inggris', ms: 'Melayu', jw: 'Jawa', su: 'Sunda', ar: 'Arab', ja: 'Jepang', ko: 'Korea', zh: 'Mandarin', hi: 'Hindi', es: 'Spanyol', pt: 'Portugis', fr: 'Prancis', de: 'Jerman', ru: 'Rusia', tr: 'Turki', th: 'Thailand', vi: 'Vietnam', tl: 'Tagalog', it: 'Italia', nl: 'Belanda', ur: 'Urdu', bn: 'Bengali', ta: 'Tamil' };

// Alur AI bersama: kunci API langsung jalan, atau salin-tempel lewat ChatGPT tanpa biaya API.
export function AiFlow({ run, onDone, note, cta = 'Minta AI' }) {
  const s = store.state.settings, auto = s.provider !== 'manual' && s.hasKey && s.model, [manual, setM] = useState(!auto), [ans, setA] = useState(''), [prompt, setP] = useState(''), [busy, go2] = useBusy();
  const get = () => go2(async () => { const { prompt: p } = await run({ how: 'prompt' }); setP(p); await copyToast(p, 'Perintah'); });
  if (!manual) return html`<div class="stackv"><p>${note}</p><${Btn} kind="main" icon="add" busy=${busy} onClick=${() => go2(async () => onDone(await run({ how: 'ai' })))}>${busy ? 'AI sedang membaca…' : cta}<//><button type="button" class="linkish" onClick=${() => setM(true)}>Pakai ChatGPT dengan salin-tempel</button></div>`;
  return html`<div class="stackv"><p>${note}</p><ol class="steps">
    <li><div><b>Salin perintahnya</b><span>Sudah berisi transkrip dan aturan mainnya.</span></div><${Btn} icon="copy" busy=${busy && !prompt} onClick=${get}>${prompt ? 'Salin lagi' : 'Salin'}<//></li>
    <li><div><b>Tempel di ChatGPT</b><span>Paket Plus-mu sudah cukup, tanpa biaya API.</span></div><a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer"><${I} n="send" /><span>Buka ChatGPT</span></a></li>
    <li class="tall"><label><b>Tempel jawabannya di sini</b><textarea rows="5" value=${ans} placeholder=${'{ "…": "…" }'} onInput=${e => setA(e.target.value)} /></label></li></ol>
    ${prompt && html`<details><summary>Lihat perintah</summary><textarea class="mono" readonly rows="6" value=${prompt} onFocus=${e => e.target.select()} /></details>`}
    <${Btn} kind="main" icon="check" busy=${busy && !!prompt} disabled=${!ans.trim()} onClick=${() => go2(async () => onDone(await run({ how: 'paste', answer: ans })))}>Pakai jawaban ini<//>
    ${auto && html`<button type="button" class="linkish" onClick=${() => setM(false)}>Pakai kunci API saja</button>`}</div>`;
}
