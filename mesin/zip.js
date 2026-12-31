// Pembungkus ZIP tanpa kompresi, cukup untuk video dan suara yang sudah terkompres.
let T; const table = () => T ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
async function crc(b) { const t = table(); let c = ~0; for (let p = 0; p < b.size; p += 4 << 20) for (const x of new Uint8Array(await b.slice(p, p + (4 << 20)).arrayBuffer())) c = t[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; }
export async function zip(files) {
  const out = [], dir = [], enc = new TextEncoder(); let off = 0; const d = new Date(), tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  const head = (sig, n, c, s, x) => { const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const w2 = q => { v.setUint16(o, q, true); o += 2; }, w4 = q => { v.setUint32(o, q, true); o += 4; }; w4(sig); if (x != null) w2(20); w2(20); w2(0x800); w2(0); w2(tm); w2(dt); w4(c); w4(s); w4(s); w2(n.length); w2(0); if (x != null) { w2(0); w2(0); w2(0); w4(0); w4(x); } return v.buffer; };
  for (const [name, data] of files) { const b = data instanceof Blob ? data : new Blob([data]), n = enc.encode(name), c = await crc(b); out.push(head(0x04034b50, n, c, b.size), n, b); dir.push(head(0x02014b50, n, c, b.size, off), n); off += 30 + n.length + b.size; }
  const cd = new Blob(dir), v = new DataView(new ArrayBuffer(22)); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, cd.size, true); v.setUint32(16, off, true); return new Blob([...out, cd, v.buffer], { type: 'application/zip' });
}
