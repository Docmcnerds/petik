// Menyimpan berkas aplikasi supaya bisa dibuka tanpa internet, dan mengisolasi halaman supaya mesin AI bisa memakai banyak inti prosesor.
const V = 'petik-2.0', BIG = /\/(vendor|fonts)\//, webkit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('petik-') && k !== V) await caches.delete(k); await self.clients.claim(); })()));
const guard = r => { if (!r || r.type === 'opaque' || r.status === 0) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', webkit ? 'require-corp' : 'credentialless'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname) || q.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(V), old = await c.match(q, { ignoreSearch: true }); if (old && BIG.test(u.pathname)) return guard(old);
    try { const r = await fetch(q.url, { cache: 'no-cache', credentials: 'same-origin' }); if (r.ok) e.waitUntil(c.put(q.url.split('?')[0], r.clone()).catch(() => { })); return guard(r); } catch (x) { if (old) return guard(old); throw x; }
  })());
});
