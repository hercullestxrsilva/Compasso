import { useCallback, useEffect, useRef } from 'react';
import { playTone } from '../../sightreading/player';

/** Chords, one after the other, on the app's own sound. A new one silences the one before. */
export function useSound() {
  const audio = useRef<AudioContext | null>(null),
    playing = useRef<GainNode | null>(null);
  const play = useCallback((chords: readonly (readonly number[])[], seconds = 1.4) => {
    // Browsers only open the sound inside a click or a key press; until then there is nothing to hear.
    if (!audio.current || audio.current.state === 'closed') audio.current = new AudioContext();
    const context = audio.current;
    void context.resume().catch(() => {});
    playing.current?.disconnect();
    const output = context.createGain();
    output.connect(context.destination);
    playing.current = output;
    chords.forEach((keys, i) => {
      for (const midi of keys)
        playTone(context, midi, {
          at: context.currentTime + 0.03 + i * seconds,
          seconds: seconds * 0.9,
          gain: 0.12,
          output,
        });
    });
  }, []);
  const silence = useCallback(() => playing.current?.disconnect(), []);
  useEffect(
    () => () => {
      void audio.current?.close().catch(() => {});
      audio.current = null;
    },
    [],
  );
  return { play, silence };
}
