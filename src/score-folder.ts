import { db, storeAsset } from './db';
import { now, searchKey, uid, type PieceStatus } from './domain';
import { isPdfFile } from './files';
import { pickFolder } from './folders';
import { titleFromFileName } from './score-view';

/**
 * A folder of the computer full of scores (Google Drive for desktop shows the Drive as one): each PDF becomes a
 * piece of the repertoire. The files are copied into the app; nothing in the folder is ever changed.
 */
export const SCORE_FOLDER = 'score-folder';

export interface FolderFile {
  /** Path inside the folder, e.g. "Chopin/Noturno.pdf". */
  path: string;
  name: string;
  size: number;
  open: () => Promise<File>;
}

export const pickScoreFolder = () =>
  pickFolder({ id: 'compasso-partituras', mode: 'read', startIn: 'documents' });

/** Remembers the folder and the files already offered, so "Buscar novas" only selects what came after. */
export const rememberFolder = (handle: FileSystemDirectoryHandle, seen: Iterable<string>) =>
  db.handles.put({ id: SCORE_FOLDER, handle, name: handle.name, seen: [...new Set(seen)] });

// ---------- Listing ----------

type Listable = FileSystemDirectoryHandle & {
  values: () => AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
};
/** A cloud folder answers slowly, one request per subfolder: a few at a time makes the wait shorter. */
const PARALLEL = 8;
const isSystem = (name: string) => /^[.$]/.test(name) || name === 'System Volume Information';

export async function listPdfs(
  root: FileSystemDirectoryHandle,
  { signal, onFound }: { signal?: AbortSignal; onFound?: (count: number) => void } = {},
) {
  const files: FolderFile[] = [];
  let unreadable = 0;
  let level = [{ dir: root as Listable, path: '' }];
  while (level.length) {
    const next: typeof level = [];
    for (let i = 0; i < level.length; i += PARALLEL) {
      signal?.throwIfAborted();
      await Promise.all(
        level.slice(i, i + PARALLEL).map(async ({ dir, path }) => {
          try {
            for await (const entry of dir.values()) {
              if (signal?.aborted) return;
              if (isSystem(entry.name)) continue;
              if (entry.kind === 'directory')
                next.push({ dir: entry as Listable, path: `${path}${entry.name}/` });
              else if (isPdfFile({ name: entry.name, type: '' })) {
                const { size } = await entry.getFile().catch(() => ({ size: -1 }));
                if (size < 0) unreadable++;
                else {
                  const open = () => entry.getFile();
                  files.push({ path: path + entry.name, name: entry.name, size, open });
                  onFound?.(files.length);
                }
              }
            }
          } catch (error) {
            // One subfolder without permission does not lose the others; the folder itself must open.
            if (dir === root) throw error;
            unreadable++;
          }
        }),
      );
    }
    level = next;
  }
  signal?.throwIfAborted();
  files.sort((a, b) => a.path.localeCompare(b.path, 'pt-BR', { numeric: true }));
  return { files, unreadable };
}

// ---------- What is already in the app ----------

export interface StoredFile {
  name: string;
  size: number;
  open: () => Promise<Blob>;
}

/** Files of the scores in the app, whichever way they arrived (Aquecimento included). */
export async function storedScores(): Promise<StoredFile[]> {
  const scores = await db.scores.toArray();
  const assets = await db.assets.bulkGet([...new Set(scores.map(s => s.assetId))]);
  return assets.flatMap(a => (a ? [{ name: a.name, size: a.size, open: async () => a.blob }] : []));
}

async function sameContent(a: StoredFile, b: StoredFile) {
  try {
    const [x, y] = (await Promise.all([a, b].map(async f => (await f.open()).arrayBuffer()))).map(
      buffer => new Uint8Array(buffer),
    );
    return x.length === y.length && x.every((byte, i) => byte === y[i]);
  } catch {
    return false;
  }
}

/**
 * Splits the files into new ones and ones left out before (or deleted from the app since), and counts those
 * already in the app (known) and the copies of a file earlier in the list (repeated). The name and size decide;
 * only files of equal size and another name are read, since reading may mean downloading them.
 */
export async function compareFiles(
  files: FolderFile[],
  stored: StoredFile[],
  seen: ReadonlySet<string>,
  signal?: AbortSignal,
) {
  const bySize = new Map<number, StoredFile[]>();
  const add = (file: StoredFile) => bySize.set(file.size, [...(bySize.get(file.size) ?? []), file]);
  stored.forEach(add);
  const fresh: FolderFile[] = [],
    left: FolderFile[] = [];
  const inApp = new Set(stored);
  let known = 0,
    repeated = 0;
  for (const file of files) {
    signal?.throwIfAborted();
    const twins = bySize.get(file.size) ?? [];
    let twin = twins.find(t => searchKey(t.name) === searchKey(file.name));
    for (const other of twins) if (!twin && (await sameContent(other, file))) twin = other;
    if (twin) {
      if (inApp.has(twin)) known++;
      else repeated++;
      continue;
    }
    add(file);
    (seen.has(file.path) ? left : fresh).push(file);
  }
  return { fresh, left, known, repeated };
}

// ---------- Title and composer from the file name ----------

/** Surnames as searches compare them. Ambiguous ones ("field", "part") carry the first name. */
const COMPOSERS =
  'albeniz,alkan,arensky,arvo part,bach,balakirev,barber,bartok,beethoven,bellini,berlioz,bernstein,bizet,boccherini,borodin,boulanger,brahms,britten,burgmuller,busoni,buxtehude,byrd,camargo guarnieri,chabrier,chaminade,chopin,chiquinha gonzaga,clementi,copland,corelli,couperin,cramer,czerny,debussy,de falla,diabelli,dohnanyi,donizetti,dussek,dvorak,einaudi,elgar,ernesto nazareth,faure,franck,gershwin,ginastera,gismonti,glinka,gluck,gottschalk,gounod,grainger,granados,grieg,guarnieri,gurlitt,handel,haendel,hanon,haydn,heller,hindemith,hisaishi,hummel,ibert,janacek,john cage,john field,john williams,joplin,kabalevsky,kapustin,khachaturian,kohler,kuhlau,lecuona,leschetizky,ligeti,liszt,lorenzo fernandez,lully,lyadov,macdowell,mahler,massenet,medtner,mendelssohn,messiaen,mignone,milhaud,monteverdi,moscheles,moszkowski,mozart,mussorgsky,nazareth,nepomuceno,offenbach,pachelbel,paderewski,paganini,pergolesi,philip glass,piazzolla,poulenc,prokofiev,puccini,purcell,rachmaninoff,rachmaninov,radames gnattali,rameau,ravel,reger,respighi,rimsky korsakov,rossini,saint saens,sakamoto,satie,scarlatti,schoenberg,schubert,schumann,scriabin,shostakovich,sibelius,sinding,smetana,soler,strauss,stravinsky,szymanowski,tchaikovsky,telemann,thalberg,tiersen,tom jobim,turina,verdi,villa lobos,vivaldi,wagner,weber,webern,yann tiersen,yiruma,zequinha de abreu,zimmer'.split(
    ',',
  );
/** " chopin op 9 ": lower case, no accents, single spaces around every word. */
const words = (text: string) =>
  ` ${searchKey(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
const wordCount = (text: string) => words(text).trim().split(' ').length;

/**
 * "Chopin - Noturno op. 9.pdf" → Noturno op. 9, by Chopin. The composer is only filled in when the name is
 * recognised (a known one, or one already in the repertoire); otherwise the whole name stays as the title.
 */
export function pieceFromPath(path: string, repertoire: Iterable<string> = []) {
  const folders = path.normalize('NFC').split('/');
  const base = titleFromFileName(folders.pop()!);
  const text =
    base
      .replace(/_+/g, ' ')
      .replace(/^(?:c[óo]pia de|copy of)\s+/i, '')
      .replace(/^(?:(?:IMSLP|PMLP)\d+\s*[-–]?\s*)+/i, '')
      .replace(/\s*\(\d+\)$/, '')
      .replace(/\s+/g, ' ')
      .trim() || base;
  const known = new Set([...repertoire].filter(name => name.trim()).map(words));
  const isComposer = (part: string) =>
    wordCount(part) <= 5 && (known.has(words(part)) || COMPOSERS.some(c => words(part).includes(` ${c} `)));
  const result = (title: string, composer: string) => ({
    title: title.slice(0, 160),
    composer: composer.slice(0, 120),
  });

  let parts = text.split(/\s+-\s+|\s*[–—]\s*/).filter(Boolean);
  const tight = /^([^\s-]+)-(\S.*)$/.exec(text);
  if (parts.length === 1 && tight && isComposer(tight[1])) parts = tight.slice(1);
  if (parts.length > 1) {
    // "Homenagem a Chopin - Villa-Lobos": the shortest one is the person.
    const [composer] = parts.filter(isComposer).sort((a, b) => wordCount(a) - wordCount(b));
    if (composer) return result(parts.filter(p => p !== composer).join(' - ') || text, composer);
  }
  // "Chopin Noturno op 9", "J. S. Bach Invenção 1": the title stays whole.
  const start = COMPOSERS.map(c => new RegExp(`^ (?:\\p{L} ){0,3}${c} `, 'u').exec(words(text))?.[0]).find(
    Boolean,
  );
  if (start) {
    const count = start.trim().split(' ').length;
    return result(text, new RegExp(`^(?:[^\\p{L}]*\\p{L}+){${count}}`, 'u').exec(text)?.[0] ?? '');
  }
  return result(text, folders.reverse().find(isComposer) ?? '');
}

// ---------- Importing ----------

const isPdfContent = (bytes: ArrayBuffer) =>
  // Readers accept a little noise before the signature.
  new TextDecoder('latin1').decode(bytes.slice(0, 1024)).includes('%PDF-');

export async function importPiece(
  file: Pick<FolderFile, 'name' | 'open'>,
  { title, composer, status }: { title: string; composer: string; status: PieceStatus },
) {
  const source = await file.open();
  if (source.size > 100 * 1024 * 1024) throw new Error('Maior que 100 MB.');
  // Read whole before saving: the copy no longer depends on the folder, and a download that fails shows here.
  const bytes = await source.arrayBuffer();
  if (!isPdfContent(bytes)) throw new Error('Não é um PDF válido.');
  const copy = new File([bytes], file.name, { type: 'application/pdf' });
  const id = uid(),
    at = now();
  await db.transaction('rw', [db.pieces, db.assets, db.scores], async () => {
    await db.pieces.add({
      id,
      title: title.trim() || titleFromFileName(file.name),
      composer: composer.trim(),
      status,
      tags: '',
      createdAt: at,
      updatedAt: at,
    });
    const asset = await storeAsset(copy);
    await db.scores.add({
      id: uid(),
      pieceId: id,
      assetId: asset.id,
      title: titleFromFileName(file.name),
      createdAt: at,
    });
  });
  return id;
}

const nameOf = (error: unknown) => (error as { name?: unknown } | null)?.name;
/** The browser has no room left: the next files would fail too. */
export const isOutOfSpace = (error: unknown) =>
  nameOf(error) === 'QuotaExceededError' ||
  nameOf((error as { inner?: unknown } | null)?.inner) === 'QuotaExceededError';

export function importError(error: unknown) {
  if (isOutOfSpace(error)) return 'O espaço do navegador acabou.';
  if (error instanceof DOMException || nameOf(error) === 'AbortError')
    return 'O arquivo não pôde ser lido. Se ele fica na nuvem, confira a conexão.';
  return error instanceof Error && error.message ? error.message : 'Não foi possível importar.';
}

export function folderError(error: unknown, name: string) {
  return nameOf(error) === 'NotAllowedError'
    ? `O navegador não permitiu ler a pasta “${name}”.`
    : `A pasta “${name}” não foi encontrada. Se ela fica no Google Drive, abra o programa do Drive no computador e tente de novo.`;
}
