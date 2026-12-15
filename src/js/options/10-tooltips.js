  /* --------------------------------------------------------------- tooltips */
  var tipTimer = 0;
  var tipOwner = null;
  var mouseX = 0, mouseY = 0;

  document.addEventListener('pointermove', function (e) {
    mouseX = e.clientX; mouseY = e.clientY;
  }, { passive: true });

  function hideTip() {
    window.clearTimeout(tipTimer);
    tipOwner = null;
    if (tipEl) {
      tipEl.classList.remove('mc-show');
      tipEl.setAttribute('aria-hidden', 'true');
    }
  }

  function showTip(el) {
    if (!isOpen() || captureAction || !tipEl) return;
    var text = el.getAttribute('data-tooltip');
    if (!text) return;
    tipEl.textContent = text;
    tipEl.classList.add('mc-show');
    tipEl.setAttribute('aria-hidden', 'false');
    tipEl.style.visibility = 'hidden';
    var r = tipEl.getBoundingClientRect();
    var x = mouseX + 12, y = mouseY + 14;
    if (x + r.width > window.innerWidth - 6) x = Math.max(6, mouseX - r.width - 10);
    if (y + r.height > window.innerHeight - 6) y = Math.max(6, mouseY - r.height - 10);
    tipEl.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    tipEl.style.visibility = 'visible';
  }

  root.addEventListener('pointerover', function (e) {
    var el = e.target.closest ? e.target.closest('[data-tooltip]') : null;
    if (!el || el === tipOwner) return;
    tipOwner = el;
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(function () { showTip(el); }, TOOLTIP_DELAY);
  });
  root.addEventListener('pointerout', function (e) {
    var el = e.target.closest ? e.target.closest('[data-tooltip]') : null;
    if (!el) return;
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    if (tipOwner === el) hideTip();
  });
  root.addEventListener('pointerdown', hideTip, true);
  viewport.addEventListener('scroll', hideTip, { passive: true });

