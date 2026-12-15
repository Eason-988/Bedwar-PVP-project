  /* ============================================================================
     LAYER 2: VoxelPathfinder (Bit-Packed Binary Min-Heap 3D A*)
     ========================================================================== */
  class VoxelPathfinder {
    constructor(grid) {
      this.grid = grid;
      this.cardinals = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      this.diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
      /* Reused across searches: findPath runs several times a second per bot,
         and allocating a heap array, two sets and a map every call was pure
         garbage. The searches never nest, so one scratch set per instance is
         safe. */
      this._open = [];
      this._closed = new Set();
      this._gScore = new Map();
      this._bad = new Set();
    }

    _packKey(x, y, z) {
      return ((x + 512) & 1023) | (((z + 512) & 1023) << 10) | ((y & 255) << 20);
    }

    _packCell2D(x, z) {
      return ((x + 512) & 1023) | (((z + 512) & 1023) << 10);
    }

    snapStartVoxel(pos) {
      const gx = Math.floor(pos.x);
      const gz = Math.floor(pos.z);
      const baseY = Math.floor(pos.y + 0.05);
      const offsets = [0, 1, -1, 2, -2, -3, -4];
      for (let i = 0; i < offsets.length; i++) {
        const gy = baseY + offsets[i];
        if (this.grid.isWalkable(gx, gy, gz)) return {x: gx, y: gy, z: gz};
      }
      const r = 0.28;
      const sideOffsets = [[r, 0], [-r, 0], [0, r], [0, -r]];
      for (let s = 0; s < sideOffsets.length; s++) {
        const sx = Math.floor(pos.x + sideOffsets[s][0]);
        const sz = Math.floor(pos.z + sideOffsets[s][1]);
        for (let i = 0; i < offsets.length; i++) {
          const gy = baseY + offsets[i];
          if (this.grid.isWalkable(sx, gy, sz)) return {x: sx, y: gy, z: sz};
        }
      }
      return {x: gx, y: clamp(baseY, 1, WORLD_H - 4), z: gz};
    }

    snapGoalVoxel(goalPos) {
      const gx = Math.floor(goalPos.x);
      const gz = Math.floor(goalPos.z);
      const baseY = Math.floor(goalPos.y + 0.05);
      const offsets = [0, 1, -1, 2, -2, -3];
      for (let i = 0; i < offsets.length; i++) {
        const gy = baseY + offsets[i];
        if (this.grid.isWalkable(gx, gy, gz)) return {x: gx, y: gy, z: gz};
      }
      let best = null, bestDist = 1e9;
      for (let r = 1; r <= 4; r++) {
        for (let ox = -r; ox <= r; ox++) {
          for (let oz = -r; oz <= r; oz++) {
            if (Math.abs(ox) !== r && Math.abs(oz) !== r) continue;
            for (let oy = -2; oy <= 2; oy++) {
              const wy = baseY + oy;
              if (!this.grid.isWalkable(gx + ox, wy, gz + oz)) continue;
              const d = Math.hypot(ox, oy, oz);
              if (d < bestDist) {
                bestDist = d;
                best = {x: gx + ox, y: wy, z: gz + oz};
              }
            }
          }
        }
        if (best) return best;
      }
      return {x: gx, y: clamp(baseY, 1, WORLD_H - 4), z: gz};
    }

    _heapPush(heap, node) {
      heap.push(node);
      let idx = heap.length - 1;
      while (idx > 0) {
        const parentIdx = (idx - 1) >> 1;
        if (heap[parentIdx].f <= node.f) break;
        heap[idx] = heap[parentIdx];
        idx = parentIdx;
      }
      heap[idx] = node;
    }

    _heapPop(heap) {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        let idx = 0;
        const len = heap.length;
        while (true) {
          const left = (idx << 1) + 1;
          const right = left + 1;
          let smallest = idx;
          if (left < len && heap[left].f < heap[smallest].f) smallest = left;
          if (right < len && heap[right].f < heap[smallest].f) smallest = right;
          if (smallest === idx) break;
          heap[idx] = heap[smallest];
          idx = smallest;
        }
        heap[idx] = last;
      }
      return top;
    }

    _estimateWallBreachCost(bot, gx, gy, gz) {
      let totalTime = 0;
      let hasBlock = false;
      for (let oy = 0; oy <= 1; oy++) {
        const id = getBlock(gx, gy + oy, gz);
        if (!id || isLadderBlock(id)) continue;
        if (!botIsPlayerPlacedBlock(bot, gx, gy + oy, gz, id)) return Infinity;
        hasBlock = true;
        const toolId = botBestToolForBlock(bot, id);
        const bt = botCalcBreakTime(bot, id, toolId);
        if (!isFinite(bt)) return Infinity;
        totalTime += bt;
      }
      if (!hasBlock) return Infinity;
      return 3.2 + totalTime * 4.5;
    }

    findPath(bot, goalPos, opts) {
      opts = opts || {};
      const maxNodes = opts.maxNodes || (gameMode === 'pvp' ? 2400 : 3200);
      const allowBridging = opts.allowBridging !== false && (bot.blockCount | 0) > 0;
      const allowMining = opts.allowMining !== false;
      const maxBridgeBlocks = Math.max(0, bot.blockCount | 0);
      const deckY = botDeckFeetY();

      const start = this.snapStartVoxel(bot.pos);
      const goal = this.snapGoalVoxel(goalPos);

      if (start.x === goal.x && start.y === goal.y && start.z === goal.z) {
        bot.pathBlocked = false;
        return [{x: goal.x + 0.5, y: goal.y, z: goal.z + 0.5, action: 'WALK'}];
      }

      const nowMs = performance.now();
      const badLookup = this._bad;
      badLookup.clear();
      if (bot.badCells && bot.badCells.size > 0) {
        bot.badCells.forEach((exp, kStr) => {
          if (exp > nowMs) {
            const parts = kStr.split(',');
            badLookup.add(this._packCell2D(parts[0] | 0, parts[1] | 0));
          }
        });
      }

      const open = this._open;
      open.length = 0;
      const closed = this._closed;
      closed.clear();
      const gScore = this._gScore;
      gScore.clear();

      const startKey = this._packKey(start.x, start.y, start.z);
      const startH = Math.hypot(goal.x - start.x, goal.y - start.y, goal.z - start.z);
      const startNode = {x: start.x, y: start.y, z: start.z, g: 0, f: startH, action: 'WALK', dirIdx: -1, bridgesUsed: 0, parent: null};
      this._heapPush(open, startNode);
      gScore.set(startKey, 0);

      let bestNode = startNode;
      let bestH = startH;
      let expanded = 0;

      const tryRelax = (nx, ny, nz, ng, action, dirIdx, bridgesUsed, parent) => {
        const nKey = this._packKey(nx, ny, nz);
        if (closed.has(nKey)) return;
        const prev = gScore.get(nKey);
        if (prev === undefined || ng < prev) {
          gScore.set(nKey, ng);
          const h = Math.hypot(goal.x - nx, goal.y - ny, goal.z - nz);
          this._heapPush(open, {x: nx, y: ny, z: nz, g: ng, f: ng + h * 1.12, action, dirIdx, bridgesUsed, parent});
        }
      };

      while (open.length > 0 && expanded < maxNodes) {
        const cur = this._heapPop(open);
        const cKey = this._packKey(cur.x, cur.y, cur.z);
        if (closed.has(cKey)) continue;
        closed.add(cKey);
        expanded++;

        const hCur = Math.hypot(goal.x - cur.x, goal.y - cur.y, goal.z - cur.z);
        if (hCur < bestH) {
          bestH = hCur;
          bestNode = cur;
        }
        if (cur.x === goal.x && cur.z === goal.z && Math.abs(cur.y - goal.y) <= 1) {
          bestNode = cur;
          break;
        }

        // 1. Safe 8-way diagonal flat walk on solid ground
        for (let d = 0; d < 4; d++) {
          const dx = this.diagonals[d][0];
          const dz = this.diagonals[d][1];
          const nx = cur.x + dx;
          const nz = cur.z + dz;
          if (
            this.grid.isWalkable(nx, cur.y, nz) &&
            this.grid.isWalkable(cur.x + dx, cur.y, cur.z) &&
            this.grid.isWalkable(cur.x, cur.y, cur.z + dz)
          ) {
            const pen = badLookup.has(this._packCell2D(nx, nz)) ? 10.0 : 0.0;
            const existingBridgeBonus = botPlacedBlockOwners.has(nx + ',' + (cur.y - 1) + ',' + nz) ? 0.88 : 1.0;
            tryRelax(nx, cur.y, nz, cur.g + 1.35 * existingBridgeBonus + pen, 'WALK', -1, cur.bridgesUsed, cur);
          }
        }

        // 2. Cardinal neighbors: Walk, Jump, Drop, Bridge, Pillar-Over, or Wall-Mine
        for (let d = 0; d < 4; d++) {
          const nx = cur.x + this.cardinals[d][0];
          const nz = cur.z + this.cardinals[d][1];
          const pen = badLookup.has(this._packCell2D(nx, nz)) ? 10.0 : 0.0;

          // 2a. Flat walk (prefer existing bridges over void)
          if (this.grid.isWalkable(nx, cur.y, nz)) {
            const existingBridgeBonus = botPlacedBlockOwners.has(nx + ',' + (cur.y - 1) + ',' + nz) ? 0.85 : 0.96;
            tryRelax(nx, cur.y, nz, cur.g + existingBridgeBonus + pen, 'WALK', d, cur.bridgesUsed, cur);
            continue;
          }

          // 2b. 1-block jump step-up
          const jumpY = cur.y + 1;
          if (jumpY <= WORLD_H - 3 && !this.grid.isSolid(cur.x, cur.y + 2, cur.z) && this.grid.isWalkable(nx, jumpY, nz)) {
            tryRelax(nx, jumpY, nz, cur.g + 1.7 + pen, 'JUMP', d, cur.bridgesUsed, cur);
            continue;
          }

          // 2c. Safe drop onto solid ground
          let dropped = false;
          if (!this.grid.isSolid(nx, cur.y, nz) && !this.grid.isSolid(nx, cur.y + 1, nz)) {
            const maxDrop = cur.y > deckY ? Math.min(6, cur.y - deckY + 2) : 3;
            for (let drop = 1; drop <= maxDrop; drop++) {
              const dropY = cur.y - drop;
              if (dropY < 1) break;
              if (this.grid.isSolid(nx, dropY, nz)) break;
              if (this.grid.isWalkable(nx, dropY, nz)) {
                const dropCost = drop <= 3 ? (1.45 + drop * 0.05) : 2.3;
                tryRelax(nx, dropY, nz, cur.g + dropCost + pen, 'WALK', d, cur.bridgesUsed, cur);
                dropped = true;
                break;
              }
            }
          }
          if (dropped) continue;

          // 2d. Air-bridge placement across void (penalize mid-bridge turns so bridges stay straight)
          if (
            allowBridging &&
            cur.bridgesUsed < maxBridgeBlocks &&
            cur.y >= BASE_Y - 1 &&
            !this.grid.isSolid(nx, cur.y - 1, nz) &&
            (this.grid.canBridgeTo(nx, cur.y - 1, nz) || (cur.action === 'BRIDGE' && !this.grid.isSolid(nx, cur.y, nz) && !this.grid.isSolid(nx, cur.y + 1, nz)))
          ) {
            /* Prefer continuing a straight bridge: turns are penalised, a
               continued run gets a small discount, so the staircase collapses
               into long legs before the post-pass even runs. */
            const sameDir = cur.action === 'BRIDGE' && cur.dirIdx === d;
            const turnPenalty = (cur.action === 'BRIDGE' && cur.dirIdx !== -1 && cur.dirIdx !== d) ? 3.2 : 0.0;
            tryRelax(nx, cur.y, nz, cur.g + 4.8 + turnPenalty - (sameDir ? 0.45 : 0) + pen, 'BRIDGE', d, cur.bridgesUsed + 1, cur);
            continue;
          }

          // 2e. Vertical Pillar step-up over 2-block walls / ledges
          const pillarStepY = cur.y + 1;
          if (
            allowBridging &&
            cur.bridgesUsed < maxBridgeBlocks &&
            pillarStepY <= WORLD_H - 4 &&
            cur.y <= deckY + 5 &&
            !this.grid.isSolid(cur.x, cur.y + 2, cur.z) &&
            !this.grid.isSolid(cur.x, cur.y + 3, cur.z) &&
            this.grid.isWalkable(nx, pillarStepY, nz)
          ) {
            tryRelax(nx, pillarStepY, nz, cur.g + 4.6 + pen, 'PILLAR', d, cur.bridgesUsed + 1, cur);
          }

          // 2f. Break / mine through player-placed wall blocks
          if (
            allowMining &&
            cur.y >= 1 &&
            cur.y <= WORLD_H - 3 &&
            this.grid.isSolid(nx, cur.y - 1, nz)
          ) {
            const breachCost = this._estimateWallBreachCost(bot, nx, cur.y, nz);
            if (isFinite(breachCost)) {
              tryRelax(nx, cur.y, nz, cur.g + breachCost + pen, 'MINE', d, cur.bridgesUsed, cur);
            }
          }
        }
      }

      bot.pathBlocked = (bestNode === startNode);

      const waypoints = [];
      let p = bestNode;
      while (p && p.parent) {
        waypoints.push({x: p.x + 0.5, y: p.y, z: p.z + 0.5, action: p.action});
        p = p.parent;
      }
      waypoints.reverse();
      this.straightenBridgeRuns(waypoints);

      const endH = Math.hypot(goal.x - bestNode.x, goal.y - bestNode.y, goal.z - bestNode.z);
      if (waypoints.length > 0 && endH > 3.0 && endH > startH - 1.0) {
        bot.pathBlocked = true;
        return [];
      }
      return waypoints;
    }

    /* A* has no reason to prefer one staircase over another, so a diagonal
       goal produced random alternating X/Z runs - visually a "sneak shaped"
       snake. Reorder the steps of each straight bridge run into one X leg
       followed by one Z leg, the L-shape a player would build. Every prefix
       stays edge-adjacent to the previous block, so the placement support
       chain is unchanged; a candidate that would route through existing
       terrain (or that backtracks) is rejected and the original order kept. */
    _bridgeRunCells(startX, startZ, steps, xFirst) {
      let cx = startX, cz = startZ;
      const xs = steps.filter(s => s[0] !== 0);
      const zs = steps.filter(s => s[0] === 0);
      const order = xFirst ? xs.concat(zs) : zs.concat(xs);
      const cells = [];
      for (let i = 0; i < order.length; i++) {
        cx += order[i][0]; cz += order[i][1];
        cells.push({x: cx, z: cz});
      }
      return cells;
    }
    _bridgeRunClear(startX, startZ, feetY, steps, xFirst) {
      const cells = this._bridgeRunCells(startX, startZ, steps, xFirst);
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (this.grid.isSolid(c.x, feetY - 1, c.z) ||
          this.grid.isSolid(c.x, feetY, c.z) ||
          this.grid.isSolid(c.x, feetY + 1, c.z)) return false;
      }
      return true;
    }
    straightenBridgeRuns(waypoints) {
      let i = 0;
      while (i < waypoints.length) {
        if (waypoints[i].action !== 'BRIDGE') { i++; continue; }
        let j = i + 1;
        while (j < waypoints.length && waypoints[j].action === 'BRIDGE') j++;
        if (j - i >= 3) {
          const startX = Math.floor(waypoints[i].x), startZ = Math.floor(waypoints[i].z);
          const feetY = Math.floor(waypoints[i].y);
          const steps = [];
          let netX = 0, netZ = 0, absX = 0, absZ = 0, valid = true;
          for (let k = i + 1; k < j; k++) {
            const dx = Math.round(waypoints[k].x - waypoints[k - 1].x);
            const dz = Math.round(waypoints[k].z - waypoints[k - 1].z);
            if (Math.abs(dx) + Math.abs(dz) !== 1 || Math.abs(waypoints[k].y - waypoints[i].y) > 1e-6) { valid = false; break; }
            steps.push([dx, dz]);
            netX += dx; netZ += dz; absX += Math.abs(dx); absZ += Math.abs(dz);
          }
          /* A run that backtracks cannot be reordered safely. */
          if (valid && Math.abs(netX) === absX && Math.abs(netZ) === absZ) {
            const prev = i > 0 ? waypoints[i - 1] : null;
            const incomingX = prev ? Math.abs(waypoints[i].x - prev.x) > Math.abs(waypoints[i].z - prev.z) : null;
            let order = null;
            const tryOrder = (xFirst) => this._bridgeRunClear(startX, startZ, feetY, steps, xFirst) ? xFirst : null;
            if (incomingX === true) order = tryOrder(true) ?? tryOrder(false);
            else order = tryOrder(false) ?? tryOrder(true);
            if (order !== null) {
              const cells = this._bridgeRunCells(startX, startZ, steps, order);
              for (let k = 0; k < cells.length; k++) {
                waypoints[i + 1 + k].x = cells[k].x + 0.5;
                waypoints[i + 1 + k].z = cells[k].z + 0.5;
              }
            }
          }
        }
        i = j;
      }
    }
  }

  const voxelPathfinder = new VoxelPathfinder(worldGrid);

