/* ==========================================================================
 * ARQUIVO: src/estado/navegador.js — EXECUTA o plano da máquina de estados
 *
 * PARA QUE SERVE
 *   Recebe um destino (ex.: 'nave-05'), pede o plano para maquina.js e executa passo a passo:
 *   toca cada vídeo, faz o fade, as bordas ou as partículas, e atualiza onde o app está.
 *
 * DETALHES IMPORTANTES
 *   - busy (ocupado): enquanto uma sequência roda, um comando novo NÃO espera ela acabar: o vídeo que
 *     está tocando é cortado na hora e o app segue para o novo destino a partir da imagem atual
 *     (regras em planoInterrompido(), no maquina.js), inclusive no meio dos voos de volta. Repetir o mesmo comando
 *     enquanto o app já vai para lá não faz nada (quem repete porque achou que não foi ouvido não
 *     reinicia a viagem).
 *   - Pré-carregamento: enquanto um vídeo toca, o próximo já carrega na outra camada do player,
 *     para a troca sair sem tela preta.
 *   - Se um vídeo falhar (arquivo faltando, erro), o app nunca fica travado: vai para o mapa.
 *
 * USO
 *   const nav = criarNavegador({ player, transicao, opcoesPlano, antecedenciaMs, fadeMs, bordasMs })
 *   nav.ir('mapa')  → 'ok' | 'ignorado' (já está lá / comando inválido) | 'ja-indo' | 'trocando' | 'na-fila' | 'falha'
 *   nav.estado()    → { atual, busy, desde, destino, naTela }
 *   nav.parar()     → "nave sair": interrompe a sequência e não aceita mais comandos
 * ========================================================================== */
import { plano, planoInterrompido, estadoAposClipe, ESTADO_INICIAL } from './maquina.js';

export function criarNavegador({ player, transicao = null, opcoesPlano = {}, antecedenciaMs = 0, fadeMs = 700, bordasMs = 1800, log = console }) {
  // atual = onde o app está; busy = executando agora; pendente = comando para depois da sequência.
  // destinoEmCurso = para onde a sequência atual vai; pedido = comando novo que chegou no meio dela.
  // sinal = "botão de corte" do clipe que está tocando.
  // parado = o app foi encerrado ("nave sair"): nada mais toca.
  // naTela/inicioClip = qual clipe está na tela e desde quando (para decidir como sair dele).
  let atual = ESTADO_INICIAL, busy = false, desde = 0, pendente = null;
  let destinoEmCurso = null, pedido = null, sinal = null, naTela = null, inicioClip = 0, parado = false;

  // Cria um sinal de corte: player.tocarPreparado() para de esperar o fim do vídeo quando cortar() é chamado.
  function criarSinal() {
    const sn = { cortado: false, aoCortar: null };
    sn.cortar = () => { if (sn.cortado) return; sn.cortado = true; if (sn.aoCortar) sn.aoCortar(); };
    return sn;
  }

  // true se um comando novo deve interromper agora o clipe `clip` (que tocou `ms` milissegundos).
  function deveCortar(clip, destino, ms) {
    const r = planoInterrompido(clip, destino, opcoesPlano, ms);
    return !!(r && r.cortar);
  }

  // Percorre a lista de passos. Passos de efeito (partículas, fade, bordas) só ligam uma "bandeira";
  // o efeito acontece na hora de tocar o PRÓXIMO vídeo, porque ele precisa saber de qual vídeo para qual.
  async function executar(passosIniciais) {
    let passos = passosIniciais;
    let comParticulas = false, comFade = false, comBordas = false, proximo = null;
    for (let i = 0; i < passos.length; i++) {
      if (parado) return;                           // "nave sair": interrompe a sequência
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
      // Todo clipe pode ser cortado por um comando novo (quando a regra de planoInterrompido manda cortar)
      // e por "nave sair".
      sinal = criarSinal();
      if (pedido && deveCortar(passo.clip, pedido, 0)) sinal.cortar();  // chegou durante o efeito: corta já
      if (parado) sinal.cortar();
      opc.sinal = sinal;
      // enquanto este clipe toca, o próximo já é carregado na outra camada (a troca sai sem espera)
      const vemCorte = passos[i + 1] && passos[i + 1].tipo === 'clip';      // próximo clipe sem efeito (corte direto)
      const seguinte = vemCorte ? passos[i + 1] : (vemTransicao || vemFade || vemBordas ? passos[i + 2] : null);
      // Assim que este vídeo começar a tocar, já carrega o seguinte na camada de trás
      // (a não ser que um comando novo já tenha cortado este clipe: aí o "seguinte" mudou).
      const sinalDeste = sinal;
      if (seguinte) opc.aoComecar = () => {
        if (sinalDeste.cortado) return;
        proximo = player.prepararPrimeiroQuadro(seguinte.clip).catch(() => null);
      };
      // A partir daqui este clipe é o que está (ou vai estar) na tela.
      naTela = passo.clip; inicioClip = performance.now();
      // Mapa → nave: as bordas do vídeo atual somem e revelam o próximo.
      if (comBordas) {
        // as bordas do vídeo atual esmaecem até o próximo (já tocando por trás) aparecer inteiro
        let el = proximo ? await proximo : null;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        inicioClip = performance.now();
        await player.dissolverBordas(el, bordasMs);
        await player.tocarPreparado(el, opc);
        comBordas = false;
      // Fade: escurece o atual e clareia o próximo.
      } else if (comFade) {
        // fade out do clipe atual (ainda tocando) e fade in do próximo, já tocando
        let el = proximo ? await proximo : null;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        await player.esmaecerFrente(fadeMs);
        inicioClip = performance.now();
        await player.clarear(el, fadeMs);
        await player.tocarPreparado(el, opc);
        comFade = false;
      // Partículas: o quadro atual explode e o próximo vídeo se forma com elas.
      } else if (comParticulas) {
        let el = proximo ? await proximo : null;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        try { await transicao(player.quadroAtual(), el); }
        catch (e) { log.warn('[nav] transição falhou, seguindo sem partículas', e); }
        inicioClip = performance.now();
        await player.tocarPreparado(el, opc);
        comParticulas = false;
      // Corte direto: o próximo já estava carregado, entra na hora.
      } else if (proximo) {
        // corte direto: o clipe já está carregado na outra camada, entra sem espera
        let el = await proximo;
        proximo = null;
        if (!el || el.dataset.clip !== passo.clip) el = await player.prepararPrimeiroQuadro(passo.clip);
        inicioClip = performance.now();
        await player.tocarPreparado(el, opc);
      } else {
        inicioClip = performance.now();
        await player.tocar(passo.clip, opc);
      }
      sinal = null;
      if (parado) return;
      // Atualiza onde o app está (vídeos de retorno "-v" não são lugar de parada).
      const e = estadoAposClipe(passo.clip);
      if (e) atual = e;

      // Chegou um comando novo enquanto este clipe tocava? Troca o resto do plano pelo caminho novo.
      if (pedido) {
        const novo = pedido; pedido = null;
        const r = planoInterrompido(passo.clip, novo, opcoesPlano, performance.now() - inicioClip);
        if (r) {
          log.log(`[nav] comando no meio do caminho: ${destinoEmCurso} → ${novo} (a partir de ${passo.clip})`);
          passos = r.passos; i = -1;
          destinoEmCurso = novo; desde = Date.now();
          comParticulas = comFade = comBordas = false;
          continue;
        }
        pendente = novo;                            // não dá para trocar agora: roda no fim
      }
    }
  }

  // Plano de emergência se um vídeo falhar: tenta o mapa; se nem o mapa der, mostra o planeta parado.
  async function recuperar(erro) {
    log.error('[nav] falha na sequência, indo para estado seguro', erro);
    // estado seguro: mapa (é o único estado sem vídeo de saída e acessível de qualquer lugar)
    try { await player.tocar('mapa'); atual = 'mapa'; return; }
    catch (e2) { log.error('[nav] mapa também falhou', e2); }
    try { await player.mostrarPrimeiroQuadro('iniciar'); atual = 'repouso'; }
    catch (e3) { log.error('[nav] sem vídeo seguro disponível; mantendo estado', atual, e3); }
  }

  // Ponto de entrada: pede o plano, marca ocupado, executa e, no fim, roda o comando que ficou na fila.
  async function ir(destino) {
    if (parado) return 'ignorado';
    if (busy) {
      // repetir o destino para onde o app já está indo não reinicia nada
      if (destino === destinoEmCurso) return 'ja-indo';
      pedido = destino;                             // só o último comando vale
      if (sinal && deveCortar(naTela, destino, performance.now() - inicioClip)) sinal.cortar();  // corta o clipe da tela
      return 'trocando';
    }
    const passos = plano(atual, destino, opcoesPlano);
    if (!passos.length) return 'ignorado';
    busy = true; desde = Date.now(); destinoEmCurso = destino; pedido = null;
    try {
      await executar(passos);
      return 'ok';
    } catch (e) {
      if (parado) return 'parado';
      await recuperar(e);
      return 'falha';
    } finally {
      busy = false; destinoEmCurso = null; sinal = null;
      if (pedido) { pendente = pedido; pedido = null; }
      if (pendente) {
        const p = pendente; pendente = null;
        setTimeout(() => { ir(p).then(r => log.log(`[nav] comando da fila: ${p} (${r})`)); }, 0);
      }
    }
  }

  // "nave sair": para tudo e não aceita mais comandos.
  function parar() {
    parado = true; pedido = null; pendente = null;
    if (sinal) sinal.cortar();
  }

  return { ir, parar, estado: () => ({ atual, busy, desde, destino: destinoEmCurso, naTela }) };
}
