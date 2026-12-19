/* ---------------------------------------------------------------------------
   Hand swing
   One shared, continuous phase drives both the first-person arm and the
   third-person model. Vanilla's curve peaks early (25% of the cycle) and then
   eases back over the remaining 75%, which is what makes the downstroke feel
   snappy while the return still reads as a full "up" motion instead of a cut.
   A swing requested mid-animation is queued instead of snapping the phase back
   to zero, so attacking or mining produces a smooth looping cycle.
   --------------------------------------------------------------------------- */
const SWING_DURATION = 0.28;                 // snappy 1.8-style sword swing
const EAT_CHEW_RATE = 13;                    // radians of chew per second of eating
let swingT = 1;                              // 0..1 normalized progress
let swinging = false;
let swingQueued = false;
let swordBlockLerp = 0;                      // RMB defensive tilt blend
function swingCurve(p) {
  p = p < 0 ? 0 : p > 1 ? 1 : p;
  return Math.sin(Math.sqrt(p) * Math.PI);
}
function startSwing(restart) {
  if (swinging && swingT < 0.97) {
    if (restart !== true) swingQueued = true;
    return;
  }
  swinging = true;
  swingQueued = false;
  swingT = 0;
}
function stepSwing(dt, miningLoop) {
  if (miningLoop) {
    if (!swinging) { swinging = true; swingT = 0; swingQueued = false; }
    swingT += dt / SWING_DURATION;
    if (swingT >= 1) { swingT -= Math.floor(swingT); swingQueued = false; }
    return;
  }
  if (!swinging) return;
  swingT += dt / SWING_DURATION;
  if (swingT >= 1) {
    if (swingQueued) { swingT = 0; swingQueued = false; }
    else { swingT = 1; swinging = false; }
  }
}

const skinInputEl = document.getElementById('skinInput');
const skinToastEl = document.getElementById('skinToast');
let skinToastTimer = 0;
function showSkinToast(text) { if (!skinToastEl) return; skinToastEl.textContent = text; skinToastEl.classList.add('show'); clearTimeout(skinToastTimer); skinToastTimer = setTimeout(() => skinToastEl.classList.remove('show'), 3200); }
function disposeModel(root) { root.traverse(o => { if (o.isMesh && o.geometry && !o.userData.isArmor) o.geometry.dispose(); if (o.isMesh && o.material && !o.userData.isArmor && o.material.map && o.material.map !== atlasTex) o.material.dispose(); }); }
function rebuildLocalPlayerModel() {
  if (!playerModel) return;
  const wasVisible = playerModel.visible;
  const heldId = playerModel.userData.heldItemId || null;
  scene.remove(playerModel); disposeModel(playerModel);
  playerModel = createPlayerModel(PLAYER_TEAM.name, currentSkinTex, currentSkinSlim);
  playerModel.visible = wasVisible;
  playerModel.userData.heldItemId = heldId;
  scene.add(playerModel);
  if (heldId) setModelHeldItem(playerModel, heldId);
  if (player.offhand) setModelOffhandItem(playerModel, player.offhand);
  applyPlayerArmorToModel(playerModel);
}
function setPlayerSkin(skinTex, slim, dataUrl) {
  currentSkinTex = skinTex; currentSkinSlim = !!slim;
  NET.mySlim = currentSkinSlim;
  rebuildLocalPlayerModel();
  invPreviewScene.remove(invPreviewModel); disposeModel(invPreviewModel);
  invPreviewModel = createPlayerModel(PLAYER_TEAM.name, skinTex, currentSkinSlim);
  invPreviewModel.rotation.y = INV_PREVIEW_BODY_YAW;
  invPreviewScene.add(invPreviewModel); invPreviewHead = invPreviewModel.userData.parts.headGrp;
  if (invPreviewHead) invPreviewHead.rotation.y = INV_PREVIEW_HEAD_REST;
  updatePreview(); setFPArm(skinTex, currentSkinSlim); updateUI();
  if (dataUrl) { NET.mySkin = dataUrl; publishMySkin(); }
}
function skinFromImage(img) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false;
  const w = img.naturalWidth || img.width; const h = img.naturalHeight || img.height;
  if (w === 64 && h === 32) { cx.drawImage(img, 0, 0); cx.drawImage(cv, 0, 16, 16, 16, 16, 48, 16, 16); cx.drawImage(cv, 40, 16, 16, 16, 32, 48, 16, 16); }
  else cx.drawImage(img, 0, 0, w, h, 0, 0, 64, 64);
  const slim = detectSlimSkin(cv);
  const tex = new THREE.CanvasTexture(cv);
  /* Keep the pixel-art crisp up close, but let mipmaps average the texels at
     distance: with plain NearestFilter the layered skin collapses into flat
     colour as soon as the model is smaller than the texture on screen. */
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, dataURL: cv.toDataURL('image/png'), slim };
}
function openSkinPicker() { if (document.pointerLockElement) document.exitPointerLock(); if (!skinInputEl) return; skinInputEl.value = ''; skinInputEl.click(); }
if (skinInputEl) {
  skinInputEl.addEventListener('change', () => {
    const file = skinInputEl.files && skinInputEl.files[0]; if (!file) return;
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { try { const res = skinFromImage(img); setPlayerSkin(res.tex, res.slim, res.dataURL); try { localStorage.setItem('vbw_skin', res.dataURL); } catch (err) { } showMessage('Skin applied!', '#7fe0a0'); showSkinToast(res.slim ? 'Slim skin loaded' : 'Classic skin loaded'); } catch (err) { showMessage('Invalid skin file', '#ff6666'); } URL.revokeObjectURL(url); };
    img.onerror = () => { showMessage('Could not read that image', '#ff6666'); URL.revokeObjectURL(url); };
    img.src = url;
  });
}
const skinBtnEl = document.getElementById('skinBtn'); if (skinBtnEl) skinBtnEl.addEventListener('click', openSkinPicker);
const skinResetEl = document.getElementById('skinResetBtn');
if (skinResetEl) skinResetEl.addEventListener('click', () => { try { localStorage.removeItem('vbw_skin'); } catch (err) { } setPlayerSkin(null, false, null); NET.mySkin = null; NET.mySlim = false; publishMySkin(); showMessage('Skin reset', '#ffcc44'); showSkinToast('Default skin restored'); });
(function restoreSavedSkin() { let data = null; try { data = localStorage.getItem('vbw_skin'); } catch (err) { } if (!data) return; const img = new Image(); img.onload = () => { try { const res = skinFromImage(img); NET.mySkin = res.dataURL; NET.mySlim = res.slim; setPlayerSkin(res.tex, res.slim, null); } catch (err) { } }; img.src = data; })();

/* ---- Second first-person arm (bow draw) -----------------------------------
   Vanilla's first-person draw uses the *free* arm: the bow hand stays on its
   side of the screen while the other hand comes up from the opposite bottom
   corner and grabs the string tip. The arm is rebuilt per side so it wears the
   correct left/right skin texture - mirroring the item arm (as this rig did
   before) put two right arms on screen and read as duplicated hands. */
let fpDrawGroup = null, fpDrawKey = '';
/* Elbows sit well off-screen and deep, so only a slim stretch of the arm is
   ever on screen - the same read as vanilla's corner-anchored draw hand. */
const DRAW_ARM_ANCHOR = {
  left: new THREE.Vector3(-0.78, -0.78, -0.55),
  right: new THREE.Vector3(0.78, -0.78, -0.55)
};
function ensureFpDrawArm(side) {
  if (!fpArm) return null;
  const key = fpArmKey + '|' + side;
  if (fpDrawGroup && fpDrawKey === key) return fpDrawGroup;
  if (fpDrawGroup) {
    camera.remove(fpDrawGroup);
    fpDrawGroup.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    if (fpDrawGroup.userData.ownMat) fpDrawGroup.userData.ownMat.dispose();
    fpDrawGroup = null;
  }
  fpDrawKey = key;
  const slim = currentSkinSlim;
  const layout = side === 'left' ? (slim ? SKIN_LAYOUTS_SLIM.leftArm : SKIN_LAYOUTS.leftArm)
    : (slim ? SKIN_LAYOUTS_SLIM.rightArm : SKIN_LAYOUTS.rightArm);
  const sleeveLayout = side === 'left' ? (slim ? SKIN_LAYOUTS_SLIM.leftSleeve : SKIN_LAYOUTS.leftSleeve)
    : (slim ? SKIN_LAYOUTS_SLIM.rightSleeve : SKIN_LAYOUTS.rightSleeve);
  const w = slim ? FP_ARM_W_CLASSIC * 0.75 : FP_ARM_W_CLASSIC;
  const g = new THREE.Group();
  let mat = fpArmMat, ownMat = false;
  if (currentSkinTex) {
    mat = new THREE.MeshStandardMaterial({ map: currentSkinTex, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.5 });
    ownMat = true;
  }
  const geo = new THREE.BoxGeometry(w, FP_ARM_LEN, FP_ARM_D);
  if (currentSkinTex) applySkinUVsToBox(geo, layout, SKIN_TEX_W, SKIN_TEX_H);
  const arm = new THREE.Mesh(geo, mat);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 0, 0.18);
  g.add(arm);
  if (currentSkinTex) {
    const e = 0.008;
    const sgeo = new THREE.BoxGeometry(w + e * 2, FP_ARM_LEN + e * 2, FP_ARM_D + e * 2);
    applySkinUVsToBox(sgeo, sleeveLayout, SKIN_TEX_W, SKIN_TEX_H);
    const sleeve = new THREE.Mesh(sgeo, mat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.18);
    g.add(sleeve);
  }
  g.visible = false;
  g.userData.ownMat = ownMat;
  camera.add(g);
  fpDrawGroup = g;
  return g;
}
const _drawDir = new THREE.Vector3(), _drawNock = new THREE.Vector3(), _drawAxis = new THREE.Vector3(0, 0, 1);
function updateFpDrawArm(nockWorld, side) {
  const g = ensureFpDrawArm(side);
  if (!g) return;
  g.visible = true;
  camera.updateWorldMatrix(true, false);
  _drawNock.copy(nockWorld); camera.worldToLocal(_drawNock);
  _drawDir.copy(_drawNock).sub(DRAW_ARM_ANCHOR[side]);
  const len = Math.max(0.001, _drawDir.length());
  /* Stretch the arm so it spans from its off-screen shoulder anchor all the
     way to the nock, like vanilla's full-length first-person arm. */
  const sc = clamp(len / (FP_ARM_LEN * 0.91), 1.0, 2.9);
  _drawDir.multiplyScalar(1 / len);
  g.quaternion.setFromUnitVectors(_drawAxis, _drawDir);
  /* The arm mesh runs elbow -> hand along local +Z; park the hand end on the nock.
     Only the length is stretched: scaling the whole arm made it as wide as it was
     long and it covered half the screen. */
  g.position.copy(_drawNock).addScaledVector(_drawDir, -FP_ARM_LEN * 0.91 * sc);
  g.scale.set(1, 1, sc);
}
/* ---- First-person bow pose --------------------------------------------------
   While charging, the bow is re-aimed by driving itemHolder (or the off-hand
   group) with an explicit camera-space frame, so the numbers below always mean
   the same thing on screen no matter how the arm itself is rotated:
   - shooting axis (bow local -X) points forward, slightly across the view;
   - string side (bow local +X, toward the archer) faces the player;
   - top limb (bow local +Y) tips gently inward like the vanilla hold.
   fpBowBlend eases the raise from the normal item hold into the aim pose. */
let fpBowBlend = 0;
const FP_BOW_SHOULDER = new THREE.Vector3(0.66, -0.72, -0.46);
const _fpBowShoot = new THREE.Vector3(), _fpBowUpT = new THREE.Vector3();
const _fpBowX = new THREE.Vector3(), _fpBowZ = new THREE.Vector3();
const _fpBowPos = new THREE.Vector3(), _fpBowM = new THREE.Matrix4();
const _fpBowQ = new THREE.Quaternion(), _fpQ1 = new THREE.Quaternion(), _fpQ2 = new THREE.Quaternion();
const _fpV1 = new THREE.Vector3(), _fpV2 = new THREE.Vector3();
function updateArm(dt) {
  if (fpDrawGroup && (!player.bowCharging || camMode !== 0)) fpDrawGroup.visible = false;
  updateItemMesh();
  setFPArm(currentSkinTex, currentSkinSlim);
  updateOffhandModel();
  /* Advance the swing in every camera mode; the third-person model reads the
     same phase in animateModel(). Mining keeps the loop running continuously. */
  const miningLoop = !!(mining && mineTarget && !invOpen && !shopOpen && !upgradeOpen && !chestOpen &&
    !player.eliminated && player.respawnCooldown <= 0);
  stepSwing(dt, miningLoop);
  const hd = heldDef();
  if (player.swordBlocking && (!hd || hd.tool !== 'sword')) player.swordBlocking = false;
  const blockTarget = (player.swordBlocking && camMode === 0) ? 1 : 0;
  swordBlockLerp += (blockTarget - swordBlockLerp) * Math.min(1, dt * 18);
  const bobX = viewBobX * 0.65;
  const bobY = viewBobY * 0.9;
  /* Reset both hand overlays first so an eating pose never sticks after the
     bite finishes. */
  offhandGroup.position.copy(OFFHAND_REST_POS);
  offhandGroup.rotation.copy(OFFHAND_REST_ROT);
  itemHolder.position.set(0, 0, 0);
  itemHolder.rotation.set(0, 0, 0);
  if (player.eating && camMode === 0) {
    /* Vanilla use pose: the item comes up to the mouth and is nibbled (the
       chew is driven by eat progress, not wall-clock), while the forearm
       drops away toward the bottom-right corner instead of rising over the
       eye. */
    const chew = Math.sin(player.eatProgress * EAT_CHEW_RATE) * 0.5 + 0.5;
    const bite = chew * chew;
    if (player.eatingHand === 'off') {
      armGroup.position.copy(ARM_BASE_POS);
      armGroup.rotation.copy(ARM_BASE_ROT);
      offhandGroup.position.set(-0.18 + bobX, -0.16 + bite * 0.02 + bobY, -0.42);
      offhandGroup.rotation.set(-0.25 - bite * 0.10, 0.25, 0.10);
    } else {
      armGroup.position.set(0.125 + bobX, -0.21 + bite * 0.015 + bobY, -0.347);
      armGroup.rotation.set(0.52 + bite * 0.05, 0.35, 0.40);
      /* Tip the item toward the mouth as the bite lands. */
      itemHolder.rotation.x = -0.35 - bite * 0.08;
    }
    return;
  }
  if (player.bowCharging && camMode === 0) {
    /* Vanilla first-person draw: the bow rises to the aim pose in front of the
       player, the string stretches toward the eye with the eased charge, an
       arrow is nocked on it, and the free arm reaches across from the opposite
       bottom corner to grab the string tip. */
    const c = clamp(player.bowCharge, 0, 1);
    const ce = c * c * (3 - 2 * c);
    const off = player.bowHand === 'off';
    const bowMesh = off ? fpOffhandMesh : currentItemMesh;
    fpBowBlend = Math.min(1, fpBowBlend + dt * 9);
    const b = fpBowBlend;
    const mir = off ? -1 : 1;
    _fpBowPos.set(0.13 * mir, -0.07, -0.74);
    /* Aim frame in camera space (see the block comment above). The shooting
       axis converges from the bow hand toward the crosshair, so the nocked
       arrow reads as aiming at the center of the screen. */
    _fpBowShoot.set(-_fpBowPos.x * 0.4, -_fpBowPos.y * 0.8, -1).normalize();
    _fpBowUpT.set(-0.30 * mir, 0.95, -0.05).normalize();
    _fpBowX.copy(_fpBowShoot).multiplyScalar(-1);
    _fpBowZ.crossVectors(_fpBowX, _fpBowUpT).normalize();
    _fpBowUpT.crossVectors(_fpBowZ, _fpBowX).normalize();
    _fpBowM.makeBasis(_fpBowX, _fpBowUpT, _fpBowZ);
    _fpBowQ.setFromRotationMatrix(_fpBowM);
    if (off) {
      /* Off-hand bow: it rises into the left half of the screen; the main arm
         keeps its normal pose (only the bow hand is re-aimed). */
      offhandGroup.quaternion.identity().slerp(_fpBowQ, b);
      offhandGroup.position.copy(_fpBowPos).multiplyScalar(b);
    } else {
      /* Pose the bow arm first: it reaches up to the grip from the bottom of
         the screen and is stretched so its elbow leaves the view, like
         vanilla's arm. */
      _fpV1.copy(_fpBowPos).sub(FP_BOW_SHOULDER).normalize();
      _fpQ1.setFromUnitVectors(_drawAxis, _fpV1);
      _fpQ2.setFromEuler(ARM_BASE_ROT);
      armGroup.quaternion.slerpQuaternions(_fpQ2, _fpQ1, b);
      /* The arm mesh already spans 0.40 from its group origin to the fist, so
         parking the origin that far behind the grip makes the hand hold it. */
      _fpV2.copy(_fpBowPos).addScaledVector(_fpV1, -0.40);
      armGroup.position.lerpVectors(ARM_BASE_POS, _fpV2, b);
      armGroup.position.x += bobX;
      armGroup.position.y += bobY;
      /* The bow hangs off the item holder inside the arm; compose the holder
         so the bow lands exactly on the aim frame despite the arm's own
         rotation and the bow's idle tilt (arm pose is final now). */
      _fpQ1.copy(armGroup.quaternion).invert().multiply(_fpBowQ);
      _fpQ2.copy(bowMesh ? bowMesh.quaternion : _fpQ2.identity());
      _fpQ1.multiply(_fpQ2.invert());
      itemHolder.quaternion.identity().slerp(_fpQ1, b);
      _fpV2.copy(bowMesh ? bowMesh.position : _fpV2.set(0, 0, 0)).applyQuaternion(itemHolder.quaternion);
      _fpV1.copy(_fpBowPos).sub(armGroup.position).applyQuaternion(_fpQ2.copy(armGroup.quaternion).invert());
      _fpV1.sub(_fpV2).multiplyScalar(b);
      itemHolder.position.copy(_fpV1);
    }
    /* String stretches toward the eye; the nocked arrow rides it and the free
       arm grabs the string tip so they move as one. */
    if (bowMesh && bowMesh.userData.bowString) {
      updateBowString(bowMesh, ce, camera.position);
      bowMesh.updateWorldMatrix(true, false);
      _drawNock.copy(bowMesh.userData.bowString.nock);
      bowMesh.localToWorld(_drawNock);
      updateFpDrawArm(_drawNock, off ? 'right' : 'left');
    } else if (fpDrawGroup) fpDrawGroup.visible = false;
    if (!off) return;
  }
  if (!player.bowCharging && fpBowBlend > 0) {
    /* Leaving the draw: restore the arm scale, drop the bow back into its
       idle item pose and straighten the string (it used to stay stuck in a
       V shape after releasing). */
    fpBowBlend = 0;
    if (fpArm) fpArm.scale.setScalar(1);
    if (fpArmSleeve) fpArmSleeve.scale.setScalar(1);
    updateBowString(currentItemMesh, 0);
    updateBowString(fpOffhandMesh, 0);
  }
  if (camMode !== 0) return;
  const s = swingCurve(swingT);
  const thrust = Math.sin(clamp(swingT, 0, 1) * Math.PI);
  /* Snappy diagonal slash arc: rotation.x / rotation.z + a short forward
     thrust, then the slower vanilla return. */
  let px = ARM_BASE_POS.x - s * 0.14 + bobX;
  let py = ARM_BASE_POS.y - s * 0.22 + bobY;
  let pz = ARM_BASE_POS.z + thrust * 0.32;
  let rx = ARM_BASE_ROT.x + s * 1.18;
  let ry = ARM_BASE_ROT.y + s * 0.42;
  let rz = ARM_BASE_ROT.z - s * 0.72;
  /* Classic 1.8.9 block-hit: tilt the sword inward across the screen. */
  const b = swordBlockLerp;
  if (b > 0.001) {
    const bx = ARM_BASE_POS.x + 0.10, by = ARM_BASE_POS.y + 0.05, bz = ARM_BASE_POS.z + 0.02;
    const brx = ARM_BASE_ROT.x - 0.10, bry = ARM_BASE_ROT.y - 0.22, brz = ARM_BASE_ROT.z + 0.55;
    px = px * (1 - b) + bx * b; py = py * (1 - b) + by * b; pz = pz * (1 - b) + bz * b;
    rx = rx * (1 - b) + brx * b; ry = ry * (1 - b) + bry * b; rz = rz * (1 - b) + brz * b;
  }
  armGroup.position.set(px, py, pz);
  armGroup.rotation.set(rx, ry, rz);
}

let shakeTime = 0;
let baseFov = 72;
let _lastFov = camera.fov;
let viewBobPhase = 0, viewBobAmp = 0, viewBobX = 0, viewBobY = 0;
/* Sprint FOV (+8°), bow zoom (-12° at full charge) and the snap back on
   release. The base value comes from the options screen. */
function updateDynamicFov(dt) {
  let target = baseFov;
  const hSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.sprint && player.onGround && hSpeed > 1.2) target += 8;
  if (player.bowCharging) target -= 12 * clamp(player.bowCharge, 0, 1);
  if (player.bowFovSnap) {
    player.bowFovSnap = false;
    camera.fov = target;
  } else {
    camera.fov += (target - camera.fov) * Math.min(1, dt * (player.bowCharging ? 10 : 8));
  }
  if (Math.abs(camera.fov - _lastFov) > 0.001) {
    camera.updateProjectionMatrix();
    _lastFov = camera.fov;
  }
}
const _camTarget = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
function isCameraBlocked(px, py, pz, r) {
  const x0 = Math.floor(px - r), x1 = Math.floor(px + r);
  const y0 = Math.floor(py - r), y1 = Math.floor(py + r);
  const z0 = Math.floor(pz - r), z1 = Math.floor(pz + r);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    const id = getBlock(x, y, z);
    if (id && BLOCKS[id] && !BLOCKS[id].trans) return true;
  }
  return false;
}
function updateCamera(dt) {
  updateDynamicFov(dt);
  if (player.damageTiltTimer > 0) player.damageTiltTimer = Math.max(0, player.damageTiltTimer - dt);
  if (player.spectator) {
    /* After a death the spectator is a disembodied camera: your own body must
       not be drawn at the spawn point while you wait to respawn (or after a
       final kill). A developer-started inspection session while alive keeps it. */
    const localBodyHidden = player.eliminated || player.respawning || player.respawnCooldown > 0;
    /* Keep the mirrored HUD live while the target fights, and immediately
       revert to local values when the camera returns to free mode. */
    updateHealthBar();
    updateOffhandUI();
    if (invOpen) {
      _spectatorHudRefresh += dt;
      if (_spectatorHudRefresh >= 0.25) { _spectatorHudRefresh = 0; updateUI(); }
    }
    const spMode = player.spectatorMode || 'free';
    const followed = (spMode === 'free') ? null : spectatorTarget();
    if (followed && followed.pos) {
      const fp = followed.renderPos || followed.pos;
      /* Third person: orbit a fixed distance behind the target's head using the
         spectator's own look angles, pulling in when a wall is in the way. */
      const focusX = fp.x, focusY = fp.y + 1.25, focusZ = fp.z;
      const cp = Math.cos(player.spectatorPitch), sp = Math.sin(player.spectatorPitch);
      const dirX = -Math.sin(player.spectatorYaw) * cp;
      const dirY = sp;
      const dirZ = -Math.cos(player.spectatorYaw) * cp;
      const wantDist = 4.6;
      let safeT = wantDist;
      for (let i = 1; i <= 16; i++) {
        const t = (i / 16) * wantDist;
        const px = focusX - dirX * t, py = focusY - dirY * t, pz = focusZ - dirZ * t;
        if (isCameraBlocked(px, py, pz, 0.28)) { safeT = Math.max(0.9, ((i - 1) / 16) * wantDist); break; }
        safeT = t;
      }
      const camY = Math.max(fp.y + 0.3, focusY - dirY * safeT);
      camera.position.set(focusX - dirX * safeT, camY, focusZ - dirZ * safeT);
      camera.rotation.order = 'YXZ';
      camera.lookAt(focusX, focusY, focusZ);
      armGroup.visible = false; offhandGroup.visible = false; playerModel.visible = !localBodyHidden;
      if (followed.model) followed.model.visible = true;
      return;
    }
    camera.position.copy(player.spectatorPos);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(player.spectatorPitch, player.spectatorYaw, 0);
    armGroup.visible = false; offhandGroup.visible = false; playerModel.visible = !localBodyHidden;
    return;
  }
  const eyeH = player.height - 0.18;
  const target = _camTarget.set(player.pos.x, player.pos.y + eyeH, player.pos.z);
  let dir;
  if (camMode === 0) { dir = getLookDir(); }
  else {
    /* Vanilla third person is rigidly attached to the player's view: no
       smoothing lag and no horizontal re-normalisation, so the crosshair keeps
       aiming at exactly the same world spot as in first person. */
    dir = _v3c.set(0, 0, -1).applyEuler(_camEuler.set(player.pitch, player.yaw, 0, 'YXZ'));
  }
  armGroup.visible = (camMode === 0);
  /* A dead/awaiting-respawn player has no visible body, even in third person.
     In first person the body stays in the scene as a shadow-only caster (its
     materials are swapped in updateModel), so the player's shadow does not
     vanish with the camera. */
  playerModel.visible = (player.effects.invis <= 0 &&
    !player.eliminated && !player.respawning && player.respawnCooldown <= 0);
  /* Speed-proportional sinusoidal view bob, shared with the first-person
     hand in updateArm(). */
  const hSpeed = Math.hypot(player.vel.x, player.vel.z);
  const bobTarget = (viewBobbingOn && player.onGround && hSpeed > 0.5) ? clamp(hSpeed / PVP_FEEL.sprintSpeed, 0, 1) : 0;
  viewBobAmp += (bobTarget - viewBobAmp) * Math.min(1, dt * 8);
  if (viewBobAmp > 0.001) viewBobPhase += dt * (7 + hSpeed * 1.6);
  const shakeX = Math.cos(viewBobPhase * 0.5) * 0.010 * viewBobAmp;
  const shakeY = Math.sin(viewBobPhase) * 0.012 * viewBobAmp;
  viewBobX = shakeX; viewBobY = shakeY;
  const damageTilt = player.damageTiltTimer > 0 ? player.damageTiltSign * 0.06 * (player.damageTiltTimer / 0.18) : 0;
  if (camMode === 0) { camera.position.copy(target); camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch + shakeY, player.yaw + shakeX, damageTilt); camera.position.x += shakeX * 0.5; camera.position.y += shakeY * 0.5; return; }
  /* Vanilla boom: 4 blocks straight back (or forward for the reverse view)
     along the real view vector. The camera clips against the world with a
     small margin and eases back out instead of snapping. */
  const sign = camMode === 1 ? -1 : 1;
  const maxDist = 4.0;
  let clear = maxDist;
  const samples = 16;
  for (let i = 1; i <= samples; i++) {
    const t = (i / samples) * maxDist;
    if (isCameraBlocked(target.x + dir.x * sign * t, target.y + dir.y * sign * t, target.z + dir.z * sign * t, 0.10)) {
      clear = Math.max(0, ((i - 1) / samples) * maxDist - 0.05);
      break;
    }
  }
  /* Snap inwards the moment a wall appears (never show the inside of a
     block), ease back out only once the obstruction is gone. */
  if (clear < camBoomDist) camBoomDist = clear;
  else camBoomDist += (clear - camBoomDist) * Math.min(1, dt * 12);
  camera.position.set(
    target.x + dir.x * sign * camBoomDist + shakeX * 0.3,
    target.y + dir.y * sign * camBoomDist + shakeY * 0.3,
    target.z + dir.z * sign * camBoomDist
  );
  camera.rotation.order = 'YXZ';
  if (camMode === 1) camera.rotation.set(player.pitch + shakeY, player.yaw + shakeX, damageTilt);
  else camera.rotation.set(-player.pitch + shakeY, player.yaw + Math.PI + shakeX, -damageTilt);
}
/* First-person shadow: the local body is hidden from the camera, but it should
   still cast a shadow on the ground. Swapping every mesh to a material that
   writes neither colour nor depth makes it invisible to the main pass while the
   shadow depth pass (which ignores colorWrite/depthWrite) still renders the
   full silhouette. */
const SHADOW_ONLY_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const shadowOnlySavedMats = new WeakMap();
function setModelShadowOnly(model, on) {
  if (!model) return;
  model.traverse(o => {
    /* Lines (the bowstring) cannot be swapped to a depth-only material and do
       not cast shadows, so they are hidden outright; otherwise the invisible
       first-person body would still draw its string across the view. */
    if (o.isLine) {
      if (on) { if (o.userData._visBeforeShadow === undefined) o.userData._visBeforeShadow = o.visible; o.visible = false; }
      else if (o.userData._visBeforeShadow !== undefined) { o.visible = o.userData._visBeforeShadow; delete o.userData._visBeforeShadow; }
      return;
    }
    if (!o.isMesh || Array.isArray(o.material)) return;
    if (on) {
      if (o.material === SHADOW_ONLY_MAT) return;
      shadowOnlySavedMats.set(o, o.material);
      o.material = SHADOW_ONLY_MAT;
    } else {
      const mat = shadowOnlySavedMats.get(o);
      if (mat !== undefined) { o.material = mat; shadowOnlySavedMats.delete(o); }
    }
  });
}
const _bowHeadToward = new THREE.Vector3();
const _qAimBow = new THREE.Quaternion(), _qBowAim = new THREE.Quaternion(), _eAimBow = new THREE.Euler(0, 0, 0, 'XYZ');
function animateModel(model, dt, e, isPlayer) {
  const P = e.renderPos || e.pos;
  if (!e._lastAnimPos) { e._lastAnimPos = new THREE.Vector3(P.x, P.y, P.z); e._animSpeed = 0; e._walkPhase = Math.random() * Math.PI * 2; e._swingSeed = Math.random(); }
  const dxA = P.x - e._lastAnimPos.x; const dzA = P.z - e._lastAnimPos.z;
  e._lastAnimPos.set(P.x, P.y, P.z);
  const realSpeed = Math.min(10, Math.hypot(dxA, dzA) / Math.max(dt, 1e-4));
  e._animSpeed = e._animSpeed * 0.6 + realSpeed * 0.4;
  const hv = e._animSpeed;
  if (e.onGround && hv > 0.5) e._walkPhase += dt * hv * 2.4; else e._walkPhase += dt * 1.2;
  /* Vanilla turns the body towards the direction of travel and lets the head
     keep aiming at the look direction. Without this the model slides
     sideways / "moonwalks" while strafing or walking backwards. */
  if (e._bodyYaw === undefined) e._bodyYaw = e.yaw;
  const moveLen = Math.hypot(dxA, dzA);
  const bodyTarget = (moveLen > 1e-4 && hv > 0.6) ? Math.atan2(-dxA, -dzA) : e.yaw;
  let bodyDelta = bodyTarget - e._bodyYaw;
  while (bodyDelta > Math.PI) bodyDelta -= Math.PI * 2;
  while (bodyDelta < -Math.PI) bodyDelta += Math.PI * 2;
  e._bodyYaw += bodyDelta * Math.min(1, dt * (moveLen > 1e-4 ? 12 : 7));
  let headYaw = e.yaw - e._bodyYaw;
  while (headYaw > Math.PI) headYaw -= Math.PI * 2;
  while (headYaw < -Math.PI) headYaw += Math.PI * 2;
  model.position.set(P.x, P.y, P.z); model.rotation.y = e._bodyYaw;
  const parts = model.userData.parts; if (!parts) return;
  const { torso, headGrp, armL, armR, legL, legR } = parts;
  const amp = clamp(hv / 4.3, 0, 1) * 0.85;
  const sw = Math.sin(e._walkPhase);
  model.rotation.x = 0;
  /* Subtle vertical body bob, like vanilla's walk cycle. */
  model.position.y = P.y + (e.onGround ? Math.abs(sw) * 0.045 * amp : 0);
  const headPitch = (e.pitch || 0);
  if (e.sneak) {
    torso.rotation.x = -0.55; torso.position.y = 0.58; headGrp.rotation.x = headPitch + 0.55; headGrp.rotation.y = headYaw;
    const sneakAmp = clamp(hv / 4.3, 0, 1) * 0.5;
    legL.rotation.x = -0.1 + sw * sneakAmp; legR.rotation.x = -0.1 - sw * sneakAmp;
    armL.rotation.x = -0.25 - sw * sneakAmp * 0.6; armR.rotation.x = -0.25 + sw * sneakAmp * 0.6;
    armL.rotation.z = 0; armR.rotation.z = 0;
  } else {
    /* Sprint lean: the torso tips into the direction of travel instead of
       staying perfectly upright. */
    torso.rotation.x = -Math.min(0.10, hv * 0.018); torso.position.y = 0.7;
    headGrp.rotation.x = headPitch; headGrp.rotation.y = headYaw;
    legL.rotation.x = sw * amp; legR.rotation.x = -sw * amp;
    armL.rotation.x = -sw * amp * 0.8; armR.rotation.x = sw * amp * 0.8;
    armL.rotation.z = 0; armR.rotation.z = 0;
  }
  /* Pose state comes from the local player or from the synced remote fields,
     so one animation path drives everyone. */
  const eatingNow = isPlayer ? player.eating : !!e.eating;
  const eatProg = isPlayer ? player.eatProgress : (e.eatProgress || 0);
  const eatHand = isPlayer ? (player.eatingHand || 'main') : (e.eatingHand || 'main');
  const bowNow = isPlayer ? player.bowCharging : !!e.bowCharging;
  const bowC = clamp(isPlayer ? player.bowCharge : (e.bowCharge || 0), 0, 1);
  const bowHandNow = isPlayer ? (player.bowHand || 'main') : (e.bowHand || 'main');
  armR.rotation.y = 0; armL.rotation.y = 0;
  if (eatingNow) {
    /* Raise the eating hand in front of the face: positive X swings the arm
       forward (same convention as the walk cycle). The head dips over food
       and tips back for a potion, like vanilla. */
    const chew = Math.sin(eatProg * EAT_CHEW_RATE) * 0.5 + 0.5;
    const eatingArm = eatHand === 'off' ? armL : armR;
    const side = eatHand === 'off' ? 1 : -1;
    const itemId = eatHand === 'off' ? e.offhand
      : (isPlayer ? (inv[selectedSlot] ? inv[selectedSlot].id : null) : e.heldItemId);
    const def = itemId ? ITEMS[itemId] : null;
    const drinking = !!(def && !def.heal);
    eatingArm.rotation.x = 1.65 + chew * 0.12;
    eatingArm.rotation.z = side * 0.20;
    eatingArm.rotation.y = side * 0.10;
    headGrp.rotation.x += (drinking ? 0.14 : -0.10) + chew * 0.05;
  } else if (bowNow) {
    /* Vanilla third-person draw: the bow arm locks the bow out front while the
       free hand starts ON the string (arm raised level with it) and drags the
       nock back toward the face as the charge builds. The string tip is pinned
       to that hand every frame below, so the two can never part. Mirrored for
       an off-hand bow. */
    const bowArm = bowHandNow === 'off' ? armL : armR;
    const drawArm = bowHandNow === 'off' ? armR : armL;
    const mirror = bowHandNow === 'off' ? -1 : 1;
    const ce = bowC * bowC * (3 - 2 * bowC);
    /* The bow arm folds slightly inward so the bow sits in front of the chest
       instead of out at the shoulder edge. */
    bowArm.rotation.x = 1.45;
    bowArm.rotation.y = 0;
    bowArm.rotation.z = -mirror * 0.25;
    /* The draw hand starts near the string and sweeps across the chest as the
       charge builds; a rigid arm cannot reach the face, so the elbow (the arm
       group itself) slides back to deepen the pull instead. */
    drawArm.rotation.x = 1.55 - 0.35 * ce;
    drawArm.rotation.y = 0;
    drawArm.rotation.z = mirror * (0.50 + 0.40 * ce);
    if (!drawArm.userData.bowBasePos) drawArm.userData.bowBasePos = drawArm.position.clone();
    drawArm.position.copy(drawArm.userData.bowBasePos);
    drawArm.position.x -= mirror * 0.10 * ce;
    drawArm.position.z += 0.22 * ce;
  } else if (isPlayer) {
    if (swinging || (mining && mineTarget)) { const ms = swingCurve(swingT); armR.rotation.x = -0.2 + ms * 1.15; armR.rotation.z = -ms * 0.14; armL.rotation.x = -0.15; armL.rotation.z = 0; }
  } else {
    if (e.miningActive) {
      const phase = ((performance.now() * 0.001 / SWING_DURATION) + (e._swingSeed || 0)) % 1;
      const ms = swingCurve(phase);
      armR.rotation.x = -0.2 + ms * 1.15; armR.rotation.z = -0.06 - ms * 0.10; armL.rotation.x = -0.15; armL.rotation.z = 0.05;
    } else if (e.timers && e.timers.swing > 0) {
      const ms = swingCurve(1 - e.timers.swing / 0.35);
      armR.rotation.x = -0.2 + ms * 1.15; armR.rotation.z = -0.05; armL.rotation.x = -0.15; armL.rotation.z = 0.05;
    }
  }
  /* Blocking is a full-body pose so other players can see it; it never wins
     over an eating or bow pose. */
  const blockSword = !eatingNow && !bowNow && (isPlayer ? !!player.swordBlocking : !!e.swordBlocking);
  if (blockSword) {
    armR.rotation.x = 1.18; armR.rotation.z = -0.45;
    armL.rotation.x = 0.35; armL.rotation.z = 0.10;
    torso.rotation.y = -0.10;
  } else {
    torso.rotation.y = 0;
  }
  /* While charging, the drawn bow is re-aimed upright in MODEL space - string
     side (its local +X) toward the archer, top limb up, shooting axis forward -
     instead of the generic held-item tilt, which points the string away from
     the player. The nock then rides the drawing hand exactly, and the nocked
     arrow rides the nock. */
  const heldBow = model.userData.heldItemMesh, offBow = model.userData.offhandMesh;
  const chargingBow = bowHandNow === 'off' ? offBow : heldBow;
  const otherBow = bowHandNow === 'off' ? heldBow : offBow;
  if (bowNow && chargingBow && chargingBow.userData.bowString) {
    const bowArm = bowHandNow === 'off' ? armL : armR;
    const drawArm = bowHandNow === 'off' ? armR : armL;
    /* Arms hang off the torso, and the torso leans when sprinting or sneaking;
       compose through both so the bow stays upright in MODEL space. */
    _qAimBow.copy(bowArm.quaternion).premultiply(torso.quaternion).invert();
    _qBowAim.setFromEuler(_eAimBow.set(0, -Math.PI / 2, 0));
    chargingBow.quaternion.copy(_qAimBow).multiply(_qBowAim);
    drawArm.updateWorldMatrix(true, false);
    _bowHeadToward.set(0, -0.72, 0);
    drawArm.localToWorld(_bowHeadToward);
    updateBowString(chargingBow, bowC, _bowHeadToward);
    if (otherBow) updateBowString(otherBow, 0);
  } else {
    if (heldBow && heldBow.userData.bowRestQuat) heldBow.quaternion.copy(heldBow.userData.bowRestQuat);
    if (offBow && offBow.userData.bowRestQuat) offBow.quaternion.copy(offBow.userData.bowRestQuat);
    updateBowString(heldBow, 0);
    updateBowString(offBow, 0);
    /* Restore the draw arm's pivot after a bow pose slid it back. */
    if (armL.userData.bowBasePos) armL.position.copy(armL.userData.bowBasePos);
    if (armR.userData.bowBasePos) armR.position.copy(armR.userData.bowBasePos);
  }
}
function updateModel(dt) {
  setModelHurtTint(playerModel, player.hurtTimer > 0 ? player.hurtTimer / PVP_FEEL.hurtSeconds : 0);
  if (!player.spectator) {
    const stack = heldStack(); const id = stack ? stack.id : null;
    if (playerModel.userData.heldItemId !== id) { setModelHeldItem(playerModel, id); playerModel.userData.heldItemId = id; }
    /* Off-hand item on the model's left arm (first person also overlays one). */
    setModelOffhandItem(playerModel, player.offhand);
  }
  /* First person hides the body but keeps it for its shadow; every other view
     renders it normally. */
  setModelShadowOnly(playerModel, !player.spectator && camMode === 0);
  if (player.spectator) return;
  animateModel(playerModel, dt, player, true);
}

