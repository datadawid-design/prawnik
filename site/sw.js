// Pamięć offline: pliki podstawowe od razu, ustawy po pierwszym otwarciu.
const V = "__V__", CORE = /*__CORE__*/[], C = "prawnik-" + V;
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(async c => {
  await Promise.all(CORE.map(async u => { const r = await fetch(new Request(u, { cache: "reload" })); if (!r.ok) throw new Error(u + " " + r.status); await c.put(u, r); })); await self.skipWaiting(); })));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("prawnik-") && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") { // strona zawsze świeża, a bez sieci z pamięci
    e.respondWith(fetch(e.request).then(r => r.ok ? r : Promise.reject(r)).catch(async () => (await (await caches.open(C)).match("./")) || Response.error())); return; }
  const own = !u.searchParams.has("v") || u.searchParams.get("v") === V;
  e.respondWith((async () => { const c = await caches.open(C), h = own && await c.match(e.request, { ignoreSearch: true }); if (h) return h;
    const r = await fetch(e.request); if (r.ok && own) c.put(u.origin + u.pathname, r.clone()); return r; })());
});
