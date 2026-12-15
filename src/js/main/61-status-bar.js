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
function updateStatusBar() {
  let html = '';
  const pvp = gameMode === 'pvp';
  for (const team of TEAMS) {
    const alive = teamAliveCount(team.name);
    const hex = '#' + team.hex.toString(16).padStart(6, '0');
    const eliminated = !pvp && alive === 0;
    const isYou = team.name === PLAYER_TEAM.name;
    const youStyle = isYou ? 'outline:1px solid rgba(255,255,255,.35);border-radius:3px;padding-left:4px;' : '';
    html += `<div class="team-row${eliminated ? ' dead' : ''}" style="${youStyle}">`;
    html += `<span class="team-dot" style="background:${hex}"></span>`;
    html += `<span style="min-width:56px">${team.name}${isYou ? ' (You)' : ''}</span>`;
    if (pvp) {
      const k = (teamStats[team.name] || { kills: 0 }).kills;
      html += `<span class="${k >= PVP_KILL_TARGET ? 'bed-ok' : ''}" style="min-width:52px">K ${k}/${PVP_KILL_TARGET}</span>`;
    } else {
      const broken = teamBedBroken[team.name];
      const bedIcon = broken ? 'X' : 'OK';
      const bedCls = broken ? 'bed-bad' : 'bed-ok';
      html += `<span class="${bedCls}">${bedIcon}</span>`;
    }
    html += `<span>(${alive})</span>`;
    html += `</div>`;
  }
  if (html === _lastStatusHTML) return;
  _lastStatusHTML = html;
  document.getElementById('statusBar').innerHTML = html;
}

