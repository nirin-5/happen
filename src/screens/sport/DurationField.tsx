// Dauer eines Trainings: Zahlenfeld plus Schnellwahl.
import { Chip } from '../../components/ui';
import { NumberField } from '../../components/fields';

const MINUTE_CHIPS = [30, 45, 60, 90];

export function DurationField({ minutes, onChange }: { minutes: number | null; onChange: (m: number | null) => void }) {
  return (
    <>
      <NumberField label="Dauer" unit="min" digits={0} integer value={minutes} onChange={onChange} min={1} max={600} />
      <div className="chip-row chip-row--wrap" role="group" aria-label="Dauer wählen">
        {MINUTE_CHIPS.map((m) => (
          <Chip key={m} selected={minutes === m} onClick={() => onChange(m)}>
            {m} min
          </Chip>
        ))}
      </div>
    </>
  );
}
