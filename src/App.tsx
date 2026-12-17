import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  CircleSlash,
  Maximize2,
  Minimize2,
  RotateCw,
  WifiOff,
} from 'lucide-react';
import { ChemistryControlDock } from './components/ChemistryControlDock';
import { ChemistryLabSheetModal } from './components/ChemistryLabSheetModal';
import { ChemistryViewport } from './components/ChemistryViewport';
import { CircuitViewport } from './components/CircuitViewport';
import { ControlDock } from './components/ControlDock';
import { LabSheetModal } from './components/LabSheetModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/usePWA';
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
} from './types/chemistry';
import {
  CameraPreset,
  CircuitState,
  FlowMode,
  MeasurementRow,
  computeCircuitMetrics,
} from './types/circuit';

const STORAGE_KEY = 'labo_pc_bf_measurements_v1';

type LabModule = 'chemistry' | 'physics';

export default function App() {
  const isOnline = useOnlineStatus();
  const [activeModule, setActiveModule] = useState<LabModule>('chemistry');
  const [ecoMode, setEcoMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // État du module Physique (Circuit simple / Loi d'Ohm — conservé intact)
  const [circuitState, setCircuitState] = useState<CircuitState>({
    isClosed: false,
    voltage: 6.0,
    resistance: 24,
    flowMode: 'conventional',
    ecoMode: false,
  });

  const [circuitPresetReq, setCircuitPresetReq] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);

  const [measurements, setMeasurements] = useState<MeasurementRow[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved) as MeasurementRow[];
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(measurements));
    } catch {
      // Ignore quota errors
    }
  }, [measurements]);

  // Suivi de l'état plein écran
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleLandscapeFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        const orientation = screen.orientation as
          | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
          | undefined;
        await orientation?.lock?.('landscape').catch(() => undefined);
      } else {
        const orientation = screen.orientation as
          | (ScreenOrientation & { unlock?: () => void })
          | undefined;
        orientation?.unlock?.();
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore si bloqué par WebView / iFrame
    }
  }, []);

  // État du module Chimie 1 (Les solutions aqueuses — 3 manipulations)
  const [chemistryState, setChemistryState] = useState<ChemistryState>({
    experiment: 'conductivity',
    medium: 'saline',
    circuitClosed: true,
    temperatureC: 25,
    solute: 'hcl',
    cInitial: 0.1,
    vInitialMl: 10,
    vFinalMl: 10,
    ecoMode: false,
  });

  const [chemPresetReq, setChemPresetReq] = useState<{
    preset: ChemCameraPreset;
    seq: number;
  } | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);

  // Synchronisation du mode Éco sur les deux laboratoires 3D
  const handleToggleEcoMode = useCallback(() => {
    setEcoMode((prev) => {
      const next = !prev;
      setCircuitState((c) => ({ ...c, ecoMode: next }));
      setChemistryState((ch) => ({ ...ch, ecoMode: next }));
      return next;
    });
  }, []);

  // Handlers Physique
  const physicsMetrics = useMemo(
    () =>
      computeCircuitMetrics(
        circuitState.isClosed,
        circuitState.voltage,
        circuitState.resistance
      ),
    [circuitState.isClosed, circuitState.voltage, circuitState.resistance]
  );

  const handleToggleSwitch = useCallback(() => {
    setCircuitState((prev) => ({ ...prev, isClosed: !prev.isClosed }));
  }, []);

  const handleChangeVoltage = useCallback((voltage: number) => {
    setCircuitState((prev) => ({ ...prev, voltage }));
  }, []);

  const handleChangeResistance = useCallback((resistance: number) => {
    setCircuitState((prev) => ({ ...prev, resistance }));
  }, []);

  const handleChangeFlowMode = useCallback((flowMode: FlowMode) => {
    setCircuitState((prev) => ({ ...prev, flowMode }));
  }, []);

  const handleSelectPhysicsCamera = useCallback((preset: CameraPreset) => {
    setCircuitPresetReq((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleRecordMeasurement = useCallback(() => {
    const m = computeCircuitMetrics(
      circuitState.isClosed,
      circuitState.voltage,
      circuitState.resistance
    );
    const row: MeasurementRow = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      voltage: circuitState.voltage,
      current: m.i,
      resistance: circuitState.resistance,
      power: m.p,
    };
    setMeasurements((prev) => [...prev.slice(-11), row]);
  }, [circuitState]);

  const handleClearMeasurements = useCallback(() => {
    setMeasurements([]);
  }, []);

  // Handlers Chimie 1
  const condMetrics = useMemo(
    () => computeConductivityMetrics(chemistryState.medium, chemistryState.circuitClosed),
    [chemistryState.medium, chemistryState.circuitClosed]
  );

  const autoMetrics = useMemo(
    () => computeAutoprotolysisMetrics(chemistryState.temperatureC),
    [chemistryState.temperatureC]
  );

  const dilutionMetrics = useMemo(
    () =>
      computeDilutionMetrics(
        chemistryState.solute,
        chemistryState.cInitial,
        chemistryState.vInitialMl,
        chemistryState.vFinalMl
      ),
    [
      chemistryState.solute,
      chemistryState.cInitial,
      chemistryState.vInitialMl,
      chemistryState.vFinalMl,
    ]
  );

  const handleChangeChemExperiment = useCallback((experiment: ChemExperimentId) => {
    setChemistryState((prev) => ({ ...prev, experiment }));
  }, []);

  const handleChangeMedium = useCallback((medium: ConductivityMedium) => {
    setChemistryState((prev) => ({ ...prev, medium }));
  }, []);

  const handleToggleChemCircuit = useCallback(() => {
    setChemistryState((prev) => ({ ...prev, circuitClosed: !prev.circuitClosed }));
  }, []);

  const handleChangeTemperature = useCallback((temperatureC: number) => {
    setChemistryState((prev) => ({ ...prev, temperatureC }));
  }, []);

  const handleChangeSolute = useCallback((solute: DilutionSolute) => {
    setChemistryState((prev) => ({ ...prev, solute }));
  }, []);

  const handleChangeCInitial = useCallback((cInitial: number) => {
    setChemistryState((prev) => ({ ...prev, cInitial }));
  }, []);

  const handleChangeVInitial = useCallback((vInitialMl: number) => {
    setChemistryState((prev) => ({
      ...prev,
      vInitialMl,
      vFinalMl: Math.max(vInitialMl, prev.vFinalMl),
    }));
  }, []);

  const handleChangeVFinal = useCallback((vFinalMl: number) => {
    setChemistryState((prev) => ({
      ...prev,
      vFinalMl: Math.max(prev.vInitialMl, Math.min(100, vFinalMl)),
    }));
  }, []);

  const handleSelectChemCamera = useCallback((preset: ChemCameraPreset) => {
    setChemPresetReq((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const currentFlows = circuitState.isClosed && physicsMetrics.i > 0;
  const canFullscreen =
    typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#0c1320] text-slate-100 md:flex-row landscape:flex-row">
      {/* Zone 3D principale (occupe tout l'espace à gauche en mode paysage / au-dessus en portrait) */}
      <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        {activeModule === 'chemistry' ? (
          <ChemistryViewport chemistryState={chemistryState} presetRequest={chemPresetReq} />
        ) : (
          <CircuitViewport
            circuitState={{ ...circuitState, ecoMode }}
            presetRequest={circuitPresetReq}
            onToggleSwitch={handleToggleSwitch}
          />
        )}

        {/* Barre supérieure compacte dans la scène 3D */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-2.5 pt-2 sm:px-4 sm:pt-2.5">
          <div className="pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700/80 bg-[#111b2e]/95 px-2 py-1 shadow-lg">
            <h1 className="hidden text-sm font-bold tracking-tight text-white whitespace-nowrap lg:block">
              Labo Tle D
            </h1>
            <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5">
              <button
                type="button"
                onClick={() => setActiveModule('chemistry')}
                className={`min-h-[36px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeModule === 'chemistry'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Chimie 1
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('physics')}
                className={`min-h-[36px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeModule === 'physics'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Circuit 3D
              </button>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {!isOnline && (
              <div className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/50 bg-[#111b2e]/95 px-2.5 py-2 text-xs font-medium text-amber-300 shadow-lg whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Hors-ligne</span>
              </div>
            )}

            {canFullscreen && (
              <button
                type="button"
                onClick={handleToggleLandscapeFullscreen}
                title={
                  isFullscreen
                    ? 'Quitter le plein écran'
                    : 'Plein écran en mode paysage'
                }
                aria-label={
                  isFullscreen
                    ? 'Quitter le plein écran'
                    : 'Passer en plein écran paysage'
                }
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111b2e]/95 px-2.5 py-2 text-xs font-semibold text-slate-100 shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
                ) : (
                  <>
                    <RotateCw
                      className="h-3.5 w-3.5 text-amber-400 md:hidden landscape:hidden"
                      aria-hidden="true"
                    />
                    <Maximize2
                      className="hidden h-4 w-4 text-sky-400 md:block landscape:block"
                      aria-hidden="true"
                    />
                  </>
                )}
                <span className="portrait:inline md:hidden landscape:hidden">Paysage</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111b2e]/95 px-3 py-2 text-xs font-semibold text-slate-100 shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Fiche TP</span>
            </button>

            <PWAInstallButton />
          </div>
        </header>

        {/* Bandeau télémétrie discret en bas à gauche de la paillasse 3D */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-5.5rem)] sm:left-4">
          {activeModule === 'physics' ? (
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-800 bg-[#111b2e]/92 px-3 py-1.5 text-xs shadow-lg">
              <div className="flex items-center gap-1.5 font-semibold">
                {currentFlows ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-300 whitespace-nowrap">Fermé</span>
                  </>
                ) : (
                  <>
                    <CircleSlash className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span className="text-slate-300 whitespace-nowrap">
                      {circuitState.isClosed ? 'U = 0 V' : 'Ouvert'}
                    </span>
                  </>
                )}
              </div>
              <span className="text-slate-600" aria-hidden="true">
                |
              </span>
              <div className="flex items-center gap-2.5 font-mono-tabular">
                <span>
                  <span className="text-slate-400">U </span>
                  <strong className="text-amber-300">{fmtFr(circuitState.voltage, 1)} V</strong>
                </span>
                <span>
                  <span className="text-slate-400">I </span>
                  <strong className="text-sky-300">{fmtFr(physicsMetrics.i, 2)} A</strong>
                </span>
                <span>
                  <span className="text-slate-400">R </span>
                  <strong className="text-slate-200">{circuitState.resistance} Ω</strong>
                </span>
                <span className="hidden sm:inline">
                  <span className="text-slate-400">P </span>
                  <strong className="text-slate-200">{fmtFr(physicsMetrics.p, 2)} W</strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-slate-800 bg-[#111b2e]/92 px-3 py-1.5 text-xs shadow-lg">
              {chemistryState.experiment === 'conductivity' && (
                <>
                  <span className="font-semibold text-sky-300">{condMetrics.label}</span>
                  <span className="text-slate-600" aria-hidden="true">
                    |
                  </span>
                  <span className="font-mono-tabular">
                    <span className="text-slate-400">I </span>
                    <strong className="text-amber-300">{condMetrics.currentLabel}</strong>
                  </span>
                  <span className="font-mono-tabular">
                    <span className="text-slate-400">pH </span>
                    <strong className="text-slate-200">{fmtFr(condMetrics.pH, 1)}</strong>
                  </span>
                </>
              )}

              {chemistryState.experiment === 'autoprotolysis' && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-tabular">
                  <span>
                    <span className="text-slate-400">T </span>
                    <strong className="text-amber-300">
                      {Math.round(chemistryState.temperatureC)} °C
                    </strong>
                  </span>
                  <span>
                    <span className="text-slate-400">pKe </span>
                    <strong className="text-sky-300">{fmtFr(autoMetrics.pKe, 1)}</strong>
                  </span>
                  <span>
                    <span className="text-slate-400">pH neutre </span>
                    <strong className="text-emerald-300">{fmtFr(autoMetrics.neutralPh, 2)}</strong>
                  </span>
                  <span className="hidden sm:inline">
                    <span className="text-slate-400">Ke </span>
                    <strong className="text-slate-200">{autoMetrics.keFormatted}</strong>
                  </span>
                </div>
              )}

              {chemistryState.experiment === 'dilution' && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-tabular">
                  <span>
                    <span className="text-slate-400">pH </span>
                    <strong className="text-amber-300">{fmtFr(dilutionMetrics.pH, 2)}</strong>
                  </span>
                  <span>
                    <span className="text-slate-400">C_après </span>
                    <strong className="text-sky-300">
                      {fmtSciUnicode(dilutionMetrics.cFinal)} mol/L
                    </strong>
                  </span>
                  <span className="hidden sm:inline">
                    <span className="text-slate-400">[H₃O⁺] </span>
                    <strong className="text-slate-200">
                      {fmtSciUnicode(dilutionMetrics.h3oConc)}
                    </strong>
                  </span>
                  <span>
                    <span className="text-slate-400">n </span>
                    <strong className="text-emerald-300">
                      {fmtFr(dilutionMetrics.nInitialMmol, 2)} mmol
                    </strong>
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Panneau latéral droit en mode paysage (ou panneau inférieur compact en portrait) */}
      {activeModule === 'physics' ? (
        <ControlDock
          state={{ ...circuitState, ecoMode }}
          measurementCount={measurements.length}
          onToggleSwitch={handleToggleSwitch}
          onChangeVoltage={handleChangeVoltage}
          onChangeResistance={handleChangeResistance}
          onChangeFlowMode={handleChangeFlowMode}
          onToggleEcoMode={handleToggleEcoMode}
          onSelectCamera={handleSelectPhysicsCamera}
          onRecordMeasurement={handleRecordMeasurement}
        />
      ) : (
        <ChemistryControlDock
          state={{ ...chemistryState, ecoMode }}
          onChangeExperiment={handleChangeChemExperiment}
          onChangeMedium={handleChangeMedium}
          onToggleCircuit={handleToggleChemCircuit}
          onChangeTemperature={handleChangeTemperature}
          onChangeSolute={handleChangeSolute}
          onChangeCInitial={handleChangeCInitial}
          onChangeVInitial={handleChangeVInitial}
          onChangeVFinal={handleChangeVFinal}
          onToggleEcoMode={handleToggleEcoMode}
          onSelectCamera={handleSelectChemCamera}
        />
      )}

      {/* Fiches TP selon le module actif */}
      {activeModule === 'physics' ? (
        <LabSheetModal
          isOpen={sheetOpen}
          onClose={() => setSheetOpen(false)}
          state={{ ...circuitState, ecoMode }}
          measurements={measurements}
          onRecordMeasurement={handleRecordMeasurement}
          onClearMeasurements={handleClearMeasurements}
        />
      ) : (
        <ChemistryLabSheetModal isOpen={sheetOpen} onClose={() => setSheetOpen(false)} />
      )}
    </div>
  );
}
