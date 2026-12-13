// Lernender Verbrauch (4.6): aktueller Wert, Stand der Schätzung, Verlauf und Einstellungen.
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Card, Chip, ListGroup } from '../../components/ui';
import { RangeField, SwitchRow } from '../../components/fields';
import { Check, Fire, Minus } from '../../components/icons';
import { resetTdee, restoreTdee, useCheckIn, type CheckIn } from '../../db/adaptive';
import { DEFAULT_SETTINGS, setSettings, useSettings } from '../../db/settings';
import { useProfile } from '../../db/profile';
import { useUi } from '../../app/UiContext';
import { IGNORE_DAYS, MIN_COMPLETE_PER_WEEK } from '../../lib/calc/adaptive';
import { addDays, fmtDate, fmtDateShort, todayISO } from '../../lib/date';
import { fmtDec1, fmtInt } from '../../lib/format';
import { CheckInSheet } from '../checkin/CheckInSheet';

export function AdaptiveSettings() {
  const today = todayISO();
  const c = useCheckIn(today);
  const settings = useSettings();
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(settings.adaptiveEnabled);
  const [damping, setDamping] = useState(settings.adaptiveDamping);
  const [maxChange, setMaxChange] = useState(settings.adaptiveMaxChange);
  useEffect(() => setEnabled(settings.adaptiveEnabled), [settings.adaptiveEnabled]);
  useEffect(() => setDamping(settings.adaptiveDamping), [settings.adaptiveDamping]);
  useEffect(() => setMaxChange(settings.adaptiveMaxChange), [settings.adaptiveMaxChange]);

  const toggle = (on: boolean) => {
    setEnabled(on);
    setSettings({ adaptiveEnabled: on });
  };
  const reset = async () => {
    const before = await resetTdee();
    toast('Startwert aus dem Profil gilt wieder', { label: 'Rückgängig', onClick: () => restoreTdee(before) });
  };
  const isDefault = damping === DEFAULT_SETTINGS.adaptiveDamping && maxChange === DEFAULT_SETTINGS.adaptiveMaxChange;

  return (
    <Page title="Lernender Verbrauch" back="/mehr">
      {c && (
        <div className="stack">
          <CurrentCard c={c} enabled={enabled} />

          <ListGroup footer="Einmal pro Woche schätzt Happen aus deinem Essen und deinem Gewichtstrend, wie viel du tatsächlich verbrauchst. Du bestätigst jede Änderung.">
            <SwitchRow label="Ziel wöchentlich anpassen" checked={enabled} onChange={toggle} />
          </ListGroup>

          {enabled && <StatusCard c={c} onOpen={() => setOpen(true)} />}

          {c.history.length > 0 && (
            <ListGroup title="Verlauf">
              <div className="history-rows">
              {c.history.slice(0, 12).map((r) => (
                <div key={r.id} className="list-row">
                  <span className="list-row__main">
                    <span className="list-row__title">Woche ab {fmtDate(r.weekStart)}</span>
                    <span className="list-row__sub">
                      {r.accepted ? 'übernommen' : 'alter Wert behalten'} · Schätzung {fmtInt(Math.round(r.rawEstimate / 10) * 10)} kcal
                    </span>
                  </span>
                  <span className="list-row__value num">
                    {r.previous === r.tdee ? fmtInt(r.tdee) : `${fmtInt(r.previous)} → ${fmtInt(r.tdee)}`}
                  </span>
                </div>
              ))}
              </div>
            </ListGroup>
          )}

          <Card className="stack">
            <h2 className="section-head__title">Anpassung</h2>
            <RangeField
              label="Dämpfung"
              value={damping}
              min={0.1}
              max={0.5}
              step={0.05}
              format={(v) => `${fmtInt(v * 100)} %`}
              onChange={setDamping}
              onCommit={(v) => setSettings({ adaptiveDamping: Math.round(v * 100) / 100 })}
            />
            <RangeField
              label="Höchstens pro Woche"
              value={maxChange}
              min={50}
              max={300}
              step={25}
              format={(v) => `± ${fmtInt(v)} kcal`}
              onChange={setMaxChange}
              onCommit={(v) => setSettings({ adaptiveMaxChange: v })}
            />
            <div className="chip-row chip-row--wrap">
              <Chip
                selected={isDefault}
                onClick={() => setSettings({ adaptiveDamping: DEFAULT_SETTINGS.adaptiveDamping, adaptiveMaxChange: DEFAULT_SETTINGS.adaptiveMaxChange })}
              >
                Standard: 30 % · ± 150 kcal
              </Chip>
            </div>
            <p className="muted small">
              Die Dämpfung bestimmt, welcher Teil des Unterschieds zwischen bisherigem Wert und neuer Schätzung übernommen
              wird. So springt dein Ziel nicht wegen einer einzelnen Woche hin und her.
            </p>
            {!c.isStart && (
              <Button variant="secondary" onClick={reset}>
                Auf Startwert zurücksetzen
              </Button>
            )}
          </Card>

          <Card className="stack">
            <h2 className="section-head__title">So funktioniert’s</h2>
            <ol className="plain-steps secondary">
              <li>Aus den letzten zwei bis vier Wochen: Ø Zufuhr − Veränderung des Gewichtstrends × 7.700 kcal/kg ÷ Tage.</li>
              <li>
                Es zählen nur vollständig protokollierte Tage (mindestens die Hälfte des Tagesziels). Fehlen in einer Woche mehr
                als 3 Tage, fällt sie weg.
              </li>
              <li>Die erste Woche nach Diätbeginn bleibt außen vor: Da verliert der Körper vor allem Wasser.</li>
              <li>
                Sport: Im lernenden Modus steckt dein übliches Training schon im Verbrauch. Aufs Tagesziel kommt nur der
                Unterschied zu deinem 28-Tage-Schnitt (Anteil wie bei der Sport-Gutschrift).
              </li>
            </ol>
            <p className="muted small">
              Eine Prognoselinie zum Zielgewicht gibt es bewusst nicht: Die 7.700-kcal-Regel überschätzt den Verlust auf lange
              Sicht.{' '}
              <Link href="/mehr/quellen" className="link">
                Quellen
              </Link>
            </p>
          </Card>
        </div>
      )}
      {c && <CheckInSheet checkIn={c} open={open} onClose={() => setOpen(false)} />}
    </Page>
  );
}

function CurrentCard({ c, enabled }: { c: CheckIn; enabled: boolean }) {
  const last = c.history.find((r) => r.accepted);
  return (
    <Card className="stack">
      <div className="stat">
        <span className="stat__value num">{fmtInt(c.previous)} kcal</span>
        <span className="stat__label">Verbrauch pro Tag</span>
      </div>
      <p className="secondary">
        {c.isStart
          ? c.start.sport >= 1
            ? `Startwert: Grundbedarf ${fmtInt(c.start.baseNeed)} kcal + Sport ${fmtInt(c.start.sport)} kcal pro Tag (${
                c.start.plannedSport ? 'geplant' : 'Ø der letzten 28 Tage'
              }).`
            : `Startwert: dein Grundbedarf aus dem Profil${c.start.plannedSport ? '' : ' (kein Sport in den letzten 28 Tagen)'}.`
          : `Gelernt aus deinen Einträgen${last ? `, zuletzt angepasst in der Woche ab ${fmtDate(last.weekStart)}` : ''}.`}
        {!enabled && !c.isStart && ' Die Anpassung ist ausgeschaltet, der Wert gilt weiter.'}
      </p>
      <p className="secondary num">
        Tagesziel ohne Sport: <strong>{fmtInt(c.previousTarget)} kcal</strong> ({fmtInt(c.deficit)} kcal Defizit)
      </p>
      {c.weeksToGoal != null && c.weeksToGoal > 0 && (
        <p className="secondary">
          Bei aktuellem Tempo ({fmtDec1(Math.abs(c.perWeek ?? 0))} kg pro Woche) etwa {fmtInt(c.weeksToGoal)}{' '}
          {c.weeksToGoal === 1 ? 'Woche' : 'Wochen'} bis {fmtDec1(c.goalKg)} kg.
        </p>
      )}
    </Card>
  );
}

function StatusCard({ c, onOpen }: { c: CheckIn; onOpen: () => void }) {
  const profile = useProfile();
  if (c.due) {
    return (
      <Card className="stack">
        <div className="status-head">
          <Fire size={24} weight="fill" className="status-head__icon--accent" aria-hidden />
          <span className="status-head__text">
            <span className="status-head__title">Wochen-Check-in bereit</span>
            <span className="secondary">Neue Schätzung aus den Wochen bis {fmtDateShort(c.windowEnd)}.</span>
          </span>
        </div>
        <Button onClick={onOpen}>Check-in öffnen</Button>
      </Card>
    );
  }
  if (c.record) {
    return (
      <Card>
        <p className="secondary">
          Check-in dieser Woche erledigt ({c.record.accepted ? 'übernommen' : 'alter Wert behalten'}). Der nächste kommt am
          Montag, {fmtDate(c.nextCheckIn)}.
        </p>
      </Card>
    );
  }
  const r = c.result;
  if (r.ok) return null;
  return (
    <Card className="stack">
      <h2 className="section-head__title">Noch zu wenig Daten</h2>
      {r.reason === 'too-early' ? (
        <p className="secondary">
          Die erste Schätzung kommt frühestens am Montag, {fmtDate(c.nextCheckIn)}. Die ersten {IGNORE_DAYS} Tage nach
          Diätbeginn{profile ? ` (${fmtDate(profile.dietStart)})` : ''} zählen nicht, danach braucht Happen zwei volle Wochen
          Daten.
        </p>
      ) : (
        <>
          <p className="secondary">
            Für eine Schätzung braucht es mindestens zwei Wochen mit je {MIN_COMPLETE_PER_WEEK} vollständig protokollierten Tagen
            und mindestens einer Wiegung. Nächster Versuch am Montag, {fmtDate(c.nextCheckIn)}.
          </p>
          <ul className="week-checks" aria-label="Wochen im Auswertungsfenster">
            {r.weeks.map((w) => (
              <li key={w.start} className="week-checks__row">
                {w.used ? (
                  <Check size={18} weight="bold" className="week-checks__ok" aria-hidden />
                ) : (
                  <Minus size={18} weight="bold" className="week-checks__no" aria-hidden />
                )}
                <span className="week-checks__text">
                  <span className="week-checks__label num">
                    {fmtDateShort(w.start)}–{fmtDateShort(addDays(w.start, 6))}
                    <span className="visually-hidden">{w.used ? ', zählt' : ', zählt nicht'}</span>
                  </span>
                  <span className="secondary num">
                    {fmtInt(w.completeDays)} von 7 Tagen vollständig ·{' '}
                    {w.weighIns === 1 ? '1 Wiegung' : `${fmtInt(w.weighIns)} Wiegungen`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
