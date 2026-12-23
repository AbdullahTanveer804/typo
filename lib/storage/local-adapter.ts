import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CreateDocumentInput,
  CreateProfileInput,
  DocumentRecord,
  ProfileRecord,
  PublicProfile,
  StorageRepository,
  UpdateDocumentInput,
} from './types';

interface LocalDatabase {
  profiles: ProfileRecord[];
  documents: DocumentRecord[];
}

const DATA_DIR = path.join(process.cwd(), '.typo-local');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const EMPTY_DB: LocalDatabase = {
  profiles: [],
  documents: [],
};

function stripSensitive(profile: ProfileRecord): PublicProfile {
  return {
    id: profile.id,
    display_name: profile.display_name,
    avatar_stamp: profile.avatar_stamp,
    accent_color: profile.accent_color,
    theme_id: profile.theme_id,
    created_at: profile.created_at,
  };
}

export class LocalStorageRepository implements StorageRepository {
  readonly mode = 'local' as const;
  private writeChain: Promise<void> = Promise.resolve();

  private async readDb(): Promise<LocalDatabase> {
    try {
      const raw = await fs.readFile(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
      return {
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      };
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === 'ENOENT') {
        return { profiles: [], documents: [] };
      }
      throw new Error(`Failed to read local database: ${err.message}`);
    }
  }

  private async writeDb(db: LocalDatabase): Promise<void> {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = path.join(
      DATA_DIR,
      `db.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`,
    );
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmpPath, DB_PATH);
  }

  private async mutate<T>(fn: (db: LocalDatabase) => T | Promise<T>): Promise<T> {
    let result!: T;
    const next = this.writeChain.then(async () => {
      const db = await this.readDb();
      result = await fn(db);
      await this.writeDb(db);
    });
    this.writeChain = next.catch(() => {});
    await next;
    return result;
  }

  async ensureInitialized(): Promise<void> {
    await this.mutate((db) => {
      if (!db.profiles) db.profiles = EMPTY_DB.profiles;
      if (!db.documents) db.documents = EMPTY_DB.documents;
    });
  }

  async listProfiles(): Promise<PublicProfile[]> {
    const db = await this.readDb();
    const counts = new Map<string, number>();
    for (const doc of db.documents) {
      counts.set(doc.profile_id, (counts.get(doc.profile_id) ?? 0) + 1);
    }
    return [...db.profiles]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((profile) => ({
        ...stripSensitive(profile),
        document_count: counts.get(profile.id) ?? 0,
      }));
  }

  async getProfileById(id: string): Promise<ProfileRecord | null> {
    const db = await this.readDb();
    return db.profiles.find((profile) => profile.id === id) ?? null;
  }

  async getPublicProfileById(id: string): Promise<PublicProfile | null> {
    const profile = await this.getProfileById(id);
    return profile ? stripSensitive(profile) : null;
  }

  async createProfile(input: CreateProfileInput): Promise<PublicProfile> {
    return this.mutate((db) => {
      const record: ProfileRecord = {
        id: crypto.randomUUID(),
        display_name: input.display_name,
        avatar_stamp: input.avatar_stamp,
        accent_color: input.accent_color,
        pin_hash: input.pin_hash,
        pin_salt: input.pin_salt,
        theme_id: input.theme_id ?? 'wwii',
        created_at: new Date().toISOString(),
      };
      db.profiles.push(record);
      return { ...stripSensitive(record), document_count: 0 };
    });
  }

  async updateProfileTheme(profileId: string, themeId: string): Promise<PublicProfile | null> {
    return this.mutate((db) => {
      const profile = db.profiles.find((p) => p.id === profileId);
      if (!profile) return null;
      profile.theme_id = themeId;
      const docCount = db.documents.filter((d) => d.profile_id === profileId).length;
      return { ...stripSensitive(profile), document_count: docCount };
    });
  }

  async listDocuments(profileId: string): Promise<DocumentRecord[]> {
    const db = await this.readDb();
    return db.documents
      .filter((doc) => doc.profile_id === profileId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async getDocument(
    profileId: string,
    docId: string,
  ): Promise<DocumentRecord | null> {
    const db = await this.readDb();
    return (
      db.documents.find(
        (doc) => doc.id === docId && doc.profile_id === profileId,
      ) ?? null
    );
  }

  async createDocument(
    profileId: string,
    input: CreateDocumentInput,
  ): Promise<DocumentRecord> {
    return this.mutate((db) => {
      const maxFileNumber = db.documents
        .filter((doc) => doc.profile_id === profileId)
        .reduce((max, doc) => Math.max(max, doc.file_number), 0);
      const nextFileNumber = maxFileNumber + 1;
      const now = new Date().toISOString();

      const record: DocumentRecord = {
        id: crypto.randomUUID(),
        profile_id: profileId,
        file_number: nextFileNumber,
        title:
          input.title ?? `Dossier No. ${String(nextFileNumber).padStart(3, '0')}`,
        first_line: input.first_line ?? '',
        content_json: input.content_json ?? {},
        page_count: input.page_count ?? 1,
        status: input.status ?? 'filed',
        created_at: now,
        updated_at: now,
      };
      db.documents.push(record);
      return record;
    });
  }

  async updateDocument(
    profileId: string,
    docId: string,
    patch: UpdateDocumentInput,
  ): Promise<DocumentRecord | null> {
    return this.mutate((db) => {
      const index = db.documents.findIndex(
        (doc) => doc.id === docId && doc.profile_id === profileId,
      );
      if (index === -1) return null;

      const existing = db.documents[index];
      const updated: DocumentRecord = {
        ...existing,
        title: patch.title ?? existing.title,
        first_line: patch.first_line ?? existing.first_line,
        content_json: patch.content_json ?? existing.content_json,
        page_count: patch.page_count ?? existing.page_count,
        status: patch.status ?? existing.status,
        updated_at: new Date().toISOString(),
      };
      db.documents[index] = updated;
      return updated;
    });
  }

  async deleteDocument(profileId: string, docId: string): Promise<boolean> {
    return this.mutate((db) => {
      const before = db.documents.length;
      db.documents = db.documents.filter(
        (doc) => !(doc.id === docId && doc.profile_id === profileId),
      );
      return db.documents.length < before;
    });
  }

  async ping(): Promise<boolean> {
    await this.readDb();
    return true;
  }
}
