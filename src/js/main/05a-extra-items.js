/* ============================================================================
   3a. EXTRA SHOP ITEMS
   Registered after the base ITEMS table (05-combat-config.js) so the shop can
   sell Hypixel-style consumables and throwables without touching the core.
   ========================================================================== */
/* Golden Apple: the heal is applied by the eating loop, the `absorption` and
   `regen` marker effects are converted into real absorption / regeneration by
   52-arrows-throwables.js (each marker's value is its duration in seconds).
   Vanilla: Absorption I for 2 minutes + Regeneration II for 5 seconds. */
ITEMS['golden_apple'] = { id: 'golden_apple', name: 'Golden Apple', tile: T.golden_apple, stack: 16, kind: 'consumable', heal: 4, effects: { absorption: 120, regen: 5 } };
/* Magic Milk: makes you immune to enemy traps for 30 seconds (the `trapImmune`
   marker is ticked down in 58-player-update.js and read by the trap trigger). */
ITEMS['magic_milk'] = { id: 'magic_milk', name: 'Magic Milk', tile: T.magic_milk, stack: 1, kind: 'consumable', effect: 'trapImmune', effectDuration: 30 };
ITEMS['bridge_egg'] = { id: 'bridge_egg', name: 'Bridge Egg', tile: T.bridge_egg, stack: 16, kind: 'throwable', throwType: 'bridge_egg' };
ITEMS['snowball'] = { id: 'snowball', name: 'Snowball', tile: T.snowball, stack: 16, kind: 'throwable', throwType: 'snowball' };
/* Team-upgrade icons: never sold or given, but the upgrade UI resolves its
   artwork through ITEMS like every other icon. */
ITEMS['team_heal_pool'] = { id: 'team_heal_pool', name: 'Heal Pool', tile: T.team_heal_pool, stack: 1, kind: 'upgrade' };
ITEMS['team_iron_forge'] = { id: 'team_iron_forge', name: 'Iron Forge', tile: T.team_iron_forge, stack: 1, kind: 'upgrade' };
