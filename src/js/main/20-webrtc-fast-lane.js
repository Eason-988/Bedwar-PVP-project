/* ============================================================================
   WEBRTC FAST LANE (gameplay traffic never touches the broker)
   ----------------------------------------------------------------------------
   A free public MQTT broker is a great signalling server but a terrible game
   server: measured round trips on the free sandboxes are 200-400 ms from many
   networks, and every packet in both directions pays that twice.

   So the relay now only carries the lobby: presence, skins, roster and the
   SDP/ICE handshake. Once two players know about each other they open a direct
   RTCPeerConnection (free STUN, no TURN, no account) and movement, mining,
   block edits, damage and chat travel peer-to-peer. Same-region players
   typically see 10-40 ms instead of 200+, and if a pair cannot punch through
   NAT (strict/symmetric) their messages simply keep using the relay, so the
   worst case is the old behaviour.

   Two channels per pair:
     vbw-fast   unordered, no retransmits -> state / mining / ping probes
     vbw        ordered, reliable         -> blocks, damage, chat, items
   ========================================================================== */
const PEER = new Map();               // peerId -> link
const PEER_TRIES = new Map();         // peerId -> failed attempts since the last open link
const PEER_RETRY_AT = new Map();      // peerId -> earliest time for the next attempt
const PEER_BACKOFF_BASE = 3000;
const PEER_BACKOFF_MAX = 30000;
const RTC_SUPPORTED = (typeof RTCPeerConnection !== 'undefined');
const RTC_CONFIG = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
};
const DC_FAST_TYPES = { st: 1, mine: 1, pi: 1, po: 1 };

function isFastMessage(msg) { return !!(msg && DC_FAST_TYPES[msg.t]); }
function peerLinkOpen(link) {
  return !!(link && ((link.dcFast && link.dcFast.readyState === 'open') || (link.dcRel && link.dcRel.readyState === 'open')));
}
function dcSend(link, msg) {
  if (!link || !msg) return false;
  let dc = isFastMessage(msg) ? link.dcFast : link.dcRel;
  /* If the unordered fast channel is not ready yet (or failed independently)
     use the reliable direct channel while it is open; it is still far better
     than falling back to the relay. Never push reliable traffic on the
     unreliable channel. */
  if ((!dc || dc.readyState !== 'open') && link.dcRel && link.dcRel.readyState === 'open') dc = link.dcRel;
  if (!dc || dc.readyState !== 'open') return false;
  try { dc.send(JSON.stringify(msg)); return true; } catch (e) { return false; }
}
function rtcSignal(peerId, payload, qos) {
  if (!NET.myId || !peerId) return;
  rawPublish(NT('u/' + peerId), stampMsg(Object.assign({ t: 'rtc', to: peerId }, payload)), { qos: qos === undefined ? 1 : qos });
}
/* P2P is the latency-critical path, so a failed direct link is never abandoned
   for the session: it is retried with capped exponential backoff (plus jitter,
   so both ends do not retry in lockstep) until it opens or the peer leaves.
   The relay keeps carrying traffic in the meantime, so gameplay never waits. */
function peerBackoff(tries) {
  const delay = Math.min(PEER_BACKOFF_MAX, PEER_BACKOFF_BASE * Math.pow(2, Math.max(0, (tries || 1) - 1)));
  return delay * (0.8 + Math.random() * 0.4);
}
function schedulePeerRetry(peerId) {
  PEER_RETRY_AT.set(peerId, performance.now() + peerBackoff(PEER_TRIES.get(peerId) || 0));
}
function clearPeerRetry(peerId) {
  PEER_RETRY_AT.delete(peerId);
}
function closePeerLink(peerId, retry) {
  const link = PEER.get(peerId);
  if (!link) return;
  PEER.delete(peerId);
  link.dead = true;
  clearTimeout(link.kickTimer); clearTimeout(link.helloTimer); clearTimeout(link.giveUpTimer);
  try { if (link.dcRel) link.dcRel.close(); } catch (e) { }
  try { if (link.dcFast) link.dcFast.close(); } catch (e) { }
  try { link.pc.close(); } catch (e) { }
  /* Drop samples/pending probes for the old path; the next probe measures
     whichever transport is actually active now. */
  if (typeof resetPeerPing === 'function') resetPeerPing(peerId);
  if (!NET.players.has(peerId)) { PEER_TRIES.delete(peerId); clearPeerRetry(peerId); return; }
  if (retry && NET.myId) schedulePeerRetry(peerId);
}
function closeAllPeerLinks() { for (const id of [...PEER.keys()]) closePeerLink(id, false); PEER_TRIES.clear(); PEER_RETRY_AT.clear(); }

function attachDataChannel(link, dc, fast) {
  dc.binaryType = 'arraybuffer';
  dc.onopen = () => {
    link.lastRecv = performance.now();
    /* A working P2P link resets the backoff so a later blip retries quickly
       instead of inheriting the delay from an old failure streak. */
    PEER_TRIES.set(link.id, 0);
    clearPeerRetry(link.id);
    if (!link.openedAt) {
      link.openedAt = performance.now();
      /* Ask for a full state packet right away instead of waiting for the next
         one-second keyframe, and immediately re-measure latency on the new
         direct path instead of keeping the relay's EMA. */
      _lastSentState.lastFull = 0;
      if (typeof resetPeerPing === 'function') resetPeerPing(link.id);
      PING.lastPeerPing = 0;
      updatePingMeter();
    }
  };
  dc.onclose = () => {
    if (link.dcRel === dc) link.dcRel = null;
    if (link.dcFast === dc) link.dcFast = null;
    if (!link.dead && !peerLinkOpen(link)) closePeerLink(link.id, true);
  };
  dc.onerror = () => { };
  dc.onmessage = ev => {
    link.lastRecv = performance.now();
    let data;
    try { data = JSON.parse(ev.data); } catch (e) { return; }
    if (Array.isArray(data)) { for (const m of data) handleNetData(m, link.id); }
    else handleNetData(data, link.id);
  };
}

function sendOffer(link) {
  if (!link || link.pc.signalingState !== 'stable') return;
  link.pc.createOffer()
    .then(off => link.pc.setLocalDescription(off))
    .then(() => rtcSignal(link.id, { k: 'offer', sdp: link.pc.localDescription }))
    .catch(() => { });
}
function flushPendingIce(link) {
  const list = link.pendingIce; link.pendingIce = [];
  for (const c of list) { try { link.pc.addIceCandidate(c).catch(() => { }); } catch (e) { } }
}

function createPeerLink(peerId) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const link = {
    id: peerId, pc, dcRel: null, dcFast: null,
    initiator: String(NET.myId) < String(peerId),
    openedAt: 0, lastRecv: 0, pendingIce: [], candCount: 0,
    kickTimer: 0, helloTimer: 0, giveUpTimer: 0
  };
  pc.onicecandidate = e => {
    if (e && e.candidate) {
      link.candCount++;
      let c = e.candidate;
      try { c = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate; } catch (err) { }
      rtcSignal(peerId, { k: 'ice', c }, 0);
    }
  };
  pc.onconnectionstatechange = () => {
    const st = pc.connectionState;
    if (st === 'failed' || st === 'closed') closePeerLink(peerId, true);
  };
  pc.ondatachannel = ev => {
    const dc = ev.channel;
    const fast = dc.label === 'vbw-fast';
    if (fast) link.dcFast = dc; else link.dcRel = dc;
    attachDataChannel(link, dc, fast);
  };
  if (link.initiator) {
    /* Only the lower id creates the channels; both directions share them. */
    link.dcRel = pc.createDataChannel('vbw', { ordered: true });
    link.dcFast = pc.createDataChannel('vbw-fast', { ordered: false, maxRetransmits: 0 });
    attachDataChannel(link, link.dcRel, false);
    attachDataChannel(link, link.dcFast, true);
    sendOffer(link);
  } else {
    /* If the offer was lost (e.g. it raced the subscription) nudge the peer. */
    link.helloTimer = setTimeout(() => {
      if (!peerLinkOpen(link) && link.pc.signalingState === 'stable' && !link.pc.remoteDescription)
        rtcSignal(peerId, { k: 'hello' });
    }, 1200);
  }
  link.kickTimer = setTimeout(() => { if (!peerLinkOpen(link)) closePeerLink(peerId, true); }, 9000);
  /* No ICE candidate at all usually means no usable interface or WebRTC is
     blocked, but that can change (network switch, VPN toggled, permissions).
     Retry later on the normal backoff instead of giving up for the session. */
  link.giveUpTimer = setTimeout(() => {
    if (!peerLinkOpen(link) && link.candCount === 0) closePeerLink(peerId, true);
  }, 4500);
  return link;
}

function ensurePeerLink(peerId, force) {
  if (!RTC_SUPPORTED || !NET.myId || !peerId || peerId === NET.myId) return null;
  if (!force && !NET.players.has(peerId)) return null;
  if (NET.transport !== 'mqtt' || !relayClient) return null;
  const cur = PEER.get(peerId);
  if (cur && cur.pc.connectionState !== 'closed' && cur.pc.connectionState !== 'failed') return cur;
  if (cur) closePeerLink(peerId, false);
  PEER_TRIES.set(peerId, (PEER_TRIES.get(peerId) || 0) + 1);
  let link = null;
  try { link = createPeerLink(peerId); } catch (e) { schedulePeerRetry(peerId); return null; }
  PEER.set(peerId, link);
  return link;
}

/* Runs every frame from pingTick: keeps a direct link for every player in the
   room, and re-arms one that was closed or never opened once its backoff has
   elapsed. Without this, a peer that failed three handshakes stayed on the
   relay (200-400 ms) for the rest of the match. */
function maintainPeerLinks(now) {
  if (!RTC_SUPPORTED || NET.transport !== 'mqtt' || !relayClient) return;
  for (const pid of NET.players.keys()) {
    if (pid === NET.myId) continue;
    const link = PEER.get(pid);
    const state = link ? link.pc.connectionState : '';
    if (link && (peerLinkOpen(link) || (state !== 'failed' && state !== 'closed'))) continue;
    if (now < (PEER_RETRY_AT.get(pid) || 0)) continue;
    ensurePeerLink(pid);
  }
}

function handleRtcSignal(data, src) {
  if (!RTC_SUPPORTED || !data) return;
  const from = data.from || src;
  if (!from || String(from) === String(NET.myId)) return;
  const link = ensurePeerLink(from, true);
  if (!link) return;
  if (data.k === 'offer') {
    if (!data.sdp) return;
    link.pc.setRemoteDescription(data.sdp)
      .then(() => link.pc.createAnswer())
      .then(ans => link.pc.setLocalDescription(ans))
      .then(() => { rtcSignal(from, { k: 'answer', sdp: link.pc.localDescription }); flushPendingIce(link); })
      .catch(() => closePeerLink(from, true));
  } else if (data.k === 'answer') {
    if (!data.sdp || link.pc.signalingState !== 'have-local-offer') return;
    link.pc.setRemoteDescription(data.sdp).then(() => flushPendingIce(link)).catch(() => closePeerLink(from, true));
  } else if (data.k === 'ice') {
    if (!data.c) return;
    if (link.pc.remoteDescription) { try { link.pc.addIceCandidate(data.c).catch(() => { }); } catch (e) { } }
    else link.pendingIce.push(data.c);
  } else if (data.k === 'hello') {
    if (link.initiator && link.pc.signalingState === 'stable' && !link.pc.remoteDescription) sendOffer(link);
  }
}


