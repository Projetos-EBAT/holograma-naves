/* ==========================================================================
 * ARQUIVO: src/qa.js — atalhos de teste no console do navegador (F12 → Console)
 *
 * PARA QUE SERVE
 *   Testar o app no computador sem precisar falar. Nada disso aparece na tela do holograma.
 *     goto('nave 14 decola')   navega como se a frase tivesse sido ouvida (passa pelo normalizador)
 *     simularFrase('nove 5')   só mostra o que o normalizador entende, sem navegar
 *     rotaCompleta()           nave zero → nave mapa → todas as naves → nave planeta (demora: toca todos os vídeos)
 *     relatorioCache()         o que já está guardado offline e o espaço usado
 *     saude()                  estado da voz (Vosk, VAD) e da navegação
 *     particulas(true|false)   liga/desliga as partículas para comparar
 * ========================================================================== */
// Pendura cada atalho em window.*, para que ele possa ser digitado direto no console.
export function instalarQA({ onTexto, normalizar, intencoes, nav, voz, relatorio, config, setParticulas }) {
  window.goto = t => onTexto(t, { fonte: 'console', conf: 1 });
  window.simularFrase = t => {
    const frase = normalizar(t);
    const r = { entrada: t, frase, destino: frase ? intencoes.get(frase) : null, estadoAtual: nav.estado().atual };
    console.table(r);
    return r;
  };
  window.rotaCompleta = async () => {
    const pad = n => String(n).padStart(2, '0');
    const res = [];
    const passo = async t => { const r = await onTexto(t, { fonte: 'console', conf: 1 }); res.push([t, r, nav.estado().atual]); };
    await passo('nave zero');
    await passo('nave mapa');
    for (let n = 1; n <= config.TOTAL_NAVES; n++) await passo(`nave ${n} decola`);
    await passo('nave planeta');
    console.table(res);
    return res.filter(r => r[1] !== 'ok' && r[1] !== 'ignorado');
  };
  window.relatorioCache = async () => { const r = await relatorio(); console.log(r); return r; };
  window.saude = () => { const r = { voz: voz.saude(), nav: nav.estado() }; console.log(r); return r; };
  window.particulas = on => setParticulas(!!on);
}
