/* ==========================================================================
 * ARQUIVO: src/voz/vad.worker.js — detector de fala (Silero VAD), rodando em outra thread
 *
 * PARA QUE SERVE
 *   Recebe blocos de áudio de 32 ms e calcula a probabilidade (0 a 1) de haver voz humana neles,
 *   usando a rede neural Silero VAD (arquivo model/silero_vad_v5.onnx) no ONNX Runtime.
 *   Avisa a página quando a fala começa e termina; isso abaixa e volta a trilha sonora.
 *   Não reconhece palavras (quem faz isso é o Vosk).
 *
 * MENSAGENS
 *   entra: { tipo:'iniciar', modelo, ort, cfg }  e depois  { tipo:'quadro', amostras, fim }
 *   sai:   { tipo:'pronto' } | { tipo:'erro' } | { tipo:'fala-inicio' } | { tipo:'fala-fim' }
 *
 * AJUSTES (config.js → VOZ.VAD): LIMIAR (começar), LIMIAR_FIM (silêncio), FALA_MIN_MS, SILENCIO_FINAL_MS.
 * ========================================================================== */
import * as ort from '../../lib/ort/ort.wasm.min.mjs';

// A rede precisa dos últimos 64 valores do bloco anterior como contexto.
const CONTEXTO = 64;
let sessao, estado, sr, contexto = new Float32Array(CONTEXTO), cfg;
let falando = false, iniFala = 0, msFala = 0, msSilencio = 0, ocupado = false;
const fila = [];

// Carrega o modelo de rede neural e prepara o estado interno dela.
async function iniciar(m) {
  cfg = m.cfg;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: m.ort.mjs, wasm: m.ort.wasm };
  sessao = await ort.InferenceSession.create(m.modelo, { executionProviders: ['wasm'] });
  estado = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  sr = new ort.Tensor('int64', BigInt64Array.from([16000n]));
  // AQUECIMENTO: as primeiras rodadas da rede são bem mais lentas (o navegador ainda está otimizando o
  // código). Sem isso, no celular o VAD atrasava justamente no primeiro comando ("nave mapa").
  // Roda algumas vezes com silêncio ainda na tela de carregamento e depois zera o estado da rede.
  const silencio = new Float32Array(CONTEXTO + 512);
  for (let i = 0; i < 5; i++) {
    const out = await sessao.run({ input: new ort.Tensor('float32', silencio, [1, silencio.length]), state: estado, sr });
    estado = out.stateN;
  }
  estado = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  postMessage({ tipo: 'pronto' });
}

// Roda a rede num bloco e aplica a regra: fala longa o bastante → 'fala-inicio';
// silêncio longo o bastante (ou fala longa demais) → 'fala-fim'.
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

// Processa a fila de blocos um por vez; se acumular demais (celular lento), descarta os mais velhos.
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

// Recebe as mensagens da página (voz.js).
onmessage = async ({ data: m }) => {
  if (m.tipo === 'iniciar') {
    try { await iniciar(m); } catch (e) { postMessage({ tipo: 'erro', msg: String(e && e.message || e) }); }
  } else if (m.tipo === 'quadro' && sessao) {
    fila.push(m); drenar();
  }
};
