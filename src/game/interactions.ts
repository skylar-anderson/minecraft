import { Vector3 } from "three";
import { BlockId, VoxelWorld } from "./world";

export interface VoxelCoord {
  x: number;
  y: number;
  z: number;
}

export interface BlockTarget {
  block: VoxelCoord;
  adjacent: VoxelCoord;
  normal: VoxelCoord;
  blockId: BlockId;
  distance: number;
}

export function getLookDirection(yaw: number, pitch: number, target = new Vector3()): Vector3 {
  const cosPitch = Math.cos(pitch);
  target.set(
    -Math.sin(yaw) * cosPitch,
    Math.sin(pitch),
    -Math.cos(yaw) * cosPitch,
  );
  return target.normalize();
}

export function raycastBlocks(
  world: VoxelWorld,
  origin: Readonly<Vector3>,
  direction: Readonly<Vector3>,
  maxDistance: number,
): BlockTarget | null {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = Math.sign(direction.x);
  const stepY = Math.sign(direction.y);
  const stepZ = Math.sign(direction.z);
  const deltaX = stepX === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / direction.x);
  const deltaY = stepY === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / direction.y);
  const deltaZ = stepZ === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / direction.z);
  let maxX = intBound(origin.x, direction.x);
  let maxY = intBound(origin.y, direction.y);
  let maxZ = intBound(origin.z, direction.z);
  let distance = 0;
  let normal: VoxelCoord = { x: 0, y: 0, z: 0 };

  while (distance <= maxDistance) {
    const blockId = world.sampleBlockGlobal(x, y, z);

    if (blockId !== BlockId.Air) {
      return {
        block: { x, y, z },
        adjacent: {
          x: x + normal.x,
          y: y + normal.y,
          z: z + normal.z,
        },
        normal,
        blockId,
        distance,
      };
    }

    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      distance = maxX;
      maxX += deltaX;
      normal = { x: -stepX, y: 0, z: 0 };
    } else if (maxY < maxZ) {
      y += stepY;
      distance = maxY;
      maxY += deltaY;
      normal = { x: 0, y: -stepY, z: 0 };
    } else {
      z += stepZ;
      distance = maxZ;
      maxZ += deltaZ;
      normal = { x: 0, y: 0, z: -stepZ };
    }
  }

  return null;
}

function intBound(source: number, direction: number): number {
  if (direction > 0) {
    return (1 - fractionalPart(source)) / direction;
  }

  if (direction < 0) {
    return fractionalPart(source) / -direction;
  }

  return Number.POSITIVE_INFINITY;
}

function fractionalPart(value: number): number {
  return value - Math.floor(value);
}

