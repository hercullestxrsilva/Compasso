import type { Exercise, ReadingHand, Target } from './generator';
import { targetsOf } from './generator';
import { midiOf, pitchName } from './music';
import { clefAlter } from './page';

/** right: first try, in time. fixed: right after a wrong key (or a hint). early/late: right key, off the beat. */
export type NoteStatus = 'right' | 'fixed' | 'early' | 'late' | 'missed';
/** A key that was not in the score, placed where it was played. */
export interface ExtraNote {
  midi: number;
  tick: number;
}
export interface Judge {
  readonly targets: Target[];
  readonly statuses: ReadonlyMap<string, NoteStatus>;
  readonly extras: readonly ExtraNote[];
  /** When each note was played, in seconds; only the differences between them mean something. */
  readonly played: ReadonlyMap<string, number>;
  /** Instants reached by a repeat sign: the time since the note before them on the page says nothing. */
  readonly breaks?: ReadonlySet<number>;
}

/** Keys that decorate a note, and the stretch of the page (in sixteenths) where they may be played. */
interface Ornament {
  midi: number;
  from: number;
  to: number;
}
/**
 * Grace notes, trills and mordents are welcome, but not asked for: playing them, or not, does not change the
 * result.
 */
export function ornamentsOf(exercise: Exercise): Ornament[] {
  return exercise.events.flatMap(({ tick, ticks, pitches, graces = [], trill, mordent }) => [
    ...graces.map(p => ({ midi: midiOf(p), from: tick - 1, to: tick + 1 })),
    // While it lasts, a trill also repeats its own note.
    ...(trill ? [trill, ...pitches].map(p => ({ midi: midiOf(p), from: tick, to: tick + ticks })) : []),
    // Editions differ on the note below: the one of the key, or a semitone.
    ...(mordent
      ? [midiOf(mordent), midiOf(pitches[pitches.length - 1]) - 1, ...pitches.map(midiOf)].map(midi => ({
          midi,
          from: tick,
          to: tick + ticks,
        }))
      : []),
  ]);
}

/** "No meu tempo": the score waits for every note of a moment before it moves on. */
export class WaitJudge implements Judge {
  readonly targets: Target[];
  readonly statuses = new Map<string, NoteStatus>();
  readonly extras: ExtraNote[] = [];
  readonly played = new Map<string, number>();
  private readonly moments: Target[][] = [];
  private readonly touched = new Set<string>();
  private readonly ornaments: Ornament[];
  private at = 0;
  constructor(exercise: Exercise) {
    this.targets = targetsOf(exercise);
    this.ornaments = ornamentsOf(exercise);
    for (const target of this.targets) {
      const last = this.moments.at(-1);
      if (last?.[0].tick === target.tick) last.push(target);
      else this.moments.push([target]);
    }
  }
  get done() {
    return this.at >= this.moments.length;
  }
  /** Notes still to be played before the score moves on. */
  get pending() {
    return (this.moments[this.at] ?? []).filter(t => !this.statuses.has(t.id));
  }
  get tick() {
    return this.moments[this.at]?.[0].tick ?? null;
  }
  /** `heard`, in seconds from any start, does not change the answer: it only tells the pulse. */
  press(midi: number, heard?: number): 'right' | 'wrong' | 'ignored' {
    if (this.done) return 'ignored';
    const moment = this.moments[this.at];
    // Where both hands meet on a key, pressing it once plays both notes.
    const played = this.pending.filter(t => t.midi === midi);
    if (!played.length) {
      // Playing again a key that this chord already has does no harm.
      if (moment.some(t => t.midi === midi)) return 'ignored';
      const { tick } = moment[0];
      if (this.ornaments.some(o => o.midi === midi && o.from <= tick && tick <= o.to)) return 'ignored';
      this.extras.push({ midi, tick: moment[0].tick });
      this.help();
      return 'wrong';
    }
    for (const { id } of played) {
      this.statuses.set(id, this.touched.has(id) ? 'fixed' : 'right');
      if (heard !== undefined) this.played.set(id, heard);
    }
    if (!this.pending.length) this.at++;
    return 'right';
  }
  /** The notes still missing no longer count as read at first sight. */
  help() {
    for (const target of this.pending) this.touched.add(target.id);
  }
}

/** How far from the beat a note may be: still in time, and still recognised as that note (seconds). */
export function tolerance(beatSeconds: number) {
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  return { inTime: clamp(beatSeconds * 0.18, 0.08, 0.16), match: clamp(beatSeconds * 0.45, 0.2, 0.45) };
}

/** "Com metrônomo": the pulse goes on, and each key is compared with the score at that instant. */
export class TempoJudge implements Judge {
  readonly targets: Target[];
  readonly statuses = new Map<string, NoteStatus>();
  readonly extras: ExtraNote[] = [];
  readonly played = new Map<string, number>();
  private readonly limits: { inTime: number; match: number };
  private readonly ornaments: Ornament[];
  constructor(
    exercise: Exercise,
    private readonly tickSeconds: number,
    beatSeconds: number,
  ) {
    this.targets = targetsOf(exercise);
    this.ornaments = ornamentsOf(exercise);
    this.limits = tolerance(beatSeconds);
  }
  /**
   * `time` in seconds from the first bar; negative during the count-in. The clock of the audio moves in steps:
   * `heard`, from a finer one, tells how even the notes were.
   */
  press(midi: number, time: number, heard = time): NoteStatus | 'wrong' | 'ignored' {
    let best: Target | undefined,
      off = Infinity;
    for (const target of this.targets) {
      if (target.midi !== midi || this.statuses.has(target.id)) continue;
      const distance = time - target.tick * this.tickSeconds;
      if (Math.abs(distance) <= this.limits.match && Math.abs(distance) < Math.abs(off)) {
        best = target;
        off = distance;
      }
    }
    const { inTime, match } = this.limits;
    // Part of an ornament, rather than a note of the same name that is still to come.
    if (
      Math.abs(off) > inTime &&
      this.ornaments.some(
        o =>
          o.midi === midi &&
          time >= o.from * this.tickSeconds - inTime &&
          time <= o.to * this.tickSeconds + inTime,
      )
    )
      return 'ignored';
    if (!best) {
      // Finding the hands' position during the count-in is not a mistake.
      if (time < -match) return 'ignored';
      this.extras.push({ midi, tick: Math.max(0, time / this.tickSeconds) });
      return 'wrong';
    }
    const status = Math.abs(off) <= inTime ? 'right' : off < 0 ? 'early' : 'late';
    // Where both hands meet on a key, pressing it once plays both notes.
    for (const target of this.targets)
      if (target.midi === midi && target.tick === best.tick) {
        this.statuses.set(target.id, status);
        this.played.set(target.id, heard);
      }
    return status;
  }
  /** Marks what can no longer be played. Returns true when something changed. */
  expire(time: number) {
    let changed = false;
    for (const target of this.targets)
      if (!this.statuses.has(target.id) && time > target.tick * this.tickSeconds + this.limits.match) {
        this.statuses.set(target.id, 'missed');
        changed = true;
      }
    return changed;
  }
  finish() {
    this.expire(Infinity);
  }
}

export interface ReadingResult {
  total: number;
  right: number;
  fixed: number;
  early: number;
  late: number;
  missed: number;
  extra: number;
  /** 0–100. */
  score: number;
}
/**
 * Notes right at first sight over all notes; the right key off the beat is worth half. A wrong key usually
 * leaves its note unplayed, so only the keys beyond those lower the score again.
 */
export function resultOf(judge: Judge): ReadingResult {
  const count = (status: NoteStatus) => [...judge.statuses.values()].filter(s => s === status).length;
  const total = judge.targets.length,
    [right, fixed, early, late] = [count('right'), count('fixed'), count('early'), count('late')];
  const missed = total - right - fixed - early - late,
    extra = judge.extras.length;
  // Where the score waits, a wrong key already turned its note into "fixed", however many tries it took.
  const surplus = judge instanceof WaitJudge ? 0 : Math.max(0, extra - missed - fixed);
  const score = total ? Math.round((100 * (right + (early + late) / 2)) / (total + surplus)) : 0;
  return { total, right, fixed, early, late, missed, extra, score };
}

export const handNames: Record<ReadingHand, string> = { right: 'direita', left: 'esquerda' };
/** Notes reached by passing the thumb under the hand, or the hand over the thumb, where the page has both fingers. */
export function turnsOf({ events }: Exercise) {
  const turns = new Set<number>();
  const last: Partial<Record<ReadingHand, number>> = {};
  events.forEach(({ hand, pitches, finger, part }, i) => {
    const from = events[last[hand] ?? -1];
    last[hand] = i;
    if (!finger || !from?.finger || part || from.part || pitches.length !== 1 || from.pitches.length !== 1)
      return;
    const rise = (midiOf(pitches[0]) - midiOf(from.pitches[0])) * (hand === 'right' ? 1 : -1);
    if ((finger === 1 || from.finger === 1) && rise * (finger - from.finger) < 0) turns.add(i);
  });
  return turns;
}
/**
 * One sentence about what to look at next, from the clearest pattern in the mistakes. A technique study is meant
 * to be repeated, a reading exercise to be left behind. `even`: whether the notes kept the pulse, when measured.
 */
export function insightOf(exercise: Exercise, judge: Judge, study = false, even?: boolean): string {
  const result = resultOf(judge);
  const failed = judge.targets.filter(t =>
    ['missed', 'fixed'].includes(judge.statuses.get(t.id) ?? 'missed'),
  );
  const pitchOf = (t: Target) => exercise.events[t.event].pitches[t.pitch];

  // A white key played where the key signature asks for a sharp or a flat.
  for (const target of failed) {
    const pitch = pitchOf(target);
    if (!pitch.alter || pitch.alter !== clefAlter(exercise, pitch.step, target.tick)) continue;
    const plain = midiOf({ ...pitch, alter: 0 });
    if (judge.extras.some(e => e.midi === plain && Math.abs(e.tick - target.tick) <= 2))
      return `Confira a armadura antes de começar: aqui todo ${pitchName({ ...pitch, alter: 0 })} é ${pitchName(pitch)}.`;
  }
  const played = result.right + result.early + result.late;
  if (result.early >= 3 && result.early >= 2 * result.late && result.early >= played * 0.2)
    return `Você tende a correr: ${result.early} notas saíram antes do tempo. Tente um andamento mais lento.`;
  if (result.late >= 3 && result.late >= 2 * result.early && result.late >= played * 0.2)
    return `Você tende a atrasar: ${result.late} notas saíram depois do tempo. Leia um pouco à frente do que toca.`;

  if (study) {
    const turns = turnsOf(exercise);
    for (const hand of exercise.hands) {
      const mine = failed.filter(t => t.hand === hand),
        turned = mine.filter(t => turns.has(t.event));
      if (turned.length >= 2 && turned.length >= mine.length / 2)
        return `Na mão ${handNames[hand]}, os erros vieram nas passagens do polegar. Repita devagar só as notas em volta delas.`;
    }
  }
  const byPitch = new Map<string, { name: string; hand: ReadingHand; times: number }>();
  for (const target of failed) {
    const pitch = pitchOf(target),
      id = `${target.hand}${pitch.step}`;
    const entry = byPitch.get(id) ?? { name: pitchName(pitch), hand: target.hand, times: 0 };
    entry.times++;
    byPitch.set(id, entry);
  }
  const worst = [...byPitch.values()].sort((a, b) => b.times - a.times)[0];
  if (worst?.times >= 2 && worst.times >= failed.length / 2)
    return `A nota que mais escapou foi ${worst.name}, na mão ${handNames[worst.hand]}: ${worst.times} vezes.`;

  if (exercise.hands.length === 2 && failed.length >= 3) {
    const rate = (hand: ReadingHand) =>
      failed.filter(t => t.hand === hand).length /
      Math.max(1, judge.targets.filter(t => t.hand === hand).length);
    const gap = rate('left') - rate('right');
    if (Math.abs(gap) >= 0.2)
      return `A mão ${handNames[gap > 0 ? 'left' : 'right']} pediu mais atenção. Leia só a parte dela antes de juntar.`;
  }
  const leaps = failed.filter(t => {
    const line = exercise.events.filter(e => e.hand === t.hand && e.pitches.length);
    const at = line.indexOf(exercise.events[t.event]);
    return at > 0 && Math.abs(line[at].pitches.at(-1)!.step - line[at - 1].pitches.at(-1)!.step) >= 3;
  });
  if (leaps.length >= 2 && leaps.length >= failed.length / 2)
    return 'Os erros vieram nos saltos. Meça o intervalo com os olhos antes de mover a mão.';
  if (study) {
    if (result.score >= 90 && even !== undefined)
      return even
        ? 'Seguro e regular. Suba um pouco o andamento.'
        : 'As notas estão seguras. Antes de acelerar, iguale o tempo entre elas.';
    if (result.score >= 90)
      return 'Está seguro. Se o som saiu igual em todas as notas, suba um pouco o andamento.';
    if (result.score >= 70)
      return 'Bom caminho. Veja as marcas na partitura e repita devagar o trecho delas.';
    return 'Tente mais devagar, ou uma mão de cada vez, até todas as notas saírem.';
  }
  if (result.score >= 90) return 'Leitura segura. Mantenha o pulso e os olhos à frente.';
  if (result.score >= 70)
    return `Bom caminho. Veja as marcas na partitura e siga para ${exercise.printed ? 'a próxima peça' : 'um exercício novo'}.`;
  if (exercise.printed) return 'Tente mais devagar, ou uma mão de cada vez: ler com folga também é treino.';
  return 'Tente mais devagar, ou volte um nível: ler com folga também é treino.';
}
