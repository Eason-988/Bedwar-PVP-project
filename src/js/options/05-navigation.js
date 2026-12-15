  /* -------------------------------------------------------------- navigation */
  var stack = [];
  var screenId = 'main';
  var scrollMemo = {};
  var prevFocus = null;
  var captureAction = null;

  function isOpen() { return root.classList.contains('mc-open'); }
  function currentScreen() { return screenId; }
  function isPaused() { return pausedByUs; }

  function saveScroll() {
    if (viewport && isOpen()) scrollMemo[screenId] = viewport.scrollTop;
  }

  function open(id, opts) {
    if (!root) return;
    var wasOpen = isOpen();
    if (!wasOpen) {
      prevFocus = document.activeElement;
      if (gameApi) {
        if (gameApi.closeMenus) { try { gameApi.closeMenus(); } catch (e) { } }
        if (gameApi.exitLock) { try { gameApi.exitLock(); } catch (e) { } }
        if (gameApi.setPaused) { try { gameApi.setPaused(true); pausedByUs = true; } catch (e) { } }
      }
      stack.length = 0;
    }
    var target = (typeof id === 'string' && SCREENS[id]) ? id : 'main';
    if (opts && opts.reset) stack.length = 0;
    if (!wasOpen || stack.length === 0) stack.push(target);
    else if (stack[stack.length - 1] !== target) stack.push(target);
    screenId = stack[stack.length - 1];

    root.classList.add('mc-open');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('mc-options-open');
    applyUi();
    render();
    hideTip();
  }

  function close() {
    if (!isOpen()) return;
    captureAction = null;
    modal.classList.remove('mc-show');
    modal.setAttribute('aria-hidden', 'true');
    root.classList.remove('mc-open');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('mc-options-open');
    stack.length = 0;
    screenId = 'main';
    hideTip();
    if (pausedByUs && gameApi && gameApi.setPaused) {
      try { gameApi.setPaused(false); } catch (e) { }
    }
    pausedByUs = false;
    if (gameApi && gameApi.requestLock) {
      try { gameApi.requestLock(); } catch (e) { }
    }
    if (prevFocus && prevFocus.focus) {
      try { prevFocus.focus({ preventScroll: true }); } catch (e) { }
    }
    prevFocus = null;
  }

  function navigate(id) {
    if (!SCREENS[id] || id === screenId) return;
    saveScroll();
    stack.push(id);
    screenId = id;
    render();
    hideTip();
    focusFirst();
  }

  function goBack() {
    saveScroll();
    if (stack.length > 1) {
      stack.pop();
      screenId = stack[stack.length - 1];
      render();
      hideTip();
      focusFirst();
    } else {
      close();
    }
  }

  function focusFirst() {
    window.setTimeout(function () {
      if (!isOpen() || !content) return;
      if (menu && menu.contains(document.activeElement) && document.activeElement !== backBtn) return;
      var first = content.querySelector('.mc-btn,.mc-slider');
      if (first) { try { first.focus({ preventScroll: true }); } catch (e) { } }
    }, 0);
  }

  function focusOption(key) {
    window.setTimeout(function () {
      if (!isOpen()) return;
      var el = content.querySelector('[data-option-key="' + key + '"]');
      if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { } }
    }, 0);
  }

