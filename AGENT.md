# AGENT.md

Working notes for AI agents (and humans) editing **Voxel Bed Wars v8.1**.

This game used to be one ~16.5k-line HTML file. It is now a tree of small
source files that are assembled back into a single portable HTML file. The
point of the split is to let an agent read and edit one focused file instead
of loading the whole game into context.

---

## Golden rules

1. **Edit `src/` only.** `dist/` is generated output and is git-ignored. Never
   hand-edit `dist/index.html`; your change will be overwritten.
2. **Rebuild after every edit:** `npm run build` (or keep `npm run dev`
   running, which rebuilds on change).
3. **Order is filename order.** The build concatenates every file in a folder
   alphabetically/numerically (`01-`, `02-`, ...). Do not renumber files
   casually. To insert a module, pick a number between its neighbours
   (e.g. `44a-...` sorts after `44-`).
4. **There are no imports or exports in the game JS.** All of
   `src/js/main/*.js` is concatenated into **one** `<script type="module">`,
   so every top-level `const`/`let`/`function` is shared by the whole game.
   Do not add `import`/`export` unless you also change `src/index.template.html`
   and the script setup.
5. **Avoid duplicate top-level names** across parts. Two `const x` in the same
   concatenated module is a syntax error. Before naming a new global, search:
   `rg "const myName" src/`.
6. **No binary assets.** Textures and sounds are procedural (canvas + Web Audio).
   Adding an image/audio file means changing loading code and the build copy step.
7. **Keep changes focused.** Do not reformat whole files; it makes diffs and
   reviews unreadable. Match the existing compact style.
8. **Record your change** in the [Change log](#change-log) at the bottom.

---

## Commands

```bash
npm run dev      # build, serve http://localhost:5173, rebuild on src/ changes
npm run serve    # build and serve once, no watcher
npm run build    # write dist/index.html
npm run check    # validate that every @include-dir resolves, write nothing
```

Requires Node.js 18+. There are no npm dependencies.

---

## How the build works

- `src/index.template.html` is the document skeleton. A line that is exactly
  `@include-dir:<path>` is replaced by the concatenation of every file under
  `src/<path>` (recursive, natural sort).
- Markers currently used: `css/main`, `css/options`, `html`, `js/main`,
  `js/options`.
- `scripts/build.mjs` expands the markers and writes `dist/index.html`.
  If `src/public/` exists, it is copied to `dist/` as well (for a favicon etc.).
- The output is one self-contained HTML file. The only runtime assets are
  CDN scripts (Three.js, mqtt.js) and Google Fonts.

The result has two script blocks, and the order matters:

1. `<script type="module">` - the whole game (`src/js/main/`). It loads
   Three.js with a top-level `await` and CDN fallbacks.
2. `<script id="mc-options-script">` - the options menu (`src/js/options/`),
   a classic script. It defines `window.MCOptions` / `window.GameOptions`,
   which the game module registers with at its end.

Do not swap those blocks or change their `type`s.

---

## Source map

### Entry point and styles

| Path | Responsibility |
| --- | --- |
| `src/index.template.html` | Document skeleton, meta tags, import map, include markers |
| `src/css/main/01-base-hud.css` | Base layout, HUD, hotbar, health, inventory, shop, panels |
| `src/css/main/02-scoreboard-settings.css` | Scoreboard, match result, countdown, settings, touch |
| `src/css/main/03-responsive-mobile.css` | Responsive / mobile layout rules |
| `src/css/main/04-touch-layout.css` | Touch-device HUD layout |
| `src/css/main/05-visual-viewport.css` | iOS visual-viewport handling |
| `src/css/options/01-overlay-window.css` | Options backdrop and window |
| `src/css/options/02-header-footer-viewport.css` | Options header/footer and scroll viewport |
| `src/css/options/03-buttons-sliders.css` | Beveled pixel buttons and sliders |
| `src/css/options/04-headings-footer-tooltip.css` | Headings, notes, footer, tooltip |
| `src/css/options/05-keybind-a11y.css` | Key-binding modal and high-contrast mode |
| `src/css/options/06-lobby-spectator.css` | Persistent lobby, spectator kit, post-match UI |
| `src/css/options/07-lounge.css` | Physical lounge / NPC match setup |
| `src/html/01-hud.html` | HUD, crosshair, hotbar, inventory, chest, shops, overlays |
| `src/html/02-chat.html` | Skin file input and chat panel |
| `src/html/03-lobby.html` | Main lobby (create / join / solo) |
| `src/html/04-options-ui.html` | Options menu DOM root |

### Game JS - boot, assets and world

| File | Responsibility |
| --- | --- |
| `01-boot-three.js` | Version notes and the Three.js loader (top-level `await`, CDN fallback chain) |
| `02-utils-settings-audio.js` | `clamp`, seeded RNG, settings persistence, procedural SFX |
| `03-texture-atlas.js` | Canvas texture atlas; block, item, tool and armour pixel art |
| `04-blocks-items.js` | `BLOCKS` table, `ITEMS` registry, tool stats |
| `05-combat-config.js` | Java 1.9+ combat config, Hypixel 1.8.9 feel, charge/damage helpers |
| `05a-extra-items.js` | Extra Hypixel-style shop items (golden apple, magic milk, bridge egg, snowball) and team-upgrade icons |
| `05b-water-sponge.js` | Water Bucket / Sponge: bounded static water pour and radius soak-up (no fluid simulation) |
| `06-renderer-scene.js` | Renderer, camera, lights, viewport and resize handling |
| `07-sky-environment.js` | Sky shader, cloud texture, environment map |
| `08-chunk-meshes.js` | Chest/bed meshes, inventory preview renderer, world `Map` storage |
| `09-chunk-meshing.js` | Greedy meshing, ambient occlusion, chunk building, dirty queue |
| `10-teams.js` | Teams, upgrades, per-team stats and the scoreboard |
| `11-match-celebration.js` | Post-match overlay/countdown, round reset, return to lobby |
| `12-game-modes.js` | Map options, BedWars/PvP modes, mode constants |
| `13-worldgen-base.js` | Base islands, keeps, sub-islands, generator placement |
| `14-worldgen-themes.js` | Themed centre structures (classic, jungle, desert, winter) |
| `15-map-lighthouse.js` | Lighthouse map |
| `16-map-pvp-arena.js` | PvP arena map |
| `17-physics.js` | Collision / movement helpers |

### Game JS - networking and lobby

| File | Responsibility |
| --- | --- |
| `18-net-core.js` | MQTT relay, topics, same-machine fallback bus, pub/sub, batching |
| `19-ping-meter.js` | Latency probing and the ping HUD |
| `20-webrtc-fast-lane.js` | WebRTC data channels for gameplay traffic |
| `21-net-dispatch-presence.js` | Transport dispatch, roster presence, skin sync |
| `22-lobby-snapshot.js` | Host-authoritative lobby state |
| `23-countdown-start-cage.js` | Pre-match countdown and the sky cage |
| `24-chat-dev-commands.js` | Chat UI plus `/developer` commands |
| `25-lobby-ui.js` | Lobby DOM binding and status text |
| `26-lounge.js` | Physical voxel lounge you walk around in |
| `27-match-master.js` | Match Master NPC panel |
| `28-relay-latency.js` | Relay latency cache and active probe |
| `29-gamemode-selector.js` | Game mode / map / team selector |
| `30-transport-rooms.js` | Connection lifecycle and room buttons |
| `31-net-message-handler.js` | Incoming game packet handler |

### Game JS - players and bots

| File | Responsibility |
| --- | --- |
| `32-remote-players.js` | Remote player interpolation (no prediction/extrapolation) |
| `33-bots-setup.js` | Bot creation, talents, difficulty |
| `34-voxel-visibility.js` | Line-of-sight / voxel helpers |
| `35-world-grid-query.js` | Layer 1: cached world grid queries |
| `36-voxel-pathfinder.js` | Layer 2: bit-packed 3D A* pathfinding |
| `37-bridge-waypoints.js` | Bridge planning and legitimate bridging styles |
| `38-bot-shop-defense.js` | Shop trips and bed-defence helpers |
| `39-bot-brain.js` | Layer 3: utility-weighted decision engine |
| `40-bot-motor.js` | Layer 4: steering, edge bridging, wall bypass, combat |
| `41-bot-wall-bypass.js` | Three-tier obstacle handler (surpass / stack over / break) |
| `42-bot-entity.js` | Bot entity class and lifecycle integration |
| `42a-mobs.js` | Host-authoritative mobs: Ender Dragon, Dream Defender golem, Bed Bug silverfish; models, AI, net sync, combat/raycast hooks |

### Game JS - player systems

| File | Responsibility |
| --- | --- |
| `43-player-state.js` | Player state and input |
| `44-combat-clock.js` | Fixed 20 TPS combat clock, cooldowns, 1.9+ rules |
| `45-context-use-touch.js` | Contextual use button, touch controls, page lock |
| `46-inventory-core.js` | Inventory data and rendering core |
| `47-chest-storage.js` | Chest / ender chest storage |
| `48-spectator-inspect.js` | Spectator inspection view |
| `49-slot-gestures.js` | Vanilla-style slot click/drag gestures |
| `50-offhand-two-hands.js` | Off-hand slot and dual-wielding logic |
| `51-dropped-items.js` | Dropped item entities |
| `52-arrows-throwables.js` | Arrows, ender pearls, snowballs, eggs, potions |
| `53-tnt.js` | TNT |
| `54-raycasting.js` | Voxel raycasting |
| `55-mining-interaction.js` | Mining, block placement, interaction |
| `56-particles.js` | Particles and 3D impact sparks |
| `57-combat.js` | Damage, knockback, hits, crits |
| `58-player-update.js` | Per-frame player movement/update (including water swimming / MLG fall catch) |
| `58b-xp-level.js` | Per-player XP and level profile (persisted), HUD bar, sidebar block, nametag sync |
| `59-hud.js` | HUD refresh (hotbar, health, effects) |
| `60-death-respawn.js` | Death, respawn, elimination |
| `61-status-bar.js` | Team status strip |
| `62-skin-system.js` | Skin loading, storage, model building |
| `63-skin-rendering.js` | Hand swing / third-person animation |

### Game JS - flow

| File | Responsibility |
| --- | --- |
| `64-generators.js` | Resource generators (nearest-player authority) |
| `65-shop-upgrade-match.js` | Item shop, team upgrades, match end |
| `65a-traps.js` | Team trap queue (It's a Trap!, Counter-Offensive, Alarm, Miner Fatigue) |
| `65b-match-timeline.js` | Hypixel match timeline (generator tiers, Bed Destruction, Sudden Death, Game End) |
| `65c-mob-upgrades.js` | Dream Defender and Bed Bug team-upgrade shop entries |
| `66-main-loop.js` | `animate()` / `stepWorld()` entry point |
| `67-render-scale.js` | Adaptive render scale and background-tab tick |
| `68-options-bridge.js` | `MC_GAME_API`: applies options, pause, pointer-lock hooks |

### Options menu JS (`src/js/options/`)

| File | Responsibility |
| --- | --- |
| `01-core.js` | `GameOptions` registry, defaults, validation |
| `02-elements-textures.js` | DOM references, procedural stone textures, small helpers |
| `03-dynamic-scale.js` | Options UI scaling to the viewport |
| `04-keybinds.js` | Key binding table and formatting |
| `05-navigation.js` | Screen navigation / back stack |
| `06-widgets.js` | Widget markup builders |
| `07-screens.js` | Screen definitions |
| `08-interaction.js` | Buttons, sliders, toggles |
| `09-key-capture.js` | Key capture modal |
| `10-tooltips.js` | Delayed tooltips |
| `11-input-shield.js` | Escape handling and input shielding |
| `12-game-sync-api.js` | Syncs with the game and exposes `window.MCOptions` |

---

## Common edit recipes

- **HUD / visual tweak:** edit the matching file in `src/css/main/`, or
  `src/html/01-hud.html` for markup, `59-hud.js` for live values.
- **New block or item:** add textures in `03-texture-atlas.js`, then the
  definition in `04-blocks-items.js` (`BLOCKS` / `ITEMS`), then shop entries in
  `65-shop-upgrade-match.js` if it should be purchasable.
- **Combat balance:** `05-combat-config.js` (numbers), `57-combat.js`
  (damage/knockback), `44-combat-clock.js` (tick timing).
- **Map changes:** `13-worldgen-base.js` / `14-worldgen-themes.js`, or the
  specific `15-map-lighthouse.js` / `16-map-pvp-arena.js`.
- **Bot behaviour:** follow the layers - `35` queries, `36` pathfinding,
  `39` decisions, `40` movement, `41` obstacles, `42` entity lifecycle.
- **Lobby / menu:** `src/html/03-lobby.html`, `01-base-hud.css`,
  `25-lobby-ui.js`, `26-lounge.js`, `29-gamemode-selector.js`.
- **Options menu:** `src/css/options/*` and `src/js/options/*`; the game-side
  effects live in `68-options-bridge.js`.
- **Add a new source file:** create it with the right number prefix in the
  matching folder and rebuild. No manifest to update.

---

## Conventions and gotchas

- The game module is strict mode (ES module). The options script is classic.
- Style: 2-space indent, compact one-liners, `const`/`let`, section banner
  comments (`/* ==== ... ==== */`). Keep it.
- Texture tile IDs live in `T`; block IDs are numeric and indexed by `BLOCKS`.
- Local storage keys are `vbw_*` (settings, skin, options...).
- Three.js loads at runtime with `await import(...)`; a broken network means the
  game never boots. The import map in `src/index.template.html` names the
  primary URL, and `01-boot-three.js` has the fallback list.
- Multiplayer uses public MQTT brokers and WebRTC. No server of our own.
- `dist/index.html` is ~900 KB and is regenerated; never grep it for source.

---

## Testing

1. `npm run check` - all includes resolve.
2. `npm run build` - must succeed.
3. `npm run dev`, open `http://localhost:5173`, check the browser console for
   errors. The lobby should render.
4. Smoke test: play solo with bots (VS BOTS tab), enter a match, place/mine a
   block, open the inventory and shop.
5. Debug hooks available in the console:
   - `window.vbwDebug` - `simulate(seconds)`, `command('/...')`,
     `gens()`, `bridgeDiag(name)`, `spectator()`, `view()`, `preview()`,
     `arm()`, `hurt(amount)`
   - `window.vbwNetStats()` - networking counters
   - `window.vbwBotStates()` - bot state dump
   - `window.GameOptions` / `window.MCOptions` - options registry and API

Pointer lock and WebGL are required for the full experience; the page still
boots without them.

---

## Hosting on GitHub Pages

The repository is set up to deploy automatically.

1. Create a GitHub repository and push this project to `main`:
   ```bash
   git init
   git add .
   git commit -m "Split Voxel Bed Wars into modular source"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
2. On GitHub: **Settings → Pages → Build and deployment → Source =
   GitHub Actions**.
3. `.github/workflows/deploy-pages.yml` runs `npm run build` and publishes
   `dist/` on every push to `main` (or manually via *Run workflow*).
4. The game is served at `https://<user>.github.io/<repo>/`.

Notes:
- `dist/` is git-ignored because Actions builds it. If you prefer the
  "Deploy from a branch" mode instead, remove `dist/` from `.gitignore`, commit
  `dist/index.html`, and point Pages at that branch/folder.
- GitHub Pages is HTTPS, which keeps WebRTC and pointer lock happy.
- The CDN scripts still need internet access; the page itself has no other
  external assets.
- Custom domain: add it under **Settings → Pages → Custom domain** and keep
  the generated `CNAME` (the workflow deploys only `dist/`, so put a `CNAME`
  file in `src/public/` if you use one).

---

## Change log

Newest first. One row per meaningful change: date, agent, files, summary.

| Date | Agent | Files | Summary |
| --- | --- | --- | --- |
| 2026-12-19 | SubQ Savant 1.4 | `01-hud.html`, `01-base-hud.css`, `02-scoreboard-settings.css`, `04-touch-layout.css`, `05-visual-viewport.css`, `07-lounge.css`, `10-teams.js`, `26-lounge.js`, `29-gamemode-selector.js`, `45-context-use-touch.js`, `61-status-bar.js` | HUD declutter. The click-to-play overlay is gone (markup, styles and its pointer-lock/tap handlers included); clicking the canvas still locks the pointer. The duplicate team strip was merged into the single Bed Wars sidebar, which now shows the match clock, next event, your stats, bed state, level/XP and per-team bed/alive/K/D/B/F in one place (`updateStatusBar` just refreshes it). Chat moved above the hotbar, effect timers moved to the bottom-right above the skin buttons, the control hints were compacted, and generator labels are clamped inside the viewport. The lounge hides the XP bar and lifts chat clear of the lounge panel. |
| 2026-12-19 | SubQ Savant 1.4 | `42a-mobs.js` (new), `65c-mob-upgrades.js` (new), `03-texture-atlas.js`, `42-bot-entity.js`, `52-arrows-throwables.js`, `54-raycasting.js`, `57-combat.js`, `65b-match-timeline.js`, `67-render-scale.js` | Mob system (host-authoritative, like bots). Ender Dragons spawn at Sudden Death: they circle the map, dive at players, breathe a damaging beam that melts player-built blocks, destroy builds on contact and take 200 HP of melee/bow/fireball damage. The upgrade shop gained Dream Defender (1-2 iron golems that guard your base and respawn while owned) and Bed Bug (a silverfish swarm when an enemy enters your base, 20 s cooldown). Spawn/state/death/breath packets are relayed by the host (late joiners get a replay), mobs are valid crosshair/arrow/throwable targets, their kills award XP, and `/mob <dragon|golem|bug>` + `/clearmobs` were added to developer commands. Verified in-browser: golems and bed bugs spawn from upgrades, the dragon destroys placed blocks and can kill a player. |
| 2026-12-19 | SubQ Savant 1.4 | `05b-water-sponge.js` (new), `58b-xp-level.js` (new), `02-utils-settings-audio.js`, `03-texture-atlas.js`, `04-blocks-items.js`, `10-teams.js`, `11-match-celebration.js`, `17-physics.js`, `24-chat-dev-commands.js`, `32-remote-players.js`, `35-world-grid-query.js`, `54-raycasting.js`, `55-mining-interaction.js`, `58-player-update.js`, `64-generators.js`, `65-shop-upgrade-match.js`, `65b-match-timeline.js` | Water Bucket / Sponge and XP progression. Water is a static voxel (`liquid: true`) with no fluid spread: the bucket flood-fills a bounded air pocket, the sponge clears every water block in a 6-block radius, and water has no collision, no raycast target and no pathfinding cost while allowing wading, swimming and fall-damage-free MLG landings. Per-player XP/levels persist in `vbw_profile`, drive the slim bar above the hotbar, the sidebar and the nametag level, and are earned from kills, final kills, bed breaks, dragon/mob kills, survival minutes and wins; `/xp [amount]` was added for testing. |
| 2026-12-19 | SubQ Savant 1.4 | `65a-traps.js` (new), `65b-match-timeline.js` (new), `05a-extra-items.js`, `10-teams.js`, `11-match-celebration.js`, `43-player-state.js`, `46-inventory-core.js`, `50-offhand-two-hands.js`, `55-mining-interaction.js`, `57-combat.js`, `58-player-update.js`, `59-hud.js`, `60-death-respawn.js`, `64-generators.js`, `65-shop-upgrade-match.js`, `01-hud.html`, `01-base-hud.css` | Hypixel parity pass. Bed Wars now uses 1.8.9 combat (full damage per swing, fall-based crits, no sweep, no cooldown meter; the PvP arena keeps 1.9 rules). Team traps: the upgrade shop sells It's a Trap!, Counter-Offensive, Alarm and Miner Fatigue (1 diamond, queue of 3, host-resolved and broadcast); they trigger when an enemy enters your base island, Magic Milk now grants 30 s trap immunity (it used to clear potions), and Slowness/Blindness/Fatigue effects tick, slow movement and mining, and drive a blindness vignette. Match timeline: diamond/emerald generators level up at 6/12 min, Bed Destruction at 20 min (all beds removed), Sudden Death and Game End with a ranking fallback; the sidebar shows the clock, next event, your K/F/B and bed status. Hypixel death rules: keep armour and tools (tools downgrade one tier), drop the rest. Tool and sword purchases upgrade in place instead of filling the hotbar, and the shop gained a Quick Buy tab plus corrected prices (diamond sword 3 emeralds, bridge egg 2, Heal Pool 3 diamonds). |
| 2026-12-18 | SubQ Savant 1.4 | `62-skin-system.js`, `63-skin-rendering.js` | Bow-draw polish. The first-person bow is flipped so its string side faces the player, scaled and placed so it no longer dominates the view, and a second first-person arm (a clone of the skinned item arm, scaled to 0.3) now reaches from the lower-right corner to the string nock instead of a floating block. The string pull is weighted toward the bow's own plane (depth component cut to 25%) so the elastic V is actually visible in the projection, and the third-person string targets the drawing hand itself, keeping the arm and string attached through the whole draw. |
| 2026-12-18 | OpenCode | `18-net-core.js`, `19-ping-meter.js`, `21-net-dispatch-presence.js`, `22-lobby-snapshot.js`, `29-gamemode-selector.js`, `30-transport-rooms.js`, `31-net-message-handler.js` | Host transfer + start recovery. When the host leaves, guests now run a short election (lowest peer id first, with a fallback round plus deterministic id tie-break if two promote at once) and the winner becomes host, republishing presence and the lobby snapshot so the room keeps working. A host whose relay reconnects briefly listens for a replacement host before re-asserting ownership and yields to it if one took over; a host whose presence goes stale is also dropped by a client watchdog. Match starts now carry a monotonic `matchSerial` (in both the `start` packet and retained lobby snapshot), are always copied over the relay, and the host refreshes the lobby snapshot while a match runs, so a guest that missed a start packet or held a stale `awaitingNextMatch` flag still enters the match; stale retained `started:true` snapshots are ignored by serial. The start snapshot is now published after the countdown deadline is set so late/recovered clients get the correct `cdEnd`, and the host switch requests a fresh lobby snapshot with `who`. |
| 2026-12-18 | OpenCode | `18-net-core.js`, `19-ping-meter.js`, `20-webrtc-fast-lane.js`, `21-net-dispatch-presence.js`, `29-gamemode-selector.js`, `30-transport-rooms.js`, `66-main-loop.js` | Multiplayer reliability + honest ping. HiveMQ connection now retries up to 3 times with longer timeouts; host creation and joining no longer silently fall back to local-only mode and fail with a clear status instead. Joining probes the room with periodic `who` requests for up to 6.5 s (plus one fresh reconnect attempt), only trusts a fresh host presence assertion rather than a stale retained lobby snapshot, and teardown disconnects cleanly (with QoS 1 retained cleanup) so the LWT can no longer wipe the next connection's presence. Ping probes are published immediately instead of waiting in the 30 ms batch queue, use a fresh `performance.now()` timestamp rather than the rAF frame timestamp, reset samples/pending probes on P2P path changes, ignore out-of-order or departed-peer replies, and no longer briefly display the relay self-RTT while a peer probe is pending. P2P retries back off from 3 s to 30 s, the fast channel falls back to the reliable direct channel when needed, and link health keeps ticking while the options menu is open. |
| 2026-12-18 | SubQ Savant 1.4 | `03-texture-atlas.js`, `62-skin-system.js`, `63-skin-rendering.js` | Elastic bowstring. The static string pixels are no longer baked into the bow mesh; their tip anchors are kept and a live two-segment string is anchored to the real limb tips instead. Drawing the bow moves the nock toward the archer (camera/eye in first person, head in third person) so the string opens toward the player and stretches like an elastic band; a small fist rides the nock so the hand and string move as one motion. The first-person draw is driven by a smoothstep of the charge and keeps the bow at a fixed depth (it used to slide toward the camera, which made it shrink mid-air). The first-person body's string is hidden by `setModelShadowOnly` (lines cannot use the depth-only material), and every model's string is updated from the same synced `bw` charge, so multiplayer sees the same stretch. |
| 2026-12-18 | SubQ Savant 1.4 | `24-chat-dev-commands.js` | Testing helpers in developer mode. `/give all [amount]` hands out every item type (one stack each) and rotates through the registry across calls because the inventory only holds 36 stacks; UI-only entries and unbreakable blocks are skipped. `/give list` prints every givable item id, and `/clearinv` empties the inventory without resetting the rotation. |
| 2026-12-18 | SubQ Savant 1.4 | `29-gamemode-selector.js`, `31-net-message-handler.js`, `32-remote-players.js`, `55-mining-interaction.js`, `58-player-update.js`, `63-skin-rendering.js`, `67-render-scale.js` | Animation sync + bow pose fixes. The state packet now carries bow charge (`bw`/`bh`) and eating progress (`ea`/`ep`/`eh`), so remote players see a drawn bow and a chewing player instead of a frozen arm; the shared model animator renders those poses from the synced fields. Remote mining cracks are keyed per player over a pool of four meshes instead of one shared overlay that only showed the last miner. The first-person bow pose no longer throws the arm behind the camera - the bow is held in view and drawn toward the face with charge - and the third-person pose brings both arms forward instead of backward. `vbwNetStats()` now reports each remote's bow/eat/mining pose for diagnosis. |
| 2026-12-18 | SubQ Savant 1.4 | `18-net-core.js`, `19-ping-meter.js`, `20-webrtc-fast-lane.js`, `25-lobby-ui.js`, `27-match-master.js`, `30-transport-rooms.js`, `03-lobby.html`, `01-base-hud.css`, `03-responsive-mobile.css` | One-relay + persistent-P2P policy. HiveMQ is now the only relay: the relay picker, custom server URL and relay latency ranking were removed (the flaky public sandboxes are gone from `RELAYS`), and HiveMQ is retried once before dropping to same-machine mode. The WebRTC fast lane no longer gives up after three attempts: failed links retry forever with capped exponential backoff plus jitter, a per-frame maintainer re-arms a direct link for every peer, a successful link resets the backoff, and a zero-ICE-candidate case is retried later instead of disabling P2P for the session. The relay keeps carrying traffic meanwhile, so there is no regression when P2P is impossible. |
| 2026-12-18 | SubQ Savant 1.4 | `03-texture-atlas.js`, `04-blocks-items.js` | Texture pass. Wool is now a woven 2x2 basket-weave fabric with lit thread edges and stray fibres instead of flat noise. Oak and jungle leaves are built from individual leaf strokes (lit tips, shaded undersides, dark gaps) over a canopy base. The bookshelf side is a real bookcase - varied worn books with highlight/shadow, shelf boards - and its top/bottom faces now use the planks tile, so it no longer has six identical faces. |
| 2026-12-18 | SubQ Savant 1.4 | `04-blocks-items.js`, `08-chunk-meshes.js`, `09-chunk-meshing.js`, `16-map-pvp-arena.js`, `66-main-loop.js` | Light-emitting blocks (glowstone, sea lantern, redstone lamp) now actually emit light. A new `BLOCK_LIGHT` table holds colour, self-glow, power and range; the chunk shader gets an `aGlow` vertex attribute that adds the block's own texture as emission, and a pool of six point lights follows the nearest emitters to the camera (0.12 s refresh, distance fade). Emitters are tracked in a `Map` kept in sync by `setBlock` and cleared with the world, so no per-frame world scan is needed. Verified in-browser: warm spill on the fireplace carpet disappears when the lamps are removed, and the lounge holds 60 FPS. |
| 2026-12-18 | SubQ Savant 1.4 | `03-texture-atlas.js`, `04-blocks-items.js`, `26-lounge.js` | Lounge overhaul. Six new decor blocks with procedural textures (Lapis, Purpur, Sea Lantern, Redstone Lamp, Bookshelf, Amethyst). The west-side parkour went from 17 flat 2x2 pads (levels 0-8, no gaps) to a 14-pad course with real gaps, a two-block sprint jump, 1x1 pads, a ladder wall and a level-13 finish dais - every jump and the ladder climb verified clearable in-browser with the real physics. The Match Master wizard was rebuilt (layered robe with gold hem/belt, beard, brows, pointed star hat, cape, emissive staff crystal with orbiting shards) with a per-frame idle bob/spin, and the stage got a purpur dais, amethyst-pillared backdrop, magic circle and lantern pillars. Added lounge decor: team-banded pillars with lantern caps, wall sconces, pergola walks, fireplace with chimney, reading corner, trophy podium, entrance planters, porch lanterns, two more trees and a team totem in each alcove. |
| 2026-12-18 | SubQ Savant 1.4 | `03-texture-atlas.js`, `51-dropped-items.js`, `62-skin-system.js`, `63-skin-rendering.js` | Flat held items (food, potions, materials, ladders) are no longer upside down: the new `applyTilePlaneUVs` maps plane sprites with the tile's top row up, like the UI icons, in first person, third person, off-hand and dropped items, and the first-person item faces the camera instead of away. Eating/drinking uses a vanilla-style use pose: the item comes to the mouth with a chew bob while the forearm drops toward the bottom-right in first person, and the third-person arm swings forward (it was raised backwards) with the head tipping over food or back for a potion. |
| 2026-12-18 | SubQ Savant 1.4 | `63-skin-rendering.js` | First-person shadow restored: the local body stays in the scene and keeps animating, but its meshes swap to a colour/depth-write-less material, so the main pass draws nothing while the shadow depth pass still casts the full silhouette. Third-person, spectator and invisible/dead states keep the normal materials. |
| 2026-12-18 | SubQ Savant 1.4 | `44-combat-clock.js`, `55-mining-interaction.js`, `57-combat.js` | The pre-match cage countdown now follows the lounge's mouse rules: LMB swings and RMB blocks/eats while the countdown runs, but attacks are particle-only (no PvP damage or knockback) and block placing/mining stay disabled until GO. |
| 2026-12-18 | OpenCode | `44-combat-clock.js`, `55-mining-interaction.js`, `57-combat.js` | Back/selfie camera view (F5 third-person front) no longer blocks mouse input: removed the `camMode === 2` guards that stopped LMB mining/attacking, RMB placing/using/eating and auto-attack, so all three camera modes play the same and raycasts still follow the player's look direction. |
| 2026-12-17 | SubQ Savant 1.4 | `06-renderer-scene.js` | More realistic outdoor light: the sun now dominates (2.9, slightly warmer) and the flat ambient/fill/bounce lights are cut back (hemisphere 0.34, ambient 0.05, fill 0.12, bounce 0.08), so shaded faces read as blue skylight instead of a second sun - deeper shadows and better depth without losing detail. Tuned by A/B screenshots from a fixed in-game camera. |
| 2026-12-17 | SubQ Savant 1.4 | `02-utils-settings-audio.js`, `68-options-bridge.js`, `47-chest-storage.js`, `52-arrows-throwables.js`, `53-tnt.js`, `55-mining-interaction.js`, `58-player-update.js` | Audio overhaul: the procedural SFX engine now mixes through channels wired to the options sliders (Blocks / Players / Friendly / Hostile / Ambient / UI) and humanizes repeated sounds with pitch variation. The player hurt sound is a synthesized vanilla-style "oof" (formant-filtered voice + body thud), with a matching death groan. Block break/place/mining/footsteps are material-aware (stone, wood, wool, glass, dirt, metal), crits and sweeps are richer, and new sounds cover falling landings, bow draw/shot, arrow impact, TNT fuse hiss, chest opening, chewing, throwing, ender-pearl landing and snowball hits. |
| 2026-12-17 | SubQ Savant 1.4 | `01-hud.html`, `01-base-hud.css`, `05a-extra-items.js`, `11-match-celebration.js`, `45-context-use-touch.js`, `47-chest-storage.js`, `52-arrows-throwables.js`, `55-mining-interaction.js`, `59-hud.js`, `60-death-respawn.js`, `63-skin-rendering.js`, `65-shop-upgrade-match.js` | Eating and golden-apple fixes: a chew animation driven by eat progress (instead of wall-clock), the correct main/off-hand is animated in first and third person, bite SFX, and holding use keeps eating the stack. Golden apples now take the vanilla 1.6 s, grant Absorption I (4 HP, 2 min) plus Regeneration II (5 s), and absorption hearts are drawn as their own yellow row above the HP bar so they stay visible at full health. |
| 2026-12-17 | SubQ Savant 1.4 | `32-remote-players.js`, `63-skin-rendering.js` | Skin textures now mipmap (nearest magnification, anisotropic trilinear minification) instead of point sampling, so layered skins keep their shading instead of flattening when the model is small on screen. |
| 2026-12-17 | OpenCode | `36-voxel-pathfinder.js`, `39-bot-brain.js` | Bot engine fixes: A* min-heap pop now sifts the last node down properly (it was comparing children against the popped root, so the open set degenerated into unsorted order); DEFEND_BASE keeps a bed intruder as its target instead of clearing it; restock RETREAT utility is no longer downgraded to 78. |
| 2026-12-17 | SubQ Savant 1.4 | `32-remote-players.js`, `01-base-hud.css` | Vanilla-style nametags: team bracket in team colour, white name, bot role, heart + colour-coded HP and ping on one line, with the same occlusion/distance hiding. |
| 2026-12-17 | SubQ Savant 1.4 | `63-skin-rendering.js` | Player models turn their body toward the direction of travel while the head keeps aiming; sprint lean and walk bob. No more moonwalking. |
| 2026-12-17 | SubQ Savant 1.4 | `45-context-use-touch.js`, `58-player-update.js`, `26-lounge.js`, `27-match-master.js`, `01-hud.html`, `04-touch-layout.css` | Mobile controls: analog stick with dead zone and sprint latch, Match Master tag/aim-cone interaction without right-click, lounge MENU + back flow, DROP button, haptics and long-press suppression. |
| 2026-12-17 | SubQ Savant 1.4 | `29-gamemode-selector.js` | Solo no longer auto-opens Match Setup on touch, so the panel stops blocking the stick/look zones; desktop keeps the shortcut. |
| 2026-12-17 | SubQ Savant 1.4 | `05a-extra-items.js` (new), `03-texture-atlas.js`, `52-arrows-throwables.js`, `64-generators.js`, `65-shop-upgrade-match.js` | Shop content: golden apple, magic milk, bridge egg, snowball, plus Heal Pool and Iron Forge team upgrades with procedural icons. |
| 2026-12-17 | SubQ Savant 1.4 | `55-mining-interaction.js` | Consumables now apply their heal and their effect together (golden apple was only granting absorption). |
| 2026-12-17 | SubQ Savant 1.4 | `46-inventory-core.js`, `47-chest-storage.js`, `48-spectator-inspect.js`, `49-slot-gestures.js`, `50-offhand-two-hands.js` | Vanilla-style inventory sorting: shift-click quick move (hotbar/main/chest/armour/off-hand), cross-container double-click gather, reliable drag suppression and cancellation. |
| 2026-12-17 | SubQ Savant 1.4 | `05-combat-config.js`, `44-combat-clock.js`, `54-raycasting.js`, `56-particles.js`, `57-combat.js` | Combat polish: line-of-sight sweeps and melee hits, dead/hidden targets skipped, damage-scaled impact particles, floating damage numbers, particle hit-stop, world-clamped knockback and tick-based W-tap. |
| 2026-12-17 | SubQ Savant 1.4 | `10-teams.js`, `61-status-bar.js` | Sidebar and scoreboard sort by standing: your team first, then living players, bed status, eliminated teams last. |
| 2026-12-17 | SubQ Savant 1.4 | `39-bot-brain.js`, `41-bot-wall-bypass.js`, `67-render-scale.js` | Bot soft-lock fixes: a bot far from base with a full wallet and no blocks now walks home to restock instead of camping a generator; the stuck-abort keeps a melee target only when it is genuinely in reach, ending the abort/jump loop across gaps. Added `vbwDebug.botCanShop(name)` for diagnosing camp reports. Verified with a simulation clock that advances with `performance.now()` - no stall over 2.3 s on Classic, Lighthouse or the other maps. |
| 2026-12-15 | SubQ | all of `src/`, `scripts/`, `.github/`, docs | Split the original single-file game (`archive/original-single-file.html`) into an ordered source tree; added the zero-dependency build/dev scripts, GitHub Pages workflow, README and this AGENT.md. Verified the rebuilt JS, CSS and body HTML are identical to the original. |
