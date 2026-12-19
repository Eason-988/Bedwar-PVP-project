/* ============================================================================
   3. BLOCKS & ITEMS
   ========================================================================== */
const BLOCKS = {
  1: { name: 'Grass Block', tiles: [T.grass_top, T.dirt, T.grass_side], hard: 0.6, tool: 'shovel', blastRes: 0.6 },
  2: { name: 'Dirt', tiles: [T.dirt, T.dirt, T.dirt], hard: 0.5, tool: 'shovel', blastRes: 0.5 },
  3: { name: 'Stone', tiles: [T.stone, T.stone, T.stone], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 },
  4: { name: 'Cobblestone', tiles: [T.cobble, T.cobble, T.cobble], hard: 2.0, tool: 'pickaxe', need: true, blastRes: 6 },
  5: { name: 'Sand', tiles: [T.sand, T.sand, T.sand], hard: 0.5, tool: 'shovel', blastRes: 0.5 },
  6: { name: 'Oak Log', tiles: [T.log_top, T.log_top, T.log_side], hard: 2.0, tool: 'axe', blastRes: 2 },
  7: { name: 'Oak Planks', tiles: [T.planks, T.planks, T.planks], hard: 2.0, tool: 'axe', blastRes: 3 },
  8: { name: 'Oak Leaves', tiles: [T.leaves, T.leaves, T.leaves], hard: 0.2, tool: 'shears', blastRes: 0.2 },
  9: { name: 'Red Wool', tiles: [T.wool_red, T.wool_red, T.wool_red], hard: 0.8, tool: 'shears', blastRes: 0.8 },
  10: { name: 'Blue Wool', tiles: [T.wool_blue, T.wool_blue, T.wool_blue], hard: 0.8, tool: 'shears', blastRes: 0.8 },
  11: { name: 'Green Wool', tiles: [T.wool_green, T.wool_green, T.wool_green], hard: 0.8, tool: 'shears', blastRes: 0.8 },
  12: { name: 'Yellow Wool', tiles: [T.wool_yellow, T.wool_yellow, T.wool_yellow], hard: 0.8, tool: 'shears', blastRes: 0.8 },
  13: { name: 'Red Bed', tiles: [T.bed_top_red, T.bed_top_red, T.bed_side_red], hard: 0.2, bed: 'Red', blastRes: 0.2 },
  14: { name: 'Blue Bed', tiles: [T.bed_top_blue, T.bed_top_blue, T.bed_side_blue], hard: 0.2, bed: 'Blue', blastRes: 0.2 },
  15: { name: 'Green Bed', tiles: [T.bed_top_green, T.bed_top_green, T.bed_side_green], hard: 0.2, bed: 'Green', blastRes: 0.2 },
  16: { name: 'Yellow Bed', tiles: [T.bed_top_yellow, T.bed_top_yellow, T.bed_side_yellow], hard: 0.2, bed: 'Yellow', blastRes: 0.2 },
  17: { name: 'Obsidian', tiles: [T.obsidian, T.obsidian, T.obsidian], hard: 50, tool: 'pickaxe', need: true, blastRes: 1200 },
  18: { name: 'Iron Block', tiles: [T.iron_block, T.iron_block, T.iron_block], hard: 5, tool: 'pickaxe', need: true, blastRes: 6 },
  19: { name: 'End Stone', tiles: [T.endstone, T.endstone, T.endstone], hard: 3.0, tool: 'pickaxe', need: true, blastRes: 9 },
  20: { name: 'Gold Block', tiles: [T.gold_block, T.gold_block, T.gold_block], hard: 3.0, tool: 'pickaxe', need: true, blastRes: 6 },
  21: { name: 'Vending Machine', tiles: [T.vending, T.vending, T.vending], hard: 2.0, tool: 'pickaxe', need: true, shop: true, blastRes: 1200, unbreakable: true },
  22: { name: 'Diamond Block', tiles: [T.diamond_block, T.diamond_block, T.diamond_block], hard: 5.0, tool: 'pickaxe', need: true, blastRes: 6 },
  23: { name: 'Emerald Block', tiles: [T.emerald_block, T.emerald_block, T.emerald_block], hard: 5.0, tool: 'pickaxe', need: true, blastRes: 6 },
  24: { name: 'TNT', tiles: [64, 66, 65], hard: 0.1, tnt: true, blastRes: 0 },
  25: { name: 'White Wool', tiles: [T.wool_white, T.wool_white, T.wool_white], hard: 0.8, tool: 'shears', blastRes: 0.8 },
  26: { name: 'Stained Clay', tiles: [T.stained_clay, T.stained_clay, T.stained_clay], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 },
  28: { name: 'Ladder', tiles: [T.ladder, T.ladder, T.ladder], hard: 0.4, tool: 'axe', blastRes: 0.4, trans: true, ladder: true },
  29: { name: 'Upgrade Machine', tiles: [T.upgrade_machine, T.upgrade_machine, T.upgrade_machine], hard: 2.0, tool: 'pickaxe', need: true, upgrade: true, blastRes: 1200, unbreakable: true },
  30: { name: 'Sandstone', tiles: [T.sandstone_top, T.sandstone_top, T.sandstone_side], hard: 0.8, tool: 'pickaxe', need: true, blastRes: 4 },
  31: { name: 'Cactus', tiles: [T.cactus_top, T.cactus_top, T.cactus_side], hard: 0.4, tool: 'axe', blastRes: 0.5, cactus: true },
  32: { name: 'Ice', tiles: [T.ice, T.ice, T.ice], hard: 0.5, tool: 'pickaxe', blastRes: 0.5, slippery: true, trans: true, alpha: true },
  33: { name: 'Snow Block', tiles: [T.snow, T.snow, T.snow], hard: 0.25, tool: 'shovel', blastRes: 0.3 },
  34: { name: 'Packed Ice', tiles: [T.packed_ice, T.packed_ice, T.packed_ice], hard: 0.6, tool: 'pickaxe', need: true, blastRes: 2, slippery: true },
  35: { name: 'Jungle Log', tiles: [T.jungle_log_top, T.jungle_log_top, T.jungle_log_side], hard: 2.0, tool: 'axe', blastRes: 2 },
  36: { name: 'Jungle Leaves', tiles: [T.jungle_leaves, T.jungle_leaves, T.jungle_leaves], hard: 0.2, tool: 'shears', blastRes: 0.2 },
  37: { name: 'Jungle Planks', tiles: [T.spruce_planks, T.spruce_planks, T.spruce_planks], hard: 2.0, tool: 'axe', blastRes: 3 },
  38: { name: 'Stone Bricks', tiles: [T.stone_bricks, T.stone_bricks, T.stone_bricks], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 },
  39: { name: 'Mossy Cobblestone', tiles: [T.mossy_cobble, T.mossy_cobble, T.mossy_cobble], hard: 2.0, tool: 'pickaxe', need: true, blastRes: 6 },
  40: { name: 'Marble', tiles: [T.marble, T.marble, T.marble], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 },
  41: { name: 'Dark Oak Planks', tiles: [T.dark_planks, T.dark_planks, T.dark_planks], hard: 2.0, tool: 'axe', blastRes: 3 },
  42: { name: 'Spruce Planks', tiles: [T.spruce_planks, T.spruce_planks, T.spruce_planks], hard: 2.0, tool: 'axe', blastRes: 3 },
  43: { name: 'Reinforced Glass', tiles: [T.glass, T.glass, T.glass], hard: 0.3, tool: 'pickaxe', blastRes: 1200, trans: true },
  44: { name: 'Chest', tiles: [T.chest_top, T.chest_top, T.chest_side], hard: 2.5, tool: 'axe', blastRes: 1200, chest: true, chestType: 'normal', unbreakable: true },
  45: { name: 'Ender Chest', tiles: [T.ender_chest_top, T.ender_chest_top, T.ender_chest_side], hard: 2.5, tool: 'axe', blastRes: 1200, chest: true, chestType: 'ender', unbreakable: true },
  46: { name: 'Dark Oak Log', tiles: [T.dark_oak_log_top, T.dark_oak_log_top, T.dark_oak_log_side], hard: 2.0, tool: 'axe', blastRes: 2 }
};
/* Collision-only block (no mesh, no drops) used by the match-start cage. */
const BARRIER_ID = 47;
BLOCKS[BARRIER_ID] = { name: 'Barrier', tiles: [T.barrier, T.barrier, T.barrier], hard: 1e9, blastRes: 1200, unbreakable: true, trans: true, barrier: true };
/* Decorative map blocks (Minecraft-inspired). They only ever appear inside the
   protected map shell, so they are never obtainable or mined in a match. */
BLOCKS[48] = { name: 'Prismarine Bricks', tiles: [T.prismarine, T.prismarine, T.prismarine], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 };
BLOCKS[49] = { name: 'Quartz Block', tiles: [T.quartz, T.quartz, T.quartz], hard: 0.8, tool: 'pickaxe', need: true, blastRes: 4 };
BLOCKS[50] = { name: 'Bricks', tiles: [T.bricks, T.bricks, T.bricks], hard: 2.0, tool: 'pickaxe', need: true, blastRes: 6 };
BLOCKS[51] = { name: 'Glowstone', tiles: [T.glowstone, T.glowstone, T.glowstone], hard: 0.3, blastRes: 0.3 };
/* Lounge / decoration blocks. */
BLOCKS[52] = { name: 'Lapis Block', tiles: [T.lapis, T.lapis, T.lapis], hard: 3.0, tool: 'pickaxe', need: true, blastRes: 6 };
BLOCKS[53] = { name: 'Purpur Block', tiles: [T.purpur, T.purpur, T.purpur], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 };
BLOCKS[54] = { name: 'Sea Lantern', tiles: [T.sea_lantern, T.sea_lantern, T.sea_lantern], hard: 0.4, blastRes: 0.4 };
BLOCKS[55] = { name: 'Redstone Lamp', tiles: [T.redstone_lamp, T.redstone_lamp, T.redstone_lamp], hard: 0.4, blastRes: 0.4 };
BLOCKS[56] = { name: 'Bookshelf', tiles: [T.planks, T.planks, T.bookshelf], hard: 1.5, tool: 'axe', blastRes: 1.5 };
BLOCKS[57] = { name: 'Amethyst Block', tiles: [T.amethyst, T.amethyst, T.amethyst], hard: 1.5, tool: 'pickaxe', need: true, blastRes: 6 };
/* Static water (no fluid simulation): the bucket fills a bounded pocket of
   air with water blocks and the sponge removes them again. `liquid` makes
   collision, raycasting and bot pathfinding treat it as empty space. */
const WATER_BLOCK_ID = 58;
BLOCKS[WATER_BLOCK_ID] = { name: 'Water', tiles: [T.water, T.water, T.water], hard: 0.05, trans: true, alpha: true, liquid: true, blastRes: 0 };
/* Light-emitting blocks. `glow` is the self-lit strength used by the chunk
   shader, `power` / `range` drive the pooled point lights (see 08). */
const BLOCK_LIGHT = {
  51: { color: 0xffd27a, glow: 1.0, power: 7, range: 13 },   // Glowstone
  54: { color: 0x9ff2e8, glow: 0.85, power: 6, range: 12 },  // Sea Lantern
  55: { color: 0xffb060, glow: 0.9, power: 5.5, range: 11 }  // Redstone Lamp
};
const SPEC_BY_BLOCK = { 17: 0.34, 18: 0.92, 20: 0.95, 22: 0.86, 23: 0.86, 21: 0.45, 29: 0.50, 28: 0.30, 43: 0.30, 40: 0.18, 38: 0.30, 34: 0.40, 48: 0.50, 49: 0.22, 51: 0.10, 52: 0.45, 53: 0.18, 54: 0.20, 55: 0.25, 57: 0.55 };
const TOOL_SPEED = { wood: 2, copper: 3, stone: 4, iron: 6, diamond: 8, netherite: 9, gold: 12 };
const TOOL_STATS = { sword: { wood: { dmg: 4, speed: 1.6 }, copper: { dmg: 5, speed: 1.6 }, stone: { dmg: 5, speed: 1.6 }, iron: { dmg: 6, speed: 1.6 }, diamond: { dmg: 7, speed: 1.6 }, netherite: { dmg: 8, speed: 1.6 } }, axe: { wood: { dmg: 7, speed: 0.8 }, copper: { dmg: 8, speed: 0.8 }, stone: { dmg: 9, speed: 0.8 }, iron: { dmg: 9, speed: 0.9 }, diamond: { dmg: 9, speed: 1.0 }, netherite: { dmg: 10, speed: 1.0 } }, pickaxe: { wood: { dmg: 2, speed: 1.2 }, copper: { dmg: 2, speed: 1.2 }, stone: { dmg: 3, speed: 1.2 }, iron: { dmg: 4, speed: 1.2 }, diamond: { dmg: 5, speed: 1.2 }, netherite: { dmg: 6, speed: 1.2 } }, shovel: { wood: { dmg: 2.5, speed: 1.0 }, copper: { dmg: 3, speed: 1.0 }, stone: { dmg: 3.5, speed: 1.0 }, iron: { dmg: 4.5, speed: 1.0 }, diamond: { dmg: 5.5, speed: 1.0 }, netherite: { dmg: 6.5, speed: 1.0 } }, hoe: { wood: { dmg: 1, speed: 1.0 }, copper: { dmg: 1, speed: 2.0 }, stone: { dmg: 1, speed: 2.0 }, iron: { dmg: 1, speed: 3.0 }, diamond: { dmg: 1, speed: 4.0 }, netherite: { dmg: 1, speed: 4.0 } }, stick: { wood: { dmg: 1, speed: 1.8 } }, shears: { iron: { dmg: 2, speed: 1.4 } } };

