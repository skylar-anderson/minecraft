import { BufferGeometry, Float32BufferAttribute } from "three";
import { CHUNK_SIZE, WORLD_HEIGHT } from "./config";
import { ATLAS_COLUMNS, ATLAS_ROWS, ATLAS_TILE_SIZE, TextureTile } from "./textures";

export const enum BlockId {
  Air = 0,
  Grass = 1,
  Dirt = 2,
}

export interface ChunkData {
  cx: number;
  cz: number;
  blocks: Uint8Array;
}

export interface ChunkCoord {
  cx: number;
  cz: number;
}

const FACE_DEFINITIONS = [
  {
    normal: [0, 1, 0],
    corners: [
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
  },
  {
    normal: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    normal: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    normal: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
  {
    normal: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    normal: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
] as const;

export class VoxelWorld {
  private readonly seedValue: number;
  private readonly chunkCache = new Map<string, ChunkData>();
  private readonly chunkOverrides = new Map<string, Map<number, BlockId>>();

  constructor(private readonly seedLabel: string) {
    this.seedValue = hashString(seedLabel);
  }

  getSeedLabel(): string {
    return this.seedLabel;
  }

  getChunk(cx: number, cz: number): ChunkData {
    const key = chunkKey(cx, cz);
    const existing = this.chunkCache.get(key);

    if (existing) {
      return existing;
    }

    const generated = this.generateChunk(cx, cz);
    this.chunkCache.set(key, generated);
    return generated;
  }

  sampleBlockGlobal(x: number, y: number, z: number): BlockId {
    if (y >= WORLD_HEIGHT) {
      return BlockId.Air;
    }

    if (y < 0) {
      return BlockId.Dirt;
    }

    const { cx, cz } = worldToChunk(x, z);
    const chunk = this.getChunk(cx, cz);
    const lx = wrapChunkCoord(x);
    const lz = wrapChunkCoord(z);

    return chunk.blocks[blockIndex(lx, y, lz)] as BlockId;
  }

  isSolid(x: number, y: number, z: number): boolean {
    return this.sampleBlockGlobal(x, y, z) !== BlockId.Air;
  }

  setBlockGlobal(x: number, y: number, z: number, block: BlockId): ChunkCoord[] {
    if (y < 0 || y >= WORLD_HEIGHT) {
      return [];
    }

    const { cx, cz } = worldToChunk(x, z);
    const chunk = this.getChunk(cx, cz);
    const lx = wrapChunkCoord(x);
    const lz = wrapChunkCoord(z);
    const index = blockIndex(lx, y, lz);
    const previous = chunk.blocks[index] as BlockId;

    if (previous === block) {
      return [];
    }

    chunk.blocks[index] = block;

    const key = chunkKey(cx, cz);
    const generated = this.sampleGeneratedBlockGlobal(x, y, z);
    const overrides = this.chunkOverrides.get(key) ?? new Map<number, BlockId>();

    if (block === generated) {
      overrides.delete(index);

      if (overrides.size === 0) {
        this.chunkOverrides.delete(key);
      } else {
        this.chunkOverrides.set(key, overrides);
      }
    } else {
      overrides.set(index, block);
      this.chunkOverrides.set(key, overrides);
    }

    return this.getAffectedChunkCoords(cx, cz, lx, lz);
  }

  getSurfaceHeight(x: number, z: number): number {
    return this.sampleTerrainHeight(x, z);
  }

  getVisibleChunkCoords(centerCx: number, centerCz: number, radius: number): ChunkCoord[] {
    const coords: ChunkCoord[] = [];

    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        coords.push({ cx: centerCx + dx, cz: centerCz + dz });
      }
    }

    coords.sort((left, right) => {
      const leftDistance = Math.abs(left.cx - centerCx) + Math.abs(left.cz - centerCz);
      const rightDistance = Math.abs(right.cx - centerCx) + Math.abs(right.cz - centerCz);
      return leftDistance - rightDistance;
    });

    return coords;
  }

  unloadFarChunks(centerCx: number, centerCz: number, keepRadius: number): void {
    for (const [key, chunk] of this.chunkCache) {
      if (
        Math.abs(chunk.cx - centerCx) > keepRadius ||
        Math.abs(chunk.cz - centerCz) > keepRadius
      ) {
        this.chunkCache.delete(key);
      }
    }
  }

  private generateChunk(cx: number, cz: number): ChunkData {
    const blocks = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);

    for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
      for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
        const worldX = cx * CHUNK_SIZE + lx;
        const worldZ = cz * CHUNK_SIZE + lz;
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          const index = blockIndex(lx, y, lz);
          blocks[index] = this.sampleGeneratedBlockGlobal(worldX, y, worldZ);
        }
      }
    }

    const overrides = this.chunkOverrides.get(chunkKey(cx, cz));

    if (overrides) {
      for (const [index, block] of overrides) {
        blocks[index] = block;
      }
    }

    return { cx, cz, blocks };
  }

  private sampleGeneratedBlockGlobal(x: number, y: number, z: number): BlockId {
    if (y >= WORLD_HEIGHT) {
      return BlockId.Air;
    }

    if (y < 0) {
      return BlockId.Dirt;
    }

    const surfaceHeight = this.sampleTerrainHeight(x, z);

    if (y > surfaceHeight) {
      return BlockId.Air;
    }

    return y === surfaceHeight ? BlockId.Grass : BlockId.Dirt;
  }

  private sampleTerrainHeight(x: number, z: number): number {
    const broad = fbm(x * 0.03, z * 0.03, this.seedValue, 4, 0.5, 2);
    const detail = fbm(x * 0.08, z * 0.08, this.seedValue ^ 0x9e3779b9, 3, 0.45, 2.2);
    const height = Math.floor(18 + broad * 14 + detail * 3);
    return clamp(height, 6, WORLD_HEIGHT - 4);
  }

  private getAffectedChunkCoords(cx: number, cz: number, lx: number, lz: number): ChunkCoord[] {
    const affected = new Map<string, ChunkCoord>();
    const addChunk = (chunkX: number, chunkZ: number): void => {
      affected.set(chunkKey(chunkX, chunkZ), { cx: chunkX, cz: chunkZ });
    };

    addChunk(cx, cz);

    if (lx === 0) {
      addChunk(cx - 1, cz);
    }

    if (lx === CHUNK_SIZE - 1) {
      addChunk(cx + 1, cz);
    }

    if (lz === 0) {
      addChunk(cx, cz - 1);
    }

    if (lz === CHUNK_SIZE - 1) {
      addChunk(cx, cz + 1);
    }

    return [...affected.values()];
  }
}

export function buildChunkGeometry(world: VoxelWorld, chunk: ChunkData): BufferGeometry | null {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
    for (let y = 0; y < WORLD_HEIGHT; y += 1) {
      for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
        const block = chunk.blocks[blockIndex(lx, y, lz)] as BlockId;

        if (block === BlockId.Air) {
          continue;
        }

        const worldX = chunk.cx * CHUNK_SIZE + lx;
        const worldZ = chunk.cz * CHUNK_SIZE + lz;

        for (const face of FACE_DEFINITIONS) {
          const [nx, ny, nz] = face.normal;
          const neighbor = world.sampleBlockGlobal(worldX + nx, y + ny, worldZ + nz);

          if (neighbor !== BlockId.Air) {
            continue;
          }

          const tile = getFaceTile(block, face.normal);
          const [a, bCorner, c, d] = face.corners;
          const faceVertices = [a, bCorner, c, a, c, d];

          for (const [ox, oy, oz] of faceVertices) {
            positions.push(lx + ox, y + oy, lz + oz);
            normals.push(nx, ny, nz);
            const [u, v] = getAtlasUv(tile, face.normal, [ox, oy, oz]);
            uvs.push(u, v);
          }
        }
      }
    }
  }

  if (positions.length === 0) {
    return null;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

function getFaceTile(
  block: BlockId,
  normal: readonly [number, number, number],
): TextureTile {
  if (block === BlockId.Dirt) {
    return TextureTile.Dirt;
  }

  if (normal[1] > 0) {
    return TextureTile.GrassTop;
  }

  if (normal[1] < 0) {
    return TextureTile.Dirt;
  }

  return TextureTile.GrassSide;
}

function getAtlasUv(
  tile: TextureTile,
  normal: readonly [number, number, number],
  corner: readonly [number, number, number],
): [number, number] {
  const tileX = tile % ATLAS_COLUMNS;
  const tileY = Math.floor(tile / ATLAS_COLUMNS);
  const [localU, localV] = getLocalFaceUv(normal, corner);
  const insetU = 0.5 / (ATLAS_COLUMNS * ATLAS_TILE_SIZE);
  const insetV = 0.5 / (ATLAS_ROWS * ATLAS_TILE_SIZE);
  const minU = tileX / ATLAS_COLUMNS + insetU;
  const maxU = (tileX + 1) / ATLAS_COLUMNS - insetU;
  const minV = tileY / ATLAS_ROWS + insetV;
  const maxV = (tileY + 1) / ATLAS_ROWS - insetV;

  return [lerp(minU, maxU, localU), lerp(minV, maxV, localV)];
}

function getLocalFaceUv(
  normal: readonly [number, number, number],
  corner: readonly [number, number, number],
): [number, number] {
  const [nx, ny, nz] = normal;
  const [ox, oy, oz] = corner;

  if (ny !== 0) {
    return [ox, oz];
  }

  if (nz !== 0) {
    return [nz > 0 ? ox : 1 - ox, oy];
  }

  return [nx > 0 ? 1 - oz : oz, oy];
}

function hashString(value: string): number {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function randomFromGrid(x: number, z: number, seed: number): number {
  let hash = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 2147483647);
  hash = (hash ^ (hash >>> 13)) >>> 0;
  hash = Math.imul(hash, 1274126177) >>> 0;
  return (hash ^ (hash >>> 16)) / 4294967295;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const tx = smoothstep(x - x0);
  const tz = smoothstep(z - z0);

  const a = randomFromGrid(x0, z0, seed);
  const b = randomFromGrid(x1, z0, seed);
  const c = randomFromGrid(x0, z1, seed);
  const d = randomFromGrid(x1, z1, seed);

  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz) * 2 - 1;
}

function fbm(
  x: number,
  z: number,
  seed: number,
  octaves: number,
  persistence: number,
  lacunarity: number,
): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let weight = 0;

  for (let octave = 0; octave < octaves; octave += 1) {
    sum += valueNoise2D(x * frequency, z * frequency, seed + octave * 1299721) * amplitude;
    weight += amplitude;
    amplitude *= persistence;
    frequency *= lacunarity;
  }

  return sum / weight;
}

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function blockIndex(x: number, y: number, z: number): number {
  return y * CHUNK_SIZE * CHUNK_SIZE + z * CHUNK_SIZE + x;
}

function worldToChunk(x: number, z: number): ChunkCoord {
  return {
    cx: Math.floor(x / CHUNK_SIZE),
    cz: Math.floor(z / CHUNK_SIZE),
  };
}

export function getPlayerChunkCoord(value: number): number {
  return Math.floor(value / CHUNK_SIZE);
}

function wrapChunkCoord(value: number): number {
  return ((value % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
