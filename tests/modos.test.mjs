/* ==========================================================================
 * ARQUIVO: tests/modos.test.mjs — testes dos 2 modos da tela inicial
 *
 * COMO RODAR: `node --test`. Confere que:
 *   - cada modo resolve a pasta de vídeos, o espelho, a escala e os efeitos certos;
 *   - o Holograma é completo (todas as naves) em qualquer aparelho;
 *   - com permitirNaves = false as naves não entram nas intenções nem na gramática do Vosk
 *     ("nave cinco decola" é ignorado; "nave mapa" e "nave sair" funcionam);
 *   - a máquina de estados recusa naves quando permitirNaves = false (segunda trava).
 * ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolverModo, configDoModo, listaModos } from '../src/comum/modos.js';
import { criarIntencoes, gramaticaVosk } from '../src/comum/intencoes.js';
import { normalizar } from '../src/voz/normalizador.js';
import { plano, planoInterrompido } from '../src/estado/maquina.js';

const CONFIG = createRequire(import.meta.url)('../config.js');
const N = CONFIG.TOTAL_NAVES;

test('os 2 modos existem, na ordem dos botões', () => {
  assert.deepEqual(listaModos(CONFIG), ['holograma', 'normal']);
});

test('a tela inicial tem um botão para cada modo, e nenhum outro', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.deepEqual([...html.matchAll(/data-modo="([^"]+)"/g)].map(m => m[1]), listaModos(CONFIG));
});

test('Holograma: completo e igual em qualquer aparelho; só a pasta dos vídeos muda', () => {
  const pc = resolverModo('holograma', CONFIG, { celular: false });
  const cel = resolverModo('holograma', CONFIG, { celular: true });
  assert.equal(pc.pastaVideos, CONFIG.PASTA_VIDEOS_ORIGINAL);
  assert.equal(cel.pastaVideos, CONFIG.PASTA_VIDEOS);
  for (const m of [pc, cel]) {
    assert.equal(m.espelhar, CONFIG.HOLOGRAMA.ESPELHAR);
    assert.equal(m.escala, CONFIG.HOLOGRAMA.ESCALA);
    assert.equal(m.usarMargem, true); assert.equal(m.usarVinheta, true);
    assert.equal(m.travarOrientacao, true);
    assert.equal(m.permitirNaves, true);
  }
});

test('todas as naves são chamadas por voz nos 2 modos, em qualquer aparelho', () => {
  for (const chave of listaModos(CONFIG)) for (const celular of [false, true]) {
    const m = resolverModo(chave, CONFIG, { celular });
    const destinos = [...criarIntencoes(N, { permitirNaves: m.permitirNaves }).values()];
    for (let n = 1; n <= N; n++) assert.ok(destinos.includes('nave-' + String(n).padStart(2, '0')), `${chave}: nave ${n}`);
  }
});

test('Normal: sem espelho, escala 1, sem margem/vinheta; pasta conforme o aparelho', () => {
  const pc = resolverModo('normal', CONFIG, { celular: false });
  const cel = resolverModo('normal', CONFIG, { celular: true });
  assert.equal(pc.pastaVideos, CONFIG.PASTA_VIDEOS_ORIGINAL);
  assert.equal(cel.pastaVideos, CONFIG.PASTA_VIDEOS);
  for (const m of [pc, cel]) {
    assert.equal(m.espelhar, 'nenhum'); assert.equal(m.girar, 0); assert.equal(m.escala, 1);
    assert.equal(m.bordaSuave, 0);
    assert.equal(m.usarMargem, false); assert.equal(m.usarVinheta, false);
    assert.equal(m.permitirNaves, true);
  }
});

test('modo desconhecido (ou de versão antiga) cai no padrão (Holograma)', () => {
  for (const k of ['xyz', 'holograma-notebook', 'holograma-celular']) assert.equal(resolverModo(k, CONFIG).chave, 'holograma');
});

test('configDoModo aplica o modo sem mexer no CONFIG original', () => {
  const C = configDoModo(CONFIG, resolverModo('normal', CONFIG, { celular: false }));
  assert.equal(C.HOLOGRAMA.ESPELHAR, 'nenhum');
  assert.equal(C.HOLOGRAMA.ESCALA, 1);
  assert.equal(C.HOLOGRAMA.MARGEM.ATIVO, false);
  assert.equal(C.HOLOGRAMA.VINHETA.ATIVO, false);
  assert.equal(C.QUIOSQUE.ORIENTACAO, null);
  assert.equal(C.PASTA_VIDEOS, CONFIG.PASTA_VIDEOS_ORIGINAL);
  assert.equal(C.listaVideos().length, 3 + 2 * N);
  assert.equal(CONFIG.HOLOGRAMA.ESPELHAR, 'vertical');            // original intacto
  assert.equal(CONFIG.PASTA_VIDEOS, 'videos/');
});

test('permitirNaves = false: intenções e gramática só com os comandos gerais', () => {
  const I = criarIntencoes(N, { permitirNaves: false });
  assert.deepEqual([...I.keys()].sort(), ['nave ajuda', 'nave mapa', 'nave menu', 'nave planeta', 'nave sair']);
  const g = gramaticaVosk(I);
  assert.ok(!g.some(f => f.includes('decola')), 'nenhuma frase de nave na gramática');
  assert.ok(g.includes('[unk]'));
});

test('permitirNaves = false: "nave cinco decola" é ignorado; "nave mapa" e "nave sair" funcionam', () => {
  const I = criarIntencoes(N, { permitirNaves: false });
  const destino = t => { const f = normalizar(t, I); return f ? I.get(f) : null; };
  for (const t of ['nave cinco decola', 'nave 5 decola', 'nave trinta e dois decola', 'nave um decola']) {
    assert.ok(!/^nave-/.test(destino(t) || ''), `"${t}" não pode ir para uma nave`);
  }
  assert.equal(destino('nave mapa'), 'mapa');
  assert.equal(destino('nave sair'), 'sair');
  assert.equal(destino('nave zero'), null);                       // retirado: o "nave mapa" inicia
  assert.equal(destino('nave planeta'), 'reiniciar');
  assert.equal(destino('nave ajuda'), 'ajuda');
  assert.equal(destino('nave menu'), 'menu');                     // volta ao menu nos 2 modos
});

test('máquina: permitirNaves = false recusa naves em todo estado', () => {
  const o = { totalNaves: N, permitirNaves: false };
  for (const atual of ['repouso', 'iniciar', 'mapa', 'nave-03']) {
    assert.deepEqual(plano(atual, 'nave-05', o), []);
  }
  assert.equal(planoInterrompido('mapa', 'nave-05', o, 0), null);
  assert.equal(planoInterrompido('nave-03-v', 'nave-05', o, 0), null);
  assert.notDeepEqual(plano('repouso', 'mapa', o), []);             // comandos gerais seguem valendo
  assert.notDeepEqual(plano('mapa', 'reiniciar', o), []);
});
