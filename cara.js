'use strict';
/* 🔑 La llave con la cara (Pablo, 25/12/2026). Con la cara, el dispositivo firma QUÉ se aprueba y entrega un secreto (WebAuthn PRF) que abre,
   en la PC, una copia cerrada de la clave. Las dos cosas viajan en un sobre que solo la PC puede abrir: Google lo pasa sin poder leerlo.
   Ninguna clave tuya pasa por acá, y el secreto no se guarda: el dispositivo lo vuelve a dar cada vez que te reconoce. */
const Cara = (() => {
  const LUGAR = 'cara', SAL = new TextEncoder().encode('daniela-llave-v1');
  const azar = n => crypto.getRandomValues(new Uint8Array(n)), utf = s => new TextEncoder().encode(s);
  const aTexto = b => btoa(String.fromCharCode(...new Uint8Array(b))), deTexto = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  const guardada = () => { try { return JSON.parse(localStorage.getItem(LUGAR)); } catch (e) { return null; } };
  const guardar = x => localStorage.setItem(LUGAR, JSON.stringify(x));
  const motivo = x => x.name === 'NotAllowedError' ? 'se canceló o tardó demasiado' : x.message;
  const puede = () => !!(window.PublicKeyCredential && navigator.credentials && crypto.subtle);

  /** Una sola vez: crea la llave de acceso en el dispositivo. */
  async function crear() {
    const c = await navigator.credentials.create({ publicKey: {
      challenge: azar(32), rp: { name: 'Daniela' }, user: { id: azar(16), name: 'Daniela', displayName: 'Daniela' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }, extensions: { prf: {} } } });
    guardar({ id: aTexto(c.rawId), publica: aTexto(c.response.getPublicKey()) });
  }
  /** El identificador corto con que la PC conoce a este dispositivo. */
  async function mio() {
    const g = guardada();
    if (g && !g.corto) { g.corto = aTexto(await sha(deTexto(g.id))).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 16); guardar(g); }
    return g;
  }
  /** Mira la cara: firma el texto y entrega el secreto. */
  async function firmar(texto) {
    const g = guardada(), c = await navigator.credentials.get({ publicKey: {
      challenge: await sha(utf(texto)), allowCredentials: [{ type: 'public-key', id: deTexto(g.id) }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: SAL } } } } });
    const e = c.getClientExtensionResults(), k = e.prf && e.prf.results && e.prf.results.first, r = c.response;
    if (!k) throw new Error('el dispositivo te reconoció, pero no entregó el secreto');
    return { texto, cid: g.id, ad: aTexto(r.authenticatorData), cd: aTexto(r.clientDataJSON), sig: aTexto(r.signature), k: aTexto(k) };
  }
  /** Cierra algo para que lo abra solo la PC (P-256 + HKDF + AES-GCM). */
  async function sobre(pub, contenido) {
    const para = utf('daniela-sobre-v1'), P = { name: 'ECDH', namedCurve: 'P-256' }, yo = await crypto.subtle.generateKey(P, true, ['deriveBits']);
    const s = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', deTexto(pub), P, false, []) }, yo.privateKey, 256);
    const k = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: para }, await crypto.subtle.importKey('raw', s, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const n = azar(12), d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: para }, k, utf(JSON.stringify(contenido)));
    return JSON.stringify({ e: aTexto(await crypto.subtle.exportKey('raw', yo.publicKey)), n: aTexto(n), d: aTexto(d) });
  }
  /** El número que tiene que ser igual en la PC: así se sabe que nadie se metió en el medio. */
  async function codigo() {
    const g = guardada(), h = (await sha(utf('daniela|' + g.pub + '|' + g.publica))).slice(0, 8);
    return String(h.reduce((n, x) => n * 256n + BigInt(x), 0n) % 1000000000000n).padStart(12, '0').replace(/(\d{4})(?=\d)/g, '$1 ');
  }
  async function activar(datos) {
    const g = await mio(), pub = datos.cara.pub, s = await firmar(JSON.stringify({ t: 'alta', pub, azar: aTexto(azar(16)) }));
    const x = await sobre(pub, { ...s, publica: g.publica });
    guardar({ id: g.id, publica: g.publica, corto: g.corto, pub });
    return x;
  }
  /** Con la PC que conocés. Si la PC cambió de llave, no se le manda nada hasta activarla de nuevo. */
  const estado = datos => {
    const g = guardada(), c = datos && datos.cara;
    return !g || !g.publica ? 'nada' : !c || !g.pub || c.pub !== g.pub ? 'creada' : (c.activos || []).includes(g.corto) ? 'activa' : 'esperando';
  };
  /** La llave para UNA cosa agendada: ese día, a esa hora y con esos importes. */
  async function dar(datos, a) {
    if (estado(datos) !== 'activa') throw new Error('primero activala en ⚙️');
    const ar = new Date(a.ms - 3 * 36e5).toISOString();                                  // la agenda de la PC está en hora argentina
    return sobre(guardada().pub, await firmar(JSON.stringify({ t: 'llave', agenda: a.id, titulo: a.titulo, fecha: ar.slice(0, 10), hora: ar.slice(11, 16), firma: (a.llave && a.llave.firma) || '', azar: aTexto(azar(16)) })));
  }
  const olvidar = () => { const g = guardada(); if (g) guardar({ id: g.id, publica: g.publica, corto: g.corto }); };
  mio();
  return { puede, crear, mio, activar, codigo, estado, dar, olvidar, motivo };
})();
