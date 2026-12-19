/* ============================================================================
   TEAM TRAPS  (Hypixel Bed Wars upgrade-shop traps)
   ----------------------------------------------------------------------------
   Each team can queue up to three traps (1 diamond each). The first enemy to
   enter a team's base island triggers the oldest trap:
     It's a Trap!     - Blindness + Slowness on the intruder
     Counter-Offensive - Speed + Jump Boost to the defending team
     Alarm            - strips the intruder's invisibility
     Miner Fatigue    - Mining Fatigue on the intruder
   Magic Milk makes you immune to traps for 30 s. The queue is shared state:
   the host resolves purchases and triggers and broadcasts the result.
   ========================================================================== */
const TEAM_TRAP_MAX = 3;
const TRAP_RADIUS = 12;
const TRAP_TRIGGER_COOLDOWN = 4.0;
const TRAP_DEFS = {
  its_a_trap: { name: "It's a Trap!", icon: 'trap_alert', desc: 'Blindness + Slowness on the first enemy who enters your base.' },
  counter: { name: 'Counter-Offensive', icon: 'trap_counter', desc: 'Speed + Jump Boost to your team when an enemy enters your base.' },
  alarm: { name: 'Alarm', icon: 'trap_alarm', desc: 'Reveals invisible intruders the moment they enter your base.' },
  fatigue: { name: 'Miner Fatigue', icon: 'trap_fatigue', desc: 'Mining Fatigue on the first enemy who enters your base.' }
};
const teamTraps = {}; for (const t of TEAMS) teamTraps[t.name] = [];
function trapQueueFor(teamName) { return teamTraps[teamName] || (teamTraps[teamName] = []); }
function trapQueueSummary(teamName) {
  const q = trapQueueFor(teamName);
  return q.length ? q.map(k => TRAP_DEFS[k].name).join(' → ') : 'empty';
}
/* Trap icons reuse tiles that already exist in the atlas (65 runs after the
   texture atlas is built, and the atlas file is not touched). */
ITEMS['trap_alert'] = { id: 'trap_alert', name: "It's a Trap!", tile: ITEMS['b24'].tile, stack: 1, kind: 'upgrade' };
ITEMS['trap_counter'] = { id: 'trap_counter', name: 'Counter-Offensive Trap', tile: ITEMS['potion_speed'].tile, stack: 1, kind: 'upgrade' };
ITEMS['trap_alarm'] = { id: 'trap_alarm', name: 'Alarm Trap', tile: ITEMS['ender_pearl'].tile, stack: 1, kind: 'upgrade' };
ITEMS['trap_fatigue'] = { id: 'trap_fatigue', name: 'Miner Fatigue Trap', tile: ITEMS['gold_pickaxe'].tile, stack: 1, kind: 'upgrade' };
/* Add the four trap buttons to the team-upgrade shop. They carry max/costs so
   the shared grid code renders them like any other upgrade; `trap` marks them
   for the custom purchase path. */
for (const key of ['its_a_trap', 'counter', 'alarm', 'fatigue']) {
  const def = TRAP_DEFS[key];
  UPGRADE_DEFS.push({ key: 'trap_' + key, trap: key, name: def.name, icon: def.icon, max: 1, costs: [1], tiers: ['Queued'], desc: def.desc });
}
function trapTargetName(id, isBot) {
  if (!id) return 'a player';
  if (id === NET.myId) return NET.myName;
  if (isBot) { const b = bots.find(x => x.id === id); if (b) return b.name; }
  const p = NET.players.get(id); if (p && p.name) return p.name;
  const rp = remotePlayers.find(x => x.id === id); if (rp) return rp.name;
  return 'a player';
}
/* ---- Effects on the local player ---------------------------------------- */
function applyTrapEffectsToLocal(kind) {
  const fx = player.effects;
  if (kind === 'its_a_trap') {
    fx.slowness = Math.max(fx.slowness || 0, 8);
    fx.blindness = Math.max(fx.blindness || 0, 8);
    showMessage("IT'S A TRAP!  Slowness + Blindness", '#ff6666');
  } else if (kind === 'fatigue') {
    fx.fatigue = Math.max(fx.fatigue || 0, 10);
    showMessage('MINER FATIGUE!  Mining is slowed', '#ff6666');
  } else if (kind === 'alarm') {
    if ((fx.invis || 0) > 0) { fx.invis = 0; showMessage('ALARM TRAP!  Your invisibility was revealed', '#ff6666'); }
  }
  effectDisplayKey = '';
}
function applyTrapEffectsToBot(botId, kind) {
  const b = bots.find(x => x.id === botId);
  if (!b) return;
  if (kind === 'its_a_trap' || kind === 'fatigue' || kind === 'alarm') {
    /* No effect system on bots: hold their decision lock so they stand
       dazed for a moment, which reads as the trap landing. */
    b.stateLockUntil = Math.max(b.stateLockUntil || 0, performance.now() + 2500);
    b.forceRepath = true;
  }
}
/* ---- Shared queue operations ------------------------------------------- */
function processTrapBought(data) {
  const q = trapQueueFor(data.team);
  if (q.length >= TEAM_TRAP_MAX) return;
  if (!TRAP_DEFS[data.kind]) return;
  q.push(data.kind);
  if (data.team === PLAYER_TEAM.name) {
    showMessage('Trap purchased: ' + TRAP_DEFS[data.kind].name, '#c060ff');
    try { SFX.upgrade(); } catch (e) { }
  }
  updateUpgradeUI();
}
function processTrapUsed(data) {
  const kind = data.kind, teamName = data.team;
  if (!TRAP_DEFS[kind] || !TEAMS.some(t => t.name === teamName)) return;
  /* Counter-Offensive buffs every defender: each client grants it to its own
     player when their team owns the triggered trap. */
  if (kind === 'counter' && PLAYER_TEAM.name === teamName) {
    player.effects.speed = Math.max(player.effects.speed || 0, 15);
    player.effects.jump = Math.max(player.effects.jump || 0, 15);
    showMessage('COUNTER-OFFENSIVE!  Speed + Jump Boost', '#7fe0a0');
    effectDisplayKey = '';
  }
  if (data.to === NET.myId) applyTrapEffectsToLocal(kind);
  else if (data.bot && NET.mode !== 'client') applyTrapEffectsToBot(data.to, kind);
  addEventMessage(`<b style="color:${teamHex(teamName)}">${teamName}</b>'s <b>${TRAP_DEFS[kind].name}</b> was triggered by <b>${trapTargetName(data.to, data.bot)}</b>`, '#c060ff');
  try { SFX.pop(); } catch (e) { }
  updateUpgradeUI();
}
function resolveTrapTrigger(teamName, targetId, isBot) {
  const q = trapQueueFor(teamName);
  if (!q.length) return null;
  const kind = q.shift();
  const payload = { t: 'trap', action: 'used', team: teamName, kind, to: targetId || null, bot: !!isBot };
  processTrapUsed(payload);
  if (NET.mode === 'host') netSend(payload);
  updateUpgradeUI();
  return kind;
}
function requestTrapTrigger(teamName, targetId, isBot) {
  if (NET.mode === 'client') { netSend({ t: 'trap', action: 'trigger', team: teamName, to: targetId || null, bot: !!isBot }); return; }
  resolveTrapTrigger(teamName, targetId, isBot);
}
function handleTrapPacket(data, fromId) {
  if (!data || !data.team || !TEAMS.some(t => t.name === data.team)) return;
  if (data.action === 'buy') {
    if (NET.mode !== 'host') return;
    const q = trapQueueFor(data.team);
    if (!TRAP_DEFS[data.kind] || q.length >= TEAM_TRAP_MAX) return;
    const msg = { t: 'trap', action: 'bought', team: data.team, kind: data.kind };
    processTrapBought(msg);
    netSend(msg);
  } else if (data.action === 'bought') {
    processTrapBought(data);
  } else if (data.action === 'trigger') {
    if (NET.mode !== 'host') return;
    resolveTrapTrigger(data.team, data.to, data.bot);
  } else if (data.action === 'used') {
    processTrapUsed(data);
  }
}
/* ---- Trigger detection --------------------------------------------------- */
let _trapLocalCooldown = 0;
function updateTraps(dt) {
  if (!NET.started || matchStarting || matchEvolved) { _trapLocalCooldown = 0; return; }
  _trapLocalCooldown = Math.max(0, _trapLocalCooldown - dt);
  const immune = (player.effects.trapImmune || 0) > 0;
  if (_trapLocalCooldown <= 0 && !immune && !player.eliminated && !player.spectator && player.respawnCooldown <= 0) {
    for (const team of TEAMS) {
      if (team.name === PLAYER_TEAM.name) continue;
      if (!trapQueueFor(team.name).length) continue;
      if (Math.hypot(player.pos.x - team.x, player.pos.z - team.z) > TRAP_RADIUS) continue;
      _trapLocalCooldown = TRAP_TRIGGER_COOLDOWN;
      requestTrapTrigger(team.name, NET.myId, false);
      break;
    }
  }
  /* Bots are simulated authority-side only, so the host watches them. */
  if (NET.mode === 'client') return;
  const nowMs = performance.now();
  for (const b of bots) {
    if (!b || !b.alive || b.eliminated || !b.team || !b.pos) continue;
    if ((b._trapCooldownUntil || 0) > nowMs) continue;
    for (const team of TEAMS) {
      if (team.name === b.team.name) continue;
      if (!trapQueueFor(team.name).length) continue;
      if (Math.hypot(b.pos.x - team.x, b.pos.z - team.z) > TRAP_RADIUS) continue;
      b._trapCooldownUntil = nowMs + TRAP_TRIGGER_COOLDOWN * 1000;
      requestTrapTrigger(team.name, b.id, true);
      break;
    }
  }
}
/* ---- Shop integration ---------------------------------------------------- */
function buyTrap(up) {
  const q = trapQueueFor(PLAYER_TEAM.name);
  if (q.length >= TEAM_TRAP_MAX) { showMessage('Trap queue is full (max 3)', '#ffcc44'); return; }
  if (countItem('diamond') < 1) { showMessage('Not enough Diamonds', '#ff6666'); return; }
  consumeItem('diamond', 1);
  try { SFX.buy(); } catch (e) { }
  if (NET.mode === 'client') {
    netSend({ t: 'trap', action: 'buy', team: PLAYER_TEAM.name, kind: up.trap });
  } else {
    const msg = { t: 'trap', action: 'bought', team: PLAYER_TEAM.name, kind: up.trap };
    processTrapBought(msg);
    if (NET.mode === 'host') netSend(msg);
  }
  updateUpgradeUI();
}
const _buyUpgradeBase = buyUpgrade;
buyUpgrade = function (up) {
  if (up && up.trap) { buyTrap(up); return; }
  return _buyUpgradeBase(up);
};
const _showUpgradeTipBase = showUpgradeTip;
showUpgradeTip = function (up, e) {
  if (!up || !up.trap) return _showUpgradeTipBase(up, e);
  const q = trapQueueFor(PLAYER_TEAM.name);
  const n = q.filter(k => k === up.trap).length;
  let html = `<div class="st-name">${up.name}</div>`;
  html += `<div class="st-meta">Trap queue ${q.length}/${TEAM_TRAP_MAX}${n ? ' &middot; ' + n + ' of this trap' : ''}</div>`;
  html += `<div class="st-desc">${up.desc}</div>`;
  html += `<div class="st-desc" style="color:#c8a0ff">Queue: ${trapQueueSummary(PLAYER_TEAM.name)}</div>`;
  html += `<div class="st-cost">Cost: <b class="cur-diamond">1 Diamond</b></div>`;
  html += `<div class="st-hint">${q.length >= TEAM_TRAP_MAX ? 'Queue full' : countItem('diamond') >= 1 ? 'Click to queue this trap' : 'Not enough Diamonds'}</div>`;
  shopTipEl.innerHTML = html;
  shopTipEl.style.display = 'block';
  moveShopTip(e);
};
const _updateUpgradeUIBase = updateUpgradeUI;
updateUpgradeUI = function () {
  _updateUpgradeUIBase();
  const q = trapQueueFor(PLAYER_TEAM.name);
  for (const { el, up } of upgradeSlotEls) {
    if (!up || !up.trap) continue;
    el.title = 'Trap queue (' + q.length + '/' + TEAM_TRAP_MAX + '): ' + trapQueueSummary(PLAYER_TEAM.name);
    el.classList.toggle('disabled', q.length >= TEAM_TRAP_MAX || countItem('diamond') < 1);
  }
};
/* ---- Wiring: per-frame tick, round reset and inbound packets -------------- */
const _updateGeneratorsForTraps = updateGenerators;
updateGenerators = function (dt) { _updateGeneratorsForTraps(dt); updateTraps(dt); };
const _resetRoundStateForTraps = resetRoundState;
resetRoundState = function () {
  _resetRoundStateForTraps();
  for (const t of TEAMS) teamTraps[t.name] = [];
  _trapLocalCooldown = 0;
  player.effects.slowness = 0; player.effects.blindness = 0; player.effects.fatigue = 0; player.effects.trapImmune = 0;
};
const _handleNetDataForTraps = handleNetData;
handleNetData = function (data, fromId) {
  if (!data || data.t !== 'trap') return _handleNetDataForTraps(data, fromId);
  /* Mirror the base handler's duplicate and self-echo filtering. */
  if (data._m) {
    if (seenMsg.has(data._m)) return;
    seenMsg.add(data._m); seenOrder.push(data._m);
    if (seenOrder.length > 800) { const old = seenOrder.shift(); seenMsg.delete(old); }
  }
  const src = data._from || data.from || fromId;
  if (src && NET.myId && src === NET.myId) return;
  handleTrapPacket(data, fromId);
};
