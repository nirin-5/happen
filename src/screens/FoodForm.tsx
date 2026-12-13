// Eigenes Lebensmittel anlegen / bearbeiten (E4): Nährwerte pro 100 g und Portionsgrößen.
import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { Page } from '../components/Page';
import { Banner, Button, Card, Segmented } from '../components/ui';
import { NumberField, TextField } from '../components/fields';
import { Barcode, Plus, Trash } from '../components/icons';
import { deleteFood, saveFood, useFood } from '../db/foods';
import type { Food, Serving } from '../db/types';
import { useUi } from '../app/UiContext';
import { kcalFromMacros } from '../lib/calc/nutrients';
import { fmtInt } from '../lib/format';

interface Draft {
  name: string;
  brand: string;
  ean: string;
  liquid: boolean;
  kcal: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  sugar: number | null;
  satFat: number | null;
  salt: number | null;
  servings: { label: string; grams: number | null }[];
}

function fromFood(f: Food | null, name = '', ean = ''): Draft {
  return {
    name: f?.name ?? name,
    brand: f?.brand ?? '',
    ean: f?.ean ?? ean,
    liquid: f?.liquid ?? false,
    kcal: f?.per100g.kcal ?? null,
    protein: f?.per100g.protein ?? null,
    fat: f?.per100g.fat ?? null,
    carbs: f?.per100g.carbs ?? null,
    fiber: f?.per100g.fiber ?? null,
    sugar: f?.per100g.sugar ?? null,
    satFat: f?.per100g.satFat ?? null,
    salt: f?.per100g.salt ?? null,
    servings: (f?.servings ?? []).map((s) => ({ label: s.label, grams: s.grams })),
  };
}

export function FoodForm({ id, prefillName, prefillEan }: { id?: string; prefillName?: string; prefillEan?: string }) {
  const [, navigate] = useLocation();
  const { toast, setPendingFoodId } = useUi();
  const existing = useFood(id);
  const [d, setD] = useState<Draft>(() => fromFood(null, prefillName ?? '', prefillEan ?? ''));
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (id && existing && !loaded) {
      setD(fromFood(existing));
      setLoaded(true);
    }
  }, [id, existing, loaded]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const u = d.liquid ? 'ml' : 'g';
  const valid =
    d.name.trim().length > 0 &&
    d.kcal != null &&
    d.kcal >= 0 &&
    d.kcal <= 950 &&
    d.protein != null &&
    d.fat != null &&
    d.carbs != null &&
    d.protein + d.fat + d.carbs <= 105 &&
    d.servings.every((s) => s.label.trim() && s.grams != null && s.grams > 0);

  const macroKcal = d.protein != null && d.fat != null && d.carbs != null ? kcalFromMacros(d.protein, d.fat, d.carbs) : null;
  const mismatch = d.kcal != null && macroKcal != null && d.kcal > 0 && Math.abs(macroKcal - d.kcal) > Math.max(40, d.kcal * 0.2);

  const save = async () => {
    if (!valid) return;
    const food = await saveFood({
      id: existing?.id,
      source: existing?.source ?? 'custom',
      name: d.name.trim(),
      brand: d.brand.trim() || undefined,
      ean: d.ean.trim() || undefined,
      liquid: d.liquid,
      per100g: {
        kcal: d.kcal!,
        protein: d.protein!,
        fat: d.fat!,
        carbs: d.carbs!,
        fiber: d.fiber ?? undefined,
        sugar: d.sugar ?? undefined,
        satFat: d.satFat ?? undefined,
        salt: d.salt ?? undefined,
        micros: existing?.per100g.micros,
      },
      servings: d.servings.map((s) => ({ label: s.label.trim(), grams: s.grams! }) as Serving),
      hasMicros: existing?.hasMicros ?? false,
    });
    toast(id ? 'Lebensmittel gespeichert' : `„${food.name}“ angelegt`);
    if (!id) setPendingFoodId(food.id);
    history.back();
  };

  const remove = async () => {
    if (!existing) return;
    if (!window.confirm(`„${existing.name}“ löschen? Einträge im Tagebuch bleiben erhalten.`)) return;
    await deleteFood(existing.id);
    toast('Lebensmittel gelöscht');
    navigate('/mehr/lebensmittel', { replace: true });
  };

  if (id && existing === null) {
    return (
      <Page title="Lebensmittel" back noTabbar>
        <p className="muted">Dieses Lebensmittel gibt es nicht mehr.</p>
      </Page>
    );
  }

  return (
    <Page title={id ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'} back noTabbar>
      <div className="stack">
        {!id && prefillEan && (
          <Banner tone="info" icon={Barcode}>
            Trag Name und Nährwerte von der Packung ein. Beim nächsten Scan von <span className="num">{prefillEan}</span> ist das Produkt sofort da.
          </Banner>
        )}
        <Card className="stack">
          <TextField label="Name" value={d.name} onChange={(v) => set('name', v)} placeholder="z. B. Skyr Natur" autoFocus={!id && !prefillName} />
          <TextField label="Marke (optional)" value={d.brand} onChange={(v) => set('brand', v)} />
          <div className="field">
            <span className="field__label">Art</span>
            <Segmented
              label="Art"
              value={d.liquid ? 'liquid' : 'solid'}
              onChange={(v) => set('liquid', v === 'liquid')}
              options={[
                { value: 'solid', label: 'Fest (g)' },
                { value: 'liquid', label: 'Getränk (ml)' },
              ]}
            />
          </div>
        </Card>

        <h2 className="section-title">Nährwerte pro 100 {u}</h2>
        <Card className="stack">
          <div className="form-grid">
            <NumberField label="Energie" unit="kcal" digits={0} value={d.kcal} onChange={(v) => set('kcal', v)} min={0} max={950} className="field--wide" />
            <NumberField label="Protein" unit="g" value={d.protein} onChange={(v) => set('protein', v)} min={0} max={100} />
            <NumberField label="Fett" unit="g" value={d.fat} onChange={(v) => set('fat', v)} min={0} max={100} />
            <NumberField label="Kohlenhydrate" unit="g" value={d.carbs} onChange={(v) => set('carbs', v)} min={0} max={100} />
            <NumberField label="davon Zucker" unit="g" value={d.sugar} onChange={(v) => set('sugar', v)} min={0} max={100} />
            <NumberField label="Ballaststoffe" unit="g" value={d.fiber} onChange={(v) => set('fiber', v)} min={0} max={100} />
            <NumberField label="ges. Fettsäuren" unit="g" value={d.satFat} onChange={(v) => set('satFat', v)} min={0} max={100} />
            <NumberField label="Salz" unit="g" digits={2} value={d.salt} onChange={(v) => set('salt', v)} min={0} max={100} />
          </div>
          {mismatch && (
            <p className="field__hint">
              Hinweis: Aus den Makros ergeben sich etwa {fmtInt(macroKcal!)} kcal. Prüf die Angaben auf der Packung.
            </p>
          )}
        </Card>

        <h2 className="section-title">Portionen</h2>
        <Card className="stack">
          {d.servings.length === 0 && <p className="muted secondary">z. B. „Becher“ mit 150 {u} oder „Scheibe“ mit 30 {u}.</p>}
          {d.servings.map((s, i) => (
            <div key={i} className="serving-row">
              <div className="field">
                <label className="field__label" htmlFor={`sv-${i}`}>
                  Bezeichnung
                </label>
                <input
                  id={`sv-${i}`}
                  className="input"
                  value={s.label}
                  maxLength={30}
                  placeholder="Stück"
                  onChange={(e) => set('servings', d.servings.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                />
              </div>
              <NumberField
                label="Menge"
                unit={u}
                value={s.grams}
                onChange={(v) => set('servings', d.servings.map((x, j) => (j === i ? { ...x, grams: v } : x)))}
              />
              <button
                type="button"
                className="icon-btn serving-row__remove"
                aria-label={`Portion ${s.label || i + 1} entfernen`}
                onClick={() => set('servings', d.servings.filter((_, j) => j !== i))}
              >
                <Trash size={20} />
              </button>
            </div>
          ))}
          <Button variant="secondary" icon={Plus} onClick={() => set('servings', [...d.servings, { label: '', grams: null }])}>
            Portion hinzufügen
          </Button>
        </Card>

        {d.ean && (
          <Card>
            <TextField label="Barcode (EAN)" value={d.ean} onChange={(v) => set('ean', v.replace(/\D/g, ''))} />
          </Card>
        )}

        <Button block onClick={save} disabled={!valid}>
          {id ? 'Speichern' : 'Anlegen'}
        </Button>
        {id && existing && (
          <Button block variant="danger" icon={Trash} onClick={remove}>
            Lebensmittel löschen
          </Button>
        )}
      </div>
    </Page>
  );
}
