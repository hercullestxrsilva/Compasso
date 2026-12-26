import { useEffect, useState, type RefObject } from 'react';
import { Repeat2 } from 'lucide-react';

function timestamp(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return (
    Math.floor(tenths / 600) +
    ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
    ',' +
    (tenths % 10)
  );
}

export default function AudioLoop({
  audio,
  speed = false,
}: {
  audio: RefObject<HTMLAudioElement | null>;
  speed?: boolean;
}) {
  const [start, setStart] = useState<number>();
  const [end, setEnd] = useState<number>();
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('');
  const [rate, setRate] = useState(1);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    const sync = () => setRate(player.playbackRate);
    sync();
    player.addEventListener('ratechange', sync);
    return () => player.removeEventListener('ratechange', sync);
  }, [audio]);

  useEffect(() => {
    const player = audio.current;
    if (!player || !active || start === undefined || end === undefined) return;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (player.paused || player.seeking) return;
      if (player.currentTime >= end || player.currentTime < start - 0.05) {
        player.currentTime = start;
        return;
      }
      timer = window.setTimeout(
        schedule,
        Math.max(15, ((end - player.currentTime) * 1000) / player.playbackRate),
      );
    };
    const restart = () => {
      player.currentTime = start;
      void player.play().catch(() => setActive(false));
    };
    const events = ['playing', 'seeked', 'ratechange', 'timeupdate', 'pause'];
    events.forEach(event => player.addEventListener(event, schedule));
    player.addEventListener('ended', restart);
    schedule();
    return () => {
      window.clearTimeout(timer);
      events.forEach(event => player.removeEventListener(event, schedule));
      player.removeEventListener('ended', restart);
    };
  }, [audio, start, end, active]);

  return (
    <div className="audio-loop" role="group" aria-label="Repetição de áudio">
      {speed && (
        <select
          aria-label="Velocidade do áudio"
          value={rate}
          onChange={event => {
            if (audio.current) {
              audio.current.preservesPitch = true;
              audio.current.playbackRate = Number(event.target.value);
            }
          }}
        >
          {[...new Set([0.5, 0.75, 0.9, 1, 1.25, 1.5, rate])]
            .sort((a, b) => a - b)
            .map(v => (
              <option key={v} value={v}>
                {String(v).replace('.', ',')}×
              </option>
            ))}
        </select>
      )}
      <button
        className="btn small secondary"
        type="button"
        onClick={() => {
          setStart(audio.current?.currentTime ?? 0);
          setEnd(undefined);
          setActive(false);
          setMessage('');
        }}
      >
        Marcar A{start !== undefined && ' · ' + timestamp(start)}
      </button>
      <button
        className="btn small secondary"
        type="button"
        disabled={start === undefined}
        onClick={() => {
          const player = audio.current;
          if (!player || start === undefined) return;
          if (player.currentTime - start < 0.5) {
            setMessage('Marque B pelo menos meio segundo após A.');
            return;
          }
          setMessage('');
          setEnd(player.currentTime);
          setActive(true);
          player.currentTime = start;
        }}
      >
        Marcar B{end !== undefined && ' · ' + timestamp(end)}
      </button>
      {end !== undefined && (
        <button
          type="button"
          className={active ? 'btn small' : 'btn small secondary'}
          aria-pressed={active}
          onClick={() => {
            if (!active && audio.current && start !== undefined) audio.current.currentTime = start;
            setActive(!active);
          }}
        >
          <Repeat2 size={15} />
          Repetir A–B
        </button>
      )}
      {start !== undefined && (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setActive(false);
            setStart(undefined);
            setEnd(undefined);
            setMessage('');
          }}
        >
          Limpar
        </button>
      )}
      <span className="hint" role="status">
        {message ||
          (active
            ? 'Repetição ativa'
            : start !== undefined && end === undefined
              ? 'Avance até o fim do trecho e marque B.'
              : '')}
      </span>
    </div>
  );
}
