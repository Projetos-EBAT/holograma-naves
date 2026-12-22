![Holograma Naves do Conhecimento](src/imagem//thumbnail.png)

# Holograma Naves do Conhecimento

[![Licença: CC BY-NC-SA 4.0](licenca-cc-by-nc-sa-4.0.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)

Aplicativo web (PWA) que transforma o celular num **holograma controlado por voz** das 32 Naves do
Conhecimento do Rio de Janeiro. O celular fica deitado sob uma placa transparente inclinada (efeito
*Pepper's ghost*): o fundo preto some e só a imagem parece flutuar no ar.

Você fala "nave cinco decola", e o app mostra a nave 5. Você fala "nave mapa", e volta ao mapa. A tela não tem texto,
botão nem menu, e depois de instalado o app **funciona sem internet**.

---

## Como usar

### 1. Instalar no celular (uma vez, com internet)
1. No **Chrome do Android**, abra o endereço do app no GitHub Pages
   **https://projetos-ebat.github.io/holograma-naves/**
2. Permita o **microfone** quando o Android perguntar. Isso acontece assim que o app abre.
3. Espere o **anel azul externo** completar a volta. É o download dos vídeos para o modo offline (cerca de 320 MB),
   então use Wi-Fi e deixe a tela ligada.
4. Menu **⋮ → Instalar app** (ou "Adicionar à tela inicial").

Pronto: a partir daí, abra pelo ícone, mesmo no modo avião.

### Modos de uso (tela inicial)
Ao abrir, o app mostra 2 botões, iguais em qualquer aparelho (celular, tablet, notebook ou TV). Nada carrega antes da escolha (microfone, voz, vídeos):
| Modo | Vídeos | Imagem | Comandos |
|---|---|---|---|
| **Holograma** | PC: originais · celular, tablet e TV: 720p | espelhada e reduzida, margem de partículas e vinheta | todos, com as 32 naves |
| **Navegação Normal** | PC: originais · celular, tablet e TV: 720p | sem espelho, tela inteira, sem margem/vinheta | todos, com as 32 naves |

Também há os botões **Manual de uso** (`manual.html`) e **Código no GitHub**. Para trocar de modo, fale "nave menu": o app volta para a tela dos 2 modos.
A pasta `videos-original/` (≈ 700 MB) não vai para o GitHub (o Pages tem limite de 1 GB por site): no notebook, rode
`python servidor.py` na pasta do projeto com ela presente. Sem ela, o computador também usa os vídeos 720p.

O app é controlado por voz, então o aparelho precisa de **microfone**. Navegadores de TV costumam não ter: nesse caso, ligue
um notebook ou celular na TV (cabo HDMI ou espelhamento de tela) e use o microfone dele.

### Instalar no Linux (Zorin OS, Ubuntu e outros com GNOME)
O atalho que o Chrome cria na área de trabalho vem bloqueado pelo sistema: aparece com ícone "quebrado" e não abre.
Isso é uma trava do próprio sistema, que o app não consegue remover. Para liberar, uma vez só:
1. Clique com o botão **direito** no ícone e escolha **Permitir execução** (*Allow Launching*).
2. Se essa opção não aparecer, rode no Terminal (o nome do arquivo é o que o Chrome criou na área de trabalho):
   ```bash
   chmod +x ~/Desktop/chrome-aaelhnocbdkhjoldpkdnealbjcphfpkl-Default.desktop && gio set ~/Desktop/chrome-aaelhnocbdkhjoldpkdnealbjcphfpkl-Default.desktop metadata::trusted true
   ```
   Se a pasta se chamar "Área de Trabalho", troque `Desktop` por `Área\ de\ Trabalho`. Se o nome do arquivo for outro,
   veja com `ls ~/Desktop/*.desktop`.
3. Outra opção é abrir o app pelo **menu de aplicativos** ou fixá-lo na **barra inferior**, que não têm essa trava.

Se o ícone continuar errado, use o Chrome em pacote `.deb` (as versões Flatpak/Snap têm falhas nos atalhos de apps).

### 2. No dia a dia
- Abra o app pelo ícone. Se aparecer a tela preta com o anel azul, toque em qualquer lugar dela: o navegador exige
  um toque para liberar o som.
- Em seguida aparece a **tela de carregamento**: o planeta brilhando, uma partícula girando na órbita e um arco azul
  que se completa enquanto o reconhecimento de voz carrega. Espere essa tela sumir sozinha (alguns segundos,
  mais em celulares mais simples) e só então fale o primeiro comando: a partir daí ele é entendido de primeira.
- Para **fechar o app** sem tocar no celular, fale **"nave sair"**.
- Esqueceu os comandos? Fale **"nave ajuda"**: abre uma tela branca com os comandos de voz do modo em uso. O texto
  *Dúvidas? fale "nave ajuda"* fica sempre num canto da tela.
- Coloque o celular **de tela para baixo** no topo da caixa, com o acetato inclinado a 45° por baixo dele, e fale
  os comandos. A tela fica travada deitada (não gira sozinha) e a imagem já sai espelhada para o reflexo ler certo.
- Posição: o **topo da imagem** (o lado de cima do vídeo) fica virado para o **fundo** da caixa, longe de quem assiste.
  O padrão é `HOLOGRAMA.ESPELHAR: 'vertical'` no `config.js` (texto legível e de pé no reflexo). Se na sua caixa o
  holograma aparecer de cabeça para baixo, use `'horizontal'`.

### 3. Comandos de voz

**Como falar**
- Para ir a uma nave, fale **"nave"**, o **número por extenso** e **"decola"**, num tom normal, perto do celular. Exemplo: *"nave vinte e cinco decola"*.
- O **"decola"** fecha o comando: o app só vai para a nave depois de ouvir a frase inteira. Assim "nave vinte e cinco" nunca vira "nave cinco" no meio da fala. Sem o "decola", o comando de nave é ignorado.
- Os comandos gerais (**"nave mapa"**, **"nave planeta"**, **"nave menu"**, **"nave ajuda"**, **"nave sair"**) não levam "decola".
- Pode falar **a qualquer momento**, inclusive durante um vídeo, um voo de volta ou uma transição: o app reage na hora, cortando o vídeo que está passando e seguindo para o novo destino. (Só o "nave planeta" dito no meio do voo de volta de uma nave espera esse voo terminar.)
- Os voos de volta (`nave-NN-v.mp4` e `iniciar-v.mp4`) tocam 60% mais rápido, porque são só o caminho até o próximo lugar (`VIDEO.VELOCIDADE_RETORNO`).
- Repetir o mesmo comando enquanto o app já está indo para lá não reinicia nada.
- **Distância do microfone (sem fone)**: fale a até cerca de **1 metro** do celular, de frente para a caixa, com a música tocando; num lugar silencioso funciona até uns 2 metros. Não cubra a parte de baixo do celular, onde fica o microfone, e evite capinha grossa.
- Não precisa tocar em nada: o microfone fica sempre ouvindo. Quando alguém fala, a música abaixa sozinha para não atrapalhar.
- O app só entende as frases da lista abaixo. Qualquer outra conversa perto do celular é ignorada.
- Todos os comandos funcionam de qualquer tela: no planeta, no mapa ou dentro de outra nave.

**Comandos gerais**

| Fale | O que acontece |
|---|---|
| "nave mapa" | Na tela inicial, **inicia**: toca a abertura com o planeta (`iniciar.mp4`) e, com um fade, entra no mapa, onde fica esperando. Depois, mostra o **mapa** com todas as naves (`mapa.mp4`). No planeta, entra com um fade. Dentro de uma nave, a nave se desfaz em partículas, o vídeo de retorno (`nave-NN-v.mp4`) se forma com as partículas voltando e o mapa entra com um fade |
| "nave menu" | **Volta ao menu** (a tela com os 2 modos), para escolher outro modo. Vale nos 2 modos, de qualquer tela |
| "nave ajuda" | **Mostra a tela de ajuda**: uma tela branca com a lista dos comandos de voz do modo em uso. Com ela aberta, qualquer outro comando fecha a tela, que explode em partículas por toda a tela, e em seguida o comando é executado. Vale nos 2 modos e de qualquer tela. O texto *Dúvidas? fale "nave ajuda"* fica sempre num canto da tela |
| "nave sair" | **Fecha o aplicativo**: desliga microfone, música e vídeos e fecha a janela. Se o navegador não deixar fechar (por exemplo, aberto numa aba comum do Chrome em vez do ícone instalado), a tela fica preta; um toque nela abre o app de novo, do começo |
| "nave planeta" | **Recomeça a viagem**. No mapa: vai direto (sem partículas) para `iniciar-v.mp4`, com um fade para o planeta (`iniciar.mp4`) e, como no início, outro fade para o mapa, onde fica esperando. Numa nave: a nave se desfaz em partículas, o retorno dela se forma com as partículas voltando e segue para `iniciar-v.mp4`, o planeta e o mapa. (Substituiu o antigo "nave noventa e nove", que se confundia com "nave nove".) |

**Naves**, sempre com "decola" no fim (do mapa, as bordas do mapa esmaecem até surgir o retângulo da nave, sem partículas. As partículas só aparecem ao **sair** de uma nave: se já estiver numa nave e chamar outra, a atual explode em partículas, o retorno dela se forma com essas mesmas partículas e a nova nave entra em seguida)

| Fale | Vai para | Vídeo |
|---|---|---|
| "nave um decola" | Nave 1: Campo Grande | `nave-01.mp4` |
| "nave dois decola" | Nave 2: Engenhão | `nave-02.mp4` |
| "nave três decola" | Nave 3: Irajá | `nave-03.mp4` |
| "nave quatro decola" | Nave 4: Madureira | `nave-04.mp4` |
| "nave cinco decola" | Nave 5: Nova Brasília | `nave-05.mp4` |
| "nave seis decola" | Nave 6: Padre Miguel | `nave-06.mp4` |
| "nave sete decola" | Nave 7: Pavuna | `nave-07.mp4` |
| "nave oito decola" | Nave 8: Penha | `nave-08.mp4` |
| "nave nove decola" | Nave 9: Realengo | `nave-09.mp4` |
| "nave dez decola" | Nave 10: Santa Cruz | `nave-10.mp4` |
| "nave onze decola" | Nave 11: Vila Aliança | `nave-11.mp4` |
| "nave doze decola" | Nave 12: Triagem | `nave-12.mp4` |
| "nave treze decola" | Nave 13: Jardim Palmares | `nave-13.mp4` |
| "nave quatorze decola" (ou "nave catorze decola") | Nave 14: Paciência | `nave-14.mp4` |
| "nave quinze decola" | Nave 15: Sepetiba | `nave-15.mp4` |
| "nave dezesseis decola" | Nave 16: Beth Carvalho (Mangueira) | `nave-16.mp4` |
| "nave dezessete decola" | Nave 17: Bonsucesso | `nave-17.mp4` |
| "nave dezoito decola" | Nave 18: Circo Crescer e Viver | `nave-18.mp4` |
| "nave dezenove decola" | Nave 19: Dendê | `nave-19.mp4` |
| "nave vinte decola" | Nave 20: Honório Gurgel (Proença Rosa) | `nave-20.mp4` |
| "nave vinte e um decola" | Nave 21: Lins de Vasconcelos | `nave-21.mp4` |
| "nave vinte e dois decola" | Nave 22: Maré | `nave-22.mp4` |
| "nave vinte e três decola" | Nave 23: Pedra de Guaratiba | `nave-23.mp4` |
| "nave vinte e quatro decola" | Nave 24: Prazeres | `nave-24.mp4` |
| "nave vinte e cinco decola" | Nave 25: Rio das Pedras | `nave-25.mp4` |
| "nave vinte e seis decola" | Nave 26: Rocinha (Estrada da Gávea) | `nave-26.mp4` |
| "nave vinte e sete decola" | Nave 27: Rocinha (Fala Roça) | `nave-27.mp4` |
| "nave vinte e oito decola" | Nave 28: São Cristóvão | `nave-28.mp4` |
| "nave vinte e nove decola" | Nave 29: Sepetiba | `nave-29.mp4` |
| "nave trinta decola" | Nave 30: Tijuca | `nave-30.mp4` |
| "nave trinta e um decola" | Nave 31: UERJ | `nave-31.mp4` |
| "nave trinta e dois decola" | Nave 32: Vidigal | `nave-32.mp4` |

Também são aceitas as variações de pronúncia *dezasseis*, *dezassete* e *dezanove*.

**Fluxo típico**
1. *"nave mapa"*: o planeta aparece e segue para o mapa com todas as naves.
2. *"nave doze decola"*: vai para a Nave 12. Depois *"nave trinta decola"* troca direto para a Nave 30.
3. *"nave planeta"*: volta ao planeta e recomeça no mapa.
4. *"nave sair"*: fecha o aplicativo (no computador, se a aba não fechar, volta para a tela dos 2 modos).

**Se um comando não funcionar**
- Espere a transição acabar e repita, falando um pouco mais devagar.
- Confira se o microfone está liberado. Se não estiver, toque no cadeado ao lado do endereço, depois em Permissões → Microfone → Permitir.
- Para testar sem falar, no PC: F12 → Console → `goto('nave cinco decola')`.

---

## Requisitos do celular

| Item | Mínimo | Recomendado |
|---|---|---|
| Sistema | Android 10 com Chrome atualizado | Android 12 ou mais novo |
| Memória (RAM) | 3 GB | 4 GB ou mais |
| Espaço livre | 1 GB (o app guarda ≈ 320 MB para o modo offline) | 2 GB |
| Processador | intermediário de 2019 para cá (ex.: Snapdragon 660, MediaTek Helio G85) | Snapdragon 7 / Helio G9x ou melhor |
| Tela | HD (720p) | HD ou Full HD, com brilho alto (os vídeos são 720p) |
| Outros | microfone e alto-falante funcionando, sem capa cobrindo | carregador ligado durante a exposição |

Em aparelhos mais fracos a voz demora a responder e as partículas travam. **iPhone não é recomendado**: o
Safari limita o armazenamento offline e não deixa travar a tela deitada. Os valores são estimativas a partir do
que o app usa (reconhecimento de voz, vídeo e WebGL rodando juntos), não medições em aparelhos.

## Suporte do holograma e custo dos materiais

O suporte é uma caixa de papelão com o celular deitado **de tela para baixo** no topo e uma folha de acetato
inclinada a 45° por dentro, refletindo a tela para quem está de frente (efeito *Pepper's ghost*).

- Medida sugerida: cubo de **20 x 20 x 20 cm**. Com 20 cm de lado, a diagonal a 45° mede 28,3 cm, então uma
  folha de **acetato A4** (21 x 29,7 cm) serve quase sem cortar.
- Pinte ou forre o **interior de preto fosco**: o fundo escuro deixa o holograma mais nítido.
- Abra no topo uma janela do tamanho da tela do celular; o lado de cima do vídeo fica virado para o fundo da caixa.
- Passo a passo completo da montagem: veja o plano da oficina (arquivo `docs/Oficina_Holograma_Naves.docx`).

| Material | Quantidade | Custo estimado |
|---|---|---|
| Papelão ondulado (caixa reaproveitada ou folha 80 x 60 cm) | 1 | R$ 0 a R$ 8 |
| Folha de acetato transparente A4, 0,20 a 0,30 mm | 1 (+1 reserva) | R$ 4 a R$ 10 |
| Cartolina ou papel color set preto (forro interno) | 2 folhas | R$ 3 a R$ 6 |
| Cola quente (bastões) ou cola branca | 1 kit | R$ 5 a R$ 10 |
| Fita crepe ou fita dupla face | 1 rolo | R$ 5 a R$ 8 |
| **Total do suporte** | | **R$ 17 a R$ 42** |

Ferramentas que costumam ser reaproveitadas: estilete, régua de metal, lápis e pistola de cola quente.
O celular não entra na conta (usa-se um aparelho já existente; um Android usado que atenda aos requisitos
custa a partir de R$ 600). Os preços são estimativas de papelaria e podem variar.

## Tecnologias

Tudo roda **dentro do celular**: nenhuma chamada a servidor, CDN ou API depois da instalação.

| Parte | Tecnologia |
|---|---|
| Reconhecimento de voz | [Vosk](https://alphacephei.com/vosk/) (`vosk-browser` 0.0.8, WebAssembly) com o modelo `vosk-model-small-pt-0.3` e **gramática fechada** (só as frases dos comandos), confiança mínima por palavra |
| Detector de fala | [Silero VAD v5](https://github.com/snakers4/silero-vad) no [ONNX Runtime Web](https://onnxruntime.ai/) (WASM): abaixa a trilha sonora enquanto alguém fala |
| Captura de áudio | Web Audio API + **AudioWorklet** (reamostragem para 16 kHz) |
| Transição | [Three.js](https://threejs.org/) r187 com *shaders* GLSL próprios: no instante da troca, o próprio vídeo (ao vivo) se quebra do centro para as bordas em ~1.150 cacos e 4 mil pontos de poeira de luz que se espalham para todos os lados até a moldura; depois os mesmos pedaços voltam de onde pararam, pelo caminho inverso, e se encaixam formando o próximo vídeo (2 s no total) |
| Partículas da margem | Canvas 2D, girando em volta do vídeo na área escura |
| Vídeo | Duas camadas `<video>` alternadas (sem quadro preto entre vídeos), vinheta escura nos vídeos claros |
| Offline e instalação | **PWA**: Service Worker com 3 caches versionados (app, modelos, vídeos), suporte a `Range` para vídeo, `storage.persist()` |
| Quiosque | Tela cheia, Wake Lock (tela sempre ligada), watchdog que reinicia a voz se o microfone parar |
| Código | JavaScript puro (módulos ES), HTML e CSS, **sem etapa de build** |
| Testes | `node --test` (máquina de estados e normalizador de números falados) |

### Estrutura

```
index.html              tela (2 vídeos, partículas, vinheta, tela dos 2 modos, tela de toque e de carregamento)
manual.html             manual de uso (aberto pelo botão da tela inicial)
config.js               todas as constantes: modos, voz, holograma, partículas, trilha, cache
sw.js                   service worker (offline)
manifest.webmanifest    instalação do PWA (nome, ícones, tela cheia)
icons/                  ícones do app instalado e planeta da tela de carregamento (gerados de src/imagem/Icon_Planeta.png) e miniatura de compartilhar
src/
  main.js               liga tudo
  comum/intencoes.js    frases de comando → destino; gera a gramática do Vosk
  comum/modos.js        os 2 modos de uso (pasta dos vídeos, holograma, naves liberadas)
  estado/               máquina de estados (pura) e navegador
  video/player.js       troca de vídeos em 2 camadas
  visual/               partículas (Three.js) e partículas da margem
  voz/                  microfone, Vosk, VAD, normalizador de números
  audio/trilha.js       trilha sonora que abaixa durante a fala
  pwa/                  tela dos modos (selecao.js), quiosque (permissões, tela cheia, watchdog) e download para o cache
  qa.js                 atalhos de teste no console
  imagem/               imagens originais: Favicon.ico (aba do navegador), Icon_Planeta.png, thumbnail.png
lib/                    Vosk, Three.js e ONNX Runtime (cópias locais)
model/                  modelo Vosk em português e Silero VAD
videos/                 iniciar, iniciar-v, mapa, nave-01 … nave-32 (+ versões -v de saída), em 720p
videos-original/        os mesmos vídeos em 1080p (só no computador; fora do git, ver "Modos de uso")
audio/trilhaSonora.mp3  trilha instrumental
tests/                  testes automáticos
servidor.py             servidor local para testar no PC
renomear-videos.sh      renomeia vídeos novos para o padrão nave-NN.mp4
```

---

## Como o código funciona

Todo arquivo do código começa com um bloco de comentário explicando **para que serve**, **como funciona** e o
que dá para mudar **na oficina**. Este é o resumo.

### O caminho de um comando de voz

```
microfone
  └─ src/voz/captura.worklet.js   reduz o som para 16 kHz
       ├─ src/voz/vad.worker.js   detecta SE alguém está falando  → abaixa a trilha (src/audio/trilha.js)
       └─ Vosk (lib/vosk.js)      reconhece as palavras, só entre as frases da lista de comandos
            └─ src/voz/voz.js     descarta resultados com confiança baixa
                 └─ src/voz/normalizador.js   "vai pra nave 5 decola" → "nave cinco decola"
                      └─ src/main.js (onTexto) → src/comum/intencoes.js: "nave cinco decola" → 'nave-05'
                           └─ src/estado/navegador.js  pede o plano a src/estado/maquina.js
                                └─ executa: src/video/player.js (vídeos), src/visual/particulas.js (efeito)
```

### O que cada arquivo faz

| Arquivo | Papel | Mexer para… |
|---|---|---|
| `config.js` | painel de controle: todos os números e nomes ajustáveis | quase tudo: total de naves, tempos, voz, espelho, volume |
| `index.html` | a única página: visual (CSS) e as camadas de vídeo | texto da miniatura de compartilhamento |
| `src/main.js` | o maestro: cria as peças e liga uma na outra | entender o fluxo; testar com `goto()` |
| `src/comum/intencoes.js` | lista de comandos de voz e para onde levam | criar um comando novo |
| `src/comum/modos.js` | os 2 modos de uso (valores em `config.js → MODOS`) | mudar o que cada modo faz |
| `src/pwa/selecao.js` | tela inicial dos 2 modos | (raramente) |
| `manual.html` | manual de uso | atualizar instruções para o público |
| `src/voz/normalizador.js` | limpa o texto ouvido e acha o comando | aceitar um jeito novo de falar |
| `src/voz/voz.js` | microfone, Vosk e detector de fala | diagnóstico da voz |
| `src/estado/maquina.js` | **as regras**: qual vídeo e efeito vêm depois de qual | mudar a ordem ou os efeitos |
| `src/estado/navegador.js` | executa o plano passo a passo | (raramente) |
| `src/video/player.js` | duas camadas de vídeo, fade e bordas | (raramente) |
| `src/visual/particulas.js` e `shaders.js` | o efeito do vídeo virando partículas | avançado: forma e movimento |
| `src/visual/margem.js` | partículas decorativas na margem | (pelo `config.js`) |
| `src/comum/ajuda.js` | textos da tela de ajuda ("nave ajuda") de cada modo | mudar o que a ajuda diz |
| `src/visual/ajuda.js` | desenha a tela branca de ajuda e a explosão de partículas que a fecha | (tempo e quantidade em `config.js → AJUDA`) |
| `src/pwa/quiosque.js` | microfone, tela cheia, tela travada, tela de carregamento, "nave sair", vigia | (raramente) |
| `src/pwa/cache.js` e `sw.js` | modo offline | (só a versão do cache) |
| `tests/` | testes automáticos (`node --test`) | atualizar quando mudar uma regra |

### Adaptar para novos pontos (resumo)

1. **Vídeos**: grave no Google Earth (Google Earth Studio, ou Google Earth Pro com gravação de tela) o voo de entrada (do mapa até o ponto) e o de saída (do ponto até o
   mapa), começando e terminando no mesmo enquadramento do `mapa.mp4`. Exporte em MP4 (H.264) e converta para 1280x720, sem áudio, com o comando do item "Vídeos leves" abaixo.
2. **Nomes**: salve como `videos/nave-33.mp4` e `videos/nave-33-v.mp4` (o `renomear-videos.sh` ajuda).
3. **Código**: em `config.js`, mude `TOTAL_NAVES` para 33. O comando "nave trinta e três decola" passa a existir sozinho
   (`intencoes.js` monta os números por extenso de 1 até `TOTAL_NAVES`).
4. **Nome próprio** (opcional): para falar "nave praça" em vez de um número, acrescente em `criarIntencoes()`
   `m.set('nave praca', 'nave-33');` e, em `GRAFIAS_VOSK`, `praca: ['praça'],` (o modelo de voz conhece a palavra
   com cedilha). Toda palavra nova precisa existir no vocabulário do modelo.
5. **Cache**: aumente `CACHE_VERSOES.APP` (e `VIDEOS`, se trocou vídeos), rode `node --test` e teste com
   `python servidor.py`.

**Vídeos leves**: os vídeos do app ficam em 1280x720 (720p), sem áudio, com um quadro-chave por segundo, para o
celular decodificar dois ao mesmo tempo nas transições sem travar. Para converter um vídeo novo (com o
[FFmpeg](https://ffmpeg.org/) instalado):
```
ffmpeg -i entrada.mp4 -vf scale=1280:720:flags=lanczos -c:v libx264 -preset medium -crf 23 -profile:v high -pix_fmt yuv420p -g 30 -keyint_min 30 -sc_threshold 0 -movflags +faststart -an videos/nave-33.mp4
```

Detalhes, exercícios e cronograma: plano da oficina (`docs/Oficina_Holograma_Naves.docx`).

## Ajustes (em `config.js`)

| Quer… | Mude |
|---|---|
| Vídeo maior ou menor na tela | `HOLOGRAMA.ESCALA` (0.72 = 72%) |
| Espelhar a imagem (o reflexo inverte) | `HOLOGRAMA.ESPELHAR`: `'horizontal'`, `'vertical'` ou `'nenhum'` |
| Girar conforme a posição do celular | `HOLOGRAMA.GIRAR`: 0, 90, 180 ou 270 |
| Bordas escuras mais fortes ou mais finas | `HOLOGRAMA.VINHETA.INTENSIDADE` e `RAIO_LIVRE` |
| Mais ou menos partículas na margem | `HOLOGRAMA.MARGEM.QUANTIDADE` |
| Volume da música | `TRILHA.VOLUME` e `TRILHA.VOLUME_DURANTE_FALA` (música mais baixa = comandos entendidos melhor) |
| Transições mais rápidas ou mais lentas | `VIDEO.BORDAS_MS` (mapa → nave), `VIDEO.FADE_MS`, `PARTICULAS.DURACAO_MS` e `VIDEO.VELOCIDADE_RETORNO` (velocidade dos voos de volta) |
| Partículas mais leves (celular fraco) | `PARTICULAS.CACOS_X`, `CACOS_Y` e `POEIRA` (menos = mais leve) |
| Voz mais ou menos exigente | `VOZ.VOSK_CONF_MIN` (0.45 = padrão; maior = mais exigente) |

**Sempre que mudar algum arquivo do app**, aumente `CACHE_VERSOES.APP` (ex.: `naves-app-v6` → `naves-app-v7`) para o
celular buscar a versão nova. Ao trocar a trilha, aumente `CACHE_VERSOES.MODELOS`. Ao trocar vídeos, aumente
`CACHE_VERSOES.VIDEOS` (isso faz baixar todos os vídeos de novo).

---

## Publicar no GitHub Pages

1. Envie a pasta para um repositório no GitHub **usando git ou o GitHub Desktop**. Pelo site não dá, porque o
   envio pelo navegador recusa arquivos acima de 25 MB, e dois arquivos aqui são maiores
   (`model/vosk-model-small-pt-0.3.tar.gz` e `lib/ort/ort-wasm-simd-threaded.asyncify.wasm`). Nenhum passa de 50 MB.
   ```
   git init
   git add .
   git commit -m "Holograma Naves do Conhecimento"
   git branch -M main
   git remote add origin https://github.com/Projetos-EBAT/holograma-naves.git
   git push -u origin main
   ```
   Se o envio cair no meio (são ~320 MB), rode antes `git config http.postBuffer 524288000` e tente de novo.
2. No repositório: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch `main`, pasta `/ (root)`, **Save**.
3. Em alguns minutos o endereço aparece no topo dessa página (https://projetos-ebat.github.io/holograma-naves/). Ele já é HTTPS, então microfone, instalação e modo
   offline funcionam sem nenhuma configuração extra no celular.
4. **Miniatura ao compartilhar o link** (WhatsApp, LinkedIn etc.): o `index.html` já aponta para o endereço do
   Pages. Se o repositório mudar de nome ou de dono, troque as 4 ocorrências desse endereço no `index.html`,
   porque as redes sociais só aceitam a imagem com o endereço completo. Para conferir, cole o link no
   [Post Inspector do LinkedIn](https://www.linkedin.com/post-inspector/). O WhatsApp guarda a miniatura antiga
   por um tempo; teste mandando o link com um `?1` no final.

Observações:
- O arquivo `.nojekyll` faz o GitHub servir os arquivos exatamente como estão. Não apague.
- O GitHub Pages aceita sites de até 1 GB e cerca de 100 GB de tráfego por mês. Cada instalação baixa ~320 MB,
  então dá para umas 300 instalações por mês. Depois de instalado, o app não usa mais a internet.
- Para atualizar: mude os arquivos, aumente `CACHE_VERSOES.APP`, faça `git push`. No celular, abra o app com
  internet e feche e abra de novo.

## Testar no PC

```
python servidor.py
```
Abra `http://localhost:8080` no Chrome. No console: `goto('nave cinco decola')`, `goto('nave mapa')`, `saude()`,
`rotaCompleta()`, `relatorioCache()`. Testes automáticos: `node --test`.
Mais detalhes (celular pela rede local, cabo USB, offline) em [`COMO_TESTAR.md`](COMO_TESTAR.md).

---

## Créditos

Este projeto foi desenvolvido pelo **Claude** (Anthropic), junto com a experiência de duas pessoas:

- **Iara Bartalini**, que começou a programação com o modelo **Vosk** usando a versão gratuita do Claude,
  intercalando com ajustes manuais, e que **escolheu a trilha sonora**.
  LinkedIn: [linkedin.com/in/iaiakedemy](https://www.linkedin.com/in/iaiakedemy) ·
  Behance: [behance.net/im2b_criativando](https://www.behance.net/im2b_criativando)
- **Marina Micas**, responsável pela **idealização**, pela **criação dos vídeos no Google Earth** e pela continuação
  do código-base da Iara junto com o **Claude Pro**. Foi dela também a sugestão de adicionar uma trilha sonora.
  LinkedIn: [linkedin.com/in/marinamicas](https://www.linkedin.com/in/marinamicas/) ·
  Portfólio (ainda em atualização): [marinamicas.github.io/marina-portfolio](https://marinamicas.github.io/marina-portfolio/)

Nós duas estamos fazendo este aplicativo como **projeto final do curso** da
[Escola Brasileira de Arte e Tecnologia (EBAT), polo Rio de Janeiro](https://ebat.com.br/rio/).

No site [O Entrelaçamento Quântico](https://projetos-ebat.github.io/O-Entrelacamento-Quantico/), a Marina reuniu
todos os trabalhos que desenvolveu no curso. Falta apenas este projeto, que entra lá quando for finalizado.

Tivemos muita sintonia no desenvolvimento. 💙

### Terceiros
- Imagens dos vídeos: **Google Earth**.
- [vosk-browser](https://github.com/ccoreilly/vosk-browser/issues) e modelo [vosk-model-small-pt-0.3](https://alphacephei.com/vosk/models) (Apache 2.0).
- [Silero VAD](https://github.com/snakers4/silero-vad) (MIT).
- [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) (MIT).
- [Three.js](https://github.com/mrdoob/three.js) (MIT).

---

## Licença

Copyright © 2026 Marina Micas Jardim | marinamicas e Iara Magalhães B. Bartalini

Este projeto está licenciado sob a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0).

- ✅ **Compartilhar e adaptar:** você pode copiar, redistribuir e criar modificações a partir deste código.
- 📌 **Dar os devidos créditos:** atribua a autoria a Marina Micas Jardim | marinamicas e Iara Magalhães B. Bartalini, indique se houve alterações e inclua um link para https://github.com/Projetos-EBAT/holograma-naves.
- 🚫 **Uso não comercial:** não é permitido usar este material ou suas modificações para fins comerciais.
- 🔄 **Compartilha igual:** modificações devem ser distribuídas sob esta mesma licença.

As bibliotecas e modelos de terceiros listados acima continuam sob as licenças originais deles.

Consulte o arquivo [LICENSE](./LICENSE.md) ou o [texto oficial da licença](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode).
