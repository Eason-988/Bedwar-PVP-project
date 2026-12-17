/* ---- Vanilla-style slot gestures -----------------------------------------
   Holding LMB and dragging across slots spreads the held stack evenly over
   them; holding RMB drops one item per slot. A drag only arms once the
   pointer leaves the slot it started on, and the click/contextmenu events
   that follow are swallowed, so plain clicks keep their old behaviour. */
let slotDrag = null;
let suppressSlotEventUntil = 0;
let suppressSlotEventType = '';
function consumeSuppressedSlotClick(type) {
  const wanted = type || 'click';
  if (performance.now() < suppressSlotEventUntil && suppressSlotEventType === wanted) {
    suppressSlotEventUntil = 0; suppressSlotEventType = '';
    return true;
  }
  return false;
}
function slotStackAt(kind, index) {
  if (kind === 'chest') return chestInv ? chestInv[index] : null;
  if (kind === 'inv') return inv[index];
  return null;
}
function setSlotStackAt(kind, index, stack) {
  if (kind === 'chest') { if (chestInv) chestInv[index] = stack; }
  else if (kind === 'inv') inv[index] = stack;
}
function slotKey(kind, index) { return kind + ':' + index; }
function slotFromEvent(e) {
  const el = e.target && e.target.closest ? e.target.closest('.slot') : null;
  if (!el || el.dataset.slotKind === undefined) return null;
  const kind = el.dataset.slotKind;
  if (kind !== 'inv' && kind !== 'chest') return null;
  return { kind, index: parseInt(el.dataset.slotIndex, 10) };
}
function beginSlotDrag(kind, index, button) {
  if (player.spectator) return;
  if (button !== 0 && button !== 2) return;
  /* A new gesture always wins over a stale suppression window. */
  suppressSlotEventUntil = 0; suppressSlotEventType = '';
  slotDrag = { kind, index, button, visited: [], active: false };
}
function dragVisit(slot) {
  if (!slotDrag || !slot) return;
  const key = slotKey(slot.kind, slot.index);
  if (slotDrag.visited.some(v => slotKey(v.kind, v.index) === key)) return;
  if (!slotDrag.active) {
    /* The start slot is only a click until the pointer reaches another slot. */
    if (slot.kind === slotDrag.kind && slot.index === slotDrag.index) return;
    if (!cursorItem) {
      /* LMB picks the stack up; RMB with an empty cursor has nothing to do. */
      if (slotDrag.button !== 0) return;
      const stack = slotStackAt(slotDrag.kind, slotDrag.index);
      if (!stack) return;
      cursorItem = stack;
      setSlotStackAt(slotDrag.kind, slotDrag.index, null);
    }
    /* The slot the drag started on participates too, exactly like vanilla. */
    slotDrag.visited.push({ kind: slotDrag.kind, index: slotDrag.index });
    slotDrag.active = true;
  }
  slotDrag.visited.push(slot);
  updateUI();
}
function finishSlotDrag() {
  if (!slotDrag) return;
  const drag = slotDrag; slotDrag = null;
  if (!drag.active) { updateUI(); return; }
  /* Swallow the click/contextmenu that follows an active drag, even when no
     slot accepted the stack. */
  suppressSlotEventUntil = performance.now() + 250;
  suppressSlotEventType = drag.button === 2 ? 'contextmenu' : 'click';
  if (!cursorItem) { updateUI(); return; }
  const id = cursorItem.id, max = ITEMS[id] ? ITEMS[id].stack : 64;
  const targets = [];
  for (const v of drag.visited) {
    const s = slotStackAt(v.kind, v.index);
    if (s && s.id !== id) continue;                 // never touch a different item
    const room = s ? max - s.count : max;
    if (room > 0) targets.push({ v, room, stack: s });
  }
  if (targets.length) {
    if (drag.button === 2) {
      /* Right drag: one item per visited slot. */
      for (const t of targets) {
        if (cursorItem.count <= 0) break;
        if (t.stack) t.stack.count++;
        else {
          const st = { id, count: 1 };
          if (typeof cursorItem.durability === 'number') st.durability = cursorItem.durability;
          setSlotStackAt(t.v.kind, t.v.index, st);
        }
        cursorItem.count--;
      }
    } else {
      /* Left drag: round-robin, so every slot ends up with an even share. */
      let i = 0, guard = 0;
      while (cursorItem.count > 0 && guard++ < 4096) {
        const t = targets[i % targets.length];
        if (t.room <= 0) { i++; if (i > targets.length * max) break; continue; }
        if (!t.stack) {
          t.stack = { id, count: 0 };
          if (typeof cursorItem.durability === 'number') t.stack.durability = cursorItem.durability;
          setSlotStackAt(t.v.kind, t.v.index, t.stack);
        }
        t.stack.count++; t.room--; cursorItem.count--; i++;
      }
    }
  }
  if (cursorItem.count <= 0) cursorItem = null;
  if (drag.visited.some(v => v.kind === 'chest')) syncActiveChest();
  updateUI();
}
/* pointercancel / tab hide / window blur can eat the mouseup, leaving the
   drag armed forever. Abort it and swallow the trailing synthetic event. */
function cancelSlotDrag() {
  if (!slotDrag) return;
  const drag = slotDrag; slotDrag = null;
  if (drag.active) { suppressSlotEventUntil = performance.now() + 250; suppressSlotEventType = drag.button === 2 ? 'contextmenu' : 'click'; }
  updateUI();
}
document.addEventListener('mousemove', e => { if (slotDrag) dragVisit(slotFromEvent(e)); });
document.addEventListener('mouseup', () => { if (slotDrag) finishSlotDrag(); });
document.addEventListener('pointercancel', cancelSlotDrag);
document.addEventListener('touchcancel', cancelSlotDrag);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelSlotDrag(); });
addEventListener('blur', cancelSlotDrag);
/* Keep the browser menu from popping up when a right-drag ends off-slot. */
document.addEventListener('contextmenu', e => {
  if (suppressSlotEventType === 'contextmenu' && performance.now() < suppressSlotEventUntil) e.preventDefault();
}, true);
