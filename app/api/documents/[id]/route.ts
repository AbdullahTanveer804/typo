import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth/session';
import { getStorage, type DocumentStatus } from '@/lib/storage';

const VALID_STATUSES = new Set<DocumentStatus>(['draft', 'filed', 'archived']);
const MAX_CONTENT_JSON_BYTES = 4.5 * 1024 * 1024;

function isValidDocId(id: string): boolean {
  return id.length > 0 && id.length <= 80 && !id.includes('..') && !id.includes('/');
}

interface UpdateDocumentBody {
  title?: unknown;
  first_line?: unknown;
  content_json?: unknown;
  page_count?: unknown;
  status?: unknown;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidDocId(id)) {
    return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 });
  }

  try {
    const storage = getStorage();
    const document = await storage.getDocument(session.profileId, id);
    if (!document) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }
    return NextResponse.json({ document });
  } catch (error) {
    console.error(`GET /api/documents/${id} failed:`, error);
    return NextResponse.json(
      { error: 'Unable to load document.' },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidDocId(id)) {
    return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 });
  }

  let body: UpdateDocumentBody;
  try {
    body = (await request.json()) as UpdateDocumentBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const patch: {
    title?: string;
    first_line?: string;
    content_json?: Record<string, unknown>;
    page_count?: number;
    status?: DocumentStatus;
  } = {};

  if (typeof body.title === 'string') {
    patch.title = body.title.trim().slice(0, 120) || 'Untitled';
  }
  if (typeof body.first_line === 'string') {
    patch.first_line = body.first_line.slice(0, 240);
  }
  if (
    body.content_json &&
    typeof body.content_json === 'object' &&
    !Array.isArray(body.content_json)
  ) {
    const candidate = body.content_json as Record<string, unknown>;
    if (Buffer.byteLength(JSON.stringify(candidate), 'utf8') > MAX_CONTENT_JSON_BYTES) {
      return NextResponse.json(
        { error: 'Document payload is too large.' },
        { status: 413 },
      );
    }
    patch.content_json = candidate;
  }
  if (typeof body.page_count === 'number' && Number.isFinite(body.page_count)) {
    patch.page_count = Math.max(1, Math.min(500, Math.floor(body.page_count)));
  }
  if (
    typeof body.status === 'string' &&
    VALID_STATUSES.has(body.status as DocumentStatus)
  ) {
    patch.status = body.status as DocumentStatus;
  }

  try {
    const storage = getStorage();
    const document = await storage.updateDocument(session.profileId, id, patch);
    if (!document) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }
    return NextResponse.json({ document });
  } catch (error) {
    console.error(`PATCH /api/documents/${id} failed:`, error);
    return NextResponse.json(
      { error: 'Unable to update document.' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidDocId(id)) {
    return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 });
  }

  try {
    const storage = getStorage();
    const deleted = await storage.deleteDocument(session.profileId, id);
    if (!deleted) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(`DELETE /api/documents/${id} failed:`, error);
    return NextResponse.json(
      { error: 'Unable to delete document.' },
      { status: 500 },
    );
  }
}
