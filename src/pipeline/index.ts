import { framePlane } from './frame';
import { applyVignette } from './vignette';
import type { Plane } from './plane';

export type SourceSettings = {
  aspectRatio: string;
  padding: number;
  extend: boolean;
  vignette: boolean;
  vignetteDistance: number;
  vignetteHardness: number;
  vignetteSquare: boolean;
};

export function parseAspectRatio(value: string): number | null {
  const [w, h] = value.split(':').map(Number);
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? w / h : null;
}

export function preparePlane(source: Plane, settings: SourceSettings): Plane {
  const framed = (input: Plane) =>
    framePlane(input, parseAspectRatio(settings.aspectRatio), settings.padding, settings.extend);
  const vignetted = (input: Plane) =>
    settings.vignette
      ? applyVignette(input, settings.vignetteDistance, settings.vignetteHardness, settings.vignetteSquare)
      : input;

  return settings.extend ? vignetted(framed(source)) : framed(vignetted(source));
}

export { decodeImage, DRAW_SIZE } from './decode';
export type { DecodedImage } from './decode';
export { grayToImageData, planeToGray } from './prepare';
export type { Plane } from './plane';
