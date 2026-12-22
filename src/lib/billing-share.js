export const BILLING_CHUNK_BYTES = 1024 * 1024;
export const MAX_BILLING_DOCUMENT_BYTES = 64 * 1024 * 1024;
export const MAX_BILLING_EMAIL_PDF_BYTES = 4 * 1024 * 1024;

export function whatsappChat(phone, message) {
  const international = String(phone || '').replace(/[\s().-]/g, '').replace(/^00/, '+');
  const number = /^\+[1-9]\d{6,14}$/.test(international) ? international.slice(1) : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
