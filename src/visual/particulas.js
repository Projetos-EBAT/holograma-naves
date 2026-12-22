/* ==========================================================================
 * ARQUIVO: src/visual/particulas.js — a transição em que o vídeo vira partículas
 *
 * PARA QUE SERVE
 *   Ao sair de uma nave, a imagem se quebra em cacos e poeira de luz que voam para as bordas; depois
 *   o caminho se inverte e os mesmos pedaços voltam formando o vídeo seguinte.
 *
 * COMO FUNCIONA
 *   - Usa Three.js (WebGL, a placa de vídeo do celular). Durante a transição, o <video> normal some
 *     e o próprio vídeo passa a ser desenhado no WebGL como uma "textura ao vivo" (continua tocando).
 *   - São três camadas desenhadas por cima uma da outra:
 *       1. o vídeo (um retângulo do tamanho da tela de vídeo)
 *       2. cacos: ~1.150 triângulos, cada um com um pedaço da imagem (PARTICULAS.CACOS_X x CACOS_Y x 2)
 *       3. poeira: 4.000 pontinhos de luz (PARTICULAS.POEIRA)
 *   - O movimento de cada pedaço é calculado nos SHADERS (pequenos programas que rodam na placa de
 *     vídeo), no arquivo shaders.js. Aqui só preparamos as formas e controlamos o tempo.
 *   - uS = quanto da imagem já se desfez (0 = inteira). Na 1ª metade uS sobe (explode); no meio o
 *     vídeo novo assume (aoMeio) e uS desce (os pedaços voltam e montam o vídeo novo).
 *
 * USO
 *   criarParticulas({ canvas, areaVideo, config }).transicao({ origem, destino, aoMeio })
 *   Sem WebGL no aparelho, vira um corte simples (sem erro).
 *
 * NA OFICINA: quantidade de cacos, poeira, duração e dispersão ficam em config.js → PARTICULAS.
 * ========================================================================== */
import * as THREE from '../../lib/three/three.module.js';
import { VIDEO_VERT, VIDEO_FRAG, CACOS_VERT, CACOS_FRAG, POEIRA_VERT, POEIRA_FRAG } from './shaders.js';

export function criarParticulas({ canvas, areaVideo, config }) {
  // Cria o desenhista WebGL. Se o celular não tiver WebGL, devolve uma versão que só troca o vídeo.
  const P = config.PARTICULAS;
  const H = config.HOLOGRAMA || {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    console.warn('[particulas] WebGL indisponível; transições viram corte simples', e);
    return { disponivel: false, transicao: async ({ aoMeio }) => { aoMeio && aoMeio(); }, liberar() {} };
  }
  // Fundo transparente; resolução limitada a 1,5x para não pesar em telas muito densas.
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const cena = new THREE.Scene();
  const camera = new THREE.Camera();          // os shaders já escrevem em coordenadas de recorte

  /* ---------- uniforms compartilhados ---------- */
  // "Uniforms" são valores que o JavaScript envia para os shaders (mesmo filtro, borda e vinheta da tela,
  // para a imagem do WebGL ficar idêntica à do <video> no instante em que a transição começa).
  const filtro = String(H.FILTRO_VIDEO || '');
  const lerFiltro = (nome, padrao) => { const m = new RegExp(nome + '\\(([\\d.]+)\\)').exec(filtro); return m ? Number(m[1]) : padrao; };
  const cor = i => {
    const lista = (H.MARGEM && H.MARGEM.CORES) || ['0,220,255'];
    const [r, g, b] = lista[i % lista.length].split(',').map(Number);
    return new THREE.Vector3(r / 255, g / 255, b / 255);
  };
  const V = H.VINHETA || {};
  const u = {
    uS: { value: 0 }, uLado: { value: 0 }, uTexA: { value: null }, uTexB: { value: null },
    uEscala: { value: new THREE.Vector2(1, 1) },
    uContraste: { value: lerFiltro('contrast', 1) }, uSaturacao: { value: lerFiltro('saturate', 1) },
    uBrilhoCss: { value: lerFiltro('brightness', 1) }, uBorda: { value: Math.max(0.001, H.BORDA_SUAVE || 0.001) },
    uVinheta: { value: 0 }, uVRaio: { value: V.RAIO_LIVRE ?? 0.42 }, uVForca: { value: V.INTENSIDADE ?? 0.92 },
    uVEsq: { value: (V.NAVES && V.NAVES.ESQUERDA) || 0.24 }, uVBorda: { value: (V.NAVES && V.NAVES.BORDAS) || 0.06 },
    uDispersao: { value: P.DISPERSAO }, uTamanho: { value: 4 },
    uCor0: { value: cor(0) }, uCor1: { value: cor(1) }, uCor2: { value: cor(2) },
  };
  // a frente vai até S_MAX: no meio da transição quase tudo já virou cacos e poeira no ar
  const VIDA_CACO = 0.55, VIDA_POEIRA = 0.7, S_MAX = 1.25;
  // Cria um material (aparência) a partir de um par de shaders: vertex (posição) + fragment (cor).
  const material = (vertexShader, fragmentShader, extra, blending) => new THREE.ShaderMaterial({
    uniforms: { ...u, ...extra }, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true,
    depthTest: false, depthWrite: false, blending,
  });

  /* ---------- 1. o vídeo ---------- */
  const matVideo = material(VIDEO_VERT, VIDEO_FRAG, {}, THREE.NormalBlending);
  const video = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 1, 1), matVideo);
  video.frustumCulled = false; video.renderOrder = 0;
  cena.add(video);

  /* ---------- 2. cacos: grade torta de triângulos ---------- */
  // Monta uma grade de 40 x 22 quadrados levemente tortos e corta cada um em 2 triângulos.
  // Cada triângulo guarda: onde fica na imagem (uv), seu centro e 3 números aleatórios (sorte).
  const CX = P.CACOS_X || 40, CY = P.CACOS_Y || 22;
  const canto = [];                                     // vértices da grade com leve desalinhamento
  for (let y = 0; y <= CY; y++) for (let x = 0; x <= CX; x++) {
    const borda = x === 0 || y === 0 || x === CX || y === CY;
    const j = borda ? 0 : 0.38;
    canto.push([(x + (Math.random() - 0.5) * j) / CX, (y + (Math.random() - 0.5) * j) / CY]);
  }
  const ponto = (x, y) => canto[y * (CX + 1) + x];
  const tris = [];
  for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) {
    const a = ponto(x, y), b = ponto(x + 1, y), c = ponto(x + 1, y + 1), d = ponto(x, y + 1);
    if (Math.random() < 0.5) tris.push([a, b, c], [a, c, d]); else tris.push([a, b, d], [b, c, d]);
  }
  const nv = tris.length * 3;
  const cPos = new Float32Array(nv * 3), cUV = new Float32Array(nv * 2), cCentro = new Float32Array(nv * 2), cSem = new Float32Array(nv * 3);
  tris.forEach((t, i) => {
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
    const s = [Math.random(), Math.random(), Math.random()];
    for (let k = 0; k < 3; k++) {
      const v = i * 3 + k;
      cUV.set(t[k], v * 2); cCentro.set([cx, cy], v * 2); cSem.set(s, v * 3);
    }
  });
  const geoCacos = new THREE.BufferGeometry();
  geoCacos.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  geoCacos.setAttribute('uv', new THREE.BufferAttribute(cUV, 2));
  geoCacos.setAttribute('aCentro', new THREE.BufferAttribute(cCentro, 2));
  geoCacos.setAttribute('aSem', new THREE.BufferAttribute(cSem, 3));
  const matCacos = material(CACOS_VERT, CACOS_FRAG, { uVida: { value: VIDA_CACO } }, THREE.NormalBlending);
  const cacos = new THREE.Mesh(geoCacos, matCacos);
  cacos.frustumCulled = false; cacos.renderOrder = 1;
  cena.add(cacos);

  /* ---------- 3. poeira de luz ---------- */
  // Cada ponto de poeira nasce num lugar aleatório da imagem e tem seus números aleatórios.
  const NP = P.POEIRA || 7000;
  const pUV = new Float32Array(NP * 2), pSem = new Float32Array(NP * 3), pPos = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) {
    pUV[i * 2] = Math.random(); pUV[i * 2 + 1] = Math.random();
    pSem[i * 3] = Math.random(); pSem[i * 3 + 1] = Math.random(); pSem[i * 3 + 2] = Math.random();
  }
  const geoPoeira = new THREE.BufferGeometry();
  geoPoeira.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  geoPoeira.setAttribute('aUV', new THREE.BufferAttribute(pUV, 2));
  geoPoeira.setAttribute('aSem', new THREE.BufferAttribute(pSem, 3));
  const matPoeira = material(POEIRA_VERT, POEIRA_FRAG, { uVida: { value: VIDA_POEIRA } }, THREE.AdditiveBlending);
  const poeira = new THREE.Points(geoPoeira, matPoeira);
  poeira.frustumCulled = false; poeira.renderOrder = 2;
  cena.add(poeira);

  const mats = [matVideo, matCacos, matPoeira];
  // Muda um uniform nos três materiais ao mesmo tempo (vídeo, cacos e poeira ficam sincronizados).
  const definir = (nome, valor) => { for (const m of mats) m.uniforms[nome].value = valor; };

  /* ---------- medidas ---------- */
  let aspAtual = 16 / 9;
  // Calcula onde o retângulo do vídeo fica dentro da tela, para o WebGL desenhar exatamente por cima.
  function ajustar(aspectoVideo) {
    const caixa = canvas.parentElement || canvas;                // o canvas cobre o palco inteiro
    const w = caixa.clientWidth || window.innerWidth, h = caixa.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const aw = (areaVideo && areaVideo.clientWidth) || w, ah = (areaVideo && areaVideo.clientHeight) || h;
    const aspArea = aw / ah;
    let fx = 1, fy = 1;                                           // object-fit: contain dentro da área
    if (aspectoVideo > aspArea) fy = aspArea / aspectoVideo; else fx = aspectoVideo / aspArea;
    definir('uEscala', new THREE.Vector2((aw / w) * fx, (ah / h) * fy));
    const tamMoldura = ((H.MARGEM && H.MARGEM.TAMANHO) || 2.4) * 6;   // igual aos pontos da moldura
    definir('uTamanho', tamMoldura * P.TAMANHO * renderer.getPixelRatio());
  }

  // 0 = sem vinheta (planeta), 1 = oval (mapa), 2 = retangular (naves).
  const tipoVinheta = clip => {
    if (!V.ATIVO || !clip || (V.SEM_VINHETA || []).includes(clip)) return 0;
    return /^nave-/.test(clip) ? 2 : 1;
  };
  // Transforma um <video> em textura do WebGL (atualizada a cada quadro).
  const texturaDe = el => {
    const t = new THREE.VideoTexture(el);
    t.colorSpace = THREE.NoColorSpace;                // valores crus: mesma cor do <video> na tela
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  };
  // Curva de aceleração suave: começa devagar, acelera e chega devagar (sem tranco).
  const curva = x => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;   // suave nos dois extremos

  let ocupado = false;
  // A transição em si: troca o <video> pelo desenho WebGL, anima uS por DURACAO_MS e, no meio,
  // chama aoMeio() (o vídeo novo vai para a frente e começa a tocar). No fim devolve a tela ao <video>.
  async function transicao({ origem, destino, aoMeio }) {
    if (ocupado || origem.readyState < 2 || destino.readyState < 2) { aoMeio && aoMeio(); return; }
    ocupado = true;
    const texA = texturaDe(origem), texB = texturaDe(destino);
    definir('uTexA', texA); definir('uTexB', texB);
    const vinA = tipoVinheta(origem.dataset.clip), vinB = tipoVinheta(destino.dataset.clip);
    aspAtual = (destino.videoWidth || 16) / (destino.videoHeight || 9);
    ajustar(aspAtual);
    definir('uS', 0); definir('uLado', 0); definir('uVinheta', vinA);
    canvas.style.opacity = '1';
    canvas.style.display = 'block';
    texA.needsUpdate = true;                          // vídeo parado não gera quadros novos: envia já
    renderer.render(cena, camera);                    // 1º quadro idêntico ao vídeo da tela
    if (areaVideo) areaVideo.style.opacity = '0';     // a partir daqui o vídeo é desenhado no WebGL

    return new Promise(resolve => {
      const t0 = performance.now();
      let meio = false;
      renderer.setAnimationLoop(() => {
        const p = Math.min(1, (performance.now() - t0) / P.DURACAO_MS);
        if (!meio && p >= 0.5) {
          meio = true;
          definir('uLado', 1); definir('uVinheta', vinB);
          try { aoMeio && aoMeio(); } catch (e) { console.error(e); }
        }
        // 1ª metade: a frente avança e desfaz o vídeo; 2ª metade: volta e monta o novo
        definir('uS', S_MAX * (p < 0.5 ? curva(p / 0.5) : curva((1 - p) / 0.5)));
        // reenvia o quadro do vídeo ativo (o de saída pode estar parado no último quadro)
        (meio ? texB : texA).needsUpdate = true;
        renderer.render(cena, camera);
        if (p >= 1) {
          renderer.setAnimationLoop(null);
          if (areaVideo) areaVideo.style.opacity = '';
          requestAnimationFrame(() => { canvas.style.display = 'none'; });
          texA.dispose(); texB.dispose();
          definir('uTexA', null); definir('uTexB', null);
          ocupado = false;
          resolve();
        }
      });
    });
  }

  // Libera a memória da placa de vídeo (não é usado no dia a dia).
  function liberar() {
    renderer.setAnimationLoop(null);
    geoCacos.dispose(); geoPoeira.dispose(); video.geometry.dispose();
    for (const m of mats) m.dispose();
    renderer.dispose();
  }

  window.addEventListener('resize', () => { if (ocupado) ajustar(aspAtual); });
  return { disponivel: true, transicao, liberar };
}
