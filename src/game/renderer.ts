import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Fog,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  MeshBasicMaterial,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { CHUNK_SIZE, MOVE_SPEED, PLAYER_EYE_HEIGHT, RENDER_DISTANCE } from "./config";
import { BlockTarget } from "./interactions";
import { createBlockTextureAtlas, createHandTexture } from "./textures";
import { buildChunkGeometry, ChunkCoord, VoxelWorld } from "./world";

interface ViewmodelState {
  deltaTime: number;
  horizontalSpeed: number;
  miningProgress: number;
  miningActive: boolean;
  placeProgress: number;
}

export class WorldRenderer {
  readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly chunks = new Group();
  private readonly chunkMeshes = new Map<string, Mesh>();
  private activeCenterCx = 0;
  private activeCenterCz = 0;
  private readonly chunkTexture = createBlockTextureAtlas();
  private readonly handTexture = createHandTexture();
  private readonly chunkMaterial = new MeshLambertMaterial({
    map: this.chunkTexture,
    flatShading: true,
  });
  private readonly handMaterial = new MeshBasicMaterial({
    map: this.handTexture,
    fog: false,
  });
  private readonly skyColor = new Color("#8bc5ff");
  private readonly fogColor = new Color("#8bc5ff");
  private readonly skyFog = new Fog(this.fogColor, 40, 135);
  private readonly daySkyColor = new Color("#8bc5ff");
  private readonly sunsetSkyColor = new Color("#f1b069");
  private readonly nightSkyColor = new Color("#09111d");
  private readonly dayFogColor = new Color("#8bbcff");
  private readonly sunsetFogColor = new Color("#d98b56");
  private readonly nightFogColor = new Color("#0c1320");
  private readonly dayGroundColor = new Color("#6d5134");
  private readonly nightGroundColor = new Color("#141923");
  private readonly daySunColor = new Color("#fff3ba");
  private readonly sunsetSunColor = new Color("#ffb05f");
  private readonly hemisphereLight = new HemisphereLight("#d8f0ff", "#6d5134", 1.6);
  private readonly sunlight = new DirectionalLight("#fff4d1", 1.65);
  private readonly sunTarget = new Object3D();
  private readonly sunGeometry = new SphereGeometry(9, 24, 24);
  private readonly sunMaterial = new MeshBasicMaterial({
    color: "#ffe08a",
    fog: false,
  });
  private readonly sunMesh = new Mesh(this.sunGeometry, this.sunMaterial);
  private readonly sunHaloGeometry = new SphereGeometry(18, 24, 24);
  private readonly sunHaloMaterial = new MeshBasicMaterial({
    color: "#ffd468",
    fog: false,
    transparent: true,
    opacity: 0.34,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly sunHaloMesh = new Mesh(this.sunHaloGeometry, this.sunHaloMaterial);
  private readonly targetGeometry = new EdgesGeometry(new BoxGeometry(1.01, 1.01, 1.01));
  private readonly targetMaterial = new LineBasicMaterial({
    color: "#fff4bf",
    transparent: true,
    opacity: 0.95,
  });
  private readonly targetOutline = new LineSegments(this.targetGeometry, this.targetMaterial);
  private readonly handPivot = new Group();
  private readonly handMesh = new Mesh(new BoxGeometry(0.24, 0.34, 0.2), this.handMaterial);
  private readonly handShadowMaterial = new MeshBasicMaterial({
    color: "#9d6f54",
    transparent: true,
    opacity: 0.45,
    fog: false,
  });
  private readonly handShadowMesh = new Mesh(
    new BoxGeometry(0.16, 0.16, 0.16),
    this.handShadowMaterial,
  );
  private handBobTime = 0;
  private handMiningBlend = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      antialias: true,
      canvas,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(new Color("#8bc5ff"));

    this.camera = new PerspectiveCamera(75, 1, 0.1, 1000);
    this.camera.rotation.order = "YXZ";

    this.scene = new Scene();
    this.scene.background = this.skyColor;
    this.scene.fog = this.skyFog;
    this.scene.add(this.camera);

    this.sunlight.target = this.sunTarget;
    this.scene.add(this.hemisphereLight);
    this.scene.add(this.sunTarget);
    this.scene.add(this.sunlight);

    this.sunMaterial.depthWrite = false;
    this.sunMaterial.depthTest = false;
    this.sunHaloMaterial.depthTest = false;
    this.sunMesh.renderOrder = 1;
    this.sunHaloMesh.renderOrder = 0;
    this.scene.add(this.sunHaloMesh);
    this.scene.add(this.sunMesh);

    this.targetMaterial.depthWrite = false;
    this.targetOutline.visible = false;
    this.targetOutline.renderOrder = 2;
    this.scene.add(this.targetOutline);

    this.handMaterial.depthTest = false;
    this.handMaterial.depthWrite = false;
    this.handShadowMaterial.depthTest = false;
    this.handShadowMaterial.depthWrite = false;
    this.handMesh.renderOrder = 20;
    this.handShadowMesh.renderOrder = 19;
    this.handMesh.position.set(0.08, -0.08, 0);
    this.handShadowMesh.position.set(0.1, -0.04, 0.07);
    this.handPivot.position.set(0.43, -0.36, -0.68);
    this.handPivot.rotation.set(-0.72, 0.78, 0.18);
    this.handPivot.add(this.handShadowMesh);
    this.handPivot.add(this.handMesh);
    this.camera.add(this.handPivot);

    this.scene.add(this.chunks);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  updateCamera(playerPosition: Vector3, yaw: number, pitch: number): void {
    this.camera.position.set(
      playerPosition.x,
      playerPosition.y + PLAYER_EYE_HEIGHT,
      playerPosition.z,
    );
    this.camera.rotation.y = yaw;
    this.camera.rotation.x = pitch;
  }

  updateEnvironment(anchorPosition: Vector3, timeOfDay: number): void {
    const sunAngle = timeOfDay * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(sunAngle);
    const daylight = smoothstep(-0.18, 0.16, sunHeight);
    const directLight = smoothstep(-0.08, 0.22, sunHeight);
    const duskGlow = (1 - clamp01(Math.abs(sunHeight) / 0.34)) * (1 - daylight * 0.35);
    const overhead = smoothstep(0.12, 0.85, sunHeight);
    const orbitRadius = 220;
    const azimuth = -0.38 * Math.PI;
    const horizontalOffset = Math.cos(sunAngle) * orbitRadius;
    const verticalOffset = 78 + Math.sin(sunAngle) * orbitRadius;
    const orbitX = Math.cos(azimuth) * horizontalOffset;
    const orbitZ = Math.sin(azimuth) * horizontalOffset;

    this.skyColor.copy(this.nightSkyColor).lerp(this.daySkyColor, daylight);
    this.skyColor.lerp(this.sunsetSkyColor, duskGlow * 0.55);

    this.fogColor.copy(this.nightFogColor).lerp(this.dayFogColor, daylight);
    this.fogColor.lerp(this.sunsetFogColor, duskGlow * 0.42);

    this.skyFog.color.copy(this.fogColor);
    this.skyFog.near = lerp(20, 40, daylight);
    this.skyFog.far = lerp(72, 135, daylight);
    this.renderer.setClearColor(this.skyColor);

    this.hemisphereLight.intensity = lerp(0.18, 1.7, daylight);
    this.hemisphereLight.color.copy(this.nightSkyColor).lerp(this.daySkyColor, daylight);
    this.hemisphereLight.color.lerp(this.sunsetSkyColor, duskGlow * 0.25);
    this.hemisphereLight.groundColor
      .copy(this.nightGroundColor)
      .lerp(this.dayGroundColor, daylight);

    this.sunlight.intensity = lerp(0.02, 1.85, directLight);
    this.sunlight.color.copy(this.sunsetSunColor).lerp(this.daySunColor, overhead);
    this.sunlight.position.set(
      anchorPosition.x + orbitX,
      anchorPosition.y + verticalOffset,
      anchorPosition.z + orbitZ,
    );

    this.sunTarget.position.set(anchorPosition.x, anchorPosition.y + 12, anchorPosition.z);
    this.sunTarget.updateMatrixWorld();

    this.sunMaterial.color.copy(this.sunsetSunColor).lerp(this.daySunColor, overhead);
    this.sunHaloMaterial.color.copy(this.sunsetSunColor).lerp(this.daySunColor, overhead);
    this.sunHaloMaterial.opacity = lerp(0.18, 0.42, directLight) + duskGlow * 0.08;
    this.sunMesh.position.copy(this.sunlight.position);
    this.sunHaloMesh.position.copy(this.sunlight.position);

    const sunVisible = sunHeight > -0.14;
    this.sunMesh.visible = sunVisible;
    this.sunHaloMesh.visible = sunVisible;
  }

  setBlockTarget(target: BlockTarget | null): void {
    if (!target) {
      this.targetOutline.visible = false;
      return;
    }

    this.targetOutline.visible = true;
    this.targetOutline.position.set(
      target.block.x + 0.5,
      target.block.y + 0.5,
      target.block.z + 0.5,
    );
  }

  setMiningProgress(progress: number): void {
    const clamped = clamp01(progress);
    this.targetMaterial.opacity = lerp(0.45, 1, clamped);
    this.targetMaterial.color.setRGB(
      lerp(1, 1, clamped),
      lerp(0.956, 0.72, clamped),
      lerp(0.749, 0.3, clamped),
    );
  }

  updateViewmodel(state: ViewmodelState): void {
    const moveFactor = MathUtils.clamp(state.horizontalSpeed / MOVE_SPEED, 0, 1);
    this.handBobTime += state.deltaTime * MathUtils.lerp(1.5, 9.5, moveFactor);
    this.handMiningBlend = MathUtils.damp(
      this.handMiningBlend,
      state.miningActive ? 1 : 0,
      10,
      state.deltaTime,
    );

    const idleTime = this.handBobTime * 0.55;
    const idleOffsetX = Math.sin(idleTime) * 0.008;
    const idleOffsetY = Math.cos(idleTime * 1.3) * 0.006;
    const walkOffsetX = Math.sin(this.handBobTime * 0.95) * 0.022 * moveFactor;
    const walkOffsetY = Math.abs(Math.sin(this.handBobTime * 1.9)) * 0.028 * moveFactor;
    const walkRoll = Math.sin(this.handBobTime * 0.95) * 0.085 * moveFactor;
    const mineSwing = state.miningActive
      ? Math.abs(Math.sin(state.miningProgress * Math.PI * 3))
      : 0;
    const placeSwing = state.placeProgress > 0 ? Math.sin(state.placeProgress * Math.PI) : 0;
    const actionSwing = Math.max(mineSwing, placeSwing * 0.85);
    const miningCenterPull = this.handMiningBlend;

    this.handPivot.position.set(
      0.43 +
        idleOffsetX +
        walkOffsetX -
        actionSwing * 0.075 -
        miningCenterPull * 0.12,
      -0.36 +
        idleOffsetY -
        walkOffsetY -
        actionSwing * 0.1 +
        miningCenterPull * 0.045,
      -0.68 + actionSwing * 0.06 + miningCenterPull * 0.14,
    );

    this.handPivot.rotation.set(
      -0.72 - walkOffsetY * 0.4 - actionSwing * 1.08 + miningCenterPull * 0.12,
      0.78 - walkOffsetX * 0.8 - actionSwing * 0.26 - miningCenterPull * 0.18,
      0.18 + walkRoll + actionSwing * 0.34 - miningCenterPull * 0.2,
    );
  }

  syncChunks(world: VoxelWorld, centerCx: number, centerCz: number): void {
    this.activeCenterCx = centerCx;
    this.activeCenterCz = centerCz;
    const visible = new Set<string>();

    for (const { cx, cz } of world.getVisibleChunkCoords(centerCx, centerCz, RENDER_DISTANCE)) {
      const key = `${cx},${cz}`;
      visible.add(key);

      if (!this.chunkMeshes.has(key)) {
        this.upsertChunkMesh(world, cx, cz);
      }
    }

    for (const [key, mesh] of this.chunkMeshes) {
      if (visible.has(key)) {
        continue;
      }

      mesh.geometry.dispose();
      this.chunks.remove(mesh);
      this.chunkMeshes.delete(key);
    }

    world.unloadFarChunks(centerCx, centerCz, RENDER_DISTANCE + 1);
  }

  rebuildChunks(world: VoxelWorld, chunks: readonly ChunkCoord[]): void {
    for (const { cx, cz } of chunks) {
      if (!this.isChunkVisible(cx, cz) && !this.chunkMeshes.has(`${cx},${cz}`)) {
        continue;
      }

      this.upsertChunkMesh(world, cx, cz);
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const mesh of this.chunkMeshes.values()) {
      mesh.geometry.dispose();
    }

    this.sunGeometry.dispose();
    this.sunHaloGeometry.dispose();
    this.targetGeometry.dispose();
    this.handMesh.geometry.dispose();
    this.handShadowMesh.geometry.dispose();
    this.sunMaterial.dispose();
    this.sunHaloMaterial.dispose();
    this.targetMaterial.dispose();
    this.handTexture.dispose();
    this.chunkTexture.dispose();
    this.chunkMaterial.dispose();
    this.handMaterial.dispose();
    this.handShadowMaterial.dispose();
    this.renderer.dispose();
  }

  private upsertChunkMesh(world: VoxelWorld, cx: number, cz: number): void {
    const key = `${cx},${cz}`;
    const existing = this.chunkMeshes.get(key);

    if (!this.isChunkVisible(cx, cz)) {
      if (existing) {
        existing.geometry.dispose();
        this.chunks.remove(existing);
        this.chunkMeshes.delete(key);
      }

      return;
    }

    const chunk = world.getChunk(cx, cz);
    const geometry = buildChunkGeometry(world, chunk);

    if (!geometry) {
      if (existing) {
        existing.geometry.dispose();
        this.chunks.remove(existing);
        this.chunkMeshes.delete(key);
      }

      return;
    }

    if (existing) {
      existing.geometry.dispose();
      existing.geometry = geometry;
      existing.position.set(chunk.cx * CHUNK_SIZE, 0, chunk.cz * CHUNK_SIZE);
      return;
    }

    const mesh = new Mesh(geometry, this.chunkMaterial);
    mesh.position.set(chunk.cx * CHUNK_SIZE, 0, chunk.cz * CHUNK_SIZE);
    this.chunks.add(mesh);
    this.chunkMeshes.set(key, mesh);
  }

  private isChunkVisible(cx: number, cz: number): boolean {
    return (
      Math.abs(cx - this.activeCenterCx) <= RENDER_DISTANCE &&
      Math.abs(cz - this.activeCenterCz) <= RENDER_DISTANCE
    );
  }
}

function lerp(min: number, max: number, value: number): number {
  return min + (max - min) * value;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) {
    return value < edge0 ? 0 : 1;
  }

  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}
