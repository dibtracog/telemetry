'use client';

import { useEffect, useRef, useState } from 'react';
import type { Reveal } from '../../db/visits.ts';
import { withUnit } from '../../engine/language.ts';
import { Round, Skip, Spoken, useStage, widthOf, Words } from './scene/Scene.tsx';
import { isTaken, useKeys, useSprings } from './scene/motion.ts';
import { BLACK, radiusFor, rangeOf, short, WHITE } from './scene/shapes.ts';
import { bare, callWords } from './words.ts';

export type Judged = Reveal & { call: NonNullable<Reveal['call']> };
/** How unlikely I thought this was. */
const surprise = ({ call }: Judged): number => (call.verdict === 'called_it' ? 1 - call.sure : call.sure);
/** Only what I had called, the most surprising first. Without a call there is nothing to judge. */
export const judged = (reveals: Reveal[]): Judged[] => reveals.filter((r): r is Judged => r.call !== undefined).sort((a, b) => surprise(b) - surprise(a));

const RIGHT = 'called_it';
const FAINT = '#b4b4b4';

/** The first sentence is the verdict, the rest is what was behind it. */
function split(sentence: string): [string, string] {
  const end = sentence.indexOf('. ');
  return end < 0 ? [sentence, ''] : [sentence.slice(0, end + 1), sentence.slice(end + 2)];
}

/** How far a miss was, unless the sentence already says so. */
function distance({ call, result, unit, sentence }: Judged): string {
  if (call.claim.kind !== 'number' || call.verdict === RIGHT || / the line\b/.test(sentence)) return '';
  const off = result - call.claim.line;
  return off ? `${withUnit(Math.abs(off), unit)} ${off < 0 ? 'short of' : 'past'} my line.` : '';
}

/** A number and the line it had to pass, drawn the way it was answered: a bubble, and my call as a dotted ring. */
function Amount({ reveal, x, y }: { reveal: Judged; x: number; y: number }) {
  const { result, results, call, name, unit } = reveal;
  const line = call.claim.kind === 'number' ? call.claim.line : result;
  const usual = results.length ? rangeOf(results) : [0, 0];
  const scale = { min: Math.min(0, usual[0], result, line), max: Math.max(usual[1], result, line) || 1 };
  const [end, ring] = [result, line].map((v) => radiusFor(v, scale, 112, 218));
  const [started, setStarted] = useState(false);
  useEffect(() => setStarted(true), []);
  const [r] = useSprings([started ? end : 70], undefined, 170, 17);
  const words = short(result);
  const big = Math.min(end * 0.86, (end * 162) / widthOf(words, 100));
  const cracked = call.verdict !== RIGHT && call.claim.kind === 'number' && call.claim.side === 'under';
  const label = x - Math.max(end, ring) - 40;
  return (
    <>
      <circle cx={x} cy={y} r={Math.max(1, r)} fill={WHITE} />
      <g className="appear" style={{ animationDelay: '260ms' }}>
        <g className={cracked ? 'crack' : undefined}>
          <circle cx={x} cy={y} r={ring} fill="none" stroke={ring < end ? FAINT : WHITE} strokeWidth={5} strokeLinecap="round" strokeDasharray={cracked ? '10 26 2 18' : '2 13'} />
        </g>
        <Words x={label} y={y + 4} size={60} anchor="end">
          {callWords(call.claim)}
        </Words>
        <Words x={label} y={y + 44} size={30} anchor="end" thin>
          my call
        </Words>
      </g>
      {/* The words grow with their bubble. */}
      <g transform={`translate(${x} ${y}) scale(${Math.max(0.01, r / end)})`}>
        <Words x={0} y={end * -0.5} size={end * 0.2} width={end * 1.45} anchor="middle" thin fill={BLACK}>
          {name}
        </Words>
        <Words x={0} y={big * 0.35} size={big} anchor="middle" fill={BLACK}>
          {words}
        </Words>
        {unit && (
          <Words x={0} y={end * 0.64} size={end * 0.2} width={end * 1.25} anchor="middle" thin fill={BLACK}>
            {unit}
          </Words>
        )}
      </g>
    </>
  );
}

/** An option: my ring is around it when I was right, and next to it when I wasn't. */
function Choice({ reveal, x, y }: { reveal: Judged; x: number; y: number }) {
  const { result, options, call, name } = reveal;
  const right = call.verdict === RIGHT;
  const r = 196;
  const at = right ? x : x + 226;
  const of = { type: 'pick_one' as const, options };
  return (
    <>
      <g className="pop">
        <circle cx={at} cy={y} r={r} fill={WHITE} />
        <Words x={at} y={y - r * 0.46} size={40} width={r * 1.45} anchor="middle" thin fill={BLACK}>
          {name}
        </Words>
        <Words x={at} y={y + 34} size={120} width={r * 1.66} lines={2} anchor="middle" fill={BLACK}>
          {bare(of, result)}
        </Words>
      </g>
      <g className="appear" style={{ animationDelay: '260ms' }}>
        <circle cx={right ? x : x - 226} cy={y} r={right ? r + 22 : r} fill="none" stroke={WHITE} strokeWidth={5} strokeLinecap="round" strokeDasharray="2 13" />
        {right ? (
          <Words x={x} y={y + r * 0.62} size={30} anchor="middle" thin fill={BLACK}>
            my call
          </Words>
        ) : (
          <>
            <Words x={x - 226} y={y + 24} size={84} width={r * 1.6} lines={2} anchor="middle">
              {callWords(call.claim, options)}
            </Words>
            <Words x={x - 226} y={y + r * 0.62} size={30} anchor="middle" thin>
              my call
            </Words>
          </>
        )}
      </g>
    </>
  );
}

/** Between answering and the tree: was I right about you? Any key or click moves on. */
export function Verdict({ reveals, last, onDone }: { reveals: Judged[]; /** Where the final arrow leads. */ last: string; onDone: () => void }) {
  const { W, H } = useStage();
  const [index, setIndex] = useState(0);
  // The Enter that sent the last answer must not skip this as well.
  const since = useRef(Infinity);
  useEffect(() => {
    since.current = performance.now();
  }, []);
  const left = useRef(false);
  const leave = (): void => {
    if (left.current) return;
    left.current = true;
    onDone();
  };
  const next = (): void => {
    if (performance.now() - since.current < 300) return;
    if (index + 1 < reveals.length) setIndex(index + 1);
    else leave();
  };
  useKeys((event) => {
    if (event.repeat || isTaken(event)) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') next();
    else if (event.key === 'ArrowLeft') setIndex(Math.max(0, index - 1));
    else if (event.key === 'Escape' || event.key.toLowerCase() === 's') leave();
    else return;
    event.preventDefault();
  });

  const reveal = reveals[index];
  const [opening, rest] = split(reveal.sentence);
  const details = [rest, distance(reveal)].filter(Boolean);
  const number = reveal.call.claim.kind === 'number';
  // Said a moment after it is there, or a screen reader would miss it.
  const [said, setSaid] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSaid(`${reveal.name}: ${number ? withUnit(reveal.result, reveal.unit) : bare({ type: 'pick_one', options: reveal.options }, reveal.result)}. My call was ${callWords(reveal.call.claim, reveal.options)}. ${opening} ${details.join(' ')}`), 60);
    return () => clearTimeout(timer);
  }, [index]);

  const gap = Math.min(60, (W - 620) / reveals.length);
  const middle = H * 0.505;
  return (
    <>
      <rect x={0} y={0} width={W} height={H} fill="transparent" onClick={next} />
      <g key={index} style={{ pointerEvents: 'none' }}>
        <g className="pop" style={{ animationDelay: '430ms' }}>
          <Words x={W / 2} y={H * 0.205} size={112} width={W - 420} anchor="middle">
            {opening}
          </Words>
        </g>
        {number ? <Amount reveal={reveal} x={W / 2} y={middle} /> : <Choice reveal={reveal} x={W / 2} y={middle} />}
        <g className="appear" style={{ animationDelay: '620ms' }}>
          {details.map((d, i) => (
            <Words key={d} x={W / 2} y={H * 0.86 + (i - (details.length - 1) / 2) * 54} size={42} width={W - 420} anchor="middle" thin>
              {d}
            </Words>
          ))}
        </g>
      </g>
      {/* Filled when I was right and hollow when I wasn't, like every day so far. The ones to come stay secret. */}
      {reveals.length > 1 && (
        <g role="img" aria-label={`Call ${index + 1} of ${reveals.length}`}>
          {reveals.map((r, i) => (
            <circle key={i} cx={W / 2 + (i - (reveals.length - 1) / 2) * gap} cy={46} r={i === index ? 15 : 10} fill={i <= index && r.call.verdict === RIGHT ? WHITE : BLACK} stroke={i <= index ? WHITE : '#6b6b6b'} strokeWidth={4} />
          ))}
        </g>
      )}
      {index + 1 < reveals.length && <Skip onTap={leave} />}
      <Round x={W - 82} y={H - 100} sign="next" label={index + 1 < reveals.length ? 'Next call' : last} onTap={next} />
      <Spoken live>{said}</Spoken>
    </>
  );
}
