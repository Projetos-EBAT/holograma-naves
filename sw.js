const CACHE = 'naves-v2';
const TOTAL_NAVES = 32;                 // deve ser igual ao do index.html

const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'lib/vosk.js', 'model/vosk-model-small-pt-0.3.tar.gz',
  'icons/icon-192.png', 'icons/icon-512.png'
];

const pad = n => String(n).padStart(2, '0');
const VIDEOS = ['iniciar', 'iniciar-v', 'mapa'];
for (let n = 1; n <= TOTAL_NAVES; n++) VIDEOS.push(`nave-${pad(n)}`, `nave-${pad(n)}-v`);
const VIDEO_URLS = VIDEOS.map(n => `videos/${n}.mp4`);   // 3 + TOTAL_NAVES*2 vídeos

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    const faltando = [];
    for (const url of VIDEO_URLS) {      // um por vez, para não estourar memória/rede
      try {
        if (!(await cache.match(url))) await cache.add(url);
      } catch (_) { faltando.push(url); }
    }
    // um vídeo ausente não impede a instalação, mas fica registrado no console
    if (faltando.length) console.error('[sw] vídeos não encontrados:', faltando);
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