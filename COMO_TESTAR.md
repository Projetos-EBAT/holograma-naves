# Como testar o Holograma Naves (PC e celular)

## 0. Pelo GitHub Pages (jeito mais fácil)
Abra no Chrome do celular o endereço do Pages (`https://projetos-ebat.github.io/holograma-naves/`), espere o anel
completar (download de ~320 MB, use Wi-Fi) e instale pelo menu ⋮ → **Instalar app**. Depois funciona sem internet.
Passo a passo de publicação: `README.md`.

## 1. No PC
```
python servidor.py
```
Abra `http://localhost:8080` no Chrome, escolha um dos 3 modos, permita o microfone e fale.
No console, `modo()` mostra o modo em uso. Para voltar à tela dos botões: `sessionStorage.clear(); location.reload()`.
Os modos Holograma Notebook e Normal (no PC) usam `videos-original/` se a pasta existir na raiz (ela não está no git).
(Use o `servidor.py`, não o `python -m http.server`: no Windows ele às vezes serve `.js` com o tipo errado e o app não carrega.)

## 2. No celular Android (mesma rede Wi-Fi do PC)
O Chrome só libera microfone, modo offline e instalação em HTTPS ou `localhost`. Para testar pela rede local:
1. Com `python servidor.py` rodando, anote o endereço "celular:" que ele mostra (ex.: `http://192.168.0.10:8080`).
   Se o Windows perguntar sobre o firewall, permita o Python em **redes privadas**.
2. No Chrome do celular, abra `chrome://flags/#unsafely-treat-insecure-origin-as-secure`,
   ative (**Enabled**), escreva o endereço do passo 1 no campo e toque em **Relaunch**.
3. Abra o endereço. O anel azul externo vai se preenchendo enquanto os ~850 MB são guardados para uso offline
   (deixe a tela ligada e o carregador conectado até completar a volta).
4. Menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
5. Teste offline: ative o modo avião e abra o app pelo ícone.

**Alternativa por cabo USB** (com as ferramentas do Android instaladas no PC):
`adb reverse tcp:8080 tcp:8080` e abra `http://localhost:8080` no celular — não precisa da flag.

**Para o quiosque definitivo**, publique a pasta num endereço HTTPS (ex.: GitHub Pages ou Netlify) e instale de lá.
A pasta `tests/` pode ir para o GitHub; ela não entra no cache do app.

### Permissões ao abrir (sem botão)
- Ao abrir, o Android pergunta na hora se o site pode usar o microfone: toque em **Permitir**.
- Som: se o app estiver instalado na tela inicial (ou o Chrome já confiar no site), ele começa sozinho.
  Senão, aparece a tela preta com o anel; qualquer toque nela libera o som (é exigência do navegador, não dá para pular).
- Se negar o microfone por engano: cadeado ao lado do endereço → Permissões → Microfone → Permitir, e recarregue.

## 3. Comandos de voz
| Fale | O que acontece |
|---|---|
| "nave mapa" | vai para o mapa (`mapa.mp4`). No planeta: fade → mapa. Numa nave: partículas saindo → `nave-NN-v` se formando → fade → mapa. Na tela inicial, inicia o holograma: `iniciar.mp4` → fade → mapa ("nave zero" foi retirado) |
| "nave um decola" … "nave trinta e dois decola" | do mapa: as bordas do mapa esmaecem até a nave aparecer (sem partículas). Numa nave: partículas saindo → retorno da nave se formando → nova nave |
| "nave menu" | volta para a tela dos 3 modos (esquece o modo e recarrega a página) |
| "nave ajuda" | tela branca com os comandos do modo (no Holograma Celular, sem as naves). Com ela aberta, outro comando fecha a tela explodindo em partículas e depois é executado. O texto *Dúvidas? fale "nave ajuda"* fica no canto (espelhado junto com o vídeo nos modos de holograma) |
| "nave planeta" | recomeça. Do mapa: `iniciar-v.mp4` direto (sem partículas) → fade → `iniciar.mp4` → fade → `mapa.mp4`. De uma nave: partículas saindo → `nave-NN-v` se formando → `iniciar-v.mp4` → fade → `iniciar.mp4` → fade → `mapa.mp4` |

Um comando dito durante uma animação corta o vídeo em andamento e segue para o novo destino. "mapa" sozinho, "nave noventa e nove" e nave sem "decola" (ex.: "nave vinte e cinco") não são comandos: o app deve ignorá-los. Diga "nave vinte e cinco decola", "nave vinte e dois decola" e "nave trinta e dois decola": não pode ir para a 5 nem para a 2. A música só começa depois do primeiro comando ("nave mapa"). 

## 4. Testes pelo console
No PC: F12 → Console. No celular: conecte no USB e abra `chrome://inspect` no PC.
- `goto('nave mapa')`, `goto('nave 14 decola')`, `goto('nave planeta')` — navega como se tivesse ouvido a frase
- `goto('nave ajuda')`, `ajuda.fechar()` — abre a tela de ajuda / fecha com a explosão
- `simularFrase('nove cinco')` — mostra o que o normalizador entende, sem navegar
- `saude()` — estado do Vosk, VAD e da navegação
- `relatorioCache()` — quantos arquivos já estão offline e o espaço usado
- `particulas(false)` / `particulas(true)` — desliga/liga as partículas para comparar
- `rotaCompleta()` — percorre todas as naves (demora alguns minutos)

Mensagens `[voz]` no console mostram cada frase ouvida, a confiança e se foi aceita ou descartada.

## 5. Holograma (celular deitado sobre a placa)
Tudo em `config.js` → `HOLOGRAMA`:
- `ESPELHAR`: o acetato inverte a imagem. Padrão `'vertical'` (desde 2026-12-04: com `'horizontal'` o reflexo saía de cabeça para baixo na caixa da usuária). Se sair de cabeça para baixo em outra caixa: `'horizontal'`.
- `QUIOSQUE.ORIENTACAO`: tela travada deitada (`'landscape-primary'`), para o celular de tela para baixo não girar sozinho.
- `GIRAR`: `0`, `90`, `180` ou `270`, para alinhar o vídeo com a placa.
- `ESCALA`: tamanho do vídeo (0.72 = 72% da tela); o resto é margem escura com partículas (`MARGEM`).
- `BORDA_SUAVE`: degradê na borda do vídeo para não aparecer um "retângulo" na placa.
- `FILTRO_VIDEO`: contraste/saturação extra.
- No celular: brilho no máximo, modo noturno/economia desligados, ambiente escuro.

## 6. Trilha sonora
A música instrumental fica em `audio/trilhaSonora.mp3` (veja `audio/LEIA-ME.md`). Ela abaixa sozinha enquanto alguém fala.
Volumes em `config.js` → `TRILHA`. No console: `trilha.definirVolume(0.2)`.

Vinheta: `HOLOGRAMA.VINHETA` escurece as bordas dos vídeos claros (mapa e naves). `RAIO_LIVRE` maior deixa a borda mais fina; `INTENSIDADE` 0..1; `SEM_VINHETA` lista os clipes que já têm fundo preto.

## 7. Ajustes finos (em `config.js`)
- `VOZ.VOSK_CONF_MIN` (0.45): aumente se houver comandos falsos com ruído; diminua se ele ignorar comandos certos.
- `PARTICULAS`: duração, densidade (`COLUNAS`/`LINHAS`), espiral, dispersão, ciano, tamanho, brilho.
  Se o aparelho engasgar, reduza `COLUNAS`/`LINHAS` (ex.: 160 × 90).
- `PARTICULAS.NO_INICIO`: `true` para ter partículas entre o planeta e o mapa antes do primeiro comando (só da tela parada).
- Mudou algo? Troque `CACHE_VERSOES.APP` (ex.: `naves-app-v3`) para o celular baixar a versão nova
  (os vídeos não são baixados de novo).
