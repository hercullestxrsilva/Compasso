import { Usb } from 'lucide-react';
import { connectMidi, type MidiStatus } from '../../sightreading/midi';
import { midiLabel } from '../../sightreading/music';

const midiText: Record<Exclude<MidiStatus['state'], 'ready'>, string> = {
  idle: 'Ligue o piano ao computador e conecte. O navegador pede sua permissão uma vez.',
  requesting: 'Aguardando a permissão do navegador…',
  unsupported:
    'Este navegador não lê MIDI. Use Chrome, Edge ou Firefox no computador, ou Chrome no Android. O iPad ainda não oferece esse acesso.',
  insecure:
    'O MIDI só funciona em endereço seguro. No computador, abra o Compasso por http://127.0.0.1; em outros aparelhos, por https.',
  denied: 'O acesso ao MIDI está bloqueado. Libere nas permissões do site, ao lado do endereço, e reconecte.',
  failed: 'Não foi possível abrir o MIDI. Feche outros programas que usam o piano e tente de novo.',
};
/** Whether the piano is connected, and the last key it sent. */
export default function MidiPanel({ midi }: { midi: MidiStatus }) {
  const connected = midi.state === 'ready' && midi.inputs.length > 0;
  const canConnect = ['idle', 'denied', 'failed'].includes(midi.state);
  return (
    <div className={`reading-midi ${connected ? 'connected' : ''}`}>
      <Usb size={18} aria-hidden="true" />
      <p role="status">
        {midi.state !== 'ready' ? (
          midiText[midi.state]
        ) : connected ? (
          <>
            <strong>{midi.inputs.join(', ')}</strong>{' '}
            {midi.lastNote === null
              ? 'conectado. Toque uma tecla para testar.'
              : `conectado. Última tecla: ${midiLabel(midi.lastNote)}.`}
          </>
        ) : (
          'Nenhum piano encontrado. Ligue o piano e o cabo: ele aparece aqui sozinho.'
        )}
      </p>
      {canConnect && (
        <button type="button" className="btn small" onClick={() => void connectMidi()}>
          Conectar piano
        </button>
      )}
    </div>
  );
}
