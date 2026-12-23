import { randomBytes } from 'node:crypto';
import { crmOrigin, hashPassword } from './crm-auth';
import { sendMail } from './mail.mjs';

const temporaryPasswordLifetime = 24 * 60 * 60 * 1000;
export const invitationCooldown = 60 * 1000;

export async function temporaryStaffPassword(password = randomBytes(18).toString('base64url')) {
  const issuedAt = Date.now();
  return {
    password,
    hash: await hashPassword(password),
    issuedAt: new Date(issuedAt).toISOString(),
    expiresAt: new Date(issuedAt + temporaryPasswordLifetime).toISOString(),
  };
}

export function requireStaffPasswordChange(user, credential) {
  user.mustChangePassword = true;
  user.temporaryPasswordIssuedAt = credential.issuedAt;
  user.temporaryPasswordExpiresAt = credential.expiresAt;
}

export function temporaryPasswordExpired(user) {
  return user.mustChangePassword === true && !(Date.parse(user.temporaryPasswordExpiresAt) > Date.now());
}

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => htmlEntities[character]);

export async function sendStaffInvitation(request, { member, workspace, credential }) {
  try {
    const signInUrl = new URL('/login', process.env.CRM_PUBLIC_URL?.trim() || crmOrigin(request));
    if (!['http:', 'https:'].includes(signInUrl.protocol) || (process.env.VERCEL === '1' && signInUrl.protocol !== 'https:')) {
      throw new Error('CRM_PUBLIC_URL must use HTTPS on Vercel.');
    }
    const { name, email, role } = member;
    const text = [
      `Hi ${name},`, '',
      `You were added to ${workspace} as a ${role}.`, '',
      `Sign in: ${signInUrl.href}`, `Username: ${email}`, `Temporary password: ${credential.password}`, '',
      'The temporary password expires after 24 hours. Sign in with it to choose your own password.',
      'After saving your new password, your CRM dashboard will open automatically.',
    ].join('\n');
    const html = `<p>Hi ${escapeHtml(name)},</p>
<p>You were added to <strong>${escapeHtml(workspace)}</strong> as a ${escapeHtml(role)}.</p>
<p><strong>Username</strong><br>${escapeHtml(email)}</p>
<p><strong>Temporary password</strong><br><code>${escapeHtml(credential.password)}</code></p>
<p><a href="${escapeHtml(signInUrl.href)}" style="display:inline-block;padding:11px 18px;background:#3a2f6b;color:#fff;text-decoration:none;border-radius:6px">Sign in to the CRM</a></p>
<p>You can also open <a href="${escapeHtml(signInUrl.href)}">${escapeHtml(signInUrl.href)}</a>.</p>
<p>The temporary password expires after 24 hours. Sign in with it to choose your own password. Your CRM dashboard will open automatically after saving it.</p>`;
    await sendMail({ to: email, subject: 'Your Founder OS CRM account is ready', text, html });
    return 'accepted';
  } catch (error) {
    console.warn('Staff welcome email failed', { code: error.code || error.name });
    return 'failed';
  }
}
