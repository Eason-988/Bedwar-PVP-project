  /* ============================================================================
     LAYER 1: WorldGridQuery (Voxel Helper Layer)
     ========================================================================== */
  class WorldGridQuery {
    constructor() {
      this.orthDirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    }

    isSolid(gx, gy, gz) {
      if (gy < 0 || gy >= WORLD_H) return false;
      const id = getBlock(gx | 0, gy | 0, gz | 0);
      return !!id && !isLadderBlock(id) && !isLiquidBlock(id);
    }

    hasAdjacentSupport(gx, gy, gz) {
      const x = gx | 0, y = gy | 0, z = gz | 0;
      for (let i = 0; i < 6; i++) {
        const d = this.orthDirs[i];
        if (this.isSolid(x + d[0], y + d[1], z + d[2])) return true;
      }
      return false;
    }

    isWalkable(gx, gy, gz) {
      const x = gx | 0, y = gy | 0, z = gz | 0;
      if (y < 1 || y > WORLD_H - 3) return false;
      return this.isSolid(x, y - 1, z) && !this.isSolid(x, y, z) && !this.isSolid(x, y + 1, z);
    }

    canBridgeTo(gx, gy, gz) {
      const x = gx | 0, y = gy | 0, z = gz | 0;
      if (y < 1 || y > WORLD_H - 3) return false;
      return !this.isSolid(x, y, z) && !this.isSolid(x, y + 1, z) && this.hasAdjacentSupport(x, y, z);
    }

    intersectsAnyEntity(gx, gy, gz, ignoreEntity) {
      const minX = gx, maxX = gx + 1, minY = gy, maxY = gy + 1, minZ = gz, maxZ = gz + 1;
      const r = 0.3, E = 1e-4;

      if (typeof player !== 'undefined' && player && player !== ignoreEntity && !player.eliminated && !player.spectator && player.respawnCooldown <= 0) {
        if (maxX > player.pos.x - r + E && minX < player.pos.x + r - E &&
          maxY > player.pos.y + E && minY < player.pos.y + player.height - E &&
          maxZ > player.pos.z - r + E && minZ < player.pos.z + r - E) return true;
      }
      for (let i = 0; i < remotePlayers.length; i++) {
        const rp = remotePlayers[i];
        if (!rp || rp === ignoreEntity || !rp.alive || rp.eliminated || rp.respawning) continue;
        if (maxX > rp.pos.x - r + E && minX < rp.pos.x + r - E &&
          maxY > rp.pos.y + E && minY < rp.pos.y + rp.height - E &&
          maxZ > rp.pos.z - r + E && minZ < rp.pos.z + r - E) return true;
      }
      return false;
    }

    placeBlock(gx, gy, gz, blockIdOrTeamColor, ignoreEntity, ownerTeam) {
      const x = gx | 0, y = gy | 0, z = gz | 0;
      if (y < 1 || y >= WORLD_H - 1) return false;
      if (this.isSolid(x, y, z) || getBlock(x, y, z)) return false;
      if (!this.hasAdjacentSupport(x, y, z)) return false;
      if (this.intersectsAnyEntity(x, y, z, ignoreEntity)) return false;

      let blockId = 25;
      if (typeof blockIdOrTeamColor === 'number') {
        if (BLOCKS[blockIdOrTeamColor]) {
          blockId = blockIdOrTeamColor;
        } else {
          const t = TEAMS.find(tm => tm.hex === blockIdOrTeamColor);
          if (t) blockId = t.wool;
        }
      } else if (typeof blockIdOrTeamColor === 'string') {
        const t = TEAMS.find(tm => tm.name === blockIdOrTeamColor);
        if (t) blockId = t.wool;
      }

      const owner = ownerTeam || (ignoreEntity && ignoreEntity.teamName) || null;
      applyRemoteBlock(x, y, z, blockId);
      queueBlockChange(x, y, z, blockId);
      botMarkPlacedBlock(x, y, z, owner);
      return true;
    }
  }

  const worldGrid = new WorldGridQuery();

