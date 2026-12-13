export const MAX_COVER_DATA_URL_LENGTH = 250_000;
export const MAX_COVER_URL_LENGTH = 1000;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB raw file safety limit

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image.'));
    img.src = src;
  });
}

function encodeImageCanvasWithinLimit(img: HTMLImageElement): string {
  const naturalWidth = img.naturalWidth || img.width || 960;
  const naturalHeight = img.naturalHeight || img.height || 540;

  const scaleSteps = [960, 800, 640, 480];
  const formats: Array<{ mime: string; qualities: number[] }> = [
    { mime: 'image/webp', qualities: [0.85, 0.74, 0.62, 0.5] },
    { mime: 'image/jpeg', qualities: [0.82, 0.7, 0.58, 0.45] },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }

  for (const maxWidth of scaleSteps) {
    const ratio = Math.min(1, maxWidth / naturalWidth, (maxWidth * 0.75) / naturalHeight);
    const targetWidth = Math.max(1, Math.round(naturalWidth * ratio));
    const targetHeight = Math.max(1, Math.round(naturalHeight * ratio));

    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.fillStyle = '#0B0A08';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    for (const fmt of formats) {
      for (const quality of fmt.qualities) {
        const encoded = canvas.toDataURL(fmt.mime, quality);
        if (encoded.startsWith(`data:${fmt.mime};base64,`) && encoded.length <= MAX_COVER_DATA_URL_LENGTH) {
          return encoded;
        }
      }
    }
  }

  throw new Error(
    'This image could not be compressed small enough for calendar storage. Try a smaller JPG or PNG.'
  );
}

export async function processCoverImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Please choose an image file under 20 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    return encodeImageCanvasWithinLimit(img);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressDataUrlIfNeeded(dataUrl: string): Promise<string> {
  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  const safeBase64Match = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  if (safeBase64Match && trimmed.length <= MAX_COVER_DATA_URL_LENGTH) {
    return trimmed;
  }
  const img = await loadImageElement(trimmed);
  return encodeImageCanvasWithinLimit(img);
}

export function isFacebookEventPageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim().toLowerCase();
  return (
    trimmed.includes('facebook.com/events') ||
    trimmed.includes('facebook.com/share') ||
    trimmed.includes('fb.me/') ||
    trimmed.includes('lookaside.fbsbx.com/')
  );
}

export function validateExternalCoverUrl(raw: string): {
  valid: boolean;
  url?: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Paste a direct image URL (https://...).' };
  }
  if (trimmed.length > MAX_COVER_URL_LENGTH) {
    return { valid: false, error: 'Image URL is too long (maximum 1000 characters).' };
  }
  if (trimmed.startsWith('/api/event-cover') || trimmed.startsWith('api/event-cover')) {
    return {
      valid: false,
      error: 'Legacy /api/event-cover proxy links do not work on static hosting. Upload an image or paste a direct image URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a complete URL starting with https:// or http://.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only https:// or http:// image URLs are supported.' };
  }
  if (!parsed.hostname.includes('.')) {
    return { valid: false, error: 'Please enter a valid web address for the image.' };
  }
  if (isFacebookEventPageUrl(parsed.toString())) {
    return {
      valid: false,
      error:
        'That looks like a Facebook page/crawler link rather than a direct image file. Download the flyer image and upload it from your computer instead.',
    };
  }

  return { valid: true, url: parsed.toString() };
}

export function isCoopEventIdentity(eventId?: string, title?: string): boolean {
  if (eventId === 'coop-dec-15') return true;
  if (title && title.toLowerCase().includes('coop')) return true;
  return false;
}

export function isLegacyOrBrokenCover(
  coverImage: string,
  eventId?: string,
  title?: string
): boolean {
  const trimmed = coverImage.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/event-cover') || trimmed.startsWith('api/event-cover')) {
    return true;
  }
  if (
    trimmed === '/src/assets/brand/event-cover-coop.jpg' &&
    !isCoopEventIdentity(eventId, title)
  ) {
    return true;
  }
  return false;
}
