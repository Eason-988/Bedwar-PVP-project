/* ============================================================================
   VOXEL BED WARS - MULTIPLAYER EDITION v8.1
   v8.1 INVENTORY / LOUNGE / OFF-HAND PASS:
   - Vanilla inventory gestures: right-click splits a stack in half (or places
     exactly one item when a stack rides the cursor), holding LMB and dragging
     spreads the held stack evenly across every crossed slot, and an RMB drag
     drops one item per slot. Works in the inventory, the chest and the
     off-hand slot; a slot is never processed twice in one drag.
   - The lounge is now played like a match: F5 cycles the camera, LMB/RMB
     swing and use items, 1-9 select the hotbar, E opens the inventory, Q
     drops and F swaps the off-hand. Block edits are refused (the lounge is
     shared and indestructible) and entity hits only spark particles - no
     damage, knockback or hurt flash ever lands there, even mid-swing.
   - The off-hand is a real second hand: an off-hand slot in the inventory
     screen, a stack count on the HUD, and right-click falls back to the
     off-hand when the main hand cannot use the click (dual wielding), for
     blocks, food, bows and throwables alike.
   v8.0 FEEL / BOTS / PERFORMANCE PASS:
   - Third person is vanilla now: the boom rides the real view vector (4
     blocks, no horizontal re-normalisation), the camera keeps the player's
     exact rotation so the crosshair still aims at the world, it clips against
     terrain and eases back out, and F5's front view mirrors pitch like Java.
   - The inventory portrait follows the cursor anywhere on the page, not just
     over the panel, and no longer snaps back when the pointer leaves the
     inventory. The look is eased and resets when the panel closes.
   - Combat uses modern charge gating: crits need a full charge, a fall, no
     sprint and no ladder; sweeps need a full charge; a miss spends the attack
     cooldown; sprint hits get vanilla's extra knockback and the vertical pop
     was raised toward Java values.
   - Bot A* prefers straight bridge runs and a post-pass reorders each
     staircase into long X/Z legs (the "sneak shaped" snake is gone), while
     rejecting reorders that would route through terrain.
   - Bots no longer camp: the anti-camp lease no longer requires a full stack,
     GATHER_GEN loses value the longer a bot stays home, and an affordable
     shop trip outranks farming. They restock 24-48 wool instead of leaving
     with 16, so they can finish a crossing.
   - Bot combat no longer aborts itself: the melee latch has hysteresis (the
     reaction delay is not retriggered at the reach boundary), the watchdog
     keeps the target while a fight is productive, and bots press in when a
     swing is charged instead of orbiting at max reach.
   - Mid-bridge stalls are self-healing: a bot that neither moves nor places
     a block for 0.7 s drops its path and blacklists the cell instead of
     waiting on the watchdog. When A* returns no path but the goal is across
     a gap, the bot keeps bridging greedily toward it; a dry bot at a void
     edge heads home to restock instead of pacing on the lip. The support
     block under the body centre is preferred, so wide-bridge junctions no
     longer pin the edge clamp.
   - Performance: allocation-free look Euler, reused A* heap/set/map buffers,
     one narrow-bridge voxel probe per bot frame, and the off-hand overlay is
     hidden in third person.
   v7.9 PHYSICAL LOBBY PASS:
   - Rooms now open into a walkable lounge (shared by host and guests) instead
     of the menu overlay. Players see each other move, can do parkour and chat.
   - The Match Master NPC opens the setup panel: host picks mode / map / bots
     and starts; every player picks a team there.
   - Starting teleports everyone into a sky cage above the map with invisible
     collision walls and a shared 10 s wall-clock countdown, then drops them on
     their team spawns.
   - After the result countdown the whole room returns to the same lounge.
   - Joining is refused while a match is running (the mid-game world build
     used to crash late joiners).
   - Nametags are now occlusion-tested and owned by one update pass, so they
     no longer flash through walls / off-screen.
   - Map, mode and teams are locked the moment a match starts.
   v7.8 LOBBY / SPECTATOR PASS:
   - Matches no longer own the room. After the result screen (10 s celebration
     countdown) every player is sent back to the SAME lobby, keeping the relay
     connection, roster and team picks, so the host can start another match
     without creating a new room.
   - Eliminated players become spectators immediately; the blocking DEFEATED
     window is gone.
   - Spectators get only the free camera and the third-person orbit. The
     first-person view and the followed player's inventory sync were removed.
   - The spectator hotbar is a dedicated kit: a tracker compass (cycles the
     remaining players, count updates as they die) and an exit cross that
     returns to the lobby. The real inventory is stashed and restored when
     the spectator session ends.
   - Match end resets maps, upgrades, armour, loot, chests and stats before
     the lobby returns.
   v7.7 ONLINE SYNC / NAMETAG / DEATH-VISIBILITY PASS:
   - A player can no longer be invisible on another client while their block
     edits still apply. Model creation used to depend entirely on the lobby
     roster, so one missed retained presence (relay reconnect, LWT race) left
     the player with no model forever. State keyframes now carry name + team,
     and a state packet from an unknown id creates the model itself; presence
     is also re-asserted every few seconds so a wiped retained topic heals.
   - Presence drops no longer remove a player who is still actively sending
     over an open P2P link (relay blip / reconnect churn), and a presence loss
     no longer leaves a permanently ghosted roster entry.
   - Nametags are initialised off-screen and hidden whenever the projection is
     non-finite or outside the viewport, so tags can no longer flash in the
     screen corner. Dead/respawning tags are hidden by a single owner instead
     of two writers toggling display every frame.
   - The local player's body is hidden while dead / awaiting respawn, in free
     and third-person spectator view as well as third-person play (it used to
     be forced visible by the camera update).
   v7.6 BOT BRIDGE-EDGE FIX (bots refused to bridge while an enemy was close):
   - Combat bots stalled on the lip of a one-block gap. The combat branch only
     executed a pending BRIDGE waypoint when the enemy was farther than ~2.85
     blocks, so a bot fighting a player or another bot across the gap kept
     strafing on the edge with wool in hand and never placed the block. A pending
     bridge waypoint is now completed first; melee still fires from the new
     block, so a bot that was "stuck at the edge" walks across instead.
   - Added a read-only `vbwDebug.bridgeDiag(name)` dump of the last bridge
     placement gates (aim/reach, adjacent support, ledge distance, pitch and
     cooldown) backed by a per-frame `_lastBridge` snapshot, to diagnose future
     edge stalls without guessing which gate rejected the block.
   v7.5 BOT ENGINE PASS (base camping, friendly-wall mining, routing):
   - Bots no longer park on their home generators. The old utility table gave
     GATHER_GEN a flat 95 at zero wool while BUY_GEAR capped at 86, so a bot
     with 64 iron never walked to the shop. An affordable wool stack now always
     outranks farming, and a bot that cannot afford wool is sent home instead of
     orbiting a distant gem generator.
   - Bots never rush a bridge with an empty inventory. Rushing off the spawn
     pad with 0 wool (and no iron to buy more) was the other half of the loop.
   - Only blocks actually placed during the match are mineable. Previously
     every block at or above deck height counted as "player placed", so bots
     tunnelled through their own keep walls, bed posts and map decoration.
     Bot-owned bed defences are additionally protected from their owner; A*
     now routes out through the keep doorway instead of breaching a wall.
   - A hard anti-camp lease forces a departure after 20 s at home, even if the
     utility table still likes shopping.
   - The watchdog now marks the blocking waypoint as bad instead of the
     destination, so generators, the shop and enemy beds are not blacklisted
     for 9 s at a time.
   - A* has a larger node budget for cross-map routes, and refuses to return a
     partial exploration blob that never gets meaningfully closer.
   - Placement checks refuse to put a block inside another entity (player,
     remote or other bot), while still allowing the intentional scaffold block
     under a jumping bot.
   - Generator/shop watchdog understands "stocked" and "can afford shop", so a
     full bot is never classified as busy farming.
   v7.4 INSPECTION PASS (arena bots + spectator camera):
   - Arena bots no longer idle on their spawn pads: the "perched above the
     deck" watchdog is mode-aware, and PvP bots with no target keep hunting.
   - Bots now stack up to reach a player camping on high ground: they lock one
     block column for the whole climb, keep a 250 ms pursuit lease so the jump
     arc is not interrupted, and stop only once the tower top reaches the
     target's feet (measuring the live position ended every climb at its apex).
   - A bot standing on the tower it just built is not treated as "stranded on a
     roof" while its target is still above it, so it fights instead of walking
     back down.
   - New inspection / spectator camera with three modes: free fly, first person
     (ride a target's eyes) and third person (orbit behind a target). F5 cycles
     the views, Q/E switch target, and bots are valid targets. It starts after
     a local death (then respawns as usual) and can be entered at any time with
     /gamemode spectator, leaving with /gamemode survival.
   v7.3 BACKGROUND-TAB PASS (no more "hide the tab to stop taking damage"):
   - The simulation no longer depends on requestAnimationFrame. A watchdog on
     the frame clock notices when the browser stops delivering frames (hidden
     tab, occluded/minimised window, throttled embed) and drives the same world
     step from a timer, replaying the elapsed time in fixed 50 ms substeps and
     skipping rendering. State packets, death/respawn, knockback, TNT and
     generators therefore keep running while a player is tabbed out.
   - Invulnerability (i-frames) and respawn shield are wall-clock deadlines now
     instead of dt-decayed counters, so a stalled tick loop can never leave a
     player permanently immune to follow-up hits.
   - Health is published from the main step rather than from updatePlayer, so
     a dead/spectating player still broadcasts health 0 (previously the last
     packet was sent while still alive and nobody saw the kill).
   - Hits are shown on the attacker's screen immediately; the victim's own
     state packet remains authoritative and corrects the estimate.
   - Losing focus releases movement keys / mining, so a hidden player cannot
     keep walking and swinging while away.
   - Nametags mark a player who stops reporting as AFK instead of showing a
     stale ping.
   v7.2 LATENCY PASS (ping meters + "smooth free server" selection):
   - Outgoing traffic is coalesced into ONE MQTT publish per frame instead of
     one publish per message (state + mining + block edits used to open 2-3
     packets every frame and queue up behind each other on a shared broker).
   - State packets only carry what changed (animation/appearance fields move
     to a 1 s keyframe), positions use 2 decimals, idle keep-alives dropped
     from 5/s to ~1.3/s.
   - The host measures every free relay before creating a room and picks the
     lowest round-trip time; the result is cached so later rooms connect
     instantly. Eclipse Paho added as a fourth free broker.
   - Live ping meter in the top-left HUD (round trip to the relay, in ms) and
     a ping value on every player nametag (round trip to that player, in ms).
   - Remote interpolation delay lowered to ~55 ms (was 90 ms) with tighter,
     idle-gap-aware jitter tracking.
   v7.0 NETWORKING PASS:
   - PeerJS / WebRTC P2P transport removed.
   - Multiplayer now runs over a free, public MQTT-over-WebSocket relay
     (EMQX / HiveMQ / Mosquitto, no account or API key required).
   - Broker fan-out replaces the host star topology: latency no longer depends
     on the host's upload speed, and NAT / firewalls cannot block a join.
   - Room state is published as retained topics (roster, skins, lobby) so late
     joiners and reconnecting clients resync automatically.
   - Message dedupe (per-message id + sequence numbers) keeps QoS redelivery
     from applying damage, block edits or pickups twice.
   - Remote players keep strict interpolation with a small, capped correction
     window; snapshot rate raised and adaptive jitter buffer tightened.
   v6.2 CLEANUP PASS (kept):
   - Bloom / TAA / god-ray passes removed; no FPS counter or adaptive res.
   - Reinforced Glass (id 43) kept, "Normal Glass" (id 27) removed.
   ========================================================================== */

/* three.js import with CDN fallback: an import map only names one URL, so if
   that CDN is down the whole game would otherwise fail to boot. */
const THREE = await (async () => {
  const urls = [
    'three',
    'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
    'https://unpkg.com/three@0.160.0/build/three.module.js',
    'https://esm.sh/three@0.160.0'
  ];
  let lastErr = null;
  for (const url of urls) {
    try { return await import(url); } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Could not load three.js');
})();

