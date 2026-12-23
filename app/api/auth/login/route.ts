import { NextResponse } from 'next/server';
import { isValidPin, verifyPin } from '@/lib/auth/crypto';
import {
  checkPinRateLimit,
  clearPinFailures,
  recordPinFailure,
} from '@/lib/auth/rate-limit';
import { setSessionCookie } from '@/lib/auth/session';
import { getStorage, toPublicProfile } from '@/lib/storage';

interface LoginBody {
  profileId?: unknown;
  pin?: unknown;
}

export async function POST(request: Request) {
  let body: LoginBody;
  try {
    body = (await request.json()) as LoginBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const profileId =
    typeof body.profileId === 'string' ? body.profileId.trim() : '';
  if (!profileId) {
    return NextResponse.json({ error: 'Profile ID is required.' }, { status: 400 });
  }

  if (!isValidPin(body.pin)) {
    return NextResponse.json(
      { error: 'PIN must be exactly 4 digits.' },
      { status: 400 },
    );
  }

  const rateLimit = checkPinRateLimit(profileId);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Try again in ${rateLimit.retryAfterSeconds}s.`,
        retryAfterSeconds: rateLimit.retryAfterSeconds,
        remainingAttempts: 0,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  try {
    const storage = getStorage();
    const record = await storage.getProfileById(profileId);
    if (!record) {
      return NextResponse.json({ error: 'Desk profile not found.' }, { status: 404 });
    }

    const ok = verifyPin(body.pin, record.pin_salt, record.pin_hash);
    if (!ok) {
      const updated = recordPinFailure(profileId);
      if (!updated.allowed) {
        return NextResponse.json(
          {
            error: `Desk locked. Try again in ${updated.retryAfterSeconds}s.`,
            retryAfterSeconds: updated.retryAfterSeconds,
            remainingAttempts: 0,
          },
          {
            status: 429,
            headers: { 'Retry-After': String(updated.retryAfterSeconds) },
          },
        );
      }

      return NextResponse.json(
        {
          error: `Incorrect PIN. ${updated.remainingAttempts} ${
            updated.remainingAttempts === 1 ? 'attempt' : 'attempts'
          } remaining.`,
          remainingAttempts: updated.remainingAttempts,
        },
        { status: 401 },
      );
    }

    clearPinFailures(profileId);
    await setSessionCookie(record.id);

    return NextResponse.json({ profile: toPublicProfile(record) });
  } catch (error) {
    console.error('POST /api/auth/login failed:', error);
    return NextResponse.json({ error: 'Unable to unlock desk.' }, { status: 500 });
  }
}
