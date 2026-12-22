/* ==========================================================================
 * ARQUIVO: src/pwa/quiosque.js — deixa o celular funcionando sozinho numa exposição
 *
 * O QUE ELE CUIDA
 *   É criado só DEPOIS da escolha do modo (src/pwa/selecao.js), para nada carregar antes do clique.
 *   - Microfone: pede a permissão assim que é criado (o Android mostra o aviso dele).
 *   - Som: navegadores só liberam som depois de um toque. Normalmente o clique no botão do modo já é
 *     esse toque (acGesto). Numa recarga da mesma sessão (sem a tela dos modos), se for preciso, a tela
 *     preta com o anel azul fica esperando um toque; o anel externo mostra o progresso do download offline.
 *   - Carregamento: depois do toque, a mesma tela mostra o planeta (tela de carregamento) até a voz
 *     estar pronta para entender o primeiro comando; só então ela some (liberarTela).
 *   - Encerrar ("nave sair"): desliga o vigia, solta a tela cheia e fecha o app; se o navegador não
 *     deixar fechar: no computador e na TV volta para a tela dos 2 modos; no celular fica uma tela preta, e um
 *     toque nela abre o app de novo.
 *   - Tela cheia e tela travada deitada no modo Holograma (QUIOSQUE.ORIENTACAO; o modo Normal não trava).
 *   - detectarCelular() e detectarTV(): celular/tablet, TV ou computador. Só decidem a resolução dos vídeos
 *     (720p ou original) e o que o "nave sair" mostra; os modos e os comandos são iguais em todos.
 *   - Wake Lock: impede a tela de apagar sozinha.
 *   - storage.persist(): pede ao navegador para não apagar os ≈ 320 MB guardados.
 *   - Vigia (watchdog): se a voz parar de receber áudio, reinicia; se a navegação travar, recarrega.
 *
 * USO
 *   const q = criarQuiosque({ overlay, config, acGesto })
 *   q.aguardarToque() → AudioContext liberado (a tela passa a "carregando")
 *   q.mostrarCarregamento(0..1);  q.liberarTela()  (tira a tela de carregamento)
 *   q.mostrarProgresso(0..1);  q.iniciarWatchdog({ voz, nav });  q.encerrar()
 * ========================================================================== */
// acGesto: AudioContext já criado no clique da tela de modos (src/pwa/selecao.js). Com ele, o som já está
// liberado e aguardarToque() passa direto para a tela de carregamento (planeta), sem pedir outro toque.
export function criarQuiosque({ overlay, config, acGesto = null }) {
  const Q = config.QUIOSQUE;
  let wake = null, ac = null, vigia = null;

  // Pede para a tela não apagar (Wake Lock). Some quando o app sai da tela; por isso é pedido de novo na volta.
  async function pedirWakeLock() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      }
    } catch (_) { /* sem permissão ou sem suporte */ }
  }

  // Quando o app volta a aparecer na tela: pede o Wake Lock de novo e religa o áudio.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!wake) pedirWakeLock();
    if (ac && ac.state !== 'running') ac.resume().catch(() => {});
  });

  // Descobre se está num celular/tablet (pelo navegador ou pelo tipo de tela).
  // TV fica de fora: sem tela de toque, a tela preta do "nave sair" não teria como ser fechada.
  const ehCelular = detectarCelular() && !detectarTV();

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

  // Resolve quando o som estiver liberado: pelo clique na tela de modos, sozinho (permissão já dada)
  // ou com um toque na tela preta.
  function aguardarToque() {
    return new Promise(resolve => {
      let feito = false;
      // som liberado: a tela de toque vira tela de carregamento (planeta) e fica até liberarTela()
      const sair = () => {
        overlay.classList.add('carregando');
        overlay.setAttribute('aria-label', 'Carregando');
        resolve(ac);
      };
      if (acGesto) {                           // o clique no botão do modo já foi o gesto
        feito = true; ac = acGesto;
        travarOrientacao();
        pedirWakeLock();
        sair();
        return;
      }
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

  // Atualiza o anel externo da tela inicial (0 = nada baixado, 1 = tudo pronto para o offline).
  function mostrarProgresso(f) {
    overlay.style.setProperty('--progresso', String(Math.max(0, Math.min(1, f))));
  }

  // Arco da tela de carregamento: 0 = começando, 1 = voz pronta.
  function mostrarCarregamento(f) {
    overlay.style.setProperty('--carregado', String(Math.max(0, Math.min(1, f))));
  }

  // Tira a tela de carregamento com um fade (a voz já está pronta para o primeiro comando).
  function liberarTela() {
    if (!overlay.isConnected) return;
    mostrarCarregamento(1);
    setTimeout(() => {
      overlay.classList.add('saindo');
      setTimeout(() => overlay.remove(), 400);
    }, 300);                                   // deixa o arco completar antes de sumir
  }

  // Vigia: a cada WATCHDOG_INTERVALO_MS confere se voz e navegação estão vivas e conserta o que travou.
  function iniciarWatchdog({ voz, nav }) {
    const inicio = Date.now();
    let ultimaRecarga = new Date().toDateString();
    vigia = setInterval(() => {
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

  // "nave sair": para o vigia, solta a tela e tenta fechar a janela. O navegador só deixa um script
  // fechar a janela em alguns casos (ex.: app instalado aberto pelo ícone). Se não fechar: no computador
  // e na TV, volta para a tela dos 2 modos; no celular, mostra a tela preta #fim (um toque nela reabre o app).
  async function encerrar(fim) {
    if (vigia) { clearInterval(vigia); vigia = null; }
    try { wake && (await wake.release()); } catch (_) {}
    document.removeEventListener('pointerdown', telaCheia, true);
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (_) {}
    try { ac && ac.state !== 'closed' && (await ac.suspend()); } catch (_) {}
    try { window.close(); } catch (_) {}
    setTimeout(() => {                         // continua aberto (o navegador não deixou fechar a aba)
      // computador: numa aba comum o Chrome não deixa o script fechar a janela, e a tela preta parecia
      // que o comando não tinha funcionado. Volta para a tela inicial dos 2 modos (o modo já foi esquecido).
      if (!ehCelular) { location.reload(); return; }
      // celular: tela preta de encerrado (na caixa do holograma, preto = nada aparece)
      if (!fim) return;
      fim.classList.add('on');
      fim.addEventListener('pointerdown', () => location.reload(), { once: true });
    }, 500);
  }

  return { ehCelular, aguardarToque, mostrarProgresso, mostrarCarregamento, liberarTela, iniciarWatchdog, encerrar };
}

// true = celular ou tablet (pelo navegador ou pelo tipo de tela). Decide a pasta de vídeos (720p).
// Tablets costumam se apresentar como computador: o iPad diz "Macintosh" (mas Mac não tem tela de toque) e o
// Chrome dos tablets Android abre em "site para computador"; por isso a tela de toque também conta. O limite
// de 1040 px cobre os tablets grandes (iPad Pro 13" = 1032) e deixa de fora os totens de toque Full HD (1080).
export function detectarCelular() {
  return !!((navigator.userAgentData && navigator.userAgentData.mobile)
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1040));
}

// true = navegador de TV ou TV box (Samsung/Tizen, LG/webOS, Android TV, Fire TV, Chromecast): usa os vídeos 720p.
// TV ligada ao notebook por cabo HDMI não entra aqui: quem roda o app é o notebook.
export function detectarTV() {
  return /TV\b|Tizen|Web0S|webOS|NetCast|BRAVIA|\bAFT|CrKey|Chromecast/i.test(navigator.userAgent);
}
