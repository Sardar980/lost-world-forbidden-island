import * as THREE from 'three';
import { WATER_LEVEL } from './BiomeData';

export class WaterSystem {
  private group = new THREE.Group();
  private oceanMesh: THREE.Mesh;
  private oceanGeom: THREE.PlaneGeometry;
  private oceanBaseZ: Float32Array;
  private oceanMat: THREE.MeshStandardMaterial;

  private waterfallSheets: THREE.Mesh[] = [];
  private mistPoints: THREE.Points;
  private mistVelocities: Float32Array;
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'WaterSystem';
    scene.add(this.group);

    // 1. Ocean & River Plane (seamless water level across estuary, river channel, plunge lagoon, and coastal sea)
    this.oceanGeom = new THREE.PlaneGeometry(2400, 2400, 48, 48);
    this.oceanGeom.rotateX(-Math.PI / 2);
    const pos = this.oceanGeom.attributes.position as THREE.BufferAttribute;
    this.oceanBaseZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.oceanBaseZ[i] = pos.getY(i);
    }

    const waterNormal = this.createProceduralWaterNormalTexture();
    this.oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0c5b69,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
    });

    this.oceanMesh = new THREE.Mesh(this.oceanGeom, this.oceanMat);
    this.oceanMesh.position.y = WATER_LEVEL;
    this.oceanMesh.receiveShadow = true;
    this.group.add(this.oceanMesh);

    // 2. Sanctuary Highland Spring Pond (x=-275, z=-30, surface y=6.1)
    const springMat = this.oceanMat.clone();
    springMat.color = new THREE.Color(0x16807c);
    const springMesh = new THREE.Mesh(new THREE.CircleGeometry(21, 32), springMat);
    springMesh.rotation.x = -Math.PI / 2;
    springMesh.position.set(-275, 6.2, -30);
    this.group.add(springMesh);

    // 3. Cascading Multi-Tier Waterfall at Waterfall Territory (-30, -155)
    const fallTex = this.createWaterfallTexture();
    for (let layer = 0; layer < 2; layer++) {
      const mat = new THREE.MeshStandardMaterial({
        color: layer === 0 ? 0xbef1ff : 0xe8fbff,
        map: fallTex,
        transparent: true,
        opacity: layer === 0 ? 0.82 : 0.52,
        roughness: 0.15,
        metalness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const width = layer === 0 ? 22 : 16;
      const height = 44;
      const geom = new THREE.PlaneGeometry(width, height, 8, 16);
      // Slight forward parabolic arc so player can walk BEHIND the waterfall into the hidden grotto!
      const p = geom.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const ny = (p.getY(i) + height * 0.5) / height; // 0 bottom, 1 top
        const bow = Math.sin(ny * Math.PI * 0.78) * 5.2;
        p.setZ(i, bow + layer * 0.8);
      }
      geom.computeVertexNormals();
      const sheet = new THREE.Mesh(geom, mat);
      sheet.position.set(-30, 15.5, -152 + layer * 0.5);
      this.group.add(sheet);
      this.waterfallSheets.push(sheet);
    }

    // 4. Waterfall Plunge Pool Mist Particles
    const mistCount = 180;
    const mistPos = new Float32Array(mistCount * 3);
    this.mistVelocities = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      this.resetMistParticle(i, mistPos, this.mistVelocities);
    }
    const mistGeom = new THREE.BufferGeometry();
    mistGeom.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    const mistMat = new THREE.PointsMaterial({
      color: 0xdff7ff,
      size: 4.5,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.mistPoints = new THREE.Points(mistGeom, mistMat);
    this.group.add(this.mistPoints);
  }

  private resetMistParticle(i: number, pos: Float32Array, vel: Float32Array): void {
    pos[i * 3] = -30 + (Math.random() - 0.5) * 26;
    pos[i * 3 + 1] = WATER_LEVEL + 0.5 + Math.random() * 4;
    pos[i * 3 + 2] = -146 + (Math.random() - 0.5) * 14;
    vel[i * 3] = (Math.random() - 0.5) * 1.6;
    vel[i * 3 + 1] = 1.8 + Math.random() * 2.6;
    vel[i * 3 + 2] = 0.8 + Math.random() * 1.8;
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
        const dx = Math.cos(u * 4 + v * 2) * 0.4 + Math.cos(u * 9 - v * 5) * 0.25;
        const dy = Math.sin(v * 4 - u * 3) * 0.4 + Math.sin(v * 8 + u * 6) * 0.25;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round((dx * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
        img.data[idx + 2] = 235;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(42, 42);
    return tex;
  }

  private createWaterfallTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(230,250,255,0.95)');
    grad.addColorStop(0.5, 'rgba(170,232,248,0.75)');
    grad.addColorStop(1, 'rgba(245,254,255,0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
    // Vertical foam streaks
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.45})`;
      const x = Math.random() * 128;
      const w = 1 + Math.random() * 4;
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

    // Scroll water normal map for live ripples
    if (this.oceanMat.normalMap) {
      this.oceanMat.normalMap.offset.x = (this.time * (0.04 + windStrength * 0.04)) % 1;
      this.oceanMat.normalMap.offset.y = (this.time * (0.025 + windStrength * 0.03)) % 1;
    }

    // Subtle ocean swell vertex displacement
    const pos = this.oceanGeom.attributes.position as THREE.BufferAttribute;
    const amp = 0.16 + windStrength * 0.24;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const wave =
        Math.sin(x * 0.028 + this.time * 1.4) * amp +
        Math.cos(z * 0.034 + this.time * 1.1) * amp * 0.7;
      pos.setY(i, this.oceanBaseZ[i] + wave);
    }
    pos.needsUpdate = true;

    // Tint ocean based on sky/day-night light
    const baseOcean = new THREE.Color(0x0b5666);
    this.oceanMat.color.copy(baseOcean).multiply(sunTint).lerp(baseOcean, 0.35);

    // Animate waterfall downward flow
    for (let i = 0; i < this.waterfallSheets.length; i++) {
      const mat = this.waterfallSheets[i].material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.y = (this.time * (1.8 + i * 0.45)) % 1;
      }
    }

    // Animate waterfall mist particles
    const mPos = this.mistPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = mPos.array as Float32Array;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3] += this.mistVelocities[i * 3] * dt;
      arr[i * 3 + 1] += this.mistVelocities[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.mistVelocities[i * 3 + 2] * dt;
      if (arr[i * 3 + 1] > 14) {
        this.resetMistParticle(i, arr, this.mistVelocities);
      }
    }
    mPos.needsUpdate = true;
  }
}
