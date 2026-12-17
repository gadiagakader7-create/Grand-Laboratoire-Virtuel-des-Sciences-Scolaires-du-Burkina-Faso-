import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  Droplets,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Power,
  Zap,
} from 'lucide-react';
import {
  ChemCameraPreset,
  ChemExperimentId,
  ChemistryState,
  ConductivityMedium,
  DilutionSolute,
  computeAutoprotolysisMetrics,
  computeConductivityMetrics,
  computeDilutionMetrics,
  fmtFr,
  fmtSciUnicode,
} from '../types/chemistry';

interface ChemistryControlDockProps {
  state: ChemistryState;
  onChangeExperiment: (exp: ChemExperimentId) => void;
  onChangeMedium: (medium: ConductivityMedium) => void;
  onToggleCircuit: () => void;
  onChangeTemperature: (tempC: number) => void;
  onChangeSolute: (solute: DilutionSolute) => void;
  onChangeCInitial: (c: number) => void;
  onChangeVInitial: (v: number) => void;
  onChangeVFinal: (v: number) => void;
  onToggleEcoMode: () => void;
  onSelectCamera: (preset: ChemCameraPreset) => void;
}

const TEMP_PRESETS = [0, 25, 60, 80];
const C_PRESETS = [0.1, 0.05, 0.01];
const V_INIT_PRESETS = [5, 10, 20, 25];

export const ChemistryControlDock: React.FC<ChemistryControlDockProps> = ({
  state,
  onChangeExperiment,
  onChangeMedium,
  onToggleCircuit,
  onChangeTemperature,
  onChangeSolute,
  onChangeCInitial,
  onChangeVInitial,
  onChangeVFinal,
  onToggleEcoMode,
  onSelectCamera,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const cond = computeConductivityMetrics(state.medium, state.circuitClosed);
  const auto = computeAutoprotolysisMetrics(state.temperatureC);
  const dil = computeDilutionMetrics(
    state.solute,
    state.cInitial,
    state.vInitialMl,
    state.vFinalMl
  );

  const stepTemp = (delta: number) => {
    const next = Math.max(0, Math.min(80, Math.round(state.temperatureC + delta)));
    onChangeTemperature(next);
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label="Afficher le panneau de manipulations"
        className="fixed right-2.5 bottom-2.5 z-20 flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111b2e]/95 px-3.5 py-2 text-xs font-semibold text-slate-100 shadow-2xl transition-colors hover:bg-slate-800 whitespace-nowrap"
      >
        <PanelRightOpen className="h-4 w-4 text-sky-400" aria-hidden="true" />
        <span>Manipulations</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Panneau de commandes Chimie 1"
      className="relative z-20 flex w-full max-h-[46dvh] shrink-0 flex-col border-t border-slate-800 bg-[#111b2e] md:h-full md:max-h-none md:w-[320px] md:border-t-0 md:border-l lg:w-[360px] landscape:h-full landscape:max-h-none landscape:w-[295px] sm:landscape:w-[325px] lg:landscape:w-[360px] landscape:border-t-0 landscape:border-l"
    >
      {/* En-tête du panneau avec bouton Masquer */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-1.5">
        <span className="text-xs font-semibold tracking-wide text-slate-300 whitespace-nowrap">
          Chimie 1 · 3 manipulations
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

      {/* Sélecteur des 3 manipulations */}
      <div className="px-2.5 pt-2">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/90 p-1">
          {(
            [
              { id: 'conductivity', label: '1. Conduct.' },
              { id: 'autoprotolysis', label: '2. Temp. Ke' },
              { id: 'dilution', label: '3. Dilution' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeExperiment(tab.id)}
              className={`min-h-[38px] rounded-lg px-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                state.experiment === tab.id
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Corps défilant des manipulations */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5">
        {/* MANIPULATION 1 : CONDUCTIVITÉ */}
        {state.experiment === 'conductivity' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'distilled', label: 'Eau distillée' },
                  { id: 'tap', label: 'Eau robinet' },
                  { id: 'saline', label: 'Eau salée NaCl' },
                  { id: 'acid', label: 'Acide HCl' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeMedium(item.id)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    state.medium === item.id
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs leading-relaxed text-slate-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">{cond.formula}</span>
                <span className="font-mono-tabular font-bold text-amber-300">
                  I = {cond.currentLabel}
                </span>
              </div>
              <p className="mt-1 text-slate-300">{cond.explanation}</p>
            </div>

            <button
              type="button"
              onClick={onToggleCircuit}
              aria-pressed={state.circuitClosed}
              className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-transform active:scale-[0.98] whitespace-nowrap ${
                state.circuitClosed
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-600 bg-slate-800 text-slate-100'
              }`}
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              <span>{state.circuitClosed ? 'Couper le courant' : 'Fermer le circuit'}</span>
            </button>
          </div>
        )}

        {/* MANIPULATION 2 : AUTOPROTOLYSE & TEMPÉRATURE */}
        {state.experiment === 'autoprotolysis' && (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <span className="font-semibold text-slate-200">2 H₂O ⇌ H₃O⁺ + OH⁻</span>
                <span className="font-mono-tabular font-bold text-amber-300">
                  {Math.round(state.temperatureC)} °C · pKe = {fmtFr(auto.pKe, 1)}
                </span>
              </div>

              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepTemp(-5)}
                  aria-label="Diminuer la température de 5 °C"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-100"
                >
                  <Minus className="h-4 w-4" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={80}
                  step={1}
                  value={state.temperatureC}
                  onChange={(e) => onChangeTemperature(parseFloat(e.target.value))}
                  aria-label="Température de l'eau en degrés Celsius"
                  className="lab-slider flex-1"
                />

                <button
                  type="button"
                  onClick={() => stepTemp(5)}
                  aria-label="Augmenter la température de 5 °C"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-100"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {TEMP_PRESETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeTemperature(t)}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold font-mono-tabular whitespace-nowrap ${
                      Math.round(state.temperatureC) === t
                        ? 'border border-amber-500/60 bg-amber-500/20 text-amber-300'
                        : 'border border-slate-700 bg-slate-800 text-slate-300'
                    }`}
                  >
                    {t} °C
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-mono-tabular">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Ke = [H₃O⁺]·[OH⁻]</span>
                <span className="font-bold text-sky-300">{auto.keFormatted}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">pH neutre = pKe/2</span>
                <span className="font-bold text-emerald-300">
                  {fmtFr(auto.neutralPh, 2)} ([H₃O⁺] = [OH⁻])
                </span>
              </div>
            </div>
          </div>
        )}

        {/* MANIPULATION 3 : DILUTION & ÉLECTRONEUTRALITÉ */}
        {state.experiment === 'dilution' && (
          <div className="space-y-2">
            {/* Soluté */}
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'hcl', label: 'HCl' },
                  { id: 'naoh', label: 'NaOH' },
                  { id: 'nacl', label: 'NaCl' },
                ] as const
              ).map((sol) => (
                <button
                  key={sol.id}
                  type="button"
                  onClick={() => onChangeSolute(sol.id)}
                  className={`min-h-[40px] rounded-lg border text-xs font-semibold whitespace-nowrap ${
                    state.solute === sol.id
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  {sol.label}
                </button>
              ))}
            </div>

            {/* Concentration initiale */}
            <div className="grid grid-cols-3 gap-1">
              {C_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChangeCInitial(c)}
                  className={`min-h-[38px] rounded-lg border px-1.5 text-xs font-semibold font-mono-tabular whitespace-nowrap ${
                    Math.abs(state.cInitial - c) < 0.001
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  C₀={fmtFr(c, 2)} M
                </button>
              ))}
            </div>

            {/* Volume initial V_avant + Volume final V_après */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="text-slate-300">V_avant :</span>
                <div className="flex gap-1">
                  {V_INIT_PRESETS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onChangeVInitial(v)}
                      className={`rounded-md px-2 py-1 text-xs font-mono-tabular font-semibold whitespace-nowrap ${
                        state.vInitialMl === v
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {v} mL
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-xs font-mono-tabular">
                <span className="text-slate-400">Volume total</span>
                <span className="font-bold text-sky-300">
                  V_après = {Math.round(dil.vFinalMl)} mL
                </span>
              </div>

              <div className="mt-0.5 flex items-center gap-1.5">
                <input
                  type="range"
                  min={state.vInitialMl}
                  max={100}
                  step={1}
                  value={state.vFinalMl}
                  onChange={(e) => onChangeVFinal(parseFloat(e.target.value))}
                  aria-label="Volume total après ajout d'eau distillée en millilitres"
                  className="lab-slider flex-1"
                />
                <button
                  type="button"
                  onClick={() => onChangeVFinal(100)}
                  className="flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-sky-500 px-2.5 text-xs font-semibold text-slate-950 whitespace-nowrap"
                >
                  <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>100 mL</span>
                </button>
              </div>
            </div>

            {/* Relation de dilution + Électroneutralité */}
            <div className="space-y-1 rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1 font-mono-tabular">
                <span className="font-semibold text-amber-300">
                  C_avant × V_avant = C_après × V_après
                </span>
                <span className="font-bold text-emerald-300">
                  n = {fmtFr(dil.nInitialMmol, 2)} mmol (cte)
                </span>
              </div>
              <div className="font-mono-tabular text-slate-200">
                {fmtFr(dil.cInitial, 2)} × {dil.vInitialMl} mL = {fmtSciUnicode(dil.cFinal)} ×{' '}
                {Math.round(dil.vFinalMl)} mL
              </div>
              <div className="border-t border-slate-800 pt-1 text-slate-300">
                <span className="font-semibold text-sky-300">Électroneutralité : </span>
                <span className="font-mono-tabular">{dil.electroneutralityEq}</span>
                <span className="text-slate-400"> · {dil.approxEq}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pied épinglé : Caméra + Mode Éco Android */}
      <div className="border-t border-slate-800 bg-[#0f1829] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1">
            <Camera className="mr-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            {(
              [
                { id: 'overview', label: 'Ensemble' },
                {
                  id: 'focus',
                  label: state.experiment === 'dilution' ? 'Fiole' : 'Bécher',
                },
                {
                  id: 'instrument',
                  label: state.experiment === 'conductivity' ? 'Ampèr.' : 'pH-mètre',
                },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCamera(cam.id)}
                className="min-h-[38px] flex-1 rounded-lg border border-slate-700 bg-slate-800 px-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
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
