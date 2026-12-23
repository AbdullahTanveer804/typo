import { NextResponse } from 'next/server';
import { clearSessionCookie, getSessionFromCookies } from '@/lib/auth/session';
import { getStorage, getStorageMode } from '@/lib/storage';

export async function GET() {
  const storageMode = getStorageMode();
  const inviteRequired = Boolean(process.env.FAMILY_INVITE_CODE?.trim());

  // Keep cookies() outside try/catch so Next.js 16 Cache Components handles
  // request-time dynamic bailout cleanly during prerendering.
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({
      profile: null,
      storageMode,
      inviteRequired,
    });
  }

  try {
    const storage = getStorage();
    const profile = await storage.getPublicProfileById(session.profileId);
    if (!profile) {
      await clearSessionCookie();
      return NextResponse.json({
        profile: null,
        storageMode,
        inviteRequired,
      });
    }

    return NextResponse.json({
      profile,
      storageMode,
      inviteRequired,
    });
  } catch (error) {
    console.error('GET /api/auth/me failed:', error);
    return NextResponse.json({
      profile: null,
      storageMode,
      inviteRequired,
    });
  }
}
