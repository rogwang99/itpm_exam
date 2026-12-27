// ITPM 期末練習 Service Worker
// 程式版號：只有改了 index.html（程式）時才需要改這一行。
// 只更新題庫 bank.js 時不用改，App 連網時會自動抓最新題庫。
const VERSION = "v12-18i";
const CACHE = "itpm-" + VERSION;
const CORE = ["./", "index.html", "bank.js", "manifest.json",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith("itpm-") && k !== CACHE).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 題庫 bank.js：有網路先抓最新版（4 秒內），抓不到就用存好的（離線可用）
  if (url.origin === location.origin && url.pathname.endsWith("/bank.js")) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(req, {cache: "no-cache"}),
          new Promise((_, rej) => setTimeout(() => rej("timeout"), 4000))
        ]);
        if (res.ok) { cache.put("bank.js", res.clone()); return res; }
        throw "bad";
      } catch (err) {
        return (await cache.match("bank.js")) || fetch(req);
      }
    })());
    return;
  }
  // 其他自己網站的檔案（程式、圖示）：先用快取，沒有才上網抓
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, {ignoreSearch: true}).then(r => r || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match("index.html"))));
    return;
  }
  // 外部字型：抓到就存起來，離線時用存好的；沒有就用系統字型
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(CACHE + "-fonts").then(c => c.match(req).then(r => r || fetch(req).then(res => {
      c.put(req, res.clone()); return res;
    }).catch(() => new Response("", {status: 504})))));
  }
});
