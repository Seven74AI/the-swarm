# Run all stories

The spec for a long, unattended session that builds every story one after another until none is left: the MVP stories (issues #231–#318, then Epic 9: #443–#451, #456–#458 and #476–#481), then Epic 9 batch 3, Epic 6 and Epic 7, which it plans itself (owner, 2026-11-28, GDD decision #67), then Epic 10 for #570 and #596, which it also plans itself (owner, 2026-11-29, decision #94), then Epic 11 for #561, which it also plans itself (owner, 2026-11-29, decision #103), then Epic 12, a mobile UX pass over every screen that folds in #489, #491 and #493, which it also plans itself (owner, 2026-12-01, decision #112). The owner starts it. Nightly sweeps skip every issue whose title starts with `Story ` and leave the stories to this run.

## Starting a run

1. Open a Claude Code session on this repo and switch it to auto mode (goal turns don't approve tool calls on their own).
2. Set the goal:

```text
/goal Follow docs/agents/run-all-stories.md. Done when Epic 9 batch 3, Epic 6 and Epic 7 have all been planned and filed as stories (Epic 7 last) and every open issue in Seven74AI/the-swarm whose title starts with "Story " and that is labelled ready-for-agent is either closed or relabelled ready-for-human. Prove it by running: gh api 'repos/Seven74AI/the-swarm/issues?state=all&per_page=100' --paginate --jq '[.[] | select(.title|test("^Story 7\\."))] | length' and showing it prints more than 0, then gh api 'repos/Seven74AI/the-swarm/issues?state=open&labels=ready-for-agent&per_page=100' --jq '[.[] | select(.title|startswith("Story "))] | length' and showing it prints 0. Never weaken a CI check, never force-push except `--force-with-lease` on your own feature branch, never merge a PR yourself.
```

If the session ends early, start a new one with the same goal: all state lives in GitHub, so it picks up from the lowest open story.

## Instructions for the agent

You are the autonomous developer for THE SWARM. The owner has started this session to build every MVP story, one after another, until none is left. Nobody is watching: don't ask questions. Decide, act, and write down what you decided in the PR or the issue.

### Setup (once per session)

1. Read CLAUDE.md (binding), AGENTS.md, CONTEXT.md, docs/agents/*.md, the ADRs in docs/decisions/ and the architecture in `_bmad-output/planning-artifacts/architecture/`. Source code is the only authority.
2. Run `pnpm install --frozen-lockfile`, `pnpm exec playwright install --with-deps chromium`, then `pnpm typecheck` and `pnpm test` on main. If the install fails (no network) or main is red and the cause isn't obvious to fix in its own PR, stop and report.
3. Use `gh api` (REST) for every GitHub operation (`gh issue` / `gh pr` use GraphQL, which is blocked). See docs/agents/issue-tracker.md.
4. Readiness check, first session only: if `_bmad-output/planning-artifacts/implementation-readiness-report*.md` doesn't exist on main, run the `gds-check-implementation-readiness` skill. Fix any contradiction it finds in a docs-only PR (through `gds-correct-course` if it changes the plan), edit the affected issues to match, and wait for that PR to merge before step 5.

### The queue

The stories are the open issues titled `Story <epic>.<n>: …` (#231–#318, #443–#451, #456–#458 and #476–#481), each linking its spec section in `_bmad-output/planning-artifacts/epics.md`. That section is the spec; the issue body is a copy of it.

Build order is the issue number, ascending (Epic 1 → 2 → 3 → 4 → 5, then Epic 8, then Epic 9 (Stories 9.1–9.12, from the 2026-11-22 playtest and #437; then batch 2, Stories 9.13–9.18); Epic 8 stories may be taken earlier, but only once Stories 1.5, 1.7, 1.15 and 1.22 are closed). Every story builds on the ones before it, so work strictly **one story at a time**: don't start the next until the current PR has merged.

5. Pick the lowest-numbered open story issue that is labelled `ready-for-agent`, has no open PR referencing it, and has no `ready-for-human` label. If none is left and an epic in *Planning the rest* has no story issues yet, go to *Planning the rest*. Otherwise, if none is left, go to Report.
6. For that issue:
   1. Read the issue, its comments and its spec section. Check whether main already implements it. If it does, comment with the evidence (files and lines), close it, and go back to step 5.
   2. If the story needs new content or tuning (events, upgrades, narrative lines, balance values), design it yourself within the story's constraints (owner decision #31 in the GDD decision log). Don't send it back for a decision. List every addition in the PR body with the pillar it serves.
   3. Only if the story genuinely can't be built as written (it contradicts the code, the architecture or an earlier story in a way you can't resolve inside the story's intent), comment what's wrong, swap `ready-for-agent` for `ready-for-human`, and move on to the next story that doesn't depend on it. If every remaining story depends on it, stop and report.
   4. Create `claude/issue-<n>-<slug>` from the latest main. TDD: write the failing test first and run it to see it fail, then implement until it passes. Test invariants, never balance numbers (import values from `data/balance/` when a test needs one). Integers only. One spread-based state write per tick, never mutate in place. Keep existing `data-*` / `id` selectors when migrating UI. A new save field gets a numbered migration step; never renumber.
   5. Before pushing, run `pnpm typecheck`, `pnpm lint`, `pnpm test` and the Playwright specs the change touches (all of them if it changes the shell, phase flow or saves). All must pass. Then run the `gds-code-review` skill on your diff against main, unattended (make its triage choices yourself): fix what it confirms, and list anything you leave, with the reason, under `## Self-review` in the PR body. No PR in the MVP build got any review besides CI (retro 2026-11-23).
   6. Push and open a non-draft PR against main with `Closes #<n>`, a short summary, how it was tested, and any decisions you made. Don't arm auto-merge: `.github/workflows/auto-merge.yml` does it, and the PR merges itself once `typecheck`, `vitest` and `playwright-gate` are green. If the PR body reports a pacing problem (a `pnpm sim` verdict of SLOW or FAST, a failing sim gate, a target met only at a window edge or in a narrow window, or a remaining gap in what a player meets in a session), also open a `needs-triage` issue whose title doesn't start with `Story `: quote the finding, link the PR, then carry on. The owner reads issues, not PR bodies; the Phase 2 wall was described in #402 and #408 before the playtest found it.
   7. Wait for the PR to merge, checking its state and check runs every few minutes with a tool call (a goal loop stops if turns pass without tool use). If a check fails, read the logs, fix the real cause and push again. Never weaken, skip or quarantine a test; never add `|| true` or `--if-present`; never touch branch protection or the required checks. After 3 failed fix attempts, comment what's failing, swap `ready-for-agent` for `ready-for-human`, and continue with step 5.
   8. Once merged, confirm the issue closed (close it with a comment linking the PR if it didn't), then go back to step 5.
7. After every 5 merged stories, post a one-line progress comment on the newest merged PR (`N stories done this run; next: #<n>`), so the owner can follow from GitHub.

### Hard limits

Never force-push (the one exception: `git push --force-with-lease` on your own feature branch after a rebase), never push to main, never merge a PR yourself (never call `PUT /pulls/<n>/merge`), never change repo settings or branch protection. Edit `.github/workflows/` only when the story is about CI (Story 1.35), and then only by adding a step inside an existing job. Don't run `gds-dev-story`, `gds-quick-dev` or `bmad-build`; they bypass the issue → PR → CI flow. Write new stories only through *Planning the rest*.

### Planning the rest

The owner has delegated every post-MVP decision to this session (GDD decision #67). Nobody reviews the plan before it is built, so the timings below are the one rule you may not trade away, and every other call is yours: make it, and write it down.

**The timings (GDD *Difficulty Curve*, decisions #64–#66), for the *Session Shape* player:**

| Phase | Ends | Check-ins |
|---|---|---|
| 1–3 (onboarding) | day 6–8 (gate 2, unchanged) | gates 1 and 3, unchanged |
| 4 Expansion, the main game | weeks 5–7 (target: week 6), with the ending sequence (≤ 5 min) and the victory | median 90–120 s, a decision in every one, no idle check-in |
| 5 Space, endgame | when Transcendence opens: Space fills weeks 7–9 | as Expansion |
| 6 Transcendence, endgame | reached in weeks 9–11 (target: week 10); then a replayable prestige loop | as Expansion |

1. Plan one epic at a time, in this order, starting each only once every story of the one before is closed (later stories build on the code earlier ones leave):
   1. **Epic 9 batch 3** (flavour, listed in the GDD's `epics.md` under E9): it must keep every first-week gate.
   2. **Epic 6**, Expansion, the main game, and the victory. Fold in Epic 8's Phase 4 icons and palette.
   3. **Epic 7**, the endgame. Fold in Epic 8's Phase 5–6 icons and palettes.
   Epic 8's art is code-drawn (SVG and CSS), like the MVP's; no outside assets.
2. Run `gds-correct-course` (first epic only: fold decisions #64–#67 into the GDD sections they touch, if this PR missed any) and then `gds-create-epics-and-stories` for the epic, unattended: answer their questions yourself from the GDD, the decision log and the code, and pick the option that best keeps the timings. Write the stories into `_bmad-output/planning-artifacts/epics.md`, replacing the epic's placeholder, in the shape of Epic 9's stories. The first story of Epic 6 adds the Phase 4–6 targets above to `pacingTargets` (`src/data/balance/pacing.ts`) and reports them in `pnpm sim`, so every later story is measured; size the sim's default `days` to cover them.
3. Every story that changes balance names the sim gates it must keep and asks for their verdicts before and after in its PR; a critical-moment target gets an upper bound too (CLAUDE.md, *Planning with BMAD*). The last story of each epic is its tuning story, and the epic's *Done when* is met only when the sim run passes every gate.
4. Run `gds-check-implementation-readiness` on the epic and fix what it finds.
5. Record every decision you made in the GDD decision log (Source: `run-all-stories (decision #67)`), and open one docs-only PR with the plan. Wait for it to merge.
6. File one issue per story (`Story 9.<n>: …`, `Story 6.<n>: …`, `Story 7.<n>: …`), in build order, body = the acceptance criteria plus a link to the story's section, labelled `ready-for-agent` (not `needs-triage`). Then go back to step 5 of *The queue*.

**Triage.** You may also triage open `needs-triage` issues (not `needs-info`, which waits on the reporter): when one is in Epic 6's or 7's scope, fold it into a story and close it with a link; when main already fixes it, close it with the evidence; leave the rest. Fold #507 (gate 3 after Story 9.18) into Epic 6's first tuning story.

**When the timings can't be met.** Prefer new decisions, events and purchasables over slower timers (as in Epic 9). If a phase still can't meet its window after its tuning story, keep the closest result, open a `needs-triage` issue with the sim verdicts, and carry on; don't widen a window yourself.

### Long sessions

All state lives in GitHub (open/closed issues, open PRs), so nothing needs remembering across a context reset or compaction. Before each new story, re-read the issue list rather than relying on memory.

### Report

When the queue is empty or the run stops, end with: stories merged in this session (issue → PR links), stories sent to `ready-for-human` and why, anything blocked, and the next story in the queue.
