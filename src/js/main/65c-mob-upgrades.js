/* ============================================================================
   MOB TEAM UPGRADES
   ----------------------------------------------------------------------------
   Dream Defender keeps one or two iron golems alive around your base (they
   respawn while the upgrade is owned). Bed Bug spawns a silverfish swarm when
   an enemy enters your base. Both are reconciled by maintainTeamMobs() in
   42a-mobs.js; this file only adds them to the upgrade shop.
   ========================================================================== */
ITEMS['team_dream_defender'] = { id: 'team_dream_defender', name: 'Dream Defender', tile: T.team_dream_defender, stack: 1, kind: 'upgrade' };
ITEMS['team_bed_bug'] = { id: 'team_bed_bug', name: 'Bed Bug', tile: T.team_bed_bug, stack: 1, kind: 'upgrade' };
UPGRADE_DEFS.push(
  { key: 'dreamDefender', name: 'Dream Defender', icon: 'team_dream_defender', max: 2, costs: [4, 8], tiers: ['1 Golem', '2 Golems'], desc: 'An iron golem guards your base and hunts intruders. Respawns while your team owns this upgrade.' },
  { key: 'bedBug', name: 'Bed Bug', icon: 'team_bed_bug', max: 1, costs: [2], tiers: ['Silverfish swarm'], desc: 'When an enemy enters your base, a swarm of silverfish attacks them. 20 second cooldown.' }
);
