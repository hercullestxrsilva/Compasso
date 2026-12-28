import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { GripHorizontal, Minus, Play, Plus, Square, Volume2, ChevronDown } from 'lucide-react';
import { useActivities } from '../activity';
import { defaultConfig } from '../domain';
import { PracticeEngine } from '../practice/engine';
import { tapTempo } from '../practice/setup';
import { useNumberDraft } from './practice/NumberField';
import '../styles/floating-metronome.css';

const storageKey = 'compasso.floatingMetronome';
const meters = [2, 3, 4, 5, 6, 7, 8, 9, 12];
let samples: AudioBuffer[] | undefined;
async function loadVoice(context: AudioContext) {
  if (samples) return samples;
  samples = await Promise.all(
    Array.from({ length: 13 }, async (_, i) => {
      const response = await fetch(`${import.meta.env.BASE_URL}count/${i}.wav`);
      if (!response.ok) throw new Error('Contagem indisponível');
      return context.decodeAudioData(await response.arrayBuffer());
    }),
  );
  return samples;
}
function preferences() {
  const defaults = { bpm: 80, beats: 4, volume: 0.7, subdivision: 3, spoken: true };
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (
      Number.isInteger(data.bpm) &&
      data.bpm >= 20 &&
      data.bpm <= 300 &&
      meters.includes(data.beats) &&
      typeof data.volume === 'number' &&
      data.volume >= 0 &&
      data.volume <= 1
    )
      return {
        bpm: Number(data.bpm),
        beats: Number(data.beats),
        volume: Number(data.volume),
        subdivision: [1, 2, 3, 4].includes(data.subdivision) ? Number(data.subdivision) : 3,
        spoken: data.spoken !== false,
      };
  } catch {
    /* Storage can be disabled. */
  }
  return defaults;
}

export default function FloatingMetronome() {
  const occupied = useActivities().some(a => a.kind === 'practice' && !a.timerOnly);
  return occupied ? null : <Metronome />;
}

function Metronome() {
  const [settings, setSettings] = useState(preferences);
  const { bpm, beats, volume, subdivision, spoken } = settings;
  const [open, setOpen] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [error, setError] = useState('');
  const engine = useRef<PracticeEngine | null>(null);
  const taps = useRef<number[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; right: number; bottom: number; moved: boolean } | null>(null);
  const playing = beat >= 0;
  const count = Array.from({ length: beats * subdivision }, (_, i) =>
    i % subdivision === 0 ? String(i / subdivision + 1) : 'e',
  );

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      /* Session only. */
    }
  }, [settings]);

  function stop() {
    void engine.current?.destroy();
    engine.current = null;
    setBeat(-1);
  }
  useLayoutEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      void engine.current?.destroy();
      engine.current = null;
    };
  }, []);

  async function start(next = settings) {
    stop();
    setError('');
    const player = new PracticeEngine(
      {
        ...defaultConfig,
        loop: true,
        countInBars: 0,
        numerator: next.beats,
        bpm: next.bpm,
        subdivision: next.subdivision,
      },
      (time, done) => {
        if (done) stop();
        else setBeat(Math.floor((time * next.bpm * next.subdivision) / 60) % (next.beats * next.subdivision));
      },
      { volume: next.volume, onInterrupted: stop, voice: next.spoken ? loadVoice : undefined },
    );
    engine.current = player;
    setBeat(0);
    try {
      await player.start();
    } catch {
      if (engine.current !== player) return;
      stop();
      setOpen(true);
      setError(
        next.spoken
          ? 'Não foi possível iniciar a voz. Tente o modo Cliques.'
          : 'Não foi possível ativar o áudio. Tente novamente.',
      );
    }
  }
  function change(patch: Partial<typeof settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (!engine.current) return;
    if (patch.volume !== undefined) engine.current.setVolume(next.volume);
    else void start(next);
  }
  const draft = useNumberDraft(bpm, 20, 300, true, value => change({ bpm: value }));

  useLayoutEffect(() => {
    const el = panel.current!;
    const fit = () => {
      el.style.setProperty('--max-right', Math.max(8, innerWidth - el.offsetWidth - 8) + 'px');
      el.style.setProperty('--max-bottom', Math.max(8, innerHeight - el.offsetHeight - 8) + 'px');
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    window.addEventListener('resize', fit);
    fit();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);
  // A video recording opens its panel in a corner. If the metronome was dragged there before, it goes back to
  // its own place, which is above the panel: "Parar" must stay in reach.
  const recording = useActivities().some(a => a.kind === 'recording');
  useLayoutEffect(() => {
    const video = recording && document.querySelector('.video-float')?.getBoundingClientRect();
    if (!video) return;
    const el = panel.current!;
    const own = el.getBoundingClientRect();
    if (
      own.right <= video.left ||
      own.left >= video.right ||
      own.bottom <= video.top ||
      own.top >= video.bottom
    )
      return;
    el.style.removeProperty('--right');
    el.style.removeProperty('--bottom');
  }, [recording]);
  function grab(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    const rect = panel.current!.getBoundingClientRect();
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      right: innerWidth - rect.right,
      bottom: innerHeight - rect.bottom,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const x = d.x - e.clientX,
      y = d.y - e.clientY;
    if (!d.moved && Math.hypot(x, y) < 5) return;
    d.moved = true;
    panel.current!.style.setProperty('--right', d.right + x + 'px');
    panel.current!.style.setProperty('--bottom', d.bottom + y + 'px');
  }
  return (
    <div
      ref={panel}
      className="float-metro"
      role="group"
      aria-label="Metrônomo flutuante"
      data-playing={playing}
      onKeyDown={e => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      {open && (
        <div className="fm-panel">
          <div className="fm-head" onPointerDown={grab} onPointerMove={move}>
            <GripHorizontal size={18} />
            Metrônomo
            <button
              type="button"
              aria-label="Recolher metrônomo"
              onPointerDown={e => e.stopPropagation()}
              onClick={() => setOpen(false)}
            >
              <ChevronDown />
            </button>
          </div>
          <div
            className="fm-count"
            aria-label={count.join(' ')}
            role="img"
            style={{ gridTemplateColumns: 'repeat(' + Math.min(beats, subdivision === 4 ? 3 : 4) + ',1fr)' }}
          >
            {Array.from({ length: beats }, (_, pulse) => (
              <span key={pulse}>
                {count.slice(pulse * subdivision, (pulse + 1) * subdivision).map((label, part) => (
                  <i key={part} className={beat === pulse * subdivision + part ? 'lit' : ''}>
                    {label}
                  </i>
                ))}
              </span>
            ))}
          </div>
          <div className="fm-row">
            <select
              aria-label="Divisão do tempo"
              value={subdivision}
              onChange={e => change({ subdivision: Number(e.target.value) })}
            >
              <option value={1}>1</option>
              <option value={2}>1 e</option>
              <option value={3}>1 e e</option>
              <option value={4}>1 e e e</option>
            </select>
            <select
              aria-label="Som da contagem"
              value={spoken ? 'voice' : 'click'}
              onChange={e => change({ spoken: e.target.value === 'voice' })}
            >
              <option value="voice">Voz</option>
              <option value="click">Cliques</option>
            </select>
          </div>
          <div className="fm-row">
            <button disabled={bpm <= 20} aria-label="Reduzir pulso" onClick={() => change({ bpm: bpm - 1 })}>
              <Minus />
            </button>
            <input
              aria-label="BPM do metrônomo flutuante"
              inputMode="numeric"
              value={draft.text}
              onChange={e => draft.change(e.target.value)}
              onBlur={draft.settle}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
            <button
              disabled={bpm >= 300}
              aria-label="Aumentar pulso"
              onClick={() => change({ bpm: bpm + 1 })}
            >
              <Plus />
            </button>
          </div>
          <div className="fm-row">
            <select
              aria-label="Pulsos por compasso"
              value={beats}
              onChange={e => change({ beats: Number(e.target.value) })}
            >
              {meters.map(n => (
                <option key={n} value={n}>
                  {n} pulsos
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const tap = tapTempo(taps.current, performance.now() / 1000);
                taps.current = tap.taps;
                if (tap.bpm) change({ bpm: tap.bpm });
              }}
            >
              Bater tempo
            </button>
          </div>
          <label className="fm-row">
            <Volume2 size={19} />
            <input
              type="range"
              aria-label="Volume flutuante"
              min="0"
              max="100"
              value={Math.round(volume * 100)}
              onChange={e => change({ volume: Number(e.target.value) / 100 })}
            />
          </label>
          {error && <span role="alert">{error}</span>}
        </div>
      )}
      <div className="fm-pill">
        <button
          className="fm-toggle"
          aria-label="Ajustar metrônomo flutuante"
          title="Metrônomo · arraste para mover"
          aria-expanded={open}
          onPointerDown={grab}
          onPointerMove={move}
          onClick={e => {
            if (!e.detail || !drag.current?.moved) setOpen(!open);
          }}
        >
          <svg
            width="21"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10 3h4l5 18H5zM7 17h10M12 16l8-12M16 6l4 3" />
          </svg>
          {bpm} <small>BPM</small>
          {!open && playing && (
            <span className="fm-current" aria-hidden="true">
              {count[beat]}
            </span>
          )}
        </button>
        <button
          className="fm-play"
          aria-label={playing ? 'Parar metrônomo flutuante' : 'Iniciar metrônomo flutuante'}
          onClick={() => (playing ? stop() : void start())}
        >
          {playing ? <Square size={15} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
      </div>
    </div>
  );
}
