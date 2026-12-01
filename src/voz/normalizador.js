/* src/voz/normalizador.js — texto livre (Vosk) → frase canônica de INTENCOES, ou null.
 * PURO e determinístico; testes em tests/normalizador.test.mjs.
 *
 * Ordem: minúsculas → sem acento/pontuação → separa dígitos → dígitos por extenso → variantes
 * → descarta palavras de preenchimento → corrige 1ª palavra ("nove 5" → "nave cinco")
 * → insere "e" ("vinte cinco") → corta lixo antes/depois → exato → fuzzy seguro → null.
 */
import { extenso, UNIDADES, DEZENAS } from '../comum/intencoes.js';

const VARIANTES = {
  catorze: 'quatorze', dezasseis: 'dezesseis', dezassete: 'dezessete', dezanove: 'dezenove',
  hum: 'um', uma: 'um', duas: 'dois', tresh: 'tres',
};
const PREENCHIMENTO = new Set(['a', 'o', 'as', 'os', 'na', 'no', 'da', 'do', 'de', 'para', 'pra', 'pro',
  'ir', 'vai', 'va', 'vamos', 'quero', 'numero', 'n', 'por', 'favor', 'ok', 'ah', 'eh', 'hm', 'hmm', 'ai']);
const PARECE_NAVE = new Set(['nave', 'nove', 'neve', 'navi', 'nav', 'naves', 'nava', 'nau', 'mave', 'nabe', 'naive', 'nevi']);
const PALAVRAS_NUMERO = new Set(['zero', ...UNIDADES.filter(Boolean), ...DEZENAS.filter(Boolean)]);
const ANCORAS = new Set(['nave', 'mapa']);

function limpar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\[unk\]/g, ' ')
    .replace(/(\d)([a-z])|([a-z])(\d)/g, '$1$3 $2$4')      // "nave14" → "nave 14"
    .replace(/[^a-z0-9 ]+/g, ' ')
    .trim().split(/\s+/).filter(Boolean);
}

function digitosPorExtenso(tokens) {
  return tokens.flatMap(t => /^\d+$/.test(t) ? (Number(t) === 0 ? 'zero' : (extenso(Number(t)) ?? t)).split(' ') : [t]);
}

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
export function normalizar(texto, intencoes) {
  let t = limpar(texto);
  t = digitosPorExtenso(t);
  t = t.map(p => VARIANTES[p] || p).filter(p => !PREENCHIMENTO.has(p));
  if (!t.length) return null;

  // 1ª palavra parecida com "nave" seguida de número/mapa → "nave" (procura a âncora mais cedo)
  for (let i = 0; i < t.length - 1; i++) {
    if (PARECE_NAVE.has(t[i]) && (PALAVRAS_NUMERO.has(t[i + 1]) || t[i + 1] === 'mapa')) { t[i] = 'nave'; break; }
  }
  t = inserirE(t);

  // corta lixo antes da primeira âncora
  const ini = t.findIndex(p => ANCORAS.has(p));
  if (ini < 0) return fuzzy(t, intencoes.keys());
  t = t.slice(ini);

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
