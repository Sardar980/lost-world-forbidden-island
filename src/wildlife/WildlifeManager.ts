import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { EventBus } from '../core/EventBus';
import { WildlifeBehaviorState, WildlifeSpeciesId } from '../core/types';
import { BIOMES, WATER_LEVEL } from '../world/BiomeData';
import { IslandTerrainField } from '../world/IslandNoise';
import { SurvivalSystem } from '../player/SurvivalSystem';
import { ALL_WILDLIFE_IDS, WILDLIFE_SPECIES, WildlifeSpeciesSpec } from './WildlifeSpecies';
import { ConstructedAnimalVisual, WildlifeMeshFactory } from './WildlifeMeshFactory';

export interface WildlifeAgent {
  id: string;
  species: WildlifeSpeciesId;
  spec: WildlifeSpeciesSpec;
  visual: ConstructedAnimalVisual;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  state: WildlifeBehaviorState;
  stateTimer: number;
  animPhase: number;
  attackCooldown: number;
  callCooldown: number;
  perchHeight: number;
}

export class WildlifeManager {
  private group = new THREE.Group();
  private field: IslandTerrainField;
  private factory: WildlifeMeshFactory;
  private survival: SurvivalSystem;
  private bus: EventBus;

  public agents: WildlifeAgent[] = [];
  public nearestPredatorDist = Infinity;

  private maxActiveCount = 84;
  private callEmitCallback?: (soundKey: string, pos: THREE.Vector3) => void;

  constructor(
    scene: THREE.Scene,
    assets: AssetManager,
    field: IslandTerrainField,
    survival: SurvivalSystem,
    bus: EventBus
  ) {
    this.field = field;
    this.factory = new WildlifeMeshFactory(assets);
    this.survival = survival;
    this.bus = bus;
    this.group.name = 'LivingWildlifeEcosystem';
    scene.add(this.group);
  }

  setCallAudioHandler(cb: (soundKey: string, pos: THREE.Vector3) => void): void {
    this.callEmitCallback = cb;
  }

  setWildlifeLimit(count: number): void {
    this.maxActiveCount = Math.max(24, count);
    for (let i = 0; i < this.agents.length; i++) {
      this.agents[i].visual.root.visible = i < this.maxActiveCount;
    }
  }

  populateEcosystem(targetCount = 84): void {
    this.maxActiveCount = targetCount;
    // Guarantee EVERY ONE of the 19 wildlife species spawns in its authentic home biome!
    let idx = 0;
    for (const speciesId of ALL_WILDLIFE_IDS) {
      const spec = WILDLIFE_SPECIES[speciesId];
      const copies =
        speciesId === 'deer' || speciesId === 'parrot' || speciesId === 'forest_bird' || speciesId === 'butterfly'
          ? 7
          : speciesId === 'monkey' || speciesId === 'fox' || speciesId === 'rabbit' || speciesId === 'wild_boar' || speciesId === 'insects'
            ? 5
            : speciesId === 'tiger' || speciesId === 'leopard' || speciesId === 'bear' || speciesId === 'crocodile' || speciesId === 'eagle' || speciesId === 'elephant'
              ? 3
              : 4;

      for (let c = 0; c < copies; c++) {
        const biomeId = spec.biomes[c % spec.biomes.length];
        const biome = BIOMES[biomeId];
        let sx = biome.center.x + (Math.random() - 0.5) * biome.radius * 1.15;
        let sz = biome.center.z + (Math.random() - 0.5) * biome.radius * 1.15;

        // Place crocodiles & turtles near river banks or sandy beaches
        if (speciesId === 'crocodile') {
          sz = -80 + c * 95 + (Math.random() - 0.5) * 35;
          sx = this.field.getRiverCenterX(sz) + (c % 2 === 0 ? 12 : -12);
        }

        let sy = this.field.getHeight(sx, sz);
        if (sy < WATER_LEVEL + 0.3 && !spec.flyHeight && !spec.aquaticEdge) {
          sx = biome.center.x + (Math.random() - 0.5) * 35;
          sz = biome.center.z + (Math.random() - 0.5) * 35;
          sy = Math.max(WATER_LEVEL + 0.6, this.field.getHeight(sx, sz));
        }
        if (spec.flyHeight) {
          sy = Math.max(WATER_LEVEL + 2, sy) + spec.flyHeight * (0.65 + Math.random() * 0.5);
        }

        const visual = this.factory.create(speciesId);
        visual.root.position.set(sx, sy, sz);
        this.group.add(visual.root);

        const initialState: WildlifeBehaviorState = spec.flyHeight ? 'fly' : 'wander';
        this.agents.push({
          id: `${speciesId}_${idx++}`,
          species: speciesId,
          spec,
          visual,
          position: new THREE.Vector3(sx, sy, sz),
          homePos: new THREE.Vector3(sx, sy, sz),
          targetPos: new THREE.Vector3(sx + (Math.random() - 0.5) * 30, sy, sz + (Math.random() - 0.5) * 30),
          yaw: Math.random() * Math.PI * 2,
          state: initialState,
          stateTimer: 3 + Math.random() * 8,
          animPhase: Math.random() * Math.PI * 2,
          attackCooldown: 0,
          callCooldown: 6 + Math.random() * 18,
          perchHeight: spec.flyHeight ?? 0,
        });
      }
    }
    this.setWildlifeLimit(targetCount);
  }

  getSpeciesCensus(): Record<WildlifeSpeciesId, number> {
    const map = {} as Record<WildlifeSpeciesId, number>;
    for (const id of ALL_WILDLIFE_IDS) map[id] = 0;
    for (const a of this.agents) map[a.species]++;
    return map;
  }

  private pickNextDecision(agent: WildlifeAgent): void {
    const r = Math.random();
    if (agent.spec.flyHeight) {
      if (agent.spec.category === 'bird' && r < 0.25) {
        // Birds land/perch on tree canopies and rest briefly!
        agent.state = 'perch';
        agent.stateTimer = 4 + Math.random() * 6;
        agent.targetPos.set(
          agent.position.x + (Math.random() - 0.5) * 28,
          Math.max(WATER_LEVEL + 6, this.field.getHeight(agent.position.x, agent.position.z) + 7.5),
          agent.position.z + (Math.random() - 0.5) * 28
        );
      } else {
        agent.state = 'fly';
        agent.stateTimer = 7 + Math.random() * 9;
        const a = Math.random() * Math.PI * 2;
        const dist = 25 + Math.random() * 65;
        const tx = agent.homePos.x + Math.cos(a) * dist;
        const tz = agent.homePos.z + Math.sin(a) * dist;
        const ty = Math.max(WATER_LEVEL + 3, this.field.getHeight(tx, tz)) + agent.spec.flyHeight * (0.7 + Math.random() * 0.55);
        agent.targetPos.set(tx, ty, tz);
      }
      return;
    }

    if (r < 0.18) {
      agent.state = 'rest';
      agent.stateTimer = 4 + Math.random() * 6;
    } else if (r < 0.38) {
      agent.state = 'eat';
      agent.stateTimer = 4 + Math.random() * 5;
    } else if (r < 0.52) {
      // Head toward nearby river edge to drink
      agent.state = 'drink';
      agent.stateTimer = 6 + Math.random() * 5;
      const riverX = this.field.getRiverCenterX(agent.position.z);
      const side = agent.position.x >= riverX ? 14 : -14;
      const tx = Math.abs(agent.position.x - riverX) < 110 ? riverX + side : agent.homePos.x + (Math.random() - 0.5) * 30;
      const tz = agent.position.z + (Math.random() - 0.5) * 24;
      agent.targetPos.set(tx, Math.max(WATER_LEVEL + 0.4, this.field.getHeight(tx, tz)), tz);
    } else {
      agent.state = 'wander';
      agent.stateTimer = 5 + Math.random() * 8;
      const a = Math.random() * Math.PI * 2;
      const dist = 12 + Math.random() * 44;
      const tx = agent.homePos.x + Math.cos(a) * dist;
      const tz = agent.homePos.z + Math.sin(a) * dist;
      agent.targetPos.set(tx, Math.max(WATER_LEVEL + 0.35, this.field.getHeight(tx, tz)), tz);
    }
  }

  update(dt: number, playerPos: THREE.Vector3, playerSpeed: number, isCrouching: boolean, inBoat: boolean): void {
    const clampedDt = Math.min(0.05, dt);
    this.nearestPredatorDist = Infinity;

    const soundFactor = isCrouching ? 0.58 : playerSpeed > 7.5 ? 1.55 : 1.0;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (i >= this.maxActiveCount) {
        a.visual.root.visible = false;
        continue;
      }

      const dxP = playerPos.x - a.position.x;
      const dzP = playerPos.z - a.position.z;
      const distToPlayer = Math.hypot(dxP, dzP);

      // Cull distant wildlife meshes & throttle AI updates outside 210m
      if (distToPlayer > 230) {
        a.visual.root.visible = false;
        continue;
      }
      a.visual.root.visible = true;

      if (a.attackCooldown > 0) a.attackCooldown -= clampedDt;
      a.callCooldown -= clampedDt;

      // Species-appropriate wildlife vocalization calls when player is within audible radius
      if (a.callCooldown <= 0 && a.spec.callSound && distToPlayer < 95) {
        a.callCooldown = 14 + Math.random() * 22;
        this.callEmitCallback?.(a.spec.callSound, a.position);
      }

      const effectiveDetect = a.spec.detectRadius * soundFactor;

      // Track nearest apex predator for danger music & HUD alertness
      if (a.spec.category === 'predator' || a.species === 'crocodile') {
        if (distToPlayer < this.nearestPredatorDist) {
          this.nearestPredatorDist = distToPlayer;
        }
      }

      // Reactive AI Transitions based on player proximity, sound, and species temperament
      if (a.spec.category === 'predator' || (a.species === 'crocodile' && !inBoat)) {
        if (distToPlayer < effectiveDetect && distToPlayer > 2.2) {
          a.state = distToPlayer < effectiveDetect * 0.65 ? 'hunt' : 'stalk';
          a.targetPos.copy(playerPos);
        } else if (distToPlayer <= 2.4 && a.attackCooldown <= 0) {
          a.state = 'defend';
          a.attackCooldown = 2.6;
          this.survival.applyDamage(a.spec.attackDamage, a.spec.name);
        } else if ((a.state === 'hunt' || a.state === 'stalk') && distToPlayer > effectiveDetect * 1.45) {
          this.pickNextDecision(a);
        }
      } else if (a.spec.fleeRadius > 0 && distToPlayer < a.spec.fleeRadius * soundFactor) {
        if (a.spec.flyHeight && a.state === 'perch') {
          // Birds startle and take off from trees!
          a.state = 'fly';
          a.stateTimer = 6;
          if (a.spec.callSound) this.callEmitCallback?.(a.spec.callSound, a.position);
        } else if (!a.spec.flyHeight) {
          a.state = 'flee';
          a.stateTimer = 4.5;
        }
        const awayLen = distToPlayer || 1;
        const fleeDist = 35;
        const tx = a.position.x - (dxP / awayLen) * fleeDist;
        const tz = a.position.z - (dzP / awayLen) * fleeDist;
        const ty = a.spec.flyHeight
          ? Math.max(WATER_LEVEL + 6, this.field.getHeight(tx, tz) + a.spec.flyHeight)
          : Math.max(WATER_LEVEL + 0.5, this.field.getHeight(tx, tz));
        a.targetPos.set(tx, ty, tz);
      }

      // Advance State Timer
      a.stateTimer -= clampedDt;
      if (a.stateTimer <= 0 && a.state !== 'hunt' && a.state !== 'stalk') {
        this.pickNextDecision(a);
      }

      // Movement Steering
      let speed = 0;
      if (a.state === 'flee' || a.state === 'hunt') speed = a.spec.runSpeed;
      else if (a.state === 'stalk') speed = a.spec.walkSpeed * 1.35;
      else if (a.state === 'wander' || a.state === 'drink' || a.state === 'fly') speed = a.spec.walkSpeed;

      if (speed > 0) {
        const tx = a.targetPos.x - a.position.x;
        const tz = a.targetPos.z - a.position.z;
        const dist = Math.hypot(tx, tz);
        if (dist > 1.2) {
          const nx = tx / dist;
          const nz = tz / dist;
          const nextX = a.position.x + nx * speed * clampedDt;
          const nextZ = a.position.z + nz * speed * clampedDt;

          const groundY = this.field.getHeight(nextX, nextZ);
          if (a.spec.flyHeight) {
            a.position.x = nextX;
            a.position.z = nextZ;
            const desiredY = Math.max(groundY + 4.5, a.targetPos.y);
            a.position.y += (desiredY - a.position.y) * Math.min(1, clampedDt * 2.0);
          } else if (groundY > WATER_LEVEL + 0.1 || a.spec.aquaticEdge) {
            a.position.x = nextX;
            a.position.z = nextZ;
            a.position.y = Math.max(WATER_LEVEL + 0.05, groundY);
          } else {
            // Avoid walking straight into deep ocean
            this.pickNextDecision(a);
          }

          const targetYaw = Math.atan2(nx, nz);
          let diff = targetYaw - a.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          a.yaw += diff * Math.min(1, clampedDt * 6.5);
        } else if (a.state !== 'hunt') {
          this.pickNextDecision(a);
        }
      }

      // Sync visual transform & drive skeletal/procedural animation!
      a.visual.root.position.copy(a.position);
      a.visual.root.rotation.y = a.yaw;

      const animRate = speed > 0 ? Math.max(1.2, speed * 1.15) : 1.0;
      a.animPhase += clampedDt * animRate;

      if (a.visual.mixer) {
        a.visual.mixer.timeScale = speed > 5 ? 1.55 : speed > 0 ? 1.0 : 0.35;
        a.visual.mixer.update(clampedDt);
      }

      // Articulated limbs stride
      for (let l = 0; l < a.visual.limbs.length; l++) {
        const phaseOffset = l % 2 === 0 ? 0 : Math.PI;
        a.visual.limbs[l].rotation.x = speed > 0.2 ? Math.sin(a.animPhase + phaseOffset) * 0.55 : 0;
      }

      // Wing flapping for birds & butterflies
      for (let w = 0; w < a.visual.wings.length; w++) {
        const sign = w === 0 ? 1 : -1;
        const flap = a.state === 'perch' ? 0.1 : Math.sin(a.animPhase * 4.5) * 0.65;
        a.visual.wings[w].rotation.z = sign * flap;
      }

      // Head grazing/eating/resting motion
      if (a.visual.head) {
        a.visual.head.rotation.x = a.state === 'eat' || a.state === 'drink' ? 0.42 + Math.sin(a.animPhase * 2) * 0.12 : 0;
      }

      // Snake slither / firefly swarm motion
      if (a.visual.segments) {
        for (let s = 0; s < a.visual.segments.length; s++) {
          if (a.species === 'snake') {
            a.visual.segments[s].position.x = Math.sin(a.animPhase * 2.5 - s * 0.7) * 0.14;
          } else {
            a.visual.segments[s].position.y = Math.sin(a.animPhase * 1.8 + s * 1.4) * 0.6;
          }
        }
      }
    }
  }
}
