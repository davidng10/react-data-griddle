/** Distance in CSS pixels from a recorded point to a pointer or touch position. */
export function distanceFrom(
  origin: { x: number; y: number },
  to: { clientX: number; clientY: number }
): number {
  return Math.hypot(to.clientX - origin.x, to.clientY - origin.y);
}
