import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth/session';
import { getStorage, type DocumentStatus } from '@/lib/storage';

const VALID_STATUSES = new Set<DocumentStatus>(['draft', 'filed', 'archived']);
const MAX_CONTENT_JSON_BYTES = 4.5 * 1024 * 1024; // 4.5 MB safety cap

interface CreateDocumentBody {
  title?: unknown;
  first_line?: unknown;
  content_json?: unknown;
  page_count?: unknown;
  status?: unknown;
}

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const storage = getStorage();
    const documents = await storage.listDocuments(session.profileId);
    return NextResponse.json({ documents });
  } catch (error) {
    console.error('GET /api/documents failed:', error);
    return NextResponse.json(
      { error: 'Unable to load documents.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: CreateDocumentBody = {};
  try {
    body = (await request.json()) as CreateDocumentBody;
  } catch {
    body = {};
  }

  const title =
    typeof body.title === 'string' && body.title.trim().length > 0
      ? body.title.trim().slice(0, 120)
      : undefined;
  const firstLine =
    typeof body.first_line === 'string' ? body.first_line.slice(0, 240) : '';
  const contentJson =
    body.content_json &&
    typeof body.content_json === 'object' &&
    !Array.isArray(body.content_json)
      ? (body.content_json as Record<string, unknown>)
      : {};
  if (Buffer.byteLength(JSON.stringify(contentJson), 'utf8') > MAX_CONTENT_JSON_BYTES) {
    return NextResponse.json(
      { error: 'Document payload is too large.' },
      { status: 413 },
    );
  }
  const pageCount =
    typeof body.page_count === 'number' && Number.isFinite(body.page_count)
      ? Math.max(1, Math.min(500, Math.floor(body.page_count)))
      : 1;
  const status: DocumentStatus =
    typeof body.status === 'string' && VALID_STATUSES.has(body.status as DocumentStatus)
      ? (body.status as DocumentStatus)
      : 'filed';

  try {
    const storage = getStorage();
    const document = await storage.createDocument(session.profileId, {
      title,
      first_line: firstLine,
      content_json: contentJson,
      page_count: pageCount,
      status,
    });
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    console.error('POST /api/documents failed:', error);
    return NextResponse.json(
      { error: 'Unable to create document.' },
      { status: 500 },
    );
  }
}
