# Happen – Hinweise für Claude Code

Persönliche Kalorienzähler-App als PWA (local-first, kein Server). Vollständiges Konzept: `KONZEPT.md`.

## Regeln (aus KONZEPT.md, Abschnitt 12)

- Oberfläche komplett Deutsch, metrische Einheiten, Komma als Dezimaltrenner in der Anzeige (`src/lib/format.ts`)
- Alle Berechnungen als reine Funktionen in `src/lib/calc/` mit Vitest-Tests (Beispielwerte aus dem Konzept als Testfälle)
- Datenzugriff nur über `src/db/` (Dexie), nie direkt aus Komponenten
- Keine Geheimnisse im Repository (Gemini-Schlüssel nur zur Laufzeit in IndexedDB)
- Keine externen Aufrufe außer Open Food Facts und Gemini; alles andere offline
- Mobile-first fürs iPhone, große Touch-Ziele (≥ 44 px), Safe-Area beachten
- Design nach KONZEPT.md Abschnitt 9: Farben, Abstände und Radien nur über die Tokens in `src/styles/tokens.css`, keine Hex-Werte in Komponenten
- Kalorienring grün bis zum Ziel, Beere darüber; Rot (`--danger`) nur für technische Fehler
- Animationen immer mit `prefers-reduced-motion`-Fallback
- Keine Emojis in der Oberfläche; Icons aus `@phosphor-icons/react` (Stil `fill`), einzeln importiert

## Befehle

- `npm run dev` – Entwicklungsserver
- `npm test` – Vitest (Berechnungen, Datenschicht)
- `npm run typecheck` – TypeScript
- `npm run build` – Produktions-Build nach `dist/` (Basis-Pfad `/happen/` für GitHub Pages)
- `npm run import-bls -- <pfad/zur/BLS_4_0_Daten_2025_DE.xlsx>` – erzeugt `public/data/bls-4.0.json`
- `node scripts/make-icons.mjs` – erzeugt die PNG-Icons aus `public/icons/icon.svg` (braucht Playwright/Chromium)
- `node scripts/check-ui.mjs` – Screenshots hell/dunkel + axe-Prüfung (gegen `npm run preview`)

## Struktur

- `src/styles/tokens.css` – Design-Tokens hell/dunkel; `global.css` – Basis-Styles
- `src/components/` – UI-Bausteine (Card, CalorieRing, MacroBars, BottomSheet, TabBar …)
- `src/screens/` – Bildschirme (Heute, Hinzufügen, Rezepte, Wochenplan, Fortschritt, Mehr …)
- `src/db/` – Dexie-Schema und alle Lese-/Schreibfunktionen
- `src/lib/calc/` – reine Berechnungen + `*.test.ts`
- `src/data/` – statische Tabellen (Compendium-Katalog, DGE-Referenzwerte, Einheiten)
- `scripts/` – Hilfsskripte (BLS-Import, Icons, UI-Check)

## Geprüfte Datenquellen (Stand 12.12.2026)

- **BLS 4.0** (blsdb.de): Lizenz CC BY 4.0, Herausgeber Max Rubner-Institut muss genannt werden.
  Zitierweise: „Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 — Deutsche
  Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0“. Download als ZIP
  (`BLS_4_0_2025_DE.zip`) mit `BLS_4_0_Daten_2025_DE.xlsx`: Spalten A–C = BLS Code, Lebensmittelbezeichnung,
  Food name; danach je Nährstoff 3 Spalten (Wert, Datenherkunft, Referenz), Kopf im Format
  `CODE Bezeichnung [Einheit/100g]`. Leere Zelle = fehlender Wert (nicht 0). Werte pro 100 g essbarer Anteil.
- **Open Food Facts**: `GET https://world.openfoodfacts.org/api/v3/product/{EAN}?fields=…`; CORS `*`;
  15 Produktabfragen/Min./IP; App-Kennung per `X-User-Agent`-Header (CORS-erlaubt) und `app_name`.
  Nicht gefunden: `result.id = "product_not_found"`, `status = "failure"`. Lizenz ODbL.
- **Compendium 2024** (pacompendium.com): frei nutzbar, MET-Werte nicht ändern oder mitteln, Quelle nennen.
  Codes siehe `src/data/activities.ts`.
- **DGE-Referenzwerte** (dge.de/wissenschaft/referenzwerte): siehe `src/data/dge.ts`.
