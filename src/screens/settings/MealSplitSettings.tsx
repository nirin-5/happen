// Mahlzeiten-Verteilung: Anteil des Tagesziels je Mahlzeit (Summe 100 %), Grundlage für „noch X kcal“ je Mahlzeit.
import { useEffect, useState } from 'react';
import { Page } from '../../components/Page';
import { Button, Card, Chip, IconCircle } from '../../components/ui';
import { NumberField } from '../../components/fields';
import { DEFAULT_SETTINGS, setSetting, useSettings } from '../../db/settings';
import { useDayContext } from '../../db/plan';
import { useUi } from '../../app/UiContext';
import { todayISO } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { MEALS, type MealId } from '../../lib/meals';

type Split = Record<MealId, number | null>;

export function MealSplitSettings() {
  const settings = useSettings();
  const ctx = useDayContext(todayISO());
  const { toast } = useUi();
  const [split, setSplit] = useState<Split>(settings.mealSplit);
  useEffect(() => setSplit(settings.mealSplit), [settings.mealSplit]);

  const sum = MEALS.reduce((s, m) => s + (split[m.id] ?? 0), 0);
  const complete = MEALS.every((m) => split[m.id] != null && split[m.id]! >= 0 && split[m.id]! <= 100);
  const valid = complete && Math.round(sum) === 100;
  const changed = MEALS.some((m) => split[m.id] !== settings.mealSplit[m.id]);
  const isDefault = MEALS.every((m) => settings.mealSplit[m.id] === DEFAULT_SETTINGS.mealSplit[m.id]);
  const target = ctx?.plan.target;

  const save = async () => {
    if (!valid) return;
    await setSetting('mealSplit', split as Record<MealId, number>);
    toast('Verteilung gespeichert');
  };

  return (
    <Page title="Mahlzeiten-Verteilung" back="/mehr">
      <div className="stack">
        <p className="muted secondary">
          Wie viel vom Tagesziel auf jede Mahlzeit entfällt. Daraus ergibt sich auf „Heute“ das „noch … kcal“ je Mahlzeit.
        </p>
        <Card className="stack">
          {MEALS.map((m) => {
            const v = split[m.id];
            return (
              <div key={m.id} className="split-row">
                <IconCircle icon={m.icon} circleVar={m.circleVar} iconVar={m.iconVar} size={36} />
                <span className="split-row__label">
                  <span className="split-row__name">{m.label}</span>
                  <span className="split-row__kcal num">{target != null && v != null ? `${fmtInt((target * v) / 100)} kcal` : '–'}</span>
                </span>
                <NumberField
                  ariaLabel={`Anteil ${m.label} in Prozent`}
                  value={v}
                  onChange={(n) => setSplit((p) => ({ ...p, [m.id]: n == null ? null : Math.round(n) }))}
                  unit="%"
                  integer
                  digits={0}
                  min={0}
                  max={100}
                />
              </div>
            );
          })}
          <div className="split-sum num" aria-live="polite">
            <span>Summe</span>
            <span>{fmtInt(sum)} %</span>
          </div>
          {complete && !valid && <p className="field__error">Zusammen müssen es 100 % sein – noch {sum < 100 ? `${fmtInt(100 - sum)} % verteilen` : `${fmtInt(sum - 100)} % zu viel`}.</p>}
        </Card>
        <div className="chip-row chip-row--wrap">
          <Chip selected={isDefault && !changed} onClick={() => setSplit(DEFAULT_SETTINGS.mealSplit)}>
            Standard: 25 · 35 · 30 · 10
          </Chip>
        </div>
        <Button block onClick={save} disabled={!valid || !changed}>
          Speichern
        </Button>
      </div>
    </Page>
  );
}
