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
  WINDOWS,
} from '../data/floorplan';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quad3D {
  v0: Vec3;
  v1: Vec3;
  v2: Vec3;
  v3: Vec3;
  /** Outward unit normal */
  n: Vec3;
  /** Center point for sorting & lighting */
  c: Vec3;
  /** Base RGB 0..255 */
  r: number;
  g: number;
  b: number;
  /** Opacity 0..1 */
  alpha: number;
  /** Optional thin hairline edge stroke */
  edgeColor?: string;
  edgeAlpha?: number;
  /** Render both sides (planes/thin sheets) */
  doubleSided?: boolean;
  /** Unlit emissive boost (0..1) */
  emissive?: number;
  /** Layer sort bias (negative = pushed back slightly, positive = brought forward) */
  bias?: number;
  /** Tag for interactive hit testing */
  doorId?: string;
  roomId?: string;
  isFloor?: boolean;
  isRoof?: boolean;
  isCeiling?: boolean;
  isInterior?: boolean;
  /** Disable shading (sky/glow) */
  unlit?: boolean;
}

export interface ColliderBox2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorId?: string;
}

export interface SoftDoorState {
  def: DoorDef;
  isOpen: boolean;
  currentAngle: number;
  targetAngle: number;
}

export interface SoftwareSceneData {
  staticQuads: Quad3D[];
  ceilingQuads: Quad3D[];
  roofQuads: Quad3D[];
  colliders: ColliderBox2D[];
  lampPositions: Vec3[];
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function makeQuad(
  v0: Vec3,
  v1: Vec3,
  v2: Vec3,
  v3: Vec3,
  hex: number,
  opts: Partial<Omit<Quad3D, 'v0' | 'v1' | 'v2' | 'v3' | 'n' | 'c' | 'r' | 'g' | 'b'>> = {}
): Quad3D {
  const ux = v1.x - v0.x;
  const uy = v1.y - v0.y;
  const uz = v1.z - v0.z;
  const vx = v2.x - v0.x;
  const vy = v2.y - v0.y;
  const vz = v2.z - v0.z;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  const [r, g, b] = hexToRgb(hex);
  return {
    v0,
    v1,
    v2,
    v3,
    n: { x: nx, y: ny, z: nz },
    c: {
      x: (v0.x + v1.x + v2.x + v3.x) * 0.25,
      y: (v0.y + v1.y + v2.y + v3.y) * 0.25,
      z: (v0.z + v1.z + v2.z + v3.z) * 0.25,
    },
    r,
    g,
    b,
    alpha: opts.alpha ?? 1,
    edgeColor: opts.edgeColor,
    edgeAlpha: opts.edgeAlpha,
    doubleSided: opts.doubleSided,
    emissive: opts.emissive,
    bias: opts.bias,
    doorId: opts.doorId,
    roomId: opts.roomId,
    isFloor: opts.isFloor,
    isRoof: opts.isRoof,
    isCeiling: opts.isCeiling,
    isInterior: opts.isInterior,
    unlit: opts.unlit,
  };
}

/** Add a subdivided horizontal quad (floor / terrace / lawn / ceiling) so sorting & grid lines look crisp in 3D */
function addSubdividedFlat(
  out: Quad3D[],
  px1: number,
  pz1: number,
  px2: number,
  pz2: number,
  y: number,
  colorA: number,
  colorB: number,
  stepX: number,
  stepZ: number,
  faceUp: boolean,
  opts: Partial<Omit<Quad3D, 'v0' | 'v1' | 'v2' | 'v3' | 'n' | 'c' | 'r' | 'g' | 'b'>> = {}
) {
  const minX = Math.min(px1, px2);
  const maxX = Math.max(px1, px2);
  const minZ = Math.min(pz1, pz2);
  const maxZ = Math.max(pz1, pz2);
  const nx = Math.max(1, Math.ceil((maxX - minX) / stepX));
  const nz = Math.max(1, Math.ceil((maxZ - minZ) / stepZ));
  const dx = (maxX - minX) / nx;
  const dz = (maxZ - minZ) / nz;

  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const x0 = planToWorldX(minX + ix * dx);
      const x1 = planToWorldX(minX + (ix + 1) * dx);
      const z0 = planToWorldZ(minZ + iz * dz);
      const z1 = planToWorldZ(minZ + (iz + 1) * dz);
      const col = (ix + iz) % 2 === 0 ? colorA : colorB;
      if (faceUp) {
        out.push(
          makeQuad(
            { x: x0, y, z: z0 },
            { x: x0, y, z: z1 },
            { x: x1, y, z: z1 },
            { x: x1, y, z: z0 },
            col,
            opts
          )
        );
      } else {
        out.push(
          makeQuad(
            { x: x0, y, z: z0 },
            { x: x1, y, z: z0 },
            { x: x1, y, z: z1 },
            { x: x0, y, z: z1 },
            col,
            opts
          )
        );
      }
    }
  }
}

/** Add a rotated 3D box centered at world (cx, baseY + h/2, cz) with local dimensions (w, h, d) */
export function addBox(
  out: Quad3D[],
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  rotY: number,
  color: number,
  opts: Partial<Omit<Quad3D, 'v0' | 'v1' | 'v2' | 'v3' | 'n' | 'c' | 'r' | 'g' | 'b'>> = {},
  subdivideX = 1,
  topColor?: number
) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  const xf = (lx: number, ly: number, lz: number): Vec3 => ({
    x: cx + lx * cosR + lz * sinR,
    y: baseY + ly,
    z: cz - lx * sinR + lz * cosR,
  });

  const tCol = topColor ?? color;
  const stepX = Math.max(1, Math.round(subdivideX));

  for (let i = 0; i < stepX; i++) {
    const lx0 = -hw + (w * i) / stepX;
    const lx1 = -hw + (w * (i + 1)) / stepX;

    // Front (+Z)
    out.push(makeQuad(xf(lx0, 0, hd), xf(lx1, 0, hd), xf(lx1, h, hd), xf(lx0, h, hd), color, opts));
    // Back (-Z)
    out.push(makeQuad(xf(lx1, 0, -hd), xf(lx0, 0, -hd), xf(lx0, h, -hd), xf(lx1, h, -hd), color, opts));
    // Top (+Y)
    out.push(makeQuad(xf(lx0, h, -hd), xf(lx0, h, hd), xf(lx1, h, hd), xf(lx1, h, -hd), tCol, opts));
  }

  // Right (+X)
  out.push(makeQuad(xf(hw, 0, hd), xf(hw, 0, -hd), xf(hw, h, -hd), xf(hw, h, hd), color, opts));
  // Left (-X)
  out.push(makeQuad(xf(-hw, 0, -hd), xf(-hw, 0, hd), xf(-hw, h, hd), xf(-hw, h, -hd), color, opts));
}

/** Add an octagonal vertical prism (for cylinders: stove, water heater, sink bowl, tree trunks, tables) */
function addCylinder(
  out: Quad3D[],
  cx: number,
  baseY: number,
  cz: number,
  rTop: number,
  rBot: number,
  h: number,
  segments: number,
  color: number,
  opts: Partial<Omit<Quad3D, 'v0' | 'v1' | 'v2' | 'v3' | 'n' | 'c' | 'r' | 'g' | 'b'>> = {}
) {
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const x0b = cx + Math.cos(a0) * rBot;
    const z0b = cz + Math.sin(a0) * rBot;
    const x1b = cx + Math.cos(a1) * rBot;
    const z1b = cz + Math.sin(a1) * rBot;
    const x0t = cx + Math.cos(a0) * rTop;
    const z0t = cz + Math.sin(a0) * rTop;
    const x1t = cx + Math.cos(a1) * rTop;
    const z1t = cz + Math.sin(a1) * rTop;
    out.push(
      makeQuad(
        { x: x0b, y: baseY, z: z0b },
        { x: x1b, y: baseY, z: z1b },
        { x: x1t, y: baseY + h, z: z1t },
        { x: x0t, y: baseY + h, z: z0t },
        color,
        opts
      )
    );
  }
  // Cap top with 4-gon strips / triangles degenerated to quads
  for (let i = 1; i < segments - 1; i += 2) {
    const a0 = 0;
    const a1 = (i / segments) * Math.PI * 2;
    const a2 = ((Math.min(i + 1, segments - 1)) / segments) * Math.PI * 2;
    const a3 = ((Math.min(i + 2, segments - 1)) / segments) * Math.PI * 2;
    out.push(
      makeQuad(
        { x: cx + Math.cos(a0) * rTop, y: baseY + h, z: cz + Math.sin(a0) * rTop },
        { x: cx + Math.cos(a3) * rTop, y: baseY + h, z: cz + Math.sin(a3) * rTop },
        { x: cx + Math.cos(a2) * rTop, y: baseY + h, z: cz + Math.sin(a2) * rTop },
        { x: cx + Math.cos(a1) * rTop, y: baseY + h, z: cz + Math.sin(a1) * rTop },
        color,
        opts
      )
    );
  }
}

/** Build dynamic quads for a single interactive door leaf at its current animated angle */
export function buildDoorQuads(st: SoftDoorState): Quad3D[] {
  const out: Quad3D[] = [];
  const def = st.def;
  const hx = planToWorldX(def.hingeX);
  const hz = planToWorldZ(def.hingeZ);
  const ang = st.currentAngle;
  const cosR = Math.cos(ang);
  const sinR = Math.sin(ang);
  const cx = hx + cosR * (def.width * 0.5);
  const cz = hz - sinR * (def.width * 0.5);

  const thick = def.isExterior ? 0.055 : 0.042;
  const col = def.isExterior ? 0xdcc096 : 0xf3f0ea;

  addBox(out, cx, 0, cz, def.width, def.height, thick, ang, col, {
    edgeColor: '#a89f91',
    edgeAlpha: 0.25,
    doorId: def.id,
    isInterior: !def.isExterior,
  });

  if (def.isExterior) {
    // Glass strip on front door
    const gx = hx + cosR * (def.width * 0.72);
    const gz = hz - sinR * (def.width * 0.72);
    addBox(out, gx, 0.22, gz, 0.14, def.height - 0.44, thick + 0.012, ang, 0x7dd3fc, {
      alpha: 0.55,
      edgeColor: '#1e293b',
      edgeAlpha: 0.4,
      doorId: def.id,
    });
    // Brushed steel pull bar
    const px = hx + cosR * (def.width * 0.87) - sinR * (thick * 0.5 + 0.03);
    const pz = hz - sinR * (def.width * 0.87) + cosR * (thick * 0.5 + 0.03);
    addBox(out, px, 0.72, pz, 0.025, 0.85, 0.025, ang, 0xd8dde2, {
      doorId: def.id,
    });
  } else {
    // Lever handles on both sides
    const lx = hx + cosR * (def.width - 0.1);
    const lz = hz - sinR * (def.width - 0.1);
    addBox(out, lx, 1.0, lz, 0.1, 0.025, thick + 0.06, ang, 0xcbd5e1, {
      doorId: def.id,
      edgeColor: '#334155',
      edgeAlpha: 0.3,
    });
  }

  return out;
}

export function buildSoftwareScene(): SoftwareSceneData {
  const staticQuads: Quad3D[] = [];
  const ceilingQuads: Quad3D[] = [];
  const roofQuads: Quad3D[] = [];
  const colliders: ColliderBox2D[] = [];

  const addBoxCollider = (px1: number, pz1: number, px2: number, pz2: number, doorId?: string) => {
    colliders.push({
      minX: planToWorldX(Math.min(px1, px2)),
      maxX: planToWorldX(Math.max(px1, px2)),
      minZ: planToWorldZ(Math.min(pz1, pz2)),
      maxZ: planToWorldZ(Math.max(pz1, pz2)),
      doorId,
    });
  };

  // ==================== 1. OUTDOOR GROUND, DRIVEWAY & RAW CONCRETE TERRACES ====================
  addSubdividedFlat(staticQuads, -10, -8, PLAN_WIDTH + 10, PLAN_DEPTH + 10, -0.08, 0x7c906e, 0x849876, 3.2, 3.2, true, {
    bias: -1.4,
    isFloor: true,
    edgeColor: '#66785a',
    edgeAlpha: 0.08,
  });

  // Light mineral gravel driveway in front of Garage
  addSubdividedFlat(staticQuads, -0.25, 10.2, 3.55, 17.5, -0.04, 0xc7c4bd, 0xbfbcb5, 1.6, 1.6, true, {
    bias: -1.1,
    isFloor: true,
    edgeColor: '#9c9991',
    edgeAlpha: 0.14,
  });

  // Raw concrete entry walkway slabs
  addSubdividedFlat(staticQuads, 8.35, 6.95, 9.95, 13.0, -0.04, 0xc6c3bc, 0xbdbab3, 0.85, 0.9, true, {
    bias: -1.1,
    isFloor: true,
    edgeColor: '#9b9890',
    edgeAlpha: 0.22,
  });

  // South raw concrete terrace outside Salon
  addSubdividedFlat(staticQuads, 10.05, 7.0, 14.45, 10.4, -0.01, 0xc4c1b9, 0xbbb8b0, 1.1, 1.1, true, {
    bias: -0.9,
    isFloor: true,
    edgeColor: '#96938c',
    edgeAlpha: 0.22,
  });

  // North raw concrete terrace outside Dining double patio doors
  addSubdividedFlat(staticQuads, 10.7, -3.4, 14.45, -0.2, -0.01, 0xc4c1b9, 0xbbb8b0, 1.1, 1.1, true, {
    bias: -0.9,
    isFloor: true,
    edgeColor: '#96938c',
    edgeAlpha: 0.22,
  });

  // ==================== 2. ROOM FLOORS (SEAMLESS RAW CONCRETE + MINERAL MOSAIC) ====================
  for (const room of ROOMS) {
    if (room.id === 'exterieur') continue;
    let cA = 0xbdbab3;
    let cB = 0xb5b2ab;
    let sx = 1.25;
    let sz = 1.25;
    let eCol = '#96938c';
    let eAlpha = 0.18;

    if (room.floorType === 'parquet') {
      cA = 0xdec299;
      cB = 0xd5b88e;
      sx = 0.95;
      sz = 0.32;
      eCol = '#b59a72';
      eAlpha = 0.2;
    } else if (room.floorType === 'mosaic') {
      cA = 0xa7a49d;
      cB = 0x9e9b94;
      sx = 0.5;
      sz = 0.5;
      eCol = '#7f7c76';
      eAlpha = 0.24;
    } else if (room.floorType === 'concrete') {
      cA = 0xbcb9b2;
      cB = 0xb3b0a9;
      sx = 1.2;
      sz = 1.2;
      eCol = '#939089';
      eAlpha = 0.16;
    }

    for (const b of room.bounds) {
      addSubdividedFlat(staticQuads, b.x1, b.z1, b.x2, b.z2, 0.0, cA, cB, sx, sz, true, {
        bias: -0.7,
        isFloor: true,
        isInterior: true,
        roomId: room.id,
        edgeColor: eCol,
        edgeAlpha: eAlpha,
      });
    }
  }

  // ==================== 3. WALLS + BASEBOARDS ====================
  for (const seg of WALLS) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const angle = -Math.atan2(dz, dx);
    const h = seg.height ?? WALL_HEIGHT;
    const baseY = seg.baseY ?? 0;
    const cx = planToWorldX((seg.x1 + seg.x2) * 0.5);
    const cz = planToWorldZ((seg.z1 + seg.z2) * 0.5);
    const subX = Math.max(1, Math.round(len / 1.4));

    const wallColor = seg.isExterior ? 0xefece6 : 0xf6f4ef;
    const topCapColor = seg.isExterior ? 0x87847e : 0xbab6ae;

    addBox(
      staticQuads,
      cx,
      baseY,
      cz,
      len,
      h,
      seg.thickness,
      angle,
      wallColor,
      {
        edgeColor: seg.isExterior ? '#87847e' : '#c6c2ba',
        edgeAlpha: 0.18,
        isInterior: !seg.isExterior,
      },
      subX,
      topCapColor
    );

    // Subtle light mineral baseboard along bottom of ground walls
    if (baseY < 0.1 && !seg.isExterior) {
      addBox(staticQuads, cx, 0, cz, len, 0.09, seg.thickness + 0.014, angle, 0xe6e2da, {
        isInterior: true,
      });
    }

    if (baseY < 1.2) {
      const wx1 = planToWorldX(seg.x1);
      const wz1 = planToWorldZ(seg.z1);
      const wx2 = planToWorldX(seg.x2);
      const wz2 = planToWorldZ(seg.z2);
      const halfT = seg.thickness * 0.5;
      colliders.push({
        minX: Math.min(wx1, wx2) - halfT,
        maxX: Math.max(wx1, wx2) + halfT,
        minZ: Math.min(wz1, wz2) - halfT,
        maxZ: Math.max(wz1, wz2) + halfT,
      });
    }
  }

  // ==================== 4. WINDOWS (OPENINGS, FRAMES, GLASS, SHUTTERS) ====================
  for (const win of WINDOWS) {
    const dx = win.x2 - win.x1;
    const dz = win.z2 - win.z1;
    const width = Math.hypot(dx, dz);
    const angle = -Math.atan2(dz, dx);
    const cx = planToWorldX((win.x1 + win.x2) * 0.5);
    const cz = planToWorldZ((win.z1 + win.z2) * 0.5);
    const topOfWin = win.sillHeight + win.windowHeight;

    // Sill wall under window
    if (win.sillHeight > 0.02) {
      addBox(staticQuads, cx, 0, cz, width, win.sillHeight, win.thickness, angle, 0xede8de, {
        edgeColor: '#57534e',
        edgeAlpha: 0.22,
      });
      // Trim sill ledge
      addBox(staticQuads, cx, win.sillHeight - 0.02, cz, width + 0.04, 0.045, win.thickness + 0.05, angle, 0xd9d3c7, {
        edgeColor: '#57534e',
        edgeAlpha: 0.3,
      });
    }

    // Header lintel above window
    const headerH = WALL_HEIGHT - topOfWin;
    if (headerH > 0.02) {
      addBox(
        staticQuads,
        cx,
        topOfWin,
        cz,
        width,
        headerH,
        win.thickness,
        angle,
        0xede8de,
        { edgeColor: '#57534e', edgeAlpha: 0.22 },
        1,
        0x57534e
      );
    }

    // Shutter box interior
    if (win.hasShutterBox) {
      addBox(staticQuads, cx, topOfWin, cz + (win.z1 < 1 ? 0.08 : -0.08), width + 0.04, 0.2, 0.14, angle, 0xe3ddd2, {
        edgeColor: '#78716c',
        edgeAlpha: 0.25,
      });
    }

    // Aluminum frame bars (soft architectural greige-charcoal)
    const ft = 0.055;
    const fd = 0.095;
    addBox(staticQuads, cx - width * 0.5 + ft * 0.5, win.sillHeight, cz, ft, win.windowHeight, fd, angle, 0x4b4e52);
    addBox(staticQuads, cx + width * 0.5 - ft * 0.5, win.sillHeight, cz, ft, win.windowHeight, fd, angle, 0x4b4e52);
    addBox(staticQuads, cx, topOfWin - ft, cz, width, ft, fd, angle, 0x4b4e52);
    addBox(staticQuads, cx, win.sillHeight, cz, width, ft, fd, angle, 0x4b4e52);

    // Center mullion
    if (win.isSliding || width > 1.2) {
      addBox(staticQuads, cx, win.sillHeight + ft, cz, 0.045, win.windowHeight - ft * 2, fd * 0.85, angle, 0x4b4e52);
    }

    // See-through soft sky-tinted glass pane
    addBox(staticQuads, cx, win.sillHeight + ft, cz, width - ft * 2, win.windowHeight - ft * 2, 0.015, angle, 0xd8e8f0, {
      alpha: 0.24,
      doubleSided: true,
      edgeColor: '#64748b',
      edgeAlpha: 0.28,
    });

    addBoxCollider(win.x1, win.z1 - win.thickness * 0.5, win.x2, win.z2 + win.thickness * 0.5);
  }

  // ==================== 5. GARAGE SECTIONAL DOOR & TRACKS ====================
  for (let p = 0; p < 4; p++) {
    addBox(staticQuads, planToWorldX(1.7), p * 0.525, planToWorldZ(10.2), 2.5, 0.51, 0.06, 0, 0x626569, {
      edgeColor: '#45484c',
      edgeAlpha: 0.3,
    });
  }
  addBox(staticQuads, planToWorldX(0.48), 2.2, planToWorldZ(8.85), 0.04, 0.04, 2.5, 0, 0xcbd5e1, { isInterior: true });
  addBox(staticQuads, planToWorldX(2.92), 2.2, planToWorldZ(8.85), 0.04, 0.04, 2.5, 0, 0xcbd5e1, { isInterior: true });
  addBoxCollider(0.45, 10.05, 2.95, 10.35);

  // ==================== 6. CLOSED-DOOR COLLIDERS ====================
  for (const def of DOORS) {
    const hx = planToWorldX(def.hingeX);
    const hz = planToWorldZ(def.hingeZ);
    const ex = hx + Math.cos(def.closedAngle) * def.width;
    const ez = hz - Math.sin(def.closedAngle) * def.width;
    colliders.push({
      minX: Math.min(hx, ex) - 0.05,
      maxX: Math.max(hx, ex) + 0.05,
      minZ: Math.min(hz, ez) - 0.05,
      maxZ: Math.max(hz, ez) + 0.05,
      doorId: def.id,
    });
  }

  // ==================== 7. FURNITURE HELPERS (RAW CONCRETE · LIGHT PINE · WHITE LINEN) ====================
  const addBed = (px: number, pz: number, rotY: number, width = 1.5, length = 2.0) => {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const at = (lx: number, lz: number): [number, number] => [
      planToWorldX(px) + lx * cosR + lz * sinR,
      planToWorldZ(pz) - lx * sinR + lz * cosR,
    ];

    // Light pine bed frame
    const [fx, fz] = at(length * 0.5, 0);
    addBox(staticQuads, fx, 0.12, fz, length, 0.22, width + 0.08, rotY, 0xe0c69e, {
      edgeColor: '#b59a72',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    // Pale pine headboard
    const [hx, hz] = at(0.05, 0);
    addBox(staticQuads, hx, 0.0, hz, 0.09, 0.96, width + 0.12, rotY, 0xcbb087, {
      edgeColor: '#a38963',
      edgeAlpha: 0.25,
      isInterior: true,
    });
    // Crisp white linen mattress
    const [mx, mz] = at(length * 0.52, 0);
    addBox(staticQuads, mx, 0.33, mz, length - 0.1, 0.18, width, rotY, 0xf8f6f2, {
      edgeColor: '#d4cec3',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    // Soft ivory-white linen duvet
    const [dx, dz] = at(length * 0.66, 0);
    addBox(staticQuads, dx, 0.49, dz, length * 0.64, 0.08, width + 0.04, rotY, 0xede8df, {
      edgeColor: '#cbc4b7',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    // Warm flax-linen throw blanket across foot of bed
    const [tx, tz] = at(length * 0.85, 0);
    addBox(staticQuads, tx, 0.5, tz, 0.42, 0.085, width + 0.055, rotY, 0xe3dcd0, {
      edgeColor: '#bdb5a6',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    for (const side of [-1, 1]) {
      const [plx, plz] = at(0.32, side * width * 0.24);
      addBox(staticQuads, plx, 0.51, plz, 0.42, 0.1, width * 0.38, rotY, 0xfaf8f5, {
        edgeColor: '#d4cec3',
        edgeAlpha: 0.22,
        isInterior: true,
      });
      const [nsx, nsz] = at(0.22, side * (width * 0.5 + 0.28));
      addBox(staticQuads, nsx, 0, nsz, 0.38, 0.46, 0.4, rotY, 0xe0c69e, {
        edgeColor: '#b59a72',
        edgeAlpha: 0.22,
        isInterior: true,
      });
      const [sdx, sdz] = at(0.415, side * (width * 0.5 + 0.28));
      addBox(staticQuads, sdx, 0.27, sdz, 0.015, 0.016, 0.34, rotY, 0xa89f91, {
        isInterior: true,
      });
      addCylinder(staticQuads, nsx, 0.46, nsz, 0.04, 0.06, 0.12, 6, 0x3f4246, { isInterior: true });
      addCylinder(staticQuads, nsx, 0.58, nsz, 0.08, 0.11, 0.16, 6, 0xf9f5ed, {
        emissive: 0.35,
        isInterior: true,
      });
    }
  };

  const addCloset = (px1: number, pz1: number, px2: number, pz2: number, facing: 'N' | 'S' | 'E' | 'W' = 'N') => {
    const w = Math.abs(px2 - px1);
    const d = Math.abs(pz2 - pz1);
    const cx = planToWorldX((px1 + px2) * 0.5);
    const cz = planToWorldZ((pz1 + pz2) * 0.5);
    addBox(staticQuads, cx, 0, cz, w, 2.25, d, 0, 0xf3f0ea, {
      edgeColor: '#c2bdb3',
      edgeAlpha: 0.24,
      isInterior: true,
    });
    const isHoriz = w >= d;
    const depth = isHoriz ? d : w;
    addBox(
      staticQuads,
      cx,
      0.04,
      cz,
      isHoriz ? 0.015 : depth + 0.014,
      2.15,
      isHoriz ? depth + 0.014 : 0.015,
      0,
      0xc2bdb3,
      { isInterior: true }
    );
    const handleOff = depth * 0.5 + 0.015;
    for (const s of [-0.08, 0.08]) {
      const hx = facing === 'E' ? cx + handleOff : facing === 'W' ? cx - handleOff : cx + s;
      const hz = facing === 'N' ? cz - handleOff : facing === 'S' ? cz + handleOff : cz + s;
      addBox(staticQuads, hx, 0.9, hz, 0.02, 0.4, 0.02, 0, 0xcab087, { isInterior: true });
    }
    addBoxCollider(px1, pz1, px2, pz2);
  };

  const addPlant = (px: number, pz: number, scale = 1) => {
    const wx = planToWorldX(px);
    const wz = planToWorldZ(pz);
    // Raw concrete planter pot
    addCylinder(staticQuads, wx, 0, wz, 0.15 * scale, 0.11 * scale, 0.28 * scale, 8, 0xbebbb4, {
      edgeColor: '#96938c',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    addCylinder(staticQuads, wx, 0.24 * scale, wz, 0.02 * scale, 0.03 * scale, 0.3 * scale, 6, 0x8f7e6a, {
      isInterior: true,
    });
    addBox(staticQuads, wx, 0.38 * scale, wz, 0.34 * scale, 0.32 * scale, 0.34 * scale, 0.35, 0x6f8464, {
      edgeColor: '#56684d',
      edgeAlpha: 0.18,
      isInterior: true,
    });
    addBox(staticQuads, wx + 0.06 * scale, 0.48 * scale, wz - 0.04 * scale, 0.24 * scale, 0.24 * scale, 0.24 * scale, -0.4, 0x7d9270, {
      edgeColor: '#56684d',
      edgeAlpha: 0.16,
      isInterior: true,
    });
  };

  const addWallArt = (px: number, py: number, pz: number, w: number, h: number, rotY: number, canvasHex: number) => {
    const wx = planToWorldX(px);
    const wz = planToWorldZ(pz);
    addBox(staticQuads, wx, py - (h + 0.07) * 0.5, wz, w + 0.07, h + 0.07, 0.03, rotY, 0xcbb087, {
      edgeColor: '#a38963',
      edgeAlpha: 0.24,
      isInterior: true,
    });
    addBox(staticQuads, wx, py - h * 0.5, wz, w, h, 0.038, rotY, canvasHex, {
      isInterior: true,
    });
  };

  const addDresser = (px: number, pz: number, w: number, d: number, rotY: number) => {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const wx = planToWorldX(px);
    const wz = planToWorldZ(pz);
    const at = (lx: number, lz: number): [number, number] => [
      wx + lx * cosR + lz * sinR,
      wz - lx * sinR + lz * cosR,
    ];

    addBox(staticQuads, wx, 0.06, wz, w, 0.76, d, rotY, 0xe0c69e, {
      edgeColor: '#b59a72',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    addBox(staticQuads, wx, 0.82, wz, w + 0.03, 0.035, d + 0.03, rotY, 0xcbb087, {
      edgeColor: '#a38963',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    for (const lx of [-w * 0.42, w * 0.42]) {
      for (const lz of [-d * 0.38, d * 0.38]) {
        const [gx, gz] = at(lx, lz);
        addBox(staticQuads, gx, 0, gz, 0.04, 0.06, 0.04, rotY, 0x3b3d40, { isInterior: true });
      }
    }
    for (let i = 0; i < 3; i++) {
      const dy = 0.2 + i * 0.22;
      const [sx, sz] = at(0, d * 0.5 + 0.006);
      addBox(staticQuads, sx, dy + 0.085, sz, w - 0.08, 0.014, 0.015, rotY, 0xcbb087, { isInterior: true });
      const [hx, hz] = at(0, d * 0.5 + 0.016);
      addBox(staticQuads, hx, dy - 0.01, hz, 0.14, 0.022, 0.025, rotY, 0xb8a382, { isInterior: true });
    }
  };

  const addDeskSet = (px: number, pz: number, w: number, d: number, rotY: number) => {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const wx = planToWorldX(px);
    const wz = planToWorldZ(pz);
    const at = (lx: number, lz: number): [number, number] => [
      wx + lx * cosR + lz * sinR,
      wz - lx * sinR + lz * cosR,
    ];

    addBox(staticQuads, wx, 0.72, wz, w, 0.04, d, rotY, 0xe0c69e, {
      edgeColor: '#b59a72',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    for (const lx of [-w * 0.44, w * 0.44]) {
      for (const lz of [-d * 0.4, d * 0.4]) {
        const [gx, gz] = at(lx, lz);
        addBox(staticQuads, gx, 0, gz, 0.04, 0.72, 0.04, rotY, 0x3b3d40, { isInterior: true });
      }
    }
    // Side drawer pedestal in matte white linen
    const [pdx, pdz] = at(w * 0.32, 0);
    addBox(staticQuads, pdx, 0.3, pdz, 0.32, 0.42, d - 0.06, rotY, 0xf2efe8, {
      edgeColor: '#c2bdb3',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    // Laptop
    const [lbx, lbz] = at(-0.08, -0.02);
    addBox(staticQuads, lbx, 0.76, lbz, 0.32, 0.018, 0.22, rotY, 0xd5d8db, { isInterior: true });
    const [lsx, lsz] = at(-0.08, -0.13);
    addBox(staticQuads, lsx, 0.77, lsz, 0.32, 0.21, 0.016, rotY, 0x3b3d40, {
      edgeColor: '#252729',
      edgeAlpha: 0.35,
      isInterior: true,
    });
    // Desk lamp
    const [dlx, dlz] = at(-w * 0.34, -0.1);
    addCylinder(staticQuads, dlx, 0.76, dlz, 0.05, 0.06, 0.03, 6, 0x3b3d40, { isInterior: true });
    addCylinder(staticQuads, dlx, 0.79, dlz, 0.014, 0.014, 0.3, 6, 0x3b3d40, { isInterior: true });
    const [dshx, dshz] = at(-w * 0.29, -0.06);
    addCylinder(staticQuads, dshx, 1.02, dshz, 0.045, 0.075, 0.1, 6, 0xf9f5ed, {
      emissive: 0.38,
      isInterior: true,
    });
    // White linen desk chair
    const [chx, chz] = at(-0.08, d * 0.5 + 0.32);
    addBox(staticQuads, chx, 0.425, chz, 0.42, 0.05, 0.42, rotY, 0xf5f2ec, {
      edgeColor: '#c9c2b5',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    const [cbx, cbz] = at(-0.08, d * 0.5 + 0.51);
    addBox(staticQuads, cbx, 0.46, cbz, 0.4, 0.38, 0.05, rotY, 0xf5f2ec, {
      edgeColor: '#c9c2b5',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    addCylinder(staticQuads, chx, 0.04, chz, 0.03, 0.03, 0.39, 6, 0xd5d8db, { isInterior: true });
    addCylinder(staticQuads, chx, 0, chz, 0.22, 0.24, 0.04, 6, 0x3b3d40, { isInterior: true });
  };

  const addBookcase = (px: number, pz: number, w: number, d: number, rotY: number) => {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const wx = planToWorldX(px);
    const wz = planToWorldZ(pz);
    const at = (lx: number, lz: number): [number, number] => [
      wx + lx * cosR + lz * sinR,
      wz - lx * sinR + lz * cosR,
    ];
    const bookColors = [0xd8d4cc, 0xc4bcae, 0xeae5dc, 0xb4afa7, 0xf3f0ea];

    const [bx, bz] = at(0, -d * 0.5 + 0.015);
    addBox(staticQuads, bx, 0, bz, w, 1.85, 0.03, rotY, 0xcbb087, { isInterior: true });
    for (const sx of [-w * 0.5 + 0.02, w * 0.5 - 0.02]) {
      const [pxs, pzs] = at(sx, 0);
      addBox(staticQuads, pxs, 0, pzs, 0.04, 1.85, d, rotY, 0xe0c69e, {
        edgeColor: '#b59a72',
        edgeAlpha: 0.22,
        isInterior: true,
      });
    }
    for (let s = 0; s < 5; s++) {
      const sy = 0.042 + s * 0.43;
      addBox(staticQuads, wx, sy, wz, w, 0.035, d, rotY, 0xe0c69e, {
        edgeColor: '#b59a72',
        edgeAlpha: 0.2,
        isInterior: true,
      });
      if (s > 0 && s < 4) {
        for (let b = 0; b < 4; b++) {
          const bh = 0.22 + ((s + b) % 3) * 0.035;
          const [bkx, bkz] = at(-w * 0.3 + b * 0.07 + (s % 2) * 0.18, 0.02);
          addBox(staticQuads, bkx, sy + 0.035, bkz, 0.055, bh, d * 0.65, rotY, bookColors[(s * 3 + b) % bookColors.length], {
            isInterior: true,
          });
        }
      }
    }
  };

  const addTowelRail = (px: number, pz: number, rotY: number) => {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const wx = planToWorldX(px);
    const wz = planToWorldZ(pz);
    const at = (lx: number, lz: number): [number, number] => [
      wx + lx * cosR + lz * sinR,
      wz - lx * sinR + lz * cosR,
    ];
    for (const ux of [-0.23, 0.23]) {
      const [pxu, pzu] = at(ux, 0);
      addCylinder(staticQuads, pxu, 0.72, pzu, 0.018, 0.018, 1.0, 6, 0xd5d8db, { isInterior: true });
    }
    for (let i = 0; i < 4; i++) {
      addBox(staticQuads, wx, 0.84 + i * 0.24, wz, 0.46, 0.024, 0.024, rotY, 0xd5d8db, { isInterior: true });
    }
    const [t1x, t1z] = at(-0.04, 0.025);
    addBox(staticQuads, t1x, 1.23, t1z, 0.32, 0.34, 0.07, rotY, 0xded9cf, {
      edgeColor: '#bbb5a9',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    const [t2x, t2z] = at(0.08, 0.025);
    addBox(staticQuads, t2x, 0.96, t2z, 0.24, 0.24, 0.06, rotY, 0xf6f3ee, {
      edgeColor: '#cbc6bc',
      edgeAlpha: 0.22,
      isInterior: true,
    });
  };

  // ==================== 1. CHAMBRE 2 ====================
  addSubdividedFlat(staticQuads, 0.15, 1.05, 2.45, 3.25, 0.015, 0xede8df, 0xe6e0d6, 1.15, 1.1, true, {
    bias: -0.35,
    isInterior: true,
    edgeColor: '#c9c2b5',
    edgeAlpha: 0.18,
  });
  addBed(0.05, 2.15, 0, 1.45, 2.0);
  addBoxCollider(0.05, 1.35, 2.05, 2.95);
  addWallArt(0.03, 1.48, 2.15, 1.15, 0.68, Math.PI / 2, 0xe6e0d6);

  // Chest of drawers on North-West wall + framed art
  addDresser(0.95, 0.28, 1.2, 0.44, 0);
  addBoxCollider(0.34, 0.05, 1.56, 0.54);
  addWallArt(0.95, 1.45, 0.04, 0.72, 0.55, 0, 0xc8c5be);

  // Study desk along East wall (clear of doorway & bed)
  addDeskSet(3.03, 1.95, 1.2, 0.54, -Math.PI / 2);
  addBoxCollider(2.72, 1.32, 3.3, 2.58);

  // Built-in closet on South wall
  addCloset(0.05, 4.02, 2.15, 4.54, 'N');

  // Woven pine-reed basket & corner plant
  addCylinder(staticQuads, planToWorldX(2.42), 0, planToWorldZ(4.28), 0.19, 0.16, 0.52, 8, 0xd8c19e, {
    edgeColor: '#b39a75',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addPlant(3.0, 0.36, 0.95);

  // ==================== 2. SDB ====================
  addBox(staticQuads, planToWorldX(4.28), 0, planToWorldZ(0.44), 1.64, 0.54, 0.74, 0, 0xf8f6f2, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.28,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(4.28), 0.51, planToWorldZ(0.44), 1.42, 0.04, 0.56, 0, 0xe1e5e8, {
    isInterior: true,
  });
  // Rain shower column + bath mixer + glass bath screen
  addCylinder(staticQuads, planToWorldX(3.58), 0.54, planToWorldZ(0.44), 0.025, 0.025, 0.18, 6, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(3.52), 0.56, planToWorldZ(0.44), 0.018, 0.018, 1.48, 6, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(3.76), 2.01, planToWorldZ(0.44), 0.12, 0.12, 0.025, 8, 0xd5d8db, { isInterior: true });
  addBox(staticQuads, planToWorldX(3.86), 0.52, planToWorldZ(0.8), 0.75, 1.38, 0.022, 0, 0xd6e6ef, {
    alpha: 0.28,
    doubleSided: true,
    edgeColor: '#64748b',
    edgeAlpha: 0.35,
    isInterior: true,
  });
  addBoxCollider(3.42, 0.05, 5.12, 0.85);

  // White linen bath mat
  addBox(staticQuads, planToWorldX(4.32), 0.004, planToWorldZ(1.12), 0.82, 0.016, 0.5, 0, 0xded9cf, {
    edgeColor: '#bbb5a9',
    edgeAlpha: 0.2,
    isInterior: true,
  });

  // Light pine vanity + faucet + soap + mirror + LED light bar
  addBox(staticQuads, planToWorldX(3.64), 0, planToWorldZ(1.65), 0.45, 0.82, 0.78, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addCylinder(staticQuads, planToWorldX(3.68), 0.82, planToWorldZ(1.65), 0.18, 0.14, 0.11, 8, 0xf8f6f2, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(3.52), 0.82, planToWorldZ(1.65), 0.018, 0.018, 0.15, 6, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(3.68), 0.82, planToWorldZ(1.93), 0.032, 0.035, 0.14, 6, 0xded9cf, { isInterior: true });
  addBox(staticQuads, planToWorldX(3.42), 1.07, planToWorldZ(1.65), 0.035, 0.75, 0.68, 0, 0xdde5ea, {
    emissive: 0.25,
    edgeColor: '#94a3b8',
    edgeAlpha: 0.35,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(3.45), 1.85, planToWorldZ(1.65), 0.06, 0.05, 0.52, 0, 0xf9f5ed, {
    emissive: 0.6,
    isInterior: true,
  });
  addBoxCollider(3.38, 1.24, 3.9, 2.06);

  // Heated towel rail on East wall
  addTowelRail(5.12, 1.45, -Math.PI / 2);

  // Tall bathroom linen column (clear of SDB door swing)
  addBox(staticQuads, planToWorldX(4.96), 0, planToWorldZ(2.26), 0.36, 1.92, 0.44, 0, 0xf3f0ea, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.24,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(4.77), 0.94, planToWorldZ(2.2), 0.02, 0.22, 0.02, 0, 0xd5d8db, { isInterior: true });
  addBoxCollider(4.76, 2.02, 5.16, 2.5);

  // Woven laundry hamper
  addCylinder(staticQuads, planToWorldX(3.64), 0, planToWorldZ(2.25), 0.18, 0.15, 0.56, 8, 0xd8c19e, {
    edgeColor: '#b39a75',
    edgeAlpha: 0.22,
    isInterior: true,
  });

  // ==================== 3. WC ====================
  addBox(staticQuads, planToWorldX(3.85), 0.4, planToWorldZ(2.6), 0.38, 0.42, 0.18, 0, 0xf8f6f2, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.28,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(3.85), 0.67, planToWorldZ(2.695), 0.16, 0.09, 0.02, 0, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(3.85), 0, planToWorldZ(2.82), 0.17, 0.14, 0.41, 8, 0xf8f6f2, { isInterior: true });
  addBoxCollider(3.6, 2.5, 4.1, 3.05);

  // Compact corner hand-wash basin (lave-mains) + tap
  addBox(staticQuads, planToWorldX(4.18), 0, planToWorldZ(3.26), 0.24, 0.68, 0.38, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(4.18), 0.675, planToWorldZ(3.26), 0.26, 0.07, 0.4, 0, 0xf8f6f2, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.25,
    isInterior: true,
  });
  addCylinder(staticQuads, planToWorldX(4.24), 0.74, planToWorldZ(3.26), 0.015, 0.015, 0.14, 6, 0xd5d8db, { isInterior: true });
  addBox(staticQuads, planToWorldX(4.24), 0.67, planToWorldZ(2.9), 0.11, 0.1, 0.1, 0, 0xf6f3ee, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(3.5), 0, planToWorldZ(2.68), 0.05, 0.055, 0.36, 6, 0xd5d8db, { isInterior: true });
  addWallArt(3.38, 1.38, 3.05, 0.38, 0.48, Math.PI / 2, 0xdccdb6);

  // ==================== 4. CHAMBRE 3 ====================
  addSubdividedFlat(staticQuads, 5.82, 0.65, 7.98, 2.65, 0.015, 0xede8df, 0xe6e0d6, 1.08, 1.0, true, {
    bias: -0.35,
    isInterior: true,
    edgeColor: '#c9c2b5',
    edgeAlpha: 0.18,
  });
  addBed(8.08, 1.65, Math.PI, 1.4, 1.98);
  addBoxCollider(6.1, 0.9, 8.1, 2.4);
  addWallArt(8.11, 1.48, 1.65, 1.05, 0.64, -Math.PI / 2, 0xdccdb6);

  // Study desk under North window
  addDeskSet(5.96, 0.34, 1.24, 0.52, 0);
  addBoxCollider(5.32, 0.06, 6.62, 0.64);

  // Tall light pine bookcase along West wall
  addBookcase(5.42, 2.52, 0.92, 0.34, Math.PI / 2);
  addBoxCollider(5.22, 2.04, 5.62, 3.0);

  // Built-in closet along South-East wall + plant
  addCloset(6.12, 3.25, 8.08, 3.84, 'N');
  addPlant(7.8, 0.36, 0.9);

  // ==================== 5. CELLIER ====================
  addCylinder(staticQuads, planToWorldX(8.56), 0, planToWorldZ(3.44), 0.26, 0.26, 1.68, 8, 0xf5f5f4, {
    edgeColor: '#94a3b8',
    edgeAlpha: 0.25,
    isInterior: true,
  });
  addBoxCollider(8.25, 3.15, 8.88, 3.75);
  addBox(staticQuads, planToWorldX(9.92), 0, planToWorldZ(3.56), 0.6, 0.85, 0.6, 0, 0xfafafa, {
    edgeColor: '#94a3b8',
    edgeAlpha: 0.32,
    isInterior: true,
  });
  addBoxCollider(9.6, 3.24, 10.25, 3.88);

  // ==================== 6. CUISINE ÉQUIPÉE (RAW CONCRETE · LIGHT PINE · WHITE LINEN) ====================
  // Raw concrete backsplash on North & West walls
  addBox(staticQuads, planToWorldX(9.725), 0.89, planToWorldZ(0.03), 3.05, 0.62, 0.03, 0, 0xb9b6ae, {
    edgeColor: '#9c9991',
    edgeAlpha: 0.22,
    isInterior: true,
  }, 4);
  addBox(staticQuads, planToWorldX(8.2), 0.89, planToWorldZ(1.52), 0.03, 0.62, 1.7, 0, 0xb9b6ae, {
    edgeColor: '#9c9991',
    edgeAlpha: 0.22,
    isInterior: true,
  });

  // North lower white linen cabinets + honed raw concrete countertop + light pine upper cabinets
  addBox(staticQuads, planToWorldX(9.725), 0, planToWorldZ(0.36), 3.05, 0.86, 0.64, 0, 0xf2efe8, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.22,
    isInterior: true,
  }, 3);
  addBox(staticQuads, planToWorldX(9.725), 0.86, planToWorldZ(0.36), 3.08, 0.055, 0.67, 0, 0xa8a59e, {
    edgeColor: '#8a8780',
    edgeAlpha: 0.24,
    isInterior: true,
  }, 2);
  for (const hx of [8.55, 9.1, 9.95, 10.65, 11.05]) {
    addBox(staticQuads, planToWorldX(hx), 0.75, planToWorldZ(0.69), 0.24, 0.022, 0.022, 0, 0x3b3d40, { isInterior: true });
  }
  addBox(staticQuads, planToWorldX(8.75), 1.48, planToWorldZ(0.2), 1.06, 0.72, 0.34, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(10.98), 1.48, planToWorldZ(0.2), 0.54, 0.72, 0.34, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });

  // Double sink, faucet, espresso machine & toaster
  addBox(staticQuads, planToWorldX(9.98), 0.915, planToWorldZ(0.36), 0.84, 0.02, 0.44, 0, 0xd5d8db, { isInterior: true });
  addBox(staticQuads, planToWorldX(9.98), 0.92, planToWorldZ(0.16), 0.04, 0.25, 0.04, 0, 0xe2e8f0, { isInterior: true });
  addBox(staticQuads, planToWorldX(9.05), 0.91, planToWorldZ(0.32), 0.26, 0.32, 0.28, 0, 0x3b3d40, {
    edgeColor: '#252729',
    edgeAlpha: 0.3,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(10.85), 0.91, planToWorldZ(0.34), 0.24, 0.18, 0.16, 0, 0xd5d8db, {
    edgeColor: '#94a3b8',
    edgeAlpha: 0.25,
    isInterior: true,
  });
  addBoxCollider(8.2, 0.04, 11.26, 0.7);

  // West white linen base run + raw concrete top + light pine upper cabinets + tall fridge
  addBox(staticQuads, planToWorldX(8.52), 0, planToWorldZ(1.52), 0.64, 0.86, 1.65, 0, 0xf2efe8, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(8.52), 0.86, planToWorldZ(1.52), 0.67, 0.055, 1.68, 0, 0xa8a59e, {
    edgeColor: '#8a8780',
    edgeAlpha: 0.24,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(8.52), 0.92, planToWorldZ(1.52), 0.5, 0.02, 0.68, 0, 0x323438, { isInterior: true });
  // Built-in oven door & chrome handle
  addBox(staticQuads, planToWorldX(8.85), 0.18, planToWorldZ(1.52), 0.032, 0.56, 0.58, 0, 0x383a3e, {
    edgeColor: '#252729',
    edgeAlpha: 0.3,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(8.88), 0.67, planToWorldZ(1.52), 0.03, 0.024, 0.44, 0, 0xd5d8db, { isInterior: true });
  // Stainless steel range hood & duct
  addBox(staticQuads, planToWorldX(8.48), 1.55, planToWorldZ(1.52), 0.52, 0.14, 0.66, 0, 0xd2d5d8, {
    edgeColor: '#8b9096',
    edgeAlpha: 0.26,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(8.35), 1.69, planToWorldZ(1.52), 0.28, 0.84, 0.28, 0, 0xd2d5d8, {
    edgeColor: '#8b9096',
    edgeAlpha: 0.24,
    isInterior: true,
  });
  // West upper cabinets in light pine flanking hood
  addBox(staticQuads, planToWorldX(8.36), 1.48, planToWorldZ(0.88), 0.34, 0.72, 0.54, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(8.36), 1.48, planToWorldZ(2.12), 0.34, 0.72, 0.44, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  // Fridge + seam + handle
  addBox(staticQuads, planToWorldX(8.52), 0, planToWorldZ(2.62), 0.64, 2.08, 0.62, 0, 0xd0d3d6, {
    edgeColor: '#8b9096',
    edgeAlpha: 0.25,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(8.845), 0.85, planToWorldZ(2.62), 0.02, 0.022, 0.58, 0, 0x3b3d40, { isInterior: true });
  addBox(staticQuads, planToWorldX(8.87), 1.04, planToWorldZ(2.38), 0.03, 0.56, 0.026, 0, 0x3b3d40, { isInterior: true });
  addBoxCollider(8.2, 0.68, 8.86, 2.92);

  // Raw concrete kitchen island with light pine overhang + 2 bar stools + white linen pendants
  const islX = planToWorldX(10.42);
  const islZ = planToWorldZ(1.92);
  addBox(staticQuads, islX, 0, islZ - 0.08, 1.36, 0.86, 0.52, 0, 0xaaa79f, {
    edgeColor: '#88857e',
    edgeAlpha: 0.24,
    isInterior: true,
  }, 2);
  addBox(staticQuads, islX, 0.86, islZ, 1.44, 0.055, 0.72, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.25,
    isInterior: true,
  });
  addCylinder(staticQuads, islX, 0.915, islZ - 0.05, 0.16, 0.1, 0.08, 8, 0xf8f6f2, { isInterior: true });
  addBoxCollider(9.7, 1.56, 11.14, 2.28);

  for (const sx of [10.08, 10.76]) {
    const stx = planToWorldX(sx);
    const stz = planToWorldZ(2.34);
    addCylinder(staticQuads, stx, 0.615, stz, 0.18, 0.18, 0.05, 8, 0xe0c69e, {
      edgeColor: '#b59a72',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    addCylinder(staticQuads, stx, 0.03, stz, 0.025, 0.025, 0.59, 6, 0x3b3d40, { isInterior: true });
    addCylinder(staticQuads, stx, 0, stz, 0.17, 0.18, 0.03, 6, 0x3b3d40, { isInterior: true });

    // Hanging white linen pendant lamp above island
    addBox(staticQuads, stx, WALL_HEIGHT - 0.75, islZ, 0.02, 0.75, 0.02, 0, 0x3b3d40, { isInterior: true });
    addCylinder(staticQuads, stx, WALL_HEIGHT - 0.86, islZ, 0.06, 0.14, 0.16, 8, 0xf9f5ed, {
      emissive: 0.55,
      isInterior: true,
    });
  }

  // Light pine dining table & 6 white linen chairs
  const dtX = planToWorldX(12.55);
  const dtZ = planToWorldZ(2.1);
  addBox(staticQuads, dtX, 0.72, dtZ, 0.98, 0.06, 1.85, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.24,
    isInterior: true,
  });
  for (const [lx, lz] of [
    [-0.4, -0.82],
    [0.4, -0.82],
    [-0.4, 0.82],
    [0.4, 0.82],
  ]) {
    addBox(staticQuads, dtX + lx, 0, dtZ + lz, 0.05, 0.72, 0.05, 0, 0x3b3d40, { isInterior: true });
  }
  const addChair = (ox: number, oz: number, rot: number) => {
    const cx = dtX + ox;
    const cz = dtZ + oz;
    addBox(staticQuads, cx, 0.42, cz, 0.42, 0.06, 0.42, rot, 0xf5f2ec, {
      edgeColor: '#c9c2b5',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    const bx = cx - Math.sin(rot) * 0.19;
    const bz = cz - Math.cos(rot) * 0.19;
    addBox(staticQuads, bx, 0.46, bz, 0.42, 0.38, 0.05, rot, 0xf5f2ec, {
      edgeColor: '#c9c2b5',
      edgeAlpha: 0.22,
      isInterior: true,
    });
    addBox(staticQuads, cx, 0, cz, 0.32, 0.42, 0.32, rot, 0x3b3d40, { isInterior: true });
  };
  addChair(-0.62, -0.45, Math.PI / 2);
  addChair(-0.62, 0.45, Math.PI / 2);
  addChair(0.62, -0.45, -Math.PI / 2);
  addChair(0.62, 0.45, -Math.PI / 2);
  addChair(0, -1.12, 0);
  addChair(0, 1.12, Math.PI);
  addBoxCollider(11.95, 1.1, 13.15, 3.1);

  // Salon white linen rug, white linen sofa, light pine coffee table & TV stand
  addSubdividedFlat(staticQuads, 10.3, 3.95, 12.7, 6.75, 0.015, 0xede8df, 0xe6e0d6, 1.2, 1.4, true, {
    bias: -0.35,
    isInterior: true,
    edgeColor: '#c9c2b5',
    edgeAlpha: 0.18,
  });

  // 3-seater white linen Sofa
  const sfX = planToWorldX(12.15);
  const sfZ = planToWorldZ(5.35);
  addBox(staticQuads, sfX, 0.06, sfZ, 0.86, 0.26, 2.02, 0, 0xf5f2ec, {
    edgeColor: '#cbc4b7',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(staticQuads, sfX + 0.34, 0.26, sfZ, 0.18, 0.56, 2.02, 0, 0xf2eee7, {
    edgeColor: '#cbc4b7',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  for (const az of [-0.93, 0.93]) {
    addBox(staticQuads, sfX, 0.12, sfZ + az, 0.86, 0.44, 0.16, 0, 0xf2eee7, {
      edgeColor: '#cbc4b7',
      edgeAlpha: 0.2,
      isInterior: true,
    });
  }
  addBox(staticQuads, sfX + 0.15, 0.34, sfZ - 0.56, 0.16, 0.3, 0.34, 0, 0xe5dfd4, {
    edgeColor: '#c4bdb0',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBoxCollider(11.72, 4.35, 12.58, 6.35);

  // Light pine coffee table
  addBox(staticQuads, planToWorldX(11.15), 0, planToWorldZ(5.35), 0.62, 0.34, 1.05, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });

  // Light pine TV console + TV
  addBox(staticQuads, planToWorldX(10.28), 0, planToWorldZ(5.5), 0.38, 0.45, 1.38, 0, 0xcbb087, {
    edgeColor: '#a38963',
    edgeAlpha: 0.24,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(10.16), 0.6, planToWorldZ(5.5), 0.05, 0.72, 1.24, 0, 0x3b3d40, {
    edgeColor: '#252729',
    edgeAlpha: 0.32,
    isInterior: true,
  });
  addBoxCollider(10.05, 4.78, 10.48, 6.22);

  // Wood-burning stove (CF)
  const stX = planToWorldX(13.75);
  const stZ = planToWorldZ(4.45);
  addCylinder(staticQuads, stX, 0, stZ, 0.45, 0.45, 0.03, 10, 0x3b3d40, { isInterior: true });
  addCylinder(staticQuads, stX, 0.03, stZ, 0.24, 0.26, 0.96, 8, 0x3f4246, {
    edgeColor: '#252729',
    edgeAlpha: 0.28,
    isInterior: true,
  });
  addBox(staticQuads, stX - 0.23, 0.4, stZ, 0.05, 0.32, 0.22, 0, 0xff8a2b, {
    emissive: 0.85,
    unlit: true,
    isInterior: true,
  });
  addCylinder(staticQuads, stX, 0.99, stZ, 0.08, 0.08, WALL_HEIGHT - 0.99, 6, 0x3f4246, { isInterior: true });
  addBoxCollider(13.42, 4.12, 14.08, 4.78);

  // Entrée closet + doormat
  addCloset(7.2, 5.12, 8.12, 6.68, 'E');
  addBox(staticQuads, planToWorldX(9.15), 0, planToWorldZ(6.5), 0.8, 0.02, 0.5, 0, 0xd8c19e, { isInterior: true });

  // ==================== 10. CHAMBRE 1 (SUITE) + SALLE D'EAU ====================
  addSubdividedFlat(staticQuads, 4.68, 7.25, 7.02, 9.65, 0.015, 0xede8df, 0xe6e0d6, 1.17, 1.2, true, {
    bias: -0.35,
    isInterior: true,
    edgeColor: '#c9c2b5',
    edgeAlpha: 0.18,
  });
  addBed(7.05, 8.45, Math.PI, 1.6, 2.02);
  addBoxCollider(5.0, 7.6, 7.08, 9.3);
  addWallArt(7.07, 1.5, 8.45, 1.28, 0.7, -Math.PI / 2, 0xe6e0d6);

  // White linen upholstered bench on light pine base
  addBox(staticQuads, planToWorldX(4.74), 0, planToWorldZ(8.45), 0.32, 0.34, 1.18, 0, 0xcbb087, {
    edgeColor: '#a38963',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(4.74), 0.33, planToWorldZ(8.45), 0.4, 0.14, 1.28, 0, 0xede8df, {
    edgeColor: '#cbc4b7',
    edgeAlpha: 0.22,
    isInterior: true,
  });

  // Light pine chest of drawers + wall-mounted TV on West wall
  addDresser(3.62, 7.82, 1.25, 0.44, Math.PI / 2);
  addBoxCollider(3.38, 7.18, 3.88, 8.46);
  addBox(staticQuads, planToWorldX(3.38), 1.1, planToWorldZ(7.82), 0.05, 0.56, 0.96, 0, 0x3b3d40, {
    edgeColor: '#252729',
    edgeAlpha: 0.32,
    isInterior: true,
  });

  // White linen reading armchair near SE corner
  const acRot = -Math.PI * 0.75;
  const acX = planToWorldX(6.58);
  const acZ = planToWorldZ(9.8);
  addBox(staticQuads, acX, 0.16, acZ, 0.62, 0.24, 0.62, acRot, 0xf2eee7, {
    edgeColor: '#cbc4b7',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addBox(
    staticQuads,
    acX - Math.sin(acRot) * 0.24,
    0.3,
    acZ - Math.cos(acRot) * 0.24,
    0.62,
    0.44,
    0.14,
    acRot,
    0xf2eee7,
    { edgeColor: '#cbc4b7', edgeAlpha: 0.22, isInterior: true }
  );

  // Standing floor lamp & potted plant in Chambre 1
  addCylinder(staticQuads, planToWorldX(6.82), 0, planToWorldZ(6.95), 0.02, 0.025, 1.48, 6, 0x3b3d40, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(6.82), 1.42, planToWorldZ(6.95), 0.14, 0.18, 0.24, 8, 0xf9f5ed, {
    emissive: 0.45,
    isInterior: true,
  });
  addPlant(3.65, 9.95, 1.0);

  // Dressing Closet
  addCloset(6.24, 5.1, 7.1, 6.5, 'W');

  // Walk-in shower with chrome rain column + soap bottle + glass screen
  addBox(staticQuads, planToWorldX(4.68), 0, planToWorldZ(5.54), 0.84, 0.05, 0.86, 0, 0xf8f6f2, {
    edgeColor: '#c2bdb3',
    edgeAlpha: 0.28,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(5.1), 0.05, planToWorldZ(5.54), 0.025, 1.95, 0.85, 0, 0xd6e6ef, {
    alpha: 0.28,
    doubleSided: true,
    edgeColor: '#64748b',
    edgeAlpha: 0.35,
    isInterior: true,
  });
  addCylinder(staticQuads, planToWorldX(4.68), 0.15, planToWorldZ(5.16), 0.018, 0.018, 2.0, 6, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(4.68), 2.14, planToWorldZ(5.32), 0.11, 0.11, 0.025, 8, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(4.32), 1.04, planToWorldZ(5.22), 0.032, 0.032, 0.15, 6, 0xded9cf, { isInterior: true });

  // Bath mat outside ensuite shower
  addBox(staticQuads, planToWorldX(4.7), 0.004, planToWorldZ(6.2), 0.7, 0.016, 0.42, 0, 0xded9cf, {
    edgeColor: '#bbb5a9',
    edgeAlpha: 0.2,
    isInterior: true,
  });

  // Light pine ensuite vanity + faucet + soap + mirror + LED light bar
  addBox(staticQuads, planToWorldX(5.66), 0, planToWorldZ(5.34), 0.88, 0.82, 0.45, 0, 0xe0c69e, {
    edgeColor: '#b59a72',
    edgeAlpha: 0.22,
    isInterior: true,
  });
  addCylinder(staticQuads, planToWorldX(5.66), 0.82, planToWorldZ(5.34), 0.18, 0.14, 0.11, 8, 0xf8f6f2, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(5.66), 0.82, planToWorldZ(5.18), 0.018, 0.018, 0.15, 6, 0xd5d8db, { isInterior: true });
  addCylinder(staticQuads, planToWorldX(5.96), 0.82, planToWorldZ(5.28), 0.03, 0.032, 0.14, 6, 0xf6f3ee, { isInterior: true });
  addBox(staticQuads, planToWorldX(5.66), 1.05, planToWorldZ(5.12), 0.76, 0.72, 0.03, 0, 0xdde5ea, {
    emissive: 0.25,
    edgeColor: '#94a3b8',
    edgeAlpha: 0.35,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(5.66), 1.85, planToWorldZ(5.14), 0.56, 0.05, 0.06, 0, 0xf9f5ed, {
    emissive: 0.6,
    isInterior: true,
  });
  addBoxCollider(5.18, 5.08, 6.14, 5.6);

  // Heated towel rail in Salle d'eau
  addTowelRail(6.14, 5.95, -Math.PI / 2);

  // Garage items
  addBox(staticQuads, planToWorldX(1.68), 0, planToWorldZ(6.55), 0.72, 0.02, 1.15, 0, 0x3b3d40, { isInterior: true });
  addBox(staticQuads, planToWorldX(0.12), 0.35, planToWorldZ(9.45), 0.22, 1.55, 0.56, 0, 0xf5f5f4, {
    edgeColor: '#b5b2ab',
    edgeAlpha: 0.25,
    isInterior: true,
  });
  addBox(staticQuads, planToWorldX(0.24), 0, planToWorldZ(6.2), 0.45, 1.8, 1.65, 0, 0x45484c, {
    edgeColor: '#2d2f33',
    edgeAlpha: 0.3,
    isInterior: true,
  });
  addBoxCollider(0.0, 5.35, 0.48, 7.05);

  // South terrace outdoor lounge (light pine frames + white linen cushions + concrete-base table)
  for (const lx of [11.6, 12.85]) {
    addBox(staticQuads, planToWorldX(lx), 0.04, planToWorldZ(8.6), 0.78, 0.14, 0.8, 0, 0xe0c69e, {
      edgeColor: '#b59a72',
      edgeAlpha: 0.24,
    });
    addBox(staticQuads, planToWorldX(lx), 0.18, planToWorldZ(8.6), 0.72, 0.16, 0.72, 0, 0xf5f2ec, {
      edgeColor: '#cbc4b7',
      edgeAlpha: 0.22,
    });
    addBox(staticQuads, planToWorldX(lx), 0.34, planToWorldZ(8.92), 0.72, 0.42, 0.14, 0, 0xf2eee7, {
      edgeColor: '#cbc4b7',
      edgeAlpha: 0.22,
    });
  }
  addCylinder(staticQuads, planToWorldX(12.22), 0, planToWorldZ(8.6), 0.2, 0.24, 0.38, 8, 0xaaa79f);
  addCylinder(staticQuads, planToWorldX(12.22), 0.375, planToWorldZ(8.6), 0.36, 0.36, 0.05, 8, 0xe0c69e);

  // PAC heat pump outdoor unit
  addBox(staticQuads, planToWorldX(-0.48), 0.15, planToWorldZ(2.7), 0.36, 0.72, 0.92, 0, 0xece9e2, {
    edgeColor: '#a8a29e',
    edgeAlpha: 0.25,
  });

  // Low garden hedge (soft muted olive-sage)
  addBox(staticQuads, planToWorldX(12.2), -0.05, planToWorldZ(10.75), 4.2, 0.65, 0.55, 0, 0x6b7f60, {
    edgeColor: '#526349',
    edgeAlpha: 0.18,
  });

  // 5 Trees around the yard
  const treeCoords: Array<[number, number, number]> = [
    [-3.6, -2.2, 1.1],
    [17.0, -1.8, 1.0],
    [17.2, 9.6, 1.15],
    [-3.8, 12.8, 0.95],
    [6.9, 14.5, 0.9],
  ];
  for (const [tx, tz, sc] of treeCoords) {
    const wx = planToWorldX(tx);
    const wz = planToWorldZ(tz);
    addCylinder(staticQuads, wx, -0.08, wz, 0.11 * sc, 0.18 * sc, 1.5 * sc, 6, 0x857564);
    addBox(staticQuads, wx, 1.25 * sc, wz, 1.4 * sc, 1.25 * sc, 1.4 * sc, 0.4, 0x6f8464, {
      edgeColor: '#56684d',
      edgeAlpha: 0.18,
    });
    addBox(staticQuads, wx + 0.35 * sc, 1.55 * sc, wz + 0.2 * sc, 0.95 * sc, 0.95 * sc, 0.95 * sc, -0.3, 0x7d9270, {
      edgeColor: '#56684d',
      edgeAlpha: 0.14,
    });
  }

  // ==================== 8. CEILING SLABS (Walk Mode only) ====================
  addSubdividedFlat(ceilingQuads, -0.15, -0.15, 14.35, 6.9, WALL_HEIGHT, 0xf6f4ef, 0xf0ede7, 2.2, 2.2, false, {
    isCeiling: true,
    isInterior: true,
    edgeColor: '#ddd9d1',
    edgeAlpha: 0.14,
  });
  addSubdividedFlat(ceilingQuads, -0.15, 6.9, 7.25, 10.5, WALL_HEIGHT, 0xf6f4ef, 0xf0ede7, 2.2, 2.2, false, {
    isCeiling: true,
    isInterior: true,
    edgeColor: '#ddd9d1',
    edgeAlpha: 0.14,
  });

  // Recessed ceiling lamp discs
  const lightPlanCoords: Array<[number, number]> = [
    [12.0, 2.2],
    [12.0, 5.2],
    [9.1, 5.5],
    [5.6, 4.45],
    [5.4, 8.4],
    [1.7, 2.2],
    [6.7, 2.0],
    [4.2, 1.4],
    [1.7, 7.2],
  ];
  const lampPositions: Vec3[] = lightPlanCoords.map(([lx, lz]) => {
    const wx = planToWorldX(lx);
    const wz = planToWorldZ(lz);
    addCylinder(ceilingQuads, wx, WALL_HEIGHT - 0.03, wz, 0.1, 0.1, 0.025, 6, 0xf9f5ed, {
      emissive: 0.72,
      unlit: true,
      isCeiling: true,
    });
    return { x: wx, y: WALL_HEIGHT - 0.2, z: wz };
  });

  // ==================== 9. L-SHAPED PITCHED ROOF (Toggleable in Maquette Mode) ====================
  const ridgeZ1 = planToWorldZ(3.38);
  const nZ = planToWorldZ(-0.45);
  const sZ = planToWorldZ(7.22);
  const wX1 = planToWorldX(-0.55);
  const eX1 = planToWorldX(14.75);
  const peakY1 = WALL_HEIGHT + 1.65;

  // Main North Wing Slopes
  roofQuads.push(
    makeQuad(
      { x: wX1, y: WALL_HEIGHT + 0.04, z: nZ },
      { x: eX1, y: WALL_HEIGHT + 0.04, z: nZ },
      { x: eX1, y: peakY1, z: ridgeZ1 },
      { x: wX1, y: peakY1, z: ridgeZ1 },
      0x52565a,
      { doubleSided: true, edgeColor: '#3d4044', edgeAlpha: 0.3, isRoof: true }
    ),
    makeQuad(
      { x: eX1, y: WALL_HEIGHT + 0.04, z: sZ },
      { x: wX1, y: WALL_HEIGHT + 0.04, z: sZ },
      { x: wX1, y: peakY1, z: ridgeZ1 },
      { x: eX1, y: peakY1, z: ridgeZ1 },
      0x5d6166,
      { doubleSided: true, edgeColor: '#3d4044', edgeAlpha: 0.3, isRoof: true }
    )
  );
  // Gable ends for main wing
  roofQuads.push(
    makeQuad(
      { x: wX1 + 0.25, y: WALL_HEIGHT, z: nZ + 0.2 },
      { x: wX1 + 0.25, y: WALL_HEIGHT, z: sZ - 0.2 },
      { x: wX1 + 0.25, y: peakY1 - 0.05, z: ridgeZ1 },
      { x: wX1 + 0.25, y: peakY1 - 0.05, z: ridgeZ1 },
      0xefece6,
      { doubleSided: true, edgeColor: '#9c9991', edgeAlpha: 0.22, isRoof: true }
    ),
    makeQuad(
      { x: eX1 - 0.25, y: WALL_HEIGHT, z: sZ - 0.2 },
      { x: eX1 - 0.25, y: WALL_HEIGHT, z: nZ + 0.2 },
      { x: eX1 - 0.25, y: peakY1 - 0.05, z: ridgeZ1 },
      { x: eX1 - 0.25, y: peakY1 - 0.05, z: ridgeZ1 },
      0xefece6,
      { doubleSided: true, edgeColor: '#9c9991', edgeAlpha: 0.22, isRoof: true }
    )
  );

  // South L-wing roof over Garage + Chambre 1
  const ridgeX2 = planToWorldX(3.55);
  const wX2 = planToWorldX(-0.55);
  const eX2 = planToWorldX(7.65);
  const nZ2 = planToWorldZ(3.38);
  const sZ2 = planToWorldZ(10.85);
  const peakY2 = WALL_HEIGHT + 1.55;

  roofQuads.push(
    makeQuad(
      { x: wX2, y: WALL_HEIGHT + 0.04, z: sZ2 },
      { x: wX2, y: WALL_HEIGHT + 0.04, z: nZ2 },
      { x: ridgeX2, y: peakY2, z: nZ2 },
      { x: ridgeX2, y: peakY2, z: sZ2 },
      0x52565a,
      { doubleSided: true, edgeColor: '#3d4044', edgeAlpha: 0.3, isRoof: true }
    ),
    makeQuad(
      { x: eX2, y: WALL_HEIGHT + 0.04, z: nZ2 },
      { x: eX2, y: WALL_HEIGHT + 0.04, z: sZ2 },
      { x: ridgeX2, y: peakY2, z: sZ2 },
      { x: ridgeX2, y: peakY2, z: nZ2 },
      0x5d6166,
      { doubleSided: true, edgeColor: '#3d4044', edgeAlpha: 0.3, isRoof: true }
    ),
    // South gable triangle
    makeQuad(
      { x: wX2 + 0.2, y: WALL_HEIGHT, z: sZ2 - 0.2 },
      { x: eX2 - 0.2, y: WALL_HEIGHT, z: sZ2 - 0.2 },
      { x: ridgeX2, y: peakY2 - 0.05, z: sZ2 - 0.2 },
      { x: ridgeX2, y: peakY2 - 0.05, z: sZ2 - 0.2 },
      0xefece6,
      { doubleSided: true, edgeColor: '#9c9991', edgeAlpha: 0.22, isRoof: true }
    )
  );

  // Chimney stack
  addBox(roofQuads, planToWorldX(13.75), WALL_HEIGHT + 0.4, planToWorldZ(4.45), 0.46, 1.85, 0.46, 0, 0x3b3d40, {
    edgeColor: '#252729',
    edgeAlpha: 0.35,
    isRoof: true,
  });

  return {
    staticQuads,
    ceilingQuads,
    roofQuads,
    colliders,
    lampPositions,
  };
}
