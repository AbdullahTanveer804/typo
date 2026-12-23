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
  grad.addColorStop(0, '#f3ebd5');
  grad.addColorStop(0.68, '#e8dab7');
  grad.addColorStop(1, '#cfba8e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle paper fiber grain
  const count = Math.floor((width * height) / 420);
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const y = rng() * height;
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(92, 68, 36, 0.045)' : 'rgba(255, 250, 236, 0.08)';
    ctx.fillRect(x, y, 2 + rng() * 2, 1.5);
  }

  // Subtle horizontal creases for authentic folded-sheet feel
  for (const frac of [1 / 3, 2 / 3]) {
    const cy = Math.round(height * frac);
    const crease = ctx.createLinearGradient(0, cy - 10, 0, cy + 10);
    crease.addColorStop(0, 'rgba(70, 50, 22, 0)');
    crease.addColorStop(0.48, 'rgba(70, 50, 22, 0.08)');
    crease.addColorStop(0.52, 'rgba(255, 248, 225, 0.1)');
    crease.addColorStop(1, 'rgba(70, 50, 22, 0)');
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
      ctx.fillStyle = 'rgba(218, 179, 72, 0.38)';
      ctx.fillRect(cursorX - 2, cursorY - fontSize * 0.85, wordWidth + 4, fontSize * 1.12);
    }

    // Double-struck bold ink effect
    ctx.fillStyle = 'rgba(26, 22, 18, 0.9)';
    ctx.fillText(word.text, cursorX, cursorY);
    if (word.bold) {
      ctx.fillStyle = 'rgba(26, 22, 18, 0.42)';
      ctx.fillText(word.text, cursorX + 0.9, cursorY + 0.4);
    }

    if (word.underline) {
      ctx.strokeStyle = 'rgba(26, 22, 18, 0.85)';
      ctx.lineWidth = Math.max(1.5, fontSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(cursorX, cursorY + 4);
      ctx.lineTo(cursorX + wordWidth, cursorY + 4);
      ctx.stroke();
    }

    if (options?.strikethrough) {
      ctx.strokeStyle = 'rgba(130, 34, 28, 0.8)';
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
  options?: { width?: number; height?: number },
): Promise<HTMLCanvasElement> {
  const width = options?.width ?? 1024;
  const height = options?.height ?? 1408;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  drawArchivalPaperBackground(ctx, width, height, 512);

  // Classic red typewriter margin line
  const marginLeft = Math.round(width * 0.095);
  const contentWidth = Math.round(width * 0.81);
  ctx.strokeStyle = 'rgba(162, 54, 48, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginLeft - 18, 56);
  ctx.lineTo(marginLeft - 18, height - 56);
  ctx.stroke();

  // Top subtle bureau header line
  ctx.fillStyle = 'rgba(72, 58, 38, 0.42)';
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText('TYPO · ARCHIVAL SHEET', marginLeft, 62);
  ctx.strokeStyle = 'rgba(72, 58, 38, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginLeft, 76);
  ctx.lineTo(marginLeft + contentWidth, 76);
  ctx.stroke();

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
        { maxY },
      );
      ctx.strokeStyle = 'rgba(34, 26, 18, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(marginLeft, nextY - 36);
      ctx.lineTo(marginLeft + contentWidth * 0.72, nextY - 36);
      ctx.stroke();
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
          { maxY },
        ) + 10;
    } else if (block.type === 'checklist') {
      const boxSize = 22;
      ctx.strokeStyle = 'rgba(28, 22, 16, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(marginLeft, y - 19, boxSize, boxSize);
      if (block.checked) {
        ctx.strokeStyle = 'rgba(150, 36, 30, 0.9)';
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

      // Drop shadow
      ctx.shadowColor = 'rgba(20, 14, 8, 0.32)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#f2e8cf';
      ctx.fillRect(-(frameW + pad * 2) / 2, -totalH / 2, frameW + pad * 2, totalH);
      ctx.shadowColor = 'transparent';

      // Photo with WWII vintage sepia/contrast filter
      if (img) {
        ctx.save();
        ctx.filter = 'sepia(0.58) contrast(1.08) brightness(0.92) saturate(0.75)';
        ctx.drawImage(img, -frameW / 2, -totalH / 2 + pad, frameW, frameH);
        ctx.restore();
      } else {
        ctx.fillStyle = '#73654e';
        ctx.fillRect(-frameW / 2, -totalH / 2 + pad, frameW, frameH);
      }

      // Masking tape corners
      ctx.fillStyle = 'rgba(224, 204, 152, 0.72)';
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
        ctx.fillStyle = 'rgba(32, 26, 18, 0.78)';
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
          drawWrappedRuns(ctx, block.runs, marginLeft, y, contentWidth, 24, 37, fontFamily, {
            maxY,
          }) + 8;
      }
    }
  }

  return canvas;
}

export function renderFoldedFlapCanvas(meta: {
  fileNumber: number;
  dateStr: string;
  firstLine: string;
}): HTMLCanvasElement {
  const width = 768;
  const height = 384;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const rng = createRng(900 + meta.fileNumber * 17);

  // Manila-aged folded paper exterior
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    30,
    width * 0.5,
    height * 0.5,
    width * 0.72,
  );
  grad.addColorStop(0, '#e3d1a8');
  grad.addColorStop(0.75, '#cfb784');
  grad.addColorStop(1, '#ae9462');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fiber texture
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(82, 58, 26, 0.055)' : 'rgba(255, 248, 224, 0.08)';
    ctx.fillRect(rng() * width, rng() * height, 3, 1.5);
  }

  // Border rule
  ctx.strokeStyle = 'rgba(68, 50, 26, 0.34)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Top-left red archival file stamp
  ctx.save();
  ctx.translate(168, 108);
  ctx.rotate(-0.07);
  ctx.strokeStyle = 'rgba(155, 34, 28, 0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(-116, -34, 232, 68);
  ctx.fillStyle = 'rgba(155, 34, 28, 0.9)';
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatFileNumber(meta.fileNumber), 0, 2);
  ctx.restore();

  // Top-right formatted date
  ctx.fillStyle = 'rgba(38, 28, 18, 0.82)';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(meta.dateStr, width - 52, 102);
  ctx.font = '14px "Courier New", monospace';
  ctx.fillStyle = 'rgba(68, 52, 32, 0.65)';
  ctx.fillText('DATE FILED', width - 52, 126);

  // Divider
  ctx.strokeStyle = 'rgba(54, 38, 20, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, 178);
  ctx.lineTo(width - 52, 178);
  ctx.stroke();

  // First line preview
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(68, 52, 32, 0.62)';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText('SUBJECT / FIRST LINE:', 52, 214);

  const preview = (meta.firstLine.trim() || 'Untitled dispatch').slice(0, 62);
  ctx.fillStyle = 'rgba(26, 20, 14, 0.88)';
  ctx.font = '28px "Special Elite", "Courier New", monospace';
  ctx.fillText(preview.length > 34 ? preview.slice(0, 34) + '…' : preview, 52, 268);

  if (preview.length > 34) {
    ctx.font = '22px "Special Elite", "Courier New", monospace';
    ctx.fillStyle = 'rgba(34, 26, 18, 0.72)';
    ctx.fillText(preview.slice(34, 62), 52, 308);
  }

  return canvas;
}
