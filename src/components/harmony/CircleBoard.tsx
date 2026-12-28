import { useState } from 'react';
import { Check, Volume2 } from 'lucide-react';
import {
  circleKeys,
  inCircle,
  nameOf,
  numeralOf,
  relativeMinor,
  roleNames,
  triad,
  type Role,
} from '../../harmony/chords';
import { placeOf, scaleSound, signatureText } from '../../harmony/drills-circle';
import { voiced } from '../../harmony/drills-ear';
import { keyName } from '../../sightreading/music';
import Circle from './Circle';
import { useSound } from './useSound';

/** The circle of the lesson: a key, its neighbours, what it sounds like and how much was studied in it. */
export default function CircleBoard({
  musicKey,
  doneIn,
  onKey,
}: {
  musicKey: string;
  /** Exercises done in a key, of all the section. */
  doneIn: (key: string) => number;
  onKey: (key: string) => void;
}) {
  const { play } = useSound();
  const [chosen, setChosen] = useState(musicKey);
  const [four, five] = [inCircle(chosen, -1), inCircle(chosen, 1)];
  const roleIn = (key: string): Role | null =>
    key === chosen ? 'tonic' : key === five ? 'dominant' : key === four ? 'subdominant' : null;
  const name = keyName(chosen),
    done = doneIn(chosen);
  return (
    <div className="circle-board">
      <Circle
        label="Círculo das quintas"
        minors
        signatures
        classOf={key => {
          const role = roleIn(key);
          return `${role ? `is-${role}` : ''} ${doneIn(key) ? 'is-studied' : ''}`;
        }}
        isPressed={key => key === chosen}
        onPick={i => {
          setChosen(circleKeys[i]);
          play(voiced([triad(circleKeys[i], 1)]));
        }}
      />
      <div className="circle-about">
        <h3>{name}</h3>
        <dl aria-live="polite">
          <div>
            <dt>Armadura</dt>
            <dd>
              {signatureText(chosen)}
              {chosen === 'F#' && '; escrito como Sol♭, 6♭'}
            </dd>
          </div>
          <div>
            <dt>Lugar</dt>
            <dd>{placeOf(chosen)}</dd>
          </div>
          <div>
            <dt>Relativo</dt>
            <dd>{keyName(relativeMinor(chosen))}</dd>
          </div>
          <div>
            <dt>Acordes do tom</dt>
            <dd>
              {([4, 1, 5, 2, 6, 3] as const)
                .map(
                  degree =>
                    `${nameOf(triad(chosen, degree))} (${numeralOf(degree, triad(chosen, degree)).replace('m', '')})`,
                )
                .join(', ')}
            </dd>
          </div>
          <div>
            <dt>Seu estudo</dt>
            <dd>
              {done
                ? `${done} ${done === 1 ? 'exercício pronto' : 'exercícios prontos'} em ${name}`
                : `nada pronto ainda em ${name}`}
            </dd>
          </div>
        </dl>
        <ul className="chord-legend" aria-label="Cores das funções">
          {(['subdominant', 'tonic', 'dominant'] as const).map(role => (
            <li key={role} className={`is-${role}`}>
              {roleNames[role]} ({{ subdominant: 'IV', tonic: 'I', dominant: 'V' }[role]})
            </li>
          ))}
        </ul>
        <div className="circle-actions">
          <button type="button" className="btn secondary" onClick={() => play(scaleSound(chosen), 0.32)}>
            <Volume2 size={16} />
            Ouvir a escala
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => play(voiced(([1, 4, 5, 1] as const).map(degree => triad(chosen, degree))), 0.9)}
          >
            <Volume2 size={16} />
            Ouvir I–IV–V–I
          </button>
          {chosen === musicKey ? (
            <span className="hint">
              <Check size={15} aria-hidden="true" /> Você está estudando neste tom
            </span>
          ) : (
            <button type="button" className="btn" onClick={() => onKey(chosen)}>
              Estudar em {name}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
