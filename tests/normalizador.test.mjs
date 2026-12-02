/* ==========================================================================
 * ARQUIVO: tests/normalizador.test.mjs — testes automáticos do normalizador de voz
 *
 * COMO RODAR: `node --test`.
 * Cada caso confere que um texto "como o Vosk ouviria" vira o comando certo (ou é recusado).
 * Ao criar um comando novo, acrescente aqui exemplos de como as pessoas podem falar.
 * ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { criarIntencoes, gramaticaVosk, extenso, frasesComParecido } from '../src/comum/intencoes.js';
import { normalizar } from '../src/voz/normalizador.js';

const CONFIG = createRequire(import.meta.url)('../config.js');
const I = criarIntencoes(CONFIG.TOTAL_NAVES);
const pad = n => String(n).padStart(2, '0');

test('intenções: 32 naves + nave mapa + nave zero + nave planeta + nave sair', () => {
  assert.equal(I.size, CONFIG.TOTAL_NAVES + 4);
  assert.equal(I.get('mapa'), undefined);                  // só "nave mapa"
  assert.equal(I.get('nave sair'), 'sair');
  assert.equal(I.get('nave planeta'), 'reiniciar');
  assert.equal(I.get('nave noventa e nove'), undefined);   // substituído por "nave planeta"
  assert.equal(I.get('nave zero'), 'iniciar');
  assert.equal(I.get('nave tres'), 'nave-03');
  assert.equal(I.get('nave quatorze'), 'nave-14');
  assert.equal(I.get('nave trinta e dois'), 'nave-32');
  assert.equal(I.get('nave mapa'), 'mapa');
  assert.equal(criarIntencoes(33).get('nave trinta e tres'), 'nave-33');
});

test('gramática do Vosk: grafias do modelo, variantes e [unk]', () => {
  const g = gramaticaVosk(I);
  for (const f of ['nave três', 'nave vinte e três', 'nave catorze', 'nave quatorze', 'nave dezasseis',
    'nave dezassete', 'nave dezanove', 'nave mapa', 'nave zero', 'nave planeta', '[unk]'])
    assert.ok(g.includes(f), f);
  assert.ok(!g.includes('nave tres'), 'Vosk deve receber "três" com acento');
  for (const f of ['iniciar', 'início', 'voltar', 'nave noventa e nove', 'mapa']) assert.ok(!g.includes(f), f);
  assert.equal(new Set(g).size, g.length);
});

test('extenso', () => {
  assert.equal(extenso(1), 'um'); assert.equal(extenso(14), 'quatorze');
  assert.equal(extenso(20), 'vinte'); assert.equal(extenso(25), 'vinte e cinco');
  assert.equal(extenso(0), null); assert.equal(extenso(100), null);
});

test('toda frase da gramática do Vosk normaliza para uma intenção', () => {
  for (const f of gramaticaVosk(I)) {
    if (f === '[unk]') continue;
    assert.ok(I.has(normalizar(f, I)), f);
  }
});

test('todo número 1..32 por extenso e em dígitos', () => {
  for (let n = 1; n <= 32; n++) {
    const esperado = `nave ${extenso(n)}`;
    assert.equal(normalizar(`nave ${extenso(n)}`, I), esperado);
    assert.equal(normalizar(`Nave ${n}.`, I), esperado);
    assert.equal(I.get(normalizar(`nave ${pad(n)}`, I)), `nave-${pad(n)}`);
  }
});

const CASOS = [
  // variações típicas do Vosk
  ['nave cinco', 'nave cinco'], ['Nave cinco.', 'nave cinco'], ['NAVE CINCO!', 'nave cinco'],
  ['nave três', 'nave tres'], ['nave tres', 'nave tres'], ['Nave 3', 'nave tres'],
  ['nave catorze', 'nave quatorze'], ['nave quatorze', 'nave quatorze'], ['Nave 14.', 'nave quatorze'],
  ['nave dezasseis', 'nave dezesseis'], ['nave dezassete', 'nave dezessete'], ['nave dezanove', 'nave dezenove'],
  ['nave vinte e cinco', 'nave vinte e cinco'], ['nave vinte cinco', 'nave vinte e cinco'],
  ['Nave vinte-e-cinco', 'nave vinte e cinco'], ['nave 25', 'nave vinte e cinco'], ['nave25', 'nave vinte e cinco'],
  ['nave trinta e dois', 'nave trinta e dois'], ['nave trinta dois', 'nave trinta e dois'], ['Nave 32', 'nave trinta e dois'],
  ['nave vinte', 'nave vinte'], ['nave trinta', 'nave trinta'], ['nave dez', 'nave dez'],
  ['nave uma', 'nave um'], ['nave duas', 'nave dois'], ['nave 1', 'nave um'], ['nave 01', 'nave um'],
  // "nave" ouvido errado
  ['nove cinco', 'nave cinco'], ['nove 5', 'nave cinco'], ['neve dois', 'nave dois'], ['navi sete', 'nave sete'],
  ['nav oito', 'nave oito'], ['naves doze', 'nave doze'], ['nove nove', 'nave nove'], ['nave nove', 'nave nove'],
  ['nove mapa', 'nave mapa'], ['nove vinte e um', 'nave vinte e um'],
  // mapa
  ['nave mapa', 'nave mapa'], ['Nave mapa.', 'nave mapa'], ['a nave mapa', 'nave mapa'], ['nave mapa por favor', 'nave mapa'],
  ['mapa', null], ['Mapa.', null], ['o mapa', null], ['vai para o mapa', null],
  // nave zero / nave planeta (iniciar, início, voltar e "nave noventa e nove" não são mais comandos)
  ['nave zero', 'nave zero'], ['Nave 0', 'nave zero'], ['nave 00', 'nave zero'], ['nove zero', 'nave zero'],
  ['nave planeta', 'nave planeta'], ['Nave planeta.', 'nave planeta'], ['[unk] nave planeta', 'nave planeta'],
  ['nave noventa e nove', null], ['Nave 99.', null], ['planeta', null],
  ['iniciar', null], ['início', null], ['voltar', null], ['nave noventa', null], ['nave 98', null],
  // preenchimento antes e depois
  ['a nave cinco', 'nave cinco'], ['quero a nave seis', 'nave seis'], ['vamos pra nave sete', 'nave sete'],
  ['nave número oito', 'nave oito'], ['nave numero 8', 'nave oito'], ['olá nave dois', 'nave dois'],
  ['nave dois obrigado', 'nave dois'], ['nave dois por favor', 'nave dois'], ['[unk] nave onze', 'nave onze'],
  ['nave onze [unk]', 'nave onze'], ['  nave   treze  ', 'nave treze'],
  // fuzzy seguro
  ['nave sinco', 'nave cinco'], ['nave doiz', 'nave dois'], ['nave quatro', 'nave quatro'], ['nave quatru', 'nave quatro'],
  ['nave dezoitu', 'nave dezoito'], ['nave onse', 'nave onze'], ['nave quinse', 'nave quinze'],
  ['nave sei', 'nave seis'], ['nave mapas', 'nave mapa'], ['nave zeru', 'nave zero'],
  // deve ser recusado (null)
  ['', null], ['   ', null], ['[unk]', null], [null, null], [undefined, null],
  ['nave', null], ['cinco', null], ['zero', null], ['nave 33', null],
  ['nave trinta e três', null], ['nave quarenta', null], ['nave 97', null],
  ['obrigado', null], ['Obrigado.', null], ['Legendas pela comunidade Amara.org', null],
  ['tchau', null], ['música', null], ['nave vinte e', null], ['nave treis', 'nave tres'],
  ['nave sete oito', null],   // dois números: ambíguo, recusa
];

test(`tabela de ${CASOS.length} frases`, () => {
  const falhas = [];
  for (const [entrada, esperado] of CASOS) {
    const obtido = normalizar(entrada, I);
    if (obtido !== esperado) falhas.push(`${JSON.stringify(entrada)} → ${obtido} (esperado ${esperado})`);
  }
  assert.deepEqual(falhas, []);
});

test('saída é sempre chave de INTENCOES ou null', () => {
  for (const [entrada] of CASOS) {
    const r = normalizar(entrada, I);
    assert.ok(r === null || I.has(r), String(entrada));
  }
});

test('"nave sair" é reconhecido e não se confunde com "nave seis"', () => {
  assert.equal(normalizar('nave sair', I), 'nave sair');
  assert.equal(normalizar('[unk] nave sair', I), 'nave sair');
  assert.equal(normalizar('nave seis', I), 'nave seis');
  assert.equal(normalizar('sair', I), null);
});

test('comandos parecidos ("nave três" × "nave treze") esperam o resultado final da voz', () => {
  const parecidos = frasesComParecido(gramaticaVosk(I));
  for (const f of ['nave dez', 'nave três', 'nave quatro', 'nave treze', 'nave dezoito'])
    assert.ok(parecidos.includes(f), f);
  // estes continuam rápidos (aceitos já pela parcial); "nave nove" ficou rápido de novo sem o 99
  for (const f of ['nave zero', 'nave nove', 'nave cinco', 'nave um', 'nave sair', 'nave planeta', 'nave mapa', 'nave vinte e três'])
    assert.ok(!parecidos.includes(f), f);
});
