import { ExternalLink } from 'lucide-react';
import { materials } from '../../harmony/materials';

/** Books, PDFs and sites, the ones of the open level first. */
export default function Materials({ level }: { level: number }) {
  const here = materials.filter(m => m.levels.includes(level)),
    others = materials.filter(m => !here.includes(m));
  return (
    <details className="panel harmony-materials">
      <summary>Para ir além: livros, PDFs e sites</summary>
      {(
        [
          [`Para o nível ${level}`, here],
          ['Para os outros níveis', others],
        ] as const
      ).map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title}>
              <h3>{title}</h3>
              <ul>
                {list.map(m => (
                  <li key={m.title}>
                    {m.url ? (
                      <a href={m.url} target="_blank" rel="noreferrer">
                        {m.title}
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    ) : (
                      <strong>{m.title}</strong>
                    )}{' '}
                    <span className="hint">
                      {m.by} · {m.kind}
                      {m.language === 'en' && ' em inglês'}
                    </span>
                    <p>{m.about}</p>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      <p className="hint">
        Os links abrem no navegador e precisam de internet. Os livros são vendidos à parte.
      </p>
    </details>
  );
}
