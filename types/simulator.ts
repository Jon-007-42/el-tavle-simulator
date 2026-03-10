// types/simulator.ts

export interface Point {
  x: number;
  y: number;
}

export interface Terminal {
  id: string;         // Globalt unikt: "K1_A1"
  label: string;      // IEC-label: "13", "A1"
  offset: Point;      // Relativt til komponentens (x,y)
  netId?: string;     // Udfyldes af solver
}

export interface InternalConnection {
  from: string;       // Terminal label
  to: string;         // Terminal label
  type: 'NO' | 'NC' | 'coil' | 'wire';
  controlledBy?: 'self' | string;
}

export interface ComponentDefinition {
  definitionId: string;
  displayName: string;
  imageUrl: string;
  width: number;
  height: number;
  terminalLayout: Omit<Terminal, 'id'>[];
  internalConnections: InternalConnection[];
}

export interface ComponentInstance {
  instanceId: string;
  definitionId: string;
  label: string;
  position: Point;
  terminals: Terminal[];
  state: {
    energized: boolean;
    faulted: boolean;
  };
  /**
   * PUNKT 1 — Manuelle knapper (S1, S0 osv.)
   * Hvis true: state.energized sættes af spilleren via Feltudstyr-UI'et.
   * Solveren læser state.energized på nøjagtigt samme måde som for spoler —
   * den skelner ikke. Det er UI-laget der er anderledes, ikke solveren.
   */
  manuallyControlled: boolean;
}

export interface Wire {
  id: string;
  fromTerminalId: string;
  /**
   * PUNKT 3 — Løse ledninger (fremtidigt scope)
   * Optional: en ledning kan "hænge løst" uden at være tilsluttet endnu.
   * Solveren ignorerer ledninger uden toTerminalId.
   */
  toTerminalId?: string;
  path: Point[];
  properties: {
    colorHex: string;           // Fysisk ledningsfarve — overskrives ALDRIG
    crossSection: 0.75 | 1.5 | 2.5 | 4 | 6;
    label?: string;
  };
  /**
   * PUNKT 2 — Energiseret visning
   * Canvas bruger renderHint til at tilføje gløde/shadow UDEN at ændre colorHex.
   * 'glow' = Konva shadowColor + shadowBlur på ledningen.
   */
  renderHint?: {
    isEnergized: boolean;
    glowColor: string;          // F.eks. "#fbbf24" gul gløde
    glowRadius: number;
  };
  routingScore?: {
    isDiagonal: boolean;
    excessLength: number;
  };
}

export interface SimulationFault {
  type: 'short_circuit' | 'open_circuit';
  involvedTerminals: string[];
  description: string;
}

export interface SimulationResult {
  success: boolean;
  energizedTerminalIds: Set<string>;
  faults: SimulationFault[];
  /**
   * Hvilke komponent-instanser endte med at blive aktiveret?
   * Bruges til at opdatere state efter solver-kørsel.
   */
  activatedInstanceIds: Set<string>;
}

export interface EditorState {
  mode: 'select' | 'wiring' | 'simulate';
  activeWire: {
    fromTerminalId: string;
    path: Point[];
  } | null;
  selectedWireId: string | null;
  cursorPos: Point | null;
  orthogonalSnap: boolean;
  gridSize: number;
}