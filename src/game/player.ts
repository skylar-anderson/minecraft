import { Vector3 } from "three";
import {
  AIR_ACCELERATION,
  GRAVITY,
  GROUND_ACCELERATION,
  JUMP_VELOCITY,
  MAX_PITCH,
  MOVE_SPEED,
  PLAYER_EYE_HEIGHT,
  PLAYER_HALF_WIDTH,
  PLAYER_HEIGHT,
} from "./config";
import { VoxelWorld } from "./world";

const COLLISION_EPSILON = 0.0001;

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
}

export class Player {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  yaw = 0;
  pitch = 0;
  grounded = false;

  constructor(spawnX: number, spawnY: number, spawnZ: number) {
    this.position.set(spawnX, spawnY, spawnZ);
  }

  applyLook(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX * 0.0022;
    this.pitch = clamp(this.pitch - deltaY * 0.0018, -MAX_PITCH, MAX_PITCH);
  }

  getEyePosition(target = new Vector3()): Vector3 {
    return target.set(
      this.position.x,
      this.position.y + PLAYER_EYE_HEIGHT,
      this.position.z,
    );
  }

  intersectsBlock(x: number, y: number, z: number): boolean {
    const playerMinX = this.position.x - PLAYER_HALF_WIDTH;
    const playerMaxX = this.position.x + PLAYER_HALF_WIDTH;
    const playerMinY = this.position.y;
    const playerMaxY = this.position.y + PLAYER_HEIGHT;
    const playerMinZ = this.position.z - PLAYER_HALF_WIDTH;
    const playerMaxZ = this.position.z + PLAYER_HALF_WIDTH;

    return (
      playerMinX < x + 1 &&
      playerMaxX > x &&
      playerMinY < y + 1 &&
      playerMaxY > y &&
      playerMinZ < z + 1 &&
      playerMaxZ > z
    );
  }

  update(deltaTime: number, input: InputState, world: VoxelWorld): void {
    const moveX = Number(input.right) - Number(input.left);
    const moveZ = Number(input.forward) - Number(input.backward);
    const length = Math.hypot(moveX, moveZ);

    let desiredX = 0;
    let desiredZ = 0;

    if (length > 0) {
      const normalizedX = moveX / length;
      const normalizedZ = moveZ / length;
      const sinYaw = Math.sin(this.yaw);
      const cosYaw = Math.cos(this.yaw);
      const forwardX = -sinYaw;
      const forwardZ = -cosYaw;
      const rightX = cosYaw;
      const rightZ = -sinYaw;

      desiredX = (rightX * normalizedX + forwardX * normalizedZ) * MOVE_SPEED;
      desiredZ = (rightZ * normalizedX + forwardZ * normalizedZ) * MOVE_SPEED;
    }

    const acceleration = this.grounded ? GROUND_ACCELERATION : AIR_ACCELERATION;
    this.velocity.x = moveToward(this.velocity.x, desiredX, acceleration * deltaTime);
    this.velocity.z = moveToward(this.velocity.z, desiredZ, acceleration * deltaTime);

    if (this.grounded && input.jump) {
      this.velocity.y = JUMP_VELOCITY;
      this.grounded = false;
    }

    this.velocity.y -= GRAVITY * deltaTime;

    this.moveAlongAxis("x", this.velocity.x * deltaTime, world);
    const verticalCollision = this.moveAlongAxis("y", this.velocity.y * deltaTime, world);
    this.grounded = verticalCollision && this.velocity.y <= 0;

    if (verticalCollision) {
      this.velocity.y = 0;
    }

    this.moveAlongAxis("z", this.velocity.z * deltaTime, world);
  }

  private moveAlongAxis(axis: "x" | "y" | "z", delta: number, world: VoxelWorld): boolean {
    if (delta === 0) {
      return false;
    }

    this.position[axis] += delta;

    const minX = this.position.x - PLAYER_HALF_WIDTH;
    const maxX = this.position.x + PLAYER_HALF_WIDTH;
    const minY = this.position.y;
    const maxY = this.position.y + PLAYER_HEIGHT;
    const minZ = this.position.z - PLAYER_HALF_WIDTH;
    const maxZ = this.position.z + PLAYER_HALF_WIDTH;

    const startX = Math.floor(minX);
    const endX = Math.floor(maxX - COLLISION_EPSILON);
    const startY = Math.floor(minY);
    const endY = Math.floor(maxY - COLLISION_EPSILON);
    const startZ = Math.floor(minZ);
    const endZ = Math.floor(maxZ - COLLISION_EPSILON);

    let collided = false;
    let resolved = this.position[axis];

    for (let x = startX; x <= endX; x += 1) {
      for (let y = startY; y <= endY; y += 1) {
        for (let z = startZ; z <= endZ; z += 1) {
          if (!world.isSolid(x, y, z)) {
            continue;
          }

          collided = true;

          if (axis === "x") {
            resolved =
              delta > 0
                ? Math.min(resolved, x - PLAYER_HALF_WIDTH - COLLISION_EPSILON)
                : Math.max(resolved, x + 1 + PLAYER_HALF_WIDTH + COLLISION_EPSILON);
          } else if (axis === "y") {
            resolved =
              delta > 0
                ? Math.min(resolved, y - PLAYER_HEIGHT - COLLISION_EPSILON)
                : Math.max(resolved, y + 1 + COLLISION_EPSILON);
          } else {
            resolved =
              delta > 0
                ? Math.min(resolved, z - PLAYER_HALF_WIDTH - COLLISION_EPSILON)
                : Math.max(resolved, z + 1 + PLAYER_HALF_WIDTH + COLLISION_EPSILON);
          }
        }
      }
    }

    if (collided) {
      this.position[axis] = resolved;

      if (axis === "x") {
        this.velocity.x = 0;
      } else if (axis === "z") {
        this.velocity.z = 0;
      }
    }

    return collided;
  }
}

function moveToward(current: number, target: number, maxDelta: number): number {
  if (current < target) {
    return Math.min(current + maxDelta, target);
  }

  if (current > target) {
    return Math.max(current - maxDelta, target);
  }

  return target;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
