/* src/pwa/quiosque.js — operação contínua em quiosque Android.
 * - Tela de toque SEM texto (anel pulsante; o anel externo mostra o progresso do download offline).
 * - No gesto: cria/retoma o AudioContext, pede fullscreen e Wake Lock.
 * - Readquire Wake Lock e retoma o áudio ao voltar para a tela (visibilitychange).
 * - storage.persist() para o navegador não apagar os ~800 MB de cache.
 * - Watchdog: voz sem áudio → reinicia; navegação presa → recarrega; recarga diária em horário calmo.
 *
 * - Ao abrir (sem botão nem texto): pede o microfone na hora (aviso nativo do Android) e tenta ligar
 *   o som sozinho. Se o navegador exigir um gesto para o som, a tela preta inicial continua e
 *   qualquer toque nela inicia (o toque destrava o áudio com um buffer mudo).
 *
 * criarQuiosque({ overlay, config })
 *   .ehCelular                               → boolean
 *   .aguardarToque()                         → Promise<AudioContext>
 *   .mostrarProgresso(fração 0..1)
 *   .iniciarWatchdog({ voz, nav })
 */
export function criarQuiosque({ overlay, config }) {
  const Q = config.QUIOSQUE;
  let wake = null, ac = null;

  async function pedirWakeLock() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      }
    } catch (_) { /* sem permissão ou sem suporte */ }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!wake) pedirWakeLock();
    if (ac && ac.state !== 'running') ac.resume().catch(() => {});
  });

  const ehCelular = !!((navigator.userAgentData && navigator.userAgentData.mobile)
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900));

  // pede o microfone assim que a página abre: o Android mostra o aviso nativo de permissão.
  // Fecha a captura em seguida; a voz reabre depois sem perguntar de novo (permissão já dada).
  const permissaoMic = (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    ? navigator.mediaDevices.getUserMedia({ audio: true })
        .then(s => { s.getTracks().forEach(t => t.stop()); return true; })
        .catch(e => { console.warn('[quiosque] microfone:', e.name); return false; })
    : Promise.resolve(false);

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // tela cheia: o navegador só deixa entrar com um toque. Instalado (manifest display: fullscreen) o app
  // já abre em tela cheia; no navegador, qualquer toque na tela (inclusive o primeiro) entra de novo.
  // celular de tela para baixo na caixa: o sensor não sabe para que lado está "em pé" e giraria a tela à toa,
  // então a orientação fica travada (só funciona em tela cheia ou com o app instalado)
  const travarOrientacao = () => {
    const o = config.QUIOSQUE.ORIENTACAO;
    if (o && screen.orientation && screen.orientation.lock) screen.orientation.lock(o).catch(() => {});
  };
  travarOrientacao();
  const telaCheia = () => {
    if (document.fullscreenElement || !document.documentElement.requestFullscreen) return travarOrientacao();
    try { document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(travarOrientacao, () => {}); } catch (_) {}
  };
  document.addEventListener('pointerdown', telaCheia, true);

  function aguardarToque() {
    return new Promise(resolve => {
      let feito = false;
      const sair = () => {
        overlay.classList.add('saindo');
        setTimeout(() => overlay.remove(), 400);
        resolve(ac);
      };
      // caminho sem toque: depois da resposta ao microfone, tenta ligar o som sozinho
      // (funciona quando o navegador permite, p.ex. app instalado na tela inicial)
      permissaoMic.then(async () => {
        if (feito) return;
        try {
          const t = new AudioContext();
          await Promise.race([t.resume(), new Promise(r => setTimeout(r, 300))]);
          if (feito) { t.close(); return; }
          if (t.state === 'running') {
            feito = true; ac = t;
            overlay.removeEventListener('pointerdown', aoToque);
            pedirWakeLock();
            console.log('[quiosque] som liberado sem toque');
            sair();
          } else { t.close(); }
        } catch (_) {}
      });
      const aoToque = () => {
        if (feito) return;
        feito = true;
        overlay.removeEventListener('pointerdown', aoToque);
        // tudo que exige gesto do usuário acontece aqui, de forma síncrona
        try {
          ac = new AudioContext(); ac.resume().catch(() => {});
          // buffer mudo: destrava a saída de som no Android/iOS dentro do próprio gesto
          const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050);
          b.connect(ac.destination); b.start(0);
        } catch (_) {}
        telaCheia();
        pedirWakeLock();
        sair();
      };
      overlay.addEventListener('pointerdown', aoToque);
    });
  }

  function mostrarProgresso(f) {
    overlay.style.setProperty('--progresso', String(Math.max(0, Math.min(1, f))));
  }

  function iniciarWatchdog({ voz, nav }) {
    const inicio = Date.now();
    let ultimaRecarga = new Date().toDateString();
    setInterval(() => {
      const s = voz.saude();
      if (s.vosk === 'ok' && s.ultimoAudioMs > config.VOZ.SEM_AUDIO_REINICIAR_MS) {
        voz.reiniciar().catch(e => console.error('[watchdog] falha ao reiniciar voz', e));
      }
      const n = nav.estado();
      if (n.busy && Date.now() - n.desde > config.VIDEO.BUSY_MAX_MS) {
        console.error('[watchdog] navegação presa; recarregando');
        location.reload();
      }
      const agora = new Date();
      if (Q.RECARGA_HORA != null && agora.getHours() === Q.RECARGA_HORA && ultimaRecarga !== agora.toDateString()
          && Date.now() - inicio > 3600e3 && !n.busy && ['repouso', 'iniciar', 'mapa'].includes(n.atual)) {
        ultimaRecarga = agora.toDateString();
        location.reload();
      }
    }, Q.WATCHDOG_INTERVALO_MS);
  }

  return { ehCelular, aguardarToque, mostrarProgresso, iniciarWatchdog };
}
