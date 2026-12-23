export interface CompressedImage {
  blob: Blob;
  dataUrl: string;
  mimeType: string;
}

export async function compressImageFile(
  file: File,
  maxDim = 1200,
): Promise<CompressedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP, fallback to JPEG for older browsers
    let mimeType = 'image/webp';
    let blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.82),
    );
    if (!blob || blob.type !== 'image/webp') {
      mimeType = 'image/jpeg';
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.82),
      );
    }
    if (!blob) {
      throw new Error('Failed to encode compressed image.');
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image data.'));
      reader.readAsDataURL(blob!);
    });

    return { blob, dataUrl, mimeType };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadDocumentImage(file: File): Promise<string> {
  const { blob, mimeType, dataUrl } = await compressImageFile(file, 1200);
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  const formData = new FormData();
  formData.append('file', blob, `photo.${ext}`);

  const res = await fetch('/api/media/upload', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    // Graceful local fallback only if network upload failed unexpectedly
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? 'Photo upload failed.');
  }

  const data = (await res.json()) as { url?: string };
  return data.url || dataUrl;
}
