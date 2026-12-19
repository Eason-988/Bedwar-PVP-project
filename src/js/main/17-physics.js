/* ============================================================================
   8. PHYSICS HELPERS
   ========================================================================== */
function isLadderBlock(id) { return id && BLOCKS[id] && BLOCKS[id].ladder; }
/* Water is a liquid without a fluid system: players and mobs move through it,
   it never blocks movement or support checks, and raycasts ignore it so you
   can still target the floor under a pool. */
function isLiquidBlock(id) { return id && BLOCKS[id] && BLOCKS[id].liquid; }
function isLiquidAt(x, y, z) { return isLiquidBlock(getBlock(Math.floor(x), Math.floor(y), Math.floor(z))); }
function isInLiquid(pos, height) {
  const h = height || 1.6;
  for (let dy = 0.15; dy <= h; dy += 0.45) if (isLiquidAt(pos.x, pos.y + dy, pos.z)) return true;
  return false;
}
function isInLadderBlock(pos) { const x = Math.floor(pos.x), z = Math.floor(pos.z); const y1 = Math.floor(pos.y + 0.1); const y2 = Math.floor(pos.y + 1.6); for (let y = y1; y <= y2; y++) if (isLadderBlock(getBlock(x, y, z))) return true; return false; }
function isOnSlippery(pos) {
  const r = 0.3, E = 1e-4;
  const by = Math.floor(pos.y - 0.02);
  for (let x = Math.floor(pos.x - r + E); x <= Math.floor(pos.x + r - E); x++)
    for (let z = Math.floor(pos.z - r + E); z <= Math.floor(pos.z + r - E); z++) {
      const id = getBlock(x, by, z);
      if (id && BLOCKS[id] && BLOCKS[id].slippery) return true;
    }
  return false;
}
function resolveAxisFor(e, axis, delta) {
  const p = e.pos, r = 0.3, h = e.height, E = 1e-4;
  const minX = Math.floor(p.x - r + E), maxX = Math.floor(p.x + r - E);
  const minY = Math.floor(p.y + E), maxY = Math.floor(p.y + h - E);
  const minZ = Math.floor(p.z - r + E), maxZ = Math.floor(p.z + r - E);
  let push = 0;
  for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) {
    const id = getBlock(x, y, z); if (!id) continue;
    if (isLadderBlock(id) || isLiquidBlock(id)) continue;
    if (axis === 0) { if (delta > 0) push = Math.min(push, (x - r) - p.x); else push = Math.max(push, (x + 1 + r) - p.x); }
    else if (axis === 1) { if (delta > 0) push = Math.min(push, (y - h) - p.y); else push = Math.max(push, (y + 1) - p.y); }
    else { if (delta > 0) push = Math.min(push, (z - r) - p.z); else push = Math.max(push, (z + 1 + r) - p.z); }
  }
  if (push !== 0) {
    if (axis === 0) { p.x += push; e.vel.x = 0; }
    else if (axis === 1) { p.y += push; e.vel.y = 0; if (delta < 0) e.onGround = true; }
    else { p.z += push; e.vel.z = 0; }
  }
}
function checkGroundFor(e) {
  const p = e.pos, r = 0.3, E = 1e-4;
  const by = Math.floor(p.y - 0.02);
  for (let x = Math.floor(p.x - r + E); x <= Math.floor(p.x + r - E); x++)
    for (let z = Math.floor(p.z - r + E); z <= Math.floor(p.z + r - E); z++) {
      const id = getBlock(x, by, z); if (id && !isLadderBlock(id) && !isLiquidBlock(id)) return true;
    }
  return false;
}
function hasSupportAt(x, y, z) {
  const r = 0.3, E = 1e-4;
  const by = Math.floor(y - 0.05);
  for (let bx = Math.floor(x - r + E); bx <= Math.floor(x + r - E); bx++)
    for (let bz = Math.floor(z - r + E); bz <= Math.floor(z + r - E); bz++) {
      const id = getBlock(bx, by, bz); if (id && !isLadderBlock(id) && !isLiquidBlock(id)) return true;
    }
  return false;
}
function blockedAt(x, y, z, h) {
  const r = 0.3, E = 1e-4;
  for (let bx = Math.floor(x - r + E); bx <= Math.floor(x + r - E); bx++)
    for (let by = Math.floor(y + E); by <= Math.floor(y + h - E); by++)
      for (let bz = Math.floor(z - r + E); bz <= Math.floor(z + r - E); bz++) {
        const id = getBlock(bx, by, bz); if (id && !isLadderBlock(id) && !isLiquidBlock(id)) return true;
      }
  return false;
}
const TERMINAL_VELOCITY = 78.4;

