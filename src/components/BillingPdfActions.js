'use client';

import { useRef, useState } from 'react';
import { Download, Mail, MessageCircle, Share2 } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { MAX_BILLING_EMAIL_PDF_BYTES, whatsappChat } from '@/lib/billing-share';
import { USE_COOKIE_SESSION } from '@/lib/config';
import { downloadInvoicePdf } from '@/lib/invoices';
import { billingService } from '@/services/billing';
import { Button, Modal } from '@/components/ui';

export function BillingPdfActions({ generated, onClose, onHistory, mayEmail = true, initialShare = false }) {
  const toast = useToast();
  const [sharing, setSharing] = useState(initialShare);
  const [sending, setSending] = useState(false);
  const [emailAccepted, setEmailAccepted] = useState(false);
  const [manualWhatsApp, setManualWhatsApp] = useState(false);
  const emailInFlight = useRef(false);
  const { client, file, kind, label, number } = generated;
  const wa = whatsappChat(client.phone, `Hi ${client.name || 'there'}, please find attached ${kind} ${number}.`);
  const emailUnavailable = !mayEmail ? 'You do not have permission to email this document.'
    : client.deleted ? 'This client is no longer in the workspace.'
    : !USE_COOKIE_SESSION ? 'Email sharing is available in the live CRM.'
    : !client.email?.trim() ? 'Add the client’s email address in Clients to send this PDF.'
    : file.size > MAX_BILLING_EMAIL_PDF_BYTES ? 'This PDF exceeds the 4 MiB email upload limit.' : '';

  async function emailPdf() {
    if (emailUnavailable || emailInFlight.current || emailAccepted) return;
    emailInFlight.current = true;
    setSending(true);
    try {
      const result = await billingService.emailPdf({ clientId: client.id, kind, number, file });
      if (result.status !== 'accepted') throw new Error('The mail server did not confirm acceptance.');
      setEmailAccepted(true);
      toast.success('Email accepted by the mail server.');
    } catch (error) {
      toast.error(error);
    } finally {
      emailInFlight.current = false;
      setSending(false);
    }
  }

  async function shareViaWhatsApp() {
    const payload = { files: [file] };
    try {
      if (navigator.share && navigator.canShare?.(payload)) {
        await navigator.share(payload);
        return;
      }
    } catch {
      // The web fallback is also useful when WhatsApp is missing from the share menu.
    }
    setManualWhatsApp(true);
  }

  return <Modal open onClose={() => { if (!sending) onClose(); }} title={sharing ? `Share ${kind}` : `${label} ready`}
    size="sm" footer={sharing
      ? <Button variant="secondary" disabled={sending} onClick={() => setSharing(false)}>Back</Button>
      : <>{onHistory && <Button variant="secondary" onClick={onHistory}>Show generated {kind}s</Button>}<Button variant="secondary" icon={Download} onClick={() => downloadInvoicePdf(file)}>Download</Button><Button icon={Share2} onClick={() => setSharing(true)}>Share</Button></>}>
    <p className="break-all text-sm font-medium text-[var(--heading)]">{file.name}</p>
    {sharing && <div className="mt-4 space-y-4">
      <div className="space-y-2">
        <Button className="w-full" variant="secondary" icon={Mail} disabled={!!emailUnavailable || emailAccepted}
          loading={sending} onClick={emailPdf}>Share via email</Button>
        <p className="break-words text-sm text-[var(--muted)]">
          {emailUnavailable || (emailAccepted ? `Mail server accepted the email for ${client.email}.` : `Send the PDF to ${client.email}.`)}
        </p>
      </div>
      <div className="space-y-2">
        <Button className="w-full" variant="secondary" icon={MessageCircle} disabled={sending} onClick={shareViaWhatsApp}>
          Share via WhatsApp
        </Button>
        <p className="text-sm text-[var(--muted)]">Choose WhatsApp in your device’s share menu when available.</p>
        {manualWhatsApp && <div className="space-y-2 rounded-xl border border-[var(--divider)] p-3 text-sm">
          <p>Download the PDF, then attach it in the WhatsApp chat.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadInvoicePdf(file)}>Download PDF</Button>
            <a className="font-medium text-[var(--link)] hover:underline" href={wa} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>
          </div>
        </div>}
      </div>
    </div>}
  </Modal>;
}
