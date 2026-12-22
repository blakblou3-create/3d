import React from 'react';
import { PLAN_DEPTH, PLAN_WIDTH, RoomId, ROOMS, WALLS, WINDOWS } from '../data/floorplan';

interface MiniMapProps {
  planX: number;
  planZ: number;
  yaw: number;
  activeRoomId: RoomId;
  onSelectRoom: (id: RoomId) => void;
  showVisitor: boolean;
}

export const MiniMap: React.FC<MiniMapProps> = ({
  planX,
  planZ,
  yaw,
  activeRoomId,
  onSelectRoom,
  showVisitor,
}) => {
  // SVG viewBox covers -0.6..14.8 in X, -0.6..11.0 in Z
  const vbX = -0.6;
  const vbY = -0.6;
  const vbW = PLAN_WIDTH + 1.2;
  const vbH = PLAN_DEPTH + 1.2;

  // Visitor forward vector in plan space: (-sin(yaw), -cos(yaw))
  const dirX = -Math.sin(yaw);
  const dirZ = -Math.cos(yaw);
  const angleDeg = (Math.atan2(dirZ, dirX) * 180) / Math.PI;

  return (
    <div className="w-[244px] bg-stone-950/92 border border-stone-700/80 rounded-lg p-2.5 shadow-xl">
      <div className="flex items-center justify-between text-[11px] text-stone-400 mb-1.5 px-0.5">
        <span className="font-medium text-stone-200">Plan interactif</span>
        <span>Cliquer une pièce</span>
      </div>
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Plan interactif de la maison"
      >
        {/* Room hit areas */}
        {ROOMS.filter((r) => r.id !== 'exterieur').map((room) => {
          const isActive = room.id === activeRoomId;
          const fill = isActive
            ? '#b45309'
            : room.floorType === 'concrete'
              ? '#292524'
              : room.floorType === 'parquet'
                ? '#3b332b'
                : room.floorType === 'mosaic'
                  ? '#2f353b'
                  : '#32302d';

          return (
            <g
              key={room.id}
              onClick={() => onSelectRoom(room.id)}
              className="cursor-pointer transition-opacity hover:opacity-90"
            >
              {room.bounds.map((b, i) => (
                <rect
                  key={i}
                  x={b.x1}
                  y={b.z1}
                  width={b.x2 - b.x1}
                  height={b.z2 - b.z1}
                  fill={fill}
                  fillOpacity={isActive ? 0.65 : 0.85}
                />
              ))}
              <text
                x={room.viewPoint.x}
                y={room.viewPoint.z}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isActive ? '#fef3c7' : '#d6d3d1'}
                fontSize={room.id === 'wc' || room.id === 'cellier' ? '0.42' : '0.48'}
                fontWeight={isActive ? '700' : '500'}
                pointerEvents="none"
              >
                {room.shortName}
              </text>
            </g>
          );
        })}

        {/* Walls */}
        {WALLS.filter((w) => (w.baseY ?? 0) < 1.0).map((w) => (
          <line
            key={w.id}
            x1={w.x1}
            y1={w.z1}
            x2={w.x2}
            y2={w.z2}
            stroke={w.isExterior ? '#f5f5f4' : '#a8a29e'}
            strokeWidth={w.isExterior ? 0.24 : 0.1}
            strokeLinecap="square"
            pointerEvents="none"
          />
        ))}

        {/* Windows */}
        {WINDOWS.map((win) => (
          <line
            key={win.id}
            x1={win.x1}
            y1={win.z1}
            x2={win.x2}
            y2={win.z2}
            stroke="#38bdf8"
            strokeWidth={0.14}
            pointerEvents="none"
          />
        ))}

        {/* Live Visitor Marker + Field of View Cone */}
        {showVisitor && (
          <g transform={`translate(${planX}, ${planZ}) rotate(${angleDeg})`} pointerEvents="none">
            <path d="M 0 0 L 1.7 -0.85 A 1.9 1.9 0 0 1 1.7 0.85 Z" fill="#f59e0b" fillOpacity="0.28" />
            <circle cx={0} cy={0} r={0.28} fill="#f59e0b" stroke="#1c1917" strokeWidth={0.09} />
          </g>
        )}
      </svg>
    </div>
  );
};
