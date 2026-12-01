/* src/voz/vad.worker.js — Silero VAD v5 (ONNX Runtime WASM, local). Worker de módulo.
 * Entrada:  { tipo:'iniciar', modelo, ort:{mjs,wasm}, cfg }  depois  { tipo:'quadro', amostras(512), fim }
 * Saída:    { tipo:'pronto' } | { tipo:'erro', msg } | { tipo:'fala-inicio', ini } | { tipo:'fala-fim', ini, fim }
 * ini/fim são contadores de amostras a 16 kHz (mesma base da captura).
 */
import * as ort from '../../lib/ort/ort.wasm.min.mjs';

const CONTEXTO = 64;
let sessao, estado, sr, contexto = new Float32Array(CONTEXTO), cfg;
let falando = false, iniFala = 0, msFala = 0, msSilencio = 0, ocupado = false;
const fila = [];

async function iniciar(m) {
  cfg = m.cfg;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: m.ort.mjs, wasm: m.ort.wasm };
  sessao = await ort.InferenceSession.create(m.modelo, { executionProviders: ['wasm'] });
  estado = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  sr = new ort.Tensor('int64', BigInt64Array.from([16000n]));
  postMessage({ tipo: 'pronto' });
}

async function processar(amostras, fim) {
  const entrada = new Float32Array(CONTEXTO + amostras.length);
  entrada.set(contexto, 0); entrada.set(amostras, CONTEXTO);
  contexto = amostras.slice(-CONTEXTO);
  const out = await sessao.run({ input: new ort.Tensor('float32', entrada, [1, entrada.length]), state: estado, sr });
  estado = out.stateN;
  const p = out.output.data[0];
  const ms = (amostras.length / 16000) * 1000;
  const ini = fim - amostras.length;

  if (!falando) {
    if (p >= cfg.LIMIAR) {
      if (msFala === 0) iniFala = ini;
      msFala += ms;
      if (msFala >= cfg.FALA_MIN_MS) { falando = true; msSilencio = 0; postMessage({ tipo: 'fala-inicio', ini: iniFala }); }
    } else if (p < cfg.LIMIAR_FIM) {
      msFala = 0;
    }
  } else {
    msSilencio = p < cfg.LIMIAR_FIM ? msSilencio + ms : 0;
    const dur = ((fim - iniFala) / 16000) * 1000;
    if (msSilencio >= cfg.SILENCIO_FINAL_MS || dur >= cfg.FALA_MAX_MS) {
      postMessage({ tipo: 'fala-fim', ini: iniFala, fim });
      falando = false; msFala = 0; msSilencio = 0;
    }
  }
}

async function drenar() {
  if (ocupado) return;
  ocupado = true;
  try {
    while (fila.length) {
      const q = fila.shift();
      if (fila.length > 30) fila.splice(0, fila.length - 30);   // atrasado demais: descarta (não acumula memória)
      await processar(q.amostras, q.fim);
    }
  } catch (e) {
    postMessage({ tipo: 'erro', msg: String(e && e.message || e) });
  } finally { ocupado = false; }
}

onmessage = async ({ data: m }) => {
  if (m.tipo === 'iniciar') {
    try { await iniciar(m); } catch (e) { postMessage({ tipo: 'erro', msg: String(e && e.message || e) }); }
  } else if (m.tipo === 'quadro' && sessao) {
    fila.push(m); drenar();
  }
};
