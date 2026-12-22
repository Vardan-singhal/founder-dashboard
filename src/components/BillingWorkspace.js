'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { FileText, Plus, ReceiptText, ClipboardList, Trash2, Upload, Eye, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, Card, Field, Input, PageHeader, Select, Textarea, EmptyState } from '@/components/ui';
import { RequireModule } from '@/components/layout/AppShell';
import { BillingHistory } from '@/components/BillingHistory';
import { billingService } from '@/services/billing';
import { BillingPdfActions } from '@/components/BillingPdfActions';
import { clientsService } from '@/services';
import { uid } from '@/lib/utils';
import { analyzeStoredInvoice, createInvoicePdf, downloadInvoicePdf, invoiceTemplateStorage, invoiceTotal, money, readInvoiceSample, renderInvoice, invoiceLineAmount, invoiceGrandTotal, invoiceAdjustments, invoiceSummaryValue } from '@/lib/invoices';

const today = () => format(new Date(), 'yyyy-MM-dd');
const documentNumber = (prefix) => prefix + '-' + today().replaceAll('-', '') + '-' + uid('doc').slice(4).toUpperCase();
const newLine = () => ({ id: uid('line'), purpose: '', amount: '', quantity: '1', rate: '' });
const numericColumns = ['quantity', 'rate', 'basic', 'amount', 'lineTax', 'lineCgst', 'lineSgst', 'lineIgst', 'lineDiscount'];
const defaultValues = (layout, prefix) => Object.fromEntries([
  ...layout.fields.map((field) => [field.key, field.key === 'number' ? (field.prefix ? uid('pr').slice(-5).toUpperCase() : documentNumber(prefix)) : field.key === 'date' ? today() : field.key === 'time' ? format(new Date(), 'HH:mm') : '']),
  ...invoiceAdjustments(layout).map((field) => [field.key, field.percent == null ? '' : String(field.percent)]),
]);

function isAmount(value) {
  return value !== '' && value != null && Number.isFinite(Number(value)) && Number(value) >= 0 && Number.isSafeInteger(Math.round(Number(value) * 100));
}

export function BillingWorkspace({ kind }) {
  const moduleKey = kind === 'quotation' ? 'quotations' : 'invoices';
  return <RequireModule module={moduleKey}><RequireModule module="clients"><BillingDocument kind={kind} /></RequireModule></RequireModule>;
}

function BillingDocument({ kind }) {
  const { user, company, can } = useAuth();
  const accountKey = `${company?.id}:${user.id}`;
  const storageKey = kind === 'quotation' ? `quotations:${accountKey}` : accountKey;
  return <BillingTabs key={storageKey} storageKey={storageKey} kind={kind} canCreate={can(kind === 'quotation' ? 'quotations' : 'invoices', 'create')} />;
}

function BillingTabs({ storageKey, kind, canCreate }) {
  const [history, setHistory] = useState(!canCreate);
  return <>
    {canCreate && <div hidden={history}><DocumentEditor storageKey={storageKey} kind={kind} onHistory={() => setHistory(true)} /></div>}
    {(history || !canCreate) && <BillingHistory storageKey={storageKey} kind={kind} onBack={canCreate ? () => setHistory(false) : undefined} />}
  </>;
}

function DocumentEditor({ storageKey, kind, onHistory }) {
  const { user } = useAuth();
  const quotation = kind === 'quotation';
  const title = quotation ? 'Quotations' : 'Invoices';
  const label = quotation ? 'Quotation' : 'Invoice';
  const numberPrefix = quotation ? 'QUO' : 'INV';
  const DocumentIcon = quotation ? ClipboardList : ReceiptText;
  const toast = useToast();
  const fileInput = useRef(null);
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [analysisError, setAnalysisError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(null);
  const [pending, setPending] = useState(null);
  const saving = useRef(false);
  const [clients, setClients] = useState([]);
  const [clientError, setClientError] = useState('');
  const [clientLoading, setClientLoading] = useState(true);
  const [clientId, setClientId] = useState('');
  const [values, setValues] = useState({});
  const [currency, setCurrency] = useState('INR');
  const [items, setItems] = useState(() => [newLine()]);
  const [pages, setPages] = useState([]);
  const [previewError, setPreviewError] = useState('');
  const [revision, setRevision] = useState(0);
  const client = clients.find((record) => record.id === clientId);
  const layout = template?.layout;
  const invoice = { client, values, currency, items };

  const activateTemplate = useCallback((next) => {
    setTemplate(next);
    setValues(defaultValues(next.layout, numberPrefix));
    setCurrency(next.layout.currency);
    setItems([newLine()]);
    setPages([]);
    setPreviewError('');
  }, [numberPrefix]);

  useEffect(() => {
    let active = true;
    async function loadTemplate() {
      try {
        const saved = await invoiceTemplateStorage(storageKey);
        if (!saved || !active) return;
        const next = saved.layout ? saved : await analyzeStoredInvoice(saved, undefined, { kind });
        if (active) {
          activateTemplate(next);
          if (!saved.layout) await invoiceTemplateStorage(storageKey, next);
        }
      } catch (error) {
        if (active) setAnalysisError(error.message || `Unable to analyze the saved ${kind}. Upload a new sample.`);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadTemplate();
    return () => { active = false; };
  }, [storageKey, activateTemplate, kind]);

  useEffect(() => {
    let active = true;
    async function loadClients() {
      setClientLoading(true);
      setClientError('');
      try {
        const result = await clientsService.list({ page: 1, pageSize: 500, sort: 'company', order: 'asc' });
        const all = [...result.items];
        for (let page = 2; page <= result.totalPages; page++) {
          const next = await clientsService.list({ page, pageSize: 500, sort: 'company', order: 'asc' });
          all.push(...next.items);
        }
        if (active) setClients(all);
      } catch (error) {
        if (active) setClientError(error.message);
      } finally {
        if (active) setClientLoading(false);
      }
    }
    loadClients();
    const onUpdate = () => { if (active) loadClients(); };
    window.addEventListener('founderos:workspace-updated', onUpdate);
    return () => { active = false; window.removeEventListener('founderos:workspace-updated', onUpdate); };
  }, [revision]);

  useEffect(() => {
    if (!template) return;
    let active = true;
    renderInvoice(template, { client, values, currency, items }).then((images) => {
      if (active) { setPages(images); setPreviewError(''); }
    }).catch((error) => {
      if (active) { setPages([]); setPreviewError(error.message); }
    });
    return () => { active = false; };
  }, [template, client, values, currency, items]);

  async function upload(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setUploadProgress('Reading sample pages…');
    setAnalysisError('');
    try {
      const next = await readInvoiceSample(files, (page, total) => setUploadProgress(`Analyzing page ${page} of ${total}…`), { kind });
      await invoiceTemplateStorage(storageKey, next);
      activateTemplate(next);
      toast.success(`${label} template saved${next.pages ? ` (${next.pages.length} pages)` : ''}`);
    } catch (error) {
      setAnalysisError(error.message || `Unable to analyze this ${kind}. Try a clearer sample.`);
    } finally {
      setUploading(false);
      setUploadProgress('');
    }
  }

  function updateValue(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateLine(id, field, value) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  }

  function resetInvoice() {
    setClientId('');
    setValues(defaultValues(layout, numberPrefix));
    setItems([newLine()]);
    setCurrency(layout.currency);
  }

  const basicAmount = layout?.columns.some((column) => column.key === 'basic');
  const calculatedAmount = basicAmount || layout?.columns.some((column) => column.key === 'quantity') && layout?.columns.some((column) => column.key === 'rate');
  const adjustments = layout ? invoiceAdjustments(layout) : [];
  const clientExtras = layout ? [...new Map(layout.clientBlocks.flatMap((block) => block.extras).map((field) => [field.key, field])).values()] : [];
  const total = layout ? invoiceGrandTotal(invoice, layout) : 0;
  const valid = layout && client && !uploading && layout.fields.every((field) => !['number', 'date'].includes(field.key) || values[field.key]?.trim()) &&
    items.every((item) => item.purpose.trim() && invoiceLineAmount(item, layout) >= 0 && (basicAmount ? isAmount(item.basic) : calculatedAmount ? isAmount(item.quantity) && Number(item.quantity) > 0 && isAmount(item.rate) : isAmount(item.amount)) &&
      layout.columns.every((column) => !numericColumns.includes(column.key) || column.key === 'amount' || !item[column.key] || isAmount(item[column.key]))) &&
    adjustments.every((field) => !values[field.key] || isAmount(values[field.key])) && invoiceTotal(items, layout) > 0 && Number.isFinite(total) && total >= 0;

  async function generate() {
    if (saving.current) return;
    saving.current = true;
    setGenerating(true);
    try {
      let document = pending;
      if (!document) {
        const images = await renderInvoice(template, invoice);
        const prefix = layout.fields.find((field) => field.key === 'number')?.prefix;
        const number = prefix ? prefix + '-' + values.number : values.number || documentNumber(numberPrefix);
        const file = await createInvoicePdf(template, images, number, kind);
        document = { id: crypto.randomUUID(), client, file, kind, label, number, currency, total, creatorName: user.name };
        setPending(document);
      }
      await billingService.saveDocument(document, storageKey);
      setPending(null);
      setGenerated(document);
      toast.success(label + ' saved to generated ' + title.toLowerCase() + '.');
      window.dispatchEvent(new Event('founderos:workspace-updated'));
    } catch (error) {
      toast.error(error);
    } finally {
      saving.current = false;
      setGenerating(false);
    }
  }

  const uploadButton = <Button variant="secondary" icon={Upload} loading={uploading} disabled={generating || !!pending} onClick={() => fileInput.current?.click()}>{template ? 'Replace sample' : 'Upload sample'}</Button>;

  return <div>
    <input ref={fileInput} type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={upload} className="hidden" />
    <PageHeader title={title} subtitle={`Upload a sample to detect its fields and create ${title.toLowerCase()} for your clients.`} actions={<>
      <Button variant="secondary" icon={ClipboardList} disabled={generating} onClick={onHistory}>Show generated {title.toLowerCase()}</Button>
      {template && <>
      <Button icon={Plus} variant="secondary" disabled={uploading || generating} onClick={() => { setPending(null); resetInvoice(); }}>{`New ${kind}`}</Button>
      {uploadButton}
      <Button icon={FileText} disabled={!pending && (!valid || !!previewError)} loading={generating} onClick={generate}>{pending ? 'Retry save' : 'Generate PDF'}</Button>
    </>}
    </>} />
    {pending && !generating && <div role="alert" className="mb-4 rounded-xl border border-[var(--divider)] p-4 text-sm text-[var(--text)]">The PDF was generated but has not been saved yet. Retry saving to keep it in history, or choose New {kind} to start another document. <Button size="sm" variant="secondary" onClick={() => downloadInvoicePdf(pending.file)}>Download unsaved PDF</Button></div>}
    {analysisError && <div role="alert" className="mb-4 rounded-xl border border-red-500/25 bg-red-500/10 p-4 text-sm text-[var(--text)]">{analysisError}</div>}
    {loading || uploading ? <Card><div role="status" className="flex items-center gap-3 py-6 text-sm text-[var(--muted)]"><Loader2 className="h-5 w-5 animate-spin" />{uploadProgress || `Loading ${kind} template…`}</div></Card> :
      !template ? <Card><EmptyState icon={DocumentIcon} title={`Upload your ${kind} sample`} description="Choose a single- or multi-page PDF, or select multiple PNG, JPEG or WebP page images. Fields and line-item columns will be detected across the sample." action={uploadButton} /></Card> :
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.15fr)]">
        <div className="min-w-0 space-y-5">
          <Card title={`Client & ${kind} details`} icon={DocumentIcon} subtitle={`${template.name}${template.pages ? ` · ${template.pages.length} pages` : ''}`}>
            <div className="space-y-4">
              <Field label="Client" required>
                <Select aria-label="Select client" value={clientId} disabled={clientLoading || !!clientError} onChange={(event) => { setClientId(event.target.value); setValues((current) => ({ ...current, ...Object.fromEntries(clientExtras.map((field) => [field.key, ''])) })); }} placeholder={clientLoading ? 'Loading clients…' : 'Select client'} options={clients.map((c) => ({ value: c.id, label: c.company ? `${c.company} · ${c.name}` : c.name }))} />
                {clientError && <div className="mt-2 flex items-center justify-between gap-2 text-xs text-red-500">{clientError}<Button size="xs" variant="secondary" onClick={() => setRevision((value) => value + 1)}>Retry</Button></div>}
                {!clientLoading && !clientError && !clients.length && <p className="text-xs text-[var(--muted)]">Add a client in the Clients section first.</p>}
              </Field>
              {client && <div className="rounded-xl border border-[var(--divider)] bg-[var(--hover)] p-3 text-sm text-[var(--muted)] break-words">
                <p className="font-semibold text-[var(--text)]">{client.company || client.name}</p>
                {client.company && <p>{client.name}</p>}
                {[client.address, client.city, client.email, client.phone].filter(Boolean).map((value, index) => <p key={index}>{value}</p>)}
              </div>}
              <div className="grid gap-3 sm:grid-cols-2">
                {clientExtras.map((field) => <Field key={field.key} label={field.label}><Input aria-label={field.label} value={values[field.key] || ''} onChange={(event) => updateValue(field.key, event.target.value)} /></Field>)}
                {layout.fields.map((field) => <Field key={field.key} label={field.label} required={['number', 'date'].includes(field.key)}>
                  {field.options ? <Select aria-label={field.label} placeholder="Select" value={values[field.key] || ''} options={field.options.map((option) => ({ value: option, label: option }))} onChange={(event) => updateValue(field.key, event.target.value)} /> :
                    <Input aria-label={field.label} type={field.type} readOnly={!!field.clientKey} value={field.clientKey ? client?.[field.clientKey] || '' : values[field.key] || ''} onChange={(event) => updateValue(field.key, event.target.value)} />}
                </Field>)}
              </div>
              <Field label="Currency"><Select aria-label="Currency" value={currency} onChange={(event) => setCurrency(event.target.value)} options={[{ value: 'INR', label: 'INR · Indian Rupee' }, { value: 'USD', label: 'USD · US Dollar' }, { value: 'EUR', label: 'EUR · Euro' }, { value: 'GBP', label: 'GBP · British Pound' }]} /></Field>
            </div>
          </Card>
          <Card title="Line items" icon={FileText}>
            <div className="space-y-4">
              {items.map((item, index) => <div key={item.id} className="rounded-xl border border-[var(--divider)] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">Item {index + 1}</span>
                  <Button size="xs" variant="ghost" icon={Trash2} aria-label={`Remove item ${index + 1}`} disabled={items.length === 1} onClick={() => setItems((current) => current.filter((line) => line.id !== item.id))} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {layout.columns.filter((column) => column.key !== 'serial').map((column) => {
                    const computed = column.key === 'amount' && calculatedAmount;
                    const numeric = numericColumns.includes(column.key);
                    return <Field key={column.key} label={column.label} required={['purpose', 'amount', 'basic'].includes(column.key) || calculatedAmount && !basicAmount && ['quantity', 'rate'].includes(column.key)} className={column.key === 'purpose' ? 'sm:col-span-2' : undefined}>
                      {column.key === 'purpose' ? <Textarea aria-label={`${column.label} for item ${index + 1}`} rows={2} value={item[column.key] || ''} onChange={(event) => updateLine(item.id, column.key, event.target.value)} /> :
                        <Input aria-label={`${column.label} for item ${index + 1}`} type={column.key === 'lineDate' ? 'date' : numeric ? 'number' : 'text'} min={numeric ? '0' : undefined} step={numeric ? '0.01' : undefined} readOnly={computed} value={computed ? invoiceLineAmount(item, layout) : item[column.key] ?? ''} onChange={(event) => updateLine(item.id, column.key, event.target.value)} />}
                    </Field>;
                  })}
                </div>
              </div>)}
              <Button variant="secondary" icon={Plus} onClick={() => setItems((current) => [...current, newLine()])}>Add line item</Button>
              {!!adjustments.length && <div className="grid gap-3 border-t border-[var(--divider)] pt-4 sm:grid-cols-2">
                {adjustments.map((field) => <Field key={field.key} label={field.percent == null ? field.label : field.label.replace(/\d+(?:\.\d+)?\s*%/, '(%)')}><Input aria-label={field.label} type="number" min="0" step="0.01" value={values[field.key] ?? ''} onChange={(event) => updateValue(field.key, event.target.value)} />{field.percent !== null && <p className="text-xs text-[var(--muted)]">{money(invoiceSummaryValue(field, invoice, layout), currency)}</p>}</Field>)}
              </div>}
              {adjustments.length > 0 && <div className="flex items-center justify-between text-sm text-[var(--muted)]"><span>Subtotal</span><span>{money(invoiceTotal(items, layout), currency)}</span></div>}
              <div className="flex items-center justify-between gap-3 border-t border-[var(--divider)] pt-4 text-sm font-bold"><span>Total amount</span><span className="text-xl">{money(total, currency)}</span></div>
              <Button className="w-full" icon={FileText} disabled={!pending && (!valid || !!previewError)} loading={generating} onClick={generate}>{pending ? 'Retry save' : `Generate ${kind}`}</Button>
            </div>
          </Card>
        </div>
        <Card title={`Live ${kind} preview`} icon={Eye} subtitle={template.name} className="min-w-0 lg:sticky lg:top-[108px]">
          {previewError ? <p role="alert" className="text-sm text-red-500">{previewError}</p> : !pages.length ? <p className="text-sm text-[var(--muted)]">Preparing preview…</p> : <div className="fo-document-preview space-y-3 bg-slate-200/60 p-2 dark:bg-slate-900/50 lg:max-h-[78vh] lg:overflow-auto lg:p-3">
            {pages.map((page, index) => <div key={index}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={typeof page === 'string' ? page : page.image} alt={`${label} preview, page ${index + 1}`} className="mx-auto block w-full bg-white shadow-sm" />
              {pages.length > 1 && <p className="mt-1 text-center text-xs text-[var(--muted)]">Page {index + 1} of {pages.length}</p>}
            </div>)}
          </div>}
        </Card>
      </div>}
    {generated && <BillingPdfActions generated={generated} onClose={() => setGenerated(null)} onHistory={() => { setGenerated(null); onHistory(); }} />}
  </div>;
}
