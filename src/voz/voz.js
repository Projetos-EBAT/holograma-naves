/* ==========================================================================
 * ARQUIVO: src/voz/voz.js — o "ouvido" do app
 *
 * CAMINHO DO SOM
 *   microfone ─► captura.worklet.js (reduz para 16 kHz) ─┬─► Vosk (reconhece as palavras)
 *                                                          └─► Silero VAD (só detecta SE há fala)
 *   - O Vosk recebe uma "gramática fechada": a lista de comandos. Ele devolve o texto ouvido e a
 *     confiança (0 a 1) de cada palavra. Resultados com confiança baixa ou com [unk] são descartados.
 *   - O VAD (vad.worker.js) não entende palavras; ele só avisa "começou/parou de falar", e isso
 *     é usado para abaixar a trilha sonora.
 *   - Todo texto aceito passa pelo normalizador e sai por onTexto(frase) para o main.js.
 *
 * USO
 *   const voz = criarVoz({ config, gramatica, normalizar })
 *   voz.iniciar({ onTexto, onFala, audioContext })   (depois do toque na tela)
 *   voz.reiniciar() (usado pelo vigia), voz.parar(), voz.saude()
 *
 * NA OFICINA
 *   - O app ignora comandos certos? Diminua VOZ.VOSK_CONF_MIN no config.js (ex.: 0.45 → 0.40).
 *   - Aceita coisas que ninguém disse? Aumente (ex.: 0.45 → 0.55).
 *   - Abra o console (F12): cada resultado aparece como "[voz] vosk aceito/descartado ...".
 * ========================================================================== */
// Transforma um caminho relativo em endereço completo (necessário para o Vosk no GitHub Pages).
const URL_ABS = rel => new URL(rel, document.baseURI).href;

export function criarVoz({ config, gramatica, normalizar, log = console }) {
  const V = config.VOZ;
  const TAXA = 16000;
  // est = estado da voz, para o diagnóstico saude(). blocoVosk = áudio acumulado antes de enviar ao Vosk.
  const est = { vosk: 'parado', vad: 'parado', ultimoAudio: 0, segmentos: 0, aceitos: 0 };

  let onTexto = () => {};
  let onFala = () => {};               // (falando: boolean) — usado para abaixar a trilha sonora
  let ac = null, stream = null, fonte = null, no = null;
  let modeloVosk = null, rec = null, vad = null;

  let blocoVosk = new Float32Array(V.VOSK_BLOCO), posVosk = 0;
  let segAtual = 0;                    // segmentos de fala detectados pelo VAD

  // Normaliza o texto e, se virou um comando válido, entrega ao app (onTexto).
  function entregar(textoBruto, meta) {
    const frase = normalizar(textoBruto);
    if (!frase) { log.log(`[voz] ${meta.fonte} descartado: "${textoBruto}"`); return false; }
    est.aceitos++;
    log.log(`[voz] ${meta.fonte} aceito: "${textoBruto}" → ${frase} (conf ${meta.conf.toFixed(2)}, seg ${meta.segId})`);
    try { onTexto(frase, meta); } catch (e) { log.error('[voz] onTexto falhou', e); }
    return true;
  }

  /* ---------- Vosk ---------- */
  // O Vosk às vezes entrega um comando em dois pedaços ("nave" … "vinte e quatro"): um pedaço que sozinho
  // não forma comando fica guardado por VOSK_JUNTAR_MS e é juntado ao seguinte.
  // pedaço guardado: parte de um comando que o Vosk entregou separada ("nave" ... "cinco").
  let pedaco = '', pedacoEm = 0;
  function aoResultadoVosk(m) {
    const r = m && m.result;
    if (!r || !r.text || r.text === '[unk]') return;
    const palavras = Array.isArray(r.result) ? r.result : [];
    if (palavras.some(p => p.word === '[unk]')) { log.log(`[voz] vosk com [unk]: "${r.text}"`); return; }
    // o conectivo "e" é curto e costuma vir com confiança baixa mesmo quando o número está certo: não conta
    const contam = palavras.filter(p => p.word !== 'e');
    const confMin = contam.length ? Math.min(...contam.map(p => p.conf ?? 0)) : 0;
    if (confMin < V.VOSK_CONF_MIN) { log.log(`[voz] vosk conf baixa ${confMin.toFixed(2)}: "${r.text}"`); return; }
    const agora = performance.now();
    const meta = { fonte: 'vosk', conf: confMin, segId: segAtual };
    if (pedaco && agora - pedacoEm <= V.VOSK_JUNTAR_MS && normalizar(`${pedaco} ${r.text}`)) {
      const junto = `${pedaco} ${r.text}`; pedaco = '';
      entregar(junto, meta); return;
    }
    if (normalizar(r.text)) { pedaco = ''; entregar(r.text, meta); return; }
    pedaco = r.text; pedacoEm = agora;
    log.log(`[voz] vosk pedaço guardado: "${r.text}"`);
  }

  // Carrega o modelo de voz em português (≈ 32 MB) e cria o reconhecedor com a lista de comandos.
  async function iniciarVosk() {
    est.vosk = 'carregando';
    // endereço absoluto: o worker do Vosk resolve caminhos relativos a partir da raiz do domínio,
    // o que quebra quando o app está numa subpasta (ex.: GitHub Pages /nome-do-repositorio/)
    if (!modeloVosk) modeloVosk = await Vosk.createModel(URL_ABS(V.MODELO_VOSK));
    rec = new modeloVosk.KaldiRecognizer(TAXA, JSON.stringify(gramatica));
    rec.setWords(true);
    rec.on('result', aoResultadoVosk);
    est.vosk = 'ok';
  }

  /* ---------- VAD (detector de fala) ---------- */
  // Detector de fala num Worker (outra thread), para não pesar na tela.
  function iniciarVad() {
    if (!V.VAD.ATIVO) return;
    est.vad = 'carregando';
    vad = new Worker(new URL('./vad.worker.js', import.meta.url), { type: 'module' });
    vad.onmessage = ({ data: m }) => {
      if (m.tipo === 'pronto') est.vad = 'ok';
      else if (m.tipo === 'erro') { est.vad = 'erro'; log.warn('[voz] VAD falhou; seguindo só com Vosk', m.msg); }
      else if (m.tipo === 'fala-inicio') { segAtual++; est.segmentos++; try { onFala(true); } catch (_) {} }
      else if (m.tipo === 'fala-fim') { try { onFala(false); } catch (_) {} }
    };
    vad.postMessage({ tipo: 'iniciar', modelo: URL_ABS(V.VAD.MODELO), cfg: V.VAD,
      ort: { mjs: URL_ABS(V.ORT.MJS), wasm: URL_ABS(V.ORT.WASM) } });
  }

  /* ---------- áudio ---------- */
  // Chega um bloco de 32 ms do microfone: vai para o VAD e é acumulado para o Vosk (blocos de 128 ms).
  function aoQuadro({ data: { amostras, fim } }) {
    est.ultimoAudio = performance.now();
    if (vad && est.vad === 'ok') vad.postMessage({ tipo: 'quadro', amostras: amostras.slice(), fim });
    if (rec) {
      let i = 0;
      while (i < amostras.length) {
        const n = Math.min(amostras.length - i, blocoVosk.length - posVosk);
        blocoVosk.set(amostras.subarray(i, i + n), posVosk); posVosk += n; i += n;
        if (posVosk === blocoVosk.length) {
          try { rec.acceptWaveformFloat(blocoVosk, TAXA); } catch (_) {}
          blocoVosk = new Float32Array(V.VOSK_BLOCO); posVosk = 0;
        }
      }
    }
  }

  // Abre o microfone com cancelamento de eco e de ruído e liga a captura de 16 kHz.
  async function iniciarAudio() {
    if (!ac) ac = new AudioContext();
    if (ac.state === 'suspended') await ac.resume().catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    await ac.audioWorklet.addModule(new URL('./captura.worklet.js', import.meta.url));
    fonte = ac.createMediaStreamSource(stream);
    no = new AudioWorkletNode(ac, 'captura-16k', { numberOfInputs: 1, numberOfOutputs: 0 });
    no.port.onmessage = aoQuadro;
    fonte.connect(no);
    est.ultimoAudio = performance.now();
  }

  function pararAudio() {
    try { fonte && fonte.disconnect(); } catch (_) {}
    try { no && (no.port.onmessage = null, no.disconnect()); } catch (_) {}
    stream && stream.getTracks().forEach(t => t.stop());
    fonte = no = stream = null;
  }

  // Liga tudo: microfone primeiro (precisa do toque), depois VAD e Vosk.
  async function iniciar(opts = {}) {
    onTexto = opts.onTexto || onTexto;
    onFala = opts.onFala || onFala;
    if (opts.audioContext) ac = opts.audioContext;
    await iniciarAudio();                 // primeiro o microfone (ainda dentro do contexto do gesto)
    iniciarVad();                         // o VAD carrega em paralelo, sem bloquear o Vosk
    await iniciarVosk();
    log.log('[voz] pronta (Vosk). VAD:', est.vad);
  }

  async function reiniciar() {
    log.warn('[voz] reiniciando captura de áudio');
    pararAudio();
    if (ac && ac.state !== 'running') await ac.resume().catch(() => {});
    await iniciarAudio();
  }

  function parar() {
    pararAudio();
    try { rec && rec.remove(); } catch (_) {}
    vad && vad.terminate();
    rec = vad = null;
    est.vosk = est.vad = 'parado';
  }

  function saude() {
    return { ultimoAudioMs: est.ultimoAudio ? Math.round(performance.now() - est.ultimoAudio) : Infinity,
      vosk: est.vosk, vad: est.vad, segmentos: est.segmentos, aceitos: est.aceitos,
      audioContext: ac ? ac.state : 'nenhum' };
  }

  // para testes: injeta texto como se viesse de um motor (passa pelo normalizador)
  // Para testes: finge que o texto veio da voz.
  function simular(texto, fonte = 'console') { return entregar(texto, { fonte, conf: 1, segId: segAtual }); }

  return { iniciar, reiniciar, parar, saude, simular };
}
