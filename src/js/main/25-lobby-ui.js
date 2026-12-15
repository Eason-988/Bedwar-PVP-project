/* ---- Lobby UI ---- */
const lobbyEl = document.getElementById('lobby');
const lobbyStatusEl = document.getElementById('lobbyStatus');
const roomCodeEl = document.getElementById('roomCodeBox');
const teamGridEl = document.getElementById('teamGrid');
const mapGridEl = document.getElementById('mapGrid');
const btnCreateRoom = document.getElementById('btnCreateRoom');
const btnJoinRoom = document.getElementById('btnJoinRoom');
const btnStartGame = document.getElementById('btnStartGame');
const btnSoloGame = document.getElementById('btnSoloGame');
const hostNameInput = document.getElementById('hostName');
const joinNameInput = document.getElementById('joinName');
const soloNameInput = document.getElementById('soloName');
const joinCodeInput = document.getElementById('joinCode');
const botCountEl = document.getElementById('botCount');
const botDiffEl = document.getElementById('botDiff');
const soloBotCountEl = document.getElementById('soloBotCount');
const soloBotDiffEl = document.getElementById('soloBotDiff');
const relaySelectEl = document.getElementById('relaySelect');
const relayCustomEl = document.getElementById('relayCustom');
const relayCustomRowEl = document.getElementById('relayCustomRow');
if (relaySelectEl && relayCustomRowEl) {
  const syncRelayRow = () => { relayCustomRowEl.style.display = relaySelectEl.value === 'custom' ? 'flex' : 'none'; };
  relaySelectEl.addEventListener('change', syncRelayRow); syncRelayRow();
}
document.querySelectorAll('#lobbyTabs .tab').forEach(tab => {
  tab.addEventListener('click', () => selectLobbyTab(tab.dataset.tab));
});
function setLobbyStatus(s) {
  if (s !== _lastLobbyStatus) { _lastLobbyStatus = s; lobbyStatusEl.textContent = s; }
  const hs = document.getElementById('lobbyHudStatus');
  if (hs && NET.inLobby) hs.textContent = s;
}
function selectLobbyTab(name) {
  document.querySelectorAll('#lobbyTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.lobby-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById('panel-' + name);
  if (panel) panel.classList.add('active');
}
/* Roster of the current room, shown under the room code. It doubles as the
   "you are in a lobby, not a new room" hint after a match ends. */
function rebuildLobbyPlayers() {
  const el = document.getElementById('lobbyPlayers');
  if (!el) return;
  const rcEl = document.getElementById('lobbyRoomCode');
  if (NET.mode === 'idle' || !NET.roomCode) { el.style.display = 'none'; el.innerHTML = ''; if (rcEl) rcEl.textContent = ''; return; }
  el.style.display = '';
  if (rcEl) rcEl.textContent = 'ROOM ' + NET.roomCode;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const entries = [];
  for (const [pid, p] of NET.players) {
    let team = p.team;
    if (!team) for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === pid) team = k;
    entries.push({ pid, name: p.name || 'Player', team, host: !!p.isHost || pid === NET.hostId || (NET.mode === 'host' && pid === NET.myId) });
  }
  entries.sort((a, b) => ((b.host ? 1 : 0) - (a.host ? 1 : 0)) || a.name.localeCompare(b.name));
  let html = '<div class="lp-title">LOBBY · ' + esc(NET.roomCode) + ' · ' + entries.length + ' PLAYER' + (entries.length === 1 ? '' : 'S') + '</div><div class="lp-list">';
  for (const e of entries) {
    const team = e.team ? TEAMS.find(t => t.name === e.team) : null;
    const hex = team ? '#' + team.hex.toString(16).padStart(6, '0') : '#5f7099';
    html += '<div class="lp-row"><span class="lp-dot" style="background:' + hex + '"></span><span class="' + (e.pid === NET.myId ? 'lp-you' : '') + '">' + esc(e.name) + '</span>' +
      (e.host ? '<span class="lp-host">HOST</span>' : '') +
      '<span class="lp-team">' + (e.team ? esc(e.team) : 'no team') + '</span></div>';
  }
  el.innerHTML = html + '</div>';
}

