/* ==========================================================================
 * ARQUIVO: tests/aparelho.test.mjs — testes da detecção do aparelho (src/pwa/quiosque.js)
 *
 * COMO RODAR: `node --test`. Confere que celular, tablet e TV são reconhecidos (e usam os vídeos 720p) e
 * que notebook/PC não é confundido com eles. O navegador é simulado (navigator, screen e matchMedia).
 * ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectarCelular, detectarTV } from '../src/pwa/quiosque.js';

function simular({ ua, toque = 0, dedo = false, tela = [1920, 1080], mobile }) {
  const por = (nome, value) => Object.defineProperty(globalThis, nome, { value, configurable: true, writable: true });
  por('navigator', { userAgent: ua, maxTouchPoints: toque, userAgentData: mobile === undefined ? undefined : { mobile } });
  por('screen', { width: tela[0], height: tela[1] });
  por('matchMedia', q => ({ matches: q === '(pointer: coarse)' && dedo }));
  return { celular: detectarCelular(), tv: detectarTV() };
}
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0';

test('celular e tablet', () => {
  const casos = {
    'celular Android': { ua: `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Mobile Safari/537.36`, toque: 5, dedo: true, tela: [412, 915], mobile: true },
    'iPhone': { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1', toque: 5, dedo: true, tela: [390, 844] },
    'tablet Android': { ua: `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Safari/537.36`, toque: 5, dedo: true, tela: [800, 1280], mobile: false },
    'tablet Android grande em "site para computador"': { ua: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36`, toque: 5, dedo: true, tela: [924, 1480], mobile: false },
    'iPad (se diz Macintosh)': { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15', toque: 5, dedo: true, tela: [1032, 1376] },
  };
  for (const [nome, c] of Object.entries(casos)) assert.deepEqual(simular(c), { celular: true, tv: false }, nome);
});

test('TV', () => {
  const casos = {
    'Samsung': 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) 94.0.4606.31/7.0 TV Safari/537.36',
    'LG': `Mozilla/5.0 (Web0S; Linux/SmartTV) ${CHROME} Safari/537.36 WebAppManager`,
    'Sony (Android TV)': `Mozilla/5.0 (Linux; Android 10; BRAVIA 4K UR2) ${CHROME} Safari/537.36`,
    'Fire TV': `Mozilla/5.0 (Linux; Android 9; AFTMM) ${CHROME} Safari/537.36`,
  };
  for (const [nome, ua] of Object.entries(casos)) assert.equal(simular({ ua }).tv, true, nome);
});

test('notebook e PC não são confundidos com celular, tablet ou TV', () => {
  const casos = {
    'Windows': { ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36`, tela: [1366, 768], mobile: false },
    'notebook Windows com tela de toque': { ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36`, toque: 10, tela: [1366, 768], mobile: false },
    'totem de toque Full HD': { ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36`, toque: 10, dedo: true, mobile: false },
    'Mac': { ua: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME} Safari/537.36`, tela: [1440, 900], mobile: false },
    'Linux (Zorin)': { ua: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36`, mobile: false },
  };
  for (const [nome, c] of Object.entries(casos)) assert.deepEqual(simular(c), { celular: false, tv: false }, nome);
});
