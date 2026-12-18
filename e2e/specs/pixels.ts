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
