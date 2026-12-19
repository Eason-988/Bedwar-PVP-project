/* ============================================================================
   HYPIXEL MATCH TIMELINE
   ----------------------------------------------------------------------------
   Real Bed Wars runs on a fixed schedule: diamond/emerald generators level up,
   every bed is destroyed at "Bed Destruction", then "Sudden Death" and finally
   "Game End". This module owns that clock, shows it in the sidebar and applies
   the events. It hooks the per-frame generator update and round reset instead
   of editing the main loop.
   ========================================================================== */
const MATCH_TIMELINE = [
  { at: 360, key: 'gem2', label: 'Diamond II · Emerald II', announce: 'Diamond and Emerald generators upgraded to Tier II!' },
  { at: 720, key: 'gem3', label: 'Diamond III · Emerald III', announce: 'Diamond and Emerald generators upgraded to Tier III!' },
  { at: 1140, key: 'bedWarn', label: 'Bed Destruction in 1:00', announce: 'All beds will be destroyed in 1 minute!' },
  { at: 1200, key: 'bed', label: 'Bed Destruction', announce: 'Bed Destruction! All beds have been destroyed!' },
  { at: 1560, key: 'sudden', label: 'Sudden Death', announce: 'Sudden Death!' },
  { at: 1800, key: 'end', label: 'Game End', announce: 'Game End!' }
];
let matchClock = 0;
let matchTimelineIndex = 0;
let _ownBedWasBroken = false;
let _xpMinuteMark = 0;
const _announcedElims = new Set();
function fmtMatchTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function nextTimelineEvent() {
  for (let i = matchTimelineIndex; i < MATCH_TIMELINE.length; i++) return MATCH_TIMELINE[i];
  return null;
}
/* Sidebar block rendered by updateScoreboard() (10-teams.js). */
function matchInfoHTML() {
  if (!NET.started) return '';
  const s = myStats;
  const bedBroken = teamBedBroken[PLAYER_TEAM.name];
  let html = `<div class="sb-row sb-info"><span>Time</span><span class="sb-stats">${fmtMatchTime(matchClock)}</span></div>`;
  const ev = nextTimelineEvent();
  if (ev) html += `<div class="sb-row sb-info"><span>Next</span><span class="sb-stats">${ev.label} ${fmtMatchTime(ev.at - matchClock)}</span></div>`;
  html += `<div class="sb-row sb-info"><span>You</span><span class="sb-stats">K ${s.kills} · F ${s.finals} · B ${s.beds}</span></div>`;
  html += `<div class="sb-row sb-info"><span>Your bed</span><span class="sb-stats" style="color:${bedBroken ? '#ff6666' : '#7fe0a0'}">${bedBroken ? 'DESTROYED' : 'OK'}</span></div>`;
  if (typeof xpSidebarHTML === 'function') html += xpSidebarHTML();
  return html;
}
/* Higher tiers spawn resources faster; the base cooldown is remembered on the
   generator so repeated events never compound the factor. */
function setGeneratorTier(type, tier) {
  const factor = tier >= 3 ? 0.55 : tier === 2 ? 0.75 : 1;
  for (const gen of generators) {
    if (gen.type !== type) continue;
    if (!gen.baseMax) gen.baseMax = gen.max;
    gen.tier = tier;
    gen.max = Math.round(gen.baseMax * factor * 100) / 100;
    gen._lastText = null;
  }
}
/* Bed Destruction: every bed still standing is removed. The host owns the
   world edits and broadcasts the same `bed` packet a player break would. */
function destroyAllBeds(reason) {
  if (NET.mode === 'client') return;
  for (const team of TEAMS) {
    if (teamBedBroken[team.name]) continue;
    teamBedBroken[team.name] = true;
    const bp = team.bedPos;
    if (bp && Number.isFinite(bp.x)) {
      const y0 = BASE_Y + 1;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy <= 1; dy++) {
        const x = bp.x + dx, y = y0 + dy, z = bp.z + dz;
        if (getBlock(x, y, z) !== team.bed) continue;
        setBlock(x, y, z, 0);
        markDirty(x, y, z);
        broadcastBlock(x, y, z, 0);
        mapProtected.delete(wk(x, y, z));
        const key = x + ',' + y + ',' + z;
        if (bedMeshes.has(key)) { scene.remove(bedMeshes.get(key)); bedMeshes.delete(key); }
      }
    }
    addEventMessage(`<b style="color:${teamHex(team.name)}">${team.name}</b>'s bed was destroyed`, '#ff6666');
    netSend({ t: 'bed', team: team.name, by: reason || 'Bed Destruction', byTeam: null });
  }
  updateStatusBar();
  updateScoreboard();
}
/* Fallback finish when the clock runs out: the team with the most living
   players wins, then most kills, then most finals. Deterministic on every
   client so the result screen agrees. */
function endMatchByRanking() {
  if (matchEvolved) return;
  const participants = TEAMS.filter(t => t.name === PLAYER_TEAM.name || remotePlayers.some(rp => rp.teamName === t.name));
  if (participants.length < 2) return;
  let best = null, bestKey = -Infinity;
  participants.forEach((team, i) => {
    const st = teamStats[team.name] || { kills: 0, finals: 0 };
    const key = teamAliveCount(team.name) * 1e7 + st.kills * 1e4 + st.finals * 1e2 - i * 1e-3;
    if (key > bestKey) { bestKey = key; best = team; }
  });
  if (!best) return;
  matchEvolved = true;
  addEventMessage(`<b>Match ended.</b> Winner: <b>${best.name}</b>`, '#88ccff');
  try { showMatchResult(best.name); } catch (e) { }
  if (NET.mode === 'host') netSend({ t: 'end', winner: best.name });
}
function runTimelineEvent(ev) {
  let color = '#ffd966';
  switch (ev.key) {
    case 'gem2': setGeneratorTier('diamond', 2); setGeneratorTier('emerald', 2); try { SFX.upgrade(); } catch (e) { } break;
    case 'gem3': setGeneratorTier('diamond', 3); setGeneratorTier('emerald', 3); try { SFX.upgrade(); } catch (e) { } break;
    case 'bedWarn': color = '#ffaa66'; try { SFX.click(); } catch (e) { } break;
    case 'bed': if (gameMode === 'bedwars') destroyAllBeds('Bed Destruction'); color = '#ff6666'; break;
    case 'sudden': color = '#ff6666'; try { SFX.click(); } catch (e) { } if (typeof spawnDragonWave === 'function') spawnDragonWave(1); break;
    case 'end': endMatchByRanking(); color = '#88ccff'; break;
  }
  addEventMessage(`<b style="color:${color}">${ev.announce}</b>`, color);
  updateScoreboard();
}
function announceEliminations() {
  for (const team of TEAMS) {
    if (!teamBedBroken[team.name] || _announcedElims.has(team.name)) continue;
    const hasMember = team.name === PLAYER_TEAM.name || remotePlayers.some(rp => rp.teamName === team.name);
    if (!hasMember || teamAliveCount(team.name) > 0) continue;
    _announcedElims.add(team.name);
    addEventMessage(`<b style="color:${teamHex(team.name)}">${team.name}</b> has been eliminated!`, '#ff8888');
  }
}
function updateMatchTimeline(dt) {
  if (!NET.started || matchStarting) {
    if (matchClock !== 0 || matchTimelineIndex !== 0) { matchClock = 0; matchTimelineIndex = 0; }
    _ownBedWasBroken = false;
    _xpMinuteMark = 0;
    _announcedElims.clear();
    return;
  }
  if (matchEvolved) return;
  matchClock += dt;
  /* Survival XP: a small trickle each full minute you stay in the match. */
  if (matchClock - _xpMinuteMark >= 60) {
    _xpMinuteMark += 60;
    if (!player.eliminated && typeof addXp === 'function') addXp(5);
  }
  for (let i = matchTimelineIndex; i < MATCH_TIMELINE.length; i++) {
    const ev = MATCH_TIMELINE[i];
    if (matchClock < ev.at) break;
    matchTimelineIndex = i + 1;
    runTimelineEvent(ev);
  }
  if (teamBedBroken[PLAYER_TEAM.name] !== _ownBedWasBroken) {
    _ownBedWasBroken = teamBedBroken[PLAYER_TEAM.name];
    if (_ownBedWasBroken) {
      addEventMessage('<b style="color:#ff5555">Your bed has been destroyed!</b>', '#ff5555');
      showMessage('YOUR BED WAS DESTROYED', '#ff5555');
    }
  }
  announceEliminations();
}
/* Hook the generator tick (runs once per frame while a match is live) and the
   round reset (existing binding, reassigned here so the original still runs). */
const _updateGeneratorsBase = updateGenerators;
updateGenerators = function (dt) {
  _updateGeneratorsBase(dt);
  updateMatchTimeline(dt);
};
const _resetRoundStateBase = resetRoundState;
resetRoundState = function () {
  _resetRoundStateBase();
  matchClock = 0; matchTimelineIndex = 0;
  _ownBedWasBroken = false; _xpMinuteMark = 0; _announcedElims.clear();
  resetMyStats();
  updateScoreboard();
};
