/* =========================================================
   AREA ALLIEVI — cifratura lato browser (nessun server)
   Le lezioni sono salvate in lezioni.enc.json cifrate con AES-GCM.
   La chiave si ricava da nome utente + password (PBKDF2-SHA256):
   la password non è scritta da nessuna parte.
   ========================================================= */
(() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const ITER = 250000;
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function deriveKey(user, pass, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(user.trim().toLowerCase() + '\u0000' + pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  async function exportKey(key) { return b64(await crypto.subtle.exportKey('raw', key)); }
  async function importKey(raw) { return crypto.subtle.importKey('raw', unb64(raw), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']); }

  async function decryptWith(key, file) {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.data));
    return JSON.parse(dec.decode(plain));
  }
  async function encryptWith(key, salt, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return { v: 1, salt: typeof salt === 'string' ? salt : b64(salt), iv: b64(iv), data: b64(data) };
  }
  async function fetchFile() {
    const r = await fetch('lezioni.enc.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('File delle lezioni non trovato.');
    return r.json();
  }
  // login: ritorna { key, salt, data } oppure lancia errore
  async function open(user, pass) {
    const file = await fetchFile();
    const key = await deriveKey(user, pass, unb64(file.salt));
    try { return { key, salt: file.salt, data: await decryptWith(key, file) }; }
    catch { throw new Error('Nome utente o password non corretti.'); }
  }
  async function openWithKey(rawKey) {
    const file = await fetchFile();
    const key = await importKey(rawKey);
    return { key, salt: file.salt, data: await decryptWith(key, file) };
  }
  // nuovo file con nuove credenziali (cambio password)
  async function create(user, pass, obj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(user, pass, salt);
    return { key, salt: b64(salt), file: await encryptWith(key, salt, obj) };
  }
  // apre un file cifrato qualsiasi (già scaricato) con nome utente + password
  async function openFile(user, pass, file) {
    const key = await deriveKey(user, pass, unb64(file.salt));
    return { key, salt: file.salt, data: await decryptWith(key, file) };
  }
  window.TSDCrypto = { open, openWithKey, exportKey, importKey, encryptWith, decryptWith, create, openFile, fetchFile };
})();
