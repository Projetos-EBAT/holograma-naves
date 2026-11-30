#!/usr/bin/env bash
# Renomeia os vídeos para nomes simples, sem espaços nem acentos:
#   "0 - Iniciar.mp4"         -> iniciar.mp4
#   "1 - Campo Grande.mp4"    -> nave-01.mp4
#   "1-V - Campo Grande.mp4"  -> nave-01-v.mp4
#
# Uso (a partir da pasta do projeto):
#   DRY=1 bash renomear-videos.sh     # só mostra o que faria
#   bash renomear-videos.sh           # renomeia de verdade
cd "${1:-videos}" || exit 1

for f in *.mp4; do
  tok="${f%% *}"                       # primeira palavra: "1", "1-V", "0"...
  if [[ "$tok" =~ ^([0-9]+)-[Vv]$ ]]; then
    new=$(printf "nave-%02d-v.mp4" "$((10#${BASH_REMATCH[1]}))")
  elif [[ "$tok" =~ ^[0-9]+$ ]]; then
    n=$((10#$tok))
    if [ "$n" -eq 0 ]; then new="iniciar.mp4"; else new=$(printf "nave-%02d.mp4" "$n"); fi
  else
    echo "IGNORADO: $f"; continue
  fi
  [ "$f" = "$new" ] && continue
  if [ -n "$DRY" ]; then echo "$f  ->  $new"; else mv -n -- "$f" "$new"; fi
done
