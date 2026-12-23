export type StorageMode = 'cloud' | 'local';

export const STAMP_IDS = [
  'shield',
  'feather',
  'compass',
  'key',
  'star',
  'anchor',
  'flame',
  'eye',
] as const;

export type StampId = (typeof STAMP_IDS)[number];

export const ACCENT_COLORS = [
  { id: 'brass', label: 'Aged Brass', hex: '#c89b3c' },
  { id: 'crimson', label: 'Wax Crimson', hex: '#a43a34' },
  { id: 'olive', label: 'Signal Olive', hex: '#6f7e4d' },
  { id: 'slate', label: 'Field Slate', hex: '#4f6d7a' },
  { id: 'amber', label: 'Lamp Amber', hex: '#c67332' },
  { id: 'plum', label: 'Cipher Plum', hex: '#7c4d63' },
] as const;

export type DocumentStatus = 'draft' | 'filed' | 'archived';

export interface ProfileRecord {
  id: string;
  display_name: string;
  avatar_stamp: string;
  accent_color: string;
  pin_hash: string;
  pin_salt: string;
  theme_id: string;
  created_at: string;
}

export type PublicProfile = Omit<ProfileRecord, 'pin_hash' | 'pin_salt'> & {
  document_count?: number;
};

export interface DocumentRecord {
  id: string;
  profile_id: string;
  file_number: number;
  title: string;
  first_line: string;
  content_json: Record<string, unknown>;
  page_count: number;
  status: DocumentStatus | string;
  created_at: string;
  updated_at: string;
}

export interface CreateProfileInput {
  display_name: string;
  avatar_stamp: string;
  accent_color: string;
  pin_hash: string;
  pin_salt: string;
  theme_id?: string;
}

export interface CreateDocumentInput {
  title?: string;
  first_line?: string;
  content_json?: Record<string, unknown>;
  page_count?: number;
  status?: DocumentStatus;
}

export interface UpdateDocumentInput {
  title?: string;
  first_line?: string;
  content_json?: Record<string, unknown>;
  page_count?: number;
  status?: DocumentStatus;
}

export interface StorageRepository {
  readonly mode: StorageMode;
  listProfiles(): Promise<PublicProfile[]>;
  getProfileById(id: string): Promise<ProfileRecord | null>;
  getPublicProfileById(id: string): Promise<PublicProfile | null>;
  createProfile(input: CreateProfileInput): Promise<PublicProfile>;
  updateProfileTheme(profileId: string, themeId: string): Promise<PublicProfile | null>;

  listDocuments(profileId: string): Promise<DocumentRecord[]>;
  getDocument(profileId: string, docId: string): Promise<DocumentRecord | null>;
  createDocument(profileId: string, input: CreateDocumentInput): Promise<DocumentRecord>;
  updateDocument(
    profileId: string,
    docId: string,
    patch: UpdateDocumentInput,
  ): Promise<DocumentRecord | null>;
  deleteDocument(profileId: string, docId: string): Promise<boolean>;

  uploadMedia?(
    path: string,
    data: Uint8Array | Buffer,
    contentType: string,
  ): Promise<{ path: string }>;

  downloadMedia?(
    path: string,
  ): Promise<{ data: Uint8Array; contentType: string } | null>;

  ping(): Promise<boolean>;
}
