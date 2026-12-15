  /* ============================================================================
     VOXEL VISIBILITY HELPERS
     ========================================================================== */
  function botEyeY(bot) {return bot.pos.y + (bot.sneak ? 1.32 : 1.62);}

  function botWrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function botSegmentClear(ax, ay, az, bx, by, bz, ignoreKeyA, ignoreKeyB) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return true;
    const ux = dx / len, uy = dy / len, uz = dz / len;

    let ix = Math.floor(ax), iy = Math.floor(ay), iz = Math.floor(az);
    const stepX = ux < 0 ? -1 : 1;
    const stepY = uy < 0 ? -1 : 1;
    const stepZ = uz < 0 ? -1 : 1;
    const tDeltaX = ux !== 0 ? Math.abs(1 / ux) : Infinity;
    const tDeltaY = uy !== 0 ? Math.abs(1 / uy) : Infinity;
    const tDeltaZ = uz !== 0 ? Math.abs(1 / uz) : Infinity;
    let tMaxX = ux !== 0 ? (stepX > 0 ? (ix + 1 - ax) : (ax - ix)) / Math.abs(ux) : Infinity;
    let tMaxY = uy !== 0 ? (stepY > 0 ? (iy + 1 - ay) : (ay - iy)) / Math.abs(uy) : Infinity;
    let tMaxZ = uz !== 0 ? (stepZ > 0 ? (iz + 1 - az) : (az - iz)) / Math.abs(uz) : Infinity;

    let guard = 0;
    while (guard++ < 96) {
      let t;
      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {ix += stepX; t = tMaxX; tMaxX += tDeltaX;}
      else if (tMaxY <= tMaxZ) {iy += stepY; t = tMaxY; tMaxY += tDeltaY;}
      else {iz += stepZ; t = tMaxZ; tMaxZ += tDeltaZ;}
      if (t > len - 0.02) break;
      if (iy < 0 || iy >= WORLD_H) continue;

      const key = ix + ',' + iy + ',' + iz;
      if (key === ignoreKeyA || key === ignoreKeyB) continue;
      const id = getBlock(ix, iy, iz);
      if (id && !isLadderBlock(id)) return false;
    }
    return true;
  }

  function botCanSeeEntity(bot, target) {
    const bodyH = target.isLocalPlayer ? (player.height || 1.8) : ((target.ref && target.ref.height) || 1.8);
    const ex = bot.pos.x, ey = botEyeY(bot), ez = bot.pos.z;
    const heights = [Math.min(1.35, bodyH * 0.75), Math.min(1.5, bodyH * 0.9), Math.min(0.5, bodyH * 0.35)];
    for (let i = 0; i < heights.length; i++) {
      if (botSegmentClear(ex, ey, ez, target.pos.x, target.pos.y + heights[i], target.pos.z)) return true;
    }
    return false;
  }

  function botBridgeFaceAim(bot, targetVoxel, world, preferDir) {
    const eyeY = botEyeY(bot);
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    let best = null, bestScore = 1e9;
    for (let i = 0; i < dirs.length; i++) {
      const d = dirs[i];
      const sx = targetVoxel.x + d[0], sy = targetVoxel.y + d[1], sz = targetVoxel.z + d[2];
      if (!world.isSolid(sx, sy, sz)) continue;

      const fx = targetVoxel.x + 0.5 + d[0] * 0.52;
      const fy = targetVoxel.y + 0.5 + d[1] * 0.52;
      const fz = targetVoxel.z + 0.5 + d[2] * 0.52;
      const reach = Math.hypot(fx - bot.pos.x, fy - eyeY, fz - bot.pos.z);
      if (reach > BOT_REACH) continue;

      const supportKey = sx + ',' + sy + ',' + sz;
      const targetKey = targetVoxel.x + ',' + targetVoxel.y + ',' + targetVoxel.z;
      if (!botSegmentClear(bot.pos.x, eyeY, bot.pos.z, fx, fy, fz, supportKey, targetKey)) continue;

      let score = reach + (d[1] > 0 ? 0.65 : (d[1] < 0 ? 0.30 : 0));
      if (preferDir) {
        score -= -(d[0] * preferDir.x + d[2] * preferDir.z) * 0.35;
      }
      if (score < bestScore) {
        bestScore = score;
        best = {x: fx, y: fy, z: fz, reach, supX: sx, supY: sy, supZ: sz};
      }
    }
    return best;
  }

