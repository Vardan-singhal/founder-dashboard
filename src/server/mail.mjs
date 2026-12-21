import nodemailer from 'nodemailer';

const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function smtpTransport() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_APP_PASSWORD?.replace(/\s/g, '');
  if (!host || ![465, 587].includes(port) || !emailPattern.test(user) || !pass) {
    throw new Error('Set SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER and SMTP_APP_PASSWORD.');
  }

  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const from = { name: process.env.SMTP_FROM_NAME?.trim() || 'Founder OS', address: user };
  return { transport, from };
}

export async function verifySmtp() {
  const { transport } = smtpTransport();
  await transport.verify();
}

export async function sendMail({ to, subject, text, html, pdf }) {
  const recipient = typeof to === 'string' ? to.trim() : '';
  if (!emailPattern.test(recipient)) {
    throw new Error('Enter one valid recipient email address.');
  }
  if (typeof subject !== 'string' || !subject.trim() || /[\r\n]/.test(subject) ||
      typeof text !== 'string' || !text.trim()) {
    throw new Error('Enter a subject on one line and an email message.');
  }

  const attachments = [];
  if (pdf) {
    if (typeof pdf.filename !== 'string' || !/^[a-z0-9_-][a-z0-9._-]*\.pdf$/i.test(pdf.filename) ||
        !(pdf.bytes instanceof Uint8Array) || Buffer.from(pdf.bytes.subarray(0, 5)).toString() !== '%PDF-') {
      throw new Error('Supply a valid PDF attachment with a safe filename.');
    }
    attachments.push({ filename: pdf.filename, content: Buffer.from(pdf.bytes), contentType: 'application/pdf' });
  }

  const { transport, from } = smtpTransport();
  const result = await transport.sendMail({ from, to: { address: recipient }, subject, text, html, attachments });
  if (!result.accepted.length) {
    throw new Error('The SMTP server did not accept the recipient.');
  }
  return { status: 'accepted', messageId: result.messageId };
}
