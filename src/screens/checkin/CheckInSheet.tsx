// Wochen-Check-in (9.6): alter Wert → neuer Wert (groß), kurze Begründung, „Übernehmen“ / „Alten Wert behalten“.
import { useEffect, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Confetti } from '../../components/Confetti';
import { Button } from '../../components/ui';
import { ArrowRight, TrendDown, TrendUp } from '../../components/icons';
import { decideCheckIn, markConfettiShown, undoCheckIn, type CheckIn } from '../../db/adaptive';
import { useUi } from '../../app/UiContext';
import { MIN_DAILY_TARGET } from '../../lib/calc/energy';
import { fmtDateShort } from '../../lib/date';
import { fmtDec1, fmtInt } from '../../lib/format';

export function CheckInSheet({ checkIn: c, open, onClose }: { checkIn: CheckIn; open: boolean; onClose: () => void }) {
  const { toast } = useUi();
  const [burst, setBurst] = useState(false);
  const [busy, setBusy] = useState(false);

  // Konfetti beim Öffnen, wenn der Trend sinkt – höchstens einmal pro Woche
  useEffect(() => {
    if (!open || !c.confetti) return;
    setBurst(true);
    markConfettiShown(c.weekStart);
  }, [open, c.confetti, c.weekStart]);
  useEffect(() => {
    if (!open) setBurst(false);
  }, [open]);

  if (!c.result.ok || c.next == null) return null;
  const e = c.result.estimate;
  const change = c.next - c.previous;

  const decide = async (accept: boolean) => {
    if (busy) return;
    setBusy(true);
    const d = await decideCheckIn(c, accept);
    setBusy(false);
    onClose();
    if (!d) return;
    toast(accept ? `Neues Tagesziel: ${fmtInt(c.nextTarget ?? 0)} kcal` : 'Alter Wert bleibt', {
      label: 'Rückgängig',
      onClick: () => undoCheckIn(d),
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Wochen-Check-in"
      footer={
        <div className="btn-col">
          <Button block onClick={() => decide(true)} disabled={busy}>
            {change !== 0 ? 'Übernehmen' : 'Weiter so'}
          </Button>
          {change !== 0 && (
            <Button variant="plain" block onClick={() => decide(false)} disabled={busy}>
              Alten Wert behalten
            </Button>
          )}
        </div>
      }
    >
      {burst && <Confetti />}
      <div className="checkin stack">
        <div>
          <p className="checkin__label">Geschätzter Verbrauch pro Tag</p>
          <p className="checkin__values">
            {change !== 0 && (
              <>
                <span className="visually-hidden">bisher </span>
                <span className="checkin__old num">{fmtInt(c.previous)}</span>
                <ArrowRight size={22} weight="bold" className="checkin__arrow" aria-hidden />
                <span className="visually-hidden">, neu </span>
              </>
            )}
            <span className="checkin__new num">{fmtInt(c.next)}</span>
            <span className="checkin__unit">kcal</span>
          </p>
          <p className="checkin__target num">
            {change !== 0 ? (
              <>
                Tagesziel ohne Sport: {fmtInt(c.previousTarget)} → <strong>{fmtInt(c.nextTarget ?? 0)} kcal</strong>
              </>
            ) : (
              <>Dein Verbrauch bleibt gleich, Tagesziel ohne Sport: {fmtInt(c.previousTarget)} kcal</>
            )}
          </p>
        </div>

        <p>{c.reason}</p>

        {c.weeksToGoal != null && (
          <p className="checkin__pace">
            {(c.perWeek ?? 0) < 0 ? <TrendDown size={20} weight="bold" aria-hidden /> : <TrendUp size={20} weight="bold" aria-hidden />}
            <span>
              {c.weeksToGoal === 0
                ? 'Du hast dein Zielgewicht erreicht.'
                : `Bei aktuellem Tempo etwa ${fmtInt(c.weeksToGoal)} ${c.weeksToGoal === 1 ? 'Woche' : 'Wochen'} bis ${fmtDec1(c.goalKg)} kg.`}
            </span>
          </p>
        )}

        {c.nextFloored && (
          <p className="secondary">
            Das Tagesziel bleibt bei der Untergrenze von {fmtInt(MIN_DAILY_TARGET)} kcal. Weniger nur unter ärztlicher Begleitung.
          </p>
        )}

        <p className="muted small">
          Grundlage: {fmtInt(e.usedDays)} vollständig protokollierte Tage aus {fmtInt(e.usedWeeks)} Wochen (
          {fmtDateShort(e.windowStart)}–{fmtDateShort(e.windowEnd)}). Angepasst wird behutsam: {fmtInt(c.damping * 100)} % des
          Unterschieds, höchstens ±{fmtInt(c.maxChange)} kcal pro Woche.
          {c.isStart && ' Bisher galt der Startwert aus deinem Profil.'}
        </p>
      </div>
    </BottomSheet>
  );
}
