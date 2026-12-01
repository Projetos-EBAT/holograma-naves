/* ==========================================================================
 * ARQUIVO: tests/maquina.test.mjs — testes automáticos das regras de navegação
 *
 * COMO RODAR: na pasta do projeto, `node --test` (precisa do Node.js instalado).
 * Cada test(...) confere um caso: "estando em X e pedindo Y, o plano tem que ser Z".
 * tipos() escreve o plano de forma curta: nome do vídeo, '*' = partículas, '~' = fade, '|' = bordas.
 * Mudou uma regra em src/estado/maquina.js? Atualize o teste correspondente aqui.
 * O último teste confere que todo vídeo usado em algum plano existe de verdade na pasta videos/.
 * ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { plano, estadoFinal, destinoValido, estadoAposClipe, ESTADO_INICIAL } from '../src/estado/maquina.js';

const CONFIG = createRequire(import.meta.url)('../config.js');
const N = CONFIG.TOTAL_NAVES;
const pad = n => String(n).padStart(2, '0');
const NAVES = Array.from({ length: N }, (_, i) => `nave-${pad(i + 1)}`);
const ESTADOS = ['repouso', 'iniciar', 'mapa', ...NAVES];
const DESTINOS = ['iniciar', 'reiniciar', 'mapa', ...NAVES];
const clips = p => p.filter(x => x.tipo === 'clip').map(x => x.clip);
const tipos = p => p.map(x => x.tipo === 'clip' ? x.clip : ({ fade: '~', bordas: '|' }[x.tipo] ?? '*'));
const o = { totalNaves: N };

test('estado inicial é repouso', () => assert.equal(ESTADO_INICIAL, 'repouso'));

test('repouso: "nave zero" e "mapa" tocam iniciar → fade → mapa e param no mapa; 99 toca iniciar', () => {
  for (const d of ['iniciar', 'mapa']) {
    assert.deepEqual(tipos(plano('repouso', d, o)), ['iniciar', '~', 'mapa']);
    assert.equal(estadoFinal('repouso', d, o), 'mapa');
  }
  assert.deepEqual(tipos(plano('repouso', 'reiniciar', o)), ['iniciar']);
  for (const n of NAVES) { assert.deepEqual(tipos(plano('repouso', n, o)), ['iniciar', '|', n]); assert.equal(estadoFinal('repouso', n, o), n); }
});

test('planeta (iniciar): zero e mapa fazem fade ao mapa; naves com bordas; 99 iniciar-v → fade → iniciar', () => {
  assert.deepEqual(tipos(plano('iniciar', 'iniciar', o)), ['~', 'mapa']);
  assert.deepEqual(tipos(plano('iniciar', 'mapa', o)), ['~', 'mapa']);
  for (const n of NAVES) assert.deepEqual(tipos(plano('iniciar', n, o)), ['|', n], n);
  assert.deepEqual(tipos(plano('iniciar', 'reiniciar', o)), ['iniciar-v', '~', 'iniciar']);
  assert.equal(estadoFinal('iniciar', 'reiniciar', o), 'iniciar');
});

test('mapa: nave X com bordas esmaecendo (sem partículas); 99 iniciar-v → fade → iniciar; zero ignorado', () => {
  assert.deepEqual(tipos(plano('mapa', 'nave-05', o)), ['|', 'nave-05']);
  assert.deepEqual(tipos(plano('mapa', 'reiniciar', o)), ['iniciar-v', '~', 'iniciar']);
  assert.deepEqual(plano('mapa', 'iniciar', o), []);
  assert.deepEqual(plano('mapa', 'mapa', o), []);
});

test('nave: saída com partículas; nave → nave entra direto depois do retorno', () => {
  assert.deepEqual(tipos(plano('nave-02', 'mapa', o)), ['*', 'nave-02-v', '~', 'mapa']);
  assert.deepEqual(tipos(plano('nave-02', 'nave-05', o)), ['*', 'nave-02-v', 'nave-05']);
  assert.equal(estadoFinal('nave-02', 'nave-05', o), 'nave-05');
  assert.deepEqual(tipos(plano('nave-02', 'reiniciar', o)), ['*', 'nave-02-v', 'iniciar-v', '~', 'iniciar']);
  assert.deepEqual(plano('nave-02', 'nave-02', o), []);
  assert.deepEqual(plano('nave-02', 'iniciar', o), []);
});

test('partículas só existem ao sair de uma nave', () => {
  for (const a of ['repouso', 'iniciar', 'mapa']) for (const d of DESTINOS)
    assert.ok(!plano(a, d, o).some(x => x.tipo === 'particulas'), `${a}→${d}`);
});

test('sem partículas quando desligadas', () => {
  assert.deepEqual(tipos(plano('nave-02', 'reiniciar', { ...o, particulas: false })), ['nave-02-v', 'iniciar-v', '~', 'iniciar']);
});

test('destinos inválidos são ignorados', () => {
  for (const d of ['nave-00', `nave-${pad(N + 1)}`, 'nave-5', 'nave-05-v', 'iniciar-v', '', undefined, 'MAPA'])
    assert.deepEqual(plano('mapa', d, o), [], String(d));
  assert.equal(destinoValido('nave-33', 33), true);
  assert.equal(destinoValido('nave-33', 32), false);
});

test('todos os pares: termina em clipe, estado final coerente, todo clipe existe em videos/', () => {
  const pasta = new URL('../videos/', import.meta.url);
  for (const a of ESTADOS) for (const d of DESTINOS) {
    const p = plano(a, d, o);
    if (!p.length) continue;
    assert.equal(p.at(-1).tipo, 'clip', `${a}→${d}`);
    for (const c of clips(p)) assert.ok(existsSync(new URL(`${c}.mp4`, pasta)), `falta ${c}.mp4`);
    assert.ok(estadoFinal(a, d, o), `${a}→${d}`);
  }
});

test('estadoAposClipe', () => {
  assert.equal(estadoAposClipe('iniciar'), 'iniciar');
  assert.equal(estadoAposClipe('iniciar-v'), null);
  assert.equal(estadoAposClipe('mapa'), 'mapa');
  assert.equal(estadoAposClipe('nave-07'), 'nave-07');
  assert.equal(estadoAposClipe('nave-07-v'), null);
});
