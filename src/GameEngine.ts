import * as THREE from 'three';
import { AssetManager } from './core/AssetManager';
import { EventBus } from './core/EventBus';
import { SaveSystem } from './core/SaveSystem';
import { OfflineExpeditionTransport } from './core/MultiplayerSchema';
import { BiomeId, CollectibleDefinition, GameSettings, SaveSlotData } from './core/types';
import { BIOMES } from './world/BiomeData';
import { IslandTerrainField } from './world/IslandNoise';
import { TerrainChunkManager } from './world/TerrainChunkManager';
import { WaterSystem } from './world/WaterSystem';
import { EnvironmentSystem } from './world/EnvironmentSystem';
import { FoliageAndPropsManager } from './world/FoliageAndPropsManager';
import { InteractionSystem } from './world/InteractionSystem';
import { SurvivalSystem } from './player/SurvivalSystem';
import { PlayerController, PlayerInputState } from './player/PlayerController';
import { ThirdPersonCamera } from './player/ThirdPersonCamera';
import { WildlifeManager } from './wildlife/WildlifeManager';
import { MissionManager } from './campaign/MissionManager';
import { AudioManager } from './audio/AudioManager';
import { UIManager } from './ui/UIManager';
import { BoatSystem } from './vehicles/BoatSystem';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private uiRoot: HTMLElement;

  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;

  public bus = new EventBus();
  public saves = new SaveSystem();
  public transport = new OfflineExpeditionTransport();
  public settings: GameSettings;

  public assets!: AssetManager;
  public field = new IslandTerrainField(9802026);
  public terrain!: TerrainChunkManager;
  public water!: WaterSystem;
  public env!: EnvironmentSystem;
  public interactions!: InteractionSystem;
  public boatSystem!: BoatSystem;
  public worldProps!: FoliageAndPropsManager;
  public survival!: SurvivalSystem;
  public player!: PlayerController;
  public camCtrl!: ThirdPersonCamera;
  public wildlife!: WildlifeManager;
  public missions!: MissionManager;
  public audio!: AudioManager;
  public ui!: UIManager;

  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchButtons = { jump: false, sprint: false, crouch: false };
  private mouseDragging = false;
  private lastMouse = { x: 0, y: 0 };

  private isRunning = false;
  private isPaused = false;
  private isGameplayActive = false;
  private playTimeSeconds = 0;
  private autosaveTimer = 0;

  private currentBiomeId: BiomeId = 'coastal_beaches';
  private discoveredBiomes = new Set<BiomeId>(['coastal_beaches']);
  private collectedIds = new Set<string>();
  private unlockedDoorIds = new Set<string>();
  private solvedPuzzleIds = new Set<string>();

  private clock = new THREE.Clock();

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.settings = this.saves.loadSettings();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.settings.graphics.antialias,
      powerPreference: 'high-performance',
    });
    const gl = this.renderer.getContext();
    const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGL = /swiftshader|llvmpipe|software/i.test(gpuStr);
    if (isSoftwareGL) {
      this.settings.graphics.shadowMapSize = 512;
      this.settings.graphics.renderScale = 1;
      this.settings.graphics.drawDistance = 300;
    }
    this.renderer.setPixelRatio(this.settings.graphics.renderScale);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !isSoftwareGL;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 1800);

    this.assets = new AssetManager(this.renderer);
    this.survival = new SurvivalSystem(this.bus);
    this.audio = new AudioManager(this.settings.audio, this.bus);
    this.interactions = new InteractionSystem(this.scene, this.bus);
    this.missions = new MissionManager(this.scene, this.bus, this.survival, this.field);

    this.ui = new UIManager(
      this.uiRoot,
      this.bus,
      this.survival,
      this.missions,
      this.saves,
      this.field,
      this.settings,
      {
        startNewGame: () => this.startNewGame(),
        continueGame: () => this.continueLatestSave(),
        resumeGame: () => { this.isPaused = false; },
        pauseGame: () => { this.isPaused = true; },
        returnToMainMenu: () => this.returnToMainMenu(),
        selectMission: (id) => this.missions.selectMission(id),
        saveToSlot: (slotId) => this.saveGame(slotId, false),
        loadFromSlot: (slotId) => this.loadGame(slotId),
        applySettings: (next) => this.applySettings(next),
        triggerInteract: () => this.handleInteractAction(),
        toggleTorch: () => this.handleToggleTorch(),
        fastTravelToBiome: (biomeId) => this.fastTravel(biomeId),
        cycleWeather: () => this.env?.cycleWeather(),
        advanceTimeHours: (hrs) => this.env?.setTimeOfDay(this.env.timeOfDay + hrs),
        getPlayerPosition: () => ({
          x: this.player.position.x,
          y: this.player.position.y,
          z: this.player.position.z,
          yaw: this.player.yaw,
          action: this.player.actionState,
        }),
        getDiscoveredBiomes: () => this.discoveredBiomes,
        getCollectedIds: () => this.collectedIds,
        getWildlifeCounts: () => (this.wildlife ? this.wildlife.getSpeciesCensus() : {}),
        getEnvStatus: () => ({
          time: this.env?.getFormattedTime() ?? '08:30',
          phase: this.env?.getTimePhase() ?? 'Daylight',
          weather: this.env?.weather ?? 'clear',
          biomeName: BIOMES[this.currentBiomeId].name,
        }),
        setTouchMove: (x, y) => { this.touchMove.x = x; this.touchMove.y = y; },
        setTouchLook: (dx, dy) => this.camCtrl?.applyLookDelta(dx, dy, true),
        setTouchButton: (btn, active) => { this.touchButtons[btn] = active; },
      }
    );
  }

  async init(): Promise<void> {
    await this.assets.preloadCoreAssets((pct, label) => {
      this.ui.setLoadingProgress(pct, label);
    });

    // Construct all 3D world modules using loaded assets
    this.env = new EnvironmentSystem(this.scene, this.assets, this.bus);
    this.terrain = new TerrainChunkManager(this.scene, this.field, this.assets);
    this.water = new WaterSystem(this.scene, this.field);
    this.boatSystem = new BoatSystem(this.scene, this.field, this.assets, this.bus);
    this.worldProps = new FoliageAndPropsManager(this.scene, this.field, this.assets, this.interactions, this.boatSystem);
    this.worldProps.buildWorld(this.settings.graphics.foliageDensity);

    this.player = new PlayerController(this.scene, this.assets, this.field, this.survival, this.bus);
    this.camCtrl = new ThirdPersonCamera(this.camera, this.field, this.settings.controls);

    this.wildlife = new WildlifeManager(this.scene, this.assets, this.field, this.survival, this.bus);
    this.wildlife.populateEcosystem(this.settings.graphics.wildlifeCount);
    this.wildlife.setCallAudioHandler((soundKey, pos) => {
      this.audio.playSpatialWildlifeCall(soundKey, pos, this.player.position);
    });

    // Apply saved graphics configuration
    this.applySettings(this.settings);

    // Prime initial terrain around landing beach & island center for cinematic flyover
    this.terrain.update(0, 120);

    // Autosave automatically on mission completion
    this.bus.on('mission:completed', () => {
      this.saveGame('autosave', true);
    });

    this.bindInputListeners();
    this.ui.finishLoadingAndShowIntro();

    this.isRunning = true;
    this.clock.start();
    this.loop();
  }

  private bindInputListeners(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const unlockAudioOnce = () => {
      this.audio.unlockAndStart();
    };
    window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
    window.addEventListener('keydown', unlockAudioOnce, { once: true });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);

      if (!this.isGameplayActive) return;

      if (code === 'Escape') {
        if (this.ui.isModalOpen()) {
          this.ui.closeModal();
        } else {
          this.ui.openModal('pause');
          if (document.pointerLockElement) document.exitPointerLock();
        }
        return;
      }

      if (code === 'KeyM') {
        if (document.pointerLockElement) document.exitPointerLock();
        this.ui.openModal('map');
        return;
      }
      if (code === 'KeyI' || code === 'Tab') {
        e.preventDefault();
        if (document.pointerLockElement) document.exitPointerLock();
        this.ui.openModal('inventory');
        return;
      }
      if (code === 'KeyJ') {
        if (document.pointerLockElement) document.exitPointerLock();
        this.ui.openModal('journal');
        return;
      }
      if (code === 'KeyC' && e.shiftKey) {
        if (document.pointerLockElement) document.exitPointerLock();
        this.ui.openModal('collectibles');
        return;
      }

      if (this.isPaused) return;

      if (code === 'KeyE') {
        this.handleInteractAction();
      } else if (code === 'KeyF') {
        this.handleToggleTorch();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Desktop Mouse Look (Pointer Lock OR Click-Drag fallback so it works seamlessly everywhere!)
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.isGameplayActive || this.isPaused) return;
      this.mouseDragging = true;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      if (e.button === 0 && !document.pointerLockElement && this.canvas.requestPointerLock) {
        try {
          this.canvas.requestPointerLock();
        } catch {
          // Drag fallback already active
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouseDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isGameplayActive || this.isPaused) return;
      if (document.pointerLockElement === this.canvas) {
        this.camCtrl.applyLookDelta(e.movementX, e.movementY, false);
      } else if (this.mouseDragging) {
        this.camCtrl.applyLookDelta(e.clientX - this.lastMouse.x, e.clientY - this.lastMouse.y, false);
        this.lastMouse = { x: e.clientX, y: e.clientY };
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.isGameplayActive || this.isPaused) return;
      this.camCtrl.adjustZoom(e.deltaY);
    }, { passive: true });
  }

  startNewGame(): void {
    this.audio.unlockAndStart();
    this.survival.reset();
    this.missions.reset();
    this.discoveredBiomes = new Set(['coastal_beaches']);
    this.collectedIds.clear();
    this.unlockedDoorIds.clear();
    this.solvedPuzzleIds.clear();
    this.playTimeSeconds = 0;

    this.env.setTimeOfDay(8.5);
    this.env.setWeather('clear');
    this.player.teleport(0, 336, Math.PI);
    this.camCtrl.cinematicMode = false;
    this.camCtrl.yaw = Math.PI;
    this.camCtrl.snapToTarget(this.player.position);

    this.isGameplayActive = true;
    this.isPaused = false;
    this.ui.enterGameplayMode();
    this.bus.emit('biome:changed', {
      biomeId: 'coastal_beaches',
      biomeName: BIOMES.coastal_beaches.name,
      subtitle: BIOMES.coastal_beaches.subtitle,
      newlyDiscovered: false,
    });
    this.bus.emit('toast:show', {
      title: 'Expedition Begun',
      message: 'Welcome to the Forbidden Island. Follow the golden beacon or press M to inspect the map.',
      tone: 'gold',
    });
  }

  continueLatestSave(): void {
    const latest = this.saves.getLatestSave();
    if (!latest) {
      this.startNewGame();
      return;
    }
    this.applySaveData(latest);
  }

  loadGame(slotId: string): void {
    const data = this.saves.loadSlot(slotId);
    if (!data) return;
    this.applySaveData(data);
  }

  private applySaveData(data: SaveSlotData): void {
    this.audio.unlockAndStart();
    this.survival.loadState(data.stats, data.inventory);
    this.missions.loadState(data.currentMissionId, data.completedMissionIds, data.objectiveProgress);
    this.discoveredBiomes = new Set(data.discoveredBiomes);
    this.collectedIds = new Set(data.collectedIds);
    this.unlockedDoorIds = new Set(data.unlockedDoorIds);
    this.solvedPuzzleIds = new Set(data.solvedPuzzleIds);
    this.playTimeSeconds = data.playTimeSeconds || 0;

    for (const cid of this.collectedIds) {
      this.interactions.markConsumed(cid);
    }
    for (const did of this.unlockedDoorIds) {
      this.interactions.unlockDoor(did);
    }

    this.env.setTimeOfDay(data.timeOfDay ?? 8.5);
    this.env.setWeather(data.weather ?? 'clear');
    this.player.teleport(data.playerPosition.x, data.playerPosition.z, data.playerPosition.yaw);
    this.camCtrl.cinematicMode = false;
    this.camCtrl.yaw = data.playerPosition.yaw;
    this.camCtrl.snapToTarget(this.player.position);

    this.isGameplayActive = true;
    this.isPaused = false;
    this.ui.enterGameplayMode();
    this.bus.emit('toast:show', {
      title: 'Expedition Loaded',
      message: `Resumed Mission ${data.currentMissionId}/20 (${data.discoveredBiomes.length}/12 regions charted).`,
      tone: 'success',
    });
  }

  saveGame(slotId: string, auto: boolean): void {
    if (!this.isGameplayActive) return;
    const payload: SaveSlotData = {
      version: 1,
      slotId,
      savedAt: new Date().toISOString(),
      playTimeSeconds: Math.round(this.playTimeSeconds),
      playerPosition: {
        x: Number(this.player.position.x.toFixed(2)),
        y: Number(this.player.position.y.toFixed(2)),
        z: Number(this.player.position.z.toFixed(2)),
        yaw: Number(this.player.yaw.toFixed(3)),
      },
      stats: { ...this.survival.stats },
      currentMissionId: this.missions.currentMissionId,
      completedMissionIds: Array.from(this.missions.completedMissionIds),
      objectiveProgress: this.missions.exportObjectiveProgress(),
      discoveredBiomes: Array.from(this.discoveredBiomes),
      collectedIds: Array.from(this.collectedIds),
      unlockedDoorIds: Array.from(this.unlockedDoorIds),
      solvedPuzzleIds: Array.from(this.solvedPuzzleIds),
      inventory: this.survival.inventory.map((i) => ({ ...i })),
      timeOfDay: this.env.timeOfDay,
      weather: this.env.weather,
    };
    if (this.saves.saveSlot(slotId, payload)) {
      this.bus.emit('save:completed', { slotId, auto });
      if (!auto) {
        this.bus.emit('toast:show', {
          title: 'Progress Saved',
          message: `Saved to ${slotId.replace('_', ' ').toUpperCase()}.`,
          tone: 'success',
        });
      }
    }
  }

  returnToMainMenu(): void {
    if (this.isGameplayActive) {
      this.saveGame('autosave', true);
    }
    if (document.pointerLockElement) document.exitPointerLock();
    this.isGameplayActive = false;
    this.isPaused = false;
    this.camCtrl.cinematicMode = true;
    this.ui.showMainMenu();
  }

  applySettings(next: GameSettings): void {
    this.settings = next;
    this.saves.saveSettings(next);

    this.renderer.setPixelRatio(next.graphics.renderScale);
    this.terrain?.setDrawDistance(next.graphics.drawDistance);
    this.env?.setShadowResolution(next.graphics.shadowMapSize);
    this.env?.setFogEnabled(next.graphics.fogEnabled);
    this.worldProps?.setFoliageQuality(next.graphics.foliageDensity, next.graphics.drawDistance);
    this.wildlife?.setWildlifeLimit(next.graphics.wildlifeCount);
    this.audio.applySettings(next.audio);
    this.camCtrl?.updateSettings(next.controls);
    this.ui.updateTouchVisibility();
  }

  fastTravel(biomeId: BiomeId): void {
    const b = BIOMES[biomeId];
    if (!b) return;
    // Offset slightly from landmark center so player lands cleanly beside structures
    this.player.teleport(b.center.x + 8, b.center.z + 10, Math.PI);
    this.camCtrl.snapToTarget(this.player.position);
    const newlyDiscovered = !this.discoveredBiomes.has(biomeId);
    this.currentBiomeId = biomeId;
    this.discoveredBiomes.add(biomeId);
    this.missions.onBiomesDiscovered(this.discoveredBiomes);
    this.bus.emit('biome:changed', {
      biomeId: b.id,
      biomeName: b.name,
      subtitle: b.subtitle,
      newlyDiscovered,
    });
    this.bus.emit('toast:show', {
      title: 'Fast Travel',
      message: `Arrived at ${b.name}.`,
      tone: 'gold',
    });
  }

  private handleToggleTorch(): void {
    const enabled = this.player.toggleTorch();
    this.bus.emit('toast:show', {
      title: 'Expedition Torch',
      message: enabled ? 'Torch ignited — illuminating nearby terrain.' : 'Torch extinguished.',
      tone: 'info',
    });
  }

  private handleInteractAction(): void {
    const target = this.interactions.getFocused();

    // If seated in a boat: allow igniting nearby Reef Signal Beacons directly from the boat, otherwise smoothly disembark!
    if (this.boatSystem.activeBoat) {
      if (target && target.type === 'survivor_beacon') {
        this.missions.onInteract(target.id);
        this.bus.emit('audio:sfx', { kind: 'puzzle' });
        this.bus.emit('toast:show', {
          title: `${target.label} Ignited!`,
          message: 'Signal flare blazing brightly across the reef channel.',
          tone: 'gold',
        });
        return;
      }
      this.boatSystem.beginExiting((exitPos, exitYaw) => {
        this.player.finishBoatExit(exitPos, exitYaw);
        this.bus.emit('toast:show', {
          title: 'Disembarked Boat',
          message: 'Stepped ashore safely. Return to the hull anytime to row again.',
          tone: 'info',
        });
      });
      return;
    }

    if (!target) return;

    if (target.type === 'boat') {
      const boatId = target.payload?.boatId as string;
      const boat = this.boatSystem.boats.find((b) => b.id === boatId);
      if (boat) {
        if (this.boatSystem.beginBoarding(boat, this.player.position)) {
          this.player.setActiveBoat(boat);
          this.missions.onInteract(target.id);
        }
      }
      return;
    }

    if (target.type === 'ladder') {
      const ladder = this.worldProps.ladders.find((l) => l.id === target.id);
      if (ladder) {
        this.player.startLadderClimb(ladder);
        this.missions.onInteract(target.id);
      }
      return;
    }

    if (target.type === 'zipline') {
      const zip = this.worldProps.ziplines.find((z) => z.id === target.id);
      if (zip) {
        this.player.startZipline(zip);
        this.missions.onInteract(target.id);
      }
      return;
    }

    if (target.type === 'campfire') {
      this.survival.restAtCampfire();
      this.saveGame('autosave', true);
      this.missions.onInteract(target.id);
      this.bus.emit('audio:sfx', { kind: 'pickup' });
      this.bus.emit('toast:show', {
        title: 'Campfire Rest & Autosave',
        message: 'Health, stamina, and warmth restored. Progress saved.',
        tone: 'success',
      });
      return;
    }

    if (target.type === 'resource') {
      const itemId = target.payload?.itemId as string;
      const itemName = target.payload?.itemName as string;
      const icon = (target.payload?.icon as string) || '🌿';
      this.survival.addItem(
        {
          id: itemId,
          name: itemName,
          category: 'resource',
          description: `Gathered from the Forbidden Island wilds.`,
          icon,
        },
        2
      );
      this.interactions.markConsumed(target.id);
      this.bus.emit('audio:sfx', { kind: 'pickup' });
      this.bus.emit('toast:show', {
        title: 'Resource Gathered',
        message: `+2 ${icon} ${itemName}`,
        tone: 'success',
      });
      return;
    }

    if (target.type === 'collectible') {
      const c = target.payload?.collectible as CollectibleDefinition | undefined;
      if (c) {
        this.collectedIds.add(c.id);
        this.survival.addItem(
          {
            id: c.id,
            name: c.name,
            category: c.type === 'document' ? 'document' : 'artefact',
            description: c.loreText,
            icon: c.type === 'document' ? '📜' : c.type === 'treasure' ? '🪙' : '🏺',
          },
          1
        );
        this.interactions.markConsumed(target.id);
        this.missions.onItemCollected(c.id);
        this.bus.emit('audio:sfx', { kind: 'pickup' });
        this.bus.emit('collectible:found', { id: c.id, name: c.name, type: c.type, loreText: c.loreText });
        this.bus.emit('toast:show', {
          title: `Discovered: ${c.name}`,
          message: c.loreText.slice(0, 125) + (c.loreText.length > 125 ? '…' : ''),
          tone: 'gold',
        });
      }
      return;
    }

    if (target.type === 'puzzle_pillar') {
      const group = (target.payload?.puzzleGroup as string) || 'sun_temple';
      this.worldProps.rotatePuzzlePillar(target.id);
      const { count, solved } = this.missions.onPuzzleStep(group, target.id);
      this.bus.emit('audio:sfx', { kind: 'puzzle' });
      if (solved) {
        this.solvedPuzzleIds.add(group);
        if (group === 'sun_temple') {
          this.unlockedDoorIds.add('door_temple_sanctum');
          this.interactions.unlockDoor('door_temple_sanctum');
          this.bus.emit('audio:sfx', { kind: 'door' });
          this.bus.emit('toast:show', {
            title: 'Ancient Puzzle Solved!',
            message: 'All 3 Sun-Dial Pillars aligned! The Sealed Temple Sanctum Door has lowered.',
            tone: 'gold',
          });
        } else {
          this.bus.emit('toast:show', {
            title: 'Celestial Astrolabe Calibrated!',
            message: 'All 3 bronze Astrolabe Rings are locked onto the outer maritime beacons!',
            tone: 'gold',
          });
        }
      } else {
        this.bus.emit('toast:show', {
          title: group === 'celestial_astrolabe' ? 'Astrolabe Ring Calibrated' : 'Sun-Dial Pillar Aligned',
          message: `${count}/3 ancient mechanisms aligned.`,
          tone: 'info',
        });
      }
      return;
    }

    if (target.type === 'door') {
      const canOpen =
        !target.locked ||
        (target.id === 'door_temple_sanctum' && this.solvedPuzzleIds.has('sun_temple')) ||
        (target.requiredItemId ? this.survival.hasItem(target.requiredItemId) : false);
      if (canOpen) {
        this.unlockedDoorIds.add(target.id);
        this.interactions.unlockDoor(target.id);
        this.missions.onInteract(target.id);
        this.bus.emit('audio:sfx', { kind: 'door' });
        this.bus.emit('toast:show', {
          title: 'Vault Unsealed',
          message: 'The heavy sealed gate grinds open!',
          tone: 'gold',
        });
      } else {
        this.bus.emit('toast:show', {
          title: 'Locked Door',
          message: target.prompt,
          tone: 'danger',
        });
      }
      return;
    }

    this.missions.onInteract(target.id);
    this.bus.emit('audio:sfx', { kind: 'puzzle' });
    this.bus.emit('toast:show', {
      title: target.label,
      message: 'Interaction logged to Expedition Journal.',
      tone: 'gold',
    });
  }

  private sampleInput(): PlayerInputState {
    let moveX = this.touchMove.x;
    let moveY = this.touchMove.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;

    return {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveY: Math.max(-1, Math.min(1, moveY)),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchButtons.sprint,
      crouch: (this.keys.has('KeyC') && !this.keys.has('ShiftLeft')) || this.keys.has('ControlLeft') || this.touchButtons.crouch,
      jump: this.keys.has('Space') || this.touchButtons.jump,
    };
  }

  private loop = (): void => {
    if (!this.isRunning) return;
    requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, this.clock.getDelta());

    if (this.isGameplayActive && !this.isPaused) {
      this.playTimeSeconds += dt;
      const input = this.sampleInput();

      // Update BoatSystem hydrodynamics, oar kinematics, splashes & seated character lock
      const boatPose = this.boatSystem.update(
        dt,
        {
          throttle: input.moveY,
          steer: input.moveX,
          powerStroke: input.sprint,
          brake: input.crouch,
        },
        this.env.windStrength,
        this.worldProps.colliders
      );

      if (boatPose && boatPose.active) {
        this.player.applyBoatSeatedPose(boatPose, dt);
      } else {
        this.player.update(dt, input, this.camCtrl.yaw, this.worldProps.colliders);
      }

      // Update biome discovery
      const biome = this.field.getBiomeAt(this.player.position.x, this.player.position.z);
      if (biome.id !== this.currentBiomeId) {
        this.currentBiomeId = biome.id;
        const newlyDiscovered = !this.discoveredBiomes.has(biome.id);
        this.discoveredBiomes.add(biome.id);
        this.missions.onBiomesDiscovered(this.discoveredBiomes);
        this.bus.emit('biome:changed', {
          biomeId: biome.id,
          biomeName: biome.name,
          subtitle: biome.subtitle,
          newlyDiscovered,
        });
      }

      // Respawn gently at Landfall Camp if player health reaches 0
      if (this.survival.stats.health <= 0) {
        if (this.boatSystem.activeBoat) {
          this.boatSystem.activeBoat.state = 'idle';
          this.boatSystem.activeBoat = null;
          this.bus.emit('boat:telemetry', null);
        }
        this.survival.restAtCampfire();
        this.player.teleport(0, 336, Math.PI);
        this.bus.emit('toast:show', {
          title: 'Recovered at Base Camp',
          message: 'You barely escaped the wilds and recovered beside the Landfall Campfire.',
          tone: 'danger',
        });
      }

      this.terrain.update(this.player.position.x, this.player.position.z);
      this.interactions.update(dt, this.player.position);
      this.missions.update(dt, this.player.position);

      const speed = this.boatSystem.activeBoat
        ? this.boatSystem.activeBoat.velocity.length()
        : Math.hypot(this.player.velocity.x, this.player.velocity.z);
      this.wildlife.update(
        dt,
        this.player.position,
        speed,
        this.player.actionState === 'crouch',
        this.boatSystem.activeBoat !== null
      );

      this.env.update(dt, this.player.position, biome);
      this.water.update(dt, this.env.windStrength, this.env.currentSunTint);
      this.worldProps.update(dt, this.env.windTime, this.env.windStrength, this.player.position);
      this.audio.updateSoundscape(
        this.player.position,
        this.env.weather,
        this.wildlife.nearestPredatorDist,
        true,
        this.env.timeOfDay,
        this.env.windStrength
      );

      this.camCtrl.update(
        dt,
        this.player.position,
        this.player.actionState === 'sprint',
        this.boatSystem.activeBoat !== null,
        this.player.actionState === 'crouch',
        this.boatSystem.activeBoat?.yaw
      );
      this.ui.updateLiveHud(this.camCtrl.yaw);

      this.autosaveTimer += dt;
      if (this.autosaveTimer >= 45) {
        this.autosaveTimer = 0;
        this.saveGame('autosave', true);
      }
    } else {
      const biome = BIOMES[this.currentBiomeId];
      this.env.update(dt * 0.45, this.camera.position, biome);
      this.water.update(dt, this.env.windStrength, this.env.currentSunTint);
      this.boatSystem.update(
        dt,
        { throttle: 0, steer: 0, powerStroke: false, brake: false },
        this.env.windStrength,
        this.worldProps.colliders
      );
      this.worldProps.update(dt, this.env.windTime, this.env.windStrength, this.camera.position);
      this.camCtrl.update(dt, this.player.position, false, false, false);
      this.audio.updateSoundscape(this.player.position, this.env.weather, Infinity, false, this.env.timeOfDay, this.env.windStrength);
    }

    this.renderer.render(this.scene, this.camera);
  };
}
