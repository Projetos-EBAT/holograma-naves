/* ==========================================================================
 * ARQUIVO: src/pwa/selecao.js — tela inicial de escolha do modo (2 botões)
 *
 * PARA QUE SERVE
 *   Antes de qualquer carregamento (microfone, Vosk, vídeos, cache offline), mostra a tela #modos com
 *   os botões Holograma e Navegação Normal (+ Manual e GitHub). Os dois funcionam em qualquer aparelho.
 *   O clique no botão é o "gesto do usuário" que o navegador exige: dentro dele, de forma síncrona,
 *   este arquivo cria o AudioContext (som/microfone), destrava a saída de som e pede tela cheia.
 *
 * MEMÓRIA DA ESCOLHA
 *   O modo fica em sessionStorage: se a página recarregar sozinha (vigia/watchdog), o app volta direto no
 *   mesmo modo, sem a tela de botões (e, se precisar, pede um toque na tela do anel). Ao fechar e abrir o
 *   app de novo (ou com "nave sair"), a tela dos 2 botões volta a aparecer.
 *
 * USO
 *   escolherModo({ tela, config }) → Promise<{ chave, ac | null }>
 *   esquecerModo()                 → apaga a escolha (usado no "nave sair")
 * ========================================================================== */
import { CHAVE_SESSAO } from '../comum/modos.js';

const lerSessao = () => { try { return sessionStorage.getItem(CHAVE_SESSAO); } catch (_) { return null; } };
const gravarSessao = v => { try { sessionStorage.setItem(CHAVE_SESSAO, v); } catch (_) {} };
export function esquecerModo() { try { sessionStorage.removeItem(CHAVE_SESSAO); } catch (_) {} }

export function escolherModo({ tela, config }) {
  const salvo = lerSessao();
  if (salvo && config.MODOS[salvo]) {                // recarga na mesma sessão: segue no mesmo modo
    tela.remove();
    return Promise.resolve({ chave: salvo, ac: null, recarga: true });
  }
  tela.classList.add('on');
  const primeiro = tela.querySelector('[data-modo]');
  if (primeiro) try { primeiro.focus({ preventScroll: true }); } catch (_) {}

  return new Promise(resolve => {
    let feito = false;
    const aoEscolher = ev => {
      if (feito) return;
      const bt = ev.target.closest('[data-modo]');
      if (!bt) return;
      const chave = bt.dataset.modo;
      if (!config.MODOS[chave]) return;
      feito = true;
      ev.preventDefault();
      // --- tudo que exige gesto do usuário acontece aqui, de forma síncrona ---
      let ac = null;
      try {
        ac = new AudioContext(); ac.resume().catch(() => {});
        // buffer mudo: destrava a saída de som no Android/iOS dentro do próprio gesto
        const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050);
        b.connect(ac.destination); b.start(0);
      } catch (_) { ac = null; }
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
        }
      } catch (_) {}
      gravarSessao(chave);
      tela.removeEventListener('click', aoEscolher);
      tela.classList.add('saindo');
      setTimeout(() => tela.remove(), 400);
      resolve({ chave, ac, recarga: false });
    };
    tela.addEventListener('click', aoEscolher);
  });
}
