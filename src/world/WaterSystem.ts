import * as THREE from 'three';
import { IslandTerrainField } from './IslandNoise';
import { WATER_LEVEL } from './BiomeData';

export class WaterSystem {
  private group = new THREE.Group();
  private oceanMesh: THREE.Mesh;
  private oceanGeom: THREE.PlaneGeometry;
  private oceanBaseY: Float32Array;
  private oceanMat: THREE.MeshStandardMaterial;

  private waterfallSheets: THREE.Mesh[] = [];
  private plungeFoamRing: THREE.Mesh;
  private mistPoints: THREE.Points;
  private mistVelocities: Float32Array;
  private time = 0;

  constructor(scene: THREE.Scene, field?: IslandTerrainField) {
    this.group.name = 'WaterSystem';
    scene.add(this.group);

    // 1. Depth-Tinted Ocean, Reef Shallows & River Surface
    this.oceanGeom = new THREE.PlaneGeometry(2400, 2400, 64, 64);
    this.oceanGeom.rotateX(-Math.PI / 2);
    const pos = this.oceanGeom.attributes.position as THREE.BufferAttribute;
    this.oceanBaseY = new Float32Array(pos.count);
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      this.oceanBaseY[i] = pos.getY(i);

      // Compute realistic water depth color: vibrant emerald-turquoise shallows -> deep oceanic sapphire offshore!
      const bedY = field ? field.getHeight(wx, wz) : -6;
      const depth = Math.max(0, WATER_LEVEL - bedY);
      const shallowT = Math.max(0, Math.min(1, depth / 11.5));
      col.setRGB(
        0.13 * (1 - shallowT) + 0.03 * shallowT,
        0.64 * (1 - shallowT) + 0.24 * shallowT,
        0.66 * (1 - shallowT) + 0.38 * shallowT
      );
      // Subtle foam brightness right along shallow shoreline breaks
      if (depth < 1.1) {
        const foam = (1 - depth / 1.1) * 0.38;
        col.r = Math.min(1, col.r + foam);
        col.g = Math.min(1, col.g + foam);
        col.b = Math.min(1, col.b + foam);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    this.oceanGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const waterNormal = this.createProceduralWaterNormalTexture();
    this.oceanMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.11,
      metalness: 0.34,
      transparent: true,
      opacity: 0.88,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      envMapIntensity: 1.25,
    });

    this.oceanMesh = new THREE.Mesh(this.oceanGeom, this.oceanMat);
    this.oceanMesh.position.y = WATER_LEVEL;
    this.oceanMesh.receiveShadow = true;
    this.group.add(this.oceanMesh);

    // 2. Sanctuary Highland Spring Pond (x=-275, z=-30, surface y=6.2)
    const springMat = new THREE.MeshStandardMaterial({
      color: 0x1a8d85,
      roughness: 0.12,
      metalness: 0.28,
      transparent: true,
      opacity: 0.86,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.4, 0.4),
    });
    const springMesh = new THREE.Mesh(new THREE.CircleGeometry(21, 32), springMat);
    springMesh.rotation.x = -Math.PI / 2;
    springMesh.position.set(-275, 6.2, -30);
    this.group.add(springMesh);

    // 3. Cascading 3-Layer Waterfall at Waterfall Territory (-30, -152)
    const fallTex = this.createWaterfallTexture();
    for (let layer = 0; layer < 3; layer++) {
      const mat = new THREE.MeshStandardMaterial({
        color: layer === 0 ? 0xbef1ff : layer === 1 ? 0xe5fbff : 0xffffff,
        map: fallTex.clone(),
        transparent: true,
        opacity: layer === 0 ? 0.85 : layer === 1 ? 0.56 : 0.35,
        roughness: 0.14,
        metalness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      if (mat.map) mat.map.needsUpdate = true;

      const width = layer === 0 ? 23 : layer === 1 ? 17 : 12;
      const height = 44;
      const geom = new THREE.PlaneGeometry(width, height, 8, 16);
      // Forward parabolic bow so player can walk BEHIND the waterfall into the Hidden Mist Grotto!
      const p = geom.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const ny = (p.getY(i) + height * 0.5) / height;
        const bow = Math.sin(ny * Math.PI * 0.78) * (5.2 + layer * 0.45);
        p.setZ(i, bow + layer * 0.55);
      }
      geom.computeVertexNormals();
      const sheet = new THREE.Mesh(geom, mat);
      sheet.position.set(-30, 15.5, -152 + layer * 0.4);
      this.group.add(sheet);
      this.waterfallSheets.push(sheet);
    }

    // Churning white foam ring at waterfall plunge impact
    const foamGeom = new THREE.RingGeometry(4, 15, 28);
    foamGeom.rotateX(-Math.PI / 2);
    this.plungeFoamRing = new THREE.Mesh(
      foamGeom,
      new THREE.MeshBasicMaterial({
        color: 0xebfbff,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.plungeFoamRing.position.set(-30, WATER_LEVEL + 0.14, -146.5);
    this.group.add(this.plungeFoamRing);

    // 4. Waterfall Plunge Pool Rising Mist Particles
    const mistCount = 240;
    const mistPos = new Float32Array(mistCount * 3);
    this.mistVelocities = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      this.resetMistParticle(i, mistPos, this.mistVelocities);
    }
    const mistGeom = new THREE.BufferGeometry();
    mistGeom.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    const mistMat = new THREE.PointsMaterial({
      color: 0xe6f9ff,
      size: 4.8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.mistPoints = new THREE.Points(mistGeom, mistMat);
    this.group.add(this.mistPoints);
  }

  private resetMistParticle(i: number, pos: Float32Array, vel: Float32Array): void {
    pos[i * 3] = -30 + (Math.random() - 0.5) * 28;
    pos[i * 3 + 1] = WATER_LEVEL + 0.4 + Math.random() * 4.5;
    pos[i * 3 + 2] = -146 + (Math.random() - 0.5) * 14;
    vel[i * 3] = (Math.random() - 0.5) * 1.8;
    vel[i * 3 + 1] = 1.9 + Math.random() * 2.8;
    vel[i * 3 + 2] = 0.8 + Math.random() * 2.1;
  }

  private createProceduralWaterNormalTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const dx =
          Math.cos(u * 3 + v * 2) * 0.38 +
          Math.cos(u * 7 - v * 5) * 0.24 +
          Math.sin(u * 13 + v * 11) * 0.12;
        const dy =
          Math.sin(v * 3 - u * 2) * 0.38 +
          Math.sin(v * 7 + u * 5) * 0.24 +
          Math.cos(v * 13 - u * 9) * 0.12;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round((dx * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
        img.data[idx + 2] = 238;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(48, 48);
    return tex;
  }

  private createWaterfallTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(235,252,255,0.96)');
    grad.addColorStop(0.5, 'rgba(175,235,250,0.78)');
    grad.addColorStop(1, 'rgba(248,255,255,0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.22 + Math.random() * 0.5})`;
      const x = Math.random() * 128;
      const w = 1 + Math.random() * 4.5;
      ctx.fillRect(x, 0, w, 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 3);
    return tex;
  }

  update(dt: number, windStrength: number, sunTint: THREE.Color): void {
    this.time += dt;

    if (this.oceanMat.normalMap) {
      this.oceanMat.normalMap.offset.x = (this.time * (0.042 + windStrength * 0.045)) % 1;
      this.oceanMat.normalMap.offset.y = (this.time * (0.028 + windStrength * 0.032)) % 1;
    }

    // Gentle living ocean swell
    const pos = this.oceanGeom.attributes.position as THREE.BufferAttribute;
    const amp = 0.14 + windStrength * 0.22;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const wave =
        Math.sin(x * 0.026 + this.time * 1.45) * amp +
        Math.cos(z * 0.032 + this.time * 1.15) * amp * 0.72;
      pos.setY(i, this.oceanBaseY[i] + wave);
    }
    pos.needsUpdate = true;

    // Modulate water reflection brightness with time-of-day sunlight
    this.oceanMat.color.copy(sunTint).lerp(new THREE.Color(0xffffff), 0.45);

    // Animate 3-layer cascading waterfall
    for (let i = 0; i < this.waterfallSheets.length; i++) {
      const mat = this.waterfallSheets[i].material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.y = (this.time * (1.75 + i * 0.48)) % 1;
      }
    }

    // Pulse waterfall plunge impact foam
    const foamPulse = 1.0 + Math.sin(this.time * 3.8) * 0.09;
    this.plungeFoamRing.scale.setScalar(foamPulse);

    // Animate rising waterfall mist
    const mPos = this.mistPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = mPos.array as Float32Array;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3] += this.mistVelocities[i * 3] * dt;
      arr[i * 3 + 1] += this.mistVelocities[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.mistVelocities[i * 3 + 2] * dt;
      if (arr[i * 3 + 1] > 15) {
        this.resetMistParticle(i, arr, this.mistVelocities);
      }
    }
    mPos.needsUpdate = true;
  }
}
