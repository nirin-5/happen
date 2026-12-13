// Profil und Ziele (B1–B4): Eingaben mit Live-Berechnung und Sicherheitsregeln (4.3).
import { useMemo, useState } from 'react';
import { Banner, Button, Card, Chip, Segmented } from '../components/ui';
import { DateField, NumberField } from '../components/fields';
import { Info, Warning } from '../components/icons';
import { saveProfile, setWeight } from '../db/profile';
import { useSettings } from '../db/settings';
import type { Profile } from '../db/types';
import { todayISO } from '../lib/date';
import { fmtDec1, fmtDec2, fmtInt } from '../lib/format';
import { DEFAULT_RATE, deficitFromRate, MIN_DAILY_TARGET, PAL_LEVELS, type PalLevel } from '../lib/calc/energy';
import { computeDayPlan } from '../lib/calc/plan';

interface Draft {
  sex: 'male' | 'female';
  birthDate: string;
  heightCm: number | null;
  weightKg: number | null;
  goalWeightKg: number | null;
  palLevel: PalLevel;
  ratePerWeekKg: number;
  bmrFormula: 'mifflin' | 'cunningham';
  bodyFatPct: number | null;
}

function toDraft(p: Profile | null, currentWeight?: number): Draft {
  return {
    sex: p?.sex ?? 'male',
    birthDate: p?.birthDate ?? '',
    heightCm: p?.heightCm ?? null,
    weightKg: currentWeight ?? p?.weightKg ?? null,
    goalWeightKg: p?.goalWeightKg ?? null,
    palLevel: p?.palLevel ?? 2,
    ratePerWeekKg: p?.ratePerWeekKg ?? DEFAULT_RATE,
    bmrFormula: p?.bmrFormula ?? 'mifflin',
    bodyFatPct: p?.bodyFatPct ?? null,
  };
}

export function ProfileForm({
  profile,
  currentWeight,
  submitLabel,
  onSaved,
  advanced,
}: {
  profile: Profile | null;
  currentWeight?: number;
  submitLabel: string;
  onSaved: () => void;
  advanced?: boolean;
}) {
  const settings = useSettings();
  const [d, setD] = useState<Draft>(() => toDraft(profile, currentWeight));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));
  const today = todayISO();

  const valid =
    !!d.birthDate &&
    d.birthDate < today &&
    d.heightCm != null &&
    d.heightCm >= 120 &&
    d.heightCm <= 230 &&
    d.weightKg != null &&
    d.weightKg >= 35 &&
    d.weightKg <= 350 &&
    d.goalWeightKg != null &&
    d.goalWeightKg >= 35 &&
    d.goalWeightKg <= 350;

  const plan = useMemo(() => {
    if (!valid) return null;
    return computeDayPlan({
      profile: {
        sex: d.sex,
        birthDate: d.birthDate,
        heightCm: d.heightCm!,
        goalWeightKg: d.goalWeightKg!,
        palLevel: d.palLevel,
        ratePerWeekKg: d.ratePerWeekKg,
        bmrFormula: d.bmrFormula,
        bodyFatPct: d.bodyFatPct ?? undefined,
      },
      settings: { ...settings, acceptedTdee: null },
      weightKg: d.weightKg!,
      date: today,
    });
  }, [d, valid, settings, today]);

  const deficit = deficitFromRate(d.ratePerWeekKg);
  const isDefault = Math.abs(d.ratePerWeekKg - DEFAULT_RATE) < 1e-6;
  const maintain = d.ratePerWeekKg === 0;

  const submit = async () => {
    if (!valid) return;
    setSaving(true);
    await saveProfile({
      sex: d.sex,
      birthDate: d.birthDate,
      heightCm: d.heightCm!,
      weightKg: profile?.weightKg ?? d.weightKg!,
      goalWeightKg: d.goalWeightKg!,
      palLevel: d.palLevel,
      ratePerWeekKg: d.ratePerWeekKg,
      bmrFormula: d.bmrFormula,
      bodyFatPct: d.bodyFatPct ?? undefined,
      dietStart: profile?.dietStart ?? today,
      plannedSportKcalPerDay: profile?.plannedSportKcalPerDay,
    });
    if (currentWeight == null || Math.abs((currentWeight ?? 0) - d.weightKg!) > 0.001) await setWeight(today, d.weightKg!);
    setSaving(false);
    onSaved();
  };

  return (
    <div className="stack">
      <Card className="stack">
        <div className="field">
          <span className="field__label" id="sex-label">
            Geschlecht (für die Formel)
          </span>
          <Segmented
            label="Geschlecht"
            value={d.sex}
            onChange={(v) => set('sex', v)}
            options={[
              { value: 'female', label: 'Frau' },
              { value: 'male', label: 'Mann' },
            ]}
          />
        </div>
        <DateField label="Geburtsdatum" value={d.birthDate} max={today} min="1920-01-01" onChange={(v) => set('birthDate', v)} />
        <div className="form-grid">
          <NumberField label="Größe" unit="cm" digits={0} value={d.heightCm} onChange={(v) => set('heightCm', v)} min={120} max={230} />
          <NumberField label="Gewicht" unit="kg" value={d.weightKg} onChange={(v) => set('weightKg', v)} min={35} max={350} />
          <NumberField
            label="Zielgewicht"
            unit="kg"
            value={d.goalWeightKg}
            onChange={(v) => set('goalWeightKg', v)}
            min={35}
            max={350}
            className="field--wide"
          />
        </div>
      </Card>

      <section className="stack" aria-labelledby="pal-title">
        <div>
          <h2 className="section-title" id="pal-title">
            Alltag und Beruf
          </h2>
          <p className="muted secondary">Wähle die Stufe für Beruf und Alltag, Sport trägst du separat ein.</p>
        </div>
        <div className="choice-list" role="radiogroup" aria-labelledby="pal-title">
          {PAL_LEVELS.map((p) => (
            <button
              key={p.level}
              type="button"
              role="radio"
              aria-checked={d.palLevel === p.level}
              className={`choice ${d.palLevel === p.level ? 'choice--active' : ''}`}
              onClick={() => set('palLevel', p.level)}
            >
              <span className="choice__main">
                <span className="choice__title">{p.label}</span>
                <span className="choice__sub">{p.description}</span>
              </span>
              <span className="choice__value num">PAL {fmtDec1(p.pal)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="stack" aria-labelledby="rate-title">
        <h2 className="section-title" id="rate-title">
          Wunschtempo
        </h2>
        <Card className="stack">
          <div className="rate-display">
            <span className="rate-display__main num">
              {maintain ? 'Gewicht halten' : `${fmtDec2(Math.round(d.ratePerWeekKg * 100) / 100)} kg pro Woche`}
            </span>
            <span className="muted secondary num">{maintain ? 'kein Defizit' : `≈ ${fmtInt(deficit)} kcal/Tag Defizit`}</span>
          </div>
          <input
            className="range"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={d.ratePerWeekKg}
            aria-label="Wunschtempo in Kilogramm pro Woche"
            aria-valuetext={maintain ? 'Gewicht halten' : `${fmtDec2(d.ratePerWeekKg)} Kilogramm pro Woche`}
            onChange={(e) => set('ratePerWeekKg', Number(e.target.value))}
          />
          <div className="chip-row chip-row--wrap">
            <Chip selected={isDefault} onClick={() => set('ratePerWeekKg', DEFAULT_RATE)}>
              Empfohlen: 500 kcal/Tag
            </Chip>
            <Chip selected={maintain} onClick={() => set('ratePerWeekKg', 0)}>
              Halten
            </Chip>
          </div>
          <p className="muted small">
            Orientierung an der S3-Leitlinie Adipositas: 500–600 kcal Defizit pro Tag.
          </p>
        </Card>
        {plan?.rateTooFast && (
          <Banner tone="warning" icon={Warning}>
            Mehr als 1 % deines Körpergewichts pro Woche ist sehr schnell. Ein langsameres Tempo ist leichter durchzuhalten.
          </Banner>
        )}
      </section>

      {advanced && (
        <section className="stack" aria-labelledby="bmr-title">
          <h2 className="section-title" id="bmr-title">
            Grundumsatz-Formel
          </h2>
          <Card className="stack">
            <Segmented
              label="Formel"
              value={d.bmrFormula}
              onChange={(v) => set('bmrFormula', v)}
              options={[
                { value: 'mifflin', label: 'Mifflin-St Jeor' },
                { value: 'cunningham', label: 'Cunningham' },
              ]}
            />
            {d.bmrFormula === 'cunningham' && (
              <NumberField
                label="Körperfett"
                unit="%"
                value={d.bodyFatPct}
                onChange={(v) => set('bodyFatPct', v)}
                min={3}
                max={60}
                hint="Nur sinnvoll mit verlässlich gemessenem Körperfett (z. B. DEXA)."
              />
            )}
          </Card>
        </section>
      )}

      {plan && (
        <Card className="stack" aria-live="polite">
          <h2 className="section-title">Dein Bedarf</h2>
          <dl className="kv">
            <div>
              <dt>Grundumsatz</dt>
              <dd className="num">
                {fmtInt(plan.bmr)} kcal
                <span className="muted small"> ({fmtInt(plan.bmrLow)}–{fmtInt(plan.bmrHigh)})</span>
              </dd>
            </div>
            <div>
              <dt>Grundbedarf ohne Sport</dt>
              <dd className="num">{fmtInt(plan.baseNeed)} kcal</dd>
            </div>
            <div>
              <dt>Defizit</dt>
              <dd className="num">−{fmtInt(plan.deficit)} kcal</dd>
            </div>
            <div className="kv__total">
              <dt>Tagesziel</dt>
              <dd className="num">{fmtInt(plan.target)} kcal</dd>
            </div>
          </dl>
          <p className="muted small">
            Der Grundumsatz ist eine Schätzung (bei den meisten Menschen ±10 %). Mit Sport bekommst du an Trainingstagen mehr.
          </p>
          {plan.floored && (
            <Banner tone="info" icon={Info}>
              Rechnerisch läge dein Ziel bei {fmtInt(plan.rawTarget)} kcal. Unter {fmtInt(MIN_DAILY_TARGET)} kcal nur unter
              ärztlicher Begleitung, deshalb bleibt dein Ziel bei {fmtInt(MIN_DAILY_TARGET)} kcal.
            </Banner>
          )}
        </Card>
      )}

      <Button block onClick={submit} disabled={!valid || saving}>
        {submitLabel}
      </Button>
      {!valid && <p className="muted small center">Bitte Geburtsdatum, Größe, Gewicht und Zielgewicht eingeben.</p>}
    </div>
  );
}
