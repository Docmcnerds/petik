// Panduan menyalakan Petik Tautan. Begitu layanannya menjawab, tautan tadi langsung diproses.
import { api, Btn, Dialog, html, saveBlob, useBusy, useEffect, useState } from './lib.js';
import { zip } from '../mesin/zip.js';
const ISI = ['Nyalakan Petik Tautan.bat', 'Lepas Petik Tautan.bat', 'tautan.py'], windows = /Windows/.test(navigator.userAgent);
async function paket() {
  const enc = new TextEncoder(), out = []; for (const n of ISI) { const r = await fetch('pembantu/' + encodeURIComponent(n)); if (!r.ok) throw new Error('Berkasnya belum bisa diambil. Periksa internet, lalu coba lagi.'); let t = await r.text(); if (n.endsWith('.bat')) t = t.replace(/\r?\n/g, '\r\n'); out.push(['PetikTautan/' + n, enc.encode(t)]); }
  saveBlob(await zip(out), 'PetikTautan.zip');
}
export function TautanDlg({ sebab, onClose, onSiap }) {
  const [s, setS] = useState(sebab), [busy, run] = useBusy();
  useEffect(() => { if (!windows) return; let on = true; (async () => { while (on) { const { siap } = await api('tautan'); if (!on) return; if (siap === 'ya') return onSiap(); setS(siap); await new Promise(r => setTimeout(r, 1500)); } })(); return () => { on = false; }; }, []);
  if (!windows) return html`<${Dialog} title="Tautan ini butuh PC Windows" onClose=${onClose}><p>YouTube, TikTok, dan situs sejenis hanya bisa diambil lewat Petik Tautan, program kecil di PC Windows.</p><p>Di perangkat ini, simpan dulu videonya ke galeri lalu tekan Pilih video. Tautan Dropbox dan berkas video langsung tetap bisa dipakai di sini, asalkan tanpa memotong menitnya.</p><//>`;
  return html`<${Dialog} title="Nyalakan Petik Tautan" onClose=${onClose}><p>YouTube, TikTok, dan situs sejenis tidak mengizinkan website mengambil videonya langsung. Petik Tautan, program kecil di PC-mu, yang mengambilkannya.</p>
    <a class="btn main" href="petik-tautan://buka">Nyalakan</a><p class="tunggu" role="status">Menunggu Petik Tautan. Videomu diambil otomatis begitu menyala. Kalau browser bertanya, pilih Izinkan.</p>
    ${s === 'ditolak' && html`<p class="izin"><b>Sudah menyala tapi tetap menunggu?</b> Browser sedang memblokir sambungannya. Tekan ikon di sebelah kiri alamat website, izinkan akses ke jaringan lokal atau aplikasi di perangkat ini, lalu muat ulang halaman.</p>`}
    <details><summary>Baru pertama kali?</summary><ol class="steps"><li><div>Unduh, lalu ekstrak foldernya ke tempat yang tetap, misalnya drive E.<div class="rowh"><${Btn} class="sm" icon="down" busy=${busy} onClick=${() => run(paket)}>Unduh Petik Tautan<//></div></div></li><li><div>Klik dua kali <b>Nyalakan Petik Tautan</b>. Kalau Windows memperingatkan, pilih More info lalu Run anyway.</div></li><li><div>Tunggu sampai tertulis sudah menyala. Setelah ini cukup pakai tombol Nyalakan di atas.</div></li></ol></details><//>`;
}
