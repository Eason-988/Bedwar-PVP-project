  /* ============================================================================
     BOT ENTITY CLASS & LIFECYCLE INTEGRATION
     ========================================================================== */
  class BotPlayer extends RemotePlayer {
    constructor(teamName, index, difficulty, talent, name) {
      const id = 'bot_' + String(teamName).toLowerCase() + '_' + (++botSpawnSerial) + '_' + Math.random().toString(36).slice(2, 5);
      super(id, name, null, teamName, false);
      this.isBot = true;
      this.botDifficulty = difficulty;
      this.botTalent = talent;
      this.botTalentLabel = talent.label;
      this.botIndex = index;
      this.traits = generateBotTraits(talent, difficulty);
      this.activeBridgeStyle = this.traits.bridgeStyle;
      this.team = TEAMS.find(t => t.name === teamName) || TEAMS[0];
      this.teamName = this.team.name;
      this.teamColor = this.team.wool;

      this.state = BOT_STATES.GATHER_GEN;
      this.stateTime = 0;
      this.stateLockUntil = 0;
      this.homeStayTime = 0;
      this.homeDefenseTime = 0;
      this.shopCooldown = 0;
      this.nextMoodShift = 0;
      this.decisionTimer = Math.random() * 0.15;
      this.targetTeam = null;
      this.targetEnemy = null;
      this.nearest = null;
      this.nearestDist = 1e9;
      this.bedThreat = false;
      this.lockedTargetId = null;
      this.targetLockUntil = 0;
      this.lockedTeamName = null;
      this.targetTeamLockUntil = 0;
      this.combatBackoffTimer = 0;
      this.currentGenKey = '';

      this.damageInterrupt = false;
      this.bedLostInterrupt = false;
      this.stuckAborted = false;
      this.forceRepath = false;
      this.pathBlocked = false;

      this.path = [];
      this.pathTimer = 0;
      this.pathGoalKey = '';
      this.badCells = new Map();
      this.lastCheckPos = null;
      this.stuckCheckTimer = 0;
      this.stuckTicks = 0;
      this.idleTicks = 0;
      this._hasMoveIntent = false;
      this._desiredHeld = null;
      this._voidWalk = false;
      this._strandedTries = 0;
      this.nudgeTimer = 0;
      this.bridgeStepCount = 0;
      this.perchedEscapeTimer = 0;
      this.pursuitCooldown = 0;
      this.pillarPursuitUntil = 0;
      this.pillarAnchor = null;
      this.isPillaringUp = false;
      this.pillarCooldown = 0;

      this.res = {iron_ingot: 0, gold_ingot: 0, diamond: 0, emerald: 0};
      this.blockCount = 0;
      this.blockId = this.team.wool;
      this.swordIdx = 0;
      this.pickIdx = 0;
      this.axeIdx = 0;
      this.hasShears = false;
      this.hasKbStick = false;
      this.hasBow = false;
      this.arrows = 0;
      this.armorIdx = 0;
      this.fireballs = 0;
      this.enderPearls = 0;

      this.attackTimer = 0.35;
      this.placeCooldown = 0;
      this.rangedTimer = 0;
      this.bowDrawTimer = 0;
      this.rangedThreatTimer = 0;
      this.rangedThreatDir = {x: 0, z: 0};
      this.dodgeStrafeDir = Math.random() < 0.5 ? 1 : -1;
      this.combatReactionTimer = 0;
      this.lastCombatTargetId = null;
      this._wasInMeleeRange = false;
      this.wtapTimer = 0;
      this.effects = {speed: 0, jump: 0, invis: 0};
      this.mine = null;
      this.miningActive = false;
      this.bridging = false;
      this.regenAccum = 0;
      this.timeSinceDamage = 99;
      this.invulnUntil = 0;
      this.lastHurtAmount = 0;
      this.spawnProtectUntil = performance.now() + 2500;
      this.noFallDamageUntil = 0;
      this.knockbackTime = 0;
      this.lastAttacker = null;
      this.lastAttackAt = 0;
      this.lastClutch = 0;
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
      this.strafeTimer = 0.5;
      this.swingFlag = false;
      this.jumpCritPending = false;
      this.jumpCritCooldown = 0.6 + Math.random() * 0.6;
      this.sprintResetReady = false;
      this.hurtTimer = 0;
      this.sneak = false;
      this.maxFallY = this.pos.y;
      this.eliminated = false;
      this.respawnTimer = 0;
      this._seq = 0;

      this.applyArmorSet(0);
      this.resetSpawn();
    }

    get blocks() {return this.blockCount;}
    set blocks(v) {this.blockCount = Math.max(0, v | 0);}

    lookAt(tx, ty, tz) {
      const dx = tx - this.pos.x;
      const dy = ty - (this.pos.y + (this.sneak ? 1.32 : 1.62));
      const dz = tz - this.pos.z;
      this.targetYaw = Math.atan2(-dx, -dz);
      this.targetPitch = clamp(Math.atan2(dy, Math.max(0.001, Math.hypot(dx, dz))), -1.45, 1.45);
    }

    isNearOwnBase() {
      return Math.hypot(this.pos.x - this.team.x, this.pos.z - this.team.z) <= BASE_R + 2.5;
    }

    applyArmorSet(idx) {
      this.armorIdx = clamp(idx | 0, 0, BOT_ARMOR_SETS.length - 1);
      const set = BOT_ARMOR_SETS[this.armorIdx];
      for (let i = 0; i < ARMOR_SLOT_ORDER.length; i++) {
        const slot = ARMOR_SLOT_ORDER[i];
        this.armor[slot] = set ? set + '_' + slot : null;
      }
      this._lastArmorKey = '';
    }

    gearSword() {return BOT_SWORD_IDS[this.swordIdx] || BOT_SWORD_IDS[0];}
    gearPick() {return BOT_PICK_IDS[this.pickIdx] || 'wood_sword';}
    gearAxe() {return BOT_AXE_IDS[this.axeIdx] || 'wood_sword';}

    wantHeld(id) {
      if (id) this._desiredHeld = id;
    }

    setHeldSoon(id) {
      const next = id || this.gearSword();
      if (this.heldItemId !== next) {
        this.heldItemId = next;
        this._lastHeldId = null;
      }
    }

    resetSpawn() {
      this.health = this.maxHealth;
      this.alive = true;
      this.eliminated = false;
      this.respawning = false;
      this.respawnTimer = 0;
      this.pos.set(this.team.spawnX, BASE_Y + 2, this.team.spawnZ);
      this.targetPos.copy(this.pos);
      this.renderPos.copy(this.pos);
      this.vel.set(0, 0, 0);
      this.onGround = false;
      this.maxFallY = this.pos.y;
      this.timeSinceDamage = 99;
      this.regenAccum = 0;
      this.invulnUntil = performance.now() + 1200;
      this.lastHurtAmount = 0;
      this.spawnProtectUntil = performance.now() + 2500;
      this.state = BOT_STATES.GATHER_GEN;
      this.stateTime = 0;
      this.stateLockUntil = 0;
      this.homeStayTime = 0;
      this.homeDefenseTime = 0;
      this.shopCooldown = 0;
      this.decisionTimer = 0.1;
      this.targetTeam = null;
      this.targetEnemy = null;
      this.nearest = null;
      this.nearestDist = 1e9;
      this.bedThreat = false;
      this.lockedTargetId = null;
      this.targetLockUntil = 0;
      this.lockedTeamName = null;
      this.targetTeamLockUntil = 0;
      this.combatBackoffTimer = 0;
      this.currentGenKey = '';
      this.damageInterrupt = false;
      this.bedLostInterrupt = false;
      this.stuckAborted = false;
      this.forceRepath = false;
      this.pathBlocked = false;
      this.path = [];
      this.pathTimer = 0;
      this.pathGoalKey = '';
      this.badCells.clear();
      this.lastCheckPos = this.pos.clone();
      this.stuckCheckTimer = 0;
      this.stuckTicks = 0;
      this.idleTicks = 0;
      this._voidWalk = false;
      this._strandedTries = 0;
      this.bridgeStepCount = 0;
      this.perchedEscapeTimer = 0;
      this.pursuitCooldown = 0;
      this.pillarPursuitUntil = 0;
      this.pillarAnchor = null;
      this.isPillaringUp = false;
      this._hasMoveIntent = false;
      this.mine = null;
      this.miningActive = false;
      this.bridging = false;
      this.sneak = false;
      this.height = 1.8;
      this.knockbackTime = 0;
      this.hurtTime = 0;
      this.hurtTimer = 0;
      this.bowDrawTimer = 0;
      this.rangedThreatTimer = 0;
      this.combatReactionTimer = 0;
      this.lastCombatTargetId = null;
      this._wasInMeleeRange = false;
      this.jumpCritPending = false;
      this.jumpCritCooldown = 0.6 + Math.random() * 0.6;
      this.sprintResetReady = false;
      this.wtapTimer = 0;
      this.setHeldSoon(this.gearSword());
      const dx = -this.team.x, dz = -this.team.z;
      this.yaw = this.targetYaw = Math.atan2(-dx, -dz);
      this.pitch = this.targetPitch = 0;
      if (this.model) this.model.visible = true;
      /* The nametag is shown by the projection pass, never by the respawn. */
    }

    update(dt) {
      this.renderPos.copy(this.pos);
      this.updateVisual(dt);
    }
  }

  function clearBots() {
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      const idx = remotePlayers.indexOf(bot);
      if (idx >= 0) remotePlayers.splice(idx, 1);
      try {bot.dispose();} catch (e) { }
    }
    bots.length = 0;
    botPlacedBlockOwners.clear();
    for (let i = 0; i < botProjectiles.length; i++) {
      const p = botProjectiles[i];
      if (p.mesh) {
        scene.remove(p.mesh);
        if (p.mesh.geometry) p.mesh.geometry.dispose();
      }
    }
    botProjectiles.length = 0;
  }

  function botTeamHasMember(name) {
    if (name === PLAYER_TEAM.name) return true;
    if (bots.some(b => b.teamName === name)) return true;
    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      if (!rp.isBot && rp.teamName === name) return true;
    }
    return false;
  }

  function botTeamAliveCount(name) {
    let n = 0;
    if (typeof player !== 'undefined' && player && PLAYER_TEAM && PLAYER_TEAM.name === name && !player.eliminated) n++;
    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      if (!rp.isBot && rp.teamName === name && rp.alive && !rp._optDead) n++;
    }
    for (let i = 0; i < bots.length; i++) {
      if (bots[i].teamName === name && !bots[i].eliminated) n++;
    }
    return n;
  }

  function botTeamHasActiveMember(name) {
    if (name === PLAYER_TEAM.name && typeof player !== 'undefined' && player &&
      !player.eliminated && !player.spectator && player.respawnCooldown <= 0) return true;
    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      if (!rp.isBot && rp.teamName === name && rp.alive && !rp.eliminated && !rp.respawning) return true;
    }
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (b.teamName === name && !b.eliminated && !b.respawning) return true;
    }
    return false;
  }

  function spawnBotsForMatch() {
    clearBots();
    if (NET.mode !== 'host' || !NET.started) return;
    const wanted = clamp(NET.botCount | 0, 0, 3);
    if (wanted <= 0) return;

    const owned = new Set();
    for (const k in NET.teamsTaken) {
      if (NET.teamsTaken[k]) owned.add(k);
    }
    const free = TEAMS.filter(t => !owned.has(t.name) && t.name !== PLAYER_TEAM.name);
    const count = Math.min(wanted, free.length);
    if (count <= 0) return;

    const diff = clamp(NET.botDifficulty | 0, 0, BOT_DIFFICULTY.length - 1);
    const nameBag = BOT_NAMES.slice();
    for (let i = nameBag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nameBag[i], nameBag[j]] = [nameBag[j], nameBag[i]];
    }
    const talBag = BOT_TALENTS.slice();
    for (let i = talBag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [talBag[i], talBag[j]] = [talBag[j], talBag[i]];
    }

    for (let i = 0; i < count; i++) {
      const team = free[i];
      const talent = talBag[i % talBag.length];
      const bot = new BotPlayer(team.name, i, diff, talent, nameBag[i % nameBag.length]);
      if (typeof botLevelForDifficulty === 'function') {
        bot.level = botLevelForDifficulty(diff);
        if (bot.nameTagLvlEl) bot.nameTagLvlEl.textContent = 'Lv' + bot.level;
      }
      const bSpec = getBotBridgeStyleSpec(bot);
      bots.push(bot);
      remotePlayers.push(bot);
      if (gameMode === 'pvp') applyBotPvpKit(bot);
      if (typeof addEventMessage === 'function') {
        addEventMessage(
          '<b style="color:#' + team.hex.toString(16).padStart(6, '0') + '">' + bot.name +
          '</b> the <b>' + talent.label + '</b> (' + bSpec.label + ') joined ' + team.name,
          '#9fe0ff'
        );
      }
    }
    appendChat('[Bots]', count + ' bot' + (count === 1 ? '' : 's') + ' joined · ' + BOT_DIFFICULTY[diff].label + ' intelligence', '#ffd966');
    updateStatusBar();
  }

  function applyBotPvpKit(bot) {
    if (!bot) return;
    bot.swordIdx = BOT_SWORD_IDS.length - 1;
    bot.pickIdx = BOT_PICK_IDS.length - 1;
    bot.axeIdx = BOT_AXE_IDS.length - 1;
    bot.applyArmorSet(BOT_ARMOR_SETS.length - 1);
    bot.blockCount = 64;
    bot.blockId = bot.team.wool;
    bot.arrows = Math.max(16, bot.arrows | 0);
    bot.hasBow = true;
    bot.res.iron_ingot = 0;
    bot.res.gold_ingot = 0;
    bot.res.diamond = 0;
    bot.res.emerald = 0;
    bot.fireballs = 0;
    bot.enderPearls = 0;
  }

  function damageBot(bot, amount, sourceName, kb, silent) {
    if (matchEvolved || !bot || !bot.alive || bot.eliminated || bot.respawning || !(amount > 0)) return;
    const now = performance.now();
    if (!silent) {
      if (now < bot.spawnProtectUntil || bot.hurtTimer > 0) return;
      bot.lastHurtAmount = amount;
      bot.hurtTimer = PVP_FEEL.hurtSeconds;
      bot.invulnUntil = now + PVP_FEEL.hurtSeconds * 1000;
      bot.flashHurt();
    }

    const armorPts = BOT_ARMOR_PTS[bot.armorIdx] || 0;
    const botTough = [0, 1, 2, 8][bot.armorIdx] || 0;
    const protLvl = (teamUpgrades[bot.teamName] && teamUpgrades[bot.teamName].protection) || 0;
    const effectiveArmor = Math.min(20, Math.max(armorPts / 5, armorPts - amount / (2 + botTough / 4)));
    let mult = (1 - effectiveArmor / 25);
    if (protLvl > 0) mult *= (1 - Math.min(0.8, protLvl * 0.04));
    mult *= (bot.botTalent.taken || 1.0);
    const finalDmg = Math.max(0.5, amount * mult);

    bot.health = Math.max(0, bot.health - finalDmg);
    bot.timeSinceDamage = 0;
    bot.damageInterrupt = true;
    if (sourceName && sourceName !== 'Fall' && sourceName !== 'Void') {
      bot.lastAttacker = sourceName;
      bot.lastAttackAt = now;
    }

    if (kb) {
      let kbX = 0, kbY = 0, kbZ = 0;
      if (Array.isArray(kb)) {kbX = kb[0] || 0; kbY = kb[1] || 0; kbZ = kb[2] || 0;}
      else if (kb.isVector3) {kbX = kb.x || 0; kbY = kb.y || 0; kbZ = kb.z || 0;}
      if (isBotOnNarrowBridge(bot, worldGrid)) {kbX *= 0.30; kbZ *= 0.30;}
      bot.vel.set(kbX, kbY, kbZ);
      bot.onGround = false;
      bot.knockbackTime = 0.40;
      bot.bridging = false;
      bot.miningActive = false;
      bot.mine = null;
      bot.path.length = 0;
      bot.forceRepath = true;
      bot.stuckCheckTimer = 0;
      if (bot.lastCheckPos) bot.lastCheckPos.copy(bot.pos);
    }

    if (bot.health <= 0) {
      killBot(bot, sourceName || bot.lastAttacker || 'Unknown');
    }
  }

  function killBot(bot, killerName) {
    if (!bot || bot.eliminated || bot.respawning) return;
    const finalKill = gameMode === 'pvp' ? false : !!teamBedBroken[bot.teamName];

    recordDeath(bot.teamName, killerName, finalKill);
    netSend({t: 'death', team: bot.teamName, killer: killerName || null, final: finalKill});

    bot.res.iron_ingot = 0;
    bot.res.gold_ingot = 0;
    bot.res.diamond = 0;
    bot.res.emerald = 0;
    bot.blockCount = 0;
    bot.fireballs = 0;
    bot.enderPearls = 0;
    bot.swordIdx = 0;
    if (bot.pickIdx > 1) bot.pickIdx--;
    if (bot.axeIdx > 1) bot.axeIdx--;
    bot.path.length = 0;
    bot.bridging = false;
    bot.mine = null;
    bot.miningActive = false;

    if (finalKill) {
      bot.eliminated = true;
      bot.alive = false;
      bot.respawning = false;
    } else {
      bot.alive = false;
      bot.respawning = true;
      bot.respawnTimer = gameMode === 'pvp' ? PVP_RESPAWN_SECONDS : 5.0;
    }

    if (bot.model) bot.model.visible = false;
    if (bot.nameTag) bot.nameTag.style.display = 'none';

    if (typeof addEventMessage === 'function') {
      addEventMessage('<b>' + bot.name + '</b> was slain by <b>' + (killerName || 'Void') + '</b>' + (finalKill ? ' <b style="color:#ff5555">(FINAL KILL)</b>' : ''), finalKill ? '#ff6666' : '#ffaaaa');
    }
    if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(bot.pos) < 36) {
      SFX.death();
    }
    updateStatusBar();
  }

  const BOT_ARROW_GEO = new THREE.BoxGeometry(0.07, 0.07, 0.72);
  const BOT_ARROW_MAT = new THREE.MeshBasicMaterial({color: 0xe8e8e8});
  const BOT_FIREBALL_GEO = new THREE.SphereGeometry(0.2, 8, 6);
  const BOT_FIREBALL_MAT = new THREE.MeshBasicMaterial({color: 0xff7722});
  const BOT_PEARL_GEO = new THREE.SphereGeometry(0.16, 8, 6);
  const BOT_PEARL_MAT = new THREE.MeshBasicMaterial({color: 0x35e0b8});

  function botSpawnProjectile(bot, kind, aimDir) {
    const dir = aimDir.clone().normalize();
    const speed = kind === 'ender_pearl' ? 26.0 : (kind === 'arrow' ? 28.0 : 18.0);
    const grav = kind === 'ender_pearl' ? 22.0 : (kind === 'arrow' ? 14.0 : 0.0);
    let mesh;
    if (kind === 'arrow') {
      mesh = new THREE.Mesh(BOT_ARROW_GEO, BOT_ARROW_MAT);
      _botScratchQuat.setFromUnitVectors(_projAxis, dir);
      mesh.quaternion.copy(_botScratchQuat);
    } else if (kind === 'ender_pearl') {
      mesh = new THREE.Mesh(BOT_PEARL_GEO, BOT_PEARL_MAT);
    } else {
      mesh = new THREE.Mesh(BOT_FIREBALL_GEO, BOT_FIREBALL_MAT);
    }
    mesh.position.set(bot.pos.x + dir.x * 0.65, bot.pos.y + 1.45 + dir.y * 0.65, bot.pos.z + dir.z * 0.65);
    scene.add(mesh);

    botProjectiles.push({
      kind,
      owner: bot,
      ownerTeam: bot.teamName,
      teamName: bot.teamName,
      pos: mesh.position.clone(),
      vel: dir.multiplyScalar(speed),
      grav,
      life: 4.5,
      mesh
    });
  }

  function botRemoveProjectile(i) {
    const p = botProjectiles[i];
    if (!p) return;
    scene.remove(p.mesh);
    botProjectiles.splice(i, 1);
  }

  function botProjectileFindTarget(p) {
    const now = performance.now();
    if (typeof player !== 'undefined' && player && !player.eliminated && !player.spectator &&
      player.respawnCooldown <= 0 && now >= player.spawnProtectUntil && p.ownerTeam !== PLAYER_TEAM.name) {
      const ph = player.height || 1.8;
      if (Math.abs(p.pos.x - player.pos.x) < 0.42 && Math.abs(p.pos.z - player.pos.z) < 0.42 &&
        p.pos.y > player.pos.y - 0.25 && p.pos.y < player.pos.y + ph + 0.1) {
        return {kind: 'player', ref: player};
      }
    }
    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      if (!rp || rp === p.owner || !rp.alive || rp.eliminated || rp.respawning || rp.teamName === p.ownerTeam) continue;
      const rh = rp.height || 1.8;
      if (Math.abs(p.pos.x - rp.pos.x) < 0.42 && Math.abs(p.pos.z - rp.pos.z) < 0.42 &&
        p.pos.y > rp.pos.y - 0.25 && p.pos.y < rp.pos.y + rh + 0.1) {
        return {kind: rp.isBot ? 'bot' : 'remote', ref: rp};
      }
    }
    return null;
  }

  function botApplyArrowHit(p, hit) {
    const owner = p.owner;
    const ownerName = owner ? owner.name : 'Unknown';
    const dmg = 5.0;
    const dir = _botScratchVec.copy(p.vel).normalize();
    const kb = [dir.x * 6.0, 3.0, dir.z * 6.0];
    const atk = owner ? [owner.pos.x, owner.pos.y, owner.pos.z] : [p.pos.x, p.pos.y, p.pos.z];

    if (hit.kind === 'player') {
      damagePlayer(dmg, ownerName, false, kb, {tool: 'arrow', attackerPos: atk});
    } else if (hit.kind === 'bot') {
      damageBot(hit.ref, dmg, ownerName, new THREE.Vector3(kb[0], kb[1], kb[2]));
    } else {
      const rp = hit.ref;
      try {
        netSendTo(rp.id, {t: 'dmg', target: rp.id, amount: dmg, source: ownerName, kb, tool: 'arrow', atk, _from: NET.myId});
      } catch (e) { }
      rp.flashHurt();
      if (rp.applyOptimisticDamage) rp.applyOptimisticDamage(dmg, remoteIsStalled(rp));
    }

    spawnImpactParticles(p.pos.x, p.pos.y, p.pos.z, false);
    if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(p.pos) < 24) {
      SFX.arrowHit();
    }
  }

  function botExplodeFireball(p) {
    const owner = p.owner;
    const ownerName = owner ? owner.name : 'Fireball';
    const radius = 3.2;
    const atk = owner ? [owner.pos.x, owner.pos.y, owner.pos.z] : [p.pos.x, p.pos.y, p.pos.z];
    const blast = (tx, ty, tz) => Math.hypot(tx - p.pos.x, ty - p.pos.y, tz - p.pos.z);

    if (typeof player !== 'undefined' && player && !player.eliminated && !player.spectator &&
      player.respawnCooldown <= 0 && performance.now() >= player.spawnProtectUntil && p.ownerTeam !== PLAYER_TEAM.name) {
      const d = blast(player.pos.x, player.pos.y + 0.9, player.pos.z);
      if (d <= radius) {
        const fall = 1 - d / radius;
        const dmg = Math.max(2, 7 * (0.4 + 0.6 * fall));
        let kx = player.pos.x - p.pos.x, kz = player.pos.z - p.pos.z;
        const kl = Math.hypot(kx, kz) || 1;
        kx /= kl; kz /= kl;
        damagePlayer(dmg, ownerName, false, [kx * 7 * fall, 1.5 + 4.5 * fall, kz * 7 * fall], {tool: 'fireball', attackerPos: atk});
      }
    }

    for (let i = 0; i < remotePlayers.length; i++) {
      const rp = remotePlayers[i];
      if (!rp || rp === owner || !rp.alive || rp.eliminated || rp.respawning || rp.teamName === p.ownerTeam) continue;
      const d = blast(rp.pos.x, rp.pos.y + 0.9, rp.pos.z);
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const dmg = Math.max(2, 7 * (0.4 + 0.6 * fall));
      let kx = rp.pos.x - p.pos.x, kz = rp.pos.z - p.pos.z;
      const kl = Math.hypot(kx, kz) || 1;
      kx /= kl; kz /= kl;
      const kb = new THREE.Vector3(kx * 7 * fall, 1.5 + 4.5 * fall, kz * 7 * fall);
      if (rp.isBot) {
        damageBot(rp, dmg, ownerName, kb);
      } else {
        try {
          netSendTo(rp.id, {t: 'dmg', target: rp.id, amount: dmg, source: ownerName, kb: [kb.x, kb.y, kb.z], tool: 'fireball', atk, _from: NET.myId});
        } catch (e) { }
        rp.flashHurt();
        if (rp.applyOptimisticDamage) rp.applyOptimisticDamage(dmg, remoteIsStalled(rp));
      }
    }

    for (let i = 0; i < 3; i++) {
      spawnImpactParticles(
        p.pos.x + (Math.random() - 0.5) * 1.2,
        p.pos.y + (Math.random() - 0.5) * 1.2,
        p.pos.z + (Math.random() - 0.5) * 1.2,
        i === 0
      );
    }
    if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(p.pos) < 30) {
      SFX.explosion();
    }
  }

  function updateBotProjectiles(dt) {
    for (let i = botProjectiles.length - 1; i >= 0; i--) {
      const p = botProjectiles[i];
      p.life -= dt;
      if (p.life <= 0 || p.pos.y < -15) {botRemoveProjectile(i); continue;}

      const speed = p.vel.length();
      const steps = Math.max(1, Math.min(8, Math.ceil(speed * dt / 0.35)));
      const sdt = dt / steps;
      let consumed = false;

      for (let s = 0; s < steps; s++) {
        p.vel.y -= p.grav * sdt;
        p.pos.addScaledVector(p.vel, sdt);

        const bx = Math.floor(p.pos.x), by = Math.floor(p.pos.y), bz = Math.floor(p.pos.z);
        if (worldGrid.isSolid(bx, by, bz)) {
          if (p.kind === 'ender_pearl' && p.owner && p.owner.alive && !p.owner.eliminated) {
            const safe = voxelPathfinder.snapGoalVoxel({x: p.pos.x, y: p.pos.y + 1, z: p.pos.z});
            p.owner.pos.set(safe.x + 0.5, safe.y, safe.z + 0.5);
            p.owner.vel.set(0, 0, 0);
            p.owner.onGround = false;
            p.owner.maxFallY = safe.y;
            p.owner.path.length = 0;
            p.owner.bridging = false;
            p.owner.stuckTicks = 0;
            applyEnderPearlLanding(p.owner, {skipMomentum: true});
          } else if (p.kind === 'fireball') {
            botExplodeFireball(p);
          } else {
            spawnImpactParticles(p.pos.x, p.pos.y, p.pos.z, false);
          }
          botRemoveProjectile(i);
          consumed = true;
          break;
        }

        if (p.kind !== 'ender_pearl') {
          const hit = botProjectileFindTarget(p);
          if (hit) {
            if (p.kind === 'fireball') botExplodeFireball(p);
            else botApplyArrowHit(p, hit);
            botRemoveProjectile(i);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      p.mesh.position.copy(p.pos);
      if (p.kind === 'arrow' && p.vel.lengthSq() > 0.01) {
        _botScratchVec.copy(p.vel).normalize();
        _botScratchQuat.setFromUnitVectors(_projAxis, _botScratchVec);
        p.mesh.quaternion.copy(_botScratchQuat);
      }
    }
  }

  function broadcastBotStates(dt) {
    if (NET.mode !== 'host' || !NET.started || bots.length === 0) return;
    botNetAccum += dt;
    if (botNetAccum < 0.08) return;
    botNetAccum = 0;

    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      netSend({
        t: 'st',
        id: bot.id,
        bt: 1,
        n: bot.name,
        tm: bot.teamName,
        tl: bot.botTalentLabel,
        p: [Math.round(bot.pos.x * 100) / 100, Math.round(bot.pos.y * 100) / 100, Math.round(bot.pos.z * 100) / 100],
        r: [Math.round(bot.yaw * 1000) / 1000, Math.round(bot.pitch * 1000) / 1000],
        h: Math.round(bot.health * 10) / 10,
        rs: !!bot.respawning,
        i: bot.heldItemId,
        sn: !!bot.sneak,
        mg: !!bot.miningActive,
        sw: !!bot.swingFlag,
        bw: Math.round((bot.bowCharge || 0) * 100) / 100,
        bh: 'main',
        ar: bot.armor,
        seq: ++bot._seq
      }, {qos: 0});
      bot.swingFlag = false;
    }
  }

  function updateBots(rawDt) {
    if (matchEvolved || matchStarting || NET.mode !== 'host' || !NET.started || bots.length === 0) return;
    const dt = Math.min(rawDt, 0.05);
    for (let i = 0; i < bots.length; i++) {
      botMotor.step(bots[i], dt);
    }
    updateBotProjectiles(dt);
    broadcastBotStates(dt);
  }
