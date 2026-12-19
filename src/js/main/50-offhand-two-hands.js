/* ---- Off-hand slot (inventory screen) ------------------------------------ */
function offhandStack() { return player.offhand ? { id: player.offhand, count: player.offhandCount || 1 } : null; }
function offhandSlotClick(e) {
  if (player.spectator) return;
  if (e && e.shiftKey) {
    const cur = offhandStack(); if (!cur) return;
    const leftover = addItemStack(cur);
    if (leftover <= 0) setOffhandItem(null);
    else setOffhandItem(cur.id, leftover);
    updateUI(); return;
  }
  const cur = offhandStack();
  if (cursorItem) {
    if (cur && cur.id === cursorItem.id) {
      const max = ITEMS[cur.id] ? ITEMS[cur.id].stack : 64;
      const move = Math.min(max - cur.count, cursorItem.count);
      cur.count += move; cursorItem.count -= move;
      if (cursorItem.count <= 0) cursorItem = null;
      setOffhandItem(cur.id, cur.count);
    } else {
      const next = cursorItem;
      cursorItem = cur || null;
      setOffhandItem(next.id, next.count);
    }
  } else if (cur) {
    cursorItem = cur;
    setOffhandItem(null);
  }
  updateUI();
}
function rmbOffhandSlot() {
  if (player.spectator) return;
  const cur = offhandStack();
  if (cursorItem) {
    const max = ITEMS[cursorItem.id] ? ITEMS[cursorItem.id].stack : 64;
    if (!cur) { setOffhandItem(cursorItem.id, 1); cursorItem.count--; }
    else if (cur.id === cursorItem.id && cur.count < max) { setOffhandItem(cur.id, cur.count + 1); cursorItem.count--; }
    if (cursorItem.count <= 0) cursorItem = null;
  } else if (cur) {
    const half = Math.ceil(cur.count / 2);
    cursorItem = { id: cur.id, count: half };
    if (half >= cur.count) setOffhandItem(null);
    else setOffhandItem(cur.id, cur.count - half);
  }
  updateUI();
}
function showOffhandTooltip() {
  if (!invOpen) return;
  const st = offhandStack();
  if (!st) { hideTooltip(); return; }
  showTooltipForStack(st);
}
function gatherItem(index, kind) {
  if (player.spectator) return;
  const arr = kind === 'chest' ? chestInv : inv;
  if (!arr) return;
  const clicked = arr[index];
  const base = clicked || cursorItem;
  if (!base) return;
  const id = base.id, def = ITEMS[id]; if (!def) return;
  const max = def.stack;
  let target = clicked;
  if (target) {
    /* A different item held on the cursor means "nothing to gather". */
    if (cursorItem) {
      if (cursorItem.id !== id) return;
      const room = max - target.count;
      const moved = Math.min(room, cursorItem.count);
      target.count += moved; cursorItem.count -= moved;
      if (cursorItem.count <= 0) cursorItem = null;
    }
  } else target = cursorItem;
  /* Collect matching stacks, never past the stack limit; leftovers stay. */
  const stacks = [];
  for (let i = 0; i < 36; i++) { if (arr === inv && i === index) continue; const s = inv[i]; if (s && s.id === id) stacks.push({ arr: inv, i, s }); }
  if (chestOpen && chestInv) for (let i = 0; i < chestInv.length; i++) { if (arr === chestInv && i === index) continue; const s = chestInv[i]; if (s && s.id === id) stacks.push({ arr: chestInv, i, s }); }
  for (const src of stacks) {
    const room = max - target.count;
    if (room <= 0) break;
    const moved = Math.min(room, src.s.count);
    target.count += moved; src.s.count -= moved;
    if (src.s.count <= 0) src.arr[src.i] = null;
  }
  if (chestOpen) syncActiveChest();
  updateUI();
}
function toggleInventory() {
  invOpen = !invOpen;
  _spectatorHudRefresh = 0;
  invEl.classList.toggle('open', invOpen);
  updateInstructionVisibility();
  if (invOpen) { document.exitPointerLock(); mining = false; player.eating = false; player.bowCharging = false; syncArmorDisplay(); updatePreview(); }
  else {
    resetInvPreviewLook();
    hideTooltip();
    if (cursorItem) {
      const leftover = addItemStack(cursorItem);
      if (leftover > 0) { const dir = getLookDir(); dropItemLocal(cursorItem.id, leftover, player.pos.x + dir.x * 0.5, player.pos.y + player.height * 0.6, player.pos.z + dir.z * 0.5, null, 1.4); }
      cursorItem = null;
    }
    if (!player.eliminated && !player.spectator && (NET.started || NET.inLobby)) requestGamePointerLock();
  }
  updateUI();
}
document.getElementById('invClose').addEventListener('click', () => { if (invOpen) toggleInventory(); });
function addItemStack(stack) {
  const def = ITEMS[stack.id]; if (!def) return stack.count;
  const max = def.stack; let count = stack.count;
  /* Hypixel hotbar rule: a tool or sword upgrades in place - buying an iron
     pickaxe replaces your wooden one instead of filling the hotbar with
     duplicates. Shears and the knockback stick are separate items. */
  if (def.kind === 'tool' && def.tool !== 'stick') {
    for (let i = 0; i < 36; i++) {
      const s = inv[i];
      if (!s) continue;
      const sd = ITEMS[s.id];
      if (!sd || sd.kind !== 'tool' || sd.tool !== def.tool) continue;
      inv[i] = { id: stack.id, count: 1 };
      return 0;
    }
  }
  for (let i = 0; i < 36 && count > 0; i++) { const s = inv[i]; if (s && s.id === stack.id && s.count < max) { const m = Math.min(max - s.count, count); s.count += m; count -= m; } }
  for (let i = 0; i < 36 && count > 0; i++) { if (!inv[i]) { const m = Math.min(max, count); const st = { id: stack.id, count: m }; if (typeof stack.durability === 'number') st.durability = stack.durability; inv[i] = st; count -= m; } }
  return count;
}
function addItem(id, count = 1) { addItemStack({ id, count }); markUIDirty(); }
function countItem(id) { let n = 0; for (let i = 0; i < 36; i++) if (inv[i] && inv[i].id === id) n += inv[i].count; return n; }
function consumeItem(id, count) { let need = count; for (let i = 0; i < 36 && need > 0; i++) { if (inv[i] && inv[i].id === id) { const take = Math.min(inv[i].count, need); inv[i].count -= take; need -= take; if (inv[i].count <= 0) inv[i] = null; } } updateUI(); }
function heldStack() { return inv[selectedSlot]; }
function heldDef() { const s = heldStack(); return s ? ITEMS[s.id] : null; }
/* ---- Two hands -----------------------------------------------------------
   'main' is the selected hotbar slot, 'off' the off-hand slot. Use actions
   (place / eat / shoot / throw) go through these helpers so the off-hand is a
   real second hand instead of a decorative icon. */
function handStack(hand) {
  if (hand === 'off') return player.offhand ? { id: player.offhand, count: player.offhandCount || 1 } : null;
  return heldStack();
}
function consumeHandItem(hand, n) {
  n = n || 1;
  if (hand === 'off') {
    const left = Math.max(0, (player.offhandCount || 1) - n);
    if (left <= 0) setOffhandItem(null);
    else setOffhandItem(player.offhand, left);
    return;
  }
  const stack = heldStack(); if (!stack) return;
  stack.count -= n;
  if (stack.count <= 0) inv[selectedSlot] = null;
  updateUI();
}

