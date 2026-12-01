/* config.js — FONTE ÚNICA de constantes do Holograma Naves.
 * Script clássico (sem import/export) para funcionar em três lugares:
 *   - página:  <script src="config.js"></script>  → window.CONFIG
 *   - SW:      importScripts('config.js')          → self.CONFIG
 *   - Node:    require('./config.js')              → module.exports (testes)
 */
(function (raiz) {
  'use strict';

  const CONFIG = {
    /* ---- Conteúdo ---- */
    TOTAL_NAVES: 32,                       // 33 quando chegarem nave-33.mp4 e nave-33-v.mp4
    PASTA_VIDEOS: 'videos/',
    VIDEOS_FIXOS: ['iniciar', 'iniciar-v', 'mapa'],

    /* ---- Vídeo / navegação ---- */
    VIDEO: {
      BORDAS_MS: 1800,         // mapa → nave: tempo do esmaecimento das bordas do mapa até a nave aparecer inteira
      FADE_MS: 1500,                       // fade out + fade in entre iniciar-v e iniciar (planetas em posições diferentes)
      TIMEOUT_CARREGAR_MS: 8000,           // espera máxima por canplaythrough (corrige travamento de busy)
      MARGEM_DURACAO_MS: 4000,             // timeout de 'ended' = duração do clipe + esta margem
      BUSY_MAX_MS: 60000,                  // watchdog: busy acima disso força estado seguro
    },

    /* ---- Voz ---- */
    VOZ: {
      MODELO_VOSK: 'model/vosk-model-small-pt-0.3.tar.gz',
      TAXA_AMOSTRAGEM: 16000,
      VOSK_CONF_MIN: 0.45,                 // confiança mínima por palavra (sem contar o "e"); 0.6 descartava comandos certos
      VOSK_JUNTAR_MS: 1500,                // junta um comando que o Vosk entregou em dois pedaços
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
    PARTICULAS: {                          // transição: o próprio vídeo se quebra em cacos e poeira de luz
      DURACAO_MS: 3200,                    // metade antes da troca (vídeo de saída ainda tocando), metade depois
      NO_INICIO: false,                    // também entre iniciar → mapa (pergunta 2: por padrão, não)
      CACOS_X: 40, CACOS_Y: 22,            // grade de cacos (40 x 22 x 2 ≈ 1.760 pedaços da imagem)
      POEIRA: 7000,                        // pontos de poeira de luz que saem junto
      DISPERSAO: 0.9,                      // até onde os cacos voam (1 ≈ chegam à moldura)
      TAMANHO: 0.5,                        // poeira em relação aos pontos da moldura (1 = mesmo tamanho)
    },

    /* ---- Holograma (celular deitado sobre a placa refletora) ---- */
    HOLOGRAMA: {
      ESCALA: 0.72,                        // tamanho do vídeo em relação à tela (o resto é margem escura)
      ESPELHAR: 'horizontal',              // 'horizontal' | 'vertical' | 'nenhum' — o acetato inverte a imagem.
                                           // Caixa com celular de tela para baixo no teto e acetato a 45°: 'horizontal' com o
                                           // topo da imagem virado para o FUNDO da caixa; se ela aparecer de cabeça para baixo, 'vertical'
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
    TRILHA: {
      ATIVO: true,                         // sem o arquivo, simplesmente não toca
      ARQUIVO: 'audio/trilhaSonora.mp3',         // coloque aqui sua música instrumental (mp3/m4a/ogg), em loop
      VOLUME: 0.35,                        // 0..1
      VOLUME_DURANTE_FALA: 0.06,           // abaixa enquanto alguém fala, para não atrapalhar o Vosk
      ABAIXAR_MS: 120,
      VOLTAR_MS: 900,
    },

    /* ---- PWA / quiosque ---- */
    CACHE_VERSOES: {                       // trocar só a versão do que mudou
      APP: 'naves-app-v20',
      MODELOS: 'naves-modelos-v1',
      VIDEOS: 'naves-videos-v1',
    },
    QUIOSQUE: {
      WATCHDOG_INTERVALO_MS: 10000,
      ORIENTACAO: 'landscape-primary',     // tela travada deitada (o celular fica de tela para baixo na caixa); null = livre
      RECARGA_HORA: null,                  // ex.: 4 = recarga diária às 4h (só em iniciar/mapa). Desligado: após recarregar, o Chrome exige um toque para liberar som e microfone
    },
  };

  /* Arquivos que o service worker guarda (caminhos relativos à raiz do app) */
  CONFIG.ARQUIVOS = {
    APP: [
      './', 'index.html', 'manifest.webmanifest', 'config.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
      'icons/apple-touch-icon.png', 'src/imagem/Favicon.ico',
      'src/main.js', 'src/qa.js', 'src/comum/intencoes.js',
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
  CONFIG.listaVideos = function () {
    const pad = n => String(n).padStart(2, '0');
    const nomes = CONFIG.VIDEOS_FIXOS.slice();
    for (let n = 1; n <= CONFIG.TOTAL_NAVES; n++) nomes.push(`nave-${pad(n)}`, `nave-${pad(n)}-v`);
    return nomes;
  };

  Object.freeze(CONFIG.VIDEO); Object.freeze(CONFIG.VOZ.VAD); Object.freeze(CONFIG.VOZ.ORT); Object.freeze(CONFIG.VOZ); Object.freeze(CONFIG.PARTICULAS);
  Object.freeze(CONFIG.HOLOGRAMA.MARGEM); Object.freeze(CONFIG.HOLOGRAMA.VINHETA.SEM_VINHETA); Object.freeze(CONFIG.HOLOGRAMA.VINHETA.NAVES); Object.freeze(CONFIG.HOLOGRAMA.VINHETA); Object.freeze(CONFIG.HOLOGRAMA); Object.freeze(CONFIG.TRILHA);
  Object.freeze(CONFIG.CACHE_VERSOES); Object.freeze(CONFIG.QUIOSQUE);
  Object.freeze(CONFIG);

  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else raiz.CONFIG = CONFIG;
})(typeof self !== 'undefined' ? self : this);
