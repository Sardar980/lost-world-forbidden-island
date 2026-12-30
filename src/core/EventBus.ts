type EventHandler<T = unknown> = (payload: T) => void;

export interface GameEvents {
  'biome:changed': { biomeId: string; biomeName: string; subtitle: string; newlyDiscovered: boolean };
  'weather:changed': { weather: string };
  'time:updated': { timeOfDay: number; formatted: string; phase: string };
  'mission:updated': { missionId: number; title: string };
  'mission:completed': { missionId: number; title: string; xp: number; nextMissionId: number | null };
  'interactable:focus': { label: string; prompt: string; locked?: boolean } | null;
  'interactable:triggered': { id: string; type: string; label: string; payload?: Record<string, unknown> };
  'inventory:changed': void;
  'stats:changed': void;
  'collectible:found': { id: string; name: string; type: string; loreText: string };
  'wildlife:alert': { species: string; danger: boolean; distance: number };
  'toast:show': { title: string; message: string; tone?: 'info' | 'gold' | 'danger' | 'success' };
  'audio:footstep': { surface: 'grass' | 'sand' | 'rock' | 'water' | 'wood'; sprint: boolean };
  'audio:sfx': { kind: 'pickup' | 'craft' | 'mission' | 'door' | 'puzzle' | 'splash' | 'thunder' | 'hurt' | 'ui_click' | 'oar_dip' | 'oar_pull' | 'boat_board' | 'boat_creak' | 'predator_growl' };
  'boat:telemetry': { active: boolean; state: string; speedKnots: number; braking: boolean; powerStroke: boolean; boatName: string } | null;
  'save:completed': { slotId: string; auto: boolean };
}

export class EventBus {
  private listeners = new Map<string, Set<EventHandler>>();

  on<K extends keyof GameEvents>(event: K, handler: EventHandler<GameEvents[K]>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const set = this.listeners.get(event)!;
    set.add(handler as EventHandler);
    return () => set.delete(handler as EventHandler);
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[EventBus] Error in listener for ${String(event)}:`, err);
      }
    }
  }
}
