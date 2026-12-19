/* ============================================================================
   27. MAIN LOOP
   ========================================================================== */
let lastTime = performance.now();
let statusTimer = 0; let nameTagTimer = 0; let skyTime = 0;
let _lastSunX = -99999, _lastSunY = -99999, _lastSunZ = -99999;

/* Gameplay simulation, split out from the render loop so it can keep running
   (at a reduced rate) while the tab is in the background. */
function stepWorld(dt, now) {
  /* Connection health (P2P retries, presence heartbeat, latency probes) must
     keep running even while the options menu pauses the simulation, and it
     uses its own fresh clock instead of the rAF frame timestamp. */
  pingTick();
  /* The vanilla-style options menu pauses the local simulation while it is
     open. Rendering continues in animate(), so the frozen world stays visible
     behind the blurred backdrop. */
  if (optionsPaused) return;
  if (NET.started) {
    /* 20 TPS combat clock: independent of render FPS and of any open GUI. */
    runCombatTicks(dt);
    /* Menus block input inside updatePlayer (uiOpen) but the body keeps
       simulating, so the world never freezes while the inventory is open. */
    updatePlayer(dt);
    updateEating(dt); updateMining(dt); updateAutoAttack(dt); updateGenerators(dt);
    updateBots(dt);
    applySoftEntitySeparation();
    /* State publishing lives here, not inside updatePlayer: a spectating or
       eliminated player still has to broadcast health 0, otherwise the other
       clients never see them die. */
    netSendAccum += dt;
    if (netSendAccum >= NET_SEND_INTERVAL) { netSendAccum = 0; sendLocalState(); }
  } else if (NET.inLobby) {
    /* Walking around the lounge: real movement and state sync so every guest
       sees the others. Swings, item use and the mining crack animation run
       too; the lobby guards inside them turn off damage and block edits. */
    runCombatTicks(dt);
    updatePlayer(dt);
    updateEating(dt); updateMining(dt); updateAutoAttack(dt);
    applySoftEntitySeparation();
    netSendAccum += dt;
    if (netSendAccum >= NET_SEND_INTERVAL) { netSendAccum = 0; sendLocalState(); }
  }
  updateMatchReturnCountdown(performance.now());
  updateCamera(dt); updateTouchInteract(dt); updateArm(dt); updateModel(dt);
  updateSweepVisuals(dt);
  updateArrows(dt); updateThrowables(dt);
  updateCritParticles(dt); updateImpactParticles(dt); updateEatParticles(dt); updateTrailParticles(dt);
  updateGlintParticles(dt); updateEnchantedGlint(dt); updateTNT(dt);
  updateChestAnimations(dt);
  updateBlockLights(dt);
  updateEffectDisplay(dt); updateGlints();
  updateRemoteMine();
  skyTime += dt; skyUniforms.uTime.value = skyTime; skyMesh.position.copy(camera.position);
  const spx = Math.round(player.pos.x), spy = Math.round(player.pos.y), spz = Math.round(player.pos.z);
  if (Math.abs(spx - _lastSunX) > 4 || Math.abs(spy - _lastSunY) > 4 || Math.abs(spz - _lastSunZ) > 4) {
    sunLight.target.position.set(spx, spy, spz);
    sunLight.position.copy(sunLight.target.position).add(_v3a.copy(SUN_DIR).multiplyScalar(90));
    sunLight.target.updateMatrixWorld();
    _lastSunX = spx; _lastSunY = spy; _lastSunZ = spz;
  }
  for (const rp of remotePlayers) rp.update(dt);
  nameTagTimer += dt;
  if (nameTagTimer > 0.03) { nameTagTimer = 0; updateRemoteNametags(); }
  if (NET.inLobby) updateLobbyNpcTag();
  for (let i = droppedItems.length - 1; i >= 0; i--) { droppedItems[i].update(dt); if (droppedItems[i].removed) droppedItems.splice(i, 1); }
  if (invOpen && !document.hidden) { updateInvPreview(dt); invPreviewRenderer.render(invPreviewScene, invPreviewCamera); }
  statusTimer += dt;
  if (statusTimer > 0.3) { statusTimer = 0; updateStatusBar(); checkMatchEnd(); updatePingMeter(); updateScoreboard(); }
  processDirty();
  /* Coalesced HUD refresh: pickups only mark the UI dirty (see addItem). */
  flushUIDirty();
}

