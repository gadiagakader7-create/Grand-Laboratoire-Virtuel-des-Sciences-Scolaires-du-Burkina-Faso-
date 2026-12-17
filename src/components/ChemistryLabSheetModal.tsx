import React, { useState } from 'react';
import { CheckCircle2, HelpCircle, X } from 'lucide-react';

interface ChemistryLabSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChemistryLabSheetModal: React.FC<ChemistryLabSheetModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [selectedQ1, setSelectedQ1] = useState<string | null>(null);
  const [selectedQ2, setSelectedQ2] = useState<string | null>(null);
  const [showCorrection, setShowCorrection] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chimie-tp-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col rounded-t-2xl border border-slate-700 bg-[#111b2e] text-slate-100 shadow-2xl sm:rounded-2xl">
        {/* En-tête */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 sm:px-5 sm:py-3">
          <div>
            <h2 id="chimie-tp-title" className="text-sm font-bold text-white sm:text-base">
              Fiche TP · Les solutions aqueuses
            </h2>
            <p className="text-xs text-slate-400">
              Chimie générale · Chapitre 1 · Terminale D (Annales MENAPL Burkina Faso)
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
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-sm sm:px-5 sm:py-4">
          {/* 1. Notions essentielles du cours */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">
              01. Rappel de cours (texte conforme à l&apos;annale)
            </h3>

            <div className="grid gap-2.5 sm:grid-cols-2 landscape:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">Autoprotolyse de l&apos;eau</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-sky-300">
                  2 H₂O ⇌ H₃O⁺ + OH⁻
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Constante : Ke = [H₃O⁺] × [OH⁻]. À 25 °C : Ke = 10⁻¹⁴ et pKe = 14,0. Ke augmente
                  avec la température.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">
                  Concentration &amp; pH (solutions diluées)
                </div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-amber-300">
                  [A] = n_A / V · pH = −log[H₃O⁺]
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Réciproquement : [H₃O⁺] = 10⁻ᵖᴴ mol/L (valable pour 10⁻¹⁴ &lt; [H₃O⁺] &lt; 10⁻¹
                  mol/L).
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">Électroneutralité</div>
                <div className="mt-1 font-mono-tabular text-xs font-bold text-emerald-300">
                  [H₃O⁺] + Σ n[Bⁿ⁺] = [OH⁻] + Σ m[Aᵐ⁻]
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Une solution aqueuse est électriquement neutre : charges des cations = charges
                  des anions.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-medium text-slate-400">Conservation lors d&apos;une dilution</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-sky-300">
                  n_initial = n_final ⇔ C₁·V₁ = C₂·V₂
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Ajouter de l&apos;eau distillée diminue la concentration mais conserve la quantité
                  de matière de soluté.
                </p>
              </div>
            </div>
          </section>

          {/* 2. Table pKe(T) */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">
              02. Table de référence pKe(T) et neutralité (pH = pKe / 2)
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Température T</th>
                    <th className="px-3 py-2 font-medium">pKe</th>
                    <th className="px-3 py-2 font-medium">Ke</th>
                    <th className="px-3 py-2 font-medium">pH neutre = pKe / 2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono-tabular">
                  <tr className="bg-slate-950/50">
                    <td className="px-3 py-2 text-sky-300">0 °C</td>
                    <td className="px-3 py-2">14,9</td>
                    <td className="px-3 py-2">1,26 × 10⁻¹⁵</td>
                    <td className="px-3 py-2 text-emerald-300">7,45</td>
                  </tr>
                  <tr className="bg-slate-950/50">
                    <td className="px-3 py-2 text-emerald-300">25 °C</td>
                    <td className="px-3 py-2">14,0</td>
                    <td className="px-3 py-2">1,00 × 10⁻¹⁴</td>
                    <td className="px-3 py-2 text-emerald-300">7,00</td>
                  </tr>
                  <tr className="bg-slate-950/50">
                    <td className="px-3 py-2 text-amber-300">60 °C</td>
                    <td className="px-3 py-2">13,0</td>
                    <td className="px-3 py-2">1,00 × 10⁻¹³</td>
                    <td className="px-3 py-2 text-emerald-300">6,50</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Exercice type Bac D interactif (inspiré Sujet 1 p. 51 de l'annale) */}
          <section className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900/60 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-amber-300">
                  03. Exercice type Bac D (extrait adapté de l&apos;annale, p. 51)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Une bouteille d&apos;acide chlorhydrique (HCl) commerciale porte les indications :
                  densité d = 1,19 ; pourcentage en masse P = 37 % ; masse molaire M(HCl) = 36,5
                  g/mol. On prélève V₀ = 4,06 mL de cette solution et on complète à V = 500 mL avec
                  de l&apos;eau distillée.
                </p>
              </div>
            </div>

            {/* Question 1 */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-200">
                Question 1 : Quelle est la concentration molaire C₀ de la solution commerciale ?
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['10,1 mol/L', '12,06 mol/L', '1,19 mol/L'].map((opt) => {
                  const chosen = selectedQ1 === opt;
                  const isRight = opt === '12,06 mol/L';
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedQ1(opt)}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold font-mono-tabular ${
                        chosen
                          ? isRight
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-slate-700 bg-slate-800 text-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {selectedQ1 && (
                <p className="text-xs text-slate-300">
                  {selectedQ1 === '12,06 mol/L' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Exact ! C₀ = (P × d × ρ_eau) / M.
                    </span>
                  ) : (
                    <span className="text-rose-300">
                      Vérifie la formule C₀ = (P × d × 1000) / M avec P = 0,37.
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* Question 2 */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-200">
                Question 2 : En supposant la solution diluée à Cₐ ≈ 0,10 mol/L (pH ≈ 1,0), quelle
                relation traduit son électroneutralité ?
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 landscape:grid-cols-2">
                {[
                  '[H₃O⁺] = [Cl⁻] + [OH⁻]',
                  '[H₃O⁺] + [Cl⁻] = [OH⁻]',
                ].map((opt) => {
                  const chosen = selectedQ2 === opt;
                  const isRight = opt === '[H₃O⁺] = [Cl⁻] + [OH⁻]';
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedQ2(opt)}
                      className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold font-mono-tabular ${
                        chosen
                          ? isRight
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-slate-700 bg-slate-800 text-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {selectedQ2 && (
                <p className="text-xs text-slate-300">
                  {selectedQ2 === '[H₃O⁺] = [Cl⁻] + [OH⁻]' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Exact ! Les seuls cations sont H₃O⁺
                      et les anions sont Cl⁻ et OH⁻.
                    </span>
                  ) : (
                    <span className="text-rose-300">
                      Attention aux signes : H₃O⁺ est un cation (+) alors que Cl⁻ et OH⁻ sont des
                      anions (−).
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* Correction détaillée */}
            <div>
              <button
                type="button"
                onClick={() => setShowCorrection((v) => !v)}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
              >
                <HelpCircle className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>
                  {showCorrection ? 'Masquer la correction détaillée' : 'Voir la correction complète'}
                </span>
              </button>

              {showCorrection && (
                <div className="mt-2.5 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 font-mono-tabular text-xs leading-relaxed text-slate-200">
                  <div>
                    1. C₀ = (P × d × ρ_eau) / M = (0,37 × 1,19 × 1000) / 36,5 = 12,06 mol/L.
                  </div>
                  <div>
                    2. Dilution : n_initial = n_final ⇒ Cₐ × V = C₀ × V₀
                  </div>
                  <div>
                    Cₐ = (12,06 × 4,06) / 500 = 0,098 mol/L ≈ 9,8 × 10⁻² mol/L.
                  </div>
                  <div>
                    3. pH = −log(Cₐ) = −log(0,098) ≈ 1,01.
                  </div>
                  <div>
                    4. Électroneutralité : [H₃O⁺] = [Cl⁻] + [OH⁻]. Comme pH = 1,01, [OH⁻] ≈ 10⁻¹³
                    mol/L est négligeable devant [Cl⁻] = 0,098 mol/L.
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
