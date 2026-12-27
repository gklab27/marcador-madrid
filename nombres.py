"""Nombres de ligas, equipos, grupos, jornadas y campos. La RFFM los escribe en mayúsculas, casi sin tildes y con muchas abreviaturas."""
import re

txt = lambda s: re.sub(r"\s+", " ", s or "").strip()
sin = lambda s: s.upper().translate(str.maketrans("ÁÉÍÓÚÜ", "AEIOUU"))
llano = lambda s: s.lower().translate(str.maketrans("áéíóúü", "aeiouu"))

MENOR, ARTICULO = {"de", "del", "y", "e", "a", "en"}, {"la", "las", "los", "el"}
SIGLA = set("""rfef rffm cd cf ad ud cp sad sd ac af fc fs fsf ef ed emf efmo edm cdb cde ucm uam upm urjc uax ue ceu ie uah uc3m uem ufv icade icai esic cff scd dav cdm ccd adc adcr pmd psg aa cunef unie uned cis ub
    ee pp eepp sek adf udf efm efs afe asd idb idm idv ies ceip cpee gsd race cfs""".split())
ACENTO = {llano(w): w for w in """fútbol atlético móstoles alcorcón leganés torrejón chamartín sebastián andrés alarcón agustín moscardó josé maría martín ángel unión fundación agrupación educación asociación concepción polígono román odón tetuán
    águilas olímpico olímpica católica politécnica vicálvaro jesús valentín fermín ramón joaquín simón félix nicolás tomás técnica médica pontificia ilusión selección antioqueña promoción formación ampliación recreación garcía sánchez rodríguez
    jiménez gómez pérez fernández lópez martínez velázquez príncipe príncipes américa américas ángeles ciclón halcón león japón aragón colón gaztambide inglés británico área académico rápido república público tierno galván ciudalcampo guzmán lázaro
    cárdenas árbol rincón méxico méjico minifútbol peñagrande alcalá chinchón griñón baztán huracán batán álamo chamberí cristóbal rascafría chapinería río bárbara vellón autónoma alemán rocío perelló apóstol balompié paraíso cármenes fátima fénix
    lavapiés natación neumáticos gimnástica ábaco yébenes sahagún jardinería cafetería pulpería caserío sección féminas spínola amorós fusión breogán márquez marqués júpiter orión hernández instalación julián navalcarbón abajón miró navafría raúl
    canódromo zofío rosalía pabellón echevarría durán álvarez almodóvar triángulo pías corazón estación jalón chacón zaburdón herrería díaz iván ártica muñoz suárez aragonés virgen óscar división autonómica alevín benjamín
    prebenjamín federación iniciación marañón stéfano jaén entrevías gonzález ríos salvanés montepríncipe guillén alhóndiga""".split()}
FIJO = [("Fuente El Saz", "Fuente el Saz"), ("Manzanares El Real", "Manzanares el Real"), ("Sevilla La Nueva", "Sevilla la Nueva"), ("Alfonso X El", "Alfonso X el"), ("Lorenzo de el", "Lorenzo de El"), ("Nalvacarnero", "Navalcarnero"), ("Antigüo", "Antiguo"), ("U.RJ.C", "U.R.J.C."), ("..", ".")]

romano = lambda l: len(l) > 1 and re.fullmatch(r"x{0,3}(?:ix|iv|v?i{0,3})", l)
def bien(s):
    """Mayúsculas, tildes y siglas de un nombre propio"""
    def w(m):
        l = m[0].lower(); ini = s[:m.start()]; antes = (re.findall(r"\S+", ini) or [""])[-1]
        if re.search(r"[^\W\d_]['’´]$", ini) and len(l) == 1 and l == "s": return "s"                    # Domino's
        if re.search(r"[^\W\d_]{4,}\.$", ini) and l in ("com", "es", "net", "org"): return l            # dirección web
        if l in SIGLA or romano(l) or (len(l) > 1 and not re.search("[aeiouáéíóúy]", l) and l != "st"): return l.upper()
        if len(l) == 1 and (l not in MENOR or m.end() == len(s) or s[m.end():m.end() + 1] in tuple(".0123456789") or re.search(r"\d-?$", ini)): return l.upper()
        if l in MENOR and antes and antes not in "-(": return l
        if l in ARTICULO and antes.lower() in MENOR: return l                                            # «San Sebastián de los Reyes», pero «Las Rozas» y «C.D. La Merced»
        l = ACENTO.get(llano(l), l); return l[:1].upper() + l[1:]
    s = re.sub(r"(?:[^\W\d_]\.)+[^\W\d_]?(?![^\W\d_])|[^\W\d_]+", lambda m: m[0].upper() if "." in m[0] else w(m), s)
    s = re.sub(r"\.(?=[A-ZÁÉÍÓÚÑ][a-záéíóúñ])", ". ", s)                                                 # C.D.Escolapios
    for a, b in FIJO: s = s.replace(a, b)
    return re.sub(r"\s+-\s*|\s*-\s+", " - ", s).strip(" -")

def liga(s):
    """«COPA JUVENIL - FASE FINAL F-11» → «Copa Juvenil · fase final»; «ALEVIN 1ª FASE» → «Alevín · 1.ª fase»"""
    s = bien(re.sub(r"\s*-?\s*\b(F-?7|F-?11|FS)\b", "", txt(s))); s = re.sub(r"\s+(?:Temporada )?20\d\d[/-](?:20)?\d\d$", "", s)
    s = re.sub(r"\bfase( de)?( [A-ZÁÉÍÓÚ]\w+)?", lambda m: m[0].lower(), s, flags=re.I)
    return re.sub(r"\s*(?:·|-)?\s+(?:(\d)\.?ª )?fase", lambda m: f" · {m[1]}.ª fase" if m[1] else " · fase", s)

def equipo(s):
    s = re.sub(r"\s*['\"´`‘’]+\s*([A-Z0-9]{1,2})\s*['\"´`‘’]+\s*$", r" \1", txt(s))
    s = re.sub(r"\bGredos San Diego\s*-?\s*(?=[^\W\d_]{2})", "Gredos San Diego - ", bien(s)); return re.sub(r"\bFútbol\. ", "Fútbol ", s)

ABREV = [(r"[\s-]+H\.?A\.?\s*\)|\s*-\s*\)", ")"), (r"\bHA (\d)", r"\1"), (r"\b(CDM|GSD)\.", r"\1"), (r"\(\s*(?:H\.?[ANB]\.?|T|TIERRA|HIERBA[^)]*|F[UÚ]TBOL SALA|F\.?S\.?)\s*\)", " "), (r"\bF\s*[/-]\s*(5|7|11)\b", r"F\1"), (r"(?:PTE\.|PENDIENTE)\s*(?:DE\s*)?(?:DETERMINAR|ASIGNA\w*).*", "Campo por confirmar"), (r"\bP\.? ?M\.? (?=\w)", "Polideportivo "),
         (r"\b(?:MPAL|MUN)\b\.?", "Municipal"), (r"\bCOL\. ?", "Colegio "), (r"\bPAB\b\.? ?", "Pabellón "), (r"\bPOL(?:ID)?\. ?|\bPVO\. ?", "Polideportivo "), (r"\bEST\. ?", "Estadio "), (r"\bD(?:P)?TVA\b\.?", "Deportiva"), (r"\bCDAD\. ?", "Ciudad "), (r"\bC(?:ENT|TRO)\. ?", "Centro "),
         (r"\bINST\. DEP\.", "Instalación Deportiva"), (r"\bDEP\.", "Deportivo"), (r"\bGLEZ\.", "González"), (r"\bFDEZ\.", "Fernández"), (r"\bJUAN ANT\.", "Juan Antonio"), (r"\bNTRA\. ?SRA\. ?", "Nuestra Señora "), (r"\bSTO\.", "Santo"), (r"\bURBANIZ\.", "Urbanización"), (r"\bASOC\. ?VEC\.", "Asociación de Vecinos"),
         (r"\bESC\. ?FUT\.", "Escuela de Fútbol"), (r"\bBº\.?", "Barrio"), (r"\bFUND\.", "Fundación"), (r"\bUNIV\.", "Universidad"), (r"\bPPES\. ?", "Príncipes de "), (r"\bSS REYES", "S.S. Reyes"), (r"POLIDEPORTIVO POLIDEPORTIVO", "Polideportivo")]
def campo(s):
    s = txt(s)
    for a, b in ABREV: s = re.sub(a, b, s, flags=re.I)
    s = bien(txt(s)); s = s if "(" in s else s.replace(")", ""); return re.sub(r"(?<=[a-záéíóú]{3})\.$", "", s).replace("Campo Por Confirmar", "Campo por confirmar")

def grupo(s):
    s = re.sub(r"\s*\bF-?(?:7|11)\b", "", txt(s), flags=re.I); s = bien(s).replace(" - ", " · ")
    return "Grupo único" if sin(s) in ("UNICO", "GRUPO UNICO", "") else s

def jornada(s):
    """«Octavos, 13-03-2027 (Ida)» → ("Octavos (ida)", "270313")"""
    n, d, x = re.fullmatch(r"(.*?)[\s,]*\(?(\d\d-\d\d-\d{4})?\)?\s*(\((?:ida|vuelta)\))?\s*", txt(s), flags=re.I).groups()
    n = re.sub(r"(\d)\s*[ºª]\s*ronda", r"\1.ª ronda", n, flags=re.I); return n + (" " + x.lower() if x else ""), d[8:] + d[3:5] + d[:2] if d else ""
