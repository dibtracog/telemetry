import { cameTrue, optionName } from './engine.ts';
import { WEEKDAY } from './clues.ts';
import type { Shift } from './shifts.ts';
import type { Call, Claim, Link, Pace, Question, Reason, Value } from './types.ts';

export type Verdict = 'called_it' | 'you_beat_me' | 'i_was_wrong';

/** You only beat it when the call was wrong and you landed on the winning side. */
export function verdict(claim: Claim, result: Value, target: Question): Verdict {
  if (cameTrue(claim, result)) return 'called_it';
  const win = target.win ?? 'none';
  const won =
    (claim.kind === 'number' && ((win === 'higher' && claim.side === 'under') || (win === 'lower' && claim.side === 'over'))) ||
    (claim.kind === 'option' && target.type === 'yes_no' && ((win === 'yes' && result === 1) || (win === 'no' && result === 0)));
  return won ? 'you_beat_me' : 'i_was_wrong';
}

type Band = 'hunch' | 'call' | 'firm';
type Stance = 'against' | 'with' | 'neutral';

const band = (sure: number): Band => (sure > 0.75 ? 'firm' : sure > 0.6 ? 'call' : 'hunch');

function stance(claim: Claim, target: Question): Stance {
  const win = target.win ?? 'none';
  if (win === 'none' || target.type === 'pick_one') return 'neutral';
  if (claim.kind === 'number') return (win === 'higher') === (claim.side === 'over') ? 'with' : 'against';
  return (win === 'yes') === (claim.option === 1) ? 'with' : 'against';
}

const HUNCH = ['My hunch: {c} {when}.', "I'm leaning towards {c} {when}.", 'Just a hunch: {c} {when}.'];

/** {n} is the line with its unit, {c} a short form of the claim, {when} is "tomorrow" or "this time". */
const NUMBER_WORDS: Record<'under' | 'over', Record<'call' | 'firm', Record<Stance, string[]>>> = {
  under: {
    call: {
      against: ["You won't reach {n} {when}.", "{n}? Not {when}.", "You'll fall short of {n} {when}."],
      with: ["You'll stay under {n} {when}.", "You'll keep it below {n} {when}.", 'Under {n} {when}. You can do it.'],
      neutral: ['Under {n} {when}.', 'Below {n} {when}.', "It'll stay under {n} {when}."],
    },
    firm: {
      against: ["You won't even reach {n} {when}.", "I'd be surprised if you reached {n} {when}.", "{n} {when}? I don't see it."],
      with: ["You'll stay under {n} {when}. I'd bet on it.", 'Under {n} {when}, I think.', "You'll keep it below {n} {when}. That's my bet."],
      neutral: ['Under {n} {when}. That\'s my call.', 'Below {n} {when}, I reckon.', "It won't reach {n} {when}."],
    },
  },
  over: {
    call: {
      against: ["You'll hit {n} {when}.", "You won't stay under {n} {when}.", "{n} or more {when}. Prove me wrong."],
      with: ["You'll hit {n} {when}.", "You'll make it to {n} {when}.", '{n} or more {when}.'],
      neutral: ['{n} or more {when}.', "It'll hit {n} {when}.", 'At least {n} {when}.'],
    },
    firm: {
      against: ["You'll hit {n} {when}, I think.", "I'd bet against staying under {n} {when}.", "You'll reach {n} {when}, I think."],
      with: ["You'll hit {n} {when}. I'd bet on it.", '{n} or more {when}, I think.', "You'll make {n} {when}. That's my bet."],
      neutral: ['{n} or more {when}. That\'s my call.', 'At least {n} {when}, I reckon.', "It'll hit {n} {when}, I think."],
    },
  },
};

const OPTION_WORDS: Record<'call' | 'firm', string[]> = {
  call: ["It'll be {o} {when}.", "I'm calling {o} {when}.", '{o} {when}.'],
  firm: ["It'll be {o} {when}. That\'s my call.", '{o} {when}, I reckon.', "{o} {when}. I'd bet on it."],
};

export const formatNumber = (x: number): string => String(Number(x.toFixed(6)));

export function withUnit(x: number, unit: string | undefined, rounded = false): string {
  const shown = rounded ? String(Math.abs(x) >= 3 ? Math.round(x) : Number(x.toFixed(1))) : formatNumber(x);
  if (!unit) return shown;
  return `${shown} ${shown === '1' && /^(minutes|hours|seconds|steps|days|pages|points|times|miles|kilometers|kilometres|reps|cups|dollars|rupees)$/i.test(unit) ? unit.slice(0, -1) : unit}`;
}

const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const fill = (text: string, parts: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (all, key: string) => parts[key] ?? all);

function saying(claim: Claim, target: Question): string | undefined {
  const s = target.sayings;
  if (!s) return undefined;
  if (claim.kind === 'number') return s[claim.side];
  return target.type === 'yes_no' ? (claim.option === 1 ? s.yes : s.no) : s.pick;
}

export type Sentence = { text: string; /** Remember this and pass it back, so wording never repeats twice in a row. */ wording: string };

export function claimSentence(call: Call, target: Question, pace: Pace, turn: number, lastWording?: string): Sentence {
  const { claim, sure } = call;
  const when = pace === 'daily' ? 'tomorrow' : 'this time';
  const b = band(sure);
  const parts: Record<string, string> = { when };
  let words: string[];
  if (claim.kind === 'number') {
    parts.n = withUnit(claim.line, target.unit);
    parts.line = formatNumber(claim.line);
    parts.c = claim.side === 'under' ? `under ${parts.n}` : `${parts.n} or more`;
    words = b === 'hunch' ? HUNCH : NUMBER_WORDS[claim.side][b][stance(claim, target)];
  } else {
    const name = optionName(target, claim.option);
    parts.option = name;
    parts.o = target.type === 'yes_no' ? `a ${name}` : name;
    parts.c = parts.o;
    words = b === 'hunch' ? HUNCH : OPTION_WORDS[b];
  }
  const own = b === 'hunch' ? undefined : saying(claim, target);
  if (own && lastWording !== 'own') return { text: fill(own, parts), wording: 'own' };
  let i = ((turn % words.length) + words.length) % words.length;
  if (words[i] === lastWording) i = (i + 1) % words.length;
  return { text: upperFirst(fill(words[i], parts)), wording: words[i] };
}

const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

/** "18 fewer minutes", or "20 points less likely" when the target isn't a number. */
export function effectWords(effect: number, target: Question, outcome?: number): string {
  if (target.type !== 'number') {
    const points = Math.round(Math.abs(effect) * 100);
    const what = target.type === 'yes_no' ? 'a yes' : optionName(target, outcome ?? 1);
    return `${what} is ${points} points ${effect < 0 ? 'less' : 'more'} likely`;
  }
  const size = withUnit(Math.abs(effect), target.unit, true);
  const word = effect < 0 ? 'fewer' : 'more';
  return target.unit ? size.replace(' ', ` ${word} `) : `${size} ${effect < 0 ? 'less' : 'more'}`;
}

export function reasonSentence(reason: Reason, target: Question, clues: Question[], claim: Claim): string {
  switch (reason.kind) {
    case 'early':
      return "I barely know you, but I'm calling it.";
    case 'usual':
      return "That's where you normally land.";
    case 'none':
      return '';
    case 'pattern': {
      const share = `${reason.hits} times out of ${reason.total}`;
      if (claim.kind === 'number') {
        const run = reason.previous.map((p) => (p === 'low' ? 'a low one' : 'a high one')).join(', then ');
        const side = claim.side === 'under' ? 'stayed under' : 'reached';
        return `After ${run}, you ${side} ${withUnit(claim.line, target.unit)} ${share}.`;
      }
      return `After ${reason.previous.join(', ')}, it was ${optionName(target, claim.option)} ${share}.`;
    }
    case 'link': {
      const { link, value } = reason;
      const words = effectWords(link.effect, target, link.outcome);
      const number = target.type === 'number';
      if (link.clue === WEEKDAY) return number ? `${DAYS[value]} usually mean ${words}.` : `On ${DAYS[value]}, ${words}.`;
      const clue = clues.find((c) => c.id === link.clue);
      const name = clue?.name ?? link.clue;
      if (clue?.type === 'number') {
        // Say it the way that led to this call: a low clue is explained by what less of it does.
        const upwards = claim.kind === 'number' ? claim.side === 'over' : claim.option === (link.outcome ?? 1);
        const more = link.effect > 0 === upwards;
        const change = more ? words : effectWords(-link.effect, target, link.outcome);
        const unit = withUnit(1, clue.unit ?? 'point').slice(2);
        return number ? `Each ${more ? `extra ${unit}` : `${unit} less`} of ${name.toLowerCase()} usually means ${change}.` : `With ${more ? 'more' : 'less'} ${name.toLowerCase()}, ${change}.`;
      }
      if (clue?.type === 'pick_one') return number ? `${name}: ${optionName(clue, value)} usually means ${words}.` : `${name}: with ${optionName(clue, value)}, ${words}.`;
      const sentence = number ? `${name} usually means ${words}` : `${name}: with a yes, ${words}`;
      return value === 1 ? `${sentence}.` : `${sentence}, and this time it's a no.`;
    }
  }
}

export function revealSentence(call: Call, result: Value, target: Question, previous: number[] = []): string {
  const { claim } = call;
  const sure = `${Math.round(call.sure * 100)}%`;
  const v = verdict(claim, result, target);
  const opening = v === 'called_it' ? 'Called it.' : v === 'you_beat_me' ? 'You beat me.' : 'I was wrong.';
  if (claim.kind === 'number' && previous.length >= 3) {
    const best = target.win === 'higher' ? previous.every(x => x < result) : target.win === 'lower' && previous.every(x => x > result);
    if (best) return `${opening} ${withUnit(result, target.unit)} is your best result so far.`;
    if (v !== 'called_it' && Math.abs(result - claim.line) <= 1 && Number.isInteger(claim.line) && Number.isInteger(result)) {
      const how = result === claim.line ? 'right on the line' : `${withUnit(1, target.unit)} from the line`;
      return `${opening} That was close. You landed ${how}.`;
    }
  }
  if (v === 'i_was_wrong' && call.sure >= 0.85) return `I got that wrong. I was ${sure} sure of my call.`;
  if (v === 'called_it') return `Called it. I was ${sure} sure.`;
  if (claim.kind === 'number') {
    const n = withUnit(claim.line, target.unit);
    return `${opening} I was ${sure} sure ${claim.side === 'under' ? `you wouldn't reach ${n}` : `you'd hit ${n}`}.`;
  }
  const name = optionName(target, claim.option);
  return `${opening} I was ${sure} sure it would be ${target.type === 'yes_no' ? `a ${name}` : name}.`;
}

/** A link on its own, away from any call: "Being tired usually means 18 fewer minutes the next day." */
export function linkSentence(link: Link, target: Question, clues: Question[], when: 'next' | 'same' | 'entry'): string {
  const up = link.effect > 0;
  const about = link.outcome ?? 1;
  const claim: Claim = target.type === 'number' ? { kind: 'number', side: up ? 'over' : 'under', line: 0 } : { kind: 'option', option: up ? about : about + 1 };
  const said = reasonSentence({ kind: 'link', link, value: link.option ?? 1 }, target, clues, claim);
  // A weekday is about its own day, so "the next day" would be wrong.
  return when === 'entry' || link.clue === WEEKDAY ? said : `${said.slice(0, -1)} ${when === 'next' ? 'the next day' : 'the same day'}.`;
}

/** The size written on a link: "−18", or "+20 pts" when the target isn't a number. */
export function linkLabel(link: Link, target: Question): string {
  const size = target.type === 'number' ? withUnit(Math.abs(link.effect), undefined, true) : `${Math.round(Math.abs(link.effect) * 100)} pts`;
  return `${link.effect < 0 ? '−' : '+'}${size}`;
}

/** What changed about you, in one sentence. */
export function shiftSentence(shift: Shift, target: Question, clues: Question[]): string {
  const { before, now } = shift;
  if (shift.clue === undefined) {
    if (target.type === 'number') return `${target.name} moved from about ${withUnit(before, undefined, true)} to ${withUnit(now, target.unit, true)}.`;
    const what = target.type === 'yes_no' ? 'a yes' : optionName(target, shift.outcome ?? 1);
    return `${target.name}: ${what} went from ${Math.round(before * 100)}% to ${Math.round(now * 100)}% of the time.`;
  }
  const clue = clues.find((c) => c.id === shift.clue);
  const name = `${clue?.name ?? 'A clue'}${clue && shift.option !== undefined ? ` (${optionName(clue, shift.option)})` : ''}`;
  if (target.type === 'number' && clue?.type !== 'number') return `${name} used to mean ${effectWords(before, target)}. Lately it's ${effectWords(now, target)}.`;
  const change = before * now < 0 && Math.abs(now) > Math.abs(before) / 2 ? 'turned around' : Math.abs(now) > Math.abs(before) ? 'got stronger' : 'faded';
  return `The link between ${name} and ${target.name} ${change}.`;
}

/** What it takes to prove the call wrong. It only "beats me" when it is also the better result. */
export function dareSentence(claim: Claim, target: Question): string {
  const end = (won: boolean): string => (won ? 'beats me.' : 'proves me wrong.');
  if (claim.kind === 'number') {
    const n = withUnit(claim.line, target.unit);
    if (stance(claim, target) === 'with') return "I'm backing you on this one.";
    return claim.side === 'under' ? `${n} or more ${end(target.win === 'higher')}` : `Under ${n} ${end(target.win === 'lower')}`;
  }
  if (target.type !== 'yes_no') return 'Anything else proves me wrong.';
  if (stance(claim, target) === 'with') return "I'm backing you on this one.";
  return claim.option === 1 ? `A no ${end(target.win === 'no')}` : `A yes ${end(target.win === 'yes')}`;
}

/** Observations describe actual entries, including during the first week. */
export function observation(target: Question, values: number[]): string {
  if (!values.length) return '';
  const n = values.length;
  const display = (v: number) => target.type === 'number' ? withUnit(v, target.unit) : optionName(target, v);
  if (n === 1) return `I'm going on one result so far (${display(values[0])}).`;
  const low = Math.min(...values), high = Math.max(...values);
  if (low === high) return `All ${n} results were ${display(low)}.`;
  if (target.type === 'number') return `Your last ${n} results ranged from ${display(low)} to ${display(high)}.`;
  const last = values[n - 1];
  const matches = values.filter(v => v === last).length;
  return `You picked "${display(last)}" in ${matches} of your last ${n} entries.`;
}
