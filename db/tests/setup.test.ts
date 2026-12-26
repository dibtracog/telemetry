import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimSentence } from '../../engine/language.ts';
import { readSetup, SETUP_PROMPT } from '../setup.ts';
import { createTheory, loadTheory } from '../theories.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
const example = SETUP_PROMPT.slice(SETUP_PROMPT.indexOf('{\n  "version"'), SETUP_PROMPT.indexOf('\n\nRules:'));
type Shape = { version: number; theory: string; pace: string; targets: Record<string, unknown>[]; clues: Record<string, unknown>[] };
const changed = (change: (s: Shape) => void): string => {
  const s = JSON.parse(example) as Shape;
  change(s);
  return JSON.stringify(s);
};

test("the prompt's own example works, and is saved exactly as previewed", () => {
  const { db } = open();
  const preview = readSetup(db, example);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM questions').get() as { n: number }).n, 0, 'a preview keeps nothing');
  assert.deepEqual([preview.name, preview.pace, preview.targets[0].question, preview.targets[0].win, preview.clues[0].answer], ['What drives my evenings', 'daily', 'How many minutes did you exercise?', 'more is a win', 'yes or no']);
  const saved = loadTheory(db, createTheory(db, preview.plan));
  assert.equal(saved.targets[0].wording, 'How many minutes did you exercise?');
  const call = { claim: { kind: 'number', side: 'under', line: 10 }, sure: 0.8 } as Parameters<typeof claimSentence>[0];
  assert.equal(claimSentence(call, saved.targets[0], 'daily', 1).text, "You won't reach 10 minutes of exercise tomorrow.");
});

test('replies in the styles different AIs use all work', () => {
  const { db } = open();
  const replies = [
    `Here you go!\n\n\`\`\`json\n${example}\n\`\`\`\n\nLet me know if you'd like changes.`,
    example.replaceAll('"', '”').replace(/”(?=[\w{])/g, '“'),
    example.replace('"options": []\n    }\n  ]\n}', '"options": [],\n    },\n  ],\n}'),
    JSON.stringify(JSON.parse(example)),
    changed((s) => {
      delete s.targets[0].sayings;
      s.targets[0].win = null;
      s.clues[0].unit = null;
      s.clues[0].options = null;
    }),
    JSON.stringify({ version: 1, theory: 'Exams', pace: 'each_time', targets: [{ name: 'Grade', question: 'Which grade?', type: 'pick_one', options: ['A', 'B', 'C'], win: 'none', sayings: { pick: "It'll be {option} this time." } }], clues: [] }),
  ];
  for (const reply of replies) assert.ok(readSetup(db, reply).targets.length === 1, reply.slice(0, 60));
});

test('anything broken gets one clear message, and nothing is kept', () => {
  const { db } = open();
  const bad: [unknown, RegExp][] = [
    ['', /Paste the reply/],
    [42, /Paste the reply/],
    ['Sure! What would you like to predict?', /no JSON/],
    [example.slice(0, 300), /broken or cut off/],
    ['{'.repeat(5000), /broken or cut off/],
    ['x'.repeat(30_000), /too long/],
    ['[1, 2]', /no JSON/],
    [changed((s) => (s.version = 2)), /"version" must be 1/],
    [changed((s) => (s.pace = 'quick')), /"pace" must be/],
    [changed((s) => (s.targets = [])), /something to predict/],
    [changed((s) => (s.targets = 'Exercise' as never)), /"targets" must be a list/],
    [changed((s) => (s.targets = Array(4).fill(s.targets[0]))), /3 things/],
    [changed((s) => (s.clues = Array.from({ length: 6 }, (_, i) => ({ ...s.clues[0], name: `c${i}` })))), /5 clues/],
    [changed((s) => (s.clues[0].name = 'exercise')), /same name/],
    [changed((s) => (s.clues[0].name = 'x'.repeat(41))), /40 characters/],
    [changed((s) => (s.clues[0].question = 'x'.repeat(121))), /120 characters/],
    [changed((s) => (s.clues[0].type = '__proto__')), /how "Being tired" is answered/],
    [changed((s) => (s.targets[0].win = 'yes')), /win/],
    [changed((s) => (s.targets[0].sayings = { under: 'You will fail tomorrow.' })), /must contain \{line\}/],
    [changed((s) => (s.targets[0].sayings = { under: 'Under {line} {name} tomorrow.' })), /can't use \{name\}/],
    [changed((s) => (s.targets[0].sayings = { under: 'Under {line} this time.' })), /must say "tomorrow"/],
    [changed((s) => Object.assign(s.targets[0], { type: 'pick_one', win: 'none', options: ['one'] })), /2 to 6 options/],
    [changed((s) => Object.assign(s.targets[0], { type: 'pick_one', win: 'none', options: 'a, b' })), /"options" must be a list/],
  ];
  for (const [reply, message] of bad) assert.throws(() => readSetup(db, reply), message);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM theories').get() as { n: number }).n, 0);
});

test('a reply is only ever text', () => {
  const { db } = open();
  const nasty = '<img src=x onerror=alert(1)>';
  const preview = readSetup(db, changed((s) => (s.clues[0].name = nasty)));
  assert.equal(preview.clues[0].name, nasty);
  assert.equal(readSetup(db, changed((s) => (s.clues[0].name = 'Ti\u202ered\u0000'))).clues[0].name, 'Tired');
});
