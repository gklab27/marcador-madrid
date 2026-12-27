#!/usr/bin/env python3
"""Descarga de rffm.es todas las competiciones de la temporada (fútbol 11, fútbol 7, sala y debutantes) y escribe madrid/datos/.

  python3 madrid/sync.py            todo: unos 1.600 accesos, 3 o 4 minutos
  python3 madrid/sync.py --rapido   solo los grupos con partidos ya jugados que aún no tienen resultado

  datos/indice.json      categorías, ligas y grupos          datos/c/<liga>.json     clasificación y jornadas de cada grupo
  datos/equipos.json     nombre, escudo y grupos             datos/s/<lunes>.json    partidos de la semana, por días

Lo ejecuta solo .github/workflows/madrid-rffm.yml. Usa la API pública de la web y respeta su robots.txt: no descarga fichas de equipo,
de jugadores ni actas. Las plantillas y las actas no se guardan aquí: las pide servidor.mjs a rffm.es cuando alguien abre un equipo o un partido.
Si la descarga llega incompleta sale con error y deja los datos como estaban."""
import datetime, hashlib, json, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zoneinfo import ZoneInfo
import escudos as E, nombres as N

R = Path(__file__).resolve().parent
OUT, API = R / "datos", "https://www.rffm.es/api"
AHORA = datetime.datetime.now(ZoneInfo("Europe/Madrid")).replace(microsecond=0)
fallos = []

def api(path, **q):
    url = f"{API}/{path}?{urllib.parse.urlencode(q)}"
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as r: return json.load(r)
        except Exception as e: err = e; time.sleep(1.5 * (n + 1))
    fallos.append(f"{url}: {err}")

num = lambda v: int(v) if re.fullmatch(r"-?\d+", str(v or "")) else 0
gol = lambda v: int(v) if re.fullmatch(r"\d+", str(v or "")) else None
dia = lambda d: d[8:] + d[3:5] + d[:2] if re.fullmatch(r"\d\d-\d\d-\d{4}", d or "") else ""          # 20-12-2026 → 261220
txt, sin = N.txt, N.sin

# ───────── Categorías. Tercera Federación y Tercera Federación Femenina van aparte y con su propio escudo; el resto, con el de la RFFM
CATS = [("tercera-m", "Tercera Federación"), ("tercera-f", "Tercera Federación Femenina"), ("aficionado", "Aficionado"), ("aficionado-f", "Aficionado Femenino"), ("juvenil", "Juvenil"), ("juvenil-f", "Juvenil Femenino"), ("cadete", "Cadete"), ("cadete-f", "Cadete Femenino"),
        ("infantil", "Infantil"), ("infantil-f", "Infantil Femenino"), ("alevin", "Alevín"), ("alevin-f", "Alevín Femenino"), ("benjamin", "Benjamín"), ("benjamin-f", "Benjamín Femenino"), ("prebenjamin", "Prebenjamín"), ("debutante", "Debutante"), ("universitario", "Universitario"), ("veteranos", "Veteranos"), ("otras", "Otras")]
def categoria(c):
    n, t = sin(c["nombre"]), sin(f"{c['nombre']} {c['NombreCategoria']} {c['nombre_grupo_categoria']}")
    if n.startswith("TERCERA FEDERACION"): return "tercera-f" if "FEMENIN" in n else "tercera-m"
    for k, v in (("UNIVERSITARI", "universitario"), ("INCLUSIVO", "otras"), ("ANDANDO", "otras"), ("VETERANO", "veteranos"), ("DEBUTANTE", "debutante")):
        if k in t: return v
    b = next((v for k, v in (("PREBENJAMIN", "prebenjamin"), ("BENJAMIN", "benjamin"), ("ALEVIN", "alevin"), ("INFANTIL", "infantil"), ("CADETE", "cadete"), ("JUVENIL", "juvenil")) if k in t), "aficionado")
    return b + "-f" if "FEMENIN" in t and b != "prebenjamin" else b

# ───────── Escudos: se usan las láminas de ../escudos (y sus copias de img/escudos); los que no estén ahí se piden a la RFFM por su nombre de archivo
LAM = E.LAM
POS = {k: i for i, k in enumerate(LAM["keys"]) if k}
def escudo(p):
    f = (p or "").split("?")[0].rsplit("/pimg/", 1)[-1] if "/pimg/" in (p or "") else ""; k = hashlib.sha1(f.split("/")[-1].encode()).hexdigest()[:8]
    return -1 if not f or "escudo_rffm" in f.lower() or k in LAM.get("none", []) else POS.get(k, f)

def grupo(job, eq):
    """Clasificación y jornadas de un grupo. Apunta en eq los equipos: {código: [nombre, escudo]}"""
    comp, g, temp, campos = job["comp"], job["g"], job["temp"], job["campos"]
    def ver(cod, nombre, esc):
        n, e = N.equipo(nombre), escudo(esc); v = eq.get(cod)
        eq[cod] = [n if not v or len(n) > len(v[0]) else v[0], e if e != -1 or not v else v[1]]; return cod
    cal, cla = api("calendar", groupId=g["id"], competitionId=comp, seasonId=temp), api("standings", idGroup=g["id"], round=g["j"] or 1) if g["cla"] else {}
    if cal is None or cla is None: return None
    zonas = [[txt(z["nombre_promocion"]).capitalize(), z["color_promocion"].upper()] for z in cla.get("promociones") or [] if z.get("color_promocion")]; col = [z[1] for z in zonas]
    tabla = [[ver(r["codequipo"], r["nombre"], r["url_img"]), *(num(r[k]) for k in ("jugados", "ganados", "empatados", "perdidos", "goles_a_favor", "goles_en_contra", "puntos")),
              col.index(r["color"].upper()) if (r.get("color") or "").upper() in col else -1, num(r.get("puntos_sancion"))] for r in cla.get("clasificacion") or []]
    nadie = lambda n: not txt(n) or "NO ASIGNADO" in n.upper(); jornadas = []
    for i, r in enumerate(cal.get("rounds") or [], 1):
        nombre, d = N.jornada(r["jornada"]); ps, descansan = [], []
        for m in r["equipos"] or []:
            par = [None if nadie(m[f"equipo_{k}"]) else ver(m[f"codigo_equipo_{k}"], m[f"equipo_{k}"], m[f"escudo_equipo_{k}"]) for k in ("local", "visitante")]
            if None in par: descansan += [x for x in par if x]; continue
            x, y = gol(m["goles_casa"]), gol(m["goles_visitante"]); h = m["hora"] if re.fullmatch(r"\d\d:\d\d", m["hora"] or "") and m["hora"] != "00:00" else ""; w = N.campo(m["campo"])
            ps.append([*par, x if y is not None else None, y if x is not None else None, dia(m["fecha"]) or d, h, campos.setdefault(w, len(campos)) if w else -1, m["codacta"]])
        if ps: jornadas.append([nombre or r["codjornada"], d, ps, descansan, num(r["codjornada"]) or i])
    if not any("(vuelta)" in j[0] for j in jornadas):
        for j in jornadas: j[0] = j[0].replace(" (ida)", "")
    out = {"z": zonas, "t": tabla, "r": jornadas}
    if not tabla and not jornadas: out["e"] = [ver(t["cod_equipo"], t["nombre_equipo"], t["escudo_equipo"]) for t in api("group-teams", codgrupo=g["id"], codcompeticion=comp) or [] if t.get("retirado") != "1"]
    return out

def descarga():
    hoy = AHORA.date().isoformat(); ts = api("seasons") or sys.exit("rffm.es no responde")
    t = next((x for x in ts if x["fecha_inicio"] <= hoy <= x["fecha_fin"]), ts[0]); ligas = []
    for ty in "1234":
        for c in sorted(api("competitions", temporada=t["cod_temporada"], tipojuego=ty) or [], key=lambda c: num(c["Orden"])):
            k = categoria(c); n = sin(c["nombre"])
            ligas.append({"id": c["codigo"], "n": {"tercera-m": "Tercera Federación", "tercera-f": "Tercera Federación Femenina"}.get(k) or N.liga(c["nombre"]), "k": k, "m": int(ty), "min": num(c["minutos_juego"]), "copa": int(c["tipo_competicion"] == "1" or bool(re.search("COPA|TROFEO|FIESTA|JORNADA INICIAL", n)))})
    with ThreadPoolExecutor(8) as ex:
        for c, gs in zip(ligas, ex.map(lambda c: api("groups", competicion=c["id"]) or [], ligas)):
            c["g"] = [{"id": g["codigo"], "n": N.grupo(g["nombre"]), "j": num(g["total_jornadas"]), "cla": int(g["ver_clasificacion"] == "1")} for g in sorted(gs, key=lambda g: num(g["orden"]))]
    pos = [k[0] for k in CATS]; ligas.sort(key=lambda c: (pos.index(c["k"]), c["m"], c["copa"]))
    return {"temporada": t["nombre"], "sid": t["cod_temporada"], "ligas": [c for c in ligas if c["g"]]}

def antes(comp, g, campos, eq):
    """Lo que ya había de un grupo que ahora no responde"""
    try: a, n = lee(f"c/{comp}.json"), lee("equipos.json"); d = a["g"][g]
    except (OSError, KeyError): return {"z": [], "t": [], "r": []}
    for r in d["r"]:
        for m in r[2]:
            if m[6] >= 0: m[6] = campos.setdefault(a["f"][m[6]], len(campos))
    for i in [r[0] for r in d["t"]] + [x for r in d["r"] for m in r[2] for x in m[:2]] + d.get("e", []): eq.setdefault(i, n[i][:2])
    return d

def pide(jobs, eq, det):
    with ThreadPoolExecutor(8) as ex:
        for j, d in zip(jobs, ex.map(lambda j: grupo(j, eq), jobs)): det[j["comp"]][j["g"]["id"]] = d or antes(j["comp"], j["g"]["id"], j["campos"], eq)

def pendientes(det):
    """Grupos con algún partido de los últimos 5 días que ya debería haber acabado y no tiene resultado"""
    ini, fin = (AHORA - datetime.timedelta(days=5)).strftime("%y%m%d"), (AHORA - datetime.timedelta(minutes=50)).strftime("%y%m%d%H:%M")
    return {g for c in det.values() for g, d in c.items() if any(m[2] is None and m[4] >= ini and m[4] + (m[5] or "23:00") <= fin for r in d["r"] for m in r[2])}

fila = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
lee = lambda f: json.loads((OUT / f).read_text(encoding="utf-8"))

def escribe(ix, eq, det, campos, rapido=False):
    semanas, en, n = {}, {}, {}
    for c in ix["ligas"]:
        for g in c["g"]:
            d = det[c["id"]][g["id"]]; ids = dict.fromkeys([r[0] for r in d["t"]] + [x for r in d["r"] for m in r[2] for x in m[:2]] + d.get("e", [])); g["e"] = len(ids)
            for i in ids: en.setdefault(i, []).append(g["id"])
            for r in d["r"]:
                for m in r[2]:
                    if not m[4]: continue
                    f = datetime.datetime.strptime(m[4], "%y%m%d").date(); s = (f - datetime.timedelta(days=f.weekday())).strftime("%y%m%d")
                    semanas.setdefault(s, {}).setdefault(m[4], {}).setdefault(g["id"], []).append([*m[:4], m[5], m[7], r[0], *([r[4]] if str(r[4]) != r[0] else [])]); n[m[4]] = n.get(m[4], 0) + 1
    for s in ("c", "s"): (OUT / s).mkdir(parents=True, exist_ok=True)
    nuevos = {f"c/{c}.json": '{"f":' + fila(list(campos[c])) + ',"g":{\n' + ",\n".join(f'"{g}":{fila(d)}' for g, d in gs.items()) + "\n}}\n" for c, gs in det.items()}
    nuevos |= {f"s/{s}.json": "{\n" + ",\n".join(f'"{d}":{fila(gs)}' for d, gs in sorted(ds.items())) + "\n}\n" for s, ds in semanas.items()}
    nuevos["equipos.json"] = "{\n" + ",\n".join(f'"{i}":{fila([*eq[i][:2], en[i]])}' for i in sorted(en, key=num)) + "\n}\n"
    cab = {"temporada": ix["temporada"], "sid": ix["sid"], "actualizado": AHORA.isoformat(), "laminas": LAM["sheets"], "hd": LAM["hd"], "sueltos": E.hechos(), "tonos": "".join(map(E.tono, LAM["crests"])), "dias": dict(sorted(n.items())), "categorias": [k for k in CATS if any(c["k"] == k[0] for c in ix["ligas"])]}
    nuevos["indice.json"] = fila(cab)[:-1] + ',"ligas":[\n' + ",\n".join(map(fila, ix["ligas"])) + "\n]}\n"
    if rapido and all((OUT / f).exists() and (OUT / f).read_text(encoding="utf-8") == t for f, t in nuevos.items() if f != "indice.json"): return print("La RFFM no ha publicado resultados nuevos")
    for f, t in nuevos.items(): (OUT / f).write_text(t, encoding="utf-8")
    for f in [*(OUT / "c").glob("*.json"), *(OUT / "s").glob("*.json")]:
        if f"{f.parent.name}/{f.name}" not in nuevos: f.unlink()
    res = sum(m[2] is not None for c in det.values() for d in c.values() for r in d["r"] for m in r[2])
    print(f"{len(ix['ligas'])} ligas, {sum(len(c['g']) for c in ix['ligas'])} grupos, {len(en)} equipos, {sum(n.values())} partidos ({res} con resultado), {len(semanas)} semanas, {sum(isinstance(eq[i][1], str) for i in en)} equipos con escudo sin lámina, {len(fallos)} fallos")

def main():
    rapido = "--rapido" in sys.argv; viejo = lee("indice.json") if (OUT / "indice.json").exists() else None
    if rapido:
        ix, eq = viejo, {i: v[:2] for i, v in lee("equipos.json").items()}; arch = {c["id"]: lee(f"c/{c['id']}.json") for c in ix["ligas"]}
        det, campos = {c: a["g"] for c, a in arch.items()}, {c: {f: i for i, f in enumerate(a["f"])} for c, a in arch.items()}; toca = pendientes(det)
        if not toca: return print("No hay partidos pendientes de resultado")
    else: ix, eq = descarga(), {}; det, campos = {c["id"]: {} for c in ix["ligas"]}, {c["id"]: {} for c in ix["ligas"]}; toca = None
    jobs = [{"comp": c["id"], "g": g, "temp": ix["sid"], "campos": campos[c["id"]]} for c in ix["ligas"] for g in c["g"] if toca is None or g["id"] in toca]
    pide(jobs, eq, det)
    if len(fallos) > max(2, len(jobs) * .03): sys.exit(f"Descarga incompleta ({len(fallos)} fallos); no se toca nada\n" + "\n".join(fallos[:5]))
    if not rapido and viejo and viejo["temporada"] == ix["temporada"]:
        a, b = (sum(len(c["g"]) for c in x["ligas"]) for x in (viejo, ix))
        if b < a * .9: sys.exit(f"Los grupos bajan de {a} a {b}; no se toca nada")
    escribe(ix, eq, det, campos, rapido)

if __name__ == "__main__": main()
