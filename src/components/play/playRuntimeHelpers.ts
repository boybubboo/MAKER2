import type * as THREE from 'three';
import type {
  BaddieAIConfig,
  BehaviorCard,
  BuildingBlockConfig,
  ChatBubbleStyle,
  CritterAttitude,
  CritterWarmTrigger,
  DialogueOutputMode,
  DialogueVoiceConfig,
  DoorConfig,
  EntityKind,
  LevelEntity,
  MisfitAbilityId,
  MonsterAbilityId,
  MonsterAttackType,
  MonsterBlueprint,
  ObjectInteractionAttributeId,
  ObjectInteractionCalibration,
  ObjectMechanism,
  PropPresetId,
  SkitBeatEmote,
} from '../../types/maker';
import type { CustomModelInstance } from '../../three/gltfAssetManager';
import type { StrollRuntimeState } from '../../three/strollSkillEngine';
import type { BaddieRig, CreatureAnimRefs, HeroRig } from '../../three/proceduralModels';
import type { QuadrupedMonsterRig } from '../../three/quadrupedMonsterBuilder';
import type { MechanismRuntimeController, TreasureChestAnimRig } from '../../three/mechanismController';
import type { FxEmitterRuntime } from '../../three/fxEmitterRuntime';
import type { EnemyHealthBar } from '../../features/play/systems/enemyHealthBar';
import type { ChestLootEntry } from './ChestLootModal';

export type BaddieAIState =
  | 'patrol'
  | 'chase'
  | 'landing'
  | 'windup'
  | 'strike'
  | 'recover'
  | 'stagger'
  | 'dying';

export interface ActiveCharacterSpeech {
  key: string;
  entityId: string | 'hero';
  speaker: string;
  roleLabel: string;
  kind: EntityKind | 'hero';
  lines: string[];
  lineIndex: number;
  style: ChatBubbleStyle;
  voiceConfig?: DialogueVoiceConfig;
  outputMode: DialogueOutputMode;
  isProximity: boolean;
  expiresAt: number | null;
  nonce: number;
}

export function splitDialogueLines(
  raw: string,
  conversationWords?: string[],
  voiceConfig?: DialogueVoiceConfig
): string[] {
  const fromRaw = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const fromConv = (conversationWords ?? []).map((s) => s.trim()).filter(Boolean);
  const merged = [...fromRaw];
  for (const line of fromConv) {
    if (!merged.includes(line)) merged.push(line);
  }
  let maxVoiceIdx = -1;
  if (voiceConfig?.clipId) maxVoiceIdx = 0;
  if (voiceConfig?.lineClipIds) {
    for (const [k, v] of Object.entries(voiceConfig.lineClipIds)) {
      if (v) maxVoiceIdx = Math.max(maxVoiceIdx, Number(k));
    }
  }
  if (merged.length === 0 && maxVoiceIdx < 0) return ['Hello, traveller!'];
  while (merged.length <= maxVoiceIdx) merged.push('');
  return merged;
}

export function animateCreatureRig(
  refs: CreatureAnimRefs | null | undefined,
  time: number,
  moving: boolean,
  speedMult = 1,
  celebrating = false
) {
  if (!refs) return;
  const wagFreq = celebrating ? 13 : moving ? 8.5 * speedMult : 2.6;
  const wagAmp = celebrating ? 0.42 : moving ? 0.28 : 0.1;
  if (refs.tail) {
    refs.tail.rotation.y = Math.sin(time * wagFreq) * wagAmp;
    refs.tail.rotation.x = celebrating
      ? 0.16 + Math.abs(Math.sin(time * 9)) * 0.14
      : moving
      ? 0.08
      : Math.sin(time * 1.9) * 0.05;
  }
  if (refs.wingL && refs.wingR) {
    const flap = celebrating
      ? Math.sin(time * 12) * 0.65
      : moving
      ? Math.sin(time * 8.5) * 0.48
      : Math.sin(time * 2.2) * 0.08;
    refs.wingL.rotation.z = (moving || celebrating ? 0.35 : 0.12) + flap;
    refs.wingR.rotation.z = -(moving || celebrating ? 0.35 : 0.12) - flap;
  }
  if (refs.head && celebrating) {
    refs.head.rotation.z = Math.sin(time * 7) * 0.12;
  }
}

export interface RuntimeEntity {
  id: string;
  kind: string;
  name: string;
  mesh: THREE.Group;
  customInst: CustomModelInstance | null;
  baddieRig: BaddieRig | null;
  quadrupedRig: QuadrupedMonsterRig | null;
  npcRig: HeroRig | null;
  npcBaseBodyY: number;
  creatureHeroRig: HeroRig | null;
  creatureBaseBodyY: number;
  sourceEntity?: LevelEntity;
  resolvedMonster?: MonsterBlueprint | null;
  customFlashMats: Array<{ emissive: THREE.Color; emissiveIntensity: number }>;
  hpBar: EnemyHealthBar | null;
  x: number;
  z: number;
  startX: number;
  startZ: number;
  vx: number;
  vz: number;
  vy: number;
  yOffset: number;
  health: number;
  maxHealth: number;
  speed: number;
  isBoss: boolean;
  brain: string;
  alive: boolean;
  opened: boolean;
  dialogue: string;
  dialogueLines: string[];
  chatStyle: ChatBubbleStyle;
  voiceConfig?: DialogueVoiceConfig;
  lastProximityVoiceAt: number;
  headHeight: number;
  aggroShouted: boolean;
  lowHpShouted: boolean;
  patrolDir: number;
  attackCooldown: number;
  aiState: BaddieAIState;
  stateTimer: number;
  attackDirX: number;
  attackDirZ: number;
  strikeDidHit: boolean;
  hitFlashTimer: number;
  recoilPitch: number;
  recoilRoll: number;
  walkPhase: number;
  defeatSpin: number;
  monsterPrimaryAttack?: MonsterAttackType;
  monsterSecondaryAttack?: MonsterAttackType;
  monsterAbility?: MonsterAbilityId;
  monsterAttackPower?: number;
  monsterAttackRange?: number;
  monsterAttackCooldown?: number;
  activeAttack: MonsterAttackType;
  attackCycleCount: number;
  regenTimer: number;
  pickupable: boolean;
  pickupItemId?: string;
  pickupQty: number;
  giftGiven: boolean;
  treeHp?: number;
  mechanisms: ObjectMechanism[];
  mechController: MechanismRuntimeController | null;
  mechNearState: Record<string, boolean>;
  mechFlagFired: Record<string, boolean>;
  chestAnim: TreasureChestAnimRig | null;
  chestLootEntries: ChestLootEntry[];
  chestOpening: boolean;
  chestOpenTimer: number;
  fxRuntime: FxEmitterRuntime | null;
  isBuddy: boolean;
  buddyAreaLabel?: string;
  misfitAbility?: MisfitAbilityId;
  critterAttitude?: CritterAttitude;
  critterWarmOn?: CritterWarmTrigger;
  critterWarmFlag?: string;
  critterWarmLines?: string[];
  warmedUp: boolean;
  critterCelebrateTimer: number;
  lastCritterReactAt: number;
  puzzleRequires?: MisfitAbilityId;
  puzzleRewardText?: string;
  puzzleFlag?: string;
  propPreset?: PropPresetId;
  checkpointOrder?: number;
  recruited: boolean;
  creatureRefs: CreatureAnimRefs | null;
  floatSpinMeshes: THREE.Object3D[];
  cards: BehaviorCard[];
  elevationY?: number;
  buildingBlock?: BuildingBlockConfig;
  doorConfig?: DoorConfig;
  requiresKey?: boolean;
  wallTorchLight?: THREE.PointLight;
  torchFlames?: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }>;
  skitEmote?: SkitBeatEmote | null;
  skitMoving?: boolean;
  interactionAttributes?: ObjectInteractionAttributeId[];
  interactionCalibrations?: Partial<
    Record<ObjectInteractionAttributeId, ObjectInteractionCalibration>
  >;
  entityYaw?: number;
  entityScale?: number;
  npcWanderAngle?: number;
  npcWanderTimer?: number;
  npcPauseTimer?: number;
  strollSkillEnabled?: boolean;
  autoHeadFocus?: boolean;
  strollState?: StrollRuntimeState;
  chickenMode?: 'walk' | 'peck' | 'idle';
  chickenTimer?: number;
  chickenYaw?: number;
  chickenSpeedVal?: number;
  propHp?: number;
  propMaxHp?: number;
  propShakeTimer?: number;
  propShakeDirX?: number;
  propShakeDirZ?: number;
  baddieAI?: BaddieAIConfig;
  flightY: number;
  targetFlightY: number;
  patrolAngle: number;
  lockedTargetX: number;
  lockedTargetZ: number;
  varietyCooldownMult: number;
  behaviorChaseOrdered: boolean;
  behaviorFleeOrdered: boolean;
  behaviorAttackQueue: MonsterAttackType | null;
  enraged: boolean;
  dyingDuration: number;
  deathFinalized: boolean;
  keyFillColor: string;
  keyBorderColor: string;
  airAttacksSinceLand: number;
  postAirHoverTimer: number;
  groundedHoldTimer: number;
  mustLandBeforeAttack: boolean;
  logicAnimName: string | null;
  logicAnimTimer: number;
  logicAnimDuration: number;
  motionBlend: number;
  motionElapsed: number;
  motionKey: string;
  cachedFallbackSeatH?: number;
  cachedFallbackSeatFwd?: number;
  farAnimAccumDt?: number;
  farAnimSkip?: boolean;
}
