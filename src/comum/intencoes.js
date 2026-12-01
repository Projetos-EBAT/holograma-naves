/* src/comum/intencoes.js — mapa único de intenções de voz (PURO, sem DOM).
 * - Comandos: "nave zero" (inicia), "nave noventa e nove" (volta ao início), "mapa"/"nave mapa", "nave um"…
 * - Chaves canônicas: minúsculas, SEM acento, uma grafia por intenção ("nave tres", "nave quatorze").
 *   São exatamente o que voz.onTexto() entrega ao app (contrato §2.4).
 * - gramaticaVosk(): frases como o Vosk as soletra (com acento e variantes PT-PT/PT-BR), + "[unk]".
 *   Todas as palavras foram conferidas no vocabulário do vosk-model-small-pt-0.3 (Gr.fst).
 */

export const UNIDADES = ['', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
export const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];

/** número (1..99) → extenso canônico sem acento: 14 → "quatorze", 25 → "vinte e cinco" */
export function extenso(n) {
  if (!Number.isInteger(n) || n < 1 || n > 99) return null;
  if (n < 20) return UNIDADES[n];
  const d = DEZENAS[Math.floor(n / 10)], u = n % 10;
  return u ? `${d} e ${UNIDADES[u]}` : d;
}

const pad = n => String(n).padStart(2, '0');

/** Map<fraseCanônica, destino> — destino: 'iniciar' | 'reiniciar' | 'mapa' | 'nave-NN' */
export function criarIntencoes(totalNaves = 32) {
  const m = new Map();
  m.set('mapa', 'mapa');
  m.set('nave mapa', 'mapa');
  m.set('nave zero', 'iniciar');         // inicia o holograma (iniciar.mp4)
  m.set('nave noventa e nove', 'reiniciar'); // volta ao estágio inicial (iniciar-v.mp4 → iniciar.mp4)
  for (let n = 1; n <= totalNaves; n++) m.set(`nave ${extenso(n)}`, `nave-${pad(n)}`);
  return m;
}

/* grafias aceitas pelo Vosk para cada palavra canônica (primeira = preferida) */
const GRAFIAS_VOSK = {
  tres: ['três'],
  quatorze: ['quatorze', 'catorze'],
  dezesseis: ['dezesseis', 'dezasseis'],
  dezessete: ['dezessete', 'dezassete'],
  dezenove: ['dezenove', 'dezanove'],
};

/** lista de frases para new KaldiRecognizer(taxa, JSON.stringify(gramatica)) */
export function gramaticaVosk(intencoes) {
  const frases = new Set();
  for (const chave of intencoes.keys()) {
    let variantes = [''];
    for (const pal of chave.split(' ')) {
      const gs = GRAFIAS_VOSK[pal] || [pal];
      variantes = variantes.flatMap(v => gs.map(g => (v ? v + ' ' : '') + g));
    }
    variantes.forEach(v => frases.add(v));
  }
  frases.add('[unk]');
  return [...frases];
}
