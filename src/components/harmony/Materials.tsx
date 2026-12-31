import { ExternalLink } from 'lucide-react';
import { materials, type Licence } from '../../harmony/materials';

const answer = (allowed: boolean | null) => (allowed === null ? 'não informado' : allowed ? 'sim' : 'não');
/** "CC BY-SA 4.0 · uso comercial: sim · adaptação: sim · conferida em 27/12/2026". */
const licenceText = ({ name, commercial, adapt, checked }: Licence) =>
  `${name} · uso comercial: ${answer(commercial)} · adaptação: ${answer(adapt)} · conferida em ${checked.split('-').reverse().join('/')}`;

/** Books, PDFs and sites, the ones of the open level first. */
export default function Materials({ level }: { level: string }) {
  const here = materials.filter(m => m.levels.includes(level)),
    others = materials.filter(m => !here.includes(m));
  return (
    <details className="panel harmony-materials">
      <summary>Para ir além: livros, PDFs e sites</summary>
      {(
        [
          ['Para este nível', here],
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
                    <small className="hint">
                      {m.licence ? licenceText(m.licence) : 'Licença não conferida: só indicação.'}
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      <p className="hint">
        As explicações, as perguntas e as partituras do Compasso são próprias; nada destes materiais foi
        copiado. Os links abrem no navegador e precisam de internet. Alguns livros são vendidos à parte.
      </p>
    </details>
  );
}
