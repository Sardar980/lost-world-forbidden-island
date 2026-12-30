# LOST WORLD: THE FORBIDDEN ISLAND

**CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS**

An open-world third-person 3D adventure game built with **Three.js, TypeScript, WebGL, Vite, and Capacitor Android**. Explore 12 interconnected island regions, survive dynamic weather and day/night cycles, interact with a living 19-species wildlife ecosystem, solve environmental temple puzzles, row rivers and coasts, craft survival gear, and complete a 20-mission story campaign.

---

## Screenshots (Live WebGL Production Build)

| Coastal Landfall & Pier | Ancient Temple Ruins |
| :---: | :---: |
| ![Coastal Beach](docs/screenshots/coastal-beach.png) | ![Ancient Temple Ruins](docs/screenshots/temple-ruins.png) |

| Waterfall Territory | Interactive 12-Region World Map |
| :---: | :---: |
| ![Waterfall Territory](docs/screenshots/waterfall-territory.png) | ![World Map](docs/screenshots/world-map.png) |

---

## Implemented Game Features

### 1. Engine & Real-Time Rendering
- **Three.js + TypeScript + WebGL + Vite** with ACES Filmic tone mapping, Poly Haven 1K HDRI PMREM image-based lighting, and Poly Haven 1K PBR diffuse/normal/roughness material sets.
- **Chunked Terrain Streaming & LOD** (`TerrainChunkManager`): 1200 m × 1200 m deterministic island split into 100 m × 100 m streamed chunks with 3 distance-based geometry LOD tiers.
- **Graphics Presets**: `Low`, `Medium`, `High`, and `Ultra` (adjusting shadow map resolution, render scale, draw distance, foliage density, and active wildlife count).

### 2. Twelve Interconnected Regions (Biomes)
1. **Coastal Islands & Beaches** — Shipwreck cove, wooden pier, exploration rowboat, starter campfire.
2. **Dense Tropical Rainforest** — Expedition Base Camp Alpha, dense canopy, ferns, transponder clue.
3. **River Valley** — Navigable Serpent River, two walkable wooden/rope suspension bridges, exploration canoe.
4. **Waterfall Territory** — 44 m cascading waterfall plunging into an emerald lagoon with a walkable Hidden Mist Grotto behind the curtain.
5. **Ancient Jungle** — Primordial canopy, mossy monolith circle, sunken explorer's chest, stalking tigers & leopards.
6. **Deep Underground Cave Systems** — Vaulted rock cavern with glowing cyan bioluminescent crystal veins and subterranean resonance pedestal.
7. **Ancient Temple Ruins** — 4-tier stepped stone Sun Pyramid, carved colonnade, giant stone idol, 3-pillar Sun-Dial puzzle, and sealed sanctum door.
8. **Abandoned Research Complex** — Project Helios Outpost 09 corrugated labs, blinking lattice radio tower, mainframe terminal, and classified dossier.
9. **Mountain Wilderness** — Alpine granite peak, climbable Expedition Cliff Ladder, Alpine Survey Cache, and usable Eagle Crest Zip-Line.
10. **Forbidden Valley** — Mist-shrouded obsidian caldera ringed by basalt spires and the glowing Heart of the Island Obelisk.
11. **Hidden Archaeological Locations** — Sea-cliff excavation terrace with ancient vases, star-map stone tablet, and treasure chest.
12. **Remote Wildlife Sanctuary** — Sunlit western valley and mineral springs inhabited by elephant herds, deer, peacocks, foxes, rabbits, and songbirds.

### 3. Third-Person Character & Traversal
- Rigged Mixamo human character (`Soldier.glb`) with smooth `AnimationMixer` crossfades (`Idle`, `Walk`, `Run`), attached survival hiking backpack (`backpack.glb`), and toggleable Expedition Torch (`F`).
- Movement & traversal: **Walk, Run, Sprint, Jump, Crouch, Steep Slope Climbing, Cliff Ladder Climbing, Swimming & Diving, Zip-Line Descent, Rope Bridge Crossing, and Exploration Boat/Canoe Rowing**.
- Smooth spring-arm third-person camera with terrain collision avoidance, mouse pointer-lock / drag orbit, zoom, and mobile touch look controls.

### 4. Living Wildlife Ecosystem (19 Species)
- **Mammals & Herbivores**: Deer (`deer.glb`), Monkey, Wild Boar, Fox (`Fox.glb`), Rabbit, Elephant.
- **Apex Predators & Territorial Fauna**: Tiger, Leopard, Bear, Crocodile, Snake.
- **Birds & Aquatic**: Eagle (`Stork.glb`), Owl, Parrot (`Parrot.glb`), Peacock, Forest Bird (`Flamingo.glb`), Turtle.
- **Atmospheric Fauna**: Morpho Butterfly, Luminous Fireflies / Forest Insects.
- Real AI state machine: `idle`, `wander`, `rest`, `eat`, `drink`, `alert` (reacts to sprinting/crouching sound), `flee`, `stalk`, `hunt`, `defend`, `fly`, and `perch` (birds land and take off when startled).

### 5. Environmental Simulation
- Continuous 24-hour **Day/Night cycle** (Sunrise, Daylight, Sunset, Twilight, Starlit Night) with Three.js physical `Sky` shader, drifting clouds, and dynamic directional/hemisphere lighting.
- Dynamic weather: **Clear, Cloudy, Rain, Heavy Rain, Thunderstorm (with Lightning flashes & booming thunder), Foggy**, plus wind-driven tree sway and animated water ripples.

### 6. 20-Mission Story Campaign & Adventure Mechanics
All 20 playable missions from **1. The Lost Expedition** through **20. Escape** with briefings, 3D sky-beam objective markers, interactive clues, 3-pillar Sun-Dial environmental puzzle, locked ancient doors, 12 collectibles (artefacts, documents, ancient maps, treasures), survival crafting (7 recipes + equipment & backpack upgrades), persistent save/load slots, and an interactive world map with fast travel.

### 7. Genuine Licensed Assets & Spatial Audio
- **132 verified files (83.58 MB)** from Poly Haven (CC0), Three.js Official Examples (MIT), Khronos glTF-Sample-Assets (CC-BY 4.0), `mintdotgg/free-low-poly-models` (CC0), and Wikimedia Commons (CC0 / CC-BY / CC-BY-SA).
- Full file-by-file inventory and licensing details are documented in [ASSET_INVENTORY.md](ASSET_INVENTORY.md).

---

## Controls

| Action | Desktop | Mobile / Android (Landscape) |
|---|---|---|
| Move | `W A S D` / Arrow Keys | Left Virtual Thumbstick |
| Look Camera | Mouse Move (Click Canvas) or Drag | Right Touch-Drag Zone |
| Sprint | `Shift` | Sprint Toggle Button |
| Jump / Swim Surface | `Space` | Jump Button |
| Crouch / Dive | `C` / `Ctrl` | Crouch Toggle Button |
| Interact / Board Boat / Climb | `E` | Use Button / Tap Prompt |
| Toggle Torch | `F` | HUD Torch Button |
| World Map / Backpack / Missions / Pause | `M` / `I` / `J` / `Esc` | Top-Right HUD Buttons |

---

## Development, Build & Android Packaging

```bash
# Install dependencies
npm install

# Run TypeScript check and Vitest verification suite
npm run typecheck
npm run test

# Start local development server
npm run dev

# Build production web bundle
npm run build

# Sync and build Capacitor Android Debug APK
npx cap sync android
cd android && ./gradlew assembleDebug
# (Optional if Maven Central rate-limits: ./gradlew -I init-mirror.gradle assembleDebug)
```

---

## Multiplayer Readiness Note
Single-player campaign and offline exploration are the active focus of v1.0. Clean state-replication interfaces for future cooperative rooms, player identities, and shared expeditions are prepared in `src/core/MultiplayerSchema.ts`, with live networking intentionally disabled in v1.0.

---

**CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS**
