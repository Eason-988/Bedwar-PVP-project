/* ============================================================================
   20b. XP & LEVEL PROGRESSION
   ----------------------------------------------------------------------------
   Every player has a level derived from XP. The local profile persists in
   localStorage (`vbw_profile`) across matches; remote players broadcast their
   level in the state keyframe so nametags can show it. XP is earned for kills,
   final kills, bed breaks, dragons/mobs, survival time and winning.
   ========================================================================== */
const XP_LEVEL_BASE = 100;
const PROFILE = { xp: 0, level: 0 };
/* Levels start at 1: 0 XP is Lv 1, 100 XP is Lv 2, 400 XP is Lv 3, ... */
function levelFromXp(xp) { return Math.floor(Math.sqrt(Math.max(0, xp) / XP_LEVEL_BASE)) + 1; }
function xpForLevel(level) { const l = Math.max(0, level - 1); return XP_LEVEL_BASE * l * l; }
function xpProgress(xp) {
  const level = levelFromXp(xp);
  const cur = xpForLevel(level), next = xpForLevel(level + 1);
  const need = Math.max(1, next - cur);
  const into = clamp(xp - cur, 0, need);
  return { level, into, need, frac: into / need };
}
function loadProfile() {
  try {
    const raw = localStorage.getItem('vbw_profile');
    if (raw) { const p = JSON.parse(raw); PROFILE.xp = Math.max(0, Math.floor(p.xp) || 0); }
  } catch (e) { }
  PROFILE.level = levelFromXp(PROFILE.xp);
}
function saveProfile() {
  try { localStorage.setItem('vbw_profile', JSON.stringify({ xp: PROFILE.xp })); } catch (e) { }
}
loadProfile();
function playerLevel() { return PROFILE.level; }
/* Bots get a level from their difficulty so the nametag reads consistently. */
function botLevelForDifficulty(diff) { return 2 + clamp(diff | 0, 0, 3) * 3; }
let _xpUiKey = '';
function updateXpBar(force) {
  const p = xpProgress(PROFILE.xp);
  const key = p.level + '|' + p.into + '|' + p.need;
  if (!force && key === _xpUiKey) return;
  _xpUiKey = key;
  const lvlEl = document.getElementById('xpLevel');
  const fillEl = document.getElementById('xpFill');
  if (lvlEl) lvlEl.textContent = 'Lv ' + p.level;
  if (fillEl) fillEl.style.width = (p.frac * 100).toFixed(1) + '%';
  if (typeof updateScoreboard === 'function') updateScoreboard();
}
function addXp(amount, reason) {
  const n = Math.max(0, Math.round(amount || 0));
  if (!n) return;
  const before = levelFromXp(PROFILE.xp);
  PROFILE.xp += n;
  const after = levelFromXp(PROFILE.xp);
  PROFILE.level = after;
  saveProfile();
  updateXpBar();
  if (after > before) {
    showMessage('LEVEL UP · Lv ' + after, '#ffd966');
    try { SFX.upgrade(); } catch (e) { }
  } else if (reason) {
    showMessage('+' + n + ' XP · ' + reason, '#7fe0a0');
  }
}
/* Compact sidebar block, appended by matchInfoHTML() (65b). */
function xpSidebarHTML() {
  const p = xpProgress(PROFILE.xp);
  return `<div class="sb-row sb-info"><span>Lv ${p.level}</span><span class="sb-stats">${p.into}/${p.need} XP</span></div>` +
    `<div class="sb-xpbar"><div class="sb-xpfill" style="width:${(p.frac * 100).toFixed(1)}%"></div></div>`;
}
updateXpBar(true);
