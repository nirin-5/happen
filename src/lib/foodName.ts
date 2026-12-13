// Kern eines Lebensmittelnamens. BLS-Namen beginnen mit dem eigentlichen Lebensmittel; Zusätze stehen
// in Klammern, nach einem Komma oder nach „mit/in/aus …“ („Weiße Rüben gedünstet (mit Fett und Salz)“
// ist kein Salz, „Eistee mit Zitronengeschmack“ keine Zitrone).
export function nameHead(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .split(',')[0]
    .split(/\s(?:mit|in|im|aus|auf|und|für)\s/)[0]
    .replace(/\s+/g, ' ')
    .trim();
}
