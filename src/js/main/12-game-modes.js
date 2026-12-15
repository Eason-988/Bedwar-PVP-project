/* ---- Game mode ----------------------------------------------------------
   'bedwars' is the original objective mode; 'pvp' swaps the map for a walled
   arena and gives every fighter the same full kit, with respawns until one
   team reaches PVP_KILL_TARGET kills. */
const GAME_MODES = [
  { key: 'bedwars', name: 'Bed Wars', desc: 'Protect your bed · break theirs' },
  { key: 'pvp', name: 'PvP Arena', desc: 'Full kit · medium arena · first to the kill target' }
];
let gameMode = 'bedwars';
let lastBedwarsMapKey = 'standard';
const PVP_KILL_TARGET = 20;
const PVP_RESPAWN_SECONDS = 3.0;
function matchLabel() {
  if (gameMode === 'pvp') return 'the Arena (PvP · first to ' + PVP_KILL_TARGET + ' kills)';
  return MAP_OPTIONS.find(m => m.key === currentMapKey)?.name || currentMapKey;
}

/* Every map follows the same three-part layout, modelled on the Lighthouse
   map: one large emerald island in the middle, four diamond islands on the
   cardinal axes *between the bases* (the classic Bed Wars ring), and four team
   base islands in the corners. Nothing is pre-bridged: the islands are
   separated by void, so advancing means bridging - or going around.
   The main island has roughly twice the radius of a base island. */
const MAIN_R = 21, BASE_R = 9, SUB_R = 7;
const SUB_SPOTS = [[36, 0], [-36, 0], [0, 36], [0, -36]];

const BASE_THEMES = {
  standard: {
    surf: 1, sub: 2, floor: 40, trim: 38, wall: 38, wallAccent: 4, post: 6,
    roof: 41, roofAccent: 25, window: 43, lamp: 20, bedFloor: 40, bedTrim: 38, bedPost: 6,
    ironBase: 18, goldBase: 20
  },
  jungle: {
    surf: 1, sub: 2, floor: 39, trim: 35, wall: 37, wallAccent: 35, post: 35,
    roof: 36, roofAccent: 11, window: 43, lamp: 23, bedFloor: 39, bedTrim: 35, bedPost: 35,
    ironBase: 18, goldBase: 20
  },
  desert: {
    surf: 5, sub: 30, floor: 30, trim: 26, wall: 30, wallAccent: 26, post: 30,
    roof: 30, roofAccent: 12, window: 43, lamp: 20, bedFloor: 30, bedTrim: 26, bedPost: 30,
    ironBase: 18, goldBase: 20
  },
  winter: {
    surf: 33, sub: 34, floor: 33, trim: 42, wall: 33, wallAccent: 38, post: 42,
    roof: 34, roofAccent: 25, window: 32, lamp: 20, bedFloor: 33, bedTrim: 34, bedPost: 42,
    ironBase: 18, goldBase: 20
  }
};

function makeIsland(cx, cz, R, surfId, subId) {
  for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
    const d = Math.hypot(dx, dz); if (d > R) continue;
    const x = cx + dx, z = cz + dz;
    const depth = Math.max(1, Math.round((R - d) * 0.85)) + 2;
    setBlock(x, BASE_Y, z, surfId || 1);
    for (let i = 1; i <= depth; i++) setBlock(x, BASE_Y - i, z, i <= 2 ? (subId || 2) : 3);
  }
}
function makeGen(pos, type, cooldown) { return { pos, type, cooldown: 0, max: cooldown, labelEl: null, accumulated: 0, maxAccum: 12, dropDelay: 0 }; }
function makeTree(x, y, z, opts) {
  opts = opts || {};
  const logId = opts.logId || 6; const leafId = opts.leafId || 8;
  const h = (opts.height || 4) + ((worldRng() * (opts.heightVar || 2)) | 0);
  for (let i = 0; i < h; i++) setBlock(x, y + i, z, logId);
  const topY = y + h - 1;
  const spread = opts.spread || 2;
  for (let dx = -spread; dx <= spread; dx++) for (let dz = -spread; dz <= spread; dz++) {
    if (Math.abs(dx) === spread && Math.abs(dz) === spread) continue;
    setBlock(x + dx, topY - 1, z + dz, leafId); setBlock(x + dx, topY, z + dz, leafId);
  }
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) setBlock(x + dx, topY + 1, z + dz, leafId);
}
function makeFlagPole(cx, cy, cz, team) {
  const log = 6, woolId = team.wool;
  for (let dy = 0; dy < 5; dy++) setBlock(cx, cy + dy, cz, log);
  setBlock(cx + 1, cy + 4, cz, woolId); setBlock(cx + 2, cy + 4, cz, woolId);
  setBlock(cx + 1, cy + 3, cz, woolId); setBlock(cx + 2, cy + 3, cz, woolId); setBlock(cx + 3, cy + 3, cz, woolId);
}
function makePath(x1, z1, x2, z2, id, halfW) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1));
  const w = halfW || 0;
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    const x = Math.round(x1 + (x2 - x1) * t), z = Math.round(z1 + (z2 - z1) * t);
    for (let ox = -w; ox <= w; ox++) for (let oz = -w; oz <= w; oz++) {
      if (ox * ox + oz * oz > w * w + 0.1) continue;
      if (getBlock(x + ox, BASE_Y, z + oz)) setBlock(x + ox, BASE_Y, z + oz, id);
    }
  }
}
function scatterSurface(cx, cz, R, fromId, toId, count, seed) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R;
    const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
    if (getBlock(x, BASE_Y, z) === fromId) setBlock(x, BASE_Y, z, toId);
  }
}
function makeLampPost(x, z, postId, lampId, h) {
  if (!getBlock(x, BASE_Y, z)) setBlock(x, BASE_Y, z, 4);
  for (let i = 1; i <= h; i++) setBlock(x, BASE_Y + i, z, postId);
  setBlock(x, BASE_Y + h + 1, z, lampId);
}
/* A small statue: plinth, body and a contrasting head block. */
function makeStatue(x, z, baseId, bodyId, headId) {
  if (!getBlock(x, BASE_Y, z)) return;
  setBlock(x, BASE_Y, z, baseId);
  setBlock(x, BASE_Y + 1, z, baseId);
  setBlock(x, BASE_Y + 2, z, bodyId);
  setBlock(x, BASE_Y + 3, z, headId);
}
/* 3x3 generator pad with the resource block in the middle and the spawner
   floating one block above it. */
function makeGenPad(gx, gz, padId, coreId, type, cooldown) {
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) setBlock(gx + dx, BASE_Y, gz + dz, padId);
  setBlock(gx, BASE_Y, gz, coreId);
  generators.push(makeGen(new THREE.Vector3(gx + 0.5, BASE_Y + 1, gz + 0.5), type, cooldown));
}
function clearGenSpace(gen) {
  const bx = Math.floor(gen.pos.x), bz = Math.floor(gen.pos.z), by = Math.floor(gen.pos.y);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 5; dy++) {
    if (dx === 0 && dz === 0 && dy === 0) continue;
    setBlock(bx + dx, by + dy, bz + dz, 0);
  }
  if (!getBlock(bx, by - 1, bz)) setBlock(bx, by - 1, bz, 3);
}

