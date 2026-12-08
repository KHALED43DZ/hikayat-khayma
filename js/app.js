/* app.js — الواجهة + خط الإنتاج: (ترند) ← سيناريو ← صوت ← تصوير ← حفظ */
(function (g) {
  'use strict';
  const VERSION = '2.0.0';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const NUM = new Set(['duration', 'quality', 'workers']);
  const state = { busy: false, ac: null, resumable: null, urls: [] };
  const GAP = 0.3, LEAD = 0.5, TAIL = 1.0;
  const SHOTS_BY_MIN = { 1: 7, 2: 13, 3: 20 }, MIN_BY_MIN = { 1: 7, 2: 9, 3: 12 };

  // ===== مساعدات واجهة =====
  function log(msg, cls) {
    const d = document.createElement('div'); if (cls) d.className = cls;
    d.textContent = new Date().toLocaleTimeString('ar-DZ-u-nu-latn', { hour12: false }) + '  ' + msg;
    const l = $('#log'); l.appendChild(d); l.scrollTop = l.scrollHeight; if (l.children.length > 200) l.firstChild.remove();
  }
  function setStep(n, st) { const e = $('[data-step="' + n + '"]'); if (e) e.className = st || ''; }
  function resetSteps() { $$('#steps span').forEach((e) => (e.className = '')); prog(0); }
  function prog(p) { $('#barFill').style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'; }
  const keysOf = (txt) => String(txt || '').split(/[\s,;]+/).map((x) => x.trim()).filter((x) => x.length > 20);
  const safeName = (s) => (String(s || 'حكاية').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'حكاية');
  const fmtDur = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

  // ===== إعدادات: ربط الحقول =====
  const DEF_SCRIPT = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'], DEF_TTS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
  function fillModels() {
    const S = Settings.get();
    const fill = (id, saved, defs, cur) => { const list = [...new Set([...(saved && saved.length ? saved : defs), cur].filter(Boolean))]; $(id).innerHTML = list.map((m) => `<option value="${m}">${m}</option>`).join(''); $(id).value = cur; };
    fill('#selScriptModel', S.modelsScript, DEF_SCRIPT, S.scriptModel); fill('#selTtsModel', S.modelsTts, DEF_TTS, S.ttsModel);
  }
  // استخراج المفاتيح من نص ملف: AIza... أو سطر لكل مفتاح
  function extractKeys(txt) {
    const m = String(txt).match(/AIza[0-9A-Za-z_\-]{30,}/g); if (m && m.length) return m;
    return String(txt).split(/[\r\n,;]+/).map((x) => x.replace(/^.*[=:]\s*/, '').trim()).filter((x) => /^[0-9A-Za-z_\-]{30,}$/.test(x));
  }
  function bindKeyTools() {
    let target = null; const fi = $('#keysFile');
    $$('.loadkeys').forEach((b) => b.addEventListener('click', () => { target = b.dataset.target; fi.value = ''; fi.click(); }));
    fi.addEventListener('change', async () => {
      const f = fi.files[0]; if (!f || !target) return; const ta = $('[data-s=' + target + ']');
      const found = extractKeys(await f.text()); const have = keysOf(ta.value), all = [...new Set([...have, ...found])];
      ta.value = all.join('\n'); Settings.set({ [target]: ta.value });
      $('#modelsStatus').textContent = found.length ? '✓ تم تحميل ' + found.length + ' مفتاح من الملف (المجموع ' + all.length + ')' : '✗ لم أجد مفاتيح في الملف';
      log(found.length ? 'تم تحميل ' + found.length + ' مفتاح من الملف' : 'لا توجد مفاتيح صالحة في الملف', found.length ? 'ok' : 'e');
    });
    $('#btnModels').addEventListener('click', async () => {
      const S = Settings.get(), keys = [...new Set([...keysOf(S.keysText), ...keysOf(S.voiceKeysText)])], st = $('#modelsStatus'), btn = $('#btnModels');
      if (!keys.length) { st.textContent = 'أضف مفتاحاً أولاً (يدوياً أو من ملف txt)'; return; }
      btn.disabled = true; st.textContent = 'جارٍ فحص ' + keys.length + ' مفتاح…';
      try {
        const r = await Gemini.listModels(keys);
        if (!r.ok) { st.textContent = '✗ لا مفتاح صالح: ' + (r.bad[0] || ''); return; }
        const p = {}; if (r.script.length) p.modelsScript = r.script; if (r.tts.length) p.modelsTts = r.tts;
        const cur = Settings.get(); if (r.script.length && !r.script.includes(cur.scriptModel)) p.scriptModel = r.script.find((m) => /2\.5-flash$/.test(m)) || r.script[0];
        if (r.tts.length && !r.tts.includes(cur.ttsModel)) p.ttsModel = r.tts[0];
        Settings.set(p); fillModels();
        st.textContent = '✓ ' + r.ok + '/' + keys.length + ' مفتاح صالح — ' + r.script.length + ' نموذج نصي، ' + r.tts.length + ' نموذج صوتي' + (r.bad.length ? ' — مرفوض: ' + r.bad.join(' | ') : '');
        log('تم تحديث قائمة النماذج', 'ok');
      } catch (e) { st.textContent = '✗ ' + e.message; } finally { btn.disabled = false; }
    });
  }

  function fillSeats() {
    const S = Settings.get(), opts = Cast.allRoles().map((r) => `<option value="${r.id}">${r.label}</option>`).join('');
    $$('.seats').forEach((el) => { el.innerHTML = opts; const k = el.dataset.s; el.value = Cast.getRole(S[k]) ? S[k] : (k === 'seatRight' ? 'sheikh' : 'ajouz'); });
  }
  function updateWsBadge() { const c = Rig.counts(), b = $('#wsBadge'); if (b) b.textContent = c.real + '/' + c.total; }
  async function reloadAssets() { await Cast.loadCustom(); await Rig.load(); fillSeats(); updateWsBadge(); }

  function bindSettings() {
    fillModels(); bindKeyTools();
    const S = Settings.get();
    $('#selStory').innerHTML = Object.entries(Gemini.STORY_TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    $('#selCostume').innerHTML = Object.entries(Theater.COSTUMES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    fillSeats();
    $$('.voices').forEach((s) => { s.innerHTML = Cast.VOICES.map((v) => `<option>${v}</option>`).join(''); });
    $$('[data-s]').forEach((el) => {
      const k = el.dataset.s;
      if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k];
      el.addEventListener('change', () => {
        let v = el.type === 'checkbox' ? el.checked : el.value; if (NUM.has(k)) v = Number(v);
        Settings.set({ [k]: v }); if (k === 'orient' || k === 'quality') applyCanvas();
      });
    });
  }

  // ===== canvas =====
  const canvas = $('#stage'), ctx2d = canvas.getContext('2d');
  function sizeCanvas(orient, q) { const d = Stage.dims(orient, q); if (canvas.width !== d.W || canvas.height !== d.H) { canvas.width = d.W; canvas.height = d.H; } $('#stageWrap').classList.toggle('h', orient === 'h'); }
  function applyCanvas() { const S = Settings.get(); sizeCanvas(S.orient, 480); }
  function optsFromSettings(S, names) {
    return { orient: S.orient, quality: S.quality, costume: S.costume, ambience: S.ambience, names: names || {}, seats: Cast.seats(S), subs: { on: S.subOn, size: S.subSize, pos: S.subPos, color: S.subColor, hi: S.subHi, font: S.subFont } };
  }

  function idleNames(S) { const st = Cast.seats(S), n = {}; n[st.right] = (Cast.getRole(st.right) || {}).defaultName; n[st.left] = (Cast.getRole(st.left) || {}).defaultName; return n; }
  function voiceFor(S, id) { if (id === 'sheikh') return S.voiceSheikh; if (id === 'ajouz') return S.voiceAjouz; const r = Cast.getRole(id); return (r && r.voice) || 'Charon'; }
  // idle: الشخصيتان تتنفسان قبل البدء
  function idleLoop(ts) {
    if (!state.busy) {
      const S = Settings.get(); sizeCanvas(S.orient, 480);
      Stage.draw(ctx2d, canvas.width, canvas.height, { opts: optsFromSettings(S, idleNames(S)), shot: { speaker: null, camera: 'wide', dur: 4 }, tin: 1, t: ts / 1000, subs: null });
    }
    requestAnimationFrame(idleLoop);
  }

  const RUNTIME = ['buf', 'env', 'audioDur', 't0', 'dur', '_words', '_wt'];
  function saveProject(p) {
    const q = Object.assign({}, p, { script: Object.assign({}, p.script, { shots: p.script.shots.map((s) => { const c = Object.assign({}, s); RUNTIME.forEach((k) => delete c[k]); return c; }) }) });
    delete q.total; return DB.put('projects', q);
  }

  // ===== الصوت → AudioBuffer + غلاف الفم =====
  function buildRuntime(project) {
    const shots = project.script.shots; let t = LEAD;
    shots.forEach((s, i) => {
      const pcm = new Int16Array(project.audio[i]), n = pcm.length;
      const buf = new AudioBuffer({ length: n, sampleRate: 24000, numberOfChannels: 1 });
      const ch = buf.getChannelData(0); for (let k = 0; k < n; k++) ch[k] = pcm[k] / 32768;
      // غلاف: RMS كل 20ms
      const win = 480, cnt = Math.ceil(n / win), env = new Float32Array(cnt);
      for (let w = 0; w < cnt; w++) { let a = 0, m = 0; for (let k = w * win; k < Math.min(n, (w + 1) * win); k++) { const v = ch[k]; a += v * v; m++; } env[w] = Math.sqrt(a / Math.max(1, m)); }
      const sorted = [...env].sort((a, b) => a - b), ref = sorted[Math.floor(sorted.length * 0.9)] || 0.1;
      const e50 = new Float32Array(Math.ceil(n / 24000 * 50) + 2);
      for (let q = 0; q < e50.length; q++) { const x = q * 0.02 / 0.02; const v = env[Math.min(cnt - 1, Math.floor(x))] || 0; e50[q] = Math.min(1, v / ref * 0.85); }
      for (let q = 1; q < e50.length; q++) e50[q] = e50[q - 1] * 0.45 + e50[q] * 0.55; // تنعيم
      s.audioDur = n / 24000; s.env = e50; s.buf = buf; s.t0 = t; s.dur = s.audioDur + GAP + (i === shots.length - 1 ? TAIL : 0);
      s._words = null; s._wt = null; t += s.dur;
    });
    project.total = t;
  }
  function drawAt(project, t, c, W, H) {
    const shots = project.script.shots; let i = -1;
    for (let k = 0; k < shots.length; k++) if (t >= shots[k].t0) i = k; else break;
    const shot = i < 0 ? { speaker: null, camera: 'wide', dur: LEAD, text: '' } : shots[i];
    Stage.draw(c, W, H, { opts: project.opts, shot, prevShot: i > 0 ? shots[i - 1] : null, tin: i < 0 ? 0 : t - shot.t0, t, subs: project.opts.subs });
  }

  function noiseBuf(ac, secs, kind) {
    const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) {
      if (kind === 'wind') { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      else d[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * (0.4 + Math.random() * 0.6) : 0;
    }
    return b;
  }

  // ===== تشغيل + تسجيل =====
  async function play(project, o) {
    const S = Settings.get(), { W, H } = Stage.dims(project.opts.orient, project.opts.quality);
    sizeCanvas(project.opts.orient, project.opts.quality); canvas.width = W; canvas.height = H;
    const ac = new (g.AudioContext || g.webkitAudioContext)(); state.ac = ac; await ac.resume();
    const dest = ac.createMediaStreamDestination(), out = ac.createGain(); out.connect(dest);
    if (!(o.record && S.muteRec)) out.connect(ac.destination);
    const t0 = ac.currentTime + 0.25;
    for (const s of project.script.shots) { const src = ac.createBufferSource(); src.buffer = s.buf; src.connect(out); src.start(t0 + s.t0); }
    if (S.ambient) {
      const wind = ac.createBufferSource(); wind.buffer = noiseBuf(ac, 4, 'wind'); wind.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; const wg = ac.createGain(); wg.gain.value = 0.05;
      wind.connect(lp); lp.connect(wg); wg.connect(out); wind.start(t0);
      const fire = ac.createBufferSource(); fire.buffer = noiseBuf(ac, 3, 'crackle'); fire.loop = true;
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800; const fg = ac.createGain(); fg.gain.value = 0.12;
      fire.connect(hp); hp.connect(fg); fg.connect(out); fire.start(t0);
    }
    let rec = null; if (o.record) rec = Recorder.start(canvas, dest.stream, { fps: 30, bps: { 480: 2.5e6, 720: 5e6, 1080: 9e6 }[project.opts.quality] || 5e6 });
    $('#liveBadge').hidden = !o.record;
    let wl = null; try { wl = await navigator.wakeLock.request('screen'); } catch (e) { }
    let done = false, raf = 0, iv = 0;
    const result = await new Promise((resolve) => {
      const finish = async (aborted) => {
        if (done) return; done = true; cancelAnimationFrame(raf); clearInterval(iv);
        drawAt(project, Math.min(project.total, ac.currentTime - t0), ctx2d, W, H);
        await new Promise((r) => setTimeout(r, 350));
        let blob = null; if (rec) blob = await rec.stop();
        try { await ac.close(); } catch (e) { } state.ac = null; $('#liveBadge').hidden = true; try { wl && wl.release(); } catch (e) { }
        resolve(aborted ? null : { blob, mime: rec && rec.mime, ext: rec && rec.ext });
      };
      const tick = () => {
        if (o.sig && o.sig.aborted) return finish(true);
        const t = ac.currentTime - t0; drawAt(project, Math.max(0, t), ctx2d, W, H); prog(Math.min(1, Math.max(0, t) / project.total));
        if (t >= project.total) finish(false);
      };
      const loop = () => { tick(); if (!done) raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      iv = setInterval(() => { if (document.hidden) tick(); }, 100);
    });
    return result;
  }

  // ===== توليد الصوت (workers + مجمّع مفاتيح) =====
  async function voiceAll(project, S, sig) {
    const shots = project.script.shots, todo = shots.map((_, i) => i).filter((i) => !project.audio[i]);
    if (!todo.length) return;
    let done = shots.length - todo.length; const upd = () => prog(done / shots.length);
    if (project.demo) {
      for (const i of todo) { const rl = Cast.getRole(shots[i].speaker), p = Gemini.demoVoice(shots[i].text, rl && rl.base === 'ajouz' ? 'ajouz' : 'sheikh'); project.audio[i] = p.buffer; done++; upd(); await Gemini.sleep(15, sig); }
      return;
    }
    const keys = keysOf(S.voiceKeysText).length ? keysOf(S.voiceKeysText) : keysOf(S.keysText);
    const pool = new Gemini.KeyPool(keys, 'الصوت'); let lastWarn = 0, stop = null, next = 0; const failed = [];
    const onWait = (ms) => { if (Date.now() - lastWarn > 8000) { lastWarn = Date.now(); log('⏸ حدّ الاستعمال: انتظار ' + Math.ceil(ms / 1000) + ' ث ثم الاستئناف تلقائياً…', 'w'); } };
    const worker = async () => {
      while (!stop && next < todo.length) {
        const i = todo[next++], s = shots[i];
        try {
          const pcm = await Gemini.tts({ pool, model: S.ttsModel, role: s.speaker, text: s.text, voice: voiceFor(S, s.speaker), sig, onWait });
          project.audio[i] = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength); done++; upd(); log('🔊 صوت اللقطة ' + (i + 1) + '/' + shots.length);
        } catch (e) {
          if (e.name === 'AbortError') { stop = e; return; }
          if (e.name === 'QuotaError' && e.dead) { stop = e; return; }
          failed.push(i); log('✗ فشل صوت اللقطة ' + (i + 1) + ': ' + e.message, 'e');
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(6, S.workers || 2)) }, worker));
    if (stop) throw stop;
    if (failed.length || shots.some((_, i) => !project.audio[i])) throw new Error('لم تكتمل أصوات ' + (shots.length - project.audio.filter(Boolean).length) + ' لقطة — اضغط «استئناف»');
  }

  // ===== خط الإنتاج =====
  async function generate() {
    if (state.busy) return;
    const S = Settings.get(), keys = keysOf(S.keysText), demo = S.demo || !keys.length;
    if (!S.demo && !keys.length) log('لا توجد مفاتيح Gemini — سيعمل الوضع التجريبي (صوت اصطناعي). أضف المفاتيح من الإعدادات.', 'w');
    setBusy(true); resetSteps(); state.resumable = null; const ac = new AbortController(); state.abort = ac;
    let project = null; const seats = Cast.seats(S);
    try {
      let script;
      if (demo) { setStep('trend', 'skip'); setStep('script', 'run'); script = Gemini.demoScript(seats); log('وضع تجريبي: سيناريو جاهز'); }
      else {
        const pool = new Gemini.KeyPool(keys, 'التحليل'); const onWait = (ms) => log('⏸ انتظار حصة المفتاح ' + Math.ceil(ms / 1000) + ' ث…', 'w');
        let trendNote = '';
        if (S.story === 'trend') { setStep('trend', 'run'); log('🔎 البحث عن موضوع رائج…'); try { trendNote = await Gemini.genTrend({ pool, model: S.scriptModel, sig: ac.signal, onWait }); log('ترند: ' + trendNote, 'ok'); setStep('trend', 'done'); } catch (e) { if (e.name === 'AbortError') throw e; log('تعذّر البحث، سنختار فكرة عشوائية: ' + e.message, 'w'); setStep('trend', 'err'); } }
        else setStep('trend', 'skip');
        setStep('script', 'run'); log('✍️ كتابة السيناريو…');
        const seed = trendNote ? 'حكاية شعبية مضحكة بأسلوب الأجداد' : Gemini.pickSeed(S.story);
        const recent = await DB.recentTitles(10);
        let raw, lastErr;
        for (let a = 0; a < 3; a++) {
          try { raw = await Gemini.genScript({ pool, model: S.scriptModel, dialect: S.dialect, storyShots: SHOTS_BY_MIN[S.duration] || 13, seats, seed, trendNote, recent, sig: ac.signal, onWait }); script = Gemini.normalize(raw, { minShots: MIN_BY_MIN[S.duration] || 9, seats }); break; }
          catch (e) { if (e.name === 'AbortError' || e.name === 'QuotaError') throw e; lastErr = e; log('محاولة ' + (a + 1) + ' فشلت: ' + e.message, 'w'); }
        }
        if (!script) throw lastErr || new Error('فشل كتابة السيناريو');
      }
      if (demo) script = Gemini.normalize(script, { minShots: 6, seats });
      setStep('script', 'done'); log('🎭 «' + script.title + '» — ' + script.shots.length + ' لقطة', 'ok');
      project = { id: 'p' + Date.now(), title: script.title, script, created: Date.now(), demo, audio: new Array(script.shots.length).fill(null), status: 'partial', opts: optsFromSettings(S, script.names) };
      await saveProject(project);
      await finish(project, S, ac);
    } catch (e) { fail(e, project); }
    finally { setBusy(false); }
  }

  async function finish(project, S, ac) {
    setStep('voice', 'run'); prog(0); log('🎙️ توليد الأصوات…');
    await voiceAll(project, S, ac.signal);
    await saveProject(project); setStep('voice', 'done');
    await renderAndSave(project, S, ac);
  }

  async function renderAndSave(project, S, ac) {
    setStep('render', 'run'); log('🎥 التصوير بزمن الحكاية — أبقِ الشاشة مفتوحة…'); buildRuntime(project);
    const res = await play(project, { record: true, sig: ac.signal });
    if (!res) throw new DOMException('aborted', 'AbortError');
    if (!res.blob || !res.blob.size) throw new Error('التسجيل فارغ — جرّب متصفحاً حديثاً (Chrome)');
    setStep('render', 'done'); setStep('save', 'run');
    const vid = { id: 'v' + Date.now(), projectId: project.id, title: project.title, blob: res.blob, mime: res.mime, ext: res.ext, created: Date.now(), dur: project.total, orient: project.opts.orient, quality: project.opts.quality };
    await DB.put('videos', vid); project.status = 'done'; await saveProject(project);
    setStep('save', 'done'); prog(1); log('✅ تم الحفظ في المكتبة (' + (res.blob.size / 1048576).toFixed(1) + ' ميغابايت)', 'ok'); await renderLibrary();
  }

  function fail(e, project) {
    if (e && e.name === 'AbortError') { log('أُلغيت العملية', 'w'); $$('#steps .run').forEach((x) => x.className = 'err'); }
    else { log('✗ ' + (e && e.message || e), 'e'); $$('#steps .run').forEach((x) => x.className = 'err'); if (project && project.status === 'partial') { state.resumable = project; $('#btnResume').hidden = false; } }
    if (project && project.status === 'partial') saveProject(project).catch(() => { });
    if (project && project.status === 'partial' && e && e.name === 'AbortError') { state.resumable = project; $('#btnResume').hidden = false; }
  }

  async function resume() {
    const p = state.resumable; if (!p || state.busy) return;
    const S = Settings.get(); setBusy(true); const ac = new AbortController(); state.abort = ac; $('#btnResume').hidden = true; resetSteps(); setStep('script', 'done'); setStep('trend', 'skip');
    try { p.demo = p.demo || (!keysOf(S.keysText).length); await finish(p, S, ac); state.resumable = null; } catch (e) { fail(e, p); } finally { setBusy(false); }
  }
  function setBusy(b) {
    state.busy = b; $('#btnGo').disabled = b; $('#btnCancel').hidden = !b; if (b) $('#btnResume').hidden = true;
    $$('[data-s]').forEach((el) => { if (['orient', 'quality', 'costume', 'ambience', 'story', 'duration'].includes(el.dataset.s)) el.disabled = b; });
    if (!b) $('#liveBadge').hidden = true;
  }

  // ===== المكتبة =====
  async function renderLibrary() {
    state.urls.forEach((u) => URL.revokeObjectURL(u)); state.urls = [];
    const vids = (await DB.all('videos')).sort((a, b) => b.created - a.created), box = $('#library'); box.innerHTML = '';
    $('#libEmpty').hidden = vids.length > 0;
    for (const v of vids) {
      const url = URL.createObjectURL(v.blob); state.urls.push(url);
      const d = document.createElement('div'); d.className = 'vcard';
      d.innerHTML = `<video controls playsinline preload="metadata"></video><div class="m"><div class="t"></div><div class="s"></div><div class="b"><button data-a="dl">⬇ تنزيل</button><button data-a="sh">↗ مشاركة</button><button data-a="re">↻ إعادة تصوير</button><button data-a="rm">🗑</button></div></div>`;
      $('video', d).src = url; $('.t', d).textContent = v.title;
      $('.s', d).textContent = fmtDur(v.dur || 0) + ' · ' + (v.orient === 'h' ? 'أفقي' : 'عمودي') + ' · ' + v.quality + 'p · ' + (v.ext || 'webm').toUpperCase() + ' · ' + new Date(v.created).toLocaleDateString('ar-DZ-u-nu-latn');
      $('[data-a=dl]', d).onclick = () => { const a = document.createElement('a'); a.href = url; a.download = safeName(v.title) + '.' + (v.ext || 'webm'); document.body.appendChild(a); a.click(); a.remove(); };
      $('[data-a=sh]', d).onclick = async () => { try { const f = new File([v.blob], safeName(v.title) + '.' + (v.ext || 'webm'), { type: v.mime }); if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: v.title }); else log('المشاركة غير مدعومة هنا — استعمل التنزيل', 'w'); } catch (e) { } };
      $('[data-a=rm]', d).onclick = async () => { if (confirm('حذف هذا الفيديو؟')) { await DB.del('videos', v.id); renderLibrary(); } };
      $('[data-a=re]', d).onclick = () => rerender(v.projectId);
      box.appendChild(d);
    }
  }
  async function rerender(pid) {
    if (state.busy) return; const p = await DB.get('projects', pid);
    if (!p || !p.audio || p.audio.some((a) => !a)) { log('لا يوجد صوت محفوظ لهذه الحلقة', 'e'); return; }
    const S = Settings.get(); p.opts = optsFromSettings(S, p.script.names); setBusy(true); resetSteps(); setStep('trend', 'skip'); setStep('script', 'done'); setStep('voice', 'done');
    const ac = new AbortController(); state.abort = ac; log('↻ إعادة تصوير «' + p.title + '» بالإعدادات الحالية (دون استهلاك حصة)');
    try { await renderAndSave(p, S, ac); } catch (e) { fail(e, null); } finally { setBusy(false); }
  }

  // ===== نسخ احتياطي =====
  function dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

  async function init() {
    try { await Cast.loadCustom(); await Rig.load(); } catch (e) { console.warn('rig', e); }
    bindSettings(); applyCanvas(); updateWsBadge();
    if (g.Workshop) Workshop.init({ reloadAssets, log, optsFromSettings });
    $('#btnWorkshop').onclick = () => Workshop.open();
    $('#ver').textContent = 'الإصدار v' + VERSION; $('#aboutVer').textContent = 'حكايات الخيمة — الإصدار v' + VERSION;
    $('#btnSettings').onclick = () => $('#dlg').showModal();
    $('#btnGo').onclick = generate; $('#btnCancel').onclick = () => { if (state.abort) state.abort.abort(); };
    $('#btnResume').onclick = resume;
    $('#bkLight').onclick = async () => dl(await Backup.exportBackup(false), 'hikayat-khayma-light.json');
    $('#bkFull').onclick = async () => dl(await Backup.exportBackup(true), 'hikayat-khayma-full.json');
    $('#bkImport').onclick = () => $('#bkFile').click();
    $('#bkFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await Backup.importBackup(f); log('تمت الاستعادة', 'ok'); location.reload(); } catch (er) { log('فشلت الاستعادة: ' + er.message, 'e'); } };
    requestAnimationFrame(idleLoop);
    await renderLibrary();
    try { const ps = (await DB.all('projects')).filter((p) => p.status === 'partial').sort((a, b) => b.created - a.created); if (ps[0]) { state.resumable = ps[0]; $('#btnResume').hidden = false; log('توجد حلقة غير مكتملة «' + ps[0].title + '» — يمكنك الاستئناف', 'w'); } } catch (e) { }
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js?v=' + VERSION).catch(() => { });
    g.HK = { VERSION, drawAt, buildRuntime, play, state, reloadAssets };
  }
  document.addEventListener('DOMContentLoaded', init);
})(window);
