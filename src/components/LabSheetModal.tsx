import React from 'react';
import { X, PlusCircle, Trash2 } from 'lucide-react';
import { CircuitState, MeasurementRow, computeCircuitMetrics } from '../types/circuit';

interface LabSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: CircuitState;
  measurements: MeasurementRow[];
  onRecordMeasurement: () => void;
  onClearMeasurements: () => void;
}

export const LabSheetModal: React.FC<LabSheetModalProps> = ({
  isOpen,
  onClose,
  state,
  measurements,
  onRecordMeasurement,
  onClearMeasurements,
}) => {
  if (!isOpen) return null;

  const metrics = computeCircuitMetrics(state.isClosed, state.voltage, state.resistance);
  const currentFlows = state.isClosed && metrics.i > 0;

  // Coordonnées du graphique I = f(U) : U in [0..12 V], I in [0..1.2 A]
  const maxU = 12;
  const maxI = Math.max(0.6, ...measurements.map((m) => m.current * 1.15), 12 / state.resistance);
  const chartW = 300;
  const chartH = 165;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toX = (u: number) => padL + (u / maxU) * plotW;
  const toY = (i: number) => padT + plotH - (Math.min(i, maxI) / maxI) * plotH;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fiche-tp-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col rounded-t-2xl border border-slate-700 bg-[#111b2e] text-slate-100 shadow-2xl sm:rounded-2xl">
        {/* En-tête de la fiche TP */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 sm:px-5 sm:py-3">
          <div>
            <h2 id="fiche-tp-title" className="text-sm font-bold text-white sm:text-base">
              Fiche TP · Continuité &amp; Loi d&apos;Ohm
            </h2>
            <p className="text-xs text-slate-400">
              Physique-Chimie · 1ère &amp; Terminale C / D (Burkina Faso)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche TP"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corps défilant */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          {/* 1. Schéma normalisé dynamique + 2. Rappel de cours côte à côte en paysage */}
          <div className="grid gap-4 landscape:grid-cols-2 md:grid-cols-2">
          <section>
            <h3 className="text-sm font-semibold text-slate-200">
              01. Schéma électrique normalisé (temps réel)
            </h3>
            <div className="mt-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <svg
                viewBox="0 0 340 150"
                className="mx-auto h-36 w-full max-w-md"
                role="img"
                aria-label="Schéma normalisé du circuit avec pile, interrupteur K et ampoule L"
              >
                {/* Boucle principale */}
                <path
                  d="M65 40 H135 M195 40 H275 V115 H195 M135 115 H65 V40"
                  fill="none"
                  stroke={currentFlows ? '#f59e0b' : '#64748b'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Pile à gauche (x = 65) */}
                <rect x="52" y="64" width="26" height="26" fill="#0f172a" />
                <line x1="48" y1="71" x2="82" y2="71" stroke="#ef4444" strokeWidth="3.5" />
                <line x1="56" y1="83" x2="74" y2="83" stroke="#60a5fa" strokeWidth="4.5" />
                <text x="42" y="64" fill="#ef4444" fontSize="13" fontWeight="700">
                  +
                </text>
                <text x="42" y="96" fill="#60a5fa" fontSize="13" fontWeight="700">
                  −
                </text>
                <text x="20" y="80" fill="#cbd5e1" fontSize="11" fontWeight="600">
                  U={state.voltage.toFixed(1).replace('.', ',')}V
                </text>

                {/* Interrupteur K en haut (x = 135..195, y = 40) */}
                <circle cx="135" cy="40" r="3.5" fill="#eab308" />
                <circle cx="195" cy="40" r="3.5" fill="#eab308" />
                <line
                  x1="135"
                  y1="40"
                  x2={state.isClosed ? '195' : '188'}
                  y2={state.isClosed ? '40' : '16'}
                  stroke="#fbbf24"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <text x="160" y="16" fill="#e2e8f0" fontSize="12" fontWeight="700">
                  K ({state.isClosed ? 'fermé' : 'ouvert'})
                </text>

                {/* Ampoule L à droite (x = 275, y = 78) */}
                <circle
                  cx="275"
                  cy="78"
                  r="16"
                  fill={currentFlows ? 'rgba(245, 158, 11, 0.25)' : '#0f172a'}
                  stroke={currentFlows ? '#fbbf24' : '#94a3b8'}
                  strokeWidth="2.5"
                />
                <line x1="264" y1="67" x2="286" y2="89" stroke={currentFlows ? '#fde68a' : '#94a3b8'} strokeWidth="2" />
                <line x1="286" y1="67" x2="264" y2="89" stroke={currentFlows ? '#fde68a' : '#94a3b8'} strokeWidth="2" />
                <text x="298" y="75" fill="#e2e8f0" fontSize="12" fontWeight="700">
                  L
                </text>
                <text x="298" y="90" fill="#38bdf8" fontSize="11">
                  {state.resistance} Ω
                </text>

                {/* Flèche courant I si circuit fermé */}
                {currentFlows && (
                  <g>
                    <polygon points="105,34 115,40 105,46" fill="#fbbf24" />
                    <text x="148" y="136" fill="#fbbf24" fontSize="12" fontWeight="600" textAnchor="middle">
                      I = {metrics.i.toFixed(2).replace('.', ',')} A (sens conventionnel)
                    </text>
                  </g>
                )}
                {!currentFlows && (
                  <text x="170" y="136" fill="#94a3b8" fontSize="12" textAnchor="middle">
                    Circuit ouvert ou U = 0 V → I = 0,00 A
                  </text>
                )}
              </svg>
            </div>
          </section>

          {/* 2. Rappel de cours */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">
              02. Rappel de cours (Loi d&apos;Ohm &amp; Continuité)
            </h3>
            <div className="grid gap-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">Loi d&apos;Ohm</div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-amber-400">
                  U = R × I
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  U en Volts (V), R en Ohms (Ω), I en Ampères (A).
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">Puissance électrique</div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-sky-400">
                  P = U × I
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Éclat de l&apos;ampoule proportionnel à P (en Watts, W).
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">Continuité</div>
                <div className="mt-1 text-sm font-bold text-emerald-400">Boucle fermée</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Interrupteur K fermé : le courant circule de + vers −.
                </p>
              </div>
            </div>
          </section>
          </div>

          {/* 3. Relevé expérimental et caractéristique I = f(U) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-200">
                03. Relevé de mesures &amp; Caractéristique I = f(U)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRecordMeasurement}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Ajouter mesure</span>
                </button>
                {measurements.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearMeasurements}
                    aria-label="Effacer les mesures"
                    className="flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Vider</span>
                  </button>
                )}
              </div>
            </div>

            {/* Graphique I = f(U) + Tableau côte à côte en paysage */}
            <div className="grid gap-3 landscape:grid-cols-2 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full"
                role="img"
                aria-label="Graphique de l'intensité I en fonction de la tension U"
              >
                {/* Grille */}
                {[0, 3, 6, 9, 12].map((u) => (
                  <g key={`gx-${u}`}>
                    <line
                      x1={toX(u)}
                      y1={padT}
                      x2={toX(u)}
                      y2={padT + plotH}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={toX(u)}
                      y={chartH - 8}
                      fill="#94a3b8"
                      fontSize="9"
                      textAnchor="middle"
                    >
                      {u}V
                    </text>
                  </g>
                ))}
                {[0, 0.5, 1].map((frac) => {
                  const iVal = maxI * frac;
                  const y = toY(iVal);
                  return (
                    <g key={`gy-${frac}`}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={padL + plotW}
                        y2={y}
                        stroke="#1e293b"
                        strokeWidth="1"
                      />
                      <text x={padL - 5} y={y + 3} fill="#94a3b8" fontSize="9" textAnchor="end">
                        {iVal.toFixed(2).replace('.', ',')}
                      </text>
                    </g>
                  );
                })}

                {/* Axes */}
                <line
                  x1={padL}
                  y1={padT}
                  x2={padL}
                  y2={padT + plotH}
                  stroke="#475569"
                  strokeWidth="1.5"
                />
                <line
                  x1={padL}
                  y1={padT + plotH}
                  x2={padL + plotW}
                  y2={padT + plotH}
                  stroke="#475569"
                  strokeWidth="1.5"
                />

                {/* Droite théorique I = U / R */}
                <line
                  x1={toX(0)}
                  y1={toY(0)}
                  x2={toX(maxU)}
                  y2={toY(maxU / state.resistance)}
                  stroke="#0284c7"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />

                {/* Points mesurés */}
                {measurements.map((m) => (
                  <circle
                    key={m.id}
                    cx={toX(m.voltage)}
                    cy={toY(m.current)}
                    r="4"
                    fill="#f59e0b"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                ))}

                <text x={6} y={12} fill="#94a3b8" fontSize="9">
                  I (A)
                </text>
              </svg>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                <span>Pointillés bleus : droite théorique I = U / {state.resistance} Ω</span>
                <span>Points ambre : vos mesures</span>
              </div>
            </div>

            {/* Tableau */}
            {measurements.length === 0 ? (
              <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
                Aucune mesure enregistrée. Fermez l&apos;interrupteur K, variez la tension U puis
                touchez « Relever » pour vérifier la proportionnalité U / I = R.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-slate-400">
                    <tr>
                      <th className="px-3 py-2 font-medium">U (V)</th>
                      <th className="px-3 py-2 font-medium">I (A)</th>
                      <th className="px-3 py-2 font-medium">R (Ω)</th>
                      <th className="px-3 py-2 font-medium">Rapport U/I</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono-tabular">
                    {measurements.map((m) => (
                      <tr key={m.id} className="bg-slate-950/50">
                        <td className="px-3 py-2 text-amber-300">
                          {m.voltage.toFixed(1).replace('.', ',')}
                        </td>
                        <td className="px-3 py-2 text-sky-300">
                          {m.current.toFixed(3).replace('.', ',')}
                        </td>
                        <td className="px-3 py-2 text-slate-300">{m.resistance}</td>
                        <td className="px-3 py-2 text-emerald-300">
                          {m.current > 0
                            ? `${(m.voltage / m.current).toFixed(1).replace('.', ',')} Ω`
                            : '— (ouvert)'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
