// Phase 0: Design-Vorschau der Grundkomponenten mit Beispielwerten aus dem Konzept.
import { useState } from 'react';
import { Page } from '../components/Page';
import { CalorieRing } from '../components/CalorieRing';
import { MacroBars } from '../components/MacroBars';
import { Card, Chip, IconCircle } from '../components/ui';
import { MEALS } from '../lib/meals';
import { Plus } from '../components/icons';
import { fmtDate, todayISO } from '../lib/date';

export function TodayPreview() {
  const [eaten, setEaten] = useState(1495);
  return (
    <Page title="Heute" titleExtra={<span className="muted secondary">{fmtDate(todayISO())}</span>}>
      <div className="stack">
        <Card>
          <CalorieRing goal={2735} eaten={eaten} sportCredit={365} />
        </Card>
        <Card>
          <MacroBars
            items={[
              { key: 'protein', value: 98, goal: 150 },
              { key: 'fat', value: 95, goal: 91 },
              { key: 'carbs', value: 160, goal: 300 },
              { key: 'fiber', value: 31, goal: 30 },
            ]}
          />
        </Card>
        <div className="chip-row">
          <Chip onClick={() => setEaten((e) => e + 420)}>+420 kcal (Vorschau)</Chip>
          <Chip onClick={() => setEaten(1495)}>Zurücksetzen</Chip>
        </div>
        {MEALS.map((m) => (
          <Card key={m.id} className="meal-preview">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <IconCircle icon={m.icon} circleVar={m.circleVar} iconVar={m.iconVar} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{m.label}</div>
                <div className="muted secondary">{m.emptyText}</div>
              </div>
              <button type="button" className="icon-btn icon-btn--accent" aria-label={`${m.label} hinzufügen`}>
                <Plus size={24} weight="bold" />
              </button>
            </div>
          </Card>
        ))}
      </div>
    </Page>
  );
}
