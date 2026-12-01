/* src/estado/navegador.js — executa o plano da máquina de estados (efeitos: vídeo e partículas).
 * - busy: o último comando dito durante a sequência fica guardado e roda assim que ela termina ('na-fila').
 * - Falha no meio (erro/timeout de vídeo): nunca fica preso; vai para um estado seguro (A4).
 *
 * criarNavegador({ player, transicao?, opcoesPlano, log? })
 *   .ir(destino)   → Promise<'ok' | 'ignorado' | 'na-fila' | 'falha'>
 *   .estado()      → { atual, busy, desde }
 * transicao(origemEl, destinoEl) → Promise  (partículas; no meio, o destino vai para a frente e já começa a tocar)
 * antecedenciaMs: quanto antes do fim do clipe de saída a transição começa (metade da transição)
 */
import { plano, estadoAposClipe, ESTADO_INICIAL } from './maquina.js';

export function criarNavegador({ player, transicao = null, opcoesPlano = {}, antecedenciaMs = 0, fadeMs = 700, bordasMs = 1800, log = console }) {
  let atual = ESTADO_INICIAL, busy = false, desde = 0, pendente = null;

  async function executar(passos) {
    let comParticulas = false, comFade = false, comBordas = false, proximo = null;
    for (let i = 0; i < passos.length; i++) {
      const passo = passos[i];
      if (passo.tipo === 'particulas') { comParticulas = !!transicao; continue; }
      if (passo.tipo === 'fade') { comFade = true; continue; }
      if (passo.tipo === 'bordas') { comBordas = true; continue; }
      const vemFade = passos[i + 1] && passos[i + 1].tipo === 'fade' && passos[i + 2];
      const vemBordas = passos[i + 1] && passos[i + 1].tipo === 'bordas' && passos[i + 2];
      // se depois deste clipe vem uma transição, ela começa um pouco antes do fim (vídeo ainda tocando),
      // para as partículas ficarem centradas exatamente na troca
      const vemTransicao = transicao && passos[i + 1] && passos[i + 1].tipo === 'particulas' && passos[i + 2];
      const opc = { antecedenciaMs: vemTransicao ? antecedenciaMs : (vemFade ? fadeMs : 0) };
      // enquanto este clipe toca, o próximo já é carregado na outra camada (a troca sai sem espera)
      const vemCorte = passos[i + 1] && passos[i + 1].tipo === 'clip';      // próximo clipe sem efeito (corte direto)
      const seguinte = vemCorte ? passos[i + 1] : (vemTransicao || vemFade || vemBordas ? passos[i + 2] : null);
      if (seguinte) opc.aoComecar = () => { proximo = player.prepararPrimeiroQuadro(seguinte.clip).catch(() => null); };
      if (comBordas) {
        // as bordas do vídeo atual esmaecem até o próximo (já tocando por trás) aparecer inteiro
        let el = proximo ? await proximo : null;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        await player.dissolverBordas(el, bordasMs);
        await player.tocarPreparado(el, opc);
        comBordas = false;
      } else if (comFade) {
        // fade out do clipe atual (ainda tocando) e fade in do próximo, já tocando
        let el = proximo ? await proximo : null;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        await player.esmaecerFrente(fadeMs);
        await player.clarear(el, fadeMs);
        await player.tocarPreparado(el, opc);
        comFade = false;
      } else if (comParticulas) {
        let el = proximo ? await proximo : null;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        try { await transicao(player.quadroAtual(), el); }
        catch (e) { log.warn('[nav] transição falhou, seguindo sem partículas', e); }
        await player.tocarPreparado(el, opc);
        comParticulas = false;
      } else if (proximo) {
        // corte direto: o clipe já está carregado na outra camada, entra sem espera
        let el = await proximo;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        await player.tocarPreparado(el, opc);
      } else {
        await player.tocar(passo.clip, opc);
      }
      const e = estadoAposClipe(passo.clip);
      if (e) atual = e;
    }
  }

  async function recuperar(erro) {
    log.error('[nav] falha na sequência, indo para estado seguro', erro);
    // estado seguro: mapa (é o único estado sem vídeo de saída e acessível de qualquer lugar)
    try { await player.tocar('mapa'); atual = 'mapa'; return; }
    catch (e2) { log.error('[nav] mapa também falhou', e2); }
    try { await player.mostrarPrimeiroQuadro('iniciar'); atual = 'repouso'; }
    catch (e3) { log.error('[nav] sem vídeo seguro disponível; mantendo estado', atual, e3); }
  }

  async function ir(destino) {
    if (busy) { pendente = destino; return 'na-fila'; }   // só o último comando vale
    const passos = plano(atual, destino, opcoesPlano);
    if (!passos.length) return 'ignorado';
    busy = true; desde = Date.now();
    try {
      await executar(passos);
      return 'ok';
    } catch (e) {
      await recuperar(e);
      return 'falha';
    } finally {
      busy = false;
      if (pendente) {
        const p = pendente; pendente = null;
        setTimeout(() => { ir(p).then(r => log.log(`[nav] comando da fila: ${p} (${r})`)); }, 0);
      }
    }
  }

  return { ir, estado: () => ({ atual, busy, desde }) };
}
