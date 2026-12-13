// Mikro-Auswahl (4.8): welche Vitamine und Mineralstoffe „Fortschritt“ zeigt, mit DGE-Referenz für dein Profil.
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Card, ListGroup, Segmented } from '../../components/ui';
import { SwitchRow } from '../../components/fields';
import { DEFAULT_SETTINGS, setSetting, useSettings, type Settings } from '../../db/settings';
import { useProfile } from '../../db/profile';
import type { MicroKey } from '../../db/types';
import { dgeNote, dgeReference, dgeType } from '../../data/dge';
import { MICRO_KEYS, MICRO_META } from '../../data/micros';
import { ageOn, todayISO } from '../../lib/date';
import { fmtMicro } from '../progress/MicroSection';

const PHYTATE: { value: Settings['zincPhytate']; label: string }[] = [
  { value: 'low', label: 'niedrig' },
  { value: 'medium', label: 'mittel' },
  { value: 'high', label: 'hoch' },
];

export function MicroSettings() {
  const settings = useSettings();
  const profile = useProfile();
  // lokal sofort umschalten, gespeichert wird im Hintergrund
  const [selection, setSelection] = useState<MicroKey[]>(settings.microSelection);
  useEffect(() => setSelection(settings.microSelection), [settings.microSelection]);
  const selected = new Set(selection);
  const age = profile ? ageOn(profile.birthDate, todayISO()) : 30;
  const sex = profile?.sex ?? 'female';

  const toggle = (k: MicroKey, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(k);
    else next.delete(k);
    const list = MICRO_KEYS.filter((x) => next.has(x));
    setSelection(list);
    setSetting('microSelection', list);
  };

  const isDefault =
    selection.length === DEFAULT_SETTINGS.microSelection.length &&
    DEFAULT_SETTINGS.microSelection.every((k) => selected.has(k));

  const row = (k: MicroKey) => {
    const m = MICRO_META[k];
    const ref = dgeReference(k, sex, age, settings.zincPhytate);
    const note = dgeNote(k);
    return (
      <SwitchRow
        key={k}
        label={m.label}
        sub={`${fmtMicro(ref)} ${m.unit} pro Tag · ${dgeType(k)}${note ? ` · ${note}` : ''}`}
        checked={selected.has(k)}
        onChange={(on) => toggle(k, on)}
      />
    );
  };

  return (
    <Page title="Mikronährstoffe" back="/mehr">
      <p className="muted secondary page-intro">
        Ausgewählte Nährstoffe erscheinen unter „Fortschritt“ als Wochenschnitt in % der Referenz. Referenzwerte der DGE für
        {sex === 'male' ? ' Männer' : ' Frauen'} mit {age} Jahren.
      </p>
      <ListGroup title="Vitamine">{MICRO_KEYS.filter((k) => MICRO_META[k].group === 'vitamin').map(row)}</ListGroup>
      <ListGroup
        title="Mineralstoffe"
        footer="„Empfehlung“ deckt den Bedarf fast aller Menschen; ein „Schätzwert“ gilt, wo die Datenlage für eine Empfehlung nicht reicht."
      >
        {MICRO_KEYS.filter((k) => MICRO_META[k].group === 'mineral').map(row)}
      </ListGroup>

      <h2 className="section-title">Zink: Phytatzufuhr</h2>
      <Card className="stack">
        <Segmented label="Phytatzufuhr" value={settings.zincPhytate} onChange={(v) => setSetting('zincPhytate', v)} options={PHYTATE} />
        <p className="muted small">
          Phytat aus Vollkorn und Hülsenfrüchten hemmt die Aufnahme von Zink; die DGE empfiehlt deshalb je nach Ernährung
          unterschiedlich viel. Viel Vollkorn und Hülsenfrüchte → „hoch“, eher Weißmehl und Fleisch → „niedrig“.
        </p>
      </Card>

      <div className="stack page-end">
        <Button variant="secondary" disabled={isDefault} onClick={() => {
            setSelection(DEFAULT_SETTINGS.microSelection);
            setSetting('microSelection', DEFAULT_SETTINGS.microSelection);
          }}>
          Standardauswahl
        </Button>
        <p className="muted small center">
          <Link href="/mehr/quellen" className="link">
            Quellen
          </Link>
        </p>
      </div>
    </Page>
  );
}
