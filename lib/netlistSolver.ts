// lib/netlistSolver.ts
import type {
  Wire,
  ComponentInstance,
  ComponentDefinition,
  SimulationResult,
  SimulationFault,
} from '@/types/simulator';

type AdjacencyMap = Map<string, Set<string>>;

function buildGraph(
  wires: Wire[],
  components: ComponentInstance[],
  definitions: Record<string, ComponentDefinition>
): AdjacencyMap {
  const graph: AdjacencyMap = new Map();

  const addEdge = (a: string, b: string) => {
    if (!graph.has(a)) graph.set(a, new Set());
    if (!graph.has(b)) graph.set(b, new Set());
    graph.get(a)!.add(b);
    graph.get(b)!.add(a);
  };

  // Ledninger — FIX: spring over hvis toTerminalId er undefined (løs ledning)
  for (const wire of wires) {
    if (!wire.toTerminalId) continue;
    addEdge(wire.fromTerminalId, wire.toTerminalId);
  }

  // Interne komponent-forbindelser
  for (const comp of components) {
    const def = definitions[comp.definitionId];
    if (!def) continue;

    for (const internal of def.internalConnections) {
      const fromT = comp.terminals.find((t) => t.label === internal.from);
      const toT = comp.terminals.find((t) => t.label === internal.to);
      if (!fromT || !toT) continue;

      let isClosed = false;

      switch (internal.type) {
        case 'wire':
          isClosed = true;
          break;
        case 'NO':
          isClosed = comp.state.energized;
          break;
        case 'NC':
          // NC er lukket når IKKE aktiveret (normal tilstand)
          isClosed = !comp.state.energized;
          break;
        case 'coil':
          // Spolen er en last — strøm kan løbe igennem den
          isClosed = true;
          break;
      }

      if (isClosed) {
        addEdge(fromT.id, toT.id);
      }
    }
  }

  return graph;
}

function bfsReachable(graph: AdjacencyMap, sourceId: string): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = [sourceId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const neighbors = graph.get(current);
    if (neighbors) {
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          queue.push(neighbor);
        }
      }
    }
  }

  return visited;
}

function findActivatedCoils(
  graph: AdjacencyMap,
  components: ComponentInstance[],
  definitions: Record<string, ComponentDefinition>,
  energizedTerminals: Set<string>
): Set<string> {
  const activated = new Set<string>();

  for (const comp of components) {
    const def = definitions[comp.definitionId];
    if (!def) continue;

    for (const internal of def.internalConnections) {
      if (internal.type !== 'coil') continue;

      const fromT = comp.terminals.find((t) => t.label === internal.from);
      const toT = comp.terminals.find((t) => t.label === internal.to);

      if (
        fromT &&
        toT &&
        energizedTerminals.has(fromT.id) &&
        energizedTerminals.has(toT.id)
      ) {
        activated.add(comp.instanceId);
      }
    }
  }

  return activated;
}

function detectShortCircuit(
  components: ComponentInstance[],
  definitions: Record<string, ComponentDefinition>,
  sourcePlusId: string,
  sourceMinusId: string,
  energizedTerminals: Set<string>
): SimulationFault | null {
  if (!energizedTerminals.has(sourceMinusId)) return null;

  // Tjek om der er en last (coil) på vejen
  const hasLoad = components.some((comp) => {
    const def = definitions[comp.definitionId];
    if (!def) return false;
    return def.internalConnections.some((internal) => {
      if (internal.type !== 'coil') return false;
      const fromT = comp.terminals.find((t) => t.label === internal.from);
      const toT = comp.terminals.find((t) => t.label === internal.to);
      return (
        fromT &&
        toT &&
        energizedTerminals.has(fromT.id) &&
        energizedTerminals.has(toT.id)
      );
    });
  });

  if (!hasLoad) {
    return {
      type: 'short_circuit',
      involvedTerminals: [sourcePlusId, sourceMinusId],
      description:
        'Kortslutning: Direkte forbindelse mellem L+ og N uden last.',
    };
  }

  return null;
}

export function runSimulation(
  wires: Wire[],
  components: ComponentInstance[],
  definitions: Record<string, ComponentDefinition>,
  sourcePlusId: string,
  sourceMinusId: string
): SimulationResult {
  const faults: SimulationFault[] = [];

  // ── Pas 1: Byg graf med nuværende komponent-states ──────────────────────────
  const graph = buildGraph(wires, components, definitions);
  const initialEnergized = bfsReachable(graph, sourcePlusId);

  // ── Kortslutnings-check ─────────────────────────────────────────────────────
  const shortFault = detectShortCircuit(
    components,
    definitions,
    sourcePlusId,
    sourceMinusId,
    initialEnergized
  );
  if (shortFault) {
    faults.push(shortFault);
    return {
      success: false,
      energizedTerminalIds: new Set(),
      activatedInstanceIds: new Set(),
      faults,
    };
  }

  // ── Pas 2: Find spoler der nu får strøm ─────────────────────────────────────
  const activatedCoils = findActivatedCoils(
    graph,
    components,
    definitions,
    initialEnergized
  );

  // ── Pas 3: Re-evaluer med opdaterede spole-states ───────────────────────────
  // (Én iteration er tilstrækkelig for direkte-start og selvhold-kredsløb)
  const updatedComponents = components.map((comp) => ({
    ...comp,
    state: {
      ...comp.state,
      // Manuelle komponenter beholder deres state uændret
      energized: comp.manuallyControlled
        ? comp.state.energized
        : activatedCoils.has(comp.instanceId),
    },
  }));

  const updatedGraph = buildGraph(wires, updatedComponents, definitions);
  const finalEnergized = bfsReachable(updatedGraph, sourcePlusId);

  // ── Find endeligt aktiverede komponenter ────────────────────────────────────
  const activatedInstanceIds = findActivatedCoils(
    updatedGraph,
    updatedComponents,
    definitions,
    finalEnergized
  );

  return {
    success: true,
    energizedTerminalIds: finalEnergized,
    activatedInstanceIds,
    faults,
  };
}

export function hasPathBetween(
  wires: Wire[],
  components: ComponentInstance[],
  definitions: Record<string, ComponentDefinition>,
  fromTerminalId: string,
  toTerminalId: string
): boolean {
  const graph = buildGraph(wires, components, definitions);
  const reachable = bfsReachable(graph, fromTerminalId);
  return reachable.has(toTerminalId);
}