export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  highlight?: boolean;
}

export type TextBlockType = 'heading1' | 'heading2' | 'paragraph';

export interface TextBlock {
  id: string;
  type: TextBlockType;
  runs: TextRun[];
}

export interface ChecklistBlock {
  id: string;
  type: 'checklist';
  checked: boolean;
  runs: TextRun[];
}

export interface ImageBlock {
  id: string;
  type: 'image';
  src: string;
  caption: string;
  tiltDeg: number;
}

export type DocumentBlock = TextBlock | ChecklistBlock | ImageBlock;

export interface DocumentContent {
  version: 1;
  blocks: DocumentBlock[];
}

export function createBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyContent(): DocumentContent {
  return {
    version: 1,
    blocks: [
      {
        id: createBlockId(),
        type: 'paragraph',
        runs: [{ text: '' }],
      },
    ],
  };
}

export function normalizeRuns(runs: unknown): TextRun[] {
  if (!Array.isArray(runs) || runs.length === 0) {
    return [{ text: '' }];
  }
  const normalized: TextRun[] = [];
  for (const raw of runs) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const text = typeof item.text === 'string' ? item.text : '';
    const run: TextRun = { text };
    if (item.bold) run.bold = true;
    if (item.italic) run.italic = true;
    if (item.underline) run.underline = true;
    if (item.highlight) run.highlight = true;
    normalized.push(run);
  }
  return normalized.length > 0 ? normalized : [{ text: '' }];
}

export function parseDocumentContent(raw: unknown): DocumentContent {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyContent();
  }
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.blocks) || record.blocks.length === 0) {
    // Gracefully support legacy plain { text } objects
    if (typeof record.text === 'string' && record.text.length > 0) {
      return {
        version: 1,
        blocks: record.text.split(/\r?\n/).map((line) => ({
          id: createBlockId(),
          type: 'paragraph' as const,
          runs: [{ text: line }],
        })),
      };
    }
    return createEmptyContent();
  }

  const blocks: DocumentBlock[] = [];
  for (const item of record.blocks) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const id = typeof b.id === 'string' && b.id ? b.id : createBlockId();
    const type = b.type;

    if (type === 'heading1' || type === 'heading2' || type === 'paragraph') {
      blocks.push({
        id,
        type,
        runs: normalizeRuns(b.runs),
      });
    } else if (type === 'checklist') {
      blocks.push({
        id,
        type: 'checklist',
        checked: Boolean(b.checked),
        runs: normalizeRuns(b.runs),
      });
    } else if (type === 'image' && typeof b.src === 'string' && b.src.length > 0) {
      blocks.push({
        id,
        type: 'image',
        src: b.src,
        caption: typeof b.caption === 'string' ? b.caption : '',
        tiltDeg: typeof b.tiltDeg === 'number' && Number.isFinite(b.tiltDeg) ? b.tiltDeg : -1.5,
      });
    }
  }

  return blocks.length > 0 ? { version: 1, blocks } : createEmptyContent();
}

export function runsToPlainText(runs: TextRun[]): string {
  return runs.map((r) => r.text).join('');
}

export function isDocumentEmpty(content: DocumentContent): boolean {
  for (const block of content.blocks) {
    if (block.type === 'image') return false;
    if (block.type === 'checklist') return false;
    if (runsToPlainText(block.runs).trim().length > 0) return false;
  }
  return true;
}

export function extractTitleAndFirstLine(
  content: DocumentContent,
  fallbackFileNumber?: number,
): { title: string; firstLine: string } {
  let firstLine = '';

  for (const block of content.blocks) {
    if (block.type === 'image') {
      const cap = block.caption.trim();
      firstLine = cap ? `[Photo] ${cap}` : '[Attached Photo]';
      break;
    }
    const text = runsToPlainText(block.runs).trim();
    if (text.length > 0) {
      firstLine = block.type === 'checklist' ? `${block.checked ? '[x]' : '[ ]'} ${text}` : text;
      break;
    }
  }

  const trimmed = firstLine.slice(0, 220);
  const title = trimmed
    ? trimmed.slice(0, 64)
    : fallbackFileNumber !== undefined
      ? `Dossier No. ${String(fallbackFileNumber).padStart(3, '0')}`
      : 'Untitled Dispatch';

  return { title, firstLine: trimmed };
}

export function estimatePageCount(content: DocumentContent): number {
  let lines = 0;
  for (const block of content.blocks) {
    if (block.type === 'image') {
      lines += 11;
    } else if (block.type === 'heading1') {
      lines += 2.6 + Math.floor(runsToPlainText(block.runs).length / 36);
    } else if (block.type === 'heading2') {
      lines += 2.1 + Math.floor(runsToPlainText(block.runs).length / 44);
    } else {
      const text = runsToPlainText(block.runs);
      lines += Math.max(1, Math.ceil(Math.max(1, text.length) / 56)) + 0.35;
    }
  }
  const linesPerPage = 24;
  return Math.max(1, Math.ceil(lines / linesPerPage));
}

export function formatArchivalDate(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) return 'UNDATED';
  return date
    .toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .toUpperCase();
}

export function formatFileNumber(num: number): string {
  return `FILE #${String(Math.max(1, num)).padStart(3, '0')}`;
}

export function countWords(content: DocumentContent): number {
  let count = 0;
  for (const block of content.blocks) {
    if (block.type === 'image') {
      if (block.caption.trim()) {
        count += block.caption.trim().split(/\s+/).length;
      }
      continue;
    }
    const text = runsToPlainText(block.runs).trim();
    if (text) {
      count += text.split(/\s+/).length;
    }
  }
  return count;
}

export function inspectDocumentFeatures(raw: unknown): {
  hasPhotos: boolean;
  hasChecklists: boolean;
  wordCount: number;
} {
  const parsed = parseDocumentContent(raw);
  let hasPhotos = false;
  let hasChecklists = false;
  for (const block of parsed.blocks) {
    if (block.type === 'image') hasPhotos = true;
    if (block.type === 'checklist') hasChecklists = true;
  }
  return {
    hasPhotos,
    hasChecklists,
    wordCount: countWords(parsed),
  };
}
