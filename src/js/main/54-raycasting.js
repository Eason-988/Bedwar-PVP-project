/* ============================================================================
   16. RAYCASTING
   ========================================================================== */
function rayBoxIntersect(origin, dir, mn, mx) {
  let tmin = -Infinity, tmax = Infinity, axis = -1, sign = 1;
  const o = [origin.x, origin.y, origin.z]; const d = [dir.x, dir.y, dir.z];
  const mnA = [mn.x, mn.y, mn.z]; const mxA = [mx.x, mx.y, mx.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) { if (o[i] < mnA[i] || o[i] > mxA[i]) return null; }
    else { let t1 = (mnA[i] - o[i]) / d[i]; let t2 = (mxA[i] - o[i]) / d[i]; let s = -1; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; } if (t1 > tmin) { tmin = t1; axis = i; sign = s; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
  }
  if (tmin < 0) return null;
  const face = [0, 0, 0]; face[axis] = sign;
  return { t: tmin, face };
}
function standardRaycast(origin, dir, maxD) {
  let ix = Math.floor(origin.x), iy = Math.floor(origin.y), iz = Math.floor(origin.z);
  const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
  const tdx = sx !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const tdy = sy !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const tdz = sz !== 0 ? Math.abs(1 / dir.z) : Infinity;
  let tmx = sx !== 0 ? (sx > 0 ? (ix + 1 - origin.x) : (origin.x - ix)) * tdx : Infinity;
  let tmy = sy !== 0 ? (sy > 0 ? (iy + 1 - origin.y) : (origin.y - iy)) * tdy : Infinity;
  let tmz = sz !== 0 ? (sz > 0 ? (iz + 1 - origin.z) : (origin.z - iz)) * tdz : Infinity;
  let face = [0, 0, 0]; let t = 0;
  for (let i = 0; i < 256; i++) {
    const id = getBlock(ix, iy, iz);
    const idef = id ? BLOCKS[id] : null;
    /* Beds are entity meshes (their own ray test) and water is a liquid you
       should be able to aim through, like air. */
    if (id && !(idef && (idef.bed || idef.liquid))) return { x: ix, y: iy, z: iz, id, face, t };
    if (tmx < tmy && tmx < tmz) { if (tmx > maxD) return null; t = tmx; ix += sx; tmx += tdx; face = [-sx, 0, 0]; }
    else if (tmy < tmz) { if (tmy > maxD) return null; t = tmy; iy += sy; tmy += tdy; face = [0, -sy, 0]; }
    else { if (tmz > maxD) return null; t = tmz; iz += sz; tmz += tdz; face = [0, 0, -sz]; }
  }
  return null;
}
function raycast(origin, dir, maxD) {
  let bestBed = null;
  const o = _v3a.set(origin.x, origin.y, origin.z);
  for (const [key] of bedMeshes) {
    const [bx, by, bz] = key.split(',').map(Number);
    const hit = rayBoxIntersect(o, dir, _v3b.set(bx, by, bz), _v3c.set(bx + 1, by + 0.72, bz + 2));
    if (hit && hit.t < maxD) { if (!bestBed || hit.t < bestBed.t) bestBed = { x: bx, y: by, z: bz, id: getBlock(bx, by, bz), face: hit.face, t: hit.t, isBed: true }; }
  }
  const limit = bestBed ? bestBed.t : maxD;
  const blockHit = standardRaycast(o, dir, limit);
  if (blockHit) return blockHit;
  return bestBed;
}
/* Two deliberate reaches, both measured along the same eye ray: blocks use
   the build/mine reach, entities use vanilla's shorter melee reach. Keeping
   them as one pair of named constants (instead of a literal 5 and an
   unrelated 3) means the crosshair always compares hits in the same units. */
const INTERACT_REACH = 5.0;
const ENTITY_REACH = 3.0;
const ENTITY_HIT_INFLATE = 0.1;
const _entMin = new THREE.Vector3();
const _entMax = new THREE.Vector3();
function getEntityRayHit(origin, dir, maxD) {
  let best = null, bestT = maxD;
  for (const rp of remotePlayers) {
    /* Dead, respawning or hidden models are not hittable: the nametag code
       already treats them as gone, so the hitbox must agree. */
    if (!rp || !rp.alive || rp.respawning || rp.eliminated) continue;
    if (typeof rp.health === 'number' && rp.health <= 0) continue;
    if (rp.model && !rp.model.visible) continue;
    /* Bed Wars is friendly-fire free, so teammates are not melee/bow targets.
       The lounge is exempt: hitting friends there is harmless particle play. */
    if (!NET.inLobby && rp.teamName === PLAYER_TEAM.name) continue;
    const r = 0.3 + ENTITY_HIT_INFLATE;
    _entMin.set(rp.renderPos.x - r, rp.renderPos.y - ENTITY_HIT_INFLATE, rp.renderPos.z - r);
    _entMax.set(rp.renderPos.x + r, rp.renderPos.y + rp.height + ENTITY_HIT_INFLATE, rp.renderPos.z + r);
    const hit = rayBoxIntersect(origin, dir, _entMin, _entMax);
    if (!hit || hit.t >= bestT) continue;
    /* The box can poke around a corner; the crosshair must not target what
       the attacker cannot actually see. */
    if (typeof tagLineOfSight === 'function' && !tagLineOfSight(origin, { x: rp.renderPos.x, y: rp.renderPos.y + rp.height * 0.62, z: rp.renderPos.z })) continue;
    bestT = hit.t; best = { entity: rp, isPlayer: false, t: hit.t };
  }
  /* The lounge Match Master is a static entity that can be right-clicked. */
  if (typeof lobbyNpc !== 'undefined' && lobbyNpc && lobbyNpc.model && NET.inLobby) {
    const r = 0.5 + ENTITY_HIT_INFLATE;
    _entMin.set(lobbyNpc.pos.x - r, lobbyNpc.pos.y - ENTITY_HIT_INFLATE, lobbyNpc.pos.z - r);
    _entMax.set(lobbyNpc.pos.x + r, lobbyNpc.pos.y + lobbyNpc.height + ENTITY_HIT_INFLATE, lobbyNpc.pos.z + r);
    const hit = rayBoxIntersect(origin, dir, _entMin, _entMax);
    if (hit && hit.t < bestT) { bestT = hit.t; best = { entity: lobbyNpc, isPlayer: false, t: hit.t }; }
  }
  return best;
}
function getCrosshairTarget() {
  const eye = getEyePos(); const dir = getLookDir();
  const blockHit = raycast(eye, dir, INTERACT_REACH);
  const entityHit = getEntityRayHit(eye, dir, ENTITY_REACH);
  if (entityHit && (!blockHit || entityHit.t < blockHit.t)) return { entity: entityHit, block: null };
  return { entity: null, block: blockHit };
}
function breakTime(blockId, item, teamName) {
  const def = BLOCKS[blockId]; if (!def) return 1;
  if (def.unbreakable) return 1e9;
  let speed = 1;
  const tool = item && item.tool;
  if (tool && tool === def.tool) speed = TOOL_SPEED[item.material] || 1;
  else if (tool === 'sword' && (def.tool === 'shears')) speed = 1.6;
  else if (tool === 'shears' && (def.tool === 'shears')) speed = 15;
  const canHarvest = !def.need || tool === def.tool;
  const h = def.hard;
  let t = Math.max(0.05, (canHarvest ? h * 1.5 : h * 5) / speed);
  const tname = teamName || PLAYER_TEAM.name;
  const haste = (teamUpgrades[tname] && teamUpgrades[tname].haste) || 0;
  if (haste > 0) t *= (1 - 0.2 * haste);
  return Math.max(0.04, t);
}

