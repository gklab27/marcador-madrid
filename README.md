# Live Score Madrid

Partidos, resultados, calendarios, clasificaciones, actas, goleadores y plantillas de todas las categorías y ligas de la Real Federación de Fútbol de Madrid (RFFM). Los datos salen de [rffm.es](https://www.rffm.es). La app no es de la RFFM.

**Web:** https://livescoremad.netlify.app/ (copia en https://gklab27.github.io/marcador-madrid/)

## Publicarla

- **Netlify (la web de la app):** está conectado a este repositorio y publica solo los cambios en `main`, salvo los que solo traen resultados o escudos de clubes (`netlify.toml` y `netlify/firma.sh`): cada publicación gasta 15 de los 300 créditos al mes del plan gratuito. Los resultados y esos escudos los lee de GitHub Pages (`<meta name="datos">` en `index.html`) y, si no contesta, de la copia que se publicó con la app. `netlify/functions/rffm.mjs` hace allí la conexión directa con la RFFM: las plantillas, las actas, los goleadores y los marcadores en juego se piden a rffm.es en el momento. No hay que configurar nada. Para forzar una publicación sin cambios, quitar un momento la línea `ignore` de `netlify.toml`.
- **GitHub Pages (no apagar: de ahí salen los resultados y los escudos):** en *Settings → Pages*, elegir *Deploy from a branch*, la rama `main` y la carpeta `/ (root)`. Desde entonces, cada cambio en `main` se publica solo.
  No puede hacer la conexión directa: ahí la app enlaza a la página oficial. Para tenerla, poner `https://livescoremad.netlify.app/api/rffm` en `<meta name="servidor">` de `index.html`.
- **Vercel:** también sirve, importando este repositorio sin tocar ninguna opción (`api/rffm.mjs`).
- **En el ordenador:** `node servidor.mjs` y abrir http://localhost:8080

## Datos

- `sync.py` descarga ligas, grupos, equipos y partidos en `datos/`. `.github/workflows/datos.yml` lo ejecuta solo: todo de madrugada y, en horas de partido, solo los grupos que esperan resultado.
- `nombres.py` tiene las reglas para escribir bien los nombres de equipos, campos, ligas y grupos (tildes, siglas y abreviaturas). En pantalla, `limpio()` y `corto()` de `app.js` dejan la denominación del club sin puntos (CD, AD, CDE, UD…) y quitan el «SAD» del final y la letra del equipo, que dentro de una liga solo se conserva si en el grupo juega otro equipo del mismo club. Como un club puede tener varios equipos en la misma categoría, cada uno en su liga, la letra sí sale en la ficha del equipo, el buscador, los favoritos y la Copa. Los clubes que la RFFM escribe sin denominación se quedan como están.
- `servidor.mjs` hace la conexión directa; `netlify/functions/rffm.mjs` la publica en Netlify y `api/rffm.mjs` en Vercel. Lo que pide no se guarda en el proyecto: los nombres de jugadores y técnicos nunca se suben aquí.
- `escudos.json` es la lista de los escudos que están en `img/escudos/` (tarjetas y fichas) y en `img/laminas/` (filas y tablas), con sus colores. `escudos.py` saca de ahí el fondo de cada club. Los escudos que no están en la lista se piden a rffm.es. Para poner uno mejor: `python3 escudos.py carpeta`, con un PNG cuadrado y transparente por escudo, llamado como su número. `clubes` da el escudo por el nombre del club cuando la RFFM no lo tiene (Parla Escuela y Remar).

## Diseño

- `app.css` sigue la organización de flashscore.com: cabecera oscura solo con las secciones, sin logo ni buscador (se busca desde Favoritos y, en el ordenador, desde el menú de la izquierda), barra de categorías, filtros y selector de día, ligas en tiras que se pliegan, fichas con apartados y, en el ordenador, menú a la izquierda. No usa su logo, su nombre, su letra, sus iconos ni su código. Los colores, en claro y en oscuro, están al principio del archivo.
- El logo es un silbato hecho con las letras LVSM. Está en `marca/` (SVG y PNG: con fondo, sin fondo para ponerlo sobre colores oscuros, en blanco y con el nombre; `perfil.png` para redes). La tarjeta que sale al compartir el enlace es `img/social.png`: 1200x630, con el logo solo sobre su fondo azul oscuro (`#001e28`). En la pestaña del navegador (`img/favicon.svg`) va solo la M con la bola, porque a ese tamaño el logo entero no se lee.
- Al cambiar el diseño o el logo hay que subir el número de `?v=` en `index.html`.
- La letra, Instrument Sans, va en `fuente/` (licencia OFL). La app no pide nada a otras webs, salvo los resultados y los escudos a su copia de GitHub Pages y a rffm.es los escudos que no tiene.

## Pruebas

`node pruebas/prueba.js` (necesita Playwright). Con `SOLO=dias,liga` delante se lanzan solo esas partes, y con una carpeta detrás guarda capturas.
