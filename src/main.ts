import "./style.css";
import { Game } from "./game/game";

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App root not found");
}

app.innerHTML = `
  <div class="game-shell">
    <canvas id="game-canvas"></canvas>
    <div class="vignette"></div>
    <div id="crosshair" aria-hidden="true"></div>
    <div id="hud" class="hud">
      <div class="hud-chip">
        <span class="hud-label">Seed</span>
        <span id="hud-seed" class="hud-value"></span>
      </div>
      <div class="hud-chip">
        <span class="hud-label">Position</span>
        <span id="hud-position" class="hud-value"></span>
      </div>
      <div class="hud-chip">
        <span class="hud-label">Chunk</span>
        <span id="hud-chunk" class="hud-value"></span>
      </div>
      <div class="hud-chip">
        <span class="hud-label">FPS</span>
        <span id="hud-fps" class="hud-value"></span>
      </div>
      <div class="hud-chip">
        <span class="hud-label">Time</span>
        <span id="hud-time" class="hud-value"></span>
      </div>
      <div class="hud-chip">
        <span class="hud-label">Held</span>
        <span id="hud-held" class="hud-value"></span>
      </div>
    </div>
    <div id="start-screen" class="start-screen">
      <div class="start-card">
        <p class="eyebrow">Single-Player Prototype</p>
        <h1>Minecraft With Animals</h1>
        <p>
          Procedural hills, two voxel block types, and first-person movement.
          Desktop keyboard and mouse controls only for this milestone.
        </p>
        <button id="start-button" class="start-button">Click To Enter World</button>
        <p class="control-copy">
          Move with WASD. Jump with Space. Mine with left click or hold. Place with right click
          or hold. Press 1 for dirt and 2 for grass.
        </p>
      </div>
    </div>
    <div id="mobile-note" class="mobile-note">
      This prototype loads on mobile, but interaction currently requires keyboard and mouse.
    </div>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const startButton = document.querySelector<HTMLButtonElement>("#start-button");
const startScreen = document.querySelector<HTMLDivElement>("#start-screen");

if (!canvas || !startButton || !startScreen) {
  throw new Error("Game UI failed to initialize");
}

const game = new Game({
  canvas,
  startButton,
  startScreen,
  hud: {
    seed: document.querySelector<HTMLElement>("#hud-seed"),
    position: document.querySelector<HTMLElement>("#hud-position"),
    chunk: document.querySelector<HTMLElement>("#hud-chunk"),
    fps: document.querySelector<HTMLElement>("#hud-fps"),
    time: document.querySelector<HTMLElement>("#hud-time"),
    held: document.querySelector<HTMLElement>("#hud-held"),
  },
});

game.start();
