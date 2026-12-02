import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Crosshair,
  Eye,
  Grid2x2,
  Hammer,
  Home,
  Layers,
  Magnet,
  Maximize2,
  Minus,
  Move,
  Navigation,
  Orbit,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type {
  BuildingMaterialId,
  BuildingStylePackId,
  BuilderHudSnapshot,
  CottageInteractAction,
  CottagePieceCategory,
  CottagePieceDef,
  CottagePieceId,
  InventoryStack,
  PlayerCottageCluster,
} from '../../types/maker';
import {
  BUILDING_STYLE_PACKS,
  COTTAGE_CATEGORIES,
  COTTAGE_MATERIAL_SWATCHES,
  COTTAGE_PIECES,
  COTTAGE_PIECE_BY_ID,
  RESOURCE_DISPLAY_NAMES,
} from '../../data/cottageBuildingCatalog';

interface PlayerBuilderDockProps {
  snapshot: BuilderHudSnapshot;
  clusters: PlayerCottageCluster[];
  inventoryStacks: InventoryStack[];
  onSelectCategory: (cat: CottagePieceCategory) => void;
  onSelectPiece: (id: CottagePieceId) => void;
  onSelectMaterial: (mat: BuildingMaterialId) => void;
  onSelectStylePack: (packId: BuildingStylePackId) => void;
  onToggleBirdEye: () => void;
  onToggleDetachedCam: () => void;
  onFocusStructure: () => void;
  onToggleNavigate: () => void;
  onToggleFreePlace: () => void;
  onRotate: (dir?: 1 | -1) => void;
  onCycleVariant: () => void;
  onStepElevation: (delta: 1 | -1) => void;
  onToggleResizeMode: () => void;
  onToggleMoveMode: () => void;
  onNudgeMovePos: (patch: Partial<{ x: number; y: number; z: number }>) => void;
  onDoneMove: () => void;
  onSetPieceAction: (pieceId: string, action: CottageInteractAction) => void;
  onAutoFitRoof: () => void;
  onResizeRoofDims: (patch: Partial<{ width: number; length: number; height: number }>) => void;
  onDoneResizeRoof: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onToggleRemove: () => void;
  onUndo: () => void;
  onCloseBuildMode: () => void;
  onPromoteToLevel: () => void;
  onResetVillage: () => void;
}

/**
 * Handcrafted minimal architectural silhouette icons for cottage building pieces.
 */
function PieceGlyph({ pieceId }: { pieceId: CottagePieceId }) {
  const stroke = 'currentColor';
  switch (pieceId) {
    case 'cottageFoundation':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 15l10-5 10 5-10 5-10-5z" />
          <path d="M4 15v5l10 5 10-5v-5" />
          <path d="M14 20v5" />
        </svg>
      );
    case 'cottageWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="20" height="16" rx="1" />
          <path d="M14 6v16M4 14h20M4 6l10 8M24 6l-10 8" strokeOpacity="0.65" />
        </svg>
      );
    case 'cottageHalfWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="13" width="20" height="9" rx="1" />
          <path d="M3 13h22M14 13v9" strokeOpacity="0.7" />
          <path d="M9 13l5 4.5L19 13" strokeOpacity="0.55" />
        </svg>
      );
    case 'archedWindowWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="20" height="16" rx="1" />
          <path d="M10 18v-5a4 4 0 0 1 8 0v5z" />
          <path d="M14 9v9M10 14h8" />
        </svg>
      );
    case 'cottageLoftWindow':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="13" width="20" height="9" rx="1" />
          <rect x="9" y="15" width="10" height="5" rx="0.5" />
          <path d="M14 15v5M9 17.5h10" strokeOpacity="0.75" />
        </svg>
      );
    case 'archedDoorway':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 23V12a6 6 0 0 1 12 0v11" />
          <path d="M5 23h18" />
          <circle cx="16.5" cy="16.5" r="0.9" fill={stroke} />
        </svg>
      );
    case 'hobbitDoor':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="14" cy="15" r="8" />
          <circle cx="14" cy="15" r="1.2" fill={stroke} />
          <path d="M10 8.5v13M18 8.5v13" strokeOpacity="0.55" />
        </svg>
      );
    case 'cottageTurret':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 7c0-1.5 12-1.5 12 0v15c0 1.5-12 1.5-12 0V7z" />
          <path d="M12.5 13h3v3h-3z" />
        </svg>
      );
    case 'timberBeamPost':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4v20M9 9l5-3 5 3M10 24h8" />
        </svg>
      );
    case 'mossyThatchRoof':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 19c4-6 7-11 11-11s7 5 11 11c-2.5 1.5-19.5 1.5-22 0z" />
          <path d="M7 15c3 1 11 1 14 0" strokeOpacity="0.6" />
        </svg>
      );
    case 'scallopedSlateRoof':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 20Q14 4 25 20" />
          <path d="M6 19c1.5 1.5 3.5 1.5 5 0 1.5 1.5 3.5 1.5 5 0 1.5 1.5 3.5 1.5 5 0" />
        </svg>
      );
    case 'cottageGable':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 21L14 7l10 14H4z" />
          <rect x="12" y="14" width="4" height="4" />
        </svg>
      );
    case 'eyebrowDormer':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19c2-6 5-9 10-9s8 3 10 9" />
          <circle cx="14" cy="16" r="3" />
        </svg>
      );
    case 'roofGableWindow':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 14l9-7 9 7" />
          <path d="M8 12v9h12v-9" />
          <rect x="11" y="14" width="6" height="5" />
          <path d="M14 14v5" />
        </svg>
      );
    case 'conicalTurretRoof':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4c-2 6-5 12-8 17h16c-3-5-6-11-8-17z" />
          <circle cx="14" cy="3.5" r="1" fill={stroke} />
        </svg>
      );
    case 'stoneChimney':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 23l1-12h6l1 12H10z" />
          <path d="M10 11h8M14 8c0-2 2-2 2-4" />
        </svg>
      );
    case 'timberPorchShelter':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 13l10-6 10 6" />
          <path d="M7 12v11M21 12v11M14 10v3" />
        </svg>
      );
    case 'stonePorchSteps':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 21h18v-4H8v-4h15V9H11v4" />
        </svg>
      );
    case 'windowFlowerBox':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 15h16l-1.5 6h-13L6 15z" />
          <path d="M10 15c0-3 2-5 4-5s4 2 4 5M8 15c0-2 1-4 2-4M20 15c0-2-1-4-2-4" />
        </svg>
      );
    case 'climbingIvyDrape':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 6c4 4-2 8 2 13s4 4 4 4M18 6c-3 4 2 7-1 12" />
          <circle cx="9" cy="11" r="1.4" />
          <circle cx="17" cy="13" r="1.4" />
          <circle cx="12" cy="18" r="1.4" />
        </svg>
      );
    case 'cottageLantern':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8h10v3" />
          <path d="M12 11h8l-1 9h-6l-1-9z" />
          <path d="M16 14v3" />
        </svg>
      );
    case 'organicPicketFence':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 22V10l1.5-2.5L8 10v12M12.5 22V9l1.5-2.5L15.5 9v13M20 22V10.5l1.5-2.2L23 10.5V22" />
          <path d="M4 13.5h20M4 18.5h20" />
        </svg>
      );
    case 'picketGardenGate':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7v16M23 7v16M8 21V11c3-2.5 9-2.5 12 0v10M8 15h12M14 10v11" />
        </svg>
      );
    case 'steppingStonePath':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="11" cy="20" rx="4.2" ry="2.4" />
          <ellipse cx="17" cy="14" rx="4" ry="2.2" />
          <ellipse cx="12" cy="8.5" rx="3.4" ry="2" />
        </svg>
      );
    case 'wildflowerBed':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 21h18M9 21v-7M14 21V11M19 21v-6" />
          <circle cx="9" cy="12" r="2" />
          <circle cx="14" cy="9" r="2.2" />
          <circle cx="19" cy="13" r="2" />
        </svg>
      );
    case 'woodlandHedge':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 20c0-4 2-7 5-7 1-3 4-4 6-3 3-1 6 1 6 4 2 0 3 2 3 6H4z" />
        </svg>
      );
    case 'gardenBench':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h18M5 16h18M7 12v10M21 12v10" />
        </svg>
      );
    case 'stoneWell':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 12l8-6 8 6M9 11v6M19 11v6M8 17h12v5H8v-5z" />
        </svg>
      );
    case 'stoneHearth':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 22V9h16v13M10 22v-6a4 4 0 0 1 8 0v6" />
          <path d="M14 19c1-1.5 1-3 0-4-1 1-1 2.5 0 4z" />
        </svg>
      );
    case 'cottageTable':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 13h20M7 13v9M21 13v9M14 13V9" />
        </svg>
      );
    case 'quiltBed':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 21V11M23 21v-6M5 17h18M7 14h4v3H7z" />
        </svg>
      );
    case 'bookshelf':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="5" width="14" height="18" rx="1" />
          <path d="M7 11h14M7 17h14M11 7v4M14 13v4M17 19v4" />
        </svg>
      );
    case 'wovenRug':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="14" cy="14" rx="9" ry="5.5" />
          <ellipse cx="14" cy="14" rx="4.5" ry="2.6" />
        </svg>
      );
    case 'crossbeamTimberWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="20" height="16" rx="1" />
          <path d="M4 14h20M14 6v16M4 6l10 8M24 6l-10 8M4 22l10-8M24 22l-10-8" />
        </svg>
      );
    case 'jettedUpperWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 10h18v12H5z" />
          <path d="M3 10h22l-2-4H5l-2 4z" />
          <path d="M8 10v3M20 10v3" />
        </svg>
      );
    case 'ashlarBankWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="20" height="16" rx="1" />
          <path d="M4 11.3h20M4 16.6h20M11 6v5.3M17 11.3v5.3M11 16.6V22" />
        </svg>
      );
    case 'pictureBayWindowWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="20" height="16" rx="1" />
          <path d="M8 10l2-2h8l2 2v8H8z" />
          <path d="M12 10v8M16 10v8" />
        </svg>
      );
    case 'roundWindowWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="20" height="16" rx="1" />
          <circle cx="14" cy="14" r="4.5" />
          <path d="M14 9.5v9M9.5 14h9" />
        </svg>
      );
    case 'shutteredWindowWall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="10" height="10" />
          <rect x="4" y="9" width="4" height="10" />
          <rect x="20" y="9" width="4" height="10" />
          <path d="M14 9v10M9 14h10" />
        </svg>
      );
    case 'streetLampPost':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 24V7h7v3M16 10h6l-1 6h-4l-1-6zM9 24h6" />
        </svg>
      );
    case 'rusticTimberFence':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7v16M23 7v16M5 11h18M5 18h18M6 11l16 7M22 11L6 18" />
        </svg>
      );
    case 'rusticTimberGate':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6v17M24 6v17M7 11h14v9H7zM7 11l14 9M21 11L7 20" />
        </svg>
      );
    case 'cobbleRoadPatch':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="7" width="8" height="6" rx="2" />
          <rect x="15" y="7" width="8" height="5" rx="2" />
          <rect x="6" y="15" width="7" height="6" rx="2" />
          <rect x="15" y="14" width="8" height="7" rx="2" />
        </svg>
      );
    case 'villageEntranceArch':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 24V7M23 24V7M3 8h22M8 10h12v4H8z" />
        </svg>
      );
    case 'roofedNoticeBoard':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 10l10-5 10 5M7 11v12M21 11v12M8 12h12v6H8z" />
        </svg>
      );
    case 'townSquareFountain':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19h18l-2 4H7l-2-4zM14 19V9M10 12h8M14 9c-2-3-4-2-4 0M14 9c2-3 4-2 4 0" />
        </svg>
      );
    case 'greatVillageOak':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 24v-8M16 24v-8M8 16c-3 0-4-4-2-7 1-3 5-5 8-5s7 2 8 5c2 3 1 7-2 7H8z" />
        </svg>
      );
    case 'coveredWoodBridge':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12l11-5 11 5M5 12v8M23 12v8M3 20c4-2 18-2 22 0" />
        </svg>
      );
    case 'riverDock':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 15h20M7 15v7M14 15v7M21 15v7M3 22c3-1 6 1 9 0s6-1 9 0 3-1 4 0" />
        </svg>
      );
    case 'woodenRowboat':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 16l4 5h12l4-5H4zM10 16l2-7M18 16l-2-7" />
        </svg>
      );
    case 'horseHitchingArea':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11h18M7 11v11M21 11v11M10 18h8v4h-8z" />
        </svg>
      );
    case 'watermillWheel':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="14" cy="14" r="8" />
          <circle cx="14" cy="14" r="2" />
          <path d="M14 4v20M4 14h20M7 7l14 14M21 7L7 21" />
        </svg>
      );
    case 'grainSilo':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 11l6-6 6 6v12H8V11zM8 15h12M8 19h12" />
        </svg>
      );
    case 'lumberSawmillYard':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="8" cy="18" r="2.2" />
          <circle cx="13" cy="18" r="2.2" />
          <circle cx="10.5" cy="14" r="2.2" />
          <path d="M18 21h6l-1-6h-4l-1 6zM21 15l2-6" />
        </svg>
      );
    case 'blacksmithPlatform':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 10l10-5 10 5M6 10v9M22 10v9M3 19h22v4H3z" />
        </svg>
      );
    case 'coveredMarketCart':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 10h16l-1-4H7l-1 4zM7 10v7h14v-7" />
          <circle cx="9.5" cy="20" r="2.5" />
          <circle cx="18.5" cy="20" r="2.5" />
        </svg>
      );
    case 'signBlacksmith':
    case 'signBakery':
    case 'signMercantile':
    case 'signBank':
    case 'signButcher':
    case 'signGreengrocer':
    case 'signApothecary':
    case 'signTavern':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7v15M5 9h16M9 9v3M17 9v3" />
          <rect x="7" y="12" width="13" height="8" rx="1" />
          <circle cx="13.5" cy="16" r="1.6" />
        </svg>
      );
    case 'blacksmithForge':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 23V11h9v12M16 17h7l-2 5h-4l-1-5z" />
          <path d="M9.5 19c1-1.5 1-3 0-4-1 1-1 2.5 0 4z" />
        </svg>
      );
    case 'weaponToolRack':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 22V8h16v14M10 8v12M14 8v12M18 8v12" />
        </svg>
      );
    case 'bakeryBrickOven':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 22v-7a9 9 0 0 1 18 0v7H5z" />
          <path d="M10 22v-4a4 4 0 0 1 8 0v4" />
        </svg>
      );
    case 'bakeryDisplayRack':
    case 'greengrocerProduceStall':
    case 'apothecaryPotionShelf':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="7" width="18" height="15" rx="1" />
          <path d="M5 12h18M5 17h18" />
          <circle cx="9.5" cy="9.5" r="1" />
          <circle cx="14.5" cy="14.5" r="1" />
          <circle cx="18.5" cy="19.5" r="1" />
        </svg>
      );
    case 'butcherCounterBlock':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="12" width="16" height="4" />
          <path d="M8 16v6M20 16v6M11 8l5 4" />
        </svg>
      );
    case 'hangingHerbBundles':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8h20M8 8v4l-2 5h4l-2-5M14 8v4l-2 6h4l-2-6M20 8v4l-2 5h4l-2-5" />
        </svg>
      );
    case 'mercantileCounter':
    case 'bankTellerCounter':
    case 'tavernBarCounter':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 13h20v9H4zM8 13V8h12v5M11 10h6" />
        </svg>
      );
    default:
      return <Home className="w-5 h-5" />;
  }
}

export const PlayerBuilderDock: React.FC<PlayerBuilderDockProps> = ({
  snapshot,
  clusters,
  inventoryStacks,
  onSelectCategory,
  onSelectPiece,
  onSelectMaterial,
  onSelectStylePack,
  onToggleBirdEye,
  onToggleDetachedCam,
  onFocusStructure,
  onToggleNavigate,
  onToggleFreePlace,
  onRotate,
  onCycleVariant,
  onStepElevation,
  onToggleResizeMode,
  onToggleMoveMode,
  onNudgeMovePos,
  onDoneMove,
  onSetPieceAction,
  onAutoFitRoof,
  onResizeRoofDims,
  onDoneResizeRoof,
  onCopy,
  onPaste,
  onToggleRemove,
  onUndo,
  onCloseBuildMode,
  onPromoteToLevel,
  onResetVillage,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showVillagePanel, setShowVillagePanel] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const qtyByItem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of inventoryStacks) {
      map[s.itemId] = (map[s.itemId] ?? 0) + s.qty;
    }
    return map;
  }, [inventoryStacks]);

  const categoryPieces = useMemo(
    () => COTTAGE_PIECES.filter((p) => p.category === snapshot.selectedCategory),
    [snapshot.selectedCategory]
  );

  const selectedDef: CottagePieceDef | undefined = COTTAGE_PIECE_BY_ID[snapshot.selectedPieceId];
  const allowedSwatches = useMemo(() => {
    if (!selectedDef) return COTTAGE_MATERIAL_SWATCHES;
    return COTTAGE_MATERIAL_SWATCHES.filter((s) => selectedDef.allowedMaterials.includes(s.id));
  }, [selectedDef]);

  const canAffordPiece = (piece: CottagePieceDef): boolean => {
    if (snapshot.economyMode !== 'gatherResources') return true;
    return piece.costs.every((c) => (qtyByItem[c.itemId] ?? 0) >= c.qty);
  };

  const activeRotDeg =
    snapshot.moveMode && snapshot.selectedMoveRotDeg !== null
      ? snapshot.selectedMoveRotDeg
      : snapshot.selectedRoofId && snapshot.selectedRoofRotDeg !== null
      ? snapshot.selectedRoofRotDeg
      : snapshot.rotationDeg;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(920px,calc(100vw-24px))] select-none pointer-events-auto"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Village overview popover */}
      {showVillagePanel && (
        <div
          className="mb-2 ml-auto w-[330px] rounded-xl border p-3.5 shadow-2xl"
          style={{
            backgroundColor: 'rgba(22, 19, 16, 0.96)',
            borderColor: 'rgba(235, 224, 206, 0.18)',
            color: '#F4EDE0',
          }}
        >
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Home className="w-4 h-4 text-[#E09F3E]" />
              <span className="text-xs font-semibold tracking-wide">Your Woodland Village</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowVillagePanel(false);
                setConfirmReset(false);
              }}
              className="text-stone-400 hover:text-stone-100 p-1 rounded"
              title="Close village overview"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center mb-3 py-1.5 rounded-lg bg-white/[0.04]">
            <div>
              <div className="text-sm font-semibold tabular-nums text-[#F4EDE0]">{snapshot.pieceCount}</div>
              <div className="text-[10px] text-stone-400">Pieces</div>
            </div>
            <div>
              <div className="text-sm font-semibold tabular-nums text-[#E09F3E]">{snapshot.cottageCount}</div>
              <div className="text-[10px] text-stone-400">Cottages</div>
            </div>
            <div>
              <div className="text-sm font-semibold tabular-nums text-[#9EC478]">{snapshot.villagerCount}</div>
              <div className="text-[10px] text-stone-400">Villagers</div>
            </div>
          </div>

          {clusters.length === 0 ? (
            <p className="text-[11px] text-stone-400 leading-relaxed mb-3">
              Place a Fieldstone Plinth, cottage walls, an arched door, and a mossy roof to awaken your first woodland cottage.
            </p>
          ) : (
            <div className="max-h-36 overflow-y-auto space-y-1.5 mb-3 pr-1">
              {clusters.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-white/[0.04]"
                >
                  <div>
                    <div className="font-medium text-stone-100">{c.name}</div>
                    <div className="text-[10px] text-stone-400">
                      {c.isComplete
                        ? c.residentName
                          ? `Home of ${c.residentName} (${c.residentRole})`
                          : 'Completed cottage'
                        : 'Needs door, walls & roof'}
                    </div>
                  </div>
                  <span
                    className="text-[10px] font-medium"
                    style={{ color: c.isComplete ? '#9EC478' : '#C9B99F' }}
                  >
                    {c.isComplete ? 'Lived-In' : 'In Progress'}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={snapshot.pieceCount === 0}
              onClick={() => {
                onPromoteToLevel();
                setShowVillagePanel(false);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#E09F3E] text-[#1C1611] hover:bg-[#EBB054] disabled:opacity-40 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Save to Level
            </button>
            {!confirmReset ? (
              <button
                type="button"
                disabled={snapshot.pieceCount === 0}
                onClick={() => setConfirmReset(true)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-stone-300 hover:text-rose-300 bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-40 transition-colors"
              >
                Reset
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onResetVillage();
                  setConfirmReset(false);
                  setShowVillagePanel(false);
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 transition-colors"
              >
                Confirm Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Collapsible Builder Dock */}
      <div
        className="rounded-xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(22, 19, 16, 0.92)',
          borderColor: 'rgba(235, 224, 206, 0.16)',
          color: '#F4EDE0',
        }}
      >
        {/* Top Utility Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-semibold text-[#E09F3E] hover:bg-white/[0.06] transition-colors"
              title={collapsed ? 'Expand builder dock' : 'Collapse builder dock'}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>Cottage Builder</span>
              {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            <span className="h-3.5 w-px bg-white/12" />

            {/* Style Pack Selector */}
            <div className="flex items-center gap-1">
              {BUILDING_STYLE_PACKS.map((pack) => {
                const isSel = snapshot.stylePackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => onSelectStylePack(pack.id)}
                    title={pack.blurb}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      isSel
                        ? 'bg-white/[0.13] text-[#F4EDE0]'
                        : 'text-stone-400 hover:text-stone-200 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm border border-white/25"
                      style={{ backgroundColor: pack.accentSwatch }}
                    />
                    <span className="hidden sm:inline">{pack.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Action Tools */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={onToggleNavigate}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.navigateMode
                  ? 'bg-[#9EC478] text-[#151D10]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Deselect piece & tools to freely navigate around structure (N)"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Navigate</span>
              <span className="text-[10px] opacity-70">N</span>
            </button>

            <button
              type="button"
              onClick={onToggleDetachedCam}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.detachedCam
                  ? 'bg-[#E09F3E]/25 text-[#F4D28A] border border-[#E09F3E]/45'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title={
                snapshot.detachedCam
                  ? 'Detached Free Camera: drag to orbit 360°, right-drag/2-finger pan, wheel/pinch zoom (click to follow hero)'
                  : 'Follow Hero Camera (click to detach & orbit around building)'
              }
            >
              <Orbit className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Free Cam</span>
            </button>

            <button
              type="button"
              onClick={onFocusStructure}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] transition-colors"
              title="Re-center camera on the main cottage structure (F)"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Focus</span>
              <span className="text-[10px] opacity-70">F</span>
            </button>

            <button
              type="button"
              onClick={onToggleBirdEye}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.birdEye
                  ? 'bg-[#E09F3E] text-[#1C1611]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Toggle elevated Bird's-Eye layout camera (V)"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Bird&apos;s-Eye</span>
              <span className="text-[10px] opacity-70">V</span>
            </button>

            <button
              type="button"
              onClick={onToggleFreePlace}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.freePlace
                  ? 'bg-white/[0.16] text-[#F4EDE0]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Switch between magnetic snap and organic free placement (Shift)"
            >
              {snapshot.freePlace ? <Grid2x2 className="w-3.5 h-3.5" /> : <Magnet className="w-3.5 h-3.5 text-[#E09F3E]" />}
              <span>{snapshot.freePlace ? 'Free' : 'Snap'}</span>
            </button>

            <div
              className="flex items-center rounded-md bg-white/[0.06] overflow-hidden"
              title="Rotate piece left / right (Shift+R / R) — works when placing, moving, or resizing"
            >
              <button
                type="button"
                onClick={() => onRotate(-1)}
                className="px-1.5 py-1 text-stone-300 hover:text-white hover:bg-white/[0.12] transition-colors"
                aria-label="Rotate left"
                title="Rotate left (Shift+R)"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onRotate(1)}
                className="flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-stone-100 hover:bg-white/[0.12] transition-colors"
                title="Rotate right (R)"
              >
                <RotateCw className="w-3.5 h-3.5 text-[#E09F3E]" />
                <span>Rotate</span>
                <span className="tabular-nums text-[#E8CFA0]">{activeRotDeg}°</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onCycleVariant}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] transition-colors"
              title="Vary organic timber, stone, and picket irregularity (Q)"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Vary</span>
            </button>

            {/* Story / Upper Level Stepper */}
            <div
              className="flex items-center rounded-md bg-white/[0.06] overflow-hidden"
              title="Stack wall height level ([ / ]) — or just aim at top of a wall to Auto-stack"
            >
              <button
                type="button"
                onClick={() => onStepElevation(-1)}
                disabled={snapshot.elevationStep <= 0}
                className="px-1.5 py-1 text-stone-300 hover:bg-white/[0.12] disabled:opacity-30 transition-colors"
                aria-label="Lower level"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="flex items-center gap-1 px-1.5 text-[11px] font-medium text-[#E8CFA0] tabular-nums">
                <Layers className="w-3 h-3 text-[#E09F3E]" />
                <span>{snapshot.stackLevelLabel}</span>
              </span>
              <button
                type="button"
                onClick={() => onStepElevation(1)}
                disabled={snapshot.elevationStep >= 4}
                className="px-1.5 py-1 text-stone-300 hover:bg-white/[0.12] disabled:opacity-30 transition-colors"
                aria-label="Raise level"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Move Gizmo Mode Toggle */}
            <button
              type="button"
              onClick={onToggleMoveMode}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.moveMode || snapshot.selectedMoveId
                  ? 'bg-[#4FD1C5] text-[#102A28]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Move & rotate any placed piece using 3D X/Y/Z arrows visible through walls (G)"
            >
              <Move className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Move</span>
              <span className="text-[10px] opacity-70">G</span>
            </button>

            {/* Resize Roof Mode Toggle */}
            <button
              type="button"
              onClick={onToggleResizeMode}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.resizeMode || snapshot.selectedRoofId
                  ? 'bg-[#E09F3E] text-[#1C1611]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Select & drag-resize any roof, gable end, eyebrow/roof dormer, turret cap, chimney, or porch (T)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Resize</span>
              <span className="text-[10px] opacity-70">T</span>
            </button>

            {/* Copy & Paste Piece */}
            <button
              type="button"
              onClick={onCopy}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.copyMode
                  ? 'bg-[#4FD1C5] text-[#102A28]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Copy selected piece or click any placed piece to copy (Ctrl+C)"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Copy</span>
            </button>

            <button
              type="button"
              onClick={onPaste}
              disabled={!snapshot.clipboardLabel}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] disabled:opacity-35 transition-colors"
              title={
                snapshot.clipboardLabel
                  ? `Paste ${snapshot.clipboardLabel} (Ctrl+V)`
                  : 'Copy a piece first (Ctrl+C or Copy tool)'
              }
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#4FD1C5]" />
              <span className="hidden lg:inline max-w-[96px] truncate">
                {snapshot.clipboardLabel ? `Paste` : 'Paste'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleRemove}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                snapshot.removeMode
                  ? 'bg-[#D9534F] text-white'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Dismantle placed piece (X)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Remove</span>
            </button>

            <button
              type="button"
              onClick={onUndo}
              disabled={!snapshot.canUndo}
              className="p-1.5 rounded-md bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] disabled:opacity-35 transition-colors"
              title="Undo last action (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowVillagePanel((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                showVillagePanel
                  ? 'bg-white/[0.18] text-[#F4EDE0]'
                  : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12]'
              }`}
              title="Village cottages, save to level, and reset"
            >
              <Home className="w-3.5 h-3.5 text-[#9EC478]" />
              <span className="tabular-nums">{snapshot.cottageCount}</span>
            </button>

            <button
              type="button"
              onClick={onCloseBuildMode}
              className="p-1.5 rounded-md text-stone-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              title="Exit Build Mode (B / Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Collapsible Catalog Body */}
        {!collapsed && (
          <div className="px-3 pt-2 pb-2.5 space-y-2">
            {/* Category Tabs & Gather Resource Balance */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {COTTAGE_CATEGORIES.map((cat) => {
                  const active = snapshot.selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onSelectCategory(cat.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#E09F3E] text-[#1C1611]'
                          : 'text-stone-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {snapshot.economyMode === 'gatherResources' ? (
                <div className="flex items-center gap-3 text-[11px] text-stone-300 tabular-nums">
                  <span>Wood {qtyByItem.wood_log ?? 0}</span>
                  <span>Stone {qtyByItem.river_stone ?? 0}</span>
                  <span>Herbs {qtyByItem.forest_herbs ?? 0}</span>
                </div>
              ) : (
                <span className="text-[11px] text-stone-400">Cozy Free-Build</span>
              )}
            </div>

            {/* Piece Strip */}
            <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
              {categoryPieces.map((piece) => {
                const isSelected =
                  !snapshot.navigateMode &&
                  !snapshot.removeMode &&
                  !snapshot.copyMode &&
                  !snapshot.resizeMode &&
                  !snapshot.moveMode &&
                  snapshot.selectedPieceId === piece.id;
                const affordable = canAffordPiece(piece);
                return (
                  <button
                    key={piece.id}
                    type="button"
                    onClick={() => onSelectPiece(piece.id)}
                    title={piece.blurb}
                    className={`shrink-0 w-[108px] flex flex-col items-center justify-between gap-1 px-2 py-2 rounded-lg border text-center transition-colors ${
                      isSelected
                        ? 'border-[#E09F3E] bg-[#E09F3E]/16 text-[#F4EDE0]'
                        : 'border-white/10 bg-white/[0.03] text-stone-300 hover:bg-white/[0.08] hover:text-white'
                    } ${!affordable ? 'opacity-50' : ''}`}
                  >
                    <div className={isSelected ? 'text-[#E09F3E]' : 'text-stone-300'}>
                      <PieceGlyph pieceId={piece.id} />
                    </div>
                    <span className="text-[11px] font-medium leading-tight line-clamp-1">
                      {piece.shortLabel}
                    </span>
                    {snapshot.economyMode === 'gatherResources' && (
                      <span className="text-[10px] text-stone-400 tabular-nums leading-none">
                        {piece.costs
                          .map((c) => `${c.qty} ${(RESOURCE_DISPLAY_NAMES[c.itemId] ?? c.itemId).split(' ')[0]}`)
                          .join(' · ')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Material Swatch Strip */}
            {!snapshot.navigateMode && !snapshot.removeMode && !snapshot.moveMode && allowedSwatches.length > 1 && (
              <div className="flex items-center gap-2 pt-1 border-t border-white/10 overflow-x-auto">
                <span className="text-[10px] font-medium text-stone-400 shrink-0">Material</span>
                <div className="flex items-center gap-1">
                  {allowedSwatches.map((sw) => {
                    const isSel = snapshot.selectedMaterial === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => onSelectMaterial(sw.id)}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] transition-colors shrink-0 ${
                          isSel
                            ? 'bg-white/[0.16] text-[#F4EDE0] font-medium'
                            : 'text-stone-400 hover:text-stone-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-sm border border-white/25 shrink-0"
                          style={{ backgroundColor: sw.swatch }}
                        />
                        <span>{sw.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Selected Roof / Turret / Gable Fit & 3D Drag Strip */}
        {snapshot.selectedRoofId && snapshot.selectedRoofDims && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-t border-[#E09F3E]/30 bg-[#E09F3E]/12 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#F4D28A]">
                {snapshot.selectedRoofLabel ?? 'Piece'}
              </span>
              <span className="text-stone-300 hidden md:inline">
                Drag golden 3D handles or adjust:
              </span>
              {(snapshot.selectedRoofPieceId === 'mossyThatchRoof' ||
                snapshot.selectedRoofPieceId === 'scallopedSlateRoof' ||
                snapshot.selectedRoofPieceId === 'cottageGable' ||
                snapshot.selectedRoofPieceId === 'conicalTurretRoof') && (
                  <button
                    type="button"
                    onClick={onAutoFitRoof}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E09F3E] text-[#1C1611] font-semibold hover:bg-[#EBB054] transition-colors"
                    title={
                      snapshot.selectedRoofPieceId === 'cottageGable'
                        ? 'Automatically stretch and connect this cross-gable to the main roof ridge'
                        : snapshot.selectedRoofPieceId === 'conicalTurretRoof'
                        ? 'Fit this conical roof onto its turret tower'
                        : 'Automatically size and center this roof over all connected cottage walls'
                    }
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>
                      {snapshot.selectedRoofPieceId === 'cottageGable'
                        ? 'Connect to Roof'
                        : snapshot.selectedRoofPieceId === 'conicalTurretRoof'
                        ? 'Fit to Turret'
                        : 'Auto-Fit Home'}
                    </span>
                  </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <div className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5">
                <span className="text-stone-400 text-[10px]">
                  {snapshot.selectedRoofPieceId === 'cottageTurret' ||
                  snapshot.selectedRoofPieceId === 'conicalTurretRoof'
                    ? 'Diam'
                    : 'W'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const id = snapshot.selectedRoofPieceId;
                    const step =
                      id === 'stoneChimney'
                        ? 0.2
                        : id === 'cottageTurret' ||
                          id === 'conicalTurretRoof' ||
                          id === 'eyebrowDormer' ||
                          id === 'roofGableWindow'
                        ? 0.25
                        : 0.4;
                    onResizeRoofDims({
                      width: snapshot.selectedRoofDims!.width - step,
                    });
                  }}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Decrease width"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-[34px] text-center text-[#F4EDE0]">
                  {snapshot.selectedRoofDims.width.toFixed(1)}m
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const id = snapshot.selectedRoofPieceId;
                    const step =
                      id === 'stoneChimney'
                        ? 0.2
                        : id === 'cottageTurret' ||
                          id === 'conicalTurretRoof' ||
                          id === 'eyebrowDormer' ||
                          id === 'roofGableWindow'
                        ? 0.25
                        : 0.4;
                    onResizeRoofDims({
                      width: snapshot.selectedRoofDims!.width + step,
                    });
                  }}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Increase width"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {snapshot.selectedRoofPieceId !== 'cottageTurret' &&
                snapshot.selectedRoofPieceId !== 'conicalTurretRoof' &&
                snapshot.selectedRoofPieceId !== 'stoneChimney' && (
                  <div className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5">
                    <span className="text-stone-400 text-[10px]">
                      {snapshot.selectedRoofPieceId === 'cottageGable'
                        ? 'Reach'
                        : snapshot.selectedRoofPieceId === 'eyebrowDormer' ||
                          snapshot.selectedRoofPieceId === 'roofGableWindow' ||
                          snapshot.selectedRoofPieceId === 'timberPorchShelter'
                        ? 'Depth'
                        : 'L'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const id = snapshot.selectedRoofPieceId;
                        const step =
                          id === 'eyebrowDormer' ||
                          id === 'roofGableWindow' ||
                          id === 'timberPorchShelter'
                            ? 0.25
                            : 0.4;
                        onResizeRoofDims({ length: snapshot.selectedRoofDims!.length - step });
                      }}
                      className="p-0.5 text-stone-300 hover:text-white"
                      aria-label="Decrease length"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[34px] text-center text-[#F4EDE0]">
                      {snapshot.selectedRoofDims.length.toFixed(1)}m
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const id = snapshot.selectedRoofPieceId;
                        const step =
                          id === 'eyebrowDormer' ||
                          id === 'roofGableWindow' ||
                          id === 'timberPorchShelter'
                            ? 0.25
                            : 0.4;
                        onResizeRoofDims({ length: snapshot.selectedRoofDims!.length + step });
                      }}
                      className="p-0.5 text-stone-300 hover:text-white"
                      aria-label="Increase length"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                )}

              <div className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5">
                <span className="text-stone-400 text-[10px]">H</span>
                <button
                  type="button"
                  onClick={() =>
                    onResizeRoofDims({
                      height:
                        snapshot.selectedRoofDims!.height -
                        (snapshot.selectedRoofPieceId === 'cottageTurret' ||
                        snapshot.selectedRoofPieceId === 'stoneChimney'
                          ? 0.25
                          : 0.2),
                    })
                  }
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Decrease height"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-[34px] text-center text-[#F4EDE0]">
                  {snapshot.selectedRoofDims.height.toFixed(1)}m
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onResizeRoofDims({
                      height:
                        snapshot.selectedRoofDims!.height +
                        (snapshot.selectedRoofPieceId === 'cottageTurret' ||
                        snapshot.selectedRoofPieceId === 'stoneChimney'
                          ? 0.25
                          : 0.2),
                    })
                  }
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Increase height"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div
                className="flex items-center gap-1 bg-black/35 rounded px-1 py-0.5"
                title="Rotate selected piece left / right (Shift+R / R)"
              >
                <button
                  type="button"
                  onClick={() => onRotate(-1)}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Rotate left"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotate(1)}
                  className="flex items-center gap-1 px-1 text-stone-100 hover:text-white"
                >
                  <RotateCw className="w-3 h-3 text-[#E09F3E]" />
                  <span>{snapshot.selectedRoofRotDeg ?? 0}°</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleMoveMode}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#4FD1C5]/20 text-[#9AF5EC] hover:bg-[#4FD1C5]/30 transition-colors"
                title="Switch to 3D Move & Rotate Gizmo for this piece (G)"
              >
                <Move className="w-3 h-3" />
                <span>Move</span>
              </button>

              <button
                type="button"
                onClick={onDoneResizeRoof}
                className="px-2 py-0.5 rounded bg-white/10 text-stone-200 hover:bg-white/20 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Selected Move Gizmo Strip */}
        {snapshot.moveMode && snapshot.selectedMoveId && snapshot.selectedMovePos && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-t border-[#4FD1C5]/35 bg-[#4FD1C5]/10 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#8FF2E8]">
                {snapshot.selectedMoveLabel ?? 'Piece'}
              </span>
              <span className="text-stone-300 hidden md:inline">
                Drag 3D arrows or center diamond:
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <div className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5">
                <span className="text-[#FF8A88] font-semibold text-[10px]">X</span>
                <button
                  type="button"
                  onClick={() => onNudgeMovePos({ x: snapshot.selectedMovePos![0] - 0.25 })}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Move -X"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-[40px] text-center text-[#F4EDE0]">
                  {snapshot.selectedMovePos[0].toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => onNudgeMovePos({ x: snapshot.selectedMovePos![0] + 0.25 })}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Move +X"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5">
                <span className="text-[#88EE88] font-semibold text-[10px]">Y</span>
                <button
                  type="button"
                  onClick={() => onNudgeMovePos({ y: snapshot.selectedMovePos![1] - 0.2 })}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Move -Y"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-[40px] text-center text-[#F4EDE0]">
                  {snapshot.selectedMovePos[1].toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => onNudgeMovePos({ y: snapshot.selectedMovePos![1] + 0.2 })}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Move +Y"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5">
                <span className="text-[#80BEFF] font-semibold text-[10px]">Z</span>
                <button
                  type="button"
                  onClick={() => onNudgeMovePos({ z: snapshot.selectedMovePos![2] - 0.25 })}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Move -Z"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-[40px] text-center text-[#F4EDE0]">
                  {snapshot.selectedMovePos[2].toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => onNudgeMovePos({ z: snapshot.selectedMovePos![2] + 0.25 })}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Move +Z"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div
                className="flex items-center gap-1 bg-black/35 rounded px-1 py-0.5"
                title="Rotate selected piece left / right (Shift+R / R, or drag purple 3D arc)"
              >
                <button
                  type="button"
                  onClick={() => onRotate(-1)}
                  className="p-0.5 text-stone-300 hover:text-white"
                  aria-label="Rotate left"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotate(1)}
                  className="flex items-center gap-1 px-1 text-stone-100 hover:text-white"
                >
                  <RotateCw className="w-3 h-3 text-[#C78BFF]" />
                  <span>{snapshot.selectedMoveRotDeg ?? 0}°</span>
                </button>
              </div>

              {snapshot.selectedActionTargetId && (
                <label
                  className="flex items-center gap-1 bg-black/35 rounded px-1.5 py-0.5 text-[10px]"
                  title="Assign what happens when pressing Use (E) near this object"
                >
                  <span className="text-stone-400">Action</span>
                  <select
                    value={snapshot.selectedPieceAction ?? 'none'}
                    onChange={(e) =>
                      onSetPieceAction(
                        snapshot.selectedActionTargetId!,
                        e.target.value as CottageInteractAction
                      )
                    }
                    className="bg-transparent text-[#F4EDE0] font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="none" className="bg-[#1C1611] text-stone-200">
                      None
                    </option>
                    <option value="sit" className="bg-[#1C1611] text-stone-200">
                      Sit (Use)
                    </option>
                    <option value="warmHearth" className="bg-[#1C1611] text-stone-200">
                      Warm Hands (Hearth)
                    </option>
                    <option value="sleep" className="bg-[#1C1611] text-stone-200">
                      Sleep in Bed
                    </option>
                    <option value="toggleDoor" className="bg-[#1C1611] text-stone-200">
                      Open / Close Door or Gate
                    </option>
                    <option value="toggleShutter" className="bg-[#1C1611] text-stone-200">
                      Open / Close Shutters
                    </option>
                  </select>
                </label>
              )}

              <button
                type="button"
                onClick={onDoneMove}
                className="px-2 py-0.5 rounded bg-white/10 text-stone-200 hover:bg-white/20 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Quiet Single Status Line */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-white/10 bg-black/25 text-[11px]">
          <span
            className="truncate"
            style={{
              color: snapshot.navigateMode
                ? '#9EC478'
                : snapshot.removeMode
                ? '#F28B82'
                : snapshot.moveMode
                ? '#8FF2E8'
                : snapshot.copyMode
                ? '#4FD1C5'
                : snapshot.resizeMode
                ? '#F4D28A'
                : snapshot.placementStatus === 'valid'
                ? '#D6CBB8'
                : '#F28B82',
            }}
          >
            {snapshot.navigateMode
              ? 'Navigate Mode — drag to orbit 360°, right-drag/WASD to pan, wheel/pinch to zoom, or pick a piece to build'
              : snapshot.removeMode
              ? snapshot.hoveredRemoveLabel
                ? `Click to remove ${snapshot.hoveredRemoveLabel}`
                : 'Remove Mode — point at any placed piece to dismantle'
              : snapshot.moveMode
              ? snapshot.selectedMoveId
                ? `Move & Rotate ${snapshot.selectedMoveLabel ?? 'piece'} — drag X/Y/Z arrows, gold diamond, or purple rotate arc`
                : 'Move Mode — click any placed piece to move or rotate it'
              : snapshot.copyMode
              ? 'Copy Mode — click any placed piece to copy its material, rotation & size'
              : snapshot.resizeMode
              ? snapshot.selectedRoofId
                ? `Drag golden 3D handles to resize ${snapshot.selectedRoofLabel ?? 'piece'}, or click another`
                : 'Fit & Resize Mode — click any roof, gable end, dormer, turret cap, chimney, or porch to resize'
              : snapshot.placementStatus !== 'valid' && snapshot.placementReason
              ? snapshot.placementReason
              : `${selectedDef?.label ?? 'Piece'}${
                  snapshot.placementReason ? ` · ${snapshot.placementReason}` : ''
                }`}
          </span>
          <span className="text-stone-400 shrink-0 hidden sm:inline">
            {snapshot.navigateMode
              ? 'Drag Orbit · Right-Drag/2-Finger/WASD Pan · Wheel/Pinch Zoom · N Exit Nav'
              : snapshot.moveMode
              ? 'Drag Arrows/Arc · Arrows/WASD Nudge · R/Shift+R Rotate · Ctrl+Z Undo · Drag Empty Orbit'
              : snapshot.detachedCam || snapshot.birdEye
              ? 'Drag Orbit · Right-Drag/2-Finger Pan · Wheel/Pinch Zoom · Arrows/WASD Move Piece · Ctrl+C/V'
              : '↑↓ Height · ←→/WASD Move Piece · Drag Orbit · R Rotate · Ctrl+C/V · Space/Click Place'}
          </span>
        </div>
      </div>
    </div>
  );
};
