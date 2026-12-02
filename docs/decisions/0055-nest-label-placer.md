# 0055: A pure label placer puts the nest scene's labels inside their chambers

Status: accepted (Story 12.6, 2026-12-02; decision #112; UX-DR57)

## Context

The mobile audit (`ux-audit-2026-12-01.md`, theme 5) found the nest scene's chamber labels on top of its controls: the brood label over `LAY EGG` (`#click-egg`), the workers label over the intruder, a label over another label. Each label was anchored at a fixed point under its chamber and shifted by its own size, so a long label (`FEED THE BROOD · 3 EGGS · 2 LARVAE`, `FEED · NEST FULL`) spilled out of its chamber onto whatever sat there. #491 asked for the same fix from a player's side: they couldn't read the scene or tap LAY EGG.

## Decision

- `ui/scenes/labelPlacer.ts` is a pure function, `placeLabels({ labels, controls })`:
  - **In:** each label's chamber (an ellipse in the stage's px) and its plate's measured size in a long and a short form, plus the other controls' hit areas (the queen's `LAY EGG`, the intruder).
  - **Out:** one placement per label, never fewer. Each is either `long` or `short` with the plate's box and its hit area, or `line`.
- Its rules:
  - the visible plate (`.nest-chamber__plate`) lies inside its chamber;
  - the hit area, the plate grown to at least 44 × 44 px around it, may reach past the chamber, but never overlaps a control's hit area or a label placed before it;
  - positions are tried from the chamber's centre outwards: long form first, then short, then the text line under the scene.
- `NestScene` measures the stage, the controls and both forms of each plate after it draws, and positions the labels from the result. A label placed on the `line` renders as the same button in the line under the scene (`[data-scene-line]`). Below 28 columns (the `narrow` grid) every chamber button goes to that line, and the scene shows only the drawing.
- Rooms stay unlabelled.
- A hit area stays inside the stage: it shifts to stay in while still holding its plate, or the position is skipped.
- The placer reruns when what is drawn changes (counts, forms, the controls) and when the stage or a plate changes size (one ResizeObserver, and once the web font has loaded).

## Consequences

- **From Colony on, at phone widths, the brood label sits in the line under the scene.** LAY EGG is anchored on the queen, who sits in the brood chamber. At 320–412 px the chamber is about 117–141 × 57–69 px and LAY EGG 82 × 44 px over its middle, so no spot in the chamber holds the plate with a 44 px hit area clear of LAY EGG. The button, its name and its FEED tap are the same in the line, and DIG's hint reads `tap FEED` (no longer "tap the brood"). The workers label stays on the drawing until the nest is framed too small (Space and later).

- The placement rule lives in one tested place: a property test over random chamber, label and control sizes checks the invariants (never dropped, plate inside, hit areas clear).
- A label can change form or move to the line as the colony grows or the text size changes. Its button, its `data-chamber` hook and its accessible name stay the same wherever it is.
- The brood label shows a short form from Colony on (`FEED 3·2` / `BROOD 3·2`). FEED's reason moves to NEST's brood line as its reason line, so the scene never carries a sentence.
