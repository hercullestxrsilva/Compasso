import { midiOf, pitchName, type Pitch } from '../sightreading/music';
import {
  above,
  chordTones,
  degreeRoot,
  nameOf,
  near,
  qualityName,
  triad,
  type Chord,
  type Degree,
  type Quality,
} from './chords';
import { byEar, choose, joined, playChord, roundOf, shuffle, type NotesQuestion, type Recipe } from './kit';
import {
  formulaText,
  intervalNamed,
  intervalOf,
  intervals,
  modeColour,
  modes,
  scaleForms,
  scaleOn,
  type IntervalName,
  type ScaleForm,
} from './theory';

const names = (notes: readonly Pitch[]) => notes.map(pitchName).join(' – ');
const keysOf = (notes: readonly Pitch[]) => notes.map(midiOf);
/** "Lá menor harmônica", "Pentatônica maior de Dó". */
export function scaleLabel(root: Pitch, form: ScaleForm) {
  const [name] = scaleForms[form],
    note = pitchName(root);
  if (name.startsWith('pentatônica')) return `Pentatônica${name.slice('pentatônica'.length)} de ${note}`;
  return name === 'de blues' || name === 'alterada' ? `Escala ${name} de ${note}` : `${note} ${name}`;
}
const semitones = (count: number) => (count === 1 ? '1 semitom' : `${count} semitons`);
/** An interval of the round, from a note of the scale that writes it without double signs. */
function intervalOn(key: string, name: IntervalName, order: readonly number[]) {
  const step = intervalOf(intervalNamed(name));
  const pairs = order.map(degree => {
    const low = near(degreeRoot(key, degree), 65.5);
    return [low, above(low, step)] as const;
  });
  const [low, high] = pairs.find(([, note]) => Math.abs(note.alter) < 2) ?? pairs[0];
  return { low, high, semitones: step[1] };
}
const all = intervals.map(([name]) => name);

export const basicDrills = {
  'que-intervalo': (key, rng) =>
    roundOf(rng, all).map(name => {
      const { low, high, semitones: size } = intervalOn(key, name, shuffle(rng, [1, 2, 3, 4, 5, 6]));
      const at = all.indexOf(name);
      // The neighbours are the ones that look alike.
      const others = shuffle(
        rng,
        all.filter((_, i) => i !== at && Math.abs(i - at) <= 3),
      ).slice(0, 3);
      return choose(
        {
          prompt: `${pitchName(low)} → ${pitchName(high)}`,
          about: 'Que intervalo é, subindo da primeira nota para a segunda?',
          sound: [[midiOf(low)], [midiOf(high)], [midiOf(low), midiOf(high)]],
          explain: `De ${pitchName(low)} a ${pitchName(high)} há ${semitones(size)}: ${name}.`,
          topic: name,
        },
        all.filter(n => n === name || others.includes(n)),
        name,
      );
    }),
  'toque-intervalo': (key, rng) =>
    roundOf(rng, all).map((name): NotesQuestion => {
      const { low, high, semitones: size } = intervalOn(key, name, shuffle(rng, [1, 2, 3, 4, 5, 6]));
      return {
        kind: 'notes',
        prompt: `${name[0].toUpperCase()}${name.slice(1)}`,
        about: `Toque ${pitchName(low)} e, depois, a nota que forma este intervalo acima`,
        notes: [low, high],
        explain: `${names([low, high])}: ${semitones(size)}.`,
        topic: name,
      };
    }),
  'ouvido-intervalos': (key, rng) => {
    const options: IntervalName[] = ['2ª maior', '3ª menor', '3ª maior', '4ª justa', '5ª justa', 'oitava'];
    return roundOf(rng, options).map(name => {
      const { low, high } = intervalOn(key, name, shuffle(rng, [1, 2, 3, 4, 5, 6]));
      return choose(
        {
          prompt: 'Que intervalo é este?',
          about: 'As duas notas soam uma de cada vez e depois juntas.',
          sound: [[midiOf(low)], [midiOf(high)], [midiOf(low), midiOf(high)]],
          explain: `Era ${name}: ${names([low, high])}.`,
          topic: `${name} de ouvido`,
        },
        options,
        name,
      );
    });
  },

  'toque-escala': (key, rng) => {
    const pool: [Degree, ScaleForm][] = [
      [1, 'major'],
      [1, 'major-five'],
      [1, 'lydian'],
      [1, 'mixolydian'],
      [6, 'natural'],
      [6, 'harmonic'],
      [6, 'melodic'],
      [6, 'minor-five'],
      [6, 'blues'],
    ];
    return roundOf(rng, pool).map(([degree, form]): NotesQuestion => {
      const notes = scaleOn(degreeRoot(key, degree), form),
        title = scaleLabel(notes[0], form);
      return {
        kind: 'notes',
        prompt: title,
        about: `Suba até a oitava: ${formulaText(scaleForms[form][1])}`,
        notes,
        explain: `${names(notes)}.`,
        topic: title,
      };
    });
  },
  'que-modo': (key, rng) =>
    roundOf(rng, modes).map(mode => {
      const root = degreeRoot(key, modes.indexOf(mode) + 1),
        notes = scaleOn(root, mode),
        name = scaleForms[mode][0];
      return choose(
        {
          prompt: `${pitchName(root)} a ${pitchName(root)}`,
          about: `Com as notas da escala de ${pitchName(degreeRoot(key, 1))} maior. Que modo é?`,
          sound: notes.map(n => [midiOf(n)]),
          pace: 0.35,
          explain: `${pitchName(root)} ${name}, ${modeColour[mode]}: ${names(notes)}.`,
          topic: `modo ${name}`,
        },
        modes.map(m => scaleForms[m][0]),
        name,
      );
    }),
  'ouvido-escalas': (key, rng) => {
    const forms: ScaleForm[] = ['major', 'natural', 'harmonic', 'major-five', 'blues'];
    return roundOf(rng, forms).map(form => {
      const notes = scaleOn(degreeRoot(key, form === 'major' || form === 'major-five' ? 1 : 6), form);
      return choose(
        {
          prompt: 'Que escala é esta?',
          about: 'Conte as notas e ouça a terceira: maior ou menor?',
          sound: notes.map(n => [midiOf(n)]),
          pace: 0.4,
          explain: `Era ${scaleLabel(notes[0], form)}: ${names(notes)}.`,
          topic: `escala ${scaleForms[form][0]}`,
        },
        forms.map(f => scaleForms[f][0]),
        scaleForms[form][0],
      );
    });
  },
  'ouvido-modos': (key, rng) => {
    const forms = ['dorian', 'phrygian', 'lydian', 'mixolydian'] as const;
    return roundOf(rng, forms).map(form => {
      const notes = scaleOn(degreeRoot(key, modes.indexOf(form) + 1), form),
        low = midiOf(notes[0]) - 12;
      return choose(
        {
          prompt: 'Que modo é este?',
          about: 'Primeiro soa a tônica do modo; compare cada nota com ela.',
          sound: [[low, low + 7], ...notes.map(n => [midiOf(n)])],
          pace: 0.45,
          explain: `Era ${pitchName(notes[0])} ${scaleForms[form][0]}, ${modeColour[form]}.`,
          topic: `modo ${scaleForms[form][0]} de ouvido`,
        },
        forms.map(f => scaleForms[f][0]),
        scaleForms[form][0],
      );
    });
  },

  'monte-acorde': (key, rng) => {
    const kinds: Quality[] = ['major', 'minor', 'diminished', 'augmented', 'sus4', 'sus2'];
    const roots = shuffle(rng, [1, 2, 4, 5, 6]);
    return roundOf(rng, kinds).map((quality, i) => {
      const chord: Chord = { root: degreeRoot(key, roots[i % roots.length]), quality };
      return playChord(chord, `Acorde ${qualityName(chord)}: ${formulaText(chordTones(chord).join(' '))}`);
    });
  },
  'que-inversao': (key, rng) => {
    const pool = ([1, 2, 4, 5, 6] as Degree[]).flatMap(d => [0, 1, 2].map(turn => ({ d, turn })));
    const positions = ['fundamental', '1ª inversão', '2ª inversão'];
    return roundOf(rng, pool).map(({ d, turn }) => {
      const chord = triad(key, d);
      const root = near(chord.root, 60);
      const [one, two, three] = chordTones(chord).map(tone => above(root, intervalOf(tone)));
      const up = (n: Pitch): Pitch => ({ ...n, step: n.step + 7 });
      const notes = [
        [one, two, three],
        [two, three, up(one)],
        [three, up(one), up(two)],
      ][turn];
      const under = nameOf({ root: notes[0], quality: 'major' });
      return choose(
        {
          prompt: names(notes),
          about: 'Do grave para o agudo. Em que posição está o acorde?',
          sound: [keysOf(notes)],
          explain: `É ${nameOf(chord)} (${joined(chord)}) com ${pitchName(notes[0])} no baixo: ${
            turn ? `${positions[turn]}, que se escreve ${nameOf(chord)}/${under}` : 'posição fundamental'
          }.`,
          topic: `${nameOf(chord)} em ${turn ? positions[turn] : 'posição fundamental'}`,
        },
        positions,
        positions[turn],
      );
    });
  },
  'ouvido-tipos': (key, rng) =>
    byEar(
      key,
      rng,
      ['major', 'minor', 'augmented', 'sus4'],
      'O aumentado parece flutuar; o suspenso não diz se é maior ou menor.',
    ),
} satisfies Record<string, Recipe>;
