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
import { plano, planoInterrompido, CEDO_MS, estadoFinal, destinoValido, estadoAposClipe, ESTADO_INICIAL } from '../src/estado/maquina.js';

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

test('repouso: início, "nave mapa" e "nave planeta" tocam iniciar → fade → mapa e param no mapa', () => {
  for (const d of ['iniciar', 'mapa', 'reiniciar']) {
    assert.deepEqual(tipos(plano('repouso', d, o)), ['iniciar', '~', 'mapa']);
    assert.equal(estadoFinal('repouso', d, o), 'mapa');
  }
  for (const n of NAVES) { assert.deepEqual(tipos(plano('repouso', n, o)), ['iniciar', '|', n]); assert.equal(estadoFinal('repouso', n, o), n); }
});

test('planeta (iniciar): zero e mapa fazem fade ao mapa; naves com bordas; "nave planeta" volta ao planeta e segue ao mapa', () => {
  assert.deepEqual(tipos(plano('iniciar', 'iniciar', o)), ['~', 'mapa']);
  assert.deepEqual(tipos(plano('iniciar', 'mapa', o)), ['~', 'mapa']);
  for (const n of NAVES) assert.deepEqual(tipos(plano('iniciar', n, o)), ['|', n], n);
  assert.deepEqual(tipos(plano('iniciar', 'reiniciar', o)), ['iniciar-v', '~', 'iniciar', '~', 'mapa']);
  assert.equal(estadoFinal('iniciar', 'reiniciar', o), 'mapa');
});

test('mapa: nave X com bordas esmaecendo (sem partículas); "nave planeta" iniciar-v → fade → iniciar → fade → mapa; zero ignorado', () => {
  assert.deepEqual(tipos(plano('mapa', 'nave-05', o)), ['|', 'nave-05']);
  assert.deepEqual(tipos(plano('mapa', 'reiniciar', o)), ['iniciar-v', '~', 'iniciar', '~', 'mapa']);
  assert.equal(estadoFinal('mapa', 'reiniciar', o), 'mapa');
  assert.deepEqual(plano('mapa', 'iniciar', o), []);
  assert.deepEqual(plano('mapa', 'mapa', o), []);
});

test('nave: saída com partículas; nave → nave entra direto depois do retorno', () => {
  assert.deepEqual(tipos(plano('nave-02', 'mapa', o)), ['*', 'nave-02-v', '~', 'mapa']);
  assert.deepEqual(tipos(plano('nave-02', 'nave-05', o)), ['*', 'nave-02-v', 'nave-05']);
  assert.equal(estadoFinal('nave-02', 'nave-05', o), 'nave-05');
  assert.deepEqual(tipos(plano('nave-02', 'reiniciar', o)), ['*', 'nave-02-v', 'iniciar-v', '~', 'iniciar', '~', 'mapa']);
  assert.equal(estadoFinal('nave-02', 'reiniciar', o), 'mapa');
  assert.deepEqual(plano('nave-02', 'nave-02', o), []);
  assert.deepEqual(plano('nave-02', 'iniciar', o), []);
});

test('partículas só existem ao sair de uma nave', () => {
  for (const a of ['repouso', 'iniciar', 'mapa']) for (const d of DESTINOS)
    assert.ok(!plano(a, d, o).some(x => x.tipo === 'particulas'), `${a}→${d}`);
});

test('sem partículas quando desligadas', () => {
  assert.deepEqual(tipos(plano('nave-02', 'reiniciar', { ...o, particulas: false })), ['nave-02-v', 'iniciar-v', '~', 'iniciar', '~', 'mapa']);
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

// Comando dito no meio de uma sequência: não espera a sequência acabar.
test('comando no meio: voo de entrada de nave é cortado e sai com partículas', () => {
  const r = planoInterrompido('nave-05', 'nave-06', o, 4000);
  assert.equal(r.cortar, true);
  assert.deepEqual(tipos(r.passos), ['*', 'nave-05-v', 'nave-06']);
  assert.deepEqual(tipos(planoInterrompido('nave-05', 'mapa', o, 4000).passos), ['*', 'nave-05-v', '~', 'mapa']);
  assert.equal(planoInterrompido('nave-05', 'nave-05', o, 4000), null);          // repetir não reinicia
});

test('comando no meio: nave que mal começou conta como mapa', () => {
  const r = planoInterrompido('nave-05', 'nave-06', o, CEDO_MS - 1);
  assert.equal(r.cortar, true);
  assert.deepEqual(tipos(r.passos), ['|', 'nave-06']);
  assert.deepEqual(tipos(planoInterrompido('nave-05', 'mapa', o, 100).passos), ['~', 'mapa']);
});

test('comando no meio: planeta e mapa são cortados', () => {
  assert.deepEqual(tipos(planoInterrompido('iniciar', 'nave-03', o, 2000).passos), ['|', 'nave-03']);
  assert.equal(planoInterrompido('iniciar', 'nave-03', o, 2000).cortar, true);
  assert.deepEqual(tipos(planoInterrompido('mapa', 'nave-03', o, 500).passos), ['|', 'nave-03']);
  assert.deepEqual(tipos(planoInterrompido('mapa', 'reiniciar', o, 500).passos), ['iniciar-v', '~', 'iniciar', '~', 'mapa']);
});

test('comando no meio: voos de volta também são cortados (só o "nave planeta" espera)', () => {
  const r = planoInterrompido('nave-05-v', 'nave-09', o, 2000);
  assert.equal(r.cortar, true);
  assert.deepEqual(tipos(r.passos), ['|', 'nave-09']);
  assert.deepEqual(tipos(planoInterrompido('nave-05-v', 'mapa', o).passos), ['~', 'mapa']);
  assert.equal(planoInterrompido('nave-05-v', 'mapa', o).cortar, true);
  const r99 = planoInterrompido('nave-05-v', 'reiniciar', o);
  assert.equal(r99.cortar, false);
  assert.deepEqual(tipos(r99.passos), ['iniciar-v', '~', 'iniciar', '~', 'mapa']);
  assert.equal(planoInterrompido('nave-05-v', 'iniciar', o), null);
  assert.deepEqual(tipos(planoInterrompido('iniciar-v', 'mapa', o).passos), ['~', 'mapa']);
  assert.equal(planoInterrompido('iniciar-v', 'mapa', o).cortar, true);
  assert.deepEqual(tipos(planoInterrompido('iniciar-v', 'nave-02', o).passos), ['|', 'nave-02']);
});

test('comando no meio: todo plano novo usa vídeos que existem', () => {
  const CLIPES = ['iniciar', 'iniciar-v', 'mapa', ...NAVES, ...NAVES.map(n => n + '-v')];
  for (const c of CLIPES) for (const d of DESTINOS) for (const t of [0, 5000]) {
    const r = planoInterrompido(c, d, o, t);
    if (!r) continue;
    for (const x of clips(r.passos)) assert.ok(existsSync(new URL(`../videos/${x}.mp4`, import.meta.url)), `${c}→${d}: ${x}`);
    assert.ok(r.passos.length > 0);
  }
});
