/* ==========================================================================
 * ARQUIVO: src/voz/captura.worklet.js — captura do microfone em 16 kHz
 *
 * PARA QUE SERVE
 *   O microfone do celular grava normalmente 48 mil amostras por segundo (48 kHz), mas o Vosk e o
 *   detector de fala trabalham com 16 kHz. Este pedaço roda numa thread separada, só de áudio
 *   (AudioWorklet), para não travar a tela: ele reduz a taxa e manda blocos de 512 amostras
 *   (32 milissegundos de som) para o arquivo voz.js.
 *
 * COMO REDUZ A TAXA
 *   A cada 3 amostras de 48 kHz, tira a média e guarda 1 (48 / 16 = 3). A média também funciona
 *   como um filtro simples que suaviza o som — suficiente para reconhecer fala.
 * ========================================================================== */
class Captura16k extends AudioWorkletProcessor {
  // razao = quantas amostras de entrada viram 1 de saída; bloco = onde as amostras de 16 kHz se acumulam.
  constructor() {
    super();
    this.razao = sampleRate / 16000;      // ex.: 3 para 48 kHz
    this.acum = 0; this.soma = 0; this.n = 0;
    this.bloco = new Float32Array(512); this.pos = 0;
    this.total = 0;                       // amostras de 16 kHz emitidas desde o início
  }
  // O navegador chama process() a cada 128 amostras do microfone (alguns milissegundos).
  process(entradas) {
    const canal = entradas[0] && entradas[0][0];
    if (!canal) return true;
    for (let i = 0; i < canal.length; i++) {
      this.soma += canal[i]; this.n++; this.acum += 1;
      if (this.acum >= this.razao) {
        this.acum -= this.razao;
        this.bloco[this.pos++] = this.soma / this.n;
        this.soma = 0; this.n = 0;
        // Bloco cheio: envia para a página (voz.js) e começa outro. `fim` conta quantas amostras já saíram.
        if (this.pos === 512) {
          this.total += 512;
          const b = this.bloco;
          this.port.postMessage({ amostras: b, fim: this.total }, [b.buffer]);
          this.bloco = new Float32Array(512); this.pos = 0;
        }
      }
    }
    // return true = continue rodando.
    return true;
  }
}
// Registra o processador com o nome que voz.js usa ao criar o AudioWorkletNode.
registerProcessor('captura-16k', Captura16k);
