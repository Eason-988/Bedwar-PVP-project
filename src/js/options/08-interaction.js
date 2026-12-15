  /* ------------------------------------------------------------- interaction */
  function updateSliderEl(el, value) {
    var key = el.dataset.optionKey;
    var m = NUM[key];
    if (!m) return;
    var p = clampNum((value - m[0]) / (m[1] - m[0]), 0, 1);
    el.style.setProperty('--p', p.toFixed(5));
    var fill = el.querySelector('.mc-slider-fill');
    if (fill) fill.style.width = (p * 100).toFixed(2) + '%';
    var text = el.querySelector('.mc-slider-text');
    var label = el.dataset.label || key;
    if (text) text.textContent = label + ': ' + fmt(key, value);
    el.setAttribute('aria-valuenow', String(value));
    el.setAttribute('aria-valuetext', fmt(key, value));
  }

  function sliderValueFromPointer(el, clientX) {
    var rect = el.getBoundingClientRect();
    var p = clampNum((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    var m = NUM[el.dataset.optionKey];
    var raw = m[0] + p * (m[1] - m[0]);
    return coerce(el.dataset.optionKey, raw);
  }

  var dragSlider = null;
  content.addEventListener('pointerdown', function (e) {
    var el = e.target.closest ? e.target.closest('.mc-slider') : null;
    if (!el) return;
    e.preventDefault();
    dragSlider = el;
    try { el.focus({ preventScroll: true }); } catch (err) { }
    hideTip();
    var v = setOption(el.dataset.optionKey, sliderValueFromPointer(el, e.clientX));
    updateSliderEl(el, v);
    if (el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch (err) { } }
  });
  window.addEventListener('pointermove', function (e) {
    if (!dragSlider) return;
    var v = setOption(dragSlider.dataset.optionKey, sliderValueFromPointer(dragSlider, e.clientX));
    updateSliderEl(dragSlider, v);
  });
  window.addEventListener('pointerup', function () { dragSlider = null; });
  window.addEventListener('pointercancel', function () { dragSlider = null; });

  content.addEventListener('keydown', function (e) {
    var el = e.target.closest ? e.target.closest('.mc-slider') : null;
    if (!el) return;
    var key = el.dataset.optionKey;
    var m = NUM[key];
    if (!m) return;
    var v = state[key];
    var step = e.shiftKey ? m[2] * 10 : m[2];
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v -= step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v += step;
    else if (e.key === 'Home') v = m[0];
    else if (e.key === 'End') v = m[1];
    else if (e.key === 'PageDown') v -= step * 10;
    else if (e.key === 'PageUp') v += step * 10;
    else return;
    e.preventDefault();
    v = setOption(key, v);
    updateSliderEl(el, v);
  });

  function cycleOption(key) {
    if (BOOL.indexOf(key) >= 0) setOption(key, !state[key]);
    else if (ENUM[key]) {
      var list = ENUM[key];
      var i = list.indexOf(state[key]);
      setOption(key, list[(i + 1) % list.length]);
    }
    render();
    focusOption(key);
  }

  function resetKeys() {
    for (var a in KEY_ACTIONS) setOption('key.' + a, KEY_ACTIONS[a].def);
    render();
  }
  function resetScreen() {
    var keys = RESET_KEYS[screenId] || [];
    for (var i = 0; i < keys.length; i++) resetOption(keys[i]);
    render();
  }

  var RESET_KEYS = {
    video: ['guiScale', 'brightness', 'graphics', 'renderDistance', 'particles', 'smoothLighting', 'entityShadows', 'viewBobbing'],
    music: ['masterVolume', 'musicVolume', 'ambientVolume', 'weatherVolume', 'blocksVolume', 'hostileVolume', 'friendlyVolume', 'playersVolume', 'uiVolume'],
    chat: ['chatVisibility', 'chatOpacity', 'chatBackground', 'chatScale', 'chatWidth', 'chatLineSpacing'],
    accessibility: ['fovEffects', 'darknessPulse', 'damageTilt', 'viewBobbing', 'highContrast', 'showSubtitles', 'narrator', 'guiScale', 'menuBlur']
  };

  content.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-mc-action]') : null;
    if (!el) return;
    var action = el.dataset.mcAction;
    if (action === 'nav') navigate(el.dataset.target);
    else if (action === 'cycle') cycleOption(el.dataset.optionKey);
    else if (action === 'capture') openCapture(el.dataset.keyAction);
    else if (action === 'reset-key') {
      resetOption('key.' + el.dataset.keyAction);
      render();
      focusOption('key.' + el.dataset.keyAction);
    } else if (action === 'set-enum') {
      setOption(el.dataset.optionKey, el.dataset.value);
      render();
      focusOption(el.dataset.optionKey);
    } else if (action === 'toggle-pack') {
      var id = el.dataset.pack;
      if (id === 'vanilla') return;
      var packs = state.resourcePacks.slice();
      var idx = packs.indexOf(id);
      if (idx >= 0) packs.splice(idx, 1); else packs.push(id);
      setOption('resourcePacks', packs);
      render();
    } else if (action === 'choose-skin') {
      if (gameApi && gameApi.openSkinPicker) gameApi.openSkinPicker();
    } else if (action === 'reset-skin') {
      if (gameApi && gameApi.resetSkin) gameApi.resetSkin();
    } else if (action === 'toggle-fullscreen') {
      if (gameApi && gameApi.toggleFullscreen) gameApi.toggleFullscreen();
      setOption('fullscreen', !state.fullscreen);
      window.setTimeout(render, 180);
    }
  });

  footer.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-mc-action]') : null;
    if (!el) return;
    var action = el.dataset.mcAction;
    if (action === 'done') {
      if (screenId === 'main') close(); else goBack();
    } else if (action === 'reset-keys') {
      resetKeys();
    } else if (action === 'reset-screen') {
      resetScreen();
    }
  });

  backBtn.addEventListener('click', goBack);

