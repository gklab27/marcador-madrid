// Conexión directa con rffm.es para lo que no se guarda en datos/: plantillas, goleadores y marcadores en juego.
// La RFFM no deja que otra web lea sus páginas desde el navegador, así que la app se lo pide a este servidor y él a la RFFM.
//
//   node madrid/servidor.mjs          sirve la app completa en http://localhost:8080
//   api/rffm.mjs                      la misma conexión, publicada en Vercel
//
// Solo pide la ficha que alguien acaba de abrir, no la guarda en el proyecto y descarta lo que no es plantilla (domicilios, teléfonos, correos y fotos).
const RFFM = 'https://www.rffm.es', MEM = new Map(), num = v => +v || 0, cod = v => /^\d{1,10}$/.test(v || '') ? v : null;
const mayus = p => p.toLowerCase().replace(/(^|[\s'’.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|Y|E)(?= )/g, m => m.toLowerCase());
const persona = s => { const [a, n] = String(s || '').replace(/\s+/g, ' ').trim().split(/\s*,\s*/); return mayus(n ? `${n} ${a}` : a); };      // «PÉREZ GIL, ANA» → «Ana Pérez Gil»
class Fallo extends Error { constructor(estado, m) { super(m); this.estado = estado; } }

async function pide(ruta) {
  let r; try { r = await fetch(RFFM + ruta, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) }); } catch { throw new Fallo(502, 'rffm.es no responde'); }
  if (!r.ok) throw new Fallo(502, `rffm.es responde ${r.status}`); return r;
}

const VER = {
  // segundos que vale la respuesta, y cómo se obtiene
  plantilla: [6 * 3600, async q => {
    const id = cod(q.get('equipo')); if (!id) throw new Fallo(400, 'Falta el equipo');
    const h = await (await pide('/fichaequipo/' + id)).text(), m = h.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s), t = m && JSON.parse(m[1]).props?.pageProps?.team;
    if (!t?.nombre_equipo) throw new Fallo(404, 'La RFFM no tiene ficha de este equipo');
    const l = (k, c) => (t[k] || []).filter(x => x.nombre?.trim()).map(x => ({ id: x[c], n: persona(x.nombre) }));
    return { jugadores: l('jugadores_equipo', 'cod_jugador'), tecnicos: l('tecnicos_equipo', 'cod_tecnico'), auxiliares: l('auxiliares_equipo', 'cod_auxiliar'), delegados: l('delegados_equipo', 'cod_delegado') };
  }],
  goleadores: [3600, async q => {
    const g = cod(q.get('grupo')), c = cod(q.get('liga')); if (!g || !c) throw new Fallo(400, 'Falta el grupo');
    const d = await (await pide(`/api/scorers?idGroup=${g}&idCompetition=${c}`)).json();
    return { goles: (d?.goles || []).map(x => ({ id: x.codigo_jugador, n: persona(x.jugador), e: x.codigo_equipo, pj: num(x.partidos_jugados), g: num(x.goles), p: num(x.goles_penalti) })) };
  }],
  jornada: [45, async q => {
    const g = cod(q.get('grupo')), j = cod(q.get('jornada')); if (!g || !j) throw new Fallo(400, 'Falta el grupo');
    const d = await (await pide(`/api/results?idGroup=${g}&round=${j}`)).json(), gol = v => /^\d+$/.test(v || '') ? +v : null;
    return { partidos: (d?.partidos || []).map(p => ({ id: p.codacta, gl: gol(p.Goles_casa), gv: gol(p.Goles_visitante), juego: p.partido_en_juego === '1', nota: String(p.motivo_estado || '').trim() })) };
  }]
};

export async function GET(peticion) {
  const cab = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'x-robots-tag': 'noindex, nofollow' }, q = new URL(peticion.url, 'http://x').searchParams, ver = Object.hasOwn(VER, q.get('ver') || '') && VER[q.get('ver')];
  try {
    if (!ver) throw new Fallo(400, 'Petición desconocida');
    const k = ['ver', 'equipo', 'grupo', 'liga', 'jornada'].map(x => q.get(x)).join('|'); let e = MEM.get(k);
    if (!e || e.fin < Date.now()) { e = { fin: Date.now() + ver[0] * 1000, dato: ver[1](q) }; if (MEM.size > 300) MEM.delete(MEM.keys().next().value); MEM.set(k, e); e.dato.catch(() => MEM.delete(k)); }
    return new Response(JSON.stringify(await e.dato), { headers: { ...cab, 'cache-control': `public, max-age=${ver[0]}, s-maxage=${ver[0]}` } });
  } catch (e) { return new Response(JSON.stringify({ error: e instanceof Fallo ? e.message : 'No se ha podido leer la respuesta de la RFFM' }), { status: e.estado || 502, headers: { ...cab, 'cache-control': 'no-store' } }); }
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  const { createServer } = await import('node:http'), { readFile } = await import('node:fs/promises'), path = await import('node:path');
  const RAIZ = path.resolve(import.meta.dirname, '..'), TIPO = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', webmanifest: 'application/manifest+json' }, puerto = process.env.PORT || 8080;
  createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/api/rffm') { const x = await GET({ url: u.href }); r.writeHead(x.status, Object.fromEntries(x.headers)); return r.end(await x.text()); }
    if (u.pathname === '/') { r.writeHead(302, { location: '/madrid/' }); return r.end(); }
    const f = path.join(RAIZ, decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
    try { if (!f.startsWith(RAIZ + path.sep) || f.includes(path.sep + '.')) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': (TIPO[f.split('.').pop()] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-cache' }); r.end(b); }
    catch { r.writeHead(404).end('No encontrado'); }
  }).listen(puerto, () => console.log(`Marcador Madrid en http://localhost:${puerto}/madrid/`));
}
