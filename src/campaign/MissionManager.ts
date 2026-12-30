import * as THREE from 'three';
import { EventBus } from '../core/EventBus';
import { BiomeId, MissionDefinition, MissionObjective } from '../core/types';
import { IslandTerrainField } from '../world/IslandNoise';
import { SurvivalSystem } from '../player/SurvivalSystem';
import { CAMPAIGN_MISSIONS } from './MissionData';

export class MissionManager {
  public missions: MissionDefinition[];
  public currentMissionId = 1;
  public completedMissionIds = new Set<number>();
  public puzzleCounts = new Map<string, Set<string>>();

  private bus: EventBus;
  private survival: SurvivalSystem;
  private field: IslandTerrainField;

  private waypointBeam: THREE.Mesh;
  private waypointRing: THREE.Mesh;
  private time = 0;

  constructor(scene: THREE.Scene, bus: EventBus, survival: SurvivalSystem, field: IslandTerrainField) {
    this.bus = bus;
    this.survival = survival;
    this.field = field;
    this.missions = this.cloneMissions();

    // 3D Golden Waypoint Sky-Beam for current active objective
    const beamGeom = new THREE.CylinderGeometry(0.18, 0.55, 65, 10, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf7c95c,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waypointBeam = new THREE.Mesh(beamGeom, beamMat);
    scene.add(this.waypointBeam);

    const ringGeom = new THREE.RingGeometry(1.5, 2.2, 24);
    ringGeom.rotateX(-Math.PI / 2);
    this.waypointRing = new THREE.Mesh(
      ringGeom,
      new THREE.MeshBasicMaterial({ color: 0xf7c95c, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    scene.add(this.waypointRing);
  }

  private cloneMissions(): MissionDefinition[] {
    return CAMPAIGN_MISSIONS.map((m) => ({
      ...m,
      objectives: m.objectives.map((o) => ({ ...o })),
      rewards: { ...m.rewards, items: m.rewards.items ? m.rewards.items.map((i) => ({ ...i })) : undefined },
    }));
  }

  reset(): void {
    this.missions = this.cloneMissions();
    this.currentMissionId = 1;
    this.completedMissionIds.clear();
    this.puzzleCounts.clear();
    this.bus.emit('mission:updated', {
      missionId: 1,
      title: this.getCurrentMission()?.title ?? '',
    });
  }

  loadState(
    currentMissionId: number,
    completedIds: number[],
    objectiveProgress: Record<string, { completed: boolean; currentCount: number }>
  ): void {
    this.missions = this.cloneMissions();
    this.currentMissionId = currentMissionId;
    this.completedMissionIds = new Set(completedIds);
    for (const m of this.missions) {
      for (const obj of m.objectives) {
        const saved = objectiveProgress[obj.id];
        if (saved) {
          obj.completed = saved.completed;
          obj.currentCount = saved.currentCount;
        }
      }
    }
    this.bus.emit('mission:updated', {
      missionId: this.currentMissionId,
      title: this.getCurrentMission()?.title ?? '',
    });
  }

  exportObjectiveProgress(): Record<string, { completed: boolean; currentCount: number }> {
    const out: Record<string, { completed: boolean; currentCount: number }> = {};
    for (const m of this.missions) {
      for (const obj of m.objectives) {
        out[obj.id] = { completed: obj.completed, currentCount: obj.currentCount ?? 0 };
      }
    }
    return out;
  }

  getCurrentMission(): MissionDefinition | undefined {
    return this.missions.find((m) => m.id === this.currentMissionId);
  }

  getActiveObjective(): MissionObjective | undefined {
    const m = this.getCurrentMission();
    if (!m) return undefined;
    return m.objectives.find((o) => !o.completed);
  }

  selectMission(missionId: number): boolean {
    const target = this.missions.find((m) => m.id === missionId);
    if (!target) return false;
    this.currentMissionId = missionId;
    this.bus.emit('mission:updated', { missionId: target.id, title: target.title });
    this.bus.emit('toast:show', {
      title: `Mission ${target.id} Active`,
      message: target.title,
      tone: 'gold',
    });
    return true;
  }

  onItemCollected(itemId: string): void {
    let changed = false;
    for (const m of this.missions) {
      for (const obj of m.objectives) {
        if (!obj.completed && obj.type === 'collect_item' && obj.targetId === itemId) {
          obj.completed = true;
          changed = true;
        }
      }
    }
    if (changed) this.evaluateCurrentMission();
  }

  onInteract(targetId: string): void {
    let changed = false;
    const m = this.getCurrentMission();
    if (m) {
      for (const obj of m.objectives) {
        if (!obj.completed && obj.type === 'interact' && obj.targetId === targetId) {
          obj.completed = true;
          changed = true;
        }
      }
    }
    if (changed) this.evaluateCurrentMission();
  }

  onCrafted(craftedItemId?: string): void {
    const m = this.getCurrentMission();
    if (!m) return;
    let changed = false;
    for (const obj of m.objectives) {
      if (!obj.completed && obj.type === 'craft_item') {
        if (obj.targetId && craftedItemId && obj.targetId !== craftedItemId) continue;
        obj.currentCount = (obj.currentCount ?? 0) + 1;
        if (obj.currentCount >= (obj.targetCount ?? 1)) {
          obj.completed = true;
        }
        changed = true;
      }
    }
    if (changed) this.evaluateCurrentMission();
  }

  onPuzzleStep(puzzleGroup: string, pillarId: string): { count: number; solved: boolean } {
    if (!this.puzzleCounts.has(puzzleGroup)) {
      this.puzzleCounts.set(puzzleGroup, new Set());
    }
    const set = this.puzzleCounts.get(puzzleGroup)!;
    set.add(pillarId);

    const count = set.size;
    let solved = false;
    for (const m of this.missions) {
      for (const obj of m.objectives) {
        if (obj.type === 'solve_puzzle' && obj.targetId === puzzleGroup) {
          obj.currentCount = count;
          if (count >= (obj.targetCount ?? 3)) {
            obj.completed = true;
            solved = true;
          }
        }
      }
    }
    this.evaluateCurrentMission();
    return { count, solved };
  }

  onBiomesDiscovered(discovered: Set<BiomeId>): void {
    let changed = false;
    for (const m of this.missions) {
      for (const obj of m.objectives) {
        if (!obj.completed && obj.type === 'discover_biomes') {
          obj.currentCount = discovered.size;
          if (discovered.size >= (obj.targetCount ?? 8)) {
            obj.completed = true;
          }
          changed = true;
        }
      }
    }
    if (changed) this.evaluateCurrentMission();
  }

  private evaluateCurrentMission(): void {
    const m = this.getCurrentMission();
    if (!m) return;

    this.bus.emit('mission:updated', { missionId: m.id, title: m.title });

    if (m.objectives.every((o) => o.completed) && !this.completedMissionIds.has(m.id)) {
      this.completedMissionIds.add(m.id);
      this.survival.stats.xp += m.rewards.xp;
      if (m.rewards.items) {
        for (const item of m.rewards.items) {
          this.survival.addItem(
            {
              id: item.id,
              name: item.name,
              category: item.category,
              description: item.description,
              icon: item.icon,
            },
            item.quantity
          );
        }
      }
      if (m.id === 6) this.survival.stats.hasResearchKeycard = true;
      if (m.id === 9) this.survival.stats.hasAncientKey = true;

      const nextMission = this.missions.find((mm) => mm.id > m.id && !this.completedMissionIds.has(mm.id));
      const nextId = nextMission ? nextMission.id : null;

      this.bus.emit('audio:sfx', { kind: 'mission' });
      this.bus.emit('stats:changed', undefined);
      this.bus.emit('mission:completed', {
        missionId: m.id,
        title: m.title,
        xp: m.rewards.xp,
        nextMissionId: nextId,
      });

      if (nextId !== null) {
        this.currentMissionId = nextId;
        this.bus.emit('mission:updated', {
          missionId: nextId,
          title: this.getCurrentMission()?.title ?? '',
        });
      }
    }
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    this.time += dt;
    const activeObj = this.getActiveObjective();

    if (activeObj && activeObj.targetX !== undefined && activeObj.targetZ !== undefined) {
      // Check reach_location and navigate_boat completion
      if (activeObj.type === 'reach_location' || activeObj.type === 'navigate_boat') {
        const dist = Math.hypot(playerPos.x - activeObj.targetX, playerPos.z - activeObj.targetZ);
        if (dist <= (activeObj.targetRadius ?? 24)) {
          activeObj.completed = true;
          this.evaluateCurrentMission();
        }
      }

      const wy = Math.max(0.5, this.field.getHeight(activeObj.targetX, activeObj.targetZ));
      this.waypointBeam.visible = true;
      this.waypointRing.visible = true;
      this.waypointBeam.position.set(activeObj.targetX, wy + 32, activeObj.targetZ);
      this.waypointRing.position.set(activeObj.targetX, wy + 0.35, activeObj.targetZ);
      const pulse = 1 + Math.sin(this.time * 3.0) * 0.18;
      this.waypointRing.scale.setScalar(pulse);
    } else {
      this.waypointBeam.visible = false;
      this.waypointRing.visible = false;
    }
  }
}
