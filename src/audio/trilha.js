/* ==========================================================================
 * ARQUIVO: src/audio/trilha.js — trilha sonora em loop que abaixa quando alguém fala
 *
 * POR QUE A MÚSICA NÃO ATRAPALHA O RECONHECIMENTO DE VOZ
 *   1. O microfone é aberto com echoCancellation: o Chrome usa o som que o próprio celular está
 *      tocando como referência e tira esse som do microfone.
 *   2. Quando o detector de fala (VAD) percebe voz, o volume cai para VOLUME_DURANTE_FALA e volta depois.
 *   3. Use música SEM letra: palavras cantadas são o que mais confunde o reconhecimento.
 *
 * USO: criarTrilha({ config, audioContext }) → { iniciar(), falando(sim), definirVolume(v), parar() }
 * Sem o arquivo em config.TRILHA.ARQUIVO, tudo vira silêncio (sem erro).
 * NA OFICINA: troque o arquivo em audio/ e ajuste TRILHA.VOLUME no config.js.
 * ========================================================================== */
export function criarTrilha({ config, audioContext }) {
  const T = config.TRILHA;
  // Versão "muda" usada quando a trilha está desligada: tem as mesmas funções, mas não faz nada.
  const nulo = { iniciar: async () => false, falando() {}, definirVolume() {}, parar() {} };
  if (!T || !T.ATIVO || !audioContext) return nulo;

  // Elemento de áudio comum do navegador, tocando o arquivo em loop.
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  audio.src = T.ARQUIVO;
  let ganho = null, fonte = null, volume = T.VOLUME, ativo = false;

  // Muda o volume aos poucos (em `ms` milissegundos), sem estalo. ganho = controle de volume da Web Audio API.
  function rampa(alvo, ms) {
    if (!ganho) return;
    const t = audioContext.currentTime;
    ganho.gain.cancelScheduledValues(t);
    ganho.gain.setValueAtTime(ganho.gain.value, t);
    ganho.gain.linearRampToValueAtTime(alvo, t + ms / 1000);
  }

  // Liga o caminho do som: arquivo → controle de volume → alto-falante. Começa em 0 e sobe devagar.
  async function iniciar() {
    try {
      fonte = audioContext.createMediaElementSource(audio);
      ganho = audioContext.createGain();
      ganho.gain.value = 0;
      fonte.connect(ganho).connect(audioContext.destination);
      await audio.play();
      ativo = true;
      rampa(volume, 1500);                     // entra suave
      console.log('[trilha] tocando', T.ARQUIVO);
      return true;
    } catch (e) {
      console.log('[trilha] sem música (arquivo ausente ou inválido em', T.ARQUIVO + ')', e && e.name);
      return false;
    }
  }

  return {
    iniciar,
    // Chamado pelo detector de fala: sim = alguém começou a falar (abaixa); não = parou (volta).
    falando(sim) { if (ativo) rampa(sim ? T.VOLUME_DURANTE_FALA : volume, sim ? T.ABAIXAR_MS : T.VOLTAR_MS); },
    definirVolume(v) { volume = Math.max(0, Math.min(1, v)); if (ativo) rampa(volume, 300); },
    parar() { ativo = false; rampa(0, 400); setTimeout(() => audio.pause(), 450); },
  };
}
