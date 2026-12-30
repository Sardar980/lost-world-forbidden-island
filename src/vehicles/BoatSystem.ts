import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { EventBus } from '../core/EventBus';
import { IslandTerrainField } from '../world/IslandNoise';
import { ISLAND_HALF_SIZE, WATER_LEVEL } from '../world/BiomeData';
import { CylinderCollider } from '../world/FoliageAndPropsManager';

export type BoatLifecycleState = 'idle' | 'entering' | 'seated' | 'rowing' | 'stopping' | 'exiting';

export interface BoatRowInput {
  throttle: number; // -1 (reverse) .. 0 .. +1 (forward)
  steer: number;    // -1 (left) .. 0 .. +1 (right)
  powerStroke: boolean;
  brake: boolean;
}

export interface SeatedRowingPose {
  active: boolean;
  transitionAlpha: number; // 0..1 blend into seated pose
  torsoLean: number;       // forward/aft lean synchronized to oar strokes
  leftArmSweep: number;    // -1..+1 left hand pull phase
  rightArmSweep: number;   // -1..+1 right hand pull phase
  leftArmLift: number;     // -1..+1 left hand vertical dip/lift
  rightArmLift: number;    // -1..+1 right hand vertical dip/lift
  seatWorldPos: THREE.Vector3;
  seatWorldQuat: THREE.Quaternion;
}

export interface BoatEntity {
  id: string;
  label: string;
  variant: 'rowboat' | 'canoe';
  root: THREE.Group;
  hullGroup: THREE.Group;
  seatAnchor: THREE.Object3D;
  leftOarPivot: THREE.Group;
  rightOarPivot: THREE.Group;
  leftBladeTip: THREE.Object3D;
  rightBladeTip: THREE.Object3D;

  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  angularVelocity: number;
  pitch: number;
  roll: number;

  // Independent left/right oar stroke kinematics
  leftPhase: number;
  rightPhase: number;
  leftInWater: boolean;
  rightInWater: boolean;
  leftSweepAngle: number;
  rightSweepAngle: number;
  leftDipAngle: number;
  rightDipAngle: number;
  leftDirection: number;
  rightDirection: number;

  state: BoatLifecycleState;
  stateTimer: number;
  wakeTimer: number;
  creakCooldown: number;
}

interface SplashDroplet {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface WaterRipple {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export class BoatSystem {
  private scene: THREE.Scene;
  private field: IslandTerrainField;
  private assets: AssetManager;
  private bus: EventBus;

  public boats: BoatEntity[] = [];
  public activeBoat: BoatEntity | null = null;

  private transitionStartPos = new THREE.Vector3();
  private transitionTargetPos = new THREE.Vector3();
  private exitCallback: ((pos: THREE.Vector3, yaw: number) => void) | null = null;

  private splashPool: SplashDroplet[] = [];
  private ripplePool: WaterRipple[] = [];
  private fxGroup = new THREE.Group();
  private time = 0;

  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();

  constructor(scene: THREE.Scene, field: IslandTerrainField, assets: AssetManager, bus: EventBus) {
    this.scene = scene;
    this.field = field;
    this.assets = assets;
    this.bus = bus;

    this.fxGroup.name = 'BoatWaterFX';
    this.scene.add(this.fxGroup);
    this.initParticlePools();
  }

  private initParticlePools(): void {
    const dropGeom = new THREE.SphereGeometry(0.075, 5, 5);
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      roughness: 0.15,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(dropGeom, dropMat.clone());
      m.visible = false;
      this.fxGroup.add(m);
      this.splashPool.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.65 });
    }

    const ringGeom = new THREE.RingGeometry(0.22, 0.36, 20);
    ringGeom.rotateX(-Math.PI / 2);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xdff8ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(ringGeom, mat);
      m.visible = false;
      this.fxGroup.add(m);
      this.ripplePool.push({ mesh: m, life: 0, maxLife: 1.5, maxScale: 4.5 });
    }
  }

  private createWoodMaterial(): THREE.MeshStandardMaterial {
    const pbr = this.assets.getPBRSet('brown_planks_09');
    if (pbr) {
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        roughnessMap: pbr.roughnessMap,
        roughness: 0.78,
        metalness: 0.05,
      });
    }
    return new THREE.MeshStandardMaterial({ color: 0x6f4a2c, roughness: 0.82 });
  }

  private buildOar(side: -1 | 1, woodMat: THREE.Material, brassMat: THREE.Material): { pivot: THREE.Group; tip: THREE.Object3D } {
    const pivot = new THREE.Group();

    // Brass oarlock collar at gunwale pivot (x=0)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), brassMat);
    collar.rotation.z = Math.PI / 2;
    pivot.add(collar);

    // Sculpted wooden oar shaft extending inboard into explorer's hands and outboard to paddle blade
    const shaftLen = 2.65;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.035, shaftLen, 8), woodMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = side * 0.66; // -0.66m inboard handle -> +1.99m outboard blade
    shaft.castShadow = true;
    pivot.add(shaft);

    // Wrapped dark leather grip positioned right inside the seated explorer's hand
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.034, 0.36, 8),
      new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.9 })
    );
    grip.rotation.z = Math.PI / 2;
    grip.position.x = -side * 0.48;
    pivot.add(grip);

    // Flared wooden paddle blade at outboard tip
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.034, 0.21), woodMat);
    blade.position.x = side * 2.02;
    blade.castShadow = true;
    pivot.add(blade);

    // Brass tip reinforcement band
    const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.215), brassMat);
    tipBand.position.x = side * 2.4;
    pivot.add(tipBand);

    const tip = new THREE.Object3D();
    tip.position.set(side * 2.18, 0, 0);
    pivot.add(tip);

    return { pivot, tip };
  }

  private buildWatertightWoodenHull(variant: 'rowboat' | 'canoe', woodMat: THREE.Material, darkWoodMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const isCanoe = variant === 'canoe';
    const halfBeam = isCanoe ? 0.62 : 0.88;
    const halfLen = isCanoe ? 2.25 : 2.15;

    // 1. Curved watertight exterior hull shell (lofted cross-sections along length Z)
    const hullProfile = new THREE.Shape();
    hullProfile.moveTo(0, -halfLen);
    hullProfile.bezierCurveTo(halfBeam * 1.05, -halfLen * 0.65, halfBeam * 1.12, halfLen * 0.55, 0, halfLen);
    hullProfile.bezierCurveTo(-halfBeam * 1.12, halfLen * 0.55, -halfBeam * 1.05, -halfLen * 0.65, 0, -halfLen);

    // Lower keel / solid watertight bottom sitting cleanly in water
    const keelGeom = new THREE.ExtrudeGeometry(hullProfile, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 16,
    });
    keelGeom.rotateX(Math.PI / 2);
    const keelMesh = new THREE.Mesh(keelGeom, darkWoodMat);
    keelMesh.position.y = 0.26;
    keelMesh.castShadow = true;
    keelMesh.receiveShadow = true;
    g.add(keelMesh);

    // Raised interior slatted floorboards (y = 0.28m, well above WATER_LEVEL so water never clips inside!)
    const floorShape = new THREE.Shape();
    const fb = halfBeam * 0.78;
    const fl = halfLen * 0.74;
    floorShape.moveTo(0, -fl);
    floorShape.bezierCurveTo(fb, -fl * 0.6, fb, fl * 0.6, 0, fl);
    floorShape.bezierCurveTo(-fb, fl * 0.6, -fb, -fl * 0.6, 0, -fl);
    const floorGeom = new THREE.ShapeGeometry(floorShape, 14);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeom, woodMat);
    floorMesh.position.y = 0.31;
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    // Curved port & starboard clinker hull gunwale walls (hollow cockpit rim)
    const wallPts = 18;
    for (const side of [-1, 1]) {
      for (let i = 0; i < wallPts; i++) {
        const t0 = i / wallPts;
        const t1 = (i + 1) / wallPts;
        const z0 = -halfLen + t0 * (halfLen * 2);
        const z1 = -halfLen + t1 * (halfLen * 2);
        const w0 = Math.sin(t0 * Math.PI) * halfBeam;
        const w1 = Math.sin(t1 * Math.PI) * halfBeam;
        const segLen = Math.hypot((w1 - w0), (z1 - z0));
        const angle = Math.atan2((w1 - w0) * side, z1 - z0);

        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, segLen + 0.06), woodMat);
        plank.position.set(side * (w0 + w1) * 0.5, 0.48, (z0 + z1) * 0.5);
        plank.rotation.y = angle;
        plank.rotation.z = side * -0.14;
        plank.castShadow = true;
        plank.receiveShadow = true;
        g.add(plank);

        // Dark hardwood gunwale cap trim
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, segLen + 0.07), darkWoodMat);
        rail.position.set(side * ((w0 + w1) * 0.5 + 0.03), 0.70, (z0 + z1) * 0.5);
        rail.rotation.y = angle;
        g.add(rail);
      }
    }

    // Bow & stern triangular wooden decks + brass bow mooring cleat
    const bowDeck = new THREE.Mesh(new THREE.ConeGeometry(halfBeam * 0.65, 0.85, 3), darkWoodMat);
    bowDeck.rotation.x = Math.PI / 2;
    bowDeck.scale.set(1.0, 1.0, 0.14);
    bowDeck.position.set(0, 0.63, halfLen * 0.72);
    g.add(bowDeck);

    const sternDeck = new THREE.Mesh(new THREE.ConeGeometry(halfBeam * 0.62, 0.75, 3), darkWoodMat);
    sternDeck.rotation.x = -Math.PI / 2;
    sternDeck.scale.set(1.0, 1.0, 0.14);
    sternDeck.position.set(0, 0.63, -halfLen * 0.72);
    g.add(sternDeck);

    const cleat = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8), brassMat);
    cleat.position.set(0, 0.74, halfLen * 0.82);
    g.add(cleat);

    return g;
  }

  spawnBoat(
    id: string,
    label: string,
    x: number,
    z: number,
    yaw: number,
    variant: 'rowboat' | 'canoe'
  ): BoatEntity {
    const root = new THREE.Group();
    root.name = `Boat_${id}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);

    const woodMat = this.createWoodMaterial();
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: woodMat.map,
      normalMap: woodMat.normalMap,
      color: 0x6b472b,
      roughness: 0.82,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4aa4f, roughness: 0.32, metalness: 0.82 });

    // Build custom watertight PBR clinker wooden skiff/canoe (zero water clipping, zero static baked oars!)
    const hull = this.buildWatertightWoodenHull(variant, woodMat, darkWoodMat, brassMat);
    hullGroup.add(hull);

    // Crafted interior wooden rowing thwart (seat bench) & forward bench
    const beamHalf = variant === 'rowboat' ? 0.86 : 0.62;
    const seatBench = new THREE.Mesh(new THREE.BoxGeometry(beamHalf * 1.88, 0.08, 0.42), woodMat);
    seatBench.position.set(0, 0.48, -0.06);
    seatBench.castShadow = true;
    seatBench.receiveShadow = true;
    hullGroup.add(seatBench);

    const bowSeat = new THREE.Mesh(new THREE.BoxGeometry(beamHalf * 1.35, 0.07, 0.34), woodMat);
    bowSeat.position.set(0, 0.46, 0.96);
    hullGroup.add(bowSeat);

    // Brass U-shaped oarlock mounts on port (-X) and starboard (+X) gunwales
    const oarZ = 0.30;
    const oarY = 0.76;
    for (const side of [-1, 1] as const) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.16, 8), brassMat);
      pin.position.set(side * beamHalf, oarY - 0.05, oarZ);
      hullGroup.add(pin);
    }

    // Build Left & Right Articulated Oars aligned to seated hands
    const leftOar = this.buildOar(-1, woodMat, brassMat);
    leftOar.pivot.position.set(-beamHalf, oarY, oarZ);
    hullGroup.add(leftOar.pivot);

    const rightOar = this.buildOar(1, woodMat, brassMat);
    rightOar.pivot.position.set(beamHalf, oarY, oarZ);
    hullGroup.add(rightOar.pivot);

    // Exact seated anchor inside the hull on the rowing bench
    const seatAnchor = new THREE.Object3D();
    seatAnchor.position.set(0, 0.54, -0.06);
    hullGroup.add(seatAnchor);

    root.position.set(x, WATER_LEVEL + 0.02, z);
    root.rotation.y = yaw;
    this.scene.add(root);

    const entity: BoatEntity = {
      id,
      label,
      variant,
      root,
      hullGroup,
      seatAnchor,
      leftOarPivot: leftOar.pivot,
      rightOarPivot: rightOar.pivot,
      leftBladeTip: leftOar.tip,
      rightBladeTip: rightOar.tip,
      position: root.position,
      velocity: new THREE.Vector3(),
      yaw,
      angularVelocity: 0,
      pitch: 0,
      roll: 0,
      leftPhase: 0,
      rightPhase: 0,
      leftInWater: false,
      rightInWater: false,
      leftSweepAngle: 0,
      rightSweepAngle: 0,
      leftDipAngle: 0.25,
      rightDipAngle: 0.25,
      leftDirection: 1,
      rightDirection: 1,
      state: 'idle',
      stateTimer: 0,
      wakeTimer: 0,
      creakCooldown: 0,
    };

    // Set idle stowed oar resting angle
    this.applyOarTransforms(entity);
    this.boats.push(entity);
    return entity;
  }

  beginBoarding(boat: BoatEntity, playerPos: THREE.Vector3): boolean {
    if (this.activeBoat) return false;
    this.activeBoat = boat;
    boat.state = 'entering';
    boat.stateTimer = 0;
    this.transitionStartPos.copy(playerPos);
    boat.seatAnchor.getWorldPosition(this.transitionTargetPos);
    this.bus.emit('audio:sfx', { kind: 'boat_board' });
    this.bus.emit('toast:show', {
      title: `Boarded ${boat.label}`,
      message: 'W/S Row • A/D Turn Oars • Shift Power Stroke • C Brake/Hold Water • E Disembark',
      tone: 'gold',
    });
    return true;
  }

  beginExiting(onFinished: (exitPos: THREE.Vector3, exitYaw: number) => void): boolean {
    if (!this.activeBoat) return false;
    const boat = this.activeBoat;
    if (boat.state === 'exiting') return false;

    // Pick safest disembark spot beside the boat (preferring dry shore if nearby)
    const candidates = [
      { dx: Math.cos(boat.yaw) * 2.8, dz: -Math.sin(boat.yaw) * 2.8 },
      { dx: -Math.cos(boat.yaw) * 2.8, dz: Math.sin(boat.yaw) * 2.8 },
      { dx: Math.sin(boat.yaw) * 3.2, dz: Math.cos(boat.yaw) * 3.2 },
      { dx: -Math.sin(boat.yaw) * 3.2, dz: -Math.cos(boat.yaw) * 3.2 },
    ];
    let bestPos = new THREE.Vector3(boat.position.x + candidates[0].dx, WATER_LEVEL + 0.3, boat.position.z + candidates[0].dz);
    let bestHeight = -999;
    for (const c of candidates) {
      const tx = boat.position.x + c.dx;
      const tz = boat.position.z + c.dz;
      const th = this.field.getHeight(tx, tz);
      if (th > bestHeight) {
        bestHeight = th;
        bestPos.set(tx, Math.max(WATER_LEVEL + 0.25, th + 0.15), tz);
      }
    }

    boat.seatAnchor.getWorldPosition(this.transitionStartPos);
    this.transitionTargetPos.copy(bestPos);
    boat.state = 'exiting';
    boat.stateTimer = 0;
    this.exitCallback = onFinished;
    this.bus.emit('audio:sfx', { kind: 'boat_board' });
    return true;
  }

  private spawnSplash(worldPos: THREE.Vector3, intensity = 1.0): void {
    let spawned = 0;
    const targetCount = Math.round(6 + intensity * 6);
    for (const d of this.splashPool) {
      if (d.life > 0) continue;
      d.life = 0.45 + Math.random() * 0.3;
      d.maxLife = d.life;
      d.mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.32,
        WATER_LEVEL + 0.08,
        worldPos.z + (Math.random() - 0.5) * 0.32
      );
      d.vel.set(
        (Math.random() - 0.5) * 2.2 * intensity,
        (1.6 + Math.random() * 2.1) * intensity,
        (Math.random() - 0.5) * 2.2 * intensity
      );
      d.mesh.scale.setScalar(0.65 + Math.random() * 0.65);
      d.mesh.visible = true;
      spawned++;
      if (spawned >= targetCount) break;
    }
    this.spawnRipple(worldPos.x, worldPos.z, 3.6 * intensity, 1.35);
  }

  private spawnRipple(x: number, z: number, maxScale = 4.2, maxLife = 1.5): void {
    for (const r of this.ripplePool) {
      if (r.life > 0) continue;
      r.life = maxLife;
      r.maxLife = maxLife;
      r.maxScale = maxScale;
      r.mesh.position.set(x, WATER_LEVEL + 0.06, z);
      r.mesh.scale.setScalar(0.35);
      r.mesh.visible = true;
      return;
    }
  }

  private updateParticles(dt: number): void {
    for (const d of this.splashPool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vel.y -= 9.8 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      const alpha = Math.max(0, d.life / d.maxLife);
      (d.mesh.material as THREE.MeshStandardMaterial).opacity = alpha * 0.85;
    }

    for (const r of this.ripplePool) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const scale = 0.4 + progress * r.maxScale;
      r.mesh.scale.setScalar(scale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.48;
    }
  }

  private applyOarTransforms(b: BoatEntity): void {
    // Left oar sits on -X gunwale (blade extends toward -X)
    // Positive Z rotation lifts -X tip UP; negative Z rotation dips -X tip DOWN into water!
    b.leftOarPivot.rotation.set(0, b.leftSweepAngle, b.leftDipAngle);
    // Right oar sits on +X gunwale (blade extends toward +X)
    // Negative Z rotation lifts +X tip UP; positive Z rotation dips +X tip DOWN into water!
    b.rightOarPivot.rotation.set(0, -b.rightSweepAngle, -b.rightDipAngle);
  }

  private isWaterNavigable(x: number, z: number): boolean {
    if (Math.abs(x) > ISLAND_HALF_SIZE - 20 || Math.abs(z) > ISLAND_HALF_SIZE - 20) return false;
    // Allow shallow draft up to 0.10m below surface so boats can pull close to beaches & piers
    return this.field.getHeight(x, z) < WATER_LEVEL + 0.08;
  }

  /**
   * Simulates realistic hydrodynamics, left/right oar cycles, water splashes, and returns seated pose for PlayerController.
   */
  update(
    dt: number,
    input: BoatRowInput,
    windStrength: number,
    colliders: CylinderCollider[]
  ): SeatedRowingPose | null {
    const cdt = Math.min(0.05, dt);
    this.time += cdt;
    this.updateParticles(cdt);

    let pose: SeatedRowingPose | null = null;

    for (const b of this.boats) {
      const isControlled = b === this.activeBoat;
      const waveAmp = 0.075 + windStrength * 0.11;
      const waveBob = Math.sin(this.time * 1.9 + b.position.x * 0.08) * waveAmp;
      const wavePitch = Math.cos(this.time * 1.6 + b.position.z * 0.07) * (0.025 + windStrength * 0.035);
      const waveRoll = Math.sin(this.time * 1.45 + b.position.x * 0.09) * (0.035 + windStrength * 0.045);

      if (b.creakCooldown > 0) b.creakCooldown -= cdt;

      let forwardThrust = 0;
      let turnTorque = 0;
      let braking = false;

      if (isControlled) {
        if (b.state === 'entering') {
          b.stateTimer += cdt;
          const alpha = Math.min(1, b.stateTimer / 0.5);
          b.seatAnchor.getWorldPosition(this.transitionTargetPos);
          this.tmpVecA.lerpVectors(this.transitionStartPos, this.transitionTargetPos, alpha * alpha * (3 - 2 * alpha));
          b.seatAnchor.getWorldQuaternion(this.tmpQuat);
          if (alpha >= 1) {
            b.state = 'seated';
            b.stateTimer = 0;
          }
          pose = {
            active: true,
            transitionAlpha: alpha,
            torsoLean: 0,
            leftArmSweep: 0,
            rightArmSweep: 0,
            leftArmLift: 0,
            rightArmLift: 0,
            seatWorldPos: this.tmpVecA.clone(),
            seatWorldQuat: this.tmpQuat.clone(),
          };
        } else if (b.state === 'exiting') {
          b.stateTimer += cdt;
          const alpha = Math.min(1, b.stateTimer / 0.42);
          this.tmpVecA.lerpVectors(this.transitionStartPos, this.transitionTargetPos, alpha);
          this.tmpVecA.y += Math.sin(alpha * Math.PI) * 0.55;
          b.seatAnchor.getWorldQuaternion(this.tmpQuat);
          if (alpha >= 1) {
            const cb = this.exitCallback;
            const exitPos = this.transitionTargetPos.clone();
            const exitYaw = b.yaw;
            this.exitCallback = null;
            b.state = 'idle';
            this.activeBoat = null;
            this.bus.emit('boat:telemetry', null);
            cb?.(exitPos, exitYaw);
          } else {
            pose = {
              active: true,
              transitionAlpha: 1 - alpha,
              torsoLean: 0,
              leftArmSweep: 0,
              rightArmSweep: 0,
              leftArmLift: 0,
              rightArmLift: 0,
              seatWorldPos: this.tmpVecA.clone(),
              seatWorldQuat: this.tmpQuat.clone(),
            };
          }
        } else {
          // Active seated control: compute independent Left & Right oar commands!
          const cadenceBase = (input.powerStroke ? 5.2 : 3.85) * (Math.abs(input.steer) > 0.2 ? 1.2 : 1.0);
          let leftCmd = 0;  // +1 forward pull, -1 reverse push, 0 rest
          let rightCmd = 0;

          if (input.brake) {
            braking = true;
            b.state = 'stopping';
          } else {
            const hasThrottle = Math.abs(input.throttle) > 0.08;
            const hasSteer = Math.abs(input.steer) > 0.08;

            if (hasThrottle || hasSteer) {
              // Forward (+throttle) pulls both oars; steer right (+steer) drives Left oar strongly & back-waters Right oar!
              leftCmd = THREE.MathUtils.clamp(input.throttle + input.steer * 0.95, -1, 1);
              rightCmd = THREE.MathUtils.clamp(input.throttle - input.steer * 0.95, -1, 1);
              b.state = 'rowing';
              // Subtle keel/skeg hydrodynamic steering response so turning begins smoothly even mid-recovery
              if (hasSteer) {
                turnTorque -= input.steer * 0.95;
              }
            } else {
              b.state = b.velocity.length() > 0.6 ? 'stopping' : 'seated';
            }
          }

          // Update Left & Right Oar Elliptical Stroke Cycles
          const strokePower = input.powerStroke ? 1.48 : 1.0;

          // Left Oar
          if (braking) {
            b.leftSweepAngle += (0 - b.leftSweepAngle) * Math.min(1, cdt * 7);
            b.leftDipAngle += (-0.34 - b.leftDipAngle) * Math.min(1, cdt * 9);
            if (!b.leftInWater && b.velocity.length() > 1.2) {
              b.leftBladeTip.getWorldPosition(this.tmpVecB);
              this.spawnSplash(this.tmpVecB, 0.85);
              this.bus.emit('audio:sfx', { kind: 'oar_dip' });
            }
            b.leftInWater = true;
          } else if (Math.abs(leftCmd) > 0.1) {
            b.leftDirection = Math.sign(leftCmd);
            b.leftPhase = (b.leftPhase + cdt * cadenceBase * Math.max(0.55, Math.abs(leftCmd))) % (Math.PI * 2);
            const sinP = Math.sin(b.leftPhase);
            const cosP = Math.cos(b.leftPhase);
            const inWater = sinP > 0.08;
            b.leftSweepAngle = -cosP * 0.56 * b.leftDirection;
            b.leftDipAngle = inWater ? -0.14 - sinP * 0.24 : 0.06 - sinP * 0.22;

            if (inWater) {
              const strokeImpulse = sinP * Math.abs(leftCmd) * strokePower;
              forwardThrust += strokeImpulse * b.leftDirection * 5.6;
              turnTorque -= strokeImpulse * b.leftDirection * 2.05;
            }
            if (inWater && !b.leftInWater) {
              b.leftBladeTip.getWorldPosition(this.tmpVecB);
              this.spawnSplash(this.tmpVecB, 0.75 * strokePower);
              this.bus.emit('audio:sfx', { kind: 'oar_dip' });
              if (b.creakCooldown <= 0) {
                b.creakCooldown = 2.6;
                this.bus.emit('audio:sfx', { kind: 'boat_creak' });
              }
            } else if (!inWater && b.leftInWater) {
              b.leftBladeTip.getWorldPosition(this.tmpVecB);
              this.spawnSplash(this.tmpVecB, 0.45);
            }
            b.leftInWater = inWater;
          } else {
            b.leftSweepAngle += (0 - b.leftSweepAngle) * Math.min(1, cdt * 4.5);
            b.leftDipAngle += (0.18 - b.leftDipAngle) * Math.min(1, cdt * 4.5);
            b.leftInWater = false;
          }

          // Right Oar
          if (braking) {
            b.rightSweepAngle += (0 - b.rightSweepAngle) * Math.min(1, cdt * 7);
            b.rightDipAngle += (-0.34 - b.rightDipAngle) * Math.min(1, cdt * 9);
            if (!b.rightInWater && b.velocity.length() > 1.2) {
              b.rightBladeTip.getWorldPosition(this.tmpVecB);
              this.spawnSplash(this.tmpVecB, 0.85);
            }
            b.rightInWater = true;
          } else if (Math.abs(rightCmd) > 0.1) {
            b.rightDirection = Math.sign(rightCmd);
            b.rightPhase = (b.rightPhase + cdt * cadenceBase * Math.max(0.55, Math.abs(rightCmd))) % (Math.PI * 2);
            const sinP = Math.sin(b.rightPhase);
            const cosP = Math.cos(b.rightPhase);
            const inWater = sinP > 0.08;
            b.rightSweepAngle = -cosP * 0.56 * b.rightDirection;
            b.rightDipAngle = inWater ? -0.14 - sinP * 0.24 : 0.06 - sinP * 0.22;

            if (inWater) {
              const strokeImpulse = sinP * Math.abs(rightCmd) * strokePower;
              forwardThrust += strokeImpulse * b.rightDirection * 5.6;
              turnTorque += strokeImpulse * b.rightDirection * 2.05;
            }
            if (inWater && !b.rightInWater) {
              b.rightBladeTip.getWorldPosition(this.tmpVecB);
              this.spawnSplash(this.tmpVecB, 0.75 * strokePower);
              if (!b.leftInWater) {
                this.bus.emit('audio:sfx', { kind: 'oar_dip' });
              }
            } else if (!inWater && b.rightInWater) {
              b.rightBladeTip.getWorldPosition(this.tmpVecB);
              this.spawnSplash(this.tmpVecB, 0.45);
            }
            b.rightInWater = inWater;
          } else {
            b.rightSweepAngle += (0 - b.rightSweepAngle) * Math.min(1, cdt * 4.5);
            b.rightDipAngle += (0.18 - b.rightDipAngle) * Math.min(1, cdt * 4.5);
            b.rightInWater = false;
          }
        }
      } else {
        // Unoccupied anchored boat: oars rest smoothly
        b.leftSweepAngle += (0 - b.leftSweepAngle) * Math.min(1, cdt * 3);
        b.rightSweepAngle += (0 - b.rightSweepAngle) * Math.min(1, cdt * 3);
        b.leftDipAngle += (0.24 - b.leftDipAngle) * Math.min(1, cdt * 3);
        b.rightDipAngle += (0.24 - b.rightDipAngle) * Math.min(1, cdt * 3);
      }

      // === HYDRODYNAMIC PHYSICS INTEGRATION ===
      const fwdX = Math.sin(b.yaw);
      const fwdZ = Math.cos(b.yaw);
      const rightX = Math.cos(b.yaw);
      const rightZ = -Math.sin(b.yaw);

      // Apply stroke impulse along hull forward axis
      b.velocity.x += fwdX * forwardThrust * cdt;
      b.velocity.z += fwdZ * forwardThrust * cdt;

      // Decompose velocity into forward & lateral components for realistic keel resistance
      let vFwd = b.velocity.x * fwdX + b.velocity.z * fwdZ;
      let vLat = b.velocity.x * rightX + b.velocity.z * rightZ;

      // Quadratic water drag + strong lateral keel drag + extra hold-water braking drag
      const fwdDrag = braking ? 3.8 : 0.72 + Math.abs(vFwd) * 0.085;
      const latDrag = 4.6;
      vFwd *= Math.max(0, 1 - fwdDrag * cdt);
      vLat *= Math.max(0, 1 - latDrag * cdt);

      // Realistic speed cap (~11.5 m/s power stroke, ~8.2 m/s cruising, ~4.5 m/s reverse)
      vFwd = THREE.MathUtils.clamp(vFwd, -4.6, 11.8);

      b.velocity.x = fwdX * vFwd + rightX * vLat;
      b.velocity.z = fwdZ * vFwd + rightZ * vLat;

      // Angular inertia & water yaw damping
      b.angularVelocity += turnTorque * cdt;
      const angDrag = braking ? 4.4 : 2.35;
      b.angularVelocity *= Math.max(0, 1 - angDrag * cdt);
      b.angularVelocity = THREE.MathUtils.clamp(b.angularVelocity, -1.85, 1.85);
      b.yaw += b.angularVelocity * cdt;

      // Attempt movement with hull shore/obstacle collision checks
      const nextX = b.position.x + b.velocity.x * cdt;
      const nextZ = b.position.z + b.velocity.z * cdt;
      const bowX = nextX + Math.sin(b.yaw) * 1.9;
      const bowZ = nextZ + Math.cos(b.yaw) * 1.9;
      const sternX = nextX - Math.sin(b.yaw) * 1.7;
      const sternZ = nextZ - Math.cos(b.yaw) * 1.7;

      let blocked = !this.isWaterNavigable(nextX, nextZ) || !this.isWaterNavigable(bowX, bowZ) || !this.isWaterNavigable(sternX, sternZ);
      if (!blocked) {
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          if (c.minY > 3.5 || c.maxY < -1.5) continue;
          const dx = nextX - c.x;
          const dz = nextZ - c.z;
          const minR = c.radius + 1.35;
          if (dx * dx + dz * dz < minR * minR) {
            blocked = true;
            break;
          }
        }
      }

      if (!blocked) {
        b.position.x = nextX;
        b.position.z = nextZ;
      } else {
        // Gentle shoreline bounce-back so boat never gets permanently wedged on a beach or pier
        b.velocity.multiplyScalar(-0.28);
        const allowX = this.isWaterNavigable(nextX, b.position.z);
        const allowZ = this.isWaterNavigable(b.position.x, nextZ);
        if (allowX) b.position.x = nextX;
        if (allowZ) b.position.z = nextZ;
      }

      // Dynamic hull buoyancy, pitch surge, and centrifugal turning roll!
      const targetPitch = wavePitch - THREE.MathUtils.clamp(forwardThrust * 0.0085, -0.08, 0.11) - THREE.MathUtils.clamp(vFwd * 0.008, -0.04, 0.07);
      const targetRoll = waveRoll + THREE.MathUtils.clamp(b.angularVelocity * 0.12, -0.18, 0.18);
      b.pitch += (targetPitch - b.pitch) * Math.min(1, cdt * 5.5);
      b.roll += (targetRoll - b.roll) * Math.min(1, cdt * 5.5);

      b.root.position.y = WATER_LEVEL + 0.08 + waveBob;
      b.root.rotation.y = b.yaw;
      b.hullGroup.rotation.x = b.pitch;
      b.hullGroup.rotation.z = b.roll;

      this.applyOarTransforms(b);

      // Trailing stern wake ripples when moving across water
      const speed = Math.hypot(b.velocity.x, b.velocity.z);
      if (speed > 0.85) {
        b.wakeTimer -= cdt * (0.8 + speed * 0.35);
        if (b.wakeTimer <= 0) {
          b.wakeTimer = 0.28;
          const wakeX = b.position.x - Math.sin(b.yaw) * 2.15;
          const wakeZ = b.position.z - Math.cos(b.yaw) * 2.15;
          this.spawnRipple(wakeX, wakeZ, 2.8 + speed * 0.35, 1.45);
        }
      }

      // Build final world-space seated pose for PlayerController after hull transforms update
      if (isControlled && (b.state === 'seated' || b.state === 'rowing' || b.state === 'stopping')) {
        b.root.updateMatrixWorld(true);
        b.seatAnchor.getWorldPosition(this.tmpVecA);
        b.seatAnchor.getWorldQuaternion(this.tmpQuat);
        const avgSweep = (b.leftSweepAngle + b.rightSweepAngle) * 0.5;
        pose = {
          active: true,
          transitionAlpha: 1,
          torsoLean: avgSweep * 0.42,
          leftArmSweep: b.leftSweepAngle / 0.56,
          rightArmSweep: b.rightSweepAngle / 0.56,
          leftArmLift: b.leftDipAngle / 0.35,
          rightArmLift: b.rightDipAngle / 0.35,
          seatWorldPos: this.tmpVecA.clone(),
          seatWorldQuat: this.tmpQuat.clone(),
        };

        this.bus.emit('boat:telemetry', {
          active: true,
          state: b.state,
          speedKnots: Number((speed * 1.94384).toFixed(1)),
          braking,
          powerStroke: input.powerStroke && b.state === 'rowing',
          boatName: b.label,
        });
      }
    }

    return pose;
  }
}
