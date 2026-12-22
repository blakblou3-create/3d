export type RoomId =
  | 'entree'
  | 'sejour'
  | 'cuisine'
  | 'cellier'
  | 'dgt'
  | 'chambre1'
  | 'salle_eau'
  | 'chambre2'
  | 'chambre3'
  | 'sdb'
  | 'wc'
  | 'garage'
  | 'exterieur';

export interface RoomDef {
  id: RoomId;
  name: string;
  shortName: string;
  areaSqm: number;
  floorType: 'tile' | 'parquet' | 'mosaic' | 'concrete' | 'deck' | 'grass';
  /** Walkable bounding boxes in plan coordinates (px: 0..14.2, pz: 0..10.35) */
  bounds: Array<{ x1: number; z1: number; x2: number; z2: number }>;
  /** Ideal camera viewpoint inside this room (plan coordinates) */
  viewPoint: { x: number; z: number; lookAtX: number; lookAtZ: number };
  /** Description shown in HUD */
  details: string;
}

export interface WallSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
  height?: number;
  baseY?: number;
  isExterior?: boolean;
  /** Optional window/door cutouts are pre-split, or lintel/sill segments */
}

export interface DoorDef {
  id: string;
  label: string;
  /** Hinge position in plan coordinates */
  hingeX: number;
  hingeZ: number;
  width: number;
  height: number;
  /** Closed angle in radians (direction of door leaf from hinge when closed) */
  closedAngle: number;
  /** Open angle offset in radians (positive or negative) */
  openDelta: number;
  isExterior?: boolean;
  isGlazed?: boolean;
  isDouble?: boolean;
  /** For double doors, second hinge */
  hinge2X?: number;
  hinge2Z?: number;
  closedAngle2?: number;
  openDelta2?: number;
  /** Default open state on launch so users can walk right in */
  defaultOpen: boolean;
}

export interface WindowDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  sillHeight: number;
  windowHeight: number;
  thickness: number;
  hasShutterBox?: boolean;
  isSliding?: boolean;
  isFixed?: boolean;
}

// Plan dimensions in meters (West->East X: 0..14.20, North->South Z: 0..10.35)
export const PLAN_WIDTH = 14.2;
export const PLAN_DEPTH = 10.35;
export const WALL_HEIGHT = 2.55;
export const EXT_THICK = 0.30;
export const GARAGE_THICK = 0.20;
export const INT_THICK = 0.08;

// Offset to center the house around world (0, 0)
export const OFFSET_X = -PLAN_WIDTH / 2;
export const OFFSET_Z = -PLAN_DEPTH / 2;

export function planToWorldX(px: number): number {
  return px + OFFSET_X;
}

export function planToWorldZ(pz: number): number {
  return pz + OFFSET_Z;
}

export function worldToPlanX(wx: number): number {
  return wx - OFFSET_X;
}

export function worldToPlanZ(wz: number): number {
  return wz - OFFSET_Z;
}

export const ROOMS: RoomDef[] = [
  {
    id: 'entree',
    name: 'Entrée',
    shortName: 'Entrée',
    areaSqm: 6.2,
    floorType: 'concrete',
    bounds: [{ x1: 8.15, z1: 4.05, x2: 10.05, z2: 6.75 }],
    viewPoint: { x: 9.0, z: 6.15, lookAtX: 11.4, lookAtZ: 3.3 },
    details: 'Béton brut · Placard pin clair · Accès direct séjour',
  },
  {
    id: 'sejour',
    name: 'Séjour / Salon',
    shortName: 'Séjour',
    areaSqm: 26.8,
    floorType: 'concrete',
    bounds: [
      { x1: 10.05, z1: 2.5, x2: 14.2, z2: 6.75 },
      { x1: 11.0, z1: 0.0, x2: 14.2, z2: 2.5 },
    ],
    viewPoint: { x: 11.2, z: 5.7, lookAtX: 12.8, lookAtZ: 2.8 },
    details: 'Béton brut · Pin clair · Canapé lin blanc · Lumière douce',
  },
  {
    id: 'cuisine',
    name: 'Cuisine ouverte',
    shortName: 'Cuisine',
    areaSqm: 11.7,
    floorType: 'concrete',
    bounds: [{ x1: 8.15, z1: 0.0, x2: 11.5, z2: 2.95 }],
    viewPoint: { x: 10.4, z: 2.35, lookAtX: 9.3, lookAtZ: 0.5 },
    details: 'Béton brut · Îlot & meubles hauts pin clair · Façades lin blanc',
  },
  {
    id: 'cellier',
    name: 'Cellier',
    shortName: 'Cellier',
    areaSqm: 2.4,
    floorType: 'concrete',
    bounds: [{ x1: 8.15, z1: 2.95, x2: 10.35, z2: 3.95 }],
    viewPoint: { x: 9.55, z: 3.45, lookAtX: 8.45, lookAtZ: 3.45 },
    details: 'Ballon d’eau chaude (BEC) · Lave-linge (MAL)',
  },
  {
    id: 'dgt',
    name: 'Dégagement',
    shortName: 'Dégagement',
    areaSqm: 6.1,
    floorType: 'concrete',
    bounds: [
      { x1: 3.35, z1: 3.9, x2: 8.15, z2: 5.05 },
      { x1: 3.35, z1: 5.05, x2: 4.2, z2: 5.65 },
    ],
    viewPoint: { x: 6.8, z: 4.48, lookAtX: 3.6, lookAtZ: 4.48 },
    details: 'Sol béton brut · Accès chambres, SDB, WC et garage',
  },
  {
    id: 'chambre1',
    name: 'Chambre 1 (Suite)',
    shortName: 'Chambre 1',
    areaSqm: 14.2,
    floorType: 'concrete',
    bounds: [
      { x1: 3.35, z1: 6.55, x2: 7.1, z2: 10.35 },
      { x1: 3.35, z1: 5.65, x2: 4.2, z2: 6.55 },
    ],
    viewPoint: { x: 4.2, z: 9.4, lookAtX: 6.3, lookAtZ: 7.9 },
    details: 'Béton brut · Lit pin clair & lin blanc · Dressing et salle d’eau',
  },
  {
    id: 'salle_eau',
    name: 'Salle d’eau (Ch. 1)',
    shortName: 'Salle d’eau',
    areaSqm: 3.4,
    floorType: 'mosaic',
    bounds: [{ x1: 4.2, z1: 5.05, x2: 6.2, z2: 6.55 }],
    viewPoint: { x: 5.3, z: 6.35, lookAtX: 4.8, lookAtZ: 5.35 },
    details: 'Douche à l’italienne · Vasque pin clair · Linge lin blanc',
  },
  {
    id: 'chambre2',
    name: 'Chambre 2',
    shortName: 'Chambre 2',
    areaSqm: 14.8,
    floorType: 'concrete',
    bounds: [{ x1: 0.0, z1: 0.0, x2: 3.35, z2: 4.65 }],
    viewPoint: { x: 2.55, z: 3.6, lookAtX: 1.0, lookAtZ: 1.5 },
    details: 'Béton brut · Bureau & lit pin clair · Linge lin blanc',
  },
  {
    id: 'chambre3',
    name: 'Chambre 3',
    shortName: 'Chambre 3',
    areaSqm: 11.5,
    floorType: 'concrete',
    bounds: [{ x1: 5.2, z1: 0.0, x2: 8.15, z2: 3.9 }],
    viewPoint: { x: 5.75, z: 3.15, lookAtX: 7.2, lookAtZ: 1.4 },
    details: 'Béton brut · Lit & bibliothèque pin clair · Linge lin blanc',
  },
  {
    id: 'sdb',
    name: 'Salle de bains',
    shortName: 'SDB',
    areaSqm: 5.3,
    floorType: 'mosaic',
    bounds: [
      { x1: 3.35, z1: 0.0, x2: 5.2, z2: 2.45 },
      { x1: 4.35, z1: 2.45, x2: 5.2, z2: 3.9 },
    ],
    viewPoint: { x: 4.75, z: 3.1, lookAtX: 4.1, lookAtZ: 0.9 },
    details: 'Baignoire · Vasque avec miroir · Fenêtre oscillo-battante',
  },
  {
    id: 'wc',
    name: 'WC',
    shortName: 'WC',
    areaSqm: 1.4,
    floorType: 'mosaic',
    bounds: [{ x1: 3.35, z1: 2.45, x2: 4.35, z2: 3.85 }],
    viewPoint: { x: 3.88, z: 3.55, lookAtX: 3.85, lookAtZ: 2.75 },
    details: 'WC indépendant · Porte d’angle',
  },
  {
    id: 'garage',
    name: 'Garage',
    shortName: 'Garage',
    areaSqm: 18.1,
    floorType: 'concrete',
    bounds: [{ x1: 0.0, z1: 4.65, x2: 3.35, z2: 10.05 }],
    viewPoint: { x: 1.7, z: 8.6, lookAtX: 1.7, lookAtZ: 5.4 },
    details: 'Porte sectionnelle · Accès vide sanitaire · Tableau GTL',
  },
  {
    id: 'exterieur',
    name: 'Jardin & Terrasses',
    shortName: 'Extérieur',
    areaSqm: 280,
    floorType: 'grass',
    bounds: [],
    viewPoint: { x: 11.2, z: 11.8, lookAtX: 8.0, lookAtZ: 5.5 },
    details: 'Terrasses béton brut · Salon pin clair & lin blanc · Lumière douce',
  },
];

// All solid wall segments (already split around doors & windows so geometry + collision match 1:1)
export const WALLS: WallSegment[] = [
  // ============ NORTH EXTERIOR WALL (z = -0.15, from x=-0.30 to x=14.50) ============
  // Ch2 North wall: x=-0.30..1.90, window at 1.90..2.85, wall 2.85..4.15
  { id: 'ext-n-1', x1: -0.3, z1: -0.15, x2: 1.9, z2: -0.15, thickness: EXT_THICK, isExterior: true },
  { id: 'ext-n-2', x1: 2.85, z1: -0.15, x2: 4.15, z2: -0.15, thickness: EXT_THICK, isExterior: true },
  // SDB OB window at 4.15..4.75, wall 4.75..5.65
  { id: 'ext-n-3', x1: 4.75, z1: -0.15, x2: 5.65, z2: -0.15, thickness: EXT_THICK, isExterior: true },
  // Ch3 window at 5.65..6.60, wall 6.60..9.35
  { id: 'ext-n-4', x1: 6.6, z1: -0.15, x2: 9.35, z2: -0.15, thickness: EXT_THICK, isExterior: true },
  // Kitchen window at 9.35..10.65, wall 10.65..11.75
  { id: 'ext-n-5', x1: 10.65, z1: -0.15, x2: 11.75, z2: -0.15, thickness: EXT_THICK, isExterior: true },
  // Dining double patio doors at 11.75..13.25, wall 13.25..14.50
  { id: 'ext-n-6', x1: 13.25, z1: -0.15, x2: 14.5, z2: -0.15, thickness: EXT_THICK, isExterior: true },

  // ============ WEST EXTERIOR WALL (x = -0.15, from z=0 to z=10.20) ============
  { id: 'ext-w-1', x1: -0.15, z1: 0.0, x2: -0.15, z2: 10.2, thickness: EXT_THICK, isExterior: true },

  // ============ EAST EXTERIOR WALL (x = 14.35, from z=0 to z=7.05) ============
  { id: 'ext-e-1', x1: 14.35, z1: 0.0, x2: 14.35, z2: 7.05, thickness: EXT_THICK, isExterior: true },

  // ============ GARAGE SOUTH EXTERIOR WALL (z = 10.20, x = 0..3.35) ============
  { id: 'ext-gar-s-1', x1: -0.3, z1: 10.2, x2: 0.45, z2: 10.2, thickness: EXT_THICK, isExterior: true },
  { id: 'ext-gar-s-2', x1: 2.95, z1: 10.2, x2: 3.35, z2: 10.2, thickness: EXT_THICK, isExterior: true },
  // Header above garage sectional door
  { id: 'ext-gar-s-hdr', x1: 0.45, z1: 10.2, x2: 2.95, z2: 10.2, thickness: EXT_THICK, height: 0.45, baseY: 2.1, isExterior: true },

  // ============ CHAMBRE 1 SOUTH EXTERIOR WALL (z = 10.50, x = 3.25..7.40) ============
  { id: 'ext-ch1-s-1', x1: 3.25, z1: 10.5, x2: 4.1, z2: 10.5, thickness: EXT_THICK, isExterior: true },
  // Twin French doors: 4.10..4.95 & 5.20..6.05
  { id: 'ext-ch1-s-2', x1: 4.95, z1: 10.5, x2: 5.2, z2: 10.5, thickness: EXT_THICK, isExterior: true },
  { id: 'ext-ch1-s-3', x1: 6.05, z1: 10.5, x2: 7.4, z2: 10.5, thickness: EXT_THICK, isExterior: true },

  // ============ L-CORNER EAST EXTERIOR WALL OF CH1 (x = 7.25, z = 6.75..10.35) ============
  { id: 'ext-ch1-e-1', x1: 7.25, z1: 6.75, x2: 7.25, z2: 10.35, thickness: EXT_THICK, isExterior: true },

  // ============ ENTREE + SEJOUR SOUTH EXTERIOR WALL (z = 6.90, x = 7.40..14.50) ============
  { id: 'ext-s-1', x1: 7.4, z1: 6.9, x2: 8.65, z2: 6.9, thickness: EXT_THICK, isExterior: true },
  // Front door opening: 8.65..9.60
  { id: 'ext-s-2', x1: 9.6, z1: 6.9, x2: 10.35, z2: 6.9, thickness: EXT_THICK, isExterior: true },
  // Fixed window opening: 10.35..10.90
  { id: 'ext-s-3', x1: 10.9, z1: 6.9, x2: 11.2, z2: 6.9, thickness: EXT_THICK, isExterior: true },
  // Sliding glass bay: 11.20..13.55
  { id: 'ext-s-4', x1: 13.55, z1: 6.9, x2: 14.5, z2: 6.9, thickness: EXT_THICK, isExterior: true },

  // ============ INTERIOR WALLS ============
  // Ch2 / SDB + WC divider (x = 3.35, z = 0..3.85)
  { id: 'int-ch2-sdb', x1: 3.35, z1: 0.0, x2: 3.35, z2: 3.85, thickness: INT_THICK },
  // Doorway to Ch2 at x = 3.35, z = 3.85..4.65 (no solid wall, lintel above 2.1m)
  { id: 'int-ch2-door-hdr', x1: 3.35, z1: 3.85, x2: 3.35, z2: 4.65, thickness: INT_THICK, height: 0.45, baseY: 2.1 },

  // Garage North thermal wall (z = 4.65, x = 0..3.35)
  { id: 'int-gar-n', x1: 0.0, z1: 4.65, x2: 3.35, z2: 4.65, thickness: GARAGE_THICK },

  // Garage East thermal wall (x = 3.25, z = 4.65..10.35) with door P ISO 73/204 at z = 4.78..5.55
  { id: 'int-gar-e-1', x1: 3.25, z1: 4.65, x2: 3.25, z2: 4.78, thickness: GARAGE_THICK },
  { id: 'int-gar-e-hdr', x1: 3.25, z1: 4.78, x2: 3.25, z2: 5.55, thickness: GARAGE_THICK, height: 0.45, baseY: 2.1 },
  { id: 'int-gar-e-2', x1: 3.25, z1: 5.55, x2: 3.25, z2: 10.35, thickness: GARAGE_THICK },

  // SDB / WC horizontal partition (z = 2.45, x = 3.35..4.35)
  { id: 'int-sdb-wc-n', x1: 3.35, z1: 2.45, x2: 4.35, z2: 2.45, thickness: INT_THICK },
  // WC / SDB corridor vertical partition (x = 4.35, z = 2.45..3.65)
  { id: 'int-wc-e', x1: 4.35, z1: 2.45, x2: 4.35, z2: 3.65, thickness: INT_THICK },
  // WC chamfered door header (angled from (3.35, 3.88) to (4.35, 3.65))
  { id: 'int-wc-door-hdr', x1: 3.35, z1: 3.88, x2: 4.35, z2: 3.65, thickness: INT_THICK, height: 0.45, baseY: 2.1 },

  // SDB / Ch3 wall (x = 5.20, z = 0..3.90)
  { id: 'int-sdb-ch3', x1: 5.2, z1: 0.0, x2: 5.2, z2: 3.9, thickness: INT_THICK },

  // Dgt North wall (z = 3.90) from x = 4.35..8.15 with SDB door (4.40..5.14) and Ch3 door (5.26..6.04)
  { id: 'int-dgt-n-sdb-hdr', x1: 4.35, z1: 3.9, x2: 5.2, z2: 3.9, thickness: INT_THICK, height: 0.45, baseY: 2.1 },
  { id: 'int-dgt-n-ch3-hdr', x1: 5.2, z1: 3.9, x2: 6.06, z2: 3.9, thickness: INT_THICK, height: 0.45, baseY: 2.1 },
  { id: 'int-dgt-n-solid', x1: 6.06, z1: 3.9, x2: 8.15, z2: 3.9, thickness: INT_THICK },

  // Ch3 / Kitchen-Cellier wall (x = 8.15, z = 0..3.95)
  { id: 'int-ch3-e', x1: 8.15, z1: 0.0, x2: 8.15, z2: 3.95, thickness: INT_THICK },

  // Cellier walls (x = 8.15..10.35, z = 2.95..3.95)
  { id: 'int-cel-n', x1: 8.15, z1: 2.95, x2: 9.35, z2: 2.95, thickness: INT_THICK },
  { id: 'int-cel-n-hdr', x1: 9.35, z1: 2.95, x2: 10.35, z2: 2.95, thickness: INT_THICK, height: 0.45, baseY: 2.1 },
  { id: 'int-cel-e', x1: 10.35, z1: 2.95, x2: 10.35, z2: 3.95, thickness: INT_THICK },
  { id: 'int-cel-s', x1: 8.15, z1: 3.95, x2: 10.35, z2: 3.95, thickness: INT_THICK },

  // Dgt South wall (z = 5.05, x = 4.20..8.15)
  { id: 'int-dgt-s', x1: 4.2, z1: 5.05, x2: 8.15, z2: 5.05, thickness: INT_THICK },

  // Chambre 1 entry door header across vestibule (z = 5.65, x = 3.35..4.20)
  { id: 'int-ch1-door-hdr', x1: 3.35, z1: 5.65, x2: 4.2, z2: 5.65, thickness: INT_THICK, height: 0.45, baseY: 2.1 },

  // Chambre 1 Shower left wall (x = 4.20, z = 5.05..6.55)
  { id: 'int-ch1-shw-w', x1: 4.2, z1: 5.05, x2: 4.2, z2: 6.55, thickness: INT_THICK },
  // Chambre 1 Shower privacy front wall (z = 6.55, x = 4.20..5.10)
  { id: 'int-ch1-shw-s', x1: 4.2, z1: 6.55, x2: 5.1, z2: 6.55, thickness: INT_THICK },

  // Back-to-back closets between Chambre 1 (6.20..7.15) and Entrée (7.15..8.15), z = 5.05..6.75
  { id: 'int-closet-w', x1: 6.2, z1: 5.05, x2: 6.2, z2: 5.45, thickness: INT_THICK },
  { id: 'int-closet-mid', x1: 7.15, z1: 5.05, x2: 7.15, z2: 6.75, thickness: INT_THICK },
  { id: 'int-closet-s', x1: 6.2, z1: 6.55, x2: 7.15, z2: 6.55, thickness: INT_THICK },
  // Entrée closet top/bottom/back
  { id: 'int-ent-closet-s', x1: 7.15, z1: 6.75, x2: 8.15, z2: 6.75, thickness: INT_THICK },
  { id: 'int-ent-closet-e1', x1: 8.15, z1: 5.05, x2: 8.15, z2: 5.35, thickness: INT_THICK },
  { id: 'int-ent-closet-e2', x1: 8.15, z1: 6.45, x2: 8.15, z2: 6.75, thickness: INT_THICK },

  // Entrée / Salon divider wall (x = 10.05, z = 4.75..6.25)
  { id: 'int-ent-div', x1: 10.05, z1: 4.75, x2: 10.05, z2: 6.25, thickness: INT_THICK },
];

// Window openings (will generate wall under-sill + header lintel + frame + glass + shutter box)
export const WINDOWS: WindowDef[] = [
  // Ch2 North window
  { id: 'win-ch2-n', x1: 1.9, z1: -0.15, x2: 2.85, z2: -0.15, sillHeight: 0.9, windowHeight: 1.2, thickness: EXT_THICK, hasShutterBox: true },
  // SDB North OB window (All. 1.30m)
  { id: 'win-sdb-n', x1: 4.15, z1: -0.15, x2: 4.75, z2: -0.15, sillHeight: 1.3, windowHeight: 0.8, thickness: EXT_THICK },
  // Ch3 North window
  { id: 'win-ch3-n', x1: 5.65, z1: -0.15, x2: 6.6, z2: -0.15, sillHeight: 0.9, windowHeight: 1.2, thickness: EXT_THICK, hasShutterBox: true },
  // Kitchen North window above sink (All. 1.30m)
  { id: 'win-kitch-n', x1: 9.35, z1: -0.15, x2: 10.65, z2: -0.15, sillHeight: 1.25, windowHeight: 0.85, thickness: EXT_THICK, hasShutterBox: true },
  // Dining North double French patio doors (floor-to-lintel)
  { id: 'win-dining-n', x1: 11.75, z1: -0.15, x2: 13.25, z2: -0.15, sillHeight: 0.0, windowHeight: 2.1, thickness: EXT_THICK, hasShutterBox: true, isDouble: true } as WindowDef,
  // Ch1 South twin French windows/doors
  { id: 'win-ch1-s1', x1: 4.1, z1: 10.5, x2: 4.95, z2: 10.5, sillHeight: 0.0, windowHeight: 2.1, thickness: EXT_THICK, hasShutterBox: true },
  { id: 'win-ch1-s2', x1: 5.2, z1: 10.5, x2: 6.05, z2: 10.5, sillHeight: 0.0, windowHeight: 2.1, thickness: EXT_THICK, hasShutterBox: true },
  // Salon South narrow fixed window (All. 1.00m)
  { id: 'win-salon-fixe', x1: 10.35, z1: 6.9, x2: 10.9, z2: 6.9, sillHeight: 1.0, windowHeight: 1.1, thickness: EXT_THICK, isFixed: true },
  // Salon South wide sliding bay window (Baie vitrée)
  { id: 'win-salon-bay', x1: 11.2, z1: 6.9, x2: 13.55, z2: 6.9, sillHeight: 0.0, windowHeight: 2.1, thickness: EXT_THICK, hasShutterBox: true, isSliding: true },
];

// Interactive hinged doors
export const DOORS: DoorDef[] = [
  {
    id: 'door-entree',
    label: "Porte d'entrée",
    hingeX: 8.68,
    hingeZ: 6.9,
    width: 0.9,
    height: 2.1,
    closedAngle: 0,
    openDelta: Math.PI * 0.46,
    isExterior: true,
    defaultOpen: true,
  },
  {
    id: 'door-ch2',
    label: 'Porte Chambre 2',
    hingeX: 3.35,
    hingeZ: 4.62,
    width: 0.76,
    height: 2.04,
    closedAngle: Math.PI / 2,
    openDelta: Math.PI * 0.46,
    defaultOpen: true,
  },
  {
    id: 'door-wc',
    label: 'Porte WC',
    hingeX: 3.4,
    hingeZ: 3.86,
    width: 0.78,
    height: 2.04,
    closedAngle: 0.22,
    openDelta: -Math.PI * 0.48,
    defaultOpen: true,
  },
  {
    id: 'door-sdb',
    label: 'Porte Salle de bains',
    hingeX: 5.14,
    hingeZ: 3.9,
    width: 0.76,
    height: 2.04,
    closedAngle: Math.PI,
    openDelta: -Math.PI * 0.46,
    defaultOpen: true,
  },
  {
    id: 'door-ch3',
    label: 'Porte Chambre 3',
    hingeX: 5.26,
    hingeZ: 3.9,
    width: 0.76,
    height: 2.04,
    closedAngle: 0,
    openDelta: Math.PI * 0.46,
    defaultOpen: true,
  },
  {
    id: 'door-garage',
    label: 'Porte Garage (isolée)',
    hingeX: 3.25,
    hingeZ: 4.79,
    width: 0.76,
    height: 2.04,
    closedAngle: -Math.PI / 2,
    openDelta: -Math.PI * 0.46,
    defaultOpen: true,
  },
  {
    id: 'door-ch1',
    label: 'Porte Chambre 1',
    hingeX: 3.4,
    hingeZ: 5.65,
    width: 0.78,
    height: 2.04,
    closedAngle: 0,
    openDelta: -Math.PI * 0.47,
    defaultOpen: true,
  },
];

export function detectRoomAt(px: number, pz: number): RoomDef {
  for (const room of ROOMS) {
    if (room.id === 'exterieur') continue;
    for (const b of room.bounds) {
      if (px >= b.x1 && px <= b.x2 && pz >= b.z1 && pz <= b.z2) {
        return room;
      }
    }
  }
  return ROOMS[ROOMS.length - 1];
}
