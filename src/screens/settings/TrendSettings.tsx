// Gewichtstrend: Glättungsfaktor α (4.5), Standard 0,1.
import { Page } from '../../components/Page';
import { Card, Segmented } from '../../components/ui';
import { setSetting, useSettings } from '../../db/settings';

const OPTIONS = [
  { value: '0.05', label: 'Ruhig (0,05)' },
  { value: '0.1', label: 'Standard (0,1)' },
  { value: '0.2', label: 'Schnell (0,2)' },
];

export function TrendSettings() {
  const settings = useSettings();
  const value = OPTIONS.find((o) => Number(o.value) === settings.trendAlpha)?.value ?? '0.1';
  return (
    <Page title="Gewichtstrend" back="/mehr">
      <Card className="stack">
        <Segmented label="Glättung" value={value} onChange={(v) => setSetting('trendAlpha', Number(v))} options={OPTIONS} />
        <p className="secondary">
          Das Gewicht schwankt täglich um bis zu 1–2 kg (Wasser, Salz, Darminhalt). Der Trend glättet das: Jeder neue Wert
          verschiebt ihn nur um einen Bruchteil (α) in seine Richtung.
        </p>
        <p className="muted small">
          Ruhig reagiert langsamer, schwankt aber weniger; schnell zeigt Veränderungen früher, ist aber unruhiger. Der Wert 0,1
          ist üblich, aber nicht wissenschaftlich festgelegt.
        </p>
      </Card>
    </Page>
  );
}
