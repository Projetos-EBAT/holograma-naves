/* ==========================================================================
 * ARQUIVO: src/voz/normalizador.js — transforma o que foi ouvido em um comando
 *
 * PARA QUE SERVE
 *   O Vosk devolve texto "cru", que pode vir com acento, número em dígito ("nave 5"), palavras
 *   extras ("vai pra nave cinco") ou um erro pequeno ("nove cinco"). Esta função limpa o texto e
 *   devolve a frase exata da lista de comandos (src/comum/intencoes.js) — ou null se não entendeu.
 *
 * PASSO A PASSO (função normalizar)
 *   minúsculas → tira acentos e pontuação → separa número de letra ("nave14" → "nave 14")
 *   → dígitos viram extenso ("14" → "quatorze") → troca variantes ("catorze" → "quatorze")
 *   → tira palavras de enchimento ("pra", "a", "vai") → "nove"/"neve" antes de número vira "nave"
 *   → coloca o "e" que faltou ("vinte cinco" → "vinte e cinco") → corta o que vem antes/depois
 *   → compara com a lista → se não bater, tenta "parecido" (uma letra de diferença) → ou null.
 *   Naves só valem com "decola" no fim ("nave cinco decola"; "decolar" também vale). Um [unk] (trecho
 *   que o Vosk não entendeu) no MEIO do comando faz recusar: podia ser um "vinte e" perdido.
 *
 * É "PURO": não usa tela, microfone nem tempo; a mesma entrada dá sempre a mesma saída.
 * Por isso dá para testar no computador: tests/normalizador.test.mjs (rode `node --test`).
 * ========================================================================== */
import { extenso, UNIDADES, DEZENAS } from '../comum/intencoes.js';

// Palavras que viram outra antes de comparar (grafias alternativas e erros comuns do Vosk).
const VARIANTES = {
  catorze: 'quatorze', dezasseis: 'dezesseis', dezassete: 'dezessete', dezanove: 'dezenove',
  hum: 'um', uma: 'um', duas: 'dois', tresh: 'tres',
  decolar: 'decola', decole: 'decola', decolou: 'decola', decolando: 'decola',   // "decola" fecha os comandos de nave
};
// Palavras que são jogadas fora: não mudam o sentido do comando.
const PREENCHIMENTO = new Set(['a', 'o', 'as', 'os', 'na', 'no', 'da', 'do', 'de', 'para', 'pra', 'pro',
  'ir', 'vai', 'va', 'vamos', 'quero', 'numero', 'n', 'por', 'favor', 'ok', 'ah', 'eh', 'hm', 'hmm', 'ai']);
// Palavras que o Vosk às vezes ouve no lugar de "nave".
const PARECE_NAVE = new Set(['nave', 'nove', 'neve', 'navi', 'nav', 'naves', 'nava', 'nau', 'mave', 'nabe', 'naive', 'nevi']);
const PALAVRAS_NUMERO = new Set(['zero', ...UNIDADES.filter(Boolean), ...DEZENAS.filter(Boolean)]);
const ANCORAS = new Set(['nave', 'mapa']);
const UNK = 'xunkx';                       // marca do [unk] do Vosk dentro do texto limpo

// Deixa o texto em minúsculas, sem acento e sem pontuação, e separa em palavras (tokens).
function limpar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\[unk\]/g, ' xunkx ')                        // [unk] = trecho não entendido (marcado)
    .replace(/(\d)([a-z])|([a-z])(\d)/g, '$1$3 $2$4')      // "nave14" → "nave 14"
    .replace(/[^a-z0-9 ]+/g, ' ')
    .trim().split(/\s+/).filter(Boolean);
}

// "14" → "quatorze"; "0" → "zero".
function digitosPorExtenso(tokens) {
  return tokens.flatMap(t => /^\d+$/.test(t) ? (Number(t) === 0 ? 'zero' : (extenso(Number(t)) ?? t)).split(' ') : [t]);
}

// Se vier dezena seguida de unidade sem o "e" ("vinte cinco"), coloca o "e".
function inserirE(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    out.push(tokens[i]);
    const dez = DEZENAS.includes(tokens[i]) && tokens[i];
    const prox = tokens[i + 1];
    if (dez && prox && UNIDADES.indexOf(prox) >= 1 && UNIDADES.indexOf(prox) <= 9) out.push('e');
  }
  return out;
}

// Distância de Levenshtein: quantas letras é preciso trocar, inserir ou apagar para uma palavra virar outra.
// Ex.: levenshtein('nave', 'nava') = 1.
export function levenshtein(a, b) {
  if (a === b) return 0;
  const v = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let ant = v[0]; v[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = v[j];
      v[j] = Math.min(v[j] + 1, v[j - 1] + 1, ant + (a[i - 1] === b[j - 1] ? 0 : 1));
      ant = tmp;
    }
  }
  return v[b.length];
}

/* fuzzy: mesma quantidade de palavras; cada palavra com distância ≤ 1, e só em palavras de 4+ letras;
   aceita apenas se houver UM único melhor candidato */
// Busca "parecida": aceita no máximo 1 letra de diferença por palavra (e só em palavras de 4+ letras).
// Se dois comandos ficarem igualmente parecidos, não arrisca: devolve null.
function fuzzy(tokens, chaves) {
  let melhor = null, dMelhor = Infinity, empate = false;
  for (const chave of chaves) {
    const ks = chave.split(' ');
    if (ks.length !== tokens.length) continue;
    let soma = 0, ok = true;
    for (let i = 0; i < ks.length && ok; i++) {
      if (ks[i] === tokens[i]) continue;
      const d = levenshtein(ks[i], tokens[i]);
      if (d > 1 || ks[i].length < 4 || tokens[i].length < 3) ok = false; else soma += d;
    }
    if (!ok) continue;
    if (soma < dMelhor) { melhor = chave; dMelhor = soma; empate = false; }
    else if (soma === dMelhor) empate = true;
  }
  return melhor && !empate ? melhor : null;
}

/**
 * @param {string} texto  saída bruta do Vosk
 * @param {Map<string,string>} intencoes  de criarIntencoes()
 * @returns {string|null} chave canônica de `intencoes`
 */
// Função principal — veja o passo a passo no topo do arquivo.
export function normalizar(texto, intencoes) {
  let t = limpar(texto);
  t = digitosPorExtenso(t);
  t = t.map(p => VARIANTES[p] || p).filter(p => !PREENCHIMENTO.has(p));
  if (!t.length) return null;

  // 1ª palavra parecida com "nave" seguida de número/mapa/ajuda/menu → "nave" (procura a âncora mais cedo)
  for (let i = 0; i < t.length - 1; i++) {
    if (PARECE_NAVE.has(t[i]) && (PALAVRAS_NUMERO.has(t[i + 1]) || t[i + 1] === 'mapa' || t[i + 1] === 'ajuda' || t[i + 1] === 'menu')) { t[i] = 'nave'; break; }
  }
  t = inserirE(t);

  // corta lixo antes da primeira âncora
  const ini = t.findIndex(p => ANCORAS.has(p));
  if (ini < 0) return fuzzy(t.filter(p => p !== UNK), intencoes.keys());
  t = t.slice(ini);
  // trecho não entendido NO MEIO do comando ("nave [unk] cinco decola"): pode ser um "vinte e" perdido,
  // e aceitar daria a nave errada. Só vale [unk] antes de "nave" ou depois do comando.
  while (t.length && t[t.length - 1] === UNK) t.pop();
  if (t.includes(UNK)) return null;

  const frase = t.join(' ');
  if (intencoes.has(frase)) return frase;

  // corta lixo depois de uma frase completa (o corte não pode cair no meio de um número)
  for (let k = t.length - 1; k >= 1; k--) {
    const prox = t[k];
    if (prox === 'e' || PALAVRAS_NUMERO.has(prox)) continue;
    const pref = t.slice(0, k).join(' ');
    if (intencoes.has(pref)) return pref;
  }
  return fuzzy(t, intencoes.keys());
}
