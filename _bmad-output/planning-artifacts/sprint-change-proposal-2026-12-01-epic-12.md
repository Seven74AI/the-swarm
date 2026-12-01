# Sprint Change Proposal: Epic 12 (the game fits a phone, at any text size)

## 1. Issue summary

The owner (2026-12-01, decision #112) asks for a broad mobile UX pass. The UX spec (`ux-designs/ux-the-swarm-2026-11-20/`) was written before most of the game existed. Since then, 11 epics have added WRKR roles, room jobs, automation rows, forays, expeditions with survey depth, the map, the stars, Legacy, entropy and the endings. Each was checked at 360×640, one screen at a time, and nobody has looked at the whole game on a phone since.

The owner folded three open issues into the pass and asked for "a better way to inform the player, something that's clear but more OK on mobile", not a squeeze of today's wording:
- **#489:** a disabled WRKR `[−]`/`[+]` breaks its reason mid-word (`no digg|ers`). At 200 % text the stepper doesn't fit beside the role.
- **#491:** the brood label (`BROOD · 0 EGGS · 2 LARVAE` + `FEED · NEST FULL`) runs out of its chamber.
- **#493:** Phase 1's `KEEP [−] N [+] IN THE BROOD [AUTO]` row wraps onto three lines at 360 px.

The session audited every screen of every phase at 320, 360 and 412 px, at 100 % and 200 % text: 348 captures and 2,151 findings in 9 themes (`ux-audit-2026-12-01.md`).

**What holds:** nothing scrolls sideways, nothing runs past the viewport edge, and every control but one is at least 44 px.

**What doesn't:**
1. **Blocker: 200 % text.** WRKR role names read one letter per line. The chrome leaves 138 px for content at 320 px. Words and numbers break (`×MA|X`, `60.0|K`).
2. **Blocker: sheets and peeks hide their own actions.** The room choice shows 1 of its 4 picks and covers `> DIG`. The tile peek shows 3 of 12 actions, and the timed decision shows 0 of 2 choices at 200 %. The cause is `.sheet--peek { max-height: 160px }`.
3. **Major: disabled reasons** are squeezed into the disabled button itself and break mid-word at every width. The copy changes from screen to screen, and `NOT ENOUGH RESOURCES` doesn't say which resource.
4. **Major: all five automation rows** (not just #493's) wrap to about 148 px at every width.
5. **Major: scene labels overlap controls.** The brood label covers the queen's `LAY EGG` from Colony on, and the intruder sits on `WORKERS`.
6. **Minor, by eye:**
   - an empty 64 px primary band on LOG, MAP and STARS;
   - primaries that differ from tab to tab;
   - a 230 px goal meter in Expansion and Space;
   - a 4,000 px Space BUILD list;
   - two visual languages (the Legacy and Transcendence panels use mixed case and rounded buttons);
   - a native checkbox and a 7 px hold ring;
   - keyboard rows in Settings on a phone.

## 2. Impact analysis (change-navigation checklist)

- **Epics:** none reopened. Epic 12 is new and comes after Epic 11. It changes only UI, so no balance and no save field. A story that changes how a sheet opens keeps the actions' results and events.
- **GDD:** none. The pillars ("decisions, not chores"; one-handed play) are what the pass serves.
- **UX spec:** DESIGN.md and EXPERIENCE.md change where the design changes:
  - the 160 px peek cap;
  - where a disabled reason lives;
  - the automation row;
  - the scene labels;
  - the tab bar and primary zone at large text.

  Each story amends its own section in its PR, so the spec never runs ahead of the code. New UX-DR54–UX-DR59 go into `epics.md`.
- **Architecture:** no new primitive layer. The shared pieces already exist: `Button`, `Stepper`, `AutomationRow`, `Sheet`/`PeekSheet`, `NestScene`'s `ChamberText`, `reflow.css` and the shell bands. The pass changes them once, so every screen that uses them follows. A new label placer for the scene is a pure function, tested alone (ADR in Story 12.5).
- **Tests:** existing E2E specs keep their `data-*` hooks. Story 12.1 brings the audit into the repo, and Story 12.10 puts its invariants into CI.
- **Pacing:** none. No balance value changes, and the sim doesn't model the UI, so no `pnpm sim` gate moves and no story runs or reports `pnpm sim`.

## 3. Recommended approach: the roundtable

The session ran `bmad-party-mode` in session mode with the Game Designer, the Game Architect and the Game Developer, and gave them the audit. The exchange is recorded here as it ran, lightly trimmed. The session follows their joint recommendation (decision #112) without asking the owner.

> 🎲 **Samus Shepard:** I've been staring at `no digg|ers` for ten minutes. Four lines. In a twenty-three-pixel column. We wrote a reason so the player knows *why*, then crammed it into the one place it can't be read.
>
> 🕹️ **Link Freeman:** And the owner was clear: not shorter words. A better way to tell them.
>
> 🏛️ **Cloud Dragonborn:** Then stop asking the button to carry it. A disabled control has one job: look disabled. Dashed border, dim face. The *why* belongs to the row. One line under the row, full width, whole words: `+ needs a free worker`. One reason line per row, not one per button.
>
> 🎲 **Samus Shepard:** And a tap on a dead `[+]` should *answer*. Right now nothing happens. That's the moment the player wants the reason. Tap: the reason line flashes, the screen reader says it.
>
> 🕹️ **Link Freeman:** Two buttons, two reasons? `[−]` at none, `[+]` no free workers?
>
> 🏛️ **Cloud Dragonborn:** The row shows the reason of the control you're most likely to want: the `[+]`. The `[−]` reason (`at none`) is self-evident from a zero. A tap on either still says its own.
>
> 🎲 **Samus Shepard:** And the copy, while we're here. `NOT ENOUGH RESOURCES` is a crime. Which resource? Always say what's missing and how much: `needs 60 more food`. One style everywhere: sentence case, starts with *needs*, *no* or *at*.
>
> 🕹️ **Link Freeman:** Then the wrap rule. `overflow-wrap: anywhere` is why words break. Swap it for `break-word` and keep numbers and `×MAX` in nowrap spans. But be careful: today the stepper fits at 200 % *only* because words break. Fix the wrap and WRKR runs off screen. #489's sweep comment found 29 failures in `text-reflow.spec.ts` doing exactly that.
>
> 🏛️ **Cloud Dragonborn:** Which is why rows must stack first. The spec already says it: below 28 columns, aligned rows become label-over-value stacks. Nobody built it for WRKR, BUILD, the mutation rows or the recruit rows. Build it once, as a row primitive: info on top, controls on their own line under it, when the grid is narrow. *Then* the words never need to break.
>
> 🕹️ **Link Freeman:** Order matters, then. Stack first, wrap rule second. Otherwise we ship a regression in between.
>
> 🎲 **Samus Shepard:** Automation rows. #493. Five of them, all three lines tall. `KEEP` on the left like a lost child.
>
> 🕹️ **Link Freeman:** Options in the issue: compact row without the word, a shorter word, two fixed lines.
>
> 🎲 **Samus Shepard:** None of those. The owner asked for clear. What does the player actually *do* with an automation row? They set it once, maybe twice a phase, and then they *read* it. Make it read like a sentence: `AUTO · KEEP 20 IN THE BROOD ▸`. One line. Tap it, and a sheet opens with the big stepper, ×1 / ×10 / ×MAX, hold-to-repeat, and the ON/OFF.
>
> 🏛️ **Cloud Dragonborn:** A summary row and an editor sheet. I like that the row stops being a control panel. The status (`holding`, `working`, `blocked: no food`) stays on the row, dim, under the sentence, so warnings are still at a glance.
>
> 🕹️ **Link Freeman:** Thumb cost check: today, setting 20 is a tap on ×10 and two taps on `[+]`. With the sheet it's one tap to open, the same taps, and close. One extra tap for something you do twice a phase. And the AUTO toggle?
>
> 🎲 **Samus Shepard:** The toggle stays on the row. Turning automation on and off is the frequent move. `[AUTO]` at the row's right, the sentence on the left, tap the sentence to edit.
>
> 🏛️ **Cloud Dragonborn:** Agreed. And the E2E hooks: `data-automation-target`, `toggle-automation`. The stepper moves into the sheet but keeps its hooks.
>
> 🎲 **Samus Shepard:** Scene labels. #491. The brood label sits on the queen's `LAY EGG`. In *every* phase from Colony on.
>
> 🏛️ **Cloud Dragonborn:** Because each label is placed at its anchor and shifted by its own size, and nobody checks for collisions. The scene needs a placer: a pure function that takes the chambers, the controls' boxes and each label's measured size, and returns positions inside the label's chamber, never over a control or another label. When a label can't fit, it falls back to its short form.
>
> 🎲 **Samus Shepard:** Which brings the short form. The scene isn't a spreadsheet. `BROOD 3·2` in the chamber, the full `3 EGGS · 2 LARVAE · FEED · NEST FULL` in the peek you get by tapping it. And FEED's blocked state? FEED already says why on its own button. The scene doesn't need to repeat it.
>
> 🕹️ **Link Freeman:** And at 200 % text? The scene is capped at 220 px, so labels pile up.
>
> 🏛️ **Cloud Dragonborn:** Below 28 columns the labels leave the scene for a text line under it (`BROOD 3·2 · WORKERS 100`). The scene stays a picture, and the numbers stay readable. "Ants, not stats", but the integer is always next to it.
>
> 🎲 **Samus Shepard:** Sheets. This is the one that actually *blocks play*. The room choice opens over DIG and shows one pick out of four.
>
> 🏛️ **Cloud Dragonborn:** The 160 px peek cap was written when a peek had two buttons. Now a tile peek has twelve. New rule: a peek sizes to its content up to half the screen. Its actions sit in a footer that's always in view, and the content scrolls above them. And a peek opens *above* the primary zone and the tab bar, never over them. "A peek never blocks play" becomes literal.
>
> 🕹️ **Link Freeman:** The room choice: four picks at one line each fit in a footer at 360. GALLERY, PANTRY, LARDER, PLAIN. The hint goes under the name, dim, wrapping at spaces.
>
> 🎲 **Samus Shepard:** And the timed decision. Twenty-five seconds and zero choices on screen at 200 %. That's a trap. Choices in the footer, always visible. The flavour text scrolls.
>
> 🕹️ **Link Freeman:** Now the chrome. At 320 / 200 % BUILD gets 138 px of content: the strip 200 px, a tab bar on two rows, a 145 px primary.
>
> 🏛️ **Cloud Dragonborn:** Three rules:
> 1. **The tab bar never wraps.** Below 28 columns each tab shows its glyph, and only the active tab adds its name, inverse.
> 2. **The primary zone is one line.** The verb is never cut, and the target ellipsizes, which the Button spec already allows. A tab with no primary (LOG, MAP, STARS) gives the band back to the content.
> 3. **The strip stays one row** of the three resources the phase needs, plus `+N ▸`, at every text size. The rest are one tap away in the resource sheet, as today.
>
> 🎲 **Samus Shepard:** And every primary looks the same on every tab: full width. Today WRKR's `> MOVE 1 TO DIG` is a little box pinned left. It looks like a different game.
>
> 🕹️ **Link Freeman:** Then the late-game screens. The goal meter is 230 px in Expansion and Space, Space BUILD is 4,000 px, the Transcendence panel is buried, and `> AUTO-DIG ON` reads like a status light.
>
> 🎲 **Samus Shepard:** Goal meter: one line of progress, the conditions folded behind a tap on it. Space BUILD: grouped by what it's for, each group a collapsible section that remembers its state. `> AUTO-DIG ON` becomes `> DIG` with `auto-dig on · tap to boost` as its hint. The verb stays a verb.
>
> 🏛️ **Cloud Dragonborn:** And one visual language. The Legacy tree, the Transcendence panel, the resource sheet rows: mixed case and rounded `Purchase` buttons. They predate the shell. They move to the terminal register, along with the native checkbox, the 7 px hold ring (it becomes a readable meter) and the `__` sparkline placeholders.
>
> 🕹️ **Link Freeman:** Last: how do we keep it fixed? The audit was a throwaway harness. Story one brings it into the repo, `pnpm ux:audit`, and prints the baseline. Every story re-runs it in its PR. The last story turns its checks into a CI spec.
>
> 🏛️ **Cloud Dragonborn:** Not all 348 captures in CI. The playwright job is already the long one.
>
> 🕹️ **Link Freeman:** Three setups that cover it: 320 at 200 % (the worst), 360 at 100 % (the design target), 412 at 100 %. Checks only, no screenshots. Every phase, every tab and every sheet a seed can open.
>
> 🎲 **Samus Shepard:** And the doc. Every story amends DESIGN.md or EXPERIENCE.md for what it changes, in the same PR. I'm not letting the spec rot again.

**Joint recommendation (all three agree).** The readiness check (§6) reordered it: sheets come before the automation sentence, because the rule sheet needs a peek that sizes to its content. The stories are numbered in the final build order.


1. **Measure (12.1).** Bring the audit into the repo as `pnpm ux:audit`: seeds per phase, the captures, the checks and a report with counts per theme. It is a tool, not a CI check yet. The PR records the baseline.
2. **Rows stack when they don't fit (12.2).** Build DESIGN.md's below-28-columns rule once, as a row layout (info over controls), and use it in the WRKR roles, BUILD cards, mutation rows, recruit rows and room-job rows. This must land before the wrap rule.
3. **Words and numbers never break; reasons leave the button (12.3, folds #489).**
   - The wrap rule: `break-word`, not `anywhere`, with numbers and multipliers kept whole.
   - A disabled control shows only its face.
   - The row's reason line under it says why, in whole words.
   - A tap on a disabled control says its reason (the line flashes, and the reason is announced).
   - One copy style that names what is missing and how much.
4. **Automation rules read as one line (12.5, folds #493).**
   - All five rows become `AUTO · KEEP 20 IN THE BROOD ▸` plus the `[AUTO]` toggle and a dim status line.
   - A tap on the sentence opens a rule sheet with the stepper, ×1/×10/×MAX and hold-to-repeat.
5. **Scene labels never cover a control (12.6, folds #491).**
   - A pure label placer, recorded as an ADR.
   - Short labels in the scene (`BROOD 3·2`), with the full state in the chamber's peek.
   - The intruder is placed by the same rule.
   - Below 28 columns, the labels move to a text line under the scene.
6. **Sheets show their actions (12.4).**
   - Peeks size to their content up to half the screen.
   - Actions sit in a footer that is always in view.
   - Peeks open above the primary zone and the tab bar, never over the item just tapped.
   - The timed decision's choices are always in view.
7. **The chrome fits any text size (12.7).**
   - The tab bar never wraps (glyph tabs below 28 columns, the active one named).
   - The primary zone is one line, full width on every tab, and gives its band back when a tab has none.
   - The strip stays one row.
8. **Late-game screens (12.8).**
   - The goal meter folds to one line.
   - Space BUILD is grouped into collapsible sections.
   - The Transcendence panel moves up and `ENTROPY` shows once.
   - `> AUTO-DIG ON` becomes `> DIG` with a hint.
   - A lone segment isn't drawn as a bar.
9. **One visual language (12.9).**
   - Legacy, the prestige tree, the Transcendence panel and the resource sheet move to the terminal register.
   - The checkbox becomes a toggle and the hold ring a readable meter.
   - Settings hides the keyboard rows without a keyboard.
   - The tile peek copy is fixed.
10. **The invariants guard CI (12.10).** The audit's checks run as a Playwright spec over every phase, tab and seedable sheet at 320 @200 %, 360 @100 % and 412 @100 %, and every check passes.

**Why this over the alternatives:**
- It moves the information to where a phone has room, instead of squeezing words: the owner's ask.
- It fixes each pattern once, in the shared primitive, so every screen follows (2,151 findings come from about a dozen causes).
- It keeps every `data-*` hook and every action's result and events, so no system or save changes.
- **Rejected:**
  - For #489, shorter reasons alone: they still fail at 200 %, and UX-DR15's exact `no free workers` stays as the reason line's copy.
  - For #493, a compact row without the word: Phase 1 has no brood line to name the brood.
  - For #493, two fixed lines: still a control panel, and still ×1/×10/×MAX inline.
  - For #491, letting the label hang below the chamber: it covers `LAY EGG` at large text.
  - A horizontally scrolling tab bar: it hides tabs.
  - The full 348-capture sweep in CI: too slow for the playwright job.

**Effort:** ten story PRs. **Risks:**
- **Moving a disabled reason out of the button changes many E2E assertions** that read `[data-cost]`. The reason keeps a hook (`[data-reason]`), and each story updates the specs it touches.
- **The rule sheet adds a tap to setting an automation target.** It is a rare move. The frequent one, AUTO on and off, stays on the row.
- **The label placer could hide a label at small sizes.** It falls back to the short form, then to the line under the scene. A label is never dropped (tested).

## 4. Detailed change proposals

**Stories (`epics.md`):** Epic 12, Stories 12.1–12.10, each with acceptance criteria written as invariants.

**New UX-DRs:**
- UX-DR54: rows stack.
- UX-DR55: the reason line.
- UX-DR56: the automation sentence and rule sheet.
- UX-DR57: scene label placement.
- UX-DR58: the peek footer and peek position.
- UX-DR59: the chrome at large text.

**The UX spec:** each story amends DESIGN.md / EXPERIENCE.md for what it changes, in the same PR.

**Decision log:**
- #112: the owner's delegation.
- #113: the design (this roundtable).
- #114: the story order and the CI budget for the invariant spec.
- #115: the readiness check's fixes.

## 5. Implementation handoff

The run-all-stories session files Stories 12.1–12.10 as issues labelled `ready-for-agent` (decision #112) once this plan merges, and builds them in order, one PR each, test-first, with `gds-code-review` before each PR. #489, #491 and #493 are closed with links to Stories 12.3, 12.6 and 12.5.

## 6. Readiness check (2026-12-01)

A fresh agent ran `gds-check-implementation-readiness` unattended on Epic 12, against the code at 28d1efc. Its verdict was **READY WITH FIXES**: 27 fixes, all rewording, none needing re-planning. All 27 were applied to `epics.md` before filing (decision #115).

**A. Order**
1. The automation rule sheet needs a peek that sizes to its content, so sheets move first. The stories were renumbered: 12.4 sheets, 12.5 automation, 12.6 scene labels.

**B. ACs that couldn't be met against the code**
2. `AUTO · KEEP 999 IN THE BROOD ▸ [AUTO]` is about 390 px, so the sentence drops `AUTO · `. It is one line at 360 and 412 px. At 320 px and at 200 % it wraps at spaces, with `[AUTO]` kept at the row's end.
3. From Colony on there is no brood peek: the brood label *is* the FEED button (`NestSceneArea.tsx`). The short forms are `FEED 3·2` and `BROOD 3·2`, FEED's reason moves to the brood line's reason line, and the accessible names stay.
4. Rooms are unlabelled (`nestLayout.ts`), and the dig face is a drawing, not a control. The placer places the chamber labels, the queen's control and the intruder.
5. A 44 px chamber button can exceed a small chamber. So the label's *plate* sits inside its chamber, and its hit area may extend past it without overlapping another control. Below 28 columns, the chamber buttons themselves move to the line under the scene.
6. Four picks with their hints can't fit a 50dvh footer at 320 px. The picks become name-only, two to a row, and the hints go in the content and the accessible descriptions.
7. The footer is now defined: it is `[data-sheet-actions]` (the sheet's own choices and `[CLOSE]`), at most a third of the viewport. Per-item actions scroll above it.
8. The room jobs sheet is a peek, and the victory choice is the endings' sheet. The sheet lists are corrected.
9. Tabs had no glyphs. `TabDef` gains one, and the active tab shows its 4-letter form (`BLDG`, `FRNT`).
10. Story 12.7's ellipsis contradicted Story 12.8 and `text-reflow.spec.ts`. The primary now shows the item's short name (at most 16 characters), never cut inside a word.
11. The strip includes the top bar, and the condensed goal line is a band too. Both are now specified.

**C. Earlier ACs changed without saying so (now named)**
12. Story 1.11: a reason leaves the button only inside a row. Everywhere else, `[data-cost]` stays.
13. One refusal copy table in `src/data/content/refusals.ts`, mapping every `RefusalReason` and the UI-only reasons. EXPERIENCE.md's State Patterns table is amended.
14. Story 9.7's one-line brood control and #493's triage note to keep the compact row as it is.
15. Peek focus: the rule sheet takes focus and returns it (an opt-in `PeekSheet` prop).
16. Story 9.5's `> AUTO-DIG ON`, and the goal meter's real states and hooks.
17. Collapsed groups and hidden key rows live in the settings store, not the save.

**D. Gaps and tooling**
18. The audit lives in `tests/audit/` with its own config (CI runs everything in `tests/e2e/`). Its output is git-ignored.
19. Vitest has no layout, so the checks are pure functions over boxes. One harness page proves the measuring.
20. The control-row and content-height checks get pass rules, and findings map to themes through a selector table.
21. A word longer than its line may break. The check doesn't count it, so Story 12.10 needs no allow-list.
22. Every `overflow-wrap: anywhere` is named. `.meter__cells` keeps `break-all`.
23. A new row primitive gets an ADR. The row list adds Settings, the outpost row and NEST's room-jobs line (`ROOMS` becomes a `Button`). The role bar never runs under a control.
24. Theme 6 and part of theme 1 had no story. The nest close-up's fix goes into Story 12.4, and Story 12.8 requires the top of the scene on the first screen at 100 % and 200 %. Theme 9 #12 is deferred.
25. The CI spec runs in a touch context, once (not in the `mobile` project), split per phase × setup, adding at most 4 minutes to the slower shard.
26. One shared list of the seedable sheets, with the excluded ones named.
27. §2 wrongly said CI runs `pnpm sim`. Corrected.

**Checks that passed:**
- Every file, component and hook the stories name exists, or is clearly new.
- No AC asserts a balance number.
- The CI plan keeps the job keys and `playwright-gate`.
- The three folded issues are covered: #489 by 12.2 and 12.3, #491 by 12.6, #493 by 12.5.

**Verdict after the fixes:** READY.
