/* ==========================================================================
 * ARQUIVO: src/comum/modos.js — os 2 modos de uso escolhidos na tela inicial
 *
 * PARA QUE SERVE
 *   Traduz a escolha da tela inicial em configurações concretas:
 *     'holograma'  imagem preparada para o holograma, todos os comandos (com as 32 naves). É o mesmo em
 *                  qualquer aparelho: celular, tablet, notebook e TV
 *     'normal'     sem holograma (sem espelho, tela cheia, sem margem/vinheta), todos os comandos
 *   Nos dois, o aparelho só decide a resolução: vídeos originais no PC; 720p no celular, no tablet e na TV.
 *   É "puro" (não mexe na tela): dá para testar no Node (tests/modos.test.mjs).
 *
 * USO
 *   resolverModo('normal', CONFIG, { celular: false }) → { chave, pastaVideos, original, espelhar, ... }
 *   configDoModo(CONFIG, modo) → cópia do CONFIG com HOLOGRAMA, PASTA_VIDEOS e QUIOSQUE ajustados ao modo
 *
 * NA OFICINA: os valores de cada modo ficam em config.js → MODOS.
 * ========================================================================== */
export const MODO_PADRAO = 'holograma';
export const CHAVE_SESSAO = 'naves-modo';

// Lista das chaves válidas, na ordem dos botões.
export const listaModos = config => Object.keys(config.MODOS);

/** Resolve o modo escolhido. `celular` = o aparelho é celular, tablet ou TV (decide a pasta no modo 'auto'). */
export function resolverModo(chave, config, { celular = false } = {}) {
  const k = config.MODOS[chave] ? chave : MODO_PADRAO;
  const m = config.MODOS[k], H = config.HOLOGRAMA;
  const qual = m.pastaVideos === 'auto' ? (celular ? 'celular' : 'original') : m.pastaVideos;
  const original = qual === 'original';
  const ou = (v, padrao) => (v === null || v === undefined ? padrao : v);
  return {
    chave: k,
    original,                                         // quer os vídeos em resolução original
    pastaVideos: original ? config.PASTA_VIDEOS_ORIGINAL : config.PASTA_VIDEOS,
    espelhar: ou(m.espelhar, H.ESPELHAR),
    girar: ou(m.girar, H.GIRAR),
    escala: ou(m.escala, H.ESCALA),
    bordaSuave: ou(m.bordaSuave, H.BORDA_SUAVE),
    usarMargem: !!m.usarMargem && !!H.MARGEM.ATIVO,
    usarVinheta: !!m.usarVinheta && !!H.VINHETA.ATIVO,
    permitirNaves: m.permitirNaves !== false,
    travarOrientacao: !!m.travarOrientacao,
    holograma: m.espelhar !== 'nenhum' || m.usarMargem,  // classe de CSS no <body>
  };
}

/** Cópia do CONFIG já com os valores do modo (o CONFIG original fica congelado e intacto). */
export function configDoModo(config, modo, pastaVideos = modo.pastaVideos) {
  const H = config.HOLOGRAMA;
  return {
    ...config,
    PASTA_VIDEOS: pastaVideos,
    MODO: modo,
    HOLOGRAMA: {
      ...H,
      ESPELHAR: modo.espelhar,
      GIRAR: modo.girar,
      ESCALA: modo.escala,
      BORDA_SUAVE: modo.bordaSuave,
      VINHETA: { ...H.VINHETA, ATIVO: modo.usarVinheta },
      MARGEM: { ...H.MARGEM, ATIVO: modo.usarMargem },
    },
    QUIOSQUE: { ...config.QUIOSQUE, ORIENTACAO: modo.travarOrientacao ? config.QUIOSQUE.ORIENTACAO : null },
  };
}
