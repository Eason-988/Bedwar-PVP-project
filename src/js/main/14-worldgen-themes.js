/* ------------------------------------------------------------------ */
/*  CLASSIC — marble acropolis                                         */
/* ------------------------------------------------------------------ */
function buildClassicTemple(cx, cz) {
  const y0 = BASE_Y;
  /* Three-tier stylobate: marble court, stone-brick terrace, marble podium. */
  for (let dx = -7; dx <= 7; dx++) for (let dz = -7; dz <= 7; dz++) {
    const edge = Math.max(Math.abs(dx), Math.abs(dz)) === 7;
    setBlock(cx + dx, y0, cz + dz, edge ? 38 : 40);
  }
  for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) setBlock(cx + dx, y0 + 1, cz + dz, 38);
  for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) setBlock(cx + dx, y0 + 2, cz + dz, 40);
  /* Grand staircase on all four sides. */
  for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let step = 0; step < 3; step++) {
      const d = 8 + step;
      for (let w = -2; w <= 2; w++) {
        const x = cx + dir[0] * d + (dir[0] ? 0 : w);
        const z = cz + dir[1] * d + (dir[1] ? 0 : w);
        setBlock(x, y0 + 2 - step, z, step === 2 ? 38 : 40);
      }
    }
  }
  /* Prismarine inlay in the podium floor. */
  for (let i = -3; i <= 3; i++) { setBlock(cx + i, y0 + 2, cz, 48); setBlock(cx, y0 + 2, cz + i, 48); }
  /* Pillars with capitals. */
  for (const px of [-4, 4]) for (const pz of [-4, 4]) {
    for (let h = 0; h < 5; h++) setBlock(cx + px, y0 + 3 + h, cz + pz, 38);
    setBlock(cx + px, y0 + 2, cz + pz, 38);
    setBlock(cx + px, y0 + 8, cz + pz, 40);
  }
  for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) {
    setBlock(cx + dx, y0 + 8, cz + dz, (Math.abs(dx) === 5 || Math.abs(dz) === 5) ? 38 : 40);
  }
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    setBlock(cx + dx, y0 + 9, cz + dz, (Math.abs(dx) === 3 || Math.abs(dz) === 3) ? 38 : 25);
  }
  setBlock(cx, y0 + 10, cz, 20);
  setBlock(cx, y0 + 11, cz, 51);
  /* White banners on the outside of the temple. */
  for (const pz of [-6, 6]) {
    for (let h = 3; h <= 6; h += 3) setBlock(cx - 5, y0 + h, cz + pz, 25);
    for (let h = 3; h <= 6; h += 3) setBlock(cx + 5, y0 + h, cz + pz, 25);
  }
}

function generateStandard() {
  const cfg = BASE_THEMES.standard;
  makeIsland(0, 0, MAIN_R, cfg.surf, cfg.sub);
  buildClassicTemple(0, 0);

  /* Four marble promenades and a plaza ring. */
  makePath(8, 0, 19, 0, 38, 1); makePath(-8, 0, -19, 0, 38, 1);
  makePath(0, 8, 0, 19, 38, 1); makePath(0, -8, 0, -19, 38, 1);
  for (let a = 0; a < 64; a++) {
    const ang = (a / 64) * Math.PI * 2;
    const x = Math.round(Math.cos(ang) * 13), z = Math.round(Math.sin(ang) * 13);
    if (Math.abs(x) < 4 || Math.abs(z) < 4) continue;
    setBlock(x, BASE_Y, z, a % 4 === 0 ? 25 : 40);
  }
  /* Emerald generators on the east/west promenade. */
  makeGenPad(11, 0, 40, 23, 'emerald', 15.0);
  makeGenPad(-11, 0, 40, 23, 'emerald', 15.0);
  /* Statues on the diagonals, facing the diamond outposts. */
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    makeStatue(sx * 13, sz * 13, 40, 25, 20);
  }
  for (const [tx, tz] of [[16, 9], [-16, 9], [16, -9], [-16, -9], [9, 16], [-9, 16], [9, -16], [-9, -16]]) makeTree(tx, BASE_Y + 1, tz, { height: 4 });
  for (const [lx, lz] of [[17, 0], [-17, 0], [0, 17], [0, -17]]) makeLampPost(lx, lz, 6, 20, 3);
  scatterSurface(0, 0, MAIN_R - 1, 1, 25, 30, 4100);
  scatterSurface(0, 0, MAIN_R - 1, 1, 40, 22, 4200);
  scatterSurface(0, 0, MAIN_R - 1, 1, 48, 8, 4300);

  for (const [mx, mz] of SUB_SPOTS) buildSubIsland('standard', mx, mz);
  for (const team of TEAMS) buildBaseTower(team, 'standard');
}

/* ------------------------------------------------------------------ */
/*  JUNGLE — giant central tree                                        */
/* ------------------------------------------------------------------ */
function buildGiantJungleTree(cx, cz) {
  const y0 = BASE_Y + 1;
  const LOG = 35, LEAF = 36, MOSS = 39;
  const trunkR = 2;
  for (let dx = -trunkR; dx <= trunkR; dx++) for (let dz = -trunkR; dz <= trunkR; dz++) {
    if (Math.abs(dx) + Math.abs(dz) > trunkR + 1) continue;
    for (let h = 0; h < 16; h++) setBlock(cx + dx, y0 + h, cz + dz, LOG);
  }
  const rnd = mulberry32(7101);
  for (let angle = 0; angle < 8; angle++) {
    const rad = (angle / 8) * Math.PI * 2;
    const len = 5 + ((rnd() * 3) | 0);
    for (let i = 0; i < len; i++) {
      const rx = Math.round(cx + Math.cos(rad) * i);
      const rz = Math.round(cz + Math.sin(rad) * i);
      const rootH = Math.max(1, Math.round((len - i) * 0.5));
      for (let h = 0; h < rootH; h++) setBlock(rx, y0 + h, rz, LOG);
      if (i > 1) setBlock(rx, y0, rz, MOSS);
    }
  }
  const branchAngles = [0.3, 1.6, 2.7, 4.0, 5.3];
  for (const ba of branchAngles) {
    const blen = 5 + ((rnd() * 3) | 0);
    const bh = 10 + ((rnd() * 3) | 0);
    let bx = cx, bz = cz, by = y0 + bh;
    for (let i = 0; i < blen; i++) {
      bx = cx + Math.round(Math.cos(ba) * i);
      bz = cz + Math.round(Math.sin(ba) * i);
      by = y0 + bh - Math.round(i * 0.3);
      setBlock(bx, by, bz, LOG);
      for (let lx = -1; lx <= 1; lx++) for (let ly = -1; ly <= 1; ly++) for (let lz = -1; lz <= 1; lz++) {
        if (lx === 0 && ly === 0 && lz === 0) continue;
        if (Math.abs(lx) + Math.abs(ly) + Math.abs(lz) > 2) continue;
        if (!getBlock(bx + lx, by + ly + 1, bz + lz)) setBlock(bx + lx, by + ly + 1, bz + lz, LEAF);
      }
    }
  }
  for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) {
    const d = Math.hypot(dx, dz);
    if (d > 6.2) continue;
    const hVariation = Math.round(Math.cos(d * 0.7) * 1.5);
    for (let h = 0; h < 3; h++) {
      if (!getBlock(cx + dx, y0 + 14 + h + hVariation, cz + dz)) setBlock(cx + dx, y0 + 14 + h + hVariation, cz + dz, LEAF);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 3;
    const vx = Math.round(cx + Math.cos(a) * r);
    const vz = Math.round(cz + Math.sin(a) * r);
    for (let vh = 8; vh < 13; vh++) if (!getBlock(vx, y0 + vh, vz)) setBlock(vx, y0 + vh, vz, LEAF);
  }
}

function generateJungle() {
  const cfg = BASE_THEMES.jungle;
  makeIsland(0, 0, MAIN_R, cfg.surf, cfg.sub);
  buildGiantJungleTree(0, 0);

  makePath(8, 0, 19, 0, 37, 1); makePath(-8, 0, -19, 0, 37, 1);
  makePath(0, 8, 0, 19, 37, 1); makePath(0, -8, 0, -19, 37, 1);
  makeGenPad(11, 0, 39, 23, 'emerald', 15.0);
  makeGenPad(-11, 0, 39, 23, 'emerald', 15.0);
  /* Hanging vine curtains around the canopy edge. */
  const vr = mulberry32(5150);
  for (let i = 0; i < 26; i++) {
    const a = vr() * Math.PI * 2, r = 6 + vr() * 6;
    const vx = Math.round(Math.cos(a) * r), vz = Math.round(Math.sin(a) * r);
    const top = BASE_Y + 8 + Math.floor(vr() * 4);
    for (let h = 0; h < 2 + Math.floor(vr() * 3); h++) if (!getBlock(vx, top - h, vz)) setBlock(vx, top - h, vz, 36);
  }
  /* Mushroom clusters (red caps on white stems). */
  for (const [mx2, mz2] of [[7, 7], [-7, 7], [7, -7], [-7, -7]]) {
    if (!getBlock(mx2, BASE_Y, mz2)) continue;
    setBlock(mx2, BASE_Y + 1, mz2, 25); setBlock(mx2, BASE_Y + 2, mz2, 9);
  }
  for (const [tx, tz] of [[16, 9], [-16, 9], [16, -9], [-16, -9], [9, 16], [-9, 16], [9, -16], [-9, -16]]) {
    makeTree(tx, BASE_Y + 1, tz, { logId: 35, leafId: 36, height: 4 });
  }
  for (const [lx, lz] of [[17, 0], [-17, 0], [0, 17], [0, -17]]) makeLampPost(lx, lz, 35, 23, 3);
  scatterSurface(0, 0, MAIN_R - 1, 1, 39, 46, 5100);
  scatterSurface(0, 0, MAIN_R - 1, 1, 37, 18, 5200);
  scatterSurface(0, 0, MAIN_R - 1, 1, 35, 10, 5300);

  for (const [mx, mz] of SUB_SPOTS) buildSubIsland('jungle', mx, mz);
  for (const team of TEAMS) buildBaseTower(team, 'jungle');
}

/* ------------------------------------------------------------------ */
/*  DESERT — step pyramid with emerald summit                          */
/* ------------------------------------------------------------------ */
function buildDesertPyramid(cx, cz) {
  const y0 = BASE_Y;
  for (let layer = 0; layer <= 6; layer++) {
    const half = 9 - layer;
    for (let dx = -half; dx <= half; dx++) for (let dz = -half; dz <= half; dz++) {
      setBlock(cx + dx, y0 + layer, cz + dz, 30);
    }
    if (layer === 2 || layer === 5) {
      for (let dx = -half; dx <= half; dx++) {
        setBlock(cx + dx, y0 + layer, cz - half, 26);
        setBlock(cx + dx, y0 + layer, cz + half, 26);
      }
    }
  }
  const topY = y0 + 6;
  for (const px of [-3, 3]) for (const pz of [-3, 3]) setBlock(cx + px, topY, cz + pz, 12);
  setBlock(cx, topY, cz, 51);
  setBlock(cx - 2, topY, cz, 23);
  setBlock(cx + 2, topY, cz, 23);
  generators.push(makeGen(new THREE.Vector3(cx - 1.5, topY + 1, cz + 0.5), 'emerald', 15.0));
  generators.push(makeGen(new THREE.Vector3(cx + 2.5, topY + 1, cz + 0.5), 'emerald', 15.0));
  /* Sandstone stairs on the inward face. */
  for (let step = 0; step < 6; step++) {
    const z = cz - 9 + step;
    for (let w = -1; w <= 1; w++) setBlock(cx + w, y0 + step, z, 30);
  }
  /* Hidden treasure chamber: a doorway on the +Z face leads to a gold hoard. */
  for (let z = cz + 9; z >= cz + 4; z--) { setBlock(cx, y0 + 1, z, 0); setBlock(cx, y0 + 2, z, 0); }
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    for (let h = 1; h <= 2; h++) setBlock(cx + dx, y0 + h, cz + dz, 0);
  }
  setBlock(cx - 1, y0 + 1, cz - 1, 20); setBlock(cx + 1, y0 + 1, cz - 1, 20);
  setBlock(cx, y0 + 1, cz - 1, 23);
  setBlock(cx - 1, y0 + 1, cz + 1, 20); setBlock(cx + 1, y0 + 1, cz + 1, 20);
  setBlock(cx, y0 + 1, cz + 1, 20);
  /* Mossy brick trim on the corners of the lowest two tiers. */
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    setBlock(cx + sx * 9, y0, cz + sz * 9, 50);
    setBlock(cx + sx * 8, y0 + 1, cz + sz * 8, 50);
  }
}

function generateDesert() {
  const cfg = BASE_THEMES.desert;
  makeIsland(0, 0, MAIN_R, cfg.surf, cfg.sub);
  buildDesertPyramid(0, 0);

  makePath(11, 0, 19, 0, 30, 1); makePath(-11, 0, -19, 0, 30, 1);
  makePath(0, 11, 0, 19, 30, 1); makePath(0, -11, 0, -19, 30, 1);
  /* Palm groves and cactus patches. */
  for (const [tx, tz] of [[15, 8], [-15, 8], [15, -8], [-15, -8], [8, 15], [-8, 15], [8, -15], [-8, -15]]) {
    makeTree(tx, BASE_Y + 1, tz, { logId: 35, leafId: 36, height: 5, spread: 2 });
  }
  for (const [cx2, cz2] of [[13, 13], [-13, 13], [13, -13], [-13, -13]]) {
    if (getBlock(cx2, BASE_Y, cz2) !== 5) continue;
    setBlock(cx2, BASE_Y + 1, cz2, 31);
    setBlock(cx2, BASE_Y + 2, cz2, 31);
  }
  /* Weathered brick ruins. */
  const rr = mulberry32(6200);
  for (const [rx, rz] of [[6, -14], [-6, 14], [14, 6], [-14, -6]]) {
    for (let h = 1; h <= 3; h++) {
      if (rr() < 0.2) continue;
      setBlock(rx, BASE_Y + h, rz, h === 3 ? 50 : 30);
    }
    if (getBlock(rx + 1, BASE_Y, rz)) setBlock(rx + 1, BASE_Y + 1, rz, 30);
    if (getBlock(rx, BASE_Y, rz + 1)) setBlock(rx, BASE_Y + 1, rz + 1, 50);
  }
  for (const [lx, lz] of [[17, 0], [-17, 0], [0, 17], [0, -17]]) makeLampPost(lx, lz, 30, 20, 3);
  scatterSurface(0, 0, MAIN_R - 1, 5, 30, 56, 6100);
  scatterSurface(0, 0, MAIN_R - 1, 5, 26, 25, 6200);
  scatterSurface(0, 0, MAIN_R - 1, 5, 50, 10, 6300);

  for (const [mx, mz] of SUB_SPOTS) buildSubIsland('desert', mx, mz);
  for (const team of TEAMS) buildBaseTower(team, 'desert');
}

/* ------------------------------------------------------------------ */
/*  WINTER — frozen keep                                               */
/* ------------------------------------------------------------------ */
function buildWinterKeep(cx, cz) {
  const y0 = BASE_Y;
  for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) setBlock(cx + dx, y0, cz + dz, 34);
  for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) {
    if (!(Math.abs(dx) === 6 || Math.abs(dz) === 6)) continue;
    for (let h = 1; h <= 4; h++) setBlock(cx + dx, y0 + h, cz + dz, (h % 3 === 0) ? 32 : 38);
  }
  for (const px of [-5, 5]) for (const pz of [-5, 5]) {
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (let h = 1; h <= 8; h++) setBlock(cx + px + dx, y0 + h, cz + pz + dz, (h % 4 === 0) ? 32 : 33);
      setBlock(cx + px + dx, y0 + 9, cz + pz + dz, 33);
    }
    for (let h = 9; h <= 10; h++) setBlock(cx + px, y0 + h, cz + pz, 32);
  }
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    if (Math.abs(dx) === 3 || Math.abs(dz) === 3) {
      for (let h = 1; h <= 6; h++) setBlock(cx + dx, y0 + h, cz + dz, 38);
    }
  }
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) setBlock(cx + dx, y0 + 7, cz + dz, 34);
  setBlock(cx, y0 + 8, cz, 20);
  setBlock(cx, y0 + 9, cz, 32);
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) setBlock(cx + dx, y0 + 7, cz + dz, 33);
}

function generateWinter() {
  const cfg = BASE_THEMES.winter;
  makeIsland(0, 0, MAIN_R, cfg.surf, cfg.sub);
  buildWinterKeep(0, 0);

  makePath(11, 0, 19, 0, 34, 1); makePath(-11, 0, -19, 0, 34, 1);
  makePath(0, 11, 0, 19, 34, 1); makePath(0, -11, 0, -19, 34, 1);
  makeGenPad(11, 0, 34, 23, 'emerald', 15.0);
  makeGenPad(-11, 0, 34, 23, 'emerald', 15.0);
  for (const [tx, tz] of [[16, 9], [-16, 9], [16, -9], [-16, -9], [9, 16], [-9, 16], [9, -16], [-9, -16]]) {
    makeTree(tx, BASE_Y + 1, tz, { logId: 46, leafId: 8, height: 4 });
  }
  /* Ice spikes around the outer ring. */
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = 15;
    const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    if (!getBlock(x, BASE_Y, z)) continue;
    for (let h = 1; h <= 4; h++) setBlock(x, BASE_Y + h, z, 34);
    setBlock(x, BASE_Y + 5, z, 33);
    setBlock(x, BASE_Y + 6, z, 32);
  }
  /* Igloo with a little arched entrance. */
  const ix = 12, iz = 12;
  if (getBlock(ix, BASE_Y, iz)) {
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.hypot(dx, dz) > 2.4 || (dx === 0 && dz === 2)) continue;
      setBlock(ix + dx, BASE_Y + 1, iz + dz, 33);
      if (Math.abs(dx) === 2 || Math.abs(dz) === 2) setBlock(ix + dx, BASE_Y + 2, iz + dz, 33);
    }
    setBlock(ix, BASE_Y + 3, iz, 32);
    setBlock(ix, BASE_Y + 2, iz, 20);
    setBlock(ix, BASE_Y, iz, 33);
  }
  for (const [lx, lz] of [[17, 0], [-17, 0], [0, 17], [0, -17]]) makeLampPost(lx, lz, 42, 20, 3);
  scatterSurface(0, 0, MAIN_R - 1, 33, 34, 58, 7100);
  scatterSurface(0, 0, MAIN_R - 1, 33, 32, 32, 7200);

  for (const [mx, mz] of SUB_SPOTS) buildSubIsland('winter', mx, mz);
  for (const team of TEAMS) buildBaseTower(team, 'winter');
}


