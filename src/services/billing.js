import { api } from './http';
import { USE_MOCK_DATA } from '@/lib/config';
import { BILLING_CHUNK_BYTES, MAX_BILLING_DOCUMENT_BYTES } from '@/lib/billing-share';
import { invoiceTemplateStorage } from '@/lib/invoices';

function chunkToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fileHash(file) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function decodeChunk(encoded) {
  return Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
}

const mockKey = (storageKey) => storageKey + ':generated-documents';

export const billingService = {
  async saveDocument(document, storageKey) {
    const { id, client, kind, number, file, currency, total, creatorName } = document;
    if (file.size > MAX_BILLING_DOCUMENT_BYTES) throw new Error('This PDF exceeds the 64 MiB document storage limit.');
    if (USE_MOCK_DATA) {
      const key = mockKey(storageKey);
      const records = await invoiceTemplateStorage(key) || [];
      const existing = records.find((record) => record.id === id);
      if (existing) return existing;
      const record = { id, client, originalClient: client, kind, number, filename: file.name, currency, total, creatorName, createdAt: new Date().toISOString(), file };
      await invoiceTemplateStorage(key, [record, ...records]);
      return record;
    }
    const hash = await fileHash(file);
    const upload = await api.post('/billing/documents/start', { id, clientId: client.id, kind, number, filename: file.name, size: file.size, hash, currency, total });
    if (!upload.ready) {
      for (let offset = 0, index = 0; offset < file.size; offset += BILLING_CHUNK_BYTES, index++) {
        const bytes = await chunkToBase64(file.slice(offset, offset + BILLING_CHUNK_BYTES));
        await api.post('/billing/documents/chunk', { id, index, bytes });
      }
    }
    return api.post('/billing/documents/complete', { id });
  },

  async listDocuments(kind, params, storageKey) {
    if (!USE_MOCK_DATA) return api.get('/billing/documents', { kind, ...params });
    const records = await invoiceTemplateStorage(mockKey(storageKey)) || [];
    const q = (params.q || '').toLowerCase();
    const filtered = records.filter((record) => record.kind === kind && [record.number, record.client.name, record.client.company, record.creatorName].some((value) => String(value || '').toLowerCase().includes(q)));
    const { page = 1, pageSize = 20 } = params;
    const items = filtered.slice((page - 1) * pageSize, page * pageSize);
    return { items, total: filtered.length, totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)) };
  },

  async openDocument(record) {
    if (USE_MOCK_DATA) return new File([record.file], record.filename, { type: 'application/pdf' });
    const chunks = [];
    for (let index = 0; index < record.chunkCount; index++) {
      const { bytes } = await api.get('/billing/documents/' + record.id + '/chunk', { index });
      chunks.push(decodeChunk(bytes));
    }
    const file = new File(chunks, record.filename, { type: 'application/pdf' });
    if (file.size !== record.size || await fileHash(file) !== record.hash) throw new Error('The stored PDF could not be verified. Please try again.');
    return file;
  },

  emailPdf({ clientId, kind, number, file }) {
    const form = new FormData();
    form.set('clientId', clientId);
    form.set('kind', kind);
    form.set('number', number);
    form.set('pdf', file);
    return api.post('/billing/email', form);
  },
};
