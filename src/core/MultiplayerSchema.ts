/**
 * MULTIPLAYER-READY ARCHITECTURE SPECIFICATION (OFFLINE SINGLE-PLAYER ACTIVE)
 *
 * NOTE: Networking / live multiplayer is intentionally NOT enabled in v1.0.
 * These interfaces establish clean state boundaries so a future WebSocket/WebRTC
 * relay or authoritative server can synchronize cooperative expeditions without
 * refactoring core single-player campaign, inventory, or wildlife modules.
 */

import { BiomeId, PlayerActionState, WeatherState } from './types';

export interface PlayerIdentity {
  playerId: string;
  displayName: string;
  avatarVariant: 'expedition_lead' | 'botanist' | 'archaeologist' | 'navigator';
  platform: 'web' | 'android';
}

export interface PrivateRoomConfig {
  roomCode: string;
  hostPlayerId: string;
  maxPlayers: number;
  regionLock: boolean;
  sharedMissionSync: boolean;
}

export interface ReplicatedPlayerTransform {
  playerId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  action: PlayerActionState;
  biome: BiomeId;
  timestampMs: number;
}

export interface SharedExpeditionState {
  roomCode: string;
  activeMissionId: number;
  completedMissionIds: number[];
  unlockedDoorIds: string[];
  solvedPuzzleIds: string[];
  worldTimeOfDay: number;
  worldWeather: WeatherState;
  members: ReplicatedPlayerTransform[];
}

export interface IExpeditionTransport {
  readonly connected: boolean;
  readonly mode: 'offline_singleplayer';
  getLocalIdentity(): PlayerIdentity;
}

export class OfflineExpeditionTransport implements IExpeditionTransport {
  readonly connected = false;
  readonly mode = 'offline_singleplayer' as const;

  private identity: PlayerIdentity = {
    playerId: 'local-expedition-01',
    displayName: 'Explorer',
    avatarVariant: 'expedition_lead',
    platform: typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) ? 'android' : 'web',
  };

  getLocalIdentity(): PlayerIdentity {
    return this.identity;
  }
}
