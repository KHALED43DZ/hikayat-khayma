/* gemini.js — الاتصال بـ Gemini (سيناريو JSON، ترند، TTS) + وضع demo */
(function (g) {
  'use strict';
  const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
  const L = () => g.Theater.LISTS;
  const sleep = (ms, sig) => new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    if (sig) sig.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('aborted', 'AbortError')); }, { once: true });
  });

  class QuotaError extends Error {
    constructor(msg, retryMs, dead) { super(msg); this.name = 'QuotaError'; this.retryMs = retryMs || 30000; this.dead = !!dead; }
  }

  // ===== مجمّع المفاتيح =====
  class KeyPool {
    constructor(keys, label) { this.label = label || ''; this.keys = keys.map((k) => ({ k, until: 0, dead: false })); this.i = 0; }
    get size() { return this.keys.length; }
    alive() { return this.keys.filter((x) => !x.dead).length; }
    async acquire(sig, onWait) {
      for (; ;) {
        if (sig && sig.aborted) throw new DOMException('aborted', 'AbortError');
        const live = this.keys.filter((x) => !x.dead);
        if (!live.length) throw new QuotaError('نفدت حصة كل المفاتيح (' + this.label + ')', 0, true);
        const now = Date.now();
        for (let n = 0; n < this.keys.length; n++) {
          const x = this.keys[(this.i + n) % this.keys.length];
          if (!x.dead && x.until <= now) { this.i = (this.i + n + 1) % this.keys.length; return x; }
        }
        const wait = Math.max(500, Math.min(...live.map((x) => x.until)) - now);
        if (onWait) onWait(wait);
        await sleep(Math.min(wait, 5000), sig);
      }
    }
    penalize(x, e) { if (e.dead) x.dead = true; else x.until = Date.now() + (e.retryMs || 30000); }
  }

  async function call(pool, model, body, { sig, onWait, tries = 4 } = {}) {
    let last;
    for (let a = 0; a < tries; a++) {
      const key = await pool.acquire(sig, onWait);
      let r; const tc = new AbortController(), to = setTimeout(() => tc.abort(), 60000);
      if (sig) sig.addEventListener('abort', () => tc.abort(), { once: true });
      try {
        r = await fetch(BASE + model + ':generateContent?key=' + encodeURIComponent(key.k), { method: 'POST', signal: tc.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      } catch (e) {
        clearTimeout(to); if (sig && sig.aborted) throw new DOMException('aborted', 'AbortError');
        last = new Error('تعذّر الاتصال بخوادم Google (' + (e.name === 'AbortError' ? 'انتهت المهلة 60 ث' : e.message) + ') — تحقق من الإنترنت أو جرّب VPN/شبكة أخرى'); await sleep(1500 * (a + 1), sig); continue;
      }
      clearTimeout(to);
      if (r.ok) return r.json();
      let j = {}; try { j = await r.json(); } catch (e) { }
      const msg = (j.error && j.error.message) || ('HTTP ' + r.status);
      if (r.status === 429 || /quota|RESOURCE_EXHAUSTED/i.test(msg)) {
        const dead = /limit:\s*0/.test(msg) || /per day|PerDay/i.test(JSON.stringify(j));
        let ms = 30000; const m = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(JSON.stringify(j)); if (m) ms = Math.ceil(parseFloat(m[1]) * 1000) + 500;
        const qe = new QuotaError(msg, ms, dead); pool.penalize(key, qe); last = qe; continue;
      }
      if (r.status === 400 || r.status === 403 || r.status === 404) { if (/API key|PERMISSION|not found|not supported/i.test(msg)) { key.dead = true; } throw new Error(msg); }
      last = new Error(msg); await sleep(1500 * (a + 1), sig);
    }
    throw last || new Error('فشل الاتصال');
  }

  // ===== بذور أفكار (بلا أمثلة ثابتة تتكرر) =====
  const STORY_TYPES = {
    random: { label: '🎲 مفاجأة', seeds: null },
    jha: { label: 'نوادر جحا', seeds: ['جحا يحاول إقناع الناس بشيء غريب فيقع في حيلته', 'جحا مع جيرانه وسؤال محيّر', 'جحا يطبّق نصيحة حرفياً فتنقلب الأمور', 'جحا في السوق وصفقة غير متوقعة', 'جحا يريد أن يبدو ذكياً أمام ضيوفه'] },
    clever: { label: 'حيلة وذكاء', seeds: ['فقير ذكي يخدع تاجراً متكبراً', 'طفل صغير يحلّ مشكلة عجز عنها الكبار', 'امرأة ذكية تنقذ زوجها من ورطة', 'حيلة بسيطة تكشف كذّاباً', 'قاضٍ يحكم بحكمة طريفة'] },
    greedy: { label: 'الطمّاع والقناعة', seeds: ['طمّاع يريد المزيد فيخسر كل شيء', 'رجل قنوع يربح من حيث لا يدري', 'بخيل يحاول التوفير بطريقة مضحكة', 'جار حسود ينقلب عليه حسده', 'تاجر يغشّ في الميزان فيُفضح'] },
    family: { label: 'العائلة والحماة والعروس', seeds: ['عروس ذكية مع حماتها الفضولية', 'رجل يخشى زوجته في موقف محرج', 'عجوز تزوّج حفيدها بطريقتها', 'ضيف ثقيل يطيل الإقامة والمضيف يحتال لإخراجه', 'خلاف بسيط على طبخة يتحوّل إلى مسرحية'] },
    animals: { label: 'حيوانات تتكلم', seeds: ['ثعلب ماكر ودجاجة فطنة', 'حمار عنيد وصاحبه المتعجرف', 'ذئب جائع يقع في فخّ كلامه', 'ديك مغرور وقطّ ماكر', 'جمل صبور وسط قافلة ثرثارة'] },
    desert: { label: 'الصحراء والقوافل', seeds: ['قافلة تضلّ طريقها ودليل يتظاهر بالمعرفة', 'عطشان يصادف بئراً وحارساً غريب الأطوار', 'خيمة ضيافة وضيف يخطئ في التقاليد', 'راعٍ يخدع ذئباً بفطنته', 'سباق جمال وحيلة غير متوقعة'] },
    trend: { label: '🔥 ترند اليوم (بحث)', seeds: null },
  };
  function pickSeed(type) {
    let t = STORY_TYPES[type]; if (!t || !t.seeds) { const ks = Object.keys(STORY_TYPES).filter((k) => STORY_TYPES[k].seeds); t = STORY_TYPES[ks[Math.floor(Math.random() * ks.length)]]; }
    return t.seeds[Math.floor(Math.random() * t.seeds.length)];
  }

  function systemPrompt(o) {
    const Lx = L(), seats = o.seats || { right: 'sheikh', left: 'ajouz' }, R = g.Cast.getRole(seats.right), Lf = g.Cast.getRole(seats.left);
    const objs = g.Cast.pickable();
    return `أنت كاتب سيناريو لقناة حكايات شعبية جزائرية مضحكة. المشهد: خيمة تقليدية يجلس فيها شخصان:
- ${seats.right} (الراوي): ${R.label} — ${R.desc}.
- ${seats.left} (المتفاعل): ${Lf.label} — ${Lf.desc}.
الراوي يروي حكاية شعبية مضحكة، والآخر يتفاعل مع الحكاية بأسئلة وتعليقات وتنبيهات طريفة ويقاطعه أحياناً.
اللغة: ${o.dialect}. اكتب كما يتكلم كبار السن فعلاً، بجمل قصيرة حيّة، بدون فصحى ثقيلة.
الأسلوب: دعابة لطيفة نظيفة، بلا سياسة ولا دين ولا إساءة لأي فئة أو شخص حقيقي، وتنتهي بعبرة خفيفة.

بنية الحلقة (إجبارية):
1) phase="intro": لقطتان أو ثلاث يتوجه فيها الراوي ثم الآخر إلى المشاهدين مباشرة (ترحيب، تقديم عنوان الحكاية، دعوة للمتابعة).
2) phase="story": ${o.storyShots} لقطة تقريباً. الراوي يروي والآخر يسأل ويعلّق (تقريباً لقطة من كل ثلاث للمتفاعل). حبكة واضحة: بداية، مفارقة، ذروة مضحكة، نهاية.
3) phase="outro": لقطتان أو ثلاث تخاطب فيها الشخصيتان المشاهدين: العبرة، طلب الاشتراك والتعليق، وداع طريف.

قواعد اللقطة: متحدث واحد فقط. text من 8 إلى 28 كلمة (لا يزيد عن 200 حرف). لا رموز ولا أقواس ولا ترقيم زائد ولا وصف حركات داخل النص.

المفردات المسموحة بالحرف (ممنوع أي قيمة غيرها):
- speaker: ${seats.right} | ${seats.left}
- phase: ${Lx.phase.join(' | ')}
- emotion (انفعال المتحدث): ${Lx.emotion.join(' | ')}   (neutral عادي، happy مبتسم، laugh ضاحك، surprised مندهش، thinking يفكّر، worried قلق، angry غاضب، sly ماكر، love محب/معجب)
- listener (انفعال المستمع، اختياري): نفس قائمة emotion
- gesture (حركة اليد): ${Lx.gesture.join(' | ')}   (raise رفع اليد، point يشير، wave تلويح للمشاهدين، clap تصفيق، hold_cup كأس شاي، shake هزّ اليد)
- camera: ${Lx.camera.join(' | ')}   (wide مشهد عام، focus تقريب ثابت على المتحدث، push تقريب بطيء)
- prop: إيموجي واحد يمثل عنصر اللقطة (حيوان، طعام، شيء) أو "" إن لم يلزم. استعمله في نصف اللقطات تقريباً.
${objs.length ? '- object: شيء من المخزن يظهر في اللقطة، أو "" إن لم يلزم (لا تستعمله في أكثر من ثلث اللقطات): ' + objs.map((x) => x.id + ' (' + (x.label || x.id) + ' — ' + g.Cast.KIND_LABELS[x.kind] + (x.desc ? '، ' + x.desc : '') + ')').join(' | ') : ''}

أخرج JSON فقط بهذا الشكل (القيم هنا للتوضيح فقط، لا تنسخ نصوصها):
{
 "title": "عنوان قصير للحكاية",
 "names": {"${seats.right}": "اسم للراوي", "${seats.left}": "اسم للمتفاعل"},
 "shots": [
  {"speaker": "${seats.right}", "phase": "intro", "text": "...", "emotion": "happy", "listener": "neutral", "gesture": "wave", "camera": "wide", "prop": "", "object": ""},
  {"speaker": "${seats.left}", "phase": "story", "text": "...", "emotion": "surprised", "listener": "thinking", "gesture": "none", "camera": "focus", "prop": "", "object": ""}
 ]
}`;
  }

  async function genScript(o) {
    const recent = (o.recent || []).slice(0, 10);
    const user = `فكرة الحلقة (اجعلها نقطة انطلاق وابتكر منها حكاية جديدة بتفاصيل من عندك): ${o.seed}
${o.trendNote ? 'موضوع رائج لتحويله إلى حكاية شعبية بأسلوب الأجداد: ' + o.trendNote + '\n' : ''}${recent.length ? 'عناوين حلقات سابقة يجب تجنّب تكرارها أو تشابهها: ' + recent.join(' ، ') + '\n' : ''}رقم عشوائي للتنويع: ${Math.floor(Math.random() * 1e6)}`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt(o) }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 1.1, topP: 0.95 },
    };
    const j = await call(o.pool, o.model, body, { sig: o.sig, onWait: o.onWait });
    const txt = (((j.candidates || [])[0] || {}).content || {}).parts;
    const s = txt && txt.map((p) => p.text || '').join('');
    if (!s) throw new Error('رد فارغ من Gemini (ربما حُجب المحتوى)');
    let data; try { data = JSON.parse(s); } catch (e) { const m = /\{[\s\S]*\}/.exec(s); if (!m) throw new Error('JSON غير صالح'); data = JSON.parse(m[0]); }
    return data;
  }

  async function genTrend(o) {
    const body = {
      contents: [{ role: 'user', parts: [{ text: 'ابحث عن موضوع رائج اليوم في الجزائر يصلح لسخرية خفيفة بريئة (حياة يومية، طقس، طعام، تكنولوجيا، رياضة محلية أو مناسبة اجتماعية). تجنب السياسة والدين والأشخاص الحقيقيين والكوارث. أجب بجملة عربية واحدة تصف الموضوع فقط.' }] }],
      tools: [{ google_search: {} }],
    };
    const j = await call(o.pool, o.model, body, { sig: o.sig, onWait: o.onWait });
    const p = (((j.candidates || [])[0] || {}).content || {}).parts || [];
    return p.map((x) => x.text || '').join('').trim().slice(0, 300);
  }

  // ===== التطبيع: تحقق صارم =====
  function normalize(raw, opt) {
    const Lx = L(), pick = (v, list, d) => (list.includes(v) ? v : d);
    const o = opt || {}, seats = o.seats || { right: 'sheikh', left: 'ajouz' }, roleIds = [seats.right, seats.left], objIds = g.Cast.pickable().map((x) => x.id);
    if (!raw || typeof raw !== 'object') throw new Error('سيناريو غير صالح');
    const arr = Array.isArray(raw.shots) ? raw.shots : (Array.isArray(raw.scenes) ? raw.scenes : []);
    let shots = arr.map((s) => {
      if (!s || typeof s.text !== 'string') return null;
      const text = s.text.replace(/[*_#`\[\]{}<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 220);
      if (text.length < 3) return null;
      let prop = typeof s.prop === 'string' ? s.prop.trim() : '';
      prop = [...prop].slice(0, 3).join(''); if (!/\p{Extended_Pictographic}/u.test(prop)) prop = '';
      return {
        speaker: pick(s.speaker, roleIds, seats.right), phase: pick(s.phase, Lx.phase, 'story'), text,
        emotion: pick(s.emotion, Lx.emotion, 'neutral'), listener: pick(s.listener, Lx.emotion, 'neutral'),
        gesture: pick(s.gesture, Lx.gesture, 'none'), camera: pick(s.camera, Lx.camera, 'wide'), prop, object: pick(typeof s.object === 'string' ? s.object.trim() : '', objIds, ''),
        to_viewers: s.to_viewers === true,
      };
    }).filter(Boolean);
    const min = o.minShots || 8;
    if (shots.length < min) throw new Error('عدد اللقطات قليل (' + shots.length + ' من ' + min + ')');
    shots = shots.slice(0, o.maxShots || 40);
    // ضمان المقدمة والخاتمة
    shots[0].phase = 'intro'; shots[0].speaker = seats.right;
    const lastI = shots.length - 1; shots[lastI].phase = 'outro';
    if (shots[lastI - 1] && shots[lastI - 1].phase === 'story' && shots.length > 6) shots[lastI - 1].phase = 'story';
    shots.forEach((s) => { if (s.phase !== 'story') { s.camera = s.camera === 'push' ? 'wide' : s.camera; } });
    const nm = raw.names || {};
    const clean = (x, d) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 24) : d);
    return {
      title: clean(raw.title, 'حكاية من الخيمة'),
      names: { [seats.right]: clean(nm[seats.right], (g.Cast.getRole(seats.right) || {}).defaultName || 'الراوي'), [seats.left]: clean(nm[seats.left], (g.Cast.getRole(seats.left) || {}).defaultName || 'المتفاعل') },
      shots,
    };
  }

  // ===== TTS =====
  function b64ToInt16(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Int16Array(u.buffer, 0, u.length >> 1); }
  async function tts(o) {
    const role = g.Cast.getRole(o.role) || g.Cast.ROLES.sheikh, style = role.style || "Say in a natural warm elderly Algerian voice with an Algerian Arabic accent";
    const body = {
      contents: [{ parts: [{ text: style + ': ' + o.text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice || role.voice } } } },
    };
    for (let a = 0; a < 3; a++) {
      const j = await call(o.pool, o.model, body, { sig: o.sig, onWait: o.onWait });
      const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      const d = parts.find((p) => p.inlineData && p.inlineData.data);
      if (d) { const pcm = b64ToInt16(d.inlineData.data); if (pcm.length > 2400) return pcm; }
      await sleep(1000, o.sig);
    }
    throw new Error('لم يُرجع Gemini صوتاً لهذه اللقطة');
  }

  // ===== وضع demo: قصص جاهزة + صوت اصطناعي بدون مفاتيح =====
  const DEMOS = [
    {
      title: 'جحا والقدر المستعار', names: { sheikh: 'عمي صالح', ajouz: 'خالتي زهرة' }, shots: [
        { speaker: 'sheikh', phase: 'intro', text: 'السلام عليكم يا أحبابنا يا اللي جاو يتفرجو فينا في الخيمة', emotion: 'happy', gesture: 'wave', camera: 'wide' },
        { speaker: 'ajouz', phase: 'intro', text: 'مرحبا بيكم يا ولادي، قعدو مليح وشدو الشاي، واليوم حكاية تضحك الحجر', emotion: 'happy', gesture: 'hold_cup', camera: 'wide' },
        { speaker: 'sheikh', phase: 'story', text: 'كان يا ما كان، جحا استلف قدر من جارو وقال له نردو لك مليح', emotion: 'neutral', gesture: 'raise', camera: 'focus', prop: '🍲' },
        { speaker: 'ajouz', phase: 'story', text: 'أوه، وجحا يردو؟ هذا إلا يردو بعد عام كامل', emotion: 'sly', gesture: 'none', camera: 'focus' },
        { speaker: 'sheikh', phase: 'story', text: 'وفي الغدوة جاب القدر ومعاه قدر صغير، قال للجار هذا ولد قدرك ولد في داري', emotion: 'laugh', gesture: 'point', camera: 'push', prop: '🍯' },
        { speaker: 'ajouz', phase: 'story', text: 'ولد القدر؟ وهاذ الجار صدقو؟ ما شاء الله على الطمع', emotion: 'surprised', gesture: 'clap', camera: 'focus' },
        { speaker: 'sheikh', phase: 'story', text: 'صدقو يا خالتي، وفرح بالقدر الصغير، وبعدها جحا استلف القدر مرة ثانية', emotion: 'happy', gesture: 'raise', camera: 'focus', prop: '🤝' },
        { speaker: 'ajouz', phase: 'story', text: 'وهاد المرة ما رجعو، صح؟ جحا ما يخسر أبدا', emotion: 'worried', gesture: 'shake', camera: 'focus' },
        { speaker: 'sheikh', phase: 'story', text: 'سأله الجار وين القدر؟ قال له القدر مات، الله يرحمو', emotion: 'laugh', gesture: 'point', camera: 'push', prop: '⚰️' },
        { speaker: 'ajouz', phase: 'story', text: 'قدر يموت؟ وشكون سمع بقدر يموت يا جحا؟', emotion: 'laugh', gesture: 'clap', camera: 'focus' },
        { speaker: 'sheikh', phase: 'story', text: 'قال له جحا، إذا صدقت أن القدر يولد، لازم تصدق أنو يموت', emotion: 'sly', gesture: 'raise', camera: 'focus', prop: '😏' },
        { speaker: 'ajouz', phase: 'outro', text: 'والعبرة يا ولادي، اللي يطمع في ولد القدر يخسر القدر كامل', emotion: 'happy', gesture: 'raise', camera: 'wide' },
        { speaker: 'sheikh', phase: 'outro', text: 'إذا عجبتكم الحكاية اشتركو وعلقو، ونلتقو في حكاية جديدة، بالسلامة', emotion: 'happy', gesture: 'wave', camera: 'wide' },
      ],
    },
    {
      title: 'الثعلب والديك الفصيح', names: { sheikh: 'الحاج بلقاسم', ajouz: 'لالة خديجة' }, shots: [
        { speaker: 'sheikh', phase: 'intro', text: 'يا مرحبا يا مرحبا بالمشاهدين الكرام، نورتو خيمتنا', emotion: 'happy', gesture: 'wave', camera: 'wide' },
        { speaker: 'ajouz', phase: 'intro', text: 'اليوم عندو حكاية على الثعلب، اسمعوها للآخر وما تقطعوش', emotion: 'sly', gesture: 'raise', camera: 'wide' },
        { speaker: 'sheikh', phase: 'story', text: 'في يوم من الأيام، لقى الثعلب ديك فوق سور عالي يصيح', emotion: 'neutral', gesture: 'point', camera: 'focus', prop: '🐓' },
        { speaker: 'ajouz', phase: 'story', text: 'والثعلب جاع، أكيد خطرلو يتغدى بيه', emotion: 'worried', gesture: 'none', camera: 'focus', prop: '🦊' },
        { speaker: 'sheikh', phase: 'story', text: 'قال له يا ديك، سمعت أن الحيوانات اتفقو على السلام، انزل نتعانقو', emotion: 'sly', gesture: 'raise', camera: 'push' },
        { speaker: 'ajouz', phase: 'story', text: 'هاه، وهذا الديك كان غبي ولا ذكي؟', emotion: 'surprised', gesture: 'none', camera: 'focus' },
        { speaker: 'sheikh', phase: 'story', text: 'الديك ذكي، قال له مليح، شوف الكلاب جاية تبارك لنا السلام', emotion: 'laugh', gesture: 'point', camera: 'focus', prop: '🐕' },
        { speaker: 'ajouz', phase: 'story', text: 'ياي! والثعلب شو دار؟ جرى كيما الريح؟', emotion: 'laugh', gesture: 'clap', camera: 'focus' },
        { speaker: 'sheikh', phase: 'story', text: 'قال لك أنا نمشي، يظهر أن الكلاب ما سمعو بالاتفاق', emotion: 'laugh', gesture: 'shake', camera: 'push', prop: '💨' },
        { speaker: 'ajouz', phase: 'outro', text: 'والعبرة يا ولادي، اللي يخدع الناس بالكلام الحلو يطيح في فخو', emotion: 'happy', gesture: 'raise', camera: 'wide' },
        { speaker: 'sheikh', phase: 'outro', text: 'سبحان الله، لا تنسوا الاشتراك والتعليق، وإلى اللقاء إن شاء الله', emotion: 'happy', gesture: 'wave', camera: 'wide' },
        { speaker: 'ajouz', phase: 'outro', text: 'بالسلامة يا الغالين، وشربو الشاي قبل ما يبرد', emotion: 'happy', gesture: 'hold_cup', camera: 'wide' },
      ],
    },
  ];
  function demoScript(seats) {
    const d = JSON.parse(JSON.stringify(DEMOS[Math.floor(Math.random() * DEMOS.length)])); seats = seats || { right: 'sheikh', left: 'ajouz' };
    const mp = { sheikh: seats.right, ajouz: seats.left }; d.shots.forEach((x) => { x.speaker = mp[x.speaker]; });
    d.names = { [seats.right]: d.names.sheikh, [seats.left]: d.names.ajouz }; return d;
  }

  // صوت اصطناعي بسيط: نبضات صوتية لكل مقطع (مجرد بديل للتجربة)
  function demoVoice(text, role) {
    const sr = 24000, f0 = role === 'sheikh' ? 105 : 195, words = text.split(/\s+/).filter(Boolean);
    const parts = []; let total = 0;
    for (const w of words) {
      const syl = Math.max(1, Math.round(w.length / 2.2));
      for (let s = 0; s < syl; s++) { const d = 0.13 + Math.random() * 0.05; parts.push([d, f0 * (0.9 + Math.random() * 0.35)]); total += d; }
      parts.push([0.07, 0]); total += 0.07;
    }
    const out = new Int16Array(Math.floor(total * sr)); let pos = 0, ph = 0;
    for (const [d, f] of parts) {
      const n = Math.floor(d * sr);
      for (let i = 0; i < n && pos < out.length; i++, pos++) {
        if (!f) continue; const e = Math.sin(Math.PI * i / n);
        ph += f / sr; let v = 0;
        for (let h = 1; h <= 8; h++) v += Math.sin(2 * Math.PI * ph * h) / h * (h === 3 || h === 5 ? 1.4 : 1);
        out[pos] = Math.round(v * e * 3800);
      }
    }
    return out;
  }

  // ===== قائمة النماذج المتاحة لكل مفتاح =====
  async function listModels(keys, onEach) {
    const script = new Map(), tts = new Map(); let ok = 0; const bad = [];
    for (const k of keys) {
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=' + encodeURIComponent(k));
        const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'HTTP ' + r.status);
        ok++; if (onEach) onEach(k, true);
        for (const m of j.models || []) {
          const id = String(m.name || '').replace(/^models\//, ''), meth = m.supportedGenerationMethods || [];
          if (!meth.includes('generateContent')) continue;
          if (/tts/i.test(id)) tts.set(id, m.displayName || id);
          else if (/gemini|gemma/i.test(id) && !/image|embedding|aqa|imagen|veo|live|audio|robotics|computer-use/i.test(id)) script.set(id, m.displayName || id);
        }
      } catch (e) { bad.push(k.slice(0, 8) + '…: ' + e.message); if (onEach) onEach(k, false, e.message); }
    }
    return { script: [...script.keys()].sort().reverse(), tts: [...tts.keys()].sort().reverse(), ok, bad };
  }

  g.Gemini = { listModels, QuotaError, KeyPool, STORY_TYPES, pickSeed, genScript, genTrend, normalize, tts, demoScript, demoVoice, sleep };
})(window);
