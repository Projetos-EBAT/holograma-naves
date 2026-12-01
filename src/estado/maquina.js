/* src/estado/maquina.js — máquina de estados PURA (sem DOM, sem tempo, sem efeitos).
 * Testes: node --test
 *
 * Estados:   'repouso'  tela parada no 1º quadro de iniciar.mp4 (antes de "nave zero")
 *            'iniciar'  planeta: iniciar.mp4 tocou e parou no último quadro
 *            'mapa'     mapa.mp4 parado no último quadro
 *            'nave-NN'  vídeo de entrada da nave parado no último quadro
 * Destinos (comandos):
 *            'iniciar'   "nave zero"            → inicia o holograma (toca iniciar.mp4)
 *            'reiniciar' "nave noventa e nove"  → volta ao início: [saída da nave] → transição → iniciar-v → iniciar
 *            'mapa'      "mapa" / "nave mapa"
 *            'nave-NN'   "nave um" … "nave trinta e dois"
 * Passo: { tipo: 'clip', clip } | { tipo: 'particulas' } (transição do quadro atual p/ o 1º quadro do próximo clipe)
 *        | { tipo: 'fade' } (escurece o clipe atual e clareia o próximo: iniciar-v → iniciar, planetas em posições diferentes)
 *
 * Regras (2026-12-01, H15 — decisões da usuária):
 *  - repouso:  zero/mapa → [iniciar, fade, mapa] (para no mapa); 99 → [iniciar]; nave X → [iniciar, bordas, nave X]
 *  - iniciar (planeta, depois do 99): zero/mapa → [fade, mapa]; nave X → [bordas, nave X]; 99 → [iniciar-v, fade, iniciar]
 *  - mapa:     nave X → [bordas, nave X] (as bordas do mapa esmaecem até surgir a nave); 99 → [iniciar-v, fade, iniciar]
 *  - nave Y:   nave X → [partículas, nave Y-v, nave X] (o retorno se forma com as partículas e a nova nave entra direto)
 *              mapa → [partículas, nave Y-v, fade, mapa]; 99 → [partículas, nave Y-v, iniciar-v, fade, iniciar]
 *    partículas só ao SAIR de uma nave: a nave explode para as bordas e o retorno (nave Y-v) se forma com elas
 *  - destino igual ao atual não reinicia
 * Passo extra: { tipo: 'bordas' } — o vídeo atual esmaece das bordas para o centro revelando o próximo
 */

export const ESTADO_INICIAL = 'repouso';

const RE_NAVE = /^nave-(\d{2})$/;

/** true se `d` é um destino (comando) válido */
export function destinoValido(d, totalNaves) {
  if (d === 'iniciar' || d === 'reiniciar' || d === 'mapa') return true;
  const m = RE_NAVE.exec(d);
  if (!m) return false;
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

const clip = c => ({ tipo: 'clip', clip: c });
const P = { tipo: 'particulas' };
const F = { tipo: 'fade' };
const B = { tipo: 'bordas' };

/**
 * @param {string} atual
 * @param {string} destino
 * @param {{ totalNaves?: number, particulas?: boolean, particulasNoInicio?: boolean }} [opcoes]
 */
export function plano(atual, destino, opcoes = {}) {
  const { totalNaves = 32, particulas = true } = opcoes;
  if (!destinoValido(destino, totalNaves)) return [];
  const comP = passos => (particulas ? passos : passos.filter(p => p.tipo !== 'particulas'));
  const ehNave = RE_NAVE.test(destino);

  const volta99 = [clip('iniciar-v'), F, clip('iniciar')];
  if (atual === 'repouso') {
    if (destino === 'iniciar' || destino === 'mapa') return [clip('iniciar'), F, clip('mapa')];
    if (destino === 'reiniciar') return [clip('iniciar')];
    if (ehNave) return [clip('iniciar'), B, clip(destino)];
    return [];
  }
  if (atual === 'iniciar') {
    if (destino === 'mapa' || destino === 'iniciar') return [F, clip('mapa')];
    if (ehNave) return [B, clip(destino)];
    if (destino === 'reiniciar') return volta99;
    return [];
  }
  if (destino === atual || destino === 'iniciar') return [];
  if (atual === 'mapa') {
    if (destino === 'reiniciar') return volta99;
    if (ehNave) return [B, clip(destino)];
    return [];
  }
  // dentro de uma nave: toda saída explode a nave em partículas e o retorno se forma com elas
  const saida = clipeSaida(atual);
  if (destino === 'reiniciar') return comP([P, clip(saida), ...volta99]);
  if (destino === 'mapa') return comP([P, clip(saida), F, clip('mapa')]);
  if (ehNave) return comP([P, clip(saida), clip(destino)]);
  return [];
}

/** estado final após executar o plano inteiro com sucesso */
export function estadoFinal(atual, destino, opcoes = {}) {
  const p = plano(atual, destino, opcoes);
  if (!p.length) return atual;
  const ultimo = p.filter(x => x.tipo === 'clip').at(-1).clip;
  return estadoAposClipe(ultimo);
}
