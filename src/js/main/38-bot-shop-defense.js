  /* ============================================================================
     SHOP & BED DEFENSE HELPERS
     ========================================================================== */
  function botBestToolForBlock(bot, blockId) {
    const def = BLOCKS[blockId];
    if (!def) return bot.gearSword();
    if (def.bed) return bot.axeIdx > 0 ? bot.gearAxe() : (bot.pickIdx > 0 ? bot.gearPick() : bot.gearSword());
    if (def.tool === 'shears' && bot.hasShears) return 'shears';
    if (def.tool === 'pickaxe') return bot.gearPick();
    if (def.tool === 'axe') return bot.gearAxe();
    if (def.tool === 'shovel') return bot.gearPick();
    return bot.gearSword();
  }

  function botCalcBreakTime(bot, blockId, toolId) {
    const def = BLOCKS[blockId];
    if (!def) return 0.45;
    if (def.unbreakable) return Infinity;
    const item = toolId ? ITEMS[toolId] : null;
    const rightTool = item && item.tool === def.tool;
    let mult = 1.0;
    if (rightTool && item.material) mult = TOOL_SPEED[item.material] || 2;
    else if (def.need) mult = 0.3;
    const haste = (teamUpgrades[bot.teamName] && teamUpgrades[bot.teamName].haste) || 0;
    if (haste > 0) mult *= (1 + haste * 0.25);
    const scale = [1.25, 1.06, 0.95, 0.86][bot.botDifficulty] || 1.0;
    return Math.max(0.10, (((def.hard || 0.8) * 1.4) / mult) * scale);
  }

  function botCanAffordShop(bot) {
    if (bot.shopCooldown > 0) return false;
    const traits = bot.traits || {};

    // High-value combat & armor upgrades always trigger a shop visit
    if (bot.swordIdx === 0 && bot.res.iron_ingot >= 10) return true;
    if (bot.armorIdx < 2 && bot.res.gold_ingot >= 12) return true;
    if (bot.armorIdx < 1 && bot.res.iron_ingot >= 40) return true;
    if (bot.swordIdx < 2 && bot.res.gold_ingot >= 7) return true;
    if (bot.swordIdx < 3 && bot.res.emerald >= 4) return true;
    if (bot.armorIdx < 3 && bot.res.emerald >= 6) return true;

    if (bot.res.diamond >= 2) {
      const tu = teamUpgrades[bot.teamName];
      if (tu && (((tu.sharpness || 0) === 0 && bot.res.diamond >= 4) ||
        ((tu.protection || 0) < 4 && bot.res.diamond >= (2 << (tu.protection || 0))))) {
        return true;
      }
    }

    /* Wool is the one resource a rushing bot always consumes: restock well
       before empty, or it runs out halfway across the void and walks home. */
    if (bot.blockCount < 24 && bot.res.iron_ingot >= 4) return true;

    // Ranged, tools & utility upgrades
    if ((traits.rangedBias || 0.5) >= 0.62 && !bot.hasBow && bot.res.gold_ingot >= 12 &&
      (typeof ITEMS === 'undefined' || ITEMS.bow)) return true;
    if (bot.hasBow && (bot.arrows || 0) < 8 && bot.res.gold_ingot >= 4) return true;
    if (bot.blockCount >= 16 && bot.pickIdx === 0 && bot.res.iron_ingot >= 10 && bot.swordIdx >= 1) return true;
    if (bot.blockCount >= 16 && bot.axeIdx === 0 && bot.res.iron_ingot >= 10 && bot.swordIdx >= 1) return true;
    if (!bot.hasShears && bot.res.iron_ingot >= 20 && bot.swordIdx >= 1) return true;
    if (!bot.hasKbStick && bot.res.gold_ingot >= 5 && (traits.meleeAggression || 0.5) >= 0.62 && bot.swordIdx >= 2) return true;
    if ((traits.rangedBias || 0.5) >= 0.62 && bot.fireballs < 2 && bot.res.iron_ingot >= 40 && bot.armorIdx >= 1) return true;
    if (bot.enderPearls < 1 && bot.res.emerald >= 4 && bot.armorIdx >= 2) return true;
    return false;
  }

  function botExecutePurchases(bot) {
    let bought = false;
    const traits = bot.traits || {};
    const shopStyle = traits.shopStyle || 'balanced';
    const rangedFocused = (traits.rangedBias || 0.5) >= 0.62;
    const defenseFocused = (traits.defenseDrive || 0.5) >= 0.65;
    const minRushWool = bot.botTalent.minBlocks || 16;

    const buyWool = (target, reserve) => {
      let did = false;
      const keep = reserve || 0;
      while (bot.blockCount < target && bot.res.iron_ingot - 4 >= keep) {
        bot.res.iron_ingot -= 4;
        bot.blockCount = Math.min(320, bot.blockCount + 16);
        did = true;
      }
      return did;
    };

    const buyArmor = () => {
      if (bot.armorIdx < 3 && bot.res.emerald >= 6) {bot.res.emerald -= 6; bot.applyArmorSet(3); return true;}
      if (bot.armorIdx < 2 && bot.res.gold_ingot >= 12) {bot.res.gold_ingot -= 12; bot.applyArmorSet(2); return true;}
      if (bot.armorIdx < 1 && bot.res.iron_ingot >= 40) {bot.res.iron_ingot -= 40; bot.applyArmorSet(1); return true;}
      return false;
    };

    const buySword = () => {
      if (bot.swordIdx < 3 && bot.res.emerald >= 4) {bot.res.emerald -= 4; bot.swordIdx = 3; return true;}
      if (bot.swordIdx < 2 && bot.res.gold_ingot >= 7) {bot.res.gold_ingot -= 7; bot.swordIdx = 2; return true;}
      if (bot.swordIdx < 1 && bot.res.iron_ingot >= 10) {bot.res.iron_ingot -= 10; bot.swordIdx = 1; return true;}
      return false;
    };

    const buyTeamUpgrade = () => {
      const tu = teamUpgrades[bot.teamName];
      if (!tu) return false;
      const order = (defenseFocused || shopStyle === 'team_investor')
        ? ['protection', 'sharpness', 'haste']
        : ['sharpness', 'protection', 'haste'];
      for (let i = 0; i < order.length; i++) {
        const key = order[i];
        if (key === 'sharpness' && (tu.sharpness || 0) === 0 && bot.res.diamond >= 4) {
          bot.res.diamond -= 4;
          applyTeamUpgrade(bot.teamName, 'sharpness', 1);
          netSend({t: 'tupg', team: bot.teamName, key: 'sharpness', lvl: 1});
          return true;
        }
        if (key === 'protection' && (tu.protection || 0) < 4) {
          const cost = 2 << (tu.protection || 0);
          if (bot.res.diamond >= cost) {
            bot.res.diamond -= cost;
            const nextLvl = (tu.protection || 0) + 1;
            applyTeamUpgrade(bot.teamName, 'protection', nextLvl);
            netSend({t: 'tupg', team: bot.teamName, key: 'protection', lvl: nextLvl});
            return true;
          }
        }
        if (key === 'haste' && (tu.haste || 0) < 2) {
          const cost = 2 << (tu.haste || 0);
          if (bot.res.diamond >= cost) {
            bot.res.diamond -= cost;
            const nextLvl = (tu.haste || 0) + 1;
            applyTeamUpgrade(bot.teamName, 'haste', nextLvl);
            netSend({t: 'tupg', team: bot.teamName, key: 'haste', lvl: nextLvl});
            return true;
          }
        }
      }
      return false;
    };

    const buyRanged = () => {
      if (!rangedFocused) return false;
      let did = false;
      if (!bot.hasBow && bot.res.gold_ingot >= 12 && (typeof ITEMS === 'undefined' || ITEMS.bow)) {
        bot.res.gold_ingot -= 12; bot.hasBow = true; bot.arrows = Math.min(32, (bot.arrows || 0) + 16); did = true;
      }
      if (bot.hasBow && (bot.arrows || 0) < 20 && bot.res.gold_ingot >= 2) {
        bot.res.gold_ingot -= 2; bot.arrows = Math.min(32, (bot.arrows || 0) + 8); did = true;
      }
      if (bot.fireballs < (defenseFocused ? 2 : 3) && bot.res.iron_ingot >= 40 && bot.armorIdx >= 1) {
        bot.res.iron_ingot -= 40; bot.fireballs++; did = true;
      }
      return did;
    };

    const buyToolsAndUtility = () => {
      let did = false;
      if (!bot.hasShears && bot.res.iron_ingot >= 20 && bot.swordIdx >= 1) {
        bot.res.iron_ingot -= 20; bot.hasShears = true; did = true;
      }
      if (bot.blockCount >= 16 && bot.pickIdx === 0 && bot.res.iron_ingot >= 10 && bot.swordIdx >= 1) {
        bot.res.iron_ingot -= 10; bot.pickIdx = 1; did = true;
      } else if (bot.pickIdx === 1 && bot.res.gold_ingot >= 3 && bot.swordIdx >= 2) {
        bot.res.gold_ingot -= 3; bot.pickIdx = 3; did = true;
      }
      if (bot.blockCount >= 16 && bot.axeIdx === 0 && bot.res.iron_ingot >= 10 && bot.swordIdx >= 1) {
        bot.res.iron_ingot -= 10; bot.axeIdx = 1; did = true;
      } else if (bot.axeIdx === 1 && bot.res.gold_ingot >= 3 && bot.swordIdx >= 2) {
        bot.res.gold_ingot -= 3; bot.axeIdx = 2; did = true;
      }
      if (!bot.hasKbStick && bot.res.gold_ingot >= 5 && bot.swordIdx >= 2 && ((traits.meleeAggression || 0.5) >= 0.62 || shopStyle === 'utility_heavy')) {
        bot.res.gold_ingot -= 5; bot.hasKbStick = true; did = true;
      }
      if (bot.enderPearls < 1 && bot.res.emerald >= 4 && bot.armorIdx >= 2) {
        bot.res.emerald -= 4; bot.enderPearls++; did = true;
      }
      return did;
    };

    // 1. Stone sword is top priority if affordable
    if (bot.swordIdx === 0 && bot.res.iron_ingot >= 10) bought = buySword() || bought;

    // 2. Ensure minimum 16 blocks to leave base, keeping 10 iron if still needing stone sword
    if (bot.blockCount < 16) {
      bought = buyWool(16, bot.swordIdx === 0 ? 10 : 0) || bought;
    }

    // 3. Permanent diamond team upgrades
    if (bot.res.diamond >= 2) bought = buyTeamUpgrade() || bought;

    // 4. Gold & Emerald sword / armor upgrades
    if (shopStyle === 'weapon_rush') {
      if (bot.swordIdx < 2 && bot.res.gold_ingot >= 7) bought = buySword() || bought;
      if (bot.armorIdx < 2 && bot.res.gold_ingot >= 12) bought = buyArmor() || bought;
    } else {
      if (bot.armorIdx < 2 && bot.res.gold_ingot >= 12) bought = buyArmor() || bought;
      if (bot.swordIdx < 2 && bot.res.gold_ingot >= 7) bought = buySword() || bought;
    }
    if (bot.armorIdx < 3 && bot.res.emerald >= 6) bought = buyArmor() || bought;
    if (bot.swordIdx < 3 && bot.res.emerald >= 4) bought = buySword() || bought;
    if (bot.armorIdx < 1 && bot.res.iron_ingot >= 40) bought = buyArmor() || bought;

    // 5. Ranged gear for ranged-leaning archetypes
    if (rangedFocused) bought = buyRanged() || bought;

    // 6. Tools & utility
    bought = buyToolsAndUtility() || bought;

    // 7. Stock enough wool for a full crossing (a base-to-base bridge needs
    //    well over 16 blocks), preserving iron for the stone sword first.
    const targetWool = Math.max(minRushWool, defenseFocused ? 40 : 48);
    let woolReserve = 0;
    if (bot.swordIdx === 0) woolReserve = 10;
    else if (bot.armorIdx === 0 && bot.res.iron_ingot >= 24) woolReserve = 40;
    if (bot.blockCount < targetWool) bought = buyWool(targetWool, woolReserve) || bought;

    bot.shopCooldown = 2.8;
    if (bought) {
      bot.wantHeld(bot.gearSword());
      if (typeof SFX !== 'undefined' && typeof player !== 'undefined' && player && player.pos.distanceTo(bot.pos) < 24) {
        SFX.buy();
      }
    }
    return bought;
  }

  function botChooseDefenseBlockId(bot, isInnerLayer) {
    const palette = botGetSafeDefensePalette();
    const style = (bot.botTalent && bot.botTalent.defenseStyle) || 'wool';
    if (style === 'fortress') {
      return isInnerLayer
        ? (palette.endstone || palette.stone || palette.wood || bot.teamColor)
        : (palette.wood || palette.stone || bot.teamColor);
    }
    if (style === 'glass') {
      return isInnerLayer
        ? (palette.wood || palette.stone || bot.teamColor)
        : (palette.glass || bot.teamColor);
    }
    return bot.teamColor;
  }

  function botTryPlaceBedDefense(bot) {
    const team = bot.team;
    if (!team || !team.bedPos || teamBedBroken[team.name]) return false;
    const layers = (bot.traits && bot.traits.defenseLayers != null) ? bot.traits.defenseLayers : 1;
    if (layers <= 0 || bot.blockCount <= 16 || bot.placeCooldown > 0) return false;

    const bx = team.bedPos.x, bz = team.bedPos.z, by = BASE_Y + 1;
    const innerShell = [
      [0, 1, 0], [0, 1, 1], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [-1, 0, 1], [1, 0, 1], [0, 0, 2]
    ];
    const outerShell = [
      [0, 2, 0], [0, 2, 1], [-1, 1, 0], [1, 1, 0], [0, 1, -1], [-1, 1, 1], [1, 1, 1], [0, 1, 2],
      [-2, 0, 0], [2, 0, 0], [0, 0, -2], [-2, 0, 1], [2, 0, 1], [0, 0, 3]
    ];

    const shells = layers >= 2 ? [innerShell, outerShell] : [innerShell];
    for (let s = 0; s < shells.length; s++) {
      const offsets = shells[s];
      const blockId = botChooseDefenseBlockId(bot, s === 0);
      for (let i = 0; i < offsets.length; i++) {
        const tx = bx + offsets[i][0], ty = by + offsets[i][1], tz = bz + offsets[i][2];
        if (worldGrid.isSolid(tx, ty, tz) || getBlock(tx, ty, tz)) continue;
        if (!worldGrid.hasAdjacentSupport(tx, ty, tz)) continue;
        const dist = Math.hypot(tx + 0.5 - bot.pos.x, ty + 0.5 - (bot.pos.y + 1), tz + 0.5 - bot.pos.z);
        if (dist > 4.4) continue;
        bot.lookAt(tx + 0.5, ty + 0.5, tz + 0.5);
        if (worldGrid.placeBlock(tx, ty, tz, blockId, bot)) {
          bot.blockCount--;
          bot.placeCooldown = 0.18;
          bot.swingFlag = true;
          bot.timers.swing = 0.24;
          return true;
        }
      }
    }
    return false;
  }

  function botFindBedTargetVoxel(bot, team) {
    if (!team || !team.bedPos || teamBedBroken[team.name]) return null;
    const bx = team.bedPos.x, bz = team.bedPos.z, by = BASE_Y + 1;
    const bedCells = [{x: bx, y: by, z: bz}, {x: bx, y: by, z: bz + 1}];

    for (let i = 0; i < bedCells.length; i++) {
      const c = bedCells[i];
      if (getBlock(c.x, c.y, c.z) === team.bed) {
        const dist = Math.hypot(c.x + 0.5 - bot.pos.x, c.y + 0.5 - (bot.pos.y + 1), c.z + 0.5 - bot.pos.z);
        if (dist <= 4.5) {
          const exposed = !worldGrid.isSolid(c.x, c.y + 1, c.z) || !worldGrid.isSolid(c.x + 1, c.y, c.z) ||
            !worldGrid.isSolid(c.x - 1, c.y, c.z) || !worldGrid.isSolid(c.x, c.y, c.z - 1) ||
            !worldGrid.isSolid(c.x, c.y, c.z + 1);
          if (exposed) return {x: c.x, y: c.y, z: c.z, id: team.bed, isBed: true};
        }
      }
    }

    const shellOffsets = [
      [0, 1, 0], [0, 1, 1], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [-1, 0, 1], [1, 0, 1], [0, 0, 2],
      [0, 2, 0], [0, 2, 1], [-1, 1, 0], [1, 1, 0], [0, 1, -1], [-1, 1, 1], [1, 1, 1], [0, 1, 2]
    ];
    let best = null, bestScore = 1e9;
    for (let i = 0; i < shellOffsets.length; i++) {
      const tx = bx + shellOffsets[i][0], ty = by + shellOffsets[i][1], tz = bz + shellOffsets[i][2];
      const id = getBlock(tx, ty, tz);
      if (!id) continue;
      if (id === team.bed) return {x: tx, y: ty, z: tz, id, isBed: true};
      const def = BLOCKS[id];
      if (!def || def.unbreakable) continue;
      const dist = Math.hypot(tx + 0.5 - bot.pos.x, ty + 0.5 - (bot.pos.y + 1), tz + 0.5 - bot.pos.z);
      if (dist > 4.8) continue;
      const toolId = botBestToolForBlock(bot, id);
      const tBreak = botCalcBreakTime(bot, id, toolId);
      const score = tBreak * 2.2 + dist;
      if (score < bestScore) {bestScore = score; best = {x: tx, y: ty, z: tz, id, isBed: false};}
    }
    return best;
  }

