// Perantara TikTok untuk Petik. Dipasang di akun Cloudflare Workers milikmu sendiri.
// TikTok mewajibkan rahasia aplikasi saat masuk, dan rahasia tidak boleh ada di website. Tugas perantara ini hanya dua:
// menukar kode masuk, dan meneruskan potongan video ke alamat unggah TikTok. Tidak ada yang disimpan.
//
// Variabel yang perlu diisi di Settings > Variables and Secrets:
//   CLIENT_KEY     Client key dari aplikasi TikTok
//   CLIENT_SECRET  Client secret, simpan sebagai Secret
//   SITUS          Alamat asal Petik, misalnya https://docmcnerds.github.io
const TOKEN = 'https://open.tiktokapis.com/v2/oauth/token/', TUJUAN = /^open-upload[a-z0-9-]*\.tiktokapis\.com$/;
export default {
  async fetch(req, env) {
    const asal = req.headers.get('origin') || '', boleh = !!env.SITUS && asal === env.SITUS.replace(/\/+$/, ''), cors = { 'access-control-allow-origin': boleh ? asal : 'null', 'access-control-allow-methods': 'POST, PUT, OPTIONS', 'access-control-allow-headers': 'content-type, x-tujuan, x-rentang', 'access-control-max-age': '3600', vary: 'origin' };
    const balas = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors }); if (!boleh) return balas({ error: 'Asal permintaan tidak diizinkan. Periksa variabel SITUS.' }, 403);
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    if (req.method === 'POST' && path.endsWith('/token')) {
      const b = await req.json().catch(() => ({})), isi = { client_key: env.CLIENT_KEY, client_secret: env.CLIENT_SECRET, grant_type: b.grant_type };
      if (b.grant_type === 'authorization_code') Object.assign(isi, { code: b.code || '', redirect_uri: b.redirect_uri || '' }); else if (b.grant_type === 'refresh_token') isi.refresh_token = b.refresh_token || ''; else return balas({ error: 'Jenis permintaan tidak dikenal.' }, 400);
      const r = await fetch(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(isi) }); return balas(await r.json().catch(() => ({ error: 'TikTok tidak menjawab.' })), r.status);
    }
    if (req.method === 'PUT' && path.endsWith('/unggah')) {
      let u; try { u = new URL(req.headers.get('x-tujuan') || ''); } catch { return balas({ error: 'Alamat unggah tidak valid.' }, 400); } if (u.protocol !== 'https:' || !TUJUAN.test(u.hostname)) return balas({ error: 'Alamat unggah bukan milik TikTok.' }, 400);
      const r = await fetch(u, { method: 'PUT', headers: { 'content-type': req.headers.get('content-type') || 'video/mp4', 'content-range': req.headers.get('x-rentang') || '' }, body: await req.arrayBuffer() }); return new Response(await r.text(), { status: r.status, headers: cors });
    }
    return balas({ error: 'Tidak ada di sini.' }, 404);
  },
};
