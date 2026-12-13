// Als Vorlage speichern (E8/R4): aus einer Mahlzeit oder einem einzelnen Eintrag.
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Segmented } from '../../components/ui';
import { TextField } from '../../components/fields';
import { Bookmark } from '../../components/icons';
import { itemFromEntry, saveTemplate } from '../../db/templates';
import type { DiaryEntry } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { fmtInt, fmtKcal } from '../../lib/format';
import { MEAL_OPTIONS, type MealId } from '../../lib/meals';
import { totalKcal } from '../../db/diary';

export interface TemplateRequest {
  entries: DiaryEntry[];
  name: string;
}

export function SaveTemplateSheet({ request, onClose }: { request: TemplateRequest | null; onClose: () => void }) {
  const { toast } = useUi();
  const [name, setName] = useState('');
  const [meal, setMeal] = useState<MealId>('breakfast');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!request) return;
    setName(request.name);
    setMeal(request.entries[0]?.meal ?? 'breakfast');
  }, [request]);

  const entries = request?.entries ?? [];
  const valid = name.trim().length > 0 && entries.length > 0;

  const submit = async () => {
    if (!valid) return;
    const sorted = [...entries].sort((a, b) => a.createdAt - b.createdAt);
    const t = await saveTemplate({ name: name.trim(), meal, items: sorted.map(itemFromEntry) });
    onClose();
    toast(`Vorlage „${t.name}“ gespeichert`);
  };

  return (
    <BottomSheet
      open={!!request}
      onClose={onClose}
      title="Als Vorlage speichern"
      initialFocus={nameRef}
      footer={
        <Button block icon={Bookmark} onClick={submit} disabled={!valid}>
          Vorlage speichern
        </Button>
      }
    >
      <div className="stack">
        <TextField label="Name" value={name} onChange={setName} placeholder="z. B. Standard-Frühstück" maxLength={40} inputRef={nameRef} />
        <div className="field">
          <span className="field__label">Passt zu</span>
          <Segmented label="Passt zu" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
        </div>
        <div>
          <p className="field__label">Enthält · {fmtKcal(totalKcal(entries))}</p>
          <ul className="tpl-items">
            {entries.map((e) => (
              <li key={e.id} className="tpl-items__row">
                <span className="tpl-items__label">{e.label}</span>
                <span className="muted num">{fmtInt(e.nutrients.kcal)} kcal</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="muted small">Später unter „Vorlagen“ beim Hinzufügen mit einem Tipp eintragen.</p>
      </div>
    </BottomSheet>
  );
}
