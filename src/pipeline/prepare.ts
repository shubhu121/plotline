import type { GrayImage } from '../engine/trace';
import type { Plane } from './plane';

export function planeToGray(plane: Plane): GrayImage {
  const { width, height, l, a } = plane;
  const size = width * height;

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < size; i++) {
    const value = a !== null && a[i] < 128 ? 255 : l[i];
    if (value < min) min = value;
    if (value > max) max = value;
  }

  min += 32;
  max -= 32;
  const gain = max > min ? 255 / (max - min) : 1;
  const offset = max > min ? min : 0;
  const gray = new Uint8Array(size);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let value = Math.round(l[i] * gain) - offset;
      value = value <= 0 ? 0 : value >= 255 ? 255 : value;
      if (a !== null && a[i] !== 255) {
        const k = a[i] / 255;
        value = Math.round(value * k + 255 * (1 - k));
      }
      gray[x * height + y] = value;
    }
  }

  return { width, height, gray };
}

export function grayToImageData(image: GrayImage): ImageData {
  const { width, height, gray } = image;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = gray[x * height + y];
      const at = (y * width + x) * 4;
      data[at] = value;
      data[at + 1] = value;
      data[at + 2] = value;
      data[at + 3] = 255;
    }
  }
  return new ImageData(data, width, height);
}
