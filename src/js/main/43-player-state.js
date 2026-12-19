/* ============================================================================
   11. PLAYER STATE & INPUT
   ========================================================================== */
const player = {
  pos: new THREE.Vector3(TEAMS[0].x, BASE_Y + 2, TEAMS[0].z), vel: new THREE.Vector3(),
  yaw: 0, pitch: 0, height: 1.8, onGround: false, sneak: false, sprint: false,
  health: 20, maxHealth: 20, armorTier: 0,
  armor: { helmet: null, chest: null, legs: null, boots: null },
  absorption: 0, absorptionTimer: 0, regenTimer: 0, regenTick: 0,
  eating: false, eatProgress: 0, eatingHand: 'main', eliminated: false,
  attackStrengthTicker: 999, attackCooldownMax: 1.0,
  /* --- 1.9+ combat state, all advanced on the fixed 20 TPS tick --- */
  ticksSinceLastSwing: 999, attackTicksMax: 12.5,
  hurtTicks: 0, lastHurt: 0,
  offhand: null,                 // off-hand item id (a second item slot; F swaps)
  offhandCount: 0,               // stack size held in the off-hand
  invulnerableTime: 0,
  /* Wall-clock deadlines instead of dt-decayed counters: a tab that stops
     ticking (background throttle, freeze, hitch) must never keep stale
     invulnerability, otherwise hiding the tab becomes a free damage shield. */
  invulnerableUntil: 0, spawnProtectUntil: 0,
  fallDistance: 0, respawnCooldown: 0, respawning: false, lastDamageSource: null, lastDamageTime: 0, hurtTime: 0,
  bowCharging: false, bowCharge: 0, bowHand: 'main', effects: { speed: 0, jump: 0, invis: 0, slowness: 0, blindness: 0, fatigue: 0, trapImmune: 0 },
  spectator: false,
  spectatorPos: new THREE.Vector3(), spectatorYaw: 0, spectatorPitch: 0,
  /* Inspection camera: 'free' flies, 'third' orbits behind a target. F5
     cycles them while spectating. */
  spectatorMode: 'free', spectatorTargetId: null, spectatorIndefinite: false,
  spawnProtection: 0,
  knockbackTime: 0,
  noFallDamageUntil: 0,
  lastAttackGameTime: 0,
  /* --- Hypixel 1.8.9 PvP feel state ------------------------------------- */
  sprintResetReady: false,      // next hit gets 1.45x horizontal knockback
  swordBlocking: false,         // RMB held with a sword (defensive viewmodel)
  hurtTimer: 0,                 // 0.5 s melee invulnerability / red flash
  damageTiltTimer: 0,           // directional camera damage tilt
  damageTiltSign: 0,
  bowFovSnap: false,            // snap FOV back the frame the bow is released
  _prevSprint: false
};
let maxFallY = player.pos.y;
let playerTimeSinceDamage = 0;
let playerRegenAccum = 0;
const _eyePos = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
function getEyePos() { return _eyePos.set(player.pos.x, player.pos.y + player.height - 0.18, player.pos.z); }
/* Scratch Euler: getLookDir runs several times per frame (camera, arm, sweep,
   glint) and the old version allocated a fresh Euler each call. */
const _lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
function getLookDir() { return _lookDir.set(0, 0, -1).applyEuler(_lookEuler.set(player.pitch, player.yaw, 0, 'YXZ')); }

function applyKnockbackImpulse(vx, vy, vz, duration) {
  player.vel.x = vx;
  player.vel.z = vz;
  player.vel.y = Math.max(player.vel.y, Math.min(vy, 9.5));
  player.knockbackTime = duration || 0.40;
  player.onGround = false;
  player.noFallDamageUntil = performance.now() + 3500;
  maxFallY = player.pos.y;
  player.fallDistance = 0;
}

/* Gentle AABB-aware separation so players/bots cannot stand inside each other.
   The push is intentionally soft: it resolves overlap without launching anyone
   or overriding knockback. */
function separateEntityPair(a, b) {
  if (!a || !b || a === b) return;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= PVP_FEEL.separationRadius || dist < 1e-5) return;
  const aTop = a.pos.y + (a.height || 1.8), bTop = b.pos.y + (b.height || 1.8);
  if (a.pos.y >= bTop || b.pos.y >= aTop) return;
  const push = (PVP_FEEL.separationRadius - dist) * 0.5;
  const nx = dx / dist, nz = dz / dist;
  a.pos.x -= nx * push; a.pos.z -= nz * push;
  b.pos.x += nx * push; b.pos.z += nz * push;
  /* Interpolated network players lerp back toward targetPos every frame, so the
     same offset has to be applied there or the separation would be undone. */
  if (b.targetPos) { b.targetPos.x += nx * push; b.targetPos.z += nz * push; }
  if (a.targetPos) { a.targetPos.x -= nx * push; a.targetPos.z -= nz * push; }
  if (a.vel) { a.vel.x -= nx * push * 2.2; a.vel.z -= nz * push * 2.2; }
  if (b.vel) { b.vel.x += nx * push * 2.2; b.vel.z += nz * push * 2.2; }
}
function applySoftEntitySeparation() {
  if ((!NET.started && !NET.inLobby) || player.eliminated || player.spectator || player.respawnCooldown > 0) return;
  for (let i = 0; i < remotePlayers.length; i++) {
    const rp = remotePlayers[i];
    if (!rp || !rp.alive || rp.eliminated || rp.respawning) continue;
    separateEntityPair(player, rp);
  }
  if (typeof bots !== 'undefined' && bots.length > 1) {
    for (let i = 0; i < bots.length; i++) {
      if (!bots[i] || !bots[i].alive || bots[i].eliminated) continue;
      for (let j = i + 1; j < bots.length; j++) {
        if (!bots[j] || !bots[j].alive || bots[j].eliminated) continue;
        separateEntityPair(bots[i], bots[j]);
      }
    }
  }
}

