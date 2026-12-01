/* src/visual/shaders.js — transição "vídeo que se fragmenta".
 * SAÍDA: o próprio vídeo (textura ao vivo) se quebra do centro para as bordas; cacos com pedaços da
 *        imagem e poeira de luz se espalham para todos os lados, girando, até a moldura.
 * ENTRADA: o caminho inverso — os mesmos cacos e a poeira voltam de onde pararam na moldura,
 *        desaceleram ao chegar e se encaixam, das bordas para o centro, formando o vídeo novo.
 *
 * uS = posição da "frente" de desintegração (0 = vídeo inteiro; cresce até tudo ter se soltado e
 * sumido). Cada ponto da imagem se solta quando uS passa por varredura(uv) — a mesma função nos
 * três shaders, então vídeo, cacos e poeira ficam sincronizados.
 */

const COMUM = /* glsl */`
  uniform float uS;
  uniform float uLado;         // 0 = vídeo que sai (textura A); 1 = vídeo que entra (B)
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform vec2  uEscala;       // retângulo do vídeo dentro do palco (coordenadas -1..1)

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // distância ao centro (0 no meio, 1 nos cantos)
  float raio(vec2 uv) { return length((uv - 0.5) * vec2(1.0, 0.5625)) / 0.5737; }
  // quando cada ponto se solta (saída: do centro para as bordas). Na entrada é a mesma função com o
  // tempo invertido: cada pedaço volta pelo mesmo caminho e as bordas se encaixam antes do centro.
  float varredura(vec2 uv) {
    float r = raio(uv);
    return 0.72 * r + 0.20 * ruido(uv * vec2(5.0, 3.0)) + 0.08 * ruido(uv * vec2(19.0, 11.0));
  }
  // direção para fora do centro, com um desvio aleatório
  vec2 direcao(vec2 uvCentro, float sorte) {
    vec2 d = (uvCentro - 0.5) * vec2(1.0, 0.5625);
    float ang = atan(d.y, d.x + 1e-5) + (sorte - 0.5) * 1.2;
    return vec2(cos(ang), sin(ang));
  }
  vec3 amostra(vec2 uv) { return uLado < 0.5 ? texture2D(uTexA, uv).rgb : texture2D(uTexB, uv).rgb; }
`;

/* ---------- 1. o vídeo (igual ao da tela: filtro, borda em degradê e vinheta) ---------- */
export const VIDEO_VERT = /* glsl */`
  uniform vec2 uEscala;
  varying vec2 vUV;
  void main() {
    vUV = uv;
    gl_Position = vec4((uv * 2.0 - 1.0) * uEscala, 0.0, 1.0);
  }
`;

export const VIDEO_FRAG = /* glsl */`
  ${COMUM}
  uniform float uContraste;
  uniform float uSaturacao;
  uniform float uBrilhoCss;
  uniform float uBorda;
  uniform float uVinheta;            // 0 nenhuma, 1 oval (mapa), 2 retangular (naves)
  uniform float uVRaio;
  uniform float uVForca;
  uniform float uVEsq;
  uniform float uVBorda;
  varying vec2 vUV;

  float vinheta(vec2 uv) {
    if (uVinheta < 0.5) return 0.0;
    if (uVinheta < 1.5) {
      float d = length((uv - 0.5) * 2.0);
      float meio = uVRaio + (1.0 - uVRaio) * 0.5;
      if (d <= uVRaio) return 0.0;
      if (d <= meio) return mix(0.0, uVForca * 0.55, (d - uVRaio) / (meio - uVRaio));
      return mix(uVForca * 0.55, uVForca, clamp((d - meio) / (1.0 - meio), 0.0, 1.0));
    }
    float x = uv.x, y = 1.0 - uv.y;   // y a partir do topo, como no CSS
    float e = x < uVEsq * 0.45 ? mix(uVForca, uVForca * 0.45, x / (uVEsq * 0.45))
                               : mix(uVForca * 0.45, 0.0, clamp((x - uVEsq * 0.45) / (uVEsq * 0.55), 0.0, 1.0));
    float dir = mix(uVForca, 0.0, clamp((1.0 - x) / uVBorda, 0.0, 1.0));
    float cima = mix(uVForca, 0.0, clamp(y / (uVBorda * 1.6), 0.0, 1.0));
    float baixo = mix(uVForca, 0.0, clamp((1.0 - y) / (uVBorda * 1.6), 0.0, 1.0));
    return 1.0 - (1.0 - e) * (1.0 - dir) * (1.0 - cima) * (1.0 - baixo);
  }

  void main() {
    float resto = varredura(vUV) - uS;           // > 0: ainda não se soltou
    if (resto <= 0.0) discard;
    vec3 c = amostra(vUV);
    c = (c - 0.5) * uContraste + 0.5;              // mesmo filtro do CSS
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = clamp(mix(vec3(l), c, uSaturacao) * uBrilhoCss, 0.0, 1.0) * (1.0 - vinheta(vUV));
    // fio de luz na borda que está se desfazendo
    float aceso = (1.0 - smoothstep(0.0, 0.03, resto)) * step(0.001, uS);
    c += vec3(0.55, 0.85, 1.0) * aceso * 0.8;
    float m = clamp(min(vUV.x, 1.0 - vUV.x) / uBorda, 0.0, 1.0) * clamp(min(vUV.y, 1.0 - vUV.y) / uBorda, 0.0, 1.0);
    gl_FragColor = vec4(c * m, m);
  }
`;

/* ---------- 2. cacos (triângulos com pedaços da imagem) ---------- */
export const CACOS_VERT = /* glsl */`
  ${COMUM}
  uniform float uVida;
  uniform float uDispersao;
  attribute vec2 aCentro;     // centro do caco (uv)
  attribute vec3 aSem;        // sementes aleatórias por caco
  varying vec2 vUV;
  varying float vAlpha;
  varying float vAceso;

  void main() {
    vUV = uv;
    float a = clamp((uS - varredura(aCentro)) / uVida, 0.0, 1.0);    // 0 = no lugar; 1 = longe
    float vivo = step(0.0001, a);
    vec2 local = (uv - aCentro) * 2.0 * uEscala;
    vec2 centro = (aCentro * 2.0 - 1.0) * uEscala;
    vec2 dir = direcao(aCentro, aSem.x) * uEscala / max(uEscala.x, uEscala.y);
    // mesmo caminho na saída e na volta (na volta, a idade "a" diminui: o caco refaz o trajeto)
    float ea = a * a * (3.0 - 2.0 * a);
    vec2 pos = centro + dir * ea * uDispersao * (0.45 + 0.9 * aSem.z);
    float ang = ea * (aSem.x - 0.5) * 4.5;
    float tombo = cos(ea * aSem.y * 3.5);
    float escala = 1.0 - 0.55 * ea;
    // na volta os cacos aparecem antes (ainda longe), para o caminho de chegada ficar visível
    vAlpha = vivo * pow(1.0 - a, uLado < 0.5 ? 1.3 : 0.7);
    float c = cos(ang), s = sin(ang);
    local = vec2(c * local.x - s * local.y, s * local.x + c * local.y);
    local.y *= mix(1.0, tombo, vivo);
    local *= escala;
    vAceso = vivo * (1.0 - smoothstep(0.0, 0.25, a));
    gl_Position = vec4(pos + local, 0.0, 1.0);
  }
`;

export const CACOS_FRAG = /* glsl */`
  ${COMUM}
  uniform float uContraste;
  uniform float uSaturacao;
  varying vec2 vUV;
  varying float vAlpha;
  varying float vAceso;
  void main() {
    if (vAlpha <= 0.003) discard;
    vec3 c = amostra(vUV);
    c = (c - 0.5) * uContraste + 0.5;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = clamp(mix(vec3(l), c, uSaturacao) * 1.12, 0.0, 1.0);
    c = mix(c, vec3(0.75, 0.92, 1.0), 0.35 * vAceso);
    gl_FragColor = vec4(c * vAlpha, vAlpha);
  }
`;

/* ---------- 3. poeira (pontos de luz, no estilo das partículas da moldura) ---------- */
export const POEIRA_VERT = /* glsl */`
  ${COMUM}
  uniform float uVida;
  uniform float uDispersao;
  uniform float uTamanho;
  uniform vec3 uCor0;
  uniform vec3 uCor1;
  uniform vec3 uCor2;
  attribute vec2 aUV;
  attribute vec3 aSem;
  varying vec3 vCor;
  varying float vAlpha;

  void main() {
    float a = clamp((uS - varredura(aUV) + 0.01) / uVida, 0.0, 1.0);
    vec2 base = (aUV * 2.0 - 1.0) * uEscala;
    vec2 dir = direcao(aUV, aSem.y) * uEscala / max(uEscala.x, uEscala.y);
    float ea = a * a * (3.0 - 2.0 * a);             // mesmo caminho na saída e na volta
    vec2 pos = base + dir * ea * uDispersao * (0.6 + 1.4 * aSem.x)
        + vec2(sin(ea * 4.0 + aSem.z * 40.0), cos(ea * 3.0 + aSem.x * 30.0)) * 0.03 * ea;
    vec3 img = amostra(aUV);
    float q = aSem.z * 3.0;
    vec3 pal = q < 1.0 ? uCor0 : (q < 2.0 ? uCor1 : uCor2);
    vCor = mix(img * 1.4, pal, 0.45) + 0.15;
    vAlpha = step(0.0001, a) * sin(3.14159 * min(1.0, a * 1.6 + 0.15)) * (0.4 + 0.6 * aSem.y);
    gl_Position = vec4(pos, 0.0, 1.0);
    gl_PointSize = uTamanho * (0.35 + aSem.x * aSem.x);
  }
`;

export const POEIRA_FRAG = /* glsl */`
  varying vec3 vCor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = (d < 0.125 ? mix(1.0, 0.55, d / 0.125) : mix(0.55, 0.0, clamp((d - 0.125) / 0.375, 0.0, 1.0))) * vAlpha;
    if (a <= 0.003) discard;
    gl_FragColor = vec4(vCor * a, a);
  }
`;
