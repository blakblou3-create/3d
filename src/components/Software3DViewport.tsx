import React, { useEffect, useRef } from 'react';
import {
  detectRoomAt,
  DOORS,
  planToWorldX,
  planToWorldZ,
  RoomId,
  ROOMS,
  worldToPlanX,
  worldToPlanZ,
} from '../data/floorplan';
import {
  buildDoorQuads,
  buildSoftwareScene,
  ColliderBox2D,
  Quad3D,
  SoftDoorState,
  Vec3,
} from '../three/software3dScene';
import type {
  HouseViewportActions,
  LightingPreset,
  RenderStyle,
  ViewMode,
  VisitorPose,
  WalkInputState,
} from './HouseViewport';

interface Software3DViewportProps {
  viewMode: ViewMode;
  showRoof: boolean;
  lighting: LightingPreset;
  renderStyle: RenderStyle;
  walkInputRef: React.MutableRefObject<WalkInputState>;
  actionsRef: React.MutableRefObject<HouseViewportActions | null>;
  onPoseUpdate: (pose: VisitorPose) => void;
  onDoorHover: (label: string | null) => void;
  onRoomClickEnter: (roomId: RoomId) => void;
  onViewModeChange: (mode: ViewMode) => void;
}

interface ProjectedPoly {
  pts: Array<[number, number]>;
  depth: number;
  fill: string;
  stroke?: string;
  alpha: number;
  doorId?: string;
  roomId?: string;
  isFloor?: boolean;
  floorWorldX?: number;
  floorWorldZ?: number;
}

const EYE_HEIGHT = 1.62;
const PLAYER_RADIUS = 0.22;
const NEAR_CLIP = 0.1;

function resolveCollisions(
  wx: number,
  wz: number,
  colliders: ColliderBox2D[],
  doors: Map<string, SoftDoorState>
): [number, number] {
  let x = wx;
  let z = wz;
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      if (c.doorId) {
        const dc = doors.get(c.doorId);
        if (dc && dc.isOpen) continue;
      }
      const closestX = Math.max(c.minX, Math.min(x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(x - c.minX);
          const penRight = Math.abs(c.maxX - x);
          const penTop = Math.abs(z - c.minZ);
          const penBot = Math.abs(c.maxZ - z);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) x = c.minX - PLAYER_RADIUS;
          else if (minPen === penRight) x = c.maxX + PLAYER_RADIUS;
          else if (minPen === penTop) z = c.minZ - PLAYER_RADIUS;
          else z = c.maxZ + PLAYER_RADIUS;
        }
      }
    }
  }
  return [x, z];
}

/** Sutherland-Hodgman polygon clip against camera near plane z >= NEAR_CLIP */
function clipPolygonNear(poly: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  const n = poly.length;
  if (n === 0) return out;
  for (let i = 0; i < n; i++) {
    const cur = poly[i];
    const next = poly[(i + 1) % n];
    const curIn = cur.z >= NEAR_CLIP;
    const nextIn = next.z >= NEAR_CLIP;
    if (curIn && nextIn) {
      out.push(next);
    } else if (curIn && !nextIn) {
      const t = (NEAR_CLIP - cur.z) / (next.z - cur.z);
      out.push({
        x: cur.x + t * (next.x - cur.x),
        y: cur.y + t * (next.y - cur.y),
        z: NEAR_CLIP,
      });
    } else if (!curIn && nextIn) {
      const t = (NEAR_CLIP - cur.z) / (next.z - cur.z);
      out.push({
        x: cur.x + t * (next.x - cur.x),
        y: cur.y + t * (next.y - cur.y),
        z: NEAR_CLIP,
      });
      out.push(next);
    }
  }
  return out;
}

function pointInPoly(px: number, py: number, pts: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function normalizeVec(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export const Software3DViewport: React.FC<Software3DViewportProps> = ({
  viewMode,
  showRoof,
  lighting,
  renderStyle,
  walkInputRef,
  actionsRef,
  onPoseUpdate,
  onDoorHover,
  onRoomClickEnter,
  onViewModeChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const viewModeRef = useRef(viewMode);
  const showRoofRef = useRef(showRoof);
  const lightingRef = useRef(lighting);
  const renderStyleRef = useRef(renderStyle);
  const onPoseUpdateRef = useRef(onPoseUpdate);
  const onDoorHoverRef = useRef(onDoorHover);
  const onRoomClickEnterRef = useRef(onRoomClickEnter);
  const onViewModeChangeRef = useRef(onViewModeChange);

  viewModeRef.current = viewMode;
  showRoofRef.current = showRoof;
  lightingRef.current = lighting;
  renderStyleRef.current = renderStyle;
  onPoseUpdateRef.current = onPoseUpdate;
  onDoorHoverRef.current = onDoorHover;
  onRoomClickEnterRef.current = onRoomClickEnter;
  onViewModeChangeRef.current = onViewModeChange;

  const kickRef = useRef<((modeChanged: boolean) => void) | null>(null);
  const prevModeRef = useRef<ViewMode>(viewMode);

  useEffect(() => {
    const modeChanged = prevModeRef.current !== viewMode;
    prevModeRef.current = viewMode;
    kickRef.current?.(modeChanged);
  }, [viewMode, showRoof, lighting, renderStyle]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const scene = buildSoftwareScene();

    const doors = new Map<string, SoftDoorState>();
    for (const d of DOORS) {
      const ang = d.defaultOpen ? d.closedAngle + d.openDelta : d.closedAngle;
      doors.set(d.id, {
        def: d,
        isOpen: d.defaultOpen,
        currentAngle: ang,
        targetAngle: ang,
      });
    }

    // Walk / Orbit camera states (identical coordinates to Three.js scene)
    const walkState = {
      x: planToWorldX(9.0),
      z: planToWorldZ(6.15),
      yaw: -0.68, // looking diagonally into Séjour / Cuisine
      pitch: -0.05,
      targetX: null as number | null,
      targetZ: null as number | null,
      camTransition: false,
      goalX: 0,
      goalZ: 0,
      goalYaw: 0,
      goalPitch: 0,
    };

    const orbitState = {
      azimuth: 0.66, // 3/4 South-East exterior angle facing patio & entrance
      polar: 0.72, // tilted downward
      distance: 19.5,
      targetX: 0,
      targetY: 0.5,
      targetZ: 0,
      transition: false,
      goalAzimuth: 0.66,
      goalPolar: 0.72,
      goalDistance: 19.5,
    };

    let width = canvas.parentElement?.clientWidth || window.innerWidth;
    let height = canvas.parentElement?.clientHeight || window.innerHeight;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scheduleRender();
    };

    const keys: Record<string, boolean> = {};
    let frameId = 0;
    let dirty = true;
    let lastTime = performance.now();
    let lastPoseEmit = 0;
    let renderedHitPolys: ProjectedPoly[] = [];
    let lastCamPos: Vec3 = { x: 0, y: 5, z: 15 };
    let lastCamBasis = {
      rx: 1,
      ry: 0,
      rz: 0,
      ux: 0,
      uy: 1,
      uz: 0,
      fx: 0,
      fy: 0,
      fz: -1,
      focal: 500,
    };

    const emitPose = (force = false) => {
      const now = performance.now();
      if (!force && now - lastPoseEmit < 90) return;
      lastPoseEmit = now;
      const px = worldToPlanX(walkState.x);
      const pz = worldToPlanZ(walkState.z);
      const room = detectRoomAt(px, pz);
      onPoseUpdateRef.current({
        planX: px,
        planZ: pz,
        yaw: walkState.yaw,
        room,
      });
    };

    const getLightingConfig = (preset: LightingPreset) => {
      if (preset === 'morning') {
        return {
          skyTop: '#cad6e0',
          skyHorizon: '#eceee9',
          fogRgb: [236, 238, 233] as [number, number, number],
          sunDir: normalizeVec({ x: 0.72, y: 0.52, z: 0.46 }),
          sunRgb: [1.0, 0.96, 0.9],
          sunIntensity: 0.34,
          hemiSkyRgb: [0.95, 0.96, 0.98],
          hemiGroundRgb: [0.78, 0.75, 0.7],
          ambient: 0.66,
          lampBoost: 0.05,
          fogNear: 20,
          fogFar: 52,
        };
      }
      if (preset === 'evening') {
        return {
          skyTop: '#1d2432',
          skyHorizon: '#353e50',
          fogRgb: [53, 62, 80] as [number, number, number],
          sunDir: normalizeVec({ x: -0.75, y: 0.35, z: 0.55 }),
          sunRgb: [1.0, 0.72, 0.52],
          sunIntensity: 0.24,
          hemiSkyRgb: [0.42, 0.5, 0.68],
          hemiGroundRgb: [0.3, 0.26, 0.23],
          ambient: 0.38,
          lampBoost: 0.58,
          fogNear: 18,
          fogFar: 46,
        };
      }
      return {
        skyTop: '#c5d3de',
        skyHorizon: '#e8edf0',
        fogRgb: [232, 237, 240] as [number, number, number],
        sunDir: normalizeVec({ x: 0.45, y: 0.82, z: 0.42 }),
        sunRgb: [1.0, 0.98, 0.95],
        sunIntensity: 0.28,
        hemiSkyRgb: [0.97, 0.98, 1.0],
        hemiGroundRgb: [0.82, 0.8, 0.76],
        ambient: 0.72,
        lampBoost: 0.06,
        fogNear: 24,
        fogFar: 60,
      };
    };

    const renderFrame = () => {
      const mode = viewModeRef.current;
      const lightCfg = getLightingConfig(lightingRef.current);
      const isWalk = mode === 'walk';

      // Determine camera position & look-at target
      let camX: number;
      let camY: number;
      let camZ: number;
      let fx: number;
      let fy: number;
      let fz: number;
      let fovDeg: number;

      if (isWalk) {
        camX = walkState.x;
        camY = EYE_HEIGHT;
        camZ = walkState.z;
        const cp = Math.cos(walkState.pitch);
        fx = -Math.sin(walkState.yaw) * cp;
        fy = Math.sin(walkState.pitch);
        fz = -Math.cos(walkState.yaw) * cp;
        fovDeg = 66;
      } else {
        const sp = Math.sin(orbitState.polar);
        camX = orbitState.targetX + Math.sin(orbitState.azimuth) * sp * orbitState.distance;
        camY = orbitState.targetY + Math.cos(orbitState.polar) * orbitState.distance;
        camZ = orbitState.targetZ + Math.cos(orbitState.azimuth) * sp * orbitState.distance;
        const dx = orbitState.targetX - camX;
        const dy = orbitState.targetY - camY;
        const dz = orbitState.targetZ - camZ;
        const dlen = Math.hypot(dx, dy, dz) || 1;
        fx = dx / dlen;
        fy = dy / dlen;
        fz = dz / dlen;
        fovDeg = mode === 'plan' ? 42 : 50;
      }

      // Camera orthonormal basis (right = forward x worldUp(0,1,0), up = right x forward)
      let rx = -fz;
      let ry = 0;
      let rz = fx;
      const rlen = Math.hypot(rx, rz);
      if (rlen < 0.0001) {
        rx = 1;
        rz = 0;
      } else {
        rx /= rlen;
        rz /= rlen;
      }
      const ux = ry * fz - rz * fy;
      const uy = rz * fx - rx * fz;
      const uz = rx * fy - ry * fx;

      const focal = (height * 0.5) / Math.tan(((fovDeg * 0.5) * Math.PI) / 180);
      const cxScreen = width * 0.5;
      const cyScreen = height * 0.5;

      lastCamPos = { x: camX, y: camY, z: camZ };
      lastCamBasis = { rx, ry, rz, ux, uy, uz, fx, fy, fz, focal };

      // 1. Sky Background with true horizon position!
      const style = renderStyleRef.current;
      const isSketchUp = style === 'sketchup';
      const isClay = style === 'clay';
      const isEvening = lightingRef.current === 'evening';
      const horizonOffset = (fy / Math.max(0.25, Math.hypot(fx, fz))) * focal * 0.85;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      const hStop = Math.max(0.1, Math.min(0.92, 0.5 + horizonOffset / Math.max(1, height)));
      if (isClay && !isEvening) {
        skyGrad.addColorStop(0, '#fbfbfa');
        skyGrad.addColorStop(hStop, '#f2f1ec');
        skyGrad.addColorStop(1, '#e7e5de');
      } else if (isSketchUp && !isEvening) {
        // Classic SketchUp architectural sky & horizon
        skyGrad.addColorStop(0, '#8fbbe3');
        skyGrad.addColorStop(hStop, '#edf2f6');
        skyGrad.addColorStop(1, '#cfd6c8');
      } else {
        skyGrad.addColorStop(0, lightCfg.skyTop);
        skyGrad.addColorStop(hStop, lightCfg.skyHorizon);
        skyGrad.addColorStop(1, isEvening ? '#1e2722' : '#8f9e85');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Gather active quads
      const opaqueList: ProjectedPoly[] = [];
      const glassList: ProjectedPoly[] = [];

      const worldToCam = (v: Vec3): Vec3 => {
        const dx = v.x - camX;
        const dy = v.y - camY;
        const dz = v.z - camZ;
        return {
          x: dx * rx + dy * ry + dz * rz,
          y: dx * ux + dy * uy + dz * uz,
          z: dx * fx + dy * fy + dz * fz,
        };
      };

      const projectQuad = (q: Quad3D) => {
        // Backface cull in world space
        const vx = camX - q.c.x;
        const vy = camY - q.c.y;
        const vz = camZ - q.c.z;
        const facingDot = q.n.x * vx + q.n.y * vy + q.n.z * vz;
        if (!q.doubleSided && facingDot <= 0) return;

        // Quick reject if all vertices behind near plane
        const c0 = worldToCam(q.v0);
        const c1 = worldToCam(q.v1);
        const c2 = worldToCam(q.v2);
        const c3 = worldToCam(q.v3);
        if (c0.z < NEAR_CLIP && c1.z < NEAR_CLIP && c2.z < NEAR_CLIP && c3.z < NEAR_CLIP) return;

        // Compute average distance in camera space for depth sorting + fog
        const avgCamDist = Math.hypot(vx, vy, vz);
        if (avgCamDist > lightCfg.fogFar + 8) return;

        // Clip against near plane
        const clipped =
          c0.z >= NEAR_CLIP && c1.z >= NEAR_CLIP && c2.z >= NEAR_CLIP && c3.z >= NEAR_CLIP
            ? [c0, c1, c2, c3]
            : clipPolygonNear([c0, c1, c2, c3]);
        if (clipped.length < 3) return;

        // Project to screen & quick viewport cull
        let minSX = Infinity;
        let maxSX = -Infinity;
        let minSY = Infinity;
        let maxSY = -Infinity;
        const pts: Array<[number, number]> = [];
        for (let i = 0; i < clipped.length; i++) {
          const cv = clipped[i];
          const invZ = focal / cv.z;
          const sx = cxScreen + cv.x * invZ;
          const sy = cyScreen - cv.y * invZ;
          pts.push([sx, sy]);
          if (sx < minSX) minSX = sx;
          if (sx > maxSX) maxSX = sx;
          if (sy < minSY) minSY = sy;
          if (sy > maxSY) maxSY = sy;
        }
        if (maxSX < -20 || minSX > width + 20 || maxSY < -20 || minSY > height + 20) return;

        // Compute physically inspired shading (SketchUp / Clay / Realistic)
        let rr: number;
        let gg: number;
        let bb: number;
        const isGlass = q.alpha < 0.98;
        const baseR = isClay ? (isGlass ? 186 : 247) : q.r;
        const baseG = isClay ? (isGlass ? 212 : 246) : q.g;
        const baseB = isClay ? (isGlass ? 232 : 241) : q.b;

        if (q.unlit) {
          rr = baseR;
          gg = baseG;
          bb = baseB;
        } else {
          // Use flipped normal when viewing backside of double-sided quad
          const nSign = facingDot < 0 ? -1 : 1;
          const nx = q.n.x * nSign;
          const ny = q.n.y * nSign;
          const nz = q.n.z * nSign;

          const ndotl = Math.max(0, nx * lightCfg.sunDir.x + ny * lightCfg.sunDir.y + nz * lightCfg.sunDir.z);
          const hemi = 0.5 + 0.5 * ny;
          const ao = q.isFloor ? 0.97 : Math.min(1, 0.84 + q.c.y * 0.1);
          const sunBoost = isSketchUp || isClay ? 1.28 : 1.0;

          let lr =
            (lightCfg.ambient * (hemi * lightCfg.hemiSkyRgb[0] + (1 - hemi) * lightCfg.hemiGroundRgb[0]) +
              ndotl * lightCfg.sunIntensity * sunBoost * lightCfg.sunRgb[0]) *
            ao;
          let lg =
            (lightCfg.ambient * (hemi * lightCfg.hemiSkyRgb[1] + (1 - hemi) * lightCfg.hemiGroundRgb[1]) +
              ndotl * lightCfg.sunIntensity * sunBoost * lightCfg.sunRgb[1]) *
            ao;
          let lb =
            (lightCfg.ambient * (hemi * lightCfg.hemiSkyRgb[2] + (1 - hemi) * lightCfg.hemiGroundRgb[2]) +
              ndotl * lightCfg.sunIntensity * sunBoost * lightCfg.sunRgb[2]) *
            ao;

          // Interior warm ceiling lamp lighting
          if (q.isInterior && lightCfg.lampBoost > 0.01) {
            let glow = 0;
            for (let li = 0; li < scene.lampPositions.length; li++) {
              const lp = scene.lampPositions[li];
              const ldx = lp.x - q.c.x;
              const ldy = lp.y - q.c.y;
              const ldz = lp.z - q.c.z;
              const d2 = ldx * ldx + ldy * ldy + ldz * ldz;
              if (d2 < 24) {
                glow += lightCfg.lampBoost / (1 + d2 * 0.28);
              }
            }
            glow = Math.min(0.85, glow);
            lr += glow * 1.0;
            lg += glow * 0.84;
            lb += glow * 0.58;
          }

          if (q.emissive && !isClay) {
            lr = Math.max(lr, q.emissive);
            lg = Math.max(lg, q.emissive * 0.95);
            lb = Math.max(lb, q.emissive * 0.85);
          }

          rr = Math.min(255, Math.round(baseR * lr));
          gg = Math.min(255, Math.round(baseG * lg));
          bb = Math.min(255, Math.round(baseB * lb));
        }

        // Distance atmospheric fog blend
        const fogR = isClay && !isEvening ? 242 : isSketchUp && !isEvening ? 235 : lightCfg.fogRgb[0];
        const fogG = isClay && !isEvening ? 241 : isSketchUp && !isEvening ? 240 : lightCfg.fogRgb[1];
        const fogB = isClay && !isEvening ? 236 : isSketchUp && !isEvening ? 245 : lightCfg.fogRgb[2];
        if (avgCamDist > lightCfg.fogNear) {
          const ft = Math.min(1, (avgCamDist - lightCfg.fogNear) / (lightCfg.fogFar - lightCfg.fogNear));
          rr = Math.round(rr + (fogR - rr) * ft);
          gg = Math.round(gg + (fogG - gg) * ft);
          bb = Math.round(bb + (fogB - bb) * ft);
        }

        // Painter depth: Euclidean distance minus small layer bias
        const depth = avgCamDist - (q.bias ?? 0);

        // SketchUp crisp ink outline stroke on every opaque quad (softer on floors)
        let strokeColor: string | undefined;
        if (isSketchUp || isClay) {
          if (avgCamDist < 42) {
            strokeColor = isClay ? '#16181a' : '#1e2124';
          }
        } else if (q.edgeColor && avgCamDist < 34) {
          strokeColor = q.edgeColor;
        }

        const poly: ProjectedPoly = {
          pts,
          depth,
          fill: `rgb(${rr},${gg},${bb})`,
          stroke: strokeColor,
          alpha: q.alpha,
          doorId: q.doorId,
          roomId: q.roomId,
          isFloor: q.isFloor,
          floorWorldX: q.c.x,
          floorWorldZ: q.c.z,
        };

        if (q.alpha < 0.98) {
          glassList.push(poly);
        } else {
          opaqueList.push(poly);
        }
      };

      // Project static scene
      for (let i = 0; i < scene.staticQuads.length; i++) {
        projectQuad(scene.staticQuads[i]);
      }

      // Project interactive doors at their live swing angle
      for (const st of doors.values()) {
        const dQuads = buildDoorQuads(st);
        for (let i = 0; i < dQuads.length; i++) {
          projectQuad(dQuads[i]);
        }
      }

      // Ceiling in Walk mode so interior feels genuinely enclosed!
      if (isWalk) {
        for (let i = 0; i < scene.ceilingQuads.length; i++) {
          projectQuad(scene.ceilingQuads[i]);
        }
      }

      // Pitched L-shaped roof in Maquette/Plan mode when toggled ON
      if (!isWalk && showRoofRef.current) {
        for (let i = 0; i < scene.roofQuads.length; i++) {
          projectQuad(scene.roofQuads[i]);
        }
      }

      // Draw far-to-near (painter's algorithm)
      opaqueList.sort((a, b) => b.depth - a.depth);
      glassList.sort((a, b) => b.depth - a.depth);

      ctx.lineJoin = 'round';
      for (let i = 0; i < opaqueList.length; i++) {
        const poly = opaqueList[i];
        const pts = poly.pts;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
        ctx.closePath();
        ctx.fillStyle = poly.fill;
        ctx.fill();
        if (poly.stroke) {
          ctx.strokeStyle = poly.stroke;
          if (isClay) {
            ctx.lineWidth = poly.isFloor ? 0.65 : 1.05;
            ctx.globalAlpha = poly.isFloor ? 0.38 : 0.84;
          } else if (isSketchUp) {
            ctx.lineWidth = poly.isFloor ? 0.55 : 0.92;
            ctx.globalAlpha = poly.isFloor ? 0.32 : 0.72;
          } else {
            ctx.lineWidth = 0.75;
            ctx.globalAlpha = 0.2;
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // Draw subtle click-to-walk target ring on floor in Walk mode
      if (isWalk && walkState.targetX !== null && walkState.targetZ !== null) {
        const ringPts: Array<[number, number]> = [];
        let ok = true;
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          const cv = worldToCam({
            x: walkState.targetX + Math.cos(a) * 0.22,
            y: 0.03,
            z: walkState.targetZ + Math.sin(a) * 0.22,
          });
          if (cv.z < NEAR_CLIP) {
            ok = false;
            break;
          }
          const invZ = focal / cv.z;
          ringPts.push([cxScreen + cv.x * invZ, cyScreen - cv.y * invZ]);
        }
        if (ok && ringPts.length > 2) {
          ctx.beginPath();
          ctx.moveTo(ringPts[0][0], ringPts[0][1]);
          for (let j = 1; j < ringPts.length; j++) ctx.lineTo(ringPts[j][0], ringPts[j][1]);
          ctx.closePath();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      }

      // Draw translucent glass panes on top
      for (let i = 0; i < glassList.length; i++) {
        const poly = glassList[i];
        const pts = poly.pts;
        ctx.save();
        ctx.globalAlpha = poly.alpha;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
        ctx.closePath();
        ctx.fillStyle = poly.fill;
        ctx.fill();
        ctx.restore();
        if (poly.stroke) {
          ctx.strokeStyle = poly.stroke;
          ctx.lineWidth = isSketchUp || isClay ? 1.0 : 0.9;
          ctx.globalAlpha = isClay ? 0.72 : isSketchUp ? 0.58 : 0.3;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // Draw classic SketchUp RGB origin axes (Orbit / Plan views)
      if (!isWalk && (isSketchUp || isClay)) {
        const drawAxis = (p0: Vec3, p1: Vec3, color: string, alpha: number, dashed = false) => {
          const c0 = worldToCam(p0);
          const c1 = worldToCam(p1);
          if (c0.z < NEAR_CLIP && c1.z < NEAR_CLIP) return;
          let a = c0;
          let b = c1;
          if (a.z < NEAR_CLIP) {
            const t = (NEAR_CLIP - a.z) / (b.z - a.z);
            a = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: NEAR_CLIP };
          } else if (b.z < NEAR_CLIP) {
            const t = (NEAR_CLIP - b.z) / (a.z - b.z);
            b = { x: b.x + t * (a.x - b.x), y: b.y + t * (a.y - b.y), z: NEAR_CLIP };
          }
          const x0 = cxScreen + (a.x * focal) / a.z;
          const y0 = cyScreen - (a.y * focal) / a.z;
          const x1 = cxScreen + (b.x * focal) / b.z;
          const y1 = cyScreen - (b.y * focal) / b.z;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.4;
          if (dashed) ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
          ctx.restore();
        };
        const ay = 0.04;
        drawAxis({ x: 0, y: ay, z: 0 }, { x: 16, y: ay, z: 0 }, '#dc2626', 0.85);
        drawAxis({ x: -16, y: ay, z: 0 }, { x: 0, y: ay, z: 0 }, '#dc2626', 0.35, true);
        drawAxis({ x: 0, y: ay, z: 0 }, { x: 0, y: ay, z: 14 }, '#16a34a', 0.85);
        drawAxis({ x: 0, y: ay, z: -14 }, { x: 0, y: ay, z: 0 }, '#16a34a', 0.35, true);
        drawAxis({ x: 0, y: 0, z: 0 }, { x: 0, y: 7.5, z: 0 }, '#2563eb', 0.8);
      }

      // Draw crisp floating room labels in Orbit / Plan mode (only when roof is OFF)
      if (!isWalk && !showRoofRef.current) {
        ctx.font = '600 11px "DM Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const room of ROOMS) {
          if (room.id === 'exterieur') continue;
          const cv = worldToCam({
            x: planToWorldX(room.viewPoint.x),
            y: 0.25,
            z: planToWorldZ(room.viewPoint.z),
          });
          if (cv.z < 1) continue;
          const sx = cxScreen + (cv.x / cv.z) * focal;
          const sy = cyScreen - (cv.y / cv.z) * focal;
          if (sx < 10 || sx > width - 10 || sy < 10 || sy > height - 10) continue;
          const label = room.shortName;
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = isClay ? 'rgba(255, 255, 255, 0.88)' : 'rgba(20, 18, 16, 0.72)';
          ctx.fillRect(sx - tw * 0.5 - 5, sy - 8, tw + 10, 16);
          if (isClay || isSketchUp) {
            ctx.strokeStyle = isClay ? '#16181a' : 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(sx - tw * 0.5 - 5, sy - 8, tw + 10, 16);
          }
          ctx.fillStyle = isClay ? '#18181b' : '#f5f5f4';
          ctx.fillText(label, sx, sy + 0.5);
        }
      }

      // Store near-to-far interactive polygons for clicking doors & room floors
      renderedHitPolys = [...opaqueList].reverse();
    };

    /** Ray-cast screen point (sx, sy) to ground plane y = 0 */
    const screenToGround = (sx: number, sy: number): { x: number; z: number } | null => {
      const nx = (sx - width * 0.5) / lastCamBasis.focal;
      const ny = -(sy - height * 0.5) / lastCamBasis.focal;
      const dx = lastCamBasis.fx + lastCamBasis.rx * nx + lastCamBasis.ux * ny;
      const dy = lastCamBasis.fy + lastCamBasis.ry * nx + lastCamBasis.uy * ny;
      const dz = lastCamBasis.fz + lastCamBasis.rz * nx + lastCamBasis.uz * ny;
      if (dy >= -0.001) return null;
      const t = -lastCamPos.y / dy;
      if (t <= 0 || t > 40) return null;
      return {
        x: lastCamPos.x + dx * t,
        z: lastCamPos.z + dz * t,
      };
    };

    let rafRunning = false;
    function scheduleRender() {
      dirty = true;
      if (!rafRunning) {
        rafRunning = true;
        lastTime = performance.now();
        frameId = requestAnimationFrame(tick);
      }
    }

    function tick(now: number) {
      rafRunning = false;
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.08);
      lastTime = now;

      let keepGoing = false;

      // 1. Animate doors smoothly
      for (const st of doors.values()) {
        const diff = st.targetAngle - st.currentAngle;
        if (Math.abs(diff) > 0.003) {
          st.currentAngle = damp(st.currentAngle, st.targetAngle, 11, dt);
          keepGoing = true;
        } else {
          st.currentAngle = st.targetAngle;
        }
      }

      // 2. Walk / Orbit movement & transitions
      if (viewModeRef.current === 'walk') {
        if (
          Math.abs(walkInputRef.current.forward) > 0.01 ||
          Math.abs(walkInputRef.current.strafe) > 0.01 ||
          Math.abs(walkInputRef.current.turn) > 0.01
        ) {
          walkState.camTransition = false;
        }

        if (walkState.camTransition) {
          walkState.x = damp(walkState.x, walkState.goalX, 8, dt);
          walkState.z = damp(walkState.z, walkState.goalZ, 8, dt);
          let dyaw = walkState.goalYaw - walkState.yaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          walkState.yaw += dyaw * (1 - Math.exp(-8 * dt));
          walkState.pitch = damp(walkState.pitch, walkState.goalPitch, 8, dt);
          if (Math.hypot(walkState.x - walkState.goalX, walkState.z - walkState.goalZ) < 0.04 && Math.abs(dyaw) < 0.02) {
            walkState.camTransition = false;
            walkState.x = walkState.goalX;
            walkState.z = walkState.goalZ;
          } else {
            keepGoing = true;
          }
          emitPose(false);
        } else {
          const fwd =
            (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
            (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) +
            walkInputRef.current.forward;
          const str = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0) + walkInputRef.current.strafe;
          const turn = (keys['ArrowLeft'] ? 1 : 0) - (keys['ArrowRight'] ? 1 : 0) + walkInputRef.current.turn;

          if (Math.abs(turn) > 0.01) {
            walkState.yaw += turn * 1.9 * dt;
            keepGoing = true;
          }
          if (Math.abs(fwd) > 0.01 || Math.abs(str) > 0.01) {
            walkState.targetX = null;
            walkState.targetZ = null;
            const speed = 3.2;
            const fvx = -Math.sin(walkState.yaw);
            const fvz = -Math.cos(walkState.yaw);
            const rvx = Math.cos(walkState.yaw);
            const rvz = -Math.sin(walkState.yaw);
            let mx = fvx * fwd + rvx * str;
            let mz = fvz * fwd + rvz * str;
            const ml = Math.hypot(mx, mz);
            if (ml > 1) {
              mx /= ml;
              mz /= ml;
            }
            const [rx, rz] = resolveCollisions(walkState.x + mx * speed * dt, walkState.z + mz * speed * dt, scene.colliders, doors);
            walkState.x = rx;
            walkState.z = rz;
            keepGoing = true;
            emitPose(false);
          } else if (walkState.targetX !== null && walkState.targetZ !== null) {
            const dx = walkState.targetX - walkState.x;
            const dz = walkState.targetZ - walkState.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.14) {
              walkState.targetX = null;
              walkState.targetZ = null;
            } else {
              const step = Math.min(dist, 3.5 * dt);
              const [rx, rz] = resolveCollisions(
                walkState.x + (dx / dist) * step,
                walkState.z + (dz / dist) * step,
                scene.colliders,
                doors
              );
              if (Math.hypot(rx - walkState.x, rz - walkState.z) < 0.002) {
                walkState.targetX = null;
                walkState.targetZ = null;
              } else {
                walkState.x = rx;
                walkState.z = rz;
                keepGoing = true;
              }
              emitPose(false);
            }
          }
        }
      } else if (orbitState.transition) {
        orbitState.azimuth = damp(orbitState.azimuth, orbitState.goalAzimuth, 7, dt);
        orbitState.polar = damp(orbitState.polar, orbitState.goalPolar, 7, dt);
        orbitState.distance = damp(orbitState.distance, orbitState.goalDistance, 7, dt);
        if (
          Math.abs(orbitState.azimuth - orbitState.goalAzimuth) < 0.01 &&
          Math.abs(orbitState.polar - orbitState.goalPolar) < 0.01 &&
          Math.abs(orbitState.distance - orbitState.goalDistance) < 0.05
        ) {
          orbitState.transition = false;
        } else {
          keepGoing = true;
        }
      }

      if (dirty || keepGoing) {
        dirty = false;
        renderFrame();
      }

      if (keepGoing) {
        rafRunning = true;
        frameId = requestAnimationFrame(tick);
      }
    }

    // Pointer Interactions
    let pointerDown = false;
    let moved = 0;
    let lx = 0;
    let ly = 0;
    let lastHover = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      moved = 0;
      lx = e.clientX;
      ly = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pointerDown) {
        const dx = e.clientX - lx;
        const dy = e.clientY - ly;
        moved += Math.abs(dx) + Math.abs(dy);
        lx = e.clientX;
        ly = e.clientY;

        if (viewModeRef.current === 'walk') {
          walkState.camTransition = false;
          walkState.yaw += dx * 0.0052;
          walkState.pitch = Math.max(-0.95, Math.min(0.95, walkState.pitch - dy * 0.0042));
        } else {
          orbitState.transition = false;
          if (viewModeRef.current === 'orbit') {
            orbitState.azimuth -= dx * 0.007;
            orbitState.polar = Math.max(0.18, Math.min(1.42, orbitState.polar - dy * 0.006));
          }
        }
        scheduleRender();
        return;
      }

      const now = performance.now();
      if (now - lastHover < 60) return;
      lastHover = now;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      for (let i = 0; i < renderedHitPolys.length; i++) {
        const p = renderedHitPolys[i];
        if (!p.doorId) continue;
        if (pointInPoly(sx, sy, p.pts)) {
          const st = doors.get(p.doorId);
          if (st) {
            canvas.style.cursor = 'pointer';
            onDoorHoverRef.current(`${st.def.label} (${st.isOpen ? 'Fermer' : 'Ouvrir'})`);
            return;
          }
        }
      }
      canvas.style.cursor = viewModeRef.current === 'walk' ? 'grab' : 'default';
      onDoorHoverRef.current(null);
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = pointerDown && moved < 7;
      pointerDown = false;
      if (!wasClick) return;

      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      // 1. Check door clicks first
      for (let i = 0; i < renderedHitPolys.length; i++) {
        const p = renderedHitPolys[i];
        if (p.doorId && pointInPoly(sx, sy, p.pts)) {
          const st = doors.get(p.doorId);
          if (st) {
            st.isOpen = !st.isOpen;
            st.targetAngle = st.isOpen ? st.def.closedAngle + st.def.openDelta : st.def.closedAngle;
            onDoorHoverRef.current(`${st.def.label} (${st.isOpen ? 'Fermer' : 'Ouvrir'})`);
            scheduleRender();
            return;
          }
        }
      }

      // 2. Check floor click (walk or jump into room)
      const gHit = screenToGround(sx, sy);
      if (gHit) {
        if (viewModeRef.current === 'walk') {
          walkState.camTransition = false;
          walkState.targetX = gHit.x;
          walkState.targetZ = gHit.z;
          scheduleRender();
        } else {
          const room = detectRoomAt(worldToPlanX(gHit.x), worldToPlanZ(gHit.z));
          if (room.id !== 'exterieur') {
            onRoomClickEnterRef.current(room.id);
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (viewModeRef.current === 'walk') return;
      e.preventDefault();
      orbitState.transition = false;
      orbitState.distance = Math.max(7.5, Math.min(34, orbitState.distance + e.deltaY * 0.015));
      scheduleRender();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys[e.code] = true;
      const k = e.key.toLowerCase();
      if (k === 'z') keys['KeyW'] = true;
      if (k === 'q') keys['KeyA'] = true;
      if (k === 's') keys['KeyS'] = true;
      if (k === 'd') keys['KeyD'] = true;
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) ||
        ['z', 'q', 's', 'd'].includes(k)
      ) {
        walkState.camTransition = false;
        scheduleRender();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
      const k = e.key.toLowerCase();
      if (k === 'z') keys['KeyW'] = false;
      if (k === 'q') keys['KeyA'] = false;
      if (k === 's') keys['KeyS'] = false;
      if (k === 'd') keys['KeyD'] = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);

    const syncMode = (modeChanged: boolean) => {
      if (modeChanged) {
        const mode = viewModeRef.current;
        if (mode === 'orbit') {
          orbitState.transition = true;
          orbitState.goalAzimuth = 0.66;
          orbitState.goalPolar = 0.72;
          orbitState.goalDistance = 19.5;
        } else if (mode === 'plan') {
          orbitState.transition = true;
          orbitState.goalAzimuth = 0;
          orbitState.goalPolar = 0.05;
          orbitState.goalDistance = 24.5;
        }
      }
      scheduleRender();
    };

    kickRef.current = syncMode;

    actionsRef.current = {
      teleportToRoom: (roomId: RoomId) => {
        const room = ROOMS.find((r) => r.id === roomId);
        if (!room) return;
        const wx = planToWorldX(room.viewPoint.x);
        const wz = planToWorldZ(room.viewPoint.z);
        const lx = planToWorldX(room.viewPoint.lookAtX);
        const lz = planToWorldZ(room.viewPoint.lookAtZ);
        const targetYaw = Math.atan2(-(lx - wx), -(lz - wz));

        if (viewModeRef.current !== 'walk') {
          onViewModeChangeRef.current('walk');
          walkState.x = wx;
          walkState.z = wz;
          walkState.yaw = targetYaw;
          walkState.pitch = -0.06;
          walkState.camTransition = false;
        } else {
          walkState.targetX = null;
          walkState.targetZ = null;
          walkState.goalX = wx;
          walkState.goalZ = wz;
          walkState.goalYaw = targetYaw;
          walkState.goalPitch = -0.06;
          walkState.camTransition = true;
        }
        emitPose(true);
        scheduleRender();
      },
      setAllDoors: (open: boolean) => {
        for (const st of doors.values()) {
          st.isOpen = open;
          st.targetAngle = open ? st.def.closedAngle + st.def.openDelta : st.def.closedAngle;
        }
        scheduleRender();
      },
      resetCamera: () => {
        if (viewModeRef.current === 'walk') {
          actionsRef.current?.teleportToRoom('entree');
        } else {
          syncMode(true);
        }
      },
      kickRender: () => {
        scheduleRender();
      },
    };

    resize();
    emitPose(true);
    scheduleRender();

    return () => {
      cancelAnimationFrame(frameId);
      actionsRef.current = null;
      kickRef.current = null;
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
    };
  }, [walkInputRef, actionsRef]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
    </div>
  );
};
