import * as THREE from 'three';
import { EventBus } from '../core/EventBus';
import { InteractableObject } from '../core/types';

export interface ActiveWorldInteractable {
  data: InteractableObject;
  object3D?: THREE.Object3D;
  beacon?: THREE.Mesh;
}

export class InteractionSystem {
  private items = new Map<string, ActiveWorldInteractable>();
  private scene: THREE.Scene;
  private bus: EventBus;
  private focusedId: string | null = null;
  private beaconMat: THREE.MeshBasicMaterial;
  private beaconGeom: THREE.OctahedronGeometry;
  private time = 0;

  constructor(scene: THREE.Scene, bus: EventBus) {
    this.scene = scene;
    this.bus = bus;
    this.beaconGeom = new THREE.OctahedronGeometry(0.32, 0);
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xf7c95c,
      transparent: true,
      opacity: 0.72,
      wireframe: false,
    });
  }

  register(data: InteractableObject, object3D?: THREE.Object3D, showBeacon = false): void {
    let beacon: THREE.Mesh | undefined;
    if (showBeacon && !data.consumed) {
      beacon = new THREE.Mesh(this.beaconGeom, this.beaconMat.clone());
      beacon.position.set(data.x, data.y + 2.1, data.z);
      this.scene.add(beacon);
    }
    this.items.set(data.id, { data, object3D, beacon });
  }

  getById(id: string): ActiveWorldInteractable | undefined {
    return this.items.get(id);
  }

  getAll(): InteractableObject[] {
    return Array.from(this.items.values()).map((v) => v.data);
  }

  markConsumed(id: string): void {
    const item = this.items.get(id);
    if (!item) return;
    item.data.consumed = true;
    if (item.beacon) {
      this.scene.remove(item.beacon);
      item.beacon = undefined;
    }
    if (item.object3D && (item.data.type === 'collectible' || item.data.type === 'resource')) {
      item.object3D.visible = false;
    }
  }

  unlockDoor(id: string): void {
    const item = this.items.get(id);
    if (!item) return;
    item.data.locked = false;
    item.data.prompt = 'Door Unlocked — Passage Open';
    if (item.object3D) {
      item.object3D.position.y -= 3.8;
    }
  }

  update(dt: number, playerPos: THREE.Vector3): InteractableObject | null {
    this.time += dt;

    let closest: ActiveWorldInteractable | null = null;
    let bestDist = Infinity;

    for (const entry of this.items.values()) {
      if (entry.beacon && !entry.data.consumed) {
        entry.beacon.rotation.y = this.time * 1.6;
        entry.beacon.position.y = entry.data.y + 2.1 + Math.sin(this.time * 2.5 + entry.data.x) * 0.28;
      }
      if (entry.data.consumed) continue;

      const d = Math.hypot(entry.data.x - playerPos.x, entry.data.z - playerPos.z);
      const dy = Math.abs(entry.data.y - playerPos.y);
      if (d <= entry.data.radius && dy < 6.5 && d < bestDist) {
        bestDist = d;
        closest = entry;
      }
    }

    const nextFocusId = closest ? closest.data.id : null;
    if (nextFocusId !== this.focusedId) {
      this.focusedId = nextFocusId;
      if (closest) {
        this.bus.emit('interactable:focus', {
          label: closest.data.label,
          prompt: closest.data.prompt,
          locked: closest.data.locked,
        });
      } else {
        this.bus.emit('interactable:focus', null);
      }
    }

    return closest ? closest.data : null;
  }

  getFocused(): InteractableObject | null {
    if (!this.focusedId) return null;
    const item = this.items.get(this.focusedId);
    if (!item || item.data.consumed) return null;
    return item.data;
  }
}
