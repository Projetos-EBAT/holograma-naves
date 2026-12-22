/* ==========================================================================
 * ARQUIVO: src/estado/maquina.js — as REGRAS da navegação (qual vídeo vem depois de qual)
 *
 * PARA QUE SERVE
 *   Dado onde o app está (estado atual) e o que a pessoa pediu (destino), devolve um "plano":
 *   a lista de passos a executar, como uma receita. Exemplo, estando na nave 2 e pedindo o mapa:
 *     [ partículas, tocar nave-02-v, fade, tocar mapa ]
 *   Este arquivo NÃO toca vídeo nenhum: só decide. Quem executa é src/estado/navegador.js.
 *   Por ser "puro" (sem tela, sem tempo), dá para testar no computador: tests/maquina.test.mjs.
 *
 * ESTADOS (onde o app pode estar parado)
 *   'repouso'  tela parada no 1º quadro de iniciar.mp4 (antes do primeiro comando)
 *   'iniciar'  planeta (só de passagem: depois dele vem sempre o mapa)
 *   'mapa'     mapa.mp4 parado no último quadro
 *   'nave-NN'  vídeo da nave parado no último quadro (com o quadro de informações)
 *
 * DESTINOS (o que cada comando pede)
 *   'iniciar' = início (não tem mais comando próprio: o "nave zero" saiu em 2026-12-04; na tela
 *   inicial o "nave mapa" faz o mesmo)   'reiniciar' = "nave planeta"   'mapa' = "nave mapa"   'nave-NN' = "nave N"
 *
 * TIPOS DE PASSO
 *   { tipo: 'clip', clip: 'nome' }  toca videos/nome.mp4 até o fim
 *   { tipo: 'particulas' }          a imagem atual explode em partículas e o próximo vídeo se forma com elas
 *   { tipo: 'fade' }                escurece o vídeo atual e clareia o próximo
 *   { tipo: 'bordas' }              as bordas do vídeo atual somem até revelar o próximo (mapa → nave)
 *
 * REGRAS ATUAIS
 *   repouso: zero/mapa/planeta → [iniciar, fade, mapa]; nave X → [iniciar, bordas, nave X]
 *   planeta: zero/mapa → [fade, mapa]; nave X → [bordas, nave X]; "nave planeta" → VOLTA_PLANETA
 *   mapa:    nave X → [bordas, nave X]; "nave planeta" → VOLTA_PLANETA
 *   nave Y:  nave X → [partículas, nave Y-v, nave X]; mapa → [partículas, nave Y-v, fade, mapa];
 *            "nave planeta" → [partículas, nave Y-v, ...VOLTA_PLANETA]
 *   VOLTA_PLANETA = [iniciar-v, fade, iniciar, fade, mapa]: o "nave planeta" volta ao planeta e,
 *   como no início, segue sozinho para o mapa. (Ele substituiu o antigo "nave noventa e nove".)
 *   Pedir o lugar onde já está não faz nada.
 *   Modo sem naves (opcoes.permitirNaves = false; hoje nenhum modo usa): destinos 'nave-NN' são ignorados (plano vazio).
 *   Comando dito durante um vídeo: veja planoInterrompido() (corta o vídeo e segue para o novo destino).
 *
 * NA OFICINA
 *   - Mudar a ordem dos vídeos ou trocar um efeito = mudar as listas dentro da função plano().
 *   - Depois de mudar, rode `node --test` e ajuste tests/maquina.test.mjs para a nova regra.
 * ========================================================================== */
// Quando o app abre, ele está em repouso (planeta parado, esperando o primeiro comando, "nave mapa").
export const ESTADO_INICIAL = 'repouso';

// Expressão regular que reconhece nomes de nave: 'nave-' seguido de 2 dígitos (ex.: nave-07).
const RE_NAVE = /^nave-(\d{2})$/;

/** true se `d` é um destino (comando) válido. permitirNaves = false (config.js → MODOS) recusa as naves. */
export function destinoValido(d, totalNaves, permitirNaves = true) {
  if (d === 'iniciar' || d === 'reiniciar' || d === 'mapa') return true;
  const m = RE_NAVE.exec(d);
  if (!m || !permitirNaves) return false;
  const n = Number(m[1]);
  return n >= 1 && n <= totalNaves;
}

/** clipe de saída do estado (ou null se não tem) */
export function clipeSaida(estado) {
  return RE_NAVE.test(estado) ? `${estado}-v` : null;
}

/** estado em que o app fica depois de tocar um clipe (null = transitório) */
export function estadoAposClipe(clip) {
  if (clip === 'iniciar') return 'iniciar';
  if (clip === 'iniciar-v' || clip.endsWith('-v')) return null;
  return clip;                                  // 'mapa' ou 'nave-XX'
}

// Atalhos para escrever os planos de forma curta: clip('mapa'), P = partículas, F = fade, B = bordas.
const clip = c => ({ tipo: 'clip', clip: c });
const P = { tipo: 'particulas' };
const F = { tipo: 'fade' };
const B = { tipo: 'bordas' };
// "nave planeta": voo de volta ao planeta, o planeta e, em seguida, o mapa (igual ao início)
const VOLTA_PLANETA = [clip('iniciar-v'), F, clip('iniciar'), F, clip('mapa')];

/**
 * @param {string} atual
 * @param {string} destino
 * @param {{ totalNaves?: number, particulas?: boolean, particulasNoInicio?: boolean, permitirNaves?: boolean }} [opcoes]
 */
export function plano(atual, destino, opcoes = {}) {
  const { totalNaves = 32, particulas = true, permitirNaves = true } = opcoes;
  if (!destinoValido(destino, totalNaves, permitirNaves)) return [];
  // Se as partículas estiverem desligadas, tira os passos de partícula do plano.
  const comP = passos => (particulas ? passos : passos.filter(p => p.tipo !== 'particulas'));
  const ehNave = RE_NAVE.test(destino);

  // --- Estado: tela inicial (antes do primeiro comando) ---
  if (atual === 'repouso') {
    // início, "nave mapa" e "nave planeta" fazem o mesmo aqui: planeta e depois mapa
    if (destino === 'iniciar' || destino === 'mapa' || destino === 'reiniciar') return [clip('iniciar'), F, clip('mapa')];
    if (ehNave) return [clip('iniciar'), B, clip(destino)];
    return [];
  }
  // --- Estado: planeta (de passagem, durante o início ou o "nave planeta") ---
  if (atual === 'iniciar') {
    if (destino === 'mapa' || destino === 'iniciar') return [F, clip('mapa')];
    if (ehNave) return [B, clip(destino)];
    if (destino === 'reiniciar') return VOLTA_PLANETA;
    return [];
  }
  // Já está no destino (ou pediu o início fora do planeta): não faz nada.
  if (destino === atual || destino === 'iniciar') return [];
  // --- Estado: mapa ---
  if (atual === 'mapa') {
    if (destino === 'reiniciar') return VOLTA_PLANETA;
    if (ehNave) return [B, clip(destino)];
    return [];
  }
  // dentro de uma nave: toda saída explode a nave em partículas e o retorno se forma com elas
  // --- Estado: dentro de uma nave --- saida = vídeo de retorno da nave (ex.: nave-02-v).
  const saida = clipeSaida(atual);
  if (destino === 'reiniciar') return comP([P, clip(saida), ...VOLTA_PLANETA]);
  if (destino === 'mapa') return comP([P, clip(saida), F, clip('mapa')]);
  if (ehNave) return comP([P, clip(saida), clip(destino)]);
  return [];
}

/**
 * COMANDO NO MEIO DE UMA SEQUÊNCIA: chega um destino novo enquanto o clipe `clipNaTela` está tocando
 * (há `tocouMs` milissegundos). Responde o que fazer, sem esperar a sequência antiga terminar:
 *   { cortar: true,  passos }  interrompe o clipe agora e segue `passos` a partir da imagem atual
 *   { cortar: false, passos }  deixa o clipe terminar e depois segue `passos` (só no "nave planeta" durante um voo de volta)
 *   null                       o comando não muda nada (ex.: pedir o início fora do planeta)
 * Regras:
 *   - voo de entrada de uma nave (nave-XX): corta. Se a nave mal começou (até CEDO_MS), conta como
 *     se ainda estivesse no mapa; senão, conta como já estando na nave (sai com partículas).
 *   - mapa e planeta (iniciar): cortam e seguem as regras normais desses lugares (o "nave planeta" dito durante
 *     o planeta não muda nada: ele já vai seguir para o mapa).
 *   - voos de volta (nave-XX-v, iniciar-v): também cortam. Para uma nave, as bordas do voo se
 *     desfazem revelando a nave nova; para o mapa, um fade. Só o "nave planeta" no meio de
 *     um voo de volta de nave espera o voo terminar (ele precisa sair do enquadramento do mapa).
 */
export const CEDO_MS = 1000;
export function planoInterrompido(clipNaTela, destino, opcoes = {}, tocouMs = Infinity) {
  const { totalNaves = 32, particulas = true, permitirNaves = true } = opcoes;
  if (!destinoValido(destino, totalNaves, permitirNaves) || !clipNaTela) return null;
  const comP = passos => (particulas ? passos : passos.filter(p => p.tipo !== 'particulas'));
  const corta = passos => (passos.length ? { cortar: true, passos } : null);
  const depois = passos => (passos.length ? { cortar: false, passos } : null);
  const ehNave = RE_NAVE.test(destino);

  // voo de entrada numa nave
  if (RE_NAVE.test(clipNaTela)) {
    if (destino === clipNaTela) return null;                     // já está indo para lá
    if (tocouMs < CEDO_MS) {                                     // ainda é a imagem do mapa
      if (destino === 'mapa') return corta([F, clip('mapa')]);
      return corta(plano('mapa', destino, opcoes));
    }
    return corta(plano(clipNaTela, destino, opcoes));
  }
  if (clipNaTela === 'mapa') return corta(plano('mapa', destino, opcoes));
  if (clipNaTela === 'iniciar') {
    if (destino === 'reiniciar') return null;                    // já está no planeta
    return corta(plano('iniciar', destino, opcoes));
  }
  // voo de volta de uma nave (indo para o mapa): corta e vai direto
  if (clipNaTela.endsWith('-v') && clipNaTela !== 'iniciar-v') {
    if (ehNave) return corta([B, clip(destino)]);
    if (destino === 'mapa') return corta([F, clip('mapa')]);
    if (destino === 'reiniciar') return depois(VOLTA_PLANETA);
    return null;
  }
  // voo de volta ao planeta (depois do "nave planeta"): corta e segue as regras do planeta
  if (clipNaTela === 'iniciar-v') {
    if (destino === 'reiniciar') return null;
    return corta(comP(plano('iniciar', destino, opcoes)));
  }
  return null;
}

/** estado final após executar o plano inteiro com sucesso */
// Onde o app termina depois de executar o plano inteiro (usado nos testes).
export function estadoFinal(atual, destino, opcoes = {}) {
  const p = plano(atual, destino, opcoes);
  if (!p.length) return atual;
  const ultimo = p.filter(x => x.tipo === 'clip').at(-1).clip;
  return estadoAposClipe(ultimo);
}
