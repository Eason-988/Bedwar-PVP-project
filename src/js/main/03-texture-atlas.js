/* ============================================================================
   2. TEXTURE ATLAS
   ========================================================================== */
const TPR = 16, TS = 16, ATLAS = 256;
const acv = document.createElement('canvas'); acv.width = acv.height = ATLAS;
const actx = acv.getContext('2d'); actx.imageSmoothingEnabled = false;
function paintTile(i, fn) { const x = (i % TPR) * TS, y = Math.floor(i / TPR) * TS; actx.save(); actx.translate(x, y); fn(); actx.restore(); }
function noiseTile(colors, seed) { const rnd = mulberry32(seed); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = colors[(rnd() * colors.length) | 0]; actx.fillRect(x, y, 1, 1); } }
const T = { grass_top: 0, dirt: 1, grass_side: 2, stone: 3, cobble: 4, sand: 5, log_side: 6, log_top: 7, planks: 8, leaves: 9, wool_red: 10, wool_blue: 11, wool_green: 12, wool_yellow: 13, bed_top_red: 14, bed_top_blue: 15, bed_top_green: 16, bed_top_yellow: 17, bed_side_red: 18, bed_side_blue: 19, bed_side_green: 20, bed_side_yellow: 21, obsidian: 22, iron_block: 23, endstone: 24, gold_block: 25, vending: 26, diamond_block: 27, emerald_block: 28, wool_white: 29, iron_ingot: 30, gold_ingot: 31, stained_clay: 98, glass: 99, ladder: 100, upgrade_machine: 102,
  sandstone_side: 103, sandstone_top: 104, cactus_side: 105, cactus_top: 106, ice: 107, snow: 108, packed_ice: 109, jungle_log_side: 110, jungle_log_top: 111, jungle_leaves: 112, stone_bricks: 113, mossy_cobble: 114, marble: 115, dark_planks: 116, spruce_planks: 117, fireball: 121, ender_pearl: 122,
  chest_top: 123, chest_side: 124, chest_front: 125, ender_chest_top: 126, ender_chest_side: 127, ender_chest_front: 128,
  dark_oak_log_top: 129, dark_oak_log_side: 130, compass: 140, spectatorExit: 141, barrier: 142,
  prismarine: 143, quartz: 144, bricks: 145, glowstone: 146,
  golden_apple: 150, magic_milk: 151, bridge_egg: 152, snowball: 153, team_heal_pool: 154, team_iron_forge: 155,
  lapis: 156, purpur: 157, sea_lantern: 158, redstone_lamp: 159, bookshelf: 160, amethyst: 161,
  water: 162, sponge: 163, water_bucket: 164, team_dream_defender: 165, team_bed_bug: 166 };
const ITEM_START = 32;
const PAL = { grass: ['#5d9c3f', '#579437', '#66a847', '#4f8c30'], dirt: ['#866043', '#7d5a3e', '#8f6a4b', '#78553a'], stone: ['#7f7f7f', '#787878', '#888888', '#727272'], sand: ['#dbd3a0', '#d5cc96', '#e2daa8', '#cfc78e'], end: ['#dbde9e', '#d0d394', '#e5e8a8', '#c8cb8c'], leaf: ['#3d6b28', '#345c22', '#457a2e', '#2c4f1c'], obsid: ['#1a1024', '#221535', '#150c1e', '#2a1a40'], ironb: ['#d8d8d8', '#c8c8c8', '#e8e8e8', '#bcbcbc'], log: ['#7a5a34', '#6b4f2c', '#856540', '#5e4527'], plank: ['#b08a52', '#a67f4a', '#bb945b', '#9c7743'] };
paintTile(T.grass_top, () => noiseTile(PAL.grass, 1)); paintTile(T.dirt, () => noiseTile(PAL.dirt, 2));
paintTile(T.grass_side, () => { noiseTile(PAL.dirt, 2); const rnd = mulberry32(5); for (let x = 0; x < 16; x++) { const h = 3 + ((rnd() * 3) | 0); for (let y = 0; y < h; y++) { actx.fillStyle = PAL.grass[(rnd() * 4) | 0]; actx.fillRect(x, y, 1, 1); } } });
paintTile(T.stone, () => noiseTile(PAL.stone, 6));
paintTile(T.cobble, () => { actx.fillStyle = '#6b6b6b'; actx.fillRect(0, 0, 16, 16); const rnd = mulberry32(3); for (let i = 0; i < 16; i++) { const x = (rnd() * 13) | 0, y = (rnd() * 13) | 0; const w = 2 + ((rnd() * 4) | 0), h = 2 + ((rnd() * 4) | 0); actx.fillStyle = ['#8a8a8a', '#7d7d7d', '#949494', '#767676'][(rnd() * 4) | 0]; actx.fillRect(x, y, w, h); actx.fillStyle = '#5f5f5f'; actx.fillRect(x, y + h, w, 1); actx.fillRect(x + w, y, 1, h); } });
paintTile(T.sand, () => noiseTile(PAL.sand, 8));
paintTile(T.log_side, () => { noiseTile(PAL.log, 14); const rnd = mulberry32(15); for (let x = 0; x < 16; x++) { if (rnd() < 0.28) { actx.fillStyle = '#5e4527'; actx.fillRect(x, 0, 1, 16); } } actx.fillStyle = '#4a361d'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); });
paintTile(T.log_top, () => { actx.fillStyle = '#a9865a'; actx.fillRect(0, 0, 16, 16); const shades = ['#96764e', '#8a6c46', '#b08f61']; for (let r = 0; r < 7; r++) { actx.fillStyle = shades[r % 3]; const s = r * 1.1; actx.fillRect(Math.round(s), Math.round(s), Math.round(16 - 2 * s), 1); actx.fillRect(Math.round(s), Math.round(s), 1, Math.round(16 - 2 * s)); actx.fillRect(Math.round(16 - s - 1), Math.round(s), 1, Math.round(16 - 2 * s)); actx.fillRect(Math.round(s), Math.round(16 - s - 1), Math.round(16 - 2 * s), 1); } });
paintTile(T.planks, () => { noiseTile(PAL.plank, 20); actx.fillStyle = '#7d5f36'; for (let y = 3; y < 16; y += 4) actx.fillRect(0, y, 16, 1); actx.fillRect(5, 0, 1, 4); actx.fillRect(11, 4, 1, 4); actx.fillRect(3, 8, 1, 4); actx.fillRect(12, 12, 1, 4); });
/* Leaves: a dark canopy base, then many individual leaf strokes with a lit
   tip and a shaded underside. Drawing wraps at the tile edge so it tiles. */
function leafTile(idx, cols, seed) {
  paintTile(idx, () => {
    const rnd = mulberry32(seed);
    const base = cols[0], dark = cols[1], mids = cols.slice(2, -1), hi = cols[cols.length - 1];
    const px = (x, y, c) => { actx.fillStyle = c; actx.fillRect((x + 16) % 16, (y + 16) % 16, 1, 1); };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = rnd() < 0.35 ? dark : base; actx.fillRect(x, y, 1, 1); }
    for (let i = 0; i < 46; i++) {
      const x0 = (rnd() * 16) | 0, y0 = (rnd() * 16) | 0;
      const ang = rnd() * Math.PI * 2, len = 2 + ((rnd() * 3) | 0);
      const mid = mids[(rnd() * mids.length) | 0];
      for (let j = 0; j < len; j++) {
        const x = Math.round(x0 + Math.cos(ang) * j), y = Math.round(y0 + Math.sin(ang) * j);
        px(x, y, mid);
        if (j === len - 1) px(x, y, hi);
        if (rnd() < 0.35) px(x + 1, y + 1, dark);
      }
    }
    for (let i = 0; i < 14; i++) px((rnd() * 16) | 0, (rnd() * 16) | 0, hi);
  });
}
leafTile(T.leaves, ['#2f5a1e', '#1d3a10', '#3d6b28', '#345c22', '#457a2e', '#4f8a34'], 30);
/* Wool: a 2x2 basket weave (threads crossing over and under) with a lit top
   edge, fuzzy per-pixel noise and a few stray fibres, so it reads as fabric. */
function woolTile(idx, base, dark, light, seed) {
  paintTile(idx, () => {
    const rnd = mulberry32(seed);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const over = (((x >> 1) + (y >> 1)) & 1) === 0;
      let c = over ? ((y & 1) === 0 ? light : base) : ((x & 1) === 0 ? light : base);
      const r = rnd();
      if (r < 0.10) c = dark; else if (r > 0.93) c = light;
      actx.fillStyle = c; actx.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < 8; i++) { actx.fillStyle = rnd() < 0.5 ? light : dark; actx.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 1); }
  });
}
woolTile(T.wool_red, '#b02e26', '#8e211a', '#c9483f', 40); woolTile(T.wool_blue, '#3c44aa', '#2c3288', '#5460c9', 41); woolTile(T.wool_green, '#5e7c16', '#465e0f', '#7c9c28', 42); woolTile(T.wool_yellow, '#fed83d', '#d4b02a', '#ffe873', 43); woolTile(T.wool_white, '#e6e6e6', '#c4c4c4', '#ffffff', 44);
function bedTop(idx, base, dark, seed) { paintTile(idx, () => { const rnd = mulberry32(seed); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = rnd() < 0.25 ? dark : base; actx.fillRect(x, y, 1, 1); } actx.fillStyle = '#f2f2f2'; actx.fillRect(1, 1, 14, 5); actx.fillStyle = '#d0d0d0'; actx.fillRect(1, 5, 14, 1); actx.fillStyle = dark; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillRect(0, 15, 16, 1); }); }
function bedSide(idx, base, dark, seed) { paintTile(idx, () => { const rnd = mulberry32(seed); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = rnd() < 0.25 ? dark : base; actx.fillRect(x, y, 1, 1); } actx.fillStyle = '#f2f2f2'; actx.fillRect(0, 0, 16, 4); actx.fillStyle = '#d0d0d0'; actx.fillRect(0, 3, 16, 1); actx.fillStyle = '#8b6a3f'; actx.fillRect(0, 12, 16, 4); actx.fillStyle = '#6b4f2c'; actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 12, 1, 4); actx.fillRect(15, 12, 1, 4); }); }
bedTop(T.bed_top_red, '#b02e26', '#8e211a', 50); bedTop(T.bed_top_blue, '#3c44aa', '#2c3288', 51); bedTop(T.bed_top_green, '#5e7c16', '#465e0f', 52); bedTop(T.bed_top_yellow, '#fed83d', '#d4b02a', 53);
bedSide(T.bed_side_red, '#b02e26', '#8e211a', 60); bedSide(T.bed_side_blue, '#3c44aa', '#2c3288', 61); bedSide(T.bed_side_green, '#5e7c16', '#465e0f', 62); bedSide(T.bed_side_yellow, '#fed83d', '#d4b02a', 63);
paintTile(T.obsidian, () => { noiseTile(PAL.obsid, 70); const rnd = mulberry32(71); for (let i = 0; i < 26; i++) { actx.fillStyle = ['#3b2560', '#4a2f78', '#2a1848'][(rnd() * 3) | 0]; actx.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 1); } });
paintTile(T.iron_block, () => { noiseTile(PAL.ironb, 80); actx.fillStyle = '#a8a8a8'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#f4f4f4'; actx.fillRect(2, 2, 12, 1); actx.fillRect(2, 2, 1, 12); });
paintTile(T.endstone, () => noiseTile(PAL.end, 90));
paintTile(T.gold_block, () => { const rnd = mulberry32(100); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = ['#f7d354', '#e0b840', '#ffd966', '#cfa530'][(rnd() * 4) | 0]; actx.fillRect(x, y, 1, 1); } actx.fillStyle = '#a8862a'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#fff5b0'; actx.fillRect(2, 2, 12, 1); actx.fillRect(2, 2, 1, 12); });
paintTile(T.vending, () => { actx.fillStyle = '#3a3a48'; actx.fillRect(0, 0, 16, 16); actx.fillStyle = '#4a4a5c'; actx.fillRect(1, 1, 14, 14); actx.fillStyle = '#111820'; actx.fillRect(2, 2, 12, 6); actx.fillStyle = '#3ce0a0'; actx.fillRect(3, 3, 3, 3); actx.fillStyle = '#e0c840'; actx.fillRect(7, 3, 3, 3); actx.fillStyle = '#e04a4a'; actx.fillRect(11, 3, 2, 3); actx.fillStyle = '#222'; actx.fillRect(2, 9, 12, 1); actx.fillStyle = '#666'; actx.fillRect(2, 10, 5, 5); actx.fillStyle = '#444'; actx.fillRect(8, 10, 6, 5); actx.fillStyle = '#ffd966'; actx.fillRect(3, 11, 3, 1); actx.fillRect(3, 13, 3, 1); });
paintTile(T.diamond_block, () => { const rnd = mulberry32(110); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = ['#4aedd9', '#2ba99a', '#7ff5e8', '#1a7a70'][(rnd() * 4) | 0]; actx.fillRect(x, y, 1, 1); } actx.fillStyle = '#0d4a42'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#ffffff'; actx.fillRect(2, 2, 3, 1); actx.fillRect(2, 2, 1, 3); });
paintTile(T.emerald_block, () => { const rnd = mulberry32(120); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = ['#3ecb5f', '#2a9a44', '#5eff8a', '#1a6e2e'][(rnd() * 4) | 0]; actx.fillRect(x, y, 1, 1); } actx.fillStyle = '#0d3a1a'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#c8ffd8'; actx.fillRect(2, 2, 3, 1); actx.fillRect(2, 2, 1, 3); });
paintTile(T.iron_ingot, () => { actx.fillStyle = '#d8d8d8'; actx.fillRect(3, 6, 10, 5); actx.fillStyle = '#a0a0a0'; actx.fillRect(3, 10, 10, 2); actx.fillStyle = '#f4f4f4'; actx.fillRect(4, 6, 8, 1); actx.fillStyle = '#b8b8b8'; actx.fillRect(2, 7, 1, 4); actx.fillRect(13, 7, 1, 4); });
paintTile(T.gold_ingot, () => { actx.fillStyle = '#f7d354'; actx.fillRect(3, 6, 10, 5); actx.fillStyle = '#cfa530'; actx.fillRect(3, 10, 10, 2); actx.fillStyle = '#fff5b0'; actx.fillRect(4, 6, 8, 1); actx.fillStyle = '#e0b840'; actx.fillRect(2, 7, 1, 4); actx.fillRect(13, 7, 1, 4); });
/* (shield sprite removed) */
paintTile(T.stained_clay, () => { const rnd = mulberry32(300); const cols = ['#a0522d', '#8b4513', '#b06030', '#9a4a20', '#c07040', '#7d3c14']; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = cols[(rnd() * cols.length) | 0]; actx.fillRect(x, y, 1, 1); } });
paintTile(T.glass, () => { actx.clearRect(0, 0, 16, 16); actx.fillStyle = 'rgba(220,235,255,0.95)'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = 'rgba(255,255,255,0.9)'; actx.fillRect(2, 2, 1, 1); actx.fillRect(13, 2, 1, 1); actx.fillRect(2, 13, 1, 1); actx.fillRect(13, 13, 1, 1); });
paintTile(T.ladder, () => { actx.clearRect(0, 0, 16, 16); actx.fillStyle = '#8b6a3f'; actx.fillRect(2, 0, 2, 16); actx.fillRect(12, 0, 2, 16); actx.fillStyle = '#a08050'; actx.fillRect(4, 3, 8, 1); actx.fillRect(4, 8, 8, 1); actx.fillRect(4, 13, 8, 1); });
paintTile(T.upgrade_machine, () => {
  actx.fillStyle = '#1d1d2b'; actx.fillRect(0, 0, 16, 16);
  actx.fillStyle = '#31314a'; actx.fillRect(1, 1, 14, 14);
  actx.fillStyle = '#0e0e16'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16);
  actx.fillStyle = '#5eff8a';
  actx.fillRect(7, 3, 2, 1); actx.fillRect(6, 4, 4, 1); actx.fillRect(5, 5, 6, 1); actx.fillRect(4, 6, 8, 1); actx.fillRect(7, 7, 2, 6);
  actx.fillStyle = '#c8ffd8'; actx.fillRect(7, 3, 1, 1); actx.fillRect(6, 4, 1, 1); actx.fillRect(5, 5, 1, 1); actx.fillRect(4, 6, 1, 1);
  actx.fillStyle = '#1a7a3a'; actx.fillRect(9, 7, 1, 6);
});

/* --- THEMED BLOCK TEXTURES --- */
paintTile(T.sandstone_side, () => { noiseTile(['#d8c896', '#d0c088', '#e0d0a0', '#c8b878'], 500); actx.fillStyle = '#b8a868'; actx.fillRect(0, 4, 16, 1); actx.fillRect(0, 11, 16, 1); actx.fillStyle = '#e8d8a8'; actx.fillRect(0, 0, 16, 1); });
paintTile(T.sandstone_top, () => noiseTile(['#ddd0a0', '#d5c898', '#e5d8a8', '#cfc090'], 501));
paintTile(T.cactus_side, () => { actx.fillStyle = '#3a7040'; actx.fillRect(0, 0, 16, 16); for (let x = 0; x < 16; x++) if (x % 5 === 2) { actx.fillStyle = '#2a5a30'; actx.fillRect(x, 0, 1, 16); } const rnd = mulberry32(502); for (let i = 0; i < 16; i++) { const x = (rnd() * 16) | 0, y = (rnd() * 16) | 0; actx.fillStyle = '#c8d0a0'; actx.fillRect(x, y, 1, 1); } });
paintTile(T.cactus_top, () => { actx.fillStyle = '#4a8050'; actx.fillRect(0, 0, 16, 16); actx.fillStyle = '#3a7040'; actx.fillRect(3, 3, 10, 10); actx.fillStyle = '#2a5a30'; actx.fillRect(6, 6, 4, 4); });
paintTile(T.ice, () => { noiseTile(['#b8d8ee', '#a8cce6', '#c8e2f4', '#98c0dc'], 503); actx.fillStyle = 'rgba(255,255,255,0.55)'; actx.fillRect(2, 3, 5, 1); actx.fillRect(9, 8, 4, 1); actx.fillRect(4, 12, 6, 1); });
paintTile(T.snow, () => noiseTile(['#f4f8fc', '#eef2f8', '#ffffff', '#e6eaf0'], 504));
paintTile(T.packed_ice, () => { noiseTile(['#8cc0dc', '#7cb4d4', '#9cccec', '#6ca4c8'], 505); actx.fillStyle = 'rgba(255,255,255,0.4)'; actx.fillRect(3, 2, 4, 1); actx.fillRect(10, 9, 4, 1); });
paintTile(T.jungle_log_side, () => { noiseTile(['#6a5030', '#5a4428', '#7a6040', '#4a3820'], 506); const rnd = mulberry32(507); for (let x = 0; x < 16; x++) if (rnd() < 0.24) { actx.fillStyle = '#3a2818'; actx.fillRect(x, 0, 1, 16); } });
paintTile(T.jungle_log_top, () => { actx.fillStyle = '#8a7048'; actx.fillRect(0, 0, 16, 16); const shades = ['#7a6038', '#6a5028', '#9a8058']; for (let r = 0; r < 7; r++) { actx.fillStyle = shades[r % 3]; const s = r * 1.1; actx.fillRect(Math.round(s), Math.round(s), Math.round(16 - 2 * s), 1); actx.fillRect(Math.round(s), Math.round(s), 1, Math.round(16 - 2 * s)); actx.fillRect(Math.round(16 - s - 1), Math.round(s), 1, Math.round(16 - 2 * s)); actx.fillRect(Math.round(s), Math.round(16 - s - 1), Math.round(16 - 2 * s), 1); } });
leafTile(T.jungle_leaves, ['#1e4a16', '#10300c', '#2a5a20', '#204a18', '#3a7028', '#468432'], 508);
paintTile(T.stone_bricks, () => { actx.fillStyle = '#7a7a7a'; actx.fillRect(0, 0, 16, 16); actx.fillStyle = '#5a5a5a'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 8, 16, 1); actx.fillRect(0, 0, 1, 8); actx.fillRect(8, 0, 1, 8); actx.fillRect(4, 8, 1, 8); actx.fillRect(12, 8, 1, 8); actx.fillStyle = '#8a8a8a'; actx.fillRect(1, 1, 7, 1); actx.fillRect(1, 1, 1, 7); actx.fillRect(9, 1, 6, 1); actx.fillRect(14, 1, 1, 7); actx.fillRect(5, 9, 7, 1); const rnd = mulberry32(510); for (let i = 0; i < 30; i++) { actx.fillStyle = rnd() < 0.5 ? '#6a6a6a' : '#888888'; actx.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 1); } });
paintTile(T.mossy_cobble, () => { actx.fillStyle = '#6b6b6b'; actx.fillRect(0, 0, 16, 16); const rnd = mulberry32(511); for (let i = 0; i < 16; i++) { const x = (rnd() * 13) | 0, y = (rnd() * 13) | 0; const w = 2 + ((rnd() * 4) | 0), h = 2 + ((rnd() * 4) | 0); actx.fillStyle = ['#8a8a8a', '#7d7d7d', '#949494', '#767676'][(rnd() * 4) | 0]; actx.fillRect(x, y, w, h); actx.fillStyle = '#5f5f5f'; actx.fillRect(x, y + h, w, 1); actx.fillRect(x + w, y, 1, h); } const rnd2 = mulberry32(512); for (let i = 0; i < 45; i++) { actx.fillStyle = rnd2() < 0.5 ? '#3a6028' : '#4a7838'; actx.fillRect((rnd2() * 16) | 0, (rnd2() * 16) | 0, 1, 1); } });
paintTile(T.marble, () => { noiseTile(['#e8e8e8', '#e0e0e0', '#f0f0f0', '#d8d8d8'], 513); const rnd = mulberry32(514); for (let i = 0; i < 12; i++) { const x = (rnd() * 16) | 0, y = (rnd() * 16) | 0, len = 3 + ((rnd() * 5) | 0), ang = rnd() * Math.PI * 2; let cx = x, cy = y; for (let j = 0; j < len; j++) { actx.fillStyle = '#a8a8a8'; actx.fillRect(Math.round(cx), Math.round(cy), 1, 1); cx += Math.cos(ang); cy += Math.sin(ang); } } });
paintTile(T.dark_planks, () => { noiseTile(['#4a3828', '#3a2a1a', '#5a4838', '#2a1a10'], 515); actx.fillStyle = '#1a1008'; for (let y = 3; y < 16; y += 4) actx.fillRect(0, y, 16, 1); actx.fillRect(5, 0, 1, 4); actx.fillRect(11, 4, 1, 4); actx.fillRect(3, 8, 1, 4); actx.fillRect(12, 12, 1, 4); });
paintTile(T.spruce_planks, () => { noiseTile(['#8a6848', '#7a5838', '#9a7858', '#6a4828'], 516); actx.fillStyle = '#5a3820'; for (let y = 3; y < 16; y += 4) actx.fillRect(0, y, 16, 1); actx.fillRect(5, 0, 1, 4); actx.fillRect(11, 4, 1, 4); actx.fillRect(3, 8, 1, 4); actx.fillRect(12, 12, 1, 4); });

/* --- EXTRA DECORATIVE BLOCKS (Minecraft-inspired) --- */
paintTile(T.prismarine, () => {
  noiseTile(['#4a9a8a', '#3f8a7c', '#55aa98', '#358072'], 530);
  actx.fillStyle = '#2a6a5e';
  for (let y = 0; y < 16; y += 4) actx.fillRect(0, y, 16, 1);
  for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? 2 : 6; x < 16; x += 8) actx.fillRect(x, y, 1, 4);
  actx.fillStyle = '#7fd8c4'; actx.fillRect(1, 1, 5, 1); actx.fillRect(9, 5, 4, 1);
});
paintTile(T.quartz, () => {
  noiseTile(['#ece8e0', '#e4e0d8', '#f4f0e8', '#dcd8d0'], 531);
  actx.fillStyle = '#cfcac0'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1);
  actx.fillStyle = '#fbf8f2'; actx.fillRect(2, 2, 12, 1); actx.fillRect(2, 2, 1, 12);
});
paintTile(T.bricks, () => {
  actx.fillStyle = '#8a4a3a'; actx.fillRect(0, 0, 16, 16);
  const rnd = mulberry32(532);
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 4 : 0;
    for (let col = 0; col < 2; col++) {
      const x = off + col * 8, y = row * 4;
      actx.fillStyle = ['#a85a44', '#9a5040', '#b4644c'][(rnd() * 3) | 0];
      actx.fillRect(x, y, 7, 3);
    }
  }
  actx.fillStyle = '#d8d0c0';
  for (let y = 3; y < 16; y += 4) actx.fillRect(0, y, 16, 1);
});
paintTile(T.glowstone, () => {
  const rnd = mulberry32(533);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = rnd();
    actx.fillStyle = r < 0.18 ? '#fff6c8' : r < 0.45 ? '#ffd978' : r < 0.72 ? '#e8b85a' : '#c89438';
    actx.fillRect(x, y, 1, 1);
  }
});

/* --- LOUNGE DECOR BLOCKS --- */
paintTile(T.lapis, () => {
  noiseTile(['#1e3a8a', '#1a3278', '#24458f', '#152a66'], 549);
  const rnd = mulberry32(550);
  for (let i = 0; i < 24; i++) { actx.fillStyle = rnd() < 0.6 ? '#3a5ab0' : '#0f1f4a'; actx.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 1); }
  actx.fillStyle = '#c8b060';
  for (let i = 0; i < 4; i++) actx.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 1);
});
paintTile(T.purpur, () => {
  noiseTile(['#a678a8', '#9a6c9c', '#b284b4', '#8a5e8c'], 551);
  const rnd = mulberry32(552);
  for (let i = 0; i < 20; i++) { actx.fillStyle = rnd() < 0.5 ? '#7a4e7c' : '#c092c0'; actx.fillRect((rnd() * 15) | 0, (rnd() * 16) | 0, 2, 1); }
  actx.fillStyle = '#6a4068'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16);
});
paintTile(T.sea_lantern, () => {
  const rnd = mulberry32(553);
  actx.fillStyle = '#1a5a58'; actx.fillRect(0, 0, 16, 16);
  for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
    const bright = rnd() < 0.5;
    actx.fillStyle = bright ? '#b8f4ec' : '#8adfd4';
    actx.fillRect(cx * 4 + 1, cy * 4 + 1, 3, 3);
    actx.fillStyle = bright ? '#e8fffa' : '#c8f8f0';
    actx.fillRect(cx * 4 + 1, cy * 4 + 1, 2, 2);
    actx.fillStyle = '#f8ffff'; actx.fillRect(cx * 4 + 2, cy * 4 + 2, 1, 1);
  }
});
paintTile(T.redstone_lamp, () => {
  const rnd = mulberry32(554);
  actx.fillStyle = '#2e1c10'; actx.fillRect(0, 0, 16, 16);
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) {
    const x0 = 2 + cx * 4, y0 = 2 + cy * 4;
    actx.fillStyle = '#8a3a10'; actx.fillRect(x0, y0, 4, 4);
    actx.fillStyle = rnd() < 0.5 ? '#ffd060' : '#ffb030'; actx.fillRect(x0 + 1, y0 + 1, 2, 2);
    actx.fillStyle = '#fff0b0'; actx.fillRect(x0 + 1, y0 + 1, 1, 1);
  }
  actx.fillStyle = '#1a0e06'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16);
});
/* Bookshelf side: a wooden case with two shelf rows of worn, varied books.
   The top and bottom faces use the planks tile, so a bookshelf reads as a
   solid block from above and as a bookcase from the side. */
paintTile(T.bookshelf, () => {
  noiseTile(['#b08a52', '#a67f4a', '#bb945b', '#9c7743'], 555);
  actx.fillStyle = '#6b4c28'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 7, 16, 1); actx.fillRect(0, 8, 16, 1); actx.fillRect(0, 15, 16, 1);
  actx.fillStyle = '#7d5f36'; actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16);
  const books = ['#b02e26', '#3c44aa', '#5e7c16', '#fed83d', '#8a3aa8', '#2a9a8a', '#c86820', '#d8d8d8'];
  const rnd = mulberry32(556);
  for (const y1 of [6, 14]) {
    let x = 1;
    while (x < 15) {
      const w = 1 + ((rnd() * 2) | 0);
      const h = 4 + ((rnd() * 2) | 0);
      if (x + w > 15) break;
      actx.fillStyle = books[(rnd() * books.length) | 0]; actx.fillRect(x, y1 - h + 1, w, h);
      actx.fillStyle = 'rgba(0,0,0,0.35)'; actx.fillRect(x, y1 - h + 1, w, 1);
      actx.fillStyle = 'rgba(255,255,255,0.25)'; actx.fillRect(x, y1 - h + 2, 1, h - 1);
      x += w;
    }
  }
});
paintTile(T.amethyst, () => {
  noiseTile(['#6a3a9a', '#5a2e86', '#7a46ac', '#4a2470'], 557);
  const rnd = mulberry32(558);
  const cols = ['#9a6ac8', '#b48ae0', '#c8a8f0', '#7a4ea8'];
  for (let i = 0; i < 12; i++) {
    const x = (rnd() * 14) | 0, y = (rnd() * 14) | 0, w = 2 + ((rnd() * 3) | 0), h = 2 + ((rnd() * 3) | 0);
    actx.fillStyle = cols[(rnd() * cols.length) | 0];
    actx.fillRect(x, y, w, 1); actx.fillRect(x, y, 1, h);
    actx.fillStyle = '#e8d8ff'; actx.fillRect(x, y, 1, 1);
  }
});

/* --- CHEST / ENDER CHEST TEXTURES --- */
paintTile(T.chest_top, () => { noiseTile(['#a8783c', '#9a6c34', '#b98844', '#8a5e2a'], 520); actx.fillStyle = '#6b461c'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#c89a56'; actx.fillRect(2, 2, 12, 1); actx.fillRect(2, 2, 1, 12); });
paintTile(T.chest_side, () => { noiseTile(['#a8783c', '#9a6c34', '#b98844', '#8a5e2a'], 521); actx.fillStyle = '#6b461c'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#7d7d7d'; actx.fillRect(0, 6, 16, 2); actx.fillStyle = '#b8b8b8'; actx.fillRect(0, 6, 16, 1); actx.fillStyle = '#4a4a4a'; actx.fillRect(0, 8, 16, 1); });
paintTile(T.chest_front, () => { noiseTile(['#a8783c', '#9a6c34', '#b98844', '#8a5e2a'], 522); actx.fillStyle = '#6b461c'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#7d7d7d'; actx.fillRect(0, 6, 16, 2); actx.fillStyle = '#b8b8b8'; actx.fillRect(0, 6, 16, 1); actx.fillStyle = '#d8d8d8'; actx.fillRect(6, 4, 4, 5); actx.fillStyle = '#555'; actx.fillRect(7, 6, 2, 2); actx.fillStyle = '#2a1a08'; actx.fillRect(7, 8, 2, 1); });
paintTile(T.ender_chest_top, () => { noiseTile(['#1e1a2e', '#2a2240', '#161222', '#352a52'], 523); actx.fillStyle = '#0c0a14'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#4ac7b8'; actx.fillRect(5, 5, 2, 2); actx.fillRect(9, 9, 2, 2); actx.fillStyle = '#7ff5e8'; actx.fillRect(5, 5, 1, 1); actx.fillRect(9, 9, 1, 1); });
paintTile(T.ender_chest_side, () => { noiseTile(['#1e1a2e', '#2a2240', '#161222', '#352a52'], 524); actx.fillStyle = '#0c0a14'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#5a4a8a'; actx.fillRect(0, 6, 16, 2); actx.fillStyle = '#7ff5e8'; actx.fillRect(4, 3, 1, 1); actx.fillRect(11, 11, 1, 1); actx.fillStyle = '#2ba99a'; actx.fillRect(10, 4, 1, 1); actx.fillRect(5, 12, 1, 1); });
paintTile(T.ender_chest_front, () => { noiseTile(['#1e1a2e', '#2a2240', '#161222', '#352a52'], 525); actx.fillStyle = '#0c0a14'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); actx.fillStyle = '#5a4a8a'; actx.fillRect(0, 6, 16, 2); actx.fillStyle = '#7ff5e8'; actx.fillRect(5, 4, 6, 5); actx.fillStyle = '#1a6a5e'; actx.fillRect(7, 4, 2, 5); actx.fillStyle = '#0a2a24'; actx.fillRect(7, 8, 2, 1); });

/* --- DARK OAK LOG (winter trees) --- */
paintTile(T.dark_oak_log_side, () => { noiseTile(['#3a2818', '#2e1e10', '#46301c', '#241608'], 526); const rnd = mulberry32(527); for (let x = 0; x < 16; x++) { if (rnd() < 0.35) { actx.fillStyle = '#1c120a'; actx.fillRect(x, 0, 1, 16); } } actx.fillStyle = '#1a1008'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); });
paintTile(T.dark_oak_log_top, () => { actx.fillStyle = '#4a3422'; actx.fillRect(0, 0, 16, 16); const shades = ['#3a2818', '#2e1e10', '#5a4228']; for (let r = 0; r < 7; r++) { actx.fillStyle = shades[r % 3]; const s = r * 1.1; actx.fillRect(Math.round(s), Math.round(s), Math.round(16 - 2 * s), 1); actx.fillRect(Math.round(s), Math.round(s), 1, Math.round(16 - 2 * s)); actx.fillRect(Math.round(16 - s - 1), Math.round(s), 1, Math.round(16 - 2 * s)); actx.fillRect(Math.round(s), Math.round(16 - s - 1), Math.round(16 - 2 * s), 1); } actx.fillStyle = '#1a1008'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillRect(0, 0, 1, 16); actx.fillRect(15, 0, 1, 16); });

/* Fireball icon */
paintTile(T.fireball, () => { const cx = 8, cy = 8, R = 6.5; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > R) continue; const t = d / R; let r, g, b; if (t < 0.35) { r = 255; g = 250; b = 180; } else if (t < 0.65) { r = 255; g = 180; b = 60; } else if (t < 0.9) { r = 240; g = 90; b = 20; } else { r = 160; g = 40; b = 10; } actx.fillStyle = `rgba(${r},${g},${b},1)`; actx.fillRect(x, y, 1, 1); } actx.fillStyle = '#fffff0'; actx.fillRect(5, 5, 2, 2); });
/* Ender pearl icon */
paintTile(T.ender_pearl, () => { const cx = 8, cy = 8; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > 7) continue; const t = d / 7; if (t < 0.35) actx.fillStyle = '#0a3a1a'; else if (t < 0.62) actx.fillStyle = '#1a6a2e'; else if (t < 0.85) actx.fillStyle = '#4ae0c0'; else actx.fillStyle = `rgba(180,255,240,${Math.max(0, 1 - (t - 0.85) / 0.15)})`; actx.fillRect(x, y, 1, 1); } actx.fillStyle = 'rgba(220,255,230,0.7)'; actx.fillRect(5, 4, 2, 2); });
/* Spectator kit icons: a tracker compass and an exit cross. */
paintTile(T.compass, () => {
  const cx = 7.5, cy = 7.5;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > 7.2) continue;
    if (d > 6.0) actx.fillStyle = (x + y) % 3 === 0 ? '#8a8a8a' : '#c8c8c8';
    else actx.fillStyle = (x + y) % 5 === 0 ? '#2a3040' : '#3a4356';
    actx.fillRect(x, y, 1, 1);
  }
  actx.fillStyle = '#f4f4f4'; actx.fillRect(7, 2, 2, 2); actx.fillRect(7, 12, 2, 2);
  actx.fillStyle = '#ff4444'; actx.fillRect(7, 3, 2, 5); actx.fillRect(7, 8, 2, 5);
  actx.fillStyle = '#ffd966'; actx.fillRect(7, 7, 2, 2);
  actx.fillStyle = '#ffffff'; actx.fillRect(7, 2, 1, 1);
});
paintTile(T.spectatorExit, () => {
  actx.fillStyle = '#5a1414'; actx.fillRect(1, 1, 14, 14);
  actx.fillStyle = '#a82424'; actx.fillRect(2, 2, 12, 12);
  actx.fillStyle = '#ff6666'; actx.fillRect(2, 2, 12, 1); actx.fillRect(2, 2, 1, 12);
  actx.fillStyle = '#8a1a1a'; actx.fillRect(2, 13, 12, 1); actx.fillRect(13, 2, 1, 12);
  actx.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) { actx.fillRect(4 + i, 4 + i, 2, 2); actx.fillRect(10 - i, 4 + i, 2, 2); }
});
/* Invisible collision block used for the pre-match cage. It is skipped by the
   chunk mesher, so it never draws and never casts a shadow. */
paintTile(T.barrier, () => { actx.clearRect(0, 0, 16, 16); });

const SWORD = ["................", ".............ll.", "............lmmd", "...........lmmd.", "..........lmmd..", ".........lmmd...", "........lmmd....", ".......lmmd.....", "......lmmd......", ".....lmmd.......", "..h.lmmd........", "..hhmd..........", ".hhh............", ".hh.............", "hh..............", "h..............."];
const PICKAXE = ["................", "................", "....mmmmmmmm....", "...mdd....ddm...", "..md........dm..", "..m..........m..", "..dd........dd..", ".....hh.........", ".....hh.........", "....hh..........", "....hh..........", "...hh...........", "...hh...........", "..hh............", "..hh...........", "..hh............"];
const AXE = ["................", "................", "....mmmmmmm.....", "...mmmmmmmmmd...", "..mmmmmmmmmmmd..", "..mmmmm..mmmmd..", "..mmmm.....mdd..", "..mmmm.....mdd..", "..mmmm....mmd...", "..mmmmmmmmmd....", "...mmmmmmmm.....", "......hh........", ".....hh.........", "....hh..........", "...hh...........", "..hh............"];
const SHOVEL = ["................", "................", "......mm........", ".....mmmm.......", ".....mmmm.......", ".....mmmm.......", "......mm........", ".....hh.........", ".....hh.........", "....hh..........", "....hh..........", "...hh...........", "...hh...........", "..hh............", "..hh............", ".hh............."];
const HOE = ["................", "................", "....mmmmm.......", "...mmmmmmm......", "...mm...mm......", "...m.....m......", "....hh..........", "....hh..........", "...hh...........", "...hh...........", "..hh............", "..hh............", ".hh.............", ".hh.............", "hh..............", "h..............."];
const SHAPES = { sword: SWORD, pickaxe: PICKAXE, axe: AXE, shovel: SHOVEL, hoe: HOE };
const MATS = ['wood', 'copper', 'stone', 'iron', 'diamond', 'netherite'];
const TOOLKINDS = ['sword', 'pickaxe', 'axe', 'shovel', 'hoe'];
const TOOL_GRIP = { sword: { x: 1.5, y: 14.0 }, pickaxe: { x: 1.5, y: 14.5 }, axe: { x: 2.5, y: 14.5 }, shovel: { x: 1.5, y: 14.5 }, hoe: { x: 1.0, y: 14.0 }, shears: { x: 8.0, y: 8.0 }, stick: { x: 1.5, y: 14.5 } };
function toolKindFromTile(tile) { if (tile === 73) return 'shears'; if (tile === 94) return 'stick'; if (tile === 101) return 'pickaxe'; const i = Math.floor((tile - ITEM_START) / 6); return TOOLKINDS[i] || 'sword'; }
const MATCOL = { wood: ['#9c7a4a', '#6b5333', '#b8925c'], copper: ['#c87137', '#8f4e22', '#e08a52'], stone: ['#8a8a8a', '#5f5f5f', '#a8a8a8'], iron: ['#d8d8d8', '#a0a0a0', '#f4f4f4'], diamond: ['#4aedd9', '#2ba99a', '#7ff5e8'], netherite: ['#4a4048', '#2e282e', '#6a5c66'] };
const HAND_COL = '#8b6a3f', HAND_DARK = '#6b4f2c';
const toolPixelData = {}; const toolMatCache = new Map();
const TOOL_MAT_PROPS = { wood: { roughness: 0.85, metalness: 0.00, envInt: 0.35 }, copper: { roughness: 0.42, metalness: 0.85, envInt: 1.00 }, stone: { roughness: 0.86, metalness: 0.05, envInt: 0.45 }, iron: { roughness: 0.34, metalness: 0.92, envInt: 1.20 }, diamond: { roughness: 0.12, metalness: 0.20, envInt: 1.65, emissive: 0x0e5f56, emissiveIntensity: 0.18 }, netherite: { roughness: 0.55, metalness: 0.72, envInt: 1.10 }, gold: { roughness: 0.18, metalness: 1.00, envInt: 1.35 } };
function materialFromToolTile(tile) { if (tile < ITEM_START || tile === 94 || tile === 101) return 'wood'; if (tile === 73) return 'iron'; const matIdx = (tile - ITEM_START) % 6; return MATS[matIdx] || 'stone'; }
TOOLKINDS.forEach((tk, ti) => { MATS.forEach((mat, mi) => { const idx = ITEM_START + ti * 6 + mi; const ox = (idx % TPR) * TS, oy = Math.floor(idx / TPR) * TS; const cols = MATCOL[mat]; const shape = SHAPES[tk]; const pixels = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const ch = shape[y][x]; let c = null; if (ch === 'm') c = cols[0]; else if (ch === 'd') c = cols[1]; else if (ch === 'l') c = cols[2]; else if (ch === 'h') c = HAND_COL; else if (ch === 'g') c = HAND_DARK; if (c) { actx.fillStyle = c; actx.fillRect(ox + x, oy + y, 1, 1); pixels.push([x, y, c]); } } toolPixelData[idx] = pixels; }); });
paintTile(62, () => { const rnd = mulberry32(200); for (let y = 2; y < 14; y++) for (let x = 3; x < 13; x++) { const dx = (x - 8) / 5, dy = (y - 8) / 6; if (dx * dx + dy * dy <= 1.0) { actx.fillStyle = ['#f7d354', '#e0b840', '#ffd966'][(rnd() * 3) | 0]; actx.fillRect(x, y, 1, 1); } } actx.fillStyle = '#6b4f2c'; actx.fillRect(7, 0, 1, 3); actx.fillRect(8, 0, 2, 2); actx.fillStyle = '#5e7c16'; actx.fillRect(9, 0, 3, 2); actx.fillStyle = '#fff5b0'; actx.fillRect(4, 4, 1, 1); actx.fillRect(11, 9, 1, 1); });
paintTile(64, () => { actx.fillStyle = '#b02e26'; actx.fillRect(0, 0, 16, 16); actx.fillStyle = '#8e211a'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillStyle = '#2a2a2a'; actx.fillRect(2, 2, 12, 12); actx.fillStyle = '#c8a030'; actx.fillRect(4, 4, 8, 8); actx.fillStyle = '#2a2a2a'; actx.fillRect(5, 7, 1, 2); actx.fillRect(7, 7, 1, 2); actx.fillRect(9, 7, 1, 2); });
paintTile(65, () => { actx.fillStyle = '#b02e26'; actx.fillRect(0, 0, 16, 16); actx.fillStyle = '#8e211a'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); actx.fillStyle = '#e0e0e0'; actx.fillRect(2, 5, 12, 6); actx.fillStyle = '#2a2a2a'; actx.fillRect(3, 7, 3, 1); actx.fillRect(4, 7, 1, 3); actx.fillRect(7, 7, 1, 3); actx.fillRect(8, 8, 1, 1); actx.fillRect(9, 7, 1, 3); actx.fillRect(11, 7, 3, 1); actx.fillRect(12, 7, 1, 3); });
paintTile(66, () => { actx.fillStyle = '#b02e26'; actx.fillRect(0, 0, 16, 16); actx.fillStyle = '#8e211a'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 15, 16, 1); });
paintTile(67, () => { const OUT = '#0a3a34', MAIN = '#4ae0d0', LIGHT = '#c8fff8', DARK = '#1a8a7c'; function inGem(x, y) { const cx = 7.5, cy = 7.5, w = 6.2, h = 7.2; return Math.abs(x - cx) / w + Math.abs(y - cy) / h <= 1; } for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (!inGem(x, y)) continue; let edge = false; for (const [ddx, ddy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { if (!inGem(x + ddx, y + ddy)) { edge = true; break; } } actx.fillStyle = edge ? OUT : MAIN; actx.fillRect(x, y, 1, 1); } actx.fillStyle = LIGHT; actx.fillRect(4, 4, 3, 2); actx.fillRect(4, 6, 2, 2); actx.fillRect(5, 3, 2, 1); actx.fillStyle = DARK; for (let y = 9; y < 13; y++) for (let x = 9; x < 12; x++) if (inGem(x, y)) actx.fillRect(x, y, 1, 1); });
paintTile(68, () => { const OUT = '#0a3a1a', MAIN = '#3ecb5f', LIGHT = '#c8ffd8', DARK = '#1a7a2e'; function inGem(x, y) { const cx = 7.5, cy = 7.5, w = 5.8, h = 7.4; return Math.abs(x - cx) / w + Math.abs(y - cy) / h <= 1; } for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (!inGem(x, y)) continue; let edge = false; for (const [ddx, ddy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { if (!inGem(x + ddx, y + ddy)) { edge = true; break; } } actx.fillStyle = edge ? OUT : MAIN; actx.fillRect(x, y, 1, 1); } actx.fillStyle = LIGHT; actx.fillRect(5, 4, 3, 2); actx.fillRect(4, 6, 2, 2); actx.fillRect(6, 3, 2, 1); actx.fillStyle = DARK; for (let y = 9; y < 13; y++) for (let x = 9; x < 12; x++) if (inGem(x, y)) actx.fillRect(x, y, 1, 1); });

const BOW_SPRITE = [
  "................", "...........wwww.", "..........ww..ss", ".........ww....s", "........ww.....s", ".......ww......s", "......ww.......s", ".....ww........s", "....ww.........s", "...ww..........s", "...ww..........s", "....ww.........s", ".....ww........s", "......ww.......s", ".......ww.....ss", "........wwwwss.."
];
const BOW_COLORS = { w: '#7a5a34', l: '#b8925c', s: '#c8c8d8' };
function buildBowTileData(tile, powerLevel) {
  const ox = (tile % TPR) * TS, oy = Math.floor(tile / TPR) * TS;
  const pixels = [];
  let sTop = null, sBot = null;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ch = BOW_SPRITE[y][x];
    if (ch === 's') {
      /* The 2D icon keeps its string (vanilla's hotbar bow shows it); the 3D
         meshes skip these pixels and stretch a live line instead. */
      if (!sTop) sTop = [x, y]; sBot = [x, y];
      actx.fillStyle = BOW_COLORS.s; actx.fillRect(ox + x, oy + y, 1, 1);
      continue;
    }
    const c = BOW_COLORS[ch];
    if (!c) continue;
    actx.fillStyle = c; actx.fillRect(ox + x, oy + y, 1, 1);
    pixels.push([x, y, c]);
  }
  /* The static string pixels are replaced by a live, deformable string; keep
     their endpoints so the mesh can anchor it to the real limb tips. */
  if (sTop) { pixels.stringTop = sTop; pixels.stringBottom = sBot; }
  if (powerLevel >= 2) { pixels.push([4, 10, '#ffd966']); pixels.push([9, 5, '#ffd966']); pixels.push([7, 8, '#ffe9a0']); }
  else if (powerLevel === 1) { pixels.push([5, 10, '#c060ff']); pixels.push([8, 5, '#c060ff']); }
  toolPixelData[tile] = pixels;
}
buildBowTileData(69, 0); buildBowTileData(70, 1); buildBowTileData(71, 2);

paintTile(72, () => { actx.strokeStyle = '#8b6a3f'; actx.lineWidth = 1; actx.beginPath(); actx.moveTo(3, 13); actx.lineTo(12, 4); actx.stroke(); actx.fillStyle = '#cccccc'; actx.fillRect(11, 2, 2, 2); actx.fillRect(12, 3, 2, 2); actx.fillRect(10, 3, 1, 1); actx.fillRect(13, 2, 1, 1); actx.fillStyle = '#e8e8e8'; actx.fillRect(2, 12, 2, 1); actx.fillRect(2, 13, 1, 2); actx.fillRect(3, 14, 2, 1); });

const SHEARS_SPRITE = [
  "................", "................", "..mm........mm..", "..mmm......mmm..", "...mmm....mmm...", "....mmm..mmm....", ".....mmmmmm.....", "......mmmm......", ".......pp.......", "......mmmm......", ".....mm..mm.....", "....hh....hh....", "...hh......hh...", "..hh........hh..", "..mm........mm..", "................"
];
{ const tile = 73; const ox = (tile % TPR) * TS, oy = Math.floor(tile / TPR) * TS; const SHEAR_COLORS = { m: '#c8c8d0', h: '#8b6a3f', p: '#3a3a3a' }; const pixels = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const ch = SHEARS_SPRITE[y][x]; const c = SHEAR_COLORS[ch]; if (!c) continue; actx.fillStyle = c; actx.fillRect(ox + x, oy + y, 1, 1); pixels.push([x, y, c]); } toolPixelData[tile] = pixels; }
function drawPotion(tile, liquidColor, glowColor) { paintTile(tile, () => { actx.fillStyle = '#8b6a3f'; actx.fillRect(7, 1, 2, 2); actx.fillStyle = '#d0d0d0'; actx.fillRect(6, 3, 4, 1); actx.fillRect(7, 4, 2, 2); actx.fillStyle = '#e8e8e8'; actx.fillRect(4, 6, 8, 1); actx.fillRect(3, 7, 10, 6); actx.fillRect(4, 13, 8, 1); actx.fillStyle = liquidColor; actx.fillRect(4, 8, 8, 5); actx.fillRect(5, 7, 6, 1); actx.fillStyle = 'rgba(255,255,255,0.6)'; actx.fillRect(5, 8, 1, 3); actx.fillStyle = glowColor; actx.fillRect(5, 9, 1, 1); actx.fillRect(9, 10, 1, 1); actx.fillRect(7, 11, 1, 1); }); }
drawPotion(95, '#60d0ff', '#c0f0ff'); drawPotion(96, '#60ff80', '#c0ffc0'); drawPotion(97, '#c060ff', '#e0a0ff');

/* Extra Bed Wars item icons (ITEMS entries live in 05a-extra-items.js). */
paintTile(T.golden_apple, () => {
  const rnd = mulberry32(600);
  for (let y = 3; y < 15; y++) for (let x = 3; x < 13; x++) {
    const dx = (x - 7.5) / 4.6, dy = (y - 9) / 5.6;
    if (dx * dx + dy * dy > 1.0) continue;
    actx.fillStyle = ['#f7d354', '#e0b840', '#ffd966', '#cfa530'][(rnd() * 4) | 0];
    actx.fillRect(x, y, 1, 1);
  }
  actx.fillStyle = '#6b4f2c'; actx.fillRect(7, 1, 1, 3);
  actx.fillStyle = '#5e7c16'; actx.fillRect(8, 1, 3, 2);
  actx.fillStyle = '#fff5b0'; actx.fillRect(4, 6, 1, 2); actx.fillRect(10, 11, 1, 1);
});
paintTile(T.magic_milk, () => {
  actx.fillStyle = '#8a8a8a'; actx.fillRect(3, 4, 10, 2);
  actx.fillStyle = '#c8c8c8'; actx.fillRect(3, 4, 10, 1);
  actx.fillStyle = '#d8d8d8'; actx.fillRect(3, 6, 10, 8);
  actx.fillStyle = '#a0a0a0'; actx.fillRect(3, 6, 1, 8); actx.fillRect(12, 6, 1, 8);
  actx.fillStyle = '#f8f8f8'; actx.fillRect(4, 6, 8, 5);
  actx.fillStyle = '#ffffff'; actx.fillRect(5, 6, 6, 1); actx.fillRect(6, 8, 4, 1);
  actx.fillStyle = '#b8b8b8'; actx.fillRect(4, 12, 8, 2);
  actx.fillStyle = '#c060ff'; actx.fillRect(10, 9, 1, 1); actx.fillRect(7, 10, 1, 1);
});
paintTile(T.bridge_egg, () => {
  for (let y = 1; y < 15; y++) for (let x = 3; x < 13; x++) {
    const dx = (x - 7.5) / 4.4, dy = (y - 8) / 6.4;
    if (dx * dx + dy * dy > 1) continue;
    actx.fillStyle = dy < -0.35 ? '#ffffff' : dy > 0.45 ? '#d8d8d8' : '#f0f0f0';
    actx.fillRect(x, y, 1, 1);
  }
  actx.fillStyle = '#e04a4a'; actx.fillRect(5, 5, 6, 1); actx.fillRect(4, 6, 8, 1);
  actx.fillStyle = '#4ae0d0'; actx.fillRect(5, 10, 6, 1); actx.fillRect(4, 11, 8, 1);
  actx.fillStyle = '#f7d354'; actx.fillRect(6, 7, 4, 1);
});
paintTile(T.snowball, () => {
  const cx = 7.5, cy = 7.5;
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > 6.2) continue;
    const t = d / 6.2;
    actx.fillStyle = t < 0.45 ? '#ffffff' : t < 0.8 ? '#eef2f8' : '#c8d4e0';
    actx.fillRect(x, y, 1, 1);
  }
  actx.fillStyle = '#ffffff'; actx.fillRect(5, 4, 2, 2);
});
paintTile(T.team_heal_pool, () => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const hx = (x - 7.5) / 6.4, hy = (8 - y) / 5.6;
    const inHeart = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * hy * hy * hy <= 0;
    if (!inHeart) continue;
    actx.fillStyle = hy > 0.2 ? '#ff8080' : hy < -0.5 ? '#b02e26' : '#e04a4a';
    actx.fillRect(x, y, 1, 1);
  }
  actx.fillStyle = '#ffffff'; actx.fillRect(4, 6, 2, 2);
  actx.fillStyle = '#7fe0a0'; actx.fillRect(7, 5, 2, 6); actx.fillRect(5, 7, 6, 2);
});
paintTile(T.team_iron_forge, () => {
  actx.fillStyle = '#2a2a30'; actx.fillRect(2, 13, 12, 2);
  actx.fillStyle = '#4a4a54'; actx.fillRect(3, 4, 10, 3); actx.fillRect(4, 7, 8, 2);
  actx.fillStyle = '#8a8a96'; actx.fillRect(3, 4, 10, 1); actx.fillRect(4, 7, 8, 1);
  actx.fillStyle = '#6a6a76'; actx.fillRect(5, 9, 6, 3);
  actx.fillStyle = '#3a3a44'; actx.fillRect(4, 11, 8, 1);
  actx.fillStyle = '#ff8a20'; actx.fillRect(6, 12, 4, 2);
  actx.fillStyle = '#ffd966'; actx.fillRect(7, 12, 2, 1);
  actx.fillStyle = '#c8c8d0'; actx.fillRect(2, 2, 1, 2); actx.fillRect(13, 2, 1, 2);
});

/* --- WATER / SPONGE / MOB UPGRADE ICONS --- */
/* Water is a static block, not a fluid: a translucent blue tile with wave
   highlights. alpha stays above the block material's 0.5 alpha test. */
paintTile(T.water, () => {
  actx.clearRect(0, 0, 16, 16);
  const rnd = mulberry32(700);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = rnd();
    actx.fillStyle = r < 0.08 ? 'rgba(92,152,232,0.62)' : r < 0.2 ? 'rgba(70,132,224,0.60)' : 'rgba(50,108,205,0.58)';
    actx.fillRect(x, y, 1, 1);
  }
  const rnd2 = mulberry32(702);
  actx.fillStyle = 'rgba(150,205,255,0.55)';
  for (let i = 0; i < 5; i++) {
    const y = 2 + ((rnd2() * 12) | 0);
    const x0 = (rnd2() * 10) | 0, len = 3 + ((rnd2() * 3) | 0);
    for (let j = 0; j < len; j++) actx.fillRect((x0 + j) % 16, y + (j === len - 1 ? -1 : 0), 1, 1);
  }
  actx.fillStyle = 'rgba(34,80,160,0.5)';
  for (let i = 0; i < 4; i++) actx.fillRect((rnd2() * 15) | 0, (rnd2() * 15) | 0, 2, 1);
});
paintTile(T.sponge, () => {
  const rnd = mulberry32(701);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = ['#e8d44a', '#d8c030', '#f4e060', '#c8b028'][(rnd() * 4) | 0]; actx.fillRect(x, y, 1, 1); }
  const holes = [[2, 3], [6, 1], [11, 4], [4, 8], [9, 7], [13, 10], [1, 12], [7, 13], [12, 14], [14, 2]];
  for (const [hx, hy] of holes) { actx.fillStyle = '#8a7a18'; actx.fillRect(hx, hy, 2, 2); actx.fillStyle = '#5a4e0e'; actx.fillRect(hx, hy, 1, 1); }
  actx.fillStyle = '#f8ec88'; actx.fillRect(0, 0, 16, 1); actx.fillRect(0, 0, 1, 16);
});
paintTile(T.water_bucket, () => {
  actx.clearRect(0, 0, 16, 16);
  actx.fillStyle = '#b8b8c0'; actx.fillRect(3, 5, 10, 2);
  actx.fillStyle = '#d8d8e0'; actx.fillRect(3, 5, 10, 1);
  actx.fillStyle = '#8a8a94'; actx.fillRect(4, 7, 8, 7); actx.fillRect(3, 7, 1, 6); actx.fillRect(12, 7, 1, 6);
  actx.fillStyle = '#a8a8b2'; actx.fillRect(5, 7, 6, 6);
  actx.fillStyle = '#4aa8ff'; actx.fillRect(5, 8, 6, 3);
  actx.fillStyle = '#8cd0ff'; actx.fillRect(6, 8, 4, 1);
  actx.fillStyle = '#6a6a74'; actx.fillRect(4, 13, 8, 1);
  actx.fillStyle = '#e8e8f0'; actx.fillRect(4, 5, 1, 1); actx.fillRect(11, 5, 1, 1);
});
paintTile(T.team_dream_defender, () => {
  actx.clearRect(0, 0, 16, 16);
  /* Shoulders + a blocky iron-golem face with red eyes. */
  actx.fillStyle = '#8a8a94'; actx.fillRect(2, 12, 12, 3);
  actx.fillStyle = '#6a6a74'; actx.fillRect(2, 14, 12, 1);
  actx.fillStyle = '#c8c8d0'; actx.fillRect(4, 3, 8, 8);
  actx.fillStyle = '#d8d8e0'; actx.fillRect(5, 4, 6, 2);
  actx.fillStyle = '#9a9aa4'; actx.fillRect(4, 9, 8, 2);
  actx.fillStyle = '#3a2a20'; actx.fillRect(5, 6, 2, 2); actx.fillRect(9, 6, 2, 2);
  actx.fillStyle = '#ff4a3a'; actx.fillRect(5, 6, 1, 1); actx.fillRect(9, 6, 1, 1);
  actx.fillStyle = '#8a8a94'; actx.fillRect(7, 7, 2, 3); actx.fillRect(6, 10, 4, 1);
  actx.fillStyle = '#4a8a3a'; actx.fillRect(3, 2, 1, 5); actx.fillRect(4, 2, 2, 1); actx.fillRect(12, 4, 1, 4);
});
paintTile(T.team_bed_bug, () => {
  actx.clearRect(0, 0, 16, 16);
  actx.fillStyle = '#c8c8d0'; actx.fillRect(7, 4, 2, 8);
  actx.fillStyle = '#a8a8b2'; for (let i = 0; i < 4; i++) actx.fillRect(6, 5 + i * 2, 4, 1);
  actx.fillStyle = '#b8b8c2'; actx.fillRect(6, 3, 4, 2);
  actx.fillStyle = '#e8e8f0'; actx.fillRect(7, 2, 2, 1);
  actx.fillStyle = '#2a2a30'; actx.fillRect(6, 3, 1, 1); actx.fillRect(9, 3, 1, 1);
  actx.fillStyle = '#8a8a94'; actx.fillRect(4, 5, 2, 1); actx.fillRect(10, 6, 2, 1); actx.fillRect(4, 8, 2, 1); actx.fillRect(10, 9, 2, 1);
  actx.fillStyle = '#d8d8e0'; actx.fillRect(7, 12, 1, 2); actx.fillRect(8, 12, 1, 2);
});

const STICK_SPRITE = ["................", "................", ".........hhh....", "........hhhhh...", "........hhhhh...", ".......hhhhh....", "......hhhhh.....", ".....hhhh.......", "....hhhh........", "...hhhh.........", "..hhhh..........", ".hhhh...........", ".hhh............", ".hh.............", ".gg.............", ".gg............."];
{ const tile = 94; const ox = (tile % TPR) * TS, oy = Math.floor(tile / TPR) * TS; const pixels = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const ch = STICK_SPRITE[y][x]; let c = null; if (ch === 'h') c = HAND_COL; else if (ch === 'g') c = HAND_DARK; if (c) { actx.fillStyle = c; actx.fillRect(ox + x, oy + y, 1, 1); pixels.push([x, y, c]); } } toolPixelData[tile] = pixels; }
{ const tile = 101; const shape = PICKAXE; const cols = ['#e0c840', '#8a7020', '#fff088']; const pixels = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const ch = shape[y][x]; let c = null; if (ch === 'm') c = cols[0]; else if (ch === 'd') c = cols[1]; else if (ch === 'l') c = cols[2]; else if (ch === 'h') c = HAND_COL; else if (ch === 'g') c = HAND_DARK; if (c) { actx.fillStyle = c; actx.fillRect((tile % TPR) * TS + x, Math.floor(tile / TPR) * TS + y, 1, 1); pixels.push([x, y, c]); } } toolPixelData[tile] = pixels; }

const ARMOR_TILE_BASE = 74;
const ARMOR_PIECES = [{ key: 'helmet', name: 'Helmet' }, { key: 'chest', name: 'Chestplate' }, { key: 'legs', name: 'Leggings' }, { key: 'boots', name: 'Boots' }];
const ARMOR_TIERS = [
  { key: 'leather', name: 'Leather', tier: 1, pts: { helmet: 1, chest: 3, legs: 2, boots: 1 }, tough: 0, col: ['#8a5a3a', '#4a2e1a', '#b08060'] },
  { key: 'chainmail', name: 'Chainmail', tier: 2, pts: { helmet: 2, chest: 5, legs: 3, boots: 2 }, tough: 0, col: ['#929cae', '#39404c', '#eef4ff'] },
  { key: 'gold', name: 'Gold', tier: 3, pts: { helmet: 2, chest: 5, legs: 3, boots: 1 }, tough: 0, col: ['#e0c840', '#8a7020', '#fff088'] },
  { key: 'iron', name: 'Iron', tier: 4, pts: { helmet: 2, chest: 6, legs: 5, boots: 2 }, tough: 0, col: ['#d8d8d8', '#888888', '#f4f4f4'] },
  { key: 'diamond', name: 'Diamond', tier: 5, pts: { helmet: 3, chest: 8, legs: 6, boots: 3 }, tough: 2, col: ['#4ae0d0', '#1a8a7c', '#c8fff8'] }
];
const ARMOR_SLOT_ORDER = ['helmet', 'chest', 'legs', 'boots'];
const ARMOR_PATTERNS = { helmet: ["................", "....########....", "...##########...", "..############..", "..############..", "..####....####..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..############..", "..############..", "................"], chest: ["................", "..###......###..", ".#####....#####.", ".##############.", ".##############.", ".##############.", ".##############.", ".##############.", "..############..", "..############..", "..############..", "..############..", "...##########...", "....########....", ".....######.....", "......####......"], legs: ["................", "................", "..############..", "..############..", "..############..", "..####....####..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "..###......###..", "................"], boots: ["................", "................", "................", "................", "..####....####..", "..####....####..", "..####....####..", "..####....####..", "..####....####..", "..#####...#####.", ".######..######.", ".##############.", ".##############.", "................", "................", "................"] };
function drawArmorPiece(tileIdx, pattern, base, dark, light) { paintTile(tileIdx, () => { const inP = (x, y) => x >= 0 && x < 16 && y >= 0 && y < 16 && pattern[y][x] === '#'; let topX = 15, topY = 15; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (pattern[y][x] !== '#') continue; let edge = false; for (const [ddx, ddy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { if (!inP(x + ddx, y + ddy)) { edge = true; break; } } actx.fillStyle = edge ? dark : base; actx.fillRect(x, y, 1, 1); if (y < topY || (y === topY && x < topX)) { topY = y; topX = x; } } actx.fillStyle = light; actx.fillRect(topX + 1, topY + 1, 2, 1); actx.fillRect(topX + 1, topY + 1, 1, 2); }); }

/* Chainmail keeps its own woven-link texture so it never reads as flat iron at a glance.
   The icon is a 2px mesh: raised plates with a punched hole in every other cell, edged in
   near-black and capped with a hard white glint like the reference sprites. */
const CHAIN_COL = { outline: '#232830', hole: '#39404c', deep: '#5b6270', mid: '#828b9b', base: '#929cae', light: '#bcc6d6', hi: '#eef4ff' };
function chainIconPixel(x, y) {
  const px = x & 1, py = y & 1;
  const plate = (((x >> 1) + (y >> 1)) & 1) === 0;
  if (px === 1 && py === 1) return CHAIN_COL.hole;         // punched opening between links
  if (px === 0 && py === 0) return plate ? CHAIN_COL.hi : CHAIN_COL.light;
  if (px === 0 || py === 0) return CHAIN_COL.light;         // lit rim of the link
  return CHAIN_COL.base;                                    // shaded rim
}
function drawChainmailPiece(tileIdx, pattern) {
  paintTile(tileIdx, () => {
    const inP = (x, y) => x >= 0 && x < 16 && y >= 0 && y < 16 && pattern[y][x] === '#';
    let topX = 15, topY = 15;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (pattern[y][x] !== '#') continue;
      let edge = false;
      for (const [ddx, ddy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { if (!inP(x + ddx, y + ddy)) { edge = true; break; } }
      actx.fillStyle = edge ? CHAIN_COL.outline : chainIconPixel(x, y);
      actx.fillRect(x, y, 1, 1);
      if (y < topY || (y === topY && x < topX)) { topY = y; topX = x; }
    }
    actx.fillStyle = '#ffffff';
    actx.fillRect(topX + 1, topY + 1, 2, 1);
    actx.fillRect(topX + 1, topY + 1, 1, 2);
  });
}
ARMOR_TIERS.forEach((tier, ti) => { ARMOR_PIECES.forEach((piece, pi) => { const tile = ARMOR_TILE_BASE + ti * 4 + pi; if (tier.key === 'chainmail') drawChainmailPiece(tile, ARMOR_PATTERNS[piece.key]); else drawArmorPiece(tile, ARMOR_PATTERNS[piece.key], tier.col[0], tier.col[1], tier.col[2]); }); });

const atlasTex = new THREE.CanvasTexture(acv); atlasTex.magFilter = THREE.NearestFilter; atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false; atlasTex.colorSpace = THREE.SRGBColorSpace;
const atlasURL = acv.toDataURL();
function tileUV(t) { const col = t % TPR, row = Math.floor(t / TPR); const e = 0.5 / ATLAS; return [col / TPR + e, 1 - (row + 1) / TPR + e, (col + 1) / TPR - e, 1 - row / TPR - e]; }
function applyBlockFaceUVs(geo, def) { const uvAttr = geo.attributes.uv; const t = def.tiles; const faceTiles = [t[2], t[2], t[0], t[1], t[2], t[2]]; const e = 0.5 / ATLAS; for (let f = 0; f < 6; f++) { const tile = faceTiles[f]; const col = tile % TPR, row = Math.floor(tile / TPR); const u0 = col / TPR + e, u1 = (col + 1) / TPR - e; const v0 = 1 - (row + 1) / TPR + e, v1 = 1 - row / TPR - e; const corners = [[u0, v1], [u1, v1], [u0, v0], [u1, v0]]; for (let i = 0; i < 4; i++) uvAttr.setXY(f * 4 + i, corners[i][0], corners[i][1]); } uvAttr.needsUpdate = true; }
/* PlaneGeometry corners are top-left, top-right, bottom-left, bottom-right.
   Map the tile the same way up as the UI icons (row 0 at the top of the
   atlas): the top of the tile goes on the top corners. Getting this wrong
   draws held food, potions and dropped items upside down. */
function applyTilePlaneUVs(geo, tile) { const uvAttr = geo.attributes.uv; const col = tile % TPR, row = Math.floor(tile / TPR); const u0 = col / TPR, u1 = (col + 1) / TPR; const vTop = 1 - row / TPR, vBot = 1 - (row + 1) / TPR; uvAttr.setXY(0, u0, vTop); uvAttr.setXY(1, u1, vTop); uvAttr.setXY(2, u0, vBot); uvAttr.setXY(3, u1, vBot); uvAttr.needsUpdate = true; }

