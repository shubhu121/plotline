import type { Plane } from './plane';

export const DRAW_SIZE = 1080;

const WEIGHT_R = 0.399;
const WEIGHT_G = 0.537;
const WEIGHT_B = 0.064;

export type DecodedImage = {
  name: string;
  plane: Plane;
  canvas: HTMLCanvasElement;
};

export async function decodeImage(source: Blob, name: string): Promise<DecodedImage> {
  const bitmap = await createImageBitmap(source);
  try {
    const scale = DRAW_SIZE / Math.max(bitmap.width, bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const rgba = ctx.getImageData(0, 0, width, height).data;
    const size = width * height;
    const l = new Float32Array(size);
    let hasAlpha = false;

    for (let p = 0, i = 0; p < size; p++, i += 4) {
      l[p] = rgba[i] * WEIGHT_R + rgba[i + 1] * WEIGHT_G + rgba[i + 2] * WEIGHT_B;
      if (rgba[i + 3] !== 255) hasAlpha = true;
    }

    let a: Float32Array | null = null;
    if (hasAlpha) {
      a = new Float32Array(size);
      for (let p = 0, i = 3; p < size; p++, i += 4) a[p] = rgba[i];
    }

    const plane: Plane = { width, height, l, a };
    return { name, plane, canvas };
  } finally {
    bitmap.close();
  }
}
