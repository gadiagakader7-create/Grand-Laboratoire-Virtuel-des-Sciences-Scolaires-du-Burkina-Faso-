export type ChemExperimentId = 'conductivity' | 'autoprotolysis' | 'dilution';

export type ConductivityMedium = 'distilled' | 'tap' | 'saline' | 'acid';

export type DilutionSolute = 'hcl' | 'naoh' | 'nacl';

export type ChemCameraPreset = 'overview' | 'focus' | 'instrument';

export interface ChemistryState {
  experiment: ChemExperimentId;
  // Manipulation 1 : Conductivité
  medium: ConductivityMedium;
  circuitClosed: boolean;
  // Manipulation 2 : Autoprotolyse & Température
  temperatureC: number; // 0 à 80 °C
  // Manipulation 3 : Dilution
  solute: DilutionSolute;
  cInitial: number; // mol/L (ex: 0.10)
  vInitialMl: number; // mL prélevés (5 à 25 mL)
  vFinalMl: number; // mL après ajout d'eau (vInitialMl à 100 mL)
  // Mode basse consommation Android
  ecoMode: boolean;
}

export interface ConductivityMetrics {
  label: string;
  formula: string;
  currentLabel: string;
  currentMa: number;
  bulbBrightness: number;
  ionDensity: number;
  pH: number;
  explanation: string;
}

export interface AutoprotolysisMetrics {
  temperatureC: number;
  pKe: number;
  keFormatted: string;
  keValue: number;
  neutralPh: number;
  h3oConcFormatted: string;
  ohConcFormatted: string;
}

export interface DilutionMetrics {
  cInitial: number;
  vInitialMl: number;
  cFinal: number;
  vFinalMl: number;
  nInitialMmol: number;
  nFinalMmol: number;
  pH: number;
  h3oConc: number;
  ohConc: number;
  counterIonLabel: string;
  counterIonConc: number;
  electroneutralityEq: string;
  approxEq: string;
}

/** Formate un nombre avec virgule décimale française */
export function fmtFr(val: number, decimals = 2): string {
  return val.toFixed(decimals).replace('.', ',');
}

/** Formate une concentration en notation scientifique lisible Unicode (ex: 1,0 × 10⁻⁷) */
export function fmtSciUnicode(val: number): string {
  if (val <= 0) return '0';
  const exp = Math.floor(Math.log10(val));
  const mant = val / Math.pow(10, exp);
  const supMap: Record<string, string> = {
    '-': '⁻',
    '0': '⁰',
    '1': '¹',
    '2': '²',
    '3': '³',
    '4': '⁴',
    '5': '⁵',
    '6': '⁶',
    '7': '⁷',
    '8': '⁸',
    '9': '⁹',
  };
  const expStr = String(exp)
    .split('')
    .map((ch) => supMap[ch] ?? ch)
    .join('');
  return `${fmtFr(mant, 2)} × 10${expStr}`;
}

/**
 * Table explicite pKe(T) conforme au programme de Terminale D :
 * - 0 °C  -> pKe = 14,9
 * - 25 °C -> pKe = 14,0
 * - 60 °C -> pKe = 13,0
 * Interpolation linéaire par morceaux entre les points de référence.
 */
export function computePkeAtTemp(tempC: number): number {
  const t = Math.max(0, Math.min(80, tempC));
  if (t <= 25) {
    // 0 °C (14,9) -> 25 °C (14,0)
    return 14.9 - (t / 25) * 0.9;
  }
  if (t <= 60) {
    // 25 °C (14,0) -> 60 °C (13,0)
    return 14.0 - ((t - 25) / 35) * 1.0;
  }
  // 60 °C (13,0) -> 80 °C (12,6)
  return 13.0 - ((t - 60) / 20) * 0.4;
}

export function computeAutoprotolysisMetrics(tempC: number): AutoprotolysisMetrics {
  const pKe = computePkeAtTemp(tempC);
  const keValue = Math.pow(10, -pKe);
  const neutralPh = pKe / 2;
  const ionConc = Math.pow(10, -neutralPh);

  return {
    temperatureC: tempC,
    pKe,
    keValue,
    keFormatted: fmtSciUnicode(keValue),
    neutralPh,
    h3oConcFormatted: fmtSciUnicode(ionConc),
    ohConcFormatted: fmtSciUnicode(ionConc),
  };
}

export function computeConductivityMetrics(
  medium: ConductivityMedium,
  circuitClosed: boolean
): ConductivityMetrics {
  const data: Record<
    ConductivityMedium,
    Omit<ConductivityMetrics, 'currentLabel' | 'currentMa' | 'bulbBrightness'> & {
      baseCurrentMa: number;
      baseBrightness: number;
    }
  > = {
    distilled: {
      label: 'Eau distillée pure',
      formula: '2 H₂O ⇌ H₃O⁺ + OH⁻',
      baseCurrentMa: 0.0005,
      baseBrightness: 0,
      ionDensity: 0.12,
      pH: 7.0,
      explanation:
        "L'eau pure contient très peu d'ions (10⁻⁷ mol/L de H₃O⁺ et OH⁻ à 25 °C) : la conduction est extrêmement faible, l'ampoule reste éteinte.",
    },
    tap: {
      label: 'Eau du robinet',
      formula: 'H₂O + sels minéraux dissous',
      baseCurrentMa: 14,
      baseBrightness: 0.22,
      ionDensity: 0.35,
      pH: 7.2,
      explanation:
        'Les sels minéraux dissous apportent des ions mobiles : un faible courant circule et le filament rougeoie légèrement.',
    },
    saline: {
      label: 'Eau salée (NaCl)',
      formula: 'Na⁺ + Cl⁻ + H₂O',
      baseCurrentMa: 185,
      baseBrightness: 0.78,
      ionDensity: 0.78,
      pH: 7.0,
      explanation:
        'Le chlorure de sodium est totalement dissocié en ions Na⁺ et Cl⁻ : forte conductivité, la lampe brille nettement.',
    },
    acid: {
      label: 'Acide chlorhydrique (HCl)',
      formula: 'H₃O⁺ + Cl⁻',
      baseCurrentMa: 290,
      baseBrightness: 1.0,
      ionDensity: 1.0,
      pH: 1.3,
      explanation:
        'Les ions H₃O⁺ ont une mobilité très élevée dans l’eau : le courant est intense et la lampe brille fortement.',
    },
  };

  const entry = data[medium];
  const currentMa = circuitClosed ? entry.baseCurrentMa : 0;
  const bulbBrightness = circuitClosed ? entry.baseBrightness : 0;

  let currentLabel = '0,00 mA (ouvert)';
  if (circuitClosed) {
    if (currentMa < 0.01) {
      currentLabel = '0,5 µA';
    } else {
      currentLabel = `${fmtFr(currentMa, currentMa < 20 ? 1 : 0)} mA`;
    }
  }

  return {
    label: entry.label,
    formula: entry.formula,
    currentLabel,
    currentMa,
    bulbBrightness,
    ionDensity: entry.ionDensity,
    pH: entry.pH,
    explanation: entry.explanation,
  };
}

export function computeDilutionMetrics(
  solute: DilutionSolute,
  cInitial: number,
  vInitialMl: number,
  vFinalMl: number
): DilutionMetrics {
  const safeVFinal = Math.max(vInitialMl, vFinalMl);
  const cFinal = (cInitial * vInitialMl) / safeVFinal;
  const nInitialMmol = cInitial * vInitialMl; // mol/L * mL = mmol
  const nFinalMmol = cFinal * safeVFinal;

  // À 25 °C : Ke = 10⁻¹⁴
  const ke = 1e-14;
  let h3oConc = 1e-7;
  let ohConc = 1e-7;
  let counterIonLabel = '[Cl⁻]';
  let electroneutralityEq = '[H₃O⁺] = [Cl⁻] + [OH⁻]';
  let approxEq = 'Milieu acide : [H₃O⁺] ≈ [Cl⁻] = C_après';

  if (solute === 'hcl') {
    // [H3O+] = [Cl-] + [OH-] => [H3O+] - Ke/[H3O+] = cFinal
    h3oConc = 0.5 * (cFinal + Math.sqrt(cFinal * cFinal + 4 * ke));
    ohConc = ke / h3oConc;
    counterIonLabel = '[Cl⁻]';
    electroneutralityEq = '[H₃O⁺] = [Cl⁻] + [OH⁻]';
    approxEq = 'En milieu acide : [H₃O⁺] ≈ [Cl⁻]';
  } else if (solute === 'naoh') {
    // [H3O+] + [Na+] = [OH-] => [OH-] - Ke/[OH-] = cFinal
    ohConc = 0.5 * (cFinal + Math.sqrt(cFinal * cFinal + 4 * ke));
    h3oConc = ke / ohConc;
    counterIonLabel = '[Na⁺]';
    electroneutralityEq = '[H₃O⁺] + [Na⁺] = [OH⁻]';
    approxEq = 'En milieu basique : [Na⁺] ≈ [OH⁻]';
  } else {
    // NaCl neutre : [H3O+] + [Na+] = [OH-] + [Cl-], avec [Na+] = [Cl-] = cFinal
    h3oConc = 1e-7;
    ohConc = 1e-7;
    counterIonLabel = '[Na⁺] = [Cl⁻]';
    electroneutralityEq = '[H₃O⁺] + [Na⁺] = [OH⁻] + [Cl⁻]';
    approxEq = 'Solution neutre : [Na⁺] = [Cl⁻] et [H₃O⁺] = [OH⁻]';
  }

  const pH = -Math.log10(h3oConc);

  return {
    cInitial,
    vInitialMl,
    cFinal,
    vFinalMl: safeVFinal,
    nInitialMmol,
    nFinalMmol,
    pH,
    h3oConc,
    ohConc,
    counterIonLabel,
    counterIonConc: cFinal,
    electroneutralityEq,
    approxEq,
  };
}
