import { EventBus } from '../core/EventBus';
import { getPresetGraphics, SaveSystem } from '../core/SaveSystem';
import {
  BiomeId,
  GameSettings,
  GraphicsPreset,
  InteractableObject,
  SaveSlotData,
} from '../core/types';
import { BIOMES, BIOME_LIST, ISLAND_HALF_SIZE, WATER_LEVEL } from '../world/BiomeData';
import { IslandTerrainField } from '../world/IslandNoise';
import { COLLECTIBLES } from '../world/FoliageAndPropsManager';
import { CRAFTING_RECIPES, SurvivalSystem } from '../player/SurvivalSystem';
import { MissionManager } from '../campaign/MissionManager';
import { ALL_WILDLIFE_IDS, WILDLIFE_SPECIES } from '../wildlife/WildlifeSpecies';

export interface UIBridge {
  startNewGame(): void;
  continueGame(): void;
  resumeGame(): void;
  pauseGame(): void;
  returnToMainMenu(): void;
  selectMission(missionId: number): void;
  saveToSlot(slotId: string): void;
  loadFromSlot(slotId: string): void;
  applySettings(settings: GameSettings): void;
  triggerInteract(): void;
  toggleTorch(): void;
  fastTravelToBiome(biomeId: BiomeId): void;
  cycleWeather(): void;
  advanceTimeHours(hours: number): void;
  getPlayerPosition(): { x: number; y: number; z: number; yaw: number; action: string };
  getDiscoveredBiomes(): Set<BiomeId>;
  getCollectedIds(): Set<string>;
  getWildlifeCounts(): Record<string, number>;
  getEnvStatus(): { time: string; phase: string; weather: string; biomeName: string };
  setTouchMove(x: number, y: number): void;
  setTouchLook(dx: number, dy: number): void;
  setTouchButton(btn: 'jump' | 'sprint' | 'crouch', active: boolean): void;
}

type ModalType =
  | null
  | 'pause'
  | 'inventory'
  | 'map'
  | 'journal'
  | 'collectibles'
  | 'settings'
  | 'saveload'
  | 'mission_complete';

export class UIManager {
  private root: HTMLElement;
  private bus: EventBus;
  private survival: SurvivalSystem;
  private missions: MissionManager;
  private saves: SaveSystem;
  private field: IslandTerrainField;
  private bridge: UIBridge;
  private settings: GameSettings;

  private activeModal: ModalType = null;
  private isPlaying = false;
  private introStep = 0;
  private introTimer: number | null = null;
  private lastCompletedBanner: { missionId: number; title: string; xp: number; nextMissionId: number | null } | null = null;

  // Cached DOM references for fast per-frame HUD updates
  private loadingEl!: HTMLElement;
  private loadingBar!: HTMLElement;
  private loadingStatus!: HTMLElement;
  private introEl!: HTMLElement;
  private introTextEl!: HTMLElement;
  private menuEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private modalHost!: HTMLElement;
  private touchLayer!: HTMLElement;
  private biomeBannerEl!: HTMLElement;
  private biomeBannerTimer: number | null = null;
  private toastStackEl!: HTMLElement;

  // HUD live nodes
  private compassDirEl!: HTMLElement;
  private compassWpEl!: HTMLElement;
  private missionTitleEl!: HTMLElement;
  private missionObjListEl!: HTMLElement;
  private envClockEl!: HTMLElement;
  private envWeatherEl!: HTMLElement;
  private envBiomeEl!: HTMLElement;
  private statHealthBar!: HTMLElement;
  private statHealthVal!: HTMLElement;
  private statStaminaBar!: HTMLElement;
  private statStaminaVal!: HTMLElement;
  private statHungerBar!: HTMLElement;
  private statHungerVal!: HTMLElement;
  private statHydrationBar!: HTMLElement;
  private statHydrationVal!: HTMLElement;
  private statusActionEl!: HTMLElement;
  private statusXpEl!: HTMLElement;
  private interactPromptEl!: HTMLElement;
  private interactLabelEl!: HTMLElement;
  private interactSubEl!: HTMLElement;

  private readonly introLines = [
    'November 2026. Fourteen researchers aboard the survey ship S.S. Horizon charted an uncharted volcanic archipelago beyond satellite grids.',
    'Twelve miles off the coast, every compass spun north-east. Radios dissolved into static. A freak emerald squall tore the hull across the reefs.',
    'You awaken alone on the golden shore of the Forbidden Island — home to primordial wildlife, forgotten sun temples, and a buried scientific secret.',
    'Survive the wilds. Uncover what happened to your crew. Discover the Island’s Secret... and find a way home.',
  ];

  constructor(
    root: HTMLElement,
    bus: EventBus,
    survival: SurvivalSystem,
    missions: MissionManager,
    saves: SaveSystem,
    field: IslandTerrainField,
    settings: GameSettings,
    bridge: UIBridge
  ) {
    this.root = root;
    this.bus = bus;
    this.survival = survival;
    this.missions = missions;
    this.saves = saves;
    this.field = field;
    this.settings = settings;
    this.bridge = bridge;

    this.buildBaseShell();
    this.bindEvents();
    this.setupTouchControls();
  }

  private buildBaseShell(): void {
    this.root.innerHTML = `
      <div class="loading-screen pointer-auto" id="lw-loading">
        <div class="brand-tag">CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</div>
        <h1 class="game-title font-display">LOST WORLD</h1>
        <div class="game-subtitle font-display">THE FORBIDDEN ISLAND</div>
        <div class="progress-track"><div class="progress-fill" id="lw-load-bar"></div></div>
        <div class="loading-status" id="lw-load-status">Initializing 3D open-world engine...</div>
      </div>

      <div class="intro-overlay pointer-auto hidden" id="lw-intro">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div class="brand-tag">MOBEEN DIGITAL SOLUTIONS PRESENTS</div>
            <div class="font-display" style="font-size:20px; color:var(--gold-bright);">LOST WORLD: THE FORBIDDEN ISLAND</div>
          </div>
          <button class="btn btn-sm" id="btn-skip-intro">Skip Intro →</button>
        </div>
        <div class="intro-caption-box">
          <p class="intro-caption" id="lw-intro-text"></p>
          <div style="margin-top:14px; display:flex; justify-content:center; gap:10px;">
            <button class="btn btn-primary btn-sm" id="btn-intro-next">Continue</button>
          </div>
        </div>
        <div class="brand-tag" style="text-align:center;">CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</div>
      </div>

      <div class="main-menu pointer-auto hidden" id="lw-main-menu">
        <div>
          <div class="brand-tag">CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</div>
          <h1 class="game-title font-display" style="margin-top:6px;">LOST WORLD</h1>
          <div class="game-subtitle font-display">THE FORBIDDEN ISLAND</div>
          <p style="max-width:460px; margin-top:12px; font-size:13px; color:#c8d9d0; line-height:1.55;">
            Explore 12 biomes &amp; 3 offshore reef/observatory zones, 19 living wildlife species, realistic seated oar boat rowing, dynamic weather &amp; day-night cycles, survival crafting, ancient puzzles, and a 30-mission story campaign.
          </p>
          <div class="menu-nav" id="lw-menu-nav"></div>
        </div>
        <div class="menu-footer">
          <div>WASD Move/Row • Mouse Look • Shift Sprint/Power Stroke • Space Jump • C Crouch/Dive/Boat Brake • E Interact/Boat • F Torch • M Map • I Pack • J Missions</div>
          <div class="brand-tag">v2.0 • OPEN WORLD 3D ADVENTURE</div>
        </div>
      </div>

      <div class="hud-root hidden" id="lw-hud">
        <div class="hud-compass">
          <span id="hud-compass-dir">N 000°</span>
          <span class="compass-waypoint" id="hud-compass-wp">◈ Waypoint</span>
        </div>

        <div class="hud-mission-box">
          <div class="hud-mission-title font-display" id="hud-mission-title">Mission 1/30: The Lost Expedition</div>
          <div id="hud-mission-objs"></div>
        </div>

        <div class="hud-top-right">
          <div class="hud-env-pill">
            <span id="hud-env-biome" style="color:var(--gold-bright); font-weight:700;">Coastal Beaches</span>
            <span>•</span>
            <span id="hud-env-clock">08:30 Daylight</span>
            <span>•</span>
            <span id="hud-env-weather">Clear</span>
          </div>
          <div class="hud-quick-bar">
            <button class="hud-icon-btn" data-open="map">Map [M]</button>
            <button class="hud-icon-btn" data-open="inventory">Pack [I]</button>
            <button class="hud-icon-btn" data-open="journal">Missions [J]</button>
            <button class="hud-icon-btn" data-open="collectibles">Codex [C]</button>
            <button class="hud-icon-btn" id="btn-hud-torch">Torch [F]</button>
            <button class="hud-icon-btn" data-open="pause">Menu [ESC]</button>
          </div>
        </div>

        <div class="biome-banner" id="hud-biome-banner">
          <h2 class="font-display" id="hud-biome-name"></h2>
          <p id="hud-biome-sub"></p>
        </div>

        <div class="boat-hud hidden" id="hud-boat-bar">
          <span style="color:var(--gold-bright); font-weight:800;" id="hud-boat-name">⛵ Expedition Rowboat</span>
          <span>•</span>
          <span id="hud-boat-speed">0.0 kt</span>
          <span>•</span>
          <span id="hud-boat-mode" class="pill-badge">SEATED</span>
          <span style="font-size:11px; color:var(--text-muted);">W/S Row • A/D Turn • C Brake • E Exit</span>
        </div>

        <div class="interact-prompt hidden" id="hud-interact">
          <span class="key-badge">E</span>
          <div>
            <div style="font-weight:700; font-size:13px; color:var(--gold-bright);" id="hud-interact-label"></div>
            <div style="font-size:11px; color:var(--text-muted);" id="hud-interact-sub"></div>
          </div>
        </div>

        <div class="hud-stats">
          <div class="stat-row"><span>Health</span><div class="stat-bar"><div class="stat-fill stat-health" id="bar-health"></div></div><span id="val-health">100</span></div>
          <div class="stat-row"><span>Stamina</span><div class="stat-bar"><div class="stat-fill stat-stamina" id="bar-stamina"></div></div><span id="val-stamina">100</span></div>
          <div class="stat-row"><span>Hunger</span><div class="stat-bar"><div class="stat-fill stat-hunger" id="bar-hunger"></div></div><span id="val-hunger">92</span></div>
          <div class="stat-row"><span>Hydration</span><div class="stat-bar"><div class="stat-fill stat-hydration" id="bar-hydration"></div></div><span id="val-hydration">92</span></div>
          <div class="hud-status-tags">
            <span id="hud-action-state">EXPLORING</span>
            <span id="hud-xp">0 XP</span>
          </div>
        </div>

        <div class="toast-stack" id="hud-toasts"></div>
      </div>

      <div class="touch-layer hidden" id="lw-touch">
        <div class="joystick-zone" id="touch-joy"><div class="joystick-knob" id="touch-knob"></div></div>
        <div class="touch-look-zone" id="touch-look"></div>
        <div class="touch-actions">
          <button class="touch-btn" id="tbtn-interact">Use</button>
          <button class="touch-btn" id="tbtn-jump">Jump</button>
          <button class="touch-btn" id="tbtn-sprint">Sprint</button>
          <button class="touch-btn" id="tbtn-crouch">Crouch</button>
        </div>
      </div>

      <div id="lw-modal-host"></div>
    `;

    this.loadingEl = this.root.querySelector('#lw-loading')!;
    this.loadingBar = this.root.querySelector('#lw-load-bar')!;
    this.loadingStatus = this.root.querySelector('#lw-load-status')!;
    this.introEl = this.root.querySelector('#lw-intro')!;
    this.introTextEl = this.root.querySelector('#lw-intro-text')!;
    this.menuEl = this.root.querySelector('#lw-main-menu')!;
    this.hudEl = this.root.querySelector('#lw-hud')!;
    this.modalHost = this.root.querySelector('#lw-modal-host')!;
    this.touchLayer = this.root.querySelector('#lw-touch')!;
    this.biomeBannerEl = this.root.querySelector('#hud-biome-banner')!;
    this.toastStackEl = this.root.querySelector('#hud-toasts')!;

    this.compassDirEl = this.root.querySelector('#hud-compass-dir')!;
    this.compassWpEl = this.root.querySelector('#hud-compass-wp')!;
    this.missionTitleEl = this.root.querySelector('#hud-mission-title')!;
    this.missionObjListEl = this.root.querySelector('#hud-mission-objs')!;
    this.envClockEl = this.root.querySelector('#hud-env-clock')!;
    this.envWeatherEl = this.root.querySelector('#hud-env-weather')!;
    this.envBiomeEl = this.root.querySelector('#hud-env-biome')!;
    this.statHealthBar = this.root.querySelector('#bar-health')!;
    this.statHealthVal = this.root.querySelector('#val-health')!;
    this.statStaminaBar = this.root.querySelector('#bar-stamina')!;
    this.statStaminaVal = this.root.querySelector('#val-stamina')!;
    this.statHungerBar = this.root.querySelector('#bar-hunger')!;
    this.statHungerVal = this.root.querySelector('#val-hunger')!;
    this.statHydrationBar = this.root.querySelector('#bar-hydration')!;
    this.statHydrationVal = this.root.querySelector('#val-hydration')!;
    this.statusActionEl = this.root.querySelector('#hud-action-state')!;
    this.statusXpEl = this.root.querySelector('#hud-xp')!;
    this.interactPromptEl = this.root.querySelector('#hud-interact')!;
    this.interactLabelEl = this.root.querySelector('#hud-interact-label')!;
    this.interactSubEl = this.root.querySelector('#hud-interact-sub')!;

    // Quick HUD buttons
    this.root.querySelectorAll('[data-open]').forEach((el) => {
      el.addEventListener('click', () => {
        const target = el.getAttribute('data-open') as ModalType;
        this.openModal(target);
      });
    });
    this.root.querySelector('#btn-hud-torch')?.addEventListener('click', () => this.bridge.toggleTorch());
    this.interactPromptEl.addEventListener('click', () => this.bridge.triggerInteract());

    this.root.querySelector('#btn-skip-intro')?.addEventListener('click', () => this.finishIntroToMenu());
    this.root.querySelector('#btn-intro-next')?.addEventListener('click', () => this.advanceIntro());
  }

  private bindEvents(): void {
    this.bus.on('biome:changed', ({ biomeName, subtitle, newlyDiscovered }) => {
      this.envBiomeEl.textContent = biomeName;
      if (this.isPlaying) {
        const nameEl = this.root.querySelector('#hud-biome-name')!;
        const subEl = this.root.querySelector('#hud-biome-sub')!;
        nameEl.textContent = newlyDiscovered ? `Discovered: ${biomeName}` : biomeName;
        subEl.textContent = subtitle;
        this.biomeBannerEl.classList.add('visible');
        if (this.biomeBannerTimer) window.clearTimeout(this.biomeBannerTimer);
        this.biomeBannerTimer = window.setTimeout(() => this.biomeBannerEl.classList.remove('visible'), 3600);
      }
    });

    this.bus.on('weather:changed', ({ weather }) => {
      this.envWeatherEl.textContent = weather.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    });

    this.bus.on('time:updated', ({ formatted, phase }) => {
      this.envClockEl.textContent = `${formatted} ${phase}`;
    });

    this.bus.on('mission:updated', () => this.renderHudMission());
    this.bus.on('stats:changed', () => this.renderHudStats());
    this.bus.on('inventory:changed', () => {
      if (this.activeModal === 'inventory') this.renderModal();
    });

    this.bus.on('interactable:focus', (focus) => {
      if (!focus || !this.isPlaying) {
        this.interactPromptEl.classList.add('hidden');
        return;
      }
      this.interactLabelEl.textContent = focus.label;
      this.interactSubEl.textContent = focus.prompt;
      this.interactPromptEl.classList.remove('hidden');
    });

    this.bus.on('boat:telemetry', (tel) => {
      const bar = this.root.querySelector('#hud-boat-bar');
      if (!bar) return;
      if (!tel || !tel.active || !this.isPlaying) {
        bar.classList.add('hidden');
        return;
      }
      bar.classList.remove('hidden');
      const nameEl = this.root.querySelector('#hud-boat-name');
      const spdEl = this.root.querySelector('#hud-boat-speed');
      const modeEl = this.root.querySelector('#hud-boat-mode');
      if (nameEl) nameEl.textContent = `⛵ ${tel.boatName}`;
      if (spdEl) spdEl.textContent = `${tel.speedKnots.toFixed(1)} kt`;
      if (modeEl) modeEl.textContent = tel.braking ? 'BRAKING' : tel.powerStroke ? 'POWER STROKE' : tel.state.toUpperCase();
    });

    this.bus.on('toast:show', ({ title, message, tone }) => this.showToast(title, message, tone));

    this.bus.on('mission:completed', (info) => {
      this.lastCompletedBanner = info;
      this.openModal('mission_complete');
    });
  }

  setLoadingProgress(pct: number, label: string): void {
    this.loadingBar.style.width = `${pct}%`;
    this.loadingStatus.textContent = `Loading genuine 3D & audio assets (${pct}%): ${label}`;
  }

  finishLoadingAndShowIntro(): void {
    this.loadingEl.classList.add('hidden');
    this.introStep = 0;
    this.introEl.classList.remove('hidden');
    this.introTextEl.textContent = this.introLines[0];
    this.introTimer = window.setInterval(() => this.advanceIntro(), 5500);
  }

  private advanceIntro(): void {
    this.introStep++;
    if (this.introStep >= this.introLines.length) {
      this.finishIntroToMenu();
      return;
    }
    this.introTextEl.textContent = this.introLines[this.introStep];
  }

  private finishIntroToMenu(): void {
    if (this.introTimer) {
      window.clearInterval(this.introTimer);
      this.introTimer = null;
    }
    this.introEl.classList.add('hidden');
    this.showMainMenu();
  }

  showMainMenu(): void {
    this.isPlaying = false;
    this.activeModal = null;
    this.modalHost.innerHTML = '';
    this.hudEl.classList.add('hidden');
    this.touchLayer.classList.add('hidden');
    this.menuEl.classList.remove('hidden');

    const latest = this.saves.getLatestSave();
    const nav = this.root.querySelector('#lw-menu-nav')!;
    nav.innerHTML = `
      ${latest ? `<button class="btn btn-primary" id="mm-continue"><span>Continue Expedition</span><span class="pill-badge">M${latest.currentMissionId}</span></button>` : ''}
      <button class="btn ${latest ? '' : 'btn-primary'}" id="mm-new"><span>New Expedition</span><span>→</span></button>
      <button class="btn" id="mm-missions"><span>Mission Selection</span><span class="pill-badge">${this.missions.missions.length} Missions</span></button>
      <button class="btn" id="mm-load"><span>Save / Load Slots</span><span>◈</span></button>
      <button class="btn" id="mm-settings"><span>Graphics, Audio &amp; Controls</span><span>⚙</span></button>
      <button class="btn" id="mm-intro"><span>Replay Cinematic Intro</span><span>▶</span></button>
    `;

    nav.querySelector('#mm-continue')?.addEventListener('click', () => this.bridge.continueGame());
    nav.querySelector('#mm-new')?.addEventListener('click', () => this.bridge.startNewGame());
    nav.querySelector('#mm-missions')?.addEventListener('click', () => this.openModal('journal'));
    nav.querySelector('#mm-load')?.addEventListener('click', () => this.openModal('saveload'));
    nav.querySelector('#mm-settings')?.addEventListener('click', () => this.openModal('settings'));
    nav.querySelector('#mm-intro')?.addEventListener('click', () => {
      this.menuEl.classList.add('hidden');
      this.finishLoadingAndShowIntro();
    });
  }

  enterGameplayMode(): void {
    this.isPlaying = true;
    this.menuEl.classList.add('hidden');
    this.introEl.classList.add('hidden');
    this.activeModal = null;
    this.modalHost.innerHTML = '';
    this.hudEl.classList.remove('hidden');
    this.updateTouchVisibility();
    this.renderHudMission();
    this.renderHudStats();
  }

  updateTouchVisibility(): void {
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const mode = this.settings.controls.showTouchControls;
    const show = this.isPlaying && !this.activeModal && (mode === 'always' || (mode === 'auto' && isTouchDevice));
    this.touchLayer.classList.toggle('hidden', !show);
  }

  private setupTouchControls(): void {
    const joy = this.root.querySelector('#touch-joy') as HTMLElement;
    const knob = this.root.querySelector('#touch-knob') as HTMLElement;
    let joyTouchId: number | null = null;
    const maxR = 44;

    const handleJoy = (clientX: number, clientY: number) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > maxR) {
        dx = (dx / len) * maxR;
        dy = (dy / len) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.bridge.setTouchMove(dx / maxR, -dy / maxR);
    };

    joy.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      handleJoy(t.clientX, t.clientY);
    }, { passive: false });

    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyTouchId) handleJoy(t.clientX, t.clientY);
      }
    }, { passive: false });

    const resetJoy = () => {
      joyTouchId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.bridge.setTouchMove(0, 0);
    };
    joy.addEventListener('touchend', resetJoy);
    joy.addEventListener('touchcancel', resetJoy);

    // Right-side Touch Camera Drag Look
    const lookZone = this.root.querySelector('#touch-look') as HTMLElement;
    let lastLook: { id: number; x: number; y: number } | null = null;
    lookZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      lastLook = { id: t.identifier, x: t.clientX, y: t.clientY };
    });
    lookZone.addEventListener('touchmove', (e) => {
      if (!lastLook) return;
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === lastLook.id) {
          this.bridge.setTouchLook(t.clientX - lastLook.x, t.clientY - lastLook.y);
          lastLook.x = t.clientX;
          lastLook.y = t.clientY;
        }
      }
    });
    lookZone.addEventListener('touchend', () => { lastLook = null; });

    // Mobile action buttons
    const bindHold = (id: string, btn: 'jump' | 'sprint' | 'crouch', toggle = false) => {
      const el = this.root.querySelector(id) as HTMLElement;
      let active = false;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (toggle) {
          active = !active;
          el.classList.toggle('active', active);
          this.bridge.setTouchButton(btn, active);
        } else {
          el.classList.add('active');
          this.bridge.setTouchButton(btn, true);
        }
      }, { passive: false });
      if (!toggle) {
        const end = () => {
          el.classList.remove('active');
          this.bridge.setTouchButton(btn, false);
        };
        el.addEventListener('touchend', end);
        el.addEventListener('touchcancel', end);
      }
    };

    this.root.querySelector('#tbtn-interact')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.bridge.triggerInteract();
    }, { passive: false });
    bindHold('#tbtn-jump', 'jump', false);
    bindHold('#tbtn-sprint', 'sprint', true);
    bindHold('#tbtn-crouch', 'crouch', true);
  }

  isModalOpen(): boolean {
    return this.activeModal !== null;
  }

  openModal(modal: ModalType): void {
    if (this.activeModal === modal && modal !== null) {
      this.closeModal();
      return;
    }
    this.activeModal = modal;
    if (modal && this.isPlaying) {
      this.bridge.pauseGame();
    }
    this.updateTouchVisibility();
    this.renderModal();
  }

  closeModal(): void {
    this.activeModal = null;
    this.modalHost.innerHTML = '';
    if (this.isPlaying) {
      this.bridge.resumeGame();
    }
    this.updateTouchVisibility();
  }

  showToast(title: string, message: string, tone: 'info' | 'gold' | 'danger' | 'success' = 'info'): void {
    const el = document.createElement('div');
    el.className = `toast tone-${tone}`;
    el.innerHTML = `<strong>${title}</strong><div>${message}</div>`;
    this.toastStackEl.appendChild(el);
    window.setTimeout(() => el.remove(), 4200);
  }

  renderHudMission(): void {
    const m = this.missions.getCurrentMission();
    if (!m) return;
    this.missionTitleEl.textContent = `Mission ${m.id}/${this.missions.missions.length}: ${m.title}`;
    this.missionObjListEl.innerHTML = m.objectives
      .map((o) => {
        const countStr = o.targetCount ? ` (${o.currentCount ?? 0}/${o.targetCount})` : '';
        return `<div class="hud-obj-item ${o.completed ? 'done' : ''}"><span>${o.completed ? '✓' : '◈'}</span><span>${o.description}${countStr}</span></div>`;
      })
      .join('');
  }

  renderHudStats(): void {
    const s = this.survival.stats;
    this.statHealthBar.style.width = `${Math.round((s.health / s.maxHealth) * 100)}%`;
    this.statHealthVal.textContent = String(Math.round(s.health));
    this.statStaminaBar.style.width = `${Math.round((s.stamina / s.maxStamina) * 100)}%`;
    this.statStaminaVal.textContent = String(Math.round(s.stamina));
    this.statHungerBar.style.width = `${Math.round(s.hunger)}%`;
    this.statHungerVal.textContent = String(Math.round(s.hunger));
    this.statHydrationBar.style.width = `${Math.round(s.hydration)}%`;
    this.statHydrationVal.textContent = String(Math.round(s.hydration));
    this.statusXpEl.textContent = `${s.xp} XP • Pack Lv.${s.backpackLevel}`;
  }

  updateLiveHud(cameraYaw: number): void {
    if (!this.isPlaying) return;
    const p = this.bridge.getPlayerPosition();
    this.statusActionEl.textContent = p.action.toUpperCase();

    // Compass heading (0 = North, 90 = East, 180 = South, 270 = West)
    const deg = (((-cameraYaw * 180) / Math.PI) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dirLabel = dirs[Math.round(deg / 45) % 8];
    this.compassDirEl.textContent = `${dirLabel} ${String(Math.round(deg)).padStart(3, '0')}°`;

    const activeObj = this.missions.getActiveObjective();
    if (activeObj && activeObj.targetX !== undefined && activeObj.targetZ !== undefined) {
      const dist = Math.round(Math.hypot(activeObj.targetX - p.x, activeObj.targetZ - p.z));
      this.compassWpEl.textContent = `◈ Objective ${dist}m`;
    } else {
      this.compassWpEl.textContent = '◈ Free Exploration';
    }
  }

  private renderModal(): void {
    if (!this.activeModal) {
      this.modalHost.innerHTML = '';
      return;
    }

    let title = '';
    let bodyHtml = '';

    if (this.activeModal === 'pause') {
      title = 'EXPEDITION PAUSED';
      const env = this.bridge.getEnvStatus();
      bodyHtml = `
        <div class="brand-tag" style="margin-bottom:4px;">CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS</div>
        <p style="font-size:13px; color:var(--text-muted);">Region: <strong style="color:var(--gold-bright);">${env.biomeName}</strong> • Time: ${env.time} (${env.phase}) • Weather: ${env.weather}</p>
        <div class="grid-2">
          <button class="btn btn-primary" id="pm-resume">Resume Expedition <span>▶</span></button>
          <button class="btn" id="pm-save">Save / Load Progress <span>💾</span></button>
          <button class="btn" id="pm-map">Interactive World Map <span>🗺</span></button>
          <button class="btn" id="pm-inv">Backpack &amp; Crafting <span>🎒</span></button>
          <button class="btn" id="pm-journal">Story Campaign (${this.missions.missions.length} Missions) <span>📜</span></button>
          <button class="btn" id="pm-settings">Graphics, Audio &amp; Controls <span>⚙</span></button>
          <button class="btn" id="pm-weather">Cycle Weather (${env.weather}) <span>🌦</span></button>
          <button class="btn" id="pm-time">Advance Time +3h <span>☀</span></button>
          <button class="btn" id="pm-menu" style="border-color:var(--danger);">Return to Main Menu <span>⏻</span></button>
        </div>
      `;
    } else if (this.activeModal === 'inventory') {
      title = `BACKPACK & CRAFTING (LEVEL ${this.survival.stats.backpackLevel})`;
      const invHtml = this.survival.inventory
        .map(
          (item) => `
          <div class="card-item">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong>${item.icon} ${item.name}</strong>
              <span class="pill-badge">x${item.quantity}</span>
            </div>
            <div style="font-size:12px; color:var(--text-muted);">${item.description}</div>
            ${
              item.category === 'consumable' || item.id === 'jungle_berries' || item.id === 'fresh_water'
                ? `<button class="btn btn-sm" data-use="${item.id}" style="margin-top:4px;">Use / Consume</button>`
                : ''
            }
          </div>
        `
        )
        .join('');

      const craftHtml = CRAFTING_RECIPES.map((rec) => {
        const can = this.survival.canCraft(rec.id);
        const ingText = rec.ingredients
          .map((i) => `${i.name}: ${this.survival.getItemCount(i.itemId)}/${i.count}`)
          .join(' • ');
        return `
          <div class="card-item ${can ? 'active' : ''}">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong>${rec.resultIcon} ${rec.resultName}</strong>
              <button class="btn btn-sm ${can ? 'btn-primary' : ''}" data-craft="${rec.id}" ${can ? '' : 'disabled'}>Craft</button>
            </div>
            <div style="font-size:12px; color:var(--text-muted);">${rec.resultDescription}</div>
            <div style="font-size:11px; color:var(--gold);">${ingText}</div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="grid-2">
          <div>
            <h3 class="font-display" style="font-size:14px; color:var(--gold-bright); margin-bottom:10px;">Inventory Items</h3>
            <div style="display:flex; flex-direction:column; gap:8px;">${invHtml}</div>
          </div>
          <div>
            <h3 class="font-display" style="font-size:14px; color:var(--gold-bright); margin-bottom:10px;">Field Crafting &amp; Upgrades</h3>
            <div style="display:flex; flex-direction:column; gap:8px;">${craftHtml}</div>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'map') {
      title = 'INTERACTIVE ISLAND WORLD MAP (12 REGIONS)';
      const discovered = this.bridge.getDiscoveredBiomes();
      const regionCards = BIOME_LIST.map((b) => {
        const isDisc = discovered.has(b.id);
        return `
          <div class="card-item ${isDisc ? 'done' : ''}" style="padding:9px 11px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <strong style="font-size:12px;">${b.name}</strong>
              <button class="btn btn-sm" data-travel="${b.id}">${isDisc ? 'Fast Travel' : 'Travel'}</button>
            </div>
            <div style="font-size:11px; color:var(--text-muted);">${b.landmarkName} — ${b.subtitle}</div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="map-layout">
          <div>
            <canvas id="world-map-canvas" width="460" height="460"></canvas>
            <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:6px;">
              <span>▲ Gold Arrow: You</span>
              <span>◈ Yellow Pulse: Active Mission</span>
              <span>● Discovered: ${discovered.size}/12</span>
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; max-height:480px; overflow-y:auto;">
            ${regionCards}
          </div>
        </div>
      `;
    } else if (this.activeModal === 'journal') {
      title = `STORY CAMPAIGN JOURNAL (${this.missions.completedMissionIds.size}/${this.missions.missions.length} COMPLETED)`;
      bodyHtml = `
        <div class="grid-2">
          ${this.missions.missions
            .map((m) => {
              const done = this.missions.completedMissionIds.has(m.id);
              const active = this.missions.currentMissionId === m.id;
              return `
                <div class="card-item ${active ? 'active' : done ? 'done' : ''}">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="color:var(--gold-bright);">${m.id}. ${m.title}</strong>
                    <span class="pill-badge">${done ? 'COMPLETED' : active ? 'ACTIVE' : `+${m.rewards.xp} XP`}</span>
                  </div>
                  <div style="font-size:11px; color:var(--emerald);">${BIOMES[m.region].name}</div>
                  <p style="font-size:12px; color:var(--text-muted); line-height:1.45;">${m.briefing}</p>
                  <div style="font-size:11px; color:#d8e3dd;">
                    ${m.objectives.map((o) => `<div>${o.completed ? '✓' : '•'} ${o.description}</div>`).join('')}
                  </div>
                  <button class="btn btn-sm ${active ? 'btn-primary' : ''}" data-select-mission="${m.id}" style="margin-top:6px;">
                    ${active ? 'Currently Tracking' : 'Set Active Mission'}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (this.activeModal === 'collectibles') {
      const collected = this.bridge.getCollectedIds();
      const census = this.bridge.getWildlifeCounts();
      title = `COLLECTIBLES & WILDLIFE FIELD CODEX (${collected.size}/${COLLECTIBLES.length} RELICS)`;
      bodyHtml = `
        <h3 class="font-display" style="font-size:14px; color:var(--gold-bright);">Artefacts, Lost Documents &amp; Ancient Maps</h3>
        <div class="grid-2">
          ${COLLECTIBLES.map((c) => {
            const found = collected.has(c.id);
            return `
              <div class="card-item ${found ? 'done' : ''}">
                <div style="display:flex; justify-content:space-between;">
                  <strong>${found ? c.name : 'Undiscovered ' + c.type.replace('_', ' ')}</strong>
                  <span class="pill-badge">${found ? 'FOUND' : BIOMES[c.region].name}</span>
                </div>
                <p style="font-size:12px; color:var(--text-muted);">${found ? c.loreText : 'Explore ' + BIOMES[c.region].name + ' to uncover this discovery.'}</p>
              </div>
            `;
          }).join('')}
        </div>
        <h3 class="font-display" style="font-size:14px; color:var(--gold-bright); margin-top:8px;">Living Island Wildlife Census (19 Species)</h3>
        <div class="grid-2">
          ${ALL_WILDLIFE_IDS.map((id) => {
            const sp = WILDLIFE_SPECIES[id];
            return `
              <div class="card-item">
                <div style="display:flex; justify-content:space-between;">
                  <strong>${sp.name}</strong>
                  <span class="pill-badge">${sp.category.toUpperCase()} • ${census[id] ?? 0} live</span>
                </div>
                <div style="font-size:11px; color:var(--text-muted);">Habitats: ${sp.biomes.map((b) => BIOMES[b].name).join(', ')}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (this.activeModal === 'settings') {
      title = 'GRAPHICS, AUDIO & CONTROLS SETTINGS';
      const g = this.settings.graphics;
      const a = this.settings.audio;
      const c = this.settings.controls;
      bodyHtml = `
        <h3 class="font-display" style="font-size:13px; color:var(--gold-bright);">Graphics Preset (Mobile &amp; Desktop Optimized)</h3>
        <div class="preset-row">
          ${(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[])
            .map(
              (p) => `<button class="btn btn-sm ${g.preset === p ? 'btn-primary' : ''}" data-preset="${p}">${p.toUpperCase()}</button>`
            )
            .join('')}
        </div>
        <div class="setting-row">
          <span>Atmospheric Fog</span>
          <input type="checkbox" id="set-fog" ${g.fogEnabled ? 'checked' : ''} />
        </div>
        <h3 class="font-display" style="font-size:13px; color:var(--gold-bright); margin-top:8px;">Audio Mixer</h3>
        <div class="setting-row"><span>Master Volume (${Math.round(a.masterVolume * 100)}%)</span><input type="range" min="0" max="1" step="0.05" value="${a.masterVolume}" id="set-master" /></div>
        <div class="setting-row"><span>Music Volume (${Math.round(a.musicVolume * 100)}%)</span><input type="range" min="0" max="1" step="0.05" value="${a.musicVolume}" id="set-music" /></div>
        <div class="setting-row"><span>Ambience &amp; Weather (${Math.round(a.ambientVolume * 100)}%)</span><input type="range" min="0" max="1" step="0.05" value="${a.ambientVolume}" id="set-ambient" /></div>
        <div class="setting-row"><span>Effects, Rowing &amp; Footsteps (${Math.round(a.sfxVolume * 100)}%)</span><input type="range" min="0" max="1" step="0.05" value="${a.sfxVolume}" id="set-sfx" /></div>
        <div class="setting-row"><span>Wildlife Calls (${Math.round(a.wildlifeVolume * 100)}%)</span><input type="range" min="0" max="1" step="0.05" value="${a.wildlifeVolume}" id="set-wildlife" /></div>
        <div class="setting-row"><span>Mute All Audio</span><input type="checkbox" id="set-mute" ${a.muted ? 'checked' : ''} /></div>
        <h3 class="font-display" style="font-size:13px; color:var(--gold-bright); margin-top:8px;">Controls</h3>
        <div class="setting-row"><span>Camera Sensitivity (${c.mouseSensitivity.toFixed(1)}x)</span><input type="range" min="0.4" max="2.2" step="0.1" value="${c.mouseSensitivity}" id="set-sens" /></div>
        <div class="setting-row"><span>Invert Camera Y-Axis</span><input type="checkbox" id="set-inverty" ${c.invertY ? 'checked' : ''} /></div>
        <div class="setting-row">
          <span>Mobile Touch Controls</span>
          <select id="set-touch" style="background:#0f211c; color:#fff; border:1px solid var(--border); padding:5px 10px; border-radius:6px;">
            <option value="auto" ${c.showTouchControls === 'auto' ? 'selected' : ''}>Auto (Touch Devices)</option>
            <option value="always" ${c.showTouchControls === 'always' ? 'selected' : ''}>Always Visible</option>
            <option value="off" ${c.showTouchControls === 'off' ? 'selected' : ''}>Hidden</option>
          </select>
        </div>
      `;
    } else if (this.activeModal === 'saveload') {
      title = 'SAVE & LOAD EXPEDITION SLOTS';
      const slots = this.saves.listSlots();
      bodyHtml = `
        <div class="grid-2">
          ${slots
            .map((s) => {
              const d = s.data;
              return `
                <div class="card-item ${d ? 'done' : ''}">
                  <strong>${s.slotId === 'autosave' ? 'Autosave Slot' : s.slotId.replace('_', ' ').toUpperCase()}</strong>
                  <div style="font-size:12px; color:var(--text-muted);">
                    ${d ? `Mission ${d.currentMissionId}/${this.missions.missions.length} • ${d.discoveredBiomes.length}/12 Biomes • Saved ${new Date(d.savedAt).toLocaleString()}` : 'Empty Save Slot'}
                  </div>
                  <div style="display:flex; gap:8px; margin-top:6px;">
                    ${this.isPlaying && s.slotId !== 'autosave' ? `<button class="btn btn-sm btn-primary" data-save="${s.slotId}">Save Here</button>` : ''}
                    ${d ? `<button class="btn btn-sm" data-load="${s.slotId}">Load Slot</button>` : ''}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (this.activeModal === 'mission_complete' && this.lastCompletedBanner) {
      const info = this.lastCompletedBanner;
      title = `MISSION ${info.missionId} COMPLETED`;
      bodyHtml = `
        <div style="text-align:center; padding:18px 10px;">
          <div class="brand-tag">OBJECTIVES FULFILLED</div>
          <h2 class="game-title font-display" style="font-size:34px; margin:10px 0;">${info.title}</h2>
          <div class="pill-badge" style="font-size:14px; padding:6px 14px;">+${info.xp} EXPEDITION XP AWARDED</div>
          <p style="margin:16px auto; max-width:520px; font-size:14px; color:#d4e4dc;">
            ${
              info.nextMissionId
                ? `Progress autosaved. Next mission unlocked: Mission ${info.nextMissionId} — ${this.missions.getCurrentMission()?.title ?? ''}.`
                : `CONGRATULATIONS! You completed all ${this.missions.missions.length} story missions of LOST WORLD: THE FORBIDDEN ISLAND! Continue exploring freely across all regions and offshore reefs.`
            }
          </p>
          <button class="btn btn-primary" id="btn-mc-continue" style="margin:0 auto;">Continue Expedition →</button>
        </div>
      `;
    }

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="lw-modal-bg">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="font-display" style="font-size:16px; color:var(--gold-bright);">${title}</h2>
            <button class="btn btn-sm" id="btn-modal-close">✕ Close</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-modal-close')?.addEventListener('click', () => this.closeModal());
    this.wireModalInteractions();
  }

  private wireModalInteractions(): void {
    const m = this.modalHost;
    m.querySelector('#pm-resume')?.addEventListener('click', () => this.closeModal());
    m.querySelector('#pm-save')?.addEventListener('click', () => this.openModal('saveload'));
    m.querySelector('#pm-map')?.addEventListener('click', () => this.openModal('map'));
    m.querySelector('#pm-inv')?.addEventListener('click', () => this.openModal('inventory'));
    m.querySelector('#pm-journal')?.addEventListener('click', () => this.openModal('journal'));
    m.querySelector('#pm-settings')?.addEventListener('click', () => this.openModal('settings'));
    m.querySelector('#pm-weather')?.addEventListener('click', () => {
      this.bridge.cycleWeather();
      this.renderModal();
    });
    m.querySelector('#pm-time')?.addEventListener('click', () => {
      this.bridge.advanceTimeHours(3);
      this.renderModal();
    });
    m.querySelector('#pm-menu')?.addEventListener('click', () => this.bridge.returnToMainMenu());
    m.querySelector('#btn-mc-continue')?.addEventListener('click', () => this.closeModal());

    // Inventory & Crafting
    m.querySelectorAll('[data-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-use')!;
        this.survival.useConsumable(id);
        this.renderModal();
      });
    });
    m.querySelectorAll('[data-craft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-craft')!;
        const res = this.survival.craft(id);
        if (res.ok) this.missions.onCrafted(res.recipe?.resultId);
        this.renderModal();
      });
    });

    // Mission selection
    m.querySelectorAll('[data-select-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-select-mission'));
        this.bridge.selectMission(id);
        if (!this.isPlaying) {
          this.bridge.startNewGame();
          this.bridge.selectMission(id);
        } else {
          this.closeModal();
        }
      });
    });

    // Fast travel on world map
    m.querySelectorAll('[data-travel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.getAttribute('data-travel') as BiomeId;
        this.bridge.fastTravelToBiome(bid);
        this.closeModal();
      });
    });

    // Save/Load slots
    m.querySelectorAll('[data-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.bridge.saveToSlot(btn.getAttribute('data-save')!);
        this.renderModal();
      });
    });
    m.querySelectorAll('[data-load]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.bridge.loadFromSlot(btn.getAttribute('data-load')!);
        this.closeModal();
      });
    });

    // Settings
    m.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-preset') as GraphicsPreset;
        this.settings.graphics = { ...getPresetGraphics(preset), fogEnabled: this.settings.graphics.fogEnabled };
        this.bridge.applySettings(this.settings);
        this.renderModal();
      });
    });

    const syncSettings = () => {
      const fog = m.querySelector('#set-fog') as HTMLInputElement | null;
      const master = m.querySelector('#set-master') as HTMLInputElement | null;
      const music = m.querySelector('#set-music') as HTMLInputElement | null;
      const amb = m.querySelector('#set-ambient') as HTMLInputElement | null;
      const sfx = m.querySelector('#set-sfx') as HTMLInputElement | null;
      const wild = m.querySelector('#set-wildlife') as HTMLInputElement | null;
      const mute = m.querySelector('#set-mute') as HTMLInputElement | null;
      const sens = m.querySelector('#set-sens') as HTMLInputElement | null;
      const invY = m.querySelector('#set-inverty') as HTMLInputElement | null;
      const touch = m.querySelector('#set-touch') as HTMLSelectElement | null;

      if (fog) this.settings.graphics.fogEnabled = fog.checked;
      if (master) this.settings.audio.masterVolume = Number(master.value);
      if (music) this.settings.audio.musicVolume = Number(music.value);
      if (amb) this.settings.audio.ambientVolume = Number(amb.value);
      if (sfx) this.settings.audio.sfxVolume = Number(sfx.value);
      if (wild) this.settings.audio.wildlifeVolume = Number(wild.value);
      if (mute) this.settings.audio.muted = mute.checked;
      if (sens) this.settings.controls.mouseSensitivity = Number(sens.value);
      if (invY) this.settings.controls.invertY = invY.checked;
      if (touch) this.settings.controls.showTouchControls = touch.value as 'auto' | 'always' | 'off';

      this.bridge.applySettings(this.settings);
    };

    ['#set-fog', '#set-master', '#set-music', '#set-ambient', '#set-sfx', '#set-wildlife', '#set-mute', '#set-sens', '#set-inverty', '#set-touch'].forEach(
      (sel) => m.querySelector(sel)?.addEventListener('change', syncSettings)
    );

    // Draw interactive world map if map modal is open
    if (this.activeModal === 'map') {
      this.drawWorldMapCanvas();
    }
  }

  private drawWorldMapCanvas(): void {
    const canvas = this.modalHost.querySelector('#world-map-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.createImageData(w, h);
    const step = 2;

    for (let py = 0; py < h; py += step) {
      for (let px = 0; px < w; px += step) {
        const wx = ((px / w) * 2 - 1) * ISLAND_HALF_SIZE * 0.92;
        const wz = ((py / h) * 2 - 1) * ISLAND_HALF_SIZE * 0.92;
        const elev = this.field.getHeight(wx, wz);

        let r = 10;
        let g = 48;
        let b = 62;
        if (elev < WATER_LEVEL - 0.1) {
          const depth = Math.max(0, Math.min(1, (-elev) / 14));
          r = Math.round(14 * (1 - depth) + 5 * depth);
          g = Math.round(84 * (1 - depth) + 32 * depth);
          b = Math.round(98 * (1 - depth) + 46 * depth);
        } else if (elev < 2.2) {
          r = 198; g = 180; b = 128; // sand
        } else if (elev < 28) {
          const t = (elev - 2.2) / 25.8;
          r = Math.round(46 + t * 28);
          g = Math.round(108 - t * 22);
          b = Math.round(52 - t * 8);
        } else {
          const t = Math.min(1, (elev - 28) / 42);
          r = Math.round(95 + t * 75);
          g = Math.round(96 + t * 75);
          b = Math.round(94 + t * 72);
        }

        for (let dy = 0; dy < step; dy++) {
          for (let dx = 0; dx < step; dx++) {
            const idx = ((py + dy) * w + (px + dx)) * 4;
            img.data[idx] = r;
            img.data[idx + 1] = g;
            img.data[idx + 2] = b;
            img.data[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    const worldToMap = (wx: number, wz: number) => ({
      x: ((wx / (ISLAND_HALF_SIZE * 0.92)) * 0.5 + 0.5) * w,
      y: ((wz / (ISLAND_HALF_SIZE * 0.92)) * 0.5 + 0.5) * h,
    });

    // Region labels & pins
    const shortLabels: Record<BiomeId, string> = {
      coastal_beaches: 'Beaches',
      tropical_rainforest: 'Rainforest',
      river_valley: 'River Valley',
      waterfall_territory: 'Waterfall',
      ancient_jungle: 'Ancient Jungle',
      underground_caves: 'Caves',
      ancient_temple_ruins: 'Sun Temple',
      abandoned_research_complex: 'Helios Lab',
      mountain_wilderness: 'Mountains',
      forbidden_valley: 'Forbidden Valley',
      hidden_archaeology: 'Dig Site',
      wildlife_sanctuary: 'Sanctuary',
    };
    const discovered = this.bridge.getDiscoveredBiomes();
    ctx.font = 'bold 10px Inter, sans-serif';
    ctx.textAlign = 'center';
    for (const biome of BIOME_LIST) {
      const pt = worldToMap(biome.center.x, biome.center.z);
      const lbl = shortLabels[biome.id] || biome.name;
      ctx.fillStyle = discovered.has(biome.id) ? '#ffe194' : 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillText(lbl, pt.x + 1, pt.y - 7);
      ctx.fillStyle = discovered.has(biome.id) ? '#fff' : '#b8cac2';
      ctx.fillText(lbl, pt.x, pt.y - 8);
    }

    // Act III Offshore Reef & Observatory Landmarks
    const extraLandmarks = [
      { label: '⛵ Atoll Lighthouse', x: 160, z: 445 },
      { label: '⛵ Smuggler Cove', x: -185, z: 425 },
      { label: '✦ Observatory', x: 115, z: -315 },
    ];
    for (const lm of extraLandmarks) {
      const pt = worldToMap(lm.x, lm.z);
      ctx.fillStyle = '#4cd8f0';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(lm.label, pt.x + 1, pt.y - 7);
      ctx.fillStyle = '#8ef0ff';
      ctx.fillText(lm.label, pt.x, pt.y - 8);
    }

    // Active Mission Waypoint
    const activeObj = this.missions.getActiveObjective();
    if (activeObj && activeObj.targetX !== undefined && activeObj.targetZ !== undefined) {
      const wp = worldToMap(activeObj.targetX, activeObj.targetZ);
      ctx.strokeStyle = '#ffe194';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe194';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Marker
    const p = this.bridge.getPlayerPosition();
    const pp = worldToMap(p.x, p.z);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-p.yaw + Math.PI);
    ctx.fillStyle = '#3cd48c';
    ctx.strokeStyle = '#07140f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
