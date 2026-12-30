import { createNoise2D } from 'simplex-noise';
import { BiomeDefinition, BiomeId } from '../core/types';
import { BIOMES, BIOME_LIST, WATER_LEVEL } from './BiomeData';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class IslandTerrainField {
  private noiseA: (x: number, y: number) => number;
  private noiseB: (x: number, y: number) => number;
  private noiseDetail: (x: number, y: number) => number;

  constructor(seed = 9802026) {
    this.noiseA = createNoise2D(mulberry32(seed));
    this.noiseB = createNoise2D(mulberry32(seed + 1337));
    this.noiseDetail = createNoise2D(mulberry32(seed + 7919));
  }

  private fbm(x: number, z: number, octaves = 4): number {
    let val = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      val += this.noiseA(x * freq, z * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.05;
    }
    return val / norm;
  }

  /**
   * Computes center X of the winding island river at a given Z coordinate (-145 .. 380).
   */
  getRiverCenterX(z: number): number {
    return -58 + Math.sin(z * 0.011) * 42 + Math.cos(z * 0.0055) * 18;
  }

  /**
   * Signed distance to the river centerline, plus width for river valley carving.
   */
  getRiverFactor(x: number, z: number): { dist: number; width: number; inRiverRange: boolean } {
    if (z < -150 || z > 420) {
      return { dist: 999, width: 16, inRiverRange: false };
    }
    const cx = this.getRiverCenterX(z);
    // River widens into a plunge pool at the waterfall (-140) and estuary near coast (320+)
    let width = 16;
    if (z < -105) {
      width = 28; // waterfall plunge lagoon
    } else if (z > 260) {
      width = 16 + ((z - 260) / 140) * 26;
    }
    return { dist: Math.abs(x - cx), width, inRiverRange: true };
  }

  /**
   * Main deterministic terrain elevation function (meters).
   * Water level is 0.0m. Negative = underwater ocean/riverbed.
   */
  getHeight(x: number, z: number): number {
    const distFromCenter = Math.hypot(x * 0.96, z * 0.94);

    // Organic coastline distortion
    const coastWarp = this.noiseB(x * 0.0032, z * 0.0032) * 58 + this.noiseDetail(x * 0.009, z * 0.009) * 18;
    const effectiveRadius = 430 + coastWarp;

    // Offshore coastal islets in the south-east (Emerald Atoll) & south-west (Smuggler's Cove)
    const islet1Dist = Math.hypot(x - 160, z - 445);
    const islet2Dist = Math.hypot(x + 185, z - 425);
    let isletBoost = 0;
    if (islet1Dist < 78) {
      const t = Math.cos((islet1Dist / 78) * Math.PI * 0.5);
      isletBoost = Math.max(isletBoost, t * t * 24.0);
    }
    if (islet2Dist < 74) {
      const t = Math.cos((islet2Dist / 74) * Math.PI * 0.5);
      isletBoost = Math.max(isletBoost, t * t * 23.0);
    }

    // Base island radial mask (0 at ocean floor, 1 inland)
    let islandMask = 1.0 - Math.max(0, (distFromCenter - (effectiveRadius - 110)) / 135);
    islandMask = Math.max(0, Math.min(1, islandMask));
    // Smoothstep
    islandMask = islandMask * islandMask * (3 - 2 * islandMask);

    // Ocean floor baseline (-14m) rising to gentle tropical terrain
    const oceanFloor = -13.5 + this.fbm(x * 0.004, z * 0.004, 2) * 3.5;

    // Rolling hills & tropical topography
    const baseHills = 10 + this.fbm(x * 0.0035, z * 0.0035, 4) * 20 + this.noiseDetail(x * 0.015, z * 0.015) * 2.2;

    // Northern Mountain Wilderness peak (centered around x=15, z=-300)
    const mtnDist = Math.hypot((x - 15) * 0.85, (z + 300) * 1.0);
    const mtnRidge = Math.max(0, 1 - mtnDist / 185);
    const mtnHeight = mtnRidge * mtnRidge * (58 + this.fbm(x * 0.012, z * 0.012, 3) * 16);

    // Waterfall cliff shelf directly north of Waterfall Territory (z < -155 near x=-30)
    const wfDistX = Math.abs(x + 30);
    let waterfallCliff = 0;
    if (wfDistX < 95 && z < -135 && z > -245) {
      const shelfBlend = Math.max(0, Math.min(1, (-135 - z) / 26));
      const xBlend = Math.max(0, 1 - wfDistX / 95);
      waterfallCliff = shelfBlend * shelfBlend * (3 - 2 * shelfBlend) * xBlend * 32;
    }

    // Forbidden Valley dramatic caldera basin surrounded by rim cliffs (x=85, z=-225)
    const fvDist = Math.hypot(x - 85, z + 225);
    let forbiddenMod = 0;
    if (fvDist < 120) {
      const rim = Math.exp(-Math.pow((fvDist - 85) / 24, 2)) * 22;
      const bowl = fvDist < 65 ? -10 * (1 - fvDist / 65) : 0;
      forbiddenMod = rim + bowl;
    }

    // Ancient Temple plateau (x=185, z=-115) — flattened architectural terrace
    const templeDist = Math.hypot(x - 185, z + 115);
    let h = oceanFloor * (1 - islandMask) + (baseHills + mtnHeight + waterfallCliff + forbiddenMod) * islandMask + isletBoost;

    if (templeDist < 62) {
      const t = Math.max(0, Math.min(1, (62 - templeDist) / 26));
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + 21.5 * smooth;
    }

    // Abandoned Research Complex leveled clearing (x=225, z=105)
    const labDist = Math.hypot(x - 225, z - 105);
    if (labDist < 58) {
      const t = Math.max(0, Math.min(1, (58 - labDist) / 24));
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + 14.5 * smooth;
    }

    // Wildlife Sanctuary gentle meadow & spring lagoon (x=-275, z=-30)
    const sancDist = Math.hypot(x + 275, z + 30);
    if (sancDist < 85) {
      const t = Math.max(0, Math.min(1, (85 - sancDist) / 34));
      const smooth = t * t * (3 - 2 * t);
      const springPool = sancDist < 24 ? -2.2 * (1 - sancDist / 24) : 0;
      h = h * (1 - smooth) + (7.5 + springPool) * smooth;
    }

    // Underground Cave chasm entrance depression (x=-195, z=-135)
    const caveDist = Math.hypot(x + 195, z + 135);
    if (caveDist < 55) {
      const t = Math.max(0, Math.min(1, (55 - caveDist) / 25));
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) + 6.5 * smooth;
    }

    // Coastal Landing Cove gentle beach slope (x=0, z=335)
    const coveDist = Math.hypot((x - 0) * 0.8, z - 340);
    if (coveDist < 80) {
      const t = Math.max(0, Math.min(1, (80 - coveDist) / 36));
      const smooth = t * t * (3 - 2 * t);
      const beachSlope = Math.max(-3.5, (365 - z) * 0.14);
      h = h * (1 - smooth) + beachSlope * smooth;
    }

    // Carve River Valley channel & Waterfall Plunge Pool
    const rf = this.getRiverFactor(x, z);
    if (rf.inRiverRange && rf.dist < rf.width * 2.2) {
      const bankT = Math.max(0, 1 - rf.dist / (rf.width * 2.2));
      const bankSmooth = bankT * bankT * (3 - 2 * bankT);
      // River surface stays right around WATER_LEVEL + 0.15m so boats can seamlessly navigate from sea to falls!
      const riverbedDepth = -2.4 - (rf.dist < rf.width * 0.6 ? 1.2 : 0);
      h = h * (1 - bankSmooth) + riverbedDepth * bankSmooth;
    }

    return h;
  }

  getNormal(x: number, z: number): { x: number; y: number; z: number } {
    const eps = 1.2;
    const hL = this.getHeight(x - eps, z);
    const hR = this.getHeight(x + eps, z);
    const hD = this.getHeight(x, z - eps);
    const hU = this.getHeight(x, z + eps);
    const nx = hL - hR;
    const ny = 2 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  getSlope(x: number, z: number): number {
    const n = this.getNormal(x, z);
    return 1 - Math.max(0, Math.min(1, n.y));
  }

  isUnderwater(x: number, z: number): boolean {
    return this.getHeight(x, z) < WATER_LEVEL - 0.15;
  }

  getBiomeAt(x: number, z: number): BiomeDefinition {
    let best: BiomeDefinition = BIOMES.tropical_rainforest;
    let bestScore = Infinity;

    for (const biome of BIOME_LIST) {
      const d = Math.hypot(x - biome.center.x, z - biome.center.z) / biome.radius;
      if (d < bestScore) {
        bestScore = d;
        best = biome;
      }
    }

    // Override immediate beaches near coastline
    const h = this.getHeight(x, z);
    if (h < 2.2 && Math.hypot(x, z) > 295) {
      return BIOMES.coastal_beaches;
    }
    return best;
  }

  getBiomeIdAt(x: number, z: number): BiomeId {
    return this.getBiomeAt(x, z).id;
  }

  getSurfaceMaterialType(x: number, z: number): 'grass' | 'sand' | 'rock' | 'water' | 'wood' {
    const h = this.getHeight(x, z);
    if (h < WATER_LEVEL + 0.1) return 'water';
    if (h < 2.4) return 'sand';
    const slope = this.getSlope(x, z);
    if (slope > 0.28 || h > 36) return 'rock';
    const biome = this.getBiomeIdAt(x, z);
    if (biome === 'underground_caves' || biome === 'ancient_temple_ruins') return 'rock';
    return 'grass';
  }
}
