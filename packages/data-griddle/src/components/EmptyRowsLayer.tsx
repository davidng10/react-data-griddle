import { memo } from "react";

const BAR_FILL = 0.5; // bar height as a fraction of the row (the rest is top/bottom padding)
const BAR_INSET_X = 6; // left/right padding (px) at the row's horizontal ends
const BAR_RADIUS = 4; // corner radius (px) of each row's skeleton bar
const CAP_W = BAR_RADIUS; // width of the rounded end-cap tiles (just enough to hold one corner)
const MID_W = 8; // width of the repeating middle-fill tile

// Build a one-row-tall alpha mask tile from inner <rect> markup. Tiles repeat at their natural
// size and are never scaled with `mask-size`, so the corners stay crisp and there is no large tile
// to rasterize. The SVG's width clips the rect to the slice this tile contributes.
function tile(width: number, rowHeight: number, rect: string): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${rowHeight}'>` +
    rect +
    `</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const EmptyRowsLayer = memo(function EmptyRowsLayer({
  rowHeight,
}: {
  rowHeight: number;
}) {
  const h = Math.round(rowHeight * BAR_FILL);
  const y = Math.round((rowHeight - h) / 2);
  const r = BAR_RADIUS;

  // Left cap: a rounded rect wider than the tile, so only its left corners fall inside. The cut
  // right edge is the full bar height and meets the middle fill with no seam.
  const leftCap = tile(
    CAP_W,
    rowHeight,
    `<rect x='0' y='${y}' width='${CAP_W + r}' height='${h}' rx='${r}' ry='${r}' fill='white'/>`
  );
  // Right cap: the mirror image, shifted left so only its right corners fall inside.
  const rightCap = tile(
    CAP_W,
    rowHeight,
    `<rect x='${-r}' y='${y}' width='${CAP_W + r}' height='${h}' rx='${r}' ry='${r}' fill='white'/>`
  );
  // Middle fill: a square-cornered bar that tiles across the inset content box (the cap zones are
  // padding, so this never reaches the corners the caps round away).
  const mid = tile(
    MID_W,
    rowHeight,
    `<rect x='0' y='${y}' width='${MID_W}' height='${h}' fill='white'/>`
  );

  return (
    <div className="dgr-skeleton" aria-hidden>
      <div
        className="dgr-skeleton-bars"
        style={{
          left: BAR_INSET_X,
          right: BAR_INSET_X,
          padding: `0 ${CAP_W}px`, // reserves the cap zones; the middle fill is clipped to inside this
          maskImage: `${leftCap}, ${rightCap}, ${mid}`,
          maskSize: `${CAP_W}px ${rowHeight}px, ${CAP_W}px ${rowHeight}px, ${MID_W}px ${rowHeight}px`,
        }}
      />
    </div>
  );
});
