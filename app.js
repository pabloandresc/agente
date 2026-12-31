// La pantalla del agente. No tiene datos: los pide a tu Google con la clave de este dispositivo, que se crea sola al conectarlo.
// El código que da la PC es base64url de {u: dirección del agente, k: clave pública de avisos, c: código de un solo uso}.
const VERSION = '2.23.13', VOZ = '11';                         // VOZ cambia solo si se vuelven a grabar las frases fijas
const $ = i => document.getElementById(i), cuerpo = $('cuerpo');
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** el('div', 'clase', hijo, hijo…): los textos entran siempre como texto, nunca como HTML. */
function el(tag, cls, ...hijos) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...hijos.filter(x => x != null && x !== '')); return e; }
function boton(txt, cls, f) { const b = el('button', cls, txt); b.onclick = () => f(b); return b; }
const memo = { leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, poner(k, v) { localStorage.setItem(k, JSON.stringify(v)); } };
const con = () => { const c = memo.leer('conexion'); return c && c.clave ? c : null; };
const plata = n => '$ ' + Math.round(n).toLocaleString('es-AR');
const cuando = ms => new Date(ms).toLocaleString('es-AR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

function leerCodigo(s) {
  try {
    const d = JSON.parse(new TextDecoder().decode(deB64u(String(s).replace(/\s+/g, ''))));
    return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(d.u) && d.k && d.c ? d : null;
  } catch (e) { return null; }
}
/** Pregunta a Google. text/plain para que el navegador no mande una consulta previa, que Apps Script no contesta. */
async function pedir(u, q) {
  let r;
  try {
    const x = await fetch(u, { method: 'POST', body: JSON.stringify(q), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', redirect: 'follow' });
    r = await x.json();
  } catch (e) { throw new Error(navigator.onLine === false ? 'no tenés internet' : 'Google no contestó, probá de nuevo'); }
  if (r.fuera) { desconectar(); throw new Error(r.error); }
  if (r.error) throw new Error(r.error);
  return r.r;
}
function llamar(f, ...a) { const c = con(); return c ? pedir(c.u, { k: c.clave, f, a }) : Promise.reject(new Error('Este dispositivo no está conectado.')); }
function desconectar() { ['conexion', 'datos', 'alta', 'charlaDia', 'reloj', 'quitadas', 'colaTiempo', 'ratosDichos', 'ratosNada', 'otrosDichos', 'uso', 'prender'].forEach(k => localStorage.removeItem(k)); Cara.olvidar(); caches.delete(CAJA_VOZ); fijas.cargando = fijas.indice = null; Object.keys(mios).forEach(k => delete mios[k]); arrancar(); }

// ---------------------------------------------------------------- conectar
let pantalla = '', turno = 0;
async function arrancar() {
  $('hoy').textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('menu').hidden = $('isa').hidden = !con();
  if (con()) return inicio();
  pantalla = 'conectar';
  const c = el('div', 'c'); cuerpo.replaceChildren(c);
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    c.append(el('b', '', 'Un paso antes: ponela en la pantalla de inicio'),
      el('div', 'l', 'Tocá Compartir → Agregar a pantalla de inicio. Después abrila desde el ícono nuevo: recién ahí el iPhone deja activar los avisos.'));
    return;
  }
  const t = el('textarea'), e = el('div', 's'); t.rows = 3; t.placeholder = 'Pegá acá el código';
  c.append(el('b', '', 'Conectar este dispositivo'), el('div', 'l', 'En la app de la PC entrá a 📱 Dispositivos, tocá «Conectar uno nuevo», copiá el código y pegalo acá. Sirve una sola vez.'),
    t, boton('🔔 Conectar y activar avisos', 'm', b => conectar(b, t, e)), e);
}
function nombre() {
  const u = navigator.userAgent;
  return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android' : 'Computadora';
}
async function conectar(b, t, e) {
  const d = leerCodigo(t.value);
  if (!d) { e.textContent = '⚠️ Ese código no es válido. Copialo entero desde la PC.'; return; }
  b.disabled = true; e.textContent = 'Un segundo…';
  try {
    // El permiso va primero: el iPhone solo lo pregunta justo después de un toque
    if (await Notification.requestPermission() !== 'granted') throw new Error('el permiso quedó en «No». Se cambia en Ajustes → Notificaciones → Daniela');
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    let sus = await reg.pushManager.getSubscription();
    if (sus && (!sus.options.applicationServerKey || b64u(sus.options.applicationServerKey) !== d.k)) { await sus.unsubscribe(); sus = null; }
    if (!sus) sus = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(d.k) });
    const j = sus.toJSON(), alta = { c: d.c, e: j.endpoint, p: j.keys.p256dh, a: j.keys.auth, n: nombre() };
    let r = null;
    for (let i = 0; !r; i++) {
      try { r = await pedir(d.u, { f: 'alta', a: [alta] }); } catch (x) {
        if (x.message !== 'ESPERAR') throw x;
        if (i >= 17) throw new Error('el código no llegó a Google. Fijate que la PC tenga internet y Drive andando, y pedí otro');
        e.textContent = 'Esperando que el código llegue a Google… puede tardar un par de minutos. No cierres la app.';
        await new Promise(s => setTimeout(s, 10000));
      }
    }
    memo.poner('conexion', { u: d.u, clave: r.clave });
    localStorage.removeItem('alta');
    arrancar().then(() => aviso(r.aviso ? '✅ Conectado. Te mandé un aviso de prueba.' : '⚠️ Conectado, pero el aviso de prueba no salió.', !r.aviso));
  } catch (x) { e.textContent = '⚠️ ' + x.message; b.disabled = false; }
}

// ---------------------------------------------------------------- inicio
let msj = null;
function aviso(txt, mal) { msj = txt ? el('div', 'c', el('span', mal ? 'mal' : 'ok', txt)) : null; const v = $('msj'); if (v) v.replaceChildren(...(msj ? [msj] : [])); }

/** Lo que tocaste en el cuaderno se ve al instante; viaja solo, en orden, y se suelta cuando Google lo devuelve en sus datos (Pablo, 26/12/2026:
 *  volvía a mostrar lo viejo varios segundos y parecía que no lo había tomado). */
let mias = [], fila = Promise.resolve(), nMia = 0;
const fallos = {};
const conMias = d => {
  d.cola = (d.cola || []).filter(c => !/^mia/.test(c.id)).concat(mias.filter(m => m.t).map(m => ({ id: m.id, t: m.t })));
  d.agenda = (d.agenda || []).filter(a => !/^mia/.test(a.id)).concat(mias.filter(m => m.nuevo).map(m => ({ id: m.id + 'a', titulo: m.nuevo, ms: m.ms, atrasado: false })));
  mias.filter(m => m.ms && !m.nuevo).forEach(m => { const a = (d.agenda || []).find(y => y.id === m.de); if (a) { if (m.antes === undefined) m.antes = a.ms; a.ms = m.ms; a.atrasado = false; } });
  return d;
};
/** ops: «pri|id|1¦dia|id|…¦con|id|…», todo en un solo envío. ms: horario en tu calendario; nuevo: el título, si todavía no estaba. */
function cambiar(ops, yo, id, ms, dicho, nuevo) {
  const m = { id: 'mia' + (++nMia), de: id, t: ops ? 'CUADERNO|' + ops : '', ms, nuevo, listo: false }; mias.push(m); if (ms) vistas.clear(); delete fallos[yo];
  const d = memo.leer('datos'); if (d) memo.poner('datos', conMias(d));
  fila = fila.then(async () => {
    if (m.nuevo) { await llamar('agendar', m.nuevo, m.ms); m.hizo = true; } else if (m.ms) await llamar('mover', id, 'a', m.ms);
    if (m.t) await llamar('pendiente', m.t).catch(x => { if (m.hizo) return llamar('pendiente', m.t); throw x; });      // ya está en el calendario: un intento más para no dejarla repetida
  }).then(() => { m.listo = true; }, x => {
    mias = mias.filter(y => y !== m); fallos[yo] = m.hizo ? '⚠️ Quedó en tu calendario, pero no la pude sacar de acá: ' + x.message + '. No la guardes de nuevo: borrala.' : '⚠️ No se guardó: ' + x.message; const v = memo.leer('datos');
    if (v) { const a = m.antes !== undefined && (v.agenda || []).find(y => y.id === id); if (a) a.ms = m.antes; memo.poner('datos', conMias(v)); }
  }).then(() => { if (pantalla === 'inicio' && !mias.some(y => !y.listo)) return inicio(true); });
  if (dicho) cartel(dicho);
  if (d && pantalla === 'inicio') pintar(memo.leer('datos'), '', true);
}
/** 📰 Lo que contestás de una novedad: se marca al instante y viaja en la misma fila que el cuaderno. Si no sale, vuelve como estaba y te lo dice. */
function contestar(o, dicho) {
  const [op, id] = o.split('|'), yo = 'nov' + (/^(bien|revisar)$/.test(op) ? '' : id), t = 'NOVEDAD|' + o, antes = contestadas.get(id), m = { id: 'mia' + (++nMia), t, listo: false };
  mias.push(m); contestadas.set(id, t); delete fallos[yo]; cambia.delete(id); if (yo !== 'nov') quietas.add(id);
  const d = memo.leer('datos'); memo.poner('datos', conMias(d));
  fila = fila.then(() => llamar('pendiente', t)).then(() => { m.listo = true; }, x => {
    mias = mias.filter(y => y !== m); if (contestadas.get(id) === t) { if (antes) contestadas.set(id, antes); else contestadas.delete(id); }
    fallos[yo] = '⚠️ No se guardó: ' + x.message + '. Tocá de nuevo.'; const v = memo.leer('datos'); if (v) memo.poner('datos', conMias(v)); if (pantalla === 'inicio') pintar(memo.leer('datos'), '', true); cartel('⚠️ No se guardó lo que contestaste de una novedad.');
  }).then(() => { if (pantalla === 'inicio' && !mias.some(y => !y.listo)) return inicio(true); });
  cartel(dicho); if (pantalla === 'inicio') pintar(memo.leer('datos'), '', true);
}
/** Un cartelito abajo que se va solo. */
function cartel(t) { document.querySelectorAll('.cartel').forEach(y => y.remove()); const c = el('div', 'cartel', t); c.setAttribute('role', 'status'); document.body.append(c); setTimeout(() => c.remove(), 5000); }
async function inicio(callado) {
  pantalla = 'inicio'; if (callado !== true) { quietas.clear(); cambia.clear(); }
  const viejo = memo.leer('datos'), mio = ++turno;
  const llegaron = mias.filter(m => m.listo);              // lo que ya estaba en Google antes de preguntar vuelve en la respuesta
  if (callado === true) { /* ya está a la vista */ } else if (viejo) pintar(viejo, 'Actualizando…');
  else cuerpo.replaceChildren(caja(), el('p', 's', 'Mirando qué hay…'));
  let d;
  try { d = await llamar('datos', Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (e) {
    if (con() && pantalla === 'inicio' && mio === turno) {
      if (viejo) pintar(viejo, '⚠️ Esto es lo último que vi: ' + e.message + '.');
      else cuerpo.replaceChildren(caja(), el('div', 'c', '⚠️ ' + e.message), boton('🔄 Probar de nuevo', '', inicio));
    }
    return;
  }
  if (mio !== turno && memo.leer('datos')) return;         // ya hay otra pregunta más nueva en camino
  mias = mias.filter(m => !llegaron.includes(m)); memo.poner('datos', conMias(sinQuitadas(d))); anticipar(d); mandarTiempos();
  if (pantalla === 'inicio' && mio === turno) pintar(d);       // mientras tanto pudiste entrar a ⚙️ o tocar algo
}
const caja = () => { const v = el('div'); v.id = 'msj'; if (msj) v.append(msj); return v; };

// 📣 Los avisos ya leídos se deslizan y se van, en este dispositivo (Pablo, 25/12/2026). «¿Cómo salió…?» los sigue contando.
function sinQuitadas(d) { const q = memo.leer('quitadas') || []; d.todas = d.todas || d.novedades || []; d.novedades = d.todas.filter(n => !q.includes(n.id));
  const nada = memo.leer('ratosNada') || '', hoy = diaAr(Date.now()), t = d.novedades.filter(n => /^tiempo-/.test(n.id) && n.dia < hoy && n.dia > nada).pop();      // ⏱️ la última y nunca la de hoy, que todavía corre
  d.novedades = d.novedades.filter(n => !/^tiempo-/.test(n.id) || n === t); return d; }
function novedad(n, dentro) {
  const suya = ['jefe', 'diablo', 'vigia'].includes(n.quien), t = el('div', 'c nov', el('div', '', el('span', '', (suya || dentro ? '' : '📣 ') + (dentro ? '' : n.texto)), dentro));      // lo del Jefe, el Vigía o el Abogado, con su cara
  if (suya) { const i = el('img', 'cara'); i.src = 'caras/' + n.quien + '.svg'; i.alt = ''; t.classList.add('de'); t.prepend(i); }
  let x0 = 0, y0 = 0, dx = 0, va = null;
  const fuera = lado => {
    memo.poner('quitadas', (memo.leer('quitadas') || []).concat(n.id).slice(-80));
    const d = memo.leer('datos'); if (d) memo.poner('datos', sinQuitadas(d));
    t.style.transition = 'transform .2s,opacity .2s'; t.style.transform = 'translateX(' + lado * 110 + '%)'; t.style.opacity = '0'; setTimeout(() => t.remove(), 210);
  };
  const b = boton('✕', 'x', () => fuera(1)); b.setAttribute('aria-label', 'Quitar este aviso'); t.append(b);
  t.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; va = null; t.style.transition = ''; }, { passive: true });
  t.addEventListener('touchmove', e => {
    dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (va === null && Math.max(Math.abs(dx), Math.abs(dy)) > 8) va = Math.abs(dx) > Math.abs(dy);      // si va para arriba o abajo, está recorriendo la pantalla
    if (va) { t.style.transform = 'translateX(' + dx + 'px)'; t.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 320)); }
  }, { passive: true });
  const suelta = e => { if (va && e.type === 'touchend' && Math.abs(dx) > 90) return fuera(Math.sign(dx)); t.style.transition = 'transform .2s,opacity .2s'; t.style.transform = t.style.opacity = ''; };
  t.addEventListener('touchend', suelta); t.addEventListener('touchcancel', suelta);
  return t;
}
// ⏱️ Mi tiempo por cliente. El reloj vive en este dispositivo; lo anotado viaja a la PC. Sin internet queda en la cola y sale después.
function ponerReloj(r) { if (r) memo.poner('reloj', r); else localStorage.removeItem('reloj'); }
let mandandoTiempo = false;
function anotarTiempo(cliente, desde, min) {
  const ref = b64u(crypto.getRandomValues(new Uint8Array(6)));
  memo.poner('colaTiempo', (memo.leer('colaTiempo') || []).concat(['TIEMPO', ref, (esNuevo(cliente) ? '+' : '') + String(cliente).replace(/\|/g, ' '), desde || Date.now() - min * 60000, min].join('|')));
  return mandarTiempos();
}
async function mandarTiempos() {
  soltarUso(false);
  if (mandandoTiempo) return; mandandoTiempo = true;
  try { for (let l; (l = memo.leer('colaTiempo') || []).length;) { await llamar('pendiente', l[0]); memo.poner('colaTiempo', (memo.leer('colaTiempo') || []).slice(1)); } }      // si se repite, la PC lo reconoce por la ref
  catch (e) { /* queda en la cola */ } finally { mandandoTiempo = false; }
}
/** 📊 Cuánto ocupa Daniela: lo que dura cada ida y vuelta, por cliente. Se junta acá y sale todo junto, para no escribir a cada rato. */
function contarUso(ms, r) {
  const u = memo.leer('uso') || { desde: Date.now(), l: {} }, plano = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), t = plano(r && r.decir);
  const cli = ((memo.leer('datos') || {}).nombres || []).filter(n => t.includes(plano(n))), k = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10) + '|' + (cli.length === 1 ? cli[0] : ''), x = u.l[k] || [0, 0];
  u.l[k] = [x[0] + Math.min(ms, 120000), x[1] + 1]; memo.poner('uso', u);
}
function soltarUso(ya) {
  const u = memo.leer('uso'); if (!u || (!ya && Date.now() - u.desde < 18e5)) return;
  localStorage.removeItem('uso');
  memo.poner('colaTiempo', (memo.leer('colaTiempo') || []).concat(Object.entries(u.l).map(([k, [ms, n]]) => ['USO', b64u(crypto.getRandomValues(new Uint8Array(6))), k, Math.max(1, Math.round(ms / 1000)), n].join('|'))));
}
function tarjetaReloj(d) {
  const r = memo.leer('reloj');
  if (r) return el('div', 'c p', el('b', '', '⏱️ Contando con ' + r.cliente), el('div', 's', 'Desde las ' + new Date(r.ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) + ' · ' + Isa.cuantoDicho(Math.max(0, Math.round((Date.now() - r.ms) / 60000)))),
    el('div', 'g', boton('✔ Terminé', 'm', () => mandar('terminé')), boton('✖ No contar', '', b => { if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '¿Seguro?'; return; } ponerReloj(null); pintar(memo.leer('datos') || d); })));
  if (!(d.nombres || []).length) return null;
  const para = paraTiempo(d), s = el('select'); para.forEach(x => s.append(new Option(x, x))); s.append(new Option('➕ Otro cliente…', '+'));
  const lista = el('div', 'g', s, boton('▶️ Arrancar', '', () => mandar('arranco con ' + (s.value === '+' ? 'otro cliente' : s.value))));
  const otro = cajaOtro(para, '▶️ Arrancar', n => { recordarOtro(n); mandar('arranco con ' + n); }, () => { lista.hidden = false; s.value = para[0]; });
  s.onchange = () => { if (s.value === '+') { lista.hidden = true; otro.abrir(); } };
  return el('div', 'c', el('b', '', '⏱️ Mi tiempo'), lista, otro);
}
/** De quién puede ser el tiempo: las carpetas de la PC y los que escribiste vos (Pablo, 28/12/2026). */
const planoN = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), listaPC = d => (d.equipo || {}).para || d.nombres || [];
function paraTiempo(d) {
  const lista = listaPC(d), otros = (memo.leer('otrosDichos') || []).filter(x => !lista.some(y => planoN(y) === planoN(x)));      // los que la PC todavía no publicó
  memo.poner('otrosDichos', otros); return [...lista, ...otros];
}
const esNuevo = n => n !== '-' && n !== Isa.SIN_CLIENTE && !listaPC(memo.leer('datos') || {}).includes(n);
function recordarOtro(n) { const l = memo.leer('otrosDichos') || []; if (esNuevo(n) && !l.includes(n)) memo.poner('otrosDichos', [...l, n]); }
/** ➕ Otro cliente: escribir el nombre. Mientras está abierto, la pantalla no se redibuja. */
function cajaOtro(para, texto, listo, cerrado) {
  const c = el('div', 'g'), t = el('input'); c.hidden = true; c.style.gridTemplateColumns = '1fr auto auto'; t.maxLength = 40; t.placeholder = '¿Para quién?'; t.setAttribute('aria-label', 'Nombre del cliente');
  const cerrar = () => { c.hidden = true; delete c.dataset.tocado; t.blur(); cerrado(); };
  const guardar = () => {
    const n = t.value.replace(/\s+/g, ' ').trim();
    if (n.length < 3 || /[^\p{L}\p{N} .,&'’()-]/u.test(n) || /^(?:sin|otro) cliente$/.test(planoN(n))) { cartel('Poné el nombre del cliente, de 3 a 40 letras.'); return; }
    cerrar(); listo(para.find(x => planoN(x) === planoN(n)) || n);
  };
  t.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } };
  c.append(t, boton(texto, 'm', guardar), boton('✖', '', cerrar)); c.abrir = () => { c.hidden = false; c.dataset.tocado = '1'; t.focus(); };
  return c;
}

/** ⏱️ Lo que midió la PC y no supo de qué cliente era. UNA pregunta por los días anteriores: «No» descarta todo, «Sí» abre la lista (Pablo, 31/12/2026). Sale por la misma fila que el reloj, también sin internet. */
const diaAr = ms => new Date(ms - 3 * 36e5).toISOString().slice(0, 10);
const conY = l => [l.slice(0, -1).join(', '), l[l.length - 1]].filter(Boolean).join(' y ');
function noEraDeNadie(dia) { memo.poner('ratosNada', dia); abiertos.delete('ratos'); }
function ratosSin(d, tarjeta) {
  const dichos = memo.leer('ratosDichos') || {}, nada = memo.leer('ratosNada') || '', hoy = diaAr(Date.now()), todos = (d.equipo || {}).ratos || [], lista = listaPC(d), l = todos.filter(r => !dichos[r[0]] && diaAr(r[2]) < hoy && diaAr(r[2]) > nada);
  if (!l.length || !lista.length) return null;
  const hora = ms => new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }), dia = (ms, w) => new Date(ms).toLocaleDateString('es-AR', { weekday: w || 'short', day: 'numeric' }).replace(/[.,]/g, '');
  const dias = [...new Map(l.slice().sort((a, b) => a[2] - b[2]).map(r => [diaAr(r[2]), dia(r[2], 'long')])).values()], donde = [...new Set(l.map(r => r[1]))].sort((a, b) => a.localeCompare(b));
  const abrir = si => { if (si) abiertos.add('ratos'); else abiertos.delete('ratos'); pintar(memo.leer('datos') || d, '', true); };
  const no = () => {
    const h = diaAr(Math.max(...l.map(r => r[2]))); noEraDeNadie(h);
    memo.poner('colaTiempo', (memo.leer('colaTiempo') || []).concat('TIEMPO|nada|' + h)); mandarTiempos(); cartel('✅ Listo, no lo cuento.'); pintar(memo.leer('datos') || d, '', true);
  };
  const preg = el('div', '', (tarjeta ? '📣 ' : '') + 'Del ' + conY(dias) + ' quedaron ' + Isa.cuantoDicho(l.reduce((t, r) => t + r[4], 0)) + ' tuyos sin cliente (' + conY(donde) + '). ¿Hiciste alguna tarea para un cliente?');
  if (!abiertos.has('ratos')) return el('div', '', preg, el('div', 'g', boton('No', 'm', no), boton('Sí, elegir', '', () => abrir(true))));
  const para = paraTiempo(d);
  const una = r => {
    const s = el('select'); s.setAttribute('aria-label', 'De quién es'); s.append(new Option('¿De quién?', '')); para.forEach(x => s.append(new Option(x, x))); s.append(new Option('➕ Otro cliente…', '+'));
    const decirlo = v => {
      recordarOtro(v); if (esNuevo(v)) v = '+' + v;      // la PC todavía no lo conoce
      const vivos = {}, y = memo.leer('ratosDichos') || {}; todos.forEach(t => { if (y[t[0]]) vivos[t[0]] = 1; }); vivos[r[0]] = 1; memo.poner('ratosDichos', vivos);
      memo.poner('colaTiempo', (memo.leer('colaTiempo') || []).concat('TIEMPO|de|' + r[0] + '|' + v)); mandarTiempos();
      cartel('✅ ' + Isa.cuantoDicho(r[4]) + ': ' + v.replace('+', '') + '.'); s.blur(); pintar(memo.leer('datos') || d, '', true);
    };
    const otro = cajaOtro(para, '✔ Guardar', decirlo, () => { s.hidden = false; s.value = ''; });
    s.onchange = () => { if (s.value === '+') { s.hidden = true; otro.abrir(); } else if (s.value) decirlo(s.value); };
    return el('div', 'av', el('div', 'f', el('span', '', r[1][0].toUpperCase() + r[1].slice(1)), el('span', '', Isa.cuantoDicho(r[4]))), el('div', 's', dia(r[2]) + ', de ' + hora(r[2]) + ' a ' + hora(r[3])), s, otro);
  };
  return el('div', '', el('div', '', (tarjeta ? '📣 ' : '') + 'Elegí solo los que hiciste para un cliente.'), ...l.map(una), el('div', 'g', boton('El resto, no', 'm', no), boton('Cerrar', '', () => abrir(false))));
}

let dedo = false, ultimo = 0, luego = 0;
['pointerdown', 'pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { dedo = n === 'pointerdown'; ultimo = Date.now(); }, true));
/** ¿Estás tocando la pantalla o eligiendo un día en el calendario? Entonces no se redibuja: se perdería el toque. */
const ocupado = () => dedo && Date.now() - ultimo < 5000 || Date.now() - ultimo < 450 || (document.activeElement && /^(?:date|time)$/.test(document.activeElement.type) && cuerpo.contains(document.activeElement) && Date.now() - ultimo < 60000);
function pintar(d, estado, ya) {
  clearTimeout(luego);
  if (!ya && $('msj') && ocupado()) { luego = setTimeout(() => { if (pantalla === 'inicio') pintar(memo.leer('datos') || d, estado); }, 500); return; }
  // Si estás eligiendo día u hora, no te cambio la pantalla en la mano
  if (!estado && cuerpo.querySelector('[data-tocado]')) return;
  const mira = () => { const y = cuerpo.querySelector('[data-abierta]'); return y ? y.getBoundingClientRect().top : null; }, antes = mira();
  const h = [caja()];
  if (estado) h.push(el('p', 's', estado));
  (d.novedades || []).forEach(n => { const t = /^tiempo-/.test(n.id), r = t ? ratosSin(d, true) : null; if (!t || r || !(d.equipo || {}).ratos) h.push(novedad(n, r)); });      // ya elegiste todos: el aviso se va
  if (d.ahora && !d.propuestas.some(p => p.evento === 'facturar')) h.push(el('div', 'c', el('b', '', '🧾 Las facturas de ' + d.ahora.mes), el('div', 's', d.ahora.n + ' por ' + plata(d.ahora.total)), el('div', 'g', enlace('▶️ Hacerlas ahora', d.ahora.url))));
  const av = [...avisoArt(d), ...avisosEquipo(d)];
  h.push(...av, ...(d.propuestas.length ? d.propuestas.map(p => tarjeta(p, d.ahora, Isa.conPC(d, new Date(), '', p.maximo))) : av.length ? [] : [el('div', 'c', '👌 No tenés nada para decidir hoy.')]));
  const izq = el('div', 'izq', ...h), pie = [];      // en el iPad y la compu van en columnas (index.html)
  pie.push(el('h2', '', '📌 Hoy en Clientes Mios'), d.tareas.length ? el('div', 'c', ...d.tareas.map(t => { const b = enlaceDe(t), n = notaDe(d, t, Isa.localIso(new Date())); return el('div', '', t, n ? el('div', 's', n) : null, b && !n ? el('div', 'g', b) : null); })) : el('p', 's', 'Hoy no hay tareas.'));
  const rel = memo.leer('reloj') && tarjetaReloj(d); if (rel) izq.prepend(rel);
  pie.push(el('p', 's', 'Datos de la PC: ' + (d.generado || 'todavía no llegaron') + ' (hora argentina)'), tarjetaPC(d));
  cuerpo.replaceChildren(izq, el('div', 'der', tarjetaCuaderno(d), tarjetaEquipo(d)), el('div', 'pie', ...pie));
  const ahora = mira(); if (antes !== null && ahora !== null && Math.abs(ahora - antes) > 2) window.scrollBy(0, ahora - antes);      // la tarea abierta no se te escapa si cambia de lugar
}
// 📓 El cuaderno (Pablo, 25/12/2026). Tocás una anotación y elegís; en la charla salen con el número que podés decir.
let abierta = '';
/** 📰 Lo que vence pronto y puede tocar a un cliente: lo junta el Vigía y lo elige Daniela, que aprende de lo que le contestás (Pablo, 27/12/2026). Lo arma la PC: novedades_dia.py. */
const VEO = 3, contestadas = new Map(), quietas = new Set(), cambia = new Set();      // quietas: recién contestadas, no se van de su lugar para que la de abajo no quede bajo el dedo (Pablo, 27/12/2026)
/** Lo que le contestaste a cada una y la PC todavía no tomó: {id: 'si'|'no'|'ya'|'esta'|'bien'}. */
function dichoNov(d) {
  const r = {}; [...(d.cola || []).map(c => c.t).filter(t => /^NOVEDAD\|/.test(t)), ...contestadas.values()].forEach(t => { const [, op, ids] = t.split('|'); ids.split(',').forEach(i => { r[op === 'revisar' ? 'revisar' : i] = op === 'revisar' ? ids : op; }); });
  return r;
}
function novedadesDia(d, l, cuando, may) {
  const dicho = dichoNov(d), e = el('div', 's'), nb = l.filter(x => x.k === 'nov' && x.nb && (!dicho[x.id] || quietas.has(x.id))), n = l.filter(x => x.k === 'nov' && !x.nb && (!dicho[x.id] || quietas.has(x.id))), mal = l.filter(x => x.k === 'novf'), g = l.find(x => x.k === 'novr') || { n: 0, tope: 30 };
  const fuera = n.filter(x => x.fuera), van = n.filter(x => !x.fuera), solas = dicho.revisar ? dicho.revisar === 'no' : !!g.solas;
  if (fallos.nov) e.append(el('span', 'mal', fallos.nov));
  const mini = (txt, o, listo) => { const b = boton(txt, 'mini', () => contestar(o, listo)); b.className = 'mini'; return b; }, nota = x => { const a = enlace('📰 ' + x.s, x.u); a.className = 'mini'; a.setAttribute('aria-label', 'Leer la nota en ' + x.s); return a; };
  const DIJO = x => ({ si: '✅ Está en el cuaderno', esta: '✅ Está en el cuaderno', no: x.nb ? '✅ No nos toca' : '✅ No te interesa', ya: '✅ Ya lo sabías' }), res = (x, ...b) => { const y = dicho[x.id], va = mias.some(m => !m.listo && /^NOVEDAD\|(si|esta)\|/.test(m.t) && m.t.endsWith('|' + x.id)); return el('div', 'minis', fallos['nov' + x.id] ? el('div', 'mal w', fallos['nov' + x.id]) : null, ...(y && !cambia.has(x.id) ? [el('div', 's dijo', va ? '✅ Va al cuaderno…' : DIJO(x)[y] || '✅ Anotado'), ...(y === 'no' || y === 'ya' ? [boton('Cambiar', 'mini', () => { cambia.add(x.id); pintar(memo.leer('datos'), '', true); })] : [])] : b)); };
  const una = x => {
    const para = (x.para || []).map(c => Isa.limpiar(c)).join(', ');
    return el('div', 'av', el('b', '', '📅 ' + may(cuando(x.f).replace(/^el /, '')) + ' · ' + x.t), x.por || para ? el('div', 'pq', (para ? 'Puede tocar a ' + para + '. ' : '') + (x.por || '')) : x.d ? el('div', 's', x.d) : null, nota(x),
      res(x, mini('Me interesa', 'si|' + x.id, '✅ Te la dejé en el cuaderno.'), mini('No me interesa', 'no|' + x.id, '✅ Anotado: ese tema no te interesa.'), mini('Ya lo sé', 'ya|' + x.id, '✅ Listo, la saco. Te voy a seguir avisando de ese tema.')));
  };
  const pliega = (id, txt, ...h) => { const m = el('details', '', el('summary', 's', txt), ...h); m.open = abiertos.has(id); m.ontoggle = () => { if (m.open) abiertos.add(id); else abiertos.delete(id); }; return m; };
  const r = [];
  if (nb.length) r.push(el('div', '', nb.length === 1 ? 'El Vigía vio un cambio en las normas que usamos:' : 'El Vigía vio ' + nb.length + ' cambios en las normas que usamos:'), ...nb.map(x => el('div', 'av', el('b', '', '⚖️ ' + x.t), el('div', 'pq', x.d), nota(x),
    res(x, mini('Lo vemos con Claude', 'si|' + x.id, '✅ Lo dejé en el cuaderno, para vos y Claude.'), mini('No nos toca', 'no|' + x.id, '✅ Listo, lo saco.')))));
  if (n.length) r.push(el('div', '', van.length ? n.some(x => x.ia) ? 'Hablé con el Vigía. De ' + n.length + (n.length === 1 ? ' novedad' : ' novedades') + ', ' + (van.length === 1 ? 'esta creo que te puede interesar:' : 'estas ' + van.length + ' creo que te pueden interesar:') : 'Hablé con el Vigía. No las pude filtrar, así que te muestro todas:' : 'Hablé con el Vigía y no hay nada que creo que te interese.'));
  r.push(...van.slice(0, VEO).map(una)); if (van.length > VEO) r.push(pliega('novedades', 'Ver ' + (van.length - VEO) + ' más', ...van.slice(VEO).map(una)));
  if (fuera.length) {
    const mot = [...new Set(fuera.map(x => x.fuera))], h = mot.flatMap(m => [el('div', 'gr2', m + ' (' + fuera.filter(x => x.fuera === m).length + ')'), ...fuera.filter(x => x.fuera === m).map(x => el('div', 'av', el('div', '', x.t), x.por ? el('div', 's', x.por) : null, res(x, nota(x), mini('Esta sí', 'esta|' + x.id, '✅ Te la dejé en el cuaderno, y la próxima lo tengo en cuenta.'))))]);
    if (!solas && fuera.some(x => !dicho[x.id])) h.push(mini(fuera.length === 1 ? '✔ Está bien descartada' : '✔ Están bien descartadas', 'bien|' + fuera.filter(x => !dicho[x.id]).map(x => x.id).join(','), '✅ Gracias, lo tengo en cuenta.'));
    r.push(pliega('fuera', (solas ? 'Descarté ' : 'Descarté ' + (fuera.length === 1 ? 'una, fijate si está bien' : fuera.length + ', fijate si están bien')) + (solas ? fuera.length : ''), ...h));
  }
  if (g.n >= g.tope && !solas && !dicho.revisar) r.push(el('div', 'av', el('b', '', 'Llevo ' + g.n + ' bien descartadas seguidas. ¿Dejo de pedirte que las revises?'), el('div', 'minis', mini('Sí, dejá de pedirme', 'revisar|no', '✅ Listo. Igual las podés mirar.'), mini('No, seguí', 'revisar|si', '✅ Dale, te las sigo mostrando.'))));
  r.push(e);
  return r.concat(mal.map(x => el('div', 'av', el('b', '', '⚠️ El Vigía no pudo leer ' + x.t + (x.d ? ' desde el ' + Isa.ddmm(x.d) : '')), el('div', 's', 'Mirá vos los mails hasta que vuelva.'))));
}
/** 🛡️ La alícuota de la A.R.T. (Pablo, 29/12/2026): cuando llega el valor fijo ya se puede mirar; si cambió, falta ponerla en Nacional Soft el mismo día que el valor fijo. Lo arma la PC. */
const llavesDadas = new Map();      // las que acabás de dar y la PC todavía no tomó
function avisoArt(d) {
  const mias = new Set(Isa.cuaderno(d).filter(x => !x.h).map(x => x.id)), l = ((d.equipo || {}).avisos || []).filter(x => x.q === 'art'), mirar = l.filter(x => x.k === 'mirar'), aprobar = l.filter(x => x.k === 'aprobar'), cambio = l.filter(x => x.k === 'cambio' && !aprobar.some(y => y.c === x.c) && mias.has(x.id) && !(d.cola || []).some(c => c.t === 'CUADERNO|agenda|' + x.id));
  if (!mirar.length && !cambio.length && !aprobar.length) return [];
  const c = el('div', '');
  aprobar.forEach(x => {
    const l = (d.llaves || {})[x.id] || {}, a = { id: x.id, titulo: x.t, ms: x.ms, llave: l }, e = el('div', 'mal'), ya = l.dada || llavesDadas.get(x.id) === x.mv;
    c.append(el('div', 'av', el('b', '', 'Cambió la alícuota de la A.R.T. de ' + Isa.limpiar(x.c)), el('div', 'pq', x.antes + ' % → ' + x.nueva + ' %'), el('div', 's', x.que + '.'), x.mal && !ya ? el('div', 'mal', 'No pude cambiarla. ' + x.mal) : null,
      ya ? el('div', 'l ok', '🔑 Ya tengo tu aprobación. La cambio en unos minutos, con la PC prendida.') : l.no ? el('div', 'l', '⚠️ ' + l.no)
        : conCara() && l.firma ? el('div', 'g', botonCara(a, m => { llavesDadas.set(x.id, x.mv); aviso(m); pintar(memo.leer('datos'), '', true); }, t => { e.textContent = t; }, '🙂 Aprobar con mi cara')) : d.app ? el('div', 'g', enlace('🔑 Aprobar en la app', d.app + '/solos')) : null, e));
  });
  if (mirar.length) {
    const per = [...new Set(mirar.map(x => x.per))], resto = mirar.filter(x => x.falta.length);
    c.append(el('div', 'av', el('b', '', 'Ya llegó el valor fijo de la A.R.T. de ' + per.join(' y ')), el('div', 's', 'Ya podés correr 🛡️ Alícuota A.R.T.: actualiza las dos cosas juntas.'),
      ...resto.map(x => el('div', 's mal', Isa.limpiar(x.c) + ': quedó sin cambiar en ' + x.falta.join(' y ') + '.')), ...(d.app ? mirar.map(x => enlace('🛡️ ' + Isa.limpiar(x.c) + (per.length > 1 ? ' ' + x.per : ''), d.app + (x.u || '/menu/SUELDOS'))) : [el('div', 's', 'Falta: ' + mirar.map(x => Isa.limpiar(x.c)).join(', ') + '.')])));
  }
  cambio.forEach(x => {
    const ms = x.f ? Date.parse(x.f + 'T' + x.h + ':00-03:00') : 0, va = ms > Date.now(), cuando = va ? cuandoDia(Isa.diaDe({ ms })) + ' a las ' + horaLocal(ms) : '';
    c.append(el('div', 'av', el('b', '', 'Cambió la alícuota de la A.R.T. de ' + Isa.limpiar(x.c)), el('div', 'pq', x.t + '.'), el('div', 's', va ? 'El valor fijo lo tenés agendado para el ' + cuando + '. Te sugiero hacer las dos cosas juntas.' : 'La tenés en el cuaderno, para ponerle día.'), fallos[x.id] ? el('div', 'mal', fallos[x.id]) : null,
      el('div', 'minis', va ? boton('📅 Agendarla el ' + cuando, 'mini', () => cambiar('agenda|' + x.id, x.id, x.id, ms, '✅ Va a tu calendario: ' + cuando + '.', x.t.slice(0, 140) + ' · ' + x.c)) : null, boton('✔ Ya la puse', 'mini', () => cambiar('hecho|' + x.id, x.id, x.id, 0, '✅ Listo, la marco como hecha.')))));
  });
  return [el('div', 'c nov de', laCara('daniela'), c)];
}
/** ⏰ Lo que avisan los contadores: hay que empezar algo, o sale un mail y falta un archivo (Pablo, 26/12/2026). Lo arma la PC por adelantado: avisos_equipo.py. */
function avisosEquipo(d) {
  const hoy = localDia(), hechas = new Set(Isa.cuaderno(d).filter(x => x.h).map(x => x.id)), l = ((d.equipo || {}).avisos || []).filter(x => x.v <= hoy && (x.k === 'empezar' || x.k === 'tarea' ? !hechas.has(x.id) : x.f >= hoy));
  const man = new Date(); man.setDate(man.getDate() + 1); const manana = Isa.diaDe({ ms: man.getTime() }), cuando = f => f === hoy ? 'hoy' : f === manana ? 'mañana' : 'el ' + cuandoDia(f).replace(/[.,]/g, ''), may = t => t[0].toUpperCase() + t.slice(1);
  const viejo = (d.generado || '').slice(0, 10) < hoy ? el('div', 's', 'Según lo último que mandó la PC, el ' + Isa.ddmm(d.generado || hoy) + '.') : null;
  return ['sueldos', 'impuestos', 'tiempo', 'vigia'].map(q => {
    const suyos = l.filter(x => x.q === q), nov = q === 'vigia' ? novedadesDia(d, suyos, cuando, may) : null; if (!suyos.length || (nov && nov.length < 2)) return null;
    const c = el('div', ''), t = el('div', 'c nov de' + (q === 'vigia' ? ' vg' : ''), laCara(q === 'vigia' ? 'daniela' : q), c), dias = [...new Set(suyos.map(x => x.f))];
    if (q === 'vigia') c.append(...nov);
    else if (q === 'tiempo') suyos.forEach(x => c.append(el('div', 'av', el('b', '', may(cuando(x.f)) + ' a las ' + parseInt(x.h, 10) + ' se arma el mail de ' + Isa.limpiar(x.c)), el('div', 's', x.t + '. ' + (x.n === 1 ? 'Falta: ' : 'Faltan ' + x.n + ': ') + x.l.join(', ') + (x.n > x.l.length ? ' y ' + (x.n - x.l.length) + ' más' : '') + '.'))));
    else {
      // 🧮 Qué falta de cada liquidación, con los tildes de la app, y lo que hacés a mano (Pablo, 30/12/2026)
      const ahora = new Date(), lista = f => f.map(t => el('div', 's', Isa.sinM(t))), ir = r => d.app && r ? enlace('▶️ ' + r.n, d.app + r.u) : null, nuevos = suyos.filter(x => x.k === 'empezar' && !x.ya), que = 'Liquidación y Control de ' + may(q);
      const v = nuevos.map(x => Isa.delVigia(x.vi, ahora)).filter(Boolean), vi = v.find(x => x.mal) || v.find(x => x.mira) || v[0], y = Isa.hace(d).find(z => z.u === '/#vigia'), e = suyos.filter(x => x.k === 'empezar');
      if (vi) c.append(el('div', 'av', el('div', 's' + (vi.mal || vi.mira ? ' mal' : ''), (vi.mal || vi.mira ? '⚠️ ' : '📰 ') + Isa.sinM(vi.t)), (vi.mal || vi.mira) && y && d.app ? enlace('📰 Abrir el Vigía', d.app + y.u) : null));
      // en el orden del mes: primero lo que sale antes
      e.forEach((x, i) => c.append(el('div', 'av', el('b', '', (e.length > 1 ? (i + 1) + '. ' : '') + Isa.limpiar(x.c) + (q === 'impuestos' ? ' · ' + x.t : '')),
        el('div', 's' + (!x.ya && x.f < hoy ? ' mal' : ''), x.ya ? que + ', en marcha' : x.f < hoy ? '⚠️ ' + que + ': era para ' + cuando(x.f) + ' y no está empezada' : que + ': ' + cuando(x.f)),
        ...lista(Isa.loQueFalta(x, ahora)), x.ya && x.sig ? el('div', 's', 'Después quedan: ' + x.sig.join(', ') + '.') : null, Isa.puedeCorrer(x) ? ir(x.rob) : null)));
      suyos.filter(x => x.k === 'tarea').forEach(x => c.append(el('div', 'av', el('b', '', (x.f < hoy ? 'Era para ' : 'Para ') + cuando(x.f) + ': ' + Isa.limpiar(x.t) + (x.c ? ' · ' + Isa.limpiar(x.c) : '')), ...(x.d || []).map(t => el('div', 's', t)), fallos[x.id] ? el('div', 'mal', fallos[x.id]) : null,
        el('div', 'minis', boton('✔ Ya la hice', 'mini', () => cambiar('hecho|' + x.id, x.id, x.id, 0, '✅ Listo, la marco como hecha.'))))));
    }
    if (viejo) c.append(viejo.cloneNode(true));
    return t;
  }).filter(Boolean);
}
const ficha = (txt, si, f) => { const b = boton(txt, si ? 'm' : '', f); b.setAttribute('aria-pressed', si ? 'true' : 'false'); return b; };
/** Un día para elegir. El iPhone deja en blanco el que está vacío, así que se le escribe encima. */
function eligeDia(v, cambia) {
  const i = el('input'), n = el('span', 'nada', 'Elegí el día'), ver = () => { n.hidden = !!i.value; i.classList.toggle('vacio', !i.value); };
  i.type = 'date'; i.value = v || ''; i.setAttribute('aria-label', 'Para qué día'); i.onchange = i.oninput = () => { ver(); cambia(i.value); }; ver();
  return el('div', 'g det', el('div', 'dia', i, n));
}
/** 🗓️ Tus calendarios, para elegir con lo que ya tenés a la vista (Pablo, 27/12/2026). Se le pregunta a Google al abrir la tarea; no queda guardado. */
// 🎨 Google le pasa a los programas los colores viejos; en la pantalla del calendario muestra estos otros. Uno elegido a mano pasa igual.
const TONO = { '#ac725e': '#795548', '#d06b64': '#e67c73', '#f83a22': '#d50000', '#fa573c': '#f4511e', '#ff7537': '#ef6c00', '#ffad46': '#f09300', '#42d692': '#009688', '#16a765': '#0b8043', '#7bd148': '#7cb342', '#b3dc6c': '#c0ca33', '#fbe983': '#e4c441', '#fad165': '#f6bf26',
  '#92e1c0': '#33b679', '#9fe1e7': '#039be5', '#9fc6e7': '#4285f4', '#4986e7': '#3f51b5', '#9a9cff': '#7986cb', '#b99aff': '#b39ddb', '#c2c2c2': '#616161', '#cabdbf': '#a79b8e', '#cca6ac': '#ad1457', '#f691b2': '#d81b60', '#cd74e6': '#8e24aa', '#a47ae2': '#9e69af' };
/** El cuadradito con el color del calendario; con nombre, también cuál es. c = [nombre, color]. */
function elCal(c, nombre) {
  const i = el('i', 'cal'), k = String(c[1] || '').toLowerCase(); i.style.background = TONO[k] || k; i.title = c[0];
  return nombre ? el('span', 'encal', i, c[0]) : i;
}
const vistas = new Map(), diaMas = (f, n) => { const y = f.split('-').map(Number), h = new Date(y[0], y[1] - 1, y[2] + n); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); }, msDe = (f, h) => { const y = f.split('-').map(Number), z = (h || '00:00').split(':').map(Number); return new Date(y[0], y[1] - 1, y[2], z[0], z[1]).getTime(); };
const TIRA = 21, horaLocal = ms => { const h = new Date(ms); return String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0'); };
function miraCalendario(f) {
  const hoy = localDia(), ini = f && (f < hoy || f >= diaMas(hoy, TIRA)) ? diaMas(f, -1) : hoy, fin = diaMas(ini, ini === hoy ? TIRA : 3), v = vistas.get(ini);
  if (v && Date.now() - v.cuando < 180000) return v.p;
  const p = llamar('ver', msDe(ini), msDe(fin)).then(l => { if (!Array.isArray(l)) throw new Error('Google no contestó bien'); return l; }); vistas.set(ini, { p, cuando: Date.now() }); p.catch(() => vistas.delete(ini));
  return p;
}
const delDia = (l, f) => l.filter(e => e.d ? e.d <= f && f < e.h : e.i < msDe(diaMas(f, 1)) && e.f > msDe(f)).sort((a, b) => (a.i || 0) - (b.i || 0));
/** Las de ese día que tenés que hacer vos: sin vencimientos, mails que salen solos, cumpleaños ni feriados (Pablo, 30/12/2026). */
const tuyas = (l, f) => { const d = memo.leer('datos') || {}; return delDia(l, f).filter(e => !Isa.noEsTuya(d, e, f)); };
/** Lo que elegiste y todavía no guardaste, por tarea: no se pierde si la pantalla se actualiza. */
const borrador = new Map();
/** Prioridad, día, hora y quién, con un solo Guardar (Pablo, 27/12/2026): si falta algo no deja, y dice qué. Lo tuyo va a tu calendario; lo de los demás, si lo tildás. */
function arma(x, yo, guarda) {
  const sug = x.k === 'sug', a = x.a, dia0 = Isa.diaDe(x) || '', q0 = Isa.quienes(x).join(), p0 = x.p ? x.p : dia0 && (q0 || x.sola) ? 0 : null, hora0 = a ? horaLocal(a.ms) : horaLocal(Date.parse((dia0 || localDia()) + 'T09:00:00-03:00'));
  const rep0 = x.rep || '', b = borrador.get(yo) || { p: p0, f: dia0, h: hora0, q: new Set(Isa.quienes(x)), cal: null, r: rep0 }, f = [], falta = el('div', 's l det'), conDia = x.k !== 'ag' || !!a, conQuien = !sug;
  const lista = () => Isa.enLista([...b.q].join(',')).join(), mio = () => b.q.has('yo') && x.k !== 'cal', lejos = x.k === 'ag' && !a, alCal = () => !sug && !lejos && (!!a || mio() || b.cal === true), ms = () => msDe(b.f, b.h);
  const g = boton('💾 Guardar', 'm', () => {
    const q = lista(), o = [], cal = alCal(), nuevo = cal && !a ? Isa.conRep(x.t.replace(/\s*…$/, '').slice(0, 140) + (x.c ? ' · ' + x.c : ''), repite() ? b.r : '') : '';
    if (b.p !== (x.p || 0)) o.push('pri|' + x.id + '|' + (b.p || ''));
    if (!cal && conDia && b.f !== dia0) o.push('dia|' + x.id + '|' + b.f);
    if (conQuien && q !== q0) o.push('con|' + x.id + '|' + q);
    if (x.k === 'ag' && repite() && b.r !== rep0) o.push('rep|' + x.id + '|' + b.r);
    if (nuevo) o.push('agenda|' + x.id);
    borrador.delete(yo); guarda(o.join('¦'), nuevo || (a && ms() !== msDe(dia0, hora0)) ? ms() : 0, '✅ Guardado: ' + cuandoDia(b.f) + (cal ? ' a las ' + b.h : '') + (cal && b.r && repite() ? ', cada ' + b.r : '') + (conQuien && q ? ', ' + Isa.aCargo(q) : '') + (nuevo ? '. Va a tu calendario.' : '.'), nuevo);
  }), hora = el('input'), chk = el('input'), cajaChk = el('label', 'chk det', chk, el('span', '', x.k === 'cal' ? 'Ponerla también en el calendario de la app (ya está en Clientes Mios)' : 'Ponerla también en mi calendario')), tira = el('div', 'tira det'), deldia = el('div', 's l det'), dia = eligeDia(b.f, v => { b.f = v; ver(); });
  hora.type = 'time'; hora.value = b.h; hora.setAttribute('aria-label', 'A qué hora'); hora.onchange = hora.oninput = () => { b.h = hora.value; ver(); };
  chk.type = 'checkbox'; chk.checked = b.cal === true; chk.onchange = () => { b.cal = chk.checked; ver(); };
  // 🔁 Cada cuánto se repite (Pablo, 27/12/2026). Lo de los robots no: eso ya lo propone la app cada mes.
  const repite = () => (alCal() || lejos) && !x.sola && x.k !== 'cal' && !x.fijo, sel = el('select', 'det', ...[...new Set(['', 'semana', 'mes', 'año', rep0])].map(r => { const y = el('option', '', r ? '🔁 Se repite cada ' + r : 'No se repite'); y.value = r; return y; })), ojoRep = el('div', 's l det');
  sel.value = b.r || ''; sel.setAttribute('aria-label', 'Se repite'); sel.onchange = () => { b.r = sel.value; ver(); };
  const pinta = async () => {
    const f0 = b.f, hoy = localDia(); let l = null, l2 = null;
    if (!tira.childNodes.length) deldia.textContent = 'Mirando tu calendario…';
    try { l = await miraCalendario(); l2 = f0 && (f0 < hoy || f0 >= diaMas(hoy, TIRA)) ? await miraCalendario(f0) : l; } catch (e) { deldia.textContent = 'No pude mirar tu calendario: ' + e.message + '.'; return; }
    if (b.f !== f0) return;                                // ya elegiste otro
    const corre = tira.scrollLeft, nueva = !tira.childNodes.length; tira.replaceChildren(...Array.from({ length: TIRA }, (_, n) => { const k = diaMas(hoy, n), c = tuyas(l, k).length, t = ficha(cuandoDia(k).replace(/[.,]/g, ''), k === b.f, () => { b.f = k; const i = dia.querySelector('input'); i.value = k; i.classList.remove('vacio'); dia.querySelector('.nada').hidden = true; ver(); }); t.append(el('span', 's', c ? c + (c === 1 ? ' tarea' : ' tareas') : 'libre')); return t; }));
    tira.scrollLeft = corre; const s = tira.querySelector('.m'); if (nueva && s) tira.scrollLeft = s.offsetLeft - tira.offsetLeft - 60;
    if (!f0) { deldia.textContent = 'Tocá un día para ver qué tenés.'; return; }
    const de = delDia(l2, f0).filter(e => !(a && e.i === a.ms && e.t === a.titulo)), pisa = e => !e.d && alCal() && b.h && e.i < ms() + 1800000 && e.f > ms();
    const una = (e, nota) => el('div', pisa(e) && !nota ? 'mal' : '', e.c ? elCal(e.c) : '• ', (e.d ? '' : horaLocal(e.i) + ' ') + e.t + (pisa(e) && !nota ? ' ← a esa hora' : ''), nota ? el('span', 'dequien', ' · ' + nota) : e.c ? el('span', 'dequien', ' · ' + e.c[0]) : null);
    const dd = memo.leer('datos') || {}, mias = de.filter(e => !Isa.noEsTuya(dd, e, f0)), otras = de.filter(e => !mias.includes(e));
    deldia.replaceChildren(el('div', '', mias.length ? 'Ese día tenés ' + mias.length + (mias.length === 1 ? ' tarea:' : ' tareas:') : 'Ese día no tenés ninguna tarea.'), ...mias.map(e => una(e, '')), ...(otras.length ? [el('div', 'gr', 'También hay, sin que hagas nada:'), ...otras.map(e => una(e, Isa.noEsTuya(dd, e, f0)))] : []));
  };
  let visto = null;
  const ver = () => {
    const q = lista(), cal = alCal(), otro = (repite() && b.r !== rep0) || b.p !== p0 || b.f !== dia0 || q !== q0 || (a && b.h !== hora0) || (cal && !a), no = [];
    if (b.p !== p0 || b.f !== dia0 || q !== q0 || b.h !== hora0 || b.cal !== null || b.r !== rep0) borrador.set(yo, b); else borrador.delete(yo);
    if (b.p === null) no.push('la prioridad'); if (!b.f) no.push('el día'); if (cal && !b.h) no.push('la hora'); if (conQuien && !q && !x.sola) no.push('quién la hace');
    const ya = !no.length && (b.f < localDia() || (cal && (!a || ms() !== msDe(dia0, hora0)) && ms() <= Date.now()));
    falta.textContent = no.length ? 'Para guardar falta: ' + no.join(', ').replace(/, ([^,]*)$/, ' y $1') + '.' : ya ? (b.f < localDia() ? 'Ese día ya pasó: elegí otro.' : 'Esa hora ya pasó: elegí otra.') : otro ? '' : 'Está todo guardado.';
    falta.classList.toggle('mal', !!no.length || ya); g.disabled = !otro || !!no.length || ya;
    sel.hidden = !repite(); ojoRep.hidden = sel.hidden || !b.r; ojoRep.textContent = 'Cuando la marques como hecha, se agenda la que sigue.';
    hora.hidden = !cal; cajaChk.hidden = sug || !!a || lejos || mio();
    const v = b.f + '|' + b.h + '|' + cal; if (conDia && v !== visto) { visto = v; pinta(); }
  };
  const pris = [[1, ' 1'], [2, ' 2'], [3, ' 3'], [0, ' Sin prioridad']].map(([k, n]) => { const t = ficha(Isa.PUNTO[k] + n, b.p === k, () => { b.p = k; pris.forEach(y => { const si = y === t; y.classList.toggle('m', si); y.setAttribute('aria-pressed', String(si)); }); ver(); }); return t; });
  f.push(el('div', 's l det', 'Prioridad'), el('div', 'g cuatro det', ...pris));
  if (conQuien) f.push(el('div', 's l det', 'Quién la hace (puede ser más de uno)'), eligeQuien(b.q, ver));
  if (conDia) { dia.append(hora); f.push(el('div', 's l det', 'Para cuándo'), tira, dia, deldia, cajaChk, sel, ojoRep); } else f.push(sel, ojoRep);
  f.push(falta, el('div', 'g det', g)); ver();
  return f;
}
const localDia = () => { const h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); };
function anotacion(x, num, tras, donde) {
  const yo = (donde || '') + x.id;
  const p = Isa.plazo(x, new Date()), d = Isa.diaDe(x), sug = x.k === 'sug', t = el('div', 'an' + (x.p ? ' p' + x.p : ''));
  const quien = sug ? 'lo propone ' + Isa.AVATAR[x.de] : x.con ? 'A cargo: ' + Isa.nombrar(x.con) + (x.r ? ' · ya contestó ' + Isa.nombrar(Isa.contestaron(x).join(',')) : '') : x.sola ? 'lo hago yo' : 'sin asignar', caras = sug ? [x.de] : Isa.quienes(x);
  const enCal = d && !x.h && ((memo.leer('datos') || {}).cals || {})[x.k === 'cal' ? 'cal' : x.ms ? 'ag' : ''];      // en cuál de tus calendarios está
  const cuandos = [x.cr ? 'Creada el ' + Isa.ddmm(x.cr) : x.k === 'cal' && !enCal ? 'Del calendario' : '', d ? (enCal ? '' : x.ms ? '🗓️ En tu calendario: ' : '📅 Para el ') + cuandoDia(d) + (x.ms ? ' a las ' + new Date(x.ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '') + (x.rep ? ' · 🔁 cada ' + x.rep : '') : p ? '' : 'Sin agendar'];
  const cab = el('div', 'cab', num ? el('b', 'n', num + '.') : null, caras.length ? el('div', 'fila-caras' + (caras.length > 1 ? ' varias' : ''), ...caras.map(k => laCara(k))) : null,
    el('div', '', (x.p || !sug ? Isa.PUNTO[x.p || 0] + ' ' : '') + x.t, el('div', 's', [x.c, x.p || sug ? '' : 'sin prioridad', quien].filter(Boolean).join(' · ')), el('div', 's', enCal ? elCal(enCal, true) : null, cuandos.filter(Boolean).reverse().join(' · ')), d && d < localDia() ? el('div', 's ' + (p ? 'fuera' : 'mal'), '⚠️ ' + (p ? p.t : 'Ese día ya pasó') + '. Marcala como hecha o cambiale el día') : p ? el('div', 's ' + (p.mal ? 'mal' : p.falta ? 'falta' : 'ok'), (p.mal ? '⚠️ ' : p.falta ? '🕐 ' : '✔ ') + p.t) : null)), e = el('div', 's');
  let abierto = false;
  const asoma = () => { if (x.a && (x.a.atrasado || faltaLlave(x.a))) deAgenda(x, t, e, tras).forEach(y => t.insertBefore(y, e)); };      // esto espera algo tuyo: los botones van a la vista
  if (mias.some(m => (m.de === x.id || m.id + 'a' === x.id) && !m.listo)) e.textContent = 'Guardando…';
  if (fallos[yo]) { e.textContent = fallos[yo]; e.classList.add('mal'); }
  const manda = op => { if (tras) return hacerNota(t, e, ['pendiente', 'CUADERNO|' + op], tras); abierta = ''; borrador.delete(yo); cambiar(op, yo, x.id); }, guarda = async (ops, ms, dicho, nuevo) => {
    if (!tras) { abierta = ''; return cambiar(ops, yo, x.id, ms, dicho, nuevo); }
    if (ms) await hacerNota(t, e, nuevo ? ['agendar', nuevo, ms] : ['mover', x.id, 'a', ms], tras); if (ops && !/^⚠️/.test(e.textContent)) await hacerNota(t, e, ['pendiente', 'CUADERNO|' + ops], tras);
  }, abrir = () => {
    if (/^mia/.test(x.id)) return;                         // se está guardando: en un ratito se puede tocar
    t.querySelectorAll('.det').forEach(y => y.remove());
    if (abierto) { abierto = false; abierta = ''; borrador.delete(yo); delete t.dataset.abierta; asoma(); return; }
    abierto = true; abierta = yo; if (!tras) t.dataset.abierta = '1';
    const f = [];
    if (x.d) f.push(el('div', 's l det', x.d));
    if (/^https:\/\//.test(x.u || '')) { const n = enlace('📰 Leer la nota', x.u); n.className = 'mini det'; f.push(n); }
    if (x.k === 'ag') f.push(...deAgenda(x, t, e, tras));
    else f.push(el('div', 'g det', ...(sug ? [boton('✔ Implementar', 'm', () => manda('si|' + x.id)), boton('✖ No me sirve', '', () => manda('no|' + x.id))] : [boton('✔ Ya la hice', 'm', () => manda('hecho|' + x.id)), boton('🗑️ Borrar', '', () => manda('borrar|' + x.id))])));
    if (!x.fijo) f.push(...arma(x, yo, guarda));
    f.forEach(y => t.insertBefore(y, e));
  };
  cab.onclick = abrir; cab.setAttribute('role', 'button'); cab.tabIndex = 0; cab.onkeydown = y => { if (y.key === 'Enter') abrir(); };
  t.append(cab, e);
  if (!num && abierta === yo) abrir(); else asoma();
  return t;
}
const laCara = k => { const i = el('img', 'cara'); i.src = 'caras/' + (k === 'yo' ? 'pablo' : k) + '.svg'; i.alt = ''; return i; };
/** Quién la hace: marcás uno o varios. */
function eligeQuien(v, cambia) {
  return el('div', 'g caras det', ...[['yo', 'Yo'], ['daniela', 'Daniela'], ['jefe', 'Jefe'], ['diablo', 'Abogado'], ['vigia', 'Vigía'], ['sueldos', 'Cont. sueldos'], ['impuestos', 'Cont. impuestos'], ['tiempo', 'Cont. tiempo'], ['claude', 'Claude']].filter(([k]) => Isa.ASIGNA.includes(k) || v.has(k)).map(([k, n]) => {
    const b = ficha('', v.has(k), () => { if (!v.delete(k)) v.add(k); const si = v.has(k); b.classList.toggle('m', si); b.setAttribute('aria-pressed', String(si)); cambia(); });
    b.append(laCara(k), el('span', 's', n)); return b;
  }));
}
const cuandoDia = f => new Date(f + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('-', '/');
/** Algo agendado: la llave, hacerlo ahora, hecho y pasarlo de día. El calendario se toca con «mover», que no espera a la PC. */
const faltaLlave = a => !!a.llave && !a.llave.dada && !a.mandada && !a.llave.no;
function deAgenda(x, t, e, tras) {
  const a = x.a, f = []; if (!a) return [el('div', 's l det', x.ms > Date.now() + 58 * 86400000 ? 'Falta para eso. El día y la hora los cambiás en tu calendario, o acá cuando falten menos de dos meses.' : 'Todavía no está en tu calendario: aparece en un rato.')];
  if (sinHacer(a) || a.atrasado) f.push(el('div', 's mal det', sinHacer(a) ? 'Ya pasó y no se hizo.' : 'Quedó atrasado.'));
  const p = a.id && (a.llave || a.mandada || Isa.esVep(a.titulo)) ? pideLlave(a, e) : null, ya = p ? null : enlaceDe(a.titulo);
  if (p) { p.classList.add('det'); f.push(p); } if (ya) f.push(el('div', 'g det', ya));
  if (!a.id) return f.concat(el('div', 's l det', 'Lo pusiste vos en el calendario: se cambia ahí.'));
  const mueve = (...m) => hacerNota(t, e, ['mover', a.id, ...m], tras);
  f.push(el('div', 'g det', boton('✔ Hecho', 'm', () => mueve('hecho')), boton('⏩ Mañana', '', () => mueve('manana')), x.rep ? boton('✔ Hecho y no repetir más', 'w', () => hacerNota(t, e, ['mover', a.id, 'hecho'], tras, ['pendiente', 'CUADERNO|rep|' + a.id + '|'])) : null));      // primero deja de repetirse: así la PC, al verla hecha, no agenda otra
  return f;
}
async function hacerNota(t, e, pedido, tras, antes) {
  const bs = [...t.querySelectorAll('button,input,select')].filter(b => !b.disabled); bs.forEach(b => { b.disabled = true; }); e.textContent = 'Un segundo…'; abierta = '';
  try {
    if (antes) await llamar(...antes);
    await llamar(...pedido);
    if (pedido[0] === 'mover') { const d = memo.leer('datos') || {}, a = (d.agenda || []).find(y => y.id === pedido[1]); if (a) { if (pedido[2] === 'hecho') d.agenda = d.agenda.filter(y => y !== a); else { a.ms = pedido[2] === 'a' ? pedido[3] : a.ms + 86400000; a.atrasado = false; } memo.poner('datos', d); } }      // que no vuelva a mostrar el día viejo
    if (tras) { t.classList.add('ya'); t.querySelectorAll('.det').forEach(y => y.remove()); e.textContent = '✅ Listo'; } await inicio(); }
  catch (x) { e.textContent = '⚠️ No se hizo: ' + x.message; bs.forEach(b => { b.disabled = false; }); }
}
let verPropuestas = false;
/** Todo lo tuyo en una sola lista, por prioridad (Pablo, 26/12/2026). */
function tarjetaCuaderno(d) {
  const todas = Isa.abiertas(d), l = todas.filter(x => abierta === x.id || !Isa.repartida(x, new Date()) || (x.a && faltaLlave(x.a))), van = todas.length - l.length, sueltas = l.filter(x => x.k === 'sug' && !x.p), v = l.filter(x => !sueltas.includes(x)), pl = Isa.plazosDe(d), pd = Isa.plazosDia(d), llave = l.filter(x => x.a && faltaLlave(x.a)).length, viejas = l.filter(x => x.a && x.a.atrasado).length, sin = Isa.sinDia(d, new Date()).length;
  const caja = el('div', 'c'), t = el('details', 'pliega', el('summary', '', el('b', '', '📓 El cuaderno'), el('span', 's', v.length + ' para mirar'),
    llave || viejas || sin ? el('div', 's mal', '⚠️ ' + [llave ? llave + ' con llave pendiente' : '', viejas ? viejas + (viejas === 1 ? ' atrasada' : ' atrasadas') : '', sin ? sin + ' sin agendar' : ''].filter(Boolean).join(' · ')) : null), l.length ? null : el('div', 's', van ? 'Está todo repartido.' : 'Sin nada anotado. Decime «tomá nota» y lo que sea.'));
  if (v.length && !v.some(x => x.p)) t.append(el('div', 's l', 'Tocá cada una para ponerle prioridad. Sin día, el plazo es de 🔴 ' + pl[1] + ', 🟡 ' + pl[2] + ' o 🟢 ' + pl[3] + ' días. Con día, entra en plazo ' + pd[1] + ', ' + pd[2] + ' o ' + pd[3] + ' días antes.'), el('div', 's l', 'Cuando tiene día y alguien a cargo, sale de acá.'));
  [1, 2, 3, 0].forEach(k => { const g = v.filter(x => (x.p || 0) === k); if (g.length) t.append(...([el('div', 'gr', k ? Isa.PUNTO[k] + ' Prioridad ' + k : Isa.PUNTO[0] + ' Sin prioridad')]), ...g.map(x => anotacion(x))); });
  if (sueltas.length) { t.append(boton(verPropuestas ? 'Ocultar lo que proponen' : '💡 Ver lo que proponen (' + sueltas.length + ')', '', () => { verPropuestas = !verPropuestas; pintar(memo.leer('datos') || d, '', true); })); if (verPropuestas) t.append(...sueltas.map(x => anotacion(x))); }
  if (van) t.append(el('div', 's l', '👥 ' + (van === 1 ? 'Otra ya está repartida' : 'Otras ' + van + ' ya están repartidas') + ', con su día y quién las hace: están en El equipo, en la ficha de cada uno.'));
  t.open = !memo.leer('cuadernoCerrado'); t.ontoggle = () => memo.poner('cuadernoCerrado', !t.open); caja.append(t);      // queda como lo dejaste, en este dispositivo
  return caja;
}
/** Lo que hay que ver con Claude, listo para pegar en el chat. */
function copiaClaude() {
  const b = boton('📋 Copiar para Claude', 'm', async () => {
    const t = Isa.paraClaude(Isa.conClaude(memo.leer('datos') || {}));
    try { await navigator.clipboard.writeText(t); b.textContent = '✅ Copiado: pegalo en el chat'; }
    catch (x) { const a = el('textarea'); a.value = t; a.readOnly = true; a.rows = 8; a.style.width = '100%'; b.replaceWith(a); a.focus(); a.select(); }      // si no deja copiar, queda el texto marcado
    setTimeout(() => { b.textContent = '📋 Copiar para Claude'; }, 4000);
  });
  return b;
}
/** En la charla: la lista numerada, con los mismos botones. */
function listaCuaderno(ids) {
  if (!ids || !ids.length) return;
  const l = Isa.cuaderno(memo.leer('datos') || {});
  globos.append(el('div', 'c', ...ids.map((id, i) => { const x = l.find(y => y.id === id); return x ? anotacion(x, i + 1, true) : null; }), ids.every(id => { const x = l.find(y => y.id === id); return x && Isa.quienes(x).includes('claude'); }) ? copiaClaude() : null)); globos.scrollTop = globos.scrollHeight;
}
// 🔌 Prender la app de la PC (Pablo, 25/12/2026: sin el botón suelto). La PC contesta con un aviso «prender-…».
function tarjetaPC(d) {
  const p = memo.leer('prender'), contesto = (d.todas || []).some(n => n.id === 'prender-' + p), min = p ? (Date.now() - p) / 60000 : 99;
  const pedir = boton('🔌 Prender la app de la PC', '', () => mandar('prendé la app'));
  if (!p || contesto || min > 60) return pedir;
  return min < 6 ? el('div', 'c', '🔌 Se lo pedí a la PC. Te aviso cuando conteste.') : el('div', 'c', el('span', 'mal', '🔌 La PC no contestó.'), el('div', 's', 'Puede estar apagada, dormida o sin internet. Desde acá no la puedo encender.'), pedir);
}
/** Botón que abre la app de la PC (solo dentro de Meshnet). La contraseña se pone allá, nunca acá. */
// En el iPhone y el iPad un link común se abre en un Safari interno, donde no está la contraseña guardada en Chrome: ahí se abre con Chrome.
const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const conChrome = () => esIOS && memo.leer('navegador') !== 'safari';
function enlace(txt, url) {
  const a = el('a', 'b m w', txt); a.rel = 'noopener';
  if (!/^https?:\/\//.test(url)) return a;
  if (conChrome()) a.href = url.replace(/^http/, 'googlechrome'); else { a.href = url; a.target = '_blank'; }
  return a;
}
function tarjetaNavegador() {
  const s = el('select'); [['chrome', 'Chrome'], ['safari', 'Safari']].forEach(([k, t]) => s.append(new Option(t, k, false, (k === 'chrome') === conChrome())));
  s.onchange = () => memo.poner('navegador', s.value);
  return el('div', 'c', el('b', '', '🌐 Con qué navegador abro la app de la PC'), el('div', 'g', el('span', '', 'Abrir con'), s), el('div', 's l', 'Es para botones como «Hacerlo ahora» o «Dar la llave», que te llevan a la app de la PC. Elegí el navegador donde tenés guardada la contraseña, así entrás con tu cara. Vale para este dispositivo.'));
}
/** ▶️ Lo que largás vos desde la app de la PC: el botón va en la propuesta y también cuando ya está agendado. */
function enlaceDe(titulo) { const u = Isa.enlaceDe(memo.leer('datos') || {}, titulo); return u ? enlace('▶️ Hacerlo ahora', u) : null; }
function tarjeta(p, ahora, pc) {
  const dArg = pc && new Date(pc.ms - 3 * 36e5).toISOString().slice(0, 10);      // 🔌 ese día la PC ya va a estar prendida para otro robot
  if (pc && p.dias.some(d => d.fecha === dArg)) p = { ...p, sugerido: dArg }; else pc = null;
  const e = el('div', 's'), dia = el('select', 'w'), otro = el('input', 'w'), hora = el('input'), t = el('div', 'c p', el('b', '', '💡 ' + p.pregunta));
  p.lineas.forEach(l => {
    const n = el('span', '', l.nombre), v = el('span', '');
    if (l.nuevo) { n.append(el('span', 'mal', ' 📈 ' + (l.pct * 100).toFixed(1).replace('.', ',') + ' %')); v.append(el('span', 's', plata(l.antes) + ' → ')); }
    v.append(plata(l.nuevo || l.antes)); t.append(el('div', 'f', n, v));
  });
  p.dias.forEach(d => { const o = new Option(d.texto + ' · ' + (d.cosas ? d.cosas + (d.cosas === 1 ? ' tarea' : ' tareas') : 'libre') + (d.corte ? ' · último día' : '') + (d.fecha === p.sugerido ? (pc ? ' ← la PC ya va a estar prendida' : ' ← te sugiero') : ''), d.fecha); o.selected = d.fecha === p.sugerido; dia.append(o); });
  dia.append(new Option('Otro día…', ''));
  otro.type = 'date'; otro.min = p.hoy; otro.max = p.maximo; otro.value = p.sugerido; otro.hidden = true; hora.type = 'time'; hora.value = pc ? String(new Date(pc.ms).getHours()).padStart(2, '0') + ':' + String(new Date(pc.ms).getMinutes()).padStart(2, '0') : '09:00';
  dia.onchange = () => { otro.hidden = !!dia.value; };
  t.onchange = () => { t.dataset.tocado = '1'; };
  const mandar = accion => async () => {
    let ms = 0;
    if (accion === 'agendar') { ms = new Date((dia.value || otro.value) + 'T' + hora.value).getTime(); if (isNaN(ms)) { e.textContent = '⚠️ Elegí el día y la hora.'; return; } }
    await hacer(t, e, 'responder', p.clave, accion, ms);
  };
  if (p.lineas.length) t.append(el('div', 'f tot', el('span', '', 'Total'), el('span', '', plata(p.total))));
  t.append(el('div', 's', p.nota), el('div', 'g', p.evento === 'facturar' && ahora ? enlace('▶️ Hacerlo ahora', ahora.url) : enlaceDe(p.titulo), dia, otro, el('span', 's', 'A qué hora (la tuya)'), hora, boton('📅 Agendar', 'm w', mandar('agendar')), boton('⏰ Mañana me decís', 'w', mandar('despues'))), e);
  return t;
}
/** Un robot con llave al que ya le pasó la hora y sigue agendado: no se hizo. */
const sinHacer = a => !!a.llave && !a.llave.dada && !a.mandada && a.ms < Date.now() - 3e5;
/** Manda lo que tocaste, sin dejar tocar dos veces, y vuelve a mirar. */
async function hacer(t, e, f, ...a) {
  const bs = [...t.querySelectorAll('button')]; bs.forEach(b => { b.disabled = true; }); e.textContent = 'Un segundo…';
  try { const m = await llamar(f, ...a); delete t.dataset.tocado; localStorage.removeItem('datos'); aviso(m); await inicio(); }
  catch (x) { e.textContent = '⚠️ No se hizo: ' + x.message; bs.forEach(b => { b.disabled = false; }); }
}

// ---------------------------------------------------------------- ⚙️ configuración
async function config() {
  pantalla = 'config'; turno++; aviso(''); $('isa').hidden = true; charla.cortar = true;
  const volver = boton('← Volver', '', () => arrancar());
  cuerpo.replaceChildren(volver, el('p', 's', 'Un segundo…'));
  let r;
  try { r = await llamar('config'); } catch (e) { if (con()) cuerpo.replaceChildren(volver, el('div', 'c', '⚠️ ' + e.message), tarjetaVoz()); return; }
  if (pantalla !== 'config') return;
  const c = r.config, lista = (ops, v) => { const s = el('select'); ops.forEach(([k, t]) => s.append(new Option(t, k, false, k === v))); return s; };
  const cuartos = []; for (let m = 0; m < 1440; m += 15) { const x = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); cuartos.push([x, x]); }
  const hora = lista(cuartos, c.hora), hasta = lista(cuartos, c.hasta), finde = lista([['si_hay', 'Solo si hay algo'], ['siempre', 'Siempre'], ['nunca', 'Nunca']], c.finde),
    dia = lista([['1', 'Sí'], ['', 'No, todo en el saludo']], c.dia ? '1' : ''), e = el('div', 's');
  const guardar = async b => {
    b.disabled = true; e.textContent = 'Un segundo…';
    try { e.textContent = await llamar('guardar', { hora: hora.value, finde: finde.value, dia: !!dia.value, hasta: hasta.value }); } catch (x) { e.textContent = '⚠️ No se guardó: ' + x.message; }
    b.disabled = false;
  };
  const disp = el('div', 'c', el('b', '', '📱 Dispositivos conectados'));
  r.dispositivos.forEach(d => {
    const m = el('div', 's'), mio = d.id === r.yo;
    const mandar = accion => async b => {
      if (accion === 'quitar' && !b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '¿Seguro? Tocá otra vez'; return; }
      b.disabled = true;
      try { m.textContent = await llamar('dispositivo', d.id, accion); if (accion === 'quitar') return mio ? desconectar() : config(); if (accion !== 'probar') { await espera(1200); return config(); } } catch (x) { m.textContent = '⚠️ ' + x.message; }
      b.disabled = false;
    };
    disp.append(el('div', 'l', (d.silencio ? '🔕 ' : '') + d.nombre + (mio ? ' (este)' : ''), el('span', 's', d.desde ? ' desde el ' + d.desde : '')), el('div', 'g', boton('🔔 Probar', '', mandar('probar')), boton(d.silencio ? '🔔 Activar' : '🔕 Silenciar', '', mandar(d.silencio ? 'activar' : 'silenciar')), boton('✖ Quitar', '', mandar('quitar'))), m);
  });
  disp.append(el('div', 's l', '🔕 Silenciado sigue conectado y lo podés usar igual, pero no suena.'), el('div', 's l', 'Para conectar otro o resetear todos: app de la PC → 📱 Dispositivos.'));
  cuerpo.replaceChildren(volver, el('div', 'c', el('b', '', '☀️ Saludo y avisos'), el('div', 'g', el('span', '', '☀️ Saludo a las'), hora, el('span', '', 'Fin de semana'), finde,
    el('span', '', '💡 Avisos durante el día'), dia, el('span', '', 'Avisar hasta las'), hasta, boton('💾 Guardar', 'm w', guardar)),
    el('div', 's l', 'Es la hora de donde estás (' + r.zona.split('/').pop().replace(/_/g, ' ') + '). Puede llegar hasta 15 minutos después.'), e), disp, tarjetaCara(), ...(r.ia ? [tarjetaIA(r.ia)] : []), ...(esIOS ? [tarjetaNavegador()] : []), tarjetaVoz());
  cuerpo.querySelectorAll('.c').forEach(plegar);
}

/** 🔑 Activar la llave con la cara (cara.js). Un toque por paso: el iPhone pide un toque cada vez que muestra la cara. */
function tarjetaCara() {
  const m = el('div', 's l'), g = el('div'), dibujar = async () => {
    const d = memo.leer('datos') || {}, est = Cara.estado(d);
    const paso = (txt, f) => el('div', 'g', boton(txt, 'm w', async b => { b.disabled = true; m.textContent = 'Un segundo…'; try { m.textContent = await f(); } catch (x) { m.textContent = '⚠️ No salió: ' + Cara.motivo(x) + '.'; } dibujar(); }));
    if (!Cara.puede()) g.replaceChildren(el('div', 's l', 'Este dispositivo no lo permite.'));
    else if (est === 'nada') g.replaceChildren(paso('1. Crear la llave', async () => { await Cara.crear(); await Cara.mio(); return '✅ Creada. Falta activarla.'; }));
    else if (est === 'activa') g.replaceChildren(el('div', 'l ok', '✅ Activada. Cuando algo necesite tu llave, te muestro el botón.'));
    else if (!d.cara) g.replaceChildren(el('div', 's l', 'La PC todavía no me pasó lo que necesito. Prendela, esperá unos minutos y volvé a entrar acá.'));
    else if (est === 'creada') g.replaceChildren(paso('🙂 Activar', async () => { const x = await Cara.activar(d); await llamar('llave', 'cara_alta', '', x); return ''; }));
    else g.replaceChildren(el('div', 'l', 'Falta un paso en la PC: entrá a 📱 Dispositivos y fijate que el número sea este mismo.'), el('div', 'num', await Cara.codigo()),
      el('div', 'g', enlace('📱 Abrir Dispositivos', (d.app || '') + '/dispositivos')), paso('🔄 Ya lo activé', async () => { memo.poner('datos', sinQuitadas(await llamar('datos', Intl.DateTimeFormat().resolvedOptions().timeZone))); return Cara.estado(memo.leer('datos')) === 'activa' ? '' : 'Todavía no me llegó. Puede tardar un par de minutos.'; }),
      paso('Mandar el pedido de nuevo', async () => { await llamar('llave', 'cara_alta', '', await Cara.activar(d)); return 'Listo, lo mandé.'; }));
  };
  dibujar();
  return el('div', 'c', el('b', '', '🔑 Llave con la cara'), el('div', 's l', 'Aprobás acá mismo, sin entrar a la app de la PC. Tu clave de ARCA nunca sale de la PC.'), g, m);
}
/** ¿A esto agendado le falta la llave, y se la podés dar con la cara? */
const conCara = () => Cara.puede() && Cara.estado(memo.leer('datos')) === 'activa';
/** Mira tu cara y manda la llave. Sirve para lo de la pantalla y para los botones de la charla. */
function botonCara(a, listo, falla, txt) {
  return boton(txt ? txt : sinHacer(a) ? '🙂 Hacerlo ahora con mi cara' : '🙂 Dar la llave con mi cara', 'm w', async b => {
    b.disabled = true;
    try { const m = await llamar('llave', 'llave', a.id, await Cara.dar(memo.leer('datos'), a)); b.remove(); charla.fresco = inicio(); listo(m); }
    catch (x) { b.disabled = false; falla('⚠️ No te pude tomar la llave: ' + Cara.motivo(x) + '.'); }
  });
}
function pideLlave(a, e) {
  const l = a.llave || {}, ya = t => el('div', 'l ok', t);
  if (l.dada) return ya(l.fija ? '🔑 Ya tengo tu llave. Lo hago a esa hora, o cuando prendas la PC.' : '🔑 Ya tengo la llave: arranco sola a esa hora. Dejá la PC enchufada.');
  if (a.mandada) return ya('🔑 Ya me diste la llave. La PC la toma en unos minutos, si está prendida.');
  if (l.no) return el('div', 'l', '⚠️ ' + l.no);
  const ojo = l.cambio ? el('div', 'l', '⚠️ Cambió desde que me diste la llave. ' + l.cambio + ' Si está bien, dámela de nuevo.') : null;
  const ver = (l.detalle || []).map(([n, v]) => el('div', 'f', el('span', '', n), v ? el('span', '', plata(v)) : null));
  if (conCara() && (!a.llave || l.cara)) return el('div', '', ojo, ...ver, sinHacer(a) ? el('div', 'l', '🔑 Si me das la llave, lo hago ahora mismo, no hace falta agendarlo de nuevo. Dejá la PC prendida.') : null, el('div', 'g', botonCara(a, aviso, t => { e.textContent = t; })));
  if (a.llave && a.ms - Date.now() > 864e5) return el('div', 's l', '🔑 Ese día te pido la llave.');
  return a.llave ? el('div', '', el('div', 'l', a.atrasado ? '🔑 Prendé la PC y dame la llave: lo hago enseguida.' : '🔑 Prendé la PC y dame la llave: si no, no lo puedo hacer.'), el('div', 'g', enlace('🔑 Dar la llave', l.url))) : null;
}

// ---------------------------------------------------------------- 🎤 la charla con Daniela (lo que entiende está en isa.js)
// Error de iOS 27 (bugs.webkit.org 321436): si una escucha se corta con stop() o abort(), las siguientes quedan sordas hasta
// cerrar la app. Lo que anda: decir una frase, escuchar recién cuando termina, y dejar que la escucha termine SOLA. No agregar cortes.
const espera = ms => new Promise(s => setTimeout(s, ms));
// 🔊 Daniela no se inventa en el iPhone: suena lo que ya está grabado (voz.js). Lo tuyo lo graba la PC y llega por tu Google.
const CAJA_VOZ = 'voz', fijas = { indice: null, datos: null, cargando: null }, parlante = new Audio();
const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
/** Lo que dice siempre. Se baja una vez por versión y queda en el dispositivo. */
function cargarFijas() {
  if (!fijas.cargando) fijas.cargando = (async () => {
    const c = await caches.open(CAJA_VOZ), traer = async u => { const v = u + '?v=' + VOZ; let x = await c.match(v); if (!x) { x = await fetch(v); if (!x.ok) throw new Error('voz'); await c.put(v, x.clone()); } return x; };
    const [i, b] = await Promise.all([traer('voz/fijas.json'), traer('voz/fijas.bin')]);
    fijas.datos = new Uint8Array(await b.arrayBuffer()); fijas.indice = await i.json();
    for (const k of await c.keys()) if (/\/voz\/fijas\./.test(k.url) && !k.url.endsWith('?v=' + VOZ)) c.delete(k);
  })().catch(() => { fijas.cargando = null; });
  return fijas.cargando;
}
const mios = {};                                             // lo tuyo, ya grabado: clave → bytes
const dirMio = k => './mia/' + encodeURIComponent(k);
async function buscarMio(k) {
  if (mios[k]) return mios[k];
  const x = await (await caches.open(CAJA_VOZ)).match(dirMio(k));
  return x ? (mios[k] = new Uint8Array(await x.arrayBuffer())) : null;
}
const variantes = k => ['.', ',', '?', '!'].map(p => k.slice(0, -1) + p);
async function trozo(x) {
  for (const k of [x.k, ...variantes(x.k)]) { const f = fijas.indice[k]; if (f) return fijas.datos.subarray(f[0], f[0] + f[1]); const m = await buscarMio(k); if (m && m.length) return m; }
  return null;
}
/** Le pide a tu Google lo que falta. Lo que todavía no está grabado queda anotado y la PC lo graba cuando está prendida. */
async function pedirVoz(textos) {
  try {
    await cargarFijas(); if (!fijas.indice) return;
    const faltan = [], vistos = new Set();
    for (const t of textos) for (const x of Voz.trozos(t)) if (!vistos.has(x.k)) { vistos.add(x.k); if (!fijas.indice[x.k] && (x.mio || !variantes(x.k).some(k => fijas.indice[k])) && !(await buscarMio(x.k))) faltan.push(x.k); }
    for (let i = 0; i < faltan.length && i < 240; i += 60) {
      const r = await llamar('voz', faltan.slice(i, i + 60)), c = await caches.open(CAJA_VOZ);
      for (const k in r) { const b = deB64(r[k]); mios[k] = b; await c.put(dirMio(k), new Response(b)); }
    }
  } catch (e) { /* sin internet o con el GAS viejo: habla con lo que tiene */ }
}
/** Lo que seguramente va a tener que decir hoy, así ya está grabado cuando le hables. */
function anticipar(d) {
  const a = new Date(), l = [], oir = p => { const r = Isa.entender(p, null, d, a); l.push(r.voz); };
  ['qué tengo hoy', 'qué tengo mañana', 'qué tengo pasado mañana', 'qué tengo esta semana', 'qué me quedó pendiente', 'cuánto son las facturas', 'hacé las facturas'].forEach(oir);
  (d.nombres || []).forEach(c => l.push('Empecé a contar con \u2060' + c + '\u2060.', 'Listo, lo anoté para \u2060' + c + '\u2060.'));
  l.push(Isa.empezar(a, false, d, []).voz || '');
  d.agenda.slice(0, 40).forEach(x => ['.', ',', '?'].forEach(p => l.push('Paso \u2060' + Isa.limpiar(x.titulo) + '\u2060' + p)));
  return pedirVoz(l);
}
const minutosListo = (p, ms) => Promise.race([p, espera(ms)]);
/** Dice algo y espera a que termine de decirlo. Si no tiene la voz bajada, habla la del iPhone. */
async function decir(voz) {
  try {
    await minutosListo(cargarFijas(), 6000);
    if (fijas.indice) {
      const l = [];
      for (const x of Voz.trozos(voz)) {
        const b = await trozo(x) || (x.mio ? await trozo({ k: 'lo que ves en pantalla' + x.k.slice(-1) }) : null);
        if (!b) { pedirVoz([voz]); throw new Error('falta'); }
        l.push({ b, p: x.p });
      }
      if (await sonar(Voz.wav(l))) return true;
    }
  } catch (e) { /* sigue con la del iPhone */ }
  return decirIphone(Voz.hablado(voz.replace(/\u2060/g, '')));
}
function sonar(blob) {
  return new Promise(ok => {
    const u = URL.createObjectURL(blob), largo = (blob.size / 2 / Voz.HZ / velocidad()) * 1000;
    const fin = bien => { clearTimeout(reloj); clearTimeout(arranque); parlante.onended = parlante.onerror = parlante.onplaying = parlante.onpause = null; if (vieja) URL.revokeObjectURL(vieja); vieja = u; ok(bien); };
    const reloj = setTimeout(() => { parlante.pause(); fin(true); }, largo + 5000), arranque = setTimeout(() => { parlante.pause(); fin(false); }, 4000);
    parlante.onplaying = () => clearTimeout(arranque); parlante.onended = () => fin(true); parlante.onerror = () => fin(false);
    parlante.src = u; parlante.defaultPlaybackRate = parlante.playbackRate = velocidad(); parlante.preservesPitch = true;
    parlante.play().then(() => { parlante.onpause = () => { if (!parlante.ended) fin(true); }; }, () => fin(false));
  });
}
/** El iPhone solo deja sonar después de un toque: con este silencio queda habilitado para toda la charla. */
let vieja = '';      // el audio anterior se suelta recién cuando hay otro: si no, el parlante queda apuntando a nada
function habilitarParlante() { try { parlante.src = URL.createObjectURL(Voz.wav([{ b: new Uint8Array(200), p: '' }])); parlante.play().catch(() => {}); if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) {} }      // la voz propia también se habilita con el toque: la usa cebar()
function callar() { parlante.pause(); if (window.speechSynthesis) speechSynthesis.cancel(); }
let frase = null;                                            // guardada acá: si se pierde, el iPhone corta la voz
function decirIphone(txt) {
  return new Promise(ok => {
    if (!window.speechSynthesis) return ok(false);
    speechSynthesis.cancel();
    frase = new SpeechSynthesisUtterance(txt); frase.lang = 'es-AR'; frase.rate = velocidad();
    const reloj = setTimeout(() => { speechSynthesis.cancel(); ok(false); }, 4000 + txt.length * 150);   // si no avisa que terminó, traba las próximas
    frase.onend = () => { clearTimeout(reloj); ok(true); };
    frase.onerror = () => { clearTimeout(reloj); ok(false); };
    speechSynthesis.speak(frase);
  });
}
/** iOS 27 (bugs.webkit.org 321436): después de un audio, el micrófono queda abierto pero sordo. Lo único que lo evita es que hable la voz
 *  propia del iPhone justo antes de escuchar. Va a un volumen que no se oye: Pablo quiere escuchar solo a Daniela (29/12/2026). */
function cebar() {
  return new Promise(ok => {
    if (!window.speechSynthesis) return ok('sin voz');
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    frase = new SpeechSynthesisUtterance('Te escucho.'); frase.lang = 'es-AR'; frase.volume = 0.01;
    const reloj = setTimeout(() => { speechSynthesis.cancel(); ok('no avisó'); }, 4000);
    frase.onend = () => { clearTimeout(reloj); ok('bien'); };
    frase.onerror = x => { clearTimeout(reloj); ok('error ' + x.error); };
    speechSynthesis.speak(frase);
  });
}
/** Cómo le fue a cada escucha (sin lo que dijiste): para no arreglar el micrófono a ciegas. Se copia desde ⚙️. */
const anotarMic = x => memo.poner('mic', (memo.leer('mic') || []).concat({ cuando: new Date().toISOString().slice(0, 19), v: VERSION, ...x }).slice(-30));
/** Escucha una frase. No la corta mientras le llegue algo: si el iPhone no avisa que terminó, deja de esperar y lo cuenta en «trabado». */
function escuchar(mostrar) {
  return new Promise(ok => {
    const r = new (window.SpeechRecognition || window.webkitSpeechRecognition)(), pasos = [];
    let oyo = '', otras = [], fallo = '';
    const fin = trabado => { clearTimeout(reloj); clearTimeout(aviso); ok({ oyo, otras, fallo, pasos, trabado }); };
    const corta = () => { fin(!oyo); try { r.abort(); } catch (x) { /* ya estaba cortado */ } };      // si algo oyó, vale
    let reloj = setTimeout(corta, 20000), aviso = 0;         // 20 segundos sin novedades, no en total: cortarla la deja sorda
    r.lang = 'es-AR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 5;
    [['start', 'arrancó'], ['audiostart', 'micrófono abierto'], ['speechstart', 'oyó una voz']].forEach(([k, n]) => { r['on' + k] = () => { pasos.push(n); if (k === 'audiostart') { mostrar('Hablá ahora…'); aviso = setTimeout(() => { if (!oyo) mostrar('Hablá ahora… Si no aparece lo que decís, escribime acá abajo.'); }, 7000); } }; });
    r.onresult = x => {
      clearTimeout(reloj); reloj = setTimeout(corta, 20000);
      const l = [...x.results], k = Math.max(1, ...l.map(y => y.length)); oyo = l.map(y => y[0].transcript).join('');
      otras = Array.from({ length: k }, (z, i) => l.map(y => (y[i] || y[0]).transcript).join(''));       // lo que dudó: si no entiende lo primero, Daniela prueba lo demás
      mostrar('… ' + oyo); };
    r.onerror = x => { fallo = x.error; };
    r.onend = () => fin(false);
    try { r.start(); } catch (x) { fallo = x.message; fin(false); }
  });
}
const velocidad = () => Number((memo.leer('voz') || {}).ritmo2) || 1;

const charla = { activa: false, pausa: false, cortar: false, estado: { espera: null }, tocar: null, tocado: null, fresco: null, ocupada: false, historia: [] };
let globos, botonMic, botonBorrar, campo;
function armarPanel() {
  const t = el('input'), form = el('form', 'fila'); globos = el('div', 'charla');
  campo = t; t.placeholder = 'O escribile acá…'; t.enterKeyHint = 'send'; t.autocomplete = 'off'; t.style.textAlign = 'left';
  botonMic = boton('🎤 Hablar con Daniela', 'm', hablar);
  botonBorrar = boton('🗑️ Borrar la charla', '', () => { if (charla.activa || charla.ocupada) return; globos.replaceChildren(); charla.estado = { espera: null }; charla.historia = []; charla.pausa = false; botonBorrar.hidden = true; rotuloMic(); });
  botonBorrar.hidden = true;
  form.append(t, el('button', '', '➤'));
  form.onsubmit = ev => { ev.preventDefault(); const x = t.value.trim(); if (x) { t.value = ''; t.blur(); mandar(x); } };
  $('isa').replaceChildren(el('div', 'c', globos, botonMic, form, botonBorrar));
}
function globo(quien, txt, siNo, abrir, opciones, cara, deja) {
  if (!deja) globos.querySelectorAll('.g').forEach(x => x.remove());
  const g = el('div', 'globo ' + quien, txt); globos.append(g);
  if (siNo) globos.append(el('div', 'g', boton('✅ Sí', 'm', () => mandar('sí')), boton('✖ No', '', () => mandar('no'))));
  if (abrir) globos.append(el('div', 'g', enlace(abrir.txt, abrir.url)));
  (cara || []).slice(0, 4).forEach(a => globos.append(el('div', 'g', cara.length > 1 ? el('span', 'w', a.titulo.replace(' · ', ' de ')) : null, botonCara(a, m => globo('isa', m), t => globo('isa', t, false, null, null, [a])))));
  if (opciones) globos.append(el('div', 'g', ...opciones.map(o => boton(o, '', () => mandar(o)))));
  if (quien === 'isa' && !deja) { const f = faltaElegir(); if (f) globos.append(f); }
  while (globos.children.length > 200) globos.firstChild.remove();      // la charla entera (Pablo, 25/12/2026); se borra al empezar otra hablada o con 🗑️
  globos.scrollTop = globos.scrollHeight;
  return g;
}
/** Lo que falta para agendar, con botones: manda lo mismo que dirías (Pablo, 27/12/2026). */
function faltaElegir() {
  const e = charla.estado && charla.estado.espera; if (!e || e.tipo !== 'completar') return null;
  const F = e.falta, p = e.pedido, b = { p: null, q: new Set(), r: '' }, t = el('div', 'g elige'), junto = el('div', 'g'), caja = eligeDia('', () => ver()), dia = caja.querySelector('input'), hora = el('input'), dig = [], h2 = n => String(n).padStart(2, '0');
  const ver = () => { ok.disabled = (F.includes('dia') && !dia.value) || (F.includes('hora') && !hora.value) || (F.includes('pri') && b.p === null) || (F.includes('con') && !b.q.size); };
  const ok = boton('Seguir', 'm', () => {
    if (F.includes('dia')) { const [y, m, d] = dia.value.split('-').map(Number); dig.push('el ' + d + '/' + m + '/' + y); }
    if (F.includes('hora')) { const [h, m] = hora.value.split(':').map(Number); dig.push('a las ' + h + ':' + h2(m) + (h < 12 ? h ? ' de la mañana' : '' : h === 12 ? ' del mediodía' : '')); }
    if (F.includes('pri')) dig.push(b.p ? 'prioridad ' + b.p : 'sin prioridad');
    if (F.includes('con')) { const l = [...b.q].filter(k => k !== 'yo').map(k => Isa.GENTE[k].replace(/^el /, '')); dig.push(!l.length ? 'a cargo mío' : ('a cargo de ' + l.concat(b.q.has('yo') ? 'yo' : []).join(' y ')).replace(/ de (Vig|Jefe)/, ' del $1')); }
    if (b.r) dig.push('cada ' + b.r);
    mandar(dig.join(', '));
  });
  const con = (n, i) => el('label', 's', n, i);           // el iPhone no muestra nada en una hora vacía: arranca en las 9 (Pablo, 27/12/2026)
  dia.min = localDia(); hora.type = 'time'; hora.value = '09:00'; hora.setAttribute('aria-label', 'A qué hora'); hora.oninput = hora.onchange = ver;
  if (F.includes('dia')) junto.append(con('Qué día', caja.firstChild)); if (F.includes('hora')) junto.append(con('A qué hora', hora)); if (junto.childNodes.length) t.append(junto);
  if (F.includes('pri')) { const l = [1, 2, 3, 0].map(k => { const c = ficha(Isa.PUNTO[k] + (k ? ' ' + k : ' Sin prioridad'), false, () => { b.p = k; l.forEach(y => { y.classList.toggle('m', y === c); y.setAttribute('aria-pressed', String(y === c)); }); ver(); }); return c; }); t.append(el('div', 'g cuatro', ...l)); }
  if (F.includes('con')) t.append(eligeQuien(b.q, ver));
  if (!p.rep) { const s = el('select', '', ...['', 'semana', 'mes', 'año'].map(r => { const o = el('option', '', r ? '🔁 Se repite cada ' + r : 'Una sola vez'); o.value = r; return o; })); s.setAttribute('aria-label', 'Se repite'); s.onchange = () => { b.r = s.value; }; t.append(s); }
  t.append(ok); ver(); return t;
}
const conBotones = r => !r.fin && r.estado.espera && /^(confirmar|resumen)$/.test(r.estado.espera.tipo);

/** 🧠 Le pregunta a la IA qué quisiste decir. null = no contestó, llegó al tope o no sirve: valen las reglas. */
let iaDescansa = 0;
async function pensar(dicho, d, oido) {
  if (Date.now() < iaDescansa) return null;
  const g = globo('isa', 'Pensando…', false, null, null, null, true); g.classList.add('oyendo');
  try {
    const ahora = new Date(), x = await Promise.race([llamar('pensar', IA.SISTEMA, IA.mensaje(dicho, charla.estado, d, ahora, oido, charla.historia), IA.ESQUEMA), espera(12000)]);
    if (!x) return null;                                     // tardó demasiado
    if (x.no) { iaDescansa = Date.now() + (x.no === 'error' ? 60000 : 600000); return null; }
    const o = IA.leer(x.txt);
    return o && Isa.deIA(o, dicho, charla.estado, d, ahora);
  } catch (e) { iaDescansa = Date.now() + 60000; return null; }
  finally { g.remove(); }
}
/** Entiende, hace lo que confirmaste y devuelve qué contestar. */
async function responder(txt, otras, oido) {
  await Promise.race([charla.fresco, espera(7000)]);
  const d = memo.leer('datos');
  if (!d) return { decir: 'No pude leer tus datos. Fijate si tenés internet y probá de nuevo.', estado: { espera: null }, fin: true };
  d.conCara = conCara(); d.reloj = memo.leer('reloj'); d.tiempos = paraTiempo(d);
  const dicho = otras && otras.length ? otras : [txt];
  let r = Isa.entender(dicho, charla.estado, d, new Date(), oido);
  if (!r.tiempo && !IA.alcanza(dicho, charla.estado)) r = Isa.mejor(r, await pensar(dicho, d, oido));
  charla.estado = r.estado;
  if (r.verRatos) { abiertos.add('ratos'); if (pantalla === 'inicio') pintar(memo.leer('datos'), '', true); }
  if (r.tiempo) {
    if (r.anotar) { recordarOtro(r.anotar[0]); anotarTiempo(...r.anotar); }
    if (r.reloj) recordarOtro(r.reloj.cliente);
    if (r.reloj !== undefined) ponerReloj(r.reloj);
    if ((r.anotar || r.reloj !== undefined) && pantalla === 'inicio') pintar(memo.leer('datos'));
  }
  if (r.accion) {
    const g = globo('isa', 'Un segundo…');
    try { for (const x of r.ademas || []) await llamar(x.f, ...x.a);      // primero el calendario: si falla, no se tacha
      await llamar(r.accion.f, ...r.accion.a);
      try { for (const x of r.despues || []) await llamar(x.f, ...x.a); }      // prioridad y a cargo de quién: el evento ya está
      catch (x) { r = { ...r, listo: r.listo + ' Pero no pude guardar la prioridad ni quién la hace: ponéselas en el cuaderno.', listoVoz: 'Quedó agendado, pero sin la prioridad ni quién la hace. Ponéselas en el cuaderno.' }; }
      if (/^TIEMPO\|nada\|/.test(r.accion.a[0])) { noEraDeNadie(r.accion.a[0].slice(12)); memo.poner('datos', sinQuitadas(memo.leer('datos'))); }
      if (/^PRENDER\|/.test(r.accion.a[0])) { memo.poner('prender', Number(r.accion.a[0].slice(8))); [90, 200, 370].forEach(s => setTimeout(() => { if (pantalla === 'inicio' && !charla.activa) inicio(); }, s * 1000)); }
      r = { ...r, decir: r.listo, voz: r.listoVoz }; charla.fresco = inicio();
      if (conCara() && typeof r.accion.a[r.accion.a.length - 1] === 'number') { await Promise.race([charla.fresco, espera(8000)]); const p = Isa.pideLlave(memo.leer('datos'), r.accion.a[r.accion.a.length - 1]); if (p) { r = { ...r, ...p }; charla.estado = r.estado; } } }
    catch (x) { charla.estado = { espera: null }; r = { decir: 'No lo pude hacer: ' + x.message + '. Pedímelo de nuevo.', voz: 'No lo pude hacer. Pedímelo de nuevo.', estado: charla.estado }; }
    g.remove();
  }
  charla.historia = charla.historia.concat({ yo: txt, ella: r.decir }).slice(-6);      // para que la IA siga el hilo
  return r;
}
/** Lo que escribís o tocás. En medio de una charla hablada, la sigue. */
async function mandar(txt) {
  if (charla.activa) { charla.tocado = txt; callar(); if (charla.tocar) charla.tocar(); return; }
  if (charla.ocupada) return;
  charla.ocupada = true;
  try {
    globo('yo', txt);
    if (!charla.fresco) charla.fresco = inicio();
    const t0 = Date.now(), r = await responder(txt); contarUso(Date.now() - t0, r); globo('isa', r.decir, conBotones(r), r.abrir, r.opciones, r.cara); listaCuaderno(r.lista);
  } finally { charla.ocupada = false; botonBorrar.hidden = false; rotuloMic(); }
}
/** Cuando te muestra algo para marcar deja de escuchar; si tocás 🎤, siguen con lo mismo (Pablo, 29/12/2026). */
const enPausa = () => !!(charla.pausa && charla.estado && charla.estado.espera && charla.estado.espera.tipo !== 'mas');
function rotuloMic() { if (!charla.activa) botonMic.textContent = enPausa() ? '🎤 Seguir hablando' : '🎤 Hablar con Daniela'; }
/** Un toque y charlan: Daniela habla, escucha, contesta y vuelve a escuchar, hasta que te despedís o te quedás callado. */
async function hablar() {
  if (charla.activa) { charla.cortar = true; botonMic.textContent = 'Termino cuando te quedes callado…'; return; }
  if (charla.ocupada) return;
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) { globo('isa', 'Este dispositivo no me deja usar el micrófono, pero me podés escribir.'); return; }
  const sigue = enPausa();
  Object.assign(charla, { activa: true, cortar: false, tocado: null, pausa: false }, sigue ? {} : { estado: { espera: null }, historia: [] });
  const hoy = new Date().toDateString(), primera = memo.leer('charlaDia') !== hoy;
  memo.poner('charlaDia', hoy); habilitarParlante(); if (!sigue) globos.replaceChildren(); botonMic.textContent = '⏹ Terminar la charla'; botonBorrar.hidden = true;
  const antes = memo.leer('contadas') || [];
  let r = sigue ? null : Isa.empezar(new Date(), primera, memo.leer('datos'), antes); if (r) charla.estado = r.estado;
  if (r && r.cuenta) memo.poner('contadas', antes.concat(r.cuenta).slice(-120));
  charla.fresco = inicio(); let t0 = Date.now(), oye = null;
  try {
    for (;;) {
      if (r) {
      globo('isa', r.decir, conBotones(r), r.abrir, r.opciones, r.cara); listaCuaderno(r.lista);
      if (oye) { await oye; oye = null; }                     // si tocaste un botón, la escucha tiene que terminar sola antes de hablar; la respuesta ya se ve
      if (!charla.tocado) await decir(r.voz || r.decir);
      contarUso(Date.now() - t0, r); t0 = Date.now();
      if (r.fin || (charla.cortar && !charla.tocado)) break;
      if (r.estado && r.estado.espera && r.estado.espera.tipo === 'completar') charla.pausa = true;
      if (charla.pausa && !charla.tocado) break;              // hay algo para marcar: el micrófono no se abre
      }
      let txt = charla.tocado, otras = null, oido = false;
      if (!txt) {
        const cebo = await cebar(); await espera(400);
        if (charla.tocado) txt = charla.tocado;               // tocó o escribió mientras tanto
        else {
        const g = globoEscucha();
        oye = escuchar(x => { g.textContent = x; });
        const t1 = Date.now(), o = await Promise.race([oye, new Promise(ok => { charla.tocar = () => ok(null); })]);
        charla.tocar = null; g.remove(); txt = charla.tocado;
        if (!txt && o) {
          anotarMic({ cebo, pasos: o.pasos.join(' → '), oyo: o.oyo.length, fallo: o.fallo, trabado: o.trabado, seg: Math.round((Date.now() - t1) / 1000) });
          if (o.trabado) {                                    // probar otra vez no sirve: queda sordo hasta cerrar la app. Se sigue escribiendo, sin perder el hilo
            charla.cortar = true;
            globo('isa', 'El iPhone abrió el micrófono pero no me pasó tu voz: no es que no te entienda. Escribime, o dictame con el 🎤 del teclado, y seguimos desde acá. Para volver a hablar, cerrá la app del todo y abrila.');
            globos.append(el('div', 'g', boton('⌨️ Escribir o dictar', 'm', () => campo.focus()))); globos.scrollTop = globos.scrollHeight; break;
          }
          if (/not-allowed/.test(o.fallo)) { globo('isa', 'No tengo permiso para el micrófono. Se cambia en Ajustes → Daniela.'); charla.cortar = true; break; }
          if (!o.oyo) { globo('isa', 'No escuché nada, así que corto acá. Tocá 🎤 cuando quieras.'); charla.cortar = true; break; }
          txt = o.oyo; otras = o.otras; oido = true;
        }
        }
      }
      if (!txt) break;                                        // ya le dijo por qué corta
      charla.tocado = null; globo('yo', txt);
      r = await responder(txt, otras, oido);
    }
  } finally { soltarUso(true); mandarTiempos(); charla.activa = false; charla.tocar = null; rotuloMic(); botonBorrar.hidden = false; }
}
function globoEscucha() { const g = el('div', 'globo yo oyendo', 'Hablá ahora…'); globos.append(g); globos.scrollTop = globos.scrollHeight; return g; }

/** 💰 Lo que va gastando el equipo en IA, y cuánto puede: se escribe o se sube y baja (Pablo, 26/12/2026). */
const TOPE_IA = 50, conComa = n => n ? n.toFixed(2).replace('.', ',') : '';
function monto(v, paso, vacio, cambio, tope) {
  const i = el('input'), num = () => { const t = i.value.trim().replace(',', '.'); return t === '' ? 0 : /^\d+(\.\d{0,2})?$/.test(t) ? +t : NaN; };
  i.inputMode = 'decimal'; i.autocomplete = 'off'; i.placeholder = vacio; i.value = conComa(v); i.oninput = cambio;
  const mueve = s => { const n = num() || 0, k = Math.round(paso * 100), c = Math.round(n * 100), r = s > 0 ? (Math.floor(c / k) + 1) * k : (Math.ceil(c / k) - 1) * k; i.value = conComa(Math.min((tope || TOPE_IA) * 100, Math.max(0, r)) / 100); cambio(); };
  const b = (t, s, n) => { const x = boton(t, '', () => mueve(s)); x.setAttribute('aria-label', n); return x; };
  return { num, caja: el('div', 'monto', b('▼', -1, 'Bajar'), i, b('▲', 1, 'Subir')) };
}
/** Un renglón para cambiar un límite: ▼ número ▲ y, si es de un avatar, «Extra» (gastar una vez aunque se pase; vale 24 horas). */
function renglonMonto(q, nombre, v, paso, si, manda) {
  const g = boton('💾 Guardar', 'm', () => manda((q === 'fijo' ? 'fijo|' : q ? 'tope|' + q + '|' : 'mes|') + (m.num() ? m.num().toFixed(2) : ''))), e = el('div', 's mal');
  const tope = q === 'fijo' ? 500 : TOPE_IA, m = monto(v, paso, 'Sin límite', () => { const n = m.num(), mal = !(n <= tope) || ((!q || q === 'fijo') && !n); g.hidden = n === v; g.disabled = mal; e.textContent = mal ? 'Poné un número entre 0,01 y ' + tope + '.' : ''; }, tope);
  g.hidden = true;
  const x = q && q !== 'fijo' ? boton(si ? '✔ Extra' : 'Extra', si ? 'm' : '', () => manda((si ? 'quitar|' : 'permiso|') + q)) : null; if (x) x.setAttribute('aria-label', (si ? 'Quitarle' : 'Darle') + ' permiso para gastar una vez de más: ' + nombre);
  return [el('div', 'fg', el('div', '', nombre), m.caja, x), e, g];
}
const abiertos = new Set(); let avisoEquipo = '';
const nombreMes = m => { const t = new Date(m + '-15T12:00').toLocaleDateString('es-AR', { month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const quienSoy = c => c || 'Sin cliente';
/** El tiempo de uno, por cliente, y qué hizo. */
function suTiempo(q, x, clientes, mm) {
  const t = el('div', 'an', el('b', '', '⏱️ ' + nombreMes(mm.mes) + ': ' + hs(x.m)), ...clientes.map(([c, m]) => par(quienSoy(c), hs(m) + ' · ' + Math.round(m / x.m * 100) + ' %', ' s')));
  if (x.x) t.append(el('div', 's mal', '⚠️ ' + x.x + (x.x === 1 ? ' corrida que falló' : ' corridas que fallaron o frenaste') + ': ' + hs(x.mx || 0)));
  if (!x.h) return t;
  const k = 'hizo' + q, det = el('details', 'mas', el('summary', 's', 'Ver qué hizo'), ...x.h.map(([r, l]) => el('div', 'an', el('div', '', r), ...l.map(([c, b, mal, m]) => par(quienSoy(c), [b ? b + ' bien' : '', mal ? mal + ' mal' : '', hs(m)].filter(Boolean).join(' · '), ' s')))));
  det.open = abiertos.has(k); det.ontoggle = e => { e.stopPropagation(); if (det.open) abiertos.add(k); else abiertos.delete(k); }; t.append(det);
  return t;
}
const cuantosErrores = n => n + (n === 1 ? ' error detectado' : ' errores detectados');
/** ¿Dijiste que no era un error? Vale lo último que tocaste, aunque la PC todavía no lo haya tomado. */
function anulado(d, id, de) { const c = (d.cola || []).filter(x => x.t === 'ERRORES|no|' + id || x.t === 'ERRORES|si|' + id).pop(); return c ? /\|no\|/.test(c.t) : !!de; }
/** 🎯 Lo que encontró este mes. El Vigía y el Jefe no buscan errores: lo suyo son las novedades y las mejoras (Pablo, 26/12/2026). */
function susErrores(q, x, mm, anula) {
  if (!mm || /^(pablo|daniela|tiempo)$/.test(q)) return [];
  const d = memo.leer('datos') || {}, mes = '🎯 ' + nombreMes(mm.mes) + ': ';
  if (/^(jefe|vigia)$/.test(q)) return [el('div', 'an', el('b', '', mes + (x.a || 'todavía sin informe')))];
  const l = (x.e || []).map(y => ({ id: y[0], c: y[1], t: y[2], dia: y[3], no: anulado(d, y[0], y[4]) })), n = l.filter(y => !y.no).length;
  return [el('div', 'an', el('b', '', mes + (n ? cuantosErrores(n) : 'ningún error detectado')), mm.ed ? el('div', 's', 'Se cuentan desde el ' + Isa.ddmm(mm.ed) + '.') : null,
    ...l.map(y => el('div', 'ren err' + (y.no ? ' s' : ''), el('div', '', (y.no ? '✖ ' : '') + y.t, el('div', 's', quienSoy(y.c) + ' · ' + Isa.ddmm(y.dia) + (y.no ? ' · no cuenta' : ''))), boton(y.no ? 'Sí era un error' : 'No era un error', '', () => anula(y.id, !y.no)))),
    l.length ? el('div', 's l', 'El detalle, con nombres e importes, está en el informe de la PC.') : null)];
}
/** 📌 Lo que no tenés que hacer vos, dicho al lado. */
const notaDe = (d, t, f) => { const x = Isa.quienHace(d, t, f); return x.h ? '✅ Ya está hecha' : { solo: '🤖 Sale solo', cliente: '👤 Lo manda el cliente' }[x.q] || ''; };
/** ⏰ El contador del tiempo: lo que vence en los próximos días, del calendario Clientes Mios. */
function loQueViene(d) {
  const l = [...d.tareas.map(x => ['hoy', x, notaDe(d, x, Isa.localIso(new Date()))]), ...d.proximas.map(x => [cuandoDia(x.dia), x.titulo, notaDe(d, x.titulo, x.dia)])];
  return el('div', 'an', el('b', '', '⏰ Los próximos 7 días'), ...(l.length ? l.map(([a, b, n]) => el('div', 's', a + ' · ' + b + (n ? ' · ' + n : ''))) : [el('div', 's', 'No hay nada en el calendario.')]), el('div', 's l', 'El tiempo de todos lo junta en 📊 El mes, más abajo.'));
}
let mesVisto = '';
/** 📊 Cómo se reparte el tiempo del mes: por quién y por cliente. */
function balance(d, gente) {
  const ms = d.equipo.meses, m = ms.find(x => x.mes === mesVisto) || ms[0], us = n => 'US$ ' + (conComa(n) || '0,00'), g = Isa.gasto(d, new Date()), t = el('details', 'mi', el('summary', '', el('div', 'q', el('b', '', '📊 El mes, entre todos'), el('div', 's', 'Quién ocupa el tiempo, en qué cliente, y qué cuesta.'))));
  const otros = q => ((g && g.quien.find(x => x.q === q)) || {}).n || (q === 'sin' ? 'Robots sin dueño' : q), de = q => (gente.find(x => x.q === q) || {}).n || otros(q)[0].toUpperCase() + otros(q).slice(1);
  const total = m.c.reduce((s, x) => s + Object.values(x[3]).reduce((a, b) => a + b, 0), 0), con = m.c.filter(x => x[0]), suma = x => Object.values(x[3]).reduce((a, b) => a + b, 0), conCli = con.reduce((s, x) => s + suma(x), 0), ia = m.c.reduce((s, x) => s + x[2], 0), pc = n => total ? Math.round(n / total * 100) + ' %' : '';
  t.open = abiertos.has('balance'); t.ontoggle = () => { if (t.open) abiertos.add('balance'); else abiertos.delete('balance'); };
  if (ms.length > 1) t.append(el('div', 'g', ...ms.slice().reverse().map(x => ficha(nombreMes(x.mes), x === m, () => { mesVisto = x.mes; t.replaceWith(balance(d, gente)); }))));
  t.append(el('div', 'an', el('b', '', nombreMes(m.mes)), par('Tiempo de todos', hs(total)), par('Con clientes', hs(conCli) + ' · ' + pc(conCli), ' s'), par('Ingreso', us(m.c.reduce((s, x) => s + x[1], 0))), par('Gasto de IA', us(ia)), par('Errores detectados', String(m.c.reduce((s, x) => s + (x[4] || 0), 0))), g && g.fijo ? par('Tu suscripción de Claude', us(g.fijo)) : null));
  const barra = n => { const b = el('div', 'barra'), i = el('i'); i.style.width = (total ? n / total * 100 : 0) + '%'; b.append(i); return b; };
  t.append(el('div', 'an', el('b', '', 'Por integrante'), ...Object.entries(m.g).sort((a, b) => (b[1].m || 0) - (a[1].m || 0) || (b[1].u || 0) - (a[1].u || 0)).map(([q, x]) => { const n = m.c.filter(y => y[0] && y[3][q]).length;
    return el('div', 'ren', par(de(q), x.m ? hs(x.m) + ' · ' + pc(x.m) : 'sin tiempo medido'), x.m ? barra(x.m) : null, el('div', 's', [n ? n + (n === 1 ? ' cliente' : ' clientes') : '', x.u ? 'IA ' + us(x.u) + (ia ? ', ' + Math.round(x.u / ia * 100) + ' % del gasto' : '') : q === 'pablo' ? '' : 'sin gasto de IA', (k => k ? '🎯 ' + cuantosErrores(k) : '')((x.e || []).filter(y => !anulado(d, y[0], y[4])).length), x.x ? x.x + (x.x === 1 ? ' falla' : ' fallas') : ''].filter(Boolean).join(' · '))); })));
  t.append(el('div', 'an', el('b', '', 'Por cliente'), ...m.c.slice().sort((a, b) => !a[0] - !b[0] || suma(b) - suma(a)).map(x => { const s = suma(x), yo = x[3].pablo || 0;
    return el('div', 'ren', par(quienSoy(x[0]), s ? hs(s) + ' · ' + pc(s) : 'sin tiempo'), s ? barra(s) : null, el('div', 's', [x[1] ? 'Paga ' + us(x[1]) : '', yo >= 10 && x[1] ? us(x[1] / yo * 60) + ' por hora tuya' : '', x[2] >= 0.005 ? 'IA ' + us(x[2]) : '', x[4] ? '🎯 ' + cuantosErrores(x[4]) : ''].filter(Boolean).join(' · ')), Object.keys(x[3]).length ? el('div', 's', Object.entries(x[3]).map(([q, n]) => de(q) + ' ' + hs(n)).join(' · ')) : null); })));
  t.append(el('div', 's l', (m.prueba ? nombreMes(m.mes) + ' es un mes de prueba: tiene las corridas de cuando armamos los robots. ' : '') + 'El tiempo de los robots incluye las corridas que fallaron. El de Daniela es lo que duran las charlas.'));
  return t;
}
/** Lo que un avatar hace todos los meses: cómo va el mes que se está cerrando, cliente por cliente. */
function tareaFija(x) {
  const van = x.l.filter(y => y.f).length, todo = van === x.l.length, t = el('div', 'an', el('div', '', '🔁 ' + x.t), el('div', 's', x.cu));
  if (x.l.length === 1 && !x.l[0].c) t.append(el('div', 's ' + (todo ? 'ok' : ''), nombreMes(x.mes) + ': ' + (todo ? '✔ hecho el ' + Isa.ddmm(x.l[0].f) : x.ag ? '📅 agendado para el ' + cuandoDia(x.ag) : 'todavía no se hizo')));
  else t.append(el('div', 's ' + (todo ? 'ok' : ''), nombreMes(x.mes) + ': ' + (todo ? '✔ hecho' : van + ' de ' + x.l.length)), ...x.l.map(y => el('div', 'f s', el('span', '', y.c), el('span', '', y.f ? (y.s || '✔') + ' ' + Isa.ddmm(y.f) : 'falta'))));
  return t;
}
/** ⏱️ Tus horas y tu ingreso del mes (lo calcula la PC, igual que en la pantalla Valor hora). */
function lasHoras(d) {
  const h = (d.equipo || {}).horas, us = n => 'US$ ' + (conComa(n) || '0,00'), f = par, r = memo.leer('reloj') ? null : tarjetaReloj(d);
  if (r) { r.className = 'an'; }
  const sin = ratosSin(d); if (sin) sin.className = 'an';
  if (!h) return [sin, r].filter(Boolean);
  const otras = h.otros.reduce((s, x) => s + x[1], 0), rep = h.act + h.pas, pc = n => Math.round(n / rep * 100) + ' %';
  const det = el('details', 'mas', el('summary', 's', 'Ver por cliente'), ...h.cli.map(([n, m, u]) => f(n, (m ? hs(m) : 'sin medir') + (u ? ' · ' + us(u) : ''), ' s')));
  det.open = abiertos.has('horas'); det.ontoggle = e => { e.stopPropagation(); if (det.open) abiertos.add('horas'); else abiertos.delete('horas'); };
  return [el('div', 'an', el('b', '', '⏱️ ' + nombreMes(h.mes) + ', hasta ahora'), f('Mis horas', hs(h.min + otras)), f('Con clientes', h.min ? hs(h.min) : '0 min', ' s'), f('Sin cliente', hs(otras), ' s'), f('Los robots', hs(h.rob)), f('Ingreso total', us(h.usd)),
    ...(h.rep && rep ? [f('Activo', us(h.act) + ' · ' + pc(h.act), ' s'), f('Pasivo', us(h.pas) + ' · ' + pc(h.pas) + ' (meta ' + h.meta + ' %)', ' s')] : [el('div', 's l', 'Activo y pasivo: todavía no lo puedo repartir, porque casi no hay horas medidas con clientes.')]),
    h.rep && rep && h.usd - rep > 0.5 ? el('div', 's', 'Falta repartir ' + us(h.usd - rep) + ': son clientes sin horas medidas.') : null, h.prov ? el('div', 's', 'Los honorarios son provisorios: van los últimos que facturaste.') : null, h.prueba ? el('div', 's', 'Es un mes de prueba: cuenta de verdad desde el 01/' + h.desde.slice(5) + '.') : null, det), sin, r].filter(Boolean);
}
/** 👥 El equipo: qué tiene asignado cada uno y cuánto gasta (Pablo, 26/12/2026). Los nombres son los de Avatares/Equipo.json de la PC. */
const EQUIPO = [['pablo', 'Pablo', 'CEO'], ['daniela', 'Daniela', 'Asistente personal'], ['jefe', 'Jefe de procesos', 'Mano derecha de Pablo'], ['diablo', 'Abogado del diablo', 'Busca errores antes de presentar'], ['vigia', 'Vigía', 'Te avisa si cambia una norma'], ['sueldos', 'Contador de sueldos', 'Empleado'], ['impuestos', 'Contador de impuestos', 'Empleado'], ['tiempo', 'Contador del tiempo', 'Empleado'], ['claude', 'Claude', 'Arma la app con vos']];
const hs = m => m >= 59.5 ? Math.floor(Math.round(m) / 60) + ' h ' + String(Math.round(m) % 60).padStart(2, '0') : m >= 1 ? Math.round(m) + ' min' : 'menos de 1 min', par = (a, b, k) => el('div', 'f' + (k || ''), el('span', '', a), el('span', '', b));
function tarjetaEquipo(d) {
  const g = Isa.gasto(d, new Date()), todas = Isa.abiertas(d), us = n => conComa(n) || '0,00', caja = el('div', 'c'), e = el('div', 's', avisoEquipo), cu = n => n + (n === 1 ? ' tarea' : ' tareas');
  const manda = async (o, marca) => {
    const bs = [...caja.querySelectorAll('button,input')].filter(b => !b.disabled); bs.forEach(b => { b.disabled = true; }); e.textContent = 'Un segundo…';
    try { await llamar('pendiente', (marca || 'PRESUPUESTO|') + o); avisoEquipo = '✅ Guardado'; setTimeout(() => { avisoEquipo = ''; }, 5000); await inicio(); } catch (x) { bs.forEach(b => { b.disabled = false; }); e.textContent = '⚠️ No se guardó: ' + x.message; }
  };
  const anula = (id, no) => manda((no ? 'no|' : 'si|') + id, 'ERRORES|');
  const t = el('details', 'pliega', el('summary', '', el('b', '', '👥 El equipo'), g ? el('span', 's', 'Gastó US$ ' + us(g.van) + (g.tope ? ' de ' + us(g.tope) : '')) : null));
  const eq = d.equipo || {}, mm = (eq.meses || [])[0], gente = EQUIPO.map(([q, n, rol]) => (eq.gente || []).find(x => x.q === q) || { q, n, rol, d: '' });
  gente.forEach(({ q, n: nombre, rol, d: corta }) => {
    const suyo = (mm && mm.g[q]) || {}, clientes = mm ? mm.c.filter(x => x[3][q]).map(x => [x[0], x[3][q]]).sort((a, b) => b[1] - a[1]) : [];
    const suyas = todas.filter(x => x.k !== 'sug' && (Isa.quienes(x).includes(q === 'pablo' ? 'yo' : q) || (q === 'daniela' && x.k === 'ag' && x.sola))), prop = todas.filter(x => x.k === 'sug' && x.de === q), x = (g && g.quien.find(y => y.q === q)) || {}, i = el('img', 'cara'); i.src = 'caras/' + q + '.svg'; i.alt = '';
    const fijas = (((d.equipo || {}).fijas || {})[q]) || [], gasta = !g ? '' : q === 'pablo' ? (g.fijo ? ' · Claude ' + us(g.fijo) + ' por mes' : '') : q === 'claude' ? '' : !x.usd && /^(sueldos|impuestos|tiempo)$/.test(q) ? ' · no gasta IA' : ' · gastó ' + us(x.usd) + (x.tope ? ' de ' + us(x.tope) : '');
    const cuantas = [fijas.length ? fijas.length + (fijas.length === 1 ? ' fija' : ' fijas') : '', suyas.length ? (fijas.length ? suyas.length + ' extra' : cu(suyas.length)) : ''].filter(Boolean).join(' y ') || (suyo.h ? suyo.h.length + (suyo.h.length === 1 ? ' tarea hecha' : ' tareas distintas hechas') : q === 'tiempo' ? 'Trabaja de fondo' : 'Sin tareas');
    const buenos = (suyo.e || []).filter(y => !anulado(d, y[0], y[4]));
    const m = el('details', 'mi', el('summary', '', i, el('div', 'q', el('b', '', nombre), el('div', 's', rol), el('div', 's', (suyo.m ? '⏱️ ' + hs(suyo.m) + ' · ' : '') + cuantas + (prop.length ? ' · propone ' + prop.length : '') + gasta), buenos.length ? el('div', 's ok', '🎯 ' + cuantosErrores(buenos.length)) : null, x.pide ? el('div', 's mal', '⚠️ Te pide permiso para gastar') : null)));
    m.open = abiertos.has(q); m.ontoggle = () => { if (m.open) abiertos.add(q); else abiertos.delete(q); };
    if (corta) m.append(el('div', 's l', corta));
    m.append(...(q === 'pablo' ? lasHoras(d) : clientes.length ? [suTiempo(q, suyo, clientes, mm)] : []), ...(q === 'tiempo' ? [loQueViene(d)] : []), ...(q === 'claude' ? [] : susErrores(q, suyo, mm, anula)), ...fijas.map(tareaFija), ...((fijas.length || q === 'pablo') && suyas.length + prop.length ? [el('div', 'gr', q === 'pablo' ? '📌 Mis tareas' : 'Extra')] : []), ...[...suyas, ...prop].map(y => anotacion(y, 0, false, q)));
    const he = q === 'pablo' ? Isa.cuaderno(d).filter(y => y.h) : []; if (he.length) m.append(el('details', 'mas', el('summary', 's', 'Ver lo hecho (' + he.length + ')'), ...he.map(y => el('div', 's', '✔ ' + y.h.slice(0, 5) + ' · ' + y.t))));
    if (q === 'claude' && suyas.length) m.append(copiaClaude());
    if ((d.informes || {})[q]) m.append(boton('📄 Su último informe', '', () => { mandar('pasame el informe del ' + (q === 'jefe' ? 'jefe' : 'vigía')); $('isa').scrollIntoView({ behavior: 'smooth' }); }));
    if (g && q === 'pablo') m.append(...renglonMonto('fijo', 'Claude, por mes', g.fijo || 0, 1, 0, manda), el('div', 's l', 'Es tu suscripción, en dólares. No entra en el límite del equipo: con ella, este mes son ' + us(g.van + (g.fijo || 0)) + '.'));
    else if (g && /^(jefe|diablo|vigia)$/.test(q)) m.append(...renglonMonto(q, 'Límite por mes', x.tope || 0, 0.1, x.si, manda), el('div', 's l', (x.ult ? 'La última vez costó ' + us(x.ult) + '. ' : '') + '«Extra» lo deja gastar una vez aunque se pase; vale 24 horas.'));
    if (q === 'daniela') m.append(el('div', 's l', 'Entre sus tareas están las que hace sola, con la PC prendida. Su límite de gasto es aparte: está en ⚙️.'));
    t.append(m);
  });
  if (mm) t.append(balance(d, gente));
  if (g) {
    const otros = g.quien.filter(x => !EQUIPO.some(y => y[0] === x.q) && x.usd);
    t.append(el('div', 'an', el('b', '', '💰 Límite de todo el equipo'), ...renglonMonto('', 'Por mes, en dólares', g.tope || 0, 0.5, 0, manda), otros.length ? el('div', 's l', 'En la suma también entran: ' + otros.map(x => x.n + ', ' + us(x.usd)).join('; ') + '.') : null));
  }
  t.append(e); t.open = !memo.leer('equipoCerrado'); t.ontoggle = y => { if (y.target === t) memo.poner('equipoCerrado', !t.open); }; caja.append(t);
  return caja;
}
/** Una tarjeta de ⚙️ que se abre al tocar el título. */
function plegar(c) { const b = c.querySelector('b'), t = el('details', 'pliega', el('summary', '', b)); t.append(...c.childNodes); c.replaceChildren(t); return c; }
function tarjetaIA(x) {
  const us = n => 'US$ ' + n.toFixed(n < 0.1 ? 3 : 2).replace('.', ',');
  return el('div', 'c', el('b', '', '🧠 IA de Daniela'), el('div', 'l', !x.clave ? 'Todavía sin la clave: entiende con las reglas de siempre.' : x.usd >= x.tope ? 'Llegó al tope de este mes: hasta el 1° entiende con las reglas de siempre.' : x.fallo ? '⚠️ La última vez no anduvo: ' + x.fallo + '. Mientras tanto usa las reglas de siempre.' : 'Prendida.'),
    el('div', 'f', el('span', '', 'Este mes'), el('span', '', us(x.usd) + ' de ' + us(x.tope))), el('div', 'f', el('span', '', 'Veces que la usé'), el('span', '', String(x.n))));
}
function tarjetaVoz() {
  const s = el('input'), n = el('span', 's');
  Object.assign(s, { type: 'range', min: '0.8', max: '1.3', step: '0.05', value: String(velocidad()) });
  const probar = () => { if (!charla.activa) { habilitarParlante(); decir('Hola Pablo, soy Daniela. Mañana tenés las facturas a las nueve.'); } }, ver = () => { n.textContent = Number(s.value).toFixed(2).replace('.', ','); };
  ver(); s.oninput = ver; s.onchange = () => { memo.poner('voz', { ritmo2: s.value }); probar(); };
  return el('div', 'c', el('b', '', '🔊 Voz de Daniela'), el('div', 'g', el('span', '', 'Velocidad '), el('span', '', '🐢 ', s, ' 🐇 ', n), boton('🔊 Escucharla', 'w', probar)),
    el('div', 's l', 'Se guarda sola y vale para este dispositivo. Un nombre o una tarea nueva los dice cuando tu PC se los grabó; hasta entonces dice «lo que ves en pantalla». Versión de la app: ' + VERSION),
    boton('📋 Copiar cómo viene el micrófono', '', async b => { try { await navigator.clipboard.writeText(JSON.stringify(memo.leer('mic') || [], null, 1)); b.textContent = '✅ Copiado: pegalo en el chat'; } catch (x) { b.textContent = '⚠️ No me dejó copiar'; } }));
}

$('menu').onclick = () => (pantalla === 'config' ? arrancar() : config());
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', () => { if (pantalla === 'inicio') inicio(); });
}
/** ¿Hay una versión nueva publicada? Se actualiza sola (Pablo, 24/12/2026: el iPhone guarda la página y seguía con la vieja). Nunca en medio de una charla. */
const quieta = () => !charla.activa && !charla.ocupada && pantalla !== 'config' && ![...document.querySelectorAll('input')].some(x => x.value);
async function actualizarme() {
  try {
    const v = (/isa\.js\?v=([\d.]+)/.exec(await (await fetch(location.pathname, { cache: 'reload' })).text()) || [])[1];
    if (!v || v === VERSION || !quieta() || sessionStorage.getItem('probe') === v) return;      // una sola vez por versión: si no cambia, no queda dando vueltas
    sessionStorage.setItem('probe', v);
    location.reload();
  } catch (x) {}                                          // sin internet: sigue con la que tiene
}
actualizarme();
document.addEventListener('visibilitychange', () => { if (!document.hidden) actualizarme(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) charla.cortar = true; if (!document.hidden && pantalla === 'inicio') { aviso(''); inicio(); } });
if (window.speechSynthesis) speechSynthesis.getVoices();       // el iPhone las carga la primera vez que se las piden
armarPanel();
arrancar();
