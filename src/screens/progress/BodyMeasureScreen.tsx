// Körpermaße eintragen/ändern für einen Tag.
import { useEffect, useState } from 'react';
import { Page } from '../../components/Page';
import { Button, Card } from '../../components/ui';
import { DateField, NumberField } from '../../components/fields';
import { Trash } from '../../components/icons';
import { deleteBodyMeasure, saveBodyMeasure, useBodyMeasures } from '../../db/profile';
import type { BodyMeasure } from '../../db/types';
import { todayISO, type ISODate } from '../../lib/date';
import { useUi } from '../../app/UiContext';
import { MEASURES } from './BodyCard';

type Values = Partial<Record<(typeof MEASURES)[number]['key'], number | null>>;

export function BodyMeasureScreen({ date: initial }: { date: ISODate }) {
  const list = useBodyMeasures();
  const { toast } = useUi();
  const [date, setDate] = useState<ISODate>(initial);
  const [values, setValues] = useState<Values>({});
  const existing = list?.find((b) => b.date === date);

  useEffect(() => {
    setValues(existing ? { ...existing } : {});
  }, [existing, date]);

  const any = MEASURES.some((m) => values[m.key] != null);
  const save = async () => {
    const m: BodyMeasure = { date };
    for (const { key } of MEASURES) {
      const v = values[key];
      if (v != null) m[key] = Math.round(v * 10) / 10;
    }
    await saveBodyMeasure(m);
    toast('Körpermaße gespeichert');
    history.back();
  };

  return (
    <Page title="Körpermaße" back noTabbar>
      <div className="stack">
        <Card className="stack">
          <DateField label="Datum" value={date} max={todayISO()} onChange={(v) => v && setDate(v)} />
          <div className="form-grid">
            {MEASURES.map((m) => (
              <NumberField
                key={m.key}
                label={m.label}
                unit={m.unit}
                value={values[m.key] ?? null}
                onChange={(v) => setValues((x) => ({ ...x, [m.key]: v }))}
                min={m.unit === '%' ? 3 : 30}
                max={m.unit === '%' ? 70 : 250}
              />
            ))}
          </div>
          <p className="muted small">Umfänge morgens, entspannt und immer an derselben Stelle messen (Bauch: auf Höhe des Bauchnabels).</p>
        </Card>
        <div className="btn-row">
          {existing && (
            <Button
              variant="danger"
              icon={Trash}
              className="btn--shrink"
              onClick={async () => {
                await deleteBodyMeasure(date);
                toast('Messung gelöscht');
                history.back();
              }}
            >
              Löschen
            </Button>
          )}
          <Button onClick={save} disabled={!any}>
            Speichern
          </Button>
        </div>
      </div>
    </Page>
  );
}
