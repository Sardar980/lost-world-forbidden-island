# Architecture Overview — LOST WORLD: THE FORBIDDEN ISLAND

CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS

## Module Structure

- `src/core/`
  - `types.ts`: Shared domain schemas for biomes, wildlife, missions, inventory, graphics/audio settings, and saves.
  - `EventBus.ts`: Typed pub/sub event bus decoupling simulation, audio, and UI updates.
  - `AssetManager.ts`: Loads and caches Poly Haven 1K PBR texture sets, 1K HDRI environments (via `PMREMGenerator`), and GLB/GLTF 3D assets with `SkeletonUtils` skinned cloning.
  - `SaveSystem.ts`: Local persistent autosave, 3 manual save slots, and graphics/audio/control presets (`low`, `medium`, `high`, `ultra`).
  - `MultiplayerSchema.ts`: Future-ready cooperative room/state contracts (non-active in v1.0 single-player).
- `src/world/`
  - `BiomeData.ts`: Definitions of all 12 interconnected island regions.
  - `IslandNoise.ts`: Seeded simplex-noise topography, winding Serpent River carving, Waterfall cliff shelf, Forbidden Valley caldera, Temple/Lab plateaus, and surface-material queries.
  - `TerrainChunkManager.ts`: 1200 m × 1200 m island partitioned into 100 m × 100 m streamed chunks with 3 distance-based LOD bands.
  - `WaterSystem.ts`: Animated ocean/river ripples, sanctuary pond, 44 m multi-tier waterfall with hidden mist grotto clearance, and mist particle emitter.
  - `EnvironmentSystem.ts`: 24-hour day/night cycle, physical `Sky` shader, clouds, rain/heavy rain/thunderstorm/lightning, wind, and biome-reactive fog.
  - `FoliageAndPropsManager.ts`: Cell-culled GLB/GLTF forests, photogrammetry undergrowth & boulders, multi-blade instanced grass tufts, and all 12 region landmarks, puzzles, boats, ladders, and zip-line.
  - `InteractionSystem.ts`: Spatial proximity focus and contextual prompt manager.
- `src/player/`
  - `PlayerController.ts`: Rigged third-person character controller (`Soldier.glb` + attached survival backpack) supporting locomotion, climbing, ladders, swimming/diving, zip-line, and boat rowing.
  - `ThirdPersonCamera.ts`: Spring-arm camera with terrain collision pull-in and cinematic intro flyover.
  - `SurvivalSystem.ts`: Health, stamina, hunger, hydration, inventory, 7 crafting recipes, and equipment upgrades.
- `src/wildlife/`
  - `WildlifeSpecies.ts`: Specifications for all 19 wildlife species.
  - `WildlifeMeshFactory.ts`: Combines animated GLB wildlife assets with sculpted articulated multi-limb/wing anatomical rigs.
  - `WildlifeManager.ts`: Distance-culled AI simulation (wander, rest, eat, drink, alert, flee, stalk, hunt, defend, fly, perch).
- `src/campaign/`
  - `MissionData.ts` & `MissionManager.ts`: Complete 20-mission story campaign with 3D sky-beam waypoints, environmental puzzles, and rewards.
- `src/audio/`
  - `AudioManager.ts`: Web Audio API spatial soundscape loading all 13 verified OGG/WAV/MP3 recordings plus surface-aware footstep foley.
- `src/ui/`
  - `UIManager.ts`: Full adventure UI, live HUD, interactive canvas world map, inventory/crafting, mission journal, collectibles/wildlife codex, settings, save/load, and landscape mobile touch controls.
