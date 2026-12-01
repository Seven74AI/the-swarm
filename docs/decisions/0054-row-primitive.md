# 0054: One Row primitive stacks a row's controls under its info

Status: accepted (Story 12.2, 2026-12-01; decisions #113–#115; UX-DR54)

## Context

The mobile audit (`ux-audit-2026-12-01.md`) found WRKR's role names reading one letter per line at 200 % text (`G/A/T/H/E/R`). Each row laid out its info and controls side by side with its own flex rules. The info part could shrink to nothing (`min-width: 0`) beside a stepper that didn't shrink, so the names gave way. DESIGN.md has said since the start that below 28 columns "aligned tables become label-over-value stacks", but no row did it. The same pattern, re-implemented per row, sat in the room-job rows, Settings, the recruit rows, the outpost row and NEST's room-jobs line.

## Decision

- `ui/primitives/Row` renders a row (`div`, or `li` in a list) with two parts, `[data-row-info]` and `[data-row-controls]`, plus an optional full-width `after` part (a note, a nested automation row). Its `data-*` props go on the row element, which carries `[data-row]`.
- `Row.css` holds the rule once:
  - the row is a wrapping flex line;
  - the info part grows, but is never narrower than its longest word (`min-width: min-content`, and words wrap at spaces inside it);
  - the controls part takes its content's width, never wider than the row, so its own content wraps first;
  - when the two don't fit side by side, the controls wrap onto their own line, and on the narrow grid (`data-grid="narrow"`) they always take the full width.
- Rows style only their own look. A row that needs more says so in its own CSS: cards keep the action on its own line, and role rows give the stepper one shared column so the counts line up.
- The existing hooks stay: the row element keeps its classes and `data-*` attributes (`[data-role]`, `[data-setting]`, `[data-room-job-row]`, …).

## Consequences

- A row with controls uses `Row`, never its own flex rules. Story 12.3's reason line lives under a row's controls, so it needs this structure.
- The info part's words never break inside a word, whatever the global wrap rule. Story 12.3 replaces the global `overflow-wrap: anywhere` with `break-word`, and rows already behave that way.
- Stacking adds height. WRKR at 200 % text is longer (one role per screen at 320×568), but every name and count is readable and every control is in reach.
