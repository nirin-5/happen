// Sportkalorien (4.4): brutto nach MET, netto ohne den Ruheumsatz, der im Grundbedarf schon steckt.

export interface SportKcal {
  gross: number;
  net: number;
}

/** kcal_brutto = MET × kg × Stunden; kcal_netto = brutto − (BMR / 24) × Stunden */
export function sportKcal(met: number, weightKg: number, minutes: number, bmr: number): SportKcal {
  const hours = Math.max(0, minutes) / 60;
  const gross = met * weightKg * hours;
  const net = Math.max(0, gross - (bmr / 24) * hours);
  return { gross, net };
}

/** Sportgutschrift = kcal_netto × Gutschrift-Anteil (klassischer Modus) */
export function sportCredit(net: number, share: number): number {
  return Math.max(0, net) * Math.min(1, Math.max(0, share));
}

/** Eigenes Training: aktive kcal sind schon netto; brutto = netto + Ruheumsatz während des Trainings */
export function customKcal(activeKcal: number, minutes: number, bmr: number): SportKcal {
  const net = Math.max(0, activeKcal);
  return { gross: net + (bmr / 24) * (Math.max(0, minutes) / 60), net };
}
