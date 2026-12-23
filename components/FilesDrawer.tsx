'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Image as ImageIcon, Search, Trash2, X } from 'lucide-react';
import {
  formatArchivalDate,
  formatFileNumber,
  inspectDocumentFeatures,
} from '@/lib/documents/schema';
import type { DocumentRecord } from '@/lib/storage/types';
import type { ThemeConfig } from '@/lib/themes/themeConfig';

interface FilesDrawerProps {
  open: boolean;
  documents: DocumentRecord[];
  theme: ThemeConfig;
  onClose: () => void;
  onSelectDocument: (docId: string) => void;
  onDeleteDocument: (docId: string) => Promise<void>;
}

type FilterMode = 'all' | 'checklists' | 'photos';

export default function FilesDrawer({
  open,
  documents,
  theme,
  onClose,
  onSelectDocument,
  onDeleteDocument,
}: FilesDrawerProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const enriched = useMemo(
    () =>
      documents.map((doc) => ({
        doc,
        features: inspectDocumentFeatures(doc.content_json),
        dateStr: formatArchivalDate(doc.updated_at || doc.created_at),
      })),
    [documents],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter(({ doc, features }) => {
      if (filter === 'checklists' && !features.hasChecklists) return false;
      if (filter === 'photos' && !features.hasPhotos) return false;
      if (!q) return true;
      const hay = `${formatFileNumber(doc.file_number)} ${doc.title} ${doc.first_line}`.toLowerCase();
      return hay.includes(q);
    });
  }, [enriched, filter, query]);

  if (!open) return null;

  const handleConfirmDelete = async (docId: string) => {
    setDeletingId(docId);
    try {
      await onDeleteDocument(docId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close index cabinet"
        onClick={onClose}
        className="flex-1 bg-black/45 backdrop-blur-[2px]"
      />
      <aside
        aria-label="Index Cabinet"
        className="flex h-full w-full max-w-sm flex-col border-l shadow-2xl backdrop-blur-md transition-colors duration-500"
        style={{
          backgroundColor: theme.hudBg,
          borderColor: theme.hudBorder,
          color: theme.hudText,
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: theme.hudBorder }}
        >
          <div>
            <p
              className="font-mono text-[10px] uppercase tracking-[0.26em]"
              style={{ color: theme.hudAccent }}
            >
              Index Cabinet
            </p>
            <h2 className="font-display text-2xl tracking-wide">
              {documents.length} {documents.length === 1 ? 'Dossier' : 'Dossiers'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 transition hover:opacity-80"
            style={{ color: theme.hudMuted }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & filters */}
        <div
          className="space-y-3 border-b px-4 py-3"
          style={{ borderColor: theme.hudBorder }}
        >
          <div
            className="flex items-center gap-2 border px-2.5 py-1.5"
            style={{
              borderColor: theme.hudBorder,
              backgroundColor: theme.isLight ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.28)',
            }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: theme.hudMuted }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, line, or #001…"
              className="w-full bg-transparent font-mono text-xs outline-none"
              style={{ color: theme.hudText }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', label: 'All' },
              { id: 'checklists', label: 'Has Checklists' },
              { id: 'photos', label: 'Has Photos' },
            ] as const).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className="border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition"
                  style={{
                    borderColor: active ? theme.hudAccent : theme.hudBorder,
                    backgroundColor: active ? `${theme.hudAccent}28` : 'transparent',
                    color: active ? theme.hudText : theme.hudMuted,
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Documents list */}
        <div className="flex-1 overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <div
              className="py-16 text-center font-mono text-xs"
              style={{ color: theme.hudMuted }}
            >
              {documents.length === 0
                ? 'Your tray is empty. Load a blank sheet to begin.'
                : 'No dossiers match your current filter.'}
            </div>
          ) : (
            <ul className="space-y-2">
              {filtered.map(({ doc, features, dateStr }) => {
                const confirming = confirmDeleteId === doc.id;
                return (
                  <li
                    key={doc.id}
                    className="border p-3 transition hover:brightness-110"
                    style={{
                      borderColor: theme.hudBorder,
                      backgroundColor: theme.isLight
                        ? 'rgba(255,255,255,0.62)'
                        : 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectDocument(doc.id);
                      }}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-mono text-[10px] font-semibold uppercase tracking-widest"
                          style={{ color: theme.hudAccent }}
                        >
                          {formatFileNumber(doc.file_number)}
                        </span>
                        <span
                          className="font-mono text-[10px]"
                          style={{ color: theme.hudMuted }}
                        >
                          {dateStr}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 font-display text-base">
                        {doc.title || 'Untitled dispatch'}
                      </p>
                      {doc.first_line && doc.first_line !== doc.title && (
                        <p
                          className="mt-0.5 line-clamp-1 font-mono text-[11px]"
                          style={{ color: theme.hudMuted }}
                        >
                          {doc.first_line}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px]">
                        <span style={{ color: theme.hudMuted }}>
                          {features.wordCount} {features.wordCount === 1 ? 'word' : 'words'}
                        </span>
                        {features.hasChecklists && (
                          <span
                            className="inline-flex items-center gap-1 border px-1.5 py-0.5"
                            style={{ borderColor: theme.hudBorder, color: theme.hudText }}
                          >
                            <CheckSquare className="h-2.5 w-2.5" /> List
                          </span>
                        )}
                        {features.hasPhotos && (
                          <span
                            className="inline-flex items-center gap-1 border px-1.5 py-0.5"
                            style={{ borderColor: theme.hudBorder, color: theme.hudText }}
                          >
                            <ImageIcon className="h-2.5 w-2.5" /> Photo
                          </span>
                        )}
                      </div>
                    </button>

                    <div
                      className="mt-2 flex items-center justify-end gap-2 border-t pt-2"
                      style={{ borderColor: `${theme.hudBorder}66` }}
                    >
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="font-mono text-[10px] uppercase tracking-wider"
                            style={{ color: theme.hudMuted }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === doc.id}
                            onClick={() => void handleConfirmDelete(doc.id)}
                            className="border border-[#c94a42] bg-[#c94a42]/20 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#f38d86] disabled:opacity-50"
                          >
                            {deletingId === doc.id ? 'Removing…' : 'Confirm Delete'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider transition hover:text-[#e07067]"
                          style={{ color: theme.hudMuted }}
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
