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

## Datenquellen

- Bundeslebensmittelschlüssel (BLS) 4.0, Max Rubner-Institut, CC BY 4.0
- Open Food Facts (ODbL)
- 2024 Adult Compendium of Physical Activities
- DGE-Referenzwerte für die Nährstoffzufuhr
