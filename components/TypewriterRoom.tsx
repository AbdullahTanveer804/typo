'use client';

import { useEffect, useRef, useState } from 'react';
import {
  SceneManager,
  type CameraMode,
  type InteractivePropId,
} from '@/lib/three/scene-manager';

interface TypewriterRoomProps {
  cameraMode: CameraMode;
  documentCount: number;
  onHoverProp?: (prop: InteractivePropId | null) => void;
  onSelectProp?: (prop: InteractivePropId) => void;
}

export default function TypewriterRoom({
  cameraMode,
  documentCount,
  onHoverProp,
  onSelectProp,
}: TypewriterRoomProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<SceneManager | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({ onHoverProp, onSelectProp });
  useEffect(() => {
    callbacksRef.current = { onHoverProp, onSelectProp };
  }, [onHoverProp, onSelectProp]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const manager = new SceneManager(container, {
      onHoverProp: (prop) => callbacksRef.current.onHoverProp?.(prop),
      onSelectProp: (prop) => callbacksRef.current.onSelectProp?.(prop),
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    managerRef.current = manager;

    return () => {
      manager.dispose();
      managerRef.current = null;
    };
  }, []);

  useEffect(() => {
    managerRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    managerRef.current?.setDocumentCount(documentCount);
  }, [documentCount]);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#0c0a08]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive 3D WWII typewriter room"
      />
      {contextLost && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6">
          <div className="max-w-sm border border-[#c89b3c]/40 bg-[#181410] p-6 text-center text-[#e8dcc2] shadow-2xl">
            <h2 className="font-display text-xl tracking-wide text-[#e5c171]">
              Graphics Context Interrupted
            </h2>
            <p className="mt-2 font-mono text-xs leading-relaxed text-[#b9ab8f]">
              WebGL paused temporarily. Waiting for the browser to restore the
              3D room—or reload the page to resume immediately.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 border border-[#c89b3c]/60 bg-[#c89b3c]/15 px-4 py-2 font-mono text-xs uppercase tracking-widest text-[#f1d594] transition hover:bg-[#c89b3c]/30"
            >
              Reload Room
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
