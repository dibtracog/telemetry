// Compare engines on the same users. Example: node scripts/benchmark-changes.ts 5600
import { Engine } from '../engine/engine.ts';
import { ENGINE_VERSION } from '../engine/settings.ts';
import { Dice, exercise, tired, tiredUser } from '../engine/tests/fakes.ts';
import type { Question } from '../engine/types.ts';

const first = Number(process.argv[2] ?? 5600);
const users = 50;
const scenarios = ['steady', 'up', 'down', 'reverse', 'blip', 'first', 'spikes', 'binary', 'options', 'rare', 'random'];
console.log('Engine', ENGINE_VERSION, 'seeds', first, 'to', first + users - 1);

function evaluate(name: string) {
  const categorical = ['binary', 'options', 'rare', 'random'].includes(name);
  const target: Question = categorical
    ? { ...exercise, type: name === 'options' ? 'pick_one' : 'yes_no', options: ['a', 'b', 'c'] }
    : exercise;
  let hits = 0, usual = 0, brier = 0, sure = 0, count = 0, distance = 0, far = 0, restarts = 0;
  for (let seed = first; seed < first + users; seed++) {
    const dice = new Dice(seed);
    const engine = new Engine(target, categorical ? [] : [tired], 'daily');
    const days = tiredUser(seed, 145, i => name === 'reverse' && i >= 100 ? -18 : 18);
    for (const [i, day] of days.entries()) {
      const delta = i < 100 ? 0 : name === 'up' ? 40 : name === 'down' ? -40 : 0;
      let x = day.results.exercise! + delta;
      if ((name === 'blip' && i === 99) || (name === 'first' && i === 0) || (name === 'spikes' && i % 29 === 0)) x = 1e6;
      if (categorical) {
        x = name === 'rare' ? dice.chance(0.04) : name === 'random' ? dice.chance(0.5) : i < 100 ? 0 : name === 'options' ? 2 : 1;
      }
      day.results.exercise = x;
      engine.add(day);
      const early = name === 'first' || name === 'spikes';
      if (early ? i < 10 || i >= 100 : i < 100 || i >= 125) continue;
      const { call, hit, usualHit } = engine.past.at(-1)!;
      count++;
      hits += Number(hit);
      usual += Number(usualHit);
      sure += call.sure;
      brier += (call.sure - Number(hit)) ** 2;
      if (call.claim.kind === 'number') {
        // Distance to the generating centre, before rounding and truncation.
        // A line is a threshold, not a point estimate. This catches trivial
        // but high-scoring lines thousands of units outside normal activity.
        const centre = 24 + delta + (name === 'reverse' ? 18 : -18) * day.clues.tired!;
        const difference = Math.abs(call.claim.line - centre);
        distance += difference;
        if (difference > 50) far++;
      }
    }
    restarts += engine.restarts;
  }
  const percent = (value: number) => +(100 * value / count).toFixed(1);
  return { name, count, hit: percent(hits), usual: percent(usual), confidence: percent(sure),
    brier: +(brier / count).toFixed(4), distance: categorical ? '-' : +(distance / count).toFixed(2), far, restarts };
}

console.table(scenarios.map(evaluate));
