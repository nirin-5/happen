// Gewicht eintragen (aus dem Schnellmenü)
import { useState } from 'react';
import { Page } from '../components/Page';
import { Button, Card } from '../components/ui';
import { NumberField } from '../components/fields';
import { setWeight, useWeightEntry, useWeightOn } from '../db/profile';
import { addDays, fmtDate, type ISODate } from '../lib/date';
import { useUi } from '../app/UiContext';

export function WeightEntryScreen({ date }: { date: ISODate }) {
  const entry = useWeightEntry(date);
  const last = useWeightOn(addDays(date, -1));
  const [value, setValue] = useState<number | null>(null);
  const { toast } = useUi();
  const v = value ?? entry?.kg ?? last ?? null;
  return (
    <Page title="Gewicht" back noTabbar>
      <Card className="stack">
        <p className="muted secondary">Für {fmtDate(date)}. Am besten morgens, vor dem Frühstück.</p>
        <NumberField label="Gewicht" unit="kg" value={v} onChange={setValue} min={30} max={350} autoFocus />
        <Button
          block
          disabled={v == null || v < 30 || v > 350}
          onClick={async () => {
            await setWeight(date, Math.round(v! * 10) / 10);
            toast('Gewicht gespeichert');
            history.back();
          }}
        >
          Speichern
        </Button>
      </Card>
    </Page>
  );
}
