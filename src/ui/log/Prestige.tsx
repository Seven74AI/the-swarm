import type { ReadonlySignal } from '@preact/signals-core';
import { REFUSAL_COPY, UI_REASONS, needsMore } from '../../data/content/refusals';
import type { ComponentChildren } from 'preact';
import { Abbr } from '../primitives/Deco';
import type { Actions } from '../../actions';
import { PRESTIGE_UPGRADES, type PrestigeUpgrade } from '../../data/prestigeTree';
import { HOUR_MS, PERCENT } from '../../data/constants';
import { progressionBalance } from '../../data/balance/progression';
import {
  selectCanPurchasePrestigeUpgrade,
  selectLegacyProductionBonusPercent,
  selectOfflineAwayLimitMs,
  selectOfflineEfficiency,
  selectPrestige,
  selectPrestigeAvailable,
  selectPrestigeRequirementCurrent,
  selectPrestigeRequirementMet,
  selectPrestigeTree,
  selectProjectedLegacyPoints,
  selectEntropyBonusAtMax,
  selectEntropyView,
  selectTranscendenceReward,
} from '../../state/selectors';
import { PRESTIGE_REQUIREMENTS, type PrestigeRequirement } from '../../state/queries';
import { colonyLine } from '../../data/content/colonyLines';
import { formatFull } from '../../utils/format';
import { BUILDING_CARDS } from '../build/buildCatalog';
import { RESOURCES } from '../shell/resourceCatalog';
import { HoldToConfirm, type ConfirmSettings } from '../primitives/HoldToConfirm';
import { Button } from '../primitives/Button';
import { Card } from '../primitives/Card';
import './log.css';

/*
 * LOG → LEGACY's prestige card and Legacy tree (Story 1.36; Preact views
 * replacing the legacy PrestigePanel and PrestigeTreePanel, same markup and
 * hooks). LegacySection hosts them (Story 1.26).
 *
 * Story 12.9 (one visual language): the shell's register. Interface copy in
 * capitals, the colony's lines and cost lines in sentence case, actions through
 * the `Button` primitive (PRESTIGE TREE, BUY), each upgrade a `Card`, and only
 * the `line` / `edge` tokens for rules (`log.css`).
 */

const PER_LP_PERCENT = Math.round(progressionBalance.productionPerLegacyPoint * PERCENT);
const PRESTIGE_TIP = `Legacy Prestige: Reset your colony to earn Legacy Points. Each Legacy Point ever earned gives +${PER_LP_PERCENT}% production, spent or not. Buildings, phases, and food produced determine your legacy.`;

function Stat({ label, value, class: className }: { label: string; value: ComponentChildren; class?: string }) {
  return (
    <div class={className ? `stat-row ${className}` : 'stat-row'}>
      <span class="stat-label">{label}</span>
      <span class="stat-value">{value}</span>
    </div>
  );
}

const percent = (efficiency: number): number => Math.round(efficiency * 100);

/** Hook: `#prestige-panel`; PRESTIGE is a HoldToConfirm (`.btn-prestige`, `data-action="prestige"`, Story 1.13). */
export function PrestigeCard({ actions, confirmSettings }: { actions: Actions; confirmSettings: ReadonlySignal<ConfirmSettings> }) {
  const { count, legacyPoints, lifetimeLpEarned } = selectPrestige.value;
  const bonusPercent = selectLegacyProductionBonusPercent.value;
  const efficiency = selectOfflineEfficiency.value;
  const available = selectPrestigeAvailable.value;
  const capHours = Math.floor(selectOfflineAwayLimitMs.value / HOUR_MS);
  return (
    <div id="prestige-panel" class="panel prestige-panel" data-panel="prestige_panel" data-tooltip={PRESTIGE_TIP}>
      <div>
        <div class="panel-title">LEGACY PRESTIGE</div>
        <Stat label="LEGACY POINTS" value={String(legacyPoints)} />
        <Stat label="PRESTIGE COUNT" value={String(count)} />
        <Button
          verb="PRESTIGE TREE"
          className="btn-tree"
          data-action="prestige-tree"
          onPress={() => document.getElementById('prestige-tree-panel')?.scrollIntoView?.({ block: 'start' })}
        />
        {lifetimeLpEarned > 0 && <Stat label="PRODUCTION BONUS" value={`+${bonusPercent}%`} />}
        <Stat label="OFFLINE EFFICIENCY" value={`${percent(efficiency)}%`} />
        <Stat label="OFFLINE CAP" value={`${capHours} H`} />
        <Stat class="projected" label="NEXT RESET" value={available ? `+${selectProjectedLegacyPoints.value} LEGACY POINTS` : '—'} />
        {selectTranscendenceReward.value.shown && (
          <Stat
            class="transcendences"
            label="TRANSCENDENCES"
            value={
              selectTranscendenceReward.value.next > selectTranscendenceReward.value.count
                ? `${selectTranscendenceReward.value.count} → ${selectTranscendenceReward.value.next} · LATER PRESTIGES +${selectTranscendenceReward.value.nextPercent}% LEGACY POINTS`
                : `${selectTranscendenceReward.value.count} · PRESTIGES +${selectTranscendenceReward.value.nowPercent}% LEGACY POINTS`
            }
          />
        )}
        {selectEntropyView.value.shown && (
          <Stat class="entropy-bonus" label="FULL ENTROPY" value={`+${selectEntropyBonusAtMax.value} LEGACY POINTS AT 100%`} />
        )}
      </div>
      <div class="prestige-confirm">
        <HoldToConfirm
          verb="PRESTIGE"
          onConfirm={() => actions.prestige()}
          settings={confirmSettings}
          disabled={available ? false : UI_REASONS.needsRequirements}
          class={available ? 'btn-prestige prestige-ready' : 'btn-prestige'}
          data-action="prestige"
        />
      </div>
      {!available && <PrestigeNeeds />}
    </div>
  );
}

/** The name a requirement goes by in its line: the building's card name, or the resource's. */
function requirementName(r: PrestigeRequirement): string {
  if (r.kind === 'building') return BUILDING_CARDS.find((b) => b.id === r.id)?.name ?? r.id;
  return RESOURCES.find((x) => x.id === r.id)?.name ?? r.id;
}

/** One unmet requirement, in the colony's voice; nothing once it is met. */
function RequirementLine({ requirement: r }: { requirement: PrestigeRequirement }) {
  const met = selectPrestigeRequirementMet(r.id).value;
  const current = selectPrestigeRequirementCurrent(r.id).value;
  if (met) return null;
  const line =
    r.kind === 'building'
      ? colonyLine('prestige_needs_building', { building: requirementName(r), level: current, target: r.target })
      : colonyLine('prestige_needs_produced', { resource: requirementName(r), current: formatFull(current), target: formatFull(r.target) });
  return (
    <li data-requirement={r.id} data-met="false">
      {line}
    </li>
  );
}

/**
 * What prestige still needs (Story 5.1, FR28): one line per unmet requirement,
 * in `PRESTIGE_REQUIREMENTS` order. Hooks: `[data-prestige-needs]`,
 * `[data-prestige-needs-lead]`, `li[data-requirement=<id>]`.
 */
function PrestigeNeeds() {
  return (
    <div class="prestige-needs" data-prestige-needs="">
      <p class="prestige-needs-lead" data-prestige-needs-lead="">
        {colonyLine('prestige_waits')}
      </p>
      <ul class="prestige-needs-list">
        {PRESTIGE_REQUIREMENTS.map((r) => (
          <RequirementLine key={r.id} requirement={r} />
        ))}
      </ul>
    </div>
  );
}

const TYPE_LABEL: Readonly<Record<PrestigeUpgrade['type'], string>> = {
  production: 'PRODUCTION',
  unlock: 'UNLOCK',
  offline: 'OFFLINE',
  limit: 'LIMIT',
};

/**
 * One upgrade as a `Card` (Story 12.9): its name and kind, its effect, its price
 * in legacy points (a sentence-case cost line), and BUY, or OWNED once bought.
 * Hooks kept: `.prestige-tree-card` (with its state class), `.prestige-tree-card-name`,
 * `.btn-tree-purchase`, `.prestige-tree-purchased-badge`.
 */
function UpgradeCard({ upgrade, actions }: { upgrade: PrestigeUpgrade; actions: Actions }) {
  const purchased = selectPrestigeTree.value.purchased.includes(upgrade.id);
  const points = selectPrestige.value.legacyPoints;
  const canPurchase = selectCanPurchasePrestigeUpgrade(upgrade.id).value;
  const short = !purchased && points < upgrade.cost;
  const state = purchased ? 'prestige-card-purchased' : short ? 'prestige-card-unaffordable' : 'prestige-card-available';
  const name = upgrade.name.toUpperCase();
  // Not short and not owned, yet not buyable: an unlock waits for the start of a run (`canPurchasePrestigeUpgrade`).
  const reason = canPurchase
    ? false
    : short
      ? needsMore([{ resource: 'legacy points', amount: upgrade.cost - points }])
      : upgrade.phaseRequired
        ? UI_REASONS.needsNewRun
        : REFUSAL_COPY.already_owned({});
  return (
    <div class={`prestige-tree-card ${state}`}>
      <Card
        id={upgrade.id}
        title={<span class="prestige-tree-card-name">{name}</span>}
        level={TYPE_LABEL[upgrade.type]}
        effect={upgrade.description.toUpperCase()}
        // LP is read in full (UX-DR42); since Story 6.9 the tree shows in Space, after the victory.
        cost={
          purchased ? undefined : (
            <span class="prestige-tree-card-cost">
              {upgrade.cost} <Abbr shown="LP" full="legacy points" />
            </span>
          )
        }
        affordable={purchased || canPurchase}
        action={
          purchased ? (
            <span class="prestige-tree-purchased-badge">OWNED</span>
          ) : (
            <Button verb="BUY" label={`Buy ${upgrade.name}`} className="btn-tree-purchase" disabled={reason} onPress={() => actions.buyPrestigeUpgrade(upgrade.id)} />
          )
        }
      />
    </div>
  );
}

/** Hook: `#prestige-tree-panel`, one `.prestige-tree-card` per upgrade. */
export function PrestigeTree({ actions }: { actions: Actions }) {
  const all = selectPrestigeTree.value.purchased.length >= PRESTIGE_UPGRADES.length;
  return (
    <div id="prestige-tree-panel" class="panel prestige-tree-panel" data-panel="prestige_tree_panel">
      <div class="panel-title">PRESTIGE TREE</div>
      <Stat class="prestige-tree-points" label="AVAILABLE POINTS" value={String(selectPrestige.value.legacyPoints)} />
      <div class="prestige-tree-grid">
        {PRESTIGE_UPGRADES.map((u) => (
          <UpgradeCard key={u.id} upgrade={u} actions={actions} />
        ))}
      </div>
      {all && <div class="prestige-tree-complete">ALL UPGRADES OWNED.</div>}
    </div>
  );
}
