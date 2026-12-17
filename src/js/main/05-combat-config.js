  /* ============================================================================
     VANILLA (JAVA 26.3) COMBAT CONFIG
     Every value is expressed in game ticks (20 TPS), exactly like the Java
     server. Attack speeds are cooldown lengths, so a sword needs 12.5 ticks
     between full-power hits while a diamond axe needs 20.
     ========================================================================== */
  const COMBAT_1_9_CONFIG = {
    TICKS_PER_SECOND: 20,
    TICK_MS: 50,
    fist: {attackTicks: 5, damage: 1},
    sword: {
      attackTicks: 12.5,
      damage: {wood: 4, copper: 5, stone: 5, iron: 6, diamond: 7, netherite: 8}
    },
    axe: {
      attackTicks: {wood: 25, copper: 25, stone: 25, iron: 22.2, diamond: 20, netherite: 20},
      damage: {wood: 7, copper: 9, stone: 9, iron: 9, diamond: 9, netherite: 10}
    },
    knockbackStick: {attackTicks: 5, damage: 1, kb: 22, vertical: 8.5},
    crit: {minCharge: 0.9, multiplier: 1.5},
    sweep: {minCharge: 0.9, damage: 1.0, radius: 3.0, arcCos: 0.1, kbVertical: 4.6},
    knockback: {base: 0.4, sprintBonus: 0.5, horizontalUnit: 15, vertical: 0.26, sprintVertical: 0.09, verticalUnit: 20},
    invulnerabilityTicks: 10,
    /* Ender Pearl (Java 26.3): 20-tick (1s) throw cooldown, 5 self-damage on
       landing, and resets player momentum upon teleportation. */
    enderPearl: {cooldownTicks: 20, landingDamage: 5, resetMomentum: true}
  };

  /* ---- Hypixel 1.8.9 PvP feel ------------------------------------------------
     The world uses ~8.9 blocks/s jump velocity and a 5.6 blocks/s sprint, so
     knockback is calibrated against those units instead of arbitrary values. */
  const MC_JUMP_VELOCITY = 8.9;
  const PVP_FEEL = {
    jumpPop: 0.90,              // vertical pop ~= vanilla's 0.4 blocks/tick relative to the 0.42 jump
    kbSpeedMultiplier: 1.5,     // horizontal impulse = 1.5 * sprint speed
    sprintResetKb: 1.45,        // W-tap / block-hit combo knockback
    sprintSpeed: 5.6,
    hurtSeconds: 0.5,           // 10-tick invulnerability window
    separationRadius: 0.8,
    critMultiplier: 1.5,
    swordBlockReduction: 0.20,  // Hypixel 1.8.9 sword block: -20% damage
    wTapTicks: 7,              // W double-tap window, on the 20 TPS clock
    ceilingKbCap: 2.2,          // vertical pop when the victim is under a ceiling
    wallKbScale: 0.35          // horizontal push when the victim is against a wall
  };
  function pvpHorizontalKb(sprintReset) {
    return PVP_FEEL.sprintSpeed * PVP_FEEL.kbSpeedMultiplier * (sprintReset ? PVP_FEEL.sprintResetKb : 1);
  }
  function pvpVerticalKb() { return MC_JUMP_VELOCITY * PVP_FEEL.jumpPop; }

  /* Damage after full charge, armour and enchants are applied by the caller.
     `strength` here is the raw 0..1 charge from ticksSinceLastSwing. */
  function getChargeDamageMultiplier(charge) {
    const c = Math.min(1, Math.max(0, charge));
    return 0.2 + 0.8 * c * c;
  }

  function getAttackTicksFor(def, stack) {
    const cfg = COMBAT_1_9_CONFIG;
    if (stack && stack.id === 'knockback_stick') return cfg.knockbackStick.attackTicks;
    if (def && def.kind === 'tool') {
      if (def.tool === 'sword') return cfg.sword.attackTicks;
      if (def.tool === 'axe') return cfg.axe.attackTicks[def.material] ?? 25;
      const speed = getAttackSpeed(def.tool, def.material) || 4;
      return 20 / speed;
    }
    return cfg.fist.attackTicks;
  }

  function getBaseAttackDamage(def, stack) {
    const cfg = COMBAT_1_9_CONFIG;
    if (stack && stack.id === 'knockback_stick') return cfg.knockbackStick.damage;
    if (def && def.kind === 'tool') {
      if (def.tool === 'sword') return cfg.sword.damage[def.material] ?? cfg.fist.damage;
      if (def.tool === 'axe') return cfg.axe.damage[def.material] ?? 7;
      const stats = TOOL_STATS[def.tool]?.[def.material];
      return stats ? stats.dmg : cfg.fist.damage;
    }
    return cfg.fist.damage;
  }

  function getAttackSpeed(tool, material) {
    if (!tool) return 4.0;
    if (tool === 'sword') return 1.6;
    if (tool === 'axe') {
      if (material === 'wood' || material === 'copper' || material === 'stone') return 0.8;
      if (material === 'iron') return 0.9;
      return 1.0;
    }
    if (tool === 'pickaxe') return 1.2;
    if (tool === 'shovel') return 1.0;
    if (tool === 'hoe') {
      if (material === 'wood' || material === 'gold') return 1.0;
      if (material === 'copper' || material === 'stone') return 2.0;
      if (material === 'iron') return 3.0;
      return 4.0;
    }
    if (tool === 'stick') return 1.8;
    if (tool === 'shears') return 1.4;
    return 4.0;
  }

  /* Call when an Ender Pearl lands to apply Java 26.3 momentum reset and self-damage.
     Pass { skipMomentum: true } when the caller already set the landing velocity. */
  function applyEnderPearlLanding(entity, opts) {
    if (!entity) return;
    const cfg = COMBAT_1_9_CONFIG.enderPearl;
    if (cfg.resetMomentum && !(opts && opts.skipMomentum)) {
      if (entity.vel) {
        entity.vel.x = 0;
        entity.vel.y = 0;
        entity.vel.z = 0;
      }
      if ('vx' in entity) entity.vx = 0;
      if ('vy' in entity) entity.vy = 0;
      if ('vz' in entity) entity.vz = 0;
      if ('fallDistance' in entity) entity.fallDistance = 0;
    }
    if (cfg.landingDamage > 0) {
      /* Route through the same damage owners the rest of the game uses so
         armour/invulnerability rules and death handling stay in sync. */
      if (typeof entity.damage === 'function') {
        entity.damage(cfg.landingDamage, 'fall');
      } else if (entity.isBot) {
        damageBot(entity, cfg.landingDamage, 'Ender Pearl', null, true);
      } else if (typeof entity.health === 'number') {
        damagePlayer(cfg.landingDamage, 'Ender Pearl', true, null);
      } else if (typeof entity.hp === 'number') {
        entity.hp = Math.max(0, entity.hp - cfg.landingDamage);
      }
    }
  }

  const ITEMS = {}; const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  TOOLKINDS.forEach((tk, ti) => {MATS.forEach((mat, mi) => {const id = mat + '_' + tk; ITEMS[id] = {id, name: cap(mat) + ' ' + cap(tk), tile: ITEM_START + ti * 6 + mi, stack: 1, tool: tk, material: mat, kind: 'tool'};});});
  for (const [bid, def] of Object.entries(BLOCKS)) {const id = 'b' + bid; ITEMS[id] = {id, name: def.name, tile: def.tiles[2], stack: 64, block: Number(bid), kind: 'block'};}
  ITEMS['iron_ingot'] = {id: 'iron_ingot', name: 'Iron Ingot', tile: T.iron_ingot, stack: 64, kind: 'material'};
  ITEMS['gold_ingot'] = {id: 'gold_ingot', name: 'Gold Ingot', tile: T.gold_ingot, stack: 64, kind: 'material'};
  ITEMS['diamond'] = {id: 'diamond', name: 'Diamond', tile: 67, stack: 64, kind: 'material'};
  ITEMS['emerald'] = {id: 'emerald', name: 'Emerald', tile: 68, stack: 64, kind: 'material'};
  ITEMS['arrow'] = {id: 'arrow', name: 'Arrow', tile: 72, stack: 64, kind: 'material'};
  ITEMS['bow'] = {id: 'bow', name: 'Bow', tile: 69, stack: 1, kind: 'bow', enchant: {power: 0, punch: 0}};
  ITEMS['bow_power1'] = {id: 'bow_power1', name: 'Bow (Power I)', tile: 70, stack: 1, kind: 'bow', enchant: {power: 1, punch: 0}};
  ITEMS['bow_power1_punch1'] = {id: 'bow_power1_punch1', name: 'Bow (Power I, Punch I)', tile: 71, stack: 1, kind: 'bow', enchant: {power: 1, punch: 1}};
  ITEMS['shears'] = {id: 'shears', name: 'Shears', tile: 73, stack: 1, kind: 'tool', tool: 'shears', material: 'iron'};
  ITEMS['knockback_stick'] = {id: 'knockback_stick', name: 'Knockback Stick', tile: 94, stack: 1, kind: 'tool', tool: 'stick', material: 'wood'};
  /* (off-hand shield removed; the off-hand slot still holds any other item) */
  ITEMS['gold_pickaxe'] = {id: 'gold_pickaxe', name: 'Gold Pickaxe', tile: 101, stack: 1, kind: 'tool', tool: 'pickaxe', material: 'gold'};
  ITEMS['potion_speed'] = {id: 'potion_speed', name: 'Speed Potion', tile: 95, stack: 1, kind: 'consumable', heal: 0, effect: 'speed', effectDuration: 30};
  ITEMS['potion_jump'] = {id: 'potion_jump', name: 'Jump Potion', tile: 96, stack: 1, kind: 'consumable', heal: 0, effect: 'jump', effectDuration: 30};
  ITEMS['potion_invis'] = {id: 'potion_invis', name: 'Invisibility Potion', tile: 97, stack: 1, kind: 'consumable', heal: 0, effect: 'invis', effectDuration: 20};
  ITEMS['fireball'] = {id: 'fireball', name: 'Fireball', tile: T.fireball, stack: 16, kind: 'throwable', throwType: 'fireball'};
  ITEMS['ender_pearl'] = {
    id: 'ender_pearl',
    name: 'Ender Pearl',
    tile: T.ender_pearl,
    stack: 16,
    kind: 'throwable',
    throwType: 'ender_pearl',
    cooldownTicks: COMBAT_1_9_CONFIG.enderPearl.cooldownTicks,
    landingDamage: COMBAT_1_9_CONFIG.enderPearl.landingDamage,
    resetMomentum: COMBAT_1_9_CONFIG.enderPearl.resetMomentum
  };
  /* Spectator-only utility items: the tracker cycles the remaining players,
     the cross leaves the match. They are never sold and never survive the
     spectator session (see beginSpectatorKit / endSpectatorKit). */
  ITEMS['spectator_compass'] = { id: 'spectator_compass', name: 'Player Tracker', tile: T.compass, stack: 1, kind: 'spectator' };
  ITEMS['spectator_exit'] = { id: 'spectator_exit', name: 'Return to Lobby', tile: T.spectatorExit, stack: 1, kind: 'spectator' };
  ARMOR_TIERS.forEach((tier, ti) => {ARMOR_PIECES.forEach((piece, pi) => {const id = tier.key + '_' + piece.key; ITEMS[id] = {id, name: tier.name + ' ' + piece.name, tile: ARMOR_TILE_BASE + ti * 4 + pi, stack: 1, kind: 'armor', tier: tier.tier, tierName: tier.name, slot: piece.key, slotName: piece.name, armorPoints: tier.pts[piece.key], toughness: tier.tough};});});
