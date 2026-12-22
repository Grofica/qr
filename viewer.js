/* AR Studio, viewer.js: učitava project.json, prepoznaje fotografije kamerom (MindAR) i pokreće engine.
   Integracija: window.ARStudioViewer.load(url) / startAR() / startPreview(i). Vidi INTEGRACIJA.md */
(() => {
  'use strict';
  const S = window.ARStudio, THREE = S.THREE;
  const $ = (s) => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const projectUrl = q.get('project') || 'project.json';
  const base = projectUrl.replace(/[^/]*$/, '');
  const assetUrl = (k) => (k ? (/^(https?:|blob:|data:)/.test(k) ? k : base + 'assets/' + encodeURIComponent(k)) : '');
  const V = { project: null, cards: [], mode: null, scene: null, current: 0, found: 0, images: null, input: null, ready: null };

  const showLoading = (t, p, closable) => { $('#loading').hidden = false; $('#loading-text').textContent = t; $('#loading-bar').style.width = (p || 0) + '%'; $('#loading-close').hidden = !closable; };
  const hideLoading = () => { $('#loading').hidden = true; };
  let toastT = 0;
  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.style.opacity = '1'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.opacity = '0'; }, 1700); };
  const setHint = (on, text) => { const h = $('#hint'); if (text) h.textContent = text; h.classList.toggle('off', !on); };

  async function load(url) {
    const r = await fetch(url || projectUrl); if (!r.ok) throw new Error('Ne mogu da učitam ' + (url || projectUrl));
    V.project = await r.json();
    document.title = V.project.name || 'AR';
    $('#title').textContent = V.project.name || 'AR';
    if (V.project.intro) $('#lead').textContent = V.project.intro;
    const gal = $('#gallery'); gal.innerHTML = '';
    V.project.cards.forEach((c, i) => {
      const b = document.createElement('button'); b.className = 'thumb';
      const im = document.createElement('img'); im.src = assetUrl(c.image); im.alt = c.name; im.loading = 'lazy';
      const t = document.createElement('b'); t.textContent = c.name; b.append(im, t);
      b.onclick = () => startPreview(i); gal.appendChild(b);
    });
    return V.project;
  }

  function prepare() {
    if (!V.ready) {
      V.ready = (async () => {
        await S.ensureFonts();
        V.images = await S.loadImages(V.project, assetUrl);
        const env = { assetUrl, images: V.images, layoutMode: false, hooks: { toast, link: (u) => window.open(u, '_blank'), relayout: () => V.mode === 'preview' && frameCamera(), nextCard: (d) => V.mode === 'preview' && selectPreview((V.current + d + V.cards.length) % V.cards.length) } };
        V.cards = V.project.cards.map((c) => new S.Card(c, env));
      })();
    }
    return V.ready;
  }

  async function getTargets() {
    const T = V.project.targets || {};
    const cards = V.project.cards;
    const key = cards.map((c) => c.image + ':' + V.images[c.image].naturalWidth + 'x' + V.images[c.image].naturalHeight).join('|');
    if (T.file && T.key === key) { try { const r = await fetch(base + T.file, { method: 'HEAD' }); if (r.ok) return base + T.file; } catch (e) { /* kompajlira se u telefonu */ } }
    showLoading('Pripremam fotografije za prepoznavanje. Prvi put traje malo duže...', 5);
    const compiler = new window.MINDAR.IMAGE.Compiler();
    await compiler.compileImageTargets(cards.map((c) => V.images[c.image]), (p) => { $('#loading-bar').style.width = Math.max(5, Math.min(99, p)) + '%'; });
    return URL.createObjectURL(new Blob([await compiler.exportData()]));
  }

  AFRAME.registerComponent('studio-driver', {
    tick(time) {
      V.cards.forEach((c) => c.tick(time));
      if (V.mode === 'preview' && V.pivot) {
        V.pivot.object3D.rotation.y = Math.sin(time / 2300) * 0.12; V.pivot.object3D.rotation.x = Math.sin(time / 1900) * 0.03;
        const c = V.cards[V.current]; if (c && c.active && c.duration && time - c.t0 > c.duration + 5000) c.start();
      }
    }
  });

  function buildScene(mode, targetSrc) {
    const stage = $('#stage'); stage.hidden = false;
    const sc = document.createElement('a-scene');
    sc.setAttribute('vr-mode-ui', 'enabled: false'); sc.setAttribute('device-orientation-permission-ui', 'enabled: false');
    sc.setAttribute('renderer', 'alpha: true; antialias: true'); sc.setAttribute('color-space', 'sRGB'); sc.setAttribute('studio-driver', '');
    if (mode === 'ar') sc.setAttribute('mindar-image', 'imageTargetSrc: ' + targetSrc + '; uiLoading: no; uiScanning: no; uiError: no; maxTrack: 1; missTolerance: 10; warmupTolerance: 4');
    const cam = document.createElement('a-camera');
    cam.setAttribute('position', '0 0 0'); cam.setAttribute('look-controls', 'enabled: false'); cam.setAttribute('wasd-controls', 'enabled: false');
    if (mode === 'preview') cam.setAttribute('fov', '45');
    sc.appendChild(cam); V.cam = cam; V.scene = sc; V.mode = mode;
    if (mode === 'ar') {
      V.found = 0;
      V.cards.forEach((card, i) => {
        const t = document.createElement('a-entity'); t.setAttribute('mindar-image-target', 'targetIndex: ' + i);
        t.object3D.add(card.root);
        t.addEventListener('targetFound', () => { V.found++; card.start(); setHint(true, 'Odmakni telefon malo da vidiš sve'); clearTimeout(V.hintT); V.hintT = setTimeout(() => setHint(false), 3500); });
        t.addEventListener('targetLost', () => { V.found = Math.max(0, V.found - 1); card.stop(); if (!V.found) { clearTimeout(V.hintT); setHint(true, 'Uperi kameru u fotografiju'); } });
        sc.appendChild(t);
      });
      sc.addEventListener('arReady', () => { hideLoading(); setHint(true, 'Uperi kameru u fotografiju'); });
      sc.addEventListener('arError', () => { showLoading('Kamera nije dostupna. Proveri da li si dozvolio kameru u pregledaču. Ako ovo otvaraš unutar neke aplikacije, kamera tu možda ne radi: otvori stranicu u običnom pregledaču. Pregled bez kamere radi svuda.', 0, true); $('#loading .spin').hidden = true; });
    } else {
      const pivot = document.createElement('a-entity'), holder = document.createElement('a-entity'); pivot.appendChild(holder); sc.appendChild(pivot); V.pivot = pivot; V.holder = holder;
    }
    stage.appendChild(sc);
    return sc;
  }

  function frameCamera() {
    const card = V.cards[V.current]; if (!card || !V.cam) return;
    const b = card.bounds(), cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    V.holder.object3D.position.set(-cx, -cy, 0);
    const tan = Math.tan(THREE.MathUtils.degToRad(45 / 2)), aspect = window.innerWidth / window.innerHeight;
    V.cam.object3D.position.set(0, 0, Math.max((bh / 2) / tan, (bw / 2) / (tan * aspect)) * 1.2 + 0.05);
  }

  function selectPreview(i) {
    const old = V.cards[V.current];
    if (old) { old.stop(); V.holder.object3D.remove(old.root); }
    V.current = i; const card = V.cards[i];
    V.holder.object3D.add(card.root); frameCamera(); card.start();
    document.querySelectorAll('.chip').forEach((c, k) => c.setAttribute('aria-pressed', k === i ? 'true' : 'false'));
  }

  function ensureInput() {
    if (!V.input) V.input = S.attachInput($('#stage'), { camera: () => V.scene && V.scene.camera, cards: () => V.cards });
    return V.input;
  }

  async function startPreview(index) {
    $('#intro').hidden = true; showLoading('Pripremam pregled...', 30);
    try { await prepare(); } catch (e) { showLoading(e.message, 0, true); return; }
    $('#stage').classList.add('light'); ensureInput().askMotion();
    const sc = buildScene('preview');
    const chips = $('#chips'); chips.innerHTML = '';
    V.project.cards.forEach((c, i) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = c.name; b.setAttribute('aria-pressed', 'false'); b.onclick = () => selectPreview(i); chips.appendChild(b); });
    chips.hidden = V.cards.length < 2; $('#replay').hidden = false; $('#hud').hidden = false; setHint(false);
    const go = () => { hideLoading(); selectPreview(index || 0); };
    if (sc.hasLoaded) go(); else sc.addEventListener('loaded', go, { once: true });
  }

  async function startAR() {
    $('#intro').hidden = true; showLoading('Pripremam fotografije...', 5);
    ensureInput().askMotion();
    try {
      await prepare(); const src = await getTargets();
      showLoading('Otvaram kameru. Dozvoli pristup kad pregledač pita.', 100);
      $('#hud').hidden = false; $('#chips').hidden = true; $('#replay').hidden = true; buildScene('ar', src);
    } catch (e) { console.error(e); showLoading('Nešto je pošlo naopako: ' + (e && e.message ? e.message : e), 0, true); }
  }

  function exitStage() {
    V.cards.forEach((c) => { c.stop(); if (c.root.parent) c.root.parent.remove(c.root); });
    try { const sys = V.scene && V.scene.systems && V.scene.systems['mindar-image-system']; if (sys && sys.stop) sys.stop(); } catch (e) { /* nema veze */ }
    document.querySelectorAll('video').forEach((v) => { if (v.srcObject) v.srcObject.getTracks().forEach((t) => t.stop()); });
    if (V.scene && V.scene.parentNode) V.scene.parentNode.removeChild(V.scene);
    V.scene = null; V.mode = null; V.pivot = null; V.holder = null; V.found = 0;
    $('#stage').classList.remove('light'); $('#stage').hidden = true; $('#hud').hidden = true; hideLoading(); $('#loading .spin').hidden = false; $('#intro').hidden = false;
  }

  $('#btn-ar').onclick = startAR; $('#btn-preview').onclick = () => startPreview(0);
  $('#btn-back').onclick = exitStage; $('#loading-close').onclick = exitStage;
  $('#replay').onclick = () => { const c = V.cards[V.current]; if (c) c.start(); };
  window.addEventListener('resize', () => { if (V.mode === 'preview') frameCamera(); });
  window.ARStudioViewer = { state: V, load, startAR, startPreview, exit: exitStage };
  window.__V = V;
  load().then(() => {
    const cid = q.get('card'); if (cid) { const i = V.project.cards.findIndex((c) => c.id === cid); startPreview(Math.max(0, i)); }
    else if (q.has('preview')) startPreview(parseInt(q.get('preview'), 10) || 0);
  }).catch((e) => { $('#lead').textContent = e.message; });
})();
