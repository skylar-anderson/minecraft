import { CanvasTexture, NearestFilter, SRGBColorSpace, Texture } from "three";

export const ATLAS_TILE_SIZE = 16;
export const ATLAS_COLUMNS = 3;
export const ATLAS_ROWS = 1;

export const enum TextureTile {
  Dirt = 0,
  GrassSide = 1,
  GrassTop = 2,
}

export function createBlockTextureAtlas(): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_TILE_SIZE * ATLAS_COLUMNS;
  canvas.height = ATLAS_TILE_SIZE * ATLAS_ROWS;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("2D canvas context unavailable for block atlas generation");
  }

  context.imageSmoothingEnabled = false;

  drawDirtTile(context, 0, 0);
  drawGrassSideTile(context, ATLAS_TILE_SIZE, 0);
  drawGrassTopTile(context, ATLAS_TILE_SIZE * 2, 0);

  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

export function createHandTexture(): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("2D canvas context unavailable for hand texture generation");
  }

  context.imageSmoothingEnabled = false;

  const skinPalette = ["#efc3a4", "#e3b28e", "#d79d77", "#c78c68"];

  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const shade = skinPalette[pixelNoise(x, y, 211) % skinPalette.length];
      setPixel(context, x, y, shade);
    }
  }

  for (let x = 0; x < 16; x += 1) {
    setPixel(context, x, 0, "#f6cfb6");
    setPixel(context, x, 15, "#8d5f49");
  }

  for (let y = 10; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const cuff =
        (x + y) % 3 === 0
          ? "#4a7ca6"
          : (x + y) % 2 === 0
            ? "#3c6a92"
            : "#2f587b";
      setPixel(context, x, y, cuff);
    }
  }

  for (let y = 4; y < 8; y += 1) {
    setPixel(context, 2, y, "#ffd8c2");
    setPixel(context, 13, y, "#b97a57");
  }

  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

function drawDirtTile(
  context: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
): void {
  const palette = ["#7f5730", "#6c4827", "#8d6339", "#5b3d20"];

  for (let y = 0; y < ATLAS_TILE_SIZE; y += 1) {
    for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
      const color = palette[pixelNoise(x, y, 19) % palette.length];
      setPixel(context, offsetX + x, offsetY + y, color);
    }
  }

  for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
    setPixel(context, offsetX + x, offsetY, "#9a6f41");
    setPixel(context, offsetX + x, offsetY + ATLAS_TILE_SIZE - 1, "#4b3119");
  }
}

function drawGrassSideTile(
  context: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
): void {
  const dirtPalette = ["#7a522d", "#6c4827", "#8a6137", "#5d3c1f"];
  const grassPalette = ["#5faa3b", "#6db649", "#4e982f", "#77c352"];

  for (let y = 0; y < ATLAS_TILE_SIZE; y += 1) {
    for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
      if (y < 4) {
        const color = grassPalette[pixelNoise(x, y, 53) % grassPalette.length];
        setPixel(context, offsetX + x, offsetY + y, color);
      } else {
        const color = dirtPalette[pixelNoise(x, y, 71) % dirtPalette.length];
        setPixel(context, offsetX + x, offsetY + y, color);
      }
    }
  }

  for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
    const bladeDepth = 4 + (pixelNoise(x, 0, 97) % 3);

    for (let y = 3; y < bladeDepth; y += 1) {
      setPixel(context, offsetX + x, offsetY + y, grassPalette[pixelNoise(x, y, 101) % 2]);
    }
  }

  for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
    setPixel(context, offsetX + x, offsetY, "#83ce59");
    setPixel(context, offsetX + x, offsetY + ATLAS_TILE_SIZE - 1, "#4b3119");
  }
}

function drawGrassTopTile(
  context: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
): void {
  const palette = ["#5aa63a", "#69b945", "#7dcc54", "#4a962d", "#89d763"];

  for (let y = 0; y < ATLAS_TILE_SIZE; y += 1) {
    for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
      const noise = pixelNoise(x, y, 131);
      const color = palette[noise % palette.length];
      setPixel(context, offsetX + x, offsetY + y, color);
    }
  }

  for (let x = 0; x < ATLAS_TILE_SIZE; x += 1) {
    setPixel(context, offsetX + x, offsetY, "#95e16d");
    setPixel(context, offsetX + x, offsetY + ATLAS_TILE_SIZE - 1, "#4b962d");
  }

  for (let y = 0; y < ATLAS_TILE_SIZE; y += 1) {
    setPixel(context, offsetX, offsetY + y, "#4f942f");
    setPixel(context, offsetX + ATLAS_TILE_SIZE - 1, offsetY + y, "#72c44c");
  }
}

function setPixel(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  context.fillStyle = color;
  context.fillRect(x, y, 1, 1);
}

function pixelNoise(x: number, y: number, seed: number): number {
  let value = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed, 2147483647);
  value = (value ^ (value >>> 13)) >>> 0;
  value = Math.imul(value, 1274126177) >>> 0;
  return value ^ (value >>> 16);
}
