export type Plane = {
  width: number;
  height: number;
  l: Float32Array;
  a: Float32Array | null;
};

export function createPlane(width: number, height: number, withAlpha: boolean): Plane {
  const size = width * height;
  return {
    width,
    height,
    l: new Float32Array(size),
    a: withAlpha ? new Float32Array(size) : null,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
