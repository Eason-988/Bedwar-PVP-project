/* ============================================================================
   LIGHTHOUSE  (4-team map imported from voxel-designer/)

   The map travels as the same replayable operation recipe that was validated
   offline, so the in-game world is identical to the inspected one.  Map-space
   y 45..84 is shifted by -45 onto the engine's BASE_Y (20), keeping the packed
   voxel keys (y < 64) and WORLD_H (48) untouched: 45..84 -> 0..39.
   ========================================================================== */
const LIGHTHOUSE_DY = -45;
const LIGHTHOUSE_PALETTE = {
  stone: 3, cobblestone: 4, stone_bricks: 38, grass: 1, andesite: 4,
  smooth_quartz: 40, wool_white: 25, oak_planks: 7, glass: 43, oak_log: 6,
  sea_lantern: 20, lantern: 20,
  wool_red: 9, wool_blue: 10, wool_green: 11, wool_yellow: 12,
  bed_red: 13, bed_blue: 14, bed_green: 15, bed_yellow: 16,
  vending: 21, upgrade_machine: 29
};
const LIGHTHOUSE_DYE = { red: 'red', blue: 'blue', green: 'green', yellow: 'yellow' };
const LIGHTHOUSE_TEAM_BLOCK = /^(wool|bed)_([a-z]+)$/;
const LIGHTHOUSE_OPS = [{"op":"initialize_map","params":{"mapName":"Lighthouse","symmetry":"4-team","baseY":65,"voidY":0,"maxBuildY":120}},{"op":"sculpt_island_underside","params":{"center":[0,65,88],"radiusX":16,"radiusZ":16,"depth":14,"primaryBlock":"stone","accentBlock":"cobblestone","topBlock":"grass"},"columns":793,"blocks":7780},{"op":"fill_cylinder","params":{"center":[0,88],"radius":12,"y0":65,"y1":65,"blockId":"stone_bricks","hollow":false},"blocks":441},{"op":"fill_box","params":{"min":[-5,65,84],"max":[5,65,92],"blockId":"smooth_quartz","hollow":false},"blocks":99},{"op":"fill_box","params":{"min":[-3,65,93],"max":[3,65,99],"blockId":"smooth_quartz","hollow":false},"blocks":49},{"op":"fill_box","params":{"min":[-5,66,84],"max":[5,70,92],"blockId":"air","hollow":false},"blocks":495},{"op":"fill_box","params":{"min":[0,66,88],"max":[0,66,88],"blockId":"bed_red","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[0,66,89],"max":[0,66,89],"blockId":"bed_red","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[-1,65,98],"max":[1,65,100],"blockId":"air","hollow":false},"blocks":9},{"op":"fill_box","params":{"min":[-1,64,98],"max":[1,64,100],"blockId":"stone_bricks","hollow":false},"blocks":9},{"op":"fill_box","params":{"min":[-2,66,98],"max":[-2,66,98],"blockId":"lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[2,66,98],"max":[2,66,98],"blockId":"lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[-9,66,91],"max":[-9,68,91],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-9,66,96],"max":[-9,68,96],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-10,69,90],"max":[-8,69,97],"blockId":"oak_planks","hollow":false},"blocks":24},{"op":"fill_box","params":{"min":[-9,66,92],"max":[-8,66,95],"blockId":"oak_planks","hollow":false},"blocks":8},{"op":"fill_box","params":{"min":[9,66,91],"max":[9,68,91],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[9,66,96],"max":[9,68,96],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[8,69,90],"max":[10,69,97],"blockId":"oak_planks","hollow":false},"blocks":24},{"op":"fill_box","params":{"min":[8,66,92],"max":[9,66,95],"blockId":"oak_planks","hollow":false},"blocks":8},{"op":"fill_ring","params":{"center":[0,88],"radiusOuter":15,"radiusInner":14,"y0":66,"y1":68,"blockId":"stone_bricks"},"blocks":300},{"op":"crenellate_ring","params":{"center":[0,88],"radiusOuter":15,"radiusInner":14,"y":69,"step":2,"blockId":"stone_bricks"},"blocks":48},{"op":"fill_box","params":{"min":[-5,66,71],"max":[5,69,76],"blockId":"air","hollow":false},"blocks":264},{"op":"fill_box","params":{"min":[-12,66,86],"max":[-12,68,86],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-12,69,86],"max":[-12,69,86],"blockId":"wool_red","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[12,66,86],"max":[12,68,86],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[12,69,86],"max":[12,69,86],"blockId":"wool_red","hollow":false},"blocks":1},{"op":"set_team_anchors","params":{"teamId":"red","spawn":[0,66,96],"spawnYaw":180,"bedHead":[0,66,88],"bedFoot":[0,66,89],"forge":[0,65,99],"itemShop":[-7,66,94],"upgradeShop":[7,66,94],"protectionMin":[-6,63,84],"protectionMax":[6,72,102]}},{"op":"sculpt_island_underside","params":{"center":[37,65,37],"radiusX":10,"radiusZ":10,"depth":10,"primaryBlock":"stone","accentBlock":"andesite","topBlock":"grass"},"columns":313,"blocks":2273},{"op":"fill_box","params":{"min":[34,65,34],"max":[40,65,40],"blockId":"stone_bricks","hollow":false},"blocks":49},{"op":"fill_box","params":{"min":[35,66,35],"max":[39,66,39],"blockId":"stone_bricks","hollow":false},"blocks":25},{"op":"fill_box","params":{"min":[36,67,36],"max":[38,67,38],"blockId":"smooth_quartz","hollow":false},"blocks":9},{"op":"fill_box","params":{"min":[32,66,32],"max":[32,66,32],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[42,66,32],"max":[42,66,32],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[32,66,42],"max":[32,66,42],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[42,66,42],"max":[42,66,42],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"place_generator","params":{"type":"diamond","position":[37,68,37],"buildPedestal":false}},{"op":"sculpt_island_underside","params":{"center":[0,65,0],"radiusX":20,"radiusZ":20,"depth":18,"primaryBlock":"stone","accentBlock":"cobblestone","topBlock":"grass"},"columns":1253,"blocks":15189},{"op":"fill_ring","params":{"center":[0,0],"radiusOuter":17,"radiusInner":14,"y0":65,"y1":65,"blockId":"stone_bricks"},"blocks":292},{"op":"fill_box","params":{"min":[-6,65,-6],"max":[6,67,6],"blockId":"stone_bricks","hollow":false},"blocks":507},{"op":"fill_box","params":{"min":[-1,65,9],"max":[1,65,9],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-1,66,8],"max":[1,66,8],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-1,67,7],"max":[1,67,7],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-1,65,-9],"max":[1,65,-9],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-1,66,-8],"max":[1,66,-8],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-1,67,-7],"max":[1,67,-7],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[9,65,-1],"max":[9,65,1],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[8,66,-1],"max":[8,66,1],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[7,67,-1],"max":[7,67,1],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-9,65,-1],"max":[-9,65,1],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-8,66,-1],"max":[-8,66,1],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-7,67,-1],"max":[-7,67,1],"blockId":"stone_bricks","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-3,68,-3],"max":[3,78,3],"blockId":"wool_white","hollow":false},"blocks":539},{"op":"fill_box","params":{"min":[-3,74,-3],"max":[3,74,3],"blockId":"wool_red","hollow":false},"blocks":49},{"op":"fill_box","params":{"min":[-4,79,-4],"max":[4,81,4],"blockId":"glass","hollow":false},"blocks":243},{"op":"fill_box","params":{"min":[-3,80,-3],"max":[3,80,3],"blockId":"air","hollow":false},"blocks":49},{"op":"fill_box","params":{"min":[-2,82,-2],"max":[2,82,2],"blockId":"wool_red","hollow":false},"blocks":25},{"op":"fill_box","params":{"min":[0,83,0],"max":[0,84,0],"blockId":"sea_lantern","hollow":false},"blocks":2},{"op":"fill_box","params":{"min":[9,66,9],"max":[9,68,9],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[9,69,9],"max":[9,69,9],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[-9,66,9],"max":[-9,68,9],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-9,69,9],"max":[-9,69,9],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[-9,66,-9],"max":[-9,68,-9],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[-9,69,-9],"max":[-9,69,-9],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[9,66,-9],"max":[9,68,-9],"blockId":"oak_log","hollow":false},"blocks":3},{"op":"fill_box","params":{"min":[9,69,-9],"max":[9,69,-9],"blockId":"sea_lantern","hollow":false},"blocks":1},{"op":"fill_box","params":{"min":[10,65,-1],"max":[12,66,1],"blockId":"stone_bricks","hollow":false},"blocks":18},{"op":"fill_box","params":{"min":[11,67,0],"max":[11,67,0],"blockId":"smooth_quartz","hollow":false},"blocks":1},{"op":"place_generator","params":{"type":"emerald","position":[11,68,0],"buildPedestal":false}},{"op":"fill_box","params":{"min":[-1,65,10],"max":[1,66,12],"blockId":"stone_bricks","hollow":false},"blocks":18},{"op":"fill_box","params":{"min":[0,67,11],"max":[0,67,11],"blockId":"smooth_quartz","hollow":false},"blocks":1},{"op":"place_generator","params":{"type":"emerald","position":[0,68,11],"buildPedestal":false}},{"op":"fill_box","params":{"min":[-12,65,-1],"max":[-10,66,1],"blockId":"stone_bricks","hollow":false},"blocks":18},{"op":"fill_box","params":{"min":[-11,67,0],"max":[-11,67,0],"blockId":"smooth_quartz","hollow":false},"blocks":1},{"op":"place_generator","params":{"type":"emerald","position":[-11,68,0],"buildPedestal":false}},{"op":"fill_box","params":{"min":[-1,65,-12],"max":[1,66,-10],"blockId":"stone_bricks","hollow":false},"blocks":18},{"op":"fill_box","params":{"min":[0,67,-11],"max":[0,67,-11],"blockId":"smooth_quartz","hollow":false},"blocks":1},{"op":"place_generator","params":{"type":"emerald","position":[0,68,-11],"buildPedestal":false}},{"op":"set_team_anchors","params":{"teamId":"blue","spawn":[96,66,0],"spawnYaw":270,"bedHead":[88,66,0],"bedFoot":[89,66,0],"forge":[99,65,0],"itemShop":[94,66,7],"upgradeShop":[94,66,-7],"protectionMin":[84,63,-6],"protectionMax":[102,72,6]}},{"op":"set_team_anchors","params":{"teamId":"green","spawn":[0,66,-96],"spawnYaw":0,"bedHead":[0,66,-88],"bedFoot":[0,66,-89],"forge":[0,65,-99],"itemShop":[7,66,-94],"upgradeShop":[-7,66,-94],"protectionMin":[-6,63,-102],"protectionMax":[6,72,-84]}},{"op":"set_team_anchors","params":{"teamId":"yellow","spawn":[-96,66,0],"spawnYaw":90,"bedHead":[-88,66,0],"bedFoot":[-89,66,0],"forge":[-99,65,0],"itemShop":[-94,66,-7],"upgradeShop":[-94,66,7],"protectionMin":[-102,63,-6],"protectionMax":[-84,72,6]}},{"op":"clone_and_rotate_region","params":{"sourceMin":[-17,45,71],"sourceMax":[17,85,105],"rotations":[{"angleDegrees":90,"targetTeamId":"blue"},{"angleDegrees":180,"targetTeamId":"green"},{"angleDegrees":270,"targetTeamId":"yellow"}]},"applied":[{"angleDegrees":90,"targetTeamId":"blue","voxels":8166,"teams":1,"generators":0},{"angleDegrees":180,"targetTeamId":"green","voxels":8166,"teams":1,"generators":0},{"angleDegrees":270,"targetTeamId":"yellow","voxels":8166,"teams":1,"generators":0}]},{"op":"clone_and_rotate_region","params":{"sourceMin":[24,50,24],"sourceMax":[50,74,50],"rotations":[{"angleDegrees":90},{"angleDegrees":180},{"angleDegrees":270}]},"applied":[{"angleDegrees":90,"targetTeamId":null,"voxels":2311,"teams":0,"generators":1},{"angleDegrees":180,"targetTeamId":null,"voxels":2311,"teams":0,"generators":1},{"angleDegrees":270,"targetTeamId":null,"voxels":2311,"teams":0,"generators":1}]}];

/* Deterministic 2D value noise, identical to the offline generator so island
   undersides replay to the same shape. */
function lhHash2(x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function lhRotateXZ(x, z, deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.round(Math.cos(r)), s = Math.round(Math.sin(r));
  return [x * c + z * s, -x * s + z * c];
}
function lhRecolor(id, from, to) {
  if (!from || !to || from === to) return id;
  const m = LIGHTHOUSE_TEAM_BLOCK.exec(id);
  if (!m || m[2] !== LIGHTHOUSE_DYE[from]) return id;
  return m[1] + '_' + LIGHTHOUSE_DYE[to];
}

function generateLighthouse() {
  const vox = new Map();
  const anchors = new Map();
  const genList = [];
  const K = (x, y, z) => x + ',' + y + ',' + z;
  const set = (x, y, z, id) => {
    if (x < -320 || x > 320 || z < -320 || z > 320 || y < 0 || y > 120) return;
    if (id === 'air') vox.delete(K(x, y, z));
    else vox.set(K(x, y, z), id);
  };
  const fillBox = ({ min, max, blockId, hollow }) => {
    const ax = Math.min(min[0], max[0]), bx = Math.max(min[0], max[0]);
    const ay = Math.min(min[1], max[1]), by = Math.max(min[1], max[1]);
    const az = Math.min(min[2], max[2]), bz = Math.max(min[2], max[2]);
    for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) {
      if (hollow && x > ax && x < bx && y > ay && y < by && z > az && z < bz) continue;
      set(x, y, z, blockId);
    }
  };
  const fillCylinder = ({ center, radius, y0, y1, blockId, hollow }) => {
    const [cx, cz] = center;
    for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > radius || (hollow && d < radius - 1)) continue;
      for (let y = y0; y <= y1; y++) set(cx + dx, y, cz + dz, blockId);
    }
  };
  const fillRing = ({ center, radiusOuter, radiusInner, y0, y1, blockId }) => {
    const [cx, cz] = center;
    for (let dx = -radiusOuter; dx <= radiusOuter; dx++) for (let dz = -radiusOuter; dz <= radiusOuter; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > radiusOuter || d < radiusInner) continue;
      for (let y = y0; y <= y1; y++) set(cx + dx, y, cz + dz, blockId);
    }
  };
  const crenellateRing = ({ center, radiusOuter, radiusInner, y, step, blockId }) => {
    const [cx, cz] = center;
    for (let dx = -radiusOuter; dx <= radiusOuter; dx++) for (let dz = -radiusOuter; dz <= radiusOuter; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > radiusOuter || d < radiusInner) continue;
      if (((cx + dx) + (cz + dz)) % step !== 0) continue;
      set(cx + dx, y, cz + dz, blockId);
    }
  };
  const sculpt = ({ center, radiusX, radiusZ, depth, primaryBlock, accentBlock, topBlock }) => {
    const [cx, cy, cz] = center;
    const drops = new Map();
    for (let dx = -radiusX; dx <= radiusX; dx++) for (let dz = -radiusZ; dz <= radiusZ; dz++) {
      const r2 = (dx * dx) / (radiusX * radiusX) + (dz * dz) / (radiusZ * radiusZ);
      if (r2 > 1) continue;
      const n = lhHash2(cx + dx, cz + dz) * 2 - 1;
      const drop = Math.round(depth * Math.pow(1 - r2, 0.62) + n * 1.8 * (0.35 + 0.65 * (1 - r2)));
      drops.set(dx + ',' + dz, Math.max(1, Math.min(depth + 2, drop)));
    }
    for (const k of [...drops.keys()]) {
      const [dx, dz] = k.split(',').map(Number);
      let n = 0;
      if (drops.has((dx + 1) + ',' + dz)) n++;
      if (drops.has((dx - 1) + ',' + dz)) n++;
      if (drops.has(dx + ',' + (dz + 1))) n++;
      if (drops.has(dx + ',' + (dz - 1))) n++;
      if (n < 2) drops.delete(k);
    }
    for (const [k, drop] of drops) {
      const [dx, dz] = k.split(',').map(Number);
      for (let y = cy - drop; y <= cy; y++) {
        let id = primaryBlock;
        if (y === cy) id = topBlock;
        else if (y >= cy - 3 && lhHash2(cx + dx + 7, cz + dz + 13) > 0.55) id = accentBlock;
        set(cx + dx, y, cz + dz, id);
      }
    }
  };
  const clone = ({ sourceMin, sourceMax, rotations }) => {
    const ax = Math.min(sourceMin[0], sourceMax[0]), bx = Math.max(sourceMin[0], sourceMax[0]);
    const ay = Math.min(sourceMin[1], sourceMax[1]), by = Math.max(sourceMin[1], sourceMax[1]);
    const az = Math.min(sourceMin[2], sourceMax[2]), bz = Math.max(sourceMin[2], sourceMax[2]);
    const inside = (p) => p[0] >= ax && p[0] <= bx && p[1] >= ay && p[1] <= by && p[2] >= az && p[2] <= bz;
    const srcVoxels = [];
    for (const [k, id] of vox) {
      const [x, y, z] = k.split(',').map(Number);
      if (x >= ax && x <= bx && y >= ay && y <= by && z >= az && z <= bz) srcVoxels.push([x, y, z, id]);
    }
    const srcTeams = [...anchors.values()].filter(t => inside(t.spawn));
    const srcGens = genList.filter(g => inside(g.position));
    const fromTeam = srcTeams.length ? srcTeams[0].teamId : null;
    for (const rot of rotations) {
      const deg = rot.angleDegrees;
      const toTeam = rot.targetTeamId || null;
      for (const [x, y, z, id] of srcVoxels) {
        const [nx, nz] = lhRotateXZ(x, z, deg);
        set(nx, y, nz, lhRecolor(id, fromTeam, toTeam));
      }
      for (const t of srcTeams) {
        const rp = (p) => { const [rx, rz] = lhRotateXZ(p[0], p[2], deg); return [rx, p[1], rz]; };
        const p1 = rp(t.protectionMin), p2 = rp(t.protectionMax);
        anchors.set(toTeam || t.teamId, {
          teamId: toTeam || t.teamId,
          spawn: rp(t.spawn),
          spawnYaw: ((t.spawnYaw + deg) % 360 + 360) % 360,
          bedHead: rp(t.bedHead),
          bedFoot: rp(t.bedFoot),
          forge: rp(t.forge),
          itemShop: rp(t.itemShop),
          upgradeShop: rp(t.upgradeShop),
          protectionMin: [Math.min(p1[0], p2[0]), Math.min(p1[1], p2[1]), Math.min(p1[2], p2[2])],
          protectionMax: [Math.max(p1[0], p2[0]), Math.max(p1[1], p2[1]), Math.max(p1[2], p2[2])]
        });
      }
      for (const g of srcGens) {
        const [nx, nz] = lhRotateXZ(g.position[0], g.position[2], deg);
        genList.push({ type: g.type, position: [nx, g.position[1], nz] });
      }
    }
  };

  for (const op of LIGHTHOUSE_OPS) {
    const p = op.params;
    switch (op.op) {
      case 'initialize_map': break;
      case 'fill_box': fillBox(p); break;
      case 'fill_cylinder': fillCylinder(p); break;
      case 'fill_ring': fillRing(p); break;
      case 'crenellate_ring': crenellateRing(p); break;
      case 'sculpt_island_underside': sculpt(p); break;
      case 'set_team_anchors': anchors.set(p.teamId, Object.assign({}, p)); break;
      case 'place_generator': {
        if (p.buildPedestal) {
          fillBox({ min: [p.position[0] - 1, p.position[1] - 2, p.position[2] - 1], max: [p.position[0] + 1, p.position[1] - 2, p.position[2] + 1], blockId: 'stone_bricks' });
          fillBox({ min: [p.position[0], p.position[1] - 1, p.position[2]], max: [p.position[0], p.position[1] - 1, p.position[2]], blockId: 'smooth_quartz' });
        }
        genList.push({ type: p.type, position: p.position.slice() });
        break;
      }
      case 'clone_and_rotate_region': clone(p); break;
    }
  }

  /* The engine's bed mesher and bed-break logic both assume the two bed blocks
     run along +Z, so normalise every team's bed to that axis. */
  for (const k of [...vox.keys()]) if (vox.get(k).startsWith('bed_')) vox.delete(k);
  for (const t of anchors.values()) {
    const bedId = 'bed_' + LIGHTHOUSE_DYE[t.teamId];
    set(t.bedHead[0], t.bedHead[1], t.bedHead[2], bedId);
    set(t.bedHead[0], t.bedHead[1], t.bedHead[2] + 1, bedId);
  }

  /* Shops are anchors in the design, not voxels; place the engine's vending and
     upgrade machines on them. */
  for (const t of anchors.values()) {
    set(t.itemShop[0], t.itemShop[1], t.itemShop[2], 'vending');
    set(t.upgradeShop[0], t.upgradeShop[1], t.upgradeShop[2], 'upgrade_machine');
  }

  /* Flush the finished map into the engine grid. */
  for (const [k, id] of vox) {
    const [x, y, z] = k.split(',').map(Number);
    const blockId = LIGHTHOUSE_PALETTE[id];
    if (blockId) setBlock(x, y + LIGHTHOUSE_DY, z, blockId);
  }

  /* Wire the engine's team records to the imported anchors. */
  for (const t of anchors.values()) {
    const team = TEAMS.find(x => x.name.toLowerCase() === t.teamId);
    if (!team) continue;
    team.x = t.bedHead[0];
    team.z = t.bedHead[2];
    team.spawnX = t.spawn[0] + 0.5;
    team.spawnZ = t.spawn[2] + 0.5;
    team.bedPos = { x: t.bedHead[0], z: t.bedHead[2] };
    team.shopPos = { x: t.itemShop[0] + 0.5, z: t.itemShop[2] + 0.5 };
    team.upgradePos = { x: t.upgradeShop[0] + 0.5, z: t.upgradeShop[2] + 0.5 };
  }

  /* Generators: emeralds + diamonds come from the design; iron and gold are
     added to each team's forge pit (the design only marks the pit). */
  const genCooldown = { iron: 1.5, gold: 3.0, diamond: 20.0, emerald: 15.0 };
  for (const g of genList) {
    generators.push(makeGen(
      new THREE.Vector3(g.position[0] + 0.5, g.position[1] + LIGHTHOUSE_DY, g.position[2] + 0.5),
      g.type, genCooldown[g.type] || 15.0
    ));
  }
  for (const t of anchors.values()) {
    const [fx, fy, fz] = t.forge;
    generators.push(makeGen(new THREE.Vector3(fx - 0.5, fy + LIGHTHOUSE_DY, fz + 0.5), 'iron', 1.5));
    generators.push(makeGen(new THREE.Vector3(fx + 1.5, fy + LIGHTHOUSE_DY, fz + 0.5), 'gold', 3.0));
  }
}

