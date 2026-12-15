  /* ============================================================================
         10b. BOTS - host-authoritative AI players (solo + multiplayer)
         ----------------------------------------------------------------------------
         Layered architecture:
           1. WorldGridQuery  - Voxel helper layer (solid, adjacency, walkable, bridge)
           2. VoxelPathfinder - Bit-packed min-heap 3D A* (walk, diag, jump, drop,
                                bridge, pillar-over & wall-mine)
           3. BotBrain        - Trait + context-weighted Utility / State Machine
           4. BotMotor        - Clamped-dt steering, multi-style bridging, 3-tier
                                wall bypass (flank/pillar/mine), combat & watchdog
         ========================================================================== */
  const BOT_NAMES = ['Nova', 'Rusty', 'Kai', 'Mira', 'Bolt', 'Sable', 'Frost', 'Jinx', 'Echo', 'Rook', 'Vex', 'Ash', 'Pike', 'Luna', 'Grit', 'Zephyr', 'Onyx', 'Wren', 'Talon', 'Iris'];
  const BOT_SWORD_IDS = ['wood_sword', 'stone_sword', 'iron_sword', 'diamond_sword'];
  const BOT_PICK_IDS = [null, 'wood_pickaxe', 'iron_pickaxe', 'gold_pickaxe', 'diamond_pickaxe'];
  const BOT_AXE_IDS = [null, 'wood_axe', 'stone_axe', 'iron_axe', 'diamond_axe'];
  const BOT_ARMOR_SETS = [null, 'chainmail', 'iron', 'diamond'];
  const BOT_ARMOR_PTS = [0, 12, 15, 20];

  const BOT_DIFFICULTY = [
    {key: 'easy', label: 'Easy', reaction: 0.62, decision: 0.24, aim: 0.68, aggression: 0.88, build: 0.65, speed: 0.95, damage: 0.85, placeCd: 0.20, clutch: 0.22, wtap: 0.30},
    {key: 'normal', label: 'Normal', reaction: 0.36, decision: 0.20, aim: 0.84, aggression: 1.02, build: 0.84, speed: 1.00, damage: 0.96, placeCd: 0.15, clutch: 0.55, wtap: 0.62},
    {key: 'hard', label: 'Hard', reaction: 0.20, decision: 0.18, aim: 0.94, aggression: 1.12, build: 0.94, speed: 1.04, damage: 1.00, placeCd: 0.11, clutch: 0.80, wtap: 0.85},
    {key: 'insane', label: 'Insane', reaction: 0.12, decision: 0.16, aim: 0.98, aggression: 1.20, build: 1.00, speed: 1.07, damage: 1.00, placeCd: 0.08, clutch: 0.95, wtap: 0.96}
  ];

  const BOT_BRIDGE_STYLES = {
    safe: {label: 'Safe Bridge', sneakMode: 'always', speed: 0.78, edgeFrac: 0.30, yawOffset: 0.0, weaveAmp: 0.0, staircase: false, hopEvery: 0},
    ninja: {label: 'Ninja Bridge', sneakMode: 'pulse', speed: 0.94, edgeFrac: 0.30, yawOffset: 0.0, weaveAmp: 0.0, staircase: false, hopEvery: 0},
    diagonal: {label: 'Diagonal Bridge', sneakMode: 'pulse', speed: 0.95, edgeFrac: 0.30, yawOffset: 0.0, weaveAmp: 0.0, staircase: false, hopEvery: 0},
    breezily: {label: 'Breezily Bridge', sneakMode: 'pulse', speed: 0.92, edgeFrac: 0.30, yawOffset: 0.0, weaveAmp: 0.0, staircase: false, hopEvery: 0},
    staircase: {label: 'One-Stack Bridge', sneakMode: 'pulse', speed: 0.93, edgeFrac: 0.30, yawOffset: 0.0, weaveAmp: 0.0, staircase: false, hopEvery: 0},
    moonwalk: {label: 'Moonwalk Bridge', sneakMode: 'pulse', speed: 0.95, edgeFrac: 0.30, yawOffset: 0.0, weaveAmp: 0.0, staircase: false, hopEvery: 0}
  };

  const BOT_TALENTS = [
    {key: 'rusher', label: 'Rusher', aggro: 1.28, speed: 1.06, dmg: 1.03, taken: 1.02, defense: 0.25, ranged: 0.25, greed: 0.30, bridges: ['ninja', 'staircase', 'diagonal'], defenseStyle: 'wool', minBlocks: 16},
    {key: 'defender', label: 'Defender', aggro: 0.90, speed: 0.99, dmg: 0.99, taken: 0.90, defense: 1.35, ranged: 0.85, greed: 0.55, bridges: ['safe', 'breezily'], defenseStyle: 'fortress', minBlocks: 20},
    {key: 'archer', label: 'Marksman', aggro: 0.94, speed: 1.01, dmg: 0.98, taken: 0.97, defense: 0.70, ranged: 1.45, greed: 0.65, bridges: ['breezily', 'ninja', 'safe'], defenseStyle: 'glass', minBlocks: 16},
    {key: 'builder', label: 'Architect', aggro: 0.96, speed: 1.01, dmg: 0.98, taken: 0.94, defense: 1.15, ranged: 0.55, greed: 0.55, bridges: ['staircase', 'breezily', 'safe'], defenseStyle: 'glass', minBlocks: 20},
    {key: 'duelist', label: 'Duelist', aggro: 1.35, speed: 1.05, dmg: 1.10, taken: 0.98, defense: 0.35, ranged: 0.35, greed: 0.40, bridges: ['ninja', 'moonwalk', 'diagonal'], defenseStyle: 'wool', minBlocks: 16},
    {key: 'scout', label: 'Scout', aggro: 1.12, speed: 1.09, dmg: 1.00, taken: 1.00, defense: 0.40, ranged: 0.60, greed: 0.85, bridges: ['diagonal', 'ninja', 'moonwalk'], defenseStyle: 'wool', minBlocks: 16},
    {key: 'tank', label: 'Juggernaut', aggro: 1.05, speed: 0.97, dmg: 1.06, taken: 0.82, defense: 0.95, ranged: 0.45, greed: 0.85, bridges: ['safe', 'breezily'], defenseStyle: 'fortress', minBlocks: 18},
    {key: 'trickster', label: 'Trickster', aggro: 1.18, speed: 1.05, dmg: 1.05, taken: 0.96, defense: 0.55, ranged: 0.95, greed: 0.75, bridges: ['moonwalk', 'ninja', 'staircase'], defenseStyle: 'glass', minBlocks: 16},
    {key: 'strategist', label: 'Strategist', aggro: 1.04, speed: 1.02, dmg: 1.02, taken: 0.93, defense: 0.90, ranged: 0.80, greed: 0.78, bridges: ['staircase', 'ninja', 'breezily'], defenseStyle: 'fortress', minBlocks: 18}
  ];

  const BOT_BUILDABLE_BLOCK_IDS = new Set([7, 9, 10, 11, 12, 17, 19, 24, 25, 26, 28, 37, 41, 42, 43]);
  const BOT_GRAVITY = 28.0;
  const BOT_JUMP_VELOCITY = 8.4;
  const BOT_PILLAR_JUMP_VELOCITY = 9.2;
  const BOT_BASE_SPEED = 5.4;
  const BOT_STATE_LOCK_MS = 1750;
  const BOT_BRAIN_INTERVAL = 0.20;
  const BOT_REACH = 4.5;

  const _botScratchVec = new THREE.Vector3();
  const _botScratchQuat = new THREE.Quaternion();
  const _projAxis = new THREE.Vector3(0, 0, 1);

  function botDeckFeetY() {return gameMode === 'pvp' ? BASE_Y + 2 : BASE_Y + 1;}
  function botPerchThresholdY() {return botDeckFeetY() + 1.6;}
  function botIsPerchedAboveDeck(bot) {
    if (!bot || !bot.onGround || bot.pos.y <= botPerchThresholdY()) return false;
    const enemy = bot.targetEnemy || bot.nearest;
    if (enemy && enemy.pos && enemy.pos.y >= bot.pos.y - 1.2) return false;
    return true;
  }

  const bots = [];
  const botPlacedBlockOwners = new Map();
  const botProjectiles = [];
  let botNetAccum = 0;
  let botSpawnSerial = 0;
  let _cachedDefensePalette = null;

  function botRandRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function botGetSafeDefensePalette() {
    if (_cachedDefensePalette) return _cachedDefensePalette;
    const palette = {endstone: null, wood: null, glass: null, stone: null};
    if (typeof BLOCKS === 'undefined' || !BLOCKS) {
      _cachedDefensePalette = palette;
      return palette;
    }
    BOT_BUILDABLE_BLOCK_IDS.forEach((id) => {
      const def = BLOCKS[id];
      if (!def || def.unbreakable || def.bed || def.chest || def.shop || def.upgrade) return;
      if (def.tnt || def.explosive || def.gravity || def.falling || def.liquid) return;
      const label = String(def.name || def.id || '').toLowerCase();
      if (label.includes('tnt') || label.includes('bomb') || label.includes('explos') ||
        label.includes('sand') || label.includes('gravel') || label.includes('sponge') || label.includes('gold')) return;

      if (!palette.endstone && (label.includes('endstone') || label.includes('end_stone') || label.includes('end stone'))) {
        palette.endstone = id;
      } else if (!palette.glass && label.includes('glass')) {
        palette.glass = id;
      } else if (!palette.wood && (def.tool === 'axe' || label.includes('wood') || label.includes('plank') || label.includes('log'))) {
        palette.wood = id;
      } else if (!palette.stone && (def.tool === 'pickaxe' && (def.hard || 0) >= 1.2 && !def.need)) {
        palette.stone = id;
      }
    });
    _cachedDefensePalette = palette;
    return palette;
  }

  function generateBotTraits(talent, difficultyIdx) {
    const t = talent || BOT_TALENTS[0];
    const diff = clamp(difficultyIdx | 0, 0, BOT_DIFFICULTY.length - 1);

    let pool = (t.bridges && t.bridges.length ? t.bridges : ['ninja', 'safe']).slice();
    if (diff === 0) {
      pool = pool.filter(k => k === 'safe' || k === 'ninja');
      if (!pool.length) pool = ['safe'];
    } else if (diff === 1) {
      pool = pool.filter(k => k !== 'moonwalk');
      if (!pool.length) pool = ['ninja'];
    }
    const bridgeStyle = pool[Math.floor(Math.random() * pool.length)];

    const rushDrive = clamp((2.0 - (t.defense || 0.8)) * 0.48 + botRandRange(-0.14, 0.24), 0.35, 1.0);
    const defenseDrive = clamp((t.defense || 0.8) * 0.58 + botRandRange(-0.20, 0.20), 0.05, 1.0);
    const rangedBias = clamp((t.ranged || 0.6) * 0.60 + botRandRange(-0.20, 0.24), 0.10, 1.0);
    const meleeAggression = clamp((t.aggro || 1.0) * 0.72 + botRandRange(-0.14, 0.22), 0.35, 1.0);
    const resourceGreed = clamp((t.greed || 0.5) * 0.85 + botRandRange(-0.20, 0.24), 0.15, 1.0);

    const strafeStyles = ['circle', 'erratic', 'wtap_heavy', 'angle_cut'];
    const targetPrefs = ['nearest', 'human_hunter', 'weakest', 'flank_far'];
    const shopStyles = ['balanced', 'utility_heavy', 'armor_first', 'weapon_rush', 'team_investor'];

    return {
      bridgeStyle,
      rushDrive,
      defenseDrive,
      rangedBias,
      meleeAggression,
      resourceGreed,
      shopStyle: shopStyles[Math.floor(Math.random() * shopStyles.length)],
      retreatThreshold: clamp(2.8 + (1.0 - meleeAggression) * 5.2 + botRandRange(-0.8, 0.8), 2.5, 8.5),
      bedGuardRadius: clamp(11.5 + defenseDrive * 9.0 + botRandRange(-2.0, 2.0), 10.5, 21.0),
      meleeEngageRange: clamp(7.2 + meleeAggression * 6.5 + botRandRange(-1.0, 1.0), 6.8, 14.5),
      preferredBowRange: clamp(9.5 + rangedBias * 6.5, 8.5, 17.0),
      defenseLayers: defenseDrive >= 0.72 ? 2 : (defenseDrive >= 0.35 ? 1 : 0),
      strafeStyle: strafeStyles[Math.floor(Math.random() * strafeStyles.length)],
      targetPreference: targetPrefs[Math.floor(Math.random() * targetPrefs.length)],
      speedJitter: botRandRange(0.97, 1.05),
      dmgJitter: botRandRange(0.95, 1.06),
      weaveSign: Math.random() < 0.5 ? 1 : -1,
      moodRushBias: botRandRange(-0.15, 0.25),
      moodGreedBias: botRandRange(-0.20, 0.20),
      moodDefenseBias: botRandRange(-0.20, 0.12)
    };
  }

  function botMarkPlacedBlock(x, y, z, ownerTeam) {
    if (ownerTeam) botPlacedBlockOwners.set(x + ',' + y + ',' + z, ownerTeam);
  }

  function botUnmarkPlacedBlock(x, y, z) {
    botPlacedBlockOwners.delete(x + ',' + y + ',' + z);
  }

  function botIsOwnBaseStructure(bot, x, z) {
    if (!bot || !bot.team) return false;
    const cx = x + 0.5, cz = z + 0.5;
    if (Math.hypot(cx - bot.team.x, cz - bot.team.z) <= BASE_R + 3.5) return true;
    const bed = bot.team.bedPos;
    if (bed && Math.hypot(cx - (bed.x + 0.5), cz - (bed.z + 1.0)) <= 8.0) return true;
    return false;
  }

  function botIsPlayerPlacedBlock(bot, x, y, z, id) {
    if (!id) return false;
    const def = typeof BLOCKS !== 'undefined' ? BLOCKS[id] : null;
    if (!def || def.unbreakable || def.bed || def.chest || def.shop || def.upgrade || def.liquid) return false;

    const key = x + ',' + y + ',' + z;
    const owner = botPlacedBlockOwners.get(key);
    if (owner) {
      if (bot && owner === bot.teamName && botIsOwnBaseStructure(bot, x, z)) return false;
      return true;
    }

    const hist = (typeof blockHistory !== 'undefined' && blockHistory) ? blockHistory.get(key) : null;
    if (hist && hist[3] === id && hist[3] !== 0) return true;
    return false;
  }

  function botCollectDrop(bot, itemId, count) {
    if (!bot || !bot.alive || bot.eliminated || bot.respawning || !itemId) return false;
    const n = Math.max(1, count | 0);

    if (itemId === 'iron_ingot' || itemId === 'gold_ingot' || itemId === 'diamond' || itemId === 'emerald') {
      const have = bot.res[itemId] || 0;
      if (have >= 64) return false;
      bot.res[itemId] = Math.min(64, have + n);
      return true;
    }
    if (typeof itemId === 'string' && itemId.charAt(0) === 'b') {
      const blockId = parseInt(itemId.slice(1), 10);
      if (!BOT_BUILDABLE_BLOCK_IDS.has(blockId) || bot.blockCount >= 320) return false;
      bot.blockCount = Math.min(320, bot.blockCount + n);
      return true;
    }
    if (itemId === 'fireball') {
      if (bot.fireballs >= 8) return false;
      bot.fireballs = Math.min(8, bot.fireballs + n);
      return true;
    }
    if (itemId === 'ender_pearl') {
      if (bot.enderPearls >= 4) return false;
      bot.enderPearls = Math.min(4, bot.enderPearls + n);
      return true;
    }
    if (itemId === 'bow') {
      if (bot.hasBow) return false;
      bot.hasBow = true;
      bot.arrows = Math.min(32, (bot.arrows || 0) + 8);
      return true;
    }
    if (itemId === 'arrow') {
      if ((bot.arrows || 0) >= 32) return false;
      bot.arrows = Math.min(32, (bot.arrows || 0) + n);
      return true;
    }
    if (itemId === 'knockback_stick') {
      if (bot.hasKbStick) return false;
      bot.hasKbStick = true;
      return true;
    }
    if (itemId === 'shears') {
      if (bot.hasShears) return false;
      bot.hasShears = true;
      return true;
    }

    const swordIdx = BOT_SWORD_IDS.indexOf(itemId);
    if (swordIdx > bot.swordIdx) {bot.swordIdx = swordIdx; return true;}
    const pickIdx = BOT_PICK_IDS.indexOf(itemId);
    if (pickIdx > bot.pickIdx) {bot.pickIdx = pickIdx; return true;}
    const axeIdx = BOT_AXE_IDS.indexOf(itemId);
    if (axeIdx > bot.axeIdx) {bot.axeIdx = axeIdx; return true;}

    return false;
  }

