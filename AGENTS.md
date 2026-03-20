# AGENTS

## Project Snapshot

Browser-based Minecraft-like prototype built with TypeScript, Vite, and Three.js.
Current focus is a single-player foundation: seeded voxel terrain, chunk streaming, first-person movement, mining, placement, a day/night cycle, a lightweight hand viewmodel, and basic audio.

## What Exists Today

- Two block types: `dirt` and `grass`
- Deterministic terrain from `WORLD_SEED`
- Chunked voxel world with visible-face meshing
- First-person mouse-look, gravity, jump, and voxel collision
- Hold-to-mine timing that roughly matches Minecraft hand mining for dirt/grass
- Hold-to-place blocks with simple selection (`1` = dirt, `2` = grass)
- Moving sun, time-of-day lighting, HUD, crosshair, and hand animation
- Root audio assets for mining/placement: `strike.wav`, `mined.wav`, `place.wav`

## Useful File Map

- `src/game/game.ts`: main loop, input, mining/placement flow, HUD updates
- `src/game/world.ts`: terrain generation, block storage, chunk edits, meshing data
- `src/game/renderer.ts`: Three.js scene, chunk meshes, lighting, sky, hand viewmodel
- `src/game/player.ts`: movement, look, gravity, collision
- `src/game/interactions.ts`: block raycast/targeting
- `src/game/audio.ts`: Web Audio loading/playback
- `docs/implementation-plan.md`: current source of truth for scope and progress

## Best Practices

- Preserve the split between world data, player simulation, interaction logic, and rendering. That separation will matter when multiplayer arrives.
- Keep terrain generation deterministic and treat user edits as overrides on top of generated terrain.
- When blocks change near chunk borders, make sure neighboring chunk meshes rebuild too.
- Keep the movement feel responsive; this project uses a fixed-step simulation and custom voxel collision for that reason.
- Update `docs/implementation-plan.md` when milestones or major implementation facts change.
- Prefer lightweight systems over premature engine-style abstractions. The codebase is still intentionally small.

## Known Gaps

- World edits are in-memory only and do not persist across reloads yet.
- No inventory, save/load, multiplayer, mobs, crafting, or biome/cave systems yet.

## Quick Commands

- `bun install`
- `bun run dev`
- `bun run build`
