/* =========================================================
   AREA MAESTRO — pubblicazione autonoma su GitHub (nessun server)
   - maestro.enc.json: token GitHub + chiave delle lezioni, cifrati con la
     password del maestro (diversa da quella degli allievi).
   - Ogni salvataggio crea un commit sul repository: GitHub Pages
     aggiorna il sito in circa un minuto.
   ========================================================= */
(() => {
  const REPO = 'd1gga1/italiatangsoodo';
  const BRANCH = 'main';
  const API = `https://api.github.com/repos/${REPO}`;
  const MAESTRO_USER = 'maestro';
  const MAX_MB = 95;
  const SESSION = 'tsd_maestro_session';

  const $ = (s, c = document) => c.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CATS = ['Hand technique', 'Kicking technique', 'Self defense', 'Hyung (forme)', 'Armi', 'Teoria & terminologia', 'Preparazione esami', 'Generale'];
  const BELTS = [['Tutte','#8d857a'],['Bianca','#f3f0e8'],['Gialla','#f2c230'],['Arancione','#f07b1d'],['Verde','#2e9b4f'],['Blu','#2156c4'],['Marrone','#6b3e1e'],['Viola','#6a2c91'],['Rossa','#c8102e'],['Rossa I','#c8102e'],['Cho Dan Bo','#1d1d1f'],['Nera','#141414']];
  const VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v'];

  // stato
  const S = {
    cfg: null,        // { token, areaKey, areaSalt }
    mkey: null, msalt: null, // chiave del maestro (per ri-cifrare la configurazione)
    akey: null,       // CryptoKey delle lezioni
    lessons: [], hadExtra: false,
    edit: null, newFile: null, removeFile: false,
  };

  $('#f-cat').innerHTML = CATS.map((c) => `<option>${esc(c)}</option>`).join('');
  $('#f-belt').innerHTML = BELTS.map(([b]) => `<option value="${esc(b)}">${b === 'Tutte' ? 'Tutte le cinture' : esc(b)}</option>`).join('');

  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 4500); };
  const show = (id) => ['loginView', 'setupView', 'mainView'].forEach((v) => { $('#' + v).hidden = v !== id; });
  const busy = (on, title, msg) => {
    $('#busy').hidden = !on; if (!on) return;
    if (title) $('#busyTitle').textContent = title;
    $('#busyMsg').textContent = msg || 'Attendi, non chiudere la pagina.';
    $('#busyBar').style.width = '0%';
  };
  const bar = (p) => { $('#busyBar').style.width = Math.round(p * 100) + '%'; };
  let working = false;
  addEventListener('beforeunload', (e) => { if (working) { e.preventDefault(); e.returnValue = ''; } });

  const sess = {
    get: () => { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch { return null; } },
    set: (v) => { try { sessionStorage.setItem(SESSION, JSON.stringify(v)); } catch {} },
    del: () => { try { sessionStorage.removeItem(SESSION); } catch {} },
  };

  /* ---------------- GitHub ---------------- */
  async function gh(path, opts = {}, token = S.cfg && S.cfg.token) {
    const r = await fetch(API + path, {
      ...opts,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + token,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {}),
      },
      cache: 'no-store',
    });
    if (!r.ok) {
      let msg = ''; try { msg = (await r.json()).message || ''; } catch {}
      const e = new Error(ghError(r.status, msg)); e.status = r.status; throw e;
    }
    return r.status === 204 ? null : r.json();
  }
  function ghError(status, msg) {
    if (status === 401) return 'Il token GitHub non è valido o è scaduto. Aggiornalo nelle Impostazioni.';
    if (status === 403) return 'Il token GitHub non ha il permesso di scrivere sul sito (serve Contents: Read and write).';
    if (status === 404) return 'Non trovato su GitHub.';
    if (status === 413) return 'File troppo grande per GitHub.';
    return 'Errore GitHub ' + status + (msg ? ': ' + msg : '');
  }
  // legge un file dal repository (versione più aggiornata, non quella in cache del sito)
  async function ghJson(path) {
    try {
      const r = await gh(`/contents/${path}?ref=${BRANCH}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
      return r;
    } catch (e) { if (e.status === 404) return null; throw e; }
  }
  async function ghExists(path) {
    try { await gh(`/contents/${path}?ref=${BRANCH}`); return true; } catch (e) { if (e.status === 404) return false; throw e; }
  }
  // carica un file binario come blob, con avanzamento
  function uploadBlob(file, onProgress) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Impossibile leggere il file.'));
      fr.onload = () => {
        const b64 = String(fr.result).split(',')[1] || '';
        const xhr = new XMLHttpRequest();
        xhr.open('POST', API + '/git/blobs');
        xhr.setRequestHeader('Accept', 'application/vnd.github+json');
        xhr.setRequestHeader('Authorization', 'Bearer ' + S.cfg.token);
        xhr.setRequestHeader('X-GitHub-Api-Version', '2022-11-28');
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
        xhr.onerror = () => reject(new Error('Connessione interrotta durante il caricamento. Riprova.'));
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) { try { resolve(JSON.parse(xhr.responseText).sha); } catch { reject(new Error('Risposta di GitHub non valida.')); } }
          else { let m = ''; try { m = JSON.parse(xhr.responseText).message; } catch {} reject(new Error(ghError(xhr.status, m))); }
        };
        xhr.send(JSON.stringify({ content: b64, encoding: 'base64' }));
      };
      fr.readAsDataURL(file);
    });
  }
  // un solo commit con tutte le modifiche. entries: {path, content} | {path, sha} | {path, del:true}
  async function commit(entries, message) {
    const tree = entries.map((e) => e.del
      ? { path: e.path, mode: '100644', type: 'blob', sha: null }
      : e.sha ? { path: e.path, mode: '100644', type: 'blob', sha: e.sha }
      : { path: e.path, mode: '100644', type: 'blob', content: e.content });
    for (let attempt = 0; attempt < 3; attempt++) {
      const ref = await gh(`/git/ref/heads/${BRANCH}`);
      const head = await gh(`/git/commits/${ref.object.sha}`);
      const t = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
      const c = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: t.sha, parents: [ref.object.sha] }) });
      try { await gh(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) }); return; }
      catch (e) { if (e.status !== 422 || attempt === 2) throw e; } // qualcun altro ha appena pubblicato: riprova
    }
  }

  /* ---------------- dati ---------------- */
  async function encMaestro(cfg) { return JSON.stringify(await TSDCrypto.encryptWith(S.mkey, S.msalt, cfg)); }
  async function encLessons() { return JSON.stringify(await TSDCrypto.encryptWith(S.akey, S.cfg.areaSalt, { lessons: S.lessons })); }

  async function loadLessons() {
    const file = await ghJson('area/lezioni.enc.json');
    if (!file) throw new Error('File delle lezioni non trovato sul sito.');
    if (file.salt !== S.cfg.areaSalt) throw new Error('Le credenziali degli allievi sono state cambiate fuori da questa pagina. Rifai la prima configurazione.');
    S.akey = await TSDCrypto.importKey(S.cfg.areaKey);
    const data = await TSDCrypto.decryptWith(S.akey, file);
    S.lessons = data.lessons || [];
    const extra = await ghJson('area/lezioni-extra.json');
    const ex = (extra && extra.lessons) || [];
    S.hadExtra = ex.length > 0;
    const ids = new Set(S.lessons.map((l) => l.id));
    ex.forEach((l) => { if (!ids.has(l.id)) S.lessons.push(l); });
  }
  // pubblica le lezioni (+ file nuovi / da eliminare) in un unico commit
  async function publishLessons(message, extraEntries = []) {
    const entries = [{ path: 'area/lezioni.enc.json', content: await encLessons() }, ...extraEntries];
    if (S.hadExtra) entries.push({ path: 'area/lezioni-extra.json', content: '{\n  "lessons": []\n}\n' });
    await commit(entries, message);
    S.hadExtra = false;
  }
  // file del sito non più usati da nessuna lezione → da eliminare
  async function orphanDeletes(urls) {
    const out = [];
    for (const u of new Set(urls)) {
      if (!u || !/^file\//.test(u)) continue;
      if (S.lessons.some((l) => l.file && l.file.url === u)) continue;
      if (await ghExists('area/' + u)) out.push({ path: 'area/' + u, del: true });
    }
    return out;
  }

  /* ---------------- accesso ---------------- */
  // se il token è scaduto si entra lo stesso, ma si vede solo il modulo per aggiornarlo
  function lockForToken(on) {
    [$('#lForm').closest('.box'), $('#items').closest('.box'), $('#pForm'), $('#mpForm')].forEach((el) => { el.hidden = on; });
    $('#tkForm .form-error').textContent = on ? 'Il token GitHub è scaduto o non valido: incollane uno nuovo per continuare.' : '';
    if (on) $('#tk').focus();
  }
  async function enter(cfg, mkey, msalt) {
    S.cfg = cfg; S.mkey = mkey; S.msalt = msalt;
    sess.set({ k: await TSDCrypto.exportKey(mkey) });
    try { await loadLessons(); }
    catch (e) { if (e.status === 401 || e.status === 403) { show('mainView'); lockForToken(true); return; } throw e; }
    show('mainView'); lockForToken(false); render();
  }
  async function fetchMaestroFile() {
    const r = await fetch('maestro.enc.json?t=' + Date.now(), { cache: 'no-store' });
    return r.ok ? r.json() : null;
  }
  async function boot() {
    if (location.protocol === 'file:') { show('loginView'); $('#mLogin .form-error').textContent = 'Apri questa pagina dal sito online.'; return; }
    const mf = await fetchMaestroFile().catch(() => null);
    if (!mf) { show('setupView'); return; }
    const s = sess.get();
    if (s && s.k) {
      try {
        const mkey = await TSDCrypto.importKey(s.k);
        const cfg = await TSDCrypto.decryptWith(mkey, mf);
        await enter(cfg, mkey, mf.salt); return;
      } catch { sess.del(); }
    }
    show('loginView');
  }
  $('#mLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', e.target), btn = $('button', e.target); err.textContent = ''; btn.disabled = true;
    try {
      const mf = await fetchMaestroFile();
      if (!mf) { show('setupView'); return; }
      let r;
      try { r = await TSDCrypto.openFile(MAESTRO_USER, $('#m-pass').value, mf); }
      catch { throw new Error('Password non corretta.'); }
      $('#m-pass').value = '';
      await enter(r.data, r.key, r.salt);
    } catch (ex) { err.textContent = ex.message; }
    finally { btn.disabled = false; }
  });
  $('#logout').addEventListener('click', () => { sess.del(); location.reload(); });

  /* ---------------- prima configurazione ---------------- */
  $('#setupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', e.target), btn = $('button[type=submit]', e.target); err.textContent = '';
    const token = $('#s-token').value.trim(), p1 = $('#s-mpass').value, p2 = $('#s-mpass2').value;
    if (p1 !== p2) { err.textContent = 'Le due password del maestro non coincidono.'; return; }
    if (p1 === $('#s-apass').value) { err.textContent = 'La password del maestro deve essere diversa da quella degli allievi.'; return; }
    btn.disabled = true; working = true;
    try {
      const repo = await gh('', {}, token).catch((ex) => { throw new Error(ex.status === 404 ? 'Il token non vede il repository italiatangsoodo: controlla “Repository access”.' : ex.message); });
      if (repo.permissions && !repo.permissions.push) throw new Error('Il token non ha il permesso di scrittura (Contents: Read and write).');
      S.cfg = { token };
      const lf = await ghJson('area/lezioni.enc.json');
      if (!lf) throw new Error('File delle lezioni non trovato sul sito.');
      let a;
      try { a = await TSDCrypto.openFile($('#s-auser').value, $('#s-apass').value, lf); }
      catch { throw new Error('Nome utente o password degli allievi non corretti.'); }
      const cfg = { token, areaKey: await TSDCrypto.exportKey(a.key), areaSalt: lf.salt };
      const m = await TSDCrypto.create(MAESTRO_USER, p1, cfg);
      await commit([{ path: 'area/maestro.enc.json', content: JSON.stringify(m.file) }], 'Area maestro: configurazione');
      e.target.reset();
      await enter(cfg, m.key, m.salt);
      toast('Configurazione salvata. Da ora il maestro entra con la sua password.');
    } catch (ex) { err.textContent = ex.message; S.cfg = null; }
    finally { btn.disabled = false; working = false; }
  });

  /* ---------------- elenco ---------------- */
  function render() {
    $('#count').textContent = S.lessons.length;
    const list = S.lessons.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    $('#items').innerHTML = list.length ? list.map((l) => {
      const f = l.file && l.file.url;
      const isVid = f && VIDEO_EXT.includes(f.split('.').pop().toLowerCase());
      return `
      <div class="item" style="--belt:${(BELTS.find((b) => b[0] === l.belt) || BELTS[0])[1]}"><i></i>
        <div class="grow"><b>${esc(l.title)}</b><small>${esc(l.category)} · ${l.belt === 'Tutte' ? 'tutte le cinture' : 'cintura ' + esc(l.belt)}${l.videoUrl ? ' · 🎬 link video' : ''}${f ? (isVid ? ' · 🎬 video caricato' : ' · 📄 ' + esc(l.file.name || f)) : ''}</small></div>
        <button class="chip chip--ghost" data-edit="${esc(l.id)}">Modifica</button>
        <button class="chip chip--ghost" data-del="${esc(l.id)}">Elimina</button>
      </div>`;
    }).join('') : '<p class="muted">Nessuna lezione. Aggiungi la prima qui sopra.</p>';
  }
  $('#items').addEventListener('click', async (e) => {
    const d = e.target.closest('[data-del]'), m = e.target.closest('[data-edit]');
    if (d) {
      const l = S.lessons.find((x) => x.id === d.dataset.del);
      if (!l || !confirm(`Eliminare “${l.title}” dal sito?`)) return;
      const before = S.lessons;
      S.lessons = S.lessons.filter((x) => x !== l);
      working = true; busy(true, 'Eliminazione…'); bar(.3);
      try {
        const dels = await orphanDeletes([l.file && l.file.url]);
        bar(.6);
        await publishLessons('Area maestro: eliminata “' + l.title + '”', dels);
        bar(1); toast('Lezione eliminata. Il sito si aggiorna in circa un minuto.');
        if (S.edit === l.id) resetForm();
      } catch (ex) { S.lessons = before; alert(ex.message); }
      finally { busy(false); working = false; render(); }
    }
    if (m) {
      const l = S.lessons.find((x) => x.id === m.dataset.edit); if (!l) return;
      resetForm(); S.edit = l.id;
      if (l.category && !CATS.includes(l.category) && ![...$('#f-cat').options].some((o) => o.value === l.category)) $('#f-cat').insertAdjacentHTML('beforeend', `<option>${esc(l.category)}</option>`);
      $('#f-title').value = l.title || ''; $('#f-cat').value = l.category; $('#f-belt').value = l.belt; $('#f-desc').value = l.description || '';
      $('#f-video').value = l.videoUrl || '';
      showCur();
      $('#formTitle').textContent = 'Modifica lezione'; $('#submitLbl').textContent = 'Salva e pubblica'; $('#cancelEdit').hidden = false;
      scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  /* ---------------- modulo lezione ---------------- */
  const editing = () => S.edit && S.lessons.find((l) => l.id === S.edit);
  function showCur() {
    const l = editing();
    let name = '';
    if (S.newFile) name = '📎 ' + S.newFile.name + ' (' + (S.newFile.size / 1048576).toFixed(1) + ' MB) — verrà caricato';
    else if (l && l.file && !S.removeFile) name = '📎 File attuale: ' + (l.file.name || l.file.url);
    $('#curName').textContent = name; $('#curFile').hidden = !name;
    $('#dropLbl').textContent = name ? 'Sostituisci con un altro file' : '＋ Carica un video, una foto o un PDF';
  }
  function pickFile(f) {
    const err = $('#lForm .form-error'); err.textContent = '';
    if (!f) return;
    if (f.size > MAX_MB * 1048576) { err.textContent = `Il file pesa ${(f.size / 1048576).toFixed(0)} MB: il massimo è ${MAX_MB} MB. Per video lunghi usa un link YouTube “Non in elenco”.`; $('#f-upload').value = ''; return; }
    S.newFile = f; S.removeFile = false; showCur();
  }
  $('#f-upload').addEventListener('change', (e) => pickFile(e.target.files[0]));
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => pickFile(e.dataTransfer.files[0]));
  $('#rmFile').addEventListener('click', () => { S.newFile = null; S.removeFile = true; $('#f-upload').value = ''; showCur(); });

  function resetForm() {
    $('#lForm').reset(); S.edit = null; S.newFile = null; S.removeFile = false;
    $('#formTitle').textContent = 'Nuova lezione'; $('#submitLbl').textContent = 'Pubblica lezione'; $('#cancelEdit').hidden = true;
    $('#lForm .form-error').textContent = ''; showCur();
  }
  $('#cancelEdit').addEventListener('click', resetForm);

  const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'file';
  const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

  $('#lForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', e.target); err.textContent = '';
    const video = $('#f-video').value.trim();
    if (video && !/^https?:\/\//i.test(video)) { err.textContent = 'Il link video deve iniziare con https://'; return; }
    const title = $('#f-title').value.trim();
    const old = editing();
    const oldFile = old && old.file ? old.file : null;
    let file = oldFile;
    if (S.removeFile) file = null;

    const before = S.lessons.map((l) => ({ ...l }));
    working = true; busy(true, S.newFile ? 'Caricamento…' : 'Pubblicazione…');
    try {
      const entries = [];
      if (S.newFile) {
        const ext = (S.newFile.name.split('.').pop() || 'bin').toLowerCase();
        const name = `${slug(title)}-${stamp()}.${ext}`;
        $('#busyMsg').textContent = `Carico ${S.newFile.name}… non chiudere la pagina.`;
        const sha = await uploadBlob(S.newFile, (p) => bar(p * .9));
        entries.push({ path: 'area/file/' + name, sha });
        file = { url: 'file/' + name, name: S.newFile.name };
      }
      $('#busyMsg').textContent = 'Pubblico sul sito…'; bar(.93);
      const data = { title, category: $('#f-cat').value, belt: $('#f-belt').value, description: $('#f-desc').value.trim(), videoUrl: video, file };
      if (old) Object.assign(old, data);
      else S.lessons.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), createdAt: Date.now(), ...data });
      if (oldFile && (!file || file.url !== oldFile.url)) entries.push(...await orphanDeletes([oldFile.url]));
      await publishLessons((old ? 'Area maestro: modificata “' : 'Area maestro: nuova lezione “') + title + '”', entries);
      bar(1);
      toast(old ? 'Modifiche pubblicate. Online tra circa un minuto.' : 'Lezione pubblicata! Online tra circa un minuto.');
      resetForm();
    } catch (ex) { S.lessons = before; err.textContent = ex.message; }
    finally { busy(false); working = false; render(); }
  });

  /* ---------------- impostazioni ---------------- */
  $('#pForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', e.target); err.textContent = '';
    if (!confirm('Cambiare le credenziali degli allievi? Dovrai comunicare le nuove a tutti.')) return;
    working = true; busy(true, 'Cambio credenziali…'); bar(.3);
    const prev = { akey: S.akey, cfg: S.cfg };
    try {
      const r = await TSDCrypto.create($('#p-user').value, $('#p-pass').value, { lessons: S.lessons });
      const cfg = { ...S.cfg, areaKey: await TSDCrypto.exportKey(r.key), areaSalt: r.salt };
      const entries = [
        { path: 'area/lezioni.enc.json', content: JSON.stringify(r.file) },
        { path: 'area/maestro.enc.json', content: await encMaestro(cfg) },
      ];
      if (S.hadExtra) entries.push({ path: 'area/lezioni-extra.json', content: '{\n  "lessons": []\n}\n' });
      bar(.6);
      await commit(entries, 'Area maestro: nuove credenziali allievi');
      S.cfg = cfg; S.akey = r.key; S.hadExtra = false;
      e.target.reset(); bar(1); toast('Credenziali allievi cambiate. Attive tra circa un minuto.');
    } catch (ex) { S.akey = prev.akey; S.cfg = prev.cfg; err.textContent = ex.message; }
    finally { busy(false); working = false; }
  });
  $('#mpForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', e.target); err.textContent = '';
    if ($('#mp-1').value !== $('#mp-2').value) { err.textContent = 'Le due password non coincidono.'; return; }
    working = true; busy(true, 'Cambio password…'); bar(.4);
    try {
      const m = await TSDCrypto.create(MAESTRO_USER, $('#mp-1').value, S.cfg);
      await commit([{ path: 'area/maestro.enc.json', content: JSON.stringify(m.file) }], 'Area maestro: nuova password maestro');
      S.mkey = m.key; S.msalt = m.salt; sess.set({ k: await TSDCrypto.exportKey(m.key) });
      e.target.reset(); bar(1); toast('Password del maestro cambiata.');
    } catch (ex) { err.textContent = ex.message; }
    finally { busy(false); working = false; }
  });
  $('#tkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('.form-error', e.target); err.textContent = '';
    const token = $('#tk').value.trim();
    working = true; busy(true, 'Aggiorno il token…'); bar(.4);
    try {
      const repo = await gh('', {}, token);
      if (repo.permissions && !repo.permissions.push) throw new Error('Il token non ha il permesso di scrittura.');
      const prev = S.cfg, cfg = { ...S.cfg, token };
      S.cfg = cfg;
      try { await commit([{ path: 'area/maestro.enc.json', content: await encMaestro(cfg) }], 'Area maestro: token aggiornato'); }
      catch (ex) { S.cfg = prev; throw ex; }
      e.target.reset(); bar(1);
      await loadLessons(); lockForToken(false); render();
      toast('Token aggiornato.');
    } catch (ex) { err.textContent = ex.message; }
    finally { busy(false); working = false; }
  });

  boot();
})();
