// components/TavleCanvas.tsx
'use client';

import React, { useRef, useCallback, useEffect, useState } from 'react';
import { Stage, Layer, Image, Circle, Line, Group, Text, Rect } from 'react-konva';
import useImage from 'use-image';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { usePanelStore, COMPONENT_DEFINITIONS } from '@/store/usePanelStore';
import type { ComponentInstance, Point, Wire } from '@/types/simulator';

// ─── Konstanter ───────────────────────────────────────────────────────────────

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 700;
const TERMINAL_RADIUS = 6;
const GRID_SIZE = 10;

const TERMINAL_COLOR_DEFAULT = '#4b5563';
const TERMINAL_COLOR_HOVER = '#3b82f6';
const TERMINAL_COLOR_ENERGIZED = '#f59e0b';

// ─── Hjælpefunktioner ─────────────────────────────────────────────────────────

function snapToGrid(value: number, gridSize = GRID_SIZE): number {
  return Math.round(value / gridSize) * gridSize;
}

function snapOrthogonal(mouse: Point, anchor: Point, useSnap: boolean): Point {
  if (!useSnap) return mouse;
  const dx = Math.abs(mouse.x - anchor.x);
  const dy = Math.abs(mouse.y - anchor.y);
  return dx > dy
    ? { x: snapToGrid(mouse.x), y: anchor.y }
    : { x: anchor.x, y: snapToGrid(mouse.y) };
}

function toKonvaPoints(path: Point[]): number[] {
  return path.flatMap((p) => [p.x, p.y]);
}

// ─── WireNode ─────────────────────────────────────────────────────────────────

function WireNode({
  wire,
  isSelected,
  onRightClick,
  onSingleClick,
}: {
  wire: Wire;
  isSelected: boolean;
  onRightClick: (wireId: string) => void;
  onSingleClick: (wireId: string) => void;
}) {
  const hint = wire.renderHint;
  const isEnergized = hint?.isEnergized ?? false;

  // PUNKT 2: Fysisk farve bruges altid som stroke — aldrig overskrevet
  const strokeColor = wire.properties.colorHex;
  const strokeWidth = isSelected ? 3 : 2;

  // Konva shadow-props til glow-effekt
  const shadowProps = isEnergized
    ? {
        shadowColor: hint?.glowColor ?? '#fbbf24',
        shadowBlur: hint?.glowRadius ?? 8,
        shadowOpacity: 0.9,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
      }
    : {};

  return (
    <Line
      points={toKonvaPoints(wire.path)}
      stroke={strokeColor}
      strokeWidth={isSelected ? strokeWidth + 1 : strokeWidth}
      lineCap="round"
      lineJoin="round"
      hitStrokeWidth={14}
      {...shadowProps}
      onClick={() => onSingleClick(wire.id)}
      onContextMenu={(e: KonvaEventObject<PointerEvent>) => {
        e.evt.preventDefault();
        onRightClick(wire.id);
      }}
    />
  );
}

// ─── ComponentNode ────────────────────────────────────────────────────────────

function ComponentNode({
  instance,
  isSimulating,
  energizedTerminalIds,
  onTerminalClick,
  onTerminalMouseEnter,
  onTerminalMouseLeave,
}: {
  instance: ComponentInstance;
  isSimulating: boolean;
  energizedTerminalIds: Set<string>;
  onTerminalClick: (terminalId: string, pos: Point) => void;
  onTerminalMouseEnter: (terminalId: string) => void;
  onTerminalMouseLeave: () => void;
}) {
  const def = COMPONENT_DEFINITIONS[instance.definitionId];
  const [img] = useImage(def?.imageUrl ?? '');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!def) return null;

  const isActivated = isSimulating && instance.state.energized;

  return (
    <Group x={instance.position.x} y={instance.position.y}>
      {/* Komponent-billede eller fallback */}
      {img ? (
        <Image
          image={img}
          width={def.width}
          height={def.height}
          shadowColor={isActivated ? '#22c55e' : undefined}
          shadowBlur={isActivated ? 10 : 0}
          shadowOpacity={isActivated ? 0.6 : 0}
        />
      ) : (
        <>
          <Rect
            width={def.width}
            height={def.height}
            fill={isActivated ? '#14532d' : '#1f2937'}
            stroke={isActivated ? '#22c55e' : '#374151'}
            strokeWidth={isActivated ? 1.5 : 1}
            cornerRadius={3}
            shadowColor={isActivated ? '#22c55e' : undefined}
            shadowBlur={isActivated ? 10 : 0}
            shadowOpacity={0.5}
          />
          <Text
            text={instance.label.split('_')[0]}
            fontSize={10}
            fill={isActivated ? '#86efac' : '#9ca3af'}
            width={def.width}
            align="center"
            y={def.height / 2 - 5}
            fontStyle="bold"
          />
        </>
      )}

      {/* Terminaler */}
      {instance.terminals.map((terminal) => {
        const isHovered = hoveredId === terminal.id;
        const isEnergized = isSimulating && energizedTerminalIds.has(terminal.id);

        return (
          <React.Fragment key={terminal.id}>
            <Circle
              x={terminal.offset.x}
              y={terminal.offset.y}
              radius={TERMINAL_RADIUS}
              fill={
                isEnergized
                  ? TERMINAL_COLOR_ENERGIZED
                  : isHovered
                  ? TERMINAL_COLOR_HOVER
                  : TERMINAL_COLOR_DEFAULT
              }
              stroke={isHovered ? '#93c5fd' : '#1f2937'}
              strokeWidth={1}
              opacity={isHovered ? 1 : 0.85}
              hitStrokeWidth={12}
              shadowColor={isEnergized ? '#f59e0b' : undefined}
              shadowBlur={isEnergized ? 6 : 0}
              shadowOpacity={0.8}
              onClick={() =>
                onTerminalClick(terminal.id, {
                  x: instance.position.x + terminal.offset.x,
                  y: instance.position.y + terminal.offset.y,
                })
              }
              onMouseEnter={() => {
                setHoveredId(terminal.id);
                onTerminalMouseEnter(terminal.id);
              }}
              onMouseLeave={() => {
                setHoveredId(null);
                onTerminalMouseLeave();
              }}
            />
            <Text
              x={terminal.offset.x + 9}
              y={terminal.offset.y - 5}
              text={terminal.label}
              fontSize={8}
              fill="#4b5563"
              listening={false}
            />
          </React.Fragment>
        );
      })}
    </Group>
  );
}

// ─── TavleCanvas ──────────────────────────────────────────────────────────────

export default function TavleCanvas() {
  const stageRef = useRef<Konva.Stage>(null);
  const [, setHoveredTerminalId] = useState<string | null>(null);

  const {
    panel,
    editor,
    simulationResult,
    setCursorPos,
    startWire,
    addWaypoint,
    completeWire,
    cancelWire,
    deleteWire,
    selectWire,
    setMode,
    toggleOrthogonalSnap,
  } = usePanelStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelWire();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cancelWire]);

  const getPointerPos = useCallback((): Point | null => {
    const pos = stageRef.current?.getPointerPosition();
    return pos ? { x: pos.x, y: pos.y } : null;
  }, []);

  const getSnappedPos = useCallback(
    (raw: Point): Point => {
      if (!editor.activeWire) return raw;
      const last = editor.activeWire.path[editor.activeWire.path.length - 1];
      return snapOrthogonal(raw, last, editor.orthogonalSnap);
    },
    [editor.activeWire, editor.orthogonalSnap]
  );

  const handleMouseMove = useCallback(() => {
    if (!editor.activeWire) return;
    const pos = getPointerPos();
    if (!pos) return;
    setCursorPos(getSnappedPos(pos));
  }, [editor.activeWire, getPointerPos, getSnappedPos, setCursorPos]);

  const handleStageClick = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      // Kun klik direkte på baggrunden tilføjer waypoint
      const clickedOnBackground =
        e.target === stageRef.current ||
        e.target.name() === 'background';
      if (!clickedOnBackground || !editor.activeWire) return;

      const pos = getPointerPos();
      if (!pos) return;
      addWaypoint(getSnappedPos(pos));
    },
    [editor.activeWire, addWaypoint, getSnappedPos, getPointerPos]
  );

  const handleTerminalClick = useCallback(
    (terminalId: string, terminalPos: Point) => {
      if (!editor.activeWire) {
        startWire(terminalId, terminalPos);
      } else {
        completeWire(terminalId, terminalPos);
      }
    },
    [editor.activeWire, startWire, completeWire]
  );

  // FIX: wire.toTerminalId kan være undefined — filtrer dem fra til energiserings-check
  const energizedTerminalIds =
    simulationResult?.energizedTerminalIds ?? new Set<string>();

  const isWireEnergized = useCallback(
    (wire: Wire): boolean => {
      if (!wire.toTerminalId) return false;            // ← undefined-guard
      return (
        energizedTerminalIds.has(wire.fromTerminalId) &&
        energizedTerminalIds.has(wire.toTerminalId)    // ← nu garanteret string
      );
    },
    [energizedTerminalIds]
  );

  // Preview-ledning under tegning
  const previewPath: Point[] | null =
    editor.activeWire && editor.cursorPos
      ? [...editor.activeWire.path, editor.cursorPos]
      : editor.activeWire?.path ?? null;

  const isSimulating = editor.mode === 'simulate';

  return (
    <div
      className="relative w-full h-full bg-[#070a0f]"
      style={{ cursor: editor.activeWire ? 'crosshair' : 'default' }}
    >
      {/* Toolbar */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 bg-[#0f1117] border border-[#1f2937] rounded-md p-1">
        {(
          [
            { id: 'select', label: 'Vælg' },
            { id: 'wiring', label: 'Ledning' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setMode(item.id)}
            className={`px-3 py-1 text-[11px] font-mono rounded transition-all ${
              editor.mode === item.id
                ? 'bg-[#1d4ed8] text-white'
                : 'text-[#6b7280] hover:text-[#9ca3af] hover:bg-[#1a1f2e]'
            }`}
          >
            {item.label}
          </button>
        ))}

        <div className="w-px h-4 bg-[#1f2937]" />

        <button
          onClick={toggleOrthogonalSnap}
          className={`px-3 py-1 text-[11px] font-mono rounded transition-all ${
            editor.orthogonalSnap
              ? 'bg-[#064e3b] text-[#34d399]'
              : 'text-[#4b5563] hover:text-[#6b7280]'
          }`}
          title="90° orthogonal snap"
        >
          ⊢ 90°
        </button>
      </div>

      {/* Hjælpetekst */}
      <div className="absolute bottom-2 left-3 z-10 text-[10px] font-mono text-[#374151] tracking-wider">
        {editor.activeWire
          ? 'Klik → waypoint · Klemme → afslut · ESC → annuller'
          : 'Højreklik på ledning → slet'}
      </div>

      <Stage
        ref={stageRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        onMouseMove={handleMouseMove}
        onClick={handleStageClick}
      >
        <Layer>
          {/* Baggrund */}
          <Rect
            name="background"
            x={0}
            y={0}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            fill="#070a0f"
          />

          {/* Grid */}
          {Array.from({ length: Math.ceil(CANVAS_WIDTH / GRID_SIZE) }).map(
            (_, i) => (
              <Line
                key={`vg${i}`}
                points={[i * GRID_SIZE, 0, i * GRID_SIZE, CANVAS_HEIGHT]}
                stroke="#0f1520"
                strokeWidth={0.5}
                listening={false}
              />
            )
          )}
          {Array.from({ length: Math.ceil(CANVAS_HEIGHT / GRID_SIZE) }).map(
            (_, i) => (
              <Line
                key={`hg${i}`}
                points={[0, i * GRID_SIZE, CANVAS_WIDTH, i * GRID_SIZE]}
                stroke="#0f1520"
                strokeWidth={0.5}
                listening={false}
              />
            )
          )}

          {/* Færdige ledninger */}
          {panel.wires.map((wire) => (
            <WireNode
              key={wire.id}
              wire={wire}
              isSelected={editor.selectedWireId === wire.id}
              onRightClick={deleteWire}
              onSingleClick={selectWire}
            />
          ))}

          {/* Preview-ledning */}
          {previewPath && previewPath.length >= 2 && (
            <Line
              points={toKonvaPoints(previewPath)}
              stroke="#3b82f6"
              strokeWidth={1.5}
              dash={[6, 5]}
              lineCap="round"
              listening={false}
              opacity={0.7}
            />
          )}

          {/* Komponenter */}
          {panel.components.map((instance) => (
            <ComponentNode
              key={instance.instanceId}
              instance={instance}
              isSimulating={isSimulating}
              energizedTerminalIds={energizedTerminalIds}
              onTerminalClick={handleTerminalClick}
              onTerminalMouseEnter={setHoveredTerminalId}
              onTerminalMouseLeave={() => setHoveredTerminalId(null)}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
}