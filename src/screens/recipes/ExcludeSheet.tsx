// Zutat aus einem Rezept direkt auf die Ausschlussliste setzen (Begriff vorgeschlagen, änderbar).
import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/ui';
import { TextField } from '../../components/fields';
import { addExclusion, deleteExclusion } from '../../db/exclusions';
import { exclusionTerm } from '../../lib/ingredientMatch';
import { useUi } from '../../app/UiContext';

export function ExcludeSheet({ ingredient, onClose }: { ingredient: string | null; onClose: () => void }) {
  const { toast } = useUi();
  const [term, setTerm] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ingredient) setTerm(exclusionTerm(ingredient));
  }, [ingredient]);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = term.trim();
    if (!t) return;
    const x = await addExclusion(t);
    onClose();
    if (x) toast(`„${x.term}“ steht jetzt auf der Ausschlussliste`, { label: 'Rückgängig', onClick: () => deleteExclusion(x.id) });
    else toast(`„${t}“ steht schon auf der Ausschlussliste`);
  };

  return (
    <BottomSheet
      open={!!ingredient}
      onClose={onClose}
      title="Auf die Ausschlussliste"
      initialFocus={inputRef}
      footer={
        <div className="btn-row">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button onClick={() => save()} disabled={!term.trim()}>
            Hinzufügen
          </Button>
        </div>
      }
    >
      <form className="stack" onSubmit={save}>
        <p className="secondary">
          Zutat im Rezept: <strong>{ingredient}</strong>
        </p>
        <TextField
          label="Begriff"
          value={term}
          onChange={setTerm}
          maxLength={60}
          inputRef={inputRef}
          hint="Alles, dessen Name diesen Begriff enthält, schlägt Happen nicht mehr vor – auch Gemini nicht. Die Einzahl trifft mehr: „Zwiebel“ passt auch zu „Zwiebeln“."
        />
        <p className="muted small">
          Die ganze Liste findest du unter{' '}
          <Link href="/mehr/ausschluss" className="link">
            Mehr → Ausschlussliste
          </Link>
          .
        </p>
      </form>
    </BottomSheet>
  );
}
