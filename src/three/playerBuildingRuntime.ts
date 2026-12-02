import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  BuildingMaterialId,
  BuildingStylePackId,
  BuilderHudSnapshot,
  CottageInteractAction,
  CottagePieceCategory,
  CottagePieceId,
  CottageResourceCost,
  PlayerBuildingConfig,
  PlayerBuiltPiece,
  PlayerCottageCluster,
  PlayerVillageSaveData,
  SeasonId,
} from '../types/maker';
import {
  COTTAGE_PIECES,
  COTTAGE_PIECE_BY_ID,
  COTTAGE_WOODLAND_NAMES,
  RESOURCE_DISPLAY_NAMES,
  STYLE_PACK_BY_ID,
  WOODLAND_VILLAGER_PROFILES,
  getDefaultMaterialForPieceInPack,
} from '../data/cottageBuildingCatalog';
import {
  buildCottagePieceMesh,
  getSharedVertexColorMaterialFor,
  hashPieceSeed,
  resolvePlayerPiecesCollision,
  samplePlayerPieceSurfaceY,
  updatePooledCottageGlowMaterials,
} from './cottageBuilderMeshes';
import { applyDoorOpenAnimation, type DoorAnimationControl } from './buildingBlocks';
import { buildMiniVillagerFigure } from './procedural/rpgBuildings';
import { AudioEngine } from '../utils/audio';

const STORAGE_KEY = 'maker.playerBuilds.v1';

// Module-scoped zero-GC scratch objects
const _raycaster = new THREE.Raycaster();
const _ndcVec = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _tmpBox = new THREE.Box3();

export interface InteractivePieceTarget {
  id: string;
  pieceId: CottagePieceId;
  label: string;
  action: CottageInteractAction;
  promptText: string;
  isOpen?: boolean;
  targetX: number;
  targetY: number;
  targetZ: number;
  facingYaw: number;
}

interface PlacedEntry {
  piece: PlayerBuiltPiece;
  mesh: THREE.Group;
  proxy: THREE.Mesh;
  baseY: number;
  settleT: number; // 0 -> 1 elastic settle
  roofFade: number; // 0 opaque -> 1 faded
  glowMeshes: THREE.Mesh[];
  lanternLocalOffsets: THREE.Vector3[];
  hearthFireGroup: THREE.Group | null;
  spinningWaterwheel: THREE.Object3D | null;
  bellowsPivot: THREE.Object3D | null;
  fountainStream: THREE.Object3D | null;
  swayNodes: THREE.Object3D[];
  chimneyWorldPos: THREE.Vector3 | null;
}

interface DustPuff {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  active: boolean;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  active: boolean;
  startScale: number;
}

interface VillageResident {
  clusterId: string;
  name: string;
  role: string;
  greetings: string[];
  greetingIndex: number;
  root: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  torso: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  waypoints: [number, number][];
  waypointIdx: number;
  pauseTimer: number;
  walkPhase: number;
  waveFactor: number;
}

export interface PlayerBuildingCallbacks {
  sampleGroundY: (x: number, z: number) => number;
  canAfford: (costs: CottageResourceCost[]) => { ok: boolean; missingText: string | null };
  spendResources: (costs: CottageResourceCost[]) => boolean;
  refundResources: (costs: CottageResourceCost[]) => void;
  onHudChange: (snapshot: BuilderHudSnapshot, clusters: PlayerCottageCluster[]) => void;
  onCottageCompleted?: (cluster: PlayerCottageCluster) => void;
  onToast?: (message: string) => void;
}

type RoofHandleKind = 'widthPos' | 'widthNeg' | 'lengthPos' | 'lengthNeg' | 'heightPos';
type MoveHandleKind = 'moveX' | 'moveY' | 'moveZ' | 'moveXZ' | 'rotateY';

type UndoEntry =
  | { type: 'place'; piece: PlayerBuiltPiece }
  | { type: 'remove'; piece: PlayerBuiltPiece }
  | { type: 'modify'; piece: PlayerBuiltPiece };

interface RoofMetrics {
  kind: 'pitched' | 'conical';
  width: number;
  length: number;
  height: number;
  halfSpan?: number;
  radius?: number;
  eaveY: number;
  peakY: number;
}

interface GhostTransform {
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  slopeRad: number;
  valid: boolean;
  status: 'valid' | 'blocked' | 'insufficient';
  reason: string | null;
  snappedLabel: string | null;
  isUpperStory?: boolean;
  attachedToRoofId?: string;
  attachedToTurretId?: string;
  roofAttachAnchor?: PlayerBuiltPiece['roofAttachAnchor'];
  inheritedMaterial?: BuildingMaterialId;
  customDimensions?: { width: number; length: number; height: number };
  roofWingMaterial?: BuildingMaterialId;
  roofDropDepth?: number;
  hasFlowerBox?: boolean;
}

interface CopiedPieceTemplate {
  pieceId: CottagePieceId;
  material: BuildingMaterialId;
  stylePackId: BuildingStylePackId;
  rotationDeg: number;
  variantSeed: number;
  scale: number;
  hasFlowerBox?: boolean;
  customDimensions?: { width: number; length: number; height: number };
  roofWingMaterial?: BuildingMaterialId;
  roofDropDepth?: number;
  label: string;
}

function disposeObject3D(obj: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.isSharedPooledGeometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => {
          if (!m.userData?.isSharedPooledMaterial) materials.add(m);
        });
      } else if (!mesh.material.userData?.isSharedPooledMaterial) {
        materials.add(mesh.material);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

function loadSavedVillage(storageSubKey: string): PlayerVillageSaveData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, PlayerVillageSaveData>;
    return map[storageSubKey] ?? null;
  } catch {
    return null;
  }
}

function persistSavedVillage(storageSubKey: string, data: PlayerVillageSaveData): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, PlayerVillageSaveData>) : {};
    map[storageSubKey] = data;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

export class PlayerBuildingRuntime {
  private scene: THREE.Scene;
  private rootGroup: THREE.Group;
  private piecesGroup: THREE.Group;
  private staticBatchGroup: THREE.Group;
  private proxyGroup: THREE.Group;
  private residentsGroup: THREE.Group;
  private fxGroup: THREE.Group;

  private projectId: string;
  private levelId: string;
  private storageSubKey: string;
  private config: PlayerBuildingConfig;
  private cb: PlayerBuildingCallbacks;

  private entries = new Map<string, PlacedEntry>();
  private proxyMeshes: THREE.Mesh[] = [];
  private openedDoors = new Set<string>();
  private clusters: PlayerCottageCluster[] = [];
  private cottageNames: Record<string, string> = {};
  private celebratedClusterKeys = new Set<string>();
  private residents = new Map<string, VillageResident>();

  // Performance batching & cached runtime index arrays (eliminates per-frame GC & full-village scans)
  private staticBatchDirty = true;
  private lastBatchedEditKey = '';
  private hiddenBatchedMeshes: THREE.Object3D[] = [];
  private indexCachesDirty = true;
  private solidPiecesCache: PlayerBuiltPiece[] = [];
  private walkablePiecesCache: PlayerBuiltPiece[] = [];
  private settlingEntriesCache: PlacedEntry[] = [];
  private doorEntriesCache: PlacedEntry[] = [];
  private customGlowEntriesCache: PlacedEntry[] = [];
  private hearthEntriesCache: PlacedEntry[] = [];
  private mechanicalEntriesCache: PlacedEntry[] = [];
  private lanternEntriesCache: PlacedEntry[] = [];
  private swayEntriesCache: PlacedEntry[] = [];
  private chimneyEntriesCache: PlacedEntry[] = [];
  private interactiveEntriesCache: PlacedEntry[] = [];

  // Builder state
  private active = false;
  private birdEye = false;
  private detachedCam = true;
  private navigateMode = false;
  private removeMode = false;
  private copyMode = false;
  private resizeMode = false;
  private moveMode = false;
  private freePlace = false;
  private selectedCategory: CottagePieceCategory = 'structure';
  private selectedPieceId: CottagePieceId = 'cottageFoundation';
  private selectedMaterial: BuildingMaterialId = 'mossyFieldstone';
  private stylePackId: BuildingStylePackId = 'woodlandCottage';
  private rotationDeg = 0;
  private elevationStep = 0;
  private variantSeed = 1;
  private undoStack: UndoEntry[] = [];

  // Copy & Paste clipboard + pasted brush overrides
  private clipboard: CopiedPieceTemplate | null = null;
  private hoveredCopyId: string | null = null;
  private activeCustomDimensions?: { width: number; length: number; height: number };
  private activeRoofWingMaterial?: BuildingMaterialId;
  private activeHasFlowerBox?: boolean;

  // Roof interactive 3D resize handles & drag state
  private selectedRoofId: string | null = null;
  private resizeHandlesGroup: THREE.Group;
  private handleVisualMeshes = new Map<RoofHandleKind, THREE.Mesh>();
  private handlePickMeshes: THREE.Mesh[] = [];
  private resizeOutline: THREE.LineSegments;
  private handleMatDefault: THREE.MeshStandardMaterial;
  private handleMatHover: THREE.MeshStandardMaterial;
  private handleMatActive: THREE.MeshStandardMaterial;
  private hoveredHandleKind: RoofHandleKind | null = null;
  private activeDragHandle: RoofHandleKind | null = null;
  private dragStartDims = { width: 2.35, length: 2.24, height: 1.48 };
  private dragStartPos: [number, number, number] = [0, 0, 0];
  private dragStartWorldPt = new THREE.Vector3();
  private dragPlane = new THREE.Plane();
  private dragLastRebuildAt = 0;
  private dragStartSnapshot: PlayerBuiltPiece | null = null;

  // Interactive 3D Move Gizmo (X / Y / Z axes + XZ free horizontal handle, X-ray visible through objects)
  private selectedMoveId: string | null = null;
  private moveGizmoGroup: THREE.Group;
  private moveOutline: THREE.LineSegments;
  private moveAxisMeshes = new Map<MoveHandleKind, THREE.Mesh[]>();
  private movePickMeshes: THREE.Mesh[] = [];
  private moveAxisMatDefault = new Map<MoveHandleKind, THREE.MeshBasicMaterial>();
  private moveAxisMatHover = new Map<MoveHandleKind, THREE.MeshBasicMaterial>();
  private hoveredMoveHandle: MoveHandleKind | null = null;
  private activeMoveHandle: MoveHandleKind | null = null;
  private moveDragAxisDir = new THREE.Vector3();
  private moveDragAnchorWorld = new THREE.Vector3();
  private moveDragStartT = 0;
  private moveDragStartYaw = 0;
  private moveDragStartAngle = 0;
  private moveDragOriginPos: [number, number, number] = [0, 0, 0];
  private moveDragSnapshot: PlayerBuiltPiece | null = null;

  // Keyboard precision block-nudge state (directional keys move piece while hero stays stationary)
  private manualNudgeActive = false;
  private manualPos = new THREE.Vector3();

  // Ghost & highlight visuals
  private ghostGroup: THREE.Group | null = null;
  private ghostSignature = '';
  private ghostMatValid: THREE.MeshStandardMaterial;
  private ghostMatInvalid: THREE.MeshStandardMaterial;
  private alignRing: THREE.Mesh;
  private removeOutline: THREE.LineSegments;
  private copyOutline: THREE.LineSegments;
  private hoveredRemoveId: string | null = null;
  private ghostTransform: GhostTransform = {
    x: 0,
    y: 0,
    z: 0,
    rotationDeg: 0,
    slopeRad: 0,
    valid: true,
    status: 'valid',
    reason: null,
    snappedLabel: null,
  };

  // Roof auto-fade state
  private insideClusterId: string | null = null;
  private insideCottageName: string | null = null;

  // Detached Build Camera & Bird's-Eye orbit/pan/zoom state
  public buildCamTarget = new THREE.Vector3();
  public buildCamYaw = 0.65;
  public buildCamPitch = 0.52;
  public buildCamDistance = 12.5;
  public buildCamHeightOffset = 1.15;
  public birdEyeTargetX = 0;
  public birdEyeTargetZ = 0;
  public birdEyeYaw = 0.65;
  public birdEyeDistance = 18;
  public birdEyePitch = 0.92;

  // Pooled dust & chimney smoke
  private dustPool: DustPuff[] = [];
  private smokePool: SmokePuff[] = [];
  private smokeEmitAccum = 0;
  private sharedDustGeo: THREE.BufferGeometry;
  private sharedSmokeGeo: THREE.BufferGeometry;
  private sharedProxyMat: THREE.MeshBasicMaterial;
  // Pooled dynamic lights for dusk/night lanterns & seasonal hearths
  private lampLightPool: THREE.PointLight[] = [];
  private hearthLightPool: THREE.PointLight[] = [];
  private _lampCandidates: { x: number; y: number; z: number; distSq: number }[] = [];
  private _hearthCandidates: { x: number; y: number; z: number; distSq: number }[] = [];
  private _lightScanAccum = 99;
  private _lightScanHeroX = NaN;
  private _lightScanHeroZ = NaN;

  // 2D Spatial Hash Grids (8m cells) for O(1) collision & Foot-IK walkable surface queries
  private readonly spatialCellSize = 8;
  private solidSpatialGrid = new Map<number, PlayerBuiltPiece[]>();
  private walkableSpatialGrid = new Map<number, PlayerBuiltPiece[]>();

  // Cached screen pointer NDC & camera
  private lastNdcX = 0;
  private lastNdcY = 0;
  private hasPointerAim = false;
  private lastCamera: THREE.Camera | null = null;

  constructor(options: {
    scene: THREE.Scene;
    projectId: string;
    levelId: string;
    config: PlayerBuildingConfig;
    initialPromotedPieces?: PlayerBuiltPiece[];
    callbacks: PlayerBuildingCallbacks;
  }) {
    this.scene = options.scene;
    this.projectId = options.projectId;
    this.levelId = options.levelId;
    this.storageSubKey = `${options.projectId}::${options.levelId}`;
    this.config = { ...options.config };
    this.stylePackId = options.config.defaultStylePack ?? 'woodlandCottage';
    this.selectedMaterial = getDefaultMaterialForPieceInPack(this.selectedPieceId, this.stylePackId);
    this.cb = options.callbacks;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'PlayerVillageRoot';
    this.piecesGroup = new THREE.Group();
    this.piecesGroup.name = 'PlayerVillageDynamicPieces';
    this.staticBatchGroup = new THREE.Group();
    this.staticBatchGroup.name = 'PlayerVillageStaticBatch';
    this.proxyGroup = new THREE.Group();
    this.proxyGroup.name = 'PlayerVillageBuildProxies';
    this.proxyGroup.visible = false;
    this.residentsGroup = new THREE.Group();
    this.residentsGroup.name = 'PlayerVillageResidents';
    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'PlayerVillageFX';
    this.rootGroup.add(
      this.piecesGroup,
      this.staticBatchGroup,
      this.proxyGroup,
      this.residentsGroup,
      this.fxGroup
    );
    this.scene.add(this.rootGroup);

    this.ghostMatValid = new THREE.MeshStandardMaterial({
      color: '#E8A849',
      emissive: '#B8741E',
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      roughness: 0.55,
    });
    this.ghostMatValid.userData.isSharedPooledMaterial = true;
    this.ghostMatInvalid = new THREE.MeshStandardMaterial({
      color: '#E05A47',
      emissive: '#8C2719',
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      roughness: 0.55,
    });
    this.ghostMatInvalid.userData.isSharedPooledMaterial = true;

    const ringGeo = new THREE.RingGeometry(0.95, 1.12, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.alignRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: '#F2B857',
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.alignRing.visible = false;
    this.rootGroup.add(this.alignRing);

    const outlineGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.removeOutline = new THREE.LineSegments(
      outlineGeo,
      new THREE.LineBasicMaterial({ color: '#FF6B57', transparent: true, opacity: 0.95 })
    );
    this.removeOutline.visible = false;
    this.rootGroup.add(this.removeOutline);

    this.copyOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: '#4FD1C5', transparent: true, opacity: 0.95 })
    );
    this.copyOutline.visible = false;
    this.rootGroup.add(this.copyOutline);

    // 3D Roof Drag-to-Resize Gizmos (5 glowing golden handles + roof wireframe outline, X-ray visible through objects)
    this.resizeHandlesGroup = new THREE.Group();
    this.resizeHandlesGroup.visible = false;
    this.resizeHandlesGroup.renderOrder = 998;
    this.rootGroup.add(this.resizeHandlesGroup);

    this.handleMatDefault = new THREE.MeshStandardMaterial({
      color: '#F2B857',
      emissive: '#B87216',
      emissiveIntensity: 0.72,
      roughness: 0.32,
      metalness: 0.15,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
    });
    this.handleMatHover = new THREE.MeshStandardMaterial({
      color: '#FFE299',
      emissive: '#E09F3E',
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      depthWrite: false,
    });
    this.handleMatActive = new THREE.MeshStandardMaterial({
      color: '#FFF6D6',
      emissive: '#F5B841',
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.25,
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      depthWrite: false,
    });

    const resizeOutlineGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.resizeOutline = new THREE.LineSegments(
      resizeOutlineGeo,
      new THREE.LineBasicMaterial({
        color: '#F2B857',
        transparent: true,
        opacity: 0.78,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.resizeOutline.renderOrder = 998;
    this.resizeHandlesGroup.add(this.resizeOutline);

    const handleKinds: RoofHandleKind[] = ['widthPos', 'widthNeg', 'lengthPos', 'lengthNeg', 'heightPos'];
    const handlePickMat = new THREE.MeshBasicMaterial({ visible: false });
    const pickSphereGeo = new THREE.SphereGeometry(0.44, 8, 8);
    for (const kind of handleKinds) {
      const visGeo =
        kind === 'heightPos'
          ? new THREE.OctahedronGeometry(0.24, 0)
          : new THREE.BoxGeometry(0.32, 0.24, 0.32);
      const vis = new THREE.Mesh(visGeo, this.handleMatDefault);
      vis.renderOrder = 1000;
      vis.userData.roofHandleKind = kind;
      this.resizeHandlesGroup.add(vis);
      this.handleVisualMeshes.set(kind, vis);

      const pick = new THREE.Mesh(pickSphereGeo, handlePickMat);
      pick.userData.roofHandleKind = kind;
      this.resizeHandlesGroup.add(pick);
      this.handlePickMeshes.push(pick);
    }

    // 3D X-Ray Move Gizmo (Red X, Green Y, Blue Z arrows + Gold XZ center diamond, visible through any object)
    this.moveGizmoGroup = new THREE.Group();
    this.moveGizmoGroup.visible = false;
    this.moveGizmoGroup.renderOrder = 998;
    this.rootGroup.add(this.moveGizmoGroup);

    this.moveOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({
        color: '#4FD1C5',
        transparent: true,
        opacity: 0.78,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.moveOutline.renderOrder = 998;
    this.moveGizmoGroup.add(this.moveOutline);

    const axisConfigs: { kind: MoveHandleKind; color: string; hoverColor: string }[] = [
      { kind: 'moveX', color: '#F25F5C', hoverColor: '#FF9A98' },
      { kind: 'moveY', color: '#68D968', hoverColor: '#B2F5B2' },
      { kind: 'moveZ', color: '#56A3FF', hoverColor: '#A6D0FF' },
      { kind: 'moveXZ', color: '#F2B857', hoverColor: '#FFF0C2' },
      { kind: 'rotateY', color: '#C78BFF', hoverColor: '#EAD4FF' },
    ];
    const shaftGeo = new THREE.CylinderGeometry(0.052, 0.052, 1.32, 10);
    const coneGeo = new THREE.ConeGeometry(0.145, 0.36, 12);
    const axisPickGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.85, 8);
    const centerOrbGeo = new THREE.OctahedronGeometry(0.26, 0);
    const centerRingGeo = new THREE.RingGeometry(0.32, 0.4, 24);
    centerRingGeo.rotateX(-Math.PI / 2);
    const centerPickGeo = new THREE.SphereGeometry(0.42, 8, 8);
    const rotArcGeo = new THREE.TorusGeometry(1.42, 0.048, 10, 28, Math.PI * 0.8);
    const rotPickGeo = new THREE.TorusGeometry(1.42, 0.25, 8, 20, Math.PI * 0.8);

    for (const cfg of axisConfigs) {
      const baseMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.94,
        depthTest: false,
        depthWrite: false,
      });
      const hoverMat = new THREE.MeshBasicMaterial({
        color: cfg.hoverColor,
        transparent: true,
        opacity: 1.0,
        depthTest: false,
        depthWrite: false,
      });
      this.moveAxisMatDefault.set(cfg.kind, baseMat);
      this.moveAxisMatHover.set(cfg.kind, hoverMat);

      if (cfg.kind === 'moveXZ') {
        const orb = new THREE.Mesh(centerOrbGeo, baseMat);
        orb.renderOrder = 1003;
        const ring = new THREE.Mesh(
          centerRingGeo,
          new THREE.MeshBasicMaterial({
            color: cfg.color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            depthTest: false,
            depthWrite: false,
          })
        );
        ring.renderOrder = 1001;
        this.moveGizmoGroup.add(orb, ring);
        this.moveAxisMeshes.set(cfg.kind, [orb, ring]);

        const pick = new THREE.Mesh(centerPickGeo, handlePickMat);
        pick.userData.moveHandleKind = cfg.kind;
        this.moveGizmoGroup.add(pick);
        this.movePickMeshes.push(pick);
      } else if (cfg.kind === 'rotateY') {
        const rotHolder = new THREE.Group();
        const arcMesh = new THREE.Mesh(rotArcGeo, baseMat);
        arcMesh.rotation.set(Math.PI / 2, 0, Math.PI * 0.85);
        arcMesh.renderOrder = 1002;
        const pick = new THREE.Mesh(rotPickGeo, handlePickMat);
        pick.rotation.set(Math.PI / 2, 0, Math.PI * 0.85);
        pick.userData.moveHandleKind = cfg.kind;

        rotHolder.add(arcMesh, pick);
        this.moveGizmoGroup.add(rotHolder);
        this.moveAxisMeshes.set(cfg.kind, [arcMesh]);
        this.movePickMeshes.push(pick);
      } else {
        const axisHolder = new THREE.Group();
        const shaft = new THREE.Mesh(shaftGeo, baseMat);
        shaft.position.y = 0.72;
        shaft.renderOrder = 1002;
        const tip = new THREE.Mesh(coneGeo, baseMat);
        tip.position.y = 1.52;
        tip.renderOrder = 1002;
        const pick = new THREE.Mesh(axisPickGeo, handlePickMat);
        pick.position.y = 0.94;
        pick.userData.moveHandleKind = cfg.kind;

        axisHolder.add(shaft, tip, pick);
        if (cfg.kind === 'moveX') {
          axisHolder.rotation.z = -Math.PI / 2;
        } else if (cfg.kind === 'moveZ') {
          axisHolder.rotation.x = Math.PI / 2;
        }
        this.moveGizmoGroup.add(axisHolder);
        this.moveAxisMeshes.set(cfg.kind, [shaft, tip]);
        this.movePickMeshes.push(pick);
      }
    }

    this.sharedProxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedDustGeo = new THREE.DodecahedronGeometry(0.14, 0);
    this.sharedSmokeGeo = new THREE.DodecahedronGeometry(0.22, 1);

    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(
        this.sharedDustGeo,
        new THREE.MeshStandardMaterial({
          color: '#DFD2BC',
          transparent: true,
          opacity: 0.72,
          roughness: 0.95,
          depthWrite: false,
        })
      );
      m.visible = false;
      this.fxGroup.add(m);
      this.dustPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0.5, active: false });
    }

    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(
        this.sharedSmokeGeo,
        new THREE.MeshStandardMaterial({
          color: '#EFEAE2',
          transparent: true,
          opacity: 0.42,
          roughness: 0.96,
          depthWrite: false,
        })
      );
      m.visible = false;
      this.fxGroup.add(m);
      this.smokePool.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 3.4,
        active: false,
        startScale: 0.65,
      });
    }

    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight('#FFB45E', 0, 11.5, 1.6);
      this.fxGroup.add(pl);
      this.lampLightPool.push(pl);
      this._lampCandidates.push({ x: 0, y: 0, z: 0, distSq: Infinity });
    }
    for (let i = 0; i < 3; i++) {
      const hl = new THREE.PointLight('#FF7D2C', 0, 11.5, 1.6);
      this.fxGroup.add(hl);
      this.hearthLightPool.push(hl);
      this._hearthCandidates.push({ x: 0, y: 0, z: 0, distSq: Infinity });
    }

    // Load saved village (or promoted level village if fresh)
    const saved = loadSavedVillage(this.storageSubKey);
    if (saved && Array.isArray(saved.pieces)) {
      this.cottageNames = { ...(saved.cottageNames ?? {}) };
      for (const p of saved.pieces) {
        if (COTTAGE_PIECE_BY_ID[p.pieceId]) {
          this.spawnPieceEntry(p, false);
        }
      }
      // One-time merge for newly introduced Riverhaven village template pieces on pre-existing saves
      if (options.initialPromotedPieces && options.initialPromotedPieces.length > 0) {
        const rhvSyncKey = `maker.rhvMerged.v1::${this.storageSubKey}`;
        let alreadySynced = false;
        try {
          alreadySynced = localStorage.getItem(rhvSyncKey) === '1';
        } catch {
          alreadySynced = false;
        }
        const hasRhv = saved.pieces.some((p) => p.id.startsWith('rhv_'));
        if (!alreadySynced && !hasRhv) {
          let mergedAny = false;
          for (const p of options.initialPromotedPieces) {
            if (!p.id.startsWith('rhv_') || !COTTAGE_PIECE_BY_ID[p.pieceId]) continue;
            const overlapsExisting = saved.pieces.some(
              (ep) =>
                Math.hypot(ep.worldPos[0] - p.worldPos[0], ep.worldPos[2] - p.worldPos[2]) < 2.2
            );
            if (!overlapsExisting) {
              this.spawnPieceEntry({ ...p }, false);
              mergedAny = true;
            }
          }
          try {
            localStorage.setItem(rhvSyncKey, '1');
          } catch {
            // ignore storage quota
          }
          if (mergedAny) {
            this.saveAll();
          }
        }
      }
    } else if (options.initialPromotedPieces && options.initialPromotedPieces.length > 0) {
      for (const p of options.initialPromotedPieces) {
        if (COTTAGE_PIECE_BY_ID[p.pieceId]) {
          this.spawnPieceEntry({ ...p }, false);
        }
      }
    }

    this.recomputeClusters(false);
    this.rebuildIndexCaches();
    this.rebuildStaticBatch();
    this.emitHud();
  }

  public isActive(): boolean {
    return this.active;
  }

  public isBirdEye(): boolean {
    return this.active && this.birdEye;
  }

  public isCameraDetached(): boolean {
    return this.active && (this.detachedCam || this.birdEye);
  }

  public isNavigateMode(): boolean {
    return this.active && this.navigateMode;
  }

  public getPieces(): PlayerBuiltPiece[] {
    const out: PlayerBuiltPiece[] = [];
    this.entries.forEach((e) => out.push({ ...e.piece }));
    return out;
  }

  public getClusters(): PlayerCottageCluster[] {
    return this.clusters;
  }

  public setActive(
    nextActive: boolean,
    heroX?: number,
    heroZ?: number,
    heroYaw?: number,
    heroY?: number
  ): void {
    if (this.active === nextActive) return;
    this.active = nextActive;
    this.proxyGroup.visible = nextActive;
    if (!nextActive) {
      this.birdEye = false;
      this.navigateMode = false;
      this.removeMode = false;
      this.copyMode = false;
      this.resizeMode = false;
      this.moveMode = false;
      this.selectedRoofId = null;
      this.selectedMoveId = null;
      this.hoveredHandleKind = null;
      this.activeDragHandle = null;
      this.hoveredMoveHandle = null;
      this.activeMoveHandle = null;
      this.hoveredRemoveId = null;
      this.hoveredCopyId = null;
      this.manualNudgeActive = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      this.removeOutline.visible = false;
      this.copyOutline.visible = false;
      this.resizeHandlesGroup.visible = false;
      this.moveGizmoGroup.visible = false;
    } else {
      // Auto-detach camera around the main structure when Build Mode engages!
      this.detachedCam = true;
      this.navigateMode = false;
      this.copyMode = false;
      this.hoveredCopyId = null;
      this.copyOutline.visible = false;
      this.focusStructure(heroX, heroY, heroZ, heroYaw);
      this.ensureGhostMesh();
      this.updateResizeHandles();
      this.updateMoveGizmo();
    }
    this.emitHud();
  }

  public toggleActive(heroX: number, heroZ: number, heroYaw: number, heroY?: number): boolean {
    this.setActive(!this.active, heroX, heroZ, heroYaw, heroY);
    return this.active;
  }

  public focusStructure(heroX?: number, heroY?: number, heroZ?: number, camYaw?: number): void {
    let targetX = heroX ?? 0;
    let targetZ = heroZ ?? 0;
    let targetY = heroY ?? this.cb.sampleGroundY(targetX, targetZ);
    let targetDist = 11.5;

    // Prioritize nearest or largest cottage cluster if structures exist
    if (this.clusters.length > 0) {
      let bestCluster = this.clusters[0];
      let bestScore = Infinity;
      for (const c of this.clusters) {
        const dHero =
          heroX !== undefined && heroZ !== undefined
            ? Math.hypot(c.centerX - heroX, c.centerZ - heroZ)
            : 0;
        const score = dHero - (c.isComplete ? 6 : 0) - c.pieceIds.length * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestCluster = c;
        }
      }
      targetX = bestCluster.centerX;
      targetZ = bestCluster.centerZ;
      const spanX = Math.max(2.5, bestCluster.maxX - bestCluster.minX);
      const spanZ = Math.max(2.5, bestCluster.maxZ - bestCluster.minZ);
      const rad = Math.hypot(spanX, spanZ) * 0.5;
      targetY = bestCluster.floorY + 1.25;
      targetDist = THREE.MathUtils.clamp(rad * 2.0 + 5.8, 9.5, 24.0);
    } else if (this.entries.size > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      this.entries.forEach((e) => {
        const [wx, wy, wz] = e.piece.worldPos;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy;
        if (wy > maxY) maxY = wy;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      });
      targetX = (minX + maxX) * 0.5;
      targetZ = (minZ + maxZ) * 0.5;
      targetY = (minY + maxY) * 0.5 + 0.8;
      const rad = Math.hypot(maxX - minX, maxZ - minZ) * 0.5;
      targetDist = THREE.MathUtils.clamp(rad * 1.9 + 6.0, 9.5, 25.0);
    } else {
      targetY += 1.15;
    }

    const gy = this.cb.sampleGroundY(targetX, targetZ);
    this.buildCamHeightOffset = THREE.MathUtils.clamp(targetY - gy, 0.5, 6.5);
    this.buildCamTarget.set(targetX, gy + this.buildCamHeightOffset, targetZ);
    this.birdEyeTargetX = targetX;
    this.birdEyeTargetZ = targetZ;
    if (camYaw !== undefined) {
      this.buildCamYaw = camYaw;
      this.birdEyeYaw = camYaw;
    }
    this.buildCamPitch = this.birdEye ? 0.92 : 0.52;
    this.buildCamDistance = this.birdEye ? Math.max(16.5, targetDist) : targetDist;
    this.birdEyeDistance = this.buildCamDistance;
  }

  public setDetachedCam(
    nextDetached: boolean,
    heroX?: number,
    heroY?: number,
    heroZ?: number,
    camYaw?: number
  ): void {
    if (!this.active) return;
    if (this.detachedCam === nextDetached) return;
    this.detachedCam = nextDetached;
    if (!nextDetached) {
      this.birdEye = false;
    } else {
      this.focusStructure(heroX, heroY, heroZ, camYaw);
    }
    this.emitHud();
  }

  public toggleDetachedCam(
    heroX?: number,
    heroY?: number,
    heroZ?: number,
    camYaw?: number
  ): boolean {
    this.setDetachedCam(!this.detachedCam, heroX, heroY, heroZ, camYaw);
    return this.detachedCam;
  }

  public setBirdEye(nextBirdEye: boolean, heroX?: number, heroZ?: number, camYaw?: number): void {
    if (!this.active) return;
    if (this.birdEye === nextBirdEye) return;
    this.birdEye = nextBirdEye;
    if (nextBirdEye) {
      this.detachedCam = true;
      if (this.entries.size === 0 && heroX !== undefined && heroZ !== undefined) {
        const gy = this.cb.sampleGroundY(heroX, heroZ);
        this.buildCamTarget.set(heroX, gy + 1.1, heroZ);
        this.birdEyeTargetX = heroX;
        this.birdEyeTargetZ = heroZ;
      }
      if (camYaw !== undefined && this.entries.size === 0) {
        this.buildCamYaw = camYaw;
        this.birdEyeYaw = camYaw;
      }
      this.buildCamPitch = 0.94;
      this.buildCamDistance = Math.max(16.5, this.buildCamDistance);
      this.birdEyeDistance = this.buildCamDistance;
    } else {
      this.buildCamPitch = 0.52;
      this.buildCamDistance = THREE.MathUtils.clamp(this.buildCamDistance, 6.5, 16.0);
    }
    this.emitHud();
  }

  public toggleBirdEye(heroX: number, heroZ: number, camYaw: number): boolean {
    this.setBirdEye(!this.birdEye, heroX, heroZ, camYaw);
    return this.birdEye;
  }

  public setNavigateMode(next: boolean): void {
    this.navigateMode = next;
    if (next) {
      this.detachedCam = true;
      this.removeMode = false;
      this.copyMode = false;
      this.resizeMode = false;
      this.moveMode = false;
      this.selectedRoofId = null;
      this.selectedMoveId = null;
      this.hoveredHandleKind = null;
      this.activeDragHandle = null;
      this.hoveredMoveHandle = null;
      this.activeMoveHandle = null;
      this.hoveredRemoveId = null;
      this.hoveredCopyId = null;
      this.manualNudgeActive = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      this.removeOutline.visible = false;
      this.copyOutline.visible = false;
      this.resizeHandlesGroup.visible = false;
      this.moveGizmoGroup.visible = false;
    } else if (this.active && !this.removeMode && !this.copyMode && !this.resizeMode && !this.moveMode) {
      this.ensureGhostMesh();
    }
    this.emitHud();
  }

  public toggleNavigateMode(): void {
    this.setNavigateMode(!this.navigateMode);
  }

  public setRemoveMode(next: boolean): void {
    this.removeMode = next;
    this.hoveredRemoveId = null;
    this.manualNudgeActive = false;
    if (next) {
      this.navigateMode = false;
      this.resizeMode = false;
      this.moveMode = false;
      this.copyMode = false;
      this.hoveredCopyId = null;
      this.copyOutline.visible = false;
      this.selectedRoofId = null;
      this.selectedMoveId = null;
      this.resizeHandlesGroup.visible = false;
      this.moveGizmoGroup.visible = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
    } else {
      this.removeOutline.visible = false;
      if (this.active && !this.navigateMode && !this.moveMode && !this.resizeMode) this.ensureGhostMesh();
    }
    this.emitHud();
  }

  public toggleRemoveMode(): void {
    this.setRemoveMode(!this.removeMode);
  }

  public setCopyMode(next: boolean): void {
    this.copyMode = next;
    this.hoveredCopyId = null;
    this.manualNudgeActive = false;
    if (next) {
      this.navigateMode = false;
      this.removeMode = false;
      this.resizeMode = false;
      this.moveMode = false;
      this.removeOutline.visible = false;
      this.resizeHandlesGroup.visible = false;
      this.moveGizmoGroup.visible = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
    } else {
      this.copyOutline.visible = false;
      if (this.active && !this.navigateMode && !this.removeMode && !this.resizeMode && !this.moveMode) {
        this.ensureGhostMesh();
      }
    }
    this.emitHud();
  }

  public toggleCopyMode(): void {
    const activeSelId = this.moveMode ? this.selectedMoveId : this.selectedRoofId;
    if (!this.copyMode && activeSelId && this.entries.has(activeSelId)) {
      const sel = this.entries.get(activeSelId)!;
      if (this.copyEntryToClipboard(sel)) {
        this.pasteFromClipboard(false);
        return;
      }
    }
    this.setCopyMode(!this.copyMode);
  }

  private copyEntryToClipboard(entry: PlacedEntry): boolean {
    const def = COTTAGE_PIECE_BY_ID[entry.piece.pieceId];
    if (!def) return false;
    const dims = entry.piece.customDimensions;
    const dimTag = dims
      ? ` (${dims.width.toFixed(1)}×${dims.height.toFixed(1)}m)`
      : '';
    this.clipboard = {
      pieceId: entry.piece.pieceId,
      material: entry.piece.material,
      stylePackId: entry.piece.stylePackId,
      rotationDeg: ((Math.round(entry.piece.rotationDeg) % 360) + 360) % 360,
      variantSeed: entry.piece.variantSeed,
      scale: entry.piece.scale || 1,
      hasFlowerBox: entry.piece.hasFlowerBox,
      customDimensions: dims ? { ...dims } : undefined,
      roofWingMaterial: entry.piece.roofWingMaterial,
      roofDropDepth: entry.piece.roofDropDepth,
      label: `${def.shortLabel}${dimTag}`,
    };
    AudioEngine.playSound('chime');
    this.emitHud();
    return true;
  }

  public copyAtCursor(): boolean {
    if (!this.active) return false;
    // 1. Selected roof/move piece takes priority
    const activeSelId = this.moveMode ? this.selectedMoveId : this.selectedRoofId;
    if (activeSelId && this.entries.has(activeSelId)) {
      const sel = this.entries.get(activeSelId)!;
      if (this.copyEntryToClipboard(sel)) {
        this.cb.onToast?.(`Copied ${this.clipboard!.label} · Ctrl+V or Paste to place`);
        return true;
      }
    }
    // 2. Raycast piece directly under cursor
    let targetId: string | null = this.hoveredCopyId ?? this.hoveredRemoveId;
    if (!targetId && this.lastCamera && this.proxyMeshes.length > 0) {
      _ndcVec.set(
        this.hasPointerAim ? this.lastNdcX : 0,
        this.hasPointerAim ? this.lastNdcY : -0.05
      );
      _raycaster.setFromCamera(_ndcVec, this.lastCamera);
      const hits = _raycaster.intersectObjects(this.proxyMeshes, false);
      if (hits.length > 0) {
        targetId = (hits[0].object.userData.playerBuiltPieceId as string | undefined) ?? null;
      }
    }
    const entry = targetId ? this.entries.get(targetId) : undefined;
    if (entry && this.copyEntryToClipboard(entry)) {
      this.cb.onToast?.(`Copied ${this.clipboard!.label} · Ctrl+V or Paste to place`);
      return true;
    }
    // Fallback: toggle Copy-Pick eyedropper mode so user can click any piece
    this.setCopyMode(true);
    this.cb.onToast?.('Point & click any placed piece to copy it');
    return false;
  }

  public pasteFromClipboard(stampIfReady = false): boolean {
    if (!this.active) return false;
    if (!this.clipboard) {
      this.cb.onToast?.('Copy a piece first (Ctrl+C or Copy button)');
      return false;
    }
    const clip = this.clipboard;
    const alreadyHoldingCopy =
      !this.copyMode &&
      !this.removeMode &&
      !this.resizeMode &&
      !this.moveMode &&
      !this.navigateMode &&
      this.selectedPieceId === clip.pieceId &&
      this.selectedMaterial === clip.material &&
      this.rotationDeg === clip.rotationDeg &&
      JSON.stringify(this.activeCustomDimensions ?? null) === JSON.stringify(clip.customDimensions ?? null);

    if (stampIfReady && alreadyHoldingCopy) {
      return this.handlePrimaryClick();
    }

    const def = COTTAGE_PIECE_BY_ID[clip.pieceId];
    if (!def) return false;

    this.selectedPieceId = clip.pieceId;
    this.selectedCategory = def.category;
    this.selectedMaterial = clip.material;
    this.stylePackId = clip.stylePackId;
    this.rotationDeg = clip.rotationDeg;
    this.variantSeed = clip.variantSeed;
    this.activeCustomDimensions = clip.customDimensions ? { ...clip.customDimensions } : undefined;
    this.activeRoofWingMaterial = clip.roofWingMaterial;
    this.activeHasFlowerBox = clip.hasFlowerBox;

    this.navigateMode = false;
    this.copyMode = false;
    this.removeMode = false;
    this.resizeMode = false;
    this.moveMode = false;
    this.selectedRoofId = null;
    this.selectedMoveId = null;
    this.hoveredCopyId = null;
    this.hoveredRemoveId = null;
    this.copyOutline.visible = false;
    this.removeOutline.visible = false;
    this.resizeHandlesGroup.visible = false;
    this.moveGizmoGroup.visible = false;
    this.manualNudgeActive = false;

    this.ensureGhostMesh(true);
    this.emitHud();
    this.cb.onToast?.(`Pasting ${clip.label} — click or press Space to place`);
    return true;
  }

  public setResizeMode(next: boolean): void {
    const prevMoveId = this.selectedMoveId;
    this.resizeMode = next;
    this.hoveredHandleKind = null;
    this.activeDragHandle = null;
    this.manualNudgeActive = false;
    if (next) {
      this.navigateMode = false;
      this.removeMode = false;
      this.copyMode = false;
      this.moveMode = false;
      this.selectedMoveId = null;
      this.hoveredMoveHandle = null;
      this.activeMoveHandle = null;
      this.moveGizmoGroup.visible = false;
      this.hoveredCopyId = null;
      this.removeOutline.visible = false;
      this.copyOutline.visible = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      if (prevMoveId && this.entries.has(prevMoveId)) {
        const mEntry = this.entries.get(prevMoveId)!;
        if (this.isResizableRoof(mEntry.piece.pieceId)) {
          this.selectedRoofId = prevMoveId;
        }
      }
      if (!this.selectedRoofId || !this.entries.has(this.selectedRoofId)) {
        // Auto-select the most recently placed resizable architectural piece so handles appear right away
        let latest: PlacedEntry | null = null;
        this.entries.forEach((e) => {
          if (this.isResizableRoof(e.piece.pieceId)) {
            if (!latest || e.piece.placedAt >= latest.piece.placedAt) latest = e;
          }
        });
        this.selectedRoofId = latest ? (latest as PlacedEntry).piece.id : null;
      }
      this.updateResizeHandles();
    } else {
      this.selectedRoofId = null;
      this.resizeHandlesGroup.visible = false;
      if (this.active && !this.navigateMode && !this.removeMode && !this.copyMode && !this.moveMode) {
        this.ensureGhostMesh();
      }
    }
    this.emitHud();
  }

  public toggleResizeMode(): void {
    this.setResizeMode(!this.resizeMode);
  }

  public clearSelectedRoof(): void {
    this.selectedRoofId = null;
    this.resizeMode = false;
    this.hoveredHandleKind = null;
    this.activeDragHandle = null;
    this.resizeHandlesGroup.visible = false;
    if (this.active && !this.navigateMode && !this.removeMode && !this.copyMode && !this.moveMode) {
      this.ensureGhostMesh();
    }
    this.emitHud();
  }

  public setMoveMode(next: boolean): void {
    const prevRoofId = this.selectedRoofId;
    this.moveMode = next;
    this.hoveredMoveHandle = null;
    this.activeMoveHandle = null;
    this.manualNudgeActive = false;
    if (next) {
      this.navigateMode = false;
      this.removeMode = false;
      this.copyMode = false;
      this.resizeMode = false;
      this.selectedRoofId = null;
      this.hoveredHandleKind = null;
      this.activeDragHandle = null;
      this.resizeHandlesGroup.visible = false;
      this.hoveredCopyId = null;
      this.removeOutline.visible = false;
      this.copyOutline.visible = false;
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      if (prevRoofId && this.entries.has(prevRoofId)) {
        this.selectedMoveId = prevRoofId;
      }
      if (!this.selectedMoveId || !this.entries.has(this.selectedMoveId)) {
        let latest: PlacedEntry | null = null;
        this.entries.forEach((e) => {
          if (!latest || e.piece.placedAt >= latest.piece.placedAt) latest = e;
        });
        this.selectedMoveId = latest ? (latest as PlacedEntry).piece.id : null;
      }
      this.updateMoveGizmo();
    } else {
      this.selectedMoveId = null;
      this.moveGizmoGroup.visible = false;
      if (this.active && !this.navigateMode && !this.removeMode && !this.copyMode && !this.resizeMode) {
        this.ensureGhostMesh();
      }
    }
    this.emitHud();
  }

  public toggleMoveMode(): void {
    this.setMoveMode(!this.moveMode);
  }

  public clearSelectedMove(): void {
    this.selectedMoveId = null;
    this.moveMode = false;
    this.hoveredMoveHandle = null;
    this.activeMoveHandle = null;
    this.moveGizmoGroup.visible = false;
    if (this.active && !this.navigateMode && !this.removeMode && !this.copyMode && !this.resizeMode) {
      this.ensureGhostMesh();
    }
    this.emitHud();
  }

  public isSelectedMoveResizable(): boolean {
    if (!this.selectedMoveId) return false;
    const entry = this.entries.get(this.selectedMoveId);
    return entry ? this.isResizableRoof(entry.piece.pieceId) : false;
  }

  public nudgeSelectedMovePos(patch: Partial<{ x: number; y: number; z: number }>): void {
    if (!this.selectedMoveId) return;
    const entry = this.entries.get(this.selectedMoveId);
    if (!entry) return;
    const snapBefore: PlayerBuiltPiece = {
      ...entry.piece,
      worldPos: [...entry.piece.worldPos],
      customDimensions: entry.piece.customDimensions ? { ...entry.piece.customDimensions } : undefined,
      roofAttachAnchor: entry.piece.roofAttachAnchor ? { ...entry.piece.roofAttachAnchor } : undefined,
    };
    const nextX = patch.x !== undefined ? Number(patch.x.toFixed(3)) : entry.piece.worldPos[0];
    const nextY = patch.y !== undefined ? Number(patch.y.toFixed(3)) : entry.piece.worldPos[1];
    const nextZ = patch.z !== undefined ? Number(patch.z.toFixed(3)) : entry.piece.worldPos[2];
    this.applyMovedPiecePosition(entry, nextX, nextY, nextZ, true);
    this.undoStack.push({ type: 'modify', piece: snapBefore });
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.updateMoveGizmo();
    this.saveAll();
    this.recomputeClusters(false);
    this.emitHud();
  }

  public getEffectiveInteractAction(piece: PlayerBuiltPiece): CottageInteractAction {
    if (piece.interactAction) return piece.interactAction;
    return COTTAGE_PIECE_BY_ID[piece.pieceId]?.interactAction ?? 'none';
  }

  public setPieceInteractAction(pieceId: string, action: CottageInteractAction): void {
    const entry = this.entries.get(pieceId);
    if (!entry) return;
    const snapBefore: PlayerBuiltPiece = {
      ...entry.piece,
      worldPos: [...entry.piece.worldPos],
      customDimensions: entry.piece.customDimensions ? { ...entry.piece.customDimensions } : undefined,
      roofAttachAnchor: entry.piece.roofAttachAnchor ? { ...entry.piece.roofAttachAnchor } : undefined,
    };
    entry.piece.interactAction = action;
    this.indexCachesDirty = true;
    this.undoStack.push({ type: 'modify', piece: snapBefore });
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.saveAll();
    this.emitHud();
  }

  public isDraggingRoofHandle(): boolean {
    return this.activeDragHandle !== null || this.activeMoveHandle !== null;
  }

  public setFreePlace(next: boolean): void {
    this.freePlace = next;
    this.emitHud();
  }

  public toggleFreePlace(): void {
    this.setFreePlace(!this.freePlace);
  }

  public selectCategory(cat: CottagePieceCategory): void {
    this.selectedCategory = cat;
    this.navigateMode = false;
    this.moveMode = false;
    this.selectedMoveId = null;
    this.moveGizmoGroup.visible = false;
    const first = COTTAGE_PIECES.find((p) => p.category === cat);
    if (first && COTTAGE_PIECE_BY_ID[this.selectedPieceId]?.category !== cat) {
      this.selectPiece(first.id);
      return;
    }
    if (this.active && !this.removeMode && !this.copyMode && !this.resizeMode && !this.moveMode) {
      this.ensureGhostMesh();
    }
    this.emitHud();
  }

  public selectPiece(pieceId: CottagePieceId): void {
    const def = COTTAGE_PIECE_BY_ID[pieceId];
    if (!def) return;
    this.selectedPieceId = pieceId;
    this.selectedCategory = def.category;
    this.navigateMode = false;
    this.removeMode = false;
    this.copyMode = false;
    this.resizeMode = false;
    this.moveMode = false;
    this.selectedMoveId = null;
    this.moveGizmoGroup.visible = false;
    this.manualNudgeActive = false;
    this.activeCustomDimensions = undefined;
    this.activeRoofWingMaterial = undefined;
    this.activeHasFlowerBox = undefined;
    this.hoveredCopyId = null;
    this.removeOutline.visible = false;
    this.copyOutline.visible = false;
    // Clear active roof resize handles when switching to walls, yard pieces, or dormers so roof-slope placement is unobstructed
    if (!this.isResizableRoof(pieceId) || this.isRoofAttachmentPiece(pieceId)) {
      this.selectedRoofId = null;
      this.resizeHandlesGroup.visible = false;
    }
    if (def.snapKind !== 'wall' && def.snapKind !== 'roof') {
      this.elevationStep = 0;
    }
    this.selectedMaterial = getDefaultMaterialForPieceInPack(pieceId, this.stylePackId);
    if (!def.allowedMaterials.includes(this.selectedMaterial)) {
      this.selectedMaterial = def.defaultMaterial;
    }
    if (this.active) {
      this.ensureGhostMesh(true);
    }
    this.emitHud();
  }

  public selectMaterial(mat: BuildingMaterialId): void {
    const def = COTTAGE_PIECE_BY_ID[this.selectedPieceId];
    if (!def) return;
    if (!def.allowedMaterials.includes(mat)) return;
    this.selectedMaterial = mat;
    if (this.active) {
      this.ensureGhostMesh(true);
    }
    this.emitHud();
  }

  public selectStylePack(packId: BuildingStylePackId): void {
    if (!STYLE_PACK_BY_ID[packId]) return;
    this.stylePackId = packId;
    this.selectedMaterial = getDefaultMaterialForPieceInPack(this.selectedPieceId, packId);
    if (this.active) {
      this.ensureGhostMesh(true);
    }
    this.emitHud();
  }

  private applyPlacedPieceRotation(entry: PlacedEntry, newRotDeg: number): void {
    entry.piece.rotationDeg = ((Math.round(newRotDeg) % 360) + 360) % 360;
    const yRad = (entry.piece.rotationDeg * Math.PI) / 180;
    entry.mesh.rotation.y = yRad;
    entry.proxy.rotation.y = yRad;
    const dims = entry.piece.customDimensions;
    if (entry.piece.pieceId === 'cottageGable' && dims && dims.length > 0.68) {
      const localMidZ = (0.2 - dims.length) * 0.5;
      entry.proxy.position.x = entry.piece.worldPos[0] + localMidZ * Math.sin(yRad);
      entry.proxy.position.z = entry.piece.worldPos[2] + localMidZ * Math.cos(yRad);
    }
    entry.proxy.updateMatrix();
    if (!entry.mesh.visible) {
      this.staticBatchDirty = true;
    }
    if (entry.piece.pieceId === 'cottageTurret') {
      this.syncAttachedTurretCaps(entry.piece.id);
    } else if (this.isRoofSurfaceHost(entry.piece)) {
      this.syncAttachedRoofAccessories(entry.piece.id);
    }
  }

  public rotateStep(dir: 1 | -1 = 1): void {
    const step = this.freePlace ? 15 : 90;
    const targetId =
      this.moveMode && this.selectedMoveId
        ? this.selectedMoveId
        : this.selectedRoofId && this.entries.has(this.selectedRoofId)
        ? this.selectedRoofId
        : null;
    if (targetId) {
      const entry = this.entries.get(targetId);
      if (entry) {
        const snapBefore: PlayerBuiltPiece = {
          ...entry.piece,
          worldPos: [...entry.piece.worldPos],
          customDimensions: entry.piece.customDimensions ? { ...entry.piece.customDimensions } : undefined,
        };
        this.applyPlacedPieceRotation(entry, entry.piece.rotationDeg + dir * step);
        this.undoStack.push({ type: 'modify', piece: snapBefore });
        if (this.undoStack.length > 40) this.undoStack.shift();
        this.updateMoveGizmo();
        this.updateResizeHandles();
        this.saveAll();
        this.recomputeClusters(false);
        AudioEngine.playSound('step');
        this.emitHud();
        return;
      }
    }
    this.rotationDeg = ((this.rotationDeg + dir * step) % 360 + 360) % 360;
    this.emitHud();
  }

  public cycleVariantSeed(): void {
    this.variantSeed = (this.variantSeed % 12) + 1;
    if (this.active) {
      this.ensureGhostMesh(true);
    }
    this.emitHud();
  }

  private getElevationOffsetMeters(): number {
    const steps = [0, 1.1, 2.15, 3.25, 4.3];
    return steps[this.elevationStep] ?? 0;
  }

  private getStackLevelLabel(): string {
    const labels = ['Auto', '+1.1m Half', 'Story 2', 'Story 2½', 'Story 3'];
    return labels[this.elevationStep] ?? 'Auto';
  }

  public stepElevation(delta: 1 | -1): void {
    this.elevationStep = THREE.MathUtils.clamp(this.elevationStep + delta, 0, 4);
    this.emitHud();
  }

  private isResizableRoof(pieceId: CottagePieceId): boolean {
    return (
      pieceId === 'mossyThatchRoof' ||
      pieceId === 'scallopedSlateRoof' ||
      pieceId === 'cottageGable' ||
      pieceId === 'eyebrowDormer' ||
      pieceId === 'roofGableWindow' ||
      pieceId === 'conicalTurretRoof' ||
      pieceId === 'cottageTurret' ||
      pieceId === 'stoneChimney' ||
      pieceId === 'timberPorchShelter'
    );
  }

  private getResizableBounds(pieceId: CottagePieceId): {
    minW: number;
    maxW: number;
    minL: number;
    maxL: number;
    minH: number;
    maxH: number;
    isRadial: boolean;
    isSquare: boolean;
    isCentered: boolean;
  } {
    switch (pieceId) {
      case 'eyebrowDormer':
        return { minW: 0.75, maxW: 4.2, minL: 0.9, maxL: 5.0, minH: 0.75, maxH: 3.6, isRadial: false, isSquare: false, isCentered: true };
      case 'roofGableWindow':
        return { minW: 0.78, maxW: 4.5, minL: 0.95, maxL: 5.2, minH: 0.8, maxH: 3.8, isRadial: false, isSquare: false, isCentered: true };
      case 'timberPorchShelter':
        return { minW: 1.5, maxW: 6.0, minL: 1.1, maxL: 4.5, minH: 2.1, maxH: 4.6, isRadial: false, isSquare: false, isCentered: true };
      case 'cottageGable':
        return { minW: 1.2, maxW: 14.0, minL: 0.45, maxL: 16.0, minH: 0.65, maxH: 4.8, isRadial: false, isSquare: false, isCentered: false };
      case 'conicalTurretRoof':
        return { minW: 1.08, maxW: 9.5, minL: 1.08, maxL: 9.5, minH: 0.94, maxH: 6.5, isRadial: true, isSquare: false, isCentered: true };
      case 'cottageTurret':
        return { minW: 1.35, maxW: 5.2, minL: 1.35, maxL: 5.2, minH: 0.9, maxH: 7.5, isRadial: true, isSquare: false, isCentered: true };
      case 'stoneChimney':
        return { minW: 0.65, maxW: 2.4, minL: 0.65, maxL: 2.4, minH: 1.3, maxH: 6.5, isRadial: false, isSquare: true, isCentered: true };
      default:
        return { minW: 1.6, maxW: 16.0, minL: 1.6, maxL: 16.0, minH: 0.8, maxH: 5.2, isRadial: false, isSquare: false, isCentered: false };
    }
  }

  private isRoofSurfaceHost(piece: PlayerBuiltPiece): boolean {
    if (
      piece.pieceId === 'mossyThatchRoof' ||
      piece.pieceId === 'scallopedSlateRoof' ||
      piece.pieceId === 'conicalTurretRoof'
    ) {
      return true;
    }
    if (piece.pieceId === 'cottageGable' && (piece.customDimensions?.length ?? 0.52) > 0.65) {
      return true;
    }
    return false;
  }

  private isRoofAttachmentPiece(pieceId: CottagePieceId): boolean {
    return (
      pieceId === 'eyebrowDormer' ||
      pieceId === 'roofGableWindow' ||
      pieceId === 'stoneChimney' ||
      pieceId === 'cottageTurret' ||
      pieceId === 'conicalTurretRoof'
    );
  }

  private getRoofDims(piece: PlayerBuiltPiece): { width: number; length: number; height: number } {
    if (piece.customDimensions) {
      return {
        width: piece.customDimensions.width,
        length: piece.customDimensions.length,
        height: piece.customDimensions.height,
      };
    }
    if (piece.pieceId === 'cottageTurret') {
      const h = piece.attachedToRoofId || (piece.roofDropDepth ?? 0) > 0.05 ? 1.95 : 3.05;
      return { width: 2.3, length: 2.3, height: h };
    }
    if (piece.pieceId === 'stoneChimney') {
      return { width: 0.96, length: 0.96, height: 2.65 };
    }
    if (piece.pieceId === 'conicalTurretRoof') {
      return { width: 2.7, length: 2.7, height: 2.38 };
    }
    if (piece.pieceId === 'cottageGable') {
      return { width: 2.04, length: 0.52, height: 1.48 };
    }
    if (piece.pieceId === 'eyebrowDormer') {
      return { width: 1.35, length: 1.65, height: 1.25 };
    }
    if (piece.pieceId === 'roofGableWindow') {
      return { width: 1.38, length: 1.75, height: 1.38 };
    }
    if (piece.pieceId === 'timberPorchShelter') {
      return { width: 2.25, length: 1.65, height: 2.85 };
    }
    if (piece.pieceId === 'scallopedSlateRoof') {
      return { width: 2.35, length: 2.24, height: 1.52 };
    }
    return { width: 2.35, length: 2.24, height: 1.48 };
  }

  private sampleRoofSurfaceLocalY(roofEntry: PlacedEntry, lx: number, lz: number): number {
    const dims = this.getRoofDims(roofEntry.piece);
    const metrics = roofEntry.mesh.userData.roofMetrics as RoofMetrics | undefined;
    if (metrics?.kind === 'conical' || roofEntry.piece.pieceId === 'conicalTurretRoof') {
      const radius = metrics?.radius ?? dims.width * 0.52;
      const peakY = metrics?.peakY ?? dims.height;
      const t = THREE.MathUtils.clamp(Math.hypot(lx, lz) / Math.max(0.3, radius), 0, 1);
      return peakY * (1 - t) + 0.04;
    }
    const halfSpan = metrics?.halfSpan ?? dims.width * 0.5 + 0.16;
    const peakY = metrics?.peakY ?? dims.height;
    const eaveY = metrics?.eaveY ?? -0.06;
    const v = THREE.MathUtils.clamp(Math.abs(lx) / Math.max(0.3, halfSpan), 0, 1);
    return peakY - v * (peakY - eaveY) - Math.sin(v * Math.PI) * 0.06;
  }

  private computeRoofDropProfile(
    roofEntry: PlacedEntry,
    centerLX: number,
    centerLZ: number,
    footprintRadius: number
  ): { anchorLocalY: number; dropDepth: number } {
    const dims = this.getRoofDims(roofEntry.piece);
    const metrics = roofEntry.mesh.userData.roofMetrics as RoofMetrics | undefined;
    const halfSpan = metrics?.halfSpan ?? dims.width * 0.5 + 0.16;
    const halfLen = dims.length * 0.5;
    const isGableWing = roofEntry.piece.pieceId === 'cottageGable';
    const minZ = isGableWing ? -dims.length : -halfLen;
    const maxZ = isGableWing ? 0.15 : halfLen;
    const maxRad = metrics?.kind === 'conical' ? metrics.radius ?? dims.width * 0.52 : halfSpan;

    let minY = this.sampleRoofSurfaceLocalY(roofEntry, centerLX, centerLZ);
    let maxY = minY;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      let sx = centerLX + Math.cos(ang) * footprintRadius;
      let sz = centerLZ + Math.sin(ang) * footprintRadius;
      if (metrics?.kind === 'conical') {
        const r = Math.hypot(sx, sz);
        if (r > maxRad) {
          sx = (sx / r) * maxRad;
          sz = (sz / r) * maxRad;
        }
      } else {
        sx = THREE.MathUtils.clamp(sx, -halfSpan, halfSpan);
        sz = THREE.MathUtils.clamp(sz, minZ, maxZ);
      }
      const sy = this.sampleRoofSurfaceLocalY(roofEntry, sx, sz);
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }

    const anchorLocalY = maxY - 0.12;
    const dropDepth = THREE.MathUtils.clamp(maxY - minY + 0.48, 0.52, 3.2);
    return {
      anchorLocalY: Number(anchorLocalY.toFixed(3)),
      dropDepth: Number(dropDepth.toFixed(3)),
    };
  }

  private computeCrossGableAutoConnect(
    gableX: number,
    gableY: number,
    gableZ: number,
    gableRotDeg: number,
    gableWidth: number
  ): {
    length: number;
    height: number;
    y: number;
    roofWingMaterial: BuildingMaterialId;
    label: string;
  } | null {
    const gYaw = (gableRotDeg * Math.PI) / 180;
    // Front face points along +Z local; wing projects inward along -Z local
    const inX = -Math.sin(gYaw);
    const inZ = -Math.cos(gYaw);

    let bestScore = Infinity;
    let bestResult: {
      length: number;
      height: number;
      y: number;
      roofWingMaterial: BuildingMaterialId;
      label: string;
    } | null = null;

    this.entries.forEach((roofEntry) => {
      if (
        roofEntry.piece.pieceId !== 'mossyThatchRoof' &&
        roofEntry.piece.pieceId !== 'scallopedSlateRoof'
      ) {
        return;
      }
      const rDims = this.getRoofDims(roofEntry.piece);
      const [rx, ry, rz] = roofEntry.piece.worldPos;
      if (Math.abs(gableY - ry) > 1.75) return;

      const rYaw = (roofEntry.piece.rotationDeg * Math.PI) / 180;
      const rCos = Math.cos(rYaw);
      const rSin = Math.sin(rYaw);

      const relX = gableX - rx;
      const relZ = gableZ - rz;
      const gRx = relX * rCos - relZ * rSin;
      const gRz = relX * rSin + relZ * rCos;

      const inRx = inX * rCos - inZ * rSin;
      const inRz = inX * rSin + inZ * rCos;

      // Case 1: Perpendicular cross-gable pointing inward toward main roof's ridge line (x = 0)
      if (Math.abs(inRx) > 0.55) {
        if (Math.abs(gRz) > rDims.length * 0.5 + gableWidth * 0.65) return;
        const tRidge = -gRx / inRx;
        if (tRidge < 0.35 || tRidge > rDims.width + 4.5) return;
        const reachLen = THREE.MathUtils.clamp(
          Number((tRidge + 0.12).toFixed(2)),
          1.2,
          rDims.width * 0.88 + 3.5
        );
        const peakH = THREE.MathUtils.clamp(
          Number(Math.min(rDims.height - 0.04, Math.max(1.24, gableWidth * 0.58)).toFixed(2)),
          0.9,
          4.6
        );
        const score = Math.abs(gRx) + Math.abs(gRz) * 0.25;
        if (score < bestScore) {
          bestScore = score;
          bestResult = {
            length: reachLen,
            height: peakH,
            y: Math.abs(gableY - ry) <= 1.25 ? ry : gableY,
            roofWingMaterial: roofEntry.piece.material,
            label: 'Cross-gable auto-connected to main roof',
          };
        }
      } else if (Math.abs(inRz) > 0.55) {
        // Case 2: Inline gable pointing into main roof's Z end
        if (Math.abs(gRx) > rDims.width * 0.5 + gableWidth * 0.5) return;
        const tToEnd = (-Math.sign(inRz) * (rDims.length * 0.5) - gRz) / inRz;
        const distIntoMain =
          tToEnd > 0 ? tToEnd + 0.6 : Math.max(0.65, Math.abs(gRz) - rDims.length * 0.5 + 0.65);
        if (distIntoMain > 5.0 || Math.abs(gRz) > rDims.length * 0.5 + 4.2) return;
        const reachLen = THREE.MathUtils.clamp(Number(distIntoMain.toFixed(2)), 0.72, 4.5);
        const peakH = THREE.MathUtils.clamp(Number(rDims.height.toFixed(2)), 0.9, 4.6);
        const score = Math.abs(gRz) + Math.abs(gRx) * 0.25;
        if (score < bestScore) {
          bestScore = score;
          bestResult = {
            length: reachLen,
            height: peakH,
            y: Math.abs(gableY - ry) <= 1.25 ? ry : gableY,
            roofWingMaterial: roofEntry.piece.material,
            label: 'Gable auto-connected to main roof',
          };
        }
      }
    });

    return bestResult;
  }

  private updateResizeHandles(): void {
    if (!this.active || !this.selectedRoofId) {
      this.resizeHandlesGroup.visible = false;
      return;
    }
    const entry = this.entries.get(this.selectedRoofId);
    if (!entry || !this.isResizableRoof(entry.piece.pieceId)) {
      this.selectedRoofId = null;
      this.resizeHandlesGroup.visible = false;
      return;
    }

    const dims = this.getRoofDims(entry.piece);
    const metrics = entry.mesh.userData.roofMetrics as RoofMetrics | undefined;
    const isConical = entry.piece.pieceId === 'conicalTurretRoof';
    const isTurret = entry.piece.pieceId === 'cottageTurret';
    const isChimney = entry.piece.pieceId === 'stoneChimney';
    const isGable = entry.piece.pieceId === 'cottageGable';
    const isDormer = entry.piece.pieceId === 'eyebrowDormer' || entry.piece.pieceId === 'roofGableWindow';
    const isPorch = entry.piece.pieceId === 'timberPorchShelter';
    const isRadial = isConical || isTurret;
    const halfSpan =
      metrics?.halfSpan ??
      (isConical ? dims.width * 0.52 : isTurret ? dims.width * 0.51 : dims.width * 0.5 + 0.14);
    const halfLen = isRadial ? halfSpan : dims.length * 0.5;
    const peakY = metrics?.peakY ?? dims.height;
    const eaveY = metrics?.eaveY ?? 0.0;

    this.resizeHandlesGroup.visible = true;
    this.resizeHandlesGroup.position.set(
      entry.piece.worldPos[0],
      entry.piece.worldPos[1],
      entry.piece.worldPos[2]
    );
    this.resizeHandlesGroup.rotation.y = (entry.piece.rotationDeg * Math.PI) / 180;

    const gableCenterZ = (0.22 - dims.length) * 0.5;
    this.resizeOutline.position.set(0, (peakY + eaveY) * 0.5, isGable ? gableCenterZ : 0);
    this.resizeOutline.scale.set(
      Math.max(0.55, halfSpan * 2),
      Math.max(0.45, peakY - eaveY + 0.12),
      Math.max(0.5, isGable ? dims.length + 0.22 : halfLen * 2)
    );

    const sideHandleY =
      isTurret || isChimney || isDormer
        ? Math.max(0.28, (peakY + eaveY) * 0.48)
        : isPorch
        ? Math.max(0.6, eaveY)
        : isGable
        ? Math.max(0.32, eaveY + 0.35)
        : eaveY + 0.24;

    const handleCoords: Record<RoofHandleKind, [number, number, number, boolean]> = {
      widthPos: [halfSpan + 0.32, sideHandleY, 0, true],
      widthNeg: [-halfSpan - 0.32, sideHandleY, 0, true],
      lengthPos: [
        0,
        isDormer || isPorch ? sideHandleY : (peakY + eaveY) * 0.45,
        isGable ? 0.5 : halfLen + 0.32,
        !isRadial && !isChimney,
      ],
      lengthNeg: [
        0,
        isGable ? peakY + 0.14 : isDormer || isPorch ? sideHandleY : (peakY + eaveY) * 0.45,
        isGable ? -dims.length - 0.28 : -halfLen - 0.32,
        !isRadial && !isChimney,
      ],
      heightPos: [0, peakY + 0.38, isGable && dims.length > 0.7 ? -dims.length * 0.35 : 0, true],
    };

    for (const pick of this.handlePickMeshes) {
      const kind = pick.userData.roofHandleKind as RoofHandleKind;
      const [hx, hy, hz, vis] = handleCoords[kind];
      pick.visible = vis;
      pick.position.set(hx, hy, hz);
      const visMesh = this.handleVisualMeshes.get(kind);
      if (visMesh) {
        visMesh.visible = vis;
        visMesh.position.set(hx, hy, hz);
        const isActive = this.activeDragHandle === kind;
        const isHover = this.hoveredHandleKind === kind;
        visMesh.material = isActive
          ? this.handleMatActive
          : isHover
          ? this.handleMatHover
          : this.handleMatDefault;
        visMesh.renderOrder = isActive ? 1003 : isHover ? 1002 : 1000;
        visMesh.scale.setScalar(isActive ? 1.32 : isHover ? 1.18 : 1.0);
      }
    }
  }

  private updateMoveGizmo(): void {
    if (!this.active || !this.moveMode || !this.selectedMoveId) {
      this.moveGizmoGroup.visible = false;
      return;
    }
    const entry = this.entries.get(this.selectedMoveId);
    if (!entry) {
      this.selectedMoveId = null;
      this.moveGizmoGroup.visible = false;
      return;
    }

    const def = COTTAGE_PIECE_BY_ID[entry.piece.pieceId];
    const dims = entry.piece.customDimensions;
    const isGable = entry.piece.pieceId === 'cottageGable';
    const boxW = Math.max(0.55, dims ? dims.width + 0.12 : def ? def.footprint[0] : 1.2);
    const boxH = Math.max(0.45, dims ? dims.height + 0.1 : def ? def.footprint[1] : 1.2);
    const boxL = Math.max(0.5, dims ? dims.length + 0.12 : def ? def.footprint[2] : 1.2);
    const centerLocalY = boxH * 0.5;
    const centerLocalZ = isGable && dims ? (0.22 - dims.length) * 0.5 : 0;
    const rYaw = (entry.piece.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rYaw);
    const sin = Math.sin(rYaw);
    const gx = entry.piece.worldPos[0] + centerLocalZ * sin;
    const gy = entry.piece.worldPos[1] + centerLocalY;
    const gz = entry.piece.worldPos[2] + centerLocalZ * cos;

    this.moveGizmoGroup.visible = true;
    this.moveGizmoGroup.position.set(gx, gy, gz);
    this.moveGizmoGroup.rotation.y = rYaw;
    this.moveOutline.position.set(0, 0, 0);
    this.moveOutline.scale.set(boxW, boxH, boxL);

    const camDist = this.lastCamera
      ? Math.hypot(
          this.lastCamera.position.x - gx,
          this.lastCamera.position.y - gy,
          this.lastCamera.position.z - gz
        )
      : this.buildCamDistance;
    const gScale = THREE.MathUtils.clamp(camDist * 0.085, 0.9, 1.85);

    this.moveAxisMeshes.forEach((meshes, kind) => {
      const isHighlighted = this.activeMoveHandle === kind || this.hoveredMoveHandle === kind;
      const mat = isHighlighted
        ? this.moveAxisMatHover.get(kind)!
        : this.moveAxisMatDefault.get(kind)!;
      const parentHolder =
        kind === 'moveXZ' ? null : (meshes[0]?.parent as THREE.Group | null);
      if (parentHolder) {
        parentHolder.scale.setScalar(gScale * (isHighlighted ? 1.1 : 1.0));
      }
      for (const m of meshes) {
        if (kind !== 'moveXZ' || m === meshes[0]) {
          m.material = mat;
        }
        if (kind === 'moveXZ') {
          m.scale.setScalar(gScale * (isHighlighted ? 1.2 : 1.0));
        }
        m.renderOrder = isHighlighted ? 1004 : 1002;
      }
    });
    for (const pick of this.movePickMeshes) {
      if (pick.userData.moveHandleKind === 'moveXZ') {
        pick.scale.setScalar(gScale);
      }
    }
  }

  private applyMovedPiecePosition(
    entry: PlacedEntry,
    newX: number,
    newY: number,
    newZ: number,
    updateRoofAttachment: boolean
  ): void {
    entry.piece.worldPos = [
      Number(newX.toFixed(3)),
      Number(newY.toFixed(3)),
      Number(newZ.toFixed(3)),
    ];
    if (updateRoofAttachment && entry.piece.attachedToRoofId) {
      const hostRoof = this.entries.get(entry.piece.attachedToRoofId);
      if (hostRoof && entry.piece.roofAttachAnchor) {
        const [rx, , rz] = hostRoof.piece.worldPos;
        const rYaw = (hostRoof.piece.rotationDeg * Math.PI) / 180;
        const rCos = Math.cos(rYaw);
        const rSin = Math.sin(rYaw);
        const dx = newX - rx;
        const dz = newZ - rz;
        const lx = dx * rCos - dz * rSin;
        const lz = dx * rSin + dz * rCos;
        const rDims = this.getRoofDims(hostRoof.piece);
        const metrics = hostRoof.mesh.userData.roofMetrics as RoofMetrics | undefined;
        const halfSpan = metrics?.halfSpan ?? rDims.width * 0.5 + 0.16;
        const halfLen = rDims.length * 0.5;
        if (metrics?.kind === 'conical' || hostRoof.piece.pieceId === 'conicalTurretRoof') {
          const rad = metrics?.radius ?? rDims.width * 0.52;
          if (Math.hypot(lx, lz) <= rad + 0.8) {
            entry.piece.roofAttachAnchor = {
              side: 1,
              uLength: Math.atan2(lz, lx),
              vSlope: THREE.MathUtils.clamp(Math.hypot(lx, lz) / Math.max(0.3, rad), 0.12, 0.85),
            };
          } else {
            entry.piece.attachedToRoofId = undefined;
            entry.piece.roofAttachAnchor = undefined;
          }
        } else if (Math.abs(lx) <= halfSpan + 0.8 && Math.abs(lz) <= halfLen + 0.8) {
          entry.piece.roofAttachAnchor = {
            side: lx >= 0 ? 1 : -1,
            uLength: THREE.MathUtils.clamp(lz / Math.max(0.4, halfLen), -0.88, 0.88),
            vSlope: THREE.MathUtils.clamp(Math.abs(lx) / Math.max(0.3, halfSpan), 0.04, 0.82),
          };
        } else {
          entry.piece.attachedToRoofId = undefined;
          entry.piece.roofAttachAnchor = undefined;
        }
      }
    }
    entry.mesh.position.set(newX, newY, newZ);
    entry.baseY = newY;
    const def = COTTAGE_PIECE_BY_ID[entry.piece.pieceId];
    const dims = entry.piece.customDimensions;
    const ph = Math.max(0.45, dims ? dims.height + 0.15 : def ? def.footprint[1] : 1.0);
    let pxOff = 0;
    let pzOff = 0;
    if (entry.piece.pieceId === 'cottageGable' && dims && dims.length > 0.68) {
      const localMidZ = (0.2 - dims.length) * 0.5;
      const yRad = (entry.piece.rotationDeg * Math.PI) / 180;
      pxOff = localMidZ * Math.sin(yRad);
      pzOff = localMidZ * Math.cos(yRad);
    }
    entry.proxy.position.set(newX + pxOff, newY + Math.max(0.25, ph * 0.5), newZ + pzOff);
    entry.proxy.updateMatrix();
    if (!entry.mesh.visible) {
      this.staticBatchDirty = true;
    }
    if (entry.chimneyWorldPos && def) {
      const topY = (entry.mesh.userData.chimneyTopLocalY as number | undefined) ?? def.footprint[1] + 0.15;
      entry.chimneyWorldPos.set(newX, newY + topY * (entry.piece.scale || 1), newZ);
    }
    if (entry.piece.pieceId === 'cottageTurret') {
      this.syncAttachedTurretCaps(entry.piece.id);
    } else if (this.isRoofSurfaceHost(entry.piece)) {
      this.syncAttachedRoofAccessories(entry.piece.id);
    }
  }

  private rebuildPieceEntry(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    const piece = entry.piece;
    const def = COTTAGE_PIECE_BY_ID[piece.pieceId];
    if (!def) return;

    this.piecesGroup.remove(entry.mesh);
    disposeObject3D(entry.mesh);

    const mesh = buildCottagePieceMesh(piece);
    mesh.position.set(piece.worldPos[0], piece.worldPos[1], piece.worldPos[2]);
    mesh.rotation.y = (piece.rotationDeg * Math.PI) / 180;
    mesh.scale.setScalar(piece.scale || 1);

    const glowMeshes: THREE.Mesh[] = [];
    const lanternLocalOffsets: THREE.Vector3[] = [];
    const bakedLanterns = mesh.userData.bakedLanternOffsets as THREE.Vector3[] | undefined;
    if (bakedLanterns && bakedLanterns.length > 0) {
      for (let i = 0; i < bakedLanterns.length; i++) {
        lanternLocalOffsets.push(bakedLanterns[i].clone());
      }
    }
    const swayNodes: THREE.Object3D[] = [];
    mesh.traverse((child) => {
      if (child.userData?.cottageGlowMesh && (child as THREE.Mesh).isMesh) {
        glowMeshes.push(child as THREE.Mesh);
      }
      if (!bakedLanterns && child.userData?.isLanternSource) {
        const lPos = new THREE.Vector3();
        let cur: THREE.Object3D | null = child;
        while (cur && cur !== mesh) {
          lPos.add(cur.position);
          cur = cur.parent;
        }
        lanternLocalOffsets.push(lPos);
      }
      if (child.userData?.breezeSway) {
        swayNodes.push(child);
      }
    });
    const hearthFireGroup = (mesh.userData.hearthFireGroup as THREE.Group | undefined) ?? null;
    const spinningWaterwheel = (mesh.userData.spinningWaterwheel as THREE.Object3D | undefined) ?? null;
    const bellowsPivot = (mesh.userData.bellowsPivot as THREE.Object3D | undefined) ?? null;
    const fountainStream = (mesh.userData.fountainStream as THREE.Object3D | undefined) ?? null;

    let chimneyWorldPos: THREE.Vector3 | null = null;
    if (def.hasChimneySmoke || typeof mesh.userData.chimneyTopLocalY === 'number') {
      const topY = (mesh.userData.chimneyTopLocalY as number | undefined) ?? def.footprint[1] + 0.15;
      chimneyWorldPos = new THREE.Vector3(
        piece.worldPos[0],
        piece.worldPos[1] + topY * (piece.scale || 1),
        piece.worldPos[2]
      );
    }

    const dims = piece.customDimensions;
    const pw = Math.max(0.55, dims ? dims.width + 0.35 : def.footprint[0]);
    const ph = Math.max(0.45, dims ? dims.height + 0.15 : def.footprint[1]);
    const pd = Math.max(0.45, dims ? dims.length + 0.25 : def.footprint[2]);
    entry.proxy.geometry.dispose();
    entry.proxy.geometry = new THREE.BoxGeometry(pw, ph, pd);
    let pxOff = 0;
    let pzOff = 0;
    if (piece.pieceId === 'cottageGable' && dims && dims.length > 0.68) {
      const localMidZ = (0.2 - dims.length) * 0.5;
      const yRad = (piece.rotationDeg * Math.PI) / 180;
      pxOff = localMidZ * Math.sin(yRad);
      pzOff = localMidZ * Math.cos(yRad);
    }
    entry.proxy.position.set(
      piece.worldPos[0] + pxOff,
      piece.worldPos[1] + Math.max(0.25, ph * 0.5),
      piece.worldPos[2] + pzOff
    );
    entry.proxy.rotation.y = (piece.rotationDeg * Math.PI) / 180;
    entry.proxy.updateMatrix();

    this.piecesGroup.add(mesh);
    entry.mesh = mesh;
    entry.baseY = piece.worldPos[1];
    entry.roofFade = 0;
    entry.glowMeshes = glowMeshes;
    entry.lanternLocalOffsets = lanternLocalOffsets;
    entry.hearthFireGroup = hearthFireGroup;
    entry.spinningWaterwheel = spinningWaterwheel;
    entry.bellowsPivot = bellowsPivot;
    entry.fountainStream = fountainStream;
    entry.swayNodes = swayNodes;
    entry.chimneyWorldPos = chimneyWorldPos;
    this.indexCachesDirty = true;
    this.staticBatchDirty = true;
  }

  private computeRoofAttachmentWorldPose(
    roofEntry: PlacedEntry,
    pieceId: CottagePieceId,
    anchor: NonNullable<PlayerBuiltPiece['roofAttachAnchor']>,
    fallbackRotDeg: number,
    customWidth?: number
  ): { x: number; y: number; z: number; rotationDeg: number; roofDropDepth: number } {
    const dims = this.getRoofDims(roofEntry.piece);
    const metrics = roofEntry.mesh.userData.roofMetrics as RoofMetrics | undefined;
    const [rx, ry, rz] = roofEntry.piece.worldPos;
    const rYaw = (roofEntry.piece.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rYaw);
    const sin = Math.sin(rYaw);

    const footprintRadius =
      pieceId === 'cottageTurret'
        ? (customWidth ?? 2.3) * 0.52
        : pieceId === 'conicalTurretRoof'
        ? (customWidth ?? 2.7) * 0.44
        : pieceId === 'stoneChimney'
        ? 0.5
        : 0.56;

    if (metrics?.kind === 'conical' || roofEntry.piece.pieceId === 'conicalTurretRoof') {
      const radius = metrics?.radius ?? dims.width * 0.52;
      const v = THREE.MathUtils.clamp(anchor.vSlope, 0.12, 0.85);
      const localAngle = anchor.uLength; // radians stored in uLength for conical roofs
      const radialDist = v * radius + (pieceId === 'stoneChimney' || pieceId === 'cottageTurret' || pieceId === 'conicalTurretRoof' ? 0 : 0.08);
      const lx = Math.cos(localAngle) * radialDist;
      const lz = Math.sin(localAngle) * radialDist;
      const wx = rx + lx * cos + lz * sin;
      const wz = rz - lx * sin + lz * cos;
      const outDirX = lx * cos + lz * sin;
      const outDirZ = -lx * sin + lz * cos;
      const rotDeg =
        pieceId === 'stoneChimney' || pieceId === 'cottageTurret' || pieceId === 'conicalTurretRoof'
          ? fallbackRotDeg
          : ((Math.atan2(outDirX, outDirZ) * 180) / Math.PI + 360) % 360;

      if (pieceId === 'cottageTurret' || pieceId === 'conicalTurretRoof' || pieceId === 'stoneChimney') {
        const prof = this.computeRoofDropProfile(roofEntry, lx, lz, footprintRadius);
        return {
          x: wx,
          y: ry + prof.anchorLocalY,
          z: wz,
          rotationDeg: rotDeg,
          roofDropDepth: prof.dropDepth,
        };
      }
      const surfY = this.sampleRoofSurfaceLocalY(roofEntry, lx, lz);
      const prof = this.computeRoofDropProfile(roofEntry, lx, lz, footprintRadius);
      return {
        x: wx,
        y: ry + surfY - 0.32,
        z: wz,
        rotationDeg: rotDeg,
        roofDropDepth: prof.dropDepth,
      };
    }

    const halfSpan = metrics?.halfSpan ?? dims.width * 0.5 + 0.16;
    const isGableWing = roofEntry.piece.pieceId === 'cottageGable';
    const halfLen = dims.length * 0.5;
    const v = THREE.MathUtils.clamp(anchor.vSlope, 0.04, 0.82);
    const u = THREE.MathUtils.clamp(anchor.uLength, -0.88, 0.88);

    const isVerticalRoofPiece =
      pieceId === 'stoneChimney' || pieceId === 'cottageTurret' || pieceId === 'conicalTurretRoof';
    const lx = anchor.side * (v * halfSpan + (isVerticalRoofPiece ? 0 : 0.12));
    const lz = isGableWing
      ? THREE.MathUtils.lerp(-dims.length + 0.25, -0.25, (u + 0.88) / 1.76)
      : u * halfLen;

    const wx = rx + lx * cos + lz * sin;
    const wz = rz - lx * sin + lz * cos;
    const rotDeg = isVerticalRoofPiece
      ? fallbackRotDeg
      : anchor.side > 0
      ? (roofEntry.piece.rotationDeg + 90) % 360
      : (roofEntry.piece.rotationDeg + 270) % 360;

    const prof = this.computeRoofDropProfile(roofEntry, lx, lz, footprintRadius);
    if (isVerticalRoofPiece) {
      return {
        x: wx,
        y: ry + prof.anchorLocalY,
        z: wz,
        rotationDeg: rotDeg,
        roofDropDepth: prof.dropDepth,
      };
    }
    const surfY = this.sampleRoofSurfaceLocalY(roofEntry, lx, lz);
    return {
      x: wx,
      y: ry + surfY - 0.34,
      z: wz,
      rotationDeg: rotDeg,
      roofDropDepth: prof.dropDepth,
    };
  }

  private syncAttachedRoofAccessories(roofId: string): void {
    const roofEntry = this.entries.get(roofId);
    if (!roofEntry) return;
    this.entries.forEach((child) => {
      if (child.piece.attachedToRoofId !== roofId || !child.piece.roofAttachAnchor) return;
      const pose = this.computeRoofAttachmentWorldPose(
        roofEntry,
        child.piece.pieceId,
        child.piece.roofAttachAnchor,
        child.piece.rotationDeg,
        child.piece.customDimensions?.width
      );
      child.piece.worldPos = [
        Number(pose.x.toFixed(3)),
        Number(pose.y.toFixed(3)),
        Number(pose.z.toFixed(3)),
      ];
      child.piece.rotationDeg = Math.round(pose.rotationDeg);
      const prevDrop = child.piece.roofDropDepth ?? 0;
      child.piece.roofDropDepth = pose.roofDropDepth;
      if (Math.abs(prevDrop - pose.roofDropDepth) > 0.04) {
        this.rebuildPieceEntry(child.piece.id);
      } else {
        child.mesh.position.set(pose.x, pose.y, pose.z);
        child.mesh.rotation.y = (child.piece.rotationDeg * Math.PI) / 180;
        child.baseY = pose.y;
        const def = COTTAGE_PIECE_BY_ID[child.piece.pieceId];
        if (def) {
          const ph = child.piece.customDimensions?.height ?? def.footprint[1];
          child.proxy.position.set(pose.x, pose.y + Math.max(0.25, ph * 0.5), pose.z);
          child.proxy.rotation.y = child.mesh.rotation.y;
        }
        if (child.chimneyWorldPos && def) {
          const topY = (child.mesh.userData.chimneyTopLocalY as number | undefined) ?? def.footprint[1] + 0.15;
          child.chimneyWorldPos.set(pose.x, pose.y + topY * (child.piece.scale || 1), pose.z);
        }
      }
      if (child.piece.pieceId === 'cottageTurret') {
        this.syncAttachedTurretCaps(child.piece.id);
      }
    });
  }

  private syncAttachedTurretCaps(turretId: string): void {
    const turretEntry = this.entries.get(turretId);
    if (!turretEntry || turretEntry.piece.pieceId !== 'cottageTurret') return;
    const tDims = this.getRoofDims(turretEntry.piece);
    const [tx, ty, tz] = turretEntry.piece.worldPos;
    const targetY = Number((ty + tDims.height - 0.02).toFixed(3));
    const targetCapDiam = Number(THREE.MathUtils.clamp(tDims.width * 1.17, 1.55, 6.4).toFixed(2));

    this.entries.forEach((capEntry) => {
      if (capEntry.piece.pieceId !== 'conicalTurretRoof') return;
      const isLinked =
        capEntry.piece.attachedToTurretId === turretId ||
        (!capEntry.piece.attachedToRoofId &&
          Math.hypot(capEntry.piece.worldPos[0] - tx, capEntry.piece.worldPos[2] - tz) <= 0.55);
      if (!isLinked) return;

      capEntry.piece.attachedToTurretId = turretId;
      const capCur = this.getRoofDims(capEntry.piece);
      const widthChanged = Math.abs(capCur.width - targetCapDiam) > 0.03;
      capEntry.piece.worldPos = [tx, targetY, tz];
      capEntry.piece.rotationDeg = turretEntry.piece.rotationDeg;
      capEntry.piece.customDimensions = {
        width: targetCapDiam,
        length: targetCapDiam,
        height: capCur.height,
      };
      if (widthChanged) {
        this.rebuildPieceEntry(capEntry.piece.id);
      } else {
        capEntry.mesh.position.set(tx, targetY, tz);
        capEntry.mesh.rotation.y = (capEntry.piece.rotationDeg * Math.PI) / 180;
        capEntry.baseY = targetY;
        capEntry.proxy.position.set(tx, targetY + Math.max(0.25, capCur.height * 0.5), tz);
      }
      this.syncAttachedRoofAccessories(capEntry.piece.id);
    });
  }

  /**
   * Closest parameter t along 3D line (origin + t * axisDir) to pointer ray.
   */
  private computeRayAxisClosestT(
    ray: THREE.Ray,
    axisOrigin: THREE.Vector3,
    axisDir: THREE.Vector3
  ): number | null {
    const b = ray.direction.dot(axisDir);
    const denom = 1 - b * b;
    if (denom <= 0.015) return null;
    _tmpVec.subVectors(ray.origin, axisOrigin);
    const d = ray.direction.dot(_tmpVec);
    const e = axisDir.dot(_tmpVec);
    return (e - b * d) / denom;
  }

  /**
   * Called on left pointer-down in Build Mode.
   * Returns 'handleDrag' if dragging a 3D resize or move gizmo handle, 'selectRoof' if selecting a piece, or 'none'.
   */
  public beginPointerAction(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera
  ): 'handleDrag' | 'selectRoof' | 'none' {
    if (!this.active || this.removeMode || this.copyMode || this.navigateMode) return 'none';
    _ndcVec.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndcVec, camera);

    // 0. Check 3D Move Gizmo handles when Move Mode is active
    if (this.moveMode && this.selectedMoveId && this.moveGizmoGroup.visible) {
      const mHits = _raycaster.intersectObjects(this.movePickMeshes, false);
      if (mHits.length > 0) {
        const mKind = mHits[0].object.userData.moveHandleKind as MoveHandleKind | undefined;
        const entry = this.entries.get(this.selectedMoveId);
        if (mKind && entry) {
          this.activeMoveHandle = mKind;
          this.hoveredMoveHandle = mKind;
          this.moveDragOriginPos = [...entry.piece.worldPos];
          this.moveDragSnapshot = {
            ...entry.piece,
            worldPos: [...entry.piece.worldPos],
            customDimensions: entry.piece.customDimensions ? { ...entry.piece.customDimensions } : undefined,
            roofAttachAnchor: entry.piece.roofAttachAnchor ? { ...entry.piece.roofAttachAnchor } : undefined,
          };
          this.moveDragAnchorWorld.copy(this.moveGizmoGroup.position);

          const rYaw = (entry.piece.rotationDeg * Math.PI) / 180;
          const cos = Math.cos(rYaw);
          const sin = Math.sin(rYaw);
          if (mKind === 'moveX') {
            this.moveDragAxisDir.set(cos, 0, -sin).normalize();
            this.moveDragStartT =
              this.computeRayAxisClosestT(_raycaster.ray, this.moveDragAnchorWorld, this.moveDragAxisDir) ?? 0;
          } else if (mKind === 'moveY') {
            this.moveDragAxisDir.set(0, 1, 0);
            this.moveDragStartT =
              this.computeRayAxisClosestT(_raycaster.ray, this.moveDragAnchorWorld, this.moveDragAxisDir) ?? 0;
          } else if (mKind === 'moveZ') {
            this.moveDragAxisDir.set(sin, 0, cos).normalize();
            this.moveDragStartT =
              this.computeRayAxisClosestT(_raycaster.ray, this.moveDragAnchorWorld, this.moveDragAxisDir) ?? 0;
          } else if (mKind === 'rotateY') {
            this.dragPlane.set(new THREE.Vector3(0, 1, 0), -this.moveDragAnchorWorld.y);
            if (!_raycaster.ray.intersectPlane(this.dragPlane, _hitPoint)) {
              _hitPoint.copy(mHits[0].point);
            }
            this.moveDragStartYaw = entry.piece.rotationDeg;
            this.moveDragStartAngle = Math.atan2(
              _hitPoint.x - this.moveDragAnchorWorld.x,
              _hitPoint.z - this.moveDragAnchorWorld.z
            );
          } else {
            this.dragPlane.set(new THREE.Vector3(0, 1, 0), -mHits[0].point.y);
            if (!_raycaster.ray.intersectPlane(this.dragPlane, this.dragStartWorldPt)) {
              this.dragStartWorldPt.copy(mHits[0].point);
            }
          }
          this.updateMoveGizmo();
          return 'handleDrag';
        }
      }

      // Clicking any placed piece in Move Mode selects it for moving; empty space orbits 360°!
      const pieceHits = _raycaster.intersectObjects(this.proxyMeshes, false);
      if (pieceHits.length > 0) {
        const foundId = pieceHits[0].object.userData.playerBuiltPieceId as string | undefined;
        if (foundId && this.entries.has(foundId)) {
          this.selectedMoveId = foundId;
          this.updateMoveGizmo();
          AudioEngine.playSound('step');
          this.emitHud();
          return 'selectRoof';
        }
      }
      return 'none';
    }

    // 1. Check 3D resize handles first whenever any piece is selected
    if (this.selectedRoofId && this.resizeHandlesGroup.visible) {
      const visiblePicks = this.handlePickMeshes.filter((m) => m.visible);
      const hits = _raycaster.intersectObjects(visiblePicks, false);
      if (hits.length > 0) {
        const kind = hits[0].object.userData.roofHandleKind as RoofHandleKind | undefined;
        const entry = this.entries.get(this.selectedRoofId);
        if (kind && entry) {
          this.activeDragHandle = kind;
          this.hoveredHandleKind = kind;
          this.dragStartDims = this.getRoofDims(entry.piece);
          this.dragStartPos = [...entry.piece.worldPos];
          this.dragLastRebuildAt = 0;
          this.dragStartSnapshot = {
            ...entry.piece,
            worldPos: [...entry.piece.worldPos],
            customDimensions: entry.piece.customDimensions ? { ...entry.piece.customDimensions } : undefined,
            roofAttachAnchor: entry.piece.roofAttachAnchor ? { ...entry.piece.roofAttachAnchor } : undefined,
          };

          if (kind === 'heightPos') {
            // Vertical plane facing camera through the grabbed handle point
            camera.getWorldDirection(_tmpVec);
            _tmpVec.y = 0;
            if (_tmpVec.lengthSq() < 0.001) {
              _tmpVec.set(Math.sin(this.buildCamYaw), 0, Math.cos(this.buildCamYaw));
            }
            _tmpVec.normalize();
            this.dragPlane.setFromNormalAndCoplanarPoint(_tmpVec, hits[0].point);
          } else {
            // Horizontal plane passing directly through the grabbed handle Y
            this.dragPlane.set(new THREE.Vector3(0, 1, 0), -hits[0].point.y);
          }
          if (!_raycaster.ray.intersectPlane(this.dragPlane, this.dragStartWorldPt)) {
            this.dragStartWorldPt.copy(hits[0].point);
          }
          this.updateResizeHandles();
          return 'handleDrag';
        }
      }
    }

    // 2. In Resize Mode, clicking any placed roof/gable/dormer/turret/chimney/porch selects it;
    // clicking empty space returns 'none' so left-drag still orbits smoothly!
    if (this.resizeMode) {
      const roofMeshes: THREE.Object3D[] = [];
      this.entries.forEach((e) => {
        if (this.isResizableRoof(e.piece.pieceId)) {
          e.mesh.userData.__pickRoofId = e.piece.id;
          roofMeshes.push(e.mesh);
        }
      });
      const hits = _raycaster.intersectObjects(roofMeshes, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        let foundId: string | null = null;
        while (obj) {
          if (typeof obj.userData.__pickRoofId === 'string') {
            foundId = obj.userData.__pickRoofId;
            break;
          }
          obj = obj.parent;
        }
        if (foundId) {
          this.selectedRoofId = foundId;
          this.updateResizeHandles();
          AudioEngine.playSound('step');
          this.emitHud();
          return 'selectRoof';
        }
      }
      return 'none';
    }

    return 'none';
  }

  public updateHandleDrag(ndcX: number, ndcY: number, camera: THREE.Camera): boolean {
    if (this.activeMoveHandle && this.selectedMoveId) {
      const entry = this.entries.get(this.selectedMoveId);
      if (!entry) return false;
      _ndcVec.set(ndcX, ndcY);
      _raycaster.setFromCamera(_ndcVec, camera);

      if (this.activeMoveHandle === 'rotateY') {
        if (_raycaster.ray.intersectPlane(this.dragPlane, _hitPoint)) {
          const curAngle = Math.atan2(
            _hitPoint.x - this.moveDragAnchorWorld.x,
            _hitPoint.z - this.moveDragAnchorWorld.z
          );
          let deltaDeg = ((curAngle - this.moveDragStartAngle) * 180) / Math.PI;
          const snapInc = this.freePlace ? 5 : 15;
          deltaDeg = Math.round(deltaDeg / snapInc) * snapInc;
          const nextRot = ((this.moveDragStartYaw + deltaDeg) % 360 + 360) % 360;
          if (Math.abs(nextRot - entry.piece.rotationDeg) > 0.05) {
            this.applyPlacedPieceRotation(entry, nextRot);
            this.updateMoveGizmo();
            const now = performance.now();
            if (now - this.dragLastRebuildAt >= 50) {
              this.dragLastRebuildAt = now;
              this.emitHud();
            }
          }
        }
        return true;
      }

      const round05 = (v: number) => Math.round(v * 20) / 20;
      let nextX = this.moveDragOriginPos[0];
      let nextY = this.moveDragOriginPos[1];
      let nextZ = this.moveDragOriginPos[2];

      if (this.activeMoveHandle === 'moveXZ') {
        if (_raycaster.ray.intersectPlane(this.dragPlane, _hitPoint)) {
          nextX = round05(this.moveDragOriginPos[0] + (_hitPoint.x - this.dragStartWorldPt.x));
          nextZ = round05(this.moveDragOriginPos[2] + (_hitPoint.z - this.dragStartWorldPt.z));
        }
      } else {
        const curT = this.computeRayAxisClosestT(
          _raycaster.ray,
          this.moveDragAnchorWorld,
          this.moveDragAxisDir
        );
        if (curT !== null) {
          const dt = THREE.MathUtils.clamp(curT - this.moveDragStartT, -24, 24);
          nextX = round05(this.moveDragOriginPos[0] + this.moveDragAxisDir.x * dt);
          nextY = round05(this.moveDragOriginPos[1] + this.moveDragAxisDir.y * dt);
          nextZ = round05(this.moveDragOriginPos[2] + this.moveDragAxisDir.z * dt);
        }
      }

      const minGround = this.cb.sampleGroundY(nextX, nextZ) - 1.2;
      if (nextY < minGround) nextY = minGround;

      this.applyMovedPiecePosition(entry, nextX, nextY, nextZ, false);
      this.updateMoveGizmo();
      const now = performance.now();
      if (now - this.dragLastRebuildAt >= 65) {
        this.dragLastRebuildAt = now;
        this.emitHud();
      }
      return true;
    }

    if (!this.activeDragHandle || !this.selectedRoofId) return false;
    const entry = this.entries.get(this.selectedRoofId);
    if (!entry) return false;

    _ndcVec.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndcVec, camera);
    if (!_raycaster.ray.intersectPlane(this.dragPlane, _hitPoint)) return true;

    const dxW = _hitPoint.x - this.dragStartWorldPt.x;
    const dyW = _hitPoint.y - this.dragStartWorldPt.y;
    const dzW = _hitPoint.z - this.dragStartWorldPt.z;

    const rYaw = (entry.piece.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rYaw);
    const sin = Math.sin(rYaw);
    // Project world delta into piece's local X (width) and Z (length) axes
    const dLocalX = dxW * cos - dzW * sin;
    const dLocalZ = dxW * sin + dzW * cos;

    const bounds = this.getResizableBounds(entry.piece.pieceId);
    const isTurret = entry.piece.pieceId === 'cottageTurret';
    const isGable = entry.piece.pieceId === 'cottageGable';
    let nextW = this.dragStartDims.width;
    let nextL = this.dragStartDims.length;
    let nextH = this.dragStartDims.height;
    let shiftLocalX = 0;
    let shiftLocalZ = 0;

    if (this.activeDragHandle === 'heightPos') {
      nextH = THREE.MathUtils.clamp(this.dragStartDims.height + dyW, bounds.minH, bounds.maxH);
    } else if (bounds.isRadial || bounds.isSquare) {
      const radialDelta =
        this.activeDragHandle === 'widthPos'
          ? dLocalX * 2
          : this.activeDragHandle === 'widthNeg'
          ? -dLocalX * 2
          : this.activeDragHandle === 'lengthPos'
          ? dLocalZ * 2
          : -dLocalZ * 2;
      const nextDiam = THREE.MathUtils.clamp(this.dragStartDims.width + radialDelta, bounds.minW, bounds.maxW);
      nextW = nextDiam;
      nextL = nextDiam;
    } else if (isGable) {
      if (this.activeDragHandle === 'widthPos') {
        nextW = THREE.MathUtils.clamp(this.dragStartDims.width + dLocalX, bounds.minW, bounds.maxW);
        shiftLocalX = (nextW - this.dragStartDims.width) * 0.5;
      } else if (this.activeDragHandle === 'widthNeg') {
        nextW = THREE.MathUtils.clamp(this.dragStartDims.width - dLocalX, bounds.minW, bounds.maxW);
        shiftLocalX = -(nextW - this.dragStartDims.width) * 0.5;
      } else if (this.activeDragHandle === 'lengthNeg') {
        nextL = THREE.MathUtils.clamp(this.dragStartDims.length - dLocalZ, bounds.minL, bounds.maxL);
        shiftLocalZ = 0;
      } else if (this.activeDragHandle === 'lengthPos') {
        nextL = THREE.MathUtils.clamp(this.dragStartDims.length + dLocalZ, bounds.minL, bounds.maxL);
        shiftLocalZ = nextL - this.dragStartDims.length;
      }
    } else if (bounds.isCentered) {
      // Dormers & porches stay centered on their roof/door attachment point while resizing symmetrically
      if (this.activeDragHandle === 'widthPos') {
        nextW = THREE.MathUtils.clamp(this.dragStartDims.width + dLocalX * 2, bounds.minW, bounds.maxW);
      } else if (this.activeDragHandle === 'widthNeg') {
        nextW = THREE.MathUtils.clamp(this.dragStartDims.width - dLocalX * 2, bounds.minW, bounds.maxW);
      } else if (this.activeDragHandle === 'lengthPos') {
        nextL = THREE.MathUtils.clamp(this.dragStartDims.length + dLocalZ * 2, bounds.minL, bounds.maxL);
      } else if (this.activeDragHandle === 'lengthNeg') {
        nextL = THREE.MathUtils.clamp(this.dragStartDims.length - dLocalZ * 2, bounds.minL, bounds.maxL);
      }
    } else if (this.activeDragHandle === 'widthPos') {
      nextW = THREE.MathUtils.clamp(this.dragStartDims.width + dLocalX, bounds.minW, bounds.maxW);
      shiftLocalX = (nextW - this.dragStartDims.width) * 0.5;
    } else if (this.activeDragHandle === 'widthNeg') {
      nextW = THREE.MathUtils.clamp(this.dragStartDims.width - dLocalX, bounds.minW, bounds.maxW);
      shiftLocalX = -(nextW - this.dragStartDims.width) * 0.5;
    } else if (this.activeDragHandle === 'lengthPos') {
      nextL = THREE.MathUtils.clamp(this.dragStartDims.length + dLocalZ, bounds.minL, bounds.maxL);
      shiftLocalZ = (nextL - this.dragStartDims.length) * 0.5;
    } else if (this.activeDragHandle === 'lengthNeg') {
      nextL = THREE.MathUtils.clamp(this.dragStartDims.length - dLocalZ, bounds.minL, bounds.maxL);
      shiftLocalZ = -(nextL - this.dragStartDims.length) * 0.5;
    }

    const round1 = (v: number) => Math.round(v * 20) / 20; // crisp 0.05m increments
    nextW = round1(nextW);
    nextL = round1(nextL);
    nextH = round1(nextH);

    const newWorldX = this.dragStartPos[0] + shiftLocalX * cos + shiftLocalZ * sin;
    const newWorldZ = this.dragStartPos[2] - shiftLocalX * sin + shiftLocalZ * cos;

    entry.piece.customDimensions = { width: nextW, length: nextL, height: nextH };
    entry.piece.worldPos = [
      Number(newWorldX.toFixed(3)),
      this.dragStartPos[1],
      Number(newWorldZ.toFixed(3)),
    ];

    const now = performance.now();
    if (now - this.dragLastRebuildAt >= 42) {
      this.dragLastRebuildAt = now;
      if (entry.piece.attachedToRoofId && entry.piece.roofAttachAnchor) {
        const hostRoof = this.entries.get(entry.piece.attachedToRoofId);
        if (hostRoof) {
          const pose = this.computeRoofAttachmentWorldPose(
            hostRoof,
            entry.piece.pieceId,
            entry.piece.roofAttachAnchor,
            entry.piece.rotationDeg,
            nextW
          );
          entry.piece.roofDropDepth = pose.roofDropDepth;
          entry.piece.worldPos[1] = Number(pose.y.toFixed(3));
        }
      }
      this.rebuildPieceEntry(entry.piece.id);
      if (isTurret) {
        this.syncAttachedTurretCaps(entry.piece.id);
      } else {
        this.syncAttachedRoofAccessories(entry.piece.id);
      }
      this.updateResizeHandles();
      this.emitHud();
    }
    return true;
  }

  public endHandleDrag(): void {
    if (this.activeMoveHandle) {
      const moveId = this.selectedMoveId;
      const wasRotate = this.activeMoveHandle === 'rotateY';
      this.activeMoveHandle = null;
      const entry = moveId ? this.entries.get(moveId) : undefined;
      if (moveId && entry) {
        if (!wasRotate) {
          this.applyMovedPiecePosition(
            entry,
            entry.piece.worldPos[0],
            entry.piece.worldPos[1],
            entry.piece.worldPos[2],
            true
          );
        }
        const posChanged =
          this.moveDragSnapshot &&
          (Math.abs(this.moveDragSnapshot.worldPos[0] - entry.piece.worldPos[0]) > 0.005 ||
            Math.abs(this.moveDragSnapshot.worldPos[1] - entry.piece.worldPos[1]) > 0.005 ||
            Math.abs(this.moveDragSnapshot.worldPos[2] - entry.piece.worldPos[2]) > 0.005);
        const rotChanged =
          this.moveDragSnapshot &&
          Math.abs(((entry.piece.rotationDeg - this.moveDragSnapshot.rotationDeg + 540) % 360) - 180) > 0.1;
        if (this.moveDragSnapshot && (posChanged || rotChanged)) {
          this.undoStack.push({ type: 'modify', piece: this.moveDragSnapshot });
          if (this.undoStack.length > 40) this.undoStack.shift();
        }
        this.moveDragSnapshot = null;
        this.updateMoveGizmo();
        this.saveAll();
        this.recomputeClusters(false);
        AudioEngine.playSound('step');
      }
      this.emitHud();
      return;
    }

    if (!this.activeDragHandle) return;
    const roofId = this.selectedRoofId;
    this.activeDragHandle = null;
    const entry = roofId ? this.entries.get(roofId) : undefined;
    if (roofId && entry) {
      if (entry.piece.attachedToRoofId && entry.piece.roofAttachAnchor) {
        const hostRoof = this.entries.get(entry.piece.attachedToRoofId);
        if (hostRoof) {
          const pose = this.computeRoofAttachmentWorldPose(
            hostRoof,
            entry.piece.pieceId,
            entry.piece.roofAttachAnchor,
            entry.piece.rotationDeg,
            entry.piece.customDimensions?.width
          );
          entry.piece.roofDropDepth = pose.roofDropDepth;
          entry.piece.worldPos[1] = Number(pose.y.toFixed(3));
        }
      }
      if (this.dragStartSnapshot) {
        this.undoStack.push({ type: 'modify', piece: this.dragStartSnapshot });
        if (this.undoStack.length > 40) this.undoStack.shift();
        this.dragStartSnapshot = null;
      }
      this.rebuildPieceEntry(roofId);
      if (entry.piece.pieceId === 'cottageTurret') {
        this.syncAttachedTurretCaps(roofId);
      } else {
        this.syncAttachedRoofAccessories(roofId);
      }
      this.updateResizeHandles();
      this.saveAll();
      this.recomputeClusters(false);
      AudioEngine.playSound('step');
    }
    this.emitHud();
  }

  public setSelectedRoofDimensions(
    patch: Partial<{ width: number; length: number; height: number }>
  ): void {
    if (!this.selectedRoofId) return;
    const entry = this.entries.get(this.selectedRoofId);
    if (!entry || !this.isResizableRoof(entry.piece.pieceId)) return;
    const cur = this.getRoofDims(entry.piece);
    const bounds = this.getResizableBounds(entry.piece.pieceId);
    const isTurret = entry.piece.pieceId === 'cottageTurret';

    const nextW = THREE.MathUtils.clamp(Number((patch.width ?? cur.width).toFixed(2)), bounds.minW, bounds.maxW);
    const nextL =
      bounds.isRadial || bounds.isSquare
        ? nextW
        : THREE.MathUtils.clamp(Number((patch.length ?? cur.length).toFixed(2)), bounds.minL, bounds.maxL);
    const nextH = THREE.MathUtils.clamp(Number((patch.height ?? cur.height).toFixed(2)), bounds.minH, bounds.maxH);
    entry.piece.customDimensions = { width: nextW, length: nextL, height: nextH };
    if (entry.piece.attachedToRoofId && entry.piece.roofAttachAnchor) {
      const hostRoof = this.entries.get(entry.piece.attachedToRoofId);
      if (hostRoof) {
        const pose = this.computeRoofAttachmentWorldPose(
          hostRoof,
          entry.piece.pieceId,
          entry.piece.roofAttachAnchor,
          entry.piece.rotationDeg,
          nextW
        );
        entry.piece.roofDropDepth = pose.roofDropDepth;
        entry.piece.worldPos[1] = Number(pose.y.toFixed(3));
      }
    }
    this.rebuildPieceEntry(entry.piece.id);
    if (isTurret) {
      this.syncAttachedTurretCaps(entry.piece.id);
    } else {
      this.syncAttachedRoofAccessories(entry.piece.id);
    }
    this.updateResizeHandles();
    this.saveAll();
    this.recomputeClusters(false);
    this.emitHud();
  }

  /**
   * Automatically sizes & centers the selected roof so it wraps the entire cottage footprint & tallest wall story!
   */
  public autoFitSelectedRoof(): void {
    if (!this.selectedRoofId) return;
    const roofEntry = this.entries.get(this.selectedRoofId);
    if (!roofEntry || !this.isResizableRoof(roofEntry.piece.pieceId)) return;

    const cur = this.getRoofDims(roofEntry.piece);
    const [rx, ry, rz] = roofEntry.piece.worldPos;

    if (roofEntry.piece.pieceId === 'cottageGable') {
      const conn = this.computeCrossGableAutoConnect(
        rx,
        ry,
        rz,
        roofEntry.piece.rotationDeg,
        cur.width
      );
      if (!conn) {
        this.cb.onToast?.('Place a main Mossy Thatch or Slate roof behind this gable to connect.');
        return;
      }
      roofEntry.piece.worldPos[1] = Number(conn.y.toFixed(3));
      roofEntry.piece.roofWingMaterial = conn.roofWingMaterial;
      roofEntry.piece.customDimensions = {
        width: cur.width,
        length: conn.length,
        height: conn.height,
      };
      this.rebuildPieceEntry(roofEntry.piece.id);
      this.syncAttachedRoofAccessories(roofEntry.piece.id);
      this.updateResizeHandles();
      this.saveAll();
      this.recomputeClusters(false);
      this.emitHud();
      AudioEngine.playSound('whoosh');
      this.cb.onToast?.(conn.label);
      return;
    }

    if (roofEntry.piece.pieceId === 'conicalTurretRoof' && roofEntry.piece.attachedToTurretId) {
      this.syncAttachedTurretCaps(roofEntry.piece.attachedToTurretId);
      this.updateResizeHandles();
      this.saveAll();
      this.recomputeClusters(false);
      this.emitHud();
      AudioEngine.playSound('whoosh');
      this.cb.onToast?.('Turret cap fitted cleanly to turret tower');
      return;
    }

    if (roofEntry.piece.pieceId === 'cottageTurret' || roofEntry.piece.pieceId === 'stoneChimney') {
      this.cb.onToast?.('Drag golden 3D handles or use H +/- to adjust tower height.');
      return;
    }

    const rYaw = (roofEntry.piece.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rYaw);
    const sin = Math.sin(rYaw);

    // Gather all structural walls & foundations belonging to this cottage via BFS
    const candidates: PlacedEntry[] = [];
    this.entries.forEach((e) => {
      const d = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
      if (!d) return;
      if (d.snapKind === 'wall' || e.piece.pieceId === 'cottageFoundation') {
        candidates.push(e);
      }
    });

    // Find closest structural seed to the roof
    let seed: PlacedEntry | null = null;
    let bestD = 7.0;
    for (const c of candidates) {
      const dist = Math.hypot(c.piece.worldPos[0] - rx, c.piece.worldPos[2] - rz);
      if (dist < bestD) {
        bestD = dist;
        seed = c;
      }
    }
    if (!seed) {
      this.cb.onToast?.('Place walls or a foundation beneath this roof first to Auto-Fit.');
      return;
    }

    const visited = new Set<string>([seed.piece.id]);
    const queue: PlacedEntry[] = [seed];
    const homePieces: PlacedEntry[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      homePieces.push(cur);
      const [cx, , cz] = cur.piece.worldPos;
      for (const other of candidates) {
        if (visited.has(other.piece.id)) continue;
        const [ox, , oz] = other.piece.worldPos;
        if (Math.hypot(cx - ox, cz - oz) <= 3.1) {
          visited.add(other.piece.id);
          queue.push(other);
        }
      }
    }

    let minLX = Infinity;
    let maxLX = -Infinity;
    let minLZ = Infinity;
    let maxLZ = -Infinity;
    let maxWallTopY = -Infinity;
    let foundationTopY = -Infinity;

    for (const p of homePieces) {
      const d = COTTAGE_PIECE_BY_ID[p.piece.pieceId]!;
      const [px, py, pz] = p.piece.worldPos;
      const pYaw = (p.piece.rotationDeg * Math.PI) / 180;
      const pCos = Math.cos(pYaw);
      const pSin = Math.sin(pYaw);
      const hw = d.footprint[0] * 0.5;
      const hd = d.footprint[2] * 0.5;
      const corners: [number, number][] = [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      for (const [clx, clz] of corners) {
        const wx = px + clx * pCos + clz * pSin;
        const wz = pz - clx * pSin + clz * pCos;
        const relX = wx - rx;
        const relZ = wz - rz;
        // Convert world offset into roof's local (X, Z) axes
        const lx = relX * cos - relZ * sin;
        const lz = relX * sin + relZ * cos;
        if (lx < minLX) minLX = lx;
        if (lx > maxLX) maxLX = lx;
        if (lz < minLZ) minLZ = lz;
        if (lz > maxLZ) maxLZ = lz;
      }
      if (d.snapKind === 'wall') {
        const effH = d.isDoor ? Math.min(d.footprint[1], 2.15) : d.footprint[1];
        maxWallTopY = Math.max(maxWallTopY, py + effH);
      } else if (p.piece.pieceId === 'cottageFoundation') {
        foundationTopY = Math.max(foundationTopY, py + 0.34);
      }
    }

    const spanX = Math.max(1.8, maxLX - minLX);
    const spanZ = Math.max(1.8, maxLZ - minLZ);
    const midLX = (minLX + maxLX) * 0.5;
    const midLZ = (minLZ + maxLZ) * 0.5;

    const newW = THREE.MathUtils.clamp(Number((spanX + 0.52).toFixed(2)), 2.0, 16.0);
    const newL = THREE.MathUtils.clamp(Number((spanZ + 0.44).toFixed(2)), 2.0, 16.0);
    const newH = THREE.MathUtils.clamp(Number(Math.max(1.45, newW * 0.42).toFixed(2)), 1.0, 4.8);

    const newWorldX = rx + midLX * cos + midLZ * sin;
    const newWorldZ = rz - midLX * sin + midLZ * cos;
    const newWorldY = Number.isFinite(maxWallTopY)
      ? maxWallTopY - 0.05
      : Number.isFinite(foundationTopY)
      ? foundationTopY + 2.1
      : ry;

    roofEntry.piece.worldPos = [
      Number(newWorldX.toFixed(3)),
      Number(newWorldY.toFixed(3)),
      Number(newWorldZ.toFixed(3)),
    ];
    roofEntry.piece.customDimensions =
      roofEntry.piece.pieceId === 'conicalTurretRoof'
        ? { width: Math.max(newW, newL), length: Math.max(newW, newL), height: newH }
        : { width: newW, length: newL, height: newH };

    this.rebuildPieceEntry(roofEntry.piece.id);
    this.syncAttachedRoofAccessories(roofEntry.piece.id);
    this.updateResizeHandles();
    this.saveAll();
    this.recomputeClusters(false);
    this.emitHud();
    AudioEngine.playSound('whoosh');
    this.cb.onToast?.(`Roof fitted to cottage (${newW.toFixed(1)}m × ${newL.toFixed(1)}m)`);
  }

  public undo(): void {
    const last = this.undoStack.pop();
    if (!last) return;
    if (last.type === 'place') {
      const existing = this.entries.get(last.piece.id);
      if (existing) {
        this.removePieceInternal(last.piece.id, true, false);
        AudioEngine.playSound('step');
      }
    } else if (last.type === 'remove') {
      const def = COTTAGE_PIECE_BY_ID[last.piece.pieceId];
      if (this.config.economyMode === 'gatherResources' && def) {
        const afford = this.cb.canAfford(def.costs);
        if (!afford.ok) {
          this.cb.onToast?.(`Cannot restore: ${afford.missingText ?? 'need resources'}`);
          return;
        }
        this.cb.spendResources(def.costs);
      }
      this.spawnPieceEntry(last.piece, true);
      this.saveAll();
      this.recomputeClusters(false);
      AudioEngine.playSound('chime');
    } else if (last.type === 'modify') {
      const existing = this.entries.get(last.piece.id);
      if (existing) {
        existing.piece.worldPos = [...last.piece.worldPos];
        existing.piece.rotationDeg = last.piece.rotationDeg;
        existing.piece.customDimensions = last.piece.customDimensions
          ? { ...last.piece.customDimensions }
          : undefined;
        existing.piece.roofAttachAnchor = last.piece.roofAttachAnchor
          ? { ...last.piece.roofAttachAnchor }
          : undefined;
        existing.piece.roofDropDepth = last.piece.roofDropDepth;
        existing.piece.isUpperStory = last.piece.isUpperStory;
        this.rebuildPieceEntry(existing.piece.id);
        if (existing.piece.pieceId === 'cottageTurret') {
          this.syncAttachedTurretCaps(existing.piece.id);
        } else if (this.isRoofSurfaceHost(existing.piece)) {
          this.syncAttachedRoofAccessories(existing.piece.id);
        }
        this.updateResizeHandles();
        this.updateMoveGizmo();
        this.saveAll();
        this.recomputeClusters(false);
        AudioEngine.playSound('step');
      }
    }
    this.emitHud();
  }

  public resetVillage(): void {
    this.entries.forEach((entry) => {
      this.piecesGroup.remove(entry.mesh);
      this.proxyGroup.remove(entry.proxy);
      disposeObject3D(entry.mesh);
      entry.proxy.geometry.dispose();
    });
    this.entries.clear();
    this.proxyMeshes.length = 0;
    this.openedDoors.clear();
    this.undoStack.length = 0;
    this.cottageNames = {};
    this.celebratedClusterKeys.clear();
    this.clearResidents();
    this.clusters = [];
    this.insideClusterId = null;
    this.insideCottageName = null;
    this.selectedRoofId = null;
    this.selectedMoveId = null;
    this.resizeMode = false;
    this.moveMode = false;
    this.resizeHandlesGroup.visible = false;
    this.moveGizmoGroup.visible = false;
    this.saveAll();
    this.emitHud();
    this.cb.onToast?.('Village cleared');
  }

  public panBirdEye(forwardInput: number, rightInput: number, dt: number): void {
    if (!this.isCameraDetached()) return;
    const speed = THREE.MathUtils.clamp(this.buildCamDistance * 0.72, 6, 26);
    const sinY = Math.sin(this.buildCamYaw);
    const cosY = Math.cos(this.buildCamYaw);
    const fx = -sinY;
    const fz = -cosY;
    const rx = cosY;
    const rz = -sinY;
    this.buildCamTarget.x += (fx * forwardInput + rx * rightInput) * speed * dt;
    this.buildCamTarget.z += (fz * forwardInput + rz * rightInput) * speed * dt;
    const gy = this.cb.sampleGroundY(this.buildCamTarget.x, this.buildCamTarget.z);
    this.buildCamTarget.y = gy + this.buildCamHeightOffset;
    this.birdEyeTargetX = this.buildCamTarget.x;
    this.birdEyeTargetZ = this.buildCamTarget.z;
  }

  public orbitBuildCamera(deltaYaw: number, deltaPitch: number): void {
    if (!this.isCameraDetached()) return;
    this.buildCamYaw -= deltaYaw;
    this.buildCamPitch = THREE.MathUtils.clamp(this.buildCamPitch + deltaPitch, 0.08, 1.42);
    this.birdEyeYaw = this.buildCamYaw;
    this.birdEyePitch = this.buildCamPitch;
  }

  public panBuildCamera(dxScreen: number, dyScreen: number): void {
    if (!this.isCameraDetached()) return;
    const scale = THREE.MathUtils.clamp(this.buildCamDistance * 0.0016, 0.006, 0.065);
    const sinY = Math.sin(this.buildCamYaw);
    const cosY = Math.cos(this.buildCamYaw);
    // Screen right along XZ: (cosY, -sinY); screen up moves target forward away from camera: (-sinY, -cosY)
    const rx = cosY;
    const rz = -sinY;
    const fx = -sinY;
    const fz = -cosY;
    this.buildCamTarget.x += (-dxScreen * rx + dyScreen * fx) * scale;
    this.buildCamTarget.z += (-dxScreen * rz + dyScreen * fz) * scale;
    const gy = this.cb.sampleGroundY(this.buildCamTarget.x, this.buildCamTarget.z);
    this.buildCamTarget.y = gy + this.buildCamHeightOffset;
    this.birdEyeTargetX = this.buildCamTarget.x;
    this.birdEyeTargetZ = this.buildCamTarget.z;
  }

  public zoomBuildCamera(delta: number, isPinch = false): void {
    if (!this.isCameraDetached()) return;
    const mult = isPinch ? 1.0 : 1.0;
    this.buildCamDistance = THREE.MathUtils.clamp(this.buildCamDistance + delta * mult, 2.4, 42.0);
    this.birdEyeDistance = this.buildCamDistance;
  }

  public orbitBirdEye(deltaYaw: number, deltaPitch = 0): void {
    this.orbitBuildCamera(deltaYaw, deltaPitch);
  }

  public zoomBirdEye(deltaY: number): void {
    this.zoomBuildCamera(deltaY * 0.015, false);
  }

  public getBuildCameraPose(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const gy = this.cb.sampleGroundY(this.buildCamTarget.x, this.buildCamTarget.z);
    const lookY = Math.max(gy + 0.35, this.buildCamTarget.y);
    const horiz = Math.cos(this.buildCamPitch) * this.buildCamDistance;
    const vert = Math.sin(this.buildCamPitch) * this.buildCamDistance;
    outLook.set(this.buildCamTarget.x, lookY, this.buildCamTarget.z);
    const px = this.buildCamTarget.x + Math.sin(this.buildCamYaw) * horiz;
    const pz = this.buildCamTarget.z + Math.cos(this.buildCamYaw) * horiz;
    const pGround = this.cb.sampleGroundY(px, pz);
    const py = Math.max(pGround + 0.55, lookY + vert);
    outPos.set(px, py, pz);
  }

  public getBirdEyeCameraPose(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    this.getBuildCameraPose(outPos, outLook);
  }

  public setPointerNdc(ndcX: number, ndcY: number): void {
    this.lastNdcX = ndcX;
    this.lastNdcY = ndcY;
    this.hasPointerAim = true;
  }

  /**
   * Moves the active architecture block directly in 3D using keyboard directional keys
   * (camera-relative forward/back, left/right, and vertical up/down) for exact placement.
   */
  public nudgePiece(
    forwardInput: number,
    rightInput: number,
    upInput: number,
    camera: THREE.Camera,
    dt: number
  ): void {
    if (!this.active || this.removeMode || this.copyMode || this.resizeMode || this.activeDragHandle || this.activeMoveHandle) {
      return;
    }
    const safeDt = Math.min(dt, 0.05);

    if (this.moveMode && this.selectedMoveId) {
      const entry = this.entries.get(this.selectedMoveId);
      if (!entry) return;
      camera.getWorldDirection(_tmpVec);
      _tmpVec.y = 0;
      if (_tmpVec.lengthSq() < 1e-4) _tmpVec.set(0, 0, -1);
      else _tmpVec.normalize();
      const fx = _tmpVec.x;
      const fz = _tmpVec.z;
      const rx = -fz;
      const rz = fx;
      const horizSpeed = 3.2;
      const vertSpeed = 2.4;
      const nx = entry.piece.worldPos[0] + (fx * forwardInput + rx * rightInput) * horizSpeed * safeDt;
      const nz = entry.piece.worldPos[2] + (fz * forwardInput + rz * rightInput) * horizSpeed * safeDt;
      const minG = this.cb.sampleGroundY(nx, nz) - 1.2;
      const ny = Math.max(minG, entry.piece.worldPos[1] + upInput * vertSpeed * safeDt);
      this.applyMovedPiecePosition(entry, nx, ny, nz, true);
      this.updateMoveGizmo();
      const now = performance.now();
      if (now - this.dragLastRebuildAt >= 80) {
        this.dragLastRebuildAt = now;
        this.saveAll();
        this.emitHud();
      }
      return;
    }

    if (!this.manualNudgeActive) {
      this.manualNudgeActive = true;
      this.manualPos.set(this.ghostTransform.x, this.ghostTransform.y, this.ghostTransform.z);
      // Preserve snapped orientation when transitioning seamlessly from mouse-snap into keyboard nudge
      this.rotationDeg = ((Math.round(this.ghostTransform.rotationDeg) % 360) + 360) % 360;
    }

    camera.getWorldDirection(_tmpVec);
    _tmpVec.y = 0;
    if (_tmpVec.lengthSq() < 1e-4) {
      _tmpVec.set(0, 0, -1);
    } else {
      _tmpVec.normalize();
    }
    // Right vector in horizontal XZ plane: forward × up = (-fz, 0, fx)
    const fx = _tmpVec.x;
    const fz = _tmpVec.z;
    const rx = -fz;
    const rz = fx;

    const horizSpeed = 3.5;
    const vertSpeed = 2.6;
    this.manualPos.x += (fx * forwardInput + rx * rightInput) * horizSpeed * safeDt;
    this.manualPos.z += (fz * forwardInput + rz * rightInput) * horizSpeed * safeDt;
    this.manualPos.y += upInput * vertSpeed * safeDt;

    const minGround = this.cb.sampleGroundY(this.manualPos.x, this.manualPos.z) - 0.6;
    if (this.manualPos.y < minGround) {
      this.manualPos.y = minGround;
    }

    // Gently keep detached build camera centered if nudged piece travels far outside the focus radius
    if (this.isCameraDetached()) {
      const dx = this.manualPos.x - this.buildCamTarget.x;
      const dz = this.manualPos.z - this.buildCamTarget.z;
      if (Math.hypot(dx, dz) > Math.max(8.5, this.buildCamDistance * 0.72)) {
        this.buildCamTarget.x = THREE.MathUtils.damp(this.buildCamTarget.x, this.manualPos.x, 3.2, safeDt);
        this.buildCamTarget.z = THREE.MathUtils.damp(this.buildCamTarget.z, this.manualPos.z, 3.2, safeDt);
        this.birdEyeTargetX = this.buildCamTarget.x;
        this.birdEyeTargetZ = this.buildCamTarget.z;
      }
    }
  }

  public releaseManualNudge(): void {
    if (this.manualNudgeActive) {
      this.manualNudgeActive = false;
    }
  }

  public isManualNudging(): boolean {
    return this.manualNudgeActive;
  }

  /**
   * Computes live magnetic snap & ghost preview transform from current pointer ray.
   */
  public updateAim(
    camera: THREE.Camera,
    heroX: number,
    heroY: number,
    heroZ: number,
    heroYaw: number
  ): void {
    if (!this.active) return;
    this.lastCamera = camera;

    const ndcX = this.hasPointerAim ? this.lastNdcX : 0;
    const ndcY = this.hasPointerAim ? this.lastNdcY : -0.05;
    _ndcVec.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndcVec, camera);

    // If actively dragging a 3D resize or move gizmo handle, keep handles bright & hide placement ghost
    if (this.activeDragHandle || this.activeMoveHandle) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      return;
    }

    // Check hover on visible 3D Move Gizmo handles
    if (this.moveMode && this.selectedMoveId && this.moveGizmoGroup.visible) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      const mHits = _raycaster.intersectObjects(this.movePickMeshes, false);
      const nextMoveHover =
        mHits.length > 0
          ? ((mHits[0].object.userData.moveHandleKind as MoveHandleKind | undefined) ?? null)
          : null;
      if (nextMoveHover !== this.hoveredMoveHandle) {
        this.hoveredMoveHandle = nextMoveHover;
      }
      this.updateMoveGizmo();
      return;
    } else if (this.hoveredMoveHandle !== null) {
      this.hoveredMoveHandle = null;
    }

    // Check hover on visible 3D roof resize handles (works right after placing a roof OR in Resize Mode!)
    if (!this.removeMode && !this.copyMode && this.selectedRoofId && this.resizeHandlesGroup.visible) {
      const visiblePicks = this.handlePickMeshes.filter((m) => m.visible);
      const handleHits = _raycaster.intersectObjects(visiblePicks, false);
      const nextHover =
        handleHits.length > 0
          ? ((handleHits[0].object.userData.roofHandleKind as RoofHandleKind | undefined) ?? null)
          : null;
      if (nextHover !== this.hoveredHandleKind) {
        this.hoveredHandleKind = nextHover;
        this.updateResizeHandles();
      }
      if (nextHover) {
        if (this.ghostGroup) this.ghostGroup.visible = false;
        this.alignRing.visible = false;
        return;
      }
    } else if (this.hoveredHandleKind !== null) {
      this.hoveredHandleKind = null;
      this.updateResizeHandles();
    }

    // Navigate / Deselect mode: keep scene uncluttered so player can orbit, pan & zoom freely
    if (this.navigateMode) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      this.removeOutline.visible = false;
      this.copyOutline.visible = false;
      if (this.hoveredHandleKind !== null) {
        this.hoveredHandleKind = null;
        this.updateResizeHandles();
      }
      return;
    }

    // Resize Roof Mode: hide placement ghost so player can cleanly pick & drag any architectural piece
    if (this.resizeMode) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      return;
    }

    // Copy-Pick Eyedropper Mode hover raycast
    if (this.copyMode) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.alignRing.visible = false;
      const hits = _raycaster.intersectObjects(this.proxyMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.playerBuiltPieceId as string | undefined;
        const entry = hitId ? this.entries.get(hitId) : undefined;
        if (hitId && entry) {
          if (this.hoveredCopyId !== hitId) {
            this.hoveredCopyId = hitId;
            this.emitHud();
          }
          _tmpBox.setFromObject(entry.mesh);
          const size = _tmpBox.getSize(_tmpVec);
          const center = _tmpBox.getCenter(_hitPoint);
          this.copyOutline.position.copy(center);
          this.copyOutline.scale.set(
            Math.max(0.4, size.x + 0.14),
            Math.max(0.4, size.y + 0.14),
            Math.max(0.4, size.z + 0.14)
          );
          this.copyOutline.visible = true;
          return;
        }
      }
      if (this.hoveredCopyId !== null) {
        this.hoveredCopyId = null;
        this.emitHud();
      }
      this.copyOutline.visible = false;
      return;
    }
    this.copyOutline.visible = false;

    // Handle Remove Mode hover raycast
    if (this.removeMode) {
      const hits = _raycaster.intersectObjects(this.proxyMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.playerBuiltPieceId as string | undefined;
        const entry = hitId ? this.entries.get(hitId) : undefined;
        if (hitId && entry) {
          if (this.hoveredRemoveId !== hitId) {
            this.hoveredRemoveId = hitId;
            this.emitHud();
          }
          _tmpBox.setFromObject(entry.mesh);
          const size = _tmpBox.getSize(_tmpVec);
          const center = _tmpBox.getCenter(_hitPoint);
          this.removeOutline.position.copy(center);
          this.removeOutline.scale.set(
            Math.max(0.4, size.x + 0.14),
            Math.max(0.4, size.y + 0.14),
            Math.max(0.4, size.z + 0.14)
          );
          this.removeOutline.visible = true;
          return;
        }
      }
      if (this.hoveredRemoveId !== null) {
        this.hoveredRemoveId = null;
        this.emitHud();
      }
      this.removeOutline.visible = false;
      return;
    }

    const def = COTTAGE_PIECE_BY_ID[this.selectedPieceId];
    if (!def) return;

    // Keyboard Exact-Placement Mode: hold exact manualPos without magnetic snap fighting the player
    if (this.manualNudgeActive) {
      const mx = this.manualPos.x;
      const my = this.manualPos.y;
      const mz = this.manualPos.z;
      const gy = this.cb.sampleGroundY(mx, mz);
      const isUpper = my > gy + 1.15;
      let status: 'valid' | 'blocked' | 'insufficient' = 'valid';
      let reason: string | null = `Exact position (Height ${(my - gy).toFixed(1)}m) · Space or Click to place`;

      if (this.config.economyMode === 'gatherResources') {
        const afford = this.cb.canAfford(def.costs);
        if (!afford.ok) {
          status = 'insufficient';
          reason = afford.missingText ?? 'Not enough resources';
        }
      }

      const prevStatus = this.ghostTransform.status;
      const prevReason = this.ghostTransform.reason;
      const prevUpper = this.ghostTransform.isUpperStory;
      this.ghostTransform = {
        x: mx,
        y: my,
        z: mz,
        rotationDeg: this.rotationDeg,
        slopeRad: 0,
        valid: status === 'valid',
        status,
        reason,
        snappedLabel: reason,
        isUpperStory: isUpper || undefined,
      };

      this.ensureGhostMesh(prevUpper !== this.ghostTransform.isUpperStory);
      if (this.ghostGroup) {
        this.ghostGroup.visible = true;
        this.ghostGroup.position.set(mx, my, mz);
        this.ghostGroup.rotation.y = (this.rotationDeg * Math.PI) / 180;
        const targetMat = status === 'valid' ? this.ghostMatValid : this.ghostMatInvalid;
        this.ghostGroup.traverse((c) => {
          const mesh = c as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.material = targetMat;
          }
        });
      }

      const ringScale = Math.max(0.55, Math.max(def.footprint[0], def.footprint[2]) * 0.56);
      this.alignRing.position.set(mx, my + 0.04, mz);
      this.alignRing.scale.setScalar(ringScale);
      (this.alignRing.material as THREE.MeshBasicMaterial).color.set(
        status === 'valid' ? '#F2B857' : '#E05A47'
      );
      this.alignRing.visible = true;

      if (prevStatus !== status || prevReason !== reason) {
        this.emitHud();
      }
      return;
    }

    // Direct 3D roof-slope raycast for dormers, chimneys, turrets & cupolas so they seat/autofill onto any built roof!
    let roofSlopeHit: {
      roofEntry: PlacedEntry;
      point: THREE.Vector3;
    } | null = null;

    if (this.isRoofAttachmentPiece(def.id)) {
      const roofMeshRoots: THREE.Object3D[] = [];
      this.entries.forEach((e) => {
        if (this.isRoofSurfaceHost(e.piece)) {
          e.mesh.userData.__attachRoofId = e.piece.id;
          roofMeshRoots.push(e.mesh);
        }
      });
      if (roofMeshRoots.length > 0) {
        const rHits = _raycaster.intersectObjects(roofMeshRoots, true);
        const maxRoofHit = this.isCameraDetached() ? 64 : 24;
        if (rHits.length > 0 && rHits[0].distance < maxRoofHit) {
          let obj: THREE.Object3D | null = rHits[0].object;
          let foundId: string | null = null;
          while (obj) {
            if (typeof obj.userData.__attachRoofId === 'string') {
              foundId = obj.userData.__attachRoofId;
              break;
            }
            obj = obj.parent;
          }
          const roofEntry = foundId ? this.entries.get(foundId) : undefined;
          if (roofEntry) {
            // For conicalTurretRoof, let crowning a nearby cottageTurret take priority over roof-cupola placement
            let turretTakesPriority = false;
            if (def.id === 'conicalTurretRoof') {
              this.entries.forEach((te) => {
                if (te.piece.pieceId !== 'cottageTurret') return;
                const d = Math.hypot(rHits[0].point.x - te.piece.worldPos[0], rHits[0].point.z - te.piece.worldPos[2]);
                if (d < 2.2) turretTakesPriority = true;
              });
            }
            if (!turretTakesPriority) {
              roofSlopeHit = { roofEntry, point: rHits[0].point.clone() };
            }
          }
        }
      }
    }

    // Placement Mode: raycast against placed pieces first, then ground plane
    const pieceHits = roofSlopeHit ? [] : _raycaster.intersectObjects(this.proxyMeshes, false);
    const detached = this.isCameraDetached();
    let aimX = detached ? this.buildCamTarget.x : heroX + Math.sin(heroYaw) * 4.2;
    let aimZ = detached ? this.buildCamTarget.z : heroZ + Math.cos(heroYaw) * 4.2;
    let aimY = this.cb.sampleGroundY(aimX, aimZ);
    let hitEntry: PlacedEntry | null = null;
    let hitNormal: THREE.Vector3 | null = null;

    const maxPieceHit = detached ? 64 : 24;
    if (roofSlopeHit) {
      hitEntry = roofSlopeHit.roofEntry;
      aimX = roofSlopeHit.point.x;
      aimY = roofSlopeHit.point.y;
      aimZ = roofSlopeHit.point.z;
    } else if (pieceHits.length > 0 && pieceHits[0].distance < maxPieceHit) {
      const hitId = pieceHits[0].object.userData.playerBuiltPieceId as string | undefined;
      hitEntry = hitId ? (this.entries.get(hitId) ?? null) : null;
      aimX = pieceHits[0].point.x;
      aimY = pieceHits[0].point.y;
      aimZ = pieceHits[0].point.z;
      if (pieceHits[0].face) {
        hitNormal = pieceHits[0].face.normal.clone();
      }
    } else {
      const refGround = detached
        ? this.cb.sampleGroundY(this.buildCamTarget.x, this.buildCamTarget.z)
        : heroY;
      _groundPlane.set(new THREE.Vector3(0, 1, 0), -refGround);
      const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
      if (hit) {
        aimX = _hitPoint.x;
        aimZ = _hitPoint.z;
        // Refine against real undulating terrain height via 2 quick iterations
        for (let iter = 0; iter < 2; iter++) {
          const gy = this.cb.sampleGroundY(aimX, aimZ);
          _groundPlane.constant = -gy;
          if (_raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
            aimX = _hitPoint.x;
            aimZ = _hitPoint.z;
          }
        }
        aimY = this.cb.sampleGroundY(aimX, aimZ);
      } else {
        _rayOrigin.copy(_raycaster.ray.origin);
        _rayDir.copy(_raycaster.ray.direction);
        aimX = detached ? this.buildCamTarget.x : heroX + Math.sin(heroYaw) * 4.2;
        aimZ = detached ? this.buildCamTarget.z : heroZ + Math.cos(heroYaw) * 4.2;
        aimY = this.cb.sampleGroundY(aimX, aimZ);
      }
    }

    // Clamp max reach around active camera focus so pieces never fly off into the horizon
    const anchorX = detached ? this.buildCamTarget.x : heroX;
    const anchorZ = detached ? this.buildCamTarget.z : heroZ;
    const maxReach = detached ? Math.max(26, this.buildCamDistance * 1.45) : 16.5;
    const dxReach = aimX - anchorX;
    const dzReach = aimZ - anchorZ;
    const distReach = Math.hypot(dxReach, dzReach);
    if (distReach > maxReach && !roofSlopeHit) {
      aimX = anchorX + (dxReach / distReach) * maxReach;
      aimZ = anchorZ + (dzReach / distReach) * maxReach;
      aimY = this.cb.sampleGroundY(aimX, aimZ);
    }

    const snapped = this.computeSnappedTransform(
      def.id,
      aimX,
      aimY,
      aimZ,
      hitEntry,
      hitNormal,
      roofSlopeHit,
      _raycaster.ray
    );

    // Check validity (not overlapping hero closely when camera is attached, affordability in gatherResources)
    let status: 'valid' | 'blocked' | 'insufficient' = 'valid';
    let reason: string | null = snapped.snappedLabel;

    if (def.isSolid && !detached && !snapped.attachedToRoofId) {
      const heroDist = Math.hypot(snapped.x - heroX, snapped.z - heroZ);
      const minClear = Math.min(0.85, Math.max(def.footprint[0], def.footprint[2]) * 0.28);
      if (heroDist < minClear && Math.abs(snapped.y - heroY) < 1.6) {
        status = 'blocked';
        reason = 'Step back slightly to place here';
      }
    }

    if (status === 'valid' && this.config.economyMode === 'gatherResources') {
      const afford = this.cb.canAfford(def.costs);
      if (!afford.ok) {
        status = 'insufficient';
        reason = afford.missingText ?? 'Not enough resources';
      }
    }

    const prevStatus = this.ghostTransform.status;
    const prevReason = this.ghostTransform.reason;
    const prevUpper = this.ghostTransform.isUpperStory;
    const prevDimsKey = this.ghostTransform.customDimensions
      ? `${this.ghostTransform.customDimensions.width}:${this.ghostTransform.customDimensions.length}:${this.ghostTransform.customDimensions.height}`
      : '';
    const nextDimsKey = snapped.customDimensions
      ? `${snapped.customDimensions.width}:${snapped.customDimensions.length}:${snapped.customDimensions.height}`
      : '';
    const prevDropKey = `${this.ghostTransform.roofDropDepth ?? 0}:${this.ghostTransform.roofWingMaterial ?? ''}`;
    const nextDropKey = `${snapped.roofDropDepth ?? 0}:${snapped.roofWingMaterial ?? ''}`;
    this.ghostTransform = {
      ...snapped,
      valid: status === 'valid',
      status,
      reason,
    };

    // Update ghost visual (rebuilding when auto-stretch gable wings or turret roof-drop depth change!)
    this.ensureGhostMesh(
      (Math.abs(snapped.slopeRad) > 0.04 && def.snapKind === 'fence') ||
        prevUpper !== snapped.isUpperStory ||
        prevDimsKey !== nextDimsKey ||
        prevDropKey !== nextDropKey
    );
    if (this.ghostGroup) {
      this.ghostGroup.visible = true;
      this.ghostGroup.position.set(snapped.x, snapped.y, snapped.z);
      this.ghostGroup.rotation.y = (snapped.rotationDeg * Math.PI) / 180;
      const targetMat = status === 'valid' ? this.ghostMatValid : this.ghostMatInvalid;
      this.ghostGroup.traverse((c) => {
        const mesh = c as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = targetMat;
        }
      });
    }

    const ringScale = Math.max(0.55, Math.max(def.footprint[0], def.footprint[2]) * 0.56);
    this.alignRing.position.set(snapped.x, snapped.y + 0.04, snapped.z);
    this.alignRing.scale.setScalar(ringScale);
    (this.alignRing.material as THREE.MeshBasicMaterial).color.set(
      status === 'valid' ? '#F2B857' : '#E05A47'
    );
    this.alignRing.visible = !snapped.attachedToRoofId;

    if (prevStatus !== status || prevReason !== reason) {
      this.emitHud();
    }
  }

  /**
   * Smart magnetic snapping solver across all cottage pieces, including multi-story wall/half-wall
   * stacking, dynamic roofline heights, and click-anywhere roof dormers/windows.
   */
  private computeSnappedTransform(
    pieceId: CottagePieceId,
    rawX: number,
    rawY: number,
    rawZ: number,
    hitEntry: PlacedEntry | null,
    _hitNormal: THREE.Vector3 | null,
    roofSlopeHit: { roofEntry: PlacedEntry; point: THREE.Vector3 } | null = null,
    aimRay: THREE.Ray | null = null
  ): Omit<GhostTransform, 'valid' | 'status' | 'reason'> {
    const def = COTTAGE_PIECE_BY_ID[pieceId];
    const groundY = this.cb.sampleGroundY(rawX, rawZ);
    const elevOffset = this.getElevationOffsetMeters();
    let x = rawX;
    let y = groundY + elevOffset;
    let z = rawZ;
    let rotDeg = this.rotationDeg;
    let slopeRad = 0;
    let snappedLabel: string | null = this.elevationStep > 0 ? this.getStackLevelLabel() : null;
    let isUpperStory = this.elevationStep > 0;
    let attachedToRoofId: string | undefined;
    let attachedToTurretId: string | undefined;
    let roofAttachAnchor: PlayerBuiltPiece['roofAttachAnchor'] | undefined;
    let inheritedMaterial: BuildingMaterialId | undefined;
    let customDimensions: { width: number; length: number; height: number } | undefined;
    let roofWingMaterial: BuildingMaterialId | undefined;
    let roofDropDepth: number | undefined;

    const useSnap = !this.freePlace;
    const allEntries = Array.from(this.entries.values());

    // Helper: effective stackable top of a wall piece (taller doorway lintels keep 1-story eave line aligned!)
    const getWallTopHeight = (e: PlacedEntry): number => {
      const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
      if (!eDef) return 2.15;
      if (eDef.isDoor) return Math.min(eDef.footprint[1], 2.15);
      return eDef.footprint[1];
    };

    // Helper: find tallest existing wall sitting at (cx, cz) within tolerance
    const findTopWallAt = (cx: number, cz: number, tol = 0.65): { entry: PlacedEntry; topY: number } | null => {
      let best: { entry: PlacedEntry; topY: number } | null = null;
      for (const e of allEntries) {
        const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
        if (!eDef || eDef.snapKind !== 'wall') continue;
        if (Math.hypot(e.piece.worldPos[0] - cx, e.piece.worldPos[2] - cz) <= tol) {
          const topY = e.piece.worldPos[1] + getWallTopHeight(e);
          if (!best || topY > best.topY) {
            best = { entry: e, topY };
          }
        }
      }
      return best;
    };

    // Helper: check if a wall already occupies exact 3D slot (cx, cy, cz)
    const hasWallAt3D = (cx: number, cy: number, cz: number): boolean => {
      for (const e of allEntries) {
        const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
        if (!eDef || eDef.snapKind !== 'wall') continue;
        if (
          Math.hypot(e.piece.worldPos[0] - cx, e.piece.worldPos[2] - cz) <= 0.58 &&
          Math.abs(e.piece.worldPos[1] - cy) <= 0.55
        ) {
          return true;
        }
      }
      return false;
    };

    // Helper: find highest wall top within radius (so roofs land on top of 1-story, 1.5-story, or 2+ story walls!)
    const findHighestWallTopNear = (cx: number, cz: number, radius = 3.4): number | null => {
      let maxTop: number | null = null;
      for (const e of allEntries) {
        const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
        if (!eDef || eDef.snapKind !== 'wall') continue;
        if (Math.hypot(e.piece.worldPos[0] - cx, e.piece.worldPos[2] - cz) <= radius) {
          const topY = e.piece.worldPos[1] + getWallTopHeight(e);
          if (maxTop === null || topY > maxTop) maxTop = topY;
        }
      }
      return maxTop;
    };

    // 0. Click-anywhere roof attachment (Dormers, Chimneys, Roof Turrets & Cupolas) with automatic downward roof-drop autofill!
    if (this.isRoofAttachmentPiece(pieceId) && roofSlopeHit) {
      const roofEntry = roofSlopeHit.roofEntry;
      const dims = this.getRoofDims(roofEntry.piece);
      const metrics = roofEntry.mesh.userData.roofMetrics as RoofMetrics | undefined;
      const [rx, , rz] = roofEntry.piece.worldPos;
      const rYaw = (roofEntry.piece.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rYaw);
      const sin = Math.sin(rYaw);
      const relX = roofSlopeHit.point.x - rx;
      const relZ = roofSlopeHit.point.z - rz;
      const lx = relX * cos - relZ * sin;
      const lz = relX * sin + relZ * cos;

      if (metrics?.kind === 'conical' || roofEntry.piece.pieceId === 'conicalTurretRoof') {
        const radius = metrics?.radius ?? dims.width * 0.52;
        const localAngle = Math.atan2(lz, lx);
        const vSlope = THREE.MathUtils.clamp(Math.hypot(lx, lz) / Math.max(0.4, radius), 0.16, 0.78);
        roofAttachAnchor = { side: 1, uLength: localAngle, vSlope };
      } else if (roofEntry.piece.pieceId === 'cottageGable') {
        const halfSpan = metrics?.halfSpan ?? dims.width * 0.5 + 0.14;
        const side: 1 | -1 = lx >= 0 ? 1 : -1;
        const vSlope = THREE.MathUtils.clamp(Math.abs(lx) / Math.max(0.4, halfSpan), 0.08, 0.75);
        const lenSpan = Math.max(0.4, dims.length - 0.5);
        const fracZ = THREE.MathUtils.clamp((lz + dims.length - 0.25) / lenSpan, 0, 1);
        const uLength = -0.88 + fracZ * 1.76;
        roofAttachAnchor = { side, uLength, vSlope };
      } else {
        const halfSpan = metrics?.halfSpan ?? dims.width * 0.5 + 0.16;
        const halfLen = Math.max(0.4, dims.length * 0.5);
        const side: 1 | -1 = lx >= 0 ? 1 : -1;
        const vSlope = THREE.MathUtils.clamp(Math.abs(lx) / Math.max(0.4, halfSpan), 0.08, 0.75);
        const uLength = THREE.MathUtils.clamp(lz / halfLen, -0.78, 0.78);
        roofAttachAnchor = { side, uLength, vSlope };
      }

      attachedToRoofId = roofEntry.piece.id;
      if (
        (pieceId === 'eyebrowDormer' || pieceId === 'roofGableWindow' || pieceId === 'conicalTurretRoof') &&
        def.allowedMaterials.includes(roofEntry.piece.material)
      ) {
        inheritedMaterial = roofEntry.piece.material;
      }
      const pose = this.computeRoofAttachmentWorldPose(roofEntry, pieceId, roofAttachAnchor, this.rotationDeg);
      const turretDefaultDims =
        pieceId === 'cottageTurret'
          ? { width: 2.3, length: 2.3, height: 1.95 }
          : pieceId === 'conicalTurretRoof'
          ? { width: 2.3, length: 2.3, height: 2.15 }
          : undefined;
      return {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        rotationDeg: pose.rotationDeg,
        slopeRad: 0,
        snappedLabel:
          pieceId === 'cottageTurret'
            ? 'Fitted to rooftop · drag golden diamond to pull taller'
            : pieceId === 'stoneChimney'
            ? 'Fitted downward to rooftop'
            : pieceId === 'conicalTurretRoof'
            ? 'Cupola fitted to rooftop'
            : 'Merged into roof slope',
        isUpperStory: true,
        attachedToRoofId,
        roofAttachAnchor,
        inheritedMaterial,
        customDimensions: turretDefaultDims,
        roofDropDepth: pose.roofDropDepth,
      };
    }

    if (useSnap) {
      if (def.snapKind === 'foundation') {
        // Snap 2.0m edge-to-edge against nearest existing foundation
        let bestDist = 2.6;
        for (const e of allEntries) {
          if (e.piece.pieceId !== 'cottageFoundation') continue;
          const [fx, fy, fz] = e.piece.worldPos;
          const fYaw = (e.piece.rotationDeg * Math.PI) / 180;
          const cos = Math.cos(fYaw);
          const sin = Math.sin(fYaw);
          const candidates: [number, number][] = [
            [2.0, 0],
            [-2.0, 0],
            [0, 2.0],
            [0, -2.0],
          ];
          for (const [lx, lz] of candidates) {
            const cx = fx + lx * cos + lz * sin;
            const cz = fz - lx * sin + lz * cos;
            const d = Math.hypot(rawX - cx, rawZ - cz);
            if (d < bestDist) {
              bestDist = d;
              x = cx;
              z = cz;
              y = fy + elevOffset;
              rotDeg = e.piece.rotationDeg;
              snappedLabel = 'Snapped to plinth edge';
            }
          }
        }
      } else if (def.snapKind === 'wall') {
        const isHalfPiece = pieceId === 'cottageHalfWall' || pieceId === 'cottageLoftWindow';
        const myH = def.footprint[1];
        let lockedWallSnap = false;

        // 0A. Direct hit on ANY existing wall always stacks cleanly onto the top of that wall column!
        if (hitEntry) {
          const hitDef = COTTAGE_PIECE_BY_ID[hitEntry.piece.pieceId];
          if (hitDef && hitDef.snapKind === 'wall') {
            const stack = findTopWallAt(hitEntry.piece.worldPos[0], hitEntry.piece.worldPos[2]);
            const topWall = stack ? stack.entry : hitEntry;
            const topY = stack ? stack.topY : hitEntry.piece.worldPos[1] + hitDef.footprint[1];
            x = topWall.piece.worldPos[0];
            z = topWall.piece.worldPos[2];
            y = topY;
            rotDeg = topWall.piece.rotationDeg;
            isUpperStory = true;
            snappedLabel = isHalfPiece
              ? 'Stacked half-wall on upper level'
              : 'Stacked on upper level';
            lockedWallSnap = true;
          }
        }

        // 0B. 3D Ray-to-Upper-Slot Snap: aiming in the air right above ANY 1st-story wall OR beside
        // an existing 2nd-story wall immediately locks onto that open upper-level slot from ANY side!
        if (!lockedWallSnap && aimRay) {
          interface WallSlotCandidate {
            sx: number;
            sy: number;
            sz: number;
            rot: number;
            label: string;
          }
          const slots: WallSlotCandidate[] = [];
          const seenCols: [number, number][] = [];

          for (const e of allEntries) {
            const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
            if (!eDef || eDef.snapKind !== 'wall') continue;
            const [wx, wy, wz] = e.piece.worldPos;

            // Add top-of-column stack slot once per wall column
            if (!seenCols.some(([cx, cz]) => Math.hypot(cx - wx, cz - wz) <= 0.55)) {
              seenCols.push([wx, wz]);
              const stack = findTopWallAt(wx, wz);
              if (stack) {
                slots.push({
                  sx: stack.entry.piece.worldPos[0],
                  sy: stack.topY,
                  sz: stack.entry.piece.worldPos[2],
                  rot: stack.entry.piece.rotationDeg,
                  label: isHalfPiece
                    ? 'Stacked half-wall on upper level'
                    : 'Stacked on upper level',
                });
              }
            }

            // Also add open neighbor continuation slots around existing upper-story walls
            if (e.piece.isUpperStory) {
              const wYaw = (e.piece.rotationDeg * Math.PI) / 180;
              const cos = Math.cos(wYaw);
              const sin = Math.sin(wYaw);
              const neighbors: [number, number, number][] = [
                [2.0, 0, 0],
                [-2.0, 0, 0],
                [1.0, 1.0, 90],
                [-1.0, 1.0, 270],
                [1.0, -1.0, 90],
                [-1.0, -1.0, 270],
              ];
              for (const [lx, lz, addDeg] of neighbors) {
                const cx = wx + lx * cos + lz * sin;
                const cz = wz - lx * sin + lz * cos;
                if (!hasWallAt3D(cx, wy, cz)) {
                  slots.push({
                    sx: cx,
                    sy: wy,
                    sz: cz,
                    rot: (e.piece.rotationDeg + addDeg) % 360,
                    label: 'Snapped to upper level wall',
                  });
                }
              }
            }
          }

          let bestScore = Infinity;
          let bestSlot: WallSlotCandidate | null = null;
          const maxRayDist = this.isCameraDetached() ? 64 : 24;
          for (const slot of slots) {
            _tmpVec.set(slot.sx, slot.sy + myH * 0.5, slot.sz);
            const toCenterX = _tmpVec.x - aimRay.origin.x;
            const toCenterY = _tmpVec.y - aimRay.origin.y;
            const toCenterZ = _tmpVec.z - aimRay.origin.z;
            const along =
              toCenterX * aimRay.direction.x +
              toCenterY * aimRay.direction.y +
              toCenterZ * aimRay.direction.z;
            if (along <= 0.4 || along > maxRayDist) continue;
            const perp = aimRay.distanceToPoint(_tmpVec);
            if (perp < 0.96) {
              const score = perp + along * 0.012;
              if (score < bestScore) {
                bestScore = score;
                bestSlot = slot;
              }
            }
          }

          if (bestSlot) {
            x = bestSlot.sx;
            y = bestSlot.sy;
            z = bestSlot.sz;
            rotDeg = bestSlot.rot;
            isUpperStory = true;
            snappedLabel = bestSlot.label;
            lockedWallSnap = true;
          }
        }

        // 1. Snap onto nearest foundation's 4 perimeter edges (and auto-stack if a wall already sits on that edge!)
        if (!lockedWallSnap) {
          let bestDist = 1.75;
          for (const e of allEntries) {
            if (e.piece.pieceId !== 'cottageFoundation') continue;
            const [fx, fy, fz] = e.piece.worldPos;
            const fYaw = (e.piece.rotationDeg * Math.PI) / 180;
            const cos = Math.cos(fYaw);
            const sin = Math.sin(fYaw);
            const edges: [number, number, number][] = [
              [0, 1.0, 0],
              [0, -1.0, 180],
              [1.0, 0, 90],
              [-1.0, 0, 270],
            ];
            for (const [lx, lz, addDeg] of edges) {
              const cx = fx + lx * cos + lz * sin;
              const cz = fz - lx * sin + lz * cos;
              const d = Math.hypot(rawX - cx, rawZ - cz);
              if (d < bestDist) {
                bestDist = d;
                x = cx;
                z = cz;
                const existingStack = findTopWallAt(cx, cz);
                if (this.elevationStep > 0) {
                  y = fy + 0.34 + elevOffset;
                  isUpperStory = true;
                  rotDeg = (e.piece.rotationDeg + addDeg) % 360;
                  snappedLabel = `Upper level (${this.getStackLevelLabel()})`;
                } else if (existingStack) {
                  y = existingStack.topY;
                  isUpperStory = true;
                  rotDeg = existingStack.entry.piece.rotationDeg;
                  snappedLabel = isHalfPiece
                    ? 'Stacked half-wall on upper level'
                    : 'Stacked on upper level';
                } else {
                  y = fy + 0.34;
                  isUpperStory = false;
                  rotDeg = (e.piece.rotationDeg + addDeg) % 360;
                  snappedLabel = 'Snapped to cottage plinth';
                }
                lockedWallSnap = true;
              }
            }
          }
        }

        // 2. Snap end-to-end, corner, or stacked onto any existing wall (works even without foundations!)
        if (!lockedWallSnap) {
          let bestDist = 1.75;
          for (const e of allEntries) {
            const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
            if (!eDef || eDef.snapKind !== 'wall') continue;
            const [wx, wy, wz] = e.piece.worldPos;
            const wYaw = (e.piece.rotationDeg * Math.PI) / 180;
            const cos = Math.cos(wYaw);
            const sin = Math.sin(wYaw);
            const candidates: [number, number, number][] = [
              [0, 0, 0],
              [2.0, 0, 0],
              [-2.0, 0, 0],
              [1.0, 1.0, 90],
              [-1.0, 1.0, 270],
              [1.0, -1.0, 90],
              [-1.0, -1.0, 270],
            ];
            for (const [lx, lz, addDeg] of candidates) {
              const cx = wx + lx * cos + lz * sin;
              const cz = wz - lx * sin + lz * cos;
              const d = Math.hypot(rawX - cx, rawZ - cz);
              if (d < bestDist) {
                bestDist = d;
                x = cx;
                z = cz;
                const existingAtSpot = findTopWallAt(cx, cz);
                if (existingAtSpot) {
                  y = existingAtSpot.topY;
                  isUpperStory = true;
                  rotDeg = existingAtSpot.entry.piece.rotationDeg;
                  snappedLabel = isHalfPiece
                    ? 'Stacked half-wall on upper level'
                    : 'Stacked on upper level';
                } else {
                  y = wy + (e.piece.isUpperStory ? 0 : elevOffset);
                  isUpperStory = Boolean(e.piece.isUpperStory) || this.elevationStep > 0;
                  rotDeg = (e.piece.rotationDeg + addDeg) % 360;
                  snappedLabel = isUpperStory ? 'Snapped to upper wall' : 'Snapped to wall corner';
                }
              }
            }
          }
        }
      } else if (def.snapKind === 'turret') {
        let bestDist = 2.0;
        for (const e of allEntries) {
          if (e.piece.pieceId !== 'cottageFoundation') continue;
          const [fx, fy, fz] = e.piece.worldPos;
          const fYaw = (e.piece.rotationDeg * Math.PI) / 180;
          const cos = Math.cos(fYaw);
          const sin = Math.sin(fYaw);
          const corners: [number, number][] = [
            [1.15, 1.15],
            [-1.15, 1.15],
            [1.15, -1.15],
            [-1.15, -1.15],
          ];
          for (const [lx, lz] of corners) {
            const cx = fx + lx * cos + lz * sin;
            const cz = fz - lx * sin + lz * cos;
            const d = Math.hypot(rawX - cx, rawZ - cz);
            if (d < bestDist) {
              bestDist = d;
              x = cx;
              z = cz;
              y = Math.min(fy, this.cb.sampleGroundY(cx, cz));
              snappedLabel = 'Snapped to cottage corner';
            }
          }
        }
      } else if (def.snapKind === 'turretRoof') {
        // Snap cleanly onto the peak of nearest round turret (respecting resized turret height & diameter),
        // or fallback onto nearest main roof peak/slope as a cupola if no turret tower is nearby!
        let bestDist = 3.4;
        let matchedTurret = false;
        for (const e of allEntries) {
          if (e.piece.pieceId !== 'cottageTurret') continue;
          const [tx, ty, tz] = e.piece.worldPos;
          const tDims = this.getRoofDims(e.piece);
          const d = Math.hypot(rawX - tx, rawZ - tz);
          if (d < bestDist) {
            bestDist = d;
            x = tx;
            z = tz;
            y = ty + tDims.height - 0.02;
            rotDeg = e.piece.rotationDeg;
            attachedToTurretId = e.piece.id;
            const capDiam = Number(THREE.MathUtils.clamp(tDims.width * 1.17, 1.55, 6.4).toFixed(2));
            customDimensions = { width: capDiam, length: capDiam, height: 2.38 };
            snappedLabel = 'Crowned on round turret';
            matchedTurret = true;
          }
        }
        if (!matchedTurret) {
          let bestRoofDist = 3.4;
          for (const e of allEntries) {
            if (e.piece.pieceId !== 'mossyThatchRoof' && e.piece.pieceId !== 'scallopedSlateRoof') continue;
            const [rx, , rz] = e.piece.worldPos;
            const d = Math.hypot(rawX - rx, rawZ - rz);
            if (d < bestRoofDist) {
              bestRoofDist = d;
              const anchor: NonNullable<PlayerBuiltPiece['roofAttachAnchor']> = {
                side: 1,
                uLength: 0,
                vSlope: 0.25,
              };
              const pose = this.computeRoofAttachmentWorldPose(e, pieceId, anchor, this.rotationDeg);
              x = pose.x;
              y = pose.y;
              z = pose.z;
              rotDeg = pose.rotationDeg;
              attachedToRoofId = e.piece.id;
              roofAttachAnchor = anchor;
              roofDropDepth = pose.roofDropDepth;
              customDimensions = { width: 2.3, length: 2.3, height: 2.15 };
              if (def.allowedMaterials.includes(e.piece.material)) {
                inheritedMaterial = e.piece.material;
              }
              snappedLabel = 'Cupola fitted to rooftop';
            }
          }
        }
      } else if (def.snapKind === 'roof') {
        if (pieceId === 'eyebrowDormer' || pieceId === 'roofGableWindow') {
          // Fallback if aiming near a roof edge without directly hitting the slope mesh
          let bestDist = 3.2;
          for (const e of allEntries) {
            if (
              e.piece.pieceId !== 'mossyThatchRoof' &&
              e.piece.pieceId !== 'scallopedSlateRoof' &&
              e.piece.pieceId !== 'conicalTurretRoof' &&
              !(e.piece.pieceId === 'cottageGable' && (e.piece.customDimensions?.length ?? 0.52) > 0.65)
            ) {
              continue;
            }
            const [rx, , rz] = e.piece.worldPos;
            const d = Math.hypot(rawX - rx, rawZ - rz);
            if (d < bestDist) {
              bestDist = d;
              const anchor: NonNullable<PlayerBuiltPiece['roofAttachAnchor']> = {
                side: 1,
                uLength: 0,
                vSlope: 0.45,
              };
              const pose = this.computeRoofAttachmentWorldPose(e, pieceId, anchor, this.rotationDeg);
              x = pose.x;
              y = pose.y;
              z = pose.z;
              rotDeg = pose.rotationDeg;
              attachedToRoofId = e.piece.id;
              roofAttachAnchor = anchor;
              roofDropDepth = pose.roofDropDepth;
              if (def.allowedMaterials.includes(e.piece.material)) {
                inheritedMaterial = e.piece.material;
              }
              snappedLabel = 'Merged into roof slope';
            }
          }
        } else if (pieceId === 'stoneChimney') {
          let bestDist = 2.8;
          for (const e of allEntries) {
            const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
            if (!eDef || (!eDef.isRoof && eDef.snapKind !== 'wall')) continue;
            const [rx, ry, rz] = e.piece.worldPos;
            const d = Math.hypot(rawX - rx, rawZ - rz);
            if (d < bestDist) {
              bestDist = d;
              x = rawX;
              z = rawZ;
              y = eDef.isRoof ? ry + 0.12 : ry + getWallTopHeight(e) - 0.8;
              roofDropDepth = 0.75;
              snappedLabel = 'Anchored to cottage roofline';
            }
          }
        } else {
          // Standard thatch / scalloped slate roof / gable snaps onto highest wall story OR main roof eave!
          let bestDist = 2.6;
          let snappedGableOrRoof = false;
          for (const e of allEntries) {
            if (e.piece.pieceId === 'cottageFoundation') {
              const [fx, fy, fz] = e.piece.worldPos;
              const d = Math.hypot(rawX - fx, rawZ - fz);
              if (d < bestDist) {
                bestDist = d;
                x = fx;
                z = fz;
                const highestWall = findHighestWallTopNear(fx, fz, 3.4);
                y = (highestWall !== null ? highestWall - 0.04 : fy + 0.34 + 2.1) + elevOffset;
                rotDeg = (e.piece.rotationDeg + this.rotationDeg) % 360;
                snappedLabel = highestWall !== null ? 'Snapped to top roofline' : 'Snapped to cottage eaves';
                snappedGableOrRoof = true;
              }
            } else {
              const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
              if (eDef && eDef.snapKind === 'wall') {
                const [wx, wy, wz] = e.piece.worldPos;
                const d = Math.hypot(rawX - wx, rawZ - wz);
                if (d < bestDist) {
                  bestDist = d;
                  x = wx;
                  z = wz;
                  if (pieceId === 'cottageGable') {
                    rotDeg = e.piece.rotationDeg;
                  }
                  const highestAtWall = findHighestWallTopNear(wx, wz, 2.2);
                  y = (highestAtWall !== null ? highestAtWall - 0.04 : wy + getWallTopHeight(e) - 0.04) + elevOffset;
                  snappedLabel = 'Snapped onto top wall';
                  snappedGableOrRoof = true;
                }
              }
            }
          }

          // For cottageGable, also allow snapping straight onto a main roof's side eave if no wall was right under the cursor!
          if (pieceId === 'cottageGable' && !snappedGableOrRoof) {
            let bestEaveDist = 3.0;
            for (const e of allEntries) {
              if (e.piece.pieceId !== 'mossyThatchRoof' && e.piece.pieceId !== 'scallopedSlateRoof') continue;
              const rDims = this.getRoofDims(e.piece);
              const [rx, ry, rz] = e.piece.worldPos;
              const rYaw = (e.piece.rotationDeg * Math.PI) / 180;
              const rCos = Math.cos(rYaw);
              const rSin = Math.sin(rYaw);
              const relX = rawX - rx;
              const relZ = rawZ - rz;
              const lx = relX * rCos - relZ * rSin;
              const lz = relX * rSin + relZ * rCos;

              // Nearest point on either side eave (±rDims.width/2 along X) or gable end (±rDims.length/2 along Z)
              const sideX = lx >= 0 ? 1 : -1;
              const clampedZ = THREE.MathUtils.clamp(lz, -rDims.length * 0.45, rDims.length * 0.45);
              const eaveLX = sideX * (rDims.width * 0.5);
              const exW = rx + eaveLX * rCos + clampedZ * rSin;
              const ezW = rz - eaveLX * rSin + clampedZ * rCos;
              const dSide = Math.hypot(rawX - exW, rawZ - ezW);
              if (dSide < bestEaveDist) {
                bestEaveDist = dSide;
                x = exW;
                z = ezW;
                y = ry + elevOffset;
                rotDeg = (e.piece.rotationDeg + (sideX > 0 ? 90 : 270)) % 360;
                snappedLabel = 'Snapped to roof eave';
                snappedGableOrRoof = true;
              }
            }
          }

          // Auto-connect cross-gable wing backward to meet & splice into the nearest main roof!
          if (pieceId === 'cottageGable') {
            const autoFit = this.computeCrossGableAutoConnect(x, y, z, rotDeg, 2.04);
            if (autoFit) {
              y = autoFit.y + elevOffset;
              customDimensions = {
                width: 2.04,
                length: autoFit.length,
                height: autoFit.height,
              };
              roofWingMaterial = autoFit.roofWingMaterial;
              snappedLabel = autoFit.label;
            }
          }
        }
      } else if (def.snapKind === 'porch') {
        // Porch shelter & flagstone steps snap neatly in front of arched/Hobbit doors or plinths!
        let bestDist = 2.6;
        for (const e of allEntries) {
          const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
          if (!eDef || (!eDef.isDoor && e.piece.pieceId !== 'cottageFoundation')) continue;
          const [dx, dy, dz] = e.piece.worldPos;
          const dYaw = (e.piece.rotationDeg * Math.PI) / 180;
          const forwardOffset = pieceId === 'timberPorchShelter' ? 0.96 : 1.15;
          const cx = dx + Math.sin(dYaw) * forwardOffset;
          const cz = dz + Math.cos(dYaw) * forwardOffset;
          const dist = Math.hypot(rawX - cx, rawZ - cz);
          if (dist < bestDist) {
            bestDist = dist;
            x = cx;
            z = cz;
            y = pieceId === 'stonePorchSteps' ? this.cb.sampleGroundY(cx, cz) : dy - (eDef.isDoor ? 0.34 : 0);
            rotDeg = e.piece.rotationDeg;
            snappedLabel = eDef.isDoor ? 'Aligned with cottage doorway' : 'Aligned with cottage plinth';
          }
        }
      } else if (def.snapKind === 'wallAccent') {
        // Flower box, climbing ivy, wall lantern hug the nearest wall surface!
        let bestDist = 2.4;
        const targetList = hitEntry ? [hitEntry, ...allEntries] : allEntries;
        for (const e of targetList) {
          const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
          if (!eDef || (eDef.snapKind !== 'wall' && eDef.snapKind !== 'turret')) continue;
          const [wx, wy, wz] = e.piece.worldPos;
          const d = Math.hypot(rawX - wx, rawZ - wz);
          if (d < bestDist) {
            bestDist = d;
            const wYaw = (e.piece.rotationDeg * Math.PI) / 180;
            const cos = Math.cos(wYaw);
            const sin = Math.sin(wYaw);
            // Determine which side of the wall the aim point is on
            const relX = rawX - wx;
            const relZ = rawZ - wz;
            const localZ = relX * sin + relZ * cos;
            const side = localZ >= 0 ? 1 : -1;
            const offset = eDef.snapKind === 'turret' ? 1.16 : 0.25;
            x = wx + sin * offset * side;
            z = wz + cos * offset * side;
            const hOffset =
              pieceId === 'windowFlowerBox'
                ? 0.92
                : pieceId === 'cottageLantern'
                ? 1.52
                : 0.24;
            y = wy + hOffset;
            rotDeg = side >= 0 ? e.piece.rotationDeg : (e.piece.rotationDeg + 180) % 360;
            snappedLabel = 'Mounted to cottage wall';
            break;
          }
        }
      } else if (def.snapKind === 'fence') {
        // Post-to-post snapping for organically imperfect white picket fences & garden gates!
        const myHalf = def.footprint[0] * 0.5;
        let bestDist = 1.9;
        for (const e of allEntries) {
          const eDef = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
          if (!eDef || eDef.snapKind !== 'fence') continue;
          const [fx, _fy, fz] = e.piece.worldPos;
          const fHalf = eDef.footprint[0] * 0.5;
          const fYaw = (e.piece.rotationDeg * Math.PI) / 180;
          const cos = Math.cos(fYaw);
          const sin = Math.sin(fYaw);
          // End posts of existing fence in world space
          const posts: [number, number, number][] = [
            [fx + fHalf * cos, fz - fHalf * sin, 1],
            [fx - fHalf * cos, fz + fHalf * sin, -1],
          ];
          for (const [px, pz, endSign] of posts) {
            // Try continuing straight OR turning at user rotationDeg
            const userYaw = (this.rotationDeg * Math.PI) / 180;
            const straightX = px + endSign * myHalf * cos;
            const straightZ = pz - endSign * myHalf * sin;
            const dStraight = Math.hypot(rawX - straightX, rawZ - straightZ);
            if (dStraight < bestDist) {
              bestDist = dStraight;
              x = straightX;
              z = straightZ;
              y = this.cb.sampleGroundY(x, z);
              rotDeg = e.piece.rotationDeg;
              snappedLabel = 'Snapped to fence post';
            }

            // Corner turn using current user rotation
            const turnX = px + Math.cos(userYaw) * myHalf;
            const turnZ = pz - Math.sin(userYaw) * myHalf;
            const dTurn = Math.hypot(rawX - turnX, rawZ - turnZ);
            if (dTurn < bestDist) {
              bestDist = dTurn;
              x = turnX;
              z = turnZ;
              y = this.cb.sampleGroundY(x, z);
              rotDeg = this.rotationDeg;
              snappedLabel = 'Snapped fence corner';
            }
          }
        }
      } else if (def.snapKind === 'interior') {
        // Rest cleanly on top of any cottage floor plinth underneath
        const floorY = this.sampleSurfaceY(rawX, rawZ, rawY + 0.5);
        if (floorY !== null) {
          y = floorY;
          snappedLabel = 'Resting on cottage floor';
        }
      }
    } else if (def.snapKind === 'interior') {
      const floorY = this.sampleSurfaceY(rawX, rawZ, rawY + 0.5);
      if (floorY !== null) {
        y = floorY;
      }
    }

    // Compute organic hillside slope for picket fences & garden gates
    if (def.snapKind === 'fence') {
      const yawRad = (rotDeg * Math.PI) / 180;
      const halfW = def.footprint[0] * 0.5;
      const leftX = x - Math.cos(yawRad) * halfW;
      const leftZ = z + Math.sin(yawRad) * halfW;
      const rightX = x + Math.cos(yawRad) * halfW;
      const rightZ = z - Math.sin(yawRad) * halfW;
      const yL = this.cb.sampleGroundY(leftX, leftZ);
      const yR = this.cb.sampleGroundY(rightX, rightZ);
      y = (yL + yR) * 0.5;
      slopeRad = THREE.MathUtils.clamp(Math.atan2(yR - yL, Math.max(0.5, def.footprint[0])), -0.36, 0.36);
    }

    // Apply pasted piece custom dimensions & accents if holding a copied piece
    if (this.activeCustomDimensions && !customDimensions) {
      customDimensions = { ...this.activeCustomDimensions };
    }
    if (this.activeRoofWingMaterial && !roofWingMaterial) {
      roofWingMaterial = this.activeRoofWingMaterial;
    }

    return {
      x,
      y,
      z,
      rotationDeg: rotDeg,
      slopeRad,
      snappedLabel,
      isUpperStory: isUpperStory || undefined,
      attachedToRoofId,
      attachedToTurretId,
      roofAttachAnchor,
      inheritedMaterial,
      customDimensions,
      roofWingMaterial,
      roofDropDepth,
      hasFlowerBox: this.activeHasFlowerBox,
    };
  }

  /**
   * Executes primary click in Build Mode (Copy Pick, Remove, or Place).
   */
  public handlePrimaryClick(): boolean {
    if (!this.active) return false;

    if (this.copyMode) {
      if (!this.hoveredCopyId) return false;
      const entry = this.entries.get(this.hoveredCopyId);
      if (entry && this.copyEntryToClipboard(entry)) {
        this.pasteFromClipboard(false);
        return true;
      }
      return false;
    }

    if (this.removeMode) {
      if (!this.hoveredRemoveId) return false;
      const removed = this.removePieceInternal(this.hoveredRemoveId, true, true);
      if (removed) {
        AudioEngine.playSound('step');
        this.hoveredRemoveId = null;
        this.removeOutline.visible = false;
        this.emitHud();
        return true;
      }
      return false;
    }

    if (this.resizeMode || this.moveMode || this.navigateMode || this.hoveredHandleKind || this.hoveredMoveHandle) {
      return false;
    }

    const def = COTTAGE_PIECE_BY_ID[this.selectedPieceId];
    if (!def) return false;

    if (!this.ghostTransform.valid) {
      if (this.ghostTransform.reason) {
        this.cb.onToast?.(this.ghostTransform.reason);
      }
      AudioEngine.playSound('hurt');
      return false;
    }

    if (this.config.economyMode === 'gatherResources') {
      const ok = this.cb.spendResources(def.costs);
      if (!ok) {
        this.cb.onToast?.('Gather more woodland materials to build this piece.');
        return false;
      }
    }

    const placedMaterial = this.ghostTransform.inheritedMaterial ?? this.selectedMaterial;

    const piece: PlayerBuiltPiece = {
      id: `pb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      pieceId: this.selectedPieceId,
      material: placedMaterial,
      stylePackId: this.stylePackId,
      worldPos: [
        Number(this.ghostTransform.x.toFixed(3)),
        Number(this.ghostTransform.y.toFixed(3)),
        Number(this.ghostTransform.z.toFixed(3)),
      ],
      rotationDeg: Math.round(this.ghostTransform.rotationDeg),
      scale: 1,
      variantSeed: this.variantSeed,
      hasFlowerBox: this.ghostTransform.hasFlowerBox ?? this.activeHasFlowerBox,
      slopeRad: this.ghostTransform.slopeRad
        ? Number(this.ghostTransform.slopeRad.toFixed(4))
        : undefined,
      customDimensions: this.ghostTransform.customDimensions
        ? { ...this.ghostTransform.customDimensions }
        : this.activeCustomDimensions
        ? { ...this.activeCustomDimensions }
        : undefined,
      roofWingMaterial: this.ghostTransform.roofWingMaterial ?? this.activeRoofWingMaterial,
      roofDropDepth: this.ghostTransform.roofDropDepth,
      isUpperStory: this.ghostTransform.isUpperStory || undefined,
      attachedToRoofId: this.ghostTransform.attachedToRoofId,
      attachedToTurretId: this.ghostTransform.attachedToTurretId,
      roofAttachAnchor: this.ghostTransform.roofAttachAnchor,
      placedAt: Date.now(),
    };

    this.spawnPieceEntry(piece, true);
    this.undoStack.push({ type: 'place', piece });
    if (this.undoStack.length > 40) this.undoStack.shift();

    // Auto-select newly placed resizable roofs, cross-gables, and turrets so 3D drag handles appear immediately!
    if (this.isResizableRoof(piece.pieceId)) {
      this.selectedRoofId = piece.id;
      this.updateResizeHandles();
    }

    // Gently advance organic seed so consecutive pieces (especially picket fences!) never look identical
    this.variantSeed = (this.variantSeed % 12) + 1;
    this.ensureGhostMesh(true);

    this.spawnDustBurst(piece.worldPos[0], piece.worldPos[1] + 0.25, piece.worldPos[2], 7);
    AudioEngine.playSound(def.isRoof ? 'whoosh' : 'chime');

    this.saveAll();
    this.recomputeClusters(true);
    this.emitHud();
    return true;
  }

  private spawnPieceEntry(piece: PlayerBuiltPiece, animateIn: boolean): void {
    const def = COTTAGE_PIECE_BY_ID[piece.pieceId];
    if (!def) return;

    const mesh = buildCottagePieceMesh(piece);
    mesh.position.set(piece.worldPos[0], piece.worldPos[1], piece.worldPos[2]);
    mesh.rotation.y = (piece.rotationDeg * Math.PI) / 180;
    if (animateIn) {
      mesh.scale.setScalar(0.86 * (piece.scale || 1));
    }

    const glowMeshes: THREE.Mesh[] = [];
    const lanternLocalOffsets: THREE.Vector3[] = [];
    const bakedLanterns = mesh.userData.bakedLanternOffsets as THREE.Vector3[] | undefined;
    if (bakedLanterns && bakedLanterns.length > 0) {
      for (let i = 0; i < bakedLanterns.length; i++) {
        lanternLocalOffsets.push(bakedLanterns[i].clone());
      }
    }
    const swayNodes: THREE.Object3D[] = [];
    mesh.traverse((child) => {
      if (child.userData?.cottageGlowMesh && (child as THREE.Mesh).isMesh) {
        glowMeshes.push(child as THREE.Mesh);
      }
      if (!bakedLanterns && child.userData?.isLanternSource) {
        const lPos = new THREE.Vector3();
        let cur: THREE.Object3D | null = child;
        while (cur && cur !== mesh) {
          lPos.add(cur.position);
          cur = cur.parent;
        }
        lanternLocalOffsets.push(lPos);
      }
      if (child.userData?.breezeSway) {
        swayNodes.push(child);
      }
    });
    const hearthFireGroup = (mesh.userData.hearthFireGroup as THREE.Group | undefined) ?? null;
    const spinningWaterwheel = (mesh.userData.spinningWaterwheel as THREE.Object3D | undefined) ?? null;
    const bellowsPivot = (mesh.userData.bellowsPivot as THREE.Object3D | undefined) ?? null;
    const fountainStream = (mesh.userData.fountainStream as THREE.Object3D | undefined) ?? null;

    let chimneyWorldPos: THREE.Vector3 | null = null;
    if (def.hasChimneySmoke || typeof mesh.userData.chimneyTopLocalY === 'number') {
      const topY = (mesh.userData.chimneyTopLocalY as number | undefined) ?? def.footprint[1] + 0.15;
      chimneyWorldPos = new THREE.Vector3(
        piece.worldPos[0],
        piece.worldPos[1] + topY * (piece.scale || 1),
        piece.worldPos[2]
      );
    }

    // Invisible proxy box for snappy raycasting (respecting customDimensions for resized roofs & cross-gables!)
    const dims = piece.customDimensions;
    const fw = dims ? dims.width + 0.35 : def.footprint[0];
    const fh = dims ? dims.height + 0.15 : def.footprint[1];
    const fd = dims ? dims.length + 0.25 : def.footprint[2];
    const proxyGeo = new THREE.BoxGeometry(
      Math.max(0.55, fw),
      Math.max(0.45, fh),
      Math.max(0.45, fd)
    );
    const proxy = new THREE.Mesh(proxyGeo, this.sharedProxyMat);
    let pxOff = 0;
    let pzOff = 0;
    if (piece.pieceId === 'cottageGable' && dims && dims.length > 0.68) {
      const localMidZ = (0.2 - dims.length) * 0.5;
      const yRad = (piece.rotationDeg * Math.PI) / 180;
      pxOff = localMidZ * Math.sin(yRad);
      pzOff = localMidZ * Math.cos(yRad);
    }
    proxy.position.set(
      piece.worldPos[0] + pxOff,
      piece.worldPos[1] + Math.max(0.25, fh * 0.5),
      piece.worldPos[2] + pzOff
    );
    proxy.rotation.y = (piece.rotationDeg * Math.PI) / 180;
    proxy.matrixAutoUpdate = false;
    proxy.updateMatrix();
    proxy.userData.playerBuiltPieceId = piece.id;

    this.piecesGroup.add(mesh);
    this.proxyGroup.add(proxy);
    this.proxyMeshes.push(proxy);

    this.entries.set(piece.id, {
      piece,
      mesh,
      proxy,
      baseY: piece.worldPos[1],
      settleT: animateIn ? 0 : 1,
      roofFade: 0,
      glowMeshes,
      lanternLocalOffsets,
      hearthFireGroup,
      spinningWaterwheel,
      bellowsPivot,
      fountainStream,
      swayNodes,
      chimneyWorldPos,
    });
    this.indexCachesDirty = true;
    this.staticBatchDirty = true;
  }

  private removePieceInternal(id: string, refund: boolean, pushUndo: boolean): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;

    const def = COTTAGE_PIECE_BY_ID[entry.piece.pieceId];
    this.spawnDustBurst(entry.piece.worldPos[0], entry.piece.worldPos[1] + 0.35, entry.piece.worldPos[2], 6);

    this.piecesGroup.remove(entry.mesh);
    this.proxyGroup.remove(entry.proxy);
    const idx = this.proxyMeshes.indexOf(entry.proxy);
    if (idx >= 0) this.proxyMeshes.splice(idx, 1);

    disposeObject3D(entry.mesh);
    entry.proxy.geometry.dispose();
    this.entries.delete(id);
    this.openedDoors.delete(id);
    if (this.selectedRoofId === id) {
      this.selectedRoofId = null;
      this.resizeHandlesGroup.visible = false;
    }
    if (this.selectedMoveId === id) {
      this.selectedMoveId = null;
      this.moveGizmoGroup.visible = false;
    }
    this.indexCachesDirty = true;
    this.staticBatchDirty = true;

    if (refund && this.config.economyMode === 'gatherResources' && def) {
      this.cb.refundResources(def.costs);
    }
    if (pushUndo) {
      this.undoStack.push({ type: 'remove', piece: entry.piece });
      if (this.undoStack.length > 40) this.undoStack.shift();
    }

    this.saveAll();
    this.recomputeClusters(false);
    return true;
  }

  private ensureGhostMesh(forceRebuild = false): void {
    const dimsKey = this.ghostTransform.customDimensions
      ? `${this.ghostTransform.customDimensions.width}:${this.ghostTransform.customDimensions.length}:${this.ghostTransform.customDimensions.height}`
      : '';
    const sig = `${this.selectedPieceId}:${this.selectedMaterial}:${this.variantSeed}:${Math.round(
      this.ghostTransform.slopeRad * 20
    )}:${this.ghostTransform.isUpperStory ? 1 : 0}:${dimsKey}:${this.ghostTransform.roofDropDepth ?? 0}:${
      this.ghostTransform.roofWingMaterial ?? ''
    }`;
    if (!forceRebuild && this.ghostGroup && this.ghostSignature === sig) {
      return;
    }
    if (this.ghostGroup) {
      this.rootGroup.remove(this.ghostGroup);
      disposeObject3D(this.ghostGroup);
      this.ghostGroup = null;
    }
    const previewPiece: PlayerBuiltPiece = {
      id: '__ghost__',
      pieceId: this.selectedPieceId,
      material: this.ghostTransform.inheritedMaterial ?? this.selectedMaterial,
      stylePackId: this.stylePackId,
      worldPos: [0, 0, 0],
      rotationDeg: 0,
      scale: 1,
      variantSeed: this.variantSeed,
      hasFlowerBox: this.ghostTransform.hasFlowerBox ?? this.activeHasFlowerBox,
      slopeRad: this.ghostTransform.slopeRad,
      customDimensions: this.ghostTransform.customDimensions ?? this.activeCustomDimensions,
      roofWingMaterial: this.ghostTransform.roofWingMaterial ?? this.activeRoofWingMaterial,
      roofDropDepth: this.ghostTransform.roofDropDepth,
      isUpperStory: this.ghostTransform.isUpperStory,
      attachedToRoofId: this.ghostTransform.attachedToRoofId,
      placedAt: 0,
    };
    const grp = buildCottagePieceMesh(previewPiece);
    grp.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = false;
        m.material = this.ghostMatValid;
      }
    });
    grp.visible = this.active && !this.navigateMode && !this.removeMode && !this.copyMode && !this.resizeMode && !this.moveMode;
    this.ghostGroup = grp;
    this.ghostSignature = sig;
    this.rootGroup.add(grp);
  }

  /**
   * Connected-component solver recognizing cottages, roof groups, and yard completion.
   */
  private recomputeClusters(celebrateNew: boolean): void {
    const structuralEntries: PlacedEntry[] = [];
    const yardEntries: PlacedEntry[] = [];

    this.entries.forEach((e) => {
      const def = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
      if (!def) return;
      if (def.isFloor || def.isPerimeter || def.isRoof || def.hasChimneySmoke || def.snapKind === 'porch') {
        structuralEntries.push(e);
      } else if (def.category === 'yard') {
        yardEntries.push(e);
      }
    });

    const visited = new Set<string>();
    const nextClusters: PlayerCottageCluster[] = [];

    for (let i = 0; i < structuralEntries.length; i++) {
      const seed = structuralEntries[i];
      if (visited.has(seed.piece.id)) continue;

      const queue: PlacedEntry[] = [seed];
      const component: PlacedEntry[] = [];
      visited.add(seed.piece.id);

      while (queue.length > 0) {
        const cur = queue.shift()!;
        component.push(cur);
        const [cx, , cz] = cur.piece.worldPos;
        for (const other of structuralEntries) {
          if (visited.has(other.piece.id)) continue;
          const [ox, , oz] = other.piece.worldPos;
          if (Math.hypot(cx - ox, cz - oz) <= 3.55) {
            visited.add(other.piece.id);
            queue.push(other);
          }
        }
      }

      if (component.length === 0) continue;

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let wallMinX = Infinity;
      let wallMaxX = -Infinity;
      let wallMinZ = Infinity;
      let wallMaxZ = -Infinity;
      let floorY = Infinity;
      let minRoofBaseY = Infinity;
      let maxWallTopY = -Infinity;
      let roofCount = 0;
      let doorCount = 0;
      let structureCount = 0;
      const pieceIds: string[] = [];
      const roofPieceIds: string[] = [];
      const chimneyAnchors: [number, number, number][] = [];
      let doorPos: [number, number, number] | undefined;

      for (const e of component) {
        const def = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
        if (!def) continue;
        const [wx, wy, wz] = e.piece.worldPos;
        const dims = e.piece.customDimensions;
        const halfW = Math.max(0.8, (dims ? dims.width : def.footprint[0]) * 0.5);
        const halfD = Math.max(0.8, (dims ? dims.length : def.footprint[2]) * 0.5);
        minX = Math.min(minX, wx - halfW);
        maxX = Math.max(maxX, wx + halfW);
        minZ = Math.min(minZ, wz - halfD);
        maxZ = Math.max(maxZ, wz + halfD);
        if (def.isFloor) {
          floorY = Math.min(floorY, wy + (def.walkableHeight ?? 0.365));
          wallMinX = Math.min(wallMinX, wx - 1.0);
          wallMaxX = Math.max(wallMaxX, wx + 1.0);
          wallMinZ = Math.min(wallMinZ, wz - 1.0);
          wallMaxZ = Math.max(wallMaxZ, wz + 1.0);
        }
        if (def.isPerimeter) {
          const rotRad = (e.piece.rotationDeg * Math.PI) / 180;
          const absCos = Math.abs(Math.cos(rotRad));
          const absSin = Math.abs(Math.sin(rotRad));
          const spanX = (def.footprint[0] * absCos + def.footprint[2] * absSin) * 0.5;
          const spanZ = (def.footprint[0] * absSin + def.footprint[2] * absCos) * 0.5;
          wallMinX = Math.min(wallMinX, wx - spanX);
          wallMaxX = Math.max(wallMaxX, wx + spanX);
          wallMinZ = Math.min(wallMinZ, wz - spanZ);
          wallMaxZ = Math.max(wallMaxZ, wz + spanZ);
          maxWallTopY = Math.max(maxWallTopY, wy + def.footprint[1]);
        }
        if (def.isRoof || e.piece.attachedToRoofId) {
          if (def.isRoof) {
            roofCount++;
            minRoofBaseY = Math.min(minRoofBaseY, wy);
          }
          roofPieceIds.push(e.piece.id);
        }
        if (def.isDoor) {
          doorCount++;
          const yaw = (e.piece.rotationDeg * Math.PI) / 180;
          doorPos = [wx + Math.sin(yaw) * 1.5, wy, wz + Math.cos(yaw) * 1.5];
        }
        if (def.isFloor || def.isPerimeter) structureCount++;
        if (e.chimneyWorldPos) {
          chimneyAnchors.push([e.chimneyWorldPos.x, e.chimneyWorldPos.y, e.chimneyWorldPos.z]);
        }
        pieceIds.push(e.piece.id);
      }

      const centerX = (minX + maxX) * 0.5;
      const centerZ = (minZ + maxZ) * 0.5;
      if (!Number.isFinite(floorY)) {
        floorY = this.cb.sampleGroundY(centerX, centerZ);
      }
      const ceilingY = Math.max(
        floorY + 1.85,
        Number.isFinite(minRoofBaseY)
          ? minRoofBaseY + 0.15
          : maxWallTopY > -Infinity
          ? maxWallTopY
          : floorY + 2.15
      );
      const interiorMinX = Number.isFinite(wallMinX) ? wallMinX : minX;
      const interiorMaxX = Number.isFinite(wallMaxX) ? wallMaxX : maxX;
      const interiorMinZ = Number.isFinite(wallMinZ) ? wallMinZ : minZ;
      const interiorMaxZ = Number.isFinite(wallMaxZ) ? wallMaxZ : maxZ;

      const hasYard = yardEntries.some((ye) => {
        const [yx, , yz] = ye.piece.worldPos;
        return Math.hypot(yx - centerX, yz - centerZ) <= 7.5;
      });

      const isComplete = roofCount >= 1 && doorCount >= 1 && structureCount >= 3;

      // Stable cluster key based on rounded footprint center
      const clusterKey = `c_${Math.round(centerX * 0.5)}_${Math.round(centerZ * 0.5)}`;
      if (!this.cottageNames[clusterKey]) {
        const usedNames = new Set(Object.values(this.cottageNames));
        const pick =
          COTTAGE_WOODLAND_NAMES.find((n) => !usedNames.has(n)) ??
          COTTAGE_WOODLAND_NAMES[nextClusters.length % COTTAGE_WOODLAND_NAMES.length];
        this.cottageNames[clusterKey] = pick;
      }

      const cluster: PlayerCottageCluster = {
        id: clusterKey,
        name: this.cottageNames[clusterKey],
        centerX,
        centerZ,
        minX: interiorMinX,
        maxX: interiorMaxX,
        minZ: interiorMinZ,
        maxZ: interiorMaxZ,
        floorY,
        ceilingY,
        pieceIds,
        roofPieceIds,
        doorPos,
        chimneyAnchors,
        hasYard,
        isComplete,
      };
      nextClusters.push(cluster);
    }

    this.clusters = nextClusters;
    this.syncResidents(celebrateNew);
  }

  private syncResidents(celebrateNew: boolean): void {
    const completed = this.clusters.filter((c) => c.isComplete);
    const activeIds = new Set(completed.map((c) => c.id));

    // Remove villagers whose cottage was dismantled
    for (const [cid, res] of Array.from(this.residents.entries())) {
      if (!activeIds.has(cid)) {
        this.residentsGroup.remove(res.root);
        disposeObject3D(res.root);
        this.residents.delete(cid);
      }
    }

    if (!this.config.livingVillagers) {
      this.clearResidents();
      return;
    }

    // Spawn a friendly Woodland Villager for each completed cottage (up to 6)
    completed.forEach((cluster, idx) => {
      if (this.residents.has(cluster.id)) {
        const existing = this.residents.get(cluster.id)!;
        cluster.residentName = existing.name;
        cluster.residentRole = existing.role;
        return;
      }
      if (this.residents.size >= WOODLAND_VILLAGER_PROFILES.length) return;

      const profile = WOODLAND_VILLAGER_PROFILES[idx % WOODLAND_VILLAGER_PROFILES.length];
      const fig = buildMiniVillagerFigure({
        tunicColor: profile.tunicColor,
        hairColor: profile.hairColor,
        apronColor: profile.apronColor,
        hatColor: profile.hatColor,
      });

      const homeX = cluster.doorPos ? cluster.doorPos[0] : cluster.maxX + 1.6;
      const homeZ = cluster.doorPos ? cluster.doorPos[2] : cluster.maxZ + 1.6;
      const homeY = this.cb.sampleGroundY(homeX, homeZ);
      fig.root.position.set(homeX, homeY, homeZ);
      this.residentsGroup.add(fig.root);

      const waypoints: [number, number][] = [
        [homeX, homeZ],
        [homeX + 2.4, homeZ + 1.4],
        [homeX - 1.9, homeZ + 2.1],
        [homeX + 0.8, homeZ - 2.0],
      ];

      this.residents.set(cluster.id, {
        clusterId: cluster.id,
        name: profile.name,
        role: profile.role,
        greetings: profile.greetings,
        greetingIndex: 0,
        root: fig.root,
        head: fig.head,
        armL: fig.armL,
        armR: fig.armR,
        torso: fig.torso,
        x: homeX,
        y: homeY,
        z: homeZ,
        yaw: 0,
        homeX,
        homeZ,
        waypoints,
        waypointIdx: 1,
        pauseTimer: 1.5,
        walkPhase: idx * 1.4,
        waveFactor: 0,
      });

      cluster.residentName = profile.name;
      cluster.residentRole = profile.role;

      if (celebrateNew && !this.celebratedClusterKeys.has(cluster.id)) {
        this.celebratedClusterKeys.add(cluster.id);
        AudioEngine.playSound('fanfare');
        this.cb.onCottageCompleted?.(cluster);
      }
    });
  }

  private clearResidents(): void {
    this.residents.forEach((res) => {
      this.residentsGroup.remove(res.root);
      disposeObject3D(res.root);
    });
    this.residents.clear();
  }

  /**
   * Rebuilds flat cached index arrays whenever pieces are added, removed, or edited.
   * Eliminates per-frame Map traversals and per-call collision array allocations.
   */
  private rebuildIndexCaches(): void {
    this.solidPiecesCache.length = 0;
    this.walkablePiecesCache.length = 0;
    this.settlingEntriesCache.length = 0;
    this.doorEntriesCache.length = 0;
    this.customGlowEntriesCache.length = 0;
    this.hearthEntriesCache.length = 0;
    this.mechanicalEntriesCache.length = 0;
    this.lanternEntriesCache.length = 0;
    this.swayEntriesCache.length = 0;
    this.chimneyEntriesCache.length = 0;
    this.interactiveEntriesCache.length = 0;

    this.solidSpatialGrid.clear();
    this.walkableSpatialGrid.clear();

    const cellSz = this.spatialCellSize;
    const insertSpatial = (
      grid: Map<number, PlayerBuiltPiece[]>,
      piece: PlayerBuiltPiece,
      padRadius: number
    ) => {
      const [wx, , wz] = piece.worldPos;
      const minCX = Math.floor((wx - padRadius) / cellSz);
      const maxCX = Math.floor((wx + padRadius) / cellSz);
      const minCZ = Math.floor((wz - padRadius) / cellSz);
      const maxCZ = Math.floor((wz + padRadius) / cellSz);
      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cz = minCZ; cz <= maxCZ; cz++) {
          const key = (cx + 16384) * 32768 + (cz + 16384);
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(piece);
        }
      }
    };

    this.entries.forEach((entry) => {
      const def = COTTAGE_PIECE_BY_ID[entry.piece.pieceId];
      if (!def) return;
      const s = Math.max(0.4, entry.piece.scale || 1);
      const effW = entry.piece.customDimensions?.width ?? def.footprint[0];
      const effD = entry.piece.customDimensions?.length ?? def.footprint[2];
      const reachR = (effW + effD) * 0.6 * s + 1.6;
      if (def.isSolid) {
        this.solidPiecesCache.push(entry.piece);
        insertSpatial(this.solidSpatialGrid, entry.piece, reachR);
      }
      if (def.walkableHeight) {
        this.walkablePiecesCache.push(entry.piece);
        insertSpatial(this.walkableSpatialGrid, entry.piece, reachR);
      }
      if (entry.settleT < 1) this.settlingEntriesCache.push(entry);
      if (def.isDoor || def.interactAction === 'toggleShutter') this.doorEntriesCache.push(entry);
      if (entry.hearthFireGroup) this.hearthEntriesCache.push(entry);
      if (entry.spinningWaterwheel || entry.bellowsPivot || entry.fountainStream) {
        this.mechanicalEntriesCache.push(entry);
      }
      if (entry.lanternLocalOffsets.length > 0) this.lanternEntriesCache.push(entry);
      if (entry.swayNodes.length > 0) this.swayEntriesCache.push(entry);
      if (entry.chimneyWorldPos) this.chimneyEntriesCache.push(entry);
      if (this.getEffectiveInteractAction(entry.piece) !== 'none') {
        this.interactiveEntriesCache.push(entry);
      }
      // Track only entries with non-pooled custom glow meshes (hearths, forge coals, glowing potions)
      for (let g = 0; g < entry.glowMeshes.length; g++) {
        const m = entry.glowMeshes[g].material as THREE.Material | undefined;
        if (!m?.userData?.isPooledNightGlow) {
          this.customGlowEntriesCache.push(entry);
          break;
        }
      }
    });
    this.indexCachesDirty = false;
    this._lightScanAccum = 99;
  }

  private isEntryEditableOrSettling(entry: PlacedEntry): boolean {
    if (entry.settleT < 1) return true;
    const selMove = this.selectedMoveId;
    const selRoof = this.selectedRoofId;
    if (entry.piece.id === selMove || entry.piece.id === selRoof) return true;
    if (
      selMove &&
      (entry.piece.attachedToRoofId === selMove || entry.piece.attachedToTurretId === selMove)
    ) {
      return true;
    }
    if (
      selRoof &&
      (entry.piece.attachedToRoofId === selRoof || entry.piece.attachedToTurretId === selRoof)
    ) {
      return true;
    }
    return false;
  }

  private collectProtectedAnimatedRoots(entry: PlacedEntry): Set<THREE.Object3D> {
    const protectedRoots = new Set<THREE.Object3D>();
    const dc = entry.mesh.userData.doorControl as DoorAnimationControl | undefined;
    if (dc) {
      if (dc.pivotLeft) protectedRoots.add(dc.pivotLeft);
      if (dc.pivotRight) protectedRoots.add(dc.pivotRight);
      if (dc.slidingLeaf) protectedRoots.add(dc.slidingLeaf);
    }
    if (entry.hearthFireGroup) protectedRoots.add(entry.hearthFireGroup);
    if (entry.spinningWaterwheel) protectedRoots.add(entry.spinningWaterwheel);
    if (entry.bellowsPivot) protectedRoots.add(entry.bellowsPivot);
    if (entry.fountainStream) protectedRoots.add(entry.fountainStream);
    for (let i = 0; i < entry.swayNodes.length; i++) {
      protectedRoots.add(entry.swayNodes[i]);
    }
    for (let i = 0; i < entry.glowMeshes.length; i++) {
      const gm = entry.glowMeshes[i];
      const m = gm.material as THREE.Material | undefined;
      if (!m?.userData?.isPooledNightGlow) {
        protectedRoots.add(gm);
      }
    }
    entry.mesh.traverse((child) => {
      if (child !== entry.mesh && child.userData?.isStylizedVfx) {
        protectedRoots.add(child);
      }
    });
    return protectedRoots;
  }

  private clearStaticBatch(): void {
    for (let i = 0; i < this.hiddenBatchedMeshes.length; i++) {
      this.hiddenBatchedMeshes[i].visible = true;
    }
    this.hiddenBatchedMeshes.length = 0;
    for (let i = this.staticBatchGroup.children.length - 1; i >= 0; i--) {
      const ch = this.staticBatchGroup.children[i] as THREE.Mesh;
      if (ch.geometry) ch.geometry.dispose();
      this.staticBatchGroup.remove(ch);
    }
  }

  /**
   * Merges all static village geometry (including static frames/walls of doors, shuttered windows,
   * flowerbox windows, hearths, mills, and trees) into ~18-30 world-space draw calls grouped by
   * visual PBR material signature & shadow flags, while leaving animated pivots and selected pieces live.
   */
  private rebuildStaticBatch(): void {
    this.clearStaticBatch();
    this.lastBatchedEditKey = `${this.selectedMoveId ?? ''}|${this.selectedRoofId ?? ''}`;
    this.staticBatchDirty = false;

    this.rootGroup.updateMatrixWorld(true);
    const invBatch = this.staticBatchGroup.matrixWorld.clone().invert();
    const relMatrix = new THREE.Matrix4();

    interface GlobalBucket {
      mat: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      renderOrder: number;
      geos: THREE.BufferGeometry[];
    }
    const buckets = new Map<string, GlobalBucket>();
    const matIds = new WeakMap<THREE.Material, number>();
    let nextMatId = 1;
    const getMatId = (m: THREE.Material) => {
      let id = matIds.get(m);
      if (!id) {
        id = nextMatId++;
        matIds.set(m, id);
      }
      return id;
    };

    const getVisualMatSignature = (m: THREE.Material): string => {
      if (m instanceof THREE.MeshStandardMaterial) {
        const mapId = m.map?.uuid ?? '';
        const normId = m.normalMap?.uuid ?? '';
        const bumpId = m.bumpMap?.uuid ?? '';
        const roughId = m.roughnessMap?.uuid ?? '';
        const alphaId = m.alphaMap?.uuid ?? '';
        const emMapId = m.emissiveMap?.uuid ?? '';
        const rQ = Math.round(m.roughness * 10);
        const mQ = Math.round(m.metalness * 10);
        const eQ = Math.round(m.emissiveIntensity * 10);
        const opQ = Math.round(m.opacity * 20);
        const glowTag = m.userData?.isPooledNightGlow
          ? `g${m.userData.glowPhaseBucket ?? 0}`
          : '';
        return `std|${mapId}|${normId}|${bumpId}|${roughId}|${alphaId}|${emMapId}|${m.color.getHexString()}|${
          m.vertexColors ? 1 : 0
        }|${rQ}|${mQ}|${m.emissive.getHexString()}|${eQ}|${m.side}|${m.transparent ? 1 : 0}|${opQ}|${
          m.depthWrite ? 1 : 0
        }|${glowTag}`;
      }
      return `ref|${getMatId(m)}`;
    };

    this.entries.forEach((entry) => {
      if (this.isEntryEditableOrSettling(entry)) {
        entry.mesh.visible = true;
        return;
      }

      const protectedRoots = this.collectProtectedAnimatedRoots(entry);
      const batchWholeEntry = protectedRoots.size === 0;
      const isInsideProtected = (obj: THREE.Object3D): boolean => {
        let cur: THREE.Object3D | null = obj;
        while (cur && cur !== entry.mesh) {
          if (protectedRoots.has(cur)) return true;
          cur = cur.parent;
        }
        return false;
      };

      entry.mesh.visible = true;
      entry.mesh.updateMatrixWorld(true);
      if (batchWholeEntry) {
        entry.mesh.visible = false;
      }

      entry.mesh.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material || !mesh.geometry) return;
        if (!batchWholeEntry && isInsideProtected(mesh)) return;
        const posAttr = mesh.geometry.getAttribute('position');
        if (!posAttr || posAttr.count === 0) return;

        if (!batchWholeEntry) {
          mesh.visible = false;
          this.hiddenBatchedMeshes.push(mesh);
        }

        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        relMatrix.multiplyMatrices(invBatch, mesh.matrixWorld);
        g.applyMatrix4(relMatrix);

        // Flip winding if matrix has negative determinant so normals stay outward
        if (relMatrix.determinant() < 0) {
          const p = g.getAttribute('position');
          for (let i = 0; i + 2 < p.count; i += 3) {
            const x1 = p.getX(i + 1), y1 = p.getY(i + 1), z1 = p.getZ(i + 1);
            p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
            p.setXYZ(i + 2, x1, y1, z1);
          }
          p.needsUpdate = true;
          g.deleteAttribute('normal');
        }

        const srcMat = mesh.material;
        const canBakeUntexturedPbr =
          srcMat instanceof THREE.MeshStandardMaterial &&
          !srcMat.userData?.isPooledNightGlow &&
          !srcMat.transparent &&
          !srcMat.map &&
          !srcMat.normalMap &&
          !srcMat.bumpMap &&
          !srcMat.roughnessMap &&
          !srcMat.alphaMap &&
          !srcMat.emissiveMap;

        let targetMat: THREE.Material = srcMat;
        const vCount = g.getAttribute('position').count;
        if (canBakeUntexturedPbr) {
          targetMat = getSharedVertexColorMaterialFor(
            srcMat.roughness,
            srcMat.metalness,
            srcMat.emissive.getHex(),
            srcMat.emissiveIntensity,
            srcMat.side
          );
          const existingColor = g.getAttribute('color') as THREE.BufferAttribute | undefined;
          const colors = new Float32Array(vCount * 3);
          const cr = srcMat.color.r;
          const cg = srcMat.color.g;
          const cb = srcMat.color.b;
          if (existingColor && srcMat.vertexColors) {
            for (let vi = 0; vi < vCount; vi++) {
              colors[vi * 3] = existingColor.getX(vi) * cr;
              colors[vi * 3 + 1] = existingColor.getY(vi) * cg;
              colors[vi * 3 + 2] = existingColor.getZ(vi) * cb;
            }
          } else {
            for (let vi = 0; vi < vCount; vi++) {
              colors[vi * 3] = cr;
              colors[vi * 3 + 1] = cg;
              colors[vi * 3 + 2] = cb;
            }
          }
          g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }

        const hasColor = Boolean(g.getAttribute('color'));
        for (const attrName of Object.keys(g.attributes)) {
          if (
            attrName !== 'position' &&
            attrName !== 'normal' &&
            attrName !== 'uv' &&
            !(hasColor && attrName === 'color')
          ) {
            g.deleteAttribute(attrName);
          }
        }
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        if (!g.getAttribute('uv')) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
        }

        const bKey = `${getVisualMatSignature(targetMat)}|${mesh.castShadow ? 1 : 0}|${
          mesh.receiveShadow ? 1 : 0
        }|${mesh.renderOrder || 0}|${hasColor ? 1 : 0}`;
        let bucket = buckets.get(bKey);
        if (!bucket) {
          bucket = {
            mat: targetMat,
            castShadow: mesh.castShadow,
            receiveShadow: mesh.receiveShadow,
            renderOrder: mesh.renderOrder || 0,
            geos: [],
          };
          buckets.set(bKey, bucket);
        }
        bucket.geos.push(g);
      });
    });

    buckets.forEach((bucket) => {
      if (bucket.geos.length === 0) return;
      const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
      if (bucket.geos.length > 1) {
        for (let i = 0; i < bucket.geos.length; i++) bucket.geos[i].dispose();
      }
      if (!merged) return;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const batchMesh = new THREE.Mesh(merged, bucket.mat);
      batchMesh.castShadow = bucket.castShadow;
      batchMesh.receiveShadow = bucket.receiveShadow;
      batchMesh.renderOrder = bucket.renderOrder;
      batchMesh.matrixAutoUpdate = false;
      batchMesh.updateMatrix();
      this.staticBatchGroup.add(batchMesh);
    });
  }

  /**
   * Builds the initial village static batch upfront before WebGPU shader precompilation
   * so Frame 1 incurs zero pipeline-compile or geometry-merge hitches.
   */
  public ensureStaticBatchReady(): void {
    if (this.staticBatchDirty) {
      this.rebuildStaticBatch();
    }
  }

  /**
   * Samples walkable floor & porch step height across nearby player-built pieces via 2D spatial hash.
   */
  public sampleSurfaceY(actorX: number, actorZ: number, actorY: number): number | null {
    if (this.indexCachesDirty) this.rebuildIndexCaches();
    if (this.walkablePiecesCache.length === 0) return null;
    const cx = Math.floor(actorX / this.spatialCellSize);
    const cz = Math.floor(actorZ / this.spatialCellSize);
    const key = (cx + 16384) * 32768 + (cz + 16384);
    const bucket = this.walkableSpatialGrid.get(key);
    if (!bucket || bucket.length === 0) return null;
    let bestY: number | null = null;
    for (let i = 0; i < bucket.length; i++) {
      const sy = samplePlayerPieceSurfaceY(bucket[i], actorX, actorZ, actorY);
      if (sy !== null && (bestY === null || sy > bestY)) {
        bestY = sy;
      }
    }
    return bestY;
  }

  /**
   * Resolves horizontal player collision against nearby player-built walls, turrets,
   * picket fences, and closed doors/gates via 2D spatial hash.
   */
  public resolveCollision(x: number, z: number, y: number, radius: number): [number, number] {
    if (this.indexCachesDirty) this.rebuildIndexCaches();
    if (this.solidPiecesCache.length === 0) return [x, z];
    const cx = Math.floor(x / this.spatialCellSize);
    const cz = Math.floor(z / this.spatialCellSize);
    const key = (cx + 16384) * 32768 + (cz + 16384);
    const primary = this.solidSpatialGrid.get(key);
    if (!primary || primary.length === 0) return [x, z];
    // Fast path: center cell already includes all pieces whose padded reach overlaps this cell
    return resolvePlayerPiecesCollision(primary, x, z, y, radius, this.openedDoors);
  }

  /**
   * Finds nearest interactive player-built door, gate, bench, tea table, hearth, bed,
   * or any piece with a user-assigned Use action.
   */
  public findNearestInteractivePiece(
    heroX: number,
    heroY: number,
    heroZ: number
  ): InteractivePieceTarget | null {
    if (this.indexCachesDirty) this.rebuildIndexCaches();
    let bestScore = Infinity;
    let found: InteractivePieceTarget | null = null;

    const interactives = this.interactiveEntriesCache;
    for (let i = 0; i < interactives.length; i++) {
      const e = interactives[i];
      const def = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
      if (!def) continue;
      const action = this.getEffectiveInteractAction(e.piece);
      if (action === 'none') continue;

      const [wx, wy, wz] = e.piece.worldPos;
      if (Math.abs(heroY - wy) > 2.25) continue;

      const s = Math.max(0.4, e.piece.scale || 1);
      const maxRange =
        action === 'sleep' ? 2.55 : action === 'warmHearth' ? 2.5 : action === 'sit' ? 2.45 : 2.4;
      const dx = heroX - wx;
      const dz = heroZ - wz;
      const d = Math.hypot(dx, dz);
      if (d > maxRange) continue;

      const yaw = (e.piece.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      let tlx = 0;
      let tly = 0;
      let tlz = 0;
      let facingYaw = yaw;
      let promptText = `Use ${def.shortLabel}`;
      let isOpen: boolean | undefined;

      if (action === 'toggleDoor' || action === 'toggleShutter') {
        isOpen = this.openedDoors.has(e.piece.id);
        promptText = `${isOpen ? 'Close' : 'Open'} ${def.shortLabel}`;
      } else if (action === 'sit') {
        if (e.piece.pieceId === 'cottageTable') {
          const benchSign = lz >= 0 ? 1 : -1;
          tlx = THREE.MathUtils.clamp(lx, -0.46 * s, 0.46 * s) / s;
          tly = 0.42;
          tlz = benchSign * 0.62;
          facingYaw = benchSign > 0 ? yaw + Math.PI : yaw;
          promptText = `Sit at ${def.shortLabel}`;
        } else if (e.piece.pieceId === 'gardenBench') {
          tlx = THREE.MathUtils.clamp(lx, -0.48 * s, 0.48 * s) / s;
          tly = 0.44;
          tlz = 0.06;
          facingYaw = yaw;
          promptText = `Sit on ${def.shortLabel}`;
        } else {
          tlx = 0;
          tly = 0.44;
          tlz = 0;
          facingYaw = yaw;
          promptText = `Sit on ${def.shortLabel}`;
        }
      } else if (action === 'warmHearth') {
        tlx = 0;
        tly = 0;
        tlz = 1.02;
        facingYaw = yaw + Math.PI;
        promptText = `Warm hands at ${def.shortLabel}`;
      } else if (action === 'sleep') {
        tlx = 0;
        tly = e.piece.pieceId === 'quiltBed' ? 0.46 : 0.44;
        tlz = 0.08;
        facingYaw = yaw;
        promptText = `Get into ${def.shortLabel}`;
      }

      // Slight priority bonus to doors, shutters & gates directly in threshold
      const score = action === 'toggleDoor' || action === 'toggleShutter' ? d * 0.85 : d;
      if (score < bestScore) {
        bestScore = score;
        const targetX = wx + (tlx * cos + tlz * sin) * s;
        const targetY = wy + tly * s;
        const targetZ = wz + (-tlx * sin + tlz * cos) * s;
        found = {
          id: e.piece.id,
          pieceId: e.piece.pieceId,
          label: def.shortLabel,
          action,
          promptText,
          isOpen,
          targetX,
          targetY,
          targetZ,
          facingYaw,
        };
      }
    }

    return found;
  }

  /**
   * Finds nearest interactive player-built door, Hobbit door, or picket garden gate.
   */
  public findNearestDoor(heroX: number, heroZ: number): { id: string; label: string; isOpen: boolean } | null {
    if (this.indexCachesDirty) this.rebuildIndexCaches();
    let bestDist = 2.45;
    let found: { id: string; label: string; isOpen: boolean } | null = null;
    const doors = this.doorEntriesCache;
    for (let i = 0; i < doors.length; i++) {
      const e = doors[i];
      const def = COTTAGE_PIECE_BY_ID[e.piece.pieceId];
      if (!def || !def.isDoor) continue;
      const d = Math.hypot(heroX - e.piece.worldPos[0], heroZ - e.piece.worldPos[2]);
      if (d < bestDist) {
        bestDist = d;
        const isOpen = this.openedDoors.has(e.piece.id);
        found = {
          id: e.piece.id,
          label: `${isOpen ? 'Close' : 'Open'} ${def.shortLabel}`,
          isOpen,
        };
      }
    }
    return found;
  }

  public toggleDoor(pieceId: string): boolean {
    const entry = this.entries.get(pieceId);
    if (!entry) return false;
    if (this.openedDoors.has(pieceId)) {
      this.openedDoors.delete(pieceId);
    } else {
      this.openedDoors.add(pieceId);
    }
    AudioEngine.playSound('creak');
    return this.openedDoors.has(pieceId);
  }

  /**
   * Finds nearest friendly Woodland Villager who moved into a completed cottage.
   */
  public findNearestVillager(heroX: number, heroZ: number): { id: string; name: string; role: string } | null {
    let bestDist = 2.85;
    let found: { id: string; name: string; role: string } | null = null;
    this.residents.forEach((res) => {
      const d = Math.hypot(heroX - res.x, heroZ - res.z);
      if (d < bestDist) {
        bestDist = d;
        found = { id: res.clusterId, name: res.name, role: res.role };
      }
    });
    return found;
  }

  public greetVillager(clusterId: string): { name: string; role: string; text: string } | null {
    const res = this.residents.get(clusterId);
    if (!res) return null;
    const text = res.greetings[res.greetingIndex % res.greetings.length];
    res.greetingIndex++;
    res.pauseTimer = 3.2;
    AudioEngine.playSound('sparkle');
    return { name: res.name, role: res.role, text };
  }

  /**
   * Returns active roofed cottage interior bounds & ceiling height when hero is inside, or null.
   */
  public getInsideBuildingInfo(): {
    id: string;
    name: string;
    floorY: number;
    ceilingY: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } | null {
    if (!this.insideClusterId) return null;
    const c = this.clusters.find((cl) => cl.id === this.insideClusterId);
    if (!c) return null;
    return {
      id: c.id,
      name: c.name,
      floorY: c.floorY,
      ceilingY: c.ceilingY ?? c.floorY + 2.15,
      minX: c.minX,
      maxX: c.maxX,
      minZ: c.minZ,
      maxZ: c.maxZ,
    };
  }

  /**
   * Per-frame living village update: spring settle, intact roofs + interior tracking,
   * sunset/night automatic lantern lighting, fall/winter fireplace fire + chimney smoke,
   * breeze-swaying flora, hinged door swing, and strolling villagers.
   */
  public update(
    dt: number,
    elapsed: number,
    heroX: number,
    heroY: number,
    heroZ: number,
    liveHour: number,
    windStrength = 0.35,
    activeSeason: SeasonId = 'winter'
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // 0. Keep cached index arrays & static world batch synchronized
    if (this.indexCachesDirty) {
      this.rebuildIndexCaches();
    }
    const editKey = `${this.selectedMoveId ?? ''}|${this.selectedRoofId ?? ''}`;
    if (editKey !== this.lastBatchedEditKey) {
      this.staticBatchDirty = true;
    }
    if (this.staticBatchDirty) {
      this.rebuildStaticBatch();
    }

    // 1. Detect if hero is inside a roofed cottage (with exit hysteresis & vertical containment)
    let nextInsideCluster: PlayerCottageCluster | null = null;
    for (let ci = 0; ci < this.clusters.length; ci++) {
      const c = this.clusters[ci];
      if (c.roofPieceIds.length === 0) continue;
      const pad = this.insideClusterId === c.id ? 0.18 : -0.22;
      const ceilY = c.ceilingY ?? c.floorY + 2.2;
      if (
        heroX >= c.minX - pad &&
        heroX <= c.maxX + pad &&
        heroZ >= c.minZ - pad &&
        heroZ <= c.maxZ + pad &&
        heroY >= c.floorY - 1.1 &&
        heroY <= ceilY + 0.35
      ) {
        nextInsideCluster = c;
        break;
      }
    }
    const nextInsideId = nextInsideCluster ? nextInsideCluster.id : null;
    const nextInsideName = nextInsideCluster ? nextInsideCluster.name : null;
    if (nextInsideId !== this.insideClusterId) {
      this.insideClusterId = nextInsideId;
      this.insideCottageName = nextInsideName;
      this.emitHud();
    }

    // Automatic Dusk/Night Lamp curve: OFF (0) during daytime (07:00..17:15), smooth ON during sunset (17:15..18:45) and Night, smooth OFF in morning (05:30..07:00)
    const hr = ((liveHour % 24) + 24) % 24;
    let nightLampFactor = 0;
    if (hr >= 18.75 || hr <= 5.4) {
      nightLampFactor = 1;
    } else if (hr >= 17.2) {
      nightLampFactor = THREE.MathUtils.smoothstep(hr, 17.2, 18.75);
    } else if (hr > 5.4 && hr <= 7.0) {
      nightLampFactor = 1 - THREE.MathUtils.smoothstep(hr, 5.4, 7.0);
    }

    // Update all shared pooled lantern & transparent window materials once in O(1)
    updatePooledCottageGlowMaterials(elapsed, nightLampFactor);

    // Constant fire in fireplaces during Fall & Winter; unlit during Spring & Summer
    const isHearthLitSeason = activeSeason === 'fall' || activeSeason === 'winter';

    // Throttle village-wide nearest lantern & hearth spatial selection (~7Hz or on 0.75m hero move)
    this._lightScanAccum += safeDt;
    const heroLightDx = heroX - this._lightScanHeroX;
    const heroLightDz = heroZ - this._lightScanHeroZ;
    const shouldRescanLights =
      this._lightScanAccum >= 0.14 ||
      Number.isNaN(this._lightScanHeroX) ||
      heroLightDx * heroLightDx + heroLightDz * heroLightDz > 0.56;
    if (shouldRescanLights) {
      this._lightScanAccum = 0;
      this._lightScanHeroX = heroX;
      this._lightScanHeroZ = heroZ;
      for (let li = 0; li < this._lampCandidates.length; li++) {
        this._lampCandidates[li].distSq = Infinity;
      }
      for (let hi = 0; hi < this._hearthCandidates.length; hi++) {
        this._hearthCandidates[hi].distSq = Infinity;
      }
    }

    // 2a. Elastic placement settle (only newly placed pieces)
    let finishedAnySettle = false;
    for (let i = 0; i < this.settlingEntriesCache.length; i++) {
      const entry = this.settlingEntriesCache[i];
      if (entry.settleT < 1) {
        entry.settleT = Math.min(1, entry.settleT + safeDt * 4.6);
        const s = 1 - Math.pow(1 - entry.settleT, 3);
        const overshoot = Math.sin(entry.settleT * Math.PI) * 0.055;
        entry.mesh.scale.setScalar((0.86 + 0.14 * s + overshoot) * (entry.piece.scale || 1));
        if (entry.settleT >= 1) {
          entry.mesh.scale.setScalar(entry.piece.scale || 1);
          finishedAnySettle = true;
        }
      }
    }
    if (finishedAnySettle) {
      this.indexCachesDirty = true;
      this.staticBatchDirty = true;
    }

    // 2b. Interactive hinged doors, picket/rustic gates, & opening window shutters
    for (let i = 0; i < this.doorEntriesCache.length; i++) {
      const entry = this.doorEntriesCache[i];
      applyDoorOpenAnimation(entry.mesh, this.openedDoors.has(entry.piece.id), safeDt);
    }

    // 2c. Custom non-pooled emissive glow meshes (hearth embers, forge coals, apothecary flasks, bakery oven)
    for (let i = 0; i < this.customGlowEntriesCache.length; i++) {
      const entry = this.customGlowEntriesCache[i];
      const flicker = 0.94 + Math.sin(elapsed * 4.2 + entry.piece.worldPos[0]) * 0.06;
      for (let g = 0; g < entry.glowMeshes.length; g++) {
        const gm = entry.glowMeshes[g];
        const std = gm.material as THREE.MeshStandardMaterial;
        if (std.userData?.isPooledNightGlow) continue;
        const baseGlow = (gm.userData.baseGlowIntensity as number | undefined) ?? 0.85;
        if (gm.userData.isHearthGlow) {
          std.emissiveIntensity = isHearthLitSeason
            ? baseGlow * (0.9 + Math.sin(elapsed * 11 + entry.piece.worldPos[2]) * 0.14)
            : 0;
        } else {
          std.emissiveIntensity = baseGlow * nightLampFactor * 1.45 * flicker;
        }
      }
    }

    // 2d. Seasonal fireplace flames & closest hearth PointLights
    for (let i = 0; i < this.hearthEntriesCache.length; i++) {
      const entry = this.hearthEntriesCache[i];
      const fireGrp = entry.hearthFireGroup;
      if (!fireGrp) continue;
      fireGrp.visible = isHearthLitSeason;
      if (isHearthLitSeason) {
        const [hx, hy, hz] = entry.piece.worldPos;
        const dxH = hx - heroX;
        const dzH = hz - heroZ;
        const dHearthSq = dxH * dxH + dzH * dzH;
        if (dHearthSq < 2500 && !fireGrp.userData?.gpuAnimatedFire) {
          const tongues = fireGrp.children;
          for (let ti = 0; ti < tongues.length; ti++) {
            const tMesh = tongues[ti];
            const phase = (tMesh.userData.flamePhase as number | undefined) ?? ti * 1.3;
            const baseY = (tMesh.userData.flameBaseY as number | undefined) ?? 0.16;
            const flickA = Math.sin(elapsed * 11.5 + phase);
            const flickB = Math.cos(elapsed * 17.3 + phase * 1.7);
            tMesh.scale.set(
              1 + flickA * 0.16,
              1 + flickB * 0.28 + 0.08,
              1 + flickA * 0.14
            );
            tMesh.position.y = baseY + flickB * 0.025;
            tMesh.rotation.z = flickA * 0.09;
          }
        }
        if (shouldRescanLights && dHearthSq < 2500) {
          const hYaw = (entry.piece.rotationDeg * Math.PI) / 180;
          const hs = Math.max(0.4, entry.piece.scale || 1);
          const lx = hx + 0.56 * Math.sin(hYaw) * hs;
          const ly = hy + 0.48 * hs;
          const lz = hz + 0.56 * Math.cos(hYaw) * hs;
          const dSq = (lx - heroX) * (lx - heroX) + (lz - heroZ) * (lz - heroZ);
          let worstIdx = -1;
          let worstDist = dSq;
          for (let ci = 0; ci < this._hearthCandidates.length; ci++) {
            if (this._hearthCandidates[ci].distSq > worstDist) {
              worstDist = this._hearthCandidates[ci].distSq;
              worstIdx = ci;
            }
          }
          if (worstIdx >= 0) {
            this._hearthCandidates[worstIdx].x = lx;
            this._hearthCandidates[worstIdx].y = ly;
            this._hearthCandidates[worstIdx].z = lz;
            this._hearthCandidates[worstIdx].distSq = dSq;
          }
        }
      }
    }

    // 2e. Living town mechanical animations: overshot watermill wheel, blacksmith bellows, town fountain stream
    for (let i = 0; i < this.mechanicalEntriesCache.length; i++) {
      const entry = this.mechanicalEntriesCache[i];
      if (entry.spinningWaterwheel) {
        entry.spinningWaterwheel.rotation.x += safeDt * 1.15;
      }
      if (entry.bellowsPivot) {
        entry.bellowsPivot.rotation.x = Math.sin(elapsed * 2.6 + entry.piece.worldPos[0]) * 0.14;
      }
      if (entry.fountainStream && !entry.fountainStream.userData?.gpuAnimatedFountain) {
        const pulse = 0.94 + Math.sin(elapsed * 6.4) * 0.08;
        entry.fountainStream.scale.set(pulse, 0.92 + Math.cos(elapsed * 7.8) * 0.1, pulse);
        entry.fountainStream.rotation.y += safeDt * 0.45;
      }
    }

    // 2f. Track closest active dusk/night lanterns for pooled PointLights (throttled spatial rescan)
    if (shouldRescanLights && nightLampFactor > 0.02) {
      for (let i = 0; i < this.lanternEntriesCache.length; i++) {
        const entry = this.lanternEntriesCache[i];
        const [px, py, pz] = entry.piece.worldPos;
        const dCenterSq = (px - heroX) * (px - heroX) + (pz - heroZ) * (pz - heroZ);
        if (dCenterSq > 2025) continue;
        const pYaw = (entry.piece.rotationDeg * Math.PI) / 180;
        const cos = Math.cos(pYaw);
        const sin = Math.sin(pYaw);
        const ps = Math.max(0.4, entry.piece.scale || 1);
        for (let oi = 0; oi < entry.lanternLocalOffsets.length; oi++) {
          const off = entry.lanternLocalOffsets[oi];
          const wx = px + (off.x * cos + off.z * sin) * ps;
          const wy = py + off.y * ps;
          const wz = pz + (-off.x * sin + off.z * cos) * ps;
          const dSq = (wx - heroX) * (wx - heroX) + (wz - heroZ) * (wz - heroZ);
          if (dSq > 1600) continue;
          let worstIdx = -1;
          let worstDist = dSq;
          for (let ci = 0; ci < this._lampCandidates.length; ci++) {
            if (this._lampCandidates[ci].distSq > worstDist) {
              worstDist = this._lampCandidates[ci].distSq;
              worstIdx = ci;
            }
          }
          if (worstIdx >= 0) {
            this._lampCandidates[worstIdx].x = wx;
            this._lampCandidates[worstIdx].y = wy;
            this._lampCandidates[worstIdx].z = wz;
            this._lampCandidates[worstIdx].distSq = dSq;
          }
        }
      }
    }

    // 2g. Gentle breeze sway on wildflowers, window boxes & climbing ivy (only within 48m of hero)
    const swayAmp = 0.03 + windStrength * 0.045;
    for (let i = 0; i < this.swayEntriesCache.length; i++) {
      const entry = this.swayEntriesCache[i];
      const [sx, , sz] = entry.piece.worldPos;
      const dx = sx - heroX;
      const dz = sz - heroZ;
      if (dx * dx + dz * dz > 2304) continue;
      for (let s = 0; s < entry.swayNodes.length; s++) {
        const node = entry.swayNodes[s];
        const phase = (node.userData.swayPhase as number | undefined) ?? 0;
        node.rotation.z = Math.sin(elapsed * 1.9 + phase) * swayAmp;
        node.rotation.x = Math.cos(elapsed * 1.4 + phase * 0.7) * swayAmp * 0.6;
      }
    }

    // Apply pooled PointLights cleanly
    for (let li = 0; li < this.lampLightPool.length; li++) {
      const pl = this.lampLightPool[li];
      const cand = this._lampCandidates[li];
      if (nightLampFactor > 0.02 && Number.isFinite(cand.distSq)) {
        pl.position.set(cand.x, cand.y, cand.z);
        const gentle = 0.94 + Math.sin(elapsed * 3.8 + li * 1.9) * 0.06;
        pl.intensity = nightLampFactor * 4.4 * gentle;
      } else {
        pl.intensity = 0;
      }
    }
    for (let hi = 0; hi < this.hearthLightPool.length; hi++) {
      const hl = this.hearthLightPool[hi];
      const cand = this._hearthCandidates[hi];
      if (isHearthLitSeason && Number.isFinite(cand.distSq)) {
        hl.position.set(cand.x, cand.y, cand.z);
        hl.intensity = 4.2 + Math.sin(elapsed * 10.2 + hi * 2.1) * 0.6 + Math.cos(elapsed * 16.4 + hi) * 0.3;
      } else {
        hl.intensity = 0;
      }
    }

    // 3. Emit & animate chimney smoke plumes (only when fireplaces are lit in Fall/Winter)
    this.smokeEmitAccum += safeDt;
    if (this.smokeEmitAccum >= 0.42) {
      this.smokeEmitAccum = 0;
      if (isHearthLitSeason) {
        for (let i = 0; i < this.chimneyEntriesCache.length; i++) {
          const cPos = this.chimneyEntriesCache[i].chimneyWorldPos;
          if (!cPos) continue;
          const dx = cPos.x - heroX;
          const dz = cPos.z - heroZ;
          if (dx * dx + dz * dz > 3600) continue;
          this.emitSmokePuff(cPos.x, cPos.y, cPos.z, windStrength);
        }
      }
    }

    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.x += (p.vx + Math.sin(elapsed * 1.3 + i) * 0.14) * safeDt;
      p.mesh.position.y += p.vy * safeDt;
      p.mesh.position.z += p.vz * safeDt;
      const sc = p.startScale + t * 1.65;
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.42;
    }

    // 4. Animate placement/removal dust puffs
    for (let i = 0; i < this.dustPool.length; i++) {
      const d = this.dustPool[i];
      if (!d.active) continue;
      d.age += safeDt;
      if (d.age >= d.maxAge) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      const t = d.age / d.maxAge;
      d.mesh.position.x += d.vx * safeDt;
      d.mesh.position.y += d.vy * safeDt;
      d.mesh.position.z += d.vz * safeDt;
      d.vy -= 1.4 * safeDt;
      d.mesh.scale.setScalar(0.75 + t * 0.9);
      (d.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.65;
    }

    // 5. Animate friendly Woodland Villagers strolling their yards & waving at hero
    this.residents.forEach((res) => {
      const dxHero = heroX - res.x;
      const dzHero = heroZ - res.z;
      const distHeroSq = dxHero * dxHero + dzHero * dzHero;
      const isFar = distHeroSq > 1156; // > 34m away: skip heavy collision/surface checks

      let movedResident = false;
      if (distHeroSq < 11.56) {
        // Turn gently toward hero and wave warmly
        const targetYaw = Math.atan2(dxHero, dzHero);
        res.yaw = this.dampAngle(res.yaw, targetYaw, 6, safeDt);
        res.waveFactor = THREE.MathUtils.damp(res.waveFactor, 1, 8, safeDt);
      } else {
        res.waveFactor = THREE.MathUtils.damp(res.waveFactor, 0, 7, safeDt);
        if (res.pauseTimer > 0) {
          res.pauseTimer -= safeDt;
        } else {
          const [tx, tz] = res.waypoints[res.waypointIdx];
          const dx = tx - res.x;
          const dz = tz - res.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35) {
            res.waypointIdx = (res.waypointIdx + 1) % res.waypoints.length;
            res.pauseTimer = 2.0 + ((res.waypointIdx * 0.7) % 2.2);
          } else {
            const step = Math.min(dist, 0.95 * safeDt);
            const nx = res.x + (dx / dist) * step;
            const nz = res.z + (dz / dist) * step;
            if (isFar) {
              res.x = nx;
              res.z = nz;
            } else {
              const [rx, rz] = this.resolveCollision(nx, nz, res.y, 0.38);
              res.x = rx;
              res.z = rz;
            }
            movedResident = true;
            const targetYaw = Math.atan2(dx, dz);
            res.yaw = this.dampAngle(res.yaw, targetYaw, 5.5, safeDt);
            res.walkPhase += safeDt * 5.2;
          }
        }
      }

      if (!isFar && movedResident) {
        const gy = this.cb.sampleGroundY(res.x, res.z);
        const sy = this.sampleSurfaceY(res.x, res.z, gy + 0.6);
        res.y = sy !== null ? Math.max(gy, sy) : gy;
      }
      res.root.position.set(res.x, res.y, res.z);
      res.root.rotation.y = res.yaw;

      // Subtle living idle / stroll / wave animation
      const walking = res.pauseTimer <= 0 && res.waveFactor < 0.25;
      const swing = walking ? Math.sin(res.walkPhase) * 0.34 : 0;
      res.armL.rotation.x = swing;
      if (res.waveFactor > 0.05) {
        res.armR.rotation.x = THREE.MathUtils.lerp(-swing, -2.55, res.waveFactor);
        res.armR.rotation.z = Math.sin(elapsed * 8.5) * 0.28 * res.waveFactor;
      } else {
        res.armR.rotation.x = -swing;
        res.armR.rotation.z = 0;
      }
      res.torso.position.y = 0.72 + (walking ? Math.abs(Math.sin(res.walkPhase)) * 0.035 : Math.sin(elapsed * 2.2) * 0.01);
      res.head.rotation.y = Math.sin(elapsed * 1.1 + res.homeX) * 0.12 * (1 - res.waveFactor);
    });
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  private emitSmokePuff(x: number, y: number, z: number, windStrength: number): void {
    const p = this.smokePool.find((s) => !s.active);
    if (!p) return;
    p.active = true;
    p.age = 0;
    p.maxAge = 3.1 + Math.random() * 1.1;
    p.startScale = 0.52 + Math.random() * 0.22;
    p.vx = 0.32 + windStrength * 0.65 + (Math.random() - 0.5) * 0.14;
    p.vy = 0.78 + Math.random() * 0.25;
    p.vz = 0.18 + windStrength * 0.35 + (Math.random() - 0.5) * 0.14;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(p.startScale);
    p.mesh.visible = true;
  }

  private spawnDustBurst(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.dustPool.length && spawned < count; i++) {
      const d = this.dustPool[i];
      if (d.active) continue;
      const ang = (spawned / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 0.8 + Math.random() * 0.9;
      d.active = true;
      d.age = 0;
      d.maxAge = 0.42 + Math.random() * 0.22;
      d.vx = Math.cos(ang) * spd;
      d.vy = 0.75 + Math.random() * 0.65;
      d.vz = Math.sin(ang) * spd;
      d.mesh.position.set(x, y, z);
      d.mesh.scale.setScalar(0.7);
      d.mesh.visible = true;
      spawned++;
    }
  }

  private saveAll(): void {
    const data: PlayerVillageSaveData = {
      version: 1,
      projectId: this.projectId,
      levelId: this.levelId,
      updatedAt: new Date().toISOString(),
      pieces: this.getPieces(),
      cottageNames: this.cottageNames,
    };
    persistSavedVillage(this.storageSubKey, data);
  }

  public getHudSnapshot(): BuilderHudSnapshot {
    const hoveredEntry = this.hoveredRemoveId
      ? this.entries.get(this.hoveredRemoveId)
      : this.hoveredCopyId
      ? this.entries.get(this.hoveredCopyId)
      : undefined;
    const hoveredLabel = hoveredEntry
      ? COTTAGE_PIECE_BY_ID[hoveredEntry.piece.pieceId]?.label ?? 'Piece'
      : null;

    const selRoofEntry = this.selectedRoofId ? this.entries.get(this.selectedRoofId) : undefined;
    const selRoofLabel = selRoofEntry
      ? COTTAGE_PIECE_BY_ID[selRoofEntry.piece.pieceId]?.label ?? 'Roof'
      : null;
    const selRoofDims = selRoofEntry ? this.getRoofDims(selRoofEntry.piece) : null;

    const selMoveEntry =
      this.selectedMoveId && this.entries.has(this.selectedMoveId)
        ? this.entries.get(this.selectedMoveId)!
        : null;
    const selMoveLabel = selMoveEntry
      ? COTTAGE_PIECE_BY_ID[selMoveEntry.piece.pieceId]?.shortLabel ?? selMoveEntry.piece.pieceId
      : null;

    const selActionEntry = selMoveEntry ?? selRoofEntry ?? null;
    const selActionLabel = selActionEntry
      ? COTTAGE_PIECE_BY_ID[selActionEntry.piece.pieceId]?.shortLabel ?? selActionEntry.piece.pieceId
      : null;

    return {
      active: this.active,
      birdEye: this.birdEye,
      detachedCam: this.detachedCam,
      navigateMode: this.navigateMode,
      removeMode: this.removeMode,
      copyMode: this.copyMode,
      clipboardLabel: this.clipboard ? this.clipboard.label : null,
      resizeMode: this.resizeMode,
      moveMode: this.moveMode,
      selectedMoveId: selMoveEntry ? selMoveEntry.piece.id : null,
      selectedMoveLabel: selMoveLabel,
      selectedMovePos: selMoveEntry ? [...selMoveEntry.piece.worldPos] : null,
      selectedMoveRotDeg: selMoveEntry ? Math.round(selMoveEntry.piece.rotationDeg) : null,
      selectedActionTargetId: selActionEntry ? selActionEntry.piece.id : null,
      selectedActionTargetLabel: selActionLabel,
      selectedPieceAction: selActionEntry ? this.getEffectiveInteractAction(selActionEntry.piece) : null,
      freePlace: this.freePlace,
      selectedCategory: this.selectedCategory,
      selectedPieceId: this.selectedPieceId,
      selectedMaterial: this.selectedMaterial,
      stylePackId: this.stylePackId,
      rotationDeg: this.rotationDeg,
      elevationStep: this.elevationStep,
      stackLevelLabel: this.getStackLevelLabel(),
      variantSeed: this.variantSeed,
      canUndo: this.undoStack.length > 0,
      pieceCount: this.entries.size,
      cottageCount: this.clusters.filter((c) => c.isComplete).length,
      villagerCount: this.residents.size,
      hoveredRemoveLabel: hoveredLabel,
      selectedRoofId: selRoofEntry ? selRoofEntry.piece.id : null,
      selectedRoofPieceId: selRoofEntry ? selRoofEntry.piece.pieceId : null,
      selectedRoofLabel: selRoofLabel,
      selectedRoofDims: selRoofDims,
      selectedRoofRotDeg: selRoofEntry ? Math.round(selRoofEntry.piece.rotationDeg) : null,
      placementStatus: this.ghostTransform.status,
      placementReason: this.ghostTransform.reason,
      economyMode: this.config.economyMode,
      insideCottageName: this.insideCottageName,
    };
  }

  private emitHud(): void {
    this.cb.onHudChange(this.getHudSnapshot(), this.clusters);
  }

  public formatMissingResources(missing: { itemId: string; needed: number }[]): string {
    return (
      'Need ' +
      missing
        .map((m) => `${m.needed} ${RESOURCE_DISPLAY_NAMES[m.itemId] ?? m.itemId}`)
        .join(', ')
    );
  }

  public dispose(): void {
    this.clearStaticBatch();
    this.entries.forEach((entry) => {
      disposeObject3D(entry.mesh);
      entry.proxy.geometry.dispose();
    });
    this.entries.clear();
    this.proxyMeshes.length = 0;

    if (this.ghostGroup) {
      disposeObject3D(this.ghostGroup);
      this.ghostGroup = null;
    }

    this.clearResidents();

    this.ghostMatValid.dispose();
    this.ghostMatInvalid.dispose();
    this.handleMatDefault.dispose();
    this.handleMatHover.dispose();
    this.handleMatActive.dispose();
    disposeObject3D(this.resizeHandlesGroup);
    this.moveAxisMatDefault.forEach((m) => m.dispose());
    this.moveAxisMatHover.forEach((m) => m.dispose());
    disposeObject3D(this.moveGizmoGroup);
    this.alignRing.geometry.dispose();
    (this.alignRing.material as THREE.Material).dispose();
    this.removeOutline.geometry.dispose();
    (this.removeOutline.material as THREE.Material).dispose();
    this.copyOutline.geometry.dispose();
    (this.copyOutline.material as THREE.Material).dispose();
    this.sharedProxyMat.dispose();
    this.sharedDustGeo.dispose();
    this.sharedSmokeGeo.dispose();

    this.dustPool.forEach((d) => (d.mesh.material as THREE.Material).dispose());
    this.smokePool.forEach((s) => (s.mesh.material as THREE.Material).dispose());

    this.scene.remove(this.rootGroup);
  }
}
