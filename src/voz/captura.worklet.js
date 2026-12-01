/* src/voz/captura.worklet.js — AudioWorkletProcessor (roda na thread de áudio).
 * Converte o microfone (taxa nativa, ex. 48 kHz) para 16 kHz mono Float32 e envia
 * blocos de 512 amostras (32 ms) para a thread principal, com o contador de amostras.
 * Reamostragem: média das amostras de entrada por janela (filtro passa-baixa simples) — suficiente para fala.
 */
class Captura16k extends AudioWorkletProcessor {
  constructor() {
    super();
    this.razao = sampleRate / 16000;      // ex.: 3 para 48 kHz
    this.acum = 0; this.soma = 0; this.n = 0;
    this.bloco = new Float32Array(512); this.pos = 0;
    this.total = 0;                       // amostras de 16 kHz emitidas desde o início
  }
  process(entradas) {
    const canal = entradas[0] && entradas[0][0];
    if (!canal) return true;
    for (let i = 0; i < canal.length; i++) {
      this.soma += canal[i]; this.n++; this.acum += 1;
      if (this.acum >= this.razao) {
        this.acum -= this.razao;
        this.bloco[this.pos++] = this.soma / this.n;
        this.soma = 0; this.n = 0;
        if (this.pos === 512) {
          this.total += 512;
          const b = this.bloco;
          this.port.postMessage({ amostras: b, fim: this.total }, [b.buffer]);
          this.bloco = new Float32Array(512); this.pos = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('captura-16k', Captura16k);
