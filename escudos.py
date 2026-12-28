"""Escudos de los clubes y el color de fondo que acompaña a cada uno. Lo usa sync.py.

escudos.json tiene, por orden, la clave de cada escudo (sale de su nombre de archivo en la RFFM) y sus colores. El escudo número n está en dos tamaños:
img/escudos/n.webp, para las tarjetas de partido y las fichas, e img/laminas/ (de 36 en 36), para las filas y las tablas.
Los que no están en la lista, por ser de clubes nuevos o haber cambiado, la app los pide a rffm.es.
«clubes» da el número del escudo por el nombre del club, para los que no lo tienen puesto en la RFFM.

  python3 escudos.py carpeta        necesita Pillow. Cambia los escudos que haya en la carpeta (n.png, cuadrados y con transparencia) y rehace sus láminas"""
import json, math
from pathlib import Path

LISTA = json.loads(Path(__file__).with_name("escudos.json").read_text(encoding="utf-8"))
POS, SIN, CLUBES = {k: i for i, (k, _) in enumerate(LISTA["escudos"]) if k}, set(LISTA["sin"]), LISTA["clubes"]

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

TONOS = "".join(tono(c) for _, c in LISTA["escudos"])

# ───────── Poner escudos nuevos
def poner(carpeta):
    from PIL import Image
    img, por, lado = Path(__file__).with_name("img"), 36, 66          # En filas y tablas se ven a 18-26 px: 66 basta para pantallas de triple densidad
    ns = sorted(int(f.stem) for f in Path(carpeta).glob("*.png"))
    for n in ns: Image.open(Path(carpeta) / f"{n}.png").convert("RGBA").resize((512, 512), Image.LANCZOS).save(img / f"escudos/{n}.webp", quality=88, method=4)
    for k in sorted({n // por for n in ns}):
        hoja = Image.new("RGBA", (lado * 6, lado * 6))
        for n in range(k * por, k * por + por):
            f = Path(carpeta) / f"{n}.png" if n in ns else img / f"escudos/{n}.webp"
            if f.exists(): hoja.paste(Image.open(f).convert("RGBA").resize((lado, lado), Image.LANCZOS), (n % 6 * lado, n % por // 6 * lado))
        hoja.save(img / f"laminas/{k}.webp", quality=80, alpha_quality=80, method=4)
    print(len(ns), "escudos")

if __name__ == "__main__":
    import sys
    poner(sys.argv[1])
