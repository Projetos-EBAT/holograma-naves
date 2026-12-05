/* ==========================================================================
 * ARQUIVO: src/comum/ajuda.js — o texto da tela de ajuda ("nave ajuda")
 *
 * PARA QUE SERVE
 *   Monta a lista de comandos de voz que aparece na tela branca de ajuda, de acordo com o modo:
 *     - Holograma Notebook e Navegação Normal: todos os comandos (com as naves)
 *     - Holograma Celular: só os comandos gerais (as naves não valem nesse modo)
 *   É "puro" (não desenha nada): quem desenha é src/visual/ajuda.js. Testado em tests/ajuda.test.mjs.
 *
 * USO
 *   textoAjuda({ modo: 'holograma-celular', permitirNaves: false, totalNaves: 32 })
 *     → { titulo, subtitulo, comandos: [{ frase, descricao }], rodape }
 *
 * NA OFICINA: para mudar o que a tela de ajuda diz, mude os textos abaixo.
 *   Se criar um comando novo em intencoes.js, acrescente a explicação dele aqui também.
 * ========================================================================== */
import { extenso, DECOLA } from './intencoes.js';

// Nome de cada modo, como aparece nos botões da tela inicial.
export const NOMES_MODOS = {
  'holograma-notebook': 'Holograma Notebook',
  'holograma-celular': 'Holograma Celular',
  'normal': 'Navegação Normal',
};

// Texto fixo que fica num canto da tela durante todo o uso.
export const DICA_AJUDA = 'Dúvidas? fale "nave ajuda"';

/** Conteúdo da tela de ajuda para o modo em uso. */
export function textoAjuda({ modo = 'holograma-celular', permitirNaves = true, totalNaves = 32 } = {}) {
  const comandos = [
    { frase: 'nave mapa', descricao: 'Começa a viagem e mostra o mapa' },
  ];
  if (permitirNaves) {
    comandos.push({
      frase: `nave (número) ${DECOLA}`,
      descricao: `Vai até a nave escolhida, de "um" a "${extenso(totalNaves)}". Ex.: "nave cinco ${DECOLA}"`,
    });
  }
  comandos.push(
    { frase: 'nave planeta', descricao: 'Volta ao planeta e recomeça' },
    { frase: 'nave menu', descricao: 'Volta ao menu para escolher outro modo' },
    { frase: 'nave ajuda', descricao: 'Mostra esta tela' },
    { frase: 'nave sair', descricao: 'Fecha o aplicativo' },
  );
  return {
    titulo: 'Comandos de voz',
    subtitulo: `Modo ${NOMES_MODOS[modo] || modo}` + (permitirNaves ? '' : ' • as naves não são chamadas por voz neste modo'),
    comandos,
    rodape: 'Fale devagar, sempre começando por "nave". Diga qualquer comando para fechar esta tela.',
  };
}
