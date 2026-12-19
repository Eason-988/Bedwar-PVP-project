/* ============================================================================
   26. SHOP / UPGRADE SHOP / MATCH END
   ========================================================================== */
const shopEl = document.getElementById('shop');
const shopGridEl = document.getElementById('shopGrid');
const shopCatsEl = document.getElementById('shopCats');
const shopResEl = document.getElementById('shopRes');
const shopTipEl = document.getElementById('shopTip');

function getPlayerWoolId() { return 'b' + PLAYER_TEAM.wool; }
function paintAtlasIcon(el, tile, size) {
  /* `size` may be a number (px) or any CSS length, so shop icons can scale with
     the slot size instead of overflowing it on narrow phones. */
  const s = typeof size === 'number' ? size + 'px' : size;
  const col = tile % TPR, row = Math.floor(tile / TPR);
  el.style.width = s; el.style.height = s;
  el.style.backgroundImage = `url(${atlasURL})`;
  el.style.backgroundPosition = `calc(${-col} * (${s})) calc(${-row} * (${s}))`;
  el.style.backgroundSize = `calc(${TPR} * (${s})) calc(${TPR} * (${s}))`;
}
const CURRENCY = {
  iron_ingot: { cls: 'iron', label: 'Iron', tile: T.iron_ingot },
  gold_ingot: { cls: 'gold', label: 'Gold', tile: T.gold_ingot },
  emerald: { cls: 'emerald', label: 'Emerald', tile: 68 },
  diamond: { cls: 'diamond', label: 'Diamond', tile: 67 }
};
const RESOURCE_ORDER = ['iron_ingot', 'gold_ingot', 'emerald', 'diamond'];
/* Shop artwork scales with the responsive slot size (see --gslot) so a narrow
   iPhone never shows 32px icons crammed into 28px slots. */
const SHOP_ICON_SIZE = 'calc(var(--gslot, 50px) * 0.62)';
const SHOP_COIN_SIZE = 'clamp(6px, calc(var(--gslot, 50px) * 0.2), 10px)';
const SHOP_CAT_ICON_SIZE = 'clamp(14px, calc(var(--gslot, 50px) * 0.44), 22px)';

/* Hypixel Bed Wars item shop: classic solo/doubles prices. */
const SHOP_CATS = [
  {
    key: 'blocks', name: 'Blocks', icon: 'wool',
    items: [
      { dynamicWool: true, giveCount: 16, costId: 'iron_ingot', costCount: 4, desc: 'Cheap, quick and perfect for bridging or a first bed defence.' },
      { giveId: 'b26', giveCount: 16, costId: 'iron_ingot', costCount: 12, desc: 'Stained clay. A sturdy, blast-resistant bed defence.' },
      { giveId: 'b7', giveCount: 16, costId: 'gold_ingot', costCount: 4, desc: 'Oak wood. Solid defence, but axes tear through it.' },
      { giveId: 'b19', giveCount: 12, costId: 'iron_ingot', costCount: 24, desc: 'End stone. Survives explosions, but pickaxes break it fast.' },
      { giveId: 'b43', giveCount: 4, costId: 'iron_ingot', costCount: 12, desc: 'Reinforced glass. Blast-proof and see-through.' },
      { giveId: 'b28', giveCount: 16, costId: 'iron_ingot', costCount: 12, desc: 'Ladders. Climb walls and tower up without wasting blocks.' },
      { giveId: 'b17', giveCount: 4, costId: 'emerald', costCount: 4, desc: 'Obsidian. The strongest bed defence in the game.' }
    ]
  },
  {
    key: 'melee', name: 'Melee', icon: 'stone_sword',
    items: [
      { giveId: 'stone_sword', giveCount: 1, costId: 'iron_ingot', costCount: 10, desc: 'A reliable upgrade from your wooden sword.' },
      { giveId: 'iron_sword', giveCount: 1, costId: 'gold_ingot', costCount: 7, desc: 'Iron sword. Harder hits for the mid game.' },
      { giveId: 'diamond_sword', giveCount: 1, costId: 'emerald', costCount: 3, desc: 'Diamond sword. The strongest blade in the shop.' },
      { giveId: 'knockback_stick', giveCount: 1, costId: 'gold_ingot', costCount: 5, desc: 'Knockback I. Send enemies flying off the edge.' }
    ]
  },
  {
    key: 'armor', name: 'Armor', icon: 'iron_chest',
    items: [
      { armorSet: 'chainmail', costId: 'iron_ingot', costCount: 40, desc: 'Full chainmail set (4 pieces). Better than leather.' },
      { armorSet: 'iron', costId: 'gold_ingot', costCount: 12, desc: 'Full iron set (4 pieces). A strong mid-game upgrade.' },
      { armorSet: 'diamond', costId: 'emerald', costCount: 6, desc: 'Full diamond set (4 pieces). The best armour you can buy.' }
    ]
  },
  {
    key: 'tools', name: 'Tools', icon: 'iron_pickaxe',
    items: [
      { giveId: 'wood_axe', giveCount: 1, costId: 'iron_ingot', costCount: 10, desc: 'Wooden axe. Chop through wood defences.' },
      { giveId: 'stone_axe', giveCount: 1, costId: 'iron_ingot', costCount: 10, desc: 'Stone axe. A faster wood-breaking upgrade.' },
      { giveId: 'iron_axe', giveCount: 1, costId: 'gold_ingot', costCount: 3, desc: 'Iron axe. Strong damage and fast chopping.' },
      { giveId: 'diamond_axe', giveCount: 1, costId: 'gold_ingot', costCount: 6, desc: 'Diamond axe. The best axe available.' },
      { giveId: 'wood_pickaxe', giveCount: 1, costId: 'iron_ingot', costCount: 10, desc: 'Wooden pickaxe. Start breaking stone defences.' },
      { giveId: 'iron_pickaxe', giveCount: 1, costId: 'iron_ingot', costCount: 10, desc: 'Iron pickaxe. Mine through end stone quickly.' },
      { giveId: 'gold_pickaxe', giveCount: 1, costId: 'gold_ingot', costCount: 3, desc: 'Gold pickaxe. Very fast, but fragile.' },
      { giveId: 'diamond_pickaxe', giveCount: 1, costId: 'gold_ingot', costCount: 6, desc: 'Diamond pickaxe. The fastest way to break obsidian.' },
      { giveId: 'shears', giveCount: 1, costId: 'iron_ingot', costCount: 20, desc: 'Shears. Instantly cut through wool defences.' }
    ]
  },
  {
    key: 'ranged', name: 'Ranged', icon: 'bow',
    items: [
      { giveId: 'arrow', giveCount: 8, costId: 'gold_ingot', costCount: 2, desc: 'Eight arrows. Buy these before you buy a bow.' },
      { giveId: 'bow', giveCount: 1, costId: 'gold_ingot', costCount: 12, desc: 'A bow. Hold right-click to charge your shot.' },
      { giveId: 'bow_power1', giveCount: 1, costId: 'gold_ingot', costCount: 24, desc: 'Bow with Power I. Extra damage per arrow.' },
      { giveId: 'bow_power1_punch1', giveCount: 1, costId: 'emerald', costCount: 6, desc: 'Bow with Power I and Punch I. Knock enemies back.' }
    ]
  },
  {
    key: 'potions', name: 'Potions', icon: 'potion_speed',
    items: [
      { giveId: 'potion_speed', giveCount: 1, costId: 'emerald', costCount: 1, desc: 'Speed potion (30s). Rush across the map in seconds.' },
      { giveId: 'potion_jump', giveCount: 1, costId: 'emerald', costCount: 1, desc: 'Jump boost potion (30s). Leap onto enemy islands.' },
      { giveId: 'potion_invis', giveCount: 1, costId: 'emerald', costCount: 2, desc: 'Invisibility potion (20s). Sneak past defenders.' },
      { giveId: 'golden_apple', giveCount: 1, costId: 'gold_ingot', costCount: 3, desc: 'Golden Apple. Heals 4 HP, shields 4 more with Absorption (2 min) and adds Regeneration II (5s).' },
      { giveId: 'magic_milk', giveCount: 1, costId: 'gold_ingot', costCount: 4, desc: 'Magic Milk. Enemy traps ignore you for 30 seconds.' }
    ]
  },
  {
    key: 'utility', name: 'Utility', icon: 'b24',
    items: [
      { giveId: 'fireball', giveCount: 1, costId: 'iron_ingot', costCount: 40, desc: 'Fireball. Blast players and bridges apart.' },
      { giveId: 'b24', giveCount: 1, costId: 'gold_ingot', costCount: 4, desc: 'TNT. Light the fuse and blow a hole in their defence.' },
      { giveId: 'ender_pearl', giveCount: 1, costId: 'emerald', costCount: 4, desc: 'Ender pearl. Teleport straight to your target.' },
      { giveId: 'snowball', giveCount: 8, costId: 'iron_ingot', costCount: 12, desc: 'Eight snowballs. Knock enemies off bridges.' },
      { giveId: 'bridge_egg', giveCount: 1, costId: 'emerald', costCount: 2, desc: 'Bridge Egg. Throws a wool bridge along its path.' },
      { giveId: 'water_bucket', giveCount: 1, costId: 'gold_ingot', costCount: 2, desc: 'Water Bucket. Pour a static pool - catch a fall with it, or slow attackers.' },
      { giveId: 'sponge', giveCount: 1, costId: 'gold_ingot', costCount: 2, desc: 'Sponge. Soaks up every water block within 6 blocks.' }
    ]
  }
];
function getEntryGiveId(entry) { return entry.dynamicWool ? getPlayerWoolId() : entry.giveId; }
/* Hypixel-style Quick Buy tab: the items players rebuy all game, one click
   away. Entries are references to the real shop entries, so prices, stock
   checks and purchase logic stay in one place. */
function shopEntryByGiveId(id) {
  for (const c of SHOP_CATS) for (const it of c.items) if (it.giveId === id) return it;
  return null;
}
(function buildQuickBuy() {
  const blocks = SHOP_CATS[0].items;
  const picks = [
    blocks[0],                        // team wool
    shopEntryByGiveId('b7'),          // oak wood
    shopEntryByGiveId('stone_sword'),
    shopEntryByGiveId('iron_sword'),
    shopEntryByGiveId('iron_pickaxe'),
    shopEntryByGiveId('golden_apple'),
    shopEntryByGiveId('fireball'),
    shopEntryByGiveId('b24'),         // TNT
    shopEntryByGiveId('potion_speed')
  ].filter(Boolean);
  SHOP_CATS.unshift({ key: 'quick', name: 'Quick Buy', icon: 'iron_sword', items: picks });
})();
function getEntryIconId(entry) { return entry.armorSet ? entry.armorSet + '_chest' : getEntryGiveId(entry); }
function getEntryName(entry) { return entry.armorSet ? (cap(entry.armorSet) + ' Armor') : ITEMS[getEntryGiveId(entry)].name; }
function getEntryCount(entry) { return entry.armorSet ? 4 : entry.giveCount; }
function getSetTier(entry) { return ARMOR_TIERS.findIndex(t => t.key === entry.armorSet) + 1; }
function isEntryOwned(entry) {
  if (!entry.armorSet) return false;
  const tier = getSetTier(entry);
  return ARMOR_SLOT_ORDER.every(slot => { const cur = player.armor[slot]; return cur && ITEMS[cur] && ITEMS[cur].tier >= tier; });
}
let shopCatIndex = 0;
const shopSlotEls = [];
let _shopBuilt = false;
/* Set when a GUI is opened from a touch button. The synthetic click that
   follows the opening tap can otherwise land on the panel and instantly buy
   or close something before the player even sees it. */
let shopOpenedAt = 0;
let upgradeOpenedAt = 0;
const GUI_TAP_GUARD_MS = 380;
function fillResourceBar(el) {
  el.innerHTML = '';
  for (const id of RESOURCE_ORDER) {
    const meta = CURRENCY[id];
    const row = document.createElement('div'); row.className = 'res ' + meta.cls;
    const ic = document.createElement('div'); ic.className = 'ico'; paintAtlasIcon(ic, meta.tile, 14);
    row.appendChild(ic);
    const val = document.createElement('span'); val.textContent = countItem(id); row.appendChild(val);
    el.appendChild(row);
  }
}
function buildShopUI() {
  shopCatsEl.innerHTML = '';
  SHOP_CATS.forEach((cat, idx) => {
    const btn = document.createElement('div');
    btn.className = 'cat-btn' + (idx === shopCatIndex ? ' active' : '');
    const ic = document.createElement('div'); ic.className = 'ico';
    const iconId = cat.icon === 'wool' ? getPlayerWoolId() : cat.icon;
    const idef = ITEMS[iconId]; if (idef) paintAtlasIcon(ic, idef.tile, SHOP_CAT_ICON_SIZE);
    btn.appendChild(ic);
    const lb = document.createElement('span'); lb.textContent = cat.name; btn.appendChild(lb);
    btn.title = 'View ' + cat.name;
    btn.addEventListener('click', () => { if (shopCatIndex === idx) return; shopCatIndex = idx; buildShopUI(); });
    shopCatsEl.appendChild(btn);
  });

  shopGridEl.innerHTML = ''; shopSlotEls.length = 0;
  for (let i = 0; i < 27; i++) {
    const slot = document.createElement('div'); slot.className = 'gui-slot';
    shopGridEl.appendChild(slot);
  }
  const cat = SHOP_CATS[shopCatIndex];
  cat.items.forEach((entry, i) => {
    const slot = shopGridEl.children[i]; if (!slot) return;
    const def = ITEMS[getEntryIconId(entry)]; if (!def) return;
    slot.classList.add('item');
    const ic = document.createElement('div'); ic.className = 'ico'; paintAtlasIcon(ic, def.tile, SHOP_ICON_SIZE); slot.appendChild(ic);
    const count = getEntryCount(entry);
    if (count > 1) { const c = document.createElement('div'); c.className = 'cnt'; c.textContent = count; slot.appendChild(c); }
    const meta = CURRENCY[entry.costId];
    const price = document.createElement('div'); price.className = 'price ' + meta.cls;
    const ci = document.createElement('div'); ci.className = 'ci'; paintAtlasIcon(ci, meta.tile, SHOP_COIN_SIZE); price.appendChild(ci);
    const amt = document.createElement('span'); amt.textContent = entry.costCount; price.appendChild(amt);
    slot.appendChild(price);
    slot.addEventListener('click', () => { if (performance.now() - shopOpenedAt < GUI_TAP_GUARD_MS) return; buyItem(entry); });
    slot.addEventListener('mouseenter', e => showShopTip(entry, e));
    slot.addEventListener('mousemove', moveShopTip);
    slot.addEventListener('mouseleave', hideShopTip);
    shopSlotEls.push({ el: slot, entry });
  });
  fillResourceBar(shopResEl);
  updateShopUI();
}
function showShopTip(entry, e) {
  if (!ITEMS[getEntryIconId(entry)]) return;
  const meta = CURRENCY[entry.costId];
  const count = getEntryCount(entry);
  const owned = isEntryOwned(entry);
  const enough = countItem(entry.costId) >= entry.costCount;
  let html = `<div class="st-name">${getEntryName(entry)}</div>`;
  if (entry.armorSet) html += `<div class="st-meta">Full set &middot; Helmet, Chestplate, Leggings &amp; Boots</div>`;
  else if (count > 1) html += `<div class="st-meta">Quantity: ${count}</div>`;
  if (entry.desc) html += `<div class="st-desc">${entry.desc}</div>`;
  html += `<div class="st-cost">Cost: <b class="cur-${meta.cls}">${entry.costCount} ${meta.label}</b></div>`;
  html += `<div class="st-hint">${owned ? 'Already owned' : enough ? 'Click to purchase' : 'Not enough ' + meta.label}</div>`;
  shopTipEl.innerHTML = html;
  shopTipEl.style.display = 'block';
  moveShopTip(e);
}
function moveShopTip(e) {
  if (shopTipEl.style.display !== 'block') return;
  const rect = shopTipEl.getBoundingClientRect();
  let x = e.clientX + 16, y = e.clientY + 16;
  if (x + rect.width > innerWidth - 8) x = e.clientX - rect.width - 12;
  if (y + rect.height > innerHeight - 8) y = e.clientY - rect.height - 12;
  shopTipEl.style.left = Math.max(4, x) + 'px'; shopTipEl.style.top = Math.max(4, y) + 'px';
}
function hideShopTip() { shopTipEl.style.display = 'none'; }
function updateShopUI() {
  for (const { el, entry } of shopSlotEls) {
    const owned = isEntryOwned(entry);
    const have = countItem(entry.costId);
    el.classList.toggle('disabled', owned || have < entry.costCount);
    const priceEl = el.querySelector('.price');
    if (priceEl) {
      if (owned) { priceEl.className = 'price maxed'; priceEl.textContent = 'OWNED'; }
      else {
        const meta = CURRENCY[entry.costId];
        priceEl.className = 'price ' + meta.cls;
        priceEl.textContent = '';
        const ci = document.createElement('div'); ci.className = 'ci'; paintAtlasIcon(ci, meta.tile, 10); priceEl.appendChild(ci);
        const amt = document.createElement('span'); amt.textContent = entry.costCount; priceEl.appendChild(amt);
      }
    }
  }
  fillResourceBar(shopResEl);
}
function buyItem(entry) {
  const meta = CURRENCY[entry.costId];
  if (entry.armorSet) {
    const tier = getSetTier(entry);
    if (isEntryOwned(entry)) { showMessage('You already have equal or better armour', '#ffcc44'); return; }
    if (countItem(entry.costId) < entry.costCount) { showMessage('Not enough ' + meta.label, '#ff6666'); return; }
    consumeItem(entry.costId, entry.costCount);
    for (const slot of ARMOR_SLOT_ORDER) {
      const cur = player.armor[slot];
      if (!cur || ITEMS[cur].tier < tier) player.armor[slot] = entry.armorSet + '_' + slot;
    }
    updateArmorTier(); applyPlayerArmorToModel(playerModel); applyPlayerArmorToModel(invPreviewModel);
    updateHealthBar(); updateUI(); updateShopUI();
    showMessage('Purchased ' + getEntryName(entry), '#7fe0a0');
    SFX.buy();
    return;
  }
  const def = ITEMS[getEntryIconId(entry)]; if (!def) return;
  if (countItem(entry.costId) < entry.costCount) { showMessage('Not enough ' + meta.label, '#ff6666'); return; }
  consumeItem(entry.costId, entry.costCount);
  addItem(getEntryGiveId(entry), entry.giveCount);
  showMessage('Purchased ' + def.name, '#7fe0a0');
  SFX.buy();
  updateShopUI();
}
function rebuildShopForTeam() { if (_shopBuilt) buildShopUI(); }
function openShop() { if (chestOpen) closeChest(); shopOpen = true; shopOpenedAt = performance.now(); shopEl.classList.add('open'); shopEl.scrollTop = 0; document.exitPointerLock(); if (!_shopBuilt) { _shopBuilt = true; buildShopUI(); } updateShopUI(); updateInstructionVisibility(); }
function closeShop() { shopOpen = false; shopEl.classList.remove('open'); hideShopTip(); if (!player.eliminated && !player.spectator && NET.started) requestGamePointerLock(); updateInstructionVisibility(); }
document.getElementById('shopClose').addEventListener('click', () => { if (performance.now() - shopOpenedAt < GUI_TAP_GUARD_MS) return; closeShop(); });

const upgradeShopEl = document.getElementById('upgradeShop');
const upgradeGridEl = document.getElementById('upgradeGrid');
const upgradeResEl = document.getElementById('upgradeRes');
const UPGRADE_DEFS = [
  { key: 'sharpness', name: 'Sharpened Swords', icon: 'iron_sword', max: 1, costs: [4], tiers: ['Sharpness I'], desc: 'Your team\'s swords gain Sharpness I (+1.25 damage).' },
  { key: 'protection', name: 'Reinforced Armor', icon: 'iron_chest', max: 4, costs: [2, 4, 8, 16], tiers: ['Protection I', 'Protection II', 'Protection III', 'Protection IV'], desc: 'All damage taken by your team is reduced by 4% per tier.' },
  { key: 'haste', name: 'Maniac Miner', icon: 'gold_pickaxe', max: 2, costs: [2, 4], tiers: ['Haste I', 'Haste II'], desc: 'Your team mines blocks 20% faster per tier.' },
  { key: 'healPool', name: 'Heal Pool', icon: 'team_heal_pool', max: 1, costs: [3], tiers: ['Regeneration'], desc: 'Regenerate health while you stay near your own base island.' },
  { key: 'ironForge', name: 'Iron Forge', icon: 'team_iron_forge', max: 4, costs: [2, 4, 6, 8], tiers: ['+50% speed', '+100% speed', '+150% speed', '+200% speed'], desc: 'Your team\'s iron and gold generators run faster.' }
];
/* New upgrade keys must exist on every team object: applyTeamUpgrade ignores
   unknown keys, and several match resets rebuild the object with only the
   original three. Normalise lazily instead of touching those files. */
function ensureTeamUpgradeKeys(teamName) {
  const tu = teamUpgrades[teamName];
  if (!tu) return null;
  for (const up of UPGRADE_DEFS) if (!(up.key in tu)) tu[up.key] = 0;
  return tu;
}
const _baseApplyTeamUpgrade = applyTeamUpgrade;
applyTeamUpgrade = function (teamName, key, lvl) {
  ensureTeamUpgradeKeys(teamName);
  return _baseApplyTeamUpgrade(teamName, key, lvl);
};
ensureTeamUpgradeKeys(PLAYER_TEAM.name);
let _upgradeBuilt = false;
const upgradeSlotEls = [];
function buildUpgradeUI() {
  upgradeGridEl.innerHTML = ''; upgradeSlotEls.length = 0;
  for (let i = 0; i < 27; i++) { const slot = document.createElement('div'); slot.className = 'gui-slot'; upgradeGridEl.appendChild(slot); }
  UPGRADE_DEFS.forEach((up, i) => {
    const slot = upgradeGridEl.children[i]; if (!slot) return;
    slot.classList.add('item');
    const def = ITEMS[up.icon]; if (!def) return;
    const ic = document.createElement('div'); ic.className = 'ico'; paintAtlasIcon(ic, def.tile, SHOP_ICON_SIZE); slot.appendChild(ic);
    const price = document.createElement('div'); price.className = 'price diamond'; slot.appendChild(price);
    slot.addEventListener('click', () => { if (performance.now() - upgradeOpenedAt < GUI_TAP_GUARD_MS) return; buyUpgrade(up); });
    slot.addEventListener('mouseenter', e => showUpgradeTip(up, e));
    slot.addEventListener('mousemove', moveShopTip);
    slot.addEventListener('mouseleave', hideShopTip);
    upgradeSlotEls.push({ el: slot, up, price });
  });
  fillResourceBar(upgradeResEl);
  updateUpgradeUI();
}
function showUpgradeTip(up, e) {
  const lvl = teamUpgrades[PLAYER_TEAM.name][up.key] || 0;
  const maxed = lvl >= up.max;
  const cost = maxed ? 0 : up.costs[lvl];
  let html = `<div class="st-name">${up.name}</div>`;
  html += `<div class="st-meta">Tier: ${lvl} / ${up.max}${lvl > 0 ? ' &middot; ' + up.tiers[lvl - 1] : ''}</div>`;
  html += `<div class="st-desc">${up.desc}</div>`;
  if (maxed) html += `<div class="st-cost"><b class="cur-gold">MAXED OUT</b></div>`;
  else html += `<div class="st-cost">Cost: <b class="cur-diamond">${cost} Diamond${cost > 1 ? 's' : ''}</b></div>`;
  html += `<div class="st-hint">${maxed ? 'Your team already has this maxed' : countItem('diamond') >= cost ? 'Click to upgrade your team' : 'Not enough Diamonds'}</div>`;
  shopTipEl.innerHTML = html;
  shopTipEl.style.display = 'block';
  moveShopTip(e);
}
function updateUpgradeUI() {
  const tu = teamUpgrades[PLAYER_TEAM.name];
  for (const { el, up, price } of upgradeSlotEls) {
    const lvl = tu[up.key] || 0; const maxed = lvl >= up.max;
    price.innerHTML = '';
    if (maxed) { price.className = 'price maxed'; price.textContent = 'MAX'; }
    else {
      const cost = up.costs[lvl];
      price.className = 'price diamond';
      const ci = document.createElement('div'); ci.className = 'ci'; paintAtlasIcon(ci, ITEMS.diamond.tile, SHOP_COIN_SIZE); price.appendChild(ci);
      const amt = document.createElement('span'); amt.textContent = cost; price.appendChild(amt);
    }
    el.classList.toggle('disabled', !maxed && countItem('diamond') < up.costs[lvl]);
    el.classList.toggle('maxed', maxed);
  }
  fillResourceBar(upgradeResEl);
}
function buyUpgrade(up) {
  const tu = ensureTeamUpgradeKeys(PLAYER_TEAM.name); const lvl = tu[up.key] || 0;
  if (lvl >= up.max) { showMessage(up.name + ' is already maxed!', '#ffcc44'); return; }
  const cost = up.costs[lvl];
  if (countItem('diamond') < cost) { showMessage('Not enough Diamonds', '#ff6666'); return; }
  consumeItem('diamond', cost); tu[up.key] = lvl + 1;
  const newLevel = tu[up.key];
  /* Broadcast the team-wide purchase. Applying locally first keeps the buyer
     responsive; the message is idempotent (max level wins) for everyone else. */
  netSend({ t: 'tupg', team: PLAYER_TEAM.name, key: up.key, lvl: newLevel });
  if (NET.mode === 'host') publishLobbyStateSoon();
  showMessage(up.name + ' upgraded to Tier ' + newLevel + '!', '#c060ff');
  addEventMessage(`<b style="color:#c060ff">${PLAYER_TEAM.name}</b> bought <b>${up.name} ${newLevel}</b>`, '#c060ff');
  SFX.upgrade();
  updateUpgradeUI();
  applyPlayerArmorToModel(playerModel); applyPlayerArmorToModel(invPreviewModel);
  setFPArm(currentSkinTex, currentSkinSlim);
  currentItemKey = null; updateItemMesh();
  effectDisplayKey = '';
  for (const rp of remotePlayers) if (rp.teamName === PLAYER_TEAM.name) rp.refreshTeamUpgradeVisuals();
}
function openUpgradeShop() { if (chestOpen) closeChest(); upgradeOpen = true; upgradeOpenedAt = performance.now(); upgradeShopEl.classList.add('open'); document.exitPointerLock(); if (!_upgradeBuilt) { _upgradeBuilt = true; buildUpgradeUI(); } updateUpgradeUI(); updateInstructionVisibility(); }
function closeUpgradeShop() { upgradeOpen = false; upgradeShopEl.classList.remove('open'); hideShopTip(); if (!player.eliminated && !player.spectator && NET.started) requestGamePointerLock(); updateInstructionVisibility(); }
document.getElementById('upgradeClose').addEventListener('click', () => { if (performance.now() - upgradeOpenedAt < GUI_TAP_GUARD_MS) return; closeUpgradeShop(); });

let matchEvolved = false;
function checkMatchEnd() {
  if (matchEvolved || matchStarting) return;
  if (!NET.started) return;
  /* Empty teams must not keep the match alive forever: only teams that
     actually have a player in the room can win or lose. A solo test session
     also never shows a victory screen instantly. */
  const participants = [];
  for (const team of TEAMS) {
    let hasMember = team.name === PLAYER_TEAM.name;
    for (const rp of remotePlayers) if (rp.teamName === team.name) hasMember = true;
    if (hasMember) participants.push(team);
  }
  if (participants.length < 2) return;
  if (gameMode === 'pvp') {
    /* The host owns the authoritative scoreboard, so it alone declares the
       arena winner and echoes the result to every client. */
    if (NET.mode !== 'host') return;
    let best = null, bestKills = PVP_KILL_TARGET - 1;
    for (const team of participants) {
      const k = (teamStats[team.name] || { kills: 0 }).kills;
      if (k > bestKills) { bestKills = k; best = team; }
    }
    if (best) {
      matchEvolved = true;
      netSend({ t: 'end', winner: best.name });
      addEventMessage(`<b>Match ended.</b> Winner: <b>${best.name}</b>`, '#88ccff');
      try { showMatchResult(best.name); } catch (e) { }
    }
    return;
  }
  const aliveTeams = new Set();
  for (const team of participants) {
    const bedBroken = teamBedBroken[team.name];
    let hasAlive = false;
    if (team.name === PLAYER_TEAM.name) hasAlive = !player.eliminated;
    for (const rp of remotePlayers) { if (rp.teamName === team.name && (rp.alive || rp._optDead)) hasAlive = true; }
    if (!(bedBroken && !hasAlive)) aliveTeams.add(team.name);
  }
  if (aliveTeams.size === 1) {
    const winner = [...aliveTeams][0];
    matchEvolved = true;
    addEventMessage(`<b>Match ended.</b> Winner: <b>${winner}</b>`, '#88ccff');
    try { showMatchResult(winner); } catch (e) { }
    /* The host is authoritative for the return-to-lobby timing; clients that
       missed the local check still get the result screen from this. */
    if (NET.mode === 'host') netSend({ t: 'end', winner });
  }
}

