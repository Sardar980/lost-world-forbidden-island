import { GameSettings, GraphicsPreset, SaveSlotData } from './types';

const SAVE_PREFIX = 'lost_world_forbidden_island_save_';
const SETTINGS_KEY = 'lost_world_forbidden_island_settings_v1';
export const SAVE_VERSION = 1;

export function getPresetGraphics(preset: GraphicsPreset): GameSettings['graphics'] {
  switch (preset) {
    case 'low':
      return {
        preset: 'low',
        shadowMapSize: 512,
        renderScale: 0.72,
        drawDistance: 280,
        foliageDensity: 0.45,
        wildlifeCount: 36,
        antialias: false,
        fogEnabled: true,
        waterQuality: 'low',
      };
    case 'medium':
      return {
        preset: 'medium',
        shadowMapSize: 1024,
        renderScale: 0.9,
        drawDistance: 420,
        foliageDensity: 0.75,
        wildlifeCount: 62,
        antialias: true,
        fogEnabled: true,
        waterQuality: 'medium',
      };
    case 'ultra': {
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      return {
        preset: 'ultra',
        shadowMapSize: 2048,
        renderScale: Math.min(dpr, 2),
        drawDistance: 700,
        foliageDensity: 1.25,
        wildlifeCount: 110,
        antialias: true,
        fogEnabled: true,
        waterQuality: 'high',
      };
    }
    case 'high':
    default: {
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      return {
        preset: 'high',
        shadowMapSize: 2048,
        renderScale: Math.min(dpr, 1.5),
        drawDistance: 560,
        foliageDensity: 1.0,
        wildlifeCount: 84,
        antialias: true,
        fogEnabled: true,
        waterQuality: 'high',
      };
    }
  }
}

export function getDefaultSettings(): GameSettings {
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  return {
    graphics: getPresetGraphics(isMobile ? 'medium' : 'high'),
    audio: {
      masterVolume: 0.8,
      musicVolume: 0.45,
      ambientVolume: 0.75,
      sfxVolume: 0.85,
      wildlifeVolume: 0.75,
      muted: false,
    },
    controls: {
      mouseSensitivity: 1.0,
      touchSensitivity: 1.15,
      invertY: false,
      showTouchControls: 'auto',
    },
  };
}

export class SaveSystem {
  private storageAvailable(): boolean {
    try {
      const k = '__lw_test__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }

  loadSettings(): GameSettings {
    const defaults = getDefaultSettings();
    if (!this.storageAvailable()) return defaults;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        graphics: { ...defaults.graphics, ...(parsed.graphics || {}) },
        audio: { ...defaults.audio, ...(parsed.audio || {}) },
        controls: { ...defaults.controls, ...(parsed.controls || {}) },
      };
    } catch {
      return defaults;
    }
  }

  saveSettings(settings: GameSettings): void {
    if (!this.storageAvailable()) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (err) {
      console.warn('[SaveSystem] Failed saving settings:', err);
    }
  }

  saveSlot(slotId: string, data: SaveSlotData): boolean {
    if (!this.storageAvailable()) return false;
    try {
      const payload: SaveSlotData = {
        ...data,
        version: SAVE_VERSION,
        slotId,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(SAVE_PREFIX + slotId, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn('[SaveSystem] Failed saving slot:', slotId, err);
      return false;
    }
  }

  loadSlot(slotId: string): SaveSlotData | null {
    if (!this.storageAvailable()) return null;
    try {
      const raw = localStorage.getItem(SAVE_PREFIX + slotId);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SaveSlotData;
      if (!parsed || typeof parsed.currentMissionId !== 'number') return null;
      return parsed;
    } catch {
      return null;
    }
  }

  listSlots(): { slotId: string; data: SaveSlotData | null }[] {
    return ['autosave', 'slot_1', 'slot_2', 'slot_3'].map((slotId) => ({
      slotId,
      data: this.loadSlot(slotId),
    }));
  }

  hasAnySave(): boolean {
    return this.listSlots().some((s) => s.data !== null);
  }

  getLatestSave(): SaveSlotData | null {
    const valid = this.listSlots()
      .map((s) => s.data)
      .filter((d): d is SaveSlotData => d !== null);
    if (valid.length === 0) return null;
    valid.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
    return valid[0];
  }

  deleteSlot(slotId: string): void {
    if (!this.storageAvailable()) return;
    localStorage.removeItem(SAVE_PREFIX + slotId);
  }
}
