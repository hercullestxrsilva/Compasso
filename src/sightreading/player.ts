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

/** Notes as they sound: a tie makes the first one longer. */
export function soundingNotes(exercise: Exercise) {
  const notes: { midi: number; tick: number; ticks: number }[] = [];
  /** The note that sounds in each head, shared by the heads of a tie. */
  const sounding = new Map<string, (typeof notes)[number]>();
  exercise.events.forEach((event, index) =>
    event.pitches.forEach((pitch, p) => {
      const from = event.tied || pitch.held ? tieSource(exercise, index, pitch) : null;
      let note = from && sounding.get(`${from.index}.${from.pitch}`);
      if (note) note.ticks += event.ticks;
      else notes.push((note = { midi: midiOf(pitch), tick: event.tick, ticks: event.ticks }));
      sounding.set(`${index}.${p}`, note);
    }),
  );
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
