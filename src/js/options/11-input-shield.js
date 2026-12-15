  /* ------------------------------------------------- Escape + input shielding */
  function onWindowKeyDown(e) {
    if (captureAction) {
      e.preventDefault();
      e.stopImmediatePropagation();
      var code = e.code;
      if (code === 'Escape') { closeCapture(true); return; }
      if (/^(Shift|Control|Alt|Meta)(Left|Right)$/.test(code) || code === 'Tab' || code === 'CapsLock' || code === 'ContextMenu') {
        modalDesc.textContent = 'That key cannot be bound. Press another key.';
        return;
      }
      var action = captureAction;
      setOption('key.' + action, code);
      closeCapture(false);
      render();
      focusOption('key.' + action);
      return;
    }
    if (!isOpen()) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      goBack();
      return;
    }
    /* The game listens on window as well; the options screen always wins so
       nobody walks or swings while the menu is up. */
    e.stopImmediatePropagation();
  }
  window.addEventListener('keydown', onWindowKeyDown);

