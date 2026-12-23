'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  FolderOpen,
  Image as ImageIcon,
  LogOut,
  Volume2,
  VolumeX,
  ZapOff,
} from 'lucide-react';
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
import {
  isValidThemeId,
  resolveTheme,
  type ThemeId,
} from '@/lib/themes/themeConfig';
import type { PaperScreenRect } from '@/lib/three/active-paper';
import type { HoverHit } from '@/lib/three/scene-manager';
import FilesDrawer from './FilesDrawer';
import ProfileOverlay from './ProfileOverlay';
import { StampIcon } from './StampIcon';
import ThemeSwitcher from './ThemeSwitcher';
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
  const [activeThemeId, setActiveThemeId] = useState<ThemeId>('wwii');
  const [savingTheme, setSavingTheme] = useState(false);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode | null>(null);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [phase, setPhase] = useState<WorkspacePhase>('auth');
  const [hoveredHit, setHoveredHit] = useState<HoverHit>(null);
  const [filesDrawerOpen, setFilesDrawerOpen] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());
  const [reducedMotion, setReducedMotion] = useState(false);

  // Respect system prefers-reduced-motion & load saved manual override without synchronous effect setState
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let nextInitial = mq.matches;
    try {
      const saved = window.localStorage.getItem('typo:reduced-motion');
      if (saved === '1' || saved === '0') {
        nextInitial = saved === '1';
      }
    } catch {
      // ignore storage errors
    }
    const rafId = window.requestAnimationFrame(() => setReducedMotion(nextInitial));
    const onChange = (e: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem('typo:reduced-motion')) return;
      } catch {
        // ignore
      }
      setReducedMotion(e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => {
      window.cancelAnimationFrame(rafId);
      mq.removeEventListener('change', onChange);
    };
  }, []);

  const toggleReducedMotion = () => {
    setReducedMotion((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('typo:reduced-motion', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeFileNumber, setActiveFileNumber] = useState<number | null>(null);
  const [editorSessionKey, setEditorSessionKey] = useState(0);
  const [activeContent, setActiveContent] = useState<DocumentContent>({
    version: 1,
    blocks: [{ id: 'init-blank', type: 'paragraph', runs: [{ text: '' }] }],
  });
  const [paperRect, setPaperRect] = useState<PaperScreenRect | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'local' | 'saving' | 'saved' | 'error'>('idle');

  const activeTheme = useMemo(() => resolveTheme(activeThemeId), [activeThemeId]);

  const latestContentRef = useRef<DocumentContent>(activeContent);
  const activeDocIdRef = useRef<string | null>(null);
  const activeFileNumRef = useRef<number | null>(null);
  const lastSavedJsonRef = useRef<string | null>(null);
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
    setMuted(audio.toggleMute());
  };

  const handleSelectTheme = useCallback(
    async (nextThemeId: ThemeId) => {
      setActiveThemeId(nextThemeId);
      audio.setRoomAcoustics(nextThemeId);

      const nextTheme = resolveTheme(nextThemeId);
      // Keep the 3D active sheet synced with the new theme (including photo filter)
      if (phase === 'typing' && roomRef.current) {
        const updatedCanvas = await renderDocumentToCanvas(latestContentRef.current, {
          theme: nextTheme,
        });
        roomRef.current.updateActivePaperTexture(updatedCanvas);
      }

      if (activeProfile) {
        setSavingTheme(true);
        try {
          const res = await fetch('/api/auth/me', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ themeId: nextThemeId }),
          });
          if (res.ok) {
            const data = (await res.json()) as { profile?: PublicProfile };
            if (data.profile) {
              setActiveProfile(data.profile);
              setProfiles((prev) =>
                prev.map((p) =>
                  p.id === data.profile!.id ? { ...p, theme_id: data.profile!.theme_id } : p,
                ),
              );
            }
          }
        } finally {
          setSavingTheme(false);
        }
      }
    },
    [activeProfile, audio, phase],
  );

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
            const profTheme: ThemeId = isValidThemeId(mData.profile.theme_id)
              ? mData.profile.theme_id
              : 'wwii';
            setActiveProfile(mData.profile);
            setActiveThemeId(profTheme);
            audio.setRoomAcoustics(profTheme);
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
  }, [audio, fetchDocuments]);

  const persistDocument = useCallback(
    async (contentToSave: DocumentContent): Promise<DocumentRecord | null> => {
      if (isDocumentEmpty(contentToSave) && !activeDocIdRef.current) {
        return null;
      }

      const serialized = JSON.stringify(contentToSave);
      if (activeDocIdRef.current && lastSavedJsonRef.current === serialized) {
        setSaveStatus('saved');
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
          lastSavedJsonRef.current = serialized;
          setActiveDocId(data.document.id);
          setActiveFileNumber(data.document.file_number);
          setSaveStatus('saved');

          if (activeProfile) {
            try {
              window.localStorage.removeItem(getDraftCacheKey(activeProfile.id, null));
              window.localStorage.removeItem(getDraftCacheKey(activeProfile.id, data.document.id));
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

  useEffect(() => {
    const handleUnload = () => {
      if (phase !== 'typing') return;
      const content = latestContentRef.current;
      if (isDocumentEmpty(content)) return;
      const existingId = activeDocIdRef.current;
      if (existingId && lastSavedJsonRef.current === JSON.stringify(content)) return;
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

  // Editing stays 100% local in memory + localStorage; API only runs on Fold/Close or tab unload.
  const handleContentChange = useCallback(
    (next: DocumentContent) => {
      latestContentRef.current = next;
      setActiveContent(next);
      setSaveStatus(isDocumentEmpty(next) ? 'idle' : 'local');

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
    },
    [activeProfile],
  );

  const handleOpenNewPaper = useCallback(async () => {
    if (phase !== 'desk' || !roomRef.current) return;
    audio.unlock();
    setPhase('transitioning');
    setHoveredHit(null);
    setFilesDrawerOpen(false);

    const empty = createEmptyContent();
    latestContentRef.current = empty;
    activeDocIdRef.current = null;
    activeFileNumRef.current = null;
    lastSavedJsonRef.current = null;
    setActiveDocId(null);
    setActiveFileNumber(null);
    setEditorSessionKey((k) => k + 1);
    setActiveContent(empty);
    setSaveStatus('idle');

    const frontCanvas = await renderDocumentToCanvas(empty, { theme: activeTheme });
    const rect = await roomRef.current.openNewPaper(frontCanvas, audio);
    setPaperRect(rect);
    setPhase('typing');
  }, [activeTheme, audio, phase]);

  const handleReopenDocument = useCallback(
    async (docId: string) => {
      if (phase !== 'desk' || !roomRef.current) return;
      audio.unlock();
      setPhase('transitioning');
      setHoveredHit(null);
      setFilesDrawerOpen(false);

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
        lastSavedJsonRef.current = JSON.stringify(parsed);
        setActiveDocId(doc.id);
        setActiveFileNumber(doc.file_number);
        setEditorSessionKey((k) => k + 1);
        setActiveContent(parsed);
        setSaveStatus('saved');

        const frontCanvas = await renderDocumentToCanvas(parsed, { theme: activeTheme });
        const flapCanvas = renderFoldedFlapCanvas(
          {
            fileNumber: doc.file_number,
            dateStr: formatArchivalDate(doc.updated_at || doc.created_at),
            firstLine: doc.first_line || doc.title || 'Untitled dispatch',
          },
          activeTheme,
        );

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
    [activeTheme, audio, phase, showToast],
  );

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      const res = await fetch(`/api/documents/${docId}`, { method: 'DELETE' });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== docId));
        showToast('Dossier removed from cabinet.');
      } else {
        showToast('Could not remove dossier.');
      }
    },
    [showToast],
  );

  const handleCloseActiveDocument = useCallback(async () => {
    if (phase !== 'typing' || !roomRef.current) return;

    audio.unlock();
    const content = latestContentRef.current;
    const isEmpty = isDocumentEmpty(content);
    const existingId = activeDocIdRef.current;

    setPhase('transitioning');
    setPaperRect(null);

    if (isEmpty) {
      if (existingId) {
        await fetch(`/api/documents/${existingId}`, { method: 'DELETE' }).catch(() => {});
        await fetchDocuments();
      }
      if (activeProfile) {
        try {
          window.localStorage.removeItem(getDraftCacheKey(activeProfile.id, existingId));
        } catch {
          // ignore
        }
      }
      roomRef.current.revealHiddenFiledDoc();
      await roomRef.current.closeEmptyPaper(audio);
      activeDocIdRef.current = null;
      activeFileNumRef.current = null;
      lastSavedJsonRef.current = null;
      setActiveDocId(null);
      setActiveFileNumber(null);
      setSaveStatus('idle');
      setPhase('desk');
      showToast('Blank sheet returned to stack.');
      return;
    }

    const saved = await persistDocument(content);
    const { firstLine } = extractTitleAndFirstLine(
      content,
      saved?.file_number ?? activeFileNumRef.current ?? undefined,
    );
    const finalFileNum = saved?.file_number ?? activeFileNumRef.current ?? documents.length + 1;
    const frontCanvas = await renderDocumentToCanvas(content, { theme: activeTheme });
    const flapCanvas = renderFoldedFlapCanvas(
      {
        fileNumber: finalFileNum,
        dateStr: formatArchivalDate(saved?.updated_at ?? saved?.created_at),
        firstLine,
      },
      activeTheme,
    );

    await roomRef.current.foldAndFilePaper(frontCanvas, flapCanvas, audio);
    roomRef.current.revealHiddenFiledDoc();
    await fetchDocuments();

    activeDocIdRef.current = null;
    activeFileNumRef.current = null;
    lastSavedJsonRef.current = null;
    setActiveDocId(null);
    setActiveFileNumber(null);
    setSaveStatus('idle');
    setPhase('desk');
    showToast(`${formatFileNumber(finalFileNum)} folded and filed.`);
  }, [activeProfile, activeTheme, audio, documents.length, fetchDocuments, persistDocument, phase, showToast]);

  const handleUnlocked = useCallback(
    async (profile: PublicProfile) => {
      audio.unlock();
      const profTheme: ThemeId = isValidThemeId(profile.theme_id) ? profile.theme_id : 'wwii';
      setActiveProfile(profile);
      setActiveThemeId(profTheme);
      audio.setRoomAcoustics(profTheme);
      setPhase('desk');
      await fetchDocuments();
      showToast(`Desk unlocked for ${profile.display_name}.`);
    },
    [audio, fetchDocuments, showToast],
  );

  const handleProfileCreated = useCallback(
    async (profile: PublicProfile) => {
      audio.unlock();
      const profTheme: ThemeId = isValidThemeId(profile.theme_id) ? profile.theme_id : 'wwii';
      await refreshProfiles();
      setActiveProfile(profile);
      setActiveThemeId(profTheme);
      audio.setRoomAcoustics(profTheme);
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
    setFilesDrawerOpen(false);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setActiveProfile(null);
      setActiveThemeId('wwii');
      audio.setRoomAcoustics('wwii');
      setDocuments([]);
      setHoveredHit(null);
      setPhase('auth');
      void refreshProfiles();
    }
  }, [audio, handleCloseActiveDocument, phase, refreshProfiles]);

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
    <main className="relative h-[100dvh] w-screen overflow-hidden">
      <div className="no-print">
        <TypewriterRoom
          ref={roomRef}
          cameraMode={cameraMode}
          documents={documents}
          theme={activeTheme}
          reducedMotion={reducedMotion}
          onHoverHit={setHoveredHit}
          onSelectHit={handleSelectHit}
          onPaperRectChange={(rect) => {
            if (phase === 'typing') setPaperRect(rect);
          }}
        />
      </div>

      {/* Top HUD */}
      <div className="no-print pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-2.5 sm:p-5">
        <div className="flex flex-col items-start gap-2">
          {phase !== 'typing' && storageMode === 'local' && (
            <span
              className="pointer-events-auto inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] backdrop-blur-sm transition-colors duration-500"
              style={{
                backgroundColor: activeTheme.hudBg,
                borderColor: activeTheme.hudBorder,
                color: activeTheme.hudAccent,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: activeTheme.hudAccent }}
              />
              Local Mode
            </span>
          )}

          {activeProfile && phase === 'desk' && (
            <div
              className="pointer-events-auto flex items-center gap-2.5 border px-3 py-1.5 backdrop-blur-sm transition-colors duration-500"
              style={{
                backgroundColor: activeTheme.hudBg,
                borderColor: activeTheme.hudBorder,
                color: activeTheme.hudText,
              }}
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full border"
                style={{
                  borderColor: activeProfile.accent_color,
                  color: activeProfile.accent_color,
                }}
              >
                <StampIcon stamp={activeProfile.avatar_stamp} className="h-3.5 w-3.5" />
              </span>
              <span className="font-display text-sm tracking-wide">
                {activeProfile.display_name}
              </span>
              <span
                className="border-l pl-2.5 font-mono text-[10px] uppercase tracking-wider"
                style={{ borderColor: activeTheme.hudBorder, color: activeTheme.hudMuted }}
              >
                {documents.length} {documents.length === 1 ? 'File' : 'Files'}
              </span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          {activeProfile && (
            <ThemeSwitcher
              activeTheme={activeTheme}
              onSelectTheme={(id) => void handleSelectTheme(id)}
              saving={savingTheme}
            />
          )}

          {activeProfile && phase === 'desk' && (
            <button
              type="button"
              onClick={() => setFilesDrawerOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 border px-3 font-mono text-[11px] uppercase tracking-[0.16em] backdrop-blur-sm transition hover:brightness-115"
              style={{
                backgroundColor: activeTheme.hudBg,
                borderColor: activeTheme.hudBorder,
                color: activeTheme.hudText,
              }}
            >
              <FolderOpen className="h-3.5 w-3.5" style={{ color: activeTheme.hudAccent }} />
              Files
            </button>
          )}

          <button
            type="button"
            onClick={toggleReducedMotion}
            aria-label={reducedMotion ? 'Enable full motion animations' : 'Enable reduced motion mode'}
            aria-pressed={reducedMotion}
            title={reducedMotion ? 'Reduced motion ON (click for full motion)' : 'Reduce motion'}
            className="inline-flex h-8 w-8 items-center justify-center border backdrop-blur-sm transition hover:brightness-115 focus-visible:outline-2"
            style={{
              backgroundColor: activeTheme.hudBg,
              borderColor: reducedMotion ? activeTheme.hudAccent : activeTheme.hudBorder,
              color: reducedMotion ? activeTheme.hudAccent : activeTheme.hudMuted,
            }}
          >
            <ZapOff className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute typewriter audio' : 'Mute typewriter audio'}
            aria-pressed={muted}
            title={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-8 w-8 items-center justify-center border backdrop-blur-sm transition hover:brightness-115 focus-visible:outline-2"
            style={{
              backgroundColor: activeTheme.hudBg,
              borderColor: activeTheme.hudBorder,
              color: muted ? activeTheme.hudMuted : activeTheme.hudAccent,
            }}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          {activeProfile && phase === 'desk' && (
            <button
              type="button"
              onClick={handleSwitchDesk}
              aria-label="Switch Desk"
              className="inline-flex h-8 items-center gap-1.5 border px-2.5 sm:px-3 font-mono text-[11px] uppercase tracking-[0.16em] backdrop-blur-sm transition hover:brightness-115 focus-visible:outline-2"
              style={{
                backgroundColor: activeTheme.hudBg,
                borderColor: activeTheme.hudBorder,
                color: activeTheme.hudText,
              }}
            >
              <LogOut className="h-3.5 w-3.5" style={{ color: activeTheme.hudAccent }} />
              <span className="hidden sm:inline">Switch Desk</span>
            </button>
          )}
        </div>
      </div>

      {/* Enriched Hover Preview Tag over Interactive 3D Paper Stacks */}
      {activeProfile && phase === 'desk' && hoveredHit && (
        <div
          className="no-print pointer-events-none fixed left-1/2 top-16 z-20 max-w-xs -translate-x-1/2 border px-3.5 py-2 backdrop-blur-md shadow-xl transition-colors duration-300"
          style={{
            backgroundColor: activeTheme.hudBg,
            borderColor: activeTheme.hudBorder,
            color: activeTheme.hudText,
          }}
        >
          {hoveredHit.kind === 'blank-stack' ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.2em]">
              Blank Sheets — Click to Load New Sheet
            </p>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3 font-mono text-[10px]">
                <span className="font-semibold" style={{ color: activeTheme.hudAccent }}>
                  {formatFileNumber(hoveredHit.fileNumber)}
                </span>
                <span style={{ color: activeTheme.hudMuted }}>{hoveredHit.dateStr}</span>
              </div>
              <p className="line-clamp-1 font-display text-sm">{hoveredHit.title}</p>
              {hoveredHit.firstLine && hoveredHit.firstLine !== hoveredHit.title && (
                <p
                  className="line-clamp-1 font-mono text-[10px]"
                  style={{ color: activeTheme.hudMuted }}
                >
                  {hoveredHit.firstLine}
                </p>
              )}
              {(hoveredHit.hasPhotos || hoveredHit.hasChecklists) && (
                <div className="flex items-center gap-2 pt-0.5 font-mono text-[9px] uppercase tracking-wider">
                  {hoveredHit.hasChecklists && (
                    <span
                      className="inline-flex items-center gap-1 border px-1.5 py-0.5"
                      style={{ borderColor: activeTheme.hudBorder }}
                    >
                      <CheckSquare className="h-2.5 w-2.5" /> Checklist
                    </span>
                  )}
                  {hoveredHit.hasPhotos && (
                    <span
                      className="inline-flex items-center gap-1 border px-1.5 py-0.5"
                      style={{ borderColor: activeTheme.hudBorder }}
                    >
                      <ImageIcon className="h-2.5 w-2.5" /> Photo
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Desk Primary Action */}
      {activeProfile && phase === 'desk' && (
        <div className="no-print pointer-events-none fixed inset-x-0 bottom-6 z-20 flex flex-col items-center gap-2 px-4">
          <button
            type="button"
            onClick={() => void handleOpenNewPaper()}
            className="pointer-events-auto inline-flex items-center gap-2 border px-5 py-2.5 font-mono text-xs uppercase tracking-[0.22em] shadow-[0_10px_30px_rgba(0,0,0,0.4)] backdrop-blur-md transition hover:-translate-y-0.5 hover:brightness-115"
            style={{
              backgroundColor: activeTheme.hudBg,
              borderColor: activeTheme.hudAccent,
              color: activeTheme.hudText,
            }}
          >
            + Start new document
          </button>
          <span
            className="font-mono text-[10px] uppercase tracking-[0.22em]"
            style={{ color: activeTheme.hudMuted }}
          >
            Drag to orbit · Scroll to zoom · Click stacks or Files drawer
          </span>
        </div>
      )}

      {/* Quick Files Drawer ("Index Cabinet") */}
      {activeProfile && (
        <FilesDrawer
          open={filesDrawerOpen}
          documents={documents}
          theme={activeTheme}
          onClose={() => setFilesDrawerOpen(false)}
          onSelectDocument={(id) => void handleReopenDocument(id)}
          onDeleteDocument={handleDeleteDocument}
        />
      )}

      {/* Hybrid Synchronized Rich Typewriter Editor */}
      {activeProfile && phase === 'typing' && (
        <TypewriterEditor
          key={editorSessionKey}
          initialContent={activeContent}
          fileNumber={activeFileNumber}
          paperRect={paperRect}
          saveStatus={saveStatus}
          storageMode={storageMode}
          theme={activeTheme}
          reducedMotion={reducedMotion}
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
          className="no-print pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 border px-4 py-2 font-mono text-xs shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: activeTheme.hudBg,
            borderColor: activeTheme.hudBorder,
            color: activeTheme.hudText,
          }}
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
