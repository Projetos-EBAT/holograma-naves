/* src/main.js — boot e composição. ÚNICO lugar que liga voz → intenções → navegação. */
import { criarIntencoes, gramaticaVosk } from './comum/intencoes.js';
import { normalizar as normalizarCom } from './voz/normalizador.js';
import { criarVoz } from './voz/voz.js';
import { criarPlayer } from './video/player.js';
import { criarNavegador } from './estado/navegador.js';
import { criarParticulas } from './visual/particulas.js';
import { criarMargem } from './visual/margem.js';
import { criarTrilha } from './audio/trilha.js';
import { criarQuiosque } from './pwa/quiosque.js';
import { garantirCache, relatorioCache } from './pwa/cache.js';
import { instalarQA } from './qa.js';

const C = window.CONFIG;
const $ = id => document.getElementById(id);

/* ---------- palco do holograma (config.js → HOLOGRAMA) ---------- */
function montarPalco() {
  const H = C.HOLOGRAMA, palco = $('palco'), area = $('area');
  const giro = [0, 90, 180, 270].includes(H.GIRAR) ? H.GIRAR : 0;
  palco.style.setProperty('--girar', giro + 'deg');
  palco.classList.toggle('deitado', giro === 90 || giro === 270);
  palco.style.setProperty('--espelho-x', H.ESPELHAR === 'horizontal' ? -1 : 1);
  palco.style.setProperty('--espelho-y', H.ESPELHAR === 'vertical' ? -1 : 1);
  area.style.setProperty('--escala', H.ESCALA);
  area.style.setProperty('--borda', H.BORDA_SUAVE);
  area.style.setProperty('--filtro', H.FILTRO_VIDEO || 'none');
}
montarPalco();
const margem = criarMargem({ canvas: $('margem'), areaVideo: $('area'), config: C });

const INTENCOES = criarIntencoes(C.TOTAL_NAVES);
const normalizar = t => normalizarCom(t, INTENCOES);

const player = criarPlayer({
  camadas: [$('a'), $('b')],
  pasta: C.PASTA_VIDEOS,
  timeoutCarregarMs: C.VIDEO.TIMEOUT_CARREGAR_MS,
  margemDuracaoMs: C.VIDEO.MARGEM_DURACAO_MS,
  aoTrocar: clip => vinheta(clip),
});

/* ---------- vinheta: bordas escuras nos vídeos de fundo claro (config.js → HOLOGRAMA.VINHETA) ---------- */
function vinheta(clip) {
  const V = C.HOLOGRAMA.VINHETA, el = $('vinheta');
  if (!V || !el) return;
  el.style.setProperty('--v-raio', V.RAIO_LIVRE); el.style.setProperty('--v-forca', V.INTENSIDADE);
  if (V.NAVES) { el.style.setProperty('--v-esq', V.NAVES.ESQUERDA); el.style.setProperty('--v-borda', V.NAVES.BORDAS); }
  el.classList.toggle('ret', /^nave-/.test(clip || ''));          // naves: retangular; mapa: oval
  el.classList.toggle('on', !!(V.ATIVO && clip && !V.SEM_VINHETA.includes(clip)));
}

let particulasLigadas = true;
const particulas = criarParticulas({ canvas: $('particulas'), areaVideo: $('area'), config: C });
const nav = criarNavegador({
  player,
  // partículas na junção saída → entrada: origem = quadro atual, destino = 1º quadro já carregado
  transicao: (origem, destino) => {
    if (!particulasLigadas) return Promise.resolve();
    margem.pulso(C.PARTICULAS.DURACAO_MS);          // a margem acompanha a transição
    // no instante da troca o vídeo novo vai para a frente e já começa a tocar (sem esperar a transição acabar)
    return particulas.transicao({ origem, destino, aoMeio: () => {
      player.trazerParaFrente(destino); destino.play().catch(() => {});
    } });
  },
  opcoesPlano: { totalNaves: C.TOTAL_NAVES, particulas: true, particulasNoInicio: C.PARTICULAS.NO_INICIO },
  antecedenciaMs: C.PARTICULAS.DURACAO_MS / 2,
  fadeMs: C.VIDEO.FADE_MS,
  bordasMs: C.VIDEO.BORDAS_MS,       // a transição começa com o vídeo de saída ainda tocando
});

const voz = criarVoz({ config: C, gramatica: gramaticaVosk(INTENCOES), normalizar });
const quiosque = criarQuiosque({ overlay: $('start'), config: C });

/* ---------- voz → app ---------- */
function onTexto(texto, meta = { fonte: 'voz' }) {
  const frase = normalizar(texto);
  const destino = frase && INTENCOES.get(frase);
  if (!destino) return Promise.resolve('ignorado');
  const antes = nav.estado().atual;
  return nav.ir(destino).then(r => {
    console.log(`[app] ${meta.fonte}: "${texto}" → ${destino} | ${antes} → ${nav.estado().atual} (${r})`);
    return r;
  });
}

instalarQA({ onTexto, normalizar, intencoes: INTENCOES, nav, voz, config: C,
  relatorio: () => relatorioCache({ config: C }), setParticulas: on => { particulasLigadas = on; } });

/* ---------- boot ---------- */
async function boot() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      // 1ª visita: espera o service worker assumir a página antes de abrir qualquer vídeo.
      // Se um vídeo vier da rede e depois do SW, o Chrome aborta ("data source error").
      if (!navigator.serviceWorker.controller) {
        await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 4000); });
      }
      // baixa vídeos e trilha para o offline em segundo plano; o anel da tela de toque mostra o progresso
      const total = C.listaVideos().length;
      let feitosVideos = 0;
      garantirCache({ config: C, podeBaixar: () => !nav.estado().busy, aoProgresso: p => {
        if (p.rotulo === 'videos') feitosVideos = p.feitos;
        quiosque.mostrarProgresso(feitosVideos / total);
      } }).then(r => console.log('[cache] offline:', r.videos.feitos + '/' + r.videos.total, 'vídeos;',
        'trilha ausente:', r.opcionais.faltando.length));
    } catch (e) { console.warn('[boot] service worker indisponível', e); }
  }
  try { await player.mostrarPrimeiroQuadro('iniciar'); }
  catch (e) { console.error('[boot] não foi possível mostrar iniciar.mp4', e); }
}
boot();

quiosque.aguardarToque().then(async ac => {
  /* ---------- trilha sonora: área reservada (config.js → TRILHA; arquivo em audio/trilha.mp3) ---------- */
  const trilha = criarTrilha({ config: C, audioContext: ac });
  window.trilha = trilha;                              // console: trilha.definirVolume(0.2)
  const opcoesVoz = {
    onTexto: (frase, meta) => onTexto(frase, meta),
    onFala: falando => trilha.falando(falando),        // abaixa a música enquanto alguém fala
    audioContext: ac,
  };
  try { await voz.iniciar(opcoesVoz); }
  catch (e) { console.error('[voz] falhou ao iniciar (microfone negado ou indisponível?)', e); }
  trilha.iniciar();
  quiosque.iniciarWatchdog({ voz, nav });
});
