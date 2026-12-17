import React, { useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  ChevronDown,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Power,
  Zap,
} from 'lucide-react';
import { CameraPreset, CircuitState, FlowMode } from '../types/circuit';

interface ControlDockProps {
  state: CircuitState;
  measurementCount: number;
  onToggleSwitch: () => void;
  onChangeVoltage: (voltage: number) => void;
  onChangeResistance: (resistance: number) => void;
  onChangeFlowMode: (mode: FlowMode) => void;
  onToggleEcoMode: () => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onRecordMeasurement: () => void;
}

const VOLTAGE_PRESETS = [1.5, 4.5, 6, 9, 12];
const RESISTANCE_PRESETS = [10, 24, 50, 100];

export const ControlDock: React.FC<ControlDockProps> = ({
  state,
  measurementCount,
  onToggleSwitch,
  onChangeVoltage,
  onChangeResistance,
  onChangeFlowMode,
  onToggleEcoMode,
  onSelectCamera,
  onRecordMeasurement,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'controls' | 'settings'>('controls');

  const stepVoltage = (delta: number) => {
    const next = Math.max(0, Math.min(12, Math.round((state.voltage + delta) * 2) / 2));
    onChangeVoltage(next);
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label="Afficher les commandes du circuit"
        className="fixed right-2.5 bottom-2.5 z-20 flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111b2e]/95 px-3.5 py-2 text-xs font-semibold text-slate-100 shadow-2xl transition-colors hover:bg-slate-800 whitespace-nowrap"
      >
        <PanelRightOpen className="h-4 w-4 text-amber-400" aria-hidden="true" />
        <span>Commandes</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Panneau de commandes Circuit 3D"
      className="relative z-20 flex w-full max-h-[46dvh] shrink-0 flex-col border-t border-slate-800 bg-[#111b2e] md:h-full md:max-h-none md:w-[320px] md:border-t-0 md:border-l lg:w-[360px] landscape:h-full landscape:max-h-none landscape:w-[295px] sm:landscape:w-[325px] lg:landscape:w-[360px] landscape:border-t-0 landscape:border-l"
    >
      {/* En-tête du panneau avec bouton Masquer */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-1.5">
        <span className="text-xs font-semibold tracking-wide text-slate-300 whitespace-nowrap">
          Circuit électrique · Loi d&apos;Ohm
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Masquer les commandes"
          className="flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 whitespace-nowrap"
        >
          <PanelRightClose
            className="hidden h-3.5 w-3.5 text-slate-400 md:block landscape:block"
            aria-hidden="true"
          />
          <ChevronDown
            className="h-3.5 w-3.5 text-slate-400 md:hidden landscape:hidden"
            aria-hidden="true"
          />
          <span>Masquer</span>
        </button>
      </div>

      {/* Onglets */}
      <div className="px-2.5 pt-2">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-900/90 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('controls')}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'controls'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Commandes
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Résistance &amp; Flux
          </button>
        </div>
      </div>

      {/* Corps défilant */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5">
        {activeTab === 'controls' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onToggleSwitch}
              aria-pressed={state.isClosed}
              className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-transform active:scale-[0.98] whitespace-nowrap ${
                state.isClosed
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'border border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              <Power className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{state.isClosed ? 'Éteindre (Ouvrir K)' : 'Allumer (Fermer K)'}</span>
            </button>

            <button
              type="button"
              onClick={onRecordMeasurement}
              title="Enregistrer le couple (U, I) dans le tableau de mesures"
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 active:scale-[0.98] whitespace-nowrap"
            >
              <BookmarkPlus className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Relever la mesure ({measurementCount})</span>
            </button>

            {/* Réglage Tension U */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Tension U</span>
                <span className="font-mono-tabular text-sm font-bold text-amber-400">
                  {state.voltage.toFixed(1).replace('.', ',')} V
                </span>
              </div>

              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepVoltage(-0.5)}
                  aria-label="Diminuer la tension de 0,5 volt"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-100 active:scale-95"
                >
                  <Minus className="h-4 w-4" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={12}
                  step={0.5}
                  value={state.voltage}
                  onChange={(e) => onChangeVoltage(parseFloat(e.target.value))}
                  aria-label="Régler la tension en volts"
                  className="lab-slider flex-1"
                />

                <button
                  type="button"
                  onClick={() => stepVoltage(0.5)}
                  aria-label="Augmenter la tension de 0,5 volt"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-100 active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-1 grid grid-cols-5 gap-1">
                {VOLTAGE_PRESETS.map((v) => {
                  const active = Math.abs(state.voltage - v) < 0.01;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onChangeVoltage(v)}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap ${
                        active
                          ? 'border border-amber-500/60 bg-amber-500/20 text-amber-300'
                          : 'border border-slate-700/70 bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {v.toString().replace('.', ',')}V
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Résistance R */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Résistance R de l&apos;ampoule</span>
                <span className="font-mono-tabular text-sm font-bold text-sky-400">
                  {state.resistance} Ω
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {RESISTANCE_PRESETS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onChangeResistance(r)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold font-mono-tabular whitespace-nowrap ${
                      state.resistance === r
                        ? 'border border-sky-500/60 bg-sky-500/20 text-sky-300'
                        : 'border border-slate-700/70 bg-slate-800 text-slate-300'
                    }`}
                  >
                    {r} Ω
                  </button>
                ))}
              </div>
            </div>

            {/* Sens du courant */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-400">Sens de circulation affiché</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'conventional', label: 'I (+→−)' },
                    { id: 'electrons', label: 'Électrons e⁻' },
                    { id: 'hidden', label: 'Masqué' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeFlowMode(item.id)}
                    className={`min-h-[40px] rounded-xl px-1.5 text-xs font-semibold whitespace-nowrap ${
                      state.flowMode === item.id
                        ? 'border border-amber-500/60 bg-amber-500/20 text-amber-300'
                        : 'border border-slate-700 bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pied épinglé : Caméra + Mode Éco */}
      <div className="border-t border-slate-800 bg-[#0f1829] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1">
            <Camera className="mr-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            {(
              [
                { id: 'overview', label: 'Tout' },
                { id: 'bulb', label: 'Lampe' },
                { id: 'switch', label: 'Interr.' },
                { id: 'battery', label: 'Pile' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCamera(cam.id)}
                className="min-h-[38px] flex-1 rounded-lg border border-slate-700 bg-slate-800 px-1 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                {cam.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleEcoMode}
            aria-pressed={state.ecoMode}
            className={`flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${
              state.ecoMode
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700 bg-slate-800 text-slate-300'
            }`}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{state.ecoMode ? 'Éco ON' : 'Éco OFF'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
