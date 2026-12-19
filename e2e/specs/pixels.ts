import type { Page } from "@playwright/test";

/** Count pixels of exactly `rgb` inside `clip` (page coordinates). */
export async function countColor(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
  rgb: [number, number, number]
): Promise<number> {
  const png = await page.screenshot({ clip });
  return page.evaluate(
    async ({ data, rgb }) => {
      const image = new Image();
      image.src = data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (
          pixels[i] === rgb[0] &&
          pixels[i + 1] === rgb[1] &&
          pixels[i + 2] === rgb[2]
        )
          count++;
      return count;
    },
    { data: `data:image/png;base64,${png.toString("base64")}`, rgb }
  );
}

/**
 * The leftmost and topmost ink pixels inside `clip`, in page coordinates (CSS pixels at the
 * page's device scale). Ink is any pixel whose channels differ from `background` by more than
 * `threshold`. Returns null when the clip holds no ink.
 */
export async function inkBounds(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
  background: [number, number, number] = [255, 255, 255],
  threshold = 80
): Promise<{ left: number; top: number } | null> {
  const png = await page.screenshot({ clip });
  const scale = await page.evaluate(() => devicePixelRatio);
  const found = await page.evaluate(
    async ({ data, background, threshold }) => {
      const image = new Image();
      image.src = data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      let left = Infinity;
      let top = Infinity;
      for (let y = 0; y < image.height; y++)
        for (let x = 0; x < image.width; x++) {
          const i = (y * image.width + x) * 4;
          const diff = Math.max(
            Math.abs(pixels[i] - background[0]),
            Math.abs(pixels[i + 1] - background[1]),
            Math.abs(pixels[i + 2] - background[2])
          );
          if (diff > threshold) {
            left = Math.min(left, x);
            top = Math.min(top, y);
          }
        }
      return Number.isFinite(left) ? { left, top } : null;
    },
    {
      data: `data:image/png;base64,${png.toString("base64")}`,
      background,
      threshold,
    }
  );
  return (
    found && {
      left: clip.x + found.left / scale,
      top: clip.y + found.top / scale,
    }
  );
}
