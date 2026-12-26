import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { linkLabel, linkSentence } from '../../engine/language.ts';
import { sameDayLinks } from '../../engine/sameday.ts';
import { Dice } from '../../engine/tests/fakes.ts';
import { targetPage, theoryMap, whatIf } from '../insights.ts';
import { createTheory, loadTheory, setArchived, type NewTheory } from '../theories.ts';
import { cardState, history, learn, settle, turnsOf } from '../visits.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
const at = (day: number, hour = 21): Date => new Date(2027, 2, day, hour);
const theory: NewTheory = {
  pace: 'daily',
  targets: [{ name: 'Exercise', type: 'number', unit: 'minutes', win: 'higher' }],
  clues: [{ name: 'Being tired', type: 'yes_no' }, { name: 'Mood', type: 'pick_one', options: ['low', 'fine', 'high'] }],
};

/** Being tired costs 18 minutes the next day, and a high mood goes with 20 more on the same day. Exercise can change from a given day on. */
function live(days: number, more: (day: number) => number = () => 0, seed = 5): { db: DatabaseSync; id: number } {
  const { db } = open();
  const id = createTheory(db, theory, at(1));
  const dice = new Dice(seed);
  let tired = 0;
  for (let day = 1; day <= days; day++) {
    const { visit } = cardState(db, null, at(day));
    const mood = Math.floor(dice.roll() * 3);
    const minutes = Math.max(0, Math.round(30 + more(day) - 18 * tired + (mood === 2 ? 20 : 0) + 6 * dice.bell()));
    tired = dice.chance(0.4);
    settle(db, null, visit!.at, { [visit!.asks[0].id]: minutes, [visit!.asks[1].id]: tired, [visit!.asks[2].id]: mood }, at(day));
  }
  return { db, id };
}
const everything = (db: DatabaseSync): unknown => ['theories', 'questions', 'theory_questions', 'turns', 'answers', 'calls'].map((t) => db.prepare(`SELECT * FROM ${t}`).all());

test('the map shows exactly what the engine knows', () => {
  const { db, id } = live(80);
  const map = theoryMap(db, id, at(80, 22));
  const { targets, clues } = loadTheory(db, id);
  const past = history(db, loadTheory(db, id));
  const next = learn(loadTheory(db, id), targets[0], past).engine.links();
  const tired = next.find((l) => l.clue === clues[0].id)!;
  const drawn = map.links.find((l) => l.clue === Number(clues[0].id) && l.when === 'next')!;
  assert.equal(tired.stage, 'link');
  assert.deepEqual([drawn.stage, drawn.label], ['link', linkLabel(tired, targets[0])]);
  assert.ok(map.found.some((f) => f.when === 'next' && f.sentence === linkSentence(tired, targets[0], clues, 'next')));
  assert.match(linkSentence(tired, targets[0], clues, 'next'), /^Being tired usually means \d+ fewer minutes the next day\.$/);

  const days = turnsOf(loadTheory(db, id), targets[0], past).map((t) => ({ clues: past.get(t.at)!, results: t.turn.results }));
  const same = sameDayLinks(targets[0], clues, days).find((l) => l.clue === clues[1].id && l.option === 2)!;
  assert.equal(same.stage, 'link');
  assert.ok(map.found.some((f) => f.when === 'same' && f.sentence === linkSentence(same, targets[0], clues, 'same')));
  assert.match(linkSentence(same, targets[0], clues, 'same'), /^Mood: high usually means \d+ more minutes the same day\.$/);
  assert.deepEqual(map.targets[0].call, cardState(db, null, at(80, 22)).calls[0]);
  for (const l of map.links) assert.equal(l.label !== undefined, l.stage === 'link');
});

test('flipping clues changes the call and saves nothing', () => {
  const { db, id } = live(80);
  const [tired] = loadTheory(db, id).clues;
  const now = at(80, 22);
  const shown = theoryMap(db, id, now).targets[0].call!;
  const before = everything(db);
  const [yes] = whatIf(db, id, { [tired.id]: 1 }, now);
  const [no] = whatIf(db, id, { [tired.id]: 0 }, now);
  assert.deepEqual(yes.baseline, { claim: shown.claim, sure: shown.sure, source: 'saved' });
  assert.notDeepEqual(yes.claim, no.claim);
  const real = theoryMap(db, id, now).clues[0].value === 1 ? yes : no;
  assert.deepEqual([real.claim, real.sure], [shown.claim, shown.sure]);
  assert.deepEqual(everything(db), before);
  assert.throws(() => whatIf(db, id, { [tired.id]: 7 }, now), /can't be set/);
  assert.throws(() => whatIf(db, id, { 999: 1 }, now), /can't be set/);
});

test('a target page has every result with its call, the votes and the record', () => {
  const { db, id } = live(40);
  const loaded = loadTheory(db, id);
  const page = targetPage(db, loaded, Number(loaded.targets[0].id), at(40, 22))!;
  assert.equal(page.entries.length, 40);
  assert.equal(page.summary.count, page.entries.length);
  assert.ok(page.summary.recent.length);
  assert.ok(page.summary.surprises.every(e => e.call && !e.call.hit && e.call.sure >= 0.75));
  assert.equal(page.entries[0].call, undefined);
  assert.equal(page.entries.filter((e) => e.call).length, page.record.calls);
  assert.equal(page.entries.filter((e) => e.call?.hit).length, page.record.hits);
  assert.ok(Math.abs(page.votes!.methods.reduce((s, m) => s + m.weight, 0) - 1) < 1e-9);
  assert.match(page.votes!.sentence, /tomorrow/);
  assert.equal(targetPage(db, loaded, Number(loaded.clues[0].id)), undefined);
});

test('a real change is news for a few days, then stays on the target page', () => {
  const { db, id } = live(70, (day) => (day > 45 ? 45 : 0));
  const loaded = loadTheory(db, id);
  const { shifts } = targetPage(db, loaded, Number(loaded.targets[0].id), at(70, 22))!;
  assert.match(shifts.at(-1)!.sentence, /^Exercise moved from about \d+ to \d+ minutes\.$/);
  assert.match(shifts.at(-1)!.from, /April|March/);
  assert.deepEqual(cardState(db, null, at(70, 22)).news, []);
  const fresh = live(45);
  assert.deepEqual(cardState(fresh.db, null, at(45, 22)).news, []);
  let seen = false;
  for (let day = 46; day <= 66 && !seen; day++) {
    const { visit } = cardState(fresh.db, null, at(day));
    seen = settle(fresh.db, null, visit!.at, { [visit!.asks[0].id]: 75 }, at(day)).state.news.length > 0;
  }
  assert.ok(seen);
});

test('a new or stopped theory has a map too, and looking at it starts nothing', () => {
  const { db } = open();
  const id = createTheory(db, { pace: 'each_time', targets: [{ name: 'Pass', type: 'yes_no' }], clues: [{ name: 'Marks', type: 'number' }] }, at(1));
  const map = theoryMap(db, id, at(1));
  assert.deepEqual([map.targets[0].call, map.links.map((l) => l.stage), map.found, whatIf(db, id, {}, at(1))], [null, [], [], []]);
  setArchived(db, id, true);
  const before = everything(db);
  theoryMap(db, id, at(2));
  assert.deepEqual(everything(db), before);
});
