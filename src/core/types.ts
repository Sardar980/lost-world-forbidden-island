export type BiomeId =
  | 'tropical_rainforest'
  | 'ancient_jungle'
  | 'mountain_wilderness'
  | 'river_valley'
  | 'waterfall_territory'
  | 'underground_caves'
  | 'ancient_temple_ruins'
  | 'abandoned_research_complex'
  | 'coastal_beaches'
  | 'forbidden_valley'
  | 'hidden_archaeology'
  | 'wildlife_sanctuary';

export type WeatherState = 'clear' | 'cloudy' | 'rain' | 'heavy_rain' | 'thunderstorm' | 'foggy';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  shadowMapSize: number;
  renderScale: number;
  drawDistance: number;
  foliageDensity: number;
  wildlifeCount: number;
  antialias: boolean;
  fogEnabled: boolean;
  waterQuality: 'low' | 'medium' | 'high';
}

export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  ambientVolume: number;
  sfxVolume: number;
  wildlifeVolume: number;
  muted: boolean;
}

export interface ControlSettings {
  mouseSensitivity: number;
  touchSensitivity: number;
  invertY: boolean;
  showTouchControls: 'auto' | 'always' | 'off';
}

export interface GameSettings {
  graphics: GraphicsSettings;
  audio: AudioSettings;
  controls: ControlSettings;
}

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  subtitle: string;
  center: { x: number; z: number };
  radius: number;
  fogColor: number;
  fogDensity: number;
  ambientColor: number;
  groundTint: number;
  treeDensity: number;
  wildlifeSpecies: WildlifeSpeciesId[];
  description: string;
  landmarkName: string;
}

export type WildlifeSpeciesId =
  | 'deer'
  | 'monkey'
  | 'wild_boar'
  | 'fox'
  | 'rabbit'
  | 'tiger'
  | 'leopard'
  | 'bear'
  | 'elephant'
  | 'crocodile'
  | 'snake'
  | 'turtle'
  | 'eagle'
  | 'owl'
  | 'parrot'
  | 'peacock'
  | 'forest_bird'
  | 'butterfly'
  | 'insects';

export type WildlifeBehaviorState =
  | 'idle'
  | 'wander'
  | 'rest'
  | 'eat'
  | 'drink'
  | 'alert'
  | 'flee'
  | 'stalk'
  | 'hunt'
  | 'defend'
  | 'fly'
  | 'perch';

export type PlayerActionState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'climb'
  | 'ladder'
  | 'swim'
  | 'dive'
  | 'zipline'
  | 'boat';

export type ItemCategory = 'resource' | 'consumable' | 'tool' | 'artefact' | 'document' | 'quest';

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  quantity: number;
  description: string;
  icon: string;
}

export interface CraftingRecipe {
  id: string;
  resultId: string;
  resultName: string;
  resultCategory: ItemCategory;
  resultDescription: string;
  resultIcon: string;
  ingredients: { itemId: string; name: string; count: number }[];
  upgradeEffect?: 'max_stamina' | 'max_health' | 'backpack_tier' | 'climbing_gear' | 'torch_light';
}

export interface CollectibleDefinition {
  id: string;
  type: 'artefact' | 'document' | 'treasure' | 'map_fragment';
  name: string;
  region: BiomeId;
  x: number;
  z: number;
  yOffset?: number;
  loreText: string;
}

export type InteractableType =
  | 'collectible'
  | 'resource'
  | 'clue'
  | 'door'
  | 'mechanism'
  | 'boat'
  | 'ladder'
  | 'zipline'
  | 'campfire'
  | 'survivor_beacon'
  | 'puzzle_pillar'
  | 'chest';

export interface InteractableObject {
  id: string;
  type: InteractableType;
  label: string;
  prompt: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  consumed?: boolean;
  locked?: boolean;
  requiredItemId?: string;
  missionId?: number;
  payload?: Record<string, unknown>;
}

export type MissionObjectiveType =
  | 'reach_location'
  | 'interact'
  | 'collect_item'
  | 'solve_puzzle'
  | 'craft_item'
  | 'navigate_boat'
  | 'discover_biomes'
  | 'observe_wildlife';

export interface MissionObjective {
  id: string;
  description: string;
  type: MissionObjectiveType;
  targetX?: number;
  targetZ?: number;
  targetRadius?: number;
  targetId?: string;
  targetCount?: number;
  currentCount?: number;
  completed: boolean;
}

export interface MissionDefinition {
  id: number;
  title: string;
  region: BiomeId;
  briefing: string;
  loreNote: string;
  objectives: MissionObjective[];
  rewards: {
    xp: number;
    items?: { id: string; name: string; category: ItemCategory; quantity: number; description: string; icon: string }[];
    unlocks?: string;
  };
}

export interface PlayerSurvivalStats {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  hydration: number;
  xp: number;
  backpackLevel: number;
  hasTorch: boolean;
  hasClimbingGear: boolean;
  hasAncientKey: boolean;
  hasResearchKeycard: boolean;
}

export interface SaveSlotData {
  version: number;
  slotId: string;
  savedAt: string;
  playTimeSeconds: number;
  playerPosition: { x: number; y: number; z: number; yaw: number };
  stats: PlayerSurvivalStats;
  currentMissionId: number;
  completedMissionIds: number[];
  objectiveProgress: Record<string, { completed: boolean; currentCount: number }>;
  discoveredBiomes: BiomeId[];
  collectedIds: string[];
  unlockedDoorIds: string[];
  solvedPuzzleIds: string[];
  inventory: InventoryItem[];
  timeOfDay: number;
  weather: WeatherState;
}
