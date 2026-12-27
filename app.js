// Marcador Madrid: partidos, ligas, clasificaciones y equipos de la RFFM.
// Los datos salen de datos/ (los escribe sync.py). Plantillas, goleadores y marcadores en juego se piden en directo a servidor.mjs.
(() => {
  'use strict';
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], main = $('#main'), dlg = $('#dlg');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const nf = new Intl.NumberFormat('es-ES', { useGrouping: 'always' }), pl = (n, a, b) => `${nf.format(n)} ${n === 1 ? a : b}`;
  let IX, EQ, GR = {}, LI = {}, RUTA = [];
  const MODO = { 1: 'Fútbol 11', 2: 'Fútbol 7', 3: 'Fútbol sala', 4: 'Fútbol 5' };

  // ───────── Preferencias (solo en este navegador)
  const leePref = () => { try { return JSON.parse(localStorage.getItem('marcador-madrid')) || {}; } catch { return {}; } };
  const P = { g: [], e: [], modo: 0, cat: '', ver: 'todos', ...leePref() }, guarda = () => { try { localStorage.setItem('marcador-madrid', JSON.stringify(P)); } catch { } };

  // ───────── Fechas: AAMMDD
  const f2 = d => new Date(2000 + +d.slice(0, 2), d.slice(2, 4) - 1, +d.slice(4), 12), ymd = d => `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const mas = (d, n) => { const x = f2(d); x.setDate(x.getDate() + n); return ymd(x); }, lunes = d => mas(d, -((f2(d).getDay() + 6) % 7)), fecha = (d, o) => f2(d).toLocaleDateString('es-ES', o).replace(/\./g, '');
  const ahora = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts().map(x => [x.type, x.value])); return { d: p.year + p.month + p.day, m: p.hour * 60 + +p.minute }; };
  const corta = d => fecha(d, { day: 'numeric', month: 'short' }), larga = d => { const s = fecha(d, { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };

  // ───────── Datos
  const cache = new Map(), pide = f => { if (!cache.has(f)) { const p = fetch(`datos/${f}?v=${encodeURIComponent(IX?.actualizado || Date.now())}`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }); p.catch(() => cache.delete(f)); cache.set(f, p); } return cache.get(f); };
  // Partido, venga de donde venga: { g grupo, l, v, gl, gv, d, h, w campo, id acta, j jornada, nj número de jornada }
  const deJornada = (g, r, m, campos) => ({ g, l: m[0], v: m[1], gl: m[2], gv: m[3], d: m[4], h: m[5], w: m[6] >= 0 ? campos[m[6]] : '', id: m[7], j: r[0], nj: r[4] });
  const deSemana = (g, d, m) => ({ g, l: m[0], v: m[1], gl: m[2], gv: m[3], d, h: m[4], id: m[5], j: m[6], nj: m[7] ?? m[6] });
  async function grupo(g) { const a = await pide(`c/${GR[g].liga.id}.json`), d = a.g[g]; return { ...d, ps: d.r.flatMap(r => r[2].map(m => deJornada(g, r, m, a.f))) }; }
  const jor = j => /^\d+$/.test(j) ? 'Jornada ' + j : j[0].toUpperCase() + j.slice(1).toLowerCase(), nombre = i => EQ[i]?.[0] || 'Equipo', orden = (a, b) => a.d.localeCompare(b.d) || (a.h || '99').localeCompare(b.h || '99');
  const varios = g => GR[g].liga.g.length > 1, titGrupo = g => GR[g].liga.n + (varios(g) ? ' · ' + GR[g].n : '');

  // ───────── Conexión directa con la RFFM
  const SRV = $('meta[name=servidor]').content || (location.hostname.endsWith('.github.io') ? '' : '/api/rffm'), VIVO = new Map(), directo = new Map();
  class SinServidor extends Error { }
  function rffm(q, seg = 3600) {
    if (!SRV) return Promise.reject(new SinServidor()); const u = `${SRV}?${new URLSearchParams(q)}`, e = directo.get(u); if (e && e.fin > Date.now()) return e.p;
    const p = fetch(u).then(async r => { let j; try { j = await r.json(); } catch { throw new SinServidor(); } if (!r.ok) throw Error(j.error || 'La RFFM no responde'); return j; }, () => { throw Error('No hay conexión'); });
    directo.set(u, { p, fin: Date.now() + seg * 1000 }); p.catch(() => directo.delete(u)); return p;
  }
  const oficial = (s, c, g) => `https://www.rffm.es/competicion/${s}?temporada=${IX.sid}&tipojuego=${c.m}&competicion=${c.id}&grupo=${g}`;
  const minutos = h => +h.slice(0, 2) * 60 + +h.slice(3), posible = m => { const a = ahora(), t = m.h ? a.m - minutos(m.h) : -1; return m.gl == null && m.d === a.d && t >= 0 && t < 150; };
  async function marcadores() {      // Pide solo las jornadas que se están viendo y tienen algún partido a esta hora
    if (!SRV || document.hidden) return; const js = new Map(); $$('.m[data-vivo]').forEach(e => { if (e.offsetParent) js.set(e.dataset.vivo, 1); });
    await Promise.all([...js.keys()].slice(0, 12).map(async k => { const [g, j] = k.split('|'); try { (await rffm({ ver: 'jornada', grupo: g, jornada: j }, 45)).partidos.forEach(p => VIVO.set(p.id, p)); } catch { } }));
    $$('.m[data-vivo]').forEach(e => { const p = VIVO.get(e.dataset.id), M = VISTOS.get(e.dataset.id); if (p && M && (p.gl != null || p.juego)) { const t = document.createElement('template'); t.innerHTML = fila(M, { fecha: e.dataset.f }); e.replaceWith(t.content); } });
  }
  setInterval(marcadores, 60000); document.addEventListener('visibilitychange', marcadores);

  // ───────── Escudos
  const ICO = { estrella: '<path d="M12 3l2.700 5.900 6.400.700-4.800 4.300 1.400 6.300L12 17l-5.700 3.200 1.400-6.300L2.900 9.600l6.400-.700z"/>', partidos: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2.500V7M16 2.500V7"/>', ligas: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500C3.500 9 5 10.500 7.300 10.800M17 5.500h3.500c0 3.500-1.500 5-3.800 5.300M12 14v4M8 20.500h8"/>', izq: '<path d="M15 5l-7 7 7 7"/>', der: '<path d="M9 5l7 7-7 7"/>', fuera: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', lupa: '<circle cx="11" cy="11" r="7"/><path d="M16.500 16.500L21 21"/>', campo: '<path d="M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>' };
  const ico = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`;
  const LOGO = { 'tercera-m': 'tercera-m', 'tercera-f': 'tercera-f' }, logo = (k, s) => `<img class="lg" src="img/${LOGO[k] || 'rffm'}${s > 44 ? '' : '-96'}.webp" alt="" width="${s}" height="${s}">`;
  const lamina = (f, j, n) => `background-image:url(../escudos/${f});background-size:${n * 100}% ${n * 100}%;background-position:${j % n * 100 / (n - 1)}% ${Math.floor(j / n) * 100 / (n - 1)}%`;
  function escudo(i, s = 22) {
    const x = EQ[i]?.[1] ?? -1;
    if (typeof x === 'string') return `<img class="es" style="--s:${s}px" alt="" loading="lazy" src="https://www.rffm.es/_next/image?${esc(new URLSearchParams({ url: 'https://appweb.rffm.es/pnfg/pimg/' + x, w: 256, q: 90 }))}">`;
    const f = x < 0 ? '' : s > 56 ? IX.hd[Math.floor(x / 9)] : IX.laminas[Math.floor(x / 36)];
    if (f) return `<span class="es" style="--s:${s}px;${s > 56 ? lamina(f, x % 9, 3) : lamina(f, x % 36, 6)}"></span>`;
    return `<svg class="es sin" style="--s:${s}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.500 2.800v6.400c0 5.400-3.600 8.800-8.500 10.800-4.900-2-8.500-5.400-8.500-10.800V4.800z"/></svg>`;
  }
  const colores = i => { const x = EQ[i]?.[1], c = typeof x === 'number' && x >= 0 ? IX.colores[x]?.filter(v => /^#[0-9a-f]{6}$/i.test(v)) : null; return c?.length ? c : null; };
  const estrella = (t, id, n) => { const s = P[t].includes(id); return `<button type="button" class="fav" data-a="fav" data-t="${t}" data-id="${id}" aria-pressed="${s}" aria-label="${esc(`Seguir ${n}`)}">${ico('estrella')}</button>`; };

  // ───────── Partido en una fila
  const VISTOS = new Map();
  function estado(m) {
    const p = VIVO.get(m.id), a = ahora(); if (p && m.gl == null && (p.gl != null || p.juego)) return { gl: p.gl ?? 0, gv: p.gv ?? 0, juego: p.juego, fin: !p.juego, t: p.juego ? 'En juego' : 'Final' };
    if (m.gl != null) return { gl: m.gl, gv: m.gv, fin: true, t: 'Final' };
    const paso = m.d < a.d || (m.d === a.d && m.h && a.m - minutos(m.h) >= 150); return { gl: null, gv: null, paso, t: m.h || (paso ? '' : 'Hora por fijar') };
  }
  function fila(m, o = {}) {
    VISTOS.set(m.id, m); const s = estado(m), g = (k, a, b) => `<b class="g${s.fin && a < b ? ' menos' : ''}">${a ?? (s.paso ? '–' : '')}</b>`, eq = (i, a, b) => `<span class="eq${s.fin && a < b ? ' menos' : ''}${i === o.yo ? ' yo' : ''}">${escudo(i)}<span>${esc(nombre(i))}</span></span>`;
    const res = o.yo && s.fin ? (d => `<i class="r ${d > 0 ? 'v' : d ? 'd' : 'e'}" title="${d > 0 ? 'Ganado' : d ? 'Perdido' : 'Empatado'}">${d > 0 ? 'G' : d ? 'P' : 'E'}</i>`)((s.gl - s.gv) * (m.l === o.yo ? 1 : -1)) : '';
    return `<a class="m${s.juego ? ' vivo' : ''}" href="#partido/${m.g}/${m.id}" data-id="${m.id}"${o.fecha ? ' data-f="1"' : ''}${posible(m) ? ` data-vivo="${m.g}|${m.nj}"` : ''}><span class="h">${o.fecha ? `<b>${corta(m.d)}</b>` : ''}${esc(s.paso ? 'Sin resultado' : s.t)}</span>${eq(m.l, s.gl, s.gv)}${eq(m.v, s.gv, s.gl)}${g('l', s.gl, s.gv)}${g('v', s.gv, s.gl)}${res}</a>`;
  }

  // ───────── Marco: navegación y lateral
  const NAV = [['partidos', 'Partidos', 'partidos'], ['ligas', 'Ligas', 'ligas'], ['favoritos', 'Favoritos', 'estrella']];
  function marco() {
    const v = RUTA[0], act = { liga: 'ligas', equipo: '', partido: '' }[v] ?? v;
    $('#nav').innerHTML = NAV.map(([k, n, i]) => `<a href="#${k}"${act === k ? ' aria-current="page"' : ''}>${ico(i)}<span>${n}</span></a>`).join('') + `<button type="button" data-a="buscar">${ico('lupa')}<span>Buscar</span></button>`;
    const liga = v === 'liga' ? RUTA[1] : '', abierta = LI[liga]?.k, lado = $('#lado');
    lado.innerHTML = (P.g.length ? `<h2>Tus ligas</h2><ul class="mias">${P.g.map(g => `<li><a href="#liga/${GR[g].liga.id}/${g}"${RUTA[2] === g ? ' aria-current="page"' : ''}>${logo(GR[g].liga.k, 22)}<span>${esc(titGrupo(g))}</span></a></li>`).join('')}</ul>` : '') + `<h2>Categorías</h2>${arbol(abierta, liga)}`;
  }
  const deCat = k => IX.ligas.filter(c => c.k === k && (!P.modo || c.m === P.modo || (P.modo === 2 && c.m === 4)));
  const arbol = (abierta, liga) => IX.categorias.map(([k, n]) => { const l = deCat(k); if (!l.length) return ''; if (LOGO[k] && l.length === 1) return `<a class="cat" href="#liga/${l[0].id}"${l[0].id === liga ? ' aria-current="page"' : ''}>${logo(k, 28)}<b>${n}</b></a>`; return `<details class="ct" name="cat"${k === abierta ? ' open' : ''}><summary class="cat">${logo(k, 28)}<b>${n}</b><small>${l.length}</small></summary><ul>${l.map(c => `<li><a href="#liga/${c.id}"${c.id === liga ? ' aria-current="page"' : ''}>${logo(c.k, 22)}<span>${esc(c.n)}</span><small>${MODO[c.m].replace('Fútbol ', 'F').replace('Fsala', 'Sala')}</small></a></li>`).join('')}</ul></details>`; }).join('');
  const modos = () => `<div class="chips" role="group" aria-label="Modalidad">${[[0, 'Todas'], [1, 'Fútbol 11'], [2, 'Fútbol 7'], [3, 'Fútbol sala']].map(([k, n]) => `<button type="button" data-a="modo" data-id="${k}" aria-pressed="${P.modo === k}">${n}</button>`).join('')}</div>`;
  const pinta = (h, t) => { main.innerHTML = h; const p = $('.pes [aria-current]'); if (p) p.parentNode.scrollLeft = p.offsetLeft - p.parentNode.offsetLeft - (p.parentNode.clientWidth - p.offsetWidth) / 2; document.title = t ? `${t} · Marcador Madrid` : 'Marcador Madrid'; marcadores(); };
  const pie = () => `<footer>Datos de <a href="https://www.rffm.es" target="_blank" rel="noopener">rffm.es</a>, temporada ${IX.temporada}. Actualizados el ${new Date(IX.actualizado).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. App independiente, no oficial de la RFFM.</footer>`;
  const pestanas = (base, act, l) => `<nav class="pes" aria-label="Apartados">${l.map(([k, n]) => `<a href="${base}/${k}"${k === act ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
  const ventana = (t, u) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${t}${ico('fuera')}</a>`;

  // ───────── Partidos por día
  function diaInicial() { const h = ahora().d, ds = Object.keys(IX.dias); if (IX.dias[h]) return h; const s = ds.find(d => d > h), a = ds.filter(d => d < h).pop(); return !s ? a || h : !a || f2(s) - f2(h) <= f2(h) - f2(a) ? s : a; }
  async function vPartidos(d) {
    const hoy = ahora().d, auto = !/^\d{6}$/.test(d || ''); if (auto) d = diaInicial();
    const l = lunes(d), sem = Object.values(IX.dias).length && await pide(`s/${l}.json`).catch(() => ({})), porG = sem[d] || {}, ds = [...Array(7)].map((_, i) => mas(l, i));
    const pasa = m => { const s = estado(m); return P.ver === 'todos' || (P.ver === 'fin') === !!s.fin; }, cats = IX.categorias.filter(([k]) => IX.ligas.some(c => c.k === k)); let n = 0, mios = [];
    const bloques = IX.ligas.map(c => {
      if ((P.cat && c.k !== P.cat) || (P.modo && c.m !== P.modo && !(P.modo === 2 && c.m === 4))) return ''; const gs = [];
      for (const g of c.g) { const todos = (porG[g.id] || []).map(m => deSemana(g.id, d, m)), ps = todos.filter(pasa).sort(orden); if (!ps.length) continue; n += ps.length; gs.push([g, ps]); mios.push(...(P.g.includes(g.id) ? ps : ps.filter(m => P.e.includes(m.l) || P.e.includes(m.v)))); }
      return gs.length ? [c, gs] : '';
    }).filter(Boolean);
    LAZY.clear(); let abiertos = 0;
    const html = bloques.map(([c, gs]) => `<section class="bl"><h2><a href="#liga/${c.id}">${logo(c.k, 30)}<span>${esc(c.n)}</span></a><small>${MODO[c.m]}</small></h2>${gs.map(([g, ps]) => { const ab = P.g.includes(g.id) || LOGO[c.k] || abiertos < 4 || bloques.length === 1 && gs.length < 4; if (ab) abiertos++; LAZY.set(g.id, () => ps.map(m => fila(m)).join('')); return `<details class="gr" data-g="${g.id}"${ab ? ' open' : ''}><summary><span>${esc(g.n)}</span><small>${pl(ps.length, 'partido', 'partidos')}</small></summary><div class="ps">${ab ? LAZY.get(g.id)() : ''}</div><a class="mas" href="#liga/${c.id}/${g.id}/clasificacion">Clasificación</a></details>`; }).join('')}</section>`).join('');
    pinta(`<h1 class="oc">Partidos</h1><div class="cal"><a href="#partidos/${mas(l, -7)}" class="fl" aria-label="Semana anterior">${ico('izq')}</a><div class="dias">${ds.map(x => `<a href="#partidos/${x}"${x === d ? ' aria-current="date"' : ''} class="${x === hoy ? 'hoy' : ''}${IX.dias[x] ? '' : ' no'}"><span>${x === hoy ? 'Hoy' : fecha(x, { weekday: 'short' })}</span><b>${+x.slice(4)}</b><small>${IX.dias[x] ? nf.format(IX.dias[x]) : '–'}</small></a>`).join('')}</div><a href="#partidos/${mas(l, 7)}" class="fl" aria-label="Semana siguiente">${ico('der')}</a></div>
      <div class="filtros"><div class="chips" role="group" aria-label="Estado">${[['todos', 'Todos'], ['fin', 'Con resultado'], ['prox', 'Por jugar']].map(([k, t]) => `<button type="button" data-a="ver" data-id="${k}" aria-pressed="${P.ver === k}">${t}</button>`).join('')}</div><label class="sel"><span class="oc">Categoría</span><select data-a="cat"><option value="">Todas las categorías</option>${cats.map(([k, t]) => `<option value="${k}"${P.cat === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label class="sel"><span class="oc">Modalidad</span><select data-a="modo">${[[0, 'Toda modalidad'], [1, 'Fútbol 11'], [2, 'Fútbol 7'], [3, 'Fútbol sala']].map(([k, t]) => `<option value="${k}"${P.modo === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <div class="tit"><p><b>${larga(d)}</b> <span>${auto && d !== hoy ? (d > hoy ? 'Hoy no se juega. Estos son los próximos partidos' : 'Hoy no se juega. Estos son los últimos partidos') : pl(n, 'partido', 'partidos')}</span></p><label class="ir">${ico('partidos')}<span>Ir a una fecha</span><input type="date" data-a="fecha" value="20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}"></label></div>
      ${mios.length ? `<section class="bl mio"><h2><span>${ico('estrella')}Los que sigues</span></h2><div class="ps">${mios.sort(orden).map(m => fila(m)).join('')}</div></section>` : ''}
      ${html || `<p class="aviso">${IX.dias[d] ? 'Ningún partido de este día cumple los filtros.' : 'No hay partidos este día.'}</p>`}${pie()}`);
  }
  const LAZY = new Map();
  document.addEventListener('toggle', e => { const d = e.target; if (d.matches?.('.gr') && d.open) { const c = $('.ps', d); if (!c.innerHTML) { c.innerHTML = LAZY.get(d.dataset.g)?.() || ''; marcadores(); } } }, true);

  // ───────── Ligas
  function vLigas() {
    pinta(`<div class="hd"><h1>Categorías y ligas</h1><p>${pl(IX.ligas.length, 'competición', 'competiciones')}, ${pl(IX.ligas.reduce((n, c) => n + c.g.length, 0), 'grupo', 'grupos')} y ${pl(Object.keys(EQ).length, 'equipo', 'equipos')} en la temporada ${IX.temporada}.</p></div>${modos()}
      ${matchMedia('(max-width:900px)').matches ? `<div class="bl arb">${arbol()}</div>` : `<div class="cats">${IX.categorias.map(([k, n]) => { const l = deCat(k); return l.length ? `<section class="bl"><h2><span>${logo(k, 44)}<span>${n}</span></span></h2><ul class="ls">${l.map(c => `<li><a href="#liga/${c.id}">${logo(c.k, 26)}<span><b>${esc(c.n)}</b><small>${MODO[c.m]} · ${pl(c.g.length, 'grupo', 'grupos')} · ${pl(c.g.reduce((s, g) => s + g.e, 0), 'equipo', 'equipos')}</small></span>${ico('der')}</a></li>`).join('')}</ul></section>` : ''; }).join('')}</div>`}${pie()}`, 'Ligas');
  }

  // ───────── Clasificación. La total es la de la RFFM; en casa y fuera se calcula con los partidos
  const FORMA = (ps, i) => ps.filter(m => m.gl != null && (m.l === i || m.v === i)).sort(orden).slice(-5).map(m => { const d = (m.gl - m.gv) * (m.l === i ? 1 : -1); return `<a href="#partido/${m.g}/${m.id}" class="r ${d > 0 ? 'v' : d ? 'd' : 'e'}" title="${esc(`${nombre(m.l)} ${m.gl}-${m.gv} ${nombre(m.v)}`)}">${d > 0 ? 'G' : d ? 'P' : 'E'}</a>`; }).join('');
  let LADO = 'total';
  function tabla(D, g, yo) {
    if (!D.t.length) return `<p class="aviso">${GR[g].liga.copa ? 'Esta competición es de eliminatorias y no tiene clasificación.' : 'La RFFM no publica la clasificación de este grupo.'}</p>`;
    let fs = D.t; if (LADO !== 'total') {
      const c = Object.fromEntries(D.t.map(r => [r[0], [r[0], 0, 0, 0, 0, 0, 0, 0, -1, 0]])), casa = LADO === 'casa';
      for (const m of D.ps) { const r = c[casa ? m.l : m.v]; if (m.gl == null || !r) continue; const a = casa ? m.gl : m.gv, b = casa ? m.gv : m.gl; r[1]++; r[a > b ? 2 : a < b ? 4 : 3]++; r[5] += a; r[6] += b; r[7] += a > b ? 3 : a === b ? 1 : 0; }
      fs = Object.values(c).sort((a, b) => b[7] - a[7] || (b[5] - b[6]) - (a[5] - a[6]) || b[5] - a[5]);
    }
    const z = LADO === 'total' ? D.z : [], us = z.filter((_, i) => fs.some(r => r[8] === i)), s = LADO === 'total' ? fs.filter(r => r[9]) : [];
    return `<div class="chips" role="group" aria-label="Partidos que cuentan">${[['total', 'Total'], ['casa', 'En casa'], ['fuera', 'Fuera']].map(([k, n]) => `<button type="button" data-a="lado" data-id="${k}" aria-pressed="${LADO === k}">${n}</button>`).join('')}</div>
      <div class="tb"><table><thead><tr><th scope="col"><span class="oc">Puesto</span>#</th><th scope="col" class="iz">Equipo</th>${[['PJ', 'Partidos jugados'], ['G', 'Ganados'], ['E', 'Empatados'], ['P', 'Perdidos'], ['GF', 'Goles a favor', 'an'], ['GC', 'Goles en contra', 'an'], ['DG', 'Diferencia de goles'], ['Pts', 'Puntos']].map(([a, b, c]) => `<th scope="col"${c ? ` class="${c}"` : ''}><abbr title="${b}">${a}</abbr></th>`).join('')}<th scope="col" class="an">Últimos 5</th></tr></thead><tbody>${fs.map((r, i) => `<tr${r[0] === yo ? ' class="yo"' : ''}><td class="ps0"><i${z[r[8]] ? ` style="background:${esc(z[r[8]][1])}" title="${esc(z[r[8]][0])}"` : ''}></i>${i + 1}</td><th scope="row"><a href="#equipo/${r[0]}/resultados/${g}">${escudo(r[0], 24)}<span>${esc(nombre(r[0]))}</span></a></th>${r.slice(1, 5).map(v => `<td>${v}</td>`).join('')}<td class="an">${r[5]}</td><td class="an">${r[6]}</td><td>${r[5] - r[6] > 0 ? '+' : ''}${r[5] - r[6]}</td><td class="pt">${r[7]}</td><td class="an fo">${LADO === 'total' ? FORMA(D.ps, r[0]) : FORMA(D.ps.filter(m => (LADO === 'casa' ? m.l : m.v) === r[0]), r[0])}</td></tr>`).join('')}</tbody></table></div>
      ${us.length ? `<ul class="ley">${us.map(x => `<li><i style="background:${esc(x[1])}"></i>${esc(x[0])}</li>`).join('')}</ul>` : ''}${s.length ? `<p class="nota">Con sanción de puntos: ${s.map(r => `${esc(nombre(r[0]))} (${r[9] > 0 ? '−' : '+'}${Math.abs(r[9])})`).join(', ')}.</p>` : ''}`;
  }
  // Jornadas: jugadas (de la última a la primera) o por jugar (de la primera a la última)
  const TOPE = { n: 0 };
  function jornadas(ps, fin, o = {}) {
    const js = new Map(); ps.filter(m => !!estado(m).fin === fin).forEach(m => js.has(m.j) ? js.get(m.j).push(m) : js.set(m.j, [m])); let l = [...js].map(([j, a]) => [j, a.sort(orden)]);
    l.sort((a, b) => fin ? orden(b[1].at(-1), a[1].at(-1)) : orden(a[1][0], b[1][0])); const tot = l.length, k = TOPE.n || 4; l = l.slice(0, k);
    if (!tot) return `<p class="aviso">${fin ? 'Todavía no hay resultados.' : 'No quedan partidos por jugar.'}</p>`;
    return l.map(([j, a]) => `<section class="bl"><h3>${esc(jor(j))}</h3><div class="ps">${a.map(m => fila(m, { fecha: 1, ...o })).join('')}</div></section>`).join('') + (tot > k ? `<button type="button" class="btn an1" data-a="mas">Ver más jornadas (${tot - k})</button>` : '');
  }
  const error = (e, que, u) => e instanceof SinServidor ? `<div class="aviso caja"><p><b>${que} se leen en directo de rffm.es.</b> Esta copia de la app no tiene activada esa conexión, pero puedes verlo en la web oficial.</p>${ventana('Abrir en rffm.es', u)}</div>` : `<div class="aviso caja"><p>${esc(e.message)}. Prueba otra vez en un momento o míralo en la web oficial.</p><button type="button" class="btn" data-a="otra">Reintentar</button>${ventana('Abrir en rffm.es', u)}</div>`;

  async function vLiga(id, g, tab = 'resultados') {
    const c = LI[id]; if (!c) return nada(); g = c.g.some(x => x.id === g) ? g : c.g.find(x => P.g.includes(x.id))?.id || c.g[0].id; const D = await grupo(g), G = GR[g], base = `#liga/${id}/${g}`; let h = '';
    const l = [['resultados', 'Resultados'], ['calendario', 'Calendario'], ...(c.copa && !D.t.length ? [] : [['clasificacion', 'Clasificación']]), ['goleadores', 'Goleadores'], ['equipos', 'Equipos']]; if (!l.some(x => x[0] === tab)) tab = 'resultados';
    if (tab === 'resultados') h = jornadas(D.ps, true); else if (tab === 'calendario') h = jornadas(D.ps, false); else if (tab === 'clasificacion') h = tabla(D, g);
    else if (tab === 'equipos') { const es = [...new Set([...D.t.map(r => r[0]), ...D.ps.flatMap(m => [m.l, m.v]), ...(D.e || [])])].sort((a, b) => nombre(a).localeCompare(nombre(b), 'es')); h = `<ul class="eqs">${es.map(i => `<li><a href="#equipo/${i}/plantilla/${g}">${escudo(i, 56)}<span>${esc(nombre(i))}</span></a></li>`).join('')}</ul>`; }
    else h = '<div id="vivo"><p class="aviso">Leyendo los goleadores en rffm.es…</p></div>';
    pinta(`<header class="cab">${logo(c.k, 72)}<div><p>${[LOGO[c.k] ? G.n : IX.categorias.find(x => x[0] === c.k)[1], MODO[c.m], IX.temporada].map(x => `<span class="nb">${esc(x)}</span>`).join(' · ')}</p><h1>${esc(c.n)}</h1></div>${estrella('g', g, titGrupo(g))}</header>
      ${c.g.length > 1 ? `<label class="sel gde"><span>Grupo</span><select data-a="grupo" data-l="${id}" data-tab="${tab}">${c.g.map(x => `<option value="${x.id}"${x.id === g ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label>` : ''}${pestanas(base, tab, l)}${h}${pie()}`, titGrupo(g));
    if (tab === 'goleadores') {
      const v = $('#vivo'); let r; try { const { goles } = await rffm({ ver: 'goleadores', grupo: g, liga: id }); r = goles.length ? `<div class="tb"><table class="gol"><thead><tr><th scope="col">#</th><th scope="col" class="iz">Jugador</th><th scope="col"><abbr title="Partidos jugados">PJ</abbr></th><th scope="col"><abbr title="De penalti">Pen</abbr></th><th scope="col">Goles</th></tr></thead><tbody>${goles.slice(0, 50).map((x, i) => `<tr><td class="ps0">${i + 1}</td><th scope="row"><a href="#equipo/${x.e}/plantilla/${g}">${escudo(x.e, 24)}<span>${esc(x.n)}<small>${esc(nombre(x.e))}</small></span></a></th><td>${x.pj}</td><td>${x.p}</td><td class="pt">${x.g}</td></tr>`).join('')}</tbody></table></div>` : '<p class="aviso">La RFFM no publica goleadores de este grupo.</p>'; } catch (e) { r = error(e, 'Los goleadores', oficial('goleadores', c, g)); }
      if (v.isConnected) v.innerHTML = r;
    }
  }

  // ───────── Equipo
  async function vEquipo(i, tab = 'resultados', g) {
    const e = EQ[i]; if (!e) return nada(); g = e[2].includes(g) ? g : e[2].find(x => !GR[x].liga.copa) || e[2][0]; const D = await grupo(g), c = GR[g].liga, ps = D.ps.filter(m => m.l === i || m.v === i), pos = D.t.findIndex(r => r[0] === i), col = colores(i); let h = '';
    const l = [['resultados', 'Resultados'], ['calendario', 'Calendario'], ['clasificacion', 'Clasificación'], ['plantilla', 'Plantilla']]; if (!l.some(x => x[0] === tab)) tab = 'resultados';
    if (tab === 'clasificacion') h = tabla(D, g, i); else if (tab === 'plantilla') h = '<div id="vivo"><p class="aviso">Leyendo la plantilla en rffm.es…</p></div>';
    else { const fin = tab === 'resultados', a = ps.filter(m => !!estado(m).fin === fin).sort((x, y) => fin ? orden(y, x) : orden(x, y)); h = a.length ? `<section class="bl"><div class="ps">${a.map(m => fila(m, { fecha: 1, yo: i })).join('')}</div></section>` : `<p class="aviso">${fin ? 'Todavía no hay resultados.' : 'No quedan partidos por jugar.'}</p>`; }
    pinta(`<header class="cab eqc"${col ? ` style="--c1:${col[0]};--c2:${col[1] || col[0]}"` : ''}>${escudo(i, 84)}<div><p><a href="#liga/${c.id}/${g}/clasificacion">${esc(titGrupo(g))}</a></p><h1>${esc(e[0])}</h1>${pos >= 0 ? `<p>${pos + 1}.º con ${pl(D.t[pos][7], 'punto', 'puntos')} <span class="fo">${FORMA(D.ps, i)}</span></p>` : ''}</div>${estrella('e', i, e[0])}</header>
      ${e[2].length > 1 ? `<label class="sel gde"><span>Competición</span><select data-a="comp" data-e="${i}" data-tab="${tab}">${e[2].map(x => `<option value="${x}"${x === g ? ' selected' : ''}>${esc(titGrupo(x))}</option>`).join('')}</select></label>` : ''}${pestanas(`#equipo/${i}`, tab, l).replace(/(href="#equipo\/[^"]+)"/g, `$1/${g}"`)}${h}${pie()}`, e[0]);
    if (tab === 'plantilla') {
      const v = $('#vivo'), u = 'https://www.rffm.es/fichaequipo/' + i; let r;
      try {
        const [p, s] = await Promise.all([rffm({ ver: 'plantilla', equipo: i }), rffm({ ver: 'goleadores', grupo: g, liga: c.id }).catch(() => ({ goles: [] }))]), G = new Map(s.goles.filter(x => x.e === i).map(x => [x.id, x])), hay = G.size > 0;
        const lista = (t, a) => a.length ? `<section class="bl"><h3>${t} <small>${a.length}</small></h3><ul class="pls">${a.map(x => `<li>${esc(x.n)}</li>`).join('')}</ul></section>` : '';
        r = (p.jugadores.length ? `<section class="bl"><h3>Jugadores <small>${p.jugadores.length}</small></h3><ul class="pls ju">${p.jugadores.map(x => { const y = G.get(x.id); return `<li><span>${esc(x.n)}</span>${y ? `<b>${pl(y.g, 'gol', 'goles')}</b>` : ''}</li>`; }).join('')}</ul></section>` : '<p class="aviso">La RFFM todavía no publica los jugadores de este equipo.</p>') + lista('Cuerpo técnico', p.tecnicos) + lista('Auxiliares', p.auxiliares) + lista('Delegados', p.delegados) + `<p class="nota">Leído ahora de la ficha oficial${hay ? `. Los goles son los de ${esc(titGrupo(g))}` : ''}.</p>${ventana('Ver la ficha en rffm.es', u)}`;
      } catch (x) { r = error(x, 'Las plantillas', u); }
      if (v.isConnected) v.innerHTML = r;
    }
  }

  // ───────── Partido
  async function vPartido(g, id) {
    if (!GR[g]) return nada(); const D = await grupo(g), m = D.ps.find(x => x.id === id); if (!m) return nada(); const s = estado(m), c = GR[g].liga;
    const lado = i => { const p = D.t.findIndex(r => r[0] === i); return `<a class="lado" href="#equipo/${i}/resultados/${g}">${escudo(i, 84)}<b>${esc(nombre(i))}</b>${p >= 0 ? `<small>${p + 1}.º · ${pl(D.t[p][7], 'punto', 'puntos')}</small>` : ''}</a>`; };
    const ult = i => { const a = D.ps.filter(x => x.id !== id && x.gl != null && (x.l === i || x.v === i) && x.d <= m.d).sort(orden).slice(-5).reverse(); return a.length ? `<section class="bl"><h3>Últimos de ${esc(nombre(i))}</h3><div class="ps">${a.map(x => fila(x, { fecha: 1, yo: i })).join('')}</div></section>` : ''; }, entre = D.ps.filter(x => x.id !== id && [x.l, x.v].includes(m.l) && [x.l, x.v].includes(m.v));
    const fa = [m.l, m.v].map(i => D.t.find(r => r[0] === i)), cmp = fa[0]?.[1] && fa[1]?.[1] ? [['Puntos', 7], ['Ganados', 2], ['Goles a favor', 5], ['Goles en contra', 6]] : [];
    pinta(`<p class="mig"><a href="#liga/${c.id}/${g}">${logo(c.k, 26)}${esc(titGrupo(g))}</a> <span>${esc(jor(m.j))}</span></p><section class="pt1${s.juego ? ' vivo' : ''}"><h1 class="oc">${esc(nombre(m.l))} - ${esc(nombre(m.v))}</h1>${lado(m.l)}<div class="mar"><b>${s.gl != null ? `${s.gl}<i>-</i>${s.gv}` : esc(m.h || 'vs')}</b><span>${esc(s.fin || s.juego ? s.t : s.paso ? 'Sin resultado' : m.h ? '' : 'Hora por fijar')}</span></div>${lado(m.v)}</section>
      <ul class="dat"><li>${ico('partidos')}<span>${m.d ? larga(m.d) : 'Fecha por fijar'}${m.h ? `, ${m.h}` : ''}</span></li>${m.w ? `<li>${ico('campo')}<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.w + ', Madrid')}" target="_blank" rel="noopener">${esc(m.w)}</a></li>` : ''}</ul>
      ${cmp.length ? `<section class="bl"><h3>Cara a cara en la liga</h3><div class="cmp">${cmp.map(([n, k]) => { const [a, b] = [fa[0][k], fa[1][k]], t = a + b || 1; return `<div><b>${a}</b><span>${n}</span><b>${b}</b><i style="--a:${a / t * 100}%"></i></div>`; }).join('')}</div></section>` : ''}
      ${entre.length ? `<section class="bl"><h3>El otro partido entre los dos</h3><div class="ps">${entre.map(x => fila(x, { fecha: 1 })).join('')}</div></section>` : ''}<div class="dos">${ult(m.l)}${ult(m.v)}</div>${s.fin ? ventana('Ver el acta en rffm.es', 'https://www.rffm.es/acta-partido/' + id) : ''}${pie()}`, `${nombre(m.l)} - ${nombre(m.v)}`);
  }

  // ───────── Favoritos
  async function vFavoritos() {
    const es = await Promise.all(P.e.map(async i => { const g = EQ[i][2].find(x => !GR[x].liga.copa) || EQ[i][2][0], ps = (await grupo(g)).ps.filter(m => m.l === i || m.v === i).sort(orden); return `<section class="bl"><h2><a href="#equipo/${i}/resultados/${g}">${escudo(i, 32)}<span>${esc(nombre(i))}</span></a>${estrella('e', i, nombre(i))}</h2><div class="ps">${[ps.filter(m => m.gl != null).pop(), ps.find(m => m.gl == null && m.d >= ahora().d)].filter(Boolean).map(m => fila(m, { fecha: 1, yo: i })).join('') || '<p class="aviso">Sin partidos.</p>'}</div></section>`; }));
    const gs = await Promise.all(P.g.map(async g => { const D = await grupo(g), c = GR[g].liga; return `<section class="bl"><h2><a href="#liga/${c.id}/${g}/clasificacion">${logo(c.k, 32)}<span>${esc(titGrupo(g))}</span></a>${estrella('g', g, titGrupo(g))}</h2>${D.t.length ? `<ol class="top5">${D.t.slice(0, 5).map(r => `<li><a href="#equipo/${r[0]}/resultados/${g}">${escudo(r[0])}<span>${esc(nombre(r[0]))}</span><b>${r[7]}</b></a></li>`).join('')}</ol>` : ''}<a class="mas" href="#liga/${c.id}/${g}">Ver resultados</a></section>`; }));
    pinta(`<div class="hd"><h1>Favoritos</h1></div>${es.length || gs.length ? (es.length ? `<h2 class="sep">Equipos</h2><div class="dos">${es.join('')}</div>` : '') + (gs.length ? `<h2 class="sep">Ligas</h2><div class="dos">${gs.join('')}</div>` : '') : `<div class="aviso caja"><p>Aún no sigues nada. Toca la estrella ${ico('estrella')} de un equipo o de una liga y lo tendrás aquí y arriba del todo en los partidos del día.</p><button type="button" class="btn" data-a="buscar">Buscar tu equipo</button></div>`}${pie()}`, 'Favoritos');
  }
  const nada = () => pinta('<div class="aviso caja"><p>Esto ya no está en los datos de la RFFM.</p><a class="btn" href="#partidos">Ir a los partidos</a></div>');

  // ───────── Buscador
  let BUS; function buscar() {
    BUS ||= [...IX.ligas.map(c => ({ t: llano(`${c.n} ${MODO[c.m]} ${IX.categorias.find(k => k[0] === c.k)[1]}`), n: c.n, s: `${MODO[c.m]} · ${pl(c.g.length, 'grupo', 'grupos')}`, u: `#liga/${c.id}`, i: () => logo(c.k, 30), o: 0 })), ...Object.entries(EQ).map(([i, e]) => { const g = e[2].find(x => !GR[x].liga.copa) || e[2][0]; return { t: llano(`${e[0]} ${titGrupo(g)}`).replace(/\./g, ''), n: e[0], s: titGrupo(g), u: `#equipo/${i}/resultados/${g}`, i: () => escudo(i, 30), o: GR[g].i }; })];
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
    if (e.target.matches('.ir input')) try { e.target.showPicker(); } catch { } const b = e.target.closest('button[data-a]'); if (!b) return; const { a, id, t } = b.dataset;
    if (a === 'buscar') return buscar();
    if (a === 'fav') { const l = P[t], k = l.indexOf(id); k < 0 ? l.push(id) : l.splice(k, 1); guarda(); $$(`.fav[data-id="${id}"]`).forEach(x => x.setAttribute('aria-pressed', k < 0)); marco(); return RUTA[0] === 'favoritos' && ruta(0); }
    if (a === 'modo') { P.modo = +id; guarda(); } else if (a === 'ver') { P.ver = id; guarda(); } else if (a === 'lado') LADO = id; else if (a === 'mas') TOPE.n = 99;
    const foco = `button[data-a="${a}"]${id ? `[data-id="${id}"]` : ''}`; ruta(0).then(() => $(foco)?.focus({ preventScroll: true }));
  });
  document.addEventListener('change', e => {
    const s = e.target, { a } = s.dataset; if (!a) return;
    if (a === 'cat') P.cat = s.value; if (a === 'modo') P.modo = +s.value; if (a === 'cat' || a === 'modo') { guarda(); ruta(0).then(() => $(`select[data-a=${a}]`)?.focus({ preventScroll: true })); }
    if (a === 'fecha' && s.value) location.hash = '#partidos/' + s.value.slice(2).replace(/-/g, ''); if (a === 'grupo') location.hash = `#liga/${s.dataset.l}/${s.value}/${s.dataset.tab}`; if (a === 'comp') location.hash = `#equipo/${s.dataset.e}/${s.dataset.tab}/${s.value}`;
  });
  let turno = 0;
  async function ruta(nueva = 1) {
    const antes = RUTA.slice(0, 2).join(), n = ++turno; RUTA = (location.hash.slice(1) || 'partidos').split('/'); const [v, a, b, c] = RUTA, F = { partidos: vPartidos, ligas: vLigas, liga: vLiga, equipo: vEquipo, partido: vPartido, favoritos: vFavoritos }[v];
    if (v === 'main') return; if (nueva) TOPE.n = 0; marco();
    try { await (F ? F(a, b, c) : nada()); } catch (e) { console.error(e); if (n === turno) pinta(`<div class="aviso caja"><p>No se han podido cargar los datos. Comprueba la conexión.</p><button type="button" class="btn" data-a="otra">Reintentar</button></div>`); }
    if (nueva && RUTA.slice(0, 2).join() !== antes) scrollTo(0, 0);
  }
  (async () => {
    try { IX = await pide('indice.json'); EQ = await pide('equipos.json'); } catch { main.innerHTML = '<div class="aviso caja"><p>No se han podido cargar los datos. Comprueba la conexión y vuelve a abrir la app.</p></div>'; return; }
    let i = 0; for (const c of IX.ligas) { LI[c.id] = c; for (const g of c.g) GR[g.id] = { ...g, liga: c, i: ++i }; }
    P.g = P.g.filter(g => GR[g]); P.e = P.e.filter(e => EQ[e]); addEventListener('hashchange', () => ruta()); ruta();
  })();
})();
