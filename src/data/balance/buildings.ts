/**
 * Building balance (Story 3.2, FR6): base costs, the advanced-level surcharge
 * and the effects per level. Read by `systems/BuildingSystem.ts`; the cost
 * growth and soft cap are in `progression.ts`. Tests import these. Story 3.11
 * scaled the wood, stone and nectar prices with the slower role yields, and
 * the Warehouse's room so Colony's goal needs it and Combat's needs more.
 * Story 4.7 added the Fungus Garden and Tunnels, the Colony's nectar buildings.
 */
export const buildingBalance = {
  /** Base cost of each building; the cost to reach a level is `floor(base × growth^level)`. */
  baseCosts: {
    barracks: { food: 1000, wood: 500, stone: 0, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    walls: { food: 0, wood: 0, stone: 2000, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    warehouse: { food: 0, wood: 1500, stone: 1000, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    silk_weaving: { food: 0, wood: 400, stone: 0, nectar: 0, chitin: 0, silk: 4, venom: 0 },
    chitin_armory: { food: 0, wood: 0, stone: 400, nectar: 0, chitin: 4, silk: 0, venom: 0 },
    venom_lab: { food: 0, wood: 0, stone: 0, nectar: 400, chitin: 0, silk: 0, venom: 2 },
    // Story 4.7: the Colony's nectar buildings. Wood or stone against the Warehouse, nectar against each other.
    fungus_garden: { food: 0, wood: 800, stone: 0, nectar: 300, chitin: 0, silk: 0, venom: 0 },
    tunnels: { food: 0, wood: 0, stone: 1200, nectar: 300, chitin: 0, silk: 0, venom: 0 },
    /** Story 4.8: paid in stone, the Walls', the Warehouse's and the Chitin Armory's currency. */
    midden: { food: 0, wood: 0, stone: 1500, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    /** Story 9.24: one level, in wood and stone; it sets who starves first. */
    mess_hall: { food: 0, wood: 2500, stone: 2000, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    // Story 6.7: Expansion's buildings, in the stocks the outposts bring in (food, wood, stone), each a different pair.
    waystation: { food: 0, wood: 4000, stone: 2000, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    trail_network: { food: 3000, wood: 0, stone: 3000, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    watchtower: { food: 0, wood: 3000, stone: 4000, nectar: 0, chitin: 0, silk: 0, venom: 0 },
    granary: { food: 5000, wood: 2000, stone: 0, nectar: 0, chitin: 0, silk: 0, venom: 0 },
  },
  /** From this level on, barracks, walls and warehouse also cost combat resources. */
  advancedFromLevel: 5,
  /** Base of that combat-resource surcharge (grows like any cost). */
  advancedBaseCost: 1,
  /**
   * Barracks caps on scouts and warriors: `scouts` from the scout level, then
   * `warriors` from the warrior level (`recruitment.ts`, Lv.1 and Lv.2).
   */
  barracksCaps: {
    scouts: { scoutsCap: 2, warriorsCap: 0 },
    warriors: { scoutsCap: 3, warriorsCap: 2 },
  },
  /** Walls: defence share per level. */
  wallsDefensePerLevel: 0.05,
  /** Midden (Story 4.8): chitin each fallen soldier leaves, per level. */
  middenSalvagePerFallenPerLevel: 1,
  /** Warehouse: nest capacity per level. */
  warehouseNestCapacityPerLevel: 20,
  /** Fungus Garden (Story 4.7): extra share of a gatherer's food per level. */
  fungusGardenGatherFoodPerLevel: 0.25,
  /** Tunnels (Story 4.7): extra share of a digger's digging speed per level. */
  tunnelsDigSpeedPerLevel: 0.5,
  /** Waystation (Story 6.7): workers more each outpost holds, per level. */
  waystationOutpostCapPerLevel: 5,
  /** Trail Network (Story 6.7): share cut from every expedition's time, per level, up to the max. */
  trailTimeCutPerLevel: 0.1,
  trailTimeCutMax: 0.6,
  /** Watchtower (Story 6.7): share cut from expedition risk, and raid levels cut, per level. */
  watchtowerRiskCutPerLevel: 0.05,
  watchtowerRaidLevelCutPerLevel: 1,
  /** Granary (Story 6.7): food limit added per tile owned, per level. */
  granaryFoodPerTilePerLevel: 200,
} as const;
