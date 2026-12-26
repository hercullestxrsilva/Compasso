import type { Page } from '@playwright/test';

/** A MIDI piano made of JavaScript: window.piano.press(midi) sends what a real one would. */
export async function plugPiano(page: Page, answer: 'ready' | 'denied' | 'empty' = 'ready') {
  await page.addInitScript(answer => {
    type Input = { name: string; state: string; onmidimessage: ((e: unknown) => void) | null };
    const pressed = new Map<number, number>();
    const input: Input = { name: 'Piano de teste', state: 'connected', onmidimessage: null };
    const access = {
      inputs: new Map(answer === 'empty' ? [] : [['1', input]]),
      onstatechange: null as (() => void) | null,
    };
    Object.assign(window, {
      piano: {
        press: (midi: number) => {
          // No hand repeats a key in less than 25 ms, and the app takes that for an echo of the piano.
          const time = Math.max(performance.now(), (pressed.get(midi) ?? -Infinity) + 30);
          pressed.set(midi, time);
          const send = (data: number[]) =>
            input.onmidimessage?.({ data: new Uint8Array(data), timeStamp: time });
          send([0x90, midi, 80]);
          send([0x80, midi, 0]);
        },
        plug: () => {
          access.inputs.set('1', input);
          access.onstatechange?.();
        },
      },
    });
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => {
        if (answer === 'denied') throw new DOMException('no', 'NotAllowedError');
        return access;
      },
    });
  }, answer);
}
export const press = (page: Page, midi: number) =>
  page.evaluate(
    midi => (window as unknown as { piano: { press: (n: number) => void } }).piano.press(midi),
    midi,
  );
