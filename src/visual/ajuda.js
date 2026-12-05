/* ==========================================================================
 * ARQUIVO: src/visual/ajuda.js — a tela branca de ajuda e a explosão que a fecha
 *
 * PARA QUE SERVE
 *   "nave ajuda" abre uma tela branca com a lista dos comandos de voz do modo em uso (texto em
 *   src/comum/ajuda.js). Com a tela aberta, qualquer outro comando a fecha: a tela inteira se quebra
 *   em pedacinhos que explodem do centro para fora da tela, com faíscas de luz, e só então o comando
 *   é executado (main.js → onTexto).
 *
 * COMO FUNCIONA
 *   - A tela é um <canvas> dentro do #palco (gira e espelha junto com o vídeo, então no holograma o
 *     texto também sai legível no reflexo). O texto é desenhado com a fonte do sistema (nada de rede),
 *     na resolução real da tela (devicePixelRatio), para ficar nítido.
 *   - Fechar: tira uma "foto" do canvas, corta em uma grade de pedaços (config.js → AJUDA.PEDACOS
 *     no lado maior) e anima cada pedaço voando para fora, girando, encolhendo e sumindo. O centro
 *     se solta primeiro. Faíscas nas cores da moldura saem junto. Por baixo, o vídeo aparece.
 *
 * USO
 *   const ajuda = criarAjuda({ canvas, config, conteudo })   // conteudo = textoAjuda(...)
 *   ajuda.mostrar();  ajuda.aberta();  await ajuda.fechar();   // fechar() = explosão
 *
 * NA OFICINA: cores e tamanhos do texto estão em desenhar(); tempo e quantidade de pedaços e
 *   faíscas em config.js → AJUDA.
 * ========================================================================== */
export function criarAjuda({ canvas, config, conteudo }) {
  const A = config.AJUDA || {};
  const DURACAO = A.EXPLOSAO_MS || 1400;
  const ctx = canvas.getContext('2d');
  // 'fechada' | 'aberta' | 'fechando'
  let estado = 'fechada', fechando = null, dpr = 1;

  // Ajusta o tamanho real (em pixels) do canvas ao tamanho dele na tela.
  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    return { w, h };
  }

  const FONTE = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const fonte = (peso, px) => `${peso} ${px}px ${FONTE}`;

  // Desenha a tela de ajuda inteira (fundo branco, título, comandos e rodapé).
  function desenhar() {
    const { w, h } = medir();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const { titulo, subtitulo, comandos, rodape } = conteudo;
    const pilha = w < h * 1.1;                     // tela em pé: descrição embaixo do comando
    const pad = Math.min(w, h) * 0.06;
    const largura = w - pad * 2;

    // Mede o conteúdo com um tamanho base f e encolhe até caber na largura e na altura.
    const medirTexto = (txt, peso, px) => { ctx.font = fonte(peso, px); return ctx.measureText(txt).width; };
    const layout = f => {
      const fc = f, fd = f * 0.82, ft = f * 1.55, fs = f * 0.7, fr = f * 0.68;
      const pilulaPad = fc * 0.6, gap = f * 1.1;
      const largFrase = Math.max(...comandos.map(c => medirTexto(`“${c.frase}”`, 700, fc))) + pilulaPad * 2;
      const largDesc = Math.max(...comandos.map(c => medirTexto(c.descricao, 400, fd)));
      const largTit = Math.max(medirTexto(titulo, 700, ft), medirTexto(subtitulo, 400, fs), medirTexto(rodape, 400, fr));
      const linha = pilha ? fc * 1.9 + fd * 1.5 : fc * 2.15;
      const alturaLista = comandos.length * linha + (comandos.length - 1) * f * 0.45;
      const alturaTotal = ft * 1.25 + fs * 2.2 + f * 0.6 + alturaLista + f * 1.2 + fr * 1.4;
      const larguraTotal = Math.max(largTit, pilha ? Math.max(largFrase, largDesc) : largFrase + gap + largDesc);
      return { f, fc, fd, ft, fs, fr, pilulaPad, gap, largFrase, linha, alturaTotal, larguraTotal };
    };
    let L = layout(Math.min(h / 15, w / 24));
    for (let i = 0; i < 3; i++) {
      const k = Math.min(1, largura / L.larguraTotal, (h - pad * 2) / L.alturaTotal);
      if (k >= 0.999) break;
      L = layout(L.f * k * 0.98);
    }

    // bloco centralizado na tela
    const x0 = (w - L.larguraTotal) / 2;
    let y = (h - L.alturaTotal) / 2;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';

    // título com um traço ciano embaixo
    ctx.fillStyle = '#062a40'; ctx.font = fonte(800, L.ft);
    y += L.ft * 0.62; ctx.fillText(conteudo.titulo, x0, y);
    y += L.ft * 0.63 + L.fs * 0.5;
    ctx.fillStyle = '#00b4e0'; ctx.fillRect(x0, y - L.fs * 0.25, Math.min(L.larguraTotal, L.ft * 3.2), Math.max(3, L.f * 0.12));
    y += L.fs * 0.9;
    ctx.fillStyle = '#2b4a5e'; ctx.font = fonte(500, L.fs); ctx.fillText(subtitulo, x0, y);
    y += L.fs * 0.8 + L.f * 0.6;

    // comandos: frase numa pílula azul-clara + descrição
    for (const c of comandos) {
      const alturaPilula = L.fc * 1.75;
      const topo = y;
      const txt = `“${c.frase}”`;
      const largPilula = medirTexto(txt, 700, L.fc) + L.pilulaPad * 2;
      ctx.fillStyle = '#e2f7ff'; ctx.strokeStyle = '#00a6d6'; ctx.lineWidth = Math.max(1.5, L.f * 0.06);
      arredondado(x0, topo, largPilula, alturaPilula, alturaPilula / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#04263a'; ctx.font = fonte(700, L.fc);
      ctx.fillText(txt, x0 + L.pilulaPad, topo + alturaPilula / 2 + L.fc * 0.04);
      ctx.fillStyle = '#1d1d1d'; ctx.font = fonte(400, L.fd);
      if (pilha) ctx.fillText(c.descricao, x0 + L.pilulaPad * 0.5, topo + alturaPilula + L.fd * 0.85);
      else ctx.fillText(c.descricao, x0 + L.largFrase + L.gap, topo + alturaPilula / 2);
      y += L.linha + L.f * 0.45;
    }
    // rodapé
    y += L.f * 0.75;
    ctx.fillStyle = '#4a5f6c'; ctx.font = fonte(400, L.fr); ctx.fillText(rodape, x0, y);
  }

  // Retângulo de cantos redondos (caminho), para as pílulas dos comandos.
  function arredondado(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // Abre a tela (se estiver explodindo, espera a explosão acabar e abre de novo).
  function mostrar() {
    if (estado === 'aberta') return Promise.resolve();
    if (estado === 'fechando') return fechando.then(mostrar);
    canvas.style.display = 'block';
    desenhar();
    estado = 'aberta';
    return Promise.resolve();
  }

  // Ponto de luz com brilho, desenhado uma vez e reaproveitado em todas as faíscas.
  function criarFaisca(cor, px) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), r = px / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.25, `rgba(${cor},0.95)`); grad.addColorStop(1, `rgba(${cor},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, px, px);
    return c;
  }

  // Fecha a tela com a explosão de partículas. Devolve uma Promise que termina quando a tela sumiu.
  function fechar() {
    if (estado === 'fechada') return Promise.resolve();
    if (estado === 'fechando') return fechando;
    estado = 'fechando';
    fechando = new Promise(resolve => {
      const W = canvas.width, H = canvas.height;
      const foto = document.createElement('canvas'); foto.width = W; foto.height = H;
      foto.getContext('2d').drawImage(canvas, 0, 0);
      const T = Math.ceil(Math.max(W, H) / (A.PEDACOS || 56));
      const diag = Math.hypot(W, H), cx = W / 2, cy = H / 2;
      // pedaços da tela
      const pedacos = [];
      for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
        const px = x + T / 2, py = y + T / 2, dx = px - cx, dy = py - cy;
        const dist = Math.hypot(dx, dy) / (diag / 2);
        const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.1;
        pedacos.push({ x, y, px, py, ang, vel: diag * (0.35 + Math.random() * 0.75) * (0.7 + dist * 0.6),
          atraso: dist * 0.22 + Math.random() * 0.08, giro: (Math.random() - 0.5) * 9, cai: (Math.random() - 0.3) * 0.25 });
      }
      // faíscas nas cores da moldura do holograma
      const cores = (config.HOLOGRAMA && config.HOLOGRAMA.MARGEM && config.HOLOGRAMA.MARGEM.CORES) || ['0,220,255'];
      const tamFaisca = Math.max(8, Math.round(T * 0.9));
      const sprites = cores.map(c => criarFaisca(c, tamFaisca));
      const faiscas = [];
      for (let i = 0; i < (A.FAISCAS || 700); i++) {
        const r = Math.sqrt(Math.random()) * 0.5, a = Math.random() * Math.PI * 2;
        const ox = cx + Math.cos(a) * r * W, oy = cy + Math.sin(a) * r * H;
        const ang = Math.atan2(oy - cy, ox - cx) + (Math.random() - 0.5) * 0.8;
        faiscas.push({ ox, oy, ang, vel: diag * (0.4 + Math.random() * 0.9), atraso: r * 0.3 + Math.random() * 0.12,
          esc: 0.35 + Math.random() * 1.1, s: sprites[i % sprites.length] });
      }
      const sai = t => 1 - Math.pow(1 - t, 3);          // começa rápido e desacelera (explosão)
      const t0 = performance.now();
      const quadro = () => {
        const p = Math.min(1, (performance.now() - t0) / DURACAO);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
        for (const q of pedacos) {
          const l = Math.max(0, Math.min(1, (p - q.atraso) / 0.7));
          if (l >= 1) continue;
          const e = sai(l), dist = q.vel * e;
          const x = q.px + Math.cos(q.ang) * dist, y = q.py + Math.sin(q.ang) * dist + q.cai * diag * l * l;
          const s = 1 - 0.65 * l, rot = q.giro * e, c = Math.cos(rot) * s, sn = Math.sin(rot) * s;
          ctx.globalAlpha = l < 0.5 ? 1 : 1 - (l - 0.5) * 2;
          ctx.setTransform(c, sn, -sn, c, x, y);
          ctx.drawImage(foto, q.x, q.y, T, T, -T / 2, -T / 2, T, T);
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const f of faiscas) {
          const l = Math.max(0, Math.min(1, (p - f.atraso) / 0.75));
          if (l <= 0 || l >= 1) continue;
          const e = sai(l), dist = f.vel * e, k = f.esc * (1 - 0.5 * l);
          ctx.globalAlpha = l < 0.15 ? l / 0.15 : 1 - (l - 0.15) / 0.85;
          ctx.setTransform(k, 0, 0, k, f.ox + Math.cos(f.ang) * dist, f.oy + Math.sin(f.ang) * dist);
          ctx.drawImage(f.s, -tamFaisca / 2, -tamFaisca / 2);
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (p < 1) { requestAnimationFrame(quadro); return; }
        ctx.clearRect(0, 0, W, H);
        canvas.style.display = 'none';
        estado = 'fechada';
        resolve();
      };
      requestAnimationFrame(quadro);
    });
    return fechando;
  }

  // Se a tela girar ou mudar de tamanho com a ajuda aberta, redesenha.
  window.addEventListener('resize', () => { if (estado === 'aberta') desenhar(); });
  return { mostrar, fechar, aberta: () => estado === 'aberta', estado: () => estado };
}
