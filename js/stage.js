/* stage.js — رسم اللقطة (الكاميرا + المشهد) والترجمة كلمة بكلمة */
(function (g) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  const QUALITY = { 480: [480, 854], 720: [720, 1280], 1080: [1080, 1920] };
  function dims(orient, q) {
    const [s, l] = QUALITY[q] || QUALITY[720];
    return orient === 'h' ? { W: l, H: s } : { W: s, H: l };
  }
  function layout(W, H) {
    const k = H / 640, WW = W / k, horiz = W > H, RS = g.Rig && g.Rig.state;
    const hasBg = !!(RS && (RS.bg.v || RS.bg.h));
    return { k, WW, off: WW < 500 ? 94 : 165, horiz, hasBg, seatY: hasBg ? (horiz ? 565 : 535) : 470, seats: { right: 'sheikh', left: 'ajouz' } };
  }

  function camTarget(L, shot, tin, dur) {
    const baseZ = L.horiz ? 1.22 : 1;
    let z = baseZ, cx = L.WW / 2, cy = L.horiz ? L.seatY - 135 : 320;
    const sp = shot && shot.speaker;
    const prog = clamp(tin / Math.max(dur, 0.1), 0, 1);
    const mode = (shot && shot.camera) || 'wide';
    if (mode === 'wide' || !sp) z = baseZ * (1 + 0.05 * prog);
    else {
      cx = L.WW / 2 + (sp === L.seats.right ? L.off : -L.off); cy = L.seatY - 135;
      z = mode === 'focus' ? baseZ * 1.4 : baseZ * (1.12 + 0.3 * prog);
    }
    const vw = L.WW / z, vh = 640 / z;
    cx = clamp(cx, vw / 2, L.WW - vw / 2); cy = clamp(cy, vh / 2, 640 - vh / 2);
    return { z, cx, cy };
  }

  // ===== الترجمة =====
  function splitWords(text) { return String(text || '').trim().split(/\s+/).filter(Boolean); }
  function wordTimes(words, speechDur) {
    const w = words.map((x) => x.length + 1.5), sum = w.reduce((a, b) => a + b, 0) || 1;
    let acc = 0; return w.map((x) => { const s = acc / sum * speechDur; acc += x; return { s, e: acc / sum * speechDur }; });
  }
  function drawSubs(ctx, W, H, L, shot, tin, o) {
    if (!o || o.on === false || !shot || !shot.text) return;
    const words = shot._words || (shot._words = splitWords(shot.text));
    const times = shot._wt || (shot._wt = wordTimes(words, shot.audioDur || 3));
    let idx = times.findIndex((t) => tin < t.e); if (idx < 0) idx = words.length - 1;
    const per = L.horiz ? 4 : 3, gi = Math.floor(idx / per), grp = words.slice(gi * per, gi * per + per);
    const sizeW = { s: 22, m: 27, l: 33 }[o.size] || 27;
    let px = sizeW * L.k;
    const family = `${o.font || 'Cairo'}, "Segoe UI", Tahoma, "Noto Naskh Arabic", sans-serif`;
    ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.direction = 'rtl'; ctx.lineJoin = 'round';
    const measure = () => { ctx.font = `800 ${px}px ${family}`; const sp = px * 0.32; const ws = grp.map((x) => ctx.measureText(x).width); return { ws, sp, total: ws.reduce((a, b) => a + b, 0) + sp * (grp.length - 1) }; };
    let m = measure();
    const maxW = W * 0.9; if (m.total > maxW) { px *= maxW / m.total; m = measure(); }
    const y = o.pos === 'top' ? H * 0.1 : o.pos === 'middle' ? H * 0.5 : (L.horiz ? H * 0.91 : H * 0.88);
    const pad = px * 0.55;
    ctx.fillStyle = 'rgba(25,12,6,.62)';
    const bx = (W - m.total) / 2 - pad, bw = m.total + pad * 2, bh = px * 1.7, r = bh / 2;
    ctx.beginPath(); ctx.moveTo(bx + r, y - bh / 2); ctx.arcTo(bx + bw, y - bh / 2, bx + bw, y + bh / 2, r); ctx.arcTo(bx + bw, y + bh / 2, bx, y + bh / 2, r);
    ctx.arcTo(bx, y + bh / 2, bx, y - bh / 2, r); ctx.arcTo(bx, y - bh / 2, bx + bw, y - bh / 2, r); ctx.closePath(); ctx.fill();
    let xr = (W + m.total) / 2;
    grp.forEach((wd, i) => {
      const x = xr - m.ws[i], cur = gi * per + i === idx;
      ctx.lineWidth = px * 0.18; ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.strokeText(wd, x, y);
      ctx.fillStyle = cur ? (o.hi || '#ffd54a') : (o.color || '#ffffff'); ctx.fillText(wd, x, y);
      xr = x - m.sp;
    });
    ctx.restore();
  }

  /**
   * fr: { opts:{orient,costume,ambience,names}, shot, prevShot, tin, prevDur, t, subs }
   */
  function draw(ctx, W, H, fr) {
    const L = layout(W, H), shot = fr.shot || { speaker: null }; if (fr.opts.seats) L.seats = fr.opts.seats;
    const dur = shot.dur || 4;
    const cur = camTarget(L, shot, fr.tin, dur);
    let cam = cur;
    if (fr.prevShot) {
      const pv = camTarget(L, fr.prevShot, fr.prevShot.dur || 4, fr.prevShot.dur || 4), b = ease(fr.tin / 0.6);
      cam = { z: pv.z + (cur.z - pv.z) * b, cx: pv.cx + (cur.cx - pv.cx) * b, cy: pv.cy + (cur.cy - pv.cy) * b };
    }
    ctx.save();
    ctx.fillStyle = '#1a0d06'; ctx.fillRect(0, 0, W, H);
    ctx.scale(L.k, L.k); ctx.translate(L.WW / 2, 320); ctx.scale(cam.z, cam.z); ctx.translate(-cam.cx, -cam.cy);
    let mouth = 0;
    if (shot.env && shot.speaker && fr.tin >= 0) { const i = Math.floor(fr.tin * 50); mouth = i < shot.env.length ? shot.env[i] : 0; }
    g.Theater.drawScene(ctx, L, {
      t: fr.t, tin: fr.tin, ambience: fr.opts.ambience, costume: fr.opts.costume, names: fr.opts.names,
      speaker: shot.speaker || null, shot, mouth, seats: L.seats,
    });
    ctx.restore();
    // تظليل الحواف
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    drawSubs(ctx, W, H, L, shot, fr.tin, fr.subs);
  }

  g.Stage = { dims, layout, draw, splitWords, wordTimes, QUALITY };
})(window);
