import type { IntruderKind } from '../data/content/intruders';
import type { Find } from '../data/content/finds';
import type { GameState } from '../state/GameState';
import type { Phase } from '../phases/phases';
import type { BattleResult } from '../systems/BattleSystem';
import type { DecisionId, IgnorePolicy } from '../data/content/decisions';

/** Payload of an event that carries no data. */
export type NoPayload = Record<string, never>;

type WorkerRole = 'gather' | 'forage' | 'tend' | 'dig' | 'guard';
type Resources = GameState['resources'];

/**
 * Every event the game emits, with its payload type (AR18).
 *
 * There is deliberately no string index signature: emitting or subscribing to
 * a name that is not listed here, or passing the wrong payload, fails
 * `pnpm typecheck`. Names are `snake_case`, `noun_verb`, past tense for new
 * events. Events are notifications only; state is the authority.
 */
export interface SwarmEvents {
  // ── State and input ──
  /** Legacy `StateManager` notification (was `state:changed`). */
  state_changed: GameState;
  /** The queen laid an egg by tap/click (was `click:egg`). */
  egg_clicked: NoPayload;
  /** A DIG press landed (Story 9.8): the crunch and the dirt puff. */
  /** A DIG press landed; `rhythm` is the step it landed on (Story 9.20), absent or 0 off the beat. */
  dig_pressed: { readonly rhythm?: number };
  /** A room opened, by a press, the diggers or auto-dig (Story 9.8): the breakthrough. `roomsDug` after it. */
  /** A room opened; `byPress` when a DIG press opened it (Story 9.14: only those offer the job choice). */
  /** `finds`: what the rooms it opened turned up (Story 9.22). */
  room_opened: { roomsDug: number; byPress?: boolean; finds?: readonly Find[] };
  /** An intruder slipped into the nest (Story 9.23). */
  intruder_arrived: { kind: IntruderKind };
  /** It left; `taken` is all it took. */
  intruder_left: { kind: IntruderKind; taken: number };
  /** Story 11.5: a chase tap; `driven` when it drove the intruder out, with the food `reward` and what it had `taken`. */
  intruder_chased: { kind: IntruderKind; driven: boolean; reward: number; taken: number };

  // ── Resources (ResourceSystem) ──
  eggs_changed: { eggs: number };
  larvae_changed: { larvae: number };
  food_changed: { food: number };
  wood_changed: { wood: number };
  stone_changed: { stone: number };
  nectar_changed: { nectar: number };
  workers_changed: { workers: number };
  upgrade_purchased: { upgradeId: string; level: number };
  workers_assigned: { role: WorkerRole; assigned: GameState['workersAssigned'] };

  // ── Combat ──
  soldiers_changed: { soldiers: number };
  soldier_recruited: { type: 'soldier'; count: number };
  weapon_upgraded: { level: number };
  armor_upgraded: { level: number };
  enemy_scouted: { enemyType: string; enemyName: string };
  battle_engage: { enemyType: string };
  battle_completed: BattleResult;

  // ── Decisions ──
  /** A decision event opened (Story 1.28): `state.decision.open` holds it. */
  decision_spawned: { id: DecisionId };
  /** A decision event closed, by a choice or (`timedOut`) by its countdown, with `choice: 'ignore'`. */
  decision_resolved: { id: DecisionId; choice: string; timedOut: boolean; policy: IgnorePolicy };

  // ── Phases and narrative ──
  /** CONTINUE entered the next phase (Story 1.19; replaces `phase_changed`). */
  phase_committed: { from: Phase; to: Phase };
  narrative: { message: string };
  victory: NoPayload;
  panel_revealed: { panelId: string };

  // ── Offline ──
  offline_progress: {
    elapsedMs: number;
    offlineTicks: number;
    efficiency: number;
    resourcesBefore: Resources;
    resourcesAfter: Resources;
  };

  // ── Expansion and space ──
  expedition_launch: { scouts: number; warriors: number; destination: string; target?: number };
  /** Story 6.12: a tile was claimed (its cue). */
  tile_claimed: { x: number; y: number };
  /** Story 6.12: a raid on an enemy nest ended (its cue); `victory` took the nest. */
  nest_raided: { x: number; y: number; victory: boolean };
  /** Story 6.5: the outcome as it was rolled; `revealed` lists the map indices it revealed. */
  expedition_return: {
    destination: string;
    target?: number;
    revealed?: readonly number[];
    scoutsLost?: number;
    warriorsLost?: number;
    loot?: Readonly<Partial<Record<'food' | 'wood' | 'stone' | 'voidCrystals' | 'antimatter' | 'darkMatter', number>>>;
    result: 'success' | 'partial' | 'failure';
    food: number;
    stone: number;
    nectar: number;
    wood: number;
    scoutsReturned: number;
    warriorsReturned: number;
    tilesDiscovered: number;
    /** Story 11.3: a good trip that left its target hidden: its survey points after the trip, of the shown depth. */
    survey?: { points: number; of: number };
    /** Story 11.3: the terrain of the target this trip brought out of the fog (a `TileType` id). */
    found?: string;
  };
  /** Story 10.2: a foray sent from `target`. */
  foray_launch: { target: number; party: number; planet?: string };
  /** Story 10.2: a foray came home to `target`; `lost` of its `party` didn't. */
  foray_return: {
    target: number;
    /** The tile's name as the log says it (`MEADOW 5,4`), or the planet's for a foray to near space. */
    destination: string;
    /** Story 10.4: set for a foray to near space. */
    planet?: string;
    party: number;
    lost: number;
    result: 'success' | 'partial';
    loot: Readonly<Partial<Record<'food' | 'wood' | 'stone' | 'voidCrystals' | 'antimatter' | 'darkMatter', number>>>;
  };
  exploration_return: {
    destination: string;
    result: 'success' | 'partial' | 'failure';
    voidCrystals: number;
    antimatter: number;
    darkMatter: number;
    /** Food the exploration brought (Story 7.2). */
    food?: number;
  };
  probe_launch: { destination: string };
  /** An exploration was launched (Story 7.2, `actions.explore`). */
  exploration_launch: { destination: string };
  spaceship_build: { level: number };
  spaceship_upgrade: { level: number };
  /** The colony entered Transcendence (Story 7.11: its own cue, beside the phase cue). */
  transcended: NoPayload;
  /** Entropy crossed the warn mark (Story 7.11: 75 %, UX-DR45). */
  entropy_warn: { entropy: number };
  /** A probe came back (Story 7.2): its scouts are home and the planet is discovered. */
  probe_return: { destination: string; scouts: number };
  planet_clicked: {
    name: string;
    type: string;
    yields?: string;
    accessibility?: string;
    requirement?: string;
    discovered?: boolean;
  };

  // ── Buildings, mutations, research, automation ──
  building_complete: { building: string; level: number };
  mutation_purchased: { mutationId: string; name: string };
  research_complete: { research: string };
  auto_building_complete: { building: string; level: number };
  conversion_tick: { tick: number };

  // ── Prestige ──
  prestige_triggered: {
    fromCount: number;
    toCount: number;
    legacyPointsGained: number;
    totalLegacyPoints: number;
  };
  prestige_upgrade_purchased: { upgradeId: string; upgradeName: string };
}

/** Anything events can be raised on: the live `EventBus`, or a tick's `EventQueue`. */
export interface EventSink<T extends object = SwarmEvents> {
  emit<K extends keyof T & string>(event: K, payload: T[K]): void;
}

/**
 * Collects events raised during a tick so they can be delivered after the
 * tick's state write (AR18). Systems raise events on it exactly as on a bus;
 * nothing reaches a listener until `flushTo()`.
 *
 * Offline catch-up uses one as a collecting bus and `clear()`s it, so nothing
 * plays or animates for simulated ticks.
 */
export class EventQueue<T extends object = SwarmEvents> implements EventSink<T> {
  private pending: { event: keyof T & string; payload: unknown }[] = [];

  emit<K extends keyof T & string>(event: K, payload: T[K]): void {
    this.pending.push({ event, payload });
  }

  /** Number of events waiting to be flushed. */
  get size(): number {
    return this.pending.length;
  }

  /** Deliver every queued event to `bus`, in the order raised, then empty the queue. */
  flushTo(bus: EventSink<T>): void {
    const batch = this.pending;
    this.pending = [];
    for (const { event, payload } of batch) {
      bus.emit(event, payload as T[typeof event]);
    }
  }

  /** Drop queued events without delivering them. */
  clear(): void {
    this.pending = [];
  }
}
