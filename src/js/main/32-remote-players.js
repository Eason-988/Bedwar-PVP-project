/* ============================================================================
   10. REMOTE PLAYERS  (strict interpolation, no prediction / no extrapolation)
   ========================================================================== */
const remotePlayers = [];
const SKIN_CACHE = new Map();
const REMOTE_INTERP_DELAY_BASE = 0.055;
/* A remote that has not sent a state packet for this long is not merely idle:
   idle players still broadcast a keep-alive every 750 ms. */
const REMOTE_STALL_MS = 1200;      // treat as silent -> show damage locally
const REMOTE_AFK_MS = 3000;        // flag in the nametag
function remoteStallMs(rp) {
  if (!rp || !(rp._lastRecvTime > 0)) return 0;
  return performance.now() - rp._lastRecvTime * 1000;
}
function remoteIsStalled(rp) { return NET.started && remoteStallMs(rp) > REMOTE_STALL_MS; }
function getSkinEntry(skinUrl, slimHint) {
  if (!skinUrl || !skinUrl.startsWith('data:image')) return { tex: null, slim: false };
  const cached = SKIN_CACHE.get(skinUrl);
  if (cached) { if (slimHint !== undefined && !!slimHint !== cached.slim) cached.slim = !!slimHint; return cached; }
  try {
    const tex = new THREE.TextureLoader().load(skinUrl);
    /* Same filtering as the local skin: nearest magnification for crisp
       pixels, mipmapped minification so remote players do not go flat at
       distance. */
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
    const entry = { tex, slim: !!slimHint }; SKIN_CACHE.set(skinUrl, entry); return entry;
  } catch (e) { return { tex: null, slim: false }; }
}
/* Brief red emissive tint used by both the local player and every remote/bot
   model. Only body meshes cloned by buildHumanoidModel carry _origColor, so
   held items / armour (and their shared materials) are never touched. */
function setModelHurtTint(model, amount) {
  if (!model) return;
  const a = clamp(amount, 0, 1);
  model.traverse(o => {
    if (!o.isMesh || !o.userData._origColor) return;
    const m = o.material;
    if (!m || !m.emissive) return;
    if (a > 0) m.emissive.setRGB(0.85 * a, 0.03 * a, 0.03 * a);
    else m.emissive.setRGB(0, 0, 0);
  });
}

class RemotePlayer {
  constructor(id, name, skinUrl, teamName, slim) {
    this.id = id; this.name = name || 'Player'; this.teamName = teamName || 'Red';
    const team = TEAMS.find(t => t.name === this.teamName) || TEAMS[0];
    this.team = team;
    this.pos = new THREE.Vector3(team.spawnX, BASE_Y + 2, team.spawnZ);
    this.renderPos = this.pos.clone();
    this.targetPos = this.pos.clone(); this.vel = new THREE.Vector3();
    this.targetYaw = 0; this.targetPitch = 0; this.yaw = 0; this.pitch = 0;
    this.height = 1.8; this.health = 20; this.maxHealth = 20; this.alive = true; this.respawning = false;
    this.level = 0;
    this.onGround = true; this.sneak = false;
    this.heldItemId = 'wood_sword'; this._lastHeldId = null;
    this.offhand = null; this.swordBlocking = false;
    this.miningActive = false;
    this.bowCharging = false; this.bowCharge = 0; this.bowHand = 'main';
    this.eating = false; this.eatProgress = 0; this.eatingHand = 'main';
    this.timers = { swing: 0, flash: 0 };
    this.hurtTime = 0;
    this.hurtTimer = 0;          // 0.5 s melee invulnerability / red flash
    this.armor = { helmet: null, chest: null, legs: null, boots: null };
    this._lastArmorKey = '';
    this._animSpeed = 0; this._walkPhase = Math.random() * Math.PI * 2;
    this._skinTex = null; this._skinSlim = !!slim; this._lastSkinUrl = null;
    this.model = null; this.nameTag = null; this._lastTagHp = -1; this._lastReasonText = ''; this._lastRoleText = '';
    this._optDead = false;
    this.stateBuffer = [];
    this._interpDelay = REMOTE_INTERP_DELAY_BASE;
    this._jitterEMA = 0;
    this._lastRecvTime = 0;
    this._seq = 0;
    this.buildModel(skinUrl); this.buildNametag();
  }
  buildModel(skinUrl) {
    if (this.model) scene.remove(this.model);
    let skinTex = null;
    if (skinUrl && skinUrl.startsWith('data:image')) { const entry = getSkinEntry(skinUrl, this._skinSlim); skinTex = entry.tex; this._skinSlim = entry.slim; }
    this._skinTex = skinTex;
    this.model = createPlayerModel(this.teamName, skinTex, this._skinSlim);
    scene.add(this.model);
    setModelHeldItem(this.model, this.heldItemId);
    this._lastHeldId = this.heldItemId;
    setModelOffhandItem(this.model, this.offhand);
    this.applyArmor();
  }
  buildNametag() {
    if (this.nameTag) this.nameTag.remove();
    const el = document.createElement('div'); el.className = 'ai-nametag';
    /* Until the first projection runs, keep the tag off-screen. An absolutely
       positioned element with no left/top renders at its static flow position,
       which is the bottom-left corner of the page - that is the one-frame
       corner flash seen whenever a tag is (re)built during a match. */
    el.style.display = 'none'; el.style.left = '-9999px'; el.style.top = '-9999px';
    /* Vanilla-style single line: [Team] Name | role <heart>hp ping.
       .tag-name / .tag-hp / .tag-ping are kept because other modules update
       those exact elements by class. */
    const line = document.createElement('div'); line.className = 'tag-line';
    const teamEl = document.createElement('span'); teamEl.className = 'tag-team';
    teamEl.textContent = '[' + this.teamName + ']';
    teamEl.style.color = '#' + this.team.hex.toString(16).padStart(6, '0');
    const lvlEl = document.createElement('span'); lvlEl.className = 'tag-lvl'; lvlEl.textContent = this.level > 0 ? 'Lv' + this.level : '';
    const nameEl = document.createElement('span'); nameEl.className = 'tag-name'; nameEl.textContent = this.name;
    const roleEl = document.createElement('span'); roleEl.className = 'tag-role';
    const role = this.botTalentLabel ? '| ' + String(this.botTalentLabel).toLowerCase() : '';
    roleEl.textContent = role; roleEl.style.display = role ? '' : 'none';
    this._lastRoleText = role;
    const hpRow = document.createElement('span'); hpRow.className = 'tag-hp';
    const heartEl = document.createElement('span'); heartEl.className = 'tag-heart';
    const hpVal = document.createElement('span'); hpVal.className = 'tag-hpval'; hpVal.textContent = '20';
    const pingEl = document.createElement('span'); pingEl.className = 'tag-ping'; pingEl.textContent = '-- ms';
    hpRow.appendChild(heartEl); hpRow.appendChild(hpVal); hpRow.appendChild(pingEl);
    line.appendChild(teamEl); line.appendChild(lvlEl); line.appendChild(nameEl); line.appendChild(roleEl); line.appendChild(hpRow);
    el.appendChild(line);
    document.body.appendChild(el);
    this.nameTag = el; this.nameTagTeamEl = teamEl; this.nameTagRoleEl = roleEl; this.nameTagLvlEl = lvlEl;
    this.nameTagHpEl = hpVal; this.nameTagPingEl = pingEl; this._lastTagPing = '';
  }
  setSkin(skinUrl, slim) {
    const newSlim = (slim !== undefined) ? !!slim : this._skinSlim;
    if (skinUrl === this._lastSkinUrl && newSlim === this._skinSlim) return;
    this._lastSkinUrl = skinUrl; this._skinSlim = newSlim;
    this.buildModel(skinUrl);
  }
  setTeam(teamName) {
    this.teamName = teamName;
    this.team = TEAMS.find(t => t.name === teamName) || this.team;
    this.buildModel(this._lastSkinUrl); this.buildNametag();
    if (this.health <= 0) { this.model.visible = false; this.nameTag.style.display = 'none'; }
  }
  flashHurt() { this.hurtTime = 0.4; this.hurtTimer = PVP_FEEL.hurtSeconds; }
  /* The victim's own client decides real damage, so a silent player (background
     tab, stalled link) would otherwise show a frozen health bar on everyone
     else's screen and effectively soak hits. Show the hit locally right away;
     the victim's next state packet is authoritative and overrides this guess. */
  applyOptimisticDamage(amount, canKill) {
    if (!this.alive || this.respawning || !(amount > 0)) return;
    const next = this.health - estimateRemoteDamage(this, amount);
    /* While the victim is still reporting in, leave a sliver of health so a
       slightly pessimistic estimate can never fake their death. */
    this.health = canKill ? Math.max(0, next) : Math.max(1, next);
    this._lastTagHp = -1;
    if (this.health <= 0) {
      this.alive = false;
      this._optDead = true;   // tentative: never decide the match on a guess
      this.model.visible = false;
      this.nameTag.style.display = 'none';
      addEventMessage('<b>' + this.name + '</b> was slain', '#ffaaaa');
    }
  }
  applyState(data) {
    const now = performance.now() / 1000;
    if (this._lastRecvTime > 0) {
      const dt = now - this._lastRecvTime;
      /* Idle players only broadcast a keep-alive every 750 ms; those gaps say
         nothing about jitter, so they must not inflate the interpolation delay. */
      if (dt > 0 && dt < 0.4) {
        const expected = NET_SEND_INTERVAL;
        this._jitterEMA = this._jitterEMA * 0.92 + Math.abs(dt - expected) * 0.22;
        this._interpDelay = clamp(REMOTE_INTERP_DELAY_BASE + this._jitterEMA * 1.1, REMOTE_INTERP_DELAY_BASE, 0.22);
      }
    }
    this._lastRecvTime = now;
    if (typeof data.seq === 'number') {
      if (data.seq <= this._seq) return;
      this._seq = data.seq;
    }
    if (data.p && data.p.length === 3) {
      const last = this.stateBuffer[this.stateBuffer.length - 1];
      if (last) { const dx = data.p[0] - last.p[0], dz = data.p[2] - last.p[2]; if (Math.hypot(dx, dz) > 12) { this.pos.set(data.p[0], data.p[1], data.p[2]); this.targetPos.copy(this.pos); this.stateBuffer.length = 0; } }
      else { this.pos.set(data.p[0], data.p[1], data.p[2]); this.targetPos.copy(this.pos); }
      this.stateBuffer.push({ t: now, p: [data.p[0], data.p[1], data.p[2]], ry: (data.r && data.r.length === 2) ? data.r[0] : this.targetYaw, rp: (data.r && data.r.length === 2) ? data.r[1] : this.targetPitch });
      while (this.stateBuffer.length > 60) this.stateBuffer.shift();
    }
    if (typeof data.rs === 'boolean') this.respawning = data.rs;
    if (typeof data.h === 'number') {
      const wasVisible = this.alive && !this.respawning;
      if (data.h < this.health - 0.01) this.flashHurt();
      this.health = data.h;
      /* A respawning player is still "alive" for the scoreboard/status bar,
         but their model and nametag stay hidden until they actually respawn. */
      this.alive = this.health > 0 || this.respawning;
      /* Authoritative report: any tentative local death guess is settled now. */
      this._optDead = false;
      const visible = this.health > 0 && !this.respawning;
      this.model.visible = visible;
      /* Nametag visibility has one owner (updateRemoteNametags). Forcing it
         on here made off-screen tags flash at their old screen position every
         time a state packet arrived. */
      if (!visible) this.nameTag.style.display = 'none';
      if (wasVisible && !visible) addEventMessage('<b>' + this.name + '</b> was slain', '#ffaaaa');
      this._lastTagHp = -1;
    }
    if (data.i !== undefined && data.i !== this.heldItemId) { this.heldItemId = data.i; }
    if (typeof data.sn === 'boolean') this.sneak = data.sn;
    if (typeof data.mg === 'boolean') this.miningActive = data.mg;
    if (data.sw) this.timers.swing = 0.35;
    if (data.ar) { this.armor = data.ar; }
    if (data.oh !== undefined) {
      const oh = data.oh || null;
      if (oh !== this.offhand) { this.offhand = oh; setModelOffhandItem(this.model, oh); }
    }
    if (typeof data.sb === 'boolean') this.swordBlocking = data.sb;
    if (typeof data.bw === 'number') { this.bowCharge = clamp(data.bw, 0, 1); this.bowCharging = this.bowCharge > 0; }
    if (typeof data.bh === 'string') this.bowHand = data.bh || 'main';
    if (typeof data.ea === 'number') this.eating = !!data.ea;
    if (typeof data.ep === 'number') this.eatProgress = Math.max(0, data.ep);
    if (typeof data.eh === 'string') this.eatingHand = data.eh || 'main';
    if (typeof data.xl === 'number' && data.xl !== this.level) {
      this.level = data.xl;
      if (this.nameTagLvlEl) this.nameTagLvlEl.textContent = this.level > 0 ? 'Lv' + this.level : '';
    }
  }
  updateInterpolation() {
    const buf = this.stateBuffer;
    if (buf.length === 0) return;
    const now = performance.now() / 1000;
    const tt = now - this._interpDelay;
    if (buf.length === 1) { const b = buf[0]; this.targetPos.set(b.p[0], b.p[1], b.p[2]); this.targetYaw = b.ry; this.targetPitch = b.rp; return; }
    let i = 0; while (i < buf.length - 2 && buf[i + 1].t < tt) i++;
    const a = buf[i], b = buf[i + 1];
    const span = Math.max(1e-3, b.t - a.t);
    let f = (tt - a.t) / span;
    if (f <= 0) { this.targetPos.set(a.p[0], a.p[1], a.p[2]); this.targetYaw = a.ry; this.targetPitch = a.rp; if (i > 4) buf.splice(0, i - 2); return; }
    if (f >= 1) {
      /* Just past the newest snapshot: coast for a very short, capped window
         using the last observed velocity. This removes the "freeze then snap"
         stutter jitter causes, without allowing teleport-like corrections. */
      const behind = tt - b.t;
      const span2 = Math.max(1e-3, b.t - a.t);
      const vx = (b.p[0] - a.p[0]) / span2;
      const vy = (b.p[1] - a.p[1]) / span2;
      const vz = (b.p[2] - a.p[2]) / span2;
      if (behind < 0.12 && Math.hypot(vx, vz) < 16) {
        const ext = Math.min(behind, 0.12);
        this.targetPos.set(b.p[0] + vx * ext, b.p[1] + vy * ext, b.p[2] + vz * ext);
      } else {
        this.targetPos.set(b.p[0], b.p[1], b.p[2]);
      }
      this.targetYaw = b.ry; this.targetPitch = b.rp;
      if (buf.length > 2 && tt - buf[0].t > 1.0) buf.splice(0, buf.length - 2);
      return;
    }
    this.targetPos.set(a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f, a.p[2] + (b.p[2] - a.p[2]) * f);
    let dyaw = b.ry - a.ry;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.targetYaw = a.ry + dyaw * f;
    this.targetPitch = a.rp + (b.rp - a.rp) * f;
    if (i > 4) buf.splice(0, i - 2);
  }
  applyArmor() {
    const key = (this.armor.helmet || '') + '|' + (this.armor.chest || '') + '|' + (this.armor.legs || '') + '|' + (this.armor.boots || '');
    if (key === this._lastArmorKey) return;
    this._lastArmorKey = key;
    const parts = this.model.userData.armorParts; if (!parts) return;
    const slotMap = { helmet: ['helmet'], chest: ['chest'], legs: ['waist', 'legsL', 'legsR'], boots: ['bootsL', 'bootsR'] };
    for (const slot of ['helmet', 'chest', 'legs', 'boots']) {
      const itemId = this.armor[slot];
      const def = itemId ? ITEMS[itemId] : null;
      const tierIdx = def ? (def.tier - 1) : -1;
      for (const k of slotMap[slot]) setArmorPieceTier(parts[k], tierIdx, false);
    }
  }
  refreshTeamUpgradeVisuals() {
    if (!this.model) return;
    this._lastHeldId = null;
    setModelHeldItem(this.model, this.heldItemId);
    const tu = teamUpgrades[this.teamName];
    if (tu && tu.sharpness > 0 && this.model.userData.heldItemMesh) applyGlintToMesh(this.model.userData.heldItemMesh);
  }
  dispose() { if (this.model) scene.remove(this.model); if (this.nameTag) this.nameTag.remove(); }
  update(dt) {
    this.updateInterpolation();
    const lerpK = Math.min(1, dt * 22);
    this.pos.lerp(this.targetPos, lerpK);
    let yd = this.targetYaw - this.yaw;
    while (yd > Math.PI) yd -= Math.PI * 2;
    while (yd < -Math.PI) yd += Math.PI * 2;
    this.yaw += yd * Math.min(1, dt * 18);
    this.pitch += (this.targetPitch - this.pitch) * Math.min(1, dt * 18);
    this.renderPos.copy(this.pos);
    this.updateVisual(dt);
  }
  /* Animation / material refresh shared by interpolated humans and directly
     simulated bots (BotPlayer overrides update() and skips interpolation). */
  updateVisual(dt) {
    if (this.timers.swing > 0) this.timers.swing = Math.max(0, this.timers.swing - dt);
    if (this.hurtTime > 0) this.hurtTime = Math.max(0, this.hurtTime - dt);
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    setModelHurtTint(this.model, this.hurtTimer > 0 ? this.hurtTimer / PVP_FEEL.hurtSeconds : 0);
    if (this.heldItemId !== this._lastHeldId) { this._lastHeldId = this.heldItemId; setModelHeldItem(this.model, this.heldItemId); }
    this.applyArmor();
    if (this.alive && !this.respawning && this.health > 0) {
      this.model.visible = true;
      animateModel(this.model, dt, this, false);
    }
    else { this.model.visible = false; this.nameTag.style.display = 'none'; }
  }
}
function addOrUpdateRemotePlayer(id, name, skin, teamName, slim) {
  if (!id) return null;
  if (id === NET.myId) return null;
  let rp = remotePlayers.find(r => r.id === id);
  if (!rp) {
    rp = new RemotePlayer(id, name, skin, teamName, slim);
    if (NET.inLobby) {
      const o = lobbySpawnOffset(id);
      rp.pos.set(LOBBY_SPAWN.x + o.x, LOBBY_SPAWN.y, LOBBY_SPAWN.z + o.z);
      rp.targetPos.copy(rp.pos);
      rp.stateBuffer.length = 0;
    }
    remotePlayers.push(rp);
  } else {
    rp.name = name || rp.name;
    if (skin && (skin !== rp._lastSkinUrl || (slim !== undefined && !!slim !== rp._skinSlim))) rp.setSkin(skin, slim);
    if (teamName && teamName !== rp.teamName) rp.setTeam(teamName);
    if (rp.nameTag) rp.nameTag.querySelector('.tag-name').textContent = rp.name;
  }
  return rp;
}
function removeRemotePlayer(id) { const idx = remotePlayers.findIndex(r => r.id === id); if (idx >= 0) { remotePlayers[idx].dispose(); remotePlayers.splice(idx, 1); } NET.players.delete(id); }
const _tagHead = new THREE.Vector3();
function hideNametag(rp) {
  if (rp && rp.nameTag && rp.nameTag.style.display !== 'none') rp.nameTag.style.display = 'none';
}
/* Voxel line of sight for nametags: a tag must never show through a wall. */
function tagLineOfSight(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 0.01)) return true;
  const steps = Math.min(160, Math.ceil(dist / 0.45));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(from.x + dx * t), y = Math.floor(from.y + dy * t), z = Math.floor(from.z + dz * t);
    const id = getBlock(x, y, z);
    if (!id) continue;
    const def = BLOCKS[id];
    if (!def || def.trans || def.ladder) continue;
    return false;
  }
  return true;
}
function updateRemoteNametags() {
  camera.updateMatrixWorld();
  for (const rp of remotePlayers) {
    /* Dead/respawning players have no body on screen and updateVisual() already
       hides their model. Hiding the tag here too stops the two writers from
       toggling display on alternate frames, which showed up as a flickering
       tag. */
    if (!rp.alive || rp.respawning || rp.health <= 0) { hideNametag(rp); continue; }
    /* Keep the latency label fresh even while the tag is off-screen, so it is
       correct the instant the player comes into view. A player who stops
       reporting entirely (frozen tab / dead link) is flagged instead of being
       shown a stale ping. */
    const afk = !rp.isBot && remoteStallMs(rp) > REMOTE_AFK_MS;
    const ms = (afk || rp.isBot) ? null : peerPingMs(rp.id);
    /* Bots have no round-trip time; their tag shows what they are instead so a
       player can tell at a glance which opponents are AI. */
    const pingText = rp.isBot ? 'BOT' : (afk ? 'AFK' : (ms === null ? '--' : ms) + ' ms');
    if (rp._lastTagPing !== pingText) {
      rp._lastTagPing = pingText;
      rp.nameTagPingEl.textContent = pingText;
      rp.nameTagPingEl.style.color = rp.isBot ? '#ffd966' : (afk ? '#ff9a5c' : pingColor(ms));
    }
    /* Health lives next to the ping for the same reason: a tag that pops into
       view must never carry a stale number from minutes ago. */
    const hp = Math.max(0, Math.ceil(rp.health));
    if (rp._lastTagHp !== hp) {
      rp._lastTagHp = hp;
      rp.nameTagHpEl.textContent = hp;
      const frac = rp.maxHealth > 0 ? hp / rp.maxHealth : 0;
      rp.nameTagHpEl.style.color = frac > 0.66 ? '#7dff8a' : frac > 0.33 ? '#ffd966' : '#ff6b6b';
    }
    /* Bot roles can arrive after the tag was built (the host announces the
       talent in a later packet), so refresh the label lazily too. */
    const role = rp.botTalentLabel ? '| ' + String(rp.botTalentLabel).toLowerCase() : '';
    if (rp._lastRoleText !== role && rp.nameTagRoleEl) {
      rp._lastRoleText = role;
      rp.nameTagRoleEl.textContent = role;
      rp.nameTagRoleEl.style.display = role ? '' : 'none';
    }
    _tagHead.set(rp.renderPos.x, rp.renderPos.y + rp.height + 0.25, rp.renderPos.z);
    const dist = camera.position.distanceTo(_tagHead);
    if (!(dist <= 48)) { hideNametag(rp); continue; }
    if (rp.model && !rp.model.visible) { hideNametag(rp); continue; }
    if (!tagLineOfSight(camera.position, _tagHead)) { hideNametag(rp); continue; }
    _tagHead.project(camera);
    /* project() mirrors points that are behind the camera and yields +/-Infinity
       exactly in the camera plane. Rejecting non-finite or out-of-viewport
       results is what keeps a tag from being parked at the screen corner: the
       browser ignores an invalid left/top, so the element keeps its previous
       (or initial) position instead. */
    if (!isFinite(_tagHead.x) || !isFinite(_tagHead.y) || !isFinite(_tagHead.z) ||
        _tagHead.z > 1 || _tagHead.z < -1 ||
        Math.abs(_tagHead.x) > 1 || Math.abs(_tagHead.y) > 1) { hideNametag(rp); continue; }
    rp.nameTag.style.display = 'block';
    rp.nameTag.style.left = ((_tagHead.x * 0.5 + 0.5) * innerWidth) + 'px';
    /* NDC y points up, screen y points down: the sign here must be negative or
       the tag slides opposite to the player's head when looking up/down. */
    rp.nameTag.style.top = ((-_tagHead.y * 0.5 + 0.5) * innerHeight) + 'px';
    rp.nameTag.style.opacity = clamp(1.1 - dist / 50, 0.25, 1);
  }
}

