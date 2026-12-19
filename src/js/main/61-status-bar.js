/* ============================================================================
   23. STATUS BAR
   ========================================================================== */
function teamAliveCount(teamName) {
  let c = 0;
  if (teamName === PLAYER_TEAM.name && !player.eliminated && NET.started) c += 1;
  for (const rp of remotePlayers) { if (rp.teamName === teamName && (rp.alive || rp._optDead)) c += 1; }
  return c;
}
let _lastStatusHTML = '';
/* Hypixel-style standing order: your team stays on top, teams with more
   living players come next, teams whose bed is gone sink, and fully
   eliminated teams drop to the bottom. The original colour order is the
   stable tie-breaker so rows never jitter for no reason. */
function orderedTeamsByStanding() {
  const pvp = gameMode === 'pvp';
  const rows = TEAMS.map((team, i) => {
    const alive = teamAliveCount(team.name);
    const out = pvp ? false : (teamBedBroken[team.name] && alive === 0);
    return { team, i, you: team.name === PLAYER_TEAM.name ? 0 : 1, out: out ? 1 : 0, alive: -alive, bed: teamBedBroken[team.name] ? 1 : 0 };
  });
  rows.sort((a, b) => (a.you - b.you) || (a.out - b.out) || (a.alive - b.alive) || (a.bed - b.bed) || (a.i - b.i));
  return rows.map(r => r.team);
}
/* The old standalone team strip duplicated the sidebar (bed state, alive
   count and K/D/B/F were shown twice). The scoreboard is the single team
   panel now; every legacy caller of updateStatusBar() just refreshes it. */
function updateStatusBar() {
  if (typeof updateScoreboard === 'function') updateScoreboard();
}

