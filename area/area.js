/* =========================================================
   AREA ALLIEVI — client (statico, senza server)
   ========================================================= */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const gsap = window.gsap;
  const touch = matchMedia('(hover: none)').matches;
  const KEY_STORE = 'tsd_area_key';

  const CATEGORIES = ['Hand technique', 'Kicking technique', 'Self defense', 'Hyung (forme)', 'Armi', 'Teoria & terminologia', 'Preparazione esami', 'Generale'];
  const BELTS = [
    ['Tutte', '#8d857a'], ['Bianca', '#f3f0e8'], ['Gialla', '#f2c230'], ['Arancione', '#f07b1d'], ['Verde', '#2e9b4f'],
    ['Blu', '#2156c4'], ['Marrone', '#6b3e1e'], ['Viola', '#6a2c91'], ['Rossa', '#c8102e'], ['Rossa I', '#c8102e'],
    ['Cho Dan Bo', '#1d1d1f'], ['Nera', '#141414'],
  ];
  const beltColor = (b) => (BELTS.find((x) => x[0] === b) || BELTS[0])[1];
  const state = { lessons: [], cat: 'Tutte', belt: 'Tutte', q: '' };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get: () => { try { return localStorage.getItem(KEY_STORE); } catch { return null; } },
    set: (v) => { try { localStorage.setItem(KEY_STORE, v); } catch {} },
    del: () => { try { localStorage.removeItem(KEY_STORE); } catch {} },
  };
  const fmtDate = (ts) => new Date(ts).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

  /* ---------- views ---------- */
  function showLogin(msg) {
    $('#dash').hidden = true;
    $('#login').hidden = false;
    $('#loginForm .form-error').textContent = msg || '';
    gsap.fromTo('.login__title span', { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.2, stagger: .1, ease: 'expo.out' });
    gsap.fromTo('.login__panel > *:not(h1)', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 1, stagger: .06, ease: 'expo.out', delay: .1 });
    gsap.fromTo('.login__medal img', { scale: .4, opacity: 0, rotateY: -540 }, { scale: 1, opacity: 1, rotateY: 0, duration: 2, ease: 'expo.out' });
    if (!touch) setTimeout(() => $('#l-user').focus(), 300);
  }
  // lezioni aggiunte senza passare dalla gestione (file in chiaro, unite a quelle cifrate)
  async function extraLessons() {
    try { const r = await fetch('lezioni-extra.json?t=' + Date.now(), { cache: 'no-store' }); return r.ok ? ((await r.json()).lessons || []) : []; }
    catch { return []; }
  }
  async function showDash(data) {
    const extra = await extraLessons();
    const ids = new Set((data.lessons || []).map((l) => l.id));
    state.lessons = [...(data.lessons || []), ...extra.filter((l) => !ids.has(l.id))].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    buildFilters();
    $('#login').hidden = true;
    $('#dash').hidden = false;
    gsap.fromTo('.dash__title span', { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.2, stagger: .1, ease: 'expo.out' });
    gsap.fromTo('.dash__head > *:not(h1)', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: .9, stagger: .06, ease: 'expo.out' });
    render();
  }

  /* ---------- filters ---------- */
  function buildFilters() {
    // categorie standard + eventuali categorie vecchie ancora usate da qualche lezione
    const cats = [...CATEGORIES, ...new Set(state.lessons.map((l) => l.category).filter((c) => c && !CATEGORIES.includes(c)))];
    $('#catFilters').innerHTML = ['Tutte', ...cats].map((c) => `<button class="chip${c === state.cat ? ' on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    $('#beltFilter').innerHTML = BELTS.map(([b]) => `<option value="${esc(b)}">${b === 'Tutte' ? 'Tutte le cinture' : 'Cintura ' + esc(b)}</option>`).join('');
    $('#beltFilter').value = state.belt;
  }
  $('#catFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    state.cat = b.dataset.cat;
    $$('#catFilters .chip').forEach((c) => c.classList.toggle('on', c === b));
    render();
  });
  $('#beltFilter').addEventListener('change', (e) => { state.belt = e.target.value; render(); });
  $('#search').addEventListener('input', (e) => { state.q = e.target.value.toLowerCase().trim(); render(); });

  /* ---------- lessons ---------- */
  function render() {
    const list = state.lessons.filter((l) =>
      (state.cat === 'Tutte' || l.category === state.cat) &&
      (state.belt === 'Tutte' || l.belt === state.belt || l.belt === 'Tutte') &&
      (!state.q || ((l.title || '') + ' ' + (l.description || '')).toLowerCase().includes(state.q)));
    $('#empty').hidden = list.length > 0;
    $('#empty p').innerHTML = state.lessons.length ? 'Nessuna lezione con questi filtri.' : 'Nessuna lezione ancora.<br><em>Il maestro pubblicherà presto il primo materiale.</em>';

    $('#grid').innerHTML = list.map((l, i) => {
      const f = l.file && l.file.url ? l.file : null;
      const ext = f ? (f.url.split('.').pop() || '').toLowerCase() : '';
      const isImg = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
      const isVid = ['mp4', 'webm', 'mov', 'm4v'].includes(ext);
      const video = l.videoUrl || (isVid ? f.url : '');
      return `
      <article class="lesson" style="--belt:${beltColor(l.belt)}">
        <div class="lesson__glare"></div>
        <span class="lesson__n">${String(list.length - i).padStart(2, '0')}</span>
        <div class="lesson__meta"><span class="lesson__cat">${esc(l.category)}</span>·<span class="lesson__belt"><i></i>${l.belt === 'Tutte' ? 'Tutte le cinture' : 'Cintura ' + esc(l.belt)}</span></div>
        <h3>${esc(l.title)}</h3>
        ${l.description ? `<p>${esc(l.description)}</p>${l.description.length > 180 ? '<button class="more">Leggi tutto</button>' : ''}` : ''}
        ${l.createdAt ? `<span class="lesson__date">${fmtDate(l.createdAt)}</span>` : ''}
        <div class="lesson__btns">
          ${video ? `<button class="lbtn lbtn--red" data-video="${esc(video)}" data-title="${esc(l.title)}">▶ Guarda il video</button>` : ''}
          ${f && !(isVid && !l.videoUrl) ? `<a class="lbtn${video ? ' lbtn--ghost' : ''}" href="${esc(f.url)}" target="_blank" rel="noopener">${isImg ? '🖼 Apri immagine' : '📄 Apri ' + esc(f.name || ext.toUpperCase())}</a>` : ''}
        </div>
      </article>`;
    }).join('');
    gsap.fromTo('.lesson', { y: 60, rotateX: -20, opacity: 0 }, { y: 0, rotateX: 0, opacity: 1, duration: 1, stagger: .05, ease: 'expo.out' });
    if (!touch) $$('.lesson').forEach(tilt);
  }
  function tilt(card) {
    const rx = gsap.quickTo(card, 'rotateX', { duration: .6, ease: 'power3' });
    const ry = gsap.quickTo(card, 'rotateY', { duration: .6, ease: 'power3' });
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      rx((0.5 - py) * 10); ry((px - 0.5) * 10);
      card.style.setProperty('--gx', px * 100 + '%'); card.style.setProperty('--gy', py * 100 + '%');
    });
    card.addEventListener('pointerleave', () => { rx(0); ry(0); });
  }
  $('#grid').addEventListener('click', (e) => {
    const v = e.target.closest('[data-video]');
    if (v) return openVideo(v.dataset.video, v.dataset.title);
    const more = e.target.closest('.more');
    if (more) { const c = more.closest('.lesson'); c.classList.toggle('open'); more.textContent = c.classList.contains('open') ? 'Riduci' : 'Leggi tutto'; }
  });

  /* ---------- video ---------- */
  function embedUrl(u) {
    try {
      const url = new URL(u);
      const h = url.hostname.replace(/^www\.|^m\./, '');
      let id = null;
      if (h === 'youtu.be') id = url.pathname.slice(1);
      else if (h.endsWith('youtube.com')) id = url.searchParams.get('v') || (url.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/) || [])[2];
      if (id) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
      if (h.endsWith('vimeo.com')) { const m = url.pathname.match(/(\d+)(?:\/(\w+))?/); if (m) return `https://player.vimeo.com/video/${m[1]}?autoplay=1${m[2] ? '&h=' + m[2] : ''}`; }
      if (h === 'drive.google.com') { const m = url.pathname.match(/\/file\/d\/([^/]+)/) || [null, url.searchParams.get('id')]; if (m[1]) return `https://drive.google.com/file/d/${encodeURIComponent(m[1])}/preview`; }
    } catch {}
    return null;
  }
  function openVideo(u, title) {
    const local = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u);
    const src = local ? null : embedUrl(u);
    if (!src && !local) { window.open(u, '_blank', 'noopener'); return; }
    $('#videoWrap').innerHTML = local
      ? `<video src="${esc(u)}" controls autoplay playsinline preload="metadata" controlslist="nodownload"></video>`
      : `<iframe src="${esc(src)}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>`;
    $('#videoTitle').textContent = title;
    const m = $('#videoModal'); m.hidden = false;
    gsap.fromTo($('.modal__bg', m), { opacity: 0 }, { opacity: 1, duration: .4 });
    gsap.fromTo($('.modal__box', m), { y: 40, scale: .96, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .7, ease: 'expo.out' });
  }
  function closeModal(m) {
    gsap.to($('.modal__box', m), { y: 30, opacity: 0, duration: .3 });
    gsap.to($('.modal__bg', m), { opacity: 0, duration: .3, onComplete: () => { m.hidden = true; $('#videoWrap').innerHTML = ''; } });
  }
  $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(m); }));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.modal:not([hidden])').forEach(closeModal); });

  /* ---------- login ---------- */
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget, btn = $('button[type=submit]', form), err = $('.form-error', form);
    err.textContent = ''; btn.disabled = true; $('span', btn).textContent = 'Verifica…';
    try {
      const res = await TSDCrypto.open($('#l-user').value, $('#l-pass').value);
      store.set(await TSDCrypto.exportKey(res.key));
      $('#l-pass').value = '';
      await showDash(res.data);
    } catch (ex) {
      err.textContent = ex.message;
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
    } finally { btn.disabled = false; $('span', btn).textContent = 'Entra nel dojang'; }
  });
  $('.eye').addEventListener('click', () => { const p = $('#l-pass'); p.type = p.type === 'password' ? 'text' : 'password'; });
  $('#logoutBtn').addEventListener('click', () => { store.del(); showLogin(); });

  /* ---------- boot ---------- */
  async function init() {
    buildFilters();
    if (location.protocol === 'file:') { showLogin('Apri il sito online: da file locale l’area non può caricare le lezioni.'); return; }
    const saved = store.get();
    if (saved) {
      try { await showDash((await TSDCrypto.openWithKey(saved)).data); return; }
      catch { store.del(); } // password cambiata o file aggiornato con altra password
    }
    showLogin();
  }
  init();
})();
