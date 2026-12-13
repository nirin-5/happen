// Barcode-Erkennung mit barcode-detector (ZXing-C++/WASM). Wird erst beim Öffnen des Scanners geladen.
// Die .wasm-Datei liegt in der App (Vite-Asset) und wird vom Service Worker vorgeladen – kein CDN.
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
});

export interface BarcodeReader {
  detect: (source: HTMLVideoElement) => Promise<string[]>;
}

export function createBarcodeReader(): BarcodeReader {
  const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  return {
    detect: async (source) => (await detector.detect(source)).map((b) => b.rawValue),
  };
}
