/* src/audio/trilha.js — trilha sonora instrumental em loop, que abaixa sozinha quando alguém fala.
 *
 * Por que não atrapalha o Vosk:
 *  1. O microfone é aberto com echoCancellation: o Chrome usa o próprio som que está tocando como
 *     referência e o subtrai do microfone (funciona melhor com o som saindo do próprio aparelho).
 *  2. Quando o detector de fala (VAD) percebe voz, a trilha cai para VOLUME_DURANTE_FALA e volta depois.
 *  3. Use música SEM voz/letra: palavras cantadas são o que mais confunde o reconhecimento.
 *
 * criarTrilha({ config, audioContext }) → { iniciar(), falando(bool), definirVolume(v), parar() }
 * Sem o arquivo em config.TRILHA.ARQUIVO, tudo vira silêncio (nenhum erro).
 */
export function criarTrilha({ config, audioContext }) {
  const T = config.TRILHA;
  const nulo = { iniciar: async () => false, falando() {}, definirVolume() {}, parar() {} };
  if (!T || !T.ATIVO || !audioContext) return nulo;

  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  audio.src = T.ARQUIVO;
  let ganho = null, fonte = null, volume = T.VOLUME, ativo = false;

  function rampa(alvo, ms) {
    if (!ganho) return;
    const t = audioContext.currentTime;
    ganho.gain.cancelScheduledValues(t);
    ganho.gain.setValueAtTime(ganho.gain.value, t);
    ganho.gain.linearRampToValueAtTime(alvo, t + ms / 1000);
  }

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
    falando(sim) { if (ativo) rampa(sim ? T.VOLUME_DURANTE_FALA : volume, sim ? T.ABAIXAR_MS : T.VOLTAR_MS); },
    definirVolume(v) { volume = Math.max(0, Math.min(1, v)); if (ativo) rampa(volume, 300); },
    parar() { ativo = false; rampa(0, 400); setTimeout(() => audio.pause(), 450); },
  };
}
