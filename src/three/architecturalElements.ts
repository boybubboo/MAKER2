import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlayerBuiltPiece, SurfaceDetailStroke } from '../types/maker';
import { COTTAGE_PIECE_BY_ID } from '../data/cottageBuildingCatalog';
import { createOrganicStoneBoxGeometry, WORLD_TEX_TILE_METERS } from './buildingBlocks';

function mulberry32(seed: number): () => number {
  let a = (seed | 0) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Pt2 {
  x: number;
  y: number;
}

function clipPolygonHalfPlane(
  poly: Pt2[],
  insideFn: (p: Pt2) => number
): Pt2[] {
  if (poly.length === 0) return [];
  const out: Pt2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = insideFn(a);
    const db = insideFn(b);
    const aIn = da >= -1e-6;
    const bIn = db >= -1e-6;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = da / (da - db || 1e-8);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    } else if (!aIn && bIn) {
      const t = da / (da - db || 1e-8);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      out.push(b);
    }
  }
  return out;
}

/**
 * Builds an exact 90°-corner mitered diagonal beam prism that clips cleanly against the
 * bounding bay rectangle [-bayW/2..+bayW/2] x [0..bayH] so horizontal/vertical end cuts
 * sit completely flush inside wall corners (no protruding triangular ears) and +45° / -45°
 * beams intersect into a clean X.
 */
export function buildMiteredDiagonalBeamGeometry(
  bayW: number,
  bayH: number,
  thickness: number,
  depth: number,
  flip = false
): THREE.BufferGeometry {
  const hw = Math.max(0.25, bayW * 0.5);
  const hh = Math.max(0.25, bayH * 0.5);
  const halfT = Math.max(0.035, thickness * 0.5);
  const hz = Math.max(0.03, depth * 0.5);

  const x0 = -hw;
  const y0 = flip ? hh : -hh;
  const x1 = hw;
  const y1 = flip ? -hh : hh;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ux = dx / len;
  const uy = dy / len;
  const pad = len + Math.max(hw, hh) * 2;

  // Over-long oriented strip polygon around diagonal centerline
  let poly: Pt2[] = [
    { x: -ux * pad - nx * halfT, y: -uy * pad - ny * halfT },
    { x: ux * pad - nx * halfT, y: uy * pad - ny * halfT },
    { x: ux * pad + nx * halfT, y: uy * pad + ny * halfT },
    { x: -ux * pad + nx * halfT, y: -uy * pad + ny * halfT },
  ];

  // Sutherland-Hodgman clip against exact rectangular wall bay
  poly = clipPolygonHalfPlane(poly, (p) => p.x + hw);
  poly = clipPolygonHalfPlane(poly, (p) => hw - p.x);
  poly = clipPolygonHalfPlane(poly, (p) => p.y + hh);
  poly = clipPolygonHalfPlane(poly, (p) => hh - p.y);

  // Deduplicate tiny adjacent clip points
  const clean: Pt2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-4) {
      clean.push(p);
    }
  }
  if (clean.length >= 3 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) <= 1e-4) {
    clean.pop();
  }
  if (clean.length < 3) {
    return new THREE.BoxGeometry(bayW, thickness, depth);
  }

  // Ensure CCW winding
  let area2 = 0;
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i];
    const b = clean[(i + 1) % clean.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  if (area2 < 0) clean.reverse();

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nxVal: number, nyVal: number, nzVal: number,
    uA: number, vA: number,
    uB: number, vB: number,
    uC: number, vC: number
  ) => {
    positions.push(ax, ay + hh, az, bx, by + hh, bz, cx, cy + hh, cz);
    normals.push(nxVal, nyVal, nzVal, nxVal, nyVal, nzVal, nxVal, nyVal, nzVal);
    uvs.push(uA, vA, uB, vB, uC, vC);
  };

  // Helper: map 2D point along beam axis so wood grain flows along diagonal beam length
  const beamUV = (x: number, y: number): [number, number] => {
    const along = x * ux + y * uy;
    const across = x * nx + y * ny;
    return [along / WORLD_TEX_TILE_METERS, across / WORLD_TEX_TILE_METERS];
  };

  // Front (+hz) and Back (-hz) convex fans
  const p0 = clean[0];
  const [u0, v0] = beamUV(p0.x, p0.y);
  for (let i = 1; i < clean.length - 1; i++) {
    const p1 = clean[i];
    const p2 = clean[i + 1];
    const [u1, v1] = beamUV(p1.x, p1.y);
    const [u2, v2] = beamUV(p2.x, p2.y);
    pushTri(p0.x, p0.y, hz, p1.x, p1.y, hz, p2.x, p2.y, hz, 0, 0, 1, u0, v0, u1, v1, u2, v2);
    pushTri(p0.x, p0.y, -hz, p2.x, p2.y, -hz, p1.x, p1.y, -hz, 0, 0, -1, u0, v0, u2, v2, u1, v1);
  }

  // Perimeter miter & beam side walls
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i];
    const b = clean[(i + 1) % clean.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const elen = Math.hypot(ex, ey) || 1;
    // Outward 2D normal for CCW polygon edge (a -> b) is (ey, -ex)
    const snx = ey / elen;
    const sny = -ex / elen;
    const [ua, va] = beamUV(a.x, a.y);
    const [ub, vb] = beamUV(b.x, b.y);
    const uzFront = hz / WORLD_TEX_TILE_METERS;
    const uzBack = -hz / WORLD_TEX_TILE_METERS;
    pushTri(a.x, a.y, hz, a.x, a.y, -hz, b.x, b.y, -hz, snx, sny, 0, ua, uzFront, ua, uzBack, ub, uzBack);
    pushTri(a.x, a.y, hz, b.x, b.y, -hz, b.x, b.y, hz, snx, sny, 0, ua, uzFront, ub, uzBack, ub, uzFront);
    void va;
    void vb;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds any of the 13 modular Architectural Elements covering Woodland Cottage, Storybook Slate,
 * Forest Timber, and Blacksmith Iron styles, with live resizing, flip/mirror & wall depth offset.
 */
export function buildArchitecturalElementGroup(
  piece: PlayerBuiltPiece,
  mat: THREE.Material,
  ironMat: THREE.Material,
  stoneAccentMat: THREE.Material,
  seed: number
): THREE.Group | null {
  const def = COTTAGE_PIECE_BY_ID[piece.pieceId];
  if (!def || def.category !== 'elements') return null;

  const root = new THREE.Group();
  const content = new THREE.Group();
  content.position.z = piece.depthOffset ?? 0;
  root.add(content);

  const w = Math.max(0.25, piece.customDimensions?.width ?? def.footprint[0]);
  const h = Math.max(0.14, piece.customDimensions?.height ?? def.footprint[1]);
  const d = Math.max(0.06, piece.customDimensions?.length ?? def.footprint[2]);
  const thick = THREE.MathUtils.clamp(piece.beamThickness ?? 0.16, 0.08, 0.42);
  const flip = Boolean(piece.flipElement);
  const rand = mulberry32(seed);

  switch (piece.pieceId) {
    case 'wallBeamHorizontal': {
      const beamH = Math.max(0.1, piece.customDimensions?.height ?? thick);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, beamH, d, 6, 2, 2), mat);
      beam.position.set(0, beamH * 0.5, 0);
      beam.userData.usePlanarMeterUV = true;
      content.add(beam);

      // End chamfer stops & forged iron bolt heads
      if (w >= 0.65) {
        const pegGeo = new THREE.CylinderGeometry(0.022, 0.022, d + 0.028, 6);
        pegGeo.rotateX(Math.PI / 2);
        for (const sx of [-1, 1]) {
          const bolt = new THREE.Mesh(pegGeo, ironMat);
          bolt.position.set(sx * (w * 0.5 - 0.1), beamH * 0.5, 0);
          bolt.userData.noUvNormalize = true;
          content.add(bolt);
        }
      }
      return root;
    }

    case 'wallBeamVertical': {
      const beamW = Math.max(0.1, piece.customDimensions?.width ?? thick);
      const post = new THREE.Mesh(new THREE.BoxGeometry(beamW, h, d, 2, 6, 2), mat);
      post.position.set(0, h * 0.5, 0);
      post.userData.usePlanarMeterUV = true;
      content.add(post);

      if (h >= 0.7) {
        const boltGeo = new THREE.CylinderGeometry(0.022, 0.022, d + 0.028, 6);
        boltGeo.rotateX(Math.PI / 2);
        for (const fy of [0.14, h - 0.14]) {
          const bolt = new THREE.Mesh(boltGeo, ironMat);
          bolt.position.set(0, fy, 0);
          bolt.userData.noUvNormalize = true;
          content.add(bolt);
        }
      }
      return root;
    }

    case 'wallBeamDiagonal': {
      const diagGeo = buildMiteredDiagonalBeamGeometry(w, h, thick, d, flip);
      const diagMesh = new THREE.Mesh(diagGeo, mat);
      diagMesh.userData.noUvNormalize = true;
      content.add(diagMesh);

      // Subtle oak tenon pegs near upper and lower miter ends
      const pegGeo = new THREE.CylinderGeometry(0.018, 0.018, d + 0.022, 6);
      pegGeo.rotateX(Math.PI / 2);
      const pegOffX = Math.max(0.08, w * 0.5 - thick * 0.65);
      const pegOffY = Math.max(0.08, h * 0.5 - thick * 0.65);
      const dir = flip ? -1 : 1;
      const p1 = new THREE.Mesh(pegGeo, ironMat);
      p1.position.set(-pegOffX, h * 0.5 - dir * pegOffY, 0);
      p1.userData.noUvNormalize = true;
      const p2 = new THREE.Mesh(pegGeo, ironMat);
      p2.position.set(pegOffX, h * 0.5 + dir * pegOffY, 0);
      p2.userData.noUvNormalize = true;
      content.add(p1, p2);
      return root;
    }

    case 'wallBeamXBrace': {
      const gA = buildMiteredDiagonalBeamGeometry(w, h, thick * 0.92, d * 0.94, false);
      const gB = buildMiteredDiagonalBeamGeometry(w, h, thick * 0.92, d, true);
      const mA = new THREE.Mesh(gA, mat);
      mA.userData.noUvNormalize = true;
      const mB = new THREE.Mesh(gB, mat);
      mB.userData.noUvNormalize = true;
      content.add(mA, mB);

      // Forged iron center cross-boss & rivet pin where beams meet
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(thick * 0.72, thick * 0.78, 0.04, 8), ironMat);
      plate.rotation.x = Math.PI / 2;
      plate.position.set(0, h * 0.5, d * 0.5 + 0.015);
      plate.userData.noUvNormalize = true;
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(thick * 0.25, 8, 6), ironMat);
      rivet.position.set(0, h * 0.5, d * 0.5 + 0.036);
      rivet.userData.noUvNormalize = true;
      content.add(plate, rivet);
      return root;
    }

    case 'curvedKneeBrace': {
      // Sculpted curved corbel brace fitting cleanly into an upper corner; flip mirrors left/right
      const shape = new THREE.Shape();
      const sgn = flip ? -1 : 1;
      shape.moveTo(0, h);
      shape.lineTo(sgn * w, h);
      shape.lineTo(sgn * w, h - thick * 0.75);
      shape.quadraticCurveTo(sgn * w * 0.32, h * 0.56, sgn * thick * 0.75, 0);
      shape.lineTo(0, 0);
      shape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: d,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.012,
        bevelThickness: 0.012,
      });
      extrudeGeo.translate(0, 0, -d * 0.5);
      const braceMesh = new THREE.Mesh(extrudeGeo, mat);
      braceMesh.userData.usePlanarMeterUV = true;
      content.add(braceMesh);

      const pinGeo = new THREE.CylinderGeometry(0.02, 0.02, d + 0.035, 6);
      pinGeo.rotateX(Math.PI / 2);
      const pinTop = new THREE.Mesh(pinGeo, ironMat);
      pinTop.position.set(sgn * w * 0.65, h - thick * 0.35, 0);
      pinTop.userData.noUvNormalize = true;
      const pinBot = new THREE.Mesh(pinGeo, ironMat);
      pinBot.position.set(sgn * thick * 0.38, h * 0.28, 0);
      pinBot.userData.noUvNormalize = true;
      content.add(pinTop, pinBot);
      return root;
    }

    case 'stoneCornerQuoin': {
      const courses = Math.max(4, Math.round(h / 0.34));
      const courseH = h / courses;
      const cornerDir = flip ? -1 : 1;
      for (let i = 0; i < courses; i++) {
        const isLong = i % 2 === 0;
        const bw = isLong ? w : w * 0.64;
        const bd = isLong ? d * 0.72 : d;
        const blockGeo = createOrganicStoneBoxGeometry(bw, courseH * 0.94, bd, 1, 1, 1, 0.32, seed + i * 13, 0.035);
        const block = new THREE.Mesh(blockGeo, mat);
        block.position.set(
          cornerDir * (bw * 0.5 - w * 0.5) * 0.45,
          courseH * (i + 0.5),
          0
        );
        block.userData.noUvNormalize = true;
        content.add(block);
      }
      return root;
    }

    case 'stoneWindowArch': {
      const count = 7;
      const spanR = w * 0.46;
      const stoneH = Math.max(0.18, h * 0.52);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const theta = Math.PI * (0.08 + t * 0.84);
        const isKeystone = i === 3;
        const vw = (w / count) * (isKeystone ? 1.18 : 0.96);
        const vh = stoneH * (isKeystone ? 1.24 : 1.0);
        const vd = d * (isKeystone ? 1.16 : 1.0);
        const wedgeGeo = createOrganicStoneBoxGeometry(vw, vh, vd, 1, 1, 1, 0.28, seed + i * 19, 0.028);
        const wedge = new THREE.Mesh(wedgeGeo, isKeystone ? mat : stoneAccentMat);
        wedge.position.set(
          -Math.cos(theta) * spanR,
          Math.sin(theta) * (h * 0.74) + 0.05,
          isKeystone ? 0.025 : 0
        );
        wedge.rotation.z = theta - Math.PI / 2;
        wedge.userData.noUvNormalize = true;
        content.add(wedge);
      }
      return root;
    }

    case 'windowLedgeSill': {
      const sillH = Math.max(0.09, h * 0.45);
      const sillGeo = createOrganicStoneBoxGeometry(w, sillH, d, 1, 1, 1, 0.22, seed, 0.025);
      const sill = new THREE.Mesh(sillGeo, mat);
      sill.position.set(0, h - sillH * 0.5, d * 0.25);
      sill.userData.noUvNormalize = true;
      content.add(sill);

      // Twin carved brackets underneath ledge
      const corbelH = Math.max(0.08, h - sillH);
      const corbelGeo = createOrganicStoneBoxGeometry(0.16, corbelH + 0.04, d * 0.72, 1, 1, 1, 0.24, seed + 11, 0.02);
      for (const sx of [-1, 1]) {
        const corbel = new THREE.Mesh(corbelGeo, stoneAccentMat);
        corbel.position.set(sx * (w * 0.34), corbelH * 0.5, d * 0.14);
        corbel.userData.noUvNormalize = true;
        content.add(corbel);
      }
      return root;
    }

    case 'shuttersPairElement': {
      const leafW = Math.max(0.24, w * 0.28);
      const gap = Math.max(0.35, w - leafW * 2);
      const leafAngle = flip ? 0.48 : 0.08;
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * (gap * 0.5 + leafW * 0.5), h * 0.5, 0.03);
        pivot.rotation.y = side * leafAngle;

        // Vertical planks
        const plankCount = 3;
        const pw = (leafW - 0.02) / plankCount;
        for (let p = 0; p < plankCount; p++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.92, h, d * 0.42, 1, 4, 1), mat);
          plank.position.set(-leafW * 0.5 + pw * (p + 0.5), 0, 0);
          plank.userData.usePlanarMeterUV = true;
          pivot.add(plank);
        }

        // Cross ledges + diagonal brace
        for (const ly of [-h * 0.32, h * 0.32]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.96, 0.085, d * 0.68), mat);
          rail.position.set(0, ly, d * 0.12);
          rail.userData.usePlanarMeterUV = true;
          pivot.add(rail);

          const strap = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.55, 0.04, d * 0.78), ironMat);
          strap.position.set(-side * leafW * 0.2, ly, d * 0.16);
          strap.userData.noUvNormalize = true;
          pivot.add(strap);
        }

        const diagLen = Math.hypot(leafW * 0.78, h * 0.58);
        const brace = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.07, d * 0.64), mat);
        brace.position.set(0, 0, d * 0.11);
        brace.rotation.z = side * Math.atan2(h * 0.58, leafW * 0.78);
        brace.userData.usePlanarMeterUV = true;
        pivot.add(brace);

        content.add(pivot);
      }
      return root;
    }

    case 'scallopedEaveTrim': {
      const topBoard = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.48, d, 6, 1, 1), mat);
      topBoard.position.set(0, h * 0.76, 0);
      topBoard.userData.usePlanarMeterUV = true;
      content.add(topBoard);

      const teeth = Math.max(4, Math.round(w / 0.24));
      const toothW = w / teeth;
      const toothGeo = new THREE.CylinderGeometry(toothW * 0.42, toothW * 0.14, h * 0.56, 6);
      if (flip) toothGeo.rotateZ(Math.PI);
      for (let i = 0; i < teeth; i++) {
        const tx = -w * 0.5 + toothW * (i + 0.5);
        const tooth = new THREE.Mesh(toothGeo, mat);
        tooth.position.set(tx, h * 0.28, 0);
        tooth.scale.set(1, 1, Math.max(0.35, (d * 0.75) / (toothW * 0.8)));
        tooth.userData.usePlanarMeterUV = true;
        content.add(tooth);
      }
      return root;
    }

    case 'ironWallStrap': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, thick * 0.52, d * 0.65), mat);
      bar.position.set(0, h * 0.5, 0);
      bar.rotation.z = flip ? Math.PI / 2 : 0;
      bar.userData.noUvNormalize = true;
      content.add(bar);

      // Forged S-scroll finial curls + rivets
      const curlGeo = new THREE.TorusGeometry(thick * 0.45, thick * 0.12, 6, 14, Math.PI * 1.45);
      for (const sx of [-1, 1]) {
        const curl = new THREE.Mesh(curlGeo, mat);
        const offsetX = sx * (w * 0.44);
        curl.position.set(
          flip ? 0 : offsetX,
          h * 0.5 + (flip ? offsetX : 0),
          d * 0.22
        );
        curl.rotation.z = (sx > 0 ? 0 : Math.PI) + (flip ? Math.PI / 2 : 0);
        curl.userData.noUvNormalize = true;
        content.add(curl);

        const rivet = new THREE.Mesh(new THREE.SphereGeometry(thick * 0.16, 6, 6), ironMat);
        rivet.position.set(
          flip ? 0 : sx * (w * 0.24),
          h * 0.5 + (flip ? sx * (w * 0.24) : 0),
          d * 0.45
        );
        rivet.userData.noUvNormalize = true;
        content.add(rivet);
      }
      return root;
    }

    case 'logEndBracket': {
      const logRadius = Math.max(0.09, Math.min(w, h) * 0.34);
      const logLen = Math.max(0.35, d);
      const logGeo = new THREE.CylinderGeometry(logRadius * 0.92, logRadius, logLen, 10);
      logGeo.rotateX(Math.PI / 2);
      const log = new THREE.Mesh(logGeo, mat);
      log.position.set(0, h * 0.62, logLen * 0.18);
      log.userData.usePlanarMeterUV = true;
      content.add(log);

      // Angled lower support strut + iron band
      const strutLen = Math.hypot(h * 0.52, logLen * 0.55);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(logRadius * 0.9, strutLen, logRadius * 0.9), mat);
      strut.position.set(0, h * 0.28, logLen * 0.12);
      strut.rotation.x = flip ? -0.68 : 0.68;
      strut.userData.usePlanarMeterUV = true;
      content.add(strut);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(logRadius * 1.03, 0.022, 6, 12), ironMat);
      collar.position.set(0, h * 0.62, logLen * 0.48);
      collar.userData.noUvNormalize = true;
      content.add(collar);
      return root;
    }

    case 'roofRidgeFinial': {
      const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.22, w * 0.72), mat);
      baseBlock.position.set(0, h * 0.11, 0);
      baseBlock.userData.usePlanarMeterUV = true;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.11, w * 0.19, h * 0.56, 8), mat);
      shaft.position.set(0, h * 0.48, 0);
      shaft.userData.usePlanarMeterUV = true;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(w * 0.22, 10, 8), ironMat);
      orb.position.set(0, h * 0.78, 0);
      orb.userData.noUvNormalize = true;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.1, h * 0.26, 8), ironMat);
      spire.position.set(0, h * 0.94, 0);
      spire.userData.noUvNormalize = true;
      content.add(baseBlock, shaft, orb, spire);

      if (flip) {
        const vaneBar = new THREE.Mesh(new THREE.BoxGeometry(w * 1.25, 0.032, 0.032), ironMat);
        vaneBar.position.set(0, h * 0.85, 0);
        vaneBar.userData.noUvNormalize = true;
        content.add(vaneBar);
      }
      void rand;
      return root;
    }

    default:
      return null;
  }
}

// =========================================================================
// POOLED MATERIALS & GEOMETRY GENERATORS FOR 3D FREESTYLE DETAIL BRUSHES
// =========================================================================

const brushPooledMaterials = new Map<string, THREE.MeshStandardMaterial>();

function getBrushPooledMaterial(
  colorHex: string,
  roughness: number,
  metalness = 0.02
): THREE.MeshStandardMaterial {
  const key = `${colorHex}|${roughness.toFixed(2)}|${metalness.toFixed(2)}`;
  let mat = brushPooledMaterials.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness,
      metalness,
    });
    mat.userData.isSharedPooledMaterial = true;
    brushPooledMaterials.set(key, mat);
  }
  return mat;
}

const brushTemplateGeos: Record<string, THREE.BufferGeometry> = {};

function getMossClumpTemplate(): THREE.BufferGeometry {
  if (!brushTemplateGeos.mossClump) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const bump = 1 + 0.22 * Math.sin(x * 7.3 + y * 5.9) * Math.cos(z * 6.7);
      // Flatten underside slightly so moss sits snug against walls & stone
      const ySculpt = y < 0 ? y * 0.42 : y * 0.78 * bump;
      pos.setXYZ(i, x * bump, ySculpt, z * bump);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    nonIdx.deleteAttribute('uv');
    nonIdx.userData.isSharedPooledGeometry = true;
    brushTemplateGeos.mossClump = nonIdx;
  }
  return brushTemplateGeos.mossClump;
}

function getIvyLeafTemplate(): THREE.BufferGeometry {
  if (!brushTemplateGeos.ivyLeaf) {
    // 5-lobed organic ivy leaf plate extruded slightly for 3D crisp silhouettes
    const s = new THREE.Shape();
    s.moveTo(0, -0.45);
    s.lineTo(-0.48, -0.15);
    s.lineTo(-0.56, 0.22);
    s.lineTo(-0.22, 0.24);
    s.lineTo(0, 0.62);
    s.lineTo(0.22, 0.24);
    s.lineTo(0.56, 0.22);
    s.lineTo(0.48, -0.15);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.055,
      bevelEnabled: false,
    });
    g.translate(0, 0, -0.025);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.deleteAttribute('uv');
    nonIdx.userData.isSharedPooledGeometry = true;
    brushTemplateGeos.ivyLeaf = nonIdx;
  }
  return brushTemplateGeos.ivyLeaf;
}

function getWeedBladeTemplate(): THREE.BufferGeometry {
  if (!brushTemplateGeos.weedBlade) {
    // Bent 2-segment tapered 3D grass blade (origin at bottom center y=0)
    const positions = new Float32Array([
      // Lower half front & back thickness
      -0.16, 0.0, 0.0,   0.16, 0.0, 0.0,   0.1, 0.55, 0.1,
      -0.16, 0.0, 0.0,   0.1, 0.55, 0.1,  -0.1, 0.55, 0.1,
      // Upper tip curving outward
      -0.1, 0.55, 0.1,   0.1, 0.55, 0.1,   0.0, 1.05, 0.28,
      // Back side normals
      0.16, 0.0, 0.0,   -0.16, 0.0, 0.0,   0.1, 0.55, 0.1,
      -0.16, 0.0, 0.0,  -0.1, 0.55, 0.1,   0.1, 0.55, 0.1,
      0.1, 0.55, 0.1,   -0.1, 0.55, 0.1,   0.0, 1.05, 0.28,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.computeVertexNormals();
    g.userData.isSharedPooledGeometry = true;
    brushTemplateGeos.weedBlade = g;
  }
  return brushTemplateGeos.weedBlade;
}

function getChipShardTemplate(): THREE.BufferGeometry {
  if (!brushTemplateGeos.chipShard) {
    const g = new THREE.DodecahedronGeometry(1, 0);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.deleteAttribute('uv');
    nonIdx.userData.isSharedPooledGeometry = true;
    brushTemplateGeos.chipShard = nonIdx;
  }
  return brushTemplateGeos.chipShard;
}

function appendTransformedGeo(
  buckets: Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>,
  mat: THREE.MeshStandardMaterial,
  templateGeo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  disposeTemplate = false
): void {
  const clone = templateGeo.index ? templateGeo.toNonIndexed() : templateGeo.clone();
  if (clone.hasAttribute('uv')) clone.deleteAttribute('uv');
  if (clone.hasAttribute('color')) clone.deleteAttribute('color');
  clone.applyMatrix4(matrix);
  if (!clone.hasAttribute('normal')) clone.computeVertexNormals();
  let list = buckets.get(mat);
  if (!list) {
    list = [];
    buckets.set(mat, list);
  }
  list.push(clone);
  if (disposeTemplate) {
    templateGeo.dispose();
  }
}

function buildSurfaceTangentFrame(normalVec: THREE.Vector3, outRight: THREE.Vector3, outUp: THREE.Vector3): void {
  const ref = Math.abs(normalVec.y) < 0.85 ? _upRef : _xRef;
  outRight.crossVectors(ref, normalVec).normalize();
  outUp.crossVectors(normalVec, outRight).normalize();
}

const _upRef = new THREE.Vector3(0, 1, 0);
const _xRef = new THREE.Vector3(1, 0, 0);
const _nTmp = new THREE.Vector3();
const _tRight = new THREE.Vector3();
const _tUp = new THREE.Vector3();
const _ptA = new THREE.Vector3();
const _ptB = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _segPerp = new THREE.Vector3();
const _mTmp = new THREE.Matrix4();
const _qTmp = new THREE.Quaternion();
const _sTmp = new THREE.Vector3();
const _pTmp = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();

/**
 * Generates true 3D multi-part relief geometry for freestyle brush strokes (clump moss, climbing ivy,
 * crevice weeds, 3D relief cracks with lit bevel edges, and fractured chipped gouges) and batches
 * sub-meshes per shared material so each entire painted stroke renders in just 1-4 draw calls.
 */
export function buildSurfaceDetailStrokeMesh(stroke: SurfaceDetailStroke): THREE.Group {
  const group = new THREE.Group();
  group.name = `SurfaceDetail_${stroke.kind}_${stroke.id}`;
  if (!stroke.points || stroke.points.length === 0) return group;

  const buckets = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  const density = THREE.MathUtils.clamp(stroke.density ?? 0.7, 0.25, 1.5);

  if (stroke.kind === 'moss') {
    const mossPalette = [
      getBrushPooledMaterial('#4E6F28', 0.94),
      getBrushPooledMaterial('#5F8232', 0.92),
      getBrushPooledMaterial('#73943E', 0.9),
      getBrushPooledMaterial('#37511C', 0.96),
    ];
    const template = getMossClumpTemplate();
    for (let i = 0; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      const rand = mulberry32(pt.seed + 17);
      _nTmp.set(pt.normal[0], pt.normal[1], pt.normal[2]).normalize();
      buildSurfaceTangentFrame(_nTmp, _tRight, _tUp);

      const clumpCount = Math.max(3, Math.round((4 + rand() * 3) * density));
      for (let c = 0; c < clumpCount; c++) {
        const ang = rand() * Math.PI * 2;
        const rad = rand() * pt.size * 0.72;
        const offR = Math.cos(ang) * rad;
        const offU = Math.sin(ang) * rad;
        const cushionR = pt.size * (0.2 + rand() * 0.28);
        const cushionH = cushionR * (0.42 + rand() * 0.34);

        _pTmp
          .set(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_tRight, offR)
          .addScaledVector(_tUp, offU)
          .addScaledVector(_nTmp, cushionH * 0.36);

        // Align local Y axis of clump with surface normal so cushions bulge outward off walls & stone
        _basisMat.makeBasis(_tRight, _nTmp, _tUp);
        _qTmp.setFromRotationMatrix(_basisMat);
        const spinQ = new THREE.Quaternion().setFromAxisAngle(_nTmp, rand() * Math.PI * 2);
        _qTmp.premultiply(spinQ);
        _sTmp.set(cushionR * (0.8 + rand() * 0.45), cushionH, cushionR * (0.75 + rand() * 0.45));
        _mTmp.compose(_pTmp, _qTmp, _sTmp);

        const mat = mossPalette[Math.floor(rand() * mossPalette.length)];
        appendTransformedGeo(buckets, mat, template, _mTmp);
      }
    }
  } else if (stroke.kind === 'ivy') {
    const vineMat = getBrushPooledMaterial('#4A3A24', 0.92);
    const leafMats = [
      getBrushPooledMaterial('#2C5E2B', 0.84),
      getBrushPooledMaterial('#3C7634', 0.82),
      getBrushPooledMaterial('#4F8C3D', 0.8),
      getBrushPooledMaterial('#244A24', 0.86),
    ];
    const budMat = getBrushPooledMaterial('#8CA64B', 0.74);
    const leafGeo = getIvyLeafTemplate();
    const budGeo = getMossClumpTemplate();

    // Build continuous 3D woody vine stem along stroke points
    const stemPts: THREE.Vector3[] = [];
    for (let i = 0; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      _nTmp.set(pt.normal[0], pt.normal[1], pt.normal[2]).normalize();
      const rand = mulberry32(pt.seed + i * 7);
      buildSurfaceTangentFrame(_nTmp, _tRight, _tUp);
      const wiggle = (rand() - 0.5) * 0.04;
      stemPts.push(
        new THREE.Vector3(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_nTmp, 0.028)
          .addScaledVector(_tRight, wiggle)
      );
    }

    if (stemPts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(stemPts);
      const tubularSegs = Math.min(72, stemPts.length * 4);
      const stemRadius = THREE.MathUtils.clamp(stroke.brushRadius * 0.065, 0.015, 0.036);
      const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, stemRadius, 5, false);
      _mTmp.identity();
      appendTransformedGeo(buckets, vineMat, tubeGeo, _mTmp, true);
    }

    // Populate lush 3D lobed ivy leaves & tendril offshoots
    for (let i = 0; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      const rand = mulberry32(pt.seed + 91);
      _nTmp.set(pt.normal[0], pt.normal[1], pt.normal[2]).normalize();
      buildSurfaceTangentFrame(_nTmp, _tRight, _tUp);

      const leafCount = Math.max(3, Math.round((4 + rand() * 3) * density));
      for (let l = 0; l < leafCount; l++) {
        const ang = rand() * Math.PI * 2;
        const spread = rand() * pt.size * 0.78;
        const leafScale = THREE.MathUtils.clamp(pt.size * (0.28 + rand() * 0.26), 0.075, 0.24);
        _pTmp
          .set(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_tRight, Math.cos(ang) * spread)
          .addScaledVector(_tUp, Math.sin(ang) * spread)
          .addScaledVector(_nTmp, 0.03 + rand() * 0.045);

        // Orient leaf front toward surface normal with natural flutter tilt
        _basisMat.makeBasis(_tRight, _tUp, _nTmp);
        _qTmp.setFromRotationMatrix(_basisMat);
        const tiltQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler((rand() - 0.5) * 0.85, (rand() - 0.5) * 0.75, rand() * Math.PI * 2)
        );
        _qTmp.multiply(tiltQ);
        _sTmp.set(leafScale, leafScale, leafScale);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);

        appendTransformedGeo(
          buckets,
          leafMats[Math.floor(rand() * leafMats.length)],
          leafGeo,
          _mTmp
        );
      }

      if (rand() > 0.6) {
        _pTmp
          .set(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_tRight, (rand() - 0.5) * pt.size * 0.4)
          .addScaledVector(_nTmp, 0.055);
        _qTmp.identity();
        _sTmp.setScalar(0.032 + rand() * 0.02);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        appendTransformedGeo(buckets, budMat, budGeo, _mTmp);
      }
    }
  } else if (stroke.kind === 'weeds') {
    const bladeMats = [
      getBrushPooledMaterial('#5A7E32', 0.88),
      getBrushPooledMaterial('#6E933D', 0.86),
      getBrushPooledMaterial('#496A27', 0.9),
      getBrushPooledMaterial('#7F9A44', 0.85),
    ];
    const wildFlowerMat = getBrushPooledMaterial('#EFE6A8', 0.75);
    const bladeGeo = getWeedBladeTemplate();
    const cloverGeo = getMossClumpTemplate();

    for (let i = 0; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      const rand = mulberry32(pt.seed + 313);
      // Blend toward world-up so weeds sprout naturally upward from ground & cracks
      _nTmp.set(pt.normal[0] * 0.35, Math.max(0.55, pt.normal[1] * 0.35 + 0.65), pt.normal[2] * 0.35).normalize();
      buildSurfaceTangentFrame(_nTmp, _tRight, _tUp);

      const tuftBlades = Math.max(4, Math.round((6 + rand() * 4) * density));
      for (let b = 0; b < tuftBlades; b++) {
        const ang = (b / tuftBlades) * Math.PI * 2 + (rand() - 0.5) * 0.6;
        const off = rand() * pt.size * 0.35;
        const bHeight = pt.size * (0.36 + rand() * 0.42);
        const bWidth = pt.size * (0.14 + rand() * 0.1);

        _pTmp
          .set(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_tRight, Math.cos(ang) * off)
          .addScaledVector(_tUp, Math.sin(ang) * off)
          .addScaledVector(_nTmp, -0.01);

        _basisMat.makeBasis(_tRight, _nTmp, _tUp);
        _qTmp.setFromRotationMatrix(_basisMat);
        const yawQ = new THREE.Quaternion().setFromAxisAngle(_nTmp, ang);
        _qTmp.premultiply(yawQ);
        _sTmp.set(bWidth, bHeight, bWidth);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);

        appendTransformedGeo(
          buckets,
          bladeMats[Math.floor(rand() * bladeMats.length)],
          bladeGeo,
          _mTmp
        );
      }

      if (rand() > 0.72) {
        _pTmp
          .set(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_nTmp, pt.size * 0.25);
        _qTmp.identity();
        _sTmp.setScalar(0.028 + rand() * 0.016);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        appendTransformedGeo(buckets, wildFlowerMat, cloverGeo, _mTmp);
      }
    }
  } else if (stroke.kind === 'crack') {
    const innerMat = getBrushPooledMaterial('#181512', 0.98);
    const shadowLipMat = getBrushPooledMaterial('#3C342C', 0.94);
    const highlightLipMat = getBrushPooledMaterial('#DED5C5', 0.82);

    const addCrackSegment = (
      pA: THREE.Vector3,
      pB: THREE.Vector3,
      surfNormal: THREE.Vector3,
      wHalf: number,
      liftH: number
    ) => {
      _segDir.subVectors(pB, pA);
      const segLen = _segDir.length();
      if (segLen < 0.01) return;
      _segDir.divideScalar(segLen);
      _segPerp.crossVectors(surfNormal, _segDir).normalize();

      const mid = _ptA.addVectors(pA, pB).multiplyScalar(0.5);
      _basisMat.makeBasis(_segPerp, surfNormal, _segDir);
      _qTmp.setFromRotationMatrix(_basisMat);

      // 1. Dark recessed center spine fissure
      const spineGeo = new THREE.BoxGeometry(wHalf * 1.15, liftH * 0.7, segLen + wHalf * 0.5);
      _pTmp.copy(mid).addScaledVector(surfNormal, liftH * 0.2);
      _sTmp.set(1, 1, 1);
      _mTmp.compose(_pTmp, _qTmp, _sTmp);
      appendTransformedGeo(buckets, innerMat, spineGeo, _mTmp, true);

      // 2. Pale lit bevel ridge on +perp side
      const lipHiGeo = new THREE.BoxGeometry(wHalf * 0.95, liftH * 1.25, segLen + wHalf * 0.3);
      _pTmp
        .copy(mid)
        .addScaledVector(_segPerp, wHalf * 0.95)
        .addScaledVector(surfNormal, liftH * 0.45);
      _mTmp.compose(_pTmp, _qTmp, _sTmp);
      appendTransformedGeo(buckets, highlightLipMat, lipHiGeo, _mTmp, true);

      // 3. Dark shadowed bevel edge on -perp side
      const lipLoGeo = new THREE.BoxGeometry(wHalf * 0.95, liftH * 1.1, segLen + wHalf * 0.3);
      _pTmp
        .copy(mid)
        .addScaledVector(_segPerp, -wHalf * 0.95)
        .addScaledVector(surfNormal, liftH * 0.35);
      _mTmp.compose(_pTmp, _qTmp, _sTmp);
      appendTransformedGeo(buckets, shadowLipMat, lipLoGeo, _mTmp, true);
    };

    const pts = stroke.points;
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = i + 1 < pts.length ? pts[i + 1] : null;
      _nTmp.set(curr.normal[0], curr.normal[1], curr.normal[2]).normalize();
      buildSurfaceTangentFrame(_nTmp, _tRight, _tUp);
      const rand = mulberry32(curr.seed + 503);
      const crackW = THREE.MathUtils.clamp(curr.size * 0.14, 0.014, 0.045);
      const liftH = THREE.MathUtils.clamp(curr.size * 0.08, 0.008, 0.022);

      if (next) {
        const a = new THREE.Vector3(curr.pos[0], curr.pos[1], curr.pos[2]);
        const b = new THREE.Vector3(next.pos[0], next.pos[1], next.pos[2]);
        const midJag = a
          .clone()
          .lerp(b, 0.5)
          .addScaledVector(_tRight, (rand() - 0.5) * crackW * 3.2)
          .addScaledVector(_tUp, (rand() - 0.5) * crackW * 3.2);
        addCrackSegment(a, midJag, _nTmp, crackW, liftH);
        addCrackSegment(midJag, b, _nTmp, crackW, liftH);

        // Occasional branching hairline fork
        if (rand() > 0.55) {
          const forkAng = rand() * Math.PI * 2;
          const forkLen = crackW * (5.5 + rand() * 5.0);
          _ptB
            .copy(midJag)
            .addScaledVector(_tRight, Math.cos(forkAng) * forkLen)
            .addScaledVector(_tUp, Math.sin(forkAng) * forkLen);
          addCrackSegment(midJag, _ptB, _nTmp, crackW * 0.65, liftH * 0.75);
        }
      } else if (pts.length === 1) {
        // Single-click star crack dab
        const a = new THREE.Vector3(curr.pos[0], curr.pos[1], curr.pos[2]);
        for (let arm = 0; arm < 3; arm++) {
          const ang = (arm / 3) * Math.PI * 2 + rand() * 0.9;
          const len = curr.size * (0.45 + rand() * 0.35);
          _ptB
            .copy(a)
            .addScaledVector(_tRight, Math.cos(ang) * len)
            .addScaledVector(_tUp, Math.sin(ang) * len);
          addCrackSegment(a, _ptB, _nTmp, crackW, liftH);
        }
      }
    }
  } else if (stroke.kind === 'chip') {
    const coreDarkMat = getBrushPooledMaterial('#2B251F', 0.96);
    const fractureMat = getBrushPooledMaterial('#6E6458', 0.9);
    const paleLipMat = getBrushPooledMaterial('#DDD3C3', 0.78);
    const shardTemplate = getChipShardTemplate();

    for (let i = 0; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      const rand = mulberry32(pt.seed + 701);
      _nTmp.set(pt.normal[0], pt.normal[1], pt.normal[2]).normalize();
      buildSurfaceTangentFrame(_nTmp, _tRight, _tUp);

      // Build stepped irregular fractured cavity + chipped rim shards
      const chipSides = 6 + Math.floor(rand() * 3);
      const rOuter = pt.size * (0.48 + rand() * 0.25);
      const shape = new THREE.Shape();
      for (let v = 0; v < chipSides; v++) {
        const a = (v / chipSides) * Math.PI * 2;
        const rad = rOuter * (0.58 + rand() * 0.52);
        const sx = Math.cos(a) * rad;
        const sy = Math.sin(a) * rad;
        if (v === 0) shape.moveTo(sx, sy);
        else shape.lineTo(sx, sy);
      }
      shape.closePath();

      _basisMat.makeBasis(_tRight, _tUp, _nTmp);
      _qTmp.setFromRotationMatrix(_basisMat);

      // Outer chipped pale fracture rim
      const outerGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false });
      _pTmp.set(pt.pos[0], pt.pos[1], pt.pos[2]).addScaledVector(_nTmp, 0.002);
      _sTmp.set(1.06, 1.06, 1);
      _mTmp.compose(_pTmp, _qTmp, _sTmp);
      appendTransformedGeo(buckets, paleLipMat, outerGeo, _mTmp, true);

      // Middle rough broken masonry core
      const midGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false });
      _pTmp.set(pt.pos[0], pt.pos[1], pt.pos[2]).addScaledVector(_nTmp, 0.009);
      _sTmp.set(0.84, 0.84, 1);
      _mTmp.compose(_pTmp, _qTmp, _sTmp);
      appendTransformedGeo(buckets, fractureMat, midGeo, _mTmp, true);

      // Deep dark chipped cavity pocket
      const innerGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: false });
      _pTmp.set(pt.pos[0], pt.pos[1], pt.pos[2]).addScaledVector(_nTmp, 0.016);
      _sTmp.set(0.58, 0.58, 1);
      _mTmp.compose(_pTmp, _qTmp, _sTmp);
      appendTransformedGeo(buckets, coreDarkMat, innerGeo, _mTmp, true);

      // 3D chipped stone rim shards along upper edge
      for (let sh = 0; sh < 4; sh++) {
        const sa = rand() * Math.PI * 2;
        _pTmp
          .set(pt.pos[0], pt.pos[1], pt.pos[2])
          .addScaledVector(_tRight, Math.cos(sa) * rOuter * 0.82)
          .addScaledVector(_tUp, Math.sin(sa) * rOuter * 0.82)
          .addScaledVector(_nTmp, 0.016);
        _sTmp.set(rOuter * 0.22, rOuter * 0.14, 0.018);
        _mTmp.compose(_pTmp, _qTmp, _sTmp);
        appendTransformedGeo(buckets, sh % 2 === 0 ? paleLipMat : fractureMat, shardTemplate, _mTmp);
      }
    }
  }

  // Merge each pooled material bucket into a single lightweight stroke Mesh
  buckets.forEach((geos, mat) => {
    if (geos.length === 0) return;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) {
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
    }
    if (!merged) return;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = stroke.kind !== 'crack' && stroke.kind !== 'chip';
    m.receiveShadow = true;
    group.add(m);
  });

  return group;
}
