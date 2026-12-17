/* ============================================================================
   4. RENDERER / SCENE  (direct render - no post-process chain)
   ========================================================================== */
const scene = new THREE.Scene();
const SKY_HORIZON = 0xc4dbf0;
scene.background = new THREE.Color(SKY_HORIZON);
scene.fog = new THREE.Fog(0xc4dbf0, 70, 175);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 600);
scene.add(camera);

const QUALITY = { maxPixelRatio: 2, shadowMapSize: 2048 };

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const SUN_DIR = new THREE.Vector3(0.42, 0.74, 0.30).normalize();
/* Outdoor rig, balanced like real daylight: the sun dominates, and everything
   not facing it is lit by blue skylight (hemisphere sky) plus a warm dirt
   bounce (hemisphere ground). The sun must stay several times stronger than
   all the fill together, otherwise the shaded side looks like a second sun
   and the shadows lose their depth. */
const hemi = new THREE.HemisphereLight(0xa9c9ee, 0x655840, 0.34); scene.add(hemi);
scene.add(new THREE.AmbientLight(0xa8c2e0, 0.05));
const sunLight = new THREE.DirectionalLight(0xffedc9, 2.9);
sunLight.position.copy(SUN_DIR).multiplyScalar(140);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(QUALITY.shadowMapSize, QUALITY.shadowMapSize);
sunLight.shadow.camera.near = 1; sunLight.shadow.camera.far = 220;
const SH = 22;
sunLight.shadow.camera.left = -SH; sunLight.shadow.camera.right = SH;
sunLight.shadow.camera.top = SH; sunLight.shadow.camera.bottom = -SH;
sunLight.shadow.bias = -0.00006; sunLight.shadow.normalBias = 0.022;
sunLight.shadow.camera.updateProjectionMatrix();
scene.add(sunLight); scene.add(sunLight.target);
const fillLight = new THREE.DirectionalLight(0x9bbce8, 0.12); fillLight.position.set(-SUN_DIR.x * 90, 40, -SUN_DIR.z * 90); scene.add(fillLight);
const bounceLight = new THREE.DirectionalLight(0xffd9a0, 0.08); bounceLight.position.set(SUN_DIR.x * 40, -30, SUN_DIR.z * 40); scene.add(bounceLight);

let renderScale = 0;
function applyRenderScale(scale) {
  const next = clamp(scale, 0.5, QUALITY.maxPixelRatio);
  if (Math.abs(next - renderScale) < 0.01) return;
  renderScale = next;
  renderer.setPixelRatio(renderScale);
  renderer.setSize(innerWidth, innerHeight);
}
applyRenderScale(Math.min(devicePixelRatio, QUALITY.maxPixelRatio));
/* Shadows are the most expensive part of every frame here: the sun follows
   the player, so the shadow map would otherwise be re-rendered at full scene
   cost 60 times a second. Refresh it every other frame instead - visually
   indistinguishable, roughly halves the shadow pass cost. */
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
function syncViewportVars() {
  /* iOS Safari treats 100vh as the largest possible viewport (URL-bar hidden),
     while the visible area is smaller. Mirror the *visible* viewport into CSS
     variables so centred panels and the HUD never end up behind browser chrome. */
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(vv ? vv.width : innerWidth));
  const h = Math.max(1, Math.round(vv ? vv.height : innerHeight));
  const top = Math.max(0, Math.round(vv ? vv.offsetTop : 0));
  const left = Math.max(0, Math.round(vv ? vv.offsetLeft : 0));
  const st = document.documentElement.style;
  st.setProperty('--app-vw', w + 'px');
  st.setProperty('--app-vh', h + 'px');
  st.setProperty('--app-top', top + 'px');
  st.setProperty('--app-left', left + 'px');
}
function resizeViewport() {
  syncViewportVars();
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
addEventListener('resize', resizeViewport);
addEventListener('orientationchange', () => setTimeout(resizeViewport, 120));

/* ---- Fullscreen ---------------------------------------------------------
   Landscape phones lose precious height to the browser chrome; a real
   fullscreen element also stops the page from being panned/scrolled away
   from the game. iPhone Safari has no element fullscreen at all, so the
   button stays visible there and explains the "Add to Home Screen" route. */
const fsBtnEl = document.getElementById('fsBtn');
const lobbyFsBtnEl = document.getElementById('lobbyFsBtn');
const uiToastEl = document.getElementById('uiToast');
let uiToastTimer = 0;
function showUiToast(html, ms = 4200) {
  if (!uiToastEl) return;
  uiToastEl.innerHTML = html;
  uiToastEl.classList.add('show');
  clearTimeout(uiToastTimer);
  uiToastTimer = setTimeout(() => uiToastEl.classList.remove('show'), ms);
}
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_IOS_STANDALONE = IS_IOS && (!!navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null; }
function fsSupported() { const el = document.documentElement; return !!(el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen); }
function updateFsButton() {
  if (!fsBtnEl) return;
  const active = !!fsElement() || IS_IOS_STANDALONE;
  /* Displayed on every device: on iPhone it opens an explanation instead. */
  fsBtnEl.style.display = '';
  fsBtnEl.classList.toggle('on', active);
  fsBtnEl.textContent = active ? 'EXIT' : 'FULL';
  fsBtnEl.title = active ? 'Exit fullscreen' : fsSupported() ? 'Toggle fullscreen' : 'How to play fullscreen';
  if (lobbyFsBtnEl) lobbyFsBtnEl.classList.toggle('on', active);
}
function showFullscreenHelp() {
  if (IS_IOS) {
    showUiToast('<b>iPhone fullscreen:</b> Safari does not allow web games to go fullscreen. Tap <b>Share</b> &rarr; <b>Add to Home Screen</b>, then open the game from your Home Screen.', 5200);
  } else {
    showUiToast('This browser does not support fullscreen.', 3200);
  }
}
function requestAppFullscreen(showHelp) {
  if (fsElement()) return;
  if (!fsSupported()) { if (showHelp) showFullscreenHelp(); return; }
  const el = document.documentElement;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen();
    if (p && typeof p.catch === 'function') p.catch(() => { if (showHelp) showFullscreenHelp(); });
  } catch (e) { if (showHelp) showFullscreenHelp(); }
}
function exitAppFullscreen() {
  try {
    const fn = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
    if (!fn) return;
    const p = fn.call(document);
    if (p && typeof p.catch === 'function') p.catch(() => { });
  } catch (e) { }
}
function toggleAppFullscreen() {
  if (fsElement()) { exitAppFullscreen(); return; }
  if (IS_IOS_STANDALONE) { showUiToast('This Home Screen app is already running fullscreen.', 2600); return; }
  requestAppFullscreen(true);
}
if (fsBtnEl) fsBtnEl.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggleAppFullscreen(); });
if (lobbyFsBtnEl) lobbyFsBtnEl.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggleAppFullscreen(); });
['fullscreenchange', 'webkitfullscreenchange', 'msfullscreenchange'].forEach(ev => document.addEventListener(ev, () => {
  updateFsButton();
  resizeViewport();
  setTimeout(resizeViewport, 120);
}));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', resizeViewport);
  window.visualViewport.addEventListener('scroll', syncViewportVars);
}
syncViewportVars();
updateFsButton();

