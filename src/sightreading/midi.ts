import { useSyncExternalStore } from 'react';

/** A key pressed on the MIDI piano; `time` is on the performance.now() clock. */
export type NoteListener = (midi: number, time: number) => void;
export type MidiState =
  /** Not asked yet. */
  | 'idle'
  | 'requesting'
  | 'ready'
  /** The browser has no Web MIDI (Safari, every browser on the iPad). */
  | 'unsupported'
  /** Web MIDI only exists on https and on this computer's own address. */
  | 'insecure'
  | 'denied'
  | 'failed';
export interface MidiStatus {
  state: MidiState;
  /** Names of the connected instruments. */
  inputs: string[];
  /** Last key heard, so the student can see that the cable works. */
  lastNote: number | null;
}

const initialState = (): MidiState =>
  typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
    ? 'idle'
    : typeof window !== 'undefined' && !window.isSecureContext
      ? 'insecure'
      : 'unsupported';

let status: MidiStatus = { state: initialState(), inputs: [], lastNote: null };
let access: MIDIAccess | null = null;
const listeners = new Set<() => void>(),
  noteListeners = new Set<NoteListener>();

function update(patch: Partial<MidiStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener();
}

/** The key of a note-on message, or null. A note-on with velocity 0 is a release. */
export function noteOn(data: ArrayLike<number> | null | undefined) {
  if (!data || data.length < 3 || (data[0] & 0xf0) !== 0x90 || !data[2]) return null;
  return data[1];
}

/** Pianos with two layers send each key twice, on two channels; nobody repeats a key this fast. */
const ECHO_MS = 25;
const heard = new Map<number, number>();
function onMessage(event: MIDIMessageEvent) {
  const midi = noteOn(event.data);
  if (midi === null) return;
  const time = event.timeStamp || performance.now();
  if (time - (heard.get(midi) ?? -Infinity) < ECHO_MS) return;
  heard.set(midi, time);
  update({ lastNote: midi });
  for (const listener of noteListeners) listener(midi, time);
}

function refresh() {
  if (!access) return;
  const connected = [...access.inputs.values()].filter(input => input.state === 'connected');
  for (const input of connected) input.onmidimessage = onMessage;
  update({ state: 'ready', inputs: connected.map(input => input.name?.trim() || 'Piano MIDI') });
}

/** Asks for the instruments; the browser shows its permission question the first time. */
export async function connectMidi(): Promise<MidiStatus> {
  if (access) refresh();
  if (access || initialState() !== 'idle' || status.state === 'requesting') return status;
  update({ state: 'requesting' });
  try {
    access = await navigator.requestMIDIAccess();
    // A piano switched on or plugged in later shows up by itself.
    access.onstatechange = refresh;
    refresh();
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    update({ state: name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'failed' });
  }
  return status;
}
/** Connects without a question when the student already allowed it on this address. */
export async function reconnectMidi() {
  if (access || initialState() !== 'idle') return;
  try {
    const permission = await navigator.permissions.query({ name: 'midi' as PermissionName });
    if (permission.state === 'granted') await connectMidi();
  } catch {
    /* Without the Permissions API, the student presses Conectar. */
  }
}

export function onMidiNote(listener: NoteListener) {
  noteListeners.add(listener);
  return () => {
    noteListeners.delete(listener);
  };
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const snapshot = () => status;
export const useMidi = () => useSyncExternalStore(subscribe, snapshot, snapshot);
