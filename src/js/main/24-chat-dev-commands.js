/* ---- Chat UI ---- */
const chatPanel = document.getElementById('chatPanel');
const chatInputWrap = document.getElementById('chatInputWrap');
const chatInput = document.getElementById('chatInput');
function appendChat(who, text, color) {
  const el = document.createElement('div'); el.className = 'chat-line';
  const w = document.createElement('span'); w.className = 'who'; w.textContent = who + ': '; w.style.color = color || '#7ff5e8';
  el.appendChild(w); el.appendChild(document.createTextNode(text));
  chatPanel.appendChild(el); chatPanel.classList.add('show');
  while (chatPanel.children.length > 40) chatPanel.removeChild(chatPanel.firstChild);
  chatPanel.scrollTop = chatPanel.scrollHeight;
}
function openChat() {
  if (invOpen || shopOpen || upgradeOpen || chestOpen) return;
  if (document.pointerLockElement) document.exitPointerLock();
  chatInputWrap.classList.add('show'); chatInput.focus();
  keys['KeyW'] = keys['KeyA'] = keys['KeyS'] = keys['KeyD'] = false;
}
function closeChat() {
  chatInputWrap.classList.remove('show'); chatInput.blur();
  if ((NET.started || NET.inLobby) && !player.eliminated && !invOpen && !shopOpen && !upgradeOpen && !chestOpen) requestGamePointerLock();
}

/* ---- Developer mode & chat commands ----
   Type /developer in chat to unlock local testing commands. Everything here
   only touches the local client (inventory, health) and is never sent to
   other players, so a test session cannot hand out free items to everyone. */
const devBadgeEl = document.getElementById('devBadge');
const DEV_MODE = { enabled: false };
const DEV_GIVE_ALIASES = {
  iron: 'iron_ingot', gold: 'gold_ingot', emerald: 'emerald', diamond: 'diamond',
  iron_ingot: 'iron_ingot', gold_ingot: 'gold_ingot'
};
const DEV_HELP_LINES = [
  ['/developer [on|off]', 'Enable or disable developer mode.'],
  ['/give <iron|gold|emerald|diamond|item id> [amount]', 'Add resources or any item (default 64).'],
  ['/give all [amount]', 'Every item type, one stack each, in rotating batches (inventory holds 36).'],
  ['/give list', 'List every item id you can give.'],
  ['/clearinv', 'Empty your inventory.'],
  ['/heal', 'Refill your health.'],
  ['/xp [amount]', 'Add XP to your level profile (default 100).'],
  ['/mob <dragon|golem|bug>', 'Spawn a mob in front of you (host/solo).'],
  ['/clearmobs', 'Remove every mob.'],
  ['/gamemode spectator', 'Inspect the match: free camera or third-person follow (F5 cycles, Q/R switch target).'],
  ['/gamemode survival', 'Leave spectator mode and return to your body.'],
  ['/help', 'Show this command list.'],
  ['/clear', 'Clear the chat log.']
];
function devSay(text, color) { appendChat('[Developer]', text, color || '#ffd966'); }
function printDevHelp() {
  for (const [usage, desc] of DEV_HELP_LINES) devSay(usage + ' - ' + desc, '#9fe0ff');
}
function setDevMode(on) {
  DEV_MODE.enabled = !!on;
  if (devBadgeEl) devBadgeEl.classList.toggle('show', DEV_MODE.enabled);
  return DEV_MODE.enabled;
}
function devGive(id, amount) {
  const def = ITEMS[id];
  if (!def) {
    devSay('Unknown item "' + id + '". Try iron, gold, emerald, diamond or an item id like diamond_sword.', '#ff8888');
    return;
  }
  const total = Math.max(1, Math.min(4096, Math.floor(amount)));
  const leftover = addItemStack({ id, count: total });
  const given = total - leftover;
  updateUI();
  if (shopOpen) updateShopUI();
  if (upgradeOpen) updateUpgradeUI();
  if (given <= 0) { devSay('Inventory is full - nothing was added.', '#ff8888'); return; }
  devSay('Gave ' + given + ' x ' + def.name + (leftover > 0 ? ' (' + leftover + ' did not fit - inventory full)' : ''), '#7fe0a0');
}
/* /give all walks the ITEMS registry one batch at a time. The inventory only
   holds 36 stacks, so a cursor makes repeated calls hand out new item types
   instead of the same first few (clearing the inventory keeps the cursor, so
   the next batch continues where the full one stopped). UI-only and
   unplaceable-forever entries are skipped; anything else can still be
   requested explicitly by id. */
const DEV_GIVE_ALL = { cursor: 0, ids: null };
function devWrappableItemIds() {
  if (!DEV_GIVE_ALL.ids) {
    DEV_GIVE_ALL.ids = Object.keys(ITEMS).filter(id => {
      const def = ITEMS[id];
      if (def.kind === 'spectator' || def.kind === 'upgrade') return false;
      const block = def.block ? BLOCKS[def.block] : null;
      return !(block && block.unbreakable);
    });
  }
  return DEV_GIVE_ALL.ids;
}
function devGiveAll(amount) {
  const ids = devWrappableItemIds();
  if (!ids.length) { devSay('No items available to give.', '#ff8888'); return; }
  let index = DEV_GIVE_ALL.cursor % ids.length;
  let types = 0, items = 0, stopped = false;
  /* One pass over the registry per call (no wrap inside a batch), so a batch
     never repeats a type and every call hands out something new. */
  for (; index < ids.length; index++) {
    const def = ITEMS[ids[index]];
    const total = Math.max(1, Math.min(def.stack, amount));
    const leftover = addItemStack({ id: def.id, count: total });
    if (leftover < total) { types++; items += total - leftover; }
    if (leftover > 0) { stopped = true; break; }
  }
  DEV_GIVE_ALL.cursor = index >= ids.length ? 0 : index;
  updateUI();
  if (shopOpen) updateShopUI();
  if (upgradeOpen) updateUpgradeUI();
  if (!types) { devSay('Inventory is full - nothing was added. Run /clearinv first.', '#ff8888'); return; }
  devSay('Gave ' + items + ' items across ' + types + ' types.', '#7fe0a0');
  devSay(stopped ? 'Inventory is full - /clearinv, then /give all again for the next batch.'
    : 'That was the last batch - the next /give all starts over from the top.', '#9fe0ff');
}
function devGiveList() {
  const ids = devWrappableItemIds();
  for (let i = 0; i < ids.length; i += 6) devSay(ids.slice(i, i + 6).join(', '), '#9fe0ff');
  devSay(ids.length + ' item ids. /give <id> [amount] to add any of them.', '#ffd966');
}
function devClearInventory() {
  let stacks = 0;
  for (let i = 0; i < inv.length; i++) { if (inv[i]) { stacks++; inv[i] = null; } }
  updateUI();
  if (shopOpen) updateShopUI();
  if (upgradeOpen) updateUpgradeUI();
  devSay(stacks ? 'Inventory cleared (' + stacks + ' stacks).' : 'Inventory was already empty.', '#7fe0a0');
}
function runChatCommand(raw) {
  const parts = raw.replace(/^\//, '').trim().split(/\s+/);
  const cmd = (parts.shift() || '').toLowerCase();
  if (cmd === 'developer' || cmd === 'dev') {
    const arg = (parts[0] || '').toLowerCase();
    const next = arg === 'on' || arg === '1' || arg === 'true' ? true
      : arg === 'off' || arg === '0' || arg === 'false' ? false
        : !DEV_MODE.enabled;
    setDevMode(next);
    if (DEV_MODE.enabled) { devSay('Developer mode ENABLED (local only).', '#7fe0a0'); printDevHelp(); }
    else devSay('Developer mode disabled.', '#ff8888');
    return;
  }
  if (!DEV_MODE.enabled) {
    devSay('Developer mode is off. Type /developer to unlock testing commands.', '#ff8888');
    return;
  }
  /* /give and /heal mutate real match state. They are fine for solo testing,
     but in a room with other players they are a griefing vector. */
  if (NET.players.size > 1 && (cmd === 'give' || cmd === 'heal')) {
    devSay('Developer commands that change the match are disabled in multiplayer rooms.', '#ff8888');
    return;
  }
  switch (cmd) {
    case 'give': {
      const key = (parts[0] || '').toLowerCase();
      if (!key) { devSay('Usage: /give <iron|gold|emerald|diamond|item id|all|list> [amount]', '#ff8888'); return; }
      const id = DEV_GIVE_ALIASES[key] || key;
      let amount = 64;
      if (parts[1] !== undefined) {
        amount = parseInt(parts[1], 10);
        if (!Number.isFinite(amount) || amount < 1) { devSay('Amount must be a whole number of at least 1.', '#ff8888'); return; }
      }
      if (id === 'all') devGiveAll(amount);
      else if (id === 'list') devGiveList();
      else devGive(id, amount);
      break;
    }
    case 'clearinv':
      devClearInventory();
      break;
    case 'heal':
      player.health = player.maxHealth;
      updateHealthBar();
      devSay('Health restored to ' + player.maxHealth + '.', '#7fe0a0');
      break;
    case 'xp': {
      const amount = parts[0] !== undefined ? parseInt(parts[0], 10) : 100;
      if (!Number.isFinite(amount) || amount < 1) { devSay('Usage: /xp [amount]', '#ff8888'); break; }
      if (typeof addXp !== 'function') { devSay('XP system unavailable.', '#ff8888'); break; }
      addXp(amount, 'developer');
      devSay('Added ' + amount + ' XP · now Lv ' + playerLevel() + '.', '#7fe0a0');
      break;
    }
    case 'gamemode': {
      const which = (parts[0] || '').toLowerCase();
      if (!which) { devSay('Usage: /gamemode <spectator|survival>', '#ff8888'); break; }
      if (which === 'spectator' || which === 'spec') {
        if (!NET.started) { devSay('Start a match before spectating.', '#ff8888'); break; }
        enterSpectator({ indefinite: true });
        devSay('Spectator enabled. F5 cycles free / third person, Q and R switch target. Your inventory is parked while spectating.', '#7fe0a0');
        devSay('Type /gamemode survival to return to your body.', '#9fe0ff');
      } else if (which === 'survival' || which === 'creative' || which === 'adventure') {
        if (!player.spectator) { devSay('You are not spectating.', '#ff8888'); break; }
        exitSpectator();
        document.getElementById('respawnOverlay').classList.remove('show');
        if (player.respawnCooldown > 0 || player.respawning) player.respawnCooldown = 0;
        respawnPlayer();
        devSay('Back to survival.', '#7fe0a0');
      } else {
        devSay('Unknown game mode "' + which + '". Use spectator or survival.', '#ff8888');
      }
      break;
    }
    case 'mob':
      if (typeof debugSpawnMob === 'function') debugSpawnMob(parts[0] || 'dragon');
      break;
    case 'clearmobs':
      if (typeof debugClearMobs === 'function') debugClearMobs();
      break;
    case 'help':
      printDevHelp();
      break;
    case 'clear':
      chatPanel.innerHTML = '';
      break;
    case '':
      devSay('Type /help for the command list.', '#ffd966');
      break;
    default:
      devSay('Unknown command "/' + cmd + '". Type /help for the command list.', '#ff8888');
  }
}

chatInput.addEventListener('keydown', e => {
  if (e.code === 'Enter') {
    const t = chatInput.value.trim();
    if (t) {
      if (t.startsWith('/')) {
        runChatCommand(t);
      } else {
        const teamColor = NET.localTeamName ? '#' + TEAMS.find(x => x.name === NET.localTeamName).hex.toString(16).padStart(6, '0') : '#7ff5e8';
        appendChat(NET.myName, t, teamColor);
        netSend({ t: 'chat', id: NET.myId, name: NET.myName, text: t, color: teamColor });
      }
    }
    chatInput.value = ''; closeChat(); e.preventDefault(); e.stopPropagation();
  } else if (e.code === 'Escape') { chatInput.value = ''; closeChat(); e.preventDefault(); e.stopPropagation(); }
});

