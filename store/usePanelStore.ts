// store/usePanelStore.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { v4 as uuidv4 } from 'uuid';
import type {
  ComponentInstance,
  ComponentDefinition,
  Wire,
  Point,
  EditorState,
  SimulationResult,
} from '@/types/simulator';
import { runSimulation } from '@/lib/netlistSolver';

// ─── Komponent-bibliotek ──────────────────────────────────────────────────────

export const COMPONENT_DEFINITIONS: Record<string, ComponentDefinition> = {
  terminal_block: {
    definitionId: 'terminal_block',
    displayName: 'Rækkeklemme 2.5mm²',
    imageUrl: '/assets/components/terminal_block.png',
    width: 40,
    height: 60,
    terminalLayout: [
      { label: '1', offset: { x: 20, y: 8 } },
      { label: '2', offset: { x: 20, y: 52 } },
    ],
    internalConnections: [{ from: '1', to: '2', type: 'wire' }],
  },
  pushbutton_no: {
    definitionId: 'pushbutton_no',
    displayName: 'Trykknap NO (S1)',
    imageUrl: '/assets/components/pushbutton_no.png',
    width: 50,
    height: 50,
    terminalLayout: [
      { label: '13', offset: { x: 15, y: 10 } },
      { label: '14', offset: { x: 35, y: 10 } },
    ],
    internalConnections: [
      { from: '13', to: '14', type: 'NO', controlledBy: 'self' },
    ],
  },
  pushbutton_nc: {
    definitionId: 'pushbutton_nc',
    displayName: 'Stopknap NC (S0)',
    imageUrl: '/assets/components/pushbutton_nc.png',
    width: 50,
    height: 50,
    terminalLayout: [
      { label: '11', offset: { x: 15, y: 10 } },
      { label: '12', offset: { x: 35, y: 10 } },
    ],
    internalConnections: [
      { from: '11', to: '12', type: 'NC', controlledBy: 'self' },
    ],
  },
  contactor_lc1d09: {
    definitionId: 'contactor_lc1d09',
    displayName: 'Kontaktor LC1D09 (K1)',
    imageUrl: '/assets/components/contactor_lc1d09.png',
    width: 60,
    height: 120,
    terminalLayout: [
      { label: 'A1', offset: { x: 15, y: 10 } },
      { label: 'A2', offset: { x: 45, y: 10 } },
      { label: '13', offset: { x: 10, y: 60 } },
      { label: '14', offset: { x: 10, y: 80 } },
    ],
    internalConnections: [
      { from: 'A1', to: 'A2', type: 'coil', controlledBy: 'self' },
      { from: '13', to: '14', type: 'NO', controlledBy: 'self' },
    ],
  },
  power_supply_24v: {
    definitionId: 'power_supply_24v',
    displayName: '24V DC Strømforsyning',
    imageUrl: '/assets/components/psu_24v.png',
    width: 60,
    height: 100,
    terminalLayout: [
      { label: 'L+', offset: { x: 15, y: 85 } },
      { label: 'N',  offset: { x: 45, y: 85 } },
    ],
    internalConnections: [],
  },
  // ── NY: Signallampe ──────────────────────────────────────────────────────────
  indicator_lamp: {
    definitionId: 'indicator_lamp',
    displayName: 'Signallampe (H1)',
    imageUrl: '/assets/components/indicator_lamp.png',
    width: 44,
    height: 44,
    terminalLayout: [
      { label: 'X1', offset: { x: 22, y: 6 } },   // + terminal (top)
      { label: 'X2', offset: { x: 22, y: 38 } },  // - terminal (bund)
    ],
    internalConnections: [
      // Opfører sig som en last (coil): strøm kan passere, og solveren
      // registrerer komponenten som energiseret når begge terminaler har spænding
      { from: 'X1', to: 'X2', type: 'coil', controlledBy: 'self' },
    ],
  },
};

// ─── Level-system ─────────────────────────────────────────────────────────────

export interface LevelDefinition {
  id: number;
  title: string;
  subtitle: string;
  description: string;
  hint: string;
  requiredComponents: string[];   // definitionIds der skal bruges
  badge: string;                  // Emoji-ikon til kortet
}

export const LEVELS: LevelDefinition[] = [
  {
    id: 1,
    title: 'Direkte Start',
    subtitle: 'Opgave 1 af 5',
    badge: '⚡',
    description:
      'Forbind strømforsyningens L+ gennem startknappen (S1 — NO) til kontaktorens spole (K1 A1). Returner fra A2 til N. Kontaktoren skal trække, når du trykker S1.',
    hint: 'Husk: S1 er normalt åben (NO). Strømkredsen er: L+ → S1(13→14) → K1(A1→A2) → N',
    requiredComponents: ['power_supply_24v', 'pushbutton_no', 'contactor_lc1d09'],
  },
  {
    id: 2,
    title: 'Stopknap i Serie',
    subtitle: 'Opgave 2 af 5',
    badge: '🛑',
    description:
      'Udvid kredsløbet med en stopknap (S0 — NC) i serie før S1. S0 skal afbryde kredsløbet, selv om S1 holdes inde. Prioritér sikkerheden: stop altid før start.',
    hint: 'Seriekobling: L+ → S0(11→12) → S1(13→14) → K1(A1→A2) → N. S0 er normalt lukket (NC).',
    requiredComponents: ['power_supply_24v', 'pushbutton_nc', 'pushbutton_no', 'contactor_lc1d09'],
  },
  {
    id: 3,
    title: 'Driftsindikator',
    subtitle: 'Opgave 3 af 5',
    badge: '💡',
    description:
      'Tilslut en signallampe (H1) parallelt med K1\'s spole (A1–A2). Lampen skal lyse præcis når kontaktoren er aktiv — og slukke når S1 slippes.',
    hint: 'Parallel: Tag en aftapning fra knuden mellem S1(14) og K1(A1). Forbind H1(X1→X2) parallelt med K1(A1→A2).',
    requiredComponents: ['power_supply_24v', 'pushbutton_no', 'contactor_lc1d09', 'indicator_lamp'],
  },
  {
    id: 4,
    title: 'Selvhold',
    subtitle: 'Opgave 4 af 5',
    badge: '🔁',
    description:
      'Byg et selvholdskredsløb: S1 starter K1, og K1\'s hjælpekontakt (13/14) holder spolen energiseret, selv efter S1 slippes. S0 stopper maskinen.',
    hint: 'Parallel med S1: Forbind K1(13→14) parallelt med S1(13→14). S0 i serie afbryder hele grenen.',
    requiredComponents: ['power_supply_24v', 'pushbutton_nc', 'pushbutton_no', 'contactor_lc1d09'],
  },
  {
    id: 5,
    title: 'Selvhold med Driftslampe',
    subtitle: 'Opgave 5 af 5',
    badge: '🏆',
    description:
      'Det komplette anlæg: Selvhold (S0, S1, K1 13/14) kombineret med en signallampe (H1) parallelt med K1\'s spole. Anlægget starter, holder sig selv kørende, og lampens gløder så længe det kører.',
    hint: 'Kombiner opgave 3 og 4. Selvhold-grenen styrer K1, og H1 sidder parallelt med spolen.',
    requiredComponents: [
      'power_supply_24v',
      'pushbutton_nc',
      'pushbutton_no',
      'contactor_lc1d09',
      'indicator_lamp',
    ],
  },
];

// ─── Store interface ───────────────────────────────────────────────────────────

interface PanelState {
  components: ComponentInstance[];
  wires: Wire[];
}

interface SimulatorStore {
  panel: PanelState;
  editor: EditorState;
  simulationResult: SimulationResult | null;

  // Level-state
  currentLevelIndex: number;
  setLevel: (index: number) => void;

  // Editor
  setMode: (mode: EditorState['mode']) => void;
  setCursorPos: (pos: Point | null) => void;
  toggleOrthogonalSnap: () => void;

  // Komponenter
  placeComponent: (definitionId: string, position: Point) => void;
  toggleComponentState: (instanceId: string) => void;

  // Wire
  startWire: (fromTerminalId: string, startPoint: Point) => void;
  addWaypoint: (point: Point) => void;
  completeWire: (toTerminalId: string, endPoint: Point) => void;
  cancelWire: () => void;
  deleteWire: (wireId: string) => void;
  selectWire: (wireId: string | null) => void;

  // Simulation
  triggerSimulation: (sourcePlusId: string, sourceMinusId: string) => void;
  resetSimulation: () => void;
}

const defaultEditorState: EditorState = {
  mode: 'select',
  activeWire: null,
  selectedWireId: null,
  cursorPos: null,
  orthogonalSnap: true,
  gridSize: 10,
};

// ─── Store ────────────────────────────────────────────────────────────────────

export const usePanelStore = create<SimulatorStore>()(
  immer((set, get) => ({
    panel: { components: [], wires: [] },
    editor: defaultEditorState,
    simulationResult: null,
    currentLevelIndex: 0,

    // ── Levels ───────────────────────────────────────────────────────────────

    setLevel: (index) =>
      set((s) => {
        s.currentLevelIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
        // Ryd tavlen og simulering ved levelskift
        s.panel.components = [];
        s.panel.wires = [];
        s.simulationResult = null;
        s.editor = { ...defaultEditorState };
      }),

    // ── Editor ───────────────────────────────────────────────────────────────

    setMode: (mode) =>
      set((s) => {
        s.editor.mode = mode;
        s.editor.activeWire = null;
        s.editor.cursorPos = null;
      }),

    setCursorPos: (pos) =>
      set((s) => { s.editor.cursorPos = pos; }),

    toggleOrthogonalSnap: () =>
      set((s) => { s.editor.orthogonalSnap = !s.editor.orthogonalSnap; }),

    // ── Komponenter ──────────────────────────────────────────────────────────

    placeComponent: (definitionId, position) =>
      set((s) => {
        const def = COMPONENT_DEFINITIONS[definitionId];
        if (!def) return;

        const instanceId = `${definitionId}_${uuidv4().slice(0, 4)}`;
        const isManual =
          definitionId === 'pushbutton_no' || definitionId === 'pushbutton_nc';

        s.panel.components.push({
          instanceId,
          definitionId,
          label: instanceId,
          position,
          terminals: def.terminalLayout.map((t) => ({
            id: `${instanceId}_${t.label}`,
            label: t.label,
            offset: t.offset,
          })),
          state: { energized: false, faulted: false },
          manuallyControlled: isManual,
        });
      }),

    toggleComponentState: (instanceId) =>
      set((s) => {
        const comp = s.panel.components.find((c) => c.instanceId === instanceId);
        if (!comp?.manuallyControlled) return;
        comp.state.energized = !comp.state.energized;
      }),

    // ── Wire ─────────────────────────────────────────────────────────────────

    startWire: (fromTerminalId, startPoint) =>
      set((s) => {
        s.editor.mode = 'wiring';
        s.editor.activeWire = { fromTerminalId, path: [startPoint] };
      }),

    addWaypoint: (point) =>
      set((s) => { s.editor.activeWire?.path.push(point); }),

    completeWire: (toTerminalId, endPoint) =>
      set((s) => {
        if (!s.editor.activeWire) return;
        const { fromTerminalId, path } = s.editor.activeWire;
        if (fromTerminalId === toTerminalId) {
          s.editor.activeWire = null;
          return;
        }
        s.panel.wires.push({
          id: uuidv4(),
          fromTerminalId,
          toTerminalId,
          path: [...path, endPoint],
          properties: { colorHex: '#e5e7eb', crossSection: 1.5 },
        });
        s.editor.activeWire = null;
        s.editor.mode = 'select';
      }),

    cancelWire: () =>
      set((s) => {
        s.editor.activeWire = null;
        s.editor.mode = 'select';
      }),

    deleteWire: (wireId) =>
      set((s) => {
        s.panel.wires = s.panel.wires.filter((w) => w.id !== wireId);
        if (s.editor.selectedWireId === wireId) s.editor.selectedWireId = null;
      }),

    selectWire: (wireId) =>
      set((s) => { s.editor.selectedWireId = wireId; }),

    // ── Simulation ───────────────────────────────────────────────────────────

    triggerSimulation: (sourcePlusId, sourceMinusId) => {
      const { panel } = get();
      const result = runSimulation(
        panel.wires,
        panel.components,
        COMPONENT_DEFINITIONS,
        sourcePlusId,
        sourceMinusId
      );
      set((s) => {
        s.simulationResult = result;
        s.editor.mode = 'simulate';

        // Glow hints på ledninger
        for (const wire of s.panel.wires) {
          if (!wire.toTerminalId) continue;
          const isEnergized =
            result.energizedTerminalIds.has(wire.fromTerminalId) &&
            result.energizedTerminalIds.has(wire.toTerminalId);
          wire.renderHint = {
            isEnergized,
            glowColor: '#fbbf24',
            glowRadius: isEnergized ? 8 : 0,
          };
        }

        // Opdater ikke-manuelle komponent-states
        for (const comp of s.panel.components) {
          if (!comp.manuallyControlled) {
            comp.state.energized = result.activatedInstanceIds.has(comp.instanceId);
          }
        }
      });
    },

    resetSimulation: () =>
      set((s) => {
        s.simulationResult = null;
        s.editor.mode = 'select';
        for (const wire of s.panel.wires) {
          wire.renderHint = undefined;
        }
        for (const comp of s.panel.components) {
          if (!comp.manuallyControlled) {
            comp.state.energized = false;
            comp.state.faulted = false;
          }
        }
      }),
  }))
);