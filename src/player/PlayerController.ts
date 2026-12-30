import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { EventBus } from '../core/EventBus';
import { PlayerActionState } from '../core/types';
import { IslandTerrainField } from '../world/IslandNoise';
import { ISLAND_HALF_SIZE, WATER_LEVEL } from '../world/BiomeData';
import { BoatAnchor, CylinderCollider, LadderZone, ZiplineRoute } from '../world/FoliageAndPropsManager';
import { SurvivalSystem } from './SurvivalSystem';

export interface PlayerInputState {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
}

export class PlayerController {
  public root = new THREE.Group();
  public position = new THREE.Vector3(0, 4, 336);
  public velocity = new THREE.Vector3();
  public yaw = Math.PI;
  public actionState: PlayerActionState = 'idle';

  private modelGroup = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Partial<Record<'idle' | 'walk' | 'run', THREE.AnimationAction>> = {};
  private currentClip: 'idle' | 'walk' | 'run' = 'idle';

  private torchLight: THREE.PointLight;
  private torchMesh: THREE.Object3D | null = null;
  public torchEnabled = false;

  private field: IslandTerrainField;
  private survival: SurvivalSystem;
  private bus: EventBus;

  private onGround = true;
  private footstepAccum = 0;

  // Special traversal states
  public activeBoat: BoatAnchor | null = null;
  private activeLadder: LadderZone | null = null;
  private activeZipline: ZiplineRoute | null = null;
  private ziplineProgress = 0;

  constructor(
    scene: THREE.Scene,
    assets: AssetManager,
    field: IslandTerrainField,
    survival: SurvivalSystem,
    bus: EventBus
  ) {
    this.field = field;
    this.survival = survival;
    this.bus = bus;

    this.root.name = 'PlayerCharacter';
    this.root.add(this.modelGroup);
    scene.add(this.root);

    // Load rigged Mixamo human character (Soldier.glb) + attach CC0 survival backpack!
    this.setupCharacterRig(assets);

    // Expedition Torch light attached to player
    this.torchLight = new THREE.PointLight(0xffa447, 0, 26);
    this.torchLight.position.set(0.45, 1.55, 0.45);
    this.root.add(this.torchLight);

    const torchAsset = assets.cloneModel('prop_torch', false);
    if (torchAsset) {
      this.torchMesh = torchAsset.scene;
      this.torchMesh.scale.setScalar(0.55);
      this.torchMesh.position.set(0.42, 1.25, 0.35);
      this.torchMesh.visible = false;
      this.root.add(this.torchMesh);
    }

    // Spawn cleanly on Coastal Beaches near Landfall Camp
    this.teleport(0, 336, Math.PI);
  }

  private setupCharacterRig(assets: AssetManager): void {
    const soldier = assets.cloneModel('player_soldier', true);
    if (soldier) {
      const charScene = soldier.scene;
      charScene.scale.setScalar(1.0);
      // Soldier.glb faces -Z by default; rotate so local +Z is forward for intuitive movement
      charScene.rotation.y = Math.PI;
      charScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      this.modelGroup.add(charScene);

      // Attach Survival Hiking Backpack snugly onto character's upper back
      const pack = assets.cloneModel('prop_backpack', false);
      if (pack) {
        pack.scene.scale.setScalar(0.22);
        pack.scene.position.set(0, 1.24, -0.21);
        pack.scene.rotation.y = Math.PI;
        this.modelGroup.add(pack.scene);
      }

      this.mixer = new THREE.AnimationMixer(charScene);
      for (const clip of soldier.animations) {
        const lower = clip.name.toLowerCase();
        if (lower.includes('idle')) {
          this.actions.idle = this.mixer.clipAction(clip);
        } else if (lower.includes('walk')) {
          this.actions.walk = this.mixer.clipAction(clip);
        } else if (lower.includes('run')) {
          this.actions.run = this.mixer.clipAction(clip);
        }
      }
      this.actions.idle?.play();
      this.mixer.update(0.05);
    } else {
      // Fallback sculpted explorer figure if GLB failed in headless env
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.95, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0x4b5d44, roughness: 0.78 })
      );
      body.position.y = 0.95;
      body.castShadow = true;
      this.modelGroup.add(body);
    }
  }

  toggleTorch(): boolean {
    if (!this.survival.stats.hasTorch) return false;
    this.torchEnabled = !this.torchEnabled;
    this.torchLight.intensity = this.torchEnabled ? 3.8 : 0;
    if (this.torchMesh) this.torchMesh.visible = this.torchEnabled;
    return this.torchEnabled;
  }

  teleport(x: number, z: number, yaw = Math.PI): void {
    this.activeBoat = null;
    this.activeLadder = null;
    this.activeZipline = null;
    const groundY = Math.max(WATER_LEVEL + 0.15, this.field.getHeight(x, z));
    this.position.set(x, groundY, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.syncTransform();
  }

  boardOrExitBoat(boat: BoatAnchor): boolean {
    if (this.activeBoat) {
      // Disembark onto nearest dry bank or swim beside boat
      const exitX = this.activeBoat.position.x + Math.cos(this.activeBoat.yaw) * 3.0;
      const exitZ = this.activeBoat.position.z - Math.sin(this.activeBoat.yaw) * 3.0;
      this.activeBoat = null;
      this.position.set(exitX, Math.max(WATER_LEVEL + 0.3, this.field.getHeight(exitX, exitZ) + 0.2), exitZ);
      this.actionState = 'idle';
      this.bus.emit('toast:show', {
        title: 'Disembarked Boat',
        message: 'You stepped ashore. Return to the boat anytime to row again.',
        tone: 'info',
      });
      return false;
    }

    this.activeBoat = boat;
    this.position.copy(boat.position);
    this.yaw = boat.yaw;
    this.actionState = 'boat';
    this.bus.emit('toast:show', {
      title: 'Navigation Mode',
      message: 'Rowing boat: W/S to row forward/back, A/D to steer, E to disembark.',
      tone: 'gold',
    });
    return true;
  }

  startLadderClimb(ladder: LadderZone): void {
    this.activeLadder = ladder;
    this.position.set(ladder.x, Math.max(ladder.bottomY, this.position.y), ladder.z);
    this.yaw = ladder.facingYaw;
    this.velocity.set(0, 0, 0);
    this.actionState = 'ladder';
  }

  startZipline(route: ZiplineRoute): void {
    this.activeZipline = route;
    this.ziplineProgress = 0;
    this.actionState = 'zipline';
    this.bus.emit('toast:show', {
      title: 'Zip-Line Descent',
      message: 'Gliding across Eagle Crest & Waterfall Valley!',
      tone: 'gold',
    });
  }

  private getEffectiveGroundHeight(x: number, z: number): number {
    let h = this.field.getHeight(x, z);

    // Walkable Rope Bridges over River Valley at z=55 and z=-55
    for (const bz of [55, -55]) {
      const bcx = this.field.getRiverCenterX(bz);
      if (Math.abs(z - bz) < 2.2 && Math.abs(x - bcx) < 18) {
        h = Math.max(h, WATER_LEVEL + 2.2);
      }
    }

    // Coastal Wooden Pier (x in [11.5..16.5], z in [354..378])
    if (x >= 11.4 && x <= 16.6 && z >= 353 && z <= 379) {
      h = Math.max(h, WATER_LEVEL + 1.35);
    }

    // Waterfall Hidden Mist Grotto Platform
    if (Math.abs(x + 30) < 8.2 && z > -163 && z < -153) {
      h = Math.max(h, WATER_LEVEL + 1.25);
    }

    // Stepped Temple Pyramid Grand Staircase & Upper Terrace (185, -115)
    if (Math.abs(x - 185) < 17 && Math.abs(z + 115) < 17) {
      const ty = this.field.getHeight(185, -115);
      const distSq = Math.max(Math.abs(x - 185), Math.abs(z + 115));
      if (distSq < 5.6) h = Math.max(h, ty + 13.7);
      else if (distSq < 9.2) h = Math.max(h, ty + 10.5);
      else if (distSq < 13.2) h = Math.max(h, ty + 7.0);
      else h = Math.max(h, ty + 3.5);
    }

    return h;
  }

  private transitionAnimation(target: 'idle' | 'walk' | 'run', timeScale = 1.0): void {
    const targetAction = this.actions[target];
    if (!targetAction) return;
    targetAction.timeScale = timeScale;
    if (this.currentClip === target) return;

    const prev = this.actions[this.currentClip];
    targetAction.reset().play();
    if (prev) {
      prev.crossFadeTo(targetAction, 0.22, true);
    }
    this.currentClip = target;
  }

  update(
    dt: number,
    input: PlayerInputState,
    cameraYaw: number,
    colliders: CylinderCollider[]
  ): void {
    const clampedDt = Math.min(0.05, dt);

    // 1. Zip-Line Traversal
    if (this.activeZipline) {
      const dist = this.activeZipline.start.distanceTo(this.activeZipline.end);
      this.ziplineProgress += (28 / Math.max(1, dist)) * clampedDt;
      if (this.ziplineProgress >= 1) {
        this.position.copy(this.activeZipline.end);
        this.activeZipline = null;
        this.actionState = 'idle';
      } else {
        this.position.lerpVectors(this.activeZipline.start, this.activeZipline.end, this.ziplineProgress);
        const dir = this.activeZipline.end.clone().sub(this.activeZipline.start);
        this.yaw = Math.atan2(dir.x, dir.z);
        this.transitionAnimation('idle', 1.0);
        this.syncTransform();
        this.mixer?.update(clampedDt);
        return;
      }
    }

    // 2. Ladder Climbing
    if (this.activeLadder) {
      const climbSpeed = this.survival.stats.hasClimbingGear ? 5.6 : 4.1;
      this.position.y += input.moveY * climbSpeed * clampedDt;
      if (this.position.y >= this.activeLadder.topY) {
        // Step onto top ledge
        this.position.y = this.activeLadder.topY + 0.3;
        this.position.z -= 2.2;
        this.activeLadder = null;
        this.actionState = 'idle';
      } else if (this.position.y <= this.activeLadder.bottomY - 0.1 || input.jump) {
        this.activeLadder = null;
        this.actionState = 'idle';
      } else {
        this.transitionAnimation(Math.abs(input.moveY) > 0.1 ? 'walk' : 'idle', 1.2);
        this.survival.update(clampedDt, false, false, Math.abs(input.moveY) > 0.1);
        this.syncTransform();
        this.mixer?.update(clampedDt);
        return;
      }
    }

    // 3. Exploration Boat Rowing & River Navigation
    if (this.activeBoat) {
      const turnRate = 1.65;
      this.activeBoat.yaw -= input.moveX * turnRate * clampedDt;
      const thrust = input.moveY * (input.sprint ? 14.5 : 9.8);
      const nx = this.activeBoat.position.x + Math.sin(this.activeBoat.yaw) * thrust * clampedDt;
      const nz = this.activeBoat.position.z + Math.cos(this.activeBoat.yaw) * thrust * clampedDt;
      // Keep boat in navigable water (depth < 0.25m terrain height)
      const destGround = this.field.getHeight(nx, nz);
      if (destGround < WATER_LEVEL + 0.12 && Math.abs(nx) < ISLAND_HALF_SIZE - 15 && Math.abs(nz) < ISLAND_HALF_SIZE - 15) {
        this.activeBoat.position.x = nx;
        this.activeBoat.position.z = nz;
      }
      this.activeBoat.mesh.position.x = this.activeBoat.position.x;
      this.activeBoat.mesh.position.z = this.activeBoat.position.z;
      this.activeBoat.mesh.rotation.y = this.activeBoat.yaw;

      this.position.set(this.activeBoat.position.x, WATER_LEVEL + 0.45, this.activeBoat.position.z);
      this.yaw = this.activeBoat.yaw;
      this.actionState = 'boat';
      this.transitionAnimation('idle', 1.0);
      this.survival.update(clampedDt, false, false, false);
      this.syncTransform();
      this.mixer?.update(clampedDt);
      return;
    }

    // 4. Standard Third-Person Locomotion (Walk / Run / Sprint / Crouch / Jump / Climb / Swim / Dive)
    const groundY = this.getEffectiveGroundHeight(this.position.x, this.position.z);
    const inWater = groundY < WATER_LEVEL - 0.65 && this.position.y <= WATER_LEVEL - 0.35;
    const slope = this.field.getSlope(this.position.x, this.position.z);
    const isClimbingSlope = !inWater && slope > 0.34 && (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1);

    const canSprint = input.sprint && !input.crouch && this.survival.stats.stamina > 6;
    const inputLen = Math.min(1, Math.hypot(input.moveX, input.moveY));

    let moveSpeed = 6.2;
    if (inWater) {
      moveSpeed = canSprint ? 5.6 : 3.9;
    } else if (isClimbingSlope) {
      moveSpeed = this.survival.stats.hasClimbingGear ? 4.8 : 3.1;
    } else if (input.crouch) {
      moveSpeed = 3.0;
    } else if (canSprint) {
      moveSpeed = 11.4;
    }

    if (inputLen > 0.05) {
      // Camera-relative movement direction
      const forwardX = -Math.sin(cameraYaw);
      const forwardZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);

      const dirX = forwardX * input.moveY + rightX * input.moveX;
      const dirZ = forwardZ * input.moveY + rightZ * input.moveX;
      const dLen = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / dLen;
      const nz = dirZ / dLen;

      this.velocity.x = nx * moveSpeed * inputLen;
      this.velocity.z = nz * moveSpeed * inputLen;

      // Smoothly rotate character toward movement direction
      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, clampedDt * 12);
    } else {
      this.velocity.x *= Math.max(0, 1 - clampedDt * 14);
      this.velocity.z *= Math.max(0, 1 - clampedDt * 14);
    }

    // Vertical physics: Swimming/Diving vs Gravity/Jumping
    if (inWater) {
      this.onGround = false;
      const targetWaterY = input.crouch
        ? Math.max(groundY + 0.5, WATER_LEVEL - 2.6) // Dive underwater
        : input.jump
          ? WATER_LEVEL - 0.55
          : WATER_LEVEL - 0.85;
      this.position.y += (targetWaterY - this.position.y) * Math.min(1, clampedDt * 4.5);
      this.velocity.y = 0;
    } else {
      if (input.jump && this.onGround && this.survival.stats.stamina >= 6) {
        this.velocity.y = 8.4;
        this.onGround = false;
        this.survival.stats.stamina = Math.max(0, this.survival.stats.stamina - 6);
      }
      this.velocity.y -= 21.5 * clampedDt;
      this.position.y += this.velocity.y * clampedDt;
    }

    // Horizontal motion + obstacle collision resolution
    let nextX = this.position.x + this.velocity.x * clampedDt;
    let nextZ = this.position.z + this.velocity.z * clampedDt;

    // World boundary clamp
    const bound = ISLAND_HALF_SIZE - 25;
    nextX = Math.max(-bound, Math.min(bound, nextX));
    nextZ = Math.max(-bound, Math.min(bound, nextZ));

    const playerRadius = 0.55;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (this.position.y < c.minY - 1 || this.position.y > c.maxY) continue;
      const dx = nextX - c.x;
      const dz = nextZ - c.z;
      const minDist = c.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const d = Math.sqrt(distSq);
        const push = minDist - d;
        nextX += (dx / d) * push;
        nextZ += (dz / d) * push;
      }
    }

    this.position.x = nextX;
    this.position.z = nextZ;

    // Ground snap
    const newGroundY = this.getEffectiveGroundHeight(this.position.x, this.position.z);
    if (!inWater) {
      if (this.position.y <= newGroundY) {
        this.position.y = newGroundY;
        this.velocity.y = 0;
        this.onGround = true;
      } else if (this.position.y - newGroundY < 0.35 && this.velocity.y <= 0) {
        this.position.y = newGroundY;
        this.velocity.y = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
    }

    // Determine PlayerActionState & Animation Clip
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (inWater) {
      this.actionState = input.crouch ? 'dive' : 'swim';
      this.transitionAnimation(horizSpeed > 0.4 ? 'walk' : 'idle', 0.85);
    } else if (!this.onGround) {
      this.actionState = 'jump';
      this.transitionAnimation('run', 0.65);
    } else if (isClimbingSlope) {
      this.actionState = 'climb';
      this.transitionAnimation('walk', 0.8);
    } else if (input.crouch) {
      this.actionState = 'crouch';
      this.transitionAnimation(horizSpeed > 0.3 ? 'walk' : 'idle', 0.72);
    } else if (horizSpeed > 7.8) {
      this.actionState = 'sprint';
      this.transitionAnimation('run', 1.25);
    } else if (horizSpeed > 3.2) {
      this.actionState = 'run';
      this.transitionAnimation('run', 0.92);
    } else if (horizSpeed > 0.3) {
      this.actionState = 'walk';
      this.transitionAnimation('walk', 1.0);
    } else {
      this.actionState = 'idle';
      this.transitionAnimation('idle', 1.0);
    }

    // Visual crouch posture scaling
    const targetScaleY = input.crouch && !inWater ? 0.76 : 1.0;
    this.modelGroup.scale.y += (targetScaleY - this.modelGroup.scale.y) * Math.min(1, clampedDt * 12);

    // Footstep Audio Triggers based on actual surface terrain material
    if (this.onGround && horizSpeed > 0.6) {
      this.footstepAccum += horizSpeed * clampedDt;
      const stride = canSprint ? 2.8 : 2.1;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        const surf = this.field.getSurfaceMaterialType(this.position.x, this.position.z);
        this.bus.emit('audio:footstep', { surface: surf, sprint: canSprint });
      }
    }

    // Update survival stamina/hunger/hydration
    this.survival.update(clampedDt, canSprint && horizSpeed > 4, inWater, isClimbingSlope);

    this.syncTransform();
    this.mixer?.update(clampedDt);
  }

  private syncTransform(): void {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
  }
}
