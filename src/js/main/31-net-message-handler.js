/* ---- Game message handler ---- */
function handleNetData(data, fromId) {
  if (!data || !data.t) return;
  if (data._m) {
    if (seenMsg.has(data._m)) return;
    seenMsg.add(data._m); seenOrder.push(data._m);
    if (seenOrder.length > 800) { const old = seenOrder.shift(); seenMsg.delete(old); }
  }
  const src = data._from || data.from || fromId;
  if (src && NET.myId && src === NET.myId && data.t !== 'pi') return;   // own broadcast echoed by the broker
  switch (data.t) {
    case 'pi': {
      handlePingRequest(data, src);
      break;
    }
    case 'po': {
      finalizePing(data.n, performance.now());
      break;
    }
    case 'rtc': {
      handleRtcSignal(data, src);
      break;
    }
    case 'who': {
      /* a peer just (re)connected: re-publish our retained state for it */
      setTimeout(() => {
        publishPresence();
        publishMySkin();
        if (NET.mode === 'host') publishLobbyState();
      }, 20 + Math.random() * 220);
      if (NET.mode === 'host' && NET.started) sendWorldDiffTo(src);
      break;
    }
    case 'team-pick': {
      if (NET.mode !== 'host') break;
      const tid = data.id || src;
      const name = data.team;
      if (!TEAMS.some(t => t.name === name)) break;
      const cur = NET.teamsTaken[name];
      if (cur && cur !== tid) { netSendTo(tid, { t: 'team-reject', team: name }); break; }
      for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === tid) NET.teamsTaken[k] = null;
      NET.teamsTaken[name] = tid;
      const p = NET.players.get(tid); if (p) p.team = name;
      netSend({ t: 'team-set', id: tid, team: name, teams: NET.teamsTaken });
      publishLobbyState();
      rebuildTeamButtons(); checkStartReady();
      break;
    }
    case 'team-set': {
      NET.teamsTaken = data.teams || NET.teamsTaken;
      const p = NET.players.get(data.id); if (p) p.team = data.team;
      if (data.id === NET.myId) {
        if (NET.localTeamName !== data.team) {
          NET.localTeamName = data.team;
          PLAYER_TEAM = TEAMS.find(t => t.name === data.team) || PLAYER_TEAM;
          if (NET.started) { rebuildShopForTeam(); rebuildLocalPlayerModel(); }
        }
      } else {
        const rp = remotePlayers.find(r => r.id === data.id);
        if (rp && data.team && rp.teamName !== data.team) rp.setTeam(data.team);
      }
      rebuildTeamButtons();
      break;
    }
    case 'team-reject': { setLobbyStatus('Team ' + data.team + ' is already taken.'); break; }
    case 'start': {
      if (NET.mode !== 'client' || _countdownRunning) break;
      const ms = data.ms || 0;
      if (ms && ms <= (NET.matchSerial || 0)) break;
      if (ms) NET.matchSerial = ms;
      NET.awaitingNextMatch = false;
      startClientGame(data.seed, data.map, data.mode, data.cdEnd);
      break;
    }
    case 'end': {
      if (matchEvolved || !NET.started || !data || !data.winner) break;
      matchEvolved = true;
      addEventMessage(`<b>Match ended.</b> Winner: <b>${data.winner}</b>`, '#88ccff');
      try { showMatchResult(data.winner); } catch (e) { }
      break;
    }
    case 'lobby-return': {
      /* Host closed the match: everyone goes back to the same room lobby. */
      returnToLobby({ remote: true });
      break;
    }
    case 'st': {
      const pid = data.id;
      if (!pid || pid === NET.myId) break;
      let rp = remotePlayers.find(r => r.id === pid);
      if (!rp) {
        const p = NET.players.get(pid);
        if (p) rp = addOrUpdateRemotePlayer(pid, p.name, p.skin, p.team, p.slim);
        /* The state keyframe also carries identity. If the roster entry was
           lost (missed retained presence, relay reconnect, LWT race) the player
           used to stay invisible forever while their block edits still applied,
           because model creation depended on the roster alone. */
        if (!rp && data.n) rp = addOrUpdateRemotePlayer(pid, data.n, null, data.tm || null, false);
        if (rp && data.bt) { rp.isBot = true; rp.botTalentLabel = 'Bot'; }
        /* Last resort: an unnamed peer still gets a body (renamed as soon as
           their presence or next keyframe arrives) instead of no model at all. */
        if (!rp && !data.bt) rp = addOrUpdateRemotePlayer(pid, 'Player', null, data.tm || null, false);
        if (rp && !data.bt && !NET.players.has(pid)) {
          NET.players.set(pid, { name: rp.name, skin: null, slim: false, team: data.tm || null, isHost: false });
          if (NET.mode === 'host') publishLobbyStateSoon();
        }
      }
      if (rp) {
        if (data.bt) rp.isBot = true;
        if (data.bt && data.tl) rp.botTalentLabel = data.tl;
        /* Reconcile name/team from the packet, not only from presence. */
        if (data.n && !rp.isBot && rp.name !== data.n) {
          rp.name = data.n;
          if (rp.nameTag) rp.nameTag.querySelector('.tag-name').textContent = rp.name;
        }
        if (data.tm && rp.teamName !== data.tm) rp.setTeam(data.tm);
        rp.applyState(data);
      }
      break;
    }
    case 'blk': {
      if (Array.isArray(data.b)) {
        for (const e of data.b) if (e && e.length === 4) applyRemoteBlock(e[0], e[1], e[2], e[3]);
        processDirty(24);
      } else {
        applyRemoteBlock(data.x, data.y, data.z, data.id);
        processDirty(8);
      }
      break;
    }
    case 'wdiff': {
      if (!Array.isArray(data.b)) break;
      for (const e of data.b) if (e && e.length === 4) applyRemoteBlock(e[0], e[1], e[2], e[3]);
      processDirty(24);
      break;
    }
    case 'chest': {
      applyRemoteChest(data);
      break;
    }
    case 'chestq': {
      if (NET.started && data && Number.isFinite(data.x)) {
        const key = chestKey(data.x, data.y, data.z);
        if (chestStorage.has(key)) netSendTo(src, { t: 'chest', x: data.x, y: data.y, z: data.z, b: serializeChest(chestStorage.get(key)) });
      }
      break;
    }
    case 'tnt': {
      primeTNT(data.x, data.y, data.z, data.fuse, false);
      break;
    }
    case 'mine': {
      if (data.id === NET.myId) break;
      /* Keyed per miner: the crack overlay must not jump between players. The
         500 ms expiry clears it if the final "stopped mining" packet is lost. */
      if (data.x < 0) remoteMines.delete(data.id);
      else remoteMines.set(data.id, { x: data.x, y: data.y, z: data.z, p: data.p || 0, until: performance.now() + 500 });
      break;
    }
    case 'dmg': {
      if (NET.mode === 'host' && data.target) {
        const bot = bots.find(b => b.id === data.target);
        if (bot) { damageBot(bot, data.amount, data.source || 'Player', data.kb); break; }
      }
      if (data.target === NET.myId) {
        damagePlayer(data.amount, data.source || 'Player', false, data.kb, {
          attackerPos: data.atk, tool: data.tool, crit: !!data.crit, sweep: !!data.sweep
        });
      } else {
        const rp = remotePlayers.find(r => r.id === data.target);
        if (rp && !rp.isBot) {
          rp.flashHurt();
          /* Only guess when that player has gone quiet; otherwise their own
             authoritative health arrives within a frame or two. */
          if (remoteIsStalled(rp)) rp.applyOptimisticDamage(data.amount, true);
        }
      }
      break;
    }
    case 'chat': {
      if (data.id === NET.myId) break;
      appendChat(data.name, data.text, data.color);
      break;
    }
    case 'skin': {
      handleSkinTopic(data.id, { skin: data.skin, slim: !!data.slim });
      break;
    }
    case 'tupg': {
      applyTeamUpgrade(data.team, data.key, data.lvl);
      if (NET.mode === 'host') publishLobbyStateSoon();
      break;
    }
    case 'death': {
      if (data.team) recordDeath(data.team, data.killer, !!data.final);
      break;
    }
    case 'bed': {
      const tname = data.team;
      if (tname && !teamBedBroken[tname]) {
        teamBedBroken[tname] = true;
        if (data.byTeam) recordBedBreak(data.byTeam, tname);
        updateStatusBar();
        addEventMessage('<b style="color:#ff8888">' + tname + "'s bed</b> was destroyed by <b>" + (data.by || 'a player') + '</b>', '#ff6666');
        SFX.bed();
      }
      break;
    }
    case 'drop': {
      spawnRemoteDrop(data);
      break;
    }
    case 'pickup': {
      removeDroppedByNetId(data.nid);
      break;
    }
    case 'tp': {
      const rp = remotePlayers.find(r => r.id === data.id);
      if (rp) {
        rp.pos.set(data.x, data.y, data.z);
        rp.targetPos.set(data.x, data.y, data.z);
        rp.stateBuffer.length = 0;
      }
      break;
    }
  }
}

function beginPlayingAfterStart() {
  player.eliminated = false; player.spectator = false; player.respawning = false; player.respawnCooldown = 0;
  player.spectatorIndefinite = false; player.spectatorMode = 'free'; player.spectatorTargetId = null;
  resetLocalPlayerForMatch();
  player.health = player.maxHealth;
  if (gameMode === 'pvp') givePvpLoadout(); else ensureRespawnKit();
  teleportLocalToCage();
  updateStatusBar();
  requestGamePointerLock();
  /* Touch mode has no pointer-lock event, so dismiss the start overlay here. */
  updateInstructionVisibility();
}
function applyRemoteBlock(x, y, z, id) {
  const key = x + ',' + y + ',' + z;
  /* A bed is the only protected block that can legitimately disappear at
     runtime; free its cells so later placements there are normal blocks. */
  const prev = getBlock(x, y, z);
  if (!id && prev && BLOCKS[prev] && BLOCKS[prev].bed) mapProtected.delete(wk(x, y, z));
  /* A bed/chest may be removed, replaced or (in dev/future modes) placed.
     Clear the old entity mesh in every case, then recreate it if the new
     block is an entity. buildChunk also reconciles the whole chunk later. */
  if (bedMeshes.has(key)) { scene.remove(bedMeshes.get(key)); bedMeshes.delete(key); }
  if (chestMeshes.has(key)) {
    const cm = chestMeshes.get(key); scene.remove(cm);
    cm.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    chestMeshes.delete(key);
  }
  setBlock(x, y, z, id);
  markDirty(x, y, z);
  recordBlockChange(x, y, z, id);
  const def = id ? BLOCKS[id] : null;
  if (def && def.bed && getBlock(x, y, z - 1) !== id) {
    const mesh = makeBedMesh(id); mesh.position.set(x, y, z); scene.add(mesh); bedMeshes.set(key, mesh);
  }
  if (def && def.chest) {
    const mesh = makeChestMesh(id, x, z); mesh.position.set(x + 0.5, y, z + 0.5); scene.add(mesh); chestMeshes.set(key, mesh);
  }
}

