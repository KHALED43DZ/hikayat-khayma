/* rig.js — شخصيات من صور حقيقية (دمى ورقية) + أشياء + خلفيات.
   قص الأوراق تلقائياً (مفتاح كروما + المكوّنات المتصلة) وتحريكها، مع رسم متجه احتياطي عند غياب الصور. */
(function (g) {
  'use strict';
  const TAU = Math.PI * 2, rad = (d) => d * Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const PARTS = ['head', 'torso', 'upper_arm', 'hand_open', 'hand_point', 'hand_fist', 'hand_palm', 'legs'];
  const PART_LABELS = { head: 'الرأس', torso: 'الجذع', upper_arm: 'العضد', hand_open: 'ساعد + كف مسترخية', hand_point: 'ساعد + سبابة', hand_fist: 'ساعد + قبضة', hand_palm: 'ساعد + كف مرفوعة', legs: 'الجزء السفلي (جلوس)' };
  const REQUIRED = ['head', 'torso', 'upper_arm', 'hand_open'];
  const EYE_LABELS = ['مفتوحة محايدة', 'نصف مغمضة', 'مغمضة (رمشة)', 'مبتسمة مقوّسة', 'غاضبة', 'حزينة/قلقة', 'مندهشة', 'قلوب'];
  const MOUTH_LABELS = ['مغلق محايد', 'مغلق مبتسم', 'مفتوح قليلاً', 'مفتوح "آه"', 'صراخ واسع', 'مستدير "أو"', 'ضحكة بأسنان', 'عبوس حزين', 'ابتسامة ساخرة', 'أسنان غاضبة'];

  const DEF_CHAR_CAL = { scale: 1, headScale: 1, headDx: 0, headDy: 0, neckFy: 0.07, eyeK: 0.62, eyeFx: 0.5, eyeFy: 0.44, eyeDx: 0, eyeDy: 0, mouthK: 0.38, mouthFx: 0.5, mouthFy: 0.74, mouthDx: 0, mouthDy: 0, torsoDy: 0, shoulderFx: 0.3, shoulderFy: 0.28, armScale: 0.55, flipHands: false };
  const DEF_OBJ_CAL = { scale: 1, dx: 0, dy: 0, ax: 0.5, ay: 1, flip: false, rot: 0, gx: 0.5, gy: 0.6 };
  const CHAR_SLIDERS = [
    ['scale', 'حجم الشخصية', 0.5, 1.6, 0.01], ['torsoDy', 'ارتفاع الجذع (بكسل)', -200, 200, 1], ['headScale', 'حجم الرأس', 0.5, 1.6, 0.01], ['headDx', 'الرأس أفقياً', -150, 150, 1], ['headDy', 'الرأس عمودياً', -200, 200, 1],
    ['eyeK', 'حجم العيون', 0.3, 1.2, 0.01], ['eyeDx', 'العيون أفقياً', -120, 120, 1], ['eyeDy', 'العيون عمودياً', -150, 150, 1],
    ['mouthK', 'حجم الفم', 0.15, 0.9, 0.01], ['mouthDx', 'الفم أفقياً', -120, 120, 1], ['mouthDy', 'الفم عمودياً', -150, 150, 1],
    ['shoulderFx', 'نقطة الكتف: البعد عن المركز', 0.1, 0.5, 0.01], ['shoulderFy', 'نقطة الكتف: الارتفاع', 0, 0.7, 0.01], ['armScale', 'حجم الذراع', 0.3, 1.2, 0.01],
  ];
  const OBJ_SLIDERS = [['scale', 'الحجم', 0.2, 3, 0.01], ['dx', 'إزاحة أفقية', -150, 150, 1], ['dy', 'إزاحة عمودية', -150, 150, 1], ['ax', 'نقطة الارتكاز أفقياً', 0, 1, 0.01], ['ay', 'نقطة الارتكاز (القاعدة) عمودياً', 0, 1, 0.01], ['rot', 'زاوية الدوران', -180, 180, 1]];
  const HAND_SLIDERS = [['gx', 'نقطة الإمساك أفقياً', 0, 1, 0.01], ['gy', 'نقطة الإمساك عمودياً', 0, 1, 0.01]];

  // ===== أدوات الصور =====
  function toCanvas(src) {
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0); return c;
  }
  async function blobToBitmap(blob) { return createImageBitmap(blob); }
  const canvasToBlob = (c) => new Promise((res) => c.toBlob(res, 'image/png'));

  function hasAlpha(d) { let n = 0; const T = d.length / 4; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) n++; return n / (T / 7) > 0.01; }
  function detectKey(d, w, h) {
    const px = [], pat = 24;
    for (const [x0, y0] of [[0, 0], [w - pat, 0], [0, h - pat], [w - pat, h - pat]]) for (let y = y0; y < y0 + pat; y += 3) for (let x = x0; x < x0 + pat; x += 3) { const i = (y * w + x) * 4; px.push([d[i], d[i + 1], d[i + 2]]); }
    const med = (k) => px.map((p) => p[k]).sort((a, b) => a - b)[px.length >> 1];
    return [med(0), med(1), med(2)];
  }
  /** مفتاح كروما: يشفّف لون الخلفية (مع حواف ناعمة وإزالة انعكاس اللون). يعيد canvas جديداً. */
  function keyCanvas(src, opt) {
    const c = toCanvas(src), x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
    const im = x.getImageData(0, 0, w, h), d = im.data;
    if (!(opt && opt.force) && hasAlpha(d)) return { canvas: c, keyed: false, key: null };
    const key = (opt && opt.key) || detectKey(d, w, h), T1 = 62, T2 = 135;
    for (let i = 0; i < d.length; i += 4) {
      const dr = d[i] - key[0], dg = d[i + 1] - key[1], db = d[i + 2] - key[2], dist = Math.sqrt(dr * dr + dg * dg + db * db);
      d[i + 3] = dist <= T1 ? 0 : dist >= T2 ? 255 : Math.round((dist - T1) / (T2 - T1) * 255);
    }
    // إزالة انعكاس لون الكروما عند الحواف
    const D = key.map((v) => v > 150), nD = D.filter(Boolean).length, spill = nD >= 1 && nD <= 2;
    if (spill) {
      const edge = new Uint8Array(w * h);
      for (let y = 2; y < h - 2; y++) for (let xx = 2; xx < w - 2; xx++) {
        const i = (y * w + xx) * 4; if (d[i + 3] === 0) continue;
        if (d[i + 3] < 255 || d[i - 8 + 3] < 30 || d[i + 8 + 3] < 30 || d[i - w * 8 + 3] < 30 || d[i + w * 8 + 3] < 30) edge[y * w + xx] = 1;
      }
      for (let p = 0; p < edge.length; p++) if (edge[p]) {
        const i = p * 4; let ref = 0; for (let k = 0; k < 3; k++) if (!D[k]) ref = Math.max(ref, d[i + k]);
        for (let k = 0; k < 3; k++) if (D[k]) d[i + k] = Math.min(d[i + k], ref + 22);
      }
    }
    x.putImageData(im, 0, 0); return { canvas: c, keyed: true, key };
  }

  /** مكوّنات متصلة (8 اتجاهات) على قناع الشفافية */
  function components(canvas, minArea) {
    const w = canvas.width, h = canvas.height, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const lab = new Int32Array(w * h), stack = new Int32Array(w * h), comps = []; let id = 0;
    for (let s = 0; s < w * h; s++) {
      if (lab[s] || d[s * 4 + 3] < 40) continue;
      id++; let sp = 0; stack[sp++] = s; lab[s] = id; let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0, sx = 0, sy = 0;
      while (sp) {
        const p = stack[--sp], px = p % w, py = (p / w) | 0; area++; sx += px; sy += py;
        if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx; if (!lab[q] && d[q * 4 + 3] >= 40) { lab[q] = id; stack[sp++] = q; }
        }
      }
      comps.push({ id, x0, y0, x1: x1 + 1, y1: y1 + 1, area, cx: sx / area, cy: sy / area });
    }
    return { lab, comps: comps.filter((c) => c.area >= minArea), w, h };
  }
  /** يقصّ وحدة (مجموعة مكوّنات) إلى canvas بحدودها فقط */
  function cropUnit(canvas, lab, unit, ids) {
    const w = canvas.width, pad = 3, x0 = Math.max(0, unit.x0 - pad), y0 = Math.max(0, unit.y0 - pad), x1 = Math.min(canvas.width, unit.x1 + pad), y1 = Math.min(canvas.height, unit.y1 + pad);
    const cw = x1 - x0, ch = y1 - y0, src = canvas.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, cw, ch), d = src.data, set = new Set(ids);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const l = lab[(y + y0) * w + x + x0]; if (l && !set.has(l)) d[(y * cw + x) * 4 + 3] = 0;
    }
    const out = document.createElement('canvas'); out.width = cw; out.height = ch; out.getContext('2d').putImageData(src, 0, 0); return out;
  }
  const bgap = (a, b) => Math.hypot(Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1)), Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1)));

  class SliceError extends Error { }

  /** ورقة أجزاء شخصية: 8 أجزاء (4+4) أو 7 (4+3 بلا الجزء السفلي) */
  async function sliceCharSheet(file) {
    const bmp = await createImageBitmap(file), k = keyCanvas(bmp), cv = k.canvas;
    const { lab, comps } = components(cv, cv.width * cv.height * 0.0004);
    if (comps.length !== 8 && comps.length !== 7) throw new SliceError('عدد القطع المقصوصة ' + comps.length + ' بدل 8 (أو 7). أعد توليد الصورة وتأكد من أن القطع لا تلمس بعضها ولا تلمس الحواف.');
    const mid = (Math.min(...comps.map((c) => c.cy)) + Math.max(...comps.map((c) => c.cy))) / 2;
    const row1 = comps.filter((c) => c.cy < mid).sort((a, b) => a.cx - b.cx), row2 = comps.filter((c) => c.cy >= mid).sort((a, b) => a.cx - b.cx);
    if (row1.length !== 4 || (row2.length !== 4 && row2.length !== 3)) throw new SliceError('ترتيب القطع غير صحيح (' + row1.length + '+' + row2.length + ') — المطلوب صف من 4 وصف من 4 (أو 3). أعد توليد الصورة.');
    const ordered = row1.concat(row2), parts = {};
    ordered.forEach((c, i) => { parts[PARTS[i]] = cropUnit(cv, lab, c, [c.id]); });
    return { parts, keyed: k.keyed };
  }
  /** يدمج مجالات (x0,x1) المتداخلة ثم يدمج الأقرب فالأقرب حتى يبلغ العدد الهدف */
  function groupIntervals(comps, target, axis) {
    const lo = axis === 'y' ? 'y0' : 'x0', hi = axis === 'y' ? 'y1' : 'x1';
    const sorted = comps.slice().sort((a, b) => a[lo] - b[lo]); const gs = [];
    for (const c of sorted) { const l = gs[gs.length - 1]; if (l && c[lo] <= l.hi) { l.hi = Math.max(l.hi, c[hi]); l.items.push(c); } else gs.push({ lo: c[lo], hi: c[hi], items: [c] }); }
    while (gs.length > target) {
      let bi = 0, bd = Infinity; for (let i = 0; i < gs.length - 1; i++) { const d = gs[i + 1].lo - gs[i].hi; if (d < bd) { bd = d; bi = i; } }
      gs[bi] = { lo: gs[bi].lo, hi: gs[bi + 1].hi, items: gs[bi].items.concat(gs[bi + 1].items) }; gs.splice(bi + 1, 1);
    }
    return gs;
  }
  const unitOf = (items) => { const u = { x0: Math.min(...items.map((c) => c.x0)), y0: Math.min(...items.map((c) => c.y0)), x1: Math.max(...items.map((c) => c.x1)), y1: Math.max(...items.map((c) => c.y1)), ids: items.map((c) => c.id) }; u.cx = (u.x0 + u.x1) / 2; u.cy = (u.y0 + u.y1) / 2; return u; };

  /** ورقة العيون والأفواه: 18 قطعة (8 أزواج عيون في صفين من 4 + 10 أفواه في 3 صفوف 4/4/2) */
  async function sliceFaceSheet(file) {
    const bmp = await createImageBitmap(file), k = keyCanvas(bmp), cv = k.canvas;
    const { lab, comps } = components(cv, cv.width * cv.height * 0.0002);
    if (comps.length < 18) throw new SliceError('عدد القطع المقصوصة ' + comps.length + ' أقل من 18 (8 عيون + 10 أفواه). أعد توليد الصورة وتأكد من فصل القطع.');
    const bands = groupIntervals(comps, 99, 'y');
    if (bands.length < 4) throw new SliceError('تعذّر فصل صفوف العيون عن الأفواه (وُجد ' + bands.length + ' نطاقات). أعد توليد الصورة بهوامش أوسع بين الصفوف.');
    const eyeBands = bands.slice(0, 2), mouthComps = [].concat(...bands.slice(2).map((b) => b.items)), units = { eyes: [], mouths: [] };
    for (const band of eyeBands) {
      const ivs = groupIntervals(band.items, 8, 'x'); if (ivs.length !== 8) throw new SliceError('صف العيون يحوي ' + ivs.length + ' عيناً بدل 8 (4 أزواج). أعد توليد الصورة.');
      for (let i = 0; i < 8; i += 2) units.eyes.push(unitOf(ivs[i].items.concat(ivs[i + 1].items)));
    }
    // الأفواه: صفوف 4/4/2 بترتيب الارتفاع
    const byCy = mouthComps.slice().sort((a, b) => a.cy - b.cy), gaps = [];
    for (let i = 0; i < byCy.length - 1; i++) gaps.push([byCy[i + 1].cy - byCy[i].cy, i]);
    const cuts = gaps.sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => x[1]).sort((a, b) => a - b);
    const rowsC = [byCy.slice(0, cuts[0] + 1), byCy.slice(cuts[0] + 1, cuts[1] + 1), byCy.slice(cuts[1] + 1)];
    [4, 4, 2].forEach((n, r) => {
      const ivs = groupIntervals(rowsC[r], n, 'x'); if (ivs.length !== n) throw new SliceError('صف الأفواه ' + (r + 1) + ' يحوي ' + ivs.length + ' بدل ' + n + '. أعد توليد الصورة.');
      ivs.forEach((v) => units.mouths.push(unitOf(v.items)));
    });
    const mk = (u) => cropUnit(cv, lab, u, u.ids);
    return { eyes: units.eyes.map(mk), mouths: units.mouths.map(mk), keyed: k.keyed };
  }
  /** شيء: صورة شفافة أو بخلفية كروما، مع قص الهوامش الفارغة */
  async function processObject(file) {
    const bmp = await createImageBitmap(file), k = keyCanvas(bmp), cv = k.canvas, w = cv.width, h = cv.height;
    const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) throw new SliceError('الصورة فارغة بعد إزالة الخلفية.');
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1; out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return { canvas: out, keyed: k.keyed };
  }

  // ===== السجل (يُحمَّل من rigs/ ثم يتفوق عليه IndexedDB) =====
  const R = { chars: {}, faces: null, objs: {}, bg: {}, status: { chars: {}, faces: 'none', objs: {}, bg: {} }, manifest: null, ready: false };
  const assetKey = { part: (r, n) => 'part:' + r + ':' + n, eye: (i) => 'faces:eye:' + i, mouth: (i) => 'faces:mouth:' + i, obj: (id) => 'obj:' + id, bg: (o) => 'bg:' + o, calChar: (r) => 'cal:char:' + r, calObj: (id) => 'cal:obj:' + id };

  async function fetchBitmap(url) { try { const r = await fetch(url); if (!r.ok) return null; return await createImageBitmap(await r.blob()); } catch (e) { return null; } }
  async function assetBitmap(id) { try { const a = await g.DB.get('assets', id); return a && a.blob ? await createImageBitmap(a.blob) : null; } catch (e) { return null; } }
  async function assetData(id) { try { const a = await g.DB.get('assets', id); return a ? a.data : null; } catch (e) { return null; } }
  async function hasTomb(id) { try { return !!(await g.DB.get('assets', 'off:' + id)); } catch (e) { return false; } }

  function measure(ch) {
    const P = ch.parts, lh = P.legs ? P.legs.height : P.torso.height * 0.55, th = P.torso.height, hh = P.head.height;
    ch.baseK = 250 / (lh + th * 0.92 + hh * 0.8);
  }

  async function load() {
    const m = R.manifest || (R.manifest = await (async () => { try { const r = await fetch('rigs/manifest.json'); return r.ok ? await r.json() : {}; } catch (e) { return {}; } })());
    R.chars = {}; R.objs = {}; R.bg = {}; R.faces = null; R.status = { chars: {}, faces: 'none', objs: {}, bg: {} };
    const roles = g.Cast.allRoles(), objDefs = g.Cast.allObjects();
    // الوجوه
    {
      const eyes = [], mouths = []; let src = 'none';
      if (!(await hasTomb('faces'))) {
        const ownF = !!(await g.DB.get('assets', 'own:faces')); const mf = ownF ? null : m.faces;
        for (let i = 0; i < 8; i++) { let b = await assetBitmap(assetKey.eye(i)), s = 'up'; if (!b && mf) { b = await fetchBitmap(mf.eyes[i]); s = 'bundled'; } if (b) { eyes[i] = b; if (src === 'none' || s === 'up') src = s; } }
        for (let i = 0; i < 10; i++) { let b = await assetBitmap(assetKey.mouth(i)); if (!b && mf) b = await fetchBitmap(mf.mouths[i]); if (b) mouths[i] = b; }
        if (eyes.filter(Boolean).length === 8 && mouths.filter(Boolean).length === 10) { R.faces = { eyes, mouths }; R.status.faces = src === 'up' ? 'uploaded' : 'bundled'; }
      }
    }
    // الشخصيات
    for (const role of roles) {
      const id = role.id; if (await hasTomb('char:' + id)) { R.status.chars[id] = 'none'; continue; }
      const own = !!(await g.DB.get('assets', 'own:char:' + id)); const parts = {}; let any = own ? 'uploaded' : 'bundled', mb = m.roles && m.roles[id]; const mbParts = own ? null : mb;
      for (const n of PARTS) {
        let b = await assetBitmap(assetKey.part(id, n)); if (b) any = 'uploaded';
        else if (mbParts && mbParts.parts && mbParts.parts[n]) b = await fetchBitmap(mbParts.parts[n]); if (b) parts[n] = b;
      }
      const ok = REQUIRED.every((n) => parts[n]);
      if (!ok) { R.status.chars[id] = 'none'; continue; }
      const stored = await assetData(assetKey.calChar(id));
      const ch = { id, parts, cal: Object.assign({}, DEF_CHAR_CAL, (mb && mb.cal) || {}, stored || {}) }; measure(ch); R.chars[id] = ch;
      R.status.chars[id] = R.faces ? (any === 'uploaded' ? 'uploaded' : 'bundled') : 'nofaces';
    }
    // الأشياء
    for (const o of objDefs) {
      if (await hasTomb('obj:' + o.id)) { R.status.objs[o.id] = 'none'; continue; }
      let b = await assetBitmap(assetKey.obj(o.id)), s = 'uploaded'; const mb = m.objects && m.objects[o.id];
      if (!b && mb) { b = await fetchBitmap(mb.src); s = 'bundled'; }
      if (!b) { R.status.objs[o.id] = 'none'; continue; }
      const stored = await assetData(assetKey.calObj(o.id));
      R.objs[o.id] = { id: o.id, img: b, cal: Object.assign({}, DEF_OBJ_CAL, defaultObjCal(o, b), (mb && mb.cal) || {}, stored || {}) }; R.status.objs[o.id] = s;
    }
    // الخلفيات
    for (const o of ['v', 'h']) {
      if (await hasTomb('bg:' + o)) { R.status.bg[o] = 'none'; continue; }
      let b = await assetBitmap(assetKey.bg(o)), s = 'uploaded';
      if (!b && m.backgrounds && m.backgrounds[o]) { b = await fetchBitmap(m.backgrounds[o]); s = 'bundled'; }
      if (b) { R.bg[o] = b; R.status.bg[o] = s; } else R.status.bg[o] = 'none';
    }
    R.ready = true; return R;
  }
  function defaultObjCal(o, img) {
    if (o.kind === 'hand') return { ax: 0.5, ay: 0.5, gx: 0.5, gy: 0.65 };
    if (o.kind === 'decor') return { ax: 0.5, ay: 1 };
    return { ax: 0.5, ay: 1 };
  }
  function counts() {
    const chars = g.Cast.allRoles(), objs = g.Cast.allObjects();
    const real = chars.filter((r) => ['bundled', 'uploaded'].includes(R.status.chars[r.id])).length + objs.filter((o) => R.objs[o.id]).length + (R.faces ? 1 : 0);
    return { real, total: chars.length + objs.length + 1 };
  }

  // ===== الرسم =====
  const EYE_IDX = { neutral: 0, happy: 3, laugh: 3, surprised: 6, thinking: 1, worried: 5, angry: 4, sly: 1, love: 7 };
  function mouthIndex(emo, m) {
    const open = m < 0.07 ? 0 : m < 0.3 ? 1 : m < 0.65 ? 2 : 3;
    switch (emo) {
      case 'laugh': return m > 0.2 ? 6 : 1;
      case 'happy': case 'love': return open === 0 ? 1 : open === 1 ? 2 : open === 2 ? 3 : 3;
      case 'surprised': return m > 0.08 ? 5 : 5;
      case 'worried': return open === 0 ? 7 : open === 1 ? 2 : 3;
      case 'angry': return open === 0 ? 7 : 9;
      case 'sly': return open === 0 ? 8 : open === 1 ? 2 : 3;
      default: return open === 0 ? 0 : open === 1 ? 2 : open === 2 ? 3 : 4;
    }
  }
  function armPose(gesture, front, t) {
    const w = Math.sin(t * 8);
    if (!front) return { a1: 14, a2: 72, hand: 'hand_open' };
    switch (gesture) {
      case 'raise': return { a1: 38 + 4 * Math.sin(t * 2), a2: -24, hand: 'hand_palm' };
      case 'point': return { a1: 62, a2: -44 + 3 * Math.sin(t * 3), hand: 'hand_point' };
      case 'wave': return { a1: 46, a2: -18 + 20 * w, hand: 'hand_palm' };
      case 'shake': return { a1: 44, a2: -52 + 16 * w, hand: 'hand_point' };
      case 'clap': return { a1: 18, a2: 96 + 14 * Math.abs(w), hand: 'hand_open', both: true };
      case 'hold_cup': case 'hold': return { a1: 24, a2: 104 + 3 * Math.sin(t * 2), hand: 'hand_fist' };
      default: return { a1: 14, a2: 72, hand: 'hand_open' };
    }
  }

  function objDims(o, kind) {
    const img = o.img, c = o.cal; let s;
    if (kind === 'hand') s = 46 / img.height; else if (kind === 'decor') s = 80 / img.height; else s = 150 / img.width;
    s *= c.scale; return { w: img.width * s, h: img.height * s, s };
  }
  /** يرسم شيئاً: (x,y) = موضع نقطة الارتكاز في العالم */
  function drawObject(c, id, x, y, opt) {
    const o = R.objs[id]; if (!o) return false;
    const def = g.Cast.getObject(id) || { kind: 'floor' }, d = objDims(o, def.kind), cal = o.cal;
    c.save(); c.translate(x + cal.dx, y + cal.dy); c.rotate(rad(cal.rot) + ((opt && opt.rot) || 0));
    if (cal.flip) c.scale(-1, 1);
    if (opt && opt.pop !== undefined) { const p = opt.pop; c.scale(p, p); }
    const ax = def.kind === 'hand' ? cal.gx : cal.ax, ay = def.kind === 'hand' ? cal.gy : cal.ay;
    c.drawImage(o.img, -ax * d.w, -ay * d.h, d.w, d.h); c.restore(); return true;
  }

  /** يرسم شخصية من صور. يعيد false إن لم تتوفر (فيُستعمل الرسم المتجه). */
  function drawChar(c, roleId, x, y, f, st, t, heldHook) {
    const ch = R.chars[roleId]; if (!ch || !R.faces) return false;
    const P = ch.parts, cal = ch.cal, k = ch.baseK * cal.scale * (st.scale || 1), speaking = st.speaking;
    const legs = P.legs, lh = legs ? legs.height : 0, tw = P.torso.width, th = P.torso.height;
    c.save(); c.translate(x, y); c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 6, (legs ? legs.width : tw) * k * 0.5, 9, 0, 0, TAU); c.fill();
    c.scale(k, k);
    const bob = speaking ? st.mouth * 6 : 2 * Math.sin(t * 1.6 + (roleId.length));
    if (legs) c.drawImage(legs, -legs.width / 2, -lh);
    // الجذع
    const tb = -lh * (legs ? 0.8 : 0) + cal.torsoDy, breath = 1 + 0.012 * Math.sin(t * 1.7);
    c.save(); c.translate(0, tb); c.scale(1, breath); c.drawImage(P.torso, -tw / 2, -th); c.restore();
    const topY = tb - th * breath;
    // الذراعان
    const sx = cal.shoulderFx * tw, sy = topY + cal.shoulderFy * th, frontS = f, gest = st.gesture || 'none';
    const front = armPose(gest, true, t), back = armPose(gest === 'clap' ? 'clap' : 'none', false, t);
    const idle = speaking && gest === 'none';
    if (idle) { front.a2 += 12 * Math.sin(t * 4.3); front.a1 += 5 * Math.sin(t * 3.1); }
    if (st.heldObj && ['none', 'raise', 'hold_cup'].includes(gest)) Object.assign(front, armPose('hold', true, t));
    if (front.both) Object.assign(back, front);
    for (const [s, pose, isFront] of [[-frontS, back, false], [frontS, front, true]]) {
      c.save(); c.translate(s * sx, sy); c.rotate(-s * rad(pose.a1));
      const ua = P.upper_arm, fa = P[pose.hand] || P.hand_open, A = cal.armScale;
      c.drawImage(ua, -ua.width * A / 2, -ua.width * A * 0.1, ua.width * A, ua.height * A);
      c.translate(0, ua.height * A * 0.86); c.rotate(s * rad(pose.a2));
      const flip = (s < 0) !== !!cal.flipHands; c.save(); if (flip) c.scale(-1, 1);
      c.drawImage(fa, -fa.width * A / 2, -fa.height * A * 0.06, fa.width * A, fa.height * A); c.restore();
      if (isFront && st.heldObj && heldHook) heldHook(c, 0, fa.height * A * 0.72, k, s);
      c.restore();
    }
    // الرأس
    const nx = cal.headDx, ny = topY + cal.neckFy * th + cal.headDy - (speaking ? 0 : 0) - bob * 0.5 + (st.nod || 0) * 4;
    const hw = P.head.width, hh = P.head.height, tilt = (st.emotion === 'thinking' ? 0.07 : st.emotion === 'sly' ? -0.05 : 0) * f + (speaking ? 0.025 * Math.sin(t * 3.2) : 0.015 * Math.sin(t * 1.3)) + (st.gaze === 'partner' ? 0.04 * f : 0);
    c.save(); c.translate(nx, ny); c.rotate(tilt); c.scale(cal.headScale, cal.headScale); c.drawImage(P.head, -hw / 2, -hh);
    const gx = st.gaze === 'partner' ? f * 7 : 0, gy = st.emotion === 'thinking' ? -5 : 0;
    const eyeIdx = st.blink ? 2 : (EYE_IDX[st.emotion] !== undefined ? EYE_IDX[st.emotion] : 0), eye = R.faces.eyes[eyeIdx];
    const ek = cal.eyeK; c.drawImage(eye, -hw / 2 + cal.eyeFx * hw + cal.eyeDx + gx - eye.width * ek / 2, -hh + cal.eyeFy * hh + cal.eyeDy + gy - eye.height * ek / 2, eye.width * ek, eye.height * ek);
    const mo = R.faces.mouths[mouthIndex(st.emotion, st.mouth)], mk = cal.mouthK;
    c.drawImage(mo, -hw / 2 + cal.mouthFx * hw + cal.mouthDx - mo.width * mk / 2, -hh + cal.mouthFy * hh + cal.mouthDy - mo.height * mk / 2, mo.width * mk, mo.height * mk);
    c.restore(); c.restore(); return true;
  }

  g.Rig = {
    PARTS, PART_LABELS, REQUIRED, EYE_LABELS, MOUTH_LABELS, DEF_CHAR_CAL, DEF_OBJ_CAL, CHAR_SLIDERS, OBJ_SLIDERS, HAND_SLIDERS, assetKey,
    state: R, load, counts, hasBundled: (kind, id) => { const m = R.manifest || {}; return kind === 'char' ? !!(m.roles && m.roles[id]) : kind === 'obj' ? !!(m.objects && m.objects[id]) : kind === 'faces' ? !!m.faces : !!(m.backgrounds && m.backgrounds[id]); }, drawChar, drawObject, objDims, canvasToBlob, SliceError,
    sliceCharSheet, sliceFaceSheet, processObject, keyCanvas, components,
  };
})(window);
