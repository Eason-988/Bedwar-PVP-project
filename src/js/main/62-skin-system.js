/* ============================================================================
   24. SKIN SYSTEM
   ========================================================================== */
const SKIN_TEX_W = 64, SKIN_TEX_H = 64;
function skinPart(u, v, w, h, d) { return { right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h], top: [u + d, v, w, d], bottom: [u + d + w, v, w, d] }; }
const SKIN_LAYOUTS = { head: skinPart(0, 0, 8, 8, 8), hat: skinPart(32, 0, 8, 8, 8), body: skinPart(16, 16, 8, 12, 4), jacket: skinPart(16, 32, 8, 12, 4), rightArm: skinPart(40, 16, 4, 12, 4), leftArm: skinPart(32, 48, 4, 12, 4), rightSleeve: skinPart(40, 32, 4, 12, 4), leftSleeve: skinPart(48, 48, 4, 12, 4), rightLeg: skinPart(0, 16, 4, 12, 4), leftLeg: skinPart(16, 48, 4, 12, 4), rightPants: skinPart(0, 32, 4, 12, 4), leftPants: skinPart(0, 48, 4, 12, 4) };
const SKIN_LAYOUTS_SLIM = { rightArm: skinPart(40, 16, 3, 12, 4), leftArm: skinPart(32, 48, 3, 12, 4), rightSleeve: skinPart(40, 32, 3, 12, 4), leftSleeve: skinPart(48, 48, 3, 12, 4) };
function detectSlimSkin(canvas) { const ctx = canvas.getContext('2d'); try { const d = ctx.getImageData(54, 20, 1, 1).data; return d[3] === 0; } catch (e) { return false; } }
const SKIN_CORNERS = { px: [[0, 0], [1, 0], [0, 1], [1, 1]], nx: [[0, 0], [1, 0], [0, 1], [1, 1]], py: [[1, 1], [0, 1], [1, 0], [0, 0]], ny: [[1, 0], [0, 0], [1, 1], [0, 1]], pz: [[0, 0], [1, 0], [0, 1], [1, 1]], nz: [[0, 0], [1, 0], [0, 1], [1, 1]] };
function applyFaceUV(geo, faceIdx, region, corners, texW, texH) { const rx = region[0], ry = region[1], rw = region[2], rh = region[3]; const uv = geo.attributes.uv; for (let i = 0; i < 4; i++) { const c = corners[i]; uv.setXY(faceIdx * 4 + i, (rx + c[0] * rw) / texW, 1 - (ry + c[1] * rh) / texH); } uv.needsUpdate = true; }
function applySkinUVsToBox(geo, layout, texW, texH) { applyFaceUV(geo, 0, layout.right, SKIN_CORNERS.px, texW, texH); applyFaceUV(geo, 1, layout.left, SKIN_CORNERS.nx, texW, texH); applyFaceUV(geo, 2, layout.top, SKIN_CORNERS.py, texW, texH); applyFaceUV(geo, 3, layout.bottom, SKIN_CORNERS.ny, texW, texH); applyFaceUV(geo, 4, layout.back, SKIN_CORNERS.pz, texW, texH); applyFaceUV(geo, 5, layout.front, SKIN_CORNERS.nz, texW, texH); }
function makeSkinnedBox(w, h, d, layout, mat, inflate) { const e = inflate || 0; const geo = new THREE.BoxGeometry(w + e * 2, h + e * 2, d + e * 2); applySkinUVsToBox(geo, layout, SKIN_TEX_W, SKIN_TEX_H); return new THREE.Mesh(geo, mat); }
const ARMOR_MAT_PROPS = { leather: { roughness: 0.90, metalness: 0.02, envInt: 0.40, opacity: 1.00 }, chainmail: { roughness: 0.72, metalness: 0.55, envInt: 1.05, opacity: 1.00 }, gold: { roughness: 0.20, metalness: 1.00, envInt: 1.30, opacity: 1.00 }, iron: { roughness: 0.40, metalness: 0.94, envInt: 1.10, opacity: 1.00 }, diamond: { roughness: 0.06, metalness: 0.14, envInt: 2.30, opacity: 0.78, emissive: 0x0e5f56, emissiveIntensity: 0.32 } };
const armorMatCache = []; const armorMatGlintCache = [];
const ARMOR_PLACEHOLDER_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.1 });
function makeArmorAlbedo(tier) { const S = 32; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'); const [base, dark, light] = tier.col; g.fillStyle = base; g.fillRect(0, 0, S, S); const rnd = mulberry32(9000 + tier.tier * 131); g.globalAlpha = 0.30; for (let i = 0; i < 520; i++) { const px = (rnd() * S) | 0, py = (rnd() * S) | 0; const r = rnd(); g.fillStyle = r < 0.34 ? dark : (r < 0.68 ? light : base); g.fillRect(px, py, 1, 1); } g.globalAlpha = 1; const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex; }
function makeArmorRoughness(tier) { const S = 32; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'); g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, S, S); const rnd = mulberry32(17000 + tier.tier * 77); for (let i = 0; i < 260; i++) { const px = (rnd() * S) | 0, py = (rnd() * S) | 0; const v = 150 + ((rnd() * 105) | 0); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(px, py, 1, 1); } const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex; }

/* Chainmail weave: a tileable grid of interlocking rings, drawn as chunky pixels so it
   reads as mail next to the smooth plates of the other tiers. Shared geometry is used to
   build the albedo, roughness and normal maps so all three line up exactly. */
const CHAIN_TEX_SIZE = 64, CHAIN_LINK_STEP = 8;
function forEachChainLinkPixel(cb) {
  const S = CHAIN_TEX_SIZE, step = CHAIN_LINK_STEP;
  for (let j = 0; j < S / step; j++) {
    for (let i = 0; i < S / step; i++) {
      const cx = step / 2 + i * step + ((j & 1) ? step / 2 : 0);
      const cy = step / 2 + j * step;
      for (let oy = -4; oy <= 4; oy++) for (let ox = -4; ox <= 4; ox++) {
        const d = Math.sqrt(ox * ox + oy * oy);
        if (d > 3.7 || d < 1.3) continue;
        cb((((cx + ox) % S) + S) % S, (((cy + oy) % S) + S) % S, d, ox, oy);
      }
    }
  }
}
function chainTexMake(cv) {
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
function makeChainmailAlbedo() {
  const S = CHAIN_TEX_SIZE;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  // Gaps between and inside the rings are left transparent, so the layer beneath shows through.
  g.clearRect(0, 0, S, S);
  forEachChainLinkPixel((x, y, d, ox, oy) => {
    const lit = -ox - oy; // each ring is lit from the top-left
    let col;
    if (d < 1.9) col = CHAIN_COL.deep;
    else if (lit > 2.4) col = CHAIN_COL.hi;
    else if (lit > 0.2) col = CHAIN_COL.light;
    else if (lit > -2.4) col = CHAIN_COL.base;
    else col = CHAIN_COL.mid;
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  });
  // pin-head rivets where links overlap
  const step = CHAIN_LINK_STEP;
  for (let j = 0; j < S / step; j++) for (let i = 0; i < S / step; i++) {
    const cx = step / 2 + i * step + ((j & 1) ? step / 2 : 0);
    const cy = step / 2 + j * step;
    g.fillStyle = '#ffffff';
    g.fillRect(((cx - 2) % S + S) % S, ((cy - 2) % S + S) % S, 1, 1);
  }
  const tex = chainTexMake(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeChainmailRoughness() {
  const S = CHAIN_TEX_SIZE;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, S, S); // the gaps catch no light
  forEachChainLinkPixel((x, y, d, ox, oy) => {
    const lit = -ox - oy;
    const v = d < 1.9 ? 168 : (lit > 0 ? 92 : 132);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
  });
  return chainTexMake(cv);
}
function makeChainmailNormal() {
  const S = CHAIN_TEX_SIZE;
  const height = new Float32Array(S * S);
  forEachChainLinkPixel((x, y, d) => {
    const t = 1 - Math.abs(d - 2.5) / 1.25; // rounded tube cross-section
    if (t <= 0) return;
    const h = Math.sqrt(t);
    if (h > height[y * S + x]) height[y * S + x] = h;
  });
  const at = (x, y) => height[(((y % S) + S) % S) * S + (((x % S) + S) % S)];
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const img = g.createImageData(S, S);
  const strength = 2.2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = at(x + 1, y) - at(x - 1, y);
    const dy = at(x, y + 1) - at(x, y - 1);
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    const o = (y * S + x) * 4;
    img.data[o] = (nx * inv * 0.5 + 0.5) * 255;
    img.data[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
    img.data[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return chainTexMake(cv); // normal maps stay in linear colour space
}
function getArmorMaterial(tierIdx) {
  if (armorMatCache[tierIdx]) return armorMatCache[tierIdx];
  const tier = ARMOR_TIERS[tierIdx]; if (!tier) return ARMOR_PLACEHOLDER_MAT;
  const props = ARMOR_MAT_PROPS[tier.key] || ARMOR_MAT_PROPS.iron;
  const isChain = tier.key === 'chainmail';
  const params = { map: isChain ? makeChainmailAlbedo() : makeArmorAlbedo(tier), roughnessMap: isChain ? makeChainmailRoughness() : makeArmorRoughness(tier), color: 0xffffff, roughness: props.roughness, metalness: props.metalness, envMapIntensity: props.envInt, transparent: props.opacity < 1, opacity: props.opacity, depthWrite: true, side: THREE.FrontSide };
  if (isChain) { params.alphaTest = 0.5; params.normalMap = makeChainmailNormal(); params.normalScale = new THREE.Vector2(1.15, 1.15); }
  const mat = new THREE.MeshStandardMaterial(params);
  if (props.emissive) { mat.emissive = new THREE.Color(props.emissive); mat.emissiveIntensity = props.emissiveIntensity || 0.25; }
  armorMatCache[tierIdx] = mat; return mat;
}
function getArmorMaterialGlint(tierIdx) { if (armorMatGlintCache[tierIdx]) return armorMatGlintCache[tierIdx]; const base = getArmorMaterial(tierIdx); const m = base.clone(); m.emissive = new THREE.Color(0x6a2ea0); m.emissiveIntensity = 0.35; markGlint(m); armorMatGlintCache[tierIdx] = m; return m; }
const SKIN = 0xe8b48c, SHIRT = 0x3ea34a, PANTS = 0x35509e;
/* Armour textures are mapped in world space instead of restarting at 0..1 on every box:
   that keeps one continuous weave across the chest, belly and shoulder plates, with no
   shrunken duplicate of the pattern on the overlay panels and no stretched links. */
const ARMOR_UV_SCALE = 2.5;
function applyArmorBoxUVs(geo, w, h, d, cx, cy, cz) {
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  const O = 64;
  for (let f = 0; f < 6; f++) {
    let ua, va, us = 1, vs = 1;
    if (f === 0) { ua = 2; va = 1; us = -1; }        // +X: u = -z, v = y
    else if (f === 1) { ua = 2; va = 1; }            // -X: u = +z, v = y
    else if (f === 2) { ua = 0; va = 2; vs = -1; }   // +Y: u = x, v = -z
    else if (f === 3) { ua = 0; va = 2; }            // -Y: u = x, v = z
    else if (f === 4) { ua = 0; va = 1; }            // +Z: u = x, v = y
    else { ua = 0; va = 1; us = -1; }                // -Z: u = -x, v = y
    for (let i = 0; i < 4; i++) {
      const vi = f * 4 + i;
      const c = [pos.getX(vi), pos.getY(vi), pos.getZ(vi)];
      const o = [cx, cy, cz];
      uv.setXY(vi, (c[ua] * us + o[ua] + O) * ARMOR_UV_SCALE, (c[va] * vs + o[va] + O) * ARMOR_UV_SCALE);
    }
  }
  uv.needsUpdate = true;
}
function makeArmorBox(w, h, d, x, y, z, mat) { const geo = new THREE.BoxGeometry(w, h, d); applyArmorBoxUVs(geo, w, h, d, x, y, z); const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.userData.isArmor = true; return mesh; }
function makeHelmetPiece() { const mat = ARMOR_PLACEHOLDER_MAT; const g = new THREE.Group(); g.userData.isArmor = true; g.visible = false; g.add(makeArmorBox(0.58, 0.20, 0.58, 0, 0.43, 0, mat)); g.add(makeArmorBox(0.58, 0.34, 0.07, 0, 0.19, 0.255, mat)); g.add(makeArmorBox(0.07, 0.40, 0.46, -0.295, 0.2, 0.04, mat)); g.add(makeArmorBox(0.07, 0.40, 0.46, 0.295, 0.2, 0.04, mat)); g.add(makeArmorBox(0.58, 0.08, 0.07, 0, 0.36, -0.26, mat)); g.add(makeArmorBox(0.07, 0.14, 0.16, -0.255, 0.04, -0.16, mat)); g.add(makeArmorBox(0.07, 0.14, 0.16, 0.255, 0.04, -0.16, mat)); return g; }
function makeChestplatePiece(slim) {
  const mat = ARMOR_PLACEHOLDER_MAT;
  const g = new THREE.Group(); g.userData.isArmor = true; g.visible = false;
  /* The shoulder pads are sized from the arm they sit on (4 px classic / 3 px slim), so
     equipping a chestplate adds a thin cap around the shoulder without widening the arm. */
  const armW = slim ? 0.1875 : 0.25, armX = 0.25 + armW / 2;
  const padW = armW + 0.01, padD = 0.26;
  g.add(makeArmorBox(0.505, 0.70, 0.35, 0, 0.34, 0, mat));
  g.add(makeArmorBox(0.42, 0.30, 0.05, 0, 0.38, -0.165, mat));
  g.add(makeArmorBox(0.38, 0.20, 0.05, 0, 0.11, -0.165, mat));
  g.add(makeArmorBox(0.42, 0.36, 0.05, 0, 0.34, 0.165, mat));
  g.add(makeArmorBox(0.32, 0.06, 0.28, 0, 0.555, 0, mat));
  g.add(makeArmorBox(padW, 0.18, padD, -armX, 0.53, 0, mat));
  g.add(makeArmorBox(padW, 0.18, padD, armX, 0.53, 0, mat));
  g.add(makeArmorBox(padW - 0.02, 0.05, 0.28, -armX, 0.635, 0, mat));
  g.add(makeArmorBox(padW - 0.02, 0.05, 0.28, armX, 0.635, 0, mat));
  return g;
}
function makeLeggingsWaistPiece() { const mat = ARMOR_PLACEHOLDER_MAT; const g = new THREE.Group(); g.userData.isArmor = true; g.visible = false; g.add(makeArmorBox(0.56, 0.20, 0.31, 0, 0.10, 0, mat)); g.add(makeArmorBox(0.58, 0.05, 0.33, 0, 0.20, 0, mat)); return g; }
function makeLeggingPiece() { const mat = ARMOR_PLACEHOLDER_MAT; const g = new THREE.Group(); g.userData.isArmor = true; g.visible = false; g.add(makeArmorBox(0.31, 0.46, 0.31, 0, -0.22, 0, mat)); g.add(makeArmorBox(0.33, 0.06, 0.33, 0, -0.46, 0, mat)); return g; }
function makeBootPiece() { const mat = ARMOR_PLACEHOLDER_MAT; const g = new THREE.Group(); g.userData.isArmor = true; g.visible = false; g.add(makeArmorBox(0.31, 0.26, 0.31, 0, -0.57, 0, mat)); g.add(makeArmorBox(0.31, 0.12, 0.14, 0, -0.64, -0.16, mat)); g.add(makeArmorBox(0.33, 0.05, 0.33, 0, -0.435, 0, mat)); return g; }
function buildHumanoidModel(opts = {}) {
  const skinTex = opts.skinTex || null; const slim = !!opts.slim;
  const skinCol = opts.skin || SKIN; const shirt = opts.shirt || SHIRT; const pants = opts.pants || PANTS;
  const eyeColor = opts.eyeColor || 0x2a2a3a; const cloneMaterials = !!opts.cloneMaterials;
  const skinMat = skinTex ? new THREE.MeshStandardMaterial({ map: skinTex, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.5 }) : null;
  const armW = slim ? 0.1875 : 0.25; const armD = 0.25; const armX = 0.25 + armW / 2;
  const armLayoutL = slim ? SKIN_LAYOUTS_SLIM.leftArm : SKIN_LAYOUTS.leftArm;
  const armLayoutR = slim ? SKIN_LAYOUTS_SLIM.rightArm : SKIN_LAYOUTS.rightArm;
  const sleeveLayoutL = slim ? SKIN_LAYOUTS_SLIM.leftSleeve : SKIN_LAYOUTS.leftSleeve;
  const sleeveLayoutR = slim ? SKIN_LAYOUTS_SLIM.rightSleeve : SKIN_LAYOUTS.rightSleeve;
  const g = new THREE.Group();
  const legL = new THREE.Group(); legL.position.set(-0.125, 0.7, 0);
  const legR = new THREE.Group(); legR.position.set(0.125, 0.7, 0);
  let legMeshL, legMeshR;
  if (skinTex) { legMeshL = makeSkinnedBox(0.25, 0.7, 0.25, SKIN_LAYOUTS.leftLeg, skinMat); legMeshR = makeSkinnedBox(0.25, 0.7, 0.25, SKIN_LAYOUTS.rightLeg, skinMat); }
  else { legMeshL = makeBox(0.25, 0.7, 0.25, pants); legMeshR = makeBox(0.25, 0.7, 0.25, pants); }
  legMeshL.position.y = -0.35; legMeshR.position.y = -0.35;
  legL.add(legMeshL); legR.add(legMeshR);
  if (skinTex) { const pl = makeSkinnedBox(0.25, 0.7, 0.25, SKIN_LAYOUTS.leftPants, skinMat, 0.02); const pr = makeSkinnedBox(0.25, 0.7, 0.25, SKIN_LAYOUTS.rightPants, skinMat, 0.02); pl.position.y = -0.35; pr.position.y = -0.35; legL.add(pl); legR.add(pr); }
  const torso = new THREE.Group(); torso.position.set(0, 0.7, 0);
  const body = skinTex ? makeSkinnedBox(0.5, 0.6, 0.25, SKIN_LAYOUTS.body, skinMat) : makeBox(0.5, 0.6, 0.25, shirt);
  body.position.y = 0.3; torso.add(body);
  if (skinTex) { const jacket = makeSkinnedBox(0.5, 0.6, 0.25, SKIN_LAYOUTS.jacket, skinMat, 0.02); jacket.position.y = 0.3; torso.add(jacket); }
  const headGrp = new THREE.Group(); headGrp.position.set(0, 0.6, 0);
  const head = skinTex ? makeSkinnedBox(0.5, 0.5, 0.5, SKIN_LAYOUTS.head, skinMat) : makeBox(0.5, 0.5, 0.5, skinCol);
  head.position.y = 0.25; headGrp.add(head);
  if (skinTex) { const hat = makeSkinnedBox(0.5, 0.5, 0.5, SKIN_LAYOUTS.hat, skinMat, 0.02); hat.position.y = 0.25; headGrp.add(hat); }
  else { const eyeGeo = new THREE.BoxGeometry(0.09, 0.09, 0.02); const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor }); const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.11, 0.31, -0.256); const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.11, 0.31, -0.256); headGrp.add(eyeL, eyeR); }
  torso.add(headGrp);
  const armL = new THREE.Group(); armL.position.set(-armX, 0.6, 0);
  const armR = new THREE.Group(); armR.position.set(armX, 0.6, 0);
  if (skinTex) {
    const aL = makeSkinnedBox(armW, 0.78, armD, armLayoutL, skinMat); const aR = makeSkinnedBox(armW, 0.78, armD, armLayoutR, skinMat);
    aL.position.y = -0.39; aR.position.y = -0.39;
    const sL = makeSkinnedBox(armW, 0.78, armD, sleeveLayoutL, skinMat, 0.02); const sR = makeSkinnedBox(armW, 0.78, armD, sleeveLayoutR, skinMat, 0.02);
    sL.position.y = -0.39; sR.position.y = -0.39;
    armL.add(aL, sL); armR.add(aR, sR);
  } else {
    const armMeshL = makeBox(0.25, 0.6, 0.25, shirt); armMeshL.position.y = -0.3;
    const armMeshR = makeBox(0.25, 0.6, 0.25, shirt); armMeshR.position.y = -0.3;
    const handL = makeBox(0.25, 0.18, 0.25, skinCol); handL.position.y = -0.69;
    const handR = makeBox(0.25, 0.18, 0.25, skinCol); handR.position.y = -0.69;
    armL.add(armMeshL, handL); armR.add(armMeshR, handR);
  }
  torso.add(armL, armR);
  g.add(legL, legR, torso);
  const armorParts = { helmet: makeHelmetPiece(), chest: makeChestplatePiece(slim), waist: makeLeggingsWaistPiece(), legsL: makeLeggingPiece(), legsR: makeLeggingPiece(), bootsL: makeBootPiece(), bootsR: makeBootPiece() };
  headGrp.add(armorParts.helmet); torso.add(armorParts.chest); torso.add(armorParts.waist);
  legL.add(armorParts.legsL); legL.add(armorParts.bootsL);
  legR.add(armorParts.legsR); legR.add(armorParts.bootsR);
  g.userData.parts = { torso, headGrp, armL, armR, legL, legR };
  g.userData.armorParts = armorParts;
  g.userData.slim = slim;
  g.traverse(o => { if (o.isMesh && !o.userData.isArmor) o.userData.origMat = o.material; });
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  if (cloneMaterials) {
    g.traverse(o => { if (o.isMesh && o.material && !o.userData.isArmor) { o.material = o.material.clone(); if (o.material.color) o.userData._origColor = o.material.color.clone(); } });
  }
  return g;
}
function createPlayerModel(teamName, skinTex, slim) {
  const team = TEAMS.find(t => t.name === teamName) || TEAMS[0];
  const pantsCol = new THREE.Color(team.hex).multiplyScalar(0.42).getHex();
  return buildHumanoidModel({ skinTex: skinTex || null, slim: !!slim, shirt: team.hex, pants: pantsCol, skin: SKIN, eyeColor: 0x2a2a3a, cloneMaterials: true });
}
function setArmorPieceTier(piece, tierIdx, useGlint) {
  if (!piece) return;
  if (tierIdx < 0 || tierIdx === null || tierIdx === undefined) { piece.visible = false; return; }
  piece.visible = true;
  const mat = useGlint ? getArmorMaterialGlint(tierIdx) : getArmorMaterial(tierIdx);
  piece.traverse(o => { if (o.isMesh) o.material = mat; });
}
function applyArmorToModel(model, armor, teamName) {
  const parts = model.userData.armorParts; if (!parts) return;
  const slotMap = { helmet: ['helmet'], chest: ['chest'], legs: ['waist', 'legsL', 'legsR'], boots: ['bootsL', 'bootsR'] };
  const armorSet = armor || player.armor;
  const team = teamName || PLAYER_TEAM.name;
  const prot = (teamUpgrades[team] && teamUpgrades[team].protection) || 0;
  for (const slot of ['helmet', 'chest', 'legs', 'boots']) {
    const itemId = armorSet[slot];
    const def = itemId ? ITEMS[itemId] : null;
    const tierIdx = def ? (def.tier - 1) : -1;
    for (const key of slotMap[slot]) setArmorPieceTier(parts[key], tierIdx, prot > 0 && tierIdx >= 0);
  }
}
function applyPlayerArmorToModel(model) { applyArmorToModel(model, player.armor, PLAYER_TEAM.name); }
function applyArmorTierToModel(model, tier) { const parts = model.userData.armorParts; if (!parts) return; const idx = (tier >= 1 && tier <= ARMOR_TIERS.length) ? tier - 1 : -1; for (const k in parts) setArmorPieceTier(parts[k], idx, false); }
let currentSkinTex = null; let currentSkinSlim = false;
let playerModel = createPlayerModel(PLAYER_TEAM.name, null, false);
scene.add(playerModel);
/* Inventory portrait: the model is built facing -Z, so turn it around to face
   the camera and add a small body tilt like the vanilla inventory screen.
   The head is counter-rotated slightly so it looks straight at the viewer
   until the mouse moves. */
const INV_PREVIEW_BODY_YAW = Math.PI + 0.30;
const INV_PREVIEW_HEAD_REST = -0.30;
let invPreviewModel = createPlayerModel(PLAYER_TEAM.name, null, false);
invPreviewModel.rotation.y = INV_PREVIEW_BODY_YAW;
invPreviewScene.add(invPreviewModel);
let invPreviewHead = invPreviewModel.userData.parts.headGrp;
if (invPreviewHead) invPreviewHead.rotation.y = INV_PREVIEW_HEAD_REST;

function buildPixelToolGroup(tile, pxUnit, thickness) {
  const pixels = toolPixelData[tile] || [];
  const group = new THREE.Group();
  const kind = toolKindFromTile(tile);
  const effThickness = (kind === 'stick') ? thickness * 2.4 : thickness;
  const boxGeo = new THREE.BoxGeometry(pxUnit, pxUnit, effThickness);
  const byColor = new Map();
  for (const [x, y, c] of pixels) { if (!byColor.has(c)) byColor.set(c, []); byColor.get(c).push([x, y]); }
  const grip = TOOL_GRIP[kind] || { x: 7.5, y: 7.5 };
  const props = TOOL_MAT_PROPS[materialFromToolTile(tile)] || TOOL_MAT_PROPS.stone;
  for (const [color, arr] of byColor) {
    const cacheKey = tile + ':' + color;
    let mat = toolMatCache.get(cacheKey);
    if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness: props.roughness, metalness: props.metalness, envMapIntensity: props.envInt }); if (props.emissive) { mat.emissive = new THREE.Color(props.emissive); mat.emissiveIntensity = props.emissiveIntensity || 0.15; } toolMatCache.set(cacheKey, mat); }
    for (const [x, y] of arr) { const m = new THREE.Mesh(boxGeo, mat); m.position.set((x - grip.x) * pxUnit, (grip.y - y) * pxUnit, 0); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  }
  return group;
}
function makePixelToolForModel(tile) { return buildPixelToolGroup(tile, (0.42 / 16) * 0.85, 0.07); }
/* ---- Bow string & nocked arrow ---------------------------------------------
   The string is a two-segment line anchored at the limb tips; only the nock
   (its midpoint) moves, so the limbs stay put and the string reads as a real
   string being drawn. `kind` splits the behaviour like vanilla:
   - 'tp' (third person): the nock is pinned to the drawing HAND every frame,
     so the string tip and the pulling arm can never separate;
   - 'fp' (first person): the nock slides toward the eye, scaled by charge.
   While charging, a nocked arrow rides the nock and points along the bow's
   shooting axis (local -X, away from the archer). */
function nockArrowMat(key, color, roughness, metalness) {
  let mat = toolMatCache.get(key);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.4 }); toolMatCache.set(key, mat); }
  return mat;
}
/* Vanilla-style arrow laid out along the bow's local -X with the nock at the
   group origin. `zOff` lifts it clear of the limb cubes' thickness so the
   shaft crosses the grip visibly instead of hiding inside it. */
function makeNockedArrow(len, zOff) {
  const L = len || 0.52, z = zOff || 0;
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(L * 0.78, 0.030, 0.030), nockArrowMat('nockShaft', 0xd9d9de, 0.55, 0.10));
  shaft.position.set(-L * 0.45, 0, z);
  const head = new THREE.Mesh(new THREE.BoxGeometry(L * 0.14, 0.052, 0.052), nockArrowMat('nockHead', 0x9a9aa8, 0.35, 0.55));
  head.position.set(-L * 0.90, 0, z);
  g.add(shaft); g.add(head);
  const fMat = nockArrowMat('nockFletch', 0xf2f2f2, 0.85, 0.0);
  for (const yy of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(L * 0.16, 0.045, 0.014), fMat);
    f.position.set(-L * 0.12, yy * 0.032, z);
    g.add(f);
  }
  return g;
}
function attachBowString(group, pixels, pxUnit, kind) {
  if (!pixels || !pixels.length) return null;
  let top = pixels.stringTop, bottom = pixels.stringBottom;
  if (!top || !bottom) {
    for (const [x, y] of pixels) {
      if (!top || y < top[1]) top = [x, y];
      if (!bottom || y > bottom[1]) bottom = [x, y];
    }
  }
  const toLocal = ([x, y]) => new THREE.Vector3((x - 8) * pxUnit, (8 - y) * pxUnit, 0);
  const topP = toLocal(top), botP = toLocal(bottom);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe8e8e8 }));
  group.add(line);
  const isFp = kind === 'fp';
  const info = {
    kind: kind || 'tp', line, top: topP, bottom: botP,
    nock: topP.clone().add(botP).multiplyScalar(0.5),
    /* The bow sprite puts the string on local +X, so that is the natural
       "toward the archer" direction the nock slides along. */
    pull: new THREE.Vector3(1, 0, 0),
    maxPull: isFp ? 0.22 : 0.55,
    /* Lift the string and arrow clear of the limb cubes (first-person limbs
       are thinner than the model limbs). */
    zOff: isFp ? 0.032 : 0.04,
    arrow: makeNockedArrow(isFp ? 0.50 : 0.55, isFp ? 0.032 : 0.04)
  };
  info.arrow.visible = false;
  group.add(info.arrow);
  group.userData.bowString = info;
  updateBowString(group, 0);
  return info;
}
const _bowRest = new THREE.Vector3(), _bowTop = new THREE.Vector3(), _bowBot = new THREE.Vector3();
const _bowToward = new THREE.Vector3(), _bowPull = new THREE.Vector3();
function updateBowString(group, amount, towardWorld) {
  const s = group && group.userData && group.userData.bowString;
  if (!s) return;
  const a = clamp(amount, 0, 1);
  /* Keep the string just off the limb plane (it would otherwise be buried in
     the limb cubes): anchors step slightly toward the archer side and out of
     the bow's thickness. */
  _bowTop.copy(s.top).addScaledVector(s.pull, 0.02); _bowTop.z += s.zOff;
  _bowBot.copy(s.bottom).addScaledVector(s.pull, 0.02); _bowBot.z += s.zOff;
  _bowRest.copy(_bowTop).add(_bowBot).multiplyScalar(0.5);
  if (towardWorld && s.kind === 'tp') {
    /* Third person: the nock rides the drawing hand exactly (vanilla's
       third-person string is pinned to the pulling hand), clamped so a wild
       pose can never drag it through the bow. */
    group.updateWorldMatrix(true, false);
    _bowToward.copy(towardWorld);
    group.worldToLocal(_bowToward);
    _bowPull.copy(_bowToward).sub(_bowRest);
    const d = _bowPull.length();
    if (d > s.maxPull && d > 1e-6) _bowPull.multiplyScalar(s.maxPull / d);
    s.nock.copy(_bowRest).add(_bowPull);
  } else if (towardWorld) {
    /* First person: the pull slides toward the eye, scaled by the eased
       charge. The depth share is damped; the in-plane share is what reads as
       a stretched string on screen. */
    group.updateWorldMatrix(true, false);
    _bowToward.copy(towardWorld);
    group.worldToLocal(_bowToward);
    _bowPull.copy(_bowToward).sub(_bowRest);
    _bowPull.z *= 0.25;
    if (_bowPull.lengthSq() < 1e-8) _bowPull.copy(s.pull); else _bowPull.normalize();
    s.nock.copy(_bowRest).addScaledVector(_bowPull, a * s.maxPull);
  } else {
    s.nock.copy(_bowRest).addScaledVector(s.pull, a * s.maxPull);
  }
  const pos = s.line.geometry.attributes.position;
  const arr = pos.array;
  arr[0] = _bowTop.x; arr[1] = _bowTop.y; arr[2] = _bowTop.z;
  arr[3] = s.nock.x; arr[4] = s.nock.y; arr[5] = s.nock.z;
  arr[6] = _bowBot.x; arr[7] = _bowBot.y; arr[8] = _bowBot.z;
  pos.needsUpdate = true;
  s.line.geometry.computeBoundingSphere();
  /* The nocked arrow appears the moment the draw starts and rides the nock. */
  if (s.arrow) {
    s.arrow.visible = a > 0.005;
    if (s.arrow.visible) s.arrow.position.copy(s.nock);
  }
  if (s.hand) { s.hand.visible = a > 0.005; s.hand.position.copy(s.nock); }
}
function makeBow3D(tile) {
  const pixels = toolPixelData[tile] || []; const group = new THREE.Group();
  const pxUnit = (0.5 / 16); const thickness = pxUnit * 1.6;
  const boxGeo = new THREE.BoxGeometry(pxUnit, pxUnit, thickness);
  const byColor = new Map();
  for (const [x, y, c] of pixels) { if (!byColor.has(c)) byColor.set(c, []); byColor.get(c).push([x, y]); }
  const props = { roughness: 0.80, metalness: 0.08, envMapIntensity: 0.5 };
  for (const [color, arr] of byColor) {
    const cacheKey = 'bowFP:' + color; let mat = toolMatCache.get(cacheKey);
    if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness: props.roughness, metalness: props.metalness, envMapIntensity: props.envMapIntensity }); if (color === '#c060ff') { mat.emissive = new THREE.Color(0x401060); mat.emissiveIntensity = 0.6; } if (color === '#ffd966') { mat.emissive = new THREE.Color(0x604000); mat.emissiveIntensity = 0.5; } toolMatCache.set(cacheKey, mat); }
    for (const [x, y] of arr) { const m = new THREE.Mesh(boxGeo, mat); m.position.set((x - 8) * pxUnit, (8 - y) * pxUnit, 0); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  }
  group.position.set(0.08, -0.05, -0.14); group.rotation.set(0.10, -0.55, 0.15);
  group.scale.setScalar(0.8);
  attachBowString(group, pixels, pxUnit, 'fp');
  return group;
}
function makeBowForModel(tile) {
  const pixels = toolPixelData[tile] || []; const group = new THREE.Group();
  const pxUnit = (0.50 / 16); const thickness = pxUnit * 2.0;
  const boxGeo = new THREE.BoxGeometry(pxUnit, pxUnit, thickness);
  const byColor = new Map();
  for (const [x, y, c] of pixels) { if (!byColor.has(c)) byColor.set(c, []); byColor.get(c).push([x, y]); }
  const props = { roughness: 0.8, metalness: 0.10, envMapIntensity: 0.55 };
  for (const [color, arr] of byColor) {
    const cacheKey = 'bowModel:' + color; let mat = toolMatCache.get(cacheKey);
    if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness: props.roughness, metalness: props.metalness, envMapIntensity: props.envMapIntensity }); toolMatCache.set(cacheKey, mat); }
    for (const [x, y] of arr) { const m = new THREE.Mesh(boxGeo, mat); m.position.set((x - 8) * pxUnit, (8 - y) * pxUnit, 0); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  }
  attachBowString(group, pixels, pxUnit, 'tp');
  return group;
}
function makeHeldBlockForModel(blockId) {
  const def = BLOCKS[blockId]; const size = 0.20;
  const geo = new THREE.BoxGeometry(size, size, size); applyBlockFaceUVs(geo, def);
  const mat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
}
function makeHeldMaterialForModel(tile) {
  const geo = new THREE.PlaneGeometry(0.16, 0.16);
  applyTilePlaneUVs(geo, tile);
  const mat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, side: THREE.DoubleSide, transparent: true, roughness: 0.9, metalness: 0.02 });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; return mesh;
}
function makeLadderPlaneForModel() { return makeHeldMaterialForModel(T.ladder); }
function createModelItemMesh(itemId) {
  const def = ITEMS[itemId]; if (!def) return null;
  if (def.kind === 'block') { if (def.block === 28) return makeLadderPlaneForModel(); return makeHeldBlockForModel(def.block); }
  if (def.kind === 'tool') return makePixelToolForModel(def.tile);
  if (def.kind === 'bow') return makeBowForModel(def.tile);
  return makeHeldMaterialForModel(def.tile);
}
const HELD_ROT = new THREE.Euler(-Math.PI / 2, Math.PI / 2, 0, 'XYZ');
function setModelHeldItem(model, itemId) {
  const parts = model.userData.parts; if (!parts || !parts.armR) return;
  const armR = parts.armR;
  if (model.userData.heldItemMesh) { armR.remove(model.userData.heldItemMesh); model.userData.heldItemMesh = null; }
  if (!itemId) return;
  const def = ITEMS[itemId];
  const mesh = createModelItemMesh(itemId); if (!mesh) return;
  if (def && (def.kind === 'tool' || def.kind === 'bow')) { mesh.rotation.copy(HELD_ROT); mesh.position.set(0, -0.74, -0.06); }
  else if (def && def.kind === 'block') { mesh.rotation.set(0.3, 0.5, 0.15); mesh.position.set(0, -0.78, -0.20); }
  else { mesh.rotation.set(0.1, Math.PI / 2, 0.1); mesh.position.set(0, -0.78, -0.18); }
  /* While charging, animateModel() reorients the bow upright with the string
   facing the archer; this snapshot is what it returns to afterwards. */
  if (def && def.kind === 'bow') mesh.userData.bowRestQuat = mesh.quaternion.clone();
  armR.add(mesh); model.userData.heldItemMesh = mesh;
}
/* The pointer is tracked across the whole page, not just the portrait: like
   the vanilla inventory, the character keeps facing the cursor even when it is
   over the item grid or outside the panel. Only crossing the window edge stops
   it. The look is eased, so re-entering the window does not snap. */
const INV_PREVIEW_BODY_FOLLOW = 0.35;                    // share of the turn taken by the body
const INV_PREVIEW_HEAD_FOLLOW = 1 - INV_PREVIEW_BODY_FOLLOW; // remainder handled by the head
const invPreviewLook = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 };
let invPointerX = null, invPointerY = null;
function setInvPreviewLook(clientX, clientY) {
  const rect = previewContainer.getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  /* 220 / 200 px to full turn lets the pointer reach the far side of the item
     grid and still produce a readable, clamped head/body rotation. */
  const dx = clamp((clientX - cx) / 220, -1, 1);
  const dy = clamp((clientY - cy) / 200, -1, 1);
  invPreviewLook.targetYaw = dx * 0.55;
  invPreviewLook.targetPitch = clamp(-dy * 0.40, -0.40, 0.40);
}
/* Called from stepWorld while the inventory is open. */
function updateInvPreview(dt) {
  const k = Math.min(1, dt * 16);
  invPreviewLook.yaw += (invPreviewLook.targetYaw - invPreviewLook.yaw) * k;
  invPreviewLook.pitch += (invPreviewLook.targetPitch - invPreviewLook.pitch) * k;
  const bodyYaw = invPreviewLook.yaw * INV_PREVIEW_BODY_FOLLOW;
  invPreviewModel.rotation.y = INV_PREVIEW_BODY_YAW + bodyYaw;
  invPreviewModel.rotation.z = bodyYaw * 0.22;            // subtle lean towards the pointer
  if (invPreviewHead) {
    invPreviewHead.rotation.y = INV_PREVIEW_HEAD_REST + invPreviewLook.yaw * INV_PREVIEW_HEAD_FOLLOW;
    invPreviewHead.rotation.x = invPreviewLook.pitch;
  }
}
function resetInvPreviewLook() {
  invPreviewLook.yaw = invPreviewLook.pitch = invPreviewLook.targetYaw = invPreviewLook.targetPitch = 0;
  invPreviewModel.rotation.y = INV_PREVIEW_BODY_YAW;
  invPreviewModel.rotation.z = 0;
  if (invPreviewHead) { invPreviewHead.rotation.y = INV_PREVIEW_HEAD_REST; invPreviewHead.rotation.x = 0; }
}
function updatePreview() {
  const heldId = heldStack() ? heldStack().id : null;
  setModelHeldItem(invPreviewModel, heldId);
  applyPlayerArmorToModel(invPreviewModel);
  /* Re-apply the last known cursor position so opening the panel immediately
     faces the pointer instead of waiting for the first mouse move. */
  if (invPointerX != null) setInvPreviewLook(invPointerX, invPointerY);
}
document.addEventListener('mousemove', e => {
  invPointerX = e.clientX; invPointerY = e.clientY;
  if (invOpen) setInvPreviewLook(e.clientX, e.clientY);
});

const armGroup = new THREE.Group(); camera.add(armGroup);
const fpArmMat = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.5 });
let fpArm = null, fpArmSleeve = null, fpArmKey = '', fpArmOwnMat = false;
/* First-person arm mirrors the third-person right arm: the same 12-pixel arm strip and the
   same sleeve overlay from the skin, wrapped over a 4x4 (classic) or 3x4 (slim) box.
   Armour never paints the arm - only the chestplate's shoulder pads overlap the upper arm,
   exactly as in third person, and they are not visible from the first-person view. */
const FP_ARM_LEN = 0.44, FP_ARM_W_CLASSIC = 0.13, FP_ARM_D = 0.13;
function setFPArm(skinTex, slim) {
  slim = !!slim;
  /* Include the texture identity: every player skin uses the same "skin" key,
     so following a second player would otherwise keep the first one's arm. */
  const key = (skinTex ? ('skin:' + (skinTex.uuid || 'x')) : 'plain') + '|' + (slim ? 1 : 0);
  if (fpArm && key === fpArmKey) return;
  fpArmKey = key;
  if (fpArm) {
    armGroup.remove(fpArm);
    if (fpArm.geometry) fpArm.geometry.dispose();
    if (fpArmOwnMat && fpArm.material) fpArm.material.dispose();
    fpArm = null; fpArmOwnMat = false;
  }
  if (fpArmSleeve) { armGroup.remove(fpArmSleeve); fpArmSleeve.geometry.dispose(); fpArmSleeve = null; }
  // Classic arms are 4 px wide, slim arms are 3 px wide; both are 4 px deep in the skin.
  const w = slim ? FP_ARM_W_CLASSIC * 0.75 : FP_ARM_W_CLASSIC;
  const geo = new THREE.BoxGeometry(w, FP_ARM_LEN, FP_ARM_D);
  let mat;
  if (skinTex) {
    applySkinUVsToBox(geo, slim ? SKIN_LAYOUTS_SLIM.rightArm : SKIN_LAYOUTS.rightArm, SKIN_TEX_W, SKIN_TEX_H);
    mat = new THREE.MeshStandardMaterial({ map: skinTex, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.5 });
    fpArmOwnMat = true;
  } else {
    mat = fpArmMat;
  }
  fpArm = new THREE.Mesh(geo, mat);
  fpArm.rotation.x = Math.PI / 2; fpArm.position.set(0, 0, 0.18);
  armGroup.add(fpArm);
  if (skinTex) {
    // Second skin layer (sleeve), wrapped over the base arm so transparent pixels show the base.
    const e = 0.008;
    const sgeo = new THREE.BoxGeometry(w + e * 2, FP_ARM_LEN + e * 2, FP_ARM_D + e * 2);
    applySkinUVsToBox(sgeo, slim ? SKIN_LAYOUTS_SLIM.rightSleeve : SKIN_LAYOUTS.rightSleeve, SKIN_TEX_W, SKIN_TEX_H);
    fpArmSleeve = new THREE.Mesh(sgeo, mat);
    fpArmSleeve.rotation.x = Math.PI / 2; fpArmSleeve.position.set(0, 0, 0.18);
    armGroup.add(fpArmSleeve);
  }
}
setFPArm(null, false);
const itemHolder = new THREE.Group(); armGroup.add(itemHolder);
let currentItemMesh = null; let currentItemKey = null;
function makePixelTool(tile, scale = 1.0) { const group = buildPixelToolGroup(tile, (0.42 / 16) * scale, 0.05 * scale); group.rotation.set(0.12, 0.55, 0.05); group.position.set(-0.02, -0.06, -0.16); return group; }
function makeHeldBlock(blockId) {
  if (blockId === 28) {
    const geo = new THREE.PlaneGeometry(0.24, 0.24);
    applyTilePlaneUVs(geo, T.ladder);
    const mat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, side: THREE.DoubleSide, transparent: true, roughness: 0.9, metalness: 0.02 });
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(0, 0.03, -0.16); mesh.rotation.set(0.15, 0.4, 0.1); mesh.castShadow = true; return mesh;
  }
  const def = BLOCKS[blockId]; const size = 0.22;
  const geo = new THREE.BoxGeometry(size, size, size); applyBlockFaceUVs(geo, def);
  const mat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(0, 0.03, -0.16); mesh.rotation.set(0.15, 0.4, 0.1); mesh.castShadow = true; return mesh;
}
function updateItemMesh() {
  const itemId = heldStack() ? heldStack().id : null;
  const def = itemId ? ITEMS[itemId] : null;
  const teamName = PLAYER_TEAM.name;
  const sharp = (teamUpgrades[teamName] && teamUpgrades[teamName].sharpness) || 0;
  const isMelee = !!(def && def.kind === 'tool' && (def.tool === 'sword' || def.tool === 'axe' || def.tool === 'pickaxe'));
  const glintOn = isMelee && sharp > 0;
  if (!def) { if (currentItemMesh) { itemHolder.remove(currentItemMesh); currentItemMesh = null; } currentItemKey = null; return; }
  const key = def.kind + ':' + def.id + ':' + (glintOn ? 'g' : '');
  if (key === currentItemKey && currentItemMesh) return;
  if (currentItemMesh) {
    itemHolder.remove(currentItemMesh);
    currentItemMesh.traverse?.(o => o.geometry?.dispose?.());
    if (currentItemMesh.geometry) currentItemMesh.geometry.dispose();
    currentItemMesh = null;
  }
  currentItemKey = key;
  if (def.kind === 'block') currentItemMesh = makeHeldBlock(def.block);
  else if (def.kind === 'tool') currentItemMesh = makePixelTool(def.tile, 1.0);
  else if (def.kind === 'bow') currentItemMesh = makeBow3D(def.tile);
  else {
    const geo = new THREE.PlaneGeometry(0.28, 0.28);
    applyTilePlaneUVs(geo, def.tile);
    const mat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, side: THREE.DoubleSide, transparent: true, roughness: 0.9, metalness: 0.02 });
    currentItemMesh = new THREE.Mesh(geo, mat); currentItemMesh.position.set(0, 0.03, -0.16); currentItemMesh.rotation.set(0.15, 0, 0); currentItemMesh.castShadow = true;
  }
  if (glintOn) applyGlintToMesh(currentItemMesh);
  itemHolder.add(currentItemMesh);
}
const offhandGroup = new THREE.Group();
camera.add(offhandGroup);
const OFFHAND_REST_POS = new THREE.Vector3(-0.36, -0.33, -0.55);
const OFFHAND_REST_ROT = new THREE.Euler(0.05, 0.62, -0.12);
offhandGroup.position.copy(OFFHAND_REST_POS);
offhandGroup.rotation.copy(OFFHAND_REST_ROT);
let fpOffhandMesh = null;
let fpOffhandId = null;
function updateOffhandModel() {
  /* The off-hand slot is a real second item slot; it shows the normal held-item
     mesh in first person and on the left arm of every model. Spectators see
     only their own kit - never the followed player's items. */
  const id = player.offhand || null;
  if (fpOffhandMesh && fpOffhandId !== id) { offhandGroup.remove(fpOffhandMesh); fpOffhandMesh = null; }
  if (id && !fpOffhandMesh) {
    fpOffhandMesh = createModelItemMesh(id);
    if (fpOffhandMesh) {
      /* This overlay is first-person only, so its bow string must use the
         first-person pull model (slide toward the eye by charge), not the
         third-person hand-pinned one. */
      if (fpOffhandMesh.userData.bowString) { fpOffhandMesh.userData.bowString.kind = 'fp'; fpOffhandMesh.userData.bowString.maxPull = 0.22; }
      fpOffhandMesh.scale.setScalar(0.55);
      offhandGroup.add(fpOffhandMesh);
    }
  }
  fpOffhandId = id;
  /* While drawing an off-hand bow the overlay grows to first-person bow size
     so the string and nocked arrow read at the same scale as the main hand. */
  if (fpOffhandMesh && fpOffhandMesh.userData.bowString) {
    fpOffhandMesh.scale.setScalar(player.bowCharging && player.bowHand === 'off' && camMode === 0 ? 0.8 : 0.55);
  }
  if (fpOffhandMesh) fpOffhandMesh.visible = !!id;
  /* Camera-attached off-hand is a first-person overlay only: in third person
     the item is drawn on the model's left arm instead. */
  offhandGroup.visible = !!id && camMode === 0;
}
/* Attaches whatever is in the off-hand slot to the model's left arm. */
function setModelOffhandItem(model, itemId) {
  const parts = model && model.userData && model.userData.parts;
  if (!parts || !parts.armL) return;
  const key = itemId || '';
  if (model.userData.offhandKey === key) return;
  model.userData.offhandKey = key;
  if (model.userData.offhandMesh) { parts.armL.remove(model.userData.offhandMesh); model.userData.offhandMesh = null; }
  if (!itemId) return;
  const mesh = createModelItemMesh(itemId);
  if (!mesh) return;
  mesh.rotation.set(0.1, Math.PI / 2, 0.1);
  mesh.position.set(0, -0.78, -0.18);
  if (ITEMS[itemId] && ITEMS[itemId].kind === 'bow') mesh.userData.bowRestQuat = mesh.quaternion.clone();
  parts.armL.add(mesh);
  model.userData.offhandMesh = mesh;
}
const ARM_BASE_POS = new THREE.Vector3(0.34, -0.30, -0.42);
const ARM_BASE_ROT = new THREE.Euler(0.10, -0.35, 0.45);
armGroup.position.copy(ARM_BASE_POS);
armGroup.rotation.copy(ARM_BASE_ROT);
