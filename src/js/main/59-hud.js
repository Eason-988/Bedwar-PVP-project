/* ============================================================================
   21. HUD
   ========================================================================== */
const HEART_PATTERN = ["0110110", "1111111", "1111111", "1111111", "0111110", "0011100", "0001000"];
function drawHeart(ctx, x, y, size, color) { ctx.fillStyle = color; const px = size / 7; for (let row = 0; row < 7; row++) for (let col = 0; col < 7; col++) if (HEART_PATTERN[row][col] === '1') ctx.fillRect(x + col * px, y + row * px, px + 0.5, px + 0.5); }
const SHIELD_PATTERN = [".########.", "##########", "##########", "##########", "##########", ".########.", "..######..", "...####...", "....##...."];
function drawShield(ctx, x, y, size, filled, outlineOnly) {
  const rows = SHIELD_PATTERN.length; const px = size / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < SHIELD_PATTERN[r].length; c++) {
    if (SHIELD_PATTERN[r][c] !== '#') continue;
    let edge = false;
    if (r === 0 || r === rows - 1) edge = true;
    else if (c === 0 || c === SHIELD_PATTERN[r].length - 1) edge = true;
    else if (SHIELD_PATTERN[r - 1][c] !== '#') edge = true;
    else if (SHIELD_PATTERN[r + 1][c] !== '#') edge = true;
    if (edge) { ctx.fillStyle = '#888888'; ctx.fillRect(x + c * px, y + r * px, px + 0.4, px + 0.4); }
    else if (filled) { ctx.fillStyle = '#e8e8e8'; ctx.fillRect(x + c * px, y + r * px, px + 0.4, px + 0.4); }
    else if (!outlineOnly) { ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x + c * px, y + r * px, px + 0.4, px + 0.4); }
  }
}
const healthCanvasEl = document.getElementById('healthCanvas');
const armorCanvasEl = document.getElementById('armorCanvas');
const absorptionCanvasEl = document.getElementById('absorptionCanvas');
let lastHealthKey = '';
/* Absorption (golden apple) is a second row of yellow hearts ABOVE the normal
   HP bar, like vanilla: extra HP must stay visible even at full health, which
   the old same-row drawing could never show (10 red hearts already fill it). */
function drawAbsorptionRow(absorption) {
  const c = absorptionCanvasEl; const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  c.style.display = absorption > 0 ? 'block' : 'none';
  if (absorption <= 0) return;
  const hearts = 10, heartSize = 18, gap = 4;
  const startX = 2; const startY = (c.height - heartSize) / 2;
  const capped = Math.min(absorption, hearts * 2);
  for (let i = 0; i < hearts; i++) {
    const inSlot = Math.max(0, Math.min(capped - i * 2, 2));
    if (inSlot <= 0) continue;
    const x = startX + i * (heartSize + gap);
    drawHeart(ctx, x - 1, startY - 1, heartSize + 2, '#4a3400');
    if (inSlot >= 2) drawHeart(ctx, x, startY, heartSize, '#ffd966');
    else { ctx.save(); ctx.beginPath(); ctx.rect(x, startY, heartSize / 2, heartSize); ctx.clip(); drawHeart(ctx, x, startY, heartSize, '#ffd966'); ctx.restore(); }
    ctx.fillStyle = 'rgba(255,250,180,0.55)';
    ctx.fillRect(x + heartSize * 0.2, startY + heartSize * 0.1, heartSize * 0.25, heartSize * 0.2);
  }
}
function updateHealthBar() {
  /* While following a player the bars describe that player. armourPointsFor()
     keeps the local combat maths untouched. */
  const viewed = spectatorViewEntity();
  const health = viewed ? Math.max(0, viewed.health || 0) : player.health;
  const absorption = viewed ? Math.max(0, viewed.absorption || 0) : player.absorption;
  const armorPoints = viewed ? armorPointsFor(viewed.armor) : getArmorPoints();
  const key = health + '|' + absorption + '|' + armorPoints;
  if (key === lastHealthKey) return;
  lastHealthKey = key;
  const c = healthCanvasEl; const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  const hearts = 10, heartSize = 18, gap = 4;
  const startX = 2; const startY = (c.height - heartSize) / 2;
  for (let i = 0; i < hearts; i++) {
    const x = startX + i * (heartSize + gap);
    const slotStart = i * 2;
    const redIn = Math.max(0, Math.min(health - slotStart, 2));
    drawHeart(ctx, x, startY, heartSize, '#3a0000');
    if (redIn >= 2) { drawHeart(ctx, x, startY, heartSize, '#ff2222'); ctx.fillStyle = 'rgba(255,150,150,0.5)'; ctx.fillRect(x + heartSize * 0.2, startY + heartSize * 0.1, heartSize * 0.25, heartSize * 0.2); }
    else if (redIn >= 1) { ctx.save(); ctx.beginPath(); ctx.rect(x, startY, heartSize / 2, heartSize); ctx.clip(); drawHeart(ctx, x, startY, heartSize, '#ff2222'); ctx.restore(); }
  }
  drawAbsorptionRow(absorption);
  const ca = armorCanvasEl; const actx2 = ca.getContext('2d');
  actx2.clearRect(0, 0, ca.width, ca.height);
  const fullShields = Math.floor(armorPoints / 2);
  const halfShield = armorPoints % 2 === 1;
  const totalIcons = Math.min(10, fullShields + (halfShield ? 1 : 0));
  const iconSize = 16, iconGap = 2;
  const aStartX = 2; const aStartY = (ca.height - iconSize) / 2;
  for (let i = 0; i < totalIcons; i++) {
    const x = aStartX + i * (iconSize + iconGap);
    if (i < fullShields) drawShield(actx2, x, aStartY, iconSize, true, false);
    else { drawShield(actx2, x, aStartY, iconSize, false, false); actx2.save(); actx2.beginPath(); actx2.rect(x, aStartY, iconSize / 2, iconSize); actx2.clip(); drawShield(actx2, x, aStartY, iconSize, true, false); actx2.restore(); }
  }
}
const effectDisplayEl = document.getElementById('effectDisplay');
let effectDisplayTimer = 0;
let effectDisplayKey = '';
function updateEffectDisplay(dt) {
  effectDisplayTimer += dt;
  if (effectDisplayTimer < 0.2) return;
  effectDisplayTimer = 0;
  let html = ''; let has = false;
  if (player.effects.speed > 0) { html += `<span style="color:#60d0ff">SPEED ${Math.ceil(player.effects.speed)}s</span>`; has = true; }
  if (player.effects.jump > 0) { html += `<span style="color:#60ff80">JUMP ${Math.ceil(player.effects.jump)}s</span>`; has = true; }
  if (player.effects.invis > 0) { html += `<span style="color:#c060ff">INVIS ${Math.ceil(player.effects.invis)}s</span>`; has = true; }
  if (player.effects.slowness > 0) { html += `<span style="color:#8fa8cf">SLOW ${Math.ceil(player.effects.slowness)}s</span>`; has = true; }
  if (player.effects.fatigue > 0) { html += `<span style="color:#b8a06a">FATIGUE ${Math.ceil(player.effects.fatigue)}s</span>`; has = true; }
  if (player.effects.trapImmune > 0) { html += `<span style="color:#f0f0f0">TRAP IMMUNE ${Math.ceil(player.effects.trapImmune)}s</span>`; has = true; }
  const blindEl = document.getElementById('blindOverlay');
  if (blindEl) blindEl.classList.toggle('show', player.effects.blindness > 0);
  if (player.absorptionTimer > 0) { html += `<span style="color:#ffd966">ABSORB ${Math.ceil(player.absorptionTimer)}s</span>`; has = true; }
  if (player.regenTimer > 0) { html += `<span style="color:#ff9ad0">REGEN ${Math.ceil(player.regenTimer)}s</span>`; has = true; }
  if (player.spawnProtection > 0) { html += `<span style="color:#7ff5e8">SHIELD ${Math.ceil(player.spawnProtection)}s</span>`; has = true; }
  const tu = teamUpgrades[PLAYER_TEAM.name];
  if (tu && tu.sharpness > 0) { html += `<span style="color:#c060ff">SHARP ${tu.sharpness}</span>`; has = true; }
  if (tu && tu.protection > 0) { html += `<span style="color:#7ff5e8">PROT ${tu.protection}</span>`; has = true; }
  if (tu && tu.haste > 0) { html += `<span style="color:#ffd966">HASTE ${tu.haste}</span>`; has = true; }
  const key = has ? html : '';
  if (key === effectDisplayKey) return;
  effectDisplayKey = key;
  if (has) { effectDisplayEl.innerHTML = html; effectDisplayEl.classList.add('show'); }
  else effectDisplayEl.classList.remove('show');
}

