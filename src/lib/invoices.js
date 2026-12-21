import { analyzeInvoiceLayout, inferInvoiceContinuation } from './invoice-analysis.js';
import { renderInvoice, invoiceTotal, money, invoiceLineAmount, invoiceSummaryValue, invoiceGrandTotal, invoiceAdjustments } from './invoice-renderer.js';
export { renderInvoice, invoiceTotal, money, invoiceLineAmount, invoiceSummaryValue, invoiceGrandTotal, invoiceAdjustments };

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not read the invoice image.'));
    image.src = source;
  });
}

function pageTemplate(canvas, pageWidth, pageHeight) {
  return { image: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, pageWidth, pageHeight };
}

async function readSourcePages(file) {
  const pages = [];
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const original = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1600 / original.width });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const text = await page.getTextContent();
        const words = text.items.flatMap((item) => {
          if (!item.str?.trim()) return [];
          const transform = pdfjs.Util.transform(viewport.transform, item.transform);
          // Rotated stamps and watermarks are decoration, not invoice fields.
          if (Math.abs(transform[1]) > Math.abs(transform[0]) * 0.15) return [];
          const height = Math.max(1, Math.hypot(transform[2], transform[3]));
          const width = item.width * viewport.scale;
          context.font = height + 'px Arial';
          const pieces = [...item.str.matchAll(/\S+/g)];
          const measured = context.measureText(item.str).width || 1;
          return pieces.map((piece) => ({
            text: piece[0],
            x: transform[4] + width * context.measureText(item.str.slice(0, piece.index)).width / measured,
            y: transform[5] - height * 0.83,
            w: width * context.measureText(piece[0]).width / measured,
            h: height,
          }));
        });
        pages.push({ template: pageTemplate(canvas, original.width, original.height), words });
        page.cleanup();
      }
    } finally {
      await pdf.destroy();
    }
    return pages;
  }
  if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || /\.(?:png|jpe?g|webp)$/i.test(file.name)) {
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = Math.round(1600 * image.height / image.width);
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return [{ template: pageTemplate(canvas, 595.28, 595.28 * image.height / image.width), words: [] }];
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  throw new Error('Choose a PDF, PNG, JPEG or WebP invoice sample.');
}

async function contextFor(template) {
  const canvas = document.createElement('canvas');
  canvas.width = template.width;
  canvas.height = template.height;
  const context = canvas.getContext('2d');
  context.drawImage(await loadImage(template.image), 0, 0, canvas.width, canvas.height);
  return context;
}

function analyzeWords(template, words, context, options) {
  let layout = analyzeInvoiceLayout(words, template.width, template.height, context, options);
  if (options.partial && options.previousLayout) layout = inferInvoiceContinuation(layout, words, template.width, template.height, options.previousLayout);
  return { ...template, layout };
}

async function analyzeSourcePage(source, options) {
  const { template, words } = source;
  const context = await contextFor(template);
  let textError;
  let extracted;
  if (words.length) {
    try {
      extracted = analyzeWords(template, words, context, options);
      if (!options.partial || words.length >= 8 || extracted.layout.table) return extracted;
    } catch (error) {
      textError = error;
    }
  }
  try {
    const recognized = await analyzeStoredInvoice(template, context, options);
    // Do not discard a section already identified from the PDF text layer.
    if (extracted && (extracted.layout.clientBlocks.length && !recognized.layout.clientBlocks.length || extracted.layout.summaries.length > recognized.layout.summaries.length || extracted.layout.fields.length > recognized.layout.fields.length)) return extracted;
    return recognized;
  } catch (error) {
    if (extracted) return extracted;
    if (textError) throw textError;
    throw error;
  }
}

function mergePages(pages, name, kind) {
  const tablePages = pages.filter((page) => page.layout.table);
  if (!tablePages.length) throw new Error('Could not identify a line-item table anywhere in the uploaded pages.');
  const clientBlocks = pages.flatMap((page) => page.layout.clientBlocks);
  if (!clientBlocks.length) throw new Error('Could not identify a client or billing section anywhere in the uploaded pages.');
  const fields = [...new Map(pages.flatMap((page) => page.layout.fields).map((field) => [field.key, field])).values()];
  const columns = [...new Map(tablePages.flatMap((page) => page.layout.columns).map((column) => [column.key, column])).values()];
  const canonical = new Map();
  const usedKeys = new Set();
  const mergedPages = pages.map((page) => {
    const summaries = page.layout.summaries.map((summary) => {
      const base = summary.key.replace(/_\d+$/, '');
      const identity = base + ':' + summary.label.toLowerCase().replace(/\s+/g, ' ').trim();
      let shared = canonical.get(identity);
      if (!shared) {
        let key = summary.key;
        let index = 0;
        while (usedKeys.has(key)) key = base + '_page_' + ++index;
        shared = { ...summary, key };
        canonical.set(identity, shared);
        usedKeys.add(key);
      }
      return { ...summary, key: shared.key };
    });
    return { ...page, layout: { ...page.layout, summaries } };
  });
  const summaries = [...canonical.values()];
  if (!summaries.some((summary) => ['total', 'balance'].includes(summary.kind))) throw new Error(`Could not identify a total anywhere in the uploaded ${kind} pages.`);
  return {
    name,
    pages: mergedPages,
    layout: { version: 3, currency: tablePages[0].layout.currency, fields, clientBlocks, columns, summaries },
  };
}

export async function readInvoiceSample(input, onProgress, { kind = 'invoice' } = {}) {
  const files = Array.isArray(input) ? input : [input];
  if (!files.length) throw new Error(`Choose at least one ${kind} sample.`);
  const sources = [];
  for (const file of files) sources.push(...await readSourcePages(file));
  const name = files.length === 1 ? files[0].name : files.length + ' files · ' + files[0].name;
  if (sources.length === 1) {
    onProgress?.(1, 1);
    return { name, ...await analyzeSourcePage(sources[0], { partial: false, kind }) };
  }
  const pages = [];
  let previousLayout;
  for (const [index, source] of sources.entries()) {
    onProgress?.(index + 1, sources.length);
    const page = await analyzeSourcePage(source, { partial: true, previousLayout, kind });
    pages.push(page);
    if (page.layout.table) previousLayout = page.layout;
  }
  // Some mixed PDFs contain selectable headers and rasterized bill details.
  // Retry their missing sections with OCR only when the document as a whole
  // still lacks an essential invoice section.
  const hasTotal = (page) => page.layout.summaries.some((summary) => ['total', 'balance'].includes(summary.kind));
  const complete = () => pages.some((page) => page.layout.table) && pages.some((page) => page.layout.clientBlocks.length) && pages.some(hasTotal);
  if (!complete()) {
    let previousLayout;
    for (const [index, source] of sources.entries()) {
      const page = pages[index];
      const needsTable = !pages.some((entry) => entry.layout.table) && !page.layout.table;
      const needsClient = !pages.some((entry) => entry.layout.clientBlocks.length) && !page.layout.clientBlocks.length;
      const needsTotal = !pages.some(hasTotal) && !hasTotal(page);
      if (source.words.length && (needsTable || needsClient || needsTotal)) {
        onProgress?.(index + 1, sources.length);
        try {
          const recovered = await analyzeStoredInvoice(source.template, undefined, { partial: true, previousLayout, kind });
          if ((needsTable && recovered.layout.table || needsClient && recovered.layout.clientBlocks.length || needsTotal && hasTotal(recovered)) &&
            (!page.layout.table || recovered.layout.table) && (!page.layout.clientBlocks.length || recovered.layout.clientBlocks.length) && (!hasTotal(page) || hasTotal(recovered))) {
            pages[index] = recovered;
          }
        } catch {
          // Keep the previously extracted page and report the missing section below.
        }
      }
      if (pages[index].layout.table) previousLayout = pages[index].layout;
      if (complete()) break;
    }
  }
  // A table found during the OCR retry can also identify headerless pages that
  // follow it and were initially treated as supporting pages.
  previousLayout = undefined;
  for (const [index, page] of pages.entries()) {
    if (!page.layout.table && previousLayout && sources[index].words.length) {
      page.layout = inferInvoiceContinuation(page.layout, sources[index].words, page.width, page.height, previousLayout);
    }
    if (page.layout.table) previousLayout = page.layout;
  }
  return mergePages(pages, name, kind);
}
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('founderos-invoice-templates', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('templates');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function invoiceTemplateStorage(key, template) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('templates', template === undefined ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('templates');
      const request = template === undefined ? store.get(key) : store.put(template, key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function deleteWorkspaceTemplates(companyId) {
  const db = await database();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('templates', 'readwrite');
      const request = transaction.objectStore('templates').openKeyCursor();
      const prefixes = [`${companyId}:`, `quotations:${companyId}:`];
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && prefixes.some((prefix) => cursor.key.startsWith(prefix))) {
          transaction.objectStore('templates').delete(cursor.key);
        }
        cursor.continue();
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function analyzeStoredInvoice(template, suppliedContext, options = {}) {
  const context = suppliedContext || await contextFor(template);
  const { createWorker, PSM } = await import('tesseract.js');
  const assetPath = window.location.origin + '/api/invoice-ocr';
  const worker = await createWorker('eng', 1, {
    workerPath: assetPath + '/worker.min.js',
    corePath: assetPath + '/tesseract-core-lstm.wasm.js',
    langPath: assetPath,
    workerBlobURL: false,
    cacheMethod: 'none',
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    const { data } = await worker.recognize(template.image, {}, { blocks: true });
    const words = (data.blocks || []).flatMap((block) => block.paragraphs)
      .flatMap((paragraph) => paragraph.lines)
      .flatMap((line) => line.words)
      .map(({ text, bbox }) => ({ text, x: bbox.x0, y: bbox.y0, w: bbox.x1 - bbox.x0, h: bbox.y1 - bbox.y0 }));
    return analyzeWords(template, words, context, options);
  } finally {
    await worker.terminate();
  }
}

export async function createInvoicePdf(template, pages, number, kind = 'invoice') {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  for (const image of pages) {
    const source = typeof image === 'string' ? { image, pageWidth: template.pageWidth, pageHeight: template.pageHeight } : image;
    const png = await pdf.embedPng(source.image);
    const page = pdf.addPage([source.pageWidth, source.pageHeight]);
    page.drawImage(png, { x: 0, y: 0, width: source.pageWidth, height: source.pageHeight });
  }
  const bytes = await pdf.save();
  const filename = number.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 116) || kind;
  return new File([bytes], filename + '.pdf', { type: 'application/pdf' });
}

export function downloadInvoicePdf(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
