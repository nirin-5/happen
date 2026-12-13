// Kopieren (E6): Eintrag, Mahlzeit oder ganzen Tag auf einen anderen Tag / in eine andere Mahlzeit.
import { useEffect, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, Segmented } from '../../components/ui';
import { DateField } from '../../components/fields';
import { Copy } from '../../components/icons';
import { copyEntries, deleteEntries, totalKcal } from '../../db/diary';
import type { DiaryEntry } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { addDays, diffDays, fmtDate, todayISO, type ISODate } from '../../lib/date';
import { fmtCount, fmtKcal } from '../../lib/format';
import { MEAL_BY_ID, MEAL_OPTIONS, type MealId } from '../../lib/meals';

export interface CopyRequest {
  title: string;
  entries: DiaryEntry[];
  /** ganzer Tag: Mahlzeiten bleiben erhalten */
  wholeDay?: boolean;
}

function dayText(date: ISODate, today: ISODate): string {
  const diff = diffDays(today, date);
  if (diff === 0) return 'heute';
  if (diff === -1) return 'gestern';
  if (diff === 1) return 'morgen';
  return `den ${fmtDate(date)}`;
}

export function CopySheet({ request, onClose }: { request: CopyRequest | null; onClose: () => void }) {
  const { toast } = useUi();
  const today = todayISO();
  const [date, setDate] = useState<ISODate>(today);
  const [meal, setMeal] = useState<MealId>('breakfast');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!request) return;
    const source = request.entries[0];
    // Ganzer Tag von heute → morgen; sonst standardmäßig nach heute
    setDate(request.wholeDay && source?.date === today ? addDays(today, 1) : today);
    setMeal(source?.meal ?? 'breakfast');
    setBusy(false);
  }, [request, today]);

  const entries = request?.entries ?? [];
  const count = fmtCount(entries.length, 'Eintrag', 'Einträge');

  const submit = async () => {
    if (!request || busy || !date) return;
    setBusy(true);
    const copied = await copyEntries(entries, date, request.wholeDay ? undefined : meal);
    onClose();
    const where = request.wholeDay ? dayText(date, today) : `${dayText(date, today)}, ${MEAL_BY_ID[meal].label}`;
    toast(`${count} kopiert nach ${where}`, { label: 'Rückgängig', onClick: () => deleteEntries(copied.map((e) => e.id)) });
  };

  const quick: { label: string; date: ISODate }[] = [
    { label: 'Gestern', date: addDays(today, -1) },
    { label: 'Heute', date: today },
    { label: 'Morgen', date: addDays(today, 1) },
  ];

  return (
    <BottomSheet
      open={!!request}
      onClose={onClose}
      title={request?.title ?? ''}
      footer={
        <Button block icon={Copy} onClick={submit} disabled={!date || busy || entries.length === 0}>
          {count} kopieren
        </Button>
      }
    >
      <div className="stack">
        <p className="muted secondary num">
          {count} · {fmtKcal(totalKcal(entries))}
        </p>
        <div className="field">
          <span className="field__label" id="copy-day">
            Nach
          </span>
          <div className="chip-row chip-row--wrap" role="group" aria-labelledby="copy-day">
            {quick.map((q) => (
              <Chip key={q.label} selected={date === q.date} onClick={() => setDate(q.date)}>
                {q.label}
              </Chip>
            ))}
          </div>
        </div>
        <DateField label="Datum" value={date} onChange={setDate} max={addDays(today, 30)} />
        {request?.wholeDay ? (
          <p className="muted secondary">Jeder Eintrag landet in derselben Mahlzeit wie vorher.</p>
        ) : (
          <div className="field">
            <span className="field__label">In Mahlzeit</span>
            <Segmented label="In Mahlzeit" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
