import {
  createDefaultCanopyConfig,
  createDefaultSpeciesConfig,
} from '../data/canopyEnginePresets';
import {
  resolveChatBubbleStyle,
  resolveChatDisplaySettings,
} from '../data/chatBubblePresets';
import {
  applyHudThemeToWidgets,
  HUD_THEME_PRESETS,
} from '../data/hudStylePresets';
import {
  BehaviorVocabulary,
  createBlankLevel,
  createEntity,
  makeWidget,
} from '../data/registries';
import type { MakerStore } from '../store/useMakerStore';
import {
  CHARACTER_PRESETS,
  createCharacterPresetDoc,
  createDefaultAddonConfig,
  createDefaultSpikesConfig,
  createMuzzlePreset,
} from '../three/characterMakerBuilder';
import {
  createBeardPresetConfig,
  createMustachePresetConfig,
  createSideburnsPresetConfig,
  resolveFacialHairConfig,
} from '../three/facialHairBuilder';
import * as THREE from 'three';
import {
  OBJECT_PRIMITIVE_CATALOG,
  buildPartGeometry,
  centerAndGroundObjectDoc,
  computePartWorldMatrix,
  createDefaultMaterialFinish,
  createDefaultPartSpec,
} from '../three/objectMakerBuilder';
import { performBooleanCsg, serializeBufferGeometry } from '../three/meshCsg';
import {
  PLANT_SHAPE_CATALOG,
  createClusterGroupAndParts,
  createStarterPlantDoc,
  getPlantShapeMeta,
  isPlantShape,
} from '../three/plantMakerBuilder';
import {
  MONSTER_PRESETS,
  createDefaultMonsterBlueprint,
  resolveMonsterBlueprint,
  type ResolvedMonsterBlueprint,
} from '../three/quadrupedMonsterBuilder';
import {
  MONSTER_ABILITY_CATALOG,
  MONSTER_ATTACK_CATALOG,
} from '../three/monsterAttackVfx';
import type {
  ActionButtonBinding,
  AssetCategory,
  BaddieWindupClueStyle,
  BehaviorCard,
  BiomeId,
  BonePoseAngles,
  BuildingMaterialId,
  CanopyCrownSilhouette,
  CanopyLeafShape,
  CaveGrotto,
  CharacterBeardStyle,
  CharacterBeakStyle,
  CharacterBodyGearStyle,
  CharacterEarStyle,
  CharacterEyebrowExpression,
  CharacterEyewearStyle,
  CharacterFootStyle,
  CharacterHairStyle,
  CharacterHandStyle,
  CharacterHeadGearStyle,
  CharacterHornStyle,
  CharacterLimbProfile,
  CharacterMakerDoc,
  CharacterMaterialFinish,
  CharacterMouthStyle,
  CharacterMustacheStyle,
  CharacterMuzzlePresetId,
  CharacterNoseStyle,
  CharacterPresetId,
  CharacterSideburnsStyle,
  CharacterSpikesStyle,
  CharacterSpikesZone,
  CharacterSurfaceCoatMode,
  CharacterTailStyle,
  CharacterWingStyle,
  ChatBubbleShadow,
  ChatBubbleShape,
  ChatBubbleStyle,
  ChatBubbleTailStyle,
  ChatDisplayMode,
  ChatFontId,
  ChatPanelThemeId,
  CompleteCondition,
  ConiferShapeStyle,
  CreatureExpressionMood,
  BuiltinMechanismTemplate,
  CustomClipSlot,
  CustomMotionPreset,
  CustomPoseKeyframe,
  EntityKind,
  FeatureFrequency,
  FruitDistributionMode,
  GameLevel,
  HUDWidget,
  HudBarStyle,
  HudBorderStyle,
  HudButtonStyle,
  HudJoystickStyle,
  HudSurfaceTexture,
  HudThemePresetId,
  HudWidgetShape,
  LeafSeasonPresetId,
  LevelEntity,
  MechanismKind,
  MonsterAbilityId,
  MonsterAttackType,
  MonsterBlueprint,
  MonsterEarStyle,
  MonsterHeadStyle,
  MonsterHornStyle,
  MonsterPawStyle,
  MonsterTailStyle,
  MonsterWingStyle,
  MotionEasing,
  ObjectAttachBodyPart,
  ObjectMakerDoc,
  ObjectMechanism,
  ObjectPartSpec,
  ObjectPrimitiveShapeId,
  ObjectSdfBlobConfig,
  ObjectSdfNode,
  ObjectSplineConfig,
  ObjectSplineProfile,
  PlantClusterLayout,
  PlantClusterRecipe,
  PlantLeafPatternId,
  PlantShapeId,
  PlatformMotionType,
  PlatformPreset,
  ProceduralTerrainConfig,
  ProceduralTerrainPresetId,
  RigBoneRole,
  RoadSpline,
  SidePlatformSegment,
  SidePlatformSegmentStyle,
  SideScrollerBackdropStyle,
  SideScrollerConfig,
  SideScrollerLayoutStyle,
  SideScrollerSecretRoom,
  SideScrollerThemeId,
  SideScrollerVineOrLadder,
  SkyPresetId,
  StorybookThemeId,
  StylizedCanopyConfig,
  TerrainData,
  TreeBarkStyle,
  TreeGeneratorMode,
  TreeSpeciesType,
  VehicleCustomSpec,
  VehicleRoofStyle,
  VehicleWheelStyle,
  VehicleWingStyle,
  CarPresetId,
  DriverTypeId,
  DrivingCameraView,
  DrivingConfig,
  DrivingPhysicsId,
  DungeonFloorStyle,
  DungeonPropStyle,
  DungeonStyleConfig,
  DungeonTrapStyle,
  DungeonWallStyle,
  PropPresetId,
  RoguelikeConfig,
  RoguelikeScenarioKind,
  RpgLootMode,
  RpgPathStyle,
  RpgScenarioId,
  WaterBodyConfig,
  WeatherKind,
  WidgetAnchor,
  WidgetKind,
} from '../types/maker';
import {
  BOSS_NAMES,
  DUNGEON_FLOOR_STYLE_META,
  DUNGEON_PROP_STYLE_META,
  DUNGEON_THEME_PRESETS,
  DUNGEON_TRAP_STYLE_META,
  DUNGEON_WALL_STYLE_META,
  DungeonGenerator,
  ENEMY_ARCHETYPES,
  SCENARIO_BOSS_NAMES,
  SCENARIO_ENEMY_ARCHETYPES,
  applyDungeonStyleToLevel,
} from '../services/DungeonGenerator';
import { DEFAULT_ROGUELIKE_CONFIG } from '../data/roguelikeEngine';
import { getDefaultMechanismsForTemplate } from '../three/mechanismController';
import type { AiApplyOptions, CharacterPromptGuide } from './studioBridge';
import {
  DrivingChasmGap,
  DrivingWaypoints,
  IslandTerrain,
  applyMountainCaveToTerrain,
  applyRoadSplineToTerrain,
  carveRpgRiverGorgeTerrain,
  carveWaterBodyIntoTerrain,
  createCustomDrivingTrackTerrain,
  createDefaultMountainConfig,
  createInitialTerrain,
  createSideScrollerPresetConfig,
  ensureUpgradedTerrain,
  getEnvironmentType,
  getSideScrollerThemeLayers,
  getTerrainRadius,
  levelWorldToBoard,
  normalizeCaveGrotto,
  sampleLevelHeight,
  sampleTerrainHeight,
  uid,
} from '../utils/terrain';
import {
  LAND_REGION_PALETTE,
  createEmptyWorldMap,
  createScratchOceanTerrain,
  ensureWorldMapForProject,
  getWorldMapRadius,
} from '../utils/worldMap';
import {
  createDefaultProceduralConfig,
  generateProceduralTerrainFromConfig,
  normalizeProceduralConfig,
} from '../utils/proceduralTerrain';

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

const NAMED_HEX_MAP: Record<string, string> = {
  brown: '#6D442B',
  'dark brown': '#3E2723',
  'light brown': '#8D6E63',
  tan: '#D2B48C',
  beige: '#F5F5DC',
  red: '#DC2626',
  'dark red': '#991B1B',
  crimson: '#B91C1C',
  orange: '#EA580C',
  yellow: '#FACC15',
  gold: '#F59E0B',
  golden: '#F59E0B',
  amber: '#D97706',
  green: '#16A34A',
  'dark green': '#15803D',
  'forest green': '#166534',
  lime: '#84CC16',
  emerald: '#10B981',
  teal: '#0D9488',
  cyan: '#06B6D4',
  blue: '#2563EB',
  navy: '#1E3A8A',
  'royal blue': '#1D4ED8',
  'sky blue': '#38BDF8',
  purple: '#9333EA',
  violet: '#7C3AED',
  magenta: '#C026D3',
  pink: '#EC4899',
  rose: '#F43F5E',
  white: '#F9FAFB',
  cream: '#FEF3C7',
  ivory: '#FDFBF7',
  gray: '#6B7280',
  grey: '#6B7280',
  'dark gray': '#374151',
  'dark grey': '#374151',
  'light gray': '#D1D5DB',
  'light grey': '#D1D5DB',
  black: '#111827',
  charcoal: '#1F2937',
  bronze: '#92400E',
  copper: '#B45309',
  silver: '#94A3B8',
  steel: '#64748B',
  iron: '#475569',
  pewter: '#6B7280',
  rust: '#9A3412',
  maroon: '#831843',
  lavender: '#C4B5FD',
  mint: '#6EE7B7',
  olive: '#65A30D',
  coral: '#FB7185',
  peach: '#FDBA74',
};

function hexColor(v: unknown, fallback: string): string {
  if (typeof v === 'string') {
    const clean = v.trim().toLowerCase();
    if (NAMED_HEX_MAP[clean]) {
      return NAMED_HEX_MAP[clean];
    }
    for (const [name, hex] of Object.entries(NAMED_HEX_MAP)) {
      if (clean === name || clean.startsWith(name + ' ') || clean.endsWith(' ' + name)) {
        return hex;
      }
    }
    const hexCandidate = clean.startsWith('#') ? clean : `#${clean}`;
    if (/^#[0-9a-f]{6}$/i.test(hexCandidate) || /^#[0-9a-f]{3}$/i.test(hexCandidate)) {
      return hexCandidate;
    }
  }
  return fallback;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && allowed.includes(v as T) ? (v as T) : fallback;
}

function vec3(
  v: unknown,
  fallback: [number, number, number],
  min = -5,
  max = 5
): [number, number, number] {
  if (!Array.isArray(v) || v.length < 3) return fallback;
  return [
    num(v[0], fallback[0], min, max),
    num(v[1], fallback[1], min, max),
    num(v[2], fallback[2], min, max),
  ];
}

// ---------------------------------------------------------------------------
// 1. OBJECT MAKER SANITIZER
// ---------------------------------------------------------------------------
const VALID_OBJECT_SHAPES = OBJECT_PRIMITIVE_CATALOG.map((p) => p.id);
const VALID_MATERIALS: BuildingMaterialId[] = [
  'hewnStone',
  'sandstone',
  'randomCobble',
  'squareFlagstone',
  'crackedSlate',
  'masonryBrick',
  'wattlePlaster',
  'packedDirt',
  'timberPlank',
  'roundLogs',
  'weatheredSlats',
  'thatchedStraw',
  'clayTile',
  'woodShingle',
  'rustedIron',
];
const VALID_ATTACH_PARTS: ObjectAttachBodyPart[] = [
  'rightHand',
  'leftHand',
  'head',
  'back',
  'hips',
];

export interface SanitizedObjectResult {
  name: string;
  category: AssetCategory;
  summary: string;
  attachBodyPart: ObjectAttachBodyPart | null;
  doc: ObjectMakerDoc;
  mechanisms: ObjectMechanism[];
}

export interface ObjectApplyExistingState {
  doc: ObjectMakerDoc;
  mechanisms: ObjectMechanism[];
  name?: string;
  category?: AssetCategory;
  attachBodyPart?: ObjectAttachBodyPart | null;
  modifyExisting?: boolean;
}

export function sanitizeObjectMakerResult(
  raw: Record<string, unknown>,
  existing?: ObjectApplyExistingState
): SanitizedObjectResult {
  const isModify = Boolean(existing?.modifyExisting && existing.doc.parts.length > 0);
  const name = str(raw.name, isModify && existing?.name ? existing.name : 'AI Prop');
  const category = oneOf<AssetCategory>(
    raw.category,
    ['prop', 'scenery', 'building'],
    isModify && existing?.category ? existing.category : 'prop'
  );
  const summary = str(raw.summary, isModify ? `Modified ${name}` : `Generated ${name}`);
  const attachBodyPart =
    raw.attachBodyPart === null
      ? null
      : typeof raw.attachBodyPart === 'string' &&
          VALID_ATTACH_PARTS.includes(raw.attachBodyPart as ObjectAttachBodyPart)
        ? (raw.attachBodyPart as ObjectAttachBodyPart)
        : isModify
          ? existing?.attachBodyPart ?? null
          : null;

  const buildSanitizedPart = (
    p: Record<string, unknown>,
    idx: number,
    prevPart?: ObjectPartSpec
  ): ObjectPartSpec => {
    const shape = oneOf<ObjectPrimitiveShapeId>(
      p.shape,
      VALID_OBJECT_SHAPES,
      prevPart?.shape ?? 'cube'
    );
    const base = prevPart ?? createDefaultPartSpec(shape);
    const hasMat =
      typeof p.materialId === 'string' &&
      VALID_MATERIALS.includes(p.materialId as BuildingMaterialId);
    const matId = hasMat ? (p.materialId as BuildingMaterialId) : undefined;
    const finish = matId
      ? createDefaultMaterialFinish(
          matId,
          hexColor(p.color, prevPart?.material.color ?? '#CBD5E1')
        )
      : prevPart?.material ??
        createDefaultMaterialFinish(undefined, hexColor(p.color, '#CBD5E1'));

    const emissiveHex =
      typeof p.emissive === 'string' ? hexColor(p.emissive, '') : '';

    // Deformers (accept either top-level p.taperStart or nested p.modifiers.taperStart)
    const modRaw =
      p.modifiers && typeof p.modifiers === 'object'
        ? (p.modifiers as Record<string, unknown>)
        : {};
    const getMod = (k: string) => (modRaw[k] !== undefined ? modRaw[k] : p[k]);

    const rawTaperStart = getMod('taperStart');
    const rawTaperEnd = getMod('taperEnd');
    const rawSmoothStart = getMod('taperSmoothStart');
    const rawSmoothEnd = getMod('taperSmoothEnd');
    const rawBendAngle = getMod('bendAngle');
    const rawBendAxis = getMod('bendAxis');
    const rawTwistAngle = getMod('twistAngle');

    const modifiers = {
      ...base.modifiers,
      bevel:
        getMod('bevel') !== undefined
          ? num(getMod('bevel'), base.modifiers.bevel, 0, 0.35)
          : base.modifiers.bevel,
      segments:
        getMod('segments') !== undefined
          ? Math.round(num(getMod('segments'), base.modifiers.segments ?? 16, 8, 32))
          : base.modifiers.segments,
      taperStart:
        rawTaperStart !== undefined
          ? num(rawTaperStart, base.modifiers.taperStart ?? 1, 0.05, 2.2)
          : base.modifiers.taperStart,
      taperEnd:
        rawTaperEnd !== undefined
          ? num(rawTaperEnd, base.modifiers.taperEnd ?? 1, 0.05, 2.2)
          : base.modifiers.taperEnd,
      taperSmoothStart:
        rawSmoothStart !== undefined
          ? num(rawSmoothStart, base.modifiers.taperSmoothStart ?? 0.35, 0.05, 1)
          : base.modifiers.taperSmoothStart,
      taperSmoothEnd:
        rawSmoothEnd !== undefined
          ? num(rawSmoothEnd, base.modifiers.taperSmoothEnd ?? 0.35, 0.05, 1)
          : base.modifiers.taperSmoothEnd,
      bendAngle:
        rawBendAngle !== undefined
          ? num(rawBendAngle, base.modifiers.bendAngle ?? 0, -170, 170)
          : base.modifiers.bendAngle,
      bendAxis:
        rawBendAxis === 'x' || rawBendAxis === 'z'
          ? (rawBendAxis as 'x' | 'z')
          : base.modifiers.bendAxis,
      twistAngle:
        rawTwistAngle !== undefined
          ? num(rawTwistAngle, base.modifiers.twistAngle ?? 0, -360, 360)
          : base.modifiers.twistAngle,
    };

    // Sanitize splineConfig (accept nested p.splineConfig or top-level p.points)
    let splineConfig: ObjectSplineConfig | undefined = base.splineConfig;
    const rawSpline =
      p.splineConfig && typeof p.splineConfig === 'object'
        ? (p.splineConfig as Record<string, unknown>)
        : Array.isArray(p.points)
          ? p
          : null;
    if (shape === 'splineTube' && rawSpline) {
      const rawPts = Array.isArray(rawSpline.points) ? rawSpline.points : [];
      const parsedPts: [number, number, number][] = [];
      for (const entry of rawPts.slice(0, 16)) {
        if (Array.isArray(entry) && entry.length >= 3) {
          parsedPts.push([
            num(entry[0], 0, -4, 4),
            num(entry[1], 0, -4, 4),
            num(entry[2], 0, -4, 4),
          ]);
        }
      }
      const fallbackPts = base.splineConfig?.points ?? [
        [0, -0.6, -0.14],
        [0, 0, 0.14],
        [0, 0.6, -0.14],
      ];
      const finalPts = parsedPts.length >= 2 ? parsedPts : fallbackPts;
      const rawRadii = Array.isArray(rawSpline.pointRadii) ? rawSpline.pointRadii : null;
      const pointRadii =
        rawRadii && rawRadii.length === finalPts.length
          ? rawRadii.map((r) => num(r, 1, 0.08, 3.0))
          : undefined;
      splineConfig = {
        points: finalPts,
        ...(pointRadii ? { pointRadii } : {}),
        profile: oneOf<ObjectSplineProfile>(
          rawSpline.profile,
          ['round', 'oval', 'flatStave', 'beveledBar'],
          base.splineConfig?.profile ?? 'round'
        ),
        radius: num(rawSpline.radius, base.splineConfig?.radius ?? 0.045, 0.006, 0.6),
        ovalness: num(rawSpline.ovalness, base.splineConfig?.ovalness ?? 0.55, 0.15, 2.0),
        taperStart: num(rawSpline.taperStart ?? modifiers.taperStart, 1, 0.05, 2.2),
        taperEnd: num(rawSpline.taperEnd ?? modifiers.taperEnd, 1, 0.05, 2.2),
        taperSmoothStart: num(rawSpline.taperSmoothStart ?? modifiers.taperSmoothStart, 0.35, 0.05, 1),
        taperSmoothEnd: num(rawSpline.taperSmoothEnd ?? modifiers.taperSmoothEnd, 0.35, 0.05, 1),
        closed: Boolean(rawSpline.closed),
        steps: Math.round(num(rawSpline.steps, Math.max(24, finalPts.length * 7), 12, 72)),
        radialSegments: Math.round(num(rawSpline.radialSegments ?? modifiers.segments, 14, 6, 24)),
        mirrorSymmetry: oneOf(rawSpline.mirrorSymmetry, ['none', 'y', 'x'] as const, 'none'),
      };
    }

    // Sanitize latheProfile
    let latheProfile: [number, number][] | undefined = base.latheProfile;
    if (shape === 'lathe' && Array.isArray(p.latheProfile)) {
      const pts: [number, number][] = [];
      for (const entry of p.latheProfile.slice(0, 24)) {
        if (Array.isArray(entry) && entry.length >= 2) {
          pts.push([num(entry[0], 0.15, 0.004, 2.5), num(entry[1], 0, -3, 3)]);
        }
      }
      if (pts.length >= 2) latheProfile = pts;
    }

    // Sanitize sdfBlobConfig
    let sdfBlobConfig: ObjectSdfBlobConfig | undefined = base.sdfBlobConfig;
    const rawSdf =
      p.sdfBlobConfig && typeof p.sdfBlobConfig === 'object'
        ? (p.sdfBlobConfig as Record<string, unknown>)
        : Array.isArray(p.sdfPrimitives)
          ? { primitives: p.sdfPrimitives }
          : null;
    if (shape === 'sdfBlob' && rawSdf) {
      const rawNodes = Array.isArray(rawSdf.primitives) ? rawSdf.primitives : [];
      const nodes: ObjectSdfNode[] = [];
      for (const entry of rawNodes.slice(0, 14)) {
        if (!entry || typeof entry !== 'object') continue;
        const n = entry as Record<string, unknown>;
        const rawKind =
          n.kind === 'box'
            ? 'roundedBox'
            : n.kind === 'cone'
              ? 'capsule'
              : n.kind;
        nodes.push({
          kind: oneOf(rawKind, ['ellipsoid', 'capsule', 'roundedBox'] as const, 'ellipsoid'),
          op: n.op === 'sub' ? 'sub' : 'add',
          a: vec3(n.a, [0, 0, 0], -3, 3),
          b: vec3(n.b, [0.22, 0.22, 0.22], -3, 3),
          ...(n.startRadius !== undefined ? { startRadius: num(n.startRadius, 0.14, 0.015, 0.8) } : {}),
          ...(n.midRadius !== undefined ? { midRadius: num(n.midRadius, 0.14, 0.015, 0.8) } : {}),
          ...(n.endRadius !== undefined ? { endRadius: num(n.endRadius, 0.12, 0.01, 0.8) } : {}),
          ...(n.curvature !== undefined ? { curvature: num(n.curvature, 0, -0.8, 0.8) } : {}),
          ...(n.roundness !== undefined ? { roundness: num(n.roundness, 0.05, 0.005, 0.3) } : {}),
        });
      }
      if (nodes.length > 0) {
        sdfBlobConfig = {
          blendK: num(rawSdf.blendK, 0.12, 0.02, 0.4),
          resolution: Math.round(num(rawSdf.resolution, 28, 18, 38)),
          primitives: nodes,
        };
      }
    }

    return {
      ...base,
      id: prevPart?.id ?? uid(),
      shape,
      name: str(p.name, prevPart?.name ?? `Part_${idx + 1}`),
      position:
        p.position !== undefined
          ? vec3(p.position, base.position, -4, 4)
          : base.position,
      rotation:
        p.rotation !== undefined
          ? vec3(p.rotation, base.rotation, -180, 180)
          : base.rotation,
      dimensions:
        p.dimensions !== undefined
          ? vec3(p.dimensions, base.dimensions, 0.01, 4)
          : base.dimensions,
      modifiers,
      ...(splineConfig ? { splineConfig } : {}),
      ...(latheProfile ? { latheProfile } : {}),
      ...(sdfBlobConfig ? { sdfBlobConfig } : {}),
      ...(p.isCutter === true ? { isCutter: true } : {}),
      material: {
        ...finish,
        color:
          typeof p.color === 'string'
            ? hexColor(p.color, finish.color)
            : finish.color,
        roughness:
          p.roughness !== undefined
            ? num(p.roughness, finish.roughness, 0.05, 1)
            : finish.roughness,
        metalness:
          p.metalness !== undefined
            ? num(p.metalness, finish.metalness, 0, 1)
            : finish.metalness,
        ...(emissiveHex
          ? {
              emissive: emissiveHex,
              emissiveIntensity: num(
                p.emissiveIntensity,
                finish.emissiveIntensity ?? 1.0,
                0,
                3
              ),
            }
          : {}),
      },
    };
  };

  const rawParts = Array.isArray(raw.parts) ? raw.parts : [];
  let parts: ObjectPartSpec[] = [];
  const cutterTargetsById = new Map<string, string[]>();

  const trackCutTargets = (partId: string, entry: Record<string, unknown>) => {
    if (entry.isCutter === true && Array.isArray(entry.cutTargets)) {
      const list = entry.cutTargets
        .map((t) => (typeof t === 'string' ? t.trim().toLowerCase() : ''))
        .filter(Boolean);
      if (list.length > 0) cutterTargetsById.set(partId, list);
    }
  };

  if (isModify && existing && raw.replaceAll !== true) {
    parts = existing.doc.parts.map((pt) => ({ ...pt }));
    rawParts.slice(0, 18).forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const p = entry as Record<string, unknown>;
      const targetName = typeof p.name === 'string' ? p.name.trim().toLowerCase() : '';
      const matchIdx = targetName
        ? parts.findIndex((existingPt) => existingPt.name.toLowerCase() === targetName)
        : -1;
      if (matchIdx >= 0) {
        parts[matchIdx] = buildSanitizedPart(p, matchIdx, parts[matchIdx]);
        trackCutTargets(parts[matchIdx].id, p);
      } else {
        const added = buildSanitizedPart(p, parts.length + idx);
        parts.push(added);
        trackCutTargets(added.id, p);
      }
    });
  } else {
    rawParts.slice(0, 18).forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const p = entry as Record<string, unknown>;
      const added = buildSanitizedPart(p, idx);
      parts.push(added);
      trackCutTargets(added.id, p);
    });
  }

  // Automatically execute CSG boolean subtract for any AI cutter parts (`isCutter: true`)
  const cutters = parts.filter((pt) => pt.isCutter);
  if (cutters.length > 0) {
    let solids = parts.filter((pt) => !pt.isCutter);
    const tempDoc: ObjectMakerDoc = { version: 1, parts, groups: existing?.doc.groups ?? [] };
    for (const cutter of cutters) {
      const cutGeo = buildPartGeometry(cutter);
      const cutMat = computePartWorldMatrix(tempDoc, cutter);
      cutGeo.computeBoundingBox();
      const cutBox = cutGeo.boundingBox?.clone().applyMatrix4(cutMat);
      const targetNames = cutterTargetsById.get(cutter.id);

      solids = solids.map((solid) => {
        if (targetNames && !targetNames.includes(solid.name.toLowerCase())) {
          return solid;
        }
        const solidGeo = buildPartGeometry(solid);
        const solidMat = computePartWorldMatrix(tempDoc, solid);
        solidGeo.computeBoundingBox();
        const solidBox = solidGeo.boundingBox?.clone().applyMatrix4(solidMat);
        if (cutBox && solidBox && !cutBox.intersectsBox(solidBox)) {
          solidGeo.dispose();
          return solid;
        }
        const csgRes = performBooleanCsg('subtract', solidGeo, solidMat, cutGeo, cutMat);
        solidGeo.dispose();
        if (!csgRes) return solid;

        csgRes.geometry.computeBoundingBox();
        const sz = new THREE.Vector3();
        csgRes.geometry.boundingBox?.getSize(sz);
        const baked = serializeBufferGeometry(csgRes.geometry);
        csgRes.geometry.dispose();
        return {
          ...solid,
          parentGroupId: null,
          shape: 'csgResult',
          position: [
            Number(csgRes.center.x.toFixed(4)),
            Number(csgRes.center.y.toFixed(4)),
            Number(csgRes.center.z.toFixed(4)),
          ],
          rotation: [0, 0, 0],
          dimensions: [
            Number(Math.max(0.01, sz.x).toFixed(3)),
            Number(Math.max(0.01, sz.y).toFixed(3)),
            Number(Math.max(0.01, sz.z).toFixed(3)),
          ],
          modifiers: {
            ...solid.modifiers,
            bevel: 0,
            chamfer: 0,
            roundness: 0,
            edgeWear: 0,
            bendAngle: 0,
            twistAngle: 0,
            taperStart: 1,
            taperEnd: 1,
          },
          bakedGeometry: baked,
        };
      });
      cutGeo.dispose();
    }
    if (solids.length > 0) {
      parts = solids;
    }
  }

  if (parts.length === 0) {
    parts.push(createDefaultPartSpec('cube'));
  }

  const rawDoc: ObjectMakerDoc = isModify && existing
    ? {
        ...existing.doc,
        parts,
        attachBodyPart: attachBodyPart ?? undefined,
      }
    : {
        version: 1,
        parts,
        groups: [],
        attachBodyPart: attachBodyPart ?? undefined,
      };
  const doc = isModify && existing ? rawDoc : centerAndGroundObjectDoc(rawDoc).doc;

  const rawMechs = Array.isArray(raw.mechanisms) ? raw.mechanisms : [];
  const mechanisms: ObjectMechanism[] = isModify && existing ? [...existing.mechanisms] : [];
  rawMechs.slice(0, 4).forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const m = entry as Record<string, unknown>;
    const targetName = str(m.targetPartName, '');
    const matchPart =
      doc.parts.find((pt) => pt.name.toLowerCase() === targetName.toLowerCase()) ??
      doc.parts[0];
    if (!matchPart) return;
    const mechKind = oneOf<MechanismKind>(
      m.kind,
      ['hinge', 'slider', 'spinner', 'pendulum', 'springBounce', 'transporter'],
      'hinge'
    );
    const defaultTriggers =
      mechKind === 'springBounce'
        ? [
            {
              id: uid(),
              event: 'playerTouches' as const,
              radius: 1.5,
              action: 'open' as const,
              condition: 'none' as const,
              sound: 'jump' as const,
            },
          ]
        : mechKind === 'transporter'
        ? [
            {
              id: uid(),
              event: 'playerUses' as const,
              radius: 2.2,
              action: 'toggle' as const,
              condition: 'none' as const,
              sound: 'sparkle' as const,
            },
          ]
        : [];
    const nextMech: ObjectMechanism = {
      id: uid(),
      name: str(m.name, `${matchPart.name} Motion`),
      targetNodePath: matchPart.name,
      targetLabel: matchPart.name,
      kind: mechKind,
      axis: oneOf(m.axis, ['x', 'y', 'z'] as const, mechKind === 'pendulum' ? 'z' : 'y'),
      pivot: [...matchPart.position] as [number, number, number],
      restAngleDeg: 0,
      openAngleDeg: num(m.openAngleDeg, 90, -180, 180),
      restOffset: 0,
      openOffset: num(m.openOffset, mechKind === 'springBounce' ? 0.45 : 0.5, -2, 2),
      duration: num(m.duration, mechKind === 'springBounce' ? 0.25 : 0.7, 0.15, 4),
      easing: 'smooth',
      playbackMode: mechKind === 'spinner' || mechKind === 'pendulum' ? 'loop' : 'toggle',
      spinSpeedDegPerSec:
        mechKind === 'spinner' ? num(m.spinSpeedDegPerSec, 150, -720, 720) : undefined,
      swingAmplitudeDeg:
        mechKind === 'pendulum' ? num(m.swingAmplitudeDeg, 48, 5, 140) : undefined,
      swingFrequencyHz:
        mechKind === 'pendulum' ? num(m.swingFrequencyHz, 0.7, 0.15, 3.0) : undefined,
      bounceVelocity:
        mechKind === 'springBounce' ? num(m.bounceVelocity, 18.5, 6, 36) : undefined,
      transportLabel:
        mechKind === 'transporter' ? str(m.transportLabel, 'Warp!') : undefined,
      isHazard: Boolean(m.isHazard),
      triggers: defaultTriggers,
    };
    const existingMechIdx = mechanisms.findIndex(
      (em) => em.name.toLowerCase() === nextMech.name.toLowerCase()
    );
    if (existingMechIdx >= 0) {
      mechanisms[existingMechIdx] = { ...nextMech, id: mechanisms[existingMechIdx].id };
    } else {
      mechanisms.push(nextMech);
    }
  });

  return { name, category, summary, attachBodyPart, doc, mechanisms };
}

// ---------------------------------------------------------------------------
// 2. PLANT MAKER SANITIZER
// ---------------------------------------------------------------------------
const VALID_PLANT_SHAPES = PLANT_SHAPE_CATALOG.map((p) => p.id);
const VALID_PLANT_PATTERNS: PlantLeafPatternId[] = [
  'solid',
  'veins',
  'ribs',
  'variegated',
  'spotted',
  'striped',
  'gradientTip',
  'bioluminescent',
];

export interface SanitizedPlantResult {
  name: string;
  summary: string;
  doc: ObjectMakerDoc;
}

export function sanitizePlantMakerResult(
  raw: Record<string, unknown>,
  existing?: { doc: ObjectMakerDoc; name?: string; modifyExisting?: boolean }
): SanitizedPlantResult {
  const isModify = Boolean(existing?.modifyExisting);
  const name = str(raw.name, isModify && existing?.name ? existing.name : 'AI Botanical Plant');
  const summary = str(raw.summary, isModify ? `Modified ${name}` : `Generated ${name}`);
  const prevClusterGroup = isModify ? existing?.doc.groups[0] : undefined;
  const prevRecipe = prevClusterGroup?.plantCluster;

  const rawCluster =
    raw.cluster && typeof raw.cluster === 'object'
      ? (raw.cluster as Record<string, unknown>)
      : {};
  const hasClusterUpdates = Object.keys(rawCluster).length > 0;

  let clusterParts: ObjectPartSpec[] = [];
  let clusterGroups = existing?.doc.groups ?? [];

  if (!isModify || !prevRecipe || hasClusterUpdates) {
    const shape = oneOf<PlantShapeId>(
      rawCluster.shape,
      VALID_PLANT_SHAPES,
      prevRecipe?.shape ?? 'leafBanana'
    );
    const meta = getPlantShapeMeta(shape);
    const pattern = oneOf<PlantLeafPatternId>(
      rawCluster.pattern,
      VALID_PLANT_PATTERNS,
      prevRecipe?.basePlant?.pattern ?? meta.defaultPattern
    );
    const dims =
      rawCluster.baseDimensions !== undefined
        ? vec3(rawCluster.baseDimensions, prevRecipe?.baseDimensions ?? [...meta.defaultSize], 0.05, 2.5)
        : prevRecipe?.baseDimensions ?? [...meta.defaultSize];
    const baseColor = hexColor(
      rawCluster.baseColor,
      prevRecipe?.baseColor ?? meta.defaultColor
    );

    const recipe: PlantClusterRecipe = {
      target: oneOf(
        rawCluster.target,
        ['leaf', 'petal', 'fantasy'] as const,
        prevRecipe?.target ?? 'leaf'
      ),
      shape,
      count:
        rawCluster.count !== undefined
          ? Math.round(num(rawCluster.count, prevRecipe?.count ?? 8, 2, 20))
          : prevRecipe?.count ?? 8,
      layout: oneOf<PlantClusterLayout>(
        rawCluster.layout,
        ['fan', 'randomCenter', 'spiral'],
        prevRecipe?.layout ?? 'fan'
      ),
      symmetrical:
        typeof rawCluster.symmetrical === 'boolean'
          ? rawCluster.symmetrical
          : prevRecipe?.symmetrical ?? false,
      randomness: num(rawCluster.randomness, prevRecipe?.randomness ?? 0.28, 0, 1),
      fanAngleDeg: num(rawCluster.fanAngleDeg, prevRecipe?.fanAngleDeg ?? 50, 10, 85),
      arcSpanDeg: num(rawCluster.arcSpanDeg, prevRecipe?.arcSpanDeg ?? 360, 60, 360),
      centerRadius: num(rawCluster.centerRadius, prevRecipe?.centerRadius ?? 0.08, 0, 0.6),
      hubHeight: num(rawCluster.hubHeight, prevRecipe?.hubHeight ?? 0.14, 0, 0.9),
      minScale: num(rawCluster.minScale, prevRecipe?.minScale ?? 0.78, 0.3, 1.5),
      maxScale: num(rawCluster.maxScale, prevRecipe?.maxScale ?? 1.2, 0.4, 2.0),
      tierLayers: Math.round(
        num(rawCluster.tierLayers, prevRecipe?.tierLayers ?? 2, 1, 3)
      ),
      includeFlowerCore:
        typeof rawCluster.includeFlowerCore === 'boolean'
          ? rawCluster.includeFlowerCore
          : prevRecipe?.includeFlowerCore ?? false,
      coreColor: hexColor(rawCluster.coreColor, prevRecipe?.coreColor ?? '#F59E0B'),
      baseDimensions: dims,
      baseColor,
      seed: prevRecipe?.seed ?? Math.floor(Math.random() * 9000 + 100),
      basePlant: {
        pattern,
        accentColor: hexColor(
          rawCluster.accentColor,
          prevRecipe?.basePlant?.accentColor ?? meta.defaultAccentColor
        ),
        tipColor: hexColor(
          rawCluster.tipColor,
          prevRecipe?.basePlant?.tipColor ?? meta.defaultTipColor
        ),
        emissiveColor:
          typeof rawCluster.emissiveColor === 'string'
            ? hexColor(rawCluster.emissiveColor, baseColor)
            : prevRecipe?.basePlant?.emissiveColor,
        emissiveIntensity: num(
          rawCluster.emissiveIntensity,
          prevRecipe?.basePlant?.emissiveIntensity ?? meta.defaultEmissiveIntensity ?? 0,
          0,
          2.5
        ),
        droop: num(rawCluster.droop, prevRecipe?.basePlant?.droop ?? meta.defaultDroop, -1, 1),
        cup: num(rawCluster.cup, prevRecipe?.basePlant?.cup ?? meta.defaultCup, 0, 1),
        ruffle: num(rawCluster.ruffle, prevRecipe?.basePlant?.ruffle ?? meta.defaultRuffle, 0, 1),
        veinDepth: num(rawCluster.veinDepth, prevRecipe?.basePlant?.veinDepth ?? 0.48, 0, 1),
        doubleSided: true,
      },
    };

    const builtCluster = createClusterGroupAndParts(recipe, `${name}_Cluster`);
    clusterParts = builtCluster.parts;
    clusterGroups = [builtCluster.group];
  } else if (prevClusterGroup) {
    clusterParts = existing!.doc.parts.filter((pt) => pt.parentGroupId === prevClusterGroup.id);
    clusterGroups = existing!.doc.groups;
  }

  const prevExtras =
    isModify && existing
      ? existing.doc.parts.filter(
          (pt) => !pt.parentGroupId || pt.parentGroupId !== prevClusterGroup?.id
        )
      : [];
  const extraParts: ObjectPartSpec[] = [...prevExtras];
  const rawExtras = Array.isArray(raw.extraParts) ? raw.extraParts : [];
  rawExtras.slice(0, 8).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const ep = entry as Record<string, unknown>;
    const eShape = isPlantShape(String(ep.shape ?? ''))
      ? (ep.shape as PlantShapeId)
      : 'stemCurved';
    const eMeta = getPlantShapeMeta(eShape);
    const base = createDefaultPartSpec(eShape);
    const col = hexColor(ep.color, eMeta.defaultColor);
    const em = typeof ep.emissive === 'string' ? hexColor(ep.emissive, '') : '';
    extraParts.push({
      ...base,
      id: uid(),
      name: str(ep.name, `${eMeta.defaultName}_${idx + 1}`),
      position: vec3(ep.position, [0, 0.25, 0], -2, 2),
      dimensions: vec3(ep.dimensions, eMeta.defaultSize, 0.05, 2.2),
      material: {
        ...base.material,
        color: col,
        ...(em
          ? {
              emissive: em,
              emissiveIntensity: num(ep.emissiveIntensity, 0.9, 0, 2.5),
            }
          : {}),
      },
    });
  });

  const starter = isModify && existing ? existing.doc : createStarterPlantDoc();
  const rawDoc: ObjectMakerDoc = {
    ...starter,
    groups: clusterGroups,
    parts: [...clusterParts, ...extraParts],
  };
  const doc = isModify ? rawDoc : centerAndGroundObjectDoc(rawDoc).doc;
  return { name, summary, doc };
}

// ---------------------------------------------------------------------------
// 3. TREE CANOPY SANITIZER
// ---------------------------------------------------------------------------
export interface SanitizedTreeResult {
  name: string;
  summary: string;
  config: StylizedCanopyConfig;
}

export function sanitizeTreeCanopyResult(
  raw: Record<string, unknown>,
  prevCfg?: StylizedCanopyConfig
): SanitizedTreeResult {
  const treeType = oneOf<TreeSpeciesType>(
    raw.treeType,
    ['oak', 'conifer', 'birch', 'fantasy', 'custom'],
    prevCfg?.treeType ?? 'oak'
  );
  const base = createDefaultSpeciesConfig(treeType);
  const fallback = prevCfg ? { ...createDefaultCanopyConfig(), ...base, ...prevCfg } : base;

  const minPuffs = Math.round(num(raw.minPuffs, fallback.minPuffs, 2, 16));
  const maxPuffs = Math.max(
    minPuffs,
    Math.round(num(raw.maxPuffs, fallback.maxPuffs, 2, 18))
  );

  const config: StylizedCanopyConfig = {
    ...fallback,
    enabled: true,
    treeType,
    customTypeName:
      treeType === 'custom'
        ? str(raw.customTypeName, str(raw.name, 'Custom Tree'))
        : fallback.customTypeName,
    treeGeneratorMode: oneOf<TreeGeneratorMode>(
      raw.treeGeneratorMode,
      ['stylized', 'ezTree'],
      fallback.treeGeneratorMode ?? 'stylized'
    ),
    barkStyle: oneOf<TreeBarkStyle>(
      raw.barkStyle,
      ['oak', 'pine', 'birch', 'rough', 'painterly', 'textural', 'cartoony', 'knotty', 'fantasy'],
      fallback.barkStyle ?? 'oak'
    ),
    barkColor: hexColor(raw.barkColor, fallback.barkColor),
    trunkHeight: num(raw.trunkHeight, fallback.trunkHeight, 1.8, 12),
    trunkThickness: num(raw.trunkThickness, fallback.trunkThickness, 0.25, 2.8),
    trunkLean: num(raw.trunkLean, fallback.trunkLean, 0, 0.8),
    majorBranchCount: Math.round(
      num(raw.majorBranchCount, fallback.majorBranchCount ?? 4, 0, 7)
    ),
    majorBranchLength: num(
      raw.majorBranchLength,
      fallback.majorBranchLength ?? 1.4,
      0.3,
      3.0
    ),
    majorBranchThickness: num(
      raw.majorBranchThickness,
      fallback.majorBranchThickness ?? 0.9,
      0.25,
      2.0
    ),
    majorBranchSpread: num(
      raw.majorBranchSpread,
      fallback.majorBranchSpread ?? 0.72,
      0.15,
      1.5
    ),
    majorBranchDroop: num(
      raw.majorBranchDroop,
      fallback.majorBranchDroop ?? 0,
      -1,
      1
    ),
    gnarlAmount: num(raw.gnarlAmount, fallback.gnarlAmount ?? 0.35, 0, 1),
    hollowMode: oneOf<FeatureFrequency>(
      raw.hollowMode,
      ['none', 'some', 'lots', 'all'],
      fallback.hollowMode ?? 'none'
    ),
    rootMode: oneOf<FeatureFrequency>(
      raw.rootMode,
      ['none', 'some', 'lots', 'all'],
      fallback.rootMode ?? 'some'
    ),
    rootCount: Math.round(num(raw.rootCount, fallback.rootCount ?? 5, 2, 9)),
    rootReach: num(raw.rootReach, fallback.rootReach ?? 1.5, 0.5, 3.2),
    rootArchHeight: num(raw.rootArchHeight, fallback.rootArchHeight ?? 0.4, 0, 1.1),
    silhouette: oneOf<CanopyCrownSilhouette>(
      raw.silhouette,
      ['dome', 'umbrella', 'cypress', 'tiered', 'windswept'],
      fallback.silhouette
    ),
    minPuffs,
    maxPuffs,
    canopyHeight: num(raw.canopyHeight, fallback.canopyHeight, 1.2, 8),
    basePuffSize: num(raw.basePuffSize, fallback.basePuffSize, 0.6, 4.5),
    foliageBaseColor: hexColor(
      raw.foliageBaseColor,
      fallback.foliageBaseColor ?? '#4FA83B'
    ),
    canopyLeavesEnabled:
      typeof raw.canopyLeavesEnabled === 'boolean'
        ? raw.canopyLeavesEnabled
        : fallback.canopyLeavesEnabled ?? true,
    canopyLeafShape: oneOf<CanopyLeafShape>(
      raw.canopyLeafShape,
      ['basic', 'oak', 'maple', 'triple'],
      fallback.canopyLeafShape ?? 'oak'
    ),
    canopyLeafSeason: oneOf<LeafSeasonPresetId>(
      raw.canopyLeafSeason,
      ['custom', 'spring', 'summer', 'earlyFall', 'peakAutumn', 'winter', 'blossom', 'mystic'],
      fallback.canopyLeafSeason ?? 'summer'
    ),
    canopyLeafColor: hexColor(
      raw.canopyLeafColor,
      fallback.canopyLeafColor ?? '#5DBB47'
    ),
    canopyLeafCount: Math.round(
      num(raw.canopyLeafCount, fallback.canopyLeafCount ?? 220, 20, 620)
    ),
    coniferTiers: Math.round(num(raw.coniferTiers, fallback.coniferTiers ?? 6, 3, 11)),
    coniferShape: oneOf<ConiferShapeStyle>(
      raw.coniferShape,
      ['classic', 'spire', 'snowDroop', 'flatBough', 'weeping'],
      fallback.coniferShape ?? 'classic'
    ),
    fruitEnabled:
      typeof raw.fruitEnabled === 'boolean'
        ? raw.fruitEnabled
        : Boolean(fallback.fruitEnabled),
    fruitCount: Math.round(num(raw.fruitCount, fallback.fruitCount ?? 8, 0, 32)),
    fruitSize: num(raw.fruitSize, fallback.fruitSize ?? 0.24, 0.08, 0.55),
    fruitColor: hexColor(raw.fruitColor, fallback.fruitColor ?? '#F59E0B'),
    fruitDistribution: oneOf<FruitDistributionMode>(
      raw.fruitDistribution,
      ['outerCrown', 'underCanopy', 'hanging'],
      fallback.fruitDistribution ?? 'hanging'
    ),
    fruitGlow: num(raw.fruitGlow, fallback.fruitGlow ?? 0.2, 0, 1.5),
    windSway: num(raw.windSway, fallback.windSway, 0, 2),
  };

  return {
    name: str(raw.name, `${treeType[0].toUpperCase()}${treeType.slice(1)} Tree`),
    summary: str(raw.summary, `Configured ${treeType} canopy tree`),
    config,
  };
}

// ---------------------------------------------------------------------------
// 4. CHARACTER MAKER SANITIZER
// ---------------------------------------------------------------------------
const VALID_CHAR_PRESETS = CHARACTER_PRESETS.map((p) => p.id);

export interface SanitizedCharacterResult {
  name: string;
  summary: string;
  doc: CharacterMakerDoc;
}

function normalizeMeterWidth(
  rawVal: unknown,
  baseMeter: number,
  minMeter: number,
  maxMeter: number
): number {
  const n = typeof rawVal === 'number' && Number.isFinite(rawVal) ? rawVal : Number(rawVal);
  if (!Number.isFinite(n) || n <= 0) {
    return Math.max(minMeter, Math.min(maxMeter, baseMeter));
  }
  // If AI mistakenly output a scale multiplier (> 0.45) instead of half-width meters, convert relative to baseMeter
  const meters = n > 0.45 ? baseMeter * Math.max(0.65, Math.min(1.55, n)) : n;
  return Number(Math.max(minMeter, Math.min(maxMeter, meters)).toFixed(3));
}

function inferDefaultCharacterPreset(
  raw: Record<string, unknown>,
  guide?: CharacterPromptGuide
): CharacterPresetId {
  if (guide?.archetype === 'humanoid') return 'standardHumanoid';
  if (guide?.archetype === 'bird') return 'storyTweety';
  if (guide?.archetype === 'bug') return 'pocketCritter';
  if (guide?.archetype === 'fantasy') return 'hornedMonster';
  if (guide?.archetype === 'animal') return 'storyBear';

  const text = `${String(raw.name ?? '')} ${String(raw.summary ?? '')}`.toLowerCase();
  if (/\b(knight|paladin|warrior|soldier|wizard|mage|archer|king|queen|prince|princess|pirate|human|girl|boy|man|woman|villager|hero|adventurer)\b/.test(text)) {
    return 'standardHumanoid';
  }
  if (/\b(elf|ranger|fairy)\b/.test(text)) return 'forestElf';
  if (/\b(owl)\b/.test(text)) return 'storyOwl';
  if (/\b(bird|bluebird|songbird|canary|tweety|robin|sparrow|eagle|falcon|hawk|duck|chicken)\b/.test(text)) return 'storyTweety';
  if (/\b(bear|panda)\b/.test(text)) return 'storyBear';
  if (/\b(fox|wolf)\b/.test(text)) return 'storyFox';
  if (/\b(rabbit|bunny|hare)\b/.test(text)) return 'storyRabbit';
  if (/\b(horse|pony|unicorn)\b/.test(text)) return 'storyHorse';
  if (/\b(dragon|lizard|gecko|dino|reptile)\b/.test(text)) return 'storyGecko';
  if (/\b(demon|monster|ogre|gargoyle|goblin|troll)\b/.test(text)) return 'hornedMonster';
  return 'standardHumanoid';
}

export function sanitizeCharacterMakerResult(
  raw: Record<string, unknown>,
  baseDoc?: CharacterMakerDoc,
  characterGuide?: CharacterPromptGuide
): SanitizedCharacterResult {
  const isModify = Boolean(baseDoc);
  const inferredFallback = baseDoc?.presetId ?? inferDefaultCharacterPreset(raw, characterGuide);
  let presetId = oneOf<CharacterPresetId>(
    raw.presetId,
    VALID_CHAR_PRESETS,
    inferredFallback
  );
  if (!baseDoc && characterGuide?.archetype === 'humanoid') {
    if (!['standardHumanoid', 'adventurer', 'forestElf'].includes(presetId)) {
      presetId = 'standardHumanoid';
    }
  } else if (!baseDoc && characterGuide?.archetype === 'bird') {
    if (presetId !== 'storyOwl' && presetId !== 'storyTweety') {
      presetId = 'storyTweety';
    }
  }

  const base = baseDoc ? baseDoc : createCharacterPresetDoc(presetId);
  const isHumanoidPreset =
    presetId === 'standardHumanoid' ||
    presetId === 'adventurer' ||
    presetId === 'forestElf';

  const hasExplicitCoat =
    typeof raw.coatColor === 'string' || typeof raw.torsoColor === 'string';
  const hasExplicitHead =
    typeof raw.headColor === 'string' || typeof raw.skinColor === 'string';
  const hasExplicitLimbs = typeof raw.limbsColor === 'string';

  const coatColor = hexColor(
    raw.coatColor ?? raw.torsoColor,
    base.torso.color || base.head.color || '#64748B'
  );
  const headColor = hasExplicitHead
    ? hexColor(raw.headColor ?? raw.skinColor, base.head.color)
    : !isModify && hasExplicitCoat && !isHumanoidPreset
      ? coatColor
      : undefined;
  const limbsColor = hasExplicitLimbs
    ? hexColor(raw.limbsColor, base.upperLeg.color)
    : !isModify && hasExplicitCoat && !isHumanoidPreset
      ? coatColor
      : undefined;

  const partScales =
    raw.partScales && typeof raw.partScales === 'object'
      ? (raw.partScales as Record<string, unknown>)
      : {};

  const applyScale = <T extends CharacterLimbProfile>(
    part: T,
    key: string,
    overrideColor?: string
  ): T => {
    const rawScale = partScales[key];
    if (rawScale === undefined && !overrideColor) return part;
    if (rawScale === undefined && overrideColor) {
      return { ...part, color: overrideColor };
    }
    const s = vec3(rawScale, [1, 1, 1], 0.72, 1.48);
    const avgXZ = Math.max(0.7, (s[0] + s[2]) * 0.5);
    return {
      ...part,
      startRadius: Number((part.startRadius * avgXZ).toFixed(3)),
      midRadius: Number((part.midRadius * avgXZ).toFixed(3)),
      endRadius: Number((part.endRadius * avgXZ).toFixed(3)),
      length: Number((part.length * s[1]).toFixed(3)),
      squashX: Number(
        Math.max(0.55, Math.min(1.65, (part.squashX ?? 1) * (s[0] / avgXZ))).toFixed(3)
      ),
      squashZ: Number(
        Math.max(0.55, Math.min(1.65, (part.squashZ ?? 1) * (s[2] / avgXZ))).toFixed(3)
      ),
      color: overrideColor ?? part.color,
    };
  };

  const torsoColor = !isModify || hasExplicitCoat ? coatColor : undefined;
  const upperArmColor = limbsColor ?? torsoColor;
  const lowerArmColor = limbsColor ?? (hasExplicitCoat && !isHumanoidPreset ? coatColor : undefined);
  const hipsAndLegColor = limbsColor ?? (!isHumanoidPreset && hasExplicitCoat ? coatColor : undefined);
  const partBellyColor =
    !isModify || typeof raw.bellyColor === 'string'
      ? hexColor(raw.bellyColor, base.bellyColor)
      : undefined;

  const muzzlePresetRaw = oneOf<CharacterMuzzlePresetId>(
    raw.muzzlePreset,
    [
      'none',
      'bunnySplit',
      'squirrelPuff',
      'catWhiskerPad',
      'foxTaper',
      'dogSnout',
      'horseMuzzle',
      'bearBroad',
      'lizardSnout',
      'custom',
    ],
    base.muzzle?.preset ?? 'none'
  );
  const snoutColorResolved = hexColor(
    raw.snoutColor,
    headColor ?? base.snoutColor ?? base.head.color
  );
  const resolvedMuzzle =
    typeof raw.muzzlePreset === 'string' && muzzlePresetRaw !== 'custom'
      ? createMuzzlePreset(muzzlePresetRaw, snoutColorResolved)
      : base.muzzle
        ? { ...base.muzzle, color: snoutColorResolved }
        : createMuzzlePreset('none', snoutColorResolved);

  const normalizedSnoutWidth = (() => {
    const rawW = typeof raw.snoutWidth === 'number' ? raw.snoutWidth : Number(raw.snoutWidth);
    if (!Number.isFinite(rawW)) return base.snoutWidth;
    const scaled = rawW > 0.3 ? base.snoutWidth * Math.min(1.6, rawW) : rawW;
    return Number(Math.max(0.035, Math.min(0.16, scaled)).toFixed(3));
  })();
  const normalizedSnoutLength = (() => {
    if (muzzlePresetRaw === 'none' && typeof raw.snoutLength !== 'number') {
      return isHumanoidPreset ? 0 : base.snoutLength;
    }
    const rawL = typeof raw.snoutLength === 'number' ? raw.snoutLength : Number(raw.snoutLength);
    if (!Number.isFinite(rawL)) return resolvedMuzzle.length || base.snoutLength;
    const scaled = rawL > 0.35 ? 0.14 * Math.min(1.5, rawL) : rawL;
    return Number(Math.max(0, Math.min(0.24, scaled)).toFixed(3));
  })();

  const beakStyle = oneOf<CharacterBeakStyle>(
    raw.beakStyle,
    ['none', 'songbird', 'duck', 'owl', 'eagleHawk', 'storkCrane', 'pelican'],
    base.beakStyle ?? 'none'
  );
  const noseStyle = oneOf<CharacterNoseStyle>(
    raw.noseStyle,
    [
      'none',
      'buttonSphere',
      'oval',
      'flatButton',
      'longHuman',
      'bulbous',
      'triangleAnimal',
      'wideSnoutNose',
    ],
    base.noseStyle ?? (isHumanoidPreset ? 'longHuman' : 'buttonSphere')
  );

  // Addons (eyewear, headgear, bodyGear)
  const rawAddons =
    raw.addons && typeof raw.addons === 'object'
      ? (raw.addons as Record<string, unknown>)
      : {};
  const baseAddons = base.addons ?? createDefaultAddonConfig();
  const addons = {
    ...baseAddons,
    eyewear: oneOf<CharacterEyewearStyle>(
      rawAddons.eyewear,
      ['none', 'roundGlasses', 'goggles', 'cyberVisor', 'monocle'],
      baseAddons.eyewear
    ),
    eyewearColor: hexColor(rawAddons.eyewearColor, baseAddons.eyewearColor),
    eyewearLensColor: hexColor(rawAddons.eyewearLensColor, baseAddons.eyewearLensColor),
    headGear: oneOf<CharacterHeadGearStyle>(
      rawAddons.headGear,
      ['none', 'adventurerCap', 'wizardHat', 'crown', 'halo', 'flowerCrown'],
      baseAddons.headGear
    ),
    headGearColor: hexColor(rawAddons.headGearColor, baseAddons.headGearColor),
    headGearAccentColor: hexColor(
      rawAddons.headGearAccentColor,
      baseAddons.headGearAccentColor
    ),
    bodyGear: oneOf<CharacterBodyGearStyle>(
      rawAddons.bodyGear,
      ['none', 'backpack', 'quiver', 'cape', 'scarf', 'pauldrons'],
      baseAddons.bodyGear
    ),
    bodyGearColor: hexColor(rawAddons.bodyGearColor, baseAddons.bodyGearColor),
    bodyGearAccentColor: hexColor(
      rawAddons.bodyGearAccentColor,
      baseAddons.bodyGearAccentColor
    ),
  };

  // Spikes
  const rawSpikes =
    raw.spikes && typeof raw.spikes === 'object'
      ? (raw.spikes as Record<string, unknown>)
      : {};
  const baseSpikes = base.spikes ?? createDefaultSpikesConfig();
  const spikes = {
    ...baseSpikes,
    enabled:
      typeof rawSpikes.enabled === 'boolean' ? rawSpikes.enabled : baseSpikes.enabled,
    style: oneOf<CharacterSpikesStyle>(
      rawSpikes.style,
      ['porcupineQuills', 'boneSpikes', 'dorsalFins', 'crystalSpines'],
      baseSpikes.style
    ),
    zone: oneOf<CharacterSpikesZone>(
      rawSpikes.zone,
      ['spine', 'headAndBack', 'shouldersAndBack', 'fullBody'],
      baseSpikes.zone
    ),
    color: hexColor(rawSpikes.color, baseSpikes.color),
    tipColor: hexColor(rawSpikes.tipColor, baseSpikes.tipColor),
  };

  // Hair & Facial Hair
  const hairStyle = (() => {
    const aliasMap: Record<string, CharacterHairStyle> = {
      tuft: 'spikyTufts',
      bob: 'bobCut',
      spiky: 'messySpiky',
      curly: 'curlyAfro',
      longFlowing: 'longStraight',
      twinTails: 'twinPigtails',
    };
    const rawHair =
      typeof raw.hairStyle === 'string'
        ? aliasMap[raw.hairStyle] ?? raw.hairStyle
        : raw.hairStyle;
    return oneOf<CharacterHairStyle>(
      rawHair,
      [
        'none',
        'shortCrop',
        'sidePart',
        'pompadour',
        'messySpiky',
        'undercut',
        'buzzFade',
        'surferCurtains',
        'longStraight',
        'longEndCurls',
        'bobCut',
        'bobFlip',
        'wavyShoulder',
        'twinPigtails',
        'highBun',
        'braidedCrown',
        'ponytail',
        'curlyAfro',
        'spikyTufts',
        'mohawk',
        'curlSwirl',
        'mushroomCap',
        'horseMane',
        'lionMane',
        'featherTuft',
        'fluffyBangs',
      ],
      base.hairStyle
    );
  })();
  const hairColor = hexColor(raw.hairColor, base.hairColor);

  const rawFacialHair =
    raw.facialHair && typeof raw.facialHair === 'object'
      ? (raw.facialHair as Record<string, unknown>)
      : null;
  const resolvedBaseFacial = resolveFacialHairConfig({ ...base, hairColor });
  const mustacheStyle = oneOf<CharacterMustacheStyle>(
    rawFacialHair?.mustacheStyle,
    [
      'none',
      'pencil',
      'classicStraight',
      'chevron',
      'handlebar',
      'imperial',
      'dali',
      'walrus',
      'bushyBrush',
      'horseshoe',
      'fuManchu',
      'toothbrush',
    ],
    resolvedBaseFacial.mustache.style
  );
  const beardStyle = oneOf<CharacterBeardStyle>(
    rawFacialHair?.beardStyle,
    [
      'none',
      'soulPatch',
      'goatee',
      'vanDyke',
      'circleBeard',
      'chinStrap',
      'chinCurtain',
      'shortBoxed',
      'fullTrimmed',
      'bushyLumberjack',
      'ducktail',
      'wizardLong',
      'vikingBraided',
      'muttonChops',
    ],
    resolvedBaseFacial.beard.style
  );
  const sideburnsStyle = oneOf<CharacterSideburnsStyle>(
    rawFacialHair?.sideburnsStyle,
    ['none', 'shortNeat', 'pointed', 'flared', 'muttonChops', 'connectedFull'],
    resolvedBaseFacial.sideburns.style
  );
  const facialHairColor = hexColor(rawFacialHair?.color, hairColor);
  const facialHair = {
    ...resolvedBaseFacial,
    color: facialHairColor,
    matchHairColor: !rawFacialHair?.color,
    mustache: createMustachePresetConfig(mustacheStyle),
    beard: createBeardPresetConfig(beardStyle),
    sideburns: createSideburnsPresetConfig(sideburnsStyle),
  };

  const extremityTipColor = hexColor(raw.extremityTipColor, base.extremityTipColor);

  const doc: CharacterMakerDoc = {
    ...base,
    presetId,
    materialFinish: oneOf<CharacterMaterialFinish>(
      raw.materialFinish,
      ['clay', 'toonSatin', 'glossySlime', 'velvetCreature'],
      base.materialFinish
    ),
    blendSmoothness: num(raw.blendSmoothness, base.blendSmoothness, 0.018, 0.095),
    shoulderWidth: normalizeMeterWidth(raw.shoulderWidth, base.shoulderWidth, 0.135, 0.31),
    shoulderHeightOffset: num(
      raw.shoulderHeightOffset,
      base.shoulderHeightOffset ?? 0,
      -0.08,
      0.18
    ),
    hipWidth: normalizeMeterWidth(raw.hipWidth, base.hipWidth, 0.09, 0.19),
    legStanceWidth: normalizeMeterWidth(
      raw.legStanceWidth,
      base.legStanceWidth,
      0.1,
      0.22
    ),
    headHeightOffset: num(
      raw.headHeightOffset,
      base.headHeightOffset ?? 0,
      -0.28,
      0.16
    ),
    armSpreadDeg: num(raw.armSpreadDeg, base.armSpreadDeg || 32, 18, 50),
    bellyPatchEnabled:
      typeof raw.bellyPatchEnabled === 'boolean'
        ? raw.bellyPatchEnabled
        : base.bellyPatchEnabled,
    bellyPatchTopReach: num(raw.bellyPatchTopReach, base.bellyPatchTopReach ?? 0, 0, 1),
    bellyPatchWidth: num(raw.bellyPatchWidth, base.bellyPatchWidth ?? 1.0, 0.45, 1.65),
    bellyColor: hexColor(raw.bellyColor, base.bellyColor),
    extremityTipColor,
    browRidgeEnabled:
      typeof raw.browRidgeEnabled === 'boolean'
        ? raw.browRidgeEnabled
        : base.browRidgeEnabled ?? false,
    browRidgeSize: num(raw.browRidgeSize, base.browRidgeSize ?? 1.0, 0.65, 1.65),
    browRidgeDepth: num(raw.browRidgeDepth, base.browRidgeDepth ?? 1.0, 0.1, 2.5),
    browRidgePosY: num(raw.browRidgePosY, base.browRidgePosY ?? 0.0, -0.05, 0.05),
    browRidgeThickness: num(raw.browRidgeThickness, base.browRidgeThickness ?? 1.0, 0.25, 2.2),
    browRidgeEdgeThickness: num(raw.browRidgeEdgeThickness, base.browRidgeEdgeThickness ?? 1.0, 0.15, 2.4),
    browRidgeWidth: num(raw.browRidgeWidth, base.browRidgeWidth ?? 1.0, 0.6, 1.85),
    browRidgeSpan: num(raw.browRidgeSpan, base.browRidgeSpan ?? 1.0, 0.4, 1.7),
    browRidgeBackTaper: num(raw.browRidgeBackTaper, base.browRidgeBackTaper ?? 1.0, 0.3, 2.2),
    browRidgeTipTaper: num(raw.browRidgeTipTaper, base.browRidgeTipTaper ?? 1.0, 0.2, 1.8),
    browRidgeSharpness: num(raw.browRidgeSharpness, base.browRidgeSharpness ?? 0.65, 0.0, 1.0),
    browRidgeTiltDeg: num(raw.browRidgeTiltDeg, base.browRidgeTiltDeg ?? 0, -35, 35),
    browRidgeApplyAllEyes:
      typeof raw.browRidgeApplyAllEyes === 'boolean'
        ? raw.browRidgeApplyAllEyes
        : base.browRidgeApplyAllEyes ?? true,
    browRidgeColor: hexColor(raw.browRidgeColor, base.browRidgeColor || headColor || base.head.color),
    snoutLength: normalizedSnoutLength,
    snoutWidth: normalizedSnoutWidth,
    snoutColor: snoutColorResolved,
    muzzle: resolvedMuzzle,
    head: applyScale(base.head, 'head', headColor),
    neck: applyScale(base.neck, 'neck', headColor),
    torso: applyScale(base.torso, 'torso', torsoColor),
    belly: applyScale(base.belly, 'belly', partBellyColor),
    hips: applyScale(base.hips, 'hips', hipsAndLegColor),
    upperArm: applyScale(base.upperArm, 'upperArm', upperArmColor),
    lowerArm: applyScale(base.lowerArm, 'lowerArm', lowerArmColor),
    upperLeg: applyScale(base.upperLeg, 'upperLeg', hipsAndLegColor),
    lowerLeg: applyScale(base.lowerLeg, 'lowerLeg', hipsAndLegColor),
    beakStyle,
    beakLength: beakStyle !== 'none' ? Math.max(base.beakLength ?? 0.07, 0.065) : base.beakLength,
    beakPosY: num(raw.beakPosY, base.beakPosY ?? 0, -0.08, 0.08),
    beakPitchDeg: num(raw.beakPitchDeg, base.beakPitchDeg ?? 0, -40, 40),
    beakRootThickness: num(raw.beakRootThickness, base.beakRootThickness ?? 1.0, 0.35, 2.2),
    beakMidThickness: num(raw.beakMidThickness, base.beakMidThickness ?? 1.0, 0.35, 2.2),
    beakTipThickness: num(raw.beakTipThickness, base.beakTipThickness ?? 1.0, 0.35, 2.2),
    beakJoinFlatness: num(raw.beakJoinFlatness, base.beakJoinFlatness ?? 0.88, 0, 1),
    beakOpenAtBase:
      typeof raw.beakOpenAtBase === 'boolean'
        ? raw.beakOpenAtBase
        : base.beakOpenAtBase ?? true,
    beakColor: hexColor(raw.beakColor, base.beakColor ?? '#F59E0B'),
    noseStyle,
    noseColor: headColor ?? base.noseColor,
    handStyle: oneOf<CharacterHandStyle>(
      raw.handStyle,
      ['fingers5', 'fingers4', 'fingers3', 'fingers2', 'birdWing', 'paw', 'claw', 'hoof', 'nub'],
      base.handStyle
    ),
    handScale: num(raw.handScale, base.handScale, 0.75, 1.45),
    footStyle: oneOf<CharacterFootStyle>(
      raw.footStyle,
      ['biped', 'paw', 'claw', 'hoof'],
      base.footStyle
    ),
    footScale: num(raw.footScale, base.footScale, 0.8, 1.45),
    earStyle: oneOf<CharacterEarStyle>(
      raw.earStyle,
      [
        'none',
        'rabbitLong',
        'rabbitFloppy',
        'squirrelRound',
        'catFoxTriangle',
        'dogFloppy',
        'horsePerked',
        'human',
        'elfPointed',
        'animalPerk',
        'floppy',
        'bat',
        'fin',
        'antennae',
      ],
      base.earStyle
    ),
    earSize: num(raw.earSize, base.earSize, 0.4, 1.8),
    earOffsetX: num(raw.earOffsetX, base.earOffsetX ?? 0, -0.09, 0.09),
    earOffsetY: num(raw.earOffsetY, base.earOffsetY ?? 0, -0.14, 0.14),
    earOffsetZ: num(raw.earOffsetZ, base.earOffsetZ ?? 0, -0.09, 0.09),
    earColor:
      typeof raw.earColor === 'string'
        ? hexColor(raw.earColor, base.earColor)
        : headColor ?? base.earColor,
    innerEarEnabled:
      typeof raw.innerEarEnabled === 'boolean'
        ? raw.innerEarEnabled
        : (base.innerEarEnabled ?? true),
    innerEarDepth: num(raw.innerEarDepth, base.innerEarDepth ?? 0.42, 0, 1),
    innerEarColor:
      typeof raw.innerEarColor === 'string'
        ? hexColor(raw.innerEarColor, base.innerEarColor ?? '#F9A8D4')
        : (base.innerEarColor ?? '#F9A8D4'),
    tailStyle: oneOf<CharacterTailStyle>(
      raw.tailStyle,
      [
        'none',
        'bunnyCotton',
        'squirrelPlume',
        'horseTail',
        'catTail',
        'dogTail',
        'foxBrush',
        'lionTail',
        'geckoTail',
        'dragonTail',
        'fishTail',
        'birdTail',
        'smooth',
        'bulbTip',
        'spiky',
        'fluffy',
        'fin',
      ],
      base.tailStyle
    ),
    tailCurl: num(raw.tailCurl, base.tailCurl, -0.6, 1.4),
    tailSCurve:
      raw.tailSCurve !== undefined
        ? num(raw.tailSCurve, base.tailSCurve ?? 0.45, -0.4, 1.5)
        : base.tailSCurve,
    tailTipCurl:
      raw.tailTipCurl !== undefined
        ? num(raw.tailTipCurl, base.tailTipCurl ?? 0.55, -0.4, 1.6)
        : base.tailTipCurl,
    tailPitchDeg:
      raw.tailPitchDeg !== undefined
        ? num(raw.tailPitchDeg, base.tailPitchDeg ?? 0, -60, 60)
        : base.tailPitchDeg,
    hornCount: ([0, 1, 2, 4].includes(Number(raw.hornCount))
      ? Number(raw.hornCount)
      : base.hornCount) as 0 | 1 | 2 | 4,
    hornStyle: oneOf<CharacterHornStyle>(
      raw.hornStyle,
      ['straight', 'curvedBack', 'ramSpiral', 'devilSweep', 'antler'],
      base.hornStyle
    ),
    hornColor: hexColor(raw.hornColor, base.hornColor),
    wingStyle: oneOf<CharacterWingStyle>(
      raw.wingStyle,
      [
        'none',
        'birdRound',
        'birdSoaring',
        'birdLong',
        'dragon',
        'bat',
        'feather',
        'fairy',
        'fairyButterfly',
        'angelFeather',
      ],
      base.wingStyle
    ),
    wingSpan: num(raw.wingSpan, base.wingSpan, 0.45, 1.8),
    wingColor: hexColor(raw.wingColor, base.wingColor),
    hairStyle,
    hairColor,
    facialHair,
    addons,
    spikes,
    irisColor: hexColor(raw.irisColor ?? raw.eyeColor, base.irisColor),
    eyebrowExpression: (() => {
      const aliasMap: Record<string, CharacterEyebrowExpression> = {
        angry: 'determined',
        sad: 'neutral',
        happy: 'friendly',
        worried: 'surprised',
      };
      const rawExpr =
        typeof raw.eyebrowExpression === 'string'
          ? aliasMap[raw.eyebrowExpression] ?? raw.eyebrowExpression
          : raw.eyebrowExpression;
      return oneOf<CharacterEyebrowExpression>(
        rawExpr,
        ['neutral', 'determined', 'friendly', 'surprised', 'sly'],
        base.eyebrowExpression
      );
    })(),
    mouthStyle: (() => {
      const aliasMap: Record<string, CharacterMouthStyle> = {
        neutral: 'smirk',
        grin: 'openGrin',
        snarl: 'fangs',
        open: 'openSmile',
      };
      const rawMouth =
        typeof raw.mouthStyle === 'string'
          ? aliasMap[raw.mouthStyle] ?? raw.mouthStyle
          : raw.mouthStyle;
      return oneOf<CharacterMouthStyle>(
        rawMouth,
        [
          'none',
          'smile',
          'wideLine',
          'smirk',
          'frown',
          'catW',
          'fangs',
          'openSmile',
          'openSurprised',
          'openWorried',
          'openGrin',
          'beak',
        ],
        base.mouthStyle
      );
    })(),
    surfaceCoat: {
      ...(base.surfaceCoat ?? {}),
      mode: oneOf<CharacterSurfaceCoatMode>(
        raw.surfaceCoatMode,
        [
          'none',
          'furFine',
          'furShort',
          'furLong',
          'furThickBear',
          'furClumped',
          'scalesFish',
          'scalesDragon',
          'scalesHex',
        ],
        base.surfaceCoat?.mode ?? 'none'
      ),
      intensity: base.surfaceCoat?.intensity ?? 0.78,
      density: base.surfaceCoat?.density ?? 1.15,
      scaleSize: base.surfaceCoat?.scaleSize ?? 1.0,
      clumpiness: base.surfaceCoat?.clumpiness ?? 0.45,
      tipColor: extremityTipColor,
    },
  };

  // Enforce ticked Prompt Helper overrides cleanly
  if (characterGuide) {
    if (characterGuide.extremities === 'hands') {
      doc.handStyle = 'fingers5';
      doc.footStyle = 'biped';
    } else if (characterGuide.extremities === 'paw') {
      doc.handStyle = 'paw';
      doc.footStyle = 'paw';
    } else if (characterGuide.extremities === 'claw') {
      doc.handStyle = 'claw';
      doc.footStyle = 'claw';
    } else if (characterGuide.extremities === 'hoof') {
      doc.handStyle = 'hoof';
      doc.footStyle = 'hoof';
    } else if (characterGuide.extremities === 'nub') {
      doc.handStyle = 'nub';
    }

    if (characterGuide.surface === 'smooth') {
      doc.surfaceCoat = { ...doc.surfaceCoat!, mode: 'none' };
      doc.materialFinish = 'clay';
    } else if (characterGuide.surface === 'armor') {
      doc.surfaceCoat = { ...doc.surfaceCoat!, mode: 'none' };
      doc.materialFinish = 'toonSatin';
    } else if (characterGuide.surface === 'furShort') {
      doc.surfaceCoat = { ...doc.surfaceCoat!, mode: 'furShort' };
      doc.materialFinish = 'velvetCreature';
    } else if (characterGuide.surface === 'furLong') {
      doc.surfaceCoat = { ...doc.surfaceCoat!, mode: 'furLong' };
      doc.materialFinish = 'velvetCreature';
    } else if (characterGuide.surface === 'scales') {
      doc.surfaceCoat = { ...doc.surfaceCoat!, mode: 'scalesDragon' };
      doc.materialFinish = 'toonSatin';
    }

    const extras = new Set(characterGuide.extras);
    if (extras.has('helmetOrHat') && doc.addons && doc.addons.headGear === 'none') {
      doc.addons.headGear = 'adventurerCap';
    }
    if (extras.has('pauldronsOrArmor') && doc.addons) {
      doc.addons.bodyGear = 'pauldrons';
    }
    if (extras.has('capeOrCloak') && doc.addons && doc.addons.bodyGear === 'none') {
      doc.addons.bodyGear = 'cape';
    }
    if (
      extras.has('beardOrMustache') &&
      doc.facialHair &&
      doc.facialHair.beard.style === 'none' &&
      doc.facialHair.mustache.style === 'none'
    ) {
      doc.facialHair = {
        ...doc.facialHair,
        beard: createBeardPresetConfig('shortBoxed'),
        mustache: createMustachePresetConfig('classicStraight'),
      };
    }
    if (extras.has('eyewear') && doc.addons && doc.addons.eyewear === 'none') {
      doc.addons.eyewear = 'cyberVisor';
    }
    if (extras.has('wings') && doc.wingStyle === 'none') {
      doc.wingStyle = 'feather';
    }
    if (extras.has('horns') && doc.hornCount === 0) {
      doc.hornCount = 2;
    }
    if (extras.has('tail') && doc.tailStyle === 'none') {
      doc.tailStyle = 'smooth';
    }
    if (extras.has('spikes') && doc.spikes) {
      doc.spikes.enabled = true;
    }
  }

  // HARD ANATOMICAL INVARIANTS (prevent detached forearms/hands & fused knee-level crotch)
  const clampLimbMin = (
    prof: CharacterLimbProfile,
    minStart: number,
    minMid: number,
    minEnd: number,
    minLen: number,
    maxLen: number
  ) => {
    prof.startRadius = Number(Math.max(minStart, Math.min(0.24, prof.startRadius)).toFixed(3));
    prof.midRadius = Number(Math.max(minMid, Math.min(0.24, prof.midRadius)).toFixed(3));
    prof.endRadius = Number(Math.max(minEnd, Math.min(0.2, prof.endRadius)).toFixed(3));
    prof.length = Number(Math.max(minLen, Math.min(maxLen, prof.length)).toFixed(3));
  };

  clampLimbMin(doc.upperArm, 0.04, 0.036, 0.032, 0.16, 0.4);
  clampLimbMin(doc.lowerArm, Math.max(0.035, doc.upperArm.endRadius * 0.8), 0.033, 0.028, 0.15, 0.38);
  clampLimbMin(doc.upperLeg, 0.06, 0.052, 0.044, 0.18, 0.48);
  clampLimbMin(doc.lowerLeg, Math.max(0.044, doc.upperLeg.endRadius * 0.8), 0.038, 0.032, 0.18, 0.46);

  // Keep hips/pelvis & upper thighs within bounds so legs separate cleanly above knees
  doc.hips.startRadius = Number(Math.min(0.21, Math.max(0.085, doc.hips.startRadius)).toFixed(3));
  doc.hips.midRadius = Number(Math.min(0.21, Math.max(0.095, doc.hips.midRadius)).toFixed(3));
  doc.hips.endRadius = Number(Math.min(0.185, Math.max(0.08, doc.hips.endRadius)).toFixed(3));
  doc.hips.length = Number(Math.min(0.2, Math.max(0.1, doc.hips.length)).toFixed(3));
  doc.upperLeg.startRadius = Number(Math.min(0.125, doc.upperLeg.startRadius).toFixed(3));
  doc.upperLeg.midRadius = Number(Math.min(0.105, doc.upperLeg.midRadius).toFixed(3));

  // Keep shoulder sockets anchored inside chest width so arms never float away from torso
  const torsoHalfX = doc.torso.midRadius * (doc.torso.squashX ?? 1.15);
  doc.shoulderWidth = Number(
    Math.max(0.135, Math.min(0.31, torsoHalfX + 0.045, doc.shoulderWidth)).toFixed(3)
  );
  doc.hipWidth = Number(
    Math.max(0.09, Math.min(0.19, doc.hips.midRadius * 1.02, doc.hipWidth)).toFixed(3)
  );

  // Guarantee clear thigh separation gap so smooth-min blend never welds thighs to knees
  const minStanceForThighs = Math.max(
    0.1,
    doc.upperLeg.midRadius + 0.028,
    doc.upperLeg.startRadius * 0.92,
    doc.hips.midRadius * 0.64
  );
  doc.legStanceWidth = Number(
    Math.max(minStanceForThighs, Math.min(0.22, doc.legStanceWidth)).toFixed(3)
  );
  const thighHalfGap = Math.max(0.014, doc.legStanceWidth - doc.upperLeg.midRadius * 0.88);
  const maxSafeBlend = Math.max(0.024, Math.min(0.085, thighHalfGap * 1.15));
  doc.blendSmoothness = Number(
    Math.max(0.018, Math.min(maxSafeBlend, doc.blendSmoothness)).toFixed(3)
  );

  return {
    name: str(raw.name, 'AI Character'),
    summary: str(raw.summary, `Sculpted ${presetId} clay character`),
    doc,
  };
}

// ---------------------------------------------------------------------------
// 5. MONSTER / CREATURE SANITIZER
// ---------------------------------------------------------------------------
const VALID_MONSTER_ATTACKS = MONSTER_ATTACK_CATALOG.map((a) => a.id);
const VALID_MONSTER_ABILITIES = MONSTER_ABILITY_CATALOG.map((a) => a.id);

export interface SanitizedMonsterResult {
  summary: string;
  blueprint: ResolvedMonsterBlueprint;
}

function detectMonsterPreset(
  raw: Record<string, unknown>,
  fallback = 'forest_stag'
): string {
  const allowedPresets = MONSTER_PRESETS.map((p) => p.id);
  const rawPreset =
    typeof raw.presetId === 'string' ? raw.presetId.trim().toLowerCase() : '';
  if (allowedPresets.includes(rawPreset as never)) {
    return rawPreset;
  }

  const textCues = [
    rawPreset,
    typeof raw.name === 'string' ? raw.name.toLowerCase() : '',
    typeof raw.summary === 'string' ? raw.summary.toLowerCase() : '',
    typeof raw.headStyle === 'string' ? raw.headStyle.toLowerCase() : '',
    typeof raw.role === 'string' ? raw.role.toLowerCase() : '',
  ].join(' ');

  if (/\b(moose|elk|stag|deer|caribou|reindeer|buck|antelope|gazelle)\b/.test(textCues)) {
    return 'forest_stag';
  }
  if (/\b(bear|grizzly|panda|polar|ursine|badger|wolverine)\b/.test(textCues)) {
    return 'grizzly_bear';
  }
  if (/\b(wolf|hound|canine|coyote|jackal|dingo|dog|hyena)\b/.test(textCues)) {
    return 'timber_wolf';
  }
  if (/\b(fox|vixen|kitsune|fennec)\b/.test(textCues)) {
    return 'red_fox';
  }
  if (/\b(spider|arachnid|weaver|scorpion|crawler|tick)\b/.test(textCues)) {
    return 'eight_leg_weaver';
  }
  if (/\b(hydra|3-head|three-head|swamp beast)\b/.test(textCues)) {
    return 'hydra_beast';
  }
  if (/\b(manticore|chimera|griffin|gryphon|winged lion)\b/.test(textCues)) {
    return 'winged_manticore';
  }
  if (/\b(shadow hound|six-leg|6-leg)\b/.test(textCues)) {
    return 'six_leg_hound';
  }
  if (/\b(dragon|drake|wyvern|wyrm)\b/.test(textCues)) {
    return 'twin_dragon';
  }

  if (allowedPresets.includes(fallback as never)) {
    return fallback;
  }
  return 'timber_wolf';
}

function resolveMonsterHornStyle(
  rawVal: unknown,
  presetId: string,
  fallback: MonsterHornStyle
): MonsterHornStyle {
  if (typeof rawVal === 'string') {
    const s = rawVal.toLowerCase();
    if (s.includes('none') || s === 'no' || s === 'no horn' || s === 'no horns') return 'none';
    if (
      s.includes('antler') ||
      s.includes('moose') ||
      s.includes('elk') ||
      s.includes('stag') ||
      s.includes('deer') ||
      s.includes('branch')
    ) {
      return 'stagAntlers';
    }
    if (s.includes('ram') || s.includes('curl') || s.includes('spiral') || s.includes('sheep') || s.includes('goat')) {
      return 'ramCurl';
    }
    if (s.includes('twin') || s.includes('horns') || s.includes('double')) return 'twinHorns';
    if (s.includes('crown') || s.includes('spikes')) return 'crownSpikes';
    if (s.includes('rhino')) return 'rhinoHorn';
    if (s.includes('unicorn') || s.includes('spire') || s.includes('single')) return 'unicorn';
    if (s.includes('devil') || s.includes('sweep')) return 'devilSweep';
    if (s.includes('crystal')) return 'crystalCrown';
  }
  if (presetId === 'forest_stag') return 'stagAntlers';
  return fallback;
}

function resolveMonsterHeadStyle(
  rawVal: unknown,
  presetId: string,
  fallback: MonsterHeadStyle
): MonsterHeadStyle {
  if (typeof rawVal === 'string') {
    const s = rawVal.toLowerCase();
    if (
      s.includes('moose') ||
      s.includes('elk') ||
      s.includes('stag') ||
      s.includes('deer') ||
      s.includes('wolf') ||
      s.includes('fox') ||
      s.includes('dog') ||
      s.includes('hound') ||
      s.includes('horse')
    ) {
      return 'wolf';
    }
    if (s.includes('bear') || s.includes('fluffy') || s.includes('furry') || s.includes('round') || s.includes('cat')) {
      return 'fluffy';
    }
    if (s.includes('spider') || s.includes('bug') || s.includes('arachnid')) return 'spider';
    if (s.includes('dino') || s.includes('raptor') || s.includes('t-rex') || s.includes('croc') || s.includes('alligator')) {
      return 'dino';
    }
    if (s.includes('demon') || s.includes('gargoyle') || s.includes('beast')) return 'demon';
    if (s.includes('dragon') || s.includes('drake') || s.includes('lizard') || s.includes('reptile')) return 'dragon';
  }
  if (presetId === 'forest_stag' || presetId === 'timber_wolf' || presetId === 'red_fox') return 'wolf';
  if (presetId === 'grizzly_bear') return 'fluffy';
  if (presetId === 'eight_leg_weaver') return 'spider';
  return fallback;
}

function resolveMonsterPawStyle(
  rawVal: unknown,
  presetId: string,
  fallback: MonsterPawStyle
): MonsterPawStyle {
  if (typeof rawVal === 'string') {
    const s = rawVal.toLowerCase();
    if (
      s.includes('hoof') ||
      s.includes('hooves') ||
      s.includes('moose') ||
      s.includes('elk') ||
      s.includes('stag') ||
      s.includes('deer') ||
      s.includes('horse') ||
      s.includes('goat')
    ) {
      return 'hoof';
    }
    if (s.includes('claw') || s.includes('sharp')) return 'claw';
    if (s.includes('talon') || s.includes('raptor') || s.includes('bird')) return 'talon';
    if (s.includes('arachnid') || s.includes('spider') || s.includes('point')) return 'arachnid';
    if (s.includes('stump')) return 'stump';
    if (s.includes('paw') || s.includes('pad')) return 'paw';
  }
  if (presetId === 'forest_stag') return 'hoof';
  return fallback;
}

function resolveMonsterWingStyle(
  rawVal: unknown,
  presetId: string,
  fallback: MonsterWingStyle
): MonsterWingStyle {
  if (typeof rawVal === 'string') {
    const s = rawVal.toLowerCase();
    if (s.includes('none') || s === 'no' || s === 'ground' || s === 'no wings') return 'none';
    if (s.includes('feather') || s.includes('bird') || s.includes('angel')) return 'feathered';
    if (s.includes('dragon') || s.includes('bat') || s.includes('leather')) return 'dragonBat';
    if (s.includes('fairy') || s.includes('insect') || s.includes('bee') || s.includes('bug')) return 'fairyInsect';
    if (s.includes('wyvern')) return 'wyvern';
    if (s.includes('energy') || s.includes('elemental')) return 'elementalEnergy';
  }
  if (['forest_stag', 'grizzly_bear', 'timber_wolf', 'red_fox'].includes(presetId)) {
    return 'none';
  }
  return fallback;
}

function resolveMonsterTailStyle(
  rawVal: unknown,
  presetId: string,
  fallback: MonsterTailStyle
): MonsterTailStyle {
  if (typeof rawVal === 'string') {
    const s = rawVal.toLowerCase();
    if (s.includes('none') || s === 'no') return 'none';
    if (
      s.includes('short') ||
      s.includes('stub') ||
      s.includes('bob') ||
      s.includes('deer') ||
      s.includes('moose') ||
      s.includes('bear')
    ) {
      return 'shortStub';
    }
    if (s.includes('bushy') || s.includes('fluffy') || s.includes('plume') || s.includes('fox') || s.includes('wolf')) {
      return 'bushy';
    }
    if (s.includes('stinger') || s.includes('scorpion')) return 'stinger';
    if (s.includes('club') || s.includes('mace')) return 'club';
    if (s.includes('whip') || s.includes('long')) return 'whip';
    if (s.includes('spike') || s.includes('dragon')) return 'dragonSpiked';
    if (s.includes('fin') || s.includes('blade')) return 'bladeFin';
    if (s.includes('fork') || s.includes('twin')) return 'twinFork';
  }
  if (presetId === 'forest_stag' || presetId === 'grizzly_bear') return 'shortStub';
  if (presetId === 'timber_wolf' || presetId === 'red_fox') return 'bushy';
  return fallback;
}

function resolveMonsterEarStyle(
  rawVal: unknown,
  presetId: string,
  fallback: MonsterEarStyle
): MonsterEarStyle {
  if (typeof rawVal === 'string') {
    const s = rawVal.toLowerCase();
    if (s.includes('none') || s === 'no') return 'none';
    if (s.includes('round') || s.includes('bear')) return 'bearRound';
    if (s.includes('tall') || s.includes('fox')) return 'foxTall';
    if (
      s.includes('wolf') ||
      s.includes('perk') ||
      s.includes('point') ||
      s.includes('moose') ||
      s.includes('stag') ||
      s.includes('deer')
    ) {
      return 'wolfPerk';
    }
    if (s.includes('flop') || s.includes('hound')) return 'floppy';
    if (s.includes('bat') || s.includes('fin')) return 'batFin';
    if (s.includes('frill') || s.includes('dragon')) return 'frill';
  }
  if (presetId === 'forest_stag') return 'wolfPerk';
  if (presetId === 'grizzly_bear') return 'bearRound';
  if (presetId === 'red_fox') return 'foxTall';
  if (presetId === 'timber_wolf') return 'wolfPerk';
  return fallback;
}

export function sanitizeMonsterResult(
  raw: Record<string, unknown>,
  baseBlueprint?: MonsterBlueprint
): SanitizedMonsterResult {
  const isModify = Boolean(baseBlueprint);
  const detectedPreset = detectMonsterPreset(
    raw,
    baseBlueprint?.presetId ?? 'forest_stag'
  );
  const presetId = detectedPreset;
  const templateBase = createDefaultMonsterBlueprint(presetId);
  const resolvedBase = baseBlueprint ? resolveMonsterBlueprint(baseBlueprint) : undefined;
  // If modifying, merge with resolvedBase; if fresh creation, start clean from templateBase!
  const base = isModify && resolvedBase ? resolvedBase : templateBase;

  const isLandAnimal = ['forest_stag', 'grizzly_bear', 'timber_wolf', 'red_fox'].includes(presetId);

  const legPairs = ([2, 3, 4].includes(Number(raw.legPairs))
    ? Number(raw.legPairs)
    : isLandAnimal
    ? 2
    : base.legPairs) as 2 | 3 | 4;

  const rawHeadCount = Number(raw.headCount);
  const headCount = ([1, 2, 3].includes(rawHeadCount)
    ? rawHeadCount
    : isLandAnimal || !isModify
    ? 1
    : base.headCount) as 1 | 2 | 3;

  const pawStyle = resolveMonsterPawStyle(
    raw.pawStyle,
    presetId,
    base.frontLegs?.pawStyle ?? (isLandAnimal && presetId === 'forest_stag' ? 'hoof' : 'paw')
  );

  const wingStyle = resolveMonsterWingStyle(
    raw.wingStyle,
    presetId,
    !isModify && isLandAnimal ? 'none' : base.wingStyle
  );

  const canFly =
    typeof raw.canFly === 'boolean'
      ? raw.canFly
      : wingStyle === 'none'
      ? false
      : !isModify && isLandAnimal
      ? false
      : Boolean(base.canFly);

  const spineSpikes =
    typeof raw.spineSpikes === 'boolean'
      ? raw.spineSpikes
      : !isModify && isLandAnimal
      ? false
      : Boolean(base.spineSpikes);

  const hornStyle = resolveMonsterHornStyle(raw.hornStyle, presetId, base.hornStyle);
  const headStyle = resolveMonsterHeadStyle(raw.headStyle, presetId, base.headStyle);
  const tailStyle = resolveMonsterTailStyle(raw.tailStyle, presetId, base.tailStyle);

  const defaultCoatMode: CharacterSurfaceCoatMode =
    presetId === 'forest_stag' || presetId === 'timber_wolf' || presetId === 'red_fox'
      ? 'furShort'
      : presetId === 'grizzly_bear'
      ? 'furLong'
      : 'none';

  const coatMode = oneOf<CharacterSurfaceCoatMode>(
    raw.surfaceCoatMode,
    [
      'none',
      'furFine',
      'furShort',
      'furLong',
      'furThickBear',
      'furClumped',
      'scalesFish',
      'scalesDragon',
      'scalesHex',
    ],
    !isModify && isLandAnimal ? defaultCoatMode : (base.surfaceCoat?.mode ?? defaultCoatMode)
  );

  const defaultBodyColor =
    presetId === 'forest_stag'
      ? '#6D442B'
      : presetId === 'grizzly_bear'
      ? '#5C3826'
      : presetId === 'timber_wolf'
      ? '#6B7280'
      : presetId === 'red_fox'
      ? '#D95F28'
      : base.bodyColor;

  const defaultBellyColor =
    presetId === 'forest_stag'
      ? '#C89B6D'
      : presetId === 'grizzly_bear'
      ? '#9A7456'
      : presetId === 'timber_wolf'
      ? '#E5E7EB'
      : presetId === 'red_fox'
      ? '#FFF3E0'
      : base.bellyColor;

  const defaultAccentColor =
    presetId === 'forest_stag'
      ? '#E2C799'
      : presetId === 'grizzly_bear'
      ? '#3B2314'
      : presetId === 'timber_wolf'
      ? '#374151'
      : presetId === 'red_fox'
      ? '#2B211B'
      : base.accentColor;

  const blueprintRaw: MonsterBlueprint = {
    ...base,
    id: isModify && baseBlueprint ? baseBlueprint.id : uid(),
    name: str(
      raw.name,
      isLandAnimal && presetId === 'forest_stag' ? 'Forest Moose' : base.name || 'AI Beast'
    ),
    presetId,
    role: oneOf(raw.role, ['baddie', 'buddy', 'npc'] as const, base.role),
    isBoss: typeof raw.isBoss === 'boolean' ? raw.isBoss : Boolean(base.isBoss),
    health: Math.round(num(raw.health, base.health ?? 5, 1, 35)),
    speed: num(raw.speed, base.speed ?? 4, 1, 10),
    dialogue: typeof raw.dialogue === 'string' ? raw.dialogue.trim() : base.dialogue,
    legPairs,
    headCount,
    headStyle,
    hornStyle,
    wingStyle,
    canFly,
    tailStyle,
    spineSpikes,
    bodyLength: num(raw.bodyLength, base.bodyLength, 0.7, 1.7),
    bodyWidth: num(raw.bodyWidth, base.bodyWidth, 0.7, 1.6),
    legHeight: num(raw.legHeight, base.legHeight, 0.6, 1.6),
    scale: num(raw.scale, base.scale, 0.6, 2.4),
    bodyColor: hexColor(raw.bodyColor, defaultBodyColor),
    bellyColor: hexColor(raw.bellyColor, defaultBellyColor),
    accentColor: hexColor(raw.accentColor, defaultAccentColor),
    eyeColor: hexColor(raw.eyeColor, base.eyeColor),
    wingColor: hexColor(raw.wingColor, base.wingColor),
    // Reset sculpt stamps when creating fresh so previous dragon/beast sculpt deformations don't pollute new animal
    sculptData: isModify ? base.sculptData : undefined,
    neck: {
      color: base.neck?.color ?? base.bodyColor ?? '#888888',
      startRadius: base.neck?.startRadius ?? 0.3,
      midRadius: base.neck?.midRadius ?? 0.25,
      endRadius: base.neck?.endRadius ?? 0.2,
      curvature: base.neck?.curvature ?? 0.1,
      length: base.neck?.length ?? 0.3,
      squashX: base.neck?.squashX ?? 1,
      squashZ: base.neck?.squashZ ?? 1,
      offsetX: base.neck?.offsetX ?? 0,
      offsetY: base.neck?.offsetY ?? 0,
      offsetZ: base.neck?.offsetZ ?? 0,
      blendScale: base.neck?.blendScale ?? 0.8,
      segments: base.neck?.segments ?? 2,
      pitchDeg: base.neck?.pitchDeg ?? 20,
      spreadDeg: headCount === 1 ? 0 : (base.neck?.spreadDeg ?? 22),
    },
    primaryAttack: oneOf<MonsterAttackType>(
      raw.primaryAttack,
      VALID_MONSTER_ATTACKS,
      base.primaryAttack ?? (presetId === 'forest_stag' ? 'chargeGore' : 'clawSlash')
    ),
    secondaryAttack: oneOf<MonsterAttackType>(
      raw.secondaryAttack,
      VALID_MONSTER_ATTACKS,
      base.secondaryAttack ?? (presetId === 'forest_stag' ? 'groundPound' : 'groundPound')
    ),
    specialAbility: oneOf<MonsterAbilityId>(
      raw.specialAbility,
      VALID_MONSTER_ABILITIES,
      base.specialAbility ?? (presetId === 'forest_stag' ? 'thickFat' : 'none')
    ),
  };

  const resolved = resolveMonsterBlueprint(blueprintRaw);
  resolved.ears.style = resolveMonsterEarStyle(raw.earStyle, presetId, resolved.ears.style);
  resolved.frontLegs.pawStyle = pawStyle;
  resolved.rearLegs.pawStyle = pawStyle;
  resolved.midLegs.pawStyle = pawStyle;
  resolved.surfaceCoat.mode = coatMode;
  if (raw.expressionMood !== undefined) {
    const resolvedMood = oneOf<CreatureExpressionMood>(
      raw.expressionMood,
      ['closed', 'open', 'angry', 'happy', 'shy'],
      resolved.mouth.mood
    );
    resolved.mouth.mood = resolvedMood;
    resolved.eyebrows.mood = resolvedMood;
  }

  if (raw.windupClueStyle || raw.windupClue || raw.telegraphDuration) {
    const clueAlias: Record<string, BaddieWindupClueStyle> = {
      crouchShake: 'crouchPounce',
      wingFlare: 'wingFlare',
      roarWave: 'headSway3',
      groundRing: 'footMarch',
      glowingEyes: 'headSway3',
      sparkCharge: 'crouchPounce',
    };
    const rawClue = raw.windupClueStyle ?? raw.windupClue;
    const mappedClue =
      typeof rawClue === 'string' ? clueAlias[rawClue] ?? rawClue : rawClue;
    resolved.baddieAI = {
      ...(resolved.baddieAI ?? {
        detectionMode: 'both',
        aggroRange: 16,
        sightAngleDeg: 140,
        territoryRadius: 18,
        patrolPattern: 'wander',
        flightPattern: 'hover',
        flightAltitude: 3.2,
        hoverAttackHeight: 2.2,
        varietyFactor: 0.45,
        primaryAction: resolved.primaryAttack,
        secondaryAction: resolved.secondaryAttack,
      }),
      windupClueStyle: oneOf<BaddieWindupClueStyle>(
        mappedClue,
        ['auto', 'headSway3', 'footMarch', 'wingFlare', 'crouchPounce'],
        resolved.baddieAI?.windupClueStyle ?? 'auto'
      ),
      canFly: resolved.canFly,
    };
  }

  return {
    summary: str(raw.summary, `Generated ${resolved.name}`),
    blueprint: resolved,
  };
}

// ---------------------------------------------------------------------------
// 6. MOTION PRESET SANITIZER (WITH GLB BONE REMAPPING)
// ---------------------------------------------------------------------------
const VALID_CLIP_SLOTS: CustomClipSlot[] = [
  'idle',
  'walk',
  'run',
  'jump',
  'swim',
  'attack',
  'interact',
  'sit',
  'swing',
  'throw',
  'sleep',
  'crouch',
  'sneak',
  'stab',
  'dying',
  'celebrate',
  'windup_headSway3',
  'windup_footMarch',
  'windup_wingFlare',
  'windup_crouchPounce',
  'groundPound',
  'clawSlash',
  'tailSmash',
  'chargeGore',
  'sonicRoar',
  'block',
];

function matchClosestBoneName(
  requested: string,
  validBones: string[],
  autoMap: Partial<Record<RigBoneRole, string>>
): string | null {
  if (validBones.length === 0) return requested;
  if (validBones.includes(requested)) return requested;
  const lower = requested.toLowerCase().replace(/[^a-z0-9]/g, '');
  const exactInsensitive = validBones.find(
    (b) => b.toLowerCase().replace(/[^a-z0-9]/g, '') === lower
  );
  if (exactInsensitive) return exactInsensitive;

  // Check semantic autoBoneMap roles
  const roleAlias: [RegExp, RigBoneRole][] = [
    [/head|skull|cranium/, 'head'],
    [/neck/, 'neck'],
    [/chest|uppertorso|rib/, 'chest'],
    [/spine|torso|back|waist/, 'spine'],
    [/hip|pelvis|root/, 'hips'],
    [/(left|l_).*(clavicle|collar|shoulder)/, 'leftShoulder'],
    [/(left|l_).*(upperarm|arm)/, 'leftUpperArm'],
    [/(left|l_).*(forearm|lowerarm|elbow)/, 'leftLowerArm'],
    [/(left|l_).*(hand|wrist|palm)/, 'leftHand'],
    [/(right|r_).*(clavicle|collar|shoulder)/, 'rightShoulder'],
    [/(right|r_).*(upperarm|arm)/, 'rightUpperArm'],
    [/(right|r_).*(forearm|lowerarm|elbow)/, 'rightLowerArm'],
    [/(right|r_).*(hand|wrist|palm)/, 'rightHand'],
    [/(left|l_).*(thigh|upperleg|upleg|hip)/, 'leftUpperLeg'],
    [/(left|l_).*(shin|calf|lowerleg|knee)/, 'leftLowerLeg'],
    [/(left|l_).*(foot|ankle|paw)/, 'leftFoot'],
    [/(right|r_).*(thigh|upperleg|upleg|hip)/, 'rightUpperLeg'],
    [/(right|r_).*(shin|calf|lowerleg|knee)/, 'rightLowerLeg'],
    [/(right|r_).*(foot|ankle|paw)/, 'rightFoot'],
  ];
  for (const [pattern, role] of roleAlias) {
    if (pattern.test(lower) && autoMap[role]) {
      return autoMap[role]!;
    }
  }

  const partial = validBones.find((b) =>
    b.toLowerCase().replace(/[^a-z0-9]/g, '').includes(lower)
  );
  return partial ?? null;
}

export interface SanitizedMotionResult {
  summary: string;
  preset: CustomMotionPreset;
}

export function sanitizeMotionResult(
  raw: Record<string, unknown>,
  validBoneNames: string[],
  autoBoneMap: Partial<Record<RigBoneRole, string>> = {},
  basePreset?: CustomMotionPreset
): SanitizedMotionResult {
  const isModify = Boolean(basePreset);
  const slotAlias = raw.slot === 'windup' ? 'windup_crouchPounce' : raw.slot;
  const slot = oneOf<CustomClipSlot>(
    slotAlias,
    VALID_CLIP_SLOTS,
    basePreset?.slot ?? 'attack'
  );
  const duration = num(raw.duration, basePreset?.duration ?? 1.0, 0.25, 4.5);
  const easingAlias =
    raw.easing === 'snappy'
      ? 'easeOut'
      : raw.easing === 'bounce'
        ? 'elastic'
        : raw.easing;
  const easing = oneOf<MotionEasing>(
    easingAlias,
    ['linear', 'smooth', 'easeIn', 'easeOut', 'elastic'],
    basePreset?.easing ?? 'smooth'
  );
  const loop =
    typeof raw.loop === 'boolean'
      ? raw.loop
      : isModify && basePreset
        ? basePreset.loop
        : slot !== 'attack' && slot !== 'dying';
  const autoCloseLoop =
    typeof raw.autoCloseLoop === 'boolean'
      ? raw.autoCloseLoop
      : isModify && basePreset
        ? basePreset.autoCloseLoop
        : loop;

  const rawKeys = Array.isArray(raw.keyframes) ? raw.keyframes : [];
  let keyframes: CustomPoseKeyframe[] = [];

  rawKeys.slice(0, 10).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const k = entry as Record<string, unknown>;
    const bonesRaw =
      k.bones && typeof k.bones === 'object' ? (k.bones as Record<string, unknown>) : {};
    const bones: Record<string, BonePoseAngles> = {};
    for (const [bName, anglesRaw] of Object.entries(bonesRaw)) {
      const targetBone = matchClosestBoneName(bName, validBoneNames, autoBoneMap);
      if (!targetBone || !anglesRaw) continue;
      if (Array.isArray(anglesRaw)) {
        bones[targetBone] = [
          num(anglesRaw[0], 0, -165, 165),
          num(anglesRaw[1], 0, -165, 165),
          num(anglesRaw[2], 0, -165, 165),
        ];
      } else if (typeof anglesRaw === 'object') {
        const a = anglesRaw as Record<string, unknown>;
        bones[targetBone] = [
          num(a.rx, 0, -165, 165),
          num(a.ry, 0, -165, 165),
          num(a.rz, 0, -165, 165),
        ];
      }
    }

    const fallbackTime = rawKeys.length > 1 ? idx / (rawKeys.length - 1) : 0;
    keyframes.push({
      id: uid(),
      time: num(k.time, fallbackTime, 0, 1),
      hipsOffsetY: num(k.hipsOffsetY, 0, -0.7, 0.9),
      bones,
    });
  });

  if (keyframes.length === 0) {
    if (isModify && basePreset && basePreset.keyframes.length > 0) {
      keyframes = basePreset.keyframes.map((kf) => ({
        ...kf,
        bones: { ...kf.bones },
      }));
    } else {
      keyframes.push(
        { id: uid(), time: 0, hipsOffsetY: 0, bones: {} },
        { id: uid(), time: 0.5, hipsOffsetY: 0.08, bones: {} },
        { id: uid(), time: 1, hipsOffsetY: 0, bones: {} }
      );
    }
  }
  keyframes.sort((a, b) => a.time - b.time);
  keyframes[0].time = 0;

  const preset: CustomMotionPreset = {
    id: isModify && basePreset ? basePreset.id : uid(),
    name: str(raw.name, basePreset?.name ?? `AI ${slot}`),
    slot,
    duration,
    loop,
    autoCloseLoop,
    easing,
    keyframes,
    updatedAt: new Date().toISOString(),
  };

  return {
    summary: str(
      raw.summary,
      `${isModify ? 'Modified' : 'Generated'} ${keyframes.length}-keyframe "${preset.name}" motion`
    ),
    preset,
  };
}

// ---------------------------------------------------------------------------
// 7. WORLD TERRAFORM APPLIER
// ---------------------------------------------------------------------------
function stampMountainPeakOntoTerrain(
  terrain: TerrainData,
  opts: {
    x: number;
    z: number;
    rx: number;
    rz: number;
    height: number;
    falloff: 'smooth' | 'dome' | 'peak' | 'plateau';
    allowSnow?: boolean;
  }
): TerrainData {
  const size = terrain.size;
  const width = size + 1;
  const worldRadius = getTerrainRadius(terrain);
  const step = (2 * worldRadius) / size;
  const heights = [...terrain.heights];
  const layers = [...terrain.layers];

  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const d = Math.hypot((vx - opts.x) / opts.rx, (vz - opts.z) / opts.rz);
      if (d >= 1) continue;
      let w = 0;
      if (opts.falloff === 'dome') {
        w = Math.sqrt(Math.max(0, 1 - d * d));
      } else if (opts.falloff === 'peak') {
        const inv = 1 - d;
        w = inv * inv;
      } else if (opts.falloff === 'plateau') {
        if (d <= 0.45) w = 1;
        else {
          const t = (d - 0.45) / 0.55;
          w = 1 - t * t * (3 - 2 * t);
        }
      } else {
        const inv = 1 - d;
        w = inv * inv * inv * (inv * (inv * 6 - 15) + 10);
      }
      const idx = row * width + col;
      const ridgeNoise =
        1 + 0.08 * Math.sin(vx * 0.14 + vz * 0.11) * Math.cos(vz * 0.17 - vx * 0.09);
      const added = opts.height * w * ridgeNoise;
      heights[idx] = Math.max(heights[idx], 1.2 + added);
      if (opts.allowSnow && heights[idx] > 11.5) layers[idx] = 3;
      else if (heights[idx] > 5.8) layers[idx] = 2;
    }
  }

  return {
    ...terrain,
    heights,
    layers,
    revision: terrain.revision + 1,
  };
}

function buildSpiralPathPoints(
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  turns: number
): [number, number][] {
  const pts: [number, number][] = [];
  const total = Math.max(18, Math.round(turns * 14));
  for (let i = 0; i <= total; i++) {
    const t = i / total;
    const angle = t * turns * Math.PI * 2;
    const rFrac = 0.88 * (1 - t * 0.85);
    pts.push([
      Number((cx + Math.cos(angle) * rx * rFrac).toFixed(2)),
      Number((cz + Math.sin(angle) * rz * rFrac).toFixed(2)),
    ]);
  }
  return pts;
}

function syncTerrainOntoProjectWorldMap(
  baseWm: ReturnType<typeof createEmptyWorldMap>,
  levelId: string,
  levelName: string,
  terrain: TerrainData,
  resetAllLand: boolean
) {
  const wm = resetAllLand ? createEmptyWorldMap() : { ...baseWm };
  const size = wm.gridSize;
  const width = size + 1;
  const wmRadius = getWorldMapRadius(wm);
  const step = (2 * wmRadius) / size;

  let region = wm.regions.find((r) => r.levelId === levelId);
  let regions = [...wm.regions];
  if (!region) {
    const usedCodes = new Set(regions.map((r) => r.code));
    let code = 1;
    while (usedCodes.has(code)) code++;
    region = {
      id: `region-${levelId}`,
      code,
      name: levelName || `Land ${code}`,
      colorHex: LAND_REGION_PALETTE[(code - 1) % LAND_REGION_PALETTE.length],
      levelId,
      origin: [0, 0],
    };
    regions = [...regions, region];
  }

  const landMask = resetAllLand ? new Array<number>(width * width).fill(0) : [...wm.landMask];
  const regionGrid = resetAllLand ? new Array<number>(width * width).fill(0) : [...wm.regionGrid];
  const ox = region.origin?.[0] ?? 0;
  const oz = region.origin?.[1] ?? 0;
  const localRadius = getTerrainRadius(terrain);
  const seaCutoff = IslandTerrain.waterLevel - 0.15;

  for (let row = 0; row <= size; row++) {
    const wz = -wmRadius + row * step;
    const lz = wz - oz;
    if (Math.abs(lz) > localRadius + 0.01) continue;
    const rowOff = row * width;
    for (let col = 0; col <= size; col++) {
      const wx = -wmRadius + col * step;
      const lx = wx - ox;
      if (Math.abs(lx) > localRadius + 0.01) continue;
      const idx = rowOff + col;
      const h = sampleTerrainHeight(terrain, lx, lz);
      if (h > seaCutoff) {
        landMask[idx] = 1;
        regionGrid[idx] = region.code;
      } else if (resetAllLand && regionGrid[idx] === region.code) {
        landMask[idx] = 0;
        regionGrid[idx] = 0;
      }
    }
  }

  return {
    ...wm,
    landMask,
    regionGrid,
    regions,
    revision: wm.revision + 1,
  };
}

export function applyPlatformerAiToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const lvl = store.currentLevel;
  const proj = store.currentProject;
  if (!lvl || !proj) throw new Error('No active platformer level found.');

  const modifyExisting = Boolean(options?.modifyExisting);
  const guide = options?.platformerGuide;

  const layoutHint =
    guide && guide.layoutStyle !== 'auto' ? guide.layoutStyle : raw.layoutStyle;
  const layoutStyle = oneOf<SideScrollerLayoutStyle>(
    layoutHint,
    ['flat2D', 'verticalClimber', 'layeredJungle', 'underwater', 'skyTemple', 'cavern'],
    modifyExisting && lvl.sideScrollerConfig ? lvl.sideScrollerConfig.layoutStyle : 'layeredJungle'
  );

  const inferredThemeDefault: SideScrollerThemeId =
    layoutStyle === 'layeredJungle'
      ? 'jungleCanopy'
      : layoutStyle === 'underwater'
      ? 'underwaterCoral'
      : layoutStyle === 'verticalClimber'
      ? 'volcanicForge'
      : layoutStyle === 'skyTemple'
      ? 'skyTemple'
      : layoutStyle === 'cavern'
      ? 'crystalCavern'
      : 'sunnyCliffs';
  const themeHint = guide && guide.theme !== 'auto' ? guide.theme : raw.theme;
  const theme = oneOf<SideScrollerThemeId>(
    themeHint,
    ['sunnyCliffs', 'jungleCanopy', 'underwaterCoral', 'volcanicForge', 'crystalCavern', 'skyTemple'],
    modifyExisting && lvl.sideScrollerConfig ? lvl.sideScrollerConfig.theme : inferredThemeDefault
  );

  const presetBase = createSideScrollerPresetConfig(layoutStyle, theme);
  const existingSide = modifyExisting ? lvl.sideScrollerConfig : undefined;

  const rawLayers =
    raw.layers && typeof raw.layers === 'object' ? (raw.layers as Record<string, unknown>) : null;
  const themeLayers = getSideScrollerThemeLayers(theme);
  const layers: SideScrollerConfig['layers'] = {
    foregroundStyle: oneOf<SideScrollerConfig['layers']['foregroundStyle']>(
      rawLayers?.foregroundStyle,
      ['shrubsAndRocks', 'jungleFraming', 'coralSilhouette', 'cavernStalactites', 'none'],
      existingSide?.layers.foregroundStyle ?? themeLayers.foregroundStyle
    ),
    foregroundColor: hexColor(
      rawLayers?.foregroundColor,
      existingSide?.layers.foregroundColor ?? themeLayers.foregroundColor
    ),
    heroLaneColor: hexColor(
      rawLayers?.heroLaneColor,
      existingSide?.layers.heroLaneColor ?? themeLayers.heroLaneColor
    ),
    heroTrimColor: hexColor(
      rawLayers?.heroTrimColor,
      existingSide?.layers.heroTrimColor ?? themeLayers.heroTrimColor
    ),
    midgroundStyle: oneOf<SideScrollerBackdropStyle>(
      rawLayers?.midgroundStyle ?? rawLayers?.backdropStyle,
      [
        'cliffsAndPines',
        'jungleTreesAndVines',
        'coralReefAndKelp',
        'volcanicSpires',
        'crystalCaverns',
        'floatingTemples',
      ],
      existingSide?.layers.midgroundStyle ?? themeLayers.midgroundStyle
    ),
    midgroundColor: hexColor(
      rawLayers?.midgroundColor,
      existingSide?.layers.midgroundColor ?? themeLayers.midgroundColor
    ),
    farStyle: oneOf<SideScrollerConfig['layers']['farStyle']>(
      rawLayers?.farStyle,
      [
        'alpineMountains',
        'jungleMistCanopy',
        'deepOceanRays',
        'volcanoPeaks',
        'cavernVault',
        'cloudPillars',
      ],
      existingSide?.layers.farStyle ?? themeLayers.farStyle
    ),
    farColor: hexColor(
      rawLayers?.farColor ?? rawLayers?.farHorizonColor,
      existingSide?.layers.farColor ?? themeLayers.farColor
    ),
    liquidType: oneOf<'water' | 'lava' | 'mist' | 'none'>(
      rawLayers?.liquidType,
      ['water', 'lava', 'mist', 'none'],
      existingSide?.layers.liquidType ?? themeLayers.liquidType
    ),
    liquidColor: hexColor(
      rawLayers?.liquidColor,
      existingSide?.layers.liquidColor ?? themeLayers.liquidColor
    ),
    liquidLevelY: num(
      rawLayers?.liquidLevelY,
      existingSide?.layers.liquidLevelY ?? themeLayers.liquidLevelY,
      -14,
      10
    ),
  };

  const rawSegs = Array.isArray(raw.segments) ? raw.segments : [];
  const parsedSegs: SidePlatformSegment[] = [];
  rawSegs.slice(0, 18).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const s = entry as Record<string, unknown>;
    const minX = num(s.minX, -20 + idx * 8, -54, 48);
    const maxX = Math.max(minX + 2.5, num(s.maxX, minX + 10, -48, 54));
    const style = oneOf<SidePlatformSegmentStyle>(
      s.style,
      ['cliff', 'bridge', 'stone', 'jungleFloor', 'branch', 'girder', 'coral', 'crystal', 'cloud'],
      layoutStyle === 'layeredJungle' ? 'branch' : layoutStyle === 'verticalClimber' ? 'girder' : 'cliff'
    );
    const oneWay =
      s.oneWay !== undefined
        ? Boolean(s.oneWay)
        : style === 'branch' || style === 'girder' || style === 'cloud';
    parsedSegs.push({
      id: uid(),
      minX,
      maxX,
      y: num(s.y, 0, -6, 28),
      thickness: num(s.thickness, oneWay ? 0.9 : 4.5, 0.3, 8),
      style,
      oneWay,
      color: typeof s.color === 'string' ? hexColor(s.color, layers.heroLaneColor) : undefined,
    });
  });

  const segments =
    parsedSegs.length > 0
      ? parsedSegs
      : modifyExisting && existingSide?.segments.length
      ? existingSide.segments
      : presetBase.segments;

  const rawVines = Array.isArray(raw.vines) ? raw.vines : [];
  const parsedVines: SideScrollerVineOrLadder[] = [];
  rawVines.slice(0, 10).forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const v = entry as Record<string, unknown>;
    const bY = num(v.bottomY, 0, -6, 22);
    const tY = Math.max(bY + 2.5, num(v.topY, bY + 6, -2, 30));
    parsedVines.push({
      id: uid(),
      kind: oneOf(
        v.kind,
        ['vine', 'ladder', 'bubbleStream'] as const,
        layoutStyle === 'verticalClimber'
          ? 'ladder'
          : layoutStyle === 'underwater'
          ? 'bubbleStream'
          : 'vine'
      ),
      x: num(v.x, 0, -46, 46),
      bottomY: bY,
      topY: tY,
    });
  });
  const vines =
    parsedVines.length > 0
      ? modifyExisting && existingSide
        ? [...existingSide.vines, ...parsedVines]
        : parsedVines
      : modifyExisting && existingSide
      ? existingSide.vines
      : presetBase.vines;

  const rawRooms = Array.isArray(raw.secretRooms) ? raw.secretRooms : [];
  const parsedRooms: SideScrollerSecretRoom[] = [];
  rawRooms.slice(0, 3).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const r = entry as Record<string, unknown>;
    parsedRooms.push({
      id: uid(),
      name: str(r.name, `Secret Chamber ${idx + 1}`),
      entranceX: num(r.entranceX, 14, -44, 44),
      entranceY: num(r.entranceY, 0, -4, 24),
      roomCenterX: num(r.roomCenterX, idx * 18, -36, 36),
      roomCenterY: num(r.roomCenterY, -16, -24, 30),
      width: num(r.width ?? r.roomWidth, 14, 8, 22),
      height: num(r.height, 6.5, 4, 12),
      floorColor: layers.heroLaneColor,
      wallColor: layers.midgroundColor,
      accentColor: layers.heroTrimColor,
    });
  });
  const secretRooms =
    parsedRooms.length > 0
      ? modifyExisting && existingSide
        ? [...existingSide.secretRooms, ...parsedRooms]
        : parsedRooms
      : modifyExisting && existingSide
      ? existingSide.secretRooms
      : presetBase.secretRooms;

  const nextSideConfig: SideScrollerConfig = {
    layoutStyle,
    theme,
    gravityScale: num(
      raw.gravityScale,
      existingSide?.gravityScale ?? presetBase.gravityScale ?? 1,
      0.32,
      1.6
    ),
    swimPhysics:
      raw.swimPhysics !== undefined
        ? Boolean(raw.swimPhysics)
        : existingSide?.swimPhysics ?? presetBase.swimPhysics ?? layoutStyle === 'underwater',
    layers,
    segments,
    vines,
    secretRooms,
  };

  const tempLvl: GameLevel = {
    ...lvl,
    environmentType: 'sideScroller',
    sideScrollerConfig: nextSideConfig,
  };
  const boardPosAt = (wx: number, wz = 0) => levelWorldToBoard(tempLvl, wx, wz);
  const elevAt = (wx: number, wz: number, targetY: number) => {
    const base = sampleLevelHeight(tempLvl, wx, wz);
    return Number((targetY - base).toFixed(2));
  };

  const nextEntities: LevelEntity[] = modifyExisting ? [...lvl.entities] : [];

  // Moving/spinning platforms, bounce pads, saw wheels
  const rawPlats = Array.isArray(raw.platforms) ? raw.platforms : [];
  rawPlats.slice(0, 8).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const p = entry as Record<string, unknown>;
    const wx = num(p.x, -8 + idx * 6, -46, 46);
    const wy = num(p.y, 2, -6, 26);
    const ex = num(p.endX, wx, -46, 46);
    const ey = num(p.endY, wy, -6, 26);
    const bp = boardPosAt(wx, 0);
    const endBp = boardPosAt(ex, 0);
    const preset = oneOf<PlatformPreset>(
      p.preset,
      ['stoneLift', 'swingingBridge', 'spinningDisc', 'jungleVine', 'bouncePad', 'crumbleStone', 'sawWheel'],
      'stoneLift'
    );
    const motion = oneOf<PlatformMotionType>(
      p.motion,
      ['slide', 'vertical', 'spin', 'pendulum'],
      preset === 'spinningDisc' || preset === 'sawWheel'
        ? 'spin'
        : Math.abs(ey - wy) > 0.6
        ? 'vertical'
        : 'slide'
    );
    nextEntities.push(
      createEntity('platform', str(p.name, `Platform ${idx + 1}`), bp.x, bp.y, {
        platformPreset: preset,
        platformMotion: motion,
        platformEnd: endBp,
        platformSpeed: num(p.speed, 2.6, 0.5, 8),
        platformRunning: true,
        elevationY: elevAt(wx, 0, wy),
      })
    );
  });

  // Mechanical contraptions (giant springs, blade spinners, swinging traps, warp cannons)
  const rawContrap = Array.isArray(raw.contraptions) ? raw.contraptions : [];
  rawContrap.slice(0, 8).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const c = entry as Record<string, unknown>;
    const template = oneOf<BuiltinMechanismTemplate>(
      c.template,
      ['bounceSpring', 'spinHazard', 'pendulumVine', 'warpCannon'],
      'bounceSpring'
    );
    const wx = num(c.x, 4 + idx * 6, -46, 46);
    const wy = num(c.y, 0, -22, 28);
    const bp = boardPosAt(wx, 0);
    const mechs = getDefaultMechanismsForTemplate(template).map((m) => {
      if (m.kind === 'springBounce' && c.bounceVelocity !== undefined) {
        return { ...m, bounceVelocity: num(c.bounceVelocity, 19, 10, 32) };
      }
      if (m.kind === 'transporter') {
        const tx = num(c.targetX, wx + 12, -46, 46);
        const ty = num(c.targetY, wy + 5, -22, 28);
        return {
          ...m,
          transportTarget: boardPosAt(tx, 0),
          transportTargetY: ty,
          transportLabel: str(c.name, 'Barrel Blast!'),
        };
      }
      return m;
    });
    const kind = template === 'spinHazard' || template === 'pendulumVine' ? 'trap' : 'prop';
    nextEntities.push(
      createEntity(kind, str(c.name, template), bp.x, bp.y, {
        mechTemplate: template,
        mechanisms: mechs,
        scale: num(c.scale, 1.0, 0.65, 2.2),
        elevationY: elevAt(wx, 0, wy),
      })
    );
  });

  // Patrolling baddies placed cleanly on floor OR upper tree branches/girders
  const rawBaddies = Array.isArray(raw.baddies) ? raw.baddies : [];
  rawBaddies.slice(0, 10).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const b = entry as Record<string, unknown>;
    const wx = num(b.x, -4 + idx * 7, -46, 46);
    const wy = num(b.y, 0, -6, 26);
    const bp = boardPosAt(wx, 0);
    nextEntities.push(
      createEntity('baddie', str(b.name, `Patrol Critter ${idx + 1}`), bp.x, bp.y, {
        brain: 'Patroller',
        isBoss: Boolean(b.isBoss),
        health: Math.round(num(b.health, 3, 1, 16)),
        speed: num(b.speed, 3.0, 1.0, 7.5),
        styleTint: hexColor(b.tint, '#E11D48'),
        elevationY: elevAt(wx, 0, wy),
      })
    );
  });

  // Traps
  const rawTraps = Array.isArray(raw.traps) ? raw.traps : [];
  rawTraps.slice(0, 8).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const tr = entry as Record<string, unknown>;
    const wx = num(tr.x, idx * 8, -46, 46);
    const wy = num(tr.y, 0, -22, 26);
    const bp = boardPosAt(wx, 0);
    nextEntities.push(
      createEntity('trap', str(tr.name, `Spike Trap ${idx + 1}`), bp.x, bp.y, {
        elevationY: elevAt(wx, 0, wy),
      })
    );
  });

  // Treasures (bonus chests including any placed inside Secret Rooms!)
  const rawTreasures = Array.isArray(raw.treasures) ? raw.treasures : [];
  rawTreasures.slice(0, 6).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const t = entry as Record<string, unknown>;
    const wx = num(t.x, idx * 10, -46, 46);
    const wy = num(t.y, 0, -24, 30);
    const bp = boardPosAt(wx, 0);
    nextEntities.push(
      createEntity('treasure', str(t.name, `Bonus Chest ${idx + 1}`), bp.x, bp.y, {
        elevationY: elevAt(wx, 0, wy),
      })
    );
  });

  const startObj =
    raw.startPoint && typeof raw.startPoint === 'object'
      ? (raw.startPoint as Record<string, unknown>)
      : null;
  const portalObj =
    raw.portalPoint && typeof raw.portalPoint === 'object'
      ? (raw.portalPoint as Record<string, unknown>)
      : null;

  const nextStart = startObj
    ? boardPosAt(num(startObj.x, -26, -46, 46), 0)
    : modifyExisting
    ? lvl.startPoint
    : boardPosAt(-24, 0);
  const nextPortal = portalObj
    ? boardPosAt(num(portalObj.x, 30, -46, 46), 0)
    : modifyExisting
    ? lvl.portalPoint
    : boardPosAt(28, 0);

  const biome = oneOf<BiomeId>(
    raw.biome,
    ['meadow', 'island', 'forest', 'snow', 'desert', 'cave', 'swamp', 'night'],
    theme === 'jungleCanopy'
      ? 'forest'
      : theme === 'underwaterCoral'
      ? 'island'
      : theme === 'crystalCavern'
      ? 'cave'
      : theme === 'volcanicForge'
      ? 'night'
      : 'meadow'
  );
  const sky = oneOf<SkyPresetId>(
    raw.sky,
    ['sunny', 'golden', 'night', 'mist', 'storm', 'cave'],
    theme === 'crystalCavern'
      ? 'cave'
      : theme === 'volcanicForge'
      ? 'night'
      : theme === 'underwaterCoral'
      ? 'mist'
      : 'sunny'
  );
  const weather = oneOf<WeatherKind>(
    raw.weather,
    ['none', 'fireflies', 'leaves', 'rain', 'snow'],
    theme === 'jungleCanopy' ? 'leaves' : theme === 'crystalCavern' ? 'fireflies' : 'none'
  );

  store.updateLevel(
    modifyExisting ? 'AI modify platformer level' : 'AI direct platformer stage',
    (current) => ({
      ...current,
      environmentType: 'sideScroller',
      cameraMode: 'sideScroll',
      biome,
      sky,
      weather,
      sideScrollerConfig: nextSideConfig,
      startPoint: nextStart,
      portalPoint: nextPortal,
      entities: nextEntities,
    })
  );
  store.setSelectedEntityID(null);
  store.setWorldEditorScope(lvl.id);

  return str(
    raw.summary,
    `${modifyExisting ? 'Updated' : 'Built'} ${layoutStyle} platformer (${theme}) with ${segments.length} platforms, ${vines.length} climbs, and ${secretRooms.length} secret rooms.`
  );
}

export function applyDrivingAiToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const lvl = store.currentLevel;
  const proj = store.currentProject;
  if (!lvl || !proj) throw new Error('No active driving level found.');

  const modifyExisting = Boolean(options?.modifyExisting);
  const drivingGuide = options?.drivingGuide;

  const biome = oneOf<BiomeId>(
    raw.biome,
    ['meadow', 'island', 'forest', 'snow', 'desert', 'cave', 'swamp', 'night'],
    modifyExisting ? lvl.biome : 'island'
  );
  const sky = oneOf<SkyPresetId>(
    raw.sky,
    ['sunny', 'golden', 'night', 'mist', 'storm', 'cave'],
    modifyExisting ? lvl.sky : 'sunny'
  );
  const weather = oneOf<WeatherKind>(
    raw.weather,
    ['none', 'fireflies', 'leaves', 'rain', 'snow'],
    modifyExisting ? lvl.weather : 'none'
  );

  const rawVeh = (raw.vehicle && typeof raw.vehicle === 'object' ? raw.vehicle : {}) as Record<string, unknown>;
  const rawCustom = (rawVeh.custom && typeof rawVeh.custom === 'object' ? rawVeh.custom : {}) as Record<string, unknown>;

  // Selected vehicle archetype
  const carPresetHint =
    drivingGuide?.vehicleStyle && drivingGuide.vehicleStyle !== 'auto'
      ? drivingGuide.vehicleStyle
      : rawVeh.carId;
  const carId = oneOf<CarPresetId>(
    carPresetHint,
    ['flintstones', 'f1Racer', 'sportCoupe', 'motorbike', 'trailBuggy', 'rallyCoupe', 'forestTruck', 'vintageRoadster'],
    modifyExisting && lvl.drivingConfig?.carId ? lvl.drivingConfig.carId : 'trailBuggy'
  );

  const physicsId = oneOf<DrivingPhysicsId>(
    rawVeh.physicsId,
    ['arcadeDrift', 'grippyRally', 'offroadCrawler'],
    modifyExisting && lvl.drivingConfig?.physicsId ? lvl.drivingConfig.physicsId : 'arcadeDrift'
  );

  const driverId = oneOf<DriverTypeId>(
    rawVeh.driverId,
    ['stunt', 'ranger', 'skunk', 'bot'],
    modifyExisting && lvl.drivingConfig?.driverId ? lvl.drivingConfig.driverId : 'stunt'
  );

  const cameraView = oneOf<DrivingCameraView>(
    rawVeh.cameraView,
    ['closeChase', 'driverPov', 'farChase'],
    modifyExisting && lvl.drivingConfig?.cameraView ? lvl.drivingConfig.cameraView : 'closeChase'
  );

  // Custom Vehicle Specs
  const activeMods = drivingGuide?.mods ?? [];

  // Wheel style
  let wheelStyle = oneOf<VehicleWheelStyle>(
    rawCustom.wheelStyle,
    ['standard', 'thickMag', 'offroadKnobby', 'stoneRoller', 'slick'],
    carId === 'flintstones' ? 'stoneRoller' : carId === 'f1Racer' ? 'slick' : 'standard'
  );
  if (activeMods.includes('thickMagWheels')) wheelStyle = 'thickMag';
  if (activeMods.includes('stoneRollerWheels')) wheelStyle = 'stoneRoller';
  if (activeMods.includes('slickWheels')) wheelStyle = 'slick';

  // Roof style
  let roofStyle = oneOf<VehicleRoofStyle>(
    rawCustom.roofStyle,
    ['standard', 'sunroof', 'openTop', 'rollCage'],
    carId === 'sportCoupe' ? 'sunroof' : carId === 'motorbike' || carId === 'vintageRoadster' ? 'openTop' : 'standard'
  );
  if (activeMods.includes('tintedSunroof')) roofStyle = 'sunroof';
  if (activeMods.includes('openRoadster')) roofStyle = 'openTop';

  // Wing style
  let wingStyle = oneOf<VehicleWingStyle>(
    rawCustom.wingStyle,
    ['none', 'gliderWings', 'aeroFins', 'jetWing'],
    carId === 'f1Racer' ? 'aeroFins' : 'none'
  );
  if (activeMods.includes('chasmGliderWings')) wingStyle = 'gliderWings';
  if (activeMods.includes('turboJetWings')) wingStyle = 'jetWing';

  const defaultBodyColor =
    carId === 'flintstones'
      ? '#8C6747'
      : carId === 'f1Racer'
      ? '#EF4444'
      : carId === 'sportCoupe'
      ? '#D946EF'
      : '#38BDF8';

  const customVehicle: VehicleCustomSpec = {
    bodyColor: hexColor(rawCustom.bodyColor, defaultBodyColor),
    accentColor: hexColor(rawCustom.accentColor, carId === 'flintstones' ? '#E5D5C5' : '#38BDF8'),
    rimColor: hexColor(rawCustom.rimColor, carId === 'flintstones' ? '#9CA3AF' : '#F8FAFC'),
    wheelStyle,
    roofStyle,
    wingStyle,
    hasSpoiler: Boolean(rawCustom.hasSpoiler || carId === 'sportCoupe' || carId === 'f1Racer'),
    hasBullbar: Boolean(rawCustom.hasBullbar || carId === 'forestTruck'),
    hasTwinExhaust: Boolean(rawCustom.hasTwinExhaust || carId === 'sportCoupe' || carId === 'f1Racer'),
  };

  const nextDrivingConfig: DrivingConfig = {
    carId,
    physicsId,
    driverId,
    cameraView,
    customVehicle,
  };

  // Parse Track and Chasms
  const rawTrack = (raw.track && typeof raw.track === 'object' ? raw.track : {}) as Record<string, unknown>;
  let waypoints: [number, number][] = [];
  if (Array.isArray(rawTrack.waypoints) && rawTrack.waypoints.length >= 3) {
    waypoints = rawTrack.waypoints
      .map((p) =>
        Array.isArray(p) && p.length >= 2
          ? ([num(p[0], 0, -120, 120), num(p[1], 0, -120, 120)] as [number, number])
          : null
      )
      .filter((p): p is [number, number] => p !== null);
  }
  if (waypoints.length < 3) {
    waypoints = DrivingWaypoints;
  }

  // Chasm gaps
  const chasmGaps: DrivingChasmGap[] = [];
  if (Array.isArray(rawTrack.chasmGaps)) {
    for (const c of rawTrack.chasmGaps) {
      if (c && typeof c === 'object') {
        const rc = c as Record<string, unknown>;
        const idx = Math.max(
          0,
          Math.min(
            waypoints.length - 1,
            Math.round(num(rc.centerWaypointIndex, 0, 0, waypoints.length - 1))
          )
        );
        const r = num(rc.gapRadius, 18, 10, 32);
        const wp = waypoints[idx];
        const nextWp = waypoints[(idx + 1) % waypoints.length];
        const yawRad = Math.atan2(nextWp[0] - wp[0], nextWp[1] - wp[1]);
        chasmGaps.push({ x: wp[0], z: wp[1], yawRad, width: r * 1.4, length: r });
      }
    }
  }
  if (
    chasmGaps.length === 0 &&
    (activeMods.includes('carvedChasms') || customVehicle.wingStyle !== 'none')
  ) {
    // Carve 1 or 2 thrilling chasm gaps across the track!
    const midIdx1 = Math.floor(waypoints.length * 0.35);
    const wp1 = waypoints[midIdx1];
    const nextWp1 = waypoints[(midIdx1 + 1) % waypoints.length];
    chasmGaps.push({
      x: wp1[0],
      z: wp1[1],
      yawRad: Math.atan2(nextWp1[0] - wp1[0], nextWp1[1] - wp1[1]),
      width: 26,
      length: 18,
    });

    if (waypoints.length >= 7) {
      const midIdx2 = Math.floor(waypoints.length * 0.72);
      const wp2 = waypoints[midIdx2];
      const nextWp2 = waypoints[(midIdx2 + 1) % waypoints.length];
      chasmGaps.push({
        x: wp2[0],
        z: wp2[1],
        yawRad: Math.atan2(nextWp2[0] - wp2[0], nextWp2[1] - wp2[1]),
        width: 28,
        length: 20,
      });
    }
  }

  const trackHalfWidth = num(rawTrack.trackHalfWidth, 5.0, 3.5, 7.5);
  const surfaceLayer = 6; // rock / road

  // Sculpt island terrain with continuous track spline + carved chasm canyons
  const newTerrain = createCustomDrivingTrackTerrain({
    waypoints,
    trackHalfWidth,
    surfaceLayer,
    elevationBoost: 0.65,
    chasmGaps,
    baseTerrain: modifyExisting ? lvl.terrain : undefined,
  });

  // Entities placement:
  // Clean up old auto-driving props if fresh create
  const keepEntities = modifyExisting
    ? lvl.entities.filter(
        (e) =>
          !['flightCube', 'boostPad', 'roadBarrier', 'ramp', 'checkpointArch'].includes(
            e.propPreset ?? ''
          )
      )
    : [];

  const nextEntities: LevelEntity[] = [...keepEntities];

  const spawnPropEntity = (
    preset: PropPresetId,
    name: string,
    x: number,
    z: number,
    yaw: number = 0
  ) => {
    const boardPos = levelWorldToBoard(lvl, x, z);
    const ent = createEntity('prop', name, boardPos.x, boardPos.y, {
      propPreset: preset,
      rotation: (yaw * 180) / Math.PI,
    });
    nextEntities.push(ent);
  };

  // Place stunt ramps
  if (Array.isArray(raw.stuntRamps) && raw.stuntRamps.length > 0) {
    for (const r of raw.stuntRamps) {
      if (r && typeof r === 'object') {
        const rr = r as Record<string, unknown>;
        spawnPropEntity(
          'ramp',
          'Stunt Ramp',
          num(rr.x, 0, -120, 120),
          num(rr.z, 0, -120, 120),
          num(rr.yaw, 0, -Math.PI * 2, Math.PI * 2)
        );
      }
    }
  } else if (chasmGaps.length > 0 || activeMods.includes('stuntRamps')) {
    // Auto-place ramps right before chasm gaps
    for (const gap of chasmGaps) {
      const sy = Math.sin(gap.yawRad);
      const cy = Math.cos(gap.yawRad);
      const rampX = gap.x - sy * (gap.length * 0.95);
      const rampZ = gap.z - cy * (gap.length * 0.95);
      spawnPropEntity('ramp', 'Chasm Launch Ramp', rampX, rampZ, gap.yawRad);
    }
  }

  // Place Flight Cubes
  if (Array.isArray(raw.flightCubes) && raw.flightCubes.length > 0) {
    for (const fc of raw.flightCubes) {
      if (fc && typeof fc === 'object') {
        const rfc = fc as Record<string, unknown>;
        spawnPropEntity(
          'flightCube',
          'Flight Bonus Cube',
          num(rfc.x, 0, -120, 120),
          num(rfc.z, 0, -120, 120)
        );
      }
    }
  } else if (chasmGaps.length > 0 || activeMods.includes('flightBonusCubes')) {
    // Place flight cubes right before/at the edge of chasms
    for (const gap of chasmGaps) {
      const sy = Math.sin(gap.yawRad);
      const cy = Math.cos(gap.yawRad);
      const cubeX = gap.x - sy * (gap.length * 0.45);
      const cubeZ = gap.z - cy * (gap.length * 0.45);
      spawnPropEntity('flightCube', 'Flight Bonus Cube', cubeX, cubeZ);
    }
  }

  // Place Boost Pads
  if (Array.isArray(raw.boostPads) && raw.boostPads.length > 0) {
    for (const bp of raw.boostPads) {
      if (bp && typeof bp === 'object') {
        const rbp = bp as Record<string, unknown>;
        spawnPropEntity(
          'boostPad',
          'Turbo Boost Pad',
          num(rbp.x, 0, -120, 120),
          num(rbp.z, 0, -120, 120),
          num(rbp.yaw, 0, -Math.PI * 2, Math.PI * 2)
        );
      }
    }
  } else {
    // Place boost pads along straights (every 3rd waypoint)
    for (let i = 0; i < waypoints.length; i += 3) {
      const nextI = (i + 1) % waypoints.length;
      const wp = waypoints[i];
      const wpNext = waypoints[nextI];
      const dx = wpNext[0] - wp[0];
      const dz = wpNext[1] - wp[1];
      const yaw = Math.atan2(dx, dz);
      spawnPropEntity('boostPad', 'Turbo Boost Pad', wp[0] + dx * 0.5, wp[1] + dz * 0.5, yaw);
    }
  }

  // Place Road Barriers
  if (Array.isArray(raw.roadBarriers) && raw.roadBarriers.length > 0) {
    for (const rb of raw.roadBarriers) {
      if (rb && typeof rb === 'object') {
        const rrb = rb as Record<string, unknown>;
        spawnPropEntity(
          'roadBarrier',
          'Hazard Barrier',
          num(rrb.x, 0, -120, 120),
          num(rrb.z, 0, -120, 120),
          num(rrb.yaw, 0, -Math.PI * 2, Math.PI * 2)
        );
      }
    }
  }

  // Place Checkpoint Arches
  if (Array.isArray(raw.checkpointArches) && raw.checkpointArches.length > 0) {
    for (const ca of raw.checkpointArches) {
      if (ca && typeof ca === 'object') {
        const rca = ca as Record<string, unknown>;
        spawnPropEntity(
          'checkpointArch',
          'Rally Arch',
          num(rca.x, 0, -120, 120),
          num(rca.z, 0, -120, 120),
          num(rca.yaw, 0, -Math.PI * 2, Math.PI * 2)
        );
      }
    }
  } else {
    // Place 2-4 arches around circuit
    const step = Math.max(2, Math.floor(waypoints.length / 4));
    for (let i = 0; i < waypoints.length; i += step) {
      const nextI = (i + 1) % waypoints.length;
      const wp = waypoints[i];
      const wpNext = waypoints[nextI];
      const yaw = Math.atan2(wpNext[0] - wp[0], wpNext[1] - wp[1]);
      spawnPropEntity('checkpointArch', 'Rally Arch', wp[0], wp[1], yaw);
    }
  }

  // Player Spawn Point: place at start waypoint
  const firstWp = waypoints[0] ?? [0, 0];
  const spawnWorldX = Array.isArray(raw.playerSpawn)
    ? num(raw.playerSpawn[0], firstWp[0], -120, 120)
    : firstWp[0];
  const spawnWorldZ = Array.isArray(raw.playerSpawn)
    ? num(raw.playerSpawn[1], firstWp[1], -120, 120)
    : firstWp[1];
  const nextPlayerSpawn = levelWorldToBoard(lvl, spawnWorldX, spawnWorldZ);

  store.updateLevel('AI sculpt driving course & custom vehicle', (prev) => ({
    ...prev,
    gameplayMode: 'driving',
    biome,
    sky,
    weather,
    drivingConfig: nextDrivingConfig,
    terrain: newTerrain,
    startPoint: nextPlayerSpawn,
    entities: nextEntities,
  }));

  const flightBonusDesc =
    chasmGaps.length > 0
      ? ` with ${chasmGaps.length} deep carved chasm gorges & flight cubes`
      : '';

  return str(
    raw.summary,
    `Built custom ${carId} vehicle (${wheelStyle} wheels, ${roofStyle} roof, ${
      wingStyle !== 'none' ? `${wingStyle} wings` : 'no wings'
    }) on winding ${waypoints.length}-waypoint island track${flightBonusDesc}.`
  );
}

export function applyRoguelikeAiToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const lvl = store.currentLevel;
  const proj = store.currentProject;
  if (!lvl || !proj) throw new Error('No active roguelike level found.');

  const modifyExisting = Boolean(options?.modifyExisting);
  const guide = options?.roguelikeGuide;

  const SCENARIO_KINDS: readonly RoguelikeScenarioKind[] = [
    'ancientCrypt',
    'cyberpunkLab',
    'overgrownJungle',
    'volcanicAbyss',
    'frostCitadel',
    'sunkenTemple',
    'desertPyramid',
    'astralVoid',
  ];

  const scenarioHint =
    guide && guide.scenario !== 'auto'
      ? guide.scenario
      : typeof raw.scenarioKind === 'string'
      ? raw.scenarioKind
      : undefined;

  const scenarioKind = oneOf<RoguelikeScenarioKind>(
    scenarioHint,
    SCENARIO_KINDS,
    (lvl.dungeonStyle?.scenarioKind ??
      lvl.roguelikeConfig?.scenarioKind ??
      'ancientCrypt') as RoguelikeScenarioKind
  );

  const scenarioPreset =
    DUNGEON_THEME_PRESETS.find((p) => p.style.scenarioKind === scenarioKind) ??
    DUNGEON_THEME_PRESETS[0];

  const rawStyle = (raw.dungeonStyle ?? {}) as Record<string, unknown>;

  const wallStyle = oneOf<DungeonWallStyle>(
    rawStyle.wallStyle,
    Object.keys(DUNGEON_WALL_STYLE_META) as DungeonWallStyle[],
    modifyExisting && lvl.dungeonStyle
      ? lvl.dungeonStyle.wallStyle
      : scenarioPreset.style.wallStyle
  );

  const floorStyle = oneOf<DungeonFloorStyle>(
    rawStyle.floorStyle,
    Object.keys(DUNGEON_FLOOR_STYLE_META) as DungeonFloorStyle[],
    modifyExisting && lvl.dungeonStyle
      ? lvl.dungeonStyle.floorStyle
      : scenarioPreset.style.floorStyle
  );

  const propStyle = oneOf<DungeonPropStyle>(
    rawStyle.propStyle,
    Object.keys(DUNGEON_PROP_STYLE_META) as DungeonPropStyle[],
    modifyExisting && lvl.dungeonStyle
      ? lvl.dungeonStyle.propStyle
      : scenarioPreset.style.propStyle
  );

  const trapHint =
    guide?.traps && guide.traps.length > 0 ? guide.traps[0] : rawStyle.trapStyle;
  const trapStyle = oneOf<DungeonTrapStyle>(
    trapHint,
    Object.keys(DUNGEON_TRAP_STYLE_META) as DungeonTrapStyle[],
    modifyExisting && lvl.dungeonStyle
      ? lvl.dungeonStyle.trapStyle
      : scenarioPreset.style.trapStyle
  );

  const resolvedStyle: DungeonStyleConfig = {
    scenarioKind,
    wallStyle,
    floorStyle,
    propStyle,
    trapStyle,
    ...(rawStyle.wallTint ? { wallTint: hexColor(rawStyle.wallTint, '#CBD5E1') } : {}),
    ...(rawStyle.floorTint ? { floorTint: hexColor(rawStyle.floorTint, '#FFFFFF') } : {}),
    ...(rawStyle.propTint ? { propTint: hexColor(rawStyle.propTint, '#FFFFFF') } : {}),
    ...(rawStyle.trapTint ? { trapTint: hexColor(rawStyle.trapTint, '#FFFFFF') } : {}),
  };

  const rawCfg = (raw.roguelikeConfig ?? {}) as Record<string, unknown>;
  const prevCfg = lvl.roguelikeConfig ?? DEFAULT_ROGUELIKE_CONFIG;

  const densityMult =
    guide?.enemyDensity === 'light'
      ? 0.7
      : guide?.enemyDensity === 'intense'
      ? 1.5
      : guide?.enemyDensity === 'nightmare'
      ? 2.0
      : 1.0;

  const updatedRoguelikeCfg: RoguelikeConfig = {
    ...prevCfg,
    scenarioKind,
    dungeonStyle: resolvedStyle,
    bossInterval: Math.round(num(rawCfg.bossInterval, prevCfg.bossInterval, 1, 10)),
    difficultyScale: num(rawCfg.difficultyScale, prevCfg.difficultyScale * densityMult, 0.1, 1.0),
    trapDensity: num(rawCfg.trapDensity, prevCfg.trapDensity * densityMult, 0.2, 3.0),
    startingMaxHealth: Math.round(num(rawCfg.startingMaxHealth, prevCfg.startingMaxHealth, 2, 20)),
  };

  const rawAtmosphere = (raw.atmosphere ?? {}) as Record<string, unknown>;
  const defaultSkyForScenario: SkyPresetId =
    scenarioKind === 'cyberpunkLab'
      ? 'night'
      : scenarioKind === 'volcanicAbyss'
      ? 'cave'
      : scenarioKind === 'sunkenTemple'
      ? 'mist'
      : scenarioKind === 'frostCitadel'
      ? 'storm'
      : scenarioKind === 'astralVoid'
      ? 'night'
      : 'cave';

  const sky = oneOf<SkyPresetId>(
    rawAtmosphere.sky,
    ['sunny', 'golden', 'night', 'mist', 'storm', 'cave'],
    modifyExisting ? lvl.sky : defaultSkyForScenario
  );

  const weather = oneOf<WeatherKind>(
    rawAtmosphere.weather,
    ['none', 'fireflies', 'leaves', 'rain', 'snow'],
    modifyExisting
      ? lvl.weather
      : scenarioKind === 'frostCitadel'
      ? 'snow'
      : scenarioKind === 'volcanicAbyss' || scenarioKind === 'cyberpunkLab'
      ? 'fireflies'
      : 'none'
  );

  const shouldRegen = Boolean(raw.regenerateRooms) && !modifyExisting;

  if (shouldRegen) {
    const freshLevel = DungeonGenerator.generateFloor(
      lvl,
      Math.floor(Math.random() * 999999),
      1,
      updatedRoguelikeCfg
    );

    store.updateLevel('AI generate roguelike scenario', (l) => ({
      ...freshLevel,
      id: l.id,
      name: l.name,
      sky,
      weather,
    }));

    return str(
      raw.summary,
      `Applied ${scenarioPreset.name} scenario: regenerated floor layout with ${resolvedStyle.wallStyle} walls, ${resolvedStyle.trapStyle} traps, and themed enemy encounters.`
    );
  }

  store.updateLevel('AI apply roguelike scenario', (prev) => {
    let nextLevel = applyDungeonStyleToLevel(prev, resolvedStyle);
    nextLevel = {
      ...nextLevel,
      sky,
      weather,
      roguelikeConfig: updatedRoguelikeCfg,
      dungeonStyle: resolvedStyle,
    };

    if (Array.isArray(raw.traps) && raw.traps.length > 0) {
      const explicitTraps: LevelEntity[] = [];
      raw.traps.slice(0, 10).forEach((tRaw, idx) => {
        if (!tRaw || typeof tRaw !== 'object') return;
        const t = tRaw as Record<string, unknown>;
        const tStyle = oneOf<DungeonTrapStyle>(
          t.trapStyle,
          Object.keys(DUNGEON_TRAP_STYLE_META) as DungeonTrapStyle[],
          resolvedStyle.trapStyle
        );
        const tx = num(t.x, (idx % 3 - 1) * 6, -35, 35);
        const tz = num(t.z, Math.floor(idx / 3) * 6 - 6, -35, 35);
        const tName = typeof t.name === 'string' && t.name.trim() ? t.name.trim() : DUNGEON_TRAP_STYLE_META[tStyle].label;
        const tint = t.tint ? hexColor(t.tint, DUNGEON_TRAP_STYLE_META[tStyle].hazardHex) : undefined;
        const bx = Math.min(0.95, Math.max(0.05, tx / 76 + 0.5));
        const by = Math.min(0.95, Math.max(0.05, tz / 76 + 0.5));
        const trapEnt = createEntity('trap', tName, bx, by, {
          trapStyle: tStyle,
          styleTint: tint,
        });
        explicitTraps.push(trapEnt);
      });

      if (!modifyExisting) {
        nextLevel.entities = [
          ...nextLevel.entities.filter((e) => e.kind !== 'trap'),
          ...explicitTraps,
        ];
      } else {
        nextLevel.entities = [...nextLevel.entities, ...explicitTraps];
      }
    }

    if (Array.isArray(raw.enemies) && raw.enemies.length > 0) {
      const scenarioEnemyPool = SCENARIO_ENEMY_ARCHETYPES[scenarioKind] ?? ENEMY_ARCHETYPES;
      const explicitEnemies: LevelEntity[] = [];
      raw.enemies.slice(0, 12).forEach((eRaw, idx) => {
        if (!eRaw || typeof eRaw !== 'object') return;
        const e = eRaw as Record<string, unknown>;
        const fallbackArch = scenarioEnemyPool[idx % scenarioEnemyPool.length];
        const eName = typeof e.name === 'string' && e.name.trim() ? e.name.trim() : fallbackArch.name;
        const brain = oneOf<string>(e.brain, ['Chaser', 'Flyer', 'Charger', 'Patroller'], fallbackArch.brain);
        const hp = Math.round(num(e.health, fallbackArch.baseHp, 1, 30));
        const spd = num(e.speed, fallbackArch.baseSpeed, 1.5, 6.0);
        const dmg = Math.round(num(e.damage, fallbackArch.damage, 1, 4));
        const scale = num(e.scale, fallbackArch.scale, 0.7, 2.0);
        const ex = num(e.x, (idx % 4 - 1.5) * 8, -35, 35);
        const ez = num(e.z, Math.floor(idx / 4) * 8 - 8, -35, 35);
        const bx = Math.min(0.95, Math.max(0.05, ex / 76 + 0.5));
        const by = Math.min(0.95, Math.max(0.05, ez / 76 + 0.5));
        const enemyEnt = createEntity('baddie', eName, bx, by, {
          brain,
          health: hp,
          speed: spd,
          damage: dmg,
          scale,
        });
        explicitEnemies.push(enemyEnt);
      });

      if (!modifyExisting) {
        nextLevel.entities = [
          ...nextLevel.entities.filter((e) => e.kind !== 'baddie' || e.isBoss),
          ...explicitEnemies,
        ];
      } else {
        nextLevel.entities = [...nextLevel.entities, ...explicitEnemies];
      }
    }

    if (raw.boss && typeof raw.boss === 'object') {
      const b = raw.boss as Record<string, unknown>;
      const scenarioBossPool = SCENARIO_BOSS_NAMES[scenarioKind] ?? BOSS_NAMES;
      const bossName = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : scenarioBossPool[0];
      const bossHp = Math.round(num(b.health, 18, 8, 80));
      const bossSpd = num(b.speed, 3.2, 2.0, 5.0);
      const bossScale = num(b.scale, 1.6, 1.2, 2.5);
      const bx = num(b.x, 0, -32, 32);
      const bz = num(b.z, 20, -32, 32);
      const dialogue = typeof b.dialogue === 'string' && b.dialogue.trim() ? b.dialogue.trim() : `You dare trespass into the ${scenarioPreset.name}?`;
      const boardX = Math.min(0.95, Math.max(0.05, bx / 76 + 0.5));
      const boardY = Math.min(0.95, Math.max(0.05, bz / 76 + 0.5));

      const existingBoss = nextLevel.entities.find((e) => e.kind === 'baddie' && e.isBoss);
      if (existingBoss) {
        existingBoss.name = bossName;
        existingBoss.health = bossHp;
        existingBoss.speed = bossSpd;
        existingBoss.scale = bossScale;
        existingBoss.dialogue = dialogue;
      } else {
        const bossEnt = createEntity('baddie', bossName, boardX, boardY, {
          isBoss: true,
          brain: 'Boss',
          health: bossHp,
          speed: bossSpd,
          damage: 1,
          scale: bossScale,
          dialogue,
        });
        nextLevel.entities.push(bossEnt);
      }
    }

    return nextLevel;
  });

  return str(
    raw.summary,
    `Applied ${scenarioPreset.name} scenario: wall style ${resolvedStyle.wallStyle}, floor style ${resolvedStyle.floorStyle}, prop style ${resolvedStyle.propStyle}, and trap style ${resolvedStyle.trapStyle}.`
  );
}

export function applyRpgAiToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const lvl = store.currentLevel;
  const proj = store.currentProject;
  if (!lvl || !proj) throw new Error('No active RPG level found.');

  const modifyExisting = Boolean(options?.modifyExisting);
  const guide = options?.rpgGuide;

  const rawScenario =
    guide && guide.scenario !== 'auto'
      ? guide.scenario
      : typeof raw.scenarioKind === 'string'
      ? raw.scenarioKind
      : lvl.rpgConfig?.scenario ?? 'medievalVillage';

  const scenarioHint = oneOf<RpgScenarioId>(
    rawScenario,
    [
      'medievalVillage',
      'jungleRuins',
      'deepWoodedForest',
      'stoneTemple',
      'coastalVillage',
      'interiorCottage',
      'interiorTavern',
      'interiorCave',
    ],
    'medievalVillage'
  );

  const isInterior =
    Boolean(raw.isInterior) ||
    scenarioHint === 'interiorCottage' ||
    scenarioHint === 'interiorTavern' ||
    scenarioHint === 'interiorCave';

  const pathStyle = oneOf<RpgPathStyle>(
    guide?.pathStyle ?? raw.pathStyle,
    ['weatheredStone', 'ropeBridgeSlats', 'mossyCobble', 'woodPlankWalkway'],
    scenarioHint === 'jungleRuins'
      ? 'ropeBridgeSlats'
      : scenarioHint === 'coastalVillage'
      ? 'woodPlankWalkway'
      : 'weatheredStone'
  );

  const lootMode = oneOf<RpgLootMode>(
    guide?.lootStyle === 'traditionalChests'
      ? 'traditional'
      : guide?.lootStyle === 'cardChoice'
      ? 'fannedCards'
      : guide?.lootStyle === 'mixed'
      ? 'both'
      : raw.lootMode,
    ['both', 'traditional', 'fannedCards'],
    'both'
  );

  const atmo = (raw.atmosphere ?? {}) as Record<string, unknown>;
  const biome = oneOf<BiomeId>(
    atmo.biome,
    ['forest', 'island', 'meadow', 'cave', 'swamp', 'night'],
    scenarioHint === 'jungleRuins'
      ? 'swamp'
      : scenarioHint === 'deepWoodedForest'
      ? 'forest'
      : scenarioHint === 'stoneTemple' || scenarioHint === 'interiorCave'
      ? 'cave'
      : scenarioHint === 'coastalVillage'
      ? 'island'
      : 'forest'
  );
  const sky = oneOf<SkyPresetId>(
    atmo.sky,
    ['golden', 'sunny', 'night', 'mist', 'storm', 'cave'],
    scenarioHint === 'stoneTemple' || scenarioHint === 'interiorCave'
      ? 'cave'
      : scenarioHint === 'jungleRuins' || scenarioHint === 'deepWoodedForest'
      ? 'mist'
      : 'golden'
  );
  const weather = oneOf<WeatherKind>(
    atmo.weather,
    ['none', 'fireflies', 'leaves', 'rain', 'snow'],
    scenarioHint === 'jungleRuins'
      ? 'fireflies'
      : scenarioHint === 'deepWoodedForest'
      ? 'leaves'
      : 'fireflies'
  );
  const fogDensity = num(
    atmo.fogDensity,
    scenarioHint === 'jungleRuins' || scenarioHint === 'deepWoodedForest' ? 0.38 : 0.22,
    0.05,
    0.65
  );
  const volumetricLanterns =
    atmo.volumetricLanterns !== undefined ? Boolean(atmo.volumetricLanterns) : true;

  store.updateLevel('AI build isometric RPG scene', (prev) => {
    // Configure biome-accurate EZ-Tree canopy engine so jungleRuins NEVER gets pine or oak trees!
    const baseCanopy = prev.canopyEngine ?? createDefaultCanopyConfig();
    let nextCanopy = { ...baseCanopy, enabled: true, targetTrees: 'all' as const };
    if (scenarioHint === 'jungleRuins' || biome === 'swamp') {
      nextCanopy = {
        ...nextCanopy,
        treeType: 'fantasy',
        customTypeName: 'Tropical Vine Banyan',
        treeGeneratorMode: 'ezTree',
        barkStyle: 'rough',
        barkColor: '#4E3928',
        trunkHeight: 5.8,
        trunkThickness: 0.95,
        trunkLean: 0.28,
        majorBranchCount: 6,
        majorBranchLength: 2.3,
        majorBranchSpread: 1.25,
        majorBranchDroop: 0.25,
        gnarlAmount: 0.55,
        rootMode: 'all',
        rootCount: 7,
        rootReach: 2.4,
        rootArchHeight: 0.65,
        silhouette: 'umbrella',
        minPuffs: 7,
        maxPuffs: 12,
        canopyHeight: 5.5,
        basePuffSize: 2.6,
        foliageBaseColor: '#1E7A44',
        canopyLeavesEnabled: true,
        canopyLeafSeason: 'summer',
        canopyLeafColor: '#22C55E',
        canopyLeafSize: 0.19,
        fruitEnabled: true,
        fruitCount: 18,
        fruitSize: 0.28,
        fruitColor: '#4ADE80',
        fruitDistribution: 'hanging',
        fruitGlow: 0.35,
      };
    } else if (scenarioHint === 'deepWoodedForest') {
      nextCanopy = {
        ...nextCanopy,
        treeType: 'oak',
        customTypeName: 'Ancient Deepwood Elder',
        treeGeneratorMode: 'ezTree',
        barkStyle: 'knotty',
        barkColor: '#3B2A1E',
        trunkHeight: 6.6,
        trunkThickness: 1.35,
        trunkLean: 0.18,
        majorBranchCount: 6,
        majorBranchLength: 2.4,
        majorBranchSpread: 1.3,
        gnarlAmount: 0.78,
        hollowMode: 'lots',
        rootMode: 'all',
        rootCount: 6,
        rootReach: 2.5,
        silhouette: 'dome',
        minPuffs: 9,
        maxPuffs: 14,
        canopyHeight: 6.4,
        basePuffSize: 3.1,
        foliageBaseColor: '#1B5E37',
        canopyLeavesEnabled: true,
        canopyLeafSeason: 'mystic',
        canopyLeafColor: '#2E7D47',
        canopyLeafSize: 0.19,
      };
    }

    // Filter background scatter so Jungle Ruins has zero pine/birch trees and Interior scenes have clear floorplans
    let updatedTerrain = prev.terrain;
    if (updatedTerrain && !isInterior) {
      // Carve a real water-filled river gorge between two higher pieces of land so the slat rope bridge crosses real water
      updatedTerrain = carveRpgRiverGorgeTerrain(updatedTerrain, 0, -14);
    }
    if (updatedTerrain?.scatter) {
      if (isInterior) {
        updatedTerrain = {
          ...updatedTerrain,
          scatter: updatedTerrain.scatter.filter((s) => Math.hypot(s.x, s.z) > 38),
        };
      } else if (scenarioHint === 'jungleRuins' || biome === 'swamp') {
        updatedTerrain = {
          ...updatedTerrain,
          scatter: updatedTerrain.scatter.map((s, idx) =>
            s.kind === 'pine' || s.kind === 'birch'
              ? { ...s, kind: idx % 2 === 0 ? 'fern' : 'broadleaf', size: Math.max(1.2, s.size * 1.25) }
              : s
          ),
        };
      }
    }

    const nextLevel: GameLevel = {
      ...prev,
      gameplayMode: 'rpg',
      biome,
      sky,
      weather,
      fog: fogDensity,
      cameraMode: 'isometric',
      vistaPreset: isInterior ? 'none' : scenarioHint === 'jungleRuins' ? 'mistyHills' : prev.vistaPreset ?? 'none',
      canopyEngine: nextCanopy,
      terrain: updatedTerrain,
      rpgConfig: {
        scenario: scenarioHint,
        lootMode,
        pathStyle,
        isInterior,
        volumetricLanterns,
        cameraZoom: 25,
      },
    };

    const atWorld = (wx: number, wz: number) => levelWorldToBoard(nextLevel, wx, wz);
    const newEntities: LevelEntity[] = modifyExisting
      ? [...prev.entities.filter((e) => e.kind !== 'checkpoint')]
      : [];

    // If interior mode and no explicit interior building was provided, add the cutaway interior room
    const rawBuildings = Array.isArray(raw.buildings) ? raw.buildings : [];
    const hasInteriorBuilding = rawBuildings.some(
      (b) => b && typeof b === 'object' && String((b as Record<string, unknown>).kind ?? '').startsWith('interior')
    );
    if (isInterior && !hasInteriorBuilding && !modifyExisting) {
      const intKind =
        scenarioHint === 'interiorTavern'
          ? 'interiorTavern'
          : scenarioHint === 'interiorCave'
          ? 'interiorCave'
          : 'interiorCottage';
      const pt = atWorld(0, 0);
      newEntities.push(
        createEntity('prop', `Cutaway ${intKind.replace('interior', '')} Room`, pt.x, pt.y, {
          notes: `RPG Building: ${intKind}`,
          scale: 1.15,
        })
      );
    }

    // 1. Party & Companions
    const party = (raw.party ?? {}) as Record<string, unknown>;
    const companions = Array.isArray(party.companions) ? party.companions : [];
    companions.forEach((cRaw, idx) => {
      if (!cRaw || typeof cRaw !== 'object') return;
      const c = cRaw as Record<string, unknown>;
      const cName = typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `Companion ${idx + 1}`;
      const cClass = typeof c.class === 'string' ? c.class : idx === 0 ? 'warrior' : 'mage';
      const cWeapon = typeof c.weapon === 'string' ? c.weapon : cClass === 'mage' ? 'staff' : cClass === 'ranger' ? 'bow' : 'sword';
      const pt = atWorld((idx - 1) * 2.8, 15.0 - (idx % 2) * 1.6);
      const companionEnt = createEntity('npc', cName, pt.x, pt.y, {
        isBuddy: true,
        dialogue: `Standing by your side with my ${cWeapon}! Walk to any building door and press E to open and explore inside!`,
        health: num(c.health, 32, 16, 65),
        notes: `RPG Companion: ${cClass}:${cWeapon}`,
      });
      newEntities.push(companionEnt);
    });

    // 2. Full-Sized Walk-In Buildings (taverns, blacksmith, cottages, shrines, temples, sci-fi & modern halls)
    let placedTavernPos: [number, number] | null = null;
    let placedCottagePos: [number, number] | null = null;
    rawBuildings.slice(0, 8).forEach((bRaw, idx) => {
      if (!bRaw || typeof bRaw !== 'object') return;
      const b = bRaw as Record<string, unknown>;
      const bKind = typeof b.kind === 'string' ? b.kind : 'cottage';
      const defaultPos: [number, number] =
        bKind === 'tavern'
          ? [-14, 12]
          : bKind === 'blacksmith'
          ? [14, 11]
          : bKind === 'temple' || bKind === 'shrine'
          ? [0, -33]
          : [-16.5, -1.5];
      let bx = num(b.x, defaultPos[0], -45, 45);
      let bz = num(b.z, defaultPos[1], -45, 36);
      // Quality safeguard: keep buildings out of the river gorge channel (z in [-21, -7]) and central bridge road
      if (!isInterior && bz > -22 && bz < -6) {
        bz = bz >= -14 ? 10 : -32;
      }
      if (!isInterior && Math.abs(bx) < 8 && bz > -8) {
        bx = idx % 2 === 0 ? -14 : 14;
      }
      if (bKind === 'tavern' && !placedTavernPos) placedTavernPos = [bx, bz];
      if (bKind === 'cottage' && !placedCottagePos) placedCottagePos = [bx, bz];

      const bName =
        typeof b.name === 'string' && b.name.trim()
          ? b.name.trim()
          : bKind === 'tavern'
          ? 'Golden Acorn Walk-In Tavern'
          : bKind === 'blacksmith'
          ? 'Ironhearth Walk-In Blacksmith Forge'
          : bKind === 'scifiBuilding'
          ? 'Walk-In Sci-Fi Command Outpost'
          : bKind === 'modernBuilding'
          ? 'Walk-In Modern Lodge Hall'
          : `Walk-In ${bKind.charAt(0).toUpperCase() + bKind.slice(1)}`;
      const pt = atWorld(bx, bz);
      const bRot = !isInterior && bx < -8 && bz < 6 ? 90 : !isInterior && bx > 8 && bz < 6 ? -90 : 0;
      const propEnt = createEntity('prop', bName, pt.x, pt.y, {
        notes: `RPG Building: ${bKind}`,
        rotation: bRot, // Face front door toward the village street instead of adjacent building walls
        scale: Math.max(1.0, num(b.scale, 1.0, 1.0, 1.28)),
      });
      newEntities.push(propEnt);
    });

    // 3. Props & Flora (stoneArchBridge, peak ropeBridge, watermill, windmill, marketStall, crossroadsSignpost, fences, well, chickens, pasture cows/pigs, tethered horses, hanging lamp posts, yard-raking villager, road villagers, tropical trees, exotic plants, hollow magic trees, weathered stone paths, lanterns, rune puzzles)
    const rawProps = Array.isArray(raw.propsAndFlora) ? raw.propsAndFlora : [];
    let hasRiverBridge = false;
    let hasPeakRopeBridge = false;
    let hasTetheredHorses = false;
    let hasRakingVillager = false;
    let hasHangingLamps = false;
    let hasWatermill = false;
    let hasWindmill = false;
    let hasMarketStall = false;
    let hasCrossroadsSignpost = false;
    let fenceCount = 0;

    rawProps.slice(0, 32).forEach((pRaw, idx) => {
      if (!pRaw || typeof pRaw !== 'object') return;
      const p = pRaw as Record<string, unknown>;
      const kind = typeof p.kind === 'string' ? p.kind : 'lantern';
      const defaultPropLabel =
        kind === 'stoneArchBridge'
          ? 'Ancient Stone Arch Bridge'
          : kind === 'ropeBridge'
          ? 'Rope & Wooden Slat Bridge'
          : kind === 'watermill'
          ? 'River Watermill & Timber Sawmill'
          : kind === 'windmill'
          ? 'Hilltop Timber Windmill'
          : kind === 'marketStall'
          ? 'Oakhollow Market Stall'
          : kind === 'crossroadsSignpost'
          ? 'Forest Crossroads Signpost'
          : kind === 'pastureCow'
          ? 'Pasture Dairy Cow'
          : kind === 'pasturePig'
          ? 'Pasture Pig'
          : `Prop ${idx + 1}`;
      const pName = typeof p.name === 'string' && p.name.trim() ? p.name.trim() : defaultPropLabel;
      let px = num(p.x, (idx % 5 - 2) * 10, -55, 55);
      let pz = num(p.z, Math.floor(idx / 5) * 10 - 20, -55, 55);

      if (kind === 'stoneArchBridge') {
        hasRiverBridge = true;
        px = 0;
        pz = -14;
      } else if (kind === 'ropeBridge') {
        if (Math.hypot(px + 32, pz + 33) < 14) {
          hasPeakRopeBridge = true;
          px = -32;
          pz = -33;
        } else {
          hasRiverBridge = true;
          px = 0;
          pz = -14;
        }
      }
      if (kind === 'watermill') hasWatermill = true;
      if (kind === 'windmill') hasWindmill = true;
      if (kind === 'marketStall') hasMarketStall = true;
      if (kind === 'crossroadsSignpost') hasCrossroadsSignpost = true;
      if (kind === 'tetheredHorses') hasTetheredHorses = true;
      if (kind === 'rakingVillager') hasRakingVillager = true;
      if (kind === 'hangingLampPost') hasHangingLamps = true;
      if (kind === 'fence') fenceCount++;

      const pt = atWorld(px, pz);
      if (kind === 'roadVillager') {
        newEntities.push(
          createEntity('npc', pName.includes('Prop') ? `Village Traveler ${idx + 1}` : pName, pt.x, pt.y, {
            brain: 'wander',
            speed: 1.3,
            dialogue: 'Greetings traveler! You can open the Tavern and Blacksmith doors with E and walk inside, or explore the Cursed Caves up the mountain trail.',
            notes: 'RPG Villager: roadWalker',
          })
        );
        return;
      }

      const isBridge = kind === 'ropeBridge' || kind === 'stoneArchBridge';
      const isLight = kind === 'lantern';
      const isPuzzle = kind === 'runePuzzle';
      const ent = createEntity(isLight ? 'light' : isPuzzle ? 'puzzle' : 'prop', pName, pt.x, pt.y, {
        notes: isLight ? 'RPG Lantern: volumetric' : `RPG Prop: ${kind}`,
        rotation: isBridge ? 0 : num(p.rotationDeg, 0, -180, 180),
        scale: isBridge ? 1.0 : num(p.scale, 1.0, 0.85, 1.5),
      });
      newEntities.push(ent);
    });

    // Under-the-hood Quality Control Safeguards:
    // A. Ensure a real walkable bridge crosses the Emerald Gorge River at (0, -14)
    if (!isInterior && !modifyExisting && !hasRiverBridge) {
      const useRopeRiver = scenarioHint === 'jungleRuins' || scenarioHint === 'deepWoodedForest';
      const bridgePt = atWorld(0, -14);
      newEntities.push(
        createEntity(
          'prop',
          useRopeRiver ? 'Rope Bridge with Broken Slat' : 'Ancient Stone Arch Bridge',
          bridgePt.x,
          bridgePt.y,
          {
            notes: useRopeRiver ? 'RPG Prop: ropeBridge' : 'RPG Prop: stoneArchBridge',
            rotation: 0,
            scale: 1.0,
          }
        )
      );
    }
    if (
      !isInterior &&
      !modifyExisting &&
      !hasPeakRopeBridge &&
      scenarioHint === 'medievalVillage'
    ) {
      const peakBridgePt = atWorld(-32, -33);
      newEntities.push(
        createEntity('prop', 'Peak-to-Peak Rope & Slat Bridge', peakBridgePt.x, peakBridgePt.y, {
          notes: 'RPG Prop: ropeBridge',
          rotation: 0,
          scale: 1.0,
        })
      );
    }

    // B. For Medieval/Coastal Villages, automatically ensure realism props (crossroads signpost, market stalls, watermill, windmill, tethered horses, fenced chickens, hanging lamp posts, raking villager & strolling villagers)
    if (
      !isInterior &&
      !modifyExisting &&
      (scenarioHint === 'medievalVillage' || scenarioHint === 'coastalVillage' || placedTavernPos !== null)
    ) {
      if (!hasCrossroadsSignpost) {
        const sPt = atWorld(-3.2, 31);
        newEntities.push(
          createEntity('prop', 'Forest Crossroads Signpost', sPt.x, sPt.y, {
            notes: 'RPG Prop: crossroadsSignpost',
            scale: 1.0,
            rotation: -12,
          })
        );
      }
      if (!hasMarketStall) {
        for (const [mx, mz, mName, mTint, mRot] of [
          [-6.8, 22, 'Red Striped Orchard Market Stall', '#B91C1C', 18],
          [6.8, 22, 'Emerald Herb Market Stall', '#15803D', -18],
        ] as [number, number, string, string, number][]) {
          const mPt = atWorld(mx, mz);
          newEntities.push(
            createEntity('prop', mName, mPt.x, mPt.y, {
              notes: 'RPG Prop: marketStall',
              styleTint: mTint,
              scale: 1.0,
              rotation: mRot,
            })
          );
        }
      }
      if (!hasWatermill && scenarioHint === 'medievalVillage') {
        const wPt = atWorld(23, -5.5);
        newEntities.push(
          createEntity('prop', 'River Watermill & Timber Sawmill', wPt.x, wPt.y, {
            notes: 'RPG Prop: watermill',
            scale: 1.0,
            rotation: 0,
          })
        );
      }
      if (!hasWindmill && scenarioHint === 'medievalVillage') {
        const wmPt = atWorld(28, 28);
        newEntities.push(
          createEntity('prop', 'Hilltop Timber Windmill', wmPt.x, wmPt.y, {
            notes: 'RPG Prop: windmill',
            scale: 1.0,
            rotation: -28,
          })
        );
      }
      if (!hasTetheredHorses) {
        const [tx, tz] = placedTavernPos ?? [-13, 11];
        const hPt = atWorld(tx + 5.8, tz + 6.8);
        newEntities.push(
          createEntity('prop', 'Tethered Tavern Horses & Hitching Post', hPt.x, hPt.y, {
            notes: 'RPG Prop: tetheredHorses',
            scale: 1.0,
            rotation: 0,
          })
        );
      }
      if (!hasRakingVillager) {
        const [cx, cz] = placedCottagePos ?? [-14, -1];
        const rPt = atWorld(cx + 5.8, cz + 5.2);
        newEntities.push(
          createEntity('prop', 'Villager Raking Yard Leaves', rPt.x, rPt.y, {
            notes: 'RPG Prop: rakingVillager',
            scale: 1.0,
            rotation: 24,
          })
        );
      }
      if (!hasHangingLamps) {
        for (const [lx, lz, rot] of [
          [-3.8, 22.0, 0],
          [3.8, 22.0, 180],
          [-3.8, 9.5, 0],
          [3.8, 9.5, 180],
          [-3.8, -5.0, 0],
          [3.8, -5.0, 180],
        ] as [number, number, number][]) {
          const lPt = atWorld(lx, lz);
          newEntities.push(
            createEntity('prop', 'Village Hanging Lamp Post', lPt.x, lPt.y, {
              notes: 'RPG Prop: hangingLampPost',
              scale: 1.0,
              rotation: rot,
            })
          );
        }
      }
      if (fenceCount < 4) {
        for (const [fx, fz, rot] of [
          [10.8, 19.6, 4],
          [13.2, 19.6, -5],
          [10.8, 24.4, -4],
          [13.2, 24.4, 5],
          [9.5, 22.0, 92],
          [14.5, 22.0, 88],
        ] as [number, number, number][]) {
          const fPt = atWorld(fx, fz);
          newEntities.push(
            createEntity('prop', 'Distressed Split-Rail Fence', fPt.x, fPt.y, {
              notes: 'RPG Prop: fence',
              scale: 1.0,
              rotation: rot,
            })
          );
        }
        for (const [ckX, ckZ, tint] of [
          [11.4, 21.5, '#FFFBEB'],
          [12.6, 22.4, '#FDE68A'],
          [11.8, 23.1, '#D97706'],
        ] as [number, number, string][]) {
          const cPt = atWorld(ckX, ckZ);
          newEntities.push(
            createEntity('prop', 'Wandering Village Chicken', cPt.x, cPt.y, {
              notes: 'RPG Prop: chicken',
              scale: 0.9,
              styleTint: tint,
            })
          );
        }
      }
      // Add strolling villagers on the road
      for (const [vx, vz, vName, vLine] of [
        [-1.6, 20.5, 'Miller Gareth (Village Peddler)', 'The tavern fireplace is roaring and horses are hitched out front!'],
        [1.8, 7.0, 'Elspeth (Village Weaver)', 'Hear that hammer ringing? The blacksmith is forging a glowing blade with sparks flying!'],
      ] as [number, number, string, string][]) {
        const vPt = atWorld(vx, vz);
        newEntities.push(
          createEntity('npc', vName, vPt.x, vPt.y, {
            brain: 'wander',
            speed: 1.3,
            dialogue: vLine,
            notes: 'RPG Villager: roadWalker',
          })
        );
      }
    }


    // 4. Enemies & Monsters (including Ogre Brutes with brute-force throw!)
    const rawEnemies = Array.isArray(raw.enemies) ? raw.enemies : [];
    rawEnemies.slice(0, 12).forEach((eRaw, idx) => {
      if (!eRaw || typeof eRaw !== 'object') return;
      const e = eRaw as Record<string, unknown>;
      const archetype = typeof e.archetype === 'string' ? e.archetype : 'bandit';
      const isOgre = archetype === 'ogre' || String(e.name ?? '').toLowerCase().includes('ogre');
      const eName =
        typeof e.name === 'string' && e.name.trim()
          ? e.name.trim()
          : isOgre
          ? 'Ogre Brute'
          : `Bandit Raider ${idx + 1}`;
      const ex = num(e.x, (idx % 4 - 1.5) * 13, -50, 50);
      const ez = num(e.z, Math.floor(idx / 4) * 13 - 18, -50, 50);
      const boardX = Math.min(0.9, Math.max(0.1, ex / 76 + 0.5));
      const boardY = Math.min(0.9, Math.max(0.1, ez / 76 + 0.5));
      const baddieEnt = createEntity('baddie', eName, boardX, boardY, {
        brain: 'Chaser',
        isBoss: isOgre,
        health: num(e.health, isOgre ? 42 : 22, 10, 75),
        speed: isOgre ? 2.25 : 2.85,
        damage: isOgre ? 2 : 1,
        scale: isOgre ? 1.38 : 1.0,
        notes: `RPG Enemy: ${archetype}`,
        pickupable: true,
        pickupItemId: isOgre ? 'iron_sword' : 'health_potion',
        pickupQty: 1,
      });
      newEntities.push(baddieEnt);
    });

    // 5. Loots & Fanned-out Cards
    const rawLoots = Array.isArray(raw.lootsAndCards) ? raw.lootsAndCards : [];
    rawLoots.slice(0, 8).forEach((lRaw, idx) => {
      if (!lRaw || typeof lRaw !== 'object') return;
      const l = lRaw as Record<string, unknown>;
      const isCard = l.kind === 'cardChoice' || lootMode === 'fannedCards';
      const lName =
        typeof l.name === 'string' && l.name.trim()
          ? l.name.trim()
          : isCard
          ? `Fanned Skill & Loot Cards ${idx + 1}`
          : `Adventurer Treasure Chest ${idx + 1}`;
      const lx = num(l.x, (idx % 3 - 1) * 16, -45, 45);
      const lz = num(l.z, Math.floor(idx / 3) * 16 - 22, -45, 45);
      const boardX = Math.min(0.9, Math.max(0.1, lx / 76 + 0.5));
      const boardY = Math.min(0.9, Math.max(0.1, lz / 76 + 0.5));
      const treasureEnt = createEntity('treasure', lName, boardX, boardY, {
        loot: isCard ? 'Coins' : 'Health',
        pickupable: true,
        pickupItemId: typeof l.rewardItem === 'string' ? l.rewardItem : 'health_potion',
        pickupQty: 2,
        notes: isCard ? 'RPG Card Choice' : 'RPG Chest',
      });
      newEntities.push(treasureEnt);
    });

    nextLevel.entities = [...prev.entities.filter((e) => e.kind === 'checkpoint'), ...newEntities];
    return nextLevel;
  });

  return str(
    raw.summary,
    `Built isometric RPG scene (${scenarioHint}): populated refined organic buildings, companion party, biome-accurate flora & paths, volumetric lanterns, enemies with evaporating overhead health points, and ${lootMode === 'fannedCards' ? 'fanned-out reward card choices' : 'treasure chests & fanned reward cards'}.`
  );
}

export function applyWorldTerraformToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const lvl = store.currentLevel;
  const proj = store.currentProject;
  if (!lvl || !proj) throw new Error('No active level found to terraform.');

  if (getEnvironmentType(lvl) === 'sideScroller' || typeof raw.layoutStyle === 'string') {
    return applyPlatformerAiToStore(store, raw, options);
  }

  if (lvl.gameplayMode === 'driving' || raw.track || raw.vehicle) {
    return applyDrivingAiToStore(store, raw, options);
  }

  if (lvl.gameplayMode === 'rpg' || raw.party || raw.buildings || raw.propsAndFlora || raw.lootsAndCards) {
    return applyRpgAiToStore(store, raw, options);
  }

  if (
    lvl.gameplayMode === 'roguelike' ||
    typeof raw.scenarioKind === 'string' ||
    raw.dungeonStyle ||
    raw.roguelikeConfig
  ) {
    return applyRoguelikeAiToStore(store, raw, options);
  }

  const modifyExisting = Boolean(options?.modifyExisting);
  const oceanOnly = !modifyExisting && Boolean(raw.oceanOnly);

  const biome = oneOf<BiomeId>(
    raw.biome,
    ['meadow', 'island', 'forest', 'snow', 'desert', 'cave', 'swamp', 'night'],
    modifyExisting ? lvl.biome : oceanOnly ? 'island' : 'meadow'
  );
  const sky = oneOf<SkyPresetId>(
    raw.sky,
    ['sunny', 'golden', 'night', 'mist', 'storm', 'cave'],
    modifyExisting ? lvl.sky : 'sunny'
  );
  const weather = oneOf<WeatherKind>(
    raw.weather,
    ['none', 'fireflies', 'leaves', 'rain', 'snow'],
    modifyExisting ? lvl.weather : 'none'
  );

  // Full ocean scratch reset
  if (oceanOnly) {
    const blankWm = createEmptyWorldMap();
    const freshTerrain = createScratchOceanTerrain();
    store.updateProject(
      'AI reset world ocean',
      (prev) => ({
        ...prev,
        worldMap: blankWm,
        levels: prev.levels.map((l) =>
          l.id === lvl.id
            ? {
                ...l,
                biome: 'island',
                sky: 'sunny',
                weather: 'none',
                fog: 0.14,
                vistaPreset: 'none',
                vistaItems: [],
                sceneryTextures: undefined,
                timeOfDay: undefined,
                grass: undefined,
                terrain: freshTerrain,
                entities: [],
              }
            : l
        ),
      }),
      true
    );
    store.setSelectedLevelID(lvl.id);
    store.setSelectedEntityID(null);
    store.setWorldEditorScope('worldMap');
    return str(raw.summary, 'Cleared all land and reset to a blank open ocean world.');
  }

  const rawMtnCfg =
    raw.mountainConfig && typeof raw.mountainConfig === 'object'
      ? (raw.mountainConfig as Record<string, unknown>)
      : null;

  const allowSnow =
    biome === 'snow' ||
    weather === 'snow' ||
    (modifyExisting &&
      (lvl.biome === 'snow' ||
        (lvl.terrain?.mountainConfig?.snowStartHeight ?? 28) <= 18));

  // Fresh builds start from a clean green grassy island — never inherit snow or old terraforming!
  let nextTerrain = modifyExisting
    ? ensureUpgradedTerrain(lvl.terrain ?? createInitialTerrain())
    : ensureUpgradedTerrain(createInitialTerrain());

  if (!modifyExisting && !allowSnow) {
    // Strip any stray snow layer or frost weathering from fresh base terrain
    nextTerrain = {
      ...nextTerrain,
      layers: nextTerrain.layers.map((layerVal) => (layerVal === 3 ? 0 : layerVal)),
      weathering: undefined,
      caves: [],
      roads: [],
      waterBodies: [],
      scatter: [],
      freeformWorld: false,
      revision: nextTerrain.revision + 1,
    };
  }

  const baseMtnCfg = nextTerrain.mountainConfig ?? createDefaultMountainConfig();
  const requestedSnowStart = rawMtnCfg
    ? num(rawMtnCfg.snowStartHeight, allowSnow ? 10.6 : 28, 5, 32)
    : allowSnow
      ? baseMtnCfg.snowStartHeight
      : 28;
  const resolvedSnowStart = allowSnow ? requestedSnowStart : Math.max(28, requestedSnowStart);

  nextTerrain = {
    ...nextTerrain,
    mountainConfig: {
      rockStartHeight: rawMtnCfg
        ? num(rawMtnCfg.rockStartHeight, baseMtnCfg.rockStartHeight, 2, 14)
        : baseMtnCfg.rockStartHeight,
      snowStartHeight: resolvedSnowStart,
      bandTransition: baseMtnCfg.bandTransition,
      roughness: rawMtnCfg
        ? num(rawMtnCfg.roughness, baseMtnCfg.roughness, 0.1, 1)
        : baseMtnCfg.roughness,
      noiseType: rawMtnCfg
        ? oneOf(
            rawMtnCfg.noiseType,
            ['fbm', 'ridged', 'billow', 'terraced'] as const,
            baseMtnCfg.noiseType
          )
        : baseMtnCfg.noiseType,
      noiseScale: baseMtnCfg.noiseScale,
      randomness: baseMtnCfg.randomness,
      autoSlopeWeathering: baseMtnCfg.autoSlopeWeathering,
    },
  };

  // Optional ZyFou procedural landform synthesis & triplanar/erosion configuration
  const validProcPresets = [
    'nottinghamHighlands',
    'alpineCrags',
    'terracedCanyon',
    'riverGorge',
    'volcanicCaldera',
  ] as const;
  const rawProcPreset =
    typeof raw.proceduralPreset === 'string'
      ? oneOf<ProceduralTerrainPresetId>(
          raw.proceduralPreset === 'terracedMesas' ? 'terracedCanyon' : raw.proceduralPreset,
          validProcPresets,
          'nottinghamHighlands'
        )
      : null;
  const rawProcObj =
    raw.proceduralConfig && typeof raw.proceduralConfig === 'object'
      ? (raw.proceduralConfig as Record<string, unknown>)
      : null;

  if (rawProcPreset || rawProcObj) {
    const baseProc: ProceduralTerrainConfig = rawProcPreset
      ? createDefaultProceduralConfig(rawProcPreset)
      : nextTerrain.proceduralConfig
        ? normalizeProceduralConfig(nextTerrain.proceduralConfig)
        : createDefaultProceduralConfig('nottinghamHighlands');

    const mergedProc = normalizeProceduralConfig({
      ...baseProc,
      ...(rawProcObj
        ? {
            seed: num(rawProcObj.seed, baseProc.seed, 1, 999999),
            cliffSlopeThreshold: num(
              rawProcObj.cliffSlopeThreshold,
              baseProc.cliffSlopeThreshold,
              0.2,
              0.85
            ),
            autoSlopeBlend: num(rawProcObj.autoSlopeBlend, baseProc.autoSlopeBlend, 0, 1),
            triplanarStrength: num(rawProcObj.triplanarStrength, baseProc.triplanarStrength, 0, 2),
            microNormalStrength: num(
              rawProcObj.microNormalStrength,
              baseProc.microNormalStrength,
              0,
              1.6
            ),
            curvatureMoss: num(rawProcObj.curvatureMoss, baseProc.curvatureMoss, 0, 1.5),
            erosionStrength: num(rawProcObj.erosionStrength, baseProc.erosionStrength, 0, 1),
            islandFalloff: num(rawProcObj.islandFalloff, baseProc.islandFalloff, 0, 1),
          }
        : {}),
    });

    const shouldGenerateLandform =
      Boolean(rawProcPreset) || Boolean(rawProcObj?.regenerate) || !modifyExisting;
    if (shouldGenerateLandform) {
      nextTerrain = generateProceduralTerrainFromConfig(nextTerrain, mergedProc, lvl);
      if (!allowSnow) {
        nextTerrain = {
          ...nextTerrain,
          layers: nextTerrain.layers.map((layerVal) => (layerVal === 3 ? 2 : layerVal)),
        };
      }
    } else {
      nextTerrain = { ...nextTerrain, proceduralConfig: mergedProc };
    }
  }

  const spiralRoads: RoadSpline[] = [];
  const rawMountains = Array.isArray(raw.mountains) ? raw.mountains : [];
  rawMountains.slice(0, 5).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const m = entry as Record<string, unknown>;
    const mx = num(m.x, 0, -110, 110);
    const mz = num(m.z, 0, -110, 110);
    const rx = num(m.radiusX, 34, 10, 75);
    const rz = num(m.radiusZ, 34, 10, 75);
    const mh = num(m.height, 12, 3, 24);
    const falloff = oneOf(
      m.falloff,
      ['smooth', 'dome', 'peak', 'plateau'] as const,
      'smooth'
    );
    nextTerrain = stampMountainPeakOntoTerrain(nextTerrain, {
      x: mx,
      z: mz,
      rx,
      rz,
      height: mh,
      falloff,
      allowSnow,
    });

    const sp =
      m.spiralPath && typeof m.spiralPath === 'object'
        ? (m.spiralPath as Record<string, unknown>)
        : null;
    if (sp?.enabled) {
      const turns = num(sp.turns, 1.8, 0.8, 3.2);
      const pts = buildSpiralPathPoints(mx, mz, rx, rz, turns);
      spiralRoads.push({
        id: uid(),
        name: str(sp.name, `Mountain Spiral ${idx + 1}`),
        points: pts,
        width: num(sp.width, 3.0, 1.4, 6.0),
        recessDepth: 0.25,
        bankSlopeAngle: 0.55,
        edgeTransition: 0.5,
        borderScatter: 'wildflowers',
        borderDensity: 0.55,
        borderRandomness: 0.5,
      });
    }
  });

  // Water bodies
  const rawWaters = Array.isArray(raw.waterBodies) ? raw.waterBodies : [];
  const newWaters: WaterBodyConfig[] = modifyExisting ? [...(nextTerrain.waterBodies ?? [])] : [];
  rawWaters.slice(0, 3).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const w = entry as Record<string, unknown>;
    const centerArr = Array.isArray(w.center) ? w.center : [0, 0];
    const wb: WaterBodyConfig = {
      id: uid(),
      name: str(w.name, `AI Water ${idx + 1}`),
      kind: oneOf(w.kind, ['lake', 'river', 'pond', 'stream'] as const, 'lake'),
      center: [
        num(centerArr[0], -20, -110, 110),
        num(centerArr[1], 20, -110, 110),
      ],
      radiusX: num(w.radiusX, 16, 5, 45),
      radiusZ: num(w.radiusZ, 14, 5, 45),
      width: num(w.width, 8, 3, 18),
      waterLevelOffset: 0,
      waterColor: hexColor(w.waterColor, '#2E86AB'),
      deepMurkColor: '#0C2D48',
      opacity: 0.85,
      depth: 2.2,
      foamAmount: 0.6,
      waveSpeed: 0.75,
      windRipple: 0.5,
      flowSpeed: 0.5,
      flowAngleDeg: 0,
      bankSlope: 0.6,
      bankSmoothness: 0.75,
      shoreNoise: 0.35,
    };
    newWaters.push(wb);
    nextTerrain = carveWaterBodyIntoTerrain(nextTerrain, wb);
  });
  if (rawWaters.length > 0 || !modifyExisting) {
    nextTerrain = { ...nextTerrain, waterBodies: newWaters };
  }

  // Caves
  const rawCaves = Array.isArray(raw.caves) ? raw.caves : [];
  if (rawCaves.length > 0) {
    const caves: CaveGrotto[] = modifyExisting ? [...(nextTerrain.caves ?? [])] : [];
    rawCaves.slice(0, 3).forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const c = entry as Record<string, unknown>;
      caves.push(
        normalizeCaveGrotto(
          {
            id: uid(),
            name: str(c.name, `Crystal Cavern ${idx + 1}`),
            x: num(c.x, -45, -105, 105),
            z: num(c.z, 45, -105, 105),
            rotation: (num(c.rotationDeg, -20, -180, 180) * Math.PI) / 180,
            scale: num(c.scale, 1.15, 0.75, 1.8),
            crystalDensity: num(c.crystalDensity, 1.1, 0, 1.5),
            crystalColor: hexColor(c.crystalColor, '#38BDF8'),
            hasSpring: Boolean(c.hasSpring),
          },
          caves.length
        )
      );
    });
    nextTerrain = applyMountainCaveToTerrain({ ...nextTerrain, caves });
  } else if (!modifyExisting) {
    nextTerrain = { ...nextTerrain, caves: [] };
  }

  // Custom roads + spiral roads
  const rawRoads = Array.isArray(raw.roads) ? raw.roads : [];
  const allNewRoads: RoadSpline[] = [...spiralRoads];
  rawRoads.slice(0, 4).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const r = entry as Record<string, unknown>;
    const ptsRaw = Array.isArray(r.points) ? r.points : [];
    const points: [number, number][] = ptsRaw
      .filter((pt) => Array.isArray(pt) && pt.length >= 2)
      .map((pt) => [
        num((pt as unknown[])[0], 0, -125, 125),
        num((pt as unknown[])[1], 0, -125, 125),
      ]);
    if (points.length < 2) return;
    allNewRoads.push({
      id: uid(),
      name: str(r.name, `Trail ${idx + 1}`),
      points,
      width: num(r.width, 2.6, 1.2, 6.5),
      recessDepth: 0.28,
      bankSlopeAngle: 0.5,
      edgeTransition: 0.45,
      borderScatter: oneOf(
        r.borderScatter,
        ['none', 'wildflowers', 'grass', 'boulders', 'mixed'] as const,
        'wildflowers'
      ),
      borderDensity: 0.6,
      borderRandomness: 0.5,
    });
  });

  if (allNewRoads.length > 0) {
    const mergedRoads = modifyExisting
      ? [...(nextTerrain.roads ?? []), ...allNewRoads]
      : allNewRoads;
    for (const road of allNewRoads) {
      nextTerrain = applyRoadSplineToTerrain(nextTerrain, road, true);
    }
    nextTerrain = { ...nextTerrain, roads: mergedRoads };
  } else if (!modifyExisting) {
    nextTerrain = { ...nextTerrain, roads: [] };
  }

  // Optional Hero Spawn & Landmarks
  const heroSpawnArr = Array.isArray(raw.heroSpawn) ? raw.heroSpawn : null;
  const heroBoard = heroSpawnArr
    ? levelWorldToBoard(
        { ...lvl, terrain: nextTerrain },
        num(heroSpawnArr[0], 0, -120, 120),
        num(heroSpawnArr[1], 0, -120, 120)
      )
    : undefined;

  const extraEntities: LevelEntity[] = [];
  const rawLandmarks = Array.isArray(raw.landmarks) ? raw.landmarks : [];
  rawLandmarks.slice(0, 12).forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const l = entry as Record<string, unknown>;
    const lKind = str(l.kind, 'oakTree');
    const pt = levelWorldToBoard(
      { ...lvl, terrain: nextTerrain },
      num(l.x, 0, -115, 115),
      num(l.z, 0, -115, 115)
    );
    const lName = str(l.name, lKind);
    const lScale = num(l.scale, 1.1, 0.5, 2.8);
    if (lKind === 'savePlinth' || lKind === 'campfire') {
      const ent = createEntity('prop', lName, pt.x, pt.y, {
        propPreset: lKind === 'savePlinth' ? 'savePlinth' : 'campfire',
        scale: lScale,
        notes: str(l.dialogueOrNote, ''),
      });
      extraEntities.push(ent);
    } else if (lKind === 'treasure' || lKind === 'portal') {
      const ent = createEntity(
        lKind === 'treasure' ? 'treasure' : 'portal',
        lName,
        pt.x,
        pt.y,
        {
          scale: lScale,
          notes: str(l.dialogueOrNote, ''),
        }
      );
      extraEntities.push(ent);
    } else {
      const ent = createEntity('scenery', lName, pt.x, pt.y, {
        scale: lScale,
        canopyTree: {
          ...createDefaultSpeciesConfig(lKind === 'pineTree' ? 'conifer' : 'oak'),
          enabled: true,
          targetTrees: 'placedOnly',
        },
      });
      extraEntities.push(ent);
    }
  });

  const nextVistaPreset = modifyExisting
    ? lvl.vistaPreset
    : biome === 'snow'
      ? 'alpineValley'
      : biome === 'island'
        ? 'coastalArchipelago'
        : 'mistyHills';

  store.updateProject(
    modifyExisting ? 'AI modify world terraform' : 'AI world terraform',
    (prev) => {
      const baseWm = prev.worldMap ?? ensureWorldMapForProject(prev);
      const nextWm = syncTerrainOntoProjectWorldMap(
        baseWm,
        lvl.id,
        lvl.name,
        nextTerrain,
        !modifyExisting && prev.levels.length <= 1
      );
      return {
        ...prev,
        worldMap: nextWm,
        levels: prev.levels.map((current) =>
          current.id !== lvl.id
            ? current
            : {
                ...current,
                biome,
                sky,
                weather,
                fog: modifyExisting
                  ? current.fog
                  : sky === 'mist'
                    ? 0.42
                    : sky === 'cave' || biome === 'cave'
                      ? 0.3
                      : 0.16,
                vistaPreset: nextVistaPreset,
                vistaItems: modifyExisting ? current.vistaItems : [],
                sceneryTextures: modifyExisting ? current.sceneryTextures : undefined,
                timeOfDay: modifyExisting ? current.timeOfDay : undefined,
                terrain: {
                  ...nextTerrain,
                  revision: nextTerrain.revision + 1,
                },
                startPoint: heroBoard ?? current.startPoint,
                entities: modifyExisting
                  ? [...current.entities, ...extraEntities]
                  : extraEntities,
              }
        ),
      };
    },
    true
  );

  // Immediately exit World Map view into the sculpted Land viewport so changes render live without pressing Play
  store.setSelectedLevelID(lvl.id);
  store.setWorldEditorScope(lvl.id);

  return str(
    raw.summary,
    `${modifyExisting ? 'Updated' : 'Terraformed'} ${biome} terrain (${rawMountains.length} peaks, ${allNewRoads.length} paths, ${rawCaves.length} caves).`
  );
}

// ---------------------------------------------------------------------------
// 8. LOGIC MULTI-LEVEL SYSTEM PLANNER
// ---------------------------------------------------------------------------
const VALID_EVENTS = BehaviorVocabulary.events.map((e) => e.key);
const VALID_CONDITIONS = BehaviorVocabulary.conditions.map((c) => c.key);
const VALID_ACTIONS = BehaviorVocabulary.actions.map((a) => a.key);

function sanitizeBehaviorCards(rawCards: unknown): BehaviorCard[] {
  if (!Array.isArray(rawCards)) return [];
  const cards: BehaviorCard[] = [];
  rawCards.slice(0, 6).forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const c = entry as Record<string, unknown>;
    const whenObj =
      c.when && typeof c.when === 'object' ? (c.when as Record<string, unknown>) : {};
    const whenKey = oneOf(whenObj.key, VALID_EVENTS, 'playerNear');

    const condsRaw = Array.isArray(c.conditions) ? c.conditions : [];
    const conditions = condsRaw.slice(0, 3).map((ce) => {
      const co = ce && typeof ce === 'object' ? (ce as Record<string, unknown>) : {};
      return {
        id: uid(),
        key: oneOf(co.key, VALID_CONDITIONS, 'playerClose'),
        detail: str(co.detail, ''),
      };
    });

    const actsRaw = Array.isArray(c.actions) ? c.actions : [];
    const actions = actsRaw.slice(0, 4).map((ae) => {
      const ao = ae && typeof ae === 'object' ? (ae as Record<string, unknown>) : {};
      return {
        id: uid(),
        key: oneOf(ao.key, VALID_ACTIONS, 'say'),
        detail: str(ao.detail, ''),
      };
    });

    if (actions.length === 0) {
      actions.push({ id: uid(), key: 'say', detail: 'Hello adventurer!' });
    }

    cards.push({
      id: uid(),
      when: { id: uid(), key: whenKey, detail: str(whenObj.detail, '') },
      conditions,
      actions,
      isOnce: Boolean(c.isOnce),
      isEnabled: true,
    });
  });
  return cards;
}

export function applyLogicMultiLevelToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const proj = store.currentProject;
  if (!proj) throw new Error('No active project open.');

  const modifyExisting = Boolean(options?.modifyExisting);
  const rawLevels = Array.isArray(raw.levels) ? raw.levels : [];
  if (rawLevels.length === 0 && !modifyExisting) {
    throw new Error('AI plan did not include any levels.');
  }

  const buildLevelFromPlan = (
    lv: Record<string, unknown>,
    idx: number,
    existingLevel?: GameLevel
  ): GameLevel => {
    const fallbackName = existingLevel?.name ?? `Level ${idx + 1}`;
    const name = str(lv.name, fallbackName);
    const biome = oneOf<BiomeId>(
      lv.biome,
      ['meadow', 'island', 'forest', 'snow', 'desert', 'cave', 'swamp', 'night'],
      existingLevel?.biome ?? 'forest'
    );
    const sky = oneOf<SkyPresetId>(
      lv.sky,
      ['sunny', 'golden', 'night', 'mist', 'storm', 'cave'],
      existingLevel?.sky ?? (biome === 'cave' ? 'cave' : 'sunny')
    );
    const weather = oneOf<WeatherKind>(
      lv.weather,
      ['none', 'fireflies', 'leaves', 'rain', 'snow'],
      existingLevel?.weather ?? 'none'
    );
    const completeCondition = oneOf<CompleteCondition>(
      lv.completeCondition,
      ['reachPortal', 'collectAll', 'defeatAll', 'talkToNPC', 'gatherBuddies'],
      existingLevel?.completeCondition ?? 'reachPortal'
    );

    const allowLevelSnow = biome === 'snow' || weather === 'snow';
    const blank = existingLevel ?? createBlankLevel(name, biome, 'openWorld');
    let terrain = ensureUpgradedTerrain(
      existingLevel?.terrain ?? createInitialTerrain()
    );
    if (!existingLevel) {
      terrain = {
        ...terrain,
        layers: allowLevelSnow
          ? terrain.layers
          : terrain.layers.map((v) => (v === 3 ? 0 : v)),
        mountainConfig: {
          ...(terrain.mountainConfig ?? createDefaultMountainConfig()),
          snowStartHeight: allowLevelSnow ? 10.6 : 28,
        },
        weathering: undefined,
      };
    }

    const tStyle = typeof lv.terrainStyle === 'string' ? lv.terrainStyle : '';
    if (tStyle === 'mountainSpiral') {
      terrain = stampMountainPeakOntoTerrain(terrain, {
        x: 0,
        z: 0,
        rx: 48,
        rz: 48,
        height: 16,
        falloff: 'smooth',
        allowSnow: allowLevelSnow,
      });
      const pts = buildSpiralPathPoints(0, 0, 48, 48, 2.0);
      const spiral: RoadSpline = {
        id: uid(),
        name: 'Mountain Spiral Path',
        points: pts,
        width: 3.2,
        recessDepth: 0.25,
        bankSlopeAngle: 0.5,
        edgeTransition: 0.45,
        borderScatter: 'wildflowers',
        borderDensity: 0.6,
        borderRandomness: 0.5,
      };
      terrain = applyRoadSplineToTerrain(terrain, spiral, true);
      terrain = { ...terrain, roads: [...(terrain.roads ?? []), spiral] };
    } else if (tStyle === 'crystalCave') {
      const cave = normalizeCaveGrotto(
        {
          id: uid(),
          name: 'Crystal Cavern',
          x: -24,
          z: 18,
          rotation: -0.3,
          scale: 1.35,
          crystalDensity: 1.3,
          crystalColor: '#38BDF8',
          hasSpring: true,
        },
        0
      );
      terrain = applyMountainCaveToTerrain({
        ...terrain,
        caves: [...(terrain.caves ?? []), cave],
      });
    }

    const startArr = Array.isArray(lv.startPoint) ? lv.startPoint : null;
    const portalArr = Array.isArray(lv.portalPoint) ? lv.portalPoint : null;
    const startPoint = startArr
      ? {
          x: num(startArr[0], 0.22, 0.08, 0.92),
          y: num(startArr[1], 0.78, 0.08, 0.92),
        }
      : existingLevel?.startPoint ?? { x: 0.22, y: 0.78 };
    const portalPoint = portalArr
      ? {
          x: num(portalArr[0], 0.78, 0.08, 0.92),
          y: num(portalArr[1], 0.24, 0.08, 0.92),
        }
      : existingLevel?.portalPoint ?? { x: 0.78, y: 0.24 };

    const entities: LevelEntity[] = existingLevel ? [...existingLevel.entities] : [];
    if (!entities.some((e) => e.kind === 'hero')) {
      entities.push(
        createEntity(
          'hero',
          str(raw.heroName, proj.heroName),
          startPoint.x,
          startPoint.y
        )
      );
    }

    const rawPlinths = Array.isArray(lv.savePlinths) ? lv.savePlinths : [];
    rawPlinths.slice(0, 4).forEach((spRaw, sIdx) => {
      if (!spRaw || typeof spRaw !== 'object') return;
      const sp = spRaw as Record<string, unknown>;
      const plinth = createEntity(
        'prop',
        str(sp.name, `Save Plinth ${sIdx + 1}`),
        num(sp.x, 0.3 + sIdx * 0.12, 0.1, 0.9),
        num(sp.y, 0.65 - sIdx * 0.1, 0.1, 0.9),
        { propPreset: 'savePlinth' }
      );
      entities.push(plinth);
    });

    const rawEntities = Array.isArray(lv.entities) ? lv.entities : [];
    rawEntities.slice(0, 24).forEach((eRaw, eIdx) => {
      if (!eRaw || typeof eRaw !== 'object') return;
      const eObj = eRaw as Record<string, unknown>;
      const kind = oneOf<EntityKind>(
        eObj.kind,
        ['npc', 'baddie', 'treasure', 'key', 'door', 'pickup', 'prop', 'scenery'],
        'npc'
      );
      const ent = createEntity(
        kind,
        str(eObj.name, `Entity ${eIdx + 1}`),
        num(eObj.x, 0.5, 0.08, 0.92),
        num(eObj.y, 0.5, 0.08, 0.92)
      );
      ent.isBoss = Boolean(eObj.isBoss);
      ent.isBuddy = Boolean(eObj.isBuddy);
      ent.health = Math.round(num(eObj.health, ent.isBoss ? 12 : 4, 1, 35));
      ent.speed = num(eObj.speed, kind === 'baddie' ? 3.8 : 2.5, 0.5, 10);
      ent.damage = Math.round(num(eObj.damage, 1, 0, 6));
      ent.dialogue = str(eObj.dialogue, '');
      ent.notes = str(eObj.notes, '');
      ent.loot = str(eObj.loot, '');
      if (typeof eObj.monsterPreset === 'string' && eObj.monsterPreset) {
        const mPreset = createDefaultMonsterBlueprint(eObj.monsterPreset);
        mPreset.name = ent.name;
        mPreset.isBoss = ent.isBoss;
        mPreset.role = kind === 'baddie' ? 'baddie' : ent.isBuddy ? 'buddy' : 'npc';
        mPreset.health = ent.health;
        mPreset.speed = ent.speed;
        ent.monsterConfig = mPreset;
      }
      ent.cards = sanitizeBehaviorCards(eObj.cards);
      entities.push(ent);
    });

    const objListRaw = Array.isArray(lv.objectives) ? lv.objectives : [];
    const objectives =
      objListRaw.length > 0
        ? [
            ...(existingLevel ? existingLevel.objectives : []),
            ...objListRaw.slice(0, 5).map((text) => ({
              id: uid(),
              text: str(text, 'Explore the level'),
              isOptional: false,
            })),
          ]
        : blank.objectives;

    return {
      ...blank,
      name,
      biome,
      sky,
      weather,
      vistaPreset: existingLevel
        ? existingLevel.vistaPreset
        : allowLevelSnow
          ? 'alpineValley'
          : 'mistyHills',
      completeCondition,
      heroIntroSpeech:
        typeof lv.heroIntroSpeech === 'string'
          ? lv.heroIntroSpeech
          : existingLevel?.heroIntroSpeech ?? '',
      startPoint,
      portalPoint,
      hasStart: true,
      hasPortal: true,
      objectives,
      entities,
      terrain,
      notes: `Generated by Contextual AI · Level ${idx + 1}`,
    };
  };

  let createdLevels: GameLevel[];
  if (modifyExisting) {
    createdLevels = [...proj.levels];
    rawLevels.slice(0, 5).forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const lv = entry as Record<string, unknown>;
      const lvName = typeof lv.name === 'string' ? lv.name.trim().toLowerCase() : '';
      const existingIdx = lvName
        ? createdLevels.findIndex((c) => c.name.toLowerCase() === lvName)
        : idx < createdLevels.length
          ? idx
          : -1;
      if (existingIdx >= 0) {
        createdLevels[existingIdx] = buildLevelFromPlan(
          lv,
          existingIdx,
          createdLevels[existingIdx]
        );
      } else {
        createdLevels.push(buildLevelFromPlan(lv, createdLevels.length));
      }
    });
  } else {
    createdLevels = rawLevels.slice(0, 5).map((entry, idx) => {
      const lv = (entry && typeof entry === 'object'
        ? entry
        : {}) as Record<string, unknown>;
      return buildLevelFromPlan(lv, idx);
    });
  }

  // Chain portals sequentially: Level 1 -> Level 2 -> ...
  for (let i = 0; i < createdLevels.length - 1; i++) {
    createdLevels[i].nextLevelID = createdLevels[i + 1].id;
  }

  const rawColors =
    raw.heroColors && typeof raw.heroColors === 'object'
      ? (raw.heroColors as Record<string, unknown>)
      : {};

  store.updateProject(
    modifyExisting ? 'AI modify multi-level adventure' : 'AI build multi-level adventure',
    (prev) => {
      let nextWm = modifyExisting
        ? prev.worldMap ?? ensureWorldMapForProject(prev)
        : createEmptyWorldMap();
      if (createdLevels[0]?.terrain) {
        nextWm = syncTerrainOntoProjectWorldMap(
          nextWm,
          createdLevels[0].id,
          createdLevels[0].name,
          createdLevels[0].terrain,
          !modifyExisting
        );
      }
      return {
        ...prev,
        worldMap: nextWm,
        name: str(raw.projectTitle, prev.name),
        heroName: str(raw.heroName, prev.heroName),
        heroColors: {
          tunic: hexColor(rawColors.tunic, prev.heroColors.tunic),
          cloak: hexColor(rawColors.cloak, prev.heroColors.cloak),
          hair: hexColor(rawColors.hair, prev.heroColors.hair),
          skin: hexColor(rawColors.skin, prev.heroColors.skin),
        },
        levels: createdLevels,
      };
    }
  );

  if (createdLevels[0]) {
    store.setSelectedLevelID(createdLevels[0].id);
    store.setWorldEditorScope(createdLevels[0].id);
  }

  return str(
    raw.summary,
    `${modifyExisting ? 'Updated' : 'Built'} ${createdLevels.length}-level linked adventure with portals, save plinths, NPCs & rules.`
  );
}

// ---------------------------------------------------------------------------
// 9. INTERFACE / HUD / CONTROLS / SPEECH BUBBLE APPLIER
// ---------------------------------------------------------------------------
export function applyInterfacePlanToStore(
  store: MakerStore,
  raw: Record<string, unknown>,
  options?: AiApplyOptions
): string {
  const proj = store.currentProject;
  if (!proj) throw new Error('No active project open.');

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const modifyExisting = Boolean(options?.modifyExisting);
  const rawWidgets = Array.isArray(raw.widgets) ? raw.widgets : [];

  const validKinds: WidgetKind[] = [
    'bar',
    'counter',
    'inventoryGrid',
    'minimap',
    'objectiveList',
    'dialogue',
    'pauseButton',
    'timer',
    'bossBar',
    'tutorial',
    'joystick',
    'actionButton',
  ];
  const validAnchors: WidgetAnchor[] = [
    'topLeading',
    'top',
    'topTrailing',
    'bottomLeading',
    'bottom',
    'bottomTrailing',
    'center',
  ];
  const validActions: ActionButtonBinding[] = [
    'jump',
    'attack',
    'interact',
    'magicBolt',
    'heal',
  ];
  const validTextures: HudSurfaceTexture[] = [
    'smooth',
    'parchment',
    'wood',
    'brushedMetal',
    'forgedIron',
    'stone',
    'leather',
    'holoGlass',
    'circuitTech',
    'arcadePlastic',
    'comicHalftone',
    'fabricCanvas',
  ];
  const validShapes: HudWidgetShape[] = [
    'circle',
    'rounded',
    'sharp',
    'chamfer',
    'hex',
    'diamond',
    'shield',
    'scroll',
    'arch',
    'slant',
    'cloud',
    'tornOrganic',
  ];
  const validBorderStyles: HudBorderStyle[] = [
    'solid',
    'double',
    'dashed',
    'etched',
    'ornate',
    'glowing',
    'none',
  ];
  const validButtonStyles: HudButtonStyle[] = [
    'flat',
    'arcadeDome',
    'gamepad3d',
    'woodCarved',
    'sciFiHolokey',
    'waxSeal',
    'comicPop',
    'bevel3d',
  ];
  const validJoystickStyles: HudJoystickStyle[] = [
    'modern',
    '3dThumbstick',
    'metalMachined',
    'woodenLever',
    'arcadeBall',
    'sciFiHolo',
    'stoneRune',
  ];
  const validBarStyles: HudBarStyle[] = [
    'smooth',
    'segmented',
    'beveled',
    'neon',
    'ornate',
  ];
  const validFonts: ChatFontId[] = [
    'sans',
    'display',
    'serif',
    'cartoon',
    'comic',
    'handwritten',
    'pixel',
    'mono',
    'cinzel',
    'gothic',
    'orbitron',
    'arcade',
    'garamond',
    'tactical',
  ];
  const validBubbleShapes: ChatBubbleShape[] = [
    'rounded',
    'pill',
    'comic',
    'sharp',
    'thought',
    'shout',
    'scroll',
    'graphicNovel',
    'glass3d',
    'parchmentTorn',
    'sciFiHolo',
    'woodenPlaque',
  ];
  const validTails: ChatBubbleTailStyle[] = ['pointer', 'curved', 'dots', 'none'];
  const validShadows: ChatBubbleShadow[] = ['none', 'soft', 'hard', 'glow'];
  const validPanelThemes: ChatPanelThemeId[] = [
    'classic',
    'parchment',
    'retro',
    'light',
    'sciFi',
    'comic',
    'wood',
  ];
  const validPresetIds: HudThemePresetId[] = [
    'medievalParchment',
    'sciFiHolo',
    'arcadeCabinet',
    'consoleGamepad',
    'comicGraphic',
    'ancientStone',
    'steampunkBrass',
    'ghostMinimal',
  ];

  const matchedPresetId =
    typeof raw.presetId === 'string' &&
    (validPresetIds as string[]).includes(raw.presetId)
      ? (raw.presetId as HudThemePresetId)
      : undefined;
  const matchedPreset = matchedPresetId
    ? HUD_THEME_PRESETS.find((p) => p.id === matchedPresetId)
    : undefined;

  const defaultFont =
    typeof raw.defaultFontFamily === 'string' &&
    (validFonts as string[]).includes(raw.defaultFontFamily)
      ? (raw.defaultFontFamily as ChatFontId)
      : typeof raw.fontFamily === 'string' && (validFonts as string[]).includes(raw.fontFamily)
      ? (raw.fontFamily as ChatFontId)
      : matchedPreset?.fontFamily;

  const defaultTexture =
    typeof raw.defaultTexture === 'string' &&
    (validTextures as string[]).includes(raw.defaultTexture)
      ? (raw.defaultTexture as HudSurfaceTexture)
      : typeof raw.surfaceTexture === 'string' &&
        (validTextures as string[]).includes(raw.surfaceTexture)
      ? (raw.surfaceTexture as HudSurfaceTexture)
      : matchedPreset?.surfaceTexture;

  const defaultOpacity =
    typeof raw.defaultOpacity === 'number' && Number.isFinite(raw.defaultOpacity)
      ? clamp(raw.defaultOpacity, 0.08, 1)
      : typeof raw.opacity === 'number' && Number.isFinite(raw.opacity)
      ? clamp(raw.opacity, 0.08, 1)
      : matchedPreset?.opacity;

  const topBgHex =
    typeof raw.bgHex === 'string' ? hexColor(raw.bgHex, matchedPreset?.bgHex ?? '#121822') : matchedPreset?.bgHex;
  const topBorderHex =
    typeof raw.borderHex === 'string'
      ? hexColor(raw.borderHex, matchedPreset?.borderHex ?? '#94A3B8')
      : matchedPreset?.borderHex;
  const topTextHex =
    typeof raw.textHex === 'string'
      ? hexColor(raw.textHex, matchedPreset?.textHex ?? '#FFFFFF')
      : matchedPreset?.textHex;
  const topGlowHex =
    typeof raw.glowHex === 'string'
      ? hexColor(raw.glowHex, matchedPreset?.glowHex ?? '#38BDF8')
      : matchedPreset?.glowHex;
  const topPanelShape =
    typeof raw.panelShape === 'string' && (validShapes as string[]).includes(raw.panelShape)
      ? (raw.panelShape as HudWidgetShape)
      : typeof raw.shape === 'string' && (validShapes as string[]).includes(raw.shape)
      ? (raw.shape as HudWidgetShape)
      : matchedPreset?.panelShape;
  const topButtonShape =
    typeof raw.buttonShape === 'string' && (validShapes as string[]).includes(raw.buttonShape)
      ? (raw.buttonShape as HudWidgetShape)
      : matchedPreset?.buttonShape;
  const topJoystickShape =
    typeof raw.joystickShape === 'string' && (validShapes as string[]).includes(raw.joystickShape)
      ? (raw.joystickShape as HudWidgetShape)
      : matchedPreset?.joystickShape;
  const topBorderStyle =
    typeof raw.borderStyle === 'string' &&
    (validBorderStyles as string[]).includes(raw.borderStyle)
      ? (raw.borderStyle as HudBorderStyle)
      : matchedPreset?.borderStyle;
  const topBorderWidth =
    typeof raw.borderWidth === 'number' && Number.isFinite(raw.borderWidth)
      ? clamp(raw.borderWidth, 0, 6)
      : matchedPreset?.borderWidth;
  const topCornerRadius =
    typeof raw.cornerRadius === 'number' && Number.isFinite(raw.cornerRadius)
      ? Math.round(clamp(raw.cornerRadius, 0, 48))
      : matchedPreset?.cornerRadius;
  const topEdgeWear =
    typeof raw.edgeWear === 'number' && Number.isFinite(raw.edgeWear)
      ? clamp(raw.edgeWear, 0, 1)
      : matchedPreset?.edgeWear;
  const topBurnedEdges =
    typeof raw.burnedEdges === 'number' && Number.isFinite(raw.burnedEdges)
      ? clamp(raw.burnedEdges, 0, 1)
      : matchedPreset?.burnedEdges;
  const topPaperTears =
    typeof raw.paperTears === 'number' && Number.isFinite(raw.paperTears)
      ? clamp(raw.paperTears, 0, 1)
      : matchedPreset?.paperTears;
  const topOrganicWobble =
    typeof raw.organicWobble === 'number' && Number.isFinite(raw.organicWobble)
      ? clamp(raw.organicWobble, 0, 1)
      : matchedPreset?.organicWobble;
  const topGlowIntensity =
    typeof raw.glowIntensity === 'number' && Number.isFinite(raw.glowIntensity)
      ? clamp(raw.glowIntensity, 0, 1)
      : matchedPreset?.glowIntensity;
  const topShadowDepth =
    typeof raw.shadowDepth === 'number' && Number.isFinite(raw.shadowDepth)
      ? clamp(raw.shadowDepth, 0, 1)
      : matchedPreset?.shadowDepth;
  const topButtonStyle =
    typeof raw.buttonStyle === 'string' &&
    (validButtonStyles as string[]).includes(raw.buttonStyle)
      ? (raw.buttonStyle as HudButtonStyle)
      : matchedPreset?.buttonStyle;
  const topJoystickStyle =
    typeof raw.joystickStyle === 'string' &&
    (validJoystickStyles as string[]).includes(raw.joystickStyle)
      ? (raw.joystickStyle as HudJoystickStyle)
      : matchedPreset?.joystickStyle;
  const topBarStyle =
    typeof raw.barStyle === 'string' && (validBarStyles as string[]).includes(raw.barStyle)
      ? (raw.barStyle as HudBarStyle)
      : matchedPreset?.barStyle;

  const hasTopLevelThemeOverrides = Boolean(
    matchedPreset ||
      defaultFont ||
      defaultTexture ||
      defaultOpacity !== undefined ||
      topBgHex ||
      topBorderHex ||
      topTextHex ||
      topPanelShape ||
      topButtonShape ||
      topJoystickShape ||
      topBorderStyle ||
      topEdgeWear !== undefined ||
      topBurnedEdges !== undefined ||
      topPaperTears !== undefined ||
      topButtonStyle ||
      topJoystickStyle ||
      topBarStyle
  );

  const applyTopLevelThemeToExistingWidgets = (widgets: HUDWidget[]): HUDWidget[] => {
    const baseStyled = matchedPreset ? applyHudThemeToWidgets(widgets, matchedPreset) : [...widgets];
    return baseStyled.map((ew) => {
      const isBtn = ew.kind === 'actionButton' || ew.kind === 'pauseButton';
      const isStick = ew.kind === 'joystick';
      const isBar = ew.kind === 'bar' || ew.kind === 'bossBar';
      return {
        ...ew,
        shape:
          (isBtn ? topButtonShape : isStick ? topJoystickShape : topPanelShape) ?? ew.shape,
        surfaceTexture: defaultTexture ?? ew.surfaceTexture,
        bgHex: topBgHex ?? ew.bgHex,
        borderHex: topBorderHex ?? ew.borderHex,
        textHex: topTextHex ?? ew.textHex,
        glowHex: topGlowHex ?? ew.glowHex,
        borderStyle: topBorderStyle ?? ew.borderStyle,
        borderWidth: topBorderWidth ?? ew.borderWidth,
        cornerRadius: topCornerRadius ?? ew.cornerRadius,
        edgeWear: topEdgeWear ?? ew.edgeWear,
        burnedEdges: topBurnedEdges ?? ew.burnedEdges,
        paperTears: isBtn || isStick ? 0 : topPaperTears ?? ew.paperTears,
        organicWobble: topOrganicWobble ?? ew.organicWobble,
        glowIntensity: topGlowIntensity ?? ew.glowIntensity,
        shadowDepth: topShadowDepth ?? ew.shadowDepth,
        opacity: defaultOpacity ?? ew.opacity,
        fontFamily: defaultFont ?? ew.fontFamily,
        buttonStyle: isBtn ? topButtonStyle ?? ew.buttonStyle : ew.buttonStyle,
        joystickStyle: isStick ? topJoystickStyle ?? ew.joystickStyle : ew.joystickStyle,
        barStyle: isBar ? topBarStyle ?? ew.barStyle : ew.barStyle,
      };
    });
  };

  const nextWidgets: HUDWidget[] = rawWidgets.slice(0, 14).map((entry) => {
    const w = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const kind = oneOf(w.kind, validKinds, 'bar');
    const anchor = oneOf(w.anchor, validAnchors, 'topLeading');
    const binding = str(w.binding, kind === 'joystick' || kind === 'actionButton' ? '' : 'health');
    const fillHex = hexColor(w.fillHex, matchedPreset?.fillHex ?? '#20B46A');
    const label = str(w.label, kind === 'joystick' ? 'Move' : 'Health');
    const base = makeWidget(kind, anchor, binding, fillHex, label);

    const isBtn = kind === 'actionButton' || kind === 'pauseButton';
    const isStick = kind === 'joystick';
    const isBar = kind === 'bar' || kind === 'bossBar';

    return {
      ...base,
      actionId:
        kind === 'actionButton'
          ? oneOf(w.actionId, validActions, base.actionId ?? 'jump')
          : base.actionId,
      offsetX:
        typeof w.offsetX === 'number' && Number.isFinite(w.offsetX)
          ? Math.round(clamp(w.offsetX, -280, 280))
          : base.offsetX,
      offsetY:
        typeof w.offsetY === 'number' && Number.isFinite(w.offsetY)
          ? Math.round(clamp(w.offsetY, -200, 200))
          : base.offsetY,
      width:
        typeof w.width === 'number' && Number.isFinite(w.width)
          ? Math.round(clamp(w.width, 28, 420))
          : base.width,
      height:
        typeof w.height === 'number' && Number.isFinite(w.height)
          ? Math.round(clamp(w.height, 16, 240))
          : base.height,
      shape:
        typeof w.shape === 'string' && (validShapes as string[]).includes(w.shape)
          ? (w.shape as HudWidgetShape)
          : (isBtn ? topButtonShape : isStick ? topJoystickShape : topPanelShape) ?? base.shape,
      surfaceTexture:
        typeof w.surfaceTexture === 'string' &&
        (validTextures as string[]).includes(w.surfaceTexture)
          ? (w.surfaceTexture as HudSurfaceTexture)
          : defaultTexture,
      bgHex: typeof w.bgHex === 'string' ? hexColor(w.bgHex, topBgHex ?? '#121822') : topBgHex,
      borderHex:
        typeof w.borderHex === 'string'
          ? hexColor(w.borderHex, topBorderHex ?? '#94A3B8')
          : topBorderHex,
      textHex:
        typeof w.textHex === 'string'
          ? hexColor(w.textHex, topTextHex ?? '#FFFFFF')
          : topTextHex,
      glowHex:
        typeof w.glowHex === 'string'
          ? hexColor(w.glowHex, topGlowHex ?? fillHex)
          : topGlowHex,
      knobColorHex:
        typeof w.knobColorHex === 'string'
          ? hexColor(w.knobColorHex, '#FFFFFF')
          : isStick
          ? matchedPreset?.knobColorHex ?? base.knobColorHex
          : undefined,
      borderStyle:
        typeof w.borderStyle === 'string' &&
        (validBorderStyles as string[]).includes(w.borderStyle)
          ? (w.borderStyle as HudBorderStyle)
          : topBorderStyle,
      borderWidth:
        typeof w.borderWidth === 'number' && Number.isFinite(w.borderWidth)
          ? clamp(w.borderWidth, 0, 6)
          : topBorderWidth,
      cornerRadius:
        typeof w.cornerRadius === 'number' && Number.isFinite(w.cornerRadius)
          ? Math.round(clamp(w.cornerRadius, 0, 48))
          : topCornerRadius,
      edgeWear:
        typeof w.edgeWear === 'number' && Number.isFinite(w.edgeWear)
          ? clamp(w.edgeWear, 0, 1)
          : topEdgeWear,
      burnedEdges:
        typeof w.burnedEdges === 'number' && Number.isFinite(w.burnedEdges)
          ? clamp(w.burnedEdges, 0, 1)
          : topBurnedEdges,
      paperTears:
        typeof w.paperTears === 'number' && Number.isFinite(w.paperTears)
          ? clamp(w.paperTears, 0, 1)
          : isBtn || isStick
          ? 0
          : topPaperTears,
      organicWobble:
        typeof w.organicWobble === 'number' && Number.isFinite(w.organicWobble)
          ? clamp(w.organicWobble, 0, 1)
          : topOrganicWobble,
      glowIntensity:
        typeof w.glowIntensity === 'number' && Number.isFinite(w.glowIntensity)
          ? clamp(w.glowIntensity, 0, 1)
          : topGlowIntensity,
      shadowDepth:
        typeof w.shadowDepth === 'number' && Number.isFinite(w.shadowDepth)
          ? clamp(w.shadowDepth, 0, 1)
          : topShadowDepth,
      rotationDeg:
        typeof w.rotationDeg === 'number' && Number.isFinite(w.rotationDeg)
          ? Math.round(clamp(w.rotationDeg, -25, 25))
          : undefined,
      opacity:
        typeof w.opacity === 'number' && Number.isFinite(w.opacity)
          ? clamp(w.opacity, 0.08, 1)
          : defaultOpacity ?? base.opacity,
      fontFamily:
        typeof w.fontFamily === 'string' && (validFonts as string[]).includes(w.fontFamily)
          ? (w.fontFamily as ChatFontId)
          : defaultFont,
      uppercase: typeof w.uppercase === 'boolean' ? w.uppercase : matchedPreset?.uppercase,
      textGlow: typeof w.textGlow === 'boolean' ? w.textGlow : matchedPreset?.textGlow,
      buttonStyle:
        isBtn &&
        typeof w.buttonStyle === 'string' &&
        (validButtonStyles as string[]).includes(w.buttonStyle)
          ? (w.buttonStyle as HudButtonStyle)
          : isBtn
          ? topButtonStyle
          : undefined,
      joystickStyle:
        isStick &&
        typeof w.joystickStyle === 'string' &&
        (validJoystickStyles as string[]).includes(w.joystickStyle)
          ? (w.joystickStyle as HudJoystickStyle)
          : isStick
          ? topJoystickStyle
          : undefined,
      knobSizePct:
        isStick && typeof w.knobSizePct === 'number' && Number.isFinite(w.knobSizePct)
          ? Math.round(clamp(w.knobSizePct, 25, 65))
          : undefined,
      barStyle:
        isBar &&
        typeof w.barStyle === 'string' &&
        (validBarStyles as string[]).includes(w.barStyle)
          ? (w.barStyle as HudBarStyle)
          : isBar
          ? topBarStyle
          : undefined,
    };
  });

  // Parse optional AI speech bubble styling
  const rawBubble =
    raw.chatBubbleStyle && typeof raw.chatBubbleStyle === 'object'
      ? (raw.chatBubbleStyle as Record<string, unknown>)
      : null;
  const bubblePatch: Partial<ChatBubbleStyle> | null = rawBubble
    ? {
        ...(typeof rawBubble.shape === 'string' &&
        (validBubbleShapes as string[]).includes(rawBubble.shape)
          ? { shape: rawBubble.shape as ChatBubbleShape }
          : {}),
        ...(typeof rawBubble.tailStyle === 'string' &&
        (validTails as string[]).includes(rawBubble.tailStyle)
          ? { tailStyle: rawBubble.tailStyle as ChatBubbleTailStyle }
          : {}),
        ...(typeof rawBubble.bgColor === 'string'
          ? { bgColor: hexColor(rawBubble.bgColor, '#FFFDF7') }
          : {}),
        ...(typeof rawBubble.textColor === 'string'
          ? { textColor: hexColor(rawBubble.textColor, '#1E2430') }
          : {}),
        ...(typeof rawBubble.borderColor === 'string'
          ? { borderColor: hexColor(rawBubble.borderColor, '#6B3E1B') }
          : {}),
        ...(typeof rawBubble.speakerColor === 'string'
          ? { speakerColor: hexColor(rawBubble.speakerColor, '#7C5CFF') }
          : {}),
        ...(typeof rawBubble.opacity === 'number' && Number.isFinite(rawBubble.opacity)
          ? { opacity: clamp(rawBubble.opacity, 0.1, 1) }
          : {}),
        ...(typeof rawBubble.borderWidth === 'number' && Number.isFinite(rawBubble.borderWidth)
          ? { borderWidth: clamp(rawBubble.borderWidth, 0, 6) }
          : {}),
        ...(typeof rawBubble.borderRadius === 'number' && Number.isFinite(rawBubble.borderRadius)
          ? { borderRadius: Math.round(clamp(rawBubble.borderRadius, 0, 32)) }
          : {}),
        ...(typeof rawBubble.shadowStyle === 'string' &&
        (validShadows as string[]).includes(rawBubble.shadowStyle)
          ? { shadowStyle: rawBubble.shadowStyle as ChatBubbleShadow }
          : {}),
        ...(typeof rawBubble.fontFamily === 'string' &&
        (validFonts as string[]).includes(rawBubble.fontFamily)
          ? { fontFamily: rawBubble.fontFamily as ChatFontId }
          : {}),
        ...(typeof rawBubble.surfaceTexture === 'string' &&
        (validTextures as string[]).includes(rawBubble.surfaceTexture)
          ? { surfaceTexture: rawBubble.surfaceTexture as HudSurfaceTexture }
          : {}),
        ...(typeof rawBubble.edgeWear === 'number' && Number.isFinite(rawBubble.edgeWear)
          ? { edgeWear: clamp(rawBubble.edgeWear, 0, 1) }
          : {}),
        ...(typeof rawBubble.burnedEdges === 'number' && Number.isFinite(rawBubble.burnedEdges)
          ? { burnedEdges: clamp(rawBubble.burnedEdges, 0, 1) }
          : {}),
        ...(typeof rawBubble.paperTears === 'number' && Number.isFinite(rawBubble.paperTears)
          ? { paperTears: clamp(rawBubble.paperTears, 0, 1) }
          : {}),
        ...(typeof rawBubble.depth3d === 'number' && Number.isFinite(rawBubble.depth3d)
          ? { depth3d: clamp(rawBubble.depth3d, 0, 1) }
          : {}),
        ...(typeof rawBubble.glowColor === 'string'
          ? { glowColor: hexColor(rawBubble.glowColor, '#22D3EE') }
          : {}),
        ...(typeof rawBubble.rotationDeg === 'number' && Number.isFinite(rawBubble.rotationDeg)
          ? { rotationDeg: clamp(rawBubble.rotationDeg, -8, 8) }
          : {}),
      }
    : matchedPreset?.chatBubbleStyle ?? null;

  // Parse optional AI bottom chat panel styling
  const rawPanel =
    raw.chatPanelSettings && typeof raw.chatPanelSettings === 'object'
      ? (raw.chatPanelSettings as Record<string, unknown>)
      : null;

  if (
    nextWidgets.length === 0 &&
    !hasTopLevelThemeOverrides &&
    !bubblePatch &&
    !rawPanel &&
    !modifyExisting
  ) {
    return 'No interface changes supplied.';
  }

  store.updateProject(
    modifyExisting ? 'AI restyle interface & controls' : 'AI build custom interface & controls',
    (prev) => {
      let mergedWidgets: HUDWidget[];
      if (nextWidgets.length === 0) {
        mergedWidgets = applyTopLevelThemeToExistingWidgets(prev.hud.widgets);
      } else if (modifyExisting || nextWidgets.length < 4) {
        mergedWidgets = applyTopLevelThemeToExistingWidgets(prev.hud.widgets);
        nextWidgets.forEach((nw) => {
          const idx = mergedWidgets.findIndex(
            (ew) =>
              ew.kind === nw.kind &&
              (nw.kind === 'actionButton'
                ? ew.actionId === nw.actionId
                : ew.binding === nw.binding)
          );
          if (idx >= 0) {
            mergedWidgets[idx] = { ...mergedWidgets[idx], ...nw, id: mergedWidgets[idx].id };
          } else {
            mergedWidgets.push(nw);
          }
        });
      } else {
        mergedWidgets = nextWidgets;
      }

      const prevChat = resolveChatDisplaySettings(prev.chatSettings);
      const nextChatSettings = {
        ...prevChat,
        ...(matchedPreset?.chatPanelSettings ?? {}),
        ...(rawPanel
          ? {
              ...(rawPanel.displayMode === 'bubbles' || rawPanel.displayMode === 'bottomPanel'
                ? { displayMode: rawPanel.displayMode as ChatDisplayMode }
                : {}),
              ...(typeof rawPanel.panelTheme === 'string' &&
              (validPanelThemes as string[]).includes(rawPanel.panelTheme)
                ? { panelTheme: rawPanel.panelTheme as ChatPanelThemeId }
                : {}),
              ...(typeof rawPanel.panelBgColor === 'string'
                ? { panelBgColor: hexColor(rawPanel.panelBgColor, prevChat.panelBgColor) }
                : {}),
              ...(typeof rawPanel.panelBorderColor === 'string'
                ? { panelBorderColor: hexColor(rawPanel.panelBorderColor, prevChat.panelBorderColor) }
                : {}),
              ...(typeof rawPanel.panelTextColor === 'string'
                ? { panelTextColor: hexColor(rawPanel.panelTextColor, prevChat.panelTextColor) }
                : {}),
              ...(typeof rawPanel.panelOpacity === 'number' && Number.isFinite(rawPanel.panelOpacity)
                ? { panelOpacity: clamp(rawPanel.panelOpacity, 0.15, 1) }
                : {}),
              ...(typeof rawPanel.panelTexture === 'string' &&
              (validTextures as string[]).includes(rawPanel.panelTexture)
                ? { panelTexture: rawPanel.panelTexture as HudSurfaceTexture }
                : {}),
              ...(typeof rawPanel.panelShape === 'string' &&
              (validShapes as string[]).includes(rawPanel.panelShape)
                ? { panelShape: rawPanel.panelShape as HudWidgetShape }
                : {}),
              ...(typeof rawPanel.panelEdgeWear === 'number' && Number.isFinite(rawPanel.panelEdgeWear)
                ? { panelEdgeWear: clamp(rawPanel.panelEdgeWear, 0, 1) }
                : {}),
              ...(typeof rawPanel.panelBurnedEdges === 'number' &&
              Number.isFinite(rawPanel.panelBurnedEdges)
                ? { panelBurnedEdges: clamp(rawPanel.panelBurnedEdges, 0, 1) }
                : {}),
              ...(typeof rawPanel.panelPaperTears === 'number' &&
              Number.isFinite(rawPanel.panelPaperTears)
                ? { panelPaperTears: clamp(rawPanel.panelPaperTears, 0, 1) }
                : {}),
              ...(typeof rawPanel.panelFontFamily === 'string' &&
              (validFonts as string[]).includes(rawPanel.panelFontFamily)
                ? { panelFontFamily: rawPanel.panelFontFamily as ChatFontId }
                : {}),
            }
          : {}),
      };

      const nextHeroBubble = bubblePatch
        ? {
            ...resolveChatBubbleStyle(prev.heroChatBubble, 'hero'),
            ...bubblePatch,
          }
        : prev.heroChatBubble;

      const nextLevels = bubblePatch
        ? prev.levels.map((lvl) => ({
            ...lvl,
            entities: lvl.entities.map((ent) =>
              ent.kind === 'npc' || ent.kind === 'sign' || ent.kind === 'baddie'
                ? {
                    ...ent,
                    chatBubble: {
                      ...resolveChatBubbleStyle(ent.chatBubble, ent.kind),
                      ...bubblePatch,
                    },
                  }
                : ent
            ),
          }))
        : prev.levels;

      return {
        ...prev,
        hud: {
          ...prev.hud,
          themeName: str(raw.themeName, matchedPreset?.name ?? prev.hud.themeName),
          presetId: matchedPresetId ?? prev.hud.presetId,
          defaultFontFamily: defaultFont ?? prev.hud.defaultFontFamily,
          defaultTexture: defaultTexture ?? prev.hud.defaultTexture,
          defaultOpacity: defaultOpacity ?? prev.hud.defaultOpacity,
          widgets: mergedWidgets,
        },
        heroChatBubble: nextHeroBubble,
        chatSettings: nextChatSettings,
        levels: nextLevels,
        storybook: {
          enabled:
            typeof raw.storybookEnabled === 'boolean'
              ? raw.storybookEnabled
              : Boolean(prev.storybook?.enabled),
          theme: oneOf<StorybookThemeId>(
            raw.storybookTheme,
            ['woodland', 'goldenMeadow', 'moonlitFable'],
            prev.storybook?.theme ?? 'woodland'
          ),
        },
      };
    }
  );

  return str(
    raw.summary,
    `${modifyExisting ? 'Restyled' : 'Built'} custom "${str(
      raw.themeName,
      matchedPreset?.name ?? 'Custom'
    )}" interface with ${nextWidgets.length || proj.hud.widgets.length} elements & matching dialogue.`
  );
}
