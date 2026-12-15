  /* -------------------------------------------------------------- key binds */
  function conflictActions() {
    var byCode = {}, out = new Set();
    for (var a in KEY_ACTIONS) {
      var code = state['key.' + a];
      (byCode[code] || (byCode[code] = [])).push(a);
    }
    for (var c in byCode) {
      if (byCode[c].length > 1) for (var i = 0; i < byCode[c].length; i++) out.add(byCode[c][i]);
    }
    return out;
  }

  var CODE_LABELS = {
    Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt',
    AltRight: 'Right Alt', Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab',
    ArrowUp: 'Up Arrow', ArrowDown: 'Down Arrow', ArrowLeft: 'Left Arrow',
    ArrowRight: 'Right Arrow', CapsLock: 'Caps Lock', Escape: 'Escape',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/'
  };
  function codeLabel(code) {
    if (!code) return '?';
    if (CODE_LABELS[code]) return CODE_LABELS[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return 'Num ' + code.slice(6);
    if (/^F[0-9]{1,2}$/.test(code)) return code;
    return code;
  }

  /* The physical key the player presses is translated to the canonical key
     code the game already understands, so rebinding really changes controls. */
  function mapCode(physical) {
    for (var a in KEY_ACTIONS) {
      if (state['key.' + a] === physical) return KEY_ACTIONS[a].def;
    }
    return physical;
  }

  /* --------------------------------------------------------------- formatting */
  function fmt(key, v) {
    if (key === 'sensitivity') return Math.round(v * 100) + '%';
    if (key === 'renderDistance') return v + (v === 1 ? ' chunk' : ' chunks');
    if (key === 'guiScale') return ({ 1: 'Small', 2: 'Normal', 3: 'Large', 4: 'Very Large' })[v] || String(v);
    if (key === 'menuBlur') return v + ' px';
    if (key === 'fov') return String(v);
    if (/Volume$/.test(key)) return v + '%';
    if (key === 'chatScale' || key === 'chatWidth') return v + '%';
    if (key === 'chatOpacity' || key === 'chatBackground' || key === 'chatLineSpacing' ||
      key === 'brightness' || key === 'darknessPulse' || key === 'damageTilt' || key === 'fovEffects') return v + '%';
    return String(v);
  }

  function esc(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function optionValueText(key) {
    if (BOOL.indexOf(key) >= 0) return state[key] ? 'ON' : 'OFF';
    if (ENUM[key]) {
      var group = ENUM_LABELS[key];
      return group && group[state[key]] ? group[state[key]] : String(state[key]);
    }
    return String(state[key]);
  }

