/* ---- Spectator inspection view -------------------------------------------
   While the camera follows another player the HUD has to describe *them*,
   not the spectator. All display code goes through these helpers so the
   local inventory is never mutated by an inspection session. */
let _spectatorViewCache = { id: null, mode: '', size: -1, entity: null };
let _spectatorHudRefresh = 0;
function spectatorViewEntity() {
  if (!player || !player.spectator) return null;
  if ((player.spectatorMode || 'free') === 'free') return null;
  const size = remotePlayers.length + bots.length;
  if (_spectatorViewCache.id === player.spectatorTargetId &&
      _spectatorViewCache.mode === player.spectatorMode &&
      _spectatorViewCache.size === size) return _spectatorViewCache.entity;
  const t = spectatorTarget();
  _spectatorViewCache = { id: player.spectatorTargetId, mode: player.spectatorMode, size, entity: t };
  return t;
}
function updateUI() {
  const slots = inv, sel = selectedSlot;
  for (let i = 0; i < 9; i++) { paintSlot(hotbarSlots[i], slots[i]); paintSlot(invHotSlots[i], slots[i]); hotbarSlots[i].classList.toggle('sel', i === sel); invHotSlots[i].classList.toggle('sel', i === sel); }
  for (let i = 0; i < 27; i++) paintSlot(invSlots[i], slots[9 + i]);
  syncArmorDisplay();
  if (invOffhandEl) paintSlot(invOffhandEl, offhandStack());
  if (cursorItem) {
    const def = ITEMS[cursorItem.id]; const t = def.tile, col = t % TPR, row = Math.floor(t / TPR);
    cursorEl.style.display = 'block';
    cursorEl.style.backgroundImage = `url(${atlasURL})`;
    cursorEl.style.backgroundPosition = `-${col * 32}px -${row * 32}px`;
    cursorEl.style.backgroundSize = `${TPR * 32}px ${TPR * 32}px`;
  } else cursorEl.style.display = 'none';
  applyPlayerArmorToModel(playerModel);
  applyPlayerArmorToModel(invPreviewModel);
  setFPArm(currentSkinTex, currentSkinSlim);
  updateOffhandModel();
  updateOffhandUI();
  if (chestOpen) refreshChestUI();
}
function syncArmorDisplay(armorOverride) {
  const armor = armorOverride || player.armor;
  for (let i = 0; i < 4; i++) { const id = armor[ARMOR_SLOT_ORDER[i]]; armorInv[i] = id ? { id, count: 1 } : null; paintSlot(armorSlots[i], armorInv[i]); }
}
function updateArmorTier() { let t = 0; for (const k of ARMOR_SLOT_ORDER) { const id = player.armor[k]; if (id && ITEMS[id]) t = Math.max(t, ITEMS[id].tier); } player.armorTier = t; }
function armorPointsFor(armor) {
  let n = 0;
  if (!armor) return n;
  for (const k of ARMOR_SLOT_ORDER) { const id = armor[k]; if (id && ITEMS[id]) n += ITEMS[id].armorPoints; }
  return n;
}
function getArmorPoints() { return armorPointsFor(player.armor); }
/* Armor-only estimate of what a remote player's own client would subtract.
   Team protection upgrades are not shared, so this can slightly overestimate
   the damage; the victim's authoritative state packet corrects it. */
function estimateRemoteDamage(rp, amount) {
  if (!rp || !rp.armor) return amount;
  let armorPoints = 0, toughness = 0;
  for (const k of ARMOR_SLOT_ORDER) { const id = rp.armor[k]; if (id && ITEMS[id] && ITEMS[id].armorPoints) { armorPoints += ITEMS[id].armorPoints; toughness += (ITEMS[id].toughness || 0); } }
  if (armorPoints <= 0) return amount;
  const effective = Math.min(20, Math.max(armorPoints / 5, armorPoints - amount / (2 + toughness / 4)));
  return Math.max(0.5, amount * (1 - effective / 25));
}
function getArmorToughness() { let t = 0; for (const k of ARMOR_SLOT_ORDER) { const id = player.armor[k]; if (id && ITEMS[id]) t += (ITEMS[id].toughness || 0); } return t; }
document.addEventListener('mousemove', e => { cursorEl.style.left = e.clientX + 'px'; cursorEl.style.top = e.clientY + 'px'; });
function slotClick(index, e) {
  const st = inv[index];
  if (st && st.id === 'spectator_exit') { returnToLobby(); return; }
  if (st && st.id === 'spectator_compass') { spectatorCycleTarget(1); setSpectatorMode('third'); return; }
  if (player.spectator) return;
  if (e && e.shiftKey && (invOpen || chestOpen)) {
    if (chestOpen) depositToChest(index);
    else quickMoveInventory(index);
    return;
  }
  const cur = inv[index];
  if (cursorItem) {
    if (cur && cur.id === cursorItem.id) { const max = ITEMS[cur.id].stack; const move = Math.min(max - cur.count, cursorItem.count); cur.count += move; cursorItem.count -= move; if (cursorItem.count <= 0) cursorItem = null; }
    else { inv[index] = cursorItem; cursorItem = cur || null; }
  } else if (cur) { cursorItem = cur; inv[index] = null; }
  updateUI();
}
/* Shift-click without a chest: hotbar <-> main inventory (armour equips into
   an empty matching slot first), merging partial stacks before empties. */
function quickMoveInventory(index) {
  const stack = inv[index]; if (!stack) return;
  const def = ITEMS[stack.id];
  if (def && def.kind === 'armor' && !player.armor[def.slot]) { equipArmorFromSlot(index, def); return; }
  quickMoveStack(inv, index, index < 9 ? slotOrderRange(9, 36) : slotOrderRange(0, 9), inv);
  updateUI();
}
function armorSwapClick(index, e) {
  if (player.spectator) return;
  const key = ARMOR_SLOT_ORDER[index]; if (!key) return;
  if (e && e.shiftKey) {
    const cur = player.armor[key]; if (!cur) return;
    const leftover = addItemStack({ id: cur, count: 1 });
    if (leftover > 0) return;
    player.armor[key] = null;
    updateArmorTier(); updateHealthBar(); updateUI();
    return;
  }
  const current = player.armor[key];
  if (cursorItem) {
    const def = ITEMS[cursorItem.id];
    if (def && def.kind === 'armor' && def.slot === key) { player.armor[key] = cursorItem.id; cursorItem = current ? { id: current, count: 1 } : null; updateArmorTier(); updateHealthBar(); updateUI(); }
    return;
  }
  if (!current) return;
  cursorItem = { id: current, count: 1 };
  player.armor[key] = null;
  updateArmorTier(); updateHealthBar(); updateUI();
}
function rmbInventorySlot(index) {
  if (player.spectator) return;
  const stack = inv[index];
  const def = stack ? ITEMS[stack.id] : null;
  /* Armour in the main inventory equips on right-click while the cursor is
     empty; with a stack held the generic place-one/split rules apply. */
  if (def && def.kind === 'armor' && !cursorItem) { equipArmorFromSlot(index, def); return; }
  rmbSlotAction('inv', index);
}
function equipArmorFromSlot(index, def) {
  const key = def.slot; const oldId = player.armor[key]; const src = inv[index];
  if (!src || src.id !== def.id) return;
  src.count--; if (src.count <= 0) inv[index] = null;
  player.armor[key] = def.id;
  if (oldId) { const remainder = addItemStack({ id: oldId, count: 1 }); if (remainder > 0) { const dir = getLookDir(); dropItemLocal(oldId, remainder, player.pos.x + dir.x * 0.5, player.pos.y + player.height * 0.6, player.pos.z + dir.z * 0.5, null, 1.4); showMessage('Inventory full - ' + ITEMS[oldId].name + ' dropped', '#ffcc44'); } }
  updateArmorTier(); updateHealthBar(); updateUI();
  showMessage('Equipped ' + def.name, '#7fe0a0');
}
/* Vanilla right-click on a slot: with an empty cursor, split the stack in
   half onto the cursor; with a stack on the cursor, place exactly one item
   (merge into a matching stack or start a new one). Shared by the inventory,
   the chest and the off-hand slot. */
function rmbSlotAction(kind, index) {
  if (player.spectator) return;
  const arr = kind === 'chest' ? chestInv : inv;
  if (!arr) return;
  const cur = arr[index];
  if (cursorItem) {
    const def = ITEMS[cursorItem.id];
    const max = def ? def.stack : 64;
    if (!cur) {
      arr[index] = { id: cursorItem.id, count: 1 };
      if (typeof cursorItem.durability === 'number') arr[index].durability = cursorItem.durability;
      cursorItem.count--;
    } else if (cur.id === cursorItem.id && cur.count < max) {
      cur.count++; cursorItem.count--;
    }
    if (cursorItem.count <= 0) cursorItem = null;
  } else if (cur) {
    const half = Math.ceil(cur.count / 2);
    cursorItem = { id: cur.id, count: half };
    if (typeof cur.durability === 'number') cursorItem.durability = cur.durability;
    cur.count -= half;
    if (cur.count <= 0) arr[index] = null;
  }
  if (kind === 'chest') syncActiveChest();
  updateUI();
}
