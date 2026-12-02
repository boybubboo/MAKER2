import type {
  CaveGrotto,
  EnvironmentType,
  GameLevel,
  ScatterItem,
  WallColliderBox,
} from '../../types/maker';
import {
  MountainCave,
  toMountainCaveLocal,
  fromMountainCaveLocal,
  MOUNTAIN_CAVE_ROOMS,
  isLocalInsideMountainCave,
  terrainHasMainMountainCave,
  IslandTerrain,
  getEnvironmentType,
  getTerrainShoreRadius,
  getLevelWorldRadius,
  levelBoardToWorld,
  inferPropPresetForCollision,
  getWalkInBuildingSpec,
  isRopeBridgeEntity,
  isStoneArchBridgeEntity,
  sampleTerrainHeight,
  sampleLevelHeight,
} from './core';

export const DUNGEON_WALL_BOXES: WallColliderBox[] = [
  // Outer stone perimeter walls (south parapet lower so front camera never clips)
  { minX: -43, maxX: 43, minZ: -43, maxZ: -39.5, height: 8.5, kind: 'stoneWall' },
  { minX: -43, maxX: -39.5, minZ: -43, maxZ: 43, height: 8.5, kind: 'stoneWall' },
  { minX: 39.5, maxX: 43, minZ: -43, maxZ: 43, height: 8.5, kind: 'stoneWall' },
  { minX: -43, maxX: 43, minZ: 39.5, maxZ: 43, height: 2.3, kind: 'stoneWall' },

  // West chamber wall at X = -8 (wide archways at Z in [-16,-4] and [14,28])
  { minX: -9.4, maxX: -6.6, minZ: -39.5, maxZ: -16, height: 7.4, kind: 'stoneWall' },
  { minX: -9.4, maxX: -6.6, minZ: -4, maxZ: 14, height: 7.4, kind: 'stoneWall' },
  { minX: -9.4, maxX: -6.6, minZ: 28, maxZ: 39.5, height: 5.5, kind: 'stoneWall' },

  // East chamber wall at X = +17 (wide archways at Z in [-22,-8] and [10,24])
  { minX: 15.6, maxX: 18.4, minZ: -39.5, maxZ: -22, height: 7.4, kind: 'stoneWall' },
  { minX: 15.6, maxX: 18.4, minZ: -8, maxZ: 10, height: 7.4, kind: 'stoneWall' },
  { minX: 15.6, maxX: 18.4, minZ: 24, maxZ: 39.5, height: 5.5, kind: 'stoneWall' },

  // Organic craggy cave rock grottos (corners & northern alcove wall)
  { minX: -39.5, maxX: -32.5, minZ: -39.5, maxZ: -32.5, height: 6.2, kind: 'caveRock' },
  { minX: -22, maxX: -14, minZ: -39.5, maxZ: -33, height: 5.8, kind: 'caveRock' },
  { minX: 29, maxX: 39.5, minZ: 29, maxZ: 39.5, height: 6.0, kind: 'caveRock' },
  { minX: 0, maxX: 8, minZ: -27, maxZ: -22, height: 5.6, kind: 'caveRock' },

  // Vaulted hall pillars
  { minX: 2.5, maxX: 5.5, minZ: -5.5, maxZ: -2.5, height: 8.0, kind: 'pillar' },
  { minX: 2.5, maxX: 5.5, minZ: 12.5, maxZ: 15.5, height: 8.0, kind: 'pillar' },
];

export const CASTLE_WALL_BOXES: WallColliderBox[] = [
  // Outer castle walls (south parapet low for clear camera sightlines)
  { minX: -47, maxX: 47, minZ: -47, maxZ: -43.5, height: 9.0, kind: 'castleWall' },
  { minX: -47, maxX: -43.5, minZ: -47, maxZ: 47, height: 8.5, kind: 'castleWall' },
  { minX: 43.5, maxX: 47, minZ: -47, maxZ: 47, height: 8.5, kind: 'castleWall' },
  { minX: -47, maxX: 47, minZ: 43.5, maxZ: 47, height: 2.2, kind: 'castleWall' },

  // Grand colonnade pillars
  { minX: -18, maxX: -15.5, minZ: -22, maxZ: -19.5, height: 8.0, kind: 'pillar' },
  { minX: 15.5, maxX: 18, minZ: -22, maxZ: -19.5, height: 8.0, kind: 'pillar' },
  { minX: -18, maxX: -15.5, minZ: 4, maxZ: 6.5, height: 8.0, kind: 'pillar' },
  { minX: 15.5, maxX: 18, minZ: 4, maxZ: 6.5, height: 8.0, kind: 'pillar' },
];

export const SCIFI_WALL_BOXES: WallColliderBox[] = [
  { minX: -52, maxX: 52, minZ: -52, maxZ: -49, height: 6.0, kind: 'bulkhead' },
  { minX: -52, maxX: -49, minZ: -52, maxZ: 52, height: 6.0, kind: 'bulkhead' },
  { minX: 49, maxX: 52, minZ: -52, maxZ: 52, height: 6.0, kind: 'bulkhead' },
  { minX: -52, maxX: 52, minZ: 49, maxZ: 52, height: 2.0, kind: 'bulkhead' },
];

export function getLevelWallBoxes(level?: Partial<GameLevel> | null): WallColliderBox[] {
  if (level?.customWallBoxes && level.customWallBoxes.length > 0) {
    return level.customWallBoxes;
  }
  const env = getEnvironmentType(level);
  if (env === 'dungeon') return DUNGEON_WALL_BOXES;
  if (env === 'castle') return CASTLE_WALL_BOXES;
  if (env === 'scifi') return SCIFI_WALL_BOXES;
  return [];
}

export interface CollisionFilterContext {
  choppedTreeIds?: ReadonlySet<string>;
  openedDoorIds?: ReadonlySet<string>;
  actorY?: number;
}

interface CircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  r: number;
  stumpR?: number;
  treeId?: string;
  doorId?: string;
  /** True for door side pillars that remain solid after door opens; false for main closed door leaf */
  openOnly?: boolean;
  minY?: number;
  maxY?: number;
  stamp: number;
}

interface ObbCollider {
  kind: 'obb';
  x: number;
  z: number;
  cos: number;
  sin: number;
  hw: number;
  hd: number;
  doorId?: string;
  minY?: number;
  maxY?: number;
  stamp: number;
}

type LevelCollider = CircleCollider | ObbCollider;

interface CachedLevelColliderGrid {
  env: EnvironmentType;
  scatterRef: ScatterItem[] | undefined;
  cavesRef: CaveGrotto[] | undefined;
  entitiesRef: GameLevel['entities'] | undefined;
  cells: Map<number, LevelCollider[]>;
}

const COLLIDER_CELL_SIZE = 8;
const levelColliderCache = new WeakMap<GameLevel, CachedLevelColliderGrid>();
let nextColliderQueryStamp = 1;

function packCellKey(cx: number, cz: number): number {
  return ((cx + 512) << 12) ^ (cz + 512);
}


export interface GrassExclusionRect {
  x: number;
  z: number;
  hw: number;
  hd: number;
  yaw: number;
}

export function getLevelGrassExclusionRects(level: GameLevel): GrassExclusionRect[] {
  const rects: GrassExclusionRect[] = [];
  if (!level.entities || level.entities.length === 0) return rects;
  for (const ent of level.entities) {
    if (ent.kind !== 'prop') continue;
    const [wx, wz] = levelBoardToWorld(level, ent.position);
    const s = Math.max(0.5, ent.scale ?? 1);
    const yaw = ((ent.rotation ?? 0) * Math.PI) / 180;
    const walkInSpec = getWalkInBuildingSpec(ent);
    if (walkInSpec) {
      rects.push({
        x: wx,
        z: wz,
        hw: walkInSpec.halfW + 0.4,
        hd: walkInSpec.halfD + 0.4,
        yaw,
      });
      continue;
    }
    if (isRopeBridgeEntity(ent)) {
      rects.push({ x: wx, z: wz, hw: 2.1 * s, hd: 7.0 * s, yaw });
      continue;
    }
    if (isStoneArchBridgeEntity(ent)) {
      rects.push({ x: wx, z: wz, hw: 2.4 * s, hd: 7.8 * s, yaw });
    }
  }
  return rects;
}


function insertColliderIntoGrid(
  cells: Map<number, LevelCollider[]>,
  col: LevelCollider,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): void {
  const cx0 = Math.floor(minX / COLLIDER_CELL_SIZE);
  const cx1 = Math.floor(maxX / COLLIDER_CELL_SIZE);
  const cz0 = Math.floor(minZ / COLLIDER_CELL_SIZE);
  const cz1 = Math.floor(maxZ / COLLIDER_CELL_SIZE);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const key = packCellKey(cx, cz);
      let bucket = cells.get(key);
      if (!bucket) {
        bucket = [];
        cells.set(key, bucket);
      }
      bucket.push(col);
    }
  }
}

function addCircleCollider(
  cells: Map<number, LevelCollider[]>,
  x: number,
  z: number,
  r: number,
  extra?: Partial<Pick<CircleCollider, 'stumpR' | 'treeId' | 'doorId' | 'openOnly' | 'minY' | 'maxY'>>
): void {
  if (r <= 0.01) return;
  const col: CircleCollider = { kind: 'circle', x, z, r, stamp: 0, ...extra };
  insertColliderIntoGrid(cells, col, x - r, x + r, z - r, z + r);
}

function addObbCollider(
  cells: Map<number, LevelCollider[]>,
  x: number,
  z: number,
  yawRad: number,
  hw: number,
  hd: number,
  doorId?: string,
  minY?: number,
  maxY?: number
): void {
  if (hw <= 0.01 || hd <= 0.01) return;
  const cos = Math.cos(yawRad);
  const sin = Math.sin(yawRad);
  const extX = Math.abs(hw * cos) + Math.abs(hd * sin);
  const extZ = Math.abs(hw * sin) + Math.abs(hd * cos);
  const col: ObbCollider = { kind: 'obb', x, z, cos, sin, hw, hd, doorId, minY, maxY, stamp: 0 };
  insertColliderIntoGrid(cells, col, x - extX, x + extX, z - extZ, z + extZ);
}

function buildLevelColliderGrid(level: GameLevel): CachedLevelColliderGrid {
  const env = getEnvironmentType(level);
  const cells = new Map<number, LevelCollider[]>();

  // 1. Open-world scatter obstacles (trees, rocks, bushes, berry bushes, custom GLBs)
  if (env === 'openWorld' && level.terrain?.scatter) {
    const terrain = level.terrain;
    for (const item of terrain.scatter) {
      const size = Math.max(0.25, item.size || 1);
      const y = sampleTerrainHeight(terrain, item.x, item.z);
      const minY =
        item.kind === 'rock' ? IslandTerrain.waterLevel - 0.85 : IslandTerrain.waterLevel + 0.15;
      if (y < minY) continue;

      if (item.kind === 'oak') {
        addCircleCollider(cells, item.x, item.z, 0.48 * size, {
          treeId: item.id,
          stumpR: 0.32 * size,
        });
      } else if (item.kind === 'pine' || item.kind === 'tree') {
        addCircleCollider(cells, item.x, item.z, 0.38 * size, {
          treeId: item.id,
          stumpR: 0.26 * size,
        });
      } else if (item.kind === 'birch') {
        addCircleCollider(cells, item.x, item.z, 0.28 * size, {
          treeId: item.id,
          stumpR: 0.2 * size,
        });
      } else if (item.kind === 'rock') {
        addCircleCollider(cells, item.x, item.z, 0.82 * size);
      } else if (item.kind === 'bush') {
        addCircleCollider(cells, item.x, item.z, 0.72 * size);
      } else if (item.kind === 'berryBush') {
        addCircleCollider(cells, item.x, item.z, 0.64 * size);
      } else if (item.kind === 'custom') {
        addCircleCollider(cells, item.x, item.z, 0.72 * size);
      }
    }
  }

  // 2. Carved Cave Grottos (excluding primary MountainCave which has its own interior collider)
  if (env === 'openWorld' && level.terrain?.caves) {
    for (const cave of level.terrain.caves) {
      if (Math.hypot(cave.x - MountainCave.x, cave.z - MountainCave.z) < 6) continue;
      const s = Math.max(0.35, cave.scale || 1);
      const cos = Math.cos(cave.rotation || 0);
      const sin = Math.sin(cave.rotation || 0);
      const toWorld = (lx: number, lz: number): [number, number] => [
        cave.x + lx * cos + lz * sin,
        cave.z - lx * sin + lz * cos,
      ];
      // Left and right stone entrance pillars
      const [lpX, lpZ] = toWorld(-1.65 * s, 0.15 * s);
      const [rpX, rpZ] = toWorld(1.65 * s, 0.15 * s);
      addCircleCollider(cells, lpX, lpZ, 1.15 * s);
      addCircleCollider(cells, rpX, rpZ, 1.15 * s);
      // Solid back cave wall and curved side shoulders
      const [bwX, bwZ] = toWorld(0, -1.65 * s);
      const [blX, blZ] = toWorld(-1.35 * s, -1.25 * s);
      const [brX, brZ] = toWorld(1.35 * s, -1.25 * s);
      addCircleCollider(cells, bwX, bwZ, 1.65 * s);
      addCircleCollider(cells, blX, blZ, 1.2 * s);
      addCircleCollider(cells, brX, brZ, 1.2 * s);
    }
  }

  // 3. Placed solid entities (trees, buildings, props, locked doors, chests, signs, spawners)
  if (level.entities && level.entities.length > 0) {
    for (const ent of level.entities) {
      const s = Math.max(0.25, ent.scale ?? 1);
      const [wx, wz] = levelBoardToWorld(level, ent.position);
      const yaw = ((ent.rotation ?? 0) * Math.PI) / 180;
      const baseY = sampleLevelHeight(level, wx, wz) + (ent.elevationY ?? 0);

      if (ent.buildingBlock) {
        const shape = ent.buildingBlock.shape;
        const bx = s * Math.max(0.1, Math.min(8, ent.buildingBlock.scaleX ?? 1));
        const by = s * Math.max(0.1, Math.min(8, ent.buildingBlock.scaleY ?? 1));
        const bz = s * Math.max(0.1, Math.min(8, ent.buildingBlock.scaleZ ?? 1));
        if (
          shape === 'floorTile' ||
          shape === 'stairsStraight' ||
          shape === 'porchSteps' ||
          shape === 'beamLarge' ||
          shape === 'beamSmall' ||
          shape === 'plankTrim' ||
          shape === 'trapdoor' ||
          shape === 'wallTorch'
        ) {
          continue; // Walkable surfaces / trim beams / wall sconces
        }
        if (shape === 'wallCube') {
          addObbCollider(cells, wx, wz, yaw, 1.0 * bx, 1.0 * bz, undefined, baseY, baseY + 2.0 * by);
        } else if (shape === 'wallCubeHalf') {
          addObbCollider(cells, wx, wz, yaw, 0.5 * bx, 0.5 * bz, undefined, baseY, baseY + 1.0 * by);
        } else if (shape === 'halfWall') {
          addObbCollider(cells, wx, wz, yaw, 1.0 * bx, 0.35 * bz, undefined, baseY, baseY + 1.0 * by);
        } else if (shape === 'fence') {
          addObbCollider(cells, wx, wz, yaw, 1.0 * bx, 0.2 * bz, undefined, baseY, baseY + 1.0 * by);
        } else if (shape === 'pillar') {
          if (Math.abs(bx - bz) > 0.15) {
            addObbCollider(cells, wx, wz, yaw, 0.42 * bx, 0.42 * bz, undefined, baseY, baseY + 2.0 * by);
          } else {
            addCircleCollider(cells, wx, wz, 0.42 * Math.max(bx, bz), { minY: baseY, maxY: baseY + 2.0 * by });
          }
        } else if (shape === 'windowWall') {
          addObbCollider(cells, wx, wz, yaw, 1.0 * bx, 0.28 * bz, undefined, baseY, baseY + 2.0 * by);
        } else if (shape === 'roofGable') {
          addObbCollider(cells, wx, wz, yaw, 1.0 * bx, 0.26 * bz, undefined, baseY, baseY + 1.35 * by);
        } else if (shape === 'roofAFrame' || shape === 'roofSlope') {
          addObbCollider(cells, wx, wz, yaw, 1.08 * bx, 1.04 * bz, undefined, baseY + 0.1 * by, baseY + 1.38 * by);
        } else if (shape === 'archway') {
          const cos = Math.cos(yaw);
          const sin = Math.sin(yaw);
          addObbCollider(
            cells,
            wx - 0.8 * bx * cos,
            wz + 0.8 * bx * sin,
            yaw,
            0.22 * bx,
            0.36 * bz,
            undefined,
            baseY,
            baseY + 2.2 * by
          );
          addObbCollider(
            cells,
            wx + 0.8 * bx * cos,
            wz - 0.8 * bx * sin,
            yaw,
            0.22 * bx,
            0.36 * bz,
            undefined,
            baseY,
            baseY + 2.2 * by
          );
        } else if (shape === 'stairsSpiral') {
          addCircleCollider(cells, wx, wz, 0.25 * Math.max(bx, bz), { minY: baseY, maxY: baseY + 2.1 * by });
        }
        continue;
      }

      if (ent.kind === 'scenery') {
        const cfg = ent.canopyTree;
        const trunkMult = cfg?.trunkThickness ?? 1;
        const treeScale = cfg?.treeScale ?? 1;
        const totalScale = s * treeScale;
        if (cfg?.hollowEnterable && cfg.hollowMode && cfg.hollowMode !== 'none') {
          // Leave the +Z hollow archway completely open so the owl/hero can fly or walk right inside!
          const trunkR = Math.max(0.55, 0.34 * trunkMult * totalScale);
          const trunkH = Math.max(4.8, cfg.trunkHeight ?? 5.6) * totalScale;
          const hFrac = Math.max(0.16, Math.min(0.78, cfg.hollowHeight ?? 0.42));
          const hSize = Math.max(0.4, Math.min(2.8, cfg.hollowSize ?? 1.45));
          const cavityW = Math.min(trunkR * 0.82, Math.max(0.28, 0.22 * hSize * Math.max(0.85, trunkMult)) * totalScale);
          const cavityH = cavityW * 1.42;
          const floorY = baseY + trunkH * hFrac - cavityH * 0.76;
          const cos = Math.cos(yaw);
          const sin = Math.sin(yaw);
          const wallRingR = trunkR * 0.86;
          const pillarR = Math.max(0.16, trunkR * 0.22);
          // Ring of curved trunk wall pillars around the back/sides (angles 65°..295°, leaving front 0°/+Z open!)
          const wallAngles = [1.22, 1.82, 2.48, Math.PI, -2.48, -1.82, -1.22];
          for (const a of wallAngles) {
            const lx = Math.sin(a) * wallRingR;
            const lz = Math.cos(a) * wallRingR;
            const px = wx + lx * cos + lz * sin;
            const pz = wz - lx * sin + lz * cos;
            addCircleCollider(cells, px, pz, pillarR, {
              minY: baseY - 0.5,
              maxY: baseY + trunkH,
            });
          }
          // Solid lower trunk core below elevated hollow openings
          if (floorY > baseY + 0.65) {
            addCircleCollider(cells, wx, wz, trunkR * 0.82, {
              minY: baseY - 0.5,
              maxY: floorY - 0.12,
            });
          }
        } else {
          addCircleCollider(cells, wx, wz, 0.45 * totalScale * trunkMult);
        }
      } else if (ent.kind === 'door') {
        // Closed door blocks full archway; once opened, only side stone pillars remain solid
        addObbCollider(cells, wx, wz, yaw, 0.96 * s, 0.26 * s, ent.id, baseY, baseY + 2.2 * s);
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        addCircleCollider(cells, wx - 0.86 * s * cos, wz + 0.86 * s * sin, 0.2 * s, {
          doorId: ent.id,
          openOnly: true,
          minY: baseY,
          maxY: baseY + 2.2 * s,
        });
        addCircleCollider(cells, wx + 0.86 * s * cos, wz - 0.86 * s * sin, 0.2 * s, {
          doorId: ent.id,
          openOnly: true,
          minY: baseY,
          maxY: baseY + 2.2 * s,
        });
      } else if (ent.kind === 'prop') {
        const lowerName = (ent.name ?? '').toLowerCase();
        const lowerNotes = (ent.notes ?? '').toLowerCase();
        const walkInSpec = getWalkInBuildingSpec(ent);
        if (walkInSpec) {
          const cos = Math.cos(yaw);
          const sin = Math.sin(yaw);
          const toWorld = (lx: number, lz: number): [number, number] => [
            wx + lx * cos + lz * sin,
            wz - lx * sin + lz * cos,
          ];
          const wt = walkInSpec.wallThick * 0.5;
          const hw = walkInSpec.halfW;
          const hd = walkInSpec.halfD;
          const dhw = walkInSpec.doorHalfW;
          const minY = baseY - 0.2;
          const maxY = baseY + walkInSpec.wallHeight;

          // 1. Back wall (lz = -hd)
          const [bx, bz] = toWorld(0, -hd);
          addObbCollider(cells, bx, bz, yaw, hw, wt, undefined, minY, maxY);
          // 2. Left wall (lx = -hw)
          const [lxW, lzW] = toWorld(-hw, 0);
          addObbCollider(cells, lxW, lzW, yaw, wt, hd, undefined, minY, maxY);
          // 3. Right wall (lx = +hw)
          const [rxW, rzW] = toWorld(hw, 0);
          addObbCollider(cells, rxW, rzW, yaw, wt, hd, undefined, minY, maxY);
          // 4. Front-left wall segment (lx from -hw to -dhw at lz = +hd)
          const segHalfW = Math.max(0.3, (hw - dhw) * 0.5);
          const segCenter = dhw + segHalfW;
          const [flx, flz] = toWorld(-segCenter, hd);
          addObbCollider(cells, flx, flz, yaw, segHalfW, wt, undefined, minY, maxY);
          // 5. Front-right wall segment (lx from +dhw to +hw at lz = +hd)
          const [frx, frz] = toWorld(segCenter, hd);
          addObbCollider(cells, frx, frz, yaw, segHalfW, wt, undefined, minY, maxY);
          // 6. Hinged Front Door Leaf OBB (tagged with doorId: ent.id so opening with E unlocks the doorway)
          const [dx, dz] = toWorld(0, hd);
          addObbCollider(cells, dx, dz, yaw, dhw * 0.96, wt * 1.1, ent.id, minY, maxY);

          // 7. Interior solid furniture colliders (leave spacious center floor walkable)
          if (walkInSpec.buildingType === 'tavern') {
            const [barX, barZ] = toWorld(2.2 * s, -2.9 * s);
            addObbCollider(cells, barX, barZ, yaw, 2.5 * s, 0.58 * s, undefined, minY, baseY + 1.5 * s);
            const [fpX, fpZ] = toWorld(-3.2 * s, -4.8 * s);
            addObbCollider(cells, fpX, fpZ, yaw, 1.45 * s, 0.72 * s, undefined, minY, baseY + 3.2 * s);
          } else if (walkInSpec.buildingType === 'blacksmith') {
            const [fgX, fgZ] = toWorld(-2.3 * s, -2.5 * s);
            addObbCollider(cells, fgX, fgZ, yaw, 1.35 * s, 1.15 * s, undefined, minY, baseY + 3.2 * s);
            const [anX, anZ] = toWorld(-0.4 * s, -0.8 * s);
            addCircleCollider(cells, anX, anZ, 0.58 * s);
          }
          continue;
        }

        if (isRopeBridgeEntity(ent)) {
          // Walkable slat bridge deck: add left & right rope handrail colliders so player stays safely on the bridge
          const cos = Math.cos(yaw);
          const sin = Math.sin(yaw);
          const railX = 1.88 * s;
          const halfLen = 6.6 * s;
          for (const side of [-1, 1]) {
            const rx = wx + side * railX * cos;
            const rz = wz - side * railX * sin;
            addObbCollider(cells, rx, rz, yaw, 0.22 * s, halfLen, undefined, baseY - 2.5, baseY + 3.4 * s);
          }
          continue;
        }

        if (isStoneArchBridgeEntity(ent)) {
          const cos = Math.cos(yaw);
          const sin = Math.sin(yaw);
          const railX = 2.08 * s;
          const halfLen = 7.5 * s;
          for (const side of [-1, 1]) {
            const rx = wx + side * railX * cos;
            const rz = wz - side * railX * sin;
            addObbCollider(cells, rx, rz, yaw, 0.28 * s, halfLen, undefined, baseY - 2.5, baseY + 3.8 * s);
          }
          continue;
        }

        if (
          lowerName.includes('weathered stone') ||
          lowerName.includes('stone path') ||
          lowerNotes.includes('weatheredstone') ||
          lowerNotes.includes('stonepath') ||
          lowerName.includes('chicken') ||
          lowerNotes.includes('chicken') ||
          lowerName.includes('exotic') ||
          lowerName.includes('fern') ||
          lowerNotes.includes('exoticplant')
        ) {
          continue; // Walkable flagstones, small chickens, and soft jungle ferns don't block movement
        }

        if (lowerName.includes('fence') || lowerNotes.includes('fence')) {
          addObbCollider(cells, wx, wz, yaw, 1.15 * s, 0.22 * s, undefined, baseY, baseY + 1.2 * s);
          continue;
        }

        if (lowerName.includes('horse') || lowerNotes.includes('tetheredhorses')) {
          addObbCollider(cells, wx, wz, yaw, 1.45 * s, 0.95 * s, undefined, baseY, baseY + 1.8 * s);
          continue;
        }

        const preset = inferPropPresetForCollision(ent.name, ent.propPreset);
        if (
          preset === 'dock' ||
          preset === 'ramp' ||
          preset === 'flightCube' ||
          preset === 'boostPad'
        ) {
          continue; // Walkable / drivable / collect-through surfaces
        } else if (preset === 'roadBarrier') {
          addObbCollider(cells, wx, wz, yaw, 1.45 * s, 0.34 * s, undefined, baseY, baseY + 1.25 * s);
        } else if (preset === 'checkpointArch') {
          const cos = Math.cos(yaw);
          const sin = Math.sin(yaw);
          addCircleCollider(cells, wx - 3.8 * s * cos, wz + 3.8 * s * sin, 0.28 * s);
          addCircleCollider(cells, wx + 3.8 * s * cos, wz - 3.8 * s * sin, 0.28 * s);
        } else if (preset === 'campfire') {
          addCircleCollider(cells, wx, wz, 0.86 * s);
        } else if (preset === 'craftingBench') {
          addObbCollider(cells, wx, wz, yaw, 1.1 * s, 0.62 * s);
        } else if (preset === 'signpost') {
          addCircleCollider(cells, wx, wz, 0.32 * s);
        } else if (preset === 'savePlinth') {
          addCircleCollider(cells, wx, wz, 0.45 * s);
        } else if ((ent.name ?? '').toLowerCase().includes('crate')) {
          addObbCollider(cells, wx, wz, yaw, 0.44 * s, 0.44 * s);
        } else {
          const customMult = ent.customAssetId ? Math.max(0.5, ent.modelScaleAdjust ?? 1) * 1.55 : 1;
          addCircleCollider(cells, wx, wz, 0.44 * s * customMult);
        }
      } else if (ent.kind === 'treasure') {
        addObbCollider(cells, wx, wz, yaw, 0.45 * s, 0.34 * s);
      } else if (ent.kind === 'sign') {
        addCircleCollider(cells, wx, wz, 0.32 * s);
      } else if (ent.kind === 'light') {
        const isCampfire = inferPropPresetForCollision(ent.name, ent.propPreset) === 'campfire';
        addCircleCollider(cells, wx, wz, (isCampfire ? 0.86 : 0.3) * s);
      } else if (ent.kind === 'spawner') {
        addCircleCollider(cells, wx, wz, 0.65 * s);
      }
    }
  }

  return {
    env,
    scatterRef: level.terrain?.scatter,
    cavesRef: level.terrain?.caves,
    entitiesRef: level.entities,
    cells,
  };
}

function getLevelColliderGrid(level: GameLevel): Map<number, LevelCollider[]> {
  const env = getEnvironmentType(level);
  const cached = levelColliderCache.get(level);
  if (
    cached &&
    cached.env === env &&
    cached.scatterRef === level.terrain?.scatter &&
    cached.cavesRef === level.terrain?.caves &&
    cached.entitiesRef === level.entities
  ) {
    return cached.cells;
  }
  const built = buildLevelColliderGrid(level);
  levelColliderCache.set(level, built);
  return built.cells;
}

function resolveGridObstacles(
  grid: Map<number, LevelCollider[]>,
  x: number,
  z: number,
  radius: number,
  context?: CollisionFilterContext
): [number, number] {
  if (grid.size === 0) return [x, z];
  let nx = x;
  let nz = z;
  const searchPad = radius + 4.0;

  for (let pass = 0; pass < 2; pass++) {
    const queryStamp = nextColliderQueryStamp++;
    const cx0 = Math.floor((nx - searchPad) / COLLIDER_CELL_SIZE);
    const cx1 = Math.floor((nx + searchPad) / COLLIDER_CELL_SIZE);
    const cz0 = Math.floor((nz - searchPad) / COLLIDER_CELL_SIZE);
    const cz1 = Math.floor((nz + searchPad) / COLLIDER_CELL_SIZE);

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bucket = grid.get(packCellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const col = bucket[i];
          if (col.stamp === queryStamp) continue;
          col.stamp = queryStamp;

          if (col.doorId) {
            const isOpen = context?.openedDoorIds?.has(col.doorId) ?? false;
            if (col.kind === 'obb' && isOpen) continue;
            if (col.kind === 'circle' && col.openOnly && !isOpen) continue;
          }

          if (context?.actorY !== undefined && col.minY !== undefined && col.maxY !== undefined) {
            if (context.actorY >= col.maxY - 0.15 || context.actorY + 1.55 <= col.minY) {
              continue;
            }
          }

          if (col.kind === 'circle') {
            const rEff =
              col.treeId && col.stumpR !== undefined && context?.choppedTreeIds?.has(col.treeId)
                ? col.stumpR
                : col.r;
            const minDist = rEff + radius;
            const dx = nx - col.x;
            const dz = nz - col.z;
            const distSq = dx * dx + dz * dz;
            if (distSq < minDist * minDist) {
              if (distSq > 0.00001) {
                const dist = Math.sqrt(distSq);
                const push = minDist - dist;
                nx += (dx / dist) * push;
                nz += (dz / dist) * push;
              } else {
                nx += minDist;
              }
            }
          } else {
            // Oriented Bounding Box in entity local XZ space
            const dxW = nx - col.x;
            const dzW = nz - col.z;
            const lx = dxW * col.cos - dzW * col.sin;
            const lz = dxW * col.sin + dzW * col.cos;

            const clampedX = Math.max(-col.hw, Math.min(lx, col.hw));
            const clampedZ = Math.max(-col.hd, Math.min(lz, col.hd));
            const diffX = lx - clampedX;
            const diffZ = lz - clampedZ;
            const distSq = diffX * diffX + diffZ * diffZ;

            if (distSq < radius * radius) {
              let nextLx = lx;
              let nextLz = lz;
              if (distSq > 0.00001) {
                const dist = Math.sqrt(distSq);
                const push = radius - dist;
                nextLx += (diffX / dist) * push;
                nextLz += (diffZ / dist) * push;
              } else {
                const penX = col.hw - Math.abs(lx);
                const penZ = col.hd - Math.abs(lz);
                if (penX < penZ) {
                  nextLx = (lx >= 0 ? 1 : -1) * (col.hw + radius);
                } else {
                  nextLz = (lz >= 0 ? 1 : -1) * (col.hd + radius);
                }
              }
              nx = col.x + nextLx * col.cos + nextLz * col.sin;
              nz = col.z - nextLx * col.sin + nextLz * col.cos;
            }
          }
        }
      }
    }
  }

  return [nx, nz];
}

export function resolveHorizontalCollision(
  level: GameLevel,
  x: number,
  z: number,
  radius = 0.65,
  allowOffshore = false,
  context?: CollisionFilterContext
): [number, number] {
  const env = getEnvironmentType(level);
  let nx = x;
  let nz = z;

  if (env === 'sideScroller') {
    nx = Math.max(-54.5, Math.min(54.5, nx));
    nz = Math.max(-2.6, Math.min(2.6, nz));
    return [nx, nz];
  }

  const obstacleGrid = getLevelColliderGrid(level);

  if (env === 'openWorld') {
    const worldRadius = getLevelWorldRadius(level);
    const isFreeform = Boolean(level.terrain?.freeformWorld);
    if (isFreeform) {
      // Freeform or rectangular world map: bounded across the full terrain extent
      const maxExt =
        allowOffshore && level.canSwim !== false
          ? worldRadius * 1.05 + 24
          : worldRadius * 0.985;
      nx = Math.max(-maxExt, Math.min(maxExt, nx));
      nz = Math.max(-maxExt, Math.min(maxExt, nz));
    } else {
      // Circular island: radial distance bound dynamically scaled to actual worldRadius / shoreRadius
      const shoreRadius = getTerrainShoreRadius(level.terrain ?? { worldRadius });
      const maxR =
        allowOffshore && level.canSwim !== false
          ? shoreRadius + 24
          : worldRadius * 0.985;
      const dist = Math.hypot(nx, nz);
      if (dist > maxR && dist > 0.001) {
        nx = (nx / dist) * maxR;
        nz = (nz / dist) * maxR;
      }
    }

    // Multi-room MountainCave interior & entrance pillar collision (only when terrain actually contains the main MountainCave)
    if (terrainHasMainMountainCave(level.terrain)) {
      const local = toMountainCaveLocal(nx, nz);
      let { lx, lz } = local;
      if (lz <= 2.4 && lz >= -MountainCave.depth - 2.4 && Math.abs(lx) <= 13.4) {
        if (lz > -1.35 && lz < 1.55) {
          // Entrance arch flanking stone pillars
          const minOpenX = MountainCave.mouthHalfWidth - radius * 0.6;
          const outerPillarX = 6.6;
          if (Math.abs(lx) > minOpenX && Math.abs(lx) < outerPillarX) {
            if (Math.abs(lx) < (minOpenX + outerPillarX) * 0.5) {
              lx = Math.sign(lx || 1) * minOpenX;
            } else {
              lx = Math.sign(lx || 1) * outerPillarX;
            }
          }
        } else if (lz <= -1.35 && !isLocalInsideMountainCave(lx, lz, -radius)) {
          // Project cleanly onto the nearest interior wall of the union of cave rooms
          let bestX = lx;
          let bestZ = lz;
          let bestD2 = Infinity;
          for (let i = 0; i < MOUNTAIN_CAVE_ROOMS.length; i++) {
            const r = MOUNTAIN_CAVE_ROOMS[i];
            const cx = Math.max(r.xMin + radius, Math.min(r.xMax - radius, lx));
            const cz = Math.max(r.zMin + radius, Math.min(r.zMax - radius, lz));
            const d2 = (cx - lx) * (cx - lx) + (cz - lz) * (cz - lz);
            if (d2 < bestD2) {
              bestD2 = d2;
              bestX = cx;
              bestZ = cz;
            }
          }
          // Only clamp if within cave bounding envelope (never pull actors outside mountain rock if they walked behind outside slope)
          if (bestD2 < 9.5) {
            lx = bestX;
            lz = bestZ;
          }
        }
        const [wx, wz] = fromMountainCaveLocal(lx, lz);
        nx = wx;
        nz = wz;
      }
    }

    return resolveGridObstacles(obstacleGrid, nx, nz, radius, context);
  }

  const boxes = getLevelWallBoxes(level);
  for (let pass = 0; pass < 2; pass++) {
    for (const box of boxes) {
      const closestX = Math.max(box.minX, Math.min(nx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(nz, box.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          // Inside box: push out along nearest edge
          const leftPen = Math.abs(nx - box.minX);
          const rightPen = Math.abs(box.maxX - nx);
          const backPen = Math.abs(nz - box.minZ);
          const frontPen = Math.abs(box.maxZ - nz);
          const minPen = Math.min(leftPen, rightPen, backPen, frontPen);
          if (minPen === leftPen) nx = box.minX - radius;
          else if (minPen === rightPen) nx = box.maxX + radius;
          else if (minPen === backPen) nz = box.minZ - radius;
          else nz = box.maxZ + radius;
        }
      }
    }
  }
  return resolveGridObstacles(obstacleGrid, nx, nz, radius, context);
}

