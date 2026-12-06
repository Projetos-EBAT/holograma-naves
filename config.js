/* ==========================================================================
 * ARQUIVO: config.js — o "painel de controle" do holograma
 *
 * PARA QUE SERVE
 *   Reúne TODOS os números e nomes que alguém pode querer mudar sem mexer na lógica:
 *   quantas naves existem, onde estão os vídeos, tempos das animações, sensibilidade da voz,
 *   espelhamento do holograma, volume da trilha etc. Se você só quer ajustar o comportamento,
 *   comece SEMPRE por aqui.
 *
 * POR QUE É UM SCRIPT "CLÁSSICO" (sem import/export)
 *   O mesmo arquivo é lido em três lugares diferentes, e cada um carrega scripts de um jeito:
 *     - página:  <script src="config.js"></script>  → fica em window.CONFIG
 *     - service worker (sw.js): importScripts('config.js') → fica em self.CONFIG
 *     - Node (testes automáticos): require('./config.js')  → module.exports
 *
 * NA OFICINA
 *   - Nova nave: aumente TOTAL_NAVES e coloque nave-NN.mp4 e nave-NN-v.mp4 em videos/.
 *   - Sempre que mudar qualquer arquivo do app, aumente CACHE_VERSOES.APP (ex.: v20 → v21),
 *     senão o celular que já tem o app instalado continua usando a versão antiga guardada.
 *   - Os valores com "_MS" são milissegundos (1000 ms = 1 segundo).
 * ========================================================================== */
// Função que roda na hora (IIFE): cria o CONFIG sem poluir o resto do código.
// `raiz` é a janela (página) ou o service worker, conforme quem carregou o arquivo.
(function (raiz) {
  'use strict';

  const CONFIG = {
    /* ---- Conteúdo ---- */
    // Quantas naves o app conhece. O comando "nave N" só funciona de 1 até este número.
    TOTAL_NAVES: 32,                       // 33 quando chegarem nave-33.mp4 e nave-33-v.mp4
    PASTA_VIDEOS: 'videos/',               // vídeos reduzidos (720p): celular e tablet
    PASTA_VIDEOS_ORIGINAL: 'videos-original/', // resolução original: notebook/PC (modo Holograma Notebook e Normal no PC).
                                           // Se a pasta não existir no servidor (ex.: GitHub Pages), o app usa PASTA_VIDEOS.
    BAIXAR_ORIGINAL_OFFLINE: true,         // no notebook/PC, guarda os vídeos originais para o offline em segundo plano
                                           // (nunca no celular: são ≈ 700 MB)

    /* ---- Modos de uso (tela inicial com 3 botões) ---- */
    // Cada modo diz de onde vêm os vídeos, se a imagem é preparada para o holograma e se as naves valem.
    //   pastaVideos: 'celular' (PASTA_VIDEOS) | 'original' (PASTA_VIDEOS_ORIGINAL) | 'auto' (PC = original, celular = 720p)
    //   espelhar / girar / escala / bordaSuave: null = usa o valor de HOLOGRAMA; outro valor substitui
    //   usarMargem / usarVinheta: partículas da margem e bordas escuras (efeitos do holograma)
    //   permitirNaves: false = só os comandos gerais (nave mapa, nave planeta, nave menu, nave ajuda, nave sair)
    //   travarOrientacao: trava a tela deitada (QUIOSQUE.ORIENTACAO)
    MODOS: {
      'holograma-notebook': { pastaVideos: 'original', espelhar: null, girar: null, escala: null, bordaSuave: null,
                              usarMargem: true, usarVinheta: true, permitirNaves: true, travarOrientacao: true },
      'holograma-celular':  { pastaVideos: 'celular', espelhar: null, girar: null, escala: null, bordaSuave: null,
                              usarMargem: true, usarVinheta: true, permitirNaves: false, travarOrientacao: true },
      'normal':             { pastaVideos: 'auto', espelhar: 'nenhum', girar: 0, escala: 1, bordaSuave: 0,
                              usarMargem: false, usarVinheta: false, permitirNaves: true, travarOrientacao: false },
    },
    // Vídeos que não são de nave: abertura (planeta → mapa), volta (mapa → planeta) e o próprio mapa.
    VIDEOS_FIXOS: ['iniciar', 'iniciar-v', 'mapa'],

    /* ---- Vídeo / navegação ---- */
    // Tempos das trocas de vídeo.
    VIDEO: {
      BORDAS_MS: 1000,                     // mapa → nave: tempo do esmaecimento das bordas do mapa até a nave aparecer inteira (era 1800)
      FADE_MS: 700,                        // fade out + fade in (ex.: entre iniciar-v e iniciar, ou ao entrar no mapa) (era 1500)
      VELOCIDADE_RETORNO: 1.6,             // voos de volta (nave-XX-v e iniciar-v) tocam mais rápido: 1 = normal, 1.6 = 60% mais rápido
      PULAR_INICIO: { iniciar: 2 },        // segundos pulados no começo do vídeo: os 2 primeiros de iniciar.mp4 são o planeta
                                           // parado, e depois do 1º comando parecia que nada acontecia (a tela de espera já mostra este ponto)
      TIMEOUT_CARREGAR_MS: 8000,           // espera máxima por canplaythrough (corrige travamento de busy)
      MARGEM_DURACAO_MS: 4000,             // timeout de 'ended' = duração do clipe + esta margem
      BUSY_MAX_MS: 60000,                  // watchdog: busy acima disso força estado seguro
    },

    /* ---- Voz ---- */
    // Reconhecimento de voz. O Vosk escuta o microfone e devolve o texto; só frases da lista de comandos valem.
    VOZ: {
      MODELO_VOSK: 'model/vosk-model-small-pt-0.3.tar.gz',
      TAXA_AMOSTRAGEM: 16000,
      VOSK_CONF_MIN: 0.45,                 // confiança mínima por palavra (sem contar o "e"); 0.6 descartava comandos certos
      VOSK_JUNTAR_MS: 1500,                // junta um comando que o Vosk entregou em dois pedaços
      VOSK_PARCIAL_MS: 350,                // aceita o comando pela parcial do Vosk se ficar igual por este tempo (0 = só o final)
                                           // (era 250; com o "decola", 350 evita aceitar um "decola" que o Vosk adivinhou antes da hora)
      PARCIAL_JANELA_MS: 3000,             // a parcial vale se o detector de fala ouviu alguém nos últimos X ms (ele atrasa em celular lento)
      FECHAR_NO_SILENCIO: true,            // quando o detector de fala percebe o fim da fala, obriga o Vosk a entregar o resultado na hora
      ESPERA_PRONTA_MS: 8000,              // tela de carregamento: espera no máximo isto (após o modelo abrir) pelo Vosk e o VAD
      VOSK_BLOCO: 2048,                    // amostras por envio ao Vosk (128 ms a 16 kHz)
      VAD: {
        ATIVO: true,                       // detector de fala (Silero VAD): abaixa a trilha quando alguém fala
        MODELO: 'model/silero_vad_v5.onnx',
        PRE_ROLL_MS: 200, FALA_MIN_MS: 200, SILENCIO_FINAL_MS: 500,
        LIMIAR: 0.5, LIMIAR_FIM: 0.35,     // probabilidade de fala para começar / para contar silêncio
        FALA_MAX_MS: 3500,                 // segmento mais longo que isso é cortado (comandos são curtos)
      },
      ORT: {                               // runtime ONNX local, usado pelo Silero VAD
        MJS: 'lib/ort/ort-wasm-simd-threaded.asyncify.mjs',
        WASM: 'lib/ort/ort-wasm-simd-threaded.asyncify.wasm',
      },
      SEM_AUDIO_REINICIAR_MS: 15000,       // watchdog: sem frames de áudio → reinicia a voz
    },

    /* ---- Partículas ---- */
    // Efeito de partículas que aparece ao SAIR de uma nave (a imagem se quebra em cacos e se recompõe).
    PARTICULAS: {                          // transição: o próprio vídeo se quebra em cacos e poeira de luz
      DURACAO_MS: 2000,                    // metade antes da troca (vídeo de saída ainda tocando), metade depois (era 3200)
      NO_INICIO: false,                    // também entre iniciar → mapa (pergunta 2: por padrão, não)
      CACOS_X: 32, CACOS_Y: 18,            // grade de cacos (32 x 18 x 2 ≈ 1.150 pedaços da imagem; menos = mais leve)
      POEIRA: 4000,                        // pontos de poeira de luz que saem junto (menos = mais leve)
      DISPERSAO: 0.9,                      // até onde os cacos voam (1 ≈ chegam à moldura)
      TAMANHO: 0.5,                        // poeira em relação aos pontos da moldura (1 = mesmo tamanho)
    },

    /* ---- Tela de ajuda ("nave ajuda") ---- */
    // Tela branca com os comandos de voz do modo; qualquer outro comando a fecha explodindo em partículas.
    AJUDA: {
      EXPLOSAO_MS: 1400,                   // duração da explosão que fecha a tela (depois o comando é executado)
      PEDACOS: 56,                         // pedaços no lado maior da tela (56 ≈ 1.800 pedaços; menos = mais leve)
      FAISCAS: 700,                        // faíscas de luz nas cores da moldura que saem junto
      DICA: true,                          // texto fixo no canto: Dúvidas? fale "nave ajuda"
    },

    /* ---- Holograma (celular deitado sobre a placa refletora) ---- */
    // Como a imagem é desenhada na tela para virar holograma no acetato.
    HOLOGRAMA: {
      ESCALA: 0.72,                        // tamanho do vídeo em relação à tela (o resto é margem escura)
      ESPELHAR: 'vertical',                // 'horizontal' | 'vertical' | 'nenhum' — o acetato inverte a imagem.
                                           // 2026-12-04: com 'horizontal' o reflexo saía legível mas de cabeça para baixo
                                           // (= girado 180°); 'vertical' é exatamente 'horizontal' + giro de 180°, então
                                           // corrige só a orientação e mantém o texto legível. Vale nos 2 modos de holograma;
                                           // o modo Navegação Normal não espelha. Se voltar a sair de cabeça para baixo, 'horizontal'
      GIRAR: 0,                            // 0 | 90 | 180 | 270 graus, conforme a posição do celular na estrutura
      BORDA_SUAVE: 0.07,                   // quanto da borda do vídeo some em degradê (0 = borda reta)
      FILTRO_VIDEO: 'contrast(1.12) saturate(1.15)', // CSS filter: mais contraste ajuda o "flutuar" na placa
      VINHETA: {                           // bordas escuras por cima dos vídeos de fundo claro (mapa, naves)
        ATIVO: true,
        RAIO_LIVRE: 0.42,                  // 0..1 — miolo sem escurecer (maior = vinheta mais fina)
        INTENSIDADE: 0.92,                 // 0..1 — quão preta fica a borda
        SEM_VINHETA: ['iniciar'],          // clipes que já têm fundo preto
        NAVES: {                           // vídeos das naves: contorno RETANGULAR esfumaçado (não oval),
          ESQUERDA: 0.24,                  //   mais largo à esquerda (onde não há o quadro de informações)
          BORDAS: 0.06,                    //   fino em cima, embaixo e à direita, para não cobrir as informações
        },
      },
      MARGEM: {                            // partículas artísticas na margem escura
        ATIVO: true,
        QUANTIDADE: 160,
        VELOCIDADE: 1.0,                   // giro em volta do vídeo
        TAMANHO: 2.4,                      // px (antes do brilho)
        CORES: ['0,220,255', '60,140,255', '170,240,255'],
        AFASTAMENTO: 0.02,                 // distância mínima da borda do vídeo (fração da tela)
      },
    },

    /* ---- Trilha sonora instrumental (opcional) ---- */
    // Música de fundo. Fica em audio/trilhaSonora.mp3 e abaixa sozinha quando alguém fala.
    TRILHA: {
      ATIVO: true,                         // sem o arquivo, simplesmente não toca
      ARQUIVO: 'audio/trilhaSonora.mp3',         // coloque aqui sua música instrumental (mp3/m4a/ogg), em loop
      VOLUME: 0.25,                        // 0..1 (mais baixa = o microfone ouve melhor os comandos)
      VOLUME_DURANTE_FALA: 0.03,           // abaixa enquanto alguém fala, para não atrapalhar o Vosk
      ABAIXAR_MS: 120,
      VOLTAR_MS: 900,
      APOS_PRIMEIRO_COMANDO: true,         // a música começa no 1º comando ("nave mapa"), não na tela inicial: o 1º comando é ouvido sem música por cima
    },

    /* ---- PWA / quiosque ---- */
    // Nomes das "gavetas" onde o celular guarda os arquivos para funcionar offline.
    // Mudou o app? Aumente APP. Trocou modelo de voz ou trilha? Aumente MODELOS. Trocou vídeos? Aumente VIDEOS.
    CACHE_VERSOES: {                       // trocar só a versão do que mudou
      APP: 'naves-app-v37',
      MODELOS: 'naves-modelos-v1',
      VIDEOS: 'naves-videos-v2',           // v2: vídeos em 720p, mais leves (troque ao substituir vídeos)
      VIDEOS_ORIGINAL: 'naves-videos-original-v1', // vídeos em resolução original (só notebook/PC, guardados sob demanda)
    },
    // Modo quiosque: o app fica ligado sozinho numa exposição.
    QUIOSQUE: {
      WATCHDOG_INTERVALO_MS: 10000,
      ORIENTACAO: 'landscape-primary',     // tela travada deitada (o celular fica de tela para baixo na caixa); null = livre
      RECARGA_HORA: null,                  // ex.: 4 = recarga diária às 4h (só em iniciar/mapa). Desligado: após recarregar, o Chrome exige um toque para liberar som e microfone
    },
  };

  /* Arquivos que o service worker guarda (caminhos relativos à raiz do app) */
  // Lista dos arquivos que o service worker guarda na instalação.
  // Criou um arquivo novo em src/? Coloque o caminho dele em APP, senão ele não funciona offline.
  CONFIG.ARQUIVOS = {
    APP: [
      './', 'index.html', 'manual.html', 'manifest.webmanifest', 'config.js', 'icons/icon-48.png', 'icons/icon-72.png', 'icons/icon-96.png', 'icons/icon-128.png', 'icons/icon-144.png',
      'icons/icon-192.png', 'icons/icon-256.png', 'icons/icon-384.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
      'icons/apple-touch-icon.png', 'icons/planeta-carregando.png', 'licenca-cc-by-nc-sa-4.0.svg', 'src/imagem/Favicon.ico',
      'src/main.js', 'src/qa.js', 'src/comum/intencoes.js', 'src/comum/modos.js', 'src/comum/ajuda.js', 'src/visual/ajuda.js', 'src/pwa/selecao.js',
      'src/estado/maquina.js', 'src/estado/navegador.js', 'src/video/player.js',
      'src/visual/particulas.js', 'src/visual/shaders.js',
      'src/voz/voz.js', 'src/voz/normalizador.js', 'src/voz/captura.worklet.js',
      'src/voz/vad.worker.js',
      'src/pwa/quiosque.js', 'src/pwa/cache.js', 'src/visual/margem.js', 'src/audio/trilha.js',
      'lib/three/three.module.js', 'lib/three/three.core.js',
      'lib/ort/ort.wasm.min.mjs',
    ],
    MODELOS: [                             // obrigatórios: entram na instalação do SW
      'lib/vosk.js', 'model/vosk-model-small-pt-0.3.tar.gz', 'model/silero_vad_v5.onnx',
      'lib/ort/ort-wasm-simd-threaded.asyncify.mjs', 'lib/ort/ort-wasm-simd-threaded.asyncify.wasm',
    ],
  };
  /* Lista derivada dos nomes de vídeo (base, sem extensão) */
  // Monta a lista com os nomes de todos os vídeos: os fixos + nave-01, nave-01-v, nave-02, …
  // É usada para baixar tudo para o modo offline.
  CONFIG.listaVideos = function () {
    const pad = n => String(n).padStart(2, '0');
    const nomes = CONFIG.VIDEOS_FIXOS.slice();
    for (let n = 1; n <= CONFIG.TOTAL_NAVES; n++) nomes.push(`nave-${pad(n)}`, `nave-${pad(n)}-v`);
    return nomes;
  };

  // "Congela" o objeto: nenhum outro arquivo consegue alterar a configuração por engano enquanto o app roda.
  Object.freeze(CONFIG.VIDEO.PULAR_INICIO); Object.freeze(CONFIG.VIDEO); Object.freeze(CONFIG.VOZ.VAD); Object.freeze(CONFIG.VOZ.ORT); Object.freeze(CONFIG.VOZ); Object.freeze(CONFIG.PARTICULAS); Object.freeze(CONFIG.AJUDA);
  Object.freeze(CONFIG.HOLOGRAMA.MARGEM); Object.freeze(CONFIG.HOLOGRAMA.VINHETA.SEM_VINHETA); Object.freeze(CONFIG.HOLOGRAMA.VINHETA.NAVES); Object.freeze(CONFIG.HOLOGRAMA.VINHETA); Object.freeze(CONFIG.HOLOGRAMA); Object.freeze(CONFIG.TRILHA);
  for (const m of Object.values(CONFIG.MODOS)) Object.freeze(m); Object.freeze(CONFIG.MODOS);
  Object.freeze(CONFIG.CACHE_VERSOES); Object.freeze(CONFIG.QUIOSQUE);
  Object.freeze(CONFIG);

  // Entrega o CONFIG para quem pediu: Node (testes) usa module.exports; página e service worker usam a variável global.
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else raiz.CONFIG = CONFIG;
})(typeof self !== 'undefined' ? self : this);
