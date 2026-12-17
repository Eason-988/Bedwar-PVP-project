  /* ============================================================================
     LAYER 3: BotBrain (Utility-Weighted Decision Engine)
     ========================================================================== */
  const BOT_STATES = {
    GATHER_GEN: 'GATHER_GEN',
    BUY_GEAR: 'BUY_GEAR',
    BRIDGE_RUSH: 'BRIDGE_RUSH',
    ATTACK_PLAYER: 'ATTACK_PLAYER',
    BREAK_BED: 'BREAK_BED',
    DEFEND_BASE: 'DEFEND_BASE',
    RETREAT: 'RETREAT'
  };

  class BotBrain {
    constructor(grid, pathfinder) {
      this.grid = grid;
      this.pathfinder = pathfinder;
    }

    gatherActiveEnemies(bot) {
      const enemies = [];
      if (typeof player !== 'undefined' && player && !player.eliminated && !player.spectator && player.respawnCooldown <= 0 && PLAYER_TEAM.name !== bot.teamName) {
        enemies.push({id: NET.myId || 'local_player', name: NET.myName || 'Player', teamName: PLAYER_TEAM.name, pos: player.pos, vel: player.vel, health: player.health, isLocalPlayer: true, ref: player});
      }
      for (let i = 0; i < remotePlayers.length; i++) {
        const rp = remotePlayers[i];
        if (!rp || rp === bot || !rp.alive || rp.eliminated || rp.respawning || rp.teamName === bot.teamName) continue;
        if (rp.effects && rp.effects.invis > 0 && rp.hurtTime <= 0 && rp.pos.distanceTo(bot.pos) > 4.5) continue;
        enemies.push({id: rp.id, name: rp.name, teamName: rp.teamName, pos: rp.pos, vel: rp.vel, health: rp.health, isLocalPlayer: false, ref: rp});
      }
      return enemies;
    }

    findNearestEnemy(bot, enemies) {
      let best = null, bestD = 1e9;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const d = Math.hypot(e.pos.x - bot.pos.x, e.pos.z - bot.pos.z);
        if (d < bestD) {bestD = d; best = e;}
      }
      if (bot.targetLockUntil > performance.now() && bot.lockedTargetId) {
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const id = e.id || e.name;
          if (id !== bot.lockedTargetId) continue;
          const d = Math.hypot(e.pos.x - bot.pos.x, e.pos.z - bot.pos.z);
          if (d <= bestD + 4.5) {best = e; bestD = d;}
          break;
        }
      }
      return {enemy: best, dist: bestD};
    }

    findEnemyWithinBedRadius(bot, enemies, radius) {
      const bed = bot.team && bot.team.bedPos;
      if (!bed || teamBedBroken[bot.teamName]) return null;
      let best = null, bestD = radius;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const d = Math.hypot(e.pos.x - (bed.x + 0.5), e.pos.z - (bed.z + 1.0));
        if (d <= bestD && Math.abs(e.pos.y - BASE_Y) <= 8) {bestD = d; best = e;}
      }
      return best;
    }

    selectTargetEnemyTeam(bot) {
      const traits = bot.traits || {};
      const pref = traits.targetPreference || 'nearest';
      const nowMs = performance.now();
      if (bot.targetTeamLockUntil > nowMs && bot.lockedTeamName) {
        const locked = TEAMS.find(t => t.name === bot.lockedTeamName && t.name !== bot.teamName);
        if (locked) {
          const bedAlive = !teamBedBroken[locked.name];
          const aliveCount = botTeamAliveCount(locked.name);
          const active = botTeamHasActiveMember(locked.name);
          if (gameMode === 'pvp' || bedAlive || active || aliveCount > 0) return locked;
        }
      }
      let bestTeam = null, bestScore = -1e9;
      for (let i = 0; i < TEAMS.length; i++) {
        const t = TEAMS[i];
        if (t.name === bot.teamName) continue;
        const bedAlive = !teamBedBroken[t.name];
        const aliveCount = botTeamAliveCount(t.name);
        if (gameMode !== 'pvp' && !bedAlive && !botTeamHasActiveMember(t.name)) continue;
        if (!botTeamHasMember(t.name) && aliveCount === 0) continue;
        if (!bedAlive && aliveCount === 0) continue;

        const dist = Math.hypot(t.x - bot.pos.x, t.z - bot.pos.z);
        let score = pref === 'flank_far' ? (-dist * 0.45) : (-dist * 1.15);
        score += bedAlive ? 52 : 15;
        if (t.name === PLAYER_TEAM.name) {
          score += pref === 'human_hunter' ? 38 : (pref === 'flank_far' ? -8 : 14);
        }
        if (pref === 'weakest' && aliveCount === 1) score += 22;
        if (bot.targetTeam && bot.targetTeam.name === t.name) score += 20;
        if (score > bestScore) {bestScore = score; bestTeam = t;}
      }
      if (bestTeam) {
        bot.lockedTeamName = bestTeam.name;
        bot.targetTeamLockUntil = nowMs + 9500;
      }
      return bestTeam;
    }

    selectBestGenerator(bot) {
      const traits = bot.traits || {};
      const greed = clamp((traits.resourceGreed ?? 0.5) + (traits.moodGreedBias || 0), 0.1, 1.0);
      const ownBasePos = {x: bot.team.x, z: bot.team.z};
      const nearOwnBase = Math.hypot(bot.pos.x - ownBasePos.x, bot.pos.z - ownBasePos.z) <= BASE_R + 2.5;
      const minBlocks = bot.botTalent.minBlocks || 16;
      const needWool = bot.blockCount < minBlocks;
      const needGoldUpgrade = (bot.swordIdx < 2 && bot.res.gold_ingot < 7) || (bot.armorIdx < 2 && bot.res.gold_ingot < 12);
      const wellStockedAtHome = nearOwnBase && !needWool && bot.res.iron_ingot >= 10 && (!needGoldUpgrade || (bot.homeStayTime || 0) > 6.5);
      const nowMs = performance.now();
      let bestGen = null, bestScore = -1e9;

      for (let i = 0; i < generators.length; i++) {
        const g = generators[i];
        if (bot.badCells) {
          const exp = bot.badCells.get(Math.floor(g.pos.x) + ',' + Math.floor(g.pos.z));
          if (exp && exp > nowMs) continue;
        }
        const distFromBase = Math.hypot(g.pos.x - ownBasePos.x, g.pos.z - ownBasePos.z);
        const distFromBot = Math.hypot(g.pos.x - bot.pos.x, g.pos.z - bot.pos.z);
        const home = distFromBase <= BASE_R + 2.5 && nearOwnBase;
        const gKey = Math.floor(g.pos.x) + ',' + Math.floor(g.pos.z);
        let score = -distFromBot * 0.8;
        if (bot.currentGenKey === gKey) score += 12;

        if (home) {
          if (wellStockedAtHome) {
            score -= 150;
          } else {
            score += 38;
            if (g.type === 'iron') score += needWool ? 34 : (bot.res.iron_ingot < 10 ? 22 : 0);
            if (g.type === 'gold') score += needGoldUpgrade ? 30 + (traits.rangedBias || 0.5) * 10 : 0;
          }
        } else if (!needWool && g.type === 'diamond' && bot.blockCount >= 12) {
          score += 24 + greed * 26;
          const tu = teamUpgrades[bot.teamName];
          if (tu && ((tu.sharpness || 0) === 0 || (tu.protection || 0) < 4)) score += 18;
        } else if (!needWool && g.type === 'emerald' && bot.blockCount >= 16) {
          score += 22 + greed * 28;
        }
        if (!home && needWool && (g.type === 'iron' || g.type === 'gold')) score += 40;
        if (score > bestScore) {bestScore = score; bestGen = g;}
      }
      if (bestGen) bot.currentGenKey = Math.floor(bestGen.pos.x) + ',' + Math.floor(bestGen.pos.z);
      return bestGen;
    }

    getStateGoalPosition(bot) {
      const deckY = botDeckFeetY();
      switch (bot.state) {
        case BOT_STATES.GATHER_GEN: {
          if (gameMode === 'pvp') {
            const hunt = bot.targetEnemy || this.selectTargetEnemyTeam(bot);
            if (hunt && hunt.pos) return {x: hunt.pos.x, y: hunt.pos.y, z: hunt.pos.z};
            if (hunt && hunt.spawnX != null) return {x: hunt.spawnX, y: deckY, z: hunt.spawnZ};
            return {x: bot.team.spawnX, y: deckY, z: bot.team.spawnZ};
          }
          const gen = this.selectBestGenerator(bot);
          return gen ? {x: gen.pos.x, y: gen.pos.y, z: gen.pos.z} : {x: bot.team.spawnX, y: deckY, z: bot.team.spawnZ};
        }
        case BOT_STATES.RETREAT: {
          if (gameMode === 'pvp') {
            const hunt = bot.targetEnemy || this.selectTargetEnemyTeam(bot);
            if (hunt && hunt.pos) return {x: hunt.pos.x, y: hunt.pos.y, z: hunt.pos.z};
          }
          return {x: bot.team.spawnX, y: deckY, z: bot.team.spawnZ};
        }
        case BOT_STATES.BUY_GEAR: {
          if (bot.res.diamond >= 2 && bot.team.upgradePos) return {x: bot.team.upgradePos.x, y: deckY, z: bot.team.upgradePos.z};
          if (bot.team.shopPos) return {x: bot.team.shopPos.x, y: deckY, z: bot.team.shopPos.z};
          return {x: bot.team.spawnX, y: deckY, z: bot.team.spawnZ};
        }
        case BOT_STATES.DEFEND_BASE: {
          if (bot.targetEnemy) return {x: bot.targetEnemy.pos.x, y: bot.targetEnemy.pos.y, z: bot.targetEnemy.pos.z};
          if (bot.team.bedPos) {
            const bx = bot.team.bedPos.x + 0.5, bz = bot.team.bedPos.z + 1.0;
            const toSpawnX = (bot.team.spawnX ?? bot.team.x) - bx;
            const toSpawnZ = (bot.team.spawnZ ?? bot.team.z) - bz;
            const len = Math.max(0.001, Math.hypot(toSpawnX, toSpawnZ));
            const phase = (Math.floor(performance.now() / 3200) % 2) ? 1 : -1;
            const px = -toSpawnZ / len * 1.8 * phase;
            const pz = toSpawnX / len * 1.8 * phase;
            return {x: bx + (toSpawnX / len) * 3.5 + px, y: deckY, z: bz + (toSpawnZ / len) * 3.5 + pz};
          }
          return {x: bot.team.spawnX, y: deckY, z: bot.team.spawnZ};
        }
        case BOT_STATES.ATTACK_PLAYER:
          return bot.targetEnemy ? {x: bot.targetEnemy.pos.x, y: bot.targetEnemy.pos.y, z: bot.targetEnemy.pos.z} : null;
        case BOT_STATES.BREAK_BED:
        case BOT_STATES.BRIDGE_RUSH: {
          const t = bot.targetTeam || this.selectTargetEnemyTeam(bot);
          if (t && t.bedPos && !teamBedBroken[t.name]) return {x: t.bedPos.x + 0.5, y: deckY, z: t.bedPos.z + 0.5};
          if (bot.targetEnemy) return {x: bot.targetEnemy.pos.x, y: bot.targetEnemy.pos.y, z: bot.targetEnemy.pos.z};
          if (t) return {x: t.spawnX, y: deckY, z: t.spawnZ};
          return {x: 0, y: deckY, z: 0};
        }
        default:
          return {x: bot.team.spawnX, y: deckY, z: bot.team.spawnZ};
      }
    }

    evaluate(bot, nowMs) {
      const traits = bot.traits || {};
      const enemies = this.gatherActiveEnemies(bot);
      const {enemy: nearest, dist: nearestDist} = this.findNearestEnemy(bot, enemies);
      bot.nearest = nearest;
      bot.nearestDist = nearestDist;
      if (bot.targetEnemy) {
        const targetKey = bot.targetEnemy.id || bot.targetEnemy.name;
        const stillThere = enemies.some(e => (e.id || e.name) === targetKey);
        if (!stillThere) {
          bot.targetEnemy = null;
          bot.lockedTargetId = null;
          bot.targetLockUntil = 0;
          bot._wasInMeleeRange = false;
        }
      }

      if (nowMs >= (bot.nextMoodShift || 0)) {
        bot.nextMoodShift = nowMs + botRandRange(16000, 24000);
        traits.moodRushBias = botRandRange(-0.15, 0.25);
        traits.moodGreedBias = botRandRange(-0.20, 0.20);
        traits.moodDefenseBias = botRandRange(-0.20, 0.12);
        const pool = bot.botTalent.bridges || ['ninja', 'safe'];
        bot.activeBridgeStyle = (bot.health <= 8 && pool.includes('safe'))
          ? 'safe'
          : pool[Math.floor(Math.random() * pool.length)];
      }

      const bedGuardRadius = traits.bedGuardRadius || 13.5;
      const bedIntruder = this.findEnemyWithinBedRadius(bot, enemies, bedGuardRadius);
      bot.bedThreat = !!bedIntruder;

      let closestEnemyBedTeam = null, closestEnemyBedDist = 1e9;
      for (let i = 0; i < TEAMS.length; i++) {
        const t = TEAMS[i];
        if (t.name === bot.teamName || !t.bedPos || teamBedBroken[t.name]) continue;
        const d = Math.hypot(t.bedPos.x + 0.5 - bot.pos.x, t.bedPos.z + 1.0 - bot.pos.z);
        if (d < closestEnemyBedDist) {closestEnemyBedDist = d; closestEnemyBedTeam = t;}
      }

      const fallingBelowPlatform = bot.pos.y < BASE_Y - 1.5;
      const outOfBlocksMidBridge = bot.state === BOT_STATES.BRIDGE_RUSH && bot.blockCount <= 0;
      const criticalHpInterrupt = bot.damageInterrupt && bot.health <= 5.5;
      const emergencyInterrupt = criticalHpInterrupt || fallingBelowPlatform || bot.bedLostInterrupt || outOfBlocksMidBridge || bot.stuckAborted;

      if (nowMs >= bot.stateLockUntil || emergencyInterrupt) {
        let desiredState = bot.state;
        const minBlocks = bot.botTalent.minBlocks || 16;
        const ownBedBroken = !!teamBedBroken[bot.teamName];
        const retreatHp = (traits.retreatThreshold || 5.5) + (ownBedBroken ? 2.0 : 0);
        const baseEngageRange = traits.meleeEngageRange || 9.5;
        // Shrink distraction radius when rushing or breaking a bed so bots finish objectives
        const effectiveEngageRange = (bot.state === BOT_STATES.BRIDGE_RUSH || bot.state === BOT_STATES.BREAK_BED)
          ? Math.min(5.2, baseEngageRange)
          : baseEngageRange;
        const hasRangedLoadout = (bot.hasBow && (bot.arrows || 0) > 0) || bot.fireballs > 0;
        const isRangedArchetype = (traits.rangedBias || 0.5) >= 0.72;

        if (gameMode === 'pvp') {
          if (nearest) {
            bot.targetEnemy = nearest;
            desiredState = BOT_STATES.ATTACK_PLAYER;
          } else {
            const huntTeam = this.selectTargetEnemyTeam(bot);
            if (huntTeam) {bot.targetTeam = huntTeam; desiredState = BOT_STATES.BRIDGE_RUSH;}
            else desiredState = BOT_STATES.DEFEND_BASE;
          }
        } else if (bot.health <= retreatHp && !(closestEnemyBedDist <= 4.2 && nearestDist > 3.2) && !bot.isNearOwnBase()) {
          desiredState = BOT_STATES.RETREAT;
        } else if (closestEnemyBedTeam && (closestEnemyBedDist <= 4.0 || (bot.state === BOT_STATES.BREAK_BED && closestEnemyBedDist <= 5.6))) {
          /* Hysteresis: the mining target is reachable out to 4.8 blocks, so a
             bot already breaking the bed must not flip to another state at the
             4.0 boundary. */
          desiredState = BOT_STATES.BREAK_BED;
          bot.targetTeam = closestEnemyBedTeam;
        } else if (bedIntruder) {
          desiredState = BOT_STATES.DEFEND_BASE;
          bot.targetEnemy = bedIntruder;
        } else if (
          nearest &&
          nearestDist <= (isRangedArchetype && hasRangedLoadout ? 7.0 : effectiveEngageRange) &&
          Math.abs(nearest.pos.y - bot.pos.y) <= 5.0 &&
          (!bot.bridging || nearestDist <= 3.6)
        ) {
          desiredState = BOT_STATES.ATTACK_PLAYER;
          bot.targetEnemy = nearest;
        } else {
          const nearHome = bot.isNearOwnBase();
          const hasBlocksToMove = bot.blockCount >= minBlocks;
          const targetTeam = this.selectTargetEnemyTeam(bot);
          const canShop = botCanAffordShop(bot);
          const homeLeaveUrgency = nearHome && hasBlocksToMove ? Math.min(48, (bot.homeStayTime || 0) * 5.5) : 0;
          /* A bot that already has a usable stack should leave after a short
             shop visit, and one with at least a few blocks should not be
             allowed to farm forever just because it is under minBlocks. The
             old lease required a full stack, so under-stocked bots camped at
             the generator indefinitely. */
          const homeCampLease = nearHome && !bot.bedThreat && (bot.homeStayTime || 0) > 12 &&
            (hasBlocksToMove || bot.blockCount >= 6);
          /* GATHER_GEN at home loses appeal the longer the bot stays, so the
             anti-camp lease is not the only force pushing it back out. */
          const homeDrain = nearHome ? Math.min(55, Math.max(0, (bot.homeStayTime || 0) - 4) * 2.2) : 0;

          const scores = {
            /* Must beat GATHER_GEN's current-state stick bonus (95 + 16): a bot
               with money in its pocket should spend it instead of farming. */
            [BOT_STATES.BUY_GEAR]: (nearHome && !bot.bridging && canShop) ? 150 : -999,
            [BOT_STATES.GATHER_GEN]: 0,
            [BOT_STATES.DEFEND_BASE]: -999,
            [BOT_STATES.BRIDGE_RUSH]: -999,
            [BOT_STATES.ATTACK_PLAYER]: -999,
            [BOT_STATES.RETREAT]: -999
          };
          /* Restock trip: BUY_GEAR is deliberately home-only, and a bot that
             can afford a shop visit has BRIDGE_RUSH disabled. Far from base
             with hardly any blocks that used to leave GATHER_GEN as the only
             positive score - the bot camped an enemy generator with a full
             wallet forever. Walking home lets BUY_GEAR take over. Skip it
             when a fight or an enemy bed is close, so this never pulls a bot
             out of a winning raid. */
          if (!nearHome && canShop && bot.blockCount < 8 && !bot.bridging &&
            (!nearest || nearestDist > 12) &&
            (!closestEnemyBedTeam || closestEnemyBedDist > 12)) {
            scores[BOT_STATES.RETREAT] = Math.max(scores[BOT_STATES.RETREAT], 118);
          }

          const wantsQuickGold = nearHome && (bot.homeStayTime || 0) < 6.0 &&
            ((bot.swordIdx < 2 && bot.res.gold_ingot >= 3 && bot.res.gold_ingot < 7) ||
              (bot.armorIdx < 2 && bot.res.gold_ingot >= 6 && bot.res.gold_ingot < 12));

          if (bot.blockCount < 8) {
            scores[BOT_STATES.GATHER_GEN] = canShop ? 36 : Math.max(34, 95 - homeDrain);
          } else if (nearHome && !bot.bridging && !hasBlocksToMove) {
            scores[BOT_STATES.GATHER_GEN] = canShop ? 36 : Math.max(28, 80 + (traits.moodGreedBias || 0) * 12 - homeDrain);
          } else if (wantsQuickGold && !canShop) {
            scores[BOT_STATES.GATHER_GEN] = 84;
          } else if (nearHome && hasBlocksToMove) {
            scores[BOT_STATES.GATHER_GEN] = Math.max(8, 34 - homeLeaveUrgency);
          } else if (!nearHome && bot.blockCount >= 22 && (traits.resourceGreed + (traits.moodGreedBias || 0)) >= 0.74) {
            scores[BOT_STATES.GATHER_GEN] = 52 + (traits.resourceGreed * 22);
          }

          if (nearHome && !bot.bridging && !ownBedBroken && bot.blockCount >= minBlocks + 8 && (bot.homeDefenseTime || 0) < 4.5 && !homeCampLease) {
            scores[BOT_STATES.DEFEND_BASE] = (traits.defenseDrive + (traits.moodDefenseBias || 0)) * 78 - homeLeaveUrgency * 0.8;
          }

          if (targetTeam) {
            let rushScore = 76 + (traits.rushDrive + (traits.moodRushBias || 0)) * 32 + homeLeaveUrgency;
            if (!hasBlocksToMove) {
              if (canShop) rushScore = -999;
              else if (bot.blockCount < 4) rushScore -= 80;
              else rushScore -= 25;
            }
            scores[BOT_STATES.BRIDGE_RUSH] = rushScore;
          }
          if (nearest) {
            scores[BOT_STATES.ATTACK_PLAYER] = 60 + (traits.meleeAggression * 28) - Math.min(30, nearestDist * 0.50) + homeLeaveUrgency * 0.8;
          }

          if (!nearHome && !ownBedBroken) {
            const tu = teamUpgrades[bot.teamName];
            const canUpgrade = tu && (
              ((tu.sharpness || 0) === 0 && bot.res.diamond >= 4) ||
              ((tu.protection || 0) < 4 && bot.res.diamond >= (2 << (tu.protection || 0)))
            );
            if (canUpgrade) scores[BOT_STATES.RETREAT] = Math.max(scores[BOT_STATES.RETREAT], 84);
          }

          if (!hasBlocksToMove && bot.blockCount < 4 && !(canShop && nearHome)) {
            if (nearHome) {
              scores[BOT_STATES.GATHER_GEN] = Math.max(scores[BOT_STATES.GATHER_GEN], 75);
            } else if (gameMode !== 'pvp') {
              scores[BOT_STATES.RETREAT] = Math.max(scores[BOT_STATES.RETREAT], 78);
              scores[BOT_STATES.GATHER_GEN] = -999;
            }
          }

          /* Set by the navigation fallback when a bot hit a void edge with no
             blocks: go restock instead of pacing on the lip. */
          if (bot.forceRestock) {
            if (nearHome) bot.forceRestock = false;
            else if (gameMode !== 'pvp') scores[BOT_STATES.RETREAT] = Math.max(scores[BOT_STATES.RETREAT], 145);
          }

          if (homeCampLease) {
            /* A last affordable purchase may still happen, but farming and
               guarding at home are overruled. */
            if (!canShop) scores[BOT_STATES.BUY_GEAR] = -999;
            scores[BOT_STATES.GATHER_GEN] = -999;
            scores[BOT_STATES.DEFEND_BASE] = -999;
            if (targetTeam) scores[BOT_STATES.BRIDGE_RUSH] = Math.max(scores[BOT_STATES.BRIDGE_RUSH], 160);
            else if (nearest) scores[BOT_STATES.ATTACK_PLAYER] = Math.max(scores[BOT_STATES.ATTACK_PLAYER], 130);
          }

          if (scores[bot.state] > -500 && !(nearHome && hasBlocksToMove && bot.state === BOT_STATES.GATHER_GEN && !wantsQuickGold)) {
            let stick = 16;
            if (bot.state === BOT_STATES.BRIDGE_RUSH) stick += 16;
            if (bot.state === BOT_STATES.ATTACK_PLAYER && nearest && nearestDist <= baseEngageRange + 3.0) stick += 18;
            if (bot.state === BOT_STATES.GATHER_GEN && nearHome && !hasBlocksToMove) stick += 18;
            scores[bot.state] += stick;
          }

          let bestSt = BOT_STATES.BRIDGE_RUSH, bestVal = -999;
          for (const st in scores) {
            if (scores[st] > bestVal) {bestVal = scores[st]; bestSt = st;}
          }
          desiredState = bestSt;
          /* Read-only snapshot for `vbwDebug.bots[...]`: which utility won and
             why, so a camping/stuck regression can be diagnosed from the console
             instead of guessing. */
          bot._lastScores = scores;
          bot._lastEval = {
            target: targetTeam ? targetTeam.name : null, desired: desiredState,
            nearHome, hasBlocks: hasBlocksToMove, canShop, campLease: homeCampLease,
            leaveUrgency: Math.round(homeLeaveUrgency * 10) / 10,
            nearest: nearest ? nearest.name : null, nearestDist: Math.round(nearestDist * 10) / 10
          };
          if (desiredState === BOT_STATES.BRIDGE_RUSH && targetTeam) {
            bot.targetTeam = targetTeam;
            if (nearest && nearest.teamName === targetTeam.name) bot.targetEnemy = nearest;
          } else if (desiredState === BOT_STATES.ATTACK_PLAYER && nearest) {
            bot.targetEnemy = nearest;
          } else if (desiredState === BOT_STATES.DEFEND_BASE && !bedIntruder) {
            bot.targetEnemy = null;
          }
        }

        if (desiredState !== bot.state) {
          const wasBridging = bot.bridging;
          bot.state = desiredState;
          bot.stateTime = 0;
          bot.stateLockUntil = nowMs + BOT_STATE_LOCK_MS;
          bot.path.length = 0;
          bot.pathGoalKey = '';
          bot.forceRepath = true;
          bot.mine = null;
          bot.miningActive = false;
          if (!wasBridging || desiredState !== BOT_STATES.ATTACK_PLAYER) bot.bridging = false;
        }
      }

      if (bot.targetEnemy) {
        bot.lockedTargetId = bot.targetEnemy.id || bot.targetEnemy.name || null;
        bot.targetLockUntil = nowMs + 2800;
      } else if (nowMs >= (bot.targetLockUntil || 0)) {
        bot.lockedTargetId = null;
      }

      bot.damageInterrupt = false;
      bot.bedLostInterrupt = false;
      bot.stuckAborted = false;

      if (bot.state === BOT_STATES.BUY_GEAR && bot.isNearOwnBase()) {
        const shopDist = bot.team.shopPos ? Math.hypot(bot.team.shopPos.x - bot.pos.x, bot.team.shopPos.z - bot.pos.z) : 0;
        const upgDist = bot.team.upgradePos ? Math.hypot(bot.team.upgradePos.x - bot.pos.x, bot.team.upgradePos.z - bot.pos.z) : 0;
        if (shopDist <= 6.0 || upgDist <= 6.0) {
          botExecutePurchases(bot);
          bot.stateLockUntil = 0;
        }
      }

      const goal = this.getStateGoalPosition(bot);
      if (goal) {
        const gKey = Math.floor(goal.x) + ',' + Math.floor(goal.y) + ',' + Math.floor(goal.z);
        if (bot.forceRepath || bot.path.length === 0 || (gKey !== bot.pathGoalKey && bot.pathTimer <= 0)) {
          bot.forceRepath = false;
          bot.pathGoalKey = gKey;
          bot.pathTimer = 0.55;
          const allowBridge = bot.blockCount > 0;
          const maxNodes = gameMode === 'pvp' ? 2400 : 3200;
          bot.path = this.pathfinder.findPath(bot, goal, {maxNodes, allowBridging: allowBridge, allowMining: true});
        }
      }
    }
  }

  const botBrain = new BotBrain(worldGrid, voxelPathfinder);

