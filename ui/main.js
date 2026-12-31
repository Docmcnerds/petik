import { api, Ask, Bar, Btn, cx, gudang, guard, html, I, Mark, nudge, pollJobs, refreshState, render, store, toast, Toasts, useBusy, useEffect, useState, useStore } from './lib.js';
import { Create, Gallery, Home, Project, Settings } from './pages.js';
import { Editor } from './editor.js';
import { Akun, dengarMasuk } from './akun.js';
import { Analisis, Kampanye } from './analisis.js';
import { recover } from '../mesin/petik.js';

const parse = () => (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent);
function Queue() {
  useStore('jobs'); const [open, setO] = useState(false), live = store.jobs.filter(j => !j.finished); if (!live.length) return null;
  return html`<aside class="queue"><button aria-expanded=${open} onClick=${() => setO(!open)}><span class="spin" /><span class="grow" style="text-align:left">${live.length === 1 ? live[0].note : `${live.length} pekerjaan berjalan`}</span><span>${Math.round(live[0].progress * 100)}%</span></button>${open && html`<ul>${live.map(j => html`<li key=${j.id}><b>${j.label}</b><button aria-label=${'Batalkan ' + j.label} onClick=${guard(async () => { await api(`jobs/${j.id}/cancel`, { method: 'POST' }); nudge(); })}><${I} n="x" s=${16} /></button><${Bar} v=${j.progress} /><small>${j.note}</small></li>`)}</ul>`}</aside>`;
}
// Folder pilihan pengguna perlu diizinkan lagi setiap browser dibuka ulang
function Reopen({ onOk }) {
  const [busy, run] = useBusy();
  return html`<div class="pinpage"><${Mark} s=${54} /><h1>Buka lagi folder kerjamu</h1><p>Proyekmu ada di folder <b>${gudang.place.name || 'pilihanmu'}</b>. Browser meminta izin setiap kali dibuka ulang.</p><${Btn} kind="main" class="big" busy=${busy} onClick=${() => run(async () => { if (await gudang.reopenFolder()) onOk(); else toast('Izinnya belum diberikan. Coba lagi, lalu pilih Izinkan.', 'bad'); })}>Buka folder<//><${Btn} kind="ghost" onClick=${() => run(async () => { if (confirm('Pakai ruang browser? Isi folder lamamu tidak dihapus, tapi proyek di dalamnya tidak tampil sampai foldernya dipilih lagi di Pengaturan.')) { await gudang.useBrowser(); onOk(); } })}>Pakai ruang browser saja<//></div>`;
}
function App() {
  const [r, setR] = useState(parse), [st, setSt] = useState('load'), [err, setE] = useState('');
  const go = async () => { await recover(); await refreshState(); setSt('ok'); pollJobs(); dengarMasuk(); };
  const boot = async () => { setSt('load'); try { if (await gudang.openStore()) await go(); else setSt('folder'); } catch (e) { console.error(e); setSt('err'); setE(e.message); } };
  useEffect(() => { const f = () => { setR(parse()); scrollTo(0, 0); }; addEventListener('hashchange', f); boot(); return () => removeEventListener('hashchange', f); }, []);
  if (st === 'load') return html`<p class="boot">Membuka Petik…</p>`; if (st === 'folder') return html`<${Reopen} onOk=${go} /><${Ask} /><${Toasts} />`;
  if (st === 'err') return html`<div class="pinpage"><h1>Petik belum bisa dibuka</h1><p>${err}</p><${Btn} kind="main" onClick=${boot}>Coba lagi<//></div>`;
  if (r[0] === 'p' && r[2]) return html`<${Editor} key=${r[2]} pid=${r[1]} cid=${r[2]} /><${Ask} /><${Toasts} />`;
  const at = r[0] || '', nav = [['', 'home', 'Beranda'], ['galeri', 'grid', 'Galeri'], ['analisis', 'eye', 'Analisis'], ['kampanye', 'bag', 'Kampanye'], ['akun', 'link', 'Akun'], ['pengaturan', 'gear', 'Pengaturan']];
  return html`<div class="shell"><nav class="side" aria-label="Menu utama"><a class="logo" href="#/"><${Mark} s=${32} />Petik</a>${nav.map(([k, i, t]) => html`<a class=${cx('nav', k === 'akun' && 'desk', (at === 'akun' && k === 'pengaturan') && 'onp', (at === k || (!k && ['p', 'buat', 'serial'].includes(at))) && 'on')} href=${'#/' + k} aria-current=${at === k ? 'page' : undefined}><${I} n=${i} />${t}</a>`)}</nav>
    ${r[0] === 'p' ? html`<${Project} key=${r[1]} pid=${r[1]} />` : r[0] === 'buat' ? html`<${Create} key=${r[1]} kind=${r[1]} />` : r[0] === 'galeri' ? html`<${Gallery} />` : r[0] === 'pengaturan' ? html`<${Settings} />` : r[0] === 'analisis' ? html`<${Analisis} />` : r[0] === 'kampanye' ? html`<${Kampanye} />` : r[0] === 'akun' ? html`<${Akun} />` : html`<${Home} />`}</div><${Queue} /><${Ask} /><${Toasts} />`;
}
const show = () => render(html`<${App} />`, document.getElementById('app'));
// Service worker membuat Petik bisa dibuka tanpa internet dan memberi mesin AI akses ke semua inti prosesor
(async () => {
  if ('serviceWorker' in navigator && isSecureContext) {
    const reg = navigator.serviceWorker.register('sw.js').catch(() => null);
    if (!crossOriginIsolated && !sessionStorage.muat) { const ok = await Promise.race([reg.then(async r => { if (!r) return false; if (!navigator.serviceWorker.controller) await new Promise(d => navigator.serviceWorker.addEventListener('controllerchange', d, { once: true })); return true; }), new Promise(d => setTimeout(d, 4000, false))]); try { sessionStorage.muat = 1; } catch { } if (ok) return location.reload(); }
  } show();
})();
