/* ============================================================================
   PVP ARENA
   A medium, walled, 4-team arena. Four team pads sit on the cardinals, a raised
   dais anchors the middle and the cover is built with exact 4-fold symmetry.
   There are no beds and no generators: every fighter gets the same kit, so the
   only objective is the kill target.
   ========================================================================== */
const ARENA_RADIUS = 34;
const ARENA_WALL_R = 33;
const ARENA_WALL_H = 8;
function arenaRot(x, z, q) {
  if (q === 1) return [z, -x];
  if (q === 2) return [-x, -z];
  if (q === 3) return [-z, x];
  return [x, z];
}
function generateArena() {
  const Y = BASE_Y;
  const setA = (x, y, z, id) => { if (y < 0 || y >= WORLD_H) return; setBlock(x, y, z, id); };

  /* Floor: stone with cobble patches, a quartz cross and two guide rings. */
  for (let x = -ARENA_RADIUS; x <= ARENA_RADIUS; x++) {
    for (let z = -ARENA_RADIUS; z <= ARENA_RADIUS; z++) {
      const d = Math.hypot(x, z);
      if (d > ARENA_RADIUS + 0.4) continue;
      let top = lhHash2(x * 7 + 11, z * 5 - 3) > 0.84 ? 4 : 3;
      if (Math.abs(x) <= 1 || Math.abs(z) <= 1) top = 40;
      if (Math.abs(d - 26) < 0.6) top = 40;
      if (Math.abs(d - 19) < 0.6) top = 38;
      setA(x, Y, z, top);
      setA(x, Y - 1, z, 3);
      setA(x, Y - 2, z, 4);
    }
  }

  /* Tapered underside so the arena reads as a floating island. */
  for (let step = 1; step <= 4; step++) {
    const r = ARENA_RADIUS - step * 5;
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      if (Math.hypot(x, z) > r + 0.4) continue;
      setA(x, Y - 2 - step, z, step % 2 ? 4 : 3);
    }
  }

  /* Wall: two blocks thick, quartz bands, crenellated top. */
  for (let x = -ARENA_RADIUS; x <= ARENA_RADIUS; x++) {
    for (let z = -ARENA_RADIUS; z <= ARENA_RADIUS; z++) {
      const d = Math.hypot(x, z);
      if (d < ARENA_WALL_R - 0.5 || d > ARENA_RADIUS + 0.4) continue;
      for (let h = 1; h <= ARENA_WALL_H; h++) setA(x, Y + h, z, (h === 3 || h === 6) ? 40 : 38);
      if (((x + z) & 1) === 0) setA(x, Y + ARENA_WALL_H + 1, z, 38);
    }
  }

  /* Central dais and beacon column. */
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    const d = Math.hypot(x, z);
    if (d > 7) continue;
    setA(x, Y + 1, z, d > 6.2 ? 38 : 40);
  }
  for (let h = 2; h <= 6; h++) setA(0, Y + h, 0, 40);
  setA(0, Y + 7, 0, 20);
  setA(0, Y + 8, 0, 43);

  /* 4-fold cover: an L wall on each diagonal and a lit pillar near each pad. */
  for (let q = 0; q < 4; q++) {
    for (let i = -2; i <= 2; i++) {
      const [wx, wz] = arenaRot(13, 10 + i, q);
      for (let h = 1; h <= 3; h++) setA(wx, Y + h, wz, h === 3 ? 40 : 38);
    }
    for (let i = 0; i <= 2; i++) {
      const [wx, wz] = arenaRot(13 + i, 8, q);
      for (let h = 1; h <= 3; h++) setA(wx, Y + h, wz, h === 3 ? 40 : 38);
    }
    const [px, pz] = arenaRot(22, 22, q);
    for (let h = 1; h <= 5; h++) setA(px, Y + h, pz, h === 5 ? 20 : 38);
    setA(px, Y + 6, pz, 43);
  }

  /* Team pads on the cardinals; q matches the TEAMS order so Red is +Z. */
  TEAMS.forEach((team, q) => {
    const [sx, sz] = arenaRot(0, 27, q);
    for (let ox = -3; ox <= 3; ox++) for (let oz = -3; oz <= 3; oz++) {
      const [wx, wz] = arenaRot(ox, 27 + oz, q);
      const edge = Math.max(Math.abs(ox), Math.abs(oz)) === 3;
      setA(wx, Y + 1, wz, edge ? 40 : team.wool);
    }
    for (let ox = -4; ox <= 4; ox++) {
      const [wx, wz] = arenaRot(ox, 31, q);
      for (let h = 1; h <= 3; h++) setA(wx, Y + h, wz, h === 3 ? team.wool : 38);
    }
    for (const ox of [-4, 4]) {
      const [wx, wz] = arenaRot(ox, 23, q);
      setA(wx, Y + 1, wz, 38); setA(wx, Y + 2, wz, 38); setA(wx, Y + 3, wz, 20);
    }
    team.x = sx; team.z = sz;
    team.spawnX = sx + 0.5; team.spawnZ = sz + 0.5;
    team.bedPos = null; team.shopPos = null; team.upgradePos = null;
  });
}

function generateWorld() {
  /* Map generators mutate the shared team records; restore the built-in layout
     before each build so switching maps cannot leak anchors. */
  for (let i = 0; i < TEAMS.length; i++) { TEAMS[i].x = TEAM_DEFAULTS[i].x; TEAMS[i].z = TEAM_DEFAULTS[i].z; }
  if (gameMode === 'pvp') generateArena();
  else if (currentMapKey === 'lighthouse') generateLighthouse();
  else if (currentMapKey === 'jungle') generateJungle();
  else if (currentMapKey === 'desert') generateDesert();
  else if (currentMapKey === 'winter') generateWinter();
  else generateStandard();
}
function clearWorld() {
  for (const [key, mesh] of chunkMeshes) { scene.remove(mesh); mesh.geometry.dispose(); }
  chunkMeshes.clear();
  for (const [key, mesh] of bedMeshes) { scene.remove(mesh); }
  bedMeshes.clear();
  for (const [key, mesh] of chestMeshes) { scene.remove(mesh); mesh.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
  chestMeshes.clear();
  clearChestState();
  for (const gen of generators) { if (gen.labelEl && gen.labelEl.parentNode) gen.labelEl.parentNode.removeChild(gen.labelEl); }
  generators = [];
  world = new Map();
  lightEmitters.clear();
  mapProtected.clear();
  dirty.clear();
  blockHistory.clear(); pendingBlockChanges.clear();
  if (blockFlushTimer) { clearTimeout(blockFlushTimer); blockFlushTimer = 0; }
  _worldDiffSentAt.clear();
  for (const t of TEAMS) teamBedBroken[t.name] = false;
  for (const t of TEAMS) teamUpgrades[t.name] = { sharpness: 0, protection: 0, haste: 0 };
  for (let i = 0; i < TEAMS.length; i++) { TEAMS[i].x = TEAM_DEFAULTS[i].x; TEAMS[i].z = TEAM_DEFAULTS[i].z; }
  if (typeof droppedItems !== 'undefined') { for (const d of droppedItems) d.remove(); droppedItems.length = 0; }
  if (typeof throwables !== 'undefined') { for (const t of throwables) t.remove(); throwables.length = 0; }
  if (typeof primedTNTs !== 'undefined') { for (const t of primedTNTs) { scene.remove(t.mesh); t.mesh.geometry.dispose(); } primedTNTs.length = 0; }
}
function buildInitialWorld() {
  /* Everything generated here is part of the map shell: mark it protected so
     only player/bot placed blocks can ever be mined. */
  _protectingMap = true;
  resetWorldRng();
  generateWorld();
  for (const gen of generators) {
    const el = document.createElement('div');
    el.className = 'gen-label ' + gen.type;
    el.textContent = gen.type.toUpperCase();
    document.body.appendChild(el);
    gen.labelEl = el; gen._lastText = ''; gen._lastX = -1; gen._lastY = -1;
  }
  /* The Lighthouse map reaches x/z ±103 (chunk -7..6); the standard maps stay
     inside ±96, so only widen the initial build for the large map. */
  const rc = currentMapKey === 'lighthouse' ? 7 : 6;
  for (let cx = -rc; cx < rc; cx++) for (let cz = -rc; cz < rc; cz++) buildChunk(cx, cz);
  _protectingMap = false;
}
buildInitialWorld();

