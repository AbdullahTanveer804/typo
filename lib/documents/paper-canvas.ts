import { resolveTheme, type ThemeConfig } from '@/lib/themes/themeConfig';
import {
  formatFileNumber,
  runsToPlainText,
  type DocumentContent,
  type TextRun,
} from './schema';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function drawArchivalPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: ThemeConfig,
  seed = 707,
) {
  const rng = createRng(seed);

  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    width * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  grad.addColorStop(0, theme.paperBgCenter);
  grad.addColorStop(0.68, theme.paperBgMid);
  grad.addColorStop(1, theme.paperBgEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle paper fiber grain (softer in minimalist daylight theme)
  const grainAlpha = theme.id === 'daylight' ? 0.018 : 0.045;
  const count = Math.floor((width * height) / 420);
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const y = rng() * height;
    ctx.fillStyle =
      rng() > 0.5
        ? `rgba(72, 54, 34, ${grainAlpha})`
        : `rgba(255, 250, 236, ${grainAlpha * 1.4})`;
    ctx.fillRect(x, y, 2 + rng() * 2, 1.5);
  }

  // Subtle horizontal creases for authentic folded-sheet feel
  for (const frac of [1 / 3, 2 / 3]) {
    const cy = Math.round(height * frac);
    const crease = ctx.createLinearGradient(0, cy - 10, 0, cy + 10);
    crease.addColorStop(0, 'rgba(60, 44, 24, 0)');
    crease.addColorStop(0.48, theme.id === 'daylight' ? 'rgba(60, 60, 60, 0.04)' : 'rgba(60, 44, 24, 0.08)');
    crease.addColorStop(0.52, 'rgba(255, 252, 240, 0.1)');
    crease.addColorStop(1, 'rgba(60, 44, 24, 0)');
    ctx.fillStyle = crease;
    ctx.fillRect(0, cy - 10, width, 20);
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface StyledWord {
  text: string;
  spaceAfter: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  highlight: boolean;
}

function flattenRunsToWords(runs: TextRun[]): StyledWord[] {
  const words: StyledWord[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const tokens = run.text.split(/(\s+)/);
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok) continue;
      if (/^\s+$/.test(tok)) {
        if (words.length > 0) words[words.length - 1].spaceAfter = true;
      } else {
        words.push({
          text: tok,
          spaceAfter: false,
          bold: Boolean(run.bold),
          italic: Boolean(run.italic),
          underline: Boolean(run.underline),
          highlight: Boolean(run.highlight),
        });
      }
    }
  }
  return words;
}

function drawWrappedRuns(
  ctx: CanvasRenderingContext2D,
  runs: TextRun[],
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  fontFamily: string,
  theme: ThemeConfig,
  options?: { strikethrough?: boolean; maxY?: number },
): number {
  const words = flattenRunsToWords(runs);
  if (words.length === 0) return startY + lineHeight;

  let cursorX = x;
  let cursorY = startY;
  const maxY = options?.maxY ?? Number.POSITIVE_INFINITY;

  const setFont = (w: StyledWord) => {
    const style = w.italic ? 'italic ' : '';
    const weight = w.bold ? 'bold ' : '';
    ctx.font = `${style}${weight}${fontSize}px ${fontFamily}`;
  };

  for (const word of words) {
    setFont(word);
    const wordWidth = ctx.measureText(word.text).width;
    const spaceWidth = word.spaceAfter ? ctx.measureText(' ').width : 0;

    if (cursorX > x && cursorX + wordWidth > x + maxWidth) {
      cursorX = x;
      cursorY += lineHeight;
      if (cursorY > maxY) return cursorY;
    }

    if (word.highlight) {
      ctx.fillStyle = theme.highlightBg;
      ctx.fillRect(cursorX - 2, cursorY - fontSize * 0.85, wordWidth + 4, fontSize * 1.12);
    }

    ctx.fillStyle = theme.inkColor;
    ctx.fillText(word.text, cursorX, cursorY);
    if (word.bold) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillText(word.text, cursorX + 0.9, cursorY + 0.4);
      ctx.restore();
    }

    if (word.underline) {
      ctx.strokeStyle = theme.inkColor;
      ctx.lineWidth = Math.max(1.5, fontSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(cursorX, cursorY + 4);
      ctx.lineTo(cursorX + wordWidth, cursorY + 4);
      ctx.stroke();
    }

    if (options?.strikethrough) {
      ctx.strokeStyle = theme.inkAccent;
      ctx.lineWidth = Math.max(2, fontSize * 0.08);
      ctx.beginPath();
      ctx.moveTo(cursorX, cursorY - fontSize * 0.32);
      ctx.lineTo(cursorX + wordWidth, cursorY - fontSize * 0.32);
      ctx.stroke();
    }

    cursorX += wordWidth + spaceWidth;
  }

  return cursorY + lineHeight;
}

export async function renderDocumentToCanvas(
  content: DocumentContent,
  options?: { width?: number; height?: number; theme?: ThemeConfig },
): Promise<HTMLCanvasElement> {
  const width = options?.width ?? 1024;
  const height = options?.height ?? 1408;
  const theme = options?.theme ?? resolveTheme('wwii');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  drawArchivalPaperBackground(ctx, width, height, theme, 512);

  // Classic margin line
  const marginLeft = Math.round(width * 0.095);
  const contentWidth = Math.round(width * 0.81);
  ctx.strokeStyle = theme.paperMarginLine;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginLeft - 18, 56);
  ctx.lineTo(marginLeft - 18, height - 56);
  ctx.stroke();

  // Top subtle bureau header line
  ctx.fillStyle = theme.inkMuted;
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText(`TYPO · ${theme.shortName.toUpperCase()}`, marginLeft, 62);
  ctx.strokeStyle = theme.toolbarBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginLeft, 76);
  ctx.lineTo(marginLeft + contentWidth, 76);
  ctx.stroke();
  ctx.restore();

  const fontFamily = '"Special Elite", "Courier New", monospace';
  let y = 132;
  const maxY = height - 88;

  for (const block of content.blocks) {
    if (y > maxY) break;

    if (block.type === 'heading1') {
      const nextY = drawWrappedRuns(
        ctx,
        block.runs,
        marginLeft,
        y + 10,
        contentWidth,
        40,
        52,
        fontFamily,
        theme,
        { maxY },
      );
      ctx.strokeStyle = theme.inkColor;
      ctx.save();
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(marginLeft, nextY - 36);
      ctx.lineTo(marginLeft + contentWidth * 0.72, nextY - 36);
      ctx.stroke();
      ctx.restore();
      y = nextY + 14;
    } else if (block.type === 'heading2') {
      y =
        drawWrappedRuns(
          ctx,
          block.runs,
          marginLeft,
          y + 6,
          contentWidth,
          31,
          42,
          fontFamily,
          theme,
          { maxY },
        ) + 10;
    } else if (block.type === 'checklist') {
      const boxSize = 22;
      ctx.strokeStyle = theme.inkColor;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(marginLeft, y - 19, boxSize, boxSize);
      if (block.checked) {
        ctx.strokeStyle = theme.inkAccent;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(marginLeft + 3, y - 8);
        ctx.lineTo(marginLeft + 10, y - 1);
        ctx.lineTo(marginLeft + 21, y - 21);
        ctx.stroke();
      }
      y =
        drawWrappedRuns(
          ctx,
          block.runs,
          marginLeft + boxSize + 14,
          y,
          contentWidth - boxSize - 14,
          24,
          36,
          fontFamily,
          theme,
          { strikethrough: block.checked, maxY },
        ) + 8;
    } else if (block.type === 'image') {
      const img = await loadHtmlImage(block.src);
      const frameW = Math.min(contentWidth * 0.76, 560);
      const frameH = img
        ? Math.min(340, Math.round((img.naturalHeight / Math.max(img.naturalWidth, 1)) * frameW))
        : 220;
      const pad = 16;
      const bottomPad = block.caption.trim() ? 46 : 22;
      const totalH = frameH + pad + bottomPad;

      if (y + totalH > maxY && y > 200) break;

      ctx.save();
      const cx = marginLeft + contentWidth / 2;
      const cy = y + totalH / 2;
      ctx.translate(cx, cy);
      ctx.rotate((block.tiltDeg * Math.PI) / 180);

      // Drop shadow & Polaroid print card
      ctx.shadowColor = 'rgba(20, 14, 8, 0.28)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = theme.polaroidBg;
      ctx.fillRect(-(frameW + pad * 2) / 2, -totalH / 2, frameW + pad * 2, totalH);
      ctx.shadowColor = 'transparent';

      // Theme-matched retro/vintage photo filter
      if (img) {
        ctx.save();
        ctx.filter = theme.photoFilterCss;
        ctx.drawImage(img, -frameW / 2, -totalH / 2 + pad, frameW, frameH);
        ctx.restore();
      } else {
        ctx.fillStyle = '#73654e';
        ctx.fillRect(-frameW / 2, -totalH / 2 + pad, frameW, frameH);
      }

      // Masking tape corners
      ctx.fillStyle = theme.tapeColor;
      ctx.save();
      ctx.translate(-frameW / 2, -totalH / 2 + 6);
      ctx.rotate(-0.42);
      ctx.fillRect(-30, -10, 60, 20);
      ctx.restore();

      ctx.save();
      ctx.translate(frameW / 2, -totalH / 2 + 6);
      ctx.rotate(0.45);
      ctx.fillRect(-30, -10, 60, 20);
      ctx.restore();

      if (block.caption.trim()) {
        ctx.fillStyle = theme.inkMuted;
        ctx.font = `18px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText(block.caption.trim().slice(0, 56), 0, totalH / 2 - 16);
      }
      ctx.restore();

      y += totalH + 28;
    } else {
      const text = runsToPlainText(block.runs);
      if (!text.trim()) {
        y += 28;
      } else {
        y =
          drawWrappedRuns(
            ctx,
            block.runs,
            marginLeft,
            y,
            contentWidth,
            24,
            37,
            fontFamily,
            theme,
            { maxY },
          ) + 8;
      }
    }
  }

  return canvas;
}

export function renderFoldedFlapCanvas(
  meta: {
    fileNumber: number;
    dateStr: string;
    firstLine: string;
  },
  theme?: ThemeConfig,
): HTMLCanvasElement {
  const activeTheme = theme ?? resolveTheme('wwii');
  const width = 768;
  const height = 384;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const rng = createRng(900 + meta.fileNumber * 17);

  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    30,
    width * 0.5,
    height * 0.5,
    width * 0.72,
  );
  grad.addColorStop(0, activeTheme.paperBgCenter);
  grad.addColorStop(0.75, activeTheme.paperBgMid);
  grad.addColorStop(1, activeTheme.paperBgEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle fiber texture
  const fiberAlpha = activeTheme.id === 'daylight' ? 0.018 : 0.05;
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle =
      rng() > 0.5
        ? `rgba(72, 54, 30, ${fiberAlpha})`
        : `rgba(255, 248, 224, ${fiberAlpha * 1.4})`;
    ctx.fillRect(rng() * width, rng() * height, 3, 1.5);
  }

  // Border rule
  ctx.strokeStyle = activeTheme.toolbarBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Top-left archival file stamp
  ctx.save();
  ctx.translate(168, 108);
  ctx.rotate(-0.07);
  ctx.strokeStyle = activeTheme.inkAccent;
  ctx.lineWidth = 5;
  ctx.strokeRect(-116, -34, 232, 68);
  ctx.fillStyle = activeTheme.inkAccent;
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatFileNumber(meta.fileNumber), 0, 2);
  ctx.restore();

  // Top-right formatted date
  ctx.fillStyle = activeTheme.inkColor;
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(meta.dateStr, width - 52, 102);
  ctx.font = '14px "Courier New", monospace';
  ctx.fillStyle = activeTheme.inkMuted;
  ctx.fillText('DATE FILED', width - 52, 126);

  // Divider
  ctx.strokeStyle = activeTheme.toolbarBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, 178);
  ctx.lineTo(width - 52, 178);
  ctx.stroke();

  // First line preview
  ctx.textAlign = 'left';
  ctx.fillStyle = activeTheme.inkMuted;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText('SUBJECT / FIRST LINE:', 52, 214);

  const preview = (meta.firstLine.trim() || 'Untitled dispatch').slice(0, 62);
  ctx.fillStyle = activeTheme.inkColor;
  ctx.font = '28px "Special Elite", "Courier New", monospace';
  ctx.fillText(preview.length > 34 ? preview.slice(0, 34) + '…' : preview, 52, 268);

  if (preview.length > 34) {
    ctx.font = '22px "Special Elite", "Courier New", monospace';
    ctx.fillStyle = activeTheme.inkMuted;
    ctx.fillText(preview.slice(34, 62), 52, 308);
  }

  return canvas;
}
