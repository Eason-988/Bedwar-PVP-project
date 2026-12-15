  /* ------------------------------------------------------------ game bridge */
  var gameApi = null;
  var pausedByUs = false;
  var viewBobbingOn = true;
  var lastApplied = '';

  function applyGame() {
    viewBobbingOn = !!state.viewBobbing;
    if (!gameApi || typeof gameApi.apply !== 'function') return;
    var snapshot = getAll();
    var stamp = JSON.stringify(snapshot);
    if (stamp === lastApplied) return;
    lastApplied = stamp;
    try { gameApi.apply(snapshot); } catch (e) { }
  }

  function registerGame(api) {
    gameApi = api || null;
    lastApplied = '';
    applyGame();
    if (isOpen() && gameApi && gameApi.setPaused) {
      gameApi.setPaused(true);
      pausedByUs = true;
    }
  }

  /* --------------------------------------------------------------- elements */
  var root = document.getElementById('mc-options-root');
  if (!root) { window.MCOptions = { __installed: true, open: function () { }, close: function () { }, isOpen: function () { return false; }, registerGame: registerGame, mapCode: function (c) { return c; } }; return; }
  var menu = root.querySelector('.mc-menu');
  var headerEl = root.querySelector('.mc-header');
  var footerBarEl = root.querySelector('.mc-footer');
  var titleEl = document.getElementById('mc-options-title');
  var backBtn = document.getElementById('mc-options-back');
  var viewport = document.getElementById('mc-options-viewport');
  var content = document.getElementById('mc-options-content');
  var footer = document.getElementById('mc-options-footer');
  var tipEl = document.getElementById('mc-options-tooltip');
  var modal = document.getElementById('mc-options-modal');
  var modalTitle = document.getElementById('mc-modal-title');
  var modalDesc = document.getElementById('mc-modal-desc');
  var modalReset = document.getElementById('mc-modal-reset');
  var modalCancel = document.getElementById('mc-modal-cancel');

  /* ---------------------------------------------- procedural stone textures */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function stoneTexture() {
    var w = 64, h = 48;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    var r = rng(0xBED0);
    x.fillStyle = '#17171d'; x.fillRect(0, 0, w, h);
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        var n = r();
        x.fillStyle = n < 0.10 ? '#0d0d12' : n < 0.28 ? '#21212a' : n < 0.50 ? '#1b1b22' : n < 0.72 ? '#25252f' : '#15151b';
        x.fillRect(xx, yy, 1, 1);
      }
    }
    for (var i = 0; i < 180; i++) {
      x.fillStyle = r() < 0.5 ? '#30303b' : '#09090d';
      x.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1);
    }
    x.fillStyle = 'rgba(255,255,255,.055)'; x.fillRect(0, 0, w, 1);
    x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, h - 1, w, 1);
    return 'url("' + c.toDataURL('image/png') + '")';
  }
  function dividerTexture() {
    var w = 32, h = 8;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    var r = rng(0xD1A1D3);
    var rows = ['#050508', '#3a3a46', '#4c4c5a', '#2a2a34', '#191920', '#24242d', '#111116', '#020204'];
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        var n = r();
        x.fillStyle = (n < 0.16 ? (yy < 3 ? '#5a5a6a' : '#111116') : rows[yy]);
        x.fillRect(xx, yy, 1, 1);
      }
    }
    return 'url("' + c.toDataURL('image/png') + '")';
  }
  root.style.setProperty('--mc-stone', stoneTexture());
  root.style.setProperty('--mc-divider', dividerTexture());

