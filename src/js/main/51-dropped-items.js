/* ============================================================================
   13. DROPPED ITEMS
   ========================================================================== */
const droppedItems = [];
const droppedBlockMatCache = new Map();
const droppedPlaneMatCache = new Map();
function getDroppedBlockMat() { let m = droppedBlockMatCache.get('block'); if (!m) { m = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 }); droppedBlockMatCache.set('block', m); } return m; }
function getDroppedPlaneMat() { let m = droppedPlaneMatCache.get('plane'); if (!m) { m = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.4 }); droppedPlaneMatCache.set('plane', m); } return m; }
function makeLadderPlaneItem(size) {
  const geo = new THREE.PlaneGeometry(size, size); const uvAttr = geo.attributes.uv;
  const t = T.ladder; const col = t % TPR, row = Math.floor(t / TPR);
  uvAttr.setXY(0, col / TPR, 1 - (row + 1) / TPR); uvAttr.setXY(1, (col + 1) / TPR, 1 - (row + 1) / TPR);
  uvAttr.setXY(2, col / TPR, 1 - row / TPR); uvAttr.setXY(3, (col + 1) / TPR, 1 - row / TPR);
  uvAttr.needsUpdate = true; return new THREE.Mesh(geo, getDroppedPlaneMat());
}
/* One prototype per item id. Drops are visually identical, so the geometry is
   built once and shared by every clone (see DroppedItem.buildMesh). */
const droppedItemProtos = new Map();
function droppedItemPrototype(itemId) {
  let proto = droppedItemProtos.get(itemId);
  if (proto !== undefined) return proto;
  proto = null;
  const def = ITEMS[itemId];
  if (def) {
    if (def.kind === 'block') {
      if (def.block === 28) proto = makeLadderPlaneItem(0.28);
      else { const size = 0.28; const geo = new THREE.BoxGeometry(size, size, size); applyBlockFaceUVs(geo, BLOCKS[def.block]); proto = new THREE.Mesh(geo, getDroppedBlockMat()); }
    } else if (def.kind === 'tool') proto = makePixelTool(def.tile, 0.6);
    else {
      const geo = new THREE.PlaneGeometry(0.28, 0.28); const uvAttr = geo.attributes.uv;
      const t = def.tile; const col = t % TPR, row = Math.floor(t / TPR);
      uvAttr.setXY(0, col / TPR, 1 - (row + 1) / TPR); uvAttr.setXY(1, (col + 1) / TPR, 1 - (row + 1) / TPR);
      uvAttr.setXY(2, col / TPR, 1 - row / TPR); uvAttr.setXY(3, (col + 1) / TPR, 1 - row / TPR);
      uvAttr.needsUpdate = true;
      proto = new THREE.Mesh(geo, getDroppedPlaneMat());
    }
    /* Tiny spinning items are not worth a shadow pass entry, and they force
       the half-rate shadow map to re-render. Receiving stays on for shading. */
    proto.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  }
  droppedItemProtos.set(itemId, proto);
  return proto;
}
class DroppedItem {
  constructor(itemId, count, x, y, z, initVel, pickupDelay, netId) {
    this.itemId = itemId; this.count = count;
    this.pos = new THREE.Vector3(x, y, z);
    this.vel = initVel ? initVel.clone() : new THREE.Vector3((Math.random() - 0.5) * 3, 3.5, (Math.random() - 0.5) * 3);
    this.life = 300; this.pickupDelay = pickupDelay !== undefined ? pickupDelay : 0.6; this.removed = false;
    this.netId = netId || null; this.settled = false;
    this.buildMesh();
  }
  buildMesh() {
    const proto = droppedItemPrototype(this.itemId);
    if (!proto) return;
    /* Clones share geometry and materials with the prototype, so a generator
       dumping a dozen ingots no longer rebuilds a box + UV set each time. */
    this.mesh = proto.clone();
    this.mesh.position.copy(this.pos);
    scene.add(this.mesh);
  }
  update(dt) {
    this.pickupDelay = Math.max(0, this.pickupDelay - dt); this.life -= dt;
    if (!this.settled) {
      this.vel.y -= 32 * dt;
      const nx = this.pos.x + this.vel.x * dt;
      const ny = this.pos.y + this.vel.y * dt;
      const nz = this.pos.z + this.vel.z * dt;
      const half = 0.14;
      if (!getBlock(Math.floor(nx + Math.sign(this.vel.x) * half), Math.floor(this.pos.y), Math.floor(this.pos.z))) this.pos.x = nx; else this.vel.x = 0;
      if (!getBlock(Math.floor(this.pos.x), Math.floor(ny - 0.14), Math.floor(this.pos.z))) this.pos.y = ny; else this.vel.y = 0;
      if (!getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(nz + Math.sign(this.vel.z) * half))) this.pos.z = nz; else this.vel.z = 0;
      if (this.vel.y === 0) { this.vel.x *= 0.7; this.vel.z *= 0.7; }
      if (this.vel.y === 0 && Math.hypot(this.vel.x, this.vel.z) < 0.05) { this.settled = true; this.vel.set(0, 0, 0); }
    } else {
      if (!getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.16), Math.floor(this.pos.z))) this.settled = false;
    }
    const bob = Math.sin(performance.now() * 0.003 + this.pos.x * 5 + this.pos.z * 3) * 0.04;
    this.mesh.position.set(this.pos.x, this.pos.y + 0.15 + bob, this.pos.z);
    this.mesh.rotation.y += dt * 1.5;
    if (this.pickupDelay <= 0 && !this.removed) {
      const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
      const dy = (player.pos.y + player.height * 0.5) - this.pos.y;
      if (Math.hypot(dx, dz) < 1.4 && Math.abs(dy) < 1.8 && !player.spectator && !player.eliminated) {
        addItem(this.itemId, this.count);
        SFX.pickup();
        if (this.netId) netSend({ t: 'pickup', nid: this.netId, _from: NET.myId });
        this.remove();
      }
    }
    /* Host-side bots compete for the same generator drops. Any pickup is
       broadcast so client copies disappear in sync. */
    if (this.pickupDelay <= 0 && !this.removed && bots.length && NET.mode === 'host') {
      for (const bot of bots) {
        if (!bot.alive || bot.eliminated || bot.respawning) continue;
        const dx = bot.pos.x - this.pos.x, dz = bot.pos.z - this.pos.z;
        const dy = (bot.pos.y + 0.9) - this.pos.y;
        if (Math.hypot(dx, dz) < 1.35 && Math.abs(dy) < 1.7) {
          if (!botCollectDrop(bot, this.itemId, this.count)) continue;
          if (this.netId) netSend({ t: 'pickup', nid: this.netId, _from: NET.myId });
          this.remove();
          break;
        }
      }
    }
    if (this.life <= 0) this.remove();
    if (this.pos.y < -30) this.remove();
  }
  remove() { if (this.removed) return; this.removed = true; scene.remove(this.mesh); }
}
let _dropCounter = 0;
function newDropNetId() { _dropCounter++; return (NET.myId || 'local') + '-' + _dropCounter + '-' + Math.floor(Math.random() * 0xFFFF).toString(36); }
function dropItem(itemId, count, x, y, z, vel, pickupDelay, netId, broadcast, genIndex) {
  const d = new DroppedItem(itemId, count, x, y, z, vel, pickupDelay, netId);
  droppedItems.push(d);
  if (broadcast && d.netId) { netSend({ t: 'drop', nid: d.netId, item: itemId, count, x, y, z, vx: d.vel.x, vy: d.vel.y, vz: d.vel.z, pd: d.pickupDelay, gi: (typeof genIndex === 'number' ? genIndex : null), _from: NET.myId }); }
  return d;
}
function dropItemLocal(itemId, count, x, y, z, vel, pickupDelay, genIndex) { return dropItem(itemId, count, x, y, z, vel, pickupDelay, newDropNetId(), true, genIndex); }
function spawnRemoteDrop(data) {
  if (!data || !data.nid) return;
  if (droppedItems.some(d => d.netId === data.nid)) return;
  const vel = new THREE.Vector3(data.vx || 0, data.vy || 0, data.vz || 0);
  dropItem(data.item, data.count || 1, data.x, data.y, data.z, vel, data.pd || 0, data.nid, false, null);
  if (typeof data.gi === 'number' && generators[data.gi]) {
    generators[data.gi].accumulated = Math.max(0, generators[data.gi].accumulated - 1);
  }
}
function removeDroppedByNetId(nid) { for (let i = droppedItems.length - 1; i >= 0; i--) { if (droppedItems[i].netId === nid) { droppedItems[i].remove(); droppedItems.splice(i, 1); } } }
function dropHeldItem() {
  if (invOpen || shopOpen || upgradeOpen || chestOpen || player.eliminated || player.respawnCooldown > 0 || player.spectator) return;
  const stack = heldStack(); if (!stack) return;
  const dir = getLookDir();
  const px = player.pos.x + dir.x * 0.6; const py = player.pos.y + player.height * 0.7; const pz = player.pos.z + dir.z * 0.6;
  const throwVel = new THREE.Vector3(dir.x * 8.5, 4.5, dir.z * 8.5);
  dropItemLocal(stack.id, 1, px, py, pz, throwVel, 1.4);
  stack.count--; if (stack.count <= 0) inv[selectedSlot] = null;
  updateUI(); startSwing();
}

