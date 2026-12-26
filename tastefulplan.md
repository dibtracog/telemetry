# Telemetry: build plan

Status: design only. No app code exists yet.

---

## 1. What it is

An app on your laptop that makes bold predictions about your life and dares you to beat them.

You tell it what you think is connected. It makes a call, reality answers, and it learns. The prediction is the reward. The data is what gets left behind.

### Emotional arc

- **First 3 seconds:** Feels like opening a pocket field ledger beside a calibrated bench instrument — one crisp wager on warm paper, one clear line to beat, zero dashboard clutter.
- **After 30 days:** Feels like a quiet, sharp rival you trust because it never flatters you, never hides its misses, and stays out of your way until you want to zoom in.

### Rules every decision follows

1. The prediction comes first on screen, never the data.
2. A daily visit takes about 10 seconds, completable entirely from the keyboard.
3. It works for any topic. Nothing in the code knows about sleep, exercise, or attendance, and built-in wording never assumes higher is better.
4. It always commits to a side, and always says how sure it is.
5. It only learns from recorded results, never from your opinion of yourself.
6. Nothing leaves the laptop. Nothing is fetched from the internet. There is no AI inside the app.

---

## 2. The words

| Term | Meaning | Example |
|---|---|---|
| **Theory** | A group of connected clues and targets | "What drives my evenings" |
| **Target** | What gets predicted | Minutes exercised tomorrow |
| **Clue** | Something known before the target happens | Tired tonight |
| **Link** | How much one clue shifts one target | Tired → −18 minutes |
| **Call** | The app's prediction | "Staying under 10 minutes tomorrow." |
| **Line** | The threshold to beat (`< line` vs `>= line`) | 10 minutes |
| **% sure** | How likely the app thinks its call is | 79% |
| **Called it / You beat me** | The settled verdict of a call | |
| **Track record** | How often calls are right, beside guessing your usual | 14 / 20 · usual 11 / 20 |
| **Shift** | A link or habit that has clearly changed | Tired used to move this −18 min, now −3 min |

**Limits per theory:** 3 targets and 5 clues. More links need more data, invite flukes, and crowd the theory map.

**Answer types** (for both targets and clues): `yes_no`, `pick_one` (2 to 6 options), or `number`.

**Pace of a theory**

- **Daily (`daily`):** answer today, get tomorrow's call.
- **Each time (`each_time`):** for episodic events like a class or a match. Answer the last one, get the next.
- **Quick (`quick`):** instant picks like left/right, one after another.

---

## 3. Taste & Design Spec: *Ledger & Dial*

This app's aesthetic bridges a **Signature Tension**: **Precision Measuring Instrument × Printed Wager Ledger**. The math underneath is sceptical and mechanical; the surface is warm, spare, and willing to stake a line on paper.

### Reference canon

| Reference | Domain | Borrow | Leave behind |
|---|---|---|---|
| **Dieter Rams / Braun instruments** (RT 20, ET 66) | Industrial design | Matte neutral fields, unambiguous functional hierarchy, a single signal vermilion accent reserved strictly for focal states | Physical skeuomorphic knobs, brushed-metal textures |
| **Edward Tufte & SBB Swiss timetables** | Information design | Maximum data-ink ratio, direct inline labeling (no detached legends), word-sized sparklines, strict tabular alignment | Dense academic footnotes, cramped wall-to-wall print grids |
| **Metaculus** | Forecasting UI | Honest calibration readouts, clear separation between stated probability and outcome | Multi-panel community threads, heavy analytical forms |
| **iA Writer & Linear** | Calm desktop software | Radical chrome subtraction, keyboard-first ergonomics, quiet tonal borders instead of shadows | Indigo/dark-mode-only SaaS branding, command-palette sprawl |

### Non-negotiable rules

1. **Do** put one focal call or input on an open canvas (`max-w-[540px]` on Today) — **never** build a multi-card dashboard, sidebar, or greeting header.
2. **Do** separate surfaces with `1px` tonal hairlines and subtle paper/charcoal steps — **never** use blurred drop shadows or nested cards inside cards.
3. **Do** set every number, percentage, delta, and ratio in `font-variant-numeric: tabular-nums` — **never** let shifting digits jitter across columns or verdicts.
4. **Do** reserve Signal Vermilion for the single focal threshold, primary commit action, `"You beat me"` verdict, or negative shift — **never** paint decorative icons, headings, or chrome in accent color (keep accent <= 10% of the screen).
5. **Do** label every chart, bar, and SVG link directly in place — **never** add a detached legend box, rainbow series palette, or decorative gridlines.
6. **Do** treat both daylight and late-night use (1 am–4 am entries) as first-class via matched warm-light and warm-dark palettes — **never** render flat `#FFFFFF` or pure `#000000` canvases.

### Tokens & sensory system

#### Palette (60 / 30 / 10 ratio, WCAG AA verified)

| Role | Share | Daylight (Default — Warm Rag Paper) | Late Night (`prefers-color-scheme: dark` — Warm Charcoal) |
|---|---|---|---|
| Canvas / Field | 60% | `#F6F4EF` | `#151412` |
| Elevated Ticket | — | `#FDFCF9` (`1px solid #E2DDD3`) | `#1D1B18` (`1px solid #2E2B26`) |
| Recessed Well (inputs & What-if preview) | — | `#EDE9E0` (`1px solid #D8D2C5`) | `#100F0D` (`1px solid #2A2723`) |
| Primary Ink (calls, numbers, `"Called it"` stamp) | 30% | `#191816` | `#EFECE6` |
| Secondary Ink (reasons, questions) | — | `#57534A` | `#A39D92` |
| Tertiary Meta (dates, key hints) | — | `#736E64` | `#8C867C` |
| Hairline / Unconfirmed Link (`no link yet`) | — | `#C9C2B6` (dashed) | `#3D3933` (dashed) |
| Signal Vermilion (active line, primary action, `"You beat me"`, negative link `−`) | 10% | `#B83B14` (text on fill: `#FDFCF9`) | `#E4643A` (text on fill: `#151412`) |
| Spruce Ink (positive link `+`) | — | `#235A46` | `#58A88A` |

#### Typography (100% local system stack — zero network requests)

| Role | Font stack (Windows 11 native + clean fallbacks) | Size / Leading | Tracking & Features |
|---|---|---|---|
| **Call & Verdict Display** | `Georgia, "Iowan Old Style", "Palatino Linotype", serif` | `28px–32px` / `1.2` | `-0.015em`; authoritative pronouncement |
| **Questions, Reasons & Body** | `"Segoe UI Variable Text", "Segoe UI", -apple-system, sans-serif` | `15px–16px` / `1.5` | `0`; max measure `58ch` |
| **Numbers, Readouts & Stamps** | `"Cascadia Mono", "Consolas", ui-monospace, monospace` | `13px–22px` / `1.2` | `tabular-nums`; uppercase micro-labels at `11px`, tracking `+0.08em` |

#### Geometry, rhythm & motion

- **Concentric radii:** Ticket surface `8px`, buttons/inputs `4px`, verdict stamps `2px`. Never `rounded-2xl` / pill-soup cards.
- **Spacing scale:** `4px` base grid (`8 / 16 / 24 / 32 / 48px`). At least 45% open canvas on a standard laptop viewport (`1280×800`+).
- **Motion:** `120ms–180ms` using `cubic-bezier(0.2, 0, 0, 1)`. Settle → Reveal transitions in place on the same ticket without scrolling or layout jump. Respect `prefers-reduced-motion: reduce` (instant swap).

### Anti-Taste Blacklist (explicit refusals)

- Never use pure `#FFFFFF` or `#000000`, purple/indigo/cyan "AI glow" gradients, glassmorphism blur, or drop-shadow cards.
- Never add streak flames, XP bars, badges, confetti, sound effects, motivational quotes, or `"Good morning!"` greetings.
- Never put icons-in-tinted-circles above headings, emoji in UI chrome, or multi-widget dashboard grids on the home screen.
- Never show a detached chart legend or use color without encoding a concrete direction (`+` vs `−` or human vs machine).

---

## 4. How it is used

### The 10-second daily visit

Every step happens inside a single centered ticket (`max-w-[540px]`) on the open canvas. A quiet single-line header above the ticket holds only the active theory name (click or press `M` to open the Theory Map), a muted theory switcher when multiple theories exist, and `+ New`.

1. **Settle.** Top rail of the ticket shows the locked call in muted tabular ink: `OPEN CALL · THU 25 DEC · UNDER 10 MIN · 79% SURE`. Below it sits one direct question (`"How many minutes did you exercise?"`) with an autofocused input. You type `30` and press `Enter`.
2. **Reveal.** The ticket settles in place (`140ms`, no page jump). The locked line (`< 10`) sits beside your actual (`30`) in tabular mono, a crisp rectangular stamp lands (`YOU BEAT ME` in Signal Vermilion outline, or `CALLED IT` in solid Carbon Ink), and one dry serif line states the outcome (`"You beat me. I was 79% sure you'd stay under 10."`). Press `Enter` or `Space` to move on.
3. **Clues.** Only the clues for that theory appear, one crisp row each (`"Tired tonight?"` → `[Y] Yes  [N] No`). Answering the last clue advances immediately (or `Enter` submits if leaving any clue blank).
4. **New call.** The fresh call lands in Georgia serif (`"Staying under 10 minutes tomorrow."`) with its `% sure` readout (`79% SURE`) anchored on the top-right corner of the ticket and the single strongest reason directly beneath (`"Being tired usually shifts this −18 minutes."`). Done.

### Keyboard ergonomics

| Context | Keys |
|---|---|
| `yes_no` | `Y` (yes), `N` (no) |
| `pick_one` | `1`–`6` |
| `number` | Direct typing (autofocused) + `Enter` |
| `quick` (Left/Right) | `←` / `→` (or `A` / `D`) — instant seal-then-flip cadence |
| Secondary actions | `S` skip open round · `Enter`/`Space` advance after reveal · `M` open Theory Map · `Esc` zoom out one level |

A single `11px` muted hint bar beneath the ticket shows only the active keys for the current step.

### Screens (one home, two zoom levels)

| Level | Layout & Contents | Actions |
|---|---|---|
| **1. Today (Home)** | Centered `540px` ticket on calm canvas: Settle → Reveal → Clues → New call. For `quick` theories, a sealed call chip (`CALL SEALED · 68% SURE`) flips immediately after each tap beside a live tabular running tally (`34 / 50 · usual 26 / 50`). | Answer, skip, switch theory, add theory |
| **2. Theory Map (`M`)** | Centered `760px` canvas. Hand-written two-rail SVG: **Clues** stacked on the left rail, **Targets** on the right rail. Confirmed links render as smooth cubic Beziers whose stroke width (`1.5px`–`6px`) encodes effect strength, colored Spruce (`+`) or Vermilion (`−`), with direct inline midpoint labels (`−18 min`). Unconfirmed links (`no link yet`) render as quiet `1px` dashed hairlines. | Click any clue value to flip it in place. Flipping switches the ticket canvas to the recessed well tint with a single top hairline bar: `WHAT-IF PREVIEW — NOTHING SAVED · [ESC] RESET`. Click any target or link to zoom in. |
| **3. Target or Link Detail** | Centered `640px` reading column with three tight blocks: (1) **Track Record Strip** (`App 14 / 20` vs `Usual 11 / 20`, plus explicit honest banner *"No edge over your usual yet."* whenever app <= usual, and a compact binned calibration strip once >= 20 calls exist); (2) **Method Votes** (three directly labeled horizontal proportion bars for `Usual`, `Patterns`, and `Links` showing vote probability and current weight); (3) **Outcome Ledger** (compact word-sized SVG dot/sparkline of actuals vs lines above a crisp tabular row list of past rounds). | Inline `[Edit]` on any past round to correct a wrong entry; archive theory |

### Starting out

A blank slate never appears. First launch opens straight into a ready-to-play `quick` Left/Right theory so the user can test whether the engine reads their patterns within 40 taps.

To add a real theory (`+ New`):

- **By hand:** name the target, confirm the answer type suggested from the phrasing (`"how many"` → `number`, `"did I"` → `yes_no`), record today's real result (so the first call is grounded in reality, not guesswork), and optionally add up to 5 clues.
- **With your AI:** click **Copy setup prompt** (Section 7), paste the JSON reply back into the single paste box, inspect the plain-language preview of targets, clues, and sample calls, and save.

### Awkward cases

| Case | What happens |
|---|---|
| You miss days | The open call waits. The ticket names its exact date (`THU 25 DEC`) and asks for that day. You can press `S` to skip it — no guilt, no broken streaks. |
| It is past midnight | The logical day ends at **4:00 am**, so a 1:15 am entry counts as the evening before. Dark mode matches the OS seamlessly. |
| You leave a clue blank | Stored as unknown; it has zero effect on that round's call. |
| You enter `300` instead of `30` | Inline sanity prompt on the ticket (`"300 minutes — really? [Enter] Keep  [Esc] Fix"`) whenever a number sits far outside past results (e.g. > 3× IQR or > 4× median with >= 5 prior results). |
| You correct an old entry | The engine replays the full corrected history from scratch. Saved past calls are **never edited**, but their `Called it / You beat me` verdict is recomputed against the corrected result. |

### When a call is shown

Calls for `daily` and `each_time` theories are shown immediately so you can try to beat them. Calls for `quick` theories stay sealed until you enter your pick, because seeing `"Left"` beforehand would ruin the test.

---

## 5. The prediction engine

Plain TypeScript in `engine/`, completely independent of Next.js, React, and SQLite so it runs under Node's built-in test runner in milliseconds. It takes ordered history in and returns calls, link estimates, method votes, calibration stats, and shifts out.

### Three methods

1. **Your usual.** The empirical distribution of past results with exponential recency decay (half-life = 30 further results). Its center is the weighted median.
2. **Patterns.** A target modeled against its own recent sequence: what followed the last time the sequence looked like this. Checks up to the last 4 outcomes and backs off smoothly to shorter history (3 → 2 → 1) when examples are sparse. Ignores clues.
3. **Links.** A target modeled against its clues using Bayesian regression (linear for `number`, logistic for `yes_no` and `pick_one`). Starts with sceptical zero-centered priors (assuming every clue does nothing) and splits credit across overlapping/correlated clues. Daily theories automatically receive weekday as a free clue. For `number` targets, predictive spread comes from the model's own past residuals rather than assuming a tidy bell curve.

### The vote

Each method outputs a probability distribution over the next outcome. They combine via weighted average, where weights update continuously from recent proper-scoring accuracy (how close each method's stated probabilities were to reality). All three start equal, except `Links` carries weight `0` until at least one usable clue exists.

### Drawing the line (`number` targets)

1. Generate clean round candidate lines inside the empirical spread of past results.
2. Compute the combined probability for each side (`< line` and `>= line`).
3. Pick the most daring line whose likelier side lands in the **65%–80%** certainty band (`"daring"` = furthest from your weighted median).
4. If no round line reaches 65%, pick the round line closest to your usual and commit to the likelier side.

Boundary convention is strict and tie-free: `"under 10"` means `< 10`; `"10 or more"` means `>= 10`.

### Keeping `% sure` honest

- Stated probabilities are checked against the empirical hit rate and calibrated (pulled toward reality) when over- or under-confident.
- Capped at **60%** until a target has at least 5 recorded results.
- Never exceeds **95%**, regardless of streak or model confidence.
- The very first call is near a coin flip, and the ticket says so plainly.

### When a link is shown

Until the posterior is at least **90% sure** of a link's direction **and** there is enough variation to compare, the Theory Map draws a thin dashed hairline and labels it `"no link yet"`.

- **Enough variation:** at least 5 results for each answer of a `yes_no` or `pick_one` clue, or at least 10 results with differing values for a `number` clue.
- Link explanations always use `"usually"`, never causal verbs (`"causes"`, `"makes"`).

### Shifts

Compares the most recent 14 results against earlier history for both baseline level and link strength. Announces a shift only when the statistical separation crosses a strict threshold (verified by simulation: fewer than 1 false shift in 10 runs of 200 stationary days).

### Speed & state

History is small, so the engine replays the full history from scratch whenever an entry is added or edited instead of caching mutable model weights. Corrections stay exact, and saved state can never drift stale. Target: **1,000 results replay in < 50 ms**.

---

## 6. The language

Every call consists of a **claim** (Georgia serif) + a **% sure readout** (tabular mono) + one **reason** (Segoe UI secondary ink), selected by deterministic rules from engine outputs. `"tomorrow"` automatically becomes `"next time"` for `each_time` theories.

### Built-in default claims (topic-neutral)

Because the engine knows nothing about whether a higher number is good or bad (Rule 3), built-in templates stay dry, sharp, and strictly direction-honest without smuggling in value judgments:

| `% sure` | Number (`< line`) | Number (`>= line`) | `yes_no` (`yes`) | `pick_one` (`option`) |
|---|---|---|---|---|
| **50–60%** | `"Lean: under 10 minutes tomorrow."` | `"Lean: 10 minutes or more tomorrow."` | `"Lean: yes tomorrow."` | `"Lean: {option} tomorrow."` |
| **61–75%** | `"Staying under 10 minutes tomorrow."` | `"Hitting 10 minutes or more tomorrow."` | `"Calling yes tomorrow."` | `"Calling {option} tomorrow."` |
| **Over 75%** | `"Firm call: under 10 minutes tomorrow."` | `"Firm call: at least 10 minutes tomorrow."` | `"Counting on yes tomorrow."` | `"Locking in {option} tomorrow."` |

Each band has at least **3 built-in phrasings**, and the engine never repeats the exact same phrasing twice in a row.

### Custom sayings (from AI setup)

A theory imported via Section 7 can supply topic-aware `sayings` (where the user's AI *does* know that exercising more is good, e.g., `"You won't even reach 10 minutes of exercise tomorrow."`). When custom sayings are present:
- They replace the built-in claim sentence directly.
- Certainty still reads unmistakably through the top-right `% sure` readout (`56% SURE` vs `84% SURE`) and a quiet mono eyebrow tag (`HUNCH` for 50–60%, `CALL` for 61–75%, `FIRM CALL` for >75%).

### Reasons & honest state copy

The reason names whichever method and clue moved the call furthest from the baseline:

- **Link:** `"Being tired usually shifts this −18 minutes."`
- **Pattern:** `"After two lefts, you picked right 8 times in 10."`
- **Usual:** `"That is where you normally land."`
- **Too early (< 5 results):** `"Barely know you yet — calling it anyway."`
- **Reveal (app won):** `"Called it. I had you at 79%."`
- **Reveal (user won):** `"You beat me. I was 79% sure on the other side."`
- **No edge on Target detail:** `"No edge over your usual yet."`
- **Unconfirmed link:** `"No link yet — need more varied entries."`
- **Shift notice:** `"Shift noticed: being tired used to move this −18 minutes, now −3."`

---

## 7. The setup prompt

The user copies this prompt into any external AI. It asks for no past logs and no self-estimates.

```text
Help me set up a theory for a prediction app. The app predicts a target,
I record what really happened, and it learns which clues matter.

First ask what I want to predict or understand. Then ask at most 3 short
questions. Don't ask for names or sensitive details, and don't ask me to
estimate my own habits.

Then reply with only JSON, in exactly this shape:

{
  "version": 1,
  "theory": "What drives my evenings",
  "pace": "daily",
  "targets": [
    {
      "name": "Exercise",
      "question": "How many minutes did you exercise today?",
      "type": "number",
      "unit": "minutes",
      "options": [],
      "sayings": {
        "under": "You won't even reach {line} minutes of exercise tomorrow.",
        "over": "You'll hit {line} minutes of exercise tomorrow."
      }
    }
  ],
  "clues": [
    {
      "name": "Being tired",
      "question": "Are you tired tonight?",
      "type": "yes_no",
      "unit": "",
      "options": []
    }
  ]
}

Rules:
- "pace" is daily, each_time or quick.
- "type" is yes_no, pick_one or number.
- "options" has 2 to 6 entries for pick_one, and is empty otherwise.
- "unit" is only for number.
- "sayings" uses under and over with {line} for number, yes and no for
  yes_no, and pick with {option} for pick_one.
- Keep "sayings" bold, dry, and specific to the topic. Use "tomorrow" for
  daily pace and "next time" otherwise.
- At most 3 targets and 5 clues. Fewer is better.
- Every clue must be known before the target happens.
- Every question must take seconds to answer.
```

Before showing a preview, the app validates shape, version, limits, string lengths, and `{line}`/`{option}` placeholders. Everything is treated strictly as plain text and never executed. If validation fails, the app displays one concise paste-back repair message naming the exact broken field.

---

## 8. Tech, Architecture & Privacy

| Part | Choice | Why |
|---|---|---|
| App | Next.js, React, TypeScript | One project and one command for screens and local API |
| Styling | Tailwind CSS + local CSS custom properties (`tokens.css`), Windows 11 system fonts | Zero network requests, strict token adherence |
| Data | One SQLite file via Node's built-in `node:sqlite` | Zero database packages to install |
| Tests | Node's built-in test runner (`node --test`) | Zero test packages to install |
| Theory map & sparklines | Hand-written SVG | Direct-labeled, exact geometry, zero chart-library bloat |

Checked on this laptop on 26 December 2026: Node `24.22.3` runs TypeScript tests and reads/writes SQLite with nothing extra installed. Target versions: Next.js `16.5.3`, React `19.3.1`, Tailwind `4.3.5`, TypeScript `7.1.2` (compatibility verified in Step 2).

### Privacy & security

- Server binds strictly to `127.0.0.1` so no other device on the network can reach it.
- Next.js telemetry is explicitly disabled (`NEXT_TELEMETRY_DISABLED=1`).
- Zero external font, analytics, icon, or CDN requests (verifiable as 0 external requests in browser DevTools).
- `data/` and `.env*` are listed in `.gitignore`.
- The SQLite file is unencrypted on disk; anyone with access to the Windows user account can read it.

### Folders

```text
Telemetry/
  engine/        methods, vote, line, calibration, shifts, language (pure TS, no UI/DB)
  engine/tests/  unit tests and synthetic user simulations
  db/            schema, migrations, queries, daily backup helper
  app/           screens, hand-written SVG components, tokens.css
  data/          telemetry.db and daily backups (git-ignored)
```

### SQLite tables

| Table | Holds |
|---|---|
| `theories` | `id`, `name`, `pace`, `created_at`, `archived` |
| `targets` | `id`, `theory_id`, `name`, `question`, `type`, `unit`, `options_json`, `sayings_json` |
| `clues` | `id`, `theory_id`, `name`, `question`, `type`, `unit`, `options_json` |
| `rounds` | `id`, `theory_id`, `round_key` (logical date or turn), `status` (`open`, `settled`, `skipped`) |
| `clue_values` | `round_id`, `clue_id`, `value` |
| `results` | `round_id`, `target_id`, `value`, `entered_at`, `corrected_at` |
| `calls` | `id`, `round_id`, `target_id`, `side`, `line_or_option`, `prob`, `method_votes_json`, `sentence`, `created_at`, `engine_version` |

**Immutability rule:** A row in `calls` is written *before* the user can record the round's result and is never updated afterwards. Corrections update `results.value` and `results.corrected_at` only; verdict outcomes are derived from the immutable call vs. current result so the track record stays trustworthy.

---

## 9. Build steps

Each step ends with a concrete working milestone. Do not start the next step until every check in the current step passes.

### Step 1: The engine, tested on fake users

No screens. Build the three methods, weighted vote, line picker, honest calibration, language rules, and replay pipeline in `engine/`. Run deterministic simulations against synthetic users:

| Synthetic user | Pass criterion |
|---|---|
| Picks left/right at random | Accuracy near 50%; average `% sure` <= 55% |
| Follows a left/right pattern with occasional slips | Clearly beats guessing usual within 60 taps |
| Exercises 18 minutes less when tired | Detects link direction within 30 days in >= 9 of 10 runs |
| Has an unrelated noise clue | Reports `"no link yet"` in >= 9 of 10 runs |
| Is often tired on Fridays | Splits credit accurately between tiredness and weekday |
| Changes habits halfway through | Recovers predictive accuracy after the regime change |

**Additional checks:** Across calibration runs, calls labeled 70–80% sure come true 65–85% of the time; 1,000 past results replay in `< 50 ms`; default claim templates remain topic-neutral across all answer types.

**Gate:** If any check fails, fix or simplify the engine before touching Next.js.

### Step 2: Left/right playable + Taste foundation

Scaffold Next.js + Tailwind + `tokens.css` (Light Warm Rag Paper + Dark Warm Charcoal palettes, local typography stack, concentric radii) + SQLite schema + the Today screen with the built-in `quick` Left/Right theory.

**Checks:**
- Closing and reopening the app preserves all rounds and calls.
- Play 100 taps using only `←` / `→` keys; see sealed-then-flipped verdicts and running track record without layout jitter (`tabular-nums`).
- DevTools Network tab confirms **0 external requests**; server is unreachable from LAN (`127.0.0.1` only).
- Visual check against Section 3: zero Anti-Taste Blacklist items, readable contrast in both light and dark OS themes.

### Step 3: Real theories & the 10-second daily loop

Add manual theory creation (with smart type suggestion) and the complete Settle → Reveal → Clues → New call flow, including keyboard controls (`Y`/`N`, `1–6`, `Enter`, `S`), missed-day date headers, 4 am day boundary, blank clues, outlier sanity prompt (`"300 — really?"`), and inline historical corrections.

**Checks:**
- A daily visit with 1 target and 1 clue completes in ~10 seconds using keyboard only, with zero page scroll on a `1280×800` laptop screen.
- Reveal transitions in place in `< 200ms` with unmistakable `CALLED IT` vs `YOU BEAT ME` stamp contrast.
- Start your first real personal theory here.

### Step 4: Zooming in (Theory Map & Target/Link Detail)

Build the `M`-triggered two-rail SVG Theory Map (with direct inline labels, stroke-width link weights, dashed `"no link yet"` hairlines, and the recessed `WHAT-IF PREVIEW — NOTHING SAVED` mode) plus the Target/Link Detail reading column (Track Record strip with honest `"no edge"` state, aligned 3-method vote bars, outcome ledger + inline sparkline).

**Checks:**
- Every number, probability, and link delta on screen matches the engine's raw output exactly.
- Flipping clues on the Theory Map updates preview calls instantaneously without writing a single row to SQLite.
- Zero detached legends, zero rainbow series, zero dashboard widget bloat.

### Step 5: Setup with your AI

Add the one-click **Copy setup prompt** button, paste box, strict plain-text JSON validator, concise error repair message, and live preview of parsed targets, clues, and custom sayings before saving.

**Checks:**
- Works cleanly with JSON replies from two different external AIs.
- Malformed JSON, missing `{line}` placeholders, or > 5 clues return a single clear repair message to paste back.

### Step 6: Shifts, backups & one-click launch

Add shift detection notices, automatic daily SQLite backups in `data/backups/` (keeping the latest 7), and a one-click Windows launcher script (starting the local server on `127.0.0.1` and opening the browser).

**Checks:**
- Stationary synthetic users trigger a false shift in `< 1 of 10` runs over 200 days.
- Restoring a backup recovers full history and immutable calls cleanly.
- Final pass against Section 3 Verification Gate (both light and dark themes, keyboard flow, zero slop regressions).

---

## 10. Left out on purpose & What could go wrong

### Left out on purpose

AI inside the app, user accounts, cloud sync, mobile apps, push/email reminders, automatic laptop tracking, cross-theory correlation hunting, streak counters, gamified points/badges, and multi-widget analytics dashboards.

**One idea to revisit after Step 6:** Occasionally hold a `daily` call sealed until settlement (blind trials) to measure whether the app is truly accurate or mainly nudging your behavior.

### What could go wrong

| Risk | Mitigation |
|---|---|
| First week feels dull | Bold calls from day one, plus instant Left/Right mode proving the engine learns within 40 taps |
| You forget to open it | Accept missed days with zero guilt or streak penalties; revisit reminders only if forgetting actually happens |
| Seeing a call changes what you do | Part of the game; revisit blind trials after Step 6 if accuracy gets blurred |
| Fluke links erode trust | Sceptical zero-centered priors, 90% directional certainty + minimum variation gate, 3-target / 5-clue cap |
| Some targets are unpredictable | Say `"No edge over your usual yet."` plainly — an honest tie with baseline builds trust |
| Step 4 drifts into generic BI dashboard chrome | Enforce Section 3's single-column `640px` detail layout, direct labeling, and Anti-Taste Blacklist gate before merging Step 4 |

**It worked if**, 30 days after Step 3, you are still opening it most days and it has shown you one real pattern about yourself that you did not know.

---

## 11. Taste Audit of Original `PLAN.md` (Refine / Critique Log)

### Subtraction Pass (removed or blocked first)
1. **Blocked implicit dashboard & chrome bloat:** Explicitly cut multi-card home layouts, persistent sidebars, greetings, streak counters, detached chart legends, and multi-chart detail grids before implementation starts.
2. **Cut value-laden phrasing from generic engine defaults:** Removed *"You won't even reach {line}"* from built-in defaults (conflicted with Rule 3's topic-neutrality) and reserved topic-aware dares strictly for AI-authored `sayings`.
3. **Collapsed detail view clutter:** Consolidated past calls, track record, method votes, and shifts into one `640px` reading column (Track Record strip + 3 aligned bars + single ledger with inline sparkline).

### 7-Axis Taste Critique of Original `PLAN.md`
**Overall Taste Signal:** `3.1 / 5` — Unusually sharp product constraints and plain prose, undercut by an absent visual/sensory system, unchoreographed reveal ergonomics, and a subtle voice/rule contradiction.

| Axis | Score | Evidence in `PLAN.md` |
|---|:---:|---|
| 1. Point of View & Distinctiveness | 3.5 / 5 | Crisp product thesis & refusal list, but Section 7 (`"Tailwind, system fonts"`, `"simple shapes"`) had zero visual POV. |
| 2. Coherence & World-Building | 3 / 5 | Strong vocabulary (`Call`, `Line`, `Track record`), but Rule 3 conflicted with *"won't even reach"* defaults, and the clinical name *Telemetry* was visually unbridged with the wager voice. |
| 3. Hierarchy & Signal-to-Noise | 3.5 / 5 | Clean 3-level zoom structure, but zero focal-plane sizing, scale contrast, or detail-screen restraint. |
| 4. Proportion, Rhythm & Negative Space | 2 / 5 | No canvas ratios, spacing grid, type scale contrast, or transition cadence defined. |
| 5. Productive Tension & Memorable Detail | 3 / 5 | Conceptual rivalry was strong, but the reveal beat, sealed quick-call flip, and counterfactual preview had no tactile visual design. |
| 6. Craft & Micro-Details | 3 / 5 | Great operational edge cases (4 am cutoff, immutable calls), but missing keyboard ergonomics, `tabular-nums`, late-night dark theme, and custom-saying certainty pairing. |
| 7. Honesty to Medium & Function | 4 / 5 | Admirably local-first and honest (`127.0.0.1`, Node 24 SQLite), but a mouse-driven form flow weakens the 10-second laptop ritual. |

### AI-Slop & Generic-Default Scan
- **Copy/Writing Slop in `PLAN.md`:** None (clean, concrete prose).
- **Default-Template Risks Caught & Closed:** Pure `#FFF`/`#000` canvases, flat single-weight system sans, jittering non-tabular digits, shadowed rounded-xl cards, rainbow SVG charts, detached legends — all explicitly replaced by Section 3 tokens and blacklisted.

### Key Surgical Changes (`Before → After`)
1. **Styling Spec (Section 7 → Section 3):** Replaced `"Tailwind, system fonts"` with the **Ledger & Dial** system — warm rag paper (`#F6F4EF`) + matched 1 am charcoal (`#151412`), single Signal Vermilion accent (`#B83B14` / `#E4643A`), `1px` hairlines, concentric radii (`8/4/2px`), and an offline Windows 11 3-voice stack (`Georgia` serif calls × `Segoe UI Variable` utility × `Cascadia Mono` `tabular-nums`).
2. **Daily Visit & Reveal (Section 3 → Section 4):** Replaced generic card steps with a centered `540px` single-ticket choreography, full keyboard map (`Y/N`, `1–6`, `←/→`, `S`, `M`, `Esc`), in-place `140ms` stamp reveal (`CALLED IT` vs `YOU BEAT ME`), and explicit recessed `WHAT-IF PREVIEW — NOTHING SAVED` mode on the Theory Map.
3. **Topic-Neutral Voice & Custom Sayings Seam (Section 5 & 6 → Section 6 & 7):** Replaced value-laden generic defaults (*"won't even reach"*) with dry direction-honest tiers, and defined how AI-authored topic-aware `sayings` pair with certainty eyebrow tags (`HUNCH` / `CALL` / `FIRM CALL`) and `% sure`.
4. **Build Gates (Section 8 → Section 9):** Added verifiable taste, keyboard-speed, zero-external-request, contrast, and Anti-Taste checks to Steps 2, 3, 4, and 6 alongside all original engine simulation checks.
