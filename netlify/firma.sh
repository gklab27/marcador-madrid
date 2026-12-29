#!/bin/sh
# Resume en un código todo lo que hay en la app, menos lo que se lee de GitHub Pages (resultados y escudos de los clubes) y lo que no se ve en la web.
#   sh netlify/firma.sh          lo escribe: se guarda en version.txt al publicar
#   sh netlify/firma.sh igual    termina bien (0) si la web publicada ya tiene ese código: Netlify entonces no publica
# Si la web no contesta o no tiene el código, se publica. No se usa CACHED_COMMIT_REF porque sin caché vale lo mismo que COMMIT_REF.
WEB=${WEB:-https://livescoremad.netlify.app}
firma=$({ git ls-tree HEAD; git ls-tree HEAD img/; } | grep -vE "$(printf '\t')(datos|img|img/escudos|img/laminas|pruebas|\.github|README\.md|sync\.py|nombres\.py|escudos\.(py|json))$" | git hash-object --stdin) || exit 1
[ "$1" = igual ] || { echo "$firma"; exit; }
publicada=$(curl -fsSL -m 20 "$WEB/version.txt?$(date +%s)") || { echo "La web no dice qué versión tiene: se publica"; exit 1; }
[ "$publicada" = "$firma" ] && { echo "Solo han cambiado resultados o escudos: no hace falta publicar"; exit 0; }
echo "La app ha cambiado: se publica"; exit 1
