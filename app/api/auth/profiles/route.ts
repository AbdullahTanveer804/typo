import { NextResponse } from 'next/server';
import { getStorage, getStorageMode } from '@/lib/storage';

export async function GET() {
  try {
    const storage = getStorage();
    const profiles = await storage.listProfiles();
    return NextResponse.json({
      profiles,
      storageMode: getStorageMode(),
      inviteRequired: Boolean(process.env.FAMILY_INVITE_CODE?.trim()),
    });
  } catch (error) {
    console.error('GET /api/auth/profiles failed:', error);
    return NextResponse.json(
      { error: 'Unable to load desk profiles.' },
      { status: 500 },
    );
  }
}
