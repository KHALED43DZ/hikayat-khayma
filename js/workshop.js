/* workshop.js — ورشة الشخصيات والأشياء: المكان الوحيد لإدارة كل الصور المستعملة في التطبيق */
(function (g) {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let host = null, root = null, pend = [], uid = 0, edit = null;
  const RS = () => g.Rig.state;
  const STAT = { bundled: ['✓ صور حقيقية (مضمّنة)', 'ok'], uploaded: ['✓ صور حقيقية (مرفوعة)', 'ok'], none: ['رسم احتياطي', 'fb'], nofaces: ['⚠ ينقصها ورقة الوجوه — رسم احتياطي', 'warn'] };
  const badge = (code) => { const s = STAT[code] || STAT.none; return `<span class="st ${s[1]}">${s[0]}</span>`; };

  function toast(msg, type) {
    let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    const d = document.createElement('div'); d.className = 'tt ' + (type || 'ok'); d.textContent = msg; t.appendChild(d);
    setTimeout(() => d.remove(), type === 'err' ? 9000 : 2800);
  }
  const putBlob = async (id, canvas) => g.DB.put('assets', { id, blob: await g.Rig.canvasToBlob(canvas) });
  const delAsset = (id) => g.DB.del('assets', id).catch(() => { });
  const setTomb = (key, on) => (on ? g.DB.put('assets', { id: 'off:' + key, data: 1 }) : delAsset('off:' + key));
  const setOwn = (key, on) => (on ? g.DB.put('assets', { id: 'own:' + key, data: 1 }) : delAsset('own:' + key));
  async function refresh() { await host.reloadAssets(); render(); }

  // ===== مصغّرات =====
  function thumb(bmp, label, cls) {
    const id = 'th' + (++uid); pend.push([id, bmp]);
    return `<div class="th ${cls || ''}"><canvas id="${id}" width="120" height="90"></canvas>${label != null ? `<b>${esc(label)}</b>` : ''}</div>`;
  }
  function paint() {
    for (const [id, bmp] of pend) {
      const c = document.getElementById(id); if (!c || !bmp) continue; const x = c.getContext('2d'), w = bmp.width, h = bmp.height, s = Math.min(c.width / w, c.height / h);
      x.clearRect(0, 0, c.width, c.height); x.drawImage(bmp, (c.width - w * s) / 2, (c.height - h * s) / 2, w * s, h * s);
    }
    pend = [];
  }
  const canvasBmp = (cv) => cv;

  // ===== العرض =====
  function render() {
    if (!root || root.hidden) return;
    const R = RS(), Cast = g.Cast; pend = [];
    let h = '';
    // 1) الوجوه
    h += `<section class="card"><h2>١) الوجوه المشتركة (العيون والأفواه) ${badge(R.status.faces)}</h2>
      <p class="hint">ورقة واحدة تخدم كل الشخصيات: 8 أزواج عيون و10 أفواه تُقصّ تلقائياً.</p>`;
    if (R.faces) h += `<div class="thg">${R.faces.eyes.map((b, i) => thumb(b, 'ع' + (i + 1))).join('')}</div><div class="thg">${R.faces.mouths.map((b, i) => thumb(b, 'ف' + (i + 1))).join('')}</div>`;
    h += `<div class="acts"><button data-act="up-faces">📤 ${R.faces ? 'استبدال' : 'رفع'} ورقة الوجوه</button>${R.faces ? '<button data-act="del-faces" class="dng">🗑 حذف</button>' : ''}${(g.Rig.hasBundled('faces') && R.status.faces !== 'bundled') ? '<button data-act="rest-faces">↩ استعادة المضمّنة</button>' : ''}</div></section>`;
    // 2) الشخصيات
    h += `<section class="card"><h2>٢) الشخصيات</h2>`;
    for (const r of Cast.allRoles()) {
      const st = R.status.chars[r.id] || 'none', ch = R.chars[r.id];
      h += `<div class="item"><div class="pv">${ch ? thumb(ch.parts.head, null) : '<div class="th ph">?</div>'}</div><div class="bd"><b>${esc(r.label)}</b> ${badge(st)}<div class="hint">${esc(r.desc || '')} · صوت: ${esc(r.voice)}${r.builtin ? '' : ' · مخصصة'}</div>
        <div class="acts"><button data-act="up-char" data-id="${r.id}">📤 ${ch ? 'استبدال' : 'رفع'} الأجزاء</button><button data-act="cal-char" data-id="${r.id}" ${ch && R.faces ? '' : 'disabled'}>🎚️ معايرة</button>${r.builtin ? '' : `<button data-act="edit-role" data-id="${r.id}">✎ تعديل</button>`}<button data-act="del-char" data-id="${r.id}" class="dng">🗑 حذف</button>${(r.builtin && g.Rig.hasBundled('char', r.id) && st !== 'bundled') ? `<button data-act="rest-char" data-id="${r.id}">↩ المضمّنة</button>` : ''}</div></div></div>`;
    }
    h += `<div class="acts"><button data-act="new-role" class="pri">➕ شخصية جديدة</button></div></section>`;
    // 3) الأشياء
    h += `<section class="card"><h2>٣) الأشياء (إكسسوارات وعناصر)</h2>`;
    for (const o of Cast.allObjects()) {
      const ob = R.objs[o.id], st = R.status.objs[o.id] || 'none';
      h += `<div class="item"><div class="pv">${ob ? thumb(ob.img, null) : '<div class="th ph">?</div>'}</div><div class="bd"><b>${esc(o.label || o.id)}</b> ${badge(st)}<div class="hint">${esc(Cast.KIND_LABELS[o.kind])}${o.always ? ' · يظهر دائماً' : ''}${o.desc ? ' · ' + esc(o.desc) : ''}</div>
        <div class="acts"><button data-act="up-obj" data-id="${o.id}">📤 ${ob ? 'استبدال' : 'رفع صورة'}</button><button data-act="cal-obj" data-id="${o.id}" ${ob ? '' : 'disabled'}>🎚️ معايرة</button>${o.builtin ? '' : `<button data-act="edit-obj" data-id="${o.id}">✎ تعديل</button>`}<button data-act="del-obj" data-id="${o.id}" class="dng">🗑 حذف</button>${(o.builtin && g.Rig.hasBundled('obj', o.id) && st !== 'bundled') ? `<button data-act="rest-obj" data-id="${o.id}">↩ المضمّنة</button>` : ''}</div></div></div>`;
    }
    h += `<div class="acts"><button data-act="new-obj" class="pri">➕ شيء جديد</button></div></section>`;
    // 4) الخلفيات
    h += `<section class="card"><h2>٤) الخلفيات</h2><p class="hint">صورة الخيمة: عمودية 9:16 وأفقية 16:9. بدونها يُستعمل رسم الخيمة الاحتياطي.</p>`;
    for (const [o, lab] of [['v', 'عمودية 9:16'], ['h', 'أفقية 16:9']]) {
      const b = R.bg[o], st = R.status.bg[o] || 'none';
      h += `<div class="item"><div class="pv">${b ? thumb(b, null) : '<div class="th ph">?</div>'}</div><div class="bd"><b>خلفية ${lab}</b> ${badge(st)}<div class="acts"><button data-act="up-bg" data-id="${o}">📤 ${b ? 'استبدال' : 'رفع'}</button><button data-act="del-bg" data-id="${o}" class="dng">🗑 حذف</button>${(g.Rig.hasBundled('bg', o) && st !== 'bundled') ? `<button data-act="rest-bg" data-id="${o}">↩ المضمّنة</button>` : ''}</div></div></div>`;
    }
    h += `</section>`;
    // 5) نسخ احتياطي
    h += `<section class="card"><h2>٥) النسخة الاحتياطية</h2><div class="acts"><button data-act="bk-light">💾 نسخة المعايرة (خفيفة)</button><button data-act="bk-full">📦 نسخة كاملة مع الصور</button><button data-act="bk-in">📥 استعادة نسخة</button></div><p class="hint">الصور المرفوعة والمعايرات محفوظة في المتصفح وتتفوق على الصور المضمّنة في مجلد rigs.</p></section>`;
    $('#wsBody').innerHTML = h; paint();
    $('#wsBadge2').textContent = g.Rig.counts().real + '/' + g.Rig.counts().total;
  }

  // ===== معاينة القص قبل الاعتماد =====
  function showPreview(title, items, onOk, note) {
    let d = $('#wsPrev'); if (!d) { d = document.createElement('dialog'); d.id = 'wsPrev'; document.body.appendChild(d); }
    pend = [];
    d.innerHTML = `<div class="dlg-body"><div class="dlg-head"><h2>${esc(title)}</h2></div><p class="hint">${esc(note || 'تحقق من القطع المقصوصة وأرقامها ثم اعتمدها.')}</p>
      <div class="thg big">${items.map((it, i) => thumb(it.canvas, it.label || (i + 1))).join('')}</div>
      <div class="acts"><button class="pri" id="pvOk">✓ اعتماد (${items.length} قطعة)</button><button id="pvNo">إلغاء</button></div></div>`;
    d.showModal(); paint();
    $('#pvNo', d).onclick = () => d.close();
    $('#pvOk', d).onclick = async () => { $('#pvOk', d).disabled = true; try { await onOk(); d.close(); } catch (e) { toast('فشل الحفظ: ' + e.message, 'err'); $('#pvOk', d).disabled = false; } };
  }
  function pick(accept) {
    return new Promise((res) => { const f = document.createElement('input'); f.type = 'file'; f.accept = accept || 'image/*'; f.onchange = () => res(f.files[0] || null); f.click(); });
  }
  const sliceErr = (e) => toast(e instanceof g.Rig.SliceError ? e.message : 'تعذّر قراءة الصورة: ' + e.message, 'err');

  // ===== عمليات الرفع =====
  async function upFaces() {
    const f = await pick(); if (!f) return;
    try {
      const s = await g.Rig.sliceFaceSheet(f);
      const items = s.eyes.map((c, i) => ({ canvas: c, label: 'ع' + (i + 1) + ' · ' + g.Rig.EYE_LABELS[i] })).concat(s.mouths.map((c, i) => ({ canvas: c, label: 'ف' + (i + 1) + ' · ' + g.Rig.MOUTH_LABELS[i] })));
      showPreview('معاينة ورقة الوجوه (8 عيون + 10 أفواه)', items, async () => {
        for (let i = 0; i < 8; i++) await putBlob(g.Rig.assetKey.eye(i), s.eyes[i]);
        for (let i = 0; i < 10; i++) await putBlob(g.Rig.assetKey.mouth(i), s.mouths[i]);
        await setOwn('faces', true); await setTomb('faces', false); await refresh(); toast('تم اعتماد الوجوه ✓');
      });
    } catch (e) { sliceErr(e); }
  }
  async function upChar(id) {
    const f = await pick(); if (!f) return;
    try {
      const s = await g.Rig.sliceCharSheet(f), names = Object.keys(s.parts);
      showPreview('معاينة أجزاء الشخصية (' + names.length + ' أجزاء)', names.map((n) => ({ canvas: s.parts[n], label: g.Rig.PART_LABELS[n] })), async () => {
        for (const n of g.Rig.PARTS) { if (s.parts[n]) await putBlob(g.Rig.assetKey.part(id, n), s.parts[n]); else await delAsset(g.Rig.assetKey.part(id, n)); }
        await setOwn('char:' + id, true); await setTomb('char:' + id, false); await refresh(); toast('تم اعتماد الشخصية ✓');
      }, names.length === 7 ? 'الورقة بسبعة أجزاء: ستعمل الشخصية دون الجزء السفلي الجالس.' : null);
    } catch (e) { sliceErr(e); }
  }
  async function upObj(id) {
    const f = await pick(); if (!f) return;
    try {
      const s = await g.Rig.processObject(f);
      showPreview('معاينة الشيء بعد إزالة الخلفية وقص الهوامش', [{ canvas: s.canvas, label: s.keyed ? 'أُزيلت الخلفية' : 'شفافية أصلية' }], async () => {
        await putBlob(g.Rig.assetKey.obj(id), s.canvas); await setTomb('obj:' + id, false); await refresh(); toast('تم اعتماد الصورة ✓');
      });
    } catch (e) { sliceErr(e); }
  }
  async function upBg(o) {
    const f = await pick(); if (!f) return;
    try {
      const bmp = await createImageBitmap(f), sc = Math.min(1, 1920 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const ratio = c.width / c.height, want = o === 'v' ? 9 / 16 : 16 / 9;
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
      showPreview('معاينة الخلفية', [{ canvas: c, label: c.width + '×' + c.height }], async () => { await g.DB.put('assets', { id: g.Rig.assetKey.bg(o), blob }); await setTomb('bg:' + o, false); await refresh(); toast('تم اعتماد الخلفية ✓'); },
        Math.abs(ratio - want) > 0.15 ? 'تنبيه: نسبة الصورة بعيدة عن المطلوب (' + (o === 'v' ? '9:16' : '16:9') + ') وستُقصّ أطرافها.' : null);
    } catch (e) { toast('تعذّر قراءة الصورة: ' + e.message, 'err'); }
  }

  // ===== حذف واستعادة =====
  async function wipeChar(id) { for (const n of g.Rig.PARTS) await delAsset(g.Rig.assetKey.part(id, n)); await delAsset('own:char:' + id); await delAsset(g.Rig.assetKey.calChar(id)); }
  async function delChar(id) {
    const r = g.Cast.getRole(id); if (!confirm(r.builtin ? 'إعادة «' + r.label + '» إلى الرسم الاحتياطي؟' : 'حذف الشخصية «' + r.label + '» نهائياً؟')) return;
    await wipeChar(id);
    if (r.builtin) await setTomb('char:' + id, true); else { g.Cast.custom.roles = g.Cast.custom.roles.filter((x) => x.id !== id); await g.Cast.saveCustom(); await delAsset('off:char:' + id); }
    await refresh(); toast('تم');
  }
  async function delObj(id) {
    const o = g.Cast.getObject(id); if (!confirm(o.builtin ? 'إعادة «' + o.label + '» إلى الرسم الاحتياطي؟' : 'حذف «' + o.label + '» نهائياً؟')) return;
    await delAsset(g.Rig.assetKey.obj(id)); await delAsset(g.Rig.assetKey.calObj(id));
    if (o.builtin) await setTomb('obj:' + id, true); else { g.Cast.custom.objects = g.Cast.custom.objects.filter((x) => x.id !== id); await g.Cast.saveCustom(); }
    await refresh(); toast('تم');
  }

  // ===== نماذج التعريف =====
  function formDialog(title, fields, onOk) {
    let d = $('#wsForm'); if (!d) { d = document.createElement('dialog'); d.id = 'wsForm'; document.body.appendChild(d); }
    d.innerHTML = `<form method="dialog" class="dlg-body"><div class="dlg-head"><h2>${esc(title)}</h2></div>${fields.map((f) => `<label>${esc(f.label)}${f.type === 'select' ? `<select name="${f.name}">${f.options.map((o) => `<option value="${esc(o[0])}" ${o[0] === f.value ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>` : f.type === 'check' ? `<input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''}>` : `<input name="${f.name}" value="${esc(f.value || '')}" ${f.ltr ? 'dir="ltr"' : ''}>`}</label>`).join('')}
      <div class="acts"><button class="pri" value="ok">حفظ</button><button type="button" id="fmNo">إلغاء</button></div></form>`;
    d.showModal(); $('#fmNo', d).onclick = () => d.close();
    $('form', d).onsubmit = async () => {
      const v = {}; for (const f of fields) { const e = $('[name=' + f.name + ']', d); v[f.name] = f.type === 'check' ? e.checked : e.value.trim(); }
      try { await onOk(v); } catch (e) { toast(e.message, 'err'); }
    };
  }
  function roleForm(r) {
    formDialog(r ? 'تعديل الشخصية' : 'شخصية جديدة', [
      { name: 'label', label: 'الاسم', value: r && r.label }, { name: 'desc', label: 'الوصف (يراه Gemini عند كتابة السيناريو)', value: r && r.desc },
      { name: 'name', label: 'الاسم الظاهر على اللوحة', value: r && r.defaultName }, { name: 'voice', label: 'الصوت الافتراضي', type: 'select', value: r ? r.voice : 'Charon', options: g.Cast.VOICES.map((v) => [v, v]) },
      { name: 'base', label: 'شكل الرسم الاحتياطي', type: 'select', value: r ? r.base : 'sheikh', options: [['sheikh', 'رجل مسنّ'], ['ajouz', 'امرأة مسنّة']] },
      { name: 'style', label: 'أسلوب النطق (إنجليزي، اختياري)', value: r && r.style, ltr: true },
    ], async (v) => {
      if (!v.label) throw new Error('الاسم مطلوب');
      const rec = { id: r ? r.id : 'c' + Date.now().toString(36), label: v.label, desc: v.desc || v.label, defaultName: v.name || v.label, voice: v.voice, base: v.base, style: v.style || undefined };
      if (r) g.Cast.custom.roles = g.Cast.custom.roles.map((x) => (x.id === r.id ? rec : x)); else g.Cast.custom.roles.push(rec);
      await g.Cast.saveCustom(); $('#wsForm').close(); await refresh(); toast('تم الحفظ ✓');
    });
  }
  function objForm(o) {
    formDialog(o ? 'تعديل الشيء' : 'شيء جديد', [
      { name: 'label', label: 'الاسم', value: o && o.label }, { name: 'desc', label: 'الوصف (يراه Gemini ليعرف متى يستعمله)', value: o && o.desc },
      { name: 'kind', label: 'النوع', type: 'select', value: o ? o.kind : 'hand', options: Object.entries(g.Cast.KIND_LABELS) },
      { name: 'always', label: 'يظهر دائماً في المشهد (لا يختاره Gemini)', type: 'check', value: o && o.always },
    ], async (v) => {
      if (!v.label) throw new Error('الاسم مطلوب');
      const rec = { id: o ? o.id : 'o' + Date.now().toString(36), label: v.label, desc: v.desc, kind: v.kind, always: v.kind !== 'hand' && v.always };
      if (o) g.Cast.custom.objects = g.Cast.custom.objects.map((x) => (x.id === o.id ? rec : x)); else g.Cast.custom.objects.push(rec);
      await g.Cast.saveCustom(); $('#wsForm').close(); await refresh(); toast('تم الحفظ ✓' + (o ? '' : ' — ارفع صورته الآن'));
    });
  }

  // ===== المحرر ذو المعاينة الحية =====
  function openEditor(type, id) {
    const R = RS(), Cast = g.Cast, subj = () => (type === 'char' ? R.chars[id] : R.objs[id]);
    if (!subj()) return;
    const def = type === 'char' ? Cast.getRole(id) : Cast.getObject(id), orig = JSON.parse(JSON.stringify(subj().cal)); let saved = false;
    const sliders = type === 'char' ? g.Rig.CHAR_SLIDERS : g.Rig.OBJ_SLIDERS.concat(def.kind === 'hand' ? g.Rig.HAND_SLIDERS : []);
    const roles = Cast.allRoles().filter((r) => R.chars[r.id]);
    let d = $('#wsEdit'); if (!d) { d = document.createElement('dialog'); d.id = 'wsEdit'; document.body.appendChild(d); }
    const opt = (arr, cur) => arr.map((x) => `<option value="${esc(x[0])}" ${x[0] === cur ? 'selected' : ''}>${esc(x[1])}</option>`).join('');
    const handObjs = [['', 'بلا شيء']].concat(Cast.allObjects().filter((o) => o.kind === 'hand' && R.objs[o.id]).map((o) => [o.id, o.label]));
    d.innerHTML = `<div class="dlg-body ed"><div class="dlg-head"><h2>🎚️ معايرة: ${esc(def.label)}</h2><button type="button" id="edClose" class="ghost">إغلاق ✕</button></div>
      <div class="edwrap"><canvas id="edCv" width="360" height="640"></canvas>
      <div class="edctl">
        <div class="row2"><label>الانفعال<select id="edEmo">${opt(Cast.allRoles && g.Theater.LISTS.emotion.map((e) => [e, e]), 'neutral')}</select></label>
        <label>الحركة<select id="edGes">${opt(g.Theater.LISTS.gesture.map((e) => [e, e]), 'none')}</select></label></div>
        <div class="row2"><label>${type === 'char' ? 'شيء في اليد' : 'المتحدث'}<select id="edObj">${type === 'char' ? opt(handObjs, '') : opt(roles.map((r) => [r.id, r.label]), roles[0] && roles[0].id)}</select></label>
        <label class="chk"><input type="checkbox" id="edSpeak" checked> تحدّث</label></div>
        <div id="edSl"></div>
        ${type === 'char' ? '<label class="chk"><input type="checkbox" id="edFlip"> قلب الكف (عكس اتجاه الإبهام)</label>' : '<label class="chk"><input type="checkbox" id="edFlip"> قلب الاتجاه</label>'}
        <div class="acts"><button class="pri" type="button" id="edSave">💾 حفظ المعايرة</button><button type="button" id="edReset">↺ إعادة الضبط</button></div>
      </div></div></div>`;
    const sl = $('#edSl', d);
    const buildSliders = () => {
      const cal = subj().cal; sl.innerHTML = sliders.map((s) => `<label class="sl">${esc(s[1])} <output>${(+cal[s[0]]).toFixed(s[4] < 1 ? 2 : 0)}</output><input type="range" data-k="${s[0]}" min="${s[2]}" max="${s[3]}" step="${s[4]}" value="${cal[s[0]]}"></label>`).join('');
      $('#edFlip', d).checked = !!(type === 'char' ? cal.flipHands : cal.flip);
    };
    buildSliders();
    sl.oninput = (e) => { const k = e.target.dataset.k; if (!k) return; const s = sliders.find((x) => x[0] === k); subj().cal[k] = +e.target.value; e.target.previousElementSibling.textContent = (+e.target.value).toFixed(s[4] < 1 ? 2 : 0); };
    $('#edFlip', d).onchange = (e) => { subj().cal[type === 'char' ? 'flipHands' : 'flip'] = e.target.checked; };
    d.showModal();
    let raf = 0; const cv = $('#edCv', d), cx = cv.getContext('2d');
    const loop = (ts) => {
      if (!d.open) return; const t = ts / 1000, speak = $('#edSpeak', d).checked, env = new Float32Array(260);
      for (let i = 0; i < env.length; i++) env[i] = speak ? Math.abs(Math.sin(i * 0.35)) * (0.55 + 0.45 * Math.sin(i * 0.07)) : 0;
      const seats = Cast.seats(g.Settings.get()); let speaker, shot, others = roles.filter((r) => r.id !== (type === 'char' ? id : null));
      if (type === 'char') { seats.right = id; seats.left = (others[0] || { id: seats.left }).id; speaker = id; }
      else { speaker = $('#edObj', d).value || seats.right; seats.right = speaker; seats.left = (roles.find((r) => r.id !== speaker) || { id: seats.left }).id; }
      shot = { speaker, phase: 'story', emotion: $('#edEmo', d).value, gesture: $('#edGes', d).value, camera: (type === 'obj' && def.kind !== 'hand') ? 'wide' : 'focus', dur: 5, env, text: '', audioDur: 3, to_viewers: false };
      shot.object = type === 'char' ? ($('#edObj', d).value || '') : id;
      g.Stage.draw(cx, cv.width, cv.height, { opts: { orient: 'v', costume: 'general', ambience: 'night', names: {}, seats }, shot, prevShot: null, tin: t % 5, t, subs: null });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const close = () => { cancelAnimationFrame(raf); if (!saved) Object.assign(subj().cal, orig); d.close(); render(); };
    $('#edClose', d).onclick = close; d.addEventListener('cancel', () => { cancelAnimationFrame(raf); if (!saved) Object.assign(subj().cal, orig); });
    $('#edSave', d).onclick = async () => { await g.DB.put('assets', { id: type === 'char' ? g.Rig.assetKey.calChar(id) : g.Rig.assetKey.calObj(id), data: subj().cal }); saved = true; Object.assign(orig, subj().cal); saved = false; toast('تم حفظ المعايرة ✓'); };
    $('#edReset', d).onclick = async () => {
      await delAsset(type === 'char' ? g.Rig.assetKey.calChar(id) : g.Rig.assetKey.calObj(id)); await host.reloadAssets(); Object.assign(orig, subj().cal); buildSliders(); toast('أُعيد الضبط');
    };
  }

  // ===== أحداث =====
  async function onClick(e) {
    const b = e.target.closest('button[data-act]'); if (!b) return; const a = b.dataset.act, id = b.dataset.id;
    try {
      switch (a) {
        case 'up-faces': return upFaces();
        case 'del-faces': if (!confirm('حذف الوجوه المشتركة؟ ستعود الشخصيات إلى الرسم الاحتياطي.')) return; for (let i = 0; i < 8; i++) await delAsset(g.Rig.assetKey.eye(i)); for (let i = 0; i < 10; i++) await delAsset(g.Rig.assetKey.mouth(i)); await delAsset('own:faces'); await setTomb('faces', true); return refresh();
        case 'rest-faces': for (let i = 0; i < 8; i++) await delAsset(g.Rig.assetKey.eye(i)); for (let i = 0; i < 10; i++) await delAsset(g.Rig.assetKey.mouth(i)); await delAsset('own:faces'); await setTomb('faces', false); return refresh();
        case 'up-char': return upChar(id);
        case 'cal-char': return openEditor('char', id);
        case 'del-char': return delChar(id);
        case 'rest-char': await wipeChar(id); await setTomb('char:' + id, false); return refresh();
        case 'new-role': return roleForm(null);
        case 'edit-role': return roleForm(g.Cast.getRole(id));
        case 'up-obj': return upObj(id);
        case 'cal-obj': return openEditor('obj', id);
        case 'del-obj': return delObj(id);
        case 'rest-obj': await delAsset(g.Rig.assetKey.obj(id)); await delAsset(g.Rig.assetKey.calObj(id)); await setTomb('obj:' + id, false); return refresh();
        case 'new-obj': return objForm(null);
        case 'edit-obj': return objForm(g.Cast.getObject(id));
        case 'up-bg': return upBg(id);
        case 'del-bg': if (!confirm('حذف الخلفية؟')) return; await delAsset(g.Rig.assetKey.bg(id)); await setTomb('bg:' + id, true); return refresh();
        case 'rest-bg': await delAsset(g.Rig.assetKey.bg(id)); await setTomb('bg:' + id, false); return refresh();
        case 'bk-light': case 'bk-full': { const blob = await g.Backup.exportWorkshop(a === 'bk-full'), u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = a === 'bk-full' ? 'workshop-full.json' : 'workshop-calibration.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return toast('تم إنشاء النسخة ✓'); }
        case 'bk-in': { const f = await pick('application/json,.json'); if (!f) return; const n = await g.Backup.importWorkshop(f); await refresh(); return toast('تمت استعادة ' + n + ' عنصر ✓'); }
      }
    } catch (er) { toast('خطأ: ' + er.message, 'err'); }
  }

  function init(h) {
    host = h; root = $('#workshop');
    $('#wsBack').onclick = () => { root.hidden = true; document.body.classList.remove('noscroll'); h.reloadAssets(); };
    root.addEventListener('click', onClick);
  }
  function open() { root.hidden = false; document.body.classList.add('noscroll'); render(); root.scrollTop = 0; }

  g.Workshop = { init, open, render, toast };
})(window);
