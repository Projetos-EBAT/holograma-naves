/* ==========================================================================
 * ARQUIVO: src/pwa/cache.js — baixa os vídeos para o modo offline
 *
 * PARA QUE SERVE
 *   Na instalação, o service worker (sw.js) guarda o app e os modelos de voz. Os 67 vídeos são
 *   grandes (≈ 740 MB) e por isso são baixados depois, em segundo plano, um por vez, pela página.
 *   Se a internet cair, da próxima vez ele continua de onde parou (só baixa o que falta).
 *   Também baixa a trilha sonora (opcional).
 *
 * USO
 *   garantirCache({ config, aoProgresso, podeBaixar?, original? }) → resultado { videos:{feitos,total,faltando[]}, ... }
 *     original = true (notebook/PC): guarda os vídeos de PASTA_VIDEOS_ORIGINAL no cache VIDEOS_ORIGINAL.
 *     No celular, no tablet e na TV é sempre false: a pasta original (≈ 700 MB) nunca é baixada para eles.
 *   relatorioCache({ config })                          → quanto já está guardado e o espaço usado
 * ========================================================================== */
// Evita rodar dois downloads ao mesmo tempo: se já está baixando, devolve o mesmo trabalho.
let rodando = null;

const pausa = ms => new Promise(r => setTimeout(r, ms));

// Para cada arquivo da lista: se ainda não está guardado, baixa e guarda. Conta os que deram certo.
async function garantirLista(nomeCache, urls, aoProgresso, rotulo, podeBaixar) {
  const cache = await caches.open(nomeCache);
  const faltando = [];
  let feitos = 0;
  for (const url of urls) {
    try {
      if (!(await cache.match(url))) {
        // Enquanto um vídeo está tocando, espera: a navegação tem prioridade na internet.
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

// Baixa primeiro os vídeos (obrigatórios) e depois a trilha (opcional).
export function garantirCache({ config, aoProgresso, podeBaixar, original = false }) {
  if (rodando) return rodando;
  const C = config;
  const pasta = original ? C.PASTA_VIDEOS_ORIGINAL : C.PASTA_VIDEOS;
  const nomeCache = original ? C.CACHE_VERSOES.VIDEOS_ORIGINAL : C.CACHE_VERSOES.VIDEOS;
  const videos = C.listaVideos().map(n => `${pasta}${n}.mp4`);
  rodando = (async () => {
    const rv = await garantirLista(nomeCache, videos, aoProgresso, 'videos', podeBaixar);
    const opcionais = C.TRILHA && C.TRILHA.ATIVO ? [C.TRILHA.ARQUIVO] : [];
    const rw = await garantirLista(C.CACHE_VERSOES.MODELOS, opcionais, aoProgresso, 'opcionais', podeBaixar);
    if (rv.faltando.length) console.warn('[cache] vídeos que faltam:', rv.faltando);
    if (rw.faltando.length) console.log('[cache] trilha sonora ausente:', rw.faltando);
    return { videos: rv, opcionais: rw };
  })().finally(() => { rodando = null; });
  return rodando;
}

// Relatório para o console: quantos arquivos há em cada cache e quanto espaço o app usa.
export async function relatorioCache({ config }) {
  const out = {};
  for (const nome of await caches.keys()) out[nome] = (await (await caches.open(nome)).keys()).length;
  const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : {};
  const persist = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  const mb = b => (b ? Math.round(b / 1048576) + ' MB' : '?');
  return { caches: out, esperado: { videos: config.listaVideos().length },
    armazenamento: { usado: mb(est.usage), cota: mb(est.quota), persistente: persist } };
}
