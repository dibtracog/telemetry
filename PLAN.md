# Telemetry: final plan

Status: all seven steps are built and pass their checks. Open Telemetry from the desktop shortcut.

## 1. The idea

An app on your laptop that makes bold predictions about your life and dares you to beat them.

You tell it what you think is connected. It draws a line, reality answers, and it learns. The prediction is the reward. The data is what gets left behind.

**One set of answers, two uses**

| | What goes together | What you'll do next |
|---|---|---|
| Asks | "When attendance is low, do I fail?" | "Will I exercise tomorrow?" |
| Compares | Clues and results of the same entry or day | Your past, and clues from the day before |
| Gives you | An insight about what matters | A call to beat |

You enter things once and never choose between the two. A connection isn't proof of a cause, so the app says "usually means", never "because of".

**Rules every decision follows**

1. The prediction is the biggest thing on screen, without shouting. Data stays out of the way until you go looking.
2. A daily visit takes about 10 seconds for one target and two clues.
3. It works for any topic. Nothing in the code knows about sleep, exercise or attendance.
4. It always picks a side, and always says how sure it is.
5. It learns only from recorded results, never from your opinion of yourself.
6. It teases about the number, never about you as a person.
7. Nothing leaves the laptop. There is no AI inside the app.

## 2. The words

| Term | Meaning | Example |
|---|---|---|
| **Theory** | A group of connected clues and targets | "What drives my evenings" |
| **Target** | What gets predicted | Minutes exercised tomorrow |
| **Clue** | Something known before the target happens | Tired tonight |
| **Link** | How much one clue shifts one target | Tired → 18 fewer minutes |
| **Maybe** | A link that looks real but isn't proven yet | Coffee → maybe more study |
| **Call** | The app's prediction | "You won't even reach 10 minutes tomorrow." |
| **Line** | The number to beat | 10 minutes |
| **% sure** | How likely the app thinks its call is | 79% |
| **Win** | Which result is good, if any | Exercise: higher. Spending: lower |
| **Track record** | How often calls are right, next to guessing your usual | 38 of 50, usual gets 30 |
| **Shift** | A link or habit that has changed | Tired used to mean 18 fewer, now 3 |

**A call ends one of three ways**

- **Called it:** the call was right.
- **You beat me:** the call was wrong, and you landed on the winning side.
- **I was wrong:** the call was wrong any other way.

**Answer types**, for targets and clues: yes/no, pick one (2 to 6 options), or a number.

**Pace of a theory**

- **Daily:** answer today, get tomorrow's call.
- **Each time:** for things with their own clues, like an exam or a match. Give the clues, get the call, then say how it went. The very first entry is asked in one go, because there is nothing to call from yet.

**Limits:** 3 targets and 5 clues per theory. The app suggests starting with 1 target and 2 clues, because more links need more data and produce more flukes.

**Sharing:** a question used in two daily theories is asked once and counts in both. A target can also be a clue for another target, so today's exercise can help predict tomorrow's study. A result used as a clue always comes from the day or entry before.

## 3. Using it

### The daily visit

During the day, the bubble in the middle shows the call you are trying to beat. When your day is done, you press "Day done". After 4 am, the app asks for the day before by itself.

You answer first, and the reward comes last. One visit covers all your daily theories.

1. **Result.** Pull the white bubble to 30 minutes, or type it. The app's call is a dotted ring, and it cracks when you pull past it.
2. **Clues.** Swipe the card right for yes and it is stapled to the day. Swipe left for no and it lands in the bin. A "no" is kept as an answer too.
3. **The tree.** Today's leaves open, one for each answer.
4. **New call.** Black grows out of the trunk, and tomorrow's call is in the middle: "<10, 78%".

### Screens

White is outside, where theories grow. Black is inside one theory. With one theory the app opens inside it. With more, it opens on the forest.

| Screen | Shows | You can |
|---|---|---|
| **Forest** | One tree for each theory, as big as it is old | Open a theory, plant a new one, answer today |
| **Tree** | A branch for each clue, a leaf for each answer. Hollow leaves become solid once the link is proven | Drag through every day it has lived |
| **Inside** | The call, with the clues around it. Proven clues are joined to it | Pull a clue to ask "what if". Nothing is saved |
| **One link** | Every day as a dot, split by that clue, for the next day and the same day | Switch between the two |
| **Every day so far** | Each result against its call, the track record, and in words why the app thinks so | Step through past days and correct an answer |
| **Change a theory** | The same bubbles, now open for changes. The pencil leads here | Rename, add, remove, put back, pause or delete |
| **Your data** | Save and restore | Save everything or a table, and see what a file would change before it does |

- Removed clues and targets keep their answers and can be put back.
- **Deleting a theory** is the only thing that can't be undone in the app. It says how much goes, keeps any answers another theory uses, and makes a backup just before.

### Starting out

The first launch shows an empty ground and a seed. There are two ways to plant a theory:

- **By hand:** type what to predict in the white bubble, confirm the suggested way to answer ("how many" suggests a number, "did I" suggests yes/no), and say which way is better if you like. Clues go in the bubbles around it.
- **With your AI:** copy the prompt in section 7 and paste back the reply. It fills in the same bubbles, so you can check and change everything before planting.

### When a call is shown

A call is shown straight away, so you can try to beat it. While you set a number or pick an option, it stays visible as a dotted ring. On yes/no cards it is not shown.

### Awkward cases

| Case | What happens |
|---|---|
| You miss an evening | Until noon you can still answer for last night and get today's call |
| You miss several days | The open call waits with its date. You can fill in up to 7 days or skip them. Filled-in days help it learn but stay out of the track record, because no call was made |
| It is past midnight | The day ends at 4 am |
| You leave a clue blank | It counts as unknown and has no effect on the call |
| You enter 300 instead of 30 | It asks "300, really?" when a value is far outside your past results |
| You correct an old entry | The app relearns from the corrected history. The call never changes, but its result is rechecked |
| You change a theory | You can add, rename or remove clues and targets any time. Once there are answers, the unit, the answer type and the number of options are fixed, so a change there means adding a new one |

## 4. The look

**Pictures before words.** Bubbles, trees, cards and dots show what is going on. Words are for names, numbers and whatever you go looking for.

**White is outside, black is inside.** The forest, the trees and your data are white. Everything about one theory is black. Going in, the black grows out of the trunk.

**Hollow means not proven.** This holds everywhere: hollow leaves, hollow bubbles, outlined numbers. A dotted line means no link yet, a thin line means maybe, and a solid neck between two bubbles means a proven link.

**Size means amount.** A bubble grows with its number, and its area follows the amount.

**One colour for each clue**, the same on its leaves, bubble, card and dots. The target is white inside and black outside.

| Clue | Colour |
|---|---|
| 1st | `#FF4B33` red |
| 2nd | `#3F9DFF` blue |
| 3rd | `#22B56B` green |
| 4th | `#FFC62E` yellow |
| 5th | `#FF8FD0` pink |

A clue keeps its colour when others are added or removed. Colour is never the only sign: every bubble and branch also has its name.

**Type:** Arial, large. Nothing is ever smaller than 18 pixels, and the main number is at least 100.

**Layout:** each screen is one drawing that fills the window, checked at 1024×640, 1440×900, 1536×730 and 1920×1080. It is made for a laptop, not a phone. Windows' light or dark setting changes nothing.

**Motion** shows what happened and never makes you wait: any key or click skips to the end. If Windows is set to reduce motion, everything jumps straight to where it ends.

**Mouse and keys**

| Do this | With a mouse or trackpad | With keys |
|---|---|---|
| Set a number | Pull the bubble | Type it, or ↑ ↓ |
| Yes or no | Drag the card right or left | → or Y, ← or N |
| Pick one | Click | 1 to 6 |
| Confirm, or go on | The tick or arrow button | Enter |
| Skip | "Skip" | S |
| Back | The round arrow | Esc, or Backspace when nothing is typed |
| Between targets | Click it | ← → |
| Through time | Drag the handle | ← → |

Tab reaches everything else. Every drawing has a spoken name, and the full sentence of the call is there for screen readers.

**Never:** streaks, badges, points, confetti, greetings, motivational quotes, sidebars, grids of widgets, or separate chart legends.

The pictures and the full plan behind this are in `design/UI-PLAN.md`.

## 5. The prediction engine

Plain TypeScript, separate from the screens and the database. History goes in, calls come out.

### Three methods

1. **Your usual.** The spread of your real results, centred on the median.
2. **Patterns.** A target against its own past: what followed last time things looked like this. It looks back up to 4 results, and less when it has few examples. Missed days break the memory. It ignores clues.
3. **Links.** A target against its clues, using Bayesian regression. It splits credit between overlapping clues and starts out assuming every clue does nothing. Daily theories get the weekday as a free clue. Number clues are measured from their average, in usual distances, so marks out of 100 and hours of sleep are treated alike.

Recent results count more in all three: a result counts half as much after 60 further ones.

For numbers, Links uses its own past misses to judge its spread, since real life rarely follows a neat bell curve.

### The vote

Each method gives its own probability. They are averaged, and the ones that have been closest lately get more say. All start equal, except that Links has no say until there is a clue to use.

### Drawing the line

1. List round numbers within the normal spread of your results.
2. Work out how sure the app is about each side of each one.
3. Keep those where it is at least 65% sure.
4. Of those, pick the call **your usual would find least likely**. It goes against habit, for a reason. That is what makes it bold.
5. If none reaches 65%, use the line closest to your usual and take the likelier side.

"Won't reach 10" means below 10. "Will hit 10" means 10 or more. There are no ties.

If you almost always do something, a yes/no call about it will be right and dull, so the app suggests a number version instead.

### Keeping it honest

- **% sure** is corrected against the engine's own record, found by replaying your history in order. It starts cautious and must earn its confidence.
- It is limited to 60% until a target has 5 results, and never goes above 95%.
- **The track record** compares the app with "your usual", judged on the same line for the same day. It says "too early to tell" until there are at least 20 calls. After that it says "I can't read you yet" until the gap is bigger than luck would explain.
- If the app isn't better, it says so: "No edge over your usual yet."

### When a link is shown

| Stage | How sure of the direction | You see |
|---|---|---|
| **No link yet** | Anything less | A dotted line |
| **Maybe** | At least 95%, 3 results in a row | Direction only, no number |
| **Link** | At least 99%, 3 results in a row | Direction and size |

A clue also needs variety: 5 results for each answer of a yes/no or pick-one clue, or 10 results with differing values for a number clue.

**Slow drifts count for less.** Two things that both change slowly, such as weight and spending, look connected even when they aren't. So the app measures how much each one carries over from day to day, up to four weeks back, and shrinks the proof to match. A link also needs at least 10 results' worth of separate proof. Real links between drifting things therefore take longer to show.

For yes/no and pick-one targets, a link's size is a change in likelihood, such as "20 points less likely". For a number clue, that is the change when it is clearly above its average.

### Shifts

- **Habit:** your last 21 results against everything before, at 3.5 standard errors.
- **Link:** the link over your last 30 results against the link before, at 3.3 standard errors. Stricter still when a theory has several clues or options.

Both also need a bigger change when the results drift slowly by themselves.

These are strict on purpose. Expect to hear about a clear habit shift after about 15 days and a link shift after about 22. The calls start adapting sooner.

### Speed

A new answer is simply added on, which takes under a millisecond. The app relearns the whole history when it starts and after a correction, instead of saving what it learned, so nothing goes stale.

## 6. The language

Every message is a claim plus a reason, chosen by rules and filled in from the numbers.

**The claim** depends on how sure the app is, and whether it is betting against your win.

| How sure | Against your win | With your win | No win set |
|---|---|---|---|
| 50-60% | "My hunch: under 10 minutes tomorrow." | "My hunch: 10 minutes or more tomorrow." | "My hunch: under 10 tomorrow." |
| 61-75% | "You won't reach 10 minutes tomorrow." | "You'll hit 10 minutes tomorrow." | "Under 10 tomorrow." |
| Over 75% | "You won't even reach 10 minutes tomorrow." | "You'll hit 10 minutes tomorrow. I'd bet on it." | "Under 10 tomorrow. Count on it." |

When lower is the win, the same idea flips: "You'll go past 500 rupees tomorrow, easily."

**The reason** comes from whatever pushed the call the most:

- **Link:** "Being tired usually means 18 fewer minutes." Only a full link qualifies, never a Maybe, and only if it pushes the same way as the call.
- **Pattern:** "After rice, rice, it was pasta 8 times out of 10."
- **Usual:** "That's where you normally land."
- **Too early:** "I barely know you, but I'm calling it."
- If nothing clearly drove the call, it gives no reason rather than inventing one.

Links are always "usually", because they are patterns and not proof of a cause.

Each situation has at least three wordings, and the same one is never used twice in a row. "Tomorrow" becomes "this time" for theories that aren't daily. Sayings written by your AI replace the claim once the app is over 60% sure.

## 7. The setup prompt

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
      "question": "How many minutes did you exercise?",
      "type": "number",
      "unit": "minutes",
      "options": [],
      "win": "higher",
      "sayings": {
        "under": "You won't reach {line} minutes of exercise tomorrow.",
        "over": "You'll hit {line} minutes of exercise tomorrow."
      }
    }
  ],
  "clues": [
    {
      "name": "Being tired",
      "question": "Were you tired this evening?",
      "type": "yes_no",
      "unit": "",
      "options": []
    }
  ]
}

Rules:
- "pace" is daily, or each_time for things that happen now and then, such
  as an exam or a match.
- "type" is yes_no, pick_one or number. Prefer number over yes_no when
  both would work.
- "options" has 2 to 6 entries for pick_one, and is empty otherwise.
- "unit" is only for number.
- "win" is the result I would be happier with: higher or lower for number,
  yes or no for yes_no. Use none if neither is better, and for pick_one.
- "sayings" uses under and over with {line} for number, yes and no for
  yes_no, and pick with {option} for pick_one. Make them bold, but about
  the number and never about me as a person. Say "tomorrow" for a daily
  pace and "this time" otherwise.
- Names have at most 40 characters, and no two are the same.
- Aim for 1 target and 2 clues. Never more than 3 targets and 5 clues.
- For a daily pace, every clue is about the evening before the target. For
  each_time, every clue must be known before the result.
- Every question must take seconds to answer. Don't write "today" in a
  question, because the app shows the date.
```

The app checks the reply for shape, limits, lengths and placeholders before showing a preview. It treats everything as plain text and never runs it. If something is wrong, it gives you one short message to paste back to your AI.

## 8. Tech

| Part | Choice | Why |
|---|---|---|
| App | Next.js, React, TypeScript | One project and one command |
| Styling | Tailwind for the page itself | The rest is drawn |
| Data | One SQLite file, using Node's built-in support | No database library to install |
| Tests | Node's built-in test runner | No test library to install |
| Every screen | Hand-written SVG | Bubbles, trees and dots are simple shapes |

Node 24.22.3 on this laptop runs TypeScript tests and uses SQLite with nothing extra installed. Next.js 16.5.3, Tailwind 4.3.5 and TypeScript 7.1.2 work together (checked in step 2).

**Privacy**

- The app listens only on `127.0.0.1`, so other devices can't open it.
- It rejects requests that don't come from its own address, so a website open in your browser can't read or change your data.
- It makes no requests to the internet, and Next.js's own usage reporting is off.
- The `data` folder is kept out of git.
- The file is not encrypted. Anyone who can use your Windows account can read it.
- The project isn't inside OneDrive today. If you turn on OneDrive backup for Documents, move the `data` folder first.

**Folders**

```text
Telemetry/
  engine/        methods, vote, line, shifts, language
  engine/tests/  tests and fake users
  db/            tables, reading, writing, backups
  app/           screens
  app/tests/     tests for the drawing maths
  design/        pictures and plan of the screens
  scripts/       start, stop, restore, desktop shortcut
  data/          telemetry.db and backups (never in git)
```

**Tables**

| Table | Holds |
|---|---|
| `theories` | name, pace, created date, archived or not |
| `questions` | name, wording, type, unit, options, win, sayings |
| `theory_questions` | which questions a theory uses, each as a target or a clue, and when one was removed |
| `turns` | the day (shared by all daily theories) or the turn of one theory; open, settled or skipped |
| `answers` | question, turn, value, when entered, when corrected, filled in late or not |
| `calls` | theory, target, turn, the side, line or option, % sure, each method's vote, the sentence, when made, engine version |

A call is saved before you can answer it, and never edited afterwards. A single call can't be deleted either, only a whole theory with its entire record. That is what makes the track record trustworthy.

## 9. Build steps

Each step ends with something you can try. The next one doesn't start until its check passes.

### Step 1: The engine, tested on fake users

Start a local git repository with `data` ignored. Build the methods, vote, line, % sure and language, with no screens.

| Fake user | The engine must |
|---|---|
| Picks left/right at random | Get about 50% right, and claim 53% sure or less on average |
| Follows a left/right pattern, with slips | Beat guessing the usual by at least 5 points over 200 taps |
| Exercises 18 minutes less when tired | Show it as a link by day 50 in at least 9 of 10 runs |
| Has 4 clues that do nothing | Show each one as a link in fewer than 1 in 20 runs of 150 days |
| Is often tired on Fridays | Split the credit correctly between the two |
| Changes habits halfway | Recover its accuracy after the change |
| Has nothing to learn | Do no better than the usual, and say so |

Also: calls come true within 7 points of what they claim overall. Adding an answer and getting the next call takes under 5 ms, and relearning 1,000 results from scratch takes under 250 ms.

**If this fails, we fix or simplify the engine before building any screens.**

**Result: passed on 26 December 2026.** Run `npm test` to repeat it.

| Check | Result |
|---|---|
| Random left/right | 50% right, claimed 52% |
| Patterned left/right | 59-64% right, where the usual gets 46% |
| Tired link by day 50 | 96% of runs |
| Useless clues shown as links | 3% each |
| Often tired on Fridays | Tired -16 (truth -18), Friday -0.5 (truth 0) |
| Habits reversed halfway | 75% right before, 51% in the first 25 days after, 79% later |
| Nothing to learn | Same as the usual, and never claimed otherwise |
| Number calls | Claimed 73%, true 77%, usual 58% |
| Yes/no calls | Claimed 71%, true 76%, usual 51% |
| Pick-one calls | Claimed 56%, true 60%, usual 40% |
| Speed | 0.4 ms to add an answer, about 60-170 ms to relearn 1,000 |

Two weak spots to remember: right after a sudden change it stays overconfident for a few weeks, and on a true coin flip it still claims over 60% about 1 time in 10.

The speed limit was 50 ms for relearning. It was changed because the laptop's own speed varies about threefold, and relearning only happens at startup and after corrections.

### Step 2: Left/right, playable

*This was the test game. It proved the engine and was removed from the app in step 6. The 530 recorded picks are still in the database.*

The project, the database, the look from section 4, and the Today card with left/right.

**Check:** you play 100 taps using only the arrow keys. Closing the app keeps everything. It looks right in light and dark, and the browser shows no outside requests.

**Result: passed on 26 December 2026.** Played on a separate trial database (`data/trial`), so your own record starts empty.

| Check | Result |
|---|---|
| 100 taps with only the arrow keys | All saved, each call made before its answer |
| How it did on those scripted taps | Right 65 of 99, where the usual gets 44 |
| Closing and reopening | Same round, same record, same sealed call |
| Light and dark | Both look right |
| Outside requests | None |
| Requests from another website | Refused |
| Speed | About 20 ms from key press to answer |

The database itself refuses to change or delete a call.

**First real use, same day:** 55 of 115 right, no better than a coin flip. The engine had treated "after left, left" and "after right, right" as unrelated, so it learned one habit at half speed. It now also tracks repeating and switching (engine version 2).

| Player | Before | After | Best possible |
|---|---|---|---|
| Random | 50% | 50% | 50% |
| Switches 60% of the time | 52% | 54% | 60% |
| Switches 70% of the time | 64% | 67% | 70% |
| Avoids three in a row | 59% | 60% | 62% |
| The 115 real calls, replayed | 48% | 54% | Not known |

The last row is hindsight on few taps, so the difference could be luck.

**Second game, with version 2:** 92 of 200 right, so the gain on real taps did not hold up. The habit from the first game was mostly luck: switching after two or more the same was 33 of 54 there and 48 of 86 here. Of 36 simple predictors tried on the second game, the best got 56%, and on true coin flips the best of 36 typically gets 56% too. These taps can't be told apart from random, so left/right is not worth tuning further. The app claimed 51% on average, so it did not bluff.

**Real data with known links, same day:** engine version 2, unchanged, with pass marks written before the run. Prices are 250 trading days to 22 December 2026 (St. Louis Fed). Bike hires are Washington DC, 2011 and 2012 (UCI). Each call used that day's clue and past days only.

| Known clue, and what it predicts | App | Usual | Claimed | Link shown |
|---|---|---|---|---|
| Fear index, S&P 500 up or down | 82% | 48% | 77% | Day 29 |
| Oil, heating oil up or down | 71% | 50% | 69% | Day 24 |
| Temperature and rain, bike riders 2011 | 77% | 51% | 75% | Days 50 and 253 |
| Temperature and rain, bike riders 2012 | 77% | 47% | 74% | Days 14 and 305 |
| Oil, S&P 500 up or down | 57% | 48% | 59% | Day 92 |
| Yesterday's oil, S&P 500 up or down (should find nothing) | 47% | 48% | 52% | Never |

With shuffled clues, a false link appeared at some point for 9 of 120 clues, and 1 of 120 was still there at the end. On market data alone it was 7 of 40, which is too many.

### Step 3: Real theories

Adding a theory by hand, the full daily visit, the moving line, and every awkward case in section 3. Real data starts here, so this step also brings **one-click start** and **a daily backup** (last 7 kept).

**Check:** one target and two clues take about 10 seconds. A backup restores correctly. You start your first real theory.

**Result, 26 December 2026:** built. The first real theory is still to come.

- A visit with one target and two clues is about 8 key presses. The 10 seconds still need timing by a person.
- The desktop shortcut opens a running app at once, and starts a stopped one in about 3 seconds with no window.
- A backup is made on the first use of each day. Restoring one was tested on trial data. What it replaces is set aside, never deleted.
- Backups sit in `data/backups` on the same laptop, so they don't help if the laptop is lost or its disk fails.
- Upgrading the real database kept all 530 left/right picks, after a safety copy.

**First real theory, same day:** Pass, from marks and attendance. Its 4 entries showed two mistakes, now fixed (engine version 3):

- Each result was predicted from the clues of the entry before it, so the rule could never be found. An entry's own clues are now asked first.
- With a yes/no or pick-one target, clues as large as 40 or 80 sent the calculation out of control, and the clues were then ignored. Earlier tests only used small numbers.

| Made-up entries: a pass needs 40 marks and 75 attendance | Before | After | Usual |
|---|---|---|---|
| Right, entries 1-30 | 51% | 76% | 52% |
| Right, entries 61-100 | 58% | 84% | 58% |

Both links showed by entry 28 in the middle case, and by entry 43 in 9 of 10. Useless clues were shown at some point 6 times in 300, and 0 were left after 150 entries. On the real data from step 2, the strong links gave the same results within 1 point. Oil and the S&P 500 up or down went from 57% to 54%, which is within luck.

| Command | Does |
|---|---|
| `npm run open` | The same as the shortcut |
| `npm run stop` | Stops the app |
| `npm run restore` | Lists the backups, or puts one back |
| `npm run shortcut` | Makes the desktop shortcut again, if the folder moves |

### Step 4: Zooming in

The theory map with what-if, and the target and link pages.

**Same-day links for daily theories** come with this step. The main call stays about tomorrow, but the map also shows what goes together on the same day, such as less sleep and less exercise. Checking more pairs means more flukes, so these need stricter proof, tested on fake users before any is shown.

**Check:** every number on screen matches the engine. Flipping clues saves nothing.

**Result: passed on 26 December 2026.** Same-day links need 5 times stricter proof than normal links. It was 10 until step 7 handled drift directly. The numbers below are from before that:

| Made-up daily users | Result |
|---|---|
| Useless clues ever shown | 0 to 2.5% |
| Unrelated things that both come in long spells | 8% |
| A strong same-day link | Half by day 31, nine in ten by day 60 |

### Step 5: Setup with your AI

The copy button, the paste box, the checks and the preview.

**Check:** replies from two different AIs work, and broken ones give a clear message.

**Result: passed on 26 December 2026.** Two Gemini models and one Claude model gave four replies to two made-up requests. All four were accepted as they were. Each request was answered in one go, so the AI's back-and-forth questions were not tried.

### Step 6: Shifts and polish

Habit and link shifts, a new look on every screen, and the test game taken out.

**Check:** fake users who never change trigger a false shift in fewer than 1 in 10 runs of 200 days.

**Result: passed on 26 December 2026,** over 1,000 made-up users of each kind. These are from before step 7.

| Case | Result |
|---|---|
| Any false shift in 200 days | 3 to 7% |
| A changed habit | Noticed every time, after 14 days in the middle case |
| A link that vanished | Noticed 99.7% of the time, after 22 days in the middle case |

Fixes from weeks of real use are still to come, because there haven't been any yet.

### Step 7: Slow drifts

**Found on 26 December 2026** with real data: US rain and bread prices by month since 1980, and daily Wikipedia views of Ozempic and body positivity since 2021. The app showed Ozempic as a link to body positivity, but it showed one just as easily when the dates were deliberately mismatched. Earlier tests shuffled the days, which removes drift and hid this. Fixed in engine version 4, for all three target types and for shifts.

| Check | Before | After |
|---|---|---|
| Made-up number pairs with strong drift: false link at some point in 200 days | 98% | 11% |
| The same, still there after 200 days | 57% | 1% |
| Real page views, mismatched dates: false link at some point in a year | 82% | 29% |
| The same, still there at the end | 24% | 3% |
| A link between steady numbers, middle case | Day 16 | Day 18 |
| A link between drifting numbers, middle case | Day 16 | About day 50 |
| A habit wrongly called changed, medium drift | 81% | 4% |

The cost: when both drift, a real link from a number clue is missed within 200 days about 1 time in 8 for yes/no targets and 1 in 5 for pick-one targets. Oil, the fear index, temperature and rain are still found in the step 2 data. Rain and bread prices are not linked.

## 10. Left out on purpose

AI inside the app, accounts, cloud sync, the phone, reminders, automatic laptop tracking, and searching for links between separate theories.

One idea to revisit after step 6: now and then hide a call that would normally be shown, to learn whether the app is accurate or just influencing you.

## 11. What could go wrong

| Risk | Plan |
|---|---|
| You forget to open it | The biggest risk. One-click start, and opening with Windows if you want that. A reminder only if this still fails |
| The first weeks are dull | Bold calls from day one |
| Links take time | A strong one typically shows after about 24 days, a weaker one after about 67. For something weekly, a strong one takes about half a year |
| Links that are flukes | The 99% rule, the Maybe stage, the drift check, and small theories |
| Seeing a call changes what you do | That is part of the fun, but it blurs accuracy. See section 10 |
| You only answer on good days | It would learn a rosy version of you. Filling in missed days helps |
| Some things can't be predicted | It says so |
| The laptop breaks | Backups are on the same laptop. Copy one to a USB drive now and then |

**It worked if**, 30 days after step 3, you are still opening it and it has told you one thing you didn't know.

## 12. What was tested

Simulations of made-up users, with a simplified engine. They test the rules, not real life.

| Rule | Result |
|---|---|
| Useless clues shown as links within 150 days | 2-4% each. An earlier 90% rule let through 54% |
| Useless clues shown as Maybe within 150 days | About 1 in 5, which is why a Maybe has no number and is never a reason |
| Strong link found (18 minutes) | Half by day 24, nine in ten by day 44 |
| Weaker link found (9 minutes) | Half by day 67, nine in ten by day 132 |
| Number calls, when a real link exists | Claimed 73%, true 77%. Your usual gets 61% on the same lines |
| Bold lines | Disagree with your usual 35% of the time. An earlier rule managed 8% |
| Random left/right | Claimed 52%, true 50% |
| Patterned left/right, 200 taps | 59-64% right, where your usual gets 47-48% |
| False shifts within 200 days | Habit 8%, link 7%. The final rules are stricter, see step 6 |

Not tested: pick-one targets, number clues, overlapping clues, missed days, the look, and people who change because they saw the call.
