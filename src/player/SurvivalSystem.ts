import { EventBus } from '../core/EventBus';
import { CraftingRecipe, InventoryItem, PlayerSurvivalStats } from '../core/types';

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'craft_bandage',
    resultId: 'herbal_bandage',
    resultName: 'Herbal Field Bandage',
    resultCategory: 'consumable',
    resultDescription: 'Restores +45 Health and stops bleeding.',
    resultIcon: '🩹',
    ingredients: [{ itemId: 'medicinal_herb', name: 'Wild Medicinal Herbs', count: 2 }],
  },
  {
    id: 'craft_ration',
    resultId: 'trail_ration',
    resultName: 'Tropical Trail Ration',
    resultCategory: 'consumable',
    resultDescription: 'Restores +40 Hunger and +15 Stamina.',
    resultIcon: '🍖',
    ingredients: [{ itemId: 'jungle_berries', name: 'Tropical Forest Berries', count: 2 }],
  },
  {
    id: 'craft_water_flask',
    resultId: 'purified_water',
    resultName: 'Purified Canteen',
    resultCategory: 'consumable',
    resultDescription: 'Restores +50 Hydration and boosts stamina recovery.',
    resultIcon: '🥤',
    ingredients: [{ itemId: 'fresh_water', name: 'Fresh Spring Water', count: 1 }],
  },
  {
    id: 'craft_torch',
    resultId: 'expedition_torch',
    resultName: 'Expedition Torch',
    resultCategory: 'tool',
    resultDescription: 'Illuminates dark caves and jungle nights (Toggle with F).',
    resultIcon: '🔥',
    ingredients: [
      { itemId: 'hardwood_timber', name: 'Seasoned Island Timber', count: 1 },
      { itemId: 'cave_crystal', name: 'Luminous Quartz Shard', count: 1 },
    ],
    upgradeEffect: 'torch_light',
  },
  {
    id: 'craft_climbing_gear',
    resultId: 'climbing_pitons',
    resultName: 'Alpine Climbing Kit',
    resultCategory: 'tool',
    resultDescription: 'Increases steep cliff & mountain climbing speed by 45% and reduces stamina cost.',
    resultIcon: '🧗',
    ingredients: [
      { itemId: 'hardwood_timber', name: 'Seasoned Island Timber', count: 2 },
      { itemId: 'cave_crystal', name: 'Luminous Quartz Shard', count: 1 },
    ],
    upgradeEffect: 'climbing_gear',
  },
  {
    id: 'craft_pack_upgrade',
    resultId: 'reinforced_pack',
    resultName: 'Reinforced Explorer Pack',
    resultCategory: 'tool',
    resultDescription: 'Permanently boosts Max Stamina +30 and Max Health +25.',
    resultIcon: '🎒',
    ingredients: [
      { itemId: 'hardwood_timber', name: 'Seasoned Island Timber', count: 2 },
      { itemId: 'medicinal_herb', name: 'Wild Medicinal Herbs', count: 2 },
    ],
    upgradeEffect: 'backpack_tier',
  },
  {
    id: 'craft_tonic',
    resultId: 'sanctuary_tonic',
    resultName: 'Sanctuary Vitality Elixir',
    resultCategory: 'consumable',
    resultDescription: 'Fully restores Health, Stamina, Hunger, and Hydration.',
    resultIcon: '🧪',
    ingredients: [
      { itemId: 'medicinal_herb', name: 'Wild Medicinal Herbs', count: 2 },
      { itemId: 'jungle_berries', name: 'Tropical Forest Berries', count: 2 },
      { itemId: 'fresh_water', name: 'Fresh Spring Water', count: 1 },
    ],
  },
  {
    id: 'craft_astrolabe_prism',
    resultId: 'astrolabe_prism',
    resultName: 'Celestial Astrolabe Prism',
    resultCategory: 'quest',
    resultDescription: 'Resonant quartz lens crafted from cave crystals to calibrate the Sunken Caldera Observatory.',
    resultIcon: '🔮',
    ingredients: [
      { itemId: 'cave_crystal', name: 'Luminous Quartz Shard', count: 1 },
      { itemId: 'hardwood_timber', name: 'Seasoned Island Timber', count: 1 },
    ],
  },
  {
    id: 'craft_signal_flares',
    resultId: 'maritime_flare_pack',
    resultName: 'Maritime Signal Flare Pack',
    resultCategory: 'tool',
    resultDescription: 'Waterproof flares for igniting offshore reef beacons and signaling rescue vessels.',
    resultIcon: '🚨',
    ingredients: [
      { itemId: 'hardwood_timber', name: 'Seasoned Island Timber', count: 1 },
      { itemId: 'medicinal_herb', name: 'Wild Medicinal Herbs', count: 1 },
    ],
  },
];

export function createInitialStats(): PlayerSurvivalStats {
  return {
    health: 100,
    maxHealth: 100,
    stamina: 100,
    maxStamina: 100,
    hunger: 92,
    hydration: 92,
    xp: 0,
    backpackLevel: 1,
    hasTorch: true,
    hasClimbingGear: false,
    hasAncientKey: false,
    hasResearchKeycard: false,
  };
}

export function createStarterInventory(): InventoryItem[] {
  return [
    {
      id: 'herbal_bandage',
      name: 'Herbal Field Bandage',
      category: 'consumable',
      quantity: 2,
      description: 'Restores +45 Health.',
      icon: '🩹',
    },
    {
      id: 'purified_water',
      name: 'Purified Canteen',
      category: 'consumable',
      quantity: 2,
      description: 'Restores +50 Hydration.',
      icon: '🥤',
    },
    {
      id: 'trail_ration',
      name: 'Tropical Trail Ration',
      category: 'consumable',
      quantity: 2,
      description: 'Restores +40 Hunger.',
      icon: '🍖',
    },
    {
      id: 'medicinal_herb',
      name: 'Wild Medicinal Herbs',
      category: 'resource',
      quantity: 2,
      description: 'Fragrant island foliage used to craft field bandages.',
      icon: '🌿',
    },
    {
      id: 'hardwood_timber',
      name: 'Seasoned Island Timber',
      category: 'resource',
      quantity: 2,
      description: 'Sturdy timber for torches, climbing gear, and equipment.',
      icon: '🪵',
    },
    {
      id: 'compass_tool',
      name: 'Expedition Field Compass',
      category: 'tool',
      quantity: 1,
      description: 'Guides navigation across the 12 island regions.',
      icon: '🧭',
    },
  ];
}

export class SurvivalSystem {
  public stats: PlayerSurvivalStats;
  public inventory: InventoryItem[];
  private bus: EventBus;
  private emitTimer = 0;

  constructor(bus: EventBus) {
    this.bus = bus;
    this.stats = createInitialStats();
    this.inventory = createStarterInventory();
  }

  reset(): void {
    this.stats = createInitialStats();
    this.inventory = createStarterInventory();
    this.bus.emit('stats:changed', undefined);
    this.bus.emit('inventory:changed', undefined);
  }

  loadState(stats: PlayerSurvivalStats, inventory: InventoryItem[]): void {
    this.stats = { ...createInitialStats(), ...stats };
    this.inventory = inventory.map((i) => ({ ...i }));
    this.bus.emit('stats:changed', undefined);
    this.bus.emit('inventory:changed', undefined);
  }

  addItem(item: Omit<InventoryItem, 'quantity'>, count = 1): void {
    const existing = this.inventory.find((i) => i.id === item.id);
    if (existing) {
      existing.quantity += count;
    } else {
      this.inventory.push({ ...item, quantity: count });
    }
    this.bus.emit('inventory:changed', undefined);
  }

  removeItem(itemId: string, count = 1): boolean {
    const existing = this.inventory.find((i) => i.id === itemId);
    if (!existing || existing.quantity < count) return false;
    existing.quantity -= count;
    if (existing.quantity <= 0) {
      this.inventory = this.inventory.filter((i) => i.id !== itemId);
    }
    this.bus.emit('inventory:changed', undefined);
    return true;
  }

  getItemCount(itemId: string): number {
    return this.inventory.find((i) => i.id === itemId)?.quantity ?? 0;
  }

  hasItem(itemId: string, count = 1): boolean {
    return this.getItemCount(itemId) >= count;
  }

  canCraft(recipeId: string): boolean {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    return recipe.ingredients.every((ing) => this.hasItem(ing.itemId, ing.count));
  }

  craft(recipeId: string): { ok: boolean; recipe?: CraftingRecipe } {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe || !this.canCraft(recipeId)) return { ok: false };

    for (const ing of recipe.ingredients) {
      this.removeItem(ing.itemId, ing.count);
    }

    this.addItem(
      {
        id: recipe.resultId,
        name: recipe.resultName,
        category: recipe.resultCategory,
        description: recipe.resultDescription,
        icon: recipe.resultIcon,
      },
      1
    );

    if (recipe.upgradeEffect === 'torch_light') {
      this.stats.hasTorch = true;
    } else if (recipe.upgradeEffect === 'climbing_gear') {
      this.stats.hasClimbingGear = true;
    } else if (recipe.upgradeEffect === 'backpack_tier') {
      this.stats.backpackLevel += 1;
      this.stats.maxStamina += 30;
      this.stats.maxHealth += 25;
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 25);
      this.stats.stamina = this.stats.maxStamina;
    }

    this.bus.emit('audio:sfx', { kind: 'craft' });
    this.bus.emit('stats:changed', undefined);
    this.bus.emit('toast:show', {
      title: 'Crafted Equipment',
      message: `${recipe.resultIcon} ${recipe.resultName} added to backpack.`,
      tone: 'success',
    });
    return { ok: true, recipe };
  }

  useConsumable(itemId: string): boolean {
    if (!this.hasItem(itemId)) return false;

    if (itemId === 'herbal_bandage') {
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 45);
    } else if (itemId === 'trail_ration') {
      this.stats.hunger = Math.min(100, this.stats.hunger + 40);
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + 15);
    } else if (itemId === 'purified_water') {
      this.stats.hydration = Math.min(100, this.stats.hydration + 50);
    } else if (itemId === 'sanctuary_tonic') {
      this.stats.health = this.stats.maxHealth;
      this.stats.stamina = this.stats.maxStamina;
      this.stats.hunger = 100;
      this.stats.hydration = 100;
    } else if (itemId === 'jungle_berries') {
      this.stats.hunger = Math.min(100, this.stats.hunger + 16);
      this.stats.hydration = Math.min(100, this.stats.hydration + 8);
    } else if (itemId === 'fresh_water') {
      this.stats.hydration = Math.min(100, this.stats.hydration + 25);
    } else {
      return false;
    }

    this.removeItem(itemId, 1);
    this.bus.emit('stats:changed', undefined);
    return true;
  }

  restAtCampfire(): void {
    this.stats.health = this.stats.maxHealth;
    this.stats.stamina = this.stats.maxStamina;
    this.stats.hunger = Math.min(100, Math.max(this.stats.hunger, 85));
    this.stats.hydration = Math.min(100, Math.max(this.stats.hydration, 85));
    this.bus.emit('stats:changed', undefined);
  }

  applyDamage(amount: number, sourceLabel?: string): boolean {
    if (amount <= 0) return false;
    this.stats.health = Math.max(0, this.stats.health - amount);
    this.bus.emit('audio:sfx', { kind: 'hurt' });
    this.bus.emit('stats:changed', undefined);
    if (sourceLabel) {
      this.bus.emit('toast:show', {
        title: 'Danger',
        message: `${sourceLabel} dealt ${Math.round(amount)} damage!`,
        tone: 'danger',
      });
    }
    return this.stats.health <= 0;
  }

  update(dt: number, isSprinting: boolean, isSwimming: boolean, isClimbing: boolean): void {
    // Gentle, enjoyable survival drain (never tedious)
    const exertion = isSprinting || isClimbing ? 1.8 : isSwimming ? 1.4 : 1.0;
    this.stats.hunger = Math.max(0, this.stats.hunger - dt * 0.11 * exertion);
    this.stats.hydration = Math.max(0, this.stats.hydration - dt * 0.15 * exertion);

    // Stamina drain & recovery
    const climbMod = this.stats.hasClimbingGear ? 0.55 : 1.0;
    if (isSprinting) {
      this.stats.stamina = Math.max(0, this.stats.stamina - dt * 15);
    } else if (isClimbing) {
      this.stats.stamina = Math.max(0, this.stats.stamina - dt * 12 * climbMod);
    } else if (isSwimming) {
      this.stats.stamina = Math.max(0, this.stats.stamina - dt * 5.5);
    } else {
      const regenScale = this.stats.hydration > 20 ? 1.0 : 0.45;
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + dt * 19 * regenScale);
    }

    // Mild health regen when well-fed & hydrated, or mild drain when starving
    if (this.stats.hunger > 45 && this.stats.hydration > 45 && this.stats.health < this.stats.maxHealth) {
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + dt * 1.4);
    } else if (this.stats.hunger <= 0 || this.stats.hydration <= 0) {
      this.stats.health = Math.max(5, this.stats.health - dt * 1.2);
    }

    this.emitTimer += dt;
    if (this.emitTimer >= 0.25) {
      this.emitTimer = 0;
      this.bus.emit('stats:changed', undefined);
    }
  }
}
