  /* ------------------------------------------------------------ widget markup */
  function section(label) {
    return '<div class="mc-section mc-full" data-screen="' + esc(screenId) + '" data-option-key="section:' + esc(label) + '">' + esc(label) + '</div>';
  }
  function note(label, warn) {
    return '<div class="mc-note mc-full' + (warn ? ' mc-warn' : '') + '" data-screen="' + esc(screenId) + '" data-option-key="note">' + esc(label) + '</div>';
  }
  function navBtn(target, label, tip) {
    return '<button class="mc-widget mc-btn" type="button" data-screen="' + esc(screenId) + '" data-option-key="screen:' + esc(target) + '" data-mc-action="nav" data-target="' + esc(target) + '" data-tooltip="' + esc(tip || label) + '">' + esc(label) + '</button>';
  }
  function optionBtn(key, label, tip) {
    return '<button class="mc-widget mc-btn" type="button" data-screen="' + esc(screenId) + '" data-option-key="' + esc(key) + '" data-mc-action="cycle" data-tooltip="' + esc(tip || label) + '">' + esc(label) + ': <span class="mc-value">' + esc(optionValueText(key)) + '</span></button>';
  }
  function fullscreenBtn() {
    var active = false;
    try { active = !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement); } catch (e) { }
    return '<button class="mc-widget mc-btn mc-full" type="button" data-screen="' + esc(screenId) + '" data-option-key="fullscreen" data-mc-action="toggle-fullscreen" data-tooltip="Toggle browser fullscreen">Fullscreen: <span class="mc-value">' + (active ? 'ON' : 'OFF') + '</span></button>';
  }
  function slider(key, label, tip, hint) {
    var m = NUM[key];
    var p = (state[key] - m[0]) / (m[1] - m[0]);
    var html = '<div class="mc-widget mc-full mc-slider" role="slider" tabindex="0"' +
      ' aria-label="' + esc(label) + '" aria-valuemin="' + m[0] + '" aria-valuemax="' + m[1] + '" aria-valuenow="' + state[key] + '" aria-valuetext="' + esc(fmt(key, state[key])) + '"' +
      ' data-label="' + esc(label) + '" data-screen="' + esc(screenId) + '" data-option-key="' + esc(key) + '" data-tooltip="' + esc(tip || label) + '"' +
      ' style="--p:' + p.toFixed(5) + '">' +
      '<div class="mc-slider-fill" style="width:' + (p * 100).toFixed(2) + '%"></div>' +
      '<div class="mc-slider-handle"></div>' +
      '<span class="mc-slider-text">' + esc(label) + ': ' + esc(fmt(key, state[key])) + '</span>' +
      '</div>';
    if (hint === 'fov') {
      html += '<div class="mc-hints mc-full" data-screen="' + esc(screenId) + '" data-option-key="hint:fov"><span>30</span><span class="mc-hint-center">Normal</span><span class="mc-hint-right">Quake Pro</span></div>';
    } else if (hint === 'gui') {
      html += '<div class="mc-hints mc-full" data-screen="' + esc(screenId) + '" data-option-key="hint:gui"><span>Small</span><span class="mc-hint-right">Large</span></div>';
    }
    return html;
  }
  function keyRow(action) {
    var meta = KEY_ACTIONS[action];
    var code = state['key.' + action];
    var conflict = conflictActions().has(action);
    return '<div class="mc-row mc-full" data-screen="controls" data-option-key="row:key.' + esc(action) + '">' +
      '<span class="mc-row-label">' + esc(meta.label) + '</span>' +
      '<button class="mc-btn mc-key' + (conflict ? ' mc-conflict' : '') + '" type="button" data-screen="controls" data-option-key="key.' + esc(action) + '" data-mc-action="capture" data-key-action="' + esc(action) + '" data-tooltip="Click, then press a key. Red means two actions share it.">' + esc(codeLabel(code)) + '</button>' +
      '<button class="mc-mini" type="button" data-screen="controls" data-option-key="reset:key.' + esc(action) + '" data-mc-action="reset-key" data-key-action="' + esc(action) + '" data-tooltip="Reset ' + esc(meta.label) + ' to ' + esc(codeLabel(meta.def)) + '">R</button>' +
      '</div>';
  }

