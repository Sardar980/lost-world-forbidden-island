import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface PBRTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface LoadedModelAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  private gltfLoader = new GLTFLoader();
  private rgbeLoader = new RGBELoader();
  private textureLoader = new THREE.TextureLoader();

  private models = new Map<string, LoadedModelAsset>();
  private textureSets = new Map<string, PBRTextureSet>();
  private envTextures = new Map<string, THREE.Texture>();

  private renderer: THREE.WebGLRenderer;
  private pmremGenerator: THREE.PMREMGenerator;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();
  }

  async preloadCoreAssets(onProgress?: (pct: number, label: string) => void): Promise<void> {
    const pbrIds = [
      'aerial_grass_rock',
      'brown_mud_leaves_01',
      'aerial_beach_01',
      'aerial_rocks_02',
      'brick_moss_001',
      'byzantine_stone_wall',
      'bark_brown_01',
      'brown_planks_09',
      'box_profile_metal_sheet',
    ];

    const modelManifest: [string, string][] = [
      ['player_soldier', './assets/models/characters/Soldier.glb'],
      ['prop_backpack', './assets/models/props/backpack.glb'],
      ['prop_rowboat', './assets/models/props/rowboat.glb'],
      ['prop_canoe', './assets/models/props/canoe.glb'],
      ['prop_tent', './assets/models/props/tent.glb'],
      ['prop_campfire', './assets/models/props/campfire.glb'],
      ['prop_stone_statue', './assets/models/props/stone_statue.glb'],
      ['prop_wooden_bridge', './assets/models/props/wooden_bridge.glb'],
      ['prop_palm_tree', './assets/models/props/palm_tree.glb'],
      ['prop_bent_palm', './assets/models/props/bent_palm_tree.glb'],
      ['prop_oak_tree', './assets/models/props/oak_tree.glb'],
      ['prop_pine_tree', './assets/models/props/pine_tree.glb'],
      ['prop_birch_tree', './assets/models/props/birch_tree.glb'],
      ['prop_willow_tree', './assets/models/props/willow_tree.glb'],
      ['prop_dead_tree', './assets/models/props/dead_tree.glb'],
      ['prop_torch', './assets/models/props/torch.glb'],
      ['prop_treasure_chest', './assets/models/props/treasure_chest.glb'],
      ['prop_lantern', './assets/models/props/lantern.glb'],
      ['wildlife_fox', './assets/models/wildlife/Fox.glb'],
      ['wildlife_parrot', './assets/models/wildlife/Parrot.glb'],
      ['wildlife_flamingo', './assets/models/wildlife/Flamingo.glb'],
      ['wildlife_stork', './assets/models/wildlife/Stork.glb'],
      ['wildlife_horse', './assets/models/wildlife/Horse.glb'],
      ['wildlife_deer', './assets/models/wildlife/deer.glb'],
      ['wildlife_wolf', './assets/models/wildlife/wolf.glb'],
      ['wildlife_eagle', './assets/models/wildlife/eagle.glb'],
      ['ph_pachira', './assets/models/polyhaven/pachira_aquatica_01/pachira_aquatica_01_1k.gltf'],
      ['ph_calathea', './assets/models/polyhaven/calathea_orbifolia_01/calathea_orbifolia_01_1k.gltf'],
      ['ph_fern', './assets/models/polyhaven/fern_02/fern_02_1k.gltf'],
      ['ph_shrub', './assets/models/polyhaven/shrub_01/shrub_01_1k.gltf'],
      ['ph_stump', './assets/models/polyhaven/tree_stump_01/tree_stump_01_1k.gltf'],
      ['ph_boulder', './assets/models/polyhaven/boulder_01/boulder_01_1k.gltf'],
      ['ph_rock_moss', './assets/models/polyhaven/rock_moss_set_01/rock_moss_set_01_1k.gltf'],
      ['ph_crate', './assets/models/polyhaven/wooden_crate_01/wooden_crate_01_1k.gltf'],
      ['ph_barrels', './assets/models/polyhaven/wooden_barrels_01/wooden_barrels_01_1k.gltf'],
      ['ph_ladder', './assets/models/polyhaven/wooden_ladder/wooden_ladder_1k.gltf'],
      ['ph_vase', './assets/models/polyhaven/antique_ceramic_vase_01/antique_ceramic_vase_01_1k.gltf'],
    ];

    const total = pbrIds.length + modelManifest.length + 1;
    let done = 0;

    const tick = (label: string) => {
      done++;
      onProgress?.(Math.min(100, Math.round((done / total) * 100)), label);
    };

    // Load HDRI first for authentic IBL reflections
    await this.loadHDRI('day_sky', './assets/hdri/syferfontein_1d_clear_puresky_1k.hdr').catch(() => {});
    tick('Sky HDRI Environment');

    // Load PBR texture sets in parallel batches
    await Promise.all(
      pbrIds.map(async (id) => {
        await this.loadPBRSet(id);
        tick(`PBR Material: ${id.replace(/_/g, ' ')}`);
      })
    );

    // Load GLB/GLTF models in small concurrent batches to avoid saturating mobile memory
    const batchSize = 6;
    for (let i = 0; i < modelManifest.length; i += batchSize) {
      const slice = modelManifest.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async ([key, path]) => {
          await this.loadModel(key, path);
          tick(`3D Asset: ${key.replace(/_/g, ' ')}`);
        })
      );
    }
  }

  private loadTexture(url: string, isColor: boolean): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.textureLoader.load(
        url,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          if (isColor) {
            tex.colorSpace = THREE.SRGBColorSpace;
          }
          resolve(tex);
        },
        undefined,
        reject
      );
    });
  }

  async loadPBRSet(id: string): Promise<PBRTextureSet | null> {
    if (this.textureSets.has(id)) return this.textureSets.get(id)!;
    const base = `./assets/textures/${id}/${id}`;
    try {
      const [map, normalMap, roughnessMap] = await Promise.all([
        this.loadTexture(`${base}_diff_1k.jpg`, true),
        this.loadTexture(`${base}_nor_gl_1k.jpg`, false),
        this.loadTexture(`${base}_rough_1k.jpg`, false),
      ]);
      const set: PBRTextureSet = { map, normalMap, roughnessMap };
      this.textureSets.set(id, set);
      return set;
    } catch (err) {
      console.warn(`[AssetManager] Could not load PBR set ${id}:`, err);
      return null;
    }
  }

  getPBRSet(id: string): PBRTextureSet | undefined {
    return this.textureSets.get(id);
  }

  async loadHDRI(key: string, url: string): Promise<THREE.Texture | null> {
    if (this.envTextures.has(key)) return this.envTextures.get(key)!;
    return new Promise((resolve) => {
      this.rgbeLoader.load(
        url,
        (hdr) => {
          const rt = this.pmremGenerator.fromEquirectangular(hdr);
          hdr.dispose();
          this.envTextures.set(key, rt.texture);
          resolve(rt.texture);
        },
        undefined,
        (err) => {
          console.warn(`[AssetManager] HDRI load failed (${url}):`, err);
          resolve(null);
        }
      );
    });
  }

  getHDRI(key: string): THREE.Texture | undefined {
    return this.envTextures.get(key);
  }

  async loadModel(key: string, url: string): Promise<LoadedModelAsset | null> {
    if (this.models.has(key)) return this.models.get(key)!;
    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf: GLTF) => {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          const asset: LoadedModelAsset = {
            scene: gltf.scene,
            animations: gltf.animations || [],
          };
          this.models.set(key, asset);
          resolve(asset);
        },
        undefined,
        (err) => {
          console.warn(`[AssetManager] Model load failed (${key} @ ${url}):`, err);
          resolve(null);
        }
      );
    });
  }

  hasModel(key: string): boolean {
    return this.models.has(key);
  }

  cloneModel(key: string, skinned = false): { scene: THREE.Object3D; animations: THREE.AnimationClip[] } | null {
    const asset = this.models.get(key);
    if (!asset) return null;
    const cloned = skinned ? SkeletonUtils.clone(asset.scene) : asset.scene.clone(true);
    return {
      scene: cloned,
      animations: asset.animations,
    };
  }

  getLoadedSummary(): { models: number; textureSets: number; hdris: number } {
    return {
      models: this.models.size,
      textureSets: this.textureSets.size,
      hdris: this.envTextures.size,
    };
  }

  dispose(): void {
    this.pmremGenerator.dispose();
  }
}
