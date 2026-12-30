# Architecture Overview — LOST WORLD: THE FORBIDDEN ISLAND (v2.0)

CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS

## Module Structure

- `src/core/`
  - `types.ts`: Shared domain schemas for biomes, wildlife, missions, inventory, graphics/audio settings, and saves.
  - `EventBus.ts`: Typed pub/sub event bus decoupling simulation, boat telemetry, audio, and UI updates.
  - `AssetManager.ts`: Loads and caches Poly Haven 1K PBR texture sets, 1K HDRI environments (via `PMREMGenerator`), and GLB/GLTF 3D assets with `SkeletonUtils` skinned cloning.
  - `SaveSystem.ts`: Backward-compatible persistent autosave, 3 manual save slots, and graphics/audio/control presets (`low`, `medium`, `high`, `ultra`).
  - `MultiplayerSchema.ts`: Future-ready cooperative room/state contracts (offline single-player active in v2.0).
- `src/vehicles/`
  - `BoatSystem.ts`: Complete realistic boat simulation & visual assembly — watertight PBR clinker wooden skiff & river canoe hulls, articulated left/right oars with brass oarlocks, elliptical stroke water entry/exit detection, stroke-impulse hydrodynamics, keel lateral drag, asymmetric oar turning, braking, hull wave rocking, shoreline collision bounce, pooled 3D water splashes & wake ripples, and smooth `entering/seated/rowing/stopping/exiting` transitions.
- `src/world/`
  - `BiomeData.ts`: Definitions of all 12 interconnected mainland biomes.
  - `IslandNoise.ts`: Seeded simplex-noise topography, winding Serpent River carving, Waterfall cliff shelf, Forbidden Valley caldera, Temple/Lab plateaus, and offshore Emerald Atoll & Western Islet topography.
  - `TerrainChunkManager.ts`: 1200 m × 1200 m island partitioned into 100 m × 100 m streamed chunks with 3 distance-based LOD bands and wet-shoreline PBR blending.
  - `WaterSystem.ts`: Depth-tinted emerald-to-sapphire ocean & river surface, shore foam breaks, sanctuary pond, 3-layer 44 m waterfall with impact plunge foam ring, and rising mist particles.
  - `EnvironmentSystem.ts`: 24-hour day/night cycle, physical `Sky` shader, visible Sun & Moon celestial discs, clouds, rain/heavy rain/thunderstorm/lightning, wind, and biome-reactive fog.
  - `FoliageAndPropsManager.ts`: Cell-culled GLB/GLTF forests, photogrammetry undergrowth & boulders, multi-blade instanced grass tufts, all 12 mainland region landmarks + 3 new v2.0 areas (Emerald Atoll Lighthouse, Smuggler's Sea Grotto & Vault, Sunken Caldera Observatory & Celestial Astrolabe), 3 Reef Signal Beacons, 3 BoatSystem craft, and 18 collectibles.
  - `InteractionSystem.ts`: Spatial proximity focus and contextual prompt manager.
- `src/player/`
  - `PlayerController.ts`: Rigged Mixamo third-person character controller (`Soldier.glb` + attached survival backpack) with direct skeletal seated rowing bone posing (`applyBoatSeatedPose`), locomotion, climbing, ladders, swimming/diving, and zip-line traversal.
  - `ThirdPersonCamera.ts`: Spring-arm camera with terrain/water collision pull-in, gentle boat-stern follow assist, and cinematic intro flyover.
  - `SurvivalSystem.ts`: Health, stamina, hunger, hydration, inventory, 9 crafting recipes, and equipment upgrades.
- `src/wildlife/`
  - `WildlifeSpecies.ts`, `WildlifeMeshFactory.ts`, `WildlifeManager.ts`: 19-species distance-culled living ecosystem AI.
- `src/campaign/`
  - `MissionData.ts` & `MissionManager.ts`: Complete 30-mission story campaign (Acts I–III) with 3D sky-beam waypoints, boat navigation objectives, temple & astrolabe puzzles, and rewards.
- `src/audio/`
  - `AudioManager.ts`: Web Audio API spatial soundscape loading all 16 verified OGG/WAV/MP3 recordings plus layered fluid rowing splashes, wood creaks, surface-aware footstep foley, anti-overlap cooldowns, and 5-channel volume controls.
- `src/ui/`
  - `UIManager.ts`: Complete adventure UI, live HUD with Boat Rowing Telemetry Bar, interactive canvas world map with offshore/observatory landmarks, inventory/crafting, 30-mission journal, collectibles/wildlife codex, settings, save/load, and landscape mobile touch controls.
