/* ==========================================================================
 * ARQUIVO: tests/ajuda.test.mjs — testes do texto da tela de ajuda ("nave ajuda")
 *
 * COMO RODAR: `node --test`.
 * Confere que a tela de ajuda lista exatamente os comandos que valem em cada modo.
 * ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { textoAjuda, NOMES_MODOS, DICA_AJUDA } from '../src/comum/ajuda.js';
import { criarIntencoes } from '../src/comum/intencoes.js';
import { resolverModo } from '../src/comum/modos.js';

const CONFIG = createRequire(import.meta.url)('../config.js');
const N = CONFIG.TOTAL_NAVES;

test('cada modo tem nome na tela de ajuda', () => {
  for (const chave of Object.keys(CONFIG.MODOS)) assert.ok(NOMES_MODOS[chave], chave);
});

test('a ajuda de cada modo cita todos os comandos gerais que valem nele, e as naves só onde valem', () => {
  for (const chave of Object.keys(CONFIG.MODOS)) {
    const modo = resolverModo(chave, CONFIG);
    const t = textoAjuda({ modo: chave, permitirNaves: modo.permitirNaves, totalNaves: N });
    const frases = t.comandos.map(c => c.frase);
    const I = criarIntencoes(N, { permitirNaves: modo.permitirNaves });
    for (const f of I.keys()) if (!f.endsWith(' decola')) assert.ok(frases.includes(f), `${chave}: falta "${f}"`);
    const temNaves = frases.some(f => f.includes('decola'));
    assert.equal(temNaves, modo.permitirNaves, `${chave}: naves na ajuda`);
    assert.ok(t.subtitulo.includes(NOMES_MODOS[chave]));
    for (const c of t.comandos) assert.ok(c.descricao.length > 0);
  }
});

test('a ajuda explica "nave (número) decola" até "trinta e dois"; com permitirNaves = false, não oferece naves', () => {
  const sem = textoAjuda({ modo: 'holograma', permitirNaves: false, totalNaves: N });
  assert.ok(!sem.comandos.some(c => /decola/.test(c.frase)));
  const com = textoAjuda({ modo: 'holograma', permitirNaves: true, totalNaves: N });
  assert.ok(com.comandos.some(c => c.frase === 'nave (número) decola' && c.descricao.includes('"trinta e dois"')));
});

test('texto fixo do canto', () => {
  assert.equal(DICA_AJUDA, 'Dúvidas? fale "nave ajuda"');
});
