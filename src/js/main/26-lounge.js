/* ============================================================================
   PHYSICAL LOBBY (VOXEL LOUNGE)
   ----------------------------------------------------------------------------
   Hosts and guests walk around the same lounge while waiting. The Match
   Master NPC owns mode/map/bot setup and the start button; a team grid in its
   panel covers team picks. The actual match world is only built when the host
   starts, and everyone drops into the same 10 s sky cage first.
   ========================================================================== */
const LOBBY_SPAWN = { x: 0, y: BASE_Y, z: 14 };
const LOBBY_CENTER = { x: 0, z: 0 };
let lobbyNpc = null;
let lobbyNpcTagEl = null;
let matchConfigOpen = false;
const _npcTagPos = new THREE.Vector3();

function lobbyFill(x0, y0, z0, x1, y1, z1, id) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) setBlock(x, y, z, id);
}
function buildLobbyWorld() {
  clearWorld();
  _protectingMap = true;
  resetWorldRng();
  const Y = BASE_Y - 1;
  /* Floor + outer walls with a wide entrance on the spawn side. */
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) {
    const edge = Math.abs(x) === 30 || Math.abs(z) === 30;
    const pattern = (((x >> 2) + (z >> 2)) & 1) === 0;
    setBlock(x, Y, z, edge ? 38 : (pattern ? 40 : 38));
    setBlock(x, Y - 1, z, 3);
    if (!edge) continue;
    const entrance = z === 30 && Math.abs(x) <= 3;
    if (entrance) continue;
    for (let y = BASE_Y; y <= BASE_Y + 6; y++) {
      const window = (y === BASE_Y + 2 || y === BASE_Y + 3) && (Math.abs(x) % 6 < 2 || Math.abs(z) % 6 < 2);
      setBlock(x, y, z, window ? 43 : 38);
    }
  }
  /* Entrance arch and pillars. */
  lobbyFill(-4, BASE_Y, 30, -4, BASE_Y + 5, 30, 42); lobbyFill(4, BASE_Y, 30, 4, BASE_Y + 5, 30, 42);
  lobbyFill(-4, BASE_Y + 5, 30, 4, BASE_Y + 5, 30, 42);
  /* Small porch outside the entrance so nobody walks off the edge. */
  for (let z = 31; z <= 34; z++) for (let x = -5; x <= 5; x++) { setBlock(x, Y, z, 38); setBlock(x, Y - 1, z, 3); }
  lobbyFill(-5, BASE_Y, 34, 5, BASE_Y + 3, 34, 42);
  lobbyFill(-5, BASE_Y, 31, -5, BASE_Y + 1, 34, 42);
  lobbyFill(5, BASE_Y, 31, 5, BASE_Y + 1, 34, 42);
  /* Porch lantern posts. */
  for (const px of [-4, 4]) { lobbyFill(px, BASE_Y, 32, px, BASE_Y + 1, 32, 46); setBlock(px, BASE_Y + 2, 32, 54); }
  /* Pillars around the hall: team-coloured bands and lantern caps. */
  let pillarIdx = 0;
  for (let x = -20; x <= 20; x += 10) for (let z = -20; z <= 20; z += 10) {
    /* Keep the central hall open: pillars only around the perimeter ring. */
    if (Math.abs(x) <= 10 && Math.abs(z) <= 10) continue;
    lobbyFill(x, BASE_Y, z, x, BASE_Y + 6, z, 42);
    const team = TEAMS[pillarIdx++ % TEAMS.length];
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) setBlock(x + ox, BASE_Y + 4, z + oz, team.wool);
    setBlock(x, BASE_Y + 6, z, 54);
  }
  /* Wall sconces on the inner faces. */
  for (let p = -24; p <= 24; p += 12) {
    setBlock(p, BASE_Y + 3, 29, 54); setBlock(p, BASE_Y + 3, -29, 54);
    setBlock(29, BASE_Y + 3, p, 54); setBlock(-29, BASE_Y + 3, p, 54);
  }
  /* Entrance arch lanterns. */
  setBlock(-4, BASE_Y + 4, 30, 54); setBlock(4, BASE_Y + 4, 30, 54);
  /* Central carpet path from the entrance to the stage (both sides of the fountain). */
  for (let z = 6; z <= 27; z++) for (let x = -2; x <= 2; x++) setBlock(x, Y, z, x === 0 ? 20 : 10);
  for (let z = -11; z <= -5; z++) for (let x = -2; x <= 2; x++) setBlock(x, Y, z, x === 0 ? 20 : 10);
  /* Stage for the Match Master: purpur dais, quartz rim, arcane backdrop. */
  lobbyFill(-9, BASE_Y, -18, 9, BASE_Y, -12, 53);
  lobbyFill(-9, BASE_Y, -18, 9, BASE_Y, -18, 49);
  lobbyFill(-9, BASE_Y, -12, 9, BASE_Y, -12, 49);
  lobbyFill(-9, BASE_Y, -18, -9, BASE_Y, -12, 49);
  lobbyFill(9, BASE_Y, -18, 9, BASE_Y, -12, 49);
  for (const px of [-8, 8]) for (const pz of [-17, -13]) {
    lobbyFill(px, BASE_Y + 1, pz, px, BASE_Y + 3, pz, 49);
    setBlock(px, BASE_Y + 4, pz, 54);
  }
  lobbyFill(-6, BASE_Y + 1, -18, 6, BASE_Y + 4, -18, 53);
  lobbyFill(-6, BASE_Y + 5, -18, 6, BASE_Y + 5, -18, 57);
  lobbyFill(-7, BASE_Y + 1, -18, -7, BASE_Y + 5, -18, 53);
  lobbyFill(7, BASE_Y + 1, -18, 7, BASE_Y + 5, -18, 53);
  for (const bx of [-5, -2, 2, 5]) lobbyFill(bx, BASE_Y + 1, -18, bx, BASE_Y + 4, -18, 57);
  setBlock(0, BASE_Y + 2, -18, 20); setBlock(0, BASE_Y + 3, -18, 52); setBlock(0, BASE_Y + 4, -18, 20);
  /* Magic circle inlaid under the wizard. */
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    const d = Math.hypot(dx, dz);
    if (d > 3.2) continue;
    setBlock(dx, BASE_Y, -15 + dz, d > 2.3 ? 57 : (d > 1.2 ? 53 : 49));
  }
  /* Four team alcoves with a team totem in the middle. */
  const alcoves = [[-24, -24], [24, -24], [-24, 24], [24, 24]];
  TEAMS.forEach((team, i) => {
    const [ax, az] = alcoves[i % 4];
    lobbyFill(ax - 3, Y, az - 3, ax + 3, Y, az + 3, team.wool);
    lobbyFill(ax - 3, BASE_Y, az - 3, ax - 3, BASE_Y + 3, az - 3, 42);
    lobbyFill(ax + 3, BASE_Y, az - 3, ax + 3, BASE_Y + 3, az - 3, 42);
    lobbyFill(ax - 3, BASE_Y, az + 3, ax + 3, BASE_Y + 3, az + 3, team.wool);
    lobbyFill(ax - 3, BASE_Y + 4, az - 3, ax + 3, BASE_Y + 4, az - 3, team.wool);
    setBlock(ax, BASE_Y, az, 49);
    setBlock(ax, BASE_Y + 1, az, team.wool);
    setBlock(ax, BASE_Y + 2, az, 20);
    setBlock(ax, BASE_Y + 3, az, 54);
  });
  /* Fountain: prismarine basin, sea-lantern ring, quartz spout. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    const d = Math.hypot(dx, dz);
    if (d > 4.4) continue;
    if (d > 3.2) setBlock(dx, Y, dz, 48);
    else if (d > 2.2) setBlock(dx, Y, dz, (dx === 0 || dz === 0) && Math.abs(dx + dz) === 3 ? 54 : 43);
    else setBlock(dx, Y, dz, 22);
  }
  setBlock(0, BASE_Y, 0, 48);
  lobbyFill(0, BASE_Y + 1, 0, 0, BASE_Y + 2, 0, 49);
  setBlock(0, BASE_Y + 3, 0, 54);
  for (const [px, pz] of [[-5, -5], [-5, 5], [5, -5], [5, 5]]) {
    lobbyFill(px, BASE_Y, pz, px, BASE_Y + 1, pz, 46);
    setBlock(px, BASE_Y + 2, pz, 54);
  }
  /* Pergola walks over the plaza. */
  for (let z = -10; z <= 20; z += 10) {
    for (let x = -6; x <= 6; x++) setBlock(x, BASE_Y + 6, z, 41);
    setBlock(-6, BASE_Y + 6, z, 51); setBlock(6, BASE_Y + 6, z, 51);
    for (const px of [-6, 6]) lobbyFill(px, BASE_Y, z, px, BASE_Y + 5, z, 41);
  }
  /* Couches around the fire pit. */
  function couch(cx, cz, alongX, wool) {
    lobbyFill(cx, BASE_Y, cz, cx + (alongX ? 3 : 0), BASE_Y, cz + (alongX ? 0 : 3), 41);
    lobbyFill(cx, BASE_Y + 1, cz + (alongX ? 1 : 0), cx + (alongX ? 3 : 0), BASE_Y + 1, cz + (alongX ? 1 : 3), wool);
  }
  couch(-13, 4, true, 9); couch(-13, -7, true, 11);
  couch(10, 4, true, 12); couch(10, -7, true, 13);
  /* Trees in the corners (oak near the lounge, dark jungle by the parkour). */
  makeTree(-25, BASE_Y, 16, { height: 4, heightVar: 1, spread: 2, logId: 6, leafId: 8 });
  makeTree(25, BASE_Y, 12, { height: 4, heightVar: 1, spread: 2, logId: 6, leafId: 8 });
  makeTree(25, BASE_Y, -16, { height: 4, heightVar: 1, spread: 2, logId: 6, leafId: 8 });
  makeTree(-25, BASE_Y, -16, { height: 5, heightVar: 1, spread: 2, logId: 46, leafId: 36 });
  /* Fireplace on the east wall with a chimney and a hearth rug. */
  lobbyFill(29, BASE_Y, 16, 29, BASE_Y + 1, 20, 50);
  lobbyFill(29, BASE_Y, 17, 29, BASE_Y + 1, 19, 55);
  setBlock(29, BASE_Y, 18, 51);
  lobbyFill(29, BASE_Y + 2, 15, 29, BASE_Y + 2, 21, 41);
  lobbyFill(29, BASE_Y + 3, 18, 29, BASE_Y + 7, 18, 50);
  lobbyFill(28, Y, 16, 28, Y, 20, 50);
  lobbyFill(26, Y, 17, 27, Y, 19, 9);
  /* Reading corner along the north wall. */
  for (let x = 10; x <= 18; x++) { setBlock(x, BASE_Y, -29, 56); setBlock(x, BASE_Y + 1, -29, 56); }
  setBlock(14, BASE_Y + 2, -29, 54);
  lobbyFill(12, BASE_Y, -27, 16, BASE_Y, -27, 41);
  setBlock(14, BASE_Y + 1, -27, 54);
  lobbyFill(12, Y, -26, 16, Y, -26, 10);
  /* Trophy podium east of the stage. */
  [[12, 23], [14, 22], [16, 20]].forEach(([tx, gem]) => {
    lobbyFill(tx, BASE_Y, -16, tx, BASE_Y + 1, -16, 49);
    setBlock(tx, BASE_Y + 2, -16, gem);
    setBlock(tx, BASE_Y + 3, -16, 54);
  });
  /* Entrance planters. */
  for (const px of [-8, 6]) {
    for (let dx = 0; dx <= 2; dx++) for (let dz = 0; dz <= 2; dz++) {
      const edge = dx !== 1 || dz !== 1;
      setBlock(px + dx, BASE_Y, 26 + dz, edge ? 49 : 1);
    }
    setBlock(px + 1, BASE_Y + 1, 27, 36); setBlock(px + 1, BASE_Y + 2, 27, 36);
  }
  /* Parkour on the west side: [x, z, level, size, block]. It starts flush with
     the floor and every jump climbs at most one block; the early pads are wide
     and gap-free, then gaps, sprint jumps and 1x1 pads raise the difficulty.
     A ladder wall at the end climbs to the finish dais. */
  const course = [
    /* Warm-up: wide pads, no gaps, one block up each. */
    [-29, 8, 0, 2, 40], [-29, 6, 1, 2, 40], [-29, 4, 2, 2, 25], [-29, 2, 3, 2, 25],
    /* First real gaps. */
    [-26, 2, 4, 2, 49], [-26, -1, 5, 2, 49], [-26, -4, 6, 2, 49], [-26, -7, 7, 2, 49],
    /* Flat sprint jump across two empty blocks. */
    [-22, -7, 7, 2, 48],
    /* Narrow pads, one block up with a one block gap. */
    [-22, -4, 8, 1, 20], [-22, -2, 9, 1, 20], [-22, 0, 10, 1, 20],
    /* Sprint gap on diamond, then the ladder landing. */
    [-22, 3, 10, 1, 22], [-23, 5, 10, 2, 22]
  ];
  course.forEach(([x, z, lvl, size, id]) => {
    const y = BASE_Y + lvl;
    for (let dx = 0; dx < size; dx++) for (let dz = 0; dz < size; dz++) setBlock(x + dx, y, z + dz, id);
  });
  /* Ladder wall up to the finish dais. */
  lobbyFill(-25, BASE_Y + 10, 5, -25, BASE_Y + 14, 6, 48);
  lobbyFill(-24, BASE_Y + 10, 5, -24, BASE_Y + 14, 5, 28);
  /* Finish dais at level 13 with a beacon pillar. */
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    setBlock(-22 + dx, BASE_Y + 13, 5 + dz, (dx === 0 && dz === 0) ? 49 : (Math.abs(dx) === 1 && Math.abs(dz) === 1 ? 54 : 40));
  }
  setBlock(-22, BASE_Y + 14, 5, 20);
  setBlock(-22, BASE_Y + 15, 5, 51);
  setBlock(-22, BASE_Y + 16, 5, 23);
  for (let cx = -3; cx <= 2; cx++) for (let cz = -3; cz <= 2; cz++) buildChunk(cx, cz);
  _protectingMap = false;
  processDirty(1600);
  buildLobbyNpc();
}
function disposeLobbyNpc() {
  if (lobbyNpc && lobbyNpc.model) { scene.remove(lobbyNpc.model); try { disposeModel(lobbyNpc.model); } catch (e) { } }
  lobbyNpc = null;
  if (lobbyNpcTagEl && lobbyNpcTagEl.parentNode) lobbyNpcTagEl.parentNode.removeChild(lobbyNpcTagEl);
  lobbyNpcTagEl = null;
}
let _wizGemMat = null, _wizEyeMat = null;
function wizardGemMaterial() {
  if (!_wizGemMat) _wizGemMat = new THREE.MeshStandardMaterial({ color: 0x8ff8ea, emissive: 0x2ad8c0, emissiveIntensity: 1.2, roughness: 0.25 });
  return _wizGemMat;
}
function wizardEyeMaterial() {
  if (!_wizEyeMat) _wizEyeMat = new THREE.MeshStandardMaterial({ color: 0x140a1e, roughness: 0.5 });
  return _wizEyeMat;
}
function buildLobbyNpc() {
  disposeLobbyNpc();
  const g = new THREE.Group();
  const ROBE = 0x4a2470, ROBE_DK = 0x341a52, HAT = 0x3a1266, TRIM = 0xffd966,
        SKIN = 0x9a7a4a, BEARD = 0xdcdce8, WOOD = 0x5a4022;
  const part = (w, h, d, col, x, y, z) => { const m = makeBox(w, h, d, col); m.position.set(x, y, z); g.add(m); return m; };
  /* Layered robe: flared hem, waist, chest and a golden belt. */
  part(0.84, 0.30, 0.62, ROBE_DK, 0, 0.15, 0);
  part(0.70, 0.30, 0.52, ROBE, 0, 0.42, 0);
  part(0.74, 0.06, 0.56, TRIM, 0, 0.32, 0);
  part(0.56, 0.50, 0.42, ROBE, 0, 0.80, 0);
  part(0.60, 0.10, 0.46, ROBE_DK, 0, 0.68, 0);
  part(0.14, 0.12, 0.05, TRIM, 0, 0.68, 0.235);
  /* Shoulder mantle and collar. */
  part(0.74, 0.14, 0.52, ROBE_DK, 0, 1.10, 0);
  part(0.56, 0.05, 0.44, TRIM, 0, 1.025, 0);
  part(0.30, 0.10, 0.30, ROBE_DK, 0, 1.20, 0);
  /* Head, face and a long silver beard. */
  part(0.42, 0.42, 0.42, SKIN, 0, 1.45, 0);
  part(0.08, 0.10, 0.08, SKIN, 0, 1.42, 0.24);
  for (const ex of [-0.10, 0.10]) {
    const eye = makeBox(0.07, 0.07, 0.03, 0x140a1e); eye.position.set(ex, 1.52, 0.215); eye.material = wizardEyeMaterial(); g.add(eye);
    part(0.10, 0.03, 0.03, BEARD, ex, 1.575, 0.215);
  }
  part(0.28, 0.05, 0.06, BEARD, 0, 1.36, 0.22);
  part(0.30, 0.26, 0.10, BEARD, 0, 1.16, 0.20);
  part(0.16, 0.16, 0.08, BEARD, 0, 0.98, 0.18);
  /* Pointed hat: brim, gold band, tapered cone with a bent tip and a star. */
  part(0.74, 0.07, 0.74, HAT, 0, 1.70, 0);
  part(0.52, 0.09, 0.52, TRIM, 0, 1.78, 0);
  part(0.46, 0.24, 0.46, HAT, 0, 1.94, 0);
  part(0.34, 0.22, 0.34, HAT, 0, 2.16, 0);
  part(0.22, 0.18, 0.22, HAT, 0, 2.35, 0);
  const hatTip = part(0.11, 0.14, 0.11, 0x5a2a8a, 0.07, 2.50, 0.03);
  part(0.09, 0.09, 0.03, TRIM, 0.09, 2.02, 0.24);
  /* Sleeves, cuffs and hands. */
  part(0.16, 0.50, 0.16, ROBE, -0.38, 0.88, 0);
  part(0.18, 0.06, 0.18, TRIM, -0.38, 0.64, 0);
  part(0.13, 0.13, 0.13, SKIN, -0.38, 0.56, 0.02);
  part(0.16, 0.46, 0.16, ROBE, 0.38, 0.92, 0.04);
  part(0.18, 0.06, 0.18, TRIM, 0.38, 0.70, 0.06);
  part(0.13, 0.13, 0.13, SKIN, 0.40, 0.62, 0.10);
  /* Cape behind the robe. */
  part(0.54, 0.80, 0.08, ROBE_DK, 0, 0.85, -0.27);
  /* Staff with a floating crystal and two orbiting shards. */
  part(0.055, 1.55, 0.055, WOOD, 0.52, 0.775, 0.14);
  part(0.10, 0.09, 0.10, 0x3e2a16, 0.52, 1.50, 0.14);
  part(0.15, 0.05, 0.15, TRIM, 0.52, 1.57, 0.14);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), wizardGemMaterial());
  gem.position.set(0.52, 1.72, 0.14); g.add(gem);
  const orbs = [];
  for (let i = 0; i < 2; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), wizardGemMaterial()); g.add(o); orbs.push(o); }
  g.userData.wizard = { gem, orbs, hatTip };
  g.position.set(0, BASE_Y + 1, -15);
  scene.add(g);
  lobbyNpc = {
    id: 'lobby_npc', name: 'Match Master', teamName: null, isLobbyNpc: true,
    alive: true, health: 20, maxHealth: 20, height: 2.4,
    pos: new THREE.Vector3(0, BASE_Y + 1, -15),
    model: g, heldItemId: null, offhand: null, sneak: false, yaw: 0, pitch: 0
  };
  lobbyNpc.renderPos = lobbyNpc.pos;
  lobbyNpcTagEl = document.createElement('div');
  lobbyNpcTagEl.className = 'ai-nametag lobby-npc-tag';
  lobbyNpcTagEl.style.left = '-9999px'; lobbyNpcTagEl.style.top = '-9999px'; lobbyNpcTagEl.style.display = 'none';
  lobbyNpcTagEl.innerHTML = '<span class="tag-name" style="color:#ffd966">MATCH MASTER</span><span class="tag-reason">' +
    (isTouchMode() ? 'Tap to configure' : 'Right-click to configure') + '</span>';
  /* Touch players have no right mouse button: tapping the tag opens the panel.
     The tag is only created in the lounge, so it can never fire in a match. */
  lobbyNpcTagEl.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (!NET.inLobby || matchConfigOpen) return;
    openMatchConfig();
  });
  document.body.appendChild(lobbyNpcTagEl);
}
/* Idle animation for the Match Master: a slow bob, a spinning crystal and
   two shards orbiting the staff. Runs from updateLobbyNpcTag each frame. */
function updateLobbyNpcIdle(nowMs) {
  const npc = lobbyNpc, w = npc && npc.model && npc.model.userData.wizard;
  if (!w) return;
  const t = nowMs * 0.001;
  npc.model.position.y = npc.pos.y + Math.sin(t * 1.4) * 0.035;
  w.gem.rotation.y = t * 1.7;
  w.gem.rotation.x = Math.sin(t * 0.9) * 0.35;
  for (let i = 0; i < w.orbs.length; i++) {
    const o = w.orbs[i], a = t * (0.7 + i * 0.35) + i * 2.4;
    o.position.set(0.52 + Math.cos(a) * 0.32, 1.72 + Math.sin(t * 1.3 + i * 2) * 0.16, 0.14 + Math.sin(a) * 0.32);
    o.rotation.y = -a * 2;
  }
  w.hatTip.rotation.z = Math.sin(t * 0.8) * 0.06;
}
function updateLobbyNpcTag() {
  updateLobbyNpcIdle(performance.now());
  if (!lobbyNpcTagEl || !lobbyNpc || !NET.inLobby || matchConfigOpen) { if (lobbyNpcTagEl) lobbyNpcTagEl.style.display = 'none'; return; }
  _npcTagPos.set(lobbyNpc.pos.x, lobbyNpc.pos.y + 3.0, lobbyNpc.pos.z);
  const dist = camera.position.distanceTo(_npcTagPos);
  if (dist > 44) { lobbyNpcTagEl.style.display = 'none'; return; }
  _npcTagPos.project(camera);
  if (!isFinite(_npcTagPos.x) || !isFinite(_npcTagPos.y) || !isFinite(_npcTagPos.z) ||
      _npcTagPos.z > 1 || _npcTagPos.z < -1 || Math.abs(_npcTagPos.x) > 1 || Math.abs(_npcTagPos.y) > 1) {
    lobbyNpcTagEl.style.display = 'none'; return;
  }
  lobbyNpcTagEl.style.display = 'block';
  lobbyNpcTagEl.style.left = ((_npcTagPos.x * 0.5 + 0.5) * innerWidth) + 'px';
  lobbyNpcTagEl.style.top = ((-_npcTagPos.y * 0.5 + 0.5) * innerHeight) + 'px';
}
function lobbySpawnOffset(id) {
  let h = 0; const s = String(id || 'x');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  const ang = (Math.abs(h) % 16) / 16 * Math.PI * 2;
  const ring = 1.6 + (Math.abs(h >> 4) % 3) * 1.5;
  return { x: Math.cos(ang) * ring, z: Math.sin(ang) * ring };
}
function positionLobbyRemotes() {
  for (const rp of remotePlayers) {
    if (!rp || rp.isBot) continue;
    const o = lobbySpawnOffset(rp.id);
    rp.pos.set(LOBBY_SPAWN.x + o.x, LOBBY_SPAWN.y, LOBBY_SPAWN.z + o.z);
    rp.targetPos.copy(rp.pos);
    if (rp.stateBuffer) rp.stateBuffer.length = 0;
    rp.alive = true; rp.health = Math.max(1, rp.health || 20); rp.respawning = false;
  }
}
function updateLobbyHud() {
  if (!NET.inLobby) return;
  const room = document.getElementById('lobbyHudRoom');
  if (room) room.textContent = NET.roomCode ? ('ROOM ' + NET.roomCode + ' · ' + NET.players.size + ' PLAYER' + (NET.players.size === 1 ? '' : 'S')) : '';
  const sub = document.getElementById('lobbyHudSub');
  if (sub) {
    const modeName = gameMode === 'pvp' ? 'PvP Arena' : (MAP_OPTIONS.find(m => m.key === currentMapKey)?.name || currentMapKey);
    sub.textContent = isTouchMode()
      ? 'Match: ' + modeName + ' · Tap the Match Master or its tag to change it · stick to move · T to chat'
      : 'Match: ' + modeName + ' · Right-click the Match Master to change it · WASD to explore · LMB/RMB swing & use · F5 view · F off-hand · T to chat';
  }
}
/* ---- Lounge menu (touch) --------------------------------------------------
   On phones the full #lobby overlay is the only place with the room roster and
   settings, but once the lounge is entered it is hidden. MENU reopens it and a
   floating back button returns to the lounge without leaving the room. */
let lobbyBackBtnEl = null;
function setLobbyMenuOpen(open) {
  if (!lobbyEl) return;
  if (open && NET.inLobby) {
    cancelTouchMove();
    lobbyEl.classList.remove('hidden');
    if (!lobbyBackBtnEl) {
      lobbyBackBtnEl = document.createElement('button');
      lobbyBackBtnEl.id = 'lobbyBackBtn';
      lobbyBackBtnEl.type = 'button';
      lobbyBackBtnEl.textContent = 'BACK TO LOUNGE';
      lobbyBackBtnEl.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setLobbyMenuOpen(false); });
      lobbyEl.appendChild(lobbyBackBtnEl);
    }
    lobbyBackBtnEl.style.display = 'block';
    rebuildLobbyPlayers();
    try { rebuildTeamButtons(); rebuildMapButtons(); updateModeUi(); updateNetBadge(); } catch (e) { }
  } else {
    lobbyEl.classList.add('hidden');
    if (lobbyBackBtnEl) lobbyBackBtnEl.style.display = 'none';
  }
}
document.getElementById('lobbyMenuBtn')?.addEventListener('click', () => { if (NET.inLobby) setLobbyMenuOpen(true); });
function enterPhysicalLobby() {
  if (NET.mode === 'idle' || NET.started) return;
  if (NET.inLobby) { updateLobbyHud(); return; }
  NET.inLobby = true;
  document.body.classList.add('in-lobby');
  lobbyEl.classList.add('hidden');
  const hud = document.getElementById('lobbyHud'); if (hud) hud.classList.add('show');
  try { endSpectatorKit(false); } catch (e) { }
  if (player.spectator) { try { exitSpectator(); } catch (e) { } }
  player.eliminated = false; player.spectator = false; player.respawning = false; player.respawnCooldown = 0;
  resetLocalPlayerForMatch();
  /* A basic lounge kit: the same swing / block / off-hand controls as a
     match need something in hand to show the held-item animation. */
  inv[0] = { id: 'wood_sword', count: 1 };
  selectedSlot = 0;
  updateUI();
  hideMatchOverlay();
  document.getElementById('deadOverlay').classList.remove('show');
  document.getElementById('respawnOverlay').classList.remove('show');
  const ht = document.getElementById('hintTitle'), hs = document.getElementById('hintSub');
  if (ht) ht.textContent = 'VOXEL LOUNGE';
  if (hs) hs.textContent = 'Click to look around · WASD to walk · F5 view · LMB/RMB swing & use · right-click the Match Master';
  buildLobbyWorld();
  player.pos.set(LOBBY_SPAWN.x, LOBBY_SPAWN.y, LOBBY_SPAWN.z);
  player.yaw = 0; player.pitch = 0;
  player.vel.set(0, 0, 0); player.knockbackTime = 0; maxFallY = player.pos.y;
  rebuildRemotePlayersFromRoster();
  positionLobbyRemotes();
  updateLobbyHud();
  updateInstructionVisibility();
  requestGamePointerLock();
  if (NET.mode === 'host') publishLobbyState();
  setLobbyStatus('In the lounge · Room ' + (NET.roomCode || '') + '.');
}
function leaveLobbyPresentation() {
  NET.inLobby = false;
  document.body.classList.remove('in-lobby');
  /* Always hide the menu overlay: a match can also be started straight from
     the menu (solo / host panel), where no physical lounge was entered first. */
  if (typeof lobbyEl !== 'undefined' && lobbyEl) lobbyEl.classList.add('hidden');
  if (lobbyBackBtnEl) lobbyBackBtnEl.style.display = 'none';
  const hud = document.getElementById('lobbyHud'); if (hud) hud.classList.remove('show');
  closeMatchConfig(true);
  disposeLobbyNpc();
}
function leaveLobby() {
  if (NET.mode === 'idle') return;
  const wasHost = NET.mode === 'host';
  const wasSolo = NET.solo;
  teardownRelay(true);
  resetNetSession();
  NET.mode = 'idle'; NET.roomCode = null; NET.myId = null; NET.hostId = null;
  leaveLobbyPresentation();
  clearWorld(); buildInitialWorld();
  player.pos.set(PLAYER_TEAM.spawnX, BASE_Y + 2, PLAYER_TEAM.spawnZ);
  player.vel.set(0, 0, 0); maxFallY = player.pos.y;
  lobbyEl.classList.remove('hidden');
  selectLobbyTab(wasSolo ? 'solo' : 'host');
  rebuildTeamButtons(); rebuildMapButtons(); updateModeUi();
  updateNetBadge();
  setLobbyStatus(wasHost ? 'Room closed. Create or join another room.' : 'Left the room.');
  updateInstructionVisibility();
}

