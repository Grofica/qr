/* AR Studio, items.js: tipovi elemenata + šema (opis polja koji editor koristi za formulare) */
(function (G) {
  'use strict';
  const S = G.ARStudio, THREE = S.THREE, { clamp, rad } = S.util;
  const { mk, canvasTex, planeMesh, wrapText, roundRect, heartPath, starPath, shapePath, drawCover } = S.draw;
  const fontOf = (k) => S.FONTS[k] || S.FONTS.sans;
  const fontStr = (k, size, weight) => (weight || fontOf(k).w) + ' ' + size + 'px ' + fontOf(k).css;

  /* ---------- slika / nalepnica ---------- */
  S.builders.image = function (cfg, card) {
    const src = card.imgOf(cfg.src);
    if (!src) return { obj: new THREE.Group(), w: cfg.w || 0.3, h: 0.2, mats: [] };
    const crop = cfg.crop || [0, 0, 1, 1];
    const shape = cfg.shape || 'rect';
    let nat = ((crop[3] - crop[1]) * src.naturalHeight) / ((crop[2] - crop[0]) * src.naturalWidth);
    const ratio = cfg.ratio > 0 ? cfg.ratio : (shape === 'circle' || shape === 'heart' || shape === 'star') ? 1 : nat;
    const innerW = Math.max(128, Math.min(900, Math.round(src.naturalWidth * (crop[2] - crop[0]))));
    const bd = Math.round((cfg.border || 0) * innerW), pad = cfg.shadow !== false ? Math.round(innerW * 0.08) : 2;
    const ow = innerW + bd * 2, oh = Math.round(innerW * ratio) + bd * 2;
    const c = mk(ow + pad * 2, oh + pad * 2), ctx = c.getContext('2d');
    const rr = (cfg.radius === undefined ? 0.02 : cfg.radius) * innerW;
    if (cfg.shadow !== false) { ctx.shadowColor = 'rgba(30,20,10,.38)'; ctx.shadowBlur = pad * 0.55; ctx.shadowOffsetY = pad * 0.22; }
    ctx.fillStyle = bd ? (cfg.borderColor || '#fff') : '#000';
    shapePath(ctx, shape, pad, pad, ow, oh, rr); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save(); shapePath(ctx, shape, pad + bd, pad + bd, innerW, oh - bd * 2, Math.max(2, rr - bd * 0.6)); ctx.clip();
    drawCover(ctx, src, crop, pad + bd, pad + bd, innerW, oh - bd * 2); ctx.restore();
    const w = cfg.w || 0.35, pw = w * c.width / ow, ph = pw * c.height / c.width;
    const mesh = planeMesh(canvasTex(c), pw, ph);
    return { obj: mesh, w, h: w * oh / ow, mats: [mesh.material] };
  };

  /* ---------- video (ceo, u originalnom odnosu strana) ---------- */
  S.builders.video = function (cfg, card, item) {
    const url = card.env.assetUrl(cfg.src);
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.muted = true; v.loop = cfg.loop !== false; v.preload = 'auto';
    if (url) v.src = url;
    const tex = new THREE.VideoTexture(v); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    let native = cfg.nativeRatio || 16 / 9;
    const grp = new THREE.Group();
    const back = planeMesh(null, 1, 1); back.userData.nohit = true;
    const vid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    vid.position.z = 0.0008;
    const icon = planeMesh(null, 1, 1); icon.position.z = 0.0016; icon.userData.nohit = true;
    grp.add(back, vid, icon);
    const iconTex = {};
    const mkIcon = (muted) => {
      const c = mk(96, 96), x = c.getContext('2d');
      x.fillStyle = 'rgba(20,16,14,.62)'; x.beginPath(); x.arc(48, 48, 46, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(26, 40); x.lineTo(38, 40); x.lineTo(52, 28); x.lineTo(52, 68); x.lineTo(38, 56); x.lineTo(26, 56); x.closePath(); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineCap = 'round';
      if (muted) { x.beginPath(); x.moveTo(60, 38); x.lineTo(78, 58); x.moveTo(78, 38); x.lineTo(60, 58); x.stroke(); }
      else { x.beginPath(); x.arc(54, 48, 14, -0.9, 0.9); x.stroke(); x.beginPath(); x.arc(54, 48, 26, -0.9, 0.9); x.stroke(); }
      return canvasTex(c);
    };
    iconTex.m = mkIcon(true); iconTex.u = mkIcon(false);
    const mats = [back.material, vid.material, icon.material];
    const B = { obj: grp, w: cfg.w || 0.4, h: (cfg.w || 0.4) * 1.5, mats, v };
    let ratio = 1.5;
    const layout = () => {
      const w = cfg.w || 0.4;
      const vr = (((Math.round((+cfg.vrot || 0) / 90) % 4) + 4) % 4), nat = vr % 2 ? 1 / native : native;
      ratio = cfg.ratio > 0 ? cfg.ratio : nat;
      const h = w * ratio, bd = (cfg.border || 0) * w, pad = cfg.shadow === false ? 0 : w * 0.07;
      B.w = w; B.h = h;
      const R = 400, cw = R, ch = Math.round(R * ratio);
      const rr = (cfg.radius === undefined ? 0.03 : cfg.radius) * R;
      const am = mk(256, Math.round(256 * ratio)), ax = am.getContext('2d');
      ax.fillStyle = '#000'; ax.fillRect(0, 0, am.width, am.height); ax.fillStyle = '#fff'; roundRect(ax, 0, 0, am.width, am.height, rr * 256 / R); ax.fill();
      if (vid.material.alphaMap) vid.material.alphaMap.dispose();
      vid.material.alphaMap = canvasTex(am); vid.material.alphaMap.colorSpace = THREE.NoColorSpace; vid.material.needsUpdate = true;
      vid.scale.set(w, h, 1);
      // senka + okvir
      const k = cw / (w + 2 * bd), P = Math.round(pad * k) + 2;
      const bc = mk(Math.round((w + 2 * bd) * k) + P * 2, Math.round((h + 2 * bd) * k) + P * 2), bx = bc.getContext('2d');
      if (cfg.shadow !== false) { bx.shadowColor = 'rgba(30,20,10,.42)'; bx.shadowBlur = P * 0.6; bx.shadowOffsetY = P * 0.22; }
      bx.fillStyle = bd ? (cfg.borderColor || '#fff') : '#000';
      roundRect(bx, P, P, bc.width - P * 2, bc.height - P * 2, rr * k / R * R * (1 + bd / w)); bx.fill();
      if (back.material.map) back.material.map.dispose();
      back.material.map = canvasTex(bc); back.material.needsUpdate = true;
      back.scale.set(bc.width / k, bc.height / k, 1);
      // izrezivanje kad je zadat odnos koji se razlikuje od originala
      tex.repeat.set(1, 1); tex.offset.set(0, 0); tex.center.set(0.5, 0.5); tex.rotation = -vr * Math.PI / 2;
      if (!vr && cfg.ratio > 0 && Math.abs(cfg.ratio - nat) > 0.01) {
        const a = 1 / ratio, s = 1 / nat;
        if (a < s) { tex.repeat.x = a / s; tex.offset.x = (1 - tex.repeat.x) * 0.5; }
        else { tex.repeat.y = s / a; tex.offset.y = (1 - tex.repeat.y) * (1 - (cfg.focus === undefined ? 0.5 : cfg.focus)); }
      }
      const is = Math.min(w * 0.16, 0.07);
      icon.scale.set(is, is, 1); icon.position.set(w / 2 - is * 0.75, -h / 2 + is * 0.75, 0.0016);
      icon.visible = cfg.soundIcon !== false;
      icon.material.map = v.muted ? iconTex.m : iconTex.u; icon.material.needsUpdate = true;
    };
    v.addEventListener('loadedmetadata', () => {
      if (v.videoWidth) { native = v.videoHeight / v.videoWidth; cfg.nativeRatio = native; layout(); if (card.env.hooks && card.env.hooks.relayout) card.env.hooks.relayout(card); }
    });
    layout();
    const play = () => { try { const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; syncIcon(); try { v.play(); } catch (e) { /* */ } }); } catch (e) { /* autoplay blokiran */ } };
    const syncIcon = () => { icon.material.map = v.muted ? iconTex.m : iconTex.u; icon.material.needsUpdate = true; };
    const exclusive = () => card.cfg.videoMode !== 'independent';
    const poster = () => { try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch (e) { /* nije spreman */ } };
    v.addEventListener('seeked', () => { tex.needsUpdate = true; });
    B.activate = () => { if (exclusive()) { v.muted = false; syncIcon(); } play(); };
    B.deactivate = () => { if (exclusive()) { v.pause(); v.muted = true; syncIcon(); } };
    B.onShow = () => {
      try { v.currentTime = 0; } catch (e) { /* nije spreman */ }
      if (cfg.startOn === 'touch') { v.pause(); poster(); } else if (cfg.autoplay !== false) card.activateVideo(item);
    };
    B.onReset = B.onHide = () => { v.pause(); if (exclusive()) v.muted = true; syncIcon(); if (cfg.startOn === 'touch' && !card.env.layoutMode) poster(); else { try { v.currentTime = 0; } catch (e) { /* nije spreman */ } } };
    B.update = () => { if (card.env.layoutMode && v.readyState >= 2) tex.needsUpdate = true; };
    B.toggleSound = () => { v.muted = !v.muted; syncIcon(); card.toast(v.muted ? 'Zvuk isključen' : 'Zvuk uključen'); play(); };
    B.togglePlay = () => { if (v.paused) play(); else v.pause(); };
    B.restart = () => { try { v.currentTime = 0; } catch (e) { /* */ } play(); };
    B.dispose = () => { v.pause(); v.removeAttribute('src'); v.load(); tex.dispose(); };
    if (card.env.layoutMode || cfg.startOn === 'touch') { v.addEventListener('loadeddata', () => { if (card.env.layoutMode) { try { v.currentTime = Math.min(0.2, (v.duration || 1) / 2); } catch (e) { /* */ } } else poster(); }); }
    return B;
  };

  /* ---------- tekst (slovo po slovo) ---------- */
  S.builders.text = function (cfg, card) {
    const W = 1024, pad = 36, fs = cfg.size || 110, fk = cfg.font || 'hand';
    const m = mk(W, 8).getContext('2d'); m.font = fontStr(fk, fs, cfg.weight);
    const lines = wrapText(m, cfg.text || '', W - pad * 2);
    const lh = fs * 1.16, H = Math.ceil(lines.length * lh + pad * 2);
    const c = mk(W, H), ctx = c.getContext('2d'), tex = canvasTex(c);
    const align = cfg.align || 'center';
    const chars = []; // {ch,x,y,w,i}
    lines.forEach((ln, li) => {
      const total = m.measureText(ln).width, x0 = align === 'left' ? pad : align === 'right' ? W - pad - total : (W - total) / 2;
      Array.from(ln).forEach((ch, ci) => { chars.push({ ch, x: x0 + m.measureText(ln.slice(0, ci)).width, w: m.measureText(ch).width, y: pad + lh * li + fs * 0.82 }); });
    });
    const mode = (cfg.enter && cfg.enter.anim) || '', stg = (cfg.enter && cfg.enter.stagger) || 70;
    const draw = (lt) => {
      ctx.clearRect(0, 0, W, H);
      if (cfg.bg) { ctx.fillStyle = cfg.bgColor || 'rgba(255,255,255,.9)'; roundRect(ctx, 6, 6, W - 12, H - 12, fs * 0.4); ctx.fill(); }
      ctx.font = fontStr(fk, fs, cfg.weight); ctx.textBaseline = 'alphabetic';
      if (cfg.shadow) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5; }
      chars.forEach((o, i) => {
        let p = 1;
        if (mode === 'letters' || mode === 'typewriter') p = clamp((lt - i * stg) / (mode === 'typewriter' ? 1 : 420));
        else if (mode === 'words') p = clamp((lt - (o.wi || 0) * stg * 3) / 420);
        if (p <= 0) return;
        const s = mode === 'letters' ? 0.7 + 0.3 * S.util.E.back(p) : 1;
        ctx.save(); ctx.globalAlpha = mode === 'typewriter' ? 1 : clamp(p * 1.6);
        ctx.translate(o.x + o.w / 2, o.y + (mode === 'letters' ? (1 - S.util.E.out(p)) * fs * 0.4 : 0)); ctx.scale(s, s);
        if (cfg.stroke) { ctx.lineWidth = cfg.stroke; ctx.strokeStyle = cfg.strokeColor || '#fff'; ctx.lineJoin = 'round'; ctx.strokeText(o.ch, -o.w / 2, 0); }
        ctx.fillStyle = cfg.color || '#2f2722'; ctx.fillText(o.ch, -o.w / 2, 0); ctx.restore();
      });
      tex.needsUpdate = true;
    };
    // reči za 'words'
    let wi = 0; chars.forEach((o) => { o.wi = wi; if (o.ch === ' ') wi++; });
    const total = chars.length * stg + 500;
    const w = cfg.w || 0.6, h = w * H / W;
    const mesh = planeMesh(tex, w, h);
    const B = { obj: mesh, w, h, mats: [mesh.material], ownEnter: ['letters', 'typewriter', 'words'] };
    let done = false;
    draw(card.env.layoutMode ? 1e9 : 0);
    B.onReset = () => { done = false; draw(0); };
    B.update = (lt) => { if (card.env.layoutMode) { if (!done) { draw(1e9); done = true; } return; } if (B.ownEnter.indexOf(mode) >= 0 && lt < total && lt >= -50) { draw(lt); done = false; } else if (!done) { draw(1e9); done = true; } };
    return B;
  };

  /* ---------- oblačić (sa srcem) ---------- */
  S.builders.bubble = function (cfg, card) {
    const W = 640, pad = 46, fs = 46, fk = cfg.font || 'sans';
    const badge = cfg.badge === undefined ? 'top' : cfg.badge, icon = cfg.badgeIcon || '❤';
    const Y0 = badge === 'top' ? 56 : 18, c = mk(W, 10), ctx = c.getContext('2d');
    ctx.font = fontStr(fk, fs, 600);
    const lines = wrapText(ctx, cfg.text || '', W - pad * 2 - 30);
    const lh = fs * 1.3, bodyH = lines.length * lh + pad * 1.7, tail = cfg.tail === 'none' ? 0 : 46;
    c.height = Math.ceil(Y0 + bodyH + tail + 26);
    const x = c.getContext('2d');
    const side = cfg.tail === 'right' ? 'right' : 'left';
    x.shadowColor = 'rgba(30,20,10,.28)'; x.shadowBlur = 22; x.shadowOffsetY = 8;
    x.fillStyle = cfg.color || '#fff'; roundRect(x, 22, Y0, W - 44, bodyH, 48); x.fill();
    if (tail) { const tx = side === 'left' ? 96 : W - 96; x.beginPath(); x.moveTo(tx - 30, Y0 + bodyH - 4); x.lineTo(tx + (side === 'left' ? -22 : 22), Y0 + bodyH + tail); x.lineTo(tx + 34, Y0 + bodyH - 4); x.closePath(); x.fill(); }
    x.shadowColor = 'transparent'; x.fillStyle = cfg.textColor || '#2f2722'; x.font = fontStr(fk, fs, 600); x.textBaseline = 'middle';
    lines.forEach((l, i) => x.fillText(l, pad + 6, Y0 + pad * 0.85 + lh * (i + 0.5)));
    const drawBadge = (bx, by, r) => {
      x.shadowColor = 'rgba(30,20,10,.3)'; x.shadowBlur = 12; x.shadowOffsetY = 4; x.fillStyle = '#fff'; x.beginPath(); x.arc(bx, by, r + 7, 0, 7); x.fill(); x.shadowColor = 'transparent';
      x.fillStyle = cfg.badgeColor || '#e03b4f'; x.beginPath(); x.arc(bx, by, r, 0, 7); x.fill();
      if (icon === '❤') { x.fillStyle = '#fff'; heartPath(x, bx, by + 1, r * 0.45); x.fill(); }
      else { x.fillStyle = '#fff'; x.font = Math.round(r * 1.1) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.fillText(icon, bx, by + 2); x.textAlign = 'left'; }
    };
    if (badge === 'top') drawBadge(W * 0.55, Y0 - 4, 33);
    else if (badge === 'inline') drawBadge(side === 'left' ? W - 62 : 62, 24, 31);
    const w = cfg.w || 0.5, h = w * c.height / c.width;
    const mesh = planeMesh(canvasTex(c), w, h);
    return { obj: mesh, w, h, mats: [mesh.material] };
  };

  /* ---------- panel (portret + naslov + tekst, kao crveni panel u primeru) ---------- */
  S.builders.panel = function (cfg, card) {
    const W = 1100, pad = 44, img = cfg.image ? card.imgOf(cfg.image) : null, pw = img ? 230 : 0, tk = cfg.titleFont || 'serif';
    const m = mk(W, 10).getContext('2d'), tx = pad + (pw ? pw + 40 : 0), tw = W - tx - pad;
    m.font = fontStr('sans', 50, 500);
    const lines = cfg.text ? wrapText(m, cfg.text, tw) : [];
    const titleH = cfg.title ? 92 : 0, lh = 66, textH = titleH + lines.length * lh, H = Math.max(pw + pad * 2, textH + pad * 2);
    const c = mk(W, H + 50), x = c.getContext('2d');
    x.shadowColor = 'rgba(30,20,10,.34)'; x.shadowBlur = 24; x.shadowOffsetY = 10; x.fillStyle = cfg.color || '#b3263a'; roundRect(x, 20, 20, W - 40, H, 40); x.fill(); x.shadowColor = 'transparent';
    if (pw) { x.save(); roundRect(x, pad + 6, 20 + (H - pw) / 2, pw, pw, 36); x.clip(); drawCover(x, img, cfg.imageCrop || [0, 0, 1, 1], pad + 6, 20 + (H - pw) / 2, pw, pw); x.restore(); }
    x.fillStyle = cfg.textColor || '#fff'; let y = 20 + (H - textH) / 2;
    if (cfg.title) { x.font = fontStr(tk, 78); x.fillText(cfg.title, tx, y + 66, tw); y += titleH; }
    x.font = fontStr('sans', 50, 500); lines.forEach((l, i) => x.fillText(l, tx, y + 46 + i * lh, tw));
    const w = cfg.w || 0.9, h = w * c.height / c.width, mesh = planeMesh(canvasTex(c), w, h);
    return { obj: mesh, w, h, mats: [mesh.material] };
  };

  /* ---------- stranice (recept, sveska): dodir okreće stranu ---------- */
  S.builders.pages = function (cfg, card) {
    const W = 800, Hh = 1080, c = mk(W, Hh), x = c.getContext('2d'), tex = canvasTex(c);
    const pages = cfg.pages && cfg.pages.length ? cfg.pages : [{ heading: '', lines: [] }];
    let page = 0, flip = -1, swapped = false, dir = 1;
    const draw = () => {
      x.clearRect(0, 0, W, Hh); x.save(); x.shadowColor = 'rgba(30,20,10,.32)'; x.shadowBlur = 26; x.shadowOffsetY = 10;
      x.fillStyle = cfg.paper || '#fbf5e6'; roundRect(x, 30, 40, W - 60, Hh - 80, 14); x.fill(); x.restore();
      x.strokeStyle = 'rgba(120,150,190,.35)'; x.lineWidth = 2;
      for (let y = 290; y < Hh - 110; y += 74) { x.beginPath(); x.moveTo(70, y); x.lineTo(W - 70, y); x.stroke(); }
      x.strokeStyle = 'rgba(200,70,60,.4)'; x.beginPath(); x.moveTo(122, 90); x.lineTo(122, Hh - 70); x.stroke();
      x.fillStyle = 'rgba(233,162,59,.78)'; x.fillRect(W / 2 - 90, 18, 180, 54);
      x.fillStyle = cfg.titleColor || '#b23a2e'; x.font = fontStr('hand', 84); x.textBaseline = 'alphabetic'; x.fillText(cfg.title || '', 150, 178, W - 220);
      const pg = pages[page] || { heading: '', lines: [] };
      x.fillStyle = '#2f2722'; x.font = fontStr('hand', 58); x.fillText(pg.heading || '', 150, 262, W - 220);
      x.font = fontStr('hand', 52, 500); (pg.lines || []).forEach((l, i) => x.fillText(l, 150, 338 + i * 74, W - 210));
      x.fillStyle = 'rgba(47,39,34,.55)'; x.font = fontStr('sans', 30, 600); x.textAlign = 'center';
      x.fillText((page + 1) + ' / ' + pages.length + (pages.length > 1 ? '   dodirni za sledeću stranu' : ''), W / 2, Hh - 66); x.textAlign = 'left';
      tex.needsUpdate = true;
    };
    draw();
    const w = cfg.w || 0.6, h = w * Hh / W, mesh = planeMesh(tex, w, h);
    const B = { obj: mesh, w, h, mats: [mesh.material] };
    B.onReset = () => { page = 0; flip = -1; mesh.scale.x = 1; draw(); };
    B.nextPage = (d) => { if (flip < 0 && pages.length > 1) { flip = card.now; swapped = false; dir = d || 1; } };
    B.update = (lt, now) => {
      if (flip >= 0) {
        const f = clamp((now - flip) / 460);
        if (f >= 0.5 && !swapped) { page = (page + dir + pages.length) % pages.length; draw(); swapped = true; }
        mesh.scale.x = Math.max(0.02, Math.abs(Math.cos(f * Math.PI)));
        if (f >= 1) { flip = -1; mesh.scale.x = 1; }
      }
    };
    return B;
  };

  /* ---------- dugme / link ---------- */
  S.builders.button = function (cfg, card) {
    const W = 640, H = 170, c = mk(W, H), x = c.getContext('2d');
    x.shadowColor = 'rgba(30,20,10,.3)'; x.shadowBlur = 20; x.shadowOffsetY = 8; x.fillStyle = cfg.color || '#c4472f'; roundRect(x, 30, 24, W - 60, H - 64, (H - 64) / 2); x.fill(); x.shadowColor = 'transparent';
    x.fillStyle = cfg.textColor || '#fff'; x.font = fontStr(cfg.font || 'sans', 52, 700); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(cfg.label || 'Otvori', W / 2, 24 + (H - 64) / 2 + 3, W - 120);
    const w = cfg.w || 0.4, h = w * H / W, mesh = planeMesh(canvasTex(c), w, h);
    return { obj: mesh, w, h, mats: [mesh.material] };
  };

  /* ---------- oblik (okvir, srce, zvezda, strelica...) ---------- */
  S.builders.shape = function (cfg, card) {
    const W = 512, ratio = cfg.ratio > 0 ? cfg.ratio : 1, H = Math.round(W * ratio), pad = 24, c = mk(W + pad * 2, H + pad * 2), x = c.getContext('2d');
    const kind = cfg.shape || 'rect', lw = (cfg.strokeWidth === undefined ? 0.02 : cfg.strokeWidth) * W;
    x.lineWidth = lw; x.lineJoin = 'round'; x.lineCap = 'round'; x.fillStyle = cfg.color || '#ffd34d'; x.strokeStyle = cfg.strokeColor || '#ffffff';
    if (cfg.shadow) { x.shadowColor = 'rgba(30,20,10,.35)'; x.shadowBlur = 16; x.shadowOffsetY = 6; }
    const X = pad, Y = pad;
    if (kind === 'line') { x.beginPath(); x.moveTo(X, Y + H / 2); x.lineTo(X + W, Y + H / 2); x.strokeStyle = cfg.color || '#fff'; x.lineWidth = Math.max(4, lw); x.stroke(); }
    else if (kind === 'arrow') { x.strokeStyle = cfg.color || '#fff'; x.lineWidth = Math.max(6, lw); x.beginPath(); x.moveTo(X, Y + H / 2); x.lineTo(X + W, Y + H / 2); x.moveTo(X + W - H * 0.35, Y + H * 0.15); x.lineTo(X + W, Y + H / 2); x.lineTo(X + W - H * 0.35, Y + H * 0.85); x.stroke(); }
    else {
      const sh = kind === 'ring' ? 'circle' : kind;
      shapePath(x, sh, X + lw / 2, Y + lw / 2, W - lw, H - lw, cfg.radius === undefined ? 20 : cfg.radius * W);
      if (cfg.fill !== false && kind !== 'ring' && kind !== 'frame') x.fill();
      x.shadowColor = 'transparent'; if (lw > 0 && (cfg.stroke !== false)) x.stroke();
    }
    const w = cfg.w || 0.3, pw = w * c.width / W, h = pw * c.height / c.width, mesh = planeMesh(canvasTex(c), pw, h);
    return { obj: mesh, w, h: w * H / W, mats: [mesh.material] };
  };

  /* ---------- čestice (kontinualno dok je element vidljiv) ---------- */
  S.builders.particles = function (cfg, card, item) {
    const w = cfg.w || 0.6, ah = cfg.areaH === undefined ? 0.5 : cfg.areaH, h = w * ah;
    const grp = new THREE.Group(), B = { obj: grp, w, h, mats: [] };
    const c = mk(256, Math.max(8, Math.round(256 * ah))), x = c.getContext('2d');
    x.setLineDash([10, 8]); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(3, 3, c.width - 6, c.height - 6); x.font = '32px sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('✨ ' + (cfg.kind || 'hearts'), c.width / 2, c.height / 2);
    const guide = planeMesh(canvasTex(c), w, h); guide.userData.nohit = false; guide.visible = !!card.env.layoutMode; grp.add(guide);
    const hit = planeMesh(null, w, h, { visible: false }); hit.visible = false;
    B.update = (lt, now, dt, op) => {
      if (card.env.layoutMode || op < 0.5) return;
      const g = item.g.position, k = item.sizeMul;
      card.fx.area(cfg.kind || 'hearts', g.x, g.y, w * k, h * k, cfg.count === undefined ? 10 : cfg.count, { emoji: cfg.emoji, color: cfg.color, size: cfg.size || 1, speed: cfg.speed || 1 });
    };
    return B;
  };

  /* ---------- zvuk (nema oblik, samo pušta) ---------- */
  S.builders.audio = function (cfg, card) {
    const a = new Audio(); a.loop = cfg.loop !== false; a.volume = cfg.volume === undefined ? 0.8 : cfg.volume; const u = card.env.assetUrl(cfg.src); if (u) a.src = u;
    const c = mk(128, 128), x = c.getContext('2d'); x.fillStyle = 'rgba(40,30,25,.8)'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♪', 64, 70);
    const mesh = planeMesh(canvasTex(c), 0.1, 0.1); mesh.visible = !!card.env.layoutMode;
    const B = { obj: mesh, w: 0.1, h: 0.1, mats: [mesh.material] };
    B.onShow = () => { a.currentTime = 0; a.play().catch(() => {}); };
    B.onReset = B.onHide = () => { a.pause(); };
    B.dispose = () => { a.pause(); a.removeAttribute('src'); };
    B.toggleSound = () => { if (a.paused) a.play().catch(() => {}); else a.pause(); };
    B.togglePlay = B.toggleSound; B.restart = () => { a.currentTime = 0; a.play().catch(() => {}); };
    return B;
  };

  /* ================== ŠEMA (za editor, i dokumentacija formata) ================== */
  const F = (key, label, kind, extra) => Object.assign({ key, label, kind }, extra || {});
  const COMMON_FONTS = Object.keys(S.FONTS).map((k) => [k, S.FONTS[k].label]);
  S.ENTER_ANIMS = [['pop', 'Iskoči'], ['zoom', 'Zumiraj iz velikog'], ['grow', 'Naraste'], ['fade', 'Pojavi se (fade)'], ['flip', 'Okrene se'], ['spin', 'Zavrti se'], ['drop', 'Padne i odskoči'], ['bounce', 'Gumeno odskoči'], ['wobble', 'Zaljulja se'], ['none', 'Odmah']];
  S.TEXT_ENTER = [['letters', 'Slovo po slovo (iskaču)'], ['typewriter', 'Pisaća mašina'], ['words', 'Reč po reč']];
  S.FROMS = [['self', 'Sa svog mesta'], ['photo', 'Iz fotografije'], ['left', 'Sleva'], ['right', 'Zdesna'], ['top', 'Odozgo'], ['bottom', 'Odozdo'], ['point', 'Iz tačke (X,Y)']];
  S.IDLES = [['none', 'Miruje'], ['float', 'Lebdi'], ['bob', 'Skakuće gore-dole'], ['sway', 'Njiše se levo-desno'], ['pulse', 'Pulsira'], ['heartbeat', 'Kuca kao srce'], ['wiggle', 'Treperi'], ['swing', 'Klati se'], ['spin', 'Vrti se'], ['blink', 'Treperi (svetlo)']];
  S.TRIGGERS = [['auto', 'Odmah (po redu, sa zadrškom)'], ['tap', 'Kad se dodirne'], ['doubletap', 'Na dupli dodir'], ['longpress', 'Na dug pritisak'], ['swipe-left', 'Prevlačenje ulevo'], ['swipe-right', 'Prevlačenje udesno'], ['swipe-up', 'Prevlačenje nagore'], ['swipe-down', 'Prevlačenje nadole'], ['shake', 'Kad se protrese telefon'], ['after', 'Posle drugog elementa']];
  S.GESTURES = [['tap', 'Dodir'], ['doubletap', 'Dupli dodir'], ['longpress', 'Dug pritisak'], ['swipe-left', 'Prevlačenje ulevo'], ['swipe-right', 'Prevlačenje udesno'], ['swipe-up', 'Prevlačenje nagore'], ['swipe-down', 'Prevlačenje nadole'], ['shake', 'Protresanje telefona']];
  S.ACTIONS = [
    ['hearts', 'Srca', ''], ['confetti', 'Konfete', ''], ['stars', 'Zvezdice', ''], ['sparkles', 'Iskre', ''], ['emoji', 'Emoji fontana', 'emoji'],
    ['ripple', 'Talas na slici', ''], ['colorpop', 'Slika dobija boje', ''],
    ['activate', 'Pusti ovaj video sa zvukom (ostali staju)', 'id'], ['toggle-play', 'Pusti / pauziraj', 'id'], ['toggle-sound', 'Zvuk uključi / isključi', 'id'], ['restart', 'Pusti ispočetka', 'id'],
    ['next-page', 'Sledeća strana', 'id'], ['prev-page', 'Prethodna strana', 'id'],
    ['flip', 'Okreni', 'id'], ['bounce', 'Odskoči', 'id'], ['shake', 'Zatresi', 'id'], ['pulse', 'Pulsiraj', 'id'], ['spin', 'Zavrti', 'id'], ['jelly', 'Zaljuljaj (žele)', 'id'], ['grow', 'Povećaj / smanji', 'id'],
    ['show', 'Prikaži element', 'id'], ['hide', 'Sakrij element', 'id'], ['toggle', 'Prikaži / sakrij', 'id'],
    ['link', 'Otvori link', 'url'], ['sound', 'Pusti zvuk', 'audio'], ['vibrate', 'Vibracija', ''], ['toast', 'Prikaži poruku', 'text'], ['replay', 'Ponovi sve ispočetka', '']
  ];
  S.EFFECTS = {
    waves: { label: 'Talasanje regiona', hasRect: true, def: { type: 'waves', rect: [0.1, 0.45, 0.9, 0.8], mode: 'water', strength: 0.008, speed: 1 }, fields: [F('mode', 'Vrsta', 'select', { options: [['water', 'Voda'], ['sway', 'Njihanje na vetru (kosa, lišće)'], ['wobble', 'Žele']] }), F('strength', 'Jačina', 'range', { min: 0.002, max: 0.03, step: 0.001 }), F('speed', 'Brzina', 'range', { min: 0.2, max: 3, step: 0.1 })] },
    sparkle: { label: 'Svetlucanje', hasRect: true, def: { type: 'sparkle', amount: 0.7 }, fields: [F('amount', 'Jačina', 'range', { min: 0.1, max: 1.5, step: 0.05 })] },
    shimmer: { label: 'Prelivanje svetla', def: { type: 'shimmer', amount: 0.5 }, fields: [F('amount', 'Jačina', 'range', { min: 0.1, max: 1.5, step: 0.05 })] },
    breath: { label: 'Disanje slike', def: { type: 'breath', amount: 0.5 }, fields: [F('amount', 'Jačina', 'range', { min: 0.1, max: 2, step: 0.05 })] },
    glow: { label: 'Pulsiranje svetla', def: { type: 'glow', amount: 0.5 }, fields: [F('amount', 'Jačina', 'range', { min: 0.1, max: 2, step: 0.05 })] },
    colorpop: { label: 'Boje se pojave (iz crno-bele)', def: { type: 'colorpop', from: 'gray', delay: 300, dur: 2500 }, fields: [F('from', 'Počinje kao', 'select', { options: [['gray', 'Crno-bela'], ['sepia', 'Sepija']] }), F('dur', 'Trajanje (ms)', 'number', { min: 300, max: 8000, step: 100 })] },
    ripple: { label: 'Talas pod prstom (dodir slike)', def: { type: 'ripple' }, fields: [] }
  };

  const ID = (t) => F('id', 'ID', 'readonly');
  S.SCHEMA = {
    image: { label: 'Slika', icon: '🖼', def: { w: 0.35, border: 0.03, borderColor: '#ffffff', radius: 0.02, shape: 'rect', shadow: true, rot: 0 }, fields: [
      F('src', 'Izvor slike', 'asset-image', { allowSelf: true }), F('crop', 'Isecanje', 'crop'), F('shape', 'Oblik', 'select', { options: [['rect', 'Pravougaonik'], ['circle', 'Krug'], ['heart', 'Srce'], ['star', 'Zvezda']] }),
      F('ratio', 'Visina/širina (0 = original)', 'number', { min: 0, max: 4, step: 0.05 }), F('border', 'Okvir', 'range', { min: 0, max: 0.12, step: 0.005 }), F('borderColor', 'Boja okvira', 'color'), F('radius', 'Zaobljenost', 'range', { min: 0, max: 0.5, step: 0.005 }), F('shadow', 'Senka', 'check')], gestures: [] },
    video: { label: 'Video', icon: '🎬', def: { w: 0.5, ratio: 0, radius: 0.03, border: 0, borderColor: '#ffffff', shadow: true, loop: true, soundIcon: true, startOn: 'auto' }, fields: [
      F('src', 'Video fajl', 'asset-video'), F('vrot', 'Okreni sadržaj videa (ako je snimak kriv)', 'select', { options: [[0, 'Bez okretanja'], [90, '90° udesno'], [180, '180°'], [270, '90° ulevo']] }), F('ratio', 'Visina/širina (0 = original, ceo kadar)', 'number', { min: 0, max: 3, step: 0.05 }), F('radius', 'Zaobljenost', 'range', { min: 0, max: 0.5, step: 0.005 }), F('border', 'Okvir', 'range', { min: 0, max: 0.1, step: 0.005 }), F('borderColor', 'Boja okvira', 'color'),
      F('startOn', 'Kad počinje', 'select', { options: [['auto', 'Počinje sam kad se pojavi'], ['touch', 'Tek kad ga dodirneš / priđeš prstom']] }), F('loop', 'Ponavljaj', 'check'), F('soundIcon', 'Ikonica zvuka', 'check'), F('shadow', 'Senka', 'check')], gestures: [{ on: 'tap', do: 'activate' }, { on: 'longpress', do: 'toggle-play' }] },
    text: { label: 'Tekst', icon: 'Aa', def: { w: 0.6, text: 'Novi tekst', font: 'hand', size: 110, color: '#2f2722', align: 'center' }, fields: [
      F('text', 'Tekst', 'textarea'), F('font', 'Font', 'select', { options: COMMON_FONTS }), F('size', 'Veličina', 'range', { min: 30, max: 260, step: 2 }), F('color', 'Boja', 'color'), F('align', 'Poravnanje', 'select', { options: [['left', 'Levo'], ['center', 'Sredina'], ['right', 'Desno']] }),
      F('stroke', 'Kontura', 'range', { min: 0, max: 24, step: 1 }), F('strokeColor', 'Boja konture', 'color'), F('shadow', 'Senka', 'check'), F('bg', 'Podloga', 'check'), F('bgColor', 'Boja podloge', 'color')], gestures: [], textEnter: true },
    bubble: { label: 'Oblačić', icon: '💬', def: { w: 0.5, text: 'Poruka', badge: 'top', badgeIcon: '❤', badgeColor: '#e03b4f', tail: 'left', color: '#ffffff', textColor: '#2f2722' }, fields: [
      F('text', 'Tekst', 'textarea'), F('color', 'Boja oblačića', 'color'), F('textColor', 'Boja teksta', 'color'), F('tail', 'Repić', 'select', { options: [['left', 'Levo'], ['right', 'Desno'], ['none', 'Bez']] }),
      F('badge', 'Značka', 'select', { options: [['top', 'Gore (kao Oreo)'], ['inline', 'U uglu'], ['none', 'Bez']] }), F('badgeIcon', 'Znak u značci (srce ili emoji)', 'text'), F('badgeColor', 'Boja značke', 'color')], gestures: [{ on: 'tap', do: 'hearts' }] },
    panel: { label: 'Info panel', icon: '▭', def: { w: 0.9, title: 'Naslov', text: 'Opis ispod naslova.', color: '#b3263a', textColor: '#ffffff' }, fields: [
      F('title', 'Naslov', 'text'), F('text', 'Tekst', 'textarea'), F('color', 'Boja panela', 'color'), F('textColor', 'Boja teksta', 'color'), F('image', 'Portret (opciono)', 'asset-image', { allowSelf: true, allowNone: true }), F('imageCrop', 'Isecanje portreta', 'crop', { of: 'image' })], gestures: [] },
    pages: { label: 'Stranice (recept)', icon: '📖', def: { w: 0.6, title: 'Recept', pages: [{ heading: 'Sastojci', lines: ['2 jajeta', '200 g brašna'] }, { heading: 'Priprema', lines: ['Izmešaj sve.', 'Peci 20 min.'] }] }, fields: [
      F('title', 'Naslov', 'text'), F('pages', 'Stranice (odvoji sa --- u novom redu; prvi red = naslov strane)', 'pages')], gestures: [{ on: 'tap', do: 'next-page' }, { on: 'swipe-left', do: 'next-page' }, { on: 'swipe-right', do: 'prev-page' }] },
    button: { label: 'Dugme / link', icon: '🔗', def: { w: 0.4, label: 'Otvori', color: '#c4472f', textColor: '#ffffff' }, fields: [F('label', 'Natpis', 'text'), F('color', 'Boja', 'color'), F('textColor', 'Boja teksta', 'color')], gestures: [{ on: 'tap', do: 'link', arg: 'https://' }] },
    shape: { label: 'Oblik / okvir', icon: '◆', def: { w: 0.3, shape: 'heart', color: '#ff5d73', strokeColor: '#ffffff', strokeWidth: 0.02, fill: true, shadow: true }, fields: [
      F('shape', 'Oblik', 'select', { options: [['heart', 'Srce'], ['star', 'Zvezda'], ['circle', 'Krug'], ['ring', 'Prsten'], ['rect', 'Pravougaonik'], ['frame', 'Okvir (prazan)'], ['line', 'Linija'], ['arrow', 'Strelica']] }),
      F('color', 'Boja', 'color'), F('strokeColor', 'Boja ivice', 'color'), F('strokeWidth', 'Debljina ivice', 'range', { min: 0, max: 0.08, step: 0.002 }), F('fill', 'Popuni', 'check'), F('ratio', 'Visina/širina', 'number', { min: 0.05, max: 3, step: 0.05 }), F('shadow', 'Senka', 'check')], gestures: [] },
    particles: { label: 'Čestice', icon: '✨', def: { w: 0.7, areaH: 0.6, kind: 'hearts', count: 10, size: 1, speed: 1 }, fields: [
      F('kind', 'Vrsta', 'select', { options: [['hearts', 'Srca'], ['stars', 'Zvezdice'], ['sparkles', 'Iskre'], ['confetti', 'Konfete'], ['snow', 'Sneg'], ['rain', 'Kiša'], ['petals', 'Latice'], ['bubbles', 'Mehurići'], ['fireflies', 'Krijesnice'], ['emoji', 'Emoji']] }),
      F('emoji', 'Emoji (za vrstu Emoji)', 'text'), F('count', 'Gustina', 'range', { min: 1, max: 40, step: 1 }), F('size', 'Veličina', 'range', { min: 0.4, max: 3, step: 0.1 }), F('speed', 'Brzina', 'range', { min: 0.3, max: 3, step: 0.1 }), F('areaH', 'Visina oblasti', 'range', { min: 0.1, max: 2, step: 0.05 }), F('color', 'Boja (prazno = original)', 'color', { optional: true })], gestures: [], noRot: true },
    audio: { label: 'Zvuk / muzika', icon: '♪', def: { w: 0.1, loop: true, volume: 0.8 }, fields: [F('src', 'Audio fajl', 'asset-audio'), F('loop', 'Ponavljaj', 'check'), F('volume', 'Jačina', 'range', { min: 0, max: 1, step: 0.05 })], gestures: [], noSize: true }
  };

  S.uid = (p) => (p || 'it') + '_' + Math.random().toString(36).slice(2, 8);
  S.newItem = function (type, x, y) {
    const sc = S.SCHEMA[type];
    return Object.assign({ id: S.uid('it'), type, x: x === undefined ? 0.5 : x, y: y === undefined ? 0.5 : y, rot: 0, enter: { anim: 'pop', from: 'self', delay: 0, dur: 600 }, idle: { anim: 'none' }, trigger: { on: 'auto' }, gestures: JSON.parse(JSON.stringify(sc.gestures || [])) }, JSON.parse(JSON.stringify(sc.def)));
  };
  S.newCard = function (imageKey) { return { id: S.uid('card'), name: 'Nova fotografija', image: imageKey, effects: [], gestures: [{ on: 'doubletap', target: 'photo', do: 'hearts' }], items: [] }; };
  S.newProject = function () { return { format: 'ar-studio', version: 1, name: 'Moj AR projekat', cards: [], targets: null }; };
})(window);
