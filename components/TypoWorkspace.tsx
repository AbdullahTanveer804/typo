'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, LogOut, Volume2, VolumeX } from 'lucide-react';
import { getTypewriterAudio } from '@/lib/audio/typewriterAudio';
import { renderDocumentToCanvas, renderFoldedFlapCanvas } from '@/lib/documents/paper-canvas';
import {
  createEmptyContent,
  estimatePageCount,
  extractTitleAndFirstLine,
  formatArchivalDate,
  formatFileNumber,
  isDocumentEmpty,
  parseDocumentContent,
  type DocumentContent,
} from '@/lib/documents/schema';
import type { DocumentRecord, PublicProfile, StorageMode } from '@/lib/storage/types';
import type { PaperScreenRect } from '@/lib/three/active-paper';
import type { HoverHit } from '@/lib/three/scene-manager';
import ProfileOverlay from './ProfileOverlay';
import { StampIcon } from './StampIcon';
import TypewriterEditor from './TypewriterEditor';
import type { TypewriterRoomHandle } from './TypewriterRoom';

const TypewriterRoom = dynamic(() => import('./TypewriterRoom'), {
  ssr: false,
});

type WorkspacePhase = 'auth' | 'desk' | 'transitioning' | 'typing';

const DRAFT_CACHE_PREFIX = 'typo:draft:';

function getDraftCacheKey(profileId: string, docId: string | null): string {
  return `${DRAFT_CACHE_PREFIX}${profileId}:${docId ?? 'new'}`;
}

export default function TypoWorkspace() {
  const roomRef = useRef<TypewriterRoomHandle | null>(null);
  const audio = useMemo(() => getTypewriterAudio(), []);

  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<PublicProfile | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode | null>(null);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [phase, setPhase] = useState<WorkspacePhase>('auth');
  const [hoveredHit, setHoveredHit] = useState<HoverHit>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());

  // Active document editing state
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeFileNumber, setActiveFileNumber] = useState<number | null>(null);
  const [activeContent, setActiveContent] = useState<DocumentContent>({
    version: 1,
    blocks: [{ id: 'init-blank', type: 'paragraph', runs: [{ text: '' }] }],
  });
  const [paperRect, setPaperRect] = useState<PaperScreenRect | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const latestContentRef = useRef<DocumentContent>(activeContent);
  const activeDocIdRef = useRef<string | null>(null);
  const activeFileNumRef = useRef<number | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const savePromiseRef = useRef<Promise<DocumentRecord | null> | null>(null);

  useEffect(() => {
    activeDocIdRef.current = activeDocId;
  }, [activeDocId]);

  useEffect(() => {
    activeFileNumRef.current = activeFileNumber;
  }, [activeFileNumber]);

  const showToast = useCallback((message: string) => {
    setStatusToast(message);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const timer = window.setTimeout(() => setStatusToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusToast]);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, [audio]);

  const toggleMute = () => {
    audio.unlock();
    const next = audio.toggleMute();
    setMuted(next);
  };

  const fetchDocuments = useCallback(async (): Promise<DocumentRecord[]> => {
    try {
      const res = await fetch('/api/documents', { cache: 'no-store' });
      if (!res.ok) {
        setDocuments([]);
        return [];
      }
      const data = (await res.json()) as { documents?: DocumentRecord[] };
      const docs = data.documents ?? [];
      setDocuments(docs);
      return docs;
    } catch {
      setDocuments([]);
      return [];
    }
  }, []);

  const refreshProfiles = useCallback(async () => {
    const res = await fetch('/api/auth/profiles', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      profiles?: PublicProfile[];
      storageMode?: StorageMode;
      inviteRequired?: boolean;
    };
    setProfiles(data.profiles ?? []);
    if (data.storageMode) setStorageMode(data.storageMode);
    if (typeof data.inviteRequired === 'boolean') {
      setInviteRequired(data.inviteRequired);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [meRes, profilesRes] = await Promise.all([
          fetch('/api/auth/me', { cache: 'no-store' }),
          fetch('/api/auth/profiles', { cache: 'no-store' }),
        ]);

        if (cancelled) return;

        if (profilesRes.ok) {
          const pData = (await profilesRes.json()) as {
            profiles?: PublicProfile[];
            storageMode?: StorageMode;
            inviteRequired?: boolean;
          };
          setProfiles(pData.profiles ?? []);
          if (pData.storageMode) setStorageMode(pData.storageMode);
          if (typeof pData.inviteRequired === 'boolean') {
            setInviteRequired(pData.inviteRequired);
          }
        }

        if (meRes.ok) {
          const mData = (await meRes.json()) as {
            profile?: PublicProfile | null;
            storageMode?: StorageMode;
            inviteRequired?: boolean;
          };
          if (mData.storageMode) setStorageMode(mData.storageMode);
          if (typeof mData.inviteRequired === 'boolean') {
            setInviteRequired(mData.inviteRequired);
          }
          if (mData.profile) {
            setActiveProfile(mData.profile);
            setPhase('desk');
            await fetchDocuments();
          }
        }
      } finally {
        if (!cancelled) setLoadingAuth(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchDocuments]);

  const persistDocument = useCallback(
    async (contentToSave: DocumentContent): Promise<DocumentRecord | null> => {
      if (isDocumentEmpty(contentToSave) && !activeDocIdRef.current) {
        return null;
      }

      const doSave = async (): Promise<DocumentRecord | null> => {
        setSaveStatus('saving');
        const { title, firstLine } = extractTitleAndFirstLine(
          contentToSave,
          activeFileNumRef.current ?? undefined,
        );
        const pageCount = estimatePageCount(contentToSave);

        try {
          const existingId = activeDocIdRef.current;
          const res = existingId
            ? await fetch(`/api/documents/${existingId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title,
                  first_line: firstLine,
                  content_json: contentToSave,
                  page_count: pageCount,
                  status: 'filed',
                }),
              })
            : await fetch('/api/documents', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title,
                  first_line: firstLine,
                  content_json: contentToSave,
                  page_count: pageCount,
                  status: 'filed',
                }),
              });

          if (!res.ok) {
            setSaveStatus('error');
            return null;
          }

          const data = (await res.json()) as { document?: DocumentRecord };
          if (!data.document) {
            setSaveStatus('error');
            return null;
          }

          activeDocIdRef.current = data.document.id;
          activeFileNumRef.current = data.document.file_number;
          setActiveDocId(data.document.id);
          setActiveFileNumber(data.document.file_number);
          setSaveStatus('saved');

          if (activeProfile) {
            try {
              window.localStorage.removeItem(getDraftCacheKey(activeProfile.id, null));
              window.localStorage.setItem(
                getDraftCacheKey(activeProfile.id, data.document.id),
                JSON.stringify(contentToSave),
              );
            } catch {
              // ignore storage quota errors
            }
          }

          return data.document;
        } catch {
          setSaveStatus('error');
          return null;
        }
      };

      const prev = savePromiseRef.current ?? Promise.resolve(null);
      const next = prev.then(doSave);
      savePromiseRef.current = next;
      return next;
    },
    [activeProfile],
  );

  // Best-effort flush on tab unload so refreshing never loses typed edits
  useEffect(() => {
    const handleUnload = () => {
      if (phase !== 'typing') return;
      const content = latestContentRef.current;
      if (isDocumentEmpty(content)) return;
      const existingId = activeDocIdRef.current;
      const { title, firstLine } = extractTitleAndFirstLine(
        content,
        activeFileNumRef.current ?? undefined,
      );
      const payload = JSON.stringify({
        title,
        first_line: firstLine,
        content_json: content,
        page_count: estimatePageCount(content),
        status: 'filed',
      });
      void fetch(existingId ? `/api/documents/${existingId}` : '/api/documents', {
        method: existingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    };

    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, [phase]);

  const handleContentChange = useCallback(
    (next: DocumentContent) => {
      latestContentRef.current = next;
      setActiveContent(next);
      setSaveStatus(isDocumentEmpty(next) ? 'idle' : 'saving');

      if (activeProfile) {
        try {
          window.localStorage.setItem(
            getDraftCacheKey(activeProfile.id, activeDocIdRef.current),
            JSON.stringify(next),
          );
        } catch {
          // ignore
        }
      }

      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        if (!isDocumentEmpty(next)) {
          void persistDocument(next);
        }
      }, 1500);
    },
    [activeProfile, persistDocument],
  );

  const handleOpenNewPaper = useCallback(async () => {
    if (phase !== 'desk' || !roomRef.current) return;
    audio.unlock();
    setPhase('transitioning');
    setHoveredHit(null);

    const empty = createEmptyContent();
    latestContentRef.current = empty;
    activeDocIdRef.current = null;
    activeFileNumRef.current = null;
    setActiveDocId(null);
    setActiveFileNumber(null);
    setActiveContent(empty);
    setSaveStatus('idle');

    const frontCanvas = await renderDocumentToCanvas(empty);
    const rect = await roomRef.current.openNewPaper(frontCanvas, audio);
    setPaperRect(rect);
    setPhase('typing');
  }, [audio, phase]);

  const handleReopenDocument = useCallback(
    async (docId: string) => {
      if (phase !== 'desk' || !roomRef.current) return;
      audio.unlock();
      setPhase('transitioning');
      setHoveredHit(null);

      try {
        const res = await fetch(`/api/documents/${docId}`, { cache: 'no-store' });
        if (!res.ok) {
          showToast('Could not open that dossier.');
          setPhase('desk');
          return;
        }
        const data = (await res.json()) as { document?: DocumentRecord };
        const doc = data.document;
        if (!doc) {
          setPhase('desk');
          return;
        }

        const parsed = parseDocumentContent(doc.content_json);
        latestContentRef.current = parsed;
        activeDocIdRef.current = doc.id;
        activeFileNumRef.current = doc.file_number;
        setActiveDocId(doc.id);
        setActiveFileNumber(doc.file_number);
        setActiveContent(parsed);
        setSaveStatus('saved');

        const [frontCanvas] = await Promise.all([renderDocumentToCanvas(parsed)]);
        const flapCanvas = renderFoldedFlapCanvas({
          fileNumber: doc.file_number,
          dateStr: formatArchivalDate(doc.updated_at || doc.created_at),
          firstLine: doc.first_line || doc.title || 'Untitled dispatch',
        });

        const rect = await roomRef.current.reopenFoldedPaper(
          doc.id,
          frontCanvas,
          flapCanvas,
          audio,
        );
        setPaperRect(rect);
        setPhase('typing');
      } catch {
        showToast('Unable to retrieve dossier.');
        setPhase('desk');
      }
    },
    [audio, phase, showToast],
  );

  const handleCloseActiveDocument = useCallback(async () => {
    if (phase !== 'typing' || !roomRef.current) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    audio.unlock();
    const content = latestContentRef.current;
    const isEmpty = isDocumentEmpty(content);
    const existingId = activeDocIdRef.current;

    setPhase('transitioning');
    setPaperRect(null);

    if (isEmpty) {
      // Remove any previously saved empty shell just in case
      if (existingId) {
        await fetch(`/api/documents/${existingId}`, { method: 'DELETE' }).catch(() => {});
        await fetchDocuments();
      }
      roomRef.current.revealHiddenFiledDoc();
      await roomRef.current.closeEmptyPaper(audio);
      setActiveDocId(null);
      setActiveFileNumber(null);
      setSaveStatus('idle');
      setPhase('desk');
      showToast('Blank sheet returned to stack.');
      return;
    }

    // Non-empty: save immediately, render onto 3D sheet & stamped flap, fold & file onto right pile
    const saved = await persistDocument(content);
    const { firstLine } = extractTitleAndFirstLine(
      content,
      saved?.file_number ?? activeFileNumRef.current ?? undefined,
    );
    const finalFileNum = saved?.file_number ?? activeFileNumRef.current ?? documents.length + 1;
    const frontCanvas = await renderDocumentToCanvas(content);
    const flapCanvas = renderFoldedFlapCanvas({
      fileNumber: finalFileNum,
      dateStr: formatArchivalDate(saved?.updated_at ?? saved?.created_at),
      firstLine,
    });

    await roomRef.current.foldAndFilePaper(frontCanvas, flapCanvas, audio);
    roomRef.current.revealHiddenFiledDoc();
    await fetchDocuments();

    setActiveDocId(null);
    setActiveFileNumber(null);
    setSaveStatus('idle');
    setPhase('desk');
    showToast(`${formatFileNumber(finalFileNum)} folded and filed.`);
  }, [audio, documents.length, fetchDocuments, persistDocument, phase, showToast]);

  const handleUnlocked = useCallback(
    async (profile: PublicProfile) => {
      audio.unlock();
      setActiveProfile(profile);
      setPhase('desk');
      await fetchDocuments();
      showToast(`Desk unlocked for ${profile.display_name}.`);
    },
    [audio, fetchDocuments, showToast],
  );

  const handleProfileCreated = useCallback(
    async (profile: PublicProfile) => {
      audio.unlock();
      await refreshProfiles();
      setActiveProfile(profile);
      setDocuments([]);
      setPhase('desk');
      showToast(`New desk assigned to ${profile.display_name}.`);
    },
    [audio, refreshProfiles, showToast],
  );

  const handleSwitchDesk = useCallback(async () => {
    if (phase === 'typing') {
      await handleCloseActiveDocument();
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setActiveProfile(null);
      setDocuments([]);
      setHoveredHit(null);
      setPhase('auth');
      void refreshProfiles();
    }
  }, [handleCloseActiveDocument, phase, refreshProfiles]);

  const handleSelectHit = useCallback(
    (hit: Exclude<HoverHit, null>) => {
      if (!activeProfile || phase !== 'desk') return;
      if (hit.kind === 'blank-stack') {
        void handleOpenNewPaper();
      } else if (hit.kind === 'filed-doc') {
        void handleReopenDocument(hit.documentId);
      }
    },
    [activeProfile, handleOpenNewPaper, handleReopenDocument, phase],
  );

  const cameraMode =
    phase === 'auth' ? 'establishing' : phase === 'desk' ? 'desk' : 'typing';

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* Live 3D WWII Room immediately rendered on load */}
      <TypewriterRoom
        ref={roomRef}
        cameraMode={cameraMode}
        documents={documents}
        onHoverHit={setHoveredHit}
        onSelectHit={handleSelectHit}
        onPaperRectChange={(rect) => {
          if (phase === 'typing') setPaperRect(rect);
        }}
      />

      {/* Top HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between p-4 sm:p-5">
        <div className="flex flex-col items-start gap-2">
          {phase !== 'typing' && storageMode === 'local' && (
            <span className="pointer-events-auto inline-flex items-center gap-1.5 border border-[#c89b3c]/35 bg-[#15110d]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#dec077] backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c89b3c]" />
              Local Mode
            </span>
          )}

          {activeProfile && phase === 'desk' && (
            <div className="pointer-events-auto flex items-center gap-2.5 border border-[#c89b3c]/25 bg-[#15110d]/72 px-3 py-1.5 backdrop-blur-sm">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full border"
                style={{
                  borderColor: activeProfile.accent_color,
                  color: activeProfile.accent_color,
                }}
              >
                <StampIcon stamp={activeProfile.avatar_stamp} className="h-3.5 w-3.5" />
              </span>
              <span className="font-display text-sm tracking-wide text-[#f0e4ca]">
                {activeProfile.display_name}
              </span>
              <span className="border-l border-[#c89b3c]/20 pl-2.5 font-mono text-[10px] uppercase tracking-wider text-[#b3a487]">
                {documents.length} {documents.length === 1 ? 'File' : 'Files'}
              </span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute typewriter audio' : 'Mute typewriter audio'}
            aria-pressed={muted}
            title={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-8 w-8 items-center justify-center border border-[#c89b3c]/35 bg-[#15110d]/75 text-[#e8dcc2] backdrop-blur-sm transition hover:border-[#c89b3c] hover:bg-[#221b14]"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-[#a99878]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#c89b3c]" />
            )}
          </button>

          {activeProfile && phase === 'desk' && (
            <button
              type="button"
              onClick={handleSwitchDesk}
              className="inline-flex items-center gap-1.5 border border-[#c89b3c]/35 bg-[#15110d]/75 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#e8dcc2] backdrop-blur-sm transition hover:border-[#c89b3c] hover:bg-[#221b14]"
            >
              <LogOut className="h-3.5 w-3.5 text-[#c89b3c]" />
              Switch Desk
            </button>
          )}
        </div>
      </div>

      {/* Hover hint for interactive 3D paper stacks when at desk */}
      {activeProfile && phase === 'desk' && hoveredHit && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 border border-[#c89b3c]/35 bg-[#14100c]/85 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#edd59c] backdrop-blur-sm">
          {hoveredHit.kind === 'blank-stack' ? (
            'Blank Sheets — Click to Load New Sheet'
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen className="h-3 w-3" />
              {formatFileNumber(hoveredHit.fileNumber)} — {hoveredHit.title}
            </span>
          )}
        </div>
      )}

      {/* Active Desk Primary Action */}
      {activeProfile && phase === 'desk' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex flex-col items-center gap-2 px-4">
          <button
            type="button"
            onClick={() => void handleOpenNewPaper()}
            className="pointer-events-auto inline-flex items-center gap-2 border border-[#c89b3c]/65 bg-[#17130e]/82 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.22em] text-[#f3dca2] shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#e6bf69] hover:bg-[#241d15]/90"
          >
            + Start new document
          </button>
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#b4a485]/70">
            Drag to orbit · Scroll to zoom · Click stacks to load or reopen
          </span>
        </div>
      )}

      {/* Hybrid Synchronized Rich Typewriter Editor */}
      {activeProfile && phase === 'typing' && (
        <TypewriterEditor
          key={activeDocId ?? 'new-sheet'}
          initialContent={activeContent}
          fileNumber={activeFileNumber}
          paperRect={paperRect}
          saveStatus={saveStatus}
          audio={audio}
          onContentChange={handleContentChange}
          onCloseRequest={() => void handleCloseActiveDocument()}
          onKeyStrike={(seed) => roomRef.current?.triggerKeyStrike(seed)}
          onCarriageColumn={(normX) => roomRef.current?.setCarriageColumn(normX)}
          onCarriageReturn={() => roomRef.current?.triggerCarriageReturn()}
          onRollPlaten={(delta) => roomRef.current?.rollPlaten(delta)}
        />
      )}

      {/* Transient Archival Status Banner */}
      {statusToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 border border-[#c89b3c]/45 bg-[#16120e]/92 px-4 py-2 font-mono text-xs text-[#f0e4ca] shadow-xl backdrop-blur-md"
        >
          {statusToast}
        </div>
      )}

      {/* Netflix-style Profile Picker Overlay */}
      {!activeProfile && (
        <ProfileOverlay
          profiles={profiles}
          loading={loadingAuth}
          inviteRequired={inviteRequired}
          onUnlocked={handleUnlocked}
          onProfileCreated={handleProfileCreated}
        />
      )}
    </main>
  );
}
