/* ============================================================================
   7. TEAMS & WORLD GENERATION  (MULTI-MAP)
   ========================================================================== */
const TEAMS = [
  { name: 'Red', bed: 13, wool: 9, x: -42, z: -42, hex: 0xb02e26 },
  { name: 'Blue', bed: 14, wool: 10, x: 42, z: -42, hex: 0x3c44aa },
  { name: 'Green', bed: 15, wool: 11, x: -42, z: 42, hex: 0x5e7c16 },
  { name: 'Yellow', bed: 16, wool: 12, x: 42, z: 42, hex: 0xfed83d }
];
/* Map generators mutate the shared team records (x/z, spawn, bed, shops).
   Keep the built-in layout so switching back to a standard map restores it. */
const TEAM_DEFAULTS = TEAMS.map(t => ({ x: t.x, z: t.z }));
let PLAYER_TEAM = TEAMS[0];
const teamBedBroken = {}; for (const t of TEAMS) teamBedBroken[t.name] = false;
const teamUpgrades = {}; for (const t of TEAMS) teamUpgrades[t.name] = { sharpness: 0, protection: 0, haste: 0 };
/* Team upgrades are shared state, so every client applies the same tier. The
   purchase message is broadcast and the host also folds the current levels
   into the retained lobby snapshot for late joiners. */
const teamStats = {}; for (const t of TEAMS) teamStats[t.name] = { kills: 0, deaths: 0, beds: 0, finals: 0 };
/* The local player's own tally, shown in the sidebar like Hypixel's Bed Wars
   scoreboard. Reset by resetRoundState(). */
const myStats = { kills: 0, finals: 0, beds: 0, deaths: 0 };
function resetMyStats() { myStats.kills = 0; myStats.finals = 0; myStats.beds = 0; myStats.deaths = 0; }
function teamNameFromPlayerName(name) {
  if (!name) return null;
  if (name === NET.myName) return PLAYER_TEAM.name;
  for (const [, p] of NET.players) if (p.name === name && p.team) return p.team;
  for (const rp of remotePlayers) if (rp.name === name && rp.teamName) return rp.teamName;
  return null;
}
function recordDeath(victimTeam, killerName, final) {
  if (teamStats[victimTeam]) teamStats[victimTeam].deaths++;
  if (victimTeam === PLAYER_TEAM.name) myStats.deaths++;
  const kt = teamNameFromPlayerName(killerName);
  if (kt && kt !== victimTeam && teamStats[kt]) {
    teamStats[kt].kills++;
    if (final) teamStats[kt].finals++;
  }
  if (killerName && killerName === NET.myName) {
    myStats.kills++; if (final) myStats.finals++;
    if (typeof addXp === 'function') addXp(final ? 50 : 25, final ? 'final kill' : 'kill');
  }
  updateScoreboard();
  updateStatusBar();
  if (NET.mode === 'host') publishLobbyStateSoon();
}
function recordBedBreak(byTeam, victimTeam) {
  if (teamStats[byTeam]) teamStats[byTeam].beds++;
  if (byTeam === PLAYER_TEAM.name) { myStats.beds++; if (typeof addXp === 'function') addXp(50, 'bed broken'); }
  updateScoreboard();
}
function reportLocalDeath(killerName, final) {
  recordDeath(PLAYER_TEAM.name, killerName, !!final);
  netSend({ t: 'death', team: PLAYER_TEAM.name, killer: killerName || null, final: !!final });
  SFX.death();
}
let _lastScoreboardHTML = '';
function updateScoreboard() {
  const el = document.getElementById('scoreboard');
  if (!el) return;
  let html = '<div class="sb-title">' + (gameMode === 'pvp' ? 'PVP ARENA' : 'BED WARS') + '</div>';
  if (typeof matchInfoHTML === 'function') html += matchInfoHTML();
  const order = typeof orderedTeamsByStanding === 'function' ? orderedTeamsByStanding() : TEAMS;
  for (const team of order) {
    const s = teamStats[team.name] || { kills: 0, deaths: 0, beds: 0, finals: 0 };
    const hex = '#' + team.hex.toString(16).padStart(6, '0');
    const pvp = gameMode === 'pvp';
    const stats = pvp ? `K ${s.kills} · D ${s.deaths}` : `K ${s.kills} · D ${s.deaths} · B ${s.beds} · F ${s.finals}`;
    const alive = typeof teamAliveCount === 'function' ? teamAliveCount(team.name) : 0;
    const bedMark = pvp ? '' : (teamBedBroken[team.name] ? '<span class="sb-bed-bad">✘</span> ' : '<span class="sb-bed-ok">✔</span> ');
    const you = team.name === PLAYER_TEAM.name ? ' (You)' : '';
    html += `<div class="sb-row"><span class="sb-team" style="color:${hex}">${team.name}${you}<span class="sb-alive">${alive}</span></span><span class="sb-stats">${bedMark}${stats}</span></div>`;
  }
  if (html === _lastScoreboardHTML) return;
  _lastScoreboardHTML = html;
  el.innerHTML = html;
}
