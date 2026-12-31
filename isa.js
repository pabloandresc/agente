// 🤖 Daniela (el archivo se sigue llamando isa.js): entiende lo que decís o escribís. SIN IA: son reglas y frases armadas acá. No habla con nadie ni guarda nada:
// recibe el texto y los datos que ya tiene la app, y devuelve qué contestar y qué pedirle a Google (siempre después de un «sí»).
//   Isa.entender(texto, estado, datos, ahora, oido) → { decir, voz, estado, accion: {f, a}, listo, listoVoz, fin }
//   voz = lo mismo que decir, con lo que cambia (nombres, tareas, importes) entre marcas: ver voz.js
//   estado.espera = lo que quedó preguntando (confirmar, dia, cual, animo, resumen, mas)
const Isa = (() => {
  // ---------------------------------------------------------------- texto
  /** Sin acentos ni signos y en minúscula, con el MISMO largo: así lo que encuentro acá lo puedo recortar del original. */
  const norm = s => [...s].map(c => { const b = c.normalize('NFD')[0].toLowerCase(); return b.length === 1 ? b : ' '; }).join('')
    .replace(/[^a-z0-9:\/.]/g, ' ').replace(/[.:](?!\d)/g, ' ');
  const tapar = (s, i, n) => s.slice(0, i) + ' '.repeat(n) + s.slice(i + n);
  const junta = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
  const elegir = (l, ahora) => l[Math.floor(ahora.getTime() / 1000) % l.length];
  const M = t => t ? '\u2060' + t + '\u2060' : t, sinM = t => t && t.replace(/\u2060/g, '');       // marca lo que cambia, para la voz
  const plata = n => M(Math.round(n).toLocaleString('es-AR') + ' pesos');

  // ---------------------------------------------------------------- fechas y horas (Argentina no cambia de hora: siempre UTC-3)
  const DIA = 86400000, SEM = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const NUM = { un: 1, una: 1, uno: 1, primero: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, veinticinco: 25 };
  const num = s => /^\d+$/.test(s) ? Number(s) : NUM[s];
  const enAR = d => new Date(d.getTime() - 3 * 3600000);     // se lee con los getUTC…
  const partes = (d, ar) => { const x = ar ? enAR(d) : d; return ar ? { a: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), h: x.getUTCHours(), mi: x.getUTCMinutes(), s: x.getUTCDay() }
    : { a: x.getFullYear(), m: x.getMonth(), d: x.getDate(), h: x.getHours(), mi: x.getMinutes(), s: x.getDay() }; };
  const armar = (f, h, mi, ar) => ar ? Date.UTC(f.a, f.m, f.d, h + 3, mi) : new Date(f.a, f.m, f.d, h, mi).getTime();
  const iso = (d, ar) => { const p = partes(d, ar); return p.a + '-' + String(p.m + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); };
  const dias = (a, b) => Math.round((Date.UTC(a.a, a.m, a.d) - Date.UTC(b.a, b.m, b.d)) / DIA);

  const H = '\\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce', LUGAR = 'argentina|buenos aires|alla';
  const R_HORA = new RegExp('\\b(?:para |desde |tipo )?(?:a|tipo) las? (' + H + ')(?:[:.](\\d\\d)| y (media|cuarto|cinco|diez|veinte|veinticinco|\\d\\d?)| menos (cuarto|cinco|diez|veinte))?(?: en punto)?(?: (?:hs|horas?|h)\\b)?(?: (?:de|a|por|en) la (manana|tarde|noche|madrugada)\\b| del (mediodia)| (am|pm|a m|p m)\\b)?(?: (?:de|en|hora|horario)(?: de)? (' + LUGAR + ')\\b)?');
  const R_HORA2 = new RegExp('\\b(\\d{1,2})(?:[:.](\\d\\d))? ?(?:hs|horas?)\\b(?: (?:de|en|hora|horario)(?: de)? (' + LUGAR + ')\\b)?|\\b(\\d{1,2}):(\\d\\d)\\b(?: (?:de|en|hora|horario)(?: de)? (' + LUGAR + ')\\b)?');

  /** Saca del texto la fecha y la hora. Devuelve también el texto con eso tapado, para quedarse con el resto. */
  function tiempo(n, ahora) {
    let hora = null, mi = 0, parte = '', ar = false, supuse = false, m;
    if ((m = R_HORA.exec(n))) {
      hora = num(m[1]);
      if (m[2]) mi = Number(m[2]);
      if (m[3]) mi = { media: 30, cuarto: 15 }[m[3]] || num(m[3]);
      if (m[4]) { mi = 60 - ({ cuarto: 15 }[m[4]] || num(m[4])); hora--; }
      parte = m[5] || (m[6] ? 'tarde' : '') || (/^p/.test(m[7] || '') ? 'tarde' : /^a/.test(m[7] || '') ? 'manana' : '');
      ar = !!m[8]; n = tapar(n, m.index, m[0].length);
    } else if ((m = R_HORA2.exec(n))) {
      hora = Number(m[1] || m[4]); mi = Number(m[2] || m[5] || 0); ar = !!(m[3] || m[6]); n = tapar(n, m.index, m[0].length);
    } else if ((m = /\b(?:al|a) mediodia\b/.exec(n))) { hora = 12; n = tapar(n, m.index, m[0].length); }
    if ((m = new RegExp('\\b(?:en )?(?:hora|horario) (?:de )?(?:' + LUGAR + ')\\b').exec(n))) { ar = true; n = tapar(n, m.index, m[0].length); }
    let hoy = false;
    if ((m = /\b(?:a|de|por|en|para) la (manana|tarde|noche)\b|\b(esta) (tarde|noche|manana)\b/.exec(n))) { parte = parte || m[1] || m[3]; hoy = !!m[2]; n = tapar(n, m.index, m[0].length); }
    if (hora !== null) {
      if (hora > 24 || mi > 59) hora = null;
      else if ((parte === 'tarde' || parte === 'noche') && hora < 12) hora += 12;
      else if (!parte && hora >= 1 && hora <= 7) { hora += 12; supuse = true; }     // «a las 3» son las 15; igual lo repito antes de agendar
      if (hora === 24) hora = 0;
    } else if (parte) { hora = { manana: 9, tarde: 15, noche: 20 }[parte]; }

    const base = partes(ahora, ar), en = k => { const x = new Date(Date.UTC(base.a, base.m, base.d + k)); return { a: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; };
    const fija = (d, mes, a) => {                            // la próxima vez que caiga ese día
      let f = { a: a || base.a, m: mes === undefined ? base.m : mes, d };
      if (dias(f, base) < 0) f = mes === undefined ? { a: base.m === 11 ? base.a + 1 : base.a, m: (base.m + 1) % 12, d } : { ...f, a: f.a + 1 };
      return d >= 1 && d <= new Date(Date.UTC(f.a, f.m + 1, 0)).getUTCDate() ? f : null;
    };
    const P = '\\b(?:para |desde )?(?:el |este |del )?(?:dia )?', probar = [
      [P + 'pasado manana\\b', () => en(2)], [P + 'hoy\\b', () => en(0)], [P + 'manana\\b', () => en(1)],
      [P + '(?:proximo )?(?:' + SEM.join('|') + ')?(?: |^)?(\\d{1,2}|primero) de (' + MESES.join('|') + '|setiembre)\\b', x => fija(num(x[1]), x[2] === 'setiembre' ? 8 : MESES.indexOf(x[2]))],
      [P + '(\\d{1,2})\\/(\\d{1,2})(?:\\/\\d{2,4})?\\b', x => Number(x[2]) >= 1 && Number(x[2]) <= 12 ? fija(Number(x[1]), Number(x[2]) - 1) : null],
      [P + '(?:proximo )?(?:' + SEM.join('|') + ') (\\d{1,2})\\b', x => fija(Number(x[1]))],
      [P + '(?:proximo )?(' + SEM.join('|') + ')(?: que viene| proximo)?\\b', x => en((SEM.indexOf(x[1]) - new Date(Date.UTC(base.a, base.m, base.d)).getUTCDay() + 7) % 7 || 7)],
      ['\\b(?:para )?(?:en|dentro de) (un|una|dos|tres|cuatro|cinco|seis|siete|diez|quince|\\d{1,2}) (dia|semana)s?\\b', x => en(num(x[1]) * (x[2] === 'semana' ? 7 : 1))],
      ['\\b(?:para )?la (?:semana que viene|proxima semana)\\b', () => en((8 - new Date(Date.UTC(base.a, base.m, base.d)).getUTCDay()) % 7 || 7)],
      ['\\b(?:para )?el (?:dia )?(\\d{1,2}|primero)\\b', x => fija(num(x[1]))]
    ];
    let fecha = null;
    for (const [r, f] of probar) { m = new RegExp(r).exec(n); if (m) { fecha = f(m); if (fecha) { n = tapar(n, m.index, m[0].length); break; } } }
    if (!fecha && hoy) fecha = en(0);
    return { fecha, hora, mi, ar, supuse, resto: n };
  }
  // 🔁 Lo que se repite (Pablo, 27/12/2026). Va escrito en el título («… 🔁 cada año») y la PC agenda la que sigue cuando la das por hecha.
  const R_REP = /\s*🔁\s*cada (\d{1,2} )?(día|semana|mes|año|días|semanas|meses|años)\s*$/u, repDe = t => { const m = R_REP.exec(t || ''); return m ? (m[1] || '') + m[2] : ''; }, sinRep = t => (t || '').replace(R_REP, '');
  const R_UNA = /\b(?:una sola vez|una vez sola|solo (?:esta|esa|una) vez|no (?:se repit\w+|la repitas|lo repitas)|sin repetir)\b/;
  const conRep = (t, rep) => rep ? sinRep(t).slice(0, 130).trim() + ' 🔁 cada ' + rep : t;
  const QUE_SE = '(?:(?:y )?(?:que sea|hacel[oa]|ponel[oa]) recurrente (?:para |por )?|(?:que |y )?se repita |(?:que |y )?se repite |repetil[oa] |de (?:forma|manera) recurrente |recurrente )?', U_REP = { dia: ['día', 'días'], semana: ['semana', 'semanas'], mes: ['mes', 'meses'], ano: ['año', 'años'] };
  const repU = (k, u) => { u = u.replace(/^(dia|semana|mes|ano).*/, '$1'); if (u === 'dia' && k === 15) { k = 2; u = 'semana'; } return k > 1 ? k + ' ' + U_REP[u][1] : U_REP[u][0]; };
  /** «todos los lunes», «el 5 de cada mes», «todos los años»: {rep, n: el texto sin eso, con el mismo largo, otro: dijo más de un día, fin: dijo hasta cuándo}. null = una sola vez. */
  function cadaCuanto(n0) {
    let n = n0, rep = '', m, otro = false, fin = false;
    const pone = (i, largo, x) => { n = n.slice(0, i) + (x || '').padStart(largo) + n.slice(i + largo); }, es = r => { if (!rep) rep = r; };
    const D = SEM.join('|'), F = '(?:' + MESES.join('|') + '|setiembre)';
    if ((m = new RegExp('\\b' + QUE_SE + '(?:todos los|todos|cada|los) (' + D + ')s?((?:(?: y| o)? (?:los |el )?(?:' + D + ')s?)*)\\b').exec(n))) { es('semana'); otro = !!m[2]; pone(m.index, m[0].length, m[1]); }
    if ((m = new RegExp('\\b' + QUE_SE + 'todos los (?:dias? )?(\\d{1,2}|primeros?)(?! (?:dias|semanas|meses|anos)\\b)( de ' + F + ')?\\b').exec(n))) { es(m[2] ? 'año' : 'mes'); pone(m.index, m[0].length, 'el ' + m[1].replace(/s$/, '') + (m[2] || '')); }
    for (const [r, f] of [
      [QUE_SE + '(?:de |en )?cada (?:(\\d{1,2}|dos|tres|cuatro|cinco|seis|quince) )?(dia|semana|mes|ano)(?:e?s)?', x => repU(num(x[1] || '1'), x[2])],
      [QUE_SE + '(?:de |en )?tod[oa]s l[oa]s (dia|semana|mes|ano)(?:e?s)?', x => repU(1, x[1])],
      [QUE_SE + 'una vez (?:por|al|a la|cada) (dia|semana|mes|ano)', x => repU(1, x[1])],
      [QUE_SE + '(?:de (?:forma|manera) )?(?:(diaria|semanal|mensual|anual)mente)', x => x[1]], [QUE_SE + 'de (?:forma|manera) (diaria|semanal|mensual|anual)', x => x[1]], ['(?:que |y )?se repita (diaria|semanal|mensual|anual)', x => x[1]]
    ]) while ((m = new RegExp('\\b' + r + '\\b').exec(n))) { const x = f(m); es({ diaria: 'día', semanal: 'semana', mensual: 'mes', anual: 'año' }[x] || x); pone(m.index, m[0].length); }
    if (!rep) return null;
    while ((m = /(?:[,.]\s*)?\b(?:y |e )?(?:que )?(?:(?:hace|pone|deja|agenda|programa)(?:me)?l[oa]|quiero que sea|sea|es) (?:como |de (?:forma|manera) )?(?:recurrente|repetitiv[oa]|periodic[oa])(?: (?:para|por|en))?(?=[\s,.]|$)|\brecurrente(?: (?:para|por))?(?=[\s,.]|$)/.exec(n))) pone(m.index, m[0].length);      // «y hacelo recurrente para todos los años»
    if ((m = new RegExp('\\bhasta (?:el |la )?(?:(?:fin|fines|mediados|principios) de )?(?:\\d{1,2} de )?(?:' + F + '|ano|20\\d\\d|\\d{1,2}\\/\\d{1,2})(?: del? (?:20\\d\\d|ano que viene))?\\b').exec(n))) { fin = true; pone(m.index, m[0].length); }
    return { rep, n, otro, fin };
  }
  function horaDicha(ms, ar) {
    const p = partes(new Date(ms), ar), h = p.h % 12 || 12;
    return (h === 1 ? 'la 1' : 'las ' + h) + (p.mi === 0 ? '' : p.mi === 30 ? ' y media' : p.mi === 15 ? ' y cuarto' : ' y ' + p.mi) +
      (p.h < 6 ? ' de la madrugada' : p.h < 12 ? ' de la mañana' : p.h === 12 ? ' del mediodía' : p.h < 20 ? ' de la tarde' : ' de la noche');
  }
  function diaDicho(ms, ahora) {
    const p = partes(new Date(ms)), k = dias(p, partes(ahora));
    return k === -1 ? 'ayer' : k === 0 ? 'hoy' : k === 1 ? 'mañana' : k === 2 ? 'pasado mañana' : 'el ' + SEMANA[p.s] + ' ' + p.d + (k > 13 || k < 0 ? ' de ' + MESES[p.m] : '');
  }

  // ---------------------------------------------------------------- lo que hay
  const SIGLAS = new Set(['IIBB', 'CABA', 'SUSS', 'ARCA', 'IERIC', 'UOCRA', 'SICOSS', 'DDJJ', 'AGIP', 'ARBA', 'SIFERE', 'SIRADIG', 'CUIT', 'CUIL', 'ANSES', 'SIPA']);
  const FORMULAS = { VALOR_FIJO_ART: 'el valor fijo de la ART', ALICUOTA_VARIABLE_ART: 'la alícuota variable de la ART', VALOR_SVO: 'el valor del seguro de vida obligatorio' };
  /** El título como lo diría una persona: sin grupos, sin «S.A.», sin nombres a los gritos. */
  const limpio = t => M(limpiar(t).replace(' · ', ' de '));
  const base = t => limpiar(t).split(' · ')[0];             // «Planilla horaria · Cliente»: el cliente lo pone la PC, acá no hay nombres
  const limpiar = t => sinRep(t).replace(/\[[^\]]*\]\s*/g, '').replace(/^[^\p{L}\p{N}«]+/u, '').replace(/\s*\(Grupo [^)]*\)/i, '').replace(/F[óo]rmula Auxiliar: (\w+)/i, (x, k) => FORMULAS[k] || 'la fórmula ' + k.replace(/_/g, ' ').toLowerCase())
    .replace(/\s+S\.\s?(?:A|R\.?\s?L)\.?(?=\s|$|,)/g, '').replace(/ - /g, ', ').replace(/\p{Lu}{4,}/gu, x => SIGLAS.has(x) ? x : x[0] + x.slice(1).toLowerCase()).trim().replace(/[\s.,]+$/, '');
  /** «Mañana y pasado mañana no se trabaja en Argentina: 24 de diciembre y Navidad.» */
  function feriadosDichos(l, ahora) {
    if (!l.length) return '';
    const cual = x => limpiar(x.titulo.replace(/\[[^\]]*\]/g, '')).replace(/^(\d+) de (\p{L}+)$/u, (y, d, m) => d + ' de ' + m.toLowerCase());
    return mayus(junta(l.map(x => diaDicho(new Date(x.dia + 'T12:00:00').getTime(), ahora)))) + ' no se trabaja en Argentina: ' + junta(l.map(x => M(cual(x)))) + '.';
  }
  const VACIAS = new Set('el la los las un una unos de del para por que con a al en y lo me mi ya esta estan este esto eso hacer hecho hecha hechas hechos marca marcame pone cita evento tarea cosa como dale daniela dani'.split(' '));
  const raices = s => norm(s).split(/\s+/).filter(x => x.length > 2 && !VACIAS.has(x)).map(x => x.replace(/(?:es|s)$/, '')).map(x => /^(fc|factur)/.test(x) ? 'factura' : x);
  /** Los agendados que se parecen a lo que dijo. */
  function buscar(n, datos) {
    const q = raices(n);
    if (!q.length) return [];
    const mirar = igual => datos.agenda.map(a => ({ a, s: raices(a.titulo).filter(x => q.some(y => igual(x, y))).length })).filter(x => x.s);
    let p = mirar((x, y) => x === y);
    const w = norm(n).split(/\s+/).filter(Boolean);
    if (!p.length) { q.push(...w.slice(1).map((x, i) => w[i] + x).filter(x => x.length > 5)); p = mirar(parecidas); }   // un apellido oído en dos partes                    
    const max = Math.max(0, ...p.map(x => x.s));
    return p.filter(x => x.s === max).map(x => x.a);
  }
  const facturas = datos => datos.propuestas.find(p => p.evento === 'facturar') || null;
  const revision = datos => datos.propuestas.find(p => p.evento === 'verificar_facturas') || null;
  // 💡 «ya se puede hacer»: todo lo que propone la PC además de las facturas. Las de A_MANO las largás vos, con el botón (25/12/2026)
  const propuestas = datos => (datos.propuestas || []).filter(p => p.evento !== 'facturar' && p.evento !== 'verificar_facturas');
  // ▶️ Todo lo que sabe hacer la app de la PC (Pablo, 25/12/2026: «todo tiene que tener el botón»). La lista la manda la PC: acá no hay nombres.
  const hace = datos => datos.hace || [], tituloDe = x => x.n + (x.c ? ' · ' + x.c : '');
  const rutaDe = (datos, titulo) => { const l = hace(datos), g = l.find(x => x.si && x.v && x.n === titulo), x = l.find(y => y.si && tituloDe(y) === titulo); return (datos.botones || {})[titulo] || (g ? g.v : x ? x.u : ''); };
  const enlaceDe = (datos, titulo) => { const u = rutaDe(datos, titulo); return u && datos.app ? datos.app + u : ''; };
  const propuestaDe = (datos, u) => propuestas(datos).find(p => rutaDe(datos, p.titulo) === u);
  /** Sin IA: lo de la lista que más se parece. Si es lo mismo para varios clientes, vale para todos. null = no está claro. */
  function deLista(n, datos, pantallas) {
    const l = buscar(n, { agenda: hace(datos).filter(x => /^Ver /.test(x.n) === !!pantallas).map(x => ({ titulo: x.n + ' ' + x.o + ' ' + x.c, x })) }).map(a => a.x), q = raices(n);
    const sirve = l.filter(x => raices(x.n + ' ' + x.o).some(y => q.some(z => parecidas(y, z))));
    if (sirve.length === 1) return { x: sirve[0] };
    return sirve.length && sirve[0].v && sirve.every(x => x.v === sirve[0].v) ? { x: sirve[0], todos: true } : null;
  }
  const sinLlave = (datos, ahora) => datos.agenda.filter(a => a.llave && !a.llave.dada && !a.mandada && dias(partes(new Date(a.ms)), partes(ahora)) <= 0);

  // 🔑 con la cara (cara.js). conCara lo pone la pantalla: este dispositivo la tiene activada
  const esVep = t => base(t) === VEP;
  const faltaCara = datos => !datos.conCara ? [] : datos.agenda.filter(a => a.id && !a.mandada && (a.llave ? !a.llave.dada && a.llave.cara && !a.llave.no : esVep(a.titulo)));
  /** Recién agendado algo que necesita la llave: se pide ahí mismo. ms = para cuándo quedó. */
  function pideLlave(datos, ms) {
    const min = x => Math.floor(x / 60000), a = faltaCara({ ...datos, conCara: true }).find(x => min(x.ms) === min(ms));
    return a ? { decir: 'Listo, ya está en tu calendario. ¿Me das la llave? Tocá el botón y te miro la cara.', voz: 'Listo, ya está en tu calendario. ¿Me das la llave? Tocá el botón y te miro la cara.', cara: [a], estado: { espera: null }, fin: true } : null;
  }

  /** 📌 Quién hace una tarea del calendario (Pablo, 29/12/2026): {q: vos | solo | cliente | vto, t: cómo se dice, h: ya está hecha}. Lo manda la PC. */
  function quienHace(datos, titulo, f) {
    const o = titulo.replace(/\s*\(Grupo [^)]*\)\s*$/i, '').trim(), l = ((datos.equipo || {}).cal || []).filter(x => x.o === o), x = l.find(y => y.f === f), y = x || l[0];
    const h = !!(x && x.h) || cuaderno(datos).some(z => z.h && z.o === o && z.f === f);
    return y ? { q: y.q, t: y.t, h } : { q: /^\W*Vto\./.test(o) ? 'vto' : /^\W*(?:Crear mail|Envío de mail|Enviar (?:FC|AUT))\b/.test(o) ? 'solo' : /^\W*Límite P\/envío/.test(o) ? 'cliente' : 'vos', t: titulo, h };
  }
  /** 🗓️ Al elegir un día: ¿esto que hay en Google es una tarea tuya? No lo son un vencimiento, lo que sale solo, lo del cliente, un cumpleaños o un feriado (Pablo, 30/12/2026).
      e = {t, d: todo el día, i, c: [calendario]}. Devuelve '' si es tuya, o por qué no. */
  function noEsTuya(datos, e, f) {
    if (/cumplea|birthday/i.test((e.c || [])[0] || '') || /\bcumple/i.test(e.t)) return 'cumpleaños';
    if (/festivo|feriado|holiday/i.test((e.c || [])[0] || '') || /^\[(?:NO )?FESTIVO\]/.test(e.t)) return 'feriado';
    if (esSolo(e.t)) return 'sale solo';
    const x = quienHace(datos, e.t.replace(/^\*\s*/, ''), f);
    return x.h ? 'ya está hecha' : { vto: 'vencimiento', solo: 'sale solo', cliente: 'lo manda el cliente' }[x.q] || '';
  }

  // ---------------------------------------------------------------- 🧮 lo que avisan los contadores (Pablo, 30/12/2026): lo arma la PC con los tildes de la app (contadores.py)
  const CONTA = { sueldos: 'Liquidación y Control de Sueldos', impuestos: 'Liquidación y Control de Impuestos' };      // como lo dice Pablo (30/12/2026)
  /** Lo que cada contador necesita. todo = también lo que todavía no toca. Se va cuando la marcás hecha, aunque la PC no lo haya tomado. */
  function deContadores(datos, ahora, todo) {
    const hechas = new Set(cuaderno(datos).filter(x => x.h).map(x => x.id)), hoy = iso(ahora);
    return ((datos.equipo || {}).avisos || []).filter(x => (x.k === 'empezar' || x.k === 'tarea') && CONTA[x.q] && !hechas.has(x.id) && (todo || x.v <= hoy));
  }
  /** El Vigía antes de liquidar: {t, mal: hay que correrlo ahora}. */
  function delVigia(vi, ahora) {
    if (!vi || !vi.e) return null;
    const hoy = iso(ahora), dia = f => diaDicho(armar(deIso(f), 12, 0), ahora);
    if (vi.e === 'ok') return { t: 'El Vigía revisó las normas ' + dia(vi.d) + ' y no hay nada nuevo: podemos avanzar.' };
    if (vi.e === 'nov') return { t: 'El Vigía encontró algo para mirar antes: ' + M(junta(vi.l || [])) + '.', mira: true };
    if (vi.e === 'ag' && vi.d > hoy) return { t: 'El Vigía lo tenés agendado para ' + dia(vi.d) + '.' };
    if (vi.e === 'ag' && vi.d === hoy) return { t: 'Hoy te toca correr el Vigía, antes de liquidar.', mal: true };
    return { t: 'El Vigía no revisó las normas en la última semana: conviene correrlo antes de liquidar.', mal: true };
  }
  /** En qué está la liquidación de un cliente, en el orden del mes: novedades → cargar asistencia → Nacional Soft → control → lo demás (Pablo, 30/12/2026). Renglones para la pantalla y la voz. */
  function loQueFalta(x, ahora) {
    const l = [], dia = f => diaDicho(armar(deIso(f), 12, 0), ahora), hoy = iso(ahora), rob = x.rob && M(x.rob.n), ns = x.ns && M(junta(x.ns));
    if (x.ya) {
      if (x.he) l.push('Ya está: ' + M(junta(x.he)) + '.');
      if (x.ns) l.push('Falta sacar de Nacional Soft: ' + ns + '.');
    } else if (x.et === 'cl') {
      l.push('Estamos esperando ' + M(junta(x.cl)) + (x.hl ? ': tiene tiempo hasta ' + dia(x.hl) + '.' : '.'));
      l.push('Cuando llegue, arrancás por ' + rob + (ns ? ' y después sacás lo de Nacional Soft.' : '.'));
      return l;
    } else if (x.et === 'nov') l.push('Las novedades cierran ' + dia(x.hl) + ': si no avisa nada, ese día ya podés empezar.');
    else if (x.sn) l.push('No llegó la planilla de asistencia: se liquida como el mes pasado.');
    else if (x.pl) l.push('Ya llegó la planilla de asistencia.');
    else if (x.hl === hoy) l.push('Hoy cierran las novedades: si no te avisó nada, ya podés empezar.');
    else if (x.hl) l.push('Las novedades ya cerraron: podés empezar.');
    if (x.gs) l.push('Todavía no llegó ' + M(junta(x.gs)) + '.');
    if (x.obs) l.push('El control de liquidación quedó con observaciones: miralas.');
    if (x.ya) { if (rob) l.push('Lo próximo es ' + rob + '.'); }
    else if (x.et === 'rob0') l.push('Arrancás por ' + rob + (ns ? ' y después sacás lo de Nacional Soft.' : '.'));
    else if (ns) l.push((x.et === 'nov' ? 'Después sacás de Nacional Soft: ' : 'Ahora toca sacar de Nacional Soft: ') + ns + '.', ...(rob ? ['Y seguís por ' + rob + '.'] : []));
    else if (rob) l.push(x.et ? 'De Nacional Soft ya está todo: arrancás por ' + rob + '.' : 'Se arranca por ' + rob + '.');
    if (x.mf && x.mf >= hoy && dias(deIso(x.mf), partes(ahora)) <= 1) l.push('El mail se arma ' + dia(x.mf) + ' a ' + horaDicha(Date.parse(x.mf + 'T' + x.mh + ':00-03:00')) + '.');
    return l;
  }
  /** ¿Ya puede tocar el botón del robot? No mientras se espera al cliente o falta sacar algo antes. */
  const puedeCorrer = x => !!x.rob && (!!x.ya || !x.et || x.et === 'rob' || x.et === 'rob0');
  /** Lo mismo, dicho. l = lo de deContadores, que ya viene en orden: primero lo que sale antes. */
  function diceContador(l, ahora) {
    const t = [], v = [], hoy = iso(ahora), dia = f => diaDicho(armar(deIso(f), 12, 0), ahora);
    Object.keys(CONTA).forEach(q => {
      const m = l.filter(x => x.q === q), e = m.filter(x => x.k === 'empezar'), que = CONTA[q]; if (!m.length) return;
      t.push('Hablé con el contador de ' + q + '.');
      if (q === 'sueldos') e.forEach((x, i) => {
        const r = loQueFalta(x, ahora);
        t.push(mayus((e.length < 2 ? '' : i ? 'Después, ' : 'Primero, ') + (x.ya ? 'seguimos con ' : '') + que + ' de ' + M(limpiar(x.c)) + (x.ya ? '.' : x.f < hoy ? ' era para ' + dia(x.f) + ' y no está empezada.' : ': es para ' + dia(x.f) + '.')), ...r);
      });
      else [...new Set(e.map(x => x.f))].forEach(f => {
        const s = [...new Set(e.filter(x => x.f === f).map(x => limpiar(x.c)))], orden = s.length > 1 ? ', en este orden: ' : ' de ';
        t.push(f < hoy ? que + ' de ' + M(junta(s)) + ' era para ' + dia(f) + ' y no está empezada.' : mayus(dia(f)) + ' hay que empezar con ' + que + orden + M(junta(s)) + '.');
      });
      v.push(...e.filter(x => !x.ya).map(x => delVigia(x.vi, ahora)).filter(Boolean));
      m.filter(x => x.k === 'tarea').forEach(x => { t.push((x.f < hoy ? 'Te quedó sin hacer, de ' + dia(x.f) : mayus(dia(x.f)) + ' te toca') + ': ' + M(limpiar(x.t) + (x.c ? ', de ' + limpiar(x.c) : '')) + '.'); });
    });
    const peor = v.find(x => x.mal) || v.find(x => x.mira) || v[0]; if (peor) t.push(peor.t);
    return t.join(' ');
  }
  const R_CONTA = /\bque\b.*\b(?:dijo|dice|necesita|pide|quiere|cuenta)\b.*\bcontador\w*|\bcontador\w*\b.*\b(?:que|algo)\b.*\b(?:falta\w*|necesita\w*|dice\w*|dijo|pide\w*)|\b(?:que|cuanto|algo)\b.*\bfalta\w*\b.*\b(?:liquid\w+|sueldos?|impuestos|iva|iibb|ingresos brutos|nacional soft|national soft)\b|\b(?:tengo|tenemos|esta) todo\b.*\b(?:liquid\w+|sueldos?|impuestos)\b/;
  /** «¿Qué me falta para liquidar?», «¿qué dice el contador de sueldos?» */
  function preguntaContador(n, datos, ahora, di) {
    if (!R_CONTA.test(n)) return null;
    const c = clienteDicho(n, datos), q = /\bsueldos?\b/.test(n) ? 'sueldos' : /\b(?:impuestos|iva|iibb|ingresos brutos)\b/.test(n) ? 'impuestos' : '', l = deContadores(datos, ahora, true).filter(x => (!q || x.q === q) && (!c || !x.c || norm(x.c) === norm(c)) && (x.k === 'empezar' || x.v <= iso(ahora)));
    if (!l.length) return di((q ? 'El contador de ' + q + ' no necesita nada de vos' : 'Los contadores no necesitan nada de vos') + ' por ahora.', { tipo: 'mas' });
    return di(diceContador(l, ahora), { tipo: 'mas' });
  }
  /** «Ya saqué el Libro de la segunda quincena»: los archivos se tildan solos cuando aparecen en la carpeta; acá no se tilda nada a ciegas. */
  function yaElArchivo(n, datos, ahora, di) {
    const l = [].concat(...deContadores(datos, ahora, true).map(x => (x.ns || []).concat(x.cl || [], x.gs || []).map(t => ({ titulo: t + ' ' + limpiar(x.c), t, c: x.c })))), h = buscar(n, { agenda: l }).filter(x => { const q = raices(n), s = raices(x.t); return s.filter(y => q.includes(y)).length >= Math.min(2, s.length); });
    if (!h.length) return null;
    const g = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)/.exec(datos.generado || ''), cuando = g ? ' La PC miró la carpeta a ' + horaDicha(Date.parse(g[1] + 'T' + g[2] + ':00-03:00')) + '.' : '';
    return di('Todavía no lo veo en la carpeta: ' + M(junta([...new Set(h.map(x => x.t + ' de ' + limpiar(x.c)))])) + '.' + cuando + ' Cuando aparece, se marca solo.', { tipo: 'mas' }, { voz: 'Todavía no lo veo en la carpeta. Cuando aparece, se marca solo.' });
  }
  function resumen(datos, ahora, k, sinFeriado) {
    const hoy = partes(ahora), es = ms => dias(partes(new Date(ms)), hoy) === k, f = iso(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + k, 12));
    const ag = datos.agenda.filter(a => es(a.ms) && !(a.atrasado && k === 0)), viejos = k === 0 ? datos.agenda.filter(a => a.atrasado) : [];
    const cu = abiertas(datos).filter(x => x.k !== 'sug' && x.f && dias(deIso(x.f), hoy) === k && !esperando(x)), enCua = t => cu.some(x => x.o && t.startsWith(x.o));      // lo que ya está en el cuaderno no se dice dos veces
    const conta = sinFeriado || k > 1 ? [] : deContadores(datos, ahora, k > 0).filter(x => k === 0 || x.f === f), suyos = cuaderno(datos).filter(x => x.av && conta.some(y => y.id === x.id && x.f === f)), diceloEl = t => suyos.some(x => x.o && t.startsWith(x.o));      // lo cuenta el contador, con lo que falta
    const cal = (k === 0 ? datos.tareas : (datos.proximas || []).filter(x => x.dia === f).map(x => x.titulo)).filter(t => !enCua(t) && !diceloEl(t)).map(t => quienHace(datos, t, f)).filter(x => !x.h);
    const de = q => [...new Set(cal.filter(x => x.q === q).map(x => q === 'vos' ? limpio(x.t) : M(limpiar(x.t))))], cli = de('vos'), solo = de('solo'), ellos = de('cliente'), vto = de('vto');
    const falta = k > 1 ? [] : ((datos.equipo || {}).avisos || []).filter(x => x.k === 'mail' && x.f === f && x.v <= iso(ahora));      // sale solo, pero le faltan archivos: eso sí es tuyo
    const cuando = k === 0 ? 'hoy' : k === 1 ? 'mañana' : diaDicho(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + k, 12).getTime(), ahora);
    const fer = (datos.feriados || []).find(x => x.dia === f), t = [];
    if (fer && !sinFeriado) t.push(feriadosDichos([fer], ahora));
    if (ag.length) t.push(mayus(cuando) + ' tenés ' + junta(ag.map(a => limpio(a.titulo) + ', a ' + horaDicha(a.ms) + ((a.llave && a.llave.dada) || a.mandada ? ', y ya tengo la llave' : a.llave && !a.llave.no ? ', y me falta tu llave' : ''))) + '.');
    if (cli.length) t.push((ag.length ? 'Y de tus clientes: ' : mayus(cuando) + ', de tus clientes: ') + junta(cli.slice(0, 5)) + (cli.length > 5 ? '. Y ' + (cli.length - 5) + ' más, que las ves en pantalla' : '') + '.');
    if (k > 0 && cu.length) t.push('Del cuaderno, para ' + cuando + ': ' + junta(cu.map(x => M(nombreDe(x)))) + '.');
    if (conta.length) t.push(diceContador(conta, ahora));
    if (vto.length) t.push('Vence: ' + junta(vto) + '.');
    if (ellos.length) t.push('De tus clientes esperás: ' + junta(ellos) + '.');
    if (solo.length && !sinFeriado) t.push((solo.length > 1 || /^\u2060?los /.test(solo[0]) ? 'Salen solos: ' : 'Sale solo: ') + junta(solo) + '.');
    falta.forEach(x => t.push('Ojo, al mail de ' + M(limpiar(x.t)) + ' de ' + M(x.c) + ' todavía le faltan archivos, y eso es tuyo.'));
    const sola = viejos.filter(a => esSolo(a.titulo)), tuyos = viejos.filter(a => !esSolo(a.titulo));
    if (tuyos.length) t.push('Te quedó pendiente de antes ' + junta(tuyos.map(a => limpio(a.titulo))) + '.');
    if (sola.length) t.push('De antes quedó ' + junta(sola.map(a => limpio(a.titulo))) + ': lo hago yo, no bien esté prendida la PC.');
    return { hay: ag.length + cli.length + viejos.length + falta.length + conta.length + (k > 0 ? cu.length : 0), otros: solo.length + ellos.length + vto.length, texto: t.join(' '), cuando };
  }

  // ---------------------------------------------------------------- entender
  const PRE = '^\\s*(?:(?:por favor|bueno|dale|che|y|entonces|ok|a ver|podes|podrias|quiero|quisiera|necesito|que|me|vos)\\s+)*';
  const VEP = 'VEP de autónomos';      // la PC lo reconoce por este título y ese día corre el robot
  // «El VEP» a secas puede ser de cualquier cosa: se pregunta (Pablo, 25/12/2026). Solo el de autónomos lo hace un robot suelto
  const VEPS = [[/\bautonom/, VEP, 'Autónomos'], [/\b(?:iva|iba)\b/, 'VEP de IVA', 'IVA'], [/\b(?:iibb|i i b b|ingresos brutos|rentas|agip|convenio)\b/, 'VEP de Ingresos Brutos', 'Ingresos Brutos'],
    [/\b(?:cargas|931|suss|sueldos|aportes|contribuciones)\b/, 'VEP de cargas sociales', 'Cargas sociales']];
  const dijoVep = n => /\b(?:[vb]eps?|v e p)\b/.test(n), cualVep = n => { const v = VEPS.find(x => x[0].test(n)); return v ? v[1] : ''; };
  // Los otros robots que corren sin Pablo. La PC también los reconoce por el título: no cambiar uno sin el otro (transformaciones/solos.py)
  const SOLOS = [[/\bplanill\w*\b.*\bh?orari\w*\b/, 'Planilla horaria'],
    [/\bcontrol\w*\b.*\bcarpetas?\b.*\b(?:iibb|i i b b|ingresos brutos|impuestos)\b/, 'Control de carpeta de IIBB'], [/\bcontrol\w*\b.*\bcarpetas?\b/, 'Control de carpeta de sueldos'],
    [/\brelacion\w*\b.*\bingresos?\b.*\bgastos?\b/, 'Relación ingresos y gastos']];
  const EL = { 'Planilla horaria': 'la planilla horaria', 'Control de carpeta de IIBB': 'el control de carpeta de Ingresos Brutos', 'Control de carpeta de sueldos': 'el control de carpeta de sueldos', 'Relación ingresos y gastos': 'la relación de ingresos y gastos', 'VEP de autónomos': 'el VEP de autónomos' };
  const quien = (datos, t) => (datos.quien && datos.quien[t]) || [], deQuien = (datos, t) => { const l = quien(datos, t); return l.length ? ' de ' + M(junta(l)) : ''; };
  const conCliente = (datos, t) => { const l = quien(datos, t); return l.length ? t + ' · ' + junta(l) : t; };
  const soloDe = n => { const s = !R.novep.test(n) && SOLOS.find(x => x[0].test(n)); return s ? s[1] : ''; };
  const esSolo = t => SOLOS.some(x => x[1] === base(t));
  const esRobot = t => base(t) === VEP || esSolo(t) || /^(?:Emitir las facturas|Verificar en ARCA las facturas)\b/.test(limpiar(t));
  /** 🔌 El próximo momento en que la PC ya va a estar prendida para un robot. hasta = último día que sirve (AAAA-MM-DD, Argentina). */
  const conPC = (datos, ahora, titulo, hasta) => datos.agenda.filter(a => !a.atrasado && esRobot(a.titulo) && base(a.titulo) !== titulo && a.ms > ahora.getTime() + 60000 && a.ms < ahora.getTime() + 14 * 864e5
    && (!hasta || iso(new Date(a.ms), true) <= hasta)).sort((a, b) => a.ms - b.ms)[0] || null;
  const CLAVE = '(?:clave|clabe|contrasena|password|pasword)s?', PORTAL = '(?:afip|arca|fip|a f i p|fiscal|uocra|ieric|fodeco|miba|agip|rentas|graficos|sol naciente)';
  const R = {
    si: /^\s*(?:si+|asi(?= es\b| esta bien\b|\s*$)|sip|dale|dele|ok|okey|obvio|claro|confirmo|confirmado|correcto|exacto|perfecto|bueno|hacelo|hacela|agendalo|agendala|agendalas|anotalo|pasalo|de una|esta bien|joya|por supuesto)\b/,
    no: /^\s*(?:no+|nop|cancela\w*|dejalo|deja|mejor no|olvidate|olvidalo|ni loco)\b/,
    fin: /^\s*(?:listo|asi esta bien|asi nomas|(?:muchas |mil )?gracias|chau|nada(?: mas)?|eso es todo|terminamos|adios|hasta (?:luego|manana)|nos vemos|ya esta|me voy)\b/,
    hora: /\bque hora\b|\bhora (?:es|son|tienen) (?:en|alla)\b/,
    llamar: /\b(?:buena hora|buen momento|puedo|conviene|es tarde|es temprano)\b.*\b(?:llam\w+|habl\w+|escrib\w+)/,
    anotar: new RegExp(PRE + '(?:dej[ae]\\w* (?:esto |eso )?anotad[oa]|dej[ae]\\w* una nota(?: de)?|anota(?:me|r|lo)?|apunta(?:me|r)?|toma nota(?: de)?|agrega(?:me|r)?(?: a)?(?: los| mis)? pendientes?)\\b'),
    pend: /\bque\b.*\b(?:pendientes?|atrasad\w+|sin hacer)\b|\b(?:tengo|hay|quedo|quedaron) (?:algo )?(?:pendientes?|atrasad\w+)\b/,
    ver: /\bque (?:cosas |mas )?(?:tengo|tenemos|hay|me (?:toca|espera))\b(?! que)|\bque (?:tengo|tenemos|hay) que hacer\b|\bresum\w+|\bcomo (?:viene|esta) (?:mi |el |la )?(?:dia|semana|agenda|manana)\b|\b(?:mi|la) agenda\b|^\s*agenda (?:de|del|para) (?:hoy|manana|la semana|esta semana)\s*$/,
    agendar: new RegExp(PRE + '(?:agenda(?:me|r|rme|lo|la|las|los)?|agende(?:mos|s|n)?|programa(?:me|r)?|recorda(?:me|rme)|recuerda(?:me)?|hace(?:me)? acordar|acordame|pone(?:me)?)\\b(?: me\\b)?(?: (?:de|que)\\b)?'),
    mover: new RegExp(PRE + '(?:(?:pasa|move|mueve|cambia|posterga|corre|atrasa|adelanta|reprograma)(?:me|lo|la|las|los|r|rlo|rla|rlas)?|pasemos|movamos|dejemos)\\b'),
    hecho: /\bya (?:lo |la |las |los )?(?:hice|emiti|mande|llame|termine|esta|estan|pague|envie|presente)\b|\b(?:marca|pone)\w*\b.*\bhech[oa]s?\b|^\s*(?:termine|hice|complete)\b/,
    hacer: new RegExp(PRE + '(?:hace(?:r|me|las|la)?|hag(?:as|amos|an)|emiti(?:r|las)?|emitas|emitamos)\\b(?! acordar).*\\bfactur'),
    nohacer: /\bno (?:me |las? |los? )*(?:hagas|hagamos|emitas|emitamos)\b/,
    ya: /\b(?:hace(?:las|lo|la|r|rlas|mos)?|hag(?:amos|as|a)(?:las|lo)?|haceme|emiti(?:las|r|rlas)?|emitamos(?:las)?|manda(?:las)?|larga(?:las)?|arranca)\b.*\b(?:ahora|ya|en este momento)\b|\b(?:ahora|ya) (?:hace|emiti|hagamos|emitamos)\w*\b|\bocupate\b/,
    clave: new RegExp('\\b(?:actuali\\w+|cambi\\w+|nueva|otra|venci\\w*|renov\\w+|guard\\w+|carg\\w+|modific\\w+)\\b.*\\b' + CLAVE + '\\b|\\b' + CLAVE + '\\b.*\\b(?:nueva|venci\\w*|cambi\\w*|actuali\\w*)\\b|\\b(?:' + CLAVE + '|clase)\\b.*\\b' + PORTAL + '\\b|\\b' + PORTAL + '\\b.*\\b(?:' + CLAVE + ')\\b|\\bactuali\\w+ (?:mi|la) (?:clase|llave)\\b'),
    vep: /\bautonom/,
    solo: { test: n => !!soloDe(n) },
    novep: /\b(?:llam|habl|pregunt|pag|mand|envi|revis|consult|reclam|busc|cobr|venc|marc|hecho|hecha|list)\w*|\bcuanto\b|\bya\b(?!\s*$)/,
    llave: /\b(?:llave|contrasena|clave|permiso)\b/,
    cuanto: /\bcuanto\b.*\b(?:factur\w+|cobr\w+|honorarios)\b/,
    ayuda: /\b(?:que|como) (?:podes|sabes|puedo)\b|\bayuda\b/,
    vos: /\b(?:como estas|como andas|que tal|y vos|todo bien)\b/,
    prender: new RegExp(PRE + '(?:prende(?:me|r|la|las|lo|los)?|prendas|encende(?:me|r)?|enciende|levanta(?:me|r)?|desperta(?:me|r)?)\\b.*\\b(?:robots?|app|aplicacion|pc|compu\\w*|gestor|programa)\\b'),      // 🔌 lo atiende el timbre de la PC
    hola: /^\s*(?:hola|buen dia|buenos dias|buenas)\b/
  };
  const EJEMPLOS = 'Podés decirme: qué tengo hoy, agendame llamar a alguien el jueves a las diez, pasá las facturas para mañana, o anotá algo en pendientes.';
  // ---------------------------------------------------------------- lo que el micrófono escribe mal
  /** Cómo suena una palabra en castellano rioplatense: «hacé» y «ase» suenan igual. */
  const suena = w => norm(w).replace(/[^a-z0-9]/g, '').replace(/ch/g, '1').replace(/h/g, '').replace(/qu(?=[ei])/g, 'k').replace(/c(?=[ei])/g, 's').replace(/g(?=[ei])/g, 'j')
    .replace(/[cq]/g, 'k').replace(/z/g, 's').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/(.)\1+/g, '$1');
  /** Cuántas letras hay que cambiar para pasar de una a la otra. */
  function difiere(a, b) {
    let f = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); f = g; }
    return f[b.length];
  }
  const parecidas = (a, b) => { const x = suena(a), y = suena(b), l = Math.min(x.length, y.length); return x === y || (l >= 4 && difiere(x, y) <= (l >= 8 ? 2 : 1)); };
  const DIAS_SUENAN = new Map([...SEMANA, 'mañana', 'hoy'].map(d => [suena(d), d]));
  /** «juebes» es jueves: un día mal escrito no puede terminar en otro día. */
  /** «El quince de junio», en letras: el micrófono a veces lo escribe así. */
  const EN_LETRAS = 'x x dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta'.split(' ');
  const conNumero = s => s.replace(/(^|\s)((?:el|d[ií]a)\s+)([a-záéíóú]+(?:\s+y\s+uno)?)(?=\s+de\s+(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic))/giu, (t, a, b, w) => { const k = /y\s+uno$/i.test(w) ? 31 : EN_LETRAS.indexOf(norm(w).trim()); return k > 1 ? a + b + k : t; });
  const conDias = s => conNumero(s.replace(/[\p{L}]+/gu, w => { const d = DIAS_SUENAN.get(suena(w)); return d && norm(d) !== norm(w) ? d : w; }));
  const VERBOS = ['agendá', 'agendame', 'agendalo', 'agendar', 'programá', 'recordame', 'acordame', 'anotá', 'anotame', 'apuntá', 'apuntame', 'pasá', 'pasame', 'pasalo', 'pasala', 'pasalas', 'mové', 'movelo', 'movelas', 'cambiá', 'cambialo',
    'postergá', 'reprogramá', 'marcá', 'marcalo', 'emití', 'emitilas', 'hacelas', 'hacelo', 'ocupate', 'prendé', 'prendeme'].map(v => [v, suena(v)]);
  const HACE = /^(?:h?a[sz][ie]|aci|ace|haz|has|as|hacen|haces|hise|hazme|ase[rn]?)$/;      // «hacé las facturas» llega como «así la facturas»
  const RELLENO = /^(?:por|favor|bueno|dale|che|y|entonces|ok|a|ver|podes|podrias|quiero|quisiera|necesito|que|me|vos|hola|hey|daniela|daniella|daniel|dani|eh|em|este)$/;
  const NORMALES = /^(?:pasado|manana|hoy|semana|para|todo|cada|nada|cosas?|casa|hora|como|cuando|cuanto|tengo|tenes|hice|mande|pague)$/;
  /** El mismo pedido con el verbo del principio corregido por cómo suena. '' si no hay nada para corregir. */
  function corregir(txt) {
    const p = txt.split(/\s+/).filter(Boolean), limpia = w => norm(w || '').replace(/[^a-z0-9]/g, '');
    for (let i = 0; i < Math.min(p.length, 7); i++) {
      if (HACE.test(limpia(p[i])) && p[i + 1]) return ['hacé', ...p.slice(i + 1)].join(' ');
      let mejor = null;
      for (let k = 1; k <= 3 && i + k <= p.length; k++) {
        const t = p.slice(i, i + k).map(limpia); if (t.some(w => NORMALES.test(w))) break;
        const x = suena(t.join(''));
        for (const [v, y] of VERBOS) {
          const d = difiere(x, y), tope = y.length >= 8 ? 2 : y.length >= 5 && x.length >= 4 ? 1 : x.slice(0, -1) === y.slice(0, -1) ? 1 : 0;
          if (d <= tope && (!mejor || d < mejor.d)) mejor = { d, k, v };
        }
      }
      if (mejor) return [mejor.v, ...p.slice(i + mejor.k)].join(' ');
      if (!RELLENO.test(limpia(p[i]))) return '';
    }
    return '';
  }
  // ---------------------------------------------------------------- ⏱️ mi tiempo por cliente (Pablo, 25/12/2026)
  const CUANTOS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, noventa: 90 };
  /** «una hora y media», «20 minutos», «tres cuartos de hora» → minutos. null si no dijo cuánto. */
  function minutosDichos(txt) {
    let x = norm(txt).replace(/\btres cuartos? de hora\b/g, '45 minutos').replace(/\bun cuarto de hora\b/g, '15 minutos').replace(/\bmedia hora\b/g, '30 minutos')
      .replace(/\b(treinta|cuarenta|cincuenta) y (cinco|uno|dos|tres|cuatro|seis|siete|ocho|nueve)\b/g, (z, a, b) => CUANTOS[a] + CUANTOS[b]).replace(/\b[a-z]+\b/g, w => CUANTOS[w] || w);
    const h = /\b(\d+(?:[.,]\d)?) ?(?:horas?|hs?)\b(?: (?:y|con))?(?: (media|cuarto|\d+)\b)?/.exec(x);
    if (h) return Math.round(parseFloat(h[1].replace(',', '.')) * 60) + (h[2] === 'media' ? 30 : h[2] === 'cuarto' ? 15 : +h[2] || 0);
    const m = /\b(\d+) ?(?:minutos?|mins?)\b/.exec(x);
    return m ? +m[1] : null;
  }
  const cuantoDicho = m => m < 60 ? m + (m === 1 ? ' minuto' : ' minutos') : Math.floor(m / 60) + (m < 120 ? ' hora' : ' horas') + (m % 60 ? ' y ' + m % 60 + ' minutos' : '');
  const SIN_CLIENTE = 'Sin cliente';                          // el tiempo es de un cliente o no lo es (Pablo, 28/12/2026)
  /** ¿A qué cliente nombró? Uno solo, o '' si ninguno o si puede ser más de uno. */
  function clienteDicho(txt, datos) {
    const n = norm(txt), w = n.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), l = datos.nombres || [];
    const igual = l.find(x => norm(x) === n.trim()); if (igual) return igual;
    const pelado = x => norm(x).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).join(' '), entero = l.filter(x => pelado(x) && (' ' + w.join(' ') + ' ').includes(' ' + pelado(x) + ' ')).sort((a, b) => b.length - a.length)[0]; if (entero) return entero;
    const puntos = l.map(x => norm(x).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(p => p.length > 3).reduce((s, p) => s + (w.includes(p) ? 2 : w.some((y, i) => (y.length > 3 && parecidas(y, p)) || (w[i + 1] && y.length > 1 && w[i + 1].length > 2 && parecidas(y + w[i + 1], p))) ? 1 : 0), 0));
    const max = Math.max(0, ...puntos);
    return max && puntos.filter(p => p === max).length === 1 ? l[puntos.indexOf(max)] : '';
  }
  const LARGO = 180;                                         // más de tres horas seguidas: seguro que se olvidó de cortarlo
  const PARA = /^\s*(?:(?:ya|listo|bueno|ok|dale|daniela)[ ,]+)*(?:termine|termino|terminado|pare|paro|corta(?:lo|me)?|para(?:lo)?|frena(?:lo)?|deje)\b/;
  const ARRANCA = /\b(?:arranco|arranque|arrancamos|empiezo|empece|empezamos|comienzo|comence|me pongo|estoy trabajando|sigo|contame el tiempo|conta(?:me)? el tiempo|pone(?:me)? el (?:reloj|cronometro))\b/;
  const SUMA = /\b(?:anota\w*|suma\w*|carga\w*|pone\w*|trabaje|estuve|dedique|me llevo|le dedique|agrega\w*)\b/;
  /** ⏱️ null = no habla del tiempo. */
  function tiempoDe(orig, e, d0, ahora, di, ia) {
    const datos = { ...d0, nombres: d0.tiempos || d0.nombres };      // también los que no tienen carpeta (Pablo, 28/12/2026)
    const n = norm(orig), reloj = datos.reloj, sigue = { tipo: 'mas' }, min = ia ? ia.minutos || null : minutosDichos(n), nombro = (ia && ia.cliente && clienteDicho(ia.cliente, datos)) || clienteDicho(n, datos);
    const pide = ia ? ia.accion : '', ok = (decir, voz, mas, esp) => di(decir, esp === undefined ? sigue : esp, { tiempo: true, voz, ...mas });
    const opciones = [...(datos.nombres || []), 'Otro cliente'], de = c => c === SIN_CLIENTE ? 'tareas sin cliente' : c;
    // «Sin cliente» no se cuenta: si nombra la app o algo suyo, le pregunto de quién es
    const otro = /\b(?:otro|nuevo) cliente\b|\bcliente nuevo\b/.test(n) || !!(ia && norm(ia.cliente || '') === 'otro cliente'), nadie = !nombro && /\b(?:la app|aplicacion|los robots|programa|estudio|sin cliente|ningun cliente|mis cosas|lo mio)\b/.test(n);
    const anoto = (c, m, desde, mas) => ok('⏱️ Anotado: ' + cuantoDicho(m) + ' con ' + de(c) + '.', 'Listo, lo anoté para ' + M(de(c)) + '.', { anotar: [c, desde || 0, m], ...mas });
    const cerrado = () => { const m = Math.round((ahora.getTime() - reloj.ms) / 60000); return m > 0 && m <= LARGO ? m : 0; };
    const arranco = c => {
      if (reloj && reloj.cliente === c) return ok('Ya estoy contando con ' + de(c) + ', desde ' + horaDicha(reloj.ms) + '.', 'Ya lo estoy contando.');
      if (reloj && (ahora.getTime() - reloj.ms) / 60000 > LARGO) return largo();
      const m = reloj ? cerrado() : 0;
      return ok((m ? 'Cerré ' + cuantoDicho(m) + ' con ' + de(reloj.cliente) + '. ' : '') + '⏱️ Empecé a contar con ' + de(c) + '. Cuando termines, decime «terminé».', 'Empecé a contar con ' + M(de(c)) + '.', { reloj: { cliente: c, ms: ahora.getTime() }, ...(m ? { anotar: [reloj.cliente, reloj.ms, m] } : {}) });
    };
    const largo = () => { const m = Math.round((ahora.getTime() - reloj.ms) / 60000), p = 'El reloj de ' + de(reloj.cliente) + ' lleva ' + cuantoDicho(m) + '. ¿Trabajaste todo ese tiempo? Si no, decime cuántos minutos fueron.'; return ok(p, 'Pasó mucho tiempo. ¿Cuántos minutos fueron?', { opciones: ['Sí, todo', 'No lo cuentes'] }, { tipo: 'reloj', pregunta: p, min: m }); };
    if (e && e.tipo === 'reloj' && reloj) {
      if (min) return anoto(reloj.cliente, min, reloj.ms, { reloj: null });
      if (/\bno lo cuentes\b|\bborra\w*\b|\bnada\b|\bdescart\w+/.test(n)) return ok('Listo, no lo cuento.', 'Listo, no lo cuento.', { reloj: null });
      if (/^\s*(?:si+|dale|todo|claro)\b/.test(n)) return anoto(reloj.cliente, e.min, reloj.ms, { reloj: null });
      if (/^\s*no+\b/.test(n)) return ok('¿Cuántos minutos fueron?', '¿Cuántos minutos fueron?', null, e);
    }
    if (e && e.tipo === 'tiempo' && e.nuevo) {
      if (/^\s*(?:no+|nada|dejalo|cancela\w*)\s*$/.test(n)) return ok('Listo, no anoto nada.', 'Listo, no hago nada.');
      let c = [].concat(orig).join(' ').replace(/^\s*(?:hola |ok )?daniela\b[\s,.]*|[\s,]*\bdaniela[.\s]*$/gi, '').replace(/^\s*(?:se llama|es|para|con)\s+/i, '').replace(/\s+/g, ' ').trim(); if (c.indexOf('.') === c.length - 1) c = c.slice(0, -1);      // el punto que pone el dictado, no el de S.R.L.
      c = (datos.nombres || []).find(x => norm(x) === norm(c)) || (c === c.toLowerCase() ? c.replace(/(^| )(\p{L})/gu, (z, a, b) => a + b.toUpperCase()) : c);
      if (c.length < 3 || c.length > 40 || /[^\p{L}\p{N} .,&'’()-]/u.test(c) || /^(?:otro|sin) cliente$/.test(norm(c))) return comoSeLlama(e.min, e.arranca);
      return e.arranca ? arranco(c) : e.min ? anoto(c, e.min) : cuanto(c);
    }
    if (e && e.tipo === 'tiempo') {
      if (otro) return comoSeLlama(min || e.min, e.arranca);
      const c = nombro || e.cliente, m = min || e.min;
      if (nombro || min) return e.arranca ? arranco(c) : !c ? cual(m) : m ? anoto(c, m) : cuanto(c);
      if (/^\s*(?:no+|nada|dejalo|cancela\w*)\b/.test(n)) return ok('Listo, no anoto nada.', 'Listo, no hago nada.');
    }
    function cual(m, arranca) { return ok('¿Con qué cliente?', '¿Con qué cliente?', { opciones }, { tipo: 'tiempo', pregunta: '¿Con qué cliente?', min: m || 0, arranca: !!arranca }); }
    function comoSeLlama(m, arranca) { return ok('¿Cómo se llama el cliente?', '¿Cómo se llama el cliente?', null, { tipo: 'tiempo', pregunta: '¿Cómo se llama el cliente?', min: m || 0, arranca: !!arranca, nuevo: true }); }
    function cuanto(c) { return ok('¿Cuántos minutos fueron con ' + de(c) + '?', '¿Cuántos minutos fueron?', null, { tipo: 'tiempo', pregunta: '¿Cuántos minutos fueron?', cliente: c }); }
    if (/\bcuanto (?:tiempo )?(?:llevo|llevamos|va|voy|hace que (?:estoy|arranque|empece))\b/.test(n) && (reloj || /\btiempo\b/.test(n)))
      return reloj ? ok('Llevás ' + cuantoDicho(Math.max(0, Math.round((ahora.getTime() - reloj.ms) / 60000))) + ' con ' + de(reloj.cliente) + '.', 'Te lo dejo en pantalla.') : ok('No tengo ningún reloj andando. Lo que ya anotaste está en la app de la PC, en Valor hora.', 'No tengo ningún reloj andando.');
    if (reloj && (pide === 'parar_reloj' || (PARA.test(n) && n.trim().split(/\s+/).length <= 7 && !(!nombro && /\blo de\b|\bde \w{4,}/.test(n)) && (!nombro || nombro === reloj.cliente)))) {
      if (min) return anoto(reloj.cliente, min, reloj.ms, { reloj: null });
      const m = Math.round((ahora.getTime() - reloj.ms) / 60000);
      return m > LARGO ? largo() : m < 1 ? ok('No llegó al minuto, así que no lo anoto.', 'Listo, no lo cuento.', { reloj: null }) : anoto(reloj.cliente, m, reloj.ms, { reloj: null });
    }
    if (pide === 'parar_reloj') return ok('No tengo ningún reloj andando. Si querés, decime cuántos minutos fueron y con quién.', 'No tengo ningún reloj andando.');
    if (pide === 'anotar_tiempo' || (!pide && min && (nombro || otro || nadie) && SUMA.test(n) && !/\b(?:en|dentro de|cada) \d+ (?:min|hora)|\b(?:antes|despues|llam\w+)\b/.test(n) && !/\b(?:recorda|agenda)\w*/.test(n)))
      return otro ? comoSeLlama(min) : !nombro ? cual(min) : !min ? cuanto(nombro) : min > 720 ? ok('Eso son más de doce horas. ¿Cuántos minutos fueron?', '¿Cuántos minutos fueron?', null, { tipo: 'tiempo', pregunta: '¿Cuántos minutos fueron?', cliente: nombro }) : anoto(nombro, min);
    if (pide === 'arrancar_reloj' || (!pide && ARRANCA.test(n) && (nombro || otro || nadie || /\b(?:reloj|cronometro|el tiempo)\b/.test(n)) && !/\b(?:recorda|agenda)\w*|\bmanana\b/.test(n))) return otro ? comoSeLlama(0, true) : nombro ? arranco(nombro) : cual(0, true);
    return null;
  }

  // ---------------------------------------------------------------- 📓 el cuaderno (Pablo, 25/12/2026: «este ya lo hice, pum, que lo tache»)
  // Lo arma la PC (transformaciones/cuaderno.py). Lo que le decís viaja como CUADERNO|operación|id|dato y se ve al instante, aunque la PC duerma.
  const AVATAR = { vigia: 'el Vigía', jefe: 'el Jefe de procesos', diablo: 'el Abogado del diablo' };
  // Quién la hace: puede ser más de uno (Pablo, 26/12/2026). Los contadores y Daniela no contestan: la tarea te la recuerdo a vos ese día.
  const GENTE = { yo: 'vos', daniela: 'Daniela', ...AVATAR, sueldos: 'el Contador de sueldos', impuestos: 'el Contador de impuestos', tiempo: 'el Contador del tiempo', claude: 'Claude' };
  const enLista = s => { const v = String(s || '').split(','); return Object.keys(GENTE).filter(k => v.includes(k)); }, quienes = x => enLista(x.con);
  const juntar = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0] || '', nombrar = (s, pablo) => juntar(enLista(s).map(k => k === 'yo' && pablo ? 'Pablo' : GENTE[k]));
  const aCargo = s => ('a cargo de ' + nombrar(s)).replace('de el ', 'del ');
  /** A quién se le puede asignar (Pablo, 27/12/2026). Los contadores y el Abogado hacen lo programado: una norma nueva la ven él y Claude. Daniela, cuando pueda hacer tareas sola. */
  const ASIGNA = ['yo', 'jefe', 'vigia', 'claude'], asignables = s => enLista(s).filter(k => ASIGNA.includes(k)).join(',');
  const noVa = s => { const q = enLista(s).filter(k => !ASIGNA.includes(k)); return !q.length ? '' : q.join() === 'daniela' ? 'A mí todavía no me podés asignar tareas: igual te las recuerdo' : ('A ' + nombrar(q.join(','))).replace('A el ', 'Al ').replace(' y el ', ' y al ') + ' no le' + (q.length > 1 ? 's' : '') + ' asigno tareas, porque ' + (q.length > 1 ? 'hacen' : 'hace') + ' lo que tiene' + (q.length > 1 ? 'n' : '') + ' programado. Si hay que cambiarle algo, lo ven vos y Claude'; };
  /** Los que ya contestaron. */
  const contestaron = x => !x.r ? [] : typeof x.r === 'string' ? enLista(x.r) : quienes(x).filter(k => AVATAR[k]);
  /** La están mirando otros y no vos: hasta que contesten, no te la pregunto. */
  const esperando = x => { const q = quienes(x); return !x.r && !q.includes('yo') && q.some(k => AVATAR[k]); };
  const R_CLAUDE = /\b(?:claude|claud|clod|cloud)\b/;
  /** «que lo hagamos yo y el Vigía» → ['yo', 'vigia']. */
  const quienesDe = n => [[/\b(?:yo|nosotros|conmigo|a mi)\b/, 'yo'], [/\b(?:a|con|para|y) daniela\b|\b(?:con|a|para|y) vos\b|\bvos y\b/, 'daniela'], [/\bjefe\b/, 'jefe'], [/\b(?:diablo|abogad[oa])\b/, 'diablo'], [/\bvigia\b/, 'vigia'], [/\bcontador\w*\b.*\bsueldos?\b/, 'sueldos'], [/\bcontador\w*\b.*\bimpuestos?\b/, 'impuestos'], [/\bcontador\w*\b.*\btiempos?\b/, 'tiempo'], [R_CLAUDE, 'claude']].filter(([r]) => r.test(n)).map(x => x[1]);
  const avatarDe = n => /\bvigia\b/.test(n) ? 'vigia' : /\bjefe\b/.test(n) ? 'jefe' : /\b(?:diablo|abogad[oa])\b/.test(n) ? 'diablo' : '';
  const deIso = f => { const p = f.split('-').map(Number); return { a: p[0], m: p[1] - 1, d: p[2] }; }, aIso = f => f.a + '-' + String(f.m + 1).padStart(2, '0') + '-' + String(f.d).padStart(2, '0');
  // Prioridades (Pablo, 26/12/2026): 1 🔴, 2 🟡, 3 🟢. El plazo corre desde que se creó; los días los manda la PC (cuaderno.py → PLAZOS)
  // Con día puesto se cuenta al revés: entra en plazo 30, 20 o 10 días antes (Pablo, 27/12/2026)
  const PUNTO = { 0: '⚪', 1: '🔴', 2: '🟡', 3: '🟢' }, plazosDe = datos => datos.plazos || { 1: 10, 2: 20, 3: 30 }, plazosDia = datos => plazosDe(datos).dia || { 1: 30, 2: 20, 3: 10 };
  const localIso = d => aIso({ a: d.getFullYear(), m: d.getMonth(), d: d.getDate() }), masDias = (f, n) => { const x = deIso(f); return new Date(Date.UTC(x.a, x.m, x.d + n)).toISOString().slice(0, 10); };
  /** Para qué día está, tenga hora (agendado) o solo el día. */
  const diaDe = x => x.f || (x.ms ? localIso(new Date(x.ms)) : '');
  const R_PRI = /\b(?:con |en |de |es |a |la |una |tiene |ponele |pone )*(?:prioridad (?:numero |de |en |la )*([123]|un[oa]|dos|tres|alta|maxima|media|baja|minima|roj[oa]|amarill[oa]|verde)|(alta|maxima|media|baja|minima) prioridad|en (rojo|amarillo|verde))\b/;
  const R_SINPRI = /\b(?:sin|(?:sac|quit)\w+(?: la)?) prioridad\b/;
  /** «prioridad uno» → '1'; «sin prioridad» → ''; null = no habla de eso. */
  function priDe(n) {
    if (R_SINPRI.test(n)) return '';
    const m = R_PRI.exec(n), v = m && (m[1] || m[2] || m[3]); if (!v) return null;
    return /^(?:1|un|alta|max|roj)/.test(v) ? '1' : /^(?:2|dos|media|amar)/.test(v) ? '2' : '3';
  }
  const UNO = '(?:(?:el|la|al)\\s+)?(?:claude|claud|clod|cloud|yo|mi|vos|daniela|jefe(?:\\s+de\\s+procesos?)?|vigia|abogad[oa](?:\\s+del\\s+diablo)?|contador(?:\\s+del?\\s+(?:sueldos|impuestos|tiempo))?)', VARIOS = '(' + UNO + '(?:\\s+(?:(?:y|e|con)\\s+)?' + UNO + ')*)';
  const HAGA = '(?:hag\\w+|ve\\w+|mir\\w+|revis\\w+|encarg\\w+)', gente = s => enLista([...quienesDe(s), /\bmi\b/.test(s) ? 'yo' : '', /\bvos\b/.test(s) ? 'daniela' : ''].join(',')).join(',');
  const R_REPARTO = ['(?:a\\s+)?cargo\\s+(?:de(?:l)?\\s+)?' + VARIOS, '(?:a\\s+)?cargo\\s+(mi[oa])', '(?:los\\s+|el\\s+)?responsables?\\s+(?:(?:es|son|somos|soy|a)\\s+)?' + VARIOS, 'asign\\w+\\s+a(?:l)?\\s+' + VARIOS, '(?:para\\s+)?que\\s+(?:se\\s+)?l[oa]s?\\s+' + HAGA + '\\s+' + VARIOS, '(?:para\\s+)?que\\s+' + VARIOS + '\\s+l[oa]s?\\s+' + HAGA, 'l[oa]\\s+(?:hace\\w*|hago|veo|vemos)\\s+' + VARIOS].map(r => new RegExp('\\b' + r + '\\b'));
  /** 👥 Lo que ya dijo de prioridad y de quién la hace: {pri, con, n: el texto sin eso, con el mismo largo}. pri undefined = no lo dijo; '' = sin prioridad. */
  function reparto(n) {
    const r = { pri: undefined, con: '', n }, p = priDe(n); let m;
    if (p !== null) { r.pri = p; m = (p ? R_PRI : R_SINPRI).exec(n); r.n = tapar(n, m.index, m[0].length); const c = new RegExp('^\\s+(?:(?:y|con|para|a)\\s+)?' + VARIOS + '\\s*$').exec(r.n.slice(m.index)); if (c) { r.con = gente(c[1]); r.n = r.n.slice(0, m.index).padEnd(n.length); } }
    for (const x of R_REPARTO) if (!r.con && (m = x.exec(r.n))) { r.con = /^mi[oa]$/.test(m[1]) ? 'yo' : gente(m[1]); r.n = tapar(r.n, m.index, m[0].length); }
    return r;
  }
  const dijoReparto = n => { const r = reparto(n); return r.pri !== undefined || !!r.con; };
  /** Todo el cuaderno, con lo que pediste y la PC todavía no tomó. Lo agendado sale del calendario, que es lo que está al día. */
  function cuaderno(datos) {
    const l = (datos.cuaderno || []).map(({ yo, ...x }) => ({ ...x, con: enLista(yo ? 'yo' : x.con).join(',') })), h = new Date(), hoy = String(h.getDate()).padStart(2, '0') + '/' + String(h.getMonth() + 1).padStart(2, '0') + '/' + h.getFullYear(), hoyIso = localIso(h), ag = datos.agenda || [];
    l.filter(x => x.k === 'ag' && !x.h).forEach(x => {
      const a = ag.find(y => y.id === x.id); x.ms = a ? a.ms : Date.parse(x.fh.replace(' ', 'T') + ':00-03:00'); x.a = a;
      if (!a && !x.nc && x.ms > h.getTime() - 6 * DIA && x.ms < h.getTime() + 59 * DIA) x.b = true;      // ya no está en el calendario: la hiciste o la borraste, y la PC todavía no se enteró
    });
    ag.forEach(a => { if (!a.id || !l.some(x => x.id === a.id)) l.push({ id: a.id || 'cal' + a.ms, k: 'ag', t: sinRep(a.titulo), rep: repDe(a.titulo), ms: a.ms, a, sola: esSolo(a.titulo) || esVep(a.titulo) ? 1 : 0, fijo: !a.id }); });
    (datos.cola || []).forEach(c => {
      if (l.some(x => x.id === c.id)) return;
      if (/^mia/.test(c.id) && /^NOVEDAD\|/.test(c.t)) return;      // todavía viaja: entra cuando tiene su número de verdad, así lo podés asignar
      if (/^NOVEDAD\|(?:si|esta)\|/.test(c.t)) {             // «me interesa»: ya se ve en el cuaderno, aunque la PC no lo haya tomado
        const n = ((datos.equipo || {}).avisos || []).find(x => x.k === 'nov' && x.id === c.t.split('|')[2]); if (n) l.push({ id: c.id, k: 'nota', t: n.t, cr: hoyIso, con: n.con, c: n.c, d: n.de, u: n.u }); return;
      }
      if (/^(?:PRESUPUESTO|ERRORES|NOVEDAD)\|/.test(c.t)) return;
      if (!/^CUADERNO\|/.test(c.t)) { l.push({ id: c.id, k: 'nota', t: c.t, cr: hoyIso }); return; }
      const t = c.t.slice(9);
      if (/^notap?\|/.test(t)) { const p = t.split('|'), pri = p[0] === 'notap' ? +p.splice(1, 1)[0] : 0; l.push({ id: c.id, k: 'nota', p: pri, pd: hoyIso, cr: hoyIso, con: p[1], f: p[2], c: p[3], t: p.slice(4).join('|') }); return; }
      if (/^nueva\|/.test(t)) { const p = t.split('|'), a = l.filter(y => y.k === 'ag' && !y.h && y.t === p.slice(3).join('|')).pop(); if (a) Object.assign(a, { p: +p[1] || 0, pd: hoyIso, con: enLista(p[2]).join(',') }); return; }
      t.split('¦').forEach(o => {
        const [op, id, dato] = o.split('|'), x = l.find(y => y.id === id); if (!x) return;
        if (op === 'agenda') {                             // le pusiste día y hora: sigue en la lista, ahora como agendada
          const a = l.filter(y => y.k === 'ag' && !y.ag && !y.fijo && y.t.startsWith(x.t.replace(/\s*…$/, '').slice(0, 60))).pop();
          if (a) { Object.assign(a, { cr: x.cr, p: x.p, pd: x.pd, con: x.con, r: x.r, d: x.d, u: x.u }); x.b = true; }
        } else if (op === 'pri') { x.p = +dato || 0; x.pd = hoyIso; }
        else if (op === 'hecho' || op === 'si' || op === 'no') x.h = hoy;
        else if (op === 'borrar') x.b = true;
        else if (op === 'dia') x.f = dato;
        else if (op === 'rep') x.rep = dato;
        else if (op === 'con') { const q = enLista(dato); x.r = contestaron(x).filter(k => q.includes(k)).join(','); x.con = q.join(','); }
        else if (op === 'abrir') { x.h = ''; x.b = false; }
      });
    });
    const pl = plazosDe(datos), pd = plazosDia(datos);
    return l.filter(x => !x.b).map(x => { const d = diaDe(x); return { ...x, ini: x.p && d ? masDias(d, -pd[x.p]) : '', tp: !x.p ? '' : d || (x.cr || x.pd ? masDias(x.cr || x.pd, +pl[x.p]) : '') }; });
  }
  const ddmm = f => f.slice(8, 10) + '/' + f.slice(5, 7);
  /** Cómo viene de plazo según su prioridad: {mal, t} y, con día, además {falta} (todavía no toca) o {fuera} (se pasó). null = no tiene prioridad. */
  function plazo(x, ahora) {
    if (!x.p || !x.tp) return null;
    const q = dias(deIso(x.tp), partes(ahora)), d = diaDe(x);
    if (!d) return { mal: true, t: 'Sin agendar: ' + (q < 0 ? 'el plazo venció el ' + ddmm(x.tp) : 'tenés plazo hasta el ' + ddmm(x.tp) + (q === 0 ? ', es hoy' : q === 1 ? ', es mañana' : ', quedan ' + q + ' días')) };
    if (q < 0) return { mal: true, fuera: true, t: 'Fuera de plazo: era para el ' + ddmm(d) };
    return dias(deIso(x.ini), partes(ahora)) > 0 ? { mal: false, falta: true, t: 'Todavía falta: entra en plazo el ' + ddmm(x.ini) } : { mal: false, t: 'En plazo: es para ' + (q === 0 ? 'hoy' : 'el ' + ddmm(d)) };
  }
  /** Con prioridad y sin día: Daniela te pregunta cuándo. La 1, siempre; la 2 y la 3, cuando quedan pocos días. */
  const sinDia = (datos, ahora) => abiertas(datos).filter(x => x.k !== 'sug' && x.p && !diaDe(x) && !esperando(x) && (x.p === 1 || (x.tp && dias(deIso(x.tp), partes(ahora)) <= 5)));
  const preguntaDia = (l, ahora) => 'Pablo, «' + nombreDe(l[0]) + '» tiene prioridad ' + l[0].p + ' y todavía no está agendado' + (l[0].tp ? dias(deIso(l[0].tp), partes(ahora)) < 0 ? '. El plazo venció el ' + ddmm(l[0].tp) : '. Hay plazo hasta el ' + ddmm(l[0].tp) : '') + '.' + (l.length > 1 ? ' Y tenés ' + (l.length - 1) + ' más así.' : '') + ' ¿Cuándo lo vas a hacer?';
  // av = la avisa su contador: no se lista en el cuaderno (Pablo, 30/12/2026: «dejar lo que no me avisa nadie»), pero se puede marcar hecha
  const delContador = datos => cuaderno(datos).filter(x => x.av && !x.h);
  const abiertas = datos => cuaderno(datos).filter(x => !x.h && !x.av).map((x, i) => ({ x, i })).sort((a, b) => ((a.x.p || 9) - (b.x.p || 9)) || (a.x.p ? 0 : (a.x.k === 'sug') - (b.x.k === 'sug')) || (!diaDe(a.x) - !diaDe(b.x)) || diaDe(a.x).localeCompare(diaDe(b.x)) || (a.x.ms || 0) - (b.x.ms || 0) || a.i - b.i).map(a => a.x);
  /** Lo que ya no hace falta mirar en el cuaderno: tiene quién lo hace y día (Pablo, 26/12/2026: «sin prioridad» también es una prioridad). Queda en la ficha de cada uno.
      Vuelve a aparecer si está atrasado, o si el avatar ya contestó. Elegiste el día: que se pase del plazo no la retiene (Pablo, 27/12/2026). */
  const repartida = (x, ahora) => { const d = diaDe(x), p = plazo(x, ahora); return x.k !== 'sug' && !!d && !x.r && !(p && p.mal) && dias(deIso(d), partes(ahora)) >= 0 && !(x.a && x.a.atrasado) && !!(x.sola || x.con); };
  const porRepartir = (datos, ahora) => abiertas(datos).filter(x => !repartida(x, ahora));
  /** Los números de la última lista que te mostró; si no te mostró ninguna, el orden de siempre. */
  const numeradas = (datos, estado) => { const l = cuaderno(datos), v = estado && estado.lista; return v ? v.map(id => l.find(x => x.id === id) || null) : abiertas(datos).concat(delContador(datos)); };
  /** Lo que hay que preguntarte hoy: con fecha cumplida. Lo que es para ver con otro espera a que ese otro conteste. */
  const paraHoy = (datos, ahora) => abiertas(datos).filter(x => x.k !== 'sug' && x.f && dias(deIso(x.f), partes(ahora)) <= 0 && !esperando(x));
  const nombreDe = x => x.t.replace(/\s*…$/, '') + (x.c ? ', de ' + limpiar(x.c) : '');
  const paraBuscar = x => ({ titulo: (x.t + ' ' + (x.c || '') + ' ' + (x.o || '').replace(/_/g, ' ')).replace(/(?:\p{L}\.){3,}/gu, y => y.replace(/\./g, '')), x });      // «el futuro» es F.U.T.U.R.O.
  const cuandoEs = (f, ahora) => diaDicho(armar(deIso(f), 12, 0), ahora);
  const renglon = (x, ahora) => nombreDe(x) + (x.p ? ' · prioridad ' + x.p : '') + (x.ms ? ' (agendado para ' + diaDicho(x.ms, ahora) + ' a ' + horaDicha(x.ms) + ')' : x.f ? ' (' + (dias(deIso(x.f), partes(ahora)) < 0 ? 'era para ' : '') + cuandoEs(x.f, ahora) + ')' : '') + (x.con ? ' · a cargo: ' + nombrar(x.con, true) : '') + (x.k === 'sug' ? ' · lo propone ' + AVATAR[x.de] : '');
  const ORDEN = { primer: 1, primera: 1, primero: 1, segunda: 2, segundo: 2, tercera: 3, tercero: 3, cuarta: 4, cuarto: 4, quinta: 5, quinto: 5, sexta: 6, septima: 7, octava: 8, novena: 9, decima: 10 };
  const CARD = '\\d{1,2}|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce', MES_ = '(?! (?:de )?(?:' + MESES.join('|') + '))';
  const R_REF = new RegExp('(?<!\\b(?:a|para|desde|hasta|dia) )\\b(?:la|el|las|los|numero|punto|de la|a la)\\s+(?:numero |punto )?(' + CARD + '|' + Object.keys(ORDEN).join('|') + ')\\b' + MES_ + '|(?<=\\d |\\d  )(?:y )?\\s*(\\d{1,2})\\b(?! ?(?:hs|horas?|dias?|min))' + MES_, 'g');
  const R_VERBO = /(?:\by )?\s*\b(?:agenda|borra|tacha|pasa|saca|marca|pone|elimina|deja|quita|implementa|descarta)(?:me|r)?\s*(?:a |lo de )?$/;
  /** «La 1 agendámela para el lunes, la 3 ya la hice y la 4 borrala» → [{ns: [1], t: '…'}, …]. */
  function porNumero(n) {
    n = n.replace(/\b(prioridad (?:[123]|un[oa]|dos|tres|alta|media|baja)) (?:a|para|en) ((?:la|el) (?:\d{1,2}|un[oa]|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez))\b/g, '$2 $1');      // «prioridad 1 a la 3»
    const v = [...n.matchAll(R_REF)].map(m => ({ i: m.index, fin: m.index + m[0].length, n: +(m[1] || m[2]) || CUANTOS[m[1]] || ORDEN[m[1]] })).filter(x => x.n);
    v.forEach((x, k) => { const antes = n.slice(k ? v[k - 1].fin : 0, x.i), m = R_VERBO.exec(antes); x.ini = k === 0 ? 0 : m ? v[k - 1].fin + m.index : x.i; });
    const s = v.map((x, k) => ({ ns: [x.n], t: (n.slice(x.ini, x.i) + ' ' + n.slice(x.fin, k + 1 < v.length ? v[k + 1].ini : n.length)).replace(/\s+/g, ' ').trim() }));
    for (let k = s.length - 1; k >= 0; k--) if (/^(?:y|e|tambien)?$/.test(s[k].t)) { const o = s[k + 1] || s[k - 1]; if (o) { s[k].t = o.t; } }
    return s;
  }
  /** Todo lo que pide para una anotación: «la 3 prioridad 1 y pasala para el lunes» son dos cosas. */
  function pedidos(t, ahora) {
    const p = priDe(t); if (p === null) { const q = queHacer(t, ahora); return q ? [q] : []; }
    const q = queHacer(t.replace(p ? R_PRI : R_SINPRI, ' '), ahora);
    return [{ que: 'pri', p }].concat(q && ((q.que === 'dia' && (q.fecha || q.hora !== null)) || q.que === 'con') ? [q] : []);
  }
  /** Qué quiere hacer con esa anotación. null = no se entiende. */
  function queHacer(t, ahora) {
    const m = /\b(?:para )?(?:el )?(?:mes que viene|proximo mes|otro mes)\b/.exec(t), f = m ? null : tiempo(t, ahora), agenda = /\b(?:agend\w+|pas[aeo]\w*|pasemos|mov\w+|dej\w+|recorda\w*|posterg\w+|vemos|para)\b/.test(t), p = partes(ahora);
    const Q = quienesDe(t), otros = Q.some(k => k !== 'yo');
    if (/\byo sol[oa]\b/.test(t) || (!otros && /\b(?:(?:veo|miro|hago|resuelvo) yo|me (?:encargo|ocupo)(?: yo)?)\b/.test(t))) return { que: 'con', con: 'yo' };
    if (otros && /\b(?:suma\w*|agrega\w*|tambien|hag\w+|hac\w+|vemos|entre|vea|ve[ar]|verl[oa]|mir\w+|con|para|asigna\w*|pasa\w*|dase\w*|que lo|que la|revis\w+|encarg\w+)\b/.test(t)) return { que: 'con', con: Q.join(','), suma: /\b(?:suma\w*|agrega\w*|tambien)\b/.test(t) };
    if (/\bno\b.*\b(?:sirv\w+|interes\w+|quiero|va)\b|\bdescart\w+/.test(t)) return { que: 'no' };
    if (!agenda && /\b(?:ya|hice|hech[oa]s?|list[oa]s?|tach\w+|complet\w+|termin\w+|cumpl\w+)\b/.test(t)) return { que: 'hecho' };
    if (/\b(?:borr\w+|elimin\w+|sac[ao]\w*|quit\w+|volal[ao])\b/.test(t)) return { que: 'borrar' };
    if (m) return { que: 'dia', fecha: { a: p.m === 11 ? p.a + 1 : p.a, m: (p.m + 1) % 12, d: 1 }, hora: null };
    if (f && (f.fecha || f.hora !== null)) return { que: 'dia', fecha: f.fecha, hora: f.hora, mi: f.mi, ar: f.ar };
    if (/\b(?:ya|hice|hech[oa]s?|tach\w+|list[oa]s?)\b/.test(t)) return { que: 'hecho' };
    if (/\b(?:implement\w+|hace\w*|hagamos\w*|dale|me gusta|si)\b/.test(t)) return { que: 'si' };
    return agenda ? { que: 'dia', fecha: null, hora: null } : null;
  }
  /** Arma los cambios. cambios = [{x, que, fecha, hora, con}]. Se hace de una: todo se puede deshacer (salvo pasarlo al calendario). */
  function cambiar(cambios, datos, ahora, di, mas) {
    const ops = [], atras = [], dije = [], agenda = [], falta = [], MAX = 15; let pide = null;
    cambios.slice(0, MAX).forEach(c => {
      const x = c.x, n = nombreDe(x), sug = x.k === 'sug';
      let q = c.que; if (sug && q === 'hecho') q = 'si'; if (sug && q === 'borrar') q = 'no'; if (!sug && q === 'si') q = 'hecho'; if (!sug && q === 'no') q = 'borrar';
      if (q === 'pri') {
        ops.push('pri|' + x.id + '|' + c.p); atras.push('pri|' + x.id + '|' + (x.p || '')); dije.push(c.p ? '«' + n + '» queda con prioridad ' + c.p : '«' + n + '» queda sin prioridad');
        if (c.p === '1' && !sug && !diaDe(x) && !cambios.some(y => y.x === x && y.que === 'dia')) falta.push(x);
        return;
      }
      if (x.fijo) { dije.push('«' + n + '» lo cambiás en tu calendario'); return; }
      if (x.k === 'ag' && q === 'hecho') { agenda.push({ f: 'mover', a: [x.id, 'hecho'] }); dije.push('Taché «' + n + '»'); return; }
      if (q === 'dia') {
        const f = c.fecha || (c.hora !== null && c.hora !== undefined ? partes(ahora) : null);
        if (!f) { falta.push(x); return; }
        if (dias(f, partes(ahora)) < 0) { dije.push('Ese día ya pasó: ' + n); return; }
        if (x.k === 'ag') {                                  // si no dijiste la hora, queda la que tenía
          const v = new Date(x.ms), otra = c.hora !== null && c.hora !== undefined, ms = armar(f, otra ? c.hora : v.getHours(), otra ? c.mi || 0 : v.getMinutes(), otra && c.ar);
          if (ms <= ahora.getTime()) { dije.push('Ese horario ya pasó: ' + n); return; }
          agenda.push({ f: 'mover', a: [x.id, 'a', ms] }); dije.push('Pasé «' + n + '» para ' + diaDicho(ms, ahora) + ' a ' + horaDicha(ms)); return;
        }
        if (c.hora !== null && c.hora !== undefined && !sug) {
          if (cambios.length === 1 && !x.con && !x.sola) { pide = { que: 'libre', nota: x.id, titulo: x.t.replace(/\s*…$/, '').slice(0, 130) + (x.c ? ' · ' + x.c : ''), pri: x.p ? String(x.p) : undefined, con: '', fecha: f, hora: c.hora, mi: c.mi || 0, ar: c.ar }; return; }
          let ms = armar(f, c.hora, c.mi || 0, c.ar); if (ms <= ahora.getTime()) ms += DIA;
          agenda.push({ f: 'agendar', a: [x.t.replace(/\s*…$/, '').slice(0, 140) + (x.c ? ' · ' + x.c : ''), ms] }); ops.push('agenda|' + x.id); dije.push('Agendé «' + n + '» para ' + diaDicho(ms, ahora) + ' a ' + horaDicha(ms)); return;
        }
        ops.push('dia|' + x.id + '|' + aIso(f)); atras.push('dia|' + x.id + '|' + (x.f || '')); dije.push('Pasé «' + n + '» para ' + cuandoEs(aIso(f), ahora)); return;
      }
      if (q === 'con') {
        const no = noVa(c.con), va = asignables(c.con); if (no) dije.push(no); if (!va) return;
        const v = enLista((c.suma ? (x.con || '') + ',' : '') + va).join(','); ops.push('con|' + x.id + '|' + v); atras.push('con|' + x.id + '|' + (x.con || '')); dije.push(v ? '«' + n + '» queda ' + aCargo(v) : '«' + n + '» queda sin asignar'); return;
      }
      ops.push(q + '|' + x.id); atras.push('abrir|' + x.id);
      dije.push(q === 'si' ? 'Anoté para implementar «' + n + '»' : q === 'no' ? 'Descarté «' + n + '»' : q === 'borrar' ? 'Saqué «' + n + '»' : 'Taché «' + n + '»');
    });
    if (!ops.length && !agenda.length && falta.length) return di('¿Para qué día paso «' + nombreDe(falta[0]) + '»?', { tipo: 'cuadia', ids: falta.map(x => x.id), pregunta: '¿Para qué día?' }, { voz: '¿Para qué día te lo agendo?' });
    if (pide) return { pide };                             // la va a agendar y falta quién la hace: se pregunta
    if (!ops.length && !agenda.length) return di((dije.join('. ') || 'No encontré eso en el cuaderno') + '.', { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' });
    const conCal = agenda.length > 0, txt = dije.join('. ') + '.' + (falta.length ? ' ¿Para qué día paso «' + nombreDe(falta[0]) + '»?' : '');
    return di('Un segundo…', falta.length ? { tipo: 'cuadia', ids: falta.map(x => x.id), pregunta: '¿Para qué día?' } : { tipo: 'mas' }, { accion: ops.length ? { f: 'pendiente', a: ['CUADERNO|' + ops.join('¦')] } : agenda.pop(), ademas: agenda, listo: txt, listoVoz: falta.length ? '¿Para qué día te lo agendo?' : 'Listo.', deshacer: conCal ? null : { ops: atras }, opciones: conCal ? null : ['Deshacer'], ...mas });
  }
  function anotarEn(o, datos, di) {
    const no = noVa(o.con); o = { ...o, con: asignables(o.con) };
    const t = o.t.replace(/[|¦]/g, '/').slice(0, 480), c = o.cliente || '', cola = [...(o.p ? ['notap', o.p] : ['nota']), o.con || '', o.fecha ? aIso(o.fecha) : '', c, t].join('|');
    return di('Un segundo…', { tipo: 'mas' }, { accion: { f: 'pendiente', a: ['CUADERNO|' + cola] }, listo: 'Anotado en el cuaderno: ' + t + (c ? ' (' + limpiar(c) + ')' : '') + (o.fecha ? ', para ' + cuandoEs(aIso(o.fecha), o.ahora) : '') + '.' + (o.p ? ' Prioridad ' + o.p + '.' : '') + (o.con ? ' Queda ' + aCargo(o.con) + '.' : '') + (no ? ' ' + no + '.' : ''), listoVoz: 'Anotado.', deshacer: { nota: t }, opciones: ['Deshacer'] });
  }
  function mostrar(datos, di, l, titulo, mas) {
    l = l || abiertas(datos);
    return l.length ? di(titulo || 'En el cuaderno tenemos ' + (l.length === 1 ? 'una tarea' : l.length + ' tareas') + '. Decime, por ejemplo: la 1 ya la hice, o la 2 pasala para el lunes.', { tipo: 'mas' }, { lista: l.map(x => x.id), voz: 'Te lo dejo en pantalla.', ...mas }) : di((titulo ? titulo + ' ' : '') + 'No tengo nada anotado para vos.', { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' });
  }
  /** El cuaderno como en la pantalla: lo que falta repartir. Si nombrás a alguien, a un cliente o decís «todo», va todo. */
  function verCuaderno(datos, di, l, todo, ahora) {
    if (todo) return mostrar(datos, di, l);
    const f = porRepartir(datos, ahora), van = l.length - f.length, mas = van > 0 ? ' Hay ' + van + ' más con su día y quién las hace: decime «mostrame todo el cuaderno» si las querés ver.' : '';
    if (!f.length && van > 0) return di('No te queda nada para mirar en el cuaderno.' + mas, { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' });
    return mostrar(datos, di, f, van > 0 ? 'En el cuaderno tenés ' + (f.length === 1 ? 'una tarea' : f.length + ' tareas') + ' para mirar.' + mas : '');
  }
  function informe(datos, quien, di) {
    const i = (datos.informes || {})[quien];
    if (quien === 'diablo') return di('El Abogado del diablo no hace un informe general: te contesta cuando controla la carpeta de cada cliente. Está en la app de la PC.', { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' });
    if (!i) return di(mayus(AVATAR[quien]) + ' todavía no hizo ningún informe.', { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' });
    const l = abiertas(datos).filter(x => (x.k === 'sug' && x.de === quien) || contestaron(x).includes(quien)), t = 'Informe d' + AVATAR[quien] + ' del ' + i.cuando.slice(0, 10) + '. ' + i.resumen;
    return l.length ? mostrar(datos, di, l, t + (l.some(x => x.k === 'sug') ? ' Decime cuál implemento, cuál no te sirve y cuál vemos más adelante.' : '')) : di(t + (i.n ? ' Ya decidiste todo lo que propuso.' : ''), { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' });
  }
  const R_CUA = /\b(?:cuaderno|libreta)\b|\bque\b.*\b(?:tengo|tenes|tenemos|hay|esta)\b.*\banotad\w+|\blista de pendientes\b|\b(?:mostra\w*|lee\w*|deci\w*|ver|pasa\w*)\b.*\b(?:pendientes|anotaciones|notas)\b/;
  const R_INF = /\binforme\b.*\b(?:jefe|vigia|diablo|abogado)\b|\bque (?:dijo|dice|encontro|propuso|propone|conto|vio)\b.*\b(?:jefe|vigia|diablo|abogado)\b/, R_ATRAS = /^\s*(?:deshac\w+|no era es[oa]|me equivoque|volve(?:lo)? (?:atras|para atras))\b/;
  /** Lo que hay que ver con Claude, para pegarlo en el chat. */
  const conClaude = datos => abiertas(datos).filter(x => x.k !== 'sug' && quienes(x).includes('claude'));
  const paraClaude = l => 'Para ver con Claude:\n' + l.map((x, i) => (i + 1) + '. ' + x.t + (x.c ? ' · ' + x.c : '') + (diaDe(x) ? ' · para el ' + ddmm(diaDe(x)) : ' · sin día') + (x.p ? ' · prioridad ' + x.p : '') + ' · a cargo de ' + nombrar(x.con, true) + ' [' + x.id + ']' + (x.d && x.d !== x.t ? '\n   ' + x.d : '')).join('\n');
  /** Lo del cuaderno, sin IA. null = no habla de eso. */
  function delCuaderno(n, orig, estado, datos, ahora, di) {
    const e = estado && estado.espera, w = n.trim().split(/\s+/).length;
    if (R_ATRAS.test(n) && estado && estado.deshacer) {
      if (estado.deshacer.gasto) return di('Un segundo…', { tipo: 'mas' }, { accion: { f: 'pendiente', a: [estado.deshacer.gasto] }, listo: 'Listo, lo dejo como estaba.', deshacer: null });
      const d = estado.deshacer, x = d.nota && cuaderno(datos).slice().reverse().find(y => y.t.slice(0, 18) === d.nota.slice(0, 18)), ops = d.ops || (x ? ['borrar|' + x.id] : null);
      return ops ? di('Un segundo…', { tipo: 'mas' }, { accion: { f: 'pendiente', a: ['CUADERNO|' + ops.join('¦')] }, listo: 'Listo, lo dejo como estaba.', deshacer: null }) : null;
    }
    if (e && e.tipo === 'cuadia') {
      const q = /mes\b/.test(n) ? queHacer(n, ahora) : tiempo(n, ahora), l = e.ids.map(id => cuaderno(datos).find(x => x.id === id)).filter(Boolean);
      if (q && (q.fecha || q.hora !== null && q.hora !== undefined) && l.length) return cambiar(l.map(x => ({ x, que: 'dia', fecha: q.fecha, hora: q.hora, mi: q.mi, ar: q.ar })), datos, ahora, di);
      if (/^\s*(?:no+|nada|dejal[oa]|cancela\w*)\b/.test(n)) return di('Listo, lo dejo como estaba.', { tipo: 'mas' });
    }
    if (e && e.tipo === 'cuahoy') {
      const l = e.ids.map(id => cuaderno(datos).find(x => x.id === id)).filter(Boolean);
      if (/^\s*(?:si+|dale|claro|ya esta\w*|tod[oa]s|las hice|ya las hice|(?:si )?(?:todas|las dos))\b/.test(n) && w <= 5 && !porNumero(n).length) return cambiar(l.map(x => ({ x, que: 'hecho' })), datos, ahora, di);
      if (/^\s*(?:no+|todavia no|ningun\w*|nada)\b/.test(n) && w <= 5) return di('Dale, mañana te pregunto de nuevo.', { tipo: 'mas' }, { voz: 'Listo, lo dejo como estaba.' });
    }
    if (R_CLAUDE.test(n) && /\b(?:pasa\w*|mostra\w*|deci\w*|da(?:me|le)|copia\w*|que (?:tengo|tenemos|hay)|ver)\b.*\b(?:claude|claud|clod|cloud)\b/.test(n) && !/\d|\b(?:la|el) (?:un[oa]|dos|tres|cuatro|cinco)\b/.test(n) && !/\b(?:pasale|asigna\w*)\b/.test(n)) { const l = conClaude(datos); return l.length ? mostrar(datos, di, l, 'Para ver con Claude tenés ' + (l.length === 1 ? 'una tarea' : l.length + ' tareas') + '. Copialas con el botón y pegalas en el chat.', { claude: 1 }) : di('No tenés nada anotado para ver con Claude.', { tipo: 'mas' }); }
    { const c = preguntaContador(n, datos, ahora, di); if (c) return c; }
    if (R_INF.test(n)) return informe(datos, avatarDe(n), di);
    if (/\bcuando\b.*\b(?:hice|hicimos|termine|tache|pague|emiti|cargue|mande)\b/.test(n)) {
      const l = buscar(n.replace(/.*\b(?:hice|hicimos|termine|tache|pague|emiti|cargue|mande)\b/, ''), { agenda: cuaderno(datos).filter(x => x.h).map(paraBuscar) }).map(a => a.x).slice(0, 3);
      return l.length ? di(l.map(x => nombreDe(x) + ': el ' + x.h.slice(0, 10)).join('. ') + '.', { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' }) : null;
    }
    // «¿qué tengo con prioridad 1?», «¿qué hay sin agendar?»
    if (/\b(?:que|cual\w*|mostra\w*|lista|ver|decime)\b/.test(n) && !R.anotar.test(n) && !R.agendar.test(n) && !/\b(?:que|se) (?:sea|quede|pase|tenga)\b/.test(n)) {
      const p = priDe(n), sin = /\bsin (?:agendar|fecha|dia)\b/.test(n);
      if (sin || p) return mostrar(datos, di, abiertas(datos).filter(x => (!sin || (!diaDe(x) && x.k !== 'sug')) && (!p || x.p === +p)));
    }
    const v = R.anotar.test(n) ? [] : porNumero(n), hayLista = !!(estado && estado.lista) || (e && e.tipo === 'cuahoy');
    if (v.length && (hayLista || /^\s*(?:la|el|las|los|y|dale|bueno|tacha\w*|borra\w*|\s)*\s*(?:la|el|las|los) (?:\d|un[ao]\b|primer|segund|tercer)/.test(n))) {
      const s = [].concat(...v.map(p => { const l = pedidos(p.t, ahora); return (l.length ? l : [e && e.tipo === 'cuahoy' && (/\bsi\b/.test(p.t) ? { que: 'hecho' } : /\bno\b/.test(p.t) ? { que: 'nada' } : null)]).map(q => ({ ...p, q })); })).filter(p => p.q);
      if (s.length && !hayLista) return mostrar(datos, di, null, 'Primero te muestro los números, así no me equivoco. Decímelo de nuevo.');
      const nums = numeradas(datos, estado), c = s.filter(p => p.q.que !== 'nada').map(p => ({ x: nums[p.ns[0] - 1], ...p.q })).filter(p => p.x);
      if (c.length) return cambiar(c, datos, ahora, di);
      if (s.length) return s.every(p => p.q.que === 'nada') ? di('Dale, mañana te pregunto de nuevo.', { tipo: 'mas' }, { voz: 'Listo, lo dejo como estaba.' }) : mostrar(datos, di, null, 'No tengo ese número. Mirá la lista.');
    }
    if (R_CUA.test(n) && !R.anotar.test(n) && !R.agendar.test(n)) { const c = clienteDicho(n, datos), a = quienesDe(n).filter(k => k !== 'yo' && k !== 'daniela')[0], l = abiertas(datos).filter(x => (!c || norm(x.c || '') === norm(c)) && (!a || quienes(x).includes(a) || x.de === a)); return verCuaderno(datos, di, l, c || a || /\b(?:tod[oa]s?|complet[oa]|repartid[oa]s?)\b/.test(n), ahora); }
    // «ya cargué el valor fijo de la ART»: si está en el cuaderno y no en la agenda, se tacha
    if (/^\s*ya\s+\S/.test(n)) { const f = yaElArchivo(n.replace(/^\s*ya\s+/, ''), datos, ahora, di); if (f) return f; }
    if (/^\s*ya\s+(?:(?:lo|la|los|las|me|le)\s+)?(?!hacé|emití)(?:\p{L}+[éí]|hice|puse|traje|está[n]?)(?!\p{L})/iu.test(orig) && !buscar(n.replace(/^\s*ya\s+\S+/, ''), datos).length) {
      const l = buscar(n.replace(/^\s*ya\s+/, ''), { agenda: abiertas(datos).concat(delContador(datos)).filter(x => x.k !== 'sug').map(paraBuscar) }).map(a => a.x);
      if (l.length === 1) return cambiar([{ x: l[0], que: 'hecho' }], datos, ahora, di);
      if (l.length > 1 && l.length < 6) return mostrar(datos, di, l, '¿Cuál de estas? Decime el número.');
    }
    // «lo de la ART es prioridad 1», «ponele prioridad 2 a lo del 394»
    const pri = priDe(n);
    if (pri !== null && !R.anotar.test(n) && (!R.agendar.test(n) || /\bpone(?:me)? (?:la )?prioridad/.test(n))) {
      const l = buscar(n.replace(pri ? R_PRI : R_SINPRI, ' ').replace(/\b(?:pone\w*|dale|marca\w*|deja\w*|que|sea|tenga|es|tiene|cuaderno)\b/g, ' '), { agenda: abiertas(datos).map(paraBuscar) }).map(a => a.x);
      if (l.length === 1) return cambiar(pedidos(n, ahora).map(q => ({ x: l[0], ...q })), datos, ahora, di);
      return mostrar(datos, di, l.length > 1 && l.length < 6 ? l : null, '¿A cuál le cambio la prioridad? Decime, por ejemplo: la 2, prioridad 1.');
    }
    // sin número: «lo del 394 que lo vea el Vigía», «borrá lo de Toggl»
    const q = /\b(?:vigia|jefe|diablo|abogado|contador\w* (?:de |del )(?:los )?(?:sueldos?|impuestos?|tiempo)|claude|claud|clod|cloud)\b|\b(?:veo|miro) yo\b|\byo sol[oa]\b/.test(n) || /^\s*(?:borra|saca|elimina|tacha|quita)/.test(n) ? queHacer(n, ahora) : null;
    if (q && /^(?:con|borrar|hecho)$/.test(q.que) && !R.agendar.test(n)) {
      const dicho = n.replace(/\b(?:que|vea|vean|mire|revise|vigia|jefe|procesos?|abogado|diablo|contador\w* (?:de |del )?(?:sueldos?|impuestos?|tiempo)|claude|claud|clod|cloud|haga\w*|hacemos|suma\w*|agrega\w*|tambien|borra\w*|saca\w*|elimina\w*|tacha\w*|quita\w*|cuaderno|anota\w*|decile|pasale|con|para|veo|miro|yo|sol[oa])\b/g, ' '), l = buscar(dicho, { agenda: abiertas(datos).map(paraBuscar) }).map(a => a.x);
      if (l.length === 1 && !R.anotar.test(n)) return cambiar([{ x: l[0], ...q }], datos, ahora, di);
      if (l.length > 1 && l.length < 6 && !R.anotar.test(n)) return mostrar(datos, di, l, '¿Cuál de estas? Decime el número.');
      if (q.que === 'con' && q.con !== 'yo' && raices(dicho).length && (R.anotar.test(n) || /\bque (?:lo|la|los) (?:vea|mire|revise)\b|\bque el (?:vigia|jefe|abogado)\b.*\b(?:vea|mire|revise)\b|\b(?:decile|pasale)\b/.test(n))) return anotarEn({ ...limpiaNota(orig, n), con: q.con, ahora, cliente: clienteDicho(n, datos) && (datos.nombres || []).find(y => y === clienteDicho(n, datos)) }, datos, di);
    }
    return null;
  }
  /** El texto de la nota, sin el «anotá que» ni el «que lo vea el Vigía». */
  function limpiaNota(orig, n) {
    const m = R.anotar.exec(n); let t = m ? orig.slice(m[0].length) : orig;
    t = t.replace(/^[\s,:]*(?:(?:que|en pendientes?|en los pendientes|en el cuaderno|esto|tengo que|hay que)[\s,:]+)*/i, '').replace(/^(?:(?:que\s+)?el\s+(?:vig[ií]a|jefe(?: de procesos?)?|abogado(?: del diablo)?|diablo|contador(?: del? (?:sueldos|impuestos|tiempo))?)\s+(?:vea|mire|revise)\s+)/i, '').replace(/^(?:para|a|que)\s+el\s+(?:vig[ií]a|jefe(?: de procesos?)?|abogado(?: del diablo)?|diablo|contador(?: del? (?:sueldos|impuestos|tiempo))?)\s*(?:que\s+)?[:,]?\s*/i, '')
      .replace(/^(?:decile|pasale)\s+al\s+(?:vig[ií]a|jefe(?: de procesos?)?|abogado(?: del diablo)?|diablo|contador(?: del? (?:sueldos|impuestos|tiempo))?)\s*(?:que\s+)?[:,]?\s*/i, '')
      .replace(/[\s,.]*(?:(?:y\s+)?(?:que\s+(?:lo|la|los|las)\s+(?:vea|mire|revise|vean)|para(?: que lo vea)?|para verlo con)\s+(?:con\s+)?(?:(?:yo|vos)\s+y\s+)?el\s+(?:vig[ií]a|jefe(?: de procesos?)?|abogado(?: del diablo)?|diablo|contador(?: del? (?:sueldos|impuestos|tiempo))?))[\s.]*$/i, '').replace(/[\s.]+$/, '');
    const p = priDe(norm(t)); if (p) t = t.replace(/[\s,]*(?:(?:con|es|de|en|y)\s+)*(?:prioridad\s+(?:n[uú]mero\s+|de\s+)?(?:[123]|un[oa]|dos|tres|alta|m[aá]xima|media|baja|m[ií]nima|roja|amarilla|verde)|(?:alta|m[aá]xima|media|baja|m[ií]nima)\s+prioridad)[\s,:]*/i, ' ').replace(/^\s*(?:que|para)\s+/i, '');
    return { t: mayus(t.trim()), p: p || '' };
  }

  // ---------------------------------------------------------------- 💰 el presupuesto de IA (Pablo, 25/12/2026: «que lo revise y me diga»)
  // Las cuentas y el freno son de la PC (transformaciones/presupuesto.py). Acá se cuenta cómo va y viaja lo que decidís: PRESUPUESTO|…
  const NUMS = { ...CUANTOS, medio: 0.5 }, NUMS_ = Object.keys(NUMS).join('|');
  const usd = x => { const c = Math.round(x * 100); return x < 0.005 ? 'menos de un centavo' : c < 100 ? c + (c === 1 ? ' centavo' : ' centavos') : c === 100 ? '1 dólar' : Math.floor(c / 100) + (c % 100 ? ',' + String(c % 100).padStart(2, '0') : '') + ' dólares'; };
  const alQue = q => 'al ' + AVATAR[q].slice(3);
  function montoDicho(n) {
    const m = new RegExp('(?:\\b(\\d+)(?:[ .](\\d{1,2}))?|\\b(' + NUMS_ + '))\\s*(dolar(?:es)?|centavos?|ctvs?|usd|verdes)\\b( y medio)?').exec(n); if (!m) return 0;
    return ((m[1] ? +(m[1] + '.' + (m[2] || 0)) : NUMS[m[3]]) + (m[5] ? 0.5 : 0)) / (/^c/.test(m[4]) ? 100 : 1);
  }
  /** Si habla del gasto de IA: {que: mes | tope | sintope | permiso | ver, con, monto}. null = habla de otra cosa. */
  function pideGasto(n) {
    if (R.anotar.test(n) || (R.agendar.test(n) && !/^\s*pone\w*\s+(?:el |un )?(?:presupuesto|tope|limite)\b/.test(n))) return null;
    const con = avatarDe(n), monto = montoDicho(n), ia = /\b(?:ia|inteligencia artificial)\b/.test(n), tema = ia || con || /\bpresupuesto\b/.test(n), limite = /\b(?:tope|limite|maximo|presupuesto)\b/.test(n), pregunta = /\b(?:cuant\w+|como)\b/.test(n);
    const todos = /\b(?:equipo|avatares|todos)\b/.test(n), sube = /\b(?:sub[ie]\w*|aument\w+|agreg\w+|sum[ae]\w*)\b/.test(n), baja = /\b(?:baj\w+|reduc\w+|recort\w+)\b/.test(n);
    if (/\bextra\b/.test(n) && !pregunta && (con || ia || limite || todos)) return { que: /\b(?:sac\w+|quit\w+|anul\w+|cancel\w+)\b/.test(n) ? 'quitar' : 'permiso', con };
    if ((sube || baja) && !pregunta && (con || ia || limite || todos)) {      // «subile 50 centavos» suma; «subilo a 50 centavos» lo deja en eso
      if (monto && !new RegExp('\\b(?:a|en|hasta)\\s+(?:\\d|(?:' + NUMS_ + ')\\b)').test(n)) return { que: 'suma', con, monto: sube ? monto : -monto };
      if (!monto && limite) return { que: 'cuanto', con };
    }
    if (/\brend\w+\b.*\bcuentas?\b/.test(n) || (pregunta && /\bgast\w+/.test(n) && (todos || /\bcada (?:uno|avatar)\b/.test(n))) || (con && /\bcuant\w+\b.*\bqued\w+/.test(n))) return { que: 'ver', con };
    if (monto && !pregunta && (con || ia || limite || /\b(?:equipo|avatares|todos)\b/.test(n)) && (limite || /\b(?:gast\w+|pas\w+|des|dale|dejal\w+|hasta|mas de)\b/.test(n))) return { que: con ? 'tope' : 'mes', con, monto };
    if (con && limite && /\b(?:sac\w+|quit\w+|sin|borr\w+)\b/.test(n)) return { que: 'sintope', con };
    if (/\bautori[zc]\w+/.test(n) || (con && /\b(?:dale|darle|le doy|tiene) (?:el )?permiso\b|\bdejal\w* gastar\b|\bque gaste\b/.test(n))) return con || /^\s*(?:si |dale |bueno )*autori[zc]\w+\s*$/.test(n) || ia ? { que: 'permiso', con } : null;
    if (con && /\bcuant\w+\b.*\b(?:gast\w+|cuesta|sale|cobr\w+|costo|llev\w+)\b/.test(n) || (ia || /\bpresupuesto\b.*\b(?:equipo|avatares|mes)\b|\b(?:como|cuanto)\b.*\bpresupuesto$/.test(n.trim())) && /\b(?:cuant\w+|como (?:ven\w+|va\w*|est\w+|anda\w*)|gast\w+|qued\w+|saldo)\b/.test(n) && tema) return { que: 'ver', con };
    return null;
  }
  /** Lo que mandó la PC, con lo que pediste y todavía no tomó. */
  function gasto(datos, ahora) {
    if (!datos.gasto) return null;
    const g = { ...datos.gasto, quien: datos.gasto.quien.map(x => ({ ...x })) }, a = new Date(ahora.getTime() - 3 * 36e5).toISOString().slice(0, 7), de = q => g.quien.find(x => x.q === q) || {};
    if (g.mes !== a) { g.mes = a; g.van = 0; g.quien.forEach(x => { x.usd = 0; }); }      // cambió el mes y la PC duerme
    (datos.cola || []).filter(c => /^PRESUPUESTO\|/.test(c.t)).forEach(c => { const [, op, x, y] = c.t.split('|'); if (op === 'mes') g.tope = +x; else if (op === 'tope') de(x).tope = +y || 0; else if (op === 'permiso') { de(x).si = 1; de(x).pide = 0; } else if (op === 'quitar') de(x).si = 0; else if (op === 'fijo') g.fijo = +x; });
    return g;
  }
  const vaElMes = g => g.tope ? (g.van < 0.005 ? 'Este mes todavía no gastamos nada de los ' : 'Este mes van ' + (g.van >= 1.005 && g.tope >= 1.005 ? usd(g.van).replace(' dólares', '') : usd(g.van)) + ' de ') + usd(g.tope) : 'Este mes van ' + usd(g.van) + ', sin límite puesto';
  /** Antes de abrir un avatar que cobra: lo que costó la última vez, cómo va el mes y si se pasa. */
  function precioDe(q, datos, ahora) {
    const g = gasto(datos, ahora); if (!g) return null;
    const x = g.quien.find(y => y.q === q) || {}, u = x.ult || 0, pasa = !!((g.tope && g.van + u > g.tope) || (x.tope && (x.usd || 0) + u > x.tope));
    return { pasa: pasa && !x.si, decir: (x.ult ? 'Para ' + AVATAR[q] + ' necesito unos ' + usd(u) + ', lo que costó la última vez. ' : mayus(AVATAR[q]) + ' nunca corrió, así que no sé cuánto sale. ') + vaElMes(g) + '.' + (x.tope ? ' Su límite es de ' + usd(x.tope) + ' y lleva ' + usd(x.usd || 0) + '.' : '') };
  }
  function delGasto(p, datos, ahora, di) {
    const g = gasto(datos, ahora), mas = { tipo: 'mas' };
    if (!g) return di('Todavía no tengo los números de la IA. Me los pasa la PC cuando la prendés.', mas, { voz: 'Te lo dejo en pantalla.' });
    const x = g.quien.find(y => y.q === p.con) || {}, manda = (o, listo, atras) => di('Un segundo…', mas, { accion: { f: 'pendiente', a: ['PRESUPUESTO|' + o] }, listo, listoVoz: 'Listo.', deshacer: atras ? { gasto: 'PRESUPUESTO|' + atras } : null, opciones: atras ? ['Deshacer'] : null });
    if (p.que === 'cuanto') return di('¿Cuánto le pongo? Decime, por ejemplo: ' + (p.con ? alQue(p.con) + ' no más de 50 centavos' : 'el equipo puede gastar 3 dólares') + '. O subile un poco: ' + (p.con ? 'subile 20 centavos ' + alQue(p.con) : 'subí un dólar el presupuesto del equipo') + '.', mas, { voz: 'Te lo dejo en pantalla.' });
    if (p.que === 'suma') {
      const antes = p.con ? x.tope || 0 : g.tope || 0, queda = Math.round((antes + p.monto) * 100) / 100, de = p.con ? mayus(AVATAR[p.con]) : 'El equipo';
      if (!antes) return di(de + ' no tiene un límite puesto. ¿Cuál le pongo? Decime, por ejemplo: ' + (p.con ? alQue(p.con) + ' no más de 50 centavos' : 'el equipo puede gastar 3 dólares') + '.', mas, { voz: 'Te lo dejo en pantalla.' });
      if (queda <= 0) return di(de + ' tiene ' + usd(antes) + ' de límite: si le saco eso se queda sin nada. ¿Cuánto le dejo?', mas, { voz: 'Te lo dejo en pantalla.' });
      return delGasto({ que: p.con ? 'tope' : 'mes', con: p.con, monto: queda }, datos, ahora, di);
    }
    if (p.que === 'quitar') {
      const l = g.quien.filter(y => y.si && AVATAR[y.q]), q = p.con || (l.length === 1 ? l[0].q : '');
      return q && l.some(y => y.q === q) ? manda('quitar|' + q, 'Listo, ' + AVATAR[q] + ' se queda sin el extra.', 'permiso|' + q) : di((q ? mayus(AVATAR[q]) + ' no tiene' : 'Nadie tiene') + ' un extra habilitado.', mas, { voz: 'Te lo dejo en pantalla.' });
    }
    if (p.monto > 50) return di('El máximo que acepto es de 50 dólares por mes. ¿Cuánto le pongo?', mas, { voz: 'Te lo dejo en pantalla.' });
    if (p.que === 'mes') return manda('mes|' + p.monto.toFixed(2), 'Desde ahora el equipo puede gastar hasta ' + usd(p.monto) + ' por mes. ' + vaElMes({ ...g, tope: p.monto }) + '. Si algo se pasa, te pregunto antes.', g.tope ? 'mes|' + g.tope : '');
    if (p.que === 'tope') return manda('tope|' + p.con + '|' + p.monto.toFixed(2), 'Hecho: ' + AVATAR[p.con] + ' no gasta más de ' + usd(p.monto) + ' por mes sin preguntarte.', 'tope|' + p.con + '|' + (x.tope || ''));
    if (p.que === 'sintope') return manda('tope|' + p.con + '|', mayus(AVATAR[p.con]) + ' queda sin límite propio. Sigue el del equipo.', x.tope ? 'tope|' + p.con + '|' + x.tope : '');
    if (p.que === 'permiso') {
      const l = g.quien.filter(y => y.pide && AVATAR[y.q]), q = p.con || (l.length === 1 ? l[0].q : '');
      if (!q) return l.length ? di('¿A quién autorizo?', mas, { opciones: l.map(y => 'Autorizá ' + alQue(y.q)), voz: 'Te lo dejo en pantalla.' }) : di('Ahora nadie me está pidiendo permiso para gastar.', mas, { voz: 'Te lo dejo en pantalla.' });
      const y = g.quien.find(z => z.q === q) || {};
      return manda('permiso|' + q, 'Autorizado: ' + AVATAR[q] + ' puede gastar una vez' + (y.ult ? ', unos ' + usd(y.ult) : '') + ', aunque se pase. Vale por 24 horas. En un minuto ya lo podés correr.', 'quitar|' + q);
    }
    if (p.con) return di(mayus(AVATAR[p.con]) + ' lleva ' + (x.usd ? usd(x.usd) : 'cero') + ' este mes' + (x.tope ? ', de ' + usd(x.tope) + ' que tiene de límite' + (x.tope > (x.usd || 0) ? ': le quedan ' + usd(x.tope - (x.usd || 0)) : ', así que no le queda nada') : '') + '. ' + (x.si ? 'Tiene un extra habilitado. ' : '') + (x.ult ? 'La última vez costó ' + usd(x.ult) + '.' : 'Todavía no corrió nunca, o no sé cuánto cuesta.'), mas, { voz: 'Te lo dejo en pantalla.' });
    const l = g.quien.filter(y => y.usd).sort((a, b) => b.usd - a.usd).map(y => y.n + ', ' + usd(y.usd) + (y.tope ? ' de ' + usd(y.tope) : '')), queda = g.tope - g.van;
    return di(vaElMes(g) + (g.tope ? queda > 0 ? ': quedan ' + usd(queda) + '. ' : ': ya nos pasamos, así que hasta el 1° no corre nada sin tu permiso. ' : '. ') + (l.length ? 'En qué se fue: ' + l.join('; ') + '. ' : '') + (g.saldo !== null && g.saldo !== undefined ? 'De lo que cargaste en la cuenta quedan ' + usd(g.saldo) + '. ' : '') + (g.fijo ? 'Aparte va tu suscripción de Claude: ' + usd(g.fijo) + ' por mes.' : ''), mas, { voz: 'Te lo dejo en pantalla.' });
  }

  const OTRAS = 'Decímelo con otras palabras, o escribímelo abajo.';
  const MAS = ['¿Algo más?', '¿Qué más?', '¿Necesitás algo más?'];
  const CHAU = ['Dale Pablo, cualquier cosa me llamás.', 'Listo, acá estoy cuando me necesites.', 'Dale, hablamos después.'];

  /** Cómo arranca la charla. La primera de la mañana pregunta cómo amaneciste. */
  /** contadas = ids de las novedades que ya te contó en este dispositivo. */
  function empezar(ahora, primera, datos, contadas) {
    const h = ahora.getHours(), hoy = String(ahora.getDate()).padStart(2, '0') + '/' + String(ahora.getMonth() + 1).padStart(2, '0');
    if (primera && datos && datos.cumple === hoy) return { decir: '¡Feliz cumpleaños, Pablo! Que tengas un día hermoso. ¿Te cuento lo que tenemos para hoy?', estado: { espera: { tipo: 'resumen' } } };
    const todas = ((datos && datos.novedades) || []).filter(x => !(contadas || []).includes(x.id)), rato = todas.find(x => /^tiempo-/.test(x.id)), nuevas = todas.filter(x => x !== rato);
    const hecho = nuevas.some(x => /^(?:ok|vep|solo)-/.test(x.id)), sig = hecho && datos.app ? datos.agenda.filter(a => a.id && !a.atrasado && esSolo(a.titulo) && a.ms > ahora.getTime() + 12 * 36e5 && a.ms < ahora.getTime() + 7 * 864e5).sort((a, b) => a.ms - b.ms)[0] : null;
    if (sig) {
      const q = 'Ya que la PC está prendida, ¿adelanto ' + EL[base(sig.titulo)] + deQuien(datos, base(sig.titulo)) + ', que estaba para ' + diaDicho(sig.ms, ahora).replace(/^(?=lunes|martes|miercoles|jueves|viernes|sabado|domingo)/, 'el ') + '?', todo = contarNovedades(nuevas).replace('¿Necesitás algo más?', q);
      return { decir: sinM(todo), voz: todo, cuenta: nuevas.map(x => x.id), estado: { espera: { tipo: 'confirmar', pregunta: q, accion: { f: 'mover', a: [sig.id, 'a', ahora.getTime() + 60000] }, listo: 'Listo. La hago en unos minutos y te cuento cómo salió.' } } };
    }
    if (rato) {      // ⏱️ una pregunta de sí o no: «no» descarta todo (Pablo, 31/12/2026)
      const q = rato.texto, todo = nuevas.length ? contarNovedades(nuevas).replace('¿Necesitás algo más?', q) : 'Hola Pablo. ' + q;
      return { decir: sinM(todo), voz: todo, cuenta: todas.map(x => x.id), estado: { espera: { tipo: 'confirmar', pregunta: q, ratos: rato.dia } } };
    }
    if (nuevas.length) return { decir: sinM(contarNovedades(nuevas)), voz: contarNovedades(nuevas), cuenta: nuevas.map(x => x.id), estado: { espera: { tipo: 'mas' } } };
    if (primera && h >= 5 && h < 13) return { decir: elegir(['Buen día, Pablo. ¿Cómo amaneciste?', 'Buen día, Pablo. ¿Dormiste bien?', '¡Buenos días! ¿Cómo arrancamos hoy?', 'Hola Pablo, buen día. ¿Cómo te levantaste?', 'Buen día, Pablo. ¿Descansaste?'], ahora), estado: { espera: { tipo: 'animo' } } };
    const sd = primera && datos ? sinDia(datos, ahora) : [];      // una vez por día
    if (sd.length) return { decir: preguntaDia(sd, ahora), voz: '¿Para qué día te lo agendo?', estado: { espera: { tipo: 'cuadia', ids: [sd[0].id], pregunta: '¿Para qué día?' } } };
    return { decir: elegir(['Hola Pablo, te escucho.', 'Acá estoy, Pablo. Decime.', 'Hola Pablo, ¿en qué te ayudo?', 'Decime, Pablo, ¿qué necesitás?'], ahora), estado: { espera: null } };
  }

  const contarNovedades = l => 'Hola Pablo, te cuento. ' + l.map(x => M(x.texto.replace(/\.$/, '')) + '.').join(' ') + ' ¿Necesitás algo más?';
  const R_NOMBRE = /^\s*(?:(?:hola|buen dia|buenos dias|buenas|hey|che|ey|gracias|bueno|dale|escuchame|por favor|no|si)\s+)*(?:daniell?a|daniel|dani)\b/;
  const R_NOMBRE_FIN = /(?<!\b(?:a|con|de|para|y|por))\s+(?:daniell?a|daniel|dani)\s*$/;
  const nombrada = x => { const n = norm(x); return R_NOMBRE.test(n) || R_NOMBRE_FIN.test(n); };
  /** El iPhone no conoce la palabra «VEP»: escribe VIP, vet, bip… (Pablo, 25/12/2026). */
  const VEP_OIDO = (t, oido) => t.replace(oido ? /(?<!\p{L})(?:v\.?i\.?p\.?|[bv]ips?|[bv]e[pbt]s?|vp|v\.p\.|[bv]e pe|ve ?pes?)(?!\p{L})/giu : /(?<!\p{L})vip(?!\p{L})/giu, 'VEP');
  /** La última lista numerada y lo último que se puede deshacer siguen valiendo mientras charlan. */
  const memoria = (r, e) => ({ lista: r.lista || (e && e.lista) || null, deshacer: r.deshacer !== undefined ? r.deshacer : (e && e.deshacer) || null });
  /** Al terminar de agendar, en pantalla queda para cuándo es (Pablo, 29/12/2026). La voz sigue con lo que tiene grabado. */
  const conCuando = (t, acc, ahora) => { const ms = acc && acc.a[acc.a.length - 1]; return typeof ms === 'number' ? t.replace(/ya (est[áa]n?) en tu calendario/, (x, y) => 'ya ' + y + ' en tu calendario para ' + diaDicho(ms, ahora) + ' a ' + horaDicha(ms)) : t; };
  /** Todo lo que se dice pasa por acá. «oido» = vino del micrófono: si no la nombró, puede estar hablando con otra persona. */
  function entender(texto, estado, datos, ahora, oido) {
    const l = [].concat(texto).map(x => VEP_OIDO(String(x || '').trim(), oido)).filter(Boolean), con = l.some(nombrada), antes = !!(estado && estado.nombrada);
    const r = oido ? conNombre(l, estado, datos, ahora, con, antes) : interpretar(l, estado, datos, ahora);
    const sale = { ...r, decir: sinM(r.decir), voz: r.voz || r.decir, estado: { ...r.estado, nombrada: antes || con || !!r.nombrada, ...memoria(r, estado) } };
    if (r.listo) { sale.listo = conCuando(sinM(r.listo), r.accion, ahora); sale.listoVoz = r.listo; }
    return sale;
  }
  /** ¿Está repitiendo lo mismo? Entonces me habla a mí. */
  const repite = (a, b) => { const x = raices(a), y = raices(b); return x.length > 0 && x.filter(k => y.includes(k)).length * 2 >= Math.max(x.length, y.length); };
  /** Si no me nombró pero el pedido es claro, lo hago (Pablo, 24/12/2026). Pregunto si habla con otro solo cuando no lo entiendo. */
  function conNombre(l, estado, datos, ahora, con, antes) {
    const e = (estado && estado.espera) || null, n = norm(l[0] || ''), otro = { decir: '¿Estás hablando con alguien más?', estado: { espera: { tipo: 'otro', texto: l, previa: e } } };
    const perdon = { decir: 'Ah, perdón. Cuando me necesites, llamame.', estado: { espera: null }, fin: true };
    if (e && e.tipo === 'otro') {
      const sigo = () => ({ ...interpretar(e.texto, { ...estado, espera: e.previa }, datos, ahora), nombrada: true });
      const resto = n.replace(R_NOMBRE, ' ').replace(R_NOMBRE_FIN, ' ').replace(/^\s*(?:(?:no+|con vos|a vos|te hablo a vos|para vos|vos|es para vos|si)\b\s*)+/, '').trim();
      if (resto.split(/\s+/).length > 1) { const r = interpretar(l, { ...estado, espera: null }, datos, ahora); if (!r.nada && (con || /^\s*no\b/.test(n))) return { ...r, nombrada: true }; }
      const otra = /^\s*si\b/.test(n) ? null : interpretar(l, { ...estado, espera: e.previa }, datos, ahora);
      if (otra && !con && !/^\s*(?:no|con vos|a vos|vos|para vos|te hablo a vos|es para vos)\b/.test(n) && ((!otra.nada && !otra.duda && !otra.fin) || otra.abrir || repite(l[0], e.texto[0]))) return { ...otra, nombrada: true };
      if (con || /^\s*(?:no|con vos|a vos|vos|para vos|te hablo a vos|es para vos)\b/.test(n)) return sigo();
      return perdon;
    }
    if (con || !l.length) return interpretar(l, estado, datos, ahora);
    const r = interpretar(l, estado, datos, ahora);
    if (!e && !antes && !R.fin.test(n) && !/^\s*no+\s*$/.test(n)) return r.nada || r.duda ? otro : { ...r, nombrada: true };
    return r.nada && !(e && /^(?:confirmar|dia|cual|item|animo)$/.test(e.tipo)) ? otro : r;
  }

  /** Entiende un pedido. «texto» puede ser una lista: todo lo que el micrófono creyó oír, de más a menos probable.
   *  Primero lo toma tal cual; si no lo entiende prueba lo demás, después corrige cómo suena, y al final pregunta qué quisiste decir. */
  function interpretar(texto, estado, datos, ahora) {
    const l = [...new Set([].concat(texto).map(x => conDias(String(x || '').normalize('NFC').trim())).filter(Boolean))], e = (estado && estado.espera) || null;
    const uno = x => leer(x, estado, datos, ahora), r = uno(l[0] || '');
    if (!r.nada) return r;
    const otros = l.slice(1).concat(l.map(corregir).filter(Boolean)).map(uno).filter(x => !x.nada);
    if (e && e.tipo === 'confirmar' && otros.some(x => x.accion) && otros.some(x => !x.accion)) return r;      // oyó un sí y un no: que lo repita
    if (otros.length) return otros[0];
    if (e && /^(?:confirmar|dia|cual|item)$/.test(e.tipo)) return r;
    const i = intuir(l[0], datos, ahora);
    if (i) return { ...i, duda: true };
    return (r.nada === 'animo' ? r : { ...r, decir: 'Escuché «' + l[0].slice(0, 80) + '» y no lo entendí. ' + (estado && estado.fallo ? OTRAS : EJEMPLOS), voz: 'No te entendí. ' + (estado && estado.fallo ? OTRAS : EJEMPLOS), estado: { espera: null, fallo: true } });
  }
  /** No entendió el verbo, pero sí de qué hablás: pregunta. */
  function intuir(orig, datos, ahora) {
    const n = norm(orig), t = tiempo(n, ahora), nueva = x => leer(x, null, datos, ahora), duda = r => r.nada ? null : { ...r, decir: 'No te escuché bien. ' + r.decir, voz: 'No te escuché bien. ' + (r.voz || r.decir) };
    const conDia = t.fecha || t.hora !== null, hoy = t.fecha && t.hora === null && dias(t.fecha, partes(ahora)) === 0;
    if (/\bhora\b/.test(n)) return nueva('qué hora es en Argentina');
    if (/\bfactur/.test(n)) {
      if (conDia && !hoy) return duda(nueva('agendá las facturas ' + orig));
      return { decir: 'No te escuché bien. ¿Querés hacer las facturas ahora?', estado: { espera: { tipo: 'quiso', texto: 'hacé las facturas ahora' } } };
    }
    const item = buscar(t.resto, datos);
    if (item.length === 1 && item[0].id) {
      return conDia ? duda(nueva('pasá ' + limpiar(item[0].titulo) + ' ' + orig)) : { decir: 'No te escuché bien. ¿Qué hago con «' + limpio(item[0].titulo) + '»? Decime si ya está hecho, o para qué día lo paso.', estado: { espera: { tipo: 'item', item: item[0] } } };
    }
    const resto = raices(t.resto).filter(x => !/^(?:te[nm]\w*|hay|toca|dia|semana|agenda|cual|cosa|favor|daniela|dani)$/.test(x));
    if (!resto.length && (t.fecha || /\b(?:semana|agenda|dia)\b/.test(n))) { const x = nueva('qué tengo ' + orig.split(/\s+/).filter(y => !/^(?:que|te[nm]\w*|hay|toca)$/.test(norm(y).trim())).join(' ')); return x.nada ? null : x; }
    if (conDia && resto.length) return duda(nueva('agendame ' + orig));
    return null;
  }

  // ---------------------------------------------------------------- con IA (ia.js): ella dice QUÉ pediste; la pregunta de sí o no se arma acá, con tus datos
  /** ¿Alcanza con las reglas? Un sí, un no, una despedida o un botón. Lo que habla de claves nunca se manda a la IA. */
  function directo(texto, estado) {
    const n = norm([].concat(texto)[0] || '').replace(R_NOMBRE, ' ').trim(), e = (estado && estado.espera) || null, w = n.split(/\s+/).filter(Boolean).length;
    if (!w || R.clave.test(n) || R.llave.test(n) || (w <= 8 && R.prender.test(n))) return true;
    if (R.agendar.test(n) && cadaCuanto(n)) return true;      // 🔁 cada cuánto se repite lo entienden mejor las reglas, y es gratis
    if (e && e.tipo === 'confirmar' && e.pedido && e.pedido.que === 'libre' && w <= 9 && (cadaCuanto(n) || (e.pedido.rep && R_UNA.test(n)))) return true;
    if (e && e.tipo === 'completar') return true;
    if (R.agendar.test(n) && dijoReparto(n)) return true;
    if (e && e.tipo === 'confirmar' && e.pedido && e.pedido.que === 'libre' && w <= 9 && (dijoReparto(n) || (w < 7 && gente(n)))) return true;
    if (R_CONTA.test(n)) return true;                      // 🧮 lo sabe la PC, no hace falta la IA
    if (pideGasto(n)) return true;                         // hablar de plata no gasta plata
    if (e && e.tipo === 'vep' && w <= 3 && cualVep(n)) return true;
    if (e && /^(?:confirmar|resumen|mas|quiso)$/.test(e.tipo) && w <= 3 && (/^(?:si+|dale|ok|okey|claro|obvio|listo|perfecto|bueno|joya|confirmo|de una|correcto|exacto|hacelo|agendalo|por supuesto)(?: (?:si|dale|por favor|gracias|daniela|agendalo|hacelo))?$/.test(n) || /^(?:no+|nop|cancelalo|cancela|dejalo|mejor no|no gracias|nada|nada mas)$/.test(n))) return true;
    return w <= 4 && /^(?:chau|(?:muchas |mil )?gracias|eso es todo|terminamos|adios|hasta luego|nos vemos)\b/.test(n) && !/\bpero\b/.test(n);
  }
  const DE_IA = { vep_autonomos: VEP, vep_iva: 'VEP de IVA', vep_iibb: 'VEP de Ingresos Brutos', vep_cargas_sociales: 'VEP de cargas sociales', planilla_horaria: 'Planilla horaria', control_carpeta_iibb: 'Control de carpeta de IIBB', control_carpeta_sueldos: 'Control de carpeta de sueldos', relacion_ingresos_gastos: 'Relación ingresos y gastos' };
  /** o = lo que entendió la IA, ya revisado por IA.leer. null = no sirve, y se usa lo que dicen las reglas. */
  function deIA(o, texto, estado, datos, ahora) {
    const l = [].concat(texto).map(x => String(x || '').trim()).filter(Boolean);
    const r = o.accion === 'no_es_para_mi' ? { decir: '¿Estás hablando con alguien más?', estado: { espera: { tipo: 'otro', texto: l, previa: (estado && estado.espera) || null } } } : leer(l[0] || '', estado, datos, ahora, o);
    if (!r) return null;
    const sale = { ...r, decir: sinM(r.decir), voz: r.voz || r.decir, estado: { ...r.estado, nombrada: o.accion !== 'no_es_para_mi', ...memoria(r, estado) } };
    if (r.listo) { sale.listo = conCuando(sinM(r.listo), r.accion, ahora); sale.listoVoz = r.listo; }
    return sale;
  }

  /** ¿Nombró un día? Un mes, o «la semana que viene», no alcanza. */
  function dijoDia(n) {
    const x = n.replace(/\b(?:a|de|por|en) la manana\b/g, ' ');
    return /\b(?:hoy|manana|ese dia|mismo dia|primero|ultimo dia|fin(?:es)? de (?:mes|ano)|principios? de)\b/.test(x) || new RegExp('\\b(?:' + SEM.join('|') + ')\\b').test(x) || /\b(?:dentro de|en) (?:un|una|unos|unas|\d+|[a-z]+) (?:dias?|semanas?|mes|meses|horas?|minutos?|rato)\b/.test(x)
      || /\b\d{1,2}\s*(?:\/|-|de (?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic))/.test(x) || /\b(?:el|dia) (?:dia )?(?:\d{1,2}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\w+|veint\w+|treinta)\b/.test(x);
  }
  /** La IA ayuda, pero no pisa un pedido claro: si las reglas ya armaron algo para agendar o hacer y ella solo charla, valen las reglas (Pablo, 29/12/2026). */
  function mejor(regla, ia) {
    if (!ia) return regla;
    const e = regla.estado && regla.estado.espera, claro = !regla.nada && !regla.duda && (regla.accion || (e && e.pedido && /^(?:completar|confirmar)$/.test(e.tipo)) || (regla.abrir && /\/tarea\//.test(regla.abrir.url)));
    return ia.charla && claro ? regla : ia;
  }

  function leer(texto, estado, datos, ahora, ia) {
    const e = (estado && estado.espera) || null;
    let orig = String(texto || '').normalize('NFC').trim(), n = norm(orig);
    const v = R_NOMBRE.exec(n), w = R_NOMBRE_FIN.exec(n);    // «Hola Daniela, …» o «…, Daniela»
    if (w && n.slice(0, w.index).trim() && !(v && v[0].length > w.index)) { n = tapar(n, w.index, w[0].length); orig = orig.slice(0, w.index).replace(/[\s,]+$/, '').padEnd(orig.length); }
    if (v && n.slice(v[0].length).trim()) n = tapar(n, 0, v[0].length);
    const di = (decir, espera, mas) => Object.assign({ decir, estado: { espera: espera || null } }, mas);
    const otra = decir => di(decir + ' ' + elegir(MAS, ahora), { tipo: 'mas' });
    const chau = () => di(elegir(CHAU, ahora), null, { fin: true });
    const reloj = n.trim() || ia ? tiempoDe(ia || (e && e.nuevo) ? texto : n, e, datos, ahora, di, ia) : null;
    if (reloj) return reloj;
    const sigue = r => r && r.pide ? preparar(r.pide) : r;      // antes de conIA, que lo usa: definido después, se caía y apagaba la IA un minuto (29/12/2026)
    if (ia) return conIA(ia);
    const pg = n.trim() ? pideGasto(n) : null;
    if (pg) return delGasto(pg, datos, ahora, di);
    const armando = e && (e.tipo === 'completar' || (e.tipo === 'confirmar' && e.pedido && e.pedido.que === 'libre' && dijoReparto(n)));
    const cua = n.trim() && !(armando && !R.anotar.test(n)) && !(e && e.tipo === 'dia' && /^\s*(?:para )?el (?:dia )?\d/.test(n) && tiempo(n, ahora).fecha) ? delCuaderno(n, orig, estado, datos, ahora, di) : null;
    if (cua) return sigue(cua);
    if (!n.trim()) return di('No te escuché bien. ¿Me lo repetís?', e);

    // --- lo que quedó preguntando
    const empieza = r => r.test(n);
    const pideOtra = ['hora', 'llamar', 'anotar', 'pend', 'ver', 'agendar', 'mover', 'hecho', 'hacer', 'ya', 'clave', 'vep', 'solo', 'llave', 'cuanto', 'prender', 'ayuda'].some(k => R[k].test(n));
    if (e && e.tipo === 'confirmar' && e.ratos) {
      if (empieza(R.no) || R.nohacer.test(n)) return di('Un segundo…', { tipo: 'mas' }, { accion: { f: 'pendiente', a: ['TIEMPO|nada|' + e.ratos] }, listo: 'Listo, no lo cuento. ' + elegir(MAS, ahora) });
      if (empieza(R.si)) return { ...di('Dale. Te dejé la lista en la pantalla: elegí solo los que fueron para un cliente.', { tipo: 'mas' }), verRatos: true, fin: true };
      if (!pideOtra) return di('No te entendí. ' + e.pregunta + ' Decime sí o no.', e, { nada: true });
    } else if (e && e.tipo === 'confirmar') {
      const libre = e.pedido && e.pedido.que === 'libre', rp = libre ? cadaCuanto(n) : null, una = libre && e.pedido.rep && R_UNA.test(n), rq = libre && !esRobot(e.pedido.titulo) ? reparto(n) : { con: '' };
      if (libre && !rq.con && !esRobot(e.pedido.titulo) && n.trim().split(/\s+/).length < 7 && !R.agendar.test(n)) rq.con = gente(n.replace(/^\s*(?:si|no)\b/, ''));      // «mejor Claude»
      const rr = rq.pri !== undefined || !!rq.con;
      const t = tiempo(rp ? rp.n : n, ahora), cambia = (t.fecha || t.hora !== null || rp || una || rr) && e.pedido && !/^(?:hecho|anotar)$/.test(e.pedido.que);
      if (cambia && !(R.agendar.test(n) && /\w{4,}/.test(t.resto.replace(R.agendar, '')))) {
        const p = preparar({ ...e.pedido, ...(rp ? { rep: rp.rep, repOtro: rp.otro, repFin: rp.fin } : una ? { rep: '' } : {}), ...(rq.pri !== undefined ? { pri: rq.pri } : {}), ...(rq.con ? { con: rq.con } : {}), fecha: t.fecha || e.pedido.fecha, hora: t.hora !== null ? t.hora : e.pedido.hora, mi: t.hora !== null ? t.mi : e.pedido.mi, ar: t.hora !== null ? t.ar : e.pedido.ar });
        if (!(empieza(R.si) && p.estado.espera && p.estado.espera.pedido && ['ms', 'rep', 'pri', 'con'].every(k => (p.estado.espera.pedido[k] || '') === (e.pedido[k] || '')))) return p;
      }
      if (empieza(R.si) && !/^\s*(?:bueno|claro) (?:no|pero)\b/.test(n)) return di('Un segundo…', { tipo: 'mas' }, { accion: e.accion, despues: e.despues, listo: e.listo + ' ' + elegir(MAS, ahora) });
      if (R.nohacer.test(n)) return otra('Listo, no hago nada.');
      if (R.ya.test(n) && e.pedido && e.pedido.que === 'facturas') return hacerYa();
      if (empieza(R.no) && e.otroDia) return preparar(e.otroDia);
      if (empieza(R.no)) return otra('Listo, lo dejo como estaba.');
      if (!pideOtra) return di('No te entendí. ' + e.pregunta + ' Decime sí o no.', e, { nada: true, voz: 'No te entendí. ' + (e.voz || e.pregunta) + ' Decime sí o no.' });
    } else if (e && e.tipo === 'completar') {               // 📅 lo que faltaba para agendar: día, hora, prioridad y quién (Pablo, 27/12/2026)
      if (R.nohacer.test(n) || /^\s*(?:no|no gracias|mejor no|cancel\w+|dejal[oa]|olvidal[oa]|nada|deja)\s*$/.test(n)) return otra('Listo, no lo agendo.');
      const rp = cadaCuanto(n), rq = reparto(rp ? rp.n : n), t = tiempo(rq.n, ahora), f = e.falta, q = { ...e.pedido }, resto = t.resto; let algo = false, m;
      const pone = x => { Object.assign(q, x); algo = true; };
      if (rp) pone({ rep: rp.rep, repOtro: rp.otro, repFin: rp.fin });
      if (t.fecha) pone({ fecha: t.fecha });
      if (t.hora !== null) pone({ hora: t.hora, mi: t.mi, ar: t.ar || e.pedido.ar });
      if (rq.pri !== undefined) pone({ pri: rq.pri });
      else if (f.includes('pri') && /\b(?:ninguna|no tiene|sin)\b/.test(resto)) pone({ pri: '' });
      else if (f.includes('pri') && (m = /(?:^|\s)(1|2|3|uno|dos|tres|alta|maxima|media|baja|minima|roj[oa]|amarill[oa]|verde)(?=\s|$)/.exec(resto))) pone({ pri: priDe('prioridad ' + m[1].replace('uno', '1')) });
      if (f.includes('hora') && t.hora === null && (rq.pri !== undefined || !f.includes('pri')) && (m = /^\s*(\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?=\s*(?:,|$|\s{2}|y ))/.exec(resto))) { const h = tiempo('a las ' + m[1], ahora); if (h.hora !== null) pone({ hora: h.hora, mi: h.mi, ar: false }); }
      const c = rq.con || gente(resto) || (/\bmi[oa]\b/.test(resto) ? 'yo' : ''); if (c) pone({ con: c });
      if (algo && !(R.ver.test(n) || R.pend.test(n) || R.anotar.test(n) || R.ayuda.test(n))) return preparar(q);
      if (!pideOtra) return di('No te entendí. ' + e.pregunta, e, { nada: true });
    } else if (e && e.tipo === 'dia') {
      const rp = e.pedido.que === 'libre' ? cadaCuanto(n) : null, t = tiempo(rp ? rp.n : n, ahora);
      if (t.fecha || t.hora !== null) return preparar({ ...e.pedido, ...(rp ? { rep: rp.rep, repOtro: rp.otro, repFin: rp.fin } : {}), fecha: t.fecha, hora: t.hora !== null ? t.hora : e.pedido.hora, mi: t.hora !== null ? t.mi : e.pedido.mi, ar: t.ar || e.pedido.ar });
      if (empieza(R.no) || empieza(R.fin)) return otra('Listo, no lo agendo.');
      if (!pideOtra) return di('No te entendí el día. Decime, por ejemplo, el jueves a las diez.', e, { nada: true });
    } else if (e && e.tipo === 'vep') {
      const v = cualVep(n), t = tiempo(n, ahora);
      if (v) return conVep(v, t.fecha || t.hora !== null ? t : e.pedido);
      if (empieza(R.no) || empieza(R.fin)) return otra('Listo, no hago nada.');
      if (!pideOtra || dijoVep(n)) return queVep(t.fecha || t.hora !== null ? t : e.pedido);
    } else if (e && e.tipo === 'cual') {
      const k = /\b(?:primer[oa]|uno|1)\b/.test(n) ? 0 : /\b(?:segund[oa]|dos|2)\b/.test(n) ? 1 : -1, c = k >= 0 ? [e.opciones[k]] : buscar(n, { agenda: e.opciones });
      if (c.length === 1 && c[0]) return preparar({ ...e.pedido, item: c[0] });
      if (empieza(R.no) || empieza(R.fin)) return otra('Listo, no cambio nada.');
      if (!pideOtra) return di('¿La primera o la segunda?', e, { nada: true });
    } else if (e && e.tipo === 'quiso') {
      if (empieza(R.si)) return leer(e.texto, null, datos, ahora);
      if (empieza(R.no) && !pideOtra) return di('Dale. ¿Qué necesitás?', null);
    } else if (e && e.tipo === 'item') {
      const t = tiempo(n, ahora);
      if (empieza(R.no)) return otra('Listo, no cambio nada.');
      if (R.hecho.test(n) || /\b(?:hech[oa]|hice|listo|termin\w+)\b/.test(n)) return preparar({ que: 'hecho', item: e.item });
      if (t.fecha || t.hora !== null || (R.mover.test(n) && !raices(t.resto.replace(R.mover, ' ')).length)) return preparar({ que: 'mover', item: e.item, ...t });
      if (!pideOtra) return di('No te entendí. Decime: ya está hecho, o pasalo para mañana.', e, { nada: true });
    } else if (e && e.tipo === 'resumen' && !pideOtra) {
      if (empieza(R.si)) return contar(0);
      if (empieza(R.no)) return otra('Dale, cuando quieras.');
    } else if (e && e.tipo === 'animo' && !pideOtra) {
      const r = /\bno (?:muy|tan) bien\b|\b(?:mal|horrible|fatal|enferm\w+|dol\w+|duele\w*|triste|bajon|pesimo)\b/.test(n) && !/\bnada mal\b/.test(n) ? ['Uh, lo siento. Hoy vamos despacio entonces.', 'Qué macana. Hagamos solo lo necesario.']
        : /\b(?:cansad\w+|sueno|poco|reventad\w+|muerto|agotad\w+|dormido)\b/.test(n) ? ['Uf, entonces café primero.', 'Te entiendo. Vamos de a poco.']
          : /\b(?:bien|barbar\w+|genial|excelente|joya|perfecto|diez|content\w+|espectacular|descansad\w+|si)\b/.test(n) ? ['¡Qué bueno, me alegro!', '¡Así me gusta!', '¡Buenísimo!'] : ['Bueno, acá estoy para ayudarte.'];
      const nada = r.length === 1 && raices(n).length > 1 ? { nada: 'animo' } : null;      // no habló de cómo está: por ahí era un pedido
      return di(elegir(r, ahora) + (R.vos.test(n) ? ' Yo, impecable.' : '') + ' ¿Te cuento lo que tenemos para hoy?', { tipo: 'resumen' }, nada);
    } else if (e && e.tipo === 'mas' && !pideOtra) {
      if (empieza(R.no)) return chau();
      if (empieza(R.si) && n.trim().split(/\s+/).length < 3) return di('Decime.', null);
    }
    if (!pideOtra && (empieza(R.fin) || (!e && /^\s*no+\s*$/.test(n)))) return chau();

    // --- pedidos
    if (R.nohacer.test(n)) return otra('Listo, no hago nada.');
    if (R.llamar.test(n)) return llamar();
    if (R.prender.test(n)) { const t = tiempo(n, ahora); if (!t.fecha && t.hora === null) return prenderApp(); }
    const suelto = !R.anotar.test(n) && !R.agendar.test(n);
    if (R.clave.test(n) && suelto) return cambiarClave();
    if (R.llave.test(n) && suelto) return darLlave();
    if (R.vep.test(n) && /\b(?:[vbp]eps?|v e p|hac\w+|hag\w+|gener\w+|sac\w+|emit\w+|necesit\w+|quier\w+)\b/.test(n) && !R.novep.test(n) && suelto && !R.mover.test(n) && !R.hecho.test(n) && !R.ver.test(n)) {
      const t = tiempo(n, ahora);
      return t.hora === null && (!t.fecha || dias(t.fecha, partes(ahora)) === 0) ? hacerVep() : preparar({ que: 'libre', titulo: VEP, ...t });
    }
    if (dijoVep(n) && !R.vep.test(n) && !R.novep.test(n) && !R.anotar.test(n) && !R.mover.test(n) && !R.hecho.test(n) && !R.ver.test(n)) { const t = tiempo(n, ahora); return cualVep(n) ? conVep(cualVep(n), t) : queVep(t); }
    if (soloDe(n) && suelto && !R.mover.test(n) && !R.hecho.test(n) && !R.ver.test(n)) {
      const t = tiempo(n, ahora);
      return t.hora === null && (!t.fecha || dias(t.fecha, partes(ahora)) === 0) ? hacerSolo(soloDe(n)) : preparar({ que: 'libre', titulo: soloDe(n), ...t });
    }
    const justo = !ia && /^hace /.test(n) && hace(datos).filter(x => n.trim().startsWith('hace ' + norm(x.n)));
    if (justo && justo.length) { const y = justo.find(x => x.c && n.includes(norm(x.c))); return conLista(y || justo[0], !y && !!justo[0].v, { fecha: null, hora: null }, false); }
    if (suelto && !R.mover.test(n) && !R.hecho.test(n) && !R.ver.test(n) && /\b(?:hac\w+|hag\w+|arranc\w+|empe\w+|empi\w+|dale|metele|larg\w+|lanz\w+)\b/.test(n)) {
      const l = buscar(n, { agenda: propuestas(datos) }), t = tiempo(n, ahora), a = l.length ? [] : buscar(n, { agenda: datos.agenda.filter(x => enlaceDe(datos, x.titulo)) });
      if (a.length === 1 && t.hora === null && (!t.fecha || dias(t.fecha, partes(ahora)) === 0)) return hacerPropuesta(a[0].titulo);
      if (l.length === 1) return t.hora === null && (!t.fecha || dias(t.fecha, partes(ahora)) === 0) ? hacerPropuesta(l[0].titulo) : preparar({ que: 'propuesta', clave: l[0].clave, ...t });
      const d = /\bfactur/.test(n) ? null : deLista(t.resto, datos);
      if (d) return conLista(d.x, d.todos, t, false);
    }
    if (suelto && /\b(?:mostra\w*|abri\w*|llevame|pantalla)\b/.test(n)) { const d = deLista(n, datos, true); if (d) return conLista(d.x, false, { fecha: null, hora: null }, false); }
    if (R.ya.test(n) && (/\bfactur/.test(n) || /\bocupate\b/.test(n) || !raices(n.replace(R.ya, ' ')).length)) return hacerYa();
    if (R.hora.test(n)) { const a = ahora.getTime(); return otra(new RegExp(LUGAR).test(n) ? 'En Argentina son ' + horaDicha(a, true) + '.' : 'Acá son ' + horaDicha(a) + ', y en Argentina ' + horaDicha(a, true) + '.'); }
    if (R.anotar.test(n)) {
      const { t, p } = limpiaNota(orig, n);
      if (!t) return di('¿Qué querés que anote? Decime: anotá, y lo que sea.', null);
      return anotarEn({ t, p, ahora, con: '', cliente: (datos.nombres || []).find(y => y === clienteDicho(t, datos)) }, datos, di);
    }
    const rp = R.agendar.test(n) ? cadaCuanto(n) : null, rq = R.agendar.test(n) ? reparto(rp ? rp.n : n) : null, t = { ...tiempo(rq ? rq.n : n, ahora), ...(rp ? { rep: rp.rep, repOtro: rp.otro, repFin: rp.fin } : {}), ...(rq ? { pri: rq.pri, con: rq.con } : {}) };
    if (R.hacer.test(n)) return t.hora === null && (!t.fecha || dias(t.fecha, partes(ahora)) === 0) ? hacerYa() : preparar({ que: 'facturas', ...t });
    if (!/^\s*(?:agendame|recorda|recuerda|acordame|hace)/.test(n)) {
      if (R.pend.test(n)) {
        const l = datos.agenda.filter(a => a.atrasado);
        if (!l.length && abiertas(datos).length) return mostrar(datos, di);
        return otra(l.length ? 'Te quedó sin hacer: ' + junta(l.map(a => limpio(a.titulo) + ', que era para ' + diaDicho(a.ms, ahora))) + '. Si ya lo hiciste, decime cuál y lo marco.' : 'No te quedó nada atrasado de lo que agendaste.');
      }
      if (R.ver.test(n)) return /\bsemana\b/.test(n) ? semana() : contar(t.fecha ? dias(t.fecha, partes(ahora)) : 0);
    }
    if (R.cuanto.test(n)) {
      const p = facturas(datos);
      return otra(p ? 'Las ' + p.lineas.length + ' facturas suman ' + plata(p.total) + '.' : 'Ahora no tengo facturas para emitir.');
    }
    if (R.mover.test(n)) return elegirItem('mover', t.resto.replace(R.mover, ' '), t);
    if (R.hecho.test(n)) return elegirItem('hecho', n.replace(R.hecho, x => x.replace(/\b(?:ya|hice|emiti|mande|termine|estan?|marca\w*|pone\w*|hech[oa]s?)\b/g, ' ')), t);
    if (R.agendar.test(n)) {
      const m = R.agendar.exec(t.resto) || R.agendar.exec(n);
      if (!rp && /\b(?:revis|verific)\w*\b/.test(n) && revision(datos)) return preparar({ que: 'revision', ...t });
      if (/\bfactur/.test(n) && !/\b(?:pedir|reclamar|mandar|pagar)\w*\b/.test(n)) return preparar({ que: 'facturas', ...t });
      if (R.vep.test(n) && !R.novep.test(n)) return preparar({ que: 'libre', titulo: VEP, ...t });
      if (soloDe(n)) return preparar({ que: 'libre', titulo: soloDe(n), ...t });
      const pr = /\b(?:llamar|avisar|pedir|preguntar|mandar|pagar)\w*\b/.test(n) ? [] : buscar(t.resto.replace(R.agendar, ' '), { agenda: propuestas(datos) });
      if (pr.length === 1 && raices(t.resto.replace(R.agendar, ' ')).some(x => /^(?:asient|concil)/.test(x))) return preparar({ que: 'propuesta', clave: pr[0].clave, ...t });
      // el título sale del texto original, sin el verbo ni la fecha
      const tapado = tapar(t.resto, 0, m[0].length), dicho = [...orig].map((c, i) => (n[i] !== ' ' && tapado[i] === ' ') || i < m[0].length ? ' ' : c).join('');
      const titulo = dicho.replace(/\s+/g, ' ').replace(/[\s,.;:]+$/g, '').replace(/^[\s,.;:]*(?:(?:que|para|de|tengo que|hay que|una?|por favor)\s+)*/i, '').replace(/(?:[\s,]+(?:para|el|la|a|de|en|por favor|gracias))+$/i, '').replace(/ ,/g, ',').trim();
      if (!titulo) return di('¿Qué querés que agende? Decime, por ejemplo: agendame llamar al contador el jueves a las diez.', null);
      return preparar({ que: 'libre', titulo: mayus(titulo).slice(0, 150), ...t });
    }
    if (R.ayuda.test(n)) return di(EJEMPLOS + ' También sé la hora de Argentina y si es buen momento para llamar.', null);
    if (/\bclaude?\b/.test(n)) return otra('Claude dice que el saludo es mutuo.');
    if (R.vos.test(n)) return di(elegir(['Muy bien, lista para trabajar. ¿Vos qué necesitás?', 'Impecable, Pablo. ¿En qué te ayudo?'], ahora), null);
    if ((R.hola.test(n) || v) && !raices(n.replace(R.hola, ' ').replace(/\b(?:daniell?a|daniel|dani)\b/g, ' ')).length) return di(empezar(ahora, false).decir, null);
    { const d = !e && raices(n).length > 1 ? deLista(t.resto, datos) : null; if (d) return conLista(d.x, d.todos, t, false); }
    return di('No te entendí. ' + EJEMPLOS, null, { nada: true });

    function conIA(o) {
      const t = { fecha: o.fecha, hora: o.hora, mi: o.mi, ar: o.ar }, titulo = DE_IA[o.tipo] || '', item = datos.agenda[o.item - 1], hoy = partes(ahora), rp = o.accion === 'agendar' ? cadaCuanto(n) : null, rq = o.accion === 'agendar' ? reparto(rp ? rp.n : n) : null;
      const sinCada = s => { const s1 = norm(s), r1 = cadaCuanto(s1), r = reparto(r1 ? r1.n : s1); return r1 || r.n !== s1 ? [...s].map((c, i) => norm(c) !== ' ' && r.n[i] === ' ' ? ' ' : c).join('').replace(/\s+/g, ' ').trim() : s; };
      if (rq) Object.assign(t, { pri: rq.pri, con: rq.con });
      const libre = (rq ? sinCada(o.titulo || '') : o.titulo || '').replace(/[\s.,;:]+$/, '').slice(0, 150);
      if (rp) { const d = tiempo(rp.n, ahora); Object.assign(t, { rep: rp.rep, repOtro: rp.otro, repFin: rp.fin }); if (d.fecha) t.fecha = d.fecha; }      // cada cuánto y desde cuándo lo saca el programa
      if (t.fecha && dias(t.fecha, hoy) > 300 && !/\b(?:20\d\d|ano)\b/.test(n)) { const x = { ...t.fecha, a: t.fecha.a - 1 }; if (dias(x, hoy) >= 0) t.fecha = x; }      // se confundió de año
      if (o.accion === 'agendar' && t.fecha && !rp && !dijoDia(n) && !(e && e.pedido && e.pedido.fecha && dias(e.pedido.fecha, t.fecha) === 0)) t.fecha = null;      // «en junio» no es un día: lo elegís vos (Pablo, 29/12/2026)
      const nombra = [...new Set(n.match(new RegExp('\\b(?:' + SEM.join('|') + ')\\b', 'g')) || [])];
      if (t.fecha && nombra.length === 1 && (new Date(Date.UTC(t.fecha.a, t.fecha.m, t.fecha.d)).getUTCDay() !== SEM.indexOf(nombra[0]) || !/\b(?:\d+|que viene|proxim\w+|siguiente|otro|semana|mes)\b/.test(n))) t.fecha = tiempo(n, ahora).fecha || t.fecha;      // dijiste jueves: tiene que ser jueves, y el primero que venga
      const en = /\b(?:dentro de|en) (\d+|[a-z]+) (dias?|semanas?)\b/.exec(n), k = en && (+en[1] || CUANTOS[en[1]]);      // los días los cuenta el programa
      if (k && /^(?:agendar|mover|ver_dia)$/.test(o.accion)) { const x = new Date(Date.UTC(hoy.a, hoy.m, hoy.d + k * (en[2][0] === 's' ? 7 : 1))); t.fecha = o.fecha = { a: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; }
      if (t.fecha && dias(t.fecha, hoy) > 400) return null;
      if (/^(?:mover|marcar_hecho)$/.test(o.accion) && !item) return /^facturas$/.test(o.tipo) && facturas(datos) && o.accion === 'mover' ? preparar({ que: 'facturas', ...t }) : null;
      if (/^ver_/.test(o.accion) && /\b(?:abri\w*|mostra\w*|pantalla)\b/.test(n) && /^Ver /.test((hace(datos)[o.item - 1] || {}).n)) o = { ...o, accion: 'hacer_ahora', tipo: 'de_la_lista' };
      if (o.tipo === 'de_la_lista' && o.accion === 'agendar' && !R.agendar.test(n)) {      // «presentá el F.931» sin decir cuándo, o «ahora», es ya
        const d = tiempo(n, ahora), dijo = d.fecha || d.hora !== null || /\b(?:hoy|manana|pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo|semana|mes|horas?|minutos|rato|tarde|noche|mediodia|a las?|dentro|dia|primero|fin|\d+)\b/.test(n);      // la hora que no dijiste no vale
        if ((!t.fecha && t.hora === null) || !dijo || (/\bahora\b/.test(n) && !d.fecha && d.hora === null)) { o = { ...o, accion: 'hacer_ahora' }; t.fecha = null; t.hora = null; }
      }
      if (o.tipo === 'de_la_lista' && /^(?:agendar|hacer_ahora)$/.test(o.accion)) {
        let x = hace(datos)[o.item - 1];
        if (/^\s*(?:llama\w*|avisa\w*|pregunta\w*|escribi\w*|paga\w*)\b/.test(n) && !/^(?:Ver |Emitir)/.test((x || {}).n)) return preparar({ que: 'libre', titulo: mayus(orig.replace(/[\s.,;:]+$/, '')).slice(0, 150), ...t });      // llamar o pagar es tuyo
        if (!x) { const c = deLista(o.titulo || n, datos) || deLista(n, datos); if (c) return conLista(c.x, c.todos && !o.cliente, t, o.accion === 'agendar'); return cualDeLista(o.titulo || n, o.cliente); }
        const suyo = o.cliente && x.c && norm(o.cliente) !== norm(x.c) && hace(datos).find(y => y.n === x.n && norm(y.c) === norm(o.cliente)); if (suyo) x = suyo;      // manda el nombre, no el número
        if (!/^(?:facturas|vep_)/.test(x.t)) return conLista(x, !o.cliente && !!x.v, t, o.accion === 'agendar');
        o = { ...o, tipo: x.t, item: 0 };                    // facturas y VEP de autónomos: con su llave, como siempre
        if (o.accion === 'agendar' && x.t === 'facturas') return preparar({ que: 'facturas', ...t });
      }
      // La IA no se dio cuenta, pero las reglas sí: hablaba de algo que ya se puede hacer
      const esa = o.tipo === 'recordatorio' && /^hacer\b/i.test(libre) ? buscar(libre.replace(/^hacer\b/i, ''), { agenda: propuestas(datos) }) : [];
      if (o.accion === 'agendar' && esa.length === 1) return preparar({ que: 'propuesta', clave: esa[0].clave, ...t });
      if ((o.accion === 'conversar' && !/\b(?:que|como|cual\w*|cuando|cuant\w+|quien|podes|sabes)\b/.test(n)) || (o.accion === 'hacer_ahora' && o.tipo === 'recordatorio')) { const x = leer(texto, null, datos, ahora); if (x.abrir && /\/tarea\//.test(x.abrir.url)) return x; }
      // La IA lo dejó en charla o lo tomó como nota nueva, pero está clarito en el cuaderno o en la agenda
      if (/^(?:conversar|anotar_pendiente)$/.test(o.accion) && !R.anotar.test(n) && !/^\s*(?:que|como|cual\w*|cuant\w+|quien|cuando)\b/.test(n)) {
        const x = delCuaderno(n, orig, estado, datos, ahora, di); if (x && (x.accion || x.lista || x.pide)) return sigue(x);
        if (o.accion === 'conversar' && /^\s*ya\b/.test(n) && R.hecho.test(n)) { const y = elegirItem('hecho', n.replace(R.hecho, ' '), { fecha: null, hora: null }); if (y.estado.espera && y.estado.espera.tipo === 'confirmar') return y; }
      }
      switch (o.accion) {
        case 'agendar':
          if (o.tipo === 'facturas') return preparar({ que: 'facturas', ...t });
          if (o.tipo === 'verificar_facturas' && revision(datos)) return preparar({ que: 'revision', ...t });
          if (/^vep_/.test(o.tipo) && /\bpag\w+/.test(n)) return preparar({ que: 'libre', titulo: /^pagar/i.test(libre) ? mayus(libre) : 'Pagar el ' + (titulo || 'VEP'), ...t });      // pagarlo es tuyo
          if (o.tipo === 'vep_sin_decir_cual') return queVep({ ...t, agendo: true });
          if (/^vep_/.test(o.tipo)) return conVep(titulo, { ...t, agendo: true });
          return titulo || libre ? preparar({ que: 'libre', titulo: titulo || mayus(libre), ...t }) : null;
        case 'hacer_ahora':
          if (!o.tipo && !titulo && /^(?:vigia|jefe)$/.test(o.con)) { const y = hace(datos).find(z => z.u === '/#' + o.con); if (y) return conLista(y, false, { fecha: null, hora: null }, false); }
          if (o.tipo === 'facturas') return hacerYa();
          if (o.tipo === 'vep_sin_decir_cual') return queVep({ fecha: null, hora: null });
          if (item && !titulo && enlaceDe(datos, item.titulo)) return hacerPropuesta(item.titulo);
          if (o.tipo === 'vep_autonomos') return hacerVep();
          if (/^vep_/.test(o.tipo)) return conVep(titulo, { fecha: null, hora: null });
          return titulo ? hacerSolo(titulo) : otra('Eso no lo sé hacer sola. Si querés te lo agendo: decime para qué día.');
        case 'mover': return preparar({ que: 'mover', item, ...t });
        case 'marcar_hecho': return preparar({ que: 'hecho', item });
        case 'anotar_pendiente': return libre ? anotarEn({ t: mayus(o.titulo), p: o.pri || priDe(n), ahora, con: o.asig || o.con, fecha: t.fecha, cliente: (datos.nombres || []).find(y => norm(y) === norm(o.cliente || '')) }, datos, di) : null;
        case 'ver_cuaderno': { const c = norm(o.cliente || ''), l = abiertas(datos).filter(x => (!c || norm(x.c || '') === c) && (!o.con || quienes(x).includes(o.con) || x.de === o.con)); return verCuaderno(datos, di, l, c || o.con || /\b(?:tod[oa]s?|complet[oa]|repartid[oa]s?)\b/.test(norm(orig)), ahora); }
        case 'ver_gasto': return delGasto({ que: 'ver', con: o.con }, datos, ahora, di);
        case 'autorizar_gasto': return delGasto({ que: 'permiso', con: o.con }, datos, ahora, di);
        case 'poner_presupuesto': { const pg = pideGasto(n), m = montoDicho(n); if (pg && pg.que !== 'ver') return delGasto(pg, datos, ahora, di); return m ? delGasto({ que: o.con ? 'tope' : 'mes', con: o.con, monto: m }, datos, ahora, di) : di('¿Cuánto le pongo? Decime, por ejemplo: el equipo puede gastar 3 dólares por mes.', { tipo: 'mas' }, { voz: 'Te lo dejo en pantalla.' }); }
        case 'ver_informe': return o.con ? informe(datos, o.con, di) : null;
        case 'cambiar_cuaderno': {                           // los números son los de <cuaderno>, que son los de la última lista
          const nums = numeradas(datos, estado), c = (o.cambios || []).map(k => ({ ...k, p: k.pri, x: nums[k.item - 1] })).filter(k => k.x), mes = /\b(?:mes que viene|proximo mes|otro mes)\b/.test(n) ? queHacer('mes que viene', ahora) : null;
          if (mes) c.filter(k => k.que === 'dia' && (c.length === 1 || (k.fecha && k.fecha.d === 1))).forEach(k => { k.fecha = mes.fecha; });      // los meses los cuenta el programa
          return c.length ? cambiar(c, datos, ahora, di) : null;
        }
        case 'ver_dia': return contar(o.fecha ? dias(o.fecha, hoy) : 0);
        case 'ver_semana': return semana();
        case 'ver_atrasado': return leer('qué me quedó pendiente', null, datos, ahora);
        case 'ver_novedades': if (o.con) return informe(datos, o.con, di); return otra((datos.todas || datos.novedades || []).some(x => !/^tiempo-/.test(x.id)) ? (datos.todas || datos.novedades).filter(x => !/^tiempo-/.test(x.id)).map(x => M(x.texto.replace(/\.$/, '')) + '.').join(' ') : 'No hay novedades de los robots.');
        case 'ver_importe_facturas': return leer('cuánto son las facturas', null, datos, ahora);
        case 'hora_argentina': return leer('qué hora es en Argentina', null, datos, ahora);
        case 'buen_momento_para_llamar': return llamar();
        case 'dar_llave': return darLlave();
        case 'cambiar_clave': return cambiarClave();
        case 'prender_app': return prenderApp();
        case 'cancelar': return otra(e ? 'Listo, lo dejo como estaba.' : 'Listo, no hago nada.');
        case 'confirmar':                                    // el «sí» no lo da la IA: si no fue claro, se vuelve a preguntar
          if (e && e.tipo === 'confirmar') return di(e.pregunta + ' Decime sí o no.', e, { voz: (e.voz || e.pregunta) + ' Decime sí o no.' });
          return e && e.tipo === 'resumen' ? contar(0) : null;
        case 'terminar': return chau();
        case 'conversar': {
          if (/\b(?:que|cuales)\b.*\b(?:podes|sabes)\b.*\bhac/.test(n) && hace(datos).length) {      // qué puede hacer lo dice la lista, no la IA
            const l = [...new Set(hace(datos).filter(x => x.si && (!o.cliente || !x.c || norm(x.c) === norm(o.cliente))).map(x => x.n))];
            return di('Por ahora puedo con esto: ' + junta(l) + '. Lo demás lo hacés vos desde la app. También te agendo, te anoto y te cuento cómo viene el día.', null, { voz: 'Te lo dejo en pantalla.', charla: true });
          }
          const x = (o.respuesta || '').slice(0, 400);       // la voz no la tiene grabada: la dice en pantalla. Y nunca puede contar algo que no hizo
          if (!x) return null;
          const cuenta = (datos.novedades || []).length > 0;      // «hice la planilla» vale solo si los robots hicieron algo
          if (/^[¡\s]*(?:listo|anotad[oa]s?|agendad[oa]s?|hecho)(?![\p{L}])|(?:te|lo|la) dejo (?:todo )?(?:anotad|agendad)[oa]/iu.test(x) || /(?:^|[^\p{L}])(?<!\bno (?:te |lo |la |se )?)(?:agendé|anoté|marqué|moví|pasé|emití|generé|borré|presenté|pagué|cancelé|programé|guardé|mandé|envié|(?:lo|la|te lo) (?:agendo|anoto|paso|muevo))(?![\p{L}])/iu.test(x) && !/[¿?]|\bsi quer/i.test(x) || /\$\s?\d|\d\s*(?:pesos|dólares)/i.test(x) || !cuenta && /(?:^|[^\p{L}])hice(?![\p{L}])/iu.test(x)) return di('Te escuché, pero no supe qué hacer con eso. ¿Querés que lo agende?', { tipo: 'quiso', texto: 'agendame ' + orig }, { voz: 'Te lo dejo en pantalla.', charla: true });      // dijo que hizo algo, y no es cierto
          return di(x, null, { voz: 'Te lo dejo en pantalla.', charla: true });
        }
      }
      return null;
    }
    // --- lo que se hace en la app de la PC: acá solo se abre. La contraseña nunca se dice ni se escribe en Isa
    function hacerYa() {
      const p = datos.ahora;
      if (!p) return otra(facturas(datos) || buscar('facturas', datos).length ? 'Para eso necesito la PC prendida, y todavía no me pasó los importes. Prendela y pedímelo de nuevo.' : 'Ahora no tengo facturas para emitir.');
      return di('Son ' + p.n + (p.n === 1 ? ' factura de ' : ' facturas de ') + M(p.mes) + ', ' + plata(p.total) + ' en total. Tocá el botón: ves los importes, aprobás con tu cara y me ocupo yo.', null, { abrir: { txt: '▶️ Aprobar y emitir', url: p.url }, fin: true });
    }
    /** Entendió que es algo de la lista, pero hay varios: que lo elijas vos. */
    function cualDeLista(dicho, cliente) {
      const l = buscar(dicho, { agenda: hace(datos).filter(x => !/^Ver /.test(x.n)).map(x => ({ titulo: x.n + ' ' + x.o + ' ' + x.c, x })) }).map(a => a.x).filter(x => !cliente || !x.c || norm(x.c) === norm(cliente)), v = [...new Set(l.map(x => x.n))].slice(0, 4);
      if (l.length && !l.some(x => x.si)) return otra('Eso no lo puedo hacer por ahora, lo tenés que hacer vos desde la app.');
      return v.length ? di('¿Cuál de estas?', null, { opciones: v.filter(y => l.some(x => x.si && x.n === y)).map(x => 'Hacé ' + x + (cliente ? ' de ' + cliente : '')) }) : di('¿Qué parte querés que haga? Decime, por ejemplo: liquidar, controlar o presentar, y de qué cliente.', null);
    }
    /** Algo de la lista: ahora, con el botón, o agendado (y ese día también lleva el botón). */
    function conLista(x, todos, t, agendo) {
      const ya = !agendo && t.hora === null && (!t.fecha || dias(t.fecha, partes(ahora)) === 0), suya = !/^vep_/.test(x.t) && DE_IA[x.t];
      if (!x.si && ya) return otra('Eso no lo puedo hacer por ahora, lo tenés que hacer vos desde la app.');      // etapa 1 (Pablo, 25/12/2026): qué está habilitado lo decide la PC
      if (suya) return ya ? hacerSolo(suya) : preparar({ que: 'libre', titulo: suya, ...t });
      const u = todos ? x.v : x.u, p = propuestaDe(datos, u), hoy = !t.fecha || dias(t.fecha, partes(ahora)) === 0;
      if (!agendo && t.hora === null && hoy) {
        if (x.t === 'vep_autonomos') return hacerVep();
        if (x.t === 'facturas') return hacerYa();
        if (!datos.app) return otra('Para eso necesito la PC prendida. Prendela y pedímelo de nuevo.');
        const ver = /^Ver /.test(x.n), q = { '/#vigia': 'vigia', '/#jefe': 'jefe' }[x.u], c = q && precioDe(q, datos, ahora);
        if (c && c.pasa) return di(c.decir + ' Con esto se pasa del presupuesto. ¿Lo autorizás?', { tipo: 'mas' }, { opciones: ['Autorizá ' + alQue(q)], voz: 'Te lo dejo en pantalla.' });
        if (c) return di(c.decir + ' ¿Le doy? Tocá el botón y arranca desde la app.', null, { abrir: { txt: '▶️ Hacerlo ahora', url: datos.app + x.u }, fin: true, voz: 'Te lo dejo en pantalla.' });
        return di((ver ? 'Dale: ' + x.n.replace(/^Ver /, '') : 'Dale: ' + x.n + (todos ? '' : x.c ? ' de ' + M(x.c) : '')) + '. ' + (todos ? 'Tocá el botón y elegí el cliente.' : ver ? 'Tocá el botón.' : 'Tocá el botón y arrancamos.'), null, { abrir: { txt: ver ? '👁️ Abrir' : '▶️ Hacerlo ahora', url: datos.app + u }, fin: true, voz: 'Te lo dejo en pantalla.' });
      }
      return p ? preparar({ que: 'propuesta', clave: p.clave, ...t }) : preparar({ que: 'libre', titulo: x.t === 'vep_autonomos' ? VEP : todos ? x.n : tituloDe(x), tuyo: !x.si, ...t });
    }
    function hacerPropuesta(titulo) {
      const u = enlaceDe(datos, titulo);
      if (!u) return otra('Para eso necesito la PC prendida. Prendela y pedímelo de nuevo.');
      return di('Dale: ' + limpio(titulo).replace(/^./, c => c.toLowerCase()) + '. Tocá el botón y arrancamos.', null, { abrir: { txt: '▶️ Hacerlo ahora', url: u }, fin: true, voz: 'Te lo dejo en pantalla.' });
    }
    function hacerVep() {
      if (datos.conCara) {
        const a = datos.agenda.find(x => x.id && esVep(x.titulo)), ms = ahora.getTime() + 60000, p = '¿Hago ahora ' + EL[VEP] + deQuien(datos, VEP) + '?';
        return di(p, { tipo: 'confirmar', pregunta: p, accion: a ? { f: 'mover', a: [a.id, 'a', ms] } : { f: 'agendar', a: [conCliente(datos, VEP), ms] }, listo: 'Listo. Con la PC prendida lo hago en unos minutos.', pedido: { que: 'libre', titulo: VEP } });
      }
      if (!datos.app) return otra('Para eso necesito la PC prendida. Prendela y pedímelo de nuevo.');
      return di('Tocá el botón y aprobalo con tu cara. Cuando termine te cuento cuánto es y si aumentó.', null, { abrir: { txt: '▶️ Aprobar el VEP', url: datos.app + '/autonomos/ahora' }, fin: true });
    }
    function queVep(t) {
      return di('¿Qué VEP? ¿Autónomos, IVA, Ingresos Brutos o cargas sociales?', { tipo: 'vep', pedido: { fecha: t.fecha, hora: t.hora, mi: t.mi, ar: t.ar, agendo: t.agendo || R.agendar.test(n) } }, { opciones: VEPS.map(x => x[2]) });
    }
    function conVep(titulo, t) {
      const p = { que: 'libre', titulo, ...t }, hoy = !t.fecha || dias(t.fecha, partes(ahora)) === 0, sinHora = t.hora === null || t.hora === undefined;
      if (titulo === VEP) return hoy && sinHora && !R.agendar.test(n) && !t.agendo ? hacerVep() : preparar(p);
      const nota = 'Ese VEP no lo hago sola: sale cuando presentás, desde la app de la PC. ';
      if (!t.fecha && sinHora) return di(nota + '¿Para qué día te lo recuerdo?', { tipo: 'dia', pedido: p });
      const r = preparar(p); return { ...r, decir: nota + r.decir, voz: nota + (r.voz || r.decir) };
    }
    function hacerSolo(titulo) {
      const p = '¿Hago ahora ' + EL[titulo] + deQuien(datos, titulo) + '?';
      return di(p, { tipo: 'confirmar', pregunta: p, accion: { f: 'agendar', a: [conCliente(datos, titulo), ahora.getTime() + 60000] }, listo: 'Listo. Con la PC prendida la hago en unos minutos, y te cuento cómo salió.', pedido: { que: 'libre', titulo } });
    }
    function prenderApp() {
      return di('Un segundo…', { tipo: 'mas' }, { accion: { f: 'pendiente', a: ['PRENDER|' + ahora.getTime()] }, listo: 'Se lo pedí a la PC. Si está prendida, en un par de minutos te cuento.' });
    }
    function cambiarClave() {
      if (!datos.app) return otra('Para eso necesito la PC prendida. Prendela y pedímelo de nuevo.');
      const p = /\buocra\b/.test(n) ? 'UOCRA' : /\b(?:ieric|fodeco)\b/.test(n) ? 'IERIC' : /\b(?:miba|agip|rentas)\b/.test(n) ? 'miBA (AGIP)' : /\bgrafic\w+\b/.test(n) ? 'GRAFICOS' : /\bsol naciente\b/.test(n) ? 'SOLNACIENTE' : 'ARCA';
      return di('No me la digas en voz alta. Primero cambiala en la página del portal. Después tocá el botón y escribila ahí: queda guardada en tu PC, para que entren los robots.', null, { abrir: { txt: '🔑 Guardar la clave nueva', url: datos.app + '/claves?portal=' + encodeURIComponent(p) }, fin: true });
    }
    function darLlave() {
      const l = sinLlave(datos, ahora), ya = datos.agenda.find(a => (a.llave && a.llave.dada) || a.mandada), f = faltaCara(datos);
      if (f.length) return di('Tocá el botón y te miro la cara. La uso solo para ' + junta(f.slice(0, 4).map(a => limpio(a.titulo))) + '.', null, { cara: f.slice(0, 4), fin: true });
      if (datos.conCara && ya) return otra('Ya la tengo, para ' + limpio(ya.titulo) + '.');
      if (l.length > 1) return di('No me la digas en voz alta. Prendé la PC y tocá el botón: ahí ves las ' + l.length + ' cosas que esperan tu llave, y las aprobás juntas con tu cara.', null, { abrir: { txt: '🔑 Dar la llave', url: l[0].llave.url }, fin: true });
      if (l.length) return di('No me la digas en voz alta. Prendé la PC y tocá el botón: la ponés con tu cara, y la uso solo para ' + limpio(l[0].titulo) + (l[0].atrasado ? ', que lo hago enseguida.' : ', a ' + horaDicha(l[0].ms) + '.'), null, { abrir: { txt: '🔑 Dar la llave', url: l[0].llave.url }, fin: true });
      if (ya) return otra('Ya la tengo. Arranco sola a ' + horaDicha(ya.ms) + ': ' + limpio(ya.titulo) + '.');
      return datos.ahora ? hacerYa() : otra('Hoy no necesito la llave para nada.');
    }

    // --- las respuestas largas
    function contar(k) {
      if (k < 0 || k > 7) return otra('Solo veo los próximos siete días. Lo demás está en tu calendario.');
      const r = resumen(datos, ahora, k), p = k === 0 ? facturas(datos) : null;
      const nov = k === 0 ? (datos.novedades || []).filter(x => !/^tiempo-/.test(x.id)).map(x => M(x.texto.replace(/\.$/, '')) + '.').join(' ') : '', falta = k === 0 ? sinLlave(datos, ahora) : [];
      const mas = k === 0 ? propuestas(datos).map(x => x.pregunta.replace(/\s*¿[^?]*\?\s*$/, '') + ' Elegí el día en la pantalla.').join(' ') : '';      // «ya se puede hacer» (25/12/2026)
      const cu = k === 0 ? paraHoy(datos, ahora) : [], delCua = cu.length ? ' Del cuaderno, para hoy: ' + cu.map((x, i) => (i + 1) + ', ' + nombreDe(x)).join('; ') + '.' : '';
      const base = (nov ? nov + ' ' : '') + (mas ? mas + ' ' : '') + r.texto + (r.hay || cu.length ? '' : (r.texto ? ' ' : '') + 'Para ' + r.cuando + ' no tenés nada' + (r.otros ? ' más' : '') + '.') + delCua;
      const f = k === 0 ? faltaCara(datos).filter(a => falta.includes(a)) : [];
      if (f.length) return di(base + ' Para eso necesito tu llave: tocá el botón y te miro la cara.', null, { cara: f, fin: true });
      if (falta.length) return di(base + (falta.some(a => a.atrasado) ? ' ¿Hago ahora lo que quedó? Prendé la PC y dame la llave, con el botón.' : ' Para eso necesito que prendas la PC y me des la llave, con el botón.'), null, { abrir: { txt: '🔑 Dar la llave', url: falta[0].llave.url }, fin: true });
      const q = k === 0 && !p ? revision(datos) : null;
      if (q) { const f = q.sugerido.split('-').map(Number), c = preparar({ que: 'revision', fecha: { a: f[0], m: f[1] - 1, d: f[2] }, hora: null, mi: 0, ar: false }); return { ...c, decir: base + ' Falta verificar las facturas: ARCA todavía no las muestra. ' + c.decir }; }
      if (!p && cu.length) return di(base.trim() + (cu.length === 1 ? ' ¿La hiciste?' : ' ¿Las hiciste?'), { tipo: 'cuahoy', ids: cu.map(x => x.id), pregunta: '¿Las hiciste?' }, { lista: cu.map(x => x.id), voz: 'Te lo dejo en pantalla.' });
      const sd = k === 0 && !p ? sinDia(datos, ahora) : [];
      if (sd.length) return di(base.trim() + ' ' + preguntaDia(sd, ahora), { tipo: 'cuadia', ids: [sd[0].id], pregunta: '¿Para qué día?' }, { voz: '¿Para qué día te lo agendo?' });
      if (!p) return otra(base);
      const s = p.sugerido.split('-').map(Number), c = preparar(conPC(datos, ahora, '', p.maximo) ? { que: 'facturas', fecha: null, hora: null, mi: 0, ar: false } : { que: 'facturas', fecha: { a: s[0], m: s[1] - 1, d: s[2] }, hora: null, mi: 0, ar: false });
      return { ...c, decir: base + ' Y hay algo para decidir: ya se pueden emitir las facturas. ' + c.decir };
    }
    function semana() {
      const l = [], dia = k => iso(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + k, 12)), f = feriadosDichos((datos.feriados || []).filter(x => x.dia >= dia(0) && x.dia < dia(7)), ahora);
      if (f) l.push(f);
      for (let k = 0; k < 7; k++) { const r = resumen(datos, ahora, k, true); if (r.texto) l.push(r.texto); }
      return otra(l.length ? l.join(' ') : 'En los próximos siete días no tenés nada.');
    }
    function llamar() {
      const p = partes(ahora, true), ms = ahora.getTime(), f = iso(ahora, true), fer = (datos.feriados || []).find(x => x.dia === f), son = 'Allá son ' + horaDicha(ms, true);
      const nueve = d => 'A las nueve de allá son ' + horaDicha(Date.UTC(p.a, p.m, p.d + d, 12)) + ' tuyas.';
      if (p.s === 0 || p.s === 6) return otra(son + ', pero es ' + SEMANA[p.s] + '. Mejor esperá al lunes.');
      if (fer) return otra(son + ', pero hoy es feriado en Argentina.');
      if (p.h < 9) return otra(son + ', es temprano. ' + nueve(0));
      if (p.h >= 18) return otra(son + ', ya es tarde. Mejor mañana. ' + nueve(1));
      if (p.h === 13) return otra(son + '. Se puede, aunque por ahí están almorzando.');
      return otra(son + '. Es buena hora, dale.');
    }
    function elegirItem(que, dicho, t0) {
      let l = buscar(dicho, datos);
      if (!l.length && !raices(dicho).length && datos.agenda.length === 1) l = datos.agenda.slice();      // «pasalo para mañana», y hay uno solo
      const pedido = { que, ...t0 };
      if (!l.length && !(que === 'mover' && t0.fecha === null && t0.hora === null)) { const c = buscar(dicho, { agenda: abiertas(datos).map(paraBuscar) }).map(a => a.x); if (c.length === 1) return sigue(cambiar([{ x: c[0], que: que === 'hecho' ? 'hecho' : 'dia', ...t0 }], datos, ahora, di)); if (c.length > 1 && c.length < 6) return mostrar(datos, di, c, '¿Cuál de estas? Decime el número.'); }
      if (!l.length) {
        if (/factur/.test(n) && facturas(datos)) return que === 'mover' ? preparar({ ...pedido, que: 'facturas' }) : otra('Las facturas todavía no están agendadas. Cuando las emitas en la app, la propuesta se va sola.');
        if (que === 'mover' && /\bcorr\w+/.test(n)) { const d = deLista(dicho, datos); if (d) return conLista(d.x, d.todos, t0, false); }      // «corré el jefe» no es mover
        return otra('No encontré eso en lo que tenés agendado.' + (datos.agenda.length ? ' Tenés ' + junta(datos.agenda.slice(0, 4).map(a => limpio(a.titulo))) + '.' : ''));
      }
      if (l.length > 1) return di('Tengo ' + l.length + ' parecidos: ' + junta(l.slice(0, 2).map(a => limpio(a.titulo) + ', ' + diaDicho(a.ms, ahora))) + '. ¿Cuál?', { tipo: 'cual', opciones: l.slice(0, 2), pedido });
      return preparar({ ...pedido, item: l[0] });
    }

    /** Arma la pregunta de sí o no. Nada se manda a Google sin pasar por acá. */
    function preparar(p) {
      const pedir = (pregunta, accion, listo, ped, voz, despues) => di(pregunta, { tipo: 'confirmar', pregunta, voz, accion, listo, despues, pedido: ped || p }, voz ? { voz } : null);
      if (p.que === 'anotar') return pedir('Anoto en tus pendientes: ' + p.titulo + '. ¿Está bien?', { f: 'pendiente', a: [p.titulo] }, 'Anotado. Lo vas a ver en la app de la PC.', null, '¿Lo anoto en tus pendientes? Fijate en pantalla si lo escribí bien.');
      if (p.item && !p.item.id) return otra('«' + limpio(p.item.titulo) + '» lo pusiste directo en Google Calendar, así que lo tenés que cambiar ahí.');
      if (p.que === 'hecho') return pedir('Marco como hecho: ' + limpio(p.item.titulo) + '. ¿Sí?', { f: 'mover', a: [p.item.id, 'hecho'] }, '¡Bien! Anotado como hecho.');
      if (p.rep && (p.que !== 'libre' || esRobot(p.titulo) || p.tuyo)) p = { ...p, rep: '', repNo: true };      // lo de la app ya lo propone ella cuando toca
      const pro = p.que === 'propuesta' ? propuestas(datos).find(x => x.clave === p.clave) : null;
      if (p.que === 'propuesta' && !pro) return otra('Eso ya no lo tengo para proponerte: ya está agendado o hecho.');
      const nombre = pro ? '«' + limpio(pro.titulo) + '»' : p.que === 'facturas' ? 'las facturas' : p.que === 'revision' ? 'la revisión de las facturas' : p.que === 'mover' ? '«' + limpio(p.item.titulo) + '»' : '«' + p.titulo + '»' + deQuien(datos, p.titulo);
      const prop = p.que === 'facturas' ? facturas(datos) : p.que === 'revision' ? revision(datos) : pro;
      if (p.que === 'facturas' && !prop) {
        const ya = buscar('facturas', datos);
        if (ya.length) return ya[0].id && (p.fecha || p.hora !== null) ? preparar({ ...p, que: 'mover', item: ya[0] }) : otra('Las facturas ya están agendadas para ' + diaDicho(ya[0].ms, ahora) + ' a ' + horaDicha(ya[0].ms) + '.');
        return otra('Ahora no tengo facturas para emitir.');
      }
      const robot = (prop && !pro) || (p.que === 'libre' && esRobot(p.titulo)), sinHora = p.hora === null || p.hora === undefined;
      const propia = p.que === 'libre' && !robot;             // no la hace un robot: hay que saber cuándo, qué tan importante es y quién
      if (propia) {
        if (!p.nota) { const k = s => norm(s).replace(/[^a-z0-9]+/g, ' ').trim(), l = abiertas(datos).filter(x => x.k === 'nota' && !diaDe(x) && k(x.t) === k(p.titulo)); if (l.length === 1) p = { ...p, nota: l[0].id, con: p.con || l[0].con, pri: p.pri === undefined && l[0].p ? String(l[0].p) : p.pri }; }      // ya estaba anotado: pasa de la lista a la agenda
        const no = noVa(p.con); p = { ...p, con: asignables(p.con || (p.tuyo ? 'yo' : '')) };
        const f = [...(p.fecha ? [] : ['dia']), ...(sinHora ? ['hora'] : []), ...(p.pri === undefined || p.pri === null ? ['pri'] : []), ...(p.con ? [] : ['con'])];
        if (f.length) {
          const l = [f[0] === 'dia' ? f[1] === 'hora' ? 'para qué día y a qué hora es' : 'para qué día es' : f[0] === 'hora' ? 'a qué hora' : '', f.includes('pri') ? 'qué prioridad le pongo' : '', f.includes('con') ? 'quién la hace' : ''].filter(Boolean), q = mayus(l[0]) + (l.length > 1 ? (l.length > 2 ? ', ' : ' y ') + l.slice(1).join(' y ') : ''), nota = no ? no + '. ' : '';
          const soloDia = f[0] === 'dia' && f[1] !== 'hora', cuando = p.fecha ? ' ' + diaDicho(armar(p.fecha, 12, 0, false), ahora) : '';      // el día que entendí, a la vista
          return di(nota + 'Para agendar ' + nombre + cuando + ': ¿' + q[0].toLowerCase() + q.slice(1) + '?', { tipo: 'completar', pregunta: '¿' + q + '?', falta: f, pedido: p }, { voz: nota + (soloDia ? '¿Para qué día te lo agendo?' : '¿' + q + '?') });
        }
      }
      if (robot && sinHora && !p.sinIdea) {                  // 🔌 si ese día la PC ya va a estar prendida, va a la misma hora; sin día, se lo propongo
        const pc = conPC(datos, ahora, p.titulo, prop && prop.maximo), igual = p.fecha && datos.agenda.find(a => !a.atrasado && esRobot(a.titulo) && a.ms > ahora.getTime() && dias(partes(new Date(a.ms)), p.fecha) === 0);
        if (igual) { const x = partes(new Date(igual.ms)); return preparar({ ...p, hora: x.h, mi: x.mi, ar: false }); }
        if (pc && !p.fecha) {
          const x = partes(new Date(pc.ms)), que = EL[p.titulo] ? EL[p.titulo] + deQuien(datos, p.titulo) : nombre, q = mayus(diaDicho(pc.ms, ahora)) + ' a ' + horaDicha(pc.ms) + ' ya vas a tener la PC prendida para ' + limpio(pc.titulo) + '. ¿Aprovecho y hago también ' + que + '?';
          return di(q, { tipo: 'confirmar', pregunta: q, accion: prop ? { f: 'responder', a: [prop.clave, 'agendar', pc.ms] } : { f: 'agendar', a: [conCliente(datos, p.titulo), pc.ms] }, listo: 'Listo, lo hago ese mismo día.',
            pedido: { ...p, sinIdea: true, fecha: { a: x.a, m: x.m, d: x.d }, hora: x.h, mi: x.mi, ar: false, ms: pc.ms }, otroDia: { ...p, sinIdea: true, fecha: null, hora: null } });
        }
      }
      if (!p.fecha && sinHora) return di('¿Para qué día ' + (p.que === 'mover' ? 'paso ' : 'agendo ') + nombre + '?', { tipo: 'dia', pedido: p }, p.que === 'libre' || pro ? { voz: '¿Para qué día te lo agendo?' } : null);
      let h = p.hora, mi = p.mi || 0, ar = p.ar, fecha = p.fecha;
      if (h === null || h === undefined) {                   // sin hora: la que tenía, o las nueve
        const v0 = p.que === 'mover' ? partes(new Date(p.item.ms)) : { h: 9, mi: 0 };
        h = v0.h; mi = v0.mi; ar = false;
        if (armar(fecha, h, mi, ar) <= ahora.getTime() && dias(fecha, partes(ahora)) === 0) {
          if (ahora.getHours() >= 21) return di('Para hoy ya es tarde. ¿Qué otro día?', { tipo: 'dia', pedido: { ...p, fecha: null, hora: null } });
          h = ahora.getHours() + 1; mi = 0;
        }
      }
      if (!fecha) {                                          // solo la hora: hoy si falta, si no mañana. Al mover, el día que tenía
        const b = p.que === 'mover' && p.item.ms > ahora.getTime() ? new Date(p.item.ms) : ahora; fecha = partes(b, ar);
        if (armar(fecha, h, mi, ar) <= ahora.getTime()) { const x = new Date(Date.UTC(fecha.a, fecha.m, fecha.d + 1)); fecha = { a: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; }
      }
      const ms = armar(fecha, h, mi, ar);
      if (ms <= ahora.getTime()) return di('Esa hora ya pasó. ¿Para cuándo ' + (p.que === 'mover' ? 'paso ' : 'agendo ') + nombre + '?', { tipo: 'dia', pedido: { ...p, fecha: null, hora: null } }, p.que === 'libre' ? { voz: 'Esa hora ya pasó. ¿Para cuándo te lo agendo?' } : null);
      if (pro && iso(new Date(ms), true) > pro.maximo) return di('Eso conviene hacerlo antes: te lo puedo agendar hasta ' + diaDicho(new Date(pro.maximo + 'T15:00:00Z').getTime(), ahora).replace(/^(?=lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo)/, 'el ') + '. ¿Qué día?', { tipo: 'dia', pedido: { ...p, fecha: null, hora: null } }, { voz: '¿Para qué día te lo agendo?' });
      if (prop && iso(new Date(ms), true) > prop.maximo) return di((p.que === 'revision' ? 'Tiene que ser antes' : 'Las facturas tienen que salir antes') + ': el último día es ' + diaDicho(new Date(prop.maximo + 'T15:00:00Z').getTime(), ahora) + '. ¿Qué día ' + (p.que === 'revision' ? 'la' : 'las') + ' agendo?', { tipo: 'dia', pedido: { ...p, fecha: null, hora: null } });
      const dd = diaDicho(ms, ahora), cuando = dd + (p.rep === 'año' && /^el /.test(dd) && !/ de /.test(dd) ? ' de ' + MESES[partes(new Date(ms)).m] : '') + ' a ' + horaDicha(ms) + (ar ? ', que son ' + horaDicha(ms, true) + ' en Argentina' : ''), ped = { ...p, fecha, hora: h, mi, ar, ms };
      const ojo = ((datos.feriados || []).some(x => x.dia === iso(new Date(ms), true)) ? ' Ojo que ese día es feriado en Argentina.' : '') + (p.repNo ? ' Va solo esta vez: las próximas te las propongo yo cuando toque.' : '')
        + (p.rep && p.repOtro ? ' Los otros días pedímelos aparte, de a uno.' : '') + (p.rep && p.repFin ? ' No sé ponerle un final: cuando no la quieras más, pedime que la borre.' : ''), cada = (p.rep ? ', y se repite ' + M('cada ' + p.rep) : propia ? ', una sola vez' : '') + (propia ? (p.pri ? ', prioridad ' + p.pri : ', sin prioridad') + ', ' + aCargo(p.con) : ''), tit = conCliente(datos, p.titulo || '').replace(/[|¦]/g, '/');
      if (p.que === 'mover') return pedir('Paso ' + nombre + ' para ' + cuando + '.' + ojo + ' ¿Sí?', { f: 'mover', a: [p.item.id, 'a', ms] }, 'Listo, ya lo pasé.', ped);
      if (pro) return pedir('Agendo ' + nombre + ', ' + cuando + '.' + ojo + ' ¿Sí?', { f: 'responder', a: [pro.clave, 'agendar', ms] }, 'Listo, ya está en tu calendario.', ped, 'Te lo agendo para ' + cuando + '.' + ojo + ' ¿Sí?');
      if (prop) return pedir((ojo ? ojo.trim() + ' ' : '') + '¿Agendo ' + nombre + ' para ' + cuando + '?', { f: 'responder', a: [prop.clave, 'agendar', ms] }, p.que === 'revision' ? 'Listo, la revisión ya está en tu calendario. Ese día te pido la llave.' : datos.conCara ? 'Listo, las facturas ya están en tu calendario. En unos minutos te muestro los importes, así me das la llave.' : 'Listo, las facturas ya están en tu calendario.', ped);
      return pedir('Agendo ' + nombre + ', ' + cuando + cada + '.' + ojo + (p.tuyo ? ' Es un recordatorio: lo hacés vos desde la app.' : '') + ' ¿Sí?', { f: 'agendar', a: [conRep(tit, p.rep), ms] }, p.rep ? 'Listo, ya está en tu calendario. Cuando la marques como hecha, te agendo la que sigue.' : p.titulo === VEP ? 'Listo, ya está en tu calendario. Ese día te pido la llave y lo genero yo.' : esSolo(p.titulo) ? 'Listo, ya está en tu calendario. Lo hago sola. Si ese día no prendés la PC, lo hago cuando la prendas.' : 'Listo, ya está en tu calendario.', ped, 'Te lo agendo para ' + cuando + cada + '.' + ojo + ' ¿Sí?', !propia ? undefined : [{ f: 'pendiente', a: ['CUADERNO|' + (p.nota ? 'pri|' + p.nota + '|' + p.pri + '¦con|' + p.nota + '|' + p.con + '¦agenda|' + p.nota : 'nueva|' + p.pri + '|' + p.con + '|' + sinRep(conRep(tit, p.rep)).trim())] }]);
    }
  }
  return { PUNTO, plazosDia, conRep, repDe, plazosDe, diaDe, ddmm, plazo, sinDia, gasto, usd, cuaderno, abiertas, repartida, porRepartir, numeradas, renglon, AVATAR, GENTE, ASIGNA, enLista, quienes, nombrar, aCargo, contestaron, conClaude, paraClaude, propuestas, hace, quienHace, noEsTuya, deContadores, delVigia, loQueFalta, diceContador, puedeCorrer, delContador, sinM, localIso, enlaceDe, cuantoDicho, SIN_CLIENTE, conPC, esVep, pideLlave, directo, deIA, mejor, entender, empezar, limpiar, norm, tiempo, horaDicha, diaDicho };
})();
if (typeof module !== 'undefined') module.exports = Isa;
