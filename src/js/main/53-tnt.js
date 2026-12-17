/* ============================================================================
   15. TNT
   ========================================================================== */
const primedTNTs = [];
const TNT_FUSE = 2.5;
const tntSharedMat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 });
function makeTNTMesh() { const geo = new THREE.BoxGeometry(0.98, 0.98, 0.98); const def = BLOCKS[24]; applyBlockFaceUVs(geo, def); const mesh = new THREE.Mesh(geo, tntSharedMat); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
function primeTNT(x, y, z, fuse, broadcast) {
  if (getBlock(x, y, z) === 24) { setBlock(x, y, z, 0); markDirty(x, y, z); }
  const mesh = makeTNTMesh(); mesh.position.set(x + 0.5, y + 0.5, z + 0.5); scene.add(mesh);
  primedTNTs.push({ x, y, z, mesh, fuse: fuse !== undefined ? fuse : TNT_FUSE, authority: NET.mode !== 'client' });
  SFX.fuse();
  showMessage('TNT primed!', '#ff8844');
  if (broadcast) {
    netSend({ t: 'tnt', x, y, z, fuse: fuse !== undefined ? fuse : TNT_FUSE, _from: NET.myId });
  }
}
const BLAST_SHIELD_THRESHOLD = 6;
function isBlockShielded(ex, ey, ez, tx, ty, tz) {
  const dx = tx + 0.5 - ex, dy = ty + 0.5 - ey, dz = tz + 0.5 - ez;
  const dist = Math.hypot(dx, dy, dz); if (dist < 0.3) return false;
  const steps = Math.ceil(dist * 6);
  const sdx = dx / steps, sdy = dy / steps, sdz = dz / steps;
  let cx = ex, cy = ey, cz = ez;
  for (let i = 0; i < steps; i++) {
    cx += sdx; cy += sdy; cz += sdz;
    const bx = Math.floor(cx), by = Math.floor(cy), bz = Math.floor(cz);
    if (bx === tx && by === ty && bz === tz) continue;
    const id = getBlock(bx, by, bz); if (!id) continue;
    const bdef = BLOCKS[id]; if (!bdef) continue;
    if ((bdef.blastRes || 0) >= BLAST_SHIELD_THRESHOLD) return true;
  }
  return false;
}
function updateTNT(dt) {
  if (primedTNTs.length === 0) return;
  const blink = Math.sin(performance.now() * 0.03) * 0.5 + 0.5;
  tntSharedMat.color.setRGB(1, 1 - blink * 0.55, 1 - blink * 0.55);
  for (let i = primedTNTs.length - 1; i >= 0; i--) {
    const t = primedTNTs[i]; t.fuse -= dt;
    t.mesh.position.y = t.y + 0.5 + Math.sin(performance.now() * 0.012) * 0.025;
    if (t.fuse <= 0) {
      if (t.authority) explodeAt(t.x + 0.5, t.y + 0.5, t.z + 0.5, 3.5);
      scene.remove(t.mesh); t.mesh.geometry.dispose(); primedTNTs.splice(i, 1);
    }
  }
}
function explodeAt(ex, ey, ez, radius) {
  SFX.explosion();
  if (NET.inLobby) { spawnCritParticles(ex, ey, ez); return; }
  const r = Math.ceil(radius);
  const cx = Math.floor(ex), cy = Math.floor(ey), cz = Math.floor(ez);
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    const d = Math.hypot(dx, dy, dz); if (d > radius) continue;
    const bx = cx + dx, by = cy + dy, bz = cz + dz;
    const id = getBlock(bx, by, bz); if (!id) continue;
    const bdef = BLOCKS[id]; if (!bdef) continue;
    if (bdef.bed) continue;
    if (mapProtected.has(wk(bx, by, bz))) continue;
    const blastRes = bdef.blastRes !== undefined ? bdef.blastRes : 1;
    const effectivePower = radius * (1 - d / (radius * 1.15));
    if (effectivePower * 3 <= blastRes) continue;
    if (isBlockShielded(ex, ey, ez, bx, by, bz)) continue;
    setBlock(bx, by, bz, 0); markDirty(bx, by, bz);
    broadcastBlock(bx, by, bz, 0);
  }
  if (!player.eliminated && player.respawnCooldown <= 0 && !player.spectator && performance.now() >= player.spawnProtectUntil) {
    const d = Math.hypot(player.pos.x - ex, player.pos.y + 0.9 - ey, player.pos.z - ez);
    if (d < radius + 1.5 && !isBlockShielded(ex, ey, ez, Math.floor(player.pos.x), Math.floor(player.pos.y), Math.floor(player.pos.z))) {
      const dmg = Math.max(1, Math.floor(20 * (1 - d / (radius + 1.5))));
      const kb = explosionKbVector(ex, ey, ez, player.pos.x, player.pos.y, player.pos.z, radius + 1.8, 1.55, 8.0, 5.5);
      damagePlayer(dmg, 'TNT', false, kb);
    }
  }
  for (const rp of remotePlayers) {
    if (!rp.alive) continue;
    const d = Math.hypot(rp.pos.x - ex, rp.pos.y + 0.9 - ey, rp.pos.z - ez);
    if (d < radius + 1.5 && !isBlockShielded(ex, ey, ez, Math.floor(rp.pos.x), Math.floor(rp.pos.y), Math.floor(rp.pos.z))) {
      const dmg = Math.max(1, Math.floor(20 * (1 - d / (radius + 1.5))));
      const kb = explosionKbVector(ex, ey, ez, rp.pos.x, rp.pos.y, rp.pos.z, radius + 1.8, 1.55, 8.0, 5.5);
      if (rp.isBot && NET.mode === 'host') damageBot(rp, dmg, NET.myName, kb);
      else {
        const msg = { t: 'dmg', target: rp.id, amount: dmg, source: NET.myName, kb, _from: NET.myId };
        netSend(msg);
        rp.flashHurt();
      }
    }
  }
  const playerDist = Math.hypot(player.pos.x - ex, player.pos.z - ez);
  if (playerDist < 20) showMessage('BOOM!', '#ff8844');
}

