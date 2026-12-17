/* ---- CHEST / ENDER CHEST STORAGE ---- */
const chestEl = document.getElementById('chestPanel');
const chestGridEl = document.getElementById('chestGrid');
const chestInvGridEl = document.getElementById('chestInvGrid');
const chestHotGridEl = document.getElementById('chestHotGrid');
const chestTitleEl = document.getElementById('chestTitle');
const chestStorage = new Map();
const enderChestInv = new Array(27).fill(null);
const chestSlots = [], chestInvSlots = [], chestHotSlots = [];
let chestInv = null;
let activeChest = null;
function chestKey(x, y, z) { return x + ',' + y + ',' + z; }
function getChestStorage(x, y, z) {
  const key = chestKey(x, y, z);
  let arr = chestStorage.get(key);
  if (!arr) { arr = new Array(27).fill(null); chestStorage.set(key, arr); }
  return arr;
}
/* Normal chests are team chests in Bed Wars; ender chests stay personal.
   Every mutation is broadcast as the full 27-slot array, which is small and
   makes the sync idempotent. */
function serializeChest(storage) {
  return storage.map(s => (s && ITEMS[s.id]) ? [s.id, s.count | 0] : 0);
}
function deserializeChest(raw) {
  const out = new Array(27).fill(null);
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < 27 && i < raw.length; i++) {
    const e = raw[i];
    if (Array.isArray(e) && e.length === 2 && ITEMS[e[0]] && e[1] > 0) out[i] = { id: e[0], count: Math.min(ITEMS[e[0]].stack, e[1] | 0) };
  }
  return out;
}
function broadcastChest(x, y, z) {
  if (!NET.started || !NET.myId) return;
  netSend({ t: 'chest', x, y, z, b: serializeChest(getChestStorage(x, y, z)) });
}
function requestChest(x, y, z) {
  if (!NET.started || !NET.myId) return;
  netSend({ t: 'chestq', x, y, z });
}
function applyRemoteChest(data) {
  if (!data || !Array.isArray(data.b)) return;
  const key = chestKey(data.x, data.y, data.z);
  chestStorage.set(key, deserializeChest(data.b));
  if (activeChest && activeChest.key === key && activeChest.type === 'normal') {
    chestInv = chestStorage.get(key);
    refreshChestUI();
  }
}
function slotOrderRange(start, end) { const out = []; for (let i = start; i < end; i++) out.push(i); return out; }
/* Merge a stack into an ordered list of slots: matching partial stacks first,
   then empty slots. Returns the leftover count. Durability travels with a
   whole stack placed into an empty slot. */
function mergeStackIntoSlots(storage, stack, order, skipIndex) {
  if (!stack) return 0;
  const def = ITEMS[stack.id]; if (!def) return stack.count;
  const max = def.stack; let count = stack.count;
  for (const i of order) {
    if (i === skipIndex) continue;
    const s = storage[i];
    if (s && s.id === stack.id && s.count < max) { const m = Math.min(max - s.count, count); s.count += m; count -= m; if (!count) return 0; }
  }
  for (const i of order) {
    if (i === skipIndex) continue;
    if (storage[i]) continue;
    const m = Math.min(max, count);
    const st = { id: stack.id, count: m };
    if (typeof stack.durability === 'number') st.durability = stack.durability;
    storage[i] = st; count -= m;
    if (!count) return 0;
  }
  return count;
}
function mergeIntoStorage(storage, stack) {
  return mergeStackIntoSlots(storage, stack, slotOrderRange(0, storage.length), -1);
}
/* Vanilla quick-move: pull source[index] into the destination slots (partial
   merges first, then empties) in the given order; leftovers stay in place. */
function quickMoveStack(source, index, order, dest) {
  const stack = source[index]; if (!stack) return;
  const target = dest || source;
  const leftover = mergeStackIntoSlots(target, stack, order, target === source ? index : -1);
  if (leftover <= 0) source[index] = null; else stack.count = leftover;
}
function attachChestSlotEvents(el, index) {
  el.dataset.slotKind = 'chest'; el.dataset.slotIndex = String(index);
  el.addEventListener('mousedown', e => { if (e.button === 0 || e.button === 2) beginSlotDrag('chest', index, e.button); });
  el.addEventListener('click', e => { if (consumeSuppressedSlotClick('click')) return; if (e.detail >= 2) gatherItem(index, 'chest'); else chestSlotClick(index, e); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); if (consumeSuppressedSlotClick('contextmenu')) return; rmbSlotAction('chest', index); });
  el.addEventListener('mouseenter', () => { if (!chestInv) return; const st = chestInv[index]; if (!st) { hideTooltip(); return; } showTooltipForStack(st); });
  el.addEventListener('mouseleave', hideTooltip);
  el.addEventListener('mousemove', positionTooltip);
}
function showTooltipForStack(stack) {
  const def = ITEMS[stack.id]; if (!def) { hideTooltip(); return; }
  let html = `<div class="tt-name">${def.name}</div>`;
  if (def.kind === 'tool') html += `<div class="tt-tier">Tier: ${cap(def.material)}</div>`;
  else if (def.kind === 'block') html += `<div class="tt-stat">Type: <span>Block</span></div>`;
  else if (def.kind === 'material') html += `<div class="tt-stat">Type: <span>Material</span></div>`;
  else if (def.kind === 'armor') html += `<div class="tt-stat">Armor Points: <span>${def.armorPoints}</span></div>`;
  else if (def.kind === 'consumable' || def.kind === 'throwable' || def.kind === 'bow') html += `<div class="tt-stat">Click to move to your inventory</div>`;
  if (stack.count > 1) html += `<div class="tt-stat">Quantity: <span>${stack.count}</span></div>`;
  tooltipEl.innerHTML = html; tooltipEl.style.display = 'block';
}
for (let i = 0; i < 27; i++) { const el = makeSlotEl(); attachChestSlotEvents(el, i); chestGridEl.appendChild(el); chestSlots.push(el); }
for (let i = 0; i < 27; i++) { const el = makeSlotEl(); attachSlotEvents(el, 9 + i, 'inv'); chestInvGridEl.appendChild(el); chestInvSlots.push(el); }
for (let i = 0; i < 9; i++) { const el = makeSlotEl(); attachSlotEvents(el, i, 'inv'); chestHotGridEl.appendChild(el); chestHotSlots.push(el); }
function refreshChestUI() {
  if (!chestInv) return;
  for (let i = 0; i < 27; i++) paintSlot(chestSlots[i], chestInv[i]);
  for (let i = 0; i < 27; i++) paintSlot(chestInvSlots[i], inv[9 + i]);
  for (let i = 0; i < 9; i++) paintSlot(chestHotSlots[i], inv[i]);
}
function openChestAt(x, y, z, type) {
  if (invOpen) { invOpen = false; invEl.classList.remove('open'); }
  if (shopOpen) closeShop();
  if (upgradeOpen) closeUpgradeShop();
  if (chestOpen) closeChest();
  activeChest = { x, y, z, type, key: chestKey(x, y, z) };
  chestInv = type === 'ender' ? enderChestInv : getChestStorage(x, y, z);
  chestOpen = true;
  chestTitleEl.textContent = type === 'ender' ? 'ENDER CHEST' : 'TEAM CHEST';
  if (type === 'normal') requestChest(x, y, z);
  chestEl.classList.add('open');
  document.exitPointerLock();
  mining = false; player.eating = false; player.bowCharging = false;
  const mesh = chestMeshes.get(activeChest.key);
  if (mesh) mesh.userData.openTarget = 1;
  refreshChestUI();
  updateInstructionVisibility();
}
function closeChest() {
  if (!chestOpen) return;
  chestOpen = false;
  chestEl.classList.remove('open');
  hideTooltip();
  if (cursorItem) {
    const def = ITEMS[cursorItem.id];
    const leftover = def && def.kind === 'armor' ? cursorItem.count : addItemStack(cursorItem);
    if (leftover > 0) {
      const dir = getLookDir();
      dropItemLocal(cursorItem.id, leftover, player.pos.x + dir.x * 0.5, player.pos.y + player.height * 0.6, player.pos.z + dir.z * 0.5, null, 1.4);
    }
    cursorItem = null;
  }
  if (activeChest) { const mesh = chestMeshes.get(activeChest.key); if (mesh) mesh.userData.openTarget = 0; }
  activeChest = null; chestInv = null;
  updateUI();
  if (!player.eliminated && !player.spectator && NET.started) requestGamePointerLock();
  updateInstructionVisibility();
}
document.getElementById('chestClose').addEventListener('click', () => { if (chestOpen) closeChest(); });
function clearChestState() {
  chestOpen = false;
  chestEl.classList.remove('open');
  hideTooltip();
  cursorItem = null;
  activeChest = null; chestInv = null;
  chestStorage.clear();
  enderChestInv.fill(null);
}
function syncActiveChest() {
  if (activeChest && activeChest.type === 'normal') broadcastChest(activeChest.x, activeChest.y, activeChest.z);
}
function chestSlotClick(index, e) {
  if (!chestInv) return;
  const cur = chestInv[index];
  if (e && e.shiftKey) {
    if (!cur || player.spectator) return;
    /* Vanilla chest quick-move fills the main inventory (9-35) before the
       hotbar, so freshly stored loot never pushes your combat items out. */
    quickMoveStack(chestInv, index, slotOrderRange(9, 36).concat(slotOrderRange(0, 9)), inv);
    syncActiveChest(); updateUI();
    return;
  }
  if (cursorItem) {
    if (cur && cur.id === cursorItem.id) {
      const max = ITEMS[cur.id].stack;
      const move = Math.min(max - cur.count, cursorItem.count);
      cur.count += move; cursorItem.count -= move;
      if (cursorItem.count <= 0) cursorItem = null;
    } else { chestInv[index] = cursorItem; cursorItem = cur || null; }
  } else if (cur) { cursorItem = cur; chestInv[index] = null; }
  syncActiveChest(); updateUI();
}
function depositToChest(index) {
  if (player.spectator) return;
  const stack = inv[index]; if (!stack || !chestInv) return;
  const leftover = mergeIntoStorage(chestInv, stack);
  if (leftover <= 0) inv[index] = null;
  else stack.count = leftover;
  syncActiveChest(); updateUI();
}
function showTooltip(index, kind) {
  if (!invOpen) return;
  let stack; if (kind === 'armor') stack = armorInv[index]; else stack = inv[index];
  if (!stack) { hideTooltip(); return; }
  const def = ITEMS[stack.id]; if (!def) { hideTooltip(); return; }
  let html = `<div class="tt-name">${def.name}</div>`;
  if (def.kind === 'tool') {
    const sharp = teamUpgrades[PLAYER_TEAM.name] ? teamUpgrades[PLAYER_TEAM.name].sharpness : 0;
    let dmg = getBaseAttackDamage(def, stack);
    if (sharp > 0 && (def.tool === 'sword' || def.tool === 'axe' || def.tool === 'pickaxe')) dmg += 1.25 * sharp;
    const atkTicks = getAttackTicksFor(def, stack);
    html += `<div class="tt-stat">Attack Damage: <span>${dmg.toFixed(2)}</span></div>`;
    html += `<div class="tt-stat">Attack Speed: <span>${(COMBAT_1_9_CONFIG.TICKS_PER_SECOND / atkTicks).toFixed(1)}</span></div>`;
    html += `<div class="tt-stat">Cooldown: <span>${atkTicks.toFixed(1)} ticks</span></div>`;
    if (def.tool !== 'sword' && def.tool !== 'stick') { const mine = TOOL_SPEED[def.material] || 1; html += `<div class="tt-stat">Mining Speed: <span>${mine}</span></div>`; }
    html += `<div class="tt-tier">Tier: ${cap(def.material)}</div>`;
    if (sharp > 0 && (def.tool === 'sword' || def.tool === 'axe' || def.tool === 'pickaxe')) html += `<div class="tt-ench">Sharpness ${sharp}</div>`;
  } else if (def.kind === 'block') { html += `<div class="tt-stat">Type: <span>Block</span></div>`; }
  else if (def.kind === 'material') { html += `<div class="tt-stat">Type: <span>Material</span></div>`; }
  else if (def.kind === 'bow') { html += `<div class="tt-stat">Draw: <span>Hold RMB</span></div>`; const dmgBase = 5 + def.enchant.power * 4; html += `<div class="tt-stat">Damage: <span>${dmgBase} (full draw)</span></div>`; if (def.enchant.power > 0) html += `<div class="tt-ench">Enchantment: Power ${def.enchant.power}</div>`; if (def.enchant.punch > 0) html += `<div class="tt-ench">Enchantment: Punch ${def.enchant.punch}</div>`; }
  else if (def.kind === 'consumable') { if (def.effect) { html += `<div class="tt-stat">Effect: <span>${cap(def.effect)}</span></div>`; html += `<div class="tt-stat">Duration: <span>${def.effectDuration}s</span></div>`; } if (def.heal) html += `<div class="tt-stat">Heals: <span>${def.heal} HP</span></div>`; html += `<div class="tt-stat">Hold <span>RMB</span> to use</div>`; }
  else if (def.kind === 'throwable') {
    if (def.throwType === 'fireball') { html += `<div class="tt-stat">AOE: <span>2.5 blocks</span></div><div class="tt-stat">Damage: <span>~4 (no armor)</span></div><div class="tt-stat">Effect: <span>Knockback</span></div>`; }
    else if (def.throwType === 'ender_pearl') { html += `<div class="tt-stat">Teleports you next to the hit point</div><div class="tt-stat">Self-Damage: <span>5 HP</span></div>`; }
    html += `<div class="tt-stat">RMB to throw</div>`;
  }
  else if (def.kind === 'armor') { const prot = teamUpgrades[PLAYER_TEAM.name] ? teamUpgrades[PLAYER_TEAM.name].protection : 0; html += `<div class="tt-stat">Armor Points: <span>${def.armorPoints}</span></div>`; html += `<div class="tt-stat">Damage Reduction: <span>up to ${Math.round(def.armorPoints * 0.04 * 100)}%</span></div>`; if (def.toughness) html += `<div class="tt-stat">Toughness: <span>+${def.toughness}</span></div>`; html += `<div class="tt-tier">Tier: ${cap(def.tierName)} · ${def.slotName}</div>`; if (prot > 0) html += `<div class="tt-ench">Protection ${prot}</div>`; html += `<div class="tt-stat">RMB to equip</div>`; }
  else if (def.kind === 'spectator') { html += def.id === 'spectator_compass'
    ? `<div class="tt-stat">Click to cycle the <span>remaining players</span></div><div class="tt-stat">Count = players still alive</div>`
    : `<div class="tt-stat">Click to <span>return to the lobby</span></div>`; }
  tooltipEl.innerHTML = html; tooltipEl.style.display = 'block';
}
function hideTooltip() { tooltipEl.style.display = 'none'; }
function positionTooltip(e) {
  if (tooltipEl.style.display !== 'block') return;
  const rect = tooltipEl.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY + 14;
  if (x + rect.width > innerWidth) x = e.clientX - rect.width - 10;
  if (y + rect.height > innerHeight) y = e.clientY - rect.height - 10;
  tooltipEl.style.left = x + 'px'; tooltipEl.style.top = y + 'px';
}
function paintSlot(el, stack) {
  const ic = el.children[0], cn = el.children[1];
  if (!stack) { ic.style.backgroundImage = 'none'; cn.textContent = ''; return; }
  const def = ITEMS[stack.id]; if (!def) { ic.style.backgroundImage = 'none'; cn.textContent = ''; return; }
  const t = def.tile; const col = t % TPR, row = Math.floor(t / TPR);
  ic.style.backgroundImage = `url(${atlasURL})`;
  ic.style.backgroundPosition = `-${col * 32}px -${row * 32}px`;
  ic.style.backgroundSize = `${TPR * 32}px ${TPR * 32}px`;
  const showCount = stack.count > 1 || stack.id === 'spectator_compass';
  cn.textContent = showCount ? stack.count : '';
}
/* addItem() runs once per collected drop and a generator burst can hand over a
   dozen items in a second. Repainting all 45 slots that often is pure waste, so
   pickups only flag the HUD and stepWorld() flushes it once per simulation
   step. Direct UI actions (inventory clicks, armour swaps) still call
   updateUI() immediately. */
let uiDirty = false;
function markUIDirty() { uiDirty = true; }
function flushUIDirty() { if (!uiDirty) return; uiDirty = false; updateUI(); }

