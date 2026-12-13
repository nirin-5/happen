// Ausschlussliste (V7, 6.3): Begriffe („Pilze“) oder genau ein Lebensmittel; gilt auch für Rezeptzutaten.
import { useMemo, useState } from 'react';
import { Page } from '../../components/Page';
import { Button, Card, EmptyState, ListGroup } from '../../components/ui';
import { TextField } from '../../components/fields';
import { Prohibit, Trash } from '../../components/icons';
import { addExclusion, deleteExclusion, restoreExclusion, useExclusions } from '../../db/exclusions';
import { useFoodSearchIndex } from '../../db/foods';
import { useUi } from '../../app/UiContext';
import { sourceLabel } from '../add/QuantitySheet';
import type { Food } from '../../db/types';

export function ExclusionsScreen() {
  const list = useExclusions();
  const index = useFoodSearchIndex();
  const { toast } = useUi();
  const [term, setTerm] = useState('');
  const q = term.trim();
  const matches = useMemo(() => (index && q.length >= 2 ? index.search(q, { limit: 4 }) : []), [index, q]);

  const add = async (t: string, foodId?: string) => {
    const x = await addExclusion(t, foodId);
    if (!x) toast(`„${t}“ steht schon auf der Liste`);
    else toast(`„${x.term}“ wird nicht mehr vorgeschlagen`);
    setTerm('');
  };

  const remove = async (id: string) => {
    const x = await deleteExclusion(id);
    if (x) toast(`„${x.term}“ entfernt`, { label: 'Rückgängig', onClick: () => restoreExclusion(x) });
  };

  return (
    <Page title="Ausschlussliste" back="/mehr">
      <div className="stack">
        <p className="muted secondary">
          Was hier steht, schlägt Happen nie vor – auch nicht als Zutat in Rezepten. Ein Begriff wie „Pilze“ trifft alle
          Lebensmittel, in deren Namen er vorkommt.
        </p>
        <Card className="stack">
          <form
            className="tag-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (q) add(q);
            }}
          >
            <TextField label="Begriff" value={term} onChange={setTerm} maxLength={60} placeholder="z. B. Pilze, Lachs, Rosinen" />
            <Button type="submit" variant="secondary" className="btn--shrink" disabled={!q}>
              Hinzufügen
            </Button>
          </form>
          {matches.length > 0 && (
            <div>
              <h2 className="list-heading">Oder genau dieses Lebensmittel</h2>
              <ul className="result-list result-list--flat">
                {matches.map((d) => (
                  <li key={d.id}>
                    <button type="button" className="result" onClick={() => add(d.name, d.id)}>
                      <span className="result__main">
                        <span className="result__name">{d.name}</span>
                        <span className="result__sub">{sourceLabel({ source: d.source as Food['source'], brand: d.brand })}</span>
                      </span>
                      <Prohibit size={20} aria-hidden className="muted" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        {list && list.length === 0 && <EmptyState icon={Prohibit} text="Noch nichts ausgeschlossen." />}
        {list && list.length > 0 && (
          <ListGroup title={`Ausgeschlossen (${list.length})`}>
            {list.map((x) => (
              <div key={x.id} className="list-row">
                <span className="list-row__main">
                  <span className="list-row__title">{x.term}</span>
                  <span className="list-row__sub">{x.foodId ? 'genau dieses Lebensmittel' : 'Begriff im Namen'}</span>
                </span>
                <button type="button" className="icon-btn" aria-label={`„${x.term}“ von der Liste nehmen`} onClick={() => remove(x.id)}>
                  <Trash size={20} />
                </button>
              </div>
            ))}
          </ListGroup>
        )}
      </div>
    </Page>
  );
}
