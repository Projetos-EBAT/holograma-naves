/* ==========================================================================
 * ARQUIVO: src/comum/intencoes.js — a lista de comandos de voz
 *
 * PARA QUE SERVE
 *   Define QUAIS frases o app entende e para onde cada uma leva:
 *     "nave zero" → 'iniciar'      "nave noventa e nove" → 'reiniciar'
 *     "mapa" / "nave mapa" → 'mapa'   "nave um" … "nave trinta e dois" → 'nave-01' … 'nave-32'
 *     "nave sair" → 'sair' (fecha o app; tratado no main.js, não é um lugar do holograma)
 *   As frases ficam em minúsculas e SEM acento ("nave tres"), uma grafia por comando.
 *
 * gramaticaVosk()
 *   Gera a lista de frases do jeito que o Vosk escreve (com acento e variantes de Portugal/Brasil,
 *   ex.: "catorze"/"quatorze") + "[unk]" (= "qualquer outra coisa"). Com essa lista fechada o Vosk
 *   só consegue "ouvir" comandos, o que reduz muito os erros.
 *
 * NA OFICINA
 *   - Para criar um comando novo (ex.: "nave praça"), acrescente m.set('nave praca', 'destino')
 *     em criarIntencoes() e trate o destino em src/estado/maquina.js.
 *   - Toda palavra nova precisa existir no vocabulário do modelo Vosk; se não existir, ele ignora.
 * ========================================================================== */
// Números por extenso, sem acento. UNIDADES[5] = 'cinco', DEZENAS[3] = 'trinta'.
export const UNIDADES = ['', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
export const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];

/** número (1..99) → extenso canônico sem acento: 14 → "quatorze", 25 → "vinte e cinco" */
// Transforma um número em texto: 7 → 'sete', 25 → 'vinte e cinco'. Usado para montar "nave N".
export function extenso(n) {
  if (!Number.isInteger(n) || n < 1 || n > 99) return null;
  if (n < 20) return UNIDADES[n];
  const d = DEZENAS[Math.floor(n / 10)], u = n % 10;
  return u ? `${d} e ${UNIDADES[u]}` : d;
}

// pad(5) → '05': os nomes dos vídeos usam sempre dois dígitos (nave-05.mp4).
const pad = n => String(n).padStart(2, '0');

/** Map<fraseCanônica, destino> — destino: 'iniciar' | 'reiniciar' | 'mapa' | 'nave-NN' | 'sair' */
// Monta o dicionário frase → destino. Um Map é como uma tabela de duas colunas.
export function criarIntencoes(totalNaves = 32) {
  const m = new Map();
  m.set('mapa', 'mapa');
  m.set('nave mapa', 'mapa');
  m.set('nave zero', 'iniciar');         // inicia o holograma (iniciar.mp4)
  m.set('nave noventa e nove', 'reiniciar'); // volta ao estágio inicial (iniciar-v.mp4 → iniciar.mp4)
  m.set('nave sair', 'sair');           // fecha o aplicativo (main.js → encerrar)
  for (let n = 1; n <= totalNaves; n++) m.set(`nave ${extenso(n)}`, `nave-${pad(n)}`);
  return m;
}

/* grafias aceitas pelo Vosk para cada palavra canônica (primeira = preferida) */
// Algumas palavras têm mais de uma grafia no modelo de voz; todas entram na gramática.
const GRAFIAS_VOSK = {
  tres: ['três'],
  quatorze: ['quatorze', 'catorze'],
  dezesseis: ['dezesseis', 'dezasseis'],
  dezessete: ['dezessete', 'dezassete'],
  dezenove: ['dezenove', 'dezanove'],
};

/** lista de frases para new KaldiRecognizer(taxa, JSON.stringify(gramatica)) */
// Para cada frase, gera todas as combinações de grafias (ex.: "nave catorze" e "nave quatorze").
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
