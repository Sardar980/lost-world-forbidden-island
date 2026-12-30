import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { IslandTerrainField } from './IslandNoise';
import { ISLAND_HALF_SIZE, WATER_LEVEL } from './BiomeData';

const CHUNK_SIZE = 100;
const CHUNKS_PER_SIDE = 12; // 12 * 100 = 1200m world

interface TerrainChunk {
  cx: number;
  cz: number;
  key: string;
  centerX: number;
  centerZ: number;
  lod: number; // 0 = high (32), 1 = med (16), 2 = low (8)
  mesh: THREE.Mesh;
}

export class TerrainChunkManager {
  private scene: THREE.Scene;
  private field: IslandTerrainField;
  private assets: AssetManager;
  private chunks = new Map<string, TerrainChunk>();
  private group = new THREE.Group();
  private material: THREE.MeshStandardMaterial;
  private drawDistance = 560;
  private lastPlayerChunkX = Number.NaN;
  private lastPlayerChunkZ = Number.NaN;

  constructor(scene: THREE.Scene, field: IslandTerrainField, assets: AssetManager) {
    this.scene = scene;
    this.field = field;
    this.assets = assets;
    this.group.name = 'TerrainChunks';
    this.scene.add(this.group);

    this.material = this.createTerrainMaterial();
  }

  private createTerrainMaterial(): THREE.MeshStandardMaterial {
    const grassSet = this.assets.getPBRSet('aerial_grass_rock');
    const mudSet = this.assets.getPBRSet('brown_mud_leaves_01');
    const activeSet = grassSet || mudSet;

    if (activeSet) {
      activeSet.map.repeat.set(9, 9);
      activeSet.normalMap.repeat.set(9, 9);
      activeSet.roughnessMap.repeat.set(9, 9);
    }

    return new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: activeSet?.map ?? null,
      normalMap: activeSet?.normalMap ?? null,
      normalScale: new THREE.Vector2(1.42, 1.42),
      roughnessMap: activeSet?.roughnessMap ?? null,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.72,
    });
  }

  setDrawDistance(dist: number): void {
    this.drawDistance = Math.max(240, dist);
    this.lastPlayerChunkX = Number.NaN;
  }

  private computeVertexColor(x: number, y: number, z: number, slope: number, out: THREE.Color): void {
    // Rich biome-aware PBR vertex tinting with realistic wet-shoreline transition
    if (y < WATER_LEVEL - 0.6) {
      // Deep turquoise seabed / river silt
      out.setRGB(0.24, 0.38, 0.36);
      return;
    }
    if (y < WATER_LEVEL + 0.55) {
      // Wet darkened tidal sand / river bank
      const wt = Math.max(0, Math.min(1, (y + 0.6) / 1.15));
      out.setRGB(0.46 + wt * 0.28, 0.43 + wt * 0.24, 0.32 + wt * 0.17);
      return;
    }
    if (y < 2.65) {
      // Sun-bleached tropical beach sand blending softly into grass line
      const t = Math.max(0, Math.min(1, (y - 0.55) / 2.1));
      out.setRGB(0.84 + t * 0.14, 0.77 + t * 0.12, 0.57 + t * 0.06);
      return;
    }
    if (slope > 0.28 || y > 38) {
      // Exposed basalt/granite mountain cliff rock
      const highAlt = y > 54 ? Math.min(0.24, (y - 54) / 32) : 0;
      out.setRGB(0.48 + highAlt, 0.48 + highAlt, 0.47 + highAlt);
      return;
    }

    const biome = this.field.getBiomeIdAt(x, z);
    switch (biome) {
      case 'ancient_jungle':
        out.setRGB(0.38, 0.58, 0.32);
        break;
      case 'tropical_rainforest':
        out.setRGB(0.48, 0.74, 0.38);
        break;
      case 'wildlife_sanctuary':
        out.setRGB(0.62, 0.86, 0.42);
        break;
      case 'underground_caves':
        out.setRGB(0.36, 0.42, 0.45);
        break;
      case 'ancient_temple_ruins':
        out.setRGB(0.72, 0.68, 0.52);
        break;
      case 'abandoned_research_complex':
        out.setRGB(0.58, 0.63, 0.52);
        break;
      case 'forbidden_valley':
        out.setRGB(0.38, 0.45, 0.39);
        break;
      case 'hidden_archaeology':
        out.setRGB(0.82, 0.74, 0.55);
        break;
      case 'mountain_wilderness':
        out.setRGB(0.52, 0.57, 0.50);
        break;
      case 'waterfall_territory':
        out.setRGB(0.44, 0.72, 0.48);
        break;
      default:
        out.setRGB(0.56, 0.76, 0.44);
        break;
    }

    // Subtle organic hillside rock strata on medium slopes
    if (slope > 0.14) {
      const rockT = Math.min(1, (slope - 0.14) / 0.15);
      out.lerp(new THREE.Color(0.50, 0.49, 0.46), rockT * 0.85);
    }
  }

  private buildChunkGeometry(cx: number, cz: number, segments: number): THREE.BufferGeometry {
    const geom = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    const norm = geom.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const originX = -ISLAND_HALF_SIZE + cx * CHUNK_SIZE + CHUNK_SIZE * 0.5;
    const originZ = -ISLAND_HALF_SIZE + cz * CHUNK_SIZE + CHUNK_SIZE * 0.5;
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = originX + lx;
      const wz = originZ + lz;
      const wy = this.field.getHeight(wx, wz);

      pos.setY(i, wy);
      const n = this.field.getNormal(wx, wz);
      norm.setXYZ(i, n.x, n.y, n.z);

      const slope = 1 - Math.max(0, Math.min(1, n.y));
      this.computeVertexColor(wx, wy, wz, slope, col);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeBoundingSphere();
    return geom;
  }

  private lodToSegments(lod: number): number {
    if (lod === 0) return 24;
    if (lod === 1) return 12;
    return 6;
  }

  /**
   * Streams terrain chunks around player position and upgrades/downgrades LOD dynamically.
   */
  update(playerX: number, playerZ: number): void {
    const pcx = Math.floor((playerX + ISLAND_HALF_SIZE) / CHUNK_SIZE);
    const pcz = Math.floor((playerZ + ISLAND_HALF_SIZE) / CHUNK_SIZE);

    if (pcx === this.lastPlayerChunkX && pcz === this.lastPlayerChunkZ && this.chunks.size > 0) {
      return;
    }
    this.lastPlayerChunkX = pcx;
    this.lastPlayerChunkZ = pcz;

    const needed = new Set<string>();
    const maxDist = Math.min(460, this.drawDistance);

    for (let cz = 0; cz < CHUNKS_PER_SIDE; cz++) {
      for (let cx = 0; cx < CHUNKS_PER_SIDE; cx++) {
        const centerX = -ISLAND_HALF_SIZE + cx * CHUNK_SIZE + CHUNK_SIZE * 0.5;
        const centerZ = -ISLAND_HALF_SIZE + cz * CHUNK_SIZE + CHUNK_SIZE * 0.5;
        const dist = Math.hypot(centerX - playerX, centerZ - playerZ);

        if (dist > maxDist) continue;

        const key = `${cx},${cz}`;
        needed.add(key);

        const targetLod = dist < 145 ? 0 : dist < 275 ? 1 : 2;
        const existing = this.chunks.get(key);

        if (!existing) {
          const geom = this.buildChunkGeometry(cx, cz, this.lodToSegments(targetLod));
          const mesh = new THREE.Mesh(geom, this.material);
          mesh.position.set(centerX, 0, centerZ);
          mesh.receiveShadow = true;
          mesh.castShadow = targetLod === 0;
          this.group.add(mesh);
          this.chunks.set(key, { cx, cz, key, centerX, centerZ, lod: targetLod, mesh });
        } else if (existing.lod !== targetLod) {
          existing.mesh.geometry.dispose();
          existing.mesh.geometry = this.buildChunkGeometry(cx, cz, this.lodToSegments(targetLod));
          existing.mesh.castShadow = targetLod === 0;
          existing.lod = targetLod;
        }
      }
    }

    // Unload out-of-range chunks to free GPU buffers
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.group.remove(chunk.mesh);
        chunk.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }

  getActiveChunkCount(): number {
    return this.chunks.size;
  }

  dispose(): void {
    for (const chunk of this.chunks.values()) {
      chunk.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.material.dispose();
  }
}
