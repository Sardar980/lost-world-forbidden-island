# LOST WORLD: THE FORBIDDEN ISLAND (v2.0)

**CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS**

An expanded, realistic third-person 3D open-world survival adventure game built with **Three.js, TypeScript, WebGL, Vite, and Capacitor Android**. Explore 12 interconnected mainland biomes plus 3 new offshore reef & alpine observatory zones, row articulated wooden boats with synchronized seated oar kinematics, survive dynamic weather and day/night cycles, interact with a living 19-species wildlife ecosystem, solve ancient temple & observatory puzzles, craft survival gear, and complete a **30-mission story campaign**.

---

## Screenshots (Live v2.0 WebGL Production Build)

| Realistic Seated Boat Rowing | Emerald Atoll Lighthouse (New v2.0) |
| :---: | :---: |
| ![Seated Boat Rowing](docs/screenshots/boat-rowing.png) | ![Emerald Atoll Lighthouse](docs/screenshots/emerald-atoll.png) |

| Ancient Temple Ruins | Interactive World Map (12 Biomes + 3 Offshore/Observatory Zones) |
| :---: | :---: |
| ![Ancient Temple Ruins](docs/screenshots/temple-ruins.png) | ![World Map](docs/screenshots/world-map.png) |

---

## Major v2.0 Upgrades & Core Features

### 1. Realistic Boat Rowing & Hydrodynamics (`src/vehicles/BoatSystem.ts`)
- **Watertight PBR Clinker Wooden Skiff & River Canoe:** Curved timber hull planks, raised dry slatted floorboards, wooden rowing thwart bench, brass oarlock mounts, and sculpted dual wooden oars with leather grips and brass blade bands.
- **Seated Character Rig (`Soldier.glb` Mixamo Bone Posing):** Smooth `entering → seated → rowing → stopping → exiting` transitions lock the explorer naturally onto the wooden rowing bench (rocking, pitching, and rolling with the hull) with bent legs inside the cockpit, torso lean synchronized to oar strokes, and left/right arm pull kinematics aligned with the oar handles.
- **Believable Left & Right Oar Propulsion:** Elliptical stroke cycles visibly dip and lift each oar blade through the water, applying real stroke-impulse acceleration, keel water resistance, asymmetric left/right turning strokes, reverse/back-water strokes, hold-water braking (`C`), hull collision bounce, and synchronized 3D water splashes, expanding ripples, stern wake, and fluid rowing audio.
- **Desktop & Mobile Touch Ready:** Full keyboard/mouse and landscape touch joystick controls with live Boat Telemetry HUD (`Speed kt • ROWING / POWER STROKE / BRAKING • [E] Exit`).

### 2. Upgraded Graphics, Water & 15 Exploration Zones
- **Enhanced PBR Terrain & Atmospheric Depth:** Stronger Poly Haven 1K PBR normal relief, wet tidal shoreline darkening, depth-tinted emerald-to-sapphire water with shoreline foam breaks, 3-layer cascading waterfall with plunge impact foam ring, visible glowing Sun & Moon celestial discs, and adaptive Android/WebGL graphics presets (`Low`, `Medium`, `High`, `Ultra`).
- **12 Interconnected Mainland Biomes:** Coastal Islands & Beaches, Dense Tropical Rainforest, River Valley, Waterfall Territory, Ancient Jungle, Deep Underground Cave Systems, Ancient Temple Ruins, Abandoned Research Complex, Mountain Wilderness, Forbidden Valley, Hidden Archaeological Locations, and Remote Wildlife Sanctuary.
- **3 New v2.0 Exploration Areas:**
  1. **Emerald Atoll & Sunken Lighthouse** (offshore southeast island reachable by boat)
  2. **Smuggler's Sea Grotto & Western Islet** (offshore southwest sea arch, dock, and locked shipwreck vault)
  3. **Sunken Caldera Observatory** (northern alpine ruins featuring the 3-Ring Celestial Astrolabe Puzzle)

### 3. Expanded 30-Mission Story Campaign (`src/campaign/MissionData.ts`)
- **Acts I & II (Missions 1–20):** Preserved in full from *The Lost Expedition* through *Escape* (100% compatible with v1.0 save slots).
- **Act III — Maritime Expedition & Outer Reefs (Missions 21–30):**
  - 21. *Adrift on the Reef* · 22. *The Sunken Lighthouse* · 23. *Smuggler's Cove Crossing* · 24. *The Shipwreck Vault* · 25. *River Expedition Upstream* · 26. *Echoes of the Deep Chasm* · 27. *Apex Territory* · 28. *The Celestial Astrolabe* · 29. *The Three Reef Beacons* · 30. *Horizon's Return*.
- **18 Collectibles** (artefacts, documents, ancient maps, treasures) and **9 Crafting & Equipment Recipes** (including the Act III *Celestial Astrolabe Prism* and *Maritime Signal Flare Pack*).

### 4. Living 19-Species Wildlife Ecosystem
Deer, Monkey, Wild Boar, Fox, Rabbit, Tiger, Leopard, Bear, Elephant, Crocodile, Snake, Turtle, Eagle, Owl, Parrot, Peacock, Forest Bird, Butterfly, and Luminous Fireflies — running active AI states (`idle`, `wander`, `rest`, `eat`, `drink`, `alert`, `flee`, `stalk`, `hunt`, `defend`, `fly`, `perch`).

### 5. Professional Spatial Audio (16 Verified Real-World Recordings)
- 16 verified Wikimedia Commons OGG/WAV/MP3 recordings (including v2.0 additions: `wind_ambience.ogg`, `cave_drips.ogg`, and `night_crickets.ogg`), fluid oar-dip & splash audio layered with real water buffers, anti-overlap cooldowns, warm orchestral mission/puzzle cues, and full 5-channel audio mixing (`Master`, `Music`, `Ambience`, `Effects/Rowing/Footsteps`, `Wildlife`).
- Complete asset list and licenses: [ASSET_INVENTORY.md](ASSET_INVENTORY.md).

---

## Controls

| Action | On Foot (Desktop) | Rowing Boat (Desktop) | Mobile / Android (Landscape) |
|---|---|---|---|
| Move / Row | `W A S D` / Arrows | `W/S` Row · `A/D` Turn Oars | Left Virtual Thumbstick |
| Look Camera | Mouse Move / Drag | Mouse Move / Drag | Right Touch-Drag Zone |
| Sprint / Power Stroke | `Shift` | `Shift` (Power Stroke) | Sprint Toggle Button |
| Jump / Swim Surface | `Space` | — | Jump Button |
| Crouch / Dive / Brake | `C` / `Ctrl` | `C` (Brake / Hold Water) | Crouch Toggle Button |
| Interact / Boat / Beacons | `E` | `E` (Ignite Buoy or Exit Boat) | Use Button / Tap Prompt |
| Torch / Map / Pack / Missions | `F` / `M` / `I` / `J` | `F` / `M` / `I` / `J` | Top-Right HUD Buttons |

---

## Build, Test & Android Packaging

```bash
npm install
npm run typecheck
npm run test
npm run build

# Sync and build Capacitor Android Debug APK
npx cap sync android
cd android && ./gradlew -I init-mirror.gradle assembleDebug
```

---

**CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS**
