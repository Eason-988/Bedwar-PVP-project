/* ============================================================================
   6. CHUNK MESHING & WORLD STORAGE
   ========================================================================== */
const previewContainer = document.getElementById('invPreview');
const INV_PREVIEW_W = 160, INV_PREVIEW_H = 220;
const invPreviewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
invPreviewRenderer.setPixelRatio(1.5); invPreviewRenderer.setSize(INV_PREVIEW_W, INV_PREVIEW_H);
invPreviewRenderer.outputColorSpace = THREE.SRGBColorSpace;
invPreviewRenderer.toneMapping = THREE.ACESFilmicToneMapping; invPreviewRenderer.toneMappingExposure = 1.05;
invPreviewRenderer.domElement.style.width = INV_PREVIEW_W + 'px'; invPreviewRenderer.domElement.style.height = INV_PREVIEW_H + 'px';
previewContainer.appendChild(invPreviewRenderer.domElement);
const invPreviewScene = new THREE.Scene();
/* Wide enough to fit the whole 1.8-block-tall model with a little headroom. */
const invPreviewCamera = new THREE.PerspectiveCamera(36, INV_PREVIEW_W / INV_PREVIEW_H, 0.1, 10);
invPreviewCamera.position.set(0, 0.95, 3.35); invPreviewCamera.lookAt(0, 0.95, 0);
invPreviewScene.add(new THREE.AmbientLight(0xffffff, 0.85));
const invPreviewLight = new THREE.DirectionalLight(0xffffff, 0.75); invPreviewLight.position.set(1.2, 2.2, 1.5); invPreviewScene.add(invPreviewLight);
const invPreviewLight2 = new THREE.DirectionalLight(0xffffff, 0.35); invPreviewLight2.position.set(-1, 0.4, -1); invPreviewScene.add(invPreviewLight2);
invPreviewScene.environment = buildEnvMap(invPreviewRenderer);

const boxMatCache = new Map();
function getBoxMat(hex) { let m = boxMatCache.get(hex); if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 }); boxMatCache.set(hex, m); } return m; }
function makeBox(w, h, d, color) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getBoxMat(color)); }
const WORLD_H = 48, CH = 16, BASE_Y = 20;
let world = new Map();
/* Numeric voxel keys. The old string key ("x,y,z") allocated and hashed a new
   string for every single block lookup - and chunk meshing performs millions
   of lookups per rebuild. Packing the coordinates into one integer removes
   that allocation entirely and is several times faster.
   Range: x,z in [-512, 511], y in [-64, 63] (maps stay well inside this). */
const wk = (x, y, z) => ((x + 512) * 128 + (y + 64)) * 1024 + (z + 512);
const getBlock = (x, y, z) => world.get(((x + 512) * 128 + (y + 64)) * 1024 + (z + 512)) || 0;
/* Voxels that belong to the generated map itself (islands, keeps, decorations).
   Bed Wars maps are indestructible: only blocks placed by players/bots during
   the match can be mined. Filled while a world is being generated (see
   _protectingMap) and cleared with the world. Beds stay breakable by the bed
   logic even though they live in this set. */
const mapProtected = new Set();
/* Emissive block positions (packed voxel key -> block id). Kept in sync by
   setBlock, so the light pool never has to scan the world. */
const lightEmitters = new Map();
let _protectingMap = false;
function setBlock(x, y, z, id) {
  const key = ((x + 512) * 128 + (y + 64)) * 1024 + (z + 512);
  if (id) {
    world.set(key, id);
    if (_protectingMap) mapProtected.add(key);
  } else {
    world.delete(key);
    if (_protectingMap) mapProtected.delete(key);
  }
  if (BLOCK_LIGHT[id]) lightEmitters.set(key, id); else lightEmitters.delete(key);
}
const dirty = new Set();
function markDirty(x, y, z) {
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
  dirty.add(cx + ',' + cz);
  const mx = ((x % CH) + CH) % CH, mz = ((z % CH) + CH) % CH;
  if (mx === 0) dirty.add((cx - 1) + ',' + cz);
  if (mx === CH - 1) dirty.add((cx + 1) + ',' + cz);
  if (mz === 0) dirty.add(cx + ',' + (cz - 1));
  if (mz === CH - 1) dirty.add(cx + ',' + (cz + 1));
}
/* ---- Pooled block lights ------------------------------------------------
   A handful of point lights follow the nearest emissive blocks to the
   camera. One real light per lantern would be far too many for a forward
   renderer; six covers everything close enough to matter. */
const BLOCK_LIGHT_POOL_SIZE = 6;
const blockLightPool = [];
for (let i = 0; i < BLOCK_LIGHT_POOL_SIZE; i++) { const l = new THREE.PointLight(0xffffff, 0, 12, 2); l.castShadow = false; scene.add(l); blockLightPool.push(l); }
let _lightPoolCooldown = 0;
const _lightCandidates = [];
function updateBlockLights(dt) {
  _lightPoolCooldown -= dt;
  if (_lightPoolCooldown > 0) return;
  _lightPoolCooldown = 0.12;
  _lightCandidates.length = 0;
  if (lightEmitters.size) {
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (const [key, id] of lightEmitters) {
      /* Unpack wk(x, y, z): z is 10 bits, y 7 bits, x the rest. */
      const z = (key & 1023) - 512;
      const t = (key - (key & 1023)) / 1024;
      const y = (t & 127) - 64;
      const x = (t - (t & 127)) / 128 - 512;
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dz = z + 0.5 - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1024) _lightCandidates.push([d2, x, y, z, id]);
    }
    _lightCandidates.sort((a, b) => a[0] - b[0]);
  }
  for (let i = 0; i < blockLightPool.length; i++) {
    const l = blockLightPool[i], c = _lightCandidates[i];
    if (!c) { l.intensity = 0; continue; }
    const info = BLOCK_LIGHT[c[4]];
    l.position.set(c[1] + 0.5, c[2] + 0.5, c[3] + 0.5);
    l.color.setHex(info.color);
    l.distance = info.range;
    /* Fade out at the edge of the pool so lights don't pop when the set of
       nearest emitters changes. */
    l.intensity = info.power * clamp(1 - Math.sqrt(c[0]) / 32, 0, 1);
  }
}
const FACES = [
  { n: [0, 1, 0], shade: 1.00, v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], shade: 0.62, v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [1, 0, 0], shade: 0.88, v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], shade: 0.88, v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 0, 1], shade: 0.93, v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], shade: 0.93, v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }
];
const FACE_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const FACE_AXIS = FACES.map(F => F.n[0] !== 0 ? 0 : (F.n[1] !== 0 ? 1 : 2));
const FACE_AXIS_A = FACE_AXIS.map(a => (a + 1) % 3);
const FACE_AXIS_B = FACE_AXIS.map(a => (a + 2) % 3);
const blockMat = new THREE.MeshStandardMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5, side: THREE.FrontSide, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.55 });
/* Greedy meshing merges many block faces into one large quad, so the atlas UV
   can no longer be baked per vertex. Each vertex carries the atlas origin of
   its tile (`aTile`) and the shader repeats that single tile across the merged
   quad with fract(). The atlas uses NearestFilter and no mipmaps, so this stays
   crisp and does not bleed into neighbouring tiles. */
/* Baked into the shader source: a uniform would also work, but a literal keeps
   the tiling independent of material/uniform plumbing. */
const TILE_UV_SIZE = (1 / TPR - 1 / ATLAS).toFixed(8);
/* Shared by the visible block shader and the shadow depth shader below. */
const TILED_MAP_FRAGMENT = '#ifdef USE_MAP\n' +
  '\tvec4 sampledDiffuseColor = texture2D( map, vTileData.xy + fract( vTileData.zw ) * ' + TILE_UV_SIZE + ' );\n' +
  '\tdiffuseColor *= sampledDiffuseColor;\n' +
  '#endif';
const TILED_UV_VERTEX = '#include <uv_vertex>\n\tvTileData = vec4(aTile, uv);';
blockMat.onBeforeCompile = (shader) => {
  shader.vertexShader = 'attribute float aSpec;\nattribute float aGlow;\nattribute vec2 aTile;\nvarying float vSpec;\nvarying float vGlow;\nvarying vec4 vTileData;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvSpec = aSpec;\n\tvGlow = aGlow;');
  /* The quad-local uv is passed through untouched (xy = atlas tile origin,
     zw = uv). The wrap has to happen per *fragment*: both ends of a merged
     quad sit on whole numbers, so fract() in the vertex shader collapses them
     to the same value and stretches a single tile across the whole quad. */
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', TILED_UV_VERTEX);
  shader.fragmentShader = 'varying float vSpec;\nvarying float vGlow;\nvarying vec4 vTileData;\n' + shader.fragmentShader;
  /* onBeforeCompile still sees the raw `#include` directives (three resolves
     them later), so the lookup has to be replaced at the include, not at the
     final texture2D() call. Mirrors three r160's map_fragment. */
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', TILED_MAP_FRAGMENT);
  /* Self-lit blocks (lanterns, glowstone) add their own texture colour as
     emission, on top of whatever the scene lights do to them. */
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vGlow * diffuseColor.rgb;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, 0.13, vSpec);');
  shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor = mix(metalnessFactor, 0.78, vSpec);');
};
/* blockMat is alpha-tested, so three's shadow pass derives a depth material that
   samples the same atlas. That shader reads the geometry's raw `uv`, which greedy
   meshing replaced with quad-local coordinates - the alpha test would then cut
   against the whole atlas and punch striped holes in every shadow caster. Chunk
   meshes therefore get an explicit depth material with the same tiling. */
const chunkDepthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlasTex, alphaTest: 0.5 });
chunkDepthMat.onBeforeCompile = (shader) => {
  shader.vertexShader = 'attribute vec2 aTile;\nvarying vec4 vTileData;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', TILED_UV_VERTEX);
  shader.fragmentShader = 'varying vec4 vTileData;\n' + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', TILED_MAP_FRAGMENT);
};
const chunkMeshes = new Map();
const bedMeshes = new Map();
const chestMeshes = new Map();
const chestMat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.82, metalness: 0.10, envMapIntensity: 0.45 });
function makeChestPlate(w, h, tile) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv; const col = tile % TPR, row = Math.floor(tile / TPR);
  const e = 0.5 / ATLAS;
  uv.setXY(0, col / TPR + e, 1 - (row + 1) / TPR + e); uv.setXY(1, (col + 1) / TPR - e, 1 - (row + 1) / TPR + e);
  uv.setXY(2, col / TPR + e, 1 - row / TPR - e); uv.setXY(3, (col + 1) / TPR - e, 1 - row / TPR - e);
  uv.needsUpdate = true;
  return new THREE.Mesh(geo, chestMat);
}
function makeTexturedBox(w, h, d, def) {
  const geo = new THREE.BoxGeometry(w, h, d);
  applyBlockFaceUVs(geo, def);
  const m = new THREE.Mesh(geo, chestMat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function chestFacingAngle(x, z) {
  for (const t of TEAMS) {
    if (Math.abs(x - t.x) <= 10 && Math.abs(z - t.z) <= 10) return -Math.sign(t.x) * Math.PI / 2;
  }
  return 0;
}
function makeChestMesh(blockId, x, z) {
  const def = BLOCKS[blockId];
  const g = new THREE.Group();
  const body = makeTexturedBox(0.94, 0.58, 0.94, def);
  body.position.set(0, 0.29, 0); g.add(body);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.58, -0.47);
  const lid = makeTexturedBox(0.94, 0.36, 0.94, def);
  lid.position.set(0, 0.18, 0.47);
  lidPivot.add(lid);
  g.add(lidPivot);
  const frontTile = def.chestType === 'ender' ? T.ender_chest_front : T.chest_front;
  const plate = makeChestPlate(0.72, 0.38, frontTile);
  plate.position.set(0, 0.30, 0.472); g.add(plate);
  const latch = makeBox(0.17, 0.15, 0.035, def.chestType === 'ender' ? 0x7ff5e8 : 0x9a9a9a);
  latch.position.set(0, 0.45, 0.492); g.add(latch);
  if (def.chestType === 'ender') {
    const gem = makeBox(0.22, 0.06, 0.02, 0x2ba99a);
    gem.position.set(0, 0.66, 0.49); g.add(gem);
  }
  g.rotation.y = chestFacingAngle(x, z);
  g.userData.lid = lidPivot;
  g.userData.openTarget = 0;
  g.userData.chestType = def.chestType;
  return g;
}
function updateChestAnimations(dt) {
  const k = Math.min(1, dt * 14);
  for (const mesh of chestMeshes.values()) {
    const lid = mesh.userData.lid;
    if (!lid) continue;
    const target = (mesh.userData.openTarget || 0) * -1.25;
    lid.rotation.x += (target - lid.rotation.x) * k;
  }
}
function makeBedMesh(blockId) {
  const def = BLOCKS[blockId];
  const team = TEAMS.find(t => t.name === def.bed);
  const teamColor = team ? team.hex : 0xb02e26;
  const pillowColor = new THREE.Color(teamColor).lerp(new THREE.Color(0xffffff), 0.55).getHex();
  const g = new THREE.Group();
  const pillarPos = [[0.09, 0.09], [0.91, 0.09], [0.09, 1.91], [0.91, 1.91]];
  for (const [px, pz] of pillarPos) { const p = makeBox(0.14, 0.25, 0.14, 0x8b6a3f); p.position.set(px, 0.125, pz); g.add(p); const capB = makeBox(0.16, 0.03, 0.16, 0x6b4f2c); capB.position.set(px, 0.265, pz); g.add(capB); }
  const basePlate = makeBox(1.0, 0.12, 2.0, 0x5a3f24); basePlate.position.set(0.5, 0.31, 1.0); g.add(basePlate);
  const frame = makeBox(0.94, 0.05, 1.94, 0x8b6a3f); frame.position.set(0.5, 0.395, 1.0); g.add(frame);
  const mattress = makeBox(0.84, 0.14, 1.84, teamColor); mattress.position.set(0.5, 0.49, 1.0); g.add(mattress);
  const pillow = makeBox(0.70, 0.08, 0.50, pillowColor); pillow.position.set(0.5, 0.60, 1.55); g.add(pillow);
  const pillowTop = makeBox(0.64, 0.01, 0.44, 0xffffff); pillowTop.position.set(0.5, 0.645, 1.55); g.add(pillowTop);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
const AO_LEVELS = [0.58, 0.74, 0.89, 1.0];
function aoOccluder(x, y, z) { const id = getBlock(x, y, z); if (!id) return 0; const d = BLOCKS[id]; return (d && !d.bed && !d.trans) ? 1 : 0; }
