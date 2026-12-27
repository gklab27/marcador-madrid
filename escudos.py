#!/usr/bin/env python3
"""Escudos de la app en dos tamaños: medianos, uno por archivo, para las tarjetas de partido y las fichas (img/escudos, unos 13 KB cada uno),
y pequeños, de 36 en 36, para las filas y las tablas (img/laminas, unos 57 KB por lámina en lugar de 200).

  python3 madrid/escudos.py        necesita Pillow. Solo hace falta repetirlo si ../rffm.json cambia de escudos

Salen de las láminas de ../escudos, que no se tocan. claves.json guarda el orden: si cambiara, sync.py lo nota y la app vuelve a usar las láminas.
De aquí sale también el color de fondo que acompaña a cada escudo."""
import json, math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

R = Path(__file__).resolve().parent; LAM, OUT, LADO = json.loads((R.parent / "rffm.json").read_text(encoding="utf-8")), R / "img/escudos", 240
MINI, CHICO = R / "img/laminas", 66          # Se ven a 18-26 px: 66 basta para pantallas de triple densidad

# ───────── Color de fondo: el tono del color más característico del escudo, siempre con la misma luz para que el texto blanco se lea igual de bien
def oklch(x):
    r, g, b = (c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in (int(x[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    l, m, s = (v ** (1 / 3) for v in (.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b))
    a, b = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s
    return .2104542553 * l + .793617785 * m - .0040720468 * s, math.hypot(a, b), math.atan2(b, a)

def hexa(L, C, h):
    while True:
        a, b = C * math.cos(h), C * math.sin(h); l, m, s = ((L + x * a + y * b) ** 3 for x, y in ((.3963377774, .2158037573), (-.1055613458, -.0638541728), (-.0894841775, -1.291485548)))
        c = 4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s
        if C < .001 or all(-.0005 <= x <= 1.0005 for x in c): break
        C *= .94
    return "%02x%02x%02x" % tuple(round(255 * max(0, min(1, 12.92 * x if x <= .0031308 else 1.055 * x ** (1 / 2.4) - .055))) for x in c)

def tono(colores):
    v = [c for c in (oklch(x) for x in colores or [] if isinstance(x, str)) if c[1] >= .045]
    amarillo = lambda c: 1.15 < c[2] < 2.15 and c[0] > .62          # En oscuro se ve marrón: si hay otro color, mejor ese
    if not v: return hexa(.30, .012, 4.4)                           # Escudo en blanco y negro
    c = next((c for c in v[:3] if not amarillo(c) and c[1] >= .06), v[0])
    if amarillo(c): return hexa(.335, .05, 1.3)
    return hexa(.315, min(.62 * c[1], .098), .3 + (c[2] - .2) * .35 if .2 < c[2] < .95 else c[2])          # Rojos y naranjas, hacia el carmesí

def hechos():
    """Cuántos escudos tienen ya su archivo. Cero si rffm.json los ha cambiado de orden"""
    try: k = json.loads((OUT / "claves.json").read_text(encoding="utf-8"))
    except OSError: return 0
    return len(k) if LAM["keys"][:len(k)] == k else 0

def lamina(x):
    from PIL import Image
    n, f = x; hoja = Image.open(R.parent / "escudos" / f).convert("RGBA"); t = hoja.width // 3
    for i in range(n * 9, min(n * 9 + 9, len(LAM["keys"]))):
        a, b = i % 3 * t, i % 9 // 3 * t
        if LAM["keys"][i]: hoja.crop((a, b, a + t, b + t)).resize((LADO, LADO), Image.LANCZOS).save(OUT / f"{i}.webp", quality=82, method=4)

def chica(x):
    from PIL import Image
    n, f = x; Image.open(R.parent / "escudos" / f).convert("RGBA").resize((CHICO * 6, CHICO * 6), Image.LANCZOS).save(MINI / f"{n}.webp", quality=70, alpha_quality=50, method=4)

if __name__ == "__main__":
    for d in (OUT, MINI): d.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor() as ex: list(ex.map(lamina, enumerate(LAM["hd"]))); list(ex.map(chica, enumerate(LAM["sheets"])))
    (OUT / "claves.json").write_text(json.dumps(LAM["keys"]) + "\n", encoding="utf-8"); fs = list(OUT.glob("*.webp")); print(len(fs), "escudos,", sum(f.stat().st_size for f in fs) // 1024, "KB")
