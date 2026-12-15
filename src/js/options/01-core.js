/* ============================================================================
   VANILLA-STYLE GAME OPTIONS  (isolated: #mc-options-script)
   Owns the GameOptions registry, every options screen, persistence, the
   Escape/back stack and the key-binding capture modal. The 3D game registers
   itself through MCOptions.registerGame(...) and receives apply(state).
   ========================================================================== */
(function () {
  'use strict';
  if (window.MCOptions && window.MCOptions.__installed) return;

  var STORAGE_KEY = 'vbw_options_v1';
  var STORE_VERSION = 1;
  var TOOLTIP_DELAY = 500;

  /* ---------------------------------------------------------------- defaults */
  var DEFAULTS = {
    fov: 70,
    fovEffects: 100,
    sensitivity: 1,
    invertMouse: false,
    autoJump: false,
    masterVolume: 50,
    musicVolume: 30,
    blocksVolume: 100,
    hostileVolume: 80,
    friendlyVolume: 100,
    playersVolume: 100,
    ambientVolume: 100,
    weatherVolume: 100,
    uiVolume: 100,
    guiScale: 2,
    graphics: 'fancy',
    renderDistance: 16,
    smoothLighting: true,
    brightness: 50,
    particles: 'all',
    viewBobbing: true,
    entityShadows: true,
    fullscreen: false,
    chatVisibility: 'shown',
    chatOpacity: 100,
    chatBackground: 50,
    chatScale: 100,
    chatLineSpacing: 100,
    chatWidth: 100,
    darknessPulse: 100,
    damageTilt: 100,
    highContrast: false,
    showSubtitles: false,
    narrator: 'off',
    menuBlur: 6,
    skinCape: false,
    skinJacket: true,
    skinLeftSleeve: true,
    skinRightSleeve: true,
    skinLeftPants: true,
    skinRightPants: true,
    skinHat: true,
    language: 'en_us',
    resourcePacks: ['vanilla'],
    'key.forward': 'KeyW',
    'key.left': 'KeyA',
    'key.back': 'KeyS',
    'key.right': 'KeyD',
    'key.jump': 'Space',
    'key.sneak': 'ShiftLeft',
    'key.sprint': 'ControlLeft',
    'key.inventory': 'KeyE',
    'key.drop': 'KeyQ',
    'key.chat': 'KeyT',
    'key.perspective': 'F5',
    'key.skin': 'KeyP'
  };

  var NUM = {
    fov: [30, 110, 1],
    fovEffects: [0, 100, 1],
    sensitivity: [0.35, 2.5, 0.05],
    masterVolume: [0, 100, 1],
    musicVolume: [0, 100, 1],
    blocksVolume: [0, 100, 1],
    hostileVolume: [0, 100, 1],
    friendlyVolume: [0, 100, 1],
    playersVolume: [0, 100, 1],
    ambientVolume: [0, 100, 1],
    weatherVolume: [0, 100, 1],
    uiVolume: [0, 100, 1],
    guiScale: [1, 4, 1],
    renderDistance: [2, 32, 1],
    brightness: [0, 100, 1],
    chatOpacity: [0, 100, 1],
    chatBackground: [0, 100, 1],
    chatScale: [50, 100, 1],
    chatWidth: [50, 100, 1],
    chatLineSpacing: [0, 100, 1],
    darknessPulse: [0, 100, 1],
    damageTilt: [0, 100, 1],
    menuBlur: [0, 16, 1]
  };

  var ENUM = {
    graphics: ['fancy', 'fast'],
    particles: ['all', 'decreased', 'minimal'],
    chatVisibility: ['shown', 'commands', 'hidden'],
    narrator: ['off', 'all', 'chat', 'system'],
    language: ['en_us', 'en_gb', 'de_de', 'es_es', 'fr_fr', 'ja_jp', 'ko_kr', 'zh_cn']
  };

  var BOOL = [
    'invertMouse', 'autoJump', 'smoothLighting', 'viewBobbing', 'entityShadows',
    'fullscreen', 'highContrast', 'showSubtitles', 'skinCape', 'skinJacket',
    'skinLeftSleeve', 'skinRightSleeve', 'skinLeftPants', 'skinRightPants', 'skinHat'
  ];

  var ENUM_LABELS = {
    graphics: { fancy: 'Fancy', fast: 'Fast' },
    particles: { all: 'All', decreased: 'Decreased', minimal: 'Minimal' },
    chatVisibility: { shown: 'Shown', commands: 'Commands Only', hidden: 'Hidden' },
    narrator: { off: 'Off', all: 'All', chat: 'Chat', system: 'System' },
    language: {
      en_us: 'English (US)', en_gb: 'English (UK)', de_de: 'Deutsch',
      es_es: 'Español', fr_fr: 'Français', ja_jp: '日本語',
      ko_kr: '한국어', zh_cn: '简体中文'
    }
  };

  var KEY_ACTIONS = {
    forward: { label: 'Walk Forward', def: 'KeyW' },
    left: { label: 'Strafe Left', def: 'KeyA' },
    back: { label: 'Walk Backward', def: 'KeyS' },
    right: { label: 'Strafe Right', def: 'KeyD' },
    jump: { label: 'Jump', def: 'Space' },
    sneak: { label: 'Sneak', def: 'ShiftLeft' },
    sprint: { label: 'Sprint', def: 'ControlLeft' },
    inventory: { label: 'Inventory', def: 'KeyE' },
    drop: { label: 'Drop Selected Item', def: 'KeyQ' },
    chat: { label: 'Open Chat', def: 'KeyT' },
    perspective: { label: 'Toggle Perspective', def: 'F5' },
    skin: { label: 'Change Skin', def: 'KeyP' }
  };

  var PACKS = [
    { id: 'vanilla', name: 'Default' },
    { id: 'programmer', name: 'Programmer Art' },
    { id: 'contrast', name: 'High Contrast' },
    { id: 'bedwars', name: 'Bed Wars Enhanced' }
  ];

  /* ------------------------------------------------------------- validation */
  function clampNum(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function coerce(key, value) {
    var n = NUM[key];
    if (n) {
      var x = Number(value);
      if (!isFinite(x)) x = DEFAULTS[key];
      x = clampNum(x, n[0], n[1]);
      x = Math.round(x / n[2]) * n[2];
      return Math.round(x * 1000) / 1000;
    }
    if (ENUM[key]) return ENUM[key].indexOf(value) >= 0 ? value : DEFAULTS[key];
    if (BOOL.indexOf(key) >= 0) return !!value;
    if (key === 'resourcePacks') {
      if (!Array.isArray(value)) return DEFAULTS.resourcePacks.slice();
      var allowed = PACKS.map(function (p) { return p.id; });
      var out = [];
      for (var i = 0; i < value.length; i++) {
        if (allowed.indexOf(value[i]) >= 0 && out.indexOf(value[i]) < 0) out.push(value[i]);
      }
      if (out.indexOf('vanilla') < 0) out.unshift('vanilla');
      return out;
    }
    if (key.indexOf('key.') === 0) {
      return typeof value === 'string' && /^[A-Za-z0-9]{1,24}$/.test(value) ? value : DEFAULTS[key];
    }
    return DEFAULTS[key];
  }

  function loadState() {
    var s = {};
    for (var k in DEFAULTS) s[k] = Array.isArray(DEFAULTS[k]) ? DEFAULTS[k].slice() : DEFAULTS[k];
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { }
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        for (var key in DEFAULTS) {
          if (Object.prototype.hasOwnProperty.call(parsed, key)) s[key] = coerce(key, parsed[key]);
        }
      } catch (e) { }
      return s;
    }
    /* One-time migration from the old small settings panel. */
    try {
      var oldRaw = localStorage.getItem('vbw_settings');
      if (oldRaw) {
        var old = JSON.parse(oldRaw);
        if (typeof old.volume === 'number') s.masterVolume = coerce('masterVolume', Math.round(old.volume * 100));
        if (typeof old.sensitivity === 'number') s.sensitivity = coerce('sensitivity', old.sensitivity);
      }
    } catch (e) { }
    return s;
  }

  var state = loadState();
  var subscribers = [];

  function save() {
    try {
      var out = { __v: STORE_VERSION };
      for (var k in DEFAULTS) out[k] = state[k];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
    } catch (e) { }
  }

  function subscribe(fn) {
    subscribers.push(fn);
    return function () {
      var i = subscribers.indexOf(fn);
      if (i >= 0) subscribers.splice(i, 1);
    };
  }

  function emit(key) {
    for (var i = 0; i < subscribers.length; i++) {
      try { subscribers[i](key, state[key], getAll()); } catch (e) { }
    }
  }

  function getAll() {
    var out = {};
    for (var k in DEFAULTS) out[k] = Array.isArray(state[k]) ? state[k].slice() : state[k];
    return out;
  }

  function getOption(key) { return state[key]; }

  function setOption(key, value, quiet) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return null;
    var next = coerce(key, value);
    var old = state[key];
    var same = Array.isArray(next) ? JSON.stringify(next) === JSON.stringify(old) : next === old;
    if (same) return next;
    state[key] = next;
    save();
    applyUi();
    applyGame();
    if (!quiet) emit(key);
    return next;
  }

  function resetOption(key) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return;
    setOption(key, DEFAULTS[key]);
  }

  function resetAll() {
    for (var k in DEFAULTS) {
      state[k] = Array.isArray(DEFAULTS[k]) ? DEFAULTS[k].slice() : DEFAULTS[k];
    }
    save();
    applyUi();
    applyGame();
    emit('*');
  }

  window.GameOptions = {
    get: getOption,
    set: setOption,
    reset: resetOption,
    resetAll: resetAll,
    all: getAll,
    subscribe: subscribe,
    defaults: DEFAULTS,
    storageKey: STORAGE_KEY
  };

