import * as THREE from 'three';
import { IslandTerrainField } from '../world/IslandNoise';
import { ControlSettings } from '../core/types';

export class ThirdPersonCamera {
  public camera: THREE.PerspectiveCamera;
  public yaw = Math.PI; // Facing north inland from southern beach
  public pitch = 0.26;
  public distance = 5.4;

  private currentLookAt = new THREE.Vector3();
  private currentPos = new THREE.Vector3();
  private field: IslandTerrainField;
  private controls: ControlSettings;

  public cinematicMode = true;
  private cinematicTime = 0;

  constructor(camera: THREE.PerspectiveCamera, field: IslandTerrainField, controls: ControlSettings) {
    this.camera = camera;
    this.field = field;
    this.controls = controls;
  }

  updateSettings(controls: ControlSettings): void {
    this.controls = controls;
  }

  applyLookDelta(dx: number, dy: number, isTouch = false): void {
    if (this.cinematicMode) return;
    const sens = (isTouch ? this.controls.touchSensitivity * 0.0055 : this.controls.mouseSensitivity * 0.0024);
    this.yaw -= dx * sens;
    const ySign = this.controls.invertY ? -1 : 1;
    this.pitch = Math.max(-0.45, Math.min(1.18, this.pitch + dy * sens * ySign));
  }

  adjustZoom(deltaY: number): void {
    this.distance = Math.max(2.8, Math.min(10.5, this.distance + deltaY * 0.004));
  }

  snapToTarget(targetPos: THREE.Vector3): void {
    this.currentLookAt.set(targetPos.x, targetPos.y + 1.65, targetPos.z);
    const offset = this.computeOffset(this.distance);
    this.currentPos.copy(this.currentLookAt).add(offset);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }

  private computeOffset(dist: number): THREE.Vector3 {
    const horiz = Math.cos(this.pitch) * dist;
    const vert = Math.sin(this.pitch) * dist;
    return new THREE.Vector3(Math.sin(this.yaw) * horiz, vert, Math.cos(this.yaw) * horiz);
  }

  update(
    dt: number,
    targetPos: THREE.Vector3,
    isSprinting: boolean,
    inBoat: boolean,
    isCrouching: boolean,
    boatYaw?: number
  ): void {
    if (this.cinematicMode) {
      this.cinematicTime += dt;
      // Sweeping cinematic orbital flyover across the Forbidden Island!
      const angle = this.cinematicTime * 0.11;
      const radius = 195 + Math.sin(this.cinematicTime * 0.07) * 55;
      const cx = Math.sin(angle) * radius;
      const cz = Math.cos(angle) * radius + 40;
      const groundH = Math.max(0, this.field.getHeight(cx, cz));
      this.camera.position.set(cx, groundH + 46 + Math.sin(this.cinematicTime * 0.15) * 14, cz);
      this.camera.lookAt(0, 14, -40);
      return;
    }

    // Gentle boat-stern follow alignment so player always has a clear view of oars and water ahead
    if (inBoat && boatYaw !== undefined) {
      const desiredCamYaw = boatYaw + Math.PI;
      let diff = desiredCamYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 1.15);
    }

    const desiredDist = inBoat ? Math.max(5.6, this.distance + 1.4) : isSprinting ? this.distance + 0.7 : this.distance;
    const headHeight = isCrouching ? 1.15 : inBoat ? 1.55 : 1.72;
    const desiredLook = new THREE.Vector3(targetPos.x, targetPos.y + headHeight, targetPos.z);

    // Camera collision ray-step against terrain height and water surface
    let safeDist = desiredDist;
    const dir = this.computeOffset(1).normalize();
    for (let step = 0.25; step <= 1.0; step += 0.15) {
      const testDist = desiredDist * step;
      const tx = desiredLook.x + dir.x * testDist;
      const ty = desiredLook.y + dir.y * testDist;
      const tz = desiredLook.z + dir.z * testDist;
      const terrainY = Math.max(0.45, this.field.getHeight(tx, tz) + 0.65);
      if (ty < terrainY) {
        safeDist = Math.max(2.0, testDist * 0.85);
        break;
      }
    }

    const desiredPos = desiredLook.clone().addScaledVector(dir, safeDist);
    const minY = Math.max(0.65, this.field.getHeight(desiredPos.x, desiredPos.z) + 0.6);
    if (desiredPos.y < minY) {
      desiredPos.y = minY;
    }

    const lerpAmt = Math.min(1, dt * (inBoat ? 8.5 : 11));
    this.currentLookAt.lerp(desiredLook, lerpAmt);
    this.currentPos.lerp(desiredPos, lerpAmt);

    // Dynamic FOV kick for sprinting & boat traversal
    const targetFov = inBoat ? 66 : isSprinting ? 69 : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }
}
