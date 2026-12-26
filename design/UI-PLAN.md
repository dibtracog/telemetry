# Telemetry: the new UI, and how to build it

27 December 2026. Built and moved into the app the same day. Still open: your own 20-second timing (step 3), and three real evenings. Until then the old screens are kept in [old-screens](old-screens).

Pictures: [the story](storyboard.png), [the screens it skipped](also-needed.png), and [each one at full size](screens). Screen numbers below match the pictures. All numbers in the pictures are made up.

## 1. The idea

**White is outside, black is inside.** Outside is a forest, where every theory is a tree. Tap a tree and you go inside it, where the theory is a set of bubbles.

| What you see | What it means |
|---|---|
| A tree | One theory |
| Its size | Its age |
| A branch | One clue |
| A leaf | One answer you gave. A "no" and a zero count too |
| Outlined leaf or bubble | Not proven yet |
| Solid leaf or bubble | Proven |
| White bubble | What is being predicted |
| Bubble size | The amount |
| Neck thickness | How strong the link is |
| White ring | How sure the call is |

These meanings never change between screens.

**Showing beats telling.** A screen shows names, numbers and at most one short line. Explanations sit one tap away.

**No results slide.** "You beat me" is gone. You see it happen instead: my call is a dotted ring inside your bubble, and you pull past it (screen 8).

**Nothing floats without a reason.** The loose leaves and dotted trails on the old tree screen are gone. New leaves simply open on their branches.

## 2. The look

| Part | Rule |
|---|---|
| Background | Pure white with black text outside. Pure black with white text inside. No light and dark versions |
| Type | Arial only, regular and bold. It is already on the laptop |
| Smallest text | 18 px on the real screen, always |
| Main number on a screen | At least 100 px on a normal laptop window |
| Lines | Round ends. Dotted means "not proven" or "empty" |
| Buttons | White or black pills and circles, at least 44 px |
| Never | Cards with borders, shadows, gradients, tables on main screens, badges, streaks, confetti |

**Clue colours**, given out in this order:

| Red | Blue | Green | Yellow | Pink |
|---|---|---|---|---|
| `#FF4B33` | `#3F9DFF` | `#22B56B` | `#FFC62E` | `#FF8FD0` |

- Purple was in the earlier drafts. A colour check showed it was too close to blue, so pink replaces it.
- Red and green are still close for some colour-blind people. So a colour never stands alone: the clue's name is always next to it, or one hover away in the forest.
- A theory's first five clues keep their colours for good, even if another is removed. A sixth takes over the colour of a removed one.
- A clue shared by two theories can have a different colour in each.

**Window sizes.** Every scene is drawn on a stage 900 units high, and as wide as the window allows. Things spread sideways on wide windows. It is checked at 1024×640, 1440×900, 1536×730 and 1920×1080. Phones are left out, because this is a laptop app. The current screens do fit a phone, so that is lost.

## 3. Screen by screen

### Outside

**1. First open.** The ground, a seed and "Plant one".

**19. The forest, which is home.**
- Trees stand in the order they were planted, oldest on the left. More than fit: the ground scrolls sideways.
- Under each tree: its name and age. "Sometimes" theories count times, not days.
- Paused theories stand at the end with grey leaves.
- "Day done" sits at the top right while today still needs answers. A small round button beside it opens Your data (25).
- With exactly one theory, the app opens inside it, so your call is the first thing you see.

**5, 14. One tree.** Day 1 is a sprout with one outlined leaf per clue. After answering, today's leaves open on their branches, then the arrow leads to tomorrow's call.

**18. Time.** Drag the handle and the same tree shrinks and grows through every day it has lived. The picture shows four ages side by side to explain the idea. In the app there is one tree.

### Planting

**2. What to predict.** Type in the white bubble. Once there is a name, the rest appears: a unit, how it is answered (pull, swipe or pick), and Daily or Sometimes. The answer type is guessed from the name, as it is now. A small up or down arrow says which way is better. It is optional.

**3. Clues.** Tap an empty bubble and type. Clues you already answer for another theory float along the bottom, one tap to reuse. The fifth bubble appears after the fourth is filled.

**4. With your AI.** Copy, then paste.
- The copied prompt is built from what you already typed, so your AI only fills the gaps.
- Pasting checks the reply at once. The bubbles pop into place as screen 3, where anything can be changed before planting.
- A bad reply shows one line on what is wrong, and Copy then holds the fix for your AI.
- "What is copied" shows the full text for anyone who wants to read it first.

### Inside

**6, 7, 15. The call.** The centre holds the call and how sure it is. Clues sit in fixed places, so they never jump around.

| Link stage in the engine | Bubble | Neck |
|---|---|---|
| none | Outlined | Dotted |
| maybe | Outlined | One thin solid line |
| link | Solid | Liquid neck, 6 to 40 units thick by strength |

- Before the first call, the centre shows the name and "first call tomorrow".
- If something about you changed, one line appears at the bottom, such as "Reels matters less now". Tap it to dismiss.

**20. Several targets.** One is in front. The others wait at the side with their own calls. Tap one to swap.

**16. What if.** Pull or squeeze a clue and the call changes as you move. Nothing is saved. A round arrow puts it back. The app can already work this out.

**17. A link up close.** Tap a neck or a clue. Your days fall into two groups as dots, and the big number is the difference between their averages.
- A number clue splits at its middle value into "lots" and "little". Yes/no splits into yes and no. Pick one gets a column per option.
- If the link isn't proven, the number is outlined and says "not sure yet".
- A small switch shows the same day instead of the next day. Calls only use the next day, so necks do too.

**24. Every day so far.** Tap the centre. Each day is a dot, with my call as a small mark. Hollow means I got it wrong. Pick a day to see it, and the pencil corrects it.
- "24 of 37 called right" always comes with what guessing your usual would have got. Without that, the number flatters the app.
- Scrolling down gives the full reasoning in words: why this call, the three methods and their say, and what changed. This is where the text from today's screens goes.

### Answering

Dots at the top show how many questions are left, each in its clue's colour. "Skip" is always at the top right.

**8, 9, 12, 13. Numbers: pull the bubble.**
- The number follows your hand, in sensible steps. Typing digits works at any moment and is exact.
- Faint rings are your last seven answers.
- My call is a dotted ring, only on the thing being predicted. Pass it and it cracks and fades.
- Steps and limits come from your past answers. With fewer than three, they come from the unit: minutes go to 120 by 5, hours to 12 by 0.5, anything else to 10 by 1. Pulling past the edge keeps counting.
- A number far from anything so far asks for a second tick, as it does now.

**10, 11. Yes or no: swipe.** Right staples the card to today's sheet. Left crumples it and throws it away. Both are saved as real answers.

**21. Pick one.** Options are bubbles, sized by how often you pick them. Tap one, and it fills.

**22. Missed days.** Up to seven, as empty bubbles. Fill them in or skip. They have no ring, because I made no call.

**"Sometimes" theories** ask for the clues first, then show the call, then wait. When you come back, the button says "How did it go?".

### Changing things

**23. Change a theory.** Opened with the pencil at the bottom right of the inside screen.
- Tap a name to edit it. The cross removes a clue, and its answers are kept.
- Removed ones wait at the bottom as small dotted bubbles. Tap to put one back.
- Tapping a clue opens the same controls as screen 2. What can't change after answers exist stays locked, as now.
- Delete asks a second time and says exactly what goes, such as "Delete 152 answers?". A backup is made first, as now.

**25. Your data.** Save and Restore, built on the export and import Astra has written.
- Save offers a full copy or a spreadsheet.
- Restoring a full copy replaces everything. It first shows what you have now and what the file holds, then needs a second, separate yes.
- A spreadsheet only adds past answers. If any clash with what is there, nothing is added and the clashing rows are listed.

### Not in the pictures yet

Four small things are described above but not drawn: "Day done" and the data button on the forest (19), the pencil on the inside screen (7), and the up or down arrow for "better" (2).

## 4. Mouse, trackpad and keys

| Do this | With a mouse or trackpad | With keys |
|---|---|---|
| Set a number | Drag the bubble's edge | Type it, or ↑ ↓ |
| Yes / no | Drag the card right / left | → or Y / ← or N |
| Pick one | Click | 1 to 6 |
| Confirm or go on | Tick or arrow button | Enter |
| Skip | "Skip" | S |
| Back | Round arrow | Esc, or Backspace when nothing is typed |
| Between targets | Click it | ← → |
| Through time | Drag the handle | ← → |

- A card let go near the middle springs back, and nothing is saved.
- Sideways trackpad scrolling must not trigger the browser's own Back, so that is switched off on these screens.
- Behind every drawing is a real button or slider with a spoken name. A hidden sentence carries the full call, so screen readers lose nothing.

## 5. Movement

Motion shows what happened. It never makes you wait: any key or click skips to the end.

| Moment | What moves | Length |
|---|---|---|
| Tree to bubbles | Black grows from the trunk until it fills the screen | 450 ms |
| Bubbles to tree | The same, backwards | 350 ms |
| Pulling a bubble | Follows the hand, wobbles slightly when let go | Spring |
| Necks | Stretch and thin as bubbles move | Live |
| Passing my call | The ring cracks and fades | 300 ms |
| Yes | Card slides over, stapler drops, sheet nudges | 500 ms |
| No | Card folds in, becomes a ball, arcs into the bin | 650 ms |
| New leaves | Open one after another | 80 ms apart |
| A link gets proven | The outline fills, and the neck joins | 700 ms, once |

If Windows is set to reduce motion, everything jumps straight to its final state.

## 6. What the screens need from the data

Most of it exists. The new parts only read, and go in **one new file, `db/picture.ts`**, with tests. No database change, no engine change and no new packages.

| Screen | Needs | Status |
|---|---|---|
| 6, 7, 15, 20 | Calls, clue values, links and strength | Exists: `theoryMap` |
| 16 | Calls with other clues | Exists: `/api/what-if` |
| 24 | All results, calls, record, reasons | Exists: `targetPage` |
| 8 to 13, 21, 22 | Questions, saving, missed days | Exists: `cardState`, `/api/visit`, `/api/missing` |
| 2, 3, 4, 23 | Create, check a reply, edit, remove, delete | Exists: `/api/theories`, `/api/setup` |
| 25 | Export and import | Exists: `/api/export`, `/api/import` |
| 14, 18, 19 | Age, leaves per clue, when each link was proven | **New: `forest`, `treeOverTime`** |
| 17 | Days split by clue | **New: `linkDays`** |
| 8, 9, 12, 13, 16 | Past answers, steps and limits | **New: `scales`** |
| All | Colour per clue | **New: `colours`** |

**Speed, measured on made-up data with five clues:** finding when each link was proven took 30 ms for 120 days and 88 ms for 365. If the forest takes over 200 ms with five one-year trees, its result gets remembered until an answer changes.

**A caution on screen 18:** past days are redrawn with today's engine. So "proven on day 38" means what the engine would say now about the data up to day 38.

## 7. Files

**New, in `app/components/`**

| File | Holds |
|---|---|
| `scene/Scene.tsx` | The stage, its two colours and its text sizes |
| `scene/shapes.ts` | Pure drawing maths: necks, rings, paper, balls, trees. Taken over from [the drawing code](drawing) behind these pictures |
| `scene/motion.ts` | Springs, dragging and swiping |
| `Forest.tsx`, `Tree.tsx` | 1, 5, 14, 18, 19 |
| `Bubbles.tsx` | 6, 7, 15, 16, 20 |
| `AnswerNumber.tsx`, `AnswerCard.tsx`, `AnswerPick.tsx` | 8 to 13, 21 |
| `Plant.tsx` | 2, 3, 4, and editing in 23 |
| `LinkView.tsx`, `Days.tsx`, `Data.tsx` | 17, 24, 25 |

**Rewritten:** `Visit.tsx` (its saving and keyboard logic is kept, its look is replaced), `controls.tsx`, `globals.css`, `not-found.tsx`, `icon.svg`.

**Removed at the end, after you agree:** `Stage`, `Target`, `Theory`, `MapView`, `Record`, `Bar`, `Welcome`, `AddTheory`, `AiSetup`, `Correct`, `Manage` and `questions`. Their logic moves first. Git keeps the last committed versions. The softer look from 26 December was never committed, so that one would be gone. The hidden start of the app stays.

**Addresses**

| Address | Shows |
|---|---|
| `/` | Forest, or inside when there is one theory |
| `/today` | The evening's questions for all daily theories. New |
| `/theory/1` | Inside |
| `/theory/1/tree` | Tree and time. New |
| `/theory/1/link/5` | One link. New |
| `/theory/1/2` | Every day so far |
| `/theory/1/edit` | Change a theory. New |
| `/add`, `/data` | Plant, your data. `/data` is new |
| `/play/1`, `/manage` | Lead to the new places |

**How a tree is drawn.** The full-grown tree is worked out once from the theory's number, so it is always the same tree. Each piece of wood and each leaf has a day it appears. Growing only ever adds, and nothing jumps. A branch shows up to 120 separate leaves. After that it gets denser, and the exact count is on hover.

## 8. Build order

Each step ends with something you can try, next to its picture. The next one starts after its check passes. No commits unless you ask.

**How your daily app stays safe.** The desktop shortcut rebuilds the app whenever its code has changed. Half-finished work in this folder could stop your app from opening. So each step is built in a separate copy with trial data, and moves here only after its check passes.

**Before step 1:** make up trial data for the exercise story at days 1, 12, 38 and 120, using the app's own saving code. Every screen can then be held against its picture.

| Step | Build | Check |
|---|---|---|
| **1. Stage and shapes** | Scene, text, colours, necks, trees, paper, springs, `colours` | Shape tests pass. Necks stay smooth at every size. The same theory always gives the same tree |
| **2. Inside** | 6, 7, 15, 20 and `scales` | Every number matches the engine. 1 to 5 clues and 1 to 3 targets fit at all four window sizes, with the longest allowed names |
| **3. Answering** | 8 to 13, 21, 22 and `/today` | A full evening works by mouse only, and by keys only. A mistake can be undone before the end. **You time it: five answers in 20 seconds or less** |
| **4. Trees** | 5, 14, 18, 19, `forest` and `treeOverTime` | Leaves equal answers in the database. Dragging time stays smooth with a year of data. **You see your forest** |
| **5. Planting** | 1 to 4 | A theory planted by hand and one from a real AI reply. Broken replies give a clear line |
| **6. For the curious** | 16, 17, 24 and `linkDays` | Averages match a separate calculation. What if saves nothing |
| **7. Changing things** | 23, 25 | Edit, remove, put back, pause, delete, save and restore, all on trial data |
| **8. Finish** | Remove old screens, update section 4 of `PLAN.md`, last polish | All the checks below |

The old screens keep working until their replacement is in, so the app is complete after every step.

**The riskiest part is how pulling and swiping feel.** Pictures can't show that, so step 3 comes early. If pulling is slower than typing for you, typing becomes the main way and the bubble simply follows.

## 9. Awkward cases

| Case | What happens |
|---|---|
| No clues | The centre bubble alone, with one empty "+" bubble |
| Name of 40 letters | Two lines, then smaller, never under 18 px |
| Very large numbers | Shown short, such as 12.4k. Exact when typing |
| Negative numbers | Zero gets its own ring, and typing always works |
| The same answer every day | Bubble sits mid-size, and the dots stack |
| Several calls missing or not made | "No call" in the centre. Never an invented one |
| Window left open overnight | Moves on to the new day, but not in the middle of an answer. As now |
| Answered in two windows | The second one is told, and shows where things stand. As now |
| Saving fails | One line, and your answers stay on screen |
| Very old forest | Only trees in view are drawn |

## 10. Working next to Astra

- **Mine:** `app/components`, `app/globals.css`, the pages, `db/picture.ts` and its test, and this folder.
- **Astra's:** `engine`, `scripts`, `app/api`, and every other file in `db`.
- Two shared lines: the test command in `package.json` has to include the new shape tests, and `PLAN.md` changes in step 8.
- Astra has uncommitted work here, and so do I. Before each move into this folder I compare again, and I never overwrite a file Astra changed.
- If Astra commits, it should name its own files. "Add everything" would take my work and this folder with it.

## 11. Done means

- All 25 screens match their pictures at the four window sizes.
- Typecheck, all tests, the speed test and the build pass.
- The whole story works with a mouse only, keys only, and with motion reduced.
- No outside requests, and nothing recorded is lost. The number of answers and calls is the same before and after.
- You use it for three real evenings before the old screens are removed.

## 12. Choices already made for you

Say so if you disagree with any of these.

1. With one theory, the app opens inside it. With more, it opens on the forest.
2. A "no" and a zero grow a leaf.
3. Phones are not supported.
4. The app always looks like this, whatever Windows' light or dark setting is.
5. No sounds.
