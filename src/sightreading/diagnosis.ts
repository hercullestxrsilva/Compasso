import type { Exercise, ReadingHand } from './generator';
import { handNames, type Judge } from './judge';
import { barFinder, barNumbers } from './page';
import { comparedOf, median, stepsOf } from './timing';

/** What went on in a bar. */
export interface BarReport {
  bar: number;
  /** Notes to play in it. */
  notes: number;
  /** Notes left out, found only after a wrong key, or off the beat of the metronome. */
  missed: number;
  fixed: number;
  offBeat: number;
  /** Wrong keys, and how many of the notes left out had one in their place. */
  wrong: number;
  swapped: number;
  /** Wrong keys beyond the notes above, which usually had one each. */
  extra: number;
  /** Stops before one of its notes, going back included. */
  stops: number;
  /** How much slower than the rest of the piece, in %; 0 when it was not. */
  slower: number;
  /** Notes left out or found after a wrong key, by hand. */
  hands: Record<ReadingHand, number>;
  /** 0–100, or null when there was nothing to play or the student did not get there. */
  score: number | null;
}
/** Neighbouring bars to practise by themselves, and what happened there. */
export interface Passage {
  from: number;
  to: number;
  why: string;
}

/** A bar this secure needs no practice of its own. */
export const FIRM = 85;
/** Two mistakes in a bar are always worth a look: more notes than this do not dilute them. */
const DENSE = 12;
/** More than this is not a plan for a day. */
const MAX_PASSAGES = 4;
const MAX_BARS = 4;
/** Up to so much slower is phrasing; the last bars usually slow down more, on purpose. */
const FREE = 15,
  FREE_AT_END = 50;

/** What each bar of the piece asked from the student, in the order of the page. */
export function reportOf(exercise: Exercise, judge: Judge & { returns?: readonly number[] }): BarReport[] {
  const barOf = barFinder(exercise);
  const reports = new Map<number, BarReport>();
  for (const bar of barNumbers(exercise))
    reports.set(bar, {
      bar,
      notes: 0,
      missed: 0,
      wrong: 0,
      swapped: 0,
      fixed: 0,
      offBeat: 0,
      extra: 0,
      stops: 0,
      slower: 0,
      hands: { right: 0, left: 0 },
      score: null,
    });
  const at = (tick: number) => reports.get(barOf(tick))!;
  const found = new Set<number>();
  for (const { id, tick, hand } of judge.targets) {
    const report = at(tick),
      status = judge.statuses.get(id) ?? 'missed';
    report.notes++;
    if (status === 'missed' || status === 'fixed') {
      report[status]++;
      report.hands[hand]++;
      if (status === 'fixed') found.add(tick);
    } else if (status !== 'right') report.offBeat++;
  }
  for (const { tick } of judge.extras) at(tick).wrong++;
  for (const report of reports.values()) {
    const { missed, fixed, wrong } = report;
    // The other wrong keys came before a chord or a note that was found in the end.
    const looking = [...found].filter(tick => at(tick) === report).length;
    report.swapped = Math.min(missed, Math.max(0, wrong - looking));
    report.extra = Math.max(0, wrong - missed - fixed);
  }

  const steps = comparedOf(stepsOf(judge));
  const usual = steps.length ? median(steps.map(s => s.pace)) : 0;
  const byBar = new Map<BarReport, number[]>();
  for (const { tick, pace, stop } of steps) {
    const report = at(tick);
    // A stop is counted as such, and not as a slow bar too.
    if (stop) report.stops++;
    else byBar.set(report, [...(byBar.get(report) ?? []), pace]);
  }
  for (const [report, paces] of byBar)
    report.slower = Math.max(0, Math.round(100 * (median(paces) / usual - 1)));
  const returns = new Map<BarReport, number>();
  for (const tick of judge.returns ?? []) returns.set(at(tick), (returns.get(at(tick)) ?? 0) + 1);
  // Going back takes a stop as well: it is the same one.
  for (const [report, times] of returns) report.stops = Math.max(report.stops, times);

  const list = [...reports.values()];
  const signed = new Set(exercise.events.filter(e => e.marks?.includes('fermata')).map(e => barOf(e.tick)));
  list.forEach((report, i) => {
    if (!report.notes) return;
    const { notes, missed, fixed, offBeat, extra, stops } = report;
    if (signed.has(report.bar)) report.slower = 0;
    const free = i >= list.length - 2 ? FREE_AT_END : FREE;
    if (report.slower <= free) report.slower = 0;
    const wrong = Math.min(1, (missed + fixed + extra + offBeat / 2) / Math.min(notes, DENSE)),
      slow = Math.min(1, Math.max(0, report.slower - free) / 85);
    report.score = Math.round(100 * Math.max(0, 1 - wrong - slow / 2 - Math.min(2, stops) / 4));
  });
  return list;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "1 nota não tocada, 3 notas erradas, 1 parada, andamento até 30% abaixo do resto; quase tudo na mão esquerda" */
function whyOf(bars: BarReport[]) {
  const sum = (field: 'missed' | 'swapped' | 'wrong' | 'fixed' | 'offBeat' | 'stops') =>
    bars.reduce((total, bar) => total + bar[field], 0);
  const left = sum('missed') - sum('swapped'),
    wrong = sum('wrong'),
    slower = Math.max(...bars.map(bar => bar.slower));
  const parts = [
    left && count(left, 'nota não tocada', 'notas não tocadas'),
    wrong && count(wrong, 'nota errada', 'notas erradas'),
    sum('offBeat') && `${sum('offBeat')} fora do tempo`,
    sum('stops') && count(sum('stops'), 'parada', 'paradas'),
    // Twice as slow is half the tempo.
    slower && `andamento até ${Math.round((100 * slower) / (100 + slower))}% abaixo do resto`,
  ].filter(Boolean);
  if (!parts.length && sum('fixed')) parts.push('notas que não saíram todas as vezes');
  const hands = (['right', 'left'] as const).map(hand => bars.reduce((n, bar) => n + bar.hands[hand], 0));
  const most = hands[0] > hands[1] ? 0 : 1;
  const one =
    hands[0] + hands[1] >= 3 && hands[most] >= 0.8 * (hands[0] + hands[1])
      ? `; quase tudo na mão ${handNames[most ? 'left' : 'right']}`
      : '';
  return parts.join(', ') + one;
}

/** The hardest bars, joined with their neighbours, from the hardest passage to the easiest. */
export function passagesOf(reports: BarReport[], most = MAX_PASSAGES): Passage[] {
  const last = reports.length - 1;
  const weak = (i: number) => (reports[i]?.score ?? 100) < FIRM;
  const played = (i: number) => (reports[i]?.score ?? null) !== null;
  const runs: [number, number][] = [];
  for (let i = 0; i <= last; i++) {
    if (!weak(i)) continue;
    const run = runs.at(-1);
    // One firm bar between two weak ones is better practised with them.
    if (run && i - run[1] <= 2 && i - run[0] < MAX_BARS) run[1] = i;
    else if (run && i - run[1] === 1) run[1] = i;
    else runs.push([i, i]);
  }
  const passages = runs.flatMap(([from, to]) => {
    const parts = Math.ceil((to - from + 1) / MAX_BARS);
    return Array.from({ length: parts }, (_, p) => {
      const size = (to - from + 1) / parts;
      return [from + Math.round(p * size), from + Math.round((p + 1) * size) - 1] as [number, number];
    });
  });
  return passages
    .map(([from, to]) => {
      const bars = reports.slice(from, to + 1);
      const scores = bars.flatMap(bar => (bar.score === null ? [] : [bar.score]));
      return { from, to, why: whyOf(bars), score: scores.reduce((a, b) => a + b, 0) / scores.length };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, most)
    .map(({ from, to, why }) => {
      // The way into the next bar is part of the difficulty of a single one.
      if (from === to && !passages.some(([start]) => start === to + 1) && played(to + 1)) to++;
      else if (from === to && !passages.some(([, end]) => end === from - 1) && played(from - 1)) from--;
      return { from: reports[from].bar, to: reports[to].bar, why };
    });
}
/** Mean of the bars of a passage in a run of the whole piece, or null when it did not get there. */
export function scoreIn(perBar: readonly (number | null)[], { from, to }: Pick<Passage, 'from' | 'to'>) {
  const scores = perBar.slice(from - 1, to).filter(score => score !== null);
  return scores.length ? Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length) : null;
}
