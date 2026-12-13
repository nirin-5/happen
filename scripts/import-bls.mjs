// BLS 4.0 → public/data/bls-4.0.json
// Aufruf: npm run import-bls -- <BLS_4_0_2025_DE.zip | BLS_4_0_Daten_2025_DE.xlsx> [zieldatei.json]
// Quelle: https://blsdb.de → BLS-Daten → Download (CC BY 4.0, Max Rubner-Institut)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { unzipSync } from 'fflate';
import { buildBls } from './lib/bls-parse.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const input = process.argv[2];
if (!input) {
  console.error('Pfad zur BLS-Datei fehlt: npm run import-bls -- <datei.zip|datei.xlsx>');
  process.exit(1);
}

let xlsxBuffer = await readFile(input);
if (input.toLowerCase().endsWith('.zip')) {
  const files = unzipSync(new Uint8Array(xlsxBuffer));
  const entry = Object.keys(files).find((f) => /BLS_4_0_Daten.*\.xlsx$/i.test(basename(f)));
  if (!entry) throw new Error('Keine Datei „BLS_4_0_Daten_*.xlsx“ im ZIP gefunden: ' + Object.keys(files).join(', '));
  console.log('Lese', entry);
  xlsxBuffer = Buffer.from(files[entry]);
}

const wb = new ExcelJS.Workbook();
await wb.xlsx.load(xlsxBuffer);
const ws = wb.worksheets[0];
const rows = [];
ws.eachRow({ includeEmpty: false }, (row) => {
  // row.values ist 1-basiert
  rows.push(row.values.slice(1));
});
console.log(`${rows.length - 1} Zeilen, ${rows[0].length} Spalten`);

const { fields, units, foods, missingCodes } = buildBls(rows);
if (missingCodes.length) console.warn('Nicht gefundene Nährstoffspalten:', missingCodes.join(', '));

const out = {
  version: '4.0',
  source: 'Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 — Deutsche Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0',
  license: 'CC BY 4.0',
  fields,
  units,
  foods,
};
const target = process.argv[3] ? resolve(process.argv[3]) : join(root, 'public/data/bls-4.0.json');
await mkdir(dirname(target), { recursive: true });
const json = JSON.stringify(out);
await writeFile(target, json);
console.log(`✓ ${foods.length} Lebensmittel → ${target} (${(json.length / 1024 / 1024).toFixed(2)} MB)`);
