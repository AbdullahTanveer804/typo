'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { TypewriterAudioEngine } from '@/lib/audio/typewriterAudio';
import type { DocumentRecord } from '@/lib/storage/types';
import type { ThemeConfig } from '@/lib/themes/themeConfig';
import type { PaperScreenRect } from '@/lib/three/active-paper';
import {
  SceneManager,
  type CameraMode,
  type HoverHit,
} from '@/lib/three/scene-manager';

export interface TypewriterRoomHandle {
  openNewPaper: (
    frontCanvas: HTMLCanvasElement,
    audio?: TypewriterAudioEngine,
  ) => Promise<PaperScreenRect>;
  closeEmptyPaper: (audio?: TypewriterAudioEngine) => Promise<void>;
  foldAndFilePaper: (
    frontCanvas: HTMLCanvasElement,
    backFlapCanvas: HTMLCanvasElement,
    audio?: TypewriterAudioEngine,
  ) => Promise<void>;
  reopenFoldedPaper: (
    docId: string,
    frontCanvas: HTMLCanvasElement,
    backFlapCanvas: HTMLCanvasElement,
    audio?: TypewriterAudioEngine,
  ) => Promise<PaperScreenRect>;
  triggerKeyStrike: (seed?: number) => void;
  setCarriageColumn: (normX: number) => void;
  triggerCarriageReturn: () => void;
  rollPlaten: (deltaRad: number) => void;
  updateActivePaperTexture: (frontCanvas: HTMLCanvasElement) => void;
  revealHiddenFiledDoc: () => void;
  getPaperScreenRect: () => PaperScreenRect | null;
}

interface TypewriterRoomProps {
  cameraMode: CameraMode;
  documents: DocumentRecord[];
  theme: ThemeConfig;
  reducedMotion?: boolean;
  onHoverHit?: (hit: HoverHit) => void;
  onSelectHit?: (hit: Exclude<HoverHit, null>) => void;
  onPaperRectChange?: (rect: PaperScreenRect | null) => void;
}

const TypewriterRoom = forwardRef<TypewriterRoomHandle, TypewriterRoomProps>(
  function TypewriterRoom(
    { cameraMode, documents, theme, reducedMotion = false, onHoverHit, onSelectHit, onPaperRectChange },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const managerRef = useRef<SceneManager | null>(null);
    const [contextLost, setContextLost] = useState(false);

    const callbacksRef = useRef({ onHoverHit, onSelectHit, onPaperRectChange });
    useEffect(() => {
      callbacksRef.current = { onHoverHit, onSelectHit, onPaperRectChange };
    }, [onHoverHit, onSelectHit, onPaperRectChange]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const manager = new SceneManager(container, {
        onHoverHit: (hit) => callbacksRef.current.onHoverHit?.(hit),
        onSelectHit: (hit) => callbacksRef.current.onSelectHit?.(hit),
        onPaperRectChange: (rect) => callbacksRef.current.onPaperRectChange?.(rect),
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
      // Only steer establishing/desk declaratively; typing/transitions are driven imperatively
      if (cameraMode === 'establishing' || cameraMode === 'desk') {
        managerRef.current?.setCameraMode(cameraMode);
      }
    }, [cameraMode]);

    useEffect(() => {
      managerRef.current?.setDocuments(documents, theme);
    }, [documents, theme]);

    const themeInitializedRef = useRef(false);
    useEffect(() => {
      if (!managerRef.current) return;
      managerRef.current.setTheme(theme, !themeInitializedRef.current);
      themeInitializedRef.current = true;
    }, [theme]);

    useImperativeHandle(ref, () => ({
      openNewPaper: (frontCanvas, audio) =>
        managerRef.current!.openNewPaper(frontCanvas, audio),
      closeEmptyPaper: (audio) => managerRef.current!.closeEmptyPaper(audio),
      foldAndFilePaper: (frontCanvas, backFlapCanvas, audio) =>
        managerRef.current!.foldAndFilePaper(frontCanvas, backFlapCanvas, audio),
      reopenFoldedPaper: (docId, frontCanvas, backFlapCanvas, audio) =>
        managerRef.current!.reopenFoldedPaper(docId, frontCanvas, backFlapCanvas, audio),
      triggerKeyStrike: (seed) => managerRef.current?.triggerKeyStrike(seed),
      setCarriageColumn: (normX) => managerRef.current?.setCarriageColumn(normX),
      triggerCarriageReturn: () => managerRef.current?.triggerCarriageReturn(),
      rollPlaten: (deltaRad) => managerRef.current?.rollPlaten(deltaRad),
      updateActivePaperTexture: (frontCanvas) =>
        managerRef.current?.updateActivePaperTexture(frontCanvas),
      revealHiddenFiledDoc: () => managerRef.current?.revealHiddenFiledDoc(),
      getPaperScreenRect: () => managerRef.current?.getPaperScreenRect() ?? null,
    }));

    useEffect(() => {
      managerRef.current?.setReducedMotion(reducedMotion);
    }, [reducedMotion]);

    return (
      <div className="fixed inset-0 h-[100dvh] w-screen overflow-hidden bg-[#0c0a08]">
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
  },
);

export default TypewriterRoom;
