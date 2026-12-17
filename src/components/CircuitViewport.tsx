import React, { useEffect, useRef, useState } from 'react';
import { CircuitLabScene } from '../scene/CircuitLabScene';
import { CameraPreset, CircuitState } from '../types/circuit';

interface CircuitViewportProps {
  circuitState: CircuitState;
  presetRequest: { preset: CameraPreset; seq: number } | null;
  onToggleSwitch: () => void;
}

export const CircuitViewport: React.FC<CircuitViewportProps> = ({
  circuitState,
  presetRequest,
  onToggleSwitch,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CircuitLabScene | null>(null);
  const toggleRef = useRef(onToggleSwitch);
  const latestStateRef = useRef(circuitState);
  latestStateRef.current = circuitState;
  const [contextLost, setContextLost] = useState(false);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    toggleRef.current = onToggleSwitch;
  }, [onToggleSwitch]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        const instance = new CircuitLabScene({
          container,
          initialState: latestStateRef.current,
          onToggleSwitch: () => toggleRef.current(),
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        });
        if (cancelled) {
          instance.dispose();
          return;
        }
        sceneRef.current = instance;
      } catch {
        if (!cancelled) {
          setWebglError(true);
        }
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateState(circuitState);
  }, [circuitState]);

  useEffect(() => {
    if (presetRequest) {
      sceneRef.current?.focusPreset(presetRequest.preset);
    }
  }, [presetRequest]);

  if (webglError || contextLost) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#0c1320] p-6 text-center">
        <div className="max-w-sm rounded-2xl border border-slate-700 bg-[#111b2e] p-6">
          <h2 className="text-lg font-semibold text-slate-100">
            Rendu 3D momentanément indisponible
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            {contextLost
              ? 'Le contexte graphique WebGL a été suspendu par le téléphone.'
              : 'Votre navigateur ne prend pas en charge WebGL pour afficher la scène 3D.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-full w-full touch-none select-none"
      aria-label="Paillasse 3D du circuit électrique : pile, interrupteur à couteau et ampoule"
    />
  );
};
