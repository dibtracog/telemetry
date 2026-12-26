// Deterministic walk-forward evaluation. Use another seed range for holdout checks.
import { Engine } from '../engine/engine.ts';
import { Dice, exercise, tired, useless } from '../engine/tests/fakes.ts';
import type { Question } from '../engine/types.ts';

const seed = Number(process.argv[2] ?? 100);
const binary: Question = { id: 'x', name: 'Result', type: 'yes_no' };
const choice: Question = { ...binary, type: 'pick_one', options: ['A', 'B', 'C'] };
const rows = [];
for (const name of ['random', 'constant', 'alternating', 'rare', 'three', 'weekday', 'drift', 'switch', 'overlap', 'missing', 'outlier', 'reversal', 'first week', 'long']) {
  const target = name === 'three' ? choice : ['random','constant','alternating','rare','switch','weekday'].includes(name) ? binary : exercise;
  const lengths = name === 'long' ? [2, 1500] : name === 'first week' ? [200, 7] : [20, 150];
  let n = 0, hits = 0, usual = 0, sure = 0, loss = 0, falseLinks = 0;
  const found: number[] = [], recovered: number[] = [];
  const start = performance.now();
  for (let user = 0; user < lengths[0]; user++) {
    const d = new Dice(seed + user);
    const engine = new Engine(target, [tired, useless[0]], 'daily');
    let falseLink = false, detected = false, adapted = false;
    for (let i = 0; i < lengths[1]; i++) {
      const t = d.chance(0.4);
      const clues = { tired: t, a: name === 'overlap' ? t : d.chance(0.5) };
      const x = 35 + 8 * d.bell();
      const value = name === 'random' ? d.chance(0.5) : name === 'constant' ? 1 : name === 'alternating' ? i%2 :
        name === 'rare' ? d.chance(0.04) : name === 'three' ? i%3 : name === 'weekday' ? Number(i%7 < 3) :
        name === 'switch' ? Number(i >= 75) : name === 'drift' ? x+i/3 :
        name === 'outlier' && i%29 === 0 ? 500 : x + (name === 'reversal' && i >= 75 ? 18 : -18)*t;
      if (name === 'missing' && d.roll() < 0.3) {
        engine.add({ clues, results: {} });
        continue;
      }
      engine.add({ clues, weekday: i%7, results: { [target.id]: Math.round(value) } });
      const links = engine.links().filter(l => l.stage === 'link');
      if (name !== 'overlap' && links.some(l => l.clue === 'a')) falseLink = true;
      if (!detected && links.some(l => l.clue === 'tired' && l.effect < 0)) {
        found.push(i+1);
        detected = true;
      }
      const last = engine.past.at(-1);
      if (name === 'switch' && !adapted && i >= 75 && last?.hit) {
        recovered.push(i-74);
        adapted = true;
      }
    }
    if (falseLink) falseLinks++;
    for (const p of engine.past) {
      n++;
      hits += Number(p.hit);
      usual += Number(p.usualHit);
      sure += p.call.sure;
      loss += (Number(p.hit) - p.call.sure)**2;
    }
  }
  const median = (a: number[]) => a.sort((a,b) => a-b)[Math.floor(a.length/2)] ?? '-';
  rows.push({name, n, accuracy: +(100*hits/n).toFixed(2), usual: +(100*usual/n).toFixed(2), confidence: +(100*sure/n).toFixed(2),
    brier: +(loss/n).toFixed(4), falseLinks: name === 'overlap' ? '-' : falseLinks, detected: found.length, day: median(found), recovery: median(recovered), ms: Math.round(performance.now()-start)});
}
console.table(rows);
