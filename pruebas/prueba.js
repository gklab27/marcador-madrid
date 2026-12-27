// node madrid/pruebas/prueba.js [carpeta de capturas]   Abre la app con los datos descargados y recorre lo principal. La conexión con la RFFM se simula.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..'), D = ROOT + '/madrid/datos/', shots = process.argv[2], lee = f => JSON.parse(fs.readFileSync(D + f)), IX = lee('indice.json'), EQ = lee('equipos.json');
const TY = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/json' };
let pedidos = [], fallos = 0; const ok = (n, c, x = '') => { if (!c) fallos++; console.log(c ? 'bien ' : 'FALLO', n, c ? '' : x); };
const TER = IX.ligas.find(c => c.k === 'tercera-m'), FEM = IX.ligas.find(c => c.k === 'tercera-f'), G = TER.g[0].id, DT = lee(`c/${TER.id}.json`).g[G], EQU = DT.t[0][0], ULT = DT.r.filter(r => r[2].some(m => m[2] != null)).pop();
const FUT = DT.r.flatMap(r => r[2].map(m => [r, m])).find(([, m]) => m[2] == null && m[5] && m[4] > '261227'); let vivo = null;
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), j = (x, s = 200) => { r.writeHead(s, { 'content-type': TY.json }); r.end(JSON.stringify(x)); };
  if (u.pathname === '/api/rffm') {
    pedidos.push(u.search); const v = u.searchParams.get('ver'), api = q.headers['x-modo']; if (api === 'mal') return j({ error: 'rffm.es no responde' }, 502); if (api === 'no') { r.writeHead(404); return r.end('<h1>404</h1>'); }
    return j(v === 'plantilla' ? { jugadores: [{ id: '1', n: 'Ana <b>Uno</b>' }, { id: '2', n: 'Eva Dos' }], tecnicos: [{ id: '3', n: 'Luz Tres' }], auxiliares: [], delegados: [] } : v === 'goleadores' ? { goles: [{ id: '2', n: 'Eva Dos', e: EQU, pj: 9, g: 7, p: 1 }] } : { partidos: vivo ? [vivo] : [] });
  }
  const f = path.join(ROOT, u.pathname.replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TY[f.split('.').pop()] || 'text/plain' }); r.end(b); });
});
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/madrid/`, br = await chromium.launch();
  const abre = async (w, h, hash = '', o = {}) => { const c = await br.newContext({ viewport: { width: w, height: h }, locale: 'es-ES', timezoneId: 'Europe/Madrid', ...o }), p = await c.newPage(); p.errs = []; p.fuera = new Set(); p.on('pageerror', e => p.errs.push(e.message)); p.on('request', r => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && u.hostname !== 'localhost') p.fuera.add(u.hostname); }); await c.route(/rffm\.es/, r => r.abort()); if (o.hora) await p.clock.install({ time: new Date(o.hora) }); await p.goto(url + hash); await p.waitForSelector('footer'); return p; };
  const va = async (p, h, s = 'footer') => { await p.evaluate(x => { document.querySelector('#main').innerHTML = ''; location.hash = x; }, h); await p.waitForSelector(s); }, src = (p, s) => p.locator(s).evaluateAll(a => a.map(x => x.getAttribute('src')));

  const datos = async () => {
    let mal = [], tot = 0; for (const c of IX.ligas) for (const [g, d] of Object.entries(lee(`c/${c.id}.json`).g)) { if (d.r.some(r => r[2].some(m => !EQ[m[0]] || !EQ[m[1]])) || d.t.some(r => !EQ[r[0]])) mal.push(g); tot += d.r.reduce((n, r) => n + r[2].filter(m => m[4]).length, 0); }
    ok('datos: todos los equipos tienen nombre', !mal.length, mal.join()); const sem = fs.readdirSync(D + 's').reduce((n, f) => n + Object.values(lee('s/' + f)).reduce((a, d) => a + Object.values(d).reduce((b, x) => b + x.length, 0), 0), 0), dias = Object.values(IX.dias).reduce((a, b) => a + b);
    ok('datos: las semanas suman los mismos partidos que las ligas', sem === tot && dias === tot, `${sem} ${tot} ${dias}`);
    ok('datos: sin nombres de personas ni teléfonos', !/jugador|telefono|correspondencia|delegado/i.test(fs.readFileSync(D + 'indice.json', 'utf8') + fs.readFileSync(D + 'equipos.json', 'utf8').slice(0, 2e5)));
  };
  const marca = async () => {
    const p = await abre(390, 844), m = JSON.parse(fs.readFileSync(ROOT + '/madrid/manifest.webmanifest')), png = f => { const b = fs.readFileSync(ROOT + '/madrid/' + f); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); }, og = await p.getAttribute('meta[property="og:image"]', 'content');
    ok('marca: iconos del tamaño que dicen', m.icons.every(i => png(i.src) === i.sizes) && png('img/icono-180.png') === '180x180'); ok('marca: imagen social de 1200x630 y dirección entera', /^https:.*\/madrid\/img\/social\.png$/.test(og) && png('img/social.png') === '1200x630' && fs.statSync(ROOT + '/madrid/img/social.png').size < 3e5);
    const b = await p.locator('.marca svg').boundingBox(); ok('marca: el logo está en la cabecera', b.width >= 30 && b.height >= 30); await p.context().close();
  };
  const escudos = async () => {
    const p = await abre(1280, 900, '#ligas'), r = await p.locator('.cats .bl').evaluateAll(a => a.map(b => [b.querySelector('h2').innerText.trim(), [...b.querySelectorAll('img')].map(i => i.getAttribute('src').replace(/img\/|(-96)?\.webp/g, ''))])), esp = n => ({ 'Tercera Federación': 'tercera-m', 'Tercera Federación Femenina': 'tercera-f' }[n] || 'rffm');
    ok('escudos: RFFM en todas menos las dos Terceras', r.length === IX.categorias.length && r.every(([n, i]) => i.every(x => x === esp(n))), JSON.stringify(r).slice(0, 400)); ok('ligas: están todas', await p.locator('.cats .ls li').count() === IX.ligas.length);
    await va(p, `#liga/${FEM.id}`, '.cab'); ok('escudo naranja en la femenina', (await src(p, '.cab .lg'))[0] === 'img/tercera-f.webp'); await va(p, `#liga/${TER.id}`, '.cab'); ok('escudo verde en la masculina', (await src(p, '.cab .lg'))[0] === 'img/tercera-m.webp');
    await p.click('#lado summary:has-text("Cadete")'); const cad = p.locator('#lado details[open] li a').first(), n = await cad.locator('span').innerText(); await cad.click(); await p.waitForFunction(x => document.querySelector('.cab h1')?.innerText === x, n); ok('escudo de la RFFM en una liga cadete', /Cadete/.test(n) && (await src(p, '.cab .lg'))[0] === 'img/rffm.webp'); ok('escudos sin errores', !p.errs.length, p.errs.join()); await p.context().close();
  };
  const liga = async () => {
    const p = await abre(1280, 900, `#liga/${TER.id}/${G}/clasificacion`), lee2 = () => p.locator('tbody tr').evaluateAll(a => Object.fromEntries(a.map(r => [r.querySelector('a').hash.split('/')[1], [...r.querySelectorAll('td')].slice(1, 9).map(c => +c.innerText.replace('−', '-'))])));
    const t = await lee2(); ok('clasificación: igual que la RFFM', DT.t.every(r => t[r[0]].join() === [...r.slice(1, 7), r[5] - r[6], r[7]].join()), JSON.stringify(t).slice(0, 300));
    await p.click('[data-id=casa]'); const c = await lee2(); await p.click('[data-id=fuera]'); const f = await lee2(); ok('clasificación: casa más fuera suma el total', DT.t.every(r => c[r[0]].every((v, i) => i === 7 && r[9] || v + f[r[0]][i] === t[r[0]][i])), JSON.stringify([c, f]).slice(0, 300));
    await va(p, `#liga/${TER.id}/${G}/resultados`, '.m'); ok('resultados: empieza por la última jornada', (await p.locator('.bl h3').first().innerText()).includes(ULT[0])); const n = await p.locator('.bl h3').count(); await p.click('[data-a=mas]'); await p.waitForFunction(k => document.querySelectorAll('.bl h3').length > k, n); ok('resultados: ver más jornadas', true);
    await va(p, `#liga/${TER.id}/${G}/equipos`, '.eqs'); ok('equipos: todos', await p.locator('.eqs li').count() === DT.t.length); await va(p, `#liga/${TER.id}/${G}/goleadores`, '.gol'); ok('goleadores', /Eva Dos/.test(await p.innerText('.gol')));
    const id = ULT[2][0][7]; await va(p, `#partido/${G}/${id}`, '.pt1'); ok('partido: marcador', (await p.innerText('.mar b')).replace(/\s/g, '') === `${ULT[2][0][2]}-${ULT[2][0][3]}`); ok('liga sin errores', !p.errs.length, p.errs.join()); await p.context().close();
  };
  const equipo = async () => {
    const p = await abre(390, 844, `#equipo/${EQU}/plantilla`); await p.waitForSelector('.pls'); const t = await p.innerText('#vivo'); ok('plantilla: jugadores, técnicos y goles', /Ana <b>Uno<\/b>/.test(t) && /7 goles/.test(t) && /Luz Tres/.test(t) && !/Delegados/.test(t), t); if (shots) await p.screenshot({ path: shots + '/plantilla.png' });
    await p.setExtraHTTPHeaders({ 'x-modo': 'mal' }); await p.reload(); await p.waitForSelector('[data-a=otra]'); ok('plantilla: avisa si la RFFM no responde', /no responde/.test(await p.innerText('#vivo'))); await p.setExtraHTTPHeaders({ 'x-modo': 'bien' }); await p.click('[data-a=otra]'); await p.waitForSelector('.pls'); ok('plantilla: reintentar funciona', true);
    await p.setExtraHTTPHeaders({ 'x-modo': 'no' }); await p.reload(); await p.waitForSelector('#vivo .btn'); ok('sin servidor: enlaza a la ficha oficial', await p.getAttribute('#vivo .btn', 'href') === 'https://www.rffm.es/fichaequipo/' + EQU); await p.setExtraHTTPHeaders({});
    await p.click('.fav'); await va(p, '#favoritos', '.fav'); ok('favoritos: guarda el equipo', await p.locator(`main h2 a[href^="#equipo/${EQU}/"]`).count() === 1); await p.reload(); await p.waitForSelector('.fav'); ok('favoritos: sigue tras recargar', true); await va(p, `#partidos/${ULT[2].find(m => m.includes(EQU))[4]}`, '.mio'); ok('partidos: el equipo seguido sale arriba', await p.locator('.mio .m').count() === 1 && (await p.innerText('.mio')).includes(TER.n));
    ok('equipo sin errores', !p.errs.length, p.errs.join()); await p.context().close();
  };
  const dias = async () => {
    const d = Object.entries(IX.dias).sort((a, b) => b[1] - a[1])[0], p = await abre(1280, 900, '#partidos/' + d[0]); ok('día con más partidos: los cuenta todos', (await p.innerText('.tit')).replace(/\D/g, '').endsWith(String(d[1])), await p.innerText('.tit')); const cerr = p.locator('.gr:not([open])').first(), g = await cerr.getAttribute('data-g'); await cerr.locator('summary').click(); await p.waitForSelector(`.gr[data-g="${g}"] .m`); ok('día: abre un grupo cerrado', await p.locator(`.gr[data-g="${g}"] .m`).count() > 0);
    await p.selectOption('[data-a=cat]', 'infantil'); await p.waitForFunction(() => [...document.querySelectorAll('.bl h2 a:first-child')].every(x => /Infantil/.test(x.innerText))); ok('día: filtra por categoría', await p.locator('.bl').count() > 0); await p.selectOption('[data-a=cat]', ''); await p.click('.fl[aria-label="Semana siguiente"]'); await p.waitForSelector('.dias'); ok('día: cambia de semana', !(await p.locator('.dias a').first().getAttribute('href')).includes(d[0]));
    const max = Math.max(...Object.values(IX.dias)), sinJugar = [...Array(200)].map((_, i) => new Date(Date.UTC(2000 + +IX.temporada.slice(2, 4), 9, 1 + i)).toISOString().slice(2, 10).replace(/-/g, '')).find(x => !IX.dias[x]), q = await abre(390, 844, '', { hora: `20${sinJugar.slice(0, 2)}-${sinJugar.slice(2, 4)}-${sinJugar.slice(4)}T12:00:00+01:00` }); await q.waitForSelector('.hoyno');
    ok('sin partidos hoy: abre en una jornada de verdad y enlaza a la otra', +(await q.innerText('.tit p')).replace(/\D/g, '') >= max * .03 && IX.dias[(await q.getAttribute('.hoyno', 'href')).split('/')[1]] >= max * .03, await q.innerText('.tit')); await q.context().close();
    await p.click('.bus'); await p.keyboard.type('moscardo aficionado'); await p.waitForSelector('#res li'); ok('buscador: sin tildes y con categoría', /Moscard/i.test(await p.locator('#res li').first().innerText())); await p.keyboard.press('Enter'); await p.waitForSelector('.eqc'); ok('buscador: Intro abre el primero', /Moscard/i.test(await p.innerText('h1'))); ok('día sin errores', !p.errs.length, p.errs.join()); await p.context().close();
  };
  const directo = async () => {
    const [r, m] = FUT, x = m[4], iso = `20${x.slice(0, 2)}-${x.slice(2, 4)}-${x.slice(4)}T${m[5]}:00+01:00`; vivo = { id: m[7], gl: 1, gv: 0, juego: true, nota: '' };
    const p = await abre(1280, 900, `#liga/${TER.id}/${G}/calendario`, { hora: new Date(Date.parse(iso) + 30 * 6e4) }); await p.waitForSelector('.m.vivo'); ok('en juego: marcador en directo', /En juego/.test(await p.innerText('.m.vivo')) && /1\s+0/.test(await p.innerText('.m.vivo')), await p.innerText('.m.vivo')); ok('en juego: solo pide las jornadas a la vista', pedidos.filter(q => q.includes('jornada') && q.includes(G)).every(q => q.includes(`jornada=${r[4]}`)));
    vivo = { ...vivo, gl: 2, juego: false }; await p.clock.runFor(61000); await p.waitForFunction(() => !document.querySelector('.m.vivo')); ok('en juego: pasa a final', /Final/.test(await p.locator(`.m[data-id="${m[7]}"]`).innerText())); await p.context().close(); vivo = null;
  };
  const confianza = async () => {
    const p = await abre(390, 844, '#datos'); await p.waitForSelector('.txt'); const e = await p.innerText('#est'), t = await p.innerText('main'); ok('datos a la vista: origen y hora de la última lectura', /rffm\.es/.test(e) && /\d\d:\d\d/.test(e) && await p.getAttribute('#est', 'href') === '#datos', e);
    ok('sobre los datos: dice de dónde salen y que no es oficial', /Real Federación de Fútbol de Madrid/.test(t) && /no es una app oficial/.test(t) && t.includes(IX.ligas.length)); ok('letra propia, sin pedirla fuera', await p.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some(f => f.family === 'Archivo' && f.status === 'loaded'))));
    for (const [v, u] of [[`liga/${TER.id}/${G}/clasificacion`, `/clasificaciones?temporada=${IX.sid}&tipojuego=1&competicion=${TER.id}&grupo=${G}`], [`equipo/${EQU}`, '/fichaequipo/' + EQU]]) { await va(p, '#' + v); ok(`enlace a la página oficial: ${v.split('/')[0]}`, (await p.getAttribute('.nota a[target]', 'href')).endsWith(u)); }
    ok('equipo: nombre completo en su ficha', await p.innerText('h1') === EQ[EQU][0]); const rep = []; for (const c of IX.ligas.filter((_, i) => i % 9 === 0)) { await va(p, `#liga/${c.id}/${c.g[0].id}/equipos`); const n = await p.locator('.eqs a').allInnerTexts(); if (new Set(n).size !== n.length) rep.push(c.n); } ok('nombres cortos: ninguno repetido en su grupo', !rep.length, rep.join());
    ok('solo se conecta con rffm.es', [...p.fuera].every(h => h === 'www.rffm.es'), [...p.fuera].join()); await p.context().close();
  };
  const ancho = async (w, h, colorScheme) => {
    const p = await abre(w, h, '', { colorScheme }), gr = IX.ligas.reduce((a, c) => c.g.length > a.g.length ? c : a), mal = [];
    for (const v of ['partidos/' + ULT[1], 'ligas', `liga/${TER.id}/${G}/clasificacion`, `liga/${gr.id}`, `liga/${gr.id}/${gr.g[1].id}/clasificacion`, `liga/${TER.id}/${G}/equipos`, `equipo/${EQU}`, `equipo/${EQU}/plantilla`, `partido/${G}/${ULT[2][1][7]}`, 'favoritos', 'datos', 'nada']) { await va(p, '#' + v, v === 'nada' ? '.caja' : 'footer'); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) mal.push(v + ' +' + o); if (shots) await p.screenshot({ path: `${shots}/${w}-${colorScheme}-${v.replace(/\W/g, '_')}.png` }); }
    ok(`${w}px ${colorScheme}: nada se sale`, !mal.length, mal.join()); ok(`${w}px ${colorScheme}: sin errores`, !p.errs.length, p.errs.join()); await p.context().close();
  };
  await Promise.all([datos(), marca(), escudos(), liga(), dias(), directo(), equipo(), confianza(), ancho(320, 640, 'light'), ancho(390, 844, 'dark'), ancho(768, 1024, 'light'), ancho(1280, 900, 'light')].map(x => x.catch(e => ok('se ha parado', false, e.message.slice(0, 500)))));
  await br.close(); srv.close(); console.log(fallos ? `fallos: ${fallos}` : 'fallos: ninguno'); process.exit(fallos ? 1 : 0);
})();
