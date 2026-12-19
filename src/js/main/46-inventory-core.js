/* ============================================================================
   12. INVENTORY & UI SLOTS
   ========================================================================== */
const glintMats = [];
function markGlint(mat) { if (!glintMats.includes(mat)) glintMats.push(mat); if (!mat.emissive) mat.emissive = new THREE.Color(0x6a2ea0); mat.emissive.setHex(0x6a2ea0); mat.emissiveIntensity = 0.35; }
function applyGlintToMesh(mesh) { if (!mesh) return; mesh.traverse(o => { if (!o.isMesh) return; if (o.userData._glinted) return; o.userData._glinted = true; o.userData._baseMat = o.material; o.material = o.material.clone(); markGlint(o.material); }); }
function updateGlints() { if (!glintMats.length) return; const g = 0.20 + 0.22 * Math.sin(performance.now() * 0.004); for (const m of glintMats) m.emissiveIntensity = g; }

const inv = new Array(36).fill(null);
const armorInv = [null, null, null, null];
let selectedSlot = 0;
let cursorItem = null;
inv[0] = { id: 'wood_sword', count: 1 };
const hotbarEl = document.getElementById('hotbar');
const invGridEl = document.getElementById('invGrid');
const invHotEl = document.getElementById('invHotbar');
const invEl = document.getElementById('inventory');
const armorEl = document.getElementById('armorSlots');
const invOffhandEl = document.getElementById('invOffhand');
const cursorEl = document.getElementById('cursorItem');
const tooltipEl = document.getElementById('tooltip');
const cooldownBarEl = document.getElementById('cooldownBar');
const cooldownFillEl = document.getElementById('cooldownFill');
const offhandSlotEl = document.getElementById('offhandSlot');
/* Crosshair attack indicator: width is the 1.9 charge, the marker sits at the
   0.9 critical-hit threshold and the bar turns green once a crit is possible. */
function updateCooldownMeter(charge) {
  /* Hypixel (1.8.9) has no attack indicator; the arena keeps the 1.9 meter. */
  if (gameMode === 'bedwars') { cooldownBarEl.classList.remove('show', 'ready'); return; }
  const c = clamp(charge, 0, 1);
  if (c >= 0.999) { cooldownBarEl.classList.remove('show', 'ready'); return; }
  cooldownFillEl.style.width = (c * 100).toFixed(1) + '%';
  cooldownBarEl.classList.toggle('ready', c >= COMBAT_1_9_CONFIG.crit.minCharge);
  cooldownBarEl.classList.add('show');
}
let _lastOffhandUIKey = '';
function updateOffhandUI() {
  if (!offhandSlotEl) return;
  const id = player.offhand || null;
  const count = id ? Math.max(1, player.offhandCount || 1) : 0;
  const key = id ? (id + ':' + count) : '';
  if (key === _lastOffhandUIKey) return;
  _lastOffhandUIKey = key;
  const def = id ? ITEMS[id] : null;
  const has = !!def;
  offhandSlotEl.classList.toggle('show', has);
  const icon = offhandSlotEl.querySelector('.icon');
  if (icon) {
    if (!has) icon.style.backgroundImage = 'none';
    else {
      const t = def.tile, col = t % TPR, row = Math.floor(t / TPR);
      icon.style.backgroundImage = `url(${atlasURL})`;
      icon.style.backgroundPosition = `-${col * 32}px -${row * 32}px`;
      icon.style.backgroundSize = `${TPR * 32}px ${TPR * 32}px`;
    }
  }
  const cnt = offhandSlotEl.querySelector('.cnt');
  if (cnt) cnt.textContent = has && count > 1 ? count : '';
}
/* (off-hand durability/axe-disable UI removed with the shield) */
const bowChargeWrapEl = document.getElementById('bowChargeWrap');
const bowChargeFillEl = document.getElementById('bowChargeFill');
const hotbarSlots = [], invSlots = [], invHotSlots = [], armorSlots = [];
function makeSlotEl() { const d = document.createElement('div'); d.className = 'slot'; const ic = document.createElement('div'); ic.className = 'icon'; const cn = document.createElement('div'); cn.className = 'cnt'; d.appendChild(ic); d.appendChild(cn); return d; }
function attachSlotEvents(el, index, kind) {
  el.dataset.slotKind = kind; el.dataset.slotIndex = String(index);
  el.addEventListener('mousedown', e => { if ((e.button === 0 || e.button === 2) && (kind === 'inv' || kind === 'chest')) beginSlotDrag(kind, index, e.button); });
  el.addEventListener('click', e => {
    if (consumeSuppressedSlotClick('click')) return;
    if (kind === 'inv') { if (e.detail >= 2) gatherItem(index); else slotClick(index, e); }
    else if (kind === 'armor') armorSwapClick(index, e);
    else if (kind === 'offhand') offhandSlotClick(e);
  });
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (consumeSuppressedSlotClick('contextmenu')) return;
    if (kind === 'inv') rmbInventorySlot(index);
    else if (kind === 'offhand') rmbOffhandSlot();
  });
  el.addEventListener('mouseenter', () => { if (kind === 'offhand') showOffhandTooltip(); else showTooltip(index, kind); });
  el.addEventListener('mouseleave', hideTooltip);
  el.addEventListener('mousemove', positionTooltip);
}
for (let i = 0; i < 9; i++) { const el = makeSlotEl(); attachSlotEvents(el, i, 'inv'); hotbarEl.appendChild(el); hotbarSlots.push(el); }
for (let i = 0; i < 27; i++) { const el = makeSlotEl(); attachSlotEvents(el, 9 + i, 'inv'); invGridEl.appendChild(el); invSlots.push(el); }
for (let i = 0; i < 9; i++) { const el = makeSlotEl(); attachSlotEvents(el, i, 'inv'); invHotEl.appendChild(el); invHotSlots.push(el); }
for (let i = 0; i < 4; i++) { const el = makeSlotEl(); attachSlotEvents(el, i, 'armor'); armorEl.appendChild(el); armorSlots.push(el); }
if (invOffhandEl) attachSlotEvents(invOffhandEl, 0, 'offhand');

