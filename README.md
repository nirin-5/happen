# Happen

Persönliche Kalorienzähler-App als installierbare Web-App (PWA). Läuft komplett im Browser,
alle Daten bleiben auf dem Gerät (IndexedDB). Konzept: [KONZEPT.md](KONZEPT.md).

**App:** https://nirin-5.github.io/happen/ – auf dem iPhone in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

## Entwicklung

```bash
npm install
npm run dev        # Entwicklungsserver
npm test           # Tests (Vitest)
npm run build      # Produktions-Build
```

Jeder Push auf `main` wird per GitHub Actions gebaut, getestet und auf GitHub Pages veröffentlicht.

## Designs

Unter Mehr → Design stehen vier Designs zur Wahl, jeweils hell und dunkel (folgt dem Gerät):
**Kürbis** (Standard), **Emaille**, **Aubergine** und **Klassisch** (das ursprüngliche Design).
Alle Farben, Formen und Schriften kommen aus Tokens: `src/styles/tokens.css` (Klassisch) und
`src/styles/themes.css` (die übrigen). Schriften (Archivo, Bricolage Grotesque, Nunito, OFL 1.1) werden
mitgeliefert und nicht von fremden Servern geladen.

## Datenquellen

- Bundeslebensmittelschlüssel (BLS) 4.0, Max Rubner-Institut, CC BY 4.0
- Open Food Facts (ODbL)
- 2024 Adult Compendium of Physical Activities
- DGE-Referenzwerte für die Nährstoffzufuhr
- USDA National Nutrient Database for Standard Reference, Release 28 (Haushaltsmaße der Einheitentabelle, gemeinfrei)

## Rezeptideen mit Gemini (optional)

Unter Mehr → Gemini lässt sich ein eigener, kostenloser API-Schlüssel aus Google AI Studio eintragen. Er wird nur
im Browser (IndexedDB) gespeichert und nicht ins Backup übernommen. Gemini liefert pro Anfrage drei Rezeptideen
mit Name, Zutaten und Schritten; die Nährwerte berechnet Happen selbst aus dem BLS.

„Prüfen“ schickt jedem Flash-Modell eine kurze Testanfrage. Zur Wahl stehen danach nur Modelle, die mit dem
Schlüssel antworten. Zutaten lassen sich aus Ideen und Rezepten direkt auf die Ausschlussliste setzen.

Unter dem „+“ in der Tab-Leiste erstellt „Wochenplan“ für sieben Tage je gewählter Mahlzeit ein Rezept (eine
Anfrage pro Mahlzeit, zwei gleichzeitig). Der Plan wird lokal gespeichert und gehört zum Backup; einzelne Rezepte
lassen sich tauschen, eintragen oder als Rezept speichern.
Tage lassen sich schon beim Erstellen abwählen oder später streichen, etwa wenn man auswärts isst; sie bekommen
kein Rezept. Mit „Für 2 Tage“ reicht jedes Rezept für zwei freie Tage, und in der Rezeptansicht legt „Für mehrere
Tage nutzen“ weitere Reste-Tage fest. Die Mengen rechnet Happen dabei auf alle Tage des Rezepts um.
