import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/db';
import {
  compareFiles,
  importError,
  importPiece,
  listPdfs,
  pieceFromPath,
  storedScores,
  type FolderFile,
} from '../src/score-folder';

const pdf = (text: string) => `%PDF-1.7\n${text}`;
const file = (path: string, content: string, open = vi.fn()): FolderFile => {
  const name = path.split('/').pop()!;
  open.mockImplementation(async () => new File([content], name));
  return { path, name, size: new Blob([content]).size, open };
};

afterEach(async () => {
  await Promise.all([db.pieces.clear(), db.scores.clear(), db.assets.clear()]);
});

describe('title and composer from the file name', () => {
  it.each([
    ['Bach - Prelúdio em Dó.pdf', 'Prelúdio em Dó', 'Bach'],
    ['Noturno op. 9 nº 2 - Frédéric Chopin.pdf', 'Noturno op. 9 nº 2', 'Frédéric Chopin'],
    ['Beethoven – Sonata op. 27 nº 2 – 1º movimento.pdf', 'Sonata op. 27 nº 2 - 1º movimento', 'Beethoven'],
    ['Chopin-Nocturne_Op9.pdf', 'Nocturne Op9', 'Chopin'],
    ['IMSLP00123-Debussy_-_Clair_de_Lune (1).pdf', 'Clair de Lune', 'Debussy'],
    ['Cópia de Dvořák - Humoresque.PDF', 'Humoresque', 'Dvořák'],
    ['Villa-Lobos - Choros nº 5.pdf', 'Choros nº 5', 'Villa-Lobos'],
    ['Homenagem a Chopin - Villa-Lobos.pdf', 'Homenagem a Chopin', 'Villa-Lobos'],
    ['J. S. Bach Invenção 1.pdf', 'J. S. Bach Invenção 1', 'J. S. Bach'],
    ['Saint-Saëns O Cisne.pdf', 'Saint-Saëns O Cisne', 'Saint-Saëns'],
    // Nobody recognised: nothing is made up, and nothing is lost.
    ['Sonata ao Luar - 1º movimento.pdf', 'Sonata ao Luar - 1º movimento', ''],
    ['Le Tombeau de Couperin.pdf', 'Le Tombeau de Couperin', ''],
    ['Op. 28 No. 4.pdf', 'Op. 28 No. 4', ''],
    ['Chopin.pdf', 'Chopin', 'Chopin'],
    // The folder tells the composer when the name does not.
    ['Partituras/Chopin/Estudos/Op. 10 nº 3.pdf', 'Op. 10 nº 3', 'Chopin'],
    ['Partituras/Chopin/Liszt - Consolação.pdf', 'Consolação', 'Liszt'],
  ])('%s', (path, title, composer) => {
    expect(pieceFromPath(path)).toEqual({ title, composer });
  });
  it('recognises the composers of the repertoire', () => {
    expect(pieceFromPath('Valsa - Ana Souza.pdf').composer).toBe('');
    expect(pieceFromPath('Valsa - Ana Souza.pdf', ['', 'ana souza'])).toEqual({
      title: 'Valsa',
      composer: 'Ana Souza',
    });
  });
});

describe('listing', () => {
  type Tree = { [name: string]: Tree | string | Error };
  const folder = (name: string, tree: Tree | Error): FileSystemDirectoryHandle =>
    ({
      kind: 'directory',
      name,
      async *values() {
        if (tree instanceof Error) throw tree;
        for (const [child, value] of Object.entries(tree))
          yield typeof value === 'string'
            ? { kind: 'file', name: child, getFile: async () => new File([value], child) }
            : folder(child, value as Tree | Error);
      },
    }) as unknown as FileSystemDirectoryHandle;

  it('finds the PDFs of every subfolder and survives one that cannot be read', async () => {
    const onFound = vi.fn();
    const root = folder('Partituras', {
      'z.PDF': pdf('z'),
      'notas.txt': 'x',
      '._z.pdf': 'macOS',
      $RECYCLE: { 'apagada.pdf': pdf('x') },
      Chopin: { 'Op. 10.pdf': pdf('10'), 'Op. 9.pdf': pdf('9'), Estudos: { 'a.pdf': pdf('a') } },
      Trancada: new DOMException('', 'NotAllowedError'),
    });
    const { files, unreadable } = await listPdfs(root, { onFound });
    expect(files.map(f => f.path)).toEqual([
      'Chopin/Estudos/a.pdf',
      'Chopin/Op. 9.pdf',
      'Chopin/Op. 10.pdf',
      'z.PDF',
    ]);
    expect(unreadable).toBe(1);
    expect(onFound).toHaveBeenLastCalledWith(4);
  });
  it('fails when the folder itself is gone, and stops when cancelled', async () => {
    await expect(listPdfs(folder('X', new DOMException('', 'NotFoundError')))).rejects.toThrow();
    const signal = AbortSignal.abort();
    await expect(listPdfs(folder('X', { 'a.pdf': 'a' }), { signal })).rejects.toThrow();
  });
});

describe('what is new', () => {
  it('compares names and sizes, and reads only files of equal size', async () => {
    const stored = [
      { name: 'Noturno.pdf', size: 9, open: async () => new Blob([pdf('')]) },
      { name: 'Renomeada depois.pdf', size: 12, open: async () => new Blob([pdf('abc')]) },
    ];
    const other = vi.fn(),
      byName = vi.fn();
    const result = await compareFiles(
      [
        file('Chopin/noturno.pdf', pdf(''), byName),
        file('Valsa.pdf', pdf('abc')),
        file('Outra.pdf', pdf('xyz')),
        file('Outra (1).pdf', pdf('xyz')),
        file('Só ela.pdf', pdf('tamanho único'), other),
        file('Recusada.pdf', pdf('recusada uma vez')),
      ],
      stored,
      new Set(['Recusada.pdf', 'Valsa.pdf']),
    );
    expect(result.fresh.map(f => f.name)).toEqual(['Outra.pdf', 'Só ela.pdf']);
    expect(result.left.map(f => f.name)).toEqual(['Recusada.pdf']);
    expect(result).toMatchObject({ known: 2, repeated: 1 });
    expect(byName).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
  });
});

describe('importing', () => {
  const as = { title: ' Noturno ', composer: 'Chopin', status: 'planned' } as const;
  it('stores a piece with its own copy of the score, known from then on', async () => {
    const item = file('Chopin/Op. 9.pdf', pdf('noturno'));
    const id = await importPiece(item, as);
    expect(await db.pieces.get(id)).toMatchObject({
      title: 'Noturno',
      composer: 'Chopin',
      status: 'planned',
    });
    const [score] = await db.scores.toArray();
    expect(score).toMatchObject({ pieceId: id, title: 'Op. 9' });
    expect(await db.assets.get(score.assetId)).toMatchObject({
      name: 'Op. 9.pdf',
      mime: 'application/pdf',
      size: item.size,
    });
    expect((await compareFiles([item], await storedScores(), new Set())).known).toBe(1);
  });
  it('leaves nothing behind for a file that is not a PDF or cannot be read', async () => {
    await expect(importPiece(file('x.pdf', '\u0002\u0000'), as)).rejects.toThrow('Não é um PDF válido.');
    const gone = file('y.pdf', '');
    gone.open = () => Promise.reject(new DOMException('', 'NotReadableError'));
    const error = await importPiece(gone, as).catch(e => e);
    expect(importError(error)).toContain('não pôde ser lido');
    expect(await db.pieces.count()).toBe(0);
    expect(await db.assets.count()).toBe(0);
  });
});
