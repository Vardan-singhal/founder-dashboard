import { sendMail, verifySmtp } from '../src/server/mail.mjs';

const [command, recipient, ...extra] = process.argv.slice(2);

try {
  if (command === 'verify' && !recipient && !extra.length) {
    await verifySmtp();
    console.log('SMTP connection and authentication verified.');
  } else if (command === 'test' && !extra.length) {
    await sendMail({
      to: recipient ?? process.env.SMTP_USER,
      subject: 'Founder OS SMTP test',
      text: 'This is a test message from the Founder OS CRM SMTP setup.',
    });
    console.log('SMTP server accepted the test email.');
  } else {
    throw new Error('Usage: npm run smtp:verify or npm run smtp:test -- [email]');
  }
} catch (error) {
  const code = error.code;
  if (code === 'EAUTH') {
    console.error('SMTP authentication failed. Check SMTP_USER and the Gmail app password.');
  } else if (code) {
    console.error('SMTP request failed. Check the SMTP configuration, network and mailbox settings.');
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
}
