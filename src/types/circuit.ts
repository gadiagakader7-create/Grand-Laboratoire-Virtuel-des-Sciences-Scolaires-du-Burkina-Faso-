export type FlowMode = 'conventional' | 'electrons' | 'hidden';

export type CameraPreset = 'overview' | 'bulb' | 'switch' | 'battery';

export interface CircuitState {
  /** Interrupteur fermé (true = courant passe) ou ouvert (false = circuit coupé) */
  isClosed: boolean;
  /** Tension réglée aux bornes de la pile / générateur (en Volts) */
  voltage: number;
  /** Résistance équivalente de l'ampoule / dipôle ohmique (en Ohms) */
  resistance: number;
  /** Mode de visualisation du sens du courant */
  flowMode: FlowMode;
  /** Mode économie d'énergie / graphismes allégés pour Android bas de gamme */
  ecoMode: boolean;
}

export interface MeasurementRow {
  id: string;
  voltage: number;
  current: number;
  resistance: number;
  power: number;
}

export interface CircuitMetrics {
  /** Tension effective aux bornes du récepteur (V) */
  u: number;
  /** Intensité du courant I = U / R (A) */
  i: number;
  /** Puissance électrique P = U * I (W) */
  p: number;
  /** Indice de luminosité normalisé [0..1] pour l'ampoule */
  brightness: number;
}

export function computeCircuitMetrics(
  isClosed: boolean,
  voltage: number,
  resistance: number
): CircuitMetrics {
  if (!isClosed || voltage <= 0 || resistance <= 0) {
    return { u: isClosed ? voltage : 0, i: 0, p: 0, brightness: 0 };
  }
  const i = voltage / resistance;
  const p = voltage * i;
  // Puissance nominale de référence autour de 6 W (ex: 12 V sur 24 Ω)
  const brightness = Math.min(1, Math.pow(p / 6.0, 0.72));
  return { u: voltage, i, p, brightness };
}
