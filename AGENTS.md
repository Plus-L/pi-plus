# AGENTS.md

Project conventions and guardrails for pi-plus — a desktop GUI for the pi
coding agent (Electron + React 18 + Vite, Tailwind v4, Motion). Read this
before editing. It is the reference for *how* this codebase stays correct and
fast; follow it over generic habits.

## Architecture (learn this before touching anything)

Three layers, three processes. Keep the boundaries clean — they are the
project's core invariant.

```
src/main/    Electron main process. Owns the pi engine lifecycle (start,
             prompt, sessions, models) and IPC handlers.
src/preload/ The ONLY bridge. contextBridge exposes `window.pi` (type PiDock).
src/renderer/ React UI. Talks to the engine exclusively through window.pi.
```

**IPC ground truth:** `src/preload/index.ts` defines the `window.pi` API. The
renderer must never import a pi package or reach into main directly. Adding a
capability = add an IPC channel in main + a method in preload + call it via
`window.pi` in the renderer. Keep that single file the contract.

**Bare-browser preview:** the renderer must render (mostly) without Electron.
Guard engine calls with `if (!window.pi)`. E.g. `startEngine` degrades to
idle; the UI still paints.

## Renderer performance — the #1 recurring failure mode

High-frequency UI (typing, scroll, pointer) must not drag the whole app
through a re-render. This was a real bug: the composer draft lived in App
global state, so every keystroke re-rendered the entire tree. The fix became
the house pattern:

**Isolate per-input draft state into the owning component, keyed by identity.**

- The composer draft is **local `useState`** in `Composer`, and App mounts it
  with `key={activeTab.id}` so each tab owns its own draft.
- Typing calls only the local `setDraft` → React re-renders just the Composer
  subtree, never the app shell.
- The draft is pushed **up to App once on blur** (for cross-tab persistence),
  and cleared locally on send / slash-commit / Esc.
- Do not store high-frequency values in App state and do not `useState` to
  track continuous values (mouse/scroll) — use Motion's `useMotionValue`.

Rules that follow:

- `onChange` of a text input should not call a parent `setState` per keystroke
  unless the parent truly needs that value every frame. Sync on blur / commit.
- `setTabs` / `setSessions` etc. in App are for discrete events (send, switch,
  engine events) — not per keystroke.
- Memoize heavy children (`React.memo`) only when their props are referentially
  stable; do not pass fresh inline callbacks to memoized children.

## Animation

- `motion` (`motion/react`), not CSS keyframes for component transitions.
- Animate only `transform` and `opacity`. Never layout props (`top/left/width/
  height`).
- **`backdrop-blur` is expensive** — it re-composites the region behind it on
  every repaint. Do not put it on anything that re-renders while typing or
  animates. If a surface's background is already ~95%+ opaque, drop the blur:
  it's invisible and costs frames.
- Always honor `prefers-reduced-motion`: `useReducedMotion()` and collapse
  motion to a fade/instant under `reduce`. The CSS `@media (prefers-reduced-
  motion: reduce)` override already exists; don't fight it.
- Prefer `transformOrigin` set to the direction of expansion (e.g. the popup
  grows upward → `0 100%`).

## Design system (locked tokens — do not improvise)

One neutral scale, ONE accent, documented radii. From `styles.css` `@theme`:

- Neutrals: `ink-950` (bg) → `ink-100` (headings). Cool, not warm.
- Single accent: `accent-300..700` (emerald). Use sparingly.
- Radius scale: **6px** controls · **8px** cards · **12px** overlays ·
  **20px** composer · pill only for tiny chips.
- Fonts: **Geist** (sans) + **Geist Mono** (mono). Self-hosted variable fonts.
- Borders: hairline `ink-700` / `ink-600`. No heavy shadows; tinted, diffuse
  drop shadows only.
- Keep ONE radius system and ONE accent everywhere. No mixed shapes, no second
  accent color.

## Slash commands

The "/" palette mirrors pi's `BUILTIN_SLASH_COMMANDS` in
`SlashCommandMenu.tsx`. Commands are either:

- **text** → insert `/{name}` into the composer and let pi interpret it, or
- **action** (`action` field) → perform a GUI action (open a dialog, new
  session, quit) instead of inserting text. Currently: `model`, `settings`,
  `new`, `quit`.

When adding pi commands, keep `BUILTIN_COMMANDS` in sync with pi's
`packages/coding-agent/src/core/slash-commands.ts`. Dynamic commands
(installed skills, prompt templates, extension commands) are NOT
hardcoded: they come from the engine's `get_commands` RPC
(`window.pi.getCommands()` -> `RpcClient.getCommands()`), which is the
same source pi's own TUI `/` palette uses. `SlashCommandMenu.filterCommands`
merges `BUILTIN_COMMANDS` with the engine list; engine command `name` is
already the invocation name (skills arrive as `skill:<name>`), so inserting
`/{name}` is correct for every source. The composer slash regex allows `:`
(`[\w:-]`) so `skill:` commands stay completable. Reload by calling
`refreshCommands()` (e.g. after `/reload`).

## Modals / overlays

- Every overlay must close on **click-outside** (backdrop `onClick`) and
  **Escape** (via the shared `useEscapeClose` hook), with `stopPropagation()`
  on the panel so inner clicks don't close it.
- Two modal patterns exist: full-screen overlay (Settings) and centered dialog
  (ModelPicker). Both use `fixed inset-0 z-50` + backdrop + `useEscapeClose`.

## State & data flow

- Local `useState` for isolated UI; lift state up only when genuinely shared.
- App owns session/transcript/model state; engine events (`window.pi.onEvent`)
  drive the active tab's transcript via `applyTranscriptEvent`.
- Derive panel data with `useMemo` keyed on the real dependency (`transcript.
  blocks`), not on the render.

## Verification (before claiming done)

- `npm run typecheck` — both `typecheck:node` and `typecheck:web` must pass.
- Use `lsp_diagnostics` on edited files to confirm zero findings.
- For non-trivial logic (a branch/parser/state flow), leave ONE runnable check
  (a `demo()`/script or a small `test_*.ts`) that fails if the logic breaks.
  No frameworks for trivial checks.
- Confirm no regression: the project treats "works" as "typechecks + the
  specific flow you changed is exercised".

## Working style

- Prefer the simplest correct change (standard library / existing patterns
  over new abstractions). One pattern per concern; no speculative layers.
- Root-cause over symptom: if a report names a symptom (e.g. "typing lags"),
  find the shared cause (global-state-per-keystroke, `backdrop-blur`) and fix
  it where all callers route through — not one spot.
- Delete over add. Update stale comments when the architecture changes (the
  "HomePage pre-fills input" comment was wrong and was removed).

## Performance — self-review before claiming done

High-frequency UI is the #1 recurring failure mode in this repo (see
"Renderer performance" above). It is a standing requirement, not a review
step: watch for it *while* coding, and self-review for it before declaring a
task complete. **Every task that touches rendering or data flow must end
with a self-audit for performance defects** — this is part of "done", not an
optional extra.

While writing:

- `onChange`/pointer handlers must not trigger parent-wide re-renders.
  Per-input draft state lives in the owning component; sync up only on
  blur/commit/send — never per keystroke.
- No `backdrop-blur` on anything that repaints while typing or animating.
- Memoize (`React.memo` / `useMemo`) any subtree that renders per-frame or
  per-keystroke; keep props referentially stable (no fresh inline callbacks
  into memoized children).
- Animate only `transform`/`opacity` (Motion), never layout props.

Self-review checklist before claiming done (run for every change that touches
rendering or data flow):

1. Does any keystroke / scroll / pointer move re-render more than the subtree
   it must touch? If yes, isolate the state.
2. Is any expensive work (syntax highlighting, diff computation, tree
   building) running on every render instead of memoized on its real
   dependency?
3. Is any per-frame value (mouse/scroll position, cursor) in React state
   instead of a Motion `useMotionValue`?
4. Any list rendered without stable keys, or a large list rebuilt each
   render?
5. Any `backdrop-blur` or heavy shadow on a hot surface?

If any answer is "yes", fix it where the shared cause lives (root cause, not
symptom) before marking the task complete. Performance defects are treated
like correctness defects: a task is not done with a known perf regression.

Self-audit checklist (run AFTER finishing, before claiming done):

1. New IPC / injected scripts: any listener or handler that runs per
   event/keystroke/pointer-move? Throttle (rAF / debounce) or gate it.
2. New parse/transform: is it memoized on its real dependency, or does it
   re-run on every render? (diff parsing, highlighting, tree building)
3. New large lists: stable keys, no per-render rebuild, no virtualization
   skipped when a list can realistically exceed a few thousand rows?
4. Any blocking work on the main process that should be async/time-boxed
   (git spawns, shell env probes)? Fail silently, never block the UI.
5. Did I add a dependency for something a few lines could do?

# 可参考项目

t3code - D:\WorkSpace\Project\AI\t3code
hermes - D:\WorkSpace\Project\python\hermes-agent
deepseek-harness - D:\WorkSpace\Project\AI\my\deepseek-harness
