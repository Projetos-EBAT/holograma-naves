# BRIEFING MESTRE — PROJETO NAVES DO CONHECIMENTO (ORQUESTRAÇÃO OPUS → SONNET → HAIKU)

## 1. SEU PAPEL NESTA SESSÃO (MODO: CLAUDE OPUS — ARQUITETO E ORQUESTRADOR)
Você é o **Arquiteto Principal e Orquestrador** deste projeto no **Claude Code**.
Nesta primeira interação, **NÃO escreva nem altere o código de produção do aplicativo**. Sua missão é:
1. Auditar os arquivos atuais do projeto (`index.html`, `sw.js`, `manifest.webmanifest`, `renomear-videos.sh`) e cruzar com as regras reais de navegação e nomes de vídeos.
2. Definir a arquitetura modular limpa para PWA offline em quiosque Android (holograma em fundo preto `#000000`), integrando:
   - Sequência real de vídeos de **entrada** (`<id>.mp4`) e **saída** (`<id>-v.mp4`) da página ativa ao mudar de tela.
   - Pipeline de voz híbrido e eficaz para números em português (**Vosk + buffer circular + VAD + Whisper q8 WASM + normalizador**).
   - Transição visual holográfica de **partículas em espiral** (`<canvas>` WebGL/Three.js com `BufferGeometry` e fundo `#000000`).
3. Criar o `CLAUDE.md` e os subagentes em `.claude/agents/*.md` seguindo a hierarquia **Opus → Sonnet → Haiku** com **limitações rígidas** de escopo e modelo.
4. Entregar um backlog em tarefas pequenas (`T01`, `T02`...) etiquetadas com `[OPUS]`, `[SONNET]` ou `[HAIKU]`.

**REGRA CRÍTICA:** Entregue tudo sem aguardar minha aprovação, me retorne todo o código para que eu possa testar tanto no meu computador quanto no meu celular.

---

## 2. REGRAS REAIS DE NAVEGAÇÃO, VÍDEOS E VOZ

### 2.1. Vídeos de Entrada e Saída (`<id>.mp4` e `<id>-v.mp4`)
Com base na lista real de arquivos do projeto:
- `iniciar.mp4` — inicia o holograma.
- `iniciar-v.mp4` — saída / retorno para o estado inicial.
- `mapa.mp4` — exibe o mapa (acessível após `iniciar.mp4`; permanece até ir para uma nave ou voltar ao início).
- `nave-01.mp4` … `nave-31.mp4` (e `nave-32.mp4` quando presente no lote) — vídeo de entrada de cada nave.
- `nave-01-v.mp4` … `nave-31-v.mp4` (e `nave-32-v.mp4` quando presente) — vídeo de **saída** específico da nave que está aberta no momento.

**Regra de transição entre estados (`estadoAtual` → `estadoDestino`):**
- Quando o usuário está em um estado ativo (ex.: `nave-02`) e aciona outro destino (ex.: `"nave mapa"` / `"mapa"` → `mapa`, ou `"nave cinco"` → `nave-05`, ou comando de início/retorno → `iniciar`):
  1. Se houver um vídeo de saída correspondente ao estado atual (`<estadoAtual>-v.mp4`, como `nave-02-v.mp4`), o app **primeiro reproduz o vídeo de saída do estado atual**.
  2. Ao concluir o vídeo de saída, o app reproduz o **vídeo de entrada do estado destino** (`<estadoDestino>.mp4`, como `mapa.mp4` ou `nave-05.mp4`), deixando-o parado no último frame ao terminar (ou no comportamento definido para `iniciar.mp4` / `mapa.mp4`).
  3. Durante a execução da sequência de saída + entrada (`busy`), novos comandos são ignorados; caso o usuário já esteja no destino solicitado, o app não reinicia indevidamente.

### 2.2. Estratégia de Comandos de Voz para Máxima Eficácia (Vosk + Fallback)
Como o modelo pequeno do Vosk (`vosk-model-small-pt-0.3`) pode errar números parecidos ou falhar com ruído ambiente:
- **Conjunto canônico de intenções (`INTENCOES`):**
  - `nave-01` … `nave-31` (e `nave-32` se habilitado no lote) a partir de `"nave um"` … `"nave trinta e um/dois"`.
  - `mapa` a partir de `"nave mapa"` ou `"mapa"`.
  - `iniciar` (retorno/início) a partir de `"inicio"`, `"voltar"` ou `"iniciar"` (configurável).
- **Engenharia da gramática do Vosk para reduzir confusão numérica:**
  - Incluir na gramática apenas frases canônicas e variantes ortográficas/fonéticas explícitas necessárias (ex.: `catorze/quatorze`, `dezesseis/dezasseis`, `dezessete/dezassete`, `dezenove/dezanove`), evitando palavras soltas ambíguas se causarem falsos positivos em ruído.
  - Ativar `rec.setWords(true)` e validar confiança mínima por palavra antes de aceitar o comando; descartar `""` e `"[unk]"`.
- **Cascata Vosk → Buffer Circular + VAD + Whisper (`q8` WASM):**
  - Captura via `AudioWorklet` (PCM 16 kHz, mono, `echoCancellation: true`, `noiseSuppression: true`, `autoGainControl: true`) alimentando buffer circular de 3–4 segundos.
  - **Vosk** roda em Web Worker para resposta imediata em comandos claros.
  - **VAD (Silero VAD em WASM)** detecta fala com pré-roll (~200 ms), fala mínima (~200 ms) e silêncio final (~400–700 ms). Se houve fala válida mas o Vosk retornou `[unk]` ou confiança baixa (cenário típico de números difíceis), envia o recorte do buffer ao **Whisper local (`whisper-base` `q8` em WASM, modelo em cache local)** em Web Worker.
  - **Normalizador obrigatório antes de `onTexto(texto)`:** lowercase, sem acentos/pontuação, conversão de dígitos para extenso (`"nave 2"` → `"nave dois"`, `"nave 14"` → `"nave quatorze"`), correções fonéticas frequentes (`"nove"` → `"nave"` quando seguido de número/mapa) e correspondência estrita/fuzzy segura contra a lista de comandos válidos.

---

## 3. TRANSICAO POR PARTÍCULAS E PWA OFFLINE

### 3.1. Partículas em Espiral (`<canvas>` WebGL / Three.js)
- Fundo estritamente preto (`#000000`) para projeção holográfica.
- Renderização de alta performance (alvo 60 FPS no quiosque Android) usando `BufferGeometry` + `Points` / shaders (evitando alocar memória a cada frame).
- **Fase 1 (0% → 50% — Desfragmentação):** partículas do quadro atual giram em espiral/vórtice e se dispersam.
- **Fase 2 (50% → 100% — Reconstrução):** no pico da espiral, assumem as cores do próximo quadro/vídeo e convergem no sentido inverso até estabilizar.
- Brilho suave (*additive blending*) e deslocamento ciano/azul **apenas durante a dispersão**, retornando às cores originais na estabilização.
- Parâmetros ajustáveis num único arquivo de configuração (duração, espaçamento/densidade das partículas, intensidade da espiral).
- **Atenção:** arquitetar com clareza como a transição de partículas se combina com a sequência `<estadoAtual>-v.mp4` → `<estadoDestino>.mp4` (ex.: em cada troca de vídeo ou no encerramento/entrada), sem conflito de estados.

### 3.2. Limpeza, PWA Offline (`sw.js`) e Estabilidade de Quiosque
- Auditar e limpar redundâncias locais (`package/dist/vosk.js` duplicado de `lib/vosk.js`; pasta descompactada `model/vosk-model-small-pt-0.3/` vs `.tar.gz`).
- `sw.js` com cache offline completo (app, `lib/vosk.js`, modelo Vosk, assets locais de VAD/Whisper/Three.js, ícones e vídeos), suporte a **Range Requests (206)** e limpeza de caches antigos.
- `navigator.storage.persist()`, Wake Lock, tela inicial de toque para destravar áudio/microfone/fullscreen no Chrome Android e watchdog anti-leak para operação contínua do quiosque.

---

## 4. AGENTES E LIMITAÇÕES (OPUS → SONNET → HAIKU)

Defina e crie os agentes com estas fronteiras estritas:
1. **`arquiteto-revisor` (`model: opus`)** — Arquitetura, contratos de módulos, diagnóstico de bugs difíceis (áudio/WASM/WebGL/memória) e revisão de marcos. *Proibido:* codar features rotineiras, CSS simples ou scripts auxiliares.
2. **`eng-voz-hibrida` (`model: sonnet`)** — `AudioWorklet`, buffer circular, Vosk worker (`setWords`, gramática, confiança), Silero VAD + Whisper worker (`q8` WASM) e normalizador/fuzzy matcher de números. *Proibido:* mexer em shaders de partículas ou `sw.js`; comunica-se via `onTexto(texto)`.
3. **`eng-visual-particulas` (`model: sonnet`)** — Orquestrador de estados e sequência de vídeos (`<id>.mp4` e `<id>-v.mp4`), `<canvas>` WebGL/Three.js de partículas em espiral e reuso de buffers. *Proibido:* mexer na captura de microfone, Vosk/Whisper ou `sw.js`.
4. **`eng-pwa-quiosque` (`model: sonnet`)** — `sw.js` (cache offline, Range 206, versionamento), Wake Lock, `storage.persist()`, tela inicial de toque e watchdog do quiosque. *Proibido:* alterar shaders de partículas ou lógica de reconhecimento de voz.
5. **`ops-suporte-qa` (`model: haiku`)** — Limpeza de arquivos redundantes, `renomear-videos.sh`, `manifest.webmanifest`, constantes/configurações simples, helpers de teste via console (`window.goto`, simulador de frases) e atualização do `STATUS.md`. *Proibido:* máximo 1–2 arquivos por tarefa; proibido mexer em shaders WebGL, AudioWorklet, Workers WASM ou decisões arquiteturais.

---

## 5. ENTREGÁVEIS EXIGIDOS NESTA PRIMEIRA RESPOSTA

Entregue exatamente estas 5 seções:
1. **Auditoria do Código Atual:** o que existe em `index.html`, `sw.js`, `manifest.webmanifest` e `renomear-videos.sh`, o que reaproveitar, o que limpar e o alinhamento com os vídeos `<id>.mp4` / `<id>-v.mp4`.
2. **Arquitetura Modular & Contratos:** estrutura de pastas/módulos e contratos entre voz (`onTexto`), máquina de estados/vídeos (`<id>.mp4` → `<id>-v.mp4` → `<proximo>.mp4`), partículas e PWA/Service Worker.
3. **Agentes Criados (`CLAUDE.md` + `.claude/agents/*.md`):** especificação/arquivos de cada agente com modelo (`opus`, `sonnet`, `haiku`), escopo permitido, proibições e escalonamento.
4. **Backlog Etiquetado (`T01`, `T02`...):** tarefas curtas para 1 sessão limpa cada, com `[OPUS]`/`[SONNET]`/`[HAIKU]`, agente, dependências, arquivos e teste local.
5. **Template de `STATUS.md` + Prompt da `T01`:** modelo enxuto de `STATUS.md` e comando exato da primeira tarefa após aprovação.

Termine com no máximo **5 perguntas objetivas** sobre dúvidas residuais (por exemplo: se o lote final tem 31 ou 32 naves, se a transição de partículas roda em toda troca de vídeo ou junto às saídas `-v`, e o modelo aproximado do tablet/celular Android quiosque) e aguarde meu **APROVADO**.