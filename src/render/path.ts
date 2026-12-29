export function tracePath(
  ctx: CanvasRenderingContext2D,
  segments: Int32Array,
  singleLine: boolean,
  from: number,
  to: number,
): CanvasRenderingContext2D {
  ctx.beginPath();
  if (singleLine) {
    ctx.moveTo(segments[from * 4], segments[from * 4 + 1]);
    for (let i = from; i < to; i++) ctx.lineTo(segments[i * 4 + 2], segments[i * 4 + 3]);
    return ctx;
  }
  for (let i = from; i < to; i++) {
    const at = i * 4;
    ctx.moveTo(segments[at], segments[at + 1]);
    ctx.lineTo(segments[at + 2], segments[at + 3]);
  }
  return ctx;
}
