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
 *   0. Tela de escolha do modo (src/pwa/selecao.js): Holograma ou Navegação Normal, iguais em qualquer
 *      aparelho (celular, tablet, notebook, TV). NADA carrega antes do clique (microfone, Vosk, cache, tela cheia); o clique é o gesto que
 *      libera o som. Logo depois aparece a tela de carregamento (planeta) até a voz ficar pronta.
 *      O modo decide a pasta dos vídeos, o visual de holograma e se as naves valem (src/comum/modos.js).
 *   1. montarPalco(): aplica espelho, giro, tamanho e filtro do holograma (config.js → HOLOGRAMA).
 *   2. Cria as intenções (lista de comandos), o player de vídeo, as partículas e o navegador.
 *   (antes do passo 1) registrarSW() registra o service worker (modo offline) e temOriginais() confere se a
 *      pasta videos-original/ existe no servidor (senão, o computador também usa videos/).
 *   3. boot(): começa a guardar os vídeos do modo para o offline e mostra o 1º quadro de iniciar.mp4.
 *   4. Com o som liberado (clique do modo, ou toque/liberação automática numa recarga): a tela de
 *      carregamento (planeta) fica, a voz liga e a tela só sai quando a voz está pronta. A trilha sonora começa
 *      no primeiro comando ("nave mapa"), para o microfone ouvir esse comando sem música por cima.
 *   4b. "nave ajuda": tela branca com os comandos do modo (src/visual/ajuda.js). Com ela aberta, qualquer
 *      outro comando a fecha com a explosão de partículas e depois é executado. O texto fixo
 *      Dúvidas? fale "nave ajuda" fica num canto da tela (#dica) durante todo o uso.
 *   4c. "nave menu": esquece o modo e recarrega a página, que volta para a tela dos 2 modos (voltarAoMenu()).
 *   5. "nave sair": desliga voz, música e vídeos, esquece o modo e fecha o app (encerrar()). Se o navegador
 *      não deixar fechar: no computador e na TV volta para a tela dos 2 modos; no celular fica a tela preta.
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
import { criarAjuda } from './visual/ajuda.js';
import { textoAjuda } from './comum/ajuda.js';
import { criarQuiosque, detectarCelular, detectarTV } from './pwa/quiosque.js';
import { resolverModo, configDoModo } from './comum/modos.js';
import { escolherModo, esquecerModo } from './pwa/selecao.js';
import { garantirCache, relatorioCache } from './pwa/cache.js';
import { instalarQA } from './qa.js';

// $('id') = atalho para pegar um elemento da página pelo id.
const $ = id => document.getElementById(id);
const C0 = window.CONFIG;                  // config.js como está no arquivo

/* ---------- 0. modo de uso (tela com 2 botões) ---------- */
// Espera o clique num dos botões (ou, numa recarga da mesma sessão, usa o modo já escolhido).
const escolha = await escolherModo({ tela: $('modos'), config: C0 });
// celular, tablet e TV usam os vídeos 720p (dois vídeos ao mesmo tempo nas transições, sem travar); o resto é igual
const celular = detectarCelular() || detectarTV();
const MODO = resolverModo(escolha.chave, C0, { celular });
document.body.classList.add('modo-' + MODO.chave);
console.log('[modo]', MODO.chave, celular ? '(celular/tablet/TV)' : '(computador)', MODO);

// Quiosque (microfone, tela cheia, Wake Lock, tela de carregamento). Com o clique do modo, a tela do
// planeta já aparece agora e fica até a voz estar pronta (mesmo enquanto o service worker instala).
const quiosque = criarQuiosque({ overlay: $('start'), config: configDoModo(C0, MODO), acGesto: escolha.ac });
const somLiberado = quiosque.aguardarToque();

/* ---------- service worker (modo offline) ---------- */
// Registra o sw.js. Na 1ª visita, espera ele assumir a página antes de abrir qualquer vídeo:
// se um vídeo vier da rede e depois do SW, o Chrome aborta ("data source error").
async function registrarSW() {
  if (!('serviceWorker' in navigator)) return false;
  try {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 4000); });
    }
    return true;
  } catch (e) { console.warn('[boot] service worker indisponível', e); return false; }
}
const comSW = await registrarSW();

// Vídeos originais: só se o modo pede E a pasta existe no servidor (no GitHub Pages ela pode não existir;
// aí o app usa os vídeos 720p). Testa com o menor vídeo (mapa.mp4).
async function temOriginais() {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${C0.PASTA_VIDEOS_ORIGINAL}mapa.mp4`, { headers: { Range: 'bytes=0-1' }, signal: ctl.signal });
    clearTimeout(t);
    return r.ok;
  } catch (_) { return false; }
}
const usarOriginais = MODO.original && await temOriginais();
if (MODO.original && !usarOriginais) console.warn('[modo] pasta', C0.PASTA_VIDEOS_ORIGINAL, 'indisponível; usando', C0.PASTA_VIDEOS);
// C = a configuração já ajustada ao modo (pasta dos vídeos, espelho, escala, margem, vinheta).
const C = configDoModo(C0, MODO, usarOriginais ? C0.PASTA_VIDEOS_ORIGINAL : C0.PASTA_VIDEOS);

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
// Num modo com permitirNaves = false (config.js → MODOS) as naves nem entram na lista nem na gramática do Vosk.
const INTENCOES = criarIntencoes(C.TOTAL_NAVES, { permitirNaves: MODO.permitirNaves });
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
  opcoesPlano: { totalNaves: C.TOTAL_NAVES, particulas: true, particulasNoInicio: C.PARTICULAS.NO_INICIO,
                 permitirNaves: MODO.permitirNaves },   // segunda trava de um modo sem naves
  antecedenciaMs: C.PARTICULAS.DURACAO_MS / 2,
  fadeMs: C.VIDEO.FADE_MS,
  bordasMs: C.VIDEO.BORDAS_MS,       // a transição começa com o vídeo de saída ainda tocando
});

// Tela de ajuda ("nave ajuda"): tela branca com os comandos do modo; fecha explodindo em partículas.
const ajuda = criarAjuda({ canvas: $('ajuda'), config: C,
  conteudo: textoAjuda({ modo: MODO.chave, permitirNaves: MODO.permitirNaves, totalNaves: C.TOTAL_NAVES }) });
window.ajuda = ajuda;                      // console: ajuda.mostrar() / ajuda.fechar()

// Voz: abre o microfone e o Vosk com a gramática fechada (só as frases dos comandos).
const voz = criarVoz({ config: C, gramatica: gramaticaVosk(INTENCOES), normalizar });

/* ---------- voz → app ---------- */
// PONTO CENTRAL: chega um texto (da voz ou do console) → vira comando → navegador executa.
// Se o texto não for um comando conhecido, nada acontece ('ignorado').
// "nave ajuda" abre a tela de ajuda. Com ela aberta, qualquer outro comando primeiro a fecha
// (explosão de partículas) e depois é executado normalmente.
async function onTexto(texto, meta = { fonte: 'voz' }) {
  const frase = normalizar(texto);
  const destino = frase && INTENCOES.get(frase);
  if (!destino) return 'ignorado';
  if (destino === 'ajuda') {
    console.log(`[app] ${meta.fonte}: "${texto}" → ajuda`);
    await ajuda.mostrar();
    return 'ajuda';
  }
  if (ajuda.estado() !== 'fechada') {
    console.log(`[app] ${meta.fonte}: "${texto}" → fecha a ajuda e segue para ${destino}`);
    await ajuda.fechar();
  }
  if (destino === 'menu') { console.log(`[app] ${meta.fonte}: "${texto}" → menu`); voltarAoMenu(); return 'menu'; }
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
  esquecerModo();                      // ao abrir de novo, a tela dos 2 botões volta a aparecer
  try { nav.parar(); } catch (_) {}
  try { voz.parar(); } catch (_) {}
  try { window.trilha && window.trilha.parar(); } catch (_) {}
  try { margem.parar(); } catch (_) {}
  try { player.parar(); } catch (_) {}
  $('dica').classList.remove('on');
  await quiosque.encerrar($('fim'));
}

/* ---------- "nave menu": volta para a tela dos 2 modos ---------- */
// Para voz, música e vídeos, esquece o modo escolhido e recarrega a página: ela abre de novo na tela
// de escolha do modo (src/pwa/selecao.js). Vale nos 2 modos, em qualquer aparelho.
function voltarAoMenu() {
  if (encerrado) return;
  encerrado = true;
  esquecerModo();
  try { nav.parar(); } catch (_) {}
  try { voz.parar(); } catch (_) {}
  try { window.trilha && window.trilha.parar(); } catch (_) {}
  try { margem.parar(); } catch (_) {}
  try { player.parar(); } catch (_) {}
  $('dica').classList.remove('on');
  setTimeout(() => location.reload(), 150);
}

// Ajudantes para testar no console do navegador (F12): goto(), saude(), rotaCompleta()... (src/qa.js).
window.modo = () => MODO;              // console: modo() mostra o modo em uso
instalarQA({ onTexto, normalizar, intencoes: INTENCOES, nav, voz, config: C,
  relatorio: () => relatorioCache({ config: C }), setParticulas: on => { particulasLigadas = on; } });

/* ---------- boot ---------- */
// Inicialização (o service worker já foi registrado lá em cima): começa a baixar os vídeos do modo
// em segundo plano para o offline. O anel azul da tela de toque mostra esse progresso.
// Vídeos originais só são guardados no computador (config.js → BAIXAR_ORIGINAL_OFFLINE); no celular, no tablet e na TV, nunca.
async function boot() {
  const baixarVideos = !usarOriginais || (C0.BAIXAR_ORIGINAL_OFFLINE && !celular);
  if (comSW && baixarVideos) {
    const total = C.listaVideos().length;
    let feitosVideos = 0;
    garantirCache({ config: C, original: usarOriginais, podeBaixar: () => !nav.estado().busy, aoProgresso: p => {
      if (p.rotulo === 'videos') feitosVideos = p.feitos;
      quiosque.mostrarProgresso(feitosVideos / total);
    } }).then(r => console.log('[cache] offline:', r.videos.feitos + '/' + r.videos.total, 'vídeos de', C.PASTA_VIDEOS + ';',
      'trilha ausente:', r.opcionais.faltando.length));
  }
  try { await player.mostrarPrimeiroQuadro('iniciar'); }
  catch (e) { console.error('[boot] não foi possível mostrar iniciar.mp4', e); }
}
boot();

// Navegadores só liberam som e microfone depois de um toque (ou de uma permissão já dada).
// Quando liberar: cria a trilha, liga a voz e o vigia (watchdog) que reinicia o que travar.
somLiberado.then(async ac => {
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
  // texto fixo no canto (Dúvidas? fale "nave ajuda"): aparece junto com o app pronto para ouvir
  if (C.AJUDA.DICA && !encerrado) $('dica').classList.add('on');
  // a música só começa no primeiro comando ("nave mapa"): na tela inicial o microfone ouve a pessoa sem
  // a trilha por cima, e o primeiro comando é entendido de primeira (config.js → TRILHA.APOS_PRIMEIRO_COMANDO)
  if (!C.TRILHA.APOS_PRIMEIRO_COMANDO) ligarTrilha();
  quiosque.iniciarWatchdog({ voz, nav });
});
