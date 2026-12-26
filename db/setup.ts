import type { DatabaseSync } from 'node:sqlite';
import { createTheory, loadTheory, Refused, type NewQuestion, type NewTheory } from './theories.ts';

/** Given to the person's own AI. The app itself never talks to one. */
export const SETUP_PROMPT = `Help me set up a theory for a prediction app. The app predicts a target,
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
`;

const LONGEST = 20_000;

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Finds the JSON in a reply, even with chat around it, curly quotes or a comma too many. */
function readJson(reply: string): Record<string, unknown> {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0) throw new Refused('There is no JSON in the reply.');
  const found = reply.slice(start, end + 1);
  for (const attempt of [found, found.replace(/[“”]/g, '"').replace(/,(\s*[}\]])/g, '$1')]) {
    try {
      const data: unknown = JSON.parse(attempt);
      if (isObject(data)) return data;
    } catch {
      // Try the next one.
    }
  }
  throw new Refused('The JSON is broken or cut off.');
}

function toQuestions(list: unknown, what: string): NewQuestion[] {
  if (!Array.isArray(list) || !list.every(isObject)) throw new Refused(`"${what}" must be a list.`);
  // Only the fields the app knows are taken over. Everything in them is checked again when it is saved.
  return list.map(({ name, question, type, unit, options, win, sayings }) => {
    if (options !== undefined && options !== null && !Array.isArray(options)) throw new Refused('"options" must be a list.');
    return { name, question, type, unit: typeof unit === 'string' ? unit : undefined, options, win: win ?? undefined, sayings } as NewQuestion;
  });
}

export type Preview = { plan: NewTheory; name: string; pace: NewTheory['pace']; targets: PreviewQuestion[]; clues: PreviewQuestion[] };
export type PreviewQuestion = { name: string; question: string; answer: string; win?: string; says: string[] };

/** Turns a pasted reply into a plan, and shows it exactly as it would be saved. Nothing is kept. */
export function readSetup(db: DatabaseSync, reply: unknown): Preview {
  if (typeof reply !== 'string' || !reply.trim()) throw new Refused('Paste the reply first.');
  if (reply.length > LONGEST) throw new Refused('The reply is far too long.');
  const data = readJson(reply);
  if (data.version !== 1) throw new Refused('"version" must be 1.');
  if (data.pace !== 'daily' && data.pace !== 'each_time') throw new Refused('"pace" must be daily or each_time.');
  if (typeof data.theory !== 'string') throw new Refused('"theory" must be a short name.');
  const plan: NewTheory = { name: data.theory, pace: data.pace, targets: toQuestions(data.targets, 'targets'), clues: toQuestions(data.clues ?? [], 'clues') };

  // Saving it for real and then taking it back catches everything a real save would.
  db.exec('SAVEPOINT preview');
  try {
    const theory = loadTheory(db, createTheory(db, plan, new Date(), false));
    const show = (q: (typeof theory.targets)[number]): PreviewQuestion => ({
      name: q.name,
      question: q.wording,
      answer: q.type === 'yes_no' ? 'yes or no' : q.type === 'number' ? `a number${q.unit ? ` of ${q.unit}` : ''}` : q.options!.join(', '),
      win: q.win === 'none' ? undefined : q.type === 'number' ? (q.win === 'higher' ? 'more is a win' : 'less is a win') : `${q.win} is a win`,
      says: Object.values(q.sayings ?? {}).map((s) => s.replace('{option}', q.options?.[0] ?? '')),
    });
    return { plan, name: theory.name, pace: theory.pace as NewTheory['pace'], targets: theory.targets.map(show), clues: theory.clues.map(show) };
  } finally {
    db.exec('ROLLBACK TO preview; RELEASE preview');
  }
}
