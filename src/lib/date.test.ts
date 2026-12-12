import { describe, expect, it } from 'vitest';
import { addDays, ageOn, dateRange, diffDays, fmtDate, relativeDayLabel, startOfWeek } from './date';

describe('Datumshilfen', () => {
  it('Format TT.MM.JJJJ', () => {
    expect(fmtDate('2027-01-05')).toBe('05.01.2027');
  });
  it('Tage addieren über Monats- und Zeitumstellung', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2027-10-31', 1)).toBe('2027-11-01');
    expect(diffDays('2027-03-01', '2027-04-01')).toBe(31);
  });
  it('Wochenbeginn Montag', () => {
    expect(startOfWeek('2027-01-07')).toBe('2027-01-04'); // Do → Mo
    expect(startOfWeek('2027-01-10')).toBe('2027-01-04'); // So → Mo
  });
  it('Alter', () => {
    expect(ageOn('1990-06-15', '2027-06-14')).toBe(36);
    expect(ageOn('1990-06-15', '2027-06-15')).toBe(37);
  });
  it('relative Tage', () => {
    expect(relativeDayLabel('2027-01-05', '2027-01-05')).toBe('Heute');
    expect(relativeDayLabel('2027-01-04', '2027-01-05')).toBe('Gestern');
  });
  it('Datumsbereich', () => {
    expect(dateRange('2027-01-30', '2027-02-02')).toEqual(['2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02']);
  });
});
