import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { EventBus } from '../core/EventBus';
import { PlayerActionState } from '../core/types';
import { IslandTerrainField } from '../world/IslandNoise';
import { ISLAND_HALF_SIZE, WATER_LEVEL } from '../world/BiomeData';
import { CylinderCollider, LadderZone, ZiplineRoute } from '../world/FoliageAndPropsManager';
import { BoatEntity, SeatedRowingPose } from '../vehicles/BoatSystem';
import { SurvivalSystem } from './SurvivalSystem';

export interface PlayerInputState {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
}

interface MixamoBones {
  hips?: THREE.Bone;
  spine?: THREE.Bone;
  spine1?: THREE.Bone;
  leftUpLeg?: THREE.Bone;
  leftLeg?: THREE.Bone;
  rightUpLeg?: THREE.Bone;
  rightLeg?: THREE.Bone;
  leftArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  rightArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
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
  private bones: MixamoBones = {};

  private torchLight: THREE.PointLight;
  private torchMesh: THREE.Object3D | null = null;
  public torchEnabled = false;

  private field: IslandTerrainField;
  private survival: SurvivalSystem;
  private bus: EventBus;

  private onGround = true;
  private footstepAccum = 0;

  // Special traversal states
  public activeBoat: BoatEntity | null = null;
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

    this.setupCharacterRig(assets);

    // Warm flickering Expedition Torch light attached to player
    this.torchLight = new THREE.PointLight(0xffa447, 0, 28);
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

    this.teleport(0, 336, Math.PI);
  }

  private setupCharacterRig(assets: AssetManager): void {
    const soldier = assets.cloneModel('player_soldier', true);
    if (soldier) {
      const charScene = soldier.scene;
      charScene.scale.setScalar(1.0);
      // Soldier.glb faces -Z by default; rotate so local +Z is forward
      charScene.rotation.y = Math.PI;
      charScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          // Polish character PBR materials for realistic outdoor sunlight/HDRI response
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.envMapIntensity = 0.85;
              if (m.name.toLowerCase().includes('visor')) {
                mat.roughness = 0.18;
                mat.metalness = 0.72;
              } else {
                mat.roughness = Math.min(0.88, Math.max(0.52, mat.roughness));
              }
            }
          }
        }
        if ((obj as THREE.Bone).isBone) {
          const b = obj as THREE.Bone;
          switch (b.name) {
            case 'mixamorig:Hips': this.bones.hips = b; break;
            case 'mixamorig:Spine': this.bones.spine = b; break;
            case 'mixamorig:Spine1': this.bones.spine1 = b; break;
            case 'mixamorig:LeftUpLeg': this.bones.leftUpLeg = b; break;
            case 'mixamorig:LeftLeg': this.bones.leftLeg = b; break;
            case 'mixamorig:RightUpLeg': this.bones.rightUpLeg = b; break;
            case 'mixamorig:RightLeg': this.bones.rightLeg = b; break;
            case 'mixamorig:LeftArm': this.bones.leftArm = b; break;
            case 'mixamorig:LeftForeArm': this.bones.leftForeArm = b; break;
            case 'mixamorig:RightArm': this.bones.rightArm = b; break;
            case 'mixamorig:RightForeArm': this.bones.rightForeArm = b; break;
          }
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
    this.torchLight.intensity = this.torchEnabled ? 4.2 : 0;
    if (this.torchMesh) this.torchMesh.visible = this.torchEnabled;
    return this.torchEnabled;
  }

  teleport(x: number, z: number, yaw = Math.PI): void {
    this.activeBoat = null;
    this.activeLadder = null;
    this.activeZipline = null;
    this.modelGroup.position.set(0, 0, 0);
    this.modelGroup.scale.set(1, 1, 1);
    const groundY = Math.max(WATER_LEVEL + 0.15, this.field.getHeight(x, z));
    this.position.set(x, groundY, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.syncTransform();
  }

  setActiveBoat(boat: BoatEntity | null): void {
    this.activeBoat = boat;
    if (boat) {
      this.activeLadder = null;
      this.activeZipline = null;
      this.velocity.set(0, 0, 0);
      this.actionState = 'boat';
    } else {
      this.modelGroup.position.set(0, 0, 0);
      this.root.rotation.set(0, this.yaw, 0);
      this.actionState = 'idle';
    }
  }

  finishBoatExit(exitPos: THREE.Vector3, exitYaw: number): void {
    this.activeBoat = null;
    this.modelGroup.position.set(0, 0, 0);
    this.modelGroup.scale.set(1, 1, 1);
    this.position.copy(exitPos);
    this.yaw = exitYaw;
    this.velocity.set(0, 0, 0);
    this.actionState = 'idle';
    this.syncTransform();
  }

  /**
   * Synchronizes the player character neatly inside the boat seat with realistic bent legs,
   * leaning torso, and left/right arm rowing kinematics matched directly to the oars!
   */
  applyBoatSeatedPose(pose: SeatedRowingPose, dt: number): void {
    const cdt = Math.min(0.05, dt);
    this.actionState = 'boat';
    this.transitionAnimation('idle', 0.65);
    this.mixer?.update(cdt);

    // Lock character world transform directly onto the rocking boat seat bench
    this.position.copy(pose.seatWorldPos);
    this.root.position.copy(pose.seatWorldPos);
    this.root.quaternion.copy(pose.seatWorldQuat);

    // Extract yaw for compass/map heading
    const euler = new THREE.Euler().setFromQuaternion(pose.seatWorldQuat, 'YXZ');
    this.yaw = euler.y;

    const a = pose.transitionAlpha;
    // Lower pelvis cleanly onto the wooden rowing bench inside the hull
    this.modelGroup.position.set(0, -0.78 * a, 0.04 * a);
    this.modelGroup.scale.set(1, 1, 1);

    // Pose Mixamo skeletal bones post-mixer so character sits naturally and visibly rows both oars!
    if (this.bones.leftUpLeg) {
      this.bones.leftUpLeg.rotation.x += -1.42 * a;
      this.bones.leftUpLeg.rotation.z += 0.14 * a;
    }
    if (this.bones.rightUpLeg) {
      this.bones.rightUpLeg.rotation.x += -1.42 * a;
      this.bones.rightUpLeg.rotation.z += -0.14 * a;
    }
    if (this.bones.leftLeg) {
      this.bones.leftLeg.rotation.x += 1.38 * a;
    }
    if (this.bones.rightLeg) {
      this.bones.rightLeg.rotation.x += 1.38 * a;
    }
    if (this.bones.spine) {
      this.bones.spine.rotation.x += (0.14 + pose.torsoLean * 0.48) * a;
    }
    if (this.bones.spine1) {
      this.bones.spine1.rotation.x += (0.08 + pose.torsoLean * 0.35) * a;
    }

    // Left arm & forearm reach forward/outward to hold and pull the left oar handle
    if (this.bones.leftArm) {
      this.bones.leftArm.rotation.x += (-0.72 + pose.leftArmLift * 0.25) * a;
      this.bones.leftArm.rotation.y += (0.28 + pose.leftArmSweep * 0.45) * a;
      this.bones.leftArm.rotation.z += (0.48 - pose.leftArmSweep * 0.16) * a;
    }
    if (this.bones.leftForeArm) {
      this.bones.leftForeArm.rotation.x += (-0.42 - pose.leftArmSweep * 0.35) * a;
    }

    // Right arm & forearm reach forward/outward to hold and pull the right oar handle
    if (this.bones.rightArm) {
      this.bones.rightArm.rotation.x += (-0.72 + pose.rightArmLift * 0.25) * a;
      this.bones.rightArm.rotation.y += (-0.28 - pose.rightArmSweep * 0.45) * a;
      this.bones.rightArm.rotation.z += (-0.48 + pose.rightArmSweep * 0.16) * a;
    }
    if (this.bones.rightForeArm) {
      this.bones.rightForeArm.rotation.x += (-0.42 - pose.rightArmSweep * 0.35) * a;
    }

    // Gentle stamina cost only on active power-rowing
    const rowingEffort = Math.abs(pose.leftArmSweep) + Math.abs(pose.rightArmSweep) > 0.35;
    this.survival.update(cdt, false, false, rowingEffort && Math.abs(pose.torsoLean) > 0.18);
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

    // Coastal Wooden Pier (x in [11.4..16.6], z in [353..379])
    if (x >= 11.4 && x <= 16.6 && z >= 353 && z <= 379) {
      h = Math.max(h, WATER_LEVEL + 1.35);
    }

    // Emerald Atoll Dock (x in [134..148], z in [422..434])
    if (x >= 134 && x <= 148 && z >= 422 && z <= 434) {
      h = Math.max(h, WATER_LEVEL + 1.25);
    }

    // Western Islet Smuggler Pier (x in [-170..-154], z in [408..420])
    if (x >= -170 && x <= -154 && z >= 408 && z <= 420) {
      h = Math.max(h, WATER_LEVEL + 1.25);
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
      prev.crossFadeTo(targetAction, 0.24, true);
    }
    this.currentClip = target;
  }

  update(
    dt: number,
    input: PlayerInputState,
    cameraYaw: number,
    colliders: CylinderCollider[]
  ): void {
    if (this.activeBoat) return; // Handled via BoatSystem + applyBoatSeatedPose()

    const clampedDt = Math.min(0.05, dt);
    this.modelGroup.position.set(0, 0, 0);

    // Subtle organic torch flame flicker
    if (this.torchEnabled) {
      this.torchLight.intensity = 3.9 + Math.sin(performance.now() * 0.014) * 0.45;
    }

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

    // 3. Standard Third-Person Locomotion with smooth momentum & responsive acceleration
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
      moveSpeed = this.survival.stats.hasClimbingGear ? 4.9 : 3.2;
    } else if (input.crouch) {
      moveSpeed = 3.0;
    } else if (canSprint) {
      moveSpeed = 11.4;
    }

    if (inputLen > 0.05) {
      const forwardX = -Math.sin(cameraYaw);
      const forwardZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);

      const dirX = forwardX * input.moveY + rightX * input.moveX;
      const dirZ = forwardZ * input.moveY + rightZ * input.moveX;
      const dLen = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / dLen;
      const nz = dirZ / dLen;

      const accel = inWater ? 6.5 : 14.5;
      const targetVx = nx * moveSpeed * inputLen;
      const targetVz = nz * moveSpeed * inputLen;
      this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, clampedDt * accel);
      this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, clampedDt * accel);

      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, clampedDt * 12);
    } else {
      const decel = inWater ? 5.5 : 13.5;
      this.velocity.x *= Math.max(0, 1 - clampedDt * decel);
      this.velocity.z *= Math.max(0, 1 - clampedDt * decel);
    }

    if (inWater) {
      this.onGround = false;
      const targetWaterY = input.crouch
        ? Math.max(groundY + 0.5, WATER_LEVEL - 2.6)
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

    let nextX = this.position.x + this.velocity.x * clampedDt;
    let nextZ = this.position.z + this.velocity.z * clampedDt;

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

    const targetScaleY = input.crouch && !inWater ? 0.76 : 1.0;
    this.modelGroup.scale.y += (targetScaleY - this.modelGroup.scale.y) * Math.min(1, clampedDt * 12);

    if (this.onGround && horizSpeed > 0.6) {
      this.footstepAccum += horizSpeed * clampedDt;
      const stride = canSprint ? 2.8 : 2.1;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        const surf = this.field.getSurfaceMaterialType(this.position.x, this.position.z);
        this.bus.emit('audio:footstep', { surface: surf, sprint: canSprint });
      }
    }

    this.survival.update(clampedDt, canSprint && horizSpeed > 4, inWater, isClimbingSlope);
    this.syncTransform();
    this.mixer?.update(clampedDt);
  }

  private syncTransform(): void {
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
  }
}
