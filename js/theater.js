/* theater.js — محرّك المشهد: خيمة جزائرية + شخصيتان (الشيخ والعجوز) + حركات */
(function (g) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const backOut = (t) => { t = clamp(t, 0, 1); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  // ===== المفردات المسموحة (تستعملها normalize و prompt) =====
  const LISTS = {
    emotion: ['neutral', 'happy', 'laugh', 'surprised', 'thinking', 'worried', 'angry', 'sly', 'love'],
    gesture: ['none', 'raise', 'point', 'wave', 'clap', 'hold_cup', 'shake'],
    camera: ['wide', 'focus', 'push'],
    ambience: ['night', 'dusk', 'day'],
    role: ['sheikh', 'ajouz'],
    phase: ['intro', 'story', 'outro'],
    costume: ['general', 'kabyle', 'chaoui', 'sahara'],
  };

  // ===== أزياء تقليدية =====
  const COSTUMES = {
    general: {
      label: 'عام (الوسط)',
      sheikh: { robe: '#e8dcc0', robeShade: '#c9b995', cloak: '#f6f1e4', cloakShade: '#d8cfba', head: 'turban', wrapA: '#fbf8f0', wrapB: '#d9d2c0', accent: '#b8923a' },
      ajouz: { dress: '#7b2d4f', dressShade: '#5b1e3a', shawl: '#e9b949', shawlShade: '#c4912b', head: 'haik', scarfA: '#f6f2e8', scarfB: '#d8d0bd', sash: '#c0392b', jewel: '#d7dbe0' },
    },
    kabyle: {
      label: 'قبائلي',
      sheikh: { robe: '#f2ecda', robeShade: '#d3c9ae', cloak: '#e6dfcb', cloakShade: '#c4baa0', head: 'chechia', wrapA: '#ffffff', wrapB: '#ddd6c4', accent: '#c0392b' },
      ajouz: { dress: '#d9a21b', dressShade: '#a87a10', shawl: '#c0392b', shawlShade: '#8e2a20', head: 'fouta', scarfA: '#c0392b', scarfB: '#f0c330', sash: '#2f6f3e', jewel: '#e3e6ea' },
    },
    chaoui: {
      label: 'شاوي',
      sheikh: { robe: '#d8c9a8', robeShade: '#b5a37e', cloak: '#6a4a33', cloakShade: '#4d3322', head: 'turban', wrapA: '#e9dcc0', wrapB: '#bba98a', accent: '#8a5a2b' },
      ajouz: { dress: '#262647', dressShade: '#17172f', shawl: '#8e1f35', shawlShade: '#66142a', head: 'melhfa', scarfA: '#262647', scarfB: '#8e1f35', sash: '#d9a21b', jewel: '#e3e6ea' },
    },
    sahara: {
      label: 'صحراوي',
      sheikh: { robe: '#3c6db3', robeShade: '#294f89', cloak: '#2a4f8f', cloakShade: '#1c3a6c', head: 'cheche', wrapA: '#1f2f72', wrapB: '#15215a', accent: '#d9a21b' },
      ajouz: { dress: '#3a68b8', dressShade: '#274c8c', shawl: '#f0c330', shawlShade: '#c79a14', head: 'melhfa', scarfA: '#2b4fa0', scarfB: '#f0c330', sash: '#c0392b', jewel: '#e3e6ea' },
    },
  };
  const SKIN = { sheikh: ['#d9a273', '#b9814f'], ajouz: ['#d9a37c', '#b8825c'] };

  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU); }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // ===== الخلفية: خيمة =====
  function drawSky(c, cx, top, bot, ow, amb, t) {
    const x0 = cx - ow / 2;
    const gr = c.createLinearGradient(0, top, 0, bot);
    if (amb === 'night') { gr.addColorStop(0, '#070b24'); gr.addColorStop(1, '#27346f'); }
    else if (amb === 'dusk') { gr.addColorStop(0, '#4a2f6b'); gr.addColorStop(0.55, '#d9663f'); gr.addColorStop(1, '#f5b25a'); }
    else { gr.addColorStop(0, '#6fb6ee'); gr.addColorStop(1, '#d8f0fb'); }
    c.fillStyle = gr; c.fillRect(x0 - 4, top, ow + 8, bot - top);
    const R = rnd(7);
    if (amb === 'night') {
      for (let i = 0; i < 38; i++) {
        const sx = x0 + R() * ow, sy = top + R() * (bot - top) * 0.62, tw = 0.5 + 0.5 * Math.sin(t * (1 + R() * 2) + i);
        c.fillStyle = `rgba(255,248,220,${0.35 + 0.65 * tw})`; c.fillRect(sx, sy, 1.6, 1.6);
      }
      c.save(); c.beginPath(); c.arc(cx + ow * 0.22, top + 90, 17, 0, TAU); c.clip();
      c.beginPath(); c.rect(cx, top, ow, 200); c.moveTo(cx + ow * 0.22 + 23, top + 85); c.arc(cx + ow * 0.22 + 8, top + 85, 15, 0, TAU);
      c.fillStyle = '#f5ecc0'; c.fill('evenodd'); c.restore();
    } else if (amb === 'dusk') {
      const sg = c.createRadialGradient(cx, bot - 70, 4, cx, bot - 70, 80);
      sg.addColorStop(0, 'rgba(255,240,170,1)'); sg.addColorStop(0.3, 'rgba(255,190,90,.7)'); sg.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = sg; c.fillRect(x0, bot - 160, ow, 160);
      c.fillStyle = '#fff2b8'; c.beginPath(); c.arc(cx, bot - 70, 20, 0, TAU); c.fill();
    } else {
      c.fillStyle = '#fff6c9'; c.beginPath(); c.arc(cx - ow * 0.2, top + 110, 22, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.9)';
      for (let i = 0; i < 3; i++) { const px = x0 + ((t * 4 + i * 70) % (ow + 80)) - 40, py = top + 70 + i * 34; ell(c, px, py, 26, 8); c.fill(); ell(c, px + 14, py - 6, 16, 8); c.fill(); }
    }
    // كثبان
    const dune = amb === 'night' ? ['#1a2250', '#10163a'] : amb === 'dusk' ? ['#9a4a3c', '#6d3330'] : ['#e0b86f', '#c99a4f'];
    c.fillStyle = dune[0]; c.beginPath(); c.moveTo(x0, bot);
    for (let x = 0; x <= ow; x += 8) c.lineTo(x0 + x, bot - 70 + 22 * Math.sin(x / 38) - x * 0.05);
    c.lineTo(x0 + ow, bot); c.fill();
    c.fillStyle = dune[1]; c.beginPath(); c.moveTo(x0, bot);
    for (let x = 0; x <= ow; x += 8) c.lineTo(x0 + x, bot - 36 + 14 * Math.sin(x / 26 + 2));
    c.lineTo(x0 + ow, bot); c.fill();
    // نخلة
    c.strokeStyle = dune[1]; c.lineWidth = 3; c.beginPath(); c.moveTo(x0 + 24, bot - 38); c.quadraticCurveTo(x0 + 28, bot - 90, x0 + 22, bot - 118); c.stroke();
    for (let i = 0; i < 5; i++) { const a = -2.6 + i * 0.5; c.beginPath(); c.moveTo(x0 + 22, bot - 118); c.quadraticCurveTo(x0 + 22 + Math.cos(a) * 18, bot - 130 + Math.sin(a) * 6, x0 + 22 + Math.cos(a) * 30, bot - 118 - Math.sin(a) * -14); c.stroke(); }
  }

  function drawTent(c, L, S) {
    const WW = L.WW, cx = WW / 2, amb = S.ambience, t = S.t;
    // الجدار
    const wg = c.createLinearGradient(0, 0, 0, 440);
    wg.addColorStop(0, '#5e2817'); wg.addColorStop(1, '#8c4829');
    c.fillStyle = wg; c.fillRect(-2, 0, WW + 4, 446);
    for (let x = 0, i = 0; x < WW; x += 26, i++) { if (i % 2) { c.fillStyle = 'rgba(255,214,160,.07)'; c.fillRect(x, 0, 26, 446); } }
    // شريط زخرفي
    c.fillStyle = '#d9b35a'; c.fillRect(-2, 318, WW + 4, 3);
    for (let x = 0; x < WW; x += 18) {
      c.fillStyle = (x / 18) % 2 ? '#f0e2b8' : '#1f2f72';
      c.beginPath(); c.moveTo(x, 322); c.lineTo(x + 9, 336); c.lineTo(x + 18, 322); c.fill();
    }
    c.fillStyle = '#d9b35a'; c.fillRect(-2, 338, WW + 4, 3);
    // فتحة الخيمة
    const ow = 170, r = ow / 2, x0 = cx - r, top = 64, bot = 436;
    c.save(); c.beginPath(); c.moveTo(x0, bot); c.lineTo(x0, top + r); c.arc(cx, top + r, r, Math.PI, 0); c.lineTo(x0 + ow, bot); c.closePath(); c.clip();
    drawSky(c, cx, top, bot, ow, amb, t); c.restore();
    c.strokeStyle = '#3a2012'; c.lineWidth = 7; c.beginPath(); c.moveTo(x0, bot); c.lineTo(x0, top + r); c.arc(cx, top + r, r, Math.PI, 0); c.lineTo(x0 + ow, bot); c.stroke();
    c.strokeStyle = '#d9b35a'; c.lineWidth = 2; c.stroke();
    // ستائر مربوطة
    for (const s of [-1, 1]) {
      const bx = cx + s * (r + 2);
      c.fillStyle = '#ead9b0'; c.beginPath();
      c.moveTo(bx - s * 30, 54); c.lineTo(bx + s * 6, 54);
      c.bezierCurveTo(bx + s * 2, 150, bx - s * 4, 215, bx - s * 2, 262);
      c.bezierCurveTo(bx + s * 22, 330, bx + s * 26, 400, bx + s * 8, 438);
      c.lineTo(bx - s * 44, 438);
      c.bezierCurveTo(bx - s * 52, 360, bx - s * 40, 310, bx - s * 22, 264);
      c.bezierCurveTo(bx - s * 36, 200, bx - s * 40, 120, bx - s * 30, 54); c.fill();
      c.strokeStyle = 'rgba(160,90,40,.55)'; c.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(bx - s * (6 + i * 9), 60); c.bezierCurveTo(bx - s * (6 + i * 9) + s * 2, 160, bx - s * (8 + i * 9), 220, bx - s * (4 + i * 9), 262); c.stroke(); }
      c.fillStyle = '#c0392b'; c.fillRect(bx - s * 24, 258, 30, 8);
      c.fillStyle = '#d9b35a'; c.fillRect(bx - s * 24, 260, 30, 2);
    }
    // سقف
    c.fillStyle = '#1f2a5c'; c.fillRect(-2, 0, WW + 4, 40);
    c.fillStyle = '#d9b35a'; c.fillRect(-2, 36, WW + 4, 4);
    for (let x = 0, i = 0; x < WW + 26; x += 26, i++) { c.fillStyle = i % 2 ? '#8c2a2a' : '#1f2a5c'; c.beginPath(); c.arc(x, 40, 13, 0, Math.PI); c.fill(); c.fillStyle = '#d9b35a'; c.fillRect(x - 1, 12, 2, 2); }
    // أعمدة
    for (const px of [10, WW - 10]) {
      const pg = c.createLinearGradient(px - 7, 0, px + 7, 0); pg.addColorStop(0, '#2b170c'); pg.addColorStop(0.5, '#6b3d1f'); pg.addColorStop(1, '#2b170c');
      c.fillStyle = pg; c.fillRect(px - 7, 0, 14, 446);
    }
  }

  function drawFloor(c, L, S) {
    const WW = L.WW;
    const fg = c.createLinearGradient(0, 440, 0, 640); fg.addColorStop(0, '#6e1424'); fg.addColorStop(1, '#8e2234');
    c.fillStyle = fg; c.fillRect(-2, 440, WW + 4, 202);
    const sh = c.createLinearGradient(0, 436, 0, 470); sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sh; c.fillRect(-2, 436, WW + 4, 34);
    // إطار الزربية
    c.fillStyle = '#d9b35a'; c.fillRect(-2, 462, WW + 4, 4);
    c.fillStyle = '#1f2f72'; c.fillRect(-2, 466, WW + 4, 12);
    for (let x = 0; x < WW; x += 14) { c.fillStyle = '#f0e2b8'; c.fillRect(x + 4, 470, 5, 4); }
    c.fillStyle = '#d9b35a'; c.fillRect(-2, 478, WW + 4, 3);
    // معينات بربرية
    const rowY = [520, 575, 620];
    rowY.forEach((y, ri) => {
      const sz = 15 + ri * 3, step = sz * 3.2;
      for (let x = -step / 2 + (ri % 2) * step / 2; x < WW + step; x += step) {
        c.fillStyle = '#1f2f72'; c.beginPath(); c.moveTo(x, y - sz); c.lineTo(x + sz, y); c.lineTo(x, y + sz); c.lineTo(x - sz, y); c.fill();
        c.fillStyle = '#f0e2b8'; c.beginPath(); c.moveTo(x, y - sz * 0.55); c.lineTo(x + sz * 0.55, y); c.lineTo(x, y + sz * 0.55); c.lineTo(x - sz * 0.55, y); c.fill();
        c.fillStyle = '#c0392b'; c.beginPath(); c.arc(x, y, sz * 0.18, 0, TAU); c.fill();
        c.fillStyle = '#d9b35a'; c.fillRect(x + step / 2 - 2, y - 2, 4, 4);
      }
    });
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1;
    for (let y = 486; y < 640; y += 6) { c.beginPath(); c.moveTo(0, y); c.lineTo(WW, y); c.stroke(); }
  }

  function drawTray(c, L, S) {
    const x = L.WW / 2, y = 500, t = S.t;
    c.fillStyle = 'rgba(0,0,0,.28)'; ell(c, x, y + 16, 66, 10); c.fill();
    c.fillStyle = '#7a4b1c'; c.fillRect(x - 40, y + 2, 5, 14); c.fillRect(x + 35, y + 2, 5, 14);
    const tg = c.createLinearGradient(x - 60, 0, x + 60, 0); tg.addColorStop(0, '#9c6a2c'); tg.addColorStop(0.5, '#e6b85c'); tg.addColorStop(1, '#9c6a2c');
    c.fillStyle = tg; ell(c, x, y, 60, 13); c.fill(); c.strokeStyle = '#6d4516'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = 'rgba(100,60,20,.55)'; ell(c, x, y, 46, 9); c.stroke();
    // إبريق
    const px = x - 16;
    c.fillStyle = '#d7dbe0'; rr(c, px - 11, y - 28, 22, 24, 7); c.fill();
    c.fillStyle = '#b7bcc4'; c.beginPath(); c.moveTo(px - 8, y - 28); c.lineTo(px, y - 40); c.lineTo(px + 8, y - 28); c.fill();
    c.fillStyle = '#d9b35a'; c.beginPath(); c.arc(px, y - 41, 3, 0, TAU); c.fill();
    c.strokeStyle = '#b7bcc4'; c.lineWidth = 3; c.beginPath(); c.moveTo(px + 11, y - 22); c.quadraticCurveTo(px + 26, y - 30, px + 30, y - 40); c.stroke();
    c.strokeStyle = '#9aa0a8'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(px - 11, y - 24); c.quadraticCurveTo(px - 22, y - 20, px - 11, y - 10); c.stroke();
    // كؤوس
    for (const gx of [x + 18, x + 34]) {
      c.fillStyle = 'rgba(210,140,40,.85)'; rr(c, gx - 5, y - 16, 10, 13, 2); c.fill();
      c.fillStyle = '#d9b35a'; c.fillRect(gx - 5, y - 16, 10, 2);
    }
    // بخار
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2.2; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const ph = t * 1.3 + i * 2, sx = px + 30 + (i - 1) * 4;
      c.beginPath(); c.moveTo(sx, y - 44);
      c.bezierCurveTo(sx + 6 * Math.sin(ph), y - 56, sx - 6 * Math.sin(ph + 1), y - 66, sx + 4 * Math.sin(ph + 2), y - 80 - (ph % 3) * 2);
      c.globalAlpha = 0.5 + 0.3 * Math.sin(ph); c.stroke(); c.globalAlpha = 1;
    }
    c.lineCap = 'butt';
  }

  function drawLantern(c, L, S) {
    const x = L.WW / 2, t = S.t, y = 96;
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 40); c.lineTo(x, y - 6); c.stroke();
    const fl = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3);
    c.fillStyle = '#c99a2e'; c.beginPath(); c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y - 6); c.lineTo(x + 12, y + 4); c.lineTo(x - 12, y + 4); c.fill();
    c.fillStyle = `rgba(255,${Math.round(190 * fl + 40)},90,.95)`; rr(c, x - 11, y + 4, 22, 34, 6); c.fill();
    c.strokeStyle = '#7a5a14'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x - 4, y + 4); c.lineTo(x - 4, y + 38); c.moveTo(x + 4, y + 4); c.lineTo(x + 4, y + 38); c.stroke();
    c.fillStyle = '#c99a2e'; c.beginPath(); c.moveTo(x - 12, y + 38); c.lineTo(x + 12, y + 38); c.lineTo(x + 6, y + 46); c.lineTo(x - 6, y + 46); c.fill();
    if (S.ambience !== 'day') {
      const a = S.ambience === 'night' ? 0.55 : 0.3;
      c.save(); c.globalCompositeOperation = 'lighter';
      const gr = c.createRadialGradient(x, y + 22, 4, x, y + 22, 230 * fl);
      gr.addColorStop(0, `rgba(255,190,90,${a * fl})`); gr.addColorStop(1, 'rgba(255,150,40,0)');
      c.fillStyle = gr; c.fillRect(x - 260, y - 200, 520, 520); c.restore();
    }
  }

  // ===== الشخصيات =====
  function handTargets(gesture, speaking, t, f) {
    // a = اليد الأمامية (نحو الشريك)  b = الخلفية
    let a = { x: f * 46, y: -34 }, b = { x: -f * 46, y: -34 }, cup = false;
    const w = Math.sin(t * 6);
    switch (gesture) {
      case 'raise': a = { x: f * 62, y: -172 + 6 * Math.sin(t * 3) }; break;
      case 'point': a = { x: f * 100, y: -150 + 4 * Math.sin(t * 4) }; break;
      case 'wave': a = { x: f * 72, y: -190 + 3 * Math.sin(t * 2) }; a.x += 12 * w; break;
      case 'shake': a = { x: f * 56 + 6 * Math.sin(t * 16), y: -160 }; break;
      case 'clap': { const o = 12 + 10 * Math.abs(Math.sin(t * 7)); a = { x: f * 4 + o, y: -122 }; b = { x: f * 4 - o, y: -122 }; break; }
      case 'hold_cup': a = { x: f * 44, y: -108 + 2 * Math.sin(t * 2) }; cup = true; break;
      default:
        if (speaking) { a = { x: f * 52 + 6 * Math.sin(t * 3.1), y: -62 + 14 * Math.sin(t * 4.3) }; b = { x: -f * 50, y: -40 + 5 * Math.sin(t * 3.7) }; }
    }
    return { a, b, cup };
  }

  function drawArm(c, sx, sy, hx, hy, side, sleeve, cuff, skin) {
    const mx = (sx + hx) / 2 + side * 14, my = (sy + hy) / 2 + 22;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = sleeve; c.lineWidth = 24; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(mx, my, hx, hy); c.stroke();
    c.strokeStyle = cuff; c.lineWidth = 3; c.beginPath(); c.moveTo(sx, sy + 1); c.quadraticCurveTo(mx, my + 1, hx, hy + 1); c.stroke();
    c.fillStyle = skin; ell(c, hx, hy - 1, 9, 9.5); c.fill();
    c.lineCap = 'butt';
  }

  function drawMouth(c, y, open, smile, emo, aged) {
    const w = 11 + smile * 3;
    if (emo === 'surprised') { c.fillStyle = '#4a1515'; ell(c, 0, y + 3, 5.5, 4 + open * 5); c.fill(); return; }
    const laugh = emo === 'laugh';
    const o = laugh ? Math.max(open, 0.55 + 0.35 * Math.abs(Math.sin(g.__t * 14 || 0))) : open;
    if (o > 0.07) {
      const h = 1.5 + o * 10;
      c.fillStyle = '#4a1515'; c.beginPath();
      c.moveTo(-w, y - smile * 2); c.quadraticCurveTo(0, y - 1 + smile * 1.5, w, y - smile * 2);
      c.quadraticCurveTo(0, y + h * 1.9 + smile * 1.5, -w, y - smile * 2); c.fill();
      c.save(); c.clip();
      c.fillStyle = '#d9707a'; ell(c, 0, y + h * 1.4, 6, h * 0.6); c.fill();
      c.restore();
      if (laugh) { c.fillStyle = '#fff'; c.fillRect(-4, y - 1.2, 3, 2.2); c.fillRect(1, y - 1.2, 3, 2.2); }
    } else {
      c.strokeStyle = '#6a2a22'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-w, y - smile * 2); c.quadraticCurveTo(0, y + smile * 4 + (emo === 'angry' || emo === 'worried' ? -2 : 0), w, y - smile * 2); c.stroke(); c.lineCap = 'butt';
    }
  }

  function drawEye(c, x, y, st, P) {
    const emo = st.emotion;
    c.strokeStyle = '#2b1810'; c.lineCap = 'round';
    if (emo === 'laugh') { c.lineWidth = 2.6; c.beginPath(); c.arc(x, y + 3, 6, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); c.lineCap = 'butt'; return; }
    let ry = st.blink ? 0.8 : 5.4;
    if (emo === 'surprised') ry = st.blink ? 0.8 : 7.2;
    if (emo === 'sly' || emo === 'thinking') ry *= 0.62;
    if (emo === 'worried') ry *= 0.9;
    c.fillStyle = '#fbf6ea'; ell(c, x, y, 7.4, ry); c.fill();
    if (!st.blink) {
      c.save(); ell(c, x, y, 7.4, ry); c.clip();
      c.fillStyle = '#3a2214'; c.beginPath(); c.arc(x + st.gx, y + st.gy, 3.5, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + st.gx + 1.2, y + st.gy - 1.2, 1, 0, TAU); c.fill();
      c.restore();
    }
    c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 7.6, Math.max(0.6, ry), 0, Math.PI, TAU); c.stroke();
    c.strokeStyle = 'rgba(80,40,20,.45)'; c.lineWidth = 1.2;
    const s = Math.sign(x) || 1;
    c.beginPath(); c.moveTo(x + s * 9, y - 2); c.lineTo(x + s * 13, y - 4); c.moveTo(x + s * 9, y + 1); c.lineTo(x + s * 14, y + 1.5); c.moveTo(x + s * 9, y + 4); c.lineTo(x + s * 13, y + 6); c.stroke();
    c.lineCap = 'butt';
  }

  const BROWS = {
    neutral: [[-17, -18], [-17, -18]], happy: [[-19, -21], [-19, -21]], laugh: [[-21, -23], [-21, -23]],
    surprised: [[-25, -25], [-25, -25]], worried: [[-23, -16], [-23, -16]], angry: [[-14, -20], [-14, -20]],
    thinking: [[-16, -17], [-24, -25]], sly: [[-19, -22], [-15, -16]],
  };
  function drawBrows(c, emo, color, thick) {
    const B = BROWS[emo] || BROWS.neutral;
    c.strokeStyle = color; c.lineWidth = thick; c.lineCap = 'round';
    [-1, 1].forEach((s, i) => {
      const [yi, yo] = B[i];
      c.beginPath(); c.moveTo(s * 3.5, yi); c.quadraticCurveTo(s * 10, Math.min(yi, yo) - 2.5, s * 18, yo); c.stroke();
    });
    c.lineCap = 'butt';
  }

  // غطاء رأس العجوز (خلف الرأس)
  function scarfBack(c, P, kind) {
    c.save();
    c.beginPath(); c.moveTo(-36, -8); c.bezierCurveTo(-46, -50, -20, -62, 0, -62); c.bezierCurveTo(20, -62, 46, -50, 36, -8);
    c.bezierCurveTo(44, 30, 56, 62, 52, 84); c.lineTo(-52, 84); c.bezierCurveTo(-56, 62, -44, 30, -36, -8); c.closePath();
    c.fillStyle = P.scarfA; c.fill();
    if (kind === 'fouta') { c.clip(); for (let x = -60; x < 60; x += 12) { c.fillStyle = (x / 12) % 2 ? P.scarfB : P.scarfA; c.fillRect(x, -70, 6, 170); } c.fillStyle = '#2f6f3e'; for (let y = -60; y < 90; y += 30) c.fillRect(-60, y, 120, 3); }
    else if (kind === 'melhfa') { c.clip(); c.fillStyle = P.scarfB; c.fillRect(-60, 60, 120, 8); c.fillRect(-60, 72, 120, 4); }
    else { c.clip(); c.strokeStyle = P.scarfB; c.lineWidth = 1.5; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-40 + i * 20, -40); c.quadraticCurveTo(-46 + i * 22, 20, -48 + i * 24, 84); c.stroke(); } }
    c.restore();
  }
  function scarfFront(c, P, kind, skinShade) {
    c.beginPath(); c.moveTo(-35, -2); c.bezierCurveTo(-42, -40, -22, -52, 0, -52); c.bezierCurveTo(22, -52, 42, -40, 35, -2);
    c.bezierCurveTo(33, -22, 22, -30, 0, -29); c.bezierCurveTo(-22, -30, -33, -22, -35, -2); c.closePath();
    c.fillStyle = P.scarfA; c.fill();
    c.strokeStyle = skinShade; c.globalAlpha = 0.5; c.lineWidth = 1.5; c.stroke(); c.globalAlpha = 1;
    if (kind === 'fouta') {
      c.fillStyle = P.scarfB; c.fillRect(-30, -44, 60, 4);
      c.strokeStyle = P.jewel; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-31, -22); c.quadraticCurveTo(0, -36, 31, -22); c.stroke();
      c.fillStyle = P.jewel; for (let i = -4; i <= 4; i++) { c.beginPath(); c.arc(i * 7, -28 + Math.abs(i) * 1.2 + 2, 2.2, 0, TAU); c.fill(); }
    } else if (kind === 'melhfa') {
      c.strokeStyle = P.scarfB; c.lineWidth = 3; c.beginPath(); c.moveTo(-30, -32); c.quadraticCurveTo(0, -44, 30, -32); c.stroke();
      c.fillStyle = P.jewel; c.beginPath(); c.arc(0, -40, 3, 0, TAU); c.fill();
    } else {
      c.strokeStyle = P.scarfB; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-30, -36); c.quadraticCurveTo(0, -46, 30, -36); c.stroke();
    }
  }

  function headWear(c, P, kind) {
    if (kind === 'turban') {
      c.fillStyle = P.wrapA; ell(c, 0, -28, 39, 21); c.fill();
      c.strokeStyle = P.wrapB; c.lineWidth = 2;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(0, -30 + i * 2, 36 - i * 2, 16 - i * 2, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); }
      c.fillStyle = P.wrapB; c.beginPath(); c.ellipse(0, -16, 37, 6, 0, 0, Math.PI); c.fill();
      c.strokeStyle = P.wrapB; c.beginPath(); c.moveTo(20, -40); c.quadraticCurveTo(32, -24, 30, -8); c.stroke();
    } else if (kind === 'chechia') {
      c.fillStyle = '#b8212a'; c.beginPath(); c.moveTo(-26, -20); c.lineTo(-22, -52); c.quadraticCurveTo(0, -60, 22, -52); c.lineTo(26, -20); c.closePath(); c.fill();
      c.fillStyle = '#8f1820'; ell(c, 0, -52, 22, 5); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(0, -53); c.quadraticCurveTo(26, -50, 28, -30); c.stroke();
      c.fillStyle = '#111'; c.beginPath(); c.arc(28, -27, 4, 0, TAU); c.fill();
      c.fillStyle = P.wrapA; rr(c, -30, -26, 60, 11, 5); c.fill(); c.strokeStyle = P.wrapB; c.lineWidth = 1.5; c.stroke();
    } else if (kind === 'cheche') {
      c.fillStyle = P.wrapA; c.beginPath(); c.moveTo(-34, -12); c.bezierCurveTo(-40, -52, 40, -52, 34, -12); c.bezierCurveTo(20, -24, -20, -24, -34, -12); c.fill();
      c.fillStyle = P.wrapA; ell(c, 0, -34, 36, 18); c.fill();
      c.strokeStyle = P.wrapB; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-34 + i * 4, -22 - i); c.quadraticCurveTo(0, -48 + i * 3, 34 - i * 4, -22 - i); c.stroke(); }
      c.fillStyle = P.wrapB; c.beginPath(); c.moveTo(-34, -14); c.quadraticCurveTo(-48, 6, -40, 30); c.quadraticCurveTo(-32, 10, -30, -8); c.fill();
    }
  }

  /**
   * يرسم شخصية. المبدأ: (0,0) = مركز الجلوس على الأرض، y سالب = للأعلى.
   * f = اتجاه النظر (+1 يمين، -1 يسار)
   */
  function drawChar(c, role, x, y, f, st, costume, t) {
    if (st.emotion === 'love') st = Object.assign({}, st, { emotion: 'happy' });
    const P = (COSTUMES[costume] || COSTUMES.general)[role];
    const [skin, shade] = SKIN[role];
    const seed = role === 'sheikh' ? 0.7 : 2.9;
    const speaking = st.speaking;
    const mouth = st.mouth;
    const sc = st.scale || 1;
    const bob = speaking ? mouth * 2.4 : 0.8 * Math.sin(t * 1.6 + seed);
    const nod = st.nod || 0;
    c.save(); c.translate(x, y + bob * 0.5); c.scale(sc, sc);
    // ظل
    c.fillStyle = 'rgba(0,0,0,.28)'; ell(c, 0, 8, 74, 10); c.fill();
    const hands = handTargets(st.gesture, speaking, t, f);
    const fa = f, fb = -f;

    // --- الجسم ---
    if (role === 'sheikh') {
      c.fillStyle = P.robe; ell(c, 0, -14, 64, 20); c.fill();
      c.fillStyle = '#e3b341'; ell(c, -30, -3, 15, 7); c.fill(); ell(c, 30, -3, 15, 7); c.fill();
      c.fillStyle = P.robe; c.beginPath(); c.moveTo(-54, -10); c.bezierCurveTo(-56, -60, -44, -100, -34, -118); c.lineTo(34, -118); c.bezierCurveTo(44, -100, 56, -60, 54, -10); c.closePath(); c.fill();
      c.fillStyle = P.robeShade; c.fillRect(-1.5, -118, 3, 108);
      // النحر
      c.fillStyle = skin; c.fillRect(-9, -134, 18, 16);
      // برنوس
      for (const s of [-1, 1]) {
        c.fillStyle = P.cloak; c.beginPath(); c.moveTo(s * 6, -126); c.lineTo(s * 40, -120); c.bezierCurveTo(s * 58, -90, s * 66, -50, s * 62, -14);
        c.lineTo(s * 28, -6); c.bezierCurveTo(s * 14, -30, s * 12, -80, s * 6, -126); c.closePath(); c.fill();
        c.strokeStyle = P.cloakShade; c.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(s * (34 + i * 8), -100 + i * 6); c.quadraticCurveTo(s * (42 + i * 8), -60, s * (38 + i * 8), -20); c.stroke(); }
      }
      c.fillStyle = P.cloak; ell(c, 0, -122, 42, 12); c.fill();
      c.strokeStyle = P.cloakShade; c.lineWidth = 1.5; ell(c, 0, -122, 42, 12); c.stroke();
      if (P.head === 'cheche') { c.fillStyle = P.wrapA; ell(c, 0, -118, 30, 9); c.fill(); }
      // حاشية ذهبية
      c.strokeStyle = P.accent; c.lineWidth = 2; c.beginPath(); c.moveTo(-6, -118); c.lineTo(-6, -40); c.moveTo(6, -118); c.lineTo(6, -40); c.stroke();
    } else {
      c.fillStyle = P.dress; ell(c, 0, -14, 62, 20); c.fill();
      c.fillStyle = '#e3b341'; ell(c, -26, -3, 13, 6); c.fill(); ell(c, 26, -3, 13, 6); c.fill();
      c.fillStyle = P.dress; c.beginPath(); c.moveTo(-52, -10); c.bezierCurveTo(-54, -60, -40, -96, -30, -112); c.lineTo(30, -112); c.bezierCurveTo(40, -96, 54, -60, 52, -10); c.closePath(); c.fill();
      c.fillStyle = P.dressShade; c.fillRect(-1.5, -100, 3, 90);
      c.fillStyle = P.sash; c.fillRect(-52, -52, 104, 9); c.fillStyle = '#f0e2b8'; for (let i = -48; i < 50; i += 9) c.fillRect(i, -49, 4, 3);
      c.fillStyle = skin; c.fillRect(-8, -124, 16, 14);
      // شال على الكتفين
      c.fillStyle = P.shawl; c.beginPath(); c.moveTo(-36, -112); c.quadraticCurveTo(0, -126, 36, -112); c.lineTo(48, -70); c.quadraticCurveTo(0, -84, -48, -70); c.closePath(); c.fill();
      c.strokeStyle = P.shawlShade; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-40 + i * 4, -104 + i * 8); c.quadraticCurveTo(0, -116 + i * 8, 40 - i * 4, -104 + i * 8); c.stroke(); }
      // قلادة فضية + خمسة
      c.strokeStyle = P.jewel; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-16, -112); c.quadraticCurveTo(0, -84, 16, -112); c.stroke();
      c.fillStyle = P.jewel; for (let i = 0; i < 5; i++) { const a = i / 4; c.beginPath(); c.arc(lerp(-12, 12, a), -104 + Math.sin(a * Math.PI) * 11 - 3, 2.4, 0, TAU); c.fill(); }
      c.fillStyle = P.jewel; c.beginPath(); c.moveTo(0, -88); c.lineTo(-7, -80); c.lineTo(-5, -69); c.lineTo(5, -69); c.lineTo(7, -80); c.closePath(); c.fill();
      c.fillStyle = '#4b7bd0'; c.beginPath(); c.arc(0, -77, 2.4, 0, TAU); c.fill();
    }

    // --- الرأس ---
    c.save();
    const tilt = (st.emotion === 'thinking' ? 0.07 : st.emotion === 'sly' ? -0.05 : 0) * f + (speaking ? 0.025 * Math.sin(t * 3.2 + seed) : 0.015 * Math.sin(t * 1.3 + seed)) + (st.gaze === 'partner' ? 0.04 * f : 0);
    c.translate(0, -158 + nod * 3); c.rotate(tilt);
    if (role === 'ajouz') scarfBack(c, P, P.head);
    // آذان
    c.fillStyle = skin; ell(c, -30, 3, 5.5, 8.5); c.fill(); ell(c, 30, 3, 5.5, 8.5); c.fill();
    if (role === 'ajouz') { c.fillStyle = P.jewel; c.beginPath(); c.arc(-31, 14, 4, 0, TAU); c.fill(); c.beginPath(); c.arc(31, 14, 4, 0, TAU); c.fill(); }
    c.fillStyle = skin; ell(c, 0, 0, 30, 36); c.fill();
    c.fillStyle = shade; c.globalAlpha = 0.25; ell(c, 0, 20, 24, 14); c.fill(); c.globalAlpha = 1;
    const gx = st.gaze === 'partner' ? f * 2.4 : 0, gy = st.emotion === 'thinking' ? -2.2 : 0;
    const nx = gx * 0.9;
    // تجاعيد
    c.strokeStyle = 'rgba(110,60,30,.35)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-20, -30); c.quadraticCurveTo(0, -36, 20, -30); c.moveTo(-15, -26); c.quadraticCurveTo(0, -30, 15, -26); c.stroke();
    c.beginPath(); c.moveTo(-18, 14); c.quadraticCurveTo(-22, 22, -17, 28); c.moveTo(18, 14); c.quadraticCurveTo(22, 22, 17, 28); c.stroke();
    if (role === 'sheikh') {
      // لحية
      c.fillStyle = '#f4f1ea'; c.beginPath(); c.moveTo(-29, 4); c.bezierCurveTo(-34, 36, -22, 58, 0, 72); c.bezierCurveTo(22, 58, 34, 36, 29, 4);
      c.bezierCurveTo(24, 14, 16, 12, 0, 13); c.bezierCurveTo(-16, 12, -24, 14, -29, 4); c.closePath(); c.fill();
      c.strokeStyle = '#cfc9bb'; c.lineWidth = 1.2; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 7, 30); c.quadraticCurveTo(i * 8, 48, i * 5, 62); c.stroke(); }
    }
    // أنف
    c.fillStyle = shade; c.globalAlpha = 0.55; ell(c, nx, 7, 5.5, 8); c.fill(); c.globalAlpha = 1;
    c.fillStyle = skin; ell(c, nx - 0.5, 5, 4.6, 6.4); c.fill();
    c.strokeStyle = 'rgba(90,40,20,.55)'; c.lineWidth = 1.3; c.beginPath(); c.arc(nx - 2, 13, 1.6, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(nx + 2, 13, 1.6, 0, Math.PI); c.stroke();
    // فم
    const smile = { neutral: 0.15, happy: 0.7, laugh: 1, surprised: 0, thinking: 0.05, worried: -0.4, angry: -0.5, sly: 0.55 }[st.emotion] || 0;
    const my = role === 'sheikh' ? 24 : 22;
    drawMouth(c, my, mouth, smile, st.emotion);
    if (role === 'sheikh') {
      c.fillStyle = '#fbf9f3'; c.strokeStyle = '#d6d0c2'; c.lineWidth = 1;
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 15); c.bezierCurveTo(s * 8, 12, s * 18, 15, s * 24, 22); c.bezierCurveTo(s * 16, 21, s * 8, 20, 0, 19); c.closePath(); c.fill(); c.stroke(); }
    } else {
      // وشم على الذقن
      c.fillStyle = '#2d4f7a'; c.globalAlpha = 0.8; for (const [dx, dy] of [[0, 31], [0, 35], [-3, 33], [3, 33]]) { c.beginPath(); c.arc(dx, dy, 0.9, 0, TAU); c.fill(); } c.globalAlpha = 1;
      c.fillStyle = 'rgba(200,90,80,.25)'; ell(c, -18, 14, 6, 4); c.fill(); ell(c, 18, 14, 6, 4); c.fill();
    }
    // عيون وحواجب
    drawEye(c, -13, -6, { ...st, gx, gy }, P); drawEye(c, 13, -6, { ...st, gx, gy }, P);
    drawBrows(c, st.emotion, role === 'sheikh' ? '#f4f1ea' : '#cfcfd2', role === 'sheikh' ? 5.2 : 3.2);
    if (role === 'sheikh') headWear(c, P, P.head); else scarfFront(c, P, P.head, shade);
    c.restore(); // رأس

    // --- الذراعان ---
    const sleeve = role === 'sheikh' ? P.cloak : P.dress, cuff = role === 'sheikh' ? P.cloakShade : P.dressShade;
    const shY = -112, shX = role === 'sheikh' ? 38 : 32;
    drawArm(c, fb * shX, shY, hands.b.x, hands.b.y, fb, sleeve, cuff, skin);
    drawArm(c, fa * shX, shY, hands.a.x, hands.a.y, fa, sleeve, cuff, skin);
    if (st.heldObj && g.Rig && g.Rig.state.objs[st.heldObj]) { g.Rig.drawObject(c, st.heldObj, hands.a.x, hands.a.y - 6, {}); }
    else if (hands.cup) {
      c.fillStyle = 'rgba(214,142,40,.9)'; rr(c, hands.a.x - 5, hands.a.y - 17, 11, 15, 2); c.fill(); c.fillStyle = '#d9b35a'; c.fillRect(hands.a.x - 5, hands.a.y - 17, 11, 2.4);
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(hands.a.x, hands.a.y - 21); c.quadraticCurveTo(hands.a.x + 4 * Math.sin(t * 3), hands.a.y - 28, hands.a.x - 2, hands.a.y - 34); c.stroke();
    }
    c.restore();
  }

  function drawNameTag(c, x, y, text, active) {
    if (!text) return;
    c.save(); c.font = 'bold 12px Cairo, Tahoma, sans-serif'; c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 18;
    c.fillStyle = active ? '#f6d77a' : '#ead9b0'; rr(c, x - w / 2, y - 10, w, 20, 10); c.fill();
    c.strokeStyle = '#7a4b1c'; c.lineWidth = 1.4; c.stroke();
    c.fillStyle = '#3a2012'; c.fillText(text, x, y + 1);
    c.restore();
  }

  function drawProp(c, x, y, emoji, tin, t, tx) {
    if (!emoji) return;
    const p = backOut(tin / 0.45);
    if (p <= 0) return;
    c.save(); c.translate(x, y + 4 * Math.sin(t * 2)); c.scale(p, p);
    c.fillStyle = 'rgba(255,250,235,.95)'; c.strokeStyle = '#7a4b1c'; c.lineWidth = 2.5;
    ell(c, 0, 0, 64, 52); c.fill(); c.stroke();
    for (const [dx, dy, r] of [[tx * 30, 62, 9], [tx * 44, 80, 5.5]]) { c.beginPath(); c.arc(dx, dy, r, 0, TAU); c.fill(); c.stroke(); }
    c.font = '64px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(emoji, 0, 6);
    c.restore();
  }

  function drawBgImage(c, L, img, S) {
    const iw = img.width, ih = img.height, sc = Math.max(L.WW / iw, 640 / ih), w = iw * sc, h = ih * sc;
    c.drawImage(img, (L.WW - w) / 2, (640 - h) / 2, w, h);
    if (S.ambience !== 'day') {
      const lx = L.WW / 2, ly = L.horiz ? 112 : 92, fl = 0.85 + 0.15 * Math.sin(S.t * 9) * Math.sin(S.t * 5.3);
      c.save(); c.globalCompositeOperation = 'lighter';
      const gr = c.createRadialGradient(lx, ly, 4, lx, ly, 260 * fl); gr.addColorStop(0, `rgba(255,190,90,${(S.ambience === 'night' ? 0.38 : 0.24) * fl})`); gr.addColorStop(1, 'rgba(255,150,40,0)');
      c.fillStyle = gr; c.fillRect(lx - 300, ly - 260, 600, 640); c.restore();
    }
  }
  function drawHeldVectorGlass(c, hx, hy, k, t) {
    c.fillStyle = 'rgba(214,142,40,.92)'; rr(c, hx - 5 / k, hy - 17 / k, 11 / k, 15 / k, 2); c.fill(); c.fillStyle = '#d9b35a'; c.fillRect(hx - 5 / k, hy - 17 / k, 11 / k, 2.4 / k);
  }

  /**
   * يرسم المشهد كاملاً بإحداثيات العالم (الارتفاع 640).
   * S: {t, ambience, costume, names, speaker, shot, tin, mouth, seats}
   */
  function drawScene(c, L, S) {
    g.__t = S.t;
    const Rg = g.Rig, RS = Rg && Rg.state, WW = L.WW, cx = WW / 2, off = L.off, seatY = L.seatY, dY = seatY - 470;
    const bg = RS && (L.horiz ? (RS.bg.h || RS.bg.v) : (RS.bg.v || RS.bg.h));
    if (bg) drawBgImage(c, L, bg, S); else { drawTent(c, L, S); drawFloor(c, L, S); }
    const seats = S.seats || { right: 'sheikh', left: 'ajouz' };
    const sx = cx + off, ax = cx - off, sp = S.speaker, shot = S.shot || {};
    const viewers = !shot.speaker ? true : (shot.phase === 'intro' || shot.phase === 'outro' || shot.to_viewers === true);
    const objDef = shot.object ? g.Cast.getObject(shot.object) : null;
    const mk = (role) => {
      const mine = sp === role;
      const emo = mine ? (shot.emotion || 'neutral') : (sp ? (shot.listener || 'neutral') : 'neutral');
      const blink = ((S.t * 0.37 + (role === seats.right ? 0.1 : 0.55)) % 1) < 0.045;
      let held = null;
      if (mine && objDef && objDef.kind === 'hand') held = shot.object; else if (mine && shot.gesture === 'hold_cup') held = 'tea_glass';
      return {
        speaking: mine, mouth: mine ? S.mouth : 0, emotion: emo, gesture: mine ? (shot.gesture || 'none') : (sp && shot.listener_gesture) || 'none',
        gaze: mine ? (viewers ? 'viewers' : 'partner') : (viewers && sp ? 'viewers' : (sp ? 'partner' : 'viewers')),
        blink, nod: mine ? 0 : (sp ? Math.sin(S.t * 2.2 + 1) * 0.5 + 0.5 : 0), scale: mine ? 1.015 : 1, heldObj: held,
      };
    };
    const hook = (id) => (c2, hx, hy, k) => {
      c2.save(); c2.translate(hx, hy); const m = c2.getTransform(); c2.rotate(-Math.atan2(m.b, m.a)); c2.scale(1 / k, 1 / k);
      if (!(g.Rig && g.Rig.drawObject(c2, id, 0, 0, {}))) drawHeldVectorGlass(c2, 0, 0, 1, S.t);
      c2.restore();
    };
    const drawOne = (roleId, x, f) => {
      const st = mk(roleId);
      if (Rg && Rg.drawChar(c, roleId, x, seatY, f, st, S.t, st.heldObj ? hook(st.heldObj) : null)) return;
      const role = g.Cast.getRole(roleId), base = role && role.base === 'ajouz' ? 'ajouz' : (roleId === 'ajouz' ? 'ajouz' : 'sheikh');
      drawChar(c, base, x, seatY, f, st, S.costume, S.t);
    };
    const order = sp === seats.left ? [seats.right, seats.left] : [seats.left, seats.right];
    for (const r of order) drawOne(r, r === seats.right ? sx : ax, r === seats.right ? -1 : 1);
    // الطاولة (شيء دائم)
    const always = g.Cast.allObjects().filter((o) => o.always);
    for (const o of always) {
      if (o.id === 'tea_table' && !(RS && RS.objs.tea_table)) { c.save(); c.translate(0, dY); drawTray(c, L, S); c.restore(); }
      else if (RS && RS.objs[o.id]) Rg.drawObject(c, o.id, o.kind === 'floor' ? cx : cx, seatY + (o.kind === 'floor' ? 70 : 0), {});
    }
    // أشياء اللقطة: أرضية / ديكور
    if (objDef && objDef.kind === 'floor' && !objDef.always) Rg.drawObject(c, shot.object, cx, Math.min(634, seatY + 112), {});
    if (objDef && objDef.kind === 'decor') Rg.drawObject(c, shot.object, cx, 330, { pop: backOut(S.tin / 0.45) });
    const nm = S.names || {};
    drawNameTag(c, sx, seatY + 74, nm[seats.right], sp === seats.right);
    drawNameTag(c, ax, seatY + 74, nm[seats.left], sp === seats.left);
    if (!bg) drawLantern(c, L, S);
    if (shot.prop) drawProp(c, cx, 226, shot.prop, S.tin, S.t, sp === seats.left ? -1 : 1);
    if (S.ambience === 'night') { c.fillStyle = bg ? 'rgba(8,12,48,.05)' : 'rgba(8,12,48,.16)'; c.fillRect(0, 0, WW, 640); }
    else if (S.ambience === 'dusk') { c.fillStyle = bg ? 'rgba(255,110,40,.16)' : 'rgba(255,110,40,.07)'; c.fillRect(0, 0, WW, 640); }
    else if (bg) { c.fillStyle = 'rgba(255,250,225,.20)'; c.fillRect(0, 0, WW, 640); }
  }

  g.Theater = { LISTS, COSTUMES, drawScene, clamp, lerp, ease };
})(window);
