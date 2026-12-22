/* ==========================================================================
 * ARQUIVO: sw.js — service worker: o que faz o app funcionar SEM internet
 *
 * O QUE É UM SERVICE WORKER
 *   Um script que o navegador instala junto com o site e que fica "no meio do caminho" entre o app
 *   e a internet. Todo pedido de arquivo passa por ele: se o arquivo já está guardado (cache), ele
 *   entrega na hora, mesmo sem internet.
 *
 * COMO ESTE FUNCIONA
 *   - 3 caches separados (config.js → CACHE_VERSOES): app, modelos de voz e vídeos.
 *     Assim, mudar o app NÃO obriga a baixar de novo os ≈ 740 MB de vídeos.
 *   - install: guarda os arquivos do app e os modelos. Os vídeos são baixados depois pela página
 *     (src/pwa/cache.js) ou aqui mesmo, na primeira vez que forem tocados.
 *   - activate: apaga caches de versões antigas (e aproveita vídeos já baixados).
 *   - fetch: entrega cada arquivo; vídeos são entregues em pedaços ("Range", resposta 206),
 *     que é como o <video> pede o arquivo.
 *   - Em localhost (testando no computador) o app vem primeiro da rede, para ver as mudanças na hora.
 *   - videos-original/ (notebook/PC): cache próprio (VIDEOS_ORIGINAL), guardado sob demanda, com o mesmo
 *     Range 206. A página só pede esses vídeos no notebook/PC; celular, tablet e TV nunca os baixam.
 *
 * NA OFICINA: mudou qualquer arquivo do app? Aumente CACHE_VERSOES.APP no config.js e recarregue.
 * ========================================================================== */
// Lê o config.js (por isso ele é um script clássico, sem import/export).
importScripts('config.js');
const C = self.CONFIG;
const V = C.CACHE_VERSOES;
const NOSSOS = [V.APP, V.MODELOS, V.VIDEOS, V.VIDEOS_ORIGINAL];
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

// INSTALAÇÃO: guarda o app inteiro e os modelos (um por vez, só o que falta).
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(V.APP)).addAll(C.ARQUIVOS.APP.map(u => new Request(u, { cache: 'reload' })));
    const mod = await caches.open(V.MODELOS);
    for (const u of C.ARQUIVOS.MODELOS) {                 // um por vez; só baixa o que falta
      if (!(await mod.match(u))) await mod.add(new Request(u, { cache: 'reload' }));
    }
    await self.skipWaiting();
  })());
});

// ATIVAÇÃO: apaga caches de versões antigas, migrando antes os vídeos que já estavam baixados.
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const vids = await caches.open(V.VIDEOS);
    for (const k of await caches.keys()) {
      if (NOSSOS.includes(k)) continue;
      // migra vídeos de caches antigos (ex.: 'naves-v2' da versão anterior) para não baixar de novo.
      // Exceção: um cache de vídeos de versão anterior ('naves-videos-v1'…) NÃO é migrado — se a versão
      // de VIDEOS mudou é porque os vídeos foram trocados (ex.: v2 = 720p mais leves) e devem vir novos.
      const antigo = await caches.open(k);
      if (!k.startsWith('naves-videos-')) for (const req of await antigo.keys()) {
        if (/\/videos\/[^/]+\.mp4$/.test(new URL(req.url).pathname) && !(await vids.match(req))) {
          const r = await antigo.match(req);
          if (r && r.ok) await vids.put(req, r);
        }
      }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

// PEDIDOS: todo arquivo que o app pede passa por aqui.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(servir(req));
});

/* ---------- roteamento ---------- */
// Caminho do arquivo relativo à pasta do app (funciona tanto em localhost quanto no GitHub Pages).
function relativo(url) {
  return new URL(url).pathname.slice(new URL(self.registration.scope).pathname.length);
}
const ehApp = url => { const r = relativo(url); return r === '' || C.ARQUIVOS.APP.includes(r); };
// Vídeo do app? Devolve o cache onde ele fica (original ou 720p); null se não for vídeo.
function cacheDoVideo(url) {
  const r = relativo(url);
  if (r.startsWith(C.PASTA_VIDEOS_ORIGINAL)) return V.VIDEOS_ORIGINAL;
  if (r.startsWith(C.PASTA_VIDEOS)) return V.VIDEOS;
  return null;
}

// Decide de onde vem cada arquivo: cache, rede ou download inteiro do vídeo para o cache.
async function servir(req) {
  if (DEV && ehApp(req.url)) {
    try {
      const r = await fetch(req, { cache: 'no-store' });
      if (r.ok) (await caches.open(V.APP)).put(req, r.clone());
      return r;
    } catch (_) { /* offline em dev: cai no cache */ }
  }
  // a página pede "baixe este vídeo para o cache": o download fica todo aqui, um por arquivo,
  // para nunca regravar um vídeo que já está tocando
  if (req.headers.get('x-naves-baixar')) {
    try { await baixarVideo(req.url); return new Response(null, { status: 204 }); }
    catch (e) { return new Response(String(e), { status: 503 }); }
  }
  const res = await caches.match(req, { ignoreSearch: true });
  if (res) return req.headers.get('range') ? fatiar(req, res) : res;
  // vídeo pedido por partes (Range) e ainda fora do cache: baixa inteiro, guarda e serve a parte.
  // Assim TODAS as partes de um mesmo vídeo vêm do service worker. Misturar partes da rede com
  // partes geradas aqui faz o Chrome abortar o vídeo ("data source error") no 1º uso.
  if (req.headers.get('range') && cacheDoVideo(req.url)) {
    try { return fatiar(req, await baixarVideo(req.url)); }
    catch (_) { return new Response('offline', { status: 503 }); }
  }
  try {
    return await fetch(req);
  } catch (_) {
    if (req.mode === 'navigate') {
      const idx = await caches.match('index.html');
      if (idx) return idx;
    }
    return new Response('offline', { status: 503 });
  }
}

/* ---------- vídeo inteiro sob demanda (um download por arquivo, mesmo com vários pedidos) ---------- */
// Baixa um vídeo inteiro para o cache; se o mesmo vídeo já está baixando, reaproveita o mesmo download.
const baixando = new Map();
function baixarVideo(url) {
  const limpo = url.split('?')[0];
  if (!baixando.has(limpo)) {
    baixando.set(limpo, (async () => {
      const cache = await caches.open(cacheDoVideo(limpo) || V.VIDEOS);
      const ja = await cache.match(limpo);
      if (ja) return ja;                                   // já está no cache: nunca regrava
      const r = await fetch(limpo, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      await cache.put(limpo, r);
      return cache.match(limpo);
    })().finally(() => baixando.delete(limpo)));
  }
  return baixando.get(limpo);
}

/* ---------- Range ---------- */
// sem memorizar o blob entre pedidos: se o vídeo for regravado no cache (download em segundo
// plano), um blob antigo deixa de existir e o Chrome aborta o vídeo ("data source error").
// Entrega só o pedaço do vídeo que o <video> pediu (cabeçalho Range → resposta 206).
async function fatiar(req, res) {
  const blob = await res.blob();                 // referência ao arquivo no disco: barato
  const tam = blob.size;
  const m = /^bytes=(\d*)-(\d*)$/.exec((req.headers.get('range') || '').trim());
  let ini, fim;
  if (!m || (m[1] === '' && m[2] === '')) { ini = 0; fim = tam - 1; }
  else if (m[1] === '') { ini = Math.max(0, tam - Number(m[2])); fim = tam - 1; }        // bytes=-S
  else { ini = Number(m[1]); fim = m[2] === '' ? tam - 1 : Math.min(Number(m[2]), tam - 1); }
  if (ini >= tam || ini > fim) {
    return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${tam}` } });
  }
  return new Response(blob.slice(ini, fim + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': `bytes ${ini}-${fim}/${tam}`,
      'Content-Length': String(fim - ini + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

/* ---------- mensagens da página ---------- */
// Mensagens da página para o service worker.
self.addEventListener('message', e => {
  if (e.data === 'versoes' && e.source) e.source.postMessage({ tipo: 'versoes', ...V });
});
