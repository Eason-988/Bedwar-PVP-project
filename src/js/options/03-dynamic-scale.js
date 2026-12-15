  /* ---------------------------------------------------------- dynamic scale */
  function effectiveGuiScale() {
    var maxW = Math.max(0.65, (window.innerWidth - 14) / 310);
    var maxH = Math.max(0.65, (window.innerHeight - 14) / 242);
    var s = Math.min(state.guiScale, maxW, maxH);
    return Math.round(Math.max(0.65, Math.min(4, s)) * 100) / 100;
  }

  function applyUi() {
    var s = effectiveGuiScale();
    root.style.setProperty('--mc-gui', String(s));
    var depth = Math.max(0, stack.length - 1);
    root.style.setProperty('--mc-blur', (state.menuBlur + depth * 1.5) + 'px');
    root.style.setProperty('--mc-tint', String(Math.min(0.72, 0.46 + depth * 0.05)));
    root.classList.toggle('mc-high-contrast', !!state.highContrast);
    document.body.classList.toggle('mc-chat-hidden', state.chatVisibility === 'hidden');

    var chat = document.getElementById('chatPanel');
    if (chat) {
      chat.style.fontSize = (13 * state.chatScale / 100).toFixed(2) + 'px';
      chat.style.lineHeight = (1.5 * state.chatLineSpacing / 100).toFixed(2);
      chat.style.opacity = (0.3 + 0.7 * state.chatOpacity / 100).toFixed(2);
      chat.style.background = 'rgba(0,0,0,' + (0.18 + 0.62 * state.chatBackground / 100).toFixed(2) + ')';
      chat.style.width = Math.max(150, 280 * state.chatWidth / 100).toFixed(0) + 'px';
    }
    var chatInput = document.getElementById('chatInputWrap');
    if (chatInput && state.chatVisibility === 'hidden' && !chatInput.classList.contains('show')) {
      /* Chat input still opens on demand; visibility only controls the log. */
    }
  }

