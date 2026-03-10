// app/page.tsx
'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { usePanelStore, COMPONENT_DEFINITIONS, LEVELS } from '@/store/usePanelStore';

const TavleCanvas = dynamic(() => import('@/components/TavleCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center w-full h-full bg-[#070a0f]">
      <span className="font-mono text-xs tracking-[0.3em] text-[#1f2937] animate-pulse uppercase">
        Initialiserer tavle...
      </span>
    </div>
  ),
});

// ─── DiagramZone: Level-browser ───────────────────────────────────────────────

function DiagramZone() {
  const { currentLevelIndex, setLevel, simulationResult } = usePanelStore();
  const level = LEVELS[currentLevelIndex];
  const isFirst = currentLevelIndex === 0;
  const isLast = currentLevelIndex === LEVELS.length - 1;
  const [showHint, setShowHint] = useState(false);

  // Skift level nulstiller hint-visning
  const goTo = (index: number) => {
    setLevel(index);
    setShowHint(false);
  };

  // Tjek om opgaven er løst (alle nødvendige komponenter er energiseret)
  const isSolved =
    simulationResult?.success &&
    simulationResult.faults.length === 0 &&
    simulationResult.activatedInstanceIds.size > 0;

  return (
    <div className="flex flex-col h-full">

      {/* Level-header med badge og progress */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#0f1520] border border-[#1f2937] flex items-center justify-center text-base shrink-0">
            {level.badge}
          </div>
          <div>
            <p className="text-[9px] font-mono tracking-[0.25em] text-[#374151] uppercase">
              {level.subtitle}
            </p>
            <h2 className="text-sm font-mono text-[#e5e7eb] leading-tight">
              {level.title}
            </h2>
          </div>
        </div>

        {/* Solved-badge */}
        {isSolved && (
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#052e16] border border-[#166534]">
            <div className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse" />
            <span className="text-[9px] font-mono text-[#22c55e] tracking-widest uppercase">
              Løst
            </span>
          </div>
        )}
      </div>

      {/* Progress-prikker */}
      <div className="flex gap-1.5 mb-3">
        {LEVELS.map((l, i) => (
          <button
            key={l.id}
            onClick={() => goTo(i)}
            className={`h-1 rounded-full transition-all duration-300 ${
              i === currentLevelIndex
                ? 'w-6 bg-[#f59e0b]'
                : i < currentLevelIndex
                ? 'w-2 bg-[#374151]'
                : 'w-2 bg-[#1f2937]'
            }`}
            title={l.title}
          />
        ))}
      </div>

      {/* Opgavebeskrivelse */}
      <div className="flex-1 overflow-y-auto">
        <p className="text-[11px] font-mono text-[#6b7280] leading-relaxed mb-3">
          {level.description}
        </p>

        {/* Komponenter-liste */}
        <div className="mb-3">
          <p className="text-[9px] font-mono tracking-[0.2em] text-[#374151] uppercase mb-1.5">
            Brug disse komponenter
          </p>
          <div className="flex flex-wrap gap-1">
            {level.requiredComponents.map((defId) => {
              const def = COMPONENT_DEFINITIONS[defId];
              return (
                <span
                  key={defId}
                  className="px-2 py-0.5 rounded text-[9px] font-mono bg-[#0f1520] border border-[#1f2937] text-[#4b5563]"
                >
                  {def?.displayName ?? defId}
                </span>
              );
            })}
          </div>
        </div>

        {/* Hint (toggle) */}
        <button
          onClick={() => setShowHint((v) => !v)}
          className="flex items-center gap-1.5 text-[10px] font-mono text-[#374151] hover:text-[#6b7280] transition-colors mb-1"
        >
          <span
            className={`transition-transform duration-200 ${showHint ? 'rotate-90' : ''}`}
          >
            ▶
          </span>
          <span className="tracking-wider uppercase">
            {showHint ? 'Skjul hint' : 'Vis hint'}
          </span>
        </button>

        {showHint && (
          <div className="rounded-md bg-[#0a0f0a] border border-[#14532d] p-2.5">
            <p className="text-[10px] font-mono text-[#4ade80] leading-relaxed">
              {level.hint}
            </p>
          </div>
        )}
      </div>

      {/* Navigation-knapper */}
      <div className="flex gap-2 pt-3 border-t border-[#1f2937] mt-3">
        <button
          onClick={() => goTo(currentLevelIndex - 1)}
          disabled={isFirst}
          className={`
            flex-1 py-1.5 rounded border text-[10px] font-mono tracking-widest uppercase
            transition-all duration-150
            ${
              isFirst
                ? 'border-[#111827] text-[#1f2937] cursor-not-allowed'
                : 'border-[#1f2937] text-[#4b5563] hover:border-[#374151] hover:text-[#6b7280]'
            }
          `}
        >
          ← Forrige
        </button>

        <button
          onClick={() => goTo(currentLevelIndex + 1)}
          disabled={isLast}
          className={`
            flex-1 py-1.5 rounded border text-[10px] font-mono tracking-widest uppercase
            transition-all duration-150
            ${
              isLast
                ? 'border-[#111827] text-[#1f2937] cursor-not-allowed'
                : 'border-[#0c4a1e] text-[#22c55e] hover:bg-[#052e16] hover:border-[#166534]'
            }
          `}
        >
          Næste →
        </button>
      </div>
    </div>
  );
}

// ─── FeltudstyrZone ───────────────────────────────────────────────────────────

function FeltudstyrZone() {
  const { panel, toggleComponentState, simulationResult } = usePanelStore();
  const energized = simulationResult?.energizedTerminalIds ?? new Set<string>();

  const manualComponents = panel.components.filter((c) => c.manuallyControlled);
  const outputComponents = panel.components.filter(
    (c) =>
      !c.manuallyControlled &&
      c.definitionId !== 'power_supply_24v' &&
      c.definitionId !== 'terminal_block'
  );

  return (
    <div className="flex flex-col gap-4">

      {/* Betjeningspanel */}
      <div>
        <p className="text-[9px] font-mono tracking-[0.25em] text-[#374151] uppercase mb-2.5">
          Betjeningspanel
        </p>
        {manualComponents.length === 0 ? (
          <p className="text-[10px] font-mono text-[#1f2937] italic">
            Ingen knapper på tavlen
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {manualComponents.map((comp) => {
              const isActive = comp.state.energized;
              const isNC = comp.definitionId === 'pushbutton_nc';
              const shortLabel = comp.label.split('_')[0].toUpperCase();
              // NC kontakten er LUKKET når ikke trykket (energized=false)
              const contactClosed = isNC ? !isActive : isActive;

              return (
                <button
                  key={comp.instanceId}
                  onClick={() => toggleComponentState(comp.instanceId)}
                  className={`
                    flex flex-col items-center gap-1.5 p-2.5 rounded-lg border
                    transition-all duration-100 select-none min-w-[52px]
                    ${
                      isActive
                        ? isNC
                          ? 'bg-[#1a0a0a] border-[#dc2626] shadow-[0_0_10px_rgba(220,38,38,0.2)]'
                          : 'bg-[#0a1a0a] border-[#22c55e] shadow-[0_0_10px_rgba(34,197,94,0.2)]'
                        : 'bg-[#0a0d13] border-[#1f2937] hover:border-[#2d3748]'
                    }
                  `}
                >
                  <div
                    className={`
                      w-7 h-7 rounded-full border-2 flex items-center justify-center
                      transition-all duration-100
                      ${
                        isActive
                          ? isNC
                            ? 'bg-[#7f1d1d] border-[#ef4444]'
                            : 'bg-[#14532d] border-[#22c55e]'
                          : 'bg-[#111827] border-[#374151]'
                      }
                    `}
                  >
                    <div
                      className={`w-2.5 h-2.5 rounded-full transition-all ${
                        isActive ? 'bg-white opacity-80' : 'bg-[#374151]'
                      }`}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-[#6b7280] tracking-wider">
                    {shortLabel}
                  </span>
                  <span
                    className={`text-[8px] font-mono tracking-widest uppercase ${
                      contactClosed ? 'text-[#22c55e]' : 'text-[#dc2626]'
                    }`}
                  >
                    {contactClosed ? '─ ─' : '─ /─'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Udgange */}
      <div>
        <p className="text-[9px] font-mono tracking-[0.25em] text-[#374151] uppercase mb-2.5">
          Udgange
        </p>
        {outputComponents.length === 0 ? (
          <p className="text-[10px] font-mono text-[#1f2937] italic">
            Ingen udgange på tavlen
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {outputComponents.map((comp) => {
              const isLamp = comp.definitionId === 'indicator_lamp';

              // Tjek om udgangen er aktiv
              const relevantTerminals = isLamp
                ? comp.terminals.filter(
                    (t) => t.label === 'X1' || t.label === 'X2'
                  )
                : comp.terminals.filter(
                    (t) => t.label === 'A1' || t.label === 'A2'
                  );

              const isRunning =
                relevantTerminals.length > 0 &&
                relevantTerminals.every((t) => energized.has(t.id));

              const shortLabel = comp.label.split('_')[0].toUpperCase();

              return (
                <div
                  key={comp.instanceId}
                  className={`
                    flex flex-col items-center gap-1.5 p-2.5 rounded-lg border
                    transition-all duration-300 min-w-[52px]
                    ${
                      isRunning
                        ? isLamp
                          ? 'bg-[#1a1500] border-[#f59e0b] shadow-[0_0_14px_rgba(245,158,11,0.3)]'
                          : 'bg-[#0a0e1a] border-[#3b82f6] shadow-[0_0_14px_rgba(59,130,246,0.25)]'
                        : 'bg-[#0a0d13] border-[#1f2937]'
                    }
                  `}
                >
                  <div
                    className={`text-xl transition-all duration-300 ${
                      isRunning ? 'opacity-100' : 'opacity-15 grayscale'
                    }`}
                  >
                    {isLamp ? '💡' : '⚙️'}
                  </div>
                  <span className="text-[9px] font-mono text-[#6b7280] tracking-wider">
                    {shortLabel}
                  </span>
                  <span
                    className={`text-[8px] font-mono tracking-widest uppercase ${
                      isRunning
                        ? isLamp
                          ? 'text-[#f59e0b]'
                          : 'text-[#3b82f6]'
                        : 'text-[#1f2937]'
                    }`}
                  >
                    {isRunning ? (isLamp ? 'TÆNDT' : 'KØRER') : 'STOP'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── SimulationResultPanel ────────────────────────────────────────────────────

function SimulationResultPanel() {
  const { simulationResult, resetSimulation } = usePanelStore();
  if (!simulationResult) return null;

  const { faults, energizedTerminalIds, activatedInstanceIds } = simulationResult;
  const hasFaults = faults.length > 0;

  return (
    <div
      className={`
        rounded-lg border px-4 py-3 font-mono text-xs
        ${
          hasFaults
            ? 'bg-[#0f0a0a] border-[#7f1d1d]'
            : 'bg-[#0a0f0a] border-[#14532d]'
        }
      `}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className={`w-1.5 h-1.5 rounded-full animate-pulse ${
              hasFaults ? 'bg-[#dc2626]' : 'bg-[#22c55e]'
            }`}
          />
          <span
            className={`text-[10px] tracking-[0.3em] uppercase ${
              hasFaults ? 'text-[#dc2626]' : 'text-[#22c55e]'
            }`}
          >
            {hasFaults ? 'Fejl detekteret' : 'Kredsløb OK'}
          </span>
          {!hasFaults && (
            <span className="text-[10px] text-[#374151]">
              — {energizedTerminalIds.size} terminaler · {activatedInstanceIds.size} komponenter aktive
            </span>
          )}
        </div>
        <button
          onClick={resetSimulation}
          className="text-[10px] tracking-widest text-[#374151] hover:text-[#6b7280] transition-colors uppercase"
        >
          ✕ Nulstil
        </button>
      </div>

      {hasFaults && (
        <ul className="mt-2 space-y-1">
          {faults.map((fault, i) => (
            <li key={i} className="flex gap-2 text-[#fca5a5] text-[10px]">
              <span className="text-[#dc2626] shrink-0">▶</span>
              {fault.description}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── PlaceToolbar ─────────────────────────────────────────────────────────────

function PlaceToolbar() {
  const { placeComponent } = usePanelStore();
  const [nextPos, setNextPos] = useState({ x: 80, y: 80 });

  const place = (defId: string) => {
    placeComponent(defId, { ...nextPos });
    setNextPos((p) => ({ x: (p.x + 80) % 720 + 60, y: p.y }));
  };

  const items = [
    { id: 'power_supply_24v', label: 'PSU',    icon: '🔋' },
    { id: 'pushbutton_nc',    label: 'S0 NC',  icon: '🔴' },
    { id: 'pushbutton_no',    label: 'S1 NO',  icon: '🟢' },
    { id: 'contactor_lc1d09', label: 'K1',     icon: '⚡' },
    { id: 'indicator_lamp',   label: 'H1',     icon: '💡' },
    { id: 'terminal_block',   label: 'Klemme', icon: '🔩' },
  ];

  return (
    <div className="flex items-center gap-1">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => place(item.id)}
          className="flex items-center gap-1 px-2 py-1 rounded border border-[#1f2937]
            bg-[#0a0d13] hover:bg-[#0f1520] hover:border-[#2d3748]
            text-[10px] font-mono text-[#4b5563] hover:text-[#9ca3af]
            transition-all duration-150"
        >
          <span>{item.icon}</span>
          <span className="hidden sm:inline">{item.label}</span>
        </button>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const { triggerSimulation, resetSimulation, simulationResult, editor, currentLevelIndex } =
    usePanelStore();

  const isSimulating = editor.mode === 'simulate';

  const handleTestTavle = () => {
    if (simulationResult) {
      resetSimulation();
      return;
    }
    const { panel } = usePanelStore.getState();
    const psu = panel.components.find((c) => c.definitionId === 'power_supply_24v');
    if (!psu) {
      alert('Placer en 24V strømforsyning (PSU) på tavlen først.');
      return;
    }
    const plus = psu.terminals.find((t) => t.label === 'L+');
    const minus = psu.terminals.find((t) => t.label === 'N');
    if (!plus || !minus) return;
    triggerSimulation(plus.id, minus.id);
  };

  return (
    <div
      className="min-h-screen bg-[#070a0f] text-white overflow-hidden"
      style={{ fontFamily: "'IBM Plex Mono', 'Courier New', monospace" }}
    >
      {/* ── Top-bar ─────────────────────────────────────────────────────────── */}
      <header className="h-11 border-b border-[#0f1520] flex items-center justify-between px-5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 bg-[#f59e0b] rounded flex items-center justify-center">
            <span className="text-black text-[9px] font-black">⚡</span>
          </div>
          <span className="text-[11px] font-mono tracking-[0.2em] text-[#9ca3af] uppercase">
            El-Tavle Simulator
          </span>
          <span className="text-[9px] text-[#1f2937] tracking-widest">
            MVP v0.1
          </span>
        </div>

        <div className="flex items-center gap-2">
          <PlaceToolbar />
          <div className="w-px h-4 bg-[#1f2937]" />

          {/* Level-indikator i topbar */}
          <span className="text-[9px] font-mono text-[#374151] tracking-widest hidden md:block">
            LVL {currentLevelIndex + 1}/{LEVELS.length}
          </span>
          <div className="w-px h-4 bg-[#1f2937] hidden md:block" />

          {/* Test Tavle */}
          <button
            onClick={handleTestTavle}
            className={`
              flex items-center gap-1.5 px-3 py-1.5 rounded border text-[10px]
              font-mono tracking-widest uppercase transition-all duration-200
              ${
                isSimulating
                  ? 'bg-[#0f0a0a] border-[#7f1d1d] text-[#dc2626] hover:bg-[#1a0a0a]'
                  : 'bg-[#0a0f0a] border-[#166534] text-[#22c55e] hover:bg-[#052e16] shadow-[0_0_8px_rgba(34,197,94,0.15)]'
              }
            `}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isSimulating ? 'bg-[#dc2626] animate-pulse' : 'bg-[#22c55e]'
              }`}
            />
            {isSimulating ? 'Nulstil' : 'Test Tavle'}
          </button>
        </div>
      </header>

      {/* ── Hoved-layout ────────────────────────────────────────────────────── */}
      <div className="flex h-[calc(100vh-2.75rem)]">

        {/* ── Venstre kolonne ──────────────────────────────────────────────── */}
        <aside className="w-60 shrink-0 border-r border-[#0f1520] flex flex-col">

          {/* Zone 1: Diagram / Level-browser */}
          <div className="h-[55%] border-b border-[#0f1520] p-3.5 flex flex-col overflow-hidden">
            <p className="text-[9px] font-mono tracking-[0.25em] text-[#374151] uppercase mb-3">
              Opgave
            </p>
            <DiagramZone />
          </div>

          {/* Zone 2: Feltudstyr */}
          <div className="flex-1 p-3.5 overflow-y-auto">
            <p className="text-[9px] font-mono tracking-[0.25em] text-[#374151] uppercase mb-3">
              Feltudstyr
            </p>
            <FeltudstyrZone />
          </div>
        </aside>

        {/* ── Højre: Tavle ─────────────────────────────────────────────────── */}
        <main className="flex-1 flex flex-col overflow-hidden">

          {simulationResult && (
            <div className="px-3 pt-3 shrink-0">
              <SimulationResultPanel />
            </div>
          )}

          <div className="flex-1 overflow-hidden p-3">
            <div className="w-full h-full rounded-lg overflow-hidden border border-[#0f1520]">
              <TavleCanvas />
            </div>
          </div>

          {/* Statuslinje */}
          <div className="h-6 border-t border-[#0f1520] flex items-center px-4 gap-6 shrink-0">
            <span
              className={`text-[9px] font-mono tracking-widest ${
                isSimulating ? 'text-[#f59e0b]' : 'text-[#1f2937]'
              }`}
            >
              {isSimulating ? '● SIMULERING AKTIV' : '○ REDIGERING'}
            </span>
            <span className="text-[9px] font-mono text-[#111827]">
              Højreklik → slet ledning · ESC → annuller · ⊢ 90° snap
            </span>
          </div>
        </main>
      </div>
    </div>
  );
}