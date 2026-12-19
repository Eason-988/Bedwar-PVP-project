/* ---- Adaptive render scale -------------------------------------------------
   Weak GPUs (and high-DPI laptops) choke on a 2x pixel ratio. Watch the real
   frame time and trade pixels for a stable frame rate; recover quality only
   after a sustained fast period so it never oscillates. */
let qualityAccum = 0, qualityFrames = 0, qualityCooldown = 0;
function tuneRenderQuality(frameDt) {
  if (qualityCooldown > 0) { qualityCooldown -= frameDt; return; }
  qualityAccum += frameDt; qualityFrames++;
  if (qualityAccum < 1.2) return;
  const avg = qualityAccum / qualityFrames;
  qualityAccum = 0; qualityFrames = 0;
  const maxScale = Math.min(devicePixelRatio || 1, QUALITY.maxPixelRatio);
  if (avg > 0.024 && renderScale > 0.65) {
    applyRenderScale(Math.max(0.65, renderScale - 0.15));
    qualityCooldown = 2.5;
  } else if (avg < 0.0135 && renderScale < maxScale - 0.01) {
    applyRenderScale(Math.min(maxScale, renderScale + 0.1));
    qualityCooldown = 4.0;
  }
}
let shadowFrame = 0;

function animate(now) {
  requestAnimationFrame(animate);
  lastFrameAt = performance.now();
  /* Rendering is back: the timer loop must hand the simulation back to it, or
     physics would be stepped twice per frame. */
  if (bgActive) stopBackgroundMode();
  let frameDt = (performance.now() - lastTime) / 1000; lastTime = performance.now();
  let dt = Math.min(Math.max(frameDt, 0), 0.05);
  stepWorld(dt, now);
  /* One MQTT publish per frame for everything queued above. */
  flushOutQueue();
  if ((++shadowFrame & 1) === 0) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  tuneRenderQuality(frameDt);
}

/* ---------------------------------------------------------------------------
   BACKGROUND TICK
   Browsers pause requestAnimationFrame in hidden tabs. Without this, a player
   who just switches tabs freezes: no state packets, no invulnerability timer,
   no knockback, no death handling - free damage immunity while standing still.
   Timers still fire (throttled to roughly 1 Hz), so keep the simulation alive
   at that reduced rate, replaying the elapsed time in fixed substeps, and skip
   rendering since nobody can see the canvas anyway.

   The switch is driven by a watchdog on the frame clock rather than only by
   document.hidden: Chrome also stops compositing (and therefore rAF) for
   occluded or minimised windows, and some embedded browsers keep reporting
   "visible" while never delivering a frame.
   --------------------------------------------------------------------------- */
const BG_STEP_MS = 100;          // requested interval; hidden tabs get ~1000 ms
const BG_MAX_CATCHUP = 1.5;      // seconds of simulation replayed per callback
const BG_STALL_MS = 500;         // no frame for this long -> assume rAF is paused
let bgTimer = 0;
let bgTicks = 0;
let bgActive = false;
let lastFrameAt = performance.now();

function bgStep() {
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!(dt > 0)) dt = 0;
  dt = Math.min(dt, BG_MAX_CATCHUP);
  let guard = 0;
  while (dt > 0.0001 && guard++ < 40) {
    const slice = Math.min(dt, 0.05);
    stepWorld(slice, now);
    dt -= slice;
  }
  bgTicks++;
  flushOutQueue();
}
/* Dropping focus must not leave movement keys / mining stuck down, or a hidden
   player would keep walking and swinging with nobody at the keyboard. */
function releaseInputs() {
  for (const k in keys) keys[k] = false;
  mining = false;
  player.eating = false;
  player.bowCharging = false; player.bowCharge = 0;
  player.sprint = false;
}
function startBackgroundMode() {
  if (bgActive) return;
  bgActive = true;
  lastTime = performance.now();
  bgTimer = setInterval(bgStep, BG_STEP_MS);
}
function stopBackgroundMode() {
  if (!bgActive) return;
  bgActive = false;
  if (bgTimer) { clearInterval(bgTimer); bgTimer = 0; }
  lastTime = performance.now();
}
function backgroundWatchdog() {
  if (!bgActive && performance.now() - lastFrameAt > BG_STALL_MS) startBackgroundMode();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { releaseInputs(); startBackgroundMode(); }
  else { stopBackgroundMode(); lastFrameAt = performance.now(); }
});
window.addEventListener('blur', () => { if (!document.hidden) releaseInputs(); });
setInterval(backgroundWatchdog, 250);
if (document.hidden) startBackgroundMode();

updateUI(); updateHealthBar(); updateStatusBar(); rebuildTeamButtons(); updateModeUi(); rebuildMapButtons(); updateScoreboard();
updateNetBadge();
setLobbyStatus('Create or join a room to play.');window.addEventListener('beforeunload', () => { try { teardownRelay(true); } catch (e) { } });
window.addEventListener('pagehide', () => { try { teardownRelay(true); } catch (e) { } });
/* Small read-only diagnostics helper: `vbwNetStats()` in the console. */
window.vbwNetStats = () => ({
  mode: NET.mode, transport: NET.transport, relay: relay ? relay.name : null,
  connected: NET.connected, pingMs: localPingMs(), path: linkModeLabel(),
  hidden: document.hidden, bgTicks, bgActive, up: (performance.now() / 1000).toFixed(0),
  me: {
    id: NET.myId, hp: Math.round(player.health * 10) / 10, alive: !player.eliminated,
    invulnerableMs: Math.max(0, Math.round(player.invulnerableUntil - performance.now())),
    shieldedMs: Math.max(0, Math.round(player.spawnProtectUntil - performance.now()))
  },
  peers: [...PEER.entries()].map(([id, l]) => ({
    id, pc: l.pc.connectionState,
    fast: l.dcFast ? l.dcFast.readyState : 'none',
    rel: l.dcRel ? l.dcRel.readyState : 'none'
  })),
  remotes: remotePlayers.map(r => ({
    id: r.id, name: r.name, alive: r.alive, hp: Math.round(r.health * 10) / 10,
    x: Math.round(r.pos.x * 100) / 100, y: Math.round(r.pos.y * 100) / 100, z: Math.round(r.pos.z * 100) / 100,
    ping: peerPingMs(r.id), stalledMs: Math.round(remoteStallMs(r)), buffered: r.stateBuffer.length,
    bow: r.bowCharging ? Math.round(r.bowCharge * 100) / 100 : 0,
    eat: r.eating ? Math.round(r.eatProgress * 100) / 100 : 0,
    mining: !!r.miningActive
  }))
});
/* Read-only bot diagnostics: `vbwBotStates()` in the console shows what each
   host-simulated bot is doing, which is the quickest way to confirm a
   navigation or tower-pursuit regression in a solo match. */
window.vbwBotStates = () => bots.map(b => ({
  id: b.id, name: b.name, team: b.teamName, talent: b.botTalentLabel,
  state: b.state, hp: Math.round(b.health * 10) / 10, alive: !!b.alive,
  respawning: !!b.respawning, eliminated: !!b.eliminated,
  pos: [Math.round(b.pos.x * 100) / 100, Math.round(b.pos.y * 100) / 100, Math.round(b.pos.z * 100) / 100],
  blocks: b.blockCount, pillaring: !!b.isPillaringUp, pillared: !!b.isPillaringUp,
  climbing: performance.now() < (b.pillarPursuitUntil || 0),
  perchTimer: Math.round((b.perchedEscapeTimer || 0) * 100) / 100,
  pathLen: b.path ? b.path.length : 0, bridging: !!b.bridging,
  target: b.targetEnemy ? b.targetEnemy.name : null
}));
window.vbwDebug = {
  get player() { return player; },
  get bots() { return bots; },
  get remotes() { return remotePlayers; },
  get mobs() { return mobs; },
  get brain() { return botBrain; },
  get motor() { return botMotor; },
  get pathfinder() { return voxelPathfinder; },
  get teams() { return TEAMS; },
  get bedBroken() { return teamBedBroken; },
  /* Console-only helpers used while tuning bot navigation and the spectator
     camera. They are plain wrappers so nothing in the game depends on them. */
  setBlock: (x, y, z, id) => setBlock(x, y, z, id),
  damageMob: (index, amount) => {
    const m = mobs[index | 0];
    return m ? damageMob(m, amount == null ? 10 : amount, 'Debug', null, NET.myId) : false;
  },
  /* Test hooks for item use: put an item in the held slot and fire the same
     right-click pipeline the mouse uses. */
  holdItem: (id, count) => {
    if (!ITEMS[id]) return false;
    addItem(id, count || 1);
    let idx = -1;
    for (let i = 0; i < 9; i++) if (inv[i] && inv[i].id === id) { idx = i; break; }
    if (idx < 0) for (let i = 9; i < 36; i++) if (inv[i] && inv[i].id === id) { const tmp = inv[0]; inv[0] = inv[i]; inv[i] = tmp; idx = 0; break; }
    if (idx < 0) return false;
    selectedSlot = idx; updateUI();
    return true;
  },
  rightClick: () => handleRightClick(),
  upgrade: (team, key, lvl) => {
    const t = team || PLAYER_TEAM.name;
    applyTeamUpgrade(t, key, lvl == null ? 1 : lvl);
    return teamUpgrades[t];
  },
  openUpgrade: () => openUpgradeShop(),
  getBlock: (x, y, z) => getBlock(x, y, z),
  isProtected: (x, y, z) => mapProtected.has(wk(x | 0, y | 0, z | 0)),
  isMineable: (x, y, z, botName) => {
    const b = bots.find(v => v.name === botName) || bots[0];
    return b ? botIsPlayerPlacedBlock(b, x | 0, y | 0, z | 0, getBlock(x | 0, y | 0, z | 0)) : null;
  },
  teleport: (x, y, z) => {
    player.pos.set(x, y, z);
    player.vel.set(0, 0, 0);
    player.onGround = false;
  },
  botsAt: () => bots.map(b => ({
    name: b.name, state: b.state,
    x: Math.round(b.pos.x * 100) / 100,
    y: Math.round(b.pos.y * 100) / 100,
    z: Math.round(b.pos.z * 100) / 100,
    onGround: !!b.onGround, pillar: !!b.isPillaringUp,
    climbing: performance.now() < (b.pillarPursuitUntil || 0),
    blocks: b.blockCount, pursuitCd: Math.round((b.pursuitCooldown || 0) * 100) / 100,
    target: b.targetEnemy ? b.targetEnemy.name : null,
    log: b._pillarLog || []
  })),
  botGoal: (name) => {
    const b = bots.find(x => x.name === name) || bots[0];
    if (!b) return null;
    const g = botBrain.getStateGoalPosition(b);
    return g ? { x: g.x, y: g.y, z: g.z } : null;
  },
  /* Read-only dump of the last bridge-placement evaluation for a bot. */
  bridgeDiag: (name) => {
    const b = bots.find(x => x.name === name) || bots[0];
    if (!b || !b._lastBridge) return null;
    return JSON.parse(JSON.stringify(b._lastBridge));
  },
  gens: () => generators.map(g => ({ type: g.type, x: g.pos.x, y: g.pos.y, z: g.pos.z })),
  /* Live shop affordability for one bot, next to its cached `_lastEval`.
     Comparing the two tells a stuck-camp report apart from a stale snapshot. */
  botCanShop: (name) => {
    const b = bots.find(x => x.name === name) || bots[0];
    if (!b) return null;
    return { canShop: botCanAffordShop(b), shopCooldown: b.shopCooldown, blocks: b.blockCount, iron: b.res.iron_ingot, gold: b.res.gold_ingot, swordIdx: b.swordIdx, armorIdx: b.armorIdx, bridging: !!b.bridging, nearHome: b.isNearOwnBase(), state: b.state };
  },
  /* Fast-forward the simulation for automated testing. The embedded browser
     throttles rAF hard, so real-time checks of multi-second bot behaviour are
     impractical; this is a console-only helper. */
  simulate: (seconds, step) => {
    const s = Math.max(0.001, Math.min(step || 1 / 60, 0.05));
    let left = Math.max(0, Math.min(seconds || 0, 180));
    let n = 0;
    while (left > 0.0001) {
      const d = Math.min(s, left);
      stepWorld(d, performance.now());
      left -= d;
      n++;
    }
    return n;
  },
  /* Spectator / chat hooks for automated checks. */
  command: (raw) => runChatCommand(String(raw || '').startsWith('/') ? String(raw) : '/' + String(raw || '')),
  hurt: (amount) => damagePlayer(amount == null ? 1000 : amount, 'Debug', true, [0, 0, 0]),
  spectator: () => ({
    on: !!player.spectator, mode: player.spectatorMode,
    indefinite: !!player.spectatorIndefinite,
    target: player.spectatorTargetId,
    camera: [Math.round(camera.position.x * 100) / 100, Math.round(camera.position.y * 100) / 100, Math.round(camera.position.z * 100) / 100],
    hud: (() => { const el = document.getElementById('spectateHud'); return el ? el.className : ''; })()
  }),
  cycleSpectator: (dir) => cycleSpectatorMode(dir || 1),
  arm: () => ({
    visible: armGroup.visible,
    offhand: offhandGroup.visible,
    hasArm: !!(fpArm && fpArm.parent === armGroup),
    armKey: fpArmKey,
    item: currentItemKey
  }),
  /* Read-only view state used to check the F5 perspectives and the inventory
     portrait without a screenshot round-trip. */
  view: () => ({
    mode: camMode,
    pos: [camera.position.x, camera.position.y, camera.position.z].map(v => Math.round(v * 100) / 100),
    rot: [camera.rotation.x, camera.rotation.y, camera.rotation.z].map(v => Math.round(v * 1000) / 1000),
    boom: Math.round(camBoomDist * 100) / 100,
    modelVisible: playerModel.visible,
    armVisible: armGroup.visible
  }),
  preview: () => ({
    open: invOpen,
    yaw: Math.round(invPreviewModel.rotation.y * 1000) / 1000,
    lean: Math.round(invPreviewModel.rotation.z * 1000) / 1000,
    headY: invPreviewHead ? Math.round(invPreviewHead.rotation.y * 1000) / 1000 : null,
    headX: invPreviewHead ? Math.round(invPreviewHead.rotation.x * 1000) / 1000 : null
  }),
  /* Bow-draw alignment: how far the string tip is from the pulling hand (0 is
     perfect) and how deep the string is pulled from its rest line. */
  bowDiag: () => {
    const held = playerModel.userData.heldItemMesh;
    const s = held && held.userData.bowString;
    if (!s) return { bow: false };
    held.updateWorldMatrix(true, false);
    const parts = playerModel.userData.parts;
    const drawArm = player.bowHand === 'off' ? parts.armR : parts.armL;
    drawArm.updateWorldMatrix(true, false);
    const hand = new THREE.Vector3(0, -0.72, 0); drawArm.localToWorld(hand);
    const nock = s.nock.clone(); held.localToWorld(nock);
    const rest = s.top.clone().add(s.bottom).multiplyScalar(0.5); held.localToWorld(rest);
    /* First-person bow, if one is held: where its string side (+X), top limb
       (+Y) and shooting axis (-X) point in camera space. */
    let fp = null;
    if (currentItemMesh && currentItemMesh.userData.bowString) {
      currentItemMesh.updateWorldMatrix(true, false);
      const q = currentItemMesh.getWorldQuaternion(new THREE.Quaternion());
      const dir = (v) => v.applyQuaternion(q).toArray().map(n => Math.round(n * 100) / 100);
      /* Screen (NDC) position of the first-person limb tips and nock, to
         compare with a screenshot: +x right, +y up, both -1..1. */
      const s2 = currentItemMesh.userData.bowString;
      const ndc = (v) => { const w = v.clone(); currentItemMesh.localToWorld(w); w.project(camera); return [Math.round(w.x * 100) / 100, Math.round(w.y * 100) / 100]; };
      fp = {
        stringSide: dir(new THREE.Vector3(1, 0, 0)), topLimb: dir(new THREE.Vector3(0, 1, 0)), shoot: dir(new THREE.Vector3(-1, 0, 0)),
        topNdc: ndc(s2.top), nockNdc: ndc(s2.nock), bottomNdc: ndc(s2.bottom)
      };
    }
    return {
      bow: true, charging: !!player.bowCharging, charge: Math.round((player.bowCharge || 0) * 100) / 100,
      nockToHand: Math.round(nock.distanceTo(hand) * 1000) / 1000,
      pullDepth: Math.round(nock.distanceTo(rest) * 1000) / 1000,
      arrowVisible: !!(s.arrow && s.arrow.visible), fp
    };
  }
};
