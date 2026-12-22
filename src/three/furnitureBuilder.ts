import * as THREE from 'three';
import { planToWorldX, planToWorldZ, WALL_HEIGHT } from '../data/floorplan';
import { MaterialLibrary } from './materials';
import { ColliderBox } from './houseBuilder';

export interface BuiltFurniture {
  group: THREE.Group;
  colliders: ColliderBox[];
  dispose: () => void;
}

export function buildFurniture(scene: THREE.Scene, mats: MaterialLibrary): BuiltFurniture {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const colliders: ColliderBox[] = [];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };

  // Extra accent materials for raw concrete · light pine · white linen palette
  const terracotta = trackMat(new THREE.MeshStandardMaterial({ color: 0xbebbb4, roughness: 0.86, metalness: 0.02 }));
  const towelSage = trackMat(new THREE.MeshStandardMaterial({ color: 0xded9cf, roughness: 0.92, metalness: 0 }));
  const towelCream = trackMat(new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.92, metalness: 0 }));
  const backsplashMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.78, metalness: 0.03 }));
  const artCanvasA = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e0d6, roughness: 0.82 }));
  const artCanvasB = trackMat(new THREE.MeshStandardMaterial({ color: 0xc8c5be, roughness: 0.82 }));
  const artCanvasC = trackMat(new THREE.MeshStandardMaterial({ color: 0xdccdb6, roughness: 0.82 }));
  const bookColors = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.8 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc4bcae, roughness: 0.8 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xeae5dc, roughness: 0.8 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb4afa7, roughness: 0.8 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf3f0ea, roughness: 0.8 })),
  ];
  const basketMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8c19e, roughness: 0.88 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcab087, roughness: 0.42, metalness: 0.35 }));

  const addBoxCollider = (px1: number, pz1: number, px2: number, pz2: number) => {
    colliders.push({
      minX: planToWorldX(Math.min(px1, px2)),
      maxX: planToWorldX(Math.max(px1, px2)),
      minZ: planToWorldZ(Math.min(pz1, pz2)),
      maxZ: planToWorldZ(Math.max(pz1, pz2)),
    });
  };

  // ==================== REUSABLE COMPOSITE FURNITURE HELPERS ====================

  const createBed = (px: number, pz: number, rotY: number, width = 1.5, length = 2.0) => {
    const bed = new THREE.Group();
    bed.position.set(planToWorldX(px), 0, planToWorldZ(pz));
    bed.rotation.y = rotY;

    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(length, 0.22, width + 0.08)), mats.oakWood);
    frame.position.set(length / 2, 0.22, 0);
    frame.castShadow = true;
    frame.receiveShadow = true;

    const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 1.0, width + 0.14)), mats.walnutWood);
    head.position.set(0.04, 0.5, 0);
    head.castShadow = true;

    const mattress = new THREE.Mesh(track(new THREE.BoxGeometry(length - 0.1, 0.2, width)), mats.bedLinen);
    mattress.position.set(length / 2 + 0.02, 0.41, 0);
    mattress.castShadow = true;
    mattress.receiveShadow = true;

    const duvet = new THREE.Mesh(track(new THREE.BoxGeometry(length * 0.66, 0.06, width + 0.04)), mats.duvetFabric);
    duvet.position.set(length * 0.65, 0.51, 0);
    duvet.castShadow = true;

    const throwBlanket = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.075, width + 0.05)), mats.cushionFabric);
    throwBlanket.position.set(length * 0.85, 0.515, 0);
    bed.add(throwBlanket);

    for (const pzOff of [-width * 0.24, width * 0.24]) {
      const pillow = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.11, width * 0.38)), mats.bedLinen);
      pillow.position.set(0.32, 0.55, pzOff);
      pillow.rotation.z = -0.18;
      pillow.castShadow = true;
      bed.add(pillow);
    }

    for (const side of [-1, 1]) {
      const stand = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.46, 0.42)), mats.oakWood);
      stand.position.set(0.22, 0.23, side * (width / 2 + 0.28));
      stand.castShadow = true;
      const drawerSeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.015, 0.012, 0.34)), mats.matteBlack);
      drawerSeam.position.set(0.41, 0.28, side * (width / 2 + 0.28));
      const lampBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.06, 0.12, 10)), mats.matteBlack);
      lampBase.position.set(0.22, 0.52, side * (width / 2 + 0.28));
      const shade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.12, 0.16, 12)), mats.lampEmissive);
      shade.position.set(0.22, 0.65, side * (width / 2 + 0.28));
      bed.add(stand, drawerSeam, lampBase, shade);
    }

    bed.add(frame, head, mattress, duvet);
    group.add(bed);
  };

  const createCloset = (px1: number, pz1: number, px2: number, pz2: number, facing: 'N' | 'S' | 'E' | 'W') => {
    const w = Math.abs(px2 - px1);
    const d = Math.abs(pz2 - pz1);
    const cx = (px1 + px2) / 2;
    const cz = (pz1 + pz2) / 2;

    const closet = new THREE.Group();
    closet.position.set(planToWorldX(cx), 0, planToWorldZ(cz));

    const carcass = new THREE.Mesh(track(new THREE.BoxGeometry(w, 2.25, d)), mats.doorWood);
    carcass.position.y = 1.125;
    carcass.castShadow = true;
    carcass.receiveShadow = true;
    closet.add(carcass);

    const isHoriz = w >= d;
    const depth = isHoriz ? d : w;
    const seam = new THREE.Mesh(
      track(new THREE.BoxGeometry(isHoriz ? 0.015 : depth + 0.01, 2.15, isHoriz ? depth + 0.01 : 0.015)),
      mats.matteBlack
    );
    seam.position.y = 1.1;
    closet.add(seam);

    const handleOff = depth / 2 + 0.012;
    for (const s of [-0.08, 0.08]) {
      const h = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.4, 0.018)), mats.chrome);
      if (facing === 'N') h.position.set(s, 1.1, -handleOff);
      else if (facing === 'S') h.position.set(s, 1.1, handleOff);
      else if (facing === 'E') h.position.set(handleOff, 1.1, s);
      else h.position.set(-handleOff, 1.1, s);
      closet.add(h);
    }

    group.add(closet);
    addBoxCollider(px1, pz1, px2, pz2);
  };

  const createPlant = (px: number, pz: number, scale = 1) => {
    const plant = new THREE.Group();
    plant.position.set(planToWorldX(px), 0, planToWorldZ(pz));
    const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15 * scale, 0.11 * scale, 0.28 * scale, 12)), terracotta);
    pot.position.y = 0.14 * scale;
    pot.castShadow = true;
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02 * scale, 0.03 * scale, 0.34 * scale, 8)), mats.bark);
    stem.position.y = 0.38 * scale;
    const leaves = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.24 * scale, 1)), mats.foliage);
    leaves.position.y = 0.56 * scale;
    leaves.castShadow = true;
    plant.add(pot, stem, leaves);
    group.add(plant);
  };

  const createWallArt = (px: number, py: number, pz: number, w: number, h: number, rotY: number, canvasMat: THREE.Material) => {
    const art = new THREE.Group();
    art.position.set(planToWorldX(px), py, planToWorldZ(pz));
    art.rotation.y = rotY;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.03)), mats.walnutWood);
    const canvas = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.036)), canvasMat);
    art.add(frame, canvas);
    group.add(art);
  };

  const createDresser = (px: number, pz: number, w: number, d: number, rotY: number) => {
    const dr = new THREE.Group();
    dr.position.set(planToWorldX(px), 0, planToWorldZ(pz));
    dr.rotation.y = rotY;

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.78, d)), mats.oakWood);
    body.position.y = 0.43;
    body.castShadow = true;
    body.receiveShadow = true;
    dr.add(body);

    const top = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.03, 0.035, d + 0.03)), mats.walnutWood);
    top.position.y = 0.835;
    dr.add(top);

    for (const lx of [-w * 0.42, w * 0.42]) {
      for (const lz of [-d * 0.38, d * 0.38]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.08, 0.04)), mats.matteBlack);
        leg.position.set(lx, 0.04, lz);
        dr.add(leg);
      }
    }

    // 3 drawer seams + brass handles on front (+Z)
    for (let i = 0; i < 3; i++) {
      const dy = 0.2 + i * 0.22;
      const seam = new THREE.Mesh(track(new THREE.BoxGeometry(w - 0.08, 0.012, 0.015)), mats.walnutWood);
      seam.position.set(0, dy + 0.09, d / 2 + 0.004);
      const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.02, 0.025)), brassMat);
      handle.position.set(0, dy, d / 2 + 0.014);
      dr.add(seam, handle);
    }

    group.add(dr);
  };

  const createDeskSet = (px: number, pz: number, w: number, d: number, rotY: number) => {
    // Desk faces +Z (chair sits at +Z side)
    const dk = new THREE.Group();
    dk.position.set(planToWorldX(px), 0, planToWorldZ(pz));
    dk.rotation.y = rotY;

    const top = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.04, d)), mats.oakWood);
    top.position.y = 0.74;
    top.castShadow = true;
    top.receiveShadow = true;
    dk.add(top);

    for (const lx of [-w * 0.44, w * 0.44]) {
      for (const lz of [-d * 0.4, d * 0.4]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.72, 0.04)), mats.matteBlack);
        leg.position.set(lx, 0.36, lz);
        leg.castShadow = true;
        dk.add(leg);
      }
    }

    // Side drawer pedestal
    const ped = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.42, d - 0.06)), mats.kitchenFront);
    ped.position.set(w * 0.32, 0.51, 0);
    ped.castShadow = true;
    dk.add(ped);

    // Laptop on desk
    const lapBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.016, 0.22)), mats.chrome);
    lapBase.position.set(-0.08, 0.77, -0.02);
    const lapScreen = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.21, 0.014)), mats.matteBlack);
    lapScreen.position.set(-0.08, 0.87, -0.13);
    lapScreen.rotation.x = -0.18;
    dk.add(lapBase, lapScreen);

    // Desk lamp
    const dlBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 10)), mats.matteBlack);
    dlBase.position.set(-w * 0.34, 0.775, -0.1);
    const dlArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8)), mats.matteBlack);
    dlArm.position.set(-w * 0.34, 0.94, -0.1);
    const dlShade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.075, 0.1, 10)), mats.lampEmissive);
    dlShade.position.set(-w * 0.29, 1.07, -0.06);
    dk.add(dlBase, dlArm, dlShade);

    // Desk chair pulled slightly out on +Z
    const chair = new THREE.Group();
    chair.position.set(-0.08, 0, d * 0.5 + 0.32);
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.05, 0.42)), mats.sofaFabric);
    seat.position.y = 0.45;
    seat.castShadow = true;
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.38, 0.05)), mats.sofaFabric);
    back.position.set(0, 0.65, 0.19);
    back.castShadow = true;
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10)), mats.chrome);
    stem.position.y = 0.22;
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8)), mats.matteBlack);
    base.position.y = 0.04;
    chair.add(seat, back, stem, base);
    dk.add(chair);

    group.add(dk);
  };

  const createBookcase = (px: number, pz: number, w: number, d: number, rotY: number) => {
    const bc = new THREE.Group();
    bc.position.set(planToWorldX(px), 0, planToWorldZ(pz));
    bc.rotation.y = rotY;

    const back = new THREE.Mesh(track(new THREE.BoxGeometry(w, 1.85, 0.03)), mats.walnutWood);
    back.position.set(0, 0.925, -d / 2 + 0.015);
    bc.add(back);

    for (const sx of [-w / 2 + 0.02, w / 2 - 0.02]) {
      const side = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 1.85, d)), mats.oakWood);
      side.position.set(sx, 0.925, 0);
      side.castShadow = true;
      bc.add(side);
    }

    for (let s = 0; s < 5; s++) {
      const sy = 0.06 + s * 0.43;
      const shelf = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.035, d)), mats.oakWood);
      shelf.position.set(0, sy, 0);
      shelf.castShadow = true;
      bc.add(shelf);

      // Decorative colorful books on middle shelves
      if (s > 0 && s < 4) {
        const count = 4;
        for (let b = 0; b < count; b++) {
          const bh = 0.22 + ((s + b) % 3) * 0.035;
          const bw = 0.055;
          const book = new THREE.Mesh(
            track(new THREE.BoxGeometry(bw, bh, d * 0.65)),
            bookColors[(s * 3 + b) % bookColors.length]
          );
          book.position.set(-w * 0.3 + b * 0.07 + (s % 2) * 0.18, sy + bh / 2 + 0.018, 0.02);
          bc.add(book);
        }
      }
    }

    group.add(bc);
  };

  const createTowelRail = (px: number, pz: number, rotY: number) => {
    const tr = new THREE.Group();
    tr.position.set(planToWorldX(px), 0.72, planToWorldZ(pz));
    tr.rotation.y = rotY;
    // Two vertical uprights + 5 horizontal heated bars
    for (const ux of [-0.23, 0.23]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 10)), mats.chrome);
      post.position.set(ux, 0.5, 0);
      tr.add(post);
    }
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.46, 10)), mats.chrome);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.12 + i * 0.2, 0);
      tr.add(bar);
    }
    // Draped folded towels
    const towel1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.07)), towelSage);
    towel1.position.set(-0.04, 0.68, 0.02);
    towel1.castShadow = true;
    const towel2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.24, 0.06)), towelCream);
    towel2.position.set(0.08, 0.36, 0.02);
    tr.add(towel1, towel2);
    group.add(tr);
  };

  // ==================== 1. CHAMBRE 2 ====================
  // Rug beneath bed
  const ch2Rug = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.015, 2.2)), mats.rugFabric);
  ch2Rug.position.set(planToWorldX(1.3), 0.01, planToWorldZ(2.15));
  ch2Rug.receiveShadow = true;
  group.add(ch2Rug);

  createBed(0.05, 2.15, 0, 1.45, 2.0);
  addBoxCollider(0.05, 1.35, 2.05, 2.95);
  createWallArt(0.03, 1.48, 2.15, 1.15, 0.68, Math.PI / 2, artCanvasA);

  // Chest of drawers on North-West wall
  createDresser(0.95, 0.28, 1.2, 0.44, 0);
  addBoxCollider(0.34, 0.05, 1.56, 0.54);
  createWallArt(0.95, 1.45, 0.04, 0.72, 0.55, 0, artCanvasB);

  // Study desk along East wall (clear of doorway & bed!)
  createDeskSet(3.03, 1.95, 1.2, 0.54, -Math.PI / 2);
  addBoxCollider(2.72, 1.32, 3.3, 2.58);

  // Built-in closet on South wall
  createCloset(0.05, 4.02, 2.15, 4.54, 'N');

  // Laundry basket & corner plant
  const ch2Basket = new THREE.Mesh(track(new THREE.CylinderGeometry(0.19, 0.16, 0.52, 14)), basketMat);
  ch2Basket.position.set(planToWorldX(2.42), 0.26, planToWorldZ(4.28));
  ch2Basket.castShadow = true;
  group.add(ch2Basket);
  createPlant(3.0, 0.36, 0.95);

  // ==================== 2. SDB ====================
  // Bathtub along North wall
  const tub = new THREE.Group();
  tub.position.set(planToWorldX(4.28), 0, planToWorldZ(0.44));
  const tubShell = new THREE.Mesh(track(new THREE.BoxGeometry(1.64, 0.52, 0.74)), mats.ceramicWhite);
  tubShell.position.y = 0.26;
  tubShell.castShadow = true;
  tubShell.receiveShadow = true;
  const tubBasin = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.08, 0.56)), mats.wallTrim);
  tubBasin.position.y = 0.5;
  const tubMixer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 10)), mats.chrome);
  tubMixer.position.set(-0.7, 0.62, 0);
  // Rain shower column + glass bath screen
  const showerPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 10)), mats.chrome);
  showerPole.position.set(-0.76, 1.32, 0);
  const rainHead = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16)), mats.chrome);
  rainHead.position.set(-0.52, 2.02, 0);
  const bathScreen = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 1.38, 0.02)), mats.glass);
  bathScreen.position.set(-0.42, 1.21, 0.36);
  bathScreen.renderOrder = 2;
  tub.add(tubShell, tubBasin, tubMixer, showerPole, rainHead, bathScreen);
  group.add(tub);
  addBoxCollider(3.42, 0.05, 5.12, 0.85);

  // Bath mat in front of bathtub
  const sdbMat = new THREE.Mesh(track(new THREE.BoxGeometry(0.82, 0.015, 0.5)), towelSage);
  sdbMat.position.set(planToWorldX(4.32), 0.01, planToWorldZ(1.12));
  group.add(sdbMat);

  // Vanity sink + soap dispenser + wall light
  const sdbVanity = new THREE.Group();
  sdbVanity.position.set(planToWorldX(3.64), 0, planToWorldZ(1.65));
  const sdbCab = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.82, 0.78)), mats.oakWood);
  sdbCab.position.y = 0.41;
  sdbCab.castShadow = true;
  const sdbBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.14, 0.12, 18)), mats.ceramicWhite);
  sdbBowl.position.set(0.04, 0.88, 0);
  const sdbFaucet = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.018, 0.14, 10)), mats.chrome);
  sdbFaucet.position.set(-0.12, 0.9, 0);
  const sdbSoap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.035, 0.14, 10)), towelSage);
  sdbSoap.position.set(0.04, 0.89, 0.28);
  const sdbMirror = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.75, 0.68)), mats.chrome);
  sdbMirror.position.set(-0.21, 1.45, 0);
  const sdbLight = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.05, 0.52)), mats.lampEmissive);
  sdbLight.position.set(-0.19, 1.88, 0);
  sdbVanity.add(sdbCab, sdbBowl, sdbFaucet, sdbSoap, sdbMirror, sdbLight);
  group.add(sdbVanity);
  addBoxCollider(3.38, 1.24, 3.9, 2.06);

  // Heated towel rail on East wall
  createTowelRail(5.12, 1.45, -Math.PI / 2);

  // Tall bathroom linen column (clear of SDB door swing!)
  const sdbColumn = new THREE.Group();
  sdbColumn.position.set(planToWorldX(4.96), 0, planToWorldZ(2.26));
  const colBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 1.92, 0.44)), mats.doorWood);
  colBody.position.y = 0.96;
  colBody.castShadow = true;
  const colHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.22, 0.02)), mats.chrome);
  colHandle.position.set(-0.19, 1.05, -0.06);
  sdbColumn.add(colBody, colHandle);
  group.add(sdbColumn);
  addBoxCollider(4.76, 2.02, 5.16, 2.5);

  // Wicker laundry hamper in South-West corner of SDB
  const sdbHamper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.15, 0.56, 14)), basketMat);
  sdbHamper.position.set(planToWorldX(3.64), 0.28, planToWorldZ(2.25));
  sdbHamper.castShadow = true;
  group.add(sdbHamper);

  // ==================== 3. WC ====================
  const wcGroup = new THREE.Group();
  wcGroup.position.set(planToWorldX(3.85), 0, planToWorldZ(2.75));
  const cistern = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.42, 0.18)), mats.ceramicWhite);
  cistern.position.set(0, 0.62, -0.16);
  const flushPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.09, 0.02)), mats.chrome);
  flushPlate.position.set(0, 0.72, -0.06);
  const wcPedestal = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.13, 0.4, 16)), mats.ceramicWhite);
  wcPedestal.position.set(0, 0.2, 0.06);
  const wcSeat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.19, 0.18, 0.06, 18)), mats.ceramicWhite);
  wcSeat.position.set(0, 0.41, 0.07);
  wcGroup.add(cistern, flushPlate, wcPedestal, wcSeat);
  group.add(wcGroup);
  addBoxCollider(3.6, 2.5, 4.1, 3.05);

  // Compact hand-wash basin (lave-mains) in WC
  const lmCab = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.68, 0.38)), mats.oakWood);
  lmCab.position.set(planToWorldX(4.18), 0.34, planToWorldZ(3.26));
  const lmSink = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.07, 0.4)), mats.ceramicWhite);
  lmSink.position.set(planToWorldX(4.18), 0.71, planToWorldZ(3.26));
  const lmTap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.014, 0.14, 8)), mats.chrome);
  lmTap.position.set(planToWorldX(4.24), 0.81, planToWorldZ(3.26));
  // Toilet paper holder & brush
  const tpRoll = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12)), towelCream);
  tpRoll.rotation.z = Math.PI / 2;
  tpRoll.position.set(planToWorldX(4.24), 0.72, planToWorldZ(2.9));
  const wcBrush = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.055, 0.36, 10)), mats.chrome);
  wcBrush.position.set(planToWorldX(3.5), 0.18, planToWorldZ(2.68));
  group.add(lmCab, lmSink, lmTap, tpRoll, wcBrush);
  createWallArt(3.38, 1.38, 3.05, 0.38, 0.48, Math.PI / 2, artCanvasC);

  // ==================== 4. CHAMBRE 3 ====================
  const ch3Rug = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.015, 2.0)), mats.rugFabric);
  ch3Rug.position.set(planToWorldX(6.9), 0.01, planToWorldZ(1.65));
  ch3Rug.receiveShadow = true;
  group.add(ch3Rug);

  createBed(8.08, 1.65, Math.PI, 1.4, 1.98);
  addBoxCollider(6.1, 0.9, 8.1, 2.4);
  createWallArt(8.11, 1.48, 1.65, 1.05, 0.64, -Math.PI / 2, artCanvasC);

  // Study desk under North window
  createDeskSet(5.96, 0.34, 1.24, 0.52, 0);
  addBoxCollider(5.32, 0.06, 6.62, 0.64);

  // Tall bookcase along West wall
  createBookcase(5.42, 2.52, 0.92, 0.34, Math.PI / 2);
  addBoxCollider(5.22, 2.04, 5.62, 3.0);

  // Built-in closet along South-East wall
  createCloset(6.12, 3.25, 8.08, 3.84, 'N');
  createPlant(7.8, 0.36, 0.9);

  // ==================== 5. CELLIER ====================
  const bec = new THREE.Group();
  bec.position.set(planToWorldX(8.56), 0, planToWorldZ(3.44));
  const becTank = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.26, 1.65, 20)), mats.ceramicWhite);
  becTank.position.y = 0.85;
  becTank.castShadow = true;
  const becBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.265, 0.265, 0.08, 20)), mats.matteBlack);
  becBand.position.y = 1.45;
  bec.add(becTank, becBand);
  group.add(bec);
  addBoxCollider(8.25, 3.15, 8.88, 3.75);

  const mal = new THREE.Group();
  mal.position.set(planToWorldX(9.92), 0, planToWorldZ(3.56));
  const malBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.85, 0.6)), mats.ceramicWhite);
  malBox.position.y = 0.425;
  malBox.castShadow = true;
  const malDoor = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 20)), mats.matteBlack);
  malDoor.rotation.x = Math.PI / 2;
  malDoor.position.set(0, 0.44, -0.3);
  mal.add(malBox, malDoor);
  group.add(mal);
  addBoxCollider(9.6, 3.24, 10.25, 3.88);

  // ==================== 6. CUISINE ÉQUIPÉE ====================
  // Tiled backsplash along North & West walls
  const bsNorth = new THREE.Mesh(track(new THREE.BoxGeometry(3.05, 0.62, 0.03)), backsplashMat);
  bsNorth.position.set(planToWorldX(9.725), 1.2, planToWorldZ(0.03));
  const bsWest = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.62, 1.7)), backsplashMat);
  bsWest.position.set(planToWorldX(8.2), 1.2, planToWorldZ(1.52));
  group.add(bsNorth, bsWest);

  // North counter run + upper cabinets flanking window
  const kNBase = new THREE.Mesh(track(new THREE.BoxGeometry(3.05, 0.86, 0.64)), mats.kitchenFront);
  kNBase.position.set(planToWorldX(9.725), 0.43, planToWorldZ(0.36));
  kNBase.castShadow = true;
  kNBase.receiveShadow = true;
  const kNTop = new THREE.Mesh(track(new THREE.BoxGeometry(3.07, 0.05, 0.66)), mats.countertop);
  kNTop.position.set(planToWorldX(9.725), 0.885, planToWorldZ(0.36));
  kNTop.receiveShadow = true;
  group.add(kNBase, kNTop);
  addBoxCollider(8.2, 0.04, 11.26, 0.7);

  // North base handles / dishwasher panel
  for (const hx of [8.55, 9.1, 9.95, 10.65, 11.05]) {
    const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.02, 0.02)), mats.matteBlack);
    handle.position.set(planToWorldX(hx), 0.76, planToWorldZ(0.69));
    group.add(handle);
  }

  // North upper cabinets in light pine flanking the window (8.22..9.28 and 10.72..11.25)
  const kNUpL = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 0.72, 0.34)), mats.oakWood);
  kNUpL.position.set(planToWorldX(8.75), 1.84, planToWorldZ(0.2));
  kNUpL.castShadow = true;
  const kNUpR = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.72, 0.34)), mats.oakWood);
  kNUpR.position.set(planToWorldX(10.98), 1.84, planToWorldZ(0.2));
  kNUpR.castShadow = true;
  group.add(kNUpL, kNUpR);

  // Double stainless sink under North window + faucet
  const sinkTray = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.02, 0.44)), mats.chrome);
  sinkTray.position.set(planToWorldX(9.98), 0.915, planToWorldZ(0.36));
  const tapStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.02, 0.28, 10)), mats.chrome);
  tapStem.position.set(planToWorldX(9.98), 1.05, planToWorldZ(0.16));
  // Espresso machine & toaster on North counter
  const espresso = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.32, 0.28)), mats.matteBlack);
  espresso.position.set(planToWorldX(9.05), 1.07, planToWorldZ(0.32));
  espresso.castShadow = true;
  const toaster = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.18, 0.16)), mats.chrome);
  toaster.position.set(planToWorldX(10.85), 1.0, planToWorldZ(0.34));
  group.add(sinkTray, tapStem, espresso, toaster);

  // West counter run + induction hob + upper cabinets + range hood
  const kWestBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.86, 1.65)), mats.kitchenFront);
  kWestBase.position.set(planToWorldX(8.52), 0.43, planToWorldZ(1.52));
  kWestBase.castShadow = true;
  const kWestTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.05, 1.67)), mats.countertop);
  kWestTop.position.set(planToWorldX(8.52), 0.885, planToWorldZ(1.52));
  const hob = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.02, 0.68)), mats.matteBlack);
  hob.position.set(planToWorldX(8.52), 0.915, planToWorldZ(1.52));
  // Built-in oven directly below hob
  const ovenDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.56, 0.58)), mats.matteBlack);
  ovenDoor.position.set(planToWorldX(8.85), 0.46, planToWorldZ(1.52));
  const ovenHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.02, 0.44)), mats.chrome);
  ovenHandle.position.set(planToWorldX(8.88), 0.68, planToWorldZ(1.52));
  // Range hood (hotte aspirante) above hob
  const hoodBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.14, 0.66)), mats.chrome);
  hoodBase.position.set(planToWorldX(8.48), 1.62, planToWorldZ(1.52));
  hoodBase.castShadow = true;
  const hoodDuct = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.88, 0.28)), mats.chrome);
  hoodDuct.position.set(planToWorldX(8.35), 2.1, planToWorldZ(1.52));
  // West upper cabinets in light pine flanking range hood
  const kWUpN = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.72, 0.54)), mats.oakWood);
  kWUpN.position.set(planToWorldX(8.36), 1.84, planToWorldZ(0.88));
  const kWUpS = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.72, 0.44)), mats.oakWood);
  kWUpS.position.set(planToWorldX(8.36), 1.84, planToWorldZ(2.12));
  // Tall stainless steel Fridge / Freezer column
  const fridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 2.08, 0.62)), mats.chrome);
  fridge.position.set(planToWorldX(8.52), 1.04, planToWorldZ(2.62));
  fridge.castShadow = true;
  const fridgeSeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.02, 0.58)), mats.matteBlack);
  fridgeSeam.position.set(planToWorldX(8.84), 0.86, planToWorldZ(2.62));
  const fridgeHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.56, 0.025)), mats.matteBlack);
  fridgeHandle.position.set(planToWorldX(8.87), 1.32, planToWorldZ(2.38));
  group.add(kWestBase, kWestTop, hob, ovenDoor, ovenHandle, hoodBase, hoodDuct, kWUpN, kWUpS, fridge, fridgeSeam, fridgeHandle);
  addBoxCollider(8.2, 0.68, 8.86, 2.92);

  // Raw concrete kitchen island with light pine overhang + 2 bar stools + white linen pendants
  const islX = planToWorldX(10.42);
  const islZ = planToWorldZ(1.92);
  const islBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.86, 0.52)), mats.countertop);
  islBase.position.set(islX, 0.43, islZ - 0.08);
  islBase.castShadow = true;
  islBase.receiveShadow = true;
  const islTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.44, 0.05, 0.72)), mats.oakWood);
  islTop.position.set(islX, 0.885, islZ);
  islTop.castShadow = true;
  islTop.receiveShadow = true;
  const fruitBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.1, 0.08, 16)), mats.ceramicWhite);
  fruitBowl.position.set(islX, 0.95, islZ - 0.05);
  group.add(islBase, islTop, fruitBowl);
  addBoxCollider(9.7, 1.56, 11.14, 2.28);

  for (const sx of [10.08, 10.76]) {
    const stool = new THREE.Group();
    stool.position.set(planToWorldX(sx), 0, planToWorldZ(2.34));
    const stSeat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 16)), mats.oakWood);
    stSeat.position.y = 0.64;
    stSeat.castShadow = true;
    const stPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 10)), mats.matteBlack);
    stPost.position.y = 0.31;
    const stBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.17, 0.18, 0.03, 14)), mats.matteBlack);
    stBase.position.y = 0.015;
    stool.add(stSeat, stPost, stBase);
    group.add(stool);

    // Hanging pendant lamp above island
    const cord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.75, 6)), mats.matteBlack);
    cord.position.set(planToWorldX(sx), WALL_HEIGHT - 0.375, islZ);
    const pShade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.14, 0.16, 12)), mats.lampEmissive);
    pShade.position.set(planToWorldX(sx), WALL_HEIGHT - 0.78, islZ);
    group.add(cord, pShade);
  }

  // ==================== 7. SALLE À MANGER (DINING) ====================
  const diningGroup = new THREE.Group();
  diningGroup.position.set(planToWorldX(12.55), 0, planToWorldZ(2.1));
  const tableTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.98, 0.05, 1.85)), mats.oakWood);
  tableTop.position.y = 0.75;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  diningGroup.add(tableTop);

  for (const [lx, lz] of [
    [-0.4, -0.82],
    [0.4, -0.82],
    [-0.4, 0.82],
    [0.4, 0.82],
  ]) {
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.73, 0.05)), mats.matteBlack);
    leg.position.set(lx, 0.365, lz);
    leg.castShadow = true;
    diningGroup.add(leg);
  }

  const addChair = (cx: number, cz: number, rot: number) => {
    const chair = new THREE.Group();
    chair.position.set(cx, 0, cz);
    chair.rotation.y = rot;
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.04, 0.42)), mats.sofaFabric);
    seat.position.y = 0.45;
    seat.castShadow = true;
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.42, 0.04)), mats.sofaFabric);
    back.position.set(0, 0.66, -0.19);
    back.castShadow = true;
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.43, 0.36)), mats.matteBlack);
    base.position.y = 0.215;
    chair.add(seat, back, base);
    diningGroup.add(chair);
  };
  addChair(-0.62, -0.45, Math.PI / 2);
  addChair(-0.62, 0.45, Math.PI / 2);
  addChair(0.62, -0.45, -Math.PI / 2);
  addChair(0.62, 0.45, -Math.PI / 2);
  addChair(0, -1.12, 0);
  addChair(0, 1.12, Math.PI);

  group.add(diningGroup);
  addBoxCollider(11.95, 1.1, 13.15, 3.1);

  // ==================== 8. SALON (LIVING) ====================
  const rug = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.015, 2.8)), mats.rugFabric);
  rug.position.set(planToWorldX(11.5), 0.01, planToWorldZ(5.35));
  rug.receiveShadow = true;
  group.add(rug);

  const sofa = new THREE.Group();
  sofa.position.set(planToWorldX(12.15), 0, planToWorldZ(5.35));
  const sofaBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.24, 2.02)), mats.sofaFabric);
  sofaBase.position.y = 0.16;
  sofaBase.castShadow = true;
  const sofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.62, 2.02)), mats.sofaFabric);
  sofaBack.position.set(0.34, 0.45, 0);
  sofaBack.castShadow = true;
  for (const az of [-0.93, 0.93]) {
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.48, 0.16)), mats.sofaFabric);
    arm.position.set(0, 0.32, az);
    arm.castShadow = true;
    sofa.add(arm);
  }
  for (const cz of [-0.58, 0, 0.58]) {
    const seatC = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.14, 0.56)), mats.sofaFabric);
    seatC.position.set(-0.08, 0.34, cz);
    seatC.castShadow = true;
    sofa.add(seatC);
  }
  const accentPillow = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.34, 0.34)), mats.cushionFabric);
  accentPillow.position.set(0.18, 0.52, -0.64);
  accentPillow.rotation.z = 0.2;
  sofa.add(sofaBase, sofaBack, accentPillow);
  group.add(sofa);
  addBoxCollider(11.72, 4.35, 12.58, 6.35);

  const coffee = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.34, 1.05)), mats.oakWood);
  coffee.position.set(planToWorldX(11.15), 0.17, planToWorldZ(5.35));
  coffee.castShadow = true;
  group.add(coffee);

  const tvStand = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.45, 1.38)), mats.walnutWood);
  tvStand.position.set(planToWorldX(10.28), 0.225, planToWorldZ(5.5));
  tvStand.castShadow = true;
  const tvScreen = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.68, 1.22)), mats.matteBlack);
  tvScreen.position.set(planToWorldX(10.16), 0.95, planToWorldZ(5.5));
  group.add(tvStand, tvScreen);
  addBoxCollider(10.05, 4.78, 10.48, 6.22);

  const stove = new THREE.Group();
  stove.position.set(planToWorldX(13.75), 0, planToWorldZ(4.45));
  const hearth = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.45, 0.02, 24)), mats.matteBlack);
  hearth.position.y = 0.01;
  const stoveBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.26, 0.98, 20)), mats.matteBlack);
  stoveBody.position.y = 0.51;
  stoveBody.castShadow = true;
  const fireWindow = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.32, 0.22)), mats.fireEmissive);
  fireWindow.position.set(-0.24, 0.56, 0);
  const fluePipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, WALL_HEIGHT - 0.98, 14)), mats.matteBlack);
  fluePipe.position.y = 0.98 + (WALL_HEIGHT - 0.98) / 2;
  stove.add(hearth, stoveBody, fireWindow, fluePipe);
  group.add(stove);
  addBoxCollider(13.42, 4.12, 14.08, 4.78);

  // ==================== 9. ENTRÉE ====================
  createCloset(7.2, 5.12, 8.12, 6.68, 'E');
  const matMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 0.012, 0.5)), mats.matteBlack);
  matMesh.position.set(planToWorldX(9.15), 0.01, planToWorldZ(6.5));
  group.add(matMesh);

  // ==================== 10. CHAMBRE 1 (SUITE) + SALLE D'EAU ====================
  const ch1Rug = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 0.015, 2.4)), mats.rugFabric);
  ch1Rug.position.set(planToWorldX(5.85), 0.01, planToWorldZ(8.45));
  ch1Rug.receiveShadow = true;
  group.add(ch1Rug);

  createBed(7.05, 8.45, Math.PI, 1.6, 2.02);
  addBoxCollider(5.0, 7.6, 7.08, 9.3);
  createWallArt(7.07, 1.5, 8.45, 1.28, 0.7, -Math.PI / 2, artCanvasA);

  // Upholstered bench at foot of bed
  const bench = new THREE.Group();
  bench.position.set(planToWorldX(4.74), 0, planToWorldZ(8.45));
  const benchPad = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.14, 1.28)), mats.duvetFabric);
  benchPad.position.y = 0.4;
  benchPad.castShadow = true;
  const benchLegs = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 1.18)), mats.walnutWood);
  benchLegs.position.y = 0.17;
  bench.add(benchPad, benchLegs);
  group.add(bench);

  // Chest of drawers + wall-mounted TV on West wall opposite bed
  createDresser(3.62, 7.82, 1.25, 0.44, Math.PI / 2);
  addBoxCollider(3.38, 7.18, 3.88, 8.46);
  const ch1TV = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.56, 0.96)), mats.matteBlack);
  ch1TV.position.set(planToWorldX(3.38), 1.38, planToWorldZ(7.82));
  group.add(ch1TV);

  // Cozy reading armchair + round side table near South-East corner
  const ch1Chair = new THREE.Group();
  ch1Chair.position.set(planToWorldX(6.58), 0, planToWorldZ(9.8));
  ch1Chair.rotation.y = -Math.PI * 0.75;
  const acSeat = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.24, 0.62)), mats.cushionFabric);
  acSeat.position.y = 0.28;
  acSeat.castShadow = true;
  const acBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.44, 0.14)), mats.cushionFabric);
  acBack.position.set(0, 0.52, -0.24);
  acBack.castShadow = true;
  ch1Chair.add(acSeat, acBack);
  group.add(ch1Chair);

  // Floor lamp & potted plant in Chambre 1
  const flStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.025, 1.48, 8)), mats.matteBlack);
  flStem.position.set(planToWorldX(6.82), 0.74, planToWorldZ(6.95));
  const flShade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 12)), mats.lampEmissive);
  flShade.position.set(planToWorldX(6.82), 1.54, planToWorldZ(6.95));
  group.add(flStem, flShade);
  createPlant(3.65, 9.95, 1.0);

  // Dressing Closet
  createCloset(6.24, 5.1, 7.1, 6.5, 'W');

  // Walk-in Shower with full chrome rain column + soap niche
  const showerTray = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.04, 0.86)), mats.ceramicWhite);
  showerTray.position.set(planToWorldX(4.68), 0.025, planToWorldZ(5.54));
  showerTray.receiveShadow = true;
  const showerGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 1.98, 0.85)), mats.glass);
  showerGlass.position.set(planToWorldX(5.1), 1.0, planToWorldZ(5.54));
  showerGlass.renderOrder = 2;
  const ensPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 2.0, 10)), mats.chrome);
  ensPole.position.set(planToWorldX(4.68), 1.15, planToWorldZ(5.16));
  const showerHead = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16)), mats.chrome);
  showerHead.position.set(planToWorldX(4.68), 2.15, planToWorldZ(5.32));
  const soapBottle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.15, 10)), towelSage);
  soapBottle.position.set(planToWorldX(4.32), 1.12, planToWorldZ(5.22));
  group.add(showerTray, showerGlass, ensPole, showerHead, soapBottle);

  // Bath mat outside ensuite shower
  const ensMat = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.015, 0.42)), towelSage);
  ensMat.position.set(planToWorldX(4.7), 0.01, planToWorldZ(6.2));
  group.add(ensMat);

  // Ensuite Vanity + accessories + LED bar
  const ensCab = new THREE.Mesh(track(new THREE.BoxGeometry(0.88, 0.82, 0.45)), mats.oakWood);
  ensCab.position.set(planToWorldX(5.66), 0.41, planToWorldZ(5.34));
  ensCab.castShadow = true;
  const ensBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.14, 0.12, 18)), mats.ceramicWhite);
  ensBowl.position.set(planToWorldX(5.66), 0.88, planToWorldZ(5.34));
  const ensFaucet = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.018, 0.14, 10)), mats.chrome);
  ensFaucet.position.set(planToWorldX(5.66), 0.9, planToWorldZ(5.18));
  const ensSoap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.032, 0.14, 10)), towelCream);
  ensSoap.position.set(planToWorldX(5.96), 0.89, planToWorldZ(5.28));
  const ensMirror = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.72, 0.025)), mats.chrome);
  ensMirror.position.set(planToWorldX(5.66), 1.45, planToWorldZ(5.12));
  const ensLight = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.05, 0.06)), mats.lampEmissive);
  ensLight.position.set(planToWorldX(5.66), 1.88, planToWorldZ(5.14));
  group.add(ensCab, ensBowl, ensFaucet, ensSoap, ensMirror, ensLight);
  addBoxCollider(5.18, 5.08, 6.14, 5.6);

  // Heated towel rail in Salle d'eau
  createTowelRail(6.14, 5.95, -Math.PI / 2);

  // ==================== 11. GARAGE ====================
  const vsHatch = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.02, 1.15)), mats.matteBlack);
  vsHatch.position.set(planToWorldX(1.68), 0.012, planToWorldZ(6.55));
  group.add(vsHatch);

  const gtl = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 1.55, 0.56)), mats.ceramicWhite);
  gtl.position.set(planToWorldX(0.12), 1.15, planToWorldZ(9.45));
  gtl.castShadow = true;
  group.add(gtl);

  const garShelf = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 1.8, 1.65)), mats.matteBlack);
  garShelf.position.set(planToWorldX(0.24), 0.9, planToWorldZ(6.2));
  garShelf.castShadow = true;
  group.add(garShelf);
  addBoxCollider(0.0, 5.35, 0.48, 7.05);

  // ==================== 12. SOUTH TERRACE OUTDOOR LOUNGE (Light pine frames + white linen cushions) ====================
  for (const lx of [11.6, 12.85]) {
    const chair = new THREE.Group();
    chair.position.set(planToWorldX(lx), 0.01, planToWorldZ(8.6));
    chair.rotation.y = Math.PI;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(0.78, 0.14, 0.8)), mats.oakWood);
    frame.position.y = 0.11;
    frame.castShadow = true;
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.16, 0.72)), mats.sofaFabric);
    seat.position.y = 0.26;
    seat.castShadow = true;
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.42, 0.14)), mats.sofaFabric);
    back.position.set(0, 0.5, -0.32);
    back.rotation.x = -0.18;
    back.castShadow = true;
    chair.add(frame, seat, back);
    group.add(chair);
  }
  const patioTable = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 18)), mats.oakWood);
  patioTable.position.set(planToWorldX(12.22), 0.4, planToWorldZ(8.6));
  patioTable.castShadow = true;
  const patioBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.24, 0.38, 16)), mats.countertop);
  patioBase.position.set(planToWorldX(12.22), 0.19, planToWorldZ(8.6));
  group.add(patioTable, patioBase);

  scene.add(group);

  return {
    group,
    colliders,
    dispose: () => {
      scene.remove(group);
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
    },
  };
}
