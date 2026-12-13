import { describe, expect, it } from 'vitest';
import { parseSteps, stepsToText } from './steps';

describe('Zubereitungsschritte', () => {
  it('liest nummerierte Zeilen, Spiegelstriche und Fließtext', () => {
    expect(parseSteps('1. Zwiebeln schneiden\n2) Anbraten\n\n- Würzen\n• Servieren')).toEqual(['Zwiebeln schneiden', 'Anbraten', 'Würzen', 'Servieren']);
    expect(parseSteps('Alles mischen und backen.')).toEqual(['Alles mischen und backen.']);
    expect(parseSteps(undefined)).toEqual([]);
  });

  it('nummeriert beim Speichern neu und lässt leere Schritte weg', () => {
    expect(stepsToText(['Zwiebeln schneiden', '  ', '3. Anbraten\nbis goldbraun'])).toBe('1. Zwiebeln schneiden\n2. Anbraten bis goldbraun');
    expect(stepsToText([])).toBe('');
  });

  it('übersteht Hin und Zurück', () => {
    const steps = ['Kartoffeln kochen', 'Gurke hobeln', 'Mit Joghurt mischen'];
    expect(parseSteps(stepsToText(steps))).toEqual(steps);
  });
});
