import { BookOpenText, FileMusic, Flame, Layers } from 'lucide-react';
import type { View } from '../router';
import '../styles/welcome.css';

const starts: readonly (readonly [View | 'add', string, string, typeof Flame])[] = [
  ['harmony', 'Aprender acordes', 'Veja, ouça e toque os acordes de um tom.', Layers],
  ['reading', 'Ler uma partitura', 'O app escreve uma nova, do seu nível.', BookOpenText],
  ['warmups', 'Tocar uma escala', '57 escalas com dedilhado.', Flame],
  ['add', 'Abrir sua partitura', 'PDF ou foto, para anotar e praticar.', FileMusic],
];

/** For who opens the app for the first time: four ways to begin, and what to know before. */
export default function Welcome({
  onNavigate,
  onAdd,
}: {
  onNavigate: (view: string) => void;
  onAdd: () => void;
}) {
  return (
    <section className="panel welcome" aria-labelledby="comece-por-aqui">
      <h2 id="comece-por-aqui">Comece por aqui</h2>
      <div className="welcome-cards">
        {starts.map(([to, title, text, Icon]) => (
          <button key={to} type="button" onClick={() => (to === 'add' ? onAdd() : onNavigate(to))}>
            <Icon size={22} aria-hidden="true" />
            <strong>{title}</strong>
            <span>{text}</span>
          </button>
        ))}
      </div>
      <ul className="hint">
        <li>
          <strong>Com piano digital:</strong> ligue o cabo USB e use o Chrome ou o Edge no computador, e o app
          confere cada nota. Sem cabo, toque no teclado da tela ou avalie você mesmo.
        </li>
        <li>
          <strong>Seus dados</strong> ficam só neste navegador, sem cadastro. Para levar a outro aparelho,
          exporte um backup em Preferências e dados.
        </li>
      </ul>
    </section>
  );
}
