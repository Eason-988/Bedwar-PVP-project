  /* ------------------------------------------------------------ key capture */
  function openCapture(action) {
    if (!KEY_ACTIONS[action]) return;
    captureAction = action;
    modalTitle.textContent = 'Press a key';
    modalDesc.textContent = 'Binding: ' + KEY_ACTIONS[action].label;
    modal.classList.add('mc-show');
    modal.setAttribute('aria-hidden', 'false');
    hideTip();
    window.setTimeout(function () { try { modalCancel.focus({ preventScroll: true }); } catch (e) { } }, 0);
  }

  function closeCapture(restoreFocus) {
    var action = captureAction;
    captureAction = null;
    modal.classList.remove('mc-show');
    modal.setAttribute('aria-hidden', 'true');
    if (restoreFocus && action) focusOption('key.' + action);
  }

  modalReset.addEventListener('click', function () {
    if (!captureAction) return;
    var action = captureAction;
    setOption('key.' + action, KEY_ACTIONS[action].def);
    closeCapture(false);
    render();
    focusOption('key.' + action);
  });
  modalCancel.addEventListener('click', function () { closeCapture(true); });

