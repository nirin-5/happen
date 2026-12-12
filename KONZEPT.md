# Konzept: „Happen“ – persönliche Kalorienzähler-App (PWA)

> Umsetzung mit Claude Code. Diese Datei als `KONZEPT.md` in den Projektordner legen und Claude Code bitten, phasenweise danach zu bauen (siehe Abschnitt 10). Das Design steht in Abschnitt 9.
> Stand: 13.12.2026

## 1. Ziel und Rahmen

- **Zweck:** Abnehmen im Jahr 2027 durch Kalorien- und Nährwerttracking mit eigener App
- **Nutzer:** eine Person (keine Konten, kein Login, keine Mehrbenutzer-Logik)
- **Gerät:** iPhone, die App wird als Web-App aus Safari heraus installiert („Zum Home-Bildschirm“). Am PC läuft sie im Browser.
- **Kosten:** nur kostenlose Bausteine, keine kostenpflichtigen APIs
- **Kein eigener Server:** Die App läuft komplett im Browser („local-first“), die Daten liegen nur auf dem Gerät (IndexedDB).
- **Sprache und Einheiten:** Oberfläche auf Deutsch, metrische Einheiten (kg, cm, g, ml, kcal), Datumsformat TT.MM.JJJJ
- **Nicht enthalten (bewusst gestrichen):** Rezept-Import von Instagram, TikTok und Webseiten, Sync zwischen Geräten, Push-Benachrichtigungen, Wochenbudget

## 2. Funktionsumfang

### 2.1 Bedarf und Ziele
| # | Funktion | Details |
|---|---|---|
| B1 | Profil | Geschlecht, Geburtsdatum, Größe, aktuelles Gewicht, Zielgewicht, Alltags-Aktivitätsstufe (PAL), Wunschtempo |
| B2 | Grundumsatz | Mifflin-St Jeor als Standard, Anzeige als Bereich ±10 % |
| B3 | Grundbedarf | BMR × PAL **ohne Sport** (Sport wird separat erfasst) |
| B4 | Tagesziel | Grundbedarf − Defizit + Sportgutschrift, mit Sicherheitsregeln (siehe 4.3) |
| B5 | Makroziele | Protein, Fett, Kohlenhydrate, Ballaststoffe, alle einstellbar |
| B6 | Mikronährstoffe | Vitamine und Mineralstoffe aus dem BLS gegen Referenzwerte |
| B7 | Lernender Verbrauch | Adaptive Schätzung des tatsächlichen Verbrauchs aus Zufuhr und Gewichtstrend, Ziel wird wöchentlich angepasst |

### 2.2 Erfassung (Tagebuch)
| # | Funktion | Details |
|---|---|---|
| E1 | Tagebuch | Vier feste Mahlzeiten: **Frühstück, Mittagessen, Abendessen, Snacks** |
| E2 | Lebensmittelsuche | Lokale Volltextsuche im BLS und in eigenen Lebensmitteln, offline |
| E3 | Barcode-Scanner | Kamera-Scan → Open Food Facts, Ergebnis wird lokal gespeichert. Zusätzlich manuelles Eingabefeld für die EAN |
| E4 | Eigene Lebensmittel | anlegen, bearbeiten, mit Nährwerten pro 100 g und Portionsgrößen |
| E5 | Zuletzt/häufig gegessen | sortiert nach Mahlzeit und Tageszeit |
| E6 | Kopieren | Mahlzeit oder ganzen Tag auf anderen Tag/andere Mahlzeit kopieren |
| E7 | Quick-Add | nur kcal (optional Makros) mit Bezeichnung |
| E8 | Vorlagen | feste Kombinationen (z. B. „Standard-Frühstück“) mit einem Tipp eintragen |
| E9 | Portionsgrößen | Stück, Scheibe, Packung, EL usw. statt nur Gramm |
| E10 | Nachtragen | beliebige vergangene Tage bearbeiten |

### 2.3 Sport und Bewegung
| # | Funktion | Details |
|---|---|---|
| S1 | Sport eintragen | Aktivität + Dauer (Min.) + Intensität **leicht / mittel / hoch** |
| S2 | Aktivitätskatalog | je Aktivität drei Compendium-Codes (einer pro Intensität), siehe 4.4 |
| S3 | Netto-Berechnung | nur Kalorien über dem Ruheumsatz zählen |
| S4 | Gutschrift-Regler | Anteil der Sportkalorien, der aufs Tagesziel kommt (Standard 50 %) |
| S5 | Trainingsvorlagen | z. B. „Fußball, 90 min, mittel“ mit einem Tipp |

### 2.4 Rezepte und Mahlzeiten
| # | Funktion | Details |
|---|---|---|
| R1 | Rezept anlegen | Name, Zutaten (Lebensmittel + Menge), Portionenzahl, optional Zubereitung/Notizen und Tags (z. B. „Frühstück“, „schnell“) |
| R2 | Nährwerte | automatisch aus den Zutaten, pro Portion und pro Rezept |
| R3 | Rezept eintragen | als Portion(en) ins Tagebuch, auch Bruchteile (0,5 / 1,5 Portionen) |
| R4 | Gespeicherte Mahlzeiten | = Vorlagen (E8), auch aus einem Tagebuch-Eintrag „als Mahlzeit speichern“ |

### 2.5 Essensvorschläge
| # | Funktion | Details |
|---|---|---|
| V1 | Offener Bedarf je Mahlzeit | feste Prozentverteilung (Standard 25 / 35 / 30 / 10 %, einstellbar) |
| V2 | Vorschläge aus eigenen Rezepten/Mahlzeiten | passend skaliert auf das Restbudget |
| V3 | Vorschläge aus häufig Gegessenem | aus dem eigenen Verlauf |
| V4 | Einzelne Lebensmittel | Lücken füllen, z. B. „Dir fehlen 40 g Protein: Magerquark, Hähnchenbrust …“ |
| V5 | Kombi auf Knopfdruck | App stellt aus bekannten Lebensmitteln eine passende Mahlzeit zusammen |
| V6 | Neues Rezept auf Knopfdruck | KI-Vorschlag über **Google Gemini (kostenloser API-Schlüssel)**, Nährwerte werden lokal über den BLS nachgerechnet |
| V7 | Ausschlussliste | Lebensmittel/Begriffe, die nie vorgeschlagen werden |

### 2.6 Fortschritt
| # | Funktion | Details |
|---|---|---|
| F1 | Gewicht | Eingabe (ideal täglich morgens), geglättete Trendlinie |
| F2 | Körpermaße | optional: Bauch-, Hüft- und Brustumfang, Körperfett % |
| F3 | Diagramme | Gewicht + Trend, kcal vs. Ziel, Protein, Makroverteilung, Mikronährstoff-Abdeckung; Zeiträume 1 W / 1 M / 3 M / 1 J |
| F4 | Logtreue | „Protokollierte Tage diese Woche“ (keine Streaks) |

### 2.7 Daten und Plattform
| # | Funktion | Details |
|---|---|---|
| D1 | Installierbare PWA | Service Worker, vollständig offline nutzbar (außer Barcode-Abruf und Gemini) |
| D2 | Persistenter Speicher | beim ersten Start `navigator.storage.persist()` anfordern, Status in den Einstellungen anzeigen |
| D3 | Backup | JSON-Export über das Teilen-Menü (`navigator.share` mit Datei) → in iCloud Drive / „Dateien“ speichern. Import zum Wiederherstellen |
| D4 | Backup-Erinnerung | beim Öffnen der App, wenn das letzte Backup älter als 7 Tage ist (Banner, kein Push) |
| D5 | Quellen-Seite | Nennung BLS, Open Food Facts (ODbL), Compendium of Physical Activities |

## 3. Technik

| Bereich | Entscheidung |
|---|---|
| Framework | Vite + React + TypeScript (rein clientseitig, **kein** Next.js) |
| PWA | `vite-plugin-pwa` (Manifest, Service Worker, Precaching) |
| Datenbank | IndexedDB über **Dexie.js**, gekapselt in einer Datenschicht (`src/db/`) |
| Suche | MiniSearch (oder FlexSearch) über BLS + eigene Lebensmittel, deutsche Normalisierung (Umlaute, ß, Groß/Klein) |
| Barcode | npm-Paket **`barcode-detector`** (ZXing-C++/WASM, gleiche API wie der native `BarcodeDetector`). Die `.wasm`-Datei selbst hosten und precachen. **Nicht** `html5-qrcode` (Wartungsmodus) |
| Diagramme | leichtgewichtige Bibliothek, z. B. Recharts oder Chart.js |
| Design | CSS-Variablen als Design-Tokens (Abschnitt 9), Icons `@phosphor-icons/react`, Animationen `motion` oder CSS |
| KI | `@google/genai` (Gemini API) direkt aus dem Browser; API-Schlüssel gibt der Nutzer in den Einstellungen ein, er wird nur lokal gespeichert |
| Tests | Vitest für alle Berechnungen (Bedarf, MET, Trend, adaptiver Verbrauch, Rezeptnährwerte, Vorschlags-Scoring) |
| Hosting | GitHub Pages oder Cloudflare Pages (kostenlos, HTTPS nötig für Kamera und Service Worker) |

**iOS-Besonderheiten (für die Umsetzung beachten):**
- Kamera funktioniert nur über HTTPS und nach Nutzerfreigabe; in der installierten Web-App testen.
- Keine Hintergrundaufgaben (kein Background Sync), Erinnerungen also nur beim Öffnen der App.
- Safari kann Daten nach längerer Nichtnutzung löschen → D2–D4 sind Pflicht.
- Bei iPhone-Notch und Home-Indikator `safe-area-inset` berücksichtigen, Bedienung einhändig, große Touch-Ziele.

## 4. Berechnungen

### 4.1 Grundumsatz (BMR)
- **Mifflin-St Jeor (Standard):**
  - Männer: `BMR = 10 × kg + 6,25 × cm − 5 × Alter + 5`
  - Frauen: `BMR = 10 × kg + 6,25 × cm − 5 × Alter − 161`
- Genauigkeit: bei ca. 82 % der Menschen innerhalb ±10 % des gemessenen Werts → als Bereich anzeigen.
- Optional in den Einstellungen: Cunningham `500 + 22 × fettfreie Masse (kg)` (nur bei verlässlich gemessenem Körperfett).

### 4.2 Grundbedarf (PAL ohne Sport, nach DGE)
| Stufe | PAL | Beschreibung |
|---|---|---|
| 1 | 1,2 | kaum Bewegung (z. B. Homeoffice ohne Wege) |
| 2 | 1,4 | ausschließlich sitzende Tätigkeit (Büro) |
| 3 | 1,6 | überwiegend sitzend, etwas Gehen/Stehen |
| 4 | 1,8 | überwiegend gehend/stehend |
| 5 | 2,0 | körperlich schwere Arbeit |

`Grundbedarf = BMR × PAL`. **Sport ist hier nicht enthalten.** In der UI deutlich machen: „Wähle die Stufe für Beruf und Alltag, Sport trägst du separat ein.“

### 4.3 Tagesziel und Sicherheitsregeln
- Wunschtempo in kg/Woche → `Defizit (kcal/Tag) = Tempo × 7700 / 7` (0,5 kg/Woche ≈ 550 kcal/Tag)
- Standardvorschlag: 500 kcal/Tag Defizit (orientiert an der S3-Leitlinie Adipositas: 500–600 kcal/Tag)
- Warnung, wenn Tempo > 1 % des Körpergewichts pro Woche
- Tagesziel nie unter **1.200 kcal**; darunter Hinweis „nur unter ärztlicher Begleitung“
- `Tagesziel = Grundbedarf − Defizit + Sportgutschrift` (Formel für die Gutschrift im lernenden Modus: 4.6)

### 4.4 Sport (MET, 2024 Adult Compendium of Physical Activities)
- `kcal_brutto = MET × kg × Stunden`
- `kcal_netto = kcal_brutto − (BMR / 24) × Stunden` (Ruheumsatz ist im Grundbedarf schon enthalten)
- `Sportgutschrift = kcal_netto × Gutschrift-Anteil` (Standard 50 %, Regler 0–100 %)
- **Lizenz:** Die MET-Werte dürfen frei genutzt werden, aber nicht verändert oder zwischen Stufen gemittelt werden; die Quelle muss genannt werden. Deshalb hat jede Intensität einen echten Compendium-Code.
- In der UI: „Bei Training mit Pausen und Erklärungen eher eine Stufe niedriger wählen.“

Startkatalog (Codes/Werte vor dem Einbau auf pacompendium.com gegenprüfen):

| Aktivität | leicht | mittel | hoch |
|---|---|---|---|
| Fußball | 15615 Walking Football (3,5) | 15610 Fußball, locker (7,0) | 15605 Fußball, Wettkampf (9,5) |
| Radfahren (selbstgewähltes Tempo) | 4,3 | 7,0 | 9,0 |
| Laufen | ≈ 6,6 km/h (6,5) | mittleres Tempo, Wert aus Compendium | ≈ 12,9 km/h (12,0) |
| Zirkeltraining | 3,5 | 5,0 | 7,5 |
| Kraulschwimmen | 5,8 | 8,0 | 10,5 |
| Krafttraining / Gehen | Werte aus dem Compendium ergänzen | | |

Beispiel 80 kg, BMR 1.780, 90 min Fußball mittel: brutto 840 kcal, netto ≈ 729 kcal, Gutschrift bei 50 % ≈ 365 kcal.

### 4.5 Gewichtstrend
- Exponentiell geglätteter Durchschnitt: `Trend_t = Trend_(t−1) + α × (Gewicht_t − Trend_(t−1))`, Startwert α = 0,1 (einstellbar, gängiger Wert, nicht wissenschaftlich festgelegt)
- Fehlende Tage: Trend bleibt stehen, beim nächsten Wert normal weiter
- Anzeige: Rohwerte als Punkte, Trend als Linie, Wochenveränderung des Trends

### 4.6 Lernender Verbrauch (adaptiver TDEE)
1. **Startwert:** `TDEE = Grundbedarf + Ø Sport netto pro Tag` (aus Profil)
2. Ab **14 Tagen** Daten wöchentlich neu schätzen, Fenster 14–28 Tage:
   `TDEE_roh = Ø Zufuhr − (Trend_Ende − Trend_Start) × 7700 / Tage`
3. Nur Tage mit vollständigem Log verwenden; wenn > 3 von 7 Tagen fehlen, Woche überspringen
4. Erste 1–2 Wochen nach Diätbeginn ignorieren (Wasserverlust)
5. Dämpfen: `TDEE_neu = TDEE_alt + 0,3 × (TDEE_roh − TDEE_alt)`, maximale Änderung ±150 kcal pro Woche (Startwerte, einstellbar)
6. **Sport im lernenden Modus:** Der geschätzte TDEE enthält das übliche Training schon. Darum gilt:
   `Tagesziel = TDEE − Defizit + Anteil × (Sport_netto_heute − Ø Sport_netto/Tag der letzten 28 Tage)`
   → Trainingstage bekommen mehr, Ruhetage etwas weniger; im Wochenmittel stimmt die Bilanz.
7. Im Wochen-Check-in anzeigen: alter Wert, neuer Wert, kurze Begründung („Du hast im Schnitt 2.050 kcal gegessen und 0,4 kg Trend verloren“). Der Nutzer bestätigt die Anpassung.
8. Keine lineare Prognoselinie zum Zielgewicht (die 7.700-kcal-Regel überschätzt den Verlust langfristig). Höchstens: „Bei aktuellem Tempo etwa X Wochen“, jede Woche neu berechnet.

### 4.7 Makros
- Protein: Standard 1,8 g/kg Körpergewicht (Bereich 1,4–2,0 einstellbar). Bei deutlichem Übergewicht optional auf Zielgewicht beziehen (eigene Annahme).
- Fett: Standard 30 % der kcal (einstellbar)
- Kohlenhydrate: Rest
- Ballaststoffe: Standard 30 g/Tag

### 4.8 Mikronährstoffe
- Quelle der Werte: BLS (bis zu 138 Nährstoffe). Open-Food-Facts-Produkte haben meist keine Mikros → in der Auswertung „unvollständig“ markieren.
- Auswahl für die Anzeige (einstellbar): z. B. Vitamin D, B12, Folat, C, Eisen, Calcium, Magnesium, Zink, Jod, Kalium, Natrium
- Referenzwerte: DGE-Referenzwerte nach Geschlecht/Alter als Tabelle im Code (vor dem Einbau aus DGE-Quelle übernehmen)
- Darstellung: Wochenschnitt in % der Referenz (Tageswerte schwanken zu stark)

### 4.9 Rezeptnährwerte
`Nährwert pro Portion = Σ (Gramm_Zutat / 100 × Nährwert_pro_100g) / Portionen`
- Einheiten über eine Umrechnungstabelle in Gramm (EL, TL, Prise, Stück, Dose, Packung, Zehe …), zutatenspezifisch wo nötig (z. B. 1 EL Öl ≠ 1 EL Mehl). Tabelle als editierbare Daten anlegen, Werte vor Nutzung prüfen.
- Vollständigkeitsanzeige: „2 Zutaten ohne Nährwerte“

## 5. Datenquellen

| Quelle | Wofür | Umsetzung |
|---|---|---|
| **BLS 4.0** (Max Rubner-Institut, seit 16.12.2025 kostenfrei, 7.140 Lebensmittel) | generische Lebensmittel mit deutschen Namen, Mikronährstoffe | Download von blsdb.de, einmaliges Konvertierungsskript (`scripts/import-bls`) → kompaktes JSON im App-Bundle → beim ersten Start in IndexedDB. **Vorher Lizenz und Dateiformat auf blsdb.de prüfen.** |
| **Open Food Facts** (ODbL) | Markenprodukte per Barcode | API v3: `GET /api/v3/product/{EAN}`, Ergebnis lokal cachen. Limits: 15 Produktabfragen/Min.; **keine Suche während des Tippens**. App-Kennung laut aktueller OFF-Doku mitsenden (prüfen, was im Browser möglich ist). |
| **Compendium of Physical Activities 2024** | MET-Werte | statische Tabelle im Code, Quelle auf der Quellen-Seite |
| **Eigene Daten** | eigene Lebensmittel, Rezepte, Vorlagen | IndexedDB |

## 6. Essensvorschläge (Logik)

### 6.1 Restbudget je Mahlzeit
- `Slot-Ziel = Tagesziel × Slot-Prozent` (Standard Frühstück 25 %, Mittag 35 %, Abend 30 %, Snacks 10 %)
- `Slot-Rest = min(Slot-Ziel − bereits im Slot gegessen, Tagesziel − bereits am Tag gegessen)`
- Analog für Protein (Makros nach gleicher Prozentverteilung)
- Ist der Tag schon über dem Ziel: Hinweis statt Vorschläge, ggf. leichte Optionen (niedrige kcal, hohes Protein)

### 6.2 Kandidaten (Button „Vorschläge“ an jeder Mahlzeit)
1. **Eigene Rezepte und gespeicherte Mahlzeiten:** Portionsfaktor so wählen (0,5–2,0 in 0,25-Schritten), dass kcal möglichst nah am Slot-Rest liegen
2. **Häufig Gegessenes:** Einträge/Kombinationen, die in diesem Slot öfter vorkamen
3. **Einzelne Lebensmittel:** wenn eine Lücke dominiert (z. B. Protein), proteinreiche Lebensmittel aus eigenen und häufig genutzten Lebensmitteln plus einer kuratierten BLS-Liste, mit passender Menge
4. **Kombi auf Knopfdruck:** aus 2–4 bekannten Lebensmitteln eine Mahlzeit bauen (einfache Heuristik/Greedy: Proteinquelle + Beilage + Gemüse/Obst, Mengen anpassen, bis kcal und Protein passen)
5. **Neues Rezept (Gemini):** siehe 6.4

### 6.3 Bewertung (Scoring)
- Ausschlussliste → Kandidat fällt raus (Abgleich auf Lebensmittel-IDs und Namensbegriffe, auch in Rezeptzutaten)
- kcal-Abweichung vom Slot-Rest (Ziel ±10 %) – stärkstes Gewicht
- Protein-Nähe zum Slot-Rest
- Abwechslung: Abzug, wenn in den letzten 3 Tagen gegessen
- Passend zur Mahlzeit (Tags/Verlauf: „Frühstück“)
- Top 3–5 anzeigen, mit kcal/Protein und Portionsgröße; ein Tipp trägt den Vorschlag ins Tagebuch ein

### 6.4 Gemini-Rezeptvorschlag
- Button „Neues Rezept vorschlagen“ (nur online und nur mit API-Schlüssel sichtbar)
- Prompt enthält: Mahlzeit, Slot-Rest (kcal, Protein, Fett, Kohlenhydrate), Ausschlussliste, optional Wunsch („schnell“, „warm“, „Meal-Prep“), Sprache Deutsch, gängige Zutaten aus deutschen Supermärkten
- Antwort als **JSON-Schema**: Name, Portionen, Zutaten (Name, Menge, Einheit), Schritte, Zubereitungszeit
- **Nährwerte nicht von der KI übernehmen:** Zutaten werden auf BLS/eigene Lebensmittel gemappt (Vorschlag + Bestätigung durch den Nutzer), dann lokal nach 4.9 berechnet
- Gefundene Zuordnungen speichern („Zuordnungsgedächtnis“), damit es mit der Zeit schneller wird
- Vorschau → „Als Rezept speichern“ oder „Direkt eintragen“
- Modell und Kontingente: aktuelles kostenloses Flash/Flash-Lite-Modell, in den Einstellungen wählbar; Tageslimit des Free Tiers beachten, Fehlermeldung bei Limit freundlich anzeigen
- Datenschutz-Hinweis in den Einstellungen: Anfragen gehen an Google. Der API-Schlüssel wird nur lokal gespeichert und nie ins Repository geschrieben.

## 7. Datenmodell (Dexie, Vorschlag)

```
profile        (id, sex, birthDate, heightCm, palLevel, goalWeightKg, ratePerWeekKg, bmrFormula, ...)
settings       (key, value)             // Makroziele, Slot-Prozente, Gutschrift-Anteil, α, Gemini-Key, Mikro-Auswahl, letztes Backup
foods          (id, source[bls|off|custom], name, brand?, ean?, per100g{kcal, protein, fat, carbs, fiber, sugar, salt, micros{}}, servings[{label, grams}], updatedAt)
diaryEntries   (id, date, meal[breakfast|lunch|dinner|snack], type[food|recipe|quick], refId?, grams?, servings?, kcal, macros{}, label?, createdAt)
recipes        (id, name, servings, ingredients[{foodId, amount, unit, grams}], steps?, tags[], source[manual|gemini], updatedAt)
mealTemplates  (id, name, meal?, items[{type, refId, grams|servings}])
activities     (id, name, levels{light, medium, high: {code, met, label}})
activityLogs   (id, date, activityId, minutes, level, kcalGross, kcalNet, credited)
weights        (id, date, kg)
bodyMeasures   (id, date, waistCm?, hipCm?, chestCm?, bodyFatPct?)
exclusions     (id, term, foodId?)
tdeeHistory    (id, weekStart, tdee, rawEstimate, accepted)
ingredientMap  (id, phrase, foodId)      // Zuordnungsgedächtnis für Gemini-Rezepte
```

## 8. Bildschirme

1. **Heute:** Kalorienring (übrig / Ziel / gegessen / Sport), Makrobalken, vier Mahlzeiten-Karten mit Slot-Rest und Button „+“ und „Vorschläge“, Sport-Karte, Gewicht-Schnelleingabe (Details in 9.6)
2. **Hinzufügen:** über „+“ an der Mahlzeit oder das Schnellmenü in der Tab-Leiste; Suche (zuletzt/häufig oben), Barcode-Button, Quick-Add, Vorlagen, Rezepte; Mengen-/Portionsauswahl als Bottom-Sheet
3. **Rezepte:** Liste, Suche, Tags, Rezept-Editor, Gemini-Vorschlag
4. **Fortschritt:** Gewichtstrend, kcal-Verlauf, Makros, Mikros (Wochenschnitt), Körpermaße, Logtreue
5. **Wochen-Check-in:** lernender Verbrauch, neues Ziel bestätigen
6. **Einstellungen:** Profil, Ziele, Makros, Slot-Prozente, Sport-Gutschrift, Ausschlussliste, Mikro-Auswahl, Gemini-Schlüssel, Backup/Import, Speicherstatus, Quellen

## 9. Design

### 9.1 Leitidee
- **Name:** „Happen“ (Home-Bildschirm, Kopfzeile, Manifest `name`/`short_name`)
- **Stil:** farbig und motivierend: abgerundete Karten, kräftige Farben, gefüllte Icons in Farbkreisen, lebendige Animationen
- **Hell/Dunkel:** folgt automatisch dem iPhone-System (`prefers-color-scheme`), keine eigene Umschaltung
- **Grundhaltung:** ermutigend, nie wertend. Über dem Ziel zu liegen ist ein Hinweis, kein Alarm. Rot ist nur für echte Fehler da (z. B. „Scan fehlgeschlagen“), nie für Essen.

### 9.2 Farben (Design-Tokens)
Alle Farben als CSS-Variablen in `src/styles/tokens.css`, mit Werten für hell und dunkel. Komponenten verwenden nur die Tokens, nie Hex-Werte direkt.

| Token | Hell | Dunkel | Verwendung |
|---|---|---|---|
| `--accent` | `#D85A30` Koralle | `#F0997B` | Tab „+“, aktive Tabs, Plus an Mahlzeiten, Trendlinie, Fokus |
| `--accent-strong` | `#C2491F` | `#F5C4B3` | Buttons mit Text (weiße bzw. dunkle Schrift, Kontrast ≥ 4,5:1), Links |
| `--on-accent` | `#FFFFFF` | `#4A1B0C` | Schrift auf Akzentflächen |
| `--accent-soft` | `#FAECE7` | `#4A1B0C` | Chips („Vorschläge“), Auswahl-Hintergründe |
| `--ring-ok` | `#639922` Grün | `#97C459` | Kalorienring, solange gegessen ≤ Tagesziel (im Defizit) |
| `--ring-over` | `#D4537E` Beere | `#ED93B1` | Kalorienring und Zahl über dem Tagesziel |
| `--ring-track` | 15 % der jeweiligen Ringfarbe | 25 % | unausgefüllter Teil des Rings |
| `--macro-protein` | `#7F77DD` Violett | `#AFA9EC` | Protein (Balken, Diagramme) |
| `--macro-fat` | `#EF9F27` Bernstein | `#FAC775` | Fett |
| `--macro-carbs` | `#378ADD` Blau | `#85B7EB` | Kohlenhydrate |
| `--macro-fiber` | `#1D9E75` Türkisgrün | `#5DCAA5` | Ballaststoffe (bewusst anders als das Ring-Grün) |
| `--meal-breakfast` | `#FAC775` / Icon `#633806` | `#633806` / Icon `#FAC775` | Frühstück |
| `--meal-lunch` | `#9FE1CB` / Icon `#085041` | `#085041` / Icon `#9FE1CB` | Mittagessen |
| `--meal-dinner` | `#CECBF6` / Icon `#3C3489` | `#3C3489` / Icon `#CECBF6` | Abendessen |
| `--meal-snack` | `#F4C0D1` / Icon `#72243E` | `#72243E` / Icon `#F4C0D1` | Snacks |
| `--sport` | `#993C1D` | `#F0997B` | Sportgutschrift in Texten |
| `--bg` | `#F2F2F7` | `#000000` | Seitenhintergrund (wie iOS) |
| `--surface` | `#FFFFFF` | `#1C1C1E` | Karten, Sheets, Tab-Leiste |
| `--text` | `#1C1C1E` | `#FFFFFF` | Haupttext |
| `--text-2` | `#6B6B70` | `#A1A1A6` | Nebentext, Einheiten |
| `--separator` | `#E5E5EA` | `#38383A` | Trennlinien, Kartenränder |
| `--warning` | `#BA7517` | `#FAC775` | Banner (Backup-Erinnerung) |
| `--danger` | `#E24B4A` | `#F09595` | nur technische Fehler |

Hinweis: Grün im Ring und Grün in der Abnahme-Kurve meinen beide „auf Kurs“. Die Ballaststoffe sind deshalb türkisgrün statt reinem Grün.

### 9.3 Typografie
- Schrift: SF Pro über `font-family: -apple-system, system-ui, "Segoe UI", Roboto, sans-serif` (keine Webschrift laden)
- Zahlen: `font-variant-numeric: tabular-nums`, damit hochzählende Zahlen nicht springen
- Größen (pt/px): Seitentitel 28 fett · Ring-Zahl 34 halbfett · Abschnitt 20 halbfett · Text 17 · Nebentext 15 · Klein 13 (Minimum)
- Zahlenformat: Tausenderpunkt und Komma (`Intl.NumberFormat('de-DE')`), z. B. „1.240 kcal“, „0,5 Portionen“

### 9.4 Formen, Abstände, Touch
- Radien: Karten 16 · Buttons und Eingabefelder 12 · Chips voll rund · Bottom-Sheets 20 (nur oben)
- Abstandsraster 4 px: 4 / 8 / 12 / 16 / 24 / 32; Seitenrand 16
- Touch-Ziele mindestens 44 × 44 px; wichtige Bedienelemente in der unteren Bildschirmhälfte (einhändig)
- Schatten nur hell und sehr dezent (Karten), im Dunkelmodus keine Schatten, dort heben sich Flächen über die hellere Farbe ab
- `safe-area-inset-*` für Notch, Dynamic Island und Home-Indikator (Kopfzeile, Tab-Leiste, Sheets)

### 9.5 Icons
- Gefüllte Icons in farbigen Kreisen (36–40 px), Icon selbst 20 px in der dunklen Stufe derselben Farbe
- Icon-Set: Phosphor Icons (`@phosphor-icons/react`, MIT-Lizenz), Stil `fill`; nur genutzte Icons importieren
- Zuordnung (Vorschlag): Frühstück Sonnenaufgang · Mittagessen Schüssel · Abendessen Mond · Snacks Keks · Sport Fußball/Hantel · Gewicht Waage · Rezepte Buch · Fortschritt Diagrammlinie · Mehr drei Punkte
- Keine Emojis in der Oberfläche

### 9.6 Bildschirme im Detail

**Navigation (alle Seiten):** Tab-Leiste unten: **Heute · Rezepte · Fortschritt · Mehr · [+]**. Das „+“ sitzt ganz rechts in der Tab-Leiste, ist gleich groß wie die anderen Tabs und hebt sich nur durch eine gefüllte Koralle-Fläche ab. Kein schwebender Button. Tipp auf „+“ öffnet das **Schnellmenü** als Bottom-Sheet: Lebensmittel · Scannen · Quick-Add · Sport · Gewicht. Die Mahlzeit wird nach Uhrzeit vorausgewählt (Frühstück bis 10:30, Mittag bis 15:00, Abend bis 21:00, danach Snacks; Grenzen in den Einstellungen änderbar) und lässt sich oben im Sheet wechseln.

**Heute** (von oben nach unten):
1. Kopfzeile: „Heute“ groß, daneben Datum mit ‹ › zum Blättern; Wischen nach links/rechts wechselt den Tag, Tipp aufs Datum öffnet einen Kalender (Nachtragen)
2. **Kalorienring** (ca. 180 px), in der Mitte die Zahl „übrig“ und darunter „kcal übrig“. Darunter eine Zeile: Ziel · Gegessen · Sport (+ Gutschrift in `--sport`).
   - Gegessenes füllt den Ring auf. Solange gegessen ≤ Ziel: Ring **grün**.
   - Über dem Ziel: Ring komplett in **Beere**, Mitte zeigt „+120“ und „über Ziel“, darunter ein kurzer, neutraler Hinweis (z. B. „Kein Problem, morgen geht’s normal weiter.“). Farbe nie allein: der Text sagt es immer mit.
3. **Makrobalken:** vier schmale Balken (Protein, Fett, KH, Ballaststoffe) untereinander, Name links, „98 / 150 g“ rechts, Balken in Makrofarbe. Bei Protein und Ballaststoffen ist Erreichen gut → kleiner Haken; bei Fett/KH zeigt ein dunklerer Abschnitt den Überschuss.
4. **Mahlzeiten-Karten:** Icon im Farbkreis, Name, „520 kcal“ bzw. „noch 820 kcal“ (Slot-Rest), rechts „+“ in Koralle. Tipp auf die Karte klappt die Einträge auf (Wischen nach links: löschen, lange drücken: kopieren/als Mahlzeit speichern). Chip „Vorschläge“ erscheint, wenn noch Slot-Rest offen ist.
5. **Sport-Karte** (Einträge des Tages, Gutschrift) und **Gewicht-Karte** (Schnelleingabe, Trend-Veränderung zur Vorwoche), beide kompakt
6. Banner oben (nur bei Bedarf): Backup-Erinnerung (Bernstein), Wochen-Check-in fällig (Koralle)

**Hinzufügen / Suche:** Vollbild mit Suchfeld oben (Fokus sofort, Tastatur offen), Scanner-Symbol im Suchfeld, Reiter Zuletzt · Häufig · Rezepte · Vorlagen. Ergebnisse als Liste mit Name, Marke/Quelle, kcal pro 100 g bzw. Portion.

**Mengenauswahl (Bottom-Sheet):** fährt bis zur halben Höhe hoch, Liste bleibt dahinter sichtbar. Inhalt: Name und Marke, Mengenfeld mit Zahlenblock (`inputmode="decimal"`), Portions-Chips (100 g · 1 Stück · 1 Scheibe …), Live-Vorschau kcal + vier Mini-Makrobalken, Mahlzeit-Auswahl, großer Button „Hinzufügen“ in Koralle. Nach unten wischen schließt.

**Barcode-Scanner:** Vollbild-Kamera, Scanrahmen mit Ecken in Koralle, Link „EAN eingeben“. Treffer → direkt die Mengenauswahl; kein Treffer → Angebot „Als eigenes Lebensmittel anlegen“.

**Rezepte:** Kartenliste mit Name, kcal und Protein pro Portion, Tag-Chips; Suche und Tag-Filter oben. Rezept-Detail mit Zutatenliste, Nährwerten, Zubereitung, Button „Eintragen“.

**Fortschritt:** Zeitraum-Umschalter 1 W · 1 M · 3 M · 1 J. Gewicht: Rohwerte als graue Punkte, Trend als Koralle-Linie. kcal vs. Ziel: Balken grün bzw. Beere, Ziel als gestrichelte Linie. Makros in den Makrofarben. Mikros als waagerechte Balken in % der Referenz. Logtreue als sieben Punkte („5 von 7 Tagen protokolliert“).

**Wochen-Check-in:** Bottom-Sheet: alter Wert → neuer Wert (groß), kurze Begründung, Buttons „Übernehmen“ und „Alten Wert behalten“.

**Mehr:** gruppierte Liste im iOS-Stil: Profil & Ziele, Makros, Mahlzeiten-Verteilung, Sport-Gutschrift, Ausschlussliste, Mikros, Gemini, Backup & Import, Speicherstatus, Quellen.

**Leere Zustände:** freundliche Einladung mit Icon und einem Button, z. B. „Noch nichts gefrühstückt? Trag dein erstes Essen ein.“

### 9.7 Animation und Feedback (lebendig)
- Kalorienring füllt sich animiert (ca. 600 ms, federnd), die Zahl in der Mitte zählt hoch bzw. runter
- Nach dem Eintragen: Sheet schließt, ein kleiner „+420“-Chip fliegt von der Mahlzeit zum Ring, die Mahlzeiten-Karte pulsiert kurz
- Mahlzeiten-Ziel erreicht: kurze Haken-Animation im Icon-Kreis
- Farbwechsel des Rings (Grün → Beere) als weiche Überblendung
- Wochen-Check-in mit sinkendem Trend: kleine Konfetti-Animation (sparsam, maximal einmal pro Woche)
- Bottom-Sheets und Seitenwechsel mit Federanimation; Bibliothek: `motion` (ehemals Framer Motion, MIT) oder reine CSS-Transitions
- **Vibration:** Safari auf dem iPhone unterstützt die Vibration-API nicht. Haptik daher nur als optionale Ergänzung, falls sich ein zuverlässiger Weg findet; die App darf sich nie darauf verlassen.
- `prefers-reduced-motion` respektieren: dann nur Überblendungen, kein Fliegen, kein Konfetti

### 9.8 Texte und Ton
- Du-Form, kurz, ermutigend, keine Schuldzuweisung („über Ziel“, nicht „zu viel gegessen“)
- Buttons mit Verb: „Hinzufügen“, „Übernehmen“, „Als Rezept speichern“
- Fehler: was ist passiert, was jetzt? („Kein Produkt zu diesem Barcode gefunden. Leg es als eigenes Lebensmittel an.“)

### 9.9 App-Icon und Start
- Icon: Koralle-Fläche, darauf ein weißer Kreis (Teller/Ring) mit einer „Biss“-Kerbe oben rechts → „Happen“. Ohne Text, ohne Verlauf.
- Dateien: `apple-touch-icon` 180 × 180, Manifest-Icons 192 und 512 (inkl. `maskable`)
- `theme-color` je Modus per `<meta name="theme-color" media="(prefers-color-scheme: …)">`, `background_color` = `--bg`
- Startbildschirm schlicht: Hintergrund `--bg`, Icon mittig

### 9.10 Barrierefreiheit
- Kontraste nach WCAG AA (Text 4,5:1, Grafiken 3:1), mit einem Test (z. B. axe) prüfen
- Bedeutung nie nur über Farbe (Ring über Ziel: immer „+120 über Ziel“ als Text)
- VoiceOver-Beschriftungen für Ring, Balken und Icon-Buttons („Kalorien: 1.240 übrig von 2.735“)
- Textgrößen in `rem`, damit die Systemschriftgröße wirkt; Layout bei 130 % Schrift prüfen

## 10. Umsetzungsphasen für Claude Code

Jede Phase mit Tests abschließen und auf dem iPhone (installierte Web-App) prüfen.

| Phase | Inhalt | Ergebnis |
|---|---|---|
| 0 | Projekt-Setup: Vite + React + TS, vite-plugin-pwa, Dexie, Vitest, Deployment auf GitHub/Cloudflare Pages. **Design-Grundlage:** Tokens (9.2–9.4) für hell/dunkel, Grundkomponenten (Karte, Kalorienring, Makrobalken, Bottom-Sheet, Tab-Leiste mit „+“), App-Icon und Manifest (9.9) | leere App „Happen“ installierbar auf dem iPhone, Hell/Dunkel funktioniert |
| 1 | Profil, BMR/PAL/Tagesziel (4.1–4.3), BLS-Import-Skript + Suche, Tagebuch mit 4 Mahlzeiten, eigene Lebensmittel, Nachtragen | Grundtracking funktioniert |
| 2 | Backup-Export/Import, `persist()`, Backup-Erinnerung, Quellen-Seite | Daten sind sicher |
| 3 | Sport mit Compendium-Katalog, Netto-Berechnung, Gutschrift-Regler, Trainingsvorlagen | Sport wird verrechnet |
| 4 | Gewicht + Trend, Körpermaße, Diagramme, Logtreue | Fortschritt sichtbar |
| 5 | Schnelles Erfassen: Barcode + Open Food Facts, zuletzt/häufig, Kopieren, Quick-Add, Vorlagen, Portionsgrößen | Eintragen in Sekunden |
| 6 | Rezepte manuell, Rezeptnährwerte, Einheitentabelle, Rezept eintragen | Rezepte nutzbar |
| 7 | Makroziele, Mikronährstoffe + DGE-Referenzwerte | Nährstoffqualität sichtbar |
| 8 | Vorschläge ohne KI (6.1–6.3), Ausschlussliste | Vorschläge je Mahlzeit |
| 9 | Lernender Verbrauch + Wochen-Check-in (sinnvoll, sobald 2–3 Wochen Daten vorliegen) | Ziel passt sich an |
| 10 | Gemini-Rezeptvorschläge (6.4), Zuordnungsgedächtnis | neue Rezepte auf Knopfdruck |

## 11. Vor bzw. während der Umsetzung prüfen

- [ ] BLS 4.0: Nutzungsbedingungen, Namensnennung und Dateiformat auf blsdb.de
- [ ] Open Food Facts: aktuelle API-Doku (v3), CORS und App-Kennung aus dem Browser, Rate-Limits
- [ ] Compendium-Codes und MET-Werte für den Startkatalog auf pacompendium.com
- [ ] DGE-Referenzwerte für die gewählten Mikronährstoffe
- [ ] Einheitentabelle (EL/TL/Prise/Stück …) mit verlässlichen Grammwerten
- [ ] Gemini: aktuelles kostenloses Modell und Tageslimit in Google AI Studio; Aufruf aus dem Browser mit `@google/genai`
- [ ] `barcode-detector` auf dem iPhone in der installierten Web-App testen (Kamerazugriff)
- [ ] Farbkontraste der Tokens (9.2) in hell und dunkel nachmessen
- [ ] Phosphor-Icons: passende Icons für Mahlzeiten, Sport und Gewicht auswählen
- [ ] Animationen auf dem iPhone flüssig? Ggf. reduzieren (ältere Geräte, Stromsparmodus)

## 12. Hinweise für Claude Code (in `CLAUDE.md` übernehmen)

- Oberfläche komplett Deutsch, metrische Einheiten, Komma als Dezimaltrenner in der Anzeige
- Alle Berechnungen als reine Funktionen in `src/lib/calc/` mit Vitest-Tests (Beispielwerte aus diesem Konzept als Testfälle)
- Datenzugriff nur über `src/db/` (Dexie), nie direkt aus Komponenten
- Keine Geheimnisse im Repository (Gemini-Schlüssel nur zur Laufzeit in IndexedDB)
- Keine externen Aufrufe außer Open Food Facts und Gemini; alles andere offline
- Mobile-first fürs iPhone, große Touch-Ziele, Safe-Area beachten
- Design nach Abschnitt 9: Farben, Abstände und Radien nur über die Tokens in `src/styles/tokens.css`, keine Hex-Werte in Komponenten
- Kalorienring grün bis zum Ziel, Beere darüber; Rot nur für technische Fehler
- Animationen immer mit `prefers-reduced-motion`-Fallback

## Quellen

- Mifflin-St Jeor / Vergleich der BMR-Formeln: Frankenfield et al. 2005 (J Am Diet Assoc); Frankenfield 2013 (PubMed 23631843)
- DGE: FAQ Energie 2015 (PAL-Werte, Ruheenergieverbrauch)
- AWMF S3-Leitlinie Prävention und Therapie der Adipositas, Okt. 2024 (Reg.-Nr. 050-001)
- Helms et al. 2014 (Abnahmetempo 0,5–1 %/Woche); ISSN Position Stand Protein 2017
- Herrmann et al. 2024, 2024 Adult Compendium of Physical Activities; pacompendium.com (Nutzungsbedingungen)
- Careau et al. 2021, Riou et al. 2015 (Kompensation von Sportkalorien)
- Hall 2008, Hall et al. 2012 (Energiedichte, 3.500-kcal-Regel)
- MacroFactor: Expenditure V3 (Prinzip lernender Verbrauch)
- Raber et al. 2021 (Selbstbeobachtung und Gewichtsverlust)
- BLS 4.0: blsdb.de, heise online (Freigabe Dez. 2025)
- Open Food Facts API-Dokumentation
- WebKit Blog (Speicher-Richtlinien), firt.dev (PWA auf iOS), `barcode-detector` (npm)
- Ausführliche Recherche mit Links: „Kalorienzähler PWA Konzept.md“
