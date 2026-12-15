  /* ============================================================================
     BRIDGE WAYPOINT EXECUTION & LEGIT BRIDGING STYLES
     ========================================================================== */
  function getBotBridgeStyleSpec(bot) {
    const styleKey = bot.activeBridgeStyle || (bot.traits && bot.traits.bridgeStyle) || (bot.botTalent && bot.botTalent.bridges && bot.botTalent.bridges[0]) || 'ninja';
    return BOT_BRIDGE_STYLES[styleKey] || BOT_BRIDGE_STYLES.ninja;
  }

  function getSupportBlockForBot(bot, preferVoxel) {
    const by = Math.floor(bot.pos.y - 0.02);
    const cx = Math.floor(bot.pos.x);
    const cz = Math.floor(bot.pos.z);
    const r = 0.29;
    const candidates = [];
    const seen = new Set();

    const tryAdd = (gx, gz) => {
      const k = gx + ',' + gz;
      if (seen.has(k)) return;
      seen.add(k);
      if (worldGrid.isSolid(gx, by, gz)) candidates.push({x: gx, y: by, z: gz});
    };

    tryAdd(cx, cz);
    const offsets = [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]];
    for (let i = 0; i < offsets.length; i++) {
      tryAdd(Math.floor(bot.pos.x + offsets[i][0]), Math.floor(bot.pos.z + offsets[i][1]));
    }

    if (candidates.length === 0) return {x: cx, y: by, z: cz};
    if (candidates.length === 1 || !preferVoxel) return candidates[0];
    /* Prefer the block under the body centre: the edge clamp in
       moveTowardEdge() restricts the bot to this block, so picking a side
       lane at a wide bridge junction could pin it outside the window. */
    if (worldGrid.isSolid(cx, by, cz)) return {x: cx, y: by, z: cz};

    let best = candidates[0], bestScore = 1e9;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const d = Math.hypot((c.x + 0.5) - (preferVoxel.x + 0.5), (c.z + 0.5) - (preferVoxel.z + 0.5));
      if (d < bestScore) {bestScore = d; best = c;}
    }
    return best;
  }

  function getPillarBaseForBot(bot) {
    const cx = Math.floor(bot.pos.x);
    const cz = Math.floor(bot.pos.z);
    const startY = Math.floor(bot.pos.y - 0.02);
    for (let y = startY; y >= startY - 4; y--) {
      if (worldGrid.isSolid(cx, y, cz)) return {x: cx, y, z: cz};
    }
    const r = 0.3;
    const offsets = [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]];
    for (let i = 0; i < offsets.length; i++) {
      const sx = Math.floor(bot.pos.x + offsets[i][0]);
      const sz = Math.floor(bot.pos.z + offsets[i][1]);
      for (let y = startY; y >= startY - 4; y--) {
        if (worldGrid.isSolid(sx, y, sz)) return {x: sx, y, z: sz};
      }
    }
    return {x: cx, y: startY, z: cz};
  }

  function isBotOnNarrowBridge(bot, world) {
    const by = Math.floor(bot.pos.y - 0.02);
    const cx = Math.floor(bot.pos.x);
    const cz = Math.floor(bot.pos.z);
    let solidNeighbors = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < 4; i++) {
      const nx = cx + dirs[i][0];
      const nz = cz + dirs[i][1];
      if (world.isSolid(nx, by, nz) || world.isSolid(nx, by + 1, nz) || world.isSolid(nx, by - 1, nz)) {
        solidNeighbors++;
      }
    }
    return solidNeighbors <= 2;
  }

  function isNearLedge(bot, targetVoxel, maxDist) {
    const limit = maxDist == null ? 0.54 : maxDist;
    const dx = Math.max(targetVoxel.x - bot.pos.x, 0, bot.pos.x - (targetVoxel.x + 1));
    const dz = Math.max(targetVoxel.z - bot.pos.z, 0, bot.pos.z - (targetVoxel.z + 1));
    return Math.hypot(dx, dz) <= limit;
  }

  function moveTowardEdge(bot, targetVoxel, supOverride) {
    const style = getBotBridgeStyleSpec(bot);
    const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
    const sup = supOverride || getSupportBlockForBot(bot, targetVoxel);

    const dirX = clamp((targetVoxel.x + 0.5) - (sup.x + 0.5), -1, 1);
    const dirZ = clamp((targetVoxel.z + 0.5) - (sup.z + 0.5), -1, 1);
    const dirLen = Math.max(0.001, Math.hypot(dirX, dirZ));
    const ux = dirX / dirLen;
    const uz = dirZ / dirLen;

    const edgeFrac = style.edgeFrac || 0.36;
    const edgeX = sup.x + 0.5 + dirX * edgeFrac;
    const edgeZ = sup.z + 0.5 + dirZ * edgeFrac;

    const dx = edgeX - bot.pos.x;
    const dz = edgeZ - bot.pos.z;
    const dist = Math.hypot(dx, dz);

    const narrowBridge = isBotOnNarrowBridge(bot, worldGrid);
    const mustSneak = style.sneakMode === 'always' || bot.rangedThreatTimer > 0 ||
      narrowBridge || isNearLedge(bot, targetVoxel, 0.58);
    bot.sneak = mustSneak;
    bot.height = mustSneak ? 1.5 : 1.8;

    const sprintMult = mustSneak ? 0.70 : 1.06;
    const moveSpd = BOT_BASE_SPEED * diff.speed * (style.speed || 1.0) * sprintMult;

    if (dist > 0.025) {
      bot.vel.x = (dx / dist) * moveSpd;
      bot.vel.z = (dz / dist) * moveSpd;
    } else {
      bot.vel.x = ux * moveSpd * 0.14;
      bot.vel.z = uz * moveSpd * 0.14;
    }

    const minSafeX = sup.x + 0.18, maxSafeX = sup.x + 0.82;
    const minSafeZ = sup.z + 0.18, maxSafeZ = sup.z + 0.82;
    if (bot.pos.x < minSafeX && bot.vel.x < 0) bot.vel.x = 0;
    if (bot.pos.x > maxSafeX && bot.vel.x > 0) bot.vel.x = 0;
    if (bot.pos.z < minSafeZ && bot.vel.z < 0) bot.vel.z = 0;
    if (bot.pos.z > maxSafeZ && bot.vel.z > 0) bot.vel.z = 0;
  }

  function moveTowardCenter(bot, cx, cy, cz) {
    const dx = cx - bot.pos.x;
    const dz = cz - bot.pos.z;
    const dist = Math.hypot(dx, dz);
    const style = getBotBridgeStyleSpec(bot);
    const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];

    const staySneaked = style.sneakMode === 'always' || isBotOnNarrowBridge(bot, worldGrid);
    bot.sneak = staySneaked;
    bot.height = staySneaked ? 1.5 : 1.8;

    const moveSpd = BOT_BASE_SPEED * diff.speed * (style.speed || 1.0) * (staySneaked ? 0.74 : 1.08);
    if (dist > 0.04) {
      bot.vel.x = (dx / dist) * moveSpd;
      bot.vel.z = (dz / dist) * moveSpd;
    } else {
      bot.vel.x = 0;
      bot.vel.z = 0;
    }
  }

  function stepBridgeWaypoint(bot, wp, world, dt) {
    let targetVoxel = {x: Math.floor(wp.x), y: Math.floor(wp.y) - 1, z: Math.floor(wp.z)};
    const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
    const style = getBotBridgeStyleSpec(bot);
    const sup = getSupportBlockForBot(bot, targetVoxel);

    const bdiag = bot._lastBridge || (bot._lastBridge = {});
    bdiag.at = performance.now();
    bdiag.wp = {x: wp.x, y: wp.y, z: wp.z, action: wp.action};
    bdiag.sup = {x: sup.x, y: sup.y, z: sup.z};
    bdiag.placed = false;
    bdiag.redirect = false;

    if (!world.isSolid(targetVoxel.x, targetVoxel.y, targetVoxel.z) &&
      !world.hasAdjacentSupport(targetVoxel.x, targetVoxel.y, targetVoxel.z)) {
      const optA = {x: targetVoxel.x, y: targetVoxel.y, z: sup.z};
      const optB = {x: sup.x, y: targetVoxel.y, z: targetVoxel.z};
      if (!world.isSolid(optA.x, optA.y, optA.z) && world.hasAdjacentSupport(optA.x, optA.y, optA.z)) {
        targetVoxel = optA;
        wp.x = optA.x + 0.5;
        wp.z = optA.z + 0.5;
        bdiag.redirect = 'A';
      } else if (!world.isSolid(optB.x, optB.y, optB.z) && world.hasAdjacentSupport(optB.x, optB.y, optB.z)) {
        targetVoxel = optB;
        wp.x = optB.x + 0.5;
        wp.z = optB.z + 0.5;
        bdiag.redirect = 'B';
      } else {
        bot.path.length = 0;
        bot.forceRepath = true;
        return;
      }
    }
    bdiag.target = {x: targetVoxel.x, y: targetVoxel.y, z: targetVoxel.z};

    const bridgeDx = clamp((targetVoxel.x + 0.5) - (sup.x + 0.5), -1, 1);
    const bridgeDz = clamp((targetVoxel.z + 0.5) - (sup.z + 0.5), -1, 1);

    moveTowardEdge(bot, targetVoxel, sup);

    const aim = botBridgeFaceAim(bot, targetVoxel, world, {x: bridgeDx, z: bridgeDz});
    const eyeY = botEyeY(bot);
    if (aim) {
      const horizToAim = Math.hypot(aim.x - bot.pos.x, aim.z - bot.pos.z);
      if (horizToAim < 0.24) {
        bot.lookAt(bot.pos.x + (bridgeDx || 0.01) * 0.65, aim.y, bot.pos.z + (bridgeDz || 0.01) * 0.65);
        if (style.yawOffset) bot.targetYaw = botWrapAngle(bot.targetYaw + style.yawOffset);
      } else {
        bot.lookAt(aim.x, aim.y, aim.z);
        if (style.yawOffset) bot.targetYaw = botWrapAngle(bot.targetYaw + style.yawOffset * 0.5);
      }
    }

    const gateAim = !!aim;
    const gateGround = bot.onGround;
    const gateVel = bot.vel.y >= -0.15;
    const gateCd = bot.placeCooldown <= 0;
    const gateBlocks = bot.blockCount > 0;
    const gateEmpty = !world.isSolid(targetVoxel.x, targetVoxel.y, targetVoxel.z);
    const gateSupport = world.hasAdjacentSupport(targetVoxel.x, targetVoxel.y, targetVoxel.z);
    const gateLedge = isNearLedge(bot, targetVoxel, 0.56);
    const ledgeDx = Math.max(targetVoxel.x - bot.pos.x, 0, bot.pos.x - (targetVoxel.x + 1));
    const ledgeDz = Math.max(targetVoxel.z - bot.pos.z, 0, bot.pos.z - (targetVoxel.z + 1));
    bdiag.aim = gateAim;
    bdiag.onGround = gateGround;
    bdiag.velY = Math.round(bot.vel.y * 1000) / 1000;
    bdiag.cooldown = Math.round(bot.placeCooldown * 1000) / 1000;
    bdiag.blocks = bot.blockCount;
    bdiag.empty = gateEmpty;
    bdiag.support = gateSupport;
    bdiag.ledge = gateLedge;
    bdiag.ledgeDist = Math.round(Math.hypot(ledgeDx, ledgeDz) * 100) / 100;

    if (!gateSupport && gateLedge) {
      bot.vel.x *= 0.2;
      bot.vel.z *= 0.2;
      bot.sneak = true;
      bot.height = 1.5;
      bot.path.length = 0;
      bot.forceRepath = true;
      return;
    }

    if (
      gateAim &&
      gateGround &&
      gateVel &&
      gateCd &&
      gateBlocks &&
      gateEmpty &&
      gateSupport &&
      gateLedge
    ) {
      const horiz = Math.max(0.18, Math.hypot(aim.x - bot.pos.x, aim.z - bot.pos.z));
      const needPitch = clamp(-Math.atan2(eyeY - aim.y, horiz), -1.45, 1.45);
      const ignoreSelf = bot.pos.y >= targetVoxel.y + 0.96 ? bot : null;
      bdiag.needPitch = Math.round(needPitch * 100) / 100;
      bdiag.pitch = Math.round(bot.pitch * 100) / 100;
      bdiag.ignoreSelf = !!ignoreSelf;

      if (Math.abs(bot.pitch - needPitch) <= 0.55 &&
        world.placeBlock(targetVoxel.x, targetVoxel.y, targetVoxel.z, bot.teamColor, ignoreSelf, bot.teamName)) {
        bdiag.placed = true;
        bot.blockCount--;
        bot.placeCooldown = diff.placeCd || 0.15;
        bot.bridgeStepCount = (bot.bridgeStepCount || 0) + 1;
        bot.stuckTicks = 0;
        bot.swingFlag = true;
        bot.timers.swing = 0.25;
        if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(bot.pos) < 28) {
          SFX.place();
        }
        if (style.hopEvery > 0 && (bot.bridgeStepCount % style.hopEvery === 0) && bot.onGround) {
          bot.vel.y = 5.2;
          bot.onGround = false;
        }
      }
    }

    if (world.isSolid(targetVoxel.x, targetVoxel.y, targetVoxel.z)) {
      moveTowardCenter(bot, targetVoxel.x + 0.5, targetVoxel.y + 1, targetVoxel.z + 0.5);
    }

    /* Self-healing stall breaker: a bot that neither places a block nor moves
       for most of a second is wedged on the lip (bad aim, no valid face, a
       wide-bridge support mismatch...). Waiting for the watchdog leaves it
       standing there for several seconds and can loop through an abort and
       re-rush cycle; drop the path and let A* route around the marked cell
       right away instead. */
    const stallPos = bot._bridgeStallPos || (bot._bridgeStallPos = {x: bot.pos.x, z: bot.pos.z});
    const moved = Math.hypot(bot.pos.x - stallPos.x, bot.pos.z - stallPos.z);
    const atTarget = world.isSolid(targetVoxel.x, targetVoxel.y, targetVoxel.z) &&
      Math.hypot(targetVoxel.x + 0.5 - bot.pos.x, targetVoxel.z + 0.5 - bot.pos.z) <= 0.5;
    if (bdiag.placed || moved > 0.08 || atTarget) {
      bot.bridgeStallTimer = 0;
      stallPos.x = bot.pos.x; stallPos.z = bot.pos.z;
    } else {
      bot.bridgeStallTimer = (bot.bridgeStallTimer || 0) + (dt || 0.016);
      if (bot.bridgeStallTimer > 0.7) {
        bot.bridgeStallTimer = 0;
        if (bot.badCells) bot.badCells.set(Math.floor(wp.x) + ',' + Math.floor(wp.z), performance.now() + 3000);
        bot.path.length = 0;
        bot.forceRepath = true;
        bot.stateLockUntil = 0;
      }
    }
  }

