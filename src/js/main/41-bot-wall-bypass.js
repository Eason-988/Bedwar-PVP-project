    /* ==========================================================================
       3-TIER WALL BYPASS & OBSTACLE HANDLER (Surpass / Stack-Over / Break-Through)
       ========================================================================== */
    findBlockingWallColumn(bot, dirX, dirZ) {
      const cx = Math.floor(bot.pos.x);
      const cz = Math.floor(bot.pos.z);
      const ny = Math.floor(bot.pos.y + 0.05);
      const perpX = -dirZ, perpZ = dirX;
      const lateralOffsets = [0, 0.26, -0.26];
      const lookDists = [0.58, 0.85];

      for (let ld = 0; ld < lookDists.length; ld++) {
        const d = lookDists[ld];
        for (let lo = 0; lo < lateralOffsets.length; lo++) {
          const lat = lateralOffsets[lo];
          const gx = Math.floor(bot.pos.x + dirX * d + perpX * lat);
          const gz = Math.floor(bot.pos.z + dirZ * d + perpZ * lat);
          if (gx === cx && gz === cz) continue;

          const footSolid = this.grid.isSolid(gx, ny, gz);
          const headSolid = this.grid.isSolid(gx, ny + 1, gz);
          const aboveHeadSolid = this.grid.isSolid(gx, ny + 2, gz);

          if (footSolid || headSolid) {
            let wallTopY = ny - 1;
            for (let y = ny; y <= ny + 4; y++) {
              if (this.grid.isSolid(gx, y, gz)) wallTopY = y;
              else break;
            }
            const wallHeight = (wallTopY - ny) + 1;
            return {gx, gz, ny, footSolid, headSolid, aboveHeadSolid, wallHeight};
          }
        }
      }
      return null;
    }

    resolveWallObstacle(bot, dirX, dirZ, dt, allowStackOver) {
      const wall = this.findBlockingWallColumn(bot, dirX, dirZ);
      if (!wall) return false;

      const {gx, gz, ny, footSolid, headSolid, aboveHeadSolid, wallHeight} = wall;

      if (footSolid && !headSolid && !aboveHeadSolid && !this.grid.isSolid(Math.floor(bot.pos.x), ny + 2, Math.floor(bot.pos.z))) {
        if (bot.onGround) {
          bot.vel.y = BOT_JUMP_VELOCITY;
          bot.onGround = false;
        }
        return true;
      }

      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
      const canStackOver = allowStackOver &&
        bot.blockCount >= Math.max(3, wallHeight + 1) &&
        wallHeight >= 2 && wallHeight <= 3 &&
        !this.grid.isSolid(gx, ny + wallHeight, gz) &&
        !this.grid.isSolid(gx, ny + wallHeight + 1, gz) &&
        !this.grid.isSolid(Math.floor(bot.pos.x), ny + 2, Math.floor(bot.pos.z)) &&
        !this.grid.isSolid(Math.floor(bot.pos.x), ny + 3, Math.floor(bot.pos.z));

      if (canStackOver && bot.pursuitCooldown <= 0) {
        const fakeHighTarget = {pos: {x: gx + 0.5, y: ny + wallHeight, z: gz + 0.5}};
        const distToWall = Math.max(0.5, Math.hypot(fakeHighTarget.pos.x - bot.pos.x, fakeHighTarget.pos.z - bot.pos.z));
        if (this.executePillarPursuit(bot, dt, fakeHighTarget, distToWall, diff)) {
          return true;
        }
      }

      let targetMineY = null;
      if (headSolid) {
        targetMineY = ny + 1;
      } else if (footSolid && aboveHeadSolid) {
        targetMineY = ny;
      } else if (footSolid) {
        targetMineY = ny;
      }

      if (targetMineY !== null) {
        const blockId = getBlock(gx, targetMineY, gz);
        if (botIsPlayerPlacedBlock(bot, gx, targetMineY, gz, blockId)) {
          const toolId = botBestToolForBlock(bot, blockId);
          bot.wantHeld(toolId);
          bot.lookAt(gx + 0.5, targetMineY + 0.5, gz + 0.5);
          bot.vel.x *= 0.25;
          bot.vel.z *= 0.25;
          this.mineVoxel(bot, gx, targetMineY, gz, blockId, toolId, dt);
          return true;
        }
      }

      if (bot.badCells) bot.badCells.set(gx + ',' + gz, performance.now() + 5000);
      bot.forceRepath = true;
      bot.path.length = 0;
      return false;
    }

    executePillarWaypoint(bot, wp, dt) {
      const targetTopY = Math.floor(wp.y);
      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];

      if (bot.pos.y >= targetTopY - 0.15) {
        const dx = wp.x - bot.pos.x, dz = wp.z - bot.pos.z;
        const d = Math.max(0.001, Math.hypot(dx, dz));
        const spd = BOT_BASE_SPEED * diff.speed * 0.85;
        bot.sneak = false;
        bot.height = 1.8;
        bot._hasMoveIntent = true;
        bot.lookAt(wp.x, bot.pos.y + 1.4, wp.z);
        bot.vel.x = (dx / d) * spd;
        bot.vel.z = (dz / d) * spd;
        return;
      }

      if (bot.blockCount <= 0) {
        bot.path.length = 0;
        bot.forceRepath = true;
        return;
      }

      const sup = getPillarBaseForBot(bot);
      const cx = sup.x + 0.5, cz = sup.z + 0.5;
      const offX = cx - bot.pos.x, offZ = cz - bot.pos.z;
      bot.sneak = true;
      bot.height = 1.5;
      bot._hasMoveIntent = true;
      bot.wantHeld('b' + bot.teamColor);
      bot.vel.x = clamp(offX * 8.0, -2.5, 2.5);
      bot.vel.z = clamp(offZ * 8.0, -2.5, 2.5);
      bot.lookAt(cx, bot.pos.y - 1.1, cz);

      if (bot.onGround && Math.abs(offX) <= 0.28 && Math.abs(offZ) <= 0.28 && bot.pillarCooldown <= 0) {
        bot.vel.y = BOT_PILLAR_JUMP_VELOCITY;
        bot.onGround = false;
      }

      const placeY = sup.y + 1;
      if (
        !bot.onGround &&
        bot.pos.y >= placeY + 1.001 &&
        bot.pos.y <= placeY + 2.5 &&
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

    executeNavigation(bot, dt) {
      bot.miningActive = false;
      bot.wantHeld(bot.state === BOT_STATES.BRIDGE_RUSH && bot.blockCount > 0 ? ('b' + bot.teamColor) : bot.gearSword());

      if (bot.perchedEscapeTimer > 0 && bot.pos.y > botDeckFeetY() + 0.25) {
        this.stepPerchEscape(bot, dt);
        return;
      }

      if (!bot.path || bot.path.length === 0) {
        if (botIsPerchedAboveDeck(bot)) {
          bot.perchedEscapeTimer = 0.65;
          bot.forceRepath = true;
          this.stepPerchEscape(bot, dt);
          return;
        }
        const directGoal = this.brain.getStateGoalPosition(bot);
        if (directGoal) {
          const gdx = directGoal.x - bot.pos.x, gdz = directGoal.z - bot.pos.z;
          const gdist = Math.hypot(gdx, gdz);
          if (gdist > 1.1) {
            const dirX = gdx / gdist, dirZ = gdz / gdist;
            const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
            const traits = bot.traits || {};
            const spd = BOT_BASE_SPEED * diff.speed * (bot.botTalent.speed || 1.0) * (traits.speedJitter || 1.0);

            /* A* produced no path but the goal is across a gap: keep extending
               the bridge toward it instead of walking into the void and
               pushing the edge until the watchdog fires. Every placed block
               also gives the next A* search a cheaper route. */
            const feetY = Math.floor(bot.pos.y + 0.05);
            const stepX = Math.abs(dirX) >= Math.abs(dirZ) ? Math.sign(dirX) : 0;
            const stepZ = Math.abs(dirZ) > Math.abs(dirX) ? Math.sign(dirZ) : 0;
            const aheadX = Math.floor(bot.pos.x) + stepX;
            const aheadZ = Math.floor(bot.pos.z) + stepZ;
            const aheadGround = this.grid.isSolid(aheadX, feetY - 1, aheadZ) ||
              this.grid.isSolid(aheadX, feetY, aheadZ) ||
              this.grid.isSolid(aheadX, feetY - 2, aheadZ);
            if (!aheadGround) {
              if (bot.blockCount > 0 && this.grid.canBridgeTo(aheadX, feetY - 1, aheadZ)) {
                bot.bridging = true;
                bot._hasMoveIntent = true;
                bot.wantHeld('b' + bot.teamColor);
                stepBridgeWaypoint(bot, {x: aheadX + 0.5, y: feetY, z: aheadZ + 0.5, action: 'BRIDGE'}, this.grid, dt);
                return;
              }
              if (bot.blockCount <= 0) {
                /* Nothing left to bridge with: stop feeding the void and head
                   back for a restock instead of standing on the lip. */
                bot.vel.x *= 0.2; bot.vel.z *= 0.2;
                bot.path.length = 0;
                bot.forceRepath = true;
                bot.stateLockUntil = 0;
                if (gameMode !== 'pvp') bot.forceRestock = true;
                return;
              }
            }

            bot._hasMoveIntent = true;
            bot.sneak = false;
            bot.height = 1.8;
            bot.lookAt(directGoal.x, bot.pos.y + 1.5, directGoal.z);
            bot.vel.x = dirX * spd;
            bot.vel.z = dirZ * spd;
            this.resolveWallObstacle(bot, dirX, dirZ, dt, bot.blockCount >= 4);
            return;
          }
        }
        bot.vel.x *= Math.max(0, 1 - dt * 14);
        bot.vel.z *= Math.max(0, 1 - dt * 14);
        bot.sneak = false;
        bot.height = 1.8;
        return;
      }

      while (bot.path.length > 1 && bot.path[0].action === 'WALK' && bot.path[1].action === 'WALK') {
        const d0 = Math.hypot(bot.path[0].x - bot.pos.x, bot.path[0].z - bot.pos.z);
        const d1 = Math.hypot(bot.path[1].x - bot.pos.x, bot.path[1].z - bot.pos.z);
        if (d1 < d0 && Math.abs(bot.path[1].y - bot.pos.y) <= 1.1 &&
          botSegmentClear(bot.pos.x, bot.pos.y + 0.6, bot.pos.z, bot.path[1].x, bot.path[1].y + 0.6, bot.path[1].z)) {
          bot.path.shift();
        } else {
          break;
        }
      }

      const wp = bot.path[0];
      const hDist = Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z);

      if (wp.action === 'BRIDGE') {
        if (bot.blockCount <= 0) {
          bot.path.length = 0;
          bot.bridging = false;
          bot.stateLockUntil = 0;
          if (gameMode !== 'pvp' && !bot.isNearOwnBase()) bot.forceRestock = true;
          return;
        }
        bot.bridging = true;
        bot._hasMoveIntent = true;
        bot.wantHeld('b' + bot.teamColor);
        stepBridgeWaypoint(bot, wp, this.grid, dt);

        const targetVoxel = {x: Math.floor(wp.x), y: Math.floor(wp.y) - 1, z: Math.floor(wp.z)};
        if (this.grid.isSolid(targetVoxel.x, targetVoxel.y, targetVoxel.z) && hDist <= 0.36) {
          bot.path.shift();
        }
        return;
      }

      if (wp.action === 'PILLAR') {
        bot._hasMoveIntent = true;
        this.executePillarWaypoint(bot, wp, dt);
        if (hDist <= 0.36 && Math.abs(wp.y - bot.pos.y) <= 0.45) {
          bot.path.shift();
        }
        return;
      }

      if (wp.action === 'MINE') {
        const gx = Math.floor(wp.x), gy = Math.floor(wp.y), gz = Math.floor(wp.z);
        const headId = getBlock(gx, gy + 1, gz);
        const footId = getBlock(gx, gy, gz);
        const targetY = (headId && !isLadderBlock(headId)) ? (gy + 1) : ((footId && !isLadderBlock(footId)) ? gy : null);
        if (targetY !== null) {
          const blockId = getBlock(gx, targetY, gz);
          if (botIsPlayerPlacedBlock(bot, gx, targetY, gz, blockId)) {
            const toolId = botBestToolForBlock(bot, blockId);
            bot.wantHeld(toolId);
            bot.lookAt(gx + 0.5, targetY + 0.5, gz + 0.5);
            bot.vel.x *= 0.2;
            bot.vel.z *= 0.2;
            this.mineVoxel(bot, gx, targetY, gz, blockId, toolId, dt);
            return;
          }
        }
      }

      bot.bridging = false;
      bot.sneak = false;
      bot.height = 1.8;

      const nextIsBridge = bot.path.length > 1 && bot.path[1].action === 'BRIDGE';
      const inTargetCell = Math.floor(bot.pos.x) === Math.floor(wp.x) && Math.floor(bot.pos.z) === Math.floor(wp.z);
      const shiftRadius = nextIsBridge ? 0.22 : 0.34;

      if (hDist <= shiftRadius && (!nextIsBridge || inTargetCell) && Math.abs(wp.y - bot.pos.y) <= 1.2) {
        bot.path.shift();
        if (bot.path.length === 0) {
          bot.vel.x *= 0.3;
          bot.vel.z *= 0.3;
          return;
        }
      }

      const nextWp = bot.path[0];
      const dx = nextWp.x - bot.pos.x, dz = nextWp.z - bot.pos.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const dirX = dx / dist, dirZ = dz / dist;

      bot._hasMoveIntent = true;
      bot.lookAt(nextWp.x, bot.pos.y + 1.5, nextWp.z);

      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
      const traits = bot.traits || {};
      const speedMult = diff.speed * (bot.botTalent.speed || 1.0) * (traits.speedJitter || 1.0) * (bot.wtapTimer > 0 ? 0.55 : 1.0);
      const moveSpd = BOT_BASE_SPEED * speedMult;

      let strafeX = 0, strafeZ = 0;
      if (bot.nudgeTimer > 0 && !bot._narrowBridge) {
        strafeX = -dirZ * bot.strafeDir * 0.65;
        strafeZ = dirX * bot.strafeDir * 0.65;
      }

      bot.vel.x = (dirX + strafeX) * moveSpd;
      bot.vel.z = (dirZ + strafeZ) * moveSpd;

      if (nextWp.action === 'JUMP' && bot.onGround && dist <= 1.25) {
        bot.vel.y = BOT_JUMP_VELOCITY;
        bot.onGround = false;
      }

      this.resolveWallObstacle(bot, dirX, dirZ, dt, bot.blockCount >= 4);
    }

    mineVoxel(bot, bx, by, bz, blockId, toolId, dt) {
      const key = bx + ',' + by + ',' + bz;
      if (!bot.mine || bot.mine.key !== key) {
        bot.mine = {key, x: bx, y: by, z: bz, id: blockId, progress: 0, duration: botCalcBreakTime(bot, blockId, toolId)};
      }
      bot.miningActive = true;
      bot.swingFlag = true;
      bot.timers.swing = 0.24;
      bot.mine.progress += dt;

      if (bot.mine.progress >= bot.mine.duration) {
        const def = BLOCKS[blockId];
        bot.mine = null;
        bot.miningActive = false;

        if (def && def.bed) {
          const victimTeam = def.bed;
          for (let oz = -1; oz <= 1; oz++) {
            if (getBlock(bx, by, bz + oz) === blockId) {
              applyRemoteBlock(bx, by, bz + oz, 0);
              queueBlockChange(bx, by, bz + oz, 0);
            }
          }
          if (!teamBedBroken[victimTeam]) {
            teamBedBroken[victimTeam] = true;
            recordBedBreak(bot.teamName, victimTeam);
            netSend({t: 'bed', team: victimTeam, by: bot.name, byTeam: bot.teamName});
            updateStatusBar();
            if (typeof addEventMessage === 'function') {
              addEventMessage('<b style="color:#ff8888">' + victimTeam + "'s bed</b> was destroyed by <b>" + bot.name + '</b>', '#ff6666');
            }
            if (typeof SFX !== 'undefined') SFX.bed();
          }
          bot.stateLockUntil = 0;
        } else {
          applyRemoteBlock(bx, by, bz, 0);
          queueBlockChange(bx, by, bz, 0);
          botUnmarkPlacedBlock(bx, by, bz);
          bot.forceRepath = true;
          if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(bot.pos) < 28) {
            SFX.breakBlock();
          }
        }
      }
    }

    executeBreakBed(bot, dt) {
      const targetTeam = bot.targetTeam || this.brain.selectTargetEnemyTeam(bot);
      if (!targetTeam || teamBedBroken[targetTeam.name]) {
        bot.mine = null;
        bot.miningActive = false;
        bot.stateLockUntil = 0;
        return;
      }

      const bedVoxel = botFindBedTargetVoxel(bot, targetTeam);
      if (!bedVoxel) {
        this.executeNavigation(bot, dt);
        return;
      }

      const toolId = botBestToolForBlock(bot, bedVoxel.id);
      bot.wantHeld(toolId);
      bot.lookAt(bedVoxel.x + 0.5, bedVoxel.y + 0.4, bedVoxel.z + 0.5);

      bot.vel.x *= Math.max(0, 1 - dt * 16);
      bot.vel.z *= Math.max(0, 1 - dt * 16);
      bot.sneak = true;
      bot.height = 1.5;

      this.mineVoxel(bot, bedVoxel.x, bedVoxel.y, bedVoxel.z, bedVoxel.id, toolId, dt);
    }

    executePillarPursuit(bot, dt, enemy, dist, diff) {
      bot.pillarPursuitUntil = performance.now() + 250;

      const hasBow = bot.hasBow && (bot.arrows | 0) > 0;
      const ux = (enemy.pos.x - bot.pos.x) / Math.max(0.001, dist);
      const uz = (enemy.pos.z - bot.pos.z) / Math.max(0.001, dist);

      if (bot.blockCount <= 0) {
        bot.pillarAnchor = null;
        if (!hasBow || bot.rangedTimer > 0) {
          bot.pillarPursuitUntil = 0;
          return false;
        }
        const spd = BOT_BASE_SPEED * diff.speed * 0.8;
        const radial = dist < 4.5 ? -0.8 : 0.0;
        bot.vel.x = (ux * radial - uz * bot.strafeDir * 0.55) * spd;
        bot.vel.z = (uz * radial + ux * bot.strafeDir * 0.55) * spd;
        bot._hasMoveIntent = true;
        bot.sneak = false;
        bot.height = 1.8;
        bot.lookAt(enemy.pos.x, enemy.pos.y + 1.2, enemy.pos.z);
        return true;
      }

      if (!bot.pillarAnchor ||
        (bot.onGround && (Math.floor(bot.pos.x) !== bot.pillarAnchor.x || Math.floor(bot.pos.z) !== bot.pillarAnchor.z))) {
        const base = getPillarBaseForBot(bot);
        bot.pillarAnchor = {x: base.x, z: base.z};
      }
      const ax = bot.pillarAnchor.x, az = bot.pillarAnchor.z;

      let supY = Math.floor(bot.pos.y - 0.02);
      for (let y = supY; y >= supY - 5; y--) {
        if (this.grid.isSolid(ax, y, az)) {supY = y; break;}
      }
      const sup = {x: ax, y: supY, z: az};

      if (this.grid.isSolid(sup.x, sup.y + 2, sup.z) || this.grid.isSolid(sup.x, sup.y + 3, sup.z)) {
        bot.pillarPursuitUntil = 0;
        bot.pillarAnchor = null;
        return false;
      }

      const cx = sup.x + 0.5, cz = sup.z + 0.5;
      bot.sneak = true;
      bot.height = 1.5;
      bot._hasMoveIntent = true;
      bot.wantHeld('b' + bot.teamColor);

      const offX = cx - bot.pos.x, offZ = cz - bot.pos.z;
      const pull = bot.onGround ? 8.0 : 6.0;
      bot.vel.x = clamp(offX * pull, -2.5, 2.5);
      bot.vel.z = clamp(offZ * pull, -2.5, 2.5);
      bot.lookAt(enemy.pos.x, enemy.pos.y + 1.2, enemy.pos.z);

      if (bot.onGround && Math.abs(offX) <= 0.35 && Math.abs(offZ) <= 0.35 && bot.pillarCooldown <= 0) {
        bot.vel.y = BOT_PILLAR_JUMP_VELOCITY;
        bot.onGround = false;
      }

      const placeY = sup.y + 1;
      if (
        !bot.onGround &&
        bot.pos.y >= placeY + 0.999 &&
        bot.pos.y <= placeY + 2.6 &&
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

      const towerFeetY = sup.y + 1;
      if (towerFeetY >= enemy.pos.y - 0.1 || bot.blockCount <= 0) {
        bot.vel.x = ux * BOT_BASE_SPEED * diff.speed * 0.9;
        bot.vel.z = uz * BOT_BASE_SPEED * diff.speed * 0.9;
        bot.pursuitCooldown = 0.7;
        bot.pillarPursuitUntil = 0;
        bot.pillarAnchor = null;
        bot.sneak = false;
        bot.height = 1.8;
        bot.path.length = 0;
        bot.forceRepath = true;
      }
      return true;
    }

    executeCombat(bot, dt) {
      bot.miningActive = false;
      bot.sneak = false;
      bot.height = 1.8;
      bot.wantHeld(bot.gearSword());

      const enemy = bot.targetEnemy || bot.nearest;
      if (!enemy || (enemy.ref && (enemy.ref.eliminated || (enemy.isLocalPlayer && (player.eliminated || player.spectator || player.respawnCooldown > 0)) || (!enemy.isLocalPlayer && !enemy.ref.alive)))) {
        bot.targetEnemy = null;
        bot.lastCombatTargetId = null;
        bot._wasInMeleeRange = false;
        bot.stateLockUntil = 0;
        return;
      }

      const diff = BOT_DIFFICULTY[bot.botDifficulty] || BOT_DIFFICULTY[1];
      const traits = bot.traits || {};

      const targetKey = enemy.id || enemy.name || 'target';
      if (bot.lastCombatTargetId !== targetKey) {
        bot.lastCombatTargetId = targetKey;
        bot._wasInMeleeRange = false;
        bot.combatReactionTimer = (diff.reaction || 0.32) * (0.8 + Math.random() * 0.3);
      }

      const dx = enemy.pos.x - bot.pos.x;
      const dz = enemy.pos.z - bot.pos.z;
      const dy = enemy.pos.y - bot.pos.y;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const dirX = dx / dist, dirZ = dz / dist;

      bot.lookAt(enemy.pos.x, enemy.pos.y + 1.35, enemy.pos.z);

      const strafeStyle = traits.strafeStyle || 'circle';
      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        if (dist <= 4.2) {
          bot.strafeTimer = 0.38 + Math.random() * 0.42;
          bot.strafeDir *= -1;
        } else if (strafeStyle === 'erratic') {
          bot.strafeTimer = 0.24 + Math.random() * 0.30;
          bot.strafeDir *= -1;
        } else if (strafeStyle === 'angle_cut') {
          bot.strafeTimer = 0.65 + Math.random() * 0.45;
          bot.strafeDir *= -1;
        } else {
          bot.strafeTimer = 0.70 + Math.random() * 0.55;
          if (Math.random() < 0.65) bot.strafeDir *= -1;
        }
      }

      if (bot.jumpCritCooldown > 0) bot.jumpCritCooldown -= dt;
      if (bot.jumpCritPending && bot.onGround) bot.jumpCritPending = false;

      const hasLineOfSight = botCanSeeEntity(bot, enemy);
      const jumpChance = 0.18 + (traits.meleeAggression || 0.6) * 0.22;
      /* Never jump for a crit while a hit is already charged: the jump would
         gate the attack behind the fall and waste the ready swing. */
      if (hasLineOfSight && bot.onGround && bot.jumpCritCooldown <= 0 && bot.attackTimer > 0.12 && !bot._narrowBridge &&
        dist >= 2.7 && dist <= 4.4 && Math.abs(dy) <= 1.8 && Math.random() < jumpChance * dt) {
        const aheadX = Math.floor(bot.pos.x + dirX * 0.9);
        const aheadZ = Math.floor(bot.pos.z + dirZ * 0.9);
        if (this.hasSafeGroundBelow(aheadX, Math.floor(bot.pos.y + 0.05), aheadZ)) {
          bot.vel.y = BOT_JUMP_VELOCITY;
          bot.onGround = false;
          bot.jumpCritPending = true;
          bot.jumpCritCooldown = 1.0 + Math.random() * 1.1;
          bot.sprintResetReady = true;
        }
      }

      const forwardScale = bot.wtapTimer > 0 ? -0.25 : 1.0;
      const speedMult = diff.speed * (bot.botTalent.speed || 1.0) * (traits.speedJitter || 1.0);
      const moveSpd = BOT_BASE_SPEED * speedMult;
      const onNarrowBridge = !!bot._narrowBridge;
      const hasBridgeWp = bot.path && bot.path.length > 0 && bot.path[0].action === 'BRIDGE';

      // Read opponent's swing cooldown to inform spacing inside melee range
      let enemyAttackReady = false;
      let enemyJustSwung = false;
      if (enemy.isLocalPlayer) {
        const maxTicks = Math.max(1, player.attackTicksMax || 12);
        const sinceSwing = (typeof player.ticksSinceLastSwing === 'number') ? player.ticksSinceLastSwing : 999;
        enemyAttackReady = dist <= 3.7 && sinceSwing >= maxTicks * 0.80;
        enemyJustSwung = sinceSwing <= 4;
      } else if (enemy.ref && typeof enemy.ref.attackTimer === 'number') {
        enemyAttackReady = dist <= 3.7 && enemy.ref.attackTimer <= 0.10;
        enemyJustSwung = enemy.ref.attackTimer > 0.32;
      }
      if (bot.combatBackoffTimer > 0) enemyAttackReady = true;

      // Commit forward into melee range instead of retreating prematurely outside reach
      let radial = 0;
      let strafeWeight = 0;
      if (dist > 2.85) {
        radial = 0.85;
        strafeWeight = onNarrowBridge ? 0 : 0.55;
      } else if (dist < 1.95) {
        radial = -0.55;
        strafeWeight = onNarrowBridge ? 0 : 0.80;
      } else {
        /* Close the last half block while the swing is charged instead of
           orbiting at max reach forever. */
        const pressing = bot.attackTimer <= 0.05 && dist > 2.05 && !enemyAttackReady;
        radial = pressing ? 0.55 : (enemyJustSwung ? 0.30 : (enemyAttackReady ? -0.15 : 0.15));
        strafeWeight = onNarrowBridge ? 0 : (pressing ? 0.35 : 0.90);
      }

      if (bot.combatBackoffTimer > 0) {
        radial = -0.65;
        if (!onNarrowBridge) strafeWeight = 0.95;
      }

      // Only pillar pursue if enemy is genuinely perched above a climbable wall (not just mid-jump)
      const pursuing = performance.now() < (bot.pillarPursuitUntil || 0) && bot.pos.y > botDeckFeetY() + 0.4;
      const pursuitRange = pursuing ? 8.5 : 5.8;
      const needClimb = pursuing || (dy >= 2.6 && dist <= 5.5);
      if (needClimb && dist <= pursuitRange && bot.pursuitCooldown <= 0) {
        if (this.executePillarPursuit(bot, dt, enemy, dist, diff)) return;
      }

      if (!hasLineOfSight && dist <= 12.0) {
        bot._hasMoveIntent = true;
        const canStackWall = !onNarrowBridge && bot.blockCount >= 4 && ((traits.rushDrive || 0.5) >= 0.52 || diff.build >= 0.78);
        if (this.resolveWallObstacle(bot, dirX, dirZ, dt, canStackWall)) {
          return;
        }
        if (bot.path && bot.path.length > 0 && !bot.pathBlocked) {
          this.executeNavigation(bot, dt);
          return;
        }
      }

      const probeX = Math.floor(bot.pos.x + dirX * 0.75);
      const probeZ = Math.floor(bot.pos.z + dirZ * 0.75);
      const probeY = Math.floor(bot.pos.y + 0.05);
      const groundAhead = this.grid.isSolid(probeX, probeY, probeZ) ||
        this.grid.isSolid(probeX, probeY - 1, probeZ) ||
        this.grid.isSolid(probeX, probeY - 2, probeZ);

      if (hasBridgeWp || (dist > 2.85 && !groundAhead)) {
        if (hasBridgeWp) {
          bot._hasMoveIntent = true;
          this.executeNavigation(bot, dt);
        } else if (bot.blockCount > 0) {
          const stepX = Math.abs(dirX) >= Math.abs(dirZ) ? Math.sign(dirX) : 0;
          const stepZ = Math.abs(dirZ) > Math.abs(dirX) ? Math.sign(dirZ) : 0;
          const nextWp = {x: Math.floor(bot.pos.x) + stepX + 0.5, y: probeY, z: Math.floor(bot.pos.z) + stepZ + 0.5, action: 'BRIDGE'};
          bot.bridging = true;
          bot._hasMoveIntent = true;
          bot.wantHeld('b' + bot.teamColor);
          stepBridgeWaypoint(bot, nextWp, this.grid, dt);
        } else {
          bot.vel.x = -dirX * moveSpd * 0.6;
          bot.vel.z = -dirZ * moveSpd * 0.6;
        }
      } else if (dist > 6.5 && bot.path && bot.path.length > 0 && groundAhead && !bot.pathBlocked) {
        bot._hasMoveIntent = true;
        this.executeNavigation(bot, dt);
        bot.lookAt(enemy.pos.x, enemy.pos.y + 1.35, enemy.pos.z);
      } else if (dist > 2.15) {
        bot._hasMoveIntent = true;
        const radialF = radial * forwardScale;
        let vx = (dirX * radialF - dirZ * bot.strafeDir * strafeWeight) * moveSpd;
        let vz = (dirZ * radialF + dirX * bot.strafeDir * strafeWeight) * moveSpd;
        const vLen = Math.hypot(vx, vz);
        if (vLen > moveSpd) {
          vx = (vx / vLen) * moveSpd;
          vz = (vz / vLen) * moveSpd;
        }
        bot.vel.x = vx;
        bot.vel.z = vz;
        this.resolveWallObstacle(bot, dirX, dirZ, dt, bot.blockCount >= 4);
      } else {
        bot._hasMoveIntent = true;
        if (!hasLineOfSight) {
          bot.vel.x = dirX * moveSpd * 0.4;
          bot.vel.z = dirZ * moveSpd * 0.4;
          this.resolveWallObstacle(bot, dirX, dirZ, dt, bot.blockCount >= 4);
        } else if (onNarrowBridge) {
          const push = dist > 1.75 ? 0.45 : 0.0;
          bot.vel.x = dirX * moveSpd * push * forwardScale;
          bot.vel.z = dirZ * moveSpd * push * forwardScale;
        } else {
          const radialF = radial * forwardScale;
          let vx = (dirX * radialF - dirZ * bot.strafeDir * strafeWeight) * moveSpd;
          let vz = (dirZ * radialF + dirX * bot.strafeDir * strafeWeight) * moveSpd;
          const vLen = Math.hypot(vx, vz);
          if (vLen > moveSpd) {
            vx = (vx / vLen) * moveSpd;
            vz = (vz / vLen) * moveSpd;
          }
          bot.vel.x = vx;
          bot.vel.z = vz;
        }
      }

      const maxMeleeReach = 2.85 + (diff.aim || 0.8) * 0.15;
      const desiredYaw = Math.atan2(-dx, -dz);
      const yawErr = Math.abs(botWrapAngle(desiredYaw - bot.yaw));
      const maxAimCone = (1.15 - (diff.aim || 0.8)) * 0.85 + 0.16;

      /* Melee-range latch with hysteresis. The old code retriggered the
         reaction delay every time the bot drifted across the exact reach
         boundary, which meant a bot circling at ~2.8 blocks never got to
         swing. Enter at reach, leave only well outside it. */
      const meleeEnter = dist <= maxMeleeReach && Math.abs(dy) <= 2.3;
      const meleeExit = dist > maxMeleeReach + 0.9 || Math.abs(dy) > 3.1;
      if (meleeEnter && !bot._wasInMeleeRange) {
        bot.combatReactionTimer = Math.max(
          bot.combatReactionTimer,
          (diff.reaction || 0.32) * (0.45 + Math.random() * 0.25)
        );
      }
      bot._wasInMeleeRange = meleeEnter ? true : (meleeExit ? false : !!bot._wasInMeleeRange);
      const inMeleeRange = bot._wasInMeleeRange;

      /* Aim penalty for a completely wrong facing, but rate-limited so it can
         never pin the reaction timer forever. */
      const nowAim = performance.now();
      if (yawErr > 1.25 && bot.combatReactionTimer <= 0 && nowAim - (bot._aimPenaltyAt || 0) > 600) {
        bot._aimPenaltyAt = nowAim;
        bot.combatReactionTimer = (diff.reaction || 0.32) * 0.50;
      }

      if (
        dist <= maxMeleeReach &&
        Math.abs(dy) <= 2.3 &&
        bot.attackTimer <= 0 &&
        bot.combatReactionTimer <= 0 &&
        yawErr <= maxAimCone &&
        (!bot.jumpCritPending || bot.vel.y < -0.2) &&
        hasLineOfSight
      ) {
        const useKbStick = bot.hasKbStick && (onNarrowBridge || Math.random() < 0.28) && dist <= 3.4;
        const weaponId = useKbStick ? 'knockback_stick' : bot.gearSword();
        bot.wantHeld(weaponId);

        const wdef = ITEMS[weaponId] || null;
        const wstack = {id: weaponId};
        const baseDmg = getBaseAttackDamage(wdef, wstack);
        const wTicks = getAttackTicksFor(wdef, wstack);
        const sharpLvl = (teamUpgrades[bot.teamName] && teamUpgrades[bot.teamName].sharpness) || 0;

        const wtapBonus = strafeStyle === 'wtap_heavy' ? 1.25 : 1.0;
        const didWtap = Math.random() < (diff.wtap || 0.55) * wtapBonus;
        const botSprint = didWtap && bot.wtapTimer <= 0 && !bot.sneak;
        const crit = !bot.onGround && bot.vel.y < 0 && !botSprint;
        const rawDmg = (baseDmg + sharpLvl * 1.25) * (crit ? PVP_FEEL.critMultiplier : 1.0) * diff.damage * (bot.botTalent.dmg || 1.0) * (traits.dmgJitter || 1.0);

        const botSprintReset = didWtap || !!bot.sprintResetReady;
        bot.sprintResetReady = false;
        const kbHoriz = weaponId === 'knockback_stick' ? 22 : pvpHorizontalKb(botSprintReset);
        const kbVert = weaponId === 'knockback_stick' ? 8.5 : pvpVerticalKb();
        _botScratchVec.set(dirX * kbHoriz, kbVert, dirZ * kbHoriz);
        const botTool = (wdef && wdef.tool) || 'fist';

        const baseCd = wTicks / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
        const jitter = Math.random() * 0.14 * (1.1 - (diff.aim || 0.8));
        bot.attackTimer = baseCd + jitter;
        bot.wtapTimer = 0.14;
        bot.combatBackoffTimer = 0.22 + Math.random() * 0.20;
        if (!onNarrowBridge && Math.random() < 0.65) bot.strafeDir *= -1;
        bot.jumpCritPending = false;
        bot.swingFlag = true;
        bot.timers.swing = 0.28;
        bot.lastSuccessfulAttackAt = performance.now();

        if (enemy.isLocalPlayer) {
          if (typeof damagePlayer === 'function') {
            damagePlayer(rawDmg, bot.name, false, [_botScratchVec.x, _botScratchVec.y, _botScratchVec.z], {attackerPos: [bot.pos.x, bot.pos.y, bot.pos.z], tool: botTool, crit});
          }
        } else if (enemy.ref) {
          if (enemy.ref.isBot) {
            damageBot(enemy.ref, rawDmg, bot.name, _botScratchVec);
          } else {
            netSendTo(enemy.id, {t: 'dmg', target: enemy.id, amount: rawDmg, source: bot.name, kb: [_botScratchVec.x, _botScratchVec.y, _botScratchVec.z], tool: botTool, crit, atk: [bot.pos.x, bot.pos.y, bot.pos.z]});
            enemy.ref.flashHurt();
          }
        }
        const impactPos = enemy.isLocalPlayer ? player.pos : ((enemy.ref && enemy.ref.renderPos) || enemy.pos);
        if (impactPos) spawnImpactParticles(impactPos.x, impactPos.y + 1.15, impactPos.z, crit);
        if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(bot.pos) < 24) {
          SFX.swordSwing();
          SFX.hit(crit);
        }
      }
    }

    strandedRecovery(bot) {
      const minBlocks = bot.botTalent.minBlocks || 16;
      if (bot.isNearOwnBase() || bot.blockCount >= minBlocks) {
        bot._strandedTries = 0;
        bot._voidWalk = false;
        return;
      }
      bot._strandedTries = (bot._strandedTries || 0) + 1;
      if (bot._strandedTries < 3) return;
      if (bot.enderPearls > 0) {
        bot.enderPearls--;
        bot._strandedTries = 0;
        if (typeof botSpawnProjectile === 'function') {
          _botScratchVec.set(bot.team.spawnX - bot.pos.x, (BASE_Y + 6) - bot.pos.y, bot.team.spawnZ - bot.pos.z);
          botSpawnProjectile(bot, 'ender_pearl', _botScratchVec);
        }
      } else {
        bot._voidWalk = true;
      }
    }

    updateWatchdog(bot, dt, nowMs) {
      if (!bot.lastCheckPos) {
        bot.lastCheckPos = bot.pos.clone();
        bot.stuckCheckTimer = 0;
        return;
      }

      bot.stuckCheckTimer += dt;
      if (bot.stuckCheckTimer < 0.5) return;

      if (nowMs < (bot.pillarPursuitUntil || 0) || bot.miningActive || bot.isPillaringUp) {
        bot.lastCheckPos.copy(bot.pos);
        bot.stuckCheckTimer = 0;
        bot.stuckTicks = 0;
        return;
      }

      const perchedAboveDeck = botIsPerchedAboveDeck(bot) && !bot.isPillaringUp;
      const activelyMoving = (bot._hasMoveIntent || perchedAboveDeck) && bot.state !== BOT_STATES.BREAK_BED;
      /* Holding melee range is stationary on purpose. Only count it as stuck
         once the bot has gone a while without landing a hit. */
      const meleeTargetDist = bot.targetEnemy
        ? Math.hypot(bot.targetEnemy.pos.x - bot.pos.x, bot.targetEnemy.pos.z - bot.pos.z) : 99;
      const meleeFresh = bot.state === BOT_STATES.ATTACK_PLAYER && meleeTargetDist <= 3.6 &&
        (nowMs - (bot.lastSuccessfulAttackAt || 0)) < 1600;

      if (activelyMoving) {
        bot.idleTicks = 0;
        const disp = Math.hypot(bot.pos.x - bot.lastCheckPos.x, bot.pos.z - bot.lastCheckPos.z);
        if (disp < 0.25 && meleeFresh) {
          bot.stuckTicks = 0;
        } else if (disp < 0.25) {
          bot.stuckTicks = (bot.stuckTicks || 0) + 1;

          if (bot.bridging && bot.stuckTicks <= 2) {
            bot.lastCheckPos.copy(bot.pos);
            bot.stuckCheckTimer = 0;
            return;
          }

          if (perchedAboveDeck) bot.perchedEscapeTimer = 0.75;

          if (bot.stuckTicks === 1) {
            if (bot.onGround && !isBotOnNarrowBridge(bot, this.grid) && !perchedAboveDeck) {
              bot.vel.y = BOT_JUMP_VELOCITY;
              bot.onGround = false;
            }
            bot.strafeDir *= -1;
            bot.nudgeTimer = 0.35;
          } else if (bot.stuckTicks === 2) {
            const aheadX = Math.floor(bot.pos.x - Math.sin(bot.targetYaw) * 0.8);
            const aheadZ = Math.floor(bot.pos.z - Math.cos(bot.targetYaw) * 0.8);
            if (bot.badCells) bot.badCells.set(aheadX + ',' + aheadZ, nowMs + 6000);
            bot.path.length = 0;
            bot.forceRepath = true;
          } else if (bot.stuckTicks >= 3) {
            /* Mid-fight, a stationary bot is usually circling a target it can
               still hit: keep the target and reposition instead of abandoning
               combat (which used to send it back to the base mid-duel). The
               range must be the real melee reach, not 6 blocks: a target on
               the far side of a gap is unreachable and keeping it made the
               abort -> jump -> abort loop repeat forever. */
            const keepFighting = bot.state === BOT_STATES.ATTACK_PLAYER && bot.targetEnemy && meleeTargetDist <= 3.6;
            bot.path.length = 0;
            bot.forceRepath = true;
            bot.bridging = false;
            bot.mine = null;
            bot.miningActive = false;
            bot.stuckTicks = 0;
            bot.stuckAborted = true;
            bot.stateLockUntil = 0;
            bot.strafeDir *= -1;
            bot.nudgeTimer = 0.4;
            if (keepFighting) {
              if (bot.onGround) { bot.vel.y = BOT_JUMP_VELOCITY; bot.onGround = false; }
              bot.combatBackoffTimer = Math.min(bot.combatBackoffTimer || 0, 0.10);
            } else {
              bot.targetEnemy = null;
              bot.targetTeam = null;
              if (gameMode === 'pvp') {
                bot.state = bot.nearest ? BOT_STATES.ATTACK_PLAYER : BOT_STATES.BRIDGE_RUSH;
              } else {
                bot.state = bot.bedThreat ? BOT_STATES.DEFEND_BASE : BOT_STATES.GATHER_GEN;
              }
              this.strandedRecovery(bot);
            }
          }
        } else {
          bot.stuckTicks = 0;
        }
      } else {
        bot.stuckTicks = 0;
        let busy = bot.miningActive || bot.isPillaringUp || bot.bridging ||
          bot.state === BOT_STATES.ATTACK_PLAYER || bot.state === BOT_STATES.BREAK_BED;
        if (!busy) {
          const needWool = bot.blockCount < (bot.botTalent.minBlocks || 16);
          const strandedNoWool = needWool && !bot.isNearOwnBase();
          for (let gi = 0; gi < generators.length; gi++) {
            const g = generators[gi];
            if (strandedNoWool && g.type !== 'iron' && g.type !== 'gold') continue;
            if (Math.hypot(g.pos.x - bot.pos.x, g.pos.z - bot.pos.z) <= 3.6 && Math.abs(g.pos.y - bot.pos.y) <= 2.4) {
              const isHomeGen = bot.isNearOwnBase() && Math.hypot(g.pos.x - bot.team.x, g.pos.z - bot.team.z) <= BASE_R + 2.5;
              const needGold = (bot.swordIdx < 2 && bot.res.gold_ingot < 7) || (bot.armorIdx < 2 && bot.res.gold_ingot < 12);
              if (!isHomeGen || needWool || bot.res.iron_ingot < 10 || (needGold && (bot.homeStayTime || 0) < 6.0)) {
                busy = true;
              }
              break;
            }
          }
        }
        if (!busy && bot.state === BOT_STATES.BUY_GEAR && bot.isNearOwnBase()) {
          const shopDist = bot.team.shopPos ? Math.hypot(bot.team.shopPos.x - bot.pos.x, bot.team.shopPos.z - bot.pos.z) : 99;
          const upgDist = bot.team.upgradePos ? Math.hypot(bot.team.upgradePos.x - bot.pos.x, bot.team.upgradePos.z - bot.pos.z) : 99;
          if (shopDist <= 4.5 || upgDist <= 4.5) busy = true;
        }

        if (busy) {
          bot.idleTicks = 0;
        } else {
          bot.idleTicks = (bot.idleTicks || 0) + 1;
          if (bot.idleTicks >= 4) {
            bot.idleTicks = 0;
            if (bot.badCells) {
              let px, pz;
              if (bot.path && bot.path.length >= 2) {
                px = Math.floor(bot.path[0].x);
                pz = Math.floor(bot.path[0].z);
              } else {
                px = Math.floor(bot.pos.x - Math.sin(bot.targetYaw) * 0.9);
                pz = Math.floor(bot.pos.z - Math.cos(bot.targetYaw) * 0.9);
              }
              if (px !== Math.floor(bot.pos.x) || pz !== Math.floor(bot.pos.z)) {
                bot.badCells.set(px + ',' + pz, nowMs + 4000);
              }
            }
            bot.path.length = 0;
            bot.pathGoalKey = '';
            bot.forceRepath = true;
            bot.stateLockUntil = 0;
            const strandedFar = !bot.isNearOwnBase() && bot.blockCount < (bot.botTalent.minBlocks || 16);
            if (bot.state === BOT_STATES.GATHER_GEN && (strandedFar || (bot.isNearOwnBase() && bot.blockCount >= (bot.botTalent.minBlocks || 16)))) {
              const hunt = this.brain.selectTargetEnemyTeam(bot);
              if (hunt) {bot.targetTeam = hunt; bot.state = BOT_STATES.BRIDGE_RUSH;}
              else {bot.targetEnemy = null; bot.state = BOT_STATES.DEFEND_BASE;}
              bot.stateTime = 0;
            }
            this.strandedRecovery(bot);
            if (bot.onGround) {bot.vel.y = BOT_JUMP_VELOCITY; bot.onGround = false;}
            bot.strafeDir *= -1;
            bot.nudgeTimer = 0.4;
          }
        }
      }

      bot.lastCheckPos.copy(bot.pos);
      bot.stuckCheckTimer = 0;
    }

    hasSafeGroundBelow(gx, gy, gz) {
      const deckY = botDeckFeetY();
      const maxDrop = gy > deckY ? Math.min(6, gy - deckY + 2) : 3;
      for (let drop = 1; drop <= maxDrop; drop++) {
        if (this.grid.isSolid(gx, gy - drop, gz)) return true;
      }
      return false;
    }

    integratePhysics(bot, dt) {
      const prevOnGround = bot.onGround;
      const activeBridgeWp = bot.path && bot.path.length > 0 && bot.path[0].action === 'BRIDGE';

      if (!bot._voidWalk && bot.onGround && !bot.bridging && !activeBridgeWp && !bot.isPillaringUp && bot.perchedEscapeTimer <= 0 && (bot.knockbackTime || 0) <= 0) {
        const gy = Math.floor(bot.pos.y + 0.05);
        const curGx = Math.floor(bot.pos.x), curGz = Math.floor(bot.pos.z);
        const nextGx = Math.floor(bot.pos.x + bot.vel.x * dt);
        const nextGz = Math.floor(bot.pos.z + bot.vel.z * dt);

        const wpAllowsCell = (gx, gz) => {
          if (!bot.path || bot.path.length === 0) return false;
          const w0 = bot.path[0];
          if (Math.floor(w0.x) === gx && Math.floor(w0.z) === gz) return true;
          if (bot.path.length > 1) {
            const w1 = bot.path[1];
            if (Math.floor(w1.x) === gx && Math.floor(w1.z) === gz) return true;
          }
          return false;
        };

        if (nextGx !== curGx && !this.hasSafeGroundBelow(nextGx, gy, curGz) && !wpAllowsCell(nextGx, curGz)) {
          bot.vel.x = 0;
          bot.sneak = true;
        }
        if (nextGz !== curGz && !this.hasSafeGroundBelow(curGx, gy, nextGz) && !wpAllowsCell(curGx, nextGz)) {
          bot.vel.z = 0;
          bot.sneak = true;
        }
      }

      if ((bot.knockbackTime || 0) > 0) {
        bot.knockbackTime = Math.max(0, bot.knockbackTime - dt);
        const kbDrag = Math.max(0, 1 - dt * 4.5);
        bot.vel.x *= kbDrag;
        bot.vel.z *= kbDrag;
      }

      if (isInLadderBlock(bot.pos)) {
        bot.vel.y = bot._hasMoveIntent ? 4.0 : 0;
      } else {
        bot.vel.y = Math.max(-TERMINAL_VELOCITY, bot.vel.y - BOT_GRAVITY * dt);
      }

      bot.onGround = false;
      bot.pos.x += bot.vel.x * dt;
      resolveAxisFor(bot, 0, bot.vel.x * dt);

      bot.pos.z += bot.vel.z * dt;
      resolveAxisFor(bot, 2, bot.vel.z * dt);

      bot.pos.y += bot.vel.y * dt;
      resolveAxisFor(bot, 1, bot.vel.y * dt);

      if (!bot.onGround && checkGroundFor(bot)) bot.onGround = true;

      if (bot.onGround && isOnSlippery(bot.pos)) {
        bot.vel.x *= 0.96;
        bot.vel.z *= 0.96;
      }

      if (bot.onGround || bot.vel.y > 0) {
        if (!prevOnGround && bot.onGround) {
          const fallDist = bot.maxFallY - bot.pos.y;
          if (fallDist > 3.5 && performance.now() > (bot.noFallDamageUntil || 0)) {
            damageBot(bot, Math.floor(fallDist - 3.0), 'Fall', null, true);
          }
        }
        bot.maxFallY = bot.pos.y;
      }

      if (bot.pos.y < -6) {
        const killer = (bot.lastAttacker && (performance.now() - bot.lastAttackAt < 10000)) ? bot.lastAttacker : 'Void';
        killBot(bot, killer);
      }
    }
  }

  const botMotor = new BotMotor(worldGrid, voxelPathfinder, botBrain);

