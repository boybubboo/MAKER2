import * as THREE from 'three';
import type { CharacterMakerDoc, CustomRigSettings } from '../../types/maker';
import { resolveCharacterExtras } from './defaults';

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
