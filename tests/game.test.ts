import { describe, it, expect, beforeEach } from 'vitest';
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

// Simple in-memory localStorage mock for Node Vitest environment
class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string) { return this.store.get(k) ?? null; }
  setItem(k: string, v: string) { this.store.set(k, v); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}

(globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();

describe('LOST WORLD: THE FORBIDDEN ISLAND — Core Systems Verification', () => {
  const field = new IslandTerrainField(9802026);

  it('defines all 12 interconnected island biomes with valid terrain & landmarks', () => {
    expect(BIOME_LIST.length).toBe(12);
    for (const biome of BIOME_LIST) {
      const h = field.getHeight(biome.center.x, biome.center.z);
      expect(Number.isFinite(h)).toBe(true);
      expect(biome.name.length).toBeGreaterThan(3);
      expect(biome.landmarkName.length).toBeGreaterThan(3);
    }
    // Mountain peak should rise well above coastal landing beach
    const beachH = field.getHeight(BIOMES.coastal_beaches.center.x, BIOMES.coastal_beaches.center.z);
    const summitH = field.getHeight(BIOMES.mountain_wilderness.center.x, BIOMES.mountain_wilderness.center.z);
    expect(summitH).toBeGreaterThan(beachH + 35);
    // River center should be carved below water level
    const riverX = field.getRiverCenterX(50);
    expect(field.getHeight(riverX, 50)).toBeLessThan(WATER_LEVEL);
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

  it('implements all 20 story campaign missions with real objectives and rewards', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(20);
    const ids = CAMPAIGN_MISSIONS.map((m) => m.id);
    expect(ids).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const m of CAMPAIGN_MISSIONS) {
      expect(m.briefing.length).toBeGreaterThan(20);
      expect(m.objectives.length).toBeGreaterThan(0);
      expect(m.rewards.xp).toBeGreaterThan(0);
    }
  });

  it('progresses missions, awards XP, solves puzzles, and unlocks subsequent missions', () => {
    const bus = new EventBus();
    const survival = new SurvivalSystem(bus);
    const scene = new THREE.Scene();
    const mm = new MissionManager(scene, bus, survival, field);

    expect(mm.currentMissionId).toBe(1);
    mm.onItemCollected('doc_manifest');
    mm.onInteract('beacon_coastal_extract');
    expect(mm.completedMissionIds.has(1)).toBe(true);
    expect(mm.currentMissionId).toBe(2);
    expect(survival.stats.xp).toBe(120);

    // Test Mission 11 Sun-Dial 3-Pillar Environmental Puzzle
    mm.selectMission(11);
    mm.onPuzzleStep('sun_temple', 'puzzle_temple_1');
    mm.onPuzzleStep('sun_temple', 'puzzle_temple_2');
    const finalStep = mm.onPuzzleStep('sun_temple', 'puzzle_temple_3');
    expect(finalStep.solved).toBe(true);
    mm.onInteract('door_temple_sanctum');
    expect(mm.completedMissionIds.has(11)).toBe(true);
  });

  it('supports survival stats, crafting recipes, consumables, and backpack upgrades', () => {
    const bus = new EventBus();
    const survival = new SurvivalSystem(bus);

    expect(CRAFTING_RECIPES.length).toBeGreaterThanOrEqual(7);
    expect(survival.canCraft('craft_bandage')).toBe(true);
    const crafted = survival.craft('craft_bandage');
    expect(crafted.ok).toBe(true);

    survival.applyDamage(35);
    expect(survival.stats.health).toBe(65);
    const healed = survival.useConsumable('herbal_bandage');
    expect(healed).toBe(true);
    expect(survival.stats.health).toBe(100);

    // Test backpack upgrade recipe
    survival.addItem({ id: 'medicinal_herb', name: 'Herbs', category: 'resource', description: '', icon: '🌿' }, 2);
    const upgraded = survival.craft('craft_pack_upgrade');
    expect(upgraded.ok).toBe(true);
    expect(survival.stats.backpackLevel).toBe(2);
    expect(survival.stats.maxStamina).toBe(130);
  });

  it('persists save slots and settings cleanly across restarts', () => {
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.clear();
    const saves = new SaveSystem();

    const settings = getDefaultSettings();
    settings.graphics = getPresetGraphics('ultra');
    settings.audio.masterVolume = 0.65;
    saves.saveSettings(settings);

    const reloadedSettings = saves.loadSettings();
    expect(reloadedSettings.graphics.preset).toBe('ultra');
    expect(reloadedSettings.audio.masterVolume).toBe(0.65);

    const saved = saves.saveSlot('slot_1', {
      version: 1,
      slotId: 'slot_1',
      savedAt: new Date().toISOString(),
      playTimeSeconds: 420,
      playerPosition: { x: 35, y: 12, z: 165, yaw: 1.5 },
      stats: {
        health: 95, maxHealth: 100, stamina: 88, maxStamina: 100,
        hunger: 80, hydration: 78, xp: 520, backpackLevel: 1,
        hasTorch: true, hasClimbingGear: false, hasAncientKey: true, hasResearchKeycard: false,
      },
      currentMissionId: 6,
      completedMissionIds: [1, 2, 3, 4, 5],
      objectiveProgress: {},
      discoveredBiomes: ['coastal_beaches', 'tropical_rainforest', 'river_valley'],
      collectedIds: ['doc_manifest', 'doc_camp_log'],
      unlockedDoorIds: [],
      solvedPuzzleIds: [],
      inventory: [],
      timeOfDay: 14.2,
      weather: 'rain',
    });
    expect(saved).toBe(true);
    const loaded = saves.loadSlot('slot_1');
    expect(loaded).not.toBeNull();
    expect(loaded?.currentMissionId).toBe(6);
    expect(loaded?.discoveredBiomes.length).toBe(3);
    expect(loaded?.weather).toBe('rain');
  });

  it('verifies every asset in public/assets/manifest.json actually exists on disk and is non-empty', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      totalFiles: number;
      totalBytes: number;
      assets: { path: string; bytes: number }[];
    };
    expect(manifest.totalFiles).toBeGreaterThan(100);
    expect(manifest.totalBytes).toBeGreaterThan(30 * 1024 * 1024);
    for (const a of manifest.assets) {
      const full = path.resolve(process.cwd(), a.path);
      expect(fs.existsSync(full)).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(256);
    }
    expect(COLLECTIBLES.length).toBe(12);
  });
});
