'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Delete, Plus, X } from 'lucide-react';
import {
  ACCENT_COLORS,
  STAMP_IDS,
  type PublicProfile,
  type StampId,
} from '@/lib/storage/types';
import { resolveTheme } from '@/lib/themes/themeConfig';
import { StampIcon } from './StampIcon';

interface ProfileOverlayProps {
  profiles: PublicProfile[];
  loading: boolean;
  inviteRequired: boolean;
  onUnlocked: (profile: PublicProfile) => void;
  onProfileCreated: (profile: PublicProfile) => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'BACK'] as const;

export default function ProfileOverlay({
  profiles,
  loading,
  inviteRequired,
  onUnlocked,
  onProfileCreated,
}: ProfileOverlayProps) {
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [submittingPin, setSubmittingPin] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [lockSeconds, setLockSeconds] = useState(0);

  // Create profile dialog state
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const dialogTitleId = useId();
  const nameInputId = useId();
  const pinInputId = useId();
  const inviteInputId = useId();

  const [newName, setNewName] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newStamp, setNewStamp] = useState<StampId>('shield');
  const [newColor, setNewColor] = useState<string>(ACCENT_COLORS[0].hex);
  const [newInvite, setNewInvite] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Countdown for 429 lockout
  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  const submitPin = useCallback(
    async (profile: PublicProfile, candidatePin: string) => {
      setSubmittingPin(true);
      setPinError(null);
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: profile.id, pin: candidatePin }),
        });
        const data = (await res.json()) as {
          profile?: PublicProfile;
          error?: string;
          retryAfterSeconds?: number;
        };

        if (!res.ok || !data.profile) {
          setPin('');
          setShakeKey((k) => k + 1);
          setPinError(data.error ?? 'Incorrect PIN.');
          if (res.status === 429 && data.retryAfterSeconds) {
            setLockSeconds(data.retryAfterSeconds);
          }
          return;
        }

        onUnlocked(data.profile);
      } catch {
        setPin('');
        setPinError('Network error. Please try again.');
      } finally {
        setSubmittingPin(false);
      }
    },
    [onUnlocked],
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (!selectedProfile || submittingPin || lockSeconds > 0) return;
      if (pin.length >= 4) return;
      const next = pin + digit;
      setPin(next);
      setPinError(null);
      if (next.length === 4) {
        void submitPin(selectedProfile, next);
      }
    },
    [selectedProfile, submittingPin, lockSeconds, pin, submitPin],
  );

  // Physical keyboard support for PIN entry
  useEffect(() => {
    if (!selectedProfile) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialogRef.current?.open) return;
      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        appendDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        setPin((prev) => prev.slice(0, -1));
        setPinError(null);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedProfile(null);
        setPin('');
        setPinError(null);
        setLockSeconds(0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProfile, appendDigit]);

  const openCreateDialog = () => {
    setCreateError(null);
    setNewName('');
    setNewPin('');
    setNewStamp('shield');
    setNewColor(ACCENT_COLORS[0].hex);
    setNewInvite('');
    dialogRef.current?.showModal();
  };

  const closeCreateDialog = () => {
    dialogRef.current?.close();
  };

  const handleCreateProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    const trimmedName = newName.trim();
    if (!trimmedName) {
      setCreateError('Enter a name for this desk.');
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setCreateError('PIN must be exactly 4 digits.');
      return;
    }
    if (inviteRequired && !newInvite.trim()) {
      setCreateError('Enter the family invite code.');
      return;
    }

    setCreating(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: trimmedName,
          pin: newPin,
          avatarStamp: newStamp,
          accentColor: newColor,
          inviteCode: inviteRequired ? newInvite.trim() : undefined,
        }),
      });
      const data = (await res.json()) as {
        profile?: PublicProfile;
        error?: string;
      };

      if (!res.ok || !data.profile) {
        setCreateError(data.error ?? 'Could not create desk.');
        return;
      }

      closeCreateDialog();
      onProfileCreated(data.profile);
    } catch {
      setCreateError('Network error while creating desk.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b0907]/50 via-[#0c0907]/38 to-[#0a0806]/68 px-4 py-8 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl border border-[#c89b3c]/30 bg-[#14110d]/78 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-md sm:p-8">
        {/* Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="font-mono text-[10px] uppercase tracking-[0.38em] text-[#c89b3c]/85">
            TYPO · ARCHIVAL BUREAU
          </span>
          <h1 className="mt-2 font-display text-3xl tracking-wide text-[#f0e4ca] sm:text-4xl">
            {selectedProfile ? selectedProfile.display_name : "Who's at the desk?"}
          </h1>
          <p className="mt-1 font-mono text-xs text-[#b5a78a]">
            {selectedProfile
              ? 'Enter your 4-digit clearance PIN'
              : 'Select your personal dossier station or establish a new desk.'}
          </p>
        </div>

        {/* Profile Grid View */}
        {!selectedProfile && (
          <>
            {loading ? (
              <div className="py-12 text-center font-mono text-xs uppercase tracking-widest text-[#b5a78a]">
                Inspecting desk roster…
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                {profiles.map((profile) => {
                  const pTheme = resolveTheme(profile.theme_id);
                  const docCount = profile.document_count ?? 0;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => {
                        setSelectedProfile(profile);
                        setPin('');
                        setPinError(null);
                        setLockSeconds(0);
                      }}
                      className="group flex flex-col items-center border border-[#c89b3c]/25 bg-[#1d1812]/80 px-4 py-5 text-center transition duration-200 hover:-translate-y-0.5 hover:border-[#c89b3c]/70 hover:bg-[#251e16]/90 focus-visible:outline-2 focus-visible:outline-[#c89b3c]"
                    >
                      <div
                        className="flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-inner transition-transform duration-200 group-hover:scale-105"
                        style={{
                          borderColor: profile.accent_color,
                          backgroundColor: `${profile.accent_color}24`,
                          color: profile.accent_color,
                        }}
                      >
                        <StampIcon stamp={profile.avatar_stamp} className="h-6 w-6" />
                      </div>
                      <span className="mt-3 line-clamp-1 font-display text-lg tracking-wide text-[#efe3c8]">
                        {profile.display_name}
                      </span>
                      <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#b4a587]">
                        {docCount} {docCount === 1 ? 'File' : 'Files'}
                      </span>
                      <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#c89b3c]/25 bg-black/25 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[#ccbda0]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            background: `linear-gradient(135deg, ${pTheme.swatch} 50%, ${pTheme.accentSwatch} 50%)`,
                          }}
                        />
                        {pTheme.shortName}
                      </span>
                    </button>
                  );
                })}

                {/* Add Profile Card */}
                <button
                  type="button"
                  onClick={openCreateDialog}
                  className="group flex flex-col items-center justify-center border border-dashed border-[#c89b3c]/40 bg-[#17130f]/55 px-4 py-5 text-center transition duration-200 hover:-translate-y-0.5 hover:border-[#c89b3c] hover:bg-[#201a13]/75 focus-visible:outline-2 focus-visible:outline-[#c89b3c]"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#c89b3c]/45 text-[#d7b46a] transition group-hover:bg-[#c89b3c]/15">
                    <Plus className="h-6 w-6" />
                  </div>
                  <span className="mt-3 font-display text-lg tracking-wide text-[#e5d4af]">
                    Add Profile
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#9c8e73]">
                    New Desk
                  </span>
                </button>
              </div>
            )}
          </>
        )}

        {/* PIN Entry View */}
        {selectedProfile && (
          <div className="mx-auto flex max-w-xs flex-col items-center">
            <div
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border-2"
              style={{
                borderColor: selectedProfile.accent_color,
                backgroundColor: `${selectedProfile.accent_color}24`,
                color: selectedProfile.accent_color,
              }}
            >
              <StampIcon stamp={selectedProfile.avatar_stamp} className="h-6 w-6" />
            </div>

            {/* 4-dot PIN display */}
            <div
              key={shakeKey}
              className={`mb-2 flex items-center gap-4 py-2 ${
                pinError ? 'animate-typo-shake' : ''
              }`}
              aria-label={`PIN entered: ${pin.length} of 4 digits`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <span
                    key={idx}
                    className={`h-4 w-4 rounded-full border transition-all duration-150 ${
                      filled
                        ? 'scale-110 border-[#e2be6e] bg-[#e2be6e] shadow-[0_0_12px_rgba(200,155,60,0.55)]'
                        : 'border-[#9e8e72] bg-transparent'
                    }`}
                  />
                );
              })}
            </div>

            <div className="mb-3 min-h-[1.25rem] text-center font-mono text-xs text-[#e07067]">
              {lockSeconds > 0
                ? `Desk locked. Retry in ${lockSeconds}s.`
                : pinError}
            </div>

            {/* Tactile keypad */}
            <div className="grid w-full grid-cols-3 gap-2">
              {KEYPAD_KEYS.map((key) => {
                if (key === 'C') {
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={submittingPin || pin.length === 0}
                      onClick={() => {
                        setPin('');
                        setPinError(null);
                      }}
                      className="h-12 border border-[#c89b3c]/25 bg-[#1b1611] font-mono text-xs uppercase tracking-widest text-[#b5a78a] transition hover:border-[#c89b3c]/60 hover:text-[#f0e4ca] disabled:opacity-40"
                    >
                      CLR
                    </button>
                  );
                }
                if (key === 'BACK') {
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-label="Backspace"
                      disabled={submittingPin || pin.length === 0}
                      onClick={() => {
                        setPin((prev) => prev.slice(0, -1));
                        setPinError(null);
                      }}
                      className="flex h-12 items-center justify-center border border-[#c89b3c]/25 bg-[#1b1611] text-[#b5a78a] transition hover:border-[#c89b3c]/60 hover:text-[#f0e4ca] disabled:opacity-40"
                    >
                      <Delete className="h-4 w-4" />
                    </button>
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={submittingPin || lockSeconds > 0}
                    onClick={() => appendDigit(key)}
                    className="h-12 border border-[#c89b3c]/30 bg-[#1f1913] font-display text-xl text-[#efe3c8] transition hover:border-[#c89b3c] hover:bg-[#2a2118] active:scale-95 disabled:opacity-40"
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedProfile(null);
                setPin('');
                setPinError(null);
                setLockSeconds(0);
              }}
              className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-[#b5a78a] transition hover:text-[#f0e4ca]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Desks
            </button>
          </div>
        )}
      </div>

      {/* Native <dialog> Create Profile Modal (no redundant role/aria-modal) */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        className="m-auto w-full max-w-md border border-[#c89b3c]/45 bg-[#16120e] p-0 text-[#ebe0c8] shadow-[0_30px_90px_rgba(0,0,0,0.85)]"
      >
        <form onSubmit={handleCreateProfile} className="p-6">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <h1
                id={dialogTitleId}
                className="font-display text-2xl tracking-wide text-[#f0e4ca]"
              >
                Assign New Desk
              </h1>
              <p className="mt-0.5 font-mono text-[11px] text-[#a99a7c]">
                Personal dossier station protected by a 4-digit PIN.
              </p>
            </div>
            <button
              type="button"
              onClick={closeCreateDialog}
              aria-label="Close dialog"
              className="p-1 text-[#a99a7c] transition hover:text-[#f0e4ca]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor={nameInputId}
                className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#c89b3c]"
              >
                Display Name
              </label>
              <input
                id={nameInputId}
                type="text"
                autoFocus
                required
                maxLength={32}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Eleanor"
                className="mt-1.5 w-full border border-[#c89b3c]/30 bg-[#0f0c09] px-3 py-2 font-mono text-sm text-[#f0e4ca] placeholder-[#6c614c] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor={pinInputId}
                className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#c89b3c]"
              >
                4-Digit PIN
              </label>
              <input
                id={pinInputId}
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                required
                maxLength={4}
                value={newPin}
                onChange={(e) =>
                  setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                className="mt-1.5 w-full border border-[#c89b3c]/30 bg-[#0f0c09] px-3 py-2 font-mono text-sm tracking-[0.5em] text-[#f0e4ca] placeholder-[#6c614c] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>

            <div>
              <span className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#c89b3c]">
                Stamp Emblem
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {STAMP_IDS.map((stamp) => {
                  const active = stamp === newStamp;
                  return (
                    <button
                      key={stamp}
                      type="button"
                      aria-label={stamp}
                      aria-pressed={active}
                      onClick={() => setNewStamp(stamp)}
                      className={`flex h-10 items-center justify-center border transition ${
                        active
                          ? 'border-[#c89b3c] bg-[#c89b3c]/20 text-[#f3d893]'
                          : 'border-[#c89b3c]/20 bg-[#120f0b] text-[#9e9075] hover:border-[#c89b3c]/50'
                      }`}
                    >
                      <StampIcon stamp={stamp} className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#c89b3c]">
                Wax Accent
              </span>
              <div className="mt-1.5 flex items-center gap-2.5">
                {ACCENT_COLORS.map((color) => {
                  const active = color.hex === newColor;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      title={color.label}
                      aria-label={color.label}
                      aria-pressed={active}
                      onClick={() => setNewColor(color.hex)}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        active
                          ? 'scale-110 border-[#f5e7c6]'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: color.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {inviteRequired && (
              <div>
                <label
                  htmlFor={inviteInputId}
                  className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#c89b3c]"
                >
                  Family Invite Code
                </label>
                <input
                  id={inviteInputId}
                  type="password"
                  required
                  value={newInvite}
                  onChange={(e) => setNewInvite(e.target.value)}
                  placeholder="Required to register"
                  className="mt-1.5 w-full border border-[#c89b3c]/30 bg-[#0f0c09] px-3 py-2 font-mono text-sm text-[#f0e4ca] placeholder-[#6c614c] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
            )}

            {createError && (
              <p className="font-mono text-xs text-[#e07067]">{createError}</p>
            )}
          </div>

          <div className="mt-6 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeCreateDialog}
              className="border border-[#c89b3c]/25 px-4 py-2 font-mono text-xs uppercase tracking-widest text-[#b5a78a] transition hover:text-[#f0e4ca]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="border border-[#c89b3c] bg-[#c89b3c]/20 px-4 py-2 font-mono text-xs uppercase tracking-widest text-[#f5dba0] transition hover:bg-[#c89b3c]/35 disabled:opacity-50"
            >
              {creating ? 'Creating…' : 'Create Desk'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
