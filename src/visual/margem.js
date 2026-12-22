/* ==========================================================================
 * ARQUIVO: src/visual/margem.js — partículas decorativas na margem escura
 *
 * PARA QUE SERVE
 *   Desenha pontinhos de luz azul que giram devagar em volta do vídeo, na área preta da tela.
 *   No acetato, eles reforçam a sensação de holograma. Nunca entram no retângulo do vídeo.
 *
 * COMO FUNCIONA
 *   Canvas 2D de tela cheia, atrás do vídeo. Cada partícula tem ângulo e distância ao centro,
 *   velocidade, tamanho, tempo de vida e cor. A cada quadro: anda um pouco, acende e apaga
 *   suavemente e, ao morrer (ou entrar no vídeo), renasce em outro lugar da margem.
 *   pulso(ms): durante uma transição, as partículas giram 3x mais rápido e brilham mais.
 *
 * NA OFICINA: quantidade, velocidade, tamanho e cores em config.js → HOLOGRAMA.MARGEM.
 * ========================================================================== */
export function criarMargem({ canvas, areaVideo, config }) {
  // Desligado no config.js? Esconde o canvas e devolve funções vazias.
  const M = config.HOLOGRAMA.MARGEM;
  if (!M.ATIVO) { canvas.style.display = 'none'; return { pulso() {}, parar() {} }; }
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let W = 0, H = 0, cx = 0, cy = 0, rv = { l: 0, t: 0, r: 0, b: 0 }, rodando = true, pulsoAte = 0;

  // sprites de brilho pré-desenhados (um por cor)
  const sprites = M.CORES.map(cor => {
    const s = document.createElement('canvas'); const n = 64; s.width = s.height = n;
    const g = s.getContext('2d'); const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, `rgba(${cor},1)`); gr.addColorStop(0.25, `rgba(${cor},0.55)`); gr.addColorStop(1, `rgba(${cor},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, n, n); return s;
  });

  // Um vetor por característica (mais leve que um objeto por partícula): ângulo, raio, velocidade...
  const N = M.QUANTIDADE;
  const ang = new Float32Array(N), raio = new Float32Array(N), vel = new Float32Array(N), tam = new Float32Array(N),
    vida = new Float32Array(N), dur = new Float32Array(N), deriva = new Float32Array(N), cor = new Uint8Array(N);

  // Mede a tela e o retângulo do vídeo (a área que as partículas não podem invadir).
  function medir() {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = areaVideo.getBoundingClientRect();
    const f = M.AFASTAMENTO * Math.min(W, H);
    rv = { l: r.left - f, t: r.top - f, r: r.right + f, b: r.bottom + f };
    cx = (r.left + r.right) / 2; cy = (r.top + r.bottom) / 2;
  }
  const dentroDoVideo = (x, y) => x > rv.l && x < rv.r && y > rv.t && y < rv.b;

  // Dá uma vida nova à partícula i, num ponto sorteado da margem.
  function nascer(i, inicio) {
    // sorteia um ponto na margem (fora do retângulo do vídeo)
    let x, y, k = 0;
    do { x = Math.random() * W; y = Math.random() * H; } while (dentroDoVideo(x, y) && ++k < 30);
    ang[i] = Math.atan2(y - cy, x - cx);
    raio[i] = Math.hypot(x - cx, y - cy);
    vel[i] = (0.04 + Math.random() * 0.1) * (Math.random() < 0.85 ? 1 : -1);   // maioria gira no mesmo sentido
    tam[i] = M.TAMANHO * (0.5 + Math.random() * 1.3);
    dur[i] = 4 + Math.random() * 8;
    vida[i] = inicio ? Math.random() * dur[i] : 0;
    deriva[i] = (Math.random() - 0.5) * 6;
    cor[i] = Math.floor(Math.random() * sprites.length);
  }

  medir();
  for (let i = 0; i < N; i++) nascer(i, true);
  window.addEventListener('resize', medir);
  // o retângulo do vídeo pode mudar depois do layout/giro: remede de tempos em tempos
  const iv = setInterval(medir, 3000);

  let anterior = performance.now();
  // Desenha um quadro: apaga a tela, move e desenha cada partícula. requestAnimationFrame repete ≈ 60x/s.
  function quadro(agora) {
    if (!rodando) return;
    const dt = Math.min(0.05, (agora - anterior) / 1000); anterior = agora;
    const forca = agora < pulsoAte ? 3 : 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      vida[i] += dt;
      if (vida[i] >= dur[i]) { nascer(i, false); continue; }
      ang[i] += vel[i] * M.VELOCIDADE * forca * dt * (300 / Math.max(120, raio[i]));
      raio[i] += deriva[i] * dt;
      const x = cx + Math.cos(ang[i]) * raio[i], y = cy + Math.sin(ang[i]) * raio[i];
      if (dentroDoVideo(x, y) || x < -20 || y < -20 || x > W + 20 || y > H + 20) { nascer(i, false); continue; }
      const t = vida[i] / dur[i];
      const a = Math.sin(Math.PI * t) * (0.35 + 0.25 * Math.sin(agora / 300 + i)) * (forca > 1 ? 1.6 : 1);
      if (a <= 0.01) continue;
      const s = tam[i] * 6;
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprites[cor[i]], x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  return {
    pulso(ms = 1800) { pulsoAte = performance.now() + ms; },
    parar() { rodando = false; clearInterval(iv); },
  };
}
