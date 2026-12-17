/* ============================================================================
   GAME OPTIONS BRIDGE
   The vanilla-style options UI lives in its own isolated script block below
   and owns the GameOptions registry. This bridge applies the values that
   actually affect the 3D game and exposes pause / pointer-lock hooks.
   ========================================================================== */
function applyGameOptions(o) {
  try {
    const fov = clamp(Number(o.fov) || 70, 30, 110);
    baseFov = fov;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); _lastFov = fov; }
    SETTINGS.sensitivity = clamp(Number(o.sensitivity) || 1, 0.35, 2.5);
    SETTINGS.volume = clamp(Number(o.masterVolume) / 100 || 0, 0, 1);
    try { SFX.setVolume(SETTINGS.volume); } catch (e) { }
    /* The vanilla-style sliders control the matching mixer channels. */
    try {
      SFX.setChannelVolumes({
        blocks: (Number(o.blocksVolume) || 0) / 100,
        players: (Number(o.playersVolume) || 0) / 100,
        friendly: (Number(o.friendlyVolume) || 0) / 100,
        hostile: (Number(o.hostileVolume) || 0) / 100,
        ambient: (Number(o.ambientVolume) || 0) / 100,
        ui: (Number(o.uiVolume) || 0) / 100
      });
    } catch (e) { }
    viewBobbingOn = o.viewBobbing !== false;
    const rd = clamp(Number(o.renderDistance) || 16, 2, 32);
    if (scene.fog) {
      scene.fog.near = 20 + rd * 3.1;
      scene.fog.far = 60 + rd * 7.2;
    }
    camera.far = Math.max(600, (scene.fog ? scene.fog.far : 175) + 160);
    camera.updateProjectionMatrix();
    renderer.toneMappingExposure = 0.72 + clamp(Number(o.brightness) || 0, 0, 100) / 100 * 0.6;
    renderer.shadowMap.enabled = o.entityShadows !== false;
  } catch (e) { }
}

const MC_GAME_API = {
  apply: applyGameOptions,
  setPaused(v) {
    optionsPaused = !!v;
    if (optionsPaused) {
      /* Never keep walking/mining because the menu stole the keyboard. */
      releaseInputs();
      try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { }
    }
  },
  isPaused() { return optionsPaused; },
  isPlaying() { return !!(NET.started && !isTouchMode() && !player.eliminated && !player.spectator); },
  exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } },
  requestLock() { if (MC_GAME_API.isPlaying()) requestGamePointerLock(); },
  closeMenus() {
    if (shopOpen) closeShop();
    if (upgradeOpen) closeUpgradeShop();
    if (chestOpen) closeChest();
    if (invOpen) toggleInventory();
  },
  toggleFullscreen() { toggleAppFullscreen(); },
  isFullscreen() { return !!fsElement(); },
  openSkinPicker() { openSkinPicker(); },
  resetSkin() {
    try { localStorage.removeItem('vbw_skin'); } catch (e) { }
    setPlayerSkin(null, false, null);
    NET.mySkin = null; NET.mySlim = false; publishMySkin();
    showMessage('Skin reset', '#ffcc44');
  }
};
if (window.MCOptions && window.MCOptions.registerGame) window.MCOptions.registerGame(MC_GAME_API);
if (window.GameOptions) applyGameOptions(window.GameOptions.all());
requestAnimationFrame(animate);
