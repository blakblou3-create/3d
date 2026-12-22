import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Compass,
  DoorOpen,
  Eye,
  Footprints,
  Home,
  Layers,
  Map as MapIcon,
  Moon,
  PenTool,
  RotateCcw,
  Sun,
  Sunrise,
  X,
} from 'lucide-react';
import { RoomId, ROOMS } from './data/floorplan';
import {
  HouseViewport,
  HouseViewportActions,
  LightingPreset,
  RenderStyle,
  ViewMode,
  VisitorPose,
  WalkInputState,
} from './components/HouseViewport';
import { MiniMap } from './components/MiniMap';

const TOTAL_HABITABLE_SQM = 112.3;

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('orbit');
  const [showRoof, setShowRoof] = useState(false);
  const [doorsOpen, setDoorsOpen] = useState(true);
  const [lighting, setLighting] = useState<LightingPreset>('noon');
  const [renderStyle, setRenderStyle] = useState<RenderStyle>('sketchup');
  const [hudHidden, setHudHidden] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [showOriginalPlan, setShowOriginalPlan] = useState(false);
  const [hoveredDoor, setHoveredDoor] = useState<string | null>(null);

  const [pose, setPose] = useState<VisitorPose>({
    planX: 9.0,
    planZ: 6.15,
    yaw: -0.68,
    room: ROOMS[0],
  });

  const walkInputRef = useRef<WalkInputState>({ forward: 0, strafe: 0, turn: 0 });
  const actionsRef = useRef<HouseViewportActions | null>(null);

  const handleSelectRoom = useCallback((roomId: RoomId) => {
    actionsRef.current?.teleportToRoom(roomId);
  }, []);

  const handleToggleDoors = useCallback(() => {
    setDoorsOpen((prev) => {
      const next = !prev;
      actionsRef.current?.setAllDoors(next);
      return next;
    });
  }, []);

  // Keyboard shortcut 'H' to toggle Cinema / Zen HUD
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') {
        setHudHidden((prev) => !prev);
      } else if (e.key === 'Escape' && showOriginalPlan) {
        setShowOriginalPlan(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showOriginalPlan]);

  const setWalkControl = (key: keyof WalkInputState, val: number) => {
    walkInputRef.current[key] = val;
    if (val !== 0) {
      actionsRef.current?.kickRender();
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-stone-950 text-stone-100">
      {/* Full-Viewport 3D Architectural Canvas */}
      <HouseViewport
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        showRoof={showRoof}
        lighting={lighting}
        renderStyle={renderStyle}
        walkInputRef={walkInputRef}
        actionsRef={actionsRef}
        onPoseUpdate={setPose}
        onDoorHover={setHoveredDoor}
        onRoomClickEnter={handleSelectRoom}
      />

      {/* Top-Left Minimal Architectural Readout */}
      <header
        className={`pointer-events-none absolute top-4 left-4 z-20 transition-all duration-200 ${
          hudHidden ? '-translate-y-4 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="pointer-events-auto bg-stone-950/92 border border-stone-700/80 rounded-lg px-4 py-3 shadow-xl max-w-md">
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-display text-sm font-semibold tracking-tight text-stone-100 whitespace-nowrap">
              Maison en L · 3 Chambres & Garage
            </h1>
            <span className="font-mono-num text-xs text-stone-400 whitespace-nowrap">
              {TOTAL_HABITABLE_SQM.toFixed(1)} m² hab.
            </span>
          </div>

          <div className="mt-1.5 flex items-baseline gap-2 text-xs">
            <span className="font-semibold text-amber-400 whitespace-nowrap">
              {viewMode === 'walk' ? pose.room.name : 'Vue globale du modèle'}
            </span>
            {viewMode === 'walk' && pose.room.id !== 'exterieur' && (
              <>
                <span className="text-stone-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-num text-stone-300 whitespace-nowrap">
                  {pose.room.areaSqm.toFixed(1)} m²
                </span>
              </>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-stone-400 truncate">
            {viewMode === 'walk'
              ? pose.room.details
              : renderStyle === 'sketchup'
              ? 'Style SketchUp · Arêtes encrées · Béton brut, pin clair & lin blanc'
              : renderStyle === 'clay'
              ? 'Style Croquis blanc · Maquette papier & lignes d’architecture'
              : 'Rendu réaliste · Béton brut · Pin clair · Lin blanc · Lumière douce'}
          </p>

          <div className="mt-2.5 pt-2 border-t border-stone-800 flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setShowMiniMap((v) => !v)}
              className="inline-flex items-center gap-1.5 text-stone-300 hover:text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{showMiniMap ? 'Masquer plan 2D' : 'Plan 2D'}</span>
            </button>
            <span className="text-stone-700" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setShowOriginalPlan(true)}
              className="inline-flex items-center gap-1.5 text-stone-300 hover:text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Plan d’origine</span>
            </button>
            <span className="text-stone-700" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => actionsRef.current?.resetCamera()}
              className="inline-flex items-center gap-1.5 text-stone-300 hover:text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
              title="Réinitialiser la caméra"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Recentrage</span>
            </button>
          </div>
        </div>
      </header>

      {/* Top-Right Interactive 2D Mini-Map */}
      {showMiniMap && !hudHidden && (
        <aside className="hidden sm:block absolute top-4 right-4 z-20">
          <MiniMap
            planX={pose.planX}
            planZ={pose.planZ}
            yaw={pose.yaw}
            activeRoomId={viewMode === 'walk' ? pose.room.id : 'exterieur'}
            onSelectRoom={handleSelectRoom}
            showVisitor={viewMode === 'walk'}
          />
        </aside>
      )}

      {/* Subtle Door Interaction Prompt */}
      {hoveredDoor && !hudHidden && (
        <div className="pointer-events-none fixed bottom-36 left-1/2 -translate-x-1/2 z-20 bg-stone-950/95 border border-amber-500/60 text-amber-300 text-xs font-medium px-3 py-1.5 rounded-md shadow-lg whitespace-nowrap">
          Cliquer : {hoveredDoor}
        </div>
      )}

      {/* Compact On-Screen Walk Pad (Bottom-Right, Walk Mode Only) */}
      {viewMode === 'walk' && !hudHidden && (
        <div
          className="hidden md:flex flex-col items-center gap-1 absolute bottom-5 right-5 z-20 bg-stone-950/90 border border-stone-700/80 rounded-lg p-2 shadow-xl"
          aria-label="Contrôles de déplacement"
        >
          <button
            type="button"
            onPointerDown={() => setWalkControl('forward', 1)}
            onPointerUp={() => setWalkControl('forward', 0)}
            onPointerLeave={() => setWalkControl('forward', 0)}
            className="w-8 h-8 flex items-center justify-center rounded bg-stone-800 hover:bg-stone-700 active:bg-amber-600 text-stone-200 transition-colors cursor-pointer"
            title="Avancer (Z / W / ↑)"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onPointerDown={() => setWalkControl('turn', 1)}
              onPointerUp={() => setWalkControl('turn', 0)}
              onPointerLeave={() => setWalkControl('turn', 0)}
              className="w-8 h-8 flex items-center justify-center rounded bg-stone-800 hover:bg-stone-700 active:bg-amber-600 text-stone-200 transition-colors cursor-pointer"
              title="Pivoter à gauche (←)"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onPointerDown={() => setWalkControl('forward', -1)}
              onPointerUp={() => setWalkControl('forward', 0)}
              onPointerLeave={() => setWalkControl('forward', 0)}
              className="w-8 h-8 flex items-center justify-center rounded bg-stone-800 hover:bg-stone-700 active:bg-amber-600 text-stone-200 transition-colors cursor-pointer"
              title="Reculer (S / ↓)"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onPointerDown={() => setWalkControl('turn', -1)}
              onPointerUp={() => setWalkControl('turn', 0)}
              onPointerLeave={() => setWalkControl('turn', 0)}
              className="w-8 h-8 flex items-center justify-center rounded bg-stone-800 hover:bg-stone-700 active:bg-amber-600 text-stone-200 transition-colors cursor-pointer"
              title="Pivoter à droite (→)"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(1080px,96vw)] transition-transform duration-250 ease-out ${
          hudHidden ? 'translate-y-[calc(100%+18px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setHudHidden((h) => !h)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-md bg-stone-950/92 border border-stone-700/80 text-[11px] font-medium text-stone-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {hudHidden ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Afficher les contrôles (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Masquer (H)</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Body */}
        <div className="bg-stone-950/94 border border-stone-700/80 rounded-xl px-3.5 py-2.5 shadow-2xl">
          {/* Row 1: Room Quick-Visit Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 border-b border-stone-800/90">
            <span className="text-[11px] font-medium text-stone-400 mr-1 whitespace-nowrap shrink-0">
              Entrer dans :
            </span>
            {ROOMS.map((room) => {
              const active = viewMode === 'walk' && pose.room.id === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleSelectRoom(room.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-900 text-stone-300 hover:bg-stone-800 hover:text-white border border-stone-800'
                  }`}
                >
                  {room.shortName}
                </button>
              );
            })}
          </div>

          {/* Row 2: View Modes, Architectural Toggles & Lighting */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Camera View Modes */}
            <div className="flex items-center gap-1 bg-stone-900 p-0.5 rounded-lg border border-stone-800">
              <button
                type="button"
                onClick={() => setViewMode('walk')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'walk' ? 'bg-stone-100 text-stone-950' : 'text-stone-300 hover:text-white'
                }`}
              >
                <Footprints className="w-3.5 h-3.5" />
                <span>Visite intérieure</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('orbit')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'orbit' ? 'bg-stone-100 text-stone-950' : 'text-stone-300 hover:text-white'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Maquette 3D</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('plan')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'plan' ? 'bg-stone-100 text-stone-950' : 'text-stone-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Vue dessus</span>
              </button>
            </div>

            {/* Render Style Switcher (SketchUp / Croquis / Rendu) */}
            <div className="flex items-center gap-0.5 bg-stone-900 p-0.5 rounded-lg border border-stone-800">
              <button
                type="button"
                onClick={() => setRenderStyle('sketchup')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  renderStyle === 'sketchup'
                    ? 'bg-sky-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
                title="Style SketchUp couleur avec arêtes encrées et axes RGB"
              >
                <PenTool className="w-3 h-3" />
                <span>SketchUp</span>
              </button>
              <button
                type="button"
                onClick={() => setRenderStyle('clay')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  renderStyle === 'clay'
                    ? 'bg-stone-100 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
                title="Style croquis maquette blanche (lignes noires sur papier)"
              >
                <span>Croquis</span>
              </button>
              <button
                type="button"
                onClick={() => setRenderStyle('realistic')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  renderStyle === 'realistic'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
                title="Rendu matériaux doux sans traits noirs"
              >
                <span>Rendu</span>
              </button>
            </div>

            {/* Doors, Roof & Lighting Presets */}
            <div className="flex items-center gap-2">
              {viewMode !== 'walk' && (
                <button
                  type="button"
                  onClick={() => setShowRoof((r) => !r)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showRoof
                      ? 'bg-amber-600/20 border-amber-500/60 text-amber-300'
                      : 'bg-stone-900 border-stone-800 text-stone-300 hover:text-white'
                  }`}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>{showRoof ? 'Toiture : ON' : 'Sans toit'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleDoors}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  doorsOpen
                    ? 'bg-stone-900 border-stone-700 text-stone-200 hover:bg-stone-800'
                    : 'bg-amber-600/20 border-amber-500/60 text-amber-300'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>{doorsOpen ? 'Portes ouvertes' : 'Portes fermées'}</span>
              </button>

              <div className="flex items-center gap-0.5 bg-stone-900 p-0.5 rounded-lg border border-stone-800">
                <button
                  type="button"
                  onClick={() => setLighting('morning')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    lighting === 'morning' ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
                  }`}
                  title="Lumière du matin"
                >
                  <Sunrise className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLighting('noon')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    lighting === 'noon' ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
                  }`}
                  title="Lumière du jour douce"
                >
                  <Sun className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLighting('evening')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    lighting === 'evening' ? 'bg-amber-500 text-stone-950' : 'text-stone-400 hover:text-white'
                  }`}
                  title="Éclairage de soirée"
                >
                  <Moon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsed Floating Re-open Button (when HUD is hidden) */}
      {hudHidden && (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-950/90 border border-stone-700 text-xs font-medium text-stone-200 hover:text-white shadow-xl cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
          <span>Afficher les contrôles (H)</span>
        </button>
      )}

      {/* Original Floorplan Blueprint Modal */}
      {showOriginalPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setShowOriginalPlan(false)}
        >
          <div
            className="relative max-w-4xl w-full bg-stone-950 border border-stone-700 rounded-xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-stone-100">
                  Plan d’architecte d’origine
                </h2>
                <p className="text-xs text-stone-400">
                  Maison en L · 3 chambres · Suite parentale · Garage · Cellier
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOriginalPlan(false)}
                className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Fermer le plan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white rounded-lg overflow-hidden">
              <img
                src="/assets/aistudio/plan-maison-en-L-garage-3-chambres_cf00c8b5.webp"
                alt="Plan d'architecte original de la maison en L avec garage et 3 chambres"
                className="w-full max-h-[75vh] object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
