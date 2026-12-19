/* ============================================================================
   25. GENERATORS  (nearest-player authority)
   ========================================================================== */
const tempV = new THREE.Vector3();
/* Team upgrades that touch the base economy. Iron Forge speeds up a team's
   own iron/gold generators; Heal Pool regenerates the local player near their
   base island. Both keys are normalised by 65-shop-upgrade-match.js. */
function genOwnerTeam(gen) {
  let best = null, bestD = 18;
  for (const t of TEAMS) { const d = Math.hypot(gen.pos.x - t.x, gen.pos.z - t.z); if (d < bestD) { bestD = d; best = t; } }
  return best;
}
function forgeSpeedMultiplier(gen) {
  const owner = genOwnerTeam(gen);
  const lvl = (owner && teamUpgrades[owner.name] && teamUpgrades[owner.name].ironForge) || 0;
  return lvl > 0 ? 1 + lvl * 0.5 : 1;
}
let healPoolAccum = 0;
function updateHealPool(dt) {
  const tu = teamUpgrades[PLAYER_TEAM.name];
  const lvl = (tu && tu.healPool) || 0;
  if (lvl <= 0 || player.eliminated || player.spectator || player.respawnCooldown > 0) { healPoolAccum = 0; return; }
  const d = Math.hypot(player.pos.x - PLAYER_TEAM.x, player.pos.z - PLAYER_TEAM.z);
  if (d >= 14 || player.health >= player.maxHealth) { healPoolAccum = 0; return; }
  healPoolAccum += dt;
  if (healPoolAccum >= 1.5) { healPoolAccum -= 1.5; player.health = Math.min(player.maxHealth, player.health + 1); updateHealthBar(); }
}
function nearestPlayerIdToGen(gen, maxD) {
  const me = NET.myId || 'local';
  /* Allocation-free nearest-player search: this runs for every generator on
     every frame, and the old version built a fresh candidate array each call. */
  let best = null, bestD = maxD;
  if (!player.eliminated && !player.spectator) {
    const d = Math.hypot(gen.pos.x - player.pos.x, gen.pos.z - player.pos.z);
    if (d < bestD) { best = me; bestD = d; }
  }
  for (const rp of remotePlayers) {
    if (!rp.alive) continue;
    const d = Math.hypot(gen.pos.x - rp.renderPos.x, gen.pos.z - rp.renderPos.z);
    if (!best) { if (d < bestD) { best = rp.id; bestD = d; } continue; }
    if (d < bestD - 0.001) { best = rp.id; bestD = d; }
    else if (Math.abs(d - bestD) <= 0.001 && rp.id < best) { best = rp.id; bestD = d; }
  }
  return best;
}
function updateGenerators(dt) {
  if (matchStarting) return;
  updateHealPool(dt);
  const myId = NET.myId || 'local';
  for (let gi = 0; gi < generators.length; gi++) {
    const gen = generators[gi];
    const forgeMult = (gen.type === 'iron' || gen.type === 'gold') ? forgeSpeedMultiplier(gen) : 1;
    gen.cooldown = Math.max(0, gen.cooldown - dt * forgeMult);
    if (gen.cooldown <= 0) { if (gen.accumulated < gen.maxAccum) { gen.accumulated++; gen.cooldown = gen.max; } }
    let authorityId = nearestPlayerIdToGen(gen, 3.5);
    /* Bots never run this branch themselves; on the host they are simulated
       locally, so the host has to take over drop creation for them. */
    if (authorityId && NET.mode === 'host' && bots.some(b => b.id === authorityId)) authorityId = myId;
    if (authorityId && gen.accumulated > 0 && authorityId === myId) {
      gen.dropDelay -= dt;
      if (gen.dropDelay <= 0) {
        gen.dropDelay = 0.2;
        gen.accumulated = Math.max(0, gen.accumulated - 1);
        let itemId;
        if (gen.type === 'iron') itemId = 'iron_ingot';
        else if (gen.type === 'gold') itemId = 'gold_ingot';
        else if (gen.type === 'diamond') itemId = 'diamond';
        else if (gen.type === 'emerald') itemId = 'emerald';
        if (itemId) {
          if (player.pos.distanceTo(gen.pos) < 14) SFX.pop();
          const v = new THREE.Vector3((Math.random() - 0.5) * 1.5, 5.5, (Math.random() - 0.5) * 1.5);
          dropItemLocal(itemId, 1, gen.pos.x, gen.pos.y + 0.5, gen.pos.z, v, 0.4, gi);
        }
      }
    } else if (!authorityId) {
      gen.dropDelay = 0;
    }
    if (gen.labelEl) {
      tempV.copy(gen.pos); tempV.y += 1.6;
      const dist = camera.position.distanceTo(tempV);
      if (dist > 42) { gen.labelEl.style.display = 'none'; }
      else {
        tempV.project(camera);
        if (tempV.z > 1 || tempV.z < -1) gen.labelEl.style.display = 'none';
        else {
          gen.labelEl.style.display = 'block';
          /* Keep the floating label inside the viewport instead of letting it
             clip off the right edge (or slide under the sidebar). */
          const rx = clamp(Math.round((tempV.x * 0.5 + 0.5) * innerWidth), 72, innerWidth - 72);
          const ry = clamp(Math.round((-tempV.y * 0.5 + 0.5) * innerHeight), 34, innerHeight - 120);
          if (gen._lastX !== rx || gen._lastY !== ry) { gen.labelEl.style.left = rx + 'px'; gen.labelEl.style.top = ry + 'px'; gen._lastX = rx; gen._lastY = ry; }
          const t = gen.cooldown;
          const accumStr = gen.accumulated > 0 ? ` [${gen.accumulated}]` : '';
          const txt = t <= 0 ? 'READY' : t.toFixed(1) + 's';
          const tierStr = gen.tier > 1 ? ' ' + ['', 'I', 'II', 'III'][gen.tier] : '';
          const full = gen.type.toUpperCase() + tierStr + ' - ' + txt + accumStr;
          if (gen._lastText !== full) { gen.labelEl.textContent = full; gen._lastText = full; }
        }
      }
    }
  }
}

