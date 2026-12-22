/* AR Studio, engine.js
   Jezgro: fotografija sa efektima (shader), elementi, animacije, čestice, gestovi.
   Ne zna ništa o MindAR-u ni o editoru: dobije THREE grupu (card.root) koja se zakači gde god treba.
   Podaci su u project.json (vidi INTEGRACIJA.md). */
(function (G) {
  'use strict';
  const THREE = G.AFRAME ? G.AFRAME.THREE : G.THREE;
  const Studio = G.ARStudio = { version: 1, builders: {}, THREE };

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rad = (d) => d * Math.PI / 180;
  const E = {
    lin: (t) => t,
    out: (t) => 1 - Math.pow(1 - t, 3),
    inout: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    elastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
    bounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; }
  };
  Studio.util = { clamp, lerp, rad, E };

  /* ---------- fontovi ---------- */
  const FONTS = {
    hand: { css: '"Caveat","Segoe Print","Bradley Hand",cursive', w: 700, label: 'Rukopis' },
    sans: { css: '"DM Sans",system-ui,-apple-system,"Segoe UI",sans-serif', w: 600, label: 'Moderan' },
    serif: { css: '"Playfair Display",Georgia,serif', w: 700, label: 'Serif' },
    display: { css: '"Bebas Neue",Impact,"Arial Narrow",sans-serif', w: 400, label: 'Naslov' },
    type: { css: '"Special Elite","Courier New",monospace', w: 400, label: 'Pisaća mašina' },
    script: { css: '"Pacifico","Brush Script MT",cursive', w: 400, label: 'Kaligrafija' }
  };
  Studio.FONTS = FONTS;
  Studio.FONT_CSS = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=DM+Sans:wght@400;600;700&family=Playfair+Display:wght@700&family=Bebas+Neue&family=Special+Elite&family=Pacifico&display=swap';
  Studio.ensureFonts = async function () {
    try {
      await Promise.race([
        Promise.all(Object.values(FONTS).map((f) => document.fonts.load(f.w + ' 40px ' + f.css.split(',')[0]))),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    } catch (e) { /* ukras */ }
  };

  /* ---------- canvas pomoćne ---------- */
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; };
  function canvasTex(c) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }
  function planeMesh(tex, pw, ph, extra) {
    const mat = new THREE.MeshBasicMaterial(Object.assign({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }, extra || {}));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
    return m;
  }
  function wrapText(ctx, text, maxW) {
    const out = [];
    String(text).split('\n').forEach((par) => {
      const words = par.split(' '); let line = '';
      for (const w of words) {
        const t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    });
    return out;
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function heartPath(ctx, cx, cy, s) {
    ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.9);
    ctx.bezierCurveTo(cx - s * 1.6, cy - s * 0.1, cx - s * 0.9, cy - s * 1.2, cx, cy - s * 0.4);
    ctx.bezierCurveTo(cx + s * 0.9, cy - s * 1.2, cx + s * 1.6, cy - s * 0.1, cx, cy + s * 0.9); ctx.closePath();
  }
  function starPath(ctx, cx, cy, R, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath();
  }
  function shapePath(ctx, shape, x, y, w, h, r) {
    const cx = x + w / 2, cy = y + h / 2;
    if (shape === 'circle') { ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); }
    else if (shape === 'heart') heartPath(ctx, cx, cy + h * 0.05, Math.min(w, h) * 0.4);
    else if (shape === 'star') starPath(ctx, cx, cy + h * 0.03, Math.min(w, h) / 2, Math.min(w, h) / 4.3);
    else roundRect(ctx, x, y, w, h, r);
  }
  function drawCover(ctx, img, crop, dx, dy, dw, dh) {
    const iw = img.naturalWidth || img.videoWidth || img.width, ih = img.naturalHeight || img.videoHeight || img.height;
    const sx0 = crop[0] * iw, sy0 = crop[1] * ih, sw = (crop[2] - crop[0]) * iw, sh = (crop[3] - crop[1]) * ih;
    const k = Math.max(dw / sw, dh / sh), vw = dw / k, vh = dh / k;
    ctx.drawImage(img, sx0 + (sw - vw) / 2, sy0 + (sh - vh) / 2, vw, vh, dx, dy, dw, dh);
  }
  Studio.draw = { mk, canvasTex, planeMesh, wrapText, roundRect, heartPath, starPath, shapePath, drawCover };

  /* ---------- čestice ---------- */
  const texCache = {};
  function particleTex(kind, emoji) {
    const key = kind + (kind === 'emoji' ? emoji : '');
    if (texCache[key]) return texCache[key];
    const c = mk(96, 96), x = c.getContext('2d');
    if (kind === 'hearts') { x.fillStyle = '#e8465c'; heartPath(x, 48, 48, 30); x.fill(); x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(32, 34, 8, 5, -0.6, 0, 7); x.fill(); }
    else if (kind === 'stars') { x.fillStyle = '#ffd34d'; starPath(x, 48, 50, 40, 17); x.fill(); }
    else if (kind === 'sparkles') { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(48, 4); x.quadraticCurveTo(52, 44, 92, 48); x.quadraticCurveTo(52, 52, 48, 92); x.quadraticCurveTo(44, 52, 4, 48); x.quadraticCurveTo(44, 44, 48, 4); x.fill(); }
    else if (kind === 'confetti') { x.fillStyle = '#fff'; x.fillRect(30, 18, 36, 60); }
    else if (kind === 'snow') { const g = x.createRadialGradient(48, 48, 2, 48, 48, 44); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 96, 96); }
    else if (kind === 'fireflies') { const g = x.createRadialGradient(48, 48, 1, 48, 48, 46); g.addColorStop(0, 'rgba(255,248,170,1)'); g.addColorStop(0.25, 'rgba(255,230,120,.7)'); g.addColorStop(1, 'rgba(255,220,100,0)'); x.fillStyle = g; x.fillRect(0, 0, 96, 96); }
    else if (kind === 'bubbles') { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 4; x.beginPath(); x.arc(48, 48, 36, 0, 7); x.stroke(); x.fillStyle = 'rgba(180,225,255,.22)'; x.fill(); x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(36, 34, 9, 5, -0.6, 0, 7); x.fill(); }
    else if (kind === 'petals') { x.fillStyle = '#ffb3c7'; x.beginPath(); x.moveTo(48, 8); x.bezierCurveTo(88, 30, 70, 84, 48, 88); x.bezierCurveTo(26, 84, 8, 30, 48, 8); x.fill(); }
    else if (kind === 'rain') { x.fillStyle = 'rgba(210,230,255,.85)'; x.fillRect(45, 4, 6, 88); }
    else if (kind === 'emoji') { x.font = '70px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji || '✨', 48, 52); }
    return (texCache[key] = canvasTex(c));
  }
  const CONF = ['#ff5d73', '#ffd34d', '#4dd2ff', '#7be495', '#c08bff', '#ff9a3c'];
  const KINDS = {
    hearts: { size: [0.04, 0.075], life: [1500, 2400], vel: (r) => [(r() - 0.5) * 0.05, 0.07 + r() * 0.07], wob: 0.02, spin: 0 },
    emoji: { size: [0.05, 0.09], life: [1500, 2400], vel: (r) => [(r() - 0.5) * 0.05, 0.07 + r() * 0.07], wob: 0.02, spin: 0 },
    stars: { size: [0.03, 0.065], life: [900, 1800], vel: () => [0, 0], wob: 0, spin: 0.8, twinkle: true },
    sparkles: { size: [0.025, 0.06], life: [700, 1500], vel: () => [0, 0], wob: 0, spin: 0, twinkle: true },
    confetti: { size: [0.02, 0.035], life: [2200, 3400], vel: (r) => [(r() - 0.5) * 0.06, -0.06 - r() * 0.05], wob: 0.03, spin: 4, tint: true, flutter: true },
    snow: { size: [0.012, 0.03], life: [4500, 7000], vel: (r) => [(r() - 0.5) * 0.02, -0.025 - r() * 0.03], wob: 0.03, spin: 0 },
    fireflies: { size: [0.03, 0.06], life: [2500, 4500], vel: (r) => [(r() - 0.5) * 0.03, (r() - 0.5) * 0.03], wob: 0.04, spin: 0, twinkle: true },
    bubbles: { size: [0.02, 0.06], life: [2500, 4200], vel: (r) => [(r() - 0.5) * 0.015, 0.05 + r() * 0.05], wob: 0.03, spin: 0 },
    petals: { size: [0.025, 0.045], life: [4000, 6500], vel: (r) => [(r() - 0.3) * 0.03, -0.03 - r() * 0.03], wob: 0.05, spin: 1.5, flutter: true },
    rain: { size: [0.012, 0.02], life: [700, 1100], vel: (r) => [0.0, -0.55 - r() * 0.2], wob: 0, spin: 0, stretch: 5 }
  };
  Studio.PARTICLE_KINDS = Object.keys(KINDS);

  class Particles {
    constructor(card) { this.card = card; this.group = new THREE.Group(); this.list = []; this.free = []; this.acc = 0; }
    spawn(kind, x, y, z, o) {
      o = o || {};
      const K = KINDS[kind] || KINDS.hearts, r = Math.random;
      if (this.list.length > 260) return;
      let m = this.free.pop();
      if (!m) { m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.group.add(m); }
      m.material.map = particleTex(kind, o.emoji); m.material.needsUpdate = true;
      m.material.color.set(o.color || (K.tint ? CONF[(r() * CONF.length) | 0] : '#ffffff'));
      let v = K.vel(r);
      if (o.burst) { const a = o.up ? rad(70 + r() * 40) : r() * Math.PI * 2, sp = 0.18 + r() * 0.3; v = [Math.cos(a) * sp * (o.up ? 0.6 : 1), Math.sin(a) * sp]; }
      const size = lerp(K.size[0], K.size[1], r()) * (o.size || 1);
      const life = lerp(K.life[0], K.life[1], r());
      const p = { m, kind, K, x, y, z, vx: v[0] * (o.speed || 1), vy: v[1] * (o.speed || 1), size, born: this.card.now, life, ph: r() * 6.28, rot: r() * 6.28, g: o.burst ? -0.42 : 0, stretch: K.stretch || 1 };
      m.visible = true; this.list.push(p);
    }
    burst(kind, x, y, n, o) { for (let i = 0; i < n; i++) this.spawn(kind, x + (Math.random() - 0.5) * 0.04, y + (Math.random() - 0.5) * 0.04, 0.09, Object.assign({ burst: kind === 'confetti' || kind === 'stars' || kind === 'sparkles' || true, up: kind === 'hearts' || kind === 'emoji' }, o)); }
    area(kind, cx, cy, w, h, rate, o) {
      const K = KINDS[kind] || KINDS.hearts;
      const avg = (K.life[0] + K.life[1]) / 2;
      this.acc += rate * this._dt / avg;
      while (this.acc >= 1) {
        this.acc -= 1;
        const fall = kind === 'snow' || kind === 'rain' || kind === 'confetti' || kind === 'petals';
        const x = cx + (Math.random() - 0.5) * w, y = fall ? cy + h / 2 : kind === 'hearts' || kind === 'bubbles' || kind === 'emoji' ? cy - h / 2 + Math.random() * h * 0.3 : cy + (Math.random() - 0.5) * h;
        this.spawn(kind, x, y, 0.08, o);
      }
    }
    clear() { this.list.forEach((p) => { p.m.visible = false; this.free.push(p.m); }); this.list = []; }
    update(now, dt) {
      this._dt = dt;
      this.list = this.list.filter((p) => {
        const k = (now - p.born) / p.life;
        if (k >= 1) { p.m.visible = false; this.free.push(p.m); return false; }
        const s = dt / 1000;
        p.vy += p.g * s; p.x += p.vx * s + Math.sin(now / 600 + p.ph) * p.K.wob * s; p.y += p.vy * s;
        const fade = Math.min(1, k * 6, (1 - k) * 2.2);
        let op = fade * (p.K.twinkle ? 0.55 + 0.45 * Math.sin(now / 130 + p.ph) : 1);
        const sc = p.size * (p.K.twinkle ? 0.7 + 0.5 * Math.sin(now / 200 + p.ph) : 0.6 + 0.4 * E.back(clamp(k * 5)));
        p.m.position.set(p.x, p.y, p.z);
        p.m.scale.set(sc * (p.K.flutter ? Math.abs(Math.cos(now / 220 + p.ph)) * 0.8 + 0.2 : 1), sc * p.stretch, 1);
        p.m.rotation.z = p.stretch > 1 ? 0 : p.rot + p.K.spin * (now - p.born) / 1000;
        p.m.material.opacity = clamp(op);
        return true;
      });
    }
  }

  /* ---------- shader fotografije ---------- */
  const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FRAG = `
    uniform sampler2D map; uniform float uTime; uniform float uAsp;
    uniform vec4 uRects[4]; uniform float uModes[4]; uniform float uStr[4]; uniform float uSpd[4]; uniform int uRectN;
    uniform float uSparkle; uniform vec4 uSpark; uniform float uShimmer; uniform float uGlow; uniform float uColor; uniform float uSepia;
    uniform vec4 uRip[3];
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float box(vec4 r, vec2 p){
      float e = 0.03;
      float mx = smoothstep(r.x, r.x + e, p.x) * (1.0 - smoothstep(r.z - e, r.z, p.x));
      float my = smoothstep(r.y, r.y + e, p.y) * (1.0 - smoothstep(r.w - e, r.w, p.y));
      return mx * my;
    }
    void main(){
      vec2 d = vec2(0.0);
      for (int i = 0; i < 4; i++) {
        if (i >= uRectN) break;
        vec4 r = uRects[i]; float m = box(r, vUv); float a = uStr[i] * m; float sp = uSpd[i]; float t = uTime * sp;
        float top = clamp((vUv.y - r.y) / max(0.001, r.w - r.y), 0.0, 1.0);
        if (uModes[i] < 0.5) {
          float depth = 1.0 - top;
          a *= (0.3 + 0.7 * depth);
          d.x += a * (sin(vUv.y * 110.0 + t * 2.2) + 0.6 * sin(vUv.y * 47.0 - t * 1.4) + 0.4 * sin(vUv.y * 23.0 + t * 0.9));
          d.y += a * 0.4 * sin(vUv.x * 70.0 + t * 1.8);
        } else if (uModes[i] < 1.5) {
          d.x += a * 2.4 * top * top * sin(t * 1.7 + vUv.y * 5.0 + vUv.x * 3.0);
          d.y += a * 0.4 * top * sin(t * 1.3 + vUv.x * 4.0);
        } else {
          d += a * 0.9 * vec2(sin(vUv.y * 28.0 + t * 3.0), cos(vUv.x * 28.0 + t * 2.7));
        }
      }
      for (int j = 0; j < 3; j++) {
        float age = uTime - uRip[j].z;
        if (age > 0.0 && age < 2.4) {
          vec2 dv = (vUv - uRip[j].xy) * vec2(1.0, uAsp);
          float dist = length(dv);
          float ring = exp(-pow((dist - age * 0.33) * 13.0, 2.0));
          d += normalize(dv + 0.0001) * ring * (1.0 - age / 2.4) * 0.014 * uRip[j].w * vec2(1.0, 1.0 / uAsp);
        }
      }
      vec4 c = texture2D(map, vUv + d);
      vec2 g = vUv * vec2(70.0, 90.0);
      vec2 id = floor(g); vec2 f = fract(g) - 0.5;
      float h = hash(id);
      float tw = pow(max(0.0, sin(uTime * (1.5 + h * 3.0) + h * 60.0)), 10.0);
      vec2 jit = (vec2(hash(id + 1.7), hash(id + 3.1)) - 0.5) * 0.5;
      float spot = smoothstep(0.32, 0.0, length(f - jit));
      c.rgb += step(0.9, h) * tw * spot * box(uSpark, vUv) * uSparkle * 1.6;
      float s = fract(uTime * 0.16);
      float bandPos = vUv.x + vUv.y * 0.5 - (s * 2.2 - 0.5);
      c.rgb += smoothstep(0.09, 0.0, abs(bandPos)) * uShimmer * 0.35;
      c.rgb *= 1.0 + uGlow * 0.14 * sin(uTime * 1.7);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      vec3 gray = mix(vec3(l), vec3(l) * vec3(1.12, 0.95, 0.74), uSepia);
      c.rgb = mix(gray, c.rgb, uColor);
      gl_FragColor = vec4(c.rgb, 1.0);
      #include <colorspace_fragment>
    }`;

  /* ---------- Item (element oko fotografije) ---------- */
  const DEF_ENTER = { anim: 'pop', from: 'self', delay: 0, dur: 600 };
  class Item {
    constructor(card, cfg, order) {
      this.card = card; this.cfg = cfg; this.id = cfg.id; this.order = order;
      this.g = new THREE.Group(); this.c = new THREE.Group(); this.g.add(this.c);
      this.vis = false; this.t0 = 0; this.started = false; this.exited = false;
      this.tweens = []; this.dx = 0; this.dy = 0; this.uScale = 1; this.uRot = 0; this.grow = 0; this.growT = 0; this.lift = 0;
      this.build();
    }
    build() {
      if (this.built && this.built.dispose) this.built.dispose();
      while (this.c.children.length) this.c.remove(this.c.children[0]);
      const B = Studio.builders[this.cfg.type];
      this.built = B ? B(this.cfg, this.card, this) : { obj: new THREE.Group(), w: this.cfg.w || 0.2, h: 0.1, mats: [] };
      this.c.add(this.built.obj);
      this.builtW = this.cfg.w || this.built.w || 0.3;
      this.mats = this.built.mats || [];
      this.mats.forEach((m) => { if (m.userData.bo === undefined) m.userData.bo = m.opacity; });
      this.started = false;
    }
    get sizeMul() { return (this.cfg.w || this.builtW) / this.builtW; }
    get w() { return this.built.w * this.sizeMul; }
    get h() { return this.built.h * this.sizeMul; }
    center() { const H = this.card.H; return { x: this.cfg.x, y: this.cfg.y, wx: this.cfg.x - 0.5, wy: (0.5 - this.cfg.y) * H }; }
    reset() {
      this.vis = false; this.started = false; this.exited = false; this.tweens = []; this.dx = this.dy = this.lift = 0; this.uScale = 1; this.uRot = 0; this.grow = this.growT = 0;
      this.g.visible = false;
      if (this.built.onReset) this.built.onReset();
      const tr = this.cfg.trigger;
      if (!tr || !tr.on || tr.on === 'auto') this.show(this.card.now);
    }
    show(now) {
      const en = this.cfg.enter || DEF_ENTER;
      this.vis = true; this.exited = false; this.started = false; this.t0 = now + (en.delay || 0); this.tweens = [];
    }
    hide() { this.vis = false; this.g.visible = false; if (this.built.onHide) this.built.onHide(); }
    tween(kind, now) { this.tweens.push({ kind, t0: now, dur: kind === 'flip' ? 700 : kind === 'spin' ? 800 : kind === 'shake' ? 500 : 600 }); }
    fromPoint(en, bx, by) {
      const H = this.card.H, w = this.w, h = this.h;
      switch (en.from) {
        case 'photo': return [0, 0];
        case 'left': return [-0.5 - w / 2 - 0.25, by];
        case 'right': return [0.5 + w / 2 + 0.25, by];
        case 'top': return [bx, H / 2 + h / 2 + 0.25];
        case 'bottom': return [bx, -H / 2 - h / 2 - 0.25];
        case 'point': return [(en.fromX === undefined ? 0.5 : en.fromX) - 0.5, (0.5 - (en.fromY === undefined ? 0.5 : en.fromY)) * H];
        default: return [bx, by];
      }
    }
    update(now, dt) {
      const card = this.card, cfg = this.cfg, lay = card.env.layoutMode, H = card.H;
      let lt;
      if (lay) lt = 1e9;
      else {
        if (!this.vis || this.exited) { this.g.visible = false; return; }
        lt = now - this.t0;
        if (lt < 0) { this.g.visible = false; return; }
      }
      const en = Object.assign({}, DEF_ENTER, cfg.enter || {});
      let anim = en.anim, p = lay ? 1 : clamp(lt / en.dur);
      if (this.built.ownEnter && this.built.ownEnter.indexOf(anim) >= 0) anim = 'fade-own';
      if (!lay && cfg.exit && typeof cfg.exit.after === 'number' && cfg.exit.after >= 0) {
        const q = clamp((lt - en.dur - cfg.exit.after) / (cfg.exit.dur || 500));
        if (q >= 1) { this.g.visible = false; this.exited = true; if (this.built.onHide) this.built.onHide(); return; }
        if (q > 0) { p = 1 - q; if (anim === 'fade-own') anim = 'fade'; }
      }
      if (!this.started) { this.started = true; if (this.built.onShow && !lay) this.built.onShow(); }
      this.g.visible = true;
      const bx = cfg.x - 0.5, by = (0.5 - cfg.y) * H;
      const e = E.out(p);
      let sx = 1, ox = 0, oy = 0, rz = 0, ry = 0, o = 1;
      switch (anim) {
        case 'pop': sx = Math.max(0.001, E.back(p)); o = clamp(p * 3); break;
        case 'zoom': sx = lerp(2.4, 1, e); o = clamp(p * 1.6); break;
        case 'grow': sx = Math.max(0.001, e); o = clamp(p * 3); break;
        case 'fade': o = e; break;
        case 'fade-own': o = 1; break;
        case 'none': o = p > 0 ? 1 : 0; break;
        case 'flip': ry = (1 - e) * -Math.PI * 0.5; o = clamp(p * 2.5); break;
        case 'spin': rz = (1 - e) * -Math.PI * 2; sx = Math.max(0.001, e); o = clamp(p * 3); break;
        case 'drop': oy = (1 - E.bounce(p)) * (H * 0.6); o = clamp(p * 6); break;
        case 'bounce': sx = Math.max(0.001, E.elastic(p)); o = clamp(p * 4); break;
        case 'wobble': sx = Math.max(0.001, E.back(p)); rz = (1 - e) * -0.35 * Math.sin(p * 14); o = clamp(p * 3); break;
        default: sx = Math.max(0.001, E.back(p)); o = clamp(p * 3);
      }
      if (en.from && en.from !== 'self') {
        const [fx, fy] = this.fromPoint(en, bx, by), k = 1 - (en.ease === 'back' ? E.back(p) : E.out(p));
        ox += (fx - bx) * k; oy += (fy - by) * k;
        if (anim === 'fade' || anim === 'none') o = Math.max(o, clamp(p * 4));
      }
      let ix = 0, iy = 0, irz = 0, isc = 1, io = 1;
      const id = cfg.idle && cfg.idle.anim;
      if (id && id !== 'none' && !lay) {
        const amp = cfg.idle.amp === undefined ? 1 : cfg.idle.amp, sp = cfg.idle.speed === undefined ? 1 : cfg.idle.speed;
        const t = lt / 1000 * sp + this.order * 1.7, b = Math.min(1, p * p);
        switch (id) {
          case 'float': iy = Math.sin(t * 1.3) * 0.01 * amp; irz = Math.sin(t * 0.9) * rad(1.2) * amp; break;
          case 'bob': iy = Math.sin(t * 2.2) * 0.022 * amp; break;
          case 'sway': ix = Math.sin(t * 1.5) * 0.02 * amp; irz = Math.sin(t * 1.5) * rad(2) * amp; break;
          case 'pulse': isc = 1 + 0.05 * amp * Math.sin(t * 3); break;
          case 'heartbeat': isc = 1 + 0.09 * amp * Math.pow(Math.max(0, Math.sin(t * 5)), 3); break;
          case 'wiggle': irz = Math.sin(t * 7) * rad(5) * amp; break;
          case 'swing': irz = Math.sin(t * 2) * rad(11) * amp; break;
          case 'spin': irz = t * 1.0 * amp; break;
          case 'blink': io = 0.55 + 0.45 * Math.sin(t * 4); break;
          case 'rubber': isc = 1 + 0.06 * amp * Math.sin(t * 6); sx *= 1 + 0.0; break;
        }
        ix *= b; iy *= b; irz *= b; isc = 1 + (isc - 1) * b;
      }
      // tweens (akcije na gest)
      let tx = 0, ty = 0, trz = 0, try_ = 0, tsc = 1;
      if (!lay) {
        this.tweens = this.tweens.filter((tw) => {
          const k = (now - tw.t0) / tw.dur;
          if (k >= 1) return false;
          switch (tw.kind) {
            case 'flip': try_ += E.inout(k) * Math.PI * 2; break;
            case 'spin': trz += E.inout(k) * Math.PI * 2; break;
            case 'bounce': ty += Math.sin(k * Math.PI) * 0.07; tsc *= 1 + 0.12 * Math.sin(k * Math.PI); break;
            case 'shake': tx += Math.sin(k * 36) * 0.02 * (1 - k); trz += Math.sin(k * 36) * 0.06 * (1 - k); break;
            case 'pulse': tsc *= 1 + 0.28 * Math.sin(k * Math.PI); break;
            case 'jelly': tsc *= 1 + 0.2 * Math.sin(k * 18) * (1 - k); break;
          }
          return true;
        });
        this.grow += (this.growT - this.grow) * Math.min(1, dt / 120);
        this.lift += (((this.dragging ? 1 : 0)) - this.lift) * Math.min(1, dt / 100);
      }
      const z = 0.012 + this.order * 0.003 + this.lift * 0.06;
      this.g.position.set(bx + ox + ix + this.dx + tx, by + oy + iy + this.dy + ty, z);
      this.g.rotation.set(0, ry + try_, rad(cfg.rot || 0) + rz + irz + trz + this.uRot);
      this.g.scale.setScalar(Math.max(0.001, sx * isc * tsc * this.uScale * (1 + this.grow * 0.5) * (1 + this.lift * 0.04)));
      this.c.scale.setScalar(this.sizeMul);
      const op = clamp(o * io) * (cfg.opacity === undefined ? 1 : cfg.opacity);
      for (const m of this.mats) m.opacity = op * m.userData.bo;
      if (this.built.update) this.built.update(lt, now, dt, op);
    }
    dispose() { if (this.built && this.built.dispose) this.built.dispose(); this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
  }
  Studio.Item = Item;

  /* ---------- Card (jedna fotografija sa svime oko nje) ---------- */
  class Card {
    constructor(cfg, env) {
      this.cfg = cfg; this.env = env;
      this.photo = env.images[cfg.image];
      this.H = this.photo.naturalHeight / this.photo.naturalWidth;
      this.root = new THREE.Group();
      this.items = []; this.byId = {};
      this.now = 0; this.last = 0; this.t0 = 0; this.active = false; this.pendingStart = false; this.ripples = [];
      this.pop0 = -1e9; this.activeVideo = null;
      this.buildPhoto();
      this.fx = new Particles(this); this.root.add(this.fx.group);
      this.rebuildItems();
    }
    imgOf(key) { return (!key || key === '@self') ? this.photo : this.env.images[key]; }
    toast(m) { if (this.env.hooks && this.env.hooks.toast) this.env.hooks.toast(m); }
    effects() { return this.cfg.effects || []; }
    buildPhoto() {
      if (this.mainMesh) { this.root.remove(this.mainMesh); this.mainMesh.geometry.dispose(); this.mainMesh.material.dispose(); }
      const fx = this.effects();
      const tex = this.photoTex || (this.photoTex = (() => { const t = new THREE.Texture(this.photo); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; })());
      const rv = [0, 1, 2, 3].map(() => new THREE.Vector4()), modes = [0, 0, 0, 0], str = [0, 0, 0, 0], spd = [1, 1, 1, 1];
      let n = 0; const MODE = { water: 0, sway: 1, wobble: 2 };
      let spark = 0, sparkRect = [0, 0, 1, 1], shim = 0, glow = 0, pop = null, breath = 0, ripple = false;
      fx.forEach((f) => {
        if (f.enabled === false) return;
        if (f.type === 'waves' && n < 4) { const r = f.rect || [0, 0, 1, 1]; rv[n].set(r[0], 1 - r[3], r[2], 1 - r[1]); modes[n] = MODE[f.mode || 'water'] || 0; str[n] = f.strength === undefined ? 0.008 : f.strength; spd[n] = f.speed || 1; n++; }
        else if (f.type === 'sparkle') { spark = f.amount === undefined ? 0.7 : f.amount; if (f.rect) sparkRect = f.rect; }
        else if (f.type === 'shimmer') shim = f.amount === undefined ? 0.4 : f.amount;
        else if (f.type === 'glow') glow = f.amount === undefined ? 0.5 : f.amount;
        else if (f.type === 'breath') breath = f.amount === undefined ? 0.4 : f.amount;
        else if (f.type === 'colorpop') pop = f;
        else if (f.type === 'ripple') ripple = true;
      });
      this.pop = pop; this.breath = breath; this.rippleOn = ripple; this._shim = shim;
      this.u = {
        map: { value: tex }, uTime: { value: 0 }, uAsp: { value: this.H }, uRects: { value: rv }, uModes: { value: modes }, uStr: { value: str }, uSpd: { value: spd }, uRectN: { value: n },
        uSparkle: { value: spark }, uSpark: { value: new THREE.Vector4(sparkRect[0], 1 - sparkRect[3], sparkRect[2], 1 - sparkRect[1]) }, uShimmer: { value: shim }, uGlow: { value: glow },
        uColor: { value: pop ? 0 : 1 }, uSepia: { value: pop && pop.from === 'sepia' ? 1 : 0 },
        uRip: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, -100, 0)) }
      };
      const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
      this.mainMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, this.H), mat);
      this.mainMesh.userData.photo = true;
      this.root.add(this.mainMesh);
    }
    rebuildItems() {
      this.items.forEach((it) => { this.root.remove(it.g); it.dispose(); });
      this.items = []; this.byId = {};
      (this.cfg.items || []).forEach((ic, i) => this.addItemObj(ic, i));
    }
    addItemObj(ic, i) {
      const it = new Item(this, ic, i);
      this.root.add(it.g); this.items.push(it); this.byId[ic.id] = it;
      if (this.active || this.env.layoutMode) it.reset();
      return it;
    }
    refreshItem(id) { const it = this.byId[id]; if (!it) return; it.build(); if (this.env.layoutMode || this.active) { it.started = false; } }
    reorder() { this.items.sort((a, b) => (this.cfg.items.indexOf(a.cfg)) - (this.cfg.items.indexOf(b.cfg))); this.items.forEach((it, i) => { it.order = i; }); }
    bounds() {
      const b = { minX: -0.5, maxX: 0.5, minY: -this.H / 2, maxY: this.H / 2 };
      this.items.forEach((it) => {
        if (it.cfg.type === 'audio' || it.cfg.type === 'particles') return;
        const c = it.center(), w = it.w, h = it.h;
        b.minX = Math.min(b.minX, c.wx - w / 2); b.maxX = Math.max(b.maxX, c.wx + w / 2);
        b.minY = Math.min(b.minY, c.wy - h / 2); b.maxY = Math.max(b.maxY, c.wy + h / 2);
      });
      return b;
    }
    activateVideo(it) {
      if (!it || !it.built.activate || this.env.layoutMode || this.activeVideo === it) return;
      if (this.cfg.videoMode !== 'independent') this.items.forEach((o) => { if (o !== it && o.built.deactivate) o.built.deactivate(); });
      this.activeVideo = it; it.built.activate();
    }
    start() { this.pendingStart = true; }
    stop() { this.active = false; this.pendingStart = false; this.activeVideo = null; this.items.forEach((it) => { if (it.built.onReset) it.built.onReset(); }); }
    doStart(now) {
      this.active = true; this.now = now; this.t0 = now; this.last = now; this.fx.clear(); this.activeVideo = null;
      this.items.forEach((it) => it.reset());
      if (this.pop) this.pop0 = now;
      let dur = 2000;
      this.items.forEach((it) => { const en = it.cfg.enter || {}; dur = Math.max(dur, (en.delay || 0) + (en.dur || 600) + 1500); });
      this.duration = dur;
    }
    ripple(x, y) { // x,y lokalno (-0.5..0.5, ±H/2)
      this.ripples.push({ x: x + 0.5, y: y / this.H + 0.5, t: this.now / 1000 });
      if (this.ripples.length > 3) this.ripples.shift();
      this.ripples.forEach((r, i) => this.u.uRip.value[i].set(r.x, r.y, r.t, 1));
    }
    tick(now) {
      if (this.pendingStart) { this.pendingStart = false; this.doStart(now); }
      const lay = this.env.layoutMode;
      if (!this.active && !lay) return;
      const dt = Math.min(64, Math.max(0, now - (this.last || now))); this.last = now; this.now = now;
      this.u.uTime.value = now / 1000;
      this.u.uShimmer.value = lay ? 0 : this._shim;
      this.mainMesh.scale.setScalar(1 + (this.breath || 0) * 0.012 * Math.sin(now / 1400));
      if (this.pop) this.u.uColor.value = lay ? 1 : E.inout(clamp((now - this.pop0 - (this.pop.delay || 300)) / (this.pop.dur || 2500)));
      this.items.forEach((it) => {
        const tr = it.cfg.trigger;
        if (!lay && !it.vis && tr && tr.on === 'after') { const tg = this.byId[tr.target]; if (tg && tg.vis && !tg.exited) { const en = tg.cfg.enter || DEF_ENTER; if (now >= tg.t0 + (en.dur || 600)) it.show(now); } }
      });
      this.items.forEach((it) => it.update(now, dt));
      this.fx.update(now, dt);
    }
    /* ---- gestovi i akcije ---- */
    hasHandler(on, target) {
      if (target === 'photo' || target === 'screen') { if ((this.cfg.gestures || []).some((g) => g.on === on && (g.target || 'photo') === target)) return true; }
      else { const it = this.byId[target]; if (it && (it.cfg.gestures || []).some((g) => g.on === on)) return true; }
      return this.items.some((it) => it.cfg.trigger && it.cfg.trigger.on === on && (it.cfg.trigger.target || 'photo') === target);
    }
    dispatch(on, target, pt) {
      this.items.forEach((it) => { const tr = it.cfg.trigger; if (tr && tr.on === on && (tr.target || 'photo') === target && !it.vis) it.show(this.now); });
      let list;
      if (target === 'photo' || target === 'screen') list = (this.cfg.gestures || []).filter((g) => g.on === on && (g.target || 'photo') === target);
      else { const it = this.byId[target]; list = it ? (it.cfg.gestures || []).filter((g) => g.on === on) : []; }
      const self = this.byId[target] || null;
      list.forEach((g) => this.run(g.do, g.arg, self, pt));
    }
    run(action, arg, self, pt) {
      const T = (arg && this.byId[arg]) ? this.byId[arg] : self;
      const pos = pt || (self ? { x: self.g.position.x, y: self.g.position.y } : { x: 0, y: 0 });
      const b = (kind, n, o) => this.fx.burst(kind, pos.x, pos.y, n, o);
      switch (action) {
        case 'hearts': b('hearts', 7); break;
        case 'confetti': b('confetti', 26); break;
        case 'stars': b('stars', 12); break;
        case 'sparkles': b('sparkles', 14); break;
        case 'emoji': b('emoji', 8, { emoji: arg || '😍' }); break;
        case 'ripple': this.ripple(pos.x, pos.y); break;
        case 'colorpop': this.pop0 = this.now; break;
        case 'activate': if (T && T.built.activate) { if (this.activeVideo === T) T.built.toggleSound(); else this.activateVideo(T); } break;
        case 'toggle-play': if (T && T.built.togglePlay) T.built.togglePlay(); break;
        case 'toggle-sound': if (T && T.built.toggleSound) T.built.toggleSound(); break;
        case 'restart': if (T && T.built.restart) T.built.restart(); break;
        case 'next-page': if (T && T.built.nextPage) T.built.nextPage(1); break;
        case 'prev-page': if (T && T.built.nextPage) T.built.nextPage(-1); break;
        case 'flip': case 'bounce': case 'shake': case 'pulse': case 'spin': case 'jelly': if (T) T.tween(action, this.now); break;
        case 'grow': if (T) T.growT = T.growT ? 0 : 1; break;
        case 'show': if (T) { if (!T.vis || T.exited) T.show(this.now); } break;
        case 'hide': if (T) T.hide(); break;
        case 'toggle': if (T) { if (T.vis && !T.exited) T.hide(); else T.show(this.now); } break;
        case 'link': if (arg) (this.env.hooks && this.env.hooks.link ? this.env.hooks.link(arg) : window.open(arg, '_blank')); break;
        case 'sound': { const u = this.env.assetUrl(arg); if (u) { const a = new Audio(u); a.play().catch(() => {}); } break; }
        case 'vibrate': try { navigator.vibrate && navigator.vibrate(40); } catch (e) { /* nema */ } break;
        case 'toast': if (arg) this.toast(arg); break;
        case 'replay': this.start(); break;
        case 'next-card': if (this.env.hooks && this.env.hooks.nextCard) this.env.hooks.nextCard(1); break;
      }
    }
    isShown() { let o = this.root; while (o) { if (o.visible === false) return false; o = o.parent; } return true; }
    dispose() { this.items.forEach((it) => it.dispose()); if (this.mainMesh) { this.mainMesh.geometry.dispose(); this.mainMesh.material.dispose(); } }
  }
  Studio.Card = Card;

  /* ---------- učitavanje resursa ---------- */
  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Ne mogu da učitam ' + src)); i.src = src; });
  }
  Studio.loadImage = loadImage;
  Studio.imageKeys = function (project) {
    const s = new Set();
    (project.cards || []).forEach((c) => {
      if (c.image) s.add(c.image);
      (c.items || []).forEach((it) => {
        if (it.type === 'image' && it.src && it.src !== '@self') s.add(it.src);
        if (it.type === 'panel' && it.image && it.image !== '@self') s.add(it.image);
      });
    });
    return [...s];
  };
  Studio.loadImages = async function (project, assetUrl, images) {
    images = images || {};
    await Promise.all(Studio.imageKeys(project).map(async (k) => { if (!images[k]) { try { images[k] = await loadImage(assetUrl(k)); } catch (e) { console.warn(e.message); } } }));
    return images;
  };

  /* ---------- unos: dodiri, dugi pritisak, prevlačenje, štipanje, prevlačenje prstom, protresanje ---------- */
  Studio.attachInput = function (el, o) {
    const ray = new THREE.Raycaster(), ptrs = new Map(), V = new THREE.Vector2(), P = new THREE.Vector3(), plane = new THREE.Plane(), N = new THREE.Vector3(0, 0, 1);
    let press = null, lastTap = { t: 0, x: 0, y: 0 }, pend = null, pinch = null;
    const cards = () => o.cards().filter((c) => (c.active || c.env.layoutMode) && c.isShown());
    function pick(e) {
      const cam = o.camera(); if (!cam) return null;
      const r = el.getBoundingClientRect();
      V.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(V, cam);
      let best = null;
      for (const c of cards()) {
        c.root.updateMatrixWorld(true);
        for (const it of c.items) {
          if (!it.g.visible || it.cfg.type === 'audio') continue;
          const h = ray.intersectObject(it.g, true).filter((x) => !x.object.userData.nohit)[0];
          if (h && (!best || h.distance < best.d - 0.0001)) best = { card: c, item: it, d: h.distance, world: h.point.clone() };
        }
        const hp = ray.intersectObject(c.mainMesh, false)[0];
        if (hp && (!best || hp.distance < best.d - 0.0005) && !(best && best.card === c && best.item)) best = { card: c, item: null, photo: true, d: hp.distance, world: hp.point.clone() };
      }
      return best;
    }
    function localOnPlane(card, e) {
      const cam = o.camera(), r = el.getBoundingClientRect();
      V.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(V, cam);
      card.root.updateMatrixWorld(true);
      const nm = N.clone().transformDirection(card.root.matrixWorld);
      plane.setFromNormalAndCoplanarPoint(nm, card.root.getWorldPosition(P.set(0, 0, 0)));
      const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
      return hit ? card.root.worldToLocal(hit) : null;
    }
    function local(hit) { return hit ? hit.card.root.worldToLocal(hit.world.clone()) : null; }
    function fire(on, hit) {
      if (!hit) { cards().forEach((c) => c.dispatch(on, 'screen', null)); return; }
      const pt = local(hit);
      hit.card.dispatch(on, hit.item ? hit.item.id : 'photo', pt);
      cards().forEach((c) => c.dispatch(on, 'screen', c === hit.card ? pt : null));
    }
    function doTap(hit) {
      if (o.onTap && o.onTap(hit)) return;
      if (hit && hit.card.rippleOn && !hit.item) { const l = local(hit); hit.card.ripple(l.x, l.y); }
      fire('tap', hit);
    }
    let lastHov = 0;
    function hover(e, force) {
      const t = performance.now(); if (!force && t - lastHov < 90) return; lastHov = t;
      if (o.enabled && !o.enabled()) return;
      const hit = pick(e); if (hit && hit.item && hit.item.cfg.type === 'video') hit.card.activateVideo(hit.item);
    }
    const down = (e) => {
      if (o.enabled && !o.enabled()) return;
      hover(e, true);
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* nije bitno */ }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        const hit = pick(e);
        press = { x0: e.clientX, y0: e.clientY, t0: performance.now(), hit, moved: false, fired: false };
        if (hit && hit.item && hit.item.cfg.draggable) {
          const l = localOnPlane(hit.card, e); press.drag = { item: hit.item, l0: l, dx: hit.item.dx, dy: hit.item.dy };
          hit.item.dragging = true;
        }
        press.timer = setTimeout(() => { if (press && !press.moved && !press.fired) { press.fired = true; fire('longpress', press.hit); } }, 560);
      } else if (ptrs.size === 2 && press) {
        clearTimeout(press.timer);
        const it = press.hit && press.hit.item;
        if (it && (it.cfg.scalable || it.cfg.rotatable)) {
          const [a, b] = [...ptrs.values()];
          pinch = { it, d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x), s0: it.uScale, r0: it.uRot };
          press.moved = true;
        }
      }
    };
    const move = (e) => {
      if (e.pointerType === 'mouse' || ptrs.has(e.pointerId)) hover(e);
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x);
        if (pinch.it.cfg.scalable) pinch.it.uScale = clamp(pinch.s0 * d / Math.max(1, pinch.d0), 0.3, 4);
        if (pinch.it.cfg.rotatable) pinch.it.uRot = pinch.r0 + (an - pinch.a0);
        return;
      }
      if (!press || ptrs.size !== 1) return;
      if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > 10) { press.moved = true; clearTimeout(press.timer); }
      if (press.drag && press.moved) {
        const l = localOnPlane(press.hit.card, e);
        if (l && press.drag.l0) { press.drag.item.dx = press.drag.dx + (l.x - press.drag.l0.x); press.drag.item.dy = press.drag.dy + (l.y - press.drag.l0.y); }
      }
    };
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (pinch && ptrs.size < 2) { pinch = null; }
      if (ptrs.size > 0 || !press) return;
      const pr = press; press = null; clearTimeout(pr.timer);
      if (pr.drag) pr.drag.item.dragging = false;
      const dt = performance.now() - pr.t0, dx = e.clientX - pr.x0, dy = e.clientY - pr.y0, dist = Math.hypot(dx, dy);
      if (pr.fired) return;
      if (!pr.moved && dt < 600) {
        const now = performance.now(), tg = pr.hit ? (pr.hit.item ? pr.hit.item.id : 'photo') : 'screen';
        if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 34) {
          clearTimeout(pend); lastTap.t = 0; fire('doubletap', pr.hit); return;
        }
        lastTap = { t: now, x: e.clientX, y: e.clientY };
        const wait = pr.hit ? pr.hit.card.hasHandler('doubletap', tg) : cards().some((c) => c.hasHandler('doubletap', 'screen'));
        if (wait) pend = setTimeout(() => doTap(pr.hit), 300); else doTap(pr.hit);
      } else if (pr.moved && !pr.drag && dist > 40 && dt < 700) {
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'swipe-right' : 'swipe-left') : (dy > 0 ? 'swipe-down' : 'swipe-up');
        fire(dir, pr.hit);
      }
    };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    /* protresanje */
    let lastShake = 0, hits = 0, lastHit = 0;
    const onMotion = (ev) => {
      const a = ev.accelerationIncludingGravity; if (!a) return;
      const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0), t = performance.now();
      if (m > 22) { if (t - lastHit > 120) { hits = (t - lastHit < 700) ? hits + 1 : 1; lastHit = t; } if (hits >= 3 && t - lastShake > 1500) { lastShake = t; hits = 0; cards().forEach((c) => c.dispatch('shake', 'screen', null)); } }
    };
    window.addEventListener('devicemotion', onMotion);
    return {
      destroy() { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('devicemotion', onMotion); },
      async askMotion() { try { if (G.DeviceMotionEvent && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) { /* korisnik odbio */ } }
    };
  };
})(window);
