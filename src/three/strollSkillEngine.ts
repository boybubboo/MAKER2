import * as THREE from 'three';
import type {
  CustomClipSlot,
  GameLevel,
  ObjectInteractionAttributeId,
  ObjectInteractionCalibration,
} from '../types/maker';
import {
  getEnvironmentType,
  isInsideAnyCave,
  isNearMountainCaveEntrance,
  isRopeBridgeEntity,
  isStoneArchBridgeEntity,
  IslandRiver,
  IslandTerrain,
  levelBoardToWorld,
  resolveHorizontalCollision,
  RiverCrossing,
  sampleLevelHeight,
  sampleTerrainHeight,
  sampleTerrainLayer,
  terrainHasMainMountainCave,
  TerrainPaths,
  type CollisionFilterContext,
} from '../utils/terrain';

export interface StrollBridgeSpec {
  x: number;
  z: number;
  cos: number;
  sin: number;
  halfLength: number;
  halfWidth: number;
  deckY: number;
}

export interface StrollSeatCandidate {
  id: string;
  x: number;
  y: number;
  z: number;
  seatHeight: number;
  seatForward: number;
  radius: number;
  label: string;
  kind: 'rock' | 'log' | 'stump' | 'bench';
}

export interface StrollWaypoint {
  x: number;
  z: number;
}

export interface StrollWorldIndex {
  level: GameLevel;
  envType: string;
  waterY: number;
  hasIslandRiver: boolean;
  bridges: StrollBridgeSpec[];
  polylines: StrollWaypoint[][];
  staticSeats: StrollSeatCandidate[];
}

export type StrollMode =
  | 'strolling'
  | 'pausing'
  | 'detourToSeat'
  | 'sitting'
  | 'returnToRoad';

export interface StrollRuntimeState {
  initialized: boolean;
  mode: StrollMode;
  route: StrollWaypoint[];
  homeIndex: number;
  targetIndex: number;
  direction: 1 | -1;
  pauseTimer: number;
  nextPauseIn: number;
  sitTimer: number;
  seatScanTimer: number;
  seatCooldown: number;
  skippedSeatUntil: Record<string, number>;
  activeSeat: StrollSeatCandidate | null;
  seatOutwardYaw: number;
  sitWorldX: number;
  sitWorldY: number;
  sitWorldZ: number;
  returnRoadX: number;
  returnRoadZ: number;
  stuckTimer: number;
  lastProgressX: number;
  lastProgressZ: number;
  gazeYaw: number;
  gazePitch: number;
  gazeTimer: number;
  waveTimer: number;
  waveCooldown: number;
  lastWavedTargetId: string | null;
  elapsed: number;
}

export interface StrollActorSample {
  id: string;
  x: number;
  y: number;
  z: number;
  eyeHeight: number;
  isHero: boolean;
}

export interface StrollStepResult {
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  slot: CustomClipSlot;
  seatedWave: boolean;
  ambientGazeYaw: number;
  ambientGazePitch: number;
  ambientGazeWeight: number;
}

export interface HeadFocusResult {
  yaw: number;
  pitch: number;
  weight: number;
  targetId: string | null;
  dist: number;
}

export interface DynamicStumpSample {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  topOffsetY: number;
  label: string;
}

export interface HarvestableScatterLike {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  scatterKind: string;
  rockClass?: string;
  collected?: boolean;
}

export interface SeatEntityLike {
  id: string;
  kind: string;
  name: string;
  x: number;
  z: number;
  alive: boolean;
  pickupable: boolean;
  mesh: THREE.Object3D;
  interactionAttributes?: ObjectInteractionAttributeId[];
  interactionCalibrations?: Partial<
    Record<ObjectInteractionAttributeId, ObjectInteractionCalibration>
  >;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function densifyPolyline(points: [number, number][], step = 2.0): StrollWaypoint[] {
  if (points.length === 0) return [];
  const out: StrollWaypoint[] = [{ x: points[0][0], z: points[0][1] }];
  for (let i = 1; i < points.length; i++) {
    const ax = points[i - 1][0];
    const az = points[i - 1][1];
    const bx = points[i][0];
    const bz = points[i][1];
    const dist = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t });
    }
  }
  return out;
}

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

/**
 * Checks if (x, z) lies on or right at the approaches of a walkable bridge deck.
 */
export function isPointOnBridge(
  world: StrollWorldIndex,
  x: number,
  z: number,
  pad = 0.65
): boolean {
  for (let i = 0; i < world.bridges.length; i++) {
    const b = world.bridges[i];
    const dx = x - b.x;
    const dz = z - b.z;
    const lx = dx * b.cos - dz * b.sin;
    const lz = dx * b.sin + dz * b.cos;
    if (Math.abs(lx) <= b.halfWidth + pad && Math.abs(lz) <= b.halfLength + pad) {
      return true;
    }
  }
  return false;
}

/**
 * Strictly rejects caves and cave entrances so strolling characters never enter or wander near caves.
 */
export function isPointInOrNearCave(world: StrollWorldIndex, x: number, z: number): boolean {
  const terrain = world.level.terrain;
  if (isInsideAnyCave(terrain, x, z)) return true;
  if (terrainHasMainMountainCave(terrain) && isNearMountainCaveEntrance(x, z)) return true;
  const caves = terrain?.caves;
  if (caves && caves.length > 0) {
    for (let i = 0; i < caves.length; i++) {
      const c = caves[i];
      const keepOut = Math.max(6.8, (c.scale || 1) * 5.6);
      if (Math.hypot(x - c.x, z - c.z) < keepOut) return true;
      if (c.tunnelNodes) {
        for (let t = 0; t < c.tunnelNodes.length; t++) {
          const tn = c.tunnelNodes[t];
          if (Math.hypot(x - tn.x, z - tn.z) < 5.8) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Strictly rejects water and near-water shorelines/riverbanks UNLESS standing on a bridge deck.
 */
export function isPointInOrNearWater(
  world: StrollWorldIndex,
  x: number,
  z: number,
  bankBuffer = 2.65
): boolean {
  if (isPointOnBridge(world, x, z, 0.75)) return false;

  const terrain = world.level.terrain;
  if (world.envType === 'openWorld') {
    const minSafeY = world.waterY + 0.58;
    if (sampleTerrainHeight(terrain, x, z) < minSafeY) return true;
    // Check a small safety ring so the character never walks right along the water's edge
    if (bankBuffer > 0.1) {
      if (sampleTerrainHeight(terrain, x + bankBuffer, z) < minSafeY) return true;
      if (sampleTerrainHeight(terrain, x - bankBuffer, z) < minSafeY) return true;
      if (sampleTerrainHeight(terrain, x, z + bankBuffer) < minSafeY) return true;
      if (sampleTerrainHeight(terrain, x, z - bankBuffer) < minSafeY) return true;
    }

    if (world.hasIslandRiver) {
      const rDist = IslandRiver.distanceTo(x, z);
      if (rDist < 4.9) return true;
    }

    const bodies = terrain?.waterBodies;
    if (bodies && bodies.length > 0) {
      for (let i = 0; i < bodies.length; i++) {
        const wb = bodies[i];
        if (wb.points && wb.points.length >= 2) {
          const halfW = Math.max(1.5, (wb.width || 4) * 0.5) + bankBuffer;
          const halfWSq = halfW * halfW;
          for (let k = 1; k < wb.points.length; k++) {
            const dSq = distToSegmentSq(
              x,
              z,
              wb.points[k - 1][0],
              wb.points[k - 1][1],
              wb.points[k][0],
              wb.points[k][1]
            );
            if (dSq < halfWSq) return true;
          }
        } else {
          const rx = Math.max(1.5, wb.radiusX || 5) + bankBuffer;
          const rz = Math.max(1.5, wb.radiusZ || 5) + bankBuffer;
          const nx = (x - wb.center[0]) / rx;
          const nz = (z - wb.center[1]) / rz;
          if (nx * nx + nz * nz <= 1) return true;
        }
      }
    }
  }
  return false;
}

export function isStrollPointSafe(
  world: StrollWorldIndex,
  x: number,
  z: number,
  bankBuffer = 2.65
): boolean {
  if (isPointInOrNearCave(world, x, z)) return false;
  if (isPointInOrNearWater(world, x, z, bankBuffer)) return false;
  return true;
}

function isSegmentSafe(
  world: StrollWorldIndex,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  bankBuffer = 2.4
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist / 1.4));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isStrollPointSafe(world, ax + (bx - ax) * t, az + (bz - az) * t, bankBuffer)) {
      return false;
    }
  }
  return true;
}

function isRoadOrTrailLayer(layer: number): boolean {
  // 5 = cobble, 6 = dirt road, 8 = clumpy dirt trail
  return layer === 5 || layer === 6 || layer === 8;
}

/**
 * Builds an immutable spatial index of roads, trails, bridges, water constraints, and sittable rocks/logs/stumps.
 */
export function buildStrollWorldIndex(
  level: GameLevel,
  harvestableScatter: HarvestableScatterLike[],
  runtimeEntities: SeatEntityLike[]
): StrollWorldIndex {
  const envType = getEnvironmentType(level);
  const waterY = IslandTerrain.waterLevel;
  const hasIslandRiver = envType === 'openWorld' && !level.terrain?.freeformWorld;

  const bridges: StrollBridgeSpec[] = [];
  if (hasIslandRiver) {
    // RiverCrossing aligns along (tx, tz) with local Z along bridge length
    const yaw = Math.atan2(RiverCrossing.tx, RiverCrossing.tz);
    bridges.push({
      x: RiverCrossing.x,
      z: RiverCrossing.z,
      cos: Math.cos(yaw),
      sin: Math.sin(yaw),
      halfLength: RiverCrossing.halfLength + 1.4,
      halfWidth: RiverCrossing.halfWidth + 0.3,
      deckY: RiverCrossing.deckY,
    });
  }

  for (let i = 0; i < level.entities.length; i++) {
    const ent = level.entities[i];
    const isRope = isRopeBridgeEntity(ent);
    const isStone = !isRope && isStoneArchBridgeEntity(ent);
    if (!isRope && !isStone) continue;
    const [wx, wz] = levelBoardToWorld(level, ent.position);
    const yaw = ((ent.rotation ?? 0) * Math.PI) / 180;
    const s = Math.max(0.35, ent.scale ?? 1);
    bridges.push({
      x: wx,
      z: wz,
      cos: Math.cos(yaw),
      sin: Math.sin(yaw),
      halfLength: (isStone ? 7.6 : 6.9) * s + 1.1,
      halfWidth: (isStone ? 2.1 : 1.9) * s,
      deckY: sampleLevelHeight(level, wx, wz),
    });
  }

  const polylines: StrollWaypoint[][] = [];
  const roads = level.terrain?.roads;
  if (roads && roads.length > 0) {
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (r.points && r.points.length >= 2) {
        polylines.push(densifyPolyline(r.points, 2.0));
      }
    }
  }
  if (hasIslandRiver && TerrainPaths.samples.length >= 2) {
    polylines.push(
      TerrainPaths.samples
        .filter((_, idx) => idx % 2 === 0 || idx === TerrainPaths.samples.length - 1)
        .map((s) => ({ x: s.x, z: s.z }))
    );
  }

  const staticSeats: StrollSeatCandidate[] = [];
  for (let i = 0; i < harvestableScatter.length; i++) {
    const hs = harvestableScatter[i];
    if (hs.collected || hs.scatterKind !== 'rock') continue;
    const sittableRock =
      hs.rockClass === 'largeBoulder' ||
      hs.rockClass === 'mediumRock' ||
      (!hs.rockClass && hs.size >= 0.45);
    if (!sittableRock) continue;
    staticSeats.push({
      id: `scatter_${hs.id}`,
      x: hs.x,
      y: hs.y,
      z: hs.z,
      seatHeight: Math.max(0.28, hs.size * 0.56),
      seatForward: Math.max(0.3, hs.size * 0.56),
      radius: Math.max(0.45, hs.size * 0.7),
      label: hs.rockClass === 'largeBoulder' ? 'Boulder' : 'Rock',
      kind: 'rock',
    });
  }

  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  for (let i = 0; i < runtimeEntities.length; i++) {
    const rt = runtimeEntities[i];
    if (!rt.alive || rt.pickupable) continue;
    if (rt.kind === 'npc' || rt.kind === 'baddie' || rt.kind === 'pickup' || rt.kind === 'door') {
      continue;
    }
    const lower = rt.name.toLowerCase();
    const hasSitAttr = Boolean(rt.interactionAttributes?.includes('sit'));
    const looksLikeNatureSeat =
      /rock|boulder|log|stump|bench|stool|chair|seat/.test(lower) &&
      !/bridge|house|cabin|wall|gate|fence|tower|tree|bush|flower/.test(lower);
    if (!hasSitAttr && !looksLikeNatureSeat) continue;

    const sitCal = rt.interactionCalibrations?.sit;
    let seatHeight = sitCal?.offset ? sitCal.offset[1] : undefined;
    let seatForward = sitCal?.offset ? Math.max(0.14, Math.abs(sitCal.offset[2])) : undefined;
    let radius = 0.65;
    if (seatHeight === undefined || seatForward === undefined) {
      tmpBox.setFromObject(rt.mesh);
      if (!tmpBox.isEmpty()) {
        tmpBox.getSize(tmpSize);
        if (seatHeight === undefined) {
          seatHeight = THREE.MathUtils.clamp(tmpSize.y * 0.52, 0.28, 0.72);
        }
        if (seatForward === undefined) {
          seatForward = THREE.MathUtils.clamp(Math.min(tmpSize.x, tmpSize.z) * 0.48, 0.16, 0.44);
        }
        radius = THREE.MathUtils.clamp(Math.max(tmpSize.x, tmpSize.z) * 0.5, 0.45, 1.35);
      } else {
        seatHeight = seatHeight ?? 0.45;
        seatForward = seatForward ?? 0.26;
      }
    }
    const baseGroundY = sampleLevelHeight(level, rt.x, rt.z);
    const kind: StrollSeatCandidate['kind'] = /stump/.test(lower)
      ? 'stump'
      : /log/.test(lower)
      ? 'log'
      : /rock|boulder/.test(lower)
      ? 'rock'
      : 'bench';
    staticSeats.push({
      id: `ent_${rt.id}`,
      x: rt.x,
      y: baseGroundY,
      z: rt.z,
      seatHeight,
      seatForward,
      radius,
      label: rt.name,
      kind,
    });
  }

  return {
    level,
    envType,
    waterY,
    hasIslandRiver,
    bridges,
    polylines,
    staticSeats,
  };
}

function tracePaintedRoadDirection(
  world: StrollWorldIndex,
  startX: number,
  startZ: number,
  initAngle: number,
  maxSteps = 42
): StrollWaypoint[] {
  const terrain = world.level.terrain;
  const pts: StrollWaypoint[] = [];
  let cx = startX;
  let cz = startZ;
  let ang = initAngle;
  const stepDist = 2.4;

  for (let s = 0; s < maxSteps; s++) {
    let bestScore = -1e9;
    let bestX = cx;
    let bestZ = cz;
    let bestAng = ang;
    let foundRoad = false;

    for (let k = -4; k <= 4; k++) {
      const candAng = ang + k * 0.24;
      const nx = cx + Math.sin(candAng) * stepDist;
      const nz = cz + Math.cos(candAng) * stepDist;
      if (!isStrollPointSafe(world, nx, nz, 2.5)) continue;
      const onBridge = isPointOnBridge(world, nx, nz, 0.55);
      const layer = sampleTerrainLayer(terrain, nx, nz);
      const isRoad = onBridge || isRoadOrTrailLayer(layer);
      if (!isRoad) continue;
      // Prefer staying straight and continuing smoothly across bridges
      const score = (onBridge ? 2.2 : 1.5) - Math.abs(k) * 0.22;
      if (score > bestScore) {
        bestScore = score;
        bestX = nx;
        bestZ = nz;
        bestAng = candAng;
        foundRoad = true;
      }
    }

    if (!foundRoad) break;
    // Prevent looping tightly back onto previous points
    let overlapsEarlier = false;
    for (let j = 0; j < pts.length - 3; j++) {
      if (Math.hypot(pts[j].x - bestX, pts[j].z - bestZ) < 3.0) {
        overlapsEarlier = true;
        break;
      }
    }
    if (overlapsEarlier) break;
    pts.push({ x: bestX, z: bestZ });
    cx = bestX;
    cz = bestZ;
    ang = bestAng;
  }

  return pts;
}

/**
 * Builds a safe road/trail strolling route anchored at the character's starting placement.
 */
function buildRouteForCharacter(
  world: StrollWorldIndex,
  startX: number,
  startZ: number
): { route: StrollWaypoint[]; homeIndex: number; initialDir: 1 | -1 } {
  // 1. Try matching an existing RoadSpline or island TerrainPaths trail
  let bestPoly: StrollWaypoint[] | null = null;
  let bestIdx = 0;
  let bestDist = 14.0;

  for (let p = 0; p < world.polylines.length; p++) {
    const poly = world.polylines[p];
    for (let i = 0; i < poly.length; i++) {
      const d = Math.hypot(poly[i].x - startX, poly[i].z - startZ);
      if (d < bestDist && isStrollPointSafe(world, poly[i].x, poly[i].z, 2.2)) {
        bestDist = d;
        bestPoly = poly;
        bestIdx = i;
      }
    }
  }

  if (bestPoly) {
    // Expand forward and backward from bestIdx, stopping before any cave or unbridged water
    let lo = bestIdx;
    while (lo > 0 && isStrollPointSafe(world, bestPoly[lo - 1].x, bestPoly[lo - 1].z, 2.3)) {
      lo -= 1;
    }
    let hi = bestIdx;
    while (
      hi < bestPoly.length - 1 &&
      isStrollPointSafe(world, bestPoly[hi + 1].x, bestPoly[hi + 1].z, 2.3)
    ) {
      hi += 1;
    }
    const safeSlice = bestPoly.slice(lo, hi + 1);
    if (safeSlice.length >= 4) {
      const homeIndex = bestIdx - lo;
      const distForward = safeSlice.length - 1 - homeIndex;
      const distBackward = homeIndex;
      const initialDir: 1 | -1 = distForward >= distBackward ? 1 : -1;
      return { route: safeSlice, homeIndex, initialDir };
    }
  }

  // 2. Try tracing painted dirt / cobble road layers (and bridges!) radiating from startX, startZ
  const terrain = world.level.terrain;
  let bestAxis = 0;
  let bestAxisLen = 0;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI;
    const probeF = tracePaintedRoadDirection(world, startX, startZ, ang, 38);
    const probeB = tracePaintedRoadDirection(world, startX, startZ, ang + Math.PI, 38);
    const total = probeF.length + probeB.length;
    if (total > bestAxisLen) {
      bestAxisLen = total;
      bestAxis = ang;
    }
  }
  if (bestAxisLen >= 3) {
    const fwd = tracePaintedRoadDirection(world, startX, startZ, bestAxis, 55);
    const bwd = tracePaintedRoadDirection(world, startX, startZ, bestAxis + Math.PI, 55);
    const route: StrollWaypoint[] = [...bwd.reverse(), { x: startX, z: startZ }, ...fwd];
    const homeIndex = bwd.length;
    const initialDir: 1 | -1 = fwd.length >= bwd.length ? 1 : -1;
    return { route, homeIndex, initialDir };
  }

  // 3. Fallback: if placed on open grass away from any road, build a calm safe dry-land path out & back
  const fallbackPts: StrollWaypoint[] = [{ x: startX, z: startZ }];
  let bestDir = 0;
  let bestWalkLen = 0;
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    let len = 0;
    for (let step = 1; step <= 14; step++) {
      const px = startX + Math.sin(ang) * step * 2.2;
      const pz = startZ + Math.cos(ang) * step * 2.2;
      const lyr = sampleTerrainLayer(terrain, px, pz);
      if (!isStrollPointSafe(world, px, pz, 2.8)) break;
      len += isRoadOrTrailLayer(lyr) ? 2.5 : 1;
    }
    if (len > bestWalkLen) {
      bestWalkLen = len;
      bestDir = ang;
    }
  }
  for (let step = 1; step <= 12; step++) {
    const wobble = Math.sin(step * 0.55) * 0.25;
    const px = startX + Math.sin(bestDir + wobble) * step * 2.2;
    const pz = startZ + Math.cos(bestDir + wobble) * step * 2.2;
    if (!isStrollPointSafe(world, px, pz, 2.8)) break;
    fallbackPts.push({ x: px, z: pz });
  }
  return { route: fallbackPts, homeIndex: 0, initialDir: 1 };
}

export function createStrollRuntimeState(): StrollRuntimeState {
  return {
    initialized: false,
    mode: 'strolling',
    route: [],
    homeIndex: 0,
    targetIndex: 0,
    direction: 1,
    pauseTimer: 0,
    nextPauseIn: randRange(9.5, 17.5),
    sitTimer: 0,
    seatScanTimer: randRange(2.0, 4.5),
    seatCooldown: randRange(8.0, 15.0),
    skippedSeatUntil: {},
    activeSeat: null,
    seatOutwardYaw: 0,
    sitWorldX: 0,
    sitWorldY: 0,
    sitWorldZ: 0,
    returnRoadX: 0,
    returnRoadZ: 0,
    stuckTimer: 0,
    lastProgressX: 0,
    lastProgressZ: 0,
    gazeYaw: 0,
    gazePitch: 0,
    gazeTimer: randRange(2.0, 4.2),
    waveTimer: 0,
    waveCooldown: 0,
    lastWavedTargetId: null,
    elapsed: 0,
  };
}

function findNearbyPasserby(
  selfId: string,
  selfX: number,
  selfZ: number,
  selfYaw: number,
  actors: StrollActorSample[],
  maxDist: number
): StrollActorSample | null {
  let best: StrollActorSample | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    if (a.id === selfId) continue;
    const dx = a.x - selfX;
    const dz = a.z - selfZ;
    const d = Math.hypot(dx, dz);
    if (d > maxDist || d < 0.25) continue;
    const relYaw = Math.abs(normalizeAngle(Math.atan2(dx, dz) - selfYaw));
    if (relYaw > 1.75 && d > 3.5) continue;
    const score = d - (a.isHero ? 1.2 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

function tryPickNearbySeat(
  world: StrollWorldIndex,
  state: StrollRuntimeState,
  curX: number,
  curZ: number,
  dynamicStumps: DynamicStumpSample[]
): { seat: StrollSeatCandidate; sitX: number; sitY: number; sitZ: number; outwardYaw: number } | null {
  const maxGrassDetour = 9.5;
  const candidates: StrollSeatCandidate[] = [];

  for (let i = 0; i < world.staticSeats.length; i++) {
    const s = world.staticSeats[i];
    const d = Math.hypot(s.x - curX, s.z - curZ);
    if (d < 1.2 || d > maxGrassDetour) continue;
    if ((state.skippedSeatUntil[s.id] ?? 0) > state.elapsed) continue;
    candidates.push(s);
  }
  for (let i = 0; i < dynamicStumps.length; i++) {
    const st = dynamicStumps[i];
    const d = Math.hypot(st.x - curX, st.z - curZ);
    if (d < 1.2 || d > maxGrassDetour) continue;
    const sid = `stump_${st.id}`;
    if ((state.skippedSeatUntil[sid] ?? 0) > state.elapsed) continue;
    candidates.push({
      id: sid,
      x: st.x,
      y: st.y,
      z: st.z,
      seatHeight: Math.max(0.24, st.topOffsetY - 0.03),
      seatForward: Math.min(0.11, st.size * 0.09),
      radius: Math.max(0.38, st.size * 0.45),
      label: st.label,
      kind: 'stump',
    });
  }

  if (candidates.length === 0) return null;
  // Sort closest first
  candidates.sort((a, b) => Math.hypot(a.x - curX, a.z - curZ) - Math.hypot(b.x - curX, b.z - curZ));

  for (let i = 0; i < Math.min(3, candidates.length); i++) {
    const seat = candidates[i];
    // Mark so we don't roll on the exact same rock/log/stump again immediately as we pass it
    state.skippedSeatUntil[seat.id] = state.elapsed + 65;

    // Must be on safe dry land (never near water or caves) and safe to walk across grass to reach
    if (!isStrollPointSafe(world, seat.x, seat.z, 2.8)) continue;
    if (!isSegmentSafe(world, curX, curZ, seat.x, seat.z, 2.5)) continue;

    // Randomly decide whether to sit on THIS rock/log/stump (~38% chance — NOT every single one!)
    if (Math.random() > 0.38) continue;

    // Face outward back toward the road / open view so the character watches passersby & scenery!
    const outwardYaw = Math.atan2(curX - seat.x, curZ - seat.z);
    const sitX = seat.x + Math.sin(outwardYaw) * seat.seatForward;
    const sitZ = seat.z + Math.cos(outwardYaw) * seat.seatForward;
    const sitY = seat.y + seat.seatHeight;
    if (!isStrollPointSafe(world, sitX, sitZ, 2.5)) continue;

    return { seat, sitX, sitY, sitZ, outwardYaw };
  }

  return null;
}

/**
 * Advances the Stroll Skill AI state machine for one frame.
 */
export function stepStrollSkill(params: {
  world: StrollWorldIndex;
  state: StrollRuntimeState;
  entityId: string;
  x: number;
  z: number;
  yaw: number;
  baseSpeed: number;
  elevationY: number;
  dt: number;
  actors: StrollActorSample[];
  dynamicStumps: DynamicStumpSample[];
  collisionCtx: CollisionFilterContext;
}): StrollStepResult {
  const { world, state, entityId, dt, actors, dynamicStumps, collisionCtx } = params;
  const safeDt = Math.min(0.08, Math.max(0.001, dt));
  state.elapsed += safeDt;

  let curX = params.x;
  let curZ = params.z;
  let curYaw = params.yaw;

  if (!state.initialized) {
    const built = buildRouteForCharacter(world, curX, curZ);
    state.route = built.route;
    state.homeIndex = built.homeIndex;
    state.direction = built.initialDir;
    state.targetIndex = THREE.MathUtils.clamp(
      built.homeIndex + built.initialDir,
      0,
      Math.max(0, built.route.length - 1)
    );
    state.lastProgressX = curX;
    state.lastProgressZ = curZ;
    state.initialized = true;
  }

  if (state.seatCooldown > 0) state.seatCooldown = Math.max(0, state.seatCooldown - safeDt);
  if (state.waveCooldown > 0) state.waveCooldown = Math.max(0, state.waveCooldown - safeDt);
  if (state.waveTimer > 0) state.waveTimer = Math.max(0, state.waveTimer - safeDt);

  const strollSpeed = THREE.MathUtils.clamp(params.baseSpeed * 0.42, 1.35, 2.15);

  // Ambient looking-around gaze generator (used during pauses & sitting when nobody is walking by)
  state.gazeTimer -= safeDt;
  if (state.gazeTimer <= 0) {
    if (state.mode === 'sitting') {
      state.gazeYaw = randRange(-0.68, 0.68);
      state.gazePitch = randRange(-0.22, 0.14);
      state.gazeTimer = randRange(3.2, 6.4);
    } else if (state.mode === 'pausing') {
      state.gazeYaw = randRange(-0.72, 0.72);
      state.gazePitch = randRange(-0.18, 0.12);
      state.gazeTimer = randRange(1.9, 3.6);
    } else {
      state.gazeYaw = randRange(-0.22, 0.22);
      state.gazePitch = randRange(-0.08, 0.06);
      state.gazeTimer = randRange(2.8, 5.0);
    }
  }

  const moveToward = (
    tx: number,
    tz: number,
    speed: number,
    allowGrassBankBuffer = 2.4
  ): { movedDist: number; arrived: boolean; blocked: boolean } => {
    const dx = tx - curX;
    const dz = tz - curZ;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.35) {
      return { movedDist: 0, arrived: true, blocked: false };
    }
    const desiredYaw = Math.atan2(dx, dz);
    const yawDiff = normalizeAngle(desiredYaw - curYaw);
    curYaw = normalizeAngle(curYaw + yawDiff * Math.min(1, safeDt * 5.2));

    const step = Math.min(dist, speed * safeDt);
    const propX = curX + (dx / dist) * step;
    const propZ = curZ + (dz / dist) * step;

    if (!isStrollPointSafe(world, propX, propZ, allowGrassBankBuffer)) {
      return { movedDist: 0, arrived: false, blocked: true };
    }

    const [resX, resZ] = resolveHorizontalCollision(
      world.level,
      propX,
      propZ,
      0.48,
      false,
      collisionCtx
    );
    if (!isStrollPointSafe(world, resX, resZ, allowGrassBankBuffer - 0.2)) {
      return { movedDist: 0, arrived: false, blocked: true };
    }

    const movedDist = Math.hypot(resX - curX, resZ - curZ);
    curX = resX;
    curZ = resZ;
    return {
      movedDist,
      arrived: Math.hypot(tx - curX, tz - curZ) <= 0.42,
      blocked: movedDist < step * 0.25,
    };
  };

  // --- STATE 1: SITTING ON ROCK / LOG / STUMP ---
  if (state.mode === 'sitting' && state.activeSeat) {
    state.sitTimer -= safeDt;
    curX = THREE.MathUtils.damp(curX, state.sitWorldX, 10, safeDt);
    curZ = THREE.MathUtils.damp(curZ, state.sitWorldZ, 10, safeDt);
    const yawDiff = normalizeAngle(state.seatOutwardYaw - curYaw);
    curYaw = normalizeAngle(curYaw + yawDiff * Math.min(1, safeDt * 6.5));

    // Wave warmly if someone walks by while sitting!
    const passerby = findNearbyPasserby(entityId, curX, curZ, curYaw, actors, 8.8);
    if (passerby && state.waveTimer <= 0 && state.waveCooldown <= 0) {
      state.waveTimer = 3.2;
      state.waveCooldown = 11.5;
      state.lastWavedTargetId = passerby.id;
    }

    if (state.sitTimer <= 0) {
      // Finished resting & watching the world — get back up and return to road!
      state.skippedSeatUntil[state.activeSeat.id] = state.elapsed + 180;
      state.activeSeat = null;
      state.seatCooldown = randRange(36, 65);
      state.waveTimer = 0;
      state.mode = 'returnToRoad';
      state.stuckTimer = 0;
      state.lastProgressX = curX;
      state.lastProgressZ = curZ;
      return {
        x: curX,
        y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
        z: curZ,
        yaw: curYaw,
        moving: false,
        slot: 'idle',
        seatedWave: false,
        ambientGazeYaw: 0,
        ambientGazePitch: 0,
        ambientGazeWeight: 0,
      };
    }

    return {
      x: curX,
      y: state.sitWorldY + params.elevationY,
      z: curZ,
      yaw: curYaw,
      moving: false,
      slot: 'sit',
      seatedWave: state.waveTimer > 0,
      ambientGazeYaw: state.gazeYaw,
      ambientGazePitch: state.gazePitch,
      ambientGazeWeight: 0.9,
    };
  }

  // --- STATE 2: WALKING ON GRASS TO A NEARBY ROCK / LOG / STUMP ---
  if (state.mode === 'detourToSeat' && state.activeSeat) {
    // Approach just in front of the seat center (where we'll sit)
    const mv = moveToward(state.sitWorldX, state.sitWorldZ, strollSpeed * 0.9, 2.2);
    if (mv.arrived) {
      state.mode = 'sitting';
      // Sit for a few minutes (2.0 to 3.5 minutes) watching the world & scenery!
      state.sitTimer = randRange(120, 210);
      state.gazeTimer = randRange(2.0, 4.0);
      state.waveTimer = 0;
      state.waveCooldown = 1.5;
      return {
        x: state.sitWorldX,
        y: state.sitWorldY + params.elevationY,
        z: state.sitWorldZ,
        yaw: state.seatOutwardYaw,
        moving: false,
        slot: 'sit',
        seatedWave: false,
        ambientGazeYaw: state.gazeYaw,
        ambientGazePitch: state.gazePitch,
        ambientGazeWeight: 0.85,
      };
    }
    if (mv.blocked) {
      state.stuckTimer += safeDt;
      // If close enough to the rock/log/stump collider (rocks have collision radius!), hop up and sit!
      const distToSeatCenter = Math.hypot(state.activeSeat.x - curX, state.activeSeat.z - curZ);
      if (distToSeatCenter <= state.activeSeat.radius + 1.15) {
        state.mode = 'sitting';
        state.sitTimer = randRange(120, 210);
        state.gazeTimer = randRange(2.0, 4.0);
        state.waveTimer = 0;
        state.waveCooldown = 1.5;
        return {
          x: state.sitWorldX,
          y: state.sitWorldY + params.elevationY,
          z: state.sitWorldZ,
          yaw: state.seatOutwardYaw,
          moving: false,
          slot: 'sit',
          seatedWave: false,
          ambientGazeYaw: state.gazeYaw,
          ambientGazePitch: state.gazePitch,
          ambientGazeWeight: 0.85,
        };
      }
      if (state.stuckTimer > 2.2) {
        state.skippedSeatUntil[state.activeSeat.id] = state.elapsed + 120;
        state.activeSeat = null;
        state.mode = 'returnToRoad';
        state.stuckTimer = 0;
      }
    } else {
      state.stuckTimer = Math.max(0, state.stuckTimer - safeDt * 2);
    }

    return {
      x: curX,
      y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
      z: curZ,
      yaw: curYaw,
      moving: mv.movedDist > 0.001,
      slot: mv.movedDist > 0.001 ? 'walk' : 'idle',
      seatedWave: false,
      ambientGazeYaw: 0,
      ambientGazePitch: 0,
      ambientGazeWeight: 0,
    };
  }

  // --- STATE 3: RETURNING FROM GRASS SEAT BACK TO ROAD ---
  if (state.mode === 'returnToRoad') {
    const mv = moveToward(state.returnRoadX, state.returnRoadZ, strollSpeed * 0.95, 2.2);
    if (mv.arrived || state.stuckTimer > 2.6) {
      state.mode = 'strolling';
      state.stuckTimer = 0;
      state.nextPauseIn = randRange(10, 18);
    } else if (mv.blocked) {
      state.stuckTimer += safeDt;
    } else {
      state.stuckTimer = Math.max(0, state.stuckTimer - safeDt * 2);
    }
    return {
      x: curX,
      y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
      z: curZ,
      yaw: curYaw,
      moving: mv.movedDist > 0.001,
      slot: mv.movedDist > 0.001 ? 'walk' : 'idle',
      seatedWave: false,
      ambientGazeYaw: 0,
      ambientGazePitch: 0,
      ambientGazeWeight: 0,
    };
  }

  // --- STATE 4: PAUSING ALONG THE ROAD TO LOOK AROUND ---
  if (state.mode === 'pausing') {
    state.pauseTimer -= safeDt;
    const passerby = findNearbyPasserby(entityId, curX, curZ, curYaw, actors, 6.8);
    if (passerby && state.waveTimer <= 0 && state.waveCooldown <= 0) {
      state.waveTimer = 2.6;
      state.waveCooldown = 12.0;
      state.lastWavedTargetId = passerby.id;
    }
    if (state.pauseTimer <= 0 && state.waveTimer <= 0) {
      state.mode = 'strolling';
      state.nextPauseIn = randRange(10.5, 19.0);
    }
    return {
      x: curX,
      y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
      z: curZ,
      yaw: curYaw,
      moving: false,
      slot: state.waveTimer > 0 ? 'wave' : 'idle',
      seatedWave: false,
      ambientGazeYaw: state.gazeYaw,
      ambientGazePitch: state.gazePitch,
      ambientGazeWeight: 0.85,
    };
  }

  // --- STATE 5: STROLLING ALONG ROAD / TRAIL / BRIDGES ---
  const onBridgeNow = isPointOnBridge(world, curX, curZ, 0.9);

  // Periodic pause to look around (never stop in the middle of a bridge)
  if (!onBridgeNow) {
    state.nextPauseIn -= safeDt;
    if (state.nextPauseIn <= 0) {
      state.mode = 'pausing';
      state.pauseTimer = randRange(4.2, 8.2);
      state.gazeYaw = randRange(-0.68, 0.68);
      state.gazePitch = randRange(-0.16, 0.1);
      state.gazeTimer = randRange(2.0, 3.6);
      return {
        x: curX,
        y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
        z: curZ,
        yaw: curYaw,
        moving: false,
        slot: 'idle',
        seatedWave: false,
        ambientGazeYaw: state.gazeYaw,
        ambientGazePitch: state.gazePitch,
        ambientGazeWeight: 0.85,
      };
    }

    // Periodically look for a nice nearby rock, log, or stump to sit on (randomly, not every one)
    if (state.seatCooldown <= 0) {
      state.seatScanTimer -= safeDt;
      if (state.seatScanTimer <= 0) {
        state.seatScanTimer = 1.9;
        const picked = tryPickNearbySeat(world, state, curX, curZ, dynamicStumps);
        if (picked) {
          state.activeSeat = picked.seat;
          state.sitWorldX = picked.sitX;
          state.sitWorldY = picked.sitY;
          state.sitWorldZ = picked.sitZ;
          state.seatOutwardYaw = picked.outwardYaw;
          state.returnRoadX = curX;
          state.returnRoadZ = curZ;
          state.mode = 'detourToSeat';
          state.stuckTimer = 0;
          return {
            x: curX,
            y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
            z: curZ,
            yaw: curYaw,
            moving: true,
            slot: 'walk',
            seatedWave: false,
            ambientGazeYaw: 0,
            ambientGazePitch: 0,
            ambientGazeWeight: 0,
          };
        }
      }
    }
  }

  // Advance along road/trail waypoints
  if (state.route.length < 2) {
    return {
      x: curX,
      y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
      z: curZ,
      yaw: curYaw,
      moving: false,
      slot: 'idle',
      seatedWave: false,
      ambientGazeYaw: state.gazeYaw,
      ambientGazePitch: state.gazePitch,
      ambientGazeWeight: 0.6,
    };
  }

  const targetWp = state.route[state.targetIndex] ?? state.route[0];
  const mv = moveToward(targetWp.x, targetWp.z, strollSpeed, 2.2);

  if (mv.arrived) {
    const nextIdx = state.targetIndex + state.direction;
    if (nextIdx < 0 || nextIdx >= state.route.length) {
      // Reached the end of the road/trail — pause to take in the view, turn around, walk back & begin again!
      state.direction = state.direction === 1 ? -1 : 1;
      state.targetIndex = THREE.MathUtils.clamp(
        state.targetIndex + state.direction,
        0,
        state.route.length - 1
      );
      state.mode = 'pausing';
      state.pauseTimer = randRange(3.2, 6.0);
      state.gazeYaw = randRange(-0.6, 0.6);
      state.gazePitch = randRange(-0.14, 0.08);
    } else {
      state.targetIndex = nextIdx;
    }
    state.stuckTimer = 0;
  } else if (mv.blocked) {
    state.stuckTimer += safeDt;
    if (state.stuckTimer > 1.65) {
      state.stuckTimer = 0;
      // Try stepping one waypoint further along the trail, or reverse if at end / blocked by water/cave
      const skipIdx = state.targetIndex + state.direction;
      if (
        skipIdx >= 0 &&
        skipIdx < state.route.length &&
        isStrollPointSafe(world, state.route[skipIdx].x, state.route[skipIdx].z, 2.2)
      ) {
        state.targetIndex = skipIdx;
      } else {
        state.direction = state.direction === 1 ? -1 : 1;
        state.targetIndex = THREE.MathUtils.clamp(
          state.targetIndex + state.direction,
          0,
          state.route.length - 1
        );
      }
    }
  } else {
    state.stuckTimer = Math.max(0, state.stuckTimer - safeDt * 2);
  }

  return {
    x: curX,
    y: sampleLevelHeight(world.level, curX, curZ) + params.elevationY,
    z: curZ,
    yaw: curYaw,
    moving: mv.movedDist > 0.001,
    slot: mv.movedDist > 0.001 ? 'walk' : 'idle',
    seatedWave: false,
    ambientGazeYaw: state.gazeYaw * 0.55,
    ambientGazePitch: state.gazePitch * 0.5,
    ambientGazeWeight: 0.35,
  };
}

/**
 * Computes natural local head yaw & pitch to focus on the nearest character entering this character's view.
 */
export function computeAutoHeadFocus(params: {
  selfId: string;
  selfX: number;
  selfY: number;
  selfZ: number;
  selfYaw: number;
  selfEyeHeight: number;
  actors: StrollActorSample[];
  radius?: number;
}): HeadFocusResult {
  const radius = params.radius ?? 13.5;
  const selfEyeY = params.selfY + params.selfEyeHeight;
  let best: StrollActorSample | null = null;
  let bestScore = Infinity;
  let bestYaw = 0;
  let bestPitch = 0;
  let bestDist = Infinity;

  for (let i = 0; i < params.actors.length; i++) {
    const a = params.actors[i];
    if (a.id === params.selfId) continue;
    const dx = a.x - params.selfX;
    const dz = a.z - params.selfZ;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > radius || horizDist < 0.25) continue;

    const worldYaw = Math.atan2(dx, dz);
    const localYaw = normalizeAngle(worldYaw - params.selfYaw);
    // Front vision cone (~88 deg each side), or peripheral awareness if very close (< 4.2m)
    const maxCone = horizDist < 4.2 ? 2.05 : 1.54;
    if (Math.abs(localYaw) > maxCone) continue;

    const score = horizDist + Math.abs(localYaw) * 1.4 - (a.isHero ? 1.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = a;
      bestDist = horizDist;
      bestYaw = THREE.MathUtils.clamp(localYaw, -1.06, 1.06);
      const dy = a.y + a.eyeHeight - selfEyeY;
      // In ProceduralRigController, negative X pitch tilts head UP and positive tilts DOWN
      bestPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(0.6, horizDist)), -0.44, 0.46);
    }
  }

  if (!best) {
    return { yaw: 0, pitch: 0, weight: 0, targetId: null, dist: Infinity };
  }

  const distFade = THREE.MathUtils.clamp((radius - bestDist) / 2.6, 0.35, 1.0);
  return {
    yaw: bestYaw,
    pitch: bestPitch,
    weight: distFade,
    targetId: best.id,
    dist: bestDist,
  };
}
