import { extendPlane } from './extend';
import { clamp } from './plane';
import { resizePlane } from './resize';
import type { Plane } from './plane';

function pasteOnWhite(picture: Plane, canvasWidth: number, canvasHeight: number, offsetX: number, offsetY: number): Plane {
  const l = new Float32Array(canvasWidth * canvasHeight).fill(255);
  const a = picture.a === null ? null : new Float32Array(canvasWidth * canvasHeight).fill(255);

  for (let y = 0; y < picture.height; y++) {
    const src = y * picture.width;
    const dst = (y + offsetY) * canvasWidth + offsetX;
    l.set(picture.l.subarray(src, src + picture.width), dst);
    if (a !== null && picture.a !== null) a.set(picture.a.subarray(src, src + picture.width), dst);
  }

  return { width: canvasWidth, height: canvasHeight, l, a };
}

export function framePlane(picture: Plane, ratio: number | null, padding: number, extend: boolean): Plane {
  const longest = Math.max(picture.width, picture.height);
  const target = ratio ?? picture.width / picture.height;
  const canvasWidth = target >= 1 ? longest : Math.max(1, Math.round(longest * target));
  const canvasHeight = target >= 1 ? Math.max(1, Math.round(longest / target)) : longest;

  const pad = Math.round((clamp(padding, 0, 100) / 100) * Math.min(canvasWidth, canvasHeight));
  const innerWidth = Math.max(1, canvasWidth - pad * 2);
  const innerHeight = Math.max(1, canvasHeight - pad * 2);
  const scale = Math.min(innerWidth / picture.width, innerHeight / picture.height);

  const fitted =
    scale >= 1
      ? picture
      : resizePlane(
          picture,
          Math.max(1, Math.round(picture.width * scale)),
          Math.max(1, Math.round(picture.height * scale)),
        );

  const offsetX = Math.round((canvasWidth - fitted.width) / 2);
  const offsetY = Math.round((canvasHeight - fitted.height) / 2);

  return extend
    ? extendPlane(fitted, canvasWidth, canvasHeight, offsetX, offsetY)
    : pasteOnWhite(fitted, canvasWidth, canvasHeight, offsetX, offsetY);
}
