import * as THREE from 'three';
import {
  DOORS,
  DoorDef,
  PLAN_DEPTH,
  PLAN_WIDTH,
  planToWorldX,
  planToWorldZ,
  ROOMS,
  WALL_HEIGHT,
  WALLS,
  WallSegment,
  WINDOWS,
  WindowDef,
} from '../data/floorplan';
import { MaterialLibrary } from './materials';

export interface DoorController {
  def: DoorDef;
  pivot: THREE.Group;
  hitMeshes: THREE.Object3D[];
  isOpen: boolean;
  currentAngle: number;
  targetAngle: number;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Optional reference to door controller so opening a door removes its block */
  doorId?: string;
}

export interface BuiltHouse {
  root: THREE.Group;
  roofGroup: THREE.Group;
  floorMeshes: THREE.Mesh[];
  doorControllers: Map<string, DoorController>;
  doorHitObjects: THREE.Object3D[];
  colliders: ColliderBox[];
  ceilingLights: THREE.PointLight[];
  dispose: () => void;
}

function createWallBox(
  seg: WallSegment,
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): { mesh: THREE.Mesh; collider: ColliderBox | null } {
  const dx = seg.x2 - seg.x1;
  const dz = seg.z2 - seg.z1;
  const length = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);
  const h = seg.height ?? WALL_HEIGHT;
  const baseY = seg.baseY ?? 0;

  const geo = new THREE.BoxGeometry(length, h, seg.thickness);
  geometries.push(geo);

  const mesh = new THREE.Mesh(geo, seg.isExterior ? mats.extWall : mats.intWall);
  mesh.position.set(
    planToWorldX((seg.x1 + seg.x2) / 2),
    baseY + h / 2,
    planToWorldZ((seg.z1 + seg.z2) / 2)
  );
  mesh.rotation.y = -angle;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // Only ground-level walls create walk colliders (skip overhead lintels)
  let collider: ColliderBox | null = null;
  if (baseY < 1.2) {
    const wx1 = planToWorldX(seg.x1);
    const wz1 = planToWorldZ(seg.z1);
    const wx2 = planToWorldX(seg.x2);
    const wz2 = planToWorldZ(seg.z2);
    const halfT = seg.thickness / 2;
    if (Math.abs(angle) < 0.05 || Math.abs(Math.abs(angle) - Math.PI) < 0.05) {
      collider = {
        minX: Math.min(wx1, wx2),
        maxX: Math.max(wx1, wx2),
        minZ: Math.min(wz1, wz2) - halfT,
        maxZ: Math.max(wz1, wz2) + halfT,
      };
    } else if (Math.abs(Math.abs(angle) - Math.PI / 2) < 0.05) {
      collider = {
        minX: Math.min(wx1, wx2) - halfT,
        maxX: Math.max(wx1, wx2) + halfT,
        minZ: Math.min(wz1, wz2),
        maxZ: Math.max(wz1, wz2),
      };
    } else {
      collider = {
        minX: Math.min(wx1, wx2) - halfT,
        maxX: Math.max(wx1, wx2) + halfT,
        minZ: Math.min(wz1, wz2) - halfT,
        maxZ: Math.max(wz1, wz2) + halfT,
      };
    }
  }

  return { mesh, collider };
}

function createWindowAssembly(
  win: WindowDef,
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): { group: THREE.Group; collider: ColliderBox } {
  const group = new THREE.Group();
  const dx = win.x2 - win.x1;
  const dz = win.z2 - win.z1;
  const width = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);

  group.position.set(
    planToWorldX((win.x1 + win.x2) / 2),
    0,
    planToWorldZ((win.z1 + win.z2) / 2)
  );
  group.rotation.y = -angle;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // Sill wall below window (if sillHeight > 0)
  if (win.sillHeight > 0.02) {
    const sillWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, win.sillHeight, win.thickness)),
      mats.extWall
    );
    sillWall.position.y = win.sillHeight / 2;
    sillWall.castShadow = true;
    sillWall.receiveShadow = true;
    group.add(sillWall);

    // Interior stone/trim sill ledge
    const sillLedge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.04, 0.04, win.thickness + 0.05)),
      mats.wallTrim
    );
    sillLedge.position.y = win.sillHeight;
    sillLedge.receiveShadow = true;
    group.add(sillLedge);
  }

  // Header wall above window
  const topOfWindow = win.sillHeight + win.windowHeight;
  const headerH = WALL_HEIGHT - topOfWindow;
  if (headerH > 0.02) {
    const header = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, headerH, win.thickness)),
      mats.extWall
    );
    header.position.y = topOfWindow + headerH / 2;
    header.castShadow = true;
    header.receiveShadow = true;
    group.add(header);
  }

  // VR Monobloc roller shutter box on the interior top face
  if (win.hasShutterBox) {
    const box = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.06, 0.22, 0.16)),
      mats.wallTrim
    );
    box.position.set(0, topOfWindow + 0.11, win.thickness / 2 - 0.06);
    group.add(box);
  }

  // Outer aluminum frame (4 bars)
  const frameT = 0.055;
  const frameD = 0.09;
  const cy = win.sillHeight + win.windowHeight / 2;

  const leftPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(frameT, win.windowHeight, frameD)), mats.windowFrame);
  leftPost.position.set(-width / 2 + frameT / 2, cy, 0);
  const rightPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(frameT, win.windowHeight, frameD)), mats.windowFrame);
  rightPost.position.set(width / 2 - frameT / 2, cy, 0);
  const topBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, frameT, frameD)), mats.windowFrame);
  topBar.position.set(0, topOfWindow - frameT / 2, 0);
  const botBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, frameT, frameD)), mats.windowFrame);
  botBar.position.set(0, win.sillHeight + frameT / 2, 0);
  group.add(leftPost, rightPost, topBar, botBar);

  // Center mullion for sliding bay or double French doors
  if (win.isSliding || width > 1.2) {
    const mullion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.045, win.windowHeight - frameT * 2, frameD * 0.85)),
      mats.windowFrame
    );
    mullion.position.set(0, cy, 0);
    group.add(mullion);
  }

  // Glass pane
  const glassMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width - frameT * 1.8, win.windowHeight - frameT * 1.8, 0.018)),
    mats.glass
  );
  glassMesh.position.set(0, cy, 0);
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  const wx1 = planToWorldX(win.x1);
  const wz1 = planToWorldZ(win.z1);
  const wx2 = planToWorldX(win.x2);
  const wz2 = planToWorldZ(win.z2);
  const halfT = win.thickness / 2;

  return {
    group,
    collider: {
      minX: Math.min(wx1, wx2) - halfT,
      maxX: Math.max(wx1, wx2) + halfT,
      minZ: Math.min(wz1, wz2) - halfT,
      maxZ: Math.max(wz1, wz2) + halfT,
    },
  };
}

function createDoorAssembly(
  def: DoorDef,
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): DoorController {
  const pivot = new THREE.Group();
  pivot.position.set(planToWorldX(def.hingeX), 0, planToWorldZ(def.hingeZ));

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // Door leaf extends along +X from hinge (0 -> width)
  const leafThickness = def.isExterior ? 0.055 : 0.04;
  const leafGeo = trackGeo(new THREE.BoxGeometry(def.width, def.height, leafThickness));
  const leafMat = def.isExterior ? mats.doorFront : mats.doorWood;
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.position.set(def.width / 2, def.height / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  leaf.userData.doorId = def.id;

  // Decorative architectural grooves or exterior glass strip
  if (def.isExterior) {
    const glassStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, def.height - 0.36, leafThickness + 0.01)),
      mats.glass
    );
    glassStrip.position.set(def.width * 0.72, def.height / 2, 0);
    glassStrip.userData.doorId = def.id;
    pivot.add(glassStrip);

    // Brushed steel exterior pull bar
    const pullBar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.9, 10)),
      mats.chrome
    );
    pullBar.position.set(def.width * 0.88, 1.15, leafThickness / 2 + 0.04);
    pullBar.userData.doorId = def.id;
    pivot.add(pullBar);
  } else {
    // Chrome lever handles on both sides
    for (const side of [-1, 1]) {
      const rosette = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 12)),
        mats.chrome
      );
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(def.width - 0.08, 1.02, side * (leafThickness / 2 + 0.006));
      rosette.userData.doorId = def.id;

      const lever = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 0.018, 0.018)),
        mats.chrome
      );
      lever.position.set(def.width - 0.12, 1.02, side * (leafThickness / 2 + 0.032));
      lever.userData.doorId = def.id;
      pivot.add(rosette, lever);
    }
  }

  pivot.add(leaf);

  const initialAngle = def.defaultOpen ? def.closedAngle + def.openDelta : def.closedAngle;
  pivot.rotation.y = initialAngle;

  return {
    def,
    pivot,
    hitMeshes: [leaf],
    isOpen: def.defaultOpen,
    currentAngle: initialAngle,
    targetAngle: initialAngle,
  };
}

function createLShapedRoof(mats: MaterialLibrary, geometries: THREE.BufferGeometry[]): THREE.Group {
  const roof = new THREE.Group();
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // Eaves ceiling slab (helps interior lighting feel enclosed when roof is ON)
  const northWingW = PLAN_WIDTH + 0.9;
  const northWingD = 7.45;
  const northCenterX = planToWorldX(7.1);
  const northCenterZ = planToWorldZ(3.38);

  const leftWingW = 8.15;
  const leftWingD = 4.4;
  const leftCenterX = planToWorldX(3.62);
  const leftCenterZ = planToWorldZ(8.65);

  // Soffit underside
  const soffit1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(northWingW, 0.08, northWingD)), mats.roofSoffit);
  soffit1.position.set(northCenterX, WALL_HEIGHT + 0.04, northCenterZ);
  soffit1.receiveShadow = true;
  roof.add(soffit1);

  const soffit2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(leftWingW, 0.08, leftWingD)), mats.roofSoffit);
  soffit2.position.set(leftCenterX, WALL_HEIGHT + 0.04, leftCenterZ);
  soffit2.receiveShadow = true;
  roof.add(soffit2);

  // Main pitched roof (East-West ridge at z = 3.38 across the North wing)
  const roofPeakH = 1.65;
  const halfD1 = northWingD / 2;
  const slopeLen1 = Math.hypot(halfD1, roofPeakH);
  const pitch1 = Math.atan2(roofPeakH, halfD1);

  const northSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(northWingW, 0.1, slopeLen1)), mats.roofTile);
  northSlope.position.set(northCenterX, WALL_HEIGHT + roofPeakH / 2 + 0.06, northCenterZ - halfD1 / 2);
  northSlope.rotation.x = -pitch1;
  northSlope.castShadow = true;

  const southSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(northWingW, 0.1, slopeLen1)), mats.roofTile);
  southSlope.position.set(northCenterX, WALL_HEIGHT + roofPeakH / 2 + 0.06, northCenterZ + halfD1 / 2);
  southSlope.rotation.x = pitch1;
  southSlope.castShadow = true;

  // Gable end triangles for main wing
  const gableShape1 = new THREE.Shape();
  gableShape1.moveTo(-halfD1, 0);
  gableShape1.lineTo(halfD1, 0);
  gableShape1.lineTo(0, roofPeakH);
  gableShape1.closePath();
  const gableGeo1 = trackGeo(new THREE.ExtrudeGeometry(gableShape1, { depth: northWingW - 0.4, bevelEnabled: false }));
  gableGeo1.rotateY(Math.PI / 2);
  const gable1 = new THREE.Mesh(gableGeo1, mats.extWall);
  gable1.position.set(northCenterX - (northWingW - 0.4) / 2, WALL_HEIGHT + 0.05, northCenterZ);
  gable1.castShadow = true;
  roof.add(gable1, northSlope, southSlope);

  // South L-wing roof (North-South ridge at x = 3.62 extending south over Garage + Ch1)
  const wingPeakH = 1.55;
  const halfW2 = leftWingW / 2;
  const slopeLen2 = Math.hypot(halfW2, wingPeakH);
  const pitch2 = Math.atan2(wingPeakH, halfW2);

  const westSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slopeLen2, 0.1, leftWingD + 2.5)), mats.roofTile);
  westSlope.position.set(leftCenterX - halfW2 / 2, WALL_HEIGHT + wingPeakH / 2 + 0.06, leftCenterZ - 1.15);
  westSlope.rotation.z = pitch2;
  westSlope.castShadow = true;

  const eastSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slopeLen2, 0.1, leftWingD + 2.5)), mats.roofTile);
  eastSlope.position.set(leftCenterX + halfW2 / 2, WALL_HEIGHT + wingPeakH / 2 + 0.06, leftCenterZ - 1.15);
  eastSlope.rotation.z = -pitch2;
  eastSlope.castShadow = true;

  const gableShape2 = new THREE.Shape();
  gableShape2.moveTo(-halfW2 + 0.25, 0);
  gableShape2.lineTo(halfW2 - 0.25, 0);
  gableShape2.lineTo(0, wingPeakH);
  gableShape2.closePath();
  const gableGeo2 = trackGeo(new THREE.ExtrudeGeometry(gableShape2, { depth: leftWingD + 2.0, bevelEnabled: false }));
  const gable2 = new THREE.Mesh(gableGeo2, mats.extWall);
  gable2.position.set(leftCenterX, WALL_HEIGHT + 0.05, leftCenterZ - 2.15);
  gable2.castShadow = true;
  roof.add(gable2, westSlope, eastSlope);

  // Chimney stack over wood stove CF (x = 13.75, z = 4.45)
  const chimney = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.9, 0.45)), mats.matteBlack);
  chimney.position.set(planToWorldX(13.75), WALL_HEIGHT + 1.2, planToWorldZ(4.45));
  chimney.castShadow = true;
  roof.add(chimney);

  return roof;
}

function createTree(mats: MaterialLibrary, geometries: THREE.BufferGeometry[], scale = 1): THREE.Group {
  const tree = new THREE.Group();
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // Multi-part trunk + 3 foliage crowns
  const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11 * scale, 0.18 * scale, 1.55 * scale, 8)), mats.bark);
  trunk.position.y = 0.775 * scale;
  trunk.castShadow = true;
  tree.add(trunk);

  const crowns = [
    { x: 0, y: 2.1 * scale, z: 0, r: 0.95 * scale },
    { x: 0.42 * scale, y: 1.75 * scale, z: 0.25 * scale, r: 0.65 * scale },
    { x: -0.38 * scale, y: 1.82 * scale, z: -0.22 * scale, r: 0.68 * scale },
  ];
  for (const c of crowns) {
    const leafBall = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(c.r, 1)), mats.foliage);
    leafBall.position.set(c.x, c.y, c.z);
    leafBall.castShadow = true;
    leafBall.receiveShadow = true;
    tree.add(leafBall);
  }
  return tree;
}

export function buildHouseScene(scene: THREE.Scene, mats: MaterialLibrary): BuiltHouse {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const floorMeshes: THREE.Mesh[] = [];
  const colliders: ColliderBox[] = [];
  const doorControllers = new Map<string, DoorController>();
  const doorHitObjects: THREE.Object3D[] = [];
  const ceilingLights: THREE.PointLight[] = [];

  // 1. Ground lawn + gravel driveway + wood terraces (grounded y < 0)
  const lawn = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(54, 54)), mats.grass);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.08;
  lawn.receiveShadow = true;
  lawn.userData.isWalkFloor = true;
  floorMeshes.push(lawn);
  root.add(lawn);

  // Gravel driveway in front of Garage (x = -0.2..3.6, z = 10.2..19.0)
  const driveway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.9, 0.04, 9.5)), mats.gravel);
  driveway.position.set(planToWorldX(1.7), -0.05, planToWorldZ(14.9));
  driveway.receiveShadow = true;
  driveway.userData.isWalkFloor = true;
  floorMeshes.push(driveway);
  root.add(driveway);

  // Entry stone walkway from driveway/south garden to Front Door (x = 8.4..9.9, z = 7.0..12.5)
  const walkway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.04, 6.2)), mats.gravel);
  walkway.position.set(planToWorldX(9.15), -0.05, planToWorldZ(10.0));
  walkway.receiveShadow = true;
  walkway.userData.isWalkFloor = true;
  floorMeshes.push(walkway);
  root.add(walkway);

  // South wooden terrace outside Salon bay window (x = 10.1..14.4, z = 7.0..10.4)
  const southDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.07, 3.4)), mats.deckWood);
  southDeck.position.set(planToWorldX(12.25), -0.03, planToWorldZ(8.7));
  southDeck.receiveShadow = true;
  southDeck.userData.isWalkFloor = true;
  floorMeshes.push(southDeck);
  root.add(southDeck);

  // North wooden terrace outside Dining double patio doors (x = 10.8..14.4, z = -3.4..-0.2)
  const northDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.07, 3.2)), mats.deckWood);
  northDeck.position.set(planToWorldX(12.6), -0.03, planToWorldZ(-1.8));
  northDeck.receiveShadow = true;
  northDeck.userData.isWalkFloor = true;
  floorMeshes.push(northDeck);
  root.add(northDeck);

  // Concrete foundation plinth under house
  const plinth1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(PLAN_WIDTH + 0.6, 0.09, 7.2)), mats.concreteFloor);
  plinth1.position.set(planToWorldX(7.1), -0.045, planToWorldZ(3.45));
  plinth1.receiveShadow = true;
  root.add(plinth1);

  const plinth2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.7, 0.09, 4.0)), mats.concreteFloor);
  plinth2.position.set(planToWorldX(3.55), -0.045, planToWorldZ(8.6));
  plinth2.receiveShadow = true;
  root.add(plinth2);

  // 2. Room floors (distinct PBR finishes per room!)
  const floorMatForType = (t: string) => {
    if (t === 'parquet') return mats.parquetFloor;
    if (t === 'mosaic') return mats.mosaicFloor;
    if (t === 'concrete') return mats.concreteFloor;
    return mats.tileFloor;
  };

  for (const room of ROOMS) {
    if (room.id === 'exterieur') continue;
    const mat = floorMatForType(room.floorType);
    room.bounds.forEach((b, idx) => {
      const w = b.x2 - b.x1;
      const d = b.z2 - b.z1;
      const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), mat);
      mesh.rotation.x = -Math.PI / 2;
      // Offset Y slightly by 0.002 to avoid z-fighting with plinth
      mesh.position.set(planToWorldX((b.x1 + b.x2) / 2), 0.003 + idx * 0.0005, planToWorldZ((b.z1 + b.z2) / 2));
      mesh.receiveShadow = true;
      mesh.userData.roomId = room.id;
      mesh.userData.isWalkFloor = true;
      floorMeshes.push(mesh);
      root.add(mesh);
    });
  }

  // 3. Solid Wall Segments
  for (const seg of WALLS) {
    const { mesh, collider } = createWallBox(seg, mats, geometries);
    root.add(mesh);
    if (collider) colliders.push(collider);
  }

  // 4. Windows
  for (const win of WINDOWS) {
    const { group, collider } = createWindowAssembly(win, mats, geometries);
    root.add(group);
    colliders.push(collider);
  }

  // 5. Sectional Garage Door (semi-open slightly or closed with tracks inside Garage)
  const garDoorGroup = new THREE.Group();
  const garDoorWidth = 2.5;
  const garDoorHeight = 2.1;
  for (let p = 0; p < 4; p++) {
    const panel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(garDoorWidth, garDoorHeight / 4 - 0.015, 0.05)),
      mats.garageDoor
    );
    panel.position.set(planToWorldX(1.7), (p + 0.5) * (garDoorHeight / 4), planToWorldZ(10.2));
    panel.castShadow = true;
    panel.receiveShadow = true;
    garDoorGroup.add(panel);
  }
  // Overhead ceiling tracks inside garage (matching dashed lines on plan!)
  for (const tx of [0.48, 2.92]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.04, 2.6)), mats.chrome);
    rail.position.set(planToWorldX(tx), 2.22, planToWorldZ(8.85));
    garDoorGroup.add(rail);
  }
  root.add(garDoorGroup);
  colliders.push({
    minX: planToWorldX(0.45),
    maxX: planToWorldX(2.95),
    minZ: planToWorldZ(10.05),
    maxZ: planToWorldZ(10.35),
  });

  // 6. Interactive Hinged Doors
  for (const dDef of DOORS) {
    const ctrl = createDoorAssembly(dDef, mats, geometries);
    root.add(ctrl.pivot);
    doorControllers.set(dDef.id, ctrl);
    doorHitObjects.push(...ctrl.hitMeshes);
  }

  // 7. Heat Pump Outdoor Unit ("Unité extérieure") on West exterior wall of Chambre 2
  const pacGroup = new THREE.Group();
  pacGroup.position.set(planToWorldX(-0.48), 0.15, planToWorldZ(2.7));
  const pacBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.72, 0.92)), mats.wallTrim);
  pacBody.position.y = 0.36;
  pacBody.castShadow = true;
  const pacGrille = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 18)), mats.matteBlack);
  pacGrille.rotation.z = Math.PI / 2;
  pacGrille.position.set(-0.18, 0.38, -0.15);
  pacGroup.add(pacBody, pacGrille);
  root.add(pacGroup);

  // 8. Interior ceiling warm lights (for evening mode + subtle room depth)
  const lightPositions: Array<[number, number]> = [
    [12.0, 2.2], // Dining/Kitchen
    [12.0, 5.2], // Salon
    [9.1, 5.5], // Entrée
    [5.6, 4.45], // Dgt
    [5.4, 8.4], // Ch1
    [1.7, 2.2], // Ch2
    [6.7, 2.0], // Ch3
    [4.2, 1.4], // SDB
    [1.7, 7.2], // Garage
  ];
  for (const [lx, lz] of lightPositions) {
    // Small recessed ceiling fixture disc
    const spot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12)), mats.lampEmissive);
    spot.position.set(planToWorldX(lx), WALL_HEIGHT - 0.01, planToWorldZ(lz));
    root.add(spot);

    const pt = new THREE.PointLight(0xffdfb0, 0, 7.5, 1.8);
    pt.position.set(planToWorldX(lx), WALL_HEIGHT - 0.18, planToWorldZ(lz));
    root.add(pt);
    ceilingLights.push(pt);
  }

  // 9. Landscaping: low hedges & trees around the perimeter
  const treeCoords: Array<[number, number, number]> = [
    [-4.2, -2.5, 1.15],
    [17.5, -2.0, 1.05],
    [17.8, 9.8, 1.2],
    [-4.5, 13.5, 1.0],
    [6.8, 15.2, 0.92],
  ];
  for (const [tx, tz, sc] of treeCoords) {
    const t = createTree(mats, geometries, sc);
    t.position.set(planToWorldX(tx), -0.08, planToWorldZ(tz));
    root.add(t);
  }

  // Low garden hedge along front right corner
  const hedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.65, 0.55)), mats.foliage);
  hedge.position.set(planToWorldX(12.2), 0.24, planToWorldZ(10.75));
  hedge.castShadow = true;
  hedge.receiveShadow = true;
  root.add(hedge);

  // 10. L-Shaped Roof (initially hidden in Dollhouse / Cutaway mode, toggleable!)
  const roofGroup = createLShapedRoof(mats, geometries);
  roofGroup.visible = false;
  root.add(roofGroup);

  scene.add(root);

  return {
    root,
    roofGroup,
    floorMeshes,
    doorControllers,
    doorHitObjects,
    colliders,
    ceilingLights,
    dispose: () => {
      scene.remove(root);
      geometries.forEach((g) => g.dispose());
    },
  };
}
