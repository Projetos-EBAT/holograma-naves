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

test('intenções: 32 naves + nave mapa + nave planeta + nave sair + nave ajuda + nave menu (sem nave zero)', () => {
  assert.equal(I.size, CONFIG.TOTAL_NAVES + 5);
  assert.equal(I.get('nave menu'), 'menu');
  assert.equal(I.get('nave ajuda'), 'ajuda');
  assert.equal(I.get('mapa'), undefined);                  // só "nave mapa"
  assert.equal(I.get('nave sair'), 'sair');
  assert.equal(I.get('nave planeta'), 'reiniciar');
  assert.equal(I.get('nave noventa e nove'), undefined);   // substituído por "nave planeta"
  assert.equal(I.has('nave zero'), false);
  assert.equal(I.get('nave tres decola'), 'nave-03');
  assert.equal(I.get('nave quatorze decola'), 'nave-14');
  assert.equal(I.get('nave trinta e dois decola'), 'nave-32');
  assert.equal(I.get('nave mapa'), 'mapa');
  assert.equal(I.get('nave cinco decola'), 'nave-05');
  assert.equal(I.get('nave cinco'), undefined);
  assert.equal(criarIntencoes(33).get('nave trinta e tres decola'), 'nave-33');
});

test('gramática do Vosk: grafias do modelo, variantes e [unk]', () => {
  const g = gramaticaVosk(I);
  for (const f of ['nave três decola', 'nave vinte e três decola', 'nave catorze decola', 'nave quatorze decola', 'nave dezasseis decola',
    'nave dezassete decola', 'nave dezanove decola', 'nave mapa', 'nave planeta', 'nave ajuda', 'nave menu', '[unk]'])
    assert.ok(g.includes(f), f);
  assert.ok(!g.includes('nave tres decola'), 'Vosk deve receber "três" com acento');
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

test('todo número 1..32 por extenso e em dígitos, sempre com "decola"', () => {
  for (let n = 1; n <= 32; n++) {
    const esperado = `nave ${extenso(n)} decola`;
    assert.equal(normalizar(`nave ${extenso(n)} decola`, I), esperado);
    assert.equal(normalizar(`Nave ${n} decola.`, I), esperado);
    assert.equal(I.get(normalizar(`nave ${pad(n)} decola`, I)), `nave-${pad(n)}`);
    assert.equal(normalizar(`nave ${extenso(n)}`, I), null, `sem decola: nave ${n}`);   // sem "decola" não vale
  }
});

test('número composto nunca vira o número simples do fim (25 ≠ 5, 22 e 32 ≠ 2)', () => {
  for (let n = 21; n <= 32; n++) {
    if (n % 10 === 0) continue;
    const r = I.get(normalizar(`nave ${extenso(n)} decola`, I));
    assert.equal(r, `nave-${pad(n)}`, String(n));
  }
  // "vinte e" perdido no meio ([unk]) não pode virar a nave do último número
  assert.equal(normalizar('nave [unk] cinco decola', I), null);
  assert.equal(normalizar('nave e cinco decola', I), null);
  assert.equal(normalizar('nave vinte e cinco', I), null);     // ainda sem o "decola": espera
});

const CASOS = [
  // variações típicas do Vosk
  ['nave cinco decola', 'nave cinco decola'], ['Nave cinco decola.', 'nave cinco decola'], ['NAVE CINCO DECOLA!', 'nave cinco decola'],
  ['nave três decola', 'nave tres decola'], ['nave tres decola', 'nave tres decola'], ['Nave 3 decola', 'nave tres decola'],
  ['nave catorze decola', 'nave quatorze decola'], ['nave quatorze decola', 'nave quatorze decola'], ['Nave 14 decola.', 'nave quatorze decola'],
  ['nave dezasseis decola', 'nave dezesseis decola'], ['nave dezassete decola', 'nave dezessete decola'], ['nave dezanove decola', 'nave dezenove decola'],
  ['nave vinte e cinco decola', 'nave vinte e cinco decola'], ['nave vinte cinco decola', 'nave vinte e cinco decola'],
  ['Nave vinte-e-cinco decola', 'nave vinte e cinco decola'], ['nave 25 decola', 'nave vinte e cinco decola'], ['nave25 decola', 'nave vinte e cinco decola'],
  ['nave trinta e dois decola', 'nave trinta e dois decola'], ['nave trinta dois decola', 'nave trinta e dois decola'], ['Nave 32 decola', 'nave trinta e dois decola'],
  ['nave vinte decola', 'nave vinte decola'], ['nave trinta decola', 'nave trinta decola'], ['nave dez decola', 'nave dez decola'],
  ['nave uma decola', 'nave um decola'], ['nave duas decola', 'nave dois decola'], ['nave 1 decola', 'nave um decola'], ['nave 01 decola', 'nave um decola'],
  ['nave cinco decolar', 'nave cinco decola'], ['nave cinco decole', 'nave cinco decola'],
  // sem "decola" a nave não vale
  ['nave cinco', null], ['nave vinte e cinco', null], ['nave 25', null], ['nave dois', null],
  // "nave" ouvido errado
  ['nove cinco decola', 'nave cinco decola'], ['nove 5 decola', 'nave cinco decola'], ['neve dois decola', 'nave dois decola'],
  ['navi sete decola', 'nave sete decola'], ['nav oito decola', 'nave oito decola'], ['naves doze decola', 'nave doze decola'],
  ['nove nove decola', 'nave nove decola'], ['nave nove decola', 'nave nove decola'],
  ['nove mapa', 'nave mapa'], ['nove vinte e um decola', 'nave vinte e um decola'],
  // mapa
  ['nave mapa', 'nave mapa'], ['Nave mapa.', 'nave mapa'], ['a nave mapa', 'nave mapa'], ['nave mapa por favor', 'nave mapa'],
  ['mapa', null], ['Mapa.', null], ['o mapa', null], ['vai para o mapa', null],
  // comandos gerais não usam "decola" (se vier, é tolerado)
  ['nave zero', null], ['Nave 0', null], ['nave 00', null], ['nove zero', null], ['nave zero decola', null],   // "nave zero" retirado
  ['nave planeta', 'nave planeta'], ['Nave planeta.', 'nave planeta'], ['[unk] nave planeta', 'nave planeta'],
  ['nave noventa e nove', null], ['Nave 99.', null], ['planeta', null],
  // ajuda
  ['nave ajuda', 'nave ajuda'], ['Nave ajuda.', 'nave ajuda'], ['[unk] nave ajuda', 'nave ajuda'], ['nove ajuda', 'nave ajuda'],
  ['nave ajuda por favor', 'nave ajuda'], ['ajuda', null], ['nave ajudas', 'nave ajuda'],
  // menu
  ['nave menu', 'nave menu'], ['Nave menu.', 'nave menu'], ['nove menu', 'nave menu'], ['menu', null], ['nave menus', 'nave menu'],
  ['iniciar', null], ['início', null], ['voltar', null], ['nave noventa', null], ['nave 98', null],
  // preenchimento antes e depois
  ['a nave cinco decola', 'nave cinco decola'], ['quero a nave seis decola', 'nave seis decola'], ['vamos pra nave sete decola', 'nave sete decola'],
  ['nave número oito decola', 'nave oito decola'], ['nave numero 8 decola', 'nave oito decola'], ['olá nave dois decola', 'nave dois decola'],
  ['nave dois decola obrigado', 'nave dois decola'], ['nave dois decola por favor', 'nave dois decola'], ['[unk] nave onze decola', 'nave onze decola'],
  ['nave onze decola [unk]', 'nave onze decola'], ['  nave   treze   decola ', 'nave treze decola'],
  ['nave onze [unk] decola', null],
  // fuzzy seguro
  ['nave sinco decola', 'nave cinco decola'], ['nave doiz decola', 'nave dois decola'], ['nave quatru decola', 'nave quatro decola'],
  ['nave dezoitu decola', 'nave dezoito decola'], ['nave onse decola', 'nave onze decola'], ['nave quinse decola', 'nave quinze decola'],
  ['nave sei decola', 'nave seis decola'], ['nave mapas', 'nave mapa'], ['nave zeru', null],
  // deve ser recusado (null)
  ['', null], ['   ', null], ['[unk]', null], [null, null], [undefined, null],
  ['nave', null], ['cinco', null], ['zero', null], ['decola', null], ['nave decola', null], ['nave 33 decola', null],
  ['nave trinta e três decola', null], ['nave quarenta decola', null], ['nave 97 decola', null],
  ['obrigado', null], ['Obrigado.', null], ['Legendas pela comunidade Amara.org', null],
  ['tchau', null], ['música', null], ['nave vinte e decola', null], ['nave treis decola', 'nave tres decola'],
  ['nave sete oito decola', null],   // dois números: ambíguo, recusa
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
  assert.equal(normalizar('nave seis decola', I), 'nave seis decola');
  assert.equal(normalizar('sair', I), null);
});

test('com o "decola", nenhum comando é prefixo enganoso de outro (todos podem ser aceitos pela parcial)', () => {
  const g = gramaticaVosk(I);
  assert.deepEqual(frasesComParecido(g), []);
  // a função continua detectando quando a lista tem frases parecidas
  assert.deepEqual(frasesComParecido(['nave tres', 'nave treze']).sort(), ['nave tres', 'nave treze']);
});
