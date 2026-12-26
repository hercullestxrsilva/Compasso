import type { Exercise } from './generator';
import { midiOf } from './music';
import { tieSource } from './page';

/** A short, soft key sound: enough to check a pitch, not a piano sample. */
export function playTone(
  context: AudioContext,
  midi: number,
  {
    at = context.currentTime,
    seconds = 0.5,
    gain = 0.16,
    output = context.destination,
  }: { at?: number; seconds?: number; gain?: number; output?: AudioNode } = {},
) {
  const envelope = context.createGain();
  const end = at + Math.max(0.12, seconds);
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  envelope.gain.exponentialRampToValueAtTime(gain * 0.25, end);
  envelope.gain.exponentialRampToValueAtTime(0.0001, end + 0.09);
  envelope.connect(output);
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  for (const [type, multiple, level] of [
    ['triangle', 1, 1],
    ['sine', 2, 0.35],
  ] as const) {
    const oscillator = context.createOscillator(),
      part = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency * multiple;
    part.gain.value = level;
    oscillator.connect(part).connect(envelope);
    oscillator.start(at);
    oscillator.stop(end + 0.1);
  }
}

/** A grace note takes this much, in sixteenths, from the time before its note. */
const GRACE = 0.5;
/** The two short notes of a mordent, in sixteenths. */
const BITE = 0.5;
/**
 * Notes as they sound: a tie makes the first one longer, a trill alternates with the note above, and a mordent
 * touches the one below.
 */
export function soundingNotes(exercise: Exercise) {
  const notes: { midi: number; tick: number; ticks: number }[] = [];
  /** The note that sounds in each head, shared by the heads of a tie. */
  const sounding = new Map<string, (typeof notes)[number]>();
  exercise.events.forEach((event, index) => {
    const { tick, ticks, graces = [], trill, mordent } = event;
    graces.forEach((pitch, g) =>
      notes.push({
        midi: midiOf(pitch),
        tick: Math.max(0, tick - GRACE * (graces.length - g)),
        ticks: GRACE,
      }),
    );
    event.pitches.forEach((pitch, p) => {
      const from = event.tied || pitch.held ? tieSource(exercise, index, pitch) : null;
      let note = from && sounding.get(`${from.index}.${from.pitch}`);
      if (note) note.ticks += event.ticks;
      else if (mordent && p === event.pitches.length - 1 && ticks > 3 * BITE) {
        const midi = midiOf(pitch);
        notes.push({ midi, tick, ticks: BITE }, { midi: midiOf(mordent), tick: tick + BITE, ticks: BITE });
        notes.push((note = { midi, tick: tick + 2 * BITE, ticks: ticks - 2 * BITE }));
      } else {
        // It ends on the written note, so it always has an odd number of them.
        const times = trill && p === event.pitches.length - 1 ? 2 * Math.max(1, Math.floor(ticks)) + 1 : 1;
        for (let i = 0; i < times; i++)
          notes.push(
            (note = {
              midi: midiOf(i % 2 ? trill! : pitch),
              tick: tick + (i * ticks) / times,
              ticks: ticks / times,
            }),
          );
      }
      sounding.set(`${index}.${p}`, note!);
    });
  });
  return notes;
}

/** Plays the exercise; `onTick` follows it (null at the end). Returns a function that stops it. */
export function playExercise(
  context: AudioContext,
  exercise: Exercise,
  tickSeconds: number,
  totalTicks: number,
  onTick: (tick: number | null) => void,
) {
  const output = context.createGain();
  output.connect(context.destination);
  const start = context.currentTime + 0.12;
  for (const note of soundingNotes(exercise))
    playTone(context, note.midi, {
      at: start + note.tick * tickSeconds,
      seconds: note.ticks * tickSeconds * 0.94,
      output,
    });
  const timer = setInterval(() => {
    const tick = (context.currentTime - start) / tickSeconds;
    if (tick >= totalTicks) stop();
    else if (tick >= 0) onTick(tick);
  }, 40);
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    output.disconnect();
    onTick(null);
  }
  return stop;
}
