// Marcador Madrid: partidos, ligas, clasificaciones y equipos de la RFFM.
// Los datos salen de datos/ (los escribe sync.py). Plantillas, goleadores y marcadores en juego se piden en directo a servidor.mjs.
(() => {
  'use strict';
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], main = $('#main'), dlg = $('#dlg');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), may = s => s[0].toUpperCase() + s.slice(1);
  const nf = new Intl.NumberFormat('es-ES', { useGrouping: 'always' }), pl = (n, a, b) => `${nf.format(n)} ${n === 1 ? a : b}`;
  let IX, EQ, GR = {}, LI = {}, DE = {}, RUTA = [];
  const MODO = { 1: 'Fútbol 11', 2: 'Fútbol 7', 3: 'Fútbol sala', 4: 'Fútbol 5' }, MODOS = [[1, 'Fútbol 11'], [2, 'Fútbol 7'], [3, 'Fútbol sala']];

  // ───────── Preferencias (solo en este navegador)
  const leePref = () => { try { return JSON.parse(localStorage.getItem('marcador-madrid')) || {}; } catch { return {}; } };
  const P = { g: [], e: [], modo: 0, cat: '', ver: 'todos', ...leePref() }, guarda = () => { try { localStorage.setItem('marcador-madrid', JSON.stringify(P)); } catch { } };

  // ───────── Fechas: AAMMDD
  const f2 = d => new Date(2000 + +d.slice(0, 2), d.slice(2, 4) - 1, +d.slice(4), 12), ymd = d => `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const mas = (d, n) => { const x = f2(d); x.setDate(x.getDate() + n); return ymd(x); }, lunes = d => mas(d, -((f2(d).getDay() + 6) % 7)), fecha = (d, o) => f2(d).toLocaleDateString('es-ES', o).replace(/\./g, '');
  const ahora = (t = new Date()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(x => [x.type, x.value])); return { d: p.year + p.month + p.day, m: p.hour * 60 + +p.minute, h: `${p.hour}:${p.minute}` }; };
  const corta = d => fecha(d, { day: 'numeric', month: 'short' }), larga = d => may(fecha(d, { weekday: 'long', day: 'numeric', month: 'long' }));
  const tramo = ps => { const d = ps.map(m => m.d).filter(Boolean).sort(), a = d[0], b = d.at(-1); return !a ? '' : a === b ? corta(a) : a.slice(0, 4) === b.slice(0, 4) ? `${+a.slice(4)}-${corta(b)}` : `${corta(a)} - ${corta(b)}`; };
  // De cuándo son los datos. Se dice en todas las pantallas, y en otro color si llevan más de día y medio sin renovarse
  const cuando = () => { const a = ahora(new Date(IX.actualizado)), n = Math.round((f2(ahora().d) - f2(a.d)) / 864e5); return `${n < 1 ? 'hoy' : n === 1 ? 'ayer' : corta(a.d)}, ${a.h}`; }, viejo = () => Date.now() - new Date(IX.actualizado) > 36 * 36e5;

  // ───────── Datos
  const cache = new Map(), pide = f => { if (!cache.has(f)) { const p = fetch(`datos/${f}?v=${encodeURIComponent(IX?.actualizado || Date.now())}`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }); p.catch(() => cache.delete(f)); cache.set(f, p); } return cache.get(f); };
  // Partido, venga de donde venga: { g grupo, l, v, gl, gv, d, h, w campo, id acta, j jornada, nj número de jornada }
  const deJornada = (g, r, m, campos) => ({ g, l: m[0], v: m[1], gl: m[2], gv: m[3], d: m[4], h: m[5], w: m[6] >= 0 ? campos[m[6]] : '', id: m[7], j: r[0], nj: r[4] });
  const deSemana = (g, d, m) => ({ g, l: m[0], v: m[1], gl: m[2], gv: m[3], d, h: m[4], id: m[5], j: m[6], nj: m[7] ?? m[6] });
  async function grupo(g) { const a = await pide(`c/${GR[g].liga.id}.json`), d = a.g[g]; return { ...d, ps: d.r.flatMap(r => r[2].map(m => deJornada(g, r, m, a.f))) }; }
  const jor = j => /^\d+$/.test(j) ? 'Jornada ' + j : may(j.toLowerCase()), nombre = i => EQ[i]?.[0] || 'Equipo', orden = (a, b) => a.d.localeCompare(b.d) || (a.h || '99').localeCompare(b.h || '99');
  const varios = g => GR[g].liga.g.length > 1, titGrupo = g => GR[g].liga.n + (varios(g) ? ' · ' + GR[g].n : ''), principal = i => EQ[i][2].find(x => !GR[x].liga.copa) || EQ[i][2][0];

  // ───────── Nombres cortos para filas y tablas: «A.D. Unión Adarve A» → Unión Adarve A. El completo está en la ficha del equipo
  const ABREV = [[/\bEsc(?:uelas?)?\.? (?:Mpal\.|Mun\.|Municipal) (?:de )?(?:Fut\.|Fútbol|F\.) (?:Pvo\. |de )?/, 'EMF '], [/\b(?:Escuelas? (?:de )?(?:Fútbol|Fut\.|F\.)|Esc\. ?(?:de )?F(?:ut)?\.) (?:de )?/, 'EF '], [/\bEsc(?:uelas?)?\.? (?:Dep\.|Deportivas?) (?:de )?(?:Fútbol )?(?:Mpal\. )?(?:de )?/, 'ED '], [/\bEsc(?:uela)?\.? (?:Mun\.|Municipal) (?:de )?/, 'EM '],
    [/Gredos San Diego - /, 'GSD '], [/ \(FS\) /, ' '], [/\bFútbol Sala\b/g, 'FS'], [/\bUnión Deportiva\b/, 'UD'], [/\bUniversidad\b/, 'Univ.'], [/\bAsoc\. ?Vec\./, 'A.V.'], [/\bAsoc\. ?Dep\. /, ''], [/\bReal C\.D\./, 'R.C.D.'], [/ (Madrid) (?:Club de Fútbol|C\.F\.) Femenino/, ' $1 C-FF']];
  const CLUB = [/^ (?:S\.A\.D\.?|SAD) /, /^ (?:Club|Agrupación) (?:Deportivo Elemental |Deportiv[oa] |de Fútbol |de Atletismo |Polid\. )?/, /^ (?:A\. ?D\.?(?:Y\.? ?C\.)?|A\.D\.C\.(?:R\.)?|A\.C\.[DR]\.|A\.J\.D\.C\.|A\.S\.D\.|AD|ASD|C\.F\.(?:D\.)?|C\.D\.?|C\.D\.[EBA]\.?|C\.P\.|C\.R\.|C\.S\.D\.|C\.|CDE\.?|CDB|CD|U\.D\.|F\.C\.|FC) (?:de Fútbol )?/,
    / (?:S\.?A\.?D\.?|C\.?F\.?F?|F\.?C\.?|C\.?D|C\.D\.|F\.S\.[FM]\.?|FSF|Club de Fútbol|Fútbol Club)(?= $| - )/];
  function breve(s) {
    const [, n, l = ''] = s.match(/^(.*?)(?: ([A-Z]))?$/), junta = x => x.replace(/ +/g, ' '); let x = junta(` ${n} `); for (const [a, b] of ABREV) x = junta(x.replace(a, b)); const largo = x.replace(CLUB[0], ' ').replace(/ (?:S\.A\.D\.|SAD) $/, ' ');
    for (let a = ''; a !== x;) { a = x; for (const r of CLUB) { const y = junta(x.replace(r, ' ')); if (y.trim()) x = y; } }
    if (x.trim().length < 6) x = largo; x = x.replace('C-FF', 'CFF').replace(/\b(?:[A-ZÁÉÍÓÚ]\.)+(?:[A-Z]\b\.?)?(?= |$)/g, m => m.length > 2 ? m.replace(/\./g, '') : m).trim().replace(/\.$/, ''); return [may(x), l];
  }
  const BREVE = new Map(), CORTO = new Map(), br = i => BREVE.get(i) || BREVE.set(i, breve(nombre(i))).get(i);
  function corto(i) {                // Si dos equipos del mismo grupo quedaran igual, se usa el nombre completo
    if (!CORTO.has(i)) { const k = br(i).join(), igual = EQ[i]?.[2].some(g => DE[g].some(o => o !== i && br(o).join() === k)); CORTO.set(i, igual ? [nombre(i).replace(/ [A-Z]$/, ''), br(i)[1]] : br(i)); }
    return CORTO.get(i);
  }
  const corta1 = i => corto(i).join(' ').trim(), nom = i => { const [n, l] = corto(i); return `<span class="n"><span>${esc(n)}</span>${l ? `<i>&nbsp;${l}</i>` : ''}</span>`; };

  // ───────── Conexión directa con la RFFM
  const SRV = $('meta[name=servidor]').content || (location.hostname.endsWith('.github.io') ? '' : '/api/rffm'), VIVO = new Map(), directo = new Map();
  class SinServidor extends Error { }
  function rffm(q, seg = 3600) {
    if (!SRV) return Promise.reject(new SinServidor()); const u = `${SRV}?${new URLSearchParams(q)}`, e = directo.get(u); if (e && e.fin > Date.now()) return e.p;
    const p = fetch(u).then(async r => { let j; try { j = await r.json(); } catch { throw new SinServidor(); } if (!r.ok) throw Error(j.error || 'La RFFM no responde'); return j; }, () => { throw Error('No hay conexión'); });
    directo.set(u, { p, fin: Date.now() + seg * 1000 }); p.catch(() => directo.delete(u)); return p;
  }
  const oficial = (s, c, g) => `https://www.rffm.es/competicion/${s}?temporada=${IX.sid}&tipojuego=${c.m}&competicion=${c.id}&grupo=${g}`, ficha = i => 'https://www.rffm.es/fichaequipo/' + i;
  const minutos = h => +h.slice(0, 2) * 60 + +h.slice(3), posible = m => { const a = ahora(), t = m.h ? a.m - minutos(m.h) : -1; return m.gl == null && m.d === a.d && t >= 0 && t < 150; };
  const clave = id => { const p = VIVO.get(id); return p ? [p.gl, p.gv, p.juego].join() : ''; }, vivo = m => posible(m) ? ` data-vivo="${m.g}|${m.nj}"` : '';
  async function marcadores() {      // Pide solo las jornadas que se están viendo y tienen algún partido a esta hora
    if (!SRV || document.hidden) return; const js = new Set(); $$('.m:not([data-vivo]), .pt1:not([data-vivo])').forEach(e => { const M = VISTOS.get(e.dataset.id); if (M && posible(M)) e.dataset.vivo = `${M.g}|${M.nj}`; });
    $$('[data-vivo]').forEach(e => { if (e.offsetParent) js.add(e.dataset.vivo); }); if (!js.size) return;
    await Promise.all([...js].slice(0, 12).map(async k => { const [g, j] = k.split('|'); try { (await rffm({ ver: 'jornada', grupo: g, jornada: j }, 45)).partidos.forEach(p => VIVO.set(p.id, p)); } catch { } }));
    $$('.m[data-vivo]').forEach(e => { const p = VIVO.get(e.dataset.id), M = VISTOS.get(e.dataset.id); if (p && M && (p.gl != null || p.juego)) { const t = document.createElement('template'); t.innerHTML = fila(M, { fecha: e.dataset.f, yo: e.dataset.yo }); e.replaceWith(t.content); } });
    const f = $('.pt1[data-vivo]'); if (f && clave(f.dataset.id) !== f.dataset.s) f.matches('a') ? DEST() : ruta(0);      // El marcador grande, solo si ha cambiado algo
  }
  setInterval(marcadores, 60000); document.addEventListener('visibilitychange', marcadores);
  let visto = Date.now(); document.addEventListener('visibilitychange', async () => {      // Al volver a la app tras un rato, mira si hay datos nuevos
    if (document.hidden || dlg.open || !IX || Date.now() - visto < 9e5) return; visto = Date.now();
    try { if ((await (await fetch('datos/indice.json?v=' + visto)).json()).actualizado !== IX.actualizado) location.reload(); } catch { }
  });

  // ───────── Escudos e iconos
  const ICO = { estrella: '<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.800L12 16.800l-5.300 2.800 1.100-5.800L3.500 9.700l5.900-.800z"/>', partidos: '<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 10h17M8 2.800V7M16 2.800V7"/>', ligas: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500C3.500 9 5 10.500 7.300 10.800M17 5.500h3.500c0 3.500-1.500 5-3.800 5.300M12 14v4M8 20.500h8"/>', izq: '<path d="M15 5l-7 7 7 7"/>', der: '<path d="M9 5l7 7-7 7"/>', fuera: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', gol: '<circle cx="12" cy="12" r="9.200"/><path class="pz" d="M12 7.200l4.600 3.300-1.800 5.400H9.200L7.400 10.500zM8.800 3.700l3.200 1.800 3.200-1.800-3.200-.700zM20.900 10l-2 2.600 1.300 3.300.8-2.800zM3.100 10l2 2.600-1.300 3.300-.8-2.800zM17.200 19.300l-3.500.2-1 1.800 3-.8zM6.800 19.300l3.500.2 1 1.800-3-.8z"/>', cambio: '<path class="en" d="M8 20V5M4 9l4-4 4 4"/><path class="sa" d="M16 4v15M12 15l4 4 4-4"/>', entra: '<path d="M12 20V5M6 11l6-6 6 6"/>', sale: '<path d="M12 4v15M6 13l6 6 6-6"/>', si: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', no: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>', lupa: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>' };
  const ico = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`, fuera = (t, u, c = '') => `<a${c ? ` class="${c}"` : ''} href="${esc(u)}" target="_blank" rel="noopener">${t}${ico('fuera')}</a>`;
  const LOGO = { 'tercera-m': 'tercera-m', 'tercera-f': 'tercera-f' }, logo = (k, s) => `<img class="lg" src="img/${LOGO[k] || 'rffm'}${s > 44 ? '' : '-96'}.webp" alt="" width="${s}" height="${s}">`;
  const lamina = (f, j, n) => `background-image:url(../escudos/${f});background-size:${n * 100}% ${n * 100}%;background-position:${j % n * 100 / (n - 1)}% ${Math.floor(j / n) * 100 / (n - 1)}%`;
  function escudo(i, s = 22) {
    const x = EQ[i]?.[1] ?? -1;
    if (typeof x === 'string') return `<img class="es" style="--s:${s}px" alt="" loading="lazy" referrerpolicy="no-referrer" src="https://www.rffm.es/_next/image?${esc(new URLSearchParams({ url: 'https://appweb.rffm.es/pnfg/pimg/' + x, w: 256, q: 90 }))}">`;
    if (s > 40 && x >= 0 && x < IX.sueltos) return `<img class="es" style="--s:${s}px" alt="" src="img/escudos/${x}.webp" width="${s}" height="${s}">`;
    const f = x < 0 ? '' : s > 40 ? IX.hd[Math.floor(x / 9)] : IX.laminas[Math.floor(x / 36)];
    if (f) return `<span class="es" style="--s:${s}px;${s > 40 ? lamina(f, x % 9, 3) : lamina(f, x % 36, 6)}"></span>`;
    return `<svg class="es sin" style="--s:${s}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.500 2.800v6.400c0 5.400-3.600 8.800-8.500 10.800-4.900-2-8.500-5.400-8.500-10.800V4.800z"/></svg>`;
  }
  const tono = i => { const x = EQ[i]?.[1]; return '#' + (x >= 0 && IX.tonos?.substr(x * 6, 6) || '272e35'); };      // Fondo oscuro con el color del escudo
  const ESTR = ico('estrella').replace('"i"', '"i mk"'), sigue = s => s ? 'Siguiendo' : 'Seguir', estrella = (t, id, n) => { const s = P[t].includes(id); return `<button type="button" class="fav" data-a="fav" data-t="${t}" data-id="${id}" aria-pressed="${s}" aria-label="${esc(`${sigue(s)} ${n}`)}">${ico('estrella')}<span class="no">Seguir</span><span class="si">Siguiendo</span></button>`; };

  // ───────── Partido en una fila
  const VISTOS = new Map(); let DEST;
  function estado(m) {
    const p = VIVO.get(m.id), a = ahora(); if (p && m.gl == null && (p.gl != null || p.juego)) return { gl: p.gl ?? 0, gv: p.gv ?? 0, juego: p.juego, fin: !p.juego, t: p.juego ? 'En juego' : 'Final' };
    if (m.gl != null) return { gl: m.gl, gv: m.gv, fin: true, t: 'Final' };
    const paso = m.d && m.d < a.d || (m.d === a.d && m.h && a.m - minutos(m.h) >= 150); return { gl: null, gv: null, paso, t: paso ? 'Sin resultado' : '' };
  }
  const signo = (gl, gv, casa) => { const d = (gl - gv) * (casa ? 1 : -1); return d > 0 ? ['w', 'G', 'Ganado'] : d ? ['d', 'P', 'Perdido'] : ['e', 'E', 'Empatado']; };
  function fila(m, o = {}) {
    VISTOS.set(m.id, m); const s = estado(m), pierde = (a, b) => s.fin && a < b ? ' x' : '', r = o.yo && s.fin ? signo(s.gl, s.gv, m.l === o.yo) : null;
    const eq = (k, i, a, b) => `<span class="eq ${k}${pierde(a, b)}">${escudo(i, 24)}${nom(i)}</span>`, g = (k, a, b) => `<b class="g ${k}${pierde(a, b)}">${a ?? ''}</b>`, h = o.fecha ? `<b class="f">${m.d ? corta(m.d) : 'Sin fecha'}</b>${s.juego ? '' : m.h}` : `<b>${m.h || (s.fin ? 'Final' : 'Sin hora')}</b>`;
    return `<a class="m${r ? ' cr' : ''}${s.juego ? ' vivo' : ''}${s.paso ? ' paso' : ''}" href="#partido/${m.g}/${m.id}" data-id="${m.id}"${o.fecha ? ' data-f="1"' : ''}${o.yo ? ` data-yo="${o.yo}"` : ''}${vivo(m)}><span class="h">${h}${s.t ? `<span class="${s.juego ? 'jg' : 'oc'}">${s.t}</span>` : ''}</span>${eq('l', m.l, s.gl, s.gv)}${g('a', s.gl, s.gv)}${g('b', s.gv, s.gl)}${eq('v', m.v, s.gv, s.gl)}${r ? `<i class="r ${r[0]}" title="${r[2]}">${r[1]}</i>` : ''}</a>`;
  }
  // La tarjeta de partido: a cada lado un equipo, con el color de su escudo. Abre la ficha del partido y, como destacado, la lista del día
  function escena(m, D, o = {}) {
    VISTOS.set(m.id, m); const s = estado(m), c = GR[m.g].liga, ir = (u, k, h) => o.uno ? `<span${k}>${h}</span>` : `<a${k} href="${u}">${h}</a>`, x = (a, b) => s.fin && a < b ? ' class="x"' : '';
    const lado = i => { const p = D ? D.t.findIndex(r => r[0] === i) : -1; return ir(`#equipo/${i}/resultados/${m.g}`, ' class="lado"', `${escudo(i, 78)}<b>${esc(corta1(i))}</b>${p >= 0 ? `<small>${p + 1}.º</small>` : ''}`); };
    const h = `<p class="mig">${ir(`#liga/${c.id}/${m.g}`, '', (o.mio ? ESTR : logo(c.k, 22)) + esc(o.mio ? c.n : titGrupo(m.g)))}<span>${esc(jor(m.j))}</span></p>${lado(m.l)}<div class="mar${s.gl == null ? ' hr' : s.gl > 9 || s.gv > 9 ? ' lg' : ''}"><b>${s.gl != null ? `<i${x(s.gl, s.gv)}>${s.gl}</i><em>-</em><i${x(s.gv, s.gl)}>${s.gv}</i>` : esc(m.h || 'vs')}</b><span${s.juego ? ' class="vv"' : ''}>${s.t || (m.d ? may(fecha(m.d, { weekday: 'short', day: 'numeric', month: 'short' })) : 'Por fijar')}</span></div>${lado(m.v)}`;
    return `<${o.uno ? `a href="#partido/${m.g}/${m.id}"` : 'section'} class="pt1${s.juego ? ' vivo' : ''}" style="--a:${tono(m.l)};--b:${tono(m.v)}" data-id="${m.id}" data-s="${clave(m.id)}"${vivo(m)}>${o.uno ? '' : `<h1 class="oc">${esc(nombre(m.l))} - ${esc(nombre(m.v))}</h1>`}${h}</${o.uno ? 'a' : 'section'}>`;
  }

  // ───────── Marco: navegación, lateral, fuente y pie
  const NAV = [['partidos', 'Partidos', 'partidos'], ['ligas', 'Ligas', 'ligas'], ['favoritos', 'Favoritos', 'estrella']];
  function marco() {
    const v = RUTA[0], act = { liga: 'ligas', equipo: '', partido: '' }[v] ?? v, est = $('#est');
    $('#nav').innerHTML = NAV.map(([k, n, i]) => `<a href="#${k}"${act === k ? ' aria-current="page"' : ''}>${ico(i)}<span>${n}</span></a>`).join('') + `<button type="button" data-a="buscar">${ico('lupa')}<span>Buscar</span></button>`;
    $('.atras').hidden = NAV.some(x => x[0] === v); est.textContent = `Datos de rffm.es · ${cuando()}`; est.className = 'est' + (viejo() ? ' viejo' : ''); est.hidden = false;
    const liga = v === 'liga' ? RUTA[1] : '';
    $('#lado').innerHTML = (P.g.length ? `<h2>Tus ligas</h2><ul class="mias">${P.g.map(g => `<li><a href="#liga/${GR[g].liga.id}/${g}"${RUTA[2] === g ? ' aria-current="page"' : ''}>${logo(GR[g].liga.k, 22)}<span>${esc(titGrupo(g))}</span></a></li>`).join('')}</ul>` : '') + `<h2>Categorías</h2>${arbol(LI[liga]?.k, liga, 24)}`;
  }
  const deCat = k => IX.ligas.filter(c => c.k === k && (!P.modo || c.m === P.modo || (P.modo === 2 && c.m === 4)));
  const arbol = (abierta, liga, t = 32) => IX.categorias.map(([k, n]) => { const l = deCat(k); if (!l.length) return ''; if (LOGO[k] && l.length === 1) return `<a class="cat" href="#liga/${l[0].id}"${l[0].id === liga ? ' aria-current="page"' : ''}>${logo(k, t)}<b>${n}</b></a>`; return `<details class="ct" name="cat"${k === abierta ? ' open' : ''}><summary class="cat">${logo(k, t)}<b>${n}</b><small>${l.length}</small></summary><ul>${l.map(c => `<li><a href="#liga/${c.id}"${c.id === liga ? ' aria-current="page"' : ''}>${logo(c.k, 22)}<span>${esc(c.n)}</span><small>${MODO[c.m].replace('Fútbol ', 'F').replace('Fsala', 'Sala')}</small></a></li>`).join('')}</ul></details>`; }).join('');
  const seg = (a, act, l, t) => `<div class="seg" role="group" aria-label="${t}">${l.map(([k, n]) => `<button type="button" data-a="${a}" data-id="${k}" aria-pressed="${act === k}">${n}</button>`).join('')}</div>`;
  const desp = (a, t, l, v, o = '') => { const s = l.find(x => x[0] === v); return `<label class="ch${v && !o ? ' on' : ''}"><span>${esc(v ? s[1] : t)}</span><select data-a="${a}" aria-label="${t}"${o}>${l.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`; };
  // h contenido, t título, acc botón de la cabecera en el móvil, color del escenario
  let IRA = null, PUESTO = 0, ACTA = {};      // IRA: a qué altura se abre la página. Se coloca al pintarla, sin esperar a lo que se pide a rffm.es
  function pinta(h, t, acc = '', color = '') {
    main.innerHTML = h; $('#acc').innerHTML = acc; const r = document.documentElement, p = $('.pes [aria-current]'), d = $('.dias [aria-current]'); color ? r.style.setProperty('--cab', color) : r.style.removeProperty('--cab');
    $('meta[name=theme-color]').content = matchMedia('(max-width:959px)').matches && color || '#0d1115'; for (const x of [p, d]) if (x) x.parentNode.scrollLeft = x.offsetLeft - x.parentNode.offsetLeft - (x.parentNode.clientWidth - x.offsetWidth) / 2;
    document.title = t ? `${t} · Marcador Madrid` : 'Marcador Madrid'; if (IRA != null) { scrollTo(0, IRA); IRA = null; PUESTO = scrollY; } marcadores();
  }
  const KOLOR = { 'tercera-m': '#17411f', 'tercera-f': '#662508' }, colorLiga = k => KOLOR[k] || '#57151f', titular = (h, p) => `<header class="esc hd"><h1>${h}</h1><p>${p}</p></header>`;
  const fuente = (u, t = 'Comprobar en rffm.es') => `<p class="nota">Fuente: RFFM, ${cuando()}. ${fuera(t, u)}</p>`;
  const pie = () => `<footer><p><b>Marcador Madrid</b> · Temporada ${IX.temporada}</p><p>Resultados, calendarios y clasificaciones de rffm.es, la web de la Real Federación de Fútbol de Madrid. App independiente, no oficial de la RFFM.</p><p><a href="#datos">Sobre los datos y tu privacidad</a></p></footer>`;
  const pestanas = (base, act, l, fin = '') => `<nav class="pes" aria-label="Apartados">${l.map(([k, n]) => `<a href="${base}/${k}${fin}"${k === act ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
  const cifras = (l, ult) => `<dl class="kpi">${l.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join('')}${ult ? `<div class="ra"><dt>Últimos 5</dt><dd class="fo">${ult}</dd></div>` : ''}</dl>`;
  const aviso = (t, p, b = '') => `<section class="aviso caja"><h2>${t}</h2><p>${p}</p>${b ? `<div>${b}</div>` : ''}</section>`, espera = n => `<div id="vivo"><p class="oc" role="status">Leyendo rffm.es…</p><div class="esq" aria-hidden="true">${[...Array(n)].map((_, i) => `<i style="--w:${[46, 62, 38, 54][i % 4]}%"></i>`).join('')}</div></div>`;

  // ───────── Partidos por día
  // Al abrir: hoy si se juega. Si no, la jornada con partidos de verdad más cercana, sin contar los días con cuatro partidos sueltos
  function cerca(h) { const min = Math.max(...Object.values(IX.dias)) * .03, ds = Object.keys(IX.dias).filter(d => IX.dias[d] >= min); return [ds.filter(d => d < h).pop(), ds.find(d => d > h)]; }
  function diaInicial() { const h = ahora().d, [a, s] = cerca(h); return IX.dias[h] ? h : !s ? a || h : !a || f2(s) - f2(h) <= f2(h) - f2(a) ? s : a; }
  // Partido destacado: el de un equipo que sigues o, si no, el de la liga más alta entre los mejor clasificados
  const ligera = c => c.g.length < 5 || cache.has(`c/${c.id}.json`), sitio = (D, i) => { const p = D.t.findIndex(r => r[0] === i); return p < 0 ? 40 : p; };
  async function destaca(mios, l) {
    const a = mios.flatMap(x => x[1]), v = a.find(m => estado(m).juego) || a[0]; if (v) return [v, ligera(GR[v.g].liga) ? await grupo(v.g) : null, 1];
    if (!l) return []; const ps = l[1].flatMap(x => x[1]); if (!ligera(l[0])) return [ps[0]];
    const A = (await pide(`c/${l[0].id}.json`)).g, suma = m => sitio(A[m.g], m.l) + sitio(A[m.g], m.v), m = [...ps].sort((x, y) => suma(x) - suma(y))[0]; return [m, A[m.g]];
  }
  const ABI = new Map();             // Grupos que se han abierto o cerrado a mano
  async function vPartidos(d) {
    const R = RUTA, hoy = ahora().d, auto = !/^\d{6}$/.test(d || ''); if (auto) d = diaInicial();
    const otro = auto && d !== hoy ? cerca(hoy)[d < hoy ? 1 : 0] : '', l = lunes(d), sem = Object.values(IX.dias).length && await pide(`s/${l}.json`).catch(() => ({})), porG = sem[d] || {}, ds = [...Array(49)].map((_, i) => mas(l, i - 21));
    const pasa = m => { const s = estado(m); return P.ver === 'todos' || (P.ver === 'fin' ? s.fin : !s.fin && !s.paso); }; let n = 0; const mios = [], sigo = [];
    const bloques = IX.ligas.map(c => {
      if ((P.cat && c.k !== P.cat) || (P.modo && c.m !== P.modo && !(P.modo === 2 && c.m === 4))) return ''; const gs = [];
      for (const g of c.g) { const ps = (porG[g.id] || []).map(m => deSemana(g.id, d, m)).filter(pasa).sort(orden), e = ps.filter(m => P.e.includes(m.l) || P.e.includes(m.v)); if (!ps.length) continue; n += ps.length; if (e.length) mios.push([g.id, e]); if (P.g.includes(g.id)) sigo.push([c, [[g, ps]], 1]); else gs.push([g, ps]); }
      return gs.length ? [c, gs] : '';
    }).filter(Boolean), [des, D, mio] = await destaca(mios, sigo[0] || bloques[0]).catch(() => []); if (R !== RUTA) return;
    LAZY.clear(); let abiertos = 0; const tabla = (c, g) => c.copa ? '' : `<a class="mas" href="#liga/${c.id}/${g}/clasificacion">Clasificación${ico('der')}</a>`;
    const html = [...sigo, ...bloques].map(([c, gs, mio]) => {
      const u = '#liga/' + c.id, uno = mio || c.g.length === 1, cab = `<section class="bl${mio ? ' sigo' : ''}"><h2><a href="${u}${uno ? '/' + gs[0][0].id : ''}">${logo(c.k, 30)}<span>${esc(c.n)}<small>${[uno && gs[0][0].n !== 'Grupo único' ? esc(gs[0][0].n) : '', MODO[c.m]].filter(Boolean).join(' · ')}</small></span>${mio ? ESTR : ico('der')}</a></h2>`;
      if (uno) { const [g, ps] = gs[0]; return cab + `<div class="ps">${ps.map(m => fila(m)).join('')}</div>${tabla(c, g.id)}</section>`; }
      return cab + gs.map(([g, ps]) => { const ab = ABI.get(g.id) ?? (abiertos < 4 || bloques.length === 1 && gs.length < 4); if (ab) abiertos++; LAZY.set(g.id, () => ps.map(m => fila(m)).join('')); return `<details class="gr" data-g="${g.id}"${ab ? ' open' : ''}><summary><span>${esc(g.n)}</span><small>${pl(ps.length, 'partido', 'partidos')}</small></summary><div class="ps">${ab ? LAZY.get(g.id)() : ''}</div>${tabla(c, g.id)}</details>`; }).join('') + '</section>';
    }).join(''), ir = `<label class="ir">${ico('partidos')}<span>Ir a una fecha</span><input type="date" data-a="fecha" aria-label="Ir a una fecha" value="20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}"></label>`, hero = () => escena(des, D, { uno: 1, mio });
    DEST = () => { $('.port .pt1').outerHTML = hero(); };
    pinta(`<div class="esc port"><nav class="cal" aria-label="Días"><a href="#partidos/${mas(d, -7)}" class="fl" aria-label="Semana anterior">${ico('izq')}</a><div class="dias">${ds.map(x => `<a href="#partidos/${x}"${x === d ? ' aria-current="date"' : ''} class="${x === hoy ? 'hoy' : ''}${IX.dias[x] ? '' : ' no'}" aria-label="${esc(larga(x))}: ${IX.dias[x] ? pl(IX.dias[x], 'partido', 'partidos') : 'sin partidos'}"><span>${x === hoy ? 'hoy' : fecha(x, { weekday: 'short' })}</span><b>${+x.slice(4)}</b></a>`).join('')}</div><a href="#partidos/${mas(d, 7)}" class="fl" aria-label="Semana siguiente">${ico('der')}</a>${ir}</nav>${des ? hero() : ''}</div>
      <div class="filtros">${seg('ver', P.ver, [['todos', 'Todos'], ['fin', 'Jugados'], ['prox', 'Por jugar']], 'Estado')}${desp('cat', 'Categoría', [['', 'Todas las categorías'], ...IX.categorias], P.cat)}${desp('modo', 'Modalidad', [[0, 'Todas las modalidades'], ...MODOS], P.modo)}</div>
      ${otro ? `<a class="hoyno" href="#partidos/${otro}"><span>Hoy no se juega. Estos son los ${d < hoy ? 'últimos' : 'próximos'} partidos.</span><b>${d < hoy ? 'Próxima' : 'Última'}: ${corta(otro)}${ico('der')}</b></a>` : ''}
      <div class="tit"><h1>${larga(d)}</h1><p>${pl(n, 'partido', 'partidos')}<a class="act${viejo() ? ' viejo' : ''}" href="#datos">Actualizado ${cuando()}</a></p></div>
      ${mios.length ? `<section class="bl mio"><h2><span>${ESTR}Tus equipos</span></h2>${mios.map(([g, ps]) => `<a class="sub" href="#liga/${GR[g].liga.id}/${g}">${logo(GR[g].liga.k, 20)}<span>${esc(titGrupo(g))}</span></a><div class="ps">${ps.map(m => fila(m)).join('')}</div>`).join('')}</section>` : ''}
      ${html || (IX.dias[d] ? aviso('Ningún partido con estos filtros', 'Cambia el estado, la categoría o la modalidad para ver el resto de partidos de este día.') : aviso('Sin partidos este día', 'Elige otro día en el calendario de arriba.'))}${pie()}`, '', ir);
  }
  const LAZY = new Map();
  document.addEventListener('toggle', e => { const d = e.target; if (d.matches?.('.gr')) ABI.set(d.dataset.g, d.open); if (d.matches?.('.gr') && d.open) { const c = $('.ps', d); if (!c.innerHTML) { c.innerHTML = LAZY.get(d.dataset.g)?.() || ''; marcadores(); } } }, true);

  // ───────── Ligas
  function vLigas() {
    pinta(titular('Categorías y ligas', `${pl(IX.ligas.length, 'competición', 'competiciones')}, ${pl(IX.ligas.reduce((n, c) => n + c.g.length, 0), 'grupo', 'grupos')} y ${pl(Object.keys(EQ).length, 'equipo', 'equipos')} en la temporada ${IX.temporada}.`) + `<div class="filtros">${seg('modo', P.modo, [[0, 'Todas'], ...MODOS], 'Modalidad')}</div>
      ${matchMedia('(max-width:959px)').matches ? `<div class="bl arb">${arbol()}</div>` : `<div class="cats">${IX.categorias.map(([k, n]) => { const l = deCat(k); return l.length ? `<section class="bl"><h2><span>${logo(k, 40)}<span>${n}</span></span></h2><ul class="ls">${l.map(c => `<li><a href="#liga/${c.id}">${logo(c.k, 24)}<span><b>${esc(c.n)}</b><small>${MODO[c.m]} · ${pl(c.g.length, 'grupo', 'grupos')} · ${pl(c.g.reduce((s, g) => s + g.e, 0), 'equipo', 'equipos')}</small></span>${ico('der')}</a></li>`).join('')}</ul></section>` : ''; }).join('')}</div>`}${pie()}`, 'Ligas');
  }

  // ───────── Clasificación. La total es la de la RFFM; en casa y fuera se calcula con los partidos
  const FORMA = (ps, i) => ps.filter(m => m.gl != null && (m.l === i || m.v === i)).sort(orden).slice(-5).map(m => { const r = signo(m.gl, m.gv, m.l === i); return `<a href="#partido/${m.g}/${m.id}" class="r ${r[0]}" title="${esc(`${r[2]}: ${corta1(m.l)} ${m.gl}-${m.gv} ${corta1(m.v)}`)}">${r[1]}</a>`; }).join('');
  const zona = n => 'z' + (/^playoff/i.test(n) ? 2 : /^(ascenso|$)/i.test(n) ? 1 : /^descenso/i.test(n) ? 4 : 3), dg = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  let LADO = 'total';
  function tabla(D, g, yo) {
    if (!D.t.length) return aviso('Sin clasificación', GR[g].liga.copa ? 'Esta competición se juega por eliminatorias.' : 'La RFFM no publica la clasificación de este grupo.');
    let fs = D.t; if (LADO !== 'total') {
      const c = Object.fromEntries(D.t.map(r => [r[0], [r[0], 0, 0, 0, 0, 0, 0, 0, -1, 0]])), casa = LADO === 'casa';
      for (const m of D.ps) { const r = c[casa ? m.l : m.v]; if (m.gl == null || !r) continue; const a = casa ? m.gl : m.gv, b = casa ? m.gv : m.gl; r[1]++; r[a > b ? 2 : a < b ? 4 : 3]++; r[5] += a; r[6] += b; r[7] += a > b ? 3 : a === b ? 1 : 0; }
      fs = Object.values(c).sort((a, b) => b[7] - a[7] || (b[5] - b[6]) - (a[5] - a[6]) || b[5] - a[5]);
    }
    const z = LADO === 'total' ? D.z : [], us = z.filter((_, i) => fs.some(r => r[8] === i)), s = LADO === 'total' ? fs.filter(r => r[9]) : [];
    return `<div class="filtros">${seg('lado', LADO, [['total', 'Total'], ['casa', 'En casa'], ['fuera', 'Fuera']], 'Partidos que cuentan')}</div>
      <div class="tb"><table><thead><tr><th scope="col"><span class="oc">Puesto</span>#</th><th scope="col" class="iz">Equipo</th>${[['PJ', 'Partidos jugados'], ['G', 'Ganados', 'ge'], ['E', 'Empatados', 'ge'], ['P', 'Perdidos', 'ge'], ['GF', 'Goles a favor', 'an'], ['GC', 'Goles en contra', 'an'], ['DG', 'Diferencia de goles', 'w'], ['Pts', 'Puntos', 'pt']].map(([a, b, c]) => `<th scope="col"${c ? ` class="${c}"` : ''}><abbr title="${b}">${a}</abbr></th>`).join('')}<th scope="col" class="an fo">Últimos 5</th></tr></thead><tbody>${fs.map((r, i) => `<tr${r[0] === yo ? ' class="yo"' : ''}><td class="ps0"><i${z[r[8]] ? ` class="${zona(z[r[8]][0])}" title="${esc(z[r[8]][0] || 'Ascenso')}"` : ''}>${i + 1}</i></td><th scope="row"><a href="#equipo/${r[0]}/resultados/${g}">${escudo(r[0], 24)}${nom(r[0])}</a></th><td>${r[1]}</td>${r.slice(2, 5).map(v => `<td class="ge">${v}</td>`).join('')}<td class="an">${r[5]}</td><td class="an">${r[6]}</td><td>${dg(r[5] - r[6])}</td><td class="pt">${r[7]}</td><td class="an fo">${LADO === 'total' ? FORMA(D.ps, r[0]) : FORMA(D.ps.filter(m => (LADO === 'casa' ? m.l : m.v) === r[0]), r[0])}</td></tr>`).join('')}</tbody></table></div>
      ${us.length ? `<ul class="ley">${us.map(x => `<li><i class="${zona(x[0])}"></i>${esc(x[0] || 'Ascenso')}</li>`).join('')}</ul>` : ''}${s.length ? `<p class="nota">Con sanción de puntos: ${s.map(r => `${esc(corta1(r[0]))} (${r[9] > 0 ? '−' : '+'}${Math.abs(r[9])})`).join(', ')}.</p>` : ''}${LADO === 'total' ? '' : '<p class="nota">Calculada con los resultados de la liga. La clasificación oficial es la total.</p>'}`;
  }
  // Jornadas: jugadas (de la última a la primera) o por jugar (de la primera a la última). Se ordenan por su partido de en medio, así uno aplazado no las descoloca
  const TOPE = { n: 0 }, vacio = fin => fin ? aviso('Todavía no hay resultados', 'Aparecerán aquí cuando la RFFM los publique.') : aviso('No quedan partidos por jugar', 'Los resultados están en el apartado anterior.');
  function jornadas(ps, fin) {
    const js = new Map(); ps.filter(m => !!estado(m).fin === fin).forEach(m => js.has(m.j) ? js.get(m.j).push(m) : js.set(m.j, [m])); let l = [...js].map(([j, a]) => [j, a.sort(orden)]);
    const medio = a => a[a.length >> 1]; l.sort((a, b) => fin ? orden(medio(b[1]), medio(a[1])) : orden(medio(a[1]), medio(b[1]))); const tot = l.length, k = TOPE.n || 4; if (!tot) return vacio(fin);
    return l.slice(0, k).map(([j, a]) => `<section class="bl"><h3>${esc(jor(j))}<small>${tramo(a)}</small></h3><div class="ps">${a.map(m => fila(m, { fecha: 1 })).join('')}</div></section>`).join('') + (tot > k ? `<button type="button" class="btn an1" data-a="mas">Ver más jornadas (${tot - k})</button>` : '');
  }
  const error = (e, u, [que, donde, abrir]) => {
    if (e instanceof SinServidor) return aviso(`${que} en la web de la RFFM`, `Los nombres de los jugadores no se guardan en esta app. Los tienes todos en ${donde}.`, fuera(abrir, u, 'btn p'));
    const red = e.message === 'No hay conexión', otra = '<button type="button" class="btn p" data-a="otra">Reintentar</button>'; return aviso(red ? e.message : 'La RFFM no responde ahora mismo', red ? 'Comprueba tu conexión a internet y vuelve a intentarlo.' : 'Los nombres se leen de su web en el momento y esta vez no ha contestado. Prueba otra vez en un minuto.', red ? otra : otra + fuera(abrir, u, 'btn'));
  };

  async function vLiga(id, g, tab = 'resultados') {
    const c = LI[id]; if (!c) return nada(); g = c.g.some(x => x.id === g) ? g : c.g.find(x => P.g.includes(x.id))?.id || c.g[0].id; const R = RUTA, D = await grupo(g), G = GR[g]; let h = ''; if (R !== RUTA) return;
    const l = [['resultados', 'Resultados'], ['calendario', 'Calendario'], ...(c.copa && !D.t.length ? [] : [['clasificacion', 'Clasificación']]), ['goleadores', 'Goleadores'], ['equipos', 'Equipos']]; if (!l.some(x => x[0] === tab)) tab = 'resultados';
    if (tab === 'resultados') h = jornadas(D.ps, true); else if (tab === 'calendario') h = jornadas(D.ps, false); else if (tab === 'clasificacion') h = tabla(D, g);
    else if (tab === 'equipos') { const es = [...new Set([...D.t.map(r => r[0]), ...D.ps.flatMap(m => [m.l, m.v]), ...(D.e || [])])].sort((a, b) => corta1(a).localeCompare(corta1(b), 'es')); h = `<ul class="eqs">${es.map(i => `<li><a href="#equipo/${i}/plantilla/${g}">${escudo(i, 36)}<span>${esc(corta1(i))}</span>${ico('der')}</a></li>`).join('')}</ul>`; }
    else h = espera(8);
    const fav = estrella('g', g, titGrupo(g));
    pinta(`<header class="esc cab k-${LOGO[c.k] || 'rffm'}"><div class="id">${logo(c.k, 62)}<div><h1>${esc(c.n)}</h1><p>${[LOGO[c.k] ? G.n : IX.categorias.find(x => x[0] === c.k)[1], MODO[c.m], IX.temporada].map(x => `<span class="nb">${esc(x)}</span>`).join(' · ')}</p></div>${fav}</div><div class="bar">${c.g.length > 1 ? desp('grupo', 'Grupo', c.g.map(x => [x.id, x.n]), g, ` data-l="${id}" data-tab="${tab}"`) : ''}${pestanas(`#liga/${id}/${g}`, tab, l)}</div></header>${h}${tab === 'goleadores' ? '' : fuente(oficial({ resultados: 'resultados-y-jornadas', clasificacion: 'clasificaciones' }[tab] || 'calendario', c, g))}${pie()}`, titGrupo(g), fav, colorLiga(c.k));
    if (tab === 'goleadores') {
      const v = $('#vivo'), u = oficial('goleadores', c, g); let r; try { const { goles } = await rffm({ ver: 'goleadores', grupo: g, liga: id }); r = goles.length ? `<div class="tb"><table class="gol"><thead><tr><th scope="col">#</th><th scope="col" class="iz">Jugador</th><th scope="col" class="w"><abbr title="Partidos jugados">PJ</abbr></th><th scope="col" class="w ge"><abbr title="De penalti">Pen</abbr></th><th scope="col" class="pt">Goles</th></tr></thead><tbody>${goles.slice(0, 50).map((x, i) => `<tr><td class="ps0"><i>${i + 1}</i></td><th scope="row"><a href="#equipo/${x.e}/plantilla/${g}">${escudo(x.e, 24)}<span>${esc(x.n)}<small>${esc(corta1(x.e))}</small></span></a></th><td>${x.pj}</td><td class="ge">${x.p}</td><td class="pt">${x.g}</td></tr>`).join('')}</tbody></table></div><p class="nota">Leído ahora de la RFFM. ${fuera('Comprobar en rffm.es', u)}</p>` : aviso('Sin goleadores', 'La RFFM no publica los goleadores de este grupo.'); } catch (e) { r = error(e, u, ['Goleadores', 'la página oficial de goleadores', 'Ver los goleadores']); }
      if (v.isConnected) v.innerHTML = r;
    }
  }

  // ───────── Equipo
  async function vEquipo(i, tab = 'resultados', g) {
    const e = EQ[i]; if (!e) return nada(); g = e[2].includes(g) ? g : principal(i); const R = RUTA, D = await grupo(g); if (R !== RUTA) return; const c = GR[g].liga, ps = D.ps.filter(m => m.l === i || m.v === i), pos = D.t.findIndex(r => r[0] === i), t = D.t[pos]; let h = '';
    const l = [['resultados', 'Resultados'], ['calendario', 'Calendario'], ['clasificacion', 'Clasificación'], ['plantilla', 'Plantilla']]; if (!l.some(x => x[0] === tab)) tab = 'resultados';
    if (tab === 'clasificacion') h = tabla(D, g, i); else if (tab === 'plantilla') h = espera(10);
    else { const fin = tab === 'resultados', a = ps.filter(m => !!estado(m).fin === fin).sort((x, y) => fin ? orden(y, x) : orden(x, y)); h = a.length ? `<section class="bl"><div class="ps">${a.map(m => fila(m, { fecha: 1, yo: i })).join('')}</div></section>` : vacio(fin); }
    const fav = estrella('e', i, e[0]);
    pinta(`<header class="esc cab eqc" style="--a:${tono(i)}"><div class="id">${escudo(i, 80)}<div><h1>${esc(e[0])}</h1><p><a href="#liga/${c.id}/${g}/clasificacion">${esc(titGrupo(g))}</a></p></div>${fav}</div>${t ? cifras([['Puesto', `${pos + 1}.º`], ['Puntos', t[7]], ['Partidos', t[1]], ['Dif. goles', dg(t[5] - t[6])]], FORMA(D.ps, i)) : ''}<div class="bar">${e[2].length > 1 ? desp('comp', 'Competición', e[2].map(x => [x, titGrupo(x)]), g, ` data-e="${i}" data-tab="${tab}"`) : ''}${pestanas(`#equipo/${i}`, tab, l, '/' + g)}</div></header>${h}${tab === 'plantilla' ? '' : fuente(ficha(i))}${pie()}`, e[0], fav, tono(i));
    if (tab === 'plantilla') {
      const v = $('#vivo'), u = ficha(i); let r;
      try {
        const [p, s] = await Promise.all([rffm({ ver: 'plantilla', equipo: i }), rffm({ ver: 'goleadores', grupo: g, liga: c.id }).catch(() => ({ goles: [] }))]), G = new Map(s.goles.filter(x => x.e === i).map(x => [x.id, x])), hay = G.size > 0;
        const lista = (t, a, f = x => esc(x.n)) => a.length ? `<section class="bl"><h3>${t}<small>${a.length}</small></h3><ul class="pls">${a.map(x => `<li>${f(x)}</li>`).join('')}</ul></section>` : '';
        r = (lista('Jugadores', p.jugadores, x => { const y = G.get(x.id); return `<span>${esc(x.n)}</span>${y ? `<b>${pl(y.g, 'gol', 'goles')}</b>` : ''}`; }) || aviso('Plantilla sin publicar', 'La RFFM todavía no publica los jugadores de este equipo.')) + lista('Cuerpo técnico', p.tecnicos) + lista('Auxiliares', p.auxiliares) + lista('Delegados', p.delegados) + `<p class="nota">Leído ahora de la ficha oficial${hay ? `. Los goles son los de ${esc(titGrupo(g))}` : ''}. ${fuera('Comprobar en rffm.es', u)}</p>`;
      } catch (x) { r = error(x, u, ['Plantilla', 'la ficha oficial del equipo', 'Ver la ficha oficial']); }
      if (v.isConnected) v.innerHTML = r;
    }
  }

  // ───────── Partido
  async function vPartido(g, id) {
    if (!GR[g]) return nada(); const R = RUTA, D = await grupo(g), m = D.ps.find(x => x.id === id); if (R !== RUTA) return; if (!m) return nada(); const s = estado(m), c = GR[g].liga;
    const ult = i => { const a = D.ps.filter(x => x.id !== id && x.gl != null && (x.l === i || x.v === i) && x.d <= m.d).sort(orden).slice(-5).reverse(); return a.length ? `<section class="bl"><h3>Últimos de ${esc(corta1(i))}</h3><div class="ps">${a.map(x => fila(x, { fecha: 1, yo: i })).join('')}</div></section>` : ''; }, entre = D.ps.filter(x => x.id !== id && [x.l, x.v].includes(m.l) && [x.l, x.v].includes(m.v));
    const fa = [m.l, m.v].map(i => D.t.find(r => r[0] === i)), cmp = fa[0]?.[1] && fa[1]?.[1] ? [['Puntos', 7], ['Ganados', 2], ['Goles a favor', 5], ['Goles en contra', 6]] : [], conCampo = m.w && !m.w.includes('Campo por confirmar');
    const acta = s.fin || s.juego || s.paso;
    pinta(`${escena(m, D)}
      <section class="bl"><dl class="dat"><div><dt>Fecha</dt><dd>${m.d ? larga(m.d) : 'Por fijar'}${m.h ? `, ${m.h}` : ''}</dd></div>${m.w ? `<div><dt>Campo</dt><dd>${esc(m.w)}${conCampo ? fuera('Cómo llegar', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.w.replace(/ \d.*$| F7$/, '') + ', Madrid')}`, 'ap') : ''}</dd></div>` : ''}</dl></section>
      ${!acta ? '' : ACTA.id === id ? `<div id="vivo">${ACTA.h}</div>` : espera(8)}
      ${cmp.length ? `<section class="bl"><h3>Comparativa en la liga</h3><div class="cmp"><p><span>${esc(corta1(m.l))}</span><span>${esc(corta1(m.v))}</span></p>${cmp.map(([n, k]) => { const [a, b] = [fa[0][k], fa[1][k]], x = Math.max(a, b) || 1; return `<div><b>${a}</b><i style="--p:${a / x * 100}%"></i><span>${n}</span><i style="--p:${b / x * 100}%"></i><b>${b}</b></div>`; }).join('')}</div></section>` : ''}
      ${entre.length ? `<section class="bl"><h3>El otro partido entre los dos</h3><div class="ps">${entre.map(x => fila(x, { fecha: 1 })).join('')}</div></section>` : ''}<div class="dos">${ult(m.l)}${ult(m.v)}</div>${fuente(oficial('resultados-y-jornadas', c, g))}${pie()}`, `${corta1(m.l)} - ${corta1(m.v)}`);
    if (acta) {
      const v = $('#vivo'), u = 'https://www.rffm.es/acta-partido/' + id; let r; try { r = verActa(await rffm({ ver: 'acta', acta: id }, s.fin ? 240 : 60), m, u); ACTA = { id, h: r }; } catch (x) { r = error(x, u, ['Acta', 'el acta oficial del partido', 'Ver el acta oficial']); }
      if (v.isConnected && v.innerHTML !== r) v.innerHTML = r;
    }
  }
  // El acta: qué pasó y en qué minuto, alineaciones, tanda de penaltis y árbitros. El equipo de casa, a la izquierda; el de fuera, a la derecha
  const HECHO = { g: ['Gol', ''], p: ['Gol', 'De penalti'], pp: ['Gol', 'En propia puerta'], a: ['Tarjeta amarilla', ''], aa: ['Tarjeta roja', 'Segunda amarilla'], r: ['Tarjeta roja', 'Roja directa'], c: ['Cambio', ''] }, esGol = h => h.t === 'g' || h.t === 'p' || h.t === 'pp', lados = f => `<div class="ali">${[0, 1].map(l => `<ul${l ? ' class="v"' : ''}>${f(l)}</ul>`).join('')}</div>`;
  const signoDe = (t, c = '') => `${t === 'a' || t === 'r' || t === 'aa' ? `<i class="tj ${t}"></i>` : ico(t === 'c' ? 'cambio' : 'gol').replace('"i"', `"i${t === 'pp' ? ' pp' : ''}${c}"`)}<span class="oc">${HECHO[t][0]}</span>`, min = h => h.m == null ? '' : `${h.m}’`;
  function verActa(A, m, u) {
    const [L, V] = A.equipos, comprobar = `<p class="nota">Leído ahora del acta oficial${A.cerrada ? '' : ', que el árbitro todavía no ha cerrado'}. ${fuera('Comprobar en rffm.es', u)}</p>`;
    if (!A.hechos.length && !L.jugadores.length && !V.jugadores.length) return aviso('Acta sin publicar', 'La RFFM todavía no ha publicado el acta de este partido.', fuera('Comprobar en rffm.es', u, 'btn'));
    const van = [0, 0], goles = A.hechos.filter(esGol), cuadra = A.gl == null || [0, 1].every(l => goles.filter(h => h.l === l).length === [A.gl, A.gv][l]), DE_ = new Map(); A.hechos.forEach(h => { for (const [id, x] of [[h.id, h], ...(h.s ? [[h.s.id, { ...h, t: 'sale' }]] : [])]) DE_.set(id, [...(DE_.get(id) || []), x]); });
    const cro = A.hechos.map(h => { if (esGol(h)) van[h.l]++; const d = h.s ? `Sale ${h.s.n}` : [HECHO[h.t][1], h.c].filter(Boolean).join(' · '); return `<li${h.l ? ' class="v"' : ''}><b>${min(h)}</b>${signoDe(h.t)}${esGol(h) && cuadra ? `<i class="ml">${van.join(' - ')}</i>` : ''}<span>${esc(h.n)}${d ? `<small>${esc(d)}</small>` : ''}</span></li>`; }).join('');
    const marca = h => h.t === 'c' || h.t === 'sale' ? `<em class="${h.t === 'c' ? 'en' : 'sa'}">${ico(h.t === 'c' ? 'entra' : 'sale')}<span class="oc">${h.t === 'c' ? 'Entra' : 'Sale'} en el </span>${min(h)}</em>` : `<em>${signoDe(h.t)}</em>`;
    const jug = x => `<li><b>${x.d ?? ''}</b><span>${esc(x.n)}${x.p ? ' <abbr title="Portero/a">(P)</abbr>' : ''}${x.c ? ' <abbr title="Capitán/a">(C)</abbr>' : ''}${(DE_.get(x.id) || []).map(marca).join('')}</span></li>`, hay = f => [L, V].some(e => f(e).length), grupo_ = (t, f, g) => hay(f) ? `<h4 class="sub">${t}</h4>${lados(l => f(A.equipos[l]).map(g).join(''))}` : '';
    const arb = Object.entries(A.arbitros.reduce((o, x) => ((o[x.c] ||= []).push(x), o), {}));
    return `${cro ? `<section class="bl"><h3>Acta del partido</h3><ol class="cro">${cro}</ol></section>` : ''}
      ${A.penaltis ? `<section class="bl"><h3>Tanda de penaltis<small>${A.penaltis.r.join(' - ')}</small></h3>${lados(l => A.penaltis.t.filter(x => x.l === l).map(x => `<li><b class="${x.ok ? 'en' : 'sa'}">${ico(x.ok ? 'si' : 'no')}<span class="oc">${x.ok ? 'Marcado' : 'Fallado'}</span></b><span>${esc(x.n)}</span></li>`).join(''))}</section>` : ''}
      ${hay(e => e.jugadores) ? `<section class="bl"><h3>Alineaciones</h3><div class="ali eqa">${[[m.l, L], [m.v, V]].map(([i, e], l) => `<p${l ? ' class="v"' : ''}>${escudo(i, 30)}<span>${esc(corta1(i))}${e.sistema ? `<small>${esc(e.sistema)}</small>` : ''}</span></p>`).join('')}</div>${grupo_('Titulares', e => e.jugadores.filter(x => x.t), jug)}${grupo_('Suplentes', e => e.jugadores.filter(x => !x.t), jug)}${grupo_('Cuerpo técnico', e => e.tecnicos, x => `<li><span>${esc(x.n)}<small>${esc(x.c)}</small></span></li>`)}</section>` : ''}
      ${arb.length ? `<section class="bl"><h3>Árbitros</h3><dl class="dat arb">${arb.map(([c, a]) => `<div><dt>${esc(c === 'Árbitro asistente' ? a.length > 1 ? 'Asistentes' : 'Asistente' : c)}</dt><dd>${a.map(x => esc(x.n)).join('<br>')}</dd></div>`).join('')}</dl></section>` : ''}
      ${goles.length && !cuadra || !goles.length && A.gl + A.gv > 0 ? '<p class="nota">El acta no dice quién marcó todos los goles.</p>' : ''}${comprobar}`;
  }

  // ───────── Favoritos
  async function vFavoritos() {
    const R = RUTA, es = await Promise.all(P.e.map(async i => { const g = principal(i), ps = (await grupo(g)).ps.filter(m => m.l === i || m.v === i).sort(orden); return `<section class="bl"><h2><a href="#equipo/${i}/resultados/${g}">${escudo(i, 36)}<span>${esc(corta1(i))}<small>${esc(titGrupo(g))}</small></span></a>${estrella('e', i, nombre(i))}</h2><div class="ps">${[ps.filter(m => m.gl != null).pop(), ps.find(m => m.gl == null && m.d >= ahora().d)].filter(Boolean).map(m => fila(m, { fecha: 1, yo: i })).join('') || '<p class="aviso">Sin partidos.</p>'}</div></section>`; }));
    const gs = await Promise.all(P.g.map(async g => { const D = await grupo(g), c = GR[g].liga; return `<section class="bl"><h2><a href="#liga/${c.id}/${g}/clasificacion">${logo(c.k, 36)}<span>${esc(c.n)}<small>${[varios(g) ? GR[g].n : '', MODO[c.m]].filter(Boolean).map(esc).join(' · ')}</small></span></a>${estrella('g', g, titGrupo(g))}</h2>${D.t.length ? `<ol class="top5">${D.t.slice(0, 5).map((r, n) => `<li><a href="#equipo/${r[0]}/resultados/${g}"><span>${n + 1}</span>${escudo(r[0], 24)}${nom(r[0])}<b>${r[7]}</b></a></li>`).join('')}</ol>` : ''}<a class="mas" href="#liga/${c.id}/${g}">Resultados${ico('der')}</a></section>`; }));
    if (R !== RUTA) return; pinta(`${titular('Favoritos', 'Los equipos y las ligas que sigues. Se guardan solo en este dispositivo.')}${es.length || gs.length ? `<div class="${es.length && gs.length ? 'dos' : 'una'}">${[['Equipos', es], ['Ligas', gs]].map(([t, a]) => a.length ? `<section class="col"><h2 class="sep">${t}</h2>${a.join('')}</section>` : '').join('')}</div>` : aviso('Aún no sigues nada', 'Toca la estrella de un equipo o de una liga. Lo tendrás aquí, y sus partidos saldrán los primeros cada día.', '<button type="button" class="btn p" data-a="buscar">Buscar tu equipo</button><a class="btn" href="#ligas">Ver las ligas</a>')}${pie()}`, 'Favoritos');
  }

  // ───────── De dónde salen los datos
  function vDatos() {
    const tot = Object.values(IX.dias).reduce((a, b) => a + b, 0);
    pinta(`<header class="esc cab"><div class="id"><div><h1>Sobre los datos y tu privacidad</h1></div></div>${cifras([['Ligas', nf.format(IX.ligas.length)], ['Grupos', nf.format(IX.ligas.reduce((n, c) => n + c.g.length, 0))], ['Equipos', nf.format(Object.keys(EQ).length)], ['Partidos', nf.format(tot)]])}</header>
      <section class="bl txt"><h2>De dónde salen</h2><p>Las categorías, las ligas, los equipos, los calendarios, los resultados y las clasificaciones se leen de ${fuera('rffm.es', 'https://www.rffm.es')}, la web de la Real Federación de Fútbol de Madrid. Si algo no coincide, vale lo que diga la RFFM: en cada liga, equipo y partido hay un enlace para comprobarlo.</p></section>
      <section class="bl txt"><h2>Cuándo se actualizan</h2><p>La última lectura es de ${cuando().replace(', ', ' a las ')}. Todo se revisa cada madrugada. Los fines de semana se buscan resultados nuevos durante todo el día y, entre semana, por la tarde y la noche.</p></section>
      <section class="bl txt"><h2>Nombres de jugadores</h2><p>Las plantillas, las actas y los goleadores no se guardan en la app. Se leen de rffm.es en el momento en que los abres, y solo se enseña lo que publica la RFFM sobre el partido: nombre, dorsal, goles, tarjetas y cambios. Sin fotos, teléfonos ni direcciones. Cuando esa conexión no está disponible, tienes el enlace a la página oficial.</p></section>
      <section class="bl txt"><h2>Tu privacidad</h2><p>No hay que registrarse, no hay publicidad y la app no usa cookies. Los equipos y las ligas que sigues se guardan solo en este dispositivo.</p></section>
      <section class="bl txt"><h2>App independiente</h2><p>Marcador Madrid no es una app oficial ni tiene relación con la RFFM o la RFEF. Los escudos son de sus clubes y federaciones, y aquí solo sirven para identificarlos.</p></section>${pie()}`, 'Sobre los datos');
  }
  const nada = () => pinta(aviso('Esta página ya no existe', 'Puede que la RFFM haya cambiado o retirado esta competición.', '<a class="btn p" href="#partidos">Ver los partidos</a><a class="btn" href="#ligas">Ver las ligas</a>') + pie());

  // ───────── Buscador
  let BUS; function buscar() {
    BUS ||= [...IX.ligas.map(c => ({ t: llano(`${c.n} ${MODO[c.m]} ${IX.categorias.find(k => k[0] === c.k)[1]}`), n: c.n, s: `${MODO[c.m]} · ${pl(c.g.length, 'grupo', 'grupos')}`, u: `#liga/${c.id}`, i: () => logo(c.k, 32), o: 0 })), ...Object.entries(EQ).map(([i, e]) => { const g = principal(i); return { t: llano(`${e[0]} ${titGrupo(g)}${e[0].startsWith('Gredos') ? ' gsd' : ''}`).replace(/\./g, ''), n: e[0], s: titGrupo(g), u: `#equipo/${i}/resultados/${g}`, i: () => escudo(i, 32), o: GR[g].i }; })];
    dlg.innerHTML = `<form method="dialog"><label>${ico('lupa')}<input type="search" id="q" placeholder="Equipo, club o liga" autocomplete="off" aria-label="Buscar equipo, club o liga"></label><button class="btn">Cerrar</button></form><div id="res" aria-live="polite"><p class="aviso">Escribe parte del nombre. Puedes añadir la categoría: «moscardó juvenil».</p></div>`; dlg.showModal(); $('#q').focus();
  }
  dlg.addEventListener('input', e => {
    const ws = llano(e.target.value).replace(/\./g, '').split(/\s+/).filter(Boolean), r = ws.length && ws.join('').length > 1 ? BUS.filter(x => ws.every(w => x.t.includes(w))).sort((a, b) => a.o - b.o) : [];
    $('#res').innerHTML = r.length ? `<ul class="ls">${r.slice(0, 40).map(x => `<li><a href="${x.u}">${x.i()}<span><b>${esc(x.n)}</b><small>${esc(x.s)}</small></span></a></li>`).join('')}</ul>${r.length > 40 ? `<p class="nota">Hay ${nf.format(r.length - 40)} más. Escribe algo más para afinar.</p>` : ''}` : ws.join('').length > 1 ? '<p class="aviso">Nada con ese nombre. Prueba con una sola palabra.</p>' : '';
  });
  dlg.addEventListener('submit', e => { if (e.submitter && !e.submitter.matches(':focus')) { e.preventDefault(); const a = $('#res a'); if (a) { location.hash = a.hash; dlg.close(); } } });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('a')) dlg.close(); });

  // ───────── Acciones y rutas
  document.addEventListener('click', e => {
    if (e.target.matches('.salta')) { e.preventDefault(); return main.focus(); }
    if (e.target.matches('.ir input')) try { e.target.showPicker(); } catch { } const b = e.target.closest('button[data-a]'); if (!b) return; const { a, id, t } = b.dataset;
    if (a === 'buscar') return buscar();
    if (a === 'atras') return paso > 0 ? history.back() : void (location.hash = { liga: '#ligas', equipo: `#liga/${GR[RUTA[3]]?.liga.id || GR[EQ[RUTA[1]]?.[2][0]]?.liga.id}`, partido: `#liga/${GR[RUTA[1]]?.liga.id}/${RUTA[1]}` }[RUTA[0]] || '#partidos');
    if (a === 'fav') { const l = P[t], k = l.indexOf(id), s = k < 0; s ? l.push(id) : l.splice(k, 1); guarda(); $$(`.fav[data-id="${id}"]`).forEach(x => { x.setAttribute('aria-pressed', s); x.setAttribute('aria-label', x.getAttribute('aria-label').replace(/^\S+/, sigue(s))); }); marco(); return RUTA[0] === 'favoritos' && ruta(0); }
    if (a === 'modo') { P.modo = +id; guarda(); } else if (a === 'ver') { P.ver = id; guarda(); } else if (a === 'lado') LADO = id; else if (a === 'mas') TOPE.n = 99;
    const foco = `button[data-a="${a}"]${id ? `[data-id="${id}"]` : ''}`; ruta(0).then(() => $(foco)?.focus({ preventScroll: true }));
  });
  document.addEventListener('change', e => {
    const s = e.target, { a } = s.dataset; if (!a) return;
    if (a === 'cat') P.cat = s.value; if (a === 'modo') P.modo = +s.value; if (a === 'cat' || a === 'modo') { guarda(); ruta(0).then(() => $(`select[data-a=${a}]`)?.focus({ preventScroll: true })); }
    if (a === 'fecha' && s.value) location.hash = '#partidos/' + s.value.slice(2).replace(/-/g, ''); if (a === 'grupo') cambia(`#liga/${s.dataset.l}/${s.value}/${s.dataset.tab}`); if (a === 'comp') cambia(`#equipo/${s.dataset.e}/${s.dataset.tab}/${s.value}`);
  });
  // Volver atrás sale de la liga o del equipo de una vez: cambiar de apartado o de grupo no cuenta como paso. Al volver se recupera la altura de la lista
  let turno = 0, paso = history.state?.n || 0, mismo = false; const ALTO = {}, cambia = u => { mismo = location.hash !== u; location.replace(u); }; history.scrollRestoration = 'manual';
  document.addEventListener('click', e => { const a = e.target.closest('.pes a'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); cambia(a.hash); } });
  function anda() {
    const n = history.state?.n, vuelve = n != null && n < paso; ALTO[paso] = visual; if (n == null) history.replaceState({ n: mismo ? paso : ++paso }, ''); else paso = n; mismo = false; ruta(1, vuelve ? ALTO[paso] : 0);
  }
  let visual = 0; addEventListener('scroll', () => { visual = scrollY; }, { passive: true });
  async function ruta(nueva = 1, alto = 0) {
    const antes = RUTA.slice(0, 2).join(), n = ++turno; RUTA = (location.hash.slice(1) || 'partidos').split('/'); const [v, a, b, c] = RUTA, F = { partidos: vPartidos, ligas: vLigas, liga: vLiga, equipo: vEquipo, partido: vPartido, favoritos: vFavoritos, datos: vDatos }[v], otra = nueva && RUTA.slice(0, 2).join() !== antes;
    IRA = otra ? alto : null; if (nueva) TOPE.n = 0; marco(); main.classList.toggle('nv', !!otra);
    try { await (F ? F(a, b, c) : nada()); } catch (e) { console.error(e); if (n === turno) pinta(aviso('No se han podido cargar los datos', 'Comprueba la conexión y vuelve a intentarlo.', '<button type="button" class="btn p" data-a="otra">Reintentar</button>')); }
    if (otra && n === turno && alto && Math.abs(scrollY - PUESTO) < 2) scrollTo(0, alto);      // Al volver, otra vez con la página completa, si no se ha movido ya
  }
  (async () => {
    try { [IX, EQ] = await Promise.all([pide('indice.json'), pide('equipos.json')]); } catch { main.innerHTML = aviso('No se han podido cargar los datos', 'Comprueba la conexión y vuelve a abrir la app.'); return; }
    let i = 0; for (const c of IX.ligas) { LI[c.id] = c; for (const g of c.g) GR[g.id] = { ...g, liga: c, i: ++i }; } for (const e in EQ) for (const g of EQ[e][2]) (DE[g] ||= []).push(e);
    P.g = P.g.filter(g => GR[g]); P.e = P.e.filter(e => EQ[e]); if (history.state?.n == null) history.replaceState({ n: 0 }, ''); addEventListener('hashchange', anda); ruta();
  })();
})();
