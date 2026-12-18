export const money = (amount, currency) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(amount);

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
const hasColumn = (layout, key) => layout.columns.some((column) => column.key === key);
const numericValue = (value) => Number(value) || 0;

function lineAdjustment(item, layout, key, base) {
  const column = layout.columns.find((entry) => entry.key === key);
  if (!column) return 0;
  const value = numericValue(item[key]);
  return column.label.includes('%') ? round(base * value / 100) : round(value);
}

function lineBeforeTax(item, layout) {
  const base = round(numericValue(item.quantity) * numericValue(item.rate));
  return round(base - lineAdjustment(item, layout, 'lineDiscount', base));
}

const taxColumnKeys = ['lineTax', 'lineCgst', 'lineSgst', 'lineIgst'];
const lineTaxAmount = (item, layout, base) => taxColumnKeys.reduce((total, key) => total + lineAdjustment(item, layout, key, base), 0);

function hasTaxSummary(layout) {
  return layout.summaries.some((summary) => summary.kind === 'taxTotal' || summary.kind === 'add' && /\b(?:[csiu]?gst|vat|tax)\b/i.test(summary.label));
}

export function invoiceLineAmount(item, layout) {
  if (hasColumn(layout, 'basic')) {
    const basic = round(item.basic);
    return round(basic + lineTaxAmount(item, layout, basic));
  }
  if (!hasColumn(layout, 'quantity') || !hasColumn(layout, 'rate')) return round(item.amount);
  const base = lineBeforeTax(item, layout);
  return hasTaxSummary(layout) ? base : round(base + lineTaxAmount(item, layout, base));
}

export function invoiceTotal(items, layout) {
  return round(items.reduce((sum, item) => sum + invoiceLineAmount(item, layout), 0));
}

export function invoiceAdjustments(layout) {
  return layout.summaries.filter((summary) => ['add', 'subtract', 'paid'].includes(summary.kind));
}

export function invoiceSummaryValue(summary, invoice, layout) {
  const subtotal = invoiceTotal(invoice.items, layout);
  const value = numericValue(invoice.values[summary.key] ?? summary.percent ?? 0);
  if (['add', 'subtract', 'paid'].includes(summary.kind)) {
    if (summary.percent == null && !invoice.values[summary.key] && summary.kind === 'add') {
      const taxKey = /\bcgst\b/i.test(summary.label) ? 'lineCgst' : /\b(?:sgst|utgst)\b/i.test(summary.label) ? 'lineSgst' : /\bigst\b/i.test(summary.label) ? 'lineIgst' : /\b(?:gst|vat|tax)\b/i.test(summary.label) ? 'lineTax' : null;
      if (taxKey && hasColumn(layout, taxKey)) return round(invoice.items.reduce((sum, item) => sum + lineAdjustment(item, layout, taxKey, invoiceLineAmount(item, layout)), 0));
    }
    return summary.percent == null ? round(value) : round(subtotal * value / 100);
  }
  const adjustments = invoiceAdjustments(layout);
  const taxes = adjustments.filter((item) => /\b(?:[csiu]?gst|vat|tax)\b/i.test(item.label));
  const tax = taxes.reduce((sum, item) => sum + invoiceSummaryValue(item, invoice, layout), 0);
  if (summary.kind === 'taxTotal') return round(taxes.length ? tax : invoice.items.reduce((sum, item) => sum + lineTaxAmount(item, layout, invoiceLineAmount(item, layout)), 0));
  if (summary.kind === 'subtotal') return subtotal;
  const grandTotal = invoiceGrandTotal(invoice, layout);
  if (summary.kind === 'balance') return round(grandTotal - adjustments.filter((item) => item.kind === 'paid').reduce((sum, item) => sum + invoiceSummaryValue(item, invoice, layout), 0));
  return grandTotal;
}

export function invoiceGrandTotal(invoice, layout) {
  const subtotal = invoiceTotal(invoice.items, layout);
  const adjustments = invoiceAdjustments(layout);
  const adjusted = adjustments.reduce((total, summary) => {
    if (summary.kind === 'paid') return total;
    const value = invoiceSummaryValue(summary, invoice, layout);
    return summary.kind === 'subtract' ? total - value : total + value;
  }, subtotal);
  const totalTax = layout.summaries.find((summary) => summary.kind === 'taxTotal');
  const hasIndividualTax = adjustments.some((summary) => /\b(?:[csiu]?gst|vat|tax)\b/i.test(summary.label));
  return round(adjusted + (totalTax && !hasIndividualTax ? invoiceSummaryValue(totalTax, invoice, layout) : 0));
}

const smallNumbers = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function wholeNumberWords(number, indian) {
  if (number < 20) return smallNumbers[number];
  if (number < 100) return [tens[Math.floor(number / 10)], number % 10 ? smallNumbers[number % 10] : ''].filter(Boolean).join(' ');
  const denominations = indian ? [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']] : [[1000000000, 'Billion'], [1000000, 'Million'], [1000, 'Thousand'], [100, 'Hundred']];
  const [divisor, label] = denominations.find(([value]) => number >= value);
  return [wholeNumberWords(Math.floor(number / divisor), indian), label, number % divisor ? wholeNumberWords(number % divisor, indian) : ''].filter(Boolean).join(' ');
}

function amountWords(amount, currency) {
  const units = { INR: ['Rupees', 'Paise'], USD: ['Dollars', 'Cents'], EUR: ['Euros', 'Cents'], GBP: ['Pounds', 'Pence'] };
  const [main, fraction] = units[currency] || [currency, 'Cents'];
  const cents = Math.round(Math.abs(amount) * 100);
  return (amount < 0 ? 'Minus ' : '') + wholeNumberWords(Math.floor(cents / 100), currency === 'INR') + ' ' + main + (cents % 100 ? ' and ' + wholeNumberWords(cents % 100, currency === 'INR') + ' ' + fraction : '') + ' Only';
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not read the invoice template.'));
    image.src = source;
  });
}

function wrapText(context, text, width) {
  const lines = [];
  for (const paragraph of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (line && context.measureText(line + ' ' + word).width > width) {
        lines.push(line);
        line = '';
      }
      if (context.measureText(word).width > width) {
        if (line) lines.push(line);
        line = '';
        for (const character of word) {
          if (line && context.measureText(line + character).width > width) {
            lines.push(line);
            line = '';
          }
          line += character;
        }
      } else line = line ? line + ' ' + word : word;
    }
    lines.push(line);
  }
  return lines;
}

function labelWithValue(label, value) {
  return label + (value ? ': ' + value : ':');
}

async function renderTemplatePage(template, invoice, { startIndex = 0, untilFull = false, calculationLayout = template.layout, visibleSummaries } = {}) {
  const { width, height, layout } = template;
  if (!layout.table && !layout.fields.length && !layout.clientBlocks.length && !layout.summaries.length) {
    return { images: [template.image], consumed: 0 };
  }
  const image = await loadImage(template.image);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const pixelBox = (rect) => ({ x: rect.x * width, y: rect.y * height, w: rect.w * width, h: rect.h * height });
  const baseSize = width * 0.015;
  const textColor = '#172033';
  const table = layout.table ? pixelBox(layout.table) : null;
  const grid = layout.table?.grid;
  const gridRows = grid?.rows.map((y) => y * height) || [];
  const gridRowHeight = grid ? Math.min(...gridRows.slice(1).map((y, index) => y - gridRows[index])) : Infinity;
  const tablePad = grid ? 3 : Math.max(2, width * 0.004);
  const tableSize = Math.max(10, Math.min(baseSize, gridRowHeight / 1.7, (table?.h || height) / 2.5, ...layout.columns.map((column) => (column.right - column.x) * width / (column.key === 'purpose' ? 10 : 3.5))));
  const rowSpacing = tableSize * 1.3;
  const columns = layout.columns.map((column) => ({ ...column, x: column.x * width, w: (column.right - column.x) * width }));

  function clear(rect) {
    // Use a nearby sample color to preserve tinted cells and letterheads.
    const positions = [[0.04, 0.15], [0.5, 0.08], [0.96, 0.15], [0.04, 0.85], [0.96, 0.85]];
    const colors = positions.map(([x, y]) => Array.from(context.getImageData(Math.min(width - 1, Math.max(0, Math.floor(rect.x + rect.w * x))), Math.min(height - 1, Math.max(0, Math.floor(rect.y + rect.h * y))), 1, 1).data).slice(0, 3));
    const rgb = colors.sort((a, b) => a.reduce((s, v) => s + v, 0) - b.reduce((s, v) => s + v, 0))[3];
    context.fillStyle = 'rgb(' + rgb.join(',') + ')';
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  function block(rect, text, { bold = false, right = false, size = baseSize, center = false } = {}) {
    clear(rect);
    if (!text) return;
    const pad = Math.max(2, Math.min(tablePad, rect.h * 0.08, rect.w * 0.04));
    size = Math.min(size, (rect.h - pad * 2) / 1.12);
    let lines;
    do {
      context.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
      lines = wrapText(context, text, Math.max(1, rect.w - 2 * pad));
      if (lines.length * size * 1.16 <= rect.h - pad * 2) break;
      size -= 0.75;
    } while (size >= 6);
    if (size < 6) throw new Error('Some details are too long for the detected invoice layout. Shorten the field or upload a sample with more space.');
    context.fillStyle = textColor;
    context.textBaseline = 'top';
    context.textAlign = center ? 'center' : right ? 'right' : 'left';
    lines.forEach((line, index) => context.fillText(line, center ? rect.x + rect.w / 2 : right ? rect.x + rect.w - pad : rect.x + pad, rect.y + pad + index * size * 1.16));
    context.textAlign = 'left';
  }

  const displayMoney = (amount) => layout.plainAmounts ? new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) : money(amount, invoice.currency);
  const displayDate = (value, dateFormat) => {
    if (!value || dateFormat !== 'dd-MM-yy') return value || '';
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? match[3] + '-' + match[2] + '-' + match[1].slice(-2) : value;
  };

  function tableCells(item, index) {
    return columns.map((column) => {
      let value = item[column.key] ?? '';
      if (column.key === 'serial') value = String(index + 1);
      if (column.key === 'purpose') value = value || ' ';
      if (column.key === 'amount') value = displayMoney(invoiceLineAmount(item, calculationLayout));
      if (['rate', 'basic', ...taxColumnKeys].includes(column.key) && value !== '') value = displayMoney(numericValue(value));
      if (column.key === 'lineDate') value = displayDate(value, layout.plainAmounts ? 'dd-MM-yy' : undefined);
      context.font = tableSize + 'px Arial, sans-serif';
      return { ...column, lines: wrapText(context, value, Math.max(1, column.w - tablePad * 2)) };
    });
  }

  const pages = [[]];
  let used = 0;
  let consumed = 0;
  const maxLines = Math.max(1, Math.floor(((grid ? gridRowHeight : table?.h || height) - tablePad * 2) / rowSpacing));
  for (let index = startIndex; table && index < invoice.items.length; index++) {
    const item = invoice.items[index];
    const cells = tableCells(item, index);
    const lines = Math.max(...cells.map((cell) => cell.lines.length));
    const chunks = [];
    for (let start = 0; start < lines; start += maxLines) {
      const count = Math.min(maxLines, lines - start);
      const rowHeight = grid ? gridRowHeight : count * rowSpacing + tablePad * 2;
      chunks.push({ cells: cells.map((cell) => ({ ...cell, lines: cell.lines.slice(start, start + count) })), height: rowHeight });
    }
    // Carry an item intact onto the next source page when it will not fit here.
    // A single exceptionally long item may use additional copies of this page.
    if (untilFull && pages.at(-1).length && (grid ? pages.at(-1).length + chunks.length > gridRows.length - 1 : used + chunks.reduce((sum, chunk) => sum + chunk.height, 0) > table.h)) break;
    for (const chunk of chunks) {
      if ((grid ? pages.at(-1).length >= gridRows.length - 1 : used + chunk.height > table.h) && pages.at(-1).length) {
        pages.push([]);
        used = 0;
      }
      pages.at(-1).push(chunk);
      used += chunk.height;
    }
    consumed++;
    if (untilFull && pages.length > 1) break;
  }

  const images = pages.map((rows, index) => {
    context.drawImage(image, 0, 0, width, height);
    for (const field of layout.fields) {
      const value = displayDate(field.clientKey ? invoice.client?.[field.clientKey] : invoice.values[field.key], field.dateFormat);
      const display = field.prefix ? field.prefix + '-' + value : value;
      block(pixelBox(field.rect), field.valueOnly ? display : field.stacked ? [field.label, value].filter(Boolean).join('\n') : labelWithValue(field.label, value), { bold: !!field.prefix });
    }
    for (const clientBlock of layout.clientBlocks) {
      const client = invoice.client;
      const clientDetails = client ? ['company', 'name', 'address', 'city', 'email', 'phone'].filter((key) => client[key]).map((key) => {
        const label = clientBlock.labels?.[key];
        return label ? labelWithValue(label, client[key]) : client[key];
      }) : [];
      const extras = clientBlock.extras.map((field) => labelWithValue(field.label, invoice.values[field.key] || ''));
      const content = clientBlock.valueOnly ? (clientBlock.clientKeys.map((key) => client?.[key]).find(Boolean) || '') : [clientBlock.label, ...clientDetails, ...extras].join('\n');
      block(pixelBox(clientBlock.rect), content);
    }
    if (grid) grid.eraseRects.forEach((rect) => clear(pixelBox(rect)));
    else if (table) clear(table);
    context.fillStyle = textColor;
    context.font = tableSize + 'px Arial, sans-serif';
    context.textBaseline = 'top';
    let y = table?.y || 0;
    for (const [rowIndex, row] of rows.entries()) {
      if (grid) y = gridRows[rowIndex] + 1;
      for (const cell of row.cells) {
        const numeric = ['amount', 'basic', 'rate', 'quantity', ...taxColumnKeys, 'lineDiscount'].includes(cell.key);
        const centered = grid && ['serial', 'lineDate'].includes(cell.key);
        context.textAlign = centered ? 'center' : numeric ? 'right' : 'left';
        const x = centered ? cell.x + cell.w / 2 : numeric ? cell.x + cell.w - tablePad : cell.x + tablePad;
        cell.lines.forEach((line, lineIndex) => context.fillText(line, x, y + tablePad + lineIndex * rowSpacing, Math.max(1, cell.w - tablePad * 2)));
      }
      y += row.height;
      if (!grid) {
        context.strokeStyle = '#d8dee7';
        context.beginPath();
        context.moveTo(table.x, y);
        context.lineTo(table.x + table.w, y);
        context.stroke();
      }
    }
    context.textAlign = 'left';
    for (const summary of layout.summaries) {
      const rect = pixelBox(summary.rect);
      if (index !== pages.length - 1 || visibleSummaries && !visibleSummaries.has(summary.key)) {
        block(rect, '');
        continue;
      }
      const label = summary.percent == null ? summary.label : summary.label.replace(/\d+(?:\.\d+)?\s*%/, String(invoice.values[summary.key] ?? summary.percent) + '%');
      const value = summary.kind === 'words' ? amountWords(invoiceGrandTotal(invoice, calculationLayout), invoice.currency) : displayMoney(invoiceSummaryValue(summary, invoice, calculationLayout));
      if (summary.labelRect) block(pixelBox(summary.labelRect), label, { bold: true, center: true });
      block(rect, summary.valueOnly ? value : summary.stacked ? label + '\n' + value : labelWithValue(label, value), { bold: ['total', 'balance'].includes(summary.kind), right: summary.kind !== 'words' });
    }
    return canvas.toDataURL('image/png');
  });
  return { images, consumed };
}

export async function renderInvoice(template, invoice) {
  if (!template.pages) return (await renderTemplatePage(template, invoice)).images;
  const lastTable = template.pages.findLastIndex((page) => page.layout.table);
  const summaryPages = new Map();
  template.pages.forEach((page, index) => page.layout.summaries.forEach((summary) => summaryPages.set(summary.key, index)));
  const output = [];
  let startIndex = 0;
  for (const [index, page] of template.pages.entries()) {
    const result = await renderTemplatePage(page, invoice, {
      startIndex,
      untilFull: index < lastTable,
      calculationLayout: template.layout,
      visibleSummaries: new Set(page.layout.summaries.filter((summary) => summaryPages.get(summary.key) === index).map((summary) => summary.key)),
    });
    startIndex += result.consumed;
    output.push(...result.images.map((image) => ({ image, pageWidth: page.pageWidth, pageHeight: page.pageHeight })));
  }
  return output;
}
