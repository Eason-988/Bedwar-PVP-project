/* ---- Post-match celebration -----------------------------------------------
   The result screen stays up for 10 s while the winner can celebrate (and a
   defeated player can keep spectating). Then every participant is sent back
   to the same lobby/room, which stays connected and can start another match
   without creating a new room. */
const MATCH_CELEBRATE_MS = 10000;
let matchReturnDeadline = 0;
let _returningToLobby = false;
let _matchXpAwarded = false;
function hideMatchOverlay() {
  const ov = document.getElementById('matchOverlay');
  if (ov) ov.classList.remove('show');
  const cd = document.getElementById('matchCountdown');
  if (cd) cd.textContent = '';
}
function startMatchReturnCountdown() {
  if (!NET.started || matchReturnDeadline) return;
  matchReturnDeadline = performance.now() + MATCH_CELEBRATE_MS;
}
function updateMatchReturnCountdown(now) {
  if (!matchReturnDeadline) return;
  const leftMs = matchReturnDeadline - (now || performance.now());
  const secs = Math.max(0, Math.ceil(leftMs / 1000));
  const cd = document.getElementById('matchCountdown');
  if (cd) cd.textContent = secs > 0 ? ('Returning to lobby in ' + secs + 's') : 'Returning to lobby...';
  if (leftMs <= 0) { matchReturnDeadline = 0; returnToLobby(); }
}
/* Wipe every piece of per-match state while keeping the room connection,
   roster and lobby selection alive. Called when a match ends and again when
   the next one starts, so a replay is a real fresh match. */
function resetRoundState() {
  matchEvolved = false;
  matchReturnDeadline = 0;
  _matchXpAwarded = false;
  for (const t of TEAMS) {
    teamBedBroken[t.name] = false;
    teamUpgrades[t.name] = { sharpness: 0, protection: 0, haste: 0 };
    teamStats[t.name] = { kills: 0, deaths: 0, beds: 0, finals: 0 };
  }
  _lastStatusHTML = ''; _lastScoreboardHTML = '';
  updateScoreboard(); updateStatusBar();
}
function resetLocalPlayerForMatch() {
  player.eliminated = false; player.respawning = false; player.respawnCooldown = 0;
  player.health = player.maxHealth; player.absorption = 0; player.absorptionTimer = 0; player.regenTimer = 0; player.regenTick = 0;
  player.hurtTime = 0; player.hurtTicks = 0; player.lastHurt = 0; player.hurtTimer = 0;
  player.knockbackTime = 0; player.spawnProtection = 0; player.spawnProtectUntil = 0;
  player.lastDamageSource = null; player.lastDamageTime = 0;
  player.effects.speed = 0; player.effects.jump = 0; player.effects.invis = 0; player.effects.absorption = 0; player.effects.regen = 0;
  player.effects.slowness = 0; player.effects.blindness = 0; player.effects.fatigue = 0; player.effects.trapImmune = 0;
  player.offhand = null; player.offhandCount = 0;
  player.armor.helmet = null; player.armor.chest = null; player.armor.legs = null; player.armor.boots = null;
  for (let i = 0; i < 36; i++) inv[i] = null;
  cursorItem = null; selectedSlot = 0;
  updateArmorTier();
  try { applyPlayerArmorToModel(playerModel); applyPlayerArmorToModel(invPreviewModel); } catch (e) { }
  updateHealthBar(); updateUI();
}
function returnToLobby(opts) {
  const o = opts || {};
  if (_returningToLobby || NET.mode === 'idle') return;
  /* Duplicate lobby-return packets (or the local 10 s timer racing the host's)
     must not reset a lobby that is already on screen. */
  if (!o.force && !NET.started && matchReturnDeadline === 0 && (NET.inLobby || (lobbyEl && !lobbyEl.classList.contains('hidden')))) return;
  _returningToLobby = true;
  try {
    const wasStarted = NET.started;
    matchReturnDeadline = 0;
    cancelMatchCountdown();
    matchStarting = false;
    NET.started = false;
    NET.awaitingNextMatch = true;
    if (NET.mode === 'host' && wasStarted && NET.connected) {
      netSend({ t: 'lobby-return', by: NET.myId });
    }
    /* Leave spectator mode first: it restores whatever the kit stashed, then
       the match reset below wipes it anyway. */
    try { exitSpectator(); } catch (e) { }
    try { endSpectatorKit(false); } catch (e) { }
    hideMatchOverlay();
    document.getElementById('deadOverlay').classList.remove('show');
    document.getElementById('respawnOverlay').classList.remove('show');
    document.exitPointerLock();
    releaseInputs();
    if (typeof closeChest === 'function' && chestOpen) closeChest();
    if (typeof invOpen !== 'undefined' && invOpen) { invOpen = false; invEl.classList.remove('open'); }
    if (typeof shopOpen !== 'undefined' && shopOpen) { shopOpen = false; shopEl.classList.remove('open'); }
    if (typeof upgradeOpen !== 'undefined' && upgradeOpen) { upgradeOpen = false; upgradeShopEl.classList.remove('open'); }
    chatInputWrap.classList.remove('show');
    mining = false; player.eating = false; player.bowCharging = false; player.swordBlocking = false;
    clearBots();
    disposeAllRemotes();
    for (const a of arrows) a.remove();
    arrows.length = 0;
    resetLocalPlayerForMatch();
    player.pos.set(PLAYER_TEAM.spawnX, BASE_Y + 2, PLAYER_TEAM.spawnZ);
    player.vel.set(0, 0, 0);
    maxFallY = player.pos.y;
    camMode = 0;
    resetRoundState();
    if (NET.roomCode) { roomCodeEl.textContent = NET.roomCode; if (joinCodeInput) joinCodeInput.value = NET.roomCode; }
    /* Everyone goes back into the same physical lounge; the room connection
       and roster stay untouched. */
    enterPhysicalLobby();
    checkStartReady();
    updateNetBadge();
  } finally {
    _returningToLobby = false;
  }
}
function showMatchResult(winner) {
  const ov = document.getElementById('matchOverlay');
  if (!ov) return;
  const pvp = gameMode === 'pvp';
  const won = winner === PLAYER_TEAM.name;
  if (won && !_matchXpAwarded) { _matchXpAwarded = true; if (typeof addXp === 'function') addXp(150, 'victory'); }
  ov.classList.toggle('defeat', !won);
  document.getElementById('matchTitle').textContent = won ? 'VICTORY' : 'DEFEAT';
  document.getElementById('matchSub').textContent = pvp
    ? (won ? 'Your team reached ' + PVP_KILL_TARGET + ' kills first.' : winner + ' reached ' + PVP_KILL_TARGET + ' kills first.')
    : (won ? 'Your team survived and destroyed every enemy bed.' : (winner + ' won the match.'));
  const lines = [];
  for (const team of TEAMS) {
    const s = teamStats[team.name];
    lines.push(pvp
      ? `<span style="color:#${team.hex.toString(16).padStart(6, '0')}">${team.name}</span> — ${s.kills} kills · ${s.deaths} deaths`
      : `<span style="color:#${team.hex.toString(16).padStart(6, '0')}">${team.name}</span> — ${s.kills} kills · ${s.beds} beds · ${s.finals} finals`);
  }
  document.getElementById('matchStats').innerHTML = lines.join('<br>');
  ov.classList.add('show');
  document.exitPointerLock();
  startMatchReturnCountdown();
}
document.getElementById('matchBtn').addEventListener('click', () => returnToLobby());
document.getElementById('matchSpectateBtn').addEventListener('click', () => {
  hideMatchOverlay();
  if (!player.spectator) enterSpectator({ indefinite: true });
});
document.getElementById('spectateLeaveBtn').addEventListener('click', () => returnToLobby());
function applyTeamUpgrade(teamName, key, lvl) {
  const tu = teamUpgrades[teamName];
  if (!tu || !(key in tu)) return;
  const next = Math.max(tu[key] || 0, clamp(lvl | 0, 0, 9));
  if (next === tu[key]) return;
  tu[key] = next;
  if (teamName === PLAYER_TEAM.name) {
    try {
      applyPlayerArmorToModel(playerModel);
      applyPlayerArmorToModel(invPreviewModel);
      setFPArm(currentSkinTex, currentSkinSlim);
      currentItemKey = null; updateItemMesh();
    } catch (e) { }
    effectDisplayKey = '';
    try { updateUpgradeUI(); } catch (e) { }
  }
  for (const rp of remotePlayers) {
    if (rp.teamName !== teamName) continue;
    rp.applyArmor();
    if (typeof rp.refreshTeamUpgradeVisuals === 'function') rp.refreshTeamUpgradeVisuals();
  }
  updateStatusBar();
}
let generators = [];

const MAP_OPTIONS = [
  { key: 'standard', name: 'Classic', desc: 'Marble acropolis · four corner keeps' },
  { key: 'jungle', name: 'Jungle', desc: 'Giant central tree · overgrown keeps' },
  { key: 'desert', name: 'Desert', desc: 'Step pyramid · open-air emerald summit' },
  { key: 'winter', name: 'Winter', desc: 'Frozen keep · snowbound bases' },
  { key: 'lighthouse', name: 'Lighthouse', desc: 'Large 4-team ring · central lighthouse' }
];
let currentMapKey = 'standard';

