// Keeps the pages and files the app needs when there is no connection.
// Changes are never kept here: they wait in IndexedDB and are sent by the page.
const FILES = "files-1", PAGES = "pages";
const CORE = ["/overview", "/calendar", "/rentals", "/equipment", "/tickets", "/requests", "/inventory", "/inventory/counts", "/ago", "/backload", "/savings", "/contractors", "/files", "/activity", "/sync"];
// Nothing of these is kept: the public pages, and above all the owner's dashboard.
const PUBLIC = /^\/($|(sign-in|set-up|second-step|confirm|hire|quote|forgot|join|reset|product|pricing|billing|security|help|contact|privacy|terms|owner)(\/|$))/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== FILES && k !== PAGES) await caches.delete(k);
  await self.clients.claim();
})()));

const isPage = (r) => r.ok && !r.redirected && (r.headers.get("content-type") || "").includes("text/html");
/** The same page with a pop-up open is still the same page. */
const key = (url) => { const u = new URL(url); for (const p of ["m", "id", "to"]) u.searchParams.delete(p); u.hash = ""; return u.href; };

async function file(req) {
  const hit = await caches.match(req, { cacheName: FILES });
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) await (await caches.open(FILES)).put(req, r.clone());
  return r;
}
async function page(req) {
  try {
    const r = await fetch(req);
    if (isPage(r)) await (await caches.open(PAGES)).put(key(req.url), r.clone());
    return r;
  } catch {
    const pages = await caches.open(PAGES);
    return (await pages.match(key(req.url))) || (await pages.match(key(req.url), { ignoreSearch: true })) || new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>No connection</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#e8f1f8;color:#0c2437;font:15px/1.5 system-ui,sans-serif}main{max-width:340px;padding:24px}h1{font-size:20px;margin:0 0 8px}a{color:#02679f;font-weight:600}</style><main><h1>This page is not saved on this computer</h1><p>It opens again when the connection is back. Nothing you recorded has been lost.</p><p><a href="/inventory">Inventory</a> &nbsp; <a href="/overview">Overview</a></p></main></html>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}
self.addEventListener("fetch", (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/_next/static/") || u.pathname === "/icon.svg") return e.respondWith(file(req));
  if (req.mode === "navigate" && !u.pathname.startsWith("/api/") && !PUBLIC.test(u.pathname)) e.respondWith(page(req));
});
// The page asks for this after it loads, so every main page opens later without a connection.
self.addEventListener("message", (e) => {
  if (e.data !== "keep-pages") return;
  e.waitUntil((async () => {
    const pages = await caches.open(PAGES);
    for (const p of CORE) {
      try {
        const r = await fetch(p, { credentials: "same-origin" });
        if (!isPage(r)) continue;
        const html = await r.clone().text();
        // A page without its files opens half finished, so the files come first.
        const got = await Promise.all([...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])].map((f) => file(new Request(f)).then((x) => x.ok, () => false)));
        if (got.every(Boolean)) await pages.put(key(new URL(p, location.origin).href), r);
      } catch { return; }
    }
  })());
});
