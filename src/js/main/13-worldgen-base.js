/* ------------------------------------------------------------------ */
/*  THEMED BASE KEEP                                                   */
/* ------------------------------------------------------------------ */
function buildBaseTower(team, key) {
  const cfg = BASE_THEMES[key];
  const sx = Math.sign(team.x) || 1, sz = Math.sign(team.z) || 1;
  const bx = team.x + sx * 2, bz = team.z + sz * 2;
  const y0 = BASE_Y, y1 = BASE_Y + 1;

  /* The base island itself, then the keep on top of it. */
  makeIsland(team.x, team.z, BASE_R, cfg.surf, cfg.sub);

  /* Clear the shell volume so trees/rocks never clip into the keep. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    for (let y = y1; y <= BASE_Y + 10; y++) setBlock(bx + dx, y, bz + dz, 0);
  }

  /* Floor + theme border. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    const edge = Math.abs(dx) === 4 || Math.abs(dz) === 4;
    setBlock(bx + dx, y0, bz + dz, edge ? cfg.trim : cfg.floor);
  }
  /* Team-coloured runner from the door to the generator atrium. */
  for (let d = -3; d <= 1; d++) {
    setBlock(bx + d * sx, y0, bz, team.wool);
    setBlock(bx + d * sx, y0, bz + 1, team.wool);
  }

  /* Walls, corner posts and lintel band. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    if (!(Math.abs(dx) === 4 || Math.abs(dz) === 4)) continue;
    const corner = Math.abs(dx) === 4 && Math.abs(dz) === 4;
    for (let h = 1; h <= 4; h++) {
      let id = cfg.wall;
      if (h === 4) id = cfg.wallAccent;
      if (corner) id = cfg.post;
      setBlock(bx + dx, y0 + h, bz + dz, id);
    }
  }
  /* (No extra corner spires: the old 5-high posts towered right next to the
     bed terrace and cramped every attack on it.) */

  /* Main entrance faces the centre of the map. */
  const doorX = bx - sx * 4;
  for (let dz = -1; dz <= 1; dz++) for (let h = 1; h <= 3; h++) setBlock(doorX, y0 + h, bz + dz, 0);
  setBlock(doorX, y0 + 1, bz - 2, cfg.trim);
  setBlock(doorX, y0 + 2, bz - 2, cfg.trim);
  setBlock(doorX, y0 + 1, bz + 2, cfg.trim);
  setBlock(doorX, y0 + 2, bz + 2, cfg.trim);

  /* Windows on the other three walls. */
  const backX = bx + sx * 4;
  for (let dz = -1; dz <= 1; dz++) for (let h = 2; h <= 3; h++) setBlock(backX, y0 + h, bz + dz, cfg.window);
  for (let dx = -1; dx <= 1; dx++) for (let h = 2; h <= 3; h++) {
    setBlock(bx + dx, y0 + h, bz + sz * 4, cfg.window);
    setBlock(bx + dx, y0 + h, bz - sz * 4, cfg.window);
  }

  /* Walkable roof ring with a large open skylight above the generators. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    if (Math.abs(dx) >= 3 || Math.abs(dz) >= 3) setBlock(bx + dx, BASE_Y + 5, bz + dz, cfg.roof);
  }
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    if (!(Math.abs(dx) === 4 || Math.abs(dz) === 4)) continue;
    if (((dx + dz) & 1) === 0) setBlock(bx + dx, BASE_Y + 6, bz + dz, cfg.roofAccent);
  }
  for (const dx of [-4, 4]) for (const dz of [-4, 4]) {
    setBlock(bx + dx, BASE_Y + 6, bz + dz, cfg.trim);
    setBlock(bx + dx, BASE_Y + 7, bz + dz, cfg.lamp);
  }

  /* Interior wall lamps. */
  setBlock(bx - sx * 4, y0 + 3, bz - 2, cfg.lamp);
  setBlock(bx - sx * 4, y0 + 3, bz + 2, cfg.lamp);
  /* Team banners flanking the gate + a prismarine keystone over it. */
  for (const bzOff of [-3, 3]) {
    setBlock(doorX, y0 + 3, bz + bzOff, team.wool);
    setBlock(doorX, y0 + 4, bz + bzOff, team.wool);
  }
  setBlock(doorX, y0 + 4, bz, 48);

  /* Vending machine (left) and upgrade machine (right) of the main door. */
  const leftZ = bz - sx * 3;
  const rightZ = bz + sx * 3;
  setBlock(bx, y1, leftZ, 21);
  setBlock(bx, y1, rightZ, 29);
  team.shopPos = { x: bx + 0.5, z: leftZ + 0.5 };
  team.upgradePos = { x: bx + 0.5, z: rightZ + 0.5 };

  /* Iron and gold generators, side by side in the open atrium. */
  setBlock(bx - 1, y0, bz + 1, cfg.ironBase);
  generators.push(makeGen(new THREE.Vector3(bx - 0.5, y1, bz + 1.5), 'iron', 1.5));
  setBlock(bx + 1, y0, bz + 1, cfg.goldBase);
  generators.push(makeGen(new THREE.Vector3(bx + 1.5, y1, bz + 1.5), 'gold', 3.0));

  /* Normal chest + ender chest against the outer wall. */
  setBlock(bx + sx * 3, y1, bz - 2, 44);
  setBlock(bx + sx * 3, y1, bz + 2, 45);
  /* Small shelf accents beside the storage. */
  setBlock(bx + sx * 3, y1, bz - 3, cfg.trim);
  setBlock(bx + sx * 3, y1, bz + 3, cfg.trim);

  /* Theme flavour on the keep itself. */
  if (key === 'standard') {
    for (const dz of [-2, 2]) setBlock(doorX, y1 + 3, bz + dz, 25);
    setBlock(backX, y1 + 2, bz, team.wool);
    setBlock(backX, y1 + 3, bz, team.wool);
  } else if (key === 'jungle') {
    for (let dx = -4; dx <= 4; dx += 2) {
      setBlock(bx + dx, BASE_Y + 6, bz - 4, 36);
      setBlock(bx + dx, BASE_Y + 6, bz + 4, 36);
    }
    for (let dz = -4; dz <= 4; dz += 2) {
      setBlock(bx - 4, BASE_Y + 6, bz + dz, 36);
      setBlock(bx + 4, BASE_Y + 6, bz + dz, 36);
    }
    setBlock(doorX, y1, bz - 2, 35); setBlock(doorX, y1 + 2, bz - 2, 36);
    setBlock(doorX, y1, bz + 2, 35); setBlock(doorX, y1 + 2, bz + 2, 36);
  } else if (key === 'desert') {
    for (let dx = -4; dx <= 4; dx++) {
      if (Math.abs(dx) < 3) continue;
      setBlock(bx + dx, BASE_Y + 5, bz - 4, 26);
      setBlock(bx + dx, BASE_Y + 5, bz + 4, 26);
    }
    setBlock(backX, y1 + 3, bz, 12);
  } else if (key === 'winter') {
    for (const dx of [-3, 3]) for (const dz of [-3, 3]) setBlock(bx + dx, BASE_Y + 5, bz + dz, 32);
    setBlock(backX, y1 + 2, bz, 32); setBlock(backX, y1 + 3, bz, 32);
    setBlock(doorX, y1 + 3, bz, 25);
  }

  placeBedArea(team, cfg);
  decorateBase(team, key, cfg);
}

function placeBedArea(team, cfg) {
  const sx = Math.sign(team.x) || 1, sz = Math.sign(team.z) || 1;
  const bedX = team.x - sx * 4, bedZ = team.z - sz * 4;
  const y0 = BASE_Y;

  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const x = bedX + dx, z = bedZ + dz;
    if (!getBlock(x, y0, z)) continue;
    const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
    setBlock(x, y0, z, edge ? cfg.bedTrim : cfg.bedFloor);
  }
  for (let dx = -1; dx <= 1; dx++) for (let dz = 0; dz <= 1; dz++) setBlock(bedX + dx, y0, bedZ + dz, team.wool);

  /* The bed is outside the keep and open to the sky. */
  setBlock(bedX, y0 + 1, bedZ, team.bed);
  setBlock(bedX, y0 + 1, bedZ + 1, team.bed);

  /* No posts, headboard or lamps around the bed: the old 4-pillar frame and
     the lamp-topped headboard crowded the approach and made attacking or
     defending the bed awkward. The terrace stays completely open so players
     can rush in from any side. */
  team.bedPos = { x: bedX, z: bedZ };
  team.spawnX = bedX + 0.5;
  team.spawnZ = bedZ - 1.5;
}

function decorateBase(team, key, cfg) {
  const sx = Math.sign(team.x) || 1, sz = Math.sign(team.z) || 1;
  const spots = [
    [team.x - sx * 5, team.z + sz * 6],
    [team.x + sx * 6, team.z - sz * 5],
    [team.x - sx * 7, team.z - sz * 1],
    [team.x + sx * 7, team.z + sz * 2]
  ];
  /* Path from the bed terrace to the keep doorway. */
  makePath(team.x - sx * 4, team.z - sz * 4, team.x - sx * 2, team.z + sz * 2, cfg.trim, 0);

  if (key === 'standard') {
    makeTree(spots[0][0], BASE_Y + 1, spots[0][1], { height: 4 });
    makeTree(spots[1][0], BASE_Y + 1, spots[1][1], { height: 4 });
    makeTree(spots[2][0], BASE_Y + 1, spots[2][1], { height: 3, spread: 1 });
    makeFlagPole(team.x - sx * 3, BASE_Y + 1, team.z + sz * 7, team);
    makeLampPost(spots[3][0], spots[3][1], 6, 20, 3);
    scatterSurface(team.x, team.z, BASE_R - 1, 1, 25, 10, 1000 + team.x);
    scatterSurface(team.x, team.z, BASE_R - 1, 1, team.wool, 10, 2000 + team.z);
  } else if (key === 'jungle') {
    makeTree(spots[0][0], BASE_Y + 1, spots[0][1], { logId: 35, leafId: 36, height: 5 });
    makeTree(spots[1][0], BASE_Y + 1, spots[1][1], { logId: 35, leafId: 36, height: 4 });
    makeTree(spots[2][0], BASE_Y + 1, spots[2][1], { logId: 35, leafId: 36, height: 3, spread: 1 });
    makeTree(spots[3][0], BASE_Y + 1, spots[3][1], { logId: 35, leafId: 36, height: 4 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r = BASE_R - 1.2;
      const x = Math.round(team.x + Math.cos(a) * r), z = Math.round(team.z + Math.sin(a) * r);
      if (getBlock(x, BASE_Y, z) === 1) setBlock(x, BASE_Y, z, 39);
    }
    makeLampPost(team.x - sx * 7, team.z + sz * 4, 35, 23, 3);
    scatterSurface(team.x, team.z, BASE_R - 1, 1, 39, 14, 2100 + team.x);
  } else if (key === 'desert') {
    for (const [x, z] of spots) {
      if (getBlock(x, BASE_Y, z) !== 5) continue;
      setBlock(x, BASE_Y + 1, z, 31);
      if (Math.abs(x - team.x) + Math.abs(z - team.z) > 4) setBlock(x, BASE_Y + 2, z, 31);
    }
    /* Sandstone ruin pillars. */
    for (const [x, z] of [spots[0], spots[1]]) {
      for (let h = 1; h <= 3; h++) setBlock(x + 1, BASE_Y + h, z, h === 3 ? 12 : 30);
    }
    /* Dry fountain with team-coloured water. */
    const fx = team.x - sx * 6, fz = team.z + sz * 3;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dz) === 2) setBlock(fx + dx, BASE_Y, fz + dz, 30);
      else setBlock(fx + dx, BASE_Y, fz + dz, team.wool);
    }
    setBlock(fx, BASE_Y + 1, fz, 30);
    scatterSurface(team.x, team.z, BASE_R - 1, 5, 30, 16, 2200 + team.z);
    scatterSurface(team.x, team.z, BASE_R - 1, 5, 26, 8, 2300 + team.x);
  } else if (key === 'winter') {
    makeTree(spots[0][0], BASE_Y + 1, spots[0][1], { logId: 46, leafId: 8, height: 5 });
    makeTree(spots[1][0], BASE_Y + 1, spots[1][1], { logId: 46, leafId: 8, height: 4 });
    makeTree(spots[2][0], BASE_Y + 1, spots[2][1], { logId: 46, leafId: 8, height: 4, spread: 1 });
    /* Snowman. */
    const mx = team.x + sx * 6, mz = team.z + sz * 5;
    setBlock(mx, BASE_Y + 1, mz, 33); setBlock(mx, BASE_Y + 2, mz, 33);
    setBlock(mx, BASE_Y + 3, mz, 25); setBlock(mx, BASE_Y + 3, mz + 1, 20);
    /* Ice spikes — only the free spot, so they never overwrite a tree trunk. */
    const spikeX = spots[3][0], spikeZ = spots[3][1];
    for (let h = 1; h <= 3; h++) setBlock(spikeX, BASE_Y + h, spikeZ, h === 3 ? 32 : 34);
    setBlock(spikeX, BASE_Y + 4, spikeZ, 33);
    makeLampPost(team.x - sx * 5, team.z + sz * 7, 42, 20, 3);
    scatterSurface(team.x, team.z, BASE_R - 1, 33, 34, 16, 2400 + team.x);
    scatterSurface(team.x, team.z, BASE_R - 1, 33, 32, 10, 2500 + team.z);
  }
}

/* ------------------------------------------------------------------ */
/*  SUB ISLANDS (diamond generators)                                   */
/* ------------------------------------------------------------------ */
/* Each diamond island is its own detached outpost on the diagonal between
   a team base and the central emerald island. No path connects it to the
   main island: bridging across the void is part of the game. */
function buildSubIsland(key, mx, mz) {
  const cfg = BASE_THEMES[key];
  makeIsland(mx, mz, SUB_R, cfg.surf, cfg.sub);

  /* Trim ring + paved plaza around the generator. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== 4) continue;
    setBlock(mx + dx, BASE_Y, mz + dz, cfg.trim);
  }
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    setBlock(mx + dx, BASE_Y, mz + dz, cfg.floor);
  }
  setBlock(mx, BASE_Y, mz, 22);
  generators.push(makeGen(new THREE.Vector3(mx + 0.5, BASE_Y + 1, mz + 0.5), 'diamond', 20.0));

  /* Four lamp pillars frame the shrine (far from any bed, so they are safe). */
  for (const px of [-3, 3]) for (const pz of [-3, 3]) {
    setBlock(mx + px, BASE_Y + 1, mz + pz, cfg.post);
    setBlock(mx + px, BASE_Y + 2, mz + pz, cfg.post);
    setBlock(mx + px, BASE_Y + 3, mz + pz, cfg.lamp);
  }

  if (key === 'standard') {
    for (const [px, pz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) {
      setBlock(mx + px, BASE_Y + 1, mz + pz, 40);
      setBlock(mx + px, BASE_Y + 2, mz + pz, 25);
    }
    makeTree(mx - 5, BASE_Y + 1, mz - 5, { height: 3, spread: 1 });
    scatterSurface(mx, mz, SUB_R - 1, cfg.surf, 40, 12, 3100 + mx);
  } else if (key === 'jungle') {
    for (const [px, pz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) {
      for (let h = 1; h <= 3; h++) setBlock(mx + px, BASE_Y + h, mz + pz, 35);
      setBlock(mx + px, BASE_Y + 4, mz + pz, 36);
    }
    makeTree(mx + 5, BASE_Y + 1, mz - 5, { logId: 35, leafId: 36, height: 4 });
    scatterSurface(mx, mz, SUB_R - 1, cfg.surf, 39, 14, 3200 + mx);
  } else if (key === 'desert') {
    for (const [px, pz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) {
      for (let h = 1; h <= 3; h++) setBlock(mx + px, BASE_Y + h, mz + pz, 30);
      setBlock(mx + px, BASE_Y + 4, mz + pz, 12);
    }
    setBlock(mx - 5, BASE_Y + 1, mz - 5, 31); setBlock(mx - 5, BASE_Y + 2, mz - 5, 31);
    scatterSurface(mx, mz, SUB_R - 1, cfg.surf, 30, 14, 3300 + mz);
  } else if (key === 'winter') {
    for (const [px, pz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) {
      for (let h = 1; h <= 3; h++) setBlock(mx + px, BASE_Y + h, mz + pz, h === 3 ? 32 : 34);
      setBlock(mx + px, BASE_Y + 4, mz + pz, 33);
    }
    setBlock(mx + 5, BASE_Y + 1, mz + 5, 33); setBlock(mx + 5, BASE_Y + 2, mz + 5, 33);
    setBlock(mx + 5, BASE_Y + 3, mz + 5, 25);
    scatterSurface(mx, mz, SUB_R - 1, cfg.surf, 32, 16, 3400 + mx);
  }
}

