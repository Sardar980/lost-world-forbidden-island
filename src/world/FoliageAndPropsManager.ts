import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { CollectibleDefinition } from '../core/types';
import { IslandTerrainField } from './IslandNoise';
import { WATER_LEVEL } from './BiomeData';
import { InteractionSystem } from './InteractionSystem';
import { BoatEntity, BoatSystem } from '../vehicles/BoatSystem';

export interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export interface LadderZone {
  id: string;
  x: number;
  z: number;
  bottomY: number;
  topY: number;
  facingYaw: number;
}

export interface ZiplineRoute {
  id: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
}

export const COLLECTIBLES: CollectibleDefinition[] = [
  {
    id: 'doc_manifest',
    type: 'document',
    name: 'Expedition S.S. Horizon Manifest',
    region: 'coastal_beaches',
    x: 16,
    z: 332,
    loreText: 'Crew roster of Dr. Elena Vance’s 14-member geological survey. Note reads: "Compass spinning 40 degrees east — magnetic anomaly beneath northern caldera."',
  },
  {
    id: 'doc_camp_log',
    type: 'document',
    name: 'Camp Alpha Evacuation Log',
    region: 'tropical_rainforest',
    x: 34,
    z: 164,
    loreText: 'Day 4: "Generators failed at midnight. Wildlife migrated inland en masse. We are moving east toward the old Helios research complex."',
  },
  {
    id: 'map_ancient_1',
    type: 'map_fragment',
    name: 'Ancient Cartography Stone Tablet',
    region: 'hidden_archaeology',
    x: 230,
    z: 245,
    loreText: 'Carved basalt star map depicting four sacred waypoints: the Curtain of Mists, Crystal Echo Cavern, the Sun Temple, and the Heart of the Forbidden Valley.',
  },
  {
    id: 'artefact_sun_idol',
    type: 'artefact',
    name: 'Gilded Sun-Builder Idol',
    region: 'ancient_temple_ruins',
    x: 185,
    z: -115,
    loreText: 'Solid bronze-gold ceremonial figure aligned with the solstice axis. Bears an inscription describing the island as "The Sanctuary Beyond Time."',
  },
  {
    id: 'artefact_waterfall_seal',
    type: 'artefact',
    name: 'Emerald Seal of the Mists',
    region: 'waterfall_territory',
    x: -30,
    z: -158,
    loreText: 'Found behind Thunder Falls. A carved jade disc used by the ancient builders as a hydraulic key.',
  },
  {
    id: 'artefact_crystal_core',
    type: 'artefact',
    name: 'Resonant Cavern Crystal',
    region: 'underground_caves',
    x: -195,
    z: -135,
    loreText: 'Hums softly with low-frequency electromagnetic luminescence — explaining both the shipwreck navigation failure and the island’s thriving ecosystem.',
  },
  {
    id: 'doc_helios_dossier',
    type: 'document',
    name: 'Project Helios Classified Dossier',
    region: 'abandoned_research_complex',
    x: 225,
    z: 105,
    loreText: '1987 Archive: "The Forbidden Valley mineral lattice regulates local climate and shields rare fauna. Recommend permanent quarantine and abandonment."',
  },
  {
    id: 'treasure_jungle_chest',
    type: 'treasure',
    name: 'Explorer’s Sunken Chest',
    region: 'ancient_jungle',
    x: -215,
    z: 75,
    loreText: 'Contains brass maritime instruments, antique gold coins, and sketched wildlife notes from an 1894 shipwreck.',
  },
  {
    id: 'artefact_sanctuary_totem',
    type: 'artefact',
    name: 'Guardian Totem of the Sanctuary',
    region: 'wildlife_sanctuary',
    x: -275,
    z: -24,
    loreText: 'Carved ivory-stone figure depicting an elephant and eagle watching over the western springs.',
  },
  {
    id: 'artefact_valley_heart',
    type: 'artefact',
    name: 'Keystone of the Forbidden Island',
    region: 'forbidden_valley',
    x: 85,
    z: -225,
    loreText: 'The centerpiece relic of the island’s lost civilization — harmonizes the magnetic field and opens the emergency beacon frequency.',
  },
  {
    id: 'treasure_summit_cache',
    type: 'treasure',
    name: 'Alpine Survey Cache',
    region: 'mountain_wilderness',
    x: 15,
    z: -298,
    loreText: 'High-altitude climber’s lockbox with flare cartridges, topographic charts, and emergency rations.',
  },
  {
    id: 'doc_river_bottle',
    type: 'document',
    name: 'Drifting Survivor Note',
    region: 'river_valley',
    x: -74,
    z: 54,
    loreText: 'Sealed inside a waterproof canister: "Followed the river upstream past the rope bridge. Look behind the waterfall!"',
  },
  // === ACT III / v2.0 MARITIME & DEEP-ISLAND DISCOVERIES ===
  {
    id: 'artefact_sextant',
    type: 'artefact',
    name: 'Mariner’s Brass Sextant',
    region: 'coastal_beaches',
    x: 160,
    z: 445,
    loreText: 'Engraved with the crest of the 1924 Survey Cutter "Albatross" — its brass vernier key unlocks the Smuggler’s Sea Vault on the western islet.',
  },
  {
    id: 'treasure_atoll_chest',
    type: 'treasure',
    name: 'Lighthouse Keeper’s Strongbox',
    region: 'coastal_beaches',
    x: 168,
    z: 440,
    loreText: 'Salt-crusted bronze chest recovered beneath the Emerald Atoll Lighthouse containing storm flares and celestial lens prisms.',
  },
  {
    id: 'doc_captain_log',
    type: 'document',
    name: 'Captain’s Waterproof Logbook',
    region: 'coastal_beaches',
    x: -185,
    z: 425,
    loreText: 'Recovered inside the Western Islet Smuggler’s Vault: "Lifeboat #2 reached the outer reefs safely. Light the Three Reef Beacons so the rescue ship clears the shoals!"',
  },
  {
    id: 'artefact_abyss_pearl',
    type: 'artefact',
    name: 'Tidal Grotto Black Pearl',
    region: 'coastal_beaches',
    x: -194,
    z: 432,
    loreText: 'An iridescent sea-pearl formed inside the tidal cavern beneath the western basalt arch.',
  },
  {
    id: 'artefact_astrolabe_chart',
    type: 'map_fragment',
    name: 'Celestial Observatory Star Chart',
    region: 'mountain_wilderness',
    x: 115,
    z: -315,
    loreText: 'Ancient bronze-inlaid sky chart linking the Forbidden Valley obelisk to the offshore lighthouse reef network.',
  },
  {
    id: 'doc_observatory_notes',
    type: 'document',
    name: 'Dr. Vance’s Final Observatory Notes',
    region: 'forbidden_valley',
    x: 109,
    z: -308,
    loreText: 'Elena’s handwriting: "Once the Astrolabe rings align and the Three Reef Beacons burn bright, the coastal extraction corridor stays permanently clear."',
  },
];

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class FoliageAndPropsManager {
  private scene: THREE.Scene;
  private field: IslandTerrainField;
  private assets: AssetManager;
  private interactions: InteractionSystem;
  private boatSystem: BoatSystem;

  private rootGroup = new THREE.Group();
  private foliageCells = new Map<string, THREE.Group>();
  private grassMesh: THREE.InstancedMesh | null = null;
  private swayMeshes: { mesh: THREE.Object3D; baseRotZ: number; phase: number }[] = [];
  private animatedCrystals: THREE.Mesh[] = [];
  private towerBeacon: THREE.PointLight | null = null;
  private towerBeaconBulb: THREE.Mesh | null = null;
  private lighthouseBeam: THREE.PointLight | null = null;
  private templePuzzlePillars: THREE.Mesh[] = [];

  public colliders: CylinderCollider[] = [];
  public ladders: LadderZone[] = [];
  public ziplines: ZiplineRoute[] = [];
  public boats: BoatEntity[] = [];

  private densityMultiplier = 1.0;
  private cullDistance = 360;

  constructor(
    scene: THREE.Scene,
    field: IslandTerrainField,
    assets: AssetManager,
    interactions: InteractionSystem,
    boatSystem: BoatSystem
  ) {
    this.scene = scene;
    this.field = field;
    this.assets = assets;
    this.interactions = interactions;
    this.boatSystem = boatSystem;
    this.rootGroup.name = 'WorldLandmarksAndFoliage';
    this.scene.add(this.rootGroup);
  }

  buildWorld(foliageDensity = 1.0): void {
    this.densityMultiplier = foliageDensity;
    this.buildLandmarksForAll12Regions();
    this.buildCollectiblesAndResources();
    this.buildForestAndRocks();
    this.buildInstancedGrass();
  }

  setFoliageQuality(density: number, drawDistance: number): void {
    this.densityMultiplier = density;
    this.cullDistance = Math.min(480, drawDistance * 0.85);
    if (this.grassMesh) {
      this.grassMesh.visible = density >= 0.45;
    }
  }

  private getCellGroup(x: number, z: number): THREE.Group {
    const cx = Math.floor(x / 120);
    const cz = Math.floor(z / 120);
    const key = `${cx},${cz}`;
    let g = this.foliageCells.get(key);
    if (!g) {
      g = new THREE.Group();
      g.userData = { centerX: cx * 120 + 60, centerZ: cz * 120 + 60 };
      this.foliageCells.set(key, g);
      this.rootGroup.add(g);
    }
    return g;
  }

  private makePBRMaterial(pbrId: string, fallbackColor: number, repeatX = 2, repeatY = 2, roughness = 0.85, metalness = 0.05): THREE.MeshStandardMaterial {
    const set = this.assets.getPBRSet(pbrId);
    if (set) {
      const map = set.map.clone();
      const normalMap = set.normalMap.clone();
      const roughnessMap = set.roughnessMap.clone();
      map.repeat.set(repeatX, repeatY);
      normalMap.repeat.set(repeatX, repeatY);
      roughnessMap.repeat.set(repeatX, repeatY);
      map.needsUpdate = true;
      normalMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      return new THREE.MeshStandardMaterial({
        map,
        normalMap,
        roughnessMap,
        roughness,
        metalness,
      });
    }
    return new THREE.MeshStandardMaterial({ color: fallbackColor, roughness, metalness });
  }

  private placeAsset(
    key: string,
    x: number,
    z: number,
    scale: number,
    rotY = 0,
    yOffset = 0,
    targetParent: THREE.Object3D = this.rootGroup
  ): THREE.Object3D | null {
    const cloned = this.assets.cloneModel(key, false);
    if (!cloned) return null;
    const obj = cloned.scene;
    const y = this.field.getHeight(x, z) + yOffset;
    obj.position.set(x, y, z);
    obj.scale.setScalar(scale);
    obj.rotation.y = rotY;
    targetParent.add(obj);
    return obj;
  }

  private addCampfire(x: number, z: number, id: string, label: string): void {
    const y = this.field.getHeight(x, z);
    const obj = this.placeAsset('prop_campfire', x, z, 1.35, 0, 0.15) || new THREE.Group();
    const fireLight = new THREE.PointLight(0xff8433, 2.8, 22);
    fireLight.position.set(x, y + 1.3, z);
    this.rootGroup.add(fireLight);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.1, 7),
      new THREE.MeshBasicMaterial({ color: 0xffa63d, transparent: true, opacity: 0.85 })
    );
    flame.position.set(x, y + 0.65, z);
    this.rootGroup.add(flame);

    this.interactions.register(
      {
        id,
        type: 'campfire',
        label,
        prompt: 'Rest & Save Progress (Restore Health & Warmth)',
        x,
        y,
        z,
        radius: 4.5,
      },
      obj
    );
  }

  private buildLandmarksForAll12Regions(): void {
    const stoneMossMat = this.makePBRMaterial('brick_moss_001', 0x6f7363, 3, 2, 0.9, 0.04);
    const ancientWallMat = this.makePBRMaterial('byzantine_stone_wall', 0x7b725e, 3, 2, 0.88, 0.05);
    const woodMat = this.makePBRMaterial('brown_planks_09', 0x6e4e35, 2, 2, 0.82, 0.04);
    const metalMat = this.makePBRMaterial('box_profile_metal_sheet', 0x69767a, 3, 2, 0.55, 0.58);
    const rockMat = this.makePBRMaterial('aerial_rocks_02', 0x4f5558, 4, 4, 0.92, 0.06);

    // =========================================================================
    // 1. COASTAL BEACHES (0, 335) — Landfall Pier, Exploration Boat, Shipwreck, Camp
    // =========================================================================
    this.placeAsset('prop_tent', -9, 326, 2.2, 0.5, 0.1);
    this.addCampfire(-2, 330, 'campfire_beach', 'Landfall Survivor Campfire');
    this.placeAsset('ph_crate', -13, 329, 1.4, 0.4, 0.0);
    this.placeAsset('ph_barrels', -15, 326, 1.2, 1.1, 0.0);

    // Wooden Pier stretching into the turquoise bay
    const pierGroup = new THREE.Group();
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 24), woodMat);
    pierDeck.position.set(14, WATER_LEVEL + 1.15, 366);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    pierGroup.add(pierDeck);
    for (let pz = 356; pz <= 376; pz += 5) {
      for (const px of [12, 16]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.5, 8), woodMat);
        post.position.set(px, WATER_LEVEL - 0.5, pz);
        pierGroup.add(post);
      }
    }
    this.rootGroup.add(pierGroup);

    // Usable Exploration Rowboat #1 at Coastal Pier
    this.spawnUsableBoat('boat_coastal', 'Expedition Rowboat (Coastal Pier)', 19.5, 372, Math.PI * 0.85, 'prop_rowboat');

    // Weathered Shipwreck Timber Ribs on western beach
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 0.45), woodMat);
      rib.position.set(-28 + i * 2.2, this.field.getHeight(-28 + i * 2.2, 344) + 1.1, 344 + Math.sin(i) * 1.4);
      rib.rotation.set(0.25, 0.2 * i, 0.35 - i * 0.06);
      this.rootGroup.add(rib);
    }

    // Survivor Emergency Flare Crate (Mission 1 / 20)
    const flareY = this.field.getHeight(8, 348);
    const flareCrate = this.placeAsset('ph_crate', 8, 348, 1.5, 0.3) || new THREE.Group();
    this.interactions.register(
      {
        id: 'beacon_coastal_extract',
        type: 'survivor_beacon',
        label: 'Emergency Extraction Radio & Flare Launcher',
        prompt: 'Inspect Extraction Radio Beacon',
        x: 8,
        y: flareY,
        z: 348,
        radius: 4.5,
      },
      flareCrate,
      true
    );

    // =========================================================================
    // 2. DENSE TROPICAL RAINFOREST (35, 165) — Expedition Base Camp Alpha
    // =========================================================================
    this.placeAsset('prop_tent', 28, 158, 2.4, 0.8, 0.1);
    this.placeAsset('prop_tent', 43, 162, 2.3, -1.1, 0.1);
    this.addCampfire(35, 167, 'campfire_alpha', 'Base Camp Alpha Firepit');
    this.placeAsset('ph_crate', 39, 156, 1.5, 0.2);
    this.placeAsset('ph_barrels', 31, 169, 1.3, 0.5);
    this.placeAsset('prop_lantern', 33, 160, 1.2, 0, 0.4);
    const campBeaconY = this.field.getHeight(36, 159);
    const campBeaconObj = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 2.2, 10),
      metalMat
    );
    campBeaconObj.position.set(36, campBeaconY + 1.1, 159);
    this.rootGroup.add(campBeaconObj);
    this.interactions.register(
      {
        id: 'clue_camp_alpha_radio',
        type: 'clue',
        label: 'Camp Alpha Field Transponder',
        prompt: 'Download Camp Alpha Survivor Telemetry',
        x: 36,
        y: campBeaconY,
        z: 159,
        radius: 4.5,
      },
      campBeaconObj,
      true
    );

    // =========================================================================
    // 3. RIVER VALLEY (-75, 55) — Rope & Wooden Bridges + River Canoe
    // =========================================================================
    this.buildRopeBridge(this.field.getRiverCenterX(55), 55, 34, woodMat);
    this.buildRopeBridge(this.field.getRiverCenterX(-55), -55, 32, woodMat);

    // Usable River Exploration Canoe
    const riverX = this.field.getRiverCenterX(185);
    this.spawnUsableBoat('boat_river', 'River Exploration Canoe', riverX + 5, 185, Math.PI, 'prop_canoe');

    // =========================================================================
    // 4. WATERFALL TERRITORY (-30, -140) — Hidden Mist Grotto Behind Falls
    // =========================================================================
    const grottoY = WATER_LEVEL + 1.2;
    const grottoPlatform = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 10), rockMat);
    grottoPlatform.position.set(-30, grottoY - 0.6, -158);
    this.rootGroup.add(grottoPlatform);
    this.placeAsset('prop_torch', -35, -156, 1.4, 0, 1.5);
    this.placeAsset('prop_torch', -25, -156, 1.4, 0, 1.5);
    const grottoLight = new THREE.PointLight(0x52f0ff, 3.0, 26);
    grottoLight.position.set(-30, grottoY + 3.2, -158);
    this.rootGroup.add(grottoLight);

    // =========================================================================
    // 5. ANCIENT JUNGLE (-215, 75) — Monolith Circle & Secret Ruins
    // =========================================================================
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const mx = -215 + Math.cos(a) * 16;
      const mz = 75 + Math.sin(a) * 16;
      const my = this.field.getHeight(mx, mz);
      const monolith = new THREE.Mesh(new THREE.BoxGeometry(2.1, 7.5 + (i % 3) * 1.8, 1.6), stoneMossMat);
      monolith.position.set(mx, my + 3.5, mz);
      monolith.rotation.y = -a;
      monolith.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
      monolith.castShadow = true;
      monolith.receiveShadow = true;
      this.rootGroup.add(monolith);
      this.colliders.push({ x: mx, z: mz, radius: 1.5, minY: my, maxY: my + 8 });
    }
    this.placeAsset('prop_treasure_chest', -215, 75, 1.5, 0.5, 0.1);

    // =========================================================================
    // 6. DEEP UNDERGROUND CAVE SYSTEMS (-195, -135) — Vaulted Crystal Cavern
    // =========================================================================
    const caveY = this.field.getHeight(-195, -135);
    // Dramatic vaulted cavern arch shell (open south entrance so player walks straight in!)
    const caveArch = new THREE.Mesh(
      new THREE.SphereGeometry(28, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({
        map: rockMat.map,
        normalMap: rockMat.normalMap,
        color: 0x363e42,
        roughness: 0.95,
        side: THREE.DoubleSide,
      })
    );
    caveArch.position.set(-195, caveY - 2, -142);
    caveArch.scale.set(1.2, 0.85, 1.25);
    this.rootGroup.add(caveArch);

    // Glowing Bioluminescent Crystal Clusters inside the cavern
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x4df5ff,
      emissive: 0x16b8cc,
      emissiveIntensity: 1.8,
      roughness: 0.18,
      metalness: 0.2,
    });
    const crystalCoords = [
      [-204, -144],
      [-186, -146],
      [-195, -155],
      [-201, -130],
      [-189, -131],
    ];
    for (const [cx, cz] of crystalCoords) {
      const cy = this.field.getHeight(cx, cz);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), crystalMat);
      crystal.scale.set(0.65, 2.4, 0.65);
      crystal.position.set(cx, cy + 1.6, cz);
      this.rootGroup.add(crystal);
      this.animatedCrystals.push(crystal);
    }
    const caveGlow = new THREE.PointLight(0x38e8ff, 4.5, 42);
    caveGlow.position.set(-195, caveY + 6, -142);
    this.rootGroup.add(caveGlow);

    // Subterranean Ancient Shrine Mechanism (Mission 15)
    const shrinePedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 1.8, 8), ancientWallMat);
    shrinePedestal.position.set(-195, caveY + 0.9, -150);
    this.rootGroup.add(shrinePedestal);
    this.interactions.register(
      {
        id: 'mechanism_cave_ruins',
        type: 'mechanism',
        label: 'Subterranean Resonance Pedestal',
        prompt: 'Activate Ancient Subterranean Mechanism',
        x: -195,
        y: caveY,
        z: -150,
        radius: 5.0,
      },
      shrinePedestal,
      true
    );

    // =========================================================================
    // 7. ANCIENT TEMPLE RUINS (185, -115) — Stepped Sun Pyramid, Idol, Puzzle & Locked Door
    // =========================================================================
    const ty = this.field.getHeight(185, -115);
    const pyramidTiers = [
      { w: 34, h: 3.5, y: 1.75 },
      { w: 26, h: 3.5, y: 5.25 },
      { w: 18, h: 3.5, y: 8.75 },
      { w: 11, h: 3.2, y: 12.1 },
    ];
    for (const tier of pyramidTiers) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(tier.w, tier.h, tier.w), stoneMossMat);
      block.position.set(185, ty + tier.y, -115);
      block.castShadow = true;
      block.receiveShadow = true;
      this.rootGroup.add(block);
    }
    // Walkable grand staircase on south face of the pyramid
    const stairs = new THREE.Mesh(new THREE.BoxGeometry(7, 1.2, 22), ancientWallMat);
    stairs.position.set(185, ty + 6.5, -101);
    stairs.rotation.x = 0.56;
    this.rootGroup.add(stairs);

    // Colonnade & Giant Stone Head Statue
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const colX = 185 + i * 7.5;
      const colZ = -89;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 8.5, 12), ancientWallMat);
      col.position.set(colX, ty + 4.25, colZ);
      col.castShadow = true;
      this.rootGroup.add(col);
      this.colliders.push({ x: colX, z: colZ, radius: 1.2, minY: ty, maxY: ty + 9 });
    }
    this.placeAsset('prop_stone_statue', 185, -115, 3.8, 0, 14.0);

    // Locked Ancient Sanctum Door (unlocked by solving Sun-Dial Puzzle or Ancient Key)
    const templeDoor = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.2, 1.1), ancientWallMat);
    templeDoor.position.set(185, ty + 2.6, -97.5);
    this.rootGroup.add(templeDoor);
    this.interactions.register(
      {
        id: 'door_temple_sanctum',
        type: 'door',
        label: 'Sealed Sun-Temple Sanctum Door',
        prompt: 'Unlock Ancient Sanctum Door (Requires Sun-Dial Alignment or Emerald Seal)',
        x: 185,
        y: ty,
        z: -96,
        radius: 5.5,
        locked: true,
        requiredItemId: 'artefact_waterfall_seal',
      },
      templeDoor,
      true
    );

    // 3-Pillar Environmental Sun-Dial Puzzle in temple courtyard
    const pillarOffsets = [
      { id: 'puzzle_temple_1', dx: -10, dz: -82, name: 'Dawn Sun-Dial Pillar' },
      { id: 'puzzle_temple_2', dx: 0, dz: -78, name: 'Zenith Sun-Dial Pillar' },
      { id: 'puzzle_temple_3', dx: 10, dz: -82, name: 'Solstice Sun-Dial Pillar' },
    ];
    for (const p of pillarOffsets) {
      const px = 185 + p.dx;
      const pz = p.dz;
      const py = this.field.getHeight(px, pz);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 1.0, 2.8, 6),
        new THREE.MeshStandardMaterial({
          map: ancientWallMat.map,
          color: 0xb9aa7d,
          emissive: 0x3a2c0a,
          emissiveIntensity: 0.35,
        })
      );
      mesh.position.set(px, py + 1.4, pz);
      mesh.castShadow = true;
      this.rootGroup.add(mesh);
      this.templePuzzlePillars.push(mesh);
      this.interactions.register(
        {
          id: p.id,
          type: 'puzzle_pillar',
          label: p.name,
          prompt: `Rotate & Align ${p.name}`,
          x: px,
          y: py,
          z: pz,
          radius: 4.5,
          payload: { puzzleGroup: 'sun_temple' },
        },
        mesh,
        true
      );
    }

    // =========================================================================
    // 8. ABANDONED RESEARCH COMPLEX (225, 105) — Helios Labs & Radio Tower
    // =========================================================================
    const ly = this.field.getHeight(225, 105);
    const labMain = new THREE.Mesh(new THREE.BoxGeometry(18, 6.2, 12), metalMat);
    labMain.position.set(225, ly + 3.1, 100);
    labMain.castShadow = true;
    labMain.receiveShadow = true;
    this.rootGroup.add(labMain);
    this.colliders.push({ x: 225, z: 100, radius: 7.5, minY: ly, maxY: ly + 7 });

    const labAnnex = new THREE.Mesh(new THREE.BoxGeometry(11, 4.8, 9), metalMat);
    labAnnex.position.set(241, ly + 2.4, 111);
    labAnnex.castShadow = true;
    this.rootGroup.add(labAnnex);
    this.colliders.push({ x: 241, z: 111, radius: 5.2, minY: ly, maxY: ly + 6 });

    // Towering Radio Communications Tower
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x8f4332, roughness: 0.65, metalness: 0.65 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.6, 36, 4, 1, true), towerMat);
    tower.position.set(214, ly + 18, 114);
    this.rootGroup.add(tower);
    this.towerBeaconBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3030 })
    );
    this.towerBeaconBulb.position.set(214, ly + 36.2, 114);
    this.rootGroup.add(this.towerBeaconBulb);
    this.towerBeacon = new THREE.PointLight(0xff3030, 3.0, 45);
    this.towerBeacon.position.copy(this.towerBeaconBulb.position);
    this.rootGroup.add(this.towerBeacon);

    this.placeAsset('ph_crate', 222, 110, 1.5, 0.2);
    this.placeAsset('ph_barrels', 228, 111, 1.3, 0.7);
    this.placeAsset('prop_lantern', 225, 108, 1.2, 0, 0.5);

    // Research Lab Security Terminal (Mission 6 / 12)
    const terminal = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 0.9), metalMat);
    terminal.position.set(225, ly + 1.05, 107.2);
    this.rootGroup.add(terminal);
    this.interactions.register(
      {
        id: 'mechanism_helios_terminal',
        type: 'mechanism',
        label: 'Project Helios Mainframe Terminal',
        prompt: 'Access Research Complex Data Logs & Restore Radio Relay',
        x: 225,
        y: ly,
        z: 108.5,
        radius: 5.0,
      },
      terminal,
      true
    );

    // =========================================================================
    // 9. MOUNTAIN WILDERNESS (15, -300) — Cliff Ladder & Scenic Zip-Line Rig!
    // =========================================================================
    const ladderX = 18;
    const ladderZ = -262;
    const ladderBot = this.field.getHeight(ladderX, ladderZ);
    const ladderTop = ladderBot + 14;
    this.placeAsset('ph_ladder', ladderX, ladderZ, 2.8, 0, 0);
    this.ladders.push({
      id: 'ladder_mountain_ridge',
      x: ladderX,
      z: ladderZ,
      bottomY: ladderBot,
      topY: ladderTop,
      facingYaw: Math.PI,
    });
    this.interactions.register({
      id: 'ladder_mountain_ridge',
      type: 'ladder',
      label: 'Expedition Cliff Ladder',
      prompt: 'Climb Cliff Ladder to Summit Ridge',
      x: ladderX,
      y: ladderBot,
      z: ladderZ,
      radius: 4.5,
    });

    // Zip-Line from Mountain Overlook (12, -282) down to River Valley Overlook (-42, -110)!
    const zipStart = new THREE.Vector3(12, this.field.getHeight(12, -282) + 3.2, -282);
    const zipEnd = new THREE.Vector3(-42, this.field.getHeight(-42, -110) + 2.5, -110);
    this.ziplines.push({ id: 'zipline_summit', start: zipStart, end: zipEnd });

    const zipTowerStart = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.5, 1.2), woodMat);
    zipTowerStart.position.set(zipStart.x, zipStart.y - 1.2, zipStart.z);
    this.rootGroup.add(zipTowerStart);
    const zipCableGeom = new THREE.BufferGeometry().setFromPoints([zipStart, zipEnd]);
    const zipCable = new THREE.Line(
      zipCableGeom,
      new THREE.LineBasicMaterial({ color: 0xdedede })
    );
    this.rootGroup.add(zipCable);
    this.interactions.register(
      {
        id: 'zipline_summit',
        type: 'zipline',
        label: 'Eagle Crest Zip-Line',
        prompt: 'Ride Zip-Line Across Waterfall Valley',
        x: zipStart.x,
        y: zipStart.y - 2.5,
        z: zipStart.z,
        radius: 5.5,
      },
      zipTowerStart,
      true
    );

    // =========================================================================
    // 10. FORBIDDEN VALLEY (85, -225) — Obsidian Ring & Heart of the Island Obelisk
    // =========================================================================
    const fvy = this.field.getHeight(85, -225);
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1e2528,
      roughness: 0.32,
      metalness: 0.45,
    });
    const coreObelisk = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.8, 18, 6), obsidianMat);
    coreObelisk.position.set(85, fvy + 9, -225);
    coreObelisk.castShadow = true;
    this.rootGroup.add(coreObelisk);
    this.colliders.push({ x: 85, z: -225, radius: 3.0, minY: fvy, maxY: fvy + 18 });

    const heartCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.4, 0),
      new THREE.MeshStandardMaterial({
        color: 0x52ffbb,
        emissive: 0x1ee89a,
        emissiveIntensity: 2.2,
        roughness: 0.12,
      })
    );
    heartCrystal.position.set(85, fvy + 20.5, -225);
    this.rootGroup.add(heartCrystal);
    this.animatedCrystals.push(heartCrystal);

    const heartLight = new THREE.PointLight(0x4dffb8, 5.0, 55);
    heartLight.position.set(85, fvy + 20, -225);
    this.rootGroup.add(heartLight);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = 85 + Math.cos(a) * 24;
      const sz = -225 + Math.sin(a) * 24;
      const sy = this.field.getHeight(sx, sz);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 11 + (i % 3) * 3, 5), obsidianMat);
      spire.position.set(sx, sy + 5, sz);
      this.rootGroup.add(spire);
    }

    this.interactions.register(
      {
        id: 'mechanism_island_heart',
        type: 'mechanism',
        label: 'Heart of the Island Obelisk',
        prompt: 'Harmonize the Forbidden Valley Obelisk',
        x: 85,
        y: fvy,
        z: -220,
        radius: 6.5,
      },
      coreObelisk,
      true
    );

    // =========================================================================
    // 11. HIDDEN ARCHAEOLOGICAL LOCATIONS (230, 245) — Star-Map Altar & Dig Site
    // =========================================================================
    const ay = this.field.getHeight(230, 245);
    const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8.8, 1.8, 12), ancientWallMat);
    altarBase.position.set(230, ay + 0.9, 245);
    altarBase.receiveShadow = true;
    this.rootGroup.add(altarBase);
    this.placeAsset('ph_vase', 226, 242, 2.2, 0.4, 0.1);
    this.placeAsset('ph_vase', 234, 247, 2.0, 1.8, 0.1);
    this.placeAsset('prop_treasure_chest', 232, 242, 1.4, -0.6, 0.9);
    this.placeAsset('prop_tent', 219, 252, 2.0, 1.1, 0.1);

    // =========================================================================
    // 12. REMOTE WILDLIFE SANCTUARY (-275, -30) — Ranger Observation Deck & Spring
    // =========================================================================
    const sy = this.field.getHeight(-254, -22);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 7), woodMat);
    deck.position.set(-254, sy + 2.6, -22);
    this.rootGroup.add(deck);
    for (const dx of [-3, 3]) {
      for (const dz of [-3, 3]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8), woodMat);
        leg.position.set(-254 + dx, sy + 1.1, -22 + dz);
        this.rootGroup.add(leg);
      }
    }
    this.addCampfire(-258, -14, 'campfire_sanctuary', 'Sanctuary Ranger Campfire');

    // =========================================================================
    // 13. NEW v2.0 AREA: EMERALD ATOLL & SUNKEN LIGHTHOUSE (160, 445) — Reachable by Boat!
    // =========================================================================
    const atollY = this.field.getHeight(160, 445);
    // Weathered Stone Lighthouse Tower with glowing Fresnel Lantern Room
    const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 19, 14), ancientWallMat);
    lhBase.position.set(160, atollY + 9.5, 445);
    lhBase.castShadow = true;
    lhBase.receiveShadow = true;
    this.rootGroup.add(lhBase);
    this.colliders.push({ x: 160, z: 445, radius: 4.5, minY: atollY, maxY: atollY + 20 });

    const lhGallery = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.6, 0.8, 14), metalMat);
    lhGallery.position.set(160, atollY + 19.2, 445);
    this.rootGroup.add(lhGallery);

    const lhLantern = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 3.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe49a, emissive: 0xffb840, emissiveIntensity: 1.5, roughness: 0.15, transparent: true, opacity: 0.88 })
    );
    lhLantern.position.set(160, atollY + 21.3, 445);
    this.rootGroup.add(lhLantern);

    const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.8, 12), metalMat);
    lhCap.position.set(160, atollY + 24.4, 445);
    this.rootGroup.add(lhCap);

    this.lighthouseBeam = new THREE.PointLight(0xffd27a, 4.5, 85);
    this.lighthouseBeam.position.set(160, atollY + 21.5, 445);
    this.rootGroup.add(this.lighthouseBeam);

    // Atoll Wooden Landing Dock & Reef Skiff
    const atollDock = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 4.2), woodMat);
    atollDock.position.set(141, WATER_LEVEL + 1.05, 428);
    this.rootGroup.add(atollDock);
    this.spawnUsableBoat('boat_atoll', 'Emerald Atoll Reef Skiff', 132, 426, -Math.PI * 0.6, 'prop_rowboat');

    // Lighthouse Fresnel Lens Mechanism (Mission 22)
    const lhConsole = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 1.2), metalMat);
    lhConsole.position.set(154, atollY + 1.0, 442);
    this.rootGroup.add(lhConsole);
    this.interactions.register(
      {
        id: 'mechanism_lighthouse_lens',
        type: 'mechanism',
        label: 'Sunken Lighthouse Fresnel Lens Mechanism',
        prompt: 'Repair & Ignite Lighthouse Lens Array',
        x: 154,
        y: atollY,
        z: 442,
        radius: 5.2,
      },
      lhConsole,
      true
    );

    // =========================================================================
    // 14. NEW v2.0 AREA: SMUGGLER'S SEA GROTTO & WESTERN ISLET (-185, 425) — Reachable by Boat!
    // =========================================================================
    const smgY = this.field.getHeight(-185, 425);
    const smgDock = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 4.2), woodMat);
    smgDock.position.set(-162, WATER_LEVEL + 1.05, 414);
    this.rootGroup.add(smgDock);

    // Sea-Cave Stone Archway & Shipwreck Vault
    const grottoArch = new THREE.Mesh(new THREE.TorusGeometry(8.5, 2.3, 8, 16, Math.PI), rockMat);
    grottoArch.position.set(-185, smgY + 0.5, 425);
    grottoArch.rotation.y = 0.5;
    grottoArch.castShadow = true;
    this.rootGroup.add(grottoArch);

    const vaultDoor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 0.9), woodMat);
    vaultDoor.position.set(-182, smgY + 2.1, 421);
    vaultDoor.rotation.y = 0.5;
    this.rootGroup.add(vaultDoor);
    this.interactions.register(
      {
        id: 'door_smuggler_vault',
        type: 'door',
        label: 'Locked Smuggler’s Shipwreck Vault',
        prompt: 'Unlock Shipwreck Vault (Requires Mariner’s Brass Sextant)',
        x: -181,
        y: smgY,
        z: 419,
        radius: 5.5,
        locked: true,
        requiredItemId: 'artefact_sextant',
      },
      vaultDoor,
      true
    );
    this.addCampfire(-174, 418, 'campfire_smuggler', 'Smuggler’s Cove Signal Fire');

    // =========================================================================
    // 15. NEW v2.0 AREA: SUNKEN CALDERA OBSERVATORY (115, -315) — 3-Ring Celestial Astrolabe!
    // =========================================================================
    const obsY = this.field.getHeight(115, -315);
    const obsRing = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.0, 1.6, 16), ancientWallMat);
    obsRing.position.set(115, obsY + 0.8, -315);
    obsRing.receiveShadow = true;
    this.rootGroup.add(obsRing);

    const astroPillars = [
      { id: 'puzzle_astrolabe_1', dx: -7.5, dz: -4, name: 'Outer Horizon Astrolabe Ring' },
      { id: 'puzzle_astrolabe_2', dx: 0, dz: 7.5, name: 'Meridian Solar Astrolabe Ring' },
      { id: 'puzzle_astrolabe_3', dx: 7.5, dz: -4, name: 'Polar Star Astrolabe Ring' },
    ];
    for (const ap of astroPillars) {
      const px = 115 + ap.dx;
      const pz = -315 + ap.dz;
      const py = this.field.getHeight(px, pz);
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.22, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xd8b15a, metalness: 0.65, roughness: 0.35, emissive: 0x3b2c0a, emissiveIntensity: 0.4 })
      );
      mesh.position.set(px, py + 2.4, pz);
      mesh.castShadow = true;
      this.rootGroup.add(mesh);
      this.interactions.register(
        {
          id: ap.id,
          type: 'puzzle_pillar',
          label: ap.name,
          prompt: `Calibrate ${ap.name}`,
          x: px,
          y: py,
          z: pz,
          radius: 4.8,
          payload: { puzzleGroup: 'celestial_astrolabe' },
        },
        mesh,
        true
      );
    }

    // =========================================================================
    // THREE MARITIME REEF SIGNAL BEACONS (Mission 29 — Boat Navigation Challenge!)
    // =========================================================================
    const reefBeacons = [
      { id: 'beacon_reef_east', label: 'Eastern Atoll Reef Beacon', x: 146, z: 432 },
      { id: 'beacon_reef_west', label: 'Western Shoals Reef Beacon', x: -168, z: 416 },
      { id: 'beacon_reef_south', label: 'Southern Channel Floating Buoy Beacon', x: 0, z: 435 },
    ];
    for (const rb of reefBeacons) {
      const rby = Math.max(WATER_LEVEL + 0.5, this.field.getHeight(rb.x, rb.z));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 3.6, 8), metalMat);
      post.position.set(rb.x, rby + 1.4, rb.z);
      this.rootGroup.add(post);
      const brazier = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffa63d, emissive: 0xff6a1a, emissiveIntensity: 1.4 })
      );
      brazier.position.set(rb.x, rby + 3.5, rb.z);
      this.rootGroup.add(brazier);
      this.interactions.register(
        {
          id: rb.id,
          type: 'survivor_beacon',
          label: rb.label,
          prompt: `Ignite ${rb.label} (Can trigger from Boat!)`,
          x: rb.x,
          y: rby,
          z: rb.z,
          radius: 9.5,
        },
        brazier,
        true
      );
    }
  }

  private buildRopeBridge(centerX: number, z: number, span: number, woodMat: THREE.Material): void {
    const deckY = WATER_LEVEL + 2.1;
    const bridgeModel = this.assets.cloneModel('prop_wooden_bridge', false);
    if (bridgeModel) {
      bridgeModel.scene.position.set(centerX, deckY - 0.5, z);
      bridgeModel.scene.scale.set(span / 8.5, 1.6, 2.2);
      this.rootGroup.add(bridgeModel.scene);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.35, 3.6), woodMat);
    deck.position.set(centerX, deckY, z);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.rootGroup.add(deck);

    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8e724b, roughness: 0.9 });
    for (const side of [-1.7, 1.7]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, span, 6), ropeMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(centerX, deckY + 1.1, z + side);
      this.rootGroup.add(rail);
    }
  }

  private spawnUsableBoat(
    id: string,
    label: string,
    x: number,
    z: number,
    yaw: number,
    assetKey: string
  ): void {
    const variant: 'rowboat' | 'canoe' = assetKey === 'prop_canoe' ? 'canoe' : 'rowboat';
    const entity = this.boatSystem.spawnBoat(id, label, x, z, yaw, variant);
    this.boats.push(entity);

    this.interactions.register(
      {
        id,
        type: 'boat',
        label,
        prompt: `Board & Row ${label}`,
        x,
        y: WATER_LEVEL + 0.5,
        z,
        radius: 6.5,
        payload: { boatId: id },
      },
      entity.root
    );
  }

  private buildCollectiblesAndResources(): void {
    // 1. All 12 Story Artefacts, Documents, Ancient Maps & Treasures
    for (const c of COLLECTIBLES) {
      const y = this.field.getHeight(c.x, c.z) + (c.yOffset ?? 0);
      const assetKey =
        c.type === 'treasure'
          ? 'prop_treasure_chest'
          : c.type === 'artefact'
            ? 'ph_vase'
            : 'prop_lantern';
      const obj = this.placeAsset(assetKey, c.x, c.z, c.type === 'artefact' ? 1.8 : 1.3, 0.5, 0.15) || new THREE.Group();
      this.interactions.register(
        {
          id: c.id,
          type: 'collectible',
          label: c.name,
          prompt: `Collect ${c.name}`,
          x: c.x,
          y,
          z: c.z,
          radius: 4.2,
          payload: { collectible: c },
        },
        obj,
        true
      );
    }

    // 2. Harvestable Survival Resources distributed across the island (Herbs, Berries, Fresh Water, Timber, Crystals)
    const rand = seededRand(448821);
    const resourceTypes = [
      { key: 'medicinal_herb', label: 'Wild Medicinal Herbs', icon: '🌿', color: 0x3bd66c },
      { key: 'jungle_berries', label: 'Tropical Forest Berries', icon: '🫐', color: 0xd94e67 },
      { key: 'hardwood_timber', label: 'Seasoned Island Timber', icon: '🪵', color: 0x9c6e42 },
      { key: 'fresh_water', label: 'Fresh Spring Water', icon: '💧', color: 0x4bc8f5 },
      { key: 'cave_crystal', label: 'Luminous Quartz Shard', icon: '💎', color: 0x4ef7ff },
    ];

    for (let i = 0; i < 65; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 35 + rand() * 365;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = this.field.getHeight(x, z);
      if (y < 1.2 || y > 48) continue;

      const rtype = resourceTypes[i % resourceTypes.length];
      const cell = this.getCellGroup(x, z);
      const node = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({
          color: rtype.color,
          emissive: rtype.color,
          emissiveIntensity: 0.28,
          roughness: 0.55,
        })
      );
      node.position.set(x, y + 0.45, z);
      node.castShadow = true;
      cell.add(node);

      this.interactions.register(
        {
          id: `res_${rtype.key}_${i}`,
          type: 'resource',
          label: rtype.label,
          prompt: `Gather ${rtype.label}`,
          x,
          y,
          z,
          radius: 3.6,
          payload: { itemId: rtype.key, itemName: rtype.label, icon: rtype.icon },
        },
        node
      );
    }
  }

  private buildForestAndRocks(): void {
    const rand = seededRand(9801337);
    const totalCandidates = Math.round(520 * Math.max(0.5, this.densityMultiplier));

    for (let i = 0; i < totalCandidates; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 425;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Avoid placing trees inside major landmark centers
      if (
        Math.hypot(x - 185, z + 115) < 34 || // Temple
        Math.hypot(x - 225, z - 105) < 32 || // Research Complex
        Math.hypot(x + 195, z + 135) < 30 || // Cave interior
        Math.hypot(x - 0, z - 335) < 22 || // Landing beach camp
        Math.hypot(x - 35, z - 165) < 18 // Camp Alpha
      ) {
        continue;
      }

      const y = this.field.getHeight(x, z);
      if (y < 0.7) continue;

      const slope = this.field.getSlope(x, z);
      const biome = this.field.getBiomeAt(x, z);
      if (rand() > biome.treeDensity * 1.15) continue;

      const cell = this.getCellGroup(x, z);
      const rotY = rand() * Math.PI * 2;

      // Choose species appropriate for biome & elevation
      if (slope > 0.30 || rand() < 0.14) {
        // Photogrammetry mossy rock / boulder
        const key = rand() < 0.55 ? 'ph_boulder' : 'ph_rock_moss';
        const s = 1.4 + rand() * 2.4;
        const obj = this.placeAsset(key, x, z, s, rotY, -0.2, cell);
        if (obj) {
          this.colliders.push({ x, z, radius: 1.1 * s * 0.55, minY: y - 1, maxY: y + 3 });
        }
        continue;
      }

      let modelKey = 'prop_oak_tree';
      let scale = 1.8 + rand() * 1.6;
      if (y < 3.4 || biome.id === 'coastal_beaches') {
        modelKey = rand() < 0.5 ? 'prop_palm_tree' : 'prop_bent_palm';
        scale = 1.9 + rand() * 1.3;
      } else if (biome.id === 'mountain_wilderness' || y > 32) {
        modelKey = 'prop_pine_tree';
        scale = 2.0 + rand() * 1.8;
      } else if (biome.id === 'ancient_jungle' || biome.id === 'forbidden_valley') {
        modelKey = rand() < 0.45 ? 'prop_willow_tree' : rand() < 0.8 ? 'prop_oak_tree' : 'prop_dead_tree';
        scale = 2.3 + rand() * 2.1;
      } else if (biome.id === 'wildlife_sanctuary' || biome.id === 'river_valley') {
        modelKey = rand() < 0.5 ? 'prop_birch_tree' : 'prop_oak_tree';
        scale = 1.9 + rand() * 1.5;
      } else {
        // Dense tropical rainforest mix
        const r = rand();
        modelKey = r < 0.35 ? 'prop_oak_tree' : r < 0.65 ? 'prop_willow_tree' : r < 0.85 ? 'prop_birch_tree' : 'prop_palm_tree';
        scale = 2.1 + rand() * 1.8;
      }

      const treeObj = this.placeAsset(modelKey, x, z, scale, rotY, -0.15, cell);
      if (treeObj) {
        this.colliders.push({ x, z, radius: 0.72, minY: y, maxY: y + 12 });
        if (this.swayMeshes.length < 180) {
          this.swayMeshes.push({ mesh: treeObj, baseRotZ: treeObj.rotation.z, phase: rand() * Math.PI * 2 });
        }
      }

      // Add Poly Haven tropical fern / shrub / pachira undergrowth next to trees
      if (rand() < 0.48) {
        const ugKey = rand() < 0.4 ? 'ph_fern' : rand() < 0.72 ? 'ph_shrub' : rand() < 0.88 ? 'ph_calathea' : 'ph_pachira';
        const ux = x + (rand() - 0.5) * 6;
        const uz = z + (rand() - 0.5) * 6;
        if (this.field.getHeight(ux, uz) > 0.8) {
          this.placeAsset(ugKey, ux, uz, ugKey === 'ph_shrub' ? 1.3 : 1.7, rand() * Math.PI * 2, 0, cell);
        }
      }
    }
  }

  private buildInstancedGrass(): void {
    const count = Math.round(3600 * Math.max(0.4, this.densityMultiplier));
    // Natural multi-blade crossed tropical grass tuft (3 angled slender blades, ~0.42m tall)
    const positions: number[] = [];
    const normals: number[] = [];
    const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
    for (const a of angles) {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const w = 0.08;
      const h = 0.42;
      const lean = 0.14;
      // Triangle blade leaning outward organically
      positions.push(
        -w * ca, 0, -w * sa,
        w * ca, 0, w * sa,
        lean * sa, h, -lean * ca
      );
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const bladeGeom = new THREE.BufferGeometry();
    bladeGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bladeGeom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    bladeGeom.computeVertexNormals();

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x4c7a34,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const inst = new THREE.InstancedMesh(bladeGeom, grassMat, count);
    inst.receiveShadow = true;

    const rand = seededRand(774123);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;

    for (let i = 0; i < count * 2 && placed < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * 410;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const y = this.field.getHeight(x, z);
      if (y < 2.2 || y > 38) continue;
      if (this.field.getSlope(x, z) > 0.28) continue;

      dummy.position.set(x, y - 0.05, z);
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
      const s = 0.7 + rand() * 1.1;
      dummy.scale.set(s, s * (0.8 + rand() * 0.8), s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);

      col.setHSL(0.24 + (rand() - 0.5) * 0.06, 0.42 + rand() * 0.16, 0.28 + rand() * 0.14);
      inst.setColorAt(placed, col);
      placed++;
    }

    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.grassMesh = inst;
    this.rootGroup.add(inst);
  }

  rotatePuzzlePillar(id: string): void {
    const entry = this.interactions.getById(id);
    if (entry?.object3D) {
      entry.object3D.rotation.y += Math.PI / 2;
      const mesh = entry.object3D as THREE.Mesh;
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissive.setHex(0xf7c95c);
        mesh.material.emissiveIntensity = 1.4;
      }
    }
  }

  update(dt: number, windTime: number, windStrength: number, playerPos: THREE.Vector3): void {
    // Cell-level LOD distance culling for mobile & desktop frame rates
    for (const cell of this.foliageCells.values()) {
      const dx = cell.userData.centerX - playerPos.x;
      const dz = cell.userData.centerZ - playerPos.z;
      cell.visible = dx * dx + dz * dz < this.cullDistance * this.cullDistance;
    }

    // Wind sway on foreground trees
    const swayAmp = 0.014 + windStrength * 0.036;
    for (let i = 0; i < this.swayMeshes.length; i++) {
      const item = this.swayMeshes[i];
      if (!item.mesh.parent?.visible) continue;
      item.mesh.rotation.z = item.baseRotZ + Math.sin(windTime * 1.8 + item.phase) * swayAmp;
    }

    // Bioluminescent cave & valley crystals gentle pulse
    for (let i = 0; i < this.animatedCrystals.length; i++) {
      const c = this.animatedCrystals[i];
      c.rotation.y += dt * 0.55;
      const mat = c.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.4 + Math.sin(windTime * 2.4 + i) * 0.5;
    }

    // Blinking Helios Radio Tower beacon
    if (this.towerBeacon && this.towerBeaconBulb) {
      const on = Math.sin(windTime * 3.5) > 0;
      this.towerBeacon.intensity = on ? 4.0 : 0.2;
      (this.towerBeaconBulb.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xff3b3b : 0x5a1010);
    }

    // Pulse Emerald Atoll Lighthouse lantern
    if (this.lighthouseBeam) {
      this.lighthouseBeam.intensity = 3.8 + Math.sin(windTime * 2.2) * 1.4;
    }

    // Keep interactable coordinates synced to live moving boats so players can always re-board wherever they docked!
    for (const b of this.boats) {
      const entry = this.interactions.getById(b.id);
      if (entry) {
        entry.data.x = b.position.x;
        entry.data.y = WATER_LEVEL + 0.5;
        entry.data.z = b.position.z;
      }
    }
  }
}
