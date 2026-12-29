// Live Score Madrid: partidos, ligas, clasificaciones y equipos de la RFFM.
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
  const RELOJ = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), hora = t => { const p = Object.fromEntries(RELOJ.formatToParts(t).map(x => [x.type, x.value])); return { d: p.year + p.month + p.day, m: p.hour * 60 + +p.minute, h: `${p.hour}:${p.minute}` }; };
  let seg0 = 0, ya; const ahora = () => { const s = Math.floor(Date.now() / 1000); if (s !== seg0) { seg0 = s; ya = hora(new Date()); } return ya; };      // Se pregunta por cada partido: basta con calcularla una vez por segundo
  const corta = d => fecha(d, { day: 'numeric', month: 'short' }), larga = d => may(fecha(d, { weekday: 'long', day: 'numeric', month: 'long' }));
  const tramo = ps => { const d = ps.map(m => m.d).filter(Boolean).sort(), a = d[0], b = d.at(-1); return !a ? '' : a === b ? corta(a) : a.slice(0, 4) === b.slice(0, 4) ? `${+a.slice(4)}-${corta(b)}` : `${corta(a)} - ${corta(b)}`; };
  // De cuándo son los datos. Se dice en todas las pantallas, y en otro color si llevan más de día y medio sin renovarse
  const cuando = () => { const a = hora(new Date(IX.actualizado)), n = Math.round((f2(ahora().d) - f2(a.d)) / 864e5); return `${n < 1 ? 'hoy' : n === 1 ? 'ayer' : corta(a.d)}, ${a.h}`; }, viejo = () => Date.now() - new Date(IX.actualizado) > 36 * 36e5;

  // ───────── Datos
  // En GitHub Pages y en el ordenador, los datos y los escudos de los clubes están junto a la app. En las demás direcciones se leen de GitHub Pages, que es donde llegan primero.
  const AQUI = 'datos/', SITIO = /^(localhost|127\.0\.0\.1)$|\.github\.io$/.test(location.hostname) ? AQUI : $('meta[name=datos]').content; let DATOS = SITIO; const club = f => DATOS.replace(/datos\/$/, 'img/') + f;
  const cache = new Map(), pide = f => { if (!cache.has(f)) { const p = fetch(`${DATOS}${f}?v=${encodeURIComponent(IX?.actualizado || Date.now())}`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }); p.catch(() => cache.delete(f)); cache.set(f, p); } return cache.get(f); };
  // Partido, venga de donde venga: { g grupo, l, v, gl, gv, d, h, w campo, id acta, j jornada, nj número de jornada }
  const deJornada = (g, r, m, campos) => ({ g, l: m[0], v: m[1], gl: m[2], gv: m[3], d: m[4], h: m[5], w: m[6] >= 0 ? campos[m[6]] : '', id: m[7], j: r[0], nj: r[4] });
  const deSemana = (g, d, m) => ({ g, l: m[0], v: m[1], gl: m[2], gv: m[3], d, h: m[4], id: m[5], j: m[6], nj: m[7] ?? m[6] });
  async function grupo(g) { const a = await pide(`c/${GR[g].liga.id}.json`), d = a.g[g]; return { ...d, ps: d.r.flatMap(r => r[2].map(m => deJornada(g, r, m, a.f))) }; }
  const jor = (j, g) => /^\d+$/.test(j) ? 'Jornada ' + j : j === 'Final' && /previa|ronda/i.test(GR[g].liga.n + GR[g].n) ? 'Eliminatoria' : may(j.toLowerCase()), nombre = i => EQ[i]?.[0] || 'Equipo', orden = (a, b) => a.d.localeCompare(b.d) || (a.h || '99').localeCompare(b.h || '99');
  const varios = g => GR[g].liga.g.length > 1, titGrupo = g => GR[g].liga.n + (varios(g) ? ' · ' + GR[g].n : ''), principal = i => EQ[i][2].find(x => !GR[x].liga.copa) || EQ[i][2][0];

  // ───────── Nombre de cada equipo: con la denominación de su club y sin la letra. «A.D. Unión Adarve A» → AD Unión Adarve
  const DENOM = [[/ \(FS\) /, ' '], [/(?<=\S) (?:S\.A\.D\.?|SAD)(?= $| - )/, ''], [/\bEsc(?:uelas?)?\.? (?:Mpal\.|Mun\.|Municipal) (?:de )?(?:Fut\.|Fútbol|F\.) (?:Pvo\. |de )?/, 'EMF '], [/\b(?:Escuelas? (?:de )?(?:Fútbol|Fut\.|F\.)|Esc\. ?(?:de )?F(?:ut)?\.) (?:de )?/, 'EF '], [/\bEsc(?:uelas?)?\.? (?:Dep\.|Deportivas?) (?:de )?(?:Fútbol )?(?:Mpal\. )?(?:de )?/, 'ED '], [/\bEsc(?:uela)?\.? (?:Mun\.|Municipal) (?:de )?/, 'EM '],
    [/Gredos San Diego - /, 'GSD '], [/\bClub Deportivo Elemental\b/, 'CDE'], [/\bClub Deportivo\b/, 'CD'], [/\b(?:Agrupación Deportiva|Asoc\. ?Dep\.)/, 'AD'], [/\bAsociación Cultural y Deportiva\b/, 'ACD'], [/\bUnión Deportiva\b/, 'UD'], [/\bFútbol Sala\b/g, 'FS'], [/\b(?:Club de Fútbol|Fútbol Club|Football Club)\b/g, m => m === 'Club de Fútbol' ? 'CF' : 'FC'],
    [/\bUniversidad\b/, 'Univ.'], [/\bAsoc\. ?Vec\./, 'AV'], [/\bReal C\.D\./, 'RCD'], [/\bA\. D\. /, 'AD '], [/\bA\.D\.Y ?C\./, 'ADYC'], [/ (Madrid) C\.?F\.? Femenino/, ' $1 CFF'], [/\b(CDE|EFM)\. /, '$1 '], [/\bEE PP\b/, 'EEPP'], [/^ C\. Atlético Concilio/, ' AD Atlético Concilio']];
  function limpio(s) {
    const [, n, l = ''] = s.match(/^(.*?)(?: ([A-W]))?$/), junta = x => x.replace(/ +/g, ' '); let x = junta(` ${n} `); for (const [a, b] of DENOM) x = junta(x.replace(a, b));
    return [may(x.replace(/(?<![\p{L}.])(?:[A-ZÁÉÍÓÚ]\.)+(?:[A-Z](?![\p{L}]))?/gu, m => m.length > 2 ? m.replace(/\./g, '') : m).trim()), l];
  }
  const LIMPIO = new Map(), CORTO = new Map(), li = i => LIMPIO.get(i) || LIMPIO.set(i, limpio(nombre(i))).get(i);
  // Un club puede tener varios equipos en la misma categoría, cada uno en su liga: Infantil A en Superliga e Infantil B en División de Honor
  let FAM; const familia = i => { const c = GR[principal(i)].liga; return `${li(i)[0]}/${c.k}/${c.m}`; };
  function hermanos(i) { if (!FAM) { FAM = new Map(); for (const o in EQ) { const k = familia(o); FAM.get(k)?.push(o) || FAM.set(k, [o]); } } return FAM.get(familia(i)).filter(o => o !== i); }
  // Dentro de una liga la letra sobra, salvo que en el grupo jueguen dos equipos del club. En la Copa, el buscador, los favoritos y la ficha
  // no basta el nombre: se pone la letra si el club tiene más equipos en esa categoría
  function corto(i, g = '') {
    const k = i + '/' + g; if (!CORTO.has(k)) {
      const [n, l] = li(i), junto = x => (DE[x] || []).filter(o => o !== i && li(o)[0] === n), iguales = !EQ[i] ? [] : g ? junto(g) : EQ[i][2].flatMap(junto), otros = EQ[i] && (!g || GR[g].liga.copa) ? hermanos(i) : [];
      CORTO.set(k, iguales.some(o => li(o)[1] === l) ? [nombre(i).replace(/ [A-W]$/, ''), l] : [n, iguales.length || otros.length ? l : '']);
    }
    return CORTO.get(k);
  }
  const corta1 = (i, g) => corto(i, g).join(' ').trim(), nom = (i, g) => { const [n, l] = corto(i, g); return `<span class="n"><span>${esc(n)}</span>${l ? `<i>&nbsp;${l}</i>` : ''}</span>`; };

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
    const f = $('.pt1[data-vivo]'); if (f && clave(f.dataset.id) !== f.dataset.s) DEST();      // El marcador grande, solo si ha cambiado algo
  }
  setInterval(marcadores, 60000); document.addEventListener('visibilitychange', marcadores);
  let visto = Date.now(); document.addEventListener('visibilitychange', async () => {      // Al volver a la app tras un rato, mira si hay datos nuevos
    if (document.hidden || dlg.open || !IX || Date.now() - visto < 9e5) return; visto = Date.now();
    try { if ((await (await fetch(SITIO + 'indice.json?v=' + visto)).json()).actualizado !== IX.actualizado) location.reload(); } catch { }
  });

  // ───────── Escudos e iconos
  const ICO = {
    estrella: '<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.800L12 16.800l-5.300 2.800 1.100-5.800L3.500 9.700l5.900-.800z"/>', balon: '<circle cx="12" cy="12" r="9"/><path d="M12 7.900l4 2.900-1.500 4.700h-5L8 10.800zM12 3.200v4.700M20.300 9.300L16 10.800M17.200 19.200l-2.700-3.700M6.800 19.200l2.700-3.700M3.700 9.300L8 10.800"/>',
    ligas: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500C3.500 9 5 10.500 7.300 10.800M17 5.500h3.500c0 3.500-1.500 5-3.800 5.300M12 14v4M8 20.500h8"/>', tabla: '<path d="M9.500 6H20M9.500 12H20M9.500 18H20M4 6h1.500M4 12h1.500M4 18h1.500"/>', calendario: '<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path d="M3.500 10h17M8 2.800V7M16 2.800V7M8 13.800h.01M12 13.800h.01M16 13.800h.01M8 17h.01M12 17h.01"/>',
    arriba: '<path d="M5 15l7-7 7 7"/>', abajo: '<path d="M5 9l7 7 7-7"/>', izq: '<path d="M15 5l-7 7 7 7"/>', der: '<path d="M9 5l7 7-7 7"/>', mas: '<path d="M12 5v14M5 12h14"/>', fuera: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', lupa: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>',
    lugar: '<path d="M12 21c-4.500-4.600-6.800-8.200-6.800-11.200a6.800 6.800 0 0 1 13.600 0c0 3-2.300 6.600-6.800 11.200z"/><circle cx="12" cy="9.800" r="2.400"/>', reloj: '<circle cx="12" cy="12" r="8.800"/><path d="M12 7v5.300l3.400 2"/>', silbato: '<circle cx="8.500" cy="14.500" r="5.500"/><path d="M9.500 9L20.500 6v4.300l-6.700 2.300"/><circle cx="8.500" cy="14.500" r="1.300"/>',
    gol: '<circle cx="12" cy="12" r="9.200"/><path class="pz" d="M12 7.200l4.600 3.300-1.800 5.400H9.200L7.400 10.500zM8.800 3.700l3.200 1.800 3.200-1.800-3.200-.700zM20.900 10l-2 2.600 1.300 3.300.8-2.800zM3.100 10l2 2.600-1.300 3.300-.8-2.800zM17.200 19.300l-3.500.2-1 1.800 3-.8zM6.800 19.300l3.500.2 1 1.800-3-.8z"/>', cambio: '<path class="en" d="M8 20V5M4 9l4-4 4 4"/><path class="sa" d="M16 4v15M12 15l4 4 4-4"/>', entra: '<path d="M12 20V5M6 11l6-6 6 6"/>', sale: '<path d="M12 4v15M6 13l6 6 6-6"/>', si: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', no: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>'
  };
  const ico = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`, fuera = (t, u, c = '') => `<a${c ? ` class="${c}"` : ''} href="${esc(u)}" target="_blank" rel="noopener">${t}${ico('fuera')}</a>`;
  const LOGO = { 'tercera-m': 'tercera-m', 'tercera-f': 'tercera-f' }, logo = (k, s) => `<img class="lg" src="img/${LOGO[k] || 'rffm'}${s > 44 ? '' : '-96'}.webp" alt="" width="${s}" height="${s}">`;
  const lamina = (f, j, n) => `background-image:url(${f});background-size:${n * 100}% ${n * 100}%;background-position:${j % n * 100 / (n - 1)}% ${Math.floor(j / n) * 100 / (n - 1)}%`;
  function escudo(i, s = 18) {
    const x = EQ[i]?.[1] ?? -1;
    if (typeof x === 'string') return `<img class="es" style="--s:${s}px" alt="" loading="lazy" referrerpolicy="no-referrer" src="https://www.rffm.es/_next/image?${esc(new URLSearchParams({ url: 'https://appweb.rffm.es/pnfg/pimg/' + x, w: 256, q: 90 }))}">`;
    if (s > 40 && x >= 0) return `<img class="es" style="--s:${s}px" alt="" src="${club(`escudos/${x}.webp`)}" width="${s}" height="${s}">`;
    if (x >= 0) return `<span class="es" style="--s:${s}px;${lamina(club(`laminas/${Math.floor(x / 36)}.webp`), x % 36, 6)}"></span>`;
    return `<svg class="es sin" style="--s:${s}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.500 2.800v6.400c0 5.400-3.600 8.800-8.500 10.800-4.900-2-8.500-5.400-8.500-10.800V4.800z"/></svg>`;
  }
  const tono = i => { const x = EQ[i]?.[1]; return '#' + (x >= 0 && IX.tonos?.substr(x * 6, 6) || '272e35'); };      // Fondo oscuro con el color del escudo
  const ESTR = ico('estrella').replace('"i"', '"i mk"'), sigue = s => s ? 'Siguiendo' : 'Seguir', estrella = (t, id, n) => { const s = P[t].includes(id); return `<button type="button" class="fav" data-a="fav" data-t="${t}" data-id="${id}" aria-pressed="${s}" aria-label="${esc(`${sigue(s)} ${n}`)}">${ico('estrella')}<span class="no">Seguir</span><span class="si">Siguiendo</span></button>`; };

  // ───────── Partido en una fila: la hora, los dos equipos uno encima del otro y los goles
  const VISTOS = new Map(); let DEST;
  function estado(m) {
    const p = VIVO.get(m.id), a = ahora(); if (p && m.gl == null && (p.gl != null || p.juego)) return { gl: p.gl ?? 0, gv: p.gv ?? 0, juego: p.juego, fin: !p.juego, t: p.juego ? 'En juego' : 'Final' };
    if (m.gl != null) return { gl: m.gl, gv: m.gv, fin: true, t: 'Final' };
    const paso = m.d && m.d < a.d || (m.d === a.d && m.h && a.m - minutos(m.h) >= 150); return { gl: null, gv: null, paso, t: paso ? 'Sin resultado' : '' };
  }
  const signo = (gl, gv, casa) => { const d = (gl - gv) * (casa ? 1 : -1); return d > 0 ? ['w', 'G', 'Ganado'] : d ? ['d', 'P', 'Perdido'] : ['e', 'E', 'Empatado']; };
  function fila(m, o = {}) {
    VISTOS.set(m.id, m); const s = estado(m), r = o.yo && s.fin ? signo(s.gl, s.gv, m.l === o.yo) : null, hora = m.h || (s.fin ? '' : 'Sin hora');
    const eq = (k, i, a, b) => `<span class="eq ${k}${s.fin && a > b ? ' ga' : ''}${i === o.yo ? ' yo' : ''}">${escudo(i, 18)}${nom(i, m.g)}</span>`, g = (k, a) => `<b class="g ${k}">${a ?? '-'}</b>`;
    const h = o.fecha ? `<b>${m.d ? corta(m.d) : 'Sin fecha'}</b>${s.juego ? '' : `<span>${m.h}</span>`}` : (s.juego ? '' : `<b>${hora}</b>`) + (s.fin ? '<span>Final</span>' : '');
    return `<a class="m${r ? ' cr' : ''}${s.juego ? ' vivo' : ''}${s.gl == null ? ' sg' : ''}" href="#partido/${m.g}/${m.id}" data-id="${m.id}"${o.fecha ? ' data-f="1"' : ''}${o.yo ? ` data-yo="${o.yo}"` : ''}${vivo(m)}><span class="h">${h}${s.juego ? '<span class="jg">En juego</span>' : s.paso || o.fecha && s.t ? `<span class="oc">${s.t}</span>` : ''}</span>${eq('l', m.l, s.gl, s.gv)}${g('a', s.gl)}${g('b', s.gv)}${eq('v', m.v, s.gv, s.gl)}${r ? `<i class="r ${r[0]}" title="${r[2]}">${r[1]}</i>` : ''}</a>`;
  }
  // La tarjeta de partido: a cada lado un equipo, con el color de su escudo. Es la cabecera de la ficha del partido y, con «uno», un enlace a ella
  function escena(m, D, o = {}) {
    VISTOS.set(m.id, m); const s = estado(m), c = GR[m.g].liga, x = (a, b) => s.fin && a < b ? ' class="x"' : '', dia = m.d ? may(fecha(m.d, { weekday: 'short', day: 'numeric', month: 'short' })) : 'Por fijar';
    const lado = i => { const p = D ? D.t.findIndex(r => r[0] === i) : -1, h = `${escudo(i, 78)}<b>${esc(corta1(i, m.g))}</b>${p >= 0 ? `<small>${p + 1}.º</small>` : ''}`; return o.uno ? `<span class="lado">${h}</span>` : `<div class="lado">${estrella('e', i, corta1(i))}<a href="#equipo/${i}/resumen/${m.g}">${h}</a></div>`; };
    const h = `${o.uno ? `<p class="mig"><span>${o.mio ? ESTR : logo(c.k, 20)}<span>${esc(o.t || titGrupo(m.g))}</span></span><span>${esc(jor(m.j, m.g))}</span></p>` : ''}${lado(m.l)}<div class="mar${s.gl == null ? ' hr' : s.gl > 9 || s.gv > 9 ? ' lg' : ''}">${s.gl != null && !o.uno ? `<small>${[dia, m.h].filter(Boolean).join(', ')}</small>` : ''}<b>${s.gl != null ? `<i${x(s.gl, s.gv)}>${s.gl}</i><em>-</em><i${x(s.gv, s.gl)}>${s.gv}</i>` : esc(m.h || 'vs')}</b><span${s.juego ? ' class="vv"' : ''}>${s.t || dia}</span></div>${lado(m.v)}`;
    return `<${o.uno ? `a href="#partido/${m.g}/${m.id}"` : 'div'} class="pt1${s.juego ? ' vivo' : ''}" style="--a:${tono(m.l)};--b:${tono(m.v)}" data-id="${m.id}" data-s="${clave(m.id)}"${vivo(m)}>${h}</${o.uno ? 'a' : 'div'}>`;
  }

  // ───────── Marco: secciones, barra de categorías, columna de la izquierda, fuente y pie
  const NAV = [['partidos', 'Partidos', 'balon'], ['ligas', 'Ligas', 'ligas'], ['favoritos', 'Favoritos', 'estrella']], ANCHO = matchMedia('(min-width:960px)'), nomCat = k => IX.categorias.find(x => x[0] === k)[1];
  const CORTA = { 'tercera-m': 'Tercera', 'tercera-f': 'Tercera fem.' }, centra = (x, behavior = 'auto') => { const p = x.parentNode; p.scrollTo({ left: x.offsetLeft - p.offsetLeft - (p.clientWidth - x.offsetWidth) / 2, behavior }); };
  const deModo = c => !P.modo || c.m === P.modo || (P.modo === 2 && c.m === 4), deCat = k => IX.ligas.filter(c => c.k === k && deModo(c));
  // La categoría en la que se está: la de la liga, el equipo o el partido abierto y, en las listas, la elegida en la barra
  const contexto = () => { const [v, a, , c] = RUTA, l = v === 'liga' ? LI[a] : v === 'partido' ? GR[a]?.liga : v === 'equipo' && EQ[a] ? GR[EQ[a][2].includes(c) ? c : principal(a)].liga : 0; return l ? l.k : P.cat; };
  function marco() {
    const v = RUTA[0], act = { liga: 'ligas', equipo: 'ligas', partido: 'partidos' }[v] ?? v, est = $('#est'), k = contexto(), n = P.e.length + P.g.length, cats = $('#cats'); document.body.dataset.v = v;
    $('#nav').innerHTML = NAV.map(([id, t, i]) => `<a href="#${id}"${act === id ? ' aria-current="page"' : ''}>${ico(i)}<span>${t}</span>${id === 'favoritos' && n ? `<small>${n}</small>` : ''}</a>`).join('');
    $('.atras').hidden = NAV.some(x => x[0] === v); est.textContent = `Datos de rffm.es · ${cuando()}`; est.className = 'est' + (viejo() ? ' viejo' : ''); est.hidden = false;
    if (!cats.innerHTML) cats.innerHTML = `<div class="cbi"><div class="cb" role="group" aria-label="Categorías">${[['', 'Todas las categorías'], ...IX.categorias].map(([id, t]) => `<button type="button" data-a="cat" data-id="${id}" aria-label="${t}">${id ? logo(id, 20) + (CORTA[id] || t.replace('Femenino', 'fem.')) : 'Todas'}</button>`).join('')}</div><label class="cbm"><span>Más</span>${ico('abajo')}<select data-a="cat" aria-label="Elegir categoría">${[['', 'Todas las categorías'], ...IX.categorias].map(([id, t]) => `<option value="${id}">${t}</option>`).join('')}</select></label></div>`;
    $('select', cats).value = k; $$('.cb button').forEach(b => { const s = b.dataset.id === k; if (s && b.getAttribute('aria-pressed') !== 'true') centra(b); b.setAttribute('aria-pressed', s); });
    if (!ANCHO.matches) return; const suyas = IX.ligas.filter(c => c.k === k), it = (u, img, t, s) => `<li><a href="${u}"${s ? ' aria-current="page"' : ''}>${img}<span>${esc(t)}</span></a></li>`, menu = (h, l, fin = '') => `<section><h2>${h}</h2>${l ? `<ul>${l}</ul>` : ''}${fin}</section>`;
    $('#lado').innerHTML = (P.g.length ? menu(ico('estrella') + 'Mis ligas', P.g.map(g => it(`#liga/${GR[g].liga.id}/${g}`, logo(GR[g].liga.k, 18), titGrupo(g), RUTA[2] === g)).join('')) : '') + menu(ico('estrella') + 'Mis equipos', P.e.map(e => it(`#equipo/${e}/resumen/${principal(e)}`, escudo(e), corta1(e) + (P.e.some(o => o !== e && li(o)[0] === li(e)[0]) ? ' · ' + GR[principal(e)].liga.n : ''), RUTA[1] === e)).join(''), `<button type="button" class="ana" data-a="buscar">${ico('mas')}Añadir un equipo</button>`)
      + (k && suyas.length > 1 ? menu(logo(k, 18) + nomCat(k), suyas.map(c => `<li><a href="#liga/${c.id}"${v === 'liga' && RUTA[1] === c.id ? ' aria-current="page"' : ''}><span>${esc(c.n)}</span>${c.m > 1 ? `<small>${MODO[c.m].replace(/F\S+ (?=\d)/, 'F').replace('Fútbol sala', 'Sala')}</small>` : ''}</a></li>`).join(''), `<button type="button" class="tod" data-a="cat" data-id="">Todas las categorías</button>`)
        : menu('Categorías', IX.categorias.map(([id, t]) => `<li><button type="button" data-a="cat" data-id="${id}"${id === k ? ' aria-current="true"' : ''}>${logo(id, 18)}<span>${t}</span></button></li>`).join('')));
  }
  const seg = (a, act, l, t, c = 'seg') => `<div class="${c}" role="group" aria-label="${t}">${l.map(([k, n]) => `<button type="button" data-a="${a}" data-id="${k}" aria-pressed="${act === k}">${n}</button>`).join('')}</div>`;
  const desp = (a, t, l, v, o = '') => { const s = l.find(x => x[0] === v); return `<label class="ch${v && !o ? ' on' : ''}"><span>${esc(v ? s[1] : t)}</span>${ico('abajo')}<select data-a="${a}" aria-label="${t}"${o}>${l.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`; };
  let IRA = null, PUESTO = 0, ACTA = {};      // IRA: a qué altura se abre la página. Se coloca al pintarla, sin esperar a lo que se pide a rffm.es
  function pinta(h, t) {
    const pes = document.activeElement?.closest?.('.pes'); main.innerHTML = h; const p = $('.pes [aria-current]'); if (p) { centra(p); if (pes) p.focus({ preventScroll: true }); }
    document.title = t ? `${t} · Live Score Madrid` : 'Live Score Madrid'; if (IRA != null) { scrollTo(0, IRA); IRA = null; PUESTO = scrollY; } marcadores();
  }
  const fuente = (u, t = 'Comprobar en rffm.es') => `<p class="nota">Fuente: RFFM, ${cuando()}. ${fuera(t, u)}</p>`;
  const pie = () => `<footer><p><b>Live Score Madrid</b> · Temporada ${IX.temporada}</p><p>Resultados, calendarios y clasificaciones de rffm.es, la web de la Real Federación de Fútbol de Madrid. App independiente, no oficial de la RFFM.</p><p><a href="#datos">Sobre los datos y tu privacidad</a></p></footer>`;
  const pestanas = (base, act, l, fin = '') => `<nav class="pes" aria-label="Apartados">${l.map(([k, n]) => `<a href="${base}/${k}${fin}"${k === act ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
  const aviso = (t, p, b = '') => `<section class="bl aviso"><h2>${t}</h2><p>${p}</p>${b ? `<div>${b}</div>` : ''}</section>`, espera = n => `<p class="oc" role="status">Leyendo rffm.es…</p><div class="bl esq" aria-hidden="true"><i class="t"></i>${'<i></i>'.repeat(n)}</div>`;
  const ver = (t, u) => `<a class="ver" href="${u}"><span>${t}</span>${ico('der')}</a>`, ti = (t, s = '', n = 3) => `<h${n} class="ti">${t}${s ? `<small>${s}</small>` : ''}</h${n}>`, bloque = (t, h, v = '') => `<section class="bl"><h2 class="th">${t}</h2>${h}${v}</section>`;
  // Ficha de arriba de una liga o de un equipo: por dónde se va, escudo en su caja, nombre, estrella y apartados
  const migas = c => `<nav class="mi" aria-label="Dónde estás"><a href="#ligas" data-modo="${c.m === 4 ? 2 : c.m}" data-cat="">${ico('balon')}${MODO[c.m]}</a>${ico('der')}<a href="#ligas" data-modo="0" data-cat="${c.k}">${logo(c.k, 18)}${nomCat(c.k)}</a></nav>`;
  const ficha1 = (c, img, h1, h, fav, tabs) => `<header class="bl cab">${migas(c)}<div class="id"><span class="cj">${img}</span><div><div class="nom"><h1>${h1}</h1>${fav}</div>${h}</div></div>${tabs}</header>`;

  // ───────── Tira de una liga o de un grupo. Cerrada es un botón; abierta: estrella, nombre con enlace, clasificación y plegar
  const ABI = new Map(), LAZY = new Map();      // Las que se han abierto o cerrado a mano, y cómo se pinta cada una
  function tira(o, ab = true) {
    const { k, nv = 2, img = '', n, s = '', u, cla, cl = '' } = o, H = 'h' + nv;
    return `<section class="lig${cl ? ' ' + cl : ''}"${k ? ` data-k="${k}"` : ''}>${ab ? `<div class="tira">${o.fav || '<i class="hu"></i>'}<${H}><a href="${u}">${img}<span><b>${n}</b>${s ? `<small>${s}</small>` : ''}</span></a></${H}>${cla ? `<a class="cla" href="${cla}" aria-label="Clasificación de ${n}">${ico('tabla')}<span>Clasificación</span></a>` : ''}${k ? `<button type="button" class="pli" data-a="pliega" aria-expanded="true" aria-label="Ocultar ${n}">${ico('arriba')}</button>` : ''}</div>${o.cu()}`
      : `<${H} class="tira"><button type="button" class="pli" data-a="pliega" aria-expanded="false"><i class="hu"></i>${img}<span><b>${n}</b><small>${o.s0 || s}</small></span>${ico('abajo')}</button></${H}>`}</section>`;
  }
  const plegable = (o, def) => { LAZY.set(o.k, ab => tira(o, ab)); return tira(o, ABI.get(o.k) ?? def); }, filas = (ps, o) => `<div class="ps">${ps.map(m => fila(m, o)).join('')}</div>`;
  const deGrupo = (c, g, ps, o = {}) => ({ k: g.id, img: logo(c.k, 20), n: esc(c.n), s: [g.n !== 'Grupo único' ? esc(g.n) : '', MODO[c.m]].filter(Boolean).join(' · '), s0: `${[g.n !== 'Grupo único' ? esc(g.n) : '', MODO[c.m]].filter(Boolean).join(' · ')} · ${pl(ps.length, 'partido', 'partidos')}`, u: `#liga/${c.id}/${g.id}`, cla: c.copa ? '' : `#liga/${c.id}/${g.id}/clasificacion`, fav: estrella('g', g.id, titGrupo(g.id)), cu: () => filas(ps), ...o });
  const deLiga = (c, gs, cabe) => { const n = gs.reduce((s, x) => s + x[1].length, 0); return { k: 'L' + c.id, img: logo(c.k, 20), n: esc(c.n), s: MODO[c.m], s0: `${MODO[c.m]} · ${gs.length} grupos · ${pl(n, 'partido', 'partidos')}`, u: '#liga/' + c.id, cu: () => { const pocos = n <= 24 && (cabe(n), true); return gs.map(([g, ps]) => plegable(deGrupo(c, g, ps, { nv: 3, img: '', n: esc(g.n), s: '', s0: pl(ps.length, 'partido', 'partidos'), cl: 'gr' }), pocos || cabe(ps.length))).join(''); } }; };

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
  // Selector de día: el anterior y el siguiente con partidos y, al tocar la fecha, todos los de la temporada
  const diaCorto = x => `${fecha(x, { weekday: 'short' })} ${x.slice(4)}/${x.slice(2, 4)}`; let DIA = '';
  function selector(d) {
    const ds = Object.keys(IX.dias).filter(x => IX.dias[x]).sort(), fl = (x, i, t) => x ? `<a class="fl" href="#partidos/${x}" aria-label="${t}: ${larga(x).toLowerCase()}">${ico(i)}</a>` : `<span class="fl">${ico(i)}</span>`;
    return `<nav class="fec" aria-label="Días">${fl(ds.filter(x => x < d).pop(), 'izq', 'Día anterior')}<details class="cal"><summary>${ico('calendario')}<b>${diaCorto(d)}</b></summary><div class="dias"></div></details>${fl(ds.find(x => x > d), 'der', 'Día siguiente')}</nav>`;
  }
  function dias() {
    const hoy = ahora().d; let mes = ''; return [...new Set([...Object.keys(IX.dias).filter(x => IX.dias[x]), DIA, hoy])].sort().map(x => { const t = mes !== x.slice(0, 4); mes = x.slice(0, 4); return `${t ? `<p class="ti">${may(fecha(x, { month: 'long', year: 'numeric' }))}</p>` : ''}<a href="#partidos/${x}"${x === DIA ? ' aria-current="date"' : ''} class="${x === hoy ? 'hoy' : ''}"><b>${x === hoy ? 'Hoy, ' : ''}${diaCorto(x)}</b><span>${IX.dias[x] ? pl(IX.dias[x], 'partido', 'partidos') : 'Sin partidos'}</span></a>`; }).join('');
  }
  async function vPartidos(d) {
    const R = RUTA, hoy = ahora().d, auto = !/^\d{6}$/.test(d || ''); if (auto) d = diaInicial(); if (P.ver === 'vivo' && d !== hoy) P.ver = 'todos'; DIA = d;
    const otro = auto && d !== hoy ? cerca(hoy)[d < hoy ? 1 : 0] : '', porG = IX.dias[d] ? (await pide(`s/${lunes(d)}.json`))[d] || {} : {};
    const pasa = m => { if (P.ver === 'todos') return true; const s = estado(m); return P.ver === 'fin' ? s.fin : P.ver === 'vivo' ? s.juego || posible(m) : !s.fin && !s.paso && !s.juego; }; let n = 0; const mios = [], sigo = [];
    const bloques = IX.ligas.map(c => {
      if ((P.cat && c.k !== P.cat) || !deModo(c)) return ''; const gs = [];
      for (const g of c.g) { const ps = (porG[g.id] || []).map(m => deSemana(g.id, d, m)).filter(pasa).sort(orden), e = ps.filter(m => P.e.includes(m.l) || P.e.includes(m.v)); if (!ps.length) continue; n += ps.length; if (e.length) mios.push([g.id, e]); if (P.g.includes(g.id)) sigo.push([c, [[g, ps]]]); else gs.push([g, ps]); }
      return gs.length ? [c, gs] : '';
    }).filter(Boolean), [des, D, mio] = await destaca(mios, sigo[0] || bloques[0]).catch(() => []); if (R !== RUTA) return;
    // Se abren las primeras ligas, hasta unos sesenta partidos. Las demás se despliegan al tocarlas
    let cupo = 60; const cabe = k => { const si = cupo > 0; if (si) cupo -= k; return si; }; LAZY.clear();
    const lista = sigo.map(([c, [[g, ps]]]) => plegable(deGrupo(c, g, ps, { cl: 'sigo' }), true)).join('') + bloques.map(([c, gs]) => gs.length === 1 ? plegable(deGrupo(c, ...gs[0]), cabe(gs[0][1].length)) : plegable(deLiga(c, gs, cabe), cupo > 0)).join(''), hero = () => escena(des, D, { uno: 1, mio });
    DEST = () => { $('.port .pt1').outerHTML = hero(); };
    const vacio = P.ver === 'vivo' ? ['Ningún partido en juego', 'Aquí salen los partidos mientras se juegan. Los demás del día están en «Todos».'] : IX.dias[d] ? ['Ningún partido con estos filtros', 'Cambia el estado, la categoría o la modalidad para ver el resto de partidos de este día.'] : ['Sin partidos este día', 'Elige otro día con las flechas o tocando la fecha.'];
    pinta(`<h1 class="oc">Partidos del ${larga(d).toLowerCase()}</h1>${des ? `<div class="port">${hero()}</div>` : ''}<section class="bl dia">
      <div class="ctl"><div class="filtros">${seg('ver', P.ver, [['todos', 'Todos'], ...(SRV ? [['vivo', 'En directo']] : []), ['fin', 'Finalizados'], ['prox', 'Próximos']], 'Estado')}${desp('modo', 'Modalidad', [[0, 'Todas las modalidades'], ...MODOS], P.modo)}</div>${selector(d)}</div>
      ${otro ? `<a class="hoyno" href="#partidos/${otro}"><span>Hoy no se juega. Estos son los ${d < hoy ? 'últimos' : 'próximos'} partidos.</span><b>${d < hoy ? 'Próximos' : 'Últimos'}: ${corta(otro)}${ico('der')}</b></a>` : ''}
      <p class="info"><span>${pl(n, 'partido', 'partidos')}</span><a class="act${viejo() ? ' viejo' : ''}" href="#datos">Actualizado ${cuando()}</a></p>
      ${mios.length ? `<section class="lig mio"><h2 class="tira"><i class="hu">${ESTR}</i><b>Mis equipos</b></h2>${mios.map(([g, ps]) => `<h3 class="ti"><a href="#liga/${GR[g].liga.id}/${g}">${esc(titGrupo(g))}</a></h3>${filas(ps)}`).join('')}</section>` : ''}
      ${lista || `<div class="aviso"><h2>${vacio[0]}</h2><p>${vacio[1]}</p></div>`}</section>${pie()}`);
  }
  document.addEventListener('toggle', e => {      // Al abrirlo, la página sube lo justo para que la lista quepa en la pantalla
    const d = e.target; if (!d.matches?.('.cal') || !d.open) return; const c = $('.dias', d); c.innerHTML ||= dias(); const { top, bottom } = d.getBoundingClientRect(), hueco = innerHeight - bottom - 14, sube = Math.max(0, Math.min(330 - hueco, top - 56));
    if (sube) scrollBy({ top: sube, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); c.style.maxHeight = Math.max(200, Math.min(440, hueco + sube)) + 'px'; const x = $('[aria-current]', c); c.scrollTop = x.offsetTop - (c.clientHeight - x.offsetHeight) / 2;
  }, true);

  // ───────── Ligas: todas las categorías o, con una elegida en la barra, solo las suyas
  function vLigas() {
    const cs = IX.categorias.filter(([k]) => !P.cat || k === P.cat).map(([k, n]) => [k, n, deCat(k)]).filter(x => x[2].length), ls = l => `<ul class="ls">${l.map(c => `<li><a href="#liga/${c.id}">${logo(c.k, 22)}<span><b>${esc(c.n)}</b><small>${MODO[c.m]} · ${pl(c.g.length, 'grupo', 'grupos')} · ${pl(c.g.reduce((s, g) => s + g.e, 0), 'equipo', 'equipos')}</small></span>${ico('der')}</a></li>`).join('')}</ul>`, todo = cs.flatMap(x => x[2]), gs = new Set(todo.flatMap(c => c.g.map(g => g.id)));
    const cab = (k, n) => `${logo(k, 24)}<b>${n}</b>`, uno = l => LOGO[l[0].k] && l.length === 1;
    pinta(`<section class="bl"><header class="tt"><h1>${P.cat ? nomCat(P.cat) : 'Categorías y ligas'}</h1><p>${pl(todo.length, 'competición', 'competiciones')}, ${pl(gs.size, 'grupo', 'grupos')} y ${pl(Object.values(EQ).filter(e => e[2].some(g => gs.has(g))).length, 'equipo', 'equipos')} en la temporada ${IX.temporada}</p></header><div class="filtros">${seg('modo', P.modo, [[0, 'Todas'], ...MODOS], 'Modalidad')}</div>
      ${!cs.length ? '<div class="aviso"><h2>Ninguna liga con estos filtros</h2><p>Elige otra modalidad u otra categoría.</p></div>' : P.cat || ANCHO.matches ? `<div class="cats">${cs.map(([k, n, l]) => `<section class="lig"><h2 class="tira cat">${cab(k, n)}</h2>${ls(l)}</section>`).join('')}</div>` : `<div class="arb">${cs.map(([k, n, l]) => uno(l) ? `<a class="cat" href="#liga/${l[0].id}">${cab(k, n)}${ico('der')}</a>` : `<details class="ct" name="cat"><summary class="cat">${cab(k, n)}<small>${l.length}</small>${ico('abajo')}</summary>${ls(l)}</details>`).join('')}</div>`}</section>${pie()}`, P.cat ? 'Ligas · ' + nomCat(P.cat) : 'Ligas');
  }

  // ───────── Clasificación. La total es la de la RFFM; en casa y fuera se calcula con los partidos
  const FORMA = (ps, i) => ps.filter(m => m.gl != null && (m.l === i || m.v === i)).sort(orden).slice(-5).map(m => { const r = signo(m.gl, m.gv, m.l === i); return `<a href="#partido/${m.g}/${m.id}" class="r ${r[0]}" title="${esc(`${r[2]}: ${corta1(m.l, m.g)} ${m.gl}-${m.gv} ${corta1(m.v, m.g)}`)}">${r[1]}</a>`; }).join('');
  const zona = n => 'z' + (/^playoff/i.test(n) ? 2 : /^(ascenso|$)/i.test(n) ? 1 : /^descenso/i.test(n) ? 4 : 3), dg = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  let LADO = 'total';
  // yo: equipos que se resaltan. mini: solo esas filas de la clasificación total, para los resúmenes
  function tabla(D, g, yo = [], mini) {
    if (!D.t.length) return aviso('Sin clasificación', GR[g].liga.copa ? 'Esta competición se juega por eliminatorias.' : 'La RFFM no publica la clasificación de este grupo.');
    const lado = mini ? 'total' : LADO; let fs = D.t; if (lado !== 'total') {
      const c = Object.fromEntries(D.t.map(r => [r[0], [r[0], 0, 0, 0, 0, 0, 0, 0, -1, 0]])), casa = lado === 'casa';
      for (const m of D.ps) { const r = c[casa ? m.l : m.v]; if (m.gl == null || !r) continue; const a = casa ? m.gl : m.gv, b = casa ? m.gv : m.gl; r[1]++; r[a > b ? 2 : a < b ? 4 : 3]++; r[5] += a; r[6] += b; r[7] += a > b ? 3 : a === b ? 1 : 0; }
      fs = Object.values(c).sort((a, b) => b[7] - a[7] || (b[5] - b[6]) - (a[5] - a[6]) || b[5] - a[5]);
    }
    const z = lado === 'total' ? D.z : [], us = z.filter((_, i) => fs.some(r => r[8] === i)), s = lado === 'total' ? fs.filter(r => r[9]) : [];
    const t = `<table><thead><tr><th scope="col"><span class="oc">Puesto</span>#</th><th scope="col" class="iz">Equipo</th>${[['PJ', 'Partidos jugados'], ['G', 'Ganados', 'ge'], ['E', 'Empatados', 'ge'], ['P', 'Perdidos', 'ge'], ['Goles', 'Goles a favor y en contra', 'an gg'], ['DG', 'Diferencia de goles', 'w'], ['Pts', 'Puntos', 'pt']].map(([a, b, c]) => `<th scope="col"${c ? ` class="${c}"` : ''}><abbr title="${b}">${a}</abbr></th>`).join('')}<th scope="col" class="an fo">Últimos 5</th></tr></thead><tbody>${fs.map((r, i) => mini && (i < mini[0] || i >= mini[1]) ? '' : `<tr${yo.includes(r[0]) ? ' class="yo"' : ''}><td class="ps0"><i${z[r[8]] ? ` class="${zona(z[r[8]][0])}" title="${esc(z[r[8]][0] || 'Ascenso')}"` : ''}>${i + 1}.</i></td><th scope="row"><a href="#equipo/${r[0]}/resumen/${g}">${escudo(r[0], 20)}${nom(r[0], g)}</a></th><td>${r[1]}</td>${r.slice(2, 5).map(v => `<td class="ge">${v}</td>`).join('')}<td class="an">${r[5]}:${r[6]}</td><td>${dg(r[5] - r[6])}</td><td class="pt">${r[7]}</td><td class="an fo"><span>${FORMA(lado === 'total' ? D.ps : D.ps.filter(m => (lado === 'casa' ? m.l : m.v) === r[0]), r[0])}</span></td></tr>`).join('')}</tbody></table>`;
    return mini ? t : `<section class="bl tb">${seg('lado', LADO, [['total', 'Total'], ['casa', 'Casa'], ['fuera', 'Fuera']], 'Partidos que cuentan', 'sg3')}${t}</section>
      ${us.length ? `<ul class="ley">${us.map(x => `<li><i class="${zona(x[0])}"></i>${esc(x[0] || 'Ascenso')}</li>`).join('')}</ul>` : ''}${s.length ? `<p class="nota">Con sanción de puntos: ${s.map(r => `${esc(corta1(r[0], g))} (${r[9] > 0 ? '−' : '+'}${Math.abs(r[9])})`).join(', ')}.</p>` : ''}${lado === 'total' ? '' : '<p class="nota">Calculada con los resultados de la liga. La clasificación oficial es la total.</p>'}`;
  }
  // Jornadas: jugadas (de la última a la primera) o por jugar (de la primera a la última). Se ordenan por su partido de en medio, así uno aplazado no las descoloca
  const TOPE = { n: 0 }, vacio = fin => fin ? aviso('Todavía no hay resultados', 'Aparecerán aquí cuando la RFFM los publique.') : aviso('No quedan partidos por jugar', 'Los que ya se han jugado están en «Resultados».');
  function porJornadas(ps, fin) {
    const js = new Map(); ps.filter(m => !!estado(m).fin === fin).forEach(m => js.has(m.j) ? js.get(m.j).push(m) : js.set(m.j, [m])); const l = [...js].map(([j, a]) => [j, a.sort(orden)]), medio = a => a[a.length >> 1];
    return l.sort((a, b) => fin ? orden(medio(b[1]), medio(a[1])) : orden(medio(a[1]), medio(b[1])));
  }
  const jornada = ([j, a]) => ti(esc(jor(j, a[0].g)), tramo(a)) + filas(a, { fecha: 1 });
  function jornadas(ps, fin) {
    const l = porJornadas(ps, fin), k = TOPE.n || 4; if (!l.length) return vacio(fin);
    return `<section class="bl">${l.slice(0, k).map(jornada).join('')}${l.length > k ? `<button type="button" class="ver" data-a="mas"><span>Ver más jornadas (${l.length - k})</span>${ico('abajo')}</button>` : ''}</section>`;
  }
  const error = (e, u, [que, donde, abrir]) => {
    if (e instanceof SinServidor) return aviso(`${que} en la web de la RFFM`, `Los nombres de los jugadores no se guardan en esta app. Los tienes todos en ${donde}.`, fuera(abrir, u, 'btn p'));
    const red = e.message === 'No hay conexión', otra = '<button type="button" class="btn p" data-a="otra">Reintentar</button>'; return aviso(red ? e.message : 'La RFFM no responde ahora mismo', red ? 'Comprueba tu conexión a internet y vuelve a intentarlo.' : 'Los nombres se leen de su web en el momento y esta vez no ha contestado. Prueba otra vez en un minuto.', red ? otra : otra + fuera(abrir, u, 'btn'));
  };

  async function vLiga(id, g, tab = 'resumen') {
    const c = LI[id]; if (!c) return nada(); g = c.g.some(x => x.id === g) ? g : c.g.find(x => P.g.includes(x.id))?.id || c.g[0].id; const R = RUTA, D = await grupo(g), G = GR[g], b = `#liga/${id}/${g}/`; let h = ''; if (R !== RUTA) return;
    const l = [['resumen', 'Resumen'], ['resultados', 'Resultados'], ['calendario', 'Calendario'], ...(c.copa && !D.t.length ? [] : [['clasificacion', 'Clasificación']]), ['goleadores', 'Goleadores'], ['equipos', 'Equipos']]; if (!l.some(x => x[0] === tab)) tab = 'resumen';
    if (tab === 'resumen') { const a = porJornadas(D.ps, true)[0], s = porJornadas(D.ps, false)[0]; h = (a ? bloque('Últimos resultados', jornada(a), ver('Ver más resultados', b + 'resultados')) : '') + (s ? bloque('Próximos partidos', jornada(s), ver('Ver más partidos', b + 'calendario')) : '') + (D.t.length ? bloque('Clasificación', tabla(D, g, P.e, [0, 5]), ver('Ver la clasificación completa', b + 'clasificacion')) : '') || vacio(true); }
    else if (tab === 'resultados') h = jornadas(D.ps, true); else if (tab === 'calendario') h = jornadas(D.ps, false); else if (tab === 'clasificacion') h = tabla(D, g, P.e);
    else if (tab === 'equipos') { const es = [...new Set([...D.t.map(r => r[0]), ...D.ps.flatMap(m => [m.l, m.v]), ...(D.e || [])])].sort((a, b) => corta1(a, g).localeCompare(corta1(b, g), 'es')); h = `<section class="bl"><ul class="eqs">${es.map(i => `<li><a href="#equipo/${i}/resumen/${g}">${escudo(i, 26)}<span>${esc(corta1(i, g))}</span>${ico('der')}</a></li>`).join('')}</ul></section>`; }
    else h = `<div id="vivo">${espera(8)}</div>`;
    const temp = IX.temporada.replace('-', '/');
    pinta(ficha1(c, logo(c.k, 56), esc(c.n), `<p>${c.g.length > 1 ? desp('grupo', 'Grupo', c.g.map(x => [x.id, x.n]), g, ` data-l="${id}" data-tab="${tab}"`) : G.n === 'Grupo único' ? '' : `<span>${esc(G.n)}</span>`}<span>${temp}</span></p>`, estrella('g', g, titGrupo(g)), pestanas(`#liga/${id}/${g}`, tab, l)) + `${h}${tab === 'goleadores' ? '' : fuente(oficial({ resultados: 'resultados-y-jornadas', clasificacion: 'clasificaciones' }[tab] || 'calendario', c, g))}${pie()}`, titGrupo(g));
    if (tab === 'goleadores') {
      const v = $('#vivo'), u = oficial('goleadores', c, g); let r; try { const { goles } = await rffm({ ver: 'goleadores', grupo: g, liga: id }); r = goles.length ? `<section class="bl tb"><table class="gol"><thead><tr><th scope="col">#</th><th scope="col" class="iz">Jugador</th><th scope="col" class="w"><abbr title="Partidos jugados">PJ</abbr></th><th scope="col" class="w"><abbr title="De penalti">Pen</abbr></th><th scope="col" class="pt">Goles</th></tr></thead><tbody>${goles.slice(0, 50).map((x, i) => `<tr><td class="ps0"><i>${i + 1}.</i></td><th scope="row"><a href="#equipo/${x.e}/plantilla/${g}">${escudo(x.e, 20)}<span>${esc(x.n)}<small>${esc(corta1(x.e, g))}</small></span></a></th><td>${x.pj}</td><td>${x.p}</td><td class="pt">${x.g}</td></tr>`).join('')}</tbody></table></section><p class="nota">Leído ahora de la RFFM. ${fuera('Comprobar en rffm.es', u)}</p>` : aviso('Sin goleadores', 'La RFFM no publica los goleadores de este grupo.'); } catch (e) { r = error(e, u, ['Goleadores', 'la página oficial de goleadores', 'Ver los goleadores']); }
      if (v.isConnected) v.innerHTML = r;
    }
  }

  // ───────── Equipo
  async function vEquipo(i, tab = 'resumen', g) {
    const e = EQ[i]; if (!e) return nada(); g = e[2].includes(g) ? g : principal(i); const R = RUTA, D = await grupo(g); if (R !== RUTA) return; const c = GR[g].liga, ps = D.ps.filter(m => m.l === i || m.v === i), pos = D.t.findIndex(r => r[0] === i), t = D.t[pos], b = `#equipo/${i}/`; let h = '';
    const l = [['resumen', 'Resumen'], ['resultados', 'Resultados'], ['calendario', 'Calendario'], ['clasificacion', 'Clasificación'], ['plantilla', 'Plantilla']]; if (!l.some(x => x[0] === tab)) tab = 'resumen';
    const de = fin => ps.filter(m => !!estado(m).fin === fin).sort((x, y) => fin ? orden(y, x) : orden(x, y)), lig = tira({ ...deGrupo(c, GR[g], []), k: '', cu: () => '' });
    if (tab === 'resumen') { const a = de(true).slice(0, 5), [s, ...q] = de(false).filter(m => !estado(m).paso), n = Math.max(0, Math.min(pos - 2, D.t.length - 5)); h = (s ? `<div class="port">${escena(s, D, { uno: 1, t: estado(s).juego ? 'En juego' : 'Próximo partido' })}</div>` : '') + (a.length ? bloque('Últimos resultados', filas(a, { fecha: 1, yo: i }), ver('Ver todos los resultados', `${b}resultados/${g}`)) : '') + (q.length ? bloque('Próximos partidos', filas(q.slice(0, 4), { fecha: 1, yo: i }), ver('Ver el calendario', `${b}calendario/${g}`)) : '') + (t ? bloque('Clasificación', tabla(D, g, [i], [n, n + 5]), ver('Ver la clasificación completa', `${b}clasificacion/${g}`)) : '') || vacio(true); }
    else if (tab === 'clasificacion') h = tabla(D, g, [i]); else if (tab === 'plantilla') h = `<div id="vivo">${espera(10)}</div>`;
    else { const a = de(tab === 'resultados'); h = a.length ? `<section class="bl">${lig}${filas(a, { fecha: 1, yo: i })}</section>` : vacio(tab === 'resultados'); }
    pinta(ficha1(c, escudo(i, 56), esc(corta1(i)), `<p>${e[2].length > 1 ? desp('comp', 'Competición', e[2].map(x => [x, titGrupo(x)]), g, ` data-e="${i}" data-tab="${tab}"`) : `<a href="#liga/${c.id}/${g}/clasificacion">${esc(titGrupo(g))}</a>`}</p>${t ? `<ul class="kpi"><li>Puesto: <b>${pos + 1}.º</b></li><li>Puntos: <b>${t[7]}</b></li><li>Goles: <b>${t[5]}:${t[6]}</b></li><li class="fo"><span class="oc">Últimos 5: </span>${FORMA(D.ps, i)}</li></ul>` : ''}`, estrella('e', i, corta1(i)), pestanas(`#equipo/${i}`, tab, l, '/' + g)) + `${h}${tab === 'plantilla' ? '' : fuente(ficha(i))}${pie()}`, corta1(i));
    if (tab === 'plantilla') {
      const v = $('#vivo'), u = ficha(i); let r;
      try {
        const [p, s] = await Promise.all([rffm({ ver: 'plantilla', equipo: i }), rffm({ ver: 'goleadores', grupo: g, liga: c.id }).catch(() => ({ goles: [] }))]), G = new Map(s.goles.filter(x => x.e === i).map(x => [x.id, x])), hay = G.size > 0;
        const lista = (t, a, f = x => `<span>${esc(x.n)}</span>`) => a.length ? `${ti(t, a.length, 2)}<ul class="pls">${a.map(x => `<li>${f(x)}</li>`).join('')}</ul>` : '';
        r = (p.jugadores.length ? '' : aviso('Plantilla sin publicar', 'La RFFM todavía no publica los jugadores de este equipo.')) + `<section class="bl">${lista('Jugadores', p.jugadores, x => { const y = G.get(x.id); return `<span>${esc(x.n)}</span>${y ? `<b>${pl(y.g, 'gol', 'goles')}</b>` : ''}`; })}${lista('Cuerpo técnico', p.tecnicos)}${lista('Auxiliares', p.auxiliares)}${lista('Delegados', p.delegados)}</section><p class="nota">Leído ahora de la ficha oficial${hay ? `. Los goles son los de ${esc(titGrupo(g))}` : ''}. ${fuera('Comprobar en rffm.es', u)}</p>`;
      } catch (x) { r = error(x, u, ['Plantilla', 'la ficha oficial del equipo', 'Ver la ficha oficial']); }
      if (v.isConnected) v.innerHTML = r;
    }
  }

  // ───────── Partido: la tarjeta y, debajo, resumen (con el acta), alineaciones, cara a cara y clasificación
  async function vPartido(g, id, tab = 'resumen') {
    if (!GR[g]) return nada(); const R = RUTA, D = await grupo(g), m = D.ps.find(x => x.id === id); if (R !== RUTA) return; if (!m) return nada(); const s = estado(m), c = GR[g].liga, hay = s.fin || s.juego || s.paso, u = 'https://www.rffm.es/acta-partido/' + id;
    const l = [['resumen', 'Resumen'], ...(SRV && hay ? [['alineaciones', 'Alineaciones']] : []), ['cara', 'Cara a cara'], ...(D.t.length ? [['clasificacion', 'Clasificación']] : [])]; if (!l.some(x => x[0] === tab)) tab = 'resumen';
    const ult = i => { const a = D.ps.filter(x => x.id !== id && x.gl != null && (x.l === i || x.v === i) && x.d <= m.d).sort(orden).slice(-5).reverse(); return a.length ? ti('Últimos partidos: ' + esc(corta1(i, m.g))) + filas(a, { fecha: 1, yo: i }) : ''; }, entre = D.ps.filter(x => x.id !== id && [x.l, x.v].includes(m.l) && [x.l, x.v].includes(m.v)), fa = [m.l, m.v].map(i => D.t.find(r => r[0] === i));
    const cmp = fa[0]?.[1] && fa[1]?.[1] ? `<section class="bl">${ti('Comparativa en la liga', '', 2)}<div class="cmp">${[['Puntos', 7], ['Partidos ganados', 2], ['Goles a favor', 5], ['Goles en contra', 6]].map(([n, k]) => { const [a, b] = [fa[0][k], fa[1][k]], x = Math.max(a, b) || 1; return `<div><b>${a}</b><span>${n}</span><b>${b}</b><i style="--p:${a / x * 100}%"></i><i style="--p:${b / x * 100}%"></i></div>`; }).join('')}</div></section>` : '';
    const dato = (i, t, v) => `<div><dt>${ico(i)}${t}</dt><dd>${v}</dd></div>`, conCampo = m.w && !m.w.includes('Campo por confirmar'), arbs = a => Object.entries(a.reduce((o, x) => ((o[x.c] ||= []).push(esc(x.n)), o), {})).map(([k, v]) => dato('silbato', esc(k === 'Árbitro asistente' ? v.length > 1 ? 'Asistentes' : 'Asistente' : k), v.join('<br>'))).join('');
    const info = (a = []) => `<section class="bl">${ti('Información del partido', '', 2)}<dl class="dat">${dato('reloj', 'Fecha', (m.d ? larga(m.d) : 'Por fijar') + (m.h ? `, ${m.h}` : ''))}${m.w ? dato('lugar', 'Campo', esc(m.w) + (conCampo ? fuera('Cómo llegar', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.w.replace(/ \d.*$| F7$/, '') + ', Madrid')}`) : '')) : ''}${arbs(a)}</dl></section>`;
    const conActa = hay && (tab === 'resumen' || tab === 'alineaciones'), sin = tab === 'resumen' ? info() : '', pon = A => tab === 'resumen' ? acta(A, u) + info(A.arbitros) : alineaciones(A, m, u);
    const h = tab === 'clasificacion' ? tabla(D, g, [m.l, m.v]) : tab === 'cara' ? cmp + (entre.length || ult(m.l) || ult(m.v) ? `<section class="bl">${entre.length ? ti('El otro partido entre los dos') + filas(entre, { fecha: 1 }) : ''}${ult(m.l)}${ult(m.v)}</section>` : cmp ? '' : aviso('Todavía no hay datos', 'Aparecerán cuando los dos equipos hayan jugado algún partido.')) : !conActa ? info() + cmp : ACTA.id === id ? pon(ACTA.A) : espera(8) + sin;
    pinta(`<header class="bl cab fi"><nav class="mi" aria-label="Dónde estás"><a href="#liga/${c.id}/${g}">${logo(c.k, 18)}<span>${esc(titGrupo(g))}</span></a><span class="jo">${esc(jor(m.j, m.g))}</span></nav><h1 class="oc">${esc(corta1(m.l, g))} - ${esc(corta1(m.v, g))}</h1>${escena(m, D)}${pestanas(`#partido/${g}/${id}`, tab, l)}</header><div id="vivo">${h}</div>${tab === 'alineaciones' ? '' : fuente(oficial('resultados-y-jornadas', c, g))}${pie()}`, `${corta1(m.l, g)} - ${corta1(m.v, g)}`);
    if (conActa) {
      const v = $('#vivo'); let r; try { const A = await rffm({ ver: 'acta', acta: id }, s.fin ? 240 : 60); ACTA = { id, A }; r = pon(A); } catch (x) { r = error(x, u, tab === 'resumen' ? ['Acta', 'el acta oficial del partido', 'Ver el acta oficial'] : ['Alineaciones', 'el acta oficial del partido', 'Ver el acta oficial']) + sin; }
      if (v.isConnected && v.innerHTML !== r) v.innerHTML = r;
    }
  }
  // El acta: qué pasó y en qué minuto, tanda de penaltis y alineaciones. El equipo de casa, a la izquierda; el de fuera, a la derecha
  const HECHO = { g: ['Gol', ''], p: ['Gol', 'de penalti'], pp: ['Gol', 'en propia puerta'], a: ['Tarjeta amarilla', ''], aa: ['Tarjeta roja', 'segunda amarilla'], r: ['Tarjeta roja', 'roja directa'], c: ['Cambio', ''] }, esGol = h => h.t === 'g' || h.t === 'p' || h.t === 'pp', lados = f => `<div class="ali">${[0, 1].map(l => `<ul${l ? ' class="v"' : ''}>${f(l)}</ul>`).join('')}</div>`;
  const signoDe = t => `${t === 'a' || t === 'r' || t === 'aa' ? `<i class="tj ${t}"></i>` : ico(t === 'c' ? 'cambio' : 'gol').replace('"i"', `"i${t === 'pp' ? ' pp' : ''}"`)}<span class="oc">${HECHO[t][0]}</span>`, min = h => h.m == null ? '' : `${h.m}’`;
  const leida = (A, u) => `<p class="nota">Leído ahora del acta oficial${A.cerrada ? '' : ', que el árbitro todavía no ha cerrado'}. ${fuera('Comprobar en rffm.es', u)}</p>`, vacia = A => !A.hechos.length && !A.equipos.some(e => e.jugadores.length), sinActa = u => aviso('Acta sin publicar', 'La RFFM todavía no ha publicado el acta de este partido.', fuera('Comprobar en rffm.es', u, 'btn'));
  function acta(A, u) {
    if (vacia(A)) return sinActa(u); const van = [0, 0], goles = A.hechos.filter(esGol), cuadra = A.gl == null || [0, 1].every(l => goles.filter(h => h.l === l).length === [A.gl, A.gv][l]);
    const cro = A.hechos.map(h => { if (esGol(h)) van[h.l]++; const d = h.s ? `por ${h.s.n}` : [HECHO[h.t][1], h.c].filter(Boolean).join(', '); return `<li${h.l ? ' class="v"' : ''}><b>${min(h)}</b><span class="ic">${signoDe(h.t)}${esGol(h) && cuadra ? `<b class="ml">${van.join(' - ')}</b>` : ''}</span><span class="qn"><b>${esc(h.n)}</b>${d ? ` <span>(${esc(d)})</span>` : ''}</span></li>`; }).join('');
    return `${cro ? `<section class="bl">${ti('Acta del partido', A.gl == null ? '' : `${A.gl} - ${A.gv}`, 2)}<ol class="cro">${cro}</ol>${A.penaltis ? `${ti('Tanda de penaltis', A.penaltis.r.join(' - '), 2)}${lados(l => A.penaltis.t.filter(x => x.l === l).map(x => `<li><b class="${x.ok ? 'en' : 'sa'}">${ico(x.ok ? 'si' : 'no')}<span class="oc">${x.ok ? 'Marcado' : 'Fallado'}</span></b><span>${esc(x.n)}</span></li>`).join(''))}` : ''}</section>` : ''}${goles.length && !cuadra || !goles.length && A.gl + A.gv > 0 ? '<p class="nota">El acta no dice quién marcó todos los goles.</p>' : ''}${leida(A, u)}`;
  }
  function alineaciones(A, m, u) {
    if (!A.equipos.some(e => e.jugadores.length)) return vacia(A) ? sinActa(u) : aviso('Sin alineaciones', 'El acta de este partido no trae los jugadores.', fuera('Comprobar en rffm.es', u, 'btn')); const DE_ = new Map(); A.hechos.forEach(h => { for (const [id, x] of [[h.id, h], ...(h.s ? [[h.s.id, { ...h, t: 'sale' }]] : [])]) DE_.set(id, [...(DE_.get(id) || []), x]); });
    const marca = h => h.t === 'c' || h.t === 'sale' ? `<em class="${h.t === 'c' ? 'en' : 'sa'}">${ico(h.t === 'c' ? 'entra' : 'sale')}<span class="oc">${h.t === 'c' ? 'Entra' : 'Sale'} en el </span>${min(h)}</em>` : `<em>${signoDe(h.t)}</em>`;
    const jug = x => `<li><b>${x.d ?? ''}</b><span>${esc(x.n)}${x.p ? ' <abbr title="Portero/a">(P)</abbr>' : ''}${x.c ? ' <abbr title="Capitán/a">(C)</abbr>' : ''}${(DE_.get(x.id) || []).map(marca).join('')}</span></li>`, parte = (t, f, g) => A.equipos.some(e => f(e).length) ? `${ti(t, '', 2)}${lados(l => f(A.equipos[l]).map(g).join(''))}` : '';
    return `<section class="bl"><div class="ali eqa">${[m.l, m.v].map((i, l) => `<p${l ? ' class="v"' : ''}>${escudo(i, 26)}<span>${esc(corta1(i, m.g))}${A.equipos[l].sistema ? `<small>${esc(A.equipos[l].sistema)}</small>` : ''}</span></p>`).join('')}</div>${parte('Titulares', e => e.jugadores.filter(x => x.t), jug)}${parte('Suplentes', e => e.jugadores.filter(x => !x.t), jug)}${parte('Cuerpo técnico', e => e.tecnicos, x => `<li><span>${esc(x.n)}<small>${esc(x.c)}</small></span></li>`)}</section>${leida(A, u)}`;
  }

  // ───────── Favoritos
  async function vFavoritos() {
    const R = RUTA, es = await Promise.all(P.e.map(async i => { const g = principal(i), ps = (await grupo(g)).ps.filter(m => m.l === i || m.v === i).sort(orden), a = [ps.filter(m => m.gl != null).pop(), ps.find(m => m.gl == null && m.d >= ahora().d)].filter(Boolean); return tira({ nv: 3, img: escudo(i, 22), n: esc(corta1(i)), s: esc(titGrupo(g)), u: `#equipo/${i}/resumen/${g}`, fav: estrella('e', i, corta1(i)), cu: () => a.length ? filas(a, { fecha: 1, yo: i }) : '<p class="aviso">Sin partidos.</p>' }); }));
    const gs = await Promise.all(P.g.map(async g => { const D = await grupo(g), c = GR[g].liga; return tira({ ...deGrupo(c, GR[g], []), k: '', nv: 3, cu: () => D.t.length ? tabla(D, g, P.e, [0, 5]) : filas(porJornadas(D.ps, true)[0]?.[1] || [], { fecha: 1 }) }); }));
    if (R !== RUTA) return; pinta(es.length || gs.length ? `<h1 class="oc">Favoritos</h1><p class="masq"><button type="button" class="btn" data-a="buscar">${ico('lupa')}Buscar equipo o liga</button></p>${es.length ? bloque('Mis equipos', es.join('')) : ''}${gs.length ? bloque('Mis ligas', gs.join('')) : ''}<p class="nota">Se guardan solo en este dispositivo.</p>${pie()}` : `<h1 class="oc">Favoritos</h1>${aviso(ico('estrella') + 'Aún no sigues nada', 'Toca la estrella de un equipo o de una liga. Lo tendrás aquí, y sus partidos saldrán los primeros cada día.', '<button type="button" class="btn p" data-a="buscar">Buscar tu equipo</button><a class="btn" href="#ligas">Ver las ligas</a>')}${pie()}`, 'Favoritos');
  }

  // ───────── De dónde salen los datos
  function vDatos() {
    const tot = Object.values(IX.dias).reduce((a, b) => a + b, 0), txt = (t, p) => `<h2 class="th">${t}</h2><p>${p}</p>`;
    pinta(`<section class="bl txt"><header class="tt"><h1>Sobre los datos y tu privacidad</h1></header><dl class="nums">${[['Ligas', IX.ligas.length], ['Grupos', IX.ligas.reduce((n, c) => n + c.g.length, 0)], ['Equipos', Object.keys(EQ).length], ['Partidos', tot]].map(([n, v]) => `<div><dt>${n}</dt><dd>${nf.format(v)}</dd></div>`).join('')}</dl>
      ${txt('De dónde salen', `Las categorías, las ligas, los equipos, los calendarios, los resultados y las clasificaciones se leen de ${fuera('rffm.es', 'https://www.rffm.es')}, la web de la Real Federación de Fútbol de Madrid. Si algo no coincide, vale lo que diga la RFFM: en cada liga, equipo y partido hay un enlace para comprobarlo.`)}
      ${txt('Cuándo se actualizan', `La última lectura es de ${cuando().replace(', ', ' a las ')}. Todo se revisa cada madrugada. Los fines de semana se buscan resultados nuevos durante todo el día y, entre semana, por la tarde y la noche.`)}
      ${txt('Nombres de jugadores', 'Las plantillas, las actas y los goleadores no se guardan en la app. Se leen de rffm.es cuando los abres, la respuesta se reutiliza unas horas como mucho y solo se enseña lo que publica la RFFM sobre el partido: nombre, dorsal, goles, tarjetas y cambios. Sin fotos, teléfonos ni direcciones. Cuando esa conexión no está disponible, tienes el enlace a la página oficial.')}
      ${txt('Tu privacidad', 'No hay que registrarse, no hay publicidad y la app no usa cookies. Los equipos y las ligas que sigues se guardan solo en este dispositivo.')}
      ${txt('App independiente', 'Live Score Madrid no es una app oficial ni tiene relación con la RFFM o la RFEF. Los escudos son de sus clubes y federaciones, y aquí solo sirven para identificarlos.')}</section>${pie()}`, 'Sobre los datos');
  }
  const nada = () => pinta('<h1 class="oc">Página no encontrada</h1>' + aviso('Esta página ya no existe', 'Puede que la RFFM haya cambiado o retirado esta competición.', '<a class="btn p" href="#partidos">Ver los partidos</a><a class="btn" href="#ligas">Ver las ligas</a>') + pie());

  // ───────── Buscador
  const AYUDA = '<p class="aviso">Escribe parte del nombre. Puedes añadir la categoría: «moscardó juvenil».</p>'; let BUS; function buscar() {
    BUS ||= [...IX.ligas.map(c => ({ t: llano(`${c.n} ${MODO[c.m]} ${nomCat(c.k)}`), n: c.n, s: `${MODO[c.m]} · ${pl(c.g.length, 'grupo', 'grupos')}`, u: `#liga/${c.id}`, i: () => logo(c.k, 26), o: 0 })), ...Object.entries(EQ).map(([i, e]) => { const g = principal(i); return { t: llano(`${corta1(i)} ${e[0]} ${titGrupo(g)}`).replace(/\./g, ''), n: corta1(i), s: titGrupo(g), u: `#equipo/${i}/resumen/${g}`, i: () => escudo(i, 26), f: () => estrella('e', i, corta1(i)), o: GR[g].i }; })];
    dlg.innerHTML = `<form method="dialog"><label>${ico('lupa')}<input type="search" id="q" placeholder="Equipo, club o liga" autocomplete="off" aria-label="Buscar equipo, club o liga"></label><button class="btn">Cerrar</button></form><div id="res" aria-live="polite">${AYUDA}</div>`; dlg.showModal(); $('#q').focus();
  }
  dlg.addEventListener('input', e => {
    const ws = llano(e.target.value).replace(/\./g, '').split(/\s+/).filter(Boolean), r = ws.length && ws.join('').length > 1 ? BUS.filter(x => ws.every(w => x.t.includes(w))).sort((a, b) => a.o - b.o) : [], v = r.slice(0, 40), parte = (t, a) => a.length ? `${ti(t, '', 2)}<ul class="ls">${a.map(x => `<li><a href="${x.u}">${x.i()}<span><b>${esc(x.n)}</b><small>${esc(x.s)}</small></span></a>${x.f ? x.f() : ''}</li>`).join('')}</ul>` : '';
    $('#res').innerHTML = r.length ? `${parte('Ligas', v.filter(x => !x.f))}${parte('Equipos', v.filter(x => x.f))}${r.length > 40 ? `<p class="nota">Hay ${nf.format(r.length - 40)} más. Escribe algo más para afinar.</p>` : ''}` : ws.join('').length > 1 ? '<p class="aviso">Nada con ese nombre. Prueba con una sola palabra.</p>' : AYUDA;
  });
  dlg.addEventListener('submit', e => { if (e.submitter && !e.submitter.matches(':focus')) { e.preventDefault(); const a = $('#res a'); if (a) { location.hash = a.hash; dlg.close(); } } });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('a')) dlg.close(); });

  // ───────── Acciones y rutas
  document.addEventListener('click', e => {
    const cal = $('.cal[open]'); if (cal && !cal.contains(e.target)) cal.open = false; if (e.target.matches('.salta')) { e.preventDefault(); return main.focus(); }
    const mi = e.target.closest('a[data-cat]'); if (mi) { P.cat = mi.dataset.cat; P.modo = +mi.dataset.modo; guarda(); } const b = e.target.closest('button[data-a]'); if (!b) return e.target.closest('a') ? 0 : $('.pli', e.target.closest('.tira') || document.createElement('i'))?.click(); const { a, id, t } = b.dataset;
    if (a === 'buscar') return buscar();
    if (a === 'atras') return paso > 0 ? history.back() : void (location.hash = { liga: '#ligas', equipo: `#liga/${GR[RUTA[3]]?.liga.id || GR[EQ[RUTA[1]]?.[2][0]]?.liga.id}`, partido: `#liga/${GR[RUTA[1]]?.liga.id}/${RUTA[1]}` }[RUTA[0]] || '#partidos');
    if (a === 'fav') { const l = P[t], k = l.indexOf(id), s = k < 0; s ? l.push(id) : l.splice(k, 1); guarda(); $$(`.fav[data-id="${id}"]`).forEach(x => { x.setAttribute('aria-pressed', s); x.setAttribute('aria-label', x.getAttribute('aria-label').replace(/^\S+/, sigue(s))); }); marco(); return RUTA[0] === 'favoritos' && ruta(0); }
    if (a === 'pliega') { const s = b.closest('[data-k]'), { k } = s.dataset, ab = b.getAttribute('aria-expanded') !== 'true'; ABI.set(k, ab); s.outerHTML = LAZY.get(k)(ab); $(`[data-k="${k}"] .pli`).focus({ preventScroll: true }); return marcadores(); }
    if (a === 'modo') { P.modo = +id; guarda(); } else if (a === 'ver') { P.ver = id; guarda(); if (id === 'vivo' && DIA !== ahora().d) return void (location.hash = '#partidos/' + ahora().d); } else if (a === 'lado') LADO = id; else if (a === 'mas') TOPE.n = 99; else if (a === 'cat') return eligeCat(id);
    const foco = `main button[data-a="${a}"]${id ? `[data-id="${id}"]` : ''}`; ruta(0).then(() => $(foco)?.focus({ preventScroll: true }));
  });
  function eligeCat(k) { P.cat = k; guarda(); if (RUTA[0] === 'partidos' || RUTA[0] === 'ligas') ruta(0).then(() => scrollTo(0, 0)); else location.hash = '#partidos'; }
  document.addEventListener('keydown', e => { const c = $('.cal[open]'); if (e.key === 'Escape' && c) { c.open = false; $('summary', c).focus(); } });
  document.addEventListener('change', e => {
    const s = e.target, { a } = s.dataset; if (!a) return; if (a === 'cat') eligeCat(s.value);
    if (a === 'modo') { P.modo = +s.value; guarda(); ruta(0).then(() => $('select[data-a=modo]')?.focus({ preventScroll: true })); }
    if (a === 'grupo') cambia(`#liga/${s.dataset.l}/${s.value}/${s.dataset.tab}`); if (a === 'comp') cambia(`#equipo/${s.dataset.e}/${s.dataset.tab}/${s.value}`);
  });
  ANCHO.addEventListener('change', () => { if (RUTA.length) ruta(0); });
  // Volver atrás sale de la liga, del equipo o del partido de una vez: cambiar de apartado o de grupo no cuenta como paso. Al volver se recupera la altura de la lista
  let turno = 0, paso = history.state?.n || 0, mismo = false; const ALTO = {}, cambia = u => { mismo = location.hash !== u; location.replace(u); }, pagina = r => r.slice(0, r[0] === 'partido' ? 3 : 2).join(); history.scrollRestoration = 'manual';
  document.addEventListener('click', e => { const a = e.target.closest('.pes a, .ver'); if (a?.hash && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); cambia(a.hash); if (a.matches('.ver')) scrollTo(0, 0); } });
  function anda() {
    const n = history.state?.n, vuelve = n != null && n < paso; ALTO[paso] = visual; if (n == null) history.replaceState({ n: mismo ? paso : ++paso }, ''); else paso = n; mismo = false; ruta(1, vuelve ? ALTO[paso] : 0);
  }
  let visual = 0; addEventListener('scroll', () => { visual = scrollY; }, { passive: true });
  async function ruta(nueva = 1, alto = 0) {
    const antes = pagina(RUTA), n = ++turno; RUTA = (location.hash.slice(1) || 'partidos').split('/'); const [v, a, b, c] = RUTA, F = { partidos: vPartidos, ligas: vLigas, liga: vLiga, equipo: vEquipo, partido: vPartido, favoritos: vFavoritos, datos: vDatos }[v], otra = nueva && pagina(RUTA) !== antes;
    IRA = otra ? alto : null; if (nueva) TOPE.n = 0; DEST = () => ruta(0); marco(); main.classList.toggle('nv', !!otra);
    try { await (F ? F(a, b, c) : nada()); } catch (e) { console.error(e); if (n === turno) pinta(aviso('No se han podido cargar los datos', 'Comprueba la conexión y vuelve a intentarlo.', '<button type="button" class="btn p" data-a="otra">Reintentar</button>')); }
    if (otra && n === turno && alto && Math.abs(scrollY - PUESTO) < 2) scrollTo(0, alto);      // Al volver, otra vez con la página completa, si no se ha movido ya
  }
  (async () => {
    // Si GitHub Pages no contesta, sirve la copia que se publicó con la app
    const abre = () => Promise.all([pide('indice.json'), pide('equipos.json')]), tope = () => new Promise((_, no) => setTimeout(no, 8000));
    try { [IX, EQ] = await (SITIO === AQUI ? abre() : Promise.race([abre(), tope()]).catch(() => { DATOS = AQUI; cache.clear(); return abre(); })); } catch { main.innerHTML = aviso('No se han podido cargar los datos', 'Comprueba la conexión y vuelve a abrir la app.'); return; }
    let i = 0; for (const c of IX.ligas) { LI[c.id] = c; for (const g of c.g) GR[g.id] = { ...g, liga: c, i: ++i }; } for (const e in EQ) for (const g of EQ[e][2]) (DE[g] ||= []).push(e); if (P.ver === 'vivo') P.ver = 'todos'; if (P.cat && !IX.categorias.some(x => x[0] === P.cat)) P.cat = '';
    P.g = P.g.filter(g => GR[g]); P.e = P.e.filter(e => EQ[e]); if (history.state?.n == null) history.replaceState({ n: 0 }, ''); addEventListener('hashchange', anda); ruta();
  })();
})();
