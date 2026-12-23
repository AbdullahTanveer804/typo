import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CreateDocumentInput,
  CreateProfileInput,
  DocumentRecord,
  ProfileRecord,
  PublicProfile,
  StorageRepository,
  UpdateDocumentInput,
} from './types';

const PUBLIC_PROFILE_COLUMNS =
  'id, display_name, avatar_stamp, accent_color, theme_id, created_at';

const FULL_PROFILE_COLUMNS =
  'id, display_name, avatar_stamp, accent_color, pin_hash, pin_salt, theme_id, created_at';

const DOCUMENT_COLUMNS =
  'id, profile_id, file_number, title, first_line, content_json, page_count, status, created_at, updated_at';

const MEDIA_BUCKET = 'typo-media';

export class SupabaseStorageRepository implements StorageRepository {
  readonly mode = 'cloud' as const;
  private readonly client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  async listProfiles(): Promise<PublicProfile[]> {
    const [{ data, error }, { data: docRows }] = await Promise.all([
      this.client
        .from('profiles')
        .select(PUBLIC_PROFILE_COLUMNS)
        .order('created_at', { ascending: true }),
      this.client.from('documents').select('profile_id'),
    ]);

    if (error) {
      throw new Error(`Failed to list profiles: ${error.message}`);
    }
    const counts = new Map<string, number>();
    for (const row of (docRows ?? []) as Array<{ profile_id: string }>) {
      counts.set(row.profile_id, (counts.get(row.profile_id) ?? 0) + 1);
    }
    return ((data ?? []) as PublicProfile[]).map((p) => ({
      ...p,
      document_count: counts.get(p.id) ?? 0,
    }));
  }

  async getProfileById(id: string): Promise<ProfileRecord | null> {
    const { data, error } = await this.client
      .from('profiles')
      .select(FULL_PROFILE_COLUMNS)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch profile: ${error.message}`);
    }
    return (data as ProfileRecord | null) ?? null;
  }

  async getPublicProfileById(id: string): Promise<PublicProfile | null> {
    const { data, error } = await this.client
      .from('profiles')
      .select(PUBLIC_PROFILE_COLUMNS)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch profile: ${error.message}`);
    }
    return (data as PublicProfile | null) ?? null;
  }

  async createProfile(input: CreateProfileInput): Promise<PublicProfile> {
    const { data, error } = await this.client
      .from('profiles')
      .insert({
        display_name: input.display_name,
        avatar_stamp: input.avatar_stamp,
        accent_color: input.accent_color,
        pin_hash: input.pin_hash,
        pin_salt: input.pin_salt,
        theme_id: input.theme_id ?? 'wwii',
      })
      .select(PUBLIC_PROFILE_COLUMNS)
      .single();

    if (error) {
      throw new Error(`Failed to create profile: ${error.message}`);
    }
    return { ...(data as PublicProfile), document_count: 0 };
  }

  async updateProfileTheme(
    profileId: string,
    themeId: string,
  ): Promise<PublicProfile | null> {
    const { data, error } = await this.client
      .from('profiles')
      .update({ theme_id: themeId })
      .eq('id', profileId)
      .select(PUBLIC_PROFILE_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to update profile theme: ${error.message}`);
    }
    return (data as PublicProfile | null) ?? null;
  }

  async listDocuments(profileId: string): Promise<DocumentRecord[]> {
    const { data, error } = await this.client
      .from('documents')
      .select(DOCUMENT_COLUMNS)
      .eq('profile_id', profileId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to list documents: ${error.message}`);
    }
    return (data ?? []) as DocumentRecord[];
  }

  async getDocument(
    profileId: string,
    docId: string,
  ): Promise<DocumentRecord | null> {
    const { data, error } = await this.client
      .from('documents')
      .select(DOCUMENT_COLUMNS)
      .eq('id', docId)
      .eq('profile_id', profileId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch document: ${error.message}`);
    }
    return (data as DocumentRecord | null) ?? null;
  }

  async createDocument(
    profileId: string,
    input: CreateDocumentInput,
  ): Promise<DocumentRecord> {
    const { data: latest, error: latestError } = await this.client
      .from('documents')
      .select('file_number')
      .eq('profile_id', profileId)
      .order('file_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestError) {
      throw new Error(`Failed to determine file number: ${latestError.message}`);
    }

    const nextFileNumber = ((latest?.file_number as number | undefined) ?? 0) + 1;

    const { data, error } = await this.client
      .from('documents')
      .insert({
        profile_id: profileId,
        file_number: nextFileNumber,
        title: input.title ?? `Dossier No. ${String(nextFileNumber).padStart(3, '0')}`,
        first_line: input.first_line ?? '',
        content_json: input.content_json ?? {},
        page_count: input.page_count ?? 1,
        status: input.status ?? 'filed',
      })
      .select(DOCUMENT_COLUMNS)
      .single();

    if (error) {
      throw new Error(`Failed to create document: ${error.message}`);
    }
    return data as DocumentRecord;
  }

  async updateDocument(
    profileId: string,
    docId: string,
    patch: UpdateDocumentInput,
  ): Promise<DocumentRecord | null> {
    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.first_line !== undefined) payload.first_line = patch.first_line;
    if (patch.content_json !== undefined) payload.content_json = patch.content_json;
    if (patch.page_count !== undefined) payload.page_count = patch.page_count;
    if (patch.status !== undefined) payload.status = patch.status;

    const { data, error } = await this.client
      .from('documents')
      .update(payload)
      .eq('id', docId)
      .eq('profile_id', profileId)
      .select(DOCUMENT_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to update document: ${error.message}`);
    }
    return (data as DocumentRecord | null) ?? null;
  }

  async deleteDocument(profileId: string, docId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('documents')
      .delete()
      .eq('id', docId)
      .eq('profile_id', profileId)
      .select('id');

    if (error) {
      throw new Error(`Failed to delete document: ${error.message}`);
    }
    return (data?.length ?? 0) > 0;
  }

  async uploadMedia(
    path: string,
    data: Uint8Array | Buffer,
    contentType: string,
  ): Promise<{ path: string }> {
    const { data: uploaded, error } = await this.client.storage
      .from(MEDIA_BUCKET)
      .upload(path, data, {
        contentType,
        upsert: true,
      });

    if (error) {
      throw new Error(`Failed to upload media: ${error.message}`);
    }
    return { path: uploaded.path };
  }

  async downloadMedia(
    path: string,
  ): Promise<{ data: Uint8Array; contentType: string } | null> {
    const { data, error } = await this.client.storage
      .from(MEDIA_BUCKET)
      .download(path);

    if (error || !data) {
      return null;
    }

    const arrayBuf = await data.arrayBuffer();
    return {
      data: new Uint8Array(arrayBuf),
      contentType: data.type || 'application/octet-stream',
    };
  }

  async ping(): Promise<boolean> {
    const { error } = await this.client
      .from('profiles')
      .select('id')
      .limit(1);

    if (error) {
      throw new Error(`Supabase keepalive ping failed: ${error.message}`);
    }
    return true;
  }
}
