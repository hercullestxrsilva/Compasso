import { useEffect, useMemo, useRef, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { roleNames, type Role } from '../../harmony/chords';
import { cardAbout, cardName, cardSound, type Card, type Group } from '../../harmony/level';
import { midiOf, pitchName } from '../../sightreading/music';
import PianoKeys from '../reading/PianoKeys';
import { useSound } from './useSound';

/** Seconds of each chord when a group is heard from the first to the last. */
const PACE = 1.1;
/** And of each note of a scale. */
const STEP = 0.32;
const paceOf = (card: Card) => (cardSound(card).length > 1 ? STEP : 1.4);

/** The chords of a level: each one is a button that shows it on the keyboard and plays it. */
export default function ChordBoard({ groups }: { groups: Group[] }) {
  const { play, silence } = useSound();
  const cards = useMemo(() => groups.flatMap(g => g.cards), [groups]);
  const [chosen, setChosen] = useState(0),
    [playing, setPlaying] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const halt = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPlaying(null);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const card = cards[chosen] ?? cards[0];
  const keys = useMemo(() => new Set(card.notes.map(midiOf)), [card]);
  /** One keyboard for all of them, so it stays still from chord to chord. */
  const [low, high] = useMemo(() => {
    const all = cards.flatMap(c => c.notes.map(midiOf));
    return [Math.min(...all), Math.max(...all)];
  }, [cards]);
  const show = (index: number) => {
    halt();
    setChosen(index);
    play(cardSound(cards[index]), paceOf(cards[index]));
  };
  const listen = (group: number, first: number) => {
    const again = playing === group;
    halt();
    if (again) return silence();
    const list = groups[group].cards;
    setPlaying(group);
    // Chords go one by one; the notes of a scale are quicker, with a breath after the last one.
    const sounds = list.map(cardSound),
      pace = sounds.some(s => s.length > 1) ? STEP : PACE;
    const parts = pace === STEP ? sounds.map(s => [...s, []]) : sounds;
    play(parts.flat(), pace);
    let at = 0;
    timers.current = parts.map((part, i) => {
      const timer = window.setTimeout(() => setChosen(first + i), at * pace * 1000);
      at += part.length;
      return timer;
    });
    timers.current.push(window.setTimeout(() => setPlaying(null), at * pace * 1000));
  };
  const withRoles = cards.some(c => c.role);
  return (
    <div className="chord-board">
      {groups.map((group, g) => {
        const first = groups.slice(0, g).reduce((sum, { cards }) => sum + cards.length, 0);
        return (
          <section key={group.title ?? g} className="chord-group">
            <div className="chord-group-head">
              <h3>{group.title ?? 'Os acordes do tom'}</h3>
              <button
                type="button"
                className="link-btn"
                aria-pressed={playing === g}
                onClick={() => listen(g, first)}
              >
                {playing === g ? <Square size={13} /> : <Volume2 size={15} />}
                {playing === g ? 'Parar' : 'Ouvir em sequência'}
              </button>
            </div>
            <div className={`chord-cards ${group.grid ? 'in-fours' : ''}`}>
              {group.cards.map((item, i) => {
                const { label, role } = item;
                const index = first + i,
                  on = index === chosen;
                return (
                  <button
                    key={index}
                    type="button"
                    className={`chord-card ${role ? `is-${role}` : ''} ${on ? 'active' : ''}`}
                    aria-pressed={on}
                    aria-label={`${cardName(item)}, ${label}${role ? `, ${roleNames[role].toLowerCase()}` : ''}`}
                    onClick={() => show(index)}
                  >
                    <small>{label}</small>
                    <strong>{cardName(item)}</strong>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {withRoles && (
        <ul className="chord-legend" aria-label="Cores das funções">
          {(Object.keys(roleNames) as Role[]).map(role => (
            <li key={role} className={`is-${role}`}>
              {roleNames[role]}
            </li>
          ))}
        </ul>
      )}
      <p className="chord-notes" role="status">
        <strong>{cardName(card)}</strong> · {cardAbout(card)} · {card.notes.map(pitchName).join(' – ')}
      </p>
      <PianoKeys
        snug
        low={low}
        high={high}
        hint={keys}
        label="Teclado do acorde"
        onPress={midi => play([[midi]], 0.8)}
      />
    </div>
  );
}
