/* ---- Greedy meshing tables ------------------------------------------------
   FACE_UV_DIR records which tangent axis drives the texture U/V for each face
   and whether that axis was mirrored by the old per-face mapping. AO_OFFSETS
   holds the four corner offsets (along the face tangents) used for ambient
   occlusion. */
const FACE_UV_DIR = [
  { uAxisB: true, flipU: false, flipV: true },  // +Y
  { uAxisB: true, flipU: false, flipV: false }, // -Y
  { uAxisB: true, flipU: true, flipV: false },  // +X
  { uAxisB: true, flipU: false, flipV: false }, // -X
  { uAxisB: false, flipU: false, flipV: false },// +Z
  { uAxisB: false, flipU: true, flipV: false }  // -Z
];
const AO_OFFSETS = FACES.map((F, f) => {
  const A = FACE_AXIS_A[f], B = FACE_AXIS_B[f];
  return F.v.map(v => [v[A] * 2 - 1, v[B] * 2 - 1]);
});
/* Maps a merged-quad corner (aFrac,bFrac) back to the matching FACES vertex,
   so the four per-vertex AO values stay attached to the right corners. */
const AO_INDEX = FACES.map((F, f) => {
  const A = FACE_AXIS_A[f], B = FACE_AXIS_B[f];
  const idx = new Uint8Array(4);
  for (let i = 0; i < 4; i++) idx[(F.v[i][A] << 1) | F.v[i][B]] = i;
  return idx;
});
const CHUNK_VOL = new Uint8Array(CH * CH * WORLD_H);
const CHUNK_MASK = new Uint32Array(CH * WORLD_H);
const QUAD_A = new Float32Array(4), QUAD_B = new Float32Array(4);
function buildChunk(cx, cz) {
  /* Deleting the current entry while iterating a Map is safe - the old code
     copied the whole map into an array first, which allocated on every chunk
     rebuild (bots place blocks constantly, so this ran a lot). */
  for (const [key, mesh] of bedMeshes) {
    const [bx, , bz] = key.split(',').map(Number);
    if (Math.floor(bx / CH) === cx && Math.floor(bz / CH) === cz) { scene.remove(mesh); bedMeshes.delete(key); }
  }
  for (const [key, mesh] of chestMeshes) {
    const [bx, , bz] = key.split(',').map(Number);
    if (Math.floor(bx / CH) === cx && Math.floor(bz / CH) === cz) {
      scene.remove(mesh);
      mesh.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      chestMeshes.delete(key);
    }
  }
  const positions = []; const normals = []; const colors = []; const uvs = []; const indices = []; const specs = []; const tiles = []; const glows = []; let vc = 0;
  const bedSpots = []; const chestSpots = [];
  const x0 = cx * CH; const z0 = cz * CH;
  const vol = CHUNK_VOL;
  const CH2 = CH * CH;

  /* One pass fills the local block volume and pulls out the entity blocks
     (beds/chests) and ladders, which stay as separate geometry. */
  for (let x = 0; x < CH; x++) {
    for (let z = 0; z < CH; z++) {
      const col = z * CH + x;
      const wx = x0 + x, wz = z0 + z;
      for (let y = 0; y < WORLD_H; y++) {
        const id = getBlock(wx, y, wz);
        vol[y * CH2 + col] = id;
        if (!id) continue;
        const def = BLOCKS[id]; if (!def) continue;
        /* Barrier blocks are collision-only: leave them out of the render
           volume so the cage is truly invisible (and casts no shadow). */
        if (def.barrier) { vol[y * CH2 + col] = 0; continue; }
        /* Beds and chests are entity meshes, not chunk geometry. Collect them
           here instead of rescanning the whole 12k-cell column afterwards. */
        if (def.bed) { if (getBlock(wx, y, wz - 1) !== id) bedSpots.push([wx, y, wz, id]); continue; }
        if (def.chest) { chestSpots.push([wx, y, wz, id]); continue; }
        if (def.ladder) {
          const nN = getBlock(wx, y, wz - 1), nS = getBlock(wx, y, wz + 1), nW = getBlock(wx - 1, y, wz), nE = getBlock(wx + 1, y, wz);
          const isWall = (nid) => nid && BLOCKS[nid] && !BLOCKS[nid].ladder;
          const T_OFF = 0.06, T_OFF2 = 0.94;
          const uvt = tileUV(T.ladder);
          let verts, nn;
          if (isWall(nN)) { verts = [[wx, y, wz + T_OFF], [wx + 1, y, wz + T_OFF], [wx + 1, y + 1, wz + T_OFF], [wx, y + 1, wz + T_OFF]]; nn = [0, 0, 1]; }
          else if (isWall(nS)) { verts = [[wx + 1, y, wz + T_OFF2], [wx, y, wz + T_OFF2], [wx, y + 1, wz + T_OFF2], [wx + 1, y + 1, wz + T_OFF2]]; nn = [0, 0, -1]; }
          else if (isWall(nW)) { verts = [[wx + T_OFF, y, wz + 1], [wx + T_OFF, y, wz], [wx + T_OFF, y + 1, wz], [wx + T_OFF, y + 1, wz + 1]]; nn = [1, 0, 0]; }
          else if (isWall(nE)) { verts = [[wx + T_OFF2, y, wz], [wx + T_OFF2, y, wz + 1], [wx + T_OFF2, y + 1, wz + 1], [wx + T_OFF2, y + 1, wz]]; nn = [-1, 0, 0]; }
          else { verts = [[wx, y, wz + T_OFF], [wx + 1, y, wz + T_OFF], [wx + 1, y + 1, wz + T_OFF], [wx, y + 1, wz + T_OFF]]; nn = [0, 0, 1]; }
          for (let i = 0; i < 4; i++) {
            positions.push(verts[i][0], verts[i][1], verts[i][2]);
            normals.push(nn[0], nn[1], nn[2]);
            colors.push(0.93, 0.93, 0.93); specs.push(0); glows.push(0);
            uvs.push(FACE_UV[i][0], FACE_UV[i][1]);
            tiles.push(uvt[0], uvt[1]);
          }
          indices.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3); vc += 4;
        }
      }
    }
  }

  /* Ambient-occlusion lookup that stays inside the chunk volume when it can,
     instead of going through the world Map for every sample. */
  const occAt = (lx, ly, lz) => {
    if (lx >= 0 && lx < CH && lz >= 0 && lz < CH && ly >= 0 && ly < WORLD_H) {
      const id = vol[ly * CH2 + lz * CH + lx];
      if (!id) return 0;
      const d = BLOCKS[id];
      return (d && !d.bed && !d.trans) ? 1 : 0;
    }
    return aoOccluder(x0 + lx, ly, z0 + lz);
  };

  /* Emit one merged quad. `key` packs block id, tile, specular level and the
     four AO values so only visually identical faces ever merge. */
  const pushQuad = (f, axis, sign, s, a, b, w, h, key) => {
    const tile = (key >>> 8) & 0xff;
    const spec = ((key >>> 16) & 0xff) / 255;
    const aoVals = [(key >>> 24) & 3, (key >>> 26) & 3, (key >>> 28) & 3, (key >>> 30) & 3];
    const lightDef = BLOCK_LIGHT[key & 0xff];
    const glow = lightDef ? (lightDef.glow == null ? 1 : lightDef.glow) : 0;
    const uvt = tileUV(tile);
    const n = FACES[f].n;
    const shade = FACES[f].shade;
    const aoIdx = AO_INDEX[f];
    const plane = s + (sign > 0 ? 1 : 0);
    const a1 = a + w, b1 = b + h;
    if (sign > 0) {
      QUAD_A[0] = a; QUAD_B[0] = b; QUAD_A[1] = a1; QUAD_B[1] = b; QUAD_A[2] = a1; QUAD_B[2] = b1; QUAD_A[3] = a; QUAD_B[3] = b1;
    } else {
      QUAD_A[0] = a; QUAD_B[0] = b; QUAD_A[1] = a; QUAD_B[1] = b1; QUAD_A[2] = a1; QUAD_B[2] = b1; QUAD_A[3] = a1; QUAD_B[3] = b;
    }
    const dir = FACE_UV_DIR[f];
    for (let i = 0; i < 4; i++) {
      const ca = QUAD_A[i], cb = QUAD_B[i];
      let px, py, pz;
      if (axis === 0) { px = x0 + plane; py = ca; pz = z0 + cb; }
      else if (axis === 1) { py = plane; pz = z0 + ca; px = x0 + cb; }
      else { pz = z0 + plane; px = x0 + ca; py = cb; }
      positions.push(px, py, pz);
      normals.push(n[0], n[1], n[2]);
      const k = glow ? 1 : shade * AO_LEVELS[aoVals[aoIdx[((ca === a ? 0 : 1) << 1) | (cb === b ? 0 : 1)]]];
      colors.push(k, k, k);
      specs.push(spec);
      glows.push(glow);
      const dA = ca - a, dB = cb - b;
      let u, v;
      if (dir.uAxisB) { u = dir.flipU ? h - dB : dB; v = dir.flipV ? w - dA : dA; }
      else { u = dir.flipU ? w - dA : dA; v = dir.flipV ? h - dB : dB; }
      uvs.push(u, v);
      tiles.push(uvt[0], uvt[1]);
    }
    indices.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
    vc += 4;
  };

  /* Walk one face direction: fill a 2D mask for each slice, then merge equal
     neighbours into the largest possible rectangles. */
  const sweepFace = (f) => {
    const axis = FACE_AXIS[f];
    const sign = FACES[f].n[axis];
    const Aaxis = FACE_AXIS_A[f], Baxis = FACE_AXIS_B[f];
    const dimN = axis === 1 ? WORLD_H : CH;
    const dimA = Aaxis === 1 ? WORLD_H : CH;
    const dimB = Baxis === 1 ? WORLD_H : CH;
    const mask = CHUNK_MASK;
    const n = FACES[f].n;
    const aoOff = AO_OFFSETS[f];
    const nSign = sign;
    for (let s = 0; s < dimN; s++) {
      const span = dimA * dimB;
      for (let i = 0; i < span; i++) mask[i] = 0;
      for (let b = 0; b < dimB; b++) {
        for (let a = 0; a < dimA; a++) {
          let lx, ly, lz, wx, wy, wz;
          if (axis === 0) { lx = s; ly = a; lz = b; wx = x0 + s; wy = a; wz = z0 + b; }
          else if (axis === 1) { ly = s; lz = a; lx = b; wx = x0 + b; wy = s; wz = z0 + a; }
          else { lz = s; lx = a; ly = b; wx = x0 + a; wy = b; wz = z0 + s; }
          const id = vol[ly * CH2 + lz * CH + lx];
          if (!id) continue;
          const def = BLOCKS[id];
          if (!def || def.bed || def.chest || def.ladder) continue;
          /* Face culling: identical transparent blocks hide each other; solid
             neighbours hide everything except beds/chests. */
          const nx = wx + n[0], ny = wy + n[1], nz = wz + n[2];
          let nid;
          if (nx >= x0 && nx < x0 + CH && nz >= z0 && nz < z0 + CH && ny >= 0 && ny < WORLD_H) {
            nid = vol[ny * CH2 + (nz - z0) * CH + (nx - x0)];
          } else {
            nid = getBlock(nx, ny, nz);
          }
          if (nid) {
            const ndef = BLOCKS[nid];
            if (!ndef) continue;
            if (!(ndef.bed || ndef.chest || (ndef.trans && ndef !== def))) continue;
          }
          const nlx = lx + n[0], nly = ly + n[1], nlz = lz + n[2];
          let ao0 = 3, ao1 = 3, ao2 = 3, ao3 = 3;
          for (let vi = 0; vi < 4; vi++) {
            const oa = aoOff[vi][0], ob = aoOff[vi][1];
            let s1x = nlx, s1y = nly, s1z = nlz;
            if (Aaxis === 0) s1x += oa; else if (Aaxis === 1) s1y += oa; else s1z += oa;
            let s2x = nlx, s2y = nly, s2z = nlz;
            if (Baxis === 0) s2x += ob; else if (Baxis === 1) s2y += ob; else s2z += ob;
            const ccx = s1x + (Baxis === 0 ? ob : 0);
            const ccy = s1y + (Baxis === 1 ? ob : 0);
            const ccz = s1z + (Baxis === 2 ? ob : 0);
            const s1 = occAt(s1x, s1y, s1z);
            const s2 = occAt(s2x, s2y, s2z);
            const cc = occAt(ccx, ccy, ccz);
            const ao = (s1 && s2) ? 0 : (3 - (s1 + s2 + cc));
            if (vi === 0) ao0 = ao; else if (vi === 1) ao1 = ao; else if (vi === 2) ao2 = ao; else ao3 = ao;
          }
          const specQ = Math.round((SPEC_BY_BLOCK[id] || 0) * 255);
          const tile = f === 0 ? def.tiles[0] : f === 1 ? def.tiles[1] : def.tiles[2];
          mask[b * dimA + a] = (id | (tile << 8) | (specQ << 16) | (ao0 << 24) | (ao1 << 26) | (ao2 << 28) | (ao3 << 30)) >>> 0;
        }
      }
      /* Greedy rectangle merge over the filled mask. */
      for (let b = 0; b < dimB; b++) {
        const row = b * dimA;
        for (let a = 0; a < dimA;) {
          const key = mask[row + a];
          if (!key) { a++; continue; }
          let w = 1;
          while (a + w < dimA && mask[row + a + w] === key) w++;
          let h = 1;
          grow: while (b + h < dimB) {
            const r = (b + h) * dimA;
            for (let k = 0; k < w; k++) if (mask[r + a + k] !== key) break grow;
            h++;
          }
          pushQuad(f, axis, nSign, s, a, b, w, h, key);
          for (let bb = 0; bb < h; bb++) {
            const r = (b + bb) * dimA;
            for (let aa = 0; aa < w; aa++) mask[r + a + aa] = 0;
          }
          a += w;
        }
      }
    }
  };
  for (let f = 0; f < 6; f++) sweepFace(f);

  const chunkKey = cx + ',' + cz;
  const old = chunkMeshes.get(chunkKey);
  if (old) { scene.remove(old); old.geometry.dispose(); chunkMeshes.delete(chunkKey); }
  if (vc > 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('aTile', new THREE.Float32BufferAttribute(tiles, 2));
    g.setAttribute('aSpec', new THREE.Float32BufferAttribute(specs, 1));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glows, 1));
    g.setIndex(indices); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, blockMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.customDepthMaterial = chunkDepthMat;
    /* Chunk meshes never move: skip the per-frame matrix update. */
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh); chunkMeshes.set(chunkKey, mesh);
  }
  for (const [x, y, z, id] of bedSpots) {
    const mesh = makeBedMesh(id);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    bedMeshes.set(x + ',' + y + ',' + z, mesh);
  }
  for (const [x, y, z, id] of chestSpots) {
    const mesh = makeChestMesh(id, x, z);
    mesh.position.set(x + 0.5, y, z + 0.5);
    scene.add(mesh);
    chestMeshes.set(x + ',' + y + ',' + z, mesh);
  }
}
/* Rebuilding a chunk scans 12k cells; never let a burst of edits (a bot
   bridge, an explosion) rebuild enough chunks in one frame to cause a hitch.
   Spend a small, fixed time budget per frame instead of a fixed chunk count. */
function processDirty(budgetMs) {
  if (!dirty.size) return;
  const budget = budgetMs == null ? 4.5 : budgetMs;
  const t0 = performance.now();
  for (const key of dirty) {
    const [cx, cz] = key.split(',').map(Number);
    buildChunk(cx, cz);
    dirty.delete(key);
    if (performance.now() - t0 >= budget) break;
  }
}

