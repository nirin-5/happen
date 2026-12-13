// Makroziele (B5, 4.7): Protein g/kg (aktuelles oder Zielgewicht), Fett % der kcal, Ballaststoffe g, Kohlenhydrate = Rest.
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { Banner, Button, Card, Segmented } from '../../components/ui';
import { RangeField } from '../../components/fields';
import { SegmentedBar } from '../../components/charts/SegmentedBar';
import { Warning } from '../../components/icons';
import { DEFAULT_SETTINGS, setSettings, useSettings, type Settings } from '../../db/settings';
import { useDayContext } from '../../db/plan';
import { macroGoals } from '../../lib/calc/nutrients';
import { roundShares } from '../../lib/calc/progress';
import { todayISO } from '../../lib/date';
import { fmtDec1, fmtInt } from '../../lib/format';

type MacroKeys = 'proteinPerKg' | 'proteinBasis' | 'fatPct' | 'fiberG';
type Draft = Pick<Settings, MacroKeys>;

const pick = (s: Settings): Draft => ({ proteinPerKg: s.proteinPerKg, proteinBasis: s.proteinBasis, fatPct: s.fatPct, fiberG: s.fiberG });

export function MacroSettings() {
  const settings = useSettings();
  const ctx = useDayContext(todayISO());
  // Werte, die gerade verschoben werden oder noch gespeichert werden; sonst gilt der gespeicherte Wert.
  const [pending, setPending] = useState<Partial<Draft>>({});
  const d: Draft = { ...pick(settings), ...pending };
  useEffect(() => {
    setPending((p) => {
      const keys = (Object.keys(p) as MacroKeys[]).filter((k) => p[k] !== settings[k]);
      return keys.length === Object.keys(p).length ? p : Object.fromEntries(keys.map((k) => [k, p[k]]));
    });
  }, [settings]);

  const preview = (patch: Partial<Draft>) => setPending((p) => ({ ...p, ...patch }));
  const save = (patch: Partial<Draft>) => {
    preview(patch);
    setSettings(patch);
  };

  if (!ctx) return <Page title="Makros" back="/mehr">{null}</Page>;

  const target = ctx.plan.target;
  const basisKg = d.proteinBasis === 'goal' ? ctx.profile.goalWeightKg : ctx.weightKg;
  const g = macroGoals({ targetKcal: target, weightKg: basisKg, proteinPerKg: d.proteinPerKg, fatPct: d.fatPct, fiberG: d.fiberG });
  const k = { protein: g.protein * 4, fat: g.fat * 9, carbs: g.carbs * 4 };
  const total = k.protein + k.fat + k.carbs || 1;
  const [pp, fp, cp] = roundShares([k.protein / total, k.fat / total, k.carbs / total]);
  const lowCarbs = k.carbs / target < 0.25;
  const isDefault = (Object.keys(d) as MacroKeys[]).every((key) => d[key] === DEFAULT_SETTINGS[key]);

  return (
    <Page title="Makros" back="/mehr">
      <div className="stack">
        <Card className="stack">
          <p className="secondary num">
            Ziele für heute bei <strong>{fmtInt(target)} kcal</strong>:
          </p>
          <SegmentedBar
            ariaLabel="Aufteilung des Tagesziels"
            segments={[
              { key: 'protein', label: 'Protein', share: k.protein / total, pct: pp, color: '--macro-protein', detail: `${fmtInt(g.protein)} g · ${pp} %` },
              { key: 'fat', label: 'Fett', share: k.fat / total, pct: fp, color: '--macro-fat', detail: `${fmtInt(g.fat)} g · ${fp} %` },
              { key: 'carbs', label: 'Kohlenhydrate', share: k.carbs / total, pct: cp, color: '--macro-carbs', detail: `${fmtInt(g.carbs)} g · ${cp} %` },
            ]}
          />
          <div className="goal-row">
            <span>Ballaststoffe</span>
            <strong className="num">{fmtInt(g.fiber)} g</strong>
          </div>
        </Card>

        <h2 className="section-title">Protein</h2>
        <Card className="stack">
          <RangeField
            label="Pro Kilogramm Körpergewicht"
            value={d.proteinPerKg}
            min={1.4}
            max={2.0}
            step={0.1}
            format={(v) => `${fmtDec1(v)} g/kg`}
            onChange={(v) => preview({ proteinPerKg: v })}
            onCommit={(v) => save({ proteinPerKg: Math.round(v * 10) / 10 })}
          />
          <div className="field">
            <span className="field__label">Bezogen auf</span>
            <Segmented
              label="Protein bezogen auf"
              value={d.proteinBasis}
              onChange={(v) => save({ proteinBasis: v })}
              options={[
                { value: 'current', label: `Aktuell (${fmtDec1(ctx.weightKg)} kg)` },
                { value: 'goal', label: `Ziel (${fmtDec1(ctx.profile.goalWeightKg)} kg)` },
              ]}
            />
          </div>
          <div className="goal-row">
            <span className="num">
              {fmtDec1(d.proteinPerKg)} g × {fmtDec1(basisKg)} kg
            </span>
            <strong className="num">{fmtInt(g.protein)} g pro Tag</strong>
          </div>
          <p className="muted small">
            Standard 1,8 g/kg; beim Abnehmen mit Krafttraining sind 1,4–2,0 g/kg üblich. Bei deutlichem Übergewicht kann das
            Zielgewicht die bessere Bezugsgröße sein (eigene Annahme, keine Leitlinie).
          </p>
        </Card>

        <h2 className="section-title">Fett</h2>
        <Card className="stack">
          <RangeField
            label="Anteil an den Kalorien"
            value={d.fatPct}
            min={20}
            max={40}
            step={1}
            format={(v) => `${fmtInt(v)} %`}
            onChange={(v) => preview({ fatPct: v })}
            onCommit={(v) => save({ fatPct: Math.round(v) })}
          />
          <div className="goal-row">
            <span>Standard 30 %</span>
            <strong className="num">{fmtInt(g.fat)} g pro Tag</strong>
          </div>
        </Card>

        <h2 className="section-title">Kohlenhydrate</h2>
        <Card className="stack">
          <div className="goal-row">
            <span>Der Rest des Tagesziels</span>
            <strong className="num">{fmtInt(g.carbs)} g pro Tag</strong>
          </div>
          {lowCarbs && (
            <Banner tone="warning" icon={Warning}>
              Für Kohlenhydrate bleibt wenig übrig ({cp} % der kcal). Weniger Protein oder Fett lässt mehr Spielraum.
            </Banner>
          )}
        </Card>

        <h2 className="section-title">Ballaststoffe</h2>
        <Card className="stack">
          <RangeField
            label="Pro Tag"
            value={d.fiberG}
            min={20}
            max={50}
            step={1}
            format={(v) => `${fmtInt(v)} g`}
            onChange={(v) => preview({ fiberG: v })}
            onCommit={(v) => save({ fiberG: Math.round(v) })}
          />
          <p className="muted small">DGE-Richtwert für Erwachsene: mindestens 30 g pro Tag.</p>
        </Card>

        <Button
          variant="secondary"
          disabled={isDefault}
          onClick={() =>
            save({
              proteinPerKg: DEFAULT_SETTINGS.proteinPerKg,
              proteinBasis: DEFAULT_SETTINGS.proteinBasis,
              fatPct: DEFAULT_SETTINGS.fatPct,
              fiberG: DEFAULT_SETTINGS.fiberG,
            })
          }
        >
          Standardwerte
        </Button>
        <p className="muted small center">
          Grundlagen:{' '}
          <Link href="/mehr/quellen" className="link">
            Quellen
          </Link>
        </p>
      </div>
    </Page>
  );
}
