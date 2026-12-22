# CLAUDE.md — Holograma Naves do Conhecimento

PWA mobile-first, 100% offline, para quiosque Android com projeção holográfica. Mostra os vídeos das
32 Naves do Conhecimento do Rio de Janeiro e é controlado **só por voz** (Vosk pt, gramática fechada). Publicado no GitHub Pages; instala como PWA e roda sem internet.
Responda e documente em **português do Brasil**.

## Regras invioláveis
1. **Sem textos, menus ou botões visíveis** na interface. Fundo sempre `#000000`. Exceções pedidas pela usuária (2026-12-04): a tela inicial de escolha do modo (`#modos`, 2 botões desde 2026-12-21 + Manual + GitHub; em 2026-12-06 também o rodapé com créditos e o badge da licença CC BY-NC-SA 4.0) e a página `manual.html`; (2026-12-05) a tela branca de ajuda ("nave ajuda", `#ajuda`) e o texto fixo no canto *Dúvidas? fale "nave ajuda"* (`#dica`).
2. **Zero rede em runtime**: nada de CDN, fontes externas ou APIs. Todo asset fica em `lib/`, `model/`, `videos/` e entra no cache do `sw.js`.
3. Nunca editar `videos/*.mp4`, `model/*` ou `lib/vosk.js` sem autorização da usuária (em 2026-12-01 ela autorizou converter os vídeos para 720p; ao trocar vídeos, aumentar `CACHE_VERSOES.VIDEOS`). Arquivos sem uso saem do repositório (o histórico fica no git).
4. Contratos entre módulos (seção 2.4 de `01_ENTREGA_OPUS_ARQUITETURA.md`) só mudam com o `arquiteto-revisor`.
5. Uma tarefa do backlog (`Txx`) por sessão. Ao terminar, atualizar `STATUS.md`.
6. Nada de código de produção sem o **APROVADO** do usuário para a fase em curso.

## Mapa do projeto
| Caminho | Papel |
|---|---|
| `index.html` | Markup mínimo: 2 `<video>`, `<canvas>` de partículas, overlay de toque |
| `config.js` | Fonte única de constantes (`TOTAL_NAVES`, timeouts, `VOZ`, `PARTICULAS`, `CACHE_VERSOES`); lido pela página e pelo SW |
| `sw.js` | Cache offline (app / modelos / vídeos), Range 206 |
| `src/comum/intencoes.js` | Frase canônica → destino; gera a gramática do Vosk |
| `src/estado/` | `maquina.js` (puro, `plano()`) e `navegador.js` (executa, `busy`) |
| `src/video/player.js` | 2 camadas de vídeo, timeouts |
| `src/visual/` | Partículas em espiral (Three.js `Points` + shaders); `ajuda.js` = tela branca de ajuda (canvas 2D) e a explosão que a fecha |
| `src/comum/ajuda.js` | Texto da tela de ajuda por modo (`textoAjuda()`); valores de tempo em `config.js → AJUDA` |
| `src/voz/` | AudioWorklet, Vosk, Silero VAD (abaixa a trilha), normalizador |
| `src/comum/modos.js` | Os 2 modos (`holograma`, `normal`), iguais em qualquer aparelho (celular, tablet, notebook, TV); o aparelho só decide a pasta dos vídeos: `resolverModo()`, `configDoModo()`; valores em `config.js → MODOS` |
| `src/pwa/selecao.js` | Tela de escolha do modo; o clique é o gesto que libera som/tela cheia; modo em `sessionStorage` (recarga mantém, "nave sair" apaga) |
| `manual.html` | Manual de uso (modos, comandos, naves), no cache offline |
| `src/pwa/quiosque.js` | Overlay de toque e tela de carregamento (planeta) até a voz ficar pronta, fullscreen, Wake Lock, `storage.persist()`, watchdog, `encerrar()` ("nave sair") |
| `videos/` | `iniciar`, `iniciar-v`, `mapa`, `nave-NN`, `nave-NN-v` (720p H.264 sem áudio, GOP 1 s, faststart; ~240 MB) |
| `videos-original/` | Mesmos nomes em 1080p (~700 MB), só no notebook/PC (nos 2 modos). **Fora do git** (`.gitignore`): com ela o site do GitHub Pages passaria de 1 GB. Sem a pasta no servidor, o app usa `videos/` |
| `src/qa.js` | Ajudantes de teste no console |
| `lib/three`, `lib/ort` | Three.js r187 e ONNX Runtime Web WASM (asyncify, para o VAD) — locais |
| `model/` | Vosk `.tar.gz`, `silero_vad_v5.onnx` |
| `audio/trilhaSonora.mp3` | Trilha instrumental (`src/audio/trilha.js`) |
| `.nojekyll` | Faz o GitHub Pages servir os arquivos como estão |
| `servidor.py` | Servidor de teste (MIME certo + Range) |
| `COMO_TESTAR.md` | Passo a passo PC/celular |
| `README.md` | Apresentação, tecnologias, uso e créditos |


## Regra de navegação (resumo)
Estados: `repouso` (1º quadro de iniciar.mp4), `iniciar` (planeta), `mapa`, `nave-NN`. Partículas só ao SAIR de uma nave:
nave → outra nave = partículas → `nave-NN-v` (se forma com as partículas) → nova nave; nave → mapa = partículas → `nave-NN-v` → fade → `mapa`.
Mapa/planeta → nave = bordas do mapa esmaecem (passo `bordas`, `VIDEO.BORDAS_MS`). "nave mapa" na tela inicial = `iniciar` → fade → `mapa` (para no mapa).
"nave planeta": [partículas → `nave-NN-v`] → `iniciar-v.mp4` → fade → `iniciar.mp4` → fade → `mapa` (para no mapa). `iniciar.mp4` começa aos 2 s (`VIDEO.PULAR_INICIO`: o começo é o planeta parado). Naves, mapa e 99 funcionam de qualquer tela (desde o planeta). Comando dito durante uma sequência (`busy`) corta o vídeo em andamento e segue para o novo destino (`planoInterrompido()` em `maquina.js`); repetir o destino em curso é ignorado. Voos de volta (`-v`) tocam a `VIDEO.VELOCIDADE_RETORNO`.
Regras completas: cabeçalho de `src/estado/maquina.js`.

## Comandos de voz
"nave mapa" → inicia na tela inicial (iniciar.mp4 → mapa) e vai ao mapa de qualquer tela ("nave zero" retirado a pedido da usuária em 2026-12-04); "nave planeta" → recomeça (planeta → mapa); ("mapa" sozinho e "nave noventa e nove" foram retirados a pedido da usuária);
"nave um decola" … "nave trinta e dois decola" → naves (o "decola" fecha o comando: sem ele, nave não vale; pedido da usuária para "vinte e cinco" não disparar "cinco"); comandos gerais sem "decola". "nave ajuda" → tela branca com os comandos do modo (nos 2 modos; com ela aberta, qualquer outro comando a fecha com explosão de partículas e então é executado; tratado em `onTexto()` do `main.js`, não passa pela máquina de estados). "nave menu" → volta à tela dos 2 modos (`voltarAoMenu()` em `main.js`: esquece o modo e recarrega; nos 2 modos). "nave sair" → fecha o app (`encerrar()` em `main.js`; no computador e na TV, se a aba não fechar, volta à tela dos modos; no celular, tela preta). As naves valem nos 2 modos e em qualquer aparelho. `[unk]` no meio de um comando é recusado pelo normalizador. Comandos parecidos no fim (`frasesComParecido()`, hoje lista vazia) só valeriam pelo final; o fim da fala detectado pelo VAD força o final (`VOZ.FECHAR_NO_SILENCIO`). Variantes aceitas: `catorze/quatorze`, `dezesseis/dezasseis`,
`dezessete/dezassete`, `dezenove/dezanove`. Todas as palavras existem no vocabulário do `vosk-model-small-pt-0.3`.

## Holograma
O celular fica deitado sobre uma placa refletora (Pepper's ghost): preto = transparente. `config.js → HOLOGRAMA`
controla escala, espelhamento, giro, borda e partículas da margem (`src/visual/margem.js`). Trilha: `src/audio/trilha.js`.

## Hierarquia de agentes (Opus → Sonnet → Haiku)
Delegue sempre ao agente de menor custo que cobre o escopo:

| Tipo de tarefa | Agente | Modelo |
|---|---|---|
| Arquitetura, contratos, bug difícil (áudio/WASM/WebGL/memória), spike, revisão de marco | `arquiteto-revisor` | opus |
| Captura de áudio, Vosk, VAD, normalizador, intenções | `eng-voz-hibrida` | sonnet |
| Máquina de estados, player de vídeo, partículas WebGL | `eng-visual-particulas` | sonnet |
| `sw.js`, cache, Wake Lock, persist, overlay, watchdog | `eng-pwa-quiosque` | sonnet |
| Limpeza, scripts, manifest, constantes, helpers de console, `STATUS.md` | `ops-suporte-qa` | haiku |

Escalonamento: um agente que precise sair do seu escopo para e devolve `ESCALAR: <agente> — motivo`.
A sessão principal reencaminha; agentes não chamam outros agentes.

## Como testar
- Servidor local: `python servidor.py` na raiz → `http://localhost:8080` (não use `python -m http.server` no Windows: MIME de `.js`).
- Console: `goto('nave dois decola')`, `goto('nave mapa')`, `goto('nave ajuda')`, `simularFrase`, `saude()`, `relatorioCache()`, `particulas(false)`, `rotaCompleta()`.
- Testes puros: `node --test`.
- Tablet: `adb reverse tcp:8080 tcp:8080`, abrir no Chrome Android, depurar em `chrome://inspect`.
- Offline: DevTools → Application → Service Workers → Offline; recarregar e navegar por todas as rotas.
- O usuário trabalha no Windows: scripts `.sh` rodam no Git Bash/WSL.

## Documentos
- `00_BRIEFING_OPUS_NAVES.md` — briefing original (não editar).
- `01_ENTREGA_OPUS_ARQUITETURA.md` — auditoria, arquitetura, contratos, backlog.
- `STATUS.md` — estado vivo do projeto.
