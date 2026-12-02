import type {
  BuildingMaterialId,
  BuildingStylePack,
  BuildingStylePackId,
  CottagePieceCategory,
  CottagePieceDef,
  CottagePieceId,
  InventoryStack,
} from '../types/maker';

export const BUILDING_STYLE_PACKS: BuildingStylePack[] = [
  {
    id: 'woodlandCottage',
    name: 'Woodland Cottage',
    blurb: 'Aged lime plaster, dark oak timber, mossy thatch & whitewashed pickets',
    wallPrimary: 'wattlePlaster',
    wallSecondary: 'mossyFieldstone',
    roofCover: 'mossyThatch',
    foundationMaterial: 'mossyFieldstone',
    fenceMaterial: 'agedWhitewash',
    trimTint: '#4F341F',
    accentSwatch: '#8FA35B',
  },
  {
    id: 'storybookStone',
    name: 'Storybook Slate',
    blurb: 'Mossy fieldstone masonry, curved blue-slate scallops & warm oak trim',
    wallPrimary: 'mossyFieldstone',
    wallSecondary: 'wattlePlaster',
    roofCover: 'blueScallopSlate',
    foundationMaterial: 'mossyFieldstone',
    fenceMaterial: 'agedWhitewash',
    trimTint: '#5B3E28',
    accentSwatch: '#5C82A8',
  },
  {
    id: 'timberLodge',
    name: 'Forest Timber',
    blurb: 'Hand-hewn cabin logs, weathered cedar shakes & rustic rail fences',
    wallPrimary: 'roundLogs',
    wallSecondary: 'timberPlank',
    roofCover: 'cedarShingle',
    foundationMaterial: 'randomCobble',
    fenceMaterial: 'weatheredSlats',
    trimTint: '#3E2716',
    accentSwatch: '#9A6B44',
  },
];

export const STYLE_PACK_BY_ID: Record<BuildingStylePackId, BuildingStylePack> = {
  woodlandCottage: BUILDING_STYLE_PACKS[0],
  storybookStone: BUILDING_STYLE_PACKS[1],
  timberLodge: BUILDING_STYLE_PACKS[2],
};

export const COTTAGE_CATEGORIES: { id: CottagePieceCategory; label: string }[] = [
  { id: 'structure', label: 'Structure' },
  { id: 'roofs', label: 'Roofs' },
  { id: 'porch', label: 'Porch & Trim' },
  { id: 'yard', label: 'Yard & Fence' },
  { id: 'interior', label: 'Interior' },
];

export const COTTAGE_MATERIAL_SWATCHES: {
  id: BuildingMaterialId;
  label: string;
  swatch: string;
}[] = [
  { id: 'wattlePlaster', label: 'Lime Plaster', swatch: '#DFD4BC' },
  { id: 'mossyFieldstone', label: 'Mossy Stone', swatch: '#7A8374' },
  { id: 'agedWhitewash', label: 'Whitewash', swatch: '#EAE5D8' },
  { id: 'roundLogs', label: 'Cabin Logs', swatch: '#70482A' },
  { id: 'timberPlank', label: 'Oak Timber', swatch: '#8B5A34' },
  { id: 'masonryBrick', label: 'Cottage Brick', swatch: '#9A5140' },
  { id: 'mossyThatch', label: 'Mossy Thatch', swatch: '#7E8C44' },
  { id: 'blueScallopSlate', label: 'Blue Slate', swatch: '#527396' },
  { id: 'cedarShingle', label: 'Cedar Shingle', swatch: '#7D5C40' },
  { id: 'thatchedStraw', label: 'Golden Thatch', swatch: '#BA9648' },
  { id: 'clayTile', label: 'Clay Tile', swatch: '#B8553B' },
  { id: 'weatheredSlats', label: 'Weathered Wood', swatch: '#7E7466' },
];

const WALL_MATERIALS: BuildingMaterialId[] = [
  'wattlePlaster',
  'mossyFieldstone',
  'agedWhitewash',
  'roundLogs',
  'timberPlank',
  'masonryBrick',
  'randomCobble',
];

const ROOF_MATERIALS: BuildingMaterialId[] = [
  'mossyThatch',
  'blueScallopSlate',
  'cedarShingle',
  'thatchedStraw',
  'clayTile',
  'weatheredSlats',
];

const FENCE_MATERIALS: BuildingMaterialId[] = [
  'agedWhitewash',
  'timberPlank',
  'weatheredSlats',
  'roundLogs',
];

const STONE_MATERIALS: BuildingMaterialId[] = [
  'mossyFieldstone',
  'randomCobble',
  'squareFlagstone',
  'hewnStone',
  'masonryBrick',
  'timberPlank',
];

export const COTTAGE_PIECES: CottagePieceDef[] = [
  // ===================== STRUCTURE =====================
  {
    id: 'cottageFoundation',
    label: 'Fieldstone Plinth',
    shortLabel: 'Plinth Floor',
    category: 'structure',
    blurb: 'Walkable 2×2m cottage floor with mossy stone foundation skirt that settles into slopes.',
    snapKind: 'foundation',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: STONE_MATERIALS,
    footprint: [2.0, 0.36, 2.0],
    costs: [{ itemId: 'river_stone', qty: 1 }, { itemId: 'wood_log', qty: 1 }],
    walkableHeight: 0.365,
    isFloor: true,
    isSolid: false,
  },
  {
    id: 'cottageWall',
    label: 'Cottage Wall',
    shortLabel: 'Cottage Wall',
    category: 'structure',
    blurb: 'Hand-troweled lime plaster or mossy fieldstone wall with rough-hewn oak timber framing.',
    snapKind: 'wall',
    defaultMaterial: 'wattlePlaster',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.0, 2.15, 0.42],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'river_stone', qty: 1 }],
    isPerimeter: true,
    isSolid: true,
  },
  {
    id: 'cottageHalfWall',
    label: 'Cottage Half Wall',
    shortLabel: 'Half Wall',
    category: 'structure',
    blurb: '1.1m hand-crafted half-height wall to raise ceiling height, stack attic knee-walls, or frame porches.',
    snapKind: 'wall',
    defaultMaterial: 'wattlePlaster',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.0, 1.1, 0.42],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isPerimeter: true,
    isSolid: true,
  },
  {
    id: 'cottageLoftWindow',
    label: 'Half Window Wall',
    shortLabel: 'Loft Window',
    category: 'structure',
    blurb: '1.1m upper-story clerestory window wall with warm glowing leaded panes that stacks on any wall.',
    snapKind: 'wall',
    defaultMaterial: 'wattlePlaster',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.0, 1.1, 0.44],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isPerimeter: true,
    hasWarmGlow: true,
    isSolid: true,
  },
  {
    id: 'archedWindowWall',
    label: 'Arched Window Wall',
    shortLabel: 'Window Wall',
    category: 'structure',
    blurb: 'Cottage wall with a warm glowing leaded window, stone sill, and blooming flower box.',
    snapKind: 'wall',
    defaultMaterial: 'wattlePlaster',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.0, 2.15, 0.46],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'river_stone', qty: 1 }],
    isPerimeter: true,
    hasWarmGlow: true,
    isSolid: true,
  },
  {
    id: 'archedDoorway',
    label: 'Arched Cottage Door',
    shortLabel: 'Arched Door',
    category: 'structure',
    blurb: 'Tall swinging oak plank door nestled in irregular fieldstone voussoirs with generous headroom.',
    snapKind: 'wall',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.0, 2.65, 0.48],
    costs: [{ itemId: 'wood_log', qty: 2 }],
    isDoor: true,
    isPerimeter: true,
    hasWarmGlow: true,
    isSolid: true,
  },
  {
    id: 'hobbitDoor',
    label: 'Round Hobbit Door',
    shortLabel: 'Round Door',
    category: 'structure',
    blurb: 'Tall circular storybook timber door with a brass knob and curved stone surround.',
    snapKind: 'wall',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.0, 2.6, 0.5],
    costs: [{ itemId: 'wood_log', qty: 2 }, { itemId: 'river_stone', qty: 1 }],
    isDoor: true,
    isPerimeter: true,
    hasWarmGlow: true,
    isSolid: true,
  },
  {
    id: 'cottageTurret',
    label: 'Round Cottage Turret',
    shortLabel: 'Round Turret',
    category: 'structure',
    blurb: 'Curved fairytale corner or rooftop tower—stretches down to meet sloped roofs and resizes in height.',
    snapKind: 'turret',
    defaultMaterial: 'wattlePlaster',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.3, 3.1, 2.3],
    costs: [{ itemId: 'river_stone', qty: 2 }, { itemId: 'wood_log', qty: 1 }],
    isPerimeter: true,
    hasWarmGlow: true,
    isSolid: true,
  },
  {
    id: 'timberBeamPost',
    label: 'Hand-Hewn Post',
    shortLabel: 'Timber Post',
    category: 'structure',
    blurb: 'Slightly crooked adze-carved oak corner post with diagonal brace.',
    snapKind: 'wall',
    defaultMaterial: 'timberPlank',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [0.34, 2.2, 0.34],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isSolid: true,
  },

  // ===================== ROOFS =====================
  {
    id: 'mossyThatchRoof',
    label: 'Mossy Thatch Roof',
    shortLabel: 'Mossy Thatch',
    category: 'roofs',
    blurb: 'Thick, gently sagging woodland thatch roof with rolled eaves and sculpted moss tufts.',
    snapKind: 'roof',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ROOF_MATERIALS,
    footprint: [2.45, 1.5, 2.24],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'forest_herbs', qty: 1 }],
    isRoof: true,
  },
  {
    id: 'scallopedSlateRoof',
    label: 'Scalloped Shingle Roof',
    shortLabel: 'Scallop Roof',
    category: 'roofs',
    blurb: 'Swooping storybook roof layered with overlapping curved blue-slate or cedar shingles.',
    snapKind: 'roof',
    defaultMaterial: 'blueScallopSlate',
    allowedMaterials: ROOF_MATERIALS,
    footprint: [2.42, 1.55, 2.22],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'river_stone', qty: 1 }],
    isRoof: true,
  },
  {
    id: 'cottageGable',
    label: 'Cross-Gable Wing',
    shortLabel: 'Gable End',
    category: 'roofs',
    blurb: 'Half-timber attic gable that automatically extends a pitched roof wing into the main roof.',
    snapKind: 'roof',
    defaultMaterial: 'wattlePlaster',
    allowedMaterials: WALL_MATERIALS,
    footprint: [2.05, 1.48, 0.48],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isRoof: true,
    hasWarmGlow: true,
  },
  {
    id: 'eyebrowDormer',
    label: 'Eyebrow Dormer',
    shortLabel: 'Eyebrow Dormer',
    category: 'roofs',
    blurb: 'Curved fairytale dormer window—click anywhere on a built roof to morph it seamlessly into the slope.',
    snapKind: 'roof',
    defaultMaterial: 'blueScallopSlate',
    allowedMaterials: ROOF_MATERIALS,
    footprint: [1.35, 1.25, 1.65],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'river_stone', qty: 1 }],
    isRoof: true,
    hasWarmGlow: true,
  },
  {
    id: 'roofGableWindow',
    label: 'Pitched Roof Dormer',
    shortLabel: 'Roof Dormer',
    category: 'roofs',
    blurb: 'Peaked storybook attic dormer with its own miniature gable roof—place anywhere on a built roof.',
    snapKind: 'roof',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ROOF_MATERIALS,
    footprint: [1.38, 1.38, 1.75],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'river_stone', qty: 1 }],
    isRoof: true,
    hasWarmGlow: true,
  },
  {
    id: 'conicalTurretRoof',
    label: 'Conical Turret Cap',
    shortLabel: 'Turret Cap',
    category: 'roofs',
    blurb: 'Pointed mossy shingled spire crafted to crown a round cottage turret.',
    snapKind: 'turretRoof',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ROOF_MATERIALS,
    footprint: [2.7, 2.35, 2.7],
    costs: [{ itemId: 'wood_log', qty: 2 }, { itemId: 'forest_herbs', qty: 1 }],
    isRoof: true,
  },
  {
    id: 'stoneChimney',
    label: 'Smoking Stone Chimney',
    shortLabel: 'Chimney',
    category: 'roofs',
    blurb: 'Tapered fieldstone chimney stack that curls soft hearth smoke into the treetops.',
    snapKind: 'roof',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: STONE_MATERIALS,
    footprint: [0.95, 2.7, 0.95],
    costs: [{ itemId: 'river_stone', qty: 2 }],
    isRoof: false,
    hasChimneySmoke: true,
  },

  // ===================== PORCH & TRIM =====================
  {
    id: 'timberPorchShelter',
    label: 'Timber Front Porch',
    shortLabel: 'Front Porch',
    category: 'porch',
    blurb: 'Tall gabled oak entry overhang with hand-hewn posts, mossy roof, and warm porch lantern.',
    snapKind: 'porch',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ROOF_MATERIALS,
    footprint: [2.25, 2.85, 1.65],
    costs: [{ itemId: 'wood_log', qty: 2 }],
    hasWarmGlow: true,
    isRoof: false,
  },
  {
    id: 'stonePorchSteps',
    label: 'Flagstone Porch Steps',
    shortLabel: 'Porch Steps',
    category: 'porch',
    blurb: 'Walkable hand-laid mossy stone steps rising gently to your cottage threshold.',
    snapKind: 'porch',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: STONE_MATERIALS,
    footprint: [2.0, 0.42, 1.15],
    costs: [{ itemId: 'river_stone', qty: 1 }],
    walkableHeight: 0.36,
  },
  {
    id: 'windowFlowerBox',
    label: 'Cottage Flower Box',
    shortLabel: 'Flower Box',
    category: 'porch',
    blurb: 'Weathered timber sill planter overflowing with trailing woodland blooms.',
    snapKind: 'wallAccent',
    defaultMaterial: 'timberPlank',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [1.12, 0.44, 0.42],
    costs: [{ itemId: 'forest_herbs', qty: 1 }],
  },
  {
    id: 'climbingIvyDrape',
    label: 'Climbing Ivy & Roses',
    shortLabel: 'Ivy Vine',
    category: 'porch',
    blurb: 'Organic cascading forest ivy and wild blossoms that hug cottage walls and eaves.',
    snapKind: 'wallAccent',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ['mossyThatch'],
    footprint: [1.85, 1.95, 0.32],
    costs: [{ itemId: 'forest_herbs', qty: 1 }],
  },
  {
    id: 'cottageLantern',
    label: 'Porch Lantern Sconce',
    shortLabel: 'Wall Lantern',
    category: 'porch',
    blurb: 'Forged iron wall lantern casting a warm golden pool outside your door.',
    snapKind: 'wallAccent',
    defaultMaterial: 'rustedIron',
    allowedMaterials: ['rustedIron', 'timberPlank'],
    footprint: [0.36, 0.56, 0.42],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    hasWarmGlow: true,
  },

  // ===================== YARD & FENCE =====================
  {
    id: 'organicPicketFence',
    label: 'White Picket Fence',
    shortLabel: 'Picket Fence',
    category: 'yard',
    blurb: 'Organically imperfect whitewashed pickets—every slat slightly varied and hillside-fitted.',
    snapKind: 'fence',
    defaultMaterial: 'agedWhitewash',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [2.0, 0.96, 0.24],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isSolid: true,
  },
  {
    id: 'picketGardenGate',
    label: 'Picket Garden Gate',
    shortLabel: 'Garden Gate',
    category: 'yard',
    blurb: 'Interactive swinging white picket yard gate with wrought-iron latch.',
    snapKind: 'fence',
    defaultMaterial: 'agedWhitewash',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [1.5, 1.0, 0.24],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isDoor: true,
    isSolid: true,
  },
  {
    id: 'steppingStonePath',
    label: 'Stepping-Stone Path',
    shortLabel: 'Stone Path',
    category: 'yard',
    blurb: 'Irregular hand-set garden flagstones nestled into forest grass and clover.',
    snapKind: 'groundDecor',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: STONE_MATERIALS,
    footprint: [1.55, 0.08, 2.0],
    costs: [{ itemId: 'river_stone', qty: 1 }],
    preferFreePlace: true,
  },
  {
    id: 'wildflowerBed',
    label: 'Wildflower Garden Bed',
    shortLabel: 'Wildflowers',
    category: 'yard',
    blurb: 'Breeze-swaying foxgloves, daisies, lavender, and ferns bordering cottage paths.',
    snapKind: 'groundDecor',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ['mossyThatch'],
    footprint: [1.7, 0.65, 1.15],
    costs: [{ itemId: 'forest_herbs', qty: 1 }],
    preferFreePlace: true,
  },
  {
    id: 'woodlandHedge',
    label: 'Woodland Hedgerow',
    shortLabel: 'Hedgerow',
    category: 'yard',
    blurb: 'Soft sculpted mossy bush border dotted with tiny meadow blossoms.',
    snapKind: 'fence',
    defaultMaterial: 'mossyThatch',
    allowedMaterials: ['mossyThatch'],
    footprint: [2.0, 0.95, 0.85],
    costs: [{ itemId: 'forest_herbs', qty: 1 }],
    isSolid: true,
    preferFreePlace: true,
  },
  {
    id: 'gardenBench',
    label: 'Rustic Yard Bench',
    shortLabel: 'Yard Bench',
    category: 'yard',
    blurb: 'Weathered split-log bench for resting beneath the trees or beside the porch.',
    snapKind: 'groundDecor',
    defaultMaterial: 'timberPlank',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [1.5, 0.78, 0.62],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isSolid: true,
    preferFreePlace: true,
  },
  {
    id: 'stoneWell',
    label: 'Mossy Wishing Well',
    shortLabel: 'Wishing Well',
    category: 'yard',
    blurb: 'Cobbled village centerpiece with timber crank, bucket, and tiny mossy roof.',
    snapKind: 'groundDecor',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: STONE_MATERIALS,
    footprint: [1.65, 2.25, 1.65],
    costs: [{ itemId: 'river_stone', qty: 2 }, { itemId: 'wood_log', qty: 1 }],
    isSolid: true,
    preferFreePlace: true,
  },

  // ===================== INTERIOR =====================
  {
    id: 'stoneHearth',
    label: 'Cozy Stone Hearth',
    shortLabel: 'Hearth',
    category: 'interior',
    blurb: 'Crackling stone fireplace with timber mantel and warm amber glow.',
    snapKind: 'interior',
    defaultMaterial: 'mossyFieldstone',
    allowedMaterials: STONE_MATERIALS,
    footprint: [1.65, 2.05, 0.88],
    costs: [{ itemId: 'river_stone', qty: 2 }, { itemId: 'wood_log', qty: 1 }],
    hasWarmGlow: true,
    hasChimneySmoke: true,
    isSolid: true,
  },
  {
    id: 'cottageTable',
    label: 'Oak Tea Table',
    shortLabel: 'Tea Table',
    category: 'interior',
    blurb: 'Hand-joined oak dining table with benches, stoneware mugs, and a warm candle.',
    snapKind: 'interior',
    defaultMaterial: 'timberPlank',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [1.6, 0.82, 1.15],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    hasWarmGlow: true,
    isSolid: true,
    preferFreePlace: true,
  },
  {
    id: 'quiltBed',
    label: 'Patchwork Cottage Bed',
    shortLabel: 'Quilt Bed',
    category: 'interior',
    blurb: 'Timber-framed woodland bed topped with a cozy hand-stitched quilt and pillows.',
    snapKind: 'interior',
    defaultMaterial: 'timberPlank',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [1.25, 0.82, 1.85],
    costs: [{ itemId: 'wood_log', qty: 1 }, { itemId: 'forest_herbs', qty: 1 }],
    isSolid: true,
    preferFreePlace: true,
  },
  {
    id: 'bookshelf',
    label: 'Storybook Shelf',
    shortLabel: 'Bookshelf',
    category: 'interior',
    blurb: 'Tall oak shelf lined with leather-bound tales, honey jars, and dried herbs.',
    snapKind: 'interior',
    defaultMaterial: 'timberPlank',
    allowedMaterials: FENCE_MATERIALS,
    footprint: [1.35, 1.82, 0.45],
    costs: [{ itemId: 'wood_log', qty: 1 }],
    isSolid: true,
  },
  {
    id: 'wovenRug',
    label: 'Braided Meadow Rug',
    shortLabel: 'Woven Rug',
    category: 'interior',
    blurb: 'Soft circular braided cottage hearth rug in warm woodland tones.',
    snapKind: 'interior',
    defaultMaterial: 'thatchedStraw',
    allowedMaterials: ['thatchedStraw', 'clayTile', 'blueScallopSlate'],
    footprint: [1.8, 0.04, 1.8],
    costs: [{ itemId: 'forest_herbs', qty: 1 }],
    walkableHeight: 0.042,
    preferFreePlace: true,
  },
];

export const COTTAGE_PIECE_BY_ID: Record<CottagePieceId, CottagePieceDef> = COTTAGE_PIECES.reduce(
  (acc, piece) => {
    acc[piece.id] = piece;
    return acc;
  },
  {} as Record<CottagePieceId, CottagePieceDef>
);

export function getDefaultMaterialForPieceInPack(
  pieceId: CottagePieceId,
  packId: BuildingStylePackId
): BuildingMaterialId {
  const piece = COTTAGE_PIECE_BY_ID[pieceId];
  const pack = STYLE_PACK_BY_ID[packId] ?? BUILDING_STYLE_PACKS[0];
  if (!piece) return pack.wallPrimary;

  if (piece.id === 'cottageFoundation' || piece.id === 'stonePorchSteps' || piece.id === 'steppingStonePath' || piece.id === 'stoneWell' || piece.id === 'stoneChimney' || piece.id === 'stoneHearth') {
    return pack.foundationMaterial;
  }
  if (piece.id === 'organicPicketFence' || piece.id === 'picketGardenGate') {
    return pack.fenceMaterial;
  }
  if (
    piece.id === 'mossyThatchRoof' ||
    piece.id === 'scallopedSlateRoof' ||
    piece.id === 'conicalTurretRoof' ||
    piece.id === 'eyebrowDormer' ||
    piece.id === 'roofGableWindow' ||
    piece.id === 'timberPorchShelter'
  ) {
    if (piece.id === 'scallopedSlateRoof' && packId === 'woodlandCottage') return 'blueScallopSlate';
    if (piece.id === 'mossyThatchRoof' && packId === 'storybookStone') return 'mossyThatch';
    return pack.roofCover;
  }
  if (
    piece.id === 'cottageWall' ||
    piece.id === 'cottageHalfWall' ||
    piece.id === 'cottageLoftWindow' ||
    piece.id === 'archedWindowWall' ||
    piece.id === 'cottageTurret' ||
    piece.id === 'cottageGable'
  ) {
    return pack.wallPrimary;
  }
  if (piece.id === 'archedDoorway' || piece.id === 'hobbitDoor') {
    return pack.wallSecondary;
  }
  return piece.defaultMaterial;
}

export const STARTER_BUILDER_POUCH: InventoryStack[] = [
  { itemId: 'wood_log', qty: 18 },
  { itemId: 'river_stone', qty: 14 },
  { itemId: 'forest_herbs', qty: 10 },
];

export const RESOURCE_DISPLAY_NAMES: Record<string, string> = {
  wood_log: 'Wood',
  river_stone: 'Stone',
  forest_herbs: 'Herbs & Thatch',
  cave_moss: 'Moss',
};

export const COTTAGE_WOODLAND_NAMES = [
  'Mossbrook Nook',
  'Bramble Hollow',
  'Acorn Cottage',
  'Fernwood Rest',
  'Clover Hearth',
  'Willow Thatch',
  'Honeydew Croft',
  'Thistledown Den',
];

export const WOODLAND_VILLAGER_PROFILES: {
  name: string;
  role: string;
  tunicColor: string;
  hairColor: string;
  apronColor?: string;
  hatColor?: string;
  greetings: string[];
}[] = [
  {
    name: 'Pippin',
    role: 'Woodland Baker',
    tunicColor: '#8C4A27',
    hairColor: '#5C3A21',
    apronColor: '#F3ECE0',
    greetings: [
      'Oh, what a cozy hearth! I just put a honey loaf on to warm.',
      'The picket fence out front makes the whole clearing feel like home!',
    ],
  },
  {
    name: 'Clover',
    role: 'Village Herbalist',
    tunicColor: '#3E6B48',
    hairColor: '#7A4B2A',
    hatColor: '#6D5438',
    greetings: [
      'Those wildflowers by the stepping stones are thriving already.',
      'Thank you for building such a sunlit little nook in the woods!',
    ],
  },
  {
    name: 'Bramble',
    role: 'Beekeeper',
    tunicColor: '#B57B2C',
    hairColor: '#3D2B1F',
    hatColor: '#C4A46A',
    greetings: [
      'The bees adore the flower boxes on your windowsills!',
      'There is nothing finer than chimney smoke drifting through the oaks.',
    ],
  },
  {
    name: 'Hazel',
    role: 'Woodcarver',
    tunicColor: '#48607A',
    hairColor: '#8C5230',
    apronColor: '#7A5638',
    greetings: [
      'Fine timber joinery here—every post has honest hand-hewn character.',
      'I am carving a little wooden signpost for our growing village!',
    ],
  },
  {
    name: 'Tansy',
    role: 'Gardener',
    tunicColor: '#7E4D6B',
    hairColor: '#422C1D',
    hatColor: '#5A7349',
    greetings: [
      'Mind the mossy stones on the path—I just swept them tidy.',
      'Our woodland hamlet is turning into a proper storybook village!',
    ],
  },
  {
    name: 'Rowan',
    role: 'Storyteller',
    tunicColor: '#6E3B2B',
    hairColor: '#B3A492',
    greetings: [
      'Pull up a chair by the hearth whenever you need a breather, builder.',
      'Every cottage you raise adds another chapter to this forest.',
    ],
  },
];
