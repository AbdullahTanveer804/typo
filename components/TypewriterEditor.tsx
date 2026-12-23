'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  CheckSquare,
  Download,
  Heading1,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  Printer,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import type { TypewriterAudioEngine } from '@/lib/audio/typewriterAudio';
import { uploadDocumentImage } from '@/lib/documents/image-utils';
import { renderDocumentToCanvas } from '@/lib/documents/paper-canvas';
import {
  countWords,
  createBlockId,
  estimatePageCount,
  formatArchivalDate,
  isDocumentEmpty,
  runsToPlainText,
  type ChecklistBlock,
  type DocumentBlock,
  type DocumentContent,
  type ImageBlock,
  type TextBlock,
  type TextRun,
} from '@/lib/documents/schema';
import type { StorageMode } from '@/lib/storage/types';
import type { ThemeConfig } from '@/lib/themes/themeConfig';
import type { PaperScreenRect } from '@/lib/three/active-paper';

interface TypewriterEditorProps {
  initialContent: DocumentContent;
  fileNumber: number | null;
  paperRect: PaperScreenRect | null;
  saveStatus: 'idle' | 'local' | 'saving' | 'saved' | 'error';
  storageMode: StorageMode | null;
  theme: ThemeConfig;
  reducedMotion?: boolean;
  audio: TypewriterAudioEngine;
  onContentChange: (content: DocumentContent) => void;
  onCloseRequest: () => void;
  onKeyStrike: (seed: number) => void;
  onCarriageColumn: (normX: number) => void;
  onCarriageReturn: () => void;
  onRollPlaten: (deltaRad: number) => void;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function runsToHtml(runs: TextRun[]): string {
  if (!runs.length) return '';
  return runs
    .map((r) => {
      if (!r.text) return '';
      let chunk = escapeHtml(r.text);
      if (r.highlight) chunk = `<mark class="typo-highlight">${chunk}</mark>`;
      if (r.underline) chunk = `<u>${chunk}</u>`;
      if (r.italic) chunk = `<em>${chunk}</em>`;
      if (r.bold) chunk = `<strong class="typo-bold">${chunk}</strong>`;
      return chunk;
    })
    .join('');
}

function parseDomToRuns(el: HTMLElement): TextRun[] {
  const runs: TextRun[] = [];

  const pushText = (text: string, fmt: Omit<TextRun, 'text'>) => {
    if (!text) return;
    const prev = runs[runs.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(fmt.bold) &&
      Boolean(prev.italic) === Boolean(fmt.italic) &&
      Boolean(prev.underline) === Boolean(fmt.underline) &&
      Boolean(prev.highlight) === Boolean(fmt.highlight)
    ) {
      prev.text += text;
    } else {
      const next: TextRun = { text };
      if (fmt.bold) next.bold = true;
      if (fmt.italic) next.italic = true;
      if (fmt.underline) next.underline = true;
      if (fmt.highlight) next.highlight = true;
      runs.push(next);
    }
  };

  const walk = (node: Node, fmt: Omit<TextRun, 'text'>) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText((node.textContent ?? '').replace(/\u00a0/g, ' '), fmt);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const elem = node as HTMLElement;
    const tag = elem.tagName.toLowerCase();
    const nextFmt: Omit<TextRun, 'text'> = { ...fmt };
    if (tag === 'b' || tag === 'strong' || elem.classList.contains('typo-bold')) {
      nextFmt.bold = true;
    }
    if (tag === 'i' || tag === 'em') nextFmt.italic = true;
    if (tag === 'u') nextFmt.underline = true;
    if (tag === 'mark' || elem.classList.contains('typo-highlight')) {
      nextFmt.highlight = true;
    }
    if (tag === 'br') {
      pushText('\n', nextFmt);
      return;
    }
    for (const child of Array.from(elem.childNodes)) {
      walk(child, nextFmt);
    }
  };

  walk(el, {});
  return runs.length > 0 ? runs : [{ text: '' }];
}

function getEditableCharOffset(root: HTMLElement): { offset: number; total: number } {
  const sel = window.getSelection();
  const total = (root.innerText ?? '').length;
  if (!sel || sel.rangeCount === 0) return { offset: total, total };
  const range = sel.getRangeAt(0);
  if (!root.contains(range.endContainer)) return { offset: total, total };
  const pre = range.cloneRange();
  pre.selectNodeContents(root);
  pre.setEnd(range.endContainer, range.endOffset);
  return { offset: pre.toString().length, total };
}

function setCaretAtEdge(el: HTMLElement, atStart: boolean) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(atStart);
  sel.removeAllRanges();
  sel.addRange(range);
}

interface EditableBlockRowProps {
  block: TextBlock | ChecklistBlock;
  index: number;
  theme: ThemeConfig;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onSyncRuns: (id: string, runs: TextRun[]) => void;
  onFocusBlock: (id: string, el: HTMLDivElement) => void;
  onToggleCheck: (id: string) => void;
  onKeyDownBlock: (
    e: React.KeyboardEvent<HTMLDivElement>,
    block: TextBlock | ChecklistBlock,
    index: number,
  ) => void;
  onKeyUpBlock: () => void;
}

function EditableBlockRow({
  block,
  index,
  theme,
  registerRef,
  onSyncRuns,
  onFocusBlock,
  onToggleCheck,
  onKeyDownBlock,
  onKeyUpBlock,
}: EditableBlockRowProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const lastSerializedRef = useRef<string>('');

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const html = runsToHtml(block.runs);
    if (html !== lastSerializedRef.current && document.activeElement !== el) {
      el.innerHTML = html;
      lastSerializedRef.current = html;
    }
  }, [block.runs]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const html = runsToHtml(block.runs);
    el.innerHTML = html;
    lastSerializedRef.current = html;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const classByType =
    block.type === 'heading1'
      ? 'font-display text-[26px] leading-[1.25] tracking-wide border-b-2 pb-1 mb-2'
      : block.type === 'heading2'
        ? 'font-display text-[20px] leading-[1.3] tracking-wide mb-1.5'
        : 'font-display text-[15.5px] leading-[1.72]';

  const isChecklist = block.type === 'checklist';

  return (
    <div className="group relative flex items-start gap-2.5 py-0.5">
      {isChecklist && (
        <button
          type="button"
          onClick={() => onToggleCheck(block.id)}
          aria-label={block.checked ? 'Mark item incomplete' : 'Mark item complete'}
          aria-pressed={block.checked}
          className="mt-1 flex h-[18px] w-[18px] shrink-0 items-center justify-center border-2 transition"
          style={{
            borderColor: block.checked ? theme.inkAccent : theme.inkColor,
            backgroundColor: block.checked ? `${theme.inkAccent}1f` : 'transparent',
            color: theme.inkAccent,
          }}
        >
          {block.checked ? '✓' : ''}
        </button>
      )}
      <div
        ref={(node) => {
          elRef.current = node;
          registerRef(block.id, node);
        }}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={
          index === 0 && block.type === 'paragraph'
            ? 'Start typing your dispatch…'
            : isChecklist
              ? 'Checklist item…'
              : block.type === 'heading1'
                ? 'Heading 1'
                : block.type === 'heading2'
                  ? 'Heading 2'
                  : ''
        }
        onFocus={(e) => onFocusBlock(block.id, e.currentTarget)}
        onInput={(e) => {
          const runs = parseDomToRuns(e.currentTarget);
          lastSerializedRef.current = runsToHtml(runs);
          onSyncRuns(block.id, runs);
        }}
        onKeyDown={(e) => onKeyDownBlock(e, block, index)}
        onKeyUp={onKeyUpBlock}
        onClick={(e) => onFocusBlock(block.id, e.currentTarget)}
        className={`typo-editable w-full flex-1 outline-none ${classByType} ${
          isChecklist && block.checked ? 'line-through decoration-2' : ''
        }`}
        style={{
          color: isChecklist && block.checked ? theme.inkMuted : theme.inkColor,
          borderColor: block.type === 'heading1' ? theme.toolbarBorder : undefined,
          textDecorationColor: isChecklist && block.checked ? theme.inkAccent : undefined,
        }}
      />
    </div>
  );
}

export default function TypewriterEditor({
  initialContent,
  fileNumber,
  paperRect,
  saveStatus,
  storageMode,
  theme,
  reducedMotion = false,
  audio,
  onContentChange,
  onCloseRequest,
  onKeyStrike,
  onCarriageColumn,
  onCarriageReturn,
  onRollPlaten,
}: TypewriterEditorProps) {
  const [content, setContent] = useState<DocumentContent>(initialContent);
  const [activeBlockId, setActiveBlockId] = useState<string>(
    initialContent.blocks[0]?.id ?? '',
  );
  const [caretGuide, setCaretGuide] = useState<{ top: number; leftPct: number }>({
    top: 108,
    leftPct: 12,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [vvBounds, setVvBounds] = useState<{ height: number; width: number; offsetTop: number } | null>(null);

  // Track visualViewport so iOS Safari / Android Chrome virtual keyboards never clip the active line or toolbar
  useEffect(() => {
    const vv = window.visualViewport;
    const syncViewport = () => {
      if (vv) {
        setVvBounds({
          height: vv.height,
          width: vv.width,
          offsetTop: vv.offsetTop,
        });
      } else {
        setVvBounds({
          height: window.innerHeight,
          width: window.innerWidth,
          offsetTop: 0,
        });
      }
    };
    syncViewport();
    if (vv) {
      vv.addEventListener('resize', syncViewport);
      vv.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);
    return () => {
      if (vv) {
        vv.removeEventListener('resize', syncViewport);
        vv.removeEventListener('scroll', syncViewport);
      }
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  const paperSurfaceRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const blockRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bellRungLineRef = useRef<string | null>(null);
  const keySeedRef = useRef(0);
  const lastScrollTopRef = useRef(0);

  const totalPages = useMemo(() => estimatePageCount(content), [content]);
  const wordCount = useMemo(() => countWords(content), [content]);
  const todayStamp = useMemo(() => formatArchivalDate(), []);

  const updateContent = useCallback(
    (next: DocumentContent) => {
      setContent(next);
      onContentChange(next);
    },
    [onContentChange],
  );

  useEffect(() => {
    const first = initialContent.blocks[0];
    if (!first || first.type === 'image') return;
    const timer = window.setTimeout(() => {
      const el = blockRefs.current.get(first.id);
      if (el) setCaretAtEdge(el, false);
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRequest();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onCloseRequest]);

  const updateGuideFromCaret = useCallback(() => {
    const scrollEl = scrollContainerRef.current;
    const paperEl = paperSurfaceRef.current;
    if (!scrollEl || !paperEl) return;

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0).cloneRange();
    range.collapse(true);

    const rects = range.getClientRects();
    let caretRect = rects[0];
    if (!caretRect && range.startContainer instanceof HTMLElement) {
      caretRect = range.startContainer.getBoundingClientRect();
    }
    const paperBox = paperEl.getBoundingClientRect();
    if (!caretRect || paperBox.width === 0) return;

    const relTop = Math.max(
      76,
      Math.min(paperBox.height - 46, caretRect.bottom - paperBox.top + 4),
    );
    const relX = (caretRect.left - paperBox.left) / paperBox.width;
    const clampedPct = Math.max(7, Math.min(92, relX * 100));

    setCaretGuide({ top: relTop, leftPct: clampedPct });
    onCarriageColumn(Math.max(0, Math.min(1, (relX - 0.08) / 0.84)));

    const activeEl = blockRefs.current.get(activeBlockId);
    if (activeEl && relX >= 0.82) {
      const lineKey = `${activeBlockId}:${Math.round(caretRect.top / 20)}`;
      if (bellRungLineRef.current !== lineKey) {
        bellRungLineRef.current = lineKey;
        audio.playMarginBell();
      }
    }
  }, [activeBlockId, audio, onCarriageColumn]);

  const registerRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) blockRefs.current.set(id, el);
    else blockRefs.current.delete(id);
  }, []);

  const handleSyncRuns = useCallback(
    (id: string, runs: TextRun[]) => {
      updateContent({
        ...content,
        blocks: content.blocks.map((b) =>
          b.id === id && b.type !== 'image' ? { ...b, runs } : b,
        ),
      });
    },
    [content, updateContent],
  );

  const handleToggleCheck = useCallback(
    (id: string) => {
      audio.unlock();
      const target = content.blocks.find((b) => b.id === id);
      const nextChecked = target && target.type === 'checklist' ? !target.checked : true;
      audio.playStampTick(nextChecked);
      updateContent({
        ...content,
        blocks: content.blocks.map((b) =>
          b.id === id && b.type === 'checklist' ? { ...b, checked: nextChecked } : b,
        ),
      });
    },
    [audio, content, updateContent],
  );

  const handleKeyDownBlock = useCallback(
    (
      e: React.KeyboardEvent<HTMLDivElement>,
      block: TextBlock | ChecklistBlock,
      index: number,
    ) => {
      audio.unlock();

      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        audio.playCarriageReturn();
        onCarriageReturn();
        bellRungLineRef.current = null;

        const nextType = block.type === 'checklist' ? 'checklist' : 'paragraph';
        const newBlock: DocumentBlock =
          nextType === 'checklist'
            ? { id: createBlockId(), type: 'checklist', checked: false, runs: [{ text: '' }] }
            : { id: createBlockId(), type: 'paragraph', runs: [{ text: '' }] };

        const nextBlocks = [...content.blocks];
        nextBlocks.splice(index + 1, 0, newBlock);
        updateContent({ ...content, blocks: nextBlocks });
        setActiveBlockId(newBlock.id);

        window.requestAnimationFrame(() => {
          const el = blockRefs.current.get(newBlock.id);
          if (el) {
            setCaretAtEdge(el, true);
            updateGuideFromCaret();
          }
        });
        return;
      }

      if (e.key === 'Backspace') {
        const el = e.currentTarget;
        const { offset } = getEditableCharOffset(el);
        const text = runsToPlainText(block.runs);
        if (offset === 0 && text.length === 0 && content.blocks.length > 1) {
          e.preventDefault();
          audio.playKeyStrike('b');
          const nextBlocks = content.blocks.filter((b) => b.id !== block.id);
          updateContent({ ...content, blocks: nextBlocks });
          const prevBlock = nextBlocks[Math.max(0, index - 1)];
          if (prevBlock && prevBlock.type !== 'image') {
            setActiveBlockId(prevBlock.id);
            window.requestAnimationFrame(() => {
              const prevEl = blockRefs.current.get(prevBlock.id);
              if (prevEl) setCaretAtEdge(prevEl, false);
            });
          }
          return;
        }
        audio.playKeyStrike('x');
        keySeedRef.current += 1;
        onKeyStrike(keySeedRef.current);
        return;
      }

      if (e.key === ' ') {
        audio.playSpacebar();
        keySeedRef.current += 1;
        onKeyStrike(keySeedRef.current);
        return;
      }

      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
        audio.playKeyStrike(e.key);
        keySeedRef.current += 1;
        onKeyStrike(keySeedRef.current);
      }
    },
    [audio, content, onCarriageReturn, onKeyStrike, updateContent, updateGuideFromCaret],
  );

  const handleKeyUpBlock = useCallback(() => {
    audio.playKeyRelease();
    updateGuideFromCaret();
  }, [audio, updateGuideFromCaret]);

  const setActiveBlockType = (nextType: 'heading1' | 'heading2' | 'paragraph' | 'checklist') => {
    audio.unlock();
    audio.playStampTick(true);
    const updatedBlocks = content.blocks.map((b) => {
      if (b.id !== activeBlockId || b.type === 'image') return b;
      const targetType = b.type === nextType ? 'paragraph' : nextType;
      if (targetType === 'checklist') {
        return {
          id: b.id,
          type: 'checklist' as const,
          checked: b.type === 'checklist' ? b.checked : false,
          runs: b.runs,
        };
      }
      return { id: b.id, type: targetType, runs: b.runs };
    });
    updateContent({ ...content, blocks: updatedBlocks });
    window.requestAnimationFrame(() => {
      const el = blockRefs.current.get(activeBlockId);
      if (el) el.focus();
      updateGuideFromCaret();
    });
  };

  const applyInlineFormat = (fmt: 'bold' | 'italic' | 'underline' | 'highlight') => {
    audio.unlock();
    const el = blockRefs.current.get(activeBlockId);
    if (!el) return;
    el.focus();

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    if (fmt === 'bold') document.execCommand('bold', false);
    else if (fmt === 'italic') document.execCommand('italic', false);
    else if (fmt === 'underline') document.execCommand('underline', false);
    else if (fmt === 'highlight') {
      const range = sel.getRangeAt(0);
      if (!range.collapsed) {
        const parentMark =
          range.commonAncestorContainer instanceof HTMLElement
            ? range.commonAncestorContainer.closest('mark')
            : range.commonAncestorContainer.parentElement?.closest('mark');
        if (parentMark) {
          parentMark.replaceWith(document.createTextNode(parentMark.textContent ?? ''));
        } else {
          const mark = document.createElement('mark');
          mark.className = 'typo-highlight';
          try {
            range.surroundContents(mark);
          } catch {
            mark.appendChild(range.extractContents());
            range.insertNode(mark);
          }
        }
      }
    }

    handleSyncRuns(activeBlockId, parseDomToRuns(el));
    audio.playStampTick(true);
    updateGuideFromCaret();
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setUploadingPhoto(true);
    audio.unlock();
    try {
      const url = await uploadDocumentImage(file);
      audio.playPaperRustle();
      const idx = content.blocks.findIndex((b) => b.id === activeBlockId);
      const insertAt = idx >= 0 ? idx + 1 : content.blocks.length;
      const tilt = ((content.blocks.length % 3) - 1) * 1.4 - 0.6;
      const imgBlock: ImageBlock = {
        id: createBlockId(),
        type: 'image',
        src: url,
        caption: '',
        tiltDeg: tilt,
      };
      const trailingPara: TextBlock = {
        id: createBlockId(),
        type: 'paragraph',
        runs: [{ text: '' }],
      };
      const nextBlocks = [...content.blocks];
      nextBlocks.splice(insertAt, 0, imgBlock, trailingPara);
      updateContent({ ...content, blocks: nextBlocks });
      setActiveBlockId(trailingPara.id);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleExportImage = async () => {
    setExporting(true);
    audio.unlock();
    try {
      const canvas = await renderDocumentToCanvas(content, { theme });
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      const label = fileNumber ? `FILE-${String(fileNumber).padStart(3, '0')}` : 'DRAFT';
      a.download = `TYPO-${label}-${theme.id}.png`;
      a.click();
      audio.playStampTick(true);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    audio.unlock();
    window.print();
  };

  const handleImageCaptionChange = (id: string, caption: string) => {
    updateContent({
      ...content,
      blocks: content.blocks.map((b) =>
        b.id === id && b.type === 'image' ? { ...b, caption } : b,
      ),
    });
  };

  const handleRemoveImage = (id: string) => {
    audio.playPaperRustle();
    const nextBlocks = content.blocks.filter((b) => b.id !== id);
    updateContent({
      ...content,
      blocks:
        nextBlocks.length > 0
          ? nextBlocks
          : [{ id: createBlockId(), type: 'paragraph', runs: [{ text: '' }] }],
    });
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const st = e.currentTarget.scrollTop;
    const delta = st - lastScrollTopRef.current;
    lastScrollTopRef.current = st;
    if (Math.abs(delta) > 0.5) onRollPlaten(delta * 0.015);
    const pageH = Math.max(1, e.currentTarget.clientHeight * 0.92);
    setCurrentPage(Math.max(1, Math.min(totalPages, Math.floor(st / pageH) + 1)));
    updateGuideFromCaret();
  };

  const activeBlock = content.blocks.find((b) => b.id === activeBlockId);

  const sheetStyle = useMemo(() => {
    const vw = vvBounds?.width ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const vh = vvBounds?.height ?? (typeof window !== 'undefined' ? window.innerHeight : 720);
    const offsetTop = vvBounds?.offsetTop ?? 0;
    const isNarrow = vw < 640;
    const targetW = isNarrow
      ? Math.max(296, vw - 16)
      : Math.min(720, Math.max(320, paperRect ? Math.max(paperRect.width, vw * 0.56) : vw * 0.56));
    const topChrome = isNarrow ? 56 : 58;
    const bottomClearance = isNarrow ? 12 : 90;
    const maxH = Math.max(220, vh - topChrome - bottomClearance);
    const targetH = Math.min(
      maxH,
      paperRect ? Math.max(paperRect.height, vh * 0.72) : vh * 0.72,
    );
    return {
      width: `${Math.round(targetW)}px`,
      height: `${Math.round(targetH)}px`,
      top: `${Math.round(offsetTop + Math.max(topChrome, (vh - targetH) / 2 - (isNarrow ? 0 : 18)))}px`,
      background: `radial-gradient(ellipse at 50% 42%, ${theme.paperBgCenter} 0%, ${theme.paperBgMid} 68%, ${theme.paperBgEdge} 100%)`,
      borderColor: theme.paperBorder,
      transition: reducedMotion ? 'none' : undefined,
      '--typo-highlight-bg': theme.highlightBg,
    } as React.CSSProperties;
  }, [paperRect, reducedMotion, theme, vvBounds]);

  const isEmpty = isDocumentEmpty(content);
  const syncLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? storageMode === 'cloud'
          ? 'Saved to Cloud'
          : 'Saved Locally'
        : saveStatus === 'local'
          ? 'Draft · Local'
          : saveStatus === 'error'
            ? 'Sync Error'
            : isEmpty
              ? 'Blank Sheet'
              : 'Draft · Local';

  return (
    <div className="typo-editor-root pointer-events-none fixed inset-0 z-30 flex flex-col items-center">
      {/* Top-left close / fold & file button */}
      <div className="no-print pointer-events-auto fixed left-4 top-4 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={onCloseRequest}
          title={isEmpty ? 'Return blank sheet (Esc)' : 'Fold & file dispatch (Esc)'}
          aria-label={isEmpty ? 'Return blank sheet' : 'Fold and file dispatch'}
          className="flex h-9 w-9 items-center justify-center border shadow-lg backdrop-blur-md transition hover:brightness-115"
          style={{
            backgroundColor: theme.hudBg,
            borderColor: theme.hudBorder,
            color: theme.hudText,
          }}
        >
          <X className="h-4 w-4" />
        </button>
        <span
          className="hidden border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] backdrop-blur-sm sm:inline-block"
          style={{
            backgroundColor: theme.hudBg,
            borderColor: theme.hudBorder,
            color: theme.hudMuted,
          }}
        >
          {isEmpty ? 'Esc · Return Blank' : 'Esc · Fold & File'}
        </span>
      </div>

      {/* Synchronized Hybrid Paper Sheet */}
      <div
        ref={paperSurfaceRef}
        style={sheetStyle}
        className="typo-print-sheet pointer-events-auto fixed left-1/2 flex -translate-x-1/2 flex-col overflow-hidden border shadow-[0_28px_90px_rgba(0,0,0,0.68)] transition-colors duration-500"
      >
        <div className="no-print pointer-events-none absolute inset-0 typo-paper-grain" />

        {/* Dynamic soft torch glow tracking caret line */}
        <div
          className="no-print pointer-events-none absolute inset-0 z-10 transition-[background] duration-75"
          style={{
            background: `radial-gradient(ellipse 70% 24% at ${caretGuide.leftPct}% ${caretGuide.top}px, rgba(${theme.guideGlowRgb}, 0.28) 0%, rgba(${theme.guideGlowRgb}, 0.08) 48%, rgba(20, 14, 8, ${theme.sheetDimAlpha}) 100%)`,
          }}
        />

        {/* Minimal Floating Formatting Bar */}
        <div
          className="no-print relative z-20 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 backdrop-blur-xs transition-colors duration-500"
          style={{
            backgroundColor: theme.toolbarBg,
            borderColor: theme.toolbarBorder,
            color: theme.inkColor,
          }}
        >
          <div className="flex flex-wrap items-center gap-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveBlockType('heading1')}
              title="Heading 1"
              aria-label="Heading 1"
              aria-pressed={activeBlock?.type === 'heading1'}
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
              style={
                activeBlock?.type === 'heading1'
                  ? { backgroundColor: theme.inkColor, color: theme.paperBgCenter }
                  : { color: theme.inkColor }
              }
            >
              <Heading1 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveBlockType('heading2')}
              title="Heading 2"
              aria-label="Heading 2"
              aria-pressed={activeBlock?.type === 'heading2'}
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
              style={
                activeBlock?.type === 'heading2'
                  ? { backgroundColor: theme.inkColor, color: theme.paperBgCenter }
                  : { color: theme.inkColor }
              }
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-black/15" />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('bold')}
              title="Bold (double-struck ink)"
              aria-label="Bold"
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('italic')}
              title="Italic"
              aria-label="Italic"
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('underline')}
              title="Underline"
              aria-label="Underline"
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('highlight')}
              title="Archival Highlight"
              aria-label="Highlight"
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-black/15" />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveBlockType('checklist')}
              title="Checklist item"
              aria-label="Checklist"
              aria-pressed={activeBlock?.type === 'checklist'}
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
              style={
                activeBlock?.type === 'checklist'
                  ? { backgroundColor: theme.inkColor, color: theme.paperBgCenter }
                  : { color: theme.inkColor }
              }
            >
              <CheckSquare className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              title="Attach retro photo"
              aria-label="Add photo"
              className="flex h-7 items-center gap-1 rounded-sm px-1.5 font-mono text-[10px] uppercase tracking-wider transition hover:bg-black/10 disabled:opacity-50"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{uploadingPhoto ? 'Pinning…' : 'Photo'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoSelect}
            />
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportImage()}
              title="Export page as vintage PNG image"
              aria-label="Export PNG"
              className="flex h-7 items-center gap-1 rounded-sm px-1.5 transition hover:bg-black/10 disabled:opacity-50"
              style={{ color: theme.inkMuted }}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{exporting ? 'Exporting…' : 'PNG'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              title="Print / Save as PDF"
              aria-label="Print PDF"
              className="flex h-7 w-7 items-center justify-center rounded-sm transition hover:bg-black/10"
              style={{ color: theme.inkMuted }}
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
            <span className="border-l border-black/15 pl-2" style={{ color: theme.inkMuted }}>
              {fileNumber !== null && (
                <span className="mr-1.5 font-semibold" style={{ color: theme.inkAccent }}>
                  #{String(fileNumber).padStart(3, '0')}
                </span>
              )}
              P.{currentPage}/{totalPages}
            </span>
          </div>
        </div>

        {photoError && (
          <div className="no-print relative z-20 bg-[#96241e]/90 px-3 py-1 font-mono text-[11px] text-[#f7ebd0]">
            {photoError}
          </div>
        )}

        {/* Scrollable Multi-Page Paper Body */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative z-15 flex-1 overflow-y-auto overscroll-contain px-5 pb-20 pt-4 sm:px-12 sm:pt-5"
        >
          <div
            className="no-print pointer-events-none fixed left-6 top-0 hidden h-full w-px sm:block"
            style={{ backgroundColor: theme.paperMarginLine }}
          />

          <div className="space-y-1.5">
            {content.blocks.map((block, index) => {
              const showPageBreak = index > 0 && index % 16 === 0;
              const pageNum = Math.floor(index / 16) + 1;

              return (
                <div key={block.id}>
                  {showPageBreak && (
                    <div
                      className="my-6 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.3em]"
                      style={{ color: theme.inkMuted }}
                    >
                      <span
                        className="h-px flex-1 border-t border-dashed"
                        style={{ borderColor: theme.toolbarBorder }}
                      />
                      <span>Page {pageNum}</span>
                      <span
                        className="h-px flex-1 border-t border-dashed"
                        style={{ borderColor: theme.toolbarBorder }}
                      />
                    </div>
                  )}

                  {block.type === 'image' ? (
                    <figure
                      className="group relative my-4 inline-block max-w-full p-3 pb-4 shadow-[0_10px_28px_rgba(28,18,8,0.28)]"
                      style={{
                        transform: `rotate(${block.tiltDeg}deg)`,
                        backgroundColor: theme.polaroidBg,
                      }}
                    >
                      <span
                        className="pointer-events-none absolute -left-3 -top-2 h-4 w-12 -rotate-12 shadow-xs"
                        style={{ backgroundColor: theme.tapeColor }}
                      />
                      <span
                        className="pointer-events-none absolute -right-3 -top-2 h-4 w-12 rotate-12 shadow-xs"
                        style={{ backgroundColor: theme.tapeColor }}
                      />

                      <button
                        type="button"
                        onClick={() => handleRemoveImage(block.id)}
                        aria-label="Remove photo"
                        className="no-print absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-[#1a140f]/75 text-[#f0dfb8] opacity-0 transition group-hover:opacity-100 hover:bg-[#96241e]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>

                      <div className="relative overflow-hidden bg-[#2b241c]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={block.src}
                          alt={block.caption || 'Attached archival photo'}
                          className="max-h-64 w-auto max-w-full object-contain transition-[filter] duration-500"
                          style={{ filter: theme.photoFilterCss }}
                        />
                        <div className="pointer-events-none absolute inset-0 typo-retro-vignette" />
                      </div>

                      <input
                        type="text"
                        value={block.caption}
                        onChange={(e) => handleImageCaptionChange(block.id, e.target.value)}
                        placeholder="Type caption…"
                        className="mt-2 w-full bg-transparent text-center font-display text-xs outline-none"
                        style={{ color: theme.inkMuted }}
                      />
                    </figure>
                  ) : (
                    <EditableBlockRow
                      block={block}
                      index={index}
                      theme={theme}
                      registerRef={registerRef}
                      onSyncRuns={handleSyncRuns}
                      onFocusBlock={(id) => {
                        setActiveBlockId(id);
                        window.requestAnimationFrame(updateGuideFromCaret);
                      }}
                      onToggleCheck={handleToggleCheck}
                      onKeyDownBlock={handleKeyDownBlock}
                      onKeyUpBlock={handleKeyUpBlock}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom subtle desk status stamp: sync state, word count, date stamp */}
        <div
          className="no-print relative z-20 flex items-center justify-between border-t px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors duration-500"
          style={{
            backgroundColor: theme.toolbarBg,
            borderColor: theme.toolbarBorder,
            color: theme.inkMuted,
          }}
        >
          <span>{syncLabel}</span>
          <span>
            {wordCount} {wordCount === 1 ? 'word' : 'words'}
          </span>
          <span>{todayStamp}</span>
        </div>

        {/* Synchronized Metallic Paper Guide Rod & Sliding Letter Guide Torch */}
        <div
          className="no-print pointer-events-none absolute inset-x-0 z-20 transition-[top] duration-75"
          style={{ top: `${caretGuide.top}px` }}
        >
          <div className="h-[2px] w-full bg-gradient-to-b from-[#d8d1c2]/80 via-[#8d8575]/75 to-[#3d372f]/70 shadow-[0_1px_4px_rgba(0,0,0,0.35)]" />
          <div
            className="absolute -top-[5px] h-3 w-3 -translate-x-1/2 rounded-[2px] border bg-[#2a2117]/90 transition-[left] duration-75"
            style={{
              left: `${caretGuide.leftPct}%`,
              borderColor: theme.hudAccent,
              boxShadow: `0 0 14px rgba(${theme.guideGlowRgb}, 0.9)`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
