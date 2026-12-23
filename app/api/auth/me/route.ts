import { NextResponse } from 'next/server';
import { clearSessionCookie, getSessionFromCookies } from '@/lib/auth/session';
import { getStorage, getStorageMode } from '@/lib/storage';
import { isValidThemeId } from '@/lib/themes/themeConfig';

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

export async function PATCH(request: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: { themeId?: unknown };
  try {
    body = (await request.json()) as { themeId?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!isValidThemeId(body.themeId)) {
    return NextResponse.json({ error: 'Invalid theme ID.' }, { status: 400 });
  }

  try {
    const storage = getStorage();
    const profile = await storage.updateProfileTheme(session.profileId, body.themeId);
    if (!profile) {
      return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
    }
    return NextResponse.json({ profile });
  } catch (error) {
    console.error('PATCH /api/auth/me failed:', error);
    return NextResponse.json(
      { error: 'Unable to save theme preference.' },
      { status: 500 },
    );
  }
}
