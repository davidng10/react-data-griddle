/** Constrain `value` to `[min, max]`. `min` wins if the bounds cross. */
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
