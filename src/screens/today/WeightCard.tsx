// Gewicht-Karte: Schnelleingabe für den Tag.
import { useEffect, useState } from 'react';
import { Card, IconCircle, Button } from '../../components/ui';
import { NumberField } from '../../components/fields';
import { Scales } from '../../components/icons';
import { setWeight, useWeightEntry, useWeightOn } from '../../db/profile';
import { addDays, type ISODate } from '../../lib/date';
import { fmtDec1, fmtSignedDec1 } from '../../lib/format';
import { useTrendSummary } from '../../db/progress';
import { useUi } from '../../app/UiContext';

export function WeightCard({ date }: { date: ISODate }) {
  const entry = useWeightEntry(date);
  const last = useWeightOn(addDays(date, -1));
  const [value, setValue] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const { toast } = useUi();
  const trend = useTrendSummary(date);
  const trendText =
    trend != null
      ? `Trend ${fmtDec1(trend.trend)} kg${trend.change != null ? ` · ${fmtSignedDec1(trend.change)} kg zur Vorwoche` : ''}`
      : null;

  useEffect(() => {
    setValue(entry?.kg ?? last ?? null);
  }, [entry, last]);

  const save = async () => {
    if (value == null || value < 30 || value > 350) return;
    await setWeight(date, Math.round(value * 10) / 10);
    setEditing(false);
    toast('Gewicht gespeichert');
  };

  return (
    <Card className="mini-card mini-card--weight">
      <IconCircle icon={Scales} circleVar="--weight-circle" iconVar="--weight-icon" />
      <div className="mini-card__main">
        <span className="mini-card__title">Gewicht</span>
        {entry && !editing ? (
          <>
            <span className="mini-card__sub num">{fmtDec1(entry.kg)} kg eingetragen</span>
            {trendText && <span className="mini-card__sub num">{trendText}</span>}
          </>
        ) : (
          <span className="mini-card__sub">Am besten morgens, vor dem Frühstück</span>
        )}
      </div>
      {entry && !editing ? (
        <Button variant="plain" onClick={() => setEditing(true)}>
          Ändern
        </Button>
      ) : (
        <div className="mini-card__input" data-noswipe>
          <NumberField ariaLabel="Gewicht in Kilogramm" value={value} onChange={setValue} unit="kg" min={30} max={350} />
          <Button variant="secondary" className="btn--small" onClick={save} disabled={value == null}>
            Speichern
          </Button>
        </div>
      )}
    </Card>
  );
}
