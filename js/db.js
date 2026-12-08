/* db.js — IndexedDB (projects, videos, assets) + الإعدادات في localStorage */
(function (g) {
  'use strict';
  const NAME = 'hikayat-khayma', VER = 1, STORES = ['projects', 'videos', 'assets'];
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = () => { const d = r.result; STORES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => { const t = d.transaction(store, mode), s = t.objectStore(store), q = fn(s); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  }
  const DB = {
    put: (s, v) => tx(s, 'readwrite', (o) => o.put(v)),
    get: (s, id) => tx(s, 'readonly', (o) => o.get(id)),
    del: (s, id) => tx(s, 'readwrite', (o) => o.delete(id)),
    all: (s) => tx(s, 'readonly', (o) => o.getAll()).then((a) => a || []),
    async recentTitles(n) { const a = await DB.all('projects'); return a.sort((x, y) => y.created - x.created).slice(0, n).map((p) => p.title).filter(Boolean); },
  };

  // ===== الإعدادات =====
  const SKEY = 'hk-settings-v1', MIG = 'hk-migrated-v1';
  const DEFAULTS = {
    keysText: '', voiceKeysText: '', scriptModel: 'gemini-2.5-flash', ttsModel: 'gemini-2.5-flash-preview-tts',
    demo: false, workers: 2, modelsScript: [], modelsTts: [],
    story: 'random', duration: 2, orient: 'v', quality: 720, costume: 'general', ambience: 'night', dialect: 'الدارجة الجزائرية',
    voiceSheikh: 'Algenib', voiceAjouz: 'Gacrux',
    subOn: true, subSize: 'm', subPos: 'bottom', subColor: '#ffffff', subHi: '#ffd54a', subFont: 'Cairo',
    muteRec: false, ambient: true, seatRight: 'sheikh', seatLeft: 'ajouz',
  };
  const Settings = {
    get() {
      let s = {}; try { s = JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { }
      return Object.assign({}, DEFAULTS, s);
    },
    set(patch) { const s = Object.assign(Settings.get(), patch); try { localStorage.setItem(SKEY, JSON.stringify(s)); localStorage.setItem(MIG, '1'); } catch (e) { } return s; },
    replace(obj) { try { localStorage.setItem(SKEY, JSON.stringify(Object.assign({}, DEFAULTS, obj))); } catch (e) { } },
    DEFAULTS,
  };

  // ===== نسخ احتياطي =====
  const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (str) => { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
  async function exportBackup(full) {
    const out = { app: 'hikayat-khayma', full: !!full, settings: Settings.get(), projects: [], videos: [] };
    for (const p of await DB.all('projects')) {
      const q = Object.assign({}, p);
      if (full && p.audio) q.audio = p.audio.map((a) => a ? b64(a) : null); else delete q.audio;
      out.projects.push(q);
    }
    if (full) for (const v of await DB.all('videos')) { const q = Object.assign({}, v); q.blob = b64(await v.blob.arrayBuffer()); out.videos.push(q); }
    return new Blob([JSON.stringify(out)], { type: 'application/json' });
  }
  async function importBackup(file) {
    const d = JSON.parse(await file.text()); if (d.app !== 'hikayat-khayma') throw new Error('ملف غير صالح');
    if (d.settings) Settings.replace(d.settings);
    for (const p of d.projects || []) { if (p.audio) p.audio = p.audio.map((a) => a ? unb64(a) : null); await DB.put('projects', p); }
    for (const v of d.videos || []) { v.blob = new Blob([unb64(v.blob)], { type: v.mime }); await DB.put('videos', v); }
  }

  // ===== نسخ الورشة (المعايرات والصور) =====
  async function exportWorkshop(full) {
    const out = { app: 'hikayat-khayma-workshop', full: !!full, assets: [] };
    for (const a of await DB.all('assets')) {
      if (a.blob) { if (full) out.assets.push({ id: a.id, mime: a.blob.type, b64: b64(await a.blob.arrayBuffer()) }); }
      else out.assets.push({ id: a.id, data: a.data });
    }
    return new Blob([JSON.stringify(out)], { type: 'application/json' });
  }
  async function importWorkshop(file) {
    const d = JSON.parse(await file.text()); if (d.app !== 'hikayat-khayma-workshop') throw new Error('ملف غير صالح (ليس نسخة ورشة)');
    for (const a of d.assets || []) { if (a.b64) await DB.put('assets', { id: a.id, blob: new Blob([unb64(a.b64)], { type: a.mime || 'image/png' }) }); else await DB.put('assets', { id: a.id, data: a.data }); }
    return (d.assets || []).length;
  }

  g.DB = DB; g.Settings = Settings; g.Backup = { exportBackup, importBackup, exportWorkshop, importWorkshop };
})(window);
