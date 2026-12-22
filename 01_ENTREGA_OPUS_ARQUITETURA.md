# Entrega 01 (Opus): auditoria, arquitetura, agentes, backlog e STATUS

> Resposta ao `00_BRIEFING_OPUS_NAVES.md`. Nenhum arquivo da aplicação foi alterado.
> Arquivos novos criados: este documento, `CLAUDE.md`, `STATUS.md` e `.claude/agents/*.md` (5 agentes).
> Próximo passo: aguardar **APROVADO**.

---

## 1. Auditoria do código atual

### 1.1 Inventário verificado

| Item | Situação real |
|---|---|
| `videos/` | 67 arquivos, 699 MB: `iniciar`, `iniciar-v`, `mapa`, `nave-01..32` e `nave-01..32-v`. **Não existe `nave-33`** nem `mapa-v`. Todos H.264 1920×1080 a 30 fps **com faixa de áudio AAC**; duração de 3,1 s (`mapa`) a 12,9 s (`iniciar`), naves entre ~4,7 s e ~8,5 s. |
| `lib/vosk.js` | vosk-browser 0.0.8 (5,5 MB, WASM embutido). **Idêntico byte a byte** a `package/dist/vosk.js`. |
| `model/vosk-model-small-pt-0.3.tar.gz` | 31 MB, é o que o app carrega. |
| `model/vosk-model-small-pt-0.3/` | 52 MB, cópia descompactada **não usada** pelo app (vosk-browser exige o `.tar.gz`). |
| `package/` | Pacote npm completo do vosk-browser (README, `.d.ts`, `package.json`). Não usado em runtime. |
| `icons/` | PNG 192 e 512 válidos, mas com 208 B e 863 B: são placeholders de cor sólida. |
| Vocabulário do Vosk | Extraí a tabela de símbolos do `Gr.fst`: **todas** as palavras da gramática existem no modelo (`nave`, `mapa`, `um`…`trinta`, `três`/`tres`, `catorze`/`quatorze`, `dezesseis`/`dezasseis`, `dezessete`/`dezassete`, `dezenove`/`dezanove`, `iniciar`, `início`/`inicio`, `voltar`, `zero`). Atenção: `nove` e `nave` também existem, o que confirma o risco de confusão “nave”↔“nove”. |

### 1.2 `index.html` (178 linhas, tudo inline)

**O que existe e funciona bem (reaproveitar):**
- Player com **2 camadas `<video>`** e troca só depois de `frames(2)`: evita quadro preto entre clipes. Libera o vídeo antigo com `removeAttribute('src'); load()` (bom para memória).
- `plano(destino)` já implementa a regra do briefing: `[<atual>-v, <destino>]`. Exemplos: `nave-02 → nave-05` = `nave-02-v, nave-05`; `nave-02 → mapa` = `nave-02-v, mapa`; `nave-02 → inicio` = `nave-02-v, iniciar-v`; `mapa → inicio` = `iniciar-v` (não há `mapa-v`); `inicio → mapa` = `iniciar, mapa`.
- `busy` ignora comandos durante a sequência; destino igual ao atual não reinicia (`plano` retorna `[]`).
- Gerador `extenso(n)` + gramática fechada com `[unk]` e variantes `quatorze/dezasseis/dezassete/dezanove`.
- `window.goto('nave dois')` para teste pelo console.
- Tela de toque destrava fullscreen, Wake Lock e microfone.

**Problemas encontrados (por gravidade):**

| # | Grav. | Problema | Onde |
|---|---|---|---|
| A1 | Alta | `ready()` espera `canplaythrough`/`error` **sem timeout**. Se nenhum dos dois disparar (comum com SW + Range em aparelho lento), `busy` fica `true` para sempre e o quiosque para de responder à voz. | L69-73, L122-136 |
| A2 | Alta | Comandos de início/retorno incompletos: o briefing pede `inicio`, `voltar`, `iniciar`; o código tem `iniciar`, `iniciar zero`, `nave zero`. E no estado `inicio` o comando `iniciar` **não faz nada** (`plano` só aceita `mapa` a partir do início). Quem diz “iniciar” na tela inicial não vê reação. | L47-51, L106 |
| A3 | Média | `ScriptProcessorNode` (obsoleto, roda na thread principal, compete com o vídeo/WebGL). Áudio enviado a 48 kHz sem `setWords(true)` e **sem checagem de confiança**; qualquer ruído que a gramática fechada “encaixe” vira comando. | L154-161 |
| A4 | Média | `estadoDoClip()` marca `iniciar` e qualquer `-v` como `mapa`. Se a sequência falhar no meio (ex.: `nave-02-v` ok, `iniciar-v` falha), o estado diz `mapa` mas a tela mostra o último quadro de `nave-02-v`. Melhor: estado só muda ao concluir a sequência inteira, e falha leva a um estado seguro. | L116-120 |
| A5 | Média | Wake Lock é pedido uma vez; o Android o libera ao trocar de aba/apagar tela e **não é readquirido** (`visibilitychange`). Não há watchdog (voz morta, vídeo travado, vazamento). | L175 |
| A6 | Média | `TOTAL_NAVES` duplicado em `index.html` e `sw.js` (“deve ser igual”). Fonte de erro ao habilitar a nave 33. | L27 / sw L2 |
| A7 | Baixa | `#start` mostra o texto “Toque para iniciar”, contrariando a regra “sem textos”. Trocar por um ícone/pulso visual. | L22 |
| A8 | Baixa | `AudioContext` criado depois de `await createModel` (vários segundos após o toque). No Chrome Android costuma funcionar por ativação persistente, mas convém criá-lo/retomá-lo dentro do gesto. | L150-154 |
| A9 | Info | Os vídeos têm áudio e não estão `muted`. Confirmar se o som deve sair (afeta o eco captado pelo microfone; `echoCancellation` ajuda, mas não remove todo o áudio do próprio alto-falante). | L20-21 |

### 1.3 `sw.js` (65 linhas)

**Reaproveitar:** pré-cache de app + `lib/vosk.js` + modelo + ícones; vídeos baixados **um por vez** (bom para memória); vídeo ausente não aborta a instalação; limpeza de caches antigos no `activate`; `skipWaiting` + `clients.claim`; resposta 206 para Range; `ignoreSearch: true`.

| # | Grav. | Problema |
|---|---|---|
| S1 | Alta | **Um único cache (`naves-v2`) para tudo.** Qualquer mudança no `index.html` exige trocar o nome do cache, o que apaga e **baixa de novo os ~730 MB** (vídeos + modelo). Separar em `app`, `modelos` e `videos`, cada um com versão própria. |
| S2 | Alta | Regex de Range só aceita `bytes=N-M`. Um Range de sufixo (`bytes=-500`) deixa `m = null` e lança `TypeError` → o vídeo falha. Também não trata `start >= size` (deveria ser 416). |
| S3 | Média | Vídeo que falhou na instalação **nunca é recuperado**: `serve()` busca na rede mas não grava no cache. Em quiosque offline, esse vídeo fica faltando para sempre. Adicionar “cache ao buscar” e uma rotina de verificação de integridade. |
| S4 | Média | Cada Range chama `res.blob()` do arquivo inteiro. No Chrome o blob do Cache Storage é apoiado em disco (barato), mas vale manter um cache em memória do último blob por URL para evitar reabrir o arquivo a cada pedaço. |
| S5 | Baixa | `console.error` dentro do SW não aparece no console da página. Expor o progresso/faltantes via `postMessage` para o helper de QA. |
| S6 | Baixa | Ainda não cobre assets futuros (Three.js, ONNX Runtime/whisper WASM, Silero VAD, modelo Whisper). |

### 1.4 `manifest.webmanifest`

Correto e mínimo (`display: fullscreen`, fundo/tema `#000000`, ícones 192/512). Melhorias simples: adicionar `id`, `lang: "pt-BR"`, `description`, ícone `maskable`, ícones reais (os atuais são placeholders), e definir `orientation` conforme a montagem do holograma (hoje `any`, o que deixa o Android girar a tela no quiosque).

### 1.5 `renomear-videos.sh`

Funciona para `N - Nome.mp4` → `nave-NN.mp4`, `N-V - Nome.mp4` → `nave-NN-v.mp4` e `0 - …` → `iniciar.mp4`; usa `mv -n` (não sobrescreve) e modo `DRY=1`. É idempotente sobre os nomes atuais (tudo cai em `IGNORADO`).

| # | Grav. | Problema |
|---|---|---|
| R1 | Média | `0-V - Iniciar.mp4` vira **`nave-00-v.mp4`** em vez de `iniciar-v.mp4`. |
| R2 | Baixa | Não trata o mapa (ex.: `Mapa.mp4` → `mapa.mp4`), que cai em `IGNORADO`. |
| R3 | Baixa | Sem `shopt -s nullglob`: em pasta vazia processa o literal `*.mp4`. Não valida, ao final, se existem os 3 + 2×N arquivos esperados. |
| R4 | Info | O usuário roda no Windows: o script exige Git Bash/WSL. |

### 1.6 Limpeza proposta (mover, não apagar)

- `package/` → `_arquivo/package/` (duplicata de `lib/vosk.js`).
- `model/vosk-model-small-pt-0.3/` → `_arquivo/` (o app usa só o `.tar.gz`; economiza 52 MB no deploy).
- Criar `.gitignore`/lista de exclusão de deploy para `_arquivo/`.

### 1.7 Alinhamento com `<id>.mp4` / `<id>-v.mp4`

Nomes e regra de sequência já estão alinhados ao briefing. Faltam: (a) comandos `inicio`/`voltar`; (b) comportamento de `iniciar` no estado inicial (pergunta 3); (c) a decisão sobre `nave-33` (hoje não há arquivo, pergunta 1).

---

## 2. Arquitetura modular e contratos

### 2.1 Estrutura de pastas

```
index.html                 # só markup: 2 <video>, 1 <canvas>, overlay de toque (sem texto)
config.js                  # FONTE ÚNICA: TOTAL_NAVES, timeouts, voz, partículas, versões de cache
                           #   (script clássico que define self.CONFIG; usado pela página e por importScripts no SW)
sw.js                      # caches app/modelos/videos, Range 206, cache-ao-buscar, integridade
manifest.webmanifest
src/
  main.js                  # boot e composição dos módulos (único lugar que "liga" voz → navegação)
  comum/intencoes.js       # INTENCOES: frase canônica → destino; gera a gramática do Vosk
  estado/maquina.js        # PURO: plano(atual, destino) → passos; sem DOM (testável no Node)
  estado/navegador.js      # executa os passos: busy, timeouts, estado seguro em falha
  video/player.js          # 2 camadas <video>, tocar(), prepararPrimeiroQuadro(), timeout
  visual/particulas.js     # Three.js Points + shaders, transicao()
  visual/shaders.js
  voz/voz.js               # orquestra captura → Vosk → VAD/Whisper → normalizador → onTexto
  voz/captura.worklet.js   # AudioWorkletProcessor: reamostra p/ 16 kHz mono, buffer circular 4 s
  voz/vad.worker.js        # Silero VAD (ONNX Runtime WASM)
  voz/whisper.worker.js    # Whisper base q8 WASM
  voz/normalizador.js      # PURO: texto livre → frase canônica | null
  pwa/quiosque.js          # overlay de toque, fullscreen, Wake Lock (com readquirir), persist(), watchdog
lib/                       # vosk.js, three.module.min.js, ort-wasm*, runtime do Whisper (tudo local)
model/                     # vosk .tar.gz, silero_vad.onnx, whisper-base-q8
videos/
tests/                     # *.test.mjs (node --test), particulas.html (demo isolada), README
_arquivo/                  # redundâncias movidas (fora do deploy)
```

Sem bundler e sem CDN: ES modules nativos (`<script type="module">`) servidos localmente.

### 2.2 Estados e regra de vídeo

Estados: `iniciar` (repouso, tela inicial), `mapa`, `nave-01` … `nave-NN`.

```
plano(atual, destino):
  atual === destino                → []                         (não reinicia)
  atual === 'iniciar':
     destino === 'mapa'|'iniciar'  → [iniciar, mapa]             (decidido em 2026-11-30)
     destino === 'nave-XX'         → []  ignorado                (decidido em 2026-11-30)
  atual === 'mapa':
     destino === 'iniciar'         → [iniciar-v]
     destino === 'nave-XX'         → [nave-XX]                  (mapa não tem -v)
  atual === 'nave-YY':
     destino === 'mapa'            → [nave-YY-v, mapa]
     destino === 'nave-XX'         → [nave-YY-v, nave-XX]
     destino === 'iniciar'         → [nave-YY-v, iniciar-v]
```

`plano` devolve **passos tipados**, não só nomes, para encaixar as partículas sem conflito:

```js
// ex.: nave-02 → nave-05
[ { tipo: 'clip', clip: 'nave-02-v' },
  { tipo: 'particulas' },             // junção saída → entrada
  { tipo: 'clip', clip: 'nave-05' } ]
```

### 2.3 Como partículas e vídeos se combinam (proposta)

Uma transição de partículas **por navegação**, exatamente na **junção entre o fim da saída e o início da entrada** (pergunta 2 confirma):

1. `nave-02-v.mp4` toca até o fim e para no último quadro (camada A).
2. O player **prepara** `nave-05.mp4` na camada B, pausado no quadro 0 (`prepararPrimeiroQuadro`).
3. O `<canvas>` aparece por cima; textura de origem = camada A (último quadro), textura de destino = camada B (primeiro quadro). Fase 1 (0→50%): espiral e dispersão com deslocamento ciano. Fase 2 (50→100%): cores do destino, convergência inversa.
4. Ao chegar em 100%, a camada B fica na frente, o canvas some e `nave-05` dá `play()`. Nenhum quadro preto, porque o último quadro do canvas = quadro 0 do vídeo.

Assim a máquina de estados continua sendo a única dona do fluxo: partículas são só mais um passo assíncrono. Sem `-v` (saída do mapa) a origem é o último quadro de `mapa.mp4`.

### 2.4 Contratos entre módulos

```ts
// ---- voz → app (único ponto de acoplamento) ----
// A voz entrega SEMPRE frase canônica já normalizada, ou nada.
type FonteVoz = 'vosk' | 'whisper' | 'console';
voz.iniciar(opts: { onTexto: (texto: string, meta: { fonte: FonteVoz; conf: number; segId: number }) => void }): Promise<void>;
voz.parar(): void;
voz.saude(): { ultimoAudioMs: number; vosk: 'ok'|'carregando'|'erro'; whisper: 'ok'|'off'|'erro' };

// ---- intenções (compartilhado) ----
INTENCOES: Map<string, Destino>;     // 'nave cinco' → 'nave-05', 'mapa' → 'mapa', 'voltar' → 'iniciar'
gramaticaVosk(): string[];           // chaves de INTENCOES + '[unk]'
type Destino = 'iniciar' | 'mapa' | `nave-${string}`;

// ---- normalizador (puro) ----
normalizar(textoLivre: string): string | null;   // → chave de INTENCOES ou null

// ---- navegação ----
plano(atual: Destino, destino: Destino): Passo[];            // puro
navegador.ir(destino: Destino): Promise<'ok'|'ignorado'|'ocupado'|'falha'>;
navegador.estado(): { atual: Destino; busy: boolean };

// ---- player ----
player.tocar(clip: string, { timeoutMs }): Promise<void>;     // resolve em 'ended'; rejeita em erro/timeout
player.prepararPrimeiroQuadro(clip: string): Promise<HTMLVideoElement>;
player.quadroAtual(): HTMLVideoElement;
player.trazerParaFrente(el: HTMLVideoElement): void;

// ---- partículas ----
particulas.transicao({ origem: HTMLVideoElement, destino: HTMLVideoElement, duracaoMs?: number }): Promise<void>;
particulas.liberar(): void;   // dispose de geometria/texturas (watchdog)

// ---- PWA/quiosque ----
quiosque.aguardarToque(): Promise<void>;     // overlay sem texto; dentro do gesto: AudioContext.resume, fullscreen, wakeLock
quiosque.iniciarWatchdog({ saudeVoz, estadoNav, recarregar }): void;
// SW ↔ página: postMessage { tipo: 'progresso-cache', feitos, total, faltando: string[] }
```

Regras de dependência: `voz/*` não importa nada de `video/`, `visual/`, `estado/`. `visual/` e `video/` não tocam no microfone. Só `main.js` conecta `onTexto → INTENCOES → navegador.ir`.

### 2.5 Pipeline de voz híbrido

```
getUserMedia (EC/NS/AGC, mono)
  └─ AudioWorklet captura.worklet.js ── reamostra 48k→16k Float32, blocos de 20 ms
       ├─► Vosk (worker interno do vosk-browser): rec.acceptWaveformFloat(bloco, 16000)
       │     gramática fechada + [unk], rec.setWords(true)
       │     resultado final → todas as palavras com conf ≥ VOZ.VOSK_CONF_MIN e normalizar() ≠ null?
       │        sim → onTexto(…, fonte:'vosk')  e marca o segmento como resolvido
       └─► buffer circular 4 s (SharedArrayBuffer não é necessário: cópia por postMessage do recorte)
             └─► vad.worker.js (Silero): pré-roll 200 ms, fala mín. 200 ms, silêncio final 500 ms
                   fim de segmento com fala E segmento não resolvido pelo Vosk em ~300 ms
                        → recorte (pré-roll + fala) → whisper.worker.js
                          (whisper-base q8, idioma pt, prompt inicial com as frases válidas)
                        → normalizar() → onTexto(…, fonte:'whisper') se ≠ null
```

Pontos de atenção:
- Com gramática fechada, o Vosk tende a dar confiança alta mesmo para ruído. O limiar `VOSK_CONF_MIN` precisa ser **calibrado no aparelho real** (T09), não chutado.
- Deduplicação por `segId`: o Whisper descarta resultado de segmento já resolvido pelo Vosk.
- Whisper alucina em ruído (“obrigado”, “legendas…”): o normalizador estrito descarta.
- O Whisper só carrega depois do toque inicial e roda em worker; se o aparelho não suportar (memória), o sistema degrada para só-Vosk (`whisper: 'off'`).
- Runtime do Whisper (whisper.cpp WASM `ggml-base-q8_0` ~80 MB vs. transformers.js/ONNX q8) e base vs. tiny: decisão do spike T10, medindo latência no tablet.

**Normalizador** (ordem): minúsculas → remove acentos e pontuação → dígitos para extenso (`nave 14` → `nave quatorze`, `25` → `vinte e cinco`) → unifica variantes (`catorze/quatorze`, `dezasseis`→`dezesseis` etc.) → insere `e` ausente (`vinte cinco` → `vinte e cinco`) → correções fonéticas só na **primeira palavra** (`nove|neve|navi|nav` → `nave` quando seguida de número ou `mapa`) → sinônimos (`inicio|voltar|iniciar` → `iniciar`) → correspondência exata; se não houver, fuzzy por palavras (Levenshtein ≤ 1 por palavra **e** candidato único com margem) → senão `null`.

### 2.6 Partículas (resumo técnico)

- Three.js `Points` com `BufferGeometry` criada **uma vez** (grade ~240×135 ≈ 32 mil partículas; configurável), atributos `aUV` e `aSemente`.
- Cores amostradas **no shader** a partir de duas `VideoTexture` (origem/destino): nada é lido de volta para a CPU, nada é alocado por quadro.
- Uniforms: `uProgresso`, `uEspiral`, `uDispersao`, `uCiano`, `uTamanho`. `AdditiveBlending` + deslocamento ciano só na fase 1 e início da fase 2; `setClearColor(0x000000, 1)`.
- Renderizador só roda durante a transição (`setAnimationLoop(null)` no resto) para poupar GPU/bateria.
- Parâmetros em `config.js → PARTICULAS { duracaoMs, colunas, linhas, espiral, dispersao, ciano, tamanho }`.

### 2.7 PWA offline e quiosque

- Caches: `naves-app-vX` (html, js, manifest, ícones, lib), `naves-modelos-vY` (vosk, VAD, Whisper, ORT), `naves-videos-vZ` (67 vídeos). Versões em `config.js`; o SW faz `importScripts('config.js')`. O `activate` apaga só o que não estiver na lista atual.
- Range: suporta `N-M`, `N-` e `-S`; 416 quando fora do intervalo; cache em memória do último blob por URL.
- Cache ao buscar (rede → cache) e rotina `verificarIntegridade()` que baixa faltantes quando houver rede.
- `navigator.storage.persist()` e `estimate()` reportados ao QA (~730 MB + Whisper).
- Quiosque: overlay **sem texto** (ícone/pulso) que, no gesto, cria/retoma o `AudioContext`, pede fullscreen e Wake Lock; readquire Wake Lock em `visibilitychange`; watchdog a cada 10 s: sem áudio há 15 s → reinicia a voz; `busy` há mais de 60 s → estado seguro; recarga programada (ex.: madrugada ou a cada N horas, só em `iniciar`/`mapa`) para conter vazamentos.

---

## 3. Agentes criados

Arquivos gravados (novos, nada sobrescrito):

| Arquivo | Modelo | Escopo | Proibido |
|---|---|---|---|
| `CLAUDE.md` | (sessão principal) | Regras do projeto, mapa de arquivos, contratos, fluxo de trabalho, roteamento de tarefas | — |
| `.claude/agents/arquiteto-revisor.md` | opus | Arquitetura, contratos, bugs difíceis (áudio/WASM/WebGL/memória), revisão de marcos, spikes | Features rotineiras, CSS simples, scripts auxiliares |
| `.claude/agents/eng-voz-hibrida.md` | sonnet | `src/voz/*`, `src/comum/intencoes.js`, testes de voz | Shaders/partículas, player, `sw.js` |
| `.claude/agents/eng-visual-particulas.md` | sonnet | `src/estado/*`, `src/video/*`, `src/visual/*`, demo de partículas | Microfone, Vosk/Whisper/VAD, `sw.js` |
| `.claude/agents/eng-pwa-quiosque.md` | sonnet | `sw.js`, `src/pwa/*`, chaves de cache em `config.js` | Shaders, reconhecimento de voz |
| `.claude/agents/ops-suporte-qa.md` | haiku | Limpeza, `renomear-videos.sh`, `manifest`, constantes, helpers de console, `STATUS.md` | Mais de 2 arquivos por tarefa; shaders, AudioWorklet, workers WASM, decisões de arquitetura |

Escalonamento: Haiku → Sonnet do domínio → Opus. Um agente que precise tocar arquivo fora do seu escopo **para e devolve** um relatório começando com `ESCALAR: <agente> — motivo`. Mudança de contrato (seção 2.4) só com o `arquiteto-revisor`.

---

## 4. Backlog etiquetado

Cada tarefa = 1 sessão limpa. Teste local padrão: `python -m http.server 8080` na pasta e Chrome em `http://localhost:8080` (no tablet: `adb reverse tcp:8080 tcp:8080` + `chrome://inspect`).

| ID | Tag | Agente | Depende | Arquivos | Entrega e teste |
|---|---|---|---|---|---|
| T01 | [HAIKU] | ops-suporte-qa | — | `_arquivo/`, `.gitignore` | Move `package/` e `model/vosk-model-small-pt-0.3/` para `_arquivo/`. Teste: app abre, `goto('nave dois')` funciona, `lib/vosk.js` e o `.tar.gz` intactos. |
| T02 | [HAIKU] | ops-suporte-qa | — | `renomear-videos.sh` | Corrige R1–R3 (`0-V`→`iniciar-v`, `Mapa`→`mapa`, nullglob, checagem final de 3+2N). Teste: pasta temporária com nomes de exemplo + `DRY=1`. |
| T03 | [HAIKU] | ops-suporte-qa | — | `config.js` (novo) | Cria `self.CONFIG` com `TOTAL_NAVES`, timeouts, `VOZ`, `PARTICULAS`, `CACHE_VERSOES`. Ainda não usado. Teste: `node -e` carrega sem erro. |
| T04 | [SONNET] | eng-visual-particulas | T03 | `src/estado/maquina.js`, `tests/maquina.test.mjs` | `plano()` puro com passos tipados (seção 2.2). Teste: `node --test` cobrindo todos os pares de estados. |
| T05 | [SONNET] | eng-voz-hibrida | T03 | `src/comum/intencoes.js`, `src/voz/normalizador.js`, `tests/normalizador.test.mjs` | INTENCOES com `inicio/voltar/iniciar` + normalizador. Teste: tabela de ≥80 frases (dígitos, variantes, “nove 5”, ruído, alucinações). |
| T06 | [SONNET] | eng-visual-particulas | T04 | `src/video/player.js`, `src/estado/navegador.js` | Player com timeout (corrige A1), estado seguro em falha (A4). Teste: `goto` com vídeo renomeado de propósito → não trava, volta a responder. |
| T07 | [SONNET] | eng-visual-particulas | T05, T06 | `index.html`, `src/main.js` | Modulariza `index.html` (só markup + `type=module`), liga `onTexto` atual (Vosk/ScriptProcessor ainda) aos novos módulos. Teste: paridade total com hoje + comandos novos. |
| T08 | [SONNET] | eng-pwa-quiosque | T03, T07 | `sw.js` | 3 caches versionados, Range robusto (S2), cache ao buscar (S3), blob em memória (S4), `postMessage` de progresso. Teste: DevTools offline, `curl -H "Range: bytes=-500"` via página de teste, troca de versão do app sem rebaixar vídeos. |
| T09 | [SONNET] | eng-voz-hibrida | T05, T07 | `src/voz/captura.worklet.js`, `src/voz/voz.js` | AudioWorklet 16 kHz + buffer circular; Vosk `acceptWaveformFloat`, `setWords(true)`, limiar de confiança e log de calibração. Teste: 20 comandos falados + 2 min de ruído ambiente, registrar falsos positivos. |
| T10 | [OPUS] | arquiteto-revisor | T09 | `docs/spike-whisper.md` | Spike: whisper.cpp WASM vs. transformers.js q8, base vs. tiny, Silero via ORT. Medir latência/RAM no tablet. Decide runtime e assets. |
| T11 | [HAIKU] | ops-suporte-qa | T10 | `lib/`, `model/` | Baixa e organiza os assets escolhidos no T10 (Three.js, ORT, Silero, Whisper). Teste: arquivos servidos localmente, tamanhos anotados no STATUS. |
| T12 | [SONNET] | eng-voz-hibrida | T11 | `src/voz/vad.worker.js`, `src/voz/voz.js` | Segmentação Silero (pré-roll/fala mín./silêncio). Teste: log de segmentos em fala e ruído. |
| T13 | [SONNET] | eng-voz-hibrida | T12 | `src/voz/whisper.worker.js`, `src/voz/voz.js` | Cascata Vosk→Whisper com `segId` e degradação para só-Vosk. Teste: lista de números difíceis (“nave seis/sete/dezesseis/dezessete/vinte e seis/trinta e seis”). |
| T14 | [SONNET] | eng-visual-particulas | T11 | `src/visual/particulas.js`, `src/visual/shaders.js`, `tests/particulas.html` | Partículas isoladas entre 2 vídeos. Teste: 60 fps no tablet (Performance), heap estável após 200 transições. |
| T15 | [SONNET] | eng-visual-particulas | T06, T14 | `src/estado/navegador.js`, `src/main.js` | Integra o passo `particulas` na junção saída→entrada (seção 2.3). Teste: todas as rotas sem quadro preto. |
| T16 | [SONNET] | eng-pwa-quiosque | T07, T08 | `src/pwa/quiosque.js`, `index.html` (overlay) | Overlay sem texto (A7), AudioContext no gesto (A8), Wake Lock readquirido (A5), watchdog, recarga programada. Teste: apagar/acender tela, tirar o mic, 1 h ligado. |
| T17 | [HAIKU] | ops-suporte-qa | T07 | `src/qa.js` | Helpers: `goto`, `simularFrase(texto)` (passa pelo normalizador), `rotaCompleta()`, `relatorioCache()`. |
| T18 | [HAIKU] | ops-suporte-qa | T11 | `manifest.webmanifest` | `id`, `lang`, `description`, `orientation`, ícone maskable (ícones reais quando a arte vier). |
| T19 | [OPUS] | arquiteto-revisor | T13, T15, T16 | `docs/revisao-marco-1.md` | Revisão de marco + soak test de 4 h no tablet (memória, FPS, falsos positivos). |

---

## 5. Template de `STATUS.md` e prompt da T01

O `STATUS.md` foi criado na raiz já preenchido com o estado inicial. Modelo:

```markdown
# STATUS — Holograma Naves
Atualizado: AAAA-MM-DD por <agente>

## Agora
- Tarefa ativa: Txx — <título> (<agente>)
- Bloqueios: —

## Concluídas
| ID | Data | Agente | Resumo | Teste feito |
|---|---|---|---|---|

## Próximas
- Txx, Tyy

## Decisões
- AAAA-MM-DD — <decisão> (quem decidiu)

## Riscos / pendências abertas
- <risco> → <dono>

## Medições no aparelho
| Data | Aparelho | FPS partículas | Latência Vosk | Latência Whisper | RAM | Falsos positivos/h |
|---|---|---|---|---|---|---|
```

**Prompt exato da T01 (colar no Claude Code após o APROVADO):**

```
Use o subagente ops-suporte-qa para executar a T01 do 01_ENTREGA_OPUS_ARQUITETURA.md.

T01 [HAIKU] — Limpeza de redundâncias (mover, não apagar)
1. Confirme que lib/vosk.js e package/dist/vosk.js são idênticos (compare o hash) e
   que index.html e sw.js só referenciam lib/vosk.js e model/vosk-model-small-pt-0.3.tar.gz.
   Se algo diferente aparecer, PARE e devolva "ESCALAR: arquiteto-revisor".
2. Crie _arquivo/ e mova para lá: package/ e model/vosk-model-small-pt-0.3/ (a pasta, não o .tar.gz).
3. Crie .gitignore com a linha "_arquivo/".
4. Não altere index.html, sw.js, manifest, vídeos nem lib/.
5. Teste: python -m http.server 8080, abra http://localhost:8080, toque na tela,
   rode goto('nave dois') e goto('mapa') no console e confirme que o modelo Vosk carrega sem erro.
6. Atualize STATUS.md (Concluídas + espaço liberado em MB) e devolva um resumo de 5 linhas.
```

---

## Perguntas antes do APROVADO

1. O lote final tem **32 naves** (é o que existe em `videos/`) ou virá `nave-33`/`nave-33-v`?
2. As partículas devem rodar **uma vez por navegação, na junção saída→entrada** (minha recomendação, seção 2.3), ou em toda troca de clipe? E também em `iniciar → mapa`?
3. Na tela inicial, o que deve acontecer com “iniciar” (hoje não faz nada) e com “nave cinco” (hoje é ignorado)? Proposta: “iniciar” e “mapa” tocam `iniciar → mapa`; “nave X” toca `iniciar → nave X`.
4. Qual o modelo do tablet/celular Android do quiosque (RAM, chip, versão do Chrome) e a orientação da montagem do holograma (retrato ou paisagem)?
5. O áudio dos vídeos deve sair no alto-falante? E posso trocar o “Toque para iniciar” por um ícone sem texto?
