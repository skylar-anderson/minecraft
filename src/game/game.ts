import { Clock, Vector3 } from "three";
import {
  DAY_CYCLE_SECONDS,
  DIRT_BREAK_SECONDS,
  FIXED_TIME_STEP,
  GRASS_BREAK_SECONDS,
  INITIAL_TIME_OF_DAY,
  MAX_FRAME_DELTA,
  PLACE_REPEAT_SECONDS,
  WORLD_SEED,
} from "./config";
import { GameAudio } from "./audio";
import { BlockTarget, getLookDirection, raycastBlocks } from "./interactions";
import { InputState, Player } from "./player";
import { WorldRenderer } from "./renderer";
import { BlockId, getPlayerChunkCoord, VoxelWorld } from "./world";

interface HudRefs {
  seed: HTMLElement | null;
  position: HTMLElement | null;
  chunk: HTMLElement | null;
  fps: HTMLElement | null;
  time: HTMLElement | null;
  held: HTMLElement | null;
}

interface GameOptions {
  canvas: HTMLCanvasElement;
  startButton: HTMLButtonElement;
  startScreen: HTMLDivElement;
  hud: HudRefs;
}

export class Game {
  private readonly audio = new GameAudio();
  private readonly world = new VoxelWorld(WORLD_SEED);
  private readonly renderer: WorldRenderer;
  private readonly player: Player;
  private readonly input: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
  };
  private readonly clock = new Clock();
  private readonly hud: HudRefs;
  private accumulator = 0;
  private animationFrameId = 0;
  private lastVisibleChunkX = Number.NaN;
  private lastVisibleChunkZ = Number.NaN;
  private frameCounter = 0;
  private fpsTimer = 0;
  private fpsValue = 0;
  private timeOfDay = INITIAL_TIME_OF_DAY;
  private readonly eyePosition = new Vector3();
  private readonly lookDirection = new Vector3();
  private currentTarget: BlockTarget | null = null;
  private selectedBlock = BlockId.Dirt;
  private mineHeld = false;
  private placeHeld = false;
  private placeRepeatTimer = 0;
  private placeSwingTimer = 0;
  private mineStrikeTimer = 0;
  private miningTargetKey: string | null = null;
  private miningProgressSeconds = 0;

  constructor(private readonly options: GameOptions) {
    this.renderer = new WorldRenderer(options.canvas);
    this.hud = options.hud;

    const spawnX = 0;
    const spawnZ = 0;
    const spawnY = this.world.getSurfaceHeight(spawnX, spawnZ) + 3;
    this.player = new Player(spawnX + 0.5, spawnY, spawnZ + 0.5);

    this.handleResize();
    this.attachEvents();
    this.refreshVisibleChunks();
    this.renderer.updateEnvironment(this.player.position, this.timeOfDay);
    this.updateTargetBlock();
    this.renderer.setMiningProgress(0);
    this.refreshHud();
    this.renderer.updateCamera(this.player.position, this.player.yaw, this.player.pitch);
    this.renderer.render();
  }

  start(): void {
    this.clock.start();
    this.loop();
  }

  stop(): void {
    cancelAnimationFrame(this.animationFrameId);
    this.audio.dispose();
    this.renderer.dispose();
  }

  private attachEvents(): void {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    window.addEventListener("mouseup", this.handleMouseUp);
    document.addEventListener("mousemove", this.handleMouseMove);
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
    this.options.startButton.addEventListener("click", this.handleStartClick);
    this.options.canvas.addEventListener("click", this.handleCanvasClick);
    this.options.canvas.addEventListener("mousedown", this.handleMouseDown);
    this.options.canvas.addEventListener("contextmenu", this.handleContextMenu);
  }

  private loop = (): void => {
    this.animationFrameId = requestAnimationFrame(this.loop);

    const frameDelta = Math.min(this.clock.getDelta(), MAX_FRAME_DELTA);
    this.accumulator += frameDelta;
    this.frameCounter += 1;
    this.fpsTimer += frameDelta;
    this.timeOfDay = (this.timeOfDay + frameDelta / DAY_CYCLE_SECONDS) % 1;

    while (this.accumulator >= FIXED_TIME_STEP) {
      this.player.update(FIXED_TIME_STEP, this.input, this.world);
      this.accumulator -= FIXED_TIME_STEP;
      this.refreshVisibleChunks();
    }

    if (this.fpsTimer >= 0.25) {
      this.fpsValue = Math.round(this.frameCounter / this.fpsTimer);
      this.frameCounter = 0;
      this.fpsTimer = 0;
    }

    this.renderer.updateEnvironment(this.player.position, this.timeOfDay);
    this.updateTargetBlock();
    this.advanceHeldInteractions(frameDelta);
    this.advanceViewmodel(frameDelta);
    this.renderer.updateCamera(this.player.position, this.player.yaw, this.player.pitch);
    this.refreshHud();
    this.renderer.render();
  };

  private refreshVisibleChunks(): void {
    const chunkX = getPlayerChunkCoord(this.player.position.x);
    const chunkZ = getPlayerChunkCoord(this.player.position.z);

    if (chunkX === this.lastVisibleChunkX && chunkZ === this.lastVisibleChunkZ) {
      return;
    }

    this.lastVisibleChunkX = chunkX;
    this.lastVisibleChunkZ = chunkZ;
    this.renderer.syncChunks(this.world, chunkX, chunkZ);
  }

  private refreshHud(): void {
    this.hud.seed?.replaceChildren(this.world.getSeedLabel());
    this.hud.position?.replaceChildren(
      `${this.player.position.x.toFixed(2)}, ${this.player.position.y.toFixed(2)}, ${this.player.position.z.toFixed(2)}`,
    );
    this.hud.chunk?.replaceChildren(
      `${getPlayerChunkCoord(this.player.position.x)}, ${getPlayerChunkCoord(this.player.position.z)}`,
    );
    this.hud.fps?.replaceChildren(String(this.fpsValue));
    this.hud.time?.replaceChildren(formatTimeOfDay(this.timeOfDay));
    this.hud.held?.replaceChildren(getBlockLabel(this.selectedBlock));
  }

  private handleResize = (): void => {
    this.renderer.resize(window.innerWidth, window.innerHeight);
  };

  private handleStartClick = (): void => {
    void this.audio.unlock();
    this.options.canvas.requestPointerLock();
  };

  private handleCanvasClick = (): void => {
    if (document.pointerLockElement !== this.options.canvas) {
      void this.audio.unlock();
      this.options.canvas.requestPointerLock();
    }
  };

  private handleMouseDown = (event: MouseEvent): void => {
    if (document.pointerLockElement !== this.options.canvas) {
      return;
    }

    event.preventDefault();
    void this.audio.unlock();

    if (event.button === 0) {
      if (!this.mineHeld) {
        this.mineHeld = true;
      }
    } else if (event.button === 2) {
      if (!this.placeHeld) {
        this.placeHeld = true;
        this.placeSelectedBlock();
        this.placeRepeatTimer = PLACE_REPEAT_SECONDS;
      }
    }
  };

  private handleMouseUp = (event: MouseEvent): void => {
    if (event.button === 0) {
      this.mineHeld = false;
      this.resetMiningProgress();
    } else if (event.button === 2) {
      this.placeHeld = false;
      this.placeRepeatTimer = 0;
      this.placeSwingTimer = 0;
    }
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.options.canvas;
    this.options.startScreen.classList.toggle("hidden", locked);

    if (!locked) {
      this.mineHeld = false;
      this.placeHeld = false;
      this.placeRepeatTimer = 0;
      this.placeSwingTimer = 0;
      this.resetMiningProgress();
    }
  };

  private handleMouseMove = (event: MouseEvent): void => {
    if (document.pointerLockElement !== this.options.canvas) {
      return;
    }

    this.player.applyLook(event.movementX, event.movementY);
  };

  private handleBlur = (): void => {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.jump = false;
    this.mineHeld = false;
    this.placeHeld = false;
    this.placeRepeatTimer = 0;
    this.placeSwingTimer = 0;
    this.resetMiningProgress();
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Space") {
      event.preventDefault();
    }

    this.setInputState(event.code, true);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.setInputState(event.code, false);
  };

  private setInputState(code: string, active: boolean): void {
    switch (code) {
      case "Digit1":
        if (active) {
          this.selectedBlock = BlockId.Dirt;
        }
        break;
      case "Digit2":
        if (active) {
          this.selectedBlock = BlockId.Grass;
        }
        break;
      case "KeyW":
      case "ArrowUp":
        this.input.forward = active;
        break;
      case "KeyS":
      case "ArrowDown":
        this.input.backward = active;
        break;
      case "KeyA":
      case "ArrowLeft":
        this.input.left = active;
        break;
      case "KeyD":
      case "ArrowRight":
        this.input.right = active;
        break;
      case "Space":
        this.input.jump = active;
        break;
      default:
        break;
    }
  }

  private mineTargetedBlock(): void {
    if (!this.currentTarget) {
      return;
    }

    const { block } = this.currentTarget;
    const affected = this.world.setBlockGlobal(block.x, block.y, block.z, BlockId.Air);

    if (affected.length === 0) {
      return;
    }

    this.renderer.rebuildChunks(this.world, affected);
    this.updateTargetBlock();
  }

  private placeSelectedBlock(): void {
    if (!this.currentTarget) {
      return;
    }

    const { adjacent } = this.currentTarget;

    if (this.player.intersectsBlock(adjacent.x, adjacent.y, adjacent.z)) {
      return;
    }

    if (this.world.sampleBlockGlobal(adjacent.x, adjacent.y, adjacent.z) !== BlockId.Air) {
      return;
    }

    const affected = this.world.setBlockGlobal(
      adjacent.x,
      adjacent.y,
      adjacent.z,
      this.selectedBlock,
    );

    if (affected.length === 0) {
      return;
    }

    this.renderer.rebuildChunks(this.world, affected);
    this.updateTargetBlock();
    this.placeSwingTimer = PLACE_REPEAT_SECONDS;
    this.audio.play("place", {
      volume: 0.45,
      playbackRate: this.selectedBlock === BlockId.Grass ? 1.02 : 0.97,
      playbackRateJitter: 0.03,
    });
  }

  private updateTargetBlock(): void {
    const eyePosition = this.player.getEyePosition(this.eyePosition);
    const lookDirection = getLookDirection(this.player.yaw, this.player.pitch, this.lookDirection);
    this.currentTarget = raycastBlocks(this.world, eyePosition, lookDirection, 8);
    this.renderer.setBlockTarget(this.currentTarget);

    if (!this.currentTarget) {
      this.resetMiningProgress();
    }
  }

  private advanceHeldInteractions(frameDelta: number): void {
    if (this.mineHeld) {
      this.advanceMining(frameDelta);
    } else if (this.miningProgressSeconds > 0 || this.miningTargetKey) {
      this.resetMiningProgress();
    }

    if (this.placeHeld) {
      this.placeRepeatTimer -= frameDelta;

      while (this.placeRepeatTimer <= 0) {
        this.placeSelectedBlock();
        this.placeRepeatTimer += PLACE_REPEAT_SECONDS;

        if (!this.placeHeld) {
          break;
        }
      }
    }

    if (this.placeSwingTimer > 0) {
      this.placeSwingTimer = Math.max(0, this.placeSwingTimer - frameDelta);
    }
  }

  private advanceMining(frameDelta: number): void {
    if (!this.currentTarget) {
      this.resetMiningProgress();
      return;
    }

    const targetKey = getTargetKey(this.currentTarget);

    if (this.miningTargetKey !== targetKey) {
      this.miningTargetKey = targetKey;
      this.miningProgressSeconds = 0;
      this.mineStrikeTimer = 0;
    }

    const breakSeconds = getHandBreakSeconds(this.currentTarget.blockId);
    const strikeInterval = breakSeconds / 3;
    this.mineStrikeTimer -= frameDelta;

    while (this.mineStrikeTimer <= 0) {
      this.audio.play("strike", {
        volume: 0.38,
        playbackRate: this.currentTarget.blockId === BlockId.Grass ? 1.03 : 0.98,
        playbackRateJitter: 0.035,
      });
      this.mineStrikeTimer += strikeInterval;
    }

    this.miningProgressSeconds += frameDelta;
    this.renderer.setMiningProgress(this.miningProgressSeconds / breakSeconds);

    if (this.miningProgressSeconds < breakSeconds) {
      return;
    }

    const minedBlockId = this.currentTarget.blockId;
    const { block } = this.currentTarget;
    const affected = this.world.setBlockGlobal(block.x, block.y, block.z, BlockId.Air);

    if (affected.length === 0) {
      this.resetMiningProgress();
      return;
    }

    this.renderer.rebuildChunks(this.world, affected);
    this.updateTargetBlock();
    this.audio.play("mined", {
      volume: 0.52,
      playbackRate: minedBlockId === BlockId.Grass ? 1.02 : 0.96,
      playbackRateJitter: 0.03,
    });
    this.resetMiningProgress();
  }

  private resetMiningProgress(): void {
    this.mineStrikeTimer = 0;
    this.miningTargetKey = null;
    this.miningProgressSeconds = 0;
    this.renderer.setMiningProgress(0);
  }

  private advanceViewmodel(frameDelta: number): void {
    this.renderer.updateViewmodel({
      deltaTime: frameDelta,
      horizontalSpeed: Math.hypot(this.player.velocity.x, this.player.velocity.z),
      miningProgress: this.getMiningAnimationProgress(),
      miningActive: this.mineHeld && this.currentTarget !== null && this.miningTargetKey !== null,
      placeProgress:
        this.placeSwingTimer > 0 ? 1 - this.placeSwingTimer / PLACE_REPEAT_SECONDS : 0,
    });
  }

  private getMiningAnimationProgress(): number {
    if (!this.currentTarget || !this.miningTargetKey) {
      return 0;
    }

    if (this.miningTargetKey !== getTargetKey(this.currentTarget)) {
      return 0;
    }

    const breakSeconds = getHandBreakSeconds(this.currentTarget.blockId);
    return Math.min(1, this.miningProgressSeconds / breakSeconds);
  }
}

function formatTimeOfDay(timeOfDay: number): string {
  const totalMinutes = Math.floor(timeOfDay * 24 * 60) % (24 * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

function getBlockLabel(block: BlockId): string {
  return block === BlockId.Grass ? "Grass" : "Dirt";
}

function getHandBreakSeconds(block: BlockId): number {
  return block === BlockId.Grass ? GRASS_BREAK_SECONDS : DIRT_BREAK_SECONDS;
}

function getTargetKey(target: BlockTarget): string {
  return `${target.block.x},${target.block.y},${target.block.z}`;
}
