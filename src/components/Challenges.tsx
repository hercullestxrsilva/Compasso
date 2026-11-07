import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, ArrowRight, Check, Copy, Flag, Plus, RefreshCw, Trophy, Users } from 'lucide-react';
import { db } from '../db';
import { cloud } from '../services';
import { formatDate, localDay, now, uid, type Session } from '../domain';
import { addDays } from '../practice/stats';
import { Badge, ErrorBox, Field, Modal, errorText, useConfirm, type Notify } from './common';
import {
  SELF,
  challengeCalendar,
  challengeDay,
  challengeSchema,
  challengeState,
  challengeUnit,
  checkinSchema,
  personalEntries,
  sessionEntries,
  standings,
  type Challenge,
  type Checkin,
  type SharedChallenge,
} from '../challenges/model';
import { challengeRpc, createSharedChallenge, loadChallenges, publishSessions } from '../challenges/cloud';
import '../styles/challenges.css';

export default function Challenges({
  sessions,
  onPractice,
  notify,
}: {
  sessions: Session[];
  onPractice: (id: string) => void;
  notify: Notify;
}) {
  const personal = useLiveQuery(() => db.challenges.orderBy('createdAt').reverse().toArray()) ?? [];
  const checkins = useLiveQuery(() => db.challengeCheckins.toArray()) ?? [];
  const [shared, setShared] = useState<SharedChallenge[]>([]),
    [userId, setUserId] = useState('');
  const [selectedId, setSelectedId] = useState(''),
    [creating, setCreating] = useState(false),
    [logging, setLogging] = useState(false);
  const [archived, setArchived] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [date, setDate] = useState(() => new Date());
  const account = useRef(''),
    request = useRef(0);
  const confirm = useConfirm();
  useEffect(() => {
    const timer = setInterval(() => setDate(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!cloud) return;
    const invalidate = () => {
      request.current++;
    };
    const { data } = cloud.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? '';
      if (account.current !== id) {
        account.current = id;
        invalidate();
        setUserId(id);
        setShared([]);
        setError('');
        setBusy(false);
      }
    });
    return () => {
      invalidate();
      data.subscription.unsubscribe();
    };
  }, []);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const current = ++request.current;
    setBusy(true);
    setError('');
    try {
      const result = await loadChallenges();
      if (current === request.current) setShared(result);
    } catch (e) {
      if (current === request.current) setError(errorText(e));
    } finally {
      if (current === request.current) setBusy(false);
    }
  }, [userId]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const list = [...personal.filter(c => c.archived === archived), ...(!archived ? shared : [])];
  const selected = list.find(c => c.id === selectedId) ?? list[0];
  const group = shared.find(c => c.id === selected?.id);
  const me = group ? userId : SELF;
  const today = selected ? challengeDay(date, selected.timeZone) : localDay(date);
  const entries = selected ? (group?.entries ?? personalEntries(selected, sessions, checkins)) : [];
  const ranking = selected
    ? standings(selected, group?.participants ?? [{ id: SELF, name: 'Você' }], entries, today)
    : [];
  const mine = ranking.find(p => p.id === me);
  const mySessions = selected && group ? sessionEntries(selected, sessions, userId, date) : [];
  const pending = mySessions.filter(
    s =>
      !group?.entries.some(
        e =>
          e.participantId === me &&
          e.id === s.id &&
          e.source === 'session' &&
          (e.withdrawn || (e.seconds === s.seconds && e.day === s.day)),
      ),
  );
  const perform = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setError('');
    try {
      await action();
      if (group) await refresh();
      notify(success);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="challenge-space">
      <section className="challenge-hero">
        <div>
          <span className="eyebrow">UM POUCO, MAIS VEZES</span>
          <h2>Seu próximo compromisso com o piano.</h2>
          <p>
            Defina uma meta possível, registre o estudo e acompanhe cada dia. Convide outras pessoas para
            estudar junto.
          </p>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>
          <Plus size={18} />
          Criar desafio
        </button>
      </section>
      <ConnectionPanel userId={userId} busy={busy} refresh={refresh} notify={notify} />
      <ErrorBox message={error} />
      <div className="row between wrap challenge-switcher">
        <label className="row">
          <input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />
          Mostrar pessoais arquivados
        </label>
        {userId && (
          <button className="btn small secondary" disabled={busy} onClick={() => void refresh()}>
            <RefreshCw size={16} />
            Atualizar classificação
          </button>
        )}
      </div>
      {list.length ? (
        <div className="challenge-layout">
          <nav className="challenge-list" aria-label="Seus desafios">
            {list.map(c => (
              <button
                key={c.id}
                className={`challenge-choice ${selected?.id === c.id ? 'active' : ''}`}
                aria-pressed={selected?.id === c.id}
                onClick={() => setSelectedId(c.id)}
              >
                <span>
                  {shared.some(g => g.id === c.id) ? <Users size={18} /> : <Flag size={18} />}{' '}
                  {shared.some(g => g.id === c.id) ? 'Em grupo' : 'Pessoal'}
                </span>
                <strong>{c.title}</strong>
                <small>
                  {formatDate(c.startsOn)} a {formatDate(c.endsOn)}
                </small>
              </button>
            ))}
          </nav>
          {selected && (
            <section className="challenge-detail panel" aria-label="Detalhes do desafio">
              <div className="row between wrap">
                <Badge>{challengeState(selected, today)}</Badge>
                {!group && (
                  <button
                    className="link-btn"
                    onClick={() =>
                      void perform(
                        () => db.challenges.update(selected.id, { archived: !selected.archived }),
                        selected.archived ? 'Desafio restaurado.' : 'Desafio arquivado.',
                      )
                    }
                  >
                    <Archive size={16} />
                    {selected.archived ? 'Restaurar' : 'Arquivar'}
                  </button>
                )}
              </div>
              <h2>{selected.title}</h2>
              <p>{selected.description || 'Reserve um momento para o piano e acompanhe seu compromisso.'}</p>
              <div className="challenge-progress-head">
                <strong>
                  {mine?.score ?? 0}
                  <small>
                    {' '}
                    / {selected.target} {challengeUnit(selected)}
                  </small>
                </strong>
                <span>{(mine?.score ?? 0) >= selected.target ? 'Meta alcançada' : 'Seu progresso'}</span>
              </div>
              <progress
                className="challenge-progress"
                aria-label="Progresso do desafio"
                max={selected.target}
                value={Math.min(selected.target, mine?.score ?? 0)}
              />
              <div className="challenge-rules">
                <span>
                  {selected.metric === 'days'
                    ? `1 ponto por dia com ${selected.minDailyMinutes} min de estudo`
                    : `Minutos de prática, até ${selected.dailyCapMinutes} por dia`}
                </span>
                <span>
                  {formatDate(selected.startsOn)} a {formatDate(selected.endsOn)} · {selected.timeZone}
                </span>
              </div>
              <div className="challenge-milestones" aria-label="Marcos do desafio">
                {[
                  { label: 'Primeiro passo', met: (mine?.score ?? 0) > 0 },
                  { label: 'Metade do caminho', met: (mine?.score ?? 0) >= selected.target / 2 },
                  { label: 'Compromisso cumprido', met: (mine?.score ?? 0) >= selected.target },
                ].map(m => (
                  <span key={m.label} className={m.met ? 'achieved' : ''}>
                    {m.met ? <Check size={16} /> : <Flag size={16} />} {m.label}
                  </span>
                ))}
              </div>
              <div className="challenge-calendar" aria-label="Dias de estudo no desafio">
                {challengeCalendar(selected, today).map(day => {
                  const seconds = mine?.days.get(day) ?? 0;
                  return (
                    <div
                      key={day}
                      className={`${seconds >= selected.minDailyMinutes * 60 ? 'met' : seconds > 0 ? 'some' : ''} ${day === today ? 'today' : ''} ${day > today ? 'future' : ''}`}
                      title={`${formatDate(day)}: ${Math.floor(seconds / 60)} min`}
                      aria-label={`${formatDate(day)}: ${Math.floor(seconds / 60)} minutos`}
                    >
                      <small>
                        {new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'narrow' })}
                      </small>
                      <strong>{day.slice(-2)}</strong>
                      <span>{day > today ? '—' : `${Math.floor(seconds / 60)}m`}</span>
                    </div>
                  );
                })}
              </div>
              <p className="hint">
                Calendário de até 28 dias. Dias de descanso ficam livres; a meta é para o período inteiro.
              </p>
              <div className="row wrap">
                <button className="btn" onClick={() => onPractice('')}>
                  <ArrowRight size={16} />
                  Praticar agora
                </button>
                <button
                  className="btn secondary"
                  disabled={busy || today < selected.startsOn || selected.archived}
                  onClick={() => setLogging(true)}
                >
                  Registrar estudo fora do app
                </button>
              </div>
              {group ? (
                <>
                  <div className="challenge-publish">
                    <h3>Seus estudos no grupo</h3>
                    <p>
                      Publique data e tempo das sessões do Compasso. Partituras, gravações e notas pessoais
                      ficam com você.
                    </p>
                    <button
                      className="btn secondary"
                      disabled={busy || !pending.length}
                      onClick={() =>
                        void perform(
                          () => publishSessions(selected.id, pending),
                          'Sessões publicadas no desafio.',
                        )
                      }
                    >
                      {busy ? 'Atualizando…' : `Publicar ${pending.length} sessão(ões)`}
                    </button>
                  </div>
                  <div className="row between wrap">
                    <h3>Classificação</h3>
                    <button
                      className="btn small secondary"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(group.inviteCode)
                          .then(() => notify('Código de convite copiado.'))
                          .catch(() => notify(`Código: ${group.inviteCode}`, 'info'))
                      }
                    >
                      <Copy size={15} />
                      Convite: {group.inviteCode}
                    </button>
                  </div>
                  <p className="hint">
                    Empates compartilham posição. Registros são declarados pelos participantes; os pontos
                    medem constância.
                  </p>
                  <ol className="challenge-ranking" aria-label="Classificação do desafio">
                    {ranking.map(p => (
                      <li key={p.id} className={p.id === me ? 'mine' : ''}>
                        <span className="rank">{p.rank}º</span>
                        <strong>
                          {p.name}
                          {p.id === me ? ' · você' : ''}
                        </strong>
                        <span>
                          {p.score} {challengeUnit(selected)}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <button
                    className="link-btn"
                    disabled={busy}
                    onClick={async () => {
                      const owner = group.ownerId === me;
                      if (
                        await confirm({
                          title: owner ? 'Excluir desafio do grupo?' : 'Sair deste desafio?',
                          message: owner
                            ? 'O desafio e os registros compartilhados de todos os participantes serão excluídos. Os históricos pessoais de prática serão preservados.'
                            : 'Seu nome e seus registros sairão deste grupo. Seu histórico pessoal de prática será preservado.',
                          confirmLabel: owner ? 'Excluir desafio' : 'Sair do desafio',
                          danger: true,
                        })
                      )
                        void perform(
                          () => challengeRpc('piano_challenge_leave', { p_challenge: group.id }),
                          owner ? 'Desafio excluído.' : 'Você saiu do desafio.',
                        );
                    }}
                  >
                    {group.ownerId === me ? 'Excluir desafio do grupo' : 'Sair do desafio'}
                  </button>
                </>
              ) : (
                <p className="hint">
                  As sessões do Compasso contam automaticamente pelo tempo ativo. Os registros manuais contam
                  apenas neste desafio; use-os para tempo que ainda não está no histórico.
                </p>
              )}
              <h3>Diário do desafio</h3>
              <div className="challenge-feed">
                {entries
                  .filter(
                    e =>
                      !e.withdrawn &&
                      e.day >= selected.startsOn &&
                      e.day <= selected.endsOn &&
                      e.day <= today,
                  )
                  .sort((a, b) => b.day.localeCompare(a.day))
                  .slice(0, 30)
                  .map(e => (
                    <article key={`${e.participantId}:${e.source}:${e.id}`}>
                      <div>
                        <strong>
                          {group?.participants.find(p => p.id === e.participantId)?.name ?? 'Você'}
                        </strong>
                        <span>
                          {formatDate(e.day)} · {Math.floor(e.seconds / 60)} min ·{' '}
                          {e.source === 'session' ? 'Compasso' : 'Registro manual'}
                        </span>
                        <p>{e.note || 'Prática de piano'}</p>
                      </div>
                      {((!group && e.source === 'manual') || (group && e.participantId === me)) && (
                        <button
                          className="link-btn"
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await confirm({
                                title: 'Retirar este registro?',
                                message:
                                  'Ele deixará de contar neste desafio. A sessão original de prática continua no seu histórico.',
                                confirmLabel: 'Retirar',
                                danger: true,
                              })
                            )
                              void perform(
                                () =>
                                  group
                                    ? challengeRpc('piano_challenge_withdraw', {
                                        p_challenge: group.id,
                                        p_source: e.source,
                                        p_entry: e.id,
                                      })
                                    : db.challengeCheckins.delete(e.id),
                                'Registro retirado.',
                              );
                          }}
                        >
                          Retirar
                        </button>
                      )}
                    </article>
                  ))}
              </div>
              {!entries.some(e => !e.withdrawn) && (
                <p className="hint">Seu primeiro estudo aparece aqui. Uma sessão curta já é um começo.</p>
              )}
            </section>
          )}
        </div>
      ) : (
        <section className="panel challenge-empty">
          <Trophy size={36} />
          <h2>{archived ? 'Nenhum desafio arquivado' : 'Um objetivo que cabe na sua semana'}</h2>
          <p>
            Experimente estudar em 5 dos próximos 7 dias, por pelo menos 10 minutos. Você decide quando
            descansar.
          </p>
          {!archived && (
            <button className="btn" onClick={() => setCreating(true)}>
              Criar meu primeiro desafio
            </button>
          )}
        </section>
      )}
      {creating && (
        <ChallengeForm
          online={!!userId}
          onClose={() => setCreating(false)}
          onSave={async (c, name, online) => {
            if (online) {
              await createSharedChallenge(c, name);
              await refresh();
            } else await db.challenges.add(c);
            setArchived(false);
            setSelectedId(c.id);
            setCreating(false);
            notify('Desafio criado.');
          }}
        />
      )}
      {logging && selected && (
        <CheckinForm
          challenge={selected}
          shared={!!group}
          today={today}
          onClose={() => setLogging(false)}
          onSave={async e => {
            if (group) {
              await challengeRpc('piano_challenge_manual', { p_challenge: group.id, p_entry: e });
              await refresh();
            } else await db.challengeCheckins.add(e);
            setLogging(false);
            notify('Estudo registrado.');
          }}
        />
      )}
    </div>
  );
}

function ChallengeForm({
  online,
  onClose,
  onSave,
}: {
  online: boolean;
  onClose: () => void;
  onSave: (c: Challenge, name: string, online: boolean) => Promise<void>;
}) {
  const [title, setTitle] = useState('7 dias ao piano'),
    [description, setDescription] = useState('Criar espaço para estudar com atenção, um dia de cada vez.');
  const [start, setStart] = useState(localDay()),
    [end, setEnd] = useState(addDays(localDay(), 6)),
    [metric, setMetric] = useState<'days' | 'minutes'>('days');
  const [target, setTarget] = useState(5),
    [minimum, setMinimum] = useState(10),
    [cap, setCap] = useState(45),
    [name, setName] = useState(''),
    [group, setGroup] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal title="Criar desafio de estudo" onClose={onClose} guard>
      <form
        onSubmit={async e => {
          e.preventDefault();
          setError('');
          const parsed = challengeSchema.safeParse({
            id: uid(),
            title,
            description,
            startsOn: start,
            endsOn: end,
            metric,
            target,
            minDailyMinutes: minimum,
            dailyCapMinutes: cap,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            createdAt: now(),
            archived: false,
          });
          if (!parsed.success) {
            setError(parsed.error.issues[0].message);
            return;
          }
          setBusy(true);
          try {
            await onSave(parsed.data, name, group);
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Nome do desafio">
          <input required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} />
        </Field>
        <Field label="Objetivo musical">
          <textarea
            maxLength={1000}
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={2}
          />
        </Field>
        <div className="challenge-form-grid">
          <Field label="Começa em">
            <input required type="date" value={start} onChange={e => setStart(e.target.value)} />
          </Field>
          <Field label="Termina em">
            <input required type="date" min={start} value={end} onChange={e => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Como medir">
          <select
            value={metric}
            onChange={e => {
              setMetric(e.target.value as 'days' | 'minutes');
              setTarget(e.target.value === 'days' ? 5 : 120);
            }}
          >
            <option value="days">Dias de estudo · recomendado</option>
            <option value="minutes">Minutos de prática</option>
          </select>
        </Field>
        <div className="challenge-form-grid">
          <Field label={metric === 'days' ? 'Meta de dias' : 'Meta de minutos'}>
            <input
              required
              type="number"
              min={1}
              max={43920}
              value={target}
              onChange={e => setTarget(Number(e.target.value))}
            />
          </Field>
          <Field label="Mínimo para um dia ativo (min)">
            <input
              required
              type="number"
              min={1}
              max={120}
              value={minimum}
              onChange={e => setMinimum(Number(e.target.value))}
            />
          </Field>
        </div>
        <Field label="Limite de pontos por dia (min)">
          <input
            required
            type="number"
            min={minimum}
            max={120}
            value={cap}
            onChange={e => setCap(Number(e.target.value))}
          />
        </Field>
        <label className="row">
          <input
            type="checkbox"
            disabled={!online}
            checked={group}
            onChange={e => setGroup(e.target.checked)}
          />
          Competir com participantes em outros aparelhos
        </label>
        {!online && (
          <p className="hint">
            Entre na conexão online para criar um grupo. O desafio pessoal funciona neste navegador.
          </p>
        )}
        {group && (
          <Field label="Seu nome no grupo">
            <input required maxLength={60} value={name} onChange={e => setName(e.target.value)} />
          </Field>
        )}
        <p className="hint">
          As regras ficam fixas após a criação. Sessões dentro do período contam, inclusive as já registradas.
          O objetivo musical é uma orientação, sem avaliação automática da execução.
        </p>
        <ErrorBox message={error} />
        <footer className="modal-actions">
          <button className="btn" disabled={busy}>
            {busy ? 'Criando…' : 'Criar desafio'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function CheckinForm({
  challenge,
  shared,
  today,
  onClose,
  onSave,
}: {
  challenge: Challenge;
  shared: boolean;
  today: string;
  onClose: () => void;
  onSave: (e: Checkin) => Promise<void>;
}) {
  const [day, setDay] = useState(today > challenge.endsOn ? challenge.endsOn : today),
    [minutes, setMinutes] = useState(15),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal title="Registrar estudo fora do app" onClose={onClose} guard>
      <form
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            const entry = checkinSchema.parse({
              id: uid(),
              challengeId: challenge.id,
              day,
              seconds: minutes * 60,
              note,
              createdAt: now(),
            });
            if (day < challenge.startsOn || day > challenge.endsOn || day > today)
              throw new Error('Escolha um dia já passado ou hoje dentro do desafio.');
            await onSave(entry);
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Dia do estudo">
          <input
            required
            type="date"
            min={challenge.startsOn}
            max={today < challenge.endsOn ? today : challenge.endsOn}
            value={day}
            onChange={e => setDay(e.target.value)}
          />
        </Field>
        <Field label="Minutos de prática ativa">
          <input
            required
            type="number"
            min={1}
            max={240}
            value={minutes}
            onChange={e => setMinutes(Number(e.target.value))}
          />
        </Field>
        <Field label="O que você estudou?">
          <textarea
            required
            maxLength={500}
            rows={3}
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Ex.: mãos separadas, compassos 8 a 12"
          />
        </Field>
        <p className="hint">
          Registre apenas tempo que ainda não foi salvo pelo Compasso.
          {shared ? ' Data, minutos e este texto ficarão visíveis aos participantes do grupo.' : ''}
        </p>
        <ErrorBox message={error} />
        <footer className="modal-actions">
          <button className="btn" disabled={busy}>
            {busy ? 'Salvando…' : shared ? 'Publicar registro' : 'Salvar estudo'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function ConnectionPanel({
  userId,
  busy,
  refresh,
  notify,
}: {
  userId: string;
  busy: boolean;
  refresh: () => Promise<void>;
  notify: Notify;
}) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [signUp, setSignUp] = useState(false),
    [working, setWorking] = useState(false),
    [error, setError] = useState(''),
    [code, setCode] = useState(''),
    [name, setName] = useState('');
  if (!cloud)
    return (
      <aside className="challenge-connection">
        <Users size={22} />
        <div>
          <strong>Estudem juntos, cada um no seu aparelho</strong>
          <p>
            Os desafios pessoais já estão disponíveis. A competição por convite precisa da conexão online do
            Compasso, ainda não ativada nesta instalação.
          </p>
        </div>
      </aside>
    );
  return (
    <details className="challenge-connection">
      <summary>{userId ? 'Entrar em um desafio por convite' : 'Conectar para estudar em grupo'}</summary>
      <ErrorBox message={error} />
      {userId ? (
        <form
          className="challenge-form-grid"
          onSubmit={async e => {
            e.preventDefault();
            setWorking(true);
            setError('');
            try {
              await challengeRpc('piano_challenge_join', { p_code: code.trim(), p_name: name.trim() });
              await refresh();
              notify('Você entrou no desafio.');
              setCode('');
            } catch (err) {
              setError(errorText(err));
            } finally {
              setWorking(false);
            }
          }}
        >
          <Field label="Código de convite">
            <input required maxLength={12} value={code} onChange={e => setCode(e.target.value)} />
          </Field>
          <Field label="Seu nome no grupo">
            <input required maxLength={60} value={name} onChange={e => setName(e.target.value)} />
          </Field>
          <button className="btn" disabled={working || busy}>
            Entrar no desafio
          </button>
        </form>
      ) : (
        <form
          onSubmit={async e => {
            e.preventDefault();
            setWorking(true);
            setError('');
            try {
              const result = signUp
                ? await cloud!.auth.signUp({ email, password })
                : await cloud!.auth.signInWithPassword({ email, password });
              if (result.error) throw result.error;
              if (signUp && !result.data.session)
                notify('Confira seu e-mail para confirmar a conta e depois entre aqui.', 'info');
            } catch (err) {
              setError(errorText(err));
            } finally {
              setWorking(false);
            }
          }}
        >
          <div className="challenge-form-grid">
            <Field label="E-mail">
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Senha">
              <input
                required
                type="password"
                minLength={8}
                autoComplete={signUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </Field>
          </div>
          <div className="row wrap">
            <button className="btn" disabled={working}>
              {signUp ? 'Criar conta' : 'Entrar'}
            </button>
            <button type="button" className="link-btn" onClick={() => setSignUp(!signUp)}>
              {signUp ? 'Já tenho conta' : 'Criar uma conta'}
            </button>
          </div>
        </form>
      )}
    </details>
  );
}
