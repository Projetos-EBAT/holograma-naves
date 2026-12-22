/* ==========================================================================
 * ARQUIVO: src/comum/intencoes.js — a lista de comandos de voz
 *
 * PARA QUE SERVE
 *   Define QUAIS frases o app entende e para onde cada uma leva:
 *     "nave mapa" → 'mapa' (na tela inicial, também inicia: planeta → mapa)    "nave planeta" → 'reiniciar'
 *     ("nave zero" foi retirado a pedido da usuária em 2026-12-04: o "nave mapa" já faz o início)
 *       "nave um decola" … "nave trinta e dois decola" → 'nave-01' … 'nave-32'
 *     "nave sair" → 'sair' (fecha o app; tratado no main.js, não é um lugar do holograma)
 *     "nave menu" → 'menu' (volta para a tela dos 2 modos; tratado no main.js, vale nos 2 modos)
 *     "nave ajuda" → 'ajuda' (tela branca com os comandos; tratado no main.js, vale nos 2 modos)
 *   As frases ficam em minúsculas e SEM acento ("nave tres decola"), uma grafia por comando.
 *
 * NAVES TERMINAM EM "DECOLA"
 *   A palavra "decola" fecha o comando de nave. Sem ela, o app não tinha como saber se "nave vinte"
 *   ainda ia virar "nave vinte e cinco", ou se "nave cinco" era só o fim de "vinte e cinco".
 *   Com ela, o comando só vale depois de ouvido inteiro. Os comandos gerais (nave mapa,
 *   nave planeta, nave menu, nave ajuda, nave sair) não usam "decola".
 *
 * gramaticaVosk()
 *   Gera a lista de frases do jeito que o Vosk escreve (com acento e variantes de Portugal/Brasil,
 *   ex.: "catorze"/"quatorze") + "[unk]" (= "qualquer outra coisa"). Com essa lista fechada o Vosk
 *   só consegue "ouvir" comandos, o que reduz muito os erros.
 *
 * NA OFICINA
 *   - Para criar um comando novo (ex.: "nave praça decola"), acrescente m.set('nave praca decola', 'destino')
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

// Palavra que fecha os comandos de nave ("nave vinte e cinco decola").
export const DECOLA = 'decola';

// pad(5) → '05': os nomes dos vídeos usam sempre dois dígitos (nave-05.mp4).
const pad = n => String(n).padStart(2, '0');

/** Map<fraseCanônica, destino> — destino: 'iniciar' | 'reiniciar' | 'mapa' | 'nave-NN' | 'sair' | 'menu' | 'ajuda' */
// Monta o dicionário frase → destino. Um Map é como uma tabela de duas colunas.
// permitirNaves: false (config.js → MODOS; hoje nenhum modo usa) = só os comandos gerais; as naves não entram no Map
// nem na gramática do Vosk (que fica menor e reconhece os comandos gerais mais rápido).
export function criarIntencoes(totalNaves = 32, { permitirNaves = true } = {}) {
  const m = new Map();
  m.set('nave mapa', 'mapa');            // só com "nave" na frente ("mapa" sozinho deixou de ser comando)
  m.set('nave planeta', 'reiniciar');    // recomeça: iniciar-v.mp4 → iniciar.mp4 → mapa.mp4 (substituiu o "nave noventa e nove", que se confundia com "nave nove")
  m.set('nave sair', 'sair');           // fecha o aplicativo (main.js → encerrar)
  m.set('nave menu', 'menu');           // volta para o menu dos 2 modos (main.js → voltarAoMenu)
  m.set('nave ajuda', 'ajuda');         // abre a tela branca com os comandos (main.js; não é um lugar do holograma)
  // naves: "nave" + número por extenso + "decola" (a palavra que fecha o comando)
  if (permitirNaves) for (let n = 1; n <= totalNaves; n++) m.set(`nave ${extenso(n)} ${DECOLA}`, `nave-${pad(n)}`);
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

/* comandos que começam igual a outro (ex.: "nave três" × "nave treze") */
// Enquanto a pessoa diz "nave treze", o reconhecedor de voz pode mostrar "nave três" por um instante,
// porque o começo das duas palavras soa igual (foi assim que o antigo "nave noventa e nove" virava
// "nave nove"). Esta função devolve as frases cuja última palavra começa com as mesmas 3 letras (ou mais)
// de uma palavra diferente, na mesma posição, em outra frase que tem as mesmas palavras antes.
// Exemplos: "nave três" (treze), "nave quatro" (quatorze), "nave dez" (dezoito). Essas frases só valem
// pelo resultado final (voz.js).
export function frasesComParecido(frases) {
  const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const inicioIgual = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  const lista = frases.filter(f => f !== '[unk]');
  return lista.filter(txt => {
    const p = txt.split(' '), n = p.length, ultima = semAcento(p[n - 1]), antes = p.slice(0, -1).join(' ');
    return lista.some(g => {
      const q = g.split(' ');
      if (q.length < n || q.slice(0, n - 1).join(' ') !== antes) return false;
      const outra = semAcento(q[n - 1]);
      return outra !== ultima && inicioIgual(outra, ultima) >= 3;
    });
  });
}
