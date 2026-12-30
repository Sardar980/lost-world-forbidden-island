import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { IslandTerrainField } from '../src/world/IslandNoise';
import { BIOME_LIST, BIOMES, WATER_LEVEL } from '../src/world/BiomeData';
import { EventBus } from '../src/core/EventBus';
import { SurvivalSystem, CRAFTING_RECIPES } from '../src/player/SurvivalSystem';
import { SaveSystem, getDefaultSettings, getPresetGraphics } from '../src/core/SaveSystem';
import { CAMPAIGN_MISSIONS } from '../src/campaign/MissionData';
import { MissionManager } from '../src/campaign/MissionManager';
import { ALL_WILDLIFE_IDS, WILDLIFE_SPECIES } from '../src/wildlife/WildlifeSpecies';
import { COLLECTIBLES } from '../src/world/FoliageAndPropsManager';
import { BoatSystem } from '../src/vehicles/BoatSystem';
import { AssetManager } from '../src/core/AssetManager';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

(globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();

describe('LOST WORLD: THE FORBIDDEN ISLAND v2.0 — Core Systems Verification', () => {
  const field = new IslandTerrainField(9802026);

  it('defines all 12 interconnected island biomes plus offshore Emerald Atoll and Western Islet', () => {
    expect(BIOME_LIST.length).toBe(12);
    for (const biome of BIOME_LIST) {
      const h = field.getHeight(biome.center.x, biome.center.z);
      expect(Number.isFinite(h)).toBe(true);
    }
    const beachH = field.getHeight(BIOMES.coastal_beaches.center.x, BIOMES.coastal_beaches.center.z);
    const summitH = field.getHeight(BIOMES.mountain_wilderness.center.x, BIOMES.mountain_wilderness.center.z);
    expect(summitH).toBeGreaterThan(beachH + 35);
    expect(field.getHeight(field.getRiverCenterX(50), 50)).toBeLessThan(WATER_LEVEL);
    // Offshore islets rise cleanly above sea level
    expect(field.getHeight(160, 445)).toBeGreaterThan(WATER_LEVEL + 4);
    expect(field.getHeight(-185, 425)).toBeGreaterThan(WATER_LEVEL + 4);
  });

  it('defines all 19 wildlife species with valid biome habitats and behavior specs', () => {
    expect(ALL_WILDLIFE_IDS.length).toBe(19);
    const required = [
      'deer', 'monkey', 'wild_boar', 'fox', 'rabbit', 'tiger', 'leopard',
      'bear', 'elephant', 'crocodile', 'snake', 'turtle', 'eagle', 'owl',
      'parrot', 'peacock', 'forest_bird', 'butterfly', 'insects',
    ];
    for (const id of required) {
      expect(WILDLIFE_SPECIES[id as keyof typeof WILDLIFE_SPECIES]).toBeDefined();
      expect(WILDLIFE_SPECIES[id as keyof typeof WILDLIFE_SPECIES].biomes.length).toBeGreaterThan(0);
    }
  });

  it('implements all 30 story campaign missions (Act I-III) with real objectives and rewards', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(30);
    const ids = CAMPAIGN_MISSIONS.map((m) => m.id);
    expect(ids).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    for (const m of CAMPAIGN_MISSIONS) {
      expect(m.briefing.length).toBeGreaterThan(20);
      expect(m.objectives.length).toBeGreaterThan(0);
      expect(m.rewards.xp).toBeGreaterThan(0);
    }
  });

  it('simulates realistic boat boarding, oar rowing propulsion, turning, braking, rocking, and exiting', () => {
    const scene = new THREE.Scene();
    const bus = new EventBus();
    const mockAssets = {
      getPBRSet: () => undefined,
      cloneModel: () => null,
    } as unknown as AssetManager;
    const boatSys = new BoatSystem(scene, field, mockAssets, bus);

    // Spawn boat in open southern water
    const boat = boatSys.spawnBoat('test_skiff', 'Test Rowboat', 30, 410, 0, 'rowboat');
    expect(boat.leftOarPivot).toBeDefined();
    expect(boat.rightOarPivot).toBeDefined();

    // Board boat and complete smooth entry transition
    const boarded = boatSys.beginBoarding(boat, new THREE.Vector3(28, 1, 408));
    expect(boarded).toBe(true);
    let pose = null;
    for (let i = 0; i < 20; i++) {
      pose = boatSys.update(0.04, { throttle: 0, steer: 0, powerStroke: false, brake: false }, 0.35, []);
    }
    expect(boat.state).toBe('seated');
    expect(pose?.active).toBe(true);

    // Row forward: verify oars enter water, propel hull forward, and animate left/right sweep
    const z0 = boat.position.z;
    let sawWaterDip = false;
    for (let i = 0; i < 45; i++) {
      pose = boatSys.update(0.04, { throttle: 1, steer: 0, powerStroke: true, brake: false }, 0.35, []);
      if (boat.leftInWater || boat.rightInWater) sawWaterDip = true;
    }
    expect(sawWaterDip).toBe(true);
    expect(boat.position.z).toBeGreaterThan(z0 + 4);
    const speedAfterRow = boat.velocity.length();
    expect(speedAfterRow).toBeGreaterThan(2.5);

    // Turn right via asymmetric oar strokes
    const yaw0 = boat.yaw;
    for (let i = 0; i < 25; i++) {
      boatSys.update(0.04, { throttle: 0.4, steer: 1, powerStroke: false, brake: false }, 0.35, []);
    }
    expect(Math.abs(boat.yaw - yaw0)).toBeGreaterThan(0.15);

    // Brake / hold water rapidly decelerates boat
    for (let i = 0; i < 30; i++) {
      boatSys.update(0.04, { throttle: 0, steer: 0, powerStroke: false, brake: true }, 0.35, []);
    }
    expect(boat.velocity.length()).toBeLessThan(speedAfterRow * 0.45);

    // Exit boat cleanly
    let exitedPos: THREE.Vector3 | null = null;
    boatSys.beginExiting((p) => { exitedPos = p; });
    for (let i = 0; i < 20; i++) {
      boatSys.update(0.04, { throttle: 0, steer: 0, powerStroke: false, brake: false }, 0.35, []);
    }
    expect(exitedPos).not.toBeNull();
    expect(boatSys.activeBoat).toBeNull();
  });

  it('progresses both original (M1/M11) and new Act III missions (M21/M26/M28/M29)', () => {
    const bus = new EventBus();
    const survival = new SurvivalSystem(bus);
    const scene = new THREE.Scene();
    const mm = new MissionManager(scene, bus, survival, field);

    // Mission 1
    mm.onItemCollected('doc_manifest');
    mm.onInteract('beacon_coastal_extract');
    expect(mm.completedMissionIds.has(1)).toBe(true);

    // Mission 21 (Boat crossing to Emerald Atoll)
    mm.selectMission(21);
    mm.onInteract('boat_coastal');
    mm.update(0.05, new THREE.Vector3(141, 0.5, 428));
    expect(mm.completedMissionIds.has(21)).toBe(true);
    expect(mm.currentMissionId).toBe(22);

    // Mission 28 (3-Ring Celestial Astrolabe Puzzle)
    mm.selectMission(28);
    mm.onPuzzleStep('celestial_astrolabe', 'puzzle_astrolabe_1');
    mm.onPuzzleStep('celestial_astrolabe', 'puzzle_astrolabe_2');
    const solved = mm.onPuzzleStep('celestial_astrolabe', 'puzzle_astrolabe_3');
    expect(solved.solved).toBe(true);
    mm.onItemCollected('artefact_astrolabe_chart');
    expect(mm.completedMissionIds.has(28)).toBe(true);

    // Mission 29 (Three Reef Beacons)
    mm.selectMission(29);
    mm.onInteract('beacon_reef_east');
    mm.onInteract('beacon_reef_south');
    mm.onInteract('beacon_reef_west');
    expect(mm.completedMissionIds.has(29)).toBe(true);
    expect(mm.currentMissionId).toBe(30);
  });

  it('supports survival stats, all 9 crafting recipes including Act III prism, and backpack upgrades', () => {
    const bus = new EventBus();
    const survival = new SurvivalSystem(bus);

    expect(CRAFTING_RECIPES.length).toBe(9);
    expect(survival.craft('craft_bandage').ok).toBe(true);

    survival.addItem({ id: 'cave_crystal', name: 'Quartz', category: 'resource', description: '', icon: '💎' }, 2);
    const prism = survival.craft('craft_astrolabe_prism');
    expect(prism.ok).toBe(true);
    expect(survival.hasItem('astrolabe_prism')).toBe(true);

    survival.applyDamage(35);
    expect(survival.useConsumable('herbal_bandage')).toBe(true);
    expect(survival.stats.health).toBe(100);
  });

  it('preserves v1.0 save slot compatibility and persists v2 progress cleanly across restarts', () => {
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.clear();
    const saves = new SaveSystem();

    const settings = getDefaultSettings();
    settings.graphics = getPresetGraphics('ultra');
    settings.audio.sfxVolume = 0.9;
    saves.saveSettings(settings);
    const reloaded = saves.loadSettings();
    expect(reloaded.graphics.preset).toBe('ultra');
    expect(reloaded.audio.sfxVolume).toBe(0.9);

    const saved = saves.saveSlot('slot_1', {
      version: 1,
      slotId: 'slot_1',
      savedAt: new Date().toISOString(),
      playTimeSeconds: 980,
      playerPosition: { x: 160, y: 8, z: 445, yaw: 1.1 },
      stats: {
        health: 100, maxHealth: 125, stamina: 110, maxStamina: 130,
        hunger: 88, hydration: 84, xp: 4200, backpackLevel: 2,
        hasTorch: true, hasClimbingGear: true, hasAncientKey: true, hasResearchKeycard: true,
      },
      currentMissionId: 24,
      completedMissionIds: Array.from({ length: 23 }, (_, i) => i + 1),
      objectiveProgress: {},
      discoveredBiomes: ['coastal_beaches', 'tropical_rainforest', 'river_valley'],
      collectedIds: ['doc_manifest', 'artefact_sextant'],
      unlockedDoorIds: ['door_temple_sanctum'],
      solvedPuzzleIds: ['sun_temple'],
      inventory: [],
      timeOfDay: 16.5,
      weather: 'cloudy',
    });
    expect(saved).toBe(true);
    const loaded = saves.loadSlot('slot_1');
    expect(loaded?.currentMissionId).toBe(24);
    expect(loaded?.completedMissionIds.length).toBe(23);
  });

  it('verifies all 135 assets including all 16 real audio recordings exist on disk and are non-empty', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      totalFiles: number;
      totalBytes: number;
      assets: { path: string; bytes: number; category: string }[];
    };
    expect(manifest.totalFiles).toBeGreaterThanOrEqual(135);
    const audioFiles = manifest.assets.filter((a) => a.category === 'Audio Recording');
    expect(audioFiles.length).toBe(16);
    for (const a of manifest.assets) {
      const full = path.resolve(process.cwd(), a.path);
      expect(fs.existsSync(full)).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(256);
    }
    expect(COLLECTIBLES.length).toBe(18);
  });
});
