import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  detectRoomAt,
  planToWorldX,
  planToWorldZ,
  RoomDef,
  RoomId,
  ROOMS,
  worldToPlanX,
  worldToPlanZ,
} from '../data/floorplan';
import { createMaterialLibrary } from '../three/materials';
import { buildHouseScene, ColliderBox, DoorController } from '../three/houseBuilder';
import { buildFurniture } from '../three/furnitureBuilder';
import { Software3DViewport } from './Software3DViewport';

export type ViewMode = 'walk' | 'orbit' | 'plan';
export type LightingPreset = 'morning' | 'noon' | 'evening';
export type RenderStyle = 'sketchup' | 'clay' | 'realistic';

export interface VisitorPose {
  planX: number;
  planZ: number;
  yaw: number;
  room: RoomDef;
}

export interface WalkInputState {
  forward: number; // -1..1
  strafe: number; // -1..1
  turn: number; // -1..1
}

export interface HouseViewportActions {
  teleportToRoom: (roomId: RoomId) => void;
  setAllDoors: (open: boolean) => void;
  resetCamera: () => void;
  kickRender: () => void;
}

interface HouseViewportProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  showRoof: boolean;
  lighting: LightingPreset;
  renderStyle: RenderStyle;
  walkInputRef: React.MutableRefObject<WalkInputState>;
  actionsRef: React.MutableRefObject<HouseViewportActions | null>;
  onPoseUpdate: (pose: VisitorPose) => void;
  onDoorHover: (label: string | null) => void;
  onRoomClickEnter: (roomId: RoomId) => void;
}

// Pre-allocated math helpers (zero GC inside render loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _mouseNDC = new THREE.Vector2();

const EYE_HEIGHT = 1.62;
const PLAYER_RADIUS = 0.22;

function resolveCollisions(
  wx: number,
  wz: number,
  colliders: ColliderBox[],
  doorControllers: Map<string, DoorController>
): [number, number] {
  let x = wx;
  let z = wz;

  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      if (c.doorId) {
        const dc = doorControllers.get(c.doorId);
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
          // Inside box fallback: push out nearest edge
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

export const HouseViewport: React.FC<HouseViewportProps> = ({
  viewMode,
  onViewModeChange,
  showRoof,
  lighting,
  renderStyle,
  walkInputRef,
  actionsRef,
  onPoseUpdate,
  onDoorHover,
  onRoomClickEnter,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Store reactive props in refs so WebGL scene mounts once cleanly
  const viewModeRef = useRef<ViewMode>(viewMode);
  const showRoofRef = useRef<boolean>(showRoof);
  const lightingRef = useRef<LightingPreset>(lighting);
  const renderStyleRef = useRef<RenderStyle>(renderStyle);
  const onViewModeChangeRef = useRef(onViewModeChange);
  const onPoseUpdateRef = useRef(onPoseUpdate);
  const onDoorHoverRef = useRef(onDoorHover);
  const onRoomClickEnterRef = useRef(onRoomClickEnter);

  viewModeRef.current = viewMode;
  showRoofRef.current = showRoof;
  lightingRef.current = lighting;
  renderStyleRef.current = renderStyle;
  onViewModeChangeRef.current = onViewModeChange;
  onPoseUpdateRef.current = onPoseUpdate;
  onDoorHoverRef.current = onDoorHover;
  onRoomClickEnterRef.current = onRoomClickEnter;

  const triggerSyncRef = useRef<((moveCamera: boolean) => void) | null>(null);
  const prevViewModeRef = useRef<ViewMode>(viewMode);

  useEffect(() => {
    const modeChanged = prevViewModeRef.current !== viewMode;
    prevViewModeRef.current = viewMode;
    triggerSyncRef.current?.(modeChanged);
  }, [viewMode, showRoof, lighting, renderStyle]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const createSafeRenderer = (): THREE.WebGLRenderer | null => {
      const configs: Array<THREE.WebGLRendererParameters & { failIfMajorPerformanceCaveat?: boolean }> = [
        { antialias: true, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
        { antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false },
      ];
      for (const cfg of configs) {
        try {
          const canvas = document.createElement('canvas');
          // Pre-check context creation on this exact canvas before Three.js constructor throws
          const gl2 =
            canvas.getContext('webgl2', {
              antialias: cfg.antialias,
              powerPreference: cfg.powerPreference,
              failIfMajorPerformanceCaveat: false,
            }) || null;
          if (!gl2) continue;
          return new THREE.WebGLRenderer({ canvas, context: gl2, antialias: cfg.antialias });
        } catch {
          // Try next fallback config
        }
      }
      return null;
    };

    const maybeRenderer = createSafeRenderer();
    if (!maybeRenderer) {
      setWebglUnavailable(true);
      return;
    }
    const renderer: THREE.WebGLRenderer = maybeRenderer;

    // Detect Software WebGL cleanly from the active renderer context (never via separate probe context)
    const isSoftwareGl = (() => {
      try {
        const gl = renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe8edf0);
    scene.fog = new THREE.Fog(0xe8edf0, 30, 72);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.45;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 140);

    // 3-Point Architectural Soft Daylight Rig
    const hemiLight = new THREE.HemisphereLight(0xf2f5f7, 0xbab6ad, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffaf3, 1.15);
    sunLight.position.set(12, 18, 13);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.radius = 4;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 48;
    const d = 14;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xe4ecf2, 0.48);
    rimLight.position.set(-14, 10, -12);
    scene.add(rimLight);

    // Build Procedural Materials, House Shell & Furniture
    const mats = createMaterialLibrary(renderer, isSoftwareGl);
    const house = buildHouseScene(scene, mats);
    const furniture = buildFurniture(scene, mats);
    const allColliders: ColliderBox[] = [...house.colliders, ...furniture.colliders];

    // SketchUp Ink Edges & Clay Paper Materials
    const sketchEdgeGeos: THREE.EdgesGeometry[] = [];
    const sketchEdgeLines: THREE.LineSegments[] = [];
    const sketchEdgeMat = new THREE.LineBasicMaterial({
      color: 0x1b1d1f,
      transparent: true,
      opacity: 0.72,
    });
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0xf4f3ef,
      roughness: 0.94,
      metalness: 0.0,
    });
    const clayGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbdd4e7,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const originalMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const glassMeshes = new Set<THREE.Mesh>();

    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.geometry.type === 'SphereGeometry' || obj.geometry.type === 'RingGeometry') return;
      const mat = obj.material;
      const isTransparent = !Array.isArray(mat) && Boolean((mat as THREE.Material).transparent);
      originalMats.set(obj, mat);
      if (isTransparent) {
        glassMeshes.add(obj);
      }
      // Build crisp architectural crease lines (SketchUp style)
      if (!isTransparent || (mat as THREE.Material).opacity > 0.2) {
        const threshold = obj.geometry.type === 'CylinderGeometry' ? 42 : 24;
        const edgesGeo = new THREE.EdgesGeometry(obj.geometry, threshold);
        sketchEdgeGeos.push(edgesGeo);
        const line = new THREE.LineSegments(edgesGeo, sketchEdgeMat);
        line.raycast = () => {};
        line.renderOrder = 2;
        obj.add(line);
        sketchEdgeLines.push(line);
      }
    });

    // Classic SketchUp RGB Origin Axes (Red X, Blue Y up, Green Z depth)
    const sketchAxesGroup = new THREE.Group();
    const axisGeos: THREE.BufferGeometry[] = [];
    const axisMats: THREE.LineBasicMaterial[] = [];
    const addSketchAxis = (a: [number, number, number], b: [number, number, number], color: number, opacity: number) => {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a[0], a[1], a[2]),
        new THREE.Vector3(b[0], b[1], b[2]),
      ]);
      const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      axisGeos.push(g);
      axisMats.push(m);
      sketchAxesGroup.add(new THREE.Line(g, m));
    };
    const axY = 0.03;
    addSketchAxis([0, axY, 0], [16, axY, 0], 0xdc2626, 0.9);
    addSketchAxis([-16, axY, 0], [0, axY, 0], 0xdc2626, 0.35);
    addSketchAxis([0, axY, 0], [0, axY, 14], 0x16a34a, 0.9);
    addSketchAxis([0, axY, -14], [0, axY, 0], 0x16a34a, 0.35);
    addSketchAxis([0, 0, 0], [0, 8, 0], 0x2563eb, 0.85);
    scene.add(sketchAxesGroup);

    // Add closed-door colliders dynamically linked by doorId
    for (const [id, ctrl] of house.doorControllers) {
      const def = ctrl.def;
      const hx = planToWorldX(def.hingeX);
      const hz = planToWorldZ(def.hingeZ);
      const endX = hx + Math.cos(def.closedAngle) * def.width;
      const endZ = hz - Math.sin(def.closedAngle) * def.width;
      allColliders.push({
        minX: Math.min(hx, endX) - 0.05,
        maxX: Math.max(hx, endX) + 0.05,
        minZ: Math.min(hz, endZ) - 0.05,
        maxZ: Math.max(hz, endZ) + 0.05,
        doorId: id,
      });
    }

    // Subtle click-to-walk ground marker ring
    const ringGeo = new THREE.RingGeometry(0.14, 0.21, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const walkTargetRing = new THREE.Mesh(ringGeo, ringMat);
    walkTargetRing.rotation.x = -Math.PI / 2;
    walkTargetRing.position.y = 0.025;
    scene.add(walkTargetRing);

    // OrbitControls for Maquette / Plan views
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.07;
    orbit.maxPolarAngle = Math.PI * 0.47;
    orbit.minDistance = 4;
    orbit.maxDistance = 32;
    orbit.target.set(0, 0.7, 0);

    // Initial Dollhouse / Walk state
    // Start inside the house (Entrée looking into Séjour/Cuisine) or Dollhouse?
    // User asked: "transforme ca en model 3d interactif de la maison que je puisse visiter en entrant dans chaque piece"
    // Let's initialize walkPose at Entrée (or Maquette? Let's match initial viewMode prop!).
    const walkState = {
      x: planToWorldX(9.0),
      z: planToWorldZ(6.15),
      yaw: -0.68, // looking diagonally into Séjour / Cuisine
      pitch: -0.05,
      targetX: null as number | null,
      targetZ: null as number | null,
      camTransition: false,
      goalCamPos: new THREE.Vector3(),
      goalYaw: 0,
      goalPitch: 0,
    };

    const orbitTransition = {
      active: false,
      goalPos: new THREE.Vector3(10.5, 11.5, 13.5),
      goalTarget: new THREE.Vector3(0, 0.5, 0),
    };

    const applyLighting = (preset: LightingPreset) => {
      if (preset === 'morning') {
        scene.background = new THREE.Color(0xebeef0);
        (scene.fog as THREE.Fog).color.setHex(0xebeef0);
        sunLight.color.setHex(0xfff1dc);
        sunLight.intensity = 1.05;
        sunLight.position.set(16, 11, 10);
        hemiLight.color.setHex(0xe8eff5);
        hemiLight.groundColor.setHex(0xb8b2a8);
        hemiLight.intensity = 0.95;
        mats.lampEmissive.emissiveIntensity = 0.25;
        house.ceilingLights.forEach((l) => (l.intensity = 0.12));
      } else if (preset === 'noon') {
        // Soft diffused Nordic daylight
        scene.background = new THREE.Color(0xe8edf0);
        (scene.fog as THREE.Fog).color.setHex(0xe8edf0);
        sunLight.color.setHex(0xfffaf3);
        sunLight.intensity = 1.12;
        sunLight.position.set(10, 18, 12);
        hemiLight.color.setHex(0xf4f7f9);
        hemiLight.groundColor.setHex(0xbcb8b0);
        hemiLight.intensity = 1.08;
        mats.lampEmissive.emissiveIntensity = 0.22;
        house.ceilingLights.forEach((l) => (l.intensity = 0.18));
      } else {
        // Serene warm linen evening
        scene.background = new THREE.Color(0x28303d);
        (scene.fog as THREE.Fog).color.setHex(0x28303d);
        sunLight.color.setHex(0xffb485);
        sunLight.intensity = 0.48;
        sunLight.position.set(-15, 7, 12);
        hemiLight.color.setHex(0x637391);
        hemiLight.groundColor.setHex(0x3d3833);
        hemiLight.intensity = 0.58;
        mats.lampEmissive.emissiveIntensity = 2.0;
        house.ceilingLights.forEach((l) => (l.intensity = 2.2));
      }
    };

    const applyRenderStyle = (style: RenderStyle, mode: ViewMode, lightingPreset: LightingPreset) => {
      const showInkEdges = style !== 'realistic';
      sketchEdgeMat.opacity = style === 'clay' ? 0.88 : 0.7;
      sketchEdgeMat.color.setHex(style === 'clay' ? 0x16181a : 0x1f2226);
      for (let i = 0; i < sketchEdgeLines.length; i++) {
        sketchEdgeLines[i].visible = showInkEdges;
      }
      sketchAxesGroup.visible = style !== 'realistic' && mode !== 'walk';

      // Swap clay paper materials cleanly
      for (const [mesh, orig] of originalMats) {
        if (style === 'clay') {
          mesh.material = glassMeshes.has(mesh) ? clayGlassMat : clayMat;
        } else {
          mesh.material = orig;
        }
      }

      if (style === 'clay' && lightingPreset !== 'evening') {
        scene.background = new THREE.Color(0xf6f5f1);
        (scene.fog as THREE.Fog).color.setHex(0xf6f5f1);
        scene.environmentIntensity = 0.22;
        renderer.toneMappingExposure = 1.06;
      } else if (style === 'sketchup' && lightingPreset !== 'evening') {
        scene.background = new THREE.Color(0xe6eff5);
        (scene.fog as THREE.Fog).color.setHex(0xe6eff5);
        scene.environmentIntensity = 0.28;
        renderer.toneMappingExposure = 1.15;
      } else {
        scene.environmentIntensity = 0.45;
        renderer.toneMappingExposure = 1.12;
      }
    };

    const syncModeAndCamera = (immediate = false, moveCamera = true) => {
      const mode = viewModeRef.current;
      house.roofGroup.visible = mode === 'walk' ? true : showRoofRef.current;
      applyLighting(lightingRef.current);
      applyRenderStyle(renderStyleRef.current, mode, lightingRef.current);

      if (moveCamera) {
        if (mode === 'walk') {
          orbit.enabled = false;
          camera.fov = 66;
          camera.updateProjectionMatrix();
          if (immediate) {
            camera.position.set(walkState.x, EYE_HEIGHT, walkState.z);
            _lookTarget.set(
              walkState.x - Math.sin(walkState.yaw) * Math.cos(walkState.pitch),
              EYE_HEIGHT + Math.sin(walkState.pitch),
              walkState.z - Math.cos(walkState.yaw) * Math.cos(walkState.pitch)
            );
            camera.lookAt(_lookTarget);
          }
        } else if (mode === 'orbit') {
          orbit.enabled = true;
          orbit.enableRotate = true;
          camera.fov = 52;
          camera.updateProjectionMatrix();
          if (immediate) {
            camera.position.set(10.5, 11.5, 13.5);
            orbit.target.set(0, 0.5, 0);
            orbit.update();
          } else {
            orbitTransition.active = true;
            orbitTransition.goalPos.set(10.5, 11.5, 13.5);
            orbitTransition.goalTarget.set(0, 0.5, 0);
          }
        } else {
          // 'plan' top-down view
          orbit.enabled = true;
          orbit.enableRotate = false;
          camera.fov = 45;
          camera.updateProjectionMatrix();
          orbitTransition.active = true;
          orbitTransition.goalPos.set(0, 21.5, 0.01);
          orbitTransition.goalTarget.set(0, 0, 0);
        }
      }
      requestRender();
    };

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced Render Loop + Software WebGL afterDraw pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let lastPoseEmit = 0;
    const keys: Record<string, boolean> = {};

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!('fenceSync' in gl) || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function emitPose(force = false) {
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
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const rawDt = (now - lastTime) / 1000;
        lastTime = now;
        const dt = Math.min(Math.max(rawDt, 0.001), 0.1);

        let keepAnimating = false;

        // 1. Animate doors smoothly
        for (const ctrl of house.doorControllers.values()) {
          const diff = ctrl.targetAngle - ctrl.currentAngle;
          if (Math.abs(diff) > 0.003) {
            ctrl.currentAngle = THREE.MathUtils.damp(ctrl.currentAngle, ctrl.targetAngle, 11, dt);
            ctrl.pivot.rotation.y = ctrl.currentAngle;
            keepAnimating = true;
          } else if (ctrl.currentAngle !== ctrl.targetAngle) {
            ctrl.currentAngle = ctrl.targetAngle;
            ctrl.pivot.rotation.y = ctrl.currentAngle;
          }
        }

        // 2. Walk Mode Kinematics
        if (viewModeRef.current === 'walk') {
          if (
            Math.abs(walkInputRef.current.forward) > 0.01 ||
            Math.abs(walkInputRef.current.strafe) > 0.01 ||
            Math.abs(walkInputRef.current.turn) > 0.01
          ) {
            walkState.camTransition = false;
          }
          if (walkState.camTransition) {
            walkState.x = THREE.MathUtils.damp(walkState.x, walkState.goalCamPos.x, 8, dt);
            walkState.z = THREE.MathUtils.damp(walkState.z, walkState.goalCamPos.z, 8, dt);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, walkState.goalCamPos.x, 8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, EYE_HEIGHT, 8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, walkState.goalCamPos.z, 8, dt);

            // Shortest-angle yaw lerp
            let dyaw = walkState.goalYaw - walkState.yaw;
            while (dyaw > Math.PI) dyaw -= Math.PI * 2;
            while (dyaw < -Math.PI) dyaw += Math.PI * 2;
            walkState.yaw += dyaw * (1 - Math.exp(-8 * dt));
            walkState.pitch = THREE.MathUtils.damp(walkState.pitch, walkState.goalPitch, 8, dt);

            const dist = Math.hypot(
              camera.position.x - walkState.goalCamPos.x,
              camera.position.z - walkState.goalCamPos.z
            );
            if (dist < 0.04 && Math.abs(camera.position.y - EYE_HEIGHT) < 0.04 && Math.abs(dyaw) < 0.02) {
              walkState.camTransition = false;
              walkState.x = walkState.goalCamPos.x;
              walkState.z = walkState.goalCamPos.z;
            } else {
              keepAnimating = true;
            }
          } else {
            // Keyboard + virtual D-pad input
            let fwd =
              (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
              (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) +
              walkInputRef.current.forward;
            let str =
              (keys['KeyD'] ? 1 : 0) -
              (keys['KeyA'] ? 1 : 0) +
              walkInputRef.current.strafe;
            const turn =
              (keys['ArrowLeft'] ? 1 : 0) -
              (keys['ArrowRight'] ? 1 : 0) +
              walkInputRef.current.turn;

            if (Math.abs(turn) > 0.01) {
              walkState.yaw += turn * 1.9 * dt;
              keepAnimating = true;
            }

            if (Math.abs(fwd) > 0.01 || Math.abs(str) > 0.01) {
              walkState.targetX = null;
              walkState.targetZ = null;
              const speed = 3.1;
              _forward.set(-Math.sin(walkState.yaw), 0, -Math.cos(walkState.yaw));
              _right.set(Math.cos(walkState.yaw), 0, -Math.sin(walkState.yaw));
              _moveVec.set(0, 0, 0).addScaledVector(_forward, fwd).addScaledVector(_right, str);
              if (_moveVec.lengthSq() > 1) _moveVec.normalize();
              const nx = walkState.x + _moveVec.x * speed * dt;
              const nz = walkState.z + _moveVec.z * speed * dt;
              const [rx, rz] = resolveCollisions(nx, nz, allColliders, house.doorControllers);
              walkState.x = rx;
              walkState.z = rz;
              keepAnimating = true;
            } else if (walkState.targetX !== null && walkState.targetZ !== null) {
              // Click-on-floor smooth walk
              const dx = walkState.targetX - walkState.x;
              const dz = walkState.targetZ - walkState.z;
              const dist = Math.hypot(dx, dz);
              if (dist < 0.12) {
                walkState.targetX = null;
                walkState.targetZ = null;
              } else {
                const step = Math.min(dist, 3.4 * dt);
                const nx = walkState.x + (dx / dist) * step;
                const nz = walkState.z + (dz / dist) * step;
                const [rx, rz] = resolveCollisions(nx, nz, allColliders, house.doorControllers);
                // Stop if blocked by wall
                if (Math.hypot(rx - walkState.x, rz - walkState.z) < 0.002) {
                  walkState.targetX = null;
                  walkState.targetZ = null;
                } else {
                  walkState.x = rx;
                  walkState.z = rz;
                  keepAnimating = true;
                }
              }
            }

            camera.position.set(walkState.x, EYE_HEIGHT, walkState.z);
          }

          // Fade walk target ring
          if (walkState.targetX !== null && walkState.targetZ !== null) {
            walkTargetRing.position.x = walkState.targetX;
            walkTargetRing.position.z = walkState.targetZ;
            ringMat.opacity = 0.8;
          } else if (ringMat.opacity > 0.01) {
            ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, 0, 10, dt);
            if (ringMat.opacity > 0.02) keepAnimating = true;
            else ringMat.opacity = 0;
          }

          _lookTarget.set(
            camera.position.x - Math.sin(walkState.yaw) * Math.cos(walkState.pitch),
            camera.position.y + Math.sin(walkState.pitch),
            camera.position.z - Math.cos(walkState.yaw) * Math.cos(walkState.pitch)
          );
          camera.lookAt(_lookTarget);
          emitPose(false);
        } else {
          // Orbit / Plan mode
          ringMat.opacity = 0;
          if (orbitTransition.active) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, orbitTransition.goalPos.x, 7, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, orbitTransition.goalPos.y, 7, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, orbitTransition.goalPos.z, 7, dt);
            orbit.target.x = THREE.MathUtils.damp(orbit.target.x, orbitTransition.goalTarget.x, 7, dt);
            orbit.target.y = THREE.MathUtils.damp(orbit.target.y, orbitTransition.goalTarget.y, 7, dt);
            orbit.target.z = THREE.MathUtils.damp(orbit.target.z, orbitTransition.goalTarget.z, 7, dt);
            const dist = camera.position.distanceTo(orbitTransition.goalPos);
            if (dist < 0.06) {
              orbitTransition.active = false;
            } else {
              keepAnimating = true;
            }
          }
          orbit.update();
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepAnimating) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    // Orbit events
    const handleOrbitStart = () => {
      orbitTransition.active = false;
    };
    const handleOrbitChange = () => {
      if (viewModeRef.current !== 'walk') {
        requestRender();
      }
    };
    orbit.addEventListener('start', handleOrbitStart);
    orbit.addEventListener('change', handleOrbitChange);

    // Raycaster for Doors & Floor clicks
    const raycaster = new THREE.Raycaster();
    let pointerDown = false;
    let pointerMoved = 0;
    let lastX = 0;
    let lastY = 0;
    let lastHoverTime = 0;

    const updateMouseNDC = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      pointerMoved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pointerDown) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        pointerMoved += Math.abs(dx) + Math.abs(dy);
        lastX = e.clientX;
        lastY = e.clientY;

        if (viewModeRef.current === 'walk') {
          walkState.camTransition = false;
          walkState.yaw += dx * 0.0045;
          walkState.pitch = THREE.MathUtils.clamp(walkState.pitch - dy * 0.0038, -1.1, 1.1);
          requestRender();
        }
        return;
      }

      // Throttled hover raycast for interactive doors
      const now = performance.now();
      if (now - lastHoverTime < 65) return;
      lastHoverTime = now;
      updateMouseNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(_mouseNDC, camera);
      const hits = raycaster.intersectObjects(house.doorHitObjects, false);
      if (hits.length > 0 && hits[0].distance < 12) {
        const doorId = hits[0].object.userData.doorId as string | undefined;
        const ctrl = doorId ? house.doorControllers.get(doorId) : undefined;
        if (ctrl) {
          renderer.domElement.style.cursor = 'pointer';
          onDoorHoverRef.current(`${ctrl.def.label} (${ctrl.isOpen ? 'Fermer' : 'Ouvrir'})`);
          return;
        }
      }
      renderer.domElement.style.cursor = viewModeRef.current === 'walk' ? 'grab' : 'default';
      onDoorHoverRef.current(null);
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = pointerDown && pointerMoved < 7;
      pointerDown = false;
      if (!wasClick) return;

      updateMouseNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(_mouseNDC, camera);

      // 1. Check door click first
      const doorHits = raycaster.intersectObjects(house.doorHitObjects, false);
      if (doorHits.length > 0 && doorHits[0].distance < 14) {
        const doorId = doorHits[0].object.userData.doorId as string | undefined;
        const ctrl = doorId ? house.doorControllers.get(doorId) : undefined;
        if (ctrl) {
          ctrl.isOpen = !ctrl.isOpen;
          ctrl.targetAngle = ctrl.isOpen ? ctrl.def.closedAngle + ctrl.def.openDelta : ctrl.def.closedAngle;
          onDoorHoverRef.current(`${ctrl.def.label} (${ctrl.isOpen ? 'Fermer' : 'Ouvrir'})`);
          requestRender();
          return;
        }
      }

      // 2. Check floor click
      const floorHits = raycaster.intersectObjects(house.floorMeshes, false);
      if (floorHits.length > 0) {
        const hit = floorHits[0];
        const clickedRoomId = hit.object.userData.roomId as RoomId | undefined;
        if (viewModeRef.current === 'walk') {
          walkState.camTransition = false;
          walkState.targetX = hit.point.x;
          walkState.targetZ = hit.point.z;
          requestRender();
        } else if (clickedRoomId) {
          onRoomClickEnterRef.current(clickedRoomId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Keyboard controls (WASD / ZQSD + Arrows)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys[e.code] = true;
      // Also support AZERTY layout when event.key is 'z'/'q' if browser maps differently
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
        requestRender();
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

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Resize listener
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // Exposed Imperative Actions for HUD
    actionsRef.current = {
      teleportToRoom: (roomId: RoomId) => {
        const room = ROOMS.find((r) => r.id === roomId);
        if (!room) return;
        const wx = planToWorldX(room.viewPoint.x);
        const wz = planToWorldZ(room.viewPoint.z);
        const lx = planToWorldX(room.viewPoint.lookAtX);
        const lz = planToWorldZ(room.viewPoint.lookAtZ);
        const dx = lx - wx;
        const dz = lz - wz;
        const targetYaw = Math.atan2(-dx, -dz);

        if (viewModeRef.current !== 'walk') {
          onViewModeChangeRef.current('walk');
        }
        walkState.targetX = null;
        walkState.targetZ = null;
        walkState.goalCamPos.set(wx, EYE_HEIGHT, wz);
        walkState.goalYaw = targetYaw;
        walkState.goalPitch = -0.07;
        walkState.camTransition = true;
        house.roofGroup.visible = true;
        orbit.enabled = false;
        camera.fov = 66;
        camera.updateProjectionMatrix();
        emitPose(true);
        requestRender();
      },
      setAllDoors: (open: boolean) => {
        for (const ctrl of house.doorControllers.values()) {
          ctrl.isOpen = open;
          ctrl.targetAngle = open ? ctrl.def.closedAngle + ctrl.def.openDelta : ctrl.def.closedAngle;
        }
        requestRender();
      },
      resetCamera: () => {
        if (viewModeRef.current === 'walk') {
          actionsRef.current?.teleportToRoom('entree');
        } else {
          syncModeAndCamera(false, true);
        }
      },
      kickRender: () => {
        requestRender();
      },
    };

    triggerSyncRef.current = (moveCamera: boolean) => syncModeAndCamera(false, moveCamera);

    // Initial render
    syncModeAndCamera(true, true);
    emitPose(true);
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      actionsRef.current = null;
      triggerSyncRef.current = null;
      orbit.removeEventListener('start', handleOrbitStart);
      orbit.removeEventListener('change', handleOrbitChange);
      orbit.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);

      ringGeo.dispose();
      ringMat.dispose();
      sketchEdgeGeos.forEach((g) => g.dispose());
      sketchEdgeMat.dispose();
      axisGeos.forEach((g) => g.dispose());
      axisMats.forEach((m) => m.dispose());
      clayMat.dispose();
      clayGlassMat.dispose();
      envTex.dispose();
      furniture.dispose();
      house.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [walkInputRef, actionsRef]);

  if (webglUnavailable) {
    return (
      <Software3DViewport
        viewMode={viewMode}
        showRoof={showRoof}
        lighting={lighting}
        renderStyle={renderStyle}
        walkInputRef={walkInputRef}
        actionsRef={actionsRef}
        onPoseUpdate={onPoseUpdate}
        onDoorHover={onDoorHover}
        onRoomClickEnter={onRoomClickEnter}
        onViewModeChange={onViewModeChange}
      />
    );
  }

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-stone-900 text-stone-100 z-50">
          <div className="max-w-md p-6 border border-stone-700 bg-stone-950 rounded-xl text-center">
            <h2 className="text-lg font-semibold mb-2">Contexte WebGL interrompu</h2>
            <p className="text-sm text-stone-400">
              Le rendu 3D est en cours de réinitialisation. Rechargez la page si le modèle ne réapparaît pas.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
