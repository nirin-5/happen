// UI-Prüfung: Screenshots (iPhone-Größe, hell/dunkel) + axe-Barrierefreiheitsprüfung.
// Voraussetzung: `npx vite preview --port 4173` läuft (Basis /happen/).
// Aufruf: node scripts/check-ui.mjs [szenario-datei.mjs]
// Ein Szenario exportiert `default` als Liste von { name, hash, setup?(page), action?(page) }.
// hash: null = auf der aktuellen Seite weitermachen (für zusammenhängende Abläufe).
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const axeSource = await readFile(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');
const base = process.env.HAPPEN_URL ?? 'http://localhost:4173/happen/';
const outDir = join(root, 'screenshots');
await mkdir(outDir, { recursive: true });

const scenarioFile = process.argv[2];
const scenarios = scenarioFile
  ? (await import(pathToFileURL(resolve(scenarioFile)).href)).default
  : [{ name: 'heute', hash: '#/' }];
const fontScale = Number(process.env.FONT_SCALE ?? '1');

const browser = await chromium.launch();
let violations = 0;
for (const scheme of ['light', 'dark']) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    colorScheme: scheme,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  for (const sc of scenarios) {
    if (sc.hash !== null) await page.goto(base + (sc.hash ?? '#/'));
    if (fontScale !== 1 && sc.hash !== null) await page.addStyleTag({ content: `html{font-size:${106.25 * fontScale}% !important}` });
    if (sc.setup) await sc.setup(page);
    await page.waitForTimeout(sc.wait ?? 900);
    if (sc.action) await sc.action(page);
    await page.waitForTimeout(sc.afterWait ?? 700);
    const file = join(outDir, `${sc.name}-${scheme}${fontScale !== 1 ? '-x' + fontScale : ''}.png`);
    await page.screenshot({ path: file, fullPage: sc.fullPage ?? false });
    await page.addScriptTag({ content: axeSource });
    const res = await page.evaluate(async () => {
      // eslint-disable-next-line no-undef
      const r = await axe.run(document, { resultTypes: ['violations'] });
      return r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary ?? '').split('\n').slice(1, 2).join('')),
      }));
    });
    violations += res.length;
    console.log(`\n[${scheme}] ${sc.name}: ${res.length ? res.length + ' axe-Verstöße' : 'axe ok'}`);
    for (const v of res) console.log(`  - ${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.join('\n    ')}`);
  }
  if (errors.length) console.log(`\n[${scheme}] Konsolenfehler:\n  ` + [...new Set(errors)].join('\n  '));
  await context.close();
}
await browser.close();
console.log(`\nScreenshots in ${outDir}; Verstöße gesamt: ${violations}`);
