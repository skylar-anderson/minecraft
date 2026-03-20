# Minecraft With Animals: Single-Player Foundation Plan

This document is the source of truth for the initial single-player implementation.
It tracks scope, architecture, milestones, and current status for the first playable browser build.

## Product Goal

Deliver a web-based Minecraft-like prototype that supports:

- A first-person camera with mouse-look
- Keyboard movement with jump and gravity
- A deterministic voxel world generated from a seed
- Two block types
- Chunked loading and rendering around the player
- Collision against world blocks in single-player

## Explicit v1 Scope

- Two block types: `grass`, `dirt`
- Procedural hills using deterministic seeded terrain generation
- Chunked world representation
- Visible-face chunk meshing
- First-person controls with pointer lock
- Gravity, grounded state, jump, and axis-aligned collision
- Lightweight HUD for seed, player position, chunk coordinates, and FPS

## Out of Scope For This Milestone

- Block placement and removal
- Inventory, crafting, mobs, enemies, health, damage
- Multiplayer and authoritative server state
- Caves, trees, water, biomes, saving/loading modified terrain
- Full Minecraft texture parity

## Architecture Decisions

- Stack: TypeScript + Vite + Three.js
- Rendering: custom voxel chunk meshes with visible-face culling
- World model: integer grid blocks grouped into fixed-size chunks
- Terrain: deterministic seeded noise, regenerated from chunk coordinates
- Physics: custom lightweight player controller with AABB collision against solid voxels

## Milestones

- [x] M0: Persist plan and tracker in-repo
- [x] M1: Bootstrap browser client, renderer, and camera
- [x] M2: Implement chunked voxel world model and terrain generation
- [x] M3: Implement visible-face chunk meshing and chunk streaming
- [x] M4: Implement first-person input, gravity, jump, and collision
- [x] M5: Add HUD/debug overlay and verify production build
- [x] M6: Implement block placement and mining
- [ ] M7: Next milestone: persist edits cleanly beyond single-session memory and prepare multiplayer-friendly world state

## Acceptance Criteria For v1

- The app starts in the browser and renders a terrain made from voxel blocks
- The same seed always produces the same terrain
- Nearby chunks load around the player and distant chunks unload
- The player can move with `WASD`, look with the mouse, and jump with `Space`
- The player cannot walk through the terrain
- The HUD exposes enough runtime state to debug world generation and movement

## Current Status

- Planning is complete
- A playable single-player browser prototype is implemented
- The current build includes seeded terrain, chunk streaming, visible-face meshing, a simple block texture atlas, a moving sun with time-of-day lighting, a lightweight first-person hand animation, basic mining and placement audio, first-person movement, gravity, jumping, block collision, Minecraft-style hand mining timing for dirt and grass, placement, and a debug HUD
- The next milestone is persisting edited terrain beyond the current in-memory session and tightening the world model for multiplayer

## Verification

- `bun run build` passes as of March 19, 2026
