/* ==========================================================================
 * ARQUIVO: src/voz/voz.js — o "ouvido" do app
 *
 * CAMINHO DO SOM
 *   microfone ─► captura.worklet.js (reduz para 16 kHz) ─┬─► Vosk (reconhece as palavras)
 *                                                          └─► Silero VAD (só detecta SE há fala)
 *   - O Vosk recebe uma "gramática fechada": a lista de comandos. Ele devolve o texto ouvido e a
 *     confiança (0 a 1) de cada palavra. Resultados com confiança baixa ou com [unk] são descartados.
 *   - O VAD (vad.worker.js) não entende palavras; ele só avisa "começou/parou de falar". Isso
 *     abaixa a trilha sonora enquanto alguém fala e fecha a frase do Vosk quando a fala termina.
 *   - Todo texto aceito passa pelo normalizador e sai por onTexto(frase) para o main.js.
 *   - O microfone fica ligado o tempo todo, inclusive durante vídeos e transições: nada aqui
 *     depende do que está na tela.
 *   - Para responder mais rápido, um comando completo e sem ambiguidade é aceito já pela
 *     "parcial" do Vosk, sem esperar o silêncio do fim da frase (veja aoParcialVosk). Comandos que
 *     começam igual a outro ("nave três" × "nave treze") esperam o resultado final.
 *   - Quando o VAD percebe que a pessoa parou de falar, o Vosk é obrigado a fechar a frase na hora
 *     (veja fecharFrase), sem esperar o próprio silêncio dele, que demora com música no ambiente.
 *
 * USO
 *   const voz = criarVoz({ config, gramatica, normalizar })
 *   voz.iniciar({ onTexto, onFala, audioContext, aoProgresso })   (depois do toque na tela)
 *     Só termina quando a voz está pronta de verdade: microfone aberto, modelo do Vosk carregado,
 *     Vosk já respondendo ao som do microfone e detector de fala (VAD) pronto. aoProgresso(0..1)
 *     alimenta o arco da tela de carregamento. Antes, a tela sumia com o Vosk ainda carregando e
 *     o primeiro comando se perdia.
 *   voz.reiniciar() (usado pelo vigia), voz.parar(), voz.saude()
 *
 * NA OFICINA
 *   - O app ignora comandos certos? Diminua VOZ.VOSK_CONF_MIN no config.js (ex.: 0.45 → 0.40).
 *   - Aceita coisas que ninguém disse? Aumente (ex.: 0.45 → 0.55).
 *   - Abra o console (F12): cada resultado aparece como "[voz] vosk aceito/descartado ...".
 * ========================================================================== */
import { frasesComParecido } from '../comum/intencoes.js';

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
  let primeiraResposta = Promise.resolve(), avisarResposta = null;   // 1ª resposta do Vosk (prontidão)
  let vadPronto = Promise.resolve(), avisarVad = null;               // VAD carregado (ou falhou)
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
    if (avisarResposta) { avisarResposta(); avisarResposta = null; }
    const r = m && m.result;
    parcial = '';
    if (!r || !r.text || r.text === '[unk]') return;
    if (jaEntregue(r.text)) return;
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

  /* ---------- resultado parcial: aceitar o comando sem esperar o fim da frase ---------- */
  // O Vosk só entrega o resultado "final" quando percebe silêncio depois da fala. Com a trilha
  // sonora tocando ou barulho no ambiente, esse silêncio demora (às vezes 1 a 2 s), e parecia que o
  // app não tinha ouvido. Enquanto a pessoa fala, ele também manda "parciais" (o que entendeu até agora).
  // Se a parcial já é um comando completo, que não pode virar outro maior (ex.: "nave cinco decola"; mas
  // "nave vinte" pode virar "nave vinte e um", então esse espera o final), e ficou igual por
  // VOSK_PARCIAL_MS, o comando é entregue na hora. O final que chegar depois com o mesmo comando é ignorado.
  // Por segurança só vale quando o detector de fala (VAD) confirma que alguém falou há pouco (PARCIAL_JANELA_MS).
  const frasesGramatica = (gramatica || []).filter(g => g !== '[unk]');
  const podeCrescer = txt => frasesGramatica.some(g => g.startsWith(txt + ' '));
  // COMANDOS PARECIDOS: enquanto a pessoa ainda está dizendo "nave treze", a parcial pode mostrar
  // "nave três" por um instante (o começo das duas palavras soa igual), e o app ia para a nave errada.
  // Comandos assim ("nave três", "nave quatro", "nave dez"...) NÃO são aceitos pela parcial: esperam o
  // resultado final, que chega logo depois do fim da fala (veja fecharFrase).
  // A lista sai de frasesComParecido() em src/comum/intencoes.js.
  const soPeloFinal = new Set(frasesComParecido(frasesGramatica));
  let falando = false, fimFalaEm = 0;           // estado do VAD
  let parcial = '', parcialDesde = 0;           // parcial atual e desde quando está igual
  let entreguePorParcial = '', entregueEm = 0;  // último comando entregue antes do final

  function aoParcialVosk(m) {
    if (avisarResposta) { avisarResposta(); avisarResposta = null; }
    const txt = m && m.result && typeof m.result.partial === 'string' ? m.result.partial.trim() : '';
    const agora = performance.now();
    if (!txt) { parcial = ''; return; }
    if (txt !== parcial) { parcial = txt; parcialDesde = agora; return; }
    if (!(V.VOSK_PARCIAL_MS > 0) || agora - parcialDesde < V.VOSK_PARCIAL_MS) return;
    // só vale se o detector de fala (VAD) ouviu alguém agora ou há pouco (no celular ele chega atrasado);
    // sem VAD funcionando (falhou ou ainda carregando), a parcial vale sozinha.
    // EXCEÇÕES, que valem mesmo sem o VAD: comandos de nave (terminam em "decola": frase longa e
    // específica demais para sair de música ou barulho) e "nave zero" (só faz algo na tela inicial,
    // e é o primeiro comando: não pode depender do VAD, que pode chegar atrasado logo no começo)
    const janela = V.PARCIAL_JANELA_MS || 3000;
    const dispensaVad = txt.endsWith(' decola') || txt === 'nave zero';
    if (est.vad === 'ok' && !dispensaVad && !(falando || agora - fimFalaEm < janela)) return;      // ninguém falando: ignora
    if (txt.includes('[unk]') || !frasesGramatica.includes(txt) || podeCrescer(txt) || soPeloFinal.has(txt)) return;
    const frase = normalizar(txt);
    if (!frase || (frase === entreguePorParcial && agora - entregueEm < 3000)) return;
    entreguePorParcial = frase; entregueEm = agora; pedaco = '';
    entregar(txt, { fonte: 'vosk-parcial', conf: 1, segId: segAtual });
  }
  // true se o final é só a confirmação de um comando já entregue pela parcial
  function jaEntregue(texto) {
    const frase = normalizar(texto);
    const repetido = frase && frase === entreguePorParcial && performance.now() - entregueEm < 3000;
    if (repetido) log.log(`[voz] vosk final "${texto}" já entregue pela parcial`);
    entreguePorParcial = ''; parcial = '';
    return repetido;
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
    rec.on('partialresult', aoParcialVosk);
    // o Vosk roda num Worker: a primeira resposta dele ao som do microfone mostra que já está ouvindo
    primeiraResposta = new Promise(r => { avisarResposta = r; });
    est.vosk = 'ok';
  }

  /* ---------- VAD (detector de fala) ---------- */
  // Detector de fala num Worker (outra thread), para não pesar na tela.
  function iniciarVad() {
    if (!V.VAD.ATIVO) return;
    est.vad = 'carregando';
    vadPronto = new Promise(r => { avisarVad = r; });
    vad = new Worker(new URL('./vad.worker.js', import.meta.url), { type: 'module' });
    vad.onmessage = ({ data: m }) => {
      if (m.tipo === 'pronto') { est.vad = 'ok'; avisarVad && avisarVad(); }
      else if (m.tipo === 'erro') { est.vad = 'erro'; avisarVad && avisarVad(); log.warn('[voz] VAD falhou; seguindo só com Vosk', m.msg); }
      else if (m.tipo === 'fala-inicio') { falando = true; segAtual++; est.segmentos++; log.debug?.(`[voz] fala início (seg ${segAtual})`); try { onFala(true); } catch (_) {} }
      else if (m.tipo === 'fala-fim') { falando = false; fimFalaEm = performance.now(); log.debug?.(`[voz] fala fim (seg ${segAtual})`); try { onFala(false); } catch (_) {} fecharFrase(); }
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

  // FIM DA FALA → FECHA A FRASE NA HORA. O Vosk só fecha a frase (resultado final) quando ele mesmo
  // percebe silêncio, e com a trilha sonora ou barulho no ambiente isso pode levar 1 a 2 segundos.
  // O detector de fala (VAD) separa voz de música muito melhor: quando ele avisa que a pessoa parou de
  // falar, o resto do áudio é enviado e o Vosk é obrigado a entregar o resultado final naquele momento.
  // Se o Vosk já tinha fechado a frase, o pedido volta vazio e é ignorado. (config.js → VOZ.FECHAR_NO_SILENCIO)
  function fecharFrase() {
    if (!rec || V.FECHAR_NO_SILENCIO === false) return;
    try {
      if (posVosk > 0) {                    // o pedaço de áudio que ainda não tinha ido para o Vosk
        rec.acceptWaveformFloat(blocoVosk.slice(0, posVosk), TAXA);
        blocoVosk = new Float32Array(V.VOSK_BLOCO); posVosk = 0;
      }
      rec.retrieveFinalResult();
    } catch (_) {}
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
  // Termina só quando a voz está pronta para o primeiro comando (ou quando ESPERA_PRONTA_MS estoura).
  async function iniciar(opts = {}) {
    onTexto = opts.onTexto || onTexto;
    onFala = opts.onFala || onFala;
    const progresso = f => { try { opts.aoProgresso && opts.aoProgresso(f); } catch (_) {} };
    if (opts.audioContext) ac = opts.audioContext;
    const t0 = performance.now();
    progresso(0.05);
    await iniciarAudio();                 // primeiro o microfone (ainda dentro do contexto do gesto)
    progresso(0.15);
    iniciarVad();                         // o VAD carrega em paralelo, sem bloquear o Vosk
    // enquanto o modelo (≈ 32 MB) é aberto, o arco avança devagar até 70%
    let f = 0.15;
    const relogio = setInterval(() => { f = Math.min(0.7, f + 0.02); progresso(f); }, 250);
    try { await iniciarVosk(); } finally { clearInterval(relogio); }
    progresso(0.8);
    // espera o Vosk responder ao microfone e o VAD ficar pronto, com limite de tempo
    const limite = new Promise(r => setTimeout(r, V.ESPERA_PRONTA_MS || 8000));
    await Promise.race([Promise.all([primeiraResposta.then(() => progresso(0.9)), vadPronto]), limite]);
    progresso(1);
    log.log(`[voz] pronta em ${Math.round(performance.now() - t0)} ms (Vosk ${est.vosk}, VAD ${est.vad})`);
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
