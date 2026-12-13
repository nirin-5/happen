// Bilder verkleinern, bevor sie gespeichert werden (Rezeptbilder von Gemini sind sonst über 1 MB groß).

/** Verkleinert eine data:-URL auf höchstens `max` Pixel Kantenlänge als JPEG; bei Fehlern unverändert */
export async function shrinkImage(src: string, max = 640, quality = 0.82): Promise<string> {
  if (typeof document === 'undefined') return src;
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0, w, h);
    const out = canvas.toDataURL('image/jpeg', quality);
    return out.length < src.length ? out : src;
  } catch {
    return src;
  }
}
