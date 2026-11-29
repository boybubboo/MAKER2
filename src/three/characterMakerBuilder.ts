import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type {
  CharacterAddonConfig,
  CharacterBeakStyle,
  CharacterBellyPatchShape,
  CharacterBodyPartKey,
  CharacterBrowRidgeSculptConfig,
  CharacterBrowRidgeSideConfig,
  CharacterEarStyle,
  CharacterEyebrowExpression,
  CharacterEyebrowSculptConfig,
  CharacterEyebrowSideConfig,
  CharacterEyeSculptConfig,
  CharacterEyeSideConfig,
  CharacterFacialHairConfig,
  CharacterHairDetailStyle,
  CharacterHairLayoutMode,
  CharacterHairSculptConfig,
  CharacterHairSideConfig,
  CharacterHairStyle,
  CharacterHeadSegmentProfile,
  CharacterLimbProfile,
  CharacterMakerDoc,
  CharacterMaterialFinish,
  CharacterMouthSculptConfig,
  CharacterMouthSideConfig,
  CharacterMouthStyle,
  CharacterMuzzleConfig,
  CharacterMuzzlePresetId,
  CharacterNoseStyle,
  CharacterNostrilStyle,
  CharacterPresetId,
  CharacterSpikesConfig,
  CharacterSurfaceCoatConfig,
  CharacterTeethStyle,
  CustomRigSettings,
} from '../types/maker';
import { getSavedCharacterSpeciesDefault } from '../utils/defaultCharacterPresets';
import { evaluateFurDensityMultiplierAt } from './furDensityPainter';
import {
  buildFacialHairGroup,
  resolveFacialHairConfig,
} from './facialHairBuilder';
import { applyMonsterSculptData } from './creatureSculptEngine';
import {
  polygonizeSdfToGeometry,
  SdfFieldEvaluator,
  type SdfPrimitive,
} from './sdfMarchingCubes';

export type CharacterPresetCategory = 'humans' | 'animals' | 'creatures';

export interface CharacterPresetInfo {
  id: CharacterPresetId;
  name: string;
  subtitle: string;
  accentHex: string;
  group: 'storybook' | 'hero';
  category: CharacterPresetCategory;
  build: () => CharacterMakerDoc;
}

export interface CharacterSegmentGuide {
  partKey: CharacterBodyPartKey;
  boneIndex: number;
  rings: {
    center: [number, number, number];
    axis: [number, number, number];
    rx: number;
    rz: number;
  }[];
  spine?: [[number, number, number], [number, number, number]];
}

export interface BuiltCharacterAsset {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
  bonesByName: Record<string, THREE.Bone>;
  eyelids: {
    node: THREE.Object3D;
    role: 'top' | 'bottom';
    minOpenRad: number;
    maxCloseRad: number;
    restClosedFrac: number;
  }[];
  partAnchors: { key: string; worldPos: THREE.Vector3 }[];
  vertexCount: number;
  triangleCount: number;
  partWeights?: Uint8Array;
  seamZones?: Int16Array;
  seamGaps?: Float32Array;
  segmentGuides?: CharacterSegmentGuide[];
}

export const MUZZLE_PRESET_OPTIONS: { id: CharacterMuzzlePresetId; label: string }[] = [
  { id: 'none', label: 'No Muzzle' },
  { id: 'bunnySplit', label: 'Bunny Split' },
  { id: 'squirrelPuff', label: 'Squirrel Puff' },
  { id: 'catWhiskerPad', label: 'Cat Whisker Pad' },
  { id: 'foxTaper', label: 'Fox Tapered' },
  { id: 'dogSnout', label: 'Dog Snout' },
  { id: 'horseMuzzle', label: 'Horse Muzzle' },
  { id: 'bearBroad', label: 'Bear Broad' },
  { id: 'lizardSnout', label: 'Gecko / Lizard' },
];

export const BEAK_PRESET_OPTIONS: { id: CharacterBeakStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'songbird', label: 'Bird / Tweety' },
  { id: 'duck', label: 'Duck Bill' },
  { id: 'owl', label: 'Owl Hook' },
  { id: 'eagleHawk', label: 'Eagle / Hawk' },
  { id: 'storkCrane', label: 'Stork / Crane' },
  { id: 'pelican', label: 'Pelican Pouch' },
];

export function getBeakPresetDefaults(style: CharacterBeakStyle): {
  beakLength: number;
  beakWidth: number;
  beakHeight: number;
  beakPosY: number;
  beakPitchDeg: number;
  beakRootThickness: number;
  beakMidThickness: number;
  beakTipThickness: number;
  beakHook: number;
  beakJoinFlatness: number;
  beakOpen: number;
  beakOpenAtBase: boolean;
  beakColor: string;
  beakLowerColor: string;
} {
  switch (style) {
    case 'duck':
      return {
        beakLength: 0.115,
        beakWidth: 0.088,
        beakHeight: 0.04,
        beakPosY: 0,
        beakPitchDeg: 0,
        beakRootThickness: 1.0,
        beakMidThickness: 0.92,
        beakTipThickness: 0.88,
        beakHook: -0.1,
        beakJoinFlatness: 0.92,
        beakOpen: 0.08,
        beakOpenAtBase: true,
        beakColor: '#FB923C',
        beakLowerColor: '#EA580C',
      };
    case 'owl':
      return {
        beakLength: 0.062,
        beakWidth: 0.048,
        beakHeight: 0.056,
        beakPosY: 0.002,
        beakPitchDeg: 0,
        beakRootThickness: 1.12,
        beakMidThickness: 1.02,
        beakTipThickness: 0.85,
        beakHook: 0.65,
        beakJoinFlatness: 0.9,
        beakOpen: 0.0,
        beakOpenAtBase: true,
        beakColor: '#F59E0B',
        beakLowerColor: '#B45309',
      };
    case 'eagleHawk':
      return {
        beakLength: 0.11,
        beakWidth: 0.056,
        beakHeight: 0.072,
        beakPosY: 0,
        beakPitchDeg: 0,
        beakRootThickness: 1.15,
        beakMidThickness: 1.04,
        beakTipThickness: 0.82,
        beakHook: 0.92,
        beakJoinFlatness: 0.92,
        beakOpen: 0.0,
        beakOpenAtBase: true,
        beakColor: '#FBBF24',
        beakLowerColor: '#D97706',
      };
    case 'storkCrane':
      return {
        beakLength: 0.24,
        beakWidth: 0.044,
        beakHeight: 0.042,
        beakPosY: 0,
        beakPitchDeg: 0,
        beakRootThickness: 1.05,
        beakMidThickness: 0.95,
        beakTipThickness: 0.8,
        beakHook: 0.04,
        beakJoinFlatness: 0.95,
        beakOpen: 0.0,
        beakOpenAtBase: true,
        beakColor: '#EF4444',
        beakLowerColor: '#DC2626',
      };
    case 'pelican':
      return {
        beakLength: 0.25,
        beakWidth: 0.068,
        beakHeight: 0.086,
        beakPosY: -0.004,
        beakPitchDeg: 0,
        beakRootThickness: 1.05,
        beakMidThickness: 1.02,
        beakTipThickness: 0.9,
        beakHook: 0.28,
        beakJoinFlatness: 0.88,
        beakOpen: 0.04,
        beakOpenAtBase: true,
        beakColor: '#F59E0B',
        beakLowerColor: '#FDE68A',
      };
    case 'songbird':
    default:
      return {
        beakLength: 0.105,
        beakWidth: 0.132,
        beakHeight: 0.108,
        beakPosY: 0.004,
        beakPitchDeg: 0,
        beakRootThickness: 1.08,
        beakMidThickness: 1.0,
        beakTipThickness: 0.92,
        beakHook: 0.34,
        beakJoinFlatness: 0.9,
        beakOpen: 0.32,
        beakOpenAtBase: true,
        beakColor: '#F5A623',
        beakLowerColor: '#E08E1B',
      };
  }
}

export function createMuzzlePreset(
  preset: CharacterMuzzlePresetId,
  color = '#F6CFAF'
): CharacterMuzzleConfig {
  switch (preset) {
    case 'bunnySplit':
      return {
        preset,
        length: 0.072,
        yOffset: -0.022,
        tiltDeg: 4,
        splitCleft: 0.85,
        segments: [
          { rx: 0.092, ry: 0.074 },
          { rx: 0.086, ry: 0.070 },
          { rx: 0.078, ry: 0.064 },
          { rx: 0.072, ry: 0.058 },
          { rx: 0.056, ry: 0.046 },
        ],
        color,
      };
    case 'squirrelPuff':
      return {
        preset,
        length: 0.068,
        yOffset: -0.02,
        tiltDeg: 2,
        splitCleft: 0.78,
        segments: [
          { rx: 0.095, ry: 0.075 },
          { rx: 0.088, ry: 0.070 },
          { rx: 0.076, ry: 0.060 },
          { rx: 0.064, ry: 0.050 },
          { rx: 0.048, ry: 0.040 },
        ],
        color,
      };
    case 'catWhiskerPad':
      return {
        preset,
        length: 0.064,
        yOffset: -0.024,
        tiltDeg: 3,
        splitCleft: 0.72,
        segments: [
          { rx: 0.088, ry: 0.068 },
          { rx: 0.082, ry: 0.062 },
          { rx: 0.074, ry: 0.056 },
          { rx: 0.066, ry: 0.048 },
          { rx: 0.050, ry: 0.038 },
        ],
        color,
      };
    case 'foxTaper':
      return {
        preset,
        length: 0.145,
        yOffset: -0.024,
        tiltDeg: 7,
        splitCleft: 0,
        segments: [
          { rx: 0.094, ry: 0.082 },
          { rx: 0.074, ry: 0.064 },
          { rx: 0.054, ry: 0.048 },
          { rx: 0.038, ry: 0.035 },
          { rx: 0.024, ry: 0.023 },
        ],
        color,
      };
    case 'dogSnout':
      return {
        preset,
        length: 0.132,
        yOffset: -0.022,
        tiltDeg: 5,
        splitCleft: 0.12,
        segments: [
          { rx: 0.096, ry: 0.084 },
          { rx: 0.078, ry: 0.068 },
          { rx: 0.066, ry: 0.056 },
          { rx: 0.058, ry: 0.050 },
          { rx: 0.046, ry: 0.042 },
        ],
        color,
      };
    case 'horseMuzzle':
      // Wide root tapering to flatter mid bridge, then flaring softly into a rounder end!
      return {
        preset,
        length: 0.195,
        yOffset: -0.026,
        tiltDeg: 18,
        splitCleft: 0.08,
        segments: [
          { rx: 0.096, ry: 0.092 },
          { rx: 0.072, ry: 0.072 },
          { rx: 0.056, ry: 0.054 },
          { rx: 0.066, ry: 0.064 },
          { rx: 0.062, ry: 0.058 },
        ],
        color,
      };
    case 'bearBroad':
      return {
        preset,
        length: 0.105,
        yOffset: -0.025,
        tiltDeg: 5,
        splitCleft: 0.18,
        segments: [
          { rx: 0.108, ry: 0.094 },
          { rx: 0.094, ry: 0.082 },
          { rx: 0.082, ry: 0.072 },
          { rx: 0.072, ry: 0.062 },
          { rx: 0.058, ry: 0.052 },
        ],
        color,
      };
    case 'lizardSnout':
      return {
        preset,
        length: 0.135,
        yOffset: -0.018,
        tiltDeg: 4,
        splitCleft: 0,
        segments: [
          { rx: 0.118, ry: 0.076 },
          { rx: 0.106, ry: 0.064 },
          { rx: 0.092, ry: 0.054 },
          { rx: 0.076, ry: 0.044 },
          { rx: 0.054, ry: 0.032 },
        ],
        color,
      };
    case 'none':
    default:
      return {
        preset: 'none',
        length: 0,
        yOffset: -0.02,
        tiltDeg: 4,
        splitCleft: 0,
        segments: [
          { rx: 0.085, ry: 0.075 },
          { rx: 0.076, ry: 0.068 },
          { rx: 0.068, ry: 0.060 },
          { rx: 0.058, ry: 0.052 },
          { rx: 0.046, ry: 0.042 },
        ],
        color,
      };
  }
}

export interface ResolvedCharacterExtras {
  muzzle: CharacterMuzzleConfig;
  beakStyle: CharacterBeakStyle;
  beakLength: number;
  beakWidth: number;
  beakHeight: number;
  beakPosY: number;
  beakPitchDeg: number;
  beakRootThickness: number;
  beakMidThickness: number;
  beakTipThickness: number;
  beakHook: number;
  beakJoinFlatness: number;
  beakOpen: number;
  beakOpenAtBase: boolean;
  beakColor: string;
  beakLowerColor: string;
  noseStyle: CharacterNoseStyle;
  noseSize: number;
  noseScaleX: number;
  noseScaleY: number;
  noseScaleZ: number;
  noseOffsetY: number;
  noseOffsetZ: number;
  noseColor: string;
  nostrilsEnabled: boolean;
  nostrilStyle: CharacterNostrilStyle;
  nostrilSideAngleDeg: number;
  nostrilHeightOffset: number;
  nostrilForwardOffset: number;
  nostrilSize: number;
  nostrilColor: string;
  mouthStyle: CharacterMouthStyle;
  mouthWidthScale: number;
  mouthOpenAmount: number;
  mouthOffsetY: number;
  mouthOffsetZ: number;
  mouthTiltDeg: number;
  mouthRecessEnabled: boolean;
  mouthTongueEnabled: boolean;
  mouthTongueColor: string;
  mouthTeethStyle: CharacterTeethStyle;
  buckTeethSize: number;
  buckTeethTopWidth: number;
  buckTeethBottomWidth: number;
  wingFold: number;
  wingTipColor: string;
  hairAccentColor: string;
  hairOffsetX: number;
  hairOffsetY: number;
  hairOffsetZ: number;
  hairRotX: number;
  hairRotY: number;
  hairRotZ: number;
  hairScale: number;
  hairConfig: CharacterHairSculptConfig;
  surfaceCoat: CharacterSurfaceCoatConfig;
  spikes: CharacterSpikesConfig;
  addons: CharacterAddonConfig;
  headCrown: CharacterHeadSegmentProfile;
  headJaw: CharacterHeadSegmentProfile;
  cheekPuff: number;
  cheekPosY: number;
  cheekPosX: number;
  cheekPosZ: number;
  browRidgeEnabled: boolean;
  browRidgeSize: number;
  browRidgeDepth: number;
  browRidgePosY: number;
  browRidgeThickness: number;
  browRidgeEdgeThickness: number;
  browRidgeWidth: number;
  browRidgeSpan: number;
  browRidgeBackTaper: number;
  browRidgeTipTaper: number;
  browRidgeSharpness: number;
  browRidgeTiltDeg: number;
  browRidgeApplyAllEyes: boolean;
  browRidgeColor: string;
  eyeSideConfig: CharacterEyeSculptConfig;
  browRidgeSideConfig: CharacterBrowRidgeSculptConfig;
  eyebrowSideConfig: CharacterEyebrowSculptConfig;
  mouthSideConfig: CharacterMouthSculptConfig;
  facialHair: CharacterFacialHairConfig;
  shoulderHeightOffset: number;
  headHeightOffset: number;
  earOffsetX: number;
  earOffsetY: number;
  earOffsetZ: number;
}

export function createDefaultHairSideConfig(
  overrides?: Partial<CharacterHairSideConfig>
): CharacterHairSideConfig {
  return {
    enabled: true,
    skinHug: 0.004,
    fullness: 1.0,
    flatness: 0.92,
    length: 0.65,
    spikiness: 0.12,
    puffiness: 0.1,
    puffScale: 1.0,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    scale: 1.0,
    flare: 0.0,
    bangsDrop: 0.52,
    ...overrides,
  };
}

export function createHairPresetConfig(style: CharacterHairStyle): CharacterHairSculptConfig {
  const makeSym = (
    sideOverrides: Partial<CharacterHairSideConfig>,
    topOverrides?: Partial<Omit<CharacterHairSculptConfig, 'left' | 'right'>>
  ): CharacterHairSculptConfig => {
    const left = createDefaultHairSideConfig(sideOverrides);
    const right = createDefaultHairSideConfig(sideOverrides);
    return {
      layout: 'partedSides',
      partGap: 0.012,
      partShift: 0,
      mirrorSides: true,
      left,
      right,
      detailStyle: 'none',
      detailScale: 1.0,
      detailCurl: 0.8,
      detailOffsetY: 0,
      ...topOverrides,
    };
  };

  switch (style) {
    case 'none':
      return makeSym(
        { enabled: false },
        { partGap: 0.01, detailStyle: 'none' }
      );
    case 'buzzFade':
      return makeSym({
        skinHug: 0.002,
        fullness: 0.92,
        flatness: 0.58,
        length: 0.28,
        spikiness: 0.05,
        puffiness: 0.42,
        puffScale: 0.56,
        flare: -0.25,
        bangsDrop: 0.22,
      }, { partGap: 0.002 });
    case 'shortCrop':
      return makeSym({
        skinHug: 0.009,
        fullness: 1.06,
        flatness: 0.88,
        length: 0.46,
        spikiness: 0.14,
        puffiness: 0.1,
        flare: -0.18,
        bangsDrop: 0.44,
      }, { partGap: 0.006 });
    case 'sidePart': {
      const left = createDefaultHairSideConfig({
        skinHug: 0.011,
        fullness: 1.12,
        flatness: 0.94,
        length: 0.54,
        spikiness: 0.1,
        puffiness: 0.06,
        flare: 0.08,
        bangsDrop: 0.52,
      });
      const right = createDefaultHairSideConfig({
        skinHug: 0.004,
        fullness: 0.86,
        flatness: 0.72,
        length: 0.42,
        spikiness: 0.08,
        puffiness: 0.04,
        flare: -0.22,
        bangsDrop: 0.22,
      });
      return {
        layout: 'partedSides',
        partGap: 0.012,
        partShift: -0.042,
        mirrorSides: false,
        left,
        right,
        detailStyle: 'none',
        detailScale: 1.0,
        detailCurl: 0.7,
        detailOffsetY: 0,
      };
    }
    case 'pompadour':
      return makeSym(
        {
          skinHug: 0.008,
          fullness: 0.98,
          flatness: 0.82,
          length: 0.45,
          spikiness: 0.08,
          puffiness: 0.05,
          flare: -0.2,
          bangsDrop: 0.08,
        },
        { partGap: 0.004, detailStyle: 'pompCrest', detailScale: 1.05 }
      );
    case 'messySpiky':
      return makeSym(
        {
          skinHug: 0.012,
          fullness: 1.02,
          flatness: 1.18,
          length: 0.58,
          spikiness: 0.82,
          puffiness: 0.1,
          flare: 0.45,
          bangsDrop: 0.52,
        },
        { layout: 'spikySides', partGap: 0.006 }
      );
    case 'undercut':
      return makeSym(
        {
          skinHug: 0.008,
          fullness: 1.0,
          flatness: 1.22,
          length: 0.48,
          spikiness: 0.44,
          puffiness: 0.06,
          flare: 0.18,
          bangsDrop: 0.42,
        },
        { layout: 'spikySides', partGap: 0.008, partShift: -0.022 }
      );
    case 'surferCurtains':
      return makeSym(
        {
          skinHug: 0.012,
          fullness: 1.08,
          flatness: 1.02,
          length: 0.96,
          spikiness: 0.12,
          puffiness: 0.12,
          flare: 0.24,
          bangsDrop: 0.68,
        },
        { partGap: 0.02 }
      );
    case 'longStraight':
      return makeSym(
        {
          skinHug: 0.01,
          fullness: 1.08,
          flatness: 0.96,
          length: 1.65,
          spikiness: 0.06,
          puffiness: 0.05,
          flare: -0.05,
          bangsDrop: 0.46,
        },
        { partGap: 0.012 }
      );
    case 'longEndCurls':
      return makeSym(
        {
          skinHug: 0.012,
          fullness: 1.1,
          flatness: 1.0,
          length: 1.52,
          spikiness: 0.02,
          puffiness: 0.16,
          puffScale: 0.85,
          flare: 0.12,
          bangsDrop: 0.48,
        },
        { partGap: 0.012, detailStyle: 'endCurls', detailScale: 1.08, detailCurl: 1.05 }
      );
    case 'bobCut':
      return makeSym(
        {
          skinHug: 0.01,
          fullness: 1.08,
          flatness: 0.94,
          length: 0.82,
          spikiness: 0.04,
          puffiness: 0.08,
          flare: -0.44,
          bangsDrop: 0.56,
        },
        { partGap: 0.012 }
      );
    case 'bobFlip':
      return makeSym(
        {
          skinHug: 0.012,
          fullness: 1.08,
          flatness: 0.96,
          length: 0.84,
          spikiness: 0.04,
          puffiness: 0.1,
          flare: 0.52,
          bangsDrop: 0.5,
        },
        { partGap: 0.014, detailStyle: 'bobFlip', detailScale: 1.05, detailCurl: 1.0 }
      );
    case 'wavyShoulder':
      return makeSym(
        {
          skinHug: 0.012,
          fullness: 1.12,
          flatness: 1.04,
          length: 1.24,
          spikiness: 0.04,
          puffiness: 0.4,
          puffScale: 0.86,
          flare: 0.24,
          bangsDrop: 0.48,
        },
        { partGap: 0.014, detailStyle: 'endCurls', detailScale: 0.82, detailCurl: 0.68 }
      );
    case 'twinPigtails':
      return makeSym(
        {
          skinHug: 0.002,
          fullness: 0.92,
          flatness: 0.86,
          length: 0.6,
          spikiness: 0.08,
          puffiness: 0.1,
          flare: -0.15,
          bangsDrop: 0.6,
        },
        { partGap: 0.018, detailStyle: 'pigtails', detailScale: 1.05, detailCurl: 0.78 }
      );
    case 'highBun':
      return makeSym(
        {
          skinHug: -0.004,
          fullness: 0.9,
          flatness: 0.76,
          length: 0.5,
          spikiness: 0.04,
          puffiness: 0.08,
          flare: -0.35,
          bangsDrop: 0.34,
        },
        { partGap: 0.006, detailStyle: 'highBun', detailScale: 1.08 }
      );
    case 'braidedCrown':
      return makeSym(
        {
          skinHug: 0.002,
          fullness: 0.96,
          flatness: 0.86,
          length: 0.68,
          spikiness: 0.04,
          puffiness: 0.22,
          flare: -0.15,
          bangsDrop: 0.4,
        },
        { partGap: 0.012, detailStyle: 'braidPlait', detailScale: 1.0 }
      );
    case 'ponytail':
      return makeSym(
        {
          skinHug: -0.004,
          fullness: 0.94,
          flatness: 0.8,
          length: 0.56,
          spikiness: 0.06,
          puffiness: 0.08,
          flare: -0.32,
          bangsDrop: 0.42,
        },
        { partGap: 0.008, detailStyle: 'ponytail', detailScale: 1.05, detailCurl: 0.6 }
      );
    case 'curlyAfro':
      return makeSym(
        {
          skinHug: 0.018,
          fullness: 1.16,
          flatness: 1.18,
          length: 0.92,
          spikiness: 0.0,
          puffiness: 1.0,
          puffScale: 1.0,
          flare: 0.2,
          bangsDrop: 0.3,
        },
        { layout: 'afroSides', partGap: 0.004 }
      );
    case 'spikyTufts':
      return makeSym(
        {
          skinHug: 0.004,
          fullness: 0.95,
          flatness: 1.25,
          length: 0.46,
          spikiness: 0.95,
          puffiness: 0.0,
          flare: 0.55,
          bangsDrop: 0.36,
        },
        { layout: 'spikySides', partGap: 0.004 }
      );
    case 'mohawk':
      return makeSym(
        {
          skinHug: -0.005,
          fullness: 0.95,
          flatness: 1.38,
          length: 0.55,
          spikiness: 0.9,
          puffiness: 0.05,
          flare: 0.15,
          bangsDrop: 0.25,
        },
        { layout: 'crest', partGap: 0.0 }
      );
    case 'curlSwirl':
      return makeSym(
        {
          skinHug: 0.002,
          fullness: 1.0,
          flatness: 1.15,
          length: 0.45,
          spikiness: 0.05,
          puffiness: 0.3,
          flare: 0.2,
          bangsDrop: 0.4,
        },
        { layout: 'crest', partGap: 0.0 }
      );
    case 'mushroomCap':
      return makeSym(
        {
          skinHug: 0.032,
          fullness: 1.38,
          flatness: 0.72,
          length: 0.72,
          spikiness: 0.0,
          puffiness: 0.28,
          puffScale: 1.1,
          flare: 0.65,
          bangsDrop: 0.78,
        },
        { partGap: 0.002 }
      );
    case 'horseMane':
      return makeSym(
        {
          skinHug: 0.004,
          fullness: 1.0,
          flatness: 1.1,
          length: 0.95,
          spikiness: 0.35,
          puffiness: 0.05,
          flare: 0.2,
          bangsDrop: 0.45,
        },
        { layout: 'mane', partGap: 0.0 }
      );
    case 'lionMane':
      return makeSym(
        {
          skinHug: 0.022,
          fullness: 1.24,
          flatness: 1.15,
          length: 0.92,
          spikiness: 0.25,
          puffiness: 0.95,
          puffScale: 1.18,
          flare: 0.45,
          bangsDrop: 0.35,
        },
        { layout: 'mane', partGap: 0.0 }
      );
    case 'featherTuft':
      return makeSym(
        {
          skinHug: -0.002,
          fullness: 0.8,
          flatness: 1.25,
          length: 0.42,
          spikiness: 0.72,
          puffiness: 0.0,
          flare: 0.1,
          bangsDrop: 0.2,
        },
        { layout: 'crest', partGap: 0.0 }
      );
    case 'fluffyBangs':
    default:
      return makeSym(
        {
          skinHug: 0.006,
          fullness: 1.05,
          flatness: 0.88,
          length: 0.56,
          spikiness: 0.05,
          puffiness: 0.88,
          puffScale: 0.92,
          flare: 0.15,
          bangsDrop: 0.76,
        },
        { partGap: 0.01 }
      );
  }
}

export function createDefaultHeadCrown(head: CharacterLimbProfile): CharacterHeadSegmentProfile {
  return {
    startRadius: Number(Math.max(0.02, head.endRadius * 0.78).toFixed(3)),
    midRadius: Number(Math.max(0.02, head.endRadius * 0.68).toFixed(3)),
    endRadius: Number(Math.max(0.018, head.endRadius * 0.44).toFixed(3)),
    curvature: 0.15,
    length: Number(Math.max(0.04, head.endRadius * 0.44).toFixed(3)),
    squashX: Number((head.squashX ?? 1.0).toFixed(2)),
    squashZ: Number((head.squashZ ?? 1.02).toFixed(2)),
    color: head.color,
    offsetY: 0,
    offsetZ: 0,
    blendScale: 0.72,
  };
}

export function createDefaultHeadJaw(head: CharacterLimbProfile): CharacterHeadSegmentProfile {
  return {
    startRadius: Number(Math.max(0.02, head.startRadius * 0.74).toFixed(3)),
    midRadius: Number(Math.max(0.02, head.startRadius * 0.65).toFixed(3)),
    endRadius: Number(Math.max(0.016, head.startRadius * 0.48).toFixed(3)),
    curvature: 0.1,
    length: 0.06,
    squashX: Number(((head.squashX ?? 1.0) * 0.94).toFixed(2)),
    squashZ: Number(((head.squashZ ?? 1.0) * 0.96).toFixed(2)),
    color: head.color,
    offsetY: 0.018,
    offsetZ: 0.022,
    blendScale: 0.48,
  };
}

export function createDefaultSurfaceCoat(): CharacterSurfaceCoatConfig {
  return {
    mode: 'none',
    intensity: 0.78,
    density: 1.0,
    scaleSize: 1.0,
    clumpiness: 0.45,
    tipColor: '#FDE68A',
    furLength: 1.0,
    furThickness: 1.0,
    furBaseWidth: 0.52,
    furSpread: 0.88,
    furSoftness: 0.36,
    baseColor: '#854D27',
    useCustomBaseColor: false,
    tipBlend: 0.62,
    textureContrast: 1.0,
    faceLengthScale: 0.46,
    faceThicknessScale: 0.62,
    faceDensityScale: 1.45,
    torsoLengthScale: 1.05,
    torsoDensityScale: 1.25,
    limbLengthScale: 0.92,
    limbDensityScale: 1.2,
    tailLengthScale: 1.25,
    tailDensityScale: 1.25,
    muzzleFurEnabled: true,
    muzzleFurLength: 0.30,
    muzzleFurThickness: 0.52,
    muzzleFurDensity: 1.4,
    muzzleFurColor: '#FFF7ED',
    useMuzzleFurColor: false,
    bellyFurEnabled: true,
    bellyFurLength: 1.0,
    bellyFurDensity: 1.25,
    bellyFurOffset: 0.0065,
    bellyFurTrimOverlap: true,
    earFurLengthScale: 0.26,
    earFurThicknessScale: 0.46,
    earFurDensityScale: 1.15,
    innerEarFurEnabled: false,
    furDensityStrokes: [],
  };
}

export type CharacterFurArchetypeId =
  | 'velvetBunny'
  | 'fineSquirrel'
  | 'fluffyFox'
  | 'shaggyBear'
  | 'sleekCat'
  | 'woollyMammoth'
  | 'avianBluebird'
  | 'plushDowny';

export function createFurArchetypePreset(
  archetype: CharacterFurArchetypeId,
  currentTipColor = '#FDE68A'
): CharacterSurfaceCoatConfig {
  const base = createDefaultSurfaceCoat();
  switch (archetype) {
    case 'velvetBunny':
      return {
        ...base,
        mode: 'furFine',
        intensity: 0.72,
        density: 1.45,
        scaleSize: 0.85,
        furLength: 0.68,
        furThickness: 0.62,
        furBaseWidth: 0.42,
        furSoftness: 0.24,
        clumpiness: 0.18,
        tipColor: '#FFFFFF',
        tipBlend: 0.52,
        textureContrast: 0.85,
        faceLengthScale: 0.40,
        faceThicknessScale: 0.54,
        faceDensityScale: 1.35,
        torsoLengthScale: 0.95,
        limbLengthScale: 0.82,
        tailLengthScale: 1.35,
        muzzleFurEnabled: true,
        muzzleFurLength: 0.24,
        muzzleFurThickness: 0.45,
        muzzleFurDensity: 1.4,
        earFurLengthScale: 0.24,
        earFurThicknessScale: 0.42,
        earFurDensityScale: 1.0,
      };
    case 'fineSquirrel':
      return {
        ...base,
        mode: 'furFine',
        intensity: 0.76,
        density: 1.35,
        scaleSize: 0.92,
        furLength: 0.78,
        furThickness: 0.72,
        furBaseWidth: 0.46,
        furSoftness: 0.28,
        clumpiness: 0.28,
        tipColor: '#FDE6C4',
        tipBlend: 0.58,
        textureContrast: 0.95,
        faceLengthScale: 0.42,
        faceThicknessScale: 0.58,
        faceDensityScale: 1.3,
        torsoLengthScale: 1.0,
        limbLengthScale: 0.86,
        tailLengthScale: 1.55,
        muzzleFurEnabled: true,
        muzzleFurLength: 0.26,
        muzzleFurThickness: 0.50,
        muzzleFurDensity: 1.3,
        earFurLengthScale: 0.28,
        earFurThicknessScale: 0.48,
        earFurDensityScale: 1.1,
      };
    case 'fluffyFox':
      return {
        ...base,
        mode: 'furLong',
        intensity: 0.84,
        density: 1.25,
        scaleSize: 1.05,
        furLength: 1.12,
        furThickness: 0.96,
        furBaseWidth: 0.54,
        furSoftness: 0.42,
        clumpiness: 0.48,
        tipColor: '#FFF3E6',
        tipBlend: 0.65,
        textureContrast: 1.05,
        faceLengthScale: 0.46,
        faceThicknessScale: 0.64,
        faceDensityScale: 1.3,
        torsoLengthScale: 1.15,
        limbLengthScale: 0.94,
        tailLengthScale: 1.6,
        muzzleFurEnabled: true,
        muzzleFurLength: 0.30,
        muzzleFurThickness: 0.54,
        muzzleFurDensity: 1.2,
        earFurLengthScale: 0.30,
        earFurThicknessScale: 0.50,
        earFurDensityScale: 1.05,
      };
    case 'shaggyBear':
      return {
        ...base,
        mode: 'furThickBear',
        intensity: 0.9,
        density: 1.52,
        scaleSize: 1.08,
        furLength: 1.08,
        furThickness: 0.98,
        furBaseWidth: 0.48,
        furSpread: 0.96,
        furSoftness: 0.46,
        clumpiness: 0.52,
        tipColor: '#D6A87C',
        tipBlend: 0.56,
        textureContrast: 1.15,
        faceLengthScale: 0.40,
        faceThicknessScale: 0.56,
        faceDensityScale: 1.65,
        torsoLengthScale: 1.18,
        torsoDensityScale: 1.38,
        limbLengthScale: 0.88,
        limbDensityScale: 1.48,
        tailLengthScale: 1.1,
        tailDensityScale: 1.3,
        muzzleFurEnabled: true,
        muzzleFurLength: 0.26,
        muzzleFurThickness: 0.48,
        muzzleFurDensity: 1.5,
        bellyFurDensity: 1.32,
        earFurLengthScale: 0.22,
        earFurThicknessScale: 0.42,
        earFurDensityScale: 1.2,
        innerEarFurEnabled: false,
      };
    case 'sleekCat':
      return {
        ...base,
        mode: 'furShort',
        intensity: 0.68,
        density: 1.32,
        scaleSize: 0.88,
        furLength: 0.72,
        furThickness: 0.74,
        furBaseWidth: 0.44,
        furSoftness: 0.20,
        clumpiness: 0.22,
        tipColor: currentTipColor,
        tipBlend: 0.48,
        textureContrast: 0.9,
        faceLengthScale: 0.40,
        faceThicknessScale: 0.55,
        faceDensityScale: 1.3,
        torsoLengthScale: 0.92,
        limbLengthScale: 0.85,
        tailLengthScale: 1.1,
        muzzleFurEnabled: true,
        muzzleFurLength: 0.24,
        muzzleFurThickness: 0.46,
        muzzleFurDensity: 1.25,
        earFurLengthScale: 0.24,
        earFurThicknessScale: 0.45,
        earFurDensityScale: 1.0,
      };
    case 'avianBluebird':
      return {
        ...base,
        mode: 'feathersAvian',
        intensity: 0.9,
        density: 1.42,
        scaleSize: 1.15,
        furLength: 0.92,
        furThickness: 1.35,
        furBaseWidth: 0.85,
        furSoftness: 0.16,
        clumpiness: 0.35,
        tipColor: currentTipColor || '#93C5FD',
        tipBlend: 0.58,
        textureContrast: 1.15,
        faceLengthScale: 0.44,
        faceThicknessScale: 0.68,
        faceDensityScale: 1.2,
        torsoLengthScale: 1.05,
        limbLengthScale: 1.18,
        tailLengthScale: 1.35,
        muzzleFurEnabled: false,
        bellyFurEnabled: true,
        bellyFurLength: 0.9,
        earFurLengthScale: 0.25,
        earFurThicknessScale: 0.48,
        earFurDensityScale: 0.9,
        innerEarFurEnabled: false,
      };
    case 'plushDowny':
      return {
        ...base,
        mode: 'feathersPlush',
        intensity: 0.88,
        density: 1.45,
        scaleSize: 1.05,
        furLength: 0.86,
        furThickness: 1.25,
        furBaseWidth: 0.78,
        furSoftness: 0.32,
        clumpiness: 0.42,
        tipColor: currentTipColor || '#FEF3C7',
        tipBlend: 0.52,
        textureContrast: 1.0,
        faceLengthScale: 0.46,
        faceThicknessScale: 0.72,
        faceDensityScale: 1.2,
        torsoLengthScale: 1.1,
        limbLengthScale: 1.08,
        tailLengthScale: 1.25,
        muzzleFurEnabled: false,
        bellyFurEnabled: true,
        bellyFurLength: 1.0,
        earFurLengthScale: 0.25,
        earFurThicknessScale: 0.48,
        earFurDensityScale: 0.9,
        innerEarFurEnabled: false,
      };
    case 'woollyMammoth':
    default:
      return {
        ...base,
        mode: 'furClumped',
        intensity: 0.96,
        density: 1.38,
        scaleSize: 1.30,
        furLength: 1.48,
        furThickness: 1.36,
        furBaseWidth: 0.62,
        furSoftness: 0.62,
        clumpiness: 0.78,
        tipColor: currentTipColor,
        tipBlend: 0.68,
        textureContrast: 1.3,
        faceLengthScale: 0.54,
        faceThicknessScale: 0.76,
        faceDensityScale: 1.3,
        torsoLengthScale: 1.35,
        limbLengthScale: 1.18,
        tailLengthScale: 1.3,
        muzzleFurEnabled: true,
        muzzleFurLength: 0.40,
        muzzleFurThickness: 0.68,
        muzzleFurDensity: 1.2,
        earFurLengthScale: 0.34,
        earFurThicknessScale: 0.58,
        earFurDensityScale: 1.1,
      };
  }
}

export function createDefaultSpikesConfig(): CharacterSpikesConfig {
  return {
    enabled: false,
    style: 'porcupineQuills',
    zone: 'spine',
    density: 0.85,
    length: 0.16,
    thickness: 1.0,
    sweepDeg: 32,
    color: '#292524',
    tipColor: '#FEF3C7',
  };
}

export function createDefaultAddonConfig(): CharacterAddonConfig {
  return {
    eyewear: 'none',
    eyewearColor: '#1E293B',
    eyewearLensColor: '#38BDF8',
    eyewearOffsetY: 0,
    eyewearOffsetZ: 0,
    eyewearScale: 1.0,
    headGear: 'none',
    headGearColor: '#EF4444',
    headGearAccentColor: '#FBBF24',
    headGearOffsetY: 0,
    headGearRotX: 0,
    headGearScale: 1.0,
    bodyGear: 'none',
    bodyGearColor: '#8B5E3C',
    bodyGearAccentColor: '#F59E0B',
    bodyGearScale: 1.0,
  };
}

export function resolveCharacterExtras(doc: CharacterMakerDoc): ResolvedCharacterExtras {
  let muzzle: CharacterMuzzleConfig;
  if (doc.muzzle && doc.muzzle.segments?.length === 5) {
    muzzle = {
      ...doc.muzzle,
      color: doc.snoutColor || doc.muzzle.color || doc.head.color,
    };
  } else if (doc.snoutLength > 0.015) {
    muzzle = {
      preset: 'custom',
      length: doc.snoutLength,
      yOffset: -0.02,
      tiltDeg: 5,
      splitCleft: 0,
      segments: [
        { rx: doc.snoutWidth * 1.12, ry: doc.snoutWidth * 0.92 },
        { rx: doc.snoutWidth * 1.0, ry: doc.snoutWidth * 0.84 },
        { rx: doc.snoutWidth * 0.88, ry: doc.snoutWidth * 0.76 },
        { rx: doc.snoutWidth * 0.74, ry: doc.snoutWidth * 0.64 },
        { rx: doc.snoutWidth * 0.62, ry: doc.snoutWidth * 0.54 },
      ],
      color: doc.snoutColor || doc.head.color,
    };
  } else {
    muzzle = createMuzzlePreset('none', doc.snoutColor || doc.head.color);
  }

  const beakStyle: CharacterBeakStyle =
    doc.beakStyle ?? (doc.mouthStyle === 'beak' ? 'songbird' : 'none');
  const beakDefaults = getBeakPresetDefaults(beakStyle === 'none' ? 'songbird' : beakStyle);

  return {
    muzzle,
    shoulderHeightOffset: doc.shoulderHeightOffset ?? 0,
    headHeightOffset: doc.headHeightOffset ?? 0,
    earOffsetX: doc.earOffsetX ?? 0,
    earOffsetY: doc.earOffsetY ?? 0,
    earOffsetZ: doc.earOffsetZ ?? 0,
    beakStyle,
    beakLength: doc.beakLength ?? beakDefaults.beakLength,
    beakWidth: doc.beakWidth ?? beakDefaults.beakWidth,
    beakHeight: doc.beakHeight ?? beakDefaults.beakHeight,
    beakPosY: doc.beakPosY ?? beakDefaults.beakPosY,
    beakPitchDeg: doc.beakPitchDeg ?? beakDefaults.beakPitchDeg,
    beakRootThickness: doc.beakRootThickness ?? beakDefaults.beakRootThickness,
    beakMidThickness: doc.beakMidThickness ?? beakDefaults.beakMidThickness,
    beakTipThickness: doc.beakTipThickness ?? beakDefaults.beakTipThickness,
    beakHook: doc.beakHook ?? beakDefaults.beakHook,
    beakJoinFlatness: doc.beakJoinFlatness ?? beakDefaults.beakJoinFlatness,
    beakOpen: doc.beakOpen ?? beakDefaults.beakOpen,
    beakOpenAtBase: doc.beakOpenAtBase ?? beakDefaults.beakOpenAtBase,
    beakColor: doc.beakColor ?? beakDefaults.beakColor,
    beakLowerColor: doc.beakLowerColor ?? beakDefaults.beakLowerColor,
    noseStyle: doc.noseStyle ?? 'none',
    noseSize: doc.noseSize ?? 0.024,
    noseScaleX: doc.noseScaleX ?? 1.1,
    noseScaleY: doc.noseScaleY ?? 0.88,
    noseScaleZ: doc.noseScaleZ ?? 0.82,
    noseOffsetY: doc.noseOffsetY ?? 0.0,
    noseOffsetZ: doc.noseOffsetZ ?? 0.0,
    noseColor: doc.noseColor ?? '#1E1B18',
    nostrilsEnabled: doc.nostrilsEnabled ?? false,
    nostrilStyle: doc.nostrilStyle ?? 'teardrop',
    nostrilSideAngleDeg: doc.nostrilSideAngleDeg ?? 34,
    nostrilHeightOffset: doc.nostrilHeightOffset ?? 0.014,
    nostrilForwardOffset: doc.nostrilForwardOffset ?? 0.0,
    nostrilSize: doc.nostrilSize ?? 1.0,
    nostrilColor: doc.nostrilColor ?? '#1B1112',
    mouthStyle: doc.mouthStyle,
    mouthWidthScale: doc.mouthWidthScale ?? 1.0,
    mouthOpenAmount: doc.mouthOpenAmount ?? 0.85,
    mouthOffsetY: doc.mouthOffsetY ?? 0.0,
    mouthOffsetZ: doc.mouthOffsetZ ?? 0.0,
    mouthTiltDeg: doc.mouthTiltDeg ?? 0.0,
    mouthRecessEnabled: doc.mouthRecessEnabled ?? false,
    mouthTongueEnabled: doc.mouthTongueEnabled ?? true,
    mouthTongueColor: doc.mouthTongueColor ?? '#F472B6',
    mouthTeethStyle: doc.mouthTeethStyle ?? 'none',
    buckTeethSize: doc.buckTeethSize ?? 1.0,
    buckTeethTopWidth: doc.buckTeethTopWidth ?? 0.88,
    buckTeethBottomWidth: doc.buckTeethBottomWidth ?? 1.05,
    wingFold: doc.wingFold ?? 0.15,
    wingTipColor: doc.wingTipColor ?? doc.extremityTipColor,
    hairAccentColor: doc.hairAccentColor ?? '#F43F5E',
    hairOffsetX: doc.hairOffsetX ?? 0,
    hairOffsetY: doc.hairOffsetY ?? 0,
    hairOffsetZ: doc.hairOffsetZ ?? 0,
    hairRotX: doc.hairRotX ?? 0,
    hairRotY: doc.hairRotY ?? 0,
    hairRotZ: doc.hairRotZ ?? 0,
    hairScale: doc.hairScale ?? 1.0,
    hairConfig: (() => {
      const baseCfg = createHairPresetConfig(doc.hairStyle);
      const userCfg = doc.hairConfig;
      if (!userCfg) return baseCfg;
      const left = { ...baseCfg.left, ...(userCfg.left ?? {}) };
      const right = userCfg.mirrorSides
        ? { ...left }
        : { ...baseCfg.right, ...(userCfg.right ?? {}) };
      return {
        ...baseCfg,
        ...userCfg,
        left,
        right,
      };
    })(),
    surfaceCoat: { ...createDefaultSurfaceCoat(), ...(doc.surfaceCoat ?? {}) },
    spikes: { ...createDefaultSpikesConfig(), ...(doc.spikes ?? {}) },
    addons: { ...createDefaultAddonConfig(), ...(doc.addons ?? {}) },
    headCrown: { ...createDefaultHeadCrown(doc.head), ...(doc.headCrown ?? {}) },
    headJaw: { ...createDefaultHeadJaw(doc.head), ...(doc.headJaw ?? {}) },
    cheekPuff: doc.cheekPuff ?? 0,
    cheekPosY: doc.cheekPosY ?? 0,
    cheekPosX: doc.cheekPosX ?? 0,
    cheekPosZ: doc.cheekPosZ ?? 0,
    browRidgeEnabled: doc.browRidgeEnabled ?? false,
    browRidgeSize: doc.browRidgeSize ?? 1.0,
    browRidgeDepth: doc.browRidgeDepth ?? 1.0,
    browRidgePosY: doc.browRidgePosY ?? 0.0,
    browRidgeThickness: doc.browRidgeThickness ?? 1.0,
    browRidgeEdgeThickness: doc.browRidgeEdgeThickness ?? 1.0,
    browRidgeWidth: doc.browRidgeWidth ?? 1.0,
    browRidgeSpan: doc.browRidgeSpan ?? 1.0,
    browRidgeBackTaper: doc.browRidgeBackTaper ?? 1.0,
    browRidgeTipTaper: doc.browRidgeTipTaper ?? 1.0,
    browRidgeSharpness: doc.browRidgeSharpness ?? 0.65,
    browRidgeTiltDeg: doc.browRidgeTiltDeg ?? 0,
    browRidgeApplyAllEyes: doc.browRidgeApplyAllEyes ?? true,
    browRidgeColor: doc.browRidgeColor || doc.head.color,
    eyeSideConfig: (() => {
      const baseSide: CharacterEyeSideConfig = {
        enabled: true,
        flatness: doc.eyeFlatness,
        size: doc.eyeSize,
        aspectX: doc.eyeAspectX,
        aspectY: doc.eyeAspectY,
        spacing: doc.eyeSpacing,
        height: doc.eyeHeight,
        depthOffset: doc.eyeDepthOffset ?? 0,
        pupilStyle: doc.pupilStyle,
        pupilSize: doc.pupilSize,
        pupilOffsetX: doc.pupilOffsetX ?? 0,
        pupilOffsetY: doc.pupilOffsetY ?? 0,
        irisColor: doc.irisColor,
        scleraColor: doc.scleraColor,
        eyelidEnabled: doc.eyelidEnabled,
        eyelidRestHeight: doc.eyelidRestHeight,
        eyelidTiltDeg: doc.eyelidTiltDeg ?? 0,
        eyelidLowerEnabled: doc.eyelidLowerEnabled,
        eyelidColor: doc.eyelidColor,
      };
      const u = doc.eyeSideConfig;
      if (!u) {
        return { mirrorSides: true, left: { ...baseSide }, right: { ...baseSide } };
      }
      const left = { ...baseSide, ...(u.left ?? {}) };
      const right = u.mirrorSides ? { ...left } : { ...baseSide, ...(u.right ?? {}) };
      return { mirrorSides: u.mirrorSides, left, right };
    })(),
    browRidgeSideConfig: (() => {
      const baseSide: CharacterBrowRidgeSideConfig = {
        enabled: true,
        size: doc.browRidgeSize ?? 1.0,
        depth: doc.browRidgeDepth ?? 1.0,
        posY: doc.browRidgePosY ?? 0.0,
        thickness: doc.browRidgeThickness ?? 1.0,
        edgeThickness: doc.browRidgeEdgeThickness ?? 1.0,
        width: doc.browRidgeWidth ?? 1.0,
        span: doc.browRidgeSpan ?? 1.0,
        backTaper: doc.browRidgeBackTaper ?? 1.0,
        tipTaper: doc.browRidgeTipTaper ?? 1.0,
        sharpness: doc.browRidgeSharpness ?? 0.65,
        tiltDeg: doc.browRidgeTiltDeg ?? 0,
        color: doc.browRidgeColor || doc.head.color,
      };
      const u = doc.browRidgeSideConfig;
      if (!u) {
        return { mirrorSides: true, left: { ...baseSide }, right: { ...baseSide } };
      }
      const left = { ...baseSide, ...(u.left ?? {}) };
      const right = u.mirrorSides ? { ...left } : { ...baseSide, ...(u.right ?? {}) };
      return { mirrorSides: u.mirrorSides, left, right };
    })(),
    eyebrowSideConfig: (() => {
      const baseSide: CharacterEyebrowSideConfig = {
        enabled: true,
        expression: doc.eyebrowExpression,
        spacing: doc.eyebrowSpacing ?? doc.eyeSpacing,
        height: doc.eyebrowHeight,
        tiltDeg: doc.eyebrowTiltDeg,
        arch: doc.eyebrowArch,
        thickness: doc.eyebrowThickness,
        width: doc.eyebrowWidth,
        color: doc.eyebrowColor,
      };
      const u = doc.eyebrowSideConfig;
      if (!u) {
        return { mirrorSides: true, left: { ...baseSide }, right: { ...baseSide } };
      }
      const left = { ...baseSide, ...(u.left ?? {}) };
      const right = u.mirrorSides ? { ...left } : { ...baseSide, ...(u.right ?? {}) };
      return { mirrorSides: u.mirrorSides, left, right };
    })(),
    mouthSideConfig: (() => {
      const baseSide: CharacterMouthSideConfig = {
        enabled: true,
        size: doc.mouthSize,
        widthScale: doc.mouthWidthScale ?? 1.0,
        openAmount: doc.mouthOpenAmount ?? 0.85,
        offsetY: doc.mouthOffsetY ?? 0.0,
        offsetZ: doc.mouthOffsetZ ?? 0.0,
        tiltDeg: doc.mouthTiltDeg ?? 0.0,
        color: doc.mouthColor,
      };
      const u = doc.mouthSideConfig;
      if (!u) {
        return { mirrorSides: true, left: { ...baseSide }, right: { ...baseSide } };
      }
      const left = { ...baseSide, ...(u.left ?? {}) };
      const right = u.mirrorSides ? { ...left } : { ...baseSide, ...(u.right ?? {}) };
      return { mirrorSides: u.mirrorSides, left, right };
    })(),
    facialHair: resolveFacialHairConfig(doc),
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = new THREE.Color(hex || '#D4C2B0');
  const out = c.clone().convertLinearToSRGB();
  return [out.r, out.g, out.b];
}

function createClayMaterial(finish: CharacterMaterialFinish): THREE.MeshStandardMaterial {
  switch (finish) {
    case 'glossySlime':
      return new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.16,
        metalness: 0.04,
      });
    case 'toonSatin':
      return new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.02,
      });
    case 'velvetCreature':
      return new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.0,
      });
    case 'clay':
    default:
      return new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.64,
        metalness: 0.02,
      });
  }
}

export function createDefaultCharacterDoc(): CharacterMakerDoc {
  return {
    version: 1,
    presetId: 'adventurer',
    materialFinish: 'clay',
    blendSmoothness: 0.072,
    shoulderWidth: 0.21,
    shoulderHeightOffset: 0,
    hipWidth: 0.12,
    armSpreadDeg: 32,
    legStanceWidth: 0.12,
    headHeightOffset: 0,
    headForwardTilt: 0.02,
    snoutLength: 0,
    snoutWidth: 0.08,
    snoutColor: '#F6CFAF',
    muzzle: createMuzzlePreset('none', '#F6CFAF'),
    bellyPatchEnabled: false,
    bellyPatchShape: 'oval',
    bellyPatchTopHeight: 0,
    bellyPatchBottomReach: 0,
    bellyPatchEdgeCrispness: 0.78,
    bellyPatchTopReach: 0,
    bellyPatchWidth: 1.0,
    bellyColor: '#FCE8D5',
    extremityTipColor: '#3B2F2F',
    browRidgeEnabled: false,
    browRidgeSize: 1.0,
    browRidgeDepth: 1.0,
    browRidgePosY: 0.0,
    browRidgeThickness: 1.0,
    browRidgeEdgeThickness: 1.0,
    browRidgeWidth: 1.0,
    browRidgeSpan: 1.0,
    browRidgeBackTaper: 1.0,
    browRidgeTipTaper: 1.0,
    browRidgeSharpness: 0.65,
    browRidgeTiltDeg: 0,
    browRidgeApplyAllEyes: true,

    head: {
      startRadius: 0.155,
      midRadius: 0.19,
      endRadius: 0.16,
      curvature: 0.25,
      length: 0.28,
      squashX: 1.0,
      squashZ: 1.04,
      color: '#F3C7A4',
    },
    neck: {
      startRadius: 0.088,
      midRadius: 0.078,
      endRadius: 0.082,
      curvature: 0.04,
      length: 0.11,
      color: '#EEBE99',
    },
    torso: {
      startRadius: 0.14,
      midRadius: 0.175,
      endRadius: 0.155,
      curvature: 0.18,
      length: 0.34,
      squashX: 1.24,
      squashZ: 0.86,
      color: '#3B82F6',
    },
    belly: {
      startRadius: 0.135,
      midRadius: 0.145,
      endRadius: 0.14,
      curvature: 0.08,
      length: 0.22,
      squashX: 1.12,
      squashZ: 0.92,
      color: '#2563EB',
    },
    hips: {
      startRadius: 0.135,
      midRadius: 0.15,
      endRadius: 0.13,
      curvature: 0.15,
      length: 0.16,
      squashX: 1.18,
      squashZ: 0.92,
      color: '#334155',
    },
    upperArm: {
      startRadius: 0.066,
      midRadius: 0.058,
      endRadius: 0.05,
      curvature: 0.1,
      length: 0.27,
      color: '#3B82F6',
    },
    lowerArm: {
      startRadius: 0.052,
      midRadius: 0.048,
      endRadius: 0.038,
      curvature: 0.05,
      length: 0.25,
      color: '#F3C7A4',
    },
    upperLeg: {
      startRadius: 0.088,
      midRadius: 0.078,
      endRadius: 0.062,
      curvature: 0.15,
      length: 0.34,
      color: '#334155',
    },
    lowerLeg: {
      startRadius: 0.062,
      midRadius: 0.056,
      endRadius: 0.044,
      curvature: -0.05,
      length: 0.33,
      color: '#475569',
    },

    handStyle: 'fingers5',
    handScale: 1.0,
    fingerSpread: 0.45,
    footStyle: 'biped',
    footScale: 1.0,

    extraArmsEnabled: false,
    extraArmHeightOffset: -0.14,
    extraArmProfile: {
      startRadius: 0.052,
      midRadius: 0.044,
      endRadius: 0.034,
      curvature: 0.05,
      length: 0.42,
      color: '#3B82F6',
    },

    extraLegsEnabled: false,
    extraLegRearOffset: 0.28,
    extraLegProfile: {
      startRadius: 0.075,
      midRadius: 0.062,
      endRadius: 0.042,
      curvature: 0.1,
      length: 0.56,
      color: '#334155',
    },

    tailStyle: 'none',
    tailCurl: 0.35,
    tailSCurve: 0.45,
    tailTipCurl: 0.55,
    tailPitchDeg: 0,
    tailProfile: {
      startRadius: 0.068,
      midRadius: 0.048,
      endRadius: 0.02,
      curvature: -0.15,
      length: 0.52,
      color: '#3B82F6',
    },

    earStyle: 'human',
    earSize: 1.0,
    earTilt: 0.15,
    earOffsetX: 0,
    earOffsetY: 0,
    earOffsetZ: 0,
    earColor: '#F3C7A4',
    innerEarEnabled: true,
    innerEarScale: 0.74,
    innerEarDepth: 0.42,
    innerEarColor: '#F9A8D4',

    hornCount: 0,
    hornStyle: 'curvedBack',
    hornLength: 0.24,
    hornThickness: 0.042,
    hornColor: '#E5DEC9',

    wingStyle: 'none',
    wingSpan: 0.65,
    wingTilt: 0.25,
    wingFold: 0.15,
    wingColor: '#60A5FA',
    wingTipColor: '#DBEAFE',

    whiskerPairs: 0,
    whiskerLength: 0.18,
    whiskerDroop: 0.25,
    whiskerColor: '#FEF3C7',

    hairStyle: 'spikyTufts',
    hairSize: 1.0,
    hairColor: '#5C3A21',
    hairAccentColor: '#F43F5E',
    hairOffsetX: 0,
    hairOffsetY: 0,
    hairOffsetZ: 0,
    hairRotX: 0,
    hairRotY: 0,
    hairRotZ: 0,
    hairScale: 1.0,
    surfaceCoat: createDefaultSurfaceCoat(),
    spikes: createDefaultSpikesConfig(),
    addons: createDefaultAddonConfig(),

    beakStyle: 'none',
    beakLength: 0.07,
    beakWidth: 0.05,
    beakHeight: 0.044,
    beakPosY: 0,
    beakPitchDeg: 0,
    beakRootThickness: 1.0,
    beakMidThickness: 1.0,
    beakTipThickness: 1.0,
    beakHook: 0.12,
    beakJoinFlatness: 0.88,
    beakOpen: 0.0,
    beakOpenAtBase: true,
    beakColor: '#F59E0B',
    beakLowerColor: '#D97706',

    noseStyle: 'buttonSphere',
    noseSize: 0.018,
    noseScaleX: 0.9,
    noseScaleY: 0.85,
    noseScaleZ: 0.85,
    noseOffsetY: 0.0,
    noseOffsetZ: 0.0,
    noseColor: '#E5B08B',

    nostrilsEnabled: false,
    nostrilStyle: 'teardrop',
    nostrilSideAngleDeg: 36,
    nostrilHeightOffset: 0.015,
    nostrilForwardOffset: 0,
    nostrilSize: 1.0,
    nostrilColor: '#1E1112',

    eyeCount: 2,
    eyeFlatness: 0.62,
    eyeSize: 0.048,
    eyeAspectX: 0.92,
    eyeAspectY: 1.12,
    eyeSpacing: 0.076,
    eyeHeight: 0.03,
    cheekPuff: 0,
    cheekPosY: 0,
    cheekPosX: 0,
    cheekPosZ: 0,
    pupilStyle: 'round',
    pupilSize: 0.56,
    pupilOffsetX: 0,
    pupilOffsetY: 0,
    scleraColor: '#FFFFFF',
    irisColor: '#2563EB',
    pupilColor: '#111827',

    eyelidEnabled: true,
    eyelidRestHeight: 0.12,
    eyelidTiltDeg: 0,
    eyelidLowerEnabled: true,
    eyelidColor: '#E6B38B',
    autoBlink: true,

    eyebrowEnabled: true,
    eyebrowExpression: 'friendly',
    eyebrowHeight: 0.024,
    eyebrowTiltDeg: 4,
    eyebrowArch: 0.35,
    eyebrowThickness: 0.013,
    eyebrowWidth: 0.065,
    eyebrowColor: '#4A2C16',

    mouthStyle: 'smile',
    mouthSize: 1.0,
    mouthColor: '#9F4A4A',
    mouthWidthScale: 1.0,
    mouthOpenAmount: 0.85,
    mouthOffsetY: 0,
    mouthOffsetZ: 0,
    mouthTiltDeg: 0,
    mouthRecessEnabled: false,
    mouthTongueEnabled: true,
    mouthTongueColor: '#F472B6',
    mouthTeethStyle: 'none',
    buckTeethSize: 1.0,
    buckTeethTopWidth: 0.85,
    buckTeethBottomWidth: 1.08,
  };
}

/** Helper creating the cute storybook upright pear body (tubby lower belly & tapered-down upper torso) */
function makeStorybookPearBody(
  base: CharacterMakerDoc,
  furColor: string,
  bellyColor: string,
  legColor: string,
  scale = 1.0
): Partial<CharacterMakerDoc> {
  return {
    materialFinish: 'clay',
    blendSmoothness: 0.072,
    shoulderWidth: 0.155 * scale,
    hipWidth: 0.135 * scale,
    legStanceWidth: 0.125 * scale,
    armSpreadDeg: 38,
    bellyPatchEnabled: true,
    bellyColor,
    // Tapered-down upper chest -> plump tubby lower belly -> rounded hips
    torso: {
      startRadius: 0.165 * scale,
      midRadius: 0.132 * scale,
      endRadius: 0.095 * scale,
      curvature: -0.08,
      length: 0.25 * scale,
      squashX: 1.08,
      squashZ: 0.94,
      color: furColor,
    },
    belly: {
      startRadius: 0.195 * scale,
      midRadius: 0.228 * scale,
      endRadius: 0.175 * scale,
      curvature: 0.48,
      length: 0.24 * scale,
      squashX: 1.12,
      squashZ: 1.12,
      color: furColor,
    },
    hips: {
      startRadius: 0.185 * scale,
      midRadius: 0.205 * scale,
      endRadius: 0.155 * scale,
      curvature: 0.35,
      length: 0.15 * scale,
      squashX: 1.15,
      squashZ: 1.06,
      color: furColor,
    },
    upperArm: {
      startRadius: 0.056 * scale,
      midRadius: 0.048 * scale,
      endRadius: 0.04 * scale,
      curvature: 0.12,
      length: 0.22 * scale,
      color: furColor,
    },
    lowerArm: {
      startRadius: 0.042 * scale,
      midRadius: 0.038 * scale,
      endRadius: 0.032 * scale,
      curvature: 0.1,
      length: 0.20 * scale,
      color: furColor,
    },
    upperLeg: {
      startRadius: 0.092 * scale,
      midRadius: 0.078 * scale,
      endRadius: 0.056 * scale,
      curvature: 0.32,
      length: 0.24 * scale,
      color: legColor,
    },
    lowerLeg: {
      startRadius: 0.054 * scale,
      midRadius: 0.046 * scale,
      endRadius: 0.038 * scale,
      curvature: 0.05,
      length: 0.22 * scale,
      color: legColor,
    },
  };
}

export const CHARACTER_PRESETS: CharacterPresetInfo[] = [
  // ---- HUMANS (Standard Humanoid first, preserving Adventurer Hero & Forest Elf) ----
  {
    id: 'standardHumanoid',
    name: 'Standard Humanoid',
    subtitle: 'Sphere head, defined neck taper & structured shoulders/joints',
    accentHex: '#2563EB',
    group: 'hero',
    category: 'humans',
    build: () => {
      const base = createDefaultCharacterDoc();
      const skin = '#F2C6A0';
      const shirt = '#2563EB';
      const pants = '#334155';
      return {
        ...base,
        presetId: 'standardHumanoid',
        materialFinish: 'toonSatin',
        blendSmoothness: 0.026,
        shoulderWidth: 0.215,
        hipWidth: 0.125,
        armSpreadDeg: 34,
        legStanceWidth: 0.115,
        headForwardTilt: 0.01,
        snoutLength: 0,
        muzzle: createMuzzlePreset('none', skin),
        bellyPatchEnabled: false,
        extremityTipColor: '#292524',
        // Classic spherical head tapering clearly down into a distinct neck & collarbone
        head: {
          startRadius: 0.125,
          midRadius: 0.145,
          endRadius: 0.128,
          curvature: 0.22,
          length: 0.09,
          squashX: 0.98,
          squashZ: 1.02,
          color: skin,
        },
        neck: {
          startRadius: 0.078,
          midRadius: 0.068,
          endRadius: 0.072,
          curvature: 0.04,
          length: 0.112,
          squashX: 0.96,
          squashZ: 0.96,
          color: '#E7B892',
        },
        torso: {
          startRadius: 0.126,
          midRadius: 0.158,
          endRadius: 0.135,
          curvature: 0.12,
          length: 0.34,
          squashX: 1.28,
          squashZ: 0.84,
          color: shirt,
        },
        belly: {
          startRadius: 0.118,
          midRadius: 0.115,
          endRadius: 0.126,
          curvature: 0.0,
          length: 0.21,
          squashX: 1.15,
          squashZ: 0.88,
          color: '#1D4ED8',
        },
        hips: {
          startRadius: 0.125,
          midRadius: 0.136,
          endRadius: 0.12,
          curvature: 0.08,
          length: 0.15,
          squashX: 1.18,
          squashZ: 0.92,
          color: pants,
        },
        upperArm: {
          startRadius: 0.058,
          midRadius: 0.05,
          endRadius: 0.042,
          curvature: 0.04,
          length: 0.28,
          color: shirt,
        },
        lowerArm: {
          startRadius: 0.044,
          midRadius: 0.04,
          endRadius: 0.032,
          curvature: 0.02,
          length: 0.26,
          color: skin,
        },
        upperLeg: {
          startRadius: 0.082,
          midRadius: 0.072,
          endRadius: 0.054,
          curvature: 0.08,
          length: 0.36,
          color: pants,
        },
        lowerLeg: {
          startRadius: 0.054,
          midRadius: 0.048,
          endRadius: 0.038,
          curvature: -0.04,
          length: 0.35,
          color: '#475569',
        },
        handStyle: 'fingers5',
        handScale: 0.95,
        footStyle: 'biped',
        footScale: 1.0,
        earStyle: 'human',
        earSize: 0.92,
        earColor: skin,
        hairStyle: 'shortCrop',
        hairSize: 1.0,
        hairScale: 1.0,
        hairColor: '#4A3123',
        noseStyle: 'longHuman',
        noseSize: 0.017,
        noseColor: '#E3B088',
        eyeFlatness: 0.68,
        eyeSize: 0.034,
        eyeSpacing: 0.056,
        eyeHeight: 0.014,
        irisColor: '#2563EB',
        eyelidColor: '#E5B48D',
        eyebrowColor: '#3E2723',
        eyebrowHeight: 0.018,
        eyebrowWidth: 0.052,
        eyebrowThickness: 0.01,
        mouthStyle: 'smile',
        mouthSize: 0.85,
        mouthOffsetY: 0.008,
        mouthColor: '#9F4A4A',
      };
    },
  },

  // ---- STORYBOOK ANTHROPOMORPHIC ANIMALS ----
  {
    id: 'storyHorse',
    name: 'Storybook Horse',
    subtitle: 'Tubby upright pony with 5-seg flared muzzle, side nostrils & hoofs',
    accentHex: '#A16207',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const coat = '#9A5B37';
      const muzzleCol = '#C88D67';
      return {
        ...base,
        presetId: 'storyHorse',
        ...makeStorybookPearBody(base, coat, '#F3DEC9', coat, 1.02),
        extremityTipColor: '#292524',
        head: {
          startRadius: 0.135,
          midRadius: 0.165,
          endRadius: 0.14,
          curvature: 0.15,
          length: 0.26,
          squashX: 0.92,
          squashZ: 1.06,
          color: coat,
        },
        neck: {
          startRadius: 0.096,
          midRadius: 0.084,
          endRadius: 0.088,
          curvature: 0.04,
          length: 0.14,
          color: coat,
        },
        snoutLength: 0.195,
        snoutWidth: 0.072,
        snoutColor: muzzleCol,
        muzzle: createMuzzlePreset('horseMuzzle', muzzleCol),
        noseStyle: 'none',
        nostrilsEnabled: true,
        nostrilStyle: 'teardrop',
        nostrilSideAngleDeg: 52,
        nostrilHeightOffset: 0.022,
        nostrilForwardOffset: -0.015,
        nostrilSize: 1.15,
        nostrilColor: '#2B1610',
        handStyle: 'hoof',
        footStyle: 'hoof',
        earStyle: 'horsePerked',
        earSize: 1.1,
        earColor: coat,
        hairStyle: 'horseMane',
        hairSize: 1.1,
        hairColor: '#3E2212',
        tailStyle: 'horseTail',
        tailCurl: 0.18,
        tailProfile: { startRadius: 0.044, midRadius: 0.072, endRadius: 0.036, curvature: 0.25, length: 0.62, color: '#3E2212' },
        eyeFlatness: 0.82,
        eyeSize: 0.044,
        eyeSpacing: 0.082,
        eyeHeight: 0.038,
        irisColor: '#5C3A21',
        eyelidColor: '#854D2B',
        eyebrowColor: '#3E2212',
        mouthStyle: 'openSmile',
        mouthSize: 0.88,
        mouthOffsetY: -0.018,
        mouthOffsetZ: 0.0,
        mouthTeethStyle: 'strips',
      };
    },
  },
  {
    id: 'storySquirrel',
    name: 'Storybook Squirrel',
    subtitle: 'Cute tubby squirrel with split puff muzzle, buck teeth & big plume tail',
    accentHex: '#EA580C',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const fur = '#C86428';
      return {
        ...base,
        presetId: 'storySquirrel',
        ...makeStorybookPearBody(base, fur, '#FEF3C7', fur, 0.94),
        extremityTipColor: '#7C2D12',
        head: {
          startRadius: 0.165,
          midRadius: 0.195,
          endRadius: 0.168,
          curvature: 0.32,
          length: 0.26,
          squashX: 1.06,
          squashZ: 1.02,
          color: fur,
        },
        neck: { startRadius: 0.092, midRadius: 0.084, endRadius: 0.088, curvature: 0.04, length: 0.075, color: fur },
        snoutLength: 0.068,
        snoutWidth: 0.08,
        snoutColor: '#FDE6C4',
        muzzle: createMuzzlePreset('squirrelPuff', '#FDE6C4'),
        noseStyle: 'triangleAnimal',
        noseSize: 0.02,
        noseScaleX: 1.25,
        noseScaleY: 0.85,
        noseScaleZ: 0.78,
        noseColor: '#271714',
        handStyle: 'paw',
        footStyle: 'paw',
        earStyle: 'squirrelRound',
        earSize: 1.08,
        earColor: fur,
        hairStyle: 'none',
        hairSize: 0.95,
        hairColor: '#9A3412',
        tailStyle: 'squirrelPlume',
        tailCurl: 0.95,
        tailSCurve: 0.92,
        tailTipCurl: 0.95,
        tailPitchDeg: -10,
        tailProfile: { startRadius: 0.068, midRadius: 0.145, endRadius: 0.085, curvature: 0.55, length: 0.84, color: '#B45309' },
        whiskerPairs: 2,
        whiskerLength: 0.14,
        whiskerColor: '#431407',
        eyeFlatness: 0.88,
        eyeSize: 0.052,
        eyeSpacing: 0.078,
        eyeHeight: 0.028,
        pupilStyle: 'starry',
        irisColor: '#78350F',
        eyelidColor: '#B45309',
        eyebrowColor: '#7C2D12',
        mouthStyle: 'openSmile',
        mouthSize: 0.92,
        mouthTeethStyle: 'buck',
        buckTeethSize: 1.08,
        buckTeethTopWidth: 0.82,
        buckTeethBottomWidth: 1.05,
        surfaceCoat: createFurArchetypePreset('fineSquirrel', '#FDE6C4'),
      };
    },
  },
  {
    id: 'storyRabbit',
    name: 'Storybook Rabbit',
    subtitle: 'Tubby bunny with split cheeks, tall ears, buck teeth & pom-pom tail',
    accentHex: '#EC4899',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const fur = '#EDE7DF';
      return {
        ...base,
        presetId: 'storyRabbit',
        ...makeStorybookPearBody(base, fur, '#FFFFFF', fur, 0.96),
        extremityTipColor: '#F9A8D4',
        head: {
          startRadius: 0.16,
          midRadius: 0.192,
          endRadius: 0.165,
          curvature: 0.34,
          length: 0.27,
          squashX: 1.05,
          squashZ: 1.03,
          color: fur,
        },
        neck: { startRadius: 0.09, midRadius: 0.082, endRadius: 0.086, curvature: 0.04, length: 0.08, color: fur },
        snoutLength: 0.072,
        snoutWidth: 0.084,
        snoutColor: '#FFFBF7',
        muzzle: createMuzzlePreset('bunnySplit', '#FFFBF7'),
        noseStyle: 'triangleAnimal',
        noseSize: 0.022,
        noseScaleX: 1.28,
        noseScaleY: 0.88,
        noseScaleZ: 0.82,
        noseColor: '#F472B6',
        handStyle: 'paw',
        footStyle: 'paw',
        footScale: 1.25,
        earStyle: 'rabbitLong',
        earSize: 1.25,
        earTilt: 0.12,
        earColor: fur,
        hairStyle: 'none',
        hairSize: 0.72,
        hairColor: '#E2D9CE',
        tailStyle: 'bunnyCotton',
        tailCurl: 0.2,
        tailProfile: { startRadius: 0.078, midRadius: 0.092, endRadius: 0.068, curvature: 0.55, length: 0.22, color: '#FFFFFF' },
        whiskerPairs: 2,
        whiskerLength: 0.16,
        whiskerColor: '#9CA3AF',
        eyeFlatness: 0.84,
        eyeSize: 0.052,
        eyeSpacing: 0.076,
        eyeHeight: 0.03,
        pupilStyle: 'starry',
        irisColor: '#2563EB',
        eyelidColor: '#DDD6CE',
        eyebrowColor: '#A8A29E',
        mouthStyle: 'openSmile',
        mouthSize: 0.92,
        mouthTeethStyle: 'buck',
        buckTeethSize: 1.15,
        buckTeethTopWidth: 0.82,
        buckTeethBottomWidth: 1.06,
        surfaceCoat: createFurArchetypePreset('velvetBunny', '#FFFFFF'),
      };
    },
  },
  {
    id: 'storyFox',
    name: 'Storybook Fox',
    subtitle: 'Sly charming fox with long tapered snout, brush tail & triangular ears',
    accentHex: '#F97316',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const fur = '#E05A1E';
      return {
        ...base,
        presetId: 'storyFox',
        ...makeStorybookPearBody(base, fur, '#FFF7ED', fur, 0.98),
        extremityTipColor: '#FFF7ED',
        head: {
          startRadius: 0.148,
          midRadius: 0.185,
          endRadius: 0.148,
          curvature: 0.22,
          length: 0.25,
          squashX: 1.12,
          squashZ: 1.02,
          color: fur,
        },
        neck: { startRadius: 0.088, midRadius: 0.078, endRadius: 0.082, curvature: 0.04, length: 0.095, color: fur },
        snoutLength: 0.145,
        snoutWidth: 0.07,
        snoutColor: '#FFF3E6',
        muzzle: createMuzzlePreset('foxTaper', '#FFF3E6'),
        noseStyle: 'buttonSphere',
        noseSize: 0.022,
        noseScaleX: 1.08,
        noseScaleY: 0.95,
        noseScaleZ: 0.95,
        noseColor: '#18181B',
        handStyle: 'paw',
        footStyle: 'paw',
        earStyle: 'catFoxTriangle',
        earSize: 1.2,
        earTilt: 0.18,
        earColor: fur,
        hairStyle: 'none',
        hairSize: 0.85,
        hairColor: '#C2410C',
        tailStyle: 'foxBrush',
        tailCurl: 0.38,
        tailProfile: { startRadius: 0.068, midRadius: 0.118, endRadius: 0.032, curvature: 0.42, length: 0.72, color: fur },
        whiskerPairs: 2,
        whiskerLength: 0.14,
        whiskerColor: '#431407',
        eyeFlatness: 0.78,
        eyeSize: 0.046,
        eyeSpacing: 0.078,
        eyeHeight: 0.032,
        irisColor: '#D97706',
        eyelidColor: '#C2410C',
        eyebrowExpression: 'sly',
        eyebrowColor: '#7C2D12',
        mouthStyle: 'openSmile',
        mouthSize: 0.88,
        mouthOffsetY: -0.014,
        mouthTeethStyle: 'canine',
        surfaceCoat: createFurArchetypePreset('fluffyFox', '#FFF7ED'),
      };
    },
  },
  {
    id: 'storyGecko',
    name: 'Storybook Gecko',
    subtitle: 'Tubby gecko lizard with huge rolled spiral tail nearly tall as its back',
    accentHex: '#22C55E',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const scales = '#4ADE80';
      return {
        ...base,
        presetId: 'storyGecko',
        ...makeStorybookPearBody(base, scales, '#FEF08A', '#22C55E', 0.96),
        materialFinish: 'toonSatin',
        extremityTipColor: '#15803D',
        head: {
          startRadius: 0.145,
          midRadius: 0.182,
          endRadius: 0.142,
          curvature: 0.25,
          length: 0.24,
          squashX: 1.18,
          squashZ: 1.02,
          color: scales,
        },
        neck: { startRadius: 0.09, midRadius: 0.08, endRadius: 0.086, curvature: 0.04, length: 0.095, color: '#22C55E' },
        snoutLength: 0.135,
        snoutWidth: 0.095,
        snoutColor: '#86EFAC',
        muzzle: createMuzzlePreset('lizardSnout', '#86EFAC'),
        noseStyle: 'none',
        nostrilsEnabled: true,
        nostrilStyle: 'round',
        nostrilSideAngleDeg: 44,
        nostrilHeightOffset: 0.014,
        nostrilForwardOffset: -0.01,
        nostrilSize: 0.95,
        nostrilColor: '#14532D',
        handStyle: 'fingers4',
        handScale: 1.15,
        footStyle: 'claw',
        footScale: 1.1,
        earStyle: 'none',
        hairStyle: 'none',
        tailStyle: 'geckoTail',
        tailCurl: 1.0,
        tailProfile: { startRadius: 0.088, midRadius: 0.064, endRadius: 0.026, curvature: 0.2, length: 0.95, color: '#22C55E' },
        browRidgeEnabled: true,
        browRidgeSize: 1.02,
        browRidgeDepth: 1.25,
        browRidgePosY: 0.002,
        browRidgeThickness: 0.95,
        browRidgeEdgeThickness: 1.38,
        browRidgeWidth: 1.12,
        browRidgeSpan: 1.08,
        browRidgeBackTaper: 1.25,
        browRidgeTipTaper: 0.85,
        browRidgeSharpness: 0.52,
        browRidgeTiltDeg: 2,
        browRidgeApplyAllEyes: true,
        bellyPatchEnabled: true,
        bellyPatchTopReach: 1.0,
        bellyPatchWidth: 1.05,
        eyeFlatness: 0.98,
        eyeSize: 0.056,
        eyeAspectX: 1.05,
        eyeAspectY: 1.12,
        eyeSpacing: 0.102,
        eyeHeight: 0.036,
        pupilStyle: 'catSlit',
        pupilSize: 0.65,
        scleraColor: '#FEF9C3',
        irisColor: '#F59E0B',
        eyelidColor: '#16A34A',
        eyelidRestHeight: 0.14,
        eyebrowEnabled: false,
        mouthStyle: 'wideLine',
        mouthWidthScale: 1.35,
        mouthSize: 1.15,
        mouthOffsetY: -0.015,
        mouthOffsetZ: 0.01,
        mouthTongueEnabled: true,
        mouthTongueColor: '#FB7185',
        surfaceCoat: {
          ...createDefaultSurfaceCoat(),
          mode: 'scalesHex',
          intensity: 0.82,
          density: 1.2,
          scaleSize: 0.95,
          tipColor: '#86EFAC',
        },
      };
    },
  },
  {
    id: 'storyBear',
    name: 'Storybook Bear',
    subtitle: 'Cozy big-bellied bear with round ears, broad snout & friendly smile',
    accentHex: '#92400E',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const fur = '#854D27';
      return {
        ...base,
        presetId: 'storyBear',
        ...makeStorybookPearBody(base, fur, '#FDE68A', fur, 1.08),
        extremityTipColor: '#451A03',
        head: {
          startRadius: 0.19,
          midRadius: 0.22,
          endRadius: 0.19,
          curvature: 0.35,
          length: 0.29,
          squashX: 1.1,
          squashZ: 1.04,
          color: fur,
        },
        neck: { startRadius: 0.122, midRadius: 0.114, endRadius: 0.12, curvature: 0.08, length: 0.06, color: fur },
        snoutLength: 0.105,
        snoutWidth: 0.105,
        snoutColor: '#FEF3C7',
        muzzle: createMuzzlePreset('bearBroad', '#FEF3C7'),
        innerEarEnabled: true,
        innerEarScale: 0.68,
        innerEarDepth: 0.42,
        innerEarColor: '#FDE68A',
        noseStyle: 'oval',
        noseSize: 0.032,
        noseScaleX: 1.35,
        noseScaleY: 0.92,
        noseScaleZ: 0.85,
        noseColor: '#1C1917',
        handStyle: 'paw',
        handScale: 1.2,
        footStyle: 'paw',
        footScale: 1.2,
        earStyle: 'squirrelRound',
        earSize: 1.18,
        earColor: fur,
        hairStyle: 'none',
        hairSize: 0.9,
        hairColor: '#63371B',
        tailStyle: 'bunnyCotton',
        tailProfile: { startRadius: 0.07, midRadius: 0.08, endRadius: 0.06, curvature: 0.5, length: 0.2, color: fur },
        eyeFlatness: 0.72,
        eyeSize: 0.044,
        eyeSpacing: 0.082,
        eyeHeight: 0.036,
        irisColor: '#451A03',
        eyelidColor: '#6B3D1F',
        eyebrowColor: '#451A03',
        mouthStyle: 'openSmile',
        mouthSize: 1.05,
        mouthTeethStyle: 'stripsAndCanine',
        surfaceCoat: createFurArchetypePreset('shaggyBear', '#D6A87C'),
      };
    },
  },
  {
    id: 'storyTweety',
    name: 'Chubby Bluebird',
    subtitle: 'Chubby rounded bluebird with cream chest, fat beak, feathered wing-arms & head tufts',
    accentHex: '#3B8DF2',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const blue = '#3B8DF2';
      const deepBlue = '#1E4E8C';
      const cream = '#F5E6C8';
      const orangeFoot = '#E06D2B';
      return {
        ...base,
        presetId: 'storyTweety',
        ...makeStorybookPearBody(base, blue, cream, orangeFoot, 0.96),
        materialFinish: 'clay',
        blendSmoothness: 0.078,
        shoulderWidth: 0.168,
        hipWidth: 0.145,
        legStanceWidth: 0.105,
        armSpreadDeg: -14,
        bellyPatchEnabled: true,
        bellyColor: cream,
        extremityTipColor: orangeFoot,
        torso: {
          startRadius: 0.212,
          midRadius: 0.192,
          endRadius: 0.168,
          curvature: 0.28,
          length: 0.20,
          squashX: 1.14,
          squashZ: 1.06,
          color: blue,
        },
        belly: {
          startRadius: 0.225,
          midRadius: 0.258,
          endRadius: 0.215,
          curvature: 0.62,
          length: 0.23,
          squashX: 1.18,
          squashZ: 1.14,
          color: blue,
        },
        hips: {
          startRadius: 0.195,
          midRadius: 0.222,
          endRadius: 0.175,
          curvature: 0.42,
          length: 0.135,
          squashX: 1.16,
          squashZ: 1.08,
          color: blue,
        },
        head: {
          startRadius: 0.192,
          midRadius: 0.208,
          endRadius: 0.168,
          curvature: 0.44,
          length: 0.245,
          squashX: 1.12,
          squashZ: 1.04,
          color: blue,
        },
        headCrown: {
          startRadius: 0.162,
          midRadius: 0.148,
          endRadius: 0.118,
          curvature: 0.35,
          length: 0.082,
          offsetY: -0.008,
          offsetZ: -0.005,
          squashX: 0.96,
          squashZ: 0.98,
          blendScale: 0.72,
          color: blue,
        },
        headJaw: {
          startRadius: 0.175,
          midRadius: 0.188,
          endRadius: 0.145,
          curvature: 0.38,
          length: 0.088,
          offsetY: 0.018,
          offsetZ: 0.016,
          squashX: 1.24,
          squashZ: 1.04,
          blendScale: 0.78,
          color: blue,
        },
        neck: {
          startRadius: 0.152,
          midRadius: 0.148,
          endRadius: 0.154,
          curvature: 0.05,
          length: 0.032,
          squashX: 1.12,
          squashZ: 1.04,
          color: blue,
        },
        upperArm: {
          startRadius: 0.068,
          midRadius: 0.064,
          endRadius: 0.056,
          curvature: 0.18,
          length: 0.185,
          color: blue,
        },
        lowerArm: {
          startRadius: 0.056,
          midRadius: 0.052,
          endRadius: 0.042,
          curvature: 0.16,
          length: 0.195,
          color: blue,
        },
        upperLeg: {
          startRadius: 0.058,
          midRadius: 0.044,
          endRadius: 0.036,
          curvature: 0.12,
          length: 0.105,
          color: orangeFoot,
        },
        lowerLeg: {
          startRadius: 0.036,
          midRadius: 0.032,
          endRadius: 0.030,
          curvature: 0.04,
          length: 0.095,
          color: orangeFoot,
        },
        snoutLength: 0,
        muzzle: createMuzzlePreset('none', blue),
        beakStyle: 'songbird',
        ...getBeakPresetDefaults('songbird'),
        noseStyle: 'none',
        bellyPatchShape: 'oval',
        bellyPatchTopHeight: 0.15,
        handStyle: 'birdWing',
        handScale: 1.16,
        footStyle: 'claw',
        footScale: 1.06,
        earStyle: 'none',
        hairStyle: 'featherTuft',
        hairSize: 1.08,
        hairColor: deepBlue,
        wingStyle: 'none',
        wingSpan: 0.62,
        wingTilt: 0.2,
        wingFold: 0.18,
        wingColor: blue,
        wingTipColor: '#2563EB',
        tailStyle: 'birdTail',
        tailCurl: -0.45,
        tailProfile: {
          startRadius: 0.048,
          midRadius: 0.058,
          endRadius: 0.042,
          curvature: 0.14,
          length: 0.28,
          color: deepBlue,
        },
        eyeFlatness: 0.72,
        eyeSize: 0.076,
        eyeAspectX: 0.90,
        eyeAspectY: 1.18,
        eyeSpacing: 0.068,
        eyeHeight: 0.036,
        scleraColor: '#F8F6F0',
        pupilStyle: 'round',
        pupilSize: 0.46,
        pupilColor: '#09090B',
        irisColor: '#1E1B4B',
        eyelidColor: blue,
        eyebrowEnabled: true,
        eyebrowExpression: 'friendly',
        eyebrowThickness: 0.015,
        eyebrowColor: '#2563EB',
        mouthStyle: 'none',
        surfaceCoat: createFurArchetypePreset('avianBluebird', '#93C5FD'),
      };
    },
  },
  {
    id: 'storyOwl',
    name: 'Storybook Owl',
    subtitle: 'Plump wise owl with hooked beak, feathered wing-arms, big eyes & tufts',
    accentHex: '#78350F',
    group: 'storybook',
    category: 'animals',
    build: () => {
      const base = createDefaultCharacterDoc();
      const plumage = '#78523A';
      return {
        ...base,
        presetId: 'storyOwl',
        ...makeStorybookPearBody(base, plumage, '#FDE68A', '#D97706', 0.96),
        shoulderHeightOffset: 0.03,
        headHeightOffset: -0.04,
        armSpreadDeg: -8,
        extremityTipColor: '#92400E',
        head: {
          startRadius: 0.195,
          midRadius: 0.22,
          endRadius: 0.192,
          curvature: 0.36,
          length: 0.27,
          squashX: 1.14,
          squashZ: 0.98,
          color: plumage,
        },
        neck: { startRadius: 0.135, midRadius: 0.13, endRadius: 0.138, curvature: 0, length: 0.02, color: plumage },
        snoutLength: 0,
        muzzle: createMuzzlePreset('none', plumage),
        beakStyle: 'owl',
        ...getBeakPresetDefaults('owl'),
        noseStyle: 'none',
        bellyPatchShape: 'chestBib',
        bellyPatchTopHeight: 0.42,
        handStyle: 'birdWing',
        handScale: 1.12,
        footStyle: 'claw',
        footScale: 1.05,
        earStyle: 'catFoxTriangle',
        earSize: 0.95,
        earTilt: 0.35,
        earColor: '#5C3D2B',
        hairStyle: 'featherTuft',
        hairSize: 0.95,
        hairColor: '#5C3D2B',
        wingStyle: 'none',
        wingSpan: 0.64,
        wingTilt: 0.18,
        wingFold: 0.25,
        wingColor: '#63422E',
        wingTipColor: plumage,
        tailStyle: 'birdTail',
        tailCurl: -0.35,
        tailProfile: { startRadius: 0.055, midRadius: 0.065, endRadius: 0.045, curvature: 0.1, length: 0.32, color: '#5C3D2B' },
        eyeFlatness: 0.86,
        eyeSize: 0.068,
        eyeAspectX: 1.04,
        eyeAspectY: 1.04,
        eyeSpacing: 0.086,
        eyeHeight: 0.028,
        irisColor: '#F59E0B',
        pupilStyle: 'round',
        eyelidColor: '#5C3D2B',
        eyebrowEnabled: true,
        eyebrowExpression: 'determined',
        eyebrowThickness: 0.016,
        eyebrowColor: '#452A1B',
        mouthStyle: 'none',
        surfaceCoat: createFurArchetypePreset('plushDowny', '#FEF3C7'),
      };
    },
  },

  // ---- CLASSIC HEROES & FANTASY ----
  {
    id: 'adventurer',
    name: 'Adventurer Hero',
    subtitle: 'Stylized clay hero with 5-finger hands & expressive eyes',
    accentHex: '#3B82F6',
    group: 'hero',
    category: 'humans',
    build: () => createDefaultCharacterDoc(),
  },
  {
    id: 'forestElf',
    name: 'Forest Elf',
    subtitle: 'Slender curves, long pointed elf ears & arched brows',
    accentHex: '#20B46A',
    group: 'hero',
    category: 'humans',
    build: () => {
      const base = createDefaultCharacterDoc();
      return {
        ...base,
        presetId: 'forestElf',
        materialFinish: 'toonSatin',
        blendSmoothness: 0.062,
        shoulderWidth: 0.19,
        hipWidth: 0.11,
        armSpreadDeg: 30,
        head: { ...base.head, startRadius: 0.138, midRadius: 0.175, endRadius: 0.148, length: 0.27, color: '#F6D6BA' },
        neck: { ...base.neck, startRadius: 0.074, midRadius: 0.064, endRadius: 0.068, curvature: 0.02, length: 0.125, color: '#F2CEAF' },
        torso: { ...base.torso, startRadius: 0.125, midRadius: 0.155, endRadius: 0.138, length: 0.36, color: '#1F9D63' },
        belly: { ...base.belly, startRadius: 0.115, midRadius: 0.122, endRadius: 0.125, color: '#15803D' },
        hips: { ...base.hips, startRadius: 0.118, midRadius: 0.132, endRadius: 0.115, color: '#3F2E21' },
        upperArm: { ...base.upperArm, startRadius: 0.052, midRadius: 0.044, endRadius: 0.038, length: 0.29, color: '#1F9D63' },
        lowerArm: { ...base.lowerArm, startRadius: 0.04, midRadius: 0.038, endRadius: 0.03, length: 0.27, color: '#F6D6BA' },
        upperLeg: { ...base.upperLeg, startRadius: 0.076, midRadius: 0.066, endRadius: 0.05, length: 0.38, color: '#3F2E21' },
        lowerLeg: { ...base.lowerLeg, startRadius: 0.05, midRadius: 0.046, endRadius: 0.035, length: 0.37, color: '#5C4033' },
        earStyle: 'elfPointed',
        earSize: 1.45,
        earTilt: 0.28,
        earColor: '#F6D6BA',
        hairStyle: 'ponytail',
        hairColor: '#F5C451',
        irisColor: '#10B981',
        eyebrowExpression: 'determined',
        eyebrowColor: '#B48322',
        eyelidColor: '#E5BFA0',
        snoutColor: '#F6D6BA',
      };
    },
  },
  {
    id: 'pocketCritter',
    name: 'Pocket Critter',
    subtitle: 'Plump clay monster-pal with round paws & bulb tail',
    accentHex: '#F59E0B',
    group: 'hero',
    category: 'creatures',
    build: () => {
      const base = createDefaultCharacterDoc();
      return {
        ...base,
        presetId: 'pocketCritter',
        materialFinish: 'clay',
        blendSmoothness: 0.09,
        shoulderWidth: 0.19,
        hipWidth: 0.15,
        armSpreadDeg: 36,
        legStanceWidth: 0.145,
        snoutLength: 0.068,
        snoutWidth: 0.10,
        snoutColor: '#FCD34D',
        muzzle: createMuzzlePreset('catWhiskerPad', '#FCD34D'),
        noseStyle: 'triangleAnimal',
        noseSize: 0.018,
        noseColor: '#1F2937',
        bellyPatchEnabled: true,
        bellyColor: '#FEF3C7',
        extremityTipColor: '#92400E',
        head: { startRadius: 0.22, midRadius: 0.255, endRadius: 0.2, curvature: 0.42, length: 0.32, squashX: 1.12, squashZ: 1.05, color: '#F59E0B' },
        neck: { startRadius: 0.12, midRadius: 0.11, endRadius: 0.125, curvature: 0.15, length: 0.05, color: '#F59E0B' },
        torso: { startRadius: 0.19, midRadius: 0.225, endRadius: 0.195, curvature: 0.45, length: 0.28, squashX: 1.12, squashZ: 1.04, color: '#F59E0B' },
        belly: { startRadius: 0.18, midRadius: 0.215, endRadius: 0.19, curvature: 0.45, length: 0.2, squashX: 1.1, squashZ: 1.08, color: '#FDE68A' },
        hips: { startRadius: 0.18, midRadius: 0.195, endRadius: 0.16, curvature: 0.35, length: 0.14, squashX: 1.12, squashZ: 1.02, color: '#D97706' },
        upperArm: { startRadius: 0.068, midRadius: 0.062, endRadius: 0.054, curvature: 0.32, length: 0.18, color: '#F59E0B' },
        lowerArm: { startRadius: 0.055, midRadius: 0.052, endRadius: 0.046, curvature: 0.28, length: 0.16, color: '#FBBF24' },
        upperLeg: { startRadius: 0.11, midRadius: 0.095, endRadius: 0.072, curvature: 0.48, length: 0.22, color: '#F59E0B' },
        lowerLeg: { startRadius: 0.072, midRadius: 0.062, endRadius: 0.052, curvature: 0.22, length: 0.18, color: '#D97706' },
        handStyle: 'paw',
        handScale: 1.15,
        footStyle: 'paw',
        footScale: 1.18,
        tailStyle: 'bulbTip',
        tailCurl: 0.65,
        tailProfile: { startRadius: 0.08, midRadius: 0.055, endRadius: 0.032, curvature: 0.1, length: 0.54, color: '#D97706' },
        earStyle: 'animalPerk',
        earSize: 1.35,
        earTilt: 0.25,
        earColor: '#F59E0B',
        hairStyle: 'curlSwirl',
        hairColor: '#FEF3C7',
        whiskerPairs: 2,
        whiskerLength: 0.15,
        whiskerColor: '#78350F',
        eyeFlatness: 0.92,
        eyeSize: 0.062,
        eyeAspectX: 1.0,
        eyeAspectY: 1.08,
        eyeSpacing: 0.105,
        eyeHeight: 0.035,
        irisColor: '#92400E',
        pupilStyle: 'starry',
        eyelidColor: '#D97706',
        eyebrowEnabled: false,
        mouthStyle: 'openSmile',
      };
    },
  },
  {
    id: 'alienExplorer',
    name: 'Alien Explorer',
    subtitle: '4-eyed starfarer with extra arms, antennae & sleek limbs',
    accentHex: '#7C5CFF',
    group: 'hero',
    category: 'creatures',
    build: () => {
      const base = createDefaultCharacterDoc();
      return {
        ...base,
        presetId: 'alienExplorer',
        materialFinish: 'glossySlime',
        blendSmoothness: 0.068,
        shoulderWidth: 0.185,
        hipWidth: 0.105,
        armSpreadDeg: 38,
        snoutLength: 0,
        muzzle: createMuzzlePreset('none', '#5EEAD4'),
        noseStyle: 'none',
        extremityTipColor: '#0F766E',
        head: { startRadius: 0.13, midRadius: 0.21, endRadius: 0.23, curvature: 0.3, length: 0.34, squashX: 0.96, squashZ: 1.08, color: '#2DD4BF' },
        neck: { startRadius: 0.068, midRadius: 0.058, endRadius: 0.064, curvature: -0.05, length: 0.145, color: '#14B8A6' },
        torso: { startRadius: 0.12, midRadius: 0.145, endRadius: 0.12, curvature: 0.05, length: 0.33, squashX: 1.14, squashZ: 0.85, color: '#6366F1' },
        belly: { startRadius: 0.11, midRadius: 0.115, endRadius: 0.115, curvature: -0.05, length: 0.22, color: '#4F46E5' },
        hips: { startRadius: 0.11, midRadius: 0.125, endRadius: 0.11, curvature: 0.08, length: 0.15, color: '#312E81' },
        upperArm: { startRadius: 0.046, midRadius: 0.038, endRadius: 0.032, curvature: -0.1, length: 0.29, color: '#2DD4BF' },
        lowerArm: { startRadius: 0.035, midRadius: 0.034, endRadius: 0.028, curvature: 0.0, length: 0.28, color: '#5EEAD4' },
        upperLeg: { startRadius: 0.072, midRadius: 0.06, endRadius: 0.045, curvature: -0.1, length: 0.36, color: '#312E81' },
        lowerLeg: { startRadius: 0.048, midRadius: 0.042, endRadius: 0.032, curvature: -0.18, length: 0.38, color: '#14B8A6' },
        handStyle: 'fingers3',
        footStyle: 'claw',
        extraArmsEnabled: true,
        extraArmHeightOffset: -0.16,
        extraArmProfile: { startRadius: 0.04, midRadius: 0.034, endRadius: 0.028, curvature: 0.0, length: 0.44, color: '#2DD4BF' },
        earStyle: 'antennae',
        earSize: 1.25,
        earColor: '#A855F7',
        hairStyle: 'none',
        eyeCount: 4,
        eyeFlatness: 0.96,
        eyeSize: 0.054,
        eyeAspectX: 0.9,
        eyeAspectY: 1.24,
        eyeSpacing: 0.085,
        eyeHeight: 0.02,
        irisColor: '#A855F7',
        pupilStyle: 'glow',
        scleraColor: '#0F172A',
        pupilColor: '#E879F9',
        eyelidColor: '#14B8A6',
        eyelidRestHeight: 0.22,
        eyebrowEnabled: false,
        mouthStyle: 'smirk',
        mouthColor: '#115E59',
      };
    },
  },
  {
    id: 'hornedMonster',
    name: 'Horned Monster',
    subtitle: 'Broad shoulders, ram horns, dragon wings, claws & hoofs',
    accentHex: '#EF4444',
    group: 'hero',
    category: 'creatures',
    build: () => {
      const base = createDefaultCharacterDoc();
      return {
        ...base,
        presetId: 'hornedMonster',
        materialFinish: 'velvetCreature',
        blendSmoothness: 0.085,
        shoulderWidth: 0.28,
        hipWidth: 0.145,
        armSpreadDeg: 34,
        legStanceWidth: 0.155,
        snoutLength: 0.105,
        snoutWidth: 0.115,
        snoutColor: '#B91C1C',
        muzzle: createMuzzlePreset('dogSnout', '#B91C1C'),
        noseStyle: 'wideSnoutNose',
        noseSize: 0.028,
        noseColor: '#1C1917',
        bellyPatchEnabled: true,
        bellyColor: '#FCA5A5',
        extremityTipColor: '#1E1B18',
        head: { startRadius: 0.175, midRadius: 0.195, endRadius: 0.155, curvature: 0.18, length: 0.27, squashX: 1.08, squashZ: 1.12, color: '#DC2626' },
        neck: { startRadius: 0.132, midRadius: 0.122, endRadius: 0.128, curvature: 0.1, length: 0.08, color: '#B91C1C' },
        torso: { startRadius: 0.195, midRadius: 0.245, endRadius: 0.22, curvature: 0.3, length: 0.36, squashX: 1.32, squashZ: 0.96, color: '#DC2626' },
        belly: { startRadius: 0.175, midRadius: 0.185, endRadius: 0.18, curvature: 0.15, length: 0.22, color: '#B91C1C' },
        hips: { startRadius: 0.16, midRadius: 0.17, endRadius: 0.145, curvature: 0.18, length: 0.16, squashX: 1.16, squashZ: 0.95, color: '#7F1D1D' },
        upperArm: { startRadius: 0.096, midRadius: 0.084, endRadius: 0.068, curvature: 0.28, length: 0.31, color: '#DC2626' },
        lowerArm: { startRadius: 0.072, midRadius: 0.078, endRadius: 0.056, curvature: 0.35, length: 0.29, color: '#B91C1C' },
        upperLeg: { startRadius: 0.125, midRadius: 0.102, endRadius: 0.068, curvature: 0.42, length: 0.34, color: '#991B1B' },
        lowerLeg: { startRadius: 0.068, midRadius: 0.06, endRadius: 0.048, curvature: -0.15, length: 0.33, color: '#7F1D1D' },
        handStyle: 'claw',
        handScale: 1.18,
        footStyle: 'hoof',
        footScale: 1.15,
        tailStyle: 'dragonTail',
        tailCurl: 0.45,
        tailProfile: { startRadius: 0.082, midRadius: 0.056, endRadius: 0.024, curvature: -0.1, length: 0.65, color: '#991B1B' },
        earStyle: 'bat',
        earSize: 1.15,
        earColor: '#B91C1C',
        hornCount: 2,
        hornStyle: 'ramSpiral',
        hornLength: 0.32,
        hornThickness: 0.055,
        hornColor: '#E7E5E4',
        wingStyle: 'dragon',
        wingSpan: 0.78,
        wingTilt: 0.32,
        wingColor: '#7F1D1D',
        wingTipColor: '#450A0A',
        hairStyle: 'mohawk',
        hairColor: '#292524',
        eyeFlatness: 0.85,
        eyeSize: 0.048,
        eyeSpacing: 0.086,
        irisColor: '#F59E0B',
        pupilStyle: 'catSlit',
        scleraColor: '#FEF3C7',
        eyelidColor: '#991B1B',
        eyelidRestHeight: 0.28,
        eyebrowEnabled: true,
        eyebrowExpression: 'determined',
        eyebrowTiltDeg: -24,
        eyebrowThickness: 0.018,
        eyebrowColor: '#292524',
        mouthStyle: 'openSmile',
        mouthSize: 1.05,
        mouthTeethStyle: 'canine',
        mouthColor: '#450A0A',
      };
    },
  },
];

export function createCharacterPresetDoc(id: CharacterPresetId): CharacterMakerDoc {
  const saved = getSavedCharacterSpeciesDefault(id);
  if (saved) {
    return { ...saved, presetId: id };
  }
  const found = CHARACTER_PRESETS.find((p) => p.id === id) ?? CHARACTER_PRESETS[0];
  return found.build();
}

function tupleVec(v: THREE.Vector3): [number, number, number] {
  return [v.x, v.y, v.z];
}

function expressionTiltOffset(expr: CharacterEyebrowExpression): number {
  switch (expr) {
    case 'determined':
      return -18;
    case 'friendly':
      return 12;
    case 'surprised':
      return 8;
    case 'sly':
      return -10;
    default:
      return 0;
  }
}

/** Creates a smooth tube with hemispherical sphere end-caps so eyebrows & closed mouths never look chopped off */
function createRoundedCurveMesh(
  points: THREE.Vector3[],
  radius: number,
  mat: THREE.Material,
  tubularSegs = 14
): THREE.Group {
  const group = new THREE.Group();
  const r = Math.max(0.0035, radius);
  const curve = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegs, r, 10, false), mat);
  tube.castShadow = true;
  group.add(tube);

  const capGeo = new THREE.SphereGeometry(r * 1.02, 10, 8);
  const capStart = new THREE.Mesh(capGeo, mat);
  capStart.position.copy(points[0]);
  group.add(capStart);

  const capEnd = new THREE.Mesh(capGeo, mat);
  capEnd.position.copy(points[points.length - 1]);
  group.add(capEnd);

  return group;
}

function createArchBrowGroup(
  width: number,
  archHeight: number,
  thickness: number,
  mat: THREE.Material
): THREE.Group {
  const halfW = Math.max(0.018, width * 0.5);
  const pts = [
    new THREE.Vector3(-halfW, 0, -halfW * 0.14),
    new THREE.Vector3(-halfW * 0.45, archHeight * 0.85, 0),
    new THREE.Vector3(0, archHeight, halfW * 0.06),
    new THREE.Vector3(halfW * 0.45, archHeight * 0.85, 0),
    new THREE.Vector3(halfW, 0, -halfW * 0.14),
  ];
  return createRoundedCurveMesh(pts, thickness, mat, 14);
}

/**
 * Builds a high-resolution, eye-contour-following supraorbital brow ridge mesh for a single eye slot.
 * Forms a crisp, thin overhanging brow lip around the upper arc of the eye and smoothly tapers
 * back into the forehead, nose bridge, and temple via SDF surface conformance.
 */
function buildSculptedBrowRidgeMesh(opts: {
  slotSide: 'left' | 'right' | 'center';
  r: number;
  ex: number;
  ey: number;
  ez: number;
  eyelidEnabled: boolean;
  cfg: CharacterBrowRidgeSideConfig;
  headColorHex: string;
  eyeSocket: THREE.Object3D;
  headWorldInverse: THREE.Matrix4;
  headInteriorCenter: THREE.Vector3;
  evaluator: SdfFieldEvaluator;
  boundsMinY: number;
  material: THREE.Material;
  slotIndex: number;
}): THREE.Mesh | null {
  const {
    slotSide,
    r,
    ex,
    ey,
    ez,
    eyelidEnabled,
    cfg,
    headColorHex,
    eyeSocket,
    headWorldInverse,
    headInteriorCenter,
    evaluator,
    boundsMinY,
    material,
    slotIndex,
  } = opts;
  if (!cfg.enabled || r <= 0.004) return null;

  const bSize = THREE.MathUtils.clamp(cfg.size, 0.65, 1.65);
  const bDepth = THREE.MathUtils.clamp(cfg.depth, 0.1, 2.5);
  const bPosY = THREE.MathUtils.clamp(cfg.posY, -0.05, 0.05);
  const bThickness = THREE.MathUtils.clamp(cfg.thickness, 0.25, 2.2);
  const bEdgeThick = THREE.MathUtils.clamp(cfg.edgeThickness ?? 1.0, 0.15, 2.4);
  const bWidth = THREE.MathUtils.clamp(cfg.width ?? 1.0, 0.6, 1.85);
  const bSpan = THREE.MathUtils.clamp(cfg.span, 0.4, 1.7);
  const bBackTaper = THREE.MathUtils.clamp(cfg.backTaper, 0.3, 2.2);
  const bTipTaper = THREE.MathUtils.clamp(cfg.tipTaper, 0.2, 1.8);
  const bSharpness = THREE.MathUtils.clamp(cfg.sharpness, 0.0, 1.0);
  const bTiltDeg = THREE.MathUtils.clamp(cfg.tiltDeg, -35, 35);

  const arcSegs = 40;
  const profSegs = 22;

  // Sweep around the upper contour of the eye in eyeSocket local XY (PI/2 = straight up)
  const tiltShiftSign = slotSide === 'center' ? 0 : slotSide === 'left' ? -1 : 1;
  const centerTheta = Math.PI * 0.5 + THREE.MathUtils.degToRad(bTiltDeg) * 0.65 * tiltShiftSign;
  const halfArcInner = Math.min(Math.PI * 0.66, Math.PI * (slotSide === 'center' ? 0.44 : 0.41) * bSpan);
  const halfArcOuter = Math.min(Math.PI * 0.72, Math.PI * (slotSide === 'center' ? 0.44 : 0.47) * bSpan);

  // Keep theta ascending so counter-clockwise winding is identical for left, right & center eyes
  const thetaStart = centerTheta - (slotSide === 'left' ? halfArcOuter : halfArcInner);
  const thetaEnd = centerTheta + (slotSide === 'left' ? halfArcInner : halfArcOuter);

  const hugScale = 0.90 + (bSize - 0.65) * 0.48; // 1.0 -> ~1.068 (hugs eyeball/eyelid rim closely)
  const taperExp = THREE.MathUtils.lerp(0.32, 1.65, THREE.MathUtils.clamp((bTipTaper - 0.2) / 1.6, 0, 1));
  const crestExp = Math.max(0.3, taperExp * 0.75);

  const lipThickBase = r * 0.125 * bThickness;
  const endRollBase = r * 0.145 * Math.pow(bThickness, 0.45) * bEdgeThick;
  const zAnchor = ez * 0.08;
  const overhangBase = (ez * 0.38 + r * 0.20) * bDepth;
  const skirtRadBase = r * (0.14 + 0.24 * bBackTaper);
  const skirtBackZBase = ez * 0.40 + r * (0.32 + 0.48 * bBackTaper);

  const ridgeCol = new THREE.Color(cfg.color || headColorHex);
  const headCol = new THREE.Color(headColorHex);
  const vertCol = new THREE.Color();

  eyeSocket.updateMatrixWorld(true);
  const socketToWorld = eyeSocket.matrixWorld;
  const eyeCenterWorld = new THREE.Vector3(0, 0, 0).applyMatrix4(socketToWorld);
  const eyeFwdWorld = new THREE.Vector3(0, 0, 1)
    .transformDirection(socketToWorld)
    .normalize();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const localPt = new THREE.Vector3();
  const worldPt = new THREE.Vector3();
  const projPt = new THREE.Vector3();
  const surfNormal = new THREE.Vector3();

  // Smooth cross-section parameter distribution with generous sampling around the curved hooded end
  const vSamples: number[] = [];
  for (let iv = 0; iv <= profSegs; iv++) {
    const rawV = iv / profSegs;
    const biased = rawV + 0.04 * Math.sin(rawV * Math.PI * 2);
    vSamples.push(THREE.MathUtils.clamp(biased, 0, 1));
  }

  for (let iu = 0; iu <= arcSegs; iu++) {
    const u = iu / arcSegs;
    const theta = THREE.MathUtils.lerp(thetaStart, thetaEnd, u);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const env = Math.pow(Math.max(0, Math.sin(Math.PI * u)), taperExp);
    const crestEnv = Math.pow(Math.max(0, Math.sin(Math.PI * u)), crestExp);
    const rollEnv = Math.pow(Math.max(0, Math.sin(Math.PI * u)), Math.max(0.24, crestExp * 0.52));

    // Subtle medial-vs-lateral tilt shear on Y for expressive brow slant
    const isMedialToLateral =
      slotSide === 'left' ? 1 - u * 2 : slotSide === 'right' ? u * 2 - 1 : 0;
    const tiltLiftY =
      slotSide === 'center'
        ? 0
        : isMedialToLateral * Math.sin(THREE.MathUtils.degToRad(bTiltDeg)) * r * 0.22;

    // Horizontal widening: expands past the outer edge cleanly while keeping inner bridge balanced
    const outerBlend =
      slotSide === 'center'
        ? 1.0
        : THREE.MathUtils.smoothstep(slotSide === 'left' ? cosT : -cosT, -0.45, 0.45);
    const xScale =
      bWidth >= 1.0
        ? 1 + (bWidth - 1) * THREE.MathUtils.lerp(0.55, 1.25, outerBlend)
        : bWidth;
    const radScaleX =
      bWidth >= 1.0
        ? 1 + (bWidth - 1) * THREE.MathUtils.lerp(0.5, 1.15, outerBlend)
        : bWidth;

    const baseX = cosT * ex * hugScale * xScale;
    const baseY = sinT * ey * hugScale + bPosY + tiltLiftY;

    // Ellipse outward normal in XY (with horizontal width stretch applied)
    const rNx = (cosT / Math.max(0.005, ex)) * radScaleX;
    const rNy = sinT / Math.max(0.005, ey);
    const nLen = Math.hypot(rNx, rNy) || 1;
    const nx = rNx / nLen;
    const ny = rNy / nLen;

    const lipThick = lipThickBase * (0.14 + 0.86 * env);
    const endRoll = endRollBase * (0.28 + 0.72 * rollEnv);
    const crestZ = zAnchor + overhangBase * crestEnv;
    const skirtRad = skirtRadBase * (0.18 + 0.82 * env);
    const skirtBackZ = skirtBackZBase * (0.28 + 0.72 * env);

    const backLimitZ = zAnchor - ez * 0.24;
    const soffitZ = Math.max(backLimitZ + 0.002, crestZ - endRoll * 1.05);
    const socketZ = Math.min(soffitZ - Math.max(ez * 0.14, endRoll * 0.45), zAnchor - ez * 0.34);

    // 7-station anatomical cross-section curve:
    // (0) socket inner tuck -> (1) under-brow soffit -> (2) lower-front curved lip ->
    // (3) upper-front rounded hood end -> (4) rounded top shoulder -> (5) mid ramp -> (6) skull merge
    const profCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-Math.max(lipThick * 0.35, endRoll * 0.40), socketZ, 0.35),
        new THREE.Vector3(endRoll * 0.05, soffitZ, 0.0),
        new THREE.Vector3(
          endRoll * (0.34 - 0.10 * bSharpness),
          Math.max(soffitZ + 0.001, crestZ - endRoll * 0.14),
          0.0
        ),
        new THREE.Vector3(
          endRoll * (1.08 - 0.16 * bSharpness) + lipThick * 0.28,
          Math.max(soffitZ + 0.0015, crestZ - endRoll * 0.10),
          0.0
        ),
        new THREE.Vector3(
          endRoll * 1.38 + lipThick * (0.72 - 0.18 * bSharpness) + skirtRad * 0.18,
          THREE.MathUtils.lerp(
            crestZ - endRoll * 0.35,
            zAnchor - skirtBackZ * 0.45,
            0.35 + 0.15 * bSharpness
          ),
          0.22
        ),
        new THREE.Vector3(
          endRoll * 1.25 + lipThick * 0.75 + skirtRad * 0.62,
          zAnchor - skirtBackZ * 0.80,
          0.72
        ),
        new THREE.Vector3(endRoll * 1.15 + lipThick * 0.75 + skirtRad, zAnchor - skirtBackZ, 1.0),
      ],
      false,
      'centripetal',
      0.45
    );

    const endSink = Math.pow(1 - env, 1.4);

    for (let iv = 0; iv <= profSegs; iv++) {
      const v = vSamples[iv];
      const pt = profCurve.getPoint(v);
      const radOff = pt.x;
      const zOff = pt.y;
      const skullBlend = THREE.MathUtils.clamp(pt.z, 0, 1);

      let lx = baseX + nx * radOff * radScaleX;
      let ly = baseY + ny * radOff;
      let lz = zOff;

      // Guard against clipping into eyeball/eyelid shell on the front-facing brow lip
      if (v <= 0.54 && lz > -0.20 * ez) {
        const shellGuardMult = eyelidEnabled ? 1.092 : 1.032;
        const rxGuard = Math.max(0.005, ex * shellGuardMult);
        const ryGuard = Math.max(0.005, ey * shellGuardMult);
        const rzGuard = Math.max(0.005, ez * shellGuardMult);
        const qx = lx / rxGuard;
        const qy = ly / ryGuard;
        const qz = Math.max(0, lz) / rzGuard;
        const dEye = Math.hypot(qx, qy, qz);
        if (dEye < 1.006 && dEye > 1e-5) {
          const push = 1.006 / dEye;
          lx = qx * push * rxGuard;
          ly = qy * push * ryGuard;
          if (lz > 0) lz = qz * push * rzGuard;
        }
      }

      localPt.set(lx, ly, lz);
      worldPt.copy(localPt).applyMatrix4(socketToWorld);

      const alpha = Math.max(skullBlend, endSink);
      if (alpha > 0.004) {
        // Sphere-trace / Newton project onto the smooth head SDF surface
        projPt.copy(worldPt);
        // Bias initial search slightly backward toward skull behind protruding eyes
        const eyeDist = worldPt.distanceTo(eyeCenterWorld);
        if (eyeDist < r * 1.8) {
          projPt.addScaledVector(eyeFwdWorld, -r * 0.16 * alpha);
        }
        let dLast = evaluator.evaluate(projPt.x, projPt.y, projPt.z);
        for (let stepIdx = 0; stepIdx < 8; stepIdx++) {
          if (Math.abs(dLast) < 0.0004) break;
          const [gx, gy, gz] = evaluator.evaluateNormal(projPt.x, projPt.y, projPt.z, 0.005);
          const step = THREE.MathUtils.clamp(dLast, -0.035, 0.035);
          projPt.x -= gx * step;
          projPt.y -= gy * step;
          projPt.z -= gz * step;
          dLast = evaluator.evaluate(projPt.x, projPt.y, projPt.z);
        }
        // Fallback: if still outside the head SDF (e.g., high protruding gecko eye above crown),
        // march toward headInteriorCenter until crossing the skull surface, then refine.
        if (dLast > 0.002) {
          const toCenter = headInteriorCenter.clone().sub(projPt);
          const distC = toCenter.length();
          if (distC > 1e-4) {
            toCenter.divideScalar(distC);
            const maxRay = Math.min(distC, r * 3.2 + 0.12);
            const samples = 14;
            let prevT = 0;
            let prevD = dLast;
            for (let s = 1; s <= samples; s++) {
              const t = (s / samples) * maxRay;
              const tx = projPt.x + toCenter.x * t;
              const ty = projPt.y + toCenter.y * t;
              const tz = projPt.z + toCenter.z * t;
              const td = evaluator.evaluate(tx, ty, tz);
              if (td <= 0) {
                const frac = prevD / Math.max(1e-5, prevD - td);
                const hitT = THREE.MathUtils.lerp(prevT, t, THREE.MathUtils.clamp(frac, 0, 1));
                projPt.addScaledVector(toCenter, hitT);
                for (let refIdx = 0; refIdx < 3; refIdx++) {
                  const rd = evaluator.evaluate(projPt.x, projPt.y, projPt.z);
                  if (Math.abs(rd) < 0.0004) break;
                  const [gx, gy, gz] = evaluator.evaluateNormal(projPt.x, projPt.y, projPt.z, 0.005);
                  projPt.x -= gx * THREE.MathUtils.clamp(rd, -0.02, 0.02);
                  projPt.y -= gy * THREE.MathUtils.clamp(rd, -0.02, 0.02);
                  projPt.z -= gz * THREE.MathUtils.clamp(rd, -0.02, 0.02);
                }
                break;
              }
              prevT = t;
              prevD = td;
            }
          }
        }
        const [snx, sny, snz] = evaluator.evaluateNormal(projPt.x, projPt.y, projPt.z, 0.005);
        surfNormal.set(snx, sny, snz).normalize();

        const targetHeight = THREE.MathUtils.lerp(
          lipThick * 0.24 * env,
          -0.0075,
          Math.pow(alpha, 1.25)
        );
        projPt.addScaledVector(surfNormal, targetHeight);

        // Guard against wild outliers while allowing protruding eyes to reach the skull cleanly
        const maxTravel = Math.max(r * 3.5, 0.18);
        const travel = projPt.distanceTo(worldPt);
        if (travel > maxTravel && travel > 1e-5) {
          projPt.lerpVectors(worldPt, projPt, maxTravel / travel);
        }

        worldPt.lerp(projPt, alpha);
      }

      // Compute seamless body-matched UVs from bind-pose world position
      const radialXZ = Math.hypot(worldPt.x, worldPt.z);
      const uAz = Math.abs(Math.atan2(worldPt.x, worldPt.z)) / Math.PI;
      const uPlanar = 0.5 + THREE.MathUtils.clamp(worldPt.x * 1.8, -0.5, 0.5);
      const poleBlend = THREE.MathUtils.smoothstep(radialXZ, 0.015, 0.08);
      const uvU = THREE.MathUtils.lerp(uPlanar, uAz, poleBlend);
      const uvV = (worldPt.y - boundsMinY) * 1.35 + (1 - poleBlend) * Math.abs(worldPt.z) * 0.6;
      uvs.push(uvU, uvV);

      vertCol.copy(ridgeCol).lerp(headCol, Math.pow(alpha, 1.35));
      colors.push(vertCol.r, vertCol.g, vertCol.b);

      // Convert bind-pose world coordinate into headBone local space
      worldPt.applyMatrix4(headWorldInverse);
      positions.push(worldPt.x, worldPt.y, worldPt.z);
    }
  }

  const stride = profSegs + 1;
  for (let iu = 0; iu < arcSegs; iu++) {
    for (let iv = 0; iv < profSegs; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = iu * stride + (iv + 1);
      const d = (iu + 1) * stride + (iv + 1);
      indices.push(a, c, d, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `CharBrowRidge_${slotIndex}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a disc/ellipse mesh projected directly onto the front (+Z) dome of a concentric
 * sphere of radius `shellRadius` so eye layers (iris, pupil, catchlights) always hug the
 * sclera surface cleanly at any pupil size or eye flatness.
 */
function createConformingSphereDiscGeometry(
  rx: number,
  ry: number,
  shellRadius: number,
  radialSegs = 28,
  ringSegs = 8,
  offsetX = 0,
  offsetY = 0
): THREE.BufferGeometry {
  const maxR = shellRadius * 0.965;
  const clampToDisc = (px: number, py: number): [number, number] => {
    const dist = Math.hypot(px, py);
    if (dist > maxR && dist > 1e-6) {
      const s = maxR / dist;
      return [px * s, py * s];
    }
    return [px, py];
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVertex = (rawX: number, rawY: number, u: number, v: number) => {
    const [x, y] = clampToDisc(rawX, rawY);
    const z = Math.sqrt(Math.max(0.0004, shellRadius * shellRadius - x * x - y * y));
    positions.push(x, y, z);
    const invLen = 1 / Math.max(1e-6, Math.hypot(x, y, z));
    normals.push(x * invLen, y * invLen, z * invLen);
    uvs.push(u, v);
  };

  pushVertex(offsetX, offsetY, 0.5, 0.5);

  const ringStride = radialSegs + 1;
  for (let ring = 1; ring <= ringSegs; ring++) {
    const t = ring / ringSegs;
    for (let seg = 0; seg <= radialSegs; seg++) {
      const theta = (seg / radialSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      pushVertex(
        offsetX + rx * t * cosT,
        offsetY + ry * t * sinT,
        0.5 + 0.5 * t * cosT,
        0.5 + 0.5 * t * sinT
      );
    }
  }

  for (let seg = 0; seg < radialSegs; seg++) {
    indices.push(0, 1 + seg, 1 + seg + 1);
  }

  for (let ring = 1; ring < ringSegs; ring++) {
    const rowA = 1 + (ring - 1) * ringStride;
    const rowB = 1 + ring * ringStride;
    for (let seg = 0; seg < radialSegs; seg++) {
      const a = rowA + seg;
      const b = rowB + seg;
      const c = rowB + seg + 1;
      const d = rowA + seg + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function evalBeakThickness(t: number, rootT: number, midT: number, tipT: number): number {
  if (t <= 0.5) {
    const u = THREE.MathUtils.smoothstep(t / 0.5, 0, 1);
    return THREE.MathUtils.lerp(rootT, midT, u);
  }
  const u = THREE.MathUtils.smoothstep((t - 0.5) / 0.5, 0, 1);
  return THREE.MathUtils.lerp(midT, tipT, u);
}

/**
 * Builds a single continuous lofted bird mandible (upper or lower) with directional thickness
 * (upper thickens upward along its culmen arch; lower thickens shallower/flatter downward),
 * full-length root-to-tip hook curvature, and adjustable flat mating joins.
 */
function createLoftedMandibleGeometry(opts: {
  isUpper: boolean;
  style: CharacterBeakStyle;
  L: number;
  W: number;
  H: number;
  hook: number;
  rootThick: number;
  midThick: number;
  tipThick: number;
  joinFlatness: number;
}): THREE.BufferGeometry {
  const { isUpper, style, L, W, H, hook, rootThick, midThick, tipThick, joinFlatness } = opts;

  const lengthSegs = 28;
  const ringSegs = 28;

  const isHookOverhang =
    isUpper && (style === 'songbird' || style === 'owl' || style === 'eagleHawk' || style === 'pelican');
  const lowerLenRatio =
    style === 'storkCrane'
      ? 0.96
      : style === 'duck'
        ? 0.92
        : style === 'pelican'
          ? 0.94
          : hook > 0.15
            ? THREE.MathUtils.lerp(0.92, 0.74, THREE.MathUtils.clamp((hook - 0.15) / 0.9, 0, 1))
            : 0.92;
  const mandibleLen = isUpper ? L : L * lowerLenRatio;

  const evalWidthTaper = (tNorm: number) => {
    if (style === 'duck') {
      return tNorm < 0.72
        ? 1.08 - 0.10 * tNorm
        : Math.max(0.18, (1.08 - 0.072) * Math.cos(((tNorm - 0.72) / 0.28) * Math.PI * 0.44));
    }
    if (style === 'pelican') {
      return tNorm < 0.78
        ? 1.0 - 0.22 * tNorm
        : Math.max(0.16, 0.83 * Math.cos(((tNorm - 0.78) / 0.22) * Math.PI * 0.44));
    }
    if (style === 'storkCrane') {
      return Math.max(0.06, 1.0 - 0.92 * tNorm);
    }
    if (style === 'songbird') {
      return Math.max(0.08, Math.pow(1 - Math.pow(tNorm, 1.32) * 0.92, 0.86));
    }
    return Math.max(0.07, Math.pow(1 - tNorm * 0.92, 0.88));
  };

  // Shared join spine curve in global zNorm in [0..1] starting smoothly right from the root (zNorm = 0)
  const evalSpineY = (zNorm: number) => {
    const clampedZ = THREE.MathUtils.clamp(zNorm, 0, 1);
    const smileWave =
      style === 'songbird'
        ? -0.055 * H * Math.sin(Math.PI * Math.min(1, clampedZ * 1.15))
        : 0;
    // Whole-beak hook bend beginning cleanly from t = 0
    const hookCurve = hook * L * (0.24 * clampedZ + 0.38 * clampedZ * clampedZ);
    return smileWave - hookCurve;
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rootCenter = new THREE.Vector3(0, 0, -0.008);
  const stride = ringSegs + 1;

  for (let iu = 0; iu <= lengthSegs; iu++) {
    const u = iu / lengthSegs;
    const z = u * mandibleLen;
    const zNorm = z / Math.max(0.005, L);

    // Thickness curve along this mandible's full length (0..1)
    const thick = evalBeakThickness(u, rootThick, midThick, tipThick);
    const tipCloseScale = u > 0.94 ? Math.cos(((u - 0.94) / 0.06) * Math.PI * 0.44) : 1.0;

    // Slight natural lateral expansion (16%) when thickness changes, keeping bulk directional (up/down)
    const widthThickFlare = 1 + (thick - 1) * 0.16;
    const lowerWidthMult =
      isUpper
        ? 1.0
        : style === 'duck'
          ? 0.90
          : style === 'pelican'
            ? 0.94
            : 0.85;
    const halfW = Math.max(0.0018, W * evalWidthTaper(u) * lowerWidthMult * widthThickFlare * tipCloseScale);

    // Spine join curve: if upper overhangs beyond lowerLenRatio, smoothly drop its tip further down
    let spineY = evalSpineY(isUpper ? zNorm : zNorm);
    if (!isUpper && hook > 0.08) {
      // Lower mandible stays flush up to lowerLenRatio; tiny natural curve match
      spineY = evalSpineY(zNorm);
    }

    // Ring tangent tilt so thick tips don't shear when hook is deep
    const dzEps = 0.02;
    const dySlope =
      evalSpineY(Math.min(1, zNorm + dzEps)) - evalSpineY(Math.max(0, zNorm - dzEps));
    const dzSpan = (Math.min(1, zNorm + dzEps) - Math.max(0, zNorm - dzEps)) * L;
    const tiltRad = Math.atan2(dySlope, Math.max(1e-4, dzSpan)) * 0.55;
    const cosTilt = Math.cos(tiltRad);
    const sinTilt = Math.sin(tiltRad);

    // Directional heights anchored at the mating join line!
    const heightEnvelope = Math.max(0.11, 1 - Math.pow(u, 1.42) * 0.84);
    const culmenArch =
      isUpper && hook > 0
        ? (0.14 * H + hook * L * 0.09) * Math.sin(Math.PI * Math.pow(u, 0.72))
        : 0;
    const upperCrownH = Math.max(
      0.0018,
      (H * heightEnvelope * thick + culmenArch * (0.55 + 0.45 * thick)) * tipCloseScale
    );

    const lowerBaseScale =
      style === 'pelican' ? 1.15 : style === 'duck' ? 0.46 : style === 'storkCrane' ? 0.62 : 0.56;
    const pelicanPouch =
      !isUpper && style === 'pelican'
        ? H * 0.68 * Math.sin(Math.PI * Math.pow(u, 0.85))
        : 0;
    const lowerChinH = Math.max(
      0.0015,
      (H * lowerBaseScale * heightEnvelope * thick + pelicanPouch) * tipCloseScale
    );

    const domePow =
      style === 'duck' ? 0.24 : style === 'songbird' ? THREE.MathUtils.lerp(0.65, 0.35, u) : 0.55;
    const flatExp = THREE.MathUtils.lerp(0.95, 0.42, joinFlatness);

    // Shift ring slightly so flat join face sits right along spineY (zero overlap when beakOpen=0)
    const joinOffset = isUpper
      ? upperCrownH * (0.04 + 0.30 * (1 - joinFlatness))
      : -lowerChinH * (0.04 + 0.30 * (1 - joinFlatness));

    for (let iv = 0; iv <= ringSegs; iv++) {
      const v = iv / ringSegs;
      const theta = v * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      const lx = c * halfW;
      let lyLocal = 0;

      if (isUpper) {
        if (s >= 0) {
          // Top culmen dome (thickens UPWARD)
          const arch = s * (0.48 + 0.52 * Math.pow(s, domePow));
          lyLocal = arch * upperCrownH;
        } else {
          // Underside mating surface (flattens cleanly when joinFlatness -> 1)
          const absS = -s;
          const underDepth = upperCrownH * (0.04 + 0.30 * (1 - joinFlatness));
          lyLocal = -Math.pow(absS, flatExp) * underDepth;
        }
      } else {
        if (s >= 0) {
          // Topside mating surface of lower mandible (flattens cleanly when joinFlatness -> 1)
          const topDepth = lowerChinH * (0.04 + 0.30 * (1 - joinFlatness));
          lyLocal = Math.pow(s, flatExp) * topDepth;
        } else {
          // Bottom outer chin (flatter, smaller, less bulbous than upper dome)
          const absS = -s;
          const chinPow = style === 'pelican' ? 0.45 : 0.18;
          const chinCurve = absS * (0.68 + 0.32 * Math.pow(absS, chinPow));
          lyLocal = -chinCurve * lowerChinH;
        }
      }

      // Shift by joinOffset so at joinFlatness=1 the flat mating edge rests right at spineY
      const lyUnrotated = lyLocal + joinOffset * (1 - joinFlatness * 0.15);
      // Slight bevel curve for rounded hook overhang lip when tip extends past lower beak
      const tipDropExtra = isHookOverhang && u > lowerLenRatio ? 0 : 0;
      const wy = spineY + tipDropExtra + lyUnrotated * cosTilt;
      const wz = z - lyUnrotated * sinTilt;

      positions.push(lx, wy, wz);
      uvs.push(v, u);
    }
  }

  // Root cap center vertex
  const rootVertIdx = positions.length / 3;
  positions.push(rootCenter.x, rootCenter.y, rootCenter.z);
  uvs.push(0.5, 0);

  // Tip cap center vertex
  const tipZ = mandibleLen + Math.max(0.002, L * 0.025);
  const tipSpineY = evalSpineY(mandibleLen / Math.max(0.005, L));
  const tipVertIdx = positions.length / 3;
  positions.push(0, tipSpineY, tipZ);
  uvs.push(0.5, 1);

  for (let iu = 0; iu < lengthSegs; iu++) {
    for (let iv = 0; iv < ringSegs; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = iu * stride + (iv + 1);
      const d = (iu + 1) * stride + (iv + 1);
      indices.push(a, c, d, a, d, b);
    }
  }

  // Seal root cap (-Z outward)
  for (let iv = 0; iv < ringSegs; iv++) {
    indices.push(rootVertIdx, iv + 1, iv);
  }
  // Seal tip cap (+Z outward)
  const lastRingStart = lengthSegs * stride;
  for (let iv = 0; iv < ringSegs; iv++) {
    indices.push(lastRingStart + iv, lastRingStart + iv + 1, tipVertIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Builds a sculpted 3D bird/duck/owl/eagle/stork/pelican beak aligned along +Z */
function buildBeakGroup(ext: ResolvedCharacterExtras): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CharBeak';
  const matTop = new THREE.MeshStandardMaterial({
    color: ext.beakColor,
    roughness: 0.34,
    metalness: 0.04,
  });
  const matBot = new THREE.MeshStandardMaterial({
    color: ext.beakLowerColor,
    roughness: 0.4,
    metalness: 0.02,
  });

  const L = ext.beakLength;
  const W = ext.beakWidth * 0.5;
  const H = ext.beakHeight * 0.5;
  const hook = ext.beakHook;
  const rootThick = THREE.MathUtils.clamp(ext.beakRootThickness, 0.35, 2.2);
  const midThick = THREE.MathUtils.clamp(ext.beakMidThickness, 0.35, 2.2);
  const tipThick = THREE.MathUtils.clamp(ext.beakTipThickness, 0.35, 2.2);
  const joinFlatness = THREE.MathUtils.clamp(ext.beakJoinFlatness, 0, 1);
  const openFrac = THREE.MathUtils.clamp(ext.beakOpen, 0, 1);
  const style = ext.beakStyle;

  // Base angle pivot rotates the entire beak assembly up/down around the root attachment hinge
  const anglePivot = new THREE.Group();
  anglePivot.name = 'CharBeakAnglePivot';
  anglePivot.rotation.x = -THREE.MathUtils.degToRad(
    THREE.MathUtils.clamp(ext.beakPitchDeg, -45, 45)
  );

  // Pivot mounts anchored cleanly at the mouth base hinge (z = 0, y = 0)
  const upperPivot = new THREE.Group();
  upperPivot.name = 'CharBeakUpperPivot';
  const lowerPivot = new THREE.Group();
  lowerPivot.name = 'CharBeakLowerPivot';

  if (ext.beakOpenAtBase) {
    // True base-of-mouth hinge rotation: lower jaw swings open around the mouth corners
    upperPivot.rotation.x = -openFrac * 0.16;
    lowerPivot.rotation.x = openFrac * 0.72;
  } else {
    // Symmetric vertical parting separation
    upperPivot.position.y = openFrac * H * 0.28;
    upperPivot.rotation.x = -openFrac * 0.12;
    lowerPivot.position.y = -openFrac * H * 0.42;
    lowerPivot.rotation.x = openFrac * 0.22;
  }

  const upperGeo = createLoftedMandibleGeometry({
    isUpper: true,
    style,
    L,
    W,
    H,
    hook,
    rootThick,
    midThick,
    tipThick,
    joinFlatness,
  });
  const upperMesh = new THREE.Mesh(upperGeo, matTop);
  upperMesh.castShadow = true;
  upperMesh.receiveShadow = true;
  upperPivot.add(upperMesh);

  // Subtle carved nostril dots near the upper root culmen (bird_side reference)
  if (style === 'songbird' || style === 'owl' || style === 'eagleHawk' || style === 'storkCrane') {
    const nostrilMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(ext.beakColor).multiplyScalar(0.32),
      roughness: 0.7,
    });
    const nu = 0.2;
    const nThick = evalBeakThickness(nu, rootThick, midThick, tipThick);
    const nFlare = 1 + (nThick - 1) * 0.16;
    const nWidthRatio =
      style === 'storkCrane'
        ? 1 - 0.92 * nu
        : style === 'songbird'
          ? Math.pow(1 - Math.pow(nu, 1.32) * 0.92, 0.86)
          : Math.pow(1 - nu * 0.92, 0.88);
    const nHalfW = W * nWidthRatio * nFlare;
    const nHeightEnv = Math.max(0.11, 1 - Math.pow(nu, 1.42) * 0.84);
    const nArchLift = hook > 0 ? (0.14 * H + hook * L * 0.09) * Math.sin(Math.PI * Math.pow(nu, 0.72)) : 0;
    const nCrownH = H * nHeightEnv * nThick + nArchLift * (0.55 + 0.45 * nThick);
    const nJoinOff = nCrownH * (0.04 + 0.30 * (1 - joinFlatness)) * (1 - joinFlatness * 0.15);
    const nostZ = L * nu;
    const nostSpineY =
      (style === 'songbird' ? -0.055 * H * Math.sin(Math.PI * Math.min(1, nu * 1.15)) : 0) -
      hook * L * (0.24 * nu + 0.38 * nu * nu);
    const nc = 0.44;
    const ns = Math.sqrt(1 - nc * nc);
    const nDomePow = style === 'songbird' ? THREE.MathUtils.lerp(0.65, 0.35, nu) : 0.55;
    const nArch = ns * (0.48 + 0.52 * Math.pow(ns, nDomePow));
    const nostR = Math.max(0.0018, Math.min(W, H) * 0.062);
    const nostY = nostSpineY + nArch * nCrownH * 0.92 + nJoinOff;
    const nostX = nHalfW * nc;
    ([-1, 1] as const).forEach((side) => {
      const nd = new THREE.Mesh(new THREE.SphereGeometry(nostR, 8, 6), nostrilMat);
      nd.scale.set(0.7, 0.9, 1.25);
      nd.position.set(side * nostX, nostY, nostZ);
      upperPivot.add(nd);
    });
  }

  const lowerGeo = createLoftedMandibleGeometry({
    isUpper: false,
    style,
    L,
    W,
    H,
    hook,
    rootThick,
    midThick,
    tipThick,
    joinFlatness,
  });
  const lowerMesh = new THREE.Mesh(lowerGeo, matBot);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  lowerPivot.add(lowerMesh);

  // Open Mouth Cavity & Cute Plump Pink Tongue when beak opens
  if (openFrac > 0.03) {
    const cavHClamp = Math.min(rootThick, 1.0);
    const cavityMat = new THREE.MeshBasicMaterial({ color: '#380810' });
    const cavityGeo = new THREE.SphereGeometry(1, 20, 14);
    cavityGeo.scale(W * 0.62, H * cavHClamp * (0.18 + openFrac * 0.28), L * 0.3);
    const cavity = new THREE.Mesh(cavityGeo, cavityMat);
    cavity.position.set(0, -openFrac * H * 0.16, L * 0.11);
    anglePivot.add(cavity);

    const tongueMat = new THREE.MeshStandardMaterial({
      color: '#F472B6',
      roughness: 0.42,
      metalness: 0.02,
    });
    const tongueGroup = new THREE.Group();
    tongueGroup.position.set(0, -H * 0.08, L * 0.24);
    ([-1, 1] as const).forEach((side) => {
      const lobeGeo = new THREE.SphereGeometry(1, 14, 12);
      lobeGeo.scale(W * 0.22, H * 0.12, L * 0.18);
      const lobe = new THREE.Mesh(lobeGeo, tongueMat);
      lobe.position.set(side * W * 0.11, 0, 0);
      lobe.rotation.y = -side * 0.14;
      tongueGroup.add(lobe);
    });
    const tongueTipGeo = new THREE.SphereGeometry(1, 14, 10);
    tongueTipGeo.scale(W * 0.26, H * 0.11, L * 0.18);
    const tongueTip = new THREE.Mesh(tongueTipGeo, tongueMat);
    tongueTip.position.set(0, -H * 0.02, L * 0.07);
    tongueGroup.add(tongueTip);
    lowerPivot.add(tongueGroup);
  }

  anglePivot.add(upperPivot, lowerPivot);
  g.add(anglePivot);
  return g;
}

/** Builds the shapeable Nose mesh (sphere <-> oval <-> flat <-> long human <-> bulbous <-> triangle animal) */
function buildNoseGroup(ext: ResolvedCharacterExtras): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CharNose';
  const mat = new THREE.MeshStandardMaterial({
    color: ext.noseColor,
    roughness: ext.noseStyle === 'longHuman' ? 0.58 : 0.22,
    metalness: 0.04,
  });

  const s = ext.noseSize;
  const sx = ext.noseScaleX;
  const sy = ext.noseScaleY;
  const sz = ext.noseScaleZ;

  if (ext.noseStyle === 'triangleAnimal') {
    // Rounded cartoon animal triangle nose shield
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.78);
    shape.quadraticCurveTo(0.85, -0.45, 0.98, 0.32);
    shape.quadraticCurveTo(1.02, 0.72, 0.48, 0.78);
    shape.quadraticCurveTo(0, 0.84, -0.48, 0.78);
    shape.quadraticCurveTo(-1.02, 0.72, -0.98, 0.32);
    shape.quadraticCurveTo(-0.85, -0.45, 0, -0.78);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.55,
      bevelEnabled: true,
      bevelThickness: 0.32,
      bevelSize: 0.22,
      bevelSegments: 5,
      curveSegments: 14,
    });
    geo.center();
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(s * sx * 0.92, s * sy * 0.85, s * sz * 0.88);
    m.castShadow = true;
    g.add(m);
  } else if (ext.noseStyle === 'longHuman') {
    // Angled nasal bridge + soft bulb tip + subtle wing nostrils
    const bridgeGeo = new THREE.CapsuleGeometry(0.42, 1.15, 6, 12);
    const bridge = new THREE.Mesh(bridgeGeo, mat);
    bridge.rotation.x = -0.55;
    bridge.scale.set(s * sx * 0.82, s * sy * 0.95, s * sz * 0.95);
    bridge.position.set(0, s * sy * 0.25, s * sz * 0.25);
    bridge.castShadow = true;
    g.add(bridge);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), mat);
    tip.scale.set(s * sx * 0.95, s * sy * 0.82, s * sz * 0.92);
    tip.position.set(0, -s * sy * 0.18, s * sz * 0.62);
    g.add(tip);
  } else if (ext.noseStyle === 'wideSnoutNose') {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat);
    pad.scale.set(s * sx * 1.45, s * sy * 0.78, s * sz * 0.82);
    pad.castShadow = true;
    g.add(pad);

    const pitMat = new THREE.MeshBasicMaterial({ color: '#09090B' });
    ([-1, 1] as const).forEach((side) => {
      const nPit = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), pitMat);
      nPit.scale.set(s * sx * 0.85, s * sy * 0.65, s * sz * 0.45);
      nPit.position.set(side * s * sx * 0.62, s * sy * 0.04, s * sz * 0.72);
      g.add(nPit);
    });
  } else {
    // buttonSphere | oval | flatButton | bulbous
    const flatMult = ext.noseStyle === 'flatButton' ? 0.38 : 1.0;
    const bulbMult = ext.noseStyle === 'bulbous' ? 1.25 : 1.0;
    const ovalMultY = ext.noseStyle === 'oval' ? 0.72 : 1.0;
    const ovalMultX = ext.noseStyle === 'oval' ? 1.26 : 1.0;
    const sph = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat);
    sph.scale.set(
      s * sx * bulbMult * ovalMultX,
      s * sy * bulbMult * ovalMultY,
      s * sz * bulbMult * flatMult
    );
    sph.castShadow = true;
    g.add(sph);
  }

  return g;
}

/** Builds a sculpted 2D-to-3D open mouth cavity that wraps smoothly around curved muzzles, with optional recess depth, flat bottom cartoon tongue, and teeth */
function buildOpenMouthGroup(
  ext: ResolvedCharacterExtras,
  ms: number,
  hasMuzzle: boolean
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CharOpenMouth';

  const leftM = ext.mouthSideConfig.left;
  const rightM = ext.mouthSideConfig.right;
  const activeCount = (leftM.enabled ? 1 : 0) + (rightM.enabled ? 1 : 0);
  const avgSize =
    activeCount === 2
      ? (leftM.size + rightM.size) * 0.5
      : leftM.enabled
        ? leftM.size
        : rightM.size;
  const avgWidthScale =
    activeCount === 2
      ? (leftM.widthScale + rightM.widthScale) * 0.5
      : leftM.enabled
        ? leftM.widthScale
        : rightM.widthScale;
  const avgOpenAmount =
    activeCount === 2
      ? (leftM.openAmount + rightM.openAmount) * 0.5
      : leftM.enabled
        ? leftM.openAmount
        : rightM.openAmount;
  const avgOffsetY =
    activeCount === 2
      ? (leftM.offsetY + rightM.offsetY) * 0.5
      : leftM.enabled
        ? leftM.offsetY
        : rightM.offsetY;
  const avgOffsetZ =
    activeCount === 2
      ? (leftM.offsetZ + rightM.offsetZ) * 0.5
      : leftM.enabled
        ? leftM.offsetZ
        : rightM.offsetZ;
  const effMs = Math.max(0.2, avgSize || ms);
  const w = 0.048 * effMs * avgWidthScale;
  const h = 0.042 * effMs * avgOpenAmount;

  const isSurprised = ext.mouthStyle === 'openSurprised';
  const isWorried = ext.mouthStyle === 'openWorried';
  const isGrin = ext.mouthStyle === 'openGrin';
  const recessed = ext.mouthRecessEnabled;

  // Depth layers relative to skin surface: recessed sits inside carved pocket, smooth hugs skin directly
  const zBack = recessed ? -0.0055 : 0.0003;
  const zTongue = recessed ? -0.0036 : 0.0012;
  const zTeeth = recessed ? -0.0022 : 0.0020;
  const zRimFront = recessed ? 0.0014 : 0.0025;
  const zRimBack = recessed ? -0.0062 : -0.0026;
  const wrapStrength = hasMuzzle ? 2.75 : 1.35;

  const leftScaleX = (leftM.size * leftM.widthScale) / Math.max(0.05, effMs * avgWidthScale);
  const rightScaleX = (rightM.size * rightM.widthScale) / Math.max(0.05, effMs * avgWidthScale);
  const leftScaleY = (leftM.size * leftM.openAmount) / Math.max(0.05, effMs * avgOpenAmount);
  const rightScaleY = (rightM.size * rightM.openAmount) / Math.max(0.05, effMs * avgOpenAmount);
  const needsAsymDeform =
    !leftM.enabled ||
    !rightM.enabled ||
    Math.abs(leftScaleX - 1) > 1e-3 ||
    Math.abs(rightScaleX - 1) > 1e-3 ||
    Math.abs(leftScaleY - 1) > 1e-3 ||
    Math.abs(rightScaleY - 1) > 1e-3 ||
    Math.abs(leftM.offsetY - rightM.offsetY) > 1e-4 ||
    Math.abs(leftM.offsetZ - rightM.offsetZ) > 1e-4 ||
    Math.abs(leftM.tiltDeg - rightM.tiltDeg) > 0.1;

  const applySnoutWrap = (geo: THREE.BufferGeometry, baseOffsetZ = 0) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const blendSpan = Math.max(0.014, w * 0.45);
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      if (needsAsymDeform) {
        if (!leftM.enabled && vx > 0) vx = 0;
        if (!rightM.enabled && vx < 0) vx = 0;
        const sideBlend = THREE.MathUtils.smoothstep(vx, -blendSpan, blendSpan);
        const sx = vx >= 0 ? leftScaleX : rightScaleX;
        const sy = THREE.MathUtils.lerp(rightScaleY, leftScaleY, sideBlend);
        const dy = THREE.MathUtils.lerp(rightM.offsetY - avgOffsetY, leftM.offsetY - avgOffsetY, sideBlend);
        const dz = THREE.MathUtils.lerp(rightM.offsetZ - avgOffsetZ, leftM.offsetZ - avgOffsetZ, sideBlend);
        const asymTilt = THREE.MathUtils.lerp(rightM.tiltDeg - leftM.tiltDeg, leftM.tiltDeg - rightM.tiltDeg, sideBlend) * 0.5;
        vx *= sx;
        vy = vy * sy + dy + (vx / Math.max(0.02, w)) * Math.sin(THREE.MathUtils.degToRad(asymTilt)) * 0.014;
        vz += dz;
        pos.setX(i, vx);
        pos.setY(i, vy);
      }
      const wrap = -Math.min(0.014, vx * vx * wrapStrength + vy * vy * wrapStrength * 0.72);
      pos.setZ(i, vz + baseOffsetZ + wrap);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };

  // Outline shape in XY centered around (0, 0)
  const mouthShape = new THREE.Shape();
  if (isSurprised) {
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.cos(a) * w * 0.68;
      const y = Math.sin(a) * h * 0.96;
      if (i === 0) mouthShape.moveTo(x, y);
      else mouthShape.lineTo(x, y);
    }
  } else if (isWorried) {
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.cos(a) * w * 0.92;
      const y = Math.sin(a) * h * 0.68 - Math.cos(a * 2) * h * 0.14;
      if (i === 0) mouthShape.moveTo(x, y);
      else mouthShape.lineTo(x, y);
    }
  } else {
    const archY = isGrin ? h * 0.18 : h * 0.06;
    mouthShape.moveTo(-w, h * 0.36);
    mouthShape.quadraticCurveTo(0, archY, w, h * 0.36);
    mouthShape.bezierCurveTo(w * 1.02, -h * 0.92, -w * 1.02, -h * 0.92, -w, h * 0.36);
  }

  // Deep matte-black inner mouth backwall
  const cavityMat = new THREE.MeshBasicMaterial({ color: '#14090D' });
  const cavityGeo = new THREE.ShapeGeometry(mouthShape, 20);
  applySnoutWrap(cavityGeo, zBack);
  g.add(new THREE.Mesh(cavityGeo, cavityMat));

  // Sleek tapered dark inner rim connecting outer contour into muzzle curve without sticking out
  const rimPoints = mouthShape.getPoints(32);
  const wallVerts: number[] = [];
  const wallIndices: number[] = [];
  for (let i = 0; i < rimPoints.length; i++) {
    const pt = rimPoints[i];
    wallVerts.push(pt.x * 1.03, pt.y * 1.03, zRimFront);
    wallVerts.push(pt.x * 1.08, pt.y * 1.08, zRimBack);
  }
  for (let i = 0; i < rimPoints.length - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = (i + 1) * 2;
    const d = c + 1;
    wallIndices.push(a, b, c, b, d, c);
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallVerts, 3));
  wallGeo.setIndex(wallIndices);
  applySnoutWrap(wallGeo, 0);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#1A0D12',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  g.add(new THREE.Mesh(wallGeo, rimMat));

  // Mid-pink flat cartoon tongue hugging the lower half of the black mouth shape (sits BEHIND teeth!)
  if (ext.mouthTongueEnabled) {
    const tShape = new THREE.Shape();
    const tw = w * (isSurprised ? 0.54 : 0.72);
    const th = h * (isSurprised ? 0.62 : 0.68);
    const tBot = isSurprised ? -h * 0.92 : -h * 0.56;
    const tTop = tBot + th;
    tShape.moveTo(-tw, tBot + th * 0.25);
    tShape.quadraticCurveTo(-tw * 0.45, tTop, 0, tTop - th * 0.12);
    tShape.quadraticCurveTo(tw * 0.45, tTop, tw, tBot + th * 0.25);
    tShape.quadraticCurveTo(0, tBot - th * 0.16, -tw, tBot + th * 0.25);

    const tMat = new THREE.MeshBasicMaterial({ color: ext.mouthTongueColor });
    const tongueGeo = new THREE.ShapeGeometry(tShape, 16);
    applySnoutWrap(tongueGeo, zTongue);
    g.add(new THREE.Mesh(tongueGeo, tMat));
  }

  // Teeth (slight crisp depth, wrapped with mouth curvature, in front of tongue inside the opening)
  const teethMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    roughness: 0.22,
    metalness: 0.02,
  });

  if (ext.mouthTeethStyle === 'strips' || ext.mouthTeethStyle === 'stripsAndCanine') {
    const uStrip = new THREE.Shape();
    const uw = w * (isSurprised ? 0.46 : 0.82);
    const uTopY = isSurprised ? h * 0.78 : h * 0.22;
    const uArch = isSurprised ? h * 0.82 : isGrin ? h * 0.14 : h * 0.04;
    const uThick = Math.max(0.004, h * 0.28);
    uStrip.moveTo(-uw, uTopY);
    uStrip.quadraticCurveTo(0, uArch, uw, uTopY);
    uStrip.lineTo(uw * 0.92, uTopY - uThick);
    uStrip.quadraticCurveTo(0, uArch - uThick, -uw * 0.92, uTopY - uThick);
    uStrip.closePath();

    const uGeo = new THREE.ExtrudeGeometry(uStrip, {
      depth: 0.0028,
      bevelEnabled: true,
      bevelThickness: 0.0007,
      bevelSize: 0.0007,
      bevelSegments: 2,
    });
    applySnoutWrap(uGeo, zTeeth);
    g.add(new THREE.Mesh(uGeo, teethMat));

    if (!isSurprised) {
      const lStrip = new THREE.Shape();
      const lw = w * 0.64;
      const lBotY = -h * 0.5;
      const lThick = Math.max(0.0035, h * 0.22);
      lStrip.moveTo(-lw, lBotY + lThick);
      lStrip.quadraticCurveTo(0, lBotY + lThick * 0.25, lw, lBotY + lThick);
      lStrip.lineTo(lw * 0.88, lBotY);
      lStrip.quadraticCurveTo(0, lBotY - lThick * 0.55, -lw * 0.88, lBotY);
      lStrip.closePath();

      const lGeo = new THREE.ExtrudeGeometry(lStrip, {
        depth: 0.0026,
        bevelEnabled: true,
        bevelThickness: 0.0006,
        bevelSize: 0.0006,
        bevelSegments: 2,
      });
      applySnoutWrap(lGeo, zTeeth);
      g.add(new THREE.Mesh(lGeo, teethMat));
    }
  }

  if (ext.mouthTeethStyle === 'canine' || ext.mouthTeethStyle === 'stripsAndCanine') {
    const fangTopY = isSurprised ? h * 0.62 : h * 0.2;
    const fangX = w * (isSurprised ? 0.34 : 0.54);
    const fangH = Math.max(0.008, h * 0.38);
    const fangR = Math.max(0.004, w * 0.14);
    ([-1, 1] as const).forEach((side) => {
      const fGeo = new THREE.ConeGeometry(fangR, fangH, 10);
      fGeo.rotateX(Math.PI);
      fGeo.scale(0.95, 1, 0.45);
      fGeo.translate(side * fangX, fangTopY - fangH * 0.42, zTeeth + 0.0012);
      applySnoutWrap(fGeo, 0);
      g.add(new THREE.Mesh(fGeo, teethMat));
    });
  }

  if (ext.mouthTeethStyle === 'buck') {
    const bLen = Math.max(0.006, h * 0.52 * ext.buckTeethSize);
    const topHalf = w * 0.18 * ext.buckTeethTopWidth;
    const botHalf = w * 0.18 * ext.buckTeethBottomWidth;
    const centerGap = Math.max(0.0012, w * 0.025);
    const topY = isSurprised ? h * 0.72 : h * 0.22;

    ([-1, 1] as const).forEach((side) => {
      const cx = side * (centerGap + Math.max(topHalf, botHalf) * 0.92);
      const tShape = new THREE.Shape();
      tShape.moveTo(-topHalf, 0);
      tShape.lineTo(topHalf, 0);
      tShape.lineTo(botHalf, -bLen * 0.85);
      tShape.quadraticCurveTo(botHalf * 0.55, -bLen, 0, -bLen);
      tShape.quadraticCurveTo(-botHalf * 0.55, -bLen, -botHalf, -bLen * 0.85);
      tShape.closePath();

      const tGeo = new THREE.ExtrudeGeometry(tShape, {
        depth: 0.003,
        bevelEnabled: true,
        bevelThickness: 0.0008,
        bevelSize: 0.0007,
        bevelSegments: 2,
      });
      tGeo.translate(cx, topY, zTeeth);
      applySnoutWrap(tGeo, 0);
      g.add(new THREE.Mesh(tGeo, teethMat));
    });
  }

  return g;
}

/** Deterministic integer hash 0..1 for stable procedural sampling */
function hashInt01(n: number): number {
  let x = (n | 0) * 374761393;
  x = (x ^ (x >> 13)) * 1274126177;
  return ((x ^ (x >> 16)) >>> 0) / 4294967295;
}

/** Merges multiple vertex-colored BufferGeometries into one single indexed/non-indexed BufferGeometry */
function mergeVertexColoredGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  let totalVerts = 0;
  const normalized = parts.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw;
    totalVerts += g.attributes.position.count;
    return g;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of normalized) {
    const posAttr = g.attributes.position as THREE.BufferAttribute;
    const normAttr = g.attributes.normal as THREE.BufferAttribute | undefined;
    const colAttr = g.attributes.color as THREE.BufferAttribute | undefined;
    const count = posAttr.count;
    for (let i = 0; i < count; i++) {
      const dst = (offset + i) * 3;
      positions[dst] = posAttr.getX(i);
      positions[dst + 1] = posAttr.getY(i);
      positions[dst + 2] = posAttr.getZ(i);
      if (normAttr) {
        normals[dst] = normAttr.getX(i);
        normals[dst + 1] = normAttr.getY(i);
        normals[dst + 2] = normAttr.getZ(i);
      } else {
        normals[dst + 1] = 1;
      }
      if (colAttr) {
        colors[dst] = colAttr.getX(i);
        colors[dst + 1] = colAttr.getY(i);
        colors[dst + 2] = colAttr.getZ(i);
      } else {
        colors[dst] = 1;
        colors[dst + 1] = 1;
        colors[dst + 2] = 1;
      }
    }
    offset += count;
    if (g !== parts[normalized.indexOf(g)]) {
      g.dispose();
    }
  }
  for (const p of parts) p.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function paintGeometryGradient(
  geo: THREE.BufferGeometry,
  baseCol: THREE.Color,
  tipCol: THREE.Color,
  minAxisY = 0,
  maxAxisY = 1
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colArr = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  const span = Math.max(0.0001, maxAxisY - minAxisY);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - minAxisY) / span, 0, 1);
    tmp.copy(baseCol).lerp(tipCol, t);
    colArr[i * 3] = tmp.r;
    colArr[i * 3 + 1] = tmp.g;
    colArr[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return geo;
}

/** Builds procedural seamless tileable albedo+bump+roughness textures for fur & scales */
function createSurfaceCoatTextures(coat: CharacterSurfaceCoatConfig): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpScale: number;
} | null {
  if (coat.mode === 'none' || typeof document === 'undefined') return null;

  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  albedoCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  if (!aCtx || !bCtx || !rCtx) return null;

  const intensity = THREE.MathUtils.clamp(coat.intensity, 0.05, 1);
  const densityMult = THREE.MathUtils.clamp(coat.density, 0.3, 1.8);
  const sizeScale = THREE.MathUtils.clamp(coat.scaleSize, 0.5, 2.0);
  const tipRgb = new THREE.Color(coat.tipColor || '#FDE68A');

  // Neutral white base for albedo (preserves vertexColors cleanly!)
  aCtx.fillStyle = '#FFFFFF';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = coat.mode.startsWith('scales') ? '#707070' : '#D0D0D0';
  rCtx.fillRect(0, 0, size, size);

  if (coat.mode.startsWith('fur')) {
    const isFine = coat.mode === 'furFine';
    const isLong = coat.mode === 'furLong';
    const isBear = coat.mode === 'furThickBear';
    const isClump = coat.mode === 'furClumped' || isBear;
    const texContrast = THREE.MathUtils.clamp(coat.textureContrast ?? 1.0, 0.2, 1.5);
    const lenMult = THREE.MathUtils.clamp(coat.furLength ?? 1.0, 0.35, 2.4);
    const thickMult = THREE.MathUtils.clamp(coat.furThickness ?? 1.0, 0.35, 2.4);
    const count = Math.round((isFine ? 920 : isLong ? 540 : isBear ? 640 : 680) * densityMult);
    const baseLen = (isFine ? 14 : isLong ? 34 : isBear ? 32 : isClump ? 26 : 18) * sizeScale * Math.sqrt(lenMult);
    const baseW = (isBear ? 4.8 : isClump ? 4.0 : isFine ? 1.45 : isLong ? 2.5 : 2.0) * sizeScale * Math.sqrt(thickMult);

    for (let i = 0; i < count; i++) {
      const h1 = hashInt01(i * 13 + 7);
      const h2 = hashInt01(i * 29 + 19);
      const h3 = hashInt01(i * 41 + 31);
      let x = h1 * size;
      let y = h2 * size;
      if (isClump || coat.clumpiness > 0.35) {
        const gridN = isBear ? 5 : 6;
        const cx = Math.floor(h1 * gridN) * (size / gridN) + size / (gridN * 2);
        const cy = Math.floor(h2 * gridN) * (size / gridN) + size / (gridN * 2);
        const spread = THREE.MathUtils.lerp(32, 9, coat.clumpiness);
        x = (cx + (h3 - 0.5) * spread + size) % size;
        y = (cy + (hashInt01(i * 53) - 0.5) * spread + size) % size;
      }
      const len = baseLen * (0.68 + h3 * 0.64);
      const angle = (hashInt01(i * 71) - 0.5) * (isFine ? 0.22 : isClump ? 0.48 : 0.32);

      const effIntensity = THREE.MathUtils.clamp(intensity * texContrast, 0.05, 1.35);
      const darkTone = Math.max(95, Math.round(255 - effIntensity * 76));
      const bumpHi = Math.min(255, Math.round(135 + effIntensity * 115));

      // Draw wrapped across tile edges
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = x + ox;
          const py = y + oy;
          if (px < -len || px > size + len || py < -len || py > size + len) continue;
          const ex = px + Math.sin(angle) * len;
          const ey = py + Math.cos(angle) * len;

          // For fur, only draw subtle micro-bump; do NOT stain aCtx albedo with lines so skin vertex colors remain pristine!
          bCtx.strokeStyle = `rgb(${bumpHi},${bumpHi},${bumpHi})`;
          bCtx.lineWidth = baseW;
          bCtx.lineCap = 'round';
          bCtx.beginPath();
          bCtx.moveTo(px, py);
          bCtx.lineTo(ex, ey);
          bCtx.stroke();
        }
      }
    }
  } else {
    // Scales (fish, dragon, hex)
    const isDragon = coat.mode === 'scalesDragon';
    const isHex = coat.mode === 'scalesHex';
    const cols = Math.max(4, Math.round((isDragon ? 8 : 11) * densityMult / sizeScale));
    const rows = cols;
    const cellW = size / cols;
    const cellH = size / rows;
    const outlineTone = Math.round(255 - intensity * 95);

    for (let row = -1; row <= rows + 1; row++) {
      for (let col = -1; col <= cols + 1; col++) {
        const cx = (col + (row % 2 === 0 ? 0 : 0.5)) * cellW;
        const cy = row * cellH;
        const rx = cellW * (isDragon ? 0.52 : 0.55);
        const ry = cellH * (isDragon ? 0.64 : 0.6);

        const drawScale = (ctx: CanvasRenderingContext2D, fill: string, stroke: string, lw: number) => {
          ctx.beginPath();
          if (isDragon) {
            ctx.moveTo(cx, cy - ry);
            ctx.lineTo(cx + rx, cy);
            ctx.lineTo(cx, cy + ry);
            ctx.lineTo(cx - rx, cy);
            ctx.closePath();
          } else if (isHex) {
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
              const px = cx + Math.cos(a) * rx * 0.96;
              const py = cy + Math.sin(a) * ry * 0.96;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          } else {
            ctx.arc(cx, cy, rx, 0, Math.PI * 2);
          }
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.stroke();
        };

        const grad = bCtx.createRadialGradient(cx, cy - ry * 0.25, rx * 0.1, cx, cy, Math.max(rx, ry));
        grad.addColorStop(0, `rgb(${Math.min(255, Math.round(180 + intensity * 75))},${Math.min(255, Math.round(180 + intensity * 75))},${Math.min(255, Math.round(180 + intensity * 75))})`);
        grad.addColorStop(1, 'rgb(45,45,45)');
        bCtx.save();
        bCtx.fillStyle = grad;
        drawScale(bCtx, '#C8C8C8', '#222222', Math.max(1.5, cellW * 0.08));
        bCtx.restore();
        if (isDragon) {
          // Dorsal keel ridge along center of each dragon scale
          bCtx.strokeStyle = '#FFFFFF';
          bCtx.lineWidth = Math.max(1.5, cellW * 0.09);
          bCtx.beginPath();
          bCtx.moveTo(cx, cy - ry * 0.72);
          bCtx.lineTo(cx, cy + ry * 0.72);
          bCtx.stroke();
        }

        const tintFill = `rgba(${Math.round(235 + tipRgb.r * 20)},${Math.round(235 + tipRgb.g * 20)},${Math.round(235 + tipRgb.b * 20)},${0.18 * intensity})`;
        drawScale(aCtx, tintFill, `rgba(${outlineTone},${outlineTone},${outlineTone},${0.55 * intensity})`, Math.max(1, cellW * 0.07));
        drawScale(rCtx, isDragon ? '#585858' : '#3C3C3C', '#CCCCCC', Math.max(1, cellW * 0.06));
      }
    }
  }

  const repeat = coat.mode.startsWith('fur') ? 4 : 4; // even repeat keeps seamless UV symmetry
  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.userData.ownedByMaterial = true;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: makeTex(albedoCanvas, true),
    bumpMap: makeTex(bumpCanvas, false),
    roughnessMap: makeTex(roughCanvas, false),
    bumpScale: (coat.mode.startsWith('scales') ? 0.022 : 0.016) * intensity,
  };
}

function createSculptedLockGeometry(
  pts: THREE.Vector3[],
  rBase: number,
  rMid: number,
  rTip: number,
  flattenRadial = 0.55,
  spikeSharpness = 0.1,
  scalpCenterRef?: THREE.Vector3
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45);
  const lengthSegs = Math.max(10, Math.min(22, pts.length * 4));
  const radialSegs = 10;
  const ringVerts = radialSegs + 1;
  const vertCount = (lengthSegs + 1) * ringVerts;
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= lengthSegs; i++) {
    tangents.push(curve.getTangent(i / lengthSegs).normalize());
  }

  // Orient normal axis outward from the skull center when available so ribbons wrap wide & flat against the scalp
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const t0 = tangents[0];
  let n0: THREE.Vector3;
  if (scalpCenterRef) {
    const out0 = pts[0].clone().sub(scalpCenterRef);
    out0.addScaledVector(t0, -out0.dot(t0));
    if (out0.lengthSq() > 1e-6) {
      n0 = out0.normalize();
    } else {
      const refVec = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      n0 = new THREE.Vector3().crossVectors(t0, refVec).normalize();
    }
  } else {
    const refVec = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    n0 = new THREE.Vector3().crossVectors(t0, refVec).normalize();
  }
  normals.push(n0);
  binormals.push(new THREE.Vector3().crossVectors(t0, n0).normalize());

  const rotQ = new THREE.Quaternion();
  for (let i = 1; i <= lengthSegs; i++) {
    const prevT = tangents[i - 1];
    const curT = tangents[i];
    const dotVal = THREE.MathUtils.clamp(prevT.dot(curT), -1, 1);
    const prevN = normals[i - 1];
    let nextN: THREE.Vector3;
    if (dotVal < 0.9999 && dotVal > -0.9999) {
      const axis = new THREE.Vector3().crossVectors(prevT, curT).normalize();
      rotQ.setFromAxisAngle(axis, Math.acos(dotVal));
      nextN = prevN.clone().applyQuaternion(rotQ).normalize();
    } else {
      nextN = prevN.clone();
    }
    if (scalpCenterRef) {
      const pCur = curve.getPoint(i / lengthSegs);
      const outDir = pCur.sub(scalpCenterRef);
      outDir.addScaledVector(curT, -outDir.dot(curT));
      if (outDir.lengthSq() > 1e-6) {
        outDir.normalize();
        if (nextN.dot(outDir) < 0) outDir.negate();
        nextN.lerp(outDir, 0.55).normalize();
      }
    }
    normals.push(nextN);
    binormals.push(new THREE.Vector3().crossVectors(curT, nextN).normalize());
  }

  const tmpPt = new THREE.Vector3();
  const sharp = THREE.MathUtils.clamp(spikeSharpness, 0, 1);
  const tipMin = rTip * (1 - sharp * 0.72);

  for (let i = 0; i <= lengthSegs; i++) {
    const u = i / lengthSegs;
    const p = curve.getPoint(u, tmpPt);
    const n = normals[i];
    const b = binormals[i];

    // Smooth root swell -> mid body -> feathered/tapered tip
    let rad: number;
    if (u < 0.22) {
      const k = u / 0.22;
      rad = THREE.MathUtils.lerp(rBase * 0.78, rMid, 0.5 - 0.5 * Math.cos(k * Math.PI));
    } else {
      const k = (u - 0.22) / 0.78;
      const taperPow = 1 + sharp * 0.85;
      rad = THREE.MathUtils.lerp(rMid, Math.max(0.003, tipMin), Math.pow(k, taperPow));
    }
    if (i === lengthSegs) {
      rad = Math.max(0.0022, rad * (0.58 - sharp * 0.42));
    }

    // Thin radially against scalp (n), wide tangentially across neighboring locks (b)
    const rOut = rad * THREE.MathUtils.lerp(flattenRadial, 0.9, sharp * 0.65);
    const rWide = rad * (1.35 - sharp * 0.35);

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const groove = 1 + 0.08 * Math.cos(ang * 2) * (1 - u * 0.4);
      const ca = Math.cos(ang) * rOut * groove;
      const sa = Math.sin(ang) * rWide * groove;
      const idx = (i * ringVerts + j) * 3;
      positions[idx] = p.x + n.x * ca + b.x * sa;
      positions[idx + 1] = p.y + n.y * ca + b.y * sa;
      positions[idx + 2] = p.z + n.z * ca + b.z * sa;
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringVerts + j;
      const b = (i + 1) * ringVerts + j;
      const c = (i + 1) * ringVerts + (j + 1);
      const d = i * ringVerts + (j + 1);
      indices.push(a, d, b, d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSpiralCurlGeometry(
  anchor: THREE.Vector3,
  outwardDir: THREE.Vector3,
  radius: number,
  drop: number,
  turns: number,
  tubeBaseR: number
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = Math.max(10, Math.round(turns * 10));
  const dir = outwardDir.clone().normalize();
  const sidePerp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
  if (sidePerp.lengthSq() < 0.01) sidePerp.set(1, 0, 0);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const coilR = radius * (0.45 + 0.55 * Math.sin(t * Math.PI * 0.85));
    pts.push(
      new THREE.Vector3(
        anchor.x + dir.x * (Math.cos(ang) * coilR * 0.7 + coilR * 0.35) + sidePerp.x * Math.sin(ang) * coilR,
        anchor.y - t * drop,
        anchor.z + dir.z * (Math.cos(ang) * coilR * 0.7 + coilR * 0.35) + sidePerp.z * Math.sin(ang) * coilR
      )
    );
  }
  return createSculptedLockGeometry(pts, tubeBaseR, tubeBaseR * 0.92, tubeBaseR * 0.38, 0.88, 0.08);
}

interface HeadHairSpatialContext {
  headSdf: SdfFieldEvaluator;
  headBonePos: THREE.Vector3;
  headBotY: number;
  crownEndY: number;
  headForwardTilt: number;
  crownOffsetZ: number;
  eyeLocalY: number;
  eyeSpacing: number;
  eyeRadius: number;
}

/** Builds layered 3D sculpted dual-side hair conformed directly to the sculpted head SDF (no upside-down bowl). */
function buildLayeredHairGroup(
  doc: CharacterMakerDoc,
  ext: ResolvedCharacterExtras,
  crownLocalY: number,
  skullRx: number,
  skullRz: number,
  spatial?: HeadHairSpatialContext
): THREE.Group | null {
  if (doc.hairStyle === 'none') return null;

  const cfg = ext.hairConfig;
  if (!cfg.left.enabled && !cfg.right.enabled && cfg.layout !== 'crest' && cfg.layout !== 'mane') {
    return null;
  }

  const rootGroup = new THREE.Group();
  rootGroup.name = 'CharHair';

  // Measure actual sculpted head coordinates via headSdf so hair hugs any custom skull/crown shape
  let crownTopLocal = new THREE.Vector3(0, crownLocalY, 0);
  let rx = Math.max(0.09, skullRx * 1.01);
  let rz = Math.max(0.09, skullRz * 1.01);
  let ry = Math.max(rx * 0.72, crownLocalY * 0.98);
  let skullCy = -ry;
  let eyeCenterY = -ry * 0.35;
  let eyeSpacing = doc.eyeSpacing;
  let eyeRadius = doc.eyeSize * 0.8;

  // Interior spine points in world space for SDF outward ray projection
  const spineLowWorld = new THREE.Vector3(
    0,
    spatial ? THREE.MathUtils.lerp(spatial.headBotY, spatial.headBonePos.y, 0.65) : 0,
    spatial ? spatial.headForwardTilt : 0
  );
  const spineTopWorld = new THREE.Vector3(
    0,
    spatial ? Math.max(spatial.headBonePos.y + 0.04, spatial.crownEndY - 0.015) : 0,
    spatial ? THREE.MathUtils.lerp(spatial.headForwardTilt, spatial.headForwardTilt * 0.85 + spatial.crownOffsetZ, 0.75) : 0
  );

  if (spatial) {
    eyeSpacing = spatial.eyeSpacing;
    eyeRadius = spatial.eyeRadius;
    // Ensure spineTopWorld sits strictly inside the SDF interior
    for (let s = 0; s < 5; s++) {
      if (spatial.headSdf.evaluate(spineTopWorld.x, spineTopWorld.y, spineTopWorld.z) < -0.015) break;
      spineTopWorld.lerp(spatial.headBonePos, 0.25);
    }
    const midSpine = spineLowWorld.clone().lerp(spineTopWorld, 0.55);
    if (spatial.headSdf.evaluate(midSpine.x, midSpine.y, midSpine.z) >= -0.01) {
      midSpine.copy(spatial.headBonePos);
    }

    const toHeadLocal = (w: THREE.Vector3) => w.clone().sub(spatial.headBonePos);
    const probeOut = (orig: THREE.Vector3, dir: THREE.Vector3) =>
      spatial.headSdf.projectOutwardFromInterior(orig, dir, 0.85) ??
      spatial.headSdf.projectPointToSurface(orig.clone().addScaledVector(dir, 0.24), dir, 22);

    const topHit = probeOut(spineTopWorld, new THREE.Vector3(0, 1, 0));
    const rightHit = probeOut(midSpine, new THREE.Vector3(1, 0.08, 0).normalize());
    const frontHit = probeOut(midSpine, new THREE.Vector3(0, 0.15, 1).normalize());
    const backHit = probeOut(midSpine, new THREE.Vector3(0, 0.12, -1).normalize());

    crownTopLocal = toHeadLocal(topHit.point);
    rx = Math.max(0.085, Math.abs(rightHit.point.x - midSpine.x));
    rz = Math.max(0.085, (Math.abs(frontHit.point.z - midSpine.z) + Math.abs(backHit.point.z - midSpine.z)) * 0.5);
    ry = Math.max(rx * 0.65, topHit.point.y - midSpine.y);
    skullCy = -ry;
    eyeCenterY = spatial.eyeLocalY - crownTopLocal.y;
  }

  rootGroup.position.set(
    ext.hairOffsetX,
    crownTopLocal.y + ext.hairOffsetY,
    crownTopLocal.z + ext.hairOffsetZ
  );
  rootGroup.rotation.set(
    THREE.MathUtils.degToRad(ext.hairRotX),
    THREE.MathUtils.degToRad(ext.hairRotY),
    THREE.MathUtils.degToRad(ext.hairRotZ)
  );

  const scaleGroup = new THREE.Group();
  const s = THREE.MathUtils.clamp((doc.hairSize || 1) * ext.hairScale, 0.25, 3.0);
  scaleGroup.scale.setScalar(s);
  rootGroup.add(scaleGroup);

  const hairMat = new THREE.MeshStandardMaterial({
    color: doc.hairColor,
    roughness: 0.6,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: ext.hairAccentColor,
    roughness: 0.4,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const r = (rx + rz) * 0.5;
  const scalpCenterLocal = new THREE.Vector3(0, skullCy, 0);

  const addLockMesh = (
    parent: THREE.Object3D,
    pts: THREE.Vector3[],
    rBase: number,
    rMid: number,
    rTip: number,
    flatten = 0.52,
    spike = 0.1,
    mat = hairMat
  ) => {
    const geo = createSculptedLockGeometry(pts, rBase, rMid, rTip, flatten, spike, scalpCenterLocal);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Sample exact SDF skin surface point + outward normal in scaleGroup-local coordinates
  const sampleHeadSurface = (
    sideSign: 1 | -1,
    phi: number,
    az: number,
    extraLift: number,
    flatnessMult = 1.0
  ): { point: THREE.Vector3; normal: THREE.Vector3 } => {
    const dir = new THREE.Vector3(
      sideSign * Math.sin(phi) * Math.sin(az),
      Math.cos(phi),
      Math.sin(phi) * Math.cos(az)
    ).normalize();

    if (spatial) {
      const upperMix = THREE.MathUtils.clamp(1 - phi / 1.35, 0, 1);
      const origWorld = spineLowWorld.clone().lerp(spineTopWorld, 0.42 + upperMix * 0.52);
      if (spatial.headSdf.evaluate(origWorld.x, origWorld.y, origWorld.z) >= -0.01) {
        origWorld.copy(spatial.headBonePos);
      }
      const hit =
        spatial.headSdf.projectOutwardFromInterior(origWorld, dir, 0.85) ??
        spatial.headSdf.projectPointToSurface(origWorld.clone().addScaledVector(dir, r), dir, 22);
      const pt = hit.point.clone().sub(spatial.headBonePos).sub(crownTopLocal);
      const crownLiftTerm = Math.max(0, hit.normal.y) * (flatnessMult - 0.92) * 0.045;
      pt.addScaledVector(hit.normal, extraLift + crownLiftTerm);
      return { point: pt, normal: hit.normal.clone().normalize() };
    }

    // Fallback analytic ellipsoid if spatial context is absent
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    const pt = new THREE.Vector3(
      sideSign * Math.sin(az) * sp * rx,
      skullCy + cp * ry,
      Math.cos(az) * sp * rz
    );
    const normal = new THREE.Vector3(pt.x / rx, (pt.y - skullCy) / ry, pt.z / rz).normalize();
    const crownLiftTerm = Math.max(0, normal.y) * (flatnessMult - 0.92) * 0.045;
    pt.addScaledVector(normal, extraLift + crownLiftTerm);
    return { point: pt, normal };
  };

  // Sample exact SDF skin point along the crown part line at lateral xOffset and forward/back angle (-1..+1)
  const samplePartLineSurface = (
    partXLocal: number,
    zFrac: number,
    extraLift: number,
    flatnessMult = 1.0
  ): { point: THREE.Vector3; normal: THREE.Vector3 } => {
    const phiAngle = zFrac * 0.82; // 0 = crown top, + = toward forehead, - = toward occiput
    const dir = new THREE.Vector3(
      THREE.MathUtils.clamp(partXLocal / Math.max(0.08, rx), -0.65, 0.65),
      Math.cos(phiAngle),
      Math.sin(phiAngle)
    ).normalize();
    if (spatial) {
      const origWorld = spineLowWorld.clone().lerp(spineTopWorld, 0.72);
      origWorld.x += partXLocal * 0.35;
      if (spatial.headSdf.evaluate(origWorld.x, origWorld.y, origWorld.z) >= -0.01) {
        origWorld.copy(spatial.headBonePos);
      }
      const hit =
        spatial.headSdf.projectOutwardFromInterior(origWorld, dir, 0.85) ??
        spatial.headSdf.projectPointToSurface(origWorld.clone().addScaledVector(dir, r), dir, 22);
      const pt = hit.point.clone().sub(spatial.headBonePos).sub(crownTopLocal);
      const crownLiftTerm = Math.max(0, hit.normal.y) * (flatnessMult - 0.92) * 0.045;
      pt.addScaledVector(hit.normal, extraLift + crownLiftTerm);
      return { point: pt, normal: hit.normal.clone().normalize() };
    }
    const base = sampleHeadSurface(partXLocal >= 0 ? 1 : -1, Math.abs(phiAngle), zFrac >= 0 ? 0.15 : Math.PI - 0.15, extraLift, flatnessMult);
    base.point.x = partXLocal;
    return base;
  };

  const partX = THREE.MathUtils.clamp(cfg.partShift, -rx * 0.58, rx * 0.58);
  const halfPartGap = Math.max(0, cfg.partGap * 0.5);

  const buildSideHair = (sideSign: 1 | -1, sideCfg: CharacterHairSideConfig) => {
    if (!sideCfg.enabled) return;

    const sideGroup = new THREE.Group();
    sideGroup.name = sideSign > 0 ? 'HairSide_L' : 'HairSide_R';
    const effOffX = sideSign > 0 ? sideCfg.offsetX : (cfg.mirrorSides ? -sideCfg.offsetX : sideCfg.offsetX);
    sideGroup.position.set(effOffX, sideCfg.offsetY, sideCfg.offsetZ);

    // Scale side around its own crown-side pivot so scaling doesn't cross over the center part
    const pivotX = partX + sideSign * (halfPartGap + rx * 0.32);
    const pivotY = -ry * 0.18;
    const pivotGroup = new THREE.Group();
    pivotGroup.position.set(pivotX, pivotY, 0);
    pivotGroup.scale.setScalar(THREE.MathUtils.clamp(sideCfg.scale, 0.45, 1.9));
    const inner = new THREE.Group();
    inner.position.set(-pivotX, -pivotY, 0);
    pivotGroup.add(inner);
    sideGroup.add(pivotGroup);
    scaleGroup.add(sideGroup);

    const hug = sideCfg.skinHug;
    const full = THREE.MathUtils.clamp(sideCfg.fullness, 0.35, 2.2);
    const flat = THREE.MathUtils.clamp(sideCfg.flatness, 0.35, 1.9);
    const len = THREE.MathUtils.clamp(sideCfg.length, 0.18, 2.4);
    const spike = THREE.MathUtils.clamp(sideCfg.spikiness, 0, 1);
    const puff = THREE.MathUtils.clamp(sideCfg.puffiness, 0, 1);
    const pScale = THREE.MathUtils.clamp(sideCfg.puffScale, 0.35, 2.1);
    const flare = THREE.MathUtils.clamp(sideCfg.flare, -1, 1);
    const bangs = THREE.MathUtils.clamp(sideCfg.bangsDrop, 0, 1);

    const partRootX = partX + sideSign * Math.max(0.002, halfPartGap);
    const lockR = r * 0.16 * full;
    // Offset centerline by roughly half ribbon thickness so hair sits flush outside scalp curve
    const surfaceOffset = hug + lockR * 0.46;
    const drapeDrop = r * (0.18 + len * 1.15);

    // 1. AFRO DUAL-SIDE PUFF CLOUD LAYOUT
    if (cfg.layout === 'afroSides') {
      const puffBaseR = r * 0.24 * pScale * (0.72 + full * 0.28);
      const puffCountPhi = 4;
      const puffCountAz = 6;
      for (let pi = 0; pi < puffCountPhi; pi++) {
        const pf = pi / (puffCountPhi - 1);
        const phi = THREE.MathUtils.lerp(0.16, 1.28 + Math.min(0.45, (len - 0.7) * 0.35), pf);
        for (let ai = 0; ai < puffCountAz; ai++) {
          const af = ai / (puffCountAz - 1);
          const azStart = THREE.MathUtils.lerp(0.58, 0.24, bangs) + af * (Math.PI - THREE.MathUtils.lerp(0.58, 0.24, bangs));
          const seed = hashInt01((pi * 31 + ai * 17) * (sideSign > 0 ? 3 : 7) + 19);
          const { point: p } = sampleHeadSurface(sideSign, phi, azStart, hug + puffBaseR * 0.48 + (seed - 0.5) * 0.014, flat);
          // Enforce strictly on side of part line
          const minX = partRootX + sideSign * puffBaseR * 0.38;
          if (sideSign > 0 ? p.x < minX : p.x > minX) {
            p.x = minX;
          }
          if (pf > 0.55) {
            p.x += sideSign * flare * 0.03 * pf;
            p.y -= Math.max(0, len - 0.75) * r * 0.42 * (pf - 0.5);
          }
          const pr = puffBaseR * (0.76 + seed * 0.36) * (1 - pf * 0.12);
          const geo = new THREE.SphereGeometry(pr, 11, 9);
          const m = new THREE.Mesh(geo, hairMat);
          m.position.copy(p);
          m.scale.set(1.06, THREE.MathUtils.clamp(0.75 + flat * 0.2, 0.6, 1.3), 1.02);
          m.castShadow = true;
          m.receiveShadow = true;
          inner.add(m);
        }
      }
    } else {
      // 2. PARTED LOCKS / SPIKY LOCKS BASE (anchored directly onto the SDF head surface)
      const isShortStyle = len < 0.65;
      // A) Crown & Side Drape Locks (9 overlapping ribbon locks fanning from temple -> ear -> occiput)
      const sideLockCount = 9;
      for (let i = 0; i < sideLockCount; i++) {
        const f = i / (sideLockCount - 1);
        const az = THREE.MathUtils.lerp(0.56, Math.PI * 0.96, f);
        const hSeed = hashInt01(i * 41 + 11);

        const zFrac = Math.cos(az) * 0.72;
        const pRoot = samplePartLineSurface(
          partRootX + sideSign * (0.003 + f * 0.005),
          zFrac,
          surfaceOffset + 0.004,
          flat
        ).point;

        const pUpper = sampleHeadSurface(sideSign, 0.4, az, surfaceOffset + 0.006, flat).point;
        pUpper.x = sideSign > 0 ? Math.max(partRootX + 0.01, pUpper.x) : Math.min(partRootX - 0.01, pUpper.x);

        const pCrownSide = sampleHeadSurface(sideSign, 0.78, az, surfaceOffset + 0.005 + spike * 0.008, flat).point;

        let lockPts: THREE.Vector3[];
        let pTip: THREE.Vector3;

        if (isShortStyle) {
          // Short haircuts hug the real skull down to the temple/ear/nape hairline
          const tipPhi = THREE.MathUtils.lerp(0.98, 1.44, (len - 0.18) / 0.47) + f * 0.1;
          const pMidLow = sampleHeadSurface(sideSign, (0.78 + tipPhi) * 0.5, az, surfaceOffset + 0.004, flat).point;
          const tipHit = sampleHeadSurface(
            sideSign,
            tipPhi,
            az,
            surfaceOffset + Math.max(0, flare) * 0.025 + spike * 0.032 * (0.4 + hSeed * 0.6),
            flat
          );
          pTip = tipHit.point;
          pTip.addScaledVector(tipHit.normal, flare * 0.018);
          lockPts = [pRoot, pUpper, pCrownSide, pMidLow, pTip];
        } else {
          // Medium / Long styles hug down past temples, then drape downward with controlled flare
          const templeHit = sampleHeadSurface(sideSign, 1.18, az, surfaceOffset + 0.008 + spike * 0.012, flat);
          const pTemple = templeHit.point;
          const extraDrop = Math.max(0.03, drapeDrop - r * 0.35) * (0.82 + Math.sin(f * Math.PI) * 0.18 + (hSeed - 0.5) * 0.1);
          const flareDist = flare * 0.048 + spike * 0.042 * (0.4 + hSeed * 0.6);
          const horizOut = new THREE.Vector3(templeHit.normal.x, 0, templeHit.normal.z);
          if (horizOut.lengthSq() > 1e-4) horizOut.normalize();

          const pMidDrop = pTemple
            .clone()
            .add(new THREE.Vector3(0, -extraDrop * 0.5, 0))
            .addScaledVector(horizOut, flareDist * 0.45);
          pTip = pTemple
            .clone()
            .add(new THREE.Vector3(0, -extraDrop, 0))
            .addScaledVector(horizOut, flareDist);
          lockPts = [pRoot, pUpper, pCrownSide, pTemple, pMidDrop, pTip];
        }

        addLockMesh(
          inner,
          lockPts,
          lockR * 0.88,
          lockR * 1.08,
          lockR * (0.46 - spike * 0.24),
          THREE.MathUtils.clamp(0.46 + full * 0.06, 0.38, 0.72),
          spike
        );

        // End curls or flipped bob curls at lock tips
        if (cfg.detailStyle === 'endCurls' && i >= 1) {
          const outDir = new THREE.Vector3(pTip.x, 0, pTip.z).normalize();
          const curlR = r * 0.13 * cfg.detailScale * (0.75 + hSeed * 0.35);
          const curlGeo = createSpiralCurlGeometry(
            pTip.clone().add(new THREE.Vector3(0, 0.01 + cfg.detailOffsetY, 0)),
            outDir,
            curlR,
            r * (0.28 + cfg.detailCurl * 0.16) * cfg.detailScale,
            1.1 + cfg.detailCurl * 0.9,
            lockR * 0.5 * cfg.detailScale
          );
          const curlMesh = new THREE.Mesh(curlGeo, hairMat);
          curlMesh.castShadow = true;
          inner.add(curlMesh);
        } else if (cfg.detailStyle === 'bobFlip' && i <= 7) {
          const outDir = new THREE.Vector3(pTip.x, 0, pTip.z).normalize();
          const fScale = cfg.detailScale;
          const flipPts = [
            pTip.clone().add(new THREE.Vector3(0, 0.014 + cfg.detailOffsetY, 0)),
            pTip.clone().addScaledVector(outDir, 0.032 * fScale).add(new THREE.Vector3(0, -0.008 * cfg.detailCurl + cfg.detailOffsetY, 0)),
            pTip.clone().addScaledVector(outDir, 0.064 * fScale).add(new THREE.Vector3(0, 0.02 * cfg.detailCurl + cfg.detailOffsetY, 0)),
            pTip.clone().addScaledVector(outDir, 0.052 * fScale).add(new THREE.Vector3(0, 0.044 * cfg.detailCurl + cfg.detailOffsetY, 0)),
          ];
          addLockMesh(inner, flipPts, lockR * 0.68, lockR * 0.62, lockR * 0.22, 0.62, 0.18);
        }
      }

      // B) Front Hairline / Bangs Locks (5 arched locks from high hairline at 0 down just over brow/upper eyes at 1)
      const bangCount = 5;
      const bangFloorY = THREE.MathUtils.lerp(
        eyeCenterY + eyeRadius * 1.55,
        eyeCenterY + eyeRadius * 0.2,
        bangs
      );
      const browForwardLift = surfaceOffset + 0.007 + bangs * 0.011;
      for (let b = 0; b < bangCount; b++) {
        const bf = b / (bangCount - 1);
        const bSeed = hashInt01(b * 23 + 5);
        const pStart = samplePartLineSurface(
          partRootX + sideSign * (0.003 + bf * 0.008),
          THREE.MathUtils.lerp(0.62, 0.22, bf),
          surfaceOffset + 0.004,
          flat
        ).point;

        const sweepAz = THREE.MathUtils.lerp(0.14 + halfPartGap * 1.2, 0.68, bf);
        const midPhi = THREE.MathUtils.lerp(0.28, 0.72, bangs);
        let dropPhi =
          THREE.MathUtils.lerp(0.36, 1.18 + Math.min(0.18, len * 0.08), bangs) + bf * 0.08;

        const pArch = sampleHeadSurface(
          sideSign,
          midPhi * 0.62,
          sweepAz * 0.72,
          surfaceOffset + 0.007,
          flat
        ).point;
        pArch.x =
          sideSign > 0 ? Math.max(partRootX + 0.006, pArch.x) : Math.min(partRootX - 0.006, pArch.x);

        let tipHit = sampleHeadSurface(
          sideSign,
          dropPhi,
          sweepAz,
          browForwardLift + Math.max(0, flare) * 0.015 + spike * 0.016,
          flat
        );
        // Gently stop bangs just over the brow / upper eye rim at max drop instead of slicing over pupils
        if (Math.abs(tipHit.point.x) < eyeSpacing + eyeRadius * 1.15 && tipHit.point.y < bangFloorY) {
          for (let step = 0; step < 4; step++) {
            dropPhi *= 0.84;
            tipHit = sampleHeadSurface(
              sideSign,
              dropPhi,
              sweepAz,
              browForwardLift + Math.max(0, flare) * 0.015 + spike * 0.016,
              flat
            );
            if (tipHit.point.y >= bangFloorY) break;
          }
        }
        const pMid = sampleHeadSurface(
          sideSign,
          (midPhi * 0.62 + dropPhi) * 0.55,
          sweepAz * 0.9,
          browForwardLift,
          flat
        ).point;
        const pTip = tipHit.point;
        pTip.x += sideSign * ((1 - bangs) * 0.014 + bf * 0.012);
        pTip.z += 0.006 + bangs * 0.008 + spike * 0.012 * bSeed;

        addLockMesh(
          inner,
          [pStart, pArch, pMid, pTip],
          lockR * 0.78,
          lockR * 0.94,
          lockR * (0.38 - spike * 0.18),
          0.46,
          Math.max(0.06, spike * 0.8)
        );
      }

      // C) Back Nape Locks (4 overlapping ribbon locks hugging the rear skull & nape)
      const backCount = 4;
      for (let k = 0; k < backCount; k++) {
        const kf = k / (backCount - 1);
        const az = THREE.MathUtils.lerp(Math.PI * 0.74, Math.PI * 0.99, kf);
        const pRoot = samplePartLineSurface(
          partRootX + sideSign * (0.004 + (1 - kf) * 0.01),
          -THREE.MathUtils.lerp(0.32, 0.72, kf),
          surfaceOffset + 0.004,
          flat
        ).point;
        const pUpperBack = sampleHeadSurface(sideSign, 0.68, az, surfaceOffset + 0.005, flat).point;
        const backMidHit = sampleHeadSurface(sideSign, 1.24, az, surfaceOffset + 0.006, flat);
        const pBackMid = backMidHit.point;
        pBackMid.x = sideSign > 0
          ? Math.max(partRootX + (1 - kf) * 0.008, pBackMid.x)
          : Math.min(partRootX - (1 - kf) * 0.008, pBackMid.x);

        let lockPts: THREE.Vector3[];
        let pTip: THREE.Vector3;

        if (isShortStyle) {
          const napePhi = THREE.MathUtils.lerp(1.38, 1.72, (len - 0.18) / 0.47);
          const napeHit = sampleHeadSurface(sideSign, napePhi, az, surfaceOffset + Math.max(0, flare) * 0.018, flat);
          pTip = napeHit.point;
          lockPts = [pRoot, pUpperBack, pBackMid, pTip];
        } else {
          const extraDrop = Math.max(0.03, drapeDrop - r * 0.32) * (0.88 + (1 - kf) * 0.1);
          const pBackLow = pBackMid
            .clone()
            .add(new THREE.Vector3(0, -extraDrop * 0.55, -0.008 - flare * 0.015));
          pTip = pBackMid
            .clone()
            .add(new THREE.Vector3(sideSign * flare * 0.018, -extraDrop, -0.014 - flare * 0.034 - spike * 0.025));
          lockPts = [pRoot, pUpperBack, pBackMid, pBackLow, pTip];
        }

        addLockMesh(
          inner,
          lockPts,
          lockR * 0.9,
          lockR * 1.08,
          lockR * (0.48 - spike * 0.24),
          0.5,
          spike
        );

        if (cfg.detailStyle === 'endCurls' && k < 3) {
          const outDir = new THREE.Vector3(pTip.x * 0.35, 0, -1).normalize();
          const curlGeo = createSpiralCurlGeometry(
            pTip.clone().add(new THREE.Vector3(0, 0.01 + cfg.detailOffsetY, 0)),
            outDir,
            r * 0.12 * cfg.detailScale,
            r * (0.26 + cfg.detailCurl * 0.15) * cfg.detailScale,
            1.1 + cfg.detailCurl * 0.8,
            lockR * 0.48 * cfg.detailScale
          );
          inner.add(new THREE.Mesh(curlGeo, hairMat));
        }
      }

      // D) Extra Dynamic Spike Tufts when spikySides or spikiness > 0.35
      if (cfg.layout === 'spikySides' || spike > 0.35) {
        const spikeCount = cfg.layout === 'spikySides' ? 6 : 4;
        const sStrength = cfg.layout === 'spikySides' ? Math.max(0.45, spike) : spike;
        for (let sp = 0; sp < spikeCount; sp++) {
          const sf = sp / (spikeCount - 1);
          const az = THREE.MathUtils.lerp(0.35, Math.PI * 0.88, sf);
          const phi = 0.34 + (sp % 2) * 0.32;
          const baseHit = sampleHeadSurface(sideSign, phi, az, surfaceOffset * 0.85, flat);
          const pBase = baseHit.point;
          pBase.x = sideSign > 0 ? Math.max(partRootX + 0.01, pBase.x) : Math.min(partRootX - 0.01, pBase.x);
          const outN = baseHit.normal.clone().lerp(new THREE.Vector3(0, 0.35, -0.25).normalize(), 0.2).normalize();
          const spikeLen = r * (0.38 + len * 0.34) * sStrength;
          const pMid = pBase.clone().addScaledVector(outN, spikeLen * 0.52);
          const pEnd = pBase.clone().addScaledVector(outN, spikeLen).add(new THREE.Vector3(sideSign * flare * 0.018, 0.015 * flat, 0));
          addLockMesh(inner, [pBase, pMid, pEnd], lockR * 0.88, lockR * 0.68, 0.004, 0.75, 0.95);
        }
      }

      // E) Individual Smaller Curly Puffs Overlay ("puffier with individual smaller puffs")
      if (puff > 0.05) {
        const puffCount = Math.round(6 + puff * 12);
        const puffRBase = r * 0.145 * pScale * (0.65 + puff * 0.45) * (0.75 + full * 0.25);
        for (let pi = 0; pi < puffCount; pi++) {
          const pf = pi / Math.max(1, puffCount - 1);
          const h1 = hashInt01(pi * 53 + (sideSign > 0 ? 7 : 13));
          const h2 = hashInt01(pi * 79 + 3);
          const phi = THREE.MathUtils.lerp(0.18, 1.2 + Math.min(0.35, (len - 0.5) * 0.22), h1);
          const az = THREE.MathUtils.lerp(0.3 + (1 - bangs) * 0.22, Math.PI * 0.95, pf);
          const hit = sampleHeadSurface(sideSign, phi, az, hug + puffRBase * 0.48 + puff * 0.012, flat);
          const pt = hit.point;
          const minX = partRootX + sideSign * puffRBase * 0.48;
          if (sideSign > 0 ? pt.x < minX : pt.x > minX) pt.x = minX;
          if (phi > 0.9) pt.y -= Math.max(0, len - 0.6) * r * 0.38 * h2;
          const rad = puffRBase * (0.68 + h2 * 0.52);
          const puffMesh = new THREE.Mesh(new THREE.SphereGeometry(rad, 9, 8), hairMat);
          puffMesh.position.copy(pt);
          puffMesh.scale.set(1.05, 0.92, 1.0);
          puffMesh.castShadow = true;
          inner.add(puffMesh);
        }
      }
    }

    // F) Side-mounted Details: Pigtails & Twin Space Buns
    if (cfg.detailStyle === 'pigtails') {
      const ds = cfg.detailScale;
      const anchor = sampleHeadSurface(sideSign, 1.15, Math.PI * 0.62, hug + 0.016, flat).point;
      anchor.y += cfg.detailOffsetY;
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.032 * ds, 0.011 * ds, 8, 16), accentMat);
      tie.position.copy(anchor);
      tie.rotation.y = sideSign * 0.72;
      inner.add(tie);

      const tailPts = [
        anchor.clone(),
        anchor.clone().add(new THREE.Vector3(sideSign * 0.065 * ds, -0.02 * ds, -0.018 * ds)),
        anchor.clone().add(new THREE.Vector3(sideSign * 0.095 * ds, -0.14 * ds * (0.7 + len * 0.35), -0.03 * ds)),
        anchor.clone().add(new THREE.Vector3(sideSign * (0.075 + 0.035 * cfg.detailCurl) * ds, -0.24 * ds * (0.7 + len * 0.35), 0.01 * ds)),
      ];
      addLockMesh(inner, tailPts, 0.042 * ds, 0.048 * ds, 0.014 * ds, 0.82, 0.15);
      if (cfg.detailCurl > 0.25) {
        const tipPt = tailPts[tailPts.length - 1];
        const curlGeo = createSpiralCurlGeometry(
          tipPt,
          new THREE.Vector3(sideSign * 0.6, 0, 0.8).normalize(),
          0.022 * ds * cfg.detailCurl,
          0.055 * ds,
          1.2 * cfg.detailCurl,
          0.016 * ds
        );
        inner.add(new THREE.Mesh(curlGeo, hairMat));
      }
    } else if (cfg.detailStyle === 'twinBuns') {
      const ds = cfg.detailScale;
      const bunAnchor = sampleHeadSurface(sideSign, 0.68, Math.PI * 0.56, hug + 0.015, flat).point;
      bunAnchor.y += cfg.detailOffsetY;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042 * ds, 0.011 * ds, 8, 16), accentMat);
      ring.position.copy(bunAnchor);
      ring.rotation.x = Math.PI * 0.45;
      ring.rotation.y = sideSign * 0.45;
      inner.add(ring);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38 * ds, 14, 12), hairMat);
      bun.position.copy(bunAnchor).add(new THREE.Vector3(sideSign * 0.018 * ds, 0.026 * ds, -0.01 * ds));
      bun.scale.set(1.05, 0.9, 1.05);
      bun.castShadow = true;
      inner.add(bun);
    }
  };

  // Layout dispatcher
  if (cfg.layout === 'crest') {
    if (doc.hairStyle === 'curlSwirl') {
      addLockMesh(
        scaleGroup,
        [
          new THREE.Vector3(0, -0.005, 0),
          new THREE.Vector3(0, 0.1, 0.04),
          new THREE.Vector3(0, 0.14, 0.11),
          new THREE.Vector3(0, 0.09, 0.13),
        ],
        0.048,
        0.042,
        0.012,
        0.85,
        0.05
      );
    } else if (doc.hairStyle === 'featherTuft') {
      // 4 plump, curved bird crown feather tufts arching gracefully on top of the head
      const tuftSpecs: {
        pts: [number, number, number][];
        rBase: number;
        rMid: number;
        rTip: number;
      }[] = [
        // 1. Tall hero center plume curving up and arching right (-X in camera view)
        {
          pts: [
            [0.004, -0.012, 0.008],
            [-0.012, 0.072, 0.012],
            [-0.048, 0.128, 0.004],
          ],
          rBase: 0.024,
          rMid: 0.036,
          rTip: 0.009,
        },
        // 2. Medium-tall companion plume arching right underneath the hero plume
        {
          pts: [
            [-0.014, -0.012, 0.002],
            [-0.048, 0.055, 0.006],
            [-0.095, 0.078, -0.004],
          ],
          rBase: 0.021,
          rMid: 0.032,
          rTip: 0.008,
        },
        // 3. Jaunty lower right plume flaring outward
        {
          pts: [
            [-0.022, -0.014, -0.006],
            [-0.062, 0.026, -0.004],
            [-0.102, 0.036, -0.012],
          ],
          rBase: 0.018,
          rMid: 0.026,
          rTip: 0.007,
        },
        // 4. Short left accent plume curving up on the left side of the cluster
        {
          pts: [
            [0.022, -0.012, 0.002],
            [0.038, 0.042, 0.004],
            [0.024, 0.078, -0.006],
          ],
          rBase: 0.018,
          rMid: 0.027,
          rTip: 0.007,
        },
      ];
      for (const spec of tuftSpecs) {
        addLockMesh(
          scaleGroup,
          spec.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
          spec.rBase,
          spec.rMid,
          spec.rTip,
          0.46,
          0.35
        );
      }
    } else if (doc.hairStyle === 'horseMane') {
      addLockMesh(
        scaleGroup,
        [
          new THREE.Vector3(0, 0.01, 0.02),
          new THREE.Vector3(0, 0.06, 0.09),
          new THREE.Vector3(0, 0.03, 0.14),
        ],
        0.038,
        0.032,
        0.01,
        0.65,
        0.4
      );
      for (let i = 0; i < 6; i++) {
        const f = i / 5;
        const backHit = sampleHeadSurface(1, 0.7 + f * 0.95, Math.PI, 0.015, 1.0);
        addLockMesh(
          scaleGroup,
          [
            backHit.point.clone().setX(0),
            backHit.point.clone().setX(0).add(new THREE.Vector3(0, 0.04, -0.06)),
            backHit.point.clone().setX(0).add(new THREE.Vector3(0, 0.0, -0.11)),
          ],
          0.042,
          0.035,
          0.012,
          0.55,
          0.45
        );
      }
    } else {
      // Mohawk / Crest
      const spCount = 5;
      const crestFlat = cfg.left.flatness;
      const crestLen = cfg.left.length;
      for (let i = 0; i < spCount; i++) {
        const zFrac = 0.7 - (i / (spCount - 1)) * 1.45;
        const root = samplePartLineSurface(0, zFrac, 0.005, crestFlat);
        addLockMesh(
          scaleGroup,
          [
            root.point.clone(),
            root.point.clone().addScaledVector(root.normal, (0.08 + crestLen * 0.08) * crestFlat),
            root.point.clone().addScaledVector(root.normal, (0.14 + crestLen * 0.11) * crestFlat).add(new THREE.Vector3(0, 0, -0.02)),
          ],
          0.04 * cfg.left.fullness,
          0.032 * cfg.left.fullness,
          0.005,
          0.48,
          Math.max(0.5, cfg.left.spikiness)
        );
      }
    }
  } else if (cfg.layout === 'mane') {
    const count = 12;
    const mScale = (cfg.left.fullness + cfg.right.fullness) * 0.5;
    const mPuff = (cfg.left.puffScale + cfg.right.puffScale) * 0.5;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const hit = sampleHeadSurface(a <= Math.PI ? 1 : -1, Math.min(Math.PI * 0.9, Math.abs(Math.sin(a)) * 1.2 + 0.35), Math.PI * 0.55, cfg.left.skinHug + r * 0.16, cfg.left.flatness);
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.5 * mScale * mPuff, 12, 10),
        hairMat
      );
      puff.position.set(
        Math.sin(a) * r * (1.1 + cfg.left.skinHug),
        skullCy + Math.cos(a) * r * 1.02 * cfg.left.flatness,
        Math.min(-0.02, hit.point.z - rz * 0.18)
      );
      puff.scale.set(1.0, 1.0, 0.85);
      puff.castShadow = true;
      scaleGroup.add(puff);
    }
  } else {
    // Dual-side symmetric or asymmetric hair base
    buildSideHair(1, cfg.left);
    buildSideHair(-1, cfg.mirrorSides ? cfg.left : cfg.right);
  }

  // Global Back/Top Details (Ponytail, High Bun, Braided Crown, Pompadour Crest)
  const ds = cfg.detailScale;
  const dOffY = cfg.detailOffsetY;
  if (cfg.detailStyle === 'ponytail') {
    const tieHit = sampleHeadSurface(1, 1.18, Math.PI, 0.018, 1.0);
    const tiePos = tieHit.point.clone().setX(0);
    tiePos.y += dOffY;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.036 * ds, 0.012 * ds, 8, 16), accentMat);
    tie.position.copy(tiePos);
    scaleGroup.add(tie);

    for (let j = -1; j <= 1; j++) {
      const xOff = j * 0.018 * ds;
      addLockMesh(
        scaleGroup,
        [
          tiePos.clone().add(new THREE.Vector3(xOff * 0.3, 0, 0.02)),
          tiePos.clone().add(new THREE.Vector3(xOff, -0.02 * ds, -0.075 * ds)),
          tiePos.clone().add(new THREE.Vector3(xOff * 1.15, -0.14 * ds, -0.11 * ds)),
          tiePos.clone().add(new THREE.Vector3(xOff * 0.9, -0.26 * ds, -0.06 * ds + 0.03 * cfg.detailCurl * ds)),
        ],
        0.034 * ds,
        0.038 * ds,
        0.01 * ds,
        0.72,
        0.18
      );
    }
  } else if (cfg.detailStyle === 'highBun') {
    const bunCenter = samplePartLineSurface(0, -0.22, 0.02, 1.0).point;
    bunCenter.y += dOffY;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.052 * ds, 0.014 * ds, 8, 18), accentMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.copy(bunCenter).add(new THREE.Vector3(0, -0.008 * ds, 0));
    scaleGroup.add(band);

    const bun = new THREE.Mesh(new THREE.SphereGeometry(r * 0.54 * ds, 16, 14), hairMat);
    bun.scale.set(1.06, 0.88, 1.06);
    bun.position.copy(bunCenter).add(new THREE.Vector3(0, 0.032 * ds, 0));
    bun.castShadow = true;
    scaleGroup.add(bun);
  } else if (cfg.detailStyle === 'braidPlait') {
    const links = 16;
    for (let i = 0; i < links; i++) {
      const a = (i / links) * Math.PI * 2;
      const sideS: 1 | -1 = Math.sin(a) >= 0 ? 1 : -1;
      const az = Math.atan2(Math.abs(Math.sin(a)), Math.cos(a));
      const hit = sampleHeadSurface(sideS, 0.82, az, 0.018, 1.0);
      const link = new THREE.Mesh(
        new THREE.SphereGeometry(0.028 * ds, 10, 8),
        i % 4 === 0 ? accentMat : hairMat
      );
      link.position.copy(hit.point).add(new THREE.Vector3(0, dOffY, 0));
      link.scale.set(1.12, 0.85, 1.12);
      scaleGroup.add(link);
    }
    const backHit = sampleHeadSurface(1, 1.35, Math.PI, 0.02, 1.0).point.setX(0);
    for (let p = 0; p < 6; p++) {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.034 * ds * (1 - p * 0.1), 10, 8),
        hairMat
      );
      bead.position.set(
        (p % 2 === 0 ? 1 : -1) * 0.011 * ds,
        backHit.y + dOffY - p * 0.052 * ds,
        backHit.z - p * 0.012 * ds
      );
      scaleGroup.add(bead);
    }
  } else if (cfg.detailStyle === 'pompCrest') {
    for (let i = -1; i <= 1; i++) {
      const xOff = i * r * 0.22 * ds;
      const pBack = samplePartLineSurface(xOff * 0.7, -0.25, 0.01, 1.0).point;
      const pTop = samplePartLineSurface(xOff * 0.9, 0.2, 0.058 * ds, 1.0).point;
      const pFront = samplePartLineSurface(xOff * 0.85, 0.65, 0.044 * ds, 1.0).point;
      const pEnd = samplePartLineSurface(xOff * 0.6, 0.85, 0.008, 1.0).point;
      pBack.y += dOffY;
      pTop.y += dOffY;
      pFront.y += dOffY;
      pEnd.y += dOffY;
      addLockMesh(
        scaleGroup,
        [pBack, pTop, pFront, pEnd],
        r * 0.26 * ds,
        r * 0.34 * ds,
        r * 0.18 * ds,
        0.72,
        0.05
      );
    }
  }

  return rootGroup;
}

interface ExtraFurHostGeo {
  geometry: THREE.BufferGeometry;
  boneIndex: number;
  worldMatrix: THREE.Matrix4;
  seamZones: Int16Array;
  earCenterWorld?: THREE.Vector3;
}

/**
 * Builds high-resolution sculpted round bear/squirrel ear geometry with a crisp smooth concave
 * inner ear dish and plush rounded outer rim — zero Marching Cubes asymmetry or voxel dents.
 */
function buildSculptedRoundEarGeometry(
  eScale: number,
  earColorHex: string,
  innerEarColorHex: string,
  hasInnerEar: boolean,
  innerDepth: number,
  innerScale: number,
  coat: CharacterSurfaceCoatConfig
): { geometry: THREE.BufferGeometry; seamZones: Int16Array } {
  const radialSegs = 40;
  const ringSegs = 20;
  const rx = 0.056 * eScale;
  const ry = 0.060 * eScale;
  const backThick = 0.024 * eScale;
  const rimPeakZ = 0.011 * eScale;
  const dishDepth = hasInnerEar ? (0.004 + innerDepth * 0.017) * eScale : 0;
  const iScale = THREE.MathUtils.clamp(innerScale, 0.25, 1.15);
  const tInnerEdge = THREE.MathUtils.clamp(0.41 * iScale, 0.08, 0.46);

  const earCol = new THREE.Color(earColorHex);
  const inCol = new THREE.Color(innerEarColorHex);
  const tmpC = new THREE.Color();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const furCovers: number[] = [];
  const seamZonesArr: number[] = [];
  const indices: number[] = [];

  const isFurCoat = coat.mode.startsWith('fur') || coat.mode.startsWith('feathers');

  for (let ri = 0; ri <= ringSegs; ri++) {
    const t = ri / ringSegs; // 0 = front center, 0.48 = outer rim crest, 1.0 = back center
    let rFrac = 0;
    let zVal = 0;
    if (t <= 0.48) {
      const u = t / 0.48;
      rFrac = Math.sin(u * Math.PI * 0.5);
      if (hasInnerEar && innerDepth > 0.02) {
        if (t < tInnerEdge) {
          const uIn = t / tInnerEdge;
          const cup = Math.pow(Math.cos(uIn * Math.PI * 0.5), 1.35);
          zVal = rimPeakZ - dishDepth * cup;
        } else {
          const rimT = THREE.MathUtils.smoothstep(t, tInnerEdge, 0.48);
          zVal = rimPeakZ - 0.005 * eScale * rimT;
        }
      } else {
        zVal = (rimPeakZ + 0.006 * eScale) * Math.cos(u * Math.PI * 0.5);
      }
    } else {
      const u = (t - 0.48) / 0.52;
      rFrac = Math.cos(u * Math.PI * 0.5);
      const startZ = hasInnerEar && innerDepth > 0.02 ? rimPeakZ - 0.005 * eScale : 0;
      zVal = startZ * Math.cos(u * Math.PI * 0.5) - backThick * Math.sin(u * Math.PI * 0.5);
    }

    const isInner = hasInnerEar && t < tInnerEdge;
    const colorBlend = hasInnerEar
      ? THREE.MathUtils.smoothstep(t, tInnerEdge * 0.78, tInnerEdge * 1.02)
      : 1.0;
    tmpC.copy(inCol).lerp(earCol, colorBlend);

    const coverVal = !isFurCoat
      ? 0.0
      : isInner && !coat.innerEarFurEnabled
        ? 0.0
        : isInner
          ? 0.45
          : 1.0;
    const sz = isInner ? 89 : 88;

    for (let ai = 0; ai <= radialSegs; ai++) {
      const theta = (ai / radialSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Organic slightly pear-rounded bear/squirrel ear silhouette (broader upper lobe, snugger base)
      const widthMod = 1.0 + 0.07 * sinT - 0.04 * (1 - Math.abs(cosT)) * (sinT < 0 ? 1 : 0);
      const heightMod = 1.0 + 0.05 * sinT;
      const vx = cosT * rx * rFrac * widthMod;
      const vy = sinT * ry * rFrac * heightMod;

      positions.push(vx, vy, zVal);
      uvs.push(ai / radialSegs, t);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
      furCovers.push(coverVal);
      seamZonesArr.push(sz);
    }
  }

  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringSegs; ri++) {
    for (let ai = 0; ai < radialSegs; ai++) {
      const a = ri * stride + ai;
      const b = a + 1;
      const c = (ri + 1) * stride + ai;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFurCover', new THREE.Float32BufferAttribute(furCovers, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Fix pole & 360-degree UV seam normals so center dish and back are silky smooth
  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  for (let ai = 0; ai <= radialSegs; ai++) {
    normAttr.setXYZ(ai, 0, 0, 1);
    normAttr.setXYZ(ringSegs * stride + ai, 0, 0, -1);
  }
  for (let ri = 1; ri < ringSegs; ri++) {
    const i0 = ri * stride;
    const i1 = ri * stride + radialSegs;
    const nx = (normAttr.getX(i0) + normAttr.getX(i1)) * 0.5;
    const ny = (normAttr.getY(i0) + normAttr.getY(i1)) * 0.5;
    const nz = (normAttr.getZ(i0) + normAttr.getZ(i1)) * 0.5;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / nLen, ny / nLen, nz / nLen);
    normAttr.setXYZ(i1, nx / nLen, ny / nLen, nz / nLen);
  }
  normAttr.needsUpdate = true;

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return { geometry, seamZones: new Int16Array(seamZonesArr) };
}

type SculptedBladeEarStyle =
  | 'rabbitLong'
  | 'rabbitFloppy'
  | 'catFoxTriangle'
  | 'animalPerk'
  | 'horsePerked'
  | 'dogFloppy'
  | 'floppy'
  | 'elfPointed'
  | 'bat'
  | 'fin';

function isSculptedBladeEarStyle(style: CharacterEarStyle): style is SculptedBladeEarStyle {
  return (
    style === 'rabbitLong' ||
    style === 'rabbitFloppy' ||
    style === 'catFoxTriangle' ||
    style === 'animalPerk' ||
    style === 'horsePerked' ||
    style === 'dogFloppy' ||
    style === 'floppy' ||
    style === 'elfPointed' ||
    style === 'bat' ||
    style === 'fin'
  );
}

interface EarSidePlacement {
  rootPt: THREE.Vector3;
  socketPt: THREE.Vector3;
  socketRadii: [number, number, number];
  earCenterOffset: THREE.Vector3;
  protectRadius: number;
}

function computeEarSidePlacement(
  style: CharacterEarStyle,
  side: -1 | 1,
  doc: CharacterMakerDoc,
  ext: ResolvedCharacterExtras,
  headCenterY: number,
  headTopY: number
): EarSidePlacement {
  const eScale = doc.earSize;
  const headSideX = doc.head.midRadius * (doc.head.squashX ?? 1) * 0.88;
  const earBaseY = headCenterY + 0.015;
  const earBaseZ = doc.headForwardTilt - 0.01;
  const crownY = ext.headCrown.offsetY;
  const crownZ = ext.headCrown.offsetZ;
  const offX = ext.earOffsetX;
  const offY = ext.earOffsetY;
  const offZ = ext.earOffsetZ;

  if (style === 'rabbitLong') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.52 + offX),
      headTopY + doc.head.endRadius * 0.65 + crownY + offY,
      earBaseZ + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.008 * eScale,
        rootPt.y - 0.012 * eScale,
        rootPt.z - 0.003
      ),
      socketRadii: [0.028 * eScale, 0.022 * eScale, 0.018 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.032 * eScale, 0.135 * eScale, 0.010 * eScale),
      protectRadius: 0.072 * eScale,
    };
  }
  if (style === 'rabbitFloppy') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.85 + offX),
      earBaseY + 0.055 + offY,
      earBaseZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.014 * eScale,
        rootPt.y - 0.004 * eScale,
        rootPt.z
      ),
      socketRadii: [0.024 * eScale, 0.024 * eScale, 0.022 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.045 * eScale, -0.075 * eScale, 0.020 * eScale),
      protectRadius: 0.068 * eScale,
    };
  }
  if (style === 'squirrelRound') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.64 + offX),
      headTopY + doc.head.endRadius * 0.72 + crownY + offY,
      earBaseZ - 0.005 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        side * (headSideX * 0.64 * 0.78 + offX * 0.85),
        rootPt.y - 0.018 * eScale,
        rootPt.z - 0.004
      ),
      socketRadii: [0.022 * eScale, 0.024 * eScale, 0.016 * eScale],
      earCenterOffset: new THREE.Vector3(0, 0, 0),
      protectRadius: 0.064 * eScale,
    };
  }
  if (style === 'catFoxTriangle' || style === 'animalPerk') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.6 + offX),
      headTopY + doc.head.endRadius * 0.56 + crownY + offY,
      earBaseZ - 0.01 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.010 * eScale,
        rootPt.y - 0.010 * eScale,
        rootPt.z - 0.003
      ),
      socketRadii: [0.032 * eScale, 0.022 * eScale, 0.018 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.024 * eScale, 0.068 * eScale, 0.012 * eScale),
      protectRadius: 0.068 * eScale,
    };
  }
  if (style === 'horsePerked') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.54 + offX),
      headTopY + doc.head.endRadius * 0.68 + crownY + offY,
      earBaseZ - 0.015 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.008 * eScale,
        rootPt.y - 0.012 * eScale,
        rootPt.z - 0.003
      ),
      socketRadii: [0.024 * eScale, 0.022 * eScale, 0.018 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.022 * eScale, 0.072 * eScale, 0.018 * eScale),
      protectRadius: 0.062 * eScale,
    };
  }
  if (style === 'antennae') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.42 + offX),
      headTopY + 0.03 + crownY + offY,
      earBaseZ + 0.03 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(rootPt.x, rootPt.y - 0.012 * eScale, rootPt.z),
      socketRadii: [0.016 * eScale, 0.016 * eScale, 0.016 * eScale],
      earCenterOffset: new THREE.Vector3(0, 0.08 * eScale, 0.02),
      protectRadius: 0.04 * eScale,
    };
  }
  // Side-mounted styles: human, elfPointed, floppy, dogFloppy, bat, fin
  const rootPt = new THREE.Vector3(
    side * (headSideX + offX),
    earBaseY + offY,
    earBaseZ + offZ
  );
  const centerOffset =
    style === 'floppy' || style === 'dogFloppy'
      ? new THREE.Vector3(side * 0.045 * eScale, -0.048 * eScale, 0.020 * eScale)
      : style === 'elfPointed'
        ? new THREE.Vector3(side * 0.072 * eScale, 0.030 * eScale, -0.020 * eScale)
        : style === 'bat' || style === 'fin'
          ? new THREE.Vector3(side * 0.078 * eScale, 0.046 * eScale, -0.012 * eScale)
          : new THREE.Vector3(side * 0.018 * eScale, 0, 0);
  return {
    rootPt,
    socketPt: new THREE.Vector3(rootPt.x - side * 0.012 * eScale, rootPt.y, rootPt.z),
    socketRadii: [0.024 * eScale, 0.026 * eScale, 0.020 * eScale],
    earCenterOffset: centerOffset,
    protectRadius: 0.068 * eScale,
  };
}

/**
 * Builds watertight, high-resolution sculpted animal/fantasy blade ear geometry (rabbit, fox/cat/owl,
 * horse, floppy dog/rabbit, elf, bat/fin) directly on headB.bone so ears stay crisp and perfectly
 * synced with neck lowering, crown adjustments, and fur coats at all mesh resolutions.
 */
function buildSculptedBladeEarGeometry(
  style: SculptedBladeEarStyle,
  side: -1 | 1,
  eScale: number,
  earTilt: number,
  earColorHex: string,
  innerEarColorHex: string,
  tipColorHex: string,
  hasInnerEar: boolean,
  innerDepth: number,
  innerScale: number,
  coat: CharacterSurfaceCoatConfig
): { geometry: THREE.BufferGeometry; seamZones: Int16Array } {
  const uSegs = 28;
  const vSegs = 28;
  const iScale = THREE.MathUtils.clamp(innerScale, 0.25, 1.15);
  const iDepth = THREE.MathUtils.clamp(innerDepth, 0, 1);

  let spinePts: THREE.Vector3[];
  let refFront: THREE.Vector3;
  let hasTipGradient = false;
  let profileWidth: (u: number) => number;
  let profileFrontThick: (u: number) => number;
  let profileBackThick: (u: number) => number;
  let dishSpan: [number, number] = [0.14, 0.86];
  let dishWidthFrac = 0.72;

  switch (style) {
    case 'rabbitLong': {
      spinePts = [
        new THREE.Vector3(0, -0.012 * eScale, 0),
        new THREE.Vector3(side * 0.035 * eScale, 0.14 * eScale, -0.01),
        new THREE.Vector3(side * (0.060 + earTilt * 0.06) * eScale, 0.29 * eScale, -0.035),
      ];
      refFront = new THREE.Vector3(-side * 0.14, 0.06, 0.98).normalize();
      hasTipGradient = true;
      profileWidth = (u) =>
        (0.038 + 0.015 * Math.sin(Math.min(1, u * 1.18) * Math.PI) - 0.016 * Math.pow(u, 2.2)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.019, 0.011, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.023, 0.013, u) * eScale;
      dishSpan = [0.10, 0.86];
      dishWidthFrac = 0.68;
      break;
    }
    case 'rabbitFloppy': {
      spinePts = [
        new THREE.Vector3(-side * 0.010 * eScale, 0.005 * eScale, 0),
        new THREE.Vector3(side * (0.062 + Math.max(0, earTilt) * 0.03) * eScale, -0.075 * eScale, 0.016),
        new THREE.Vector3(side * (0.078 + earTilt * 0.04) * eScale, -0.245 * eScale, 0.040),
      ];
      refFront = new THREE.Vector3(-side * 0.78, 0.0, 0.62).normalize();
      hasTipGradient = true;
      profileWidth = (u) =>
        (0.034 + 0.024 * Math.sin(Math.pow(u, 0.75) * Math.PI) * (1 - 0.15 * u)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.013, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.015, u) * eScale;
      dishSpan = [0.12, 0.84];
      dishWidthFrac = 0.66;
      break;
    }
    case 'catFoxTriangle':
    case 'animalPerk': {
      spinePts = [
        new THREE.Vector3(0, -0.012 * eScale, 0),
        new THREE.Vector3(side * (0.026 + earTilt * 0.02) * eScale, 0.072 * eScale, 0.004),
        new THREE.Vector3(side * (0.052 + earTilt * 0.045) * eScale, 0.148 * eScale, 0.008),
      ];
      refFront = new THREE.Vector3(-side * 0.18, 0.05, 0.98).normalize();
      profileWidth = (u) =>
        Math.max(0.006, 0.055 * Math.pow(1 - u * 0.86, 0.85)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.022, 0.009, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.027, 0.012, u) * eScale;
      dishSpan = [0.12, 0.84];
      dishWidthFrac = 0.70;
      break;
    }
    case 'horsePerked': {
      spinePts = [
        new THREE.Vector3(0, -0.012 * eScale, 0),
        new THREE.Vector3(side * 0.028 * eScale, 0.075 * eScale, 0.012 * eScale),
        new THREE.Vector3(side * (0.036 + earTilt * 0.03) * eScale, 0.145 * eScale, 0.025 * eScale),
      ];
      refFront = new THREE.Vector3(-side * 0.28, 0.05, 0.96).normalize();
      profileWidth = (u) =>
        (0.029 + 0.012 * Math.sin(u * Math.PI) - 0.016 * Math.pow(u, 2.0)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.020, 0.010, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.024, 0.012, u) * eScale;
      dishSpan = [0.12, 0.85];
      dishWidthFrac = 0.66;
      break;
    }
    case 'dogFloppy':
    case 'floppy': {
      spinePts = [
        new THREE.Vector3(-side * 0.010 * eScale, 0.005 * eScale, 0),
        new THREE.Vector3(side * (0.058 + Math.max(0, earTilt) * 0.025) * eScale, -0.040 * eScale, 0.010),
        new THREE.Vector3(side * (0.082 + earTilt * 0.035) * eScale, -0.168 * eScale, 0.030),
      ];
      refFront = new THREE.Vector3(-side * 0.78, 0.0, 0.62).normalize();
      profileWidth = (u) =>
        (0.034 + 0.018 * Math.sin(Math.pow(u, 0.8) * Math.PI)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.012, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.014, u) * eScale;
      dishSpan = [0.12, 0.82];
      dishWidthFrac = 0.65;
      break;
    }
    case 'elfPointed': {
      spinePts = [
        new THREE.Vector3(-side * 0.012 * eScale, 0, 0),
        new THREE.Vector3(side * 0.082 * eScale, (0.032 + earTilt * 0.04) * eScale, -0.036 * eScale),
        new THREE.Vector3(side * 0.162 * eScale, (0.068 + earTilt * 0.08) * eScale, -0.075 * eScale),
      ];
      refFront = new THREE.Vector3(-side * 0.34, 0.12, 0.93).normalize();
      profileWidth = (u) =>
        Math.max(0.005, 0.037 * Math.pow(1 - u * 0.88, 0.82)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.007, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.009, u) * eScale;
      dishSpan = [0.14, 0.82];
      dishWidthFrac = 0.66;
      break;
    }
    case 'bat':
    case 'fin':
    default: {
      spinePts = [
        new THREE.Vector3(-side * 0.012 * eScale, 0, 0),
        new THREE.Vector3(side * 0.088 * eScale, (0.052 + earTilt * 0.03) * eScale, -0.022 * eScale),
        new THREE.Vector3(side * 0.170 * eScale, (0.095 + earTilt * 0.06) * eScale, -0.040 * eScale),
      ];
      refFront = new THREE.Vector3(-side * 0.25, 0.10, 0.96).normalize();
      profileWidth = (u) =>
        Math.max(0.008, (0.042 + 0.028 * Math.sin(u * Math.PI * 0.92)) * (1 - 0.72 * Math.pow(u, 1.8))) *
        eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.008, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.010, u) * eScale;
      dishSpan = [0.12, 0.84];
      dishWidthFrac = 0.68;
      break;
    }
  }

  const curve = new THREE.CatmullRomCurve3(spinePts);
  const earCol = new THREE.Color(earColorHex);
  const inCol = new THREE.Color(innerEarColorHex);
  const tipCol = new THREE.Color(tipColorHex || earColorHex);
  const baseOuterCol = new THREE.Color();
  const tmpC = new THREE.Color();
  const isFurCoat = coat.mode.startsWith('fur') || coat.mode.startsWith('feathers');

  const uDishStart = THREE.MathUtils.clamp(dishSpan[0] + (1 - iScale) * 0.14, 0.08, 0.38);
  const uDishEnd = THREE.MathUtils.clamp(
    uDishStart + (dishSpan[1] - dishSpan[0]) * iScale,
    uDishStart + 0.18,
    0.92
  );
  const dishWFracScaled = THREE.MathUtils.clamp(dishWidthFrac * Math.min(1.12, iScale), 0.22, 0.80);

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const furCovers: number[] = [];
  const seamZonesArr: number[] = [];
  const indices: number[] = [];

  const frameT: THREE.Vector3[] = [];
  const frameN: THREE.Vector3[] = [];
  const frameW: THREE.Vector3[] = [];

  for (let ui = 0; ui <= uSegs; ui++) {
    const u = ui / uSegs;
    const center = curve.getPoint(u);
    const tangent = curve.getTangent(u).normalize();
    const nVec = refFront.clone().addScaledVector(tangent, -refFront.dot(tangent));
    if (nVec.lengthSq() < 1e-5) {
      nVec.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
    }
    nVec.normalize();
    const wVec = new THREE.Vector3().crossVectors(nVec, tangent).normalize();
    frameT.push(tangent);
    frameN.push(nVec);
    frameW.push(wVec);

    // Watertight cosine end caps at u = 0 and u = 1 so silhouette tips are smooth & rounded
    const baseCap = ui === 0 ? 0 : u < 0.06 ? Math.sin((u / 0.06) * Math.PI * 0.5) : 1.0;
    const tipCap =
      ui === uSegs
        ? 0
        : u > 0.88
          ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.88) / 0.12, 2)))
          : 1.0;
    const capScale = baseCap * tipCap;

    const halfW = profileWidth(u) * capScale;
    const fThick = profileFrontThick(u) * capScale;
    const bThick = profileBackThick(u) * capScale;

    let uDishEnv = 0;
    if (hasInnerEar && u > uDishStart && u < uDishEnd) {
      const uNorm = (u - uDishStart) / (uDishEnd - uDishStart);
      uDishEnv = Math.pow(Math.sin(uNorm * Math.PI), 0.72);
    }

    const tipBlend = hasTipGradient ? THREE.MathUtils.smoothstep(u, 0.58, 0.92) : 0;
    baseOuterCol.copy(earCol).lerp(tipCol, tipBlend);

    for (let vi = 0; vi <= vSegs; vi++) {
      const theta = (vi / vSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const xLocal = cosT * halfW;
      let zLocal = sinT >= 0 ? sinT * fThick : sinT * bThick;

      let innerBlend = 0;
      if (hasInnerEar && uDishEnv > 0.005 && sinT > 0.04) {
        const wFrac = Math.abs(cosT) / Math.max(0.15, dishWFracScaled);
        if (wFrac < 1.0) {
          const lateralCup = Math.pow(Math.cos(wFrac * Math.PI * 0.5), 1.35);
          const frontCup = THREE.MathUtils.smoothstep(sinT, 0.05, 0.45);
          const dishMask = uDishEnv * lateralCup * frontCup;
          innerBlend = THREE.MathUtils.smoothstep(dishMask, 0.10, 0.42);
          if (iDepth > 0.02) {
            // Safely recess front dish without ever puncturing back wall
            const maxSafeRecess = fThick + bThick * 0.52;
            const targetRecess = Math.min(maxSafeRecess, (0.005 + iDepth * 0.017) * eScale);
            zLocal -= targetRecess * dishMask;
          }
        }
      }

      const vx = center.x + xLocal * wVec.x + zLocal * nVec.x;
      const vy = center.y + xLocal * wVec.y + zLocal * nVec.y;
      const vz = center.z + xLocal * wVec.z + zLocal * nVec.z;
      positions.push(vx, vy, vz);
      uvs.push(vi / vSegs, u);

      tmpC.copy(baseOuterCol).lerp(inCol, innerBlend);
      colors.push(tmpC.r, tmpC.g, tmpC.b);

      const isInner = innerBlend > 0.45;
      const coverVal = !isFurCoat
        ? 0.0
        : isInner && !coat.innerEarFurEnabled
          ? 0.0
          : isInner
            ? 0.45
            : 1.0;
      furCovers.push(coverVal);
      seamZonesArr.push(isInner ? 89 : 88);
    }
  }

  const stride = vSegs + 1;
  for (let ui = 0; ui < uSegs; ui++) {
    for (let vi = 0; vi < vSegs; vi++) {
      const a = ui * stride + vi;
      const b = a + 1;
      const c = (ui + 1) * stride + vi;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFurCover', new THREE.Float32BufferAttribute(furCovers, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Fix pole normals and v=0/v=vSegs seam normals for silky-smooth shading
  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  const basePoleN = frameT[0].clone().negate();
  const tipPoleN = frameT[uSegs].clone();
  for (let vi = 0; vi <= vSegs; vi++) {
    normAttr.setXYZ(vi, basePoleN.x, basePoleN.y, basePoleN.z);
    normAttr.setXYZ(uSegs * stride + vi, tipPoleN.x, tipPoleN.y, tipPoleN.z);
  }
  for (let ui = 1; ui < uSegs; ui++) {
    const i0 = ui * stride;
    const i1 = ui * stride + vSegs;
    const nx = (normAttr.getX(i0) + normAttr.getX(i1)) * 0.5;
    const ny = (normAttr.getY(i0) + normAttr.getY(i1)) * 0.5;
    const nz = (normAttr.getZ(i0) + normAttr.getZ(i1)) * 0.5;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / nLen, ny / nLen, nz / nLen);
    normAttr.setXYZ(i1, nx / nLen, ny / nLen, nz / nLen);
  }
  normAttr.needsUpdate = true;

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return { geometry, seamZones: new Int16Array(seamZonesArr) };
}

/**
 * Builds crisp watertight curved insect/alien antenna geometry (tapering stalk + rounded bulb tip).
 */
function buildSculptedAntennaGeometry(
  side: -1 | 1,
  eScale: number,
  earTilt: number,
  headColorHex: string,
  earColorHex: string
): THREE.BufferGeometry {
  const uSegs = 24;
  const vSegs = 16;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.012 * eScale, 0),
    new THREE.Vector3(side * 0.050 * eScale, 0.11 * eScale, 0.020),
    new THREE.Vector3(side * (0.105 + earTilt * 0.04) * eScale, 0.175 * eScale, 0.060),
  ]);
  const hCol = new THREE.Color(headColorHex);
  const eCol = new THREE.Color(earColorHex);
  const tmpC = new THREE.Color();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const furCovers: number[] = [];
  const indices: number[] = [];
  const refFront = new THREE.Vector3(0, 0, 1);

  for (let ui = 0; ui <= uSegs; ui++) {
    const u = ui / uSegs;
    const center = curve.getPoint(u);
    const tangent = curve.getTangent(u).normalize();
    const nVec = refFront.clone().addScaledVector(tangent, -refFront.dot(tangent));
    if (nVec.lengthSq() < 1e-5) nVec.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
    nVec.normalize();
    const wVec = new THREE.Vector3().crossVectors(nVec, tangent).normalize();

    const baseCap = ui === 0 ? 0 : u < 0.04 ? Math.sin((u / 0.04) * Math.PI * 0.5) : 1.0;
    let r = THREE.MathUtils.lerp(0.015, 0.010, Math.min(1, u / 0.78)) * eScale;
    if (u > 0.78) {
      const bU = (u - 0.78) / 0.22; // Rounded bulb lobe at tip
      const sphereBell = Math.sin(bU * Math.PI);
      r = (0.010 + 0.020 * sphereBell) * eScale;
      if (ui === uSegs) r = 0;
    } else {
      r *= baseCap;
    }

    const colT = THREE.MathUtils.smoothstep(u, 0.48, 0.80);
    tmpC.copy(hCol).lerp(eCol, colT);

    for (let vi = 0; vi <= vSegs; vi++) {
      const theta = (vi / vSegs) * Math.PI * 2;
      const cosT = Math.cos(theta) * r;
      const sinT = Math.sin(theta) * r;
      positions.push(
        center.x + cosT * wVec.x + sinT * nVec.x,
        center.y + cosT * wVec.y + sinT * nVec.y,
        center.z + cosT * wVec.z + sinT * nVec.z
      );
      uvs.push(vi / vSegs, u);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
      furCovers.push(0.0);
    }
  }

  const stride = vSegs + 1;
  for (let ui = 0; ui < uSegs; ui++) {
    for (let vi = 0; vi < vSegs; vi++) {
      const a = ui * stride + vi;
      const b = a + 1;
      const c = (ui + 1) * stride + vi;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFurCover', new THREE.Float32BufferAttribute(furCovers, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds grass-style curved V-fold 3D fur tuft clusters that follow the downward anatomical contour
 * of each body part (head, muzzle, neck, torso, arms/hands, legs/feet, tail, outer ears) as a
 * single bone-skinned SkinnedMesh, plus raised 3D scale shingles and dorsal spikes/quills.
 */
function buildSurfaceCoatAndSpikes(
  root: THREE.Group,
  skeleton: THREE.Skeleton,
  bones: THREE.Bone[],
  bodyGeo: THREE.BufferGeometry,
  partWeights: Uint8Array | undefined,
  coat: CharacterSurfaceCoatConfig,
  spikes: CharacterSpikesConfig,
  headCenterY: number,
  headCenterZ: number,
  excludedBones: Set<number>,
  eyeInfo?: {
    eyeSpacing: number;
    eyeHeight: number;
    eyeRadius: number;
    hasMuzzle: boolean;
    muzzleEndPt: THREE.Vector3;
    eyeCenterZ?: number;
    mouthAnchorY?: number;
    earCenters?: THREE.Vector3[];
    earRadius?: number;
    bellyMainTopY?: number;
  },
  seamZones?: Int16Array,
  extraFurHosts?: ExtraFurHostGeo[],
  sdfEvaluator?: SdfFieldEvaluator,
  bellyPatchEval?: (x: number, y: number, z: number, nz?: number) => number
): void {
  const wantCoat = coat.mode !== 'none' && coat.intensity > 0.05;
  const wantSpikes = spikes.enabled;
  if (!wantCoat && !wantSpikes) return;

  const posAttr = bodyGeo.attributes.position as THREE.BufferAttribute;
  const normAttr = bodyGeo.attributes.normal as THREE.BufferAttribute;
  const colAttr = bodyGeo.attributes.color as THREE.BufferAttribute;
  const skinIdxAttr = bodyGeo.attributes.skinIndex as THREE.BufferAttribute;
  const skinWAttr = bodyGeo.attributes.skinWeight as THREE.BufferAttribute;
  const indexAttr = bodyGeo.index;
  const vCount = posAttr.count;
  if (vCount === 0) return;

  // Precompute bone world positions & world inverses once
  const boneWorldPos = bones.map((b) => {
    const wp = new THREE.Vector3();
    b.getWorldPosition(wp);
    return wp;
  });
  const boneWorldInv = bones.map((b) => new THREE.Matrix4().copy(b.matrixWorld).invert());

  // Precompute downward anatomical bone flow direction for every bone in the rig
  const boneIndexByName = new Map<string, number>();
  bones.forEach((b, idx) => boneIndexByName.set(b.name, idx));

  const getFlowTargetDir = (fromIdx: number, toName: string, fallback: THREE.Vector3): THREE.Vector3 => {
    const toIdx = boneIndexByName.get(toName);
    if (toIdx !== undefined && boneWorldPos[fromIdx] && boneWorldPos[toIdx]) {
      const v = new THREE.Vector3().subVectors(boneWorldPos[toIdx], boneWorldPos[fromIdx]);
      if (v.lengthSq() > 1e-5) return v.normalize();
    }
    return fallback.clone().normalize();
  };

  const downVec = new THREE.Vector3(0, -1, 0);
  const boneFlowDirs: THREE.Vector3[] = bones.map((b, idx) => {
    switch (b.name) {
      case 'LeftUpperArm':
        return getFlowTargetDir(idx, 'LeftLowerArm', new THREE.Vector3(0.7, -0.7, 0));
      case 'LeftLowerArm':
      case 'LeftHand': {
        const elIdx = boneIndexByName.get('LeftLowerArm') ?? idx;
        return getFlowTargetDir(elIdx, 'LeftHand', new THREE.Vector3(0.75, -0.65, 0));
      }
      case 'RightUpperArm':
        return getFlowTargetDir(idx, 'RightLowerArm', new THREE.Vector3(-0.7, -0.7, 0));
      case 'RightLowerArm':
      case 'RightHand': {
        const elIdx = boneIndexByName.get('RightLowerArm') ?? idx;
        return getFlowTargetDir(elIdx, 'RightHand', new THREE.Vector3(-0.75, -0.65, 0));
      }
      case 'ExtraLeftUpperArm':
      case 'ExtraLeftLowerArm': {
        const uIdx = boneIndexByName.get('ExtraLeftUpperArm') ?? idx;
        return getFlowTargetDir(uIdx, 'ExtraLeftLowerArm', new THREE.Vector3(0.7, -0.7, 0));
      }
      case 'ExtraRightUpperArm':
      case 'ExtraRightLowerArm': {
        const uIdx = boneIndexByName.get('ExtraRightUpperArm') ?? idx;
        return getFlowTargetDir(uIdx, 'ExtraRightLowerArm', new THREE.Vector3(-0.7, -0.7, 0));
      }
      case 'LeftUpperLeg':
        return getFlowTargetDir(idx, 'LeftLowerLeg', downVec);
      case 'LeftLowerLeg':
      case 'LeftFoot': {
        const kIdx = boneIndexByName.get('LeftLowerLeg') ?? idx;
        return getFlowTargetDir(kIdx, 'LeftFoot', downVec);
      }
      case 'RightUpperLeg':
        return getFlowTargetDir(idx, 'RightLowerLeg', downVec);
      case 'RightLowerLeg':
      case 'RightFoot': {
        const kIdx = boneIndexByName.get('RightLowerLeg') ?? idx;
        return getFlowTargetDir(kIdx, 'RightFoot', downVec);
      }
      case 'ExtraLeftUpperLeg':
      case 'ExtraLeftLowerLeg': {
        const uIdx = boneIndexByName.get('ExtraLeftUpperLeg') ?? idx;
        return getFlowTargetDir(uIdx, 'ExtraLeftLowerLeg', downVec);
      }
      case 'ExtraRightUpperLeg':
      case 'ExtraRightLowerLeg': {
        const uIdx = boneIndexByName.get('ExtraRightUpperLeg') ?? idx;
        return getFlowTargetDir(uIdx, 'ExtraRightLowerLeg', downVec);
      }
      case 'Tail_01':
        return getFlowTargetDir(idx, 'Tail_02', new THREE.Vector3(0, -0.3, -0.95));
      case 'Tail_02':
        return getFlowTargetDir(idx, 'Tail_03', new THREE.Vector3(0, 0.25, -0.96));
      case 'Tail_03': {
        const t2Idx = boneIndexByName.get('Tail_02') ?? idx;
        return getFlowTargetDir(t2Idx, 'Tail_03', new THREE.Vector3(0, -0.25, -0.96));
      }
      case 'Neck':
      case 'Chest':
      case 'Spine':
      case 'Hips':
      default:
        return downVec.clone();
    }
  });

  const upAxis = new THREE.Vector3(0, 1, 0);
  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const coatTipCol = new THREE.Color(coat.tipColor || '#FDE68A');
  const muzzleTipCol = new THREE.Color(
    coat.useMuzzleFurColor && coat.muzzleFurColor ? coat.muzzleFurColor : coat.tipColor || '#FDE68A'
  );
  const useBellyFurCol = Boolean(coat.useBellyFurColor && coat.bellyFurColor);
  const bellyFurBaseCol = useBellyFurCol ? new THREE.Color(coat.bellyFurColor) : null;
  const bellyFurTipCol = useBellyFurCol
    ? new THREE.Color(coat.bellyFurTipColor || coat.bellyFurColor)
    : null;
  const customBaseCol =
    coat.useCustomBaseColor && coat.baseColor ? new THREE.Color(coat.baseColor) : null;
  const spikeBaseCol = new THREE.Color(spikes.color || '#292524');
  const spikeTipCol = new THREE.Color(spikes.tipColor || '#FEF3C7');
  const qWorld = new THREE.Quaternion();
  const matLocal = new THREE.Matrix4();

  // ---- 1A. GRASS-STYLE CONTOUR-FLOWING SKINNED 3D FUR & FEATHER COAT ----
  if (wantCoat && (coat.mode.startsWith('fur') || coat.mode.startsWith('feathers')) && indexAttr && skinWAttr) {
    const isFeathers = coat.mode.startsWith('feathers');
    const isFine = coat.mode === 'furFine';
    const isShort = coat.mode === 'furShort';
    const isLong = coat.mode === 'furLong';
    const isBear = coat.mode === 'furThickBear';
    const isClumped = coat.mode === 'furClumped' || isBear;

    const densityMult = THREE.MathUtils.clamp(coat.density, 0.25, 3.0);
    const scaleSize = THREE.MathUtils.clamp(coat.scaleSize, 0.4, 2.2);
    const furLenMult = THREE.MathUtils.clamp(coat.furLength ?? 1.0, 0.04, 2.4);
    const furThickMult = THREE.MathUtils.clamp(coat.furThickness ?? 1.0, 0.08, 2.4);
    const furBaseWidthMult = THREE.MathUtils.clamp(coat.furBaseWidth ?? 0.52, 0.1, 1.5);
    const furSpread = THREE.MathUtils.clamp(coat.furSpread ?? 0.88, 0.0, 1.5);
    // Softness (0 = sleek downward contour hug, 1 = firm fluffy outward lift)
    const firmness = THREE.MathUtils.clamp(coat.furSoftness ?? 0.36, 0, 1);
    const clumpiness = THREE.MathUtils.clamp(coat.clumpiness ?? 0.45, 0, 1);
    const tipBlend = THREE.MathUtils.clamp(coat.tipBlend ?? 0.62, 0, 1);

    const faceLenScale = THREE.MathUtils.clamp(coat.faceLengthScale ?? 0.46, 0.0, 1.6);
    const faceThickScale = THREE.MathUtils.clamp(coat.faceThicknessScale ?? 0.62, 0.1, 1.5);
    const faceDensityScale = THREE.MathUtils.clamp(coat.faceDensityScale ?? 1.45, 0.25, 3.0);
    const torsoLenScale = THREE.MathUtils.clamp(coat.torsoLengthScale ?? 1.05, 0.2, 2.0);
    const torsoDensScale = THREE.MathUtils.clamp(coat.torsoDensityScale ?? 1.25, 0.2, 3.0);
    const limbLenScale = THREE.MathUtils.clamp(coat.limbLengthScale ?? 0.92, 0.2, 2.0);
    const limbDensScale = THREE.MathUtils.clamp(coat.limbDensityScale ?? 1.2, 0.2, 3.0);
    const tailLenScale = THREE.MathUtils.clamp(coat.tailLengthScale ?? 1.25, 0.2, 2.2);
    const tailDensScale = THREE.MathUtils.clamp(coat.tailDensityScale ?? 1.25, 0.2, 3.0);
    const bellyDensScale = THREE.MathUtils.clamp(coat.bellyFurDensity ?? 1.25, 0.2, 3.0);
    const bellyFurOffset = THREE.MathUtils.clamp(coat.bellyFurOffset ?? 0.0065, -0.01, 0.035);
    const bellyTrimOverlap = coat.bellyFurTrimOverlap !== false;

    const earLenScale = THREE.MathUtils.clamp(coat.earFurLengthScale ?? 0.26, 0.0, 1.5);
    const earThickScale = THREE.MathUtils.clamp(coat.earFurThicknessScale ?? 0.46, 0.1, 1.5);
    const earDensityScale = THREE.MathUtils.clamp(coat.earFurDensityScale ?? 1.15, 0.2, 3.0);

    const muzzleEnabled = coat.muzzleFurEnabled !== false && (coat.muzzleFurLength ?? 0.30) > 0.02;
    const muzzleLenScale = THREE.MathUtils.clamp(coat.muzzleFurLength ?? 0.30, 0.0, 1.5);
    const muzzleThickScale = THREE.MathUtils.clamp(coat.muzzleFurThickness ?? 0.52, 0.08, 1.6);
    const muzzleDensityScale = THREE.MathUtils.clamp(coat.muzzleFurDensity ?? 1.4, 0.1, 3.0);

    // Mode base dimensions (slenderized silky strands with fine needle tips)
    const baseModeLen = isFine
      ? 0.032
      : isShort
      ? 0.044
      : isLong
      ? 0.078
      : isBear
      ? 0.082
      : isFeathers
      ? 0.066
      : 0.068;
    const baseModeWidth = isFine
      ? 0.0075
      : isShort
      ? 0.0095
      : isLong
      ? 0.013
      : isBear
      ? 0.015
      : isFeathers
      ? 0.034
      : 0.012;

    const masterLen =
      baseModeLen * scaleSize * furLenMult * (0.55 + THREE.MathUtils.clamp(coat.intensity, 0.1, 1) * 0.55);
    const masterWidth = baseModeWidth * scaleSize * furThickMult;

    const featherBladeSpecs: {
      offX: number;
      splayX: number;
      hScale: number;
      wScale: number;
      archN: number;
      isUndercoat: boolean;
    }[] = [
      { offX: -0.62, splayX: -0.55, hScale: 0.88, wScale: 1.55, archN: 0.04, isUndercoat: true },
      { offX: 0.62, splayX: 0.55, hScale: 0.88, wScale: 1.55, archN: 0.04, isUndercoat: true },
      { offX: -0.28, splayX: -0.25, hScale: 1.04, wScale: 1.35, archN: 0.08, isUndercoat: false },
      { offX: 0.28, splayX: 0.25, hScale: 1.06, wScale: 1.35, archN: 0.08, isUndercoat: false },
    ];

    // Fur: 4 cohesive sculpted strands per cluster (1 soft under-lock + 3 sleek tapered guard hairs)
    const furBladeSpecs: {
      offX: number;
      splayX: number;
      hScale: number;
      wScale: number;
      archN: number;
      isUndercoat: boolean;
    }[] = [
      { offX: 0.0, splayX: 0.0, hScale: 0.82, wScale: 1.05, archN: 0.04, isUndercoat: true },
      { offX: -0.45, splayX: -0.62, hScale: 0.96, wScale: 0.68, archN: 0.14, isUndercoat: false },
      { offX: 0.0, splayX: 0.08, hScale: 1.08, wScale: 0.72, archN: 0.18, isUndercoat: false },
      { offX: 0.45, splayX: 0.62, hScale: 0.98, wScale: 0.68, archN: 0.14, isUndercoat: false },
    ];
    const bladeSpecs = isFeathers ? featherBladeSpecs : furBladeSpecs;

    // Eye, Nose, Mouth & Ear exclusion / framing zones in world space
    const eyeSp = eyeInfo?.eyeSpacing ?? 0.076;
    const eyeY = headCenterY + (eyeInfo?.eyeHeight ?? 0.03);
    const eyeR = Math.max(0.032, (eyeInfo?.eyeRadius ?? 0.045) * 1.08);
    const eyeCenterZ = eyeInfo?.eyeCenterZ ?? (headCenterZ + 0.12);
    const noseTip = eyeInfo?.hasMuzzle
      ? eyeInfo.muzzleEndPt
      : new THREE.Vector3(0, headCenterY - 0.02, headCenterZ + 0.16);
    const mouthY = eyeInfo?.mouthAnchorY ?? (noseTip.y - 0.045);
    const earCenters = eyeInfo?.earCenters ?? [];
    const earProtectR = eyeInfo?.earRadius ?? 0.068;

    // Helper classifying vertex region metrics from partWeights & seamZones
    const getVertexRegionMetrics = (vIdx: number, seamArr?: Int16Array, isExtraEar = false) => {
      let isInnerEar = false;
      let isOuterEar = false;
      let isBellyPad = false;
      let isMuzzleSeam = false;
      if (seamArr && vIdx < seamArr.length) {
        const sz = seamArr[vIdx];
        if (sz === 89) isInnerEar = true;
        else if (sz === 88) isOuterEar = true;
        else if (sz === 90) isBellyPad = true;
        else if (sz >= 100 && sz <= 104) isMuzzleSeam = true;
      }

      if (isExtraEar || !partWeights || vIdx * 15 + 14 >= partWeights.length) {
        return {
          isMuzzle: isMuzzleSeam,
          isFace: false,
          isInnerEar,
          isOuterEar,
          isBellyPad,
          lenMult: isInnerEar
            ? coat.innerEarFurEnabled
              ? earLenScale * 0.45
              : 0
            : isOuterEar
              ? earLenScale
              : torsoLenScale,
          thickMult: isOuterEar || isInnerEar ? earThickScale : 1.0,
          densityMult:
            isInnerEar && !coat.innerEarFurEnabled
              ? 0
              : (isOuterEar || isInnerEar) && earLenScale <= 0.015
                ? 0
                : isOuterEar
                  ? 1.25 * earDensityScale
                  : isInnerEar
                    ? 0.85 * earDensityScale
                    : 1.0,
          muzzleWeight: isMuzzleSeam ? 1.0 : 0,
          faceWeight: 0,
          limbWeight: 0,
          upperArmWeight: 0,
          neckWeight: 0,
          tailWeight: 0,
        };
      }
      const base = vIdx * 15;
      const wHead = (partWeights[base + 0] + partWeights[base + 1] + partWeights[base + 2]) / 255;
      const wMuzzle = partWeights[base + 3] / 255;
      const wTorso =
        (partWeights[base + 4] +
          partWeights[base + 5] +
          partWeights[base + 6] +
          partWeights[base + 7]) /
        255;
      const wBelly = partWeights[base + 6] / 255;
      const wLimb =
        (partWeights[base + 8] +
          partWeights[base + 9] +
          partWeights[base + 10] +
          partWeights[base + 11] +
          partWeights[base + 13] +
          partWeights[base + 14]) /
        255;
      const wTail = partWeights[base + 12] / 255;

      const totalW = Math.max(1e-4, wHead + wMuzzle + wTorso + wLimb + wTail);
      const nHead = wHead / totalW;
      const nMuzzle = wMuzzle / totalW;
      const nTorso = wTorso / totalW;
      const nLimb = wLimb / totalW;
      const nTail = wTail / totalW;
      const nUpperArm = (partWeights[base + 8] + partWeights[base + 13]) / 255 / totalW;
      const nNeck = (partWeights[base + 4] / 255) / totalW;

      const isMuzzle = isMuzzleSeam || nMuzzle > 0.38;
      const isFace = nHead > 0.35 && !isMuzzle && !isOuterEar && !isInnerEar;

      if (!isBellyPad && bellyPatchEval) {
        const bMaskV = bellyPatchEval(
          posAttr.getX(vIdx),
          posAttr.getY(vIdx),
          posAttr.getZ(vIdx),
          normAttr.getZ(vIdx)
        );
        if (bMaskV >= 0.48) isBellyPad = true;
      } else if (!isBellyPad && !bellyPatchEval && wBelly > 0.45 && posAttr.getZ(vIdx) > 0.02) {
        isBellyPad = true;
      }

      let lenMult =
        nHead * faceLenScale +
        nMuzzle * muzzleLenScale +
        nTorso * torsoLenScale +
        nLimb * limbLenScale +
        nTail * tailLenScale;

      let thickMult =
        nHead * faceThickScale +
        nMuzzle * muzzleThickScale +
        (nTorso + nLimb + nTail) * 1.0;

      // Per-part regional density weighting
      let densMult =
        nHead * faceDensityScale +
        nMuzzle * muzzleDensityScale +
        nTorso * torsoDensScale +
        nLimb * limbDensScale +
        nTail * tailDensScale;

      if (isInnerEar) {
        if (!coat.innerEarFurEnabled || earLenScale <= 0.015) {
          densMult = 0;
          lenMult = 0;
        } else {
          lenMult = earLenScale * 0.45;
          thickMult = earThickScale * 0.65;
          densMult = 0.95 * earDensityScale;
        }
      } else if (isOuterEar) {
        if (earLenScale <= 0.015) {
          densMult = 0;
          lenMult = 0;
        } else {
          lenMult = earLenScale;
          thickMult = earThickScale;
          densMult = 1.2 * earDensityScale;
        }
      } else if (isBellyPad) {
        if (coat.bellyFurEnabled === false) {
          densMult = 0;
          lenMult = 0;
        } else {
          lenMult = torsoLenScale * (coat.bellyFurLength ?? 1.0);
          densMult = bellyDensScale;
        }
      } else if (isMuzzle) {
        if (!muzzleEnabled || muzzleLenScale <= 0.02) {
          densMult = 0;
          lenMult = 0;
        } else {
          densMult = muzzleDensityScale * 1.15;
          lenMult = muzzleLenScale;
          thickMult = muzzleThickScale;
        }
      } else if (isFace && faceLenScale <= 0.015) {
        densMult = 0;
        lenMult = 0;
      }

      return {
        isMuzzle,
        isFace,
        isInnerEar,
        isOuterEar,
        isBellyPad,
        lenMult,
        thickMult,
        densityMult: Math.max(0, densMult),
        muzzleWeight: isMuzzleSeam ? 1.0 : nMuzzle,
        faceWeight: nHead,
        limbWeight: nLimb,
        upperArmWeight: nUpperArm,
        neckWeight: nNeck,
        tailWeight: nTail,
      };
    };

    const densityStrokes = coat.furDensityStrokes;
    const hasDensityMap = Array.isArray(densityStrokes) && densityStrokes.length > 0;
    let bodyPaintedDens: Float32Array | null = null;
    if (hasDensityMap) {
      bodyPaintedDens = new Float32Array(vCount);
      for (let vi = 0; vi < vCount; vi++) {
        bodyPaintedDens[vi] = evaluateFurDensityMultiplierAt(
          posAttr.getX(vi),
          posAttr.getY(vi),
          posAttr.getZ(vi),
          densityStrokes
        ).multiplier;
      }
    }

    type RegionMetrics = ReturnType<typeof getVertexRegionMetrics>;
    interface CandidateTri {
      sourcePos: THREE.BufferAttribute;
      sourceNorm: THREE.BufferAttribute;
      sourceCol: THREE.BufferAttribute;
      sourceSkinIdx: THREE.BufferAttribute | null;
      sourceSkinW: THREE.BufferAttribute | null;
      sourcePaintedDens: Float32Array | null;
      fixedBoneIndex: number;
      worldMatrix: THREE.Matrix4 | null;
      earCenterWorld: THREE.Vector3 | null;
      i0: number;
      i1: number;
      i2: number;
      weight: number;
      lenMult: number;
      thickMult: number;
      muzzleWeight: number;
      faceWeight: number;
      isOuterEar: boolean;
      m0: RegionMetrics;
      m1: RegionMetrics;
      m2: RegionMetrics;
    }

    const candidates: CandidateTri[] = [];
    let totalAreaWeight = 0;
    let baseAreaWeightSum = 0;

    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const pC = new THREE.Vector3();
    const edge1 = new THREE.Vector3();
    const edge2 = new THREE.Vector3();
    const crossVec = new THREE.Vector3();

    // Collect body mesh candidate triangles
    const triCount = indexAttr.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = indexAttr.getX(t * 3);
      const i1 = indexAttr.getX(t * 3 + 1);
      const i2 = indexAttr.getX(t * 3 + 2);

      const b0 = skinIdxAttr.getX(i0);
      if (excludedBones.has(b0)) continue;

      const m0 = getVertexRegionMetrics(i0, seamZones, false);
      const m1 = getVertexRegionMetrics(i1, seamZones, false);
      const m2 = getVertexRegionMetrics(i2, seamZones, false);
      const avgDens = (m0.densityMult + m1.densityMult + m2.densityMult) / 3;
      if (avgDens <= 0.005) continue;

      const avgPainted = bodyPaintedDens
        ? (bodyPaintedDens[i0] + bodyPaintedDens[i1] + bodyPaintedDens[i2]) / 3
        : 1.0;
      if (avgPainted <= 0.01) continue;

      if (!muzzleEnabled && (m0.isMuzzle || m1.isMuzzle || m2.isMuzzle) && (m0.muzzleWeight + m1.muzzleWeight + m2.muzzleWeight) / 3 > 0.25) continue;
      if (coat.bellyFurEnabled === false && m0.isBellyPad && m1.isBellyPad && m2.isBellyPad) continue;
      if (!coat.innerEarFurEnabled && (m0.isInnerEar || m1.isInnerEar || m2.isInnerEar)) continue;

      pA.fromBufferAttribute(posAttr, i0);
      pB.fromBufferAttribute(posAttr, i1);
      pC.fromBufferAttribute(posAttr, i2);

      edge1.subVectors(pB, pA);
      edge2.subVectors(pC, pA);
      crossVec.crossVectors(edge1, edge2);
      const area = crossVec.length() * 0.5;
      if (area < 1e-7) continue;

      const avgLen = (m0.lenMult + m1.lenMult + m2.lenMult) / 3;
      const avgThick = (m0.thickMult + m1.thickMult + m2.thickMult) / 3;
      const avgUpperArm = (m0.upperArmWeight + m1.upperArmWeight + m2.upperArmWeight) / 3;
      const avgLimb = (m0.limbWeight + m1.limbWeight + m2.limbWeight) / 3;
      const avgNeck = (m0.neckWeight + m1.neckWeight + m2.neckWeight) / 3;
      // Regional adaptive compensation: shorter/thinner regions + narrow upper-arms/neck that stretch during idle pose get extra root density
      const limbStretchBoost = 1.0 + avgUpperArm * 0.55 + avgLimb * 0.22 + avgNeck * 0.25;
      const localCompensation = THREE.MathUtils.clamp(
        (1.0 / Math.max(0.28, Math.pow(Math.max(0.12, avgLen) * Math.max(0.22, avgThick), 0.46))) *
          limbStretchBoost,
        1.0,
        2.85
      );
      const baseWeight = area * Math.max(0.25, avgDens) * localCompensation;
      const weight = hasDensityMap
        ? area * Math.max(0.012, avgDens * avgPainted) * localCompensation
        : baseWeight;
      baseAreaWeightSum += baseWeight;
      totalAreaWeight += weight;
      candidates.push({
        sourcePos: posAttr,
        sourceNorm: normAttr,
        sourceCol: colAttr,
        sourceSkinIdx: skinIdxAttr,
        sourceSkinW: skinWAttr,
        sourcePaintedDens: bodyPaintedDens,
        fixedBoneIndex: 0,
        worldMatrix: null,
        earCenterWorld: null,
        i0,
        i1,
        i2,
        weight,
        lenMult: avgLen,
        thickMult: avgThick,
        muzzleWeight: (m0.muzzleWeight + m1.muzzleWeight + m2.muzzleWeight) / 3,
        faceWeight: (m0.faceWeight + m1.faceWeight + m2.faceWeight) / 3,
        isOuterEar: m0.isOuterEar || m1.isOuterEar || m2.isOuterEar,
        m0,
        m1,
        m2,
      });
    }

    // Also collect high-resolution sculpted ear host triangles (outer back & rim)
    if (extraFurHosts && extraFurHosts.length > 0 && earLenScale > 0.015) {
      for (const host of extraFurHosts) {
        const hIdx = host.geometry.index;
        if (!hIdx) continue;
        const hPos = host.geometry.attributes.position as THREE.BufferAttribute;
        const hNorm = host.geometry.attributes.normal as THREE.BufferAttribute;
        const hCol = host.geometry.attributes.color as THREE.BufferAttribute;
        let hostPaintedDens: Float32Array | null = null;
        if (hasDensityMap) {
          hostPaintedDens = new Float32Array(hPos.count);
          for (let vi = 0; vi < hPos.count; vi++) {
            pA.fromBufferAttribute(hPos, vi).applyMatrix4(host.worldMatrix);
            hostPaintedDens[vi] = evaluateFurDensityMultiplierAt(
              pA.x,
              pA.y,
              pA.z,
              densityStrokes
            ).multiplier;
          }
        }
        const hTriCount = hIdx.count / 3;
        for (let t = 0; t < hTriCount; t++) {
          const i0 = hIdx.getX(t * 3);
          const i1 = hIdx.getX(t * 3 + 1);
          const i2 = hIdx.getX(t * 3 + 2);
          const m0 = getVertexRegionMetrics(i0, host.seamZones, true);
          const m1 = getVertexRegionMetrics(i1, host.seamZones, true);
          const m2 = getVertexRegionMetrics(i2, host.seamZones, true);
          const avgDens = (m0.densityMult + m1.densityMult + m2.densityMult) / 3;
          if (avgDens <= 0.005) continue;
          const avgPainted = hostPaintedDens
            ? (hostPaintedDens[i0] + hostPaintedDens[i1] + hostPaintedDens[i2]) / 3
            : 1.0;
          if (avgPainted <= 0.01) continue;
          if (!coat.innerEarFurEnabled && (m0.isInnerEar || m1.isInnerEar || m2.isInnerEar)) continue;

          pA.fromBufferAttribute(hPos, i0).applyMatrix4(host.worldMatrix);
          pB.fromBufferAttribute(hPos, i1).applyMatrix4(host.worldMatrix);
          pC.fromBufferAttribute(hPos, i2).applyMatrix4(host.worldMatrix);
          edge1.subVectors(pB, pA);
          edge2.subVectors(pC, pA);
          crossVec.crossVectors(edge1, edge2);
          const area = crossVec.length() * 0.5;
          if (area < 1e-8) continue;

          const baseWeight = area * Math.max(0.3, avgDens) * 2.2;
          const weight = hasDensityMap
            ? area * Math.max(0.012, avgDens * avgPainted) * 2.2
            : baseWeight;
          baseAreaWeightSum += baseWeight;
          totalAreaWeight += weight;
          candidates.push({
            sourcePos: hPos,
            sourceNorm: hNorm,
            sourceCol: hCol,
            sourceSkinIdx: null,
            sourceSkinW: null,
            sourcePaintedDens: hostPaintedDens,
            fixedBoneIndex: host.boneIndex,
            worldMatrix: host.worldMatrix,
            earCenterWorld: host.earCenterWorld ?? null,
            i0,
            i1,
            i2,
            weight,
            lenMult: (m0.lenMult + m1.lenMult + m2.lenMult) / 3,
            thickMult: (m0.thickMult + m1.thickMult + m2.thickMult) / 3,
            muzzleWeight: 0,
            faceWeight: 0,
            isOuterEar: true,
            m0,
            m1,
            m2,
          });
        }
      }
    }

    if (candidates.length > 0 && totalAreaWeight > 0) {
      // Trade 4-blades-per-spot clumping for up to 4x MORE independent root locations when furSpread is high,
      // filling every gap between tufts across all triangles with zero scanline grid aliasing!
      const baseClusterTarget = isBear
        ? 10500
        : isFine
        ? 11200
        : isFeathers
        ? 8600
        : isShort
        ? 10200
        : 9600;
      const shortBoost = THREE.MathUtils.clamp(1.0 / Math.max(0.40, Math.sqrt(furLenMult)), 1.0, 2.0);
      const thinBoost = THREE.MathUtils.clamp(
        1.0 / Math.max(0.42, Math.sqrt(furThickMult * THREE.MathUtils.lerp(0.50, 1.1, furBaseWidthMult))),
        1.0,
        1.95
      );
      const paintedGlobalScale =
        hasDensityMap && baseAreaWeightSum > 1e-6
          ? THREE.MathUtils.clamp(totalAreaWeight / baseAreaWeightSum, 0.35, 1.75)
          : 1.0;
      const equivalentClusters = Math.min(
        28000,
        Math.max(
          2800,
          Math.round(baseClusterTarget * densityMult * Math.max(shortBoost, thinBoost) * paintedGlobalScale)
        )
      );
      const bladesPerSpot = isFeathers
        ? 4
        : furSpread >= 0.70
          ? 1
          : furSpread >= 0.42
            ? 2
            : furSpread >= 0.20
              ? 3
              : 4;
      const targetSamples = Math.min(
        115000,
        Math.round((equivalentClusters * bladeSpecs.length) / bladesPerSpot)
      );

      const furPositions: number[] = [];
      const furNormals: number[] = [];
      const furColors: number[] = [];
      const furSkinIndices: number[] = [];
      const furSkinWeights: number[] = [];
      const furIndices: number[] = [];

      const nA = new THREE.Vector3();
      const nB = new THREE.Vector3();
      const nC = new THREE.Vector3();
      const cA = new THREE.Color();
      const cB = new THREE.Color();
      const cC = new THREE.Color();
      const normalMat = new THREE.Matrix3();

      const samplePos = new THREE.Vector3();
      const sampleNorm = new THREE.Vector3();
      const sampleCol = new THREE.Color();
      const bladePos = new THREE.Vector3();
      const bladeNormSample = new THREE.Vector3();
      const bladeColSample = new THREE.Color();
      const rootCol = new THREE.Color();
      const midCol = new THREE.Color();
      const tipColFinal = new THREE.Color();
      const flowDir = new THREE.Vector3();
      const bodyFlowTarget = new THREE.Vector3();
      const midFlowDir = new THREE.Vector3();
      const tipFlowDir = new THREE.Vector3();
      const pMid = new THREE.Vector3();
      const pTip = new THREE.Vector3();
      const sideDir = new THREE.Vector3();
      const bladeNorm = new THREE.Vector3();
      const lUpperArmIdx = boneIndexByName.get('LeftUpperArm') ?? -1;
      const rUpperArmIdx = boneIndexByName.get('RightUpperArm') ?? -1;
      const lUpperArmPos = lUpperArmIdx >= 0 ? boneWorldPos[lUpperArmIdx] : null;
      const rUpperArmPos = rUpperArmIdx >= 0 ? boneWorldPos[rUpperArmIdx] : null;

      // Unbiased per-triangle stratified sampling eliminates Marching Cubes scanline stripes / Moiré bald gaps
      const stepWeight = totalAreaWeight / targetSamples;
      let sampleCounter = 0;

      for (let ci = 0; ci < candidates.length; ci++) {
        const tri = candidates[ci];
        const expected = tri.weight / stepWeight;
        const baseCount = Math.floor(expected);
        const frac = expected - baseCount;
        const extra = hashInt01(ci * 7919 + 104729) < frac ? 1 : 0;
        const countHere = Math.min(64, baseCount + extra);
        if (countHere <= 0) continue;

        pA.fromBufferAttribute(tri.sourcePos, tri.i0);
        pB.fromBufferAttribute(tri.sourcePos, tri.i1);
        pC.fromBufferAttribute(tri.sourcePos, tri.i2);

        nA.fromBufferAttribute(tri.sourceNorm, tri.i0);
        nB.fromBufferAttribute(tri.sourceNorm, tri.i1);
        nC.fromBufferAttribute(tri.sourceNorm, tri.i2);

        if (tri.worldMatrix) {
          pA.applyMatrix4(tri.worldMatrix);
          pB.applyMatrix4(tri.worldMatrix);
          pC.applyMatrix4(tri.worldMatrix);
          normalMat.getNormalMatrix(tri.worldMatrix);
          nA.applyMatrix3(normalMat).normalize();
          nB.applyMatrix3(normalMat).normalize();
          nC.applyMatrix3(normalMat).normalize();
        }

        cA.setRGB(tri.sourceCol.getX(tri.i0), tri.sourceCol.getY(tri.i0), tri.sourceCol.getZ(tri.i0));
        cB.setRGB(tri.sourceCol.getX(tri.i1), tri.sourceCol.getY(tri.i1), tri.sourceCol.getZ(tri.i1));
        cC.setRGB(tri.sourceCol.getX(tri.i2), tri.sourceCol.getY(tri.i2), tri.sourceCol.getZ(tri.i2));

        for (let k = 0; k < countHere; k++) {
          sampleCounter++;
          const h1 = hashInt01(sampleCounter * 197 + 17);
          const h2 = hashInt01(sampleCounter * 313 + 53);
          const h3 = hashInt01(sampleCounter * 461 + 89);

          // Uniform barycentric coordinates inside triangle
          const r1 = Math.sqrt(h1);
          const u = 1 - r1;
          const v = r1 * (1 - h2);
          const w = r1 * h2;

          // Painted Fur Density Map per-sample modulation (smooth feathering & gap-fill scatter)
          const samplePainted = tri.sourcePaintedDens
            ? tri.sourcePaintedDens[tri.i0] * u +
              tri.sourcePaintedDens[tri.i1] * v +
              tri.sourcePaintedDens[tri.i2] * w
            : 1.0;
          if (samplePainted <= 0.015) continue;
          if (samplePainted < 0.96 && hashInt01(sampleCounter * 613 + 7) > samplePainted) continue;

          // Per-sample mask checks with interpolated barycentric weights
          const sampleMuzzleWeight = tri.m0.muzzleWeight * u + tri.m1.muzzleWeight * v + tri.m2.muzzleWeight * w;
          const isSampleMuzzle = (tri.m0.isMuzzle ? u : 0) + (tri.m1.isMuzzle ? v : 0) + (tri.m2.isMuzzle ? w : 0);
          if (!muzzleEnabled && (sampleMuzzleWeight > 0.22 || isSampleMuzzle > 0.22)) continue;

          const sampleBellyFrac = (tri.m0.isBellyPad ? u : 0) + (tri.m1.isBellyPad ? v : 0) + (tri.m2.isBellyPad ? w : 0);
          if (coat.bellyFurEnabled === false && sampleBellyFrac > 0.65) continue;

          const sampleInnerEarFrac = (tri.m0.isInnerEar ? u : 0) + (tri.m1.isInnerEar ? v : 0) + (tri.m2.isInnerEar ? w : 0);
          if (!coat.innerEarFurEnabled && sampleInnerEarFrac > 0.15) continue;

          samplePos
            .set(0, 0, 0)
            .addScaledVector(pA, u)
            .addScaledVector(pB, v)
            .addScaledVector(pC, w);
          sampleNorm
            .set(0, 0, 0)
            .addScaledVector(nA, u)
            .addScaledVector(nB, v)
            .addScaledVector(nC, w)
            .normalize();

          const sampleBellyMask =
            bellyPatchEval && !tri.isOuterEar
              ? bellyPatchEval(samplePos.x, samplePos.y, samplePos.z, sampleNorm.z)
              : 0;
          const bellyMainTopY = eyeInfo?.bellyMainTopY ?? 99;
          const isThroatBellyExt =
            Boolean(bellyPatchEval) &&
            samplePos.y > bellyMainTopY - 0.015 &&
            sampleBellyFrac > 0.48;
          const isBellySample = bellyPatchEval
            ? sampleBellyMask >= 0.48 || isThroatBellyExt
            : sampleBellyFrac > 0.45;
          if (coat.bellyFurEnabled === false && isBellySample) continue;

          // Fine facial framing: protect eyeballs/eyelids & smoothly taper & part fur around eye sockets, nose & mouth
          let facialDetailLenScale = 1.0;
          let eyePartDir: THREE.Vector3 | null = null;
          if (!tri.isOuterEar && sampleNorm.z > 0.15) {
            const dLeftEye = Math.hypot(samplePos.x - eyeSp, samplePos.y - eyeY, samplePos.z - eyeCenterZ);
            const dRightEye = Math.hypot(samplePos.x + eyeSp, samplePos.y - eyeY, samplePos.z - eyeCenterZ);
            const nearLeft = dLeftEye <= dRightEye;
            const dEye = nearLeft ? dLeftEye : dRightEye;
            if (sampleNorm.z > 0.3 && dEye < eyeR * 0.92) continue;
            if (dEye < eyeR * 2.25) {
              const eyeT = THREE.MathUtils.smoothstep(dEye, eyeR * 0.92, eyeR * 2.25);
              facialDetailLenScale = Math.min(facialDetailLenScale, THREE.MathUtils.lerp(0.22, 1.0, eyeT));
              const ex = nearLeft ? eyeSp : -eyeSp;
              const away = new THREE.Vector3(samplePos.x - ex, samplePos.y - eyeY, 0);
              if (away.lengthSq() > 1e-6) {
                eyePartDir = away.normalize();
              }
            }

            // Nose leather & mouth rim framing so nose & smile stay crisp and detailed
            const dNose = samplePos.distanceTo(noseTip);
            if (dNose < 0.048) {
              facialDetailLenScale = Math.min(
                facialDetailLenScale,
                THREE.MathUtils.lerp(0.24, 1.0, THREE.MathUtils.smoothstep(dNose, 0.014, 0.048))
              );
            }
            const dMouthY = Math.abs(samplePos.y - mouthY);
            if (samplePos.z > noseTip.z - 0.055 && dMouthY < 0.032 && Math.abs(samplePos.x) < 0.065) {
              facialDetailLenScale = Math.min(
                facialDetailLenScale,
                THREE.MathUtils.lerp(0.26, 1.0, THREE.MathUtils.smoothstep(dMouthY, 0.008, 0.032))
              );
            }
          }

          // Protect front of ear bowl from nearby temple/head fur
          if (!tri.isOuterEar && earCenters.length > 0) {
            for (let ei = 0; ei < earCenters.length; ei++) {
              const ec = earCenters[ei];
              const dEar = samplePos.distanceTo(ec);
              if (dEar < earProtectR * 1.15 && samplePos.z > ec.z - 0.015) {
                const earT = THREE.MathUtils.smoothstep(dEar, earProtectR * 0.65, earProtectR * 1.15);
                facialDetailLenScale = Math.min(facialDetailLenScale, THREE.MathUtils.lerp(0.24, 1.0, earT));
              }
            }
          }

          // Pick nearest vertex for clean 4-bone skin weights
          let domBone = tri.fixedBoneIndex;
          let si0 = tri.fixedBoneIndex;
          let si1 = 0;
          let si2 = 0;
          let si3 = 0;
          let sw0 = 1;
          let sw1 = 0;
          let sw2 = 0;
          let sw3 = 0;
          if (tri.sourceSkinIdx && tri.sourceSkinW) {
            const domVert = u >= v && u >= w ? tri.i0 : v >= w ? tri.i1 : tri.i2;
            domBone = tri.sourceSkinIdx.getX(domVert);
            si0 = tri.sourceSkinIdx.getX(domVert);
            si1 = tri.sourceSkinIdx.getY(domVert);
            si2 = tri.sourceSkinIdx.getZ(domVert);
            si3 = tri.sourceSkinIdx.getW(domVert);
            sw0 = tri.sourceSkinW.getX(domVert);
            sw1 = tri.sourceSkinW.getY(domVert);
            sw2 = tri.sourceSkinW.getZ(domVert);
            sw3 = tri.sourceSkinW.getW(domVert);
          }

          // Compute smooth multi-bone contour flow direction (eliminates abrupt shoulder & neck flow seams)
          if (tri.sourceSkinIdx && tri.sourceSkinW) {
            flowDir.set(0, 0, 0);
            flowDir
              .addScaledVector(boneFlowDirs[si0] ?? downVec, sw0)
              .addScaledVector(boneFlowDirs[si1] ?? downVec, sw1)
              .addScaledVector(boneFlowDirs[si2] ?? downVec, sw2)
              .addScaledVector(boneFlowDirs[si3] ?? downVec, sw3);
            if (flowDir.lengthSq() > 1e-6) {
              flowDir.normalize();
            } else {
              flowDir.copy(boneFlowDirs[domBone] ?? downVec);
            }
          } else {
            flowDir.copy(boneFlowDirs[domBone] ?? downVec);
          }

          const sampleLimbWeight = tri.m0.limbWeight * u + tri.m1.limbWeight * v + tri.m2.limbWeight * w;
          const sampleUpperArmWeight =
            tri.m0.upperArmWeight * u + tri.m1.upperArmWeight * v + tri.m2.upperArmWeight * w;
          const sampleNeckWeight = tri.m0.neckWeight * u + tri.m1.neckWeight * v + tri.m2.neckWeight * w;
          const sampleTailWeight = tri.m0.tailWeight * u + tri.m1.tailWeight * v + tri.m2.tailWeight * w;

          // Shoulder-cap & deltoid rim detection: keep rigid shoulder-shelf fur draping DOWNWARD along the torso/deltoid, never pulled sideways
          let shoulderRimT = 0;
          const shoulderAnchor = samplePos.x >= 0 ? lUpperArmPos : rUpperArmPos;
          const armIdxForSide = samplePos.x >= 0 ? lUpperArmIdx : rUpperArmIdx;
          if (!tri.isOuterEar && !isFeathers && shoulderAnchor && armIdxForSide >= 0) {
            const absShX = Math.max(0.08, Math.abs(shoulderAnchor.x));
            const dxSh = Math.abs(samplePos.x) - absShX * 0.50;
            const dySh = Math.abs(samplePos.y - shoulderAnchor.y);
            if (dxSh > 0 && dySh < 0.11) {
              shoulderRimT =
                THREE.MathUtils.smoothstep(dxSh, 0, absShX * 0.55) *
                (1 - THREE.MathUtils.smoothstep(dySh, 0.035, 0.11));
              if (shoulderRimT > 0.02 && sampleLimbWeight < 0.55) {
                flowDir.lerp(downVec, shoulderRimT * 0.82).normalize();
              }
            }
          }

          const domBoneName = bones[domBone]?.name || '';
          const isArmOrWingBone = domBoneName.includes('Arm') || domBoneName.includes('Hand');
          const isHeadRegion =
            tri.isOuterEar ||
            isFeathers ||
            tri.muzzleWeight > 0.3 ||
            samplePos.y > headCenterY + 0.015 ||
            (tri.faceWeight > 0.35 && sampleNeckWeight < 0.35);

          if (tri.isOuterEar && tri.earCenterWorld) {
            // Outer ear fur flows radially outward & backward (-Z) away from the ear dish so it never covers the inner ear recess!
            const fromEar = new THREE.Vector3().subVectors(samplePos, tri.earCenterWorld);
            fromEar.z -= 0.032;
            if (fromEar.lengthSq() > 1e-6) {
              flowDir.copy(fromEar.normalize());
            }
          } else if (isFeathers && isArmOrWingBone) {
            const sideSign = samplePos.x >= 0 ? 1 : -1;
            const wingSweep = new THREE.Vector3(sideSign * 0.84, -0.42, -0.34).normalize();
            flowDir.lerp(wingSweep, 0.78).normalize();
          } else if (tri.muzzleWeight > 0.3) {
            // Muzzle fur flows radially backward & downward from the nose tip along the snout contour
            const fromNose = new THREE.Vector3().subVectors(samplePos, noseTip);
            fromNose.y -= 0.035;
            if (fromNose.lengthSq() > 1e-5) {
              fromNose.normalize();
              flowDir.lerp(fromNose, Math.min(0.84, tri.muzzleWeight * 1.1)).normalize();
            }
          } else if (samplePos.y > headCenterY + 0.015) {
            // Smooth S-curve lateral sweep across forehead (zero center parting gap!) transitioning smoothly to crown/temples
            const smoothSideX = samplePos.x / Math.hypot(samplePos.x, 0.065);
            const foreheadT = THREE.MathUtils.smoothstep(sampleNorm.z, 0.15, 0.75);
            const upBackY = THREE.MathUtils.lerp(-0.34, 0.36, foreheadT);
            const backZ = THREE.MathUtils.lerp(-0.88, -0.68, foreheadT);
            const crownFlow = new THREE.Vector3(smoothSideX * 0.32, upBackY, backZ).normalize();
            flowDir.lerp(crownFlow, 0.84).normalize();
          } else if (tri.faceWeight > 0.35 && sampleNeckWeight < 0.35) {
            // Face & cheeks flow downward and gently outward toward the cheek contours
            const smoothSideX = samplePos.x / Math.hypot(samplePos.x, 0.055);
            const cheekSweep = new THREE.Vector3(smoothSideX * 0.34, -0.90, -0.25).normalize();
            flowDir.lerp(cheekSweep, Math.min(0.75, tri.faceWeight)).normalize();
          }

          if (eyePartDir) {
            flowDir.lerp(eyePartDir, 0.68).normalize();
          }

          // Ideal draped body-contour target direction BEFORE tangent-plane projection
          if (isHeadRegion) {
            bodyFlowTarget.copy(flowDir);
          } else if (
            (sampleLimbWeight > 0.42 || sampleTailWeight > 0.35) &&
            !domBoneName.includes('Chest')
          ) {
            bodyFlowTarget.copy(boneFlowDirs[domBone] ?? downVec);
          } else {
            bodyFlowTarget.copy(downVec);
          }

          // Project flowDir onto the surface tangent plane at samplePos
          const nDotF = sampleNorm.dot(flowDir);
          flowDir.addScaledVector(sampleNorm, -nDotF);
          if (flowDir.lengthSq() < 1e-5) {
            const sideSign = samplePos.x >= 0 ? 1 : -1;
            flowDir.set(sideSign * 0.5, 0, -0.85);
            const nDotFallback = sampleNorm.dot(flowDir);
            flowDir.addScaledVector(sampleNorm, -nDotFallback);
            if (flowDir.lengthSq() < 1e-5) {
              flowDir.set(1, 0, 0).addScaledVector(sampleNorm, -sampleNorm.x);
            }
          }
          flowDir.normalize();
          if (!Number.isFinite(flowDir.x) || !Number.isFinite(flowDir.y) || !Number.isFinite(flowDir.z)) {
            flowDir.set(0, -1, 0);
          }

          // Clumping / lock grouping: nearby strands share a subtle coherent wave azimuth
          // Attenuate wave parting on narrow limbs & center throat so fur never parts open into bare stripes
          const centerThroatHold = sampleNeckWeight > 0.2 && Math.abs(samplePos.x) < 0.055 ? 0.55 : 1.0;
          const limbFlowCalm = THREE.MathUtils.lerp(1.0, 0.55, Math.max(sampleLimbWeight, shoulderRimT)) * centerThroatHold;
          const clumpWave =
            Math.sin(samplePos.y * 24 + samplePos.x * 18 + samplePos.z * 22) *
            0.22 *
            clumpiness *
            limbFlowCalm;
          const randomJitter = (h3 - 0.5) * 0.22 * (1 - clumpiness * 0.45) * limbFlowCalm;

          sideDir.crossVectors(sampleNorm, flowDir).normalize();
          flowDir.addScaledVector(sideDir, clumpWave + randomJitter).normalize();
          sideDir.crossVectors(sampleNorm, flowDir).normalize();

          // Soft-to-Firm flow control, calibrated for narrow limb/shoulder curvature so arms hug sleekly instead of sticking out like spikes
          const contourHugAtten = isFeathers
            ? 1.0
            : THREE.MathUtils.lerp(1.0, 0.28, Math.min(1.0, sampleLimbWeight * 1.15 + sampleUpperArmWeight * 0.28)) *
              THREE.MathUtils.lerp(1.0, 0.32, shoulderRimT) *
              THREE.MathUtils.lerp(1.0, 0.58, Math.min(1.0, sampleNeckWeight * 1.4));
          const normalLift = (isFeathers
            ? THREE.MathUtils.lerp(0.06, 0.32, Math.pow(firmness, 1.25))
            : THREE.MathUtils.lerp(0.10, 0.64, Math.pow(firmness, 1.25))) * contourHugAtten;
          const gravityDroop = THREE.MathUtils.lerp(0.24, -0.05, firmness);
          const archMult = THREE.MathUtils.lerp(0.22, 0.92, firmness) * contourHugAtten;

          const activeLenMult = isBellySample
            ? torsoLenScale * (coat.bellyFurLength ?? 1.0)
            : tri.lenMult;
          let tuftLen =
            masterLen *
            activeLenMult *
            facialDetailLenScale *
            (0.84 + h3 * 0.34) *
            (isClumped && h2 > 0.6 ? 1.12 : 1.0);
          let overlapTrimLift = 1.0;
          if (
            !isBellySample &&
            bellyTrimOverlap &&
            coat.bellyFurEnabled !== false &&
            bellyPatchEval &&
            !tri.isOuterEar &&
            !isArmOrWingBone &&
            sampleNorm.z > -0.15
          ) {
            const midMask = bellyPatchEval(
              samplePos.x + flowDir.x * tuftLen * 0.55,
              samplePos.y + flowDir.y * tuftLen * 0.55,
              samplePos.z + flowDir.z * tuftLen * 0.55,
              sampleNorm.z
            );
            const tipMask = bellyPatchEval(
              samplePos.x + flowDir.x * tuftLen,
              samplePos.y + flowDir.y * tuftLen,
              samplePos.z + flowDir.z * tuftLen,
              sampleNorm.z
            );
            const overlapVal = Math.max(sampleBellyMask, midMask, tipMask);
            if (overlapVal > 0.14) {
              const trimT = THREE.MathUtils.smoothstep(overlapVal, 0.14, 0.68);
              tuftLen *= THREE.MathUtils.lerp(1.0, 0.28, trimT);
              overlapTrimLift = THREE.MathUtils.lerp(1.0, 0.45, trimT);
              if (Math.abs(samplePos.x) > 0.02) {
                flowDir.x += Math.sign(samplePos.x) * 0.38 * trimT;
                const nDotTrim = sampleNorm.dot(flowDir);
                flowDir.addScaledVector(sampleNorm, -nDotTrim);
                if (flowDir.lengthSq() > 1e-5) {
                  flowDir.normalize();
                  sideDir.crossVectors(sampleNorm, flowDir).normalize();
                }
              }
            }
          }
          if (tuftLen < 0.0018) continue;

          const tuftHalfW =
            masterWidth *
            0.5 *
            tri.thickMult *
            (0.88 + h1 * 0.26) *
            (isClumped ? 1.12 : 1.0);

          // Root-to-tip grass-style color gradient with subtle root ambient occlusion
          if (isBellySample && bellyFurBaseCol) {
            sampleCol.copy(bellyFurBaseCol);
          } else if (customBaseCol && !tri.isOuterEar && !isBellySample) {
            sampleCol.copy(customBaseCol);
          } else {
            sampleCol.setRGB(
              cA.r * u + cB.r * v + cC.r * w,
              cA.g * u + cB.g * v + cC.g * w,
              cA.b * u + cB.b * v + cC.b * w
            );
          }
          const activeTipCol =
            isBellySample && bellyFurTipCol
              ? bellyFurTipCol
              : tri.muzzleWeight > 0.35
                ? muzzleTipCol
                : coatTipCol;
          rootCol.copy(sampleCol).multiplyScalar(0.88);
          midCol.copy(sampleCol).lerp(activeTipCol, tipBlend * 0.36);
          tipColFinal.copy(sampleCol).lerp(activeTipCol, tipBlend);

          const splayFactor =
            THREE.MathUtils.lerp(1.05, 0.36, clumpiness) *
            THREE.MathUtils.lerp(1.0, 0.68, Math.max(sampleLimbWeight, shoulderRimT));
          const paintedExtraScatter = samplePainted > 1.05 ? Math.min(1.0, (samplePainted - 1.0) * 0.55) : 0;
          const localBladesPerSpot = !isFeathers && samplePainted > 1.15 ? 1 : bladesPerSpot;
          const barySpreadBlend =
            !isFeathers && localBladesPerSpot > 1
              ? Math.min(0.94, Math.max(furSpread * 0.85, paintedExtraScatter * 0.85))
              : 0;
          const limbSpreadScale = THREE.MathUtils.lerp(1.0, 0.72, Math.max(sampleLimbWeight, shoulderRimT));
          const effectiveSpread = Math.min(1.5, furSpread + paintedExtraScatter * 0.45);
          const tangentSpreadAmp =
            !isFeathers && !tri.isOuterEar
              ? (tri.muzzleWeight > 0.35 || tri.faceWeight > 0.35 ? 0.0042 : 0.0068) *
                limbSpreadScale *
                Math.max(0, effectiveSpread - 0.15) *
                scaleSize
              : 0;
          const curvK = THREE.MathUtils.lerp(3.8, 10.8, Math.max(sampleLimbWeight, tri.muzzleWeight));

          // Emit either 1 independent evenly-scattered strand per root sample (full coverage) or 2-4 clustered blades when furSpread is low
          for (let bi = 0; bi < localBladesPerSpot; bi++) {
            let isBladeBellyCur = isBellySample;
            const specIdx = localBladesPerSpot === 1 ? (sampleCounter + ci) % bladeSpecs.length : bi;
            const sp = bladeSpecs[specIdx];
            const bLen = tuftLen * sp.hScale;
            const bHw = tuftHalfW * sp.wScale;

            let rootOffX = localBladesPerSpot === 1 ? 0 : sp.offX * bHw * 0.55 * furBaseWidthMult;
            const tipSplayX =
              localBladesPerSpot === 1
                ? (h2 - 0.5) * 0.45 * bHw * splayFactor
                : (sp.offX * 0.5 + sp.splayX * splayFactor) * bHw;
            let curvSink = 0;

            if (localBladesPerSpot === 1) {
              bladePos.copy(samplePos);
              bladeNormSample.copy(sampleNorm);
              if (tangentSpreadAmp > 0) {
                const hb3 = hashInt01(sampleCounter * 389 + 37);
                const hb4 = hashInt01(sampleCounter * 491 + 41);
                const offSide = (hb3 - 0.5) * 2.0 * tangentSpreadAmp;
                const offFlow = (hb4 - 0.5) * 2.0 * tangentSpreadAmp;
                bladePos.addScaledVector(sideDir, offSide).addScaledVector(flowDir, offFlow);
                curvSink = (offSide * offSide + offFlow * offFlow) * curvK;
                if (bladeNormSample.z > 0.25) {
                  const dEyeB = Math.min(
                    Math.hypot(bladePos.x - eyeSp, bladePos.y - eyeY, bladePos.z - eyeCenterZ),
                    Math.hypot(bladePos.x + eyeSp, bladePos.y - eyeY, bladePos.z - eyeCenterZ)
                  );
                  if (dEyeB < eyeR * 0.92) continue;
                }
              }
            } else if (barySpreadBlend > 0.01) {
              const hb1 = hashInt01(sampleCounter * 179 + bi * 59 + 11);
              const hb2 = hashInt01(sampleCounter * 283 + bi * 97 + 23);
              const hb3 = hashInt01(sampleCounter * 389 + bi * 131 + 37);
              const hb4 = hashInt01(sampleCounter * 491 + bi * 167 + 41);
              const r1b = Math.sqrt(hb1);
              const bu2 = 1 - r1b;
              const bv2 = r1b * (1 - hb2);
              const bw2 = r1b * hb2;
              const bu = THREE.MathUtils.lerp(u, bu2, barySpreadBlend);
              const bv = THREE.MathUtils.lerp(v, bv2, barySpreadBlend);
              const bw = THREE.MathUtils.lerp(w, bw2, barySpreadBlend);

              if (!coat.innerEarFurEnabled) {
                const bInnerFrac = (tri.m0.isInnerEar ? bu : 0) + (tri.m1.isInnerEar ? bv : 0) + (tri.m2.isInnerEar ? bw : 0);
                if (bInnerFrac > 0.12) continue;
              }
              if (!muzzleEnabled) {
                const bMuzW = tri.m0.muzzleWeight * bu + tri.m1.muzzleWeight * bv + tri.m2.muzzleWeight * bw;
                if (bMuzW > 0.22) continue;
              }

              bladePos
                .set(0, 0, 0)
                .addScaledVector(pA, bu)
                .addScaledVector(pB, bv)
                .addScaledVector(pC, bw);
              bladeNormSample
                .set(0, 0, 0)
                .addScaledVector(nA, bu)
                .addScaledVector(nB, bv)
                .addScaledVector(nC, bw)
                .normalize();

              if (tangentSpreadAmp > 0) {
                const offSide = (hb3 - 0.5) * 2.0 * tangentSpreadAmp;
                const offFlow = (hb4 - 0.5) * 2.0 * tangentSpreadAmp;
                bladePos.addScaledVector(sideDir, offSide).addScaledVector(flowDir, offFlow);
                curvSink = (offSide * offSide + offFlow * offFlow) * curvK;
              }

              if (!tri.isOuterEar && bladeNormSample.z > 0.25) {
                const dEyeB = Math.min(
                  Math.hypot(bladePos.x - eyeSp, bladePos.y - eyeY, bladePos.z - eyeCenterZ),
                  Math.hypot(bladePos.x + eyeSp, bladePos.y - eyeY, bladePos.z - eyeCenterZ)
                );
                if (dEyeB < eyeR * 0.92) continue;
              }

              const bladeBellyFrac =
                (tri.m0.isBellyPad ? bu : 0) +
                (tri.m1.isBellyPad ? bv : 0) +
                (tri.m2.isBellyPad ? bw : 0);
              const bladeBellyMask =
                bellyPatchEval && !tri.isOuterEar
                  ? bellyPatchEval(bladePos.x, bladePos.y, bladePos.z, bladeNormSample.z)
                  : 0;
              const isBladeBelly = bellyPatchEval
                ? bladeBellyMask >= 0.48 || (bladePos.y > bellyMainTopY - 0.015 && bladeBellyFrac > 0.48)
                : bladeBellyFrac > 0.45;
              if (coat.bellyFurEnabled === false && isBladeBelly) continue;
              isBladeBellyCur = isBladeBelly;
              if (isBladeBelly && bellyFurBaseCol) {
                bladeColSample.copy(bellyFurBaseCol);
              } else if (customBaseCol && !tri.isOuterEar && !isBladeBelly) {
                bladeColSample.copy(customBaseCol);
              } else {
                bladeColSample.setRGB(
                  cA.r * bu + cB.r * bv + cC.r * bw,
                  cA.g * bu + cB.g * bv + cC.g * bw,
                  cA.b * bu + cB.b * bv + cC.b * bw
                );
              }
              const bladeTipCol =
                isBladeBelly && bellyFurTipCol
                  ? bellyFurTipCol
                  : tri.muzzleWeight > 0.35
                    ? muzzleTipCol
                    : coatTipCol;
              rootCol.copy(bladeColSample).multiplyScalar(0.90);
              midCol.copy(bladeColSample).lerp(bladeTipCol, tipBlend * 0.36);
              tipColFinal.copy(bladeColSample).lerp(bladeTipCol, tipBlend);
              rootOffX *= THREE.MathUtils.lerp(1.0, 0.35, furSpread / 1.5);
            } else {
              isBladeBellyCur = isBellySample;
              bladePos.copy(samplePos);
              bladeNormSample.copy(sampleNorm);
            }

            const vStart = furPositions.length / 3;
            const bellyLift = isBladeBellyCur ? bellyFurOffset : 0;

            // V-fold ridge offset along normal (strictly non-negative so no edge dips into skin!)
            const vFoldDepth = bHw * (isFeathers ? 0.12 : 0.16) * Math.min(1.0, furBaseWidthMult + 0.35);
            const minMidClear = Math.max(0.0020, bLen * 0.055) + Math.max(0, bellyLift * 0.85);
            const minTipClear = Math.max(0.0028, bLen * 0.075) + Math.max(0, bellyLift);

            const tightLimbOrShoulder = Math.max(sampleLimbWeight, shoulderRimT);
            const maxLimbNormClear =
              !isFeathers && tightLimbOrShoulder > 0.18
                ? THREE.MathUtils.lerp(0.045, 0.011, tightLimbOrShoulder) * scaleSize
                : 0.11;
            const alongFlow1 = bLen * 0.46;
            const alongNorm1 = Math.max(
              minMidClear,
              Math.min(
                maxLimbNormClear * 0.85 + Math.max(0, bellyLift),
                bLen * (normalLift * 0.48 * overlapTrimLift + sp.archN * 0.50 * archMult * overlapTrimLift) + bellyLift
              )
            );

            const alongFlow2 = bLen * (0.96 + gravityDroop * 0.14);
            const alongNorm2 = Math.max(
              minTipClear,
              Math.min(
                maxLimbNormClear + Math.max(0, bellyLift),
                bLen * (normalLift * 0.72 * overlapTrimLift + (sp.archN - gravityDroop * 0.12) * archMult * overlapTrimLift) + bellyLift
              )
            );

            const enableContourWrap = !isHeadRegion && !isFeathers && !tri.isOuterEar;
            if (enableContourWrap) {
              const upShelfFactor = bladeNormSample.y > 0.08 ? Math.min(1.0, bladeNormSample.y * 1.45) : 0;
              const downShelfFactor = bladeNormSample.y < -0.15 ? Math.min(1.0, (-bladeNormSample.y - 0.15) * 1.35) : 0;
              const wrapBase = Math.max(tightLimbOrShoulder, upShelfFactor, downShelfFactor * 0.8);
              const midWrapT = THREE.MathUtils.clamp(0.28 + wrapBase * 0.42, 0.25, 0.72);
              const tipWrapT = THREE.MathUtils.clamp(0.58 + wrapBase * 0.36, 0.55, 0.94);

              midFlowDir.copy(flowDir).lerp(bodyFlowTarget, midWrapT).normalize();
              tipFlowDir.copy(flowDir).lerp(bodyFlowTarget, tipWrapT).normalize();

              pMid
                .copy(bladePos)
                .addScaledVector(midFlowDir, alongFlow1)
                .addScaledVector(bladeNormSample, alongNorm1);

              const tipSegLen = Math.max(0.002, alongFlow2 - alongFlow1);
              const tipTuckNorm =
                wrapBase > 0.18
                  ? -alongNorm1 * THREE.MathUtils.lerp(0.15, 0.42, wrapBase)
                  : Math.max(-alongNorm1 * 0.2, alongNorm2 - alongNorm1);
              pTip
                .copy(pMid)
                .addScaledVector(tipFlowDir, tipSegLen)
                .addScaledVector(bladeNormSample, tipTuckNorm);

              if (sdfEvaluator) {
                const dMid = sdfEvaluator.evaluate(pMid.x, pMid.y, pMid.z);
                if (dMid < minMidClear) {
                  const [nx, ny, nz] = sdfEvaluator.evaluateNormal(pMid.x, pMid.y, pMid.z, 0.004);
                  const push = minMidClear - dMid;
                  pMid.x += nx * push;
                  pMid.y += ny * push;
                  pMid.z += nz * push;
                }
                const dTip = sdfEvaluator.evaluate(pTip.x, pTip.y, pTip.z);
                if (dTip < minTipClear) {
                  const [nx, ny, nz] = sdfEvaluator.evaluateNormal(pTip.x, pTip.y, pTip.z, 0.004);
                  const push = minTipClear - dTip;
                  pTip.x += nx * push;
                  pTip.y += ny * push;
                  pTip.z += nz * push;
                }
              }
            } else {
              pMid
                .copy(bladePos)
                .addScaledVector(flowDir, alongFlow1)
                .addScaledVector(bladeNormSample, alongNorm1);
              pTip
                .copy(bladePos)
                .addScaledVector(flowDir, alongFlow2)
                .addScaledVector(bladeNormSample, alongNorm2);

              // Keep torso/belly feathers from plunging back inside curved belly/chest geometry
              if (isFeathers && !isArmOrWingBone && !tri.isOuterEar && sdfEvaluator) {
                const dMid = sdfEvaluator.evaluate(pMid.x, pMid.y, pMid.z);
                if (dMid < minMidClear) {
                  const [nx, ny, nz] = sdfEvaluator.evaluateNormal(pMid.x, pMid.y, pMid.z, 0.004);
                  const push = minMidClear - dMid;
                  pMid.x += nx * push;
                  pMid.y += ny * push;
                  pMid.z += nz * push;
                }
                const dTip = sdfEvaluator.evaluate(pTip.x, pTip.y, pTip.z);
                if (dTip < minTipClear) {
                  const [nx, ny, nz] = sdfEvaluator.evaluateNormal(pTip.x, pTip.y, pTip.z, 0.004);
                  const push = minTipClear - dTip;
                  pTip.x += nx * push;
                  pTip.y += ny * push;
                  pTip.z += nz * push;
                }
              }
            }

            // Base width controlled directly by furBaseWidthMult so strands can be slender hairs OR fuller tufts
            const baseShapeFactor = isFeathers ? 0.45 : sp.isUndercoat ? 0.52 : 0.34;
            const rootHw = bHw * baseShapeFactor * furBaseWidthMult;
            const midHw = rootHw * (isFeathers ? 1.45 : 0.72);
            const rootEmbed = 0.0005 + curvSink - THREE.MathUtils.clamp(bellyLift * 0.45, -0.004, 0.014); // Seat flush on surface (or slightly proud when belly offset > 0)

            // Vertex 0: Base Left
            furPositions.push(
              bladePos.x + sideDir.x * (rootOffX - rootHw) - bladeNormSample.x * rootEmbed,
              bladePos.y + sideDir.y * (rootOffX - rootHw) - bladeNormSample.y * rootEmbed,
              bladePos.z + sideDir.z * (rootOffX - rootHw) - bladeNormSample.z * rootEmbed
            );
            // Vertex 1: Base Right
            furPositions.push(
              bladePos.x + sideDir.x * (rootOffX + rootHw) - bladeNormSample.x * rootEmbed,
              bladePos.y + sideDir.y * (rootOffX + rootHw) - bladeNormSample.y * rootEmbed,
              bladePos.z + sideDir.z * (rootOffX + rootHw) - bladeNormSample.z * rootEmbed
            );
            // Vertex 2: Mid Left (outward V-fold, never depressed below skin!)
            const midX = (rootOffX + tipSplayX) * 0.5;
            furPositions.push(
              pMid.x + sideDir.x * (midX - midHw),
              pMid.y + sideDir.y * (midX - midHw),
              pMid.z + sideDir.z * (midX - midHw)
            );
            // Vertex 3: Mid Right (raised V-fold spine)
            furPositions.push(
              pMid.x + sideDir.x * (midX + midHw) + bladeNormSample.x * vFoldDepth,
              pMid.y + sideDir.y * (midX + midHw) + bladeNormSample.y * vFoldDepth,
              pMid.z + sideDir.z * (midX + midHw) + bladeNormSample.z * vFoldDepth
            );
            // Vertex 4: Curved Tapered Tip
            furPositions.push(
              pTip.x + sideDir.x * tipSplayX,
              pTip.y + sideDir.y * tipSplayX,
              pTip.z + sideDir.z * tipSplayX
            );

            // Evaluate mid/tip joint skin weights near shoulder/hip joints so strands spanning Chest->UpperArm bend smoothly with the lowered arm!
            const useJointFlexSkin =
              enableContourWrap &&
              sdfEvaluator &&
              tri.sourceSkinIdx &&
              tri.sourceSkinW &&
              (sampleLimbWeight > 0.02 || shoulderRimT > 0.02 || sampleUpperArmWeight > 0.02);
            const midSkin = useJointFlexSkin
              ? sdfEvaluator.evaluateColorAndWeights(pMid.x, pMid.y, pMid.z, bones.length)
              : null;
            const tipSkin = useJointFlexSkin
              ? sdfEvaluator.evaluateColorAndWeights(pTip.x, pTip.y, pTip.z, bones.length)
              : null;

            // Smooth normals tilted slightly side-to-side across the V-fold for velvet sheen
            for (let vi = 0; vi < 5; vi++) {
              const sideTilt = vi === 0 || vi === 2 ? -0.26 : vi === 1 || vi === 3 ? 0.26 : 0.0;
              bladeNorm
                .copy(bladeNormSample)
                .addScaledVector(sideDir, sideTilt)
                .addScaledVector(flowDir, vi === 4 ? 0.25 : 0.08)
                .normalize();
              furNormals.push(bladeNorm.x, bladeNorm.y, bladeNorm.z);

              const c = vi < 2 ? rootCol : vi < 4 ? midCol : tipColFinal;
              furColors.push(c.r, c.g, c.b);
              if (vi < 2 || !midSkin || !tipSkin) {
                furSkinIndices.push(si0, si1, si2, si3);
                furSkinWeights.push(sw0, sw1, sw2, sw3);
              } else if (vi < 4) {
                furSkinIndices.push(
                  midSkin.skinIndices[0],
                  midSkin.skinIndices[1],
                  midSkin.skinIndices[2],
                  midSkin.skinIndices[3]
                );
                furSkinWeights.push(
                  midSkin.skinWeights[0],
                  midSkin.skinWeights[1],
                  midSkin.skinWeights[2],
                  midSkin.skinWeights[3]
                );
              } else {
                furSkinIndices.push(
                  tipSkin.skinIndices[0],
                  tipSkin.skinIndices[1],
                  tipSkin.skinIndices[2],
                  tipSkin.skinIndices[3]
                );
                furSkinWeights.push(
                  tipSkin.skinWeights[0],
                  tipSkin.skinWeights[1],
                  tipSkin.skinWeights[2],
                  tipSkin.skinWeights[3]
                );
              }
            }

            // 3 triangles per curved V-fold blade
            furIndices.push(
              vStart + 0,
              vStart + 1,
              vStart + 2,
              vStart + 2,
              vStart + 1,
              vStart + 3,
              vStart + 2,
              vStart + 3,
              vStart + 4
            );
          }
        }
      }

      if (furPositions.length > 0) {
        const furGeo = new THREE.BufferGeometry();
        furGeo.setAttribute('position', new THREE.Float32BufferAttribute(furPositions, 3));
        furGeo.setAttribute('normal', new THREE.Float32BufferAttribute(furNormals, 3));
        furGeo.setAttribute('color', new THREE.Float32BufferAttribute(furColors, 3));
        furGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(furSkinIndices, 4));
        furGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(furSkinWeights, 4));

        // Vertex tip weight for GPU wind reaction (0 at root, 0.35 at mid, 1.0 at tip)
        const furTipWeights = new Float32Array(furPositions.length / 3);
        for (let i = 0; i < furTipWeights.length; i++) {
          const vi = i % 5;
          furTipWeights[i] = vi < 2 ? 0.0 : vi < 4 ? 0.35 : 1.0;
        }
        furGeo.setAttribute('furTipWeight', new THREE.BufferAttribute(furTipWeights, 1));

        furGeo.setIndex(furIndices);
        furGeo.computeBoundingBox();
        furGeo.computeBoundingSphere();

        const furMat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: isFine ? 0.78 : 0.86,
          metalness: 0.0,
          side: THREE.DoubleSide,
        });

        // Dynamic wind reaction uniform on fur tips
        const furUniforms = {
          uTime: { value: 0 },
          uWindStrength: { value: 0.38 },
        };
        furMat.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = furUniforms.uTime;
          shader.uniforms.uWindStrength = furUniforms.uWindStrength;
          shader.vertexShader = `
            uniform float uTime;
            uniform float uWindStrength;
            attribute float furTipWeight;
            ${shader.vertexShader}
          `;
          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            float windPhase = uTime * 3.2 + transformed.y * 5.2 + transformed.x * 3.2;
            vec3 windOffset = vec3(
              sin(windPhase) * 0.008 + cos(uTime * 1.6 + transformed.z * 4.2) * 0.005,
              cos(windPhase * 0.75) * 0.003,
              sin(windPhase * 1.15 + 0.6) * 0.007
            ) * uWindStrength * furTipWeight;
            transformed += windOffset;
            `
          );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <normal_fragment_begin>',
              `
              float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
              vec3 normal = normalize( vNormal );
              vec3 nonPerturbedNormal = normal;
              `
            )
            .replace(
              '#include <lights_fragment_end>',
              `
              #include <lights_fragment_end>
              float furRim = pow(1.0 - clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0), 2.2);
              reflectedLight.indirectDiffuse += diffuseColor.rgb * (furRim * 0.16);
              `
            );
        };
        furMat.userData = furUniforms;

        const furSkinnedMesh = new THREE.SkinnedMesh(furGeo, furMat);
        furSkinnedMesh.name = 'OrganicFurCoatMesh';
        furSkinnedMesh.userData.noVertexPaint = true;
        furSkinnedMesh.castShadow = false;
        furSkinnedMesh.receiveShadow = true;
        furSkinnedMesh.onBeforeRender = () => {
          furUniforms.uTime.value = performance.now() * 0.001;
        };
        root.add(furSkinnedMesh);
        furSkinnedMesh.bind(skeleton);
      }
    }
  } else if (wantCoat && coat.mode.startsWith('scales')) {
    // ---- 1B. RAISED 3D SCALE SHINGLES (Fish, Dragon, Hex) ----
    const coatPartsByBone = new Map<number, THREE.BufferGeometry[]>();
    const isDragon = coat.mode === 'scalesDragon';
    const isHex = coat.mode === 'scalesHex';
    const targetSamples = Math.round(320 * THREE.MathUtils.clamp(coat.density, 0.25, 2.0));
    const stride = Math.max(1, Math.floor(vCount / Math.max(1, targetSamples)));
    const tuftW = 0.026 * coat.scaleSize;

    for (let i = 0; i < vCount; i += stride) {
      const boneIdx = skinIdxAttr.getX(i);
      if (excludedBones.has(boneIdx)) continue;

      tmpPos.fromBufferAttribute(posAttr, i);
      tmpNorm.fromBufferAttribute(normAttr, i).normalize();

      if (tmpPos.y > headCenterY - 0.14 && tmpPos.z > headCenterZ + 0.015 && tmpNorm.z > 0.22) {
        continue;
      }

      tmpColor.setRGB(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
      const scLen = 0.036 * coat.scaleSize;
      const partGeo = new THREE.ConeGeometry(tuftW, scLen, isDragon ? 4 : isHex ? 6 : 5);
      partGeo.scale(1.15, 1, isDragon ? 0.42 : 0.28);
      partGeo.translate(0, scLen * 0.24, 0);
      const dir = tmpNorm
        .clone()
        .multiplyScalar(0.45)
        .add(new THREE.Vector3(0, -0.68, -0.12))
        .normalize();
      paintGeometryGradient(partGeo, tmpColor, coatTipCol, 0, scLen * 0.6);

      qWorld.setFromUnitVectors(upAxis, dir);
      matLocal.compose(tmpPos, qWorld, new THREE.Vector3(1, 1, 1));
      matLocal.premultiply(boneWorldInv[boneIdx]);
      partGeo.applyMatrix4(matLocal);

      let list = coatPartsByBone.get(boneIdx);
      if (!list) {
        list = [];
        coatPartsByBone.set(boneIdx, list);
      }
      list.push(partGeo);
    }

    const coatMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.08,
    });
    coatPartsByBone.forEach((parts, boneIdx) => {
      const merged = mergeVertexColoredGeometries(parts);
      if (merged && bones[boneIdx]) {
        const mesh = new THREE.Mesh(merged, coatMat);
        mesh.name = `CharCoat_${boneIdx}`;
        mesh.castShadow = true;
        bones[boneIdx].add(mesh);
      }
    });
  }

  const spikePartsByBone = new Map<number, THREE.BufferGeometry[]>();

  if (wantSpikes) {
    const spikeSamples = Math.round(
      (spikes.zone === 'fullBody' ? 220 : spikes.zone === 'spine' ? 75 : 140) *
        THREE.MathUtils.clamp(spikes.density, 0.25, 1.8)
    );
    const stride = Math.max(1, Math.floor(vCount / Math.max(1, spikeSamples)));
    const sweepFrac = THREE.MathUtils.clamp(spikes.sweepDeg / 85, -0.25, 0.95);
    const sLen = THREE.MathUtils.clamp(spikes.length, 0.04, 0.45);
    const sRad = 0.02 * THREE.MathUtils.clamp(spikes.thickness, 0.4, 2.2);

    for (let i = 0; i < vCount; i += stride) {
      const boneIdx = skinIdxAttr.getX(i);
      if (excludedBones.has(boneIdx)) continue;

      tmpPos.fromBufferAttribute(posAttr, i);
      tmpNorm.fromBufferAttribute(normAttr, i).normalize();

      // Always protect eyes, brow & front of face
      if (tmpPos.y > headCenterY - 0.14 && tmpPos.z > headCenterZ - 0.01 && tmpNorm.z > 0.12) {
        continue;
      }

      // Filter by requested placement zone
      if (spikes.zone === 'spine') {
        const onBackSpine = Math.abs(tmpPos.x) < 0.095 && tmpNorm.z < -0.25;
        const onCrownRidge = Math.abs(tmpPos.x) < 0.075 && tmpPos.y > headCenterY + 0.03 && tmpNorm.y > 0.35;
        if (!onBackSpine && !onCrownRidge) continue;
      } else if (spikes.zone === 'headAndBack') {
        const onBack = tmpNorm.z < -0.12;
        const onCrown = tmpPos.y > headCenterY + 0.04 && tmpNorm.y > 0.28;
        if (!onBack && !onCrown) continue;
      } else if (spikes.zone === 'shouldersAndBack') {
        const onBackOrShoulder = tmpNorm.z < -0.15 || (tmpNorm.y > 0.45 && Math.abs(tmpPos.x) > 0.08 && tmpPos.y < headCenterY);
        if (!onBackOrShoulder) continue;
      }

      const h = hashInt01(i * 131 + 29);
      const lenThis = sLen * (0.76 + h * 0.48);
      let partGeo: THREE.BufferGeometry;

      if (spikes.style === 'dorsalFins') {
        partGeo = new THREE.ConeGeometry(sRad * 2.1, lenThis * 1.15, 5);
        partGeo.scale(0.32, 1, 1.9);
      } else if (spikes.style === 'crystalSpines') {
        partGeo = new THREE.CylinderGeometry(sRad * 0.25, sRad * 1.05, lenThis, 6);
      } else if (spikes.style === 'boneSpikes') {
        partGeo = new THREE.ConeGeometry(sRad * 1.28, lenThis, 7);
      } else {
        // Porcupine quills: long slender banded needles
        partGeo = new THREE.ConeGeometry(sRad * 0.68, lenThis * 1.18, 6);
      }
      partGeo.translate(0, lenThis * 0.45, 0);
      paintGeometryGradient(partGeo, spikeBaseCol, spikeTipCol, 0, lenThis * 0.95);

      const dir = tmpNorm
        .clone()
        .lerp(new THREE.Vector3(0, -0.18, -1).normalize(), Math.max(0, sweepFrac))
        .normalize();
      if (sweepFrac < 0) {
        dir.lerp(new THREE.Vector3(0, 1, 0), -sweepFrac).normalize();
      }
      qWorld.setFromUnitVectors(upAxis, dir);
      matLocal.compose(tmpPos, qWorld, new THREE.Vector3(1, 1, 1));
      matLocal.premultiply(boneWorldInv[boneIdx]);
      partGeo.applyMatrix4(matLocal);

      let list = spikePartsByBone.get(boneIdx);
      if (!list) {
        list = [];
        spikePartsByBone.set(boneIdx, list);
      }
      list.push(partGeo);
    }

    const spikeMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: spikes.style === 'crystalSpines' ? 0.16 : 0.48,
      metalness: spikes.style === 'crystalSpines' ? 0.18 : 0.04,
      flatShading: spikes.style === 'crystalSpines',
    });
    spikePartsByBone.forEach((parts, boneIdx) => {
      const merged = mergeVertexColoredGeometries(parts);
      if (merged && bones[boneIdx]) {
        const mesh = new THREE.Mesh(merged, spikeMat);
        mesh.name = `CharSpikes_${boneIdx}`;
        mesh.castShadow = true;
        bones[boneIdx].add(mesh);
      }
    });
  }
}

/** Builds optional bone-mounted eyewear, headwear & back/shoulder game gear */
function buildLayeredAddons(
  doc: CharacterMakerDoc,
  ext: ResolvedCharacterExtras,
  headB: THREE.Bone,
  chestB: THREE.Bone,
  neckB: THREE.Bone,
  crownLocalY: number,
  headCenterY: number,
  baseHeadDepthZ: number,
  attachFromSkullInterior: (
    skullInteriorOrigin: THREE.Vector3,
    outwardDir: THREE.Vector3,
    fallbackExteriorOrigin: THREE.Vector3,
    object: THREE.Object3D,
    surfaceBias?: number,
    normalBlendForward?: number
  ) => void
): void {
  const addons = ext.addons;

  // 1. Eyewear
  if (addons.eyewear !== 'none') {
    const ew = new THREE.Group();
    ew.name = 'CharAddon_Eyewear';
    ew.scale.setScalar(addons.eyewearScale);
    const frameMat = new THREE.MeshStandardMaterial({
      color: addons.eyewearColor,
      roughness: 0.35,
      metalness: 0.45,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: addons.eyewearLensColor,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: addons.eyewear === 'cyberVisor' ? 0.86 : 0.58,
      emissive: addons.eyewear === 'cyberVisor' ? new THREE.Color(addons.eyewearLensColor) : new THREE.Color('#000000'),
      emissiveIntensity: addons.eyewear === 'cyberVisor' ? 0.45 : 0,
    });

    const sp = Math.max(0.036, doc.eyeSpacing);
    const rad = Math.max(0.026, doc.eyeSize * 1.15);

    if (addons.eyewear === 'roundGlasses' || addons.eyewear === 'goggles') {
      const tubeR = addons.eyewear === 'goggles' ? rad * 0.28 : 0.0055;
      ([-1, 1] as const).forEach((s) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, tubeR, 10, 22), frameMat);
        ring.position.x = s * sp;
        const lens = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.94, 18), lensMat);
        lens.position.set(s * sp, 0, 0.002);
        ew.add(ring, lens);
      });
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, Math.max(0.01, (sp - rad) * 2.1), 8), frameMat);
      bridge.rotation.z = Math.PI * 0.5;
      ew.add(bridge);
    } else if (addons.eyewear === 'cyberVisor') {
      const visorGeo = new THREE.CylinderGeometry(sp * 1.65, sp * 1.65, rad * 1.45, 24, 1, true, -0.78, 1.56);
      const visor = new THREE.Mesh(visorGeo, lensMat);
      visor.position.z = -sp * 1.52;
      const topTrim = new THREE.Mesh(
        new THREE.CylinderGeometry(sp * 1.68, sp * 1.68, 0.012, 24, 1, true, -0.82, 1.64),
        frameMat
      );
      topTrim.position.set(0, rad * 0.72, -sp * 1.52);
      ew.add(visor, topTrim);
    } else if (addons.eyewear === 'monocle') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.05, 0.0055, 10, 22), frameMat);
      ring.position.x = sp;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.98, 18), lensMat);
      lens.position.set(sp, 0, 0.002);
      ew.add(ring, lens);
    }

    const eyeY = headCenterY + doc.eyeHeight + addons.eyewearOffsetY;
    const origin = new THREE.Vector3(0, eyeY, doc.headForwardTilt);
    const fallback = new THREE.Vector3(0, eyeY, baseHeadDepthZ + 0.035);
    attachFromSkullInterior(origin, new THREE.Vector3(0, 0, 1), fallback, ew, 0.018 + addons.eyewearOffsetZ, 0.85);
  }

  // 2. HeadGear
  if (addons.headGear !== 'none') {
    const hg = new THREE.Group();
    hg.name = 'CharAddon_HeadGear';
    hg.position.set(0, crownLocalY + addons.headGearOffsetY, 0);
    hg.rotation.x = THREE.MathUtils.degToRad(addons.headGearRotX);
    hg.scale.setScalar(addons.headGearScale);
    const primMat = new THREE.MeshStandardMaterial({ color: addons.headGearColor, roughness: 0.55 });
    const accMat = new THREE.MeshStandardMaterial({
      color: addons.headGearAccentColor,
      roughness: 0.3,
      metalness: addons.headGear === 'crown' || addons.headGear === 'halo' ? 0.65 : 0.1,
      emissive: addons.headGear === 'halo' ? new THREE.Color(addons.headGearAccentColor) : new THREE.Color('#000000'),
      emissiveIntensity: addons.headGear === 'halo' ? 0.7 : 0,
    });
    const r = Math.max(0.11, doc.head.midRadius);

    if (addons.headGear === 'adventurerCap') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), primMat);
      dome.position.y = -r * 0.32;
      dome.castShadow = true;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 1.06, 0.018, 18, 1, false, -0.95, 1.9), accMat);
      brim.position.set(0, -r * 0.24, r * 0.52);
      brim.rotation.x = 0.14;
      hg.add(dome, brim);
    } else if (addons.headGear === 'wizardHat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.75, r * 1.85, 0.022, 22), primMat);
      brim.position.y = -r * 0.18;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.08, 0.045, 18), accMat);
      band.position.y = -r * 0.14;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 1.06, 0.34, 18), primMat);
      cone.position.set(0, r * 0.55, -0.02);
      cone.rotation.x = -0.15;
      cone.castShadow = true;
      hg.add(brim, band, cone);
    } else if (addons.headGear === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.72, 0.06, 16, 1, true), accMat);
      band.material.side = THREE.DoubleSide;
      band.position.y = -r * 0.04;
      hg.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.075, 5), accMat);
        prong.position.set(Math.sin(a) * r * 0.75, r * 0.18, Math.cos(a) * r * 0.75);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), primMat);
        gem.position.set(Math.sin(a) * r * 0.78, -r * 0.02, Math.cos(a) * r * 0.78);
        hg.add(prong, gem);
      }
    } else if (addons.headGear === 'halo') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, 0.016, 10, 28), accMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = r * 0.55;
      hg.add(ring);
    } else if (addons.headGear === 'flowerCrown') {
      const vine = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.014, 8, 26), new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.75 }));
      vine.rotation.x = Math.PI * 0.5;
      vine.position.y = -r * 0.12;
      hg.add(vine);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.028, 0), i % 2 === 0 ? primMat : accMat);
        blossom.position.set(Math.sin(a) * r * 1.04, -r * 0.11, Math.cos(a) * r * 1.04);
        hg.add(blossom);
      }
    }
    headB.add(hg);
  }

  // 3. BodyGear
  if (addons.bodyGear !== 'none') {
    const bg = new THREE.Group();
    bg.name = 'CharAddon_BodyGear';
    bg.scale.setScalar(addons.bodyGearScale);
    const primMat = new THREE.MeshStandardMaterial({ color: addons.bodyGearColor, roughness: 0.65 });
    const accMat = new THREE.MeshStandardMaterial({ color: addons.bodyGearAccentColor, roughness: 0.45 });
    const torsoZ = -doc.torso.midRadius * (doc.torso.squashZ ?? 0.88) - 0.04;
    const torsoTopY = doc.torso.length * 0.72;

    if (addons.bodyGear === 'backpack') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.13, 2, 2, 2), primMat);
      pack.position.set(0, doc.torso.length * 0.42, torsoZ - 0.04);
      pack.castShadow = true;
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.145), accMat);
      flap.position.set(0, doc.torso.length * 0.54, torsoZ - 0.04);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.26, 12), accMat);
      roll.rotation.z = Math.PI * 0.5;
      roll.position.set(0, doc.torso.length * 0.62, torsoZ - 0.04);
      bg.add(pack, flap, roll);
      chestB.add(bg);
    } else if (addons.bodyGear === 'quiver') {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.34, 12), primMat);
      tube.position.set(0.04, doc.torso.length * 0.48, torsoZ - 0.03);
      tube.rotation.z = -0.35;
      tube.castShadow = true;
      bg.add(tube);
      for (let i = -1; i <= 1; i++) {
        const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 5), accMat);
        fletch.position.set(0.04 + i * 0.025 + 0.06, doc.torso.length * 0.68, torsoZ - 0.03);
        fletch.rotation.z = -0.35;
        bg.add(fletch);
      }
      chestB.add(bg);
    } else if (addons.bodyGear === 'cape') {
      const capeGeo = new THREE.CylinderGeometry(0.16, 0.28, doc.torso.length + doc.belly.length + 0.18, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76);
      const capeMat = new THREE.MeshStandardMaterial({ color: addons.bodyGearColor, roughness: 0.75, side: THREE.DoubleSide });
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, torsoTopY * 0.36, -0.02);
      cape.castShadow = true;
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), accMat);
      clasp.position.set(0, torsoTopY * 0.94, doc.torso.midRadius * 0.78);
      bg.add(cape, clasp);
      chestB.add(bg);
    } else if (addons.bodyGear === 'scarf') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(doc.neck.startRadius * 1.45, 0.038, 10, 20), primMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(0, 0.02, 0);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.24, 0.024), accMat);
      tail.position.set(doc.neck.startRadius * 0.9, -0.1, doc.neck.startRadius * 0.95);
      tail.rotation.set(-0.18, 0, -0.12);
      bg.add(collar, tail);
      neckB.add(bg);
    } else if (addons.bodyGear === 'pauldrons') {
      ([-1, 1] as const).forEach((s) => {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), primMat);
        dome.position.set(s * doc.shoulderWidth, doc.torso.length * 0.68 + ext.shoulderHeightOffset, 0);
        dome.rotation.z = -s * 0.35;
        dome.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.012, 8, 18), accMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.copy(dome.position);
        rim.rotation.z = dome.rotation.z;
        bg.add(dome, rim);
      });
      chestB.add(bg);
    }
  }
}

export function buildCharacterRigAndMesh(
  doc: CharacterMakerDoc,
  resolution = 44,
  includeEditorGuides = false
): BuiltCharacterAsset {
  const root = new THREE.Group();
  root.name = 'CharacterRoot';
  const ext = resolveCharacterExtras(doc);

  // 1. Compute vertical kinematic skeleton anchors in bind pose (feet planted around Y = 0)
  const footThickness =
    doc.footStyle === 'hoof'
      ? 0.095 * doc.footScale
      : doc.footStyle === 'paw'
      ? 0.08 * doc.footScale
      : 0.075 * doc.footScale;
  const ankleY = footThickness + 0.01;
  const kneeY = ankleY + doc.lowerLeg.length;
  const hipY = kneeY + doc.upperLeg.length;
  const spineBaseY = hipY + doc.hips.length * 0.55;
  const chestY = spineBaseY + doc.belly.length * 0.88;
  const baseShoulderY = chestY + doc.torso.length * 0.68;
  const shoulderHeightOffset = THREE.MathUtils.clamp(ext.shoulderHeightOffset, -0.08, 0.18);
  const shoulderY = Math.max(spineBaseY + 0.04, baseShoulderY + shoulderHeightOffset);
  const torsoSpineTopY =
    chestY + Math.max(0.025, doc.torso.length * 0.88 - doc.torso.endRadius * 0.62);
  const shoulderBridgeR = Math.min(doc.torso.midRadius * 0.62, doc.torso.endRadius * 0.88);
  const baseShoulderBridgeTopY =
    doc.shoulderWidth > 0.14 ? baseShoulderY - 0.008 + shoulderBridgeR : chestY;
  const collarTopY = Math.max(torsoSpineTopY + doc.torso.endRadius, baseShoulderBridgeTopY);
  const neckBaseY = collarTopY - 0.012;
  const neckLen = Math.max(0, doc.neck.length);
  const headHeightOffset = THREE.MathUtils.clamp(ext.headHeightOffset, -0.28, 0.16);
  const neckTopY = Math.max(chestY + 0.02, neckBaseY + neckLen + headHeightOffset);
  const neckBoneY = Math.max(chestY + 0.015, Math.min(neckBaseY, neckTopY));
  const baseSkullEmbed =
    neckLen > 0.001
      ? Math.min(0.036, doc.head.startRadius * 0.25, Math.max(0.012, neckLen * 0.38))
      : Math.min(0.036, doc.head.startRadius * 0.25);
  const shortNeckEmbedBoost =
    neckLen < 0.05 ? (1 - neckLen / 0.05) * Math.min(0.026, doc.torso.endRadius * 0.24) : 0;
  const headSkullEmbed = baseSkullEmbed + shortNeckEmbedBoost;
  const headBotY = neckTopY - headSkullEmbed + doc.head.startRadius;
  const headTopY = headBotY + doc.head.length * 0.65;
  const headCenterY = (headBotY + headTopY) * 0.5;

  const hipX = doc.legStanceWidth;
  const shoulderX = doc.shoulderWidth;
  const spreadRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(doc.armSpreadDeg, -35, 72));
  const cosSpread = Math.cos(spreadRad);
  const sinSpread = Math.sin(spreadRad);
  const isBirdWingArm = doc.handStyle === 'birdWing';
  const upperSinFactor = isBirdWingArm ? 0.32 : 1.0;
  const lowerSinFactor = isBirdWingArm ? 1.15 : 1.0;

  const lShoulderPos = new THREE.Vector3(shoulderX, shoulderY, 0);
  const lElbowPos = new THREE.Vector3(
    shoulderX + doc.upperArm.length * cosSpread,
    shoulderY - doc.upperArm.length * sinSpread * upperSinFactor,
    isBirdWingArm ? 0.01 : 0
  );
  const lWristPos = new THREE.Vector3(
    lElbowPos.x + doc.lowerArm.length * cosSpread,
    lElbowPos.y - doc.lowerArm.length * sinSpread * lowerSinFactor,
    0.02
  );

  const rShoulderPos = new THREE.Vector3(-shoulderX, shoulderY, 0);
  const rElbowPos = new THREE.Vector3(
    -shoulderX - doc.upperArm.length * cosSpread,
    shoulderY - doc.upperArm.length * sinSpread * upperSinFactor,
    isBirdWingArm ? 0.01 : 0
  );
  const rWristPos = new THREE.Vector3(
    rElbowPos.x - doc.lowerArm.length * cosSpread,
    rElbowPos.y - doc.lowerArm.length * sinSpread * lowerSinFactor,
    0.02
  );

  const lHipPos = new THREE.Vector3(hipX, hipY, 0);
  const lKneePos = new THREE.Vector3(hipX, kneeY, 0.015);
  const lAnklePos = new THREE.Vector3(hipX, ankleY, 0);

  const rHipPos = new THREE.Vector3(-hipX, hipY, 0);
  const rKneePos = new THREE.Vector3(-hipX, kneeY, 0.015);
  const rAnklePos = new THREE.Vector3(-hipX, ankleY, 0);

  const hipsCenterPos = new THREE.Vector3(0, hipY, 0);
  const spinePos = new THREE.Vector3(0, spineBaseY, 0);
  const chestPos = new THREE.Vector3(0, chestY, 0);
  const neckPos = new THREE.Vector3(0, neckBoneY, 0);
  const headPos = new THREE.Vector3(0, headCenterY, doc.headForwardTilt);

  // 2. Construct THREE.Bone hierarchy matching ProceduralRigController names
  const bones: THREE.Bone[] = [];
  const bonesByName: Record<string, THREE.Bone> = {};
  const addBone = (
    name: string,
    parent: THREE.Bone | null,
    worldPos: THREE.Vector3,
    parentWorldPos: THREE.Vector3 | null
  ): { bone: THREE.Bone; index: number } => {
    const bone = new THREE.Bone();
    bone.name = name;
    if (parent && parentWorldPos) {
      bone.position.copy(worldPos).sub(parentWorldPos);
      parent.add(bone);
    } else {
      bone.position.copy(worldPos);
      root.add(bone);
    }
    const index = bones.length;
    bones.push(bone);
    bonesByName[name] = bone;
    return { bone, index };
  };

  const hipsB = addBone('Hips', null, hipsCenterPos, null);
  const spineB = addBone('Spine', hipsB.bone, spinePos, hipsCenterPos);
  const chestB = addBone('Chest', spineB.bone, chestPos, spinePos);
  const neckB = addBone('Neck', chestB.bone, neckPos, chestPos);
  const headB = addBone('Head', neckB.bone, headPos, neckPos);

  const lUpperArmB = addBone('LeftUpperArm', chestB.bone, lShoulderPos, chestPos);
  const lLowerArmB = addBone('LeftLowerArm', lUpperArmB.bone, lElbowPos, lShoulderPos);
  const lHandB = addBone('LeftHand', lLowerArmB.bone, lWristPos, lElbowPos);

  const rUpperArmB = addBone('RightUpperArm', chestB.bone, rShoulderPos, chestPos);
  const rLowerArmB = addBone('RightLowerArm', rUpperArmB.bone, rElbowPos, rShoulderPos);
  const rHandB = addBone('RightHand', rLowerArmB.bone, rWristPos, rElbowPos);

  const lUpperLegB = addBone('LeftUpperLeg', hipsB.bone, lHipPos, hipsCenterPos);
  const lLowerLegB = addBone('LeftLowerLeg', lUpperLegB.bone, lKneePos, lHipPos);
  const lFootB = addBone('LeftFoot', lLowerLegB.bone, lAnklePos, lKneePos);

  const rUpperLegB = addBone('RightUpperLeg', hipsB.bone, rHipPos, hipsCenterPos);
  const rLowerLegB = addBone('RightLowerLeg', rUpperLegB.bone, rKneePos, rHipPos);
  const rFootB = addBone('RightFoot', rLowerLegB.bone, rAnklePos, rKneePos);

  // Optional Tail bones & curved spline points (synchronized across skeleton, fur flow & SDF geometry)
  let tailBones: { index: number; pos: THREE.Vector3 }[] = [];
  let tailSplinePts: THREE.Vector3[] | null = null;
  const tailCurlVal = THREE.MathUtils.clamp(doc.tailCurl ?? 0.35, -0.6, 1.4);
  const tailSCurveVal = THREE.MathUtils.clamp(
    doc.tailSCurve ?? (doc.tailStyle === 'squirrelPlume' ? 0.92 : 0.45),
    -0.4,
    1.5
  );
  const tailTipCurlVal = THREE.MathUtils.clamp(
    doc.tailTipCurl ?? (doc.tailStyle === 'squirrelPlume' ? 0.95 : 0.55),
    -0.4,
    1.6
  );
  const tailPitchRad = THREE.MathUtils.degToRad(
    THREE.MathUtils.clamp(doc.tailPitchDeg ?? 0, -60, 60)
  );
  const pivotTailPt = (pt: THREE.Vector3, anchor: THREE.Vector3): THREE.Vector3 => {
    if (Math.abs(tailPitchRad) < 1e-5) return pt;
    const dy = pt.y - anchor.y;
    const dz = pt.z - anchor.z;
    const c = Math.cos(tailPitchRad);
    const s = Math.sin(tailPitchRad);
    return new THREE.Vector3(
      pt.x,
      Math.max(0.05, anchor.y + dy * c - dz * s),
      anchor.z + dy * s + dz * c
    );
  };
  if (doc.tailStyle !== 'none') {
    const tBase = new THREE.Vector3(0, hipY + 0.04, -doc.hips.endRadius * 0.78);
    const tLen = Math.max(0.18, doc.tailProfile.length);
    const tSeg = tLen / 3;
    let tMid1: THREE.Vector3;
    let tMid2: THREE.Vector3;
    let tTip: THREE.Vector3;

    if (doc.tailStyle === 'squirrelPlume') {
      const len = Math.max(0.22, tLen);
      const upFactor = THREE.MathUtils.clamp((tailCurlVal + 0.18) / 1.13, -0.48, 1.25);
      const upSign = upFactor >= 0 ? 1 : -1;
      const safeBackZ = Math.min(
        tBase.z - 0.02,
        -Math.max(doc.hips.endRadius, doc.belly.midRadius * 0.82)
      );
      const cp0 = tBase.clone();
      const cp1 = new THREE.Vector3(
        0,
        Math.max(
          0.06,
          tBase.y +
            len *
              (0.02 * upFactor -
                0.04 * Math.max(0, tailSCurveVal) * Math.max(0, upFactor))
        ),
        tBase.z - len * (0.26 + 0.06 * Math.max(-0.3, tailSCurveVal))
      );
      const cp2 = new THREE.Vector3(
        0,
        Math.max(0.08, tBase.y + len * 0.28 * upFactor + 0.02),
        tBase.z - len * (0.36 + 0.08 * Math.max(-0.3, tailSCurveVal))
      );
      const waistRawZ = tBase.z - len * 0.32 + tailSCurveVal * 0.16 * len;
      const cp3 = new THREE.Vector3(
        0,
        Math.max(0.1, tBase.y + len * 0.6 * upFactor + 0.03),
        Math.min(safeBackZ - doc.tailProfile.midRadius * 0.58, waistRawZ)
      );
      const cp4 = new THREE.Vector3(
        0,
        Math.max(0.12, tBase.y + len * 0.92 * upFactor + 0.03),
        tBase.z -
          len *
            (0.24 +
              0.17 * Math.max(-0.2, tailTipCurlVal) +
              0.05 * Math.max(0, tailSCurveVal))
      );
      const cp5 = new THREE.Vector3(
        0,
        Math.max(0.06, cp4.y - len * (0.2 * tailTipCurlVal) * upSign),
        cp4.z - len * (0.06 + 0.13 * Math.max(-0.2, tailTipCurlVal))
      );
      const curve = new THREE.CatmullRomCurve3(
        [cp0, cp1, cp2, cp3, cp4, cp5],
        false,
        'centripetal',
        0.5
      );
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 7; i++) {
        pts.push(curve.getPoint(i / 7));
      }
      tailSplinePts = pts;
      tMid1 = pts[2].clone();
      tMid2 = pts[5].clone();
      tTip = pts[7].clone();
    } else if (doc.tailStyle === 'catTail') {
      const upF = tailCurlVal;
      const sOff = tailSCurveVal - 0.45;
      const tipOff = tailTipCurlVal - 0.55;
      const cp0 = tBase.clone();
      const cp1 = new THREE.Vector3(
        0,
        Math.max(0.06, tBase.y + tLen * (-0.06 + upF * 0.12 - sOff * 0.08)),
        tBase.z - tLen * 0.28
      );
      const cp2 = new THREE.Vector3(
        0,
        Math.max(0.08, tBase.y + tLen * (0.06 + upF * 0.44)),
        tBase.z - tLen * (0.54 - sOff * 0.1)
      );
      const cp3 = new THREE.Vector3(
        0,
        Math.max(0.1, tBase.y + tLen * (0.18 + upF * 0.85)),
        tBase.z - tLen * (0.58 - sOff * 0.18)
      );
      const cp4 = new THREE.Vector3(
        0,
        Math.max(0.08, tBase.y + tLen * (0.22 + upF * 0.94 - tipOff * 0.16)),
        tBase.z - tLen * (0.45 + tipOff * 0.12)
      );
      const curve = new THREE.CatmullRomCurve3(
        [cp0, cp1, cp2, cp3, cp4],
        false,
        'centripetal',
        0.5
      );
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 5; i++) {
        pts.push(curve.getPoint(i / 5));
      }
      tailSplinePts = pts;
      tMid1 = pts[2].clone();
      tMid2 = pts[4].clone();
      tTip = pts[5].clone();
    } else if (doc.tailStyle === 'dogTail') {
      const upF = tailCurlVal;
      const sOff = tailSCurveVal - 0.45;
      const tipOff = tailTipCurlVal - 0.55;
      const cp0 = tBase.clone();
      const cp1 = new THREE.Vector3(
        0,
        Math.max(0.06, tBase.y + tLen * (-0.03 + upF * 0.22)),
        tBase.z - tLen * 0.3
      );
      const cp2 = new THREE.Vector3(
        0,
        Math.max(0.08, tBase.y + tLen * (0.06 + upF * 0.56 + sOff * 0.08)),
        tBase.z - tLen * (0.55 - sOff * 0.12)
      );
      const cp3 = new THREE.Vector3(
        0,
        Math.max(0.08, tBase.y + tLen * (0.1 + upF * 0.84 - tipOff * 0.14)),
        tBase.z - tLen * (0.44 - tipOff * 0.18)
      );
      const curve = new THREE.CatmullRomCurve3(
        [cp0, cp1, cp2, cp3],
        false,
        'centripetal',
        0.5
      );
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 4; i++) {
        pts.push(curve.getPoint(i / 4));
      }
      tailSplinePts = pts;
      tMid1 = pts[1].clone();
      tMid2 = pts[3].clone();
      tTip = pts[4].clone();
    } else if (doc.tailStyle === 'geckoTail') {
      // Smooth coiled gecko spiral: exits rump backward (-Z), sweeps up the outside, and coils inward with clear back separation
      const bodyBackZ = -Math.max(
        doc.hips.midRadius * (doc.hips.squashZ ?? 1.06),
        doc.belly.midRadius * (doc.belly.squashZ ?? 1.12),
        doc.torso.startRadius * (doc.torso.squashZ ?? 0.94)
      );
      const maxCoilR = Math.max(0.16, (neckBaseY - hipY) * 0.36) * (tLen / 0.72);
      const coilCenterY = Math.max(
        tBase.y + maxCoilR * 0.72,
        tBase.y + maxCoilR * 0.88 + (tailCurlVal - 1.0) * 0.1
      );
      const coilZ = Math.min(tBase.z - maxCoilR * 0.95, bodyBackZ - maxCoilR * 0.85 - 0.035);
      const startAngle = -Math.PI * 0.34;
      const totalSweep =
        Math.PI *
        Math.max(
          0.95,
          2.0 + Math.max(-0.4, tailCurlVal) * 1.15 + (tailTipCurlVal - 0.55) * 0.6
        );
      const steps = 15;
      const coilEntry = new THREE.Vector3(
        0,
        coilCenterY + Math.sin(startAngle) * maxCoilR,
        coilZ + Math.cos(startAngle) * maxCoilR
      );
      const stemMid = new THREE.Vector3(
        0,
        (tBase.y + coilEntry.y) * 0.5 - 0.012,
        (tBase.z + coilEntry.z) * 0.5
      );
      const pts: THREE.Vector3[] = [tBase.clone(), stemMid];
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        // Sweep negative angles so bottom-front (-61deg) flows backward (-Z) -> up (+Y) -> forward (+Z) -> inward coil
        const ang = startAngle - f * totalSweep;
        const rad = maxCoilR * (1 - f * 0.76);
        pts.push(
          new THREE.Vector3(0, coilCenterY + Math.sin(ang) * rad, coilZ + Math.cos(ang) * rad)
        );
      }
      tailSplinePts = pts;
      tMid1 = pts[Math.min(pts.length - 1, 4)].clone();
      tMid2 = pts[Math.min(pts.length - 1, 9)].clone();
      tTip = pts[pts.length - 1].clone();
    } else {
      const sDelta = tailSCurveVal - 0.45;
      const tipDelta = tailTipCurlVal - 0.55;
      tMid1 = new THREE.Vector3(
        0,
        Math.max(0.06, tBase.y + tSeg * (tailCurlVal * 0.25 - sDelta * 0.14)),
        tBase.z - tSeg
      );
      tMid2 = new THREE.Vector3(
        0,
        Math.max(0.06, tMid1.y + tSeg * (tailCurlVal * 0.75 + sDelta * 0.12)),
        tMid1.z - tSeg * (0.85 - sDelta * 0.16)
      );
      tTip = new THREE.Vector3(
        0,
        Math.max(0.06, tMid2.y + tSeg * (tailCurlVal * 1.15 - tipDelta * 0.38)),
        tMid2.z - tSeg * (0.75 - tipDelta * 0.24)
      );
    }

    if (Math.abs(tailPitchRad) >= 1e-5) {
      if (tailSplinePts) {
        tailSplinePts = tailSplinePts.map((pt) => pivotTailPt(pt, tBase));
      }
      tMid1 = pivotTailPt(tMid1, tBase);
      tMid2 = pivotTailPt(tMid2, tBase);
      tTip = pivotTailPt(tTip, tBase);
    }

    const tb1 = addBone('Tail_01', hipsB.bone, tBase, hipsCenterPos);
    const tb2 = addBone('Tail_02', tb1.bone, tMid1, tBase);
    const tb3 = addBone('Tail_03', tb2.bone, tMid2, tMid1);
    tailBones = [
      { index: tb1.index, pos: tBase },
      { index: tb2.index, pos: tMid1 },
      { index: tb3.index, pos: tMid2 },
      { index: tb3.index, pos: tTip },
    ];
  }

  // Optional Extra Arm Pair
  let extraArmPos: {
    lSh: THREE.Vector3;
    lEl: THREE.Vector3;
    lWr: THREE.Vector3;
    rSh: THREE.Vector3;
    rEl: THREE.Vector3;
    rWr: THREE.Vector3;
    lUpIdx: number;
    lLoIdx: number;
    rUpIdx: number;
    rLoIdx: number;
  } | null = null;
  if (doc.extraArmsEnabled) {
    const exY = shoulderY + doc.extraArmHeightOffset;
    const exLen = doc.extraArmProfile.length * 0.5;
    const exSpread = spreadRad + 0.22;
    const cE = Math.cos(exSpread);
    const sE = Math.sin(exSpread);
    const lSh = new THREE.Vector3(shoulderX * 0.88, exY, 0.02);
    const lEl = new THREE.Vector3(lSh.x + exLen * cE, exY - exLen * sE, 0.06);
    const lWr = new THREE.Vector3(lEl.x + exLen * cE, lEl.y - exLen * sE * 0.85, 0.14);
    const rSh = new THREE.Vector3(-shoulderX * 0.88, exY, 0.02);
    const rEl = new THREE.Vector3(rSh.x - exLen * cE, exY - exLen * sE, 0.06);
    const rWr = new THREE.Vector3(rEl.x - exLen * cE, rEl.y - exLen * sE * 0.85, 0.14);
    const exLU = addBone('ExtraLeftUpperArm', spineB.bone, lSh, spinePos);
    const exLL = addBone('ExtraLeftLowerArm', exLU.bone, lEl, lSh);
    const exRU = addBone('ExtraRightUpperArm', spineB.bone, rSh, spinePos);
    const exRL = addBone('ExtraRightLowerArm', exRU.bone, rEl, rSh);
    extraArmPos = {
      lSh,
      lEl,
      lWr,
      rSh,
      rEl,
      rWr,
      lUpIdx: exLU.index,
      lLoIdx: exLL.index,
      rUpIdx: exRU.index,
      rLoIdx: exRL.index,
    };
  }

  // Optional Extra Leg Pair
  let extraLegPos: {
    lHip: THREE.Vector3;
    lKn: THREE.Vector3;
    lAnk: THREE.Vector3;
    rHip: THREE.Vector3;
    rKn: THREE.Vector3;
    rAnk: THREE.Vector3;
    lUpIdx: number;
    lLoIdx: number;
    rUpIdx: number;
    rLoIdx: number;
  } | null = null;
  if (doc.extraLegsEnabled) {
    const rearZ = -doc.extraLegRearOffset;
    const exHipY = hipY * 0.96;
    const exKneeY = (exHipY + ankleY) * 0.5;
    const exX = hipX * 1.15;
    const lHip = new THREE.Vector3(exX, exHipY, rearZ);
    const lKn = new THREE.Vector3(exX * 1.08, exKneeY, rearZ - 0.04);
    const lAnk = new THREE.Vector3(exX * 1.08, ankleY, rearZ - 0.02);
    const rHip = new THREE.Vector3(-exX, exHipY, rearZ);
    const rKn = new THREE.Vector3(-exX * 1.08, exKneeY, rearZ - 0.04);
    const rAnk = new THREE.Vector3(-exX * 1.08, ankleY, rearZ - 0.02);
    const exLU = addBone('ExtraLeftUpperLeg', hipsB.bone, lHip, hipsCenterPos);
    const exLL = addBone('ExtraLeftLowerLeg', exLU.bone, lKn, lHip);
    const exRU = addBone('ExtraRightUpperLeg', hipsB.bone, rHip, hipsCenterPos);
    const exRL = addBone('ExtraRightLowerLeg', exRU.bone, rKn, rHip);
    extraLegPos = {
      lHip,
      lKn,
      lAnk,
      rHip,
      rKn,
      rAnk,
      lUpIdx: exLU.index,
      lLoIdx: exLL.index,
      rUpIdx: exRU.index,
      rLoIdx: exRL.index,
    };
  }

  // 3. Build SDF Primitive List
  const prims: SdfPrimitive[] = [];
  const tipCol = hexToRgbTuple(doc.extremityTipColor);

  // Hips / Pelvis
  prims.push({
    kind: 'capsule',
    a: [0, hipY - doc.hips.length * 0.15, 0],
    b: [0, spineBaseY + doc.hips.length * 0.35, 0],
    oval: [doc.hips.squashX ?? 1.15, doc.hips.squashZ ?? 0.92],
    startRadius: doc.hips.startRadius,
    midRadius: doc.hips.midRadius,
    endRadius: doc.hips.endRadius,
    curvature: doc.hips.curvature,
    blendScale: 1.02,
    color: hexToRgbTuple(doc.hips.color),
    boneA: hipsB.index,
    boneB: spineB.index,
    boneLerp: 0.45,
    partKey: 'hips',
  });

  // Belly / Lower Torso
  prims.push({
    kind: 'capsule',
    a: [0, spineBaseY, 0],
    b: [0, chestY + 0.035, 0],
    oval: [doc.belly.squashX ?? 1.12, doc.belly.squashZ ?? 0.92],
    startRadius: doc.belly.startRadius,
    midRadius: doc.belly.midRadius,
    endRadius: doc.belly.endRadius,
    curvature: doc.belly.curvature,
    blendScale: 1.05,
    color: hexToRgbTuple(doc.belly.color),
    boneA: spineB.index,
    boneB: chestB.index,
    boneLerp: 0.55,
    partKey: 'belly',
  });

  // Chest / Upper Torso
  prims.push({
    kind: 'capsule',
    a: [0, chestY, 0],
    b: [0, torsoSpineTopY, 0],
    oval: [doc.torso.squashX ?? 1.24, doc.torso.squashZ ?? 0.86],
    startRadius: doc.torso.startRadius,
    midRadius: doc.torso.midRadius,
    endRadius: doc.torso.endRadius,
    curvature: doc.torso.curvature,
    blendScale: 0.95,
    color: hexToRgbTuple(doc.torso.color),
    boneA: chestB.index,
    boneB: neckB.index,
    boneLerp: 0.22,
    partKey: 'torso',
  });

  // Shoulder bridge connecting upper chest smoothly out to both shoulder pivots (prevents chest taper)
  if (doc.shoulderWidth > 0.08) {
    const bridgeCapR = Math.max(doc.upperArm.startRadius * 1.04, shoulderBridgeR * 0.72);
    const bridgeMidR = Math.max(shoulderBridgeR, doc.upperArm.startRadius * 1.02);
    prims.push({
      kind: 'capsule',
      a: [-shoulderX * 0.9, shoulderY - 0.006, 0],
      b: [shoulderX * 0.9, shoulderY - 0.006, 0],
      startRadius: bridgeCapR,
      midRadius: bridgeMidR,
      endRadius: bridgeCapR,
      curvature: 0.06,
      blendScale: 0.76,
      color: hexToRgbTuple(doc.torso.color),
      boneA: chestB.index,
      partKey: 'torso',
    });
    if (
      shoulderHeightOffset > 0.01 &&
      shoulderY - bridgeMidR > torsoSpineTopY + doc.torso.endRadius * 0.55
    ) {
      prims.push({
        kind: 'capsule',
        a: [0, torsoSpineTopY, 0],
        b: [0, shoulderY - 0.006, 0],
        oval: [doc.torso.squashX ?? 1.24, doc.torso.squashZ ?? 0.86],
        startRadius: doc.torso.endRadius * 0.95,
        midRadius: (doc.torso.endRadius + bridgeMidR) * 0.5,
        endRadius: bridgeMidR * 0.96,
        curvature: 0.04,
        blendScale: 0.78,
        color: hexToRgbTuple(doc.torso.color),
        boneA: chestB.index,
        partKey: 'torso',
      });
    }
  }

  // Subtle anatomical Belly Puff (color & mask applied cleanly post-MC via analytical shaped patch)
  const bellyPatchWidthScale = THREE.MathUtils.clamp(doc.bellyPatchWidth ?? 1.0, 0.45, 1.65);
  if (doc.bellyPatchEnabled) {
    const isBirdBelly = doc.handStyle === 'birdWing' || ext.beakStyle !== 'none';
    const bellyPatchZ =
      Math.max(doc.belly.midRadius, doc.torso.midRadius) *
      (doc.belly.squashZ ?? 0.9) *
      (isBirdBelly ? 0.56 : 0.54);
    prims.push({
      kind: 'ellipsoid',
      a: [0, (spineBaseY + chestY) * (isBirdBelly ? 0.51 : 0.52), bellyPatchZ],
      b: [
        doc.belly.midRadius * (isBirdBelly ? 0.92 : 0.78) * bellyPatchWidthScale,
        (chestY - spineBaseY + doc.torso.length * (isBirdBelly ? 0.62 : 0.5)) * (isBirdBelly ? 0.56 : 0.52),
        doc.belly.midRadius * (isBirdBelly ? 0.62 : 0.52),
      ],
      startRadius: 0.1,
      midRadius: 0.1,
      endRadius: 0.1,
      curvature: 0,
      blendScale: isBirdBelly ? 0.44 : 0.5,
      color: hexToRgbTuple(doc.belly.color),
      boneA: spineB.index,
      boneB: chestB.index,
      boneLerp: 0.5,
      partKey: 'belly',
    });
  }

  // Rear bridge when extra legs enabled
  if (extraLegPos) {
    prims.push({
      kind: 'capsule',
      a: [0, hipY + 0.02, 0],
      b: [0, hipY + 0.02, -doc.extraLegRearOffset],
      oval: [1.1, 0.95],
      startRadius: doc.hips.midRadius * 0.92,
      midRadius: doc.hips.midRadius * 0.98,
      endRadius: doc.hips.endRadius * 0.9,
      curvature: 0.15,
      blendScale: 0.95,
      color: hexToRgbTuple(doc.hips.color),
      boneA: hipsB.index,
      partKey: 'extraLeg',
    });
  }

  // Neck (dedicated vertical span between collarbone & skull base; omitted when zero-length or tucked into chest)
  const effectiveNeckSpan = neckTopY - neckBaseY;
  const neckMinR = Math.min(doc.neck.startRadius, doc.neck.midRadius, doc.neck.endRadius);
  const neckBlendScale = THREE.MathUtils.clamp(neckMinR / 0.095, 0.22, 0.48);
  const neckRootAnchorY = Math.min(neckBaseY, neckTopY) - Math.min(0.028, doc.neck.startRadius * 0.45);
  const neckHeadAnchorY = neckTopY + Math.min(0.026, doc.head.startRadius * 0.2);
  const neckTopZ = doc.headForwardTilt * 0.85 - Math.min(0.026, doc.head.startRadius * 0.18);
  if (effectiveNeckSpan > 0.004) {
    prims.push({
      kind: 'capsule',
      a: [0, neckRootAnchorY, 0],
      b: [0, neckHeadAnchorY, neckTopZ],
      oval: [doc.neck.squashX ?? 1.0, doc.neck.squashZ ?? 1.0],
      startRadius: doc.neck.startRadius,
      midRadius: doc.neck.midRadius,
      endRadius: doc.neck.endRadius,
      curvature: doc.neck.curvature,
      blendScale: neckBlendScale,
      color: hexToRgbTuple(doc.neck.color),
      boneA: neckB.index,
      boneB: headB.index,
      boneLerp: 0.55,
      partKey: 'neck',
    });
  }

  // Head (Main Skull + Crown/Brow Segment + Jaw/Chin Segment)
  const headPrimStartIdx = prims.length;
  prims.push({
    kind: 'capsule',
    a: [0, headBotY, doc.headForwardTilt],
    b: [0, headTopY, doc.headForwardTilt * 0.9],
    oval: [doc.head.squashX ?? 1.0, doc.head.squashZ ?? 1.04],
    startRadius: doc.head.startRadius,
    midRadius: doc.head.midRadius,
    endRadius: doc.head.endRadius,
    curvature: doc.head.curvature,
    blendScale: 0.85,
    color: hexToRgbTuple(doc.head.color),
    boneA: headB.index,
    partKey: 'head',
  });

  // Head Segment 2: Upper Crown / Forehead / Brow Dome
  const crownProf = ext.headCrown;
  const crownStartY = headTopY - 0.01 + crownProf.offsetY;
  const crownEndY = crownStartY + crownProf.length;
  prims.push({
    kind: 'capsule',
    a: [0, crownStartY, doc.headForwardTilt * 0.9 + crownProf.offsetZ],
    b: [0, crownEndY, doc.headForwardTilt * 0.85 + crownProf.offsetZ],
    oval: [crownProf.squashX ?? 1.0, crownProf.squashZ ?? 1.02],
    startRadius: crownProf.startRadius,
    midRadius: crownProf.midRadius,
    endRadius: crownProf.endRadius,
    curvature: crownProf.curvature,
    blendScale: crownProf.blendScale,
    color: hexToRgbTuple(crownProf.color || doc.head.color),
    boneA: headB.index,
    partKey: 'headCrown',
  });

  // Head Segment 3: Lower Jaw / Chin / Jowl Sculpt
  const jawProf = ext.headJaw;
  const jawStartY = headBotY + jawProf.offsetY;
  const jawEndY = jawStartY - jawProf.length * 0.68;
  const jawStartZ = doc.headForwardTilt + jawProf.offsetZ;
  const jawEndZ = jawStartZ + jawProf.length * 0.48;
  prims.push({
    kind: 'capsule',
    a: [0, jawStartY, jawStartZ],
    b: [0, jawEndY, jawEndZ],
    oval: [jawProf.squashX ?? 0.94, jawProf.squashZ ?? 0.96],
    startRadius: jawProf.startRadius,
    midRadius: jawProf.midRadius,
    endRadius: jawProf.endRadius,
    curvature: jawProf.curvature,
    blendScale: jawProf.blendScale,
    color: hexToRgbTuple(jawProf.color || doc.head.color),
    boneA: headB.index,
    partKey: 'headJaw',
  });

  // Head Segment 4: Paired Organic Cheek Puffs on lower half of head (unseen at cheekPuff=0)
  if (ext.cheekPuff > 0.005) {
    const puffT = THREE.MathUtils.clamp(ext.cheekPuff, 0, 1.5);
    const headRx = Math.max(0.06, doc.head.midRadius * (doc.head.squashX ?? 1.0));
    const headRz = Math.max(0.06, doc.head.midRadius * (doc.head.squashZ ?? 1.04));
    const lowerHeadBaseY = headBotY + (headCenterY - headBotY) * 0.42;
    const cheekY = lowerHeadBaseY + ext.cheekPosY;
    const insetScale = THREE.MathUtils.lerp(0.54, 0.72, Math.min(1.0, puffT));
    const cheekX = headRx * insetScale + ext.cheekPosX;
    const depthFalloff = Math.min(0.28, Math.abs(ext.cheekPosX) * 1.4);
    const cheekZ =
      doc.headForwardTilt +
      headRz * (THREE.MathUtils.lerp(0.46, 0.66, Math.min(1.0, puffT)) - depthFalloff) +
      ext.cheekPosZ;
    const cheekRx = headRx * THREE.MathUtils.lerp(0.18, 0.50, puffT);
    const cheekRy = headRx * THREE.MathUtils.lerp(0.16, 0.42, puffT);
    const cheekRz = headRx * THREE.MathUtils.lerp(0.16, 0.44, puffT);
    const cheekCol = hexToRgbTuple(doc.head.color);
    ([-1, 1] as const).forEach((side) => {
      const qCheek = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0.14, side * 0.34, side * -0.18)
      );
      prims.push({
        kind: 'ellipsoid',
        a: [side * cheekX, cheekY, cheekZ],
        b: [cheekRx, cheekRy, cheekRz],
        quat: [qCheek.x, qCheek.y, qCheek.z, qCheek.w],
        startRadius: cheekRy,
        midRadius: cheekRy,
        endRadius: cheekRy,
        curvature: 0,
        blendScale: 0.46,
        color: cheekCol,
        boneA: headB.index,
        partKey: 'headJaw',
      });
    });
  }

  // 5-Segment Sculpted Muzzle geometry & anchors (referenced for head & brow bridge)
  const muzzleCfg = ext.muzzle;
  const hasMuzzle = muzzleCfg.preset !== 'none' && muzzleCfg.length > 0.012;
  const muzzleStartPt = new THREE.Vector3(
    0,
    headCenterY - doc.head.midRadius * 0.16 + muzzleCfg.yOffset,
    doc.headForwardTilt + doc.head.midRadius * (doc.head.squashZ ?? 1) * 0.54
  );
  const muzzleTiltRad = THREE.MathUtils.degToRad(muzzleCfg.tiltDeg);
  const muzzleDir = new THREE.Vector3(0, -Math.sin(muzzleTiltRad), Math.cos(muzzleTiltRad)).normalize();
  const muzzleEndPt = muzzleStartPt.clone().addScaledVector(muzzleDir, hasMuzzle ? muzzleCfg.length : 0);
  const muzzlePts: THREE.Vector3[] = [];

  // Sculpted Brow Ridges are built after Marching Cubes as high-resolution,
  // eye-contour-following, skull-conformed meshes per eye slot (zero voxel blobs).

  const headSdfPrims = prims.slice(headPrimStartIdx);

  if (hasMuzzle) {
    const mCol = hexToRgbTuple(muzzleCfg.color);
    const segs = muzzleCfg.segments;
    for (let i = 0; i < 5; i++) {
      muzzlePts.push(muzzleStartPt.clone().addScaledVector(muzzleDir, muzzleCfg.length * (i / 4)));
    }
    for (let i = 0; i < 4; i++) {
      const sA = segs[i];
      const sB = segs[i + 1];
      const avgOvalX = ((sA.rx / Math.max(0.01, sA.ry)) + (sB.rx / Math.max(0.01, sB.ry))) * 0.5;
      prims.push({
        kind: 'capsule',
        a: tupleVec(muzzlePts[i]),
        b: tupleVec(muzzlePts[i + 1]),
        oval: [THREE.MathUtils.clamp(avgOvalX, 0.45, 2.2), 1.0],
        startRadius: sA.ry,
        midRadius: (sA.ry + sB.ry) * 0.5,
        endRadius: sB.ry,
        curvature: 0.08,
        blendScale: 0.44,
        color: mCol,
        boneA: headB.index,
        partKey: 'muzzle',
        seamZone: 100 + i,
      });
    }

    // Split cheek puffs (bunny / squirrel / cat dual oval sphere lobes + center cleft)
    if (muzzleCfg.splitCleft > 0.05) {
      const endSeg = segs[4];
      const padCenter = muzzlePts[3].clone().lerp(muzzlePts[4], 0.62);
      const cleftFrac = THREE.MathUtils.clamp(muzzleCfg.splitCleft, 0, 1);
      const sepX = endSeg.rx * (0.44 + cleftFrac * 0.34);
      const lobeRx = endSeg.rx * (0.58 + cleftFrac * 0.14);
      const lobeRy = endSeg.ry * (0.82 + cleftFrac * 0.16);
      const lobeRz = Math.max(0.028, muzzleCfg.length * 0.42);
      ([-1, 1] as const).forEach((side) => {
        prims.push({
          kind: 'ellipsoid',
          a: [padCenter.x + side * sepX, padCenter.y - 0.006, padCenter.z + 0.004],
          b: [lobeRx, lobeRy, lobeRz],
          startRadius: lobeRy,
          midRadius: lobeRy,
          endRadius: lobeRy,
          curvature: 0,
          blendScale: 0.28,
          color: mCol,
          boneA: headB.index,
          partKey: 'muzzle',
          seamZone: 103,
        });
      });

      // Subtle center vertical groove between the two oval pads
      if (cleftFrac > 0.22) {
        prims.push({
          kind: 'capsule',
          op: 'sub',
          a: [0, padCenter.y - lobeRy * 0.9, padCenter.z + lobeRz * 0.85],
          b: [0, padCenter.y + lobeRy * 0.35, padCenter.z + lobeRz * 0.92],
          startRadius: 0.0065 * cleftFrac,
          midRadius: 0.008 * cleftFrac,
          endRadius: 0.004 * cleftFrac,
          curvature: 0,
          blendScale: 0.14,
          color: mCol,
          boneA: headB.index,
        });
      }
    }
  }

  // Arms helper
  const addArmChain = (
    sideSign: 1 | -1,
    sh: THREE.Vector3,
    el: THREE.Vector3,
    wr: THREE.Vector3,
    upIdx: number,
    loIdx: number,
    handIdx: number,
    upProf = doc.upperArm,
    loProf = doc.lowerArm,
    includeHand = true,
    isExtra = false
  ) => {
    const upPartKey: CharacterBodyPartKey = isExtra ? 'extraArm' : 'upperArm';
    const loPartKey: CharacterBodyPartKey = isExtra ? 'extraArm' : 'lowerArm';
    const handPartKey: CharacterBodyPartKey | undefined = isExtra ? 'extraArm' : undefined;
    const handSeamZone = isExtra ? undefined : 15;
    const armGroup = isExtra ? (sideSign === 1 ? 3 : 4) : (sideSign === 1 ? 1 : 2);

    if (doc.handStyle === 'birdWing' && includeHand) {
      // Full, wide-span airfoil wing body replacing tubular arm + hand
      const upCol = hexToRgbTuple(upProf.color);
      const loCol = hexToRgbTuple(loProf.color);
      const wingTipCol = hexToRgbTuple(ext.wingTipColor || loProf.color);
      const hs = doc.handScale;
      const wingOutDir = new THREE.Vector3().subVectors(wr, el).normalize();
      const wingTipPt = wr.clone().addScaledVector(wingOutDir, 0.088 * hs);

      // 1. Upper wing leading-edge spar (flattened front-to-back airfoil)
      prims.push({
        kind: 'capsule',
        a: tupleVec(sh),
        b: tupleVec(el),
        oval: [1.15, 0.44],
        startRadius: upProf.startRadius * 1.05,
        midRadius: upProf.midRadius * 1.12,
        endRadius: upProf.endRadius * 1.12,
        curvature: 0.18,
        blendScale: 0.74,
        color: upCol,
        boneA: upIdx,
        boneB: loIdx,
        boneLerp: 0.55,
        partKey: upPartKey,
      });

      // 2. Outer wing leading-edge spar extending to primary tip
      prims.push({
        kind: 'capsule',
        a: tupleVec(el),
        b: tupleVec(wingTipPt),
        oval: [1.18, 0.38],
        startRadius: loProf.startRadius * 1.1,
        midRadius: loProf.midRadius * 1.06,
        endRadius: Math.max(0.024, loProf.endRadius * 0.72),
        curvature: 0.14,
        blendScale: 0.58,
        color: loCol,
        boneA: loIdx,
        boneB: handIdx,
        boneLerp: 0.45,
        partKey: loPartKey,
      });

      // 3. Deep wing-chord web below inner & mid wing so the wing is broad and full (never a thin arm)
      const chordSh = sh.clone().add(new THREE.Vector3(sideSign * 0.015, -0.052 * hs, -0.004));
      const chordEl = el.clone().add(new THREE.Vector3(0, -0.082 * hs, -0.005));
      const chordWr = wr.clone().add(new THREE.Vector3(-sideSign * 0.015, -0.068 * hs, -0.004));
      prims.push(
        {
          kind: 'capsule',
          a: tupleVec(chordSh),
          b: tupleVec(chordEl),
          oval: [1.15, 0.36],
          startRadius: upProf.startRadius * 0.92,
          midRadius: upProf.midRadius * 1.08,
          endRadius: upProf.endRadius * 1.05,
          curvature: 0.22,
          blendScale: 0.68,
          color: upCol,
          boneA: upIdx,
          boneB: loIdx,
          boneLerp: 0.5,
          partKey: upPartKey,
        },
        {
          kind: 'capsule',
          a: tupleVec(chordEl),
          b: tupleVec(chordWr),
          oval: [1.15, 0.34],
          startRadius: loProf.startRadius * 1.02,
          midRadius: loProf.midRadius * 0.98,
          endRadius: loProf.endRadius * 0.84,
          curvature: 0.18,
          blendScale: 0.56,
          color: loCol,
          boneA: loIdx,
          boneB: handIdx,
          boneLerp: 0.45,
          partKey: loPartKey,
        }
      );

      // 4. Sculpted SDF Flight Feathers fanning along the outer and lower trailing edge
      const featherCount = 5;
      for (let f = 0; f < featherCount; f++) {
        const frac = f / (featherCount - 1); // 0 = longest outer primary, 1 = inner secondary
        const rootBase = new THREE.Vector3().lerpVectors(wr, el, frac * 0.82);
        rootBase.y -= (0.014 + frac * 0.048) * hs;
        const angleDown = THREE.MathUtils.lerp(0.04, 0.78, frac);
        const fDir = new THREE.Vector3(
          sideSign * Math.cos(angleDown),
          -Math.sin(angleDown) + (1 - frac) * 0.24,
          -0.02 * frac
        ).normalize();
        const fLen = THREE.MathUtils.lerp(0.165, 0.105, frac) * hs;
        const fTip = rootBase.clone().addScaledVector(fDir, fLen);
        prims.push({
          kind: 'capsule',
          a: tupleVec(rootBase),
          b: tupleVec(fTip),
          oval: [1.22, 0.34],
          startRadius: 0.036 * hs,
          midRadius: 0.032 * hs,
          endRadius: 0.018 * hs,
          curvature: 0.16,
          blendScale: 0.28,
          color: frac < 0.45 ? wingTipCol : loCol,
          boneA: frac < 0.35 ? handIdx : frac < 0.75 ? loIdx : upIdx,
          partKey: handPartKey ?? loPartKey,
          seamZone: handSeamZone,
        });
      }
      return;
    }

    if (!isExtra) {
      const socketIn = new THREE.Vector3(sh.x * 0.86, sh.y, sh.z);
      const socketR = upProf.startRadius * 1.03;
      prims.push({
        kind: 'capsule',
        a: tupleVec(socketIn),
        b: tupleVec(sh),
        startRadius: socketR * 0.98,
        midRadius: socketR,
        endRadius: socketR,
        curvature: 0,
        blendScale: 0.54,
        color: hexToRgbTuple(upProf.color),
        boneA: chestB.index,
        boneB: upIdx,
        boneLerp: 0.55,
        partKey: upPartKey,
        seamZone: 14,
        sdfGroup: 0,
        skinGroup: 0,
        skinJointBridgeGroup: armGroup,
      });
    }

    prims.push({
      kind: 'capsule',
      a: tupleVec(sh),
      b: tupleVec(el),
      startRadius: upProf.startRadius,
      midRadius: upProf.midRadius,
      endRadius: upProf.endRadius,
      curvature: upProf.curvature,
      blendScale: 0.58,
      color: hexToRgbTuple(upProf.color),
      boneA: upIdx,
      boneB: loIdx,
      boneLerp: 0.55,
      partKey: upPartKey,
      sdfGroup: armGroup,
      skinGroup: armGroup,
      skinJointBridgeGroup: isExtra ? -1 : 0,
    });
    prims.push({
      kind: 'capsule',
      a: tupleVec(el),
      b: tupleVec(wr),
      startRadius: loProf.startRadius,
      midRadius: loProf.midRadius,
      endRadius: loProf.endRadius,
      curvature: loProf.curvature,
      blendScale: 0.66,
      color: hexToRgbTuple(loProf.color),
      boneA: loIdx,
      boneB: handIdx,
      boneLerp: 0.45,
      partKey: loPartKey,
      sdfGroup: armGroup,
      skinGroup: armGroup,
    });

    if (!includeHand) return;

    const handDir = new THREE.Vector3().subVectors(wr, el).normalize();
    const handCol = hexToRgbTuple(loProf.color);
    const hs = doc.handScale;
    const palmLen = 0.072 * hs;
    const palmEnd = wr.clone().addScaledVector(handDir, palmLen);

    if (doc.handStyle === 'nub') {
      prims.push({
        kind: 'capsule',
        a: tupleVec(wr),
        b: tupleVec(palmEnd),
        startRadius: loProf.endRadius * 1.05 * hs,
        midRadius: loProf.endRadius * 1.25 * hs,
        endRadius: loProf.endRadius * 0.9 * hs,
        curvature: 0.3,
        blendScale: 0.45,
        color: handCol,
        boneA: handIdx,
        partKey: handPartKey,
        seamZone: handSeamZone,
        sdfGroup: armGroup,
        skinGroup: armGroup,
      });
      return;
    }

    if (doc.handStyle === 'hoof') {
      const hoofEnd = wr.clone().addScaledVector(handDir, 0.08 * hs);
      prims.push({
        kind: 'capsule',
        a: tupleVec(wr),
        b: tupleVec(hoofEnd),
        oval: [1.15, 0.95],
        startRadius: loProf.endRadius * 1.02 * hs,
        midRadius: loProf.endRadius * 1.28 * hs,
        endRadius: loProf.endRadius * 1.32 * hs,
        curvature: 0.05,
        blendScale: 0.3,
        color: tipCol,
        boneA: handIdx,
        partKey: handPartKey,
        seamZone: handSeamZone,
        sdfGroup: armGroup,
        skinGroup: armGroup,
      });
      return;
    }

    if (doc.handStyle === 'paw') {
      const pawEnd = wr.clone().addScaledVector(handDir, 0.078 * hs);
      prims.push({
        kind: 'capsule',
        a: tupleVec(wr),
        b: tupleVec(pawEnd),
        oval: [1.22, 0.88],
        startRadius: loProf.endRadius * 1.05 * hs,
        midRadius: loProf.endRadius * 1.48 * hs,
        endRadius: loProf.endRadius * 1.15 * hs,
        curvature: 0.35,
        blendScale: 0.4,
        color: handCol,
        boneA: handIdx,
        partKey: handPartKey,
        seamZone: handSeamZone,
        sdfGroup: armGroup,
        skinGroup: armGroup,
      });
      for (let t = -1; t <= 1; t++) {
        const toeBase = pawEnd.clone().add(new THREE.Vector3(0, -0.01 * hs, t * 0.025 * hs));
        const toeTip = toeBase.clone().addScaledVector(handDir, 0.032 * hs);
        prims.push({
          kind: 'capsule',
          a: tupleVec(toeBase),
          b: tupleVec(toeTip),
          startRadius: 0.018 * hs,
          midRadius: 0.019 * hs,
          endRadius: 0.014 * hs,
          curvature: 0.2,
          blendScale: 0.22,
          color: handCol,
          boneA: handIdx,
          partKey: handPartKey,
          seamZone: handSeamZone,
          sdfGroup: armGroup,
          skinGroup: armGroup,
        });
      }
      return;
    }

    if (doc.handStyle === 'claw') {
      prims.push({
        kind: 'capsule',
        a: tupleVec(wr),
        b: tupleVec(palmEnd),
        oval: [1.18, 0.85],
        startRadius: loProf.endRadius * hs,
        midRadius: loProf.endRadius * 1.32 * hs,
        endRadius: loProf.endRadius * 1.1 * hs,
        curvature: 0.2,
        blendScale: 0.38,
        color: handCol,
        boneA: handIdx,
        partKey: handPartKey,
        seamZone: handSeamZone,
        sdfGroup: armGroup,
        skinGroup: armGroup,
      });
      for (let c = -1; c <= 1; c++) {
        const cBase = palmEnd.clone().add(new THREE.Vector3(0, 0, c * 0.026 * hs));
        const cMid = cBase
          .clone()
          .addScaledVector(handDir, 0.045 * hs)
          .add(new THREE.Vector3(0, -0.008 * hs, c * 0.008));
        const cTip = cMid
          .clone()
          .addScaledVector(handDir, 0.042 * hs)
          .add(new THREE.Vector3(0, -0.026 * hs, 0));
        prims.push(
          {
            kind: 'capsule',
            a: tupleVec(cBase),
            b: tupleVec(cMid),
            startRadius: 0.016 * hs,
            midRadius: 0.013 * hs,
            endRadius: 0.009 * hs,
            curvature: -0.1,
            blendScale: 0.2,
            color: tipCol,
            boneA: handIdx,
            partKey: handPartKey,
            seamZone: handSeamZone,
            sdfGroup: armGroup,
            skinGroup: armGroup,
          },
          {
            kind: 'capsule',
            a: tupleVec(cMid),
            b: tupleVec(cTip),
            startRadius: 0.009 * hs,
            midRadius: 0.006 * hs,
            endRadius: 0.002 * hs,
            curvature: -0.2,
            blendScale: 0.16,
            color: tipCol,
            boneA: handIdx,
            partKey: handPartKey,
            seamZone: handSeamZone,
            sdfGroup: armGroup,
            skinGroup: armGroup,
          }
        );
      }
      return;
    }

    // Articulated Fingers (2..5 including Opposable Thumb)
    const totalDigits =
      doc.handStyle === 'fingers2'
        ? 2
        : doc.handStyle === 'fingers3'
        ? 3
        : doc.handStyle === 'fingers4'
        ? 4
        : 5;
    const fingerCount = totalDigits - 1;

    prims.push({
      kind: 'capsule',
      a: tupleVec(wr),
      b: tupleVec(palmEnd),
      oval: [0.95, 1.32],
      startRadius: loProf.endRadius * 0.96 * hs,
      midRadius: 0.036 * hs,
      endRadius: 0.032 * hs,
      curvature: 0.15,
      blendScale: 0.34,
      color: handCol,
      boneA: handIdx,
      partKey: handPartKey,
      seamZone: handSeamZone,
      sdfGroup: armGroup,
      skinGroup: armGroup,
    });

    const thumbBase = wr
      .clone()
      .addScaledVector(handDir, palmLen * 0.55)
      .add(new THREE.Vector3(0, 0.012 * hs, 0.03 * hs));
    const thumbDir = handDir
      .clone()
      .add(new THREE.Vector3(-sideSign * 0.12, 0.25, 0.72))
      .normalize();
    const thumbTip = thumbBase.clone().addScaledVector(thumbDir, 0.056 * hs);
    prims.push({
      kind: 'capsule',
      a: tupleVec(thumbBase),
      b: tupleVec(thumbTip),
      startRadius: 0.0145 * hs,
      midRadius: 0.0125 * hs,
      endRadius: 0.0105 * hs,
      curvature: 0.05,
      blendScale: 0.18,
      color: handCol,
      boneA: handIdx,
      partKey: handPartKey,
      seamZone: handSeamZone,
      sdfGroup: armGroup,
      skinGroup: armGroup,
    });

    const fanAngle = doc.fingerSpread * 0.55;
    for (let f = 0; f < fingerCount; f++) {
      const frac = fingerCount === 1 ? 0 : (f / (fingerCount - 1)) * 2 - 1;
      const zOff = (0.022 - frac * 0.028) * hs;
      const lenScale = fingerCount === 4 && (f === 0 || f === 3) ? 0.84 : 1.0;
      const fBase = palmEnd.clone().add(new THREE.Vector3(0, 0, zOff));
      const fDir = handDir
        .clone()
        .add(new THREE.Vector3(0, -0.08, -frac * fanAngle))
        .normalize();
      const fTip = fBase.clone().addScaledVector(fDir, 0.072 * hs * lenScale);
      prims.push({
        kind: 'capsule',
        a: tupleVec(fBase),
        b: tupleVec(fTip),
        startRadius: 0.0125 * hs,
        midRadius: 0.011 * hs,
        endRadius: 0.0088 * hs,
        curvature: 0.05,
        blendScale: 0.16,
        color: handCol,
        boneA: handIdx,
        partKey: handPartKey,
        seamZone: handSeamZone,
        sdfGroup: armGroup,
        skinGroup: armGroup,
      });
    }
  };

  addArmChain(1, lShoulderPos, lElbowPos, lWristPos, lUpperArmB.index, lLowerArmB.index, lHandB.index);
  addArmChain(-1, rShoulderPos, rElbowPos, rWristPos, rUpperArmB.index, rLowerArmB.index, rHandB.index);

  if (extraArmPos) {
    addArmChain(
      1,
      extraArmPos.lSh,
      extraArmPos.lEl,
      extraArmPos.lWr,
      extraArmPos.lUpIdx,
      extraArmPos.lLoIdx,
      extraArmPos.lLoIdx,
      doc.extraArmProfile,
      doc.extraArmProfile,
      true,
      true
    );
    addArmChain(
      -1,
      extraArmPos.rSh,
      extraArmPos.rEl,
      extraArmPos.rWr,
      extraArmPos.rUpIdx,
      extraArmPos.rLoIdx,
      extraArmPos.rLoIdx,
      doc.extraArmProfile,
      doc.extraArmProfile,
      true,
      true
    );
  }

  // Legs + Feet helper
  const addLegChain = (
    sideSign: 1 | -1,
    hip: THREE.Vector3,
    knee: THREE.Vector3,
    ankle: THREE.Vector3,
    upIdx: number,
    loIdx: number,
    footIdx: number,
    upProf = doc.upperLeg,
    loProf = doc.lowerLeg,
    isExtra = false
  ) => {
    const upPartKey: CharacterBodyPartKey = isExtra ? 'extraLeg' : 'upperLeg';
    const loPartKey: CharacterBodyPartKey = isExtra ? 'extraLeg' : 'lowerLeg';
    const footPartKey: CharacterBodyPartKey | undefined = isExtra ? 'extraLeg' : undefined;
    const footSeamZone = isExtra ? undefined : 16;
    const legGroup = isExtra ? (sideSign === 1 ? 7 : 8) : (sideSign === 1 ? 5 : 6);
    prims.push({
      kind: 'capsule',
      a: tupleVec(hip),
      b: tupleVec(knee),
      startRadius: upProf.startRadius,
      midRadius: upProf.midRadius,
      endRadius: upProf.endRadius,
      curvature: upProf.curvature,
      blendScale: 0.88,
      color: hexToRgbTuple(upProf.color),
      boneA: upIdx,
      boneB: loIdx,
      boneLerp: 0.65,
      partKey: upPartKey,
      skinGroup: legGroup,
    });
    prims.push({
      kind: 'capsule',
      a: tupleVec(knee),
      b: tupleVec(ankle),
      startRadius: loProf.startRadius,
      midRadius: loProf.midRadius,
      endRadius: loProf.endRadius,
      curvature: loProf.curvature,
      blendScale: 0.72,
      color: hexToRgbTuple(loProf.color),
      boneA: loIdx,
      boneB: footIdx,
      boneLerp: 0.4,
      partKey: loPartKey,
      skinGroup: legGroup,
    });

    const fs = doc.footScale;
    const fCol = doc.footStyle === 'hoof' ? tipCol : hexToRgbTuple(loProf.color);
    const footCenterY = Math.max(0.032, footThickness * 0.48);

    if (doc.footStyle === 'hoof') {
      prims.push({
        kind: 'capsule',
        a: [ankle.x, ankle.y, ankle.z],
        b: [ankle.x, footCenterY, ankle.z + 0.032 * fs],
        oval: [1.1, 1.2],
        startRadius: loProf.endRadius * 1.05 * fs,
        midRadius: loProf.endRadius * 1.28 * fs,
        endRadius: loProf.endRadius * 1.35 * fs,
        curvature: 0.05,
        blendScale: 0.32,
        color: tipCol,
        boneA: footIdx,
        partKey: footPartKey,
        seamZone: footSeamZone,
        skinGroup: legGroup,
      });
    } else if (doc.footStyle === 'paw') {
      prims.push({
        kind: 'capsule',
        a: [ankle.x, footCenterY + 0.01, ankle.z - 0.01],
        b: [ankle.x, footCenterY, ankle.z + 0.085 * fs],
        oval: [1.22, 0.9],
        startRadius: 0.052 * fs,
        midRadius: 0.058 * fs,
        endRadius: 0.048 * fs,
        curvature: 0.35,
        blendScale: 0.42,
        color: fCol,
        boneA: footIdx,
        partKey: footPartKey,
        seamZone: footSeamZone,
        skinGroup: legGroup,
      });
      for (let t = -1; t <= 1; t++) {
        prims.push({
          kind: 'capsule',
          a: [ankle.x + t * 0.025 * fs, footCenterY - 0.005, ankle.z + 0.085 * fs],
          b: [ankle.x + t * 0.03 * fs, footCenterY - 0.008, ankle.z + 0.125 * fs],
          startRadius: 0.02 * fs,
          midRadius: 0.022 * fs,
          endRadius: 0.015 * fs,
          curvature: 0.25,
          blendScale: 0.2,
          color: fCol,
          boneA: footIdx,
          partKey: footPartKey,
          seamZone: footSeamZone,
          skinGroup: legGroup,
        });
      }
    } else if (doc.footStyle === 'claw') {
      const isBirdFoot = doc.handStyle === 'birdWing' || ext.beakStyle !== 'none';
      prims.push({
        kind: 'capsule',
        a: [ankle.x, footCenterY + 0.012, ankle.z - 0.015],
        b: [ankle.x, footCenterY, ankle.z + (isBirdFoot ? 0.055 : 0.075) * fs],
        oval: [1.16, 0.88],
        startRadius: (isBirdFoot ? 0.036 : 0.048) * fs,
        midRadius: (isBirdFoot ? 0.042 : 0.054) * fs,
        endRadius: (isBirdFoot ? 0.038 : 0.045) * fs,
        curvature: 0.2,
        blendScale: 0.34,
        color: fCol,
        boneA: footIdx,
        partKey: footPartKey,
        seamZone: footSeamZone,
        skinGroup: legGroup,
      });
      for (let c = -1; c <= 1; c++) {
        prims.push({
          kind: 'capsule',
          a: [ankle.x + c * 0.022 * fs, footCenterY - 0.002, ankle.z + (isBirdFoot ? 0.048 : 0.072) * fs],
          b: [
            ankle.x + c * (isBirdFoot ? 0.048 : 0.038) * fs,
            footCenterY - (isBirdFoot ? 0.006 : 0.012),
            ankle.z + (isBirdFoot ? 0.128 : 0.15) * fs,
          ],
          startRadius: (isBirdFoot ? 0.022 : 0.018) * fs,
          midRadius: (isBirdFoot ? 0.024 : 0.013) * fs,
          endRadius: (isBirdFoot ? 0.017 : 0.004) * fs,
          curvature: isBirdFoot ? 0.18 : -0.15,
          blendScale: 0.2,
          color: isBirdFoot ? fCol : tipCol,
          boneA: footIdx,
          partKey: footPartKey,
          seamZone: footSeamZone,
          skinGroup: legGroup,
        });
      }
    } else {
      prims.push({
        kind: 'capsule',
        a: [ankle.x, footCenterY + 0.008, ankle.z - 0.02],
        b: [ankle.x + sideSign * 0.008, footCenterY, ankle.z + 0.125 * fs],
        oval: [1.14, 0.88],
        startRadius: 0.05 * fs,
        midRadius: 0.054 * fs,
        endRadius: 0.044 * fs,
        curvature: 0.22,
        blendScale: 0.42,
        color: fCol,
        boneA: footIdx,
        partKey: footPartKey,
        seamZone: footSeamZone,
        skinGroup: legGroup,
      });
    }
  };

  addLegChain(1, lHipPos, lKneePos, lAnklePos, lUpperLegB.index, lLowerLegB.index, lFootB.index);
  addLegChain(-1, rHipPos, rKneePos, rAnklePos, rUpperLegB.index, rLowerLegB.index, rFootB.index);

  if (extraLegPos) {
    addLegChain(
      1,
      extraLegPos.lHip,
      extraLegPos.lKn,
      extraLegPos.lAnk,
      extraLegPos.lUpIdx,
      extraLegPos.lLoIdx,
      extraLegPos.lLoIdx,
      doc.extraLegProfile,
      doc.extraLegProfile,
      true
    );
    addLegChain(
      -1,
      extraLegPos.rHip,
      extraLegPos.rKn,
      extraLegPos.rAnk,
      extraLegPos.rUpIdx,
      extraLegPos.rLoIdx,
      extraLegPos.rLoIdx,
      doc.extraLegProfile,
      doc.extraLegProfile,
      true
    );
  }

  // ---- TAILS (16 Thorough Children's Book & Fantasy Animal Tail Styles!) ----
  if (doc.tailStyle !== 'none' && tailBones.length === 4) {
    const tCol = hexToRgbTuple(doc.tailProfile.color);
    const r0 = doc.tailProfile.startRadius;
    const r1 = doc.tailProfile.midRadius;
    const r2 = doc.tailProfile.endRadius;
    const tLen = doc.tailProfile.length;
    const tBase = tailBones[0].pos.clone();

    if (doc.tailStyle === 'bunnyCotton') {
      // Fluffy round cotton puff ball right above hips (height/perch & pivot responds to tailCurl/tailPitchDeg)
      const cLift = tailCurlVal * 0.07;
      const cBack = tailCurlVal * 0.025;
      const puff1 = pivotTailPt(
        new THREE.Vector3(0, tBase.y + 0.02 + cLift, tBase.z - r1 * 0.55 - cBack),
        tBase
      );
      const puff2 = pivotTailPt(
        new THREE.Vector3(0, tBase.y + 0.045 + cLift * 1.25, tBase.z - r1 * 0.85 - cBack * 1.2),
        tBase
      );
      prims.push(
        {
          kind: 'ellipsoid',
          a: tupleVec(puff1),
          b: [r1 * 1.15, r1 * 1.12, r1 * 1.1],
          startRadius: r1,
          midRadius: r1,
          endRadius: r1,
          curvature: 0,
          blendScale: 0.5,
          color: tCol,
          boneA: tailBones[0].index,
        },
        {
          kind: 'ellipsoid',
          a: tupleVec(puff2),
          b: [r1 * 0.88, r1 * 0.88, r1 * 0.88],
          startRadius: r1,
          midRadius: r1,
          endRadius: r1,
          curvature: 0,
          blendScale: 0.45,
          color: tipCol,
          boneA: tailBones[1].index,
        }
      );
    } else if (doc.tailStyle === 'geckoTail' && tailSplinePts && tailSplinePts.length >= 6) {
      // Rolled coiled spiral gecko tail following unified rump-to-spiral spline
      const segs = tailSplinePts.length - 1;
      for (let i = 0; i < segs; i++) {
        const f0 = i <= 1 ? 0 : (i - 1) / Math.max(1, segs - 1);
        const f1 = i === 0 ? 0 : i / Math.max(1, segs - 1);
        const rad0 =
          i === 0
            ? r0
            : i === 1
              ? r0 * 0.88
              : THREE.MathUtils.lerp(r1 * 0.92, Math.max(0.014, r2 * 0.85), f0);
        const rad1 =
          i === 0
            ? r0 * 0.88
            : THREE.MathUtils.lerp(r1 * 0.92, Math.max(0.014, r2 * 0.85), f1);
        const boneIdxA =
          i <= 2 ? tailBones[0].index : i <= 7 ? tailBones[1].index : tailBones[2].index;
        const boneIdxB = i <= 2 ? tailBones[1].index : tailBones[2].index;
        prims.push({
          kind: 'capsule',
          a: tupleVec(tailSplinePts[i]),
          b: tupleVec(tailSplinePts[i + 1]),
          startRadius: rad0,
          midRadius: (rad0 + rad1) * 0.5,
          endRadius: rad1,
          curvature: 0.06,
          blendScale: i <= 1 ? 0.56 : 0.42,
          color: i >= segs - 3 ? tipCol : tCol,
          boneA: boneIdxA,
          boneB: boneIdxB,
          boneLerp: i <= 2 ? 0.5 : 0.35,
        });
      }
    } else if (doc.tailStyle === 'squirrelPlume' && tailSplinePts && tailSplinePts.length === 8) {
      // Smooth lush S-curved squirrel tail spline tapering into a crisp pointed comma hook
      const evalPlumeRadius = (t: number): number => {
        if (t <= 0.25) {
          const u = t / 0.25;
          return THREE.MathUtils.lerp(r0 * 0.72, r1 * 0.96, 0.5 - 0.5 * Math.cos(u * Math.PI));
        }
        if (t <= 0.62) {
          const u = (t - 0.25) / 0.37;
          return THREE.MathUtils.lerp(r1 * 0.96, r1 * 1.18, Math.sin(u * Math.PI * 0.5));
        }
        if (t <= 0.86) {
          const u = (t - 0.62) / 0.24;
          return THREE.MathUtils.lerp(
            r1 * 1.18,
            Math.max(r2 * 0.72, r1 * 0.56),
            0.5 - 0.5 * Math.cos(u * Math.PI)
          );
        }
        const u = (t - 0.86) / 0.14;
        const tipEndR = Math.max(0.012, Math.min(r2 * 0.26, r1 * 0.16));
        return THREE.MathUtils.lerp(Math.max(r2 * 0.72, r1 * 0.56), tipEndR, u);
      };
      const segCount = tailSplinePts.length - 1;
      for (let i = 0; i < segCount; i++) {
        const t0 = i / segCount;
        const tM = (i + 0.5) / segCount;
        const t1 = (i + 1) / segCount;
        const boneIdxA = i <= 1 ? tailBones[0].index : i <= 4 ? tailBones[1].index : tailBones[2].index;
        const boneIdxB = i <= 1 ? tailBones[1].index : tailBones[2].index;
        prims.push({
          kind: 'capsule',
          a: tupleVec(tailSplinePts[i]),
          b: tupleVec(tailSplinePts[i + 1]),
          oval: [0.84, 1.16],
          startRadius: evalPlumeRadius(t0),
          midRadius: evalPlumeRadius(tM),
          endRadius: evalPlumeRadius(t1),
          curvature: 0.08,
          blendScale: 0.48,
          color: i === segCount - 1 ? tipCol : tCol,
          boneA: boneIdxA,
          boneB: boneIdxB,
          boneLerp: i === 2 || i === 5 ? 0.5 : 0.2,
        });
      }
    } else if (doc.tailStyle === 'horseTail') {
      // Short top dock arching back, then flowing full downward tail plume (curl lifts dock & flares tail)
      const sOff = tailSCurveVal - 0.45;
      const tipOff = tailTipCurlVal - 0.55;
      const pDock = pivotTailPt(
        new THREE.Vector3(
          0,
          Math.max(0.12, tBase.y + 0.04 + tailCurlVal * 0.18),
          tBase.z - 0.13 - Math.max(-0.04, tailCurlVal * 0.06)
        ),
        tBase
      );
      const pMid = pivotTailPt(
        new THREE.Vector3(
          0,
          Math.max(0.1, tBase.y - tLen * (0.28 - tailCurlVal * 0.16)),
          tBase.z - 0.22 - Math.max(-0.06, tailCurlVal * 0.15 + sOff * 0.08)
        ),
        tBase
      );
      const pBot = pivotTailPt(
        new THREE.Vector3(
          0,
          Math.max(0.08, tBase.y - tLen * (0.74 - tailCurlVal * 0.26)),
          tBase.z - 0.24 - Math.max(-0.08, tailCurlVal * 0.24 + tipOff * 0.08)
        ),
        tBase
      );
      prims.push(
        {
          kind: 'capsule',
          a: tupleVec(tBase),
          b: tupleVec(pDock),
          startRadius: r0 * 0.75,
          midRadius: r0 * 0.72,
          endRadius: r1 * 0.9,
          curvature: 0.15,
          blendScale: 0.45,
          color: tCol,
          boneA: tailBones[0].index,
        },
        {
          kind: 'capsule',
          a: tupleVec(pDock),
          b: tupleVec(pMid),
          oval: [0.95, 1.15],
          startRadius: r1 * 0.9,
          midRadius: r1 * 1.35,
          endRadius: r1 * 1.18,
          curvature: 0.3,
          blendScale: 0.5,
          color: tCol,
          boneA: tailBones[1].index,
        },
        {
          kind: 'capsule',
          a: tupleVec(pMid),
          b: tupleVec(pBot),
          oval: [0.92, 1.12],
          startRadius: r1 * 1.18,
          midRadius: r1 * 0.92,
          endRadius: Math.max(0.014, r2 * 0.55),
          curvature: 0.15,
          blendScale: 0.48,
          color: tCol,
          boneA: tailBones[2].index,
        }
      );
    } else if (doc.tailStyle === 'catTail' && tailSplinePts && tailSplinePts.length === 6) {
      // Long graceful slender S-curved cat tail driven by curl, sCurve & tipCurl
      const catR = Math.min(0.038, Math.max(0.016, r0 * 0.58));
      const segs = tailSplinePts.length - 1;
      for (let i = 0; i < segs; i++) {
        const f0 = i / segs;
        const f1 = (i + 1) / segs;
        prims.push({
          kind: 'capsule',
          a: tupleVec(tailSplinePts[i]),
          b: tupleVec(tailSplinePts[i + 1]),
          startRadius: catR * (1 - f0 * 0.32),
          midRadius: catR * (1 - (f0 + f1) * 0.16),
          endRadius: catR * (1 - f1 * 0.32),
          curvature: 0.06,
          blendScale: 0.42,
          color: i === segs - 1 ? tipCol : tCol,
          boneA: tailBones[Math.min(2, Math.floor((i * 3) / segs))].index,
        });
      }
    } else if (doc.tailStyle === 'dogTail' && tailSplinePts && tailSplinePts.length === 5) {
      // Happy wagging dog tail driven by curl, sCurve & tipCurl
      const rads = [
        r0 * 0.72,
        THREE.MathUtils.lerp(r0 * 0.72, r1 * 0.85, 0.75),
        r1 * 0.85,
        THREE.MathUtils.lerp(r1 * 0.85, Math.max(0.015, r2 * 0.72), 0.6),
        Math.max(0.015, r2 * 0.72),
      ];
      for (let i = 0; i < 4; i++) {
        prims.push({
          kind: 'capsule',
          a: tupleVec(tailSplinePts[i]),
          b: tupleVec(tailSplinePts[i + 1]),
          startRadius: rads[i],
          midRadius: (rads[i] + rads[i + 1]) * 0.52,
          endRadius: rads[i + 1],
          curvature: 0.12,
          blendScale: 0.45,
          color: i === 3 ? tipCol : tCol,
          boneA: tailBones[Math.min(2, i)].index,
        });
      }
    } else if (doc.tailStyle === 'birdTail') {
      // 5 fanned layered tail feathers flaring gracefully out behind hips (or downward between legs when tailCurl < 0)
      const isDownFan = doc.tailCurl < 0;
      for (let f = -2; f <= 2; f++) {
        const ang = f * (isDownFan ? 0.18 : 0.22);
        const lift = isDownFan
          ? doc.tailCurl * 0.16 - (2 - Math.abs(f)) * 0.014
          : 0.06 + (2 - Math.abs(f)) * 0.025 + doc.tailCurl * 0.14;
        const backDist = isDownFan ? Math.cos(ang) * tLen * 0.45 : Math.cos(ang) * tLen * 0.75;
        const fTip = pivotTailPt(
          new THREE.Vector3(
            Math.sin(ang) * tLen * (isDownFan ? 0.55 : 0.72),
            tBase.y + lift,
            tBase.z - backDist
          ),
          tBase
        );
        prims.push({
          kind: 'capsule',
          a: tupleVec(tBase),
          b: tupleVec(fTip),
          oval: [1.35, 0.38],
          startRadius: 0.026,
          midRadius: 0.044,
          endRadius: 0.024,
          curvature: 0.22,
          blendScale: 0.26,
          color: Math.abs(f) === 2 ? tipCol : tCol,
          boneA: tailBones[1].index,
        });
      }
    } else {
      // Standard chained 3-segment spine for smooth, foxBrush, lionTail, dragonTail, fishTail, bulbTip, spiky, fluffy, fin
      const rA = THREE.MathUtils.lerp(r0, r1, 0.65);
      const rB = THREE.MathUtils.lerp(r1, r2, 0.65);
      const isFox = doc.tailStyle === 'foxBrush';
      const isLion = doc.tailStyle === 'lionTail';

      prims.push(
        {
          kind: 'capsule',
          a: tupleVec(tailBones[0].pos),
          b: tupleVec(tailBones[1].pos),
          startRadius: isLion ? r0 * 0.52 : r0,
          midRadius: isLion ? r0 * 0.45 : isFox ? r1 * 1.15 : (r0 + rA) * 0.5,
          endRadius: isLion ? r0 * 0.42 : isFox ? r1 * 1.25 : rA,
          curvature: isFox ? 0.35 : doc.tailProfile.curvature,
          blendScale: 0.72,
          color: tCol,
          boneA: tailBones[0].index,
          boneB: tailBones[1].index,
          boneLerp: 0.7,
        },
        {
          kind: 'capsule',
          a: tupleVec(tailBones[1].pos),
          b: tupleVec(tailBones[2].pos),
          startRadius: isLion ? r0 * 0.42 : isFox ? r1 * 1.25 : rA,
          midRadius: isLion ? r0 * 0.38 : isFox ? r1 * 1.32 : r1,
          endRadius: isLion ? r0 * 0.36 : isFox ? r1 * 0.95 : rB,
          curvature: isFox ? 0.3 : doc.tailProfile.curvature,
          blendScale: 0.65,
          color: tCol,
          boneA: tailBones[1].index,
          boneB: tailBones[2].index,
          boneLerp: 0.7,
        },
        {
          kind: 'capsule',
          a: tupleVec(tailBones[2].pos),
          b: tupleVec(tailBones[3].pos),
          startRadius: isLion ? r0 * 0.36 : isFox ? r1 * 0.95 : rB,
          midRadius: isFox ? r1 * 0.75 : (rB + r2) * 0.5,
          endRadius:
            doc.tailStyle === 'fluffy'
              ? r1 * 1.45
              : isFox
              ? Math.max(0.018, r2 * 0.75)
              : isLion
              ? r0 * 0.34
              : r2,
          curvature: doc.tailStyle === 'fluffy' ? 0.55 : doc.tailProfile.curvature,
          blendScale: 0.58,
          color: isFox ? tipCol : tCol,
          boneA: tailBones[2].index,
        }
      );

      const rotTailOffset = (ox: number, oy: number, oz: number): THREE.Vector3 => {
        if (Math.abs(tailPitchRad) < 1e-5) return new THREE.Vector3(ox, oy, oz);
        const c = Math.cos(tailPitchRad);
        const s = Math.sin(tailPitchRad);
        return new THREE.Vector3(ox, oy * c - oz * s, oy * s + oz * c);
      };

      if (doc.tailStyle === 'bulbTip' || isLion) {
        const tuftB = tailBones[3].pos.clone();
        const tuftTip = tuftB.clone().add(rotTailOffset(0, 0.04, -0.09));
        prims.push({
          kind: 'capsule',
          a: tupleVec(tuftB),
          b: tupleVec(tuftTip),
          startRadius: isLion ? r0 * 0.72 : r1 * 1.3,
          midRadius: isLion ? r0 * 0.92 : r1 * 1.45,
          endRadius: isLion ? 0.012 : r1 * 0.85,
          curvature: 0.35,
          blendScale: 0.42,
          color: tipCol,
          boneA: tailBones[2].index,
        });
      } else if (doc.tailStyle === 'spiky' || doc.tailStyle === 'dragonTail') {
        const cnt = doc.tailStyle === 'dragonTail' ? 4 : 3;
        for (let s = 0; s < cnt; s++) {
          const frac = (s + 0.45) / (cnt + 0.1);
          const idx = Math.min(2, Math.floor(frac * 3));
          const spBase = tailBones[idx].pos.clone().lerp(tailBones[idx + 1].pos, 0.5);
          const spTip = spBase.clone().add(rotTailOffset(0, 0.085, -0.025));
          prims.push({
            kind: 'capsule',
            a: tupleVec(spBase),
            b: tupleVec(spTip),
            oval: [0.55, 1.2],
            startRadius: 0.024,
            midRadius: 0.015,
            endRadius: 0.004,
            curvature: -0.2,
            blendScale: 0.25,
            color: tipCol,
            boneA: tailBones[idx].index,
          });
        }
        if (doc.tailStyle === 'dragonTail') {
          const arrowTip = tailBones[3].pos.clone().add(rotTailOffset(0, 0.03, -0.11));
          prims.push({
            kind: 'capsule',
            a: tupleVec(tailBones[3].pos),
            b: tupleVec(arrowTip),
            oval: [1.65, 0.45],
            startRadius: 0.045,
            midRadius: 0.062,
            endRadius: 0.008,
            curvature: -0.1,
            blendScale: 0.28,
            color: tipCol,
            boneA: tailBones[2].index,
          });
        }
      } else if (doc.tailStyle === 'fin' || doc.tailStyle === 'fishTail') {
        const lobes = doc.tailStyle === 'fishTail' ? [-1, 1] : [0];
        lobes.forEach((lobe) => {
          const lobeEnd = tailBones[3].pos
            .clone()
            .add(rotTailOffset(lobe * 0.02, 0.075 * (lobe === 0 ? 1 : lobe), -0.14));
          prims.push({
            kind: 'capsule',
            a: tupleVec(tailBones[3].pos),
            b: tupleVec(lobeEnd),
            oval: [0.32, 1.55],
            startRadius: 0.022,
            midRadius: 0.078,
            endRadius: 0.014,
            curvature: 0.25,
            blendScale: 0.34,
            color: tipCol,
            boneA: tailBones[2].index,
          });
        });
      }
    }
  }

  // ---- EARS ----
  if (doc.earStyle !== 'none') {
    const eCol = hexToRgbTuple(doc.earColor);
    const eScale = doc.earSize;
    const hasInnerEar = doc.innerEarEnabled !== false;
    const innerDepth = THREE.MathUtils.clamp(doc.innerEarDepth ?? 0.42, 0, 1);
    const innerScale = THREE.MathUtils.clamp(doc.innerEarScale ?? 0.74, 0.25, 1.15);
    const inCol = hexToRgbTuple(doc.innerEarColor || '#F9A8D4');

    ([-1, 1] as const).forEach((side) => {
      const earPlace = computeEarSidePlacement(doc.earStyle, side, doc, ext, headCenterY, headTopY);
      if (doc.earStyle === 'human') {
        const earCtr = earPlace.rootPt;
        prims.push({
          kind: 'ellipsoid',
          a: [earCtr.x + side * 0.018 * eScale, earCtr.y, earCtr.z - 0.008],
          b: [0.025 * eScale, 0.044 * eScale, 0.028 * eScale],
          startRadius: 0.03,
          midRadius: 0.03,
          endRadius: 0.03,
          curvature: 0,
          blendScale: 0.38,
          color: eCol,
          boneA: headB.index,
          seamZone: 88,
        });
        if (hasInnerEar) {
          if (innerDepth > 0.04) {
            prims.push({
              kind: 'ellipsoid',
              op: 'sub',
              a: [earCtr.x + side * 0.019 * eScale, earCtr.y, earCtr.z - 0.002 * eScale],
              b: [
                0.014 * eScale * innerScale,
                0.028 * eScale * innerScale,
                (0.012 + innerDepth * 0.016) * eScale,
              ],
              startRadius: 0.02,
              midRadius: 0.02,
              endRadius: 0.02,
              curvature: 0,
              blendScale: 0.26,
              color: inCol,
              boneA: headB.index,
              seamZone: 89,
            });
          } else {
            prims.push({
              kind: 'ellipsoid',
              a: [earCtr.x + side * 0.018 * eScale, earCtr.y, earCtr.z - 0.002 * eScale],
              b: [0.013 * eScale * innerScale, 0.024 * eScale * innerScale, 0.010 * eScale],
              startRadius: 0.02,
              midRadius: 0.02,
              endRadius: 0.02,
              curvature: 0,
              blendScale: 0.22,
              color: inCol,
              boneA: headB.index,
              seamZone: 89,
            });
          }
        }
      } else {
        // All sculpted round/blade/antenna ears attach directly to headB.bone in Step 4d
        // Add only a compact tucked SDF ear-socket root blend inside the skull so bases join cleanly
        prims.push({
          kind: 'ellipsoid',
          a: tupleVec(earPlace.socketPt),
          b: earPlace.socketRadii,
          startRadius: 0.02,
          midRadius: 0.02,
          endRadius: 0.02,
          curvature: 0,
          blendScale: 0.26,
          color: doc.earStyle === 'antennae' ? hexToRgbTuple(doc.head.color) : eCol,
          boneA: headB.index,
          seamZone: 88,
        });
      }
    });
  }

  // ---- HORNS ----
  if (doc.hornCount > 0) {
    const hCol = hexToRgbTuple(doc.hornColor);
    const hLen = doc.hornLength;
    const hRad = doc.hornThickness;
    const addHorn = (side: number, zOff: number, scaleMult = 1) => {
      const base = new THREE.Vector3(
        side * doc.head.endRadius * 0.55,
        headTopY + doc.head.endRadius * 0.55,
        doc.headForwardTilt + zOff
      );
      const pts: THREE.Vector3[] = [base];
      const segs = 3;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        if (doc.hornStyle === 'straight') {
          pts.push(base.clone().add(new THREE.Vector3(side * 0.04 * t, hLen * scaleMult * t, 0.02 * t)));
        } else if (doc.hornStyle === 'curvedBack') {
          pts.push(
            base.clone().add(
              new THREE.Vector3(
                side * 0.06 * t,
                hLen * scaleMult * (t - 0.25 * t * t),
                -hLen * scaleMult * 0.55 * t * t
              )
            )
          );
        } else if (doc.hornStyle === 'ramSpiral') {
          const ang = t * Math.PI * 1.35;
          pts.push(
            base.clone().add(
              new THREE.Vector3(
                side * (0.06 + 0.08 * Math.sin(ang * 0.8)),
                hLen * scaleMult * 0.45 * Math.sin(ang),
                -hLen * scaleMult * 0.48 * (1 - Math.cos(ang))
              )
            )
          );
        } else if (doc.hornStyle === 'devilSweep') {
          pts.push(
            base.clone().add(
              new THREE.Vector3(
                side * (0.09 * Math.sin(t * Math.PI * 0.6)),
                hLen * scaleMult * t,
                0.08 * Math.sin(t * Math.PI)
              )
            )
          );
        } else {
          pts.push(
            base.clone().add(
              new THREE.Vector3(side * 0.14 * t, hLen * scaleMult * (0.85 * t + 0.15 * t * t), -0.05 * t)
            )
          );
        }
      }
      for (let i = 0; i < segs; i++) {
        const f0 = i / segs;
        const f1 = (i + 1) / segs;
        prims.push({
          kind: 'capsule',
          a: tupleVec(pts[i]),
          b: tupleVec(pts[i + 1]),
          startRadius: hRad * scaleMult * (1 - f0 * 0.72),
          midRadius: hRad * scaleMult * (1 - ((f0 + f1) * 0.5) * 0.75),
          endRadius: Math.max(0.004, hRad * scaleMult * (1 - f1 * 0.85)),
          curvature: -0.05,
          blendScale: 0.36,
          color: hCol,
          boneA: headB.index,
        });
      }
      if (doc.hornStyle === 'antler') {
        const branchStart = pts[1];
        const branchTip = branchStart.clone().add(new THREE.Vector3(side * 0.05, hLen * 0.42, 0.07));
        prims.push({
          kind: 'capsule',
          a: tupleVec(branchStart),
          b: tupleVec(branchTip),
          startRadius: hRad * 0.52,
          midRadius: hRad * 0.34,
          endRadius: 0.005,
          curvature: 0,
          blendScale: 0.22,
          color: hCol,
          boneA: headB.index,
        });
      }
    };

    if (doc.hornCount === 1) {
      addHorn(0, 0.06, 1.05);
    } else if (doc.hornCount === 2) {
      addHorn(1, 0.02, 1.0);
      addHorn(-1, 0.02, 1.0);
    } else {
      addHorn(1, 0.035, 1.0);
      addHorn(-1, 0.035, 1.0);
      addHorn(1.2, -0.065, 0.68);
      addHorn(-1.2, -0.065, 0.68);
    }
  }

  // Hair is now built purely as a layered transformable head attachment after polygonization (never fused into the skull SDF).

  // ---- WINGS (Dragon, Bat, Rounded Bird, Soaring Eagle, Long Crane, Angel, Fairy & Butterfly) ----
  if (doc.wingStyle !== 'none') {
    const wCol = hexToRgbTuple(doc.wingColor);
    const wTipCol = hexToRgbTuple(ext.wingTipColor);
    const span = doc.wingSpan;
    const tilt = doc.wingTilt;
    const fold = ext.wingFold;
    const openFrac = 1 - fold * 0.65;

    ([-1, 1] as const).forEach((side) => {
      const wRoot = new THREE.Vector3(side * 0.075, shoulderY - 0.04, -doc.torso.midRadius * 0.72);

      if (doc.wingStyle === 'fairy' || doc.wingStyle === 'fairyButterfly') {
        // Dual upper & lower petal lobes per side
        const upperMid = wRoot.clone().add(
          new THREE.Vector3(side * span * 0.48 * openFrac, span * (0.28 + tilt * 0.2), -span * 0.22)
        );
        const lowerMid = wRoot.clone().add(
          new THREE.Vector3(side * span * 0.34 * openFrac, -span * 0.14, -span * 0.24)
        );
        prims.push(
          {
            kind: 'capsule',
            a: tupleVec(wRoot),
            b: tupleVec(upperMid),
            oval: [1.15, 0.26],
            startRadius: 0.045,
            midRadius: span * 0.22,
            endRadius: span * 0.14,
            curvature: 0.32,
            blendScale: 0.32,
            color: wCol,
            boneA: chestB.index,
          },
          {
            kind: 'capsule',
            a: tupleVec(wRoot),
            b: tupleVec(lowerMid),
            oval: [1.1, 0.24],
            startRadius: 0.036,
            midRadius: span * 0.15,
            endRadius: span * 0.095,
            curvature: 0.28,
            blendScale: 0.32,
            color: doc.wingStyle === 'fairyButterfly' ? wTipCol : wCol,
            boneA: chestB.index,
          }
        );
      } else if (doc.wingStyle === 'birdRound') {
        // Plump cupped rounded songbird/owl wings
        const wElbow = wRoot.clone().add(
          new THREE.Vector3(side * span * 0.32 * openFrac, -span * 0.04 + tilt * 0.15, -span * 0.2 * (0.6 + fold))
        );
        const wTip = wElbow.clone().add(
          new THREE.Vector3(side * span * 0.36 * openFrac, -span * 0.16, -span * 0.14)
        );
        prims.push(
          {
            kind: 'capsule',
            a: tupleVec(wRoot),
            b: tupleVec(wElbow),
            oval: [0.9, 0.44],
            startRadius: 0.046,
            midRadius: span * 0.14,
            endRadius: span * 0.12,
            curvature: 0.25,
            blendScale: 0.42,
            color: wCol,
            boneA: chestB.index,
          },
          {
            kind: 'capsule',
            a: tupleVec(wElbow),
            b: tupleVec(wTip),
            oval: [0.95, 0.38],
            startRadius: span * 0.12,
            midRadius: span * 0.1,
            endRadius: 0.032,
            curvature: 0.2,
            blendScale: 0.36,
            color: wTipCol,
            boneA: chestB.index,
          }
        );
      } else {
        // Soaring Bird, Long Crane, Angel Feather, Bat, or Dragon wings
        const isLong = doc.wingStyle === 'birdLong';
        const isSoaring = doc.wingStyle === 'birdSoaring' || doc.wingStyle === 'angelFeather';
        const isDragon = doc.wingStyle === 'dragon';
        const multLen = isLong ? 1.24 : 1.0;

        const wElbow = wRoot.clone().add(
          new THREE.Vector3(
            side * span * 0.42 * openFrac * multLen,
            span * (0.28 + tilt * 0.32),
            -span * (0.22 + fold * 0.25)
          )
        );
        const wTip = wElbow.clone().add(
          new THREE.Vector3(
            side * span * 0.56 * openFrac * multLen,
            span * (0.1 + tilt * 0.24 - (isLong ? 0.12 : 0)),
            -span * (0.18 + fold * 0.2)
          )
        );

        prims.push(
          {
            kind: 'capsule',
            a: tupleVec(wRoot),
            b: tupleVec(wElbow),
            oval: [1.0, 0.42],
            startRadius: 0.036,
            midRadius: 0.048,
            endRadius: 0.04,
            curvature: 0.1,
            blendScale: 0.42,
            color: wCol,
            boneA: chestB.index,
          },
          {
            kind: 'capsule',
            a: tupleVec(wElbow),
            b: tupleVec(wTip),
            oval: [1.0, 0.34],
            startRadius: 0.04,
            midRadius: 0.034,
            endRadius: 0.008,
            curvature: 0,
            blendScale: 0.36,
            color: wCol,
            boneA: chestB.index,
          }
        );

        if (isDragon) {
          // Dragon shoulder horn spur
          const spurTip = wElbow.clone().add(new THREE.Vector3(0, 0.08, 0.05));
          prims.push({
            kind: 'capsule',
            a: tupleVec(wElbow),
            b: tupleVec(spurTip),
            startRadius: 0.022,
            midRadius: 0.014,
            endRadius: 0.004,
            curvature: -0.1,
            blendScale: 0.24,
            color: tipCol,
            boneA: chestB.index,
          });
        }

        const bladeCount = isSoaring ? 4 : 3;
        for (let b = 0; b < bladeCount; b++) {
          const f = (b + 0.5) / (bladeCount + 0.3);
          const bStart = wElbow.clone().lerp(wTip, f * 0.88);
          const bEnd = bStart.clone().add(
            new THREE.Vector3(
              side * span * 0.06 * openFrac,
              -span * (isLong ? 0.26 : 0.36) * (1 - f * 0.35),
              -0.025
            )
          );
          prims.push({
            kind: 'capsule',
            a: tupleVec(bStart),
            b: tupleVec(bEnd),
            oval: [1.35, 0.28],
            startRadius: 0.042,
            midRadius: 0.048,
            endRadius: 0.012,
            curvature: 0.22,
            blendScale: 0.32,
            color: b >= bladeCount - 1 ? wTipCol : wCol,
            boneA: chestB.index,
          });
        }
      }
    });
  }

  // ---- WHISKERS ----
  if (doc.whiskerPairs > 0) {
    const whCol = hexToRgbTuple(doc.whiskerColor);
    const wLen = doc.whiskerLength;
    const anchorZ = hasMuzzle
      ? muzzleStartPt.z + muzzleCfg.length * 0.55
      : doc.headForwardTilt + doc.head.midRadius * 0.62;
    const anchorY = hasMuzzle ? muzzleStartPt.y - 0.01 : headCenterY - 0.035;
    const anchorX = hasMuzzle ? muzzleCfg.segments[3].rx * 0.85 : doc.head.midRadius * 0.72;

    for (let p = 0; p < doc.whiskerPairs; p++) {
      const yOff = (p - (doc.whiskerPairs - 1) * 0.5) * 0.022;
      const tiltDroop = doc.whiskerDroop * (0.04 + p * 0.015);
      ([-1, 1] as const).forEach((side) => {
        const wBase = new THREE.Vector3(side * anchorX, anchorY + yOff, anchorZ);
        const wEnd = wBase.clone().add(new THREE.Vector3(side * wLen, -tiltDroop, -0.02));
        prims.push({
          kind: 'capsule',
          a: tupleVec(wBase),
          b: tupleVec(wEnd),
          startRadius: 0.0085,
          midRadius: 0.0065,
          endRadius: 0.003,
          curvature: 0,
          blendScale: 0.16,
          color: whCol,
          boneA: headB.index,
        });
      });
    }
  }

  // Optional gentle SDF dimple under open mouths so the cavity looks truly carved into the surface
  const isOpenMouth =
    doc.mouthStyle === 'openSmile' ||
    doc.mouthStyle === 'openSurprised' ||
    doc.mouthStyle === 'openWorried' ||
    doc.mouthStyle === 'openGrin';
  const leftMPre = ext.mouthSideConfig.left;
  const rightMPre = ext.mouthSideConfig.right;
  const activeMouthPreCount = (leftMPre.enabled ? 1 : 0) + (rightMPre.enabled ? 1 : 0);
  const avgMouthPreOffsetY =
    activeMouthPreCount === 2
      ? (leftMPre.offsetY + rightMPre.offsetY) * 0.5
      : leftMPre.enabled
        ? leftMPre.offsetY
        : rightMPre.enabled
          ? rightMPre.offsetY
          : ext.mouthOffsetY;
  const avgMouthPreSize =
    activeMouthPreCount === 2
      ? (leftMPre.size + rightMPre.size) * 0.5
      : leftMPre.enabled
        ? leftMPre.size
        : rightMPre.enabled
          ? rightMPre.size
          : doc.mouthSize;
  const avgMouthPreWidth =
    activeMouthPreCount === 2
      ? (leftMPre.widthScale + rightMPre.widthScale) * 0.5
      : leftMPre.enabled
        ? leftMPre.widthScale
        : rightMPre.enabled
          ? rightMPre.widthScale
          : ext.mouthWidthScale;
  const avgMouthPreOpen =
    activeMouthPreCount === 2
      ? (leftMPre.openAmount + rightMPre.openAmount) * 0.5
      : leftMPre.enabled
        ? leftMPre.openAmount
        : rightMPre.enabled
          ? rightMPre.openAmount
          : ext.mouthOpenAmount;

  const baseHeadDepthZ = doc.headForwardTilt + doc.head.midRadius * (doc.head.squashZ ?? 1);
  const tipSkinPad = hasMuzzle ? Math.max(0.14, muzzleCfg.segments[4].ry + 0.12) : 0.14;
  const mouthAnchorY =
    (hasMuzzle ? muzzleEndPt.y - muzzleCfg.segments[4].ry * 0.42 : headCenterY - doc.head.midRadius * 0.34) +
    avgMouthPreOffsetY;
  const mouthAnchorZ =
    hasMuzzle ? muzzleEndPt.z + muzzleCfg.segments[4].ry * 0.55 : baseHeadDepthZ * 0.92;

  // Contour-following hourglass Belly Patch extension (chest -> tapers through neck -> widens under chin/muzzle, stopping below mouth)
  const bellyTopReach = THREE.MathUtils.clamp(doc.bellyPatchTopReach ?? 0, 0, 1);
  if (doc.bellyPatchEnabled && bellyTopReach > 0.02) {
    const bellyCol = hexToRgbTuple(doc.bellyColor);
    const bellyRx = doc.belly.midRadius * (doc.belly.squashX ?? 1.12);
    const bellyRz = doc.belly.midRadius * (doc.belly.squashZ ?? 0.92);
    const torsoRx = doc.torso.midRadius * (doc.torso.squashX ?? 1.24);
    const torsoRz = doc.torso.midRadius * (doc.torso.squashZ ?? 0.86);
    const neckRx = doc.neck.midRadius * (doc.neck.squashX ?? 1.0);
    const neckRz = doc.neck.midRadius * (doc.neck.squashZ ?? 1.0);
    const headRx = doc.head.midRadius * (doc.head.squashX ?? 1.0);
    const headRz = doc.head.midRadius * (doc.head.squashZ ?? 1.04);
    const jawRx = jawProf.midRadius * (jawProf.squashX ?? 0.94);
    const jawRz = jawProf.midRadius * (jawProf.squashZ ?? 0.96);
    const muzzleMaxRx = hasMuzzle
      ? Math.max(muzzleCfg.segments[1].rx, muzzleCfg.segments[3].rx, muzzleCfg.segments[4].rx)
      : 0;
    const lowerFaceRx = hasMuzzle
      ? Math.max(muzzleMaxRx * 1.04, jawRx * 0.88, headRx * 0.72)
      : Math.max(jawRx * 0.92, headRx * 0.74);

    const mouthStopMargin = isOpenMouth
      ? Math.max(0.018, 0.028 * avgMouthPreSize * avgMouthPreOpen)
      : Math.max(0.01, 0.014 * avgMouthPreSize);
    const mouthStopY = mouthAnchorY - mouthStopMargin;

    interface PatchNode {
      u: number;
      y: number;
      z: number;
      rx: number;
      rz: number;
      boneA: number;
      boneB: number;
    }

    const bellyNodeRz = Math.max(0.045, bellyRz * 0.54);
    const chestNodeRz = Math.max(0.04, torsoRz * 0.54);
    const neckBaseRz = Math.max(0.036, neckRz * 0.52);
    const neckTopRz = Math.max(0.036, neckRz * 0.52);
    const chinRz = Math.max(0.046, jawRz * 0.66, neckRz * 0.58);
    const muzzleUnderRz = hasMuzzle
      ? Math.max(0.056, muzzleCfg.length * 0.62)
      : Math.max(0.05, headRz * 0.62);

    const chinY = Math.min(headBotY - jawProf.length * 0.14, mouthStopY - 0.03);
    const upperTargetY = Math.max(chinY + 0.012, mouthStopY - 0.014);

    const nodes: PatchNode[] = [
      {
        u: 0.0,
        y: (spineBaseY + chestY) * 0.52,
        z: bellyRz * 0.84 - bellyNodeRz * 0.35,
        rx: bellyRx * 0.74 * bellyPatchWidthScale,
        rz: bellyNodeRz,
        boneA: spineB.index,
        boneB: chestB.index,
      },
      {
        u: 0.24,
        y: chestY + doc.torso.length * 0.34,
        z: torsoRz * 0.86 - chestNodeRz * 0.35,
        rx: Math.min(bellyRx * 0.64, torsoRx * 0.56) * bellyPatchWidthScale,
        rz: chestNodeRz,
        boneA: chestB.index,
        boneB: neckB.index,
      },
      {
        u: 0.42,
        y: THREE.MathUtils.clamp(neckBoneY + 0.005, chestY + doc.torso.length * 0.34, chinY),
        z: doc.headForwardTilt * 0.32 + neckRz * 0.88 - neckBaseRz * 0.35,
        rx: neckRx * 0.72 * bellyPatchWidthScale,
        rz: neckBaseRz,
        boneA: neckB.index,
        boneB: neckB.index,
      },
      {
        u: 0.64,
        y: THREE.MathUtils.clamp(neckTopY, THREE.MathUtils.clamp(neckBoneY + 0.005, chestY + doc.torso.length * 0.34, chinY), chinY),
        z: doc.headForwardTilt * 0.78 + neckRz * 0.88 - neckTopRz * 0.35,
        rx: neckRx * 0.68 * bellyPatchWidthScale,
        rz: neckTopRz,
        boneA: neckB.index,
        boneB: headB.index,
      },
      {
        u: 0.8,
        y: chinY,
        z: jawEndZ + jawRz * 0.38,
        rx: Math.max(neckRx * 0.86, lowerFaceRx * 0.78) * bellyPatchWidthScale,
        rz: chinRz,
        boneA: headB.index,
        boneB: headB.index,
      },
      {
        u: 1.0,
        y: upperTargetY,
        z: hasMuzzle ? muzzleEndPt.z - muzzleUnderRz * 0.22 : mouthAnchorZ - muzzleUnderRz * 0.28,
        rx: Math.max(neckRx * 0.96, lowerFaceRx * 0.96) * bellyPatchWidthScale,
        rz: muzzleUnderRz,
        boneA: headB.index,
        boneB: headB.index,
      },
    ];

    const clipBlendT = THREE.MathUtils.smoothstep(bellyTopReach, 0.74, 1.0);
    const muzzleClipSlopeZ = hasMuzzle
      ? THREE.MathUtils.clamp(muzzleDir.y / Math.max(0.28, muzzleDir.z), -0.35, 0.35)
      : 0;
    const effClipMaxY =
      bellyTopReach > 0.74
        ? THREE.MathUtils.lerp(chinY + 0.015, mouthStopY, clipBlendT)
        : undefined;

    for (let i = 0; i < nodes.length - 1; i++) {
      const nA = nodes[i];
      const nB = nodes[i + 1];
      if (bellyTopReach <= nA.u) break;
      const frac = THREE.MathUtils.clamp((bellyTopReach - nA.u) / Math.max(0.01, nB.u - nA.u), 0, 1);
      const endY = THREE.MathUtils.lerp(nA.y, nB.y, frac);
      const endZ = THREE.MathUtils.lerp(nA.z, nB.z, frac);
      const endRx = THREE.MathUtils.lerp(nA.rx, nB.rx, frac);
      const endRz = THREE.MathUtils.lerp(nA.rz, nB.rz, frac);
      const avgRx = Math.max(0.015, (nA.rx + endRx) * 0.5);
      const avgRz = Math.max(0.015, (nA.rz + endRz) * 0.5);
      prims.push({
        kind: 'capsule',
        colorOnly: true,
        a: [0, nA.y, nA.z],
        b: [0, endY, endZ],
        oval: [1.0, THREE.MathUtils.clamp(avgRz / avgRx, 0.35, 1.8)],
        startRadius: nA.rx,
        midRadius: avgRx,
        endRadius: endRx,
        curvature: i === 0 ? -0.06 : i >= 3 ? 0.06 : 0,
        blendScale: 0.42,
        color: bellyCol,
        boneA: nA.boneA,
        boneB: nB.boneB,
        boneLerp: 0.5,
        partKey: 'belly',
        seamZone: 90,
        paintClipMaxY: effClipMaxY,
        paintClipRefZ: mouthAnchorZ,
        paintClipSlopeZ: muzzleClipSlopeZ,
      });
    }
  }

  let cachedMouthSurfHit: { point: THREE.Vector3; normal: THREE.Vector3 } | null = null;
  if (isOpenMouth && ext.beakStyle === 'none' && activeMouthPreCount > 0) {
    const preMouthEval = new SdfFieldEvaluator(prims, doc.blendSmoothness);
    const mouthDir = new THREE.Vector3(0, -0.08, 1).normalize();
    const preRayOrigin = new THREE.Vector3(0, mouthAnchorY, mouthAnchorZ + tipSkinPad);
    cachedMouthSurfHit = preMouthEval.projectPointToSurface(preRayOrigin, mouthDir, 24);

    if (ext.mouthRecessEnabled) {
      const ms = avgMouthPreSize;
      const mw = 0.048 * ms * avgMouthPreWidth;
      const mh = 0.038 * ms * avgMouthPreOpen;
      const dimplePt = cachedMouthSurfHit.point
        .clone()
        .addScaledVector(cachedMouthSurfHit.normal, -0.004);
      prims.push({
        kind: 'ellipsoid',
        op: 'sub',
        a: [dimplePt.x, dimplePt.y, dimplePt.z],
        b: [mw * 0.92, mh * 0.88, 0.026],
        startRadius: 0.02,
        midRadius: 0.02,
        endRadius: 0.02,
        curvature: 0,
        blendScale: 0.12,
        color: [0, 0, 0],
        boneA: headB.index,
      });
    }
  }

  // Tag any remaining tail/ear/horn/wing/whisker primitives that didn't explicitly set partKey or seamZone
  const tailStartIdx = prims.findIndex((p) => tailBones.some((tb) => tb.index === p.boneA));
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i];
    if (p.op === 'sub' || p.partKey || p.seamZone !== undefined) continue;
    if (tailStartIdx >= 0 && tailBones.some((tb) => tb.index === p.boneA)) {
      p.partKey = 'tail';
    } else if (p.boneA === headB.index) {
      // Ears, horns, or whiskers (all have boneA === headB.index and were added after muzzle)
      p.seamZone = 17;
    } else if (p.boneA === chestB.index) {
      // Wings
      p.seamZone = 19;
    }
  }

  // 4. Evaluate SDF & Polygonize Seamless Clay Mesh via Marching Cubes
  const evaluator = new SdfFieldEvaluator(prims, doc.blendSmoothness);
  const isFeatherCoat = ext.surfaceCoat.mode.startsWith('feathers');
  const isFurCoat = ext.surfaceCoat.mode.startsWith('fur');
  const needPartMasks = includeEditorGuides || isFurCoat || isFeatherCoat;
  const mcResult = polygonizeSdfToGeometry(evaluator, bones.length, resolution, needPartMasks);
  if (doc.sculptData && doc.sculptData.enabled) {
    applyMonsterSculptData(mcResult.geometry, doc.sculptData, resolution);
    if (doc.sculptData.boneOffsets && doc.sculptData.boneOffsets.length > 0) {
      const offsetMap = new Map(doc.sculptData.boneOffsets.map((o) => [o.boneName, o.delta]));
      root.updateMatrixWorld(true);
      const targetWorldByBone = new Map<THREE.Bone, THREE.Vector3>();
      for (const bone of bones) {
        if (bone.name === 'Hips') continue;
        const d = offsetMap.get(bone.name);
        if (d) {
          const wp = new THREE.Vector3();
          bone.getWorldPosition(wp);
          wp.x += d[0];
          wp.y += d[1];
          wp.z += d[2];
          targetWorldByBone.set(bone, wp);
        }
      }
      for (const bone of bones) {
        const targetWp = targetWorldByBone.get(bone);
        if (targetWp && bone.parent) {
          bone.parent.updateMatrixWorld(true);
          bone.position.copy(bone.parent.worldToLocal(targetWp.clone()));
        }
      }
    }
  }

  const excludedCoatBones = new Set<number>([
    lFootB.index,
    rFootB.index,
    ...(doc.handStyle === 'birdWing'
      ? (isFeatherCoat || isFurCoat ? [] : [lHandB.index, rHandB.index])
      : doc.handStyle === 'hoof'
        ? [lHandB.index, rHandB.index]
        : []),
  ]);

  const isBirdBelly = doc.handStyle === 'birdWing' || ext.beakStyle !== 'none';
  const bellyPatchShape: CharacterBellyPatchShape =
    doc.bellyPatchShape ?? (isBirdBelly ? 'chestBib' : 'oval');
  const bellyTopHeight = THREE.MathUtils.clamp(
    doc.bellyPatchTopHeight ?? (doc.presetId === 'storyOwl' ? 0.42 : isBirdBelly ? 0.22 : 0.05),
    -0.35,
    1.0
  );
  const bellyBottomReach = THREE.MathUtils.clamp(doc.bellyPatchBottomReach ?? 0.0, -0.35, 0.65);
  const bellyEdgeCrisp = THREE.MathUtils.clamp(doc.bellyPatchEdgeCrispness ?? 0.78, 0.0, 1.0);
  const yBottomDefault = spineBaseY - Math.min(0.022, doc.hips.length * 0.14);
  const bellyYBot =
    bellyBottomReach >= 0
      ? THREE.MathUtils.lerp(yBottomDefault, hipY - doc.hips.length * 0.05, bellyBottomReach / 0.65)
      : THREE.MathUtils.lerp(yBottomDefault, (spineBaseY + chestY) * 0.52, -bellyBottomReach / 0.35);
  const bellyYTopMidChest = chestY + doc.torso.length * 0.38;
  const bellyYTopUpperChest = Math.min(
    headCenterY - doc.head.midRadius * 0.48,
    Math.max(torsoSpineTopY + doc.torso.endRadius * 0.45, shoulderY + doc.upperArm.startRadius * 0.35)
  );
  const bellyYTop = Math.max(
    bellyYBot + 0.06,
    bellyTopHeight >= 0
      ? THREE.MathUtils.lerp(bellyYTopMidChest, bellyYTopUpperChest, bellyTopHeight)
      : THREE.MathUtils.lerp(bellyYTopMidChest, (spineBaseY + chestY) * 0.54, -bellyTopHeight / 0.35)
  );
  const bellyYMid = (bellyYBot + bellyYTop) * 0.5;
  const bellyHalfH = Math.max(0.035, (bellyYTop - bellyYBot) * 0.5);
  const bellyRxLocal = doc.belly.midRadius * (doc.belly.squashX ?? 1.12);
  const torsoRxLocal = Math.max(
    doc.torso.midRadius * (doc.torso.squashX ?? 1.24),
    doc.shoulderWidth * 0.72
  );
  const bellyRzLocal = doc.belly.midRadius * (doc.belly.squashZ ?? 0.92);
  const torsoRzLocal = doc.torso.midRadius * (doc.torso.squashZ ?? 0.86);
  const bellyBlendHalfW = THREE.MathUtils.lerp(0.026, 0.005, bellyEdgeCrisp);

  const evalBellyPatchMask = doc.bellyPatchEnabled
    ? (px: number, py: number, pz: number, nz?: number): number => {
        const nyPos = (py - bellyYMid) / bellyHalfH;
        const uY = THREE.MathUtils.clamp((py - bellyYBot) / Math.max(0.05, bellyYTop - bellyYBot), 0, 1);
        const chestBlend = THREE.MathUtils.smoothstep(
          py,
          spineBaseY,
          chestY + doc.torso.length * 0.55
        );
        const localBodyRx = THREE.MathUtils.lerp(bellyRxLocal, torsoRxLocal, chestBlend);
        const localBodyRz = THREE.MathUtils.lerp(bellyRzLocal, torsoRzLocal, chestBlend);

        let shapeMod = 1.0;
        let superPow = 2.0;
        if (bellyPatchShape === 'chestBib') {
          shapeMod = THREE.MathUtils.lerp(0.74, 1.18, THREE.MathUtils.smoothstep(uY, 0.18, 0.84));
          superPow = nyPos > 0 ? 2.35 : 1.95;
        } else if (bellyPatchShape === 'shield') {
          shapeMod = THREE.MathUtils.lerp(0.62, 1.24, THREE.MathUtils.smoothstep(uY, 0.12, 0.88));
          superPow = nyPos > 0 ? 2.65 : 1.75;
        } else if (bellyPatchShape === 'teardrop') {
          shapeMod = THREE.MathUtils.lerp(1.18, 0.64, THREE.MathUtils.smoothstep(uY, 0.08, 0.92));
          superPow = 2.0;
        } else if (bellyPatchShape === 'hourglass') {
          shapeMod = 1.08 - 0.30 * Math.exp(-Math.pow((uY - 0.44) / 0.18, 2));
          superPow = 2.05;
        }

        const maxW = Math.max(
          0.018,
          localBodyRx * (isBirdBelly ? 0.78 : 0.68) * bellyPatchWidthScale * shapeMod
        );
        const nxPos = Math.abs(px) / maxW;
        const ellipR = Math.pow(
          Math.pow(nxPos, superPow) + Math.pow(Math.abs(nyPos), superPow),
          1 / superPow
        );
        let distM = (ellipR - 1.0) * Math.min(maxW, bellyHalfH);
        const frontZMin = Math.max(0.008, localBodyRz * 0.06);
        if (pz < frontZMin) {
          distM = Math.max(distM, frontZMin - pz);
        }
        if (nz !== undefined && nz < 0.06) {
          distM = Math.max(distM, (0.06 - nz) * 0.08);
        }
        return 1.0 - THREE.MathUtils.smoothstep(distM, -bellyBlendHalfW, bellyBlendHalfW);
      }
    : undefined;

  const coatUsesCustomBellySurface =
    (isFurCoat || isFeatherCoat) &&
    ext.surfaceCoat.intensity > 0.05 &&
    ext.surfaceCoat.bellyFurEnabled !== false &&
    Boolean(ext.surfaceCoat.useBellyFurColor && ext.surfaceCoat.bellyFurColor);

  // Paint smooth analytical Chest & Belly Patch colors + sync seamZone 90 cleanly across Marching Cubes mesh
  if (evalBellyPatchMask) {
    const gPos = mcResult.geometry.attributes.position as THREE.BufferAttribute;
    const gNorm = mcResult.geometry.attributes.normal as THREE.BufferAttribute;
    const gCol = mcResult.geometry.attributes.color as THREE.BufferAttribute;
    const gSkinIdx = mcResult.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const sz = mcResult.seamZones;
    const bellySurfCol = new THREE.Color(
      coatUsesCustomBellySurface && ext.surfaceCoat.bellyFurColor
        ? ext.surfaceCoat.bellyFurColor
        : doc.bellyColor
    );
    const vCnt = gPos.count;
    for (let vi = 0; vi < vCnt; vi++) {
      if (excludedCoatBones.has(gSkinIdx.getX(vi))) continue;
      const vx = gPos.getX(vi);
      const vy = gPos.getY(vi);
      const vz = gPos.getZ(vi);
      const nz = gNorm.getZ(vi);
      const origZone = sz && vi < sz.length ? sz[vi] : -1;
      const isThroatZone = origZone === 90 && vy > bellyYTop - 0.015;
      const mask = isThroatZone ? 1.0 : evalBellyPatchMask(vx, vy, vz, nz);
      if (mask > 0.005) {
        const cr = gCol.getX(vi);
        const cg = gCol.getY(vi);
        const cb = gCol.getZ(vi);
        gCol.setXYZ(
          vi,
          cr + (bellySurfCol.r - cr) * mask,
          cg + (bellySurfCol.g - cg) * mask,
          cb + (bellySurfCol.b - cb) * mask
        );
      }
      if (sz && vi < sz.length) {
        if (mask >= 0.48) {
          sz[vi] = 90;
        } else if (origZone === 90 && !isThroatZone) {
          sz[vi] = -1;
        }
      }
    }
    gCol.needsUpdate = true;
  }

  // Build per-vertex fur undercoat mask (aFurCover) so bare zones (inner ear, eyeballs, excluded limbs, disabled muzzle/belly) stay clean
  if (isFurCoat || isFeatherCoat) {
    const gPos = mcResult.geometry.attributes.position as THREE.BufferAttribute;
    const gNorm = mcResult.geometry.attributes.normal as THREE.BufferAttribute;
    const gSkinIdx = mcResult.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const vCnt = gPos.count;
    const furCover = new Float32Array(vCnt);
    const pw = mcResult.partWeights;
    const sz = mcResult.seamZones;
    const muzOn = ext.surfaceCoat.muzzleFurEnabled !== false && (ext.surfaceCoat.muzzleFurLength ?? 0.3) > 0.02;
    const belOn = ext.surfaceCoat.bellyFurEnabled !== false && (ext.surfaceCoat.bellyFurLength ?? 1.0) > 0.02;
    const innerOn = Boolean(ext.surfaceCoat.innerEarFurEnabled) && (ext.surfaceCoat.earFurLengthScale ?? 0.26) > 0.015;
    const outerEarOn = (ext.surfaceCoat.earFurLengthScale ?? 0.26) > 0.015;
    const eyeSp = doc.eyeSpacing;
    const eyeYPos = headCenterY + doc.eyeHeight;
    const eyeR = Math.max(0.032, doc.eyeSize * 0.92);
    const eyeZ = baseHeadDepthZ;

    for (let vi = 0; vi < vCnt; vi++) {
      if (excludedCoatBones.has(gSkinIdx.getX(vi))) {
        furCover[vi] = 0;
        continue;
      }
      const zone = sz && vi < sz.length ? sz[vi] : -1;
      if (zone === 89 && !innerOn) {
        furCover[vi] = 0;
        continue;
      }
      if (zone === 88 && !outerEarOn) {
        furCover[vi] = 0.35;
        continue;
      }
      if (zone >= 100 && zone <= 104 && !muzOn) {
        furCover[vi] = 0;
        continue;
      }
      const isBellyMask = evalBellyPatchMask
        ? evalBellyPatchMask(gPos.getX(vi), gPos.getY(vi), gPos.getZ(vi), gNorm.getZ(vi)) >= 0.42
        : false;
      const isBellyZone = zone === 90 || isBellyMask;
      if (isBellyZone && !belOn) {
        furCover[vi] = 0;
        continue;
      }
      if (pw && vi * 15 + 14 < pw.length) {
        const wMuz = pw[vi * 15 + 3] / 255;
        if (!muzOn && wMuz > 0.32) {
          furCover[vi] = 0;
          continue;
        }
      }
      const nz = gNorm.getZ(vi);
      if (nz > 0.35) {
        const vx = gPos.getX(vi);
        const vy = gPos.getY(vi);
        const vz = gPos.getZ(vi);
        const dL = Math.hypot(vx - eyeSp, vy - eyeYPos, vz - eyeZ);
        const dR = Math.hypot(vx + eyeSp, vy - eyeYPos, vz - eyeZ);
        if (Math.min(dL, dR) < eyeR * 0.92) {
          furCover[vi] = 0;
          continue;
        }
      }
      furCover[vi] = isBellyZone ? 2.0 : 1.0;
    }
    mcResult.geometry.setAttribute('aFurCover', new THREE.BufferAttribute(furCover, 1));
  }

  const bodyMat = createClayMaterial(doc.materialFinish);
  const coatTextures = createSurfaceCoatTextures(ext.surfaceCoat);
  if (coatTextures) {
    if (ext.surfaceCoat.mode.startsWith('scales')) {
      bodyMat.map = coatTextures.map;
      bodyMat.bumpMap = coatTextures.bumpMap;
      bodyMat.bumpScale = coatTextures.bumpScale;
      bodyMat.roughnessMap = coatTextures.roughnessMap;
      bodyMat.roughness = 0.42;
      bodyMat.metalness = 0.08;
    } else {
      bodyMat.bumpMap = coatTextures.bumpMap;
      bodyMat.bumpScale = coatTextures.bumpScale * 0.55;
      bodyMat.roughnessMap = coatTextures.roughnessMap;
      bodyMat.roughness = 0.84;
      bodyMat.metalness = 0.0;

      // Bind-pose-space procedural velvety fur/feather undercoat so short/thin coats NEVER expose bare plastic patches
      if ((isFurCoat || isFeatherCoat) && ext.surfaceCoat.intensity > 0.05) {
        const useBellyFurUniform = Boolean(
          ext.surfaceCoat.useBellyFurColor && ext.surfaceCoat.bellyFurColor
        );
        const undercoatUniforms = {
          uFurTipColor: { value: new THREE.Color(ext.surfaceCoat.tipColor || '#FDE68A') },
          uFurTipBlend: { value: THREE.MathUtils.clamp(ext.surfaceCoat.tipBlend ?? 0.62, 0, 1) },
          uFurContrast: { value: THREE.MathUtils.clamp(ext.surfaceCoat.textureContrast ?? 1.0, 0.1, 1.5) },
          uFurScale: { value: THREE.MathUtils.clamp(ext.surfaceCoat.scaleSize ?? 1.0, 0.4, 2.2) },
          uFurBaseOverride: {
            value: new THREE.Color(ext.surfaceCoat.baseColor || doc.torso.color),
          },
          uFurUseBaseOverride: {
            value: ext.surfaceCoat.useCustomBaseColor ? 1.0 : 0.0,
          },
          uBellyUseCustom: {
            value: useBellyFurUniform ? 1.0 : 0.0,
          },
          uBellyBaseCol: {
            value: new THREE.Color(ext.surfaceCoat.bellyFurColor || doc.bellyColor),
          },
          uBellyTipCol: {
            value: new THREE.Color(
              ext.surfaceCoat.bellyFurTipColor || ext.surfaceCoat.bellyFurColor || doc.bellyColor
            ),
          },
        };
        bodyMat.onBeforeCompile = (shader) => {
          shader.uniforms.uFurTipColor = undercoatUniforms.uFurTipColor;
          shader.uniforms.uFurTipBlend = undercoatUniforms.uFurTipBlend;
          shader.uniforms.uFurContrast = undercoatUniforms.uFurContrast;
          shader.uniforms.uFurScale = undercoatUniforms.uFurScale;
          shader.uniforms.uFurBaseOverride = undercoatUniforms.uFurBaseOverride;
          shader.uniforms.uFurUseBaseOverride = undercoatUniforms.uFurUseBaseOverride;
          shader.uniforms.uBellyUseCustom = undercoatUniforms.uBellyUseCustom;
          shader.uniforms.uBellyBaseCol = undercoatUniforms.uBellyBaseCol;
          shader.uniforms.uBellyTipCol = undercoatUniforms.uBellyTipCol;
          shader.vertexShader = `
            attribute float aFurCover;
            varying vec3 vFurBindPos;
            varying float vFurCover;
            varying float vBellyPad;
            ${shader.vertexShader}
          `.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            vFurBindPos = position;
            vFurCover = clamp(aFurCover, 0.0, 1.0);
            vBellyPad = step(1.5, aFurCover);
            `
          );
          shader.fragmentShader = `
            uniform vec3 uFurTipColor;
            uniform float uFurTipBlend;
            uniform float uFurContrast;
            uniform float uFurScale;
            uniform vec3 uFurBaseOverride;
            uniform float uFurUseBaseOverride;
            uniform float uBellyUseCustom;
            uniform vec3 uBellyBaseCol;
            uniform vec3 uBellyTipCol;
            varying vec3 vFurBindPos;
            varying float vFurCover;
            varying float vBellyPad;

            float makerFurHash31(vec3 p) {
              p = fract(p * 0.1031);
              p += dot(p, p.yzx + 33.33);
              return fract((p.x + p.y) * p.z);
            }
            float makerFurNoise3(vec3 p) {
              vec3 i = floor(p);
              vec3 f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(mix(makerFurHash31(i), makerFurHash31(i + vec3(1.0, 0.0, 0.0)), f.x),
                    mix(makerFurHash31(i + vec3(0.0, 1.0, 0.0)), makerFurHash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                mix(mix(makerFurHash31(i + vec3(0.0, 0.0, 1.0)), makerFurHash31(i + vec3(1.0, 0.0, 1.0)), f.x),
                    mix(makerFurHash31(i + vec3(0.0, 1.0, 1.0)), makerFurHash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
                f.z
              );
            }
            ${shader.fragmentShader}
          `
            .replace(
              '#include <color_fragment>',
              `
              #include <color_fragment>
              if (vFurCover > 0.01) {
                vec3 fp = vFurBindPos * (118.0 / max(0.45, uFurScale));
                vec3 fiberCoord = vec3(fp.x * 2.1, fp.y * 0.48, fp.z * 2.1);
                float n1 = makerFurNoise3(fiberCoord);
                float n2 = makerFurNoise3(fiberCoord * 2.6 + vec3(7.1, 3.7, 5.3));
                float n3 = makerFurNoise3(fiberCoord * 5.2 + vec3(1.9, 11.3, 4.7));
                float strand = clamp(n1 * 0.52 + n2 * 0.30 + n3 * 0.18, 0.0, 1.0);
                vec3 bodyRoot = mix(diffuseColor.rgb, uFurBaseOverride, uFurUseBaseOverride * (1.0 - vBellyPad));
                vec3 rootBase = mix(bodyRoot, uBellyBaseCol, vBellyPad * uBellyUseCustom);
                vec3 activeTipColor = mix(uFurTipColor, uBellyTipCol, vBellyPad * uBellyUseCustom);
                vec3 shadowRoot = rootBase * mix(0.84, 0.66, clamp(uFurContrast, 0.0, 1.4));
                vec3 tipCol = mix(rootBase, activeTipColor, clamp(uFurTipBlend * 0.78, 0.0, 0.92));
                vec3 midFurFill = mix(rootBase * 0.88, tipCol, 0.42);
                float fiberT = smoothstep(0.18, 0.84, strand);
                vec3 furUndercoat = mix(shadowRoot, tipCol, fiberT * (0.65 + 0.35 * clamp(uFurContrast, 0.0, 1.4)));
                furUndercoat = mix(midFurFill, furUndercoat, 0.78);
                diffuseColor.rgb = mix(diffuseColor.rgb, furUndercoat, vFurCover);
              }
              `
            )
            .replace(
              '#include <lights_fragment_end>',
              `
              #include <lights_fragment_end>
              if (vFurCover > 0.01) {
                vec3 activeSheenColor = mix(uFurTipColor, uBellyTipCol, vBellyPad * uBellyUseCustom);
                float rimSheen = pow(1.0 - clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0), 2.4);
                reflectedLight.indirectDiffuse += activeSheenColor * (rimSheen * 0.14 * vFurCover);
              }
              `
            );
        };
      }
    }
  }
  const skinnedMesh = new THREE.SkinnedMesh(mcResult.geometry, bodyMat);
  skinnedMesh.name = 'OrganicBodyMesh';
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  root.add(skinnedMesh);

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.bind(skeleton);

  // Attach high-resolution sculpted animal/fantasy ears directly to headB.bone so they stay crisp,
  // watertight, and permanently locked to head/neck lowering at all preview & build resolutions
  const extraFurHosts: ExtraFurHostGeo[] = [];
  const earCentersWorld: THREE.Vector3[] = [];
  if (doc.earStyle !== 'none' && doc.earStyle !== 'human') {
    const eScale = doc.earSize;
    const hasInnerEar = doc.innerEarEnabled !== false;
    const innerDepth = THREE.MathUtils.clamp(doc.innerEarDepth ?? 0.42, 0, 1);
    const innerScale = THREE.MathUtils.clamp(doc.innerEarScale ?? 0.74, 0.25, 1.15);
    const inColHex = doc.innerEarColor || '#F9A8D4';

    ([-1, 1] as const).forEach((side) => {
      const earPlace = computeEarSidePlacement(doc.earStyle, side, doc, ext, headCenterY, headTopY);
      const focusCenterWorld = earPlace.rootPt.clone().add(earPlace.earCenterOffset);

      if (doc.earStyle === 'squirrelRound') {
        earCentersWorld.push(focusCenterWorld);
        const { geometry: earGeo, seamZones: earSeamZones } = buildSculptedRoundEarGeometry(
          eScale,
          doc.earColor,
          inColHex,
          hasInnerEar,
          innerDepth,
          innerScale,
          ext.surfaceCoat
        );
        const earMesh = new THREE.Mesh(earGeo, bodyMat);
        earMesh.name = side === 1 ? 'SculptedLeftRoundEar' : 'SculptedRightRoundEar';
        earMesh.userData.isSculptedEar = true;
        earMesh.position.copy(earPlace.rootPt).sub(headPos);
        earMesh.rotation.z = -side * doc.earTilt * 0.35;
        earMesh.rotation.y = side * 0.14;
        earMesh.castShadow = true;
        earMesh.receiveShadow = true;
        headB.bone.add(earMesh);
        earMesh.updateMatrixWorld(true);

        extraFurHosts.push({
          geometry: earGeo,
          boneIndex: headB.index,
          worldMatrix: earMesh.matrixWorld.clone(),
          seamZones: earSeamZones,
          earCenterWorld: focusCenterWorld,
        });
      } else if (doc.earStyle === 'antennae') {
        const antGeo = buildSculptedAntennaGeometry(
          side,
          eScale,
          doc.earTilt,
          doc.head.color,
          doc.earColor
        );
        const antMesh = new THREE.Mesh(antGeo, bodyMat);
        antMesh.name = side === 1 ? 'SculptedLeftAntenna' : 'SculptedRightAntenna';
        antMesh.userData.isSculptedEar = true;
        antMesh.position.copy(earPlace.rootPt).sub(headPos);
        antMesh.castShadow = true;
        antMesh.receiveShadow = true;
        headB.bone.add(antMesh);
        antMesh.updateMatrixWorld(true);
      } else if (isSculptedBladeEarStyle(doc.earStyle)) {
        earCentersWorld.push(focusCenterWorld);
        const { geometry: earGeo, seamZones: earSeamZones } = buildSculptedBladeEarGeometry(
          doc.earStyle,
          side,
          eScale,
          doc.earTilt,
          doc.earColor,
          inColHex,
          doc.extremityTipColor,
          hasInnerEar,
          innerDepth,
          innerScale,
          ext.surfaceCoat
        );
        const earMesh = new THREE.Mesh(earGeo, bodyMat);
        earMesh.name = side === 1 ? 'SculptedLeftEar' : 'SculptedRightEar';
        earMesh.userData.isSculptedEar = true;
        earMesh.position.copy(earPlace.rootPt).sub(headPos);
        earMesh.castShadow = true;
        earMesh.receiveShadow = true;
        headB.bone.add(earMesh);
        earMesh.updateMatrixWorld(true);

        extraFurHosts.push({
          geometry: earGeo,
          boneIndex: headB.index,
          worldMatrix: earMesh.matrixWorld.clone(),
          seamZones: earSeamZones,
          earCenterWorld: focusCenterWorld,
        });
      }
    });
  }

  // 4a. Attach sculpted clay layered wing feathers only when a 3D fur/feather coat is NOT active
  // (when a fur/feather coat is active, the SDF wing & flight feathers carry full skinned 3D feathers with zero bare clay bumps)
  const hasActiveFurOrFeatherCoat = (isFeatherCoat || isFurCoat) && ext.surfaceCoat.intensity > 0.05;
  if (doc.handStyle === 'birdWing' && !hasActiveFurOrFeatherCoat) {
    const colorizeWingGeo = (geo: THREE.BufferGeometry, hexColor: string) => {
      const col = new THREE.Color(hexColor);
      const count = geo.attributes.position.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geo;
    };

    const createSculptedFeatherMesh = (
      length: number,
      radiusX: number,
      radiusZ: number,
      hexColor: string
    ): THREE.Mesh => {
      const geo = new THREE.SphereGeometry(1, 14, 10);
      geo.scale(length * 0.5, radiusX, radiusZ);
      // Shift so feather root is at x=0 and blade extends along +x
      geo.translate(length * 0.42, 0, 0);
      colorizeWingGeo(geo, hexColor);
      const mesh = new THREE.Mesh(geo, bodyMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const hs = doc.handScale;
    const upperCol = doc.upperArm.color;
    const lowerCol = doc.lowerArm.color;
    const primaryTipCol = ext.wingTipColor || lowerCol;

    const attachFeatheredArmSide = (
      sideSign: 1 | -1,
      upperBone: THREE.Bone,
      lowerBone: THREE.Bone
    ) => {
      const upperVec = new THREE.Vector3().subVectors(
        sideSign === 1 ? lElbowPos : rElbowPos,
        sideSign === 1 ? lShoulderPos : rShoulderPos
      );
      const lowerVec = new THREE.Vector3().subVectors(
        sideSign === 1 ? lWristPos : rWristPos,
        sideSign === 1 ? lElbowPos : rElbowPos
      );
      const upperAngle = Math.atan2(upperVec.y, sideSign * upperVec.x);
      const lowerAngle = Math.atan2(lowerVec.y, sideSign * lowerVec.x);

      // Upper Wing Covert Group (attached to UpperArm bone so it animates with shoulder)
      const upperGroup = new THREE.Group();
      upperGroup.name = sideSign === 1 ? 'LeftWingArmUpperFeathers' : 'RightWingArmUpperFeathers';

      // Inner secondary flight feathers along lower edge of upper arm
      for (let s = 0; s < 3; s++) {
        const t = (s + 0.35) / 3;
        const secLen = THREE.MathUtils.lerp(0.115, 0.145, t) * hs;
        const secMesh = createSculptedFeatherMesh(secLen, 0.032 * hs, 0.017 * hs, upperCol);
        secMesh.scale.x = sideSign;
        secMesh.position.set(
          upperVec.x * t,
          upperVec.y * t - 0.042 * hs,
          -0.002 + s * 0.003
        );
        secMesh.rotation.z = sideSign * (upperAngle - THREE.MathUtils.lerp(0.68, 0.44, t));
        upperGroup.add(secMesh);
      }

      // Upper wing covert shingles overlapping across the front & top of the inner wing
      for (let c = 0; c < 4; c++) {
        const t = (c + 0.3) / 4;
        const covLen = THREE.MathUtils.lerp(0.088, 0.112, t) * hs;
        const covMesh = createSculptedFeatherMesh(covLen, 0.03 * hs, 0.018 * hs, upperCol);
        covMesh.scale.x = sideSign;
        covMesh.position.set(
          upperVec.x * t,
          upperVec.y * t - 0.012 * hs,
          0.015 + c * 0.002
        );
        covMesh.rotation.z = sideSign * (upperAngle - 0.25);
        covMesh.rotation.y = -sideSign * 0.12;
        upperGroup.add(covMesh);
      }
      upperBone.add(upperGroup);

      // Outer Wing Primary & Greater Covert Group (attached to LowerArm bone)
      const lowerGroup = new THREE.Group();
      lowerGroup.name = sideSign === 1 ? 'LeftWingArmLowerFeathers' : 'RightWingArmLowerFeathers';

      // 6 Fanned Primary & Outer Secondary Flight Feathers (Remiges) matching reference photo
      const primaryCount = 6;
      for (let p = 0; p < primaryCount; p++) {
        const frac = p / (primaryCount - 1); // 0 = longest top-outer primary, 1 = innermost lower primary
        const alongT = THREE.MathUtils.lerp(0.95, 0.12, frac);
        const fLen = THREE.MathUtils.lerp(0.215, 0.125, frac) * hs;
        const fWidth = THREE.MathUtils.lerp(0.036, 0.031, frac) * hs;
        const fThick = THREE.MathUtils.lerp(0.018, 0.016, frac) * hs;
        const fCol = frac < 0.5 ? primaryTipCol : lowerCol;
        const fMesh = createSculptedFeatherMesh(fLen, fWidth, fThick, fCol);
        fMesh.scale.x = sideSign;
        fMesh.position.set(
          lowerVec.x * alongT,
          lowerVec.y * alongT - THREE.MathUtils.lerp(0.004, 0.048, frac) * hs,
          0.006 - frac * 0.008
        );
        // Fan angles: outer primary sweeps outward & slightly up; lower primaries fan progressively downward
        const fanPitch = THREE.MathUtils.lerp(0.08, -0.62, frac);
        fMesh.rotation.z = sideSign * (lowerAngle + fanPitch);
        fMesh.rotation.y = -sideSign * 0.06;
        lowerGroup.add(fMesh);
      }

      // 5 Overlapping Greater Covert Feathers layered in front of the primaries
      for (let g = 0; g < 5; g++) {
        const frac = g / 4;
        const alongT = THREE.MathUtils.lerp(0.82, 0.1, frac);
        const gLen = THREE.MathUtils.lerp(0.118, 0.095, frac) * hs;
        const gMesh = createSculptedFeatherMesh(gLen, 0.029 * hs, 0.017 * hs, lowerCol);
        gMesh.scale.x = sideSign;
        gMesh.position.set(
          lowerVec.x * alongT,
          lowerVec.y * alongT - THREE.MathUtils.lerp(0.002, 0.024, frac) * hs,
          0.02 - frac * 0.003
        );
        const fanPitch = THREE.MathUtils.lerp(0.02, -0.42, frac);
        gMesh.rotation.z = sideSign * (lowerAngle + fanPitch);
        gMesh.rotation.y = -sideSign * 0.12;
        lowerGroup.add(gMesh);
      }

      // 4 Overlapping Median Covert Feathers along the upper-front wing contour
      for (let m = 0; m < 4; m++) {
        const frac = m / 3;
        const alongT = THREE.MathUtils.lerp(0.68, 0.08, frac);
        const mLen = THREE.MathUtils.lerp(0.092, 0.082, frac) * hs;
        const mMesh = createSculptedFeatherMesh(mLen, 0.027 * hs, 0.016 * hs, upperCol);
        mMesh.scale.x = sideSign;
        mMesh.position.set(
          lowerVec.x * alongT,
          lowerVec.y * alongT + 0.012 * hs,
          0.024 - frac * 0.002
        );
        mMesh.rotation.z = sideSign * (lowerAngle - 0.14 * frac);
        mMesh.rotation.y = -sideSign * 0.14;
        lowerGroup.add(mMesh);
      }

      lowerBone.add(lowerGroup);
    };

    attachFeatheredArmSide(1, lUpperArmB.bone, lLowerArmB.bone);
    attachFeatheredArmSide(-1, rUpperArmB.bone, rLowerArmB.bone);
  }

  // 4a-2. Subtle sculpted cream chest feather scallops on upper chest for smooth-clay bird characters
  if (!hasActiveFurOrFeatherCoat && doc.bellyPatchEnabled && (doc.handStyle === 'birdWing' || ext.beakStyle !== 'none')) {
    const chestScallopGroup = new THREE.Group();
    chestScallopGroup.name = 'BirdChestFeatherScallops';
    const creamCol = new THREE.Color(doc.bellyColor);
    const frontZ =
      Math.max(doc.belly.midRadius, doc.torso.midRadius) * (doc.belly.squashZ ?? 0.9) * 0.88;
    ([-1, 0, 1] as const).forEach((slot) => {
      const sGeo = new THREE.SphereGeometry(1, 12, 10);
      const rx = slot === 0 ? 0.032 : 0.027;
      const ry = slot === 0 ? 0.042 : 0.035;
      const rz = 0.014;
      sGeo.scale(rx, ry, rz);
      const count = sGeo.attributes.position.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = creamCol.r;
        colors[i * 3 + 1] = creamCol.g;
        colors[i * 3 + 2] = creamCol.b;
      }
      sGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const sMesh = new THREE.Mesh(sGeo, bodyMat);
      sMesh.position.set(
        slot * 0.036,
        -0.015 + Math.abs(slot) * 0.014,
        frontZ - Math.abs(slot) * 0.005
      );
      sMesh.rotation.z = slot * 0.24;
      sMesh.rotation.x = 0.16;
      chestScallopGroup.add(sMesh);
    });
    chestB.bone.add(chestScallopGroup);
  }

  // 4b. Attach layered Hair Studio object directly to Head Bone, conformed to headSdf
  const effectiveHeadTopY = Math.max(
    headTopY + doc.head.endRadius * 0.92,
    crownEndY + crownProf.endRadius * 0.88
  );
  const crownLocalY = effectiveHeadTopY - headCenterY;
  const headSdf = new SdfFieldEvaluator(headSdfPrims, doc.blendSmoothness);
  const layeredHair = buildLayeredHairGroup(
    doc,
    ext,
    crownLocalY,
    doc.head.midRadius * (doc.head.squashX ?? 1),
    doc.head.midRadius * (doc.head.squashZ ?? 1.04),
    {
      headSdf,
      headBonePos: headPos.clone(),
      headBotY,
      crownEndY,
      headForwardTilt: doc.headForwardTilt,
      crownOffsetZ: crownProf.offsetZ,
      eyeLocalY: doc.eyeHeight,
      eyeSpacing: doc.eyeSpacing,
      eyeRadius: doc.eyeSize * 0.82,
    }
  );
  if (layeredHair) {
    headB.bone.add(layeredHair);
  }

  // 4c. Attach bone-skinned 3D grass-style fur coat / scale shingles & dorsal spikes/quills
  buildSurfaceCoatAndSpikes(
    root,
    skeleton,
    bones,
    mcResult.geometry,
    mcResult.partWeights,
    ext.surfaceCoat,
    ext.spikes,
    headCenterY,
    headPos.z,
    excludedCoatBones,
    {
      eyeSpacing: doc.eyeSpacing,
      eyeHeight: doc.eyeHeight,
      eyeRadius: doc.eyeSize * 0.85,
      hasMuzzle,
      muzzleEndPt,
      eyeCenterZ: baseHeadDepthZ,
      mouthAnchorY,
      earCenters: earCentersWorld,
      earRadius: 0.064 * doc.earSize,
      bellyMainTopY: bellyYTop,
    },
    mcResult.seamZones,
    extraFurHosts,
    evaluator,
    evalBellyPatchMask
  );

  // 5. Surface-Mounted Facial Features (Parented to Head Bone)
  const eyelidsOut: BuiltCharacterAsset['eyelids'] = [];
  const headWorldInverse = new THREE.Matrix4().copy(headB.bone.matrixWorld).invert();
  const headWorldQ = new THREE.Quaternion();
  headB.bone.getWorldQuaternion(headWorldQ);
  const headWorldQInv = headWorldQ.clone().invert();

  const placeSurfaceHit = (
    proj: { point: THREE.Vector3; normal: THREE.Vector3 },
    object: THREE.Object3D,
    surfaceBias = 0.0,
    normalBlendForward = 0.45
  ) => {
    const finalWorldPos = proj.point.clone().addScaledVector(proj.normal, surfaceBias);
    const localPos = finalWorldPos.clone().applyMatrix4(headWorldInverse);
    object.position.copy(localPos);

    const blendedFwd = proj.normal
      .clone()
      .multiplyScalar(1 - normalBlendForward)
      .add(new THREE.Vector3(0, 0, normalBlendForward))
      .normalize();
    const qWorld = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), blendedFwd);
    object.quaternion.copy(headWorldQInv).multiply(qWorld);
    headB.bone.add(object);
  };

  const attachToHeadSurface = (
    worldAnchor: THREE.Vector3,
    outwardDir: THREE.Vector3,
    object: THREE.Object3D,
    surfaceBias = 0.0,
    normalBlendForward = 0.45
  ) => {
    const proj = evaluator.projectPointToSurface(worldAnchor, outwardDir, 20);
    placeSurfaceHit(proj, object, surfaceBias, normalBlendForward);
  };

  /**
   * Projects cranial eyes & eyebrows strictly from inside the skull outward so they land on the
   * cranium/brow socket and never get pulled down onto a protruding horse/fox muzzle tip.
   */
  const attachFromSkullInterior = (
    skullInteriorOrigin: THREE.Vector3,
    outwardDir: THREE.Vector3,
    fallbackExteriorOrigin: THREE.Vector3,
    object: THREE.Object3D,
    surfaceBias = 0.0,
    normalBlendForward = 0.45
  ) => {
    const hit = evaluator.projectOutwardFromInterior(skullInteriorOrigin, outwardDir, 0.65);
    if (hit) {
      placeSurfaceHit(hit, object, surfaceBias, normalBlendForward);
    } else {
      attachToHeadSurface(fallbackExteriorOrigin, outwardDir, object, surfaceBias, normalBlendForward);
    }
  };

  // Eyes (1..6) with independent Left / Right / Both sculpting
  interface EyeSlotSpec {
    side: 'left' | 'right' | 'center';
    xMult: number;
    ySizeOffset: number;
    scale: number;
  }
  const eyeSlots: EyeSlotSpec[] = [];
  if (doc.eyeCount === 1) {
    eyeSlots.push({ side: 'center', xMult: 0, ySizeOffset: 0, scale: 1.28 });
  } else if (doc.eyeCount === 2) {
    eyeSlots.push({ side: 'left', xMult: 1, ySizeOffset: 0, scale: 1 });
    eyeSlots.push({ side: 'right', xMult: -1, ySizeOffset: 0, scale: 1 });
  } else if (doc.eyeCount === 3) {
    eyeSlots.push({ side: 'left', xMult: 1, ySizeOffset: 0, scale: 1 });
    eyeSlots.push({ side: 'right', xMult: -1, ySizeOffset: 0, scale: 1 });
    eyeSlots.push({ side: 'center', xMult: 0, ySizeOffset: 1.45, scale: 0.85 });
  } else if (doc.eyeCount === 4) {
    eyeSlots.push({ side: 'left', xMult: 1, ySizeOffset: 0.55, scale: 0.95 });
    eyeSlots.push({ side: 'right', xMult: -1, ySizeOffset: 0.55, scale: 0.95 });
    eyeSlots.push({ side: 'left', xMult: 1.28, ySizeOffset: -0.9, scale: 0.72 });
    eyeSlots.push({ side: 'right', xMult: -1.28, ySizeOffset: -0.9, scale: 0.72 });
  } else {
    eyeSlots.push({ side: 'left', xMult: 0.82, ySizeOffset: 0.65, scale: 0.88 });
    eyeSlots.push({ side: 'right', xMult: -0.82, ySizeOffset: 0.65, scale: 0.88 });
    eyeSlots.push({ side: 'left', xMult: 1.42, ySizeOffset: -0.15, scale: 0.68 });
    eyeSlots.push({ side: 'right', xMult: -1.42, ySizeOffset: -0.15, scale: 0.68 });
    eyeSlots.push({ side: 'left', xMult: 0.72, ySizeOffset: -0.95, scale: 0.6 });
    eyeSlots.push({ side: 'right', xMult: -0.72, ySizeOffset: -0.95, scale: 0.6 });
  }

  const catchlightMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
  });
  const createEyeMaterials = (cfg: CharacterEyeSideConfig) => ({
    scleraMat: new THREE.MeshStandardMaterial({
      color: cfg.scleraColor,
      roughness: 0.18,
      metalness: 0.02,
    }),
    irisMat: new THREE.MeshStandardMaterial({
      color: cfg.irisColor,
      roughness: 0.25,
      metalness: 0.05,
      emissive: cfg.pupilStyle === 'glow' ? new THREE.Color(cfg.irisColor) : new THREE.Color('#000000'),
      emissiveIntensity: cfg.pupilStyle === 'glow' ? 0.55 : 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
    pupilMat: new THREE.MeshStandardMaterial({
      color: doc.pupilColor,
      roughness: 0.12,
      metalness: 0.02,
      emissive: cfg.pupilStyle === 'glow' ? new THREE.Color(doc.pupilColor) : new THREE.Color('#000000'),
      emissiveIntensity: cfg.pupilStyle === 'glow' ? 0.9 : 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
    botLidMat: new THREE.MeshStandardMaterial({
      color: cfg.eyelidColor,
      roughness: doc.materialFinish === 'glossySlime' ? 0.18 : 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
    }),
    topLidMat: new THREE.MeshStandardMaterial({
      color: cfg.eyelidColor,
      roughness: doc.materialFinish === 'glossySlime' ? 0.18 : 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -10,
    }),
  });
  const leftEyeMats = createEyeMaterials(ext.eyeSideConfig.left);
  const rightEyeMats = ext.eyeSideConfig.mirrorSides
    ? leftEyeMats
    : createEyeMaterials(ext.eyeSideConfig.right);

  const browRidgeMat = ext.browRidgeEnabled
    ? (() => {
        const m = createClayMaterial(doc.materialFinish);
        if (coatTextures) {
          if (ext.surfaceCoat.mode.startsWith('scales')) {
            m.map = coatTextures.map;
            m.bumpMap = coatTextures.bumpMap;
            m.bumpScale = coatTextures.bumpScale;
            m.roughnessMap = coatTextures.roughnessMap;
            m.roughness = 0.42;
            m.metalness = 0.08;
          } else {
            m.bumpMap = coatTextures.bumpMap;
            m.bumpScale = coatTextures.bumpScale * 0.55;
            m.roughnessMap = coatTextures.roughnessMap;
            m.roughness = 0.84;
            m.metalness = 0.0;
          }
        }
        return m;
      })()
    : null;
  const bodyBoundsMinY = mcResult.geometry.boundingBox?.min.y ?? 0;

  eyeSlots.forEach((slot, idx) => {
    const isRight = slot.side === 'right';
    const sideCfg =
      slot.side === 'center'
        ? ext.eyeSideConfig.left.enabled
          ? ext.eyeSideConfig.left
          : ext.eyeSideConfig.right
        : isRight
          ? ext.eyeSideConfig.right
          : ext.eyeSideConfig.left;
    if (slot.side === 'center') {
      if (!ext.eyeSideConfig.left.enabled && !ext.eyeSideConfig.right.enabled) return;
    } else if (!sideCfg.enabled) {
      return;
    }

    const mats = isRight ? rightEyeMats : leftEyeMats;
    const epX = slot.xMult * sideCfg.spacing;
    const epY = headCenterY + sideCfg.height + slot.ySizeOffset * sideCfg.size;
    const eyeDepthEmbedFrac = THREE.MathUtils.lerp(0.22, 0.55, sideCfg.flatness);

    const eyeSocket = new THREE.Group();
    eyeSocket.name = `CharEye_${idx}`;

    const r = sideCfg.size * slot.scale;
    const scaledEyeFrame = new THREE.Group();
    scaledEyeFrame.scale.set(r * sideCfg.aspectX, r * sideCfg.aspectY, r * sideCfg.flatness);
    eyeSocket.add(scaledEyeFrame);

    // Concentric sphere stack (1.000 < 1.020 < 1.036 < 1.050 < 1.068 < 1.088)
    // Uniform scaling preserves strict containment for any eye size, aspect, or flatness.
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mats.scleraMat);
    eyeball.name = `CharEyeSclera_${idx}`;
    eyeball.castShadow = false;
    scaledEyeFrame.add(eyeball);

    // Inner gaze group so pupil + iris + catchlights shift smoothly across the sclera dome
    const gazeFrame = new THREE.Group();
    gazeFrame.name = `CharEye_${idx}_GazeFrame`;
    gazeFrame.rotation.order = 'YXZ';
    const px = THREE.MathUtils.clamp(sideCfg.pupilOffsetX ?? 0, -0.45, 0.45);
    const py = THREE.MathUtils.clamp(sideCfg.pupilOffsetY ?? 0, -0.45, 0.45);
    const yawSideSign = slot.xMult < 0 ? -1 : 1;
    gazeFrame.rotation.y = yawSideSign * px * 0.62;
    gazeFrame.rotation.x = -py * 0.52;
    scaledEyeFrame.add(gazeFrame);

    const irisRadius = THREE.MathUtils.clamp(sideCfg.pupilSize * 1.28, 0.24, 0.88);
    const iris = new THREE.Mesh(
      createConformingSphereDiscGeometry(irisRadius, irisRadius, 1.02, 32, 10),
      mats.irisMat
    );
    gazeFrame.add(iris);

    const pScale = THREE.MathUtils.clamp(sideCfg.pupilSize * 0.78, 0.18, 0.75);
    const pupilRx =
      sideCfg.pupilStyle === 'catSlit'
        ? pScale * 0.32
        : sideCfg.pupilStyle === 'oval'
          ? pScale * 0.75
          : pScale;
    const pupilRy =
      sideCfg.pupilStyle === 'catSlit' || sideCfg.pupilStyle === 'oval'
        ? Math.min(irisRadius * 0.92, pScale * 1.15)
        : pScale;
    const pupil = new THREE.Mesh(
      createConformingSphereDiscGeometry(pupilRx, pupilRy, 1.036, 32, 8),
      mats.pupilMat
    );
    gazeFrame.add(pupil);

    const specMainRadius = THREE.MathUtils.clamp(irisRadius * 0.22, 0.075, 0.155);
    const specMainDist = THREE.MathUtils.clamp(irisRadius * 0.62, 0.16, 0.44);
    const specMain = new THREE.Mesh(
      createConformingSphereDiscGeometry(
        specMainRadius,
        specMainRadius,
        1.05,
        18,
        4,
        specMainDist * 0.635,
        specMainDist * 0.772
      ),
      catchlightMat
    );
    gazeFrame.add(specMain);
    if (sideCfg.pupilStyle === 'starry') {
      const specSubRadius = THREE.MathUtils.clamp(irisRadius * 0.13, 0.045, 0.09);
      const specSubDist = THREE.MathUtils.clamp(irisRadius * 0.56, 0.14, 0.35);
      const specSub = new THREE.Mesh(
        createConformingSphereDiscGeometry(
          specSubRadius,
          specSubRadius,
          1.05,
          14,
          3,
          -specSubDist * 0.678,
          -specSubDist * 0.735
        ),
        catchlightMat
      );
      gazeFrame.add(specSub);
    }

    if (sideCfg.eyelidEnabled) {
      const topMinOpen = -Math.PI * 0.44;
      const topMaxClose = Math.PI * 0.5;
      const restFrac = THREE.MathUtils.clamp(sideCfg.eyelidRestHeight, 0, 1);

      // Wrapper group rotates the entire eyelid assembly (top + bottom lids together) around Z without fighting blink animation
      const eyelidFrame = new THREE.Group();
      eyelidFrame.name = `CharEye_${idx}_EyelidRotate`;
      const lidTiltSideSign = slot.side === 'center' ? 1 : slot.xMult >= 0 ? -1 : 1;
      eyelidFrame.rotation.z = THREE.MathUtils.degToRad(
        THREE.MathUtils.clamp(sideCfg.eyelidTiltDeg ?? 0, -45, 45) * lidTiltSideSign
      );
      scaledEyeFrame.add(eyelidFrame);

      const topLidPivot = new THREE.Group();
      topLidPivot.name = `CharEye_${idx}_EyelidTop`;
      topLidPivot.rotation.x = THREE.MathUtils.lerp(topMinOpen, topMaxClose, restFrac);
      topLidPivot.userData = {
        eyelidRole: 'top',
        restClosedFrac: restFrac,
        minOpenRad: topMinOpen,
        maxCloseRad: topMaxClose,
        autoBlink: doc.autoBlink,
      };
      const topLidShell = new THREE.Mesh(
        new THREE.SphereGeometry(1.088, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.5),
        mats.topLidMat
      );
      topLidShell.castShadow = false;
      topLidPivot.add(topLidShell);
      eyelidFrame.add(topLidPivot);
      eyelidsOut.push({
        node: topLidPivot,
        role: 'top',
        minOpenRad: topMinOpen,
        maxCloseRad: topMaxClose,
        restClosedFrac: restFrac,
      });

      if (sideCfg.eyelidLowerEnabled) {
        const botMinOpen = Math.PI * 0.46;
        const botMaxClose = -Math.PI * 0.02;
        const botRestFrac = restFrac * 0.35;
        const botLidPivot = new THREE.Group();
        botLidPivot.name = `CharEye_${idx}_EyelidBottom`;
        botLidPivot.rotation.x = THREE.MathUtils.lerp(botMinOpen, botMaxClose, botRestFrac);
        botLidPivot.userData = {
          eyelidRole: 'bottom',
          restClosedFrac: botRestFrac,
          minOpenRad: botMinOpen,
          maxCloseRad: botMaxClose,
          autoBlink: doc.autoBlink,
        };
        const botLidShell = new THREE.Mesh(
          new THREE.SphereGeometry(1.068, 32, 20, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
          mats.botLidMat
        );
        botLidPivot.add(botLidShell);
        eyelidFrame.add(botLidPivot);
        eyelidsOut.push({
          node: botLidPivot,
          role: 'bottom',
          minOpenRad: botMinOpen,
          maxCloseRad: botMaxClose,
          restClosedFrac: botRestFrac,
        });
      }
    }

    const skullTopRef = Math.max(
      headTopY + doc.head.endRadius * 0.45,
      crownEndY + crownProf.endRadius * 0.35
    );
    const skullOrigin = new THREE.Vector3(
      epX * 0.18,
      THREE.MathUtils.clamp(epY, headBotY + 0.02, skullTopRef) * 0.55 + headCenterY * 0.45,
      doc.headForwardTilt - doc.head.midRadius * 0.08
    );
    const skullTarget = new THREE.Vector3(epX, epY, baseHeadDepthZ);
    const rayDir = skullTarget.clone().sub(skullOrigin).normalize();
    const fallbackOrigin = new THREE.Vector3(epX, epY, baseHeadDepthZ + 0.035);
    const bias = r * sideCfg.flatness * (1 - eyeDepthEmbedFrac * 1.35) + sideCfg.depthOffset;
    const highEyeBlendFwd =
      epY > headTopY
        ? THREE.MathUtils.lerp(
            0.45,
            0.74,
            THREE.MathUtils.clamp((epY - headTopY) / Math.max(0.08, doc.head.endRadius), 0, 1)
          )
        : 0.45;
    const eyeHit = evaluator.projectOutwardFromInterior(skullOrigin, rayDir, 0.65);
    if (eyeHit) {
      if (epY > eyeHit.point.y + 0.008) {
        eyeHit.point.y += (epY - eyeHit.point.y) * 0.85;
      }
      placeSurfaceHit(eyeHit, eyeSocket, bias, highEyeBlendFwd);
    } else {
      attachToHeadSurface(fallbackOrigin, rayDir, eyeSocket, bias, highEyeBlendFwd);
    }

    // High-resolution sculpted supraorbital brow ridge hugging this eye's exact contour & tapering into the head
    if (ext.browRidgeEnabled && browRidgeMat && (ext.browRidgeApplyAllEyes || idx < 2)) {
      const browSideCfg =
        slot.side === 'right'
          ? ext.browRidgeSideConfig.right
          : slot.side === 'left'
            ? ext.browRidgeSideConfig.left
            : ext.browRidgeSideConfig.left.enabled
              ? ext.browRidgeSideConfig.left
              : ext.browRidgeSideConfig.right;
      const shouldRenderBrow =
        slot.side === 'center'
          ? ext.browRidgeSideConfig.left.enabled || ext.browRidgeSideConfig.right.enabled
          : browSideCfg.enabled;
      if (shouldRenderBrow) {
        const browMesh = buildSculptedBrowRidgeMesh({
          slotSide: slot.side,
          r,
          ex: r * sideCfg.aspectX,
          ey: r * sideCfg.aspectY,
          ez: r * sideCfg.flatness,
          eyelidEnabled: sideCfg.eyelidEnabled,
          cfg: browSideCfg,
          headColorHex: doc.head.color,
          eyeSocket,
          headWorldInverse,
          headInteriorCenter: headPos,
          evaluator,
          boundsMinY: bodyBoundsMinY,
          material: browRidgeMat,
          slotIndex: idx,
        });
        if (browMesh) {
          headB.bone.add(browMesh);
        }
      }
    }
  });

  // Eyebrows (with brow spacing + independent Left / Right / Both controls + rounded end caps)
  if (doc.eyebrowEnabled) {
    const browSlots: { side: 'left' | 'right' | 'center'; xSign: number; yOffsetMult: number }[] =
      doc.eyeCount === 1
        ? [{ side: 'center', xSign: 0, yOffsetMult: 0 }]
        : doc.eyeCount === 4
          ? [
              { side: 'left', xSign: 1, yOffsetMult: 0.55 },
              { side: 'right', xSign: -1, yOffsetMult: 0.55 },
            ]
          : doc.eyeCount === 6
            ? [
                { side: 'left', xSign: 1, yOffsetMult: 0.65 },
                { side: 'right', xSign: -1, yOffsetMult: 0.65 },
              ]
            : [
                { side: 'left', xSign: 1, yOffsetMult: 0 },
                { side: 'right', xSign: -1, yOffsetMult: 0 },
              ];

    browSlots.forEach((slot, bIdx) => {
      const browCfg =
        slot.side === 'right'
          ? ext.eyebrowSideConfig.right
          : slot.side === 'left'
            ? ext.eyebrowSideConfig.left
            : ext.eyebrowSideConfig.left.enabled
              ? ext.eyebrowSideConfig.left
              : ext.eyebrowSideConfig.right;
      if (slot.side === 'center') {
        if (!ext.eyebrowSideConfig.left.enabled && !ext.eyebrowSideConfig.right.enabled) return;
      } else if (!browCfg.enabled) {
        return;
      }

      const eyeRef =
        slot.side === 'right' ? ext.eyeSideConfig.right : ext.eyeSideConfig.left;
      const eyeRefY = headCenterY + eyeRef.height + slot.yOffsetMult * eyeRef.size;
      const browX = slot.xSign * browCfg.spacing;
      const browY = eyeRefY + eyeRef.size * eyeRef.aspectY + browCfg.height;

      const browMat = new THREE.MeshStandardMaterial({
        color: browCfg.color,
        roughness: 0.65,
        metalness: 0.02,
      });
      const exprTilt = expressionTiltOffset(browCfg.expression);
      const browGroup = new THREE.Group();
      browGroup.name = `CharEyebrow_${bIdx}`;
      const browMeshGroup = createArchBrowGroup(
        browCfg.width,
        browCfg.arch * 0.028,
        browCfg.thickness,
        browMat
      );
      const sideSign = slot.side === 'center' ? 0 : slot.xSign >= 0 ? -1 : 1;
      browMeshGroup.rotation.z = THREE.MathUtils.degToRad((browCfg.tiltDeg + exprTilt) * sideSign);
      browGroup.add(browMeshGroup);

      const browSkullTop = Math.max(
        headTopY + doc.head.endRadius * 0.55,
        crownEndY + crownProf.endRadius * 0.45
      );
      const browSkullOrigin = new THREE.Vector3(
        browX * 0.18,
        THREE.MathUtils.clamp(browY, headBotY + 0.04, browSkullTop) * 0.55 +
          headCenterY * 0.45,
        doc.headForwardTilt - doc.head.midRadius * 0.08
      );
      const browTarget = new THREE.Vector3(browX, browY, baseHeadDepthZ);
      const browRayDir = browTarget.clone().sub(browSkullOrigin).normalize();
      const browFallbackOrigin = new THREE.Vector3(browX, browY, baseHeadDepthZ + 0.035);
      const highBrowBlendFwd =
        browY > headTopY
          ? THREE.MathUtils.lerp(
              0.45,
              0.74,
              THREE.MathUtils.clamp((browY - headTopY) / Math.max(0.08, doc.head.endRadius), 0, 1)
            )
          : 0.45;
      const browHit = evaluator.projectOutwardFromInterior(browSkullOrigin, browRayDir, 0.65);
      if (browHit) {
        if (browY > browHit.point.y + 0.008) {
          browHit.point.y += (browY - browHit.point.y) * 0.85;
        }
        placeSurfaceHit(browHit, browGroup, browCfg.thickness * 0.9, highBrowBlendFwd);
      } else {
        attachToHeadSurface(
          browFallbackOrigin,
          browRayDir,
          browGroup,
          browCfg.thickness * 0.9,
          highBrowBlendFwd
        );
      }
    });
  }

  // Beak (when beakStyle !== 'none')
  if (ext.beakStyle !== 'none') {
    const beakGroup = buildBeakGroup(ext);
    const beakY = headCenterY - doc.head.midRadius * 0.16 + ext.beakPosY;
    const rayOrigin = new THREE.Vector3(0, beakY, baseHeadDepthZ + 0.14);
    attachToHeadSurface(rayOrigin, new THREE.Vector3(0, -0.05, 1).normalize(), beakGroup, -0.008, 0.7);
  }

  // Shapeable Nose (when noseStyle !== 'none')
  const noseAnchorY =
    (hasMuzzle ? muzzleEndPt.y + muzzleCfg.segments[4].ry * 0.25 : headCenterY - 0.015) +
    ext.noseOffsetY;
  const noseAnchorZ =
    (hasMuzzle ? muzzleEndPt.z + tipSkinPad : baseHeadDepthZ + 0.14) + ext.noseOffsetZ;
  const noseRayOrigin = new THREE.Vector3(0, noseAnchorY, noseAnchorZ);
  const noseProj = evaluator.projectPointToSurface(
    noseRayOrigin,
    new THREE.Vector3(0, 0.06, 1).normalize(),
    20
  );
  if (ext.noseStyle !== 'none') {
    const noseGroup = buildNoseGroup(ext);
    const bias = ext.noseStyle === 'flatButton' ? 0.004 : -0.002;
    placeSurfaceHit(noseProj, noseGroup, bias, 0.55);
  }

  // Separate Movable Surface-Hugging Nostrils (Horses, Moose, Dragons, Lizards)
  if (ext.nostrilsEnabled) {
    const rimMat = new THREE.MeshStandardMaterial({
      color: hasMuzzle ? muzzleCfg.color : doc.head.color,
      roughness: 0.6,
      metalness: 0.02,
    });
    const pitMat = new THREE.MeshBasicMaterial({ color: ext.nostrilColor });
    const ang = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(ext.nostrilSideAngleDeg, 4, 92));
    const ns = ext.nostrilSize;

    // Position centerline inside the muzzle near the front tip (adjustable forward/back & up/down)
    const axisZ =
      (hasMuzzle ? muzzleEndPt.z - muzzleCfg.length * 0.16 : baseHeadDepthZ * 0.55) +
      ext.nostrilForwardOffset;
    const axisY =
      (hasMuzzle ? muzzleEndPt.y : headCenterY - doc.head.midRadius * 0.12) +
      ext.nostrilHeightOffset;
    const centerPt = new THREE.Vector3(0, axisY, axisZ);

    ([-1, 1] as const).forEach((side) => {
      const nostrilGroup = new THREE.Group();
      nostrilGroup.name = `CharNostril_${side > 0 ? 'L' : 'R'}`;

      const rx =
        ext.nostrilStyle === 'slit'
          ? 0.0048 * ns
          : ext.nostrilStyle === 'teardrop'
          ? 0.0075 * ns
          : 0.0085 * ns;
      const ry =
        ext.nostrilStyle === 'slit'
          ? 0.0125 * ns
          : ext.nostrilStyle === 'teardrop'
          ? 0.0115 * ns
          : 0.0085 * ns;

      const rim = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), rimMat);
      rim.scale.set(rx * 1.42, ry * 1.38, 0.0055 * ns);
      nostrilGroup.add(rim);

      const pit = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), pitMat);
      pit.scale.set(rx, ry, 0.003 * ns);
      pit.position.z = 0.0042 * ns;
      if (ext.nostrilStyle === 'teardrop') {
        pit.rotation.z = side * 0.25;
      }
      nostrilGroup.add(pit);

      // Ray starts inside muzzle centerline and marches outward at +/- ang to kiss the exact surface normal!
      const dir = new THREE.Vector3(side * Math.sin(ang), 0.12, Math.cos(ang)).normalize();
      attachFromSkullInterior(centerPt, dir, centerPt, nostrilGroup, 0.001, 0.12);
    });
  }

  // Mouth (Closed curves with rounded ends OR Open inset black cavity with tongue & teeth + Left/Right/Both controls)
  const leftMouth = ext.mouthSideConfig.left;
  const rightMouth = ext.mouthSideConfig.right;
  const mouthFallbackProj =
    cachedMouthSurfHit ??
    evaluator.projectPointToSurface(
      new THREE.Vector3(0, mouthAnchorY, mouthAnchorZ + tipSkinPad),
      new THREE.Vector3(0, -0.08, 1).normalize(),
      20
    );
  const activeMouthCountPre = (leftMouth.enabled ? 1 : 0) + (rightMouth.enabled ? 1 : 0);
  const mouthCenterAvgOffsetY =
    activeMouthCountPre === 2
      ? (leftMouth.offsetY + rightMouth.offsetY) * 0.5
      : leftMouth.enabled
        ? leftMouth.offsetY
        : rightMouth.enabled
          ? rightMouth.offsetY
          : ext.mouthOffsetY;
  const mouthCenterAvgOffsetZ =
    activeMouthCountPre === 2
      ? (leftMouth.offsetZ + rightMouth.offsetZ) * 0.5
      : leftMouth.enabled
        ? leftMouth.offsetZ
        : rightMouth.enabled
          ? rightMouth.offsetZ
          : ext.mouthOffsetZ;
  const mouthCenterAvgTiltDeg =
    activeMouthCountPre === 2
      ? (leftMouth.tiltDeg + rightMouth.tiltDeg) * 0.5
      : leftMouth.enabled
        ? leftMouth.tiltDeg
        : rightMouth.enabled
          ? rightMouth.tiltDeg
          : ext.mouthTiltDeg;
  const mouthAvgWidth =
    activeMouthCountPre === 2
      ? (leftMouth.widthScale + rightMouth.widthScale) * 0.5
      : leftMouth.enabled
        ? leftMouth.widthScale
        : rightMouth.enabled
          ? rightMouth.widthScale
          : ext.mouthWidthScale;
  const mouthAvgSize =
    activeMouthCountPre === 2
      ? (leftMouth.size + rightMouth.size) * 0.5
      : leftMouth.enabled
        ? leftMouth.size
        : rightMouth.enabled
          ? rightMouth.size
          : doc.mouthSize;

  if (doc.mouthStyle !== 'none' && doc.mouthStyle !== 'beak' && (leftMouth.enabled || rightMouth.enabled)) {
    const activeMouthCount = (leftMouth.enabled ? 1 : 0) + (rightMouth.enabled ? 1 : 0);
    const ms =
      activeMouthCount === 2
        ? (leftMouth.size + rightMouth.size) * 0.5
        : leftMouth.enabled
          ? leftMouth.size
          : rightMouth.size;
    const avgOffsetY =
      activeMouthCount === 2
        ? (leftMouth.offsetY + rightMouth.offsetY) * 0.5
        : leftMouth.enabled
          ? leftMouth.offsetY
          : rightMouth.offsetY;
    const avgOffsetZ =
      activeMouthCount === 2
        ? (leftMouth.offsetZ + rightMouth.offsetZ) * 0.5
        : leftMouth.enabled
          ? leftMouth.offsetZ
          : rightMouth.offsetZ;
    const avgTiltDeg =
      activeMouthCount === 2
        ? (leftMouth.tiltDeg + rightMouth.tiltDeg) * 0.5
        : leftMouth.enabled
          ? leftMouth.tiltDeg
          : rightMouth.tiltDeg;

    const mouthGroup = new THREE.Group();
    mouthGroup.name = 'CharMouth';
    const manualTilt = THREE.MathUtils.degToRad(avgTiltDeg);

    if (isOpenMouth) {
      const openG = buildOpenMouthGroup(ext, ms, hasMuzzle);
      openG.rotation.x = manualTilt;
      mouthGroup.add(openG);
      const baseSurfaceBias = ext.mouthRecessEnabled ? -0.002 : 0.0005;
      const totalBias = baseSurfaceBias + avgOffsetZ;
      if (cachedMouthSurfHit) {
        placeSurfaceHit(cachedMouthSurfHit, mouthGroup, totalBias, 0.08);
      } else {
        const rayOrigin = new THREE.Vector3(0, mouthAnchorY, mouthAnchorZ + tipSkinPad);
        attachToHeadSurface(rayOrigin, new THREE.Vector3(0, -0.08, 1).normalize(), mouthGroup, totalBias, 0.08);
      }
    } else {
      const leftMat = new THREE.MeshStandardMaterial({
        color: leftMouth.color,
        roughness: 0.48,
        metalness: 0.02,
      });
      const rightMat =
        leftMouth.color === rightMouth.color
          ? leftMat
          : new THREE.MeshStandardMaterial({
              color: rightMouth.color,
              roughness: 0.48,
              metalness: 0.02,
            });
      const lS = leftMouth.size;
      const rS = rightMouth.size;
      const lW = leftMouth.widthScale;
      const rW = rightMouth.widthScale;
      const lDy = leftMouth.offsetY - avgOffsetY;
      const rDy = rightMouth.offsetY - avgOffsetY;
      const lDz = leftMouth.offsetZ - avgOffsetZ;
      const rDz = rightMouth.offsetZ - avgOffsetZ;
      const asymTiltDiff = leftMouth.tiltDeg - rightMouth.tiltDeg;
      const lCornerTiltY = Math.sin(THREE.MathUtils.degToRad(asymTiltDiff * 0.5)) * 0.024;
      const rCornerTiltY = -lCornerTiltY;

      const isWideLine = doc.mouthStyle === 'wideLine';
      const muzzleFrontHalfW = hasMuzzle
        ? Math.max(muzzleCfg.segments[3].rx, muzzleCfg.segments[4].rx, 0.082) * 1.04
        : doc.head.midRadius * (doc.head.squashX ?? 1.0) * 0.72;
      const closedBaseW = isWideLine ? muzzleFrontHalfW : 0.048;
      const needsSurfaceWrap = isWideLine || Math.max(lW, rW) > 1.22;

      const rayOrigin = new THREE.Vector3(0, mouthAnchorY, mouthAnchorZ + tipSkinPad);
      const mouthRefProj = evaluator.projectPointToSurface(
        rayOrigin,
        new THREE.Vector3(0, -0.08, 1).normalize(),
        20
      );
      placeSurfaceHit(mouthRefProj, mouthGroup, 0.003 + avgOffsetZ, 0.14);
      const curveHolder = new THREE.Group();
      curveHolder.rotation.x = manualTilt;
      mouthGroup.add(curveHolder);
      mouthGroup.updateMatrixWorld(true);
      curveHolder.updateMatrixWorld(true);
      const holderWorldMat = curveHolder.matrixWorld.clone();
      const holderWorldInv = holderWorldMat.clone().invert();

      let interiorCore = mouthRefProj.point
        .clone()
        .addScaledVector(mouthRefProj.normal, -(hasMuzzle ? Math.min(muzzleCfg.length * 0.55, 0.065) : doc.head.midRadius * 0.45));
      if (evaluator.evaluate(interiorCore.x, interiorCore.y, interiorCore.z) >= -0.004) {
        interiorCore = new THREE.Vector3(0, headCenterY, doc.headForwardTilt);
      }

      const wrapLocalCurvePts = (ctrlPts: THREE.Vector3[]): THREE.Vector3[] => {
        if (!needsSurfaceWrap || ctrlPts.length < 2) return ctrlPts;
        const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.45);
        const samples = 15;
        const wrapped: THREE.Vector3[] = [];
        const cheekCenterZ = doc.headForwardTilt + (doc.head.squashZ ?? 1.04) * doc.head.midRadius * 0.15;
        for (let i = 0; i <= samples; i++) {
          const lp = curve.getPoint(i / samples);
          // When mouth extends past front muzzle half-width, gently sweep Z back toward jaw/cheek sides
          const sideFrac = THREE.MathUtils.clamp(
            (Math.abs(lp.x) - muzzleFrontHalfW * 0.55) / Math.max(0.06, muzzleFrontHalfW * 1.4),
            0,
            1
          );
          const curvedLp = lp.clone();
          curvedLp.z -= sideFrac * sideFrac * (hasMuzzle ? Math.max(0.06, muzzleCfg.length * 0.72) : doc.head.midRadius * 0.48);
          const wp = curvedLp.applyMatrix4(holderWorldMat);
          const shiftedOrigin = new THREE.Vector3(
            interiorCore.x + lp.x * 0.12,
            THREE.MathUtils.lerp(interiorCore.y, wp.y, 0.35),
            THREE.MathUtils.lerp(interiorCore.z, cheekCenterZ, sideFrac * 0.85)
          );
          const rayStart =
            evaluator.evaluate(shiftedOrigin.x, shiftedOrigin.y, shiftedOrigin.z) < -0.004
              ? shiftedOrigin
              : interiorCore;
          const outDir = wp.clone().sub(rayStart).normalize();
          const hit = evaluator.projectOutwardFromInterior(rayStart, outDir, 0.65);
          if (hit) {
            const surfWorld = hit.point.clone().addScaledVector(hit.normal, 0.0028 + avgOffsetZ);
            wrapped.push(surfWorld.applyMatrix4(holderWorldInv));
          } else {
            const fallbackHit = evaluator.projectPointToSurface(
              wp.clone().addScaledVector(outDir, 0.12),
              outDir,
              18
            );
            const surfWorld = fallbackHit.point
              .clone()
              .addScaledVector(fallbackHit.normal, 0.0028 + avgOffsetZ);
            wrapped.push(surfWorld.applyMatrix4(holderWorldInv));
          }
        }
        return wrapped;
      };

      if (doc.mouthStyle === 'catW') {
        // Cute :3 bunny / kitty double-U mouth (Right = -X, Left = +X)
        if (rightMouth.enabled) {
          const rPts = wrapLocalCurvePts([
            new THREE.Vector3(-0.046 * rS * rW, 0.012 * rS + rDy + rCornerTiltY, -0.005 + rDz),
            new THREE.Vector3(-0.023 * rS * rW, -0.012 * rS + rDy * 0.5, 0.006 + rDz * 0.5),
            new THREE.Vector3(0, 0.005 * ms, 0.008),
          ]);
          curveHolder.add(createRoundedCurveMesh(rPts, 0.0072 * rS, rightMat, needsSurfaceWrap ? 18 : 10));
        }
        if (leftMouth.enabled) {
          const lPts = wrapLocalCurvePts([
            new THREE.Vector3(0, 0.005 * ms, 0.008),
            new THREE.Vector3(0.023 * lS * lW, -0.012 * lS + lDy * 0.5, 0.006 + lDz * 0.5),
            new THREE.Vector3(0.046 * lS * lW, 0.012 * lS + lDy + lCornerTiltY, -0.005 + lDz),
          ]);
          curveHolder.add(createRoundedCurveMesh(lPts, 0.0072 * lS, leftMat, needsSurfaceWrap ? 18 : 10));
        }
      } else {
        const rightEndPt =
          doc.mouthStyle === 'smirk'
            ? new THREE.Vector3(-0.042 * rS * rW, 0.004 * rS + rDy + rCornerTiltY, rDz)
            : doc.mouthStyle === 'frown'
              ? new THREE.Vector3(-0.044 * rS * rW, -0.012 * rS + rDy + rCornerTiltY, -0.005 * rS + rDz)
              : isWideLine
                ? new THREE.Vector3(-closedBaseW * rS * rW, 0.011 * rS + rDy + rCornerTiltY, rDz)
                : new THREE.Vector3(-0.048 * rS * rW, 0.016 * rS + rDy + rCornerTiltY, -0.006 * rS + rDz);
        const centerPt =
          doc.mouthStyle === 'smirk'
            ? new THREE.Vector3(0, -0.005 * ms, 0.008 * ms)
            : doc.mouthStyle === 'frown'
              ? new THREE.Vector3(0, 0.012 * ms, 0.008 * ms)
              : isWideLine
                ? new THREE.Vector3(0, -0.005 * ms, 0.004 * ms)
                : new THREE.Vector3(0, -0.014 * ms, 0.008 * ms);
        const leftEndPt =
          doc.mouthStyle === 'smirk'
            ? new THREE.Vector3(0.045 * lS * lW, 0.018 * lS + lDy + lCornerTiltY, -0.004 * lS + lDz)
            : doc.mouthStyle === 'frown'
              ? new THREE.Vector3(0.044 * lS * lW, -0.012 * lS + lDy + lCornerTiltY, -0.005 * lS + lDz)
              : isWideLine
                ? new THREE.Vector3(closedBaseW * lS * lW, 0.011 * lS + lDy + lCornerTiltY, lDz)
                : new THREE.Vector3(0.048 * lS * lW, 0.016 * lS + lDy + lCornerTiltY, -0.006 * lS + lDz);

        const tubeRadius = (isWideLine ? 0.0068 : 0.0082) * ms;
        const tubeSegs = needsSurfaceWrap ? 26 : 14;

        if (leftMouth.enabled && rightMouth.enabled && leftMouth.color === rightMouth.color) {
          const pts = isWideLine
            ? wrapLocalCurvePts([
                rightEndPt,
                new THREE.Vector3(rightEndPt.x * 0.52, -0.003 * rS + rDy * 0.4, rightEndPt.z * 0.4),
                centerPt,
                new THREE.Vector3(leftEndPt.x * 0.52, -0.003 * lS + lDy * 0.4, leftEndPt.z * 0.4),
                leftEndPt,
              ])
            : wrapLocalCurvePts([rightEndPt, centerPt, leftEndPt]);
          curveHolder.add(createRoundedCurveMesh(pts, tubeRadius, leftMat, tubeSegs));
        } else {
          if (rightMouth.enabled) {
            const rMid = rightEndPt.clone().lerp(centerPt, 0.5);
            rMid.y = (rightEndPt.y + centerPt.y) * 0.5 - 0.003 * rS;
            curveHolder.add(
              createRoundedCurveMesh(wrapLocalCurvePts([rightEndPt, rMid, centerPt]), (isWideLine ? 0.0068 : 0.0082) * rS, rightMat, needsSurfaceWrap ? 18 : 10)
            );
          }
          if (leftMouth.enabled) {
            const lMid = centerPt.clone().lerp(leftEndPt, 0.5);
            lMid.y = (centerPt.y + leftEndPt.y) * 0.5 - 0.003 * lS;
            curveHolder.add(
              createRoundedCurveMesh(wrapLocalCurvePts([centerPt, lMid, leftEndPt]), (isWideLine ? 0.0068 : 0.0082) * lS, leftMat, needsSurfaceWrap ? 18 : 10)
            );
          }
        }

        if (doc.mouthStyle === 'fangs') {
          const fangMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.25 });
          if (rightMouth.enabled) {
            const fang = new THREE.Mesh(new THREE.ConeGeometry(0.009 * rS, 0.026 * rS, 8), fangMat);
            fang.rotation.x = Math.PI;
            fang.position.set(-0.026 * rS * rW, 0.002 * rS + rDy * 0.6 + rCornerTiltY * 0.5, 0.005 * rS + rDz * 0.6);
            curveHolder.add(fang);
          }
          if (leftMouth.enabled) {
            const fang = new THREE.Mesh(new THREE.ConeGeometry(0.009 * lS, 0.026 * lS, 8), fangMat);
            fang.rotation.x = Math.PI;
            fang.position.set(0.026 * lS * lW, 0.002 * lS + lDy * 0.6 + lCornerTiltY * 0.5, 0.005 * lS + lDz * 0.6);
            curveHolder.add(fang);
          }
        }
      }
    }
  }

  // 5a-2. Beard, Mustache, Sideburns & Painted-On Stubble (conformed to head size, nose & mouth)
  {
    const probeSideHit = headSdf.projectOutwardFromInterior(
      headPos,
      new THREE.Vector3(1, 0, 0),
      0.85
    );
    const probeFrontHit = headSdf.projectOutwardFromInterior(
      headPos,
      new THREE.Vector3(0, 0, 1),
      0.85
    );
    const measuredHeadRx = Math.max(
      0.08,
      probeSideHit ? Math.abs(probeSideHit.point.x - headPos.x) : doc.head.midRadius * (doc.head.squashX ?? 1)
    );
    const measuredHeadRz = Math.max(
      0.08,
      probeFrontHit ? Math.abs(probeFrontHit.point.z - headPos.z) : doc.head.midRadius * (doc.head.squashZ ?? 1.04)
    );
    const measuredHeadRy = Math.max(
      measuredHeadRx * 0.72,
      (effectiveHeadTopY - Math.min(headBotY, jawEndY)) * 0.5
    );

    const hairTempleWorldY = headPos.y + ext.hairOffsetY + 0.02;
    const facialHairGroup = buildFacialHairGroup(doc, ext.facialHair, {
      evaluator,
      headBone: headB.bone,
      headPos: headPos.clone(),
      headBotY,
      headTopY: effectiveHeadTopY,
      headRadiusX: measuredHeadRx,
      headRadiusY: measuredHeadRy,
      headRadiusZ: measuredHeadRz,
      jawEndY,
      jawEndZ,
      hasMuzzle,
      muzzleStartPt: muzzleStartPt.clone(),
      muzzleEndPt: muzzleEndPt.clone(),
      muzzleDir: muzzleDir.clone(),
      muzzleWidth: hasMuzzle ? muzzleCfg.segments[4].rx : measuredHeadRx * 0.45,
      muzzleHeight: hasMuzzle ? muzzleCfg.segments[4].ry : measuredHeadRy * 0.35,
      noseSurfacePt: noseProj.point.clone(),
      noseRadiusX:
        ext.noseStyle === 'none'
          ? 0.011 * (measuredHeadRx / 0.19)
          : Math.max(0.01, ext.noseSize * ext.noseScaleX * 1.05),
      noseRadiusY:
        ext.noseStyle === 'none'
          ? 0.01 * (measuredHeadRx / 0.19)
          : Math.max(0.01, ext.noseSize * ext.noseScaleY * 1.05),
      mouthSurfacePt: mouthFallbackProj.point.clone().addScaledVector(mouthFallbackProj.normal, mouthCenterAvgOffsetZ),
      mouthHalfWidth:
        doc.mouthStyle === 'none'
          ? 0.032 * (measuredHeadRx / 0.19)
          : (doc.mouthStyle === 'wideLine'
              ? (hasMuzzle
                  ? Math.max(muzzleCfg.segments[3].rx, muzzleCfg.segments[4].rx, 0.082) * 1.04
                  : measuredHeadRx * 0.72)
              : 0.048) *
            mouthAvgSize *
            mouthAvgWidth,
      mouthHalfHeight:
        doc.mouthStyle === 'none'
          ? 0.01 * (measuredHeadRx / 0.19)
          : isOpenMouth
            ? 0.032 * mouthAvgSize * ext.mouthOpenAmount
            : 0.014 * mouthAvgSize,
      mouthTiltRad: THREE.MathUtils.degToRad(mouthCenterAvgTiltDeg),
      leftMouthOffsetY: leftMouth.offsetY - mouthCenterAvgOffsetY,
      rightMouthOffsetY: rightMouth.offsetY - mouthCenterAvgOffsetY,
      isOpenMouth,
      hairActive: doc.hairStyle !== 'none',
      hairTempleY: hairTempleWorldY,
      hairSideOffsetX: ext.hairOffsetX,
      skinColorHex: doc.head.color,
    });
    if (facialHairGroup) {
      headB.bone.add(facialHairGroup);
    }
  }

  // 5b. Layered Bone-Mounted Fun Addons (Eyewear, Headwear & Back/Shoulder Gear)
  buildLayeredAddons(
    doc,
    ext,
    headB.bone,
    chestB.bone,
    neckB.bone,
    crownLocalY,
    headCenterY,
    baseHeadDepthZ,
    attachFromSkullInterior
  );

  root.updateMatrixWorld(true);

  const tailAnchorPos =
    tailBones.length >= 2
      ? tailBones[1].pos.clone().lerp(tailBones[tailBones.length - 1].pos, 0.45)
      : new THREE.Vector3(0, hipY + 0.04, -doc.hips.endRadius * 0.9);
  const extraArmAnchorPos = extraArmPos
    ? extraArmPos.lSh.clone().lerp(extraArmPos.lEl, 0.65)
    : new THREE.Vector3(shoulderX * 0.9, shoulderY + doc.extraArmHeightOffset, 0.04);
  const extraLegAnchorPos = extraLegPos
    ? extraLegPos.lHip.clone().lerp(extraLegPos.lKn, 0.5)
    : new THREE.Vector3(hipX * 1.15, hipY * 0.65, -doc.extraLegRearOffset);

  const partAnchors = [
    { key: 'head', worldPos: headPos },
    { key: 'headCrown', worldPos: new THREE.Vector3(0, (crownStartY + crownEndY) * 0.5, doc.headForwardTilt + crownProf.offsetZ) },
    { key: 'headJaw', worldPos: new THREE.Vector3(0, (jawStartY + jawEndY) * 0.5, (jawStartZ + jawEndZ) * 0.5) },
    { key: 'neck', worldPos: new THREE.Vector3(0, (neckBoneY + neckTopY) * 0.5, neckTopZ * 0.5) },
    { key: 'torso', worldPos: new THREE.Vector3(0, (chestY + torsoSpineTopY) * 0.5, 0) },
    { key: 'belly', worldPos: spinePos },
    { key: 'hips', worldPos: hipsCenterPos },
    { key: 'muzzle', worldPos: muzzleStartPt.clone().lerp(muzzleEndPt, 0.5) },
    { key: 'upperArm', worldPos: lShoulderPos.clone().lerp(lElbowPos, 0.5) },
    { key: 'lowerArm', worldPos: lElbowPos.clone().lerp(lWristPos, 0.5) },
    { key: 'upperLeg', worldPos: lHipPos.clone().lerp(lKneePos, 0.5) },
    { key: 'lowerLeg', worldPos: lKneePos.clone().lerp(lAnklePos, 0.5) },
    { key: 'tail', worldPos: tailAnchorPos },
    { key: 'extraArm', worldPos: extraArmAnchorPos },
    { key: 'extraLeg', worldPos: extraLegAnchorPos },
  ];

  let segmentGuides: CharacterSegmentGuide[] | undefined;
  if (includeEditorGuides) {
    segmentGuides = [];
    const evalCapR = (t: number, r0: number, r1: number, r2: number, curv: number): number => {
      const half = t <= 0.5;
      const u = half ? t * 2 : (t - 0.5) * 2;
      const ra = half ? r0 : r1;
      const rb = half ? r1 : r2;
      const smooth = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const baseR = ra + (rb - ra) * smooth;
      const bow = curv * Math.sin(u * Math.PI) * 0.22 * ((ra + rb) * 0.5);
      return Math.max(0.004, baseR + bow);
    };

    // Add 5-station guide rings for Muzzle if active
    if (hasMuzzle && muzzlePts.length === 5) {
      const mAxis = tupleVec(muzzleDir);
      segmentGuides.push({
        partKey: 'muzzle',
        boneIndex: headB.index,
        rings: muzzlePts.map((pt, idx) => ({
          center: tupleVec(pt),
          axis: mAxis,
          rx: muzzleCfg.segments[idx].rx,
          rz: muzzleCfg.segments[idx].ry,
        })),
        spine: [tupleVec(muzzlePts[0]), tupleVec(muzzlePts[4])],
      });
    }

    // Add Start / Mid / End rings for capsule primitives with a partKey (excluding muzzle which has 5-seg rings)
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i];
      if (p.op === 'sub' || p.kind !== 'capsule' || !p.partKey || p.partKey === 'muzzle') continue;
      // Skip tiny secondary tail spikes/fins, deltoid socket blend, or shoulder bridge to keep guides clean
      if (p.seamZone === 14) continue;
      if (p.partKey === 'torso' && Math.abs(p.a[0] - p.b[0]) > 0.05) continue;
      const ax = p.b[0] - p.a[0];
      const ay = p.b[1] - p.a[1];
      const az = p.b[2] - p.a[2];
      const len = Math.hypot(ax, ay, az);
      const axis: [number, number, number] =
        len > 1e-5 ? [ax / len, ay / len, az / len] : [0, 1, 0];
      const ox = p.oval?.[0] ?? 1;
      const oz = p.oval?.[1] ?? 1;
      const ts = [0.08, 0.5, 0.92];
      const rings = ts.map((t) => {
        const r = evalCapR(t, p.startRadius, p.midRadius, p.endRadius, p.curvature);
        return {
          center: [p.a[0] + ax * t, p.a[1] + ay * t, p.a[2] + az * t] as [number, number, number],
          axis,
          rx: r * ox,
          rz: r * oz,
        };
      });
      segmentGuides.push({
        partKey: p.partKey,
        boneIndex: p.boneA,
        rings,
        spine: [p.a, p.b],
      });
    }
  }

  return {
    root,
    skinnedMesh,
    skeleton,
    bones,
    bonesByName,
    eyelids: eyelidsOut,
    partAnchors,
    vertexCount: mcResult.vertexCount,
    triangleCount: mcResult.triangleCount,
    partWeights: mcResult.partWeights,
    seamZones: mcResult.seamZones,
    seamGaps: mcResult.seamGaps,
    segmentGuides,
  };
}

export function computeCharacterMakerArmSpreadAngles(
  doc: CharacterMakerDoc,
  baseDefaults: CustomRigSettings
): {
  armRelaxAngle: number;
  idleArmSpreadAngle: number;
  armSpreadAngle: number;
} {
  const clampedSpread = THREE.MathUtils.clamp(doc.armSpreadDeg ?? 32, -35, 72);
  const spreadRad = THREE.MathUtils.degToRad(clampedSpread);
  const isBird = doc.handStyle === 'birdWing';
  const bindAngleFromDown = isBird
    ? THREE.MathUtils.radToDeg(
        Math.atan2(Math.cos(spreadRad), Math.sin(spreadRad) * 0.32)
      )
    : 90 - clampedSpread;

  const bellyHalfW =
    Math.max(
      doc.belly.startRadius,
      doc.belly.midRadius,
      doc.belly.endRadius,
      doc.torso.midRadius * 0.95
    ) * Math.max(1, doc.belly.squashX ?? 1.12);
  const armR = Math.max(doc.upperArm.midRadius, doc.lowerArm.midRadius);
  const armDrop = Math.max(0.24, doc.upperArm.length + doc.lowerArm.length * 0.55);
  const overhang = Math.max(0, bellyHalfW + armR * 0.55 - doc.shoulderWidth);
  const torsoClearanceDeg =
    overhang > 0.005
      ? THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.atan2(overhang, armDrop)), 0, 26)
      : 0;

  const userSpreadDelta = 34 - clampedSpread;
  const desiredAnimAngleFromDown = THREE.MathUtils.clamp(
    8 + torsoClearanceDeg + userSpreadDelta,
    2,
    115
  );

  const armRelaxAngle = baseDefaults.armRelaxAngle;
  const currentRelaxedAngle = bindAngleFromDown - armRelaxAngle;
  const spreadOffsetDeg = THREE.MathUtils.clamp(
    Math.round(desiredAnimAngleFromDown - currentRelaxedAngle),
    -18,
    85
  );

  return {
    armRelaxAngle,
    idleArmSpreadAngle: spreadOffsetDeg,
    armSpreadAngle: spreadOffsetDeg,
  };
}

export function computeCharacterMakerRigSettings(
  doc: CharacterMakerDoc,
  baseDefaults: CustomRigSettings,
  existingRig?: CustomRigSettings,
  syncArmFromDoc = true
): CustomRigSettings {
  const armAngles = computeCharacterMakerArmSpreadAngles(doc, baseDefaults);
  if (!existingRig) {
    return {
      ...baseDefaults,
      boneMap: { ...baseDefaults.boneMap },
      armRelaxAngle: armAngles.armRelaxAngle,
      armRelaxAutoVersion: 3,
      idleArmSpreadAngle: armAngles.idleArmSpreadAngle,
      armSpreadAngle: armAngles.armSpreadAngle,
    };
  }

  const upgradeLegacyArmRelax =
    !existingRig.armRelaxAutoVersion &&
    existingRig.armRelaxAngle === 0 &&
    baseDefaults.armRelaxAngle >= 15;
  const isLegacyZeroSpread =
    (existingRig.armRelaxAutoVersion ?? 0) < 3 &&
    Math.abs(existingRig.idleArmSpreadAngle ?? 0) < 0.5 &&
    Math.abs(existingRig.armSpreadAngle ?? 0) < 0.5;

  const applyDocArms = syncArmFromDoc || isLegacyZeroSpread || upgradeLegacyArmRelax;

  return {
    ...baseDefaults,
    ...existingRig,
    boneMap: { ...baseDefaults.boneMap },
    armRelaxAngle: applyDocArms
      ? armAngles.armRelaxAngle
      : (existingRig.armRelaxAngle ?? baseDefaults.armRelaxAngle),
    armRelaxAutoVersion: applyDocArms
      ? 3
      : (existingRig.armRelaxAutoVersion ?? baseDefaults.armRelaxAutoVersion ?? 2),
    idleArmSpreadAngle: applyDocArms
      ? armAngles.idleArmSpreadAngle
      : (existingRig.idleArmSpreadAngle ?? 0),
    armSpreadAngle: applyDocArms
      ? armAngles.armSpreadAngle
      : (existingRig.armSpreadAngle ?? 0),
  };
}

export async function buildAndExportCharacterDocToGlb(
  doc: CharacterMakerDoc,
  resolution = 52
): Promise<{ buffer: ArrayBuffer; built: BuiltCharacterAsset }> {
  const built = buildCharacterRigAndMesh(doc, resolution);
  const exporter = new GLTFExporter();
  const res = await exporter.parseAsync(built.root, { binary: true });
  if (!(res instanceof ArrayBuffer)) {
    throw new Error('Expected binary ArrayBuffer from GLTFExporter');
  }
  return { buffer: res, built };
}
