import { ApiError } from '@/mock';
import { MAX_BILLING_EMAIL_PDF_BYTES } from '@/lib/billing-share';
import { emailAddress } from './crm-auth';
import { sendMail } from './mail.mjs';

export async function readBillingEmail(request) {
  if (Number(request.headers.get('content-length')) > MAX_BILLING_EMAIL_PDF_BYTES + 65_536) {
    throw new ApiError(413, 'The PDF exceeds the 4 MiB email upload limit.');
  }
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) {
    throw new ApiError(415, 'Upload the PDF with the sharing form.');
  }
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, 'The PDF sharing form could not be read.');
  }
  const clientId = form.get('clientId');
  const kind = form.get('kind');
  const number = form.get('number');
  const file = form.get('pdf');
  if (typeof clientId !== 'string' || !clientId || !['invoice', 'quotation'].includes(kind) ||
      typeof number !== 'string' || !number.trim() || number.length > 160 || /[\r\n]/.test(number)) {
    throw new ApiError(422, 'Choose a client and supply a valid document number.');
  }
  if (!(file instanceof File) || file.type !== 'application/pdf' || !/^[a-z0-9_-][a-z0-9._-]{0,115}\.pdf$/i.test(file.name)) {
    throw new ApiError(422, 'Attach a PDF with a valid filename.');
  }
  if (file.size > MAX_BILLING_EMAIL_PDF_BYTES) {
    throw new ApiError(413, 'The PDF exceeds the 4 MiB email upload limit.');
  }
  return { clientId, kind, number: number.trim(), file };
}

export async function sendBillingPdf({ client, workspaceName, kind, number, file }) {
  if (!client.email) throw new ApiError(422, 'Add an email address to the client before sharing.');
  const to = emailAddress(client.email);
  const label = kind === 'quotation' ? 'Quotation' : 'Invoice';
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (Buffer.from(bytes.subarray(0, 5)).toString() !== '%PDF-') {
    throw new ApiError(422, 'The selected attachment is not a PDF.');
  }
  try {
    const result = await sendMail({
      to,
      subject: `${label} ${number}`,
      text: `Hi ${client.name || 'there'},\n\nPlease find attached ${kind} ${number} from ${workspaceName}.\n\nRegards,\n${workspaceName}`,
      pdf: { filename: file.name, bytes },
    });
    return { status: result.status };
  } catch (error) {
    console.warn('Billing email could not be sent', { code: error.code || error.name });
    throw new ApiError(502, 'The mail server could not confirm acceptance. Please try again.', 'MAIL_UNAVAILABLE');
  }
}
