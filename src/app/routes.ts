import { todayISO, type ISODate } from '../lib/date';

/** Pfad für einen Tag: heute → „/“, sonst „/tag/JJJJ-MM-TT“ */
export function dayPath(date: ISODate, today: ISODate = todayISO()): string {
  return date === today ? '/' : `/tag/${date}`;
}
