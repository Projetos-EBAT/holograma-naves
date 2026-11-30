const CACHE = 'naves-v1';

const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'lib/vosk.js', 'model/vosk-model-small-pt-0.3.tar.gz',
  'icons/icon-192.png', 'icons/icon-512.png'
];
const VIDEOS = ['inicio', 'mapa', 'transicao',
  ...Array.from({ length: 33 }, (_, i) => 'nave-' + String(i + 1).padStart(2, '0'))
].map(n => `videos/${n}.mp4`);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    for (const url of VIDEOS) {          // um por vez, para não estourar memória/rede
      if (!(await cache.match(url))) await cache.add(url);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(serve(e.request));
});

async function serve(req) {
  const cache = await caches.open(CACHE);
  const res = await cache.match(req, { ignoreSearch: true });
  if (!res) return fetch(req).catch(() => new Response('offline', { status: 503 }));

  const range = req.headers.get('range');
  if (!range) return res;

  // <video> precisa de respostas 206 (Range)
  const blob = await res.blob();
  const m = /bytes=(\d+)-(\d*)/.exec(range);
  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes'
    }
  });
}
