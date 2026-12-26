import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameTrue, Engine, replay } from '../engine.ts';
import { trackRecord } from '../honesty.ts';
import { claimSentence, effectWords, reasonSentence, revealSentence, verdict } from '../language.ts';
import { invert, normalCdf } from '../math.ts';
import { matchDepths } from '../patterns.ts';
import type { Call, Claim, Question, Turn } from '../types.ts';
import { Dice, exercise, leftRight, taps, tired, tiredUser } from './fakes.ts';

const day = (n: number, extra: Partial<Turn> = {}): Turn => ({ clues: {}, weekday: 0, results: { exercise: n }, ...extra });
const call = (claim: Claim, sure = 0.79): Call => ({
  claim,
  sure,
  votes: { usual: { p: 0.4, weight: 0.1 }, patterns: { p: 0.6, weight: 0.2 }, links: { p: 0.9, weight: 0.7 } },
  usualAgrees: false,
  reason: { kind: 'none' },
  engineVersion: 1,
});
const under10 = call({ kind: 'number', side: 'under', line: 10 });

test('the maths helpers are right', () => {
  assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 1e-4);
  const inverse = invert(Float64Array.from([4, 1, 1, 3]), 2);
  [3 / 11, -1 / 11, -1 / 11, 4 / 11].forEach((x, i) => assert.ok(Math.abs(inverse[i] - x) < 1e-12));
});

test('no results means no call, and the first call is close to a coin flip', () => {
  const engine = new Engine(exercise, [], 'daily');
  assert.equal(engine.next({ clues: {} }), null);
  engine.add(day(25));
  const first = engine.next({ clues: {}, weekday: 1 })!;
  assert.ok(first.sure >= 0.5 && first.sure <= 0.6);
  assert.equal(first.reason.kind, 'early');
});

test('it never claims over 60% before 5 results, or over 95% ever', () => {
  const engine = replay(exercise, [], 'daily', Array.from({ length: 300 }, () => day(30)));
  engine.past.slice(0, 4).forEach((p) => assert.ok(p.call.sure <= 0.6));
  assert.ok(engine.past.every((p) => p.call.sure <= 0.95));
  assert.ok(engine.past.at(-1)!.hit);
});

test('a line is a round number with no ties', () => {
  assert.equal(cameTrue({ kind: 'number', side: 'under', line: 10 }, 10), false);
  assert.equal(cameTrue({ kind: 'number', side: 'over', line: 10 }, 10), true);
  for (const p of replay(exercise, [], 'daily', tiredUser(3, 60, () => 0)).past) {
    assert.ok(p.call.claim.kind === 'number' && Number.isInteger(p.call.claim.line) && p.call.claim.line > 0);
  }
});

test('lines suit the size of the numbers', () => {
  const line = (values: number[]): number => {
    const claim = replay(exercise, [], 'each_time', values.map((v) => day(v))).next({ clues: {} })!.claim;
    assert.ok(claim.kind === 'number');
    return claim.line;
  };
  const wobble = [0.9, 1.1, 1, 0.8, 1.2, 1.05, 0.95, 1.15, 0.85, 1];
  const rupees = line(wobble.map((w) => Math.round(w * 50000)));
  assert.ok(rupees % 1000 === 0 && rupees >= 40000 && rupees <= 65000);
  const kilos = line(wobble.map((w) => Number((70 + w).toFixed(1))));
  assert.ok(kilos > 70.8 && kilos < 71.5);
});

test('missed days break the memory of patterns', () => {
  const values = [0, 1, 0, 1, 0, 1];
  const same = (a: number, b: number): boolean => values[a] === values[b];
  const open = values.map(() => false);
  assert.deepEqual([...matchDepths(6, 0, same, open, false)], [0, 0, 2, 0, 4, 0]);
  assert.deepEqual([...matchDepths(6, 0, same, open, true)], [0, 0, 0, 0, 0, 0]);
  // With days missing before the fifth result, only the last two can be compared.
  assert.deepEqual([...matchDepths(6, 0, same, [false, false, false, false, true, false], false)], [0, 0, 2, 0, 0, 0]);
});

test('skipped turns are ignored, and late ones teach without counting as calls', () => {
  const turns = tiredUser(5, 40, () => 18);
  turns[10] = { ...turns[10], results: {} };
  turns[20] = { ...turns[20], late: true };
  const engine = replay(exercise, [tired], 'daily', turns);
  assert.equal(engine.count, 39);
  assert.equal(engine.past.length, 37);
});

test('an unknown clue has no effect on the call', () => {
  const engine = replay(exercise, [tired], 'daily', tiredUser(2, 80, () => 18));
  const p = (value: number | null): number => {
    const c = engine.next({ clues: { tired: value }, weekday: 1 })!;
    return c.votes.links.p;
  };
  const claim = (value: number | null) => engine.next({ clues: { tired: value }, weekday: 1 })!.claim;
  assert.ok(Number.isFinite(p(null)));
  assert.notDeepEqual(claim(1), claim(0));
  assert.deepEqual(claim(null), engine.next({ clues: {}, weekday: 1 })!.claim);
});

test('replaying gives exactly the same calls, and a correction changes only what follows', () => {
  const turns = tiredUser(7, 60, () => 18);
  const a = replay(exercise, [tired], 'daily', turns).past;
  assert.deepEqual(replay(exercise, [tired], 'daily', turns).past, a);
  const fixed = turns.map((t, i) => (i === 30 ? { ...t, results: { exercise: 200 } } : t));
  const b = replay(exercise, [tired], 'daily', fixed).past;
  assert.deepEqual(b.slice(0, 29), a.slice(0, 29));
  assert.notDeepEqual(b.slice(30), a.slice(30));
});

test('asking for a call changes nothing', () => {
  const engine = replay(exercise, [tired], 'daily', tiredUser(4, 50, () => 18));
  const before = engine.next({ clues: { tired: 1 }, weekday: 2 });
  engine.next({ clues: { tired: 0 }, weekday: 2 });
  assert.deepEqual(engine.next({ clues: { tired: 1 }, weekday: 2 }), before);
});

test('impossible answers are refused', () => {
  const engine = new Engine(leftRight, [], 'quick');
  assert.throws(() => engine.add({ clues: {}, results: { side: 2 } }));
  assert.throws(() => new Engine(exercise, [], 'daily').add(day(Number.NaN)));
});

test('the votes always add up', () => {
  for (const p of replay(leftRight, [], 'quick', taps(1, 100, () => 0.5)).past) {
    const { usual, patterns, links } = p.call.votes;
    assert.ok(Math.abs(usual.weight + patterns.weight + links.weight - 1) < 1e-9);
    assert.equal(links.weight, 0);
  }
});

test('the track record needs 20 calls and a clear gap', () => {
  const rows = (n: number, hit: boolean, usualHit: boolean) => Array.from({ length: n }, () => ({ hit, usualHit }));
  assert.equal(trackRecord(rows(19, true, false)).verdict, 'too_early');
  assert.equal(trackRecord(rows(20, true, false)).verdict, 'edge');
  assert.equal(trackRecord([...rows(20, true, true), ...rows(2, true, false)]).verdict, 'too_early');
  assert.equal(trackRecord(rows(30, true, true)).verdict, 'no_edge');
});

test('"You beat me" only when the result was on the winning side', () => {
  const at = (win: Question['win'], claim: Claim, result: number): string => verdict(claim, result, { ...exercise, win });
  const under: Claim = { kind: 'number', side: 'under', line: 10 };
  const over: Claim = { kind: 'number', side: 'over', line: 10 };
  assert.equal(at('higher', under, 5), 'called_it');
  assert.equal(at('higher', under, 30), 'you_beat_me');
  assert.equal(at('higher', over, 0), 'i_was_wrong');
  assert.equal(at('lower', over, 0), 'you_beat_me');
  assert.equal(at('lower', under, 30), 'i_was_wrong');
  assert.equal(at('none', under, 30), 'i_was_wrong');
  const ran: Question = { id: 'ran', name: 'Ran', type: 'yes_no', win: 'yes' };
  assert.equal(verdict({ kind: 'option', option: 0 }, 1, ran), 'you_beat_me');
  assert.equal(verdict({ kind: 'option', option: 1 }, 0, ran), 'i_was_wrong');
});

test('claims get bolder with certainty, and the wording never repeats twice in a row', () => {
  assert.equal(claimSentence(under10, exercise, 'daily', 0).text, "You won't even reach 10 minutes tomorrow.");
  assert.equal(claimSentence(call(under10.claim, 0.7), exercise, 'daily', 0).text, "You won't reach 10 minutes tomorrow.");
  assert.equal(claimSentence(call(under10.claim, 0.55), exercise, 'daily', 0).text, 'My hunch: under 10 minutes tomorrow.');
  assert.match(claimSentence(under10, exercise, 'each_time', 0).text, /next time/);
  let last: string | undefined;
  for (const turn of [0, 0, 3, 3, 1, 4, 4]) {
    const s = claimSentence(under10, exercise, 'daily', turn, last);
    assert.notEqual(s.wording, last);
    last = s.wording;
  }
});

test("your AI's sayings are used once the app is over 60% sure", () => {
  const q: Question = { ...exercise, sayings: { under: "You won't reach {line} minutes of exercise tomorrow." } };
  assert.equal(claimSentence(under10, q, 'daily', 0).text, "You won't reach 10 minutes of exercise tomorrow.");
  assert.match(claimSentence(call(under10.claim, 0.55), q, 'daily', 0).text, /^My hunch/);
});

test('reveals and reasons read naturally', () => {
  assert.equal(revealSentence(under10, 30, exercise), "You beat me. I was 79% sure you wouldn't reach 10 minutes.");
  assert.equal(revealSentence(under10, 5, exercise), 'Called it. I was 79% sure.');
  const link = { clue: 'tired', stage: 'link', effect: -18.2, sure: 0.999 } as const;
  assert.equal(reasonSentence({ kind: 'link', link, value: 1 }, exercise, [tired], under10.claim), 'Being tired usually means 18 fewer minutes.');
  assert.equal(effectWords(-0.2, { id: 'r', name: 'r', type: 'yes_no' }), 'a yes is 20 points less likely');
  const left: Claim = { kind: 'option', option: 1 };
  assert.equal(reasonSentence({ kind: 'pattern', previous: ['left', 'left'], hits: 8, total: 10 }, leftRight, [], left), 'After left, left, it was right 8 times out of 10.');
});

test('a two-way habit is learned as one habit, whichever side it starts on', () => {
  const picks = (sides: string): Turn[] => [...sides].map((s) => ({ clues: {}, results: { side: s === 'R' ? 1 : 0 } }));
  const next = (sides: string): Call => replay(leftRight, [], 'quick', picks(sides)).next({ clues: {} })!;
  // Doubles on the left were always followed by a switch. A double on the right has never happened.
  const seen = 'LLRLRLLRLLRLRLLRLLRLRLLRR';
  const claim = next(seen).claim;
  assert.ok(claim.kind === 'option' && claim.option === 0);
  const flipped = (s: string): string => [...s].map((c) => (c === 'L' ? 'R' : 'L')).join('');
  assert.ok(Math.abs(next(seen).sure - next(flipped(seen)).sure) < 1e-9);
  const say = (previous: boolean[], switched: boolean): string => reasonSentence({ kind: 'switching', previous, switched, hits: 25, total: 33 }, leftRight, [], claim);
  assert.equal(say([false], true), 'After two the same, you switched 25 times out of 33.');
  assert.equal(say([], false), 'You repeated 25 times out of 33.');
  assert.equal(say([true, false], true), 'After a switch, then a repeat, you switched 25 times out of 33.');
});

test('a number clue is explained in the direction that led to the call', () => {
  const sleep: Question = { id: 'sleep', name: 'Sleep', type: 'number', unit: 'hour' };
  const link = { clue: 'sleep', stage: 'link', effect: 6, sure: 0.999 } as const;
  const say = (claim: Claim, target = exercise): string => reasonSentence({ kind: 'link', link: target === exercise ? link : { ...link, effect: 0.1 }, value: 7 }, target, [sleep], claim);
  assert.equal(say({ kind: 'number', side: 'over', line: 30 }), 'Each extra hour of sleep usually means 6 more minutes.');
  assert.equal(say({ kind: 'number', side: 'under', line: 10 }), 'Each hour less of sleep usually means 6 fewer minutes.');
  const ran: Question = { id: 'ran', name: 'Ran', type: 'yes_no' };
  assert.equal(say({ kind: 'option', option: 1 }, ran), 'With more sleep, a yes is 10 points more likely.');
  assert.equal(say({ kind: 'option', option: 0 }, ran), 'With less sleep, a yes is 10 points less likely.');
});

test('with several options, a link reason is about the option that was called', () => {
  const drink: Question = { id: 'drink', name: 'Drink', type: 'pick_one', options: ['tea', 'coffee', 'water'] };
  const dice = new Dice(11);
  const turns = Array.from({ length: 200 }, (_, i): Turn => {
    const isTired = dice.chance(0.5);
    const usual = isTired ? 1 : 0;
    return { clues: { tired: isTired }, weekday: i % 7, results: { drink: dice.chance(0.75) ? usual : 2 } };
  });
  let linkReasons = 0;
  for (const { call: c } of replay(drink, [tired], 'daily', turns).past) {
    if (c.reason.kind !== 'link' || c.claim.kind !== 'option') continue;
    linkReasons++;
    assert.equal(c.reason.link.outcome, c.claim.option);
  }
  assert.ok(linkReasons > 50);
});

test('a link is only given as the reason when it is proven and pushes the same way as the call', () => {
  let linkReasons = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const engine = new Engine(exercise, [tired], 'daily');
    for (const turn of tiredUser(seed, 120, () => 18)) {
      const next = engine.next(turn);
      if (next?.reason.kind === 'link' && next.reason.link.clue === 'tired') {
        linkReasons++;
        assert.equal(next.reason.link.stage, 'link');
        assert.ok(next.claim.kind === 'number' && next.claim.side === (turn.clues.tired ? 'under' : 'over'));
      }
      engine.add(turn);
    }
  }
  assert.ok(linkReasons > 200);
});
