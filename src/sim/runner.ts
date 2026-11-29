import type { GameState } from '../state/GameState';
import { EventBus } from '../engine/EventBus';
import { resume } from '../engine/resume';
import type { CatchUpDeps } from '../engine/catchUp';
import { createActions, type Actions } from '../actions';
import type { StateStore } from '../actions';
import { PhaseStateMachine } from '../phases/PhaseStateMachine';
import { ResourceSystem } from '../systems/ResourceSystem';
import { SoldierSystem } from '../systems/SoldierSystem';
import { BattleSystem } from '../systems/BattleSystem';
import { MapSystem } from '../systems/MapSystem';
import { TerritorySystem } from '../systems/TerritorySystem';
import { rngFromSeed, rngStream } from '../utils/rng';
import { spawnIntruder, startIntruderSession } from '../systems/Intruders';
import { MS_PER_SEC } from '../data/constants';
import { simBalance } from '../data/balance/sim';
import { defaultPolicy, type PlayerPolicy, type SimMove, type SimRhythm } from './policy';
import { rhythmBalance } from '../data/balance/rhythm';
import { Probes, type ProbeReport } from './probes';
import type { CheckIn, CheckInSchedule } from './schedule';

export interface SimOptions {
  /** The state the run starts from (`createInitialState()` or a phase's entry state). */
  readonly state: GameState;
  /** The run's seed: it replaces the state's seed and restarts its generator. */
  readonly seed: number;
  readonly schedule: CheckInSchedule;
  /** Defaults to `defaultPolicy`. */
  readonly policy?: PlayerPolicy;
  /** Checked after every move and every resume: the run ends as soon as it holds. */
  readonly stopWhen?: (state: GameState) => boolean;
  /** The DIG rhythm of presses whose move doesn't say (Story 9.20); off by default, so no gate depends on tapping. */
  readonly rhythm?: SimRhythm;
}

export interface SimResult {
  readonly state: GameState;
  readonly probes: ProbeReport;
  /** Real time simulated: every gap and every check-in played (up to the stop). */
  readonly elapsedMs: number;
  /** Time played (check-ins only). */
  readonly activeMs: number;
  /** Whether the run prestiged (the default policy never does). */
  readonly prestiged: boolean;
  /** Whether `stopWhen` ended the run before the schedule did. */
  readonly stopped: boolean;
}

/**
 * The headless simulated player (Story 3.7, AR15, architecture D12/N2). It
 * owns a `GameState` and plays the real game with no DOM:
 *
 * - time moves only through `resume(elapsedMs)` (D1/D2): each check-in's gap
 *   in one call (the offline path from 60 s on), and the check-in itself in
 *   `activeStepMs` calls, the gaps between the player's looks;
 * - moves go only through `actions/`, bound to real systems on its own bus
 *   and store, exactly as main binds them: nothing is mocked and nothing is
 *   skipped. Each look asks the policy for moves and applies them in order,
 *   then asks again while moves keep landing (at most `maxMovesPerTurn`);
 * - decision events never fire: resume runs the offline rules, which spawn
 *   none, and the runner never ticks the live decision clock.
 *
 * Its bus has no listeners but the caller's (`runner.bus`); nothing plays or
 * animates.
 */
export class SimRunner {
  readonly bus = new EventBus();
  private s: GameState;
  private readonly actions: Actions;
  private readonly catchUpDeps: CatchUpDeps;
  private readonly policy: PlayerPolicy;
  private readonly probes: Probes;
  private readonly startPrestiges: number;
  private clockMs = 0;
  private playedMs = 0;
  private halted = false;
  /** A measured check-in's unplayed time, added to the next gap (Story 9.1). */
  private carryMs = 0;

  constructor(private readonly options: SimOptions) {
    this.s = { ...options.state, seed: options.seed, rng: rngFromSeed(options.seed) };
    this.startPrestiges = this.s.prestige.count;
    this.policy = options.policy ?? defaultPolicy;
    this.probes = new Probes(this.s);
    const store: StateStore = { get: () => this.s, set: (next) => (this.s = next) };
    const phases = new PhaseStateMachine();
    const resourceSystem = new ResourceSystem(this.bus);
    const soldierSystem = new SoldierSystem(this.bus);
    const territorySystem = new TerritorySystem();
    this.catchUpDeps = { resourceSystem, soldierSystem, mapSystem: new MapSystem(), territorySystem, latch: (s) => phases.latch(s) };
    this.actions = createActions({ bus: this.bus, resourceSystem, soldierSystem, battleSystem: new BattleSystem(this.bus), territorySystem, phases, store });
  }

  get state(): GameState {
    return this.s;
  }

  /** Whether `stopWhen` has held: once it has, check-ins do nothing. */
  get stopped(): boolean {
    return this.halted;
  }

  /** Play the whole schedule, or until `stopWhen` holds. */
  run(): SimResult {
    this.options.schedule.forEach((c, i) => {
      if (!this.halted) this.checkIn(c, i);
    });
    return this.result();
  }

  /**
   * The run so far. A caller driving `checkIn` itself (Story 3.8 checks
   * progress day by day) reads its result here; `run()` returns the same.
   */
  result(): SimResult {
    return {
      state: this.s,
      probes: this.probes.report(),
      elapsedMs: this.clockMs,
      activeMs: this.playedMs,
      prestiged: this.s.prestige.count > this.startPrestiges,
      stopped: this.halted,
    };
  }

  /**
   * One check-in: resume the gap, then play `activeMs`, looking every
   * `activeStepMs`. A measured check-in (`untilIdle`, Story 9.1) ends after
   * the first look that lands nothing; its unplayed time is added to the next
   * gap, so the next check-in still starts on plan.
   */
  checkIn(c: CheckIn, index: number): void {
    if (this.halted) return;
    const carried = this.carryMs;
    this.carryMs = 0;
    if (this.advance(c.awayMs + carried, false)) return;
    this.probes.beginCheckIn(index, this.s, this.clockMs);
    // Each check-in is a launch (Story 9.23): the intruder clock starts again.
    this.s = startIntruderSession(this.s);
    this.sessionMs = 0;
    this.forayIdAtStart = this.s.nextIds.foray;
    const step = simBalance.activeStepMs;
    let left = Math.floor(c.activeMs);
    if (this.look(step).stop) return;
    while (left > 0) {
      const ms = left < step ? left : step;
      left -= ms;
      if (this.advance(ms, true)) return;
      this.letIntruderIn(ms);
      const looked = this.look(ms);
      if (looked.stop) return;
      if (c.untilIdle && !looked.landed && !this.awaitingForay()) break;
    }
    this.carryMs = left;
    this.probes.endCheckIn();
  }

  /** The first foray id sent in the current check-in (Story 10.2). */
  private forayIdAtStart = 1;

  /**
   * Story 10.2 (decision #97): a foray sent this check-in is due back within
   * `simBalance.waitForReturnMs`, so the player watches it come home instead
   * of leaving. Nothing else is waited for.
   */
  private awaitingForay(): boolean {
    const out = this.s.forays.out;
    if (!out) return false;
    const n = Number(out.id.slice(out.id.lastIndexOf('_') + 1));
    return n >= this.forayIdAtStart && out.remainingMs <= simBalance.waitForReturnMs;
  }

  /** Foreground ms of the current check-in (its session clock, Story 9.23). */
  private sessionMs = 0;

  /** Intruders arrive only during play (Story 9.23), on the session clock, drawing from the run's stream. */
  private letIntruderIn(ms: number): void {
    this.sessionMs += ms;
    const rng = rngStream(this.s.rng);
    const next = spawnIntruder(this.s, { sessionMs: this.sessionMs, canSpawn: true, rand: () => rng.float(), events: this.bus });
    this.s = next === this.s ? next : { ...next, rng: rng.state };
  }

  /** Simulate `ms` through resume (the only way time moves). True when the run stops. */
  private advance(ms: number, playing: boolean): boolean {
    if (ms > 0) {
      this.s = resume(this.s, ms, this.catchUpDeps).state;
      this.clockMs += ms;
      if (playing) this.playedMs += ms;
    }
    return this.check();
  }

  /** One look: ask the policy, apply its moves, ask again while moves land. `landed`: a move or a tap went through. */
  private look(sinceLastMs: number): { readonly stop: boolean; readonly landed: boolean } {
    let taps = Math.floor((sinceLastMs * simBalance.tapsPerSec) / MS_PER_SEC);
    let budget = simBalance.maxMovesPerTurn;
    let any = false;
    while (budget > 0) {
      const moves = this.policy(this.s, { taps });
      taps = 0;
      let landed = false;
      for (const move of moves) {
        if (move.kind === 'layEgg') {
          any = this.tap(move.taps) > 0 || any;
        } else if (move.kind === 'dig') {
          any = this.dig(move.presses, move.rhythm ?? this.options.rhythm ?? 'off') > 0 || any;
        } else if (move.kind === 'feed') {
          any = this.feed(move.taps) > 0 || any;
        } else {
          if (budget <= 0) break;
          budget -= 1;
          const stoneBefore = this.s.resources.stone;
          const ok = this.apply(move).ok;
          this.probes.move(moveName(move), ok);
          if (ok) this.probes.spent(moveName(move), stoneBefore - this.s.resources.stone, this.clockMs);
          landed ||= ok;
        }
        if (this.check()) return { stop: true, landed: true };
      }
      any ||= landed;
      if (!landed) break;
    }
    return { stop: false, landed: any };
  }

  /** `count` LAY EGG presses; returns how many landed. */
  private tap(count: number): number {
    let landed = 0;
    const before = this.s.stats.totalEggsLaid;
    for (let i = 0; i < count; i++) if (this.actions.layEgg().ok) landed += 1;
    this.probes.taps(landed, this.s.stats.totalEggsLaid - before);
    return landed;
  }

  /** `count` DIG presses (Story 9.2); returns how many landed. */
  private dig(count: number, rhythm: SimRhythm): number {
    let landed = 0;
    const opts = { rhythmStep: rhythm === 'cap' ? rhythmBalance.maxSteps : 0 };
    for (let i = 0; i < count; i++) if (this.actions.dig(opts).ok) landed += 1;
    this.probes.digs(landed);
    return landed;
  }

  /** `count` FEED taps on the brood (Story 9.4); returns how many landed. */
  private feed(count: number): number {
    let landed = 0;
    for (let i = 0; i < count; i++) if (this.actions.feed().ok) landed += 1;
    this.probes.feeds(landed);
    return landed;
  }

  private apply(move: Exclude<SimMove, { kind: 'layEgg' | 'dig' | 'feed' }>): { readonly ok: boolean } {
    switch (move.kind) {
      case 'intent':
        return this.actions.perform(move.intent);
      case 'stepRole':
        return this.actions.stepRole(move.role, move.delta);
      case 'moveWorkers':
        return this.actions.moveWorkers(move.from, move.to, move.count);
      case 'trainSoldier':
        return this.actions.trainSoldier();
      case 'fight':
        return this.actions.fight(move.enemyType);
      case 'setAutomationTarget':
        return this.actions.setAutomationTarget(move.verb, move.target);
      case 'setAutomation':
        return this.actions.setAutomation(move.verb, move.on);
      case 'setRoomJob':
        return this.actions.setRoomJob(move.from, move.to);
      case 'claimTile':
        return this.actions.claimTile(move.x, move.y);
      case 'raidNest':
        return this.actions.raidNest({ x: move.x, y: move.y });
      case 'recruitScout':
        return this.actions.recruitScout();
      case 'startExpedition':
        return this.actions.startExpedition(move.scouts, move.warriors, { x: move.x, y: move.y });
      case 'postWorkers':
        return this.actions.postWorkers({ x: move.x, y: move.y }, move.delta);
      case 'sendSpaceForay':
        return this.actions.sendSpaceForay(move.planet, move.party);
      case 'sendForay':
        return this.actions.sendForay({ x: move.x, y: move.y }, move.party);
      case 'launchProbe':
        return this.actions.launchProbe(move.destination);
      case 'explore':
        return this.actions.explore(move.destination);
      case 'prestige':
        return this.actions.prestige();
      case 'buyPrestigeUpgrade':
        return this.actions.buyPrestigeUpgrade(move.id);
    }
  }

  /** Record a phase change; true (and the run stops) once `stopWhen` holds. */
  private check(): boolean {
    this.probes.observe(this.s, this.clockMs, this.playedMs);
    if (this.options.stopWhen?.(this.s)) {
      this.halted = true;
      this.probes.endCheckIn();
    }
    return this.halted;
  }
}

/** The action a move goes through, by name. */
function moveName(move: Exclude<SimMove, { kind: 'layEgg' | 'dig' | 'feed' }>): string {
  return move.kind === 'intent' ? move.intent.action : move.kind;
}

/** Run one simulated player over a schedule (Story 3.7). */
export function runSim(options: SimOptions): SimResult {
  return new SimRunner(options).run();
}
