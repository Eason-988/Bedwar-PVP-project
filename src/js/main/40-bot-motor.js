  /* ============================================================================
     LAYER 4: BotMotor (Per-Frame Steering, Edge-Bridging, Wall Bypass & Combat)
     ========================================================================== */
  class BotMotor {
    constructor(grid, pathfinder, brain) {
      this.grid = grid;
      this.pathfinder = pathfinder;
      this.brain = brain;
    }

    step(bot, rawDt) {
      const dt = Math.min(rawDt, 0.05);
      if (dt <= 0) return;

      const nowMs = performance.now();
      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];

      if (bot.eliminated) return;
      if (bot.respawning || !bot.alive) {
        if (teamBedBroken[bot.teamName]) {
          bot.eliminated = true;
          bot.respawning = false;
          return;
        }
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          bot.resetSpawn();
          if (gameMode === 'pvp') applyBotPvpKit(bot);
          if (typeof addEventMessage === 'function') {
            addEventMessage('<b>' + bot.name + '</b> respawned', '#9fe0ff');
          }
        }
        return;
      }

      /* One voxel probe per bot per frame instead of a dozen: every AI branch
         below reads this cached narrow-bridge flag. Physics safety checks
         still probe the live position. */
      bot._narrowBridge = isBotOnNarrowBridge(bot, this.grid);

      bot.stateTime += dt;
      bot.pathTimer = Math.max(0, bot.pathTimer - dt);
      bot.attackTimer = Math.max(0, bot.attackTimer - dt);
      bot.hurtTimer = Math.max(0, (bot.hurtTimer || 0) - dt);
      bot.placeCooldown = Math.max(0, bot.placeCooldown - dt);
      bot.shopCooldown = Math.max(0, (bot.shopCooldown || 0) - dt);
      bot.rangedTimer = Math.max(0, bot.rangedTimer - dt);
      bot.wtapTimer = Math.max(0, bot.wtapTimer - dt);
      bot.nudgeTimer = Math.max(0, (bot.nudgeTimer || 0) - dt);
      bot.combatReactionTimer = Math.max(0, bot.combatReactionTimer - dt);
      bot.combatBackoffTimer = Math.max(0, (bot.combatBackoffTimer || 0) - dt);
      bot.rangedThreatTimer = Math.max(0, bot.rangedThreatTimer - dt);
      bot.pillarCooldown = Math.max(0, bot.pillarCooldown - dt);
      bot.pursuitCooldown = Math.max(0, bot.pursuitCooldown - dt);
      bot.perchedEscapeTimer = Math.max(0, bot.perchedEscapeTimer - dt);
      bot.timeSinceDamage += dt;

      if (bot.isNearOwnBase()) {
        bot.homeStayTime = (bot.homeStayTime || 0) + dt;
        if (bot.state === BOT_STATES.DEFEND_BASE && !bot.bedThreat) {
          bot.homeDefenseTime = (bot.homeDefenseTime || 0) + dt;
        }
      } else {
        bot.homeStayTime = 0;
        bot.homeDefenseTime = 0;
      }

      if (bot.isNearOwnBase() || bot.blockCount >= (bot.botTalent.minBlocks || 16)) {
        bot._strandedTries = 0;
        bot._voidWalk = false;
      }

      if (bot.health < bot.maxHealth && bot.timeSinceDamage >= 4.0) {
        bot.regenAccum += dt;
        if (bot.regenAccum >= 1.5) {
          bot.regenAccum = 0;
          bot.health = Math.min(bot.maxHealth, bot.health + 1);
        }
      } else {
        bot.regenAccum = 0;
      }

      this.collectNearbyGenerators(bot, dt);

      bot.decisionTimer -= dt;
      if (bot.decisionTimer <= 0) {
        bot.decisionTimer = diff.decision || BOT_BRAIN_INTERVAL;
        this.brain.evaluate(bot, nowMs);
      }

      this.detectIncomingRangedThreat(bot, diff);

      if (bot.pos.y < BASE_Y - 1.5 && bot.vel.y < -2.0) {
        this.tryVoidClutch(bot, nowMs);
      }

      bot._hasMoveIntent = false;
      bot.bridging = false;
      bot._desiredHeld = null;

      const needsPillarRecovery =
        !bot._voidWalk &&
        (bot.knockbackTime || 0) <= 0 &&
        bot.blockCount > 0 &&
        (bot.isPillaringUp || bot.pos.y < BASE_Y - 0.35) &&
        (bot.onGround || bot.isPillaringUp);

      if ((bot.knockbackTime || 0) > 0) {
        bot.miningActive = false;
        bot.sneak = false;
        bot.height = 1.8;
        bot.isPillaringUp = false;
      } else if (needsPillarRecovery) {
        this.executePillarRecovery(bot, dt);
      } else if (bot.state === BOT_STATES.BREAK_BED) {
        bot.isPillaringUp = false;
        this.executeBreakBed(bot, dt);
      } else if (bot.state === BOT_STATES.ATTACK_PLAYER || (bot.state === BOT_STATES.DEFEND_BASE && bot.targetEnemy && Math.hypot(bot.targetEnemy.pos.x - bot.pos.x, bot.targetEnemy.pos.z - bot.pos.z) <= 8.5)) {
        bot.isPillaringUp = false;
        this.executeCombat(bot, dt);
      } else {
        bot.isPillaringUp = false;
        this.executeNavigation(bot, dt);
      }

      if ((bot.knockbackTime || 0) <= 0 && !bot.isPillaringUp && bot.state !== BOT_STATES.BREAK_BED && bot.onGround) {
        this.tryRangedAttack(bot, dt, diff);
      } else if (bot.bowCharging) {
        /* The draw animation must not stick when the ranged path is skipped. */
        bot.bowCharging = false; bot.bowCharge = 0; bot.bowDrawTimer = 0;
      }

      if ((bot.knockbackTime || 0) <= 0 && !bot.isPillaringUp && bot.rangedThreatTimer > 0) {
        this.applyRangedEvasion(bot, dt, diff);
      }

      if ((bot.knockbackTime || 0) <= 0 && !bot.isPillaringUp && bot.isNearOwnBase() && !bot.bedThreat &&
        bot.state !== BOT_STATES.BRIDGE_RUSH && bot.state !== BOT_STATES.ATTACK_PLAYER && (bot.homeDefenseTime || 0) < 4.5) {
        botTryPlaceBedDefense(bot);
      }

      bot.setHeldSoon(bot._desiredHeld || bot.gearSword());

      this.updateWatchdog(bot, dt, nowMs);
      this.integratePhysics(bot, dt);

      const turnMult = bot.bridging ? 1.85 : 1.15;
      const turnAlpha = Math.min(1, dt * (12 + bot.botDifficulty * 3) * turnMult);
      const yd = botWrapAngle(bot.targetYaw - bot.yaw);
      if (Math.abs(yd) > 0.008) bot.yaw += yd * turnAlpha;
      const pd = bot.targetPitch - bot.pitch;
      if (Math.abs(pd) > 0.008) bot.pitch += pd * turnAlpha;
    }

    collectNearbyGenerators(bot, dt) {
      bot._genFrac = bot._genFrac || {iron_ingot: 0, gold_ingot: 0, diamond: 0, emerald: 0};

      // Collect from both iron and gold spawners at the forge simultaneously
      for (let i = 0; i < generators.length; i++) {
        const g = generators[i];
        const d = Math.hypot(g.pos.x - bot.pos.x, g.pos.z - bot.pos.z);
        if (d <= 3.8 && Math.abs(g.pos.y - bot.pos.y) <= 2.6) {
          const key = g.type === 'iron' ? 'iron_ingot' : g.type === 'gold' ? 'gold_ingot' : g.type === 'diamond' ? 'diamond' : 'emerald';
          const rate = 1.0 / Math.max(0.5, g.max || 1.5);
          bot._genFrac[key] += rate * dt * 1.25;
          if (bot._genFrac[key] >= 1.0) {
            const whole = Math.floor(bot._genFrac[key]);
            bot._genFrac[key] -= whole;
            bot.res[key] = Math.min(64, (bot.res[key] || 0) + whole);
          }
        }
      }

      // Also vacuum any loose physical dropped items (gold/iron/diamonds/emeralds) nearby
      const dropLists = [];
      if (typeof droppedItems !== 'undefined' && Array.isArray(droppedItems)) dropLists.push(droppedItems);
      if (typeof drops !== 'undefined' && Array.isArray(drops)) dropLists.push(drops);
      for (let l = 0; l < dropLists.length; l++) {
        const list = dropLists[l];
        for (let i = list.length - 1; i >= 0; i--) {
          const item = list[i];
          if (!item || !item.pos) continue;
          const d = Math.hypot(item.pos.x - bot.pos.x, item.pos.z - bot.pos.z);
          if (d <= 3.6 && Math.abs(item.pos.y - bot.pos.y) <= 2.4) {
            const id = item.id || item.itemId || item.type;
            const cnt = item.count || 1;
            if (botCollectDrop(bot, id, cnt)) {
              if (item.mesh && typeof scene !== 'undefined') scene.remove(item.mesh);
              list.splice(i, 1);
            }
          }
        }
      }
    }

    tryVoidClutch(bot, nowMs) {
      if (bot._voidWalk) return;
      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
      if (nowMs - bot.lastClutch < 2200) return;

      if (bot.enderPearls > 0 && Math.random() < diff.clutch) {
        bot.enderPearls--;
        bot.lastClutch = nowMs;
        if (typeof botSpawnProjectile === 'function') {
          _botScratchVec.set(bot.team.spawnX - bot.pos.x, (BASE_Y + 6) - bot.pos.y, bot.team.spawnZ - bot.pos.z);
          botSpawnProjectile(bot, 'ender_pearl', _botScratchVec);
        }
        return;
      }

      if (bot.blockCount > 0 && Math.random() < diff.clutch) {
        const bx = Math.floor(bot.pos.x);
        const bz = Math.floor(bot.pos.z);
        const tryYs = [Math.floor(bot.pos.y - 0.5), Math.floor(bot.pos.y - 1.2), Math.floor(bot.pos.y + 0.1)];
        for (let i = 0; i < tryYs.length; i++) {
          const by = tryYs[i];
          if (this.grid.hasAdjacentSupport(bx, by, bz) && this.grid.placeBlock(bx, by, bz, bot.teamColor, bot)) {
            bot.blockCount--;
            bot.lastClutch = nowMs;
            bot.isPillaringUp = true;
            bot.pos.x = bx + 0.5;
            bot.pos.z = bz + 0.5;
            if (bot.pos.y < by + 1.0) bot.pos.y = by + 1.02;
            bot.vel.set(0, 0, 0);
            bot.onGround = true;
            break;
          }
        }
      }
    }

    executePillarRecovery(bot, dt) {
      bot.isPillaringUp = true;
      bot._hasMoveIntent = true;
      bot.miningActive = false;
      bot.sneak = true;
      bot.height = 1.5;
      bot.wantHeld('b' + bot.teamColor);

      if (bot.onGround && bot.pos.y >= BASE_Y + 0.9) {
        bot.isPillaringUp = false;
        bot.sneak = false;
        bot.height = 1.8;
        bot.path.length = 0;
        bot.forceRepath = true;
        bot.stateLockUntil = 0;
        return;
      }

      const sup = getPillarBaseForBot(bot);
      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
      const headBlocked = bot.onGround && (this.grid.isSolid(sup.x, sup.y + 2, sup.z) || this.grid.isSolid(sup.x, sup.y + 3, sup.z));

      if (headBlocked) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (let i = 0; i < 4; i++) {
          const nx = sup.x + dirs[i][0], nz = sup.z + dirs[i][1];
          if (!this.grid.isSolid(nx, sup.y, nz) && !this.grid.isSolid(nx, sup.y + 1, nz) && !this.grid.isSolid(nx, sup.y + 2, nz)) {
            stepBridgeWaypoint(bot, {x: nx + 0.5, y: sup.y + 1, z: nz + 0.5, action: 'BRIDGE'}, this.grid, dt);
            return;
          }
        }
      }

      const cx = sup.x + 0.5, cz = sup.z + 0.5;
      const offX = cx - bot.pos.x, offZ = cz - bot.pos.z;
      bot.vel.x = clamp(offX * 8.0, -2.5, 2.5);
      bot.vel.z = clamp(offZ * 8.0, -2.5, 2.5);
      bot.lookAt(cx, bot.pos.y - 1.2, cz);

      if (bot.onGround && bot.pillarCooldown <= 0 && Math.abs(offX) <= 0.2 && Math.abs(offZ) <= 0.2) {
        bot.vel.y = BOT_PILLAR_JUMP_VELOCITY;
        bot.onGround = false;
      }

      const placeY = sup.y + 1;
      if (
        !bot.onGround &&
        bot.pos.y >= placeY + 1.001 &&
        bot.pos.y <= placeY + 2.5 &&
        bot.blockCount > 0 &&
        bot.placeCooldown <= 0 &&
        !this.grid.isSolid(sup.x, placeY, sup.z) &&
        this.grid.hasAdjacentSupport(sup.x, placeY, sup.z)
      ) {
        if (this.grid.placeBlock(sup.x, placeY, sup.z, bot.teamColor, bot)) {
          bot.blockCount--;
          bot.placeCooldown = Math.max(0.12, diff.placeCd || 0.15);
          bot.pillarCooldown = 0.08;
          bot.swingFlag = true;
          bot.timers.swing = 0.24;
          if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(bot.pos) < 28) {
            SFX.place();
          }
        }
      }
    }

    detectIncomingRangedThreat(bot, diff) {
      const ex = bot.pos.x, ey = bot.pos.y + 1.0, ez = bot.pos.z;

      const checkList = (list) => {
        if (!Array.isArray(list)) return false;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (!p || !p.pos || !p.vel || p.owner === bot || p.ownerId === bot.id || p.teamName === bot.teamName) continue;
          const toBotX = ex - p.pos.x, toBotY = ey - p.pos.y, toBotZ = ez - p.pos.z;
          const dist = Math.hypot(toBotX, toBotY, toBotZ);
          if (dist > 20 || dist < 0.5) continue;
          const spd = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
          if (spd < 1.0) continue;
          const dot = (p.vel.x * toBotX + p.vel.y * toBotY + p.vel.z * toBotZ) / (spd * dist);
          if (dot > 0.86) {
            bot.rangedThreatTimer = 0.55;
            bot.rangedThreatDir = {x: p.vel.x / spd, z: p.vel.z / spd};
            return true;
          }
        }
        return false;
      };

      if (checkList(botProjectiles)) return;
      if (typeof projectiles !== 'undefined' && checkList(projectiles)) return;

      const checkShooter = (entPos, entYaw, heldId, isDrawing) => {
        if (!entPos) return false;
        const dx = ex - entPos.x, dz = ez - entPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 28 || dist < 4.5) return false;
        if (!isDrawing && heldId !== 'bow' && heldId !== 'fireball') return false;
        const lookX = -Math.sin(entYaw || 0), lookZ = -Math.cos(entYaw || 0);
        if ((lookX * dx + lookZ * dz) / dist > 0.94 && Math.random() < (0.35 + diff.aim * 0.5)) {
          bot.rangedThreatTimer = 0.45;
          bot.rangedThreatDir = {x: dx / dist, z: dz / dist};
          return true;
        }
        return false;
      };

      if (typeof player !== 'undefined' && player && !player.eliminated && !player.spectator && PLAYER_TEAM.name !== bot.teamName) {
        const pHeld = player.heldItemId || (typeof getHeldItemId === 'function' ? getHeldItemId() : '');
        const pDrawing = !!(player.bowDrawing || player.isBowDrawing || (player.bowCharge && player.bowCharge > 0));
        if (checkShooter(player.pos, player.yaw, pHeld, pDrawing)) return;
      }

      for (let i = 0; i < remotePlayers.length; i++) {
        const rp = remotePlayers[i];
        if (!rp || rp === bot || !rp.alive || rp.eliminated || rp.teamName === bot.teamName) continue;
        if (checkShooter(rp.pos, rp.yaw, rp.heldItemId, rp.bowDrawing)) return;
      }
    }

    applyRangedEvasion(bot, dt, diff) {
      if (!bot.onGround) return;
      if (Math.random() < dt * 2.5) bot.dodgeStrafeDir *= -1;

      const tx = bot.rangedThreatDir.x || 0, tz = bot.rangedThreatDir.z || 0;
      const perpX = -tz * bot.dodgeStrafeDir, perpZ = tx * bot.dodgeStrafeDir;

      if (bot._narrowBridge) {
        if (bot.blockCount > 6 && bot.placeCooldown <= 0 && diff.build >= 0.75) {
          const bx = Math.floor(bot.pos.x + Math.round(perpX));
          const by = Math.floor(bot.pos.y + 1.0);
          const bz = Math.floor(bot.pos.z + Math.round(perpZ));
          if (!this.grid.isSolid(bx, by, bz) && this.grid.hasAdjacentSupport(bx, by, bz) &&
            this.grid.placeBlock(bx, by, bz, bot.teamColor, bot)) {
            bot.blockCount--;
            bot.placeCooldown = diff.placeCd || 0.15;
          }
        }
        return;
      }

      const speedJitter = (bot.traits && bot.traits.speedJitter) || 1.0;
      const dodgeSpd = BOT_BASE_SPEED * diff.speed * speedJitter * 0.85;
      bot.vel.x += perpX * dodgeSpd * 0.55;
      bot.vel.z += perpZ * dodgeSpd * 0.55;
      bot._hasMoveIntent = true;

      if (Math.random() < 0.05 * diff.aim) {
        const aheadX = Math.floor(bot.pos.x + perpX * 0.8);
        const aheadZ = Math.floor(bot.pos.z + perpZ * 0.8);
        if (this.hasSafeGroundBelow(aheadX, Math.floor(bot.pos.y + 0.05), aheadZ)) {
          bot.vel.y = BOT_JUMP_VELOCITY;
          bot.onGround = false;
        }
      }
    }

    tryRangedAttack(bot, dt, diff) {
      if (typeof botSpawnProjectile !== 'function') return;
      if (bot.bridging || bot._narrowBridge) {bot.bowDrawTimer = 0; bot.bowCharging = false; bot.bowCharge = 0; return;}
      const enemy = bot.targetEnemy || bot.nearest;
      if (!enemy || !enemy.pos) {bot.bowDrawTimer = 0; bot.bowCharging = false; bot.bowCharge = 0; return;}

      const traits = bot.traits || {};
      const rangedBias = traits.rangedBias ?? 0.5;
      const dx = enemy.pos.x - bot.pos.x, dy = enemy.pos.y - bot.pos.y, dz = enemy.pos.z - bot.pos.z;
      const dist = Math.hypot(dx, dz);

      const minBowDist = rangedBias >= 0.70 ? 5.2 : 6.8;
      const maxBowDist = rangedBias >= 0.70 ? 32.0 : 26.0;
      const vertGap = Math.abs(dy);
      const bowDist = Math.hypot(dist, dy * 0.8);
      const inBowRange = bowDist >= Math.min(minBowDist, 3.0) && bowDist <= maxBowDist && (dist >= minBowDist || vertGap >= 1.6);

      if (!inBowRange || !botCanSeeEntity(bot, enemy)) {bot.bowDrawTimer = 0; bot.bowCharging = false; bot.bowCharge = 0; return;}

      const evx = (enemy.vel && enemy.vel.x) || 0, evz = (enemy.vel && enemy.vel.z) || 0;
      const spread = (1.05 - diff.aim) * (rangedBias >= 0.70 ? 0.10 : 0.15);

      if (bot.hasBow && (bot.arrows || 0) > 0 && bot.rangedTimer <= 0) {
        bot.wantHeld('bow');
        bot.bowDrawTimer += dt;
        const tFlight = bowDist / 28.0;
        const predX = enemy.pos.x + evx * tFlight * diff.aim;
        const predZ = enemy.pos.z + evz * tFlight * diff.aim;
        const predY = enemy.pos.y + 1.15 + 0.5 * 14.0 * tFlight * tFlight;
        bot.lookAt(predX, predY, predZ);

        if (rangedBias >= 0.70 && bot.onGround) {
          const prefRange = traits.preferredBowRange || 12.0;
          const ux = dx / Math.max(0.001, dist), uz = dz / Math.max(0.001, dist);
          const radial = dist < prefRange - 1.5 ? -0.45 : (dist > prefRange + 3.0 ? 0.35 : 0.0);
          const kiteSpd = BOT_BASE_SPEED * diff.speed * 0.72;
          bot.vel.x = (ux * radial - uz * bot.dodgeStrafeDir * 0.52) * kiteSpd;
          bot.vel.z = (uz * radial + ux * bot.dodgeStrafeDir * 0.52) * kiteSpd;
          bot._hasMoveIntent = true;
        }

        const requiredDraw = Math.max(0.50, 0.92 - diff.aim * 0.35);
        /* Drive the visible draw animation: the model reads these the same
           way it reads a real player's synced bowCharge. */
        bot.bowCharging = true;
        bot.bowHand = 'main';
        bot.bowCharge = clamp(bot.bowDrawTimer / requiredDraw, 0, 1);
        if (bot.bowDrawTimer >= requiredDraw) {
          bot.bowDrawTimer = 0;
          bot.bowCharging = false;
          bot.bowCharge = 0;
          bot.arrows--;
          bot.rangedTimer = Math.max(0.85, (1.55 - diff.aim * 0.5) * (1.15 - rangedBias * 0.3));
          bot.swingFlag = true;
          bot.timers.swing = 0.25;
          _botScratchVec.set(
            (predX - bot.pos.x) + (Math.random() - 0.5) * spread * dist,
            predY - botEyeY(bot),
            (predZ - bot.pos.z) + (Math.random() - 0.5) * spread * dist
          );
          botSpawnProjectile(bot, 'arrow', _botScratchVec);
        }
        return;
      }
      bot.bowDrawTimer = 0;
      bot.bowCharging = false;
      bot.bowCharge = 0;

      if (bot.fireballs > 0 && bot.rangedTimer <= 0 && dist >= 7.0 && dist <= 24.0) {
        const tFlight = dist / 18.0;
        const predX = enemy.pos.x + evx * tFlight * diff.aim;
        const predZ = enemy.pos.z + evz * tFlight * diff.aim;
        const predY = enemy.pos.y + 0.45;
        bot.wantHeld('fireball');
        bot.lookAt(predX, predY, predZ);
        bot.fireballs--;
        bot.rangedTimer = 1.55;
        bot.swingFlag = true;
        bot.timers.swing = 0.25;
        _botScratchVec.set(
          (predX - bot.pos.x) + (Math.random() - 0.5) * spread * dist,
          predY - botEyeY(bot),
          (predZ - bot.pos.z) + (Math.random() - 0.5) * spread * dist
        );
        botSpawnProjectile(bot, 'fireball', _botScratchVec);
        return;
      }

      if (bot.enderPearls > 0 && bot.rangedTimer <= 0 && bot.state === BOT_STATES.BRIDGE_RUSH &&
        bot.health >= 12 && dist >= 16.0 && dist <= 27.0 && Math.abs(dy) <= 4.0) {
        bot.enderPearls--;
        bot.rangedTimer = 2.5;
        _botScratchVec.set(dx, (dy + 1.5) + dist * 0.22, dz);
        botSpawnProjectile(bot, 'ender_pearl', _botScratchVec);
      }
    }

    stepPerchEscape(bot, dt) {
      const targetX = bot.team.spawnX ?? bot.team.x;
      const targetZ = bot.team.spawnZ ?? bot.team.z;
      const dx = targetX - bot.pos.x, dz = targetZ - bot.pos.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
      const moveSpd = BOT_BASE_SPEED * diff.speed * 0.9;

      bot.sneak = false;
      bot.height = 1.8;
      bot._hasMoveIntent = true;
      bot.lookAt(targetX, bot.pos.y + 1.2, targetZ);
      bot.vel.x = (dx / dist) * moveSpd;
      bot.vel.z = (dz / dist) * moveSpd;
    }

