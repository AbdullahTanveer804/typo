import { LocalStorageRepository } from './local-adapter';
import { SupabaseStorageRepository } from './supabase-adapter';
import type { ProfileRecord, PublicProfile, StorageMode, StorageRepository } from './types';

export * from './types';

const globalForStorage = globalThis as typeof globalThis & {
  __typoStorage?: { mode: StorageMode; repo: StorageRepository };
};

export function toPublicProfile(record: ProfileRecord): PublicProfile {
  return {
    id: record.id,
    display_name: record.display_name,
    avatar_stamp: record.avatar_stamp,
    accent_color: record.accent_color,
    theme_id: record.theme_id,
    created_at: record.created_at,
  };
}

export function getStorageMode(): StorageMode {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? 'cloud' : 'local';
}

export function getStorage(): StorageRepository {
  const mode = getStorageMode();
  const cached = globalForStorage.__typoStorage;
  if (
    cached?.mode === mode &&
    typeof cached.repo.updateProfileTheme === 'function' &&
    typeof cached.repo.ping === 'function'
  ) {
    return cached.repo;
  }

  const repo: StorageRepository =
    mode === 'cloud'
      ? new SupabaseStorageRepository(
          process.env.SUPABASE_URL!.trim(),
          process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
        )
      : new LocalStorageRepository();

  globalForStorage.__typoStorage = { mode, repo };
  return repo;
}
