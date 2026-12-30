import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { AssetManager } from '../core/AssetManager';
import { EventBus } from '../core/EventBus';
import { BiomeDefinition, WeatherState } from '../core/types';

export class EnvironmentSystem {
  private scene: THREE.Scene;
  private bus: EventBus;

  private sky: Sky;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;
  private lightningLight: THREE.DirectionalLight;

  private stars: THREE.Points;
  private sunDisc!: THREE.Mesh;
  private moonDisc!: THREE.Mesh;
  private cloudGroup = new THREE.Group();
  private rainPoints: THREE.Points;
  private rainBaseCount = 2600;

  // Time in hours [0..24), starts at crisp golden morning 8:30 AM
  public timeOfDay = 8.5;
  public daySpeed = 0.045; // ~9 real minutes per full 24h cycle (adjustable)
  public weather: WeatherState = 'clear';
  public windStrength = 0.35;
  public windTime = 0;

  private weatherTimer = 110;
  private lightningTimer = 8;
  private lightningFlash = 0;
  private fogEnabled = true;

  public currentSunTint = new THREE.Color(1, 1, 1);
  private fogColorCurrent = new THREE.Color(0x9ec9cf);
  private targetFogColor = new THREE.Color(0x9ec9cf);
  private targetFogDensity = 0.0018;

  private lastEmitMinute = -1;

  constructor(scene: THREE.Scene, assets: AssetManager, bus: EventBus) {
    this.scene = scene;
    this.bus = bus;

    // 1. Physically-based Atmospheric Sky Shader
    this.sky = new Sky();
    this.sky.scale.setScalar(2400);
    const uniforms = this.sky.material.uniforms;
    uniforms['turbidity'].value = 6.5;
    uniforms['rayleigh'].value = 2.0;
    uniforms['mieCoefficient'].value = 0.005;
    uniforms['mieDirectionalG'].value = 0.82;
    this.scene.add(this.sky);

    // Apply Poly Haven HDRI for authentic PBR metallic/roughness reflections
    const hdri = assets.getHDRI('day_sky');
    if (hdri) {
      this.scene.environment = hdri;
      this.scene.environmentIntensity = 0.65;
    }

    // 2. Lighting Rig
    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 115;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x9fd1ff, 0x3b4d35, 0.9);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0x40544c, 0.35);
    this.scene.add(this.ambientLight);

    this.lightningLight = new THREE.DirectionalLight(0xd9eaff, 0);
    this.lightningLight.position.set(80, 200, -40);
    this.scene.add(this.lightningLight);

    // 3. Atmospheric Fog
    this.scene.fog = new THREE.FogExp2(0x9ec9cf, 0.0018);

    // 4. Night Stars Dome
    const starPositions = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 980;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(
      starGeom,
      new THREE.PointsMaterial({ color: 0xe6f0ff, size: 2.8, transparent: true, opacity: 0 })
    );
    this.scene.add(this.stars);

    // 4b. Visible Sun & Moon Celestial Discs
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(24, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3cc, fog: false })
    );
    this.scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(16, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xdbe8ff, fog: false })
    );
    this.scene.add(this.moonDisc);

    // 5. Drifting Cloud Layer
    this.buildClouds();
    this.scene.add(this.cloudGroup);

    // 6. Dynamic Rain Particle Curtain (follows player)
    const rainPos = new Float32Array(this.rainBaseCount * 3);
    for (let i = 0; i < this.rainBaseCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 110;
      rainPos[i * 3 + 1] = Math.random() * 48;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    const rainGeom = new THREE.BufferGeometry();
    rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbe3f0,
      size: 0.45,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeom, rainMat);
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const puffGeom = new THREE.SphereGeometry(1, 9, 7);

    for (let i = 0; i < 34; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + Math.floor(Math.random() * 4);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeom, cloudMat);
        const sx = 16 + Math.random() * 24;
        const sy = 5 + Math.random() * 7;
        const sz = 14 + Math.random() * 20;
        m.scale.set(sx, sy, sz);
        m.position.set((Math.random() - 0.5) * 28, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 18);
        cluster.add(m);
      }
      cluster.position.set(
        (Math.random() - 0.5) * 1300,
        145 + Math.random() * 55,
        (Math.random() - 0.5) * 1300
      );
      this.cloudGroup.add(cluster);
    }
  }

  setShadowResolution(size: number): void {
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  setFogEnabled(enabled: boolean): void {
    this.fogEnabled = enabled;
    if (!enabled) {
      this.scene.fog = null;
    } else if (!this.scene.fog) {
      this.scene.fog = new THREE.FogExp2(this.fogColorCurrent.getHex(), this.targetFogDensity);
    }
  }

  setWeather(weather: WeatherState): void {
    if (this.weather === weather) return;
    this.weather = weather;
    this.weatherTimer = 110 + Math.random() * 90;
    this.bus.emit('weather:changed', { weather });
  }

  cycleWeather(): WeatherState {
    const order: WeatherState[] = ['clear', 'cloudy', 'rain', 'heavy_rain', 'thunderstorm', 'foggy'];
    const idx = (order.indexOf(this.weather) + 1) % order.length;
    this.setWeather(order[idx]);
    return order[idx];
  }

  setTimeOfDay(hour: number): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
  }

  getTimePhase(): string {
    const h = this.timeOfDay;
    if (h >= 5 && h < 7.5) return 'Sunrise';
    if (h >= 7.5 && h < 16.5) return 'Daylight';
    if (h >= 16.5 && h < 19.2) return 'Sunset';
    if (h >= 19.2 && h < 20.8) return 'Twilight';
    return 'Night';
  }

  getFormattedTime(): string {
    const h = Math.floor(this.timeOfDay);
    const m = Math.floor((this.timeOfDay - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt: number, playerPos: THREE.Vector3, activeBiome: BiomeDefinition): void {
    // Advance Day/Night cycle
    this.timeOfDay = (this.timeOfDay + dt * this.daySpeed) % 24;
    this.windTime += dt;

    // Periodic dynamic weather shifts
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      const weights: WeatherState[] = ['clear', 'clear', 'cloudy', 'rain', 'heavy_rain', 'thunderstorm', 'foggy'];
      const next = weights[Math.floor(Math.random() * weights.length)];
      this.setWeather(next);
    }

    // Wind intensity by weather
    const targetWind =
      this.weather === 'thunderstorm'
        ? 1.0
        : this.weather === 'heavy_rain'
          ? 0.78
          : this.weather === 'rain'
            ? 0.55
            : this.weather === 'cloudy'
              ? 0.4
              : 0.25;
    this.windStrength += (targetWind - this.windStrength) * Math.min(1, dt * 0.8);

    // Sun Elevation: 06:00 sunrise (0 rad), 12:00 zenith (PI/2), 18:00 sunset (PI)
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const elevation = Math.sin(sunAngle); // -1..1
    const azimuth = Math.cos(sunAngle);
    const sunDir = new THREE.Vector3(azimuth * 0.85, elevation, -0.52).normalize();

    // Update Sky shader
    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['sunPosition'].value.copy(sunDir).multiplyScalar(400);
    const overcast = this.weather === 'thunderstorm' ? 1 : this.weather === 'heavy_rain' ? 0.85 : this.weather === 'rain' ? 0.65 : this.weather === 'cloudy' ? 0.4 : 0;
    skyUniforms['turbidity'].value = 4.5 + overcast * 14;
    skyUniforms['rayleigh'].value = Math.max(0.4, 2.2 - overcast * 1.4);

    // Follow player with directional shadow frustum so shadows stay crisp across the entire 1200m island!
    const isDay = elevation > -0.05;
    const lightDir = isDay ? sunDir : sunDir.clone().negate().setY(Math.max(0.25, -elevation));
    this.sunLight.position.copy(playerPos).addScaledVector(lightDir, 140);
    this.sunLight.target.position.copy(playerPos);

    // Sun color & intensity curve (sunrise gold -> bright midday -> crimson sunset -> cool moonlight)
    const dayFactor = Math.max(0, Math.min(1, (elevation + 0.08) / 0.45));
    const sunsetFactor = Math.exp(-Math.pow((elevation - 0.06) / 0.14, 2));

    const sunColor = new THREE.Color(0x6d8ec9) // moonlight
      .lerp(new THREE.Color(0xfff5e4), dayFactor)
      .lerp(new THREE.Color(0xff944d), sunsetFactor * 0.72);

    this.currentSunTint.copy(sunColor);
    this.sunLight.color.copy(sunColor);

    const weatherDim = 1 - overcast * 0.55;
    this.sunLight.intensity = (0.45 + dayFactor * 2.35) * weatherDim;
    this.hemiLight.intensity = (0.28 + dayFactor * 0.72) * (1 - overcast * 0.3);
    this.ambientLight.intensity = 0.22 + dayFactor * 0.22;
    this.scene.environmentIntensity = (0.18 + dayFactor * 0.52) * weatherDim;

    // Update visible Sun & Moon celestial discs
    this.sunDisc.position.copy(playerPos).addScaledVector(sunDir, 900);
    this.sunDisc.visible = elevation > -0.06 && overcast < 0.75;
    (this.sunDisc.material as THREE.MeshBasicMaterial).color.copy(sunColor);

    this.moonDisc.position.copy(playerPos).addScaledVector(sunDir, -900);
    this.moonDisc.visible = elevation < 0.08 && overcast < 0.75;

    // Stars visibility at night
    const starMat = this.stars.material as THREE.PointsMaterial;
    starMat.opacity = Math.max(0, (1 - dayFactor * 1.4) * (1 - overcast));

    // Clouds drift + tint
    for (const c of this.cloudGroup.children) {
      c.position.x += dt * (2.5 + this.windStrength * 9.0);
      if (c.position.x > 680) c.position.x = -680;
      const firstMesh = c.children[0] as THREE.Mesh | undefined;
      if (firstMesh) {
        const cm = firstMesh.material as THREE.MeshLambertMaterial;
        const cCol = new THREE.Color(0x202b38).lerp(new THREE.Color(0xf5f7fa), dayFactor);
        if (overcast > 0.3) cCol.lerp(new THREE.Color(0x4b5864), overcast * 0.75);
        cm.color.copy(cCol);
        cm.opacity = 0.32 + overcast * 0.52;
      }
    }

    // Dynamic Biome + Time + Weather Fog
    this.targetFogColor.setHex(activeBiome.fogColor);
    const nightFog = new THREE.Color(0x0b161d);
    this.targetFogColor.lerp(nightFog, 1 - dayFactor);
    if (sunsetFactor > 0.35 && overcast < 0.5) {
      this.targetFogColor.lerp(new THREE.Color(0xc97b58), sunsetFactor * 0.42);
    }
    if (overcast > 0.4) {
      this.targetFogColor.lerp(new THREE.Color(0x3f4d54), overcast * 0.5);
    }
    this.fogColorCurrent.lerp(this.targetFogColor, Math.min(1, dt * 1.5));

    const weatherFogBoost =
      this.weather === 'foggy'
        ? 0.0042
        : this.weather === 'thunderstorm'
          ? 0.0026
          : this.weather === 'heavy_rain'
            ? 0.002
            : this.weather === 'rain'
              ? 0.001
              : 0;
    this.targetFogDensity = activeBiome.fogDensity + weatherFogBoost;

    if (this.fogEnabled && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.fogColorCurrent);
      this.scene.fog.density += (this.targetFogDensity - this.scene.fog.density) * Math.min(1, dt * 1.2);
    }

    // Rain particle updates
    const isRaining = this.weather === 'rain' || this.weather === 'heavy_rain' || this.weather === 'thunderstorm';
    const rainMat = this.rainPoints.material as THREE.PointsMaterial;
    const targetRainAlpha = this.weather === 'thunderstorm' ? 0.72 : this.weather === 'heavy_rain' ? 0.62 : this.weather === 'rain' ? 0.38 : 0;
    rainMat.opacity += (targetRainAlpha - rainMat.opacity) * Math.min(1, dt * 2.5);
    this.rainPoints.visible = rainMat.opacity > 0.02;

    if (this.rainPoints.visible) {
      this.rainPoints.position.set(playerPos.x, playerPos.y, playerPos.z);
      const pos = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const fallSpeed = this.weather === 'thunderstorm' ? 38 : this.weather === 'heavy_rain' ? 32 : 24;
      for (let i = 0; i < this.rainBaseCount; i++) {
        arr[i * 3 + 1] -= fallSpeed * dt;
        arr[i * 3] += this.windStrength * 5 * dt;
        if (arr[i * 3 + 1] < -4) {
          arr[i * 3] = (Math.random() - 0.5) * 110;
          arr[i * 3 + 1] = 44 + Math.random() * 8;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 110;
        }
      }
      pos.needsUpdate = true;
    }

    // Thunderstorm Lightning Flashes
    if (this.weather === 'thunderstorm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 4.2;
        this.lightningTimer = 7 + Math.random() * 11;
        this.bus.emit('audio:sfx', { kind: 'thunder' });
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 10);
      this.lightningLight.intensity = this.lightningFlash;
    } else {
      this.lightningLight.intensity = 0;
    }

    // Emit minute updates for HUD clock
    const curMin = Math.floor(this.timeOfDay * 60);
    if (curMin !== this.lastEmitMinute) {
      this.lastEmitMinute = curMin;
      this.bus.emit('time:updated', {
        timeOfDay: this.timeOfDay,
        formatted: this.getFormattedTime(),
        phase: this.getTimePhase(),
      });
    }
  }
}
