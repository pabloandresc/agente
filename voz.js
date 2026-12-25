// 🔊 La voz de Daniela. El iPhone no la inventa: reproduce trozos ya grabados y los pega en una sola frase.
//   voz/fijas.*       lo que dice siempre (saludos, horas, días): viene con la app
//   caja «voz»        lo tuyo (nombres, tareas, importes): lo graba tu PC y llega por tu Google. No pasa por GitHub
// Voz: Piper es_AR-daniela-high, de larcanio, sobre datos de OpenSLR 61 (CC BY-SA 4.0).
const Voz = (() => {
  const HZ = 22050;
  const HORA = '(?<!\\p{L})(?:[Aa] |son )?(?:la 1|las \\d{1,2}(?! factura))(?!\\d)(?: y (?:media|cuarto|45)(?!\\d)| y \\d{1,2})?(?: de la (?:madrugada|mañana|tarde|noche)| del mediodía)';
  const DIA = '(?:para |[Dd]esde )?[Ee]l (?:domingo|lunes|martes|miércoles|jueves|viernes|sábado) \\d{1,2}(?: de (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))?';
  const CORTES = new RegExp('(' + HORA + '|' + DIA + ')', 'u');
  /** La frase como la diría una persona: sin comillas y sin comas que corten un saludo. */
  const hablado = t => t.replace(/[«»]/g, '').replace(/(\p{L}), Pablo\b/gu, '$1 Pablo').replace(/\bPablo, (?=\p{Ll}|¿)/gu, 'Pablo ').replace(/\bPablo\. Decime\b/g, 'Pablo, decime').replace(/^Dale, /, 'Dale ').replace(/^Listo, /, 'Listo ');
  const clase = p => /[?]/.test(p) ? '?' : /[!]/.test(p) ? '!' : /[.…]/.test(p) ? '.' : ',';
  /** La hora y el día en partes que se repiten: «a las 4 y 37 de la tarde» no se graba entera. */
  function partir(x) {
    let m = /^(.*(?:la 1|las \d{1,2})) (y \d{1,2}) (de la \S+|del mediodía)$/.exec(x);
    if (m && m[2] !== 'y 45') return [m[1], m[2], m[3]];
    m = /^(.* \d{1,2}) (de \p{L}+)$/u.exec(x);
    return m && !/^(?:a |son )?las? /.test(x) ? [m[1], m[2]] : [x];
  }
  /** «voz» → [{k: clave del trozo, mio: si es tuyo, p: el signo con que termina}] */
  function trozos(voz) {
    const l = [];
    const poner = (t, p, mio) => { t = t.replace(/[¿¡:;,.…!?]+/g, ' ').replace(/\s+/g, ' ').trim(); if (/[\p{L}\d]/u.test(t)) l.push({ k: t.toLowerCase() + p, mio, p }); else if (l.length && p !== ',') l[l.length - 1].p = p; };
    const final = c => (/^\s*[)»]*([:;,.…!?])/.exec(c) || [])[1];
    const s = hablado(voz).split('\u2060');
    s.forEach((x, i) => {
      if (i % 2) { const q = final(s[i + 1] || ''), k = x.replace(/\s+/g, ' ').trim(); if (k) l.push({ k: k.toLowerCase() + (q || i + 2 >= s.length && !(s[i + 1] || '').trim() ? clase(q || '.') : ','), mio: true, p: q ? clase(q) : '' }); return; }
      const c = i ? x.replace(/^\s*[:;,.…!?]+/, '') : x;
      (c.match(/[^:;,.…!?]*(?:[:;,.…!?]+|$)/g) || []).filter(Boolean).forEach(f => {       // hasta cada signo
        const q = /[:;,.…!?]+$/.exec(f), cuerpo = q ? f.slice(0, q.index) : f, partes = cuerpo.split(CORTES).flatMap(y => new RegExp('^(?:' + CORTES.source + ')$', 'u').test(y) ? partir(y) : [y]).filter(y => /[\p{L}\d]/u.test(y));
        partes.forEach((y, j) => { const ult = j === partes.length - 1; poner(y, ult && q ? clase(q[0]) : ',', false); l[l.length - 1].p = ult && q ? clase(q[0]) : ''; });
      });
    });
    return l;
  }
  // ---------------------------------------------------------------- sonido (ADPCM IMA de 4 bits: 11 KB por segundo)
  const PASO = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], SALTO = [-1, -1, -1, -1, 2, 4, 6, 8];
  function abrir(b) {
    const s = new Int16Array(b.length * 2); let v = 0, i = 0;
    for (let k = 0; k < s.length; k++) {
      const c = k & 1 ? b[k >> 1] >> 4 : b[k >> 1] & 15, p = PASO[i]; let d = p >> 3;
      if (c & 4) d += p; if (c & 2) d += p >> 1; if (c & 1) d += p >> 2;
      v = Math.max(-32768, Math.min(32767, c & 8 ? v - d : v + d)); i = Math.max(0, Math.min(88, i + SALTO[c & 7])); s[k] = v;
    }
    return s;
  }
  const PAUSA = { '': 0.015, ',': 0.13, '.': 0.3, '?': 0.32, '!': 0.28 };
  /** Pega los trozos en un WAV. */
  function wav(l) {
    const p = l.map(x => ({ s: abrir(x.b), z: Math.round(PAUSA[x.p] * HZ) })), n = p.reduce((a, x) => a + x.s.length + x.z, 0) + 2000, d = new DataView(new ArrayBuffer(44 + n * 2));
    const txt = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    txt(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); txt(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, HZ, true); d.setUint32(28, HZ * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); txt(36, 'data'); d.setUint32(40, n * 2, true);
    const o = new Int16Array(d.buffer, 44); let i = 0; p.forEach(x => { o.set(x.s, i); i += x.s.length + x.z; });
    return new Blob([d.buffer], { type: 'audio/wav' });
  }
  return { trozos, wav, abrir, hablado, HZ };
})();
if (typeof module !== 'undefined') module.exports = Voz;
