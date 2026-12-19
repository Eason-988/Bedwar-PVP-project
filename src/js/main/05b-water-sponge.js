/* ============================================================================
   3b. WATER BUCKET & SPONGE  (static water, no fluid simulation)
   ----------------------------------------------------------------------------
   Water is an ordinary voxel with `liquid: true`: it has no collision, no
   raycast target and no pathfinding cost. The bucket flood-fills a small
   pocket of air with water blocks; the sponge removes every water block in a
   radius. Both are ordinary consumable items in the utility shop.
   ========================================================================== */
ITEMS['water_bucket'] = { id: 'water_bucket', name: 'Water Bucket', tile: T.water_bucket, stack: 1, kind: 'bucket' };
ITEMS['sponge'] = { id: 'sponge', name: 'Sponge', tile: T.sponge, stack: 4, kind: 'sponge' };

const WATER_POUR_MAX = 24;
const WATER_POUR_RADIUS = 3;
const WATER_POUR_DEPTH = 4;
const SPONGE_RADIUS = 6;

/* Bounded flood fill through air, preferring to fall. Only air (or existing
   water, which is traversed but not counted) becomes water, so a bucket can
   never overwrite a build or a bed. */
function pourWaterFrom(sx, sy, sz) {
  const queue = [[sx, sy, sz, 0]];
  const seen = new Set();
  let placed = 0;
  while (queue.length && placed < WATER_POUR_MAX) {
    const [x, y, z, depth] = queue.shift();
    if (Math.abs(x - sx) > WATER_POUR_RADIUS || Math.abs(z - sz) > WATER_POUR_RADIUS) continue;
    if (y > sy + 1 || y < sy - WATER_POUR_DEPTH) continue;
    const key = x + ',' + y + ',' + z;
    if (seen.has(key)) continue;
    seen.add(key);
    const id = getBlock(x, y, z);
    if (id && id !== WATER_BLOCK_ID) continue;
    if (!id) {
      setBlock(x, y, z, WATER_BLOCK_ID);
      markDirty(x, y, z);
      broadcastBlock(x, y, z, WATER_BLOCK_ID);
      placed++;
    }
    queue.push([x, y - 1, z, depth + 1]);
    if (depth < WATER_POUR_DEPTH) {
      queue.push([x + 1, y, z, depth + 1], [x - 1, y, z, depth + 1], [x, y, z + 1, depth + 1], [x, y, z - 1, depth + 1]);
    }
  }
  return placed;
}

function useWaterBucket(hand, blockHit) {
  if (matchStarting) return false;
  if (NET.inLobby) { showMessage('The lounge is protected', '#ffcc44'); return true; }
  if (!blockHit) { showMessage('Aim at a block to pour the water', '#ffcc44'); return true; }
  const nx = blockHit.x + blockHit.face[0];
  const ny = blockHit.y + blockHit.face[1];
  const nz = blockHit.z + blockHit.face[2];
  /* When the clicked face is already water, pour from that cell instead. */
  const existing = getBlock(nx, ny, nz);
  const placed = pourWaterFrom(nx, ny, nz);
  if (placed <= 0 && existing !== WATER_BLOCK_ID) { showMessage('No room for water there', '#ffcc44'); return true; }
  consumeHandItem(hand, 1);
  try { SFX.splash(); } catch (e) { }
  try { spawnImpactParticles(nx + 0.5, ny + 0.4, nz + 0.5, false, 0.7); } catch (e) { }
  showMessage('Water placed · ' + placed + ' block' + (placed === 1 ? '' : 's'), '#60c8ff');
  return true;
}

function useSponge(hand, blockHit) {
  if (matchStarting) return false;
  if (NET.inLobby) { showMessage('The lounge is protected', '#ffcc44'); return true; }
  const ox = blockHit ? blockHit.x + blockHit.face[0] : Math.floor(player.pos.x);
  const oy = blockHit ? blockHit.y + blockHit.face[1] : Math.floor(player.pos.y + 1);
  const oz = blockHit ? blockHit.z + blockHit.face[2] : Math.floor(player.pos.z);
  let removed = 0;
  const r = SPONGE_RADIUS;
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    if (dx * dx + dy * dy + dz * dz > r * r) continue;
    const x = ox + dx, y = oy + dy, z = oz + dz;
    if (getBlock(x, y, z) !== WATER_BLOCK_ID) continue;
    setBlock(x, y, z, 0);
    markDirty(x, y, z);
    broadcastBlock(x, y, z, 0);
    removed++;
  }
  if (!removed) { showMessage('No water nearby to soak up', '#ffcc44'); return true; }
  consumeHandItem(hand, 1);
  try { SFX.sponge(); } catch (e) { }
  showMessage('Soaked up ' + removed + ' water block' + (removed === 1 ? '' : 's'), '#e8d44a');
  return true;
}
