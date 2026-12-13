// Quellen (2.7 D5): Nennung der Datenquellen mit Lizenzen, Methoden und Software.
import type { ReactNode } from 'react';
import { Page } from '../../components/Page';
import { ArrowSquareOut } from '../../components/icons';
import { ML_PER_EL, ML_PER_TL, UNIT_RULES } from '../../data/units';

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="link link--ext" target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowSquareOut size={14} aria-hidden />
      <span className="visually-hidden"> (öffnet eine externe Seite)</span>
    </a>
  );
}

function Source({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card source">
      <h2 className="source__title">{title}</h2>
      {children}
    </section>
  );
}

const METHODS: { topic: string; refs: string[] }[] = [
  {
    topic: 'Grundumsatz',
    refs: [
      'Mifflin MD, St Jeor ST et al. (1990): A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr 51:241–247',
      'Cunningham JJ (1980): A reanalysis of the factors influencing basal metabolic rate in normal adults. Am J Clin Nutr 33:2372–2374',
      'Frankenfield D, Roth-Yousey L, Compher C (2005): Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults. J Am Diet Assoc 105:775–789',
    ],
  },
  { topic: 'Aktivität (PAL)', refs: ['Deutsche Gesellschaft für Ernährung (DGE): Referenzwerte für die Energiezufuhr'] },
  {
    topic: 'Abnahmetempo und Defizit',
    refs: [
      'AWMF S3-Leitlinie Prävention und Therapie der Adipositas (2024), Reg.-Nr. 050-001',
      'Helms ER, Aragon AA, Fitschen PJ (2014): Evidence-based recommendations for natural bodybuilding contest preparation. J Int Soc Sports Nutr 11:20',
      'Hall KD (2008): What is the required energy deficit per unit weight loss? Int J Obes 32:573–576',
    ],
  },
  {
    topic: 'Lernender Verbrauch',
    refs: [
      'Eigene Umsetzung: Energiebilanz aus protokollierter Zufuhr und Gewichtstrend (7.700 kcal/kg), Fenster 2–4 Wochen, gedämpft (30 %, höchstens ±150 kcal pro Woche). Erste Woche nach Diätbeginn und Wochen mit mehr als 3 fehlenden Tagen ausgelassen; ein Tag gilt ab 50 % des Tagesziels als vollständig (Annahme).',
      'Hall KD, Sacks GM, Chandramohan D et al. (2011): Quantification of the effect of energy imbalance on bodyweight. Lancet 378:826–837',
      'Thomas DM, Martin CK, Lettieri S et al. (2013): Can a weight loss of one pound a week be achieved with a 3500-kcal deficit? Commentary on a commonly accepted rule. Int J Obes 37:1611–1613',
    ],
  },
  {
    topic: 'Protein',
    refs: ['Jäger R et al. (2017): International Society of Sports Nutrition Position Stand: protein and exercise. J Int Soc Sports Nutr 14:20'],
  },
  { topic: 'Ballaststoffe', refs: ['Deutsche Gesellschaft für Ernährung (DGE): Referenzwerte für die Nährstoffzufuhr – Ballaststoffe (Richtwert ≥ 30 g/Tag)'] },
  {
    topic: 'Mikronährstoffe',
    refs: [
      'Deutsche Gesellschaft für Ernährung (DGE): Referenzwerte für die Nährstoffzufuhr – Vitamine und Mineralstoffe, Erwachsene nach Geschlecht und Alter. Eisen für Frauen ab 51 Jahren: Wert nach der Menopause (Annahme). Zink nach Phytatzufuhr.',
    ],
  },
];

const SOFTWARE: [string, string][] = [
  ['React', 'MIT'],
  ['Dexie.js', 'Apache-2.0'],
  ['MiniSearch', 'MIT'],
  ['Motion', 'MIT'],
  ['wouter', 'Unlicense'],
  ['Phosphor Icons', 'MIT'],
  ['Workbox', 'MIT'],
  ['barcode-detector', 'MIT'],
  ['zxing-wasm', 'MIT'],
  ['ZXing-C++', 'Apache-2.0'],
  ['Google Gen AI SDK (@google/genai)', 'Apache-2.0'],
  ['Schrift Archivo (Omnibus-Type), Design „Kürbis“', 'SIL Open Font License 1.1'],
  ['Schrift Bricolage Grotesque (Mathieu Triay), Design „Emaille“', 'SIL Open Font License 1.1'],
  ['Schrift Nunito (Vernon Adams u. a.), Design „Aubergine“', 'SIL Open Font License 1.1'],
  ['Schriften über Fontsource, in der App mitgeliefert', 'MIT'],
];

export function SourcesScreen() {
  return (
    <Page title="Quellen" back="/mehr">
      <div className="stack">
        <Source title="Lebensmittel: Bundeslebensmittelschlüssel">
          <p className="source__cite">
            Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 — Deutsche Nährstoffdatenbank.
            Karlsruhe. DOI: 10.25826/Data20251217-134202-0
          </p>
          <p className="secondary">
            Lizenz: <Ext href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</Ext>. Für Happen umgewandelt:
            Auswahl von Nährstoffen, Einheiten vereinheitlicht, Werte auf vier signifikante Stellen gerundet. Fehlende Werte
            bleiben leer.
          </p>
          <p className="secondary">
            <Ext href="https://blsdb.de">blsdb.de</Ext>
          </p>
        </Source>

        <Source title="Markenprodukte: Open Food Facts">
          <p className="secondary">
            Produktdaten per Barcode von Open Food Facts, verfügbar unter der{' '}
            <Ext href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License (ODbL)</Ext>. Abgerufene Produkte
            werden auf deinem Gerät zwischengespeichert.
          </p>
          <p className="secondary">
            <Ext href="https://world.openfoodfacts.org">openfoodfacts.org</Ext>
          </p>
        </Source>

        <Source title="Sport: Compendium of Physical Activities">
          <p className="source__cite">
            Herrmann SD, Willis EA, Ainsworth BE et al. (2024): 2024 Adult Compendium of Physical Activities: A third update of
            the energy costs of human activities. J Sport Health Sci 13(1):6–12
          </p>
          <p className="secondary">
            MET-Werte unverändert übernommen. <Ext href="https://pacompendium.com">pacompendium.com</Ext>
          </p>
        </Source>

        <Source title="Rezepte: Einheiten in Gramm">
          <p className="source__cite">
            U.S. Department of Agriculture, Agricultural Research Service (2016): USDA National Nutrient Database for Standard
            Reference, Release 28 (Slightly revised). Nutrient Data Laboratory.
          </p>
          <p className="secondary">
            Gemeinfrei (U.S. Public Domain). Übernommen: Gewichte von Haushaltsmaßen (Esslöffel, Teelöffel, Stück). 1 EL = {ML_PER_EL} ml,
            1 TL = {ML_PER_TL} ml; eine Prise ist als 1/16 TL geschätzt. Päckchen- und Würfelgrößen sind übliche Handelsgrößen.
          </p>
          <details className="source__details">
            <summary>Einheitentabelle ansehen ({UNIT_RULES.length} Zutaten)</summary>
            <ul className="source__list">
              {UNIT_RULES.map((r) => (
                <li key={r.name}>
                  <strong>{r.name}</strong>: {r.source}
                </li>
              ))}
            </ul>
          </details>
          <p className="secondary">
            Heute als „SR Legacy“ in FoodData Central: <Ext href="https://fdc.nal.usda.gov">fdc.nal.usda.gov</Ext>
          </p>
        </Source>

        <Source title="Nährstoff-Referenzwerte">
          <p className="secondary">
            Deutsche Gesellschaft für Ernährung (DGE): Referenzwerte für die Nährstoffzufuhr. Stand der Übernahme: Dezember 2026.{' '}
            <Ext href="https://www.dge.de/wissenschaft/referenzwerte/">dge.de</Ext>
          </p>
        </Source>

        <Source title="Berechnungen">
          {METHODS.map((m) => (
            <div key={m.topic} className="source__group">
              <h3 className="source__subtitle">{m.topic}</h3>
              <ul className="source__list">
                {m.refs.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
          <p className="muted small">
            Alle Werte sind Schätzungen und ersetzen keine ärztliche oder ernährungsfachliche Beratung.
          </p>
        </Source>

        <Source title="Datenschutz">
          <p className="secondary">
            Alle Daten bleiben auf deinem Gerät. Happen hat keinen eigenen Server, kein Konto und keine Analyse. Ins Internet gehen
            nur der Barcode-Abruf bei Open Food Facts (gesendet wird nur die Barcode-Nummer) und, falls du einen eigenen Schlüssel
            einträgst, KI-Rezeptvorschläge über Google Gemini.
          </p>
        </Source>

        <Source title="Software">
          <ul className="source__list source__list--plain">
            {SOFTWARE.map(([name, license]) => (
              <li key={name}>
                {name} <span className="muted">({license})</span>
              </li>
            ))}
          </ul>
        </Source>
      </div>
    </Page>
  );
}
