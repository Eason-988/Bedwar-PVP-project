  /* --------------------------------------------------------------- game sync */
  window.addEventListener('resize', function () {
    if (isOpen()) applyUi();
  });
  document.addEventListener('fullscreenchange', function () {
    if (isOpen() && screenId === 'video') render();
  });

  /* --------------------------------------------------------------- public API */
  function selfTest() {
    var out = { passed: [], failed: [] };
    function check(name, cond, detail) {
      if (cond) out.passed.push(name);
      else out.failed.push(detail ? name + ': ' + detail : name);
    }
    try {
      resetAll();
      close();
      open('main', { reset: true });
      check('main opens', isOpen() && currentScreen() === 'main');
      check('main title', titleEl.textContent === 'Options');
      var widgets = Array.prototype.slice.call(content.querySelectorAll('[data-option-key]'));
      check('main widgets tagged', widgets.length >= 9 && widgets.every(function (w) { return w.dataset.screen === 'main' && !!w.dataset.optionKey; }));
      check('fov slider visible', !!content.querySelector('[data-option-key="fov"][role="slider"]'));
      check('all main submenus', ['skin', 'music', 'video', 'controls', 'language', 'chat', 'packs', 'accessibility'].every(function (s) { return !!content.querySelector('[data-option-key="screen:' + s + '"]'); }));

      navigate('video');
      check('video navigation', currentScreen() === 'video' && titleEl.textContent === 'Video Settings');
      widgets = Array.prototype.slice.call(content.querySelectorAll('[data-option-key]'));
      check('video widgets tagged', widgets.length >= 8 && widgets.every(function (w) { return w.dataset.screen === 'video'; }));
      check('video has slider + toggles', !!content.querySelector('[role="slider"]') && !!content.querySelector('[data-mc-action="cycle"]'));

      setOption('fov', 5);
      check('fov clamps low', state.fov === 30, String(state.fov));
      setOption('fov', 999);
      check('fov clamps high', state.fov === 110, String(state.fov));
      setOption('renderDistance', 0);
      check('render distance clamps low', state.renderDistance === 2, String(state.renderDistance));
      setOption('renderDistance', 999);
      check('render distance clamps high', state.renderDistance === 32, String(state.renderDistance));
      setOption('guiScale', 99);
      check('gui scale clamps high', state.guiScale === 4, String(state.guiScale));
      setOption('sensitivity', 0);
      check('sensitivity clamps low', state.sensitivity === 0.35, String(state.sensitivity));
      setOption('fov', 70); setOption('renderDistance', 16); setOption('guiScale', 2); setOption('sensitivity', 1);

      open('controls', { reset: true });
      check('controls navigation', currentScreen() === 'controls');
      check('keybind rows present', content.querySelectorAll('.mc-key').length === Object.keys(KEY_ACTIONS).length);
      setOption('key.forward', 'KeyE');
      setOption('key.inventory', 'KeyE');
      render();
      var conflicts = conflictActions();
      check('duplicate key conflict detected', conflicts.has('forward') && conflicts.has('inventory'));
      check('conflict highlighted red in DOM', content.querySelectorAll('.mc-key.mc-conflict').length === 2, String(content.querySelectorAll('.mc-key.mc-conflict').length));
      resetOption('key.forward');
      render();
      check('conflict clears after reset', conflictActions().size === 0 && content.querySelectorAll('.mc-key.mc-conflict').length === 0);

      setOption('fov', 92);
      var stored = null;
      try { stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { }
      check('options persisted to localStorage', !!stored && stored.fov === 92 && stored.__v === STORE_VERSION);
      setOption('fov', 70);

      open('main', { reset: true });
      navigate('video');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      check('Escape pops one screen', isOpen() && currentScreen() === 'main');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
      check('Escape closes at root', !isOpen());

      open('main');
      check('opening pauses game', isPaused() === true);
      close();
      check('closing resumes game', isPaused() === false);

      resetAll();
      open('main', { reset: true });
      out.state = getAll();
    } catch (err) {
      out.failed.push('exception: ' + (err && err.message ? err.message : String(err)));
    }
    return out;
  }

  window.MCOptions = {
    __installed: true,
    open: open,
    close: close,
    back: goBack,
    navigate: navigate,
    isOpen: isOpen,
    isPaused: isPaused,
    currentScreen: currentScreen,
    stack: function () { return stack.slice(); },
    refresh: render,
    setOption: setOption,
    resetOption: resetOption,
    resetAll: resetAll,
    getOption: getOption,
    getState: getAll,
    conflicts: conflictActions,
    mapCode: mapCode,
    registerGame: registerGame,
    captureKey: openCapture,
    _selfTest: selfTest
  };
})();

