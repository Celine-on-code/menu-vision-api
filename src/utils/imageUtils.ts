import { SPEC_DOC_FILENAME, SPEC_DOC_MARKDOWN } from '../data/specDocument.ts';
import type { ParsedMenuResponse } from '../shared/menuTypes.ts';

export interface PreparedImagePayload {
  base64: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  byteSize: number;
}

export async function compressBlobToPayload(
  blob: Blob,
  maxDimension = 1600,
  quality = 0.86
): Promise<PreparedImagePayload> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error('無法讀取圖片內容，請確認檔案是否損毀。'));
      imageEl.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
    const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('瀏覽器不支援 Canvas 影像處理。');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outputMime = 'image/jpeg';
    const dataUrl = canvas.toDataURL(outputMime, quality);
    const base64 = dataUrl.split(',')[1] || '';
    const byteSize = Math.round((base64.length * 3) / 4);

    return {
      base64,
      dataUrl,
      mimeType: outputMime,
      width: targetWidth,
      height: targetHeight,
      byteSize,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function loadSampleAssetToPayload(assetUrl: string): Promise<PreparedImagePayload> {
  const response = await fetch(assetUrl);
  if (!response.ok) {
    throw new Error('載入範例菜單圖片失敗。');
  }
  const blob = await response.blob();
  return compressBlobToPayload(blob);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadMarkdownSpec(): void {
  const blob = new Blob([SPEC_DOC_MARKDOWN], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = SPEC_DOC_FILENAME;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadMenuJson(menu: ParsedMenuResponse): void {
  const safeStoreName = (menu.store_profile.store_name || 'parsed-menu')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const blob = new Blob([JSON.stringify(menu, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeStoreName}_menu.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
