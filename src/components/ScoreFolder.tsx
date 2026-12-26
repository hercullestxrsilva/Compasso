import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderSearch } from 'lucide-react';
import { formatBytes } from '../backup';
import { db } from '../db';
import { statuses, type PieceStatus } from '../domain';
import {
  compareFiles,
  folderError,
  importError,
  importPiece,
  isOutOfSpace,
  listPdfs,
  pieceFromPath,
  rememberFolder,
  storedScores,
  type FolderFile,
} from '../score-folder';
import { ErrorBox, Field, Modal, type Notify } from './common';
import '../styles/score-folder.css';

/** Where the PDFs come from: a folder, or files picked one by one where the browser has no folder access. */
export interface ScoreSource {
  name: string;
  handle?: FileSystemDirectoryHandle;
  seen?: string[];
  files?: File[];
}
interface Item {
  file: FolderFile;
  title: string;
  composer: string;
  checked: boolean;
}
interface Failure {
  item: Item;
  reason: string;
}

const pieces = (count: number) => (count === 1 ? '1 peça' : `${count} peças`);

const Row = memo(function Row({
  item,
  onChange,
}: {
  item: Item;
  onChange: (path: string, patch: Partial<Item>) => void;
}) {
  const { file, title, composer, checked } = item;
  return (
    <li data-off={!checked || undefined}>
      <label className="folder-check">
        <input
          type="checkbox"
          aria-label={`Importar ${file.name}`}
          checked={checked}
          onChange={e => onChange(file.path, { checked: e.target.checked })}
        />
      </label>
      <input
        aria-label={`Nome da peça de ${file.name}`}
        maxLength={160}
        value={title}
        disabled={!checked}
        onChange={e => onChange(file.path, { title: e.target.value })}
      />
      <input
        aria-label={`Compositor de ${file.name}`}
        placeholder="Compositor"
        maxLength={120}
        value={composer}
        disabled={!checked}
        onChange={e => onChange(file.path, { composer: e.target.value })}
      />
      <small title={file.path}>
        <span>{file.path}</span> · {formatBytes(file.size)}
      </small>
    </li>
  );
});

export default function ScoreFolder({
  source,
  onClose,
  onRetry,
  onChooseOther,
  notify,
}: {
  source: ScoreSource;
  onClose: () => void;
  onRetry: () => void;
  onChooseOther: () => void;
  notify: Notify;
}) {
  const [phase, setPhase] = useState<'scan' | 'review' | 'import' | 'failed'>('scan');
  const [found, setFound] = useState(0),
    [error, setError] = useState(''),
    [listed, setListed] = useState<string[]>([]),
    [items, setItems] = useState<Item[]>([]),
    [known, setKnown] = useState(0),
    [repeated, setRepeated] = useState(0),
    [unreadable, setUnreadable] = useState(0),
    [status, setStatus] = useState<PieceStatus>('planned'),
    [progress, setProgress] = useState({ done: 0, total: 0, title: '' }),
    [failures, setFailures] = useState<Failure[]>([]),
    [added, setAdded] = useState(0);
  const stop = useRef(false);
  const seen = useMemo(() => new Set(source.seen), [source]);

  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    stop.current = false;
    void (async () => {
      try {
        const { files, unreadable } = source.handle
          ? await listPdfs(source.handle, { signal, onFound: setFound })
          : {
              files: (source.files ?? []).map((f, i, all) => ({
                // Files picked in different places can share a name; the path tells them apart.
                path: all.findIndex(g => g.name === f.name) === i ? f.name : `${f.name} (${i + 1})`,
                name: f.name,
                size: f.size,
                open: async () => f,
              })),
              unreadable: 0,
            };
        const composers = (await db.pieces.toArray()).map(p => p.composer);
        const { fresh, left, known, repeated } = await compareFiles(
          files,
          await storedScores(),
          seen,
          signal,
        );
        const toItem = (checked: boolean) => (file: FolderFile) => ({
          file,
          ...pieceFromPath(source.handle ? `${source.name}/${file.path}` : file.name, composers),
          checked,
        });
        if (signal.aborted) return;
        setListed(files.map(f => f.path));
        setItems([...fresh.map(toItem(true)), ...left.map(toItem(false))]);
        setKnown(known);
        setRepeated(repeated);
        setUnreadable(unreadable);
        setPhase('review');
        if (source.handle && files.length && !fresh.length)
          await rememberFolder(source.handle, [...seen, ...files.map(f => f.path)]);
      } catch (err) {
        if (!signal.aborted) setError(folderError(err, source.name));
      }
    })();
    return () => {
      controller.abort();
      stop.current = true;
    };
  }, [source, seen]);

  const change = useCallback(
    (path: string, patch: Partial<Item>) =>
      setItems(list => list.map(i => (i.file.path === path ? { ...i, ...patch } : i))),
    [],
  );
  const chosen = items.filter(i => i.checked);
  const fresh = items.filter(i => !seen.has(i.file.path)),
    left = items.filter(i => seen.has(i.file.path));

  const run = async () => {
    stop.current = false;
    setPhase('import');
    const failed: Failure[] = [];
    // The repertoire shows the latest piece first: from last to first, it ends up in the folder's order.
    const queue = [...chosen].reverse();
    let count = 0;
    while (queue.length && !stop.current) {
      const item = queue.shift()!;
      setProgress({ done: chosen.length - queue.length, total: chosen.length, title: item.title });
      try {
        await importPiece(item.file, { ...item, status });
        count++;
      } catch (err) {
        failed.unshift({ item, reason: importError(err) });
        if (isOutOfSpace(err)) break;
      }
    }
    // What failed or was not reached is still new next time.
    const pending = new Set([...failed.map(f => f.item), ...queue].map(i => i.file.path));
    if (source.handle)
      await rememberFolder(
        source.handle,
        [...seen, ...listed].filter(path => !pending.has(path)),
      ).catch(() => {});
    if (failed.length && !stop.current) {
      setAdded(count);
      setFailures([...queue.reverse().map(item => ({ item, reason: 'Não foi importado.' })), ...failed]);
      setPhase('failed');
      return;
    }
    if (queue.length) notify(`Importação interrompida: ${pieces(count)} no repertório.`, 'info');
    else if (count)
      notify(`${pieces(count)} no repertório. As partituras ficam guardadas neste dispositivo.`);
    onClose();
  };
  const leaveOut = async () => {
    if (source.handle) await rememberFolder(source.handle, [...seen, ...listed]);
    onClose();
  };

  const list = (title: string, group: Item[]) =>
    group.length > 0 && (
      <section aria-label={title}>
        <h3>
          {title} <span>{group.length}</span>
        </h3>
        <ul className="folder-files">
          {group.map(item => (
            <Row key={item.file.path} item={item} onChange={change} />
          ))}
        </ul>
      </section>
    );

  const other = (
    <button type="button" className="btn secondary folder-other" onClick={onChooseOther}>
      {source.handle ? 'Escolher outra pasta' : 'Escolher outros arquivos'}
    </button>
  );
  const notes = [
    known > 0 && (known === 1 ? '1 já está no Compasso.' : `${known} já estão no Compasso.`),
    repeated > 0 &&
      (repeated === 1 ? '1 cópia repetida foi pulada.' : `${repeated} cópias repetidas foram puladas.`),
    unreadable > 0 &&
      (unreadable === 1 ? '1 item não pôde ser lido.' : `${unreadable} itens não puderam ser lidos.`),
  ].filter(Boolean);

  return (
    <Modal
      guard
      wide
      title={source.handle ? `Partituras de “${source.name}”` : 'Importar partituras'}
      // Closing while importing stops after the current file; what was imported stays.
      onClose={phase === 'import' ? () => (stop.current = true) : onClose}
    >
      {error ? (
        <>
          <ErrorBox message={error} />
          <footer className="modal-actions">
            {other}
            <button type="button" className="btn" onClick={onRetry}>
              Tentar de novo
            </button>
          </footer>
        </>
      ) : phase === 'scan' ? (
        <>
          <p role="status" className="folder-status">
            <FolderSearch size={20} aria-hidden="true" />
            {found === 0 ? 'Procurando PDFs…' : `Procurando… ${found} PDF${found > 1 ? 's' : ''} até agora.`}
          </p>
          <progress aria-label="Procurando partituras" />
          <p className="hint">Pastas na nuvem, como a do Google Drive, podem demorar na primeira vez.</p>
          <footer className="modal-actions">
            <button type="button" className="btn secondary" onClick={onClose}>
              Cancelar
            </button>
          </footer>
        </>
      ) : phase === 'import' ? (
        <>
          <p role="status" className="folder-status">
            Importando {progress.done} de {progress.total}: {progress.title}
          </p>
          <progress aria-label="Importação" value={progress.done - 1} max={progress.total} />
          <footer className="modal-actions">
            <button type="button" className="btn secondary" onClick={() => (stop.current = true)}>
              Parar
            </button>
          </footer>
        </>
      ) : phase === 'failed' ? (
        <>
          <p role="status">
            {added > 0 && `${pieces(added)} no repertório. `}
            {failures.length === 1
              ? '1 arquivo ficou de fora:'
              : `${failures.length} arquivos ficaram de fora:`}
          </p>
          <ul className="folder-failures">
            {failures.map(({ item, reason }) => (
              <li key={item.file.path}>
                <strong>{item.file.name}</strong>
                <span>{reason}</span>
              </li>
            ))}
          </ul>
          <footer className="modal-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setItems(failures.map(f => f.item));
                setPhase('review');
              }}
            >
              Voltar à lista
            </button>
            <button type="button" className="btn" onClick={onClose}>
              Fechar
            </button>
          </footer>
        </>
      ) : !items.length ? (
        <>
          <p role="status">
            {known > 0
              ? 'Nada novo: as partituras desta pasta já estão no Compasso.'
              : 'Não há PDFs nesta pasta nem nas subpastas.'}
          </p>
          <footer className="modal-actions">
            {other}
            <button type="button" className="btn" onClick={onClose}>
              Fechar
            </button>
          </footer>
        </>
      ) : (
        <form
          onSubmit={e => {
            e.preventDefault();
            void (chosen.length ? run() : leaveOut());
          }}
        >
          <p className="folder-intro">
            Cada PDF vira uma peça, copiada para o Compasso. Os arquivos da pasta não mudam. {notes.join(' ')}
          </p>
          <div className="folder-tools">
            <label className="folder-all">
              <input
                type="checkbox"
                data-autofocus
                checked={chosen.length === items.length}
                ref={el => {
                  if (el) el.indeterminate = chosen.length > 0 && chosen.length < items.length;
                }}
                onChange={e => setItems(all => all.map(i => ({ ...i, checked: e.target.checked })))}
              />
              Marcar todas
            </label>
            <Field label="Entram no repertório como">
              <select value={status} onChange={e => setStatus(e.target.value as PieceStatus)}>
                {Object.entries(statuses).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {list('Novas', fresh)}
          {list('Deixadas de fora antes', left)}
          <footer className="modal-actions folder-footer">
            {other}
            <button type="button" className="btn secondary" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn" disabled={!chosen.length && !fresh.length}>
              {chosen.length || !fresh.length ? `Importar ${pieces(chosen.length)}` : 'Deixar de fora'}
            </button>
          </footer>
        </form>
      )}
    </Modal>
  );
}
