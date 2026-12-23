'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { FilePlus2, FolderOpen, LogOut } from 'lucide-react';
import type { DocumentRecord, PublicProfile, StorageMode } from '@/lib/storage/types';
import type { InteractivePropId } from '@/lib/three/scene-manager';
import ProfileOverlay from './ProfileOverlay';
import { StampIcon } from './StampIcon';

const TypewriterRoom = dynamic(() => import('./TypewriterRoom'), {
  ssr: false,
});

export default function TypoWorkspace() {
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<PublicProfile | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode | null>(null);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [hoveredProp, setHoveredProp] = useState<InteractivePropId | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setStatusToast(message);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const timer = window.setTimeout(() => setStatusToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusToast]);

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await fetch('/api/documents', { cache: 'no-store' });
      if (!res.ok) {
        setDocuments([]);
        return;
      }
      const data = (await res.json()) as { documents?: DocumentRecord[] };
      setDocuments(data.documents ?? []);
    } catch {
      setDocuments([]);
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

  const handleUnlocked = useCallback(
    async (profile: PublicProfile) => {
      setActiveProfile(profile);
      await fetchDocuments();
      showToast(`Desk unlocked for ${profile.display_name}.`);
    },
    [fetchDocuments, showToast],
  );

  const handleProfileCreated = useCallback(
    async (profile: PublicProfile) => {
      await refreshProfiles();
      setActiveProfile(profile);
      setDocuments([]);
      showToast(`New desk assigned to ${profile.display_name}.`);
    },
    [refreshProfiles, showToast],
  );

  const handleSwitchDesk = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setActiveProfile(null);
      setDocuments([]);
      setHoveredProp(null);
      void refreshProfiles();
    }
  }, [refreshProfiles]);

  const handleStartNewDocument = useCallback(() => {
    showToast('New sheet ready — full typewriter editor arrives in Milestone 2.');
  }, [showToast]);

  const handleSelectProp = useCallback(
    (prop: InteractivePropId) => {
      if (!activeProfile) return;
      if (prop === 'blank-stack') {
        handleStartNewDocument();
      } else if (prop === 'filed-stack') {
        showToast(
          documents.length === 0
            ? 'Your filed dossier tray is empty.'
            : `${documents.length} filed ${
                documents.length === 1 ? 'dossier' : 'dossiers'
              } in tray.`,
        );
      }
    },
    [activeProfile, documents.length, handleStartNewDocument, showToast],
  );

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* Live 3D WWII Room immediately rendered on load */}
      <TypewriterRoom
        cameraMode={activeProfile ? 'desk' : 'establishing'}
        documentCount={documents.length}
        onHoverProp={setHoveredProp}
        onSelectProp={handleSelectProp}
      />

      {/* Top HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between p-4 sm:p-5">
        <div className="flex flex-col items-start gap-2">
          {storageMode === 'local' && (
            <span className="pointer-events-auto inline-flex items-center gap-1.5 border border-[#c89b3c]/35 bg-[#15110d]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#dec077] backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c89b3c]" />
              Local Mode
            </span>
          )}

          {activeProfile && (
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

        {activeProfile && (
          <button
            type="button"
            onClick={handleSwitchDesk}
            className="pointer-events-auto inline-flex items-center gap-1.5 border border-[#c89b3c]/35 bg-[#15110d]/75 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#e8dcc2] backdrop-blur-sm transition hover:border-[#c89b3c] hover:bg-[#221b14]"
          >
            <LogOut className="h-3.5 w-3.5 text-[#c89b3c]" />
            Switch Desk
          </button>
        )}
      </div>

      {/* Hover hint for interactive 3D paper stacks when unlocked */}
      {activeProfile && hoveredProp && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 border border-[#c89b3c]/35 bg-[#14100c]/82 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#edd59c] backdrop-blur-sm">
          {hoveredProp === 'blank-stack' ? (
            <span className="inline-flex items-center gap-1.5">
              <FilePlus2 className="h-3 w-3" /> Blank Sheets — Click to Start
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen className="h-3 w-3" /> Filed Stack ({documents.length})
            </span>
          )}
        </div>
      )}

      {/* Active Desk Primary Action */}
      {activeProfile && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex flex-col items-center gap-2 px-4">
          <button
            type="button"
            onClick={handleStartNewDocument}
            className="pointer-events-auto inline-flex items-center gap-2 border border-[#c89b3c]/65 bg-[#17130e]/82 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.22em] text-[#f3dca2] shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#e6bf69] hover:bg-[#241d15]/90"
          >
            + Start new document
          </button>
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#b4a485]/70">
            Drag to orbit · Scroll to zoom · Move cursor for lamp torch
          </span>
        </div>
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
