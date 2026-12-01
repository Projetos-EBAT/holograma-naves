/* src/pwa/cache.js — baixa para o cache, pela página, o que o SW não baixa na instalação:
 * os 67 vídeos (obrigatórios) e a trilha sonora (opcional). Um arquivo por vez, só o que falta.
 * Roda em segundo plano; pode ser chamado de novo (retoma de onde parou).
 *
 * garantirCache({ config, aoProgresso, podeBaixar? }) → Promise<{ videos:{feitos,total,faltando[]}, opcionais:{...} }>
 * relatorioCache({ config })            → Promise<{ caches, armazenamento }>
 */
let rodando = null;

const pausa = ms => new Promise(r => setTimeout(r, ms));

async function garantirLista(nomeCache, urls, aoProgresso, rotulo, podeBaixar) {
  const cache = await caches.open(nomeCache);
  const faltando = [];
  let feitos = 0;
  for (const url of urls) {
    try {
      if (!(await cache.match(url))) {
        while (podeBaixar && !podeBaixar()) await pausa(1000);   // vídeo tocando tem prioridade na rede
        if (rotulo === 'videos' && navigator.serviceWorker && navigator.serviceWorker.controller) {
          // o service worker baixa e grava (evita gravar duas vezes um vídeo que está tocando)
          const r = await fetch(url, { headers: { 'X-Naves-Baixar': '1' } });
          if (r.status !== 204) throw new Error(`HTTP ${r.status}`);
        } else {
          const r = await fetch(url, { cache: 'reload' });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          await cache.put(url, r);
        }
      }
      feitos++;
    } catch (e) {
      faltando.push(url);
    }
    aoProgresso && aoProgresso({ rotulo, feitos, total: urls.length, faltando: faltando.length });
  }
  return { feitos, total: urls.length, faltando };
}

export function garantirCache({ config, aoProgresso, podeBaixar }) {
  if (rodando) return rodando;
  const C = config;
  const videos = C.listaVideos().map(n => `${C.PASTA_VIDEOS}${n}.mp4`);
  rodando = (async () => {
    const rv = await garantirLista(C.CACHE_VERSOES.VIDEOS, videos, aoProgresso, 'videos', podeBaixar);
    const opcionais = C.TRILHA && C.TRILHA.ATIVO ? [C.TRILHA.ARQUIVO] : [];
    const rw = await garantirLista(C.CACHE_VERSOES.MODELOS, opcionais, aoProgresso, 'opcionais', podeBaixar);
    if (rv.faltando.length) console.warn('[cache] vídeos que faltam:', rv.faltando);
    if (rw.faltando.length) console.log('[cache] trilha sonora ausente:', rw.faltando);
    return { videos: rv, opcionais: rw };
  })().finally(() => { rodando = null; });
  return rodando;
}

export async function relatorioCache({ config }) {
  const out = {};
  for (const nome of await caches.keys()) out[nome] = (await (await caches.open(nome)).keys()).length;
  const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : {};
  const persist = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  const mb = b => (b ? Math.round(b / 1048576) + ' MB' : '?');
  return { caches: out, esperado: { videos: config.listaVideos().length },
    armazenamento: { usado: mb(est.usage), cota: mb(est.quota), persistente: persist } };
}
