import { readFile } from 'node:fs/promises';
import path from 'node:path';

const assets: Record<string, { load: () => Promise<Buffer>; type: string }> = {
  'worker.min.js': {
    load: () => readFile(path.join(process.cwd(), 'node_modules/tesseract.js/dist/worker.min.js')),
    type: 'application/javascript',
  },
  'tesseract-core-lstm.wasm.js': {
    load: () => readFile(path.join(process.cwd(), 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js')),
    type: 'application/javascript',
  },
  'eng.traineddata.gz': {
    load: () => readFile(path.join(process.cwd(), 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')),
    type: 'application/octet-stream',
  },
};

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  const entry = Object.hasOwn(assets, asset) ? assets[asset] : undefined;
  if (!entry) return new Response('Not found', { status: 404 });
  const bytes = await entry.load();
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': entry.type, 'Cache-Control': 'public, max-age=86400' },
  });
}
