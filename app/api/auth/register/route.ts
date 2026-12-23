import { NextResponse } from 'next/server';
import { hashPin, isValidPin, verifyInviteCode } from '@/lib/auth/crypto';
import { setSessionCookie } from '@/lib/auth/session';
import {
  ACCENT_COLORS,
  getStorage,
  getStorageMode,
  STAMP_IDS,
  type StampId,
} from '@/lib/storage';

interface RegisterBody {
  displayName?: unknown;
  pin?: unknown;
  avatarStamp?: unknown;
  accentColor?: unknown;
  inviteCode?: unknown;
}

const VALID_STAMPS = new Set<string>(STAMP_IDS);
const VALID_COLORS = new Set<string>(ACCENT_COLORS.map((c) => c.hex.toLowerCase()));

export async function POST(request: Request) {
  let body: RegisterBody;
  try {
    body = (await request.json()) as RegisterBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const displayName =
    typeof body.displayName === 'string' ? body.displayName.trim() : '';
  if (displayName.length < 1 || displayName.length > 32) {
    return NextResponse.json(
      { error: 'Display name must be between 1 and 32 characters.' },
      { status: 400 },
    );
  }

  if (!isValidPin(body.pin)) {
    return NextResponse.json(
      { error: 'PIN must be exactly 4 digits.' },
      { status: 400 },
    );
  }

  const expectedInvite = process.env.FAMILY_INVITE_CODE?.trim();
  if (expectedInvite) {
    const providedInvite =
      typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
    if (!providedInvite || !verifyInviteCode(providedInvite, expectedInvite)) {
      return NextResponse.json(
        { error: 'Invalid family invite code.' },
        { status: 403 },
      );
    }
  }

  const requestedStamp =
    typeof body.avatarStamp === 'string' ? body.avatarStamp : 'shield';
  const avatarStamp: StampId = VALID_STAMPS.has(requestedStamp)
    ? (requestedStamp as StampId)
    : 'shield';

  const requestedColor =
    typeof body.accentColor === 'string' ? body.accentColor.toLowerCase() : '';
  const accentColor = VALID_COLORS.has(requestedColor)
    ? requestedColor
    : ACCENT_COLORS[0].hex;

  try {
    const { hash, salt } = hashPin(body.pin);
    const storage = getStorage();
    const profile = await storage.createProfile({
      display_name: displayName,
      avatar_stamp: avatarStamp,
      accent_color: accentColor,
      pin_hash: hash,
      pin_salt: salt,
      theme_id: 'wwii',
    });

    await setSessionCookie(profile.id);

    return NextResponse.json(
      { profile, storageMode: getStorageMode() },
      { status: 201 },
    );
  } catch (error) {
    console.error('POST /api/auth/register failed:', error);
    return NextResponse.json(
      { error: 'Unable to create desk profile.' },
      { status: 500 },
    );
  }
}
