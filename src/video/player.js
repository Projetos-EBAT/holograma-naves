/* ==========================================================================
 * ARQUIVO: src/video/player.js — o tocador de vídeos com duas camadas
 *
 * PARA QUE SERVE
 *   A página tem dois <video> empilhados (id "a" e "b"). Só um fica visível na frente; o outro,
 *   atrás, já carrega o próximo vídeo. Na hora da troca o de trás vem para a frente e o antigo é
 *   esvaziado. Resultado: troca sem tela preta. Toda espera tem limite de tempo (timeout), para
 *   o app nunca ficar travado esperando um vídeo que não carrega.
 *
 * FUNÇÕES PRINCIPAIS
 *   mostrarPrimeiroQuadro(clip)   mostra o 1º quadro parado (tela inicial)
 *   prepararPrimeiroQuadro(clip)  carrega na camada de trás, pausado no início
 *   tocarPreparado(el)            traz para a frente, toca e espera terminar
 *   tocar(clip)                   preparar + tocarPreparado
 *   esmaecerFrente / clarear      o fade (escurecer / clarear)
 *   dissolverBordas               mapa → nave: as bordas somem revelando o próximo
 *   quadroAtual()                 o <video> que está na frente
 *   parar()                       "nave sair": pausa as duas camadas e não toca mais nada
 *   velocidade(clip)              (opção de criarPlayer) acelera os voos de volta; vem do config.js
 *   inicio(clip)                  (opção de criarPlayer) segundos pulados no começo do clipe; o
 *                                 iniciar.mp4 começa em 2 s porque antes disso o planeta fica parado
 *
 * NA OFICINA
 *   Os nomes dos vídeos são sempre <pasta>/<nome>.mp4 (veja a função url); a pasta vem do modo:
 *   videos/ (720p) ou videos-original/ (notebook/PC). Se um vídeo não carrega,
 *   confira o nome do arquivo: maiúsculas/minúsculas fazem diferença no GitHub Pages.
 * ========================================================================== */
// Espera um evento do vídeo (ex.: 'canplay' = já dá para tocar), com limite de tempo e tratamento de erro.
const esperarEvento = (el, ok, ms, rotulo) => new Promise((res, rej) => {
  const fim = (f, v) => { clearTimeout(t); ok.forEach(e => el.removeEventListener(e, aoOk)); el.removeEventListener('error', aoErro); f(v); };
  const aoOk = () => fim(res);
  const aoErro = () => fim(rej, new Error(`erro de mídia em ${rotulo} (${el.error?.code ?? '?'})`));
  const t = setTimeout(() => fim(rej, new Error(`timeout de ${ms} ms em ${rotulo}`)), ms);
  ok.forEach(e => el.addEventListener(e, aoOk, { once: true }));
  el.addEventListener('error', aoErro, { once: true });
});

// Corre uma promessa contra um relógio: se demorar mais que `ms`, desiste com erro.
const comTimeout = (p, ms, rotulo) => Promise.race([p,
  new Promise((_, rej) => setTimeout(() => rej(new Error(`timeout de ${ms} ms em ${rotulo}`)), ms))]);

// Espera `n` quadros de tela (≈ 16 ms cada) — tempo para o navegador desenhar a mudança.
const quadros = n => new Promise(r => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); f(); });

// velocidade(clip) → 1 = normal; > 1 toca mais rápido (usado nos voos de volta, config.js → VIDEO.VELOCIDADE_RETORNO).
// inicio(clip) → em que segundo o clipe começa (0 = do começo; config.js → VIDEO.PULAR_INICIO).
export function criarPlayer({ camadas, pasta = 'videos/', timeoutCarregarMs = 8000, margemDuracaoMs = 4000, aoTrocar = null, velocidade = () => 1, inicio = () => 0 }) {
  // frente = camada visível; z = contador de profundidade (quem tem o maior fica por cima).
  const [a, b] = camadas;
  let frente = a, z = 1, parado = false;
  const tras = () => (frente === a ? b : a);
  const url = clip => `${pasta}${clip}.mp4`;

  // Esvazia uma camada: para o vídeo, tira o arquivo e apaga os efeitos que estavam nela.
  function liberar(el) {
    el.style.transition = ''; el.style.opacity = '';
    el.classList.remove('on', 'dissolvendo');
    el.style.removeProperty('--dissolver');
    el.pause();
    el.removeAttribute('src');
    el.load();
    delete el.dataset.clip;
  }

  // Coloca o arquivo na camada, espera poder tocar e vai para o ponto de início do clipe, pausado.
  async function carregar(el, clip) {
    el.dataset.clip = clip;
    el.src = url(clip);
    el.load();
    if (el.readyState < 3) await esperarEvento(el, ['canplay'], timeoutCarregarMs, `carregar ${clip}`);
    el.pause();
    // ponto de início: 0, ou alguns segundos à frente quando o começo do vídeo é parado (VIDEO.PULAR_INICIO)
    const t0 = Math.max(0, Number(inicio(clip)) || 0);
    if (el.currentTime !== t0) {
      el.currentTime = t0;
      await esperarEvento(el, ['seeked'], timeoutCarregarMs, `ir ao início de ${clip}`).catch(() => {});
    }
    // velocidade do clipe (o load() volta tudo para 1; por isso é aplicada aqui, depois de carregar)
    const v = Number(velocidade(clip)) || 1;
    el.defaultPlaybackRate = v; el.playbackRate = v;
    return el;
  }

  // Põe a camada `el` por cima e avisa main.js (aoTrocar) para ajustar a vinheta.
  // Só esvazia a camada antiga depois que o novo quadro já foi desenhado: assim não pisca preto.
  function trazerParaFrente(el) {
    if (el === frente) { el.classList.add('on'); return Promise.resolve(); }
    el.style.zIndex = String(++z);
    el.classList.add('on');
    const velho = frente;
    frente = el;
    if (aoTrocar) { try { aoTrocar(el.dataset.clip || ''); } catch (_) {} }
    // espera o novo quadro ser pintado antes de liberar o antigo (sem quadro preto)
    return quadros(2).then(() => { if (velho !== frente) liberar(velho); });
  }

  // Carrega o próximo vídeo na camada de trás. Se der erro passageiro, tenta mais uma vez.
  async function prepararPrimeiroQuadro(clip) {
    const el = tras();
    liberar(el);
    try { return await carregar(el, clip); }
    catch (e) {
      liberar(el);
      if (/timeout/.test(e.message)) throw e;
      console.warn('[player] nova tentativa:', e.message);   // erro de mídia passageiro: tenta 1x de novo
      await quadros(2);
      try { return await carregar(el, clip); }
      catch (e2) { liberar(el); throw e2; }
    }
  }

  // opcoes.antecedenciaMs: resolve um pouco ANTES do fim, para a transição começar ainda com o vídeo
  // tocando e ficar centrada no instante da troca
  async function tocarPreparado(el, opcoes = {}) {
    if (parado) return;
    const clip = el.dataset.clip;
    await comTimeout(el.play(), timeoutCarregarMs, `play ${clip}`);
    await quadros(2);
    const camadaLivre = trazerParaFrente(el);
    // ex.: já carregar o próximo vídeo — só depois que a camada antiga foi liberada (senão ela
    // seria apagada no meio do carregamento)
    if (opcoes.aoComecar) camadaLivre.then(() => { try { opcoes.aoComecar(); } catch (_) {} });
    if (!el.ended) await esperarFim(el, clip, opcoes.antecedenciaMs || 0, opcoes.sinal);
    // se o clipe foi cortado logo no começo, a camada antiga ainda pode estar sendo esvaziada:
    // espera terminar para o próximo vídeo não ser carregado nela e apagado em seguida
    await camadaLivre;
  }

  // espera 'ended'; só desiste se o vídeo ficar PARADO (sem avançar) por timeoutCarregarMs,
  // ou se passar de 3x a duração. Assim, rede lenta no 1º uso não derruba a sequência.
  // sinal (opcional): quando o navegador recebe um comando novo, sinal.cortar() encerra a espera na hora
  // (o vídeo continua tocando na tela até o próximo efeito tomar o lugar dele).
  function esperarFim(el, clip, antecedenciaMs = 0, sinal = null) {
    return new Promise((res, rej) => {
      if (sinal && sinal.cortado) return res();
      const dur = Number.isFinite(el.duration) ? el.duration * 1000 : 60000;
      const limite = performance.now() + dur * 3 + margemDuracaoMs;
      let ultimoT = el.currentTime, ultimoAvanco = performance.now();
      const fim = (f, v) => { clearInterval(iv); if (sinal) sinal.aoCortar = null; el.removeEventListener('ended', aoFim); el.removeEventListener('error', aoErro); f(v); };
      const aoFim = () => fim(res);
      const aoErro = () => fim(rej, new Error(`erro de mídia ao tocar ${clip} (${el.error?.code ?? '?'})`));
      const iv = setInterval(() => {
        const agora = performance.now();
        if (el.ended) return fim(res);
        // tempo que falta em tempo REAL (um clipe acelerado termina antes): divide pela velocidade
        const faltaMs = (el.duration - el.currentTime) * 1000 / (el.playbackRate || 1);
        if (antecedenciaMs && Number.isFinite(el.duration) && faltaMs <= antecedenciaMs) return fim(res);
        if (el.currentTime !== ultimoT) { ultimoT = el.currentTime; ultimoAvanco = agora; }
        else if (el.paused && !parado) el.play().catch(() => {});   // retoma se o navegador pausou
        if (agora - ultimoAvanco > timeoutCarregarMs) fim(rej, new Error(`vídeo ${clip} parado há ${timeoutCarregarMs} ms`));
        else if (agora > limite) fim(rej, new Error(`timeout ao tocar ${clip}`));
      }, antecedenciaMs ? 40 : 500);
      el.addEventListener('ended', aoFim, { once: true });
      el.addEventListener('error', aoErro, { once: true });
      if (sinal) sinal.aoCortar = () => fim(res);
    });
  }

  async function tocar(clip, opcoes = {}) {
    // o clipe já está parado no 1º quadro na frente (ex.: iniciar no repouso): toca ele mesmo,
    // sem abrir o mesmo arquivo de novo na outra camada
    const t0 = Math.max(0, Number(inicio(clip)) || 0);
    if (frente.dataset.clip === clip && frente.paused && !frente.ended && Math.abs(frente.currentTime - t0) < 0.05) {
      return tocarPreparado(frente, opcoes);
    }
    await tocarPreparado(await prepararPrimeiroQuadro(clip), opcoes);
  }

  async function mostrarPrimeiroQuadro(clip) {
    trazerParaFrente(await prepararPrimeiroQuadro(clip));
  }

  // escurece o vídeo da frente (ele continua tocando até o fim) em `ms`
  function esmaecerFrente(ms) {
    const el = frente;
    el.style.transition = `opacity ${ms}ms ease-in-out`;
    el.style.opacity = '0';
    return new Promise(r => setTimeout(r, ms));
  }
  // traz `el` para a frente começando transparente, dá play e clareia em `ms`
  async function clarear(el, ms) {
    el.style.transition = 'none'; el.style.opacity = '0';
    trazerParaFrente(el);
    if (!parado) el.play().catch(() => {});
    await quadros(1);
    el.style.transition = `opacity ${ms}ms ease-in-out`;
    el.style.opacity = '1';
    setTimeout(() => { if (el === frente) { el.style.transition = ''; el.style.opacity = ''; } }, ms + 50);
  }

  // mapa → nave: o vídeo da frente esmaece das bordas para o centro e revela `el`, que já toca por trás.
  // A vinheta sai no começo e volta (já no formato do destino) na metade.
  async function dissolverBordas(el, ms) {
    const velho = frente;
    el.style.zIndex = String(++z);
    velho.style.zIndex = String(++z);
    el.classList.add('on');
    if (!parado) el.play().catch(() => {});
    if (aoTrocar) { try { aoTrocar(''); } catch (_) {} }
    velho.style.transition = 'none';
    velho.style.setProperty('--dissolver', '1.45');
    velho.classList.add('dissolvendo');
    await quadros(2);
    velho.style.transition = `--dissolver ${ms}ms cubic-bezier(.45,0,.35,1)`;
    velho.style.setProperty('--dissolver', '0');
    setTimeout(() => { if (aoTrocar) { try { aoTrocar(el.dataset.clip || ''); } catch (_) {} } }, ms * 0.45);
    await new Promise(r => setTimeout(r, ms));
  }

  // "nave sair": pausa tudo e impede que qualquer vídeo volte a tocar.
  function parar() { parado = true; [a, b].forEach(v => { try { v.pause(); } catch (_) {} }); }

  return { parar, dissolverBordas, esmaecerFrente, clarear, tocar, prepararPrimeiroQuadro, tocarPreparado, mostrarPrimeiroQuadro, trazerParaFrente,
    quadroAtual: () => frente };
}
