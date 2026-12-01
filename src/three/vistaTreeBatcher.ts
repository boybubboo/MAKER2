import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { float, texture, uv } from 'three/tsl';
import type { NodeMaterial } from 'three/webgpu';
import type {
  SceneryTextureSlot,
  StylizedCanopyConfig,
  SurfaceTextureSettings,
  VisualStyleId,
} from '../types/maker';
import { applyBotwStyleToObject } from './botwStyleUtils';
import { buildSingleCanopyTreeGroup } from './canopyClusterBuilder';

export interface VistaTreePlacement {
  x: number;
  y: number;
  z: number;
  s: number;
  rot: number;
}

interface VistaBucket {
  isFoliage: boolean;
  mapTex: THREE.Texture | null;
  alphaTest: number;
  side: THREE.Side;
  roughness: number;
  metalness: number;
  geos: THREE.BufferGeometry[];
}

const STATIC_ZERO_TIME = { value: 0 };
const WHITE_COLOR = new THREE.Color('#FFFFFF');

function bakeSinglePrimitiveGeometry(
  rawNonIndexedGeo: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
  matColor: THREE.Color,
  useGeoVertexColors: boolean,
  instanceColor: THREE.Color | null,
  hsvShift: THREE.Vector3 | null
): THREE.BufferGeometry | null {
  const posAttr = rawNonIndexedGeo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) return null;

  const baked = new THREE.BufferGeometry();
  const posCopy = posAttr.clone();
  baked.setAttribute('position', posCopy);

  if (rawNonIndexedGeo.attributes.normal) {
    baked.setAttribute('normal', (rawNonIndexedGeo.attributes.normal as THREE.BufferAttribute).clone());
  }

  baked.applyMatrix4(worldMatrix);
  if (!baked.attributes.normal) {
    baked.computeVertexNormals();
  }

  const vCount = posCopy.count;
  const srcUv = rawNonIndexedGeo.attributes.uv as THREE.BufferAttribute | undefined;
  if (srcUv && srcUv.count === vCount) {
    baked.setAttribute('uv', srcUv.clone());
  } else {
    baked.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }

  const srcCol = useGeoVertexColors
    ? (rawNonIndexedGeo.attributes.color as THREE.BufferAttribute | undefined)
    : undefined;
  const hasHsv = Boolean(
    hsvShift &&
      (Math.abs(hsvShift.x) > 1e-4 || Math.abs(hsvShift.y) > 1e-4 || Math.abs(hsvShift.z) > 1e-4)
  );
  const cols = new Float32Array(vCount * 3);
  const tmpCol = new THREE.Color();

  for (let v = 0; v < vCount; v++) {
    tmpCol.copy(matColor);
    if (srcCol && v < srcCol.count) {
      tmpCol.r *= srcCol.getX(v);
      tmpCol.g *= srcCol.getY(v);
      tmpCol.b *= srcCol.getZ(v);
    }
    if (instanceColor) {
      tmpCol.multiply(instanceColor);
    }
    if (hasHsv && hsvShift) {
      tmpCol.offsetHSL(hsvShift.x, hsvShift.y, hsvShift.z);
    }
    cols[v * 3] = THREE.MathUtils.clamp(tmpCol.r, 0, 1.25);
    cols[v * 3 + 1] = THREE.MathUtils.clamp(tmpCol.g, 0, 1.25);
    cols[v * 3 + 2] = THREE.MathUtils.clamp(tmpCol.b, 0, 1.25);
  }
  baked.setAttribute('color', new THREE.BufferAttribute(cols, 3));

  return baked;
}

function disposeArchetypeOnly(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      (obj as THREE.InstancedMesh).dispose?.();
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && !seenMats.has(m)) {
        seenMats.add(m);
        m.dispose();
      }
    }
  });
}

/**
 * Bakes 1 stylized/EZ-Tree archetype matching the user's configured tree style into
 * low-draw-call `THREE.InstancedMesh` buckets for crisp, fast 360° horizon panoramas.
 */
export function buildVistaTreeSpeciesInstancedGroup(opts: {
  config: StylizedCanopyConfig;
  speciesKey: string;
  style: VisualStyleId;
  placements: VistaTreePlacement[];
  treeScaleMultiplier?: number;
  fallbackBaseColor?: string;
  sceneryTextures?: Partial<Record<SceneryTextureSlot, SurfaceTextureSettings>>;
}): THREE.Group {
  const resultGroup = new THREE.Group();
  const {
    config,
    speciesKey,
    style,
    placements,
    treeScaleMultiplier = 1,
    fallbackBaseColor,
    sceneryTextures,
  } = opts;

  if (placements.length === 0) return resultGroup;

  const vistaCfg: StylizedCanopyConfig = {
    ...config,
    canopyLeafCount:
      typeof config.canopyLeafCount === 'number'
        ? Math.min(config.canopyLeafCount, 110)
        : 110,
    windSway: 0,
  };

  const archetype = buildSingleCanopyTreeGroup(
    vistaCfg,
    `vista_arch_${speciesKey}`,
    style,
    STATIC_ZERO_TIME,
    fallbackBaseColor,
    {
      sceneryTextures,
      detail: 'forest',
    }
  );
  const archRootSink = (archetype.userData.rootSinkLocal as number | undefined) ?? 0;
  if (archRootSink > 0) {
    archetype.position.y = -archRootSink;
  }
  archetype.updateMatrixWorld(true);

  const buckets = new Map<string, VistaBucket>();
  const instLocalMat = new THREE.Matrix4();
  const combinedMat = new THREE.Matrix4();
  const instColTmp = new THREE.Color();

  archetype.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;

    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!srcMat) return;

    const stdMat = srcMat as THREE.MeshStandardMaterial;
    const isInst = Boolean((mesh as THREE.InstancedMesh).isInstancedMesh);
    const mapTex = stdMat.map ?? null;
    const alphaTest =
      typeof stdMat.alphaTest === 'number' && stdMat.alphaTest > 0
        ? THREE.MathUtils.clamp(stdMat.alphaTest, 0.05, 0.9)
        : 0;
    const side = stdMat.side ?? THREE.FrontSide;
    const roughness =
      typeof stdMat.roughness === 'number'
        ? THREE.MathUtils.clamp(stdMat.roughness, 0.55, 0.96)
        : 0.86;
    const metalness =
      typeof stdMat.metalness === 'number'
        ? THREE.MathUtils.clamp(stdMat.metalness, 0, 0.25)
        : 0;
    const isFoliage =
      isInst ||
      mesh.userData?.paintPart === 'leaves' ||
      Boolean(srcMat.userData?._vpBakedVertexColors) ||
      Boolean(srcMat.userData?.uHsvShift) ||
      alphaTest > 0;

    const useGeoVertexColors =
      Boolean(mesh.geometry.attributes.color) &&
      (Boolean(stdMat.vertexColors) || Boolean(srcMat.userData?._vpBakedVertexColors));
    const matColor = stdMat.color ? stdMat.color : WHITE_COLOR;
    const hsvShift =
      srcMat.userData?.uHsvShift instanceof THREE.Vector3 ? srcMat.userData.uHsvShift : null;

    const key = `${isFoliage ? 'F' : 'B'}|${mapTex?.uuid ?? 'nomap'}|${alphaTest.toFixed(2)}|${
      side === THREE.DoubleSide ? '2' : '1'
    }|${roughness.toFixed(2)}|${metalness.toFixed(2)}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        isFoliage,
        mapTex,
        alphaTest,
        side,
        roughness,
        metalness,
        geos: [],
      };
      buckets.set(key, bucket);
    }

    const nonIdx = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;

    if (isInst) {
      const instMesh = mesh as THREE.InstancedMesh;
      const count = instMesh.count;
      const hasInstCol = Boolean(instMesh.instanceColor);
      for (let i = 0; i < count; i++) {
        instMesh.getMatrixAt(i, instLocalMat);
        combinedMat.multiplyMatrices(mesh.matrixWorld, instLocalMat);
        if (hasInstCol) {
          instMesh.getColorAt(i, instColTmp);
        }
        const baked = bakeSinglePrimitiveGeometry(
          nonIdx,
          combinedMat,
          matColor,
          useGeoVertexColors,
          hasInstCol ? instColTmp : null,
          hsvShift
        );
        if (baked) bucket.geos.push(baked);
      }
    } else {
      const baked = bakeSinglePrimitiveGeometry(
        nonIdx,
        mesh.matrixWorld,
        matColor,
        useGeoVertexColors,
        null,
        hsvShift
      );
      if (baked) bucket.geos.push(baked);
    }

    if (nonIdx !== mesh.geometry) {
      nonIdx.dispose();
    }
  });

  disposeArchetypeOnly(archetype);

  const dummy = new THREE.Object3D();
  const instTint = new THREE.Color();
  const botwCache = new Map<THREE.Material, THREE.Material>();

  // Split placements: mid-ground full 3D vista instances vs. far-horizon lightweight star cross-card impostors
  const IMPOSTOR_DIST_SQ = 148 * 148;
  const nearPlacements: VistaTreePlacement[] = [];
  const farPlacements: VistaTreePlacement[] = [];
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    if (p.x * p.x + p.z * p.z > IMPOSTOR_DIST_SQ) {
      farPlacements.push(p);
    } else {
      nearPlacements.push(p);
    }
  }

  // Track representative foliage & bark aesthetics for building a matching far-horizon impostor archetype
  let repTreeHeight = 5.4;
  let repCanopyRadius = 2.15;
  let repCanopyColor = new THREE.Color('#4A7C3F');
  let repBarkColor = new THREE.Color('#5A3D28');

  for (const bucket of buckets.values()) {
    if (bucket.geos.length === 0) continue;
    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    bucket.geos.length = 0;
    if (!merged) continue;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    if (bucket.isFoliage && merged.boundingBox) {
      const bb = merged.boundingBox;
      repTreeHeight = Math.max(3.2, bb.max.y);
      repCanopyRadius = Math.max(1.2, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5);
      const colAttr = merged.attributes.color as THREE.BufferAttribute | undefined;
      if (colAttr && colAttr.count > 0) {
        const sampleStep = Math.max(1, Math.floor(colAttr.count / 24));
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sc = 0;
        for (let k = 0; k < colAttr.count; k += sampleStep) {
          sr += colAttr.getX(k);
          sg += colAttr.getY(k);
          sb += colAttr.getZ(k);
          sc++;
        }
        if (sc > 0) {
          repCanopyColor.setRGB(sr / sc, sg / sc, sb / sc);
        }
      }
    } else if (!bucket.isFoliage) {
      const colAttr = merged.attributes.color as THREE.BufferAttribute | undefined;
      if (colAttr && colAttr.count > 0) {
        const sampleStep = Math.max(1, Math.floor(colAttr.count / 16));
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sc = 0;
        for (let k = 0; k < colAttr.count; k += sampleStep) {
          sr += colAttr.getX(k);
          sg += colAttr.getY(k);
          sb += colAttr.getZ(k);
          sc++;
        }
        if (sc > 0) {
          repBarkColor.setRGB(sr / sc, sg / sc, sb / sc);
        }
      }
    }

    if (nearPlacements.length === 0) {
      merged.dispose();
      continue;
    }

    const mat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      map: bucket.mapTex,
      alphaTest: bucket.alphaTest,
      transparent: false,
      side: bucket.side,
      roughness: bucket.roughness,
      metalness: bucket.metalness,
      envMapIntensity: bucket.isFoliage ? 0.34 : 0.45,
    });

    const instMesh = new THREE.InstancedMesh(merged, mat, nearPlacements.length);
    instMesh.castShadow = false;
    instMesh.receiveShadow = false;
    instMesh.frustumCulled = false;

    for (let i = 0; i < nearPlacements.length; i++) {
      const p = nearPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.s * treeScaleMultiplier);
      dummy.updateMatrix();
      instMesh.setMatrixAt(i, dummy.matrix);

      if (bucket.isFoliage) {
        const shade = 0.91 + ((i * 7) % 5) * 0.04;
        const warmBias = ((i % 3) - 1) * 0.025;
        instTint.setRGB(
          THREE.MathUtils.clamp(shade + warmBias, 0.78, 1.12),
          THREE.MathUtils.clamp(shade, 0.78, 1.12),
          THREE.MathUtils.clamp(shade - warmBias * 0.6, 0.78, 1.12)
        );
      } else {
        const barkShade = 0.92 + (i % 4) * 0.035;
        instTint.setRGB(barkShade, barkShade, barkShade);
      }
      instMesh.setColorAt(i, instTint);
    }

    instMesh.instanceMatrix.needsUpdate = true;
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;

    applyBotwStyleToObject(
      instMesh,
      style,
      {
        isFoliage: bucket.isFoliage,
        rimStrengthScale: 0.78,
        shadowLiftScale: 0.85,
      },
      botwCache
    );

    if (bucket.alphaTest > 0 && bucket.mapTex) {
      const instNodeMat = instMesh.material as unknown as NodeMaterial;
      instNodeMat.opacityNode = texture(bucket.mapTex, uv()).a;
      instNodeMat.alphaTestNode = float(bucket.alphaTest);
      instNodeMat.alphaTest = bucket.alphaTest;
    }

    resultGroup.add(instMesh);
  }

  // Far-horizon ultra-lightweight 3-plane star cross-card impostor forest with dedicated alpha-cutout silhouette
  if (farPlacements.length > 0) {
    const isPineLike =
      speciesKey.toLowerCase().includes('pine') ||
      speciesKey.toLowerCase().includes('conifer') ||
      config.treeType === 'conifer' ||
      config.ezTree?.presetId === 'ezPine' ||
      config.ezTree?.growthType === 'evergreen';
    const impostorSilhouetteTex = getVistaTreeImpostorTexture(speciesKey, isPineLike);
    const fullH = repTreeHeight * 1.02;
    const crownCenterY = repTreeHeight * 0.62;
    const crownW = repCanopyRadius * (isPineLike ? 1.85 : 2.05);
    const cardPlanes: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const plane = new THREE.PlaneGeometry(crownW, fullH, 1, 3);
      plane.rotateY((k * Math.PI) / 3);
      plane.translate(0, fullH * 0.5, 0);
      // Point normals radially outward from canopy center for soft lush tree volume (no flat card lighting seams)
      const pos = plane.attributes.position as THREE.BufferAttribute;
      const nrm = plane.attributes.normal as THREE.BufferAttribute;
      const vCols = new Float32Array(pos.count * 3);
      for (let v = 0; v < pos.count; v++) {
        const vx = pos.getX(v);
        const vyWorld = pos.getY(v);
        const vy = vyWorld - crownCenterY;
        const vz = pos.getZ(v);
        const len = Math.max(0.01, Math.hypot(vx, vy * 1.15 + fullH * 0.22, vz));
        nrm.setXYZ(v, vx / len, (vy * 1.15 + fullH * 0.22) / len, vz / len);

        const hRatio = THREE.MathUtils.clamp(vyWorld / Math.max(1, fullH), 0, 1);
        if (hRatio < 0.22) {
          // Lower trunk base row tinted with bark color
          vCols[v * 3] = repBarkColor.r * 0.92;
          vCols[v * 3 + 1] = repBarkColor.g * 0.92;
          vCols[v * 3 + 2] = repBarkColor.b * 0.92;
        } else {
          const topShade = THREE.MathUtils.lerp(0.76, 1.08, (hRatio - 0.22) / 0.78);
          vCols[v * 3] = repCanopyColor.r * topShade;
          vCols[v * 3 + 1] = repCanopyColor.g * topShade;
          vCols[v * 3 + 2] = repCanopyColor.b * topShade;
        }
      }
      plane.setAttribute('color', new THREE.BufferAttribute(vCols, 3));
      const nonIdxCard = plane.index ? plane.toNonIndexed() : plane;
      if (nonIdxCard !== plane) plane.dispose();
      cardPlanes.push(nonIdxCard);
    }

    const impostorGeo = mergeGeometries(cardPlanes, false);
    for (const p of cardPlanes) p.dispose();
    if (impostorGeo) {
      impostorGeo.computeBoundingSphere();
      const impostorAlphaCutoff = 0.38;
      const impostorMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        vertexColors: true,
        map: impostorSilhouetteTex,
        alphaTest: impostorAlphaCutoff,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.9,
        metalness: 0,
        envMapIntensity: 0.3,
      });
      const impostorInst = new THREE.InstancedMesh(impostorGeo, impostorMat, farPlacements.length);
      impostorInst.castShadow = false;
      impostorInst.receiveShadow = false;
      impostorInst.frustumCulled = false;

      for (let i = 0; i < farPlacements.length; i++) {
        const p = farPlacements[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.s * treeScaleMultiplier);
        dummy.updateMatrix();
        impostorInst.setMatrixAt(i, dummy.matrix);

        const shade = 0.88 + ((i * 5) % 5) * 0.045;
        instTint.setRGB(shade, shade, shade);
        impostorInst.setColorAt(i, instTint);
      }
      impostorInst.instanceMatrix.needsUpdate = true;
      if (impostorInst.instanceColor) impostorInst.instanceColor.needsUpdate = true;

      applyBotwStyleToObject(
        impostorInst,
        style,
        {
          isFoliage: true,
          rimStrengthScale: 0.65,
          shadowLiftScale: 0.9,
        },
        botwCache
      );

      // Explicitly wire TSL opacityNode & alphaTestNode so WebGPU always cuts out the billboard silhouette
      const impNodeMat = impostorInst.material as unknown as NodeMaterial;
      impNodeMat.opacityNode = texture(impostorSilhouetteTex, uv()).a;
      impNodeMat.alphaTestNode = float(impostorAlphaCutoff);
      impNodeMat.alphaTest = impostorAlphaCutoff;
      impNodeMat.transparent = false;
      impNodeMat.side = THREE.DoubleSide;

      resultGroup.add(impostorInst);
    }
  }

  return resultGroup;
}

const _vistaImpostorTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a dedicated alpha-cutout full-tree silhouette texture (256×256 RGBA, transparent background)
 * so far-horizon 3-plane star cross-card impostors always render as natural layered pines or leafy crowns
 * instead of solid rectangular cards.
 */
function getVistaTreeImpostorTexture(speciesKey: string, isPineLike: boolean): THREE.CanvasTexture {
  const cacheKey = `${isPineLike ? 'pine' : 'decid'}_${speciesKey}`;
  const cached = _vistaImpostorTexCache.get(cacheKey);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 1. Tapered trunk column at bottom center (y = 178..252)
    const trunkGrad = ctx.createLinearGradient(112, 180, 144, 180);
    trunkGrad.addColorStop(0, 'rgba(175, 175, 175, 0.98)');
    trunkGrad.addColorStop(0.5, 'rgba(225, 225, 225, 1.0)');
    trunkGrad.addColorStop(1, 'rgba(155, 155, 155, 0.98)');
    ctx.fillStyle = trunkGrad;
    ctx.beginPath();
    ctx.moveTo(114, 252);
    ctx.lineTo(121, 165);
    ctx.lineTo(135, 165);
    ctx.lineTo(142, 252);
    ctx.closePath();
    ctx.fill();

    if (isPineLike) {
      // 2A. Multi-tiered conical evergreen pine boughs with feathered needle tips
      const tiers = [
        { topY: 112, botY: 204, halfW: 102, shade: 0.84 },
        { topY: 82, botY: 168, halfW: 86, shade: 0.90 },
        { topY: 54, botY: 132, halfW: 68, shade: 0.95 },
        { topY: 28, botY: 96, halfW: 48, shade: 0.98 },
        { topY: 10, botY: 62, halfW: 28, shade: 1.0 },
      ];
      for (let t = 0; t < tiers.length; t++) {
        const tr = tiers[t];
        const lumTop = Math.round(248 * tr.shade);
        const lumBot = Math.round(176 * tr.shade);
        const g = ctx.createLinearGradient(128, tr.topY, 128, tr.botY);
        g.addColorStop(0, `rgba(${lumTop}, ${lumTop}, ${lumTop}, 1.0)`);
        g.addColorStop(0.7, `rgba(${Math.round((lumTop + lumBot) * 0.5)}, ${Math.round((lumTop + lumBot) * 0.5)}, ${Math.round((lumTop + lumBot) * 0.5)}, 0.98)`);
        g.addColorStop(1, `rgba(${lumBot}, ${lumBot}, ${lumBot}, 0.95)`);
        ctx.fillStyle = g;

        ctx.beginPath();
        ctx.moveTo(128, tr.topY);
        // Jagged organic bough tips along right & bottom skirt
        ctx.quadraticCurveTo(128 + tr.halfW * 0.52, (tr.topY + tr.botY) * 0.5, 128 + tr.halfW, tr.botY - 6);
        const steps = 7;
        for (let s = steps; s >= -steps; s--) {
          const frac = s / steps;
          const bx = 128 + frac * tr.halfW;
          const droop = (1 - Math.abs(frac)) * 10 + ((s & 1) === 0 ? 7 : -4);
          ctx.lineTo(bx, tr.botY + droop);
        }
        ctx.quadraticCurveTo(128 - tr.halfW * 0.52, (tr.topY + tr.botY) * 0.5, 128, tr.topY);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // 2B. Lush clustered billowing oak / birch foliage crown with organic leafy edge puffs
      const lobes = [
        { cx: 82, cy: 150, r: 44, shade: 0.82 },
        { cx: 174, cy: 150, r: 44, shade: 0.83 },
        { cx: 128, cy: 156, r: 48, shade: 0.80 },
        { cx: 68, cy: 118, r: 42, shade: 0.88 },
        { cx: 188, cy: 118, r: 42, shade: 0.89 },
        { cx: 102, cy: 118, r: 50, shade: 0.91 },
        { cx: 154, cy: 118, r: 50, shade: 0.92 },
        { cx: 84, cy: 82, r: 42, shade: 0.95 },
        { cx: 172, cy: 82, r: 42, shade: 0.95 },
        { cx: 128, cy: 86, r: 52, shade: 0.96 },
        { cx: 106, cy: 56, r: 38, shade: 0.99 },
        { cx: 150, cy: 56, r: 38, shade: 0.99 },
        { cx: 128, cy: 46, r: 36, shade: 1.0 },
      ];
      for (const lb of lobes) {
        const hi = Math.min(255, Math.round(250 * lb.shade));
        const lo = Math.max(150, Math.round(182 * lb.shade));
        const rg = ctx.createRadialGradient(
          lb.cx - lb.r * 0.18,
          lb.cy - lb.r * 0.24,
          lb.r * 0.1,
          lb.cx,
          lb.cy,
          lb.r
        );
        rg.addColorStop(0, `rgba(${hi}, ${hi}, ${hi}, 1.0)`);
        rg.addColorStop(0.72, `rgba(${lo}, ${lo}, ${lo}, 0.98)`);
        rg.addColorStop(0.92, `rgba(${lo}, ${lo}, ${lo}, 0.72)`);
        rg.addColorStop(1, `rgba(${lo}, ${lo}, ${lo}, 0.0)`);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(lb.cx, lb.cy, lb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp outer leaf cluster tufts around silhouette perimeter so alphaTest cuts a serrated leafy edge
      for (let i = 0; i < 36; i++) {
        const ang = (i / 36) * Math.PI * 2;
        const rx = 74 + Math.sin(i * 2.7) * 14;
        const ry = 62 + Math.cos(i * 3.1) * 12;
        const px = 128 + Math.cos(ang) * rx;
        const py = 104 + Math.sin(ang) * ry;
        if (py > 186) continue;
        const shade = THREE.MathUtils.clamp(1.0 - (py - 36) / 210, 0.78, 1.0);
        const lum = Math.round(236 * shade);
        const tuftR = 14 + (i % 3) * 4;
        const tg = ctx.createRadialGradient(px, py - 2, 2, px, py, tuftR);
        tg.addColorStop(0, `rgba(${lum}, ${lum}, ${lum}, 0.98)`);
        tg.addColorStop(0.68, `rgba(${lum - 16}, ${lum - 16}, ${lum - 16}, 0.88)`);
        tg.addColorStop(1, `rgba(${lum - 24}, ${lum - 24}, ${lum - 24}, 0.0)`);
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(px, py, tuftR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  _vistaImpostorTexCache.set(cacheKey, tex);
  return tex;
}
