const metadataPatterns = [
  ['number', /\b(?:invoice|bill|receipt)\s*(?:no\.?|number|#|id)\s*:?/gi, 'text'],
  ['dueDate', /\b(?:payment\s+due|due\s+date|pay\s+by)\s*:?/gi, 'date'],
  ['date', /\b(?:invoice\s+date|bill\s+date|date\s+of\s+issue|issued\s+on|date)\s*:?/gi, 'date'],
  ['poDate', /\b(?:p\.?\s*o\.?\s*date|purchase\s+order\s+date)\s*:?/gi, 'date'],
  ['po', /\b(?:p\.?\s*o\.?\s*(?:no\.?|number|#)|purchase\s+order(?:\s+(?:no\.?|number|#))?)\s*:?/gi, 'text'],
  ['reference', /\b(?:reference(?:\s+(?:no\.?|number|#))?|ref\.?\s*(?:no\.?|number|#))\s*:?/gi, 'text'],
  ['paymentTerms', /\b(?:payment\s+terms|terms\s+of\s+payment)\s*:?/gi, 'text'],
  ['placeOfSupply', /\b(?:place\s+of\s+supply|supply\s+state)\s*:?/gi, 'text'],
  ['project', /\b(?:project(?:\s+name)?|work\s+order(?:\s+no\.?)?)\s*:?/gi, 'text'],
  ['deliveryDate', /\b(?:delivery\s+date|dispatch\s+date)\s*:?/gi, 'date'],
  ['orderNumber', /\b(?:sales\s+order|order)\s*(?:no\.?|number|#|id)\s*:?/gi, 'text'],
  ['deliveryNote', /\b(?:delivery\s+note|delivery\s+challan)(?:\s*(?:no\.?|number|#))?\s*:?/gi, 'text'],
  ['ewayBill', /\b(?:e[ -]?way\s+bill)(?:\s*(?:no\.?|number|#))?\s*:?/gi, 'text'],
  ['dispatch', /\b(?:dispatched\s+through|dispatch\s+through|transport(?:er)?)\s*:?/gi, 'text'],
  ['salesperson', /\b(?:salesperson|sales\s+person|sales\s+rep)\s*:?/gi, 'text'],
];

const quotationFields = [
  ['number', /\b(?:quotation|quote|estimate|proposal)\s*(?:no\.?|number|#|id|ref\.?|reference)\s*:?/gi, 'text'],
  ['date', /\b(?:quotation|quote|estimate|proposal)\s+date\s*:?/gi, 'date'],
  ['validUntil', /\b(?:valid\s+(?:until|till|through|up\s+to)|validity\s+date|expir(?:y|ation)\s+date|expires\s+on)\s*:?/gi, 'date'],
  ['validity', /\b(?:valid\s+for|offer\s+validity|validity)\s*:?/gi, 'text'],
  ['subject', /\bsubject\s*:/gi, 'text'],
];

const quotationClients = [
  ['client', /\b(?:(?:prepared|quoted)\s+for|(?:quotation|quote|estimate|proposal)\s+(?:to|for)|attention\s+to|(?:prepared|addressed)\s+to)\s*:?/gi],
];

const quotationTotals = [
  ['total', /\b(?:(?:quotation|quote|estimate|proposal)\s+total|total\s+(?:quote|quotation)\s+(?:value|amount)|total\s+(?:investment|project\s+cost|estimated\s+cost))\s*:?/gi, 'total'],
];

const clientPatterns = [
  ['client', /\b(?:please\s+pay\s+to|payee(?:\s+name)?|bill(?:ed|ing)?\s+to|billing\s+address|invoice\s+to|customer\s+details|client\s+details|recipient\s+details|buyer\s+details|sold\s+to|name\s+of\s+(?:customer|client|buyer)|customer\s+name|client\s+name|buyer\s+name|customer|client|recipient|buyer)\s*:?|^\s*to\s*:/gi],
  ['shipping', /\b(?:ship(?:ped|ping)?\s+to|shipping\s+address|delivery\s+address|consignee)\s*:?/gi],
];

const columnPatterns = [
  ['purpose', /\b(?:purpose\s*\/\s*product|item\s+description|description\s+of\s+(?:goods|services|work)|description|particulars?|purpose|service\s+details|product\s+name|item\s+name|work\s+details|scope\s+of\s+work|items?|services?|products?|details)\b/gi],
  ['amount', /\b(?:invoice\s+(?:amount|amt\.?)|line\s+total|net\s+(?:amount|amt\.?)|taxable\s+value|taxable\s+amount|total\s+(?:amount|amt\.?)|amount|amt\.?|total|value|cost|charges|fees)\b/gi],
  ['basic', /\b(?:basic(?:\s+amount)?|base\s+amount)\b/gi],
  ['lineInvoiceNo', /\b(?:invoice|inv\.?)\s*(?:no\.?|number|#)\b/gi],
  ['lineDate', /\b(?:invoice\s+date|inv\.?\s*(?:dt\.?|date))\b/gi],
  ['lineProject', /\b(?:project(?:\s+name)?|job(?:\s+name)?)\b/gi],
  ['quantity', /\b(?:qty\.?|quantity|hours|days|units)\b/gi],
  ['rate', /\b(?:unit\s+price|unit\s+rate|price\s+per\s+unit|rate|price)\b/gi],
  ['serial', /\b(?:s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|serial\s+no\.?)\b|^\s*#/gi],
  ['code', /\b(?:hsn\s*\/?\s*sac|hsn|sac|sku|item\s+code|code)\b/gi],
  ['unit', /\b(?:uom|unit|per)\b/gi],
  ['lineCgst', /\b(?:cgst)(?:\s*%|\s+rate)?/gi],
  ['lineSgst', /\b(?:sgst|utgst)(?:\s*%|\s+rate)?/gi],
  ['lineIgst', /\b(?:igst)(?:\s*%|\s+rate)?/gi],
  ['lineTax', /\b(?:gst|vat|tax)(?:\s*%|\s+rate)?/gi],
  ['lineDiscount', /\b(?:discount|disc\.?)\s*%?/gi],
];

const totalPatterns = [
  ['words', /\b(?:amount\s+in\s+words|total\s+in\s+words|rupees\s+in\s+words)\s*:?/gi, 'words'],
  ['subtotal', /\b(?:sub\s*total|taxable\s+(?:value|amount)|total\s+before\s+tax)\s*:?/gi, 'subtotal'],
  ['tax', /\b(?:total\s+tax|tax\s+total)\s*:?/gi, 'taxTotal'],
  ['cgst', /\b(?:cgst|central\s+gst)(?:\s*[@(]?\s*\d+(?:\.\d+)?\s*%\)?)?\s*:?/gi, 'add'],
  ['sgst', /\b(?:sgst|state\s+gst|utgst)(?:\s*[@(]?\s*\d+(?:\.\d+)?\s*%\)?)?\s*:?/gi, 'add'],
  ['igst', /\b(?:igst|integrated\s+gst)(?:\s*[@(]?\s*\d+(?:\.\d+)?\s*%\)?)?\s*:?/gi, 'add'],
  ['gst', /\b(?:gst|vat|sales\s+tax|service\s+tax|tax)(?:\s*[@(]?\s*\d+(?:\.\d+)?\s*%\)?)?\s*:?/gi, 'add'],
  ['tds', /\b(?:less\s+)?tds(?:\s*[@(]?\s*\d+(?:\.\d+)?\s*%\)?)?\s*:?/gi, 'subtract'],
  ['discount', /\b(?:discount|less\s+discount)(?:\s*[@(]?\s*\d+(?:\.\d+)?\s*%\)?)?\s*:?/gi, 'subtract'],
  ['shipping', /\b(?:shipping(?:\s+charges)?|delivery\s+charges|freight|handling(?:\s+charges)?)\s*:?/gi, 'add'],
  ['rounding', /\b(?:round(?:ing|\s+off)|adjustment)\s*:?/gi, 'add'],
  ['paid', /\b(?:amount\s+paid|advance(?:\s+paid)?|payment\s+received)\s*:?/gi, 'paid'],
  ['balance', /\b(?:balance\s+due|amount\s+due|balance\s+payable)\s*:?/gi, 'balance'],
  ['total', /\b(?:grand\s+total|invoice\s+total|total\s+payable|total\s+amount|amount\s+payable|net\s+total|net\s+amount|invoice\s+amount|final\s+amount|net\s+payable|total)\s*:?/gi, 'total'],
];

export function groupInvoiceWords(words) {
  const rows = [];
  for (const word of [...words].filter((word) => word.text.trim() && word.w > 0 && word.h > 0).sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    const center = word.y + word.h / 2;
    const row = rows.findLast((candidate) => Math.abs(candidate.center - center) <= Math.max(3, Math.min(candidate.height, word.h) * 0.52));
    if (row) row.words.push(word);
    else rows.push({ center, height: word.h, words: [word] });
  }
  return rows.map((row) => {
    const sorted = row.words.sort((a, b) => a.x - b.x);
    let text = '';
    const positions = sorted.map((word) => {
      const start = text.length + (text ? 1 : 0);
      text += (text ? ' ' : '') + word.text;
      return { ...word, start, end: text.length };
    });
    return { text, words: positions, x: Math.min(...sorted.map((w) => w.x)), right: Math.max(...sorted.map((w) => w.x + w.w)), y: Math.min(...sorted.map((w) => w.y)), bottom: Math.max(...sorted.map((w) => w.y + w.h)), height: row.height };
  }).sort((a, b) => a.y - b.y);
}

function findMatches(row, patterns) {
  const hits = patterns.flatMap(([key, regex, kind]) => [...row.text.matchAll(regex)].map((match) => ({
    key, kind, label: match[0].trim().replace(/\s*:\s*$/, ''), start: match.index, end: match.index + match[0].length,
  }))).sort((a, b) => a.start - b.start || b.end - a.end);
  const result = [];
  for (const hit of hits) {
    if (result.some((other) => hit.start < other.end && hit.end > other.start)) continue;
    const words = row.words.filter((word) => word.start < hit.end && word.end > hit.start);
    if (!words.length) continue;
    const first = words[0], last = words.at(-1);
    result.push({ ...hit, x: first.x, right: last.x + last.w, row });
  }
  return result;
}

const numeric = /(?:[₹$€£]|\b(?:INR|USD|EUR|GBP)\b)?\s*-?\d[\d,. ]*(?:\.\d{1,2})?\s*(?:[₹$€£]|\b(?:INR|USD|EUR|GBP)\b)?\s*$/i;
const clientExtraPattern = /\b(?:gstin|gst\s*(?:no\.?|number)|pan(?:\s*no\.?)?|tax\s*id|vat\s*(?:no\.?|number))\s*:?/gi;
const currencyFrom = (text) => /₹|\bINR\b|\bRs\.?\s*\d/i.test(text) ? 'INR' : /€|\bEUR\b/i.test(text) ? 'EUR' : /£|\bGBP\b/i.test(text) ? 'GBP' : /\$|\bUSD\b/i.test(text) ? 'USD' : 'INR';

function normalize(box, width, height) {
  const x = Math.max(0, box.x), y = Math.max(0, box.y);
  const right = Math.min(width, box.right), bottom = Math.min(height, box.bottom);
  return { x: x / width, y: y / height, w: (right - x) / width, h: (bottom - y) / height };
}

export function analyzeInvoiceLayout(words, width, height, context, { partial = false, kind = 'invoice' } = {}) {
  const quotation = kind === 'quotation';
  const rows = groupInvoiceWords(words);
  if (!rows.length && partial) return { version: 1, currency: 'INR', fields: [], clientBlocks: [], table: null, columns: [], summaries: [] };
  if (rows.length < 3 && !partial) throw new Error(`The ${kind} text could not be read. Upload a clearer PDF or image.`);
  const typical = rows.map((row) => row.height).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  const margin = Math.max(3, typical * 0.22);
  const right = Math.min(width, Math.max(...rows.map((row) => row.right)) + margin);
  const headers = rows.map((row) => ({ row, columns: /^(?:amount\s+in\s+words|purpose\s+of\s+payment|remarks|grand\s+total|sub\s*total|total)\b/i.test(row.text) ? [] : findMatches(row, columnPatterns) }));
  const isTable = ({ columns }) => columns.some((hit) => hit.key === 'purpose') && columns.some((hit) => hit.key === 'amount') && columns.some((purpose) => purpose.key === 'purpose' && columns.some((amount) => amount.key === 'amount' && Math.abs(purpose.x - amount.x) > typical * 2));
  let tableHeader = headers.find(isTable);
  if (!tableHeader) {
    // Some service templates call the final amount Price or Rate.
    tableHeader = headers.map((entry) => {
      if (!entry.columns.some((hit) => hit.key === 'purpose') || entry.columns.some((hit) => ['quantity', 'amount'].includes(hit.key))) return entry;
      const rate = entry.columns.find((hit) => hit.key === 'rate');
      return rate ? { ...entry, columns: entry.columns.map((hit) => hit === rate ? { ...hit, key: 'amount' } : hit) } : entry;
    }).find(isTable);
  }
  if (!tableHeader) {
    // Some invoice headings wrap onto two adjacent text lines.
    for (let index = 0; index < headers.length - 1; index++) {
      const a = headers[index], b = headers[index + 1];
      if (b.row.y - a.row.bottom > typical * 1.4 || !a.columns.length || !b.columns.length) continue;
      const combined = {
        row: { x: Math.min(a.row.x, b.row.x), right: Math.max(a.row.right, b.row.right), y: a.row.y, bottom: b.row.bottom },
        columns: [...a.columns, ...b.columns].sort((left, right) => left.x - right.x),
      };
      if (isTable(combined)) { tableHeader = combined; break; }
    }
  }
  if (!tableHeader && !partial) throw new Error(`Could not identify the ${kind} line-item table. Upload a sample with readable description and amount headings.`);
  const header = tableHeader?.row;
  const columns = tableHeader?.columns.filter((hit, index, list) => list.findIndex((other) => other.key === hit.key) === index) || [];
  const bottomRows = header ? rows.filter((row) => row.y > header.bottom + margin) : rows;
  const summariesToFind = quotation ? [...quotationTotals, ...totalPatterns] : totalPatterns;
  const summaryMatches = bottomRows.flatMap((row) => findMatches(row, summariesToFind).filter((hit) => {
    const tail = row.text.slice(hit.end);
    return hit.kind === 'words' || ((numeric.test(tail) || !tail.trim()) && (hit.start === 0 || hit.x > width * 0.38));
  }));
  const grand = summaryMatches.find((hit) => hit.kind === 'total' || hit.kind === 'balance');
  if (!grand && !partial) throw new Error(`Could not identify the ${kind} total. Upload a sample with a readable total heading.`);
  const firstSummaryY = Math.min(height, ...summaryMatches.map((hit) => hit.row.y));
  const sectionEnd = header ? header.y : firstSummaryY;
  const topRows = rows.filter((row) => row.y < sectionEnd - margin);
  const paymentRequest = topRows.some((row) => /\bpayment\s+request\s+form\b/i.test(row.text));
  if (!quotation && paymentRequest && context && header && (grand || partial && summaryMatches.length)) {
    try {
      return analyzePaymentRequest({ rows, topRows, header, columns, summaryMatches, firstSummaryY, typical, margin, width, height, context });
    } catch (error) {
      // Continuation pages need not repeat the payee section or the full grid.
      if (!partial) throw error;
    }
  }
  let table = null;
  let tableColumns = [];
  if (header) {
    const candidates = bottomRows.filter((row) => row.y < firstSummaryY - margin);
    const amountColumn = columns.find((column) => column.key === 'amount');
    const lastItem = candidates.findLast((row) => row.words.some((word) => word.x + word.w >= amountColumn.x - typical && numeric.test(word.text)));
    const footer = candidates.find((row) => row.y > (lastItem?.bottom || header.bottom) && /^(?:page\s+\d|terms\b|notes?\b|thank\s+you|bank\s+details|payment\s+instructions)/i.test(row.text));
    const tableBottom = Math.min(firstSummaryY - margin, footer ? footer.y - margin : height - margin,
      summaryMatches.length ? height : Math.max((lastItem?.bottom || header.bottom) + typical * 2, header.bottom + typical * 5));
    const tableRows = candidates.filter((row) => row.y < tableBottom);
    const tableLeft = Math.min(header.x, ...tableRows.map((row) => row.x)) - margin;
    const tableRight = Math.max(header.right, ...tableRows.map((row) => row.right), columns.at(-1).right + margin);
    const tableTop = header.bottom + margin;
    if (tableBottom - tableTop >= typical * 0.8) {
      table = normalize({ x: tableLeft, y: tableTop, right: Math.min(right, tableRight + margin), bottom: tableBottom }, width, height);
      tableColumns = columns.map((column, index) => {
        const prev = columns[index - 1], next = columns[index + 1];
        const start = prev ? Math.max(prev.right + margin, (prev.right + column.x) / 2) : tableLeft;
        const end = next ? Math.max(column.right + margin, (column.right + next.x) / 2) : tableRight + margin;
        return { key: column.key, label: column.label, x: Math.max(table.x, start / width), right: Math.min(table.x + table.w, end / width) };
      });
    } else if (!partial) throw new Error('The line-item area is too small or unclear in the sample.');
  }
  const fieldsToFind = quotation ? [...quotationFields, ...metadataPatterns] : metadataPatterns;
  const clientsToFind = quotation ? [...quotationClients, ...clientPatterns] : clientPatterns;
  const metadataHits = topRows.flatMap((row) => findMatches(row, fieldsToFind));
  const clientHits = topRows.flatMap((row) => findMatches(row, clientsToFind).filter((hit) => {
    // Generic words also occur inside customer company names. Only read them
    // as headings when they are stand-alone or explicitly followed by a colon.
    if (/^(customer|client|recipient|buyer)$/i.test(hit.label)) {
      return row.text.trim().toLowerCase() === hit.label.toLowerCase() || /:\s*$/.test(row.text.slice(hit.start, hit.end));
    }
    return true;
  }));
  const markers = [...metadataHits, ...clientHits];
  if (!clientHits.length && !partial) throw new Error(quotation
    ? 'Could not identify the quotation recipient. Upload a sample with a readable Prepared For, Quote To or Client section.'
    : 'Could not identify the client or billing address. Upload a sample with a readable Bill To, Customer, Client or Buyer section.');

  function columnRight(hit) {
    const candidates = markers.filter((other) => other !== hit && other.x > hit.x + typical * 3 && other.row.y >= hit.row.y - typical && other.row.y < sectionEnd);
    return candidates.length ? Math.min(right, ...candidates.map((other) => other.x - margin * 2)) : right;
  }
  const fields = [];
  const seenFields = new Set();
  for (const hit of metadataHits) {
    if (seenFields.has(hit.key)) continue;
    const sameRow = markers.filter((other) => other.row === hit.row && other.x > hit.x);
    const endX = sameRow.length ? Math.min(...sameRow.map((other) => other.x)) - margin : columnRight(hit);
    const tail = hit.row.words.filter((word) => word.x >= hit.right - margin && word.x + word.w <= endX + margin && word.start >= hit.end);
    let endY = hit.row.bottom + margin;
    if (!tail.length) {
      const nextRow = topRows.find((row) => row.y > hit.row.bottom && row.y - hit.row.bottom < typical * 1.7 && row.words.some((word) => word.x >= hit.x - margin && word.x < endX));
      if (nextRow && !markers.some((other) => other.row === nextRow && other.x >= hit.x - margin && other.x < endX)) endY = nextRow.bottom + margin;
    }
    if (endX - hit.x < typical * 3) continue;
    fields.push({ key: hit.key, label: hit.label, type: hit.kind, rect: normalize({ x: hit.x - margin, y: hit.row.y - margin, right: endX, bottom: endY }, width, height), stacked: endY > hit.row.bottom + margin * 2 });
    seenFields.add(hit.key);
  }

  const clientBlocks = [];
  for (const hit of clientHits) {
    const endX = columnRight(hit);
    const stop = markers.filter((other) => other !== hit && other.row.y > hit.row.y + typical * 0.6 && other.x >= hit.x - margin && other.x < endX).sort((a, b) => a.row.y - b.row.y)[0];
    const stopY = Math.min(sectionEnd - margin * 2, stop ? stop.row.y - margin * 2 : sectionEnd - margin * 2);
    const content = topRows.filter((row) => row.y >= hit.row.y && row.y < stopY && row.words.some((word) => word.x >= hit.x - margin && word.x < endX));
    let lastY = hit.row.bottom;
    const clientWords = [];
    for (const row of content) {
      if (row.y - lastY > typical * 3) break;
      const rowWords = row.words.filter((word) => word.x >= hit.x - margin && word.x < endX);
      if (!rowWords.length) continue;
      clientWords.push(rowWords.map((word) => word.text).join(' '));
      lastY = Math.max(lastY, row.bottom);
    }
    const blockBottom = Math.min(stopY, Math.max(lastY + margin * 2, hit.row.y + typical * 5.5));
    const sampleText = clientWords.join('\n');
    const labels = Object.fromEntries([
      ['company', /\b(company(?:\s+name)?|business\s+name|organization)\s*:/i],
      ['name', /\b(contact\s+person|contact\s+name|name)\s*:/i],
      ['address', /\b(address)\s*:/i],
      ['city', /\b(city)\s*:/i],
      ['email', /\b(e-?mail(?:\s+address)?)\s*:/i],
      ['phone', /\b(phone(?:\s+no\.?)?|mobile(?:\s+no\.?)?|contact\s+number|tel\.?)\s*:/i],
    ].flatMap(([key, pattern]) => {
      const match = sampleText.match(pattern);
      return match ? [[key, match[1]]] : [];
    }));
    const extras = [...sampleText.matchAll(clientExtraPattern)].map((match) => ({ key: 'client_' + match[0].toLowerCase().replace(/[^a-z0-9]/g, ''), label: match[0].replace(/:$/, '').trim() }));
    if (endX - hit.x > typical * 4 && blockBottom > hit.row.y + typical) {
      clientBlocks.push({ key: hit.key, label: hit.label, rect: normalize({ x: hit.x - margin, y: hit.row.y - margin, right: endX, bottom: blockBottom }, width, height), labels, extras: [...new Map(extras.map((extra) => [extra.key, extra])).values()] });
    }
  }
  if (!clientBlocks.length && !partial) throw new Error('The client section is too small to fill automatically. Try a clearer sample.');

  const summaries = summaryMatches.map((hit, index) => {
    const next = summaryMatches.find((other) => other.row === hit.row && other.x > hit.x);
    let endX = next ? next.x - margin : hit.row.right + margin;
    let endY = hit.row.bottom + margin;
    let stacked = false;
    if (!hit.row.text.slice(hit.end).trim()) {
      const below = bottomRows.find((row) => row.y > hit.row.bottom && row.y - hit.row.bottom < typical * 1.7 && numeric.test(row.text) && row.x >= hit.x - typical);
      if (below && !summaryMatches.some((other) => other.row === below)) {
        endX = Math.max(endX, below.right + margin);
        endY = below.bottom + margin;
        stacked = true;
      }
    }
    const rate = hit.label.match(/(\d+(?:\.\d+)?)\s*%/);
    return {
      key: hit.key + '_' + index, label: hit.label, kind: hit.kind, percent: rate ? Number(rate[1]) : null, stacked,
      rect: normalize({ x: hit.x - margin, y: hit.row.y - margin, right: Math.min(right, Math.max(endX, hit.right + typical * 3)), bottom: endY }, width, height),
    };
  });
  const pageFields = partial && !table && !clientBlocks.length && !summaries.length
    ? fields.filter((field) => field.key === 'number' || /\b(?:invoice|bill|receipt|quotation|quote|estimate|proposal)\s+date\b/i.test(field.label))
    : fields;
  return { version: 1, currency: currencyFrom(rows.map((row) => row.text).join(' ')), fields: pageFields, clientBlocks, table, columns: tableColumns, summaries };
}

// A continuation page can contain item rows without repeating the table header.
export function inferInvoiceContinuation(layout, words, width, height, previousLayout) {
  if (layout.table || !previousLayout?.table) return layout;
  const purpose = previousLayout.columns.find((column) => column.key === 'purpose');
  const amount = previousLayout.columns.find((column) => column.key === 'amount');
  if (!purpose || !amount) return layout;
  const rows = groupInvoiceWords(words);
  const contentStart = Math.max(0, ...layout.fields.map((field) => (field.rect.y + field.rect.h) * height), ...layout.clientBlocks.map((block) => (block.rect.y + block.rect.h) * height));
  const contentEnd = Math.min(height, ...layout.summaries.map((summary) => summary.rect.y * height));
  const inColumn = (word, column) => word.x + word.w / 2 >= column.x * width && word.x + word.w / 2 <= column.right * width;
  const itemRows = rows.filter((row) => row.y >= contentStart && row.bottom < contentEnd &&
    row.words.some((word) => inColumn(word, purpose) && /[a-z]/i.test(word.text)) &&
    row.words.some((word) => inColumn(word, amount) && numeric.test(word.text)));
  if (!itemRows.length) return layout;
  const first = itemRows[0], last = itemRows.at(-1);
  const next = rows.find((row) => row.y > last.bottom && row.y < contentEnd);
  const margin = Math.max(3, first.height * 0.22);
  const bottom = Math.min(contentEnd - margin, next ? next.y - margin : height - margin,
    Math.max(last.bottom + first.height * 2, first.y + first.height * 5));
  const top = first.y - margin;
  if (bottom <= top) return layout;
  return {
    ...layout,
    plainAmounts: previousLayout.plainAmounts,
    columns: previousLayout.columns,
    table: { x: previousLayout.table.x, w: previousLayout.table.w, y: top / height, h: (bottom - top) / height },
  };
}

const paymentFieldPatterns = [
  ['payee', /\bplease\s+pay\s+to\b/gi, 'text'],
  ['clientCode', /\bclient\s+code\s*:?/gi, 'text'],
  ['bankName', /\bbank\s+name\s*:?/gi, 'text'],
  ['ifsc', /\bifsc\s+code\s*:?/gi, 'text'],
  ['accountNumber', /\b(?:a\s*\/\s*c|account)\s*(?:no\.?|number)\s*:?/gi, 'text'],
  ['mobile', /\b(?:mob\.?|mobile|phone)\s*(?:no\.?|number)\s*:?/gi, 'text'],
  ['time', /\btime\s*:?/gi, 'time'],
  ['date', /\bdate\s*:?/gi, 'date'],
  ['number', /^PR\s*[-–—]\s*/gi, 'text'],
  ['ledgerType', /\(\s*dr\s*\/\s*cr\s*\)/gi, 'text'],
  ['ledgerFigure', /\bin\s+figure\b/gi, 'number'],
  ['paymentPurpose', /\bpurpose\s+of\s+payment\b/gi, 'text'],
  ['remarks', /\bremarks(?:\s+if\s+any)?\b/gi, 'text'],
  ['paymentMode', /\bpayment\s+mode\b/gi, 'text'],
  ['neftDetail', /\bneft\s+detail(?:s)?\b/gi, 'text'],
  ['neftDate', /\bneft\s+date\b/gi, 'date'],
  ['preparedBy', /\bprepared\s+by\s*:?/gi, 'text'],
];

function pixelReader(context, width, height) {
  const { data } = context.getImageData(0, 0, width, height);
  return (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const index = (Math.floor(y) * width + Math.floor(x)) * 4;
    return data[index + 3] > 100 && data[index] + data[index + 1] + data[index + 2] < 410;
  };
}

function centers(values) {
  const groups = [];
  for (const value of values) {
    const last = groups.at(-1);
    if (last && value <= last.at(-1) + 2) last.push(value);
    else groups.push([value]);
  }
  return groups.map((group) => (group[0] + group.at(-1)) / 2);
}

function detectPaymentGrid(dark, header, columns, summaryY, typical, width, height, rows) {
  const top = Math.ceil(header.bottom + typical * 0.1);
  const bottom = Math.floor(summaryY - typical * 0.45);
  const vertical = [];
  for (let x = 0; x < width; x++) {
    let count = 0;
    for (let y = top; y < bottom; y++) if (dark(x, y)) count++;
    if (count / Math.max(1, bottom - top) > 0.68) vertical.push(x);
  }
  const borders = centers(vertical);
  if (borders.length < 3) return null;
  const left = borders[0], right = borders.at(-1);
  const horizontal = [];
  for (let y = Math.max(0, Math.floor(header.y - typical)); y < summaryY + typical * 0.4; y++) {
    let count = 0;
    for (let x = Math.ceil(left); x <= right; x++) if (dark(x, y)) count++;
    if (count / Math.max(1, right - left) > 0.8) horizontal.push(y);
  }
  const rules = centers(horizontal).filter((y) => y >= header.bottom - typical * 0.3 && y < summaryY);
  if (rules.length < 2) return null;
  const detectedColumns = columns.map((column) => {
    const index = borders.findIndex((border, index) => index < borders.length - 1 && column.x >= border - 2 && column.x < borders[index + 1]);
    return index < 0 ? null : { key: column.key, label: column.label, x: (borders[index] + 2) / width, right: (borders[index + 1] - 2) / width };
  });
  if (detectedColumns.some((column) => !column) || new Set(detectedColumns.map((column) => column.x)).size !== columns.length) return null;
  const gridTop = rules[0], gridBottom = rules.at(-1);
  const eraseRects = rows.flatMap((row) => row.words).filter((word) => word.y > gridTop && word.y + word.h < gridBottom && word.x > left && word.x + word.w < right).map((word) => normalize({ x: word.x - 2, y: word.y - 2, right: word.x + word.w + 2, bottom: word.y + word.h + 2 }, width, height));
  return {
    columns: detectedColumns,
    table: {
      ...normalize({ x: left + 1, y: gridTop + 1, right: right - 1, bottom: gridBottom - 1 }, width, height),
      grid: { rows: rules.map((y) => y / height), eraseRects, amountX: borders.at(-2) / width, amountRight: right / width },
    },
  };
}

function valueLine(dark, hit, endX, typical, width, height) {
  let best = null;
  const startX = Math.max(0, Math.ceil(hit.right + 3));
  const stopX = Math.min(width, Math.floor(endX));
  for (let y = Math.max(0, Math.floor(hit.row.y + typical * 0.45)); y <= Math.min(height - 1, Math.ceil(hit.row.bottom + typical * 0.7)); y++) {
    let start = null, last = null;
    for (let x = startX; x <= stopX; x++) {
      if (x < stopX && dark(x, y)) {
        if (start === null) start = x;
        last = x;
      } else if (start !== null && (x === stopX || x - last > 3)) {
        if (last - start >= typical * 2.2 && (!best || last - start > best.right - best.x)) best = { x: start, right: last, y };
        start = null;
        last = null;
      }
    }
  }
  if (!best) return null;
  return normalize({ x: best.x + 2, right: best.right - 2, y: Math.min(hit.row.y - 2, best.y - typical), bottom: best.y - 1 }, width, height);
}

function analyzePaymentRequest({ rows, topRows, header, columns, summaryMatches, firstSummaryY, typical, margin, width, height, context }) {
  const dark = pixelReader(context, width, height);
  const grid = detectPaymentGrid(dark, header, columns, firstSummaryY, typical, width, height, rows);
  if (!grid) throw new Error('The payment request form was recognized, but its table borders could not be located.');
  const bottomRows = rows.filter((row) => row.y > firstSummaryY);
  const fields = [];
  const clientBlocks = [];
  const hits = [...topRows, ...bottomRows].flatMap((row) => findMatches(row, paymentFieldPatterns)).filter((hit) => {
    // Dates and invoice numbers inside the line-item table are column fields.
    return hit.row.y < header.y || hit.row.y > firstSummaryY;
  });
  const rightEdge = Math.max(...rows.map((row) => row.right), (grid.table.x + grid.table.w) * width);
  const seen = new Set();
  for (const hit of hits) {
    let key = hit.key;
    if (key === 'bankName' && hit.row.y > header.y) key = 'paymentBank';
    if (key === 'date' && hit.row.y > header.y) continue;
    if (seen.has(key)) continue;
    const next = hits.find((other) => other.row === hit.row && other.x > hit.x);
    const endX = next ? next.x - margin : rightEdge;
    let rect = valueLine(dark, hit, endX, typical, width, height);
    if (key === 'number') {
      const row = hit.row;
      const original = row.words[0];
      rect = normalize({ x: original.x - 2, y: row.y - 2, right: original.x + original.w + typical * 1.1, bottom: row.bottom + 1 }, width, height);
    } else if (key === 'preparedBy') {
      const preceding = rows.filter((row) => row.y < hit.row.y && row.y > hit.row.y - typical * 4 && row.x < width * 0.3).at(-1);
      if (preceding) rect = normalize({ x: hit.x, y: preceding.y - 2, right: width * 0.24, bottom: preceding.bottom + 2 }, width, height);
    }
    if (!rect) {
      const last = hit.row.words.filter((word) => word.x >= hit.right - margin && word.x < endX).at(-1);
      rect = normalize({ x: hit.right + 2, y: hit.row.y - 2, right: Math.max(last ? last.x + last.w + margin : endX, hit.right + typical * 2), bottom: hit.row.bottom + 2 }, width, height);
    }
    if (rect.w <= 0 || rect.h <= 0) continue;
    seen.add(key);
    if (key === 'payee') {
      clientBlocks.push({ key, label: hit.label, rect, valueOnly: true, clientKeys: ['company', 'name'], extras: [] });
      continue;
    }
    const label = key === 'number' ? 'PR No' : key === 'paymentBank' ? 'Payment Bank Name' : key === 'ledgerType' ? 'Ledger Balance (Dr/Cr)' : key === 'ledgerFigure' ? 'Ledger Balance In Figure' : hit.label;
    fields.push({
      key, label, type: hit.kind, rect, valueOnly: true,
      ...(key === 'mobile' ? { clientKey: 'phone' } : {}),
      ...(key === 'number' ? { prefix: 'PR' } : {}),
      ...(hit.kind === 'date' ? { dateFormat: 'dd-MM-yy' } : {}),
      ...(key === 'ledgerType' ? { options: ['Dr', 'Cr'] } : {}),
      ...(key === 'paymentMode' ? { options: ['Cheque', 'Online', 'Cash'] } : {}),
    });
  }
  if (!clientBlocks.length) throw new Error('The payment request payee field could not be located.');
  const summaries = summaryMatches.map((hit, index) => {
    const percent = hit.label.match(/(\d+(?:\.\d+)?)\s*%/);
    const row = hit.row;
    const rect = hit.kind === 'words'
      ? valueLine(dark, hit, rightEdge, typical, width, height)
      : normalize({ x: grid.table.grid.amountX * width + 3, y: row.y - 2, right: grid.table.grid.amountRight * width - 3, bottom: row.bottom + 2 }, width, height);
    return {
      key: hit.key + '_' + index, label: hit.label, kind: hit.kind, percent: percent ? Number(percent[1]) : null,
      rect: rect || normalize({ x: hit.right + margin, y: row.y - margin, right: rightEdge, bottom: row.bottom + margin }, width, height),
      valueOnly: true,
      ...(percent ? { labelRect: normalize({ x: hit.x - 3, y: row.y - 2, right: hit.right + typical * 1.5, bottom: row.bottom + 2 }, width, height) } : {}),
    };
  });
  return { version: 2, currency: currencyFrom(rows.map((row) => row.text).join(' ')), plainAmounts: true, fields, clientBlocks, table: grid.table, columns: grid.columns, summaries };
}
