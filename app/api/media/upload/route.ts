import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth/session';
import { getStorage, getStorageMode } from '@/lib/storage';

const ALLOWED_TYPES: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

export async function POST(request: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
  }

  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: 'Unsupported image format. Use WebP, JPEG, or PNG.' },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'Image must be between 1 byte and 4 MB.' },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const mode = getStorageMode();
    if (mode === 'cloud') {
      const storage = getStorage();
      if (!storage.uploadMedia) {
        return NextResponse.json(
          { error: 'Cloud media storage unavailable.' },
          { status: 500 },
        );
      }
      const objectPath = `${session.profileId}/${crypto.randomUUID()}.${ext}`;
      await storage.uploadMedia(objectPath, buffer, file.type);
      return NextResponse.json({
        url: `/api/media/upload?path=${encodeURIComponent(objectPath)}`,
        storageMode: 'cloud',
      });
    }

    // Local fallback: embed compressed data URL so images survive browser refreshes
    const dataUrl = `data:${file.type};base64,${buffer.toString('base64')}`;
    return NextResponse.json({
      url: dataUrl,
      storageMode: 'local',
    });
  } catch (error) {
    console.error('POST /api/media/upload failed:', error);
    return NextResponse.json(
      { error: 'Unable to store image.' },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const objectPath = searchParams.get('path')?.trim() ?? '';
  if (
    !objectPath ||
    objectPath.includes('..') ||
    !objectPath.startsWith(`${session.profileId}/`)
  ) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  try {
    const storage = getStorage();
    if (!storage.downloadMedia) {
      return NextResponse.json({ error: 'Not available in local mode.' }, { status: 404 });
    }
    const result = await storage.downloadMedia(objectPath);
    if (!result) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }
    return new NextResponse(Buffer.from(result.data), {
      status: 200,
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    console.error('GET /api/media/upload failed:', error);
    return NextResponse.json({ error: 'Unable to read image.' }, { status: 500 });
  }
}
