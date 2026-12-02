/* ==========================================================================
 * ARQUIVO: src/main.js — o "maestro" do aplicativo
 *
 * PARA QUE SERVE
 *   É o primeiro arquivo JavaScript (módulo) que roda. Ele cria cada peça do app e liga uma na outra:
 *     microfone → voz (Vosk) → normalizador (texto → comando) → navegador (qual vídeo tocar)
 *     → player (troca os vídeos) + partículas + vinheta + trilha sonora.
 *   É o ÚNICO lugar onde as peças se conhecem; cada peça, sozinha, não sabe das outras.
 *
 * ORDEM DO QUE ACONTECE
 *   1. montarPalco(): aplica espelho, giro, tamanho e filtro do holograma (config.js → HOLOGRAMA).
 *   2. Cria as intenções (lista de comandos), o player de vídeo, as partículas e o navegador.
 *   3. boot(): registra o service worker (modo offline) e mostra o 1º quadro de iniciar.mp4.
 *   4. Depois do toque/liberação de áudio: mostra a tela de carregamento (planeta), liga o
 *      reconhecimento de voz e só tira a tela quando a voz está pronta. A trilha sonora começa
 *      no primeiro comando ("nave zero"), para o microfone ouvir esse comando sem música por cima.
 *   5. "nave sair": desliga voz, música e vídeos e fecha o app (encerrar()).
 *
 * NA OFICINA
 *   - Para entender um comando de ponta a ponta, siga a função onTexto() deste arquivo.
 *   - No computador, abra o console (F12) e digite goto('nave cinco decola') para testar sem falar.
 * ========================================================================== */
// Cada import traz uma peça de outro arquivo. O nome do arquivo diz o que a peça faz.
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

// C = a configuração (config.js). $('id') = atalho para pegar um elemento da página pelo id.
const C = window.CONFIG;
const $ = id => document.getElementById(id);

/* ---------- palco do holograma (config.js → HOLOGRAMA) ---------- */
// Lê config.js → HOLOGRAMA e passa os valores para o CSS (variáveis --girar, --espelho-x, etc.).
// O CSS do index.html usa essas variáveis para girar/espelhar a imagem e definir o tamanho do vídeo.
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
// Partículas decorativas que giram na margem escura em volta do vídeo (src/visual/margem.js).
const margem = criarMargem({ canvas: $('margem'), areaVideo: $('area'), config: C });

// INTENCOES = lista de comandos aceitos, ex.: "nave cinco decola" → 'nave-05'. normalizar() limpa o que o Vosk ouviu.
const INTENCOES = criarIntencoes(C.TOTAL_NAVES);
const normalizar = t => normalizarCom(t, INTENCOES);

// Player com DUAS camadas de vídeo (<video id="a"> e <video id="b">): enquanto uma toca,
// a outra já carrega o próximo vídeo, e a troca acontece sem tela preta.
// aoTrocar: toda vez que o vídeo da frente muda, ajusta a vinheta (bordas escuras) para aquele vídeo.
const player = criarPlayer({
  camadas: [$('a'), $('b')],
  pasta: C.PASTA_VIDEOS,
  timeoutCarregarMs: C.VIDEO.TIMEOUT_CARREGAR_MS,
  margemDuracaoMs: C.VIDEO.MARGEM_DURACAO_MS,
  aoTrocar: clip => vinheta(clip),
  // voos de volta (nave-XX-v, iniciar-v) tocam mais rápido: são só o caminho até o próximo lugar
  velocidade: clip => (/-v$/.test(clip) ? C.VIDEO.VELOCIDADE_RETORNO || 1 : 1),
  // começo parado do vídeo que é pulado (iniciar.mp4: o planeta só começa a se mexer aos 2 s)
  inicio: clip => (C.VIDEO.PULAR_INICIO && C.VIDEO.PULAR_INICIO[clip]) || 0,
});

/* ---------- vinheta: bordas escuras nos vídeos de fundo claro (config.js → HOLOGRAMA.VINHETA) ---------- */
// Liga/desliga as bordas escuras por cima do vídeo e escolhe o formato:
// oval no mapa, retangular nas naves (classe 'ret'). O planeta (iniciar) não tem vinheta.
function vinheta(clip) {
  const V = C.HOLOGRAMA.VINHETA, el = $('vinheta');
  if (!V || !el) return;
  el.style.setProperty('--v-raio', V.RAIO_LIVRE); el.style.setProperty('--v-forca', V.INTENSIDADE);
  if (V.NAVES) { el.style.setProperty('--v-esq', V.NAVES.ESQUERDA); el.style.setProperty('--v-borda', V.NAVES.BORDAS); }
  el.classList.toggle('ret', /^nave-/.test(clip || ''));          // naves: retangular; mapa: oval
  el.classList.toggle('on', !!(V.ATIVO && clip && !V.SEM_VINHETA.includes(clip)));
}

// Partículas da transição (src/visual/particulas.js). particulas(false) no console desliga para comparar.
let particulasLigadas = true;
const particulas = criarParticulas({ canvas: $('particulas'), areaVideo: $('area'), config: C });
// Navegador: recebe um destino ('mapa', 'nave-05'...) e decide a sequência de vídeos e efeitos.
// A regra de qual vídeo vem depois de qual fica em src/estado/maquina.js.
const nav = criarNavegador({
  player,
  // partículas na junção saída → entrada: origem = quadro atual, destino = 1º quadro já carregado
  transicao: (origem, destino) => {
    if (!particulasLigadas) return Promise.resolve();
    margem.pulso(C.PARTICULAS.DURACAO_MS);          // a margem acompanha a transição
    // no instante da troca o vídeo novo vai para a frente e já começa a tocar (sem esperar a transição acabar)
    return particulas.transicao({ origem, destino, aoMeio: () => {
      player.trazerParaFrente(destino); if (!encerrado) destino.play().catch(() => {});
    } });
  },
  opcoesPlano: { totalNaves: C.TOTAL_NAVES, particulas: true, particulasNoInicio: C.PARTICULAS.NO_INICIO },
  antecedenciaMs: C.PARTICULAS.DURACAO_MS / 2,
  fadeMs: C.VIDEO.FADE_MS,
  bordasMs: C.VIDEO.BORDAS_MS,       // a transição começa com o vídeo de saída ainda tocando
});

// Voz: abre o microfone e o Vosk com a gramática fechada (só as frases dos comandos).
const voz = criarVoz({ config: C, gramatica: gramaticaVosk(INTENCOES), normalizar });
const quiosque = criarQuiosque({ overlay: $('start'), config: C });

/* ---------- voz → app ---------- */
// PONTO CENTRAL: chega um texto (da voz ou do console) → vira comando → navegador executa.
// Se o texto não for um comando conhecido, nada acontece ('ignorado').
function onTexto(texto, meta = { fonte: 'voz' }) {
  const frase = normalizar(texto);
  const destino = frase && INTENCOES.get(frase);
  if (!destino) return Promise.resolve('ignorado');
  if (destino === 'sair') { console.log(`[app] ${meta.fonte}: "${texto}" → sair`); return encerrar().then(() => 'sair'); }
  ligarTrilha();                       // primeiro comando: a música começa junto com a viagem
  const antes = nav.estado().atual;
  return nav.ir(destino).then(r => {
    console.log(`[app] ${meta.fonte}: "${texto}" → ${destino} | ${antes} → ${nav.estado().atual} (${r})`);
    return r;
  });
}

// Liga a trilha sonora uma única vez (window.trilha é criada depois do toque/liberação do som).
let trilhaLigada = false;
function ligarTrilha() {
  if (trilhaLigada || !window.trilha) return;
  trilhaLigada = true;
  window.trilha.iniciar();
}

/* ---------- "nave sair": fecha o aplicativo ---------- */
// Desliga tudo o que está rodando (microfone, música, vídeos, partículas da margem) e pede ao
// quiosque para soltar a tela e fechar a janela. Se o navegador não deixar fechar, a tela fica preta;
// um toque nela abre o app de novo, do começo.
let encerrado = false;
async function encerrar() {
  if (encerrado) return;
  encerrado = true;
  try { nav.parar(); } catch (_) {}
  try { voz.parar(); } catch (_) {}
  try { window.trilha && window.trilha.parar(); } catch (_) {}
  try { margem.parar(); } catch (_) {}
  try { player.parar(); } catch (_) {}
  await quiosque.encerrar($('fim'));
}

// Ajudantes para testar no console do navegador (F12): goto(), saude(), rotaCompleta()... (src/qa.js).
instalarQA({ onTexto, normalizar, intencoes: INTENCOES, nav, voz, config: C,
  relatorio: () => relatorioCache({ config: C }), setParticulas: on => { particulasLigadas = on; } });

/* ---------- boot ---------- */
// Inicialização: registra o service worker (sw.js), que guarda os arquivos para o modo offline,
// e começa a baixar os vídeos em segundo plano. O anel azul da tela inicial mostra esse progresso.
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

// Navegadores só liberam som e microfone depois de um toque (ou de uma permissão já dada).
// Quando liberar: cria a trilha, liga a voz e o vigia (watchdog) que reinicia o que travar.
quiosque.aguardarToque().then(async ac => {
  /* ---------- trilha sonora: área reservada (config.js → TRILHA; arquivo em audio/trilha.mp3) ---------- */
  const trilha = criarTrilha({ config: C, audioContext: ac });
  window.trilha = trilha;                              // console: trilha.definirVolume(0.2)
  const opcoesVoz = {
    onTexto: (frase, meta) => onTexto(frase, meta),
    onFala: falando => trilha.falando(falando),        // abaixa a música enquanto alguém fala
    audioContext: ac,
  };
  // a tela de carregamento (planeta) fica até a voz estar pronta; assim o primeiro comando não se perde
  try { await voz.iniciar({ ...opcoesVoz, aoProgresso: f => quiosque.mostrarCarregamento(f) }); }
  catch (e) { console.error('[voz] falhou ao iniciar (microfone negado ou indisponível?)', e); }
  quiosque.liberarTela();
  // a música só começa no primeiro comando ("nave zero"): na tela inicial o microfone ouve a pessoa sem
  // a trilha por cima, e o primeiro comando é entendido de primeira (config.js → TRILHA.APOS_PRIMEIRO_COMANDO)
  if (!C.TRILHA.APOS_PRIMEIRO_COMANDO) ligarTrilha();
  quiosque.iniciarWatchdog({ voz, nav });
});
