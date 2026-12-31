// Penghubung ke pekerja AI. Pekerja dimatikan bila lama menganggur supaya memori kembali.
import { rootHandle, UserError } from './gudang.js';
let w = null, n = 0, rest = 0; const wait = new Map();
export function stopOtak() { w?.terminate(); w = null; for (const [no] of wait.values()) no(new UserError('Dihentikan.')); wait.clear(); }
export function otak(cmd, arg = {}, { say, move = [], job } = {}) {
  clearTimeout(rest); if (!w) { w = new Worker(new URL('./otak.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const x = wait.get(data.id); if (!x) return; if (data.say) return x[2]?.(data.say); wait.delete(data.id); 'err' in data ? x[0](new UserError('Mesin AI berhenti: ' + data.err)) : x[1](data.ok); if (!wait.size) rest = setTimeout(stopOtak, 90000); }; w.onerror = e => { e.preventDefault?.(); console.error('otak', e.message); const l = [...wait.values()]; wait.clear(); w?.terminate(); w = null; l.forEach(x => x[0](new UserError('Mesin AI tidak bisa dimuat. Muat ulang halaman ini.'))); }; w.postMessage({ id: 0, cmd: 'init', arg: { handle: rootHandle() } }); }
  const id = ++n, off = job?.onStop(stopOtak); return new Promise((ok, no) => { wait.set(id, [no, ok, say]); w.postMessage({ id, cmd, arg }, move); }).finally(() => off?.());
}
