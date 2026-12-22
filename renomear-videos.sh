#!/usr/bin/env bash
# Renomeia os vídeos para nomes simples, sem espaços nem acentos:
#   "0 - Iniciar.mp4"         -> iniciar.mp4
#   "0-V - Iniciar.mp4"       -> iniciar-v.mp4
#   "Mapa.mp4" / "Mapa - X"   -> mapa.mp4
#   "1 - Campo Grande.mp4"    -> nave-01.mp4
#   "1-V - Campo Grande.mp4"  -> nave-01-v.mp4
#
# Uso (a partir da pasta do projeto; no Windows, pelo Git Bash ou WSL):
#   DRY=1 bash renomear-videos.sh            # só mostra o que faria
#   bash renomear-videos.sh                  # renomeia de verdade
#   TOTAL_NAVES=33 bash renomear-videos.sh   # muda o total esperado na checagem final (padrão 32)
cd "${1:-videos}" || exit 1
shopt -s nullglob nocaseglob
TOTAL_NAVES="${TOTAL_NAVES:-32}"

for f in *.mp4; do
  tok="${f%% *}"                       # primeira palavra: "1", "1-V", "0", "Mapa"...
  tok="${tok%.[mM][pP]4}"              # "Mapa.mp4" -> "Mapa"
  if [[ "$tok" =~ ^([0-9]+)-[Vv]$ ]]; then
    n=$((10#${BASH_REMATCH[1]}))
    if [ "$n" -eq 0 ]; then new="iniciar-v.mp4"; else new=$(printf "nave-%02d-v.mp4" "$n"); fi
  elif [[ "$tok" =~ ^[0-9]+$ ]]; then
    n=$((10#$tok))
    if [ "$n" -eq 0 ]; then new="iniciar.mp4"; else new=$(printf "nave-%02d.mp4" "$n"); fi
  elif [[ "${tok,,}" == "mapa" ]]; then
    new="mapa.mp4"
  else
    [[ "$f" =~ ^(iniciar|iniciar-v|mapa|nave-[0-9]{2}|nave-[0-9]{2}-v)\.mp4$ ]] || echo "IGNORADO: $f"
    continue
  fi
  [ "$f" = "$new" ] && continue
  if [ -e "$new" ]; then echo "JÁ EXISTE, não sobrescrevi: $f -> $new"; continue; fi
  if [ -n "$DRY" ]; then echo "$f  ->  $new"; else mv -n -- "$f" "$new"; fi
done

# Checagem final: 3 + 2 x TOTAL_NAVES arquivos esperados
[ -n "$DRY" ] && exit 0
faltando=()
for b in iniciar iniciar-v mapa; do [ -e "$b.mp4" ] || faltando+=("$b.mp4"); done
for ((n = 1; n <= TOTAL_NAVES; n++)); do
  for s in "" "-v"; do
    b=$(printf "nave-%02d%s.mp4" "$n" "$s"); [ -e "$b" ] || faltando+=("$b")
  done
done
if [ ${#faltando[@]} -eq 0 ]; then
  echo "OK: todos os $((3 + 2 * TOTAL_NAVES)) vídeos esperados estão presentes."
else
  echo "FALTANDO (${#faltando[@]}): ${faltando[*]}"; exit 2
fi
