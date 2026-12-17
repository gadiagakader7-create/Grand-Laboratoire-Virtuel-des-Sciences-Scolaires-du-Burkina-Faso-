import React, { useEffect, useRef, useState } from 'react';
import { ChemistryLabScene } from '../scene/ChemistryLabScene';
import { ChemCameraPreset, ChemistryState } from '../types/chemistry';

interface ChemistryViewportProps {
  chemistryState: ChemistryState;
  presetRequest: { preset: ChemCameraPreset; seq: number } | null;
}

export const ChemistryViewport: React.FC<ChemistryViewportProps> = ({
  chemistryState,
  presetRequest,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChemistryLabScene | null>(null);
  const latestStateRef = useRef(chemistryState);
  latestStateRef.current = chemistryState;
  const [contextLost, setContextLost] = useState(false);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        const instance = new ChemistryLabScene({
          container,
          initialState: latestStateRef.current,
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
    sceneRef.current?.updateState(chemistryState);
  }, [chemistryState]);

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
              ? 'Le contexte WebGL a été mis en veille par votre téléphone.'
              : 'Votre navigateur ne prend pas en charge WebGL.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-full w-full touch-none select-none"
      aria-label="Paillasse 3D de Chimie : solutions aqueuses"
    />
  );
};
