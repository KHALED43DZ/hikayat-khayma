/* cast.js — جدول الأدوار والأشياء (مدمج + مخصص يُحفظ في IndexedDB) */
(function (g) {
  'use strict';
  const ROLES = {
    sheikh: {
      id: 'sheikh', label: 'الشيخ (الحاكي)', defaultName: 'الحاج السعيد', voice: 'Algenib', base: 'sheikh', builtin: true,
      desc: 'شيخ كبير في السن يروي الحكاية بهدوء وحكمة وفكاهة',
      style: "Say in an elderly Algerian man's warm, slow, wise storytelling voice with a Algerian Arabic accent, relaxed, with gentle humor",
    },
    ajouz: {
      id: 'ajouz', label: 'العجوز (المتفاعلة)', defaultName: 'خالتي فاطمة', voice: 'Gacrux', base: 'ajouz', builtin: true,
      desc: 'عجوز فضولية مرحة تسأل الراوي وتعلّق وتقاطعه بطرافة',
      style: "Say in an elderly Algerian woman's curious, playful, slightly teasing voice with an Algerian Arabic accent, expressive and lively",
    },
  };
  const OBJECTS = {
    tea_table: { id: 'tea_table', label: 'طاولة الشاي', kind: 'floor', always: true, builtin: true, desc: 'صينية نحاسية بإبريق وكأسين، تظهر دائماً بين الشخصيتين' },
    tea_glass: { id: 'tea_glass', label: 'كأس شاي', kind: 'hand', builtin: true, desc: 'كأس شاي صغير يحمله المتحدث بيده' },
  };
  const KIND_LABELS = { hand: 'يُحمل باليد', floor: 'يوضع على الأرض', decor: 'خلفية صغيرة (ديكور)' };
  const VOICES = ['Algenib', 'Charon', 'Orus', 'Alnilam', 'Fenrir', 'Enceladus', 'Iapetus', 'Gacrux', 'Vindemiatrix', 'Sulafat', 'Achernar', 'Despina', 'Callirrhoe', 'Zephyr'];
  const custom = { roles: [], objects: [] };

  const Cast = {
    ROLES, OBJECTS, VOICES, KIND_LABELS, custom,
    allRoles() { return Object.values(ROLES).concat(custom.roles); },
    allObjects() { return Object.values(OBJECTS).concat(custom.objects); },
    getRole(id) { return ROLES[id] || custom.roles.find((r) => r.id === id) || null; },
    getObject(id) { return OBJECTS[id] || custom.objects.find((o) => o.id === id) || null; },
    /** الأشياء التي يستطيع Gemini اختيارها في اللقطة */
    pickable() { return Cast.allObjects().filter((o) => !o.always); },
    async loadCustom() {
      try { const r = await g.DB.get('assets', 'defs:roles'); custom.roles = (r && r.data) || []; } catch (e) { custom.roles = []; }
      try { const o = await g.DB.get('assets', 'defs:objects'); custom.objects = (o && o.data) || []; } catch (e) { custom.objects = []; }
    },
    saveCustom() {
      return Promise.all([g.DB.put('assets', { id: 'defs:roles', data: custom.roles }), g.DB.put('assets', { id: 'defs:objects', data: custom.objects })]);
    },
    /** المقعدان: right = الراوي، left = المتفاعل */
    seats(S) {
      const R = Cast.getRole((S && S.seatRight) || 'sheikh') || ROLES.sheikh;
      let L = Cast.getRole((S && S.seatLeft) || 'ajouz') || ROLES.ajouz;
      if (L.id === R.id) L = Cast.allRoles().find((r) => r.id !== R.id) || ROLES.ajouz;
      return { right: R.id, left: L.id };
    },
  };
  g.Cast = Cast;
})(window);
